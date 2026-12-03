"""Gambar ringkasan pemodelan untuk laporan/poster dari CSV di reports/modeling/.

- modeling_compare.png  : macro-F1 LOSO per model (titik = rata-rata, garis = min-maks antar subjek)
- modeling_ablation.png : macro-F1 LOSO Logistic Regression per set fitur & preset augmentasi

Pakai:  PYTHONPATH=src .venv/bin/python scripts/plot_modeling_summary.py
"""

import sys
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
from semaphore.config import FIGURES_DIR, REPORTS_DIR  # noqa: E402

SURFACE, TEXT, TEXT2, GRID, BLUE = "#fcfcfb", "#0b0b0b", "#52514e", "#e2e1dc", "#2a78d6"
plt.rcParams.update({
    "figure.facecolor": SURFACE, "axes.facecolor": SURFACE, "savefig.facecolor": SURFACE,
    "axes.edgecolor": "#c3c2b7", "axes.labelcolor": TEXT2, "xtick.color": TEXT2, "ytick.color": TEXT2,
    "text.color": TEXT, "axes.titlesize": 12, "axes.titleweight": "bold", "axes.titlelocation": "left",
    "font.size": 10, "axes.spines.top": False, "axes.spines.right": False, "axes.grid": True,
    "grid.color": GRID, "grid.linewidth": 0.6, "axes.axisbelow": True,
})
NAMES = {"b1_rule": "B1 rule-based", "logreg": "Logistic Regression", "knn": "kNN", "svm": "SVM (RBF)",
         "rf": "Random Forest", "mlp": "MLP"}
OUT = FIGURES_DIR / "modeling"
OUT.mkdir(parents=True, exist_ok=True)


def dot_range(ax, labels, folds_by_label, highlight=None):
    for i, lab in enumerate(labels):
        v = folds_by_label[lab]
        color = BLUE if lab == highlight else TEXT2
        ax.plot([v.min(), v.max()], [i, i], color=color, lw=2, solid_capstyle="round")
        ax.scatter(v.mean(), i, s=70, color=color, zorder=3, edgecolors=SURFACE, linewidths=2)
        ax.text(v.max() + 0.004, i, f"{v.mean():.3f}", va="center", color=TEXT, fontsize=9)


def main():
    f = pd.read_csv(REPORTS_DIR / "modeling" / "compare_folds_full_geo_none.csv")
    order = f.groupby("model").macro_f1.mean().sort_values().index.tolist()
    fig, ax = plt.subplots(figsize=(8, 3.8))
    dot_range(ax, order, {m: f[f.model == m].macro_f1 for m in order}, highlight="logreg")
    ax.set_yticks(range(len(order)), [NAMES[m] for m in order]); ax.grid(axis="y", visible=False)
    ax.set_xlabel("macro-F1 (29 kelas, leave-one-subject-out)")
    ax.set_title("Perbandingan model — fitur geo, tanpa augmentasi")
    ax.text(0.0, -0.22, "titik = rata-rata 4 fold · garis = min–maks antar subjek · biru = model final",
            transform=ax.transAxes, color=TEXT2, fontsize=9)
    fig.tight_layout(); fig.savefig(OUT / "modeling_compare.png", dpi=150); plt.close(fig)

    a = pd.read_csv(REPORTS_DIR / "modeling" / "ablation_folds_full.csv")
    a["cfg"] = a.features + " · aug " + a.aug
    order = a.groupby("cfg").macro_f1.mean().sort_values().index.tolist()
    fig, ax = plt.subplots(figsize=(8, 3.8))
    dot_range(ax, order, {c: a[a.cfg == c].macro_f1 for c in order}, highlight="geo · aug none")
    ax.set_yticks(range(len(order)), order); ax.grid(axis="y", visible=False)
    ax.set_xlabel("macro-F1 (leave-one-subject-out)")
    ax.set_title("Ablation Logistic Regression — set fitur & augmentasi")
    fig.tight_layout(); fig.savefig(OUT / "modeling_ablation.png", dpi=150); plt.close(fig)
    print("->", OUT)


if __name__ == "__main__":
    main()
