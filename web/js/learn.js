// Mode belajar: target huruf, petunjuk gerakan, umpan balik per lengan, skor.
import { DIRECTIONS, SEMAPHORE, angleDiff, describe } from "./semaphore.js";

export const LESSON_ORDER = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ", "SPACE", "NUMERALS"];
const PRAISE = ["Hebat!", "Mantap, benar!", "Sip, tepat sekali!", "Keren, lanjut!"];
const OK_DEG = 22.5;

// Umpan balik satu lengan, dari sudut pandang pengguna (tampilan cermin).
function armHint(side, cur, dir) {
  const target = DIRECTIONS[dir];
  if (Math.abs(angleDiff(cur, target)) < OK_DEG) return { ok: true, text: `Tangan ${side} sudah pas` };
  const r = (d) => (d * Math.PI) / 180;
  const dy = Math.sin(r(target)) - Math.sin(r(cur));
  const dx = Math.cos(r(target)) - Math.cos(r(cur));
  if (Math.abs(dy) >= Math.abs(dx)) {
    return { ok: false, text: dy > 0 ? `Angkat tangan ${side} lebih tinggi` : `Turunkan tangan ${side}` };
  }
  // koordinat gambar: x negatif (kiri gambar) = sisi kanan tubuh pengguna
  return { ok: false, text: dx < 0 ? `Arahkan tangan ${side} lebih ke kanan` : `Arahkan tangan ${side} lebih ke kiri` };
}

export function feedback(label, angles) {
  if (!angles || label === "SPACE") return null;
  const [r, l] = SEMAPHORE[label];
  return [armHint("kanan", angles.right, r), armHint("kiri", angles.left, l)];
}

export class Lesson {
  constructor() {
    this.index = 0;
    this.stars = 0;
    this.done = new Set();
    this.startedAt = performance.now();
    this.lastHintAt = 0;
  }
  get target() { return LESSON_ORDER[this.index]; }
  set(label) { this.index = LESSON_ORDER.indexOf(label); this.startedAt = performance.now(); }
  next() { this.index = (this.index + 1) % LESSON_ORDER.length; this.startedAt = performance.now(); }
  prev() { this.index = (this.index - 1 + LESSON_ORDER.length) % LESSON_ORDER.length; this.startedAt = performance.now(); }
  succeed() {
    if (!this.done.has(this.target)) this.stars++;
    this.done.add(this.target);
    return PRAISE[Math.floor(Math.random() * PRAISE.length)];
  }
  instruction() {
    const name = this.target === "SPACE" ? "spasi" : this.target === "NUMERALS" ? "tanda angka" : `huruf ${this.target}`;
    return `Ayo peragakan ${name}. ${describe(this.target).join(". ")}.`;
  }
}
