"""Buat video contoh web tanpa wajah asli: kepala di rekaman ditutup kepala karakter pixel.

Input : data/interim/S*/ (video CFR) + data/landmarks/full/ (posisi kepala per frame)
Output: web/demo/{peraga}/{huruf}.mp4 (360p, ikut di-commit)

Pakai: PYTHONPATH=src .venv/bin/python scripts/make_demo_videos.py [video_id ...]   (butuh node & ffmpeg)
"""

import json
import subprocess
import sys
from pathlib import Path

import cv2
import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
from semaphore.extract_landmarks import load  # noqa: E402

PEOPLE = {"S1": "naufalR", "S2": "naufalG", "S3": "kevin", "S4": "gio"}
NODE = Path.home() / ".local/bin/node"


def head_sprites():
    raw = subprocess.check_output([str(NODE) if NODE.exists() else "node", str(ROOT / "scripts/export_head_sprites.mjs")])
    sprites = {}
    for who, d in json.loads(raw).items():
        img = np.zeros((len(d["pixels"]), len(d["pixels"][0]), 4), np.uint8)
        for y, row in enumerate(d["pixels"]):
            for x, color in enumerate(row):
                if color:
                    r, g, b = (int(color[i : i + 2], 16) for i in (1, 3, 5))
                    img[y, x] = (b, g, r, 255)
        # garis tepi 1 piksel
        solid = (img[:, :, 3] > 0).astype(np.uint8)
        edge = cv2.dilate(solid, np.array([[0, 1, 0], [1, 1, 1], [0, 1, 0]], np.uint8)) - solid
        img[edge > 0] = (12, 21, 36, 255)
        sprites[who] = (img, d["anchor"], d["width"])
    return sprites


def head_track(video_id):
    """Per frame: pusat kepala (x, y), lebar wajah (piksel), dan apakah pose terdeteksi."""
    z = load(video_id)
    W, H, lm, det = int(z["width"]), int(z["height"]), z["lm"], z["detected"].astype(bool)
    pts = lm[:, :, :2] * (W, H)
    center = pts[:, [0, 2, 5, 7, 8]].mean(axis=1)
    shoulder = np.linalg.norm(pts[:, 11] - pts[:, 12], axis=1)
    ears = np.linalg.norm(pts[:, 7] - pts[:, 8], axis=1)
    idx = np.arange(len(lm))
    track = np.stack([np.interp(idx, idx[det], center[det, k]) for k in (0, 1)], axis=1)
    for k in range(2):
        track[:, k] = np.convolve(np.pad(track[:, k], 1, mode="edge"), np.ones(3) / 3, mode="valid")
    # cukup lebar untuk menutup seluruh wajah & rambut; ikut membesar bila orangnya mendekat
    need = np.interp(idx, idx[det], np.maximum(shoulder * 0.64, ears * 1.7)[det])
    width = np.array([max(np.median(need), need[max(0, i - 5) : i + 6].max()) for i in idx])
    return track, width, det


def hold_window():
    """Hanya sekitar pose yang ditahan yang dipakai: awal/akhir rekaman (jalan ke kamera) dibuang."""
    md = pd.read_csv(ROOT / "data/metadata.csv")
    return {r.video_id: (max(0, r.hold_start_frame - 24), r.hold_end_frame + 18) for r in md.itertuples()}


def render(video_id, sprites, window):
    subject, label = video_id.split("_", 1)
    who = PEOPLE[subject]
    sprite, anchor, face_w = sprites[who]
    track, widths, det = head_track(video_id)
    start, end = window
    lms = load(video_id)["lm"]
    cap = cv2.VideoCapture(str(ROOT / "data/interim" / subject / f"{video_id}.mp4"))
    W, H, fps = int(cap.get(3)), int(cap.get(4)), cap.get(5)
    out = ROOT / "web/demo" / who / f"{label}.mp4"
    out.parent.mkdir(parents=True, exist_ok=True)
    ff = subprocess.Popen(
        ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", str(fps), "-i", "-",
         "-vf", "scale=-2:360", "-c:v", "libx264", "-preset", "slow", "-crf", "25", "-pix_fmt", "yuv420p",
         "-movflags", "+faststart", str(out)],
        stdin=subprocess.PIPE,
    )
    i, leaks = 0, []
    while True:
        ok, frame = cap.read()
        if not ok:
            break
        n = min(i, len(track) - 1)
        i += 1
        if i - 1 < start:
            continue
        if i - 1 >= end:
            break
        scale = widths[n] / face_w
        big = cv2.resize(sprite, None, fx=scale, fy=scale, interpolation=cv2.INTER_NEAREST)
        cx, cy = track[n]
        x0, y0 = int(round(cx - anchor[0] * scale)), int(round(cy - anchor[1] * scale))
        h, w = big.shape[:2]
        sx, sy = max(0, -x0), max(0, -y0)
        ex, ey = min(w, W - x0), min(h, H - y0)
        # pastikan titik wajah asli (landmark 0-10) berada di dalam kotak kepala karakter
        face = lms[n, :11, :2] * (W, H)
        if det[n] and not ((face >= (x0, y0)) & (face <= (x0 + w, y0 + h))).all():
            leaks.append((video_id, n))
        if ex > sx and ey > sy:
            part = big[sy:ey, sx:ex]
            roi = frame[y0 + sy : y0 + ey, x0 + sx : x0 + ex]
            roi[part[:, :, 3] > 0] = part[:, :, :3][part[:, :, 3] > 0]
        # pose tidak terdeteksi = posisi kepala tidak pasti -> buramkan seluruh frame
        if not det[n]:
            frame = cv2.GaussianBlur(frame, (0, 0), 14)
        ff.stdin.write(frame.tobytes())
    ff.stdin.close()
    if ff.wait() != 0:
        raise SystemExit(f"ffmpeg gagal: {video_id}")
    return leaks


def main():
    sprites = head_sprites()
    ids = sys.argv[1:] or sorted(p.stem for s in PEOPLE for p in (ROOT / "data/interim" / s).glob("*.mp4"))
    windows, leaks = hold_window(), []
    for n, video_id in enumerate(ids, 1):
        leaks += render(video_id, sprites, windows[video_id])
        print(f"\r{n}/{len(ids)} {video_id}   ", end="", flush=True)
    print(f"\nframe dengan titik wajah di luar kepala karakter: {len(leaks)} {leaks[:10]}")


if __name__ == "__main__":
    main()
