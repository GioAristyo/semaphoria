"""Feature engineering dari landmark MediaPipe: sudut lengan, normalisasi badan, set fitur model.

Konvensi sudut sama dengan semaphore_table.py: derajat di koordinat gambar tidak di-mirror,
0 = kanan layar (E), 90 = atas (N), berlawanan jarum jam, rentang [0, 360).
Fungsi di sini harus di-port 1:1 ke JS (web/js/features.js) nanti -- jaga tetap sederhana.
"""

from __future__ import annotations

import numpy as np

# Indeks landmark MediaPipe Pose (33 titik)
L_SHOULDER, R_SHOULDER = 11, 12
L_ELBOW, R_ELBOW = 13, 14
L_WRIST, R_WRIST = 15, 16
L_HIP, R_HIP = 23, 24
ARM_LANDMARKS = [L_SHOULDER, R_SHOULDER, L_ELBOW, R_ELBOW, L_WRIST, R_WRIST]

ARM_SEGMENTS = {
    # nama -> (titik pangkal, titik ujung) untuk lengan kanan & kiri
    "shoulder_wrist": ((R_SHOULDER, R_WRIST), (L_SHOULDER, L_WRIST)),
    "elbow_wrist": ((R_ELBOW, R_WRIST), (L_ELBOW, L_WRIST)),
    "shoulder_elbow": ((R_SHOULDER, R_ELBOW), (L_SHOULDER, L_ELBOW)),
}


def segment_angle(lm: np.ndarray, a: int, b: int, width: int, height: int) -> np.ndarray:
    """Sudut vektor landmark a -> b (derajat, [0, 360)). lm: (..., 33, >=2) koordinat ternormalisasi.
    x, y dikali lebar/tinggi frame supaya sudut benar walau frame tidak persegi."""
    dx = (lm[..., b, 0] - lm[..., a, 0]) * width
    dy = -(lm[..., b, 1] - lm[..., a, 1]) * height   # sumbu y gambar ke bawah -> dibalik
    return np.degrees(np.arctan2(dy, dx)) % 360.0


def arm_angles(lm: np.ndarray, width: int, height: int, segment: str = "shoulder_wrist"):
    """(sudut lengan kanan, sudut lengan kiri) untuk segmen tertentu."""
    (ra, rb), (la, lb) = ARM_SEGMENTS[segment]
    return segment_angle(lm, ra, rb, width, height), segment_angle(lm, la, lb, width, height)


def to_pixels(lm: np.ndarray, width: int, height: int) -> np.ndarray:
    """Koordinat ternormalisasi -> piksel (x ke kanan, y ke ATAS). Output (..., 33, 2)."""
    return np.stack([lm[..., 0] * width, -lm[..., 1] * height], axis=-1)


def shoulder_width_px(lm: np.ndarray, width: int, height: int) -> np.ndarray:
    """Lebar bahu dalam piksel (proksi jarak orang ke kamera)."""
    p = to_pixels(lm, width, height)
    return np.linalg.norm(p[..., L_SHOULDER, :] - p[..., R_SHOULDER, :], axis=-1)


def torso_length_px(lm: np.ndarray, width: int, height: int) -> np.ndarray:
    """Panjang badan dalam piksel: tengah bahu -> tengah pinggul."""
    p = to_pixels(lm, width, height)
    sh = (p[..., L_SHOULDER, :] + p[..., R_SHOULDER, :]) / 2
    hip = (p[..., L_HIP, :] + p[..., R_HIP, :]) / 2
    return np.linalg.norm(sh - hip, axis=-1)


def normalize_body(lm: np.ndarray, width: int, height: int) -> np.ndarray:
    """Standarisasi jarak & posisi: titik pusat = tengah kedua bahu, skala = panjang badan (bahu-pinggul).
    Output (..., 33, 2) dalam satuan 'panjang badan', y ke atas. Invarian terhadap jarak ke kamera.
    Panjang badan dipilih (bukan lebar bahu) karena lebih stabil: EDA menunjukkan koef. variasi
    panjang lengan ternormalisasi 0,067 (badan) vs 0,108 (lebar bahu) -- lebar bahu berubah saat lengan diangkat."""
    p = to_pixels(lm, width, height)
    center = (p[..., L_SHOULDER, :] + p[..., R_SHOULDER, :]) / 2
    scale = torso_length_px(lm, width, height)
    return (p - center[..., None, :]) / scale[..., None, None]


