"""Ekstraksi landmark MediaPipe Pose Landmarker dari video CFR -> cache .npz per video.

Output: data/landmarks/{model}/{video_id}.npz berisi
  lm          float32 (T, 33, 5)  koordinat ternormalisasi gambar [x, y, z, visibility, presence]
                                   (x, y dalam 0..1 relatif lebar/tinggi frame; NaN jika pose tidak terdeteksi)
  world       float32 (T, 33, 3)  koordinat dunia (meter, origin di tengah pinggul)
  detected    bool    (T,)        apakah pose terdeteksi di frame itu
  timestamp_ms int64  (T,)        = frame * 1000 / 30
  infer_ms    float32 (T,)        waktu inferensi per frame (untuk laporan latensi)
  width, height, fps, model       info tambahan

Model .task diunduh dari Google (storage.googleapis.com/mediapipe-models) ke models/mediapipe/.
Video diproses dengan running_mode=VIDEO (ada tracking antar-frame) -- sama seperti mode di web.

Pakai:  PYTHONPATH=src .venv/bin/python -m semaphore.extract_landmarks --model full --workers 4
"""

from __future__ import annotations

import argparse
import time
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path

import cv2
import numpy as np
import pandas as pd

from .config import LANDMARKS_DIR, METADATA_CSV, MODELS_DIR, ROOT, TARGET_FPS

POSE_MODELS = ("lite", "full", "heavy")
N_LANDMARKS = 33


def model_path(model: str) -> Path:
    return MODELS_DIR / "mediapipe" / f"pose_landmarker_{model}.task"


def make_landmarker(model: str):
    from mediapipe.tasks.python import BaseOptions, vision

    opts = vision.PoseLandmarkerOptions(
        base_options=BaseOptions(model_asset_path=str(model_path(model))),
        running_mode=vision.RunningMode.VIDEO,
        num_poses=1,
    )
    return vision.PoseLandmarker.create_from_options(opts)


def extract_video(video_path: Path, model: str) -> dict:
    import mediapipe as mp

    cap = cv2.VideoCapture(str(video_path))
    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    lms, worlds, detected, ts, infer = [], [], [], [], []
    with make_landmarker(model) as landmarker:
        i = 0
        while True:
            ok, frame = cap.read()
            if not ok:
                break
            t_ms = int(round(i * 1000 / TARGET_FPS))
            image = mp.Image(image_format=mp.ImageFormat.SRGB,
                             data=cv2.cvtColor(frame, cv2.COLOR_BGR2RGB))
            t0 = time.perf_counter()
            res = landmarker.detect_for_video(image, t_ms)
            infer.append((time.perf_counter() - t0) * 1000)

            lm = np.full((N_LANDMARKS, 5), np.nan, np.float32)
            wd = np.full((N_LANDMARKS, 3), np.nan, np.float32)
            if res.pose_landmarks:
                lm[:] = [(p.x, p.y, p.z, p.visibility, p.presence) for p in res.pose_landmarks[0]]
                wd[:] = [(p.x, p.y, p.z) for p in res.pose_world_landmarks[0]]
            lms.append(lm)
            worlds.append(wd)
            detected.append(bool(res.pose_landmarks))
            ts.append(t_ms)
            i += 1
    cap.release()
    return {
        "lm": np.stack(lms), "world": np.stack(worlds), "detected": np.array(detected),
        "timestamp_ms": np.array(ts, np.int64), "infer_ms": np.array(infer, np.float32),
        "width": width, "height": height, "fps": TARGET_FPS, "model": model,
    }


def _job(video_id: str, cfr_path: str, model: str, out: str) -> tuple[str, int, float, float]:
    data = extract_video(ROOT / cfr_path, model)
    out_path = Path(out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(out_path, **data)
    return video_id, len(data["detected"]), float(data["detected"].mean()), float(np.median(data["infer_ms"]))


def load(video_id: str, model: str = "full") -> dict:
    """Muat cache landmark satu video."""
    with np.load(LANDMARKS_DIR / model / f"{video_id}.npz") as z:
        return {k: z[k] for k in z.files}


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--model", choices=POSE_MODELS, default="full")
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--only", nargs="*", help="video_id tertentu saja (untuk uji)")
    args = ap.parse_args()

    if not model_path(args.model).exists():
        raise SystemExit(f"Model {model_path(args.model)} belum ada. Unduh dari "
                         f"https://storage.googleapis.com/mediapipe-models/pose_landmarker/"
                         f"pose_landmarker_{args.model}/float16/latest/pose_landmarker_{args.model}.task")

    md = pd.read_csv(METADATA_CSV)
    if args.only:
        md = md[md.video_id.isin(args.only)]
    out_dir = LANDMARKS_DIR / args.model
    jobs = [(r.video_id, r.cfr_path, args.model, str(out_dir / f"{r.video_id}.npz"))
            for r in md.itertuples() if args.force or not (out_dir / f"{r.video_id}.npz").exists()]
    print(f"[{args.model}] {len(jobs)} video perlu diekstrak -> {out_dir.relative_to(ROOT)}")

    t0 = time.time()
    with ProcessPoolExecutor(max_workers=args.workers) as pool:
        futs = [pool.submit(_job, *j) for j in jobs]
        for i, fut in enumerate(as_completed(futs), 1):
            vid, n, det, ms = fut.result()
            print(f"[{i}/{len(jobs)}] {vid}: {n} frame, terdeteksi {det:.1%}, median {ms:.1f} ms/frame "
                  f"({time.time() - t0:.0f}s)", flush=True)
    print(f"Selesai dalam {time.time() - t0:.0f}s")


if __name__ == "__main__":
    main()
