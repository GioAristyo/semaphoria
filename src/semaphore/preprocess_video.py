"""Re-encode semua video mentah ke CFR 30 fps, 720p -> data/interim/{subject}/{video_id}.mp4.

Alasan: video mentah VFR (fps nominal 30, ~26, bahkan 120 padahal nyatanya ~28 fps), sehingga
konversi detik -> nomor frame dengan total_frames/fps tidak akurat. Setelah CFR, frame i = detik i/30.

Pakai:  .venv/bin/python -m semaphore.preprocess_video [--workers 3] [--force]
(jalankan dari folder src/ atau set PYTHONPATH=src)
"""

from __future__ import annotations

import argparse
import time
from concurrent.futures import ThreadPoolExecutor, as_completed

from .config import INTERIM_DIR, RAW_DIR, TARGET_FPS, TARGET_HEIGHT
from .video_utils import reencode_cfr


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--workers", type=int, default=3, help="jumlah ffmpeg paralel")
    ap.add_argument("--force", action="store_true", help="timpa file yang sudah ada")
    args = ap.parse_args()

    jobs = []
    for src in sorted(RAW_DIR.glob("*/*.mp4")):
        dst = INTERIM_DIR / src.parent.name / src.name
        if dst.exists() and not args.force:
            continue
        jobs.append((src, dst))
    print(f"{len(jobs)} video perlu di-re-encode")

    t0 = time.time()
    with ThreadPoolExecutor(max_workers=args.workers) as pool:
        futs = {pool.submit(reencode_cfr, s, d, TARGET_FPS, TARGET_HEIGHT): s for s, d in jobs}
        for i, fut in enumerate(as_completed(futs), 1):
            fut.result()
            print(f"[{i}/{len(jobs)}] {futs[fut].name}  ({time.time() - t0:.0f}s)", flush=True)
    print(f"Selesai dalam {time.time() - t0:.0f}s")


if __name__ == "__main__":
    main()