def wrist_features(lm: np.ndarray, width: int, height: int) -> dict[str, np.ndarray]:
    """Fitur pembeda SPACE (tangan berdekatan/menyilang di depan badan) vs pose istirahat (tangan di samping).
    Satuan: panjang badan (lihat normalize_body).
    - wrist_dist : jarak kedua pergelangan
    - r_wrist_x, l_wrist_x : posisi horizontal pergelangan relatif garis tengah bahu
      (normal: kanan < 0 karena tampil di kiri layar; > 0 berarti menyilang)."""
    n = normalize_body(lm, width, height)
    return {
        "wrist_dist": np.linalg.norm(n[..., L_WRIST, :] - n[..., R_WRIST, :], axis=-1),
        "r_wrist_x": n[..., R_WRIST, 0],
        "l_wrist_x": n[..., L_WRIST, 0],
    }


# ---------------------------------------------------------------------------
# Set fitur untuk model (dihitung dari koordinat ternormalisasi badan `normalize_body`)
# ---------------------------------------------------------------------------
# Semua fungsi di bawah menerima `norm` (..., 33, 2): x ke kanan layar, y ke atas, titik pusat =
# tengah bahu, satuan = panjang badan. Karena normalisasi hanya translasi + skala seragam, sudut
# yang dihitung dari `norm` identik dengan sudut dari piksel.

FEATURE_VERSION = 1
MODEL_LANDMARKS = [L_SHOULDER, R_SHOULDER, L_ELBOW, R_ELBOW, L_WRIST, R_WRIST, L_HIP, R_HIP]


def _angle(norm: np.ndarray, a: int, b: int) -> np.ndarray:
    d = norm[..., b, :] - norm[..., a, :]
    return np.arctan2(d[..., 1], d[..., 0])  # radian


GEO_NAMES = [
    "r_sw_sin", "r_sw_cos", "l_sw_sin", "l_sw_cos",
    "r_ew_sin", "r_ew_cos", "l_ew_sin", "l_ew_cos",
    "wrist_dist", "r_wrist_x", "r_wrist_y", "l_wrist_x", "l_wrist_y",
]
COORD_NAMES = [f"{n}_{ax}" for n in ["l_sh", "r_sh", "l_el", "r_el", "l_wr", "r_wr"] for ax in ("x", "y")]


def geo_features(norm: np.ndarray) -> np.ndarray:
    """F-geo (13 fitur): sin/cos sudut bahu->pergelangan & siku->pergelangan kedua lengan (8),
    jarak antar-pergelangan (1), posisi x,y kedua pergelangan relatif tengah bahu (4)."""
    cols = []
    for a, b in [(R_SHOULDER, R_WRIST), (L_SHOULDER, L_WRIST), (R_ELBOW, R_WRIST), (L_ELBOW, L_WRIST)]:
        t = _angle(norm, a, b)
        cols += [np.sin(t), np.cos(t)]
    rw, lw = norm[..., R_WRIST, :], norm[..., L_WRIST, :]
    cols += [np.linalg.norm(lw - rw, axis=-1), rw[..., 0], rw[..., 1], lw[..., 0], lw[..., 1]]
    return np.stack(cols, axis=-1).astype(np.float32)


def coord_features(norm: np.ndarray) -> np.ndarray:
    """F-coord (12 fitur): koordinat x,y ternormalisasi bahu, siku, pergelangan kedua lengan."""
    pts = norm[..., [L_SHOULDER, R_SHOULDER, L_ELBOW, R_ELBOW, L_WRIST, R_WRIST], :]
    return pts.reshape(*pts.shape[:-2], pts.shape[-2] * 2).astype(np.float32)


FEATURE_SETS = {
    "geo": (geo_features, GEO_NAMES),
    "coord": (coord_features, COORD_NAMES),
    "combo": (lambda n: np.concatenate([geo_features(n), coord_features(n)], axis=-1), GEO_NAMES + COORD_NAMES),
}


def make_features(norm: np.ndarray, feature_set: str = "geo") -> np.ndarray:
    return FEATURE_SETS[feature_set][0](norm)
