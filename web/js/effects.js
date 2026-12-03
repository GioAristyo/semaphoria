// Efek berhasil: percikan konfeti pixel + lencana. Kanvas hanya ada selama efek berjalan (±1 detik).
const COLORS = ["#c8102e", "#fffdf9", "#f2c230", "#4f7a2a", "#c9a46c"];

export function celebrate(anchor, { big = false } = {}) {
  if (!anchor || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const r = anchor.getBoundingClientRect();
  if (!r.width) return;
  const SCALE = 2;
  const c = document.createElement("canvas");
  c.className = "confetti";
  c.width = Math.ceil(innerWidth / SCALE); c.height = Math.ceil(innerHeight / SCALE);
  document.body.append(c);
  const g = c.getContext("2d");
  const x = (r.left + r.width / 2) / SCALE, y = (r.top + r.height / 2) / SCALE;
  const life = big ? 1600 : 900;
  const bits = Array.from({ length: big ? 160 : 50 }, (_, i) => {
    const a = Math.random() * Math.PI * 2, v = (0.4 + Math.random()) * (big ? 190 : 120);
    return { vx: Math.cos(a) * v, vy: Math.sin(a) * v - 90, color: COLORS[i % COLORS.length], s: 2 + (i % 3) };
  });
  const t0 = performance.now();
  const frame = () => {
    const t = performance.now() - t0, s = t / 1000;
    g.clearRect(0, 0, c.width, c.height);
    for (const b of bits) {
      g.fillStyle = b.color;
      g.fillRect(Math.round(x + b.vx * s), Math.round(y + b.vy * s + 170 * s * s), b.s, b.s);
    }
    if (t < life) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  setTimeout(() => c.remove(), life + 50);
}
