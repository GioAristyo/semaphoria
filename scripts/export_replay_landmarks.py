"""Ekspor landmark (cache Python) beberapa video yang disambung -> JSON untuk mode replay web.

Mode replay (`?video=...&replay=...`) memutar video sambil memakai landmark ini, tanpa MediaPipe JS.
Gunanya: menguji alur fitur -> classifier -> decoder -> UI di browser tanpa WebGL / tanpa kamera.

Pakai:
  PYTHONPATH=src .venv/bin/python scripts/export_replay_landmarks.py S2_H S2_A S2_L S2_O --out web/dev/halo_landmarks.json
"""

import argparse
import json
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
from semaphore.config import TARGET_FPS  # noqa: E402
from semaphore.extract_landmarks import load  # noqa: E402


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("videos", nargs="+")
    ap.add_argument("--model", default="full")
    ap.add_argument("--out", required=True)
    args = ap.parse_args()
    frames, W, H = [], None, None
    for vid in args.videos:
        z = load(vid, args.model)
        W, H = int(z["width"]), int(z["height"])
        for lm, det in zip(z["lm"], z["detected"]):
            frames.append(np.round(lm[:, [0, 1, 3]], 4).tolist() if det else None)
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps({"fps": TARGET_FPS, "width": W, "height": H, "videos": args.videos, "frames": frames},
                              separators=(",", ":")))
    print(f"{len(frames)} frame -> {out}")


if __name__ == "__main__":
    main()
