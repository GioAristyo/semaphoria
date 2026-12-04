"""Training & evaluasi model classifier dengan nested Leave-One-Subject-Out (LOSO).

Skema:
- OUTER: tiap subjek bergiliran jadi data uji (4 fold) -> angka yang dilaporkan.
- INNER: tuning hyperparameter dengan GridSearchCV, split = leave-one-subject-out pada 3 subjek sisanya.
  Scoring: macro-F1 atas 29 kelas (28 isyarat + NONE).
- Augmentasi (augment.py) dihitung sekali untuk semua sampel; untuk tiap split, salinan augmentasi hanya
  ikut di sisi TRAIN dan hanya milik subjek train. Data validasi/uji selalu sampel asli -> tidak bocor.
- Scaler di dalam Pipeline -> di-fit hanya pada data train fold.

Eksperimen:
  --exp ablation : Logistic Regression: set fitur (geo/coord/combo) tanpa augmentasi + preset augmentasi pada geo
  --exp compare  : semua model kandidat + baseline B1 pada satu set fitur & augmentasi
  --exp final    : tuning di 4 subjek, fit final, simpan model + ekspor JSON + ukur latensi

Pakai:
  PYTHONPATH=src .venv/bin/python -m semaphore.train --exp ablation
  PYTHONPATH=src .venv/bin/python -m semaphore.train --exp compare --features geo --aug full
  PYTHONPATH=src .venv/bin/python -m semaphore.train --exp final --model mlp --features geo --aug full
"""

from __future__ import annotations

import argparse
import json
import time
import warnings

import joblib
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.base import clone
from sklearn.ensemble import RandomForestClassifier
from sklearn.exceptions import ConvergenceWarning
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import ConfusionMatrixDisplay, accuracy_score, f1_score, precision_recall_fscore_support
from sklearn.model_selection import GridSearchCV
from sklearn.neighbors import KNeighborsClassifier
from sklearn.neural_network import MLPClassifier
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC

from .augment import AUG_PRESETS, augment
from .config import FIGURES_DIR, MODELS_DIR, REPORTS_DIR, ROOT
from .dataset import ALL_CLASSES, NONE_LABEL, load_samples
from .features import FEATURE_SETS, FEATURE_VERSION, make_features
from .semaphore_table import nearest_letter

warnings.filterwarnings("ignore", category=ConvergenceWarning)
OUT_DIR = REPORTS_DIR / "modeling"
N_JOBS = 4

MODELS = {
    "logreg": (LogisticRegression(max_iter=3000, class_weight="balanced"),
               {"clf__C": [0.01, 0.1, 1, 10, 100]}),
    "knn": (KNeighborsClassifier(),
            {"clf__n_neighbors": [1, 5, 15, 31], "clf__weights": ["uniform", "distance"]}),
    "svm": (SVC(kernel="rbf", class_weight="balanced"),
            {"clf__C": [1, 10, 100], "clf__gamma": ["scale", 0.03, 0.3]}),
    "rf": (RandomForestClassifier(n_estimators=300, class_weight="balanced", random_state=0, n_jobs=1),
           {"clf__max_depth": [None, 12], "clf__min_samples_leaf": [1, 5]}),
    "mlp": (MLPClassifier(max_iter=500, early_stopping=True, random_state=0),
            {"clf__hidden_layer_sizes": [(64,), (64, 32), (128, 64)], "clf__alpha": [1e-4, 1e-2]}),
}


# ---------------------------------------------------------------------------
# Data
# ---------------------------------------------------------------------------
def build_xy(pose_model: str, feature_set: str, aug: str, seed: int = 0) -> dict:
    s = load_samples(pose_model)
    norm, y, g = s["norm"], s["label"], s["subject"]
    cfg = AUG_PRESETS[aug]
    na, ya, origin = augment(norm, y, cfg, seed=seed)
    X = np.concatenate([make_features(norm, feature_set), make_features(na, feature_set)])
    return {
        "X": X, "y": np.concatenate([y, ya]), "g": np.concatenate([g, g[origin]]),
        "is_aug": np.r_[np.zeros(len(y), bool), np.ones(len(ya), bool)],
        "video": np.concatenate([s["video_id"], s["video_id"][origin]]),
        "norm": norm,  # hanya sampel asli (untuk baseline B1)
    }


