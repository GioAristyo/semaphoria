"""Konfigurasi path & konstanta proyek. Semua script mengimpor dari sini supaya konsisten."""

from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

DATA_DIR = ROOT / "data"
RAW_DIR = DATA_DIR / "raw"                 # video asli (S1..S4), read-only
INTERIM_DIR = DATA_DIR / "interim"         # video CFR 30 fps 720p hasil re-encode
LANDMARKS_DIR = DATA_DIR / "landmarks"     # cache landmark MediaPipe per video
PROCESSED_DIR = DATA_DIR / "processed"     # fitur siap training
ANNOTATIONS_DIR = DATA_DIR / "annotations"
HOLDS_CSV = ANNOTATIONS_DIR / "holds.csv"  # window hold per video (detik)
METADATA_CSV = DATA_DIR / "metadata.csv"

MODELS_DIR = ROOT / "models"
REPORTS_DIR = ROOT / "reports"
FIGURES_DIR = REPORTS_DIR / "figures"

# Standar video setelah re-encode
TARGET_FPS = 30
TARGET_HEIGHT = 720

LETTERS = [chr(c) for c in range(ord("A"), ord("Z") + 1)]
CLASSES = LETTERS + ["SPACE", "NUMERALS"]   # 28 kelas
SUBJECTS = ["S1", "S2", "S3", "S4"]
