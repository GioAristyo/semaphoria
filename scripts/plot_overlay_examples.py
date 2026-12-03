"""Gambar overlay skeleton lengan + arah terkuantisasi + prediksi B1 pada contoh frame hold.

Untuk tiap kelas yang diminta, ambil satu frame hold yang SALAH diprediksi B1 (jika ada; kalau tidak,
frame tengah hold) -> grid gambar. Dipakai untuk verifikasi landmark & analisis error.

Pakai:  PYTHONPATH=src .venv/bin/python scripts/plot_overlay_examples.py --model full --labels O W F L T V
"""

import argparse
import sys
from pathlib import Path

import cv2
import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
from semaphore.config import FIGURES_DIR, METADATA_CSV  # noqa: E402
from semaphore.extract_landmarks import load  # noqa: E402
from semaphore.features import (L_ELBOW, L_SHOULDER, L_WRIST, R_ELBOW, R_SHOULDER,  # noqa: E402
                                R_WRIST, arm_angles)
from semaphore.semaphore_table import SEMAPHORE, classify_angles, quantize  # noqa: E402

RIGHT_COLOR, LEFT_COLOR = (0, 140, 255), (255, 120, 0)   # BGR: kanan oranye, kiri biru


def render(video_id: str, frame_idx: int, model: str, cfr_path: str) -> np.ndarray:
    z = load(video_id, model)
    cap = cv2.VideoCapture(str(ROOT / cfr_path))
    cap.set(cv2.CAP_PROP_POS_FRAMES, frame_idx)
    ok, img = cap.read()
    cap.release()
    h, w = img.shape[:2]
    lm = z["lm"][frame_idx]
    pt = lambda i: (int(lm[i, 0] * w), int(lm[i, 1] * h))  # noqa: E731
    for (a, b, c), col in (((R_SHOULDER, R_ELBOW, R_WRIST), RIGHT_COLOR), ((L_SHOULDER, L_ELBOW, L_WRIST), LEFT_COLOR)):
        cv2.line(img, pt(a), pt(b), col, 6)
        cv2.line(img, pt(b), pt(c), col, 6)
        cv2.arrowedLine(img, pt(a), pt(c), (255, 255, 255), 2, tipLength=0.08)
    cv2.line(img, pt(L_SHOULDER), pt(R_SHOULDER), (200, 200, 200), 4)
    ra, la = arm_angles(lm[None], w, h, "shoulder_wrist")
    pred = classify_angles(ra[0], la[0]) or "?"
    label = video_id.split("_", 1)[1]
    exp_r, exp_l = SEMAPHORE[label]
    # crop persegi di sekitar badan
    cx = int(np.nanmean(lm[[11, 12], 0]) * w)
    x0 = int(np.clip(cx - h // 2, 0, w - h))
    img = cv2.resize(img[:, x0:x0 + h], (360, 360))
    color = (0, 160, 0) if pred == label else (0, 0, 230)
    cv2.rectangle(img, (0, 0), (360, 62), (255, 255, 255), -1)
    cv2.putText(img, f"{video_id} f{frame_idx}  pred {pred}", (6, 24), 0, 0.65, color, 2)
    cv2.putText(img, f"R {ra[0]:.0f}d={quantize(ra[0])} (exp {exp_r})  L {la[0]:.0f}d={quantize(la[0])} (exp {exp_l})",
                (6, 52), 0, 0.45, (40, 40, 40), 1)
    return img


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", default="full")
    ap.add_argument("--labels", nargs="*", default=["O", "W", "F", "L", "T", "V"])
    ap.add_argument("--out", default=None)
    args = ap.parse_args()

    md = pd.read_csv(METADATA_CSV)
    tiles = []
    for label in args.labels:
        best = None
        for r in md[md.label == label].itertuples():
            z = load(r.video_id, args.model)
            frames = np.arange(r.hold_start_frame, r.hold_end_frame + 1)
            ra, la = arm_angles(z["lm"][frames], int(z["width"]), int(z["height"]))
            wrong = [f for f, a, b in zip(frames, ra, la) if classify_angles(a, b) != label]
            if wrong and (best is None or len(wrong) > best[2]):
                best = (r, wrong[len(wrong) // 2], len(wrong))
        if best is None:  # tidak ada error -> frame tengah video pertama
            r = md[md.label == label].iloc[0]
            best = (r, (r.hold_start_frame + r.hold_end_frame) // 2, 0)
        r, f, _ = best
        tiles.append(render(r.video_id, int(f), args.model, r.cfr_path))
    while len(tiles) % 3:
        tiles.append(np.full_like(tiles[0], 255))
    grid = np.vstack([np.hstack(tiles[i:i + 3]) for i in range(0, len(tiles), 3)])
    out = Path(args.out) if args.out else FIGURES_DIR / f"b1_error_examples_{args.model}.jpg"
    out.parent.mkdir(parents=True, exist_ok=True)
    cv2.imwrite(str(out), grid)
    print(f"-> {out}")


if __name__ == "__main__":
    main()