def inner_splits(g: np.ndarray, is_aug: np.ndarray):
    subs = sorted(set(g))
    return [(np.flatnonzero(g != t), np.flatnonzero((g == t) & ~is_aug)) for t in subs]


# ---------------------------------------------------------------------------
# Metrik
# ---------------------------------------------------------------------------
def metrics(y_true: np.ndarray, y_pred: np.ndarray, video: np.ndarray) -> dict:
    sign = y_true != NONE_LABEL
    p, r, f, _ = precision_recall_fscore_support(y_true, y_pred, labels=[NONE_LABEL, "SPACE"], zero_division=0)
    df = pd.DataFrame({"t": y_true[sign], "p": y_pred[sign], "v": video[sign]})
    vid = df.groupby("v").agg(t=("t", "first"), p=("p", lambda s: s.value_counts().index[0]))
    return {
        "macro_f1": f1_score(y_true, y_pred, labels=ALL_CLASSES, average="macro", zero_division=0),
        "accuracy": accuracy_score(y_true, y_pred),
        "sign_acc": accuracy_score(y_true[sign], y_pred[sign]),
        "video_acc": (vid.t == vid.p).mean(),
        "none_precision": p[0], "none_recall": r[0], "space_f1": f[1],
    }


def summarize(folds: pd.DataFrame, keys: list[str]) -> pd.DataFrame:
    cols = ["macro_f1", "accuracy", "sign_acc", "video_acc", "none_precision", "none_recall", "space_f1"]
    agg = folds.groupby(keys)[cols].agg(["mean", "std"])
    agg.columns = [f"{a}_{b}" for a, b in agg.columns]
    return agg.reset_index()


# ---------------------------------------------------------------------------
# Evaluasi
# ---------------------------------------------------------------------------
def nested_loso(data: dict, model_name: str, tune: bool = True):
    """Return (per-fold metrics DataFrame, prediksi DataFrame)."""
    X, y, g, is_aug, video = data["X"], data["y"], data["g"], data["is_aug"], data["video"]
    est, grid = MODELS[model_name]
    pipe = Pipeline([("scaler", StandardScaler()), ("clf", clone(est))])
    rows, preds = [], []
    for s in sorted(set(g)):
        tr, te = g != s, (g == s) & ~is_aug
        t0 = time.time()
        if tune:
            gs = GridSearchCV(pipe, grid, cv=inner_splits(g[tr], is_aug[tr]), scoring="f1_macro",
                              n_jobs=N_JOBS, refit=True)
            gs.fit(X[tr], y[tr])
            fitted, best = gs.best_estimator_, gs.best_params_
        else:
            fitted, best = clone(pipe).fit(X[tr], y[tr]), {}
        yp = fitted.predict(X[te])
        rows.append({"model": model_name, "test_subject": s, **metrics(y[te], yp, video[te]),
                     "best_params": json.dumps({k.replace("clf__", ""): v for k, v in best.items()}),
                     "fit_sec": round(time.time() - t0, 1)})
        preds.append(pd.DataFrame({"model": model_name, "test_subject": s, "video": video[te], "y": y[te], "pred": yp}))
    return pd.DataFrame(rows), pd.concat(preds)


def baseline_b1(data: dict):
    """B1 rule-based nearest-template pada sampel asli (tidak bisa memprediksi NONE)."""
    norm, y, g, video = data["norm"], data["y"][~data["is_aug"]], data["g"][~data["is_aug"]], data["video"][~data["is_aug"]]
    d = lambda a, b: np.degrees(np.arctan2(*(norm[:, b] - norm[:, a])[:, ::-1].T)) % 360  # noqa: E731
    yp = np.array([nearest_letter(r, l)[0] for r, l in zip(d(12, 16), d(11, 15))])
    rows, preds = [], []
    for s in sorted(set(g)):
        m = g == s
        rows.append({"model": "b1_rule", "test_subject": s, **metrics(y[m], yp[m], video[m]),
                     "best_params": "{}", "fit_sec": 0.0})
        preds.append(pd.DataFrame({"model": "b1_rule", "test_subject": s, "video": video[m], "y": y[m], "pred": yp[m]}))
    return pd.DataFrame(rows), pd.concat(preds)


