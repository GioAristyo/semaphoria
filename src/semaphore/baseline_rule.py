"""Baseline B1: klasifikasi rule-based geometris (tanpa training) pada frame hold.

Sudut tiap lengan dikuantisasi ke 8 arah lalu dicocokkan ke semaphore_table. Karena tidak ada
training, evaluasi di seluruh data tidak bocor (tidak perlu LOSO). Juga berfungsi sebagai
sanity check bahwa konvensi koordinat landmark == konvensi tabel.

Varian metode:
  - quantize : kuantisasi tiap lengan ke 8 arah secara independen -> lookup (bisa '?' jika pasangan tidak valid)
  - nearest  : template terdekat (total selisih sudut kedua lengan minimum) -> selalu huruf valid
Varian segmen lengan: shoulder_wrist, elbow_wrist (lengan bawah).
Catatan: (S, S) dipetakan ke SPACE (belum ada cek tangan menyilang), jadi B1 belum bisa
membedakan SPACE dari pose istirahat -> hanya dievaluasi pada frame hold.

Pakai:  PYTHONPATH=src .venv/bin/python -m semaphore.baseline_rule --model full
Output: reports/baseline_rule_{model}.csv + reports/figures/confusion_rule_{model}_{method}_{segment}.png
"""

from __future__ import annotations

import argparse

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import pandas as pd
from sklearn.metrics import ConfusionMatrixDisplay, accuracy_score, f1_score

from .config import CLASSES, FIGURES_DIR, METADATA_CSV, REPORTS_DIR, ROOT
from .extract_landmarks import POSE_MODELS, load
from .features import arm_angles
from .semaphore_table import classify_angles, nearest_letter

SEGMENTS = ("shoulder_wrist", "elbow_wrist")
METHODS = ("quantize", "nearest")
UNKNOWN = "?"


def predict_hold_frames(model: str, segment: str, method: str = "quantize") -> pd.DataFrame:
    md = pd.read_csv(METADATA_CSV)
    rows = []
    for r in md.itertuples():
        z = load(r.video_id, model)
        sl = slice(r.hold_start_frame, r.hold_end_frame + 1)
        lm, det = z["lm"][sl], z["detected"][sl]
        ra, la = arm_angles(lm, int(z["width"]), int(z["height"]), segment)
        for i in range(len(det)):
            if not det[i]:
                pred = None
            elif method == "nearest":
                pred = nearest_letter(ra[i], la[i])[0]
            else:
                pred = classify_angles(ra[i], la[i])
            rows.append((r.video_id, r.subject_id, r.label, pred or UNKNOWN))
    return pd.DataFrame(rows, columns=["video_id", "subject_id", "label", "pred"])


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--model", choices=POSE_MODELS, default="full")
    args = ap.parse_args()

    summary = []
    FIGURES_DIR.mkdir(parents=True, exist_ok=True)
    for method, seg in [(m, s) for m in METHODS for s in SEGMENTS]:
        df = predict_hold_frames(args.model, seg, method)
        acc = accuracy_score(df.label, df.pred)
        f1 = f1_score(df.label, df.pred, labels=CLASSES, average="macro", zero_division=0)
        per_subj = df.assign(ok=df.label == df.pred).groupby("subject_id").ok.mean()
        # per video: mayoritas prediksi frame hold
        vid = df.groupby("video_id").agg(label=("label", "first"),
                                         pred=("pred", lambda s: s.value_counts().index[0]))
        vid_acc = (vid.label == vid.pred).mean()
        summary.append({"method": method, "segment": seg, "frame_acc": acc, "frame_macro_f1": f1, "video_acc": vid_acc,
                        **{f"acc_{k}": v for k, v in per_subj.items()}})

        per_class = df.assign(ok=df.label == df.pred).groupby("label").ok.mean().sort_values()
        print(f"\n== {args.model} / {method} / {seg}: frame acc {acc:.3f}, macro-F1 {f1:.3f}, video acc {vid_acc:.3f}")
        print("Per subjek:", per_subj.round(3).to_dict())
        print("5 kelas terburuk:", per_class.head(5).round(3).to_dict())
        top_err = df[df.label != df.pred].groupby(["label", "pred"]).size().sort_values(ascending=False)
        print("Kesalahan terbanyak (label -> pred):", top_err.head(8).to_dict())

        fig, ax = plt.subplots(figsize=(13, 12))
        ConfusionMatrixDisplay.from_predictions(
            df.label, df.pred, labels=CLASSES + [UNKNOWN], normalize="true",
            values_format=".1f", ax=ax, colorbar=False, xticks_rotation=90, cmap="Blues")
        for t in ax.texts:
            if t.get_text() in ("0.0", "-0.0"):
                t.set_text("")
        ax.set_title(f"B1 rule-based ({args.model}, {method}, {seg}) — acc {acc:.3f}, macro-F1 {f1:.3f}")
        fig.tight_layout()
        fig.savefig(FIGURES_DIR / f"confusion_rule_{args.model}_{method}_{seg}.png", dpi=110)
        plt.close(fig)

    out = REPORTS_DIR / f"baseline_rule_{args.model}.csv"
    pd.DataFrame(summary).round(4).to_csv(out, index=False)
    print(f"\nRingkasan -> {out.relative_to(ROOT)}")
    print(pd.DataFrame(summary).round(4).to_string(index=False))


if __name__ == "__main__":
    main()
