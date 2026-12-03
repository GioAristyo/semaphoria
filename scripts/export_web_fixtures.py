"""Ekspor fixture uji paritas Python <-> JS ke web/tests/fixtures.json.

Isi:
- frames  : 300 frame acak (landmark x,y 33 titik + lebar/tinggi frame) beserta fitur geo & probabilitas
            yang diharapkan (dihitung Python) -> menguji web/js/features.js & classifier.js
- decoder : sekuens probabilitas kalimat sintetis (sambungan video S2: H-A-L-O) + event yang diharapkan
            dari decoder Python dengan konfigurasi models/decoder_full.json -> menguji web/js/decoder.js

Pakai:  PYTHONPATH=src .venv/bin/python scripts/export_web_fixtures.py
"""

import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
from semaphore.config import METADATA_CSV, MODELS_DIR  # noqa: E402
from semaphore.decoder import Decoder, DecoderConfig  # noqa: E402
from semaphore.export import predict_json  # noqa: E402
from semaphore.extract_landmarks import load  # noqa: E402
from semaphore.features import geo_features, normalize_body  # noqa: E402

rng = np.random.default_rng(0)
model = json.loads((MODELS_DIR / "classifier_full_logreg_geo_none.json").read_text())
dcfg = json.loads((MODELS_DIR / "decoder_full.json").read_text())
md = pd.read_csv(METADATA_CSV)

frames = []
for vid in rng.choice(md.video_id.values, 60, replace=False):
    z = load(vid, "full")
    W, H = int(z["width"]), int(z["height"])
    for f in rng.choice(len(z["lm"]), 5, replace=False):
        lm = z["lm"][f]
        feat = geo_features(normalize_body(lm[None], W, H))[0]
        frames.append({"video_id": str(vid), "frame": int(f), "width": W, "height": H,
                       "landmarks": lm[:, :2].astype(float).round(7).tolist(),
                       "features": feat.astype(float).tolist(),
                       "proba": predict_json(model, feat[None])[0].tolist()})

# Kalimat sintetis untuk uji decoder
seq_probs = []
for lab in ["H", "A", "L", "O"]:
    vid = md[(md.subject_id == "S2") & (md.label == lab)].video_id.iloc[0]
    z = load(vid, "full")
    norm = normalize_body(z["lm"], int(z["width"]), int(z["height"]))
    seq_probs.append(predict_json(model, geo_features(norm)))
P = np.concatenate(seq_probs)
dec = Decoder(model["classes"], DecoderConfig(dcfg["alpha"], dcfg["threshold"], dcfg["hold_ms"]))
events = dec.run(P)
fx = {
    "classes": model["classes"],
    "frames": frames,
    "decoder": {"config": {k: dcfg[k] for k in ("alpha", "threshold", "hold_ms")}, "fps": 30,
                "probas": P.round(7).tolist(),
                "events": [{"t_ms": e.t_ms, "token": e.token, "text": e.text} for e in events],
                "text": dec.text},
}
out = ROOT / "web" / "tests" / "fixtures.json"
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(json.dumps(fx))
print(f"{len(frames)} frame, decoder {len(P)} frame -> '{dec.text}' -> {out.relative_to(ROOT)}")
