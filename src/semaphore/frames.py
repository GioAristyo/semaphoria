"""Tabel indeks per frame + laporan kualitas deteksi landmark.

Output:
  data/processed/frames_{model}.csv  satu baris per frame (semua video):
      video_id, subject_id, label, frame, t_sec, phase, frame_label,
      detected, arm_vis_min, infer_ms
    phase       : "hold" (dalam window hold), "margin" (< NONE_MARGIN_SEC dari batas hold),
                  "outside" (>= NONE_MARGIN_SEC dari window hold)
    frame_label : label huruf untuk frame hold; "NONE" untuk frame outside; kosong untuk margin
                  (ambigu -> jangan dipakai training)
  reports/landmark_quality_{model}.csv  ringkasan kualitas per subjek

Kenapa margin 1 detik: anotasi hold konservatif -- pose sering sudah tercapai ±0,5 s sebelum
hold_start dan masih bertahan setelah hold_end.

Pakai:  PYTHONPATH=src .venv/bin/python -m semaphore.frames --model full
"""

from __future__ import annotations

import argparse

import numpy as np
import pandas as pd

from .config import METADATA_CSV, PROCESSED_DIR, REPORTS_DIR, ROOT, TARGET_FPS
from .extract_landmarks import POSE_MODELS, load
from .features import ARM_LANDMARKS

NONE_MARGIN_SEC = 1.0
VIS_THRESHOLD = 0.5


def build_frame_index(model: str) -> pd.DataFrame:
    md = pd.read_csv(METADATA_CSV)
    margin = int(round(NONE_MARGIN_SEC * TARGET_FPS))
    parts = []
    for r in md.itertuples():
        z = load(r.video_id, model)
        n = len(z["detected"])
        frame = np.arange(n)
        in_hold = (frame >= r.hold_start_frame) & (frame <= r.hold_end_frame)
        far = (frame < r.hold_start_frame - margin) | (frame > r.hold_end_frame + margin)
        phase = np.where(in_hold, "hold", np.where(far, "outside", "margin"))
        frame_label = np.where(in_hold, r.label, np.where(far, "NONE", ""))
        vis = z["lm"][:, ARM_LANDMARKS, 3]
        parts.append(pd.DataFrame({
            "video_id": r.video_id, "subject_id": r.subject_id, "label": r.label,
            "frame": frame, "t_sec": np.round(frame / TARGET_FPS, 3),
            "phase": phase, "frame_label": frame_label,
            "detected": z["detected"],
            "arm_vis_min": np.round(np.nan_to_num(vis.min(axis=1), nan=0.0), 4),
            "infer_ms": np.round(z["infer_ms"], 2),
        }))
    return pd.concat(parts, ignore_index=True)


def quality_report(fr: pd.DataFrame) -> pd.DataFrame:
    hold = fr[fr.phase == "hold"]
    g_all, g_hold = fr.groupby("subject_id"), hold.groupby("subject_id")
    rep = pd.DataFrame({
        "frames_total": g_all.size(),
        "detect_rate_all": g_all.detected.mean(),
        "frames_hold": g_hold.size(),
        "detect_rate_hold": g_hold.detected.mean(),
        "hold_arm_vis_ok": g_hold.arm_vis_min.apply(lambda s: (s >= VIS_THRESHOLD).mean()),
        "frames_none": fr[fr.phase == "outside"].groupby("subject_id").size(),
        "infer_ms_median": g_all.infer_ms.median(),
        "infer_ms_p95": g_all.infer_ms.quantile(0.95),
    })
    total = pd.DataFrame({
        "frames_total": [len(fr)], "detect_rate_all": [fr.detected.mean()],
        "frames_hold": [len(hold)], "detect_rate_hold": [hold.detected.mean()],
        "hold_arm_vis_ok": [(hold.arm_vis_min >= VIS_THRESHOLD).mean()],
        "frames_none": [(fr.phase == "outside").sum()],
        "infer_ms_median": [fr.infer_ms.median()], "infer_ms_p95": [fr.infer_ms.quantile(0.95)],
    }, index=["ALL"])
    return pd.concat([rep, total]).round(4)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--model", choices=POSE_MODELS, default="full")
    args = ap.parse_args()

    fr = build_frame_index(args.model)
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    out = PROCESSED_DIR / f"frames_{args.model}.csv"
    fr.to_csv(out, index=False)
    print(f"{len(fr)} frame -> {out.relative_to(ROOT)}")
    print(fr.phase.value_counts().to_string())

    rep = quality_report(fr)
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    rep_path = REPORTS_DIR / f"landmark_quality_{args.model}.csv"
    rep.to_csv(rep_path, index_label="subject_id")
    print(f"\nKualitas landmark ({args.model}) -> {rep_path.relative_to(ROOT)}")
    print(rep.to_string())

    bad = fr[(fr.phase == "hold") & (~fr.detected | (fr.arm_vis_min < VIS_THRESHOLD))]
    if len(bad):
        print(f"\nFrame hold bermasalah per video (top 10):")
        print(bad.groupby("video_id").size().sort_values(ascending=False).head(10).to_string())


if __name__ == "__main__":
    main()