def plot_confusion(pred: pd.DataFrame, title: str, path) -> None:
    fig, ax = plt.subplots(figsize=(13, 12))
    ConfusionMatrixDisplay.from_predictions(pred.y, pred.pred, labels=ALL_CLASSES, normalize="true",
                                            values_format=".2f", ax=ax, colorbar=False, xticks_rotation=90, cmap="Blues")
    for t in ax.texts:
        if t.get_text() in ("0.00", "-0.00"):
            t.set_text("")
        else:
            t.set_fontsize(7)
    ax.set_title(title, loc="left", fontweight="bold")
    fig.tight_layout()
    fig.savefig(path, dpi=120)
    plt.close(fig)


# ---------------------------------------------------------------------------
# Eksperimen
# ---------------------------------------------------------------------------
def exp_ablation(pose_model: str) -> None:
    """Dua sumbu ablation dengan Logistic Regression (cepat):
    (1) set fitur tanpa augmentasi, (2) preset augmentasi pada fitur geo."""
    folds = []
    runs = [(fs, "none") for fs in FEATURE_SETS] + [("geo", a) for a in AUG_PRESETS if a != "none"]
    for fs, aug in runs:
        t0 = time.time()
        data = build_xy(pose_model, fs, aug)
        f, _ = nested_loso(data, "logreg")
        folds.append(f.assign(features=fs, aug=aug))
        print(f"[ablation] {fs:6s} {aug:6s} macro-F1 {f.macro_f1.mean():.4f} ({time.time() - t0:.0f}s)", flush=True)
    folds = pd.concat(folds)
    folds.round(4).to_csv(OUT_DIR / f"ablation_folds_{pose_model}.csv", index=False)
    summ = summarize(folds, ["features", "aug"]).round(4)
    summ.to_csv(OUT_DIR / f"ablation_{pose_model}.csv", index=False)
    print(summ[["features", "aug", "macro_f1_mean", "macro_f1_std", "sign_acc_mean", "none_recall_mean",
                "space_f1_mean"]].to_string(index=False))


def exp_compare(pose_model: str, fs: str, aug: str, models: list[str]) -> None:
    data = build_xy(pose_model, fs, aug)
    f_all, p_all = [], []
    f, p = baseline_b1(data)
    f_all.append(f); p_all.append(p)
    for m in models:
        t0 = time.time()
        f, p = nested_loso(data, m)
        f_all.append(f); p_all.append(p)
        print(f"[compare] {m:7s} macro-F1 {f.macro_f1.mean():.4f} ± {f.macro_f1.std():.4f} ({time.time() - t0:.0f}s)", flush=True)
    folds = pd.concat(f_all)
    tag = f"{pose_model}_{fs}_{aug}"
    folds.round(4).to_csv(OUT_DIR / f"compare_folds_{tag}.csv", index=False)
    preds = pd.concat(p_all)
    preds.to_csv(OUT_DIR / f"compare_predictions_{tag}.csv", index=False)
    summ = summarize(folds, ["model"]).sort_values("macro_f1_mean", ascending=False).round(4)
    summ.to_csv(OUT_DIR / f"compare_{tag}.csv", index=False)
    print(summ[["model", "macro_f1_mean", "macro_f1_std", "sign_acc_mean", "video_acc_mean",
                "none_precision_mean", "none_recall_mean", "space_f1_mean"]].to_string(index=False))
    for m in summ.model:
        plot_confusion(preds[preds.model == m], f"{m} — LOSO ({tag}), macro-F1 "
                       f"{summ.set_index('model').at[m, 'macro_f1_mean']:.3f}",
                       FIGURES_DIR / "modeling" / f"confusion_{m}_{tag}.png")


def classifier_latency(model, X: np.ndarray, n: int = 300) -> float:
    times = []
    for i in range(n):
        x = X[i % len(X)][None]
        t0 = time.perf_counter()
        model.predict(x)
        times.append((time.perf_counter() - t0) * 1000)
    return float(np.median(times))


