// Peraga pixel badan penuh: berseragam pramuka, berkacu merah-putih, memegang bendera semaphore.
// Wujudnya bisa diganti (Kak Sema atau anggota tim, lihat characters.js). Digambar prosedural di
// kanvas 128x124 (pixel halus) lalu diperbesar, sehingga bisa memperagakan semua isyarat dari tabel semaphore.
// Peraga tampil seperti CERMIN pengguna: lengan kanan peraga ada di sisi kanan layar.

import { DIRECTIONS, SEMAPHORE } from "./semaphore.js";
import { BUILD, CHARACTERS, UNIFORM as U, drawFace, drawHair, outline, rect } from "./characters.js";

// Kanvas cukup lebar/tinggi untuk jangkauan lengan + tongkat + bendera ke segala arah (tidak terpotong).
const W = 128, H = 124;

// Garis tebal pixel (lengan): langkahi titik-titik di sepanjang garis.
function thickLine(g, x0, y0, x1, y1, t, color) {
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2);
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n;
    rect(g, x - t / 2, y - t / 2, t, t, color);
  }
}

function flag(g, x, y, ang) {
  // bendera semaphore 12x12 di ujung tongkat, terbagi diagonal merah/kuning
  const dx = Math.cos(ang), dy = -Math.sin(ang);
  const sx = x + dx * 10, sy = y + dy * 10;
  thickLine(g, x, y, sx, sy, 2, "#8c5d37");
  const ox = Math.round(sx - 6), oy = Math.round(sy - 6);
  for (let i = 0; i < 12; i++)
    for (let j = 0; j < 12; j++) {
      const red = i + j < 12;
      const shade = j > 8 || (i + j) % 11 === 0;
      rect(g, ox + i, oy + j, 1, 1, red ? (shade ? "#9c0c24" : U.red) : (shade ? "#d6a51c" : U.yellow));
    }
}

// Sudut layar (derajat, 0 = kanan layar, 90 = atas) untuk lengan peraga dari label.
// Tabel memakai koordinat gambar mentah (tidak di-mirror); peraga = tampilan cermin -> 180 - θ.
export function mascotAngles(label) {
  if (!label || label === "NONE") return { right: 270, left: 270 };
  if (label === "SPACE") return { right: 252, left: 288 };
  const [r, l] = SEMAPHORE[label];
  return { right: (540 - DIRECTIONS[r]) % 360, left: (540 - DIRECTIONS[l]) % 360 };
}

export class Mascot {
  constructor(canvas, characterId = "sema") {
    this.canvas = canvas;
    this.low = document.createElement("canvas");
    this.low.width = W; this.low.height = H;
    this.g = this.low.getContext("2d", { willReadFrequently: true });
    this.state = { right: 270, left: 270 };
    this.target = { right: 270, left: 270 };
    this.mood = "idle";
    this.blink = false;
    this.setCharacter(characterId);
    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
  }

  setCharacter(id) {
    this.c = CHARACTERS[id] ?? CHARACTERS.sema;
  }

  pose(label, mood = "idle") {
    this.target = mascotAngles(label);
    this.mood = mood;
  }

  _loop(t) {
    requestAnimationFrame(this._loop);
    // Hemat: hanya untuk peraga yang terlihat, maks ±30 fps, dan hanya digambar ulang bila ada yang berubah.
    if (this.canvas.offsetParent === null || t - (this._last ?? 0) < 33) return;
    this._last = t;
    for (const k of ["right", "left"]) {
      const d = ((((this.target[k] - this.state[k] + 180) % 360) + 360) % 360) - 180;
      this.state[k] = Math.abs(d) < 0.5 ? this.target[k] : (this.state[k] + d * 0.3 + 360) % 360;
    }
    this.blink = (t % 3200) < 140;
    const sig = `${this.c.name}|${this.state.right.toFixed(1)}|${this.state.left.toFixed(1)}|${this.blink}|${this.mood}`;
    if (sig === this._sig && this.mood !== "happy") return;   // mood "happy" beranimasi (lompat kecil)
    this._sig = sig;
    this.draw(t);
  }

