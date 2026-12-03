"""Perekam data berlabel otomatis lewat webcam (untuk data tambahan & test set orang baru).

Layar menampilkan huruf berikutnya + petunjuk gerakan + hitung mundur, lalu "TAHAN" selama beberapa
detik. Waktu tiap fase dicatat otomatis, jadi tidak perlu anotasi manual.

Output: data/recordings/{nama}_{YYYYmmdd-HHMMSS}/
  video.mp4    frame kamera MENTAH (tidak di-mirror; tampilan di layar yang di-mirror)
  frames.csv   frame, t_sec (timestamp nyata tiap frame -> aman untuk webcam yang fps-nya naik turun)
  labels.csv   label, prep_start, hold_start, hold_end (detik)
  meta.json    nama, mode, pengaturan

Pakai:
  PYTHONPATH=src .venv/bin/python -m semaphore.record_prompted --name P1               # 28 isyarat acak
  PYTHONPATH=src .venv/bin/python -m semaphore.record_prompted --name P1 --sentence "SALAM PRAMUKA"
  Tombol: [spasi] jeda/lanjut · [r] ulangi huruf ini · [q] selesai
"""

from __future__ import annotations

import argparse
import csv
import json
import random
import time

import cv2
import numpy as np

from .config import CLASSES, DATA_DIR
from .semaphore_table import SEMAPHORE

RECORDINGS_DIR = DATA_DIR / "recordings"
BROWN, KHAKI, RED, GREEN = (26, 46, 74), (108, 164, 201), (46, 16, 200), (42, 122, 79)
DIR_TEXT = {"N": "lurus ke atas", "S": "lurus ke bawah", "W": "ke samping kanan", "E": "ke samping kiri",
            "NW": "serong kanan atas", "NE": "serong kiri atas", "SW": "serong kanan bawah", "SE": "serong kiri bawah"}


def sequence_from(args) -> list[str]:
    if args.sentence:
        seq = []
        for ch in args.sentence.upper():
            if ch == " ":
                seq.append("SPACE")
            elif ch.isdigit():
                raise SystemExit("Untuk angka, tulis isyaratnya: NUMERALS lalu huruf A-I/K (lihat README).")
            elif ch in SEMAPHORE:
                seq.append(ch)
        return seq
    seq = list(CLASSES) * args.repeat
    random.Random(args.seed).shuffle(seq)
    return seq


def describe(label: str) -> list[str]:
    if label == "SPACE":
        return ["Kedua tangan turun", "silangkan di depan badan"]
    r, l = SEMAPHORE[label]
    return [f"Kanan: {DIR_TEXT[r]}", f"Kiri: {DIR_TEXT[l]}"]


