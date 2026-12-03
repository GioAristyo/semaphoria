"""Tabel semaphore (sumber: chart Britannica 2013 yang dipakai tim) dalam bentuk arah lengan.

Konvensi koordinat
------------------
- Arah diukur di **koordinat gambar yang TIDAK di-mirror** (seperti video training kita),
  dilihat dari kamera: E = kanan layar, N = atas, W = kiri layar, S = bawah.
- Sudut dalam derajat, berlawanan jarum jam, 0° = E, 90° = N (sumbu y gambar dibalik).
- "R" = lengan KANAN orang (landmark MediaPipe 12/14/16, tampil di sisi KIRI layar),
  "L" = lengan KIRI orang (landmark 11/13/15, tampil di sisi KANAN layar).
- Tanpa bendera, lengan yang menyilang badan (H, I, O, W, X, Z, SPACE) biasanya ditekuk,
  jadi arah "bendera" lebih baik diwakili lengan bawah (siku -> pergelangan).

Sudah dicek visual terhadap frame tengah hold S1 & S4: semua 28 kelas cocok.
"""

from __future__ import annotations

DIRECTIONS: dict[str, int] = {
    "E": 0, "NE": 45, "N": 90, "NW": 135,
    "W": 180, "SW": 225, "S": 270, "SE": 315,
}
_MIRROR_DIR = {"E": "W", "W": "E", "NE": "NW", "NW": "NE",
               "SE": "SW", "SW": "SE", "N": "N", "S": "S"}

# label -> (arah lengan kanan orang, arah lengan kiri orang)
SEMAPHORE: dict[str, tuple[str, str]] = {
    "A": ("SW", "S"),  "B": ("W", "S"),   "C": ("NW", "S"),  "D": ("N", "S"),
    "E": ("S", "NE"),  "F": ("S", "E"),   "G": ("S", "SE"),
    "H": ("W", "SW"),  "I": ("NW", "SW"), "J": ("N", "E"),   "K": ("SW", "N"),
    "L": ("SW", "NE"), "M": ("SW", "E"),  "N": ("SW", "SE"),
    "O": ("NW", "W"),  "P": ("W", "N"),   "Q": ("W", "NE"),  "R": ("W", "E"),
    "S": ("W", "SE"),  "T": ("NW", "N"),  "U": ("NW", "NE"),
    "V": ("N", "SE"),  "W": ("E", "NE"),  "X": ("SE", "NE"), "Y": ("NW", "E"),
    "Z": ("SE", "E"),
    "SPACE": ("S", "S"),      # "end of word": kedua tangan turun & MENYILANG di depan badan
    "NUMERALS": ("N", "NE"),  # "numbers follow"
}

# Catatan: SPACE dan pose istirahat (tangan lurus di samping badan) sama-sama (S, S); pembedanya
# pergelangan menyilang/berdekatan di depan badan -> ditangani fitur pergelangan di features.py.

# Variasi yang juga dianggap benar: D boleh dengan lengan mana pun yang diangkat.
ALTERNATES: dict[tuple[str, str], str] = {("S", "N"): "D"}

# Konvensi angka (umum di semaphore internasional) -- TODO: verifikasi ke pembina pramuka.
# Setelah isyarat NUMERALS: A-I = 1-9, K = 0, J = kembali ke huruf.
NUMERAL_MAP: dict[str, str] = {**{c: str(i + 1) for i, c in enumerate("ABCDEFGHI")}, "K": "0"}
LETTERS_FOLLOW = "J"

_BY_DIRS: dict[tuple[str, str], str] = {v: k for k, v in SEMAPHORE.items()} | ALTERNATES


def angle_diff(a: float, b: float) -> float:
    """Selisih sudut bertanda (-180, 180]."""
    return (a - b + 180.0) % 360.0 - 180.0


def quantize(angle_deg: float) -> str:
    """Sudut -> nama arah 8 penjuru terdekat."""
    return min(DIRECTIONS, key=lambda d: abs(angle_diff(angle_deg, DIRECTIONS[d])))


def lookup(right_dir: str, left_dir: str) -> str | None:
    """Pasangan arah -> label (None jika bukan isyarat yang valid)."""
    return _BY_DIRS.get((right_dir, left_dir))


def classify_angles(right_deg: float, left_deg: float) -> str | None:
    """Baseline B1 rule-based: kuantisasi sudut tiap lengan lalu lookup tabel.
    Catatan: (S, S) dikembalikan sebagai SPACE; pemanggil wajib cek crossing."""
    return lookup(quantize(right_deg), quantize(left_deg))


_TEMPLATES: list[tuple[str, int, int]] = [
    (lab, DIRECTIONS[r], DIRECTIONS[l]) for (r, l), lab in _BY_DIRS.items()
]


def nearest_letter(right_deg: float, left_deg: float) -> tuple[str, float]:
    """Varian B1 'template terdekat': pilih isyarat valid dengan total selisih sudut kedua lengan
    terkecil. Tidak pernah menghasilkan '?' (berbeda dengan kuantisasi per lengan yang independen),
    sehingga lebih toleran untuk pose di perbatasan dua arah (mis. 'NE' yang dieksekusi 65-70°).
    Mengembalikan (label, jarak derajat) -- jarak bisa dipakai sebagai threshold penolakan."""
    best_lab, best_d = "", float("inf")
    for lab, r, l in _TEMPLATES:
        d = abs(angle_diff(right_deg, r)) + abs(angle_diff(left_deg, l))
        if d < best_d:
            best_lab, best_d = lab, d
    return best_lab, best_d


def arm_errors(label: str, right_deg: float, left_deg: float) -> tuple[float, float]:
    """Error sudut (derajat, bertanda) tiap lengan terhadap target -- untuk feedback mode belajar."""
    r, l = SEMAPHORE[label]
    return angle_diff(right_deg, DIRECTIONS[r]), angle_diff(left_deg, DIRECTIONS[l])


def mirror_label(label: str) -> str | None:
    """Label setelah gambar di-flip horizontal (lengan bertukar + arah dicerminkan).
    None jika hasil mirror bukan isyarat valid (mis. L) -> sampel itu jangan di-mirror."""
    r, l = SEMAPHORE[label]
    return lookup(_MIRROR_DIR[l], _MIRROR_DIR[r])


MIRROR_MAP: dict[str, str | None] = {k: mirror_label(k) for k in SEMAPHORE}


if __name__ == "__main__":
    assert len(set(SEMAPHORE.values())) == len(SEMAPHORE), "ada pasangan arah duplikat"
    assert set(_BY_DIRS) >= set(SEMAPHORE.values())
    for lab, (r, l) in SEMAPHORE.items():
        assert classify_angles(DIRECTIONS[r] + 10, DIRECTIONS[l] - 10) == lab
    print("Mirror map:")
    for k, v in MIRROR_MAP.items():
        print(f"  {k:9s} -> {v}")
    print("Numerals:", NUMERAL_MAP)
