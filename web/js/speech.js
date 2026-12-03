// Suara. Prioritas:
//   1. Piper TTS lokal lewat server.py (/api/tts) — suara Bahasa Indonesia, offline, jalan di Chrome Linux.
//   2. Web Speech API bawaan browser (cadangan; di Chrome Linux biasanya tidak ada suara).

const LETTER_NAMES = {
  A: "a", B: "be", C: "ce", D: "de", E: "e", F: "ef", G: "ge", H: "ha", I: "i", J: "je", K: "ka",
  L: "el", M: "em", N: "en", O: "o", P: "pe", Q: "ki", R: "er", S: "es", T: "te", U: "u", V: "ve",
  W: "we", X: "eks", Y: "ye", Z: "zet",
};

export function spellToken(token, text, numeric = false) {
  if (token === "SPACE") return "spasi";
  if (token === "NUMERALS") return numeric ? "mode angka" : "mode huruf";
  if (/^[0-9]$/.test(text)) return text;
  return LETTER_NAMES[token] ?? token;
}

export class Speaker {
  constructor() {
    this.enabled = true;
    this.engine = "none";
    this.buffers = new Map();
    this.ctx = null;
    this.current = null;
    this.queue = Promise.resolve();
    this.webVoice = null;
    if ("speechSynthesis" in window) {
      const pick = () => {
        const voices = speechSynthesis.getVoices();
        this.webVoice = voices.find((v) => v.lang?.toLowerCase().startsWith("id")) ?? voices[0] ?? null;
        if (this.engine === "none" && voices.length) this.engine = "browser";
      };
      pick();
      speechSynthesis.addEventListener?.("voiceschanged", pick);
    }
    // AudioContext hanya boleh mulai setelah interaksi pengguna (kebijakan autoplay browser)
    const unlock = () => { this._ctx().resume?.(); };
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
  }

  async init() {
    try {
      const h = await fetch("api/health").then((r) => (r.ok ? r.json() : null));
      if (h?.tts) this.engine = "piper";
    } catch { /* tanpa server.py: pakai suara browser */ }
    return this.engine;
  }

  get label() {
    return { piper: "Piper (offline, Bahasa Indonesia)", browser: "suara browser", none: "tidak tersedia" }[this.engine];
  }

  _ctx() {
    this.ctx ??= new AudioContext();
    return this.ctx;
  }

  async _buffer(text) {
    const key = text.toLowerCase();
    if (!this.buffers.has(key)) {
      const p = fetch(`api/tts?text=${encodeURIComponent(key)}`)
        .then((r) => { if (!r.ok) throw new Error(`TTS ${r.status}`); return r.arrayBuffer(); })
        .then((ab) => this._ctx().decodeAudioData(ab));
      this.buffers.set(key, p);
      p.catch(() => this.buffers.delete(key));
    }
    return this.buffers.get(key);
  }

  // Muat lebih dulu (mis. nama huruf) supaya suara pertama tidak terlambat. Satu per satu dengan jeda,
  // bukan sekaligus, agar tidak menimbulkan lonjakan CPU yang mengganggu deteksi pose.
  async preload(texts) {
    if (this.engine !== "piper") return;
    for (const t of texts) {
      await this._buffer(t).catch(() => {});
      await new Promise((r) => setTimeout(r, 250));
    }
  }

  // Bunyi "blip" pixel singkat (tanpa TTS) untuk huruf yang benar / salah di mode Susun Kalimat
  blip(ok = true) {
    if (!this.enabled) return;
    const ctx = this._ctx();
    const t = ctx.currentTime;
    (ok ? [660, 990] : [220, 165]).forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "square";
      o.frequency.value = f;
      g.gain.setValueAtTime(0.06, t + i * 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.08 + 0.09);
      o.connect(g).connect(ctx.destination);
      o.start(t + i * 0.08);
      o.stop(t + i * 0.08 + 0.1);
    });
  }

  stop() {
    try { this.current?.stop(); } catch { /* sudah berhenti */ }
    this.current = null;
    if ("speechSynthesis" in window) speechSynthesis.cancel();
  }

  say(text, { interrupt = true } = {}) {
    if (!this.enabled || !text?.trim()) return Promise.resolve();
    if (interrupt) { this.stop(); this.queue = Promise.resolve(); }
    this.queue = this.queue.then(() => this._sayNow(text)).catch((e) => console.warn("Suara gagal:", e));
    return this.queue;
  }

  async _sayNow(text) {
    if (this.engine === "piper") {
      const buf = await this._buffer(text);
      const ctx = this._ctx();
      await ctx.resume?.();
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      this.current = src;
      src.start();
      await new Promise((res) => src.addEventListener("ended", res));
    } else if (this.engine === "browser") {
      await new Promise((res) => {
        const u = new SpeechSynthesisUtterance(text);
        u.lang = "id-ID";
        if (this.webVoice) u.voice = this.webVoice;
        u.onend = u.onerror = res;
        speechSynthesis.speak(u);
      });
    }
  }
}