def draw_ui(frame, label, phase, remaining, idx, total, paused):
    view = cv2.flip(frame, 1)  # tampilan cermin untuk orang yang direkam
    h, w = view.shape[:2]
    panel = np.full((h, 380, 3), KHAKI, np.uint8)
    cv2.rectangle(panel, (0, 0), (379, h - 1), BROWN, 6)
    name = {"SPACE": "SPASI", "NUMERALS": "ANGKA"}.get(label, label)
    big = len(name) == 1
    cv2.putText(panel, name, (40, 230), cv2.FONT_HERSHEY_DUPLEX, 5.5 if big else 1.8, BROWN, 12 if big else 5, cv2.LINE_AA)
    for i, line in enumerate(describe(label)):
        cv2.putText(panel, line, (24, 300 + i * 34), cv2.FONT_HERSHEY_SIMPLEX, 0.75, BROWN, 2, cv2.LINE_AA)
    color = {"prep": BROWN, "hold": RED, "rest": GREEN}[phase]
    text = {"prep": f"Siap... {max(0, remaining):.0f}", "hold": "TAHAN!", "rest": "Istirahat"}[phase]
    cv2.putText(panel, text, (24, 420), cv2.FONT_HERSHEY_DUPLEX, 1.4, color, 3, cv2.LINE_AA)
    cv2.putText(panel, f"{idx + 1} / {total}", (24, h - 30), cv2.FONT_HERSHEY_SIMPLEX, 0.8, BROWN, 2, cv2.LINE_AA)
    if paused:
        cv2.putText(view, "JEDA - tekan spasi", (30, 60), cv2.FONT_HERSHEY_DUPLEX, 1.4, RED, 3, cv2.LINE_AA)
    if phase == "hold":
        cv2.rectangle(view, (0, 0), (w - 1, h - 1), RED, 12)
    return np.hstack([view, panel])


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--name", required=True, help="kode orang, mis. P1 (jangan nama lengkap)")
    ap.add_argument("--sentence", help="rekam kalimat ini, bukan 28 isyarat acak")
    ap.add_argument("--repeat", type=int, default=1, help="berapa kali tiap isyarat (mode acak)")
    ap.add_argument("--camera", type=int, default=0)
    ap.add_argument("--source", help="file video sebagai pengganti kamera (untuk uji)")
    ap.add_argument("--prep", type=float, default=3.0)
    ap.add_argument("--hold", type=float, default=2.5)
    ap.add_argument("--rest", type=float, default=1.5)
    ap.add_argument("--headless", action="store_true", help="tanpa jendela (uji otomatis)")
    ap.add_argument("--seed", type=int, default=None)
    args = ap.parse_args()

    seq = sequence_from(args)
    cap = cv2.VideoCapture(args.source if args.source else args.camera)
    if not cap.isOpened():
        raise SystemExit("Kamera / video tidak bisa dibuka.")
    if not args.source:
        cap.set(cv2.CAP_PROP_FRAME_WIDTH, 1280)
        cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 720)
    ok, frame = cap.read()
    if not ok:
        raise SystemExit("Tidak ada frame dari kamera.")
    h, w = frame.shape[:2]

    out_dir = RECORDINGS_DIR / f"{args.name}_{time.strftime('%Y%m%d-%H%M%S')}"
    out_dir.mkdir(parents=True, exist_ok=True)
    writer = cv2.VideoWriter(str(out_dir / "video.mp4"), cv2.VideoWriter_fourcc(*"mp4v"), 30, (w, h))
    frames_f = open(out_dir / "frames.csv", "w", newline="")
    fw = csv.writer(frames_f)
    fw.writerow(["frame", "t_sec"])
    labels = []

    t0 = time.perf_counter()
    clock = (lambda i: i / 30.0) if args.source else (lambda i: time.perf_counter() - t0)
    i, idx, paused = 0, 0, False
    phase, phase_start, cur = "prep", 0.0, {}
    durations = {"prep": args.prep, "hold": args.hold, "rest": args.rest}
    while idx < len(seq):
        if i > 0:
            ok, frame = cap.read()
            if not ok:
                break
        t = clock(i)
        writer.write(frame)
        fw.writerow([i, f"{t:.4f}"])
        i += 1
        if not paused and t - phase_start >= durations[phase]:
            if phase == "prep":
                cur = {"label": seq[idx], "prep_start": phase_start, "hold_start": t}
                phase = "hold"
            elif phase == "hold":
                cur["hold_end"] = t
                labels.append(cur)
                phase = "rest"
            else:
                idx += 1
                phase = "prep"
            phase_start = t
        if not args.headless and idx < len(seq):
            remaining = durations[phase] - (t - phase_start)
            cv2.imshow("Rekam semaphore", draw_ui(frame, seq[idx], phase, remaining, idx, len(seq), paused))
            key = cv2.waitKey(1) & 0xFF
            if key == ord("q"):
                break
            if key == ord(" "):
                paused = not paused
            if key == ord("r"):  # ulangi isyarat sekarang
                if phase == "rest" and labels:
                    labels.pop()
                phase, phase_start = "prep", t
    cap.release()
    writer.release()
    frames_f.close()
    if not args.headless:
        cv2.destroyAllWindows()
    with open(out_dir / "labels.csv", "w", newline="") as f:
        lw = csv.DictWriter(f, fieldnames=["label", "prep_start", "hold_start", "hold_end"])
        lw.writeheader()
        for row in labels:
            lw.writerow({k: (f"{v:.4f}" if isinstance(v, float) else v) for k, v in row.items()})
    (out_dir / "meta.json").write_text(json.dumps({
        "name": args.name, "sentence": args.sentence, "n_labels": len(labels), "frames": i,
        "prep": args.prep, "hold": args.hold, "rest": args.rest, "source": args.source or f"camera:{args.camera}",
    }, indent=2))
    print(f"{len(labels)} isyarat, {i} frame -> {out_dir}")


if __name__ == "__main__":
    main()