  draw(t) {
    const g = this.g, c = this.c, b = BUILD[c.build];
    g.clearRect(0, 0, W, H);
    const bob = this.mood === "happy" ? Math.round(Math.abs(Math.sin(t / 120)) * -4) : 0;
    const cx = 64, top = 18 + bob - b.lift, sw = b.shirt, hw = b.head;
    const sx = cx - Math.floor(sw / 2);
    // kaki, kaus kaki & sepatu
    const legW = c.build === "big" ? 12 : 10;
    for (const x of [cx - legW - 1, cx + 1]) {
      rect(g, x, top + 68, legW, b.leg, U.pants);
      rect(g, x + 1, top + 68, 2, b.leg, "#5e3c23");
      rect(g, x + legW - 2, top + 68, 2, b.leg, "#3a2414");
    }
    for (const x of [cx - legW - 3, cx + 1]) {
      rect(g, x, top + 68 + b.leg, legW + 2, 4, U.shoe);
      rect(g, x + 2, top + 68 + b.leg, legW - 4, 1, "#5a4030");
    }
    // badan: kemeja khaki, lipatan, kancing, saku berpenutup, pangkat
    rect(g, sx, top + 34, sw, 36, U.shirt);
    rect(g, sx, top + 34, 3, 36, U.shirtDark); rect(g, sx + sw - 3, top + 34, 3, 36, U.shirtDark);
    rect(g, sx + 3, top + 35, 2, 30, "#dab97f");
    rect(g, cx, top + 46, 1, 18, U.shirtDark);
    for (let y = 50; y < 64; y += 6) rect(g, cx - 2, top + y, 2, 2, "#fff0cf");
    for (const x of [cx - 12, cx + 4]) {
      rect(g, x, top + 45, 8, 8, U.pocket); rect(g, x, top + 45, 8, 2, "#9a7742"); rect(g, x + 3, top + 46, 2, 2, U.badge);
    }
    rect(g, sx + 1, top + 35, 6, 2, U.pants); rect(g, sx + sw - 7, top + 35, 6, 2, U.pants);
    rect(g, sx, top + 64, sw, 4, U.belt); rect(g, cx - 3, top + 64, 6, 4, U.badge); rect(g, cx - 1, top + 65, 2, 2, "#8c6a1c");
    // kacu merah-putih (segitiga) + ring
    for (let i = 0; i < 12; i++) rect(g, cx - 12 + i, top + 32 + i, 24 - 2 * i, 1, i < 4 ? U.white : U.red);
    rect(g, cx - 1, top + 42, 2, 4, "#9c0c24");
    rect(g, cx - 3, top + 36, 6, 4, U.badge); rect(g, cx - 2, top + 36, 2, 1, "#ffe38a");
    // leher & kepala (sudut dibulatkan) + telinga
    const hx = cx - Math.floor(hw / 2);
    rect(g, cx - 4, top + 30, 8, 4, c.shade);
    rect(g, hx - 2, top + 18, 2, 6, c.skin); rect(g, hx + hw, top + 18, 2, 6, c.shade);
    rect(g, hx + 2, top + 8, hw - 4, 24, c.skin);
    rect(g, hx, top + 10, hw, 19, c.skin);
    rect(g, hx + 2, top + 29, hw - 4, 2, c.shade);
    rect(g, hx + hw - 2, top + 12, 2, 16, c.shade);
    drawHair(g, c, hx, top + 8, hw);
    drawFace(g, c, cx, top + 8, { blink: this.blink, happy: this.mood === "happy" });
    // lengan (pundak di layar: kanan peraga = sisi kanan layar)
    const arm = (shx, ang) => {
      const a = (ang * Math.PI) / 180, L = 24, sy = top + 37;
      const ex = shx + Math.cos(a) * L, ey = sy - Math.sin(a) * L;
      const t0 = c.build === "big" ? 8 : 6;
      thickLine(g, shx, sy, ex, ey, t0, U.shirt);
      thickLine(g, shx, sy + 1, ex, ey + 1, 2, U.shirtDark);
      thickLine(g, shx + Math.cos(a) * (L - 5), sy - Math.sin(a) * (L - 5), ex, ey, t0, U.shirtDark);   // manset
      rect(g, ex - 3, ey - 3, 6, 6, c.skin); rect(g, ex - 3, ey + 1, 6, 2, c.shade);
      flag(g, ex, ey, a);
    };
    arm(sx, this.state.left);            // lengan kiri peraga: sisi kiri layar
    arm(sx + sw, this.state.right);      // lengan kanan peraga: sisi kanan layar
    outline(g, W, H);

    const out = this.canvas.getContext("2d");
    out.imageSmoothingEnabled = false;
    out.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const s = Math.max(1, Math.floor(Math.min(this.canvas.width / W, this.canvas.height / H)));
    out.drawImage(this.low, (this.canvas.width - W * s) / 2, (this.canvas.height - H * s) / 2, W * s, H * s);
  }
}
