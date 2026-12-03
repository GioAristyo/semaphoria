// Decoder temporal — cermin dari src/semaphore/decoder.py (logika harus identik).
// EMA smoothing -> kandidat stabil >= holdMs & confidence >= threshold -> commit sekali,
// lalu terkunci sampai pose berubah. SPACE -> " ", NUMERALS -> toggle mode angka, J (mode angka) -> mode huruf.

import { LETTERS_FOLLOW, NUMERAL_MAP } from "./semaphore.js";

export const NONE = "NONE";

export class Decoder {
  constructor(classes, { alpha = 0.5, threshold = 0.7, holdMs = 300 } = {}) {
    this.classes = classes;
    this.cfg = { alpha, threshold, holdMs };
    this.reset();
  }

  reset() {
    this.p = null;
    this.cand = null;
    this.candSince = null;
    this.locked = null;
    this.numeric = false;
    this.text = "";
    this.events = [];
  }

  mapToken(token) {
    if (token === "SPACE") return " ";
    if (token === "NUMERALS") { this.numeric = !this.numeric; return ""; }
    if (this.numeric) {
      if (token === LETTERS_FOLLOW) { this.numeric = false; return ""; }
      return NUMERAL_MAP[token] ?? token;
    }
    return token;
  }

  step(proba, tMs) {
    const a = this.cfg.alpha;
    this.p = this.p === null ? proba.slice() : proba.map((v, i) => a * v + (1 - a) * this.p[i]);
    let k = 0;
    for (let i = 1; i < this.p.length; i++) if (this.p[i] > this.p[k]) k = i;
    const conf = this.p[k];
    const label = this.classes[k];
    if (label !== this.cand) { this.cand = label; this.candSince = tMs; }
    const stable = conf >= this.cfg.threshold && tMs - this.candSince >= this.cfg.holdMs;
    let committed = null;
    if (stable && label !== this.locked) {
      if (label !== NONE) {
        const text = this.mapToken(label);
        this.text += text;
        committed = { t_ms: tMs, token: label, text };
        this.events.push(committed);
      }
      this.locked = label;
    }
    const progress = conf < this.cfg.threshold ? 0 : this.cfg.holdMs > 0 ? Math.min(1, (tMs - this.candSince) / this.cfg.holdMs) : 1;
    return { label, conf, stable, committed, progress, numeric: this.numeric };
  }

  backspace() {
    this.text = this.text.slice(0, -1);
  }
}
