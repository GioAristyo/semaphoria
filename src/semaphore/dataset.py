"""Bangun dataset sampel untuk training dari cache landmark.

Tiap sampel = satu frame, disimpan sebagai koordinat ternormalisasi badan (33x2) supaya augmentasi
bisa dilakukan di level landmark sebelum fitur dihitung.

Sampling (dari temuan EDA #1 & #7):
- frame hold: maksimal HOLD_PER_VIDEO frame per video, diambil merata -> tiap video/subjek berbobot setara;
- frame `outside` (>= 1 s dari hold) -> kelas NONE, maksimal NONE_PER_VIDEO per video;
- frame `margin` (< 1 s dari batas hold) dibuang karena ambigu.

Output: data/processed/samples_{model}.npz
  norm (N,33,2) float32 · label (N,) · subject (N,) · video_id (N,) · frame (N,)
Pakai:  PYTHONPATH=src .venv/bin/python -m semaphore.dataset --model full
"""

from __future__ import annotations

import argparse

import numpy as np
import pandas as pd

from .config import CLASSES, METADATA_CSV, PROCESSED_DIR, ROOT, TARGET_FPS
from .extract_landmarks import POSE_MODELS, load
from .features import normalize_body

NONE_LABEL = "NONE"
ALL_CLASSES = CLASSES + [NONE_LABEL]      # 29 kelas untuk model
HOLD_PER_VIDEO = 60
NONE_PER_VIDEO = 20
NONE_MARGIN_SEC = 1.0


def _evenly(idx: np.ndarray, k: int) -> np.ndarray:
    if len(idx) <= k:
        return idx
    return idx[np.linspace(0, len(idx) - 1, k).round().astype(int)]


def build_samples(model: str, hold_per_video: int = HOLD_PER_VIDEO, none_per_video: int = NONE_PER_VIDEO) -> dict:
    md = pd.read_csv(METADATA_CSV)
    margin = int(round(NONE_MARGIN_SEC * TARGET_FPS))
    norms, labels, subjects, vids, frames = [], [], [], [], []
    for r in md.itertuples():
        z = load(r.video_id, model)
        det = z["detected"]
        f = np.arange(len(det))
        hold_idx = f[(f >= r.hold_start_frame) & (f <= r.hold_end_frame) & det]
        out_idx = f[((f < r.hold_start_frame - margin) | (f > r.hold_end_frame + margin)) & det]
        for idx, lab in ((_evenly(hold_idx, hold_per_video), r.label), (_evenly(out_idx, none_per_video), NONE_LABEL)):
            if len(idx) == 0:
                continue
            norms.append(normalize_body(z["lm"][idx], int(z["width"]), int(z["height"])))
            labels += [lab] * len(idx)
            subjects += [r.subject_id] * len(idx)
            vids += [r.video_id] * len(idx)
            frames.append(idx)
    return {
        "norm": np.concatenate(norms).astype(np.float32),
        "label": np.array(labels), "subject": np.array(subjects),
        "video_id": np.array(vids), "frame": np.concatenate(frames),
    }


def load_samples(model: str = "full") -> dict:
    with np.load(PROCESSED_DIR / f"samples_{model}.npz") as z:
        return {k: z[k] for k in z.files}


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--model", choices=POSE_MODELS, default="full")
    args = ap.parse_args()
    s = build_samples(args.model)
    out = PROCESSED_DIR / f"samples_{args.model}.npz"
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(out, **s)
    df = pd.DataFrame({"label": s["label"], "subject": s["subject"]})
    print(f"{len(df)} sampel -> {out.relative_to(ROOT)}")
    print(df.pivot_table(index="subject", columns=df.label == NONE_LABEL, aggfunc="size")
          .rename(columns={False: "hold", True: "NONE"}).to_string())


if __name__ == "__main__":
    main()
