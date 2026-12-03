"""Utilitas video berbasis ffmpeg/ffprobe (lebih andal untuk video VFR daripada cv2.CAP_PROP_FPS)."""

from __future__ import annotations

import json
import subprocess
from fractions import Fraction
from pathlib import Path


def probe(path: Path) -> dict:
    """Info stream video: width, height, fps nominal (r_frame_rate), fps rata-rata nyata,
    jumlah frame, durasi (detik)."""
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0",
         "-show_entries", "stream=width,height,r_frame_rate,avg_frame_rate,nb_frames,duration",
         "-of", "json", str(path)],
        capture_output=True, text=True, check=True,
    )
    s = json.loads(out.stdout)["streams"][0]
    n_frames = int(s["nb_frames"])
    duration = float(s["duration"])
    return {
        "width": int(s["width"]),
        "height": int(s["height"]),
        "fps_nominal": round(float(Fraction(s["r_frame_rate"])), 3),
        "fps_effective": round(n_frames / duration, 3) if duration > 0 else 0.0,
        "total_frames": n_frames,
        "duration_sec": round(duration, 3),
    }


def reencode_cfr(src: Path, dst: Path, fps: int, height: int, threads: int = 4) -> None:
    """Re-encode ke constant frame rate + resize (tinggi `height`, lebar menyesuaikan), tanpa audio.
    Frame ke-i hasil re-encode berada di detik i / fps, jadi konversi detik <-> frame aman."""
    dst.parent.mkdir(parents=True, exist_ok=True)
    tmp = dst.with_suffix(".tmp.mp4")
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-i", str(src),
         "-vf", f"fps={fps},scale=-2:{height}",
         "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p",
         "-threads", str(threads), "-an", "-movflags", "+faststart", str(tmp)],
        check=True,
    )
    tmp.replace(dst)
