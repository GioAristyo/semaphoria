// Latar bumi perkemahan & tekstur kayu: pixel art halus yang digambar SEKALI saat halaman dibuka,
// lalu dipakai sebagai gambar latar CSS (tidak ada animasi, jadi tidak mengurangi FPS).

import { createCrew } from "./crew.js";

// acak berbiji: pemandangan selalu sama setiap dibuka
function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

function canvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d");
  const fill = (x, y, fw, fh, color) => { g.fillStyle = color; g.fillRect(Math.round(x), Math.round(y), Math.round(fw), Math.round(fh)); };
  return { c, g, fill };
}

// Gradasi bertingkat dengan dithering Bayer 4x4
function dither(fill, W, y0, y1, colors) {
  for (let y = y0; y < y1; y++) {
    const t = ((y - y0) / (y1 - y0)) * (colors.length - 1);
    const i = Math.min(colors.length - 2, Math.floor(t));
    fill(0, y, W, 1, colors[i]);
    for (let x = 0; x < W; x++) if ((BAYER[(y % 4) * 4 + (x % 4)] + 0.5) / 16 < t - i) fill(x, y, 1, 1, colors[i + 1]);
  }
}

function ridge(fill, W, H, rnd, base, amp, color, light) {
  const a = rnd() * 6, b = rnd() * 6;
  for (let x = 0; x < W; x++) {
    const y = Math.round(base + Math.sin(x / 71 + a) * amp + Math.sin(x / 23 + b) * amp * 0.35 + rnd() * 1.4);
    fill(x, y, 1, H - y, color);
    fill(x, y, 1, 1 + (rnd() < 0.4 ? 1 : 0), light);
  }
}

function pine(fill, x, y, h, dark, mid) {
  fill(x - 1, y - 4, 3, 5, "#3a2414");
  for (let i = 0; i < h; i++) {
    const w = Math.round(((i % 7) + 2 + i * 0.28) * 0.8);
    const yy = y - 4 - h + i;
    fill(x - w, yy, w * 2 + 1, 1, dark);
    fill(x - w, yy, Math.max(1, w - 1), 1, mid);
  }
}

function tent(fill, x, y, w, h, body, shade) {
  for (let i = 0; i < h; i++) {
    const half = Math.round((w / 2) * (i / h));
    fill(x - half, y - h + i, half, 1, body);
    fill(x, y - h + i, half + 1, 1, shade);
    if (i > h * 0.35) { const d = Math.round(half * 0.35); fill(x - d, y - h + i, d * 2 + 1, 1, "#2b1a0e"); }
  }
  fill(x, y - h - 4, 1, 5, "#3a2414"); fill(x + 1, y - h - 4, 6, 2, "#c8102e"); fill(x + 1, y - h - 2, 6, 2, "#fffdf9");
}

const CLOUDS = [[90, 52, 26], [260, 88, 18], [430, 34, 14], [610, 110, 16]];

function cloud(fill, rnd, cx, cy, n) {
  for (let i = 0; i < n; i++) {
    const w = 10 + Math.floor(rnd() * 22), x = cx + (i - n / 2) * 3 + rnd() * 8, y = cy + rnd() * 10 - (w > 22 ? 6 : 0);
    fill(x, y, w, 5, "#fffaf0"); fill(x + 2, y - 2, w - 4, 2, "#fffaf0"); fill(x + 1, y + 5, w - 2, 1, "#e4d9c4");
  }
}

// api unggun; t menggerakkan lidah api
function campfire(fill, x, y, t) {
  fill(x - 20, y - 1, 40, 4, "#3a2414"); fill(x - 14, y - 4, 28, 3, "#5a3a20");
  for (const [w, h, col, k] of [[18, 22, "#c8102e", 0], [12, 16, "#f08a24", 2], [6, 10, "#fbe06a", 4]]) {
    const hh = Math.round(h + Math.sin(t * 11 + k) * 3);
    for (let i = 0; i < hh; i++) {
      const half = Math.round((w / 2) * Math.sin(((i + 1) / (hh + 1)) * 2.4));
      const sway = Math.round(Math.sin(t * 9 + i * 0.35 + k) * 2 * (1 - i / hh));
      fill(x - half + sway, y - 4 - hh + i, half * 2, 1, col);
    }
  }
}

export function drawCampsite(W = 640, H = 360, { live = false } = {}) {
  const { c, fill } = canvas(W, H);
  const rnd = seeded(1961);
  dither(fill, W, 0, 210, ["#7fb6d9", "#a8d0e0", "#d6e3d0", "#f6e2b0", "#f7c98a"]);
  // matahari & awan
  for (let r = 22; r > 0; r--) for (let x = -r; x <= r; x++) {
    const hh = Math.round(Math.sqrt(r * r - x * x));
    fill(520 + x, 66 - hh, 1, hh * 2, r > 17 ? "#fbe7a8" : "#fff3c4");
  }
  for (const [cx, cy, n] of live ? [] : CLOUDS) {   // versi bergerak menggambar awannya sendiri
    cloud(fill, rnd, cx, cy, n);
  }
  ridge(fill, W, H, rnd, 172, 26, "#8aa6a0", "#a9c0b4");
  ridge(fill, W, H, rnd, 206, 18, "#5f8467", "#7d9f78");
  for (let i = 0; i < 150; i++) pine(fill, Math.floor(rnd() * W), 232 + Math.floor(rnd() * 14), 14 + Math.floor(rnd() * 14), "#35563c", "#456b48");
  ridge(fill, W, H, rnd, 244, 6, "#6f8f3e", "#8dac52");
  dither(fill, W, 262, H, ["#6f8f3e", "#5b7a32", "#47622a"]);
  for (let i = 0; i < 1800; i++) {               // helai rumput & bunga
    const x = Math.floor(rnd() * W), y = 250 + Math.floor(rnd() * (H - 250));
    fill(x, y, 1, 2 + (rnd() < 0.3 ? 2 : 0), rnd() < 0.5 ? "#8dac52" : "#3c5424");
    if (rnd() < 0.025) fill(x, y - 1, 2, 2, rnd() < 0.5 ? "#fffdf9" : "#f2c230");
  }
  for (const [x, y, h] of [[16, 318, 62], [48, 296, 44], [592, 300, 48], [628, 326, 66], [566, 284, 30]]) pine(fill, x, y, h, "#28442f", "#3a5e3e");
  tent(fill, 118, 306, 96, 54, "#d99a4e", "#a96f32");
  tent(fill, 500, 292, 74, 42, "#c8503c", "#92352a");
  if (!live) campfire(fill, 320, 331, 0);
  return c;
}

