"""Augmentasi di level landmark (koordinat ternormalisasi badan, y ke atas).

Hanya dipakai pada data TRAINING (lihat train.py: salinan augmentasi milik subjek uji tidak pernah dipakai).
Besaran default berdasarkan EDA #4-#5: deviasi antar orang ±5-16° per lengan, goyangan ±3-7°.

Operasi:
- rotasi tiap lengan (siku+pergelangan berputar di sekitar bahu) ~ N(0, arm_deg)  -> "gerakan belum sempurna"
- tekukan lengan bawah (pergelangan berputar di sekitar siku) ~ N(0, forearm_deg)
- rotasi global badan di sekitar tengah bahu ~ N(0, global_deg)                  -> kamera/badan sedikit miring
- jitter Gaussian ~ N(0, jitter) pada semua titik                                  -> noise landmark
- mirror (flip horizontal + tukar kiri/kanan) dengan label dipetakan lewat MIRROR_MAP; L tidak punya pasangan.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from .dataset import NONE_LABEL
from .features import L_ELBOW, L_HIP, L_SHOULDER, L_WRIST, R_ELBOW, R_HIP, R_SHOULDER, R_WRIST
from .semaphore_table import MIRROR_MAP

_SWAP = {L_SHOULDER: R_SHOULDER, L_ELBOW: R_ELBOW, L_WRIST: R_WRIST, L_HIP: R_HIP}
_PERM = np.arange(33)
for a, b in _SWAP.items():
    _PERM[a], _PERM[b] = b, a


@dataclass(frozen=True)
class AugConfig:
    name: str = "none"
    copies: int = 0            # jumlah salinan augmentasi per sampel asli
    arm_deg: float = 0.0
    forearm_deg: float = 0.0
    global_deg: float = 0.0
    jitter: float = 0.0
    mirror: bool = False


AUG_PRESETS = {
    "none": AugConfig("none"),
    "mirror": AugConfig("mirror", copies=1, mirror=True),
    "light": AugConfig("light", copies=3, arm_deg=4.0, forearm_deg=3.0, jitter=0.005),
    "angle": AugConfig("angle", copies=3, arm_deg=8.0, forearm_deg=6.0),
    "full": AugConfig("full", copies=3, arm_deg=8.0, forearm_deg=6.0, global_deg=4.0, jitter=0.01, mirror=True),
}


def _rotate(points: np.ndarray, center: np.ndarray, rad: np.ndarray) -> np.ndarray:
    c, s = np.cos(rad)[:, None], np.sin(rad)[:, None]
    d = points - center
    return center + np.stack([d[..., 0] * c - d[..., 1] * s, d[..., 0] * s + d[..., 1] * c], axis=-1)


def augment_once(norm: np.ndarray, labels: np.ndarray, cfg: AugConfig, rng: np.random.Generator):
    """Satu salinan augmentasi untuk tiap sampel. Return (norm_aug, labels_aug, keep_mask)."""
    n = norm.copy()
    N = len(n)
    for sh, el, wr in ((R_SHOULDER, R_ELBOW, R_WRIST), (L_SHOULDER, L_ELBOW, L_WRIST)):
        if cfg.arm_deg:
            rad = np.radians(rng.normal(0, cfg.arm_deg, N))
            n[:, [el, wr]] = _rotate(n[:, [el, wr]], n[:, None, sh], rad)
        if cfg.forearm_deg:
            rad = np.radians(rng.normal(0, cfg.forearm_deg, N))
            n[:, [wr]] = _rotate(n[:, [wr]], n[:, None, el], rad)
    if cfg.global_deg:
        center = (n[:, L_SHOULDER] + n[:, R_SHOULDER]) / 2
        n = _rotate(n, center[:, None], np.radians(rng.normal(0, cfg.global_deg, N)))
    if cfg.jitter:
        n = n + rng.normal(0, cfg.jitter, n.shape)
    labs = labels.copy()
    keep = np.ones(N, bool)
    if cfg.mirror:
        flip = rng.random(N) < 0.5
        n[flip] = n[flip][:, _PERM] * np.array([-1.0, 1.0])
        mapped = np.array([lab if lab == NONE_LABEL else MIRROR_MAP.get(lab) for lab in labs], dtype=object)
        keep &= ~(flip & np.equal(mapped, None))
        labs = np.where(flip & keep, mapped, labs).astype(labels.dtype)
    return n.astype(np.float32), labs, keep


def augment(norm: np.ndarray, labels: np.ndarray, cfg: AugConfig, seed: int = 0):
    """Hasilkan cfg.copies salinan untuk semua sampel. Return (norm_aug, labels_aug, origin_index)."""
    rng = np.random.default_rng(seed)
    outs, labs, origin = [], [], []
    for _ in range(cfg.copies):
        n, l, keep = augment_once(norm, labels, cfg, rng)
        outs.append(n[keep]); labs.append(l[keep]); origin.append(np.flatnonzero(keep))
    if not outs:
        return norm[:0], labels[:0], np.zeros(0, int)
    return np.concatenate(outs), np.concatenate(labs), np.concatenate(origin)