def exp_final(pose_model: str, fs: str, aug: str, model_name: str) -> None:
    from .export import export_json

    data = build_xy(pose_model, fs, aug)
    X, y, g, is_aug = data["X"], data["y"], data["g"], data["is_aug"]
    est, grid = MODELS[model_name]
    pipe = Pipeline([("scaler", StandardScaler()), ("clf", clone(est))])
    gs = GridSearchCV(pipe, grid, cv=inner_splits(g, is_aug), scoring="f1_macro", n_jobs=N_JOBS, refit=True)
    gs.fit(X, y)
    model = gs.best_estimator_
    lat = classifier_latency(model, X[~is_aug])
    meta = {
        "model": model_name, "pose_model": pose_model, "features": fs, "aug": aug,
        "feature_names": FEATURE_SETS[fs][1], "feature_version": FEATURE_VERSION,
        "classes": [str(c) for c in model.classes_],
        "best_params": {k.replace("clf__", ""): v for k, v in gs.best_params_.items()},
        # skor pemilihan hyperparameter (sedikit optimistis bila dipakai sebagai hasil akhir)
        "cv_macro_f1_loso": round(float(gs.best_score_), 4),
        "n_train": int(len(y)), "n_train_original": int((~is_aug).sum()),
        "latency_ms_python_single": round(lat, 3),
        "trained_at": time.strftime("%Y-%m-%d %H:%M"),
    }
    # angka yang dilaporkan: nested LOSO dari `--exp compare` (bila sudah dijalankan)
    folds_csv = OUT_DIR / f"compare_folds_{pose_model}_{fs}_{aug}.csv"
    if folds_csv.exists():
        folds = pd.read_csv(folds_csv)
        f1 = folds.loc[folds.model == model_name, "macro_f1"]
        if len(f1):
            meta["nested_loso_macro_f1"] = round(float(f1.mean()), 4)
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    stem = f"classifier_{pose_model}_{model_name}_{fs}_{aug}"
    joblib.dump({"pipeline": model, "meta": meta}, MODELS_DIR / f"{stem}.joblib")
    (MODELS_DIR / f"{stem}.meta.json").write_text(json.dumps(meta, indent=2))
    exported = export_json(model, meta, MODELS_DIR / f"{stem}.json")
    if exported:
        from .export import predict_json
        d = json.loads(exported.read_text())
        Xo = X[~is_aug]
        proba_json = predict_json(d, Xo)
        agree = np.mean(np.array(d["classes"])[proba_json.argmax(1)] == model.predict(Xo))
        max_diff = np.abs(proba_json - model.predict_proba(Xo)).max()
        meta["json_parity"] = {"label_agreement": float(agree), "max_proba_diff": float(max_diff)}
        (MODELS_DIR / f"{stem}.meta.json").write_text(json.dumps(meta, indent=2))
        print(f"Paritas JSON vs sklearn: label sama {agree:.4%}, selisih probabilitas maks {max_diff:.2e}")
    print(json.dumps(meta, indent=2))
    print(f"Model -> models/{stem}.joblib" + (f" + {exported.relative_to(ROOT)}" if exported else ""))


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--exp", choices=["ablation", "compare", "final"], required=True)
    ap.add_argument("--pose-model", default="full", choices=["lite", "full"])
    ap.add_argument("--features", default="geo", choices=list(FEATURE_SETS))
    ap.add_argument("--aug", default="full", choices=list(AUG_PRESETS))
    ap.add_argument("--models", nargs="*", default=list(MODELS))
    ap.add_argument("--model", default="mlp", choices=list(MODELS))
    args = ap.parse_args()
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    (FIGURES_DIR / "modeling").mkdir(parents=True, exist_ok=True)
    t0 = time.time()
    if args.exp == "ablation":
        exp_ablation(args.pose_model)
    elif args.exp == "compare":
        exp_compare(args.pose_model, args.features, args.aug, args.models)
    else:
        exp_final(args.pose_model, args.features, args.aug, args.model)
    print(f"Total {time.time() - t0:.0f}s")


if __name__ == "__main__":
    main()