function woodTile(base, dark, light, seed, plank = 24, size = 96) {
  const { c, fill } = canvas(size, size);
  const rnd = seeded(seed);
  fill(0, 0, size, size, base);
  for (let y = 0; y < size; y++) for (let n = 0; n < 3; n++) {      // serat halus
    fill(Math.floor(rnd() * size), y, 4 + Math.floor(rnd() * 20), 1, rnd() < 0.55 ? dark : light);
  }
  for (let y = 0; y < size; y += plank) { fill(0, y, size, 1, light); fill(0, y + plank - 1, size, 1, "#24150c"); }
  return c;
}

export function applyScenery(root = document.documentElement) {
  const put = (name, c) => root.style.setProperty(name, `url(${c.toDataURL()})`);
  put("--scene", drawCampsite());
  put("--wood", woodTile("#7a4e2c", "#68411f", "#8c5d37", 7));
  put("--wood-light", woodTile("#b98552", "#a87444", "#c79661", 23));
  put("--wood-dark", woodTile("#4a2e1a", "#3d2514", "#573820", 11, 32));
}

// Latar layar awal yang hidup: awan bergeser, burung terbang, api unggun menyala, bendera tenda
// berkibar, kupu-kupu. Hanya digambar saat layar awal terlihat, jadi tidak membebani saat kamera menyala.
export function animateCamp(target) {
  const W = target.width, H = target.height;
  const g = target.getContext("2d");
  const base = drawCampsite(W, H, { live: true });
  const fill = (x, y, w, h, color) => { g.fillStyle = color; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  const clouds = CLOUDS.map(([cx, cy, n], i) => {          // tiap awan digambar sekali lalu digeser
    const { c, fill: f } = canvas(130, 36);
    cloud(f, seeded(40 + i), 55, 14, n);
    return { c, x: cx - 55, y: cy - 14, speed: 4 + i * 2 };
  });
  const crew = createCrew();
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let last = 0;
  const draw = (ms) => {
    if (!still) requestAnimationFrame(draw);
    if (!still && (target.offsetParent === null || ms - last < 33)) return;
    last = ms;
    const t = ms / 1000;
    g.drawImage(base, 0, 0);
    // awan: digambar di atas matahari, lalu muncul lagi dari kiri
    for (const k of clouds) g.drawImage(k.c, Math.round(((k.x + t * k.speed + 130) % (W + 130)) - 130), k.y);
    for (let i = 0; i < 4; i++) {                            // burung
      const x = ((t * 22 + i * 23 + (i % 2) * 190) % (W + 60)) - 30, y = 96 + i * 9 + Math.sin(t * 2 + i) * 4;
      const up = Math.sin(t * 9 + i) > 0 ? -2 : 1;
      fill(x, y, 2, 1, "#3a2414");
      for (const d of [-1, 1]) { fill(x + d * 2, y + up / 2, 2, 1, "#3a2414"); fill(x + d * 4, y + up, 2, 1, "#3a2414"); }
    }
    for (const [x, y] of [[119, 252], [501, 250]]) {         // bendera di puncak tenda
      fill(x - 1, y - 10, 1, 12, "#3a2414");
      for (let i = 0; i < 14; i++) {
        const dy = Math.sin(t * 8 - i * 0.55) * 2 * (i / 14);
        fill(x + i, y - 10 + dy, 1, 4, "#c8102e"); fill(x + i, y - 6 + dy, 1, 4, "#fffdf9");
      }
    }
    campfire(fill, 274, 292, t);
    for (let i = 0; i < 5; i++) {                            // percikan api
      const p = (t * 0.7 + i / 5) % 1;
      fill(274 + Math.sin(i * 7 + t * 3) * 10 * p, 270 - p * 40, 1, 1, p < 0.6 ? "#fbe06a" : "#f08a24");
    }
    crew(g, fill, t);
    for (const [i, col] of [[0, "#fffdf9"], [1, "#f2c230"], [2, "#f7a6b8"]]) {   // kupu-kupu
      const x = 140 + i * 180 + Math.sin(t * 0.6 + i * 2) * 55, y = 272 + Math.sin(t * 1.7 + i) * 16;
      const w = Math.sin(t * 16 + i) > 0 ? 3 : 1;
      fill(x - w, y, w, 3, col); fill(x + 1, y, w, 3, col); fill(x, y, 1, 4, "#24150c");
    }
  };
  draw(0);
}
