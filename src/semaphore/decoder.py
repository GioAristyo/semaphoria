"""Decoder temporal: probabilitas per frame -> huruf/teks yang di-commit.

Implementasi acuan Python untuk web/js/decoder.js (logika harus identik).

Aturan:
1. Smoothing probabilitas: EMA  p_s = alpha * p_t + (1 - alpha) * p_s
2. Kandidat = argmax(p_s). Kandidat dianggap "stabil" bila sama selama >= hold_ms dan
   confidence p_s[kandidat] >= threshold.
3. Kandidat stabil yang bukan NONE di-COMMIT sekali. Setelah commit, decoder "terkunci":
   huruf berikutnya baru bisa di-commit setelah pose berubah (kandidat stabil berbeda, termasuk NONE).
   -> huruf ganda (mis. "LL") butuh turun ke pose istirahat sebentar di antaranya.
4. Token khusus: SPACE -> " ", NUMERALS -> TOGGLE mode angka (sekali masuk, sekali lagi keluar),
   J (di mode angka) juga kembali ke mode huruf. Di mode angka A-I -> 1-9, K -> 0.

Pakai (tuning & evaluasi di sekuens video asli, out-of-fold per subjek):
  PYTHONPATH=src .venv/bin/python -m semaphore.decoder --tune
"""

from __future__ import annotations

import argparse
import itertools
import json
from dataclasses import asdict, dataclass

import numpy as np
import pandas as pd

from .config import METADATA_CSV, MODELS_DIR, REPORTS_DIR, ROOT, TARGET_FPS
from .dataset import NONE_LABEL
from .semaphore_table import LETTERS_FOLLOW, NUMERAL_MAP


@dataclass
class DecoderConfig:
    alpha: float = 0.5        # bobot frame baru pada EMA (1.0 = tanpa smoothing)
    threshold: float = 0.7    # confidence minimum kandidat
    hold_ms: float = 300.0    # lama kandidat harus stabil sebelum commit


@dataclass
class Event:
    t_ms: float
    token: str        # label mentah: "A".."Z", "SPACE", "NUMERALS"
    text: str         # teks yang ditambahkan ("A", "1", " ", "" untuk token mode)


class Decoder:
    def __init__(self, classes: list[str], cfg: DecoderConfig = DecoderConfig()):
        self.classes = list(classes)
        self.cfg = cfg
        self.none_idx = self.classes.index(NONE_LABEL)
        self.reset()

    def reset(self) -> None:
        self.p = None
        self.cand = None
        self.cand_since = None
        self.locked = None          # label terakhir yang di-commit (menunggu pose berubah)
        self.numeric = False
        self.text = ""
        self.events: list[Event] = []

    def map_token(self, token: str) -> str:
        """Token -> teks, sekaligus mengatur mode angka."""
        if token == "SPACE":
            return " "
        if token == "NUMERALS":
            self.numeric = not self.numeric
            return ""
        if self.numeric:
            if token == LETTERS_FOLLOW:
                self.numeric = False
                return ""
            return NUMERAL_MAP.get(token, token)
        return token

    def step(self, proba: np.ndarray, t_ms: float) -> dict:
        """Proses satu frame. Return state untuk UI."""
        a = self.cfg.alpha
        self.p = proba.copy() if self.p is None else a * proba + (1 - a) * self.p
        k = int(np.argmax(self.p))
        conf = float(self.p[k])
        label = self.classes[k]
        if label != self.cand:
            self.cand, self.cand_since = label, t_ms
        stable = conf >= self.cfg.threshold and (t_ms - self.cand_since) >= self.cfg.hold_ms
        committed = None
        if stable:
            if label != self.locked:
                if label != NONE_LABEL:
                    text = self.map_token(label)
                    self.text += text
                    committed = Event(t_ms, label, text)
                    self.events.append(committed)
                self.locked = label
        return {"label": label, "conf": conf, "stable": stable, "committed": committed,
                "progress": (min(1.0, (t_ms - self.cand_since) / self.cfg.hold_ms) if self.cfg.hold_ms > 0 else 1.0)
                if conf >= self.cfg.threshold else 0.0}

    def run(self, probas: np.ndarray, fps: float = TARGET_FPS) -> list[Event]:
        self.reset()
        for i, p in enumerate(probas):
            self.step(p, i * 1000.0 / fps)
        return self.events


