"""Benchmark latensi MediaPipe Pose Landmarker di CPU (satu proses, tanpa beban lain).

Angka infer_ms di cache landmark diukur saat 4 proses berjalan paralel, jadi lebih lambat dari
kondisi demo. Script ini mengukur latensi "bersih" per model & resolusi input.
Catatan: ini Python; di browser (WASM/WebGL) angkanya bisa berbeda -> ukur ulang di web.

Pakai:  PYTHONPATH=src .venv/bin/python -m semaphore.benchmark_pose --video S1_A
Output: reports/benchmark_pose.csv
"""

from __future__ import annotations

import argparse
import time

import cv2
import numpy as np
import pandas as pd

from .config import METADATA_CSV, REPORTS_DIR, ROOT, TARGET_FPS
from .extract_landmarks import make_landmarker, model_path


def bench(video: str, model: str, height: int, n_frames: int, warmup: int = 10) -> dict:
    import mediapipe as mp

    md = pd.read_csv(METADATA_CSV).set_index("video_id")
    cap = cv2.VideoCapture(str(ROOT / md.at[video, "cfr_path"]))
    frames = []
    while len(frames) < n_frames + warmup:
        ok, f = cap.read()
        if not ok:
            cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
            continue
        if f.shape[0] != height:
            f = cv2.resize(f, (round(f.shape[1] * height / f.shape[0]), height), interpolation=cv2.INTER_AREA)
        frames.append(cv2.cvtColor(f, cv2.COLOR_BGR2RGB))
    cap.release()

    times = []
    with make_landmarker(model) as lmk:
        for i, f in enumerate(frames):
            img = mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(f))
            t0 = time.perf_counter()
            lmk.detect_for_video(img, int(i * 1000 / TARGET_FPS))
            if i >= warmup:
                times.append((time.perf_counter() - t0) * 1000)
    t = np.array(times)
    return {"model": model, "input_height": height, "n_frames": len(t),
            "ms_median": np.median(t), "ms_p95": np.percentile(t, 95), "fps_equiv": 1000 / np.median(t)}


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--video", default="S1_A")
    ap.add_argument("--frames", type=int, default=200)
    ap.add_argument("--models", nargs="*", default=["lite", "full"])
    ap.add_argument("--heights", nargs="*", type=int, default=[720, 480])
    args = ap.parse_args()

    rows = [bench(args.video, m, h, args.frames)
            for m in args.models if model_path(m).exists() for h in args.heights]
    df = pd.DataFrame(rows).round(2)
    out = REPORTS_DIR / "benchmark_pose.csv"
    df.to_csv(out, index=False)
    print(df.to_string(index=False))
    print(f"-> {out.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
