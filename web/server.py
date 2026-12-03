"""Server lokal web demo: file statis + Text-to-Speech Bahasa Indonesia offline (Piper).

Kenapa perlu: Chrome di Linux tidak punya suara TTS bawaan (Web Speech API diam), jadi suara dibuat
oleh Piper (open-source, berjalan di laptop, tanpa internet) dan dikirim ke browser sebagai WAV.
Kalau Piper / model suaranya tidak ada, server tetap jalan tanpa TTS dan web memakai suara browser.

Endpoint:
  GET /api/health          -> {"tts": true|false, "voice": "..."}
  GET /api/tts?text=...    -> audio/wav (di-cache di memori)

Pakai (dari folder web/):  ../.venv/bin/python server.py [--port 8000]
Hanya mendengarkan 127.0.0.1 (tidak bisa diakses dari jaringan lain).
"""

from __future__ import annotations

import argparse
import io
import json
import os
import re
import wave
from collections import OrderedDict
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Lock
from urllib.parse import parse_qs, urlparse

WEB = Path(__file__).resolve().parent
VOICE = WEB.parent / "models" / "tts" / "id_ID-news_tts-medium.onnx"
MAX_TEXT = 300

# Tempo & jeda bicara
LENGTH_SCALE = 1.18                       # > 1 = lebih pelan (default Piper 1.0)
# Bawaan onnxruntime memakai SEMUA inti CPU untuk tiap sintesis dan merebut CPU dari MediaPipe di browser
# (terasa sebagai lag setiap kali ada suara). 2 thread: kecepatan sama (±260 ms/kalimat), CPU 4x lebih hemat.
TTS_THREADS = 2
LEAD_SEC = 0.05                           # hening singkat di awal agar suku kata pertama tidak terpotong
PAUSES = {".": 0.45, "!": 0.45, "?": 0.45, ":": 0.3, ";": 0.3, ",": 0.18}
SEGMENT_RE = re.compile(r"([^.!?;:,]+)([.!?;:,]*)")


def _silence(seconds: float, rate: int) -> bytes:
    return b"\x00\x00" * int(seconds * rate)


class TTS:
    def __init__(self, model: Path):
        self.voice = None
        self.lock = Lock()
        self.cache: OrderedDict[str, bytes] = OrderedDict()
        try:
            from piper import PiperVoice
            import onnxruntime
            from piper import SynthesisConfig
            if model.exists():
                self.voice = PiperVoice.load(str(model))
                opts = onnxruntime.SessionOptions()
                opts.intra_op_num_threads = TTS_THREADS
                opts.inter_op_num_threads = 1
                self.voice.session = onnxruntime.InferenceSession(
                    str(model), sess_options=opts, providers=["CPUExecutionProvider"])
                self.config = SynthesisConfig(length_scale=LENGTH_SCALE)
                self.name = model.stem
            else:
                print(f"[tts] model suara tidak ditemukan: {model} (lihat README)")
        except ImportError:
            print("[tts] paket piper-tts tidak terpasang; jalankan server dengan ../.venv/bin/python")

    def wav(self, text: str) -> bytes:
        key = text.strip().lower()
        if key in self.cache:
            self.cache.move_to_end(key)
            return self.cache[key]
        rate = self.voice.config.sample_rate
        pcm = bytearray(_silence(LEAD_SEC, rate))
        with self.lock:
            # Ucapkan per kalimat/klausa dengan jeda di antaranya, sedikit lebih lambat dari default,
            # supaya tidak "ngegas" dan mudah ditangkap pengunjung pameran.
            for phrase, punct in SEGMENT_RE.findall(key):
                if not phrase.strip():
                    continue
                for chunk in self.voice.synthesize(phrase.strip(), syn_config=self.config):
                    pcm += chunk.audio_int16_bytes
                pcm += _silence(PAUSES.get(punct[:1], 0.0), rate)
        buf = io.BytesIO()
        with wave.open(buf, "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(rate)
            w.writeframes(bytes(pcm))
        data = buf.getvalue()
        self.cache[key] = data
        if len(self.cache) > 500:
            self.cache.popitem(last=False)
        return data


class Handler(SimpleHTTPRequestHandler):
    tts: TTS = None

    def end_headers(self):
        # file web selalu yang terbaru (tidak perlu Ctrl+Shift+R setelah update)
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def do_GET(self):
        url = urlparse(self.path)
        if url.path == "/api/health":
            return self._json({"tts": self.tts.voice is not None, "voice": getattr(self.tts, "name", None)})
        if url.path == "/api/tts":
            text = parse_qs(url.query).get("text", [""])[0][:MAX_TEXT]
            if self.tts.voice is None or not text.strip():
                self.send_error(503 if self.tts.voice is None else 400)
                return
            data = self.tts.wav(text)
            self.send_response(200)
            self.send_header("Content-Type", "audio/wav")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return
        return super().do_GET()

    def _json(self, obj):
        data = json.dumps(obj).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, fmt, *args):
        if "/api/tts" not in str(args[0] if args else ""):
            super().log_message(fmt, *args)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--port", type=int, default=8000)
    args = ap.parse_args()
    try:
        os.nice(5)  # prioritas di bawah browser: kamera & MediaPipe selalu didahulukan
    except OSError:
        pass
    Handler.tts = TTS(VOICE)
    server = ThreadingHTTPServer(("127.0.0.1", args.port), partial(Handler, directory=str(WEB)))
    print(f"Web demo: http://localhost:{args.port}  ·  TTS: {'Piper (offline)' if Handler.tts.voice else 'tidak aktif'}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
