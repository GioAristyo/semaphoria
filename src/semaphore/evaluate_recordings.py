"""Evaluasi model pada rekaman baru (record_prompted.py) — angka generalisasi ke orang/kamera baru.

Untuk tiap folder di data/recordings/:
1. ekstraksi landmark MediaPipe (mode VIDEO, timestamp nyata dari frames.csv)
2. fitur geo -> classifier JSON final -> probabilitas per frame
3. Metrik per isyarat: prediksi mayoritas frame di window hold (0,3 s pertama dilewati) -> akurasi & macro-F1
4. Metrik sistem: decoder dijalankan di seluruh rekaman -> urutan token vs urutan yang diminta -> CER

Output: reports/recordings/summary.csv (+ detail per rekaman .csv)
Pakai:  PYTHONPATH=src .venv/bin/python -m semaphore.evaluate_recordings [--pose-model full] [folder ...]
"""

from __future__ import annotations

import argparse
import json

import cv2
import numpy as np
import pandas as pd
from sklearn.metrics import f1_score

from .config import MODELS_DIR, REPORTS_DIR, ROOT
from .decoder import Decoder, DecoderConfig, edit_distance
from .export import predict_json
from .extract_landmarks import make_landmarker
from .features import geo_features, normalize_body
from .record_prompted import RECORDINGS_DIR

SKIP_SEC = 0.3


def recording_probas(folder, pose_model: str, model: dict) -> tuple[np.ndarray, np.ndarray]:
    import mediapipe as mp

    times = pd.read_csv(folder / "frames.csv").t_sec.to_numpy()
    cap = cv2.VideoCapture(str(folder / "video.mp4"))
    probas, none = [], np.array([c == "NONE" for c in model["classes"]], float)
    with make_landmarker(pose_model) as lmk:
        for t in times:
            ok, frame = cap.read()
            if not ok:
                break
            h, w = frame.shape[:2]
            res = lmk.detect_for_video(mp.Image(image_format=mp.ImageFormat.SRGB, data=cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)),
                                       int(round(t * 1000)))
            if res.pose_landmarks:
                lm = np.array([(p.x, p.y) for p in res.pose_landmarks[0]], np.float32)
                probas.append(predict_json(model, geo_features(normalize_body(lm[None], w, h)))[0])
            else:
                probas.append(none)
    cap.release()
    return np.array(probas), times[: len(probas)]


def evaluate_folder(folder, pose_model: str, model: dict, dcfg: DecoderConfig) -> dict:
    labels = pd.read_csv(folder / "labels.csv")
    P, T = recording_probas(folder, pose_model, model)
    classes = np.array(model["classes"])
    frame_pred = classes[P.argmax(1)]
    rows = []
    for r in labels.itertuples():
        m = (T >= r.hold_start + SKIP_SEC) & (T <= r.hold_end)
        votes = pd.Series(frame_pred[m]).value_counts()
        rows.append({"label": r.label, "pred": votes.index[0] if len(votes) else "NONE",
                     "frame_acc": float((frame_pred[m] == r.label).mean()) if m.any() else 0.0})
    det = pd.DataFrame(rows)
    dec = Decoder(list(classes), dcfg)
    dec.reset()
    for p, t in zip(P, T):
        dec.step(p, t * 1000)
    toks = [e.token for e in dec.events]
    expected = labels.label.tolist()
    det.to_csv(REPORTS_DIR / "recordings" / f"{folder.name}.csv", index=False)
    return {
        "recording": folder.name, "n_signs": len(expected),
        "sign_acc": float((det.label == det.pred).mean()),
        "sign_macro_f1": float(f1_score(det.label, det.pred, average="macro", zero_division=0)),
        "frame_acc_hold": float(det.frame_acc.mean()),
        "decoded": " ".join(toks), "cer": edit_distance(toks, expected) / max(1, len(expected)),
    }


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("folders", nargs="*")
    ap.add_argument("--pose-model", default="full", choices=["full", "lite"])
    args = ap.parse_args()
    model = json.loads((MODELS_DIR / f"classifier_{args.pose_model}_logreg_geo_none.json").read_text())
    d = json.loads((MODELS_DIR / "decoder_full.json").read_text())
    dcfg = DecoderConfig(d["alpha"], d["threshold"], d["hold_ms"])
    folders = [RECORDINGS_DIR / f if not str(f).startswith("/") else __import__("pathlib").Path(f) for f in args.folders] \
        or sorted(p for p in RECORDINGS_DIR.glob("*") if (p / "labels.csv").exists())
    if not folders:
        raise SystemExit(f"Belum ada rekaman di {RECORDINGS_DIR}. Rekam dulu dengan semaphore.record_prompted.")
    (REPORTS_DIR / "recordings").mkdir(parents=True, exist_ok=True)
    summary = pd.DataFrame([evaluate_folder(f, args.pose_model, model, dcfg) for f in folders])
    out = REPORTS_DIR / "recordings" / "summary.csv"
    summary.round(4).to_csv(out, index=False)
    print(summary.round(3).to_string(index=False))
    print(f"-> {out.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
