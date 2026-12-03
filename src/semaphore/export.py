"""Ekspor classifier ke JSON untuk inferensi di browser (tanpa library ML di JS).

Didukung: Pipeline(StandardScaler, LogisticRegression | MLPClassifier).
Format JSON:
{
  "type": "logreg" | "mlp",
  "classes": [...], "feature_names": [...], "feature_version": 1,
  "scaler": {"mean": [...], "scale": [...]},
  "layers": [{"W": [[...]] (in x out), "b": [...], "activation": "relu" | "softmax"}],
  "meta": {...}
}
Inferensi JS: x = (f - mean) / scale; untuk tiap layer h = act(h·W + b); kelas = argmax(softmax).
`predict_json` di bawah adalah implementasi referensi Python untuk uji paritas.
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np


def to_dict(pipeline, meta: dict) -> dict | None:
    scaler, clf = pipeline.named_steps["scaler"], pipeline.named_steps["clf"]
    name = type(clf).__name__
    if name == "LogisticRegression":
        layers = [{"W": clf.coef_.T.tolist(), "b": clf.intercept_.tolist(), "activation": "softmax"}]
        kind = "logreg"
    elif name == "MLPClassifier":
        acts = [clf.activation] * (len(clf.coefs_) - 1) + ["softmax"]
        layers = [{"W": W.tolist(), "b": b.tolist(), "activation": a}
                  for W, b, a in zip(clf.coefs_, clf.intercepts_, acts)]
        kind = "mlp"
    else:
        return None
    return {
        "type": kind, "classes": [str(c) for c in clf.classes_],
        "feature_names": meta.get("feature_names"), "feature_version": meta.get("feature_version"),
        "scaler": {"mean": scaler.mean_.tolist(), "scale": scaler.scale_.tolist()},
        "layers": layers, "meta": meta,
    }


def export_json(pipeline, meta: dict, path: Path) -> Path | None:
    d = to_dict(pipeline, meta)
    if d is None:
        print(f"Ekspor JSON tidak didukung untuk {type(pipeline.named_steps['clf']).__name__} (pakai joblib).")
        return None
    path.write_text(json.dumps(d, separators=(",", ":")))
    return path


def predict_json(d: dict, X: np.ndarray) -> np.ndarray:
    """Implementasi referensi inferensi dari JSON (cermin dari web/js/classifier.js)."""
    h = (np.asarray(X, float) - np.array(d["scaler"]["mean"])) / np.array(d["scaler"]["scale"])
    for layer in d["layers"]:
        h = h @ np.array(layer["W"]) + np.array(layer["b"])
        if layer["activation"] == "relu":
            h = np.maximum(h, 0)
        elif layer["activation"] == "tanh":
            h = np.tanh(h)
        elif layer["activation"] == "logistic":
            h = 1 / (1 + np.exp(-h))
        elif layer["activation"] == "softmax":
            h = np.exp(h - h.max(axis=-1, keepdims=True))
            h = h / h.sum(axis=-1, keepdims=True)
    return h