# ---------------------------------------------------------------------------
# Evaluasi pada sekuens video asli (probabilitas out-of-fold per subjek)
# ---------------------------------------------------------------------------
def out_of_fold_probas(pose_model: str = "full", C: float = 10.0) -> dict:
    """Untuk tiap subjek s: latih Logistic Regression di 3 subjek lain (fitur geo, tanpa augmentasi),
    lalu prediksi probabilitas SEMUA frame tiap video subjek s (termasuk transisi)."""
    from sklearn.linear_model import LogisticRegression
    from sklearn.pipeline import Pipeline
    from sklearn.preprocessing import StandardScaler

    from .dataset import load_samples
    from .extract_landmarks import load
    from .features import geo_features, normalize_body

    s = load_samples(pose_model)
    X = geo_features(s["norm"])
    md = pd.read_csv(METADATA_CSV)
    out = {}
    classes = None
    for subj in sorted(set(s["subject"])):
        tr = s["subject"] != subj
        clf = Pipeline([("scaler", StandardScaler()),
                        ("clf", LogisticRegression(C=C, max_iter=3000, class_weight="balanced"))]).fit(X[tr], s["label"][tr])
        classes = [str(c) for c in clf.classes_]
        for r in md[md.subject_id == subj].itertuples():
            z = load(r.video_id, pose_model)
            norm = normalize_body(z["lm"], int(z["width"]), int(z["height"]))
            out[r.video_id] = clf.predict_proba(geo_features(norm))
    return {"classes": classes, "probas": out}


def edit_distance(a: list[str], b: list[str]) -> int:
    d = np.arange(len(b) + 1)
    for i, x in enumerate(a, 1):
        prev, d[0] = d[0], i
        for j, y in enumerate(b, 1):
            prev, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, prev + (x != y))
    return int(d[-1])


MAX_HOLD_MS = 900   # batas latensi saat memilih konfigurasi terbaik

SENTENCES = ["PRAMUKA", "SALAM PRAMUKA", "SEMAPHORE", "HALO", "TUNAS KELAPA", "JAMBORE",
             "SIAP", "PANDU", "QUIZ", "WAXY"]


def evaluate(oof: dict, cfg: DecoderConfig) -> dict:
    md = pd.read_csv(METADATA_CSV)
    classes, probas = oof["classes"], oof["probas"]
    dec = Decoder(classes, cfg)
    # (1) mode huruf: tiap video harus menghasilkan tepat 1 token = label-nya
    exact, ins, dele, lat = 0, 0, 0, []
    for r in md.itertuples():
        ev = dec.run(probas[r.video_id])
        toks = [e.token for e in ev]
        exact += toks == [r.label]
        dele += r.label not in toks
        ins += len(toks) - (r.label in toks)       # token selain label yang benar = huruf "nyasar"
        hit = [e.t_ms for e in ev if e.token == r.label]
        if hit:
            lat.append(hit[0] - r.hold_start_sec * 1000)
    # (2) mode kalimat sintetis: sambung video satu subjek sesuai kalimat
    vid = md.set_index(["subject_id", "label"]).video_id
    errs, total = 0, 0
    for subj in sorted(md.subject_id.unique()):
        for sent in SENTENCES:
            seq = ["SPACE" if ch == " " else ch for ch in sent]
            P = np.concatenate([probas[vid.loc[(subj, t)]] for t in seq])
            toks = [e.token for e in dec.run(P)]
            errs += edit_distance(toks, seq)
            total += len(seq)
    n = len(md)
    return {**asdict(cfg), "video_exact": exact / n, "video_missed": dele / n, "extra_tokens": ins,
            "commit_latency_ms_median": float(np.median(lat)) if lat else np.nan, "sentence_cer": errs / total}


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--tune", action="store_true")
    ap.add_argument("--pose-model", default="full")
    args = ap.parse_args()
    oof = out_of_fold_probas(args.pose_model)
    grid = [DecoderConfig(a, t, h) for a, t, h in itertools.product(
        [0.3, 0.5, 0.7, 1.0], [0.5, 0.6, 0.7, 0.8, 0.9], [300, 500, 700, 900, 1100, 1300])]
    if not args.tune:
        grid = [DecoderConfig()]
    rows = [evaluate(oof, c) for c in grid]
    df = pd.DataFrame(rows).sort_values(["sentence_cer", "extra_tokens", "hold_ms"]).reset_index(drop=True)
    out = REPORTS_DIR / "modeling" / f"decoder_tuning_{args.pose_model}.csv"
    df.round(4).to_csv(out, index=False)
    print(df.head(12).round(4).to_string())
    print("\nTerbaik per hold_ms:")
    print(df.groupby("hold_ms").head(1).sort_values("hold_ms").round(4).to_string(index=False))
    # Pilih konfigurasi terbaik dengan batas latensi: hold <= MAX_HOLD_MS (target commit <= 1 detik)
    best = df[df.hold_ms <= MAX_HOLD_MS].iloc[0]
    cfg = {"alpha": float(best.alpha), "threshold": float(best.threshold), "hold_ms": float(best.hold_ms)}
    (MODELS_DIR / f"decoder_{args.pose_model}.json").write_text(json.dumps(
        {**cfg, "tuned_on": "sekuens video asli, probabilitas out-of-fold per subjek",
         "metrics": {k: (None if pd.isna(best[k]) else float(best[k])) for k in
                     ["video_exact", "video_missed", "extra_tokens", "commit_latency_ms_median", "sentence_cer"]}}, indent=2))
    print(f"\nTerbaik -> models/decoder_{args.pose_model}.json : {cfg}")
    print(f"Hasil tuning -> {out.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
