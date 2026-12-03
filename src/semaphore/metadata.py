"""Bangun data/metadata.csv dari video mentah + video CFR + anotasi hold (data/annotations/holds.csv).

Menggantikan script lama make_metadata.py (sudah dihapus; isinya ada di riwayat git). Perbaikan utama:
- anotasi hold dibaca eksplisit per video_id (bukan list yang bergantung urutan file);
- fps & frame diambil via ffprobe, dan nomor frame hold dihitung pada video CFR 30 fps;
- validasi otomatis (kelengkapan kelas per subjek, rentang hold valid).

Pakai:  PYTHONPATH=src .venv/bin/python -m semaphore.metadata
"""

from __future__ import annotations

import pandas as pd

from .config import CLASSES, HOLDS_CSV, INTERIM_DIR, METADATA_CSV, RAW_DIR, ROOT, TARGET_FPS
from .video_utils import probe

COLUMNS = [
    "video_id", "subject_id", "label",
    "raw_path", "raw_width", "raw_height", "raw_fps_nominal", "raw_fps_effective",
    "raw_total_frames", "raw_duration_sec",
    "cfr_path", "cfr_width", "cfr_height", "cfr_fps", "cfr_total_frames", "cfr_duration_sec",
    "hold_start_sec", "hold_end_sec", "hold_duration_sec",
    "hold_start_frame", "hold_end_frame", "hold_n_frames",
]


def build() -> pd.DataFrame:
    holds = pd.read_csv(HOLDS_CSV).set_index("video_id")
    rows = []
    for raw in sorted(RAW_DIR.glob("*/*.mp4")):
        video_id = raw.stem
        subject_id, label = video_id.split("_", 1)
        cfr = INTERIM_DIR / subject_id / raw.name
        if not cfr.exists():
            raise FileNotFoundError(f"{cfr} belum ada, jalankan semaphore.preprocess_video dulu")
        if video_id not in holds.index:
            raise KeyError(f"{video_id} tidak punya anotasi di {HOLDS_CSV.name}")

        r, c = probe(raw), probe(cfr)
        h_start = float(holds.at[video_id, "hold_start_sec"])
        h_end = float(holds.at[video_id, "hold_end_sec"])
        f_start = round(h_start * TARGET_FPS)
        f_end = min(round(h_end * TARGET_FPS), c["total_frames"] - 1)  # inklusif

        rows.append({
            "video_id": video_id, "subject_id": subject_id, "label": label,
            "raw_path": raw.relative_to(ROOT).as_posix(),
            "raw_width": r["width"], "raw_height": r["height"],
            "raw_fps_nominal": r["fps_nominal"], "raw_fps_effective": r["fps_effective"],
            "raw_total_frames": r["total_frames"], "raw_duration_sec": r["duration_sec"],
            "cfr_path": cfr.relative_to(ROOT).as_posix(),
            "cfr_width": c["width"], "cfr_height": c["height"], "cfr_fps": c["fps_nominal"],
            "cfr_total_frames": c["total_frames"], "cfr_duration_sec": c["duration_sec"],
            "hold_start_sec": h_start, "hold_end_sec": h_end,
            "hold_duration_sec": round(h_end - h_start, 3),
            "hold_start_frame": f_start, "hold_end_frame": f_end,
            "hold_n_frames": f_end - f_start + 1,
        })
    return pd.DataFrame(rows, columns=COLUMNS)


def validate(df: pd.DataFrame) -> list[str]:
    """Kembalikan daftar masalah (kosong = lolos)."""
    problems = []
    bad_labels = set(df["label"]) - set(CLASSES)
    if bad_labels:
        problems.append(f"label tidak dikenal: {sorted(bad_labels)}")
    for subj, g in df.groupby("subject_id"):
        missing = set(CLASSES) - set(g["label"])
        if missing:
            problems.append(f"{subj} kurang kelas: {sorted(missing)}")
    bad = df[(df.hold_start_sec < 0) | (df.hold_start_sec >= df.hold_end_sec)
             | (df.hold_end_sec > df.cfr_duration_sec + 0.05)]
    for vid in bad.video_id:
        problems.append(f"{vid}: rentang hold tidak valid")
    off = df[(df.cfr_fps != TARGET_FPS)]
    for vid in off.video_id:
        problems.append(f"{vid}: fps CFR bukan {TARGET_FPS}")
    drift = df[(df.cfr_duration_sec - df.raw_duration_sec).abs() > 0.2]
    for vid in drift.video_id:
        problems.append(f"{vid}: durasi CFR beda >0.2 s dari mentah")
    return problems


def main() -> None:
    df = build()
    problems = validate(df)
    METADATA_CSV.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(METADATA_CSV, index=False)
    print(f"{len(df)} video -> {METADATA_CSV.relative_to(ROOT)}")
    print(df.groupby("subject_id").agg(
        n_video=("video_id", "size"),
        fps_nominal=("raw_fps_nominal", lambda s: sorted(set(s))),
        fps_effective_mean=("raw_fps_effective", "mean"),
        hold_sec_mean=("hold_duration_sec", "mean"),
        hold_frames_total=("hold_n_frames", "sum"),
    ).round(2).to_string())
    print(f"Total frame hold (30 fps): {df.hold_n_frames.sum()}")
    if problems:
        print("\nMASALAH VALIDASI:")
        for p in problems:
            print(" -", p)
        raise SystemExit(1)
    print("Validasi: OK")


if __name__ == "__main__":
    main()
