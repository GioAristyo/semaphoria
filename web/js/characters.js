// Karakter pixel peraga: Kak Sema (maskot) + 4 anggota tim, wujud diambil dari video data,
// semuanya berseragam pramuka (kemeja khaki, kacu merah-putih).
// Dipakai oleh mascot.js (peraga badan penuh). Foto asli tim tidak dipakai di web (privasi).

export const UNIFORM = {
  shirt: "#c9a46c", shirtDark: "#a8834d", pocket: "#b38f57",
  pants: "#4a2e1a", shoe: "#24150c", belt: "#3a2414", badge: "#e3b341",
  red: "#c8102e", white: "#fffdf9", yellow: "#f2c230",
  eye: "#1b120c", frame: "#141110", lens: "#d6e6ee", cheek: "#e98b7a",
};

// build: proporsi badan (lebar kemeja, lebar kepala, panjang kaki)
export const CHARACTERS = {
  sema: {
    name: "Kak Sema", role: "Maskot", skin: "#f0c08a", shade: "#d39a62", hair: "#2b1a10", hairLight: "#4a3020",
    hairStyle: "beret", glasses: false, beard: false, build: "normal",
  },
  naufalR: {
    name: "Naufal R", skin: "#e0ad7e", shade: "#c28d5f", hair: "#1a1210", hairLight: "#3a2a22",
    hairStyle: "side", glasses: true, beard: false, build: "tall",
  },
  naufalG: {
    name: "Naufal G", skin: "#c48c5c", shade: "#a26e44", hair: "#17100b", hairLight: "#36261b",
    hairStyle: "curly", glasses: false, beard: true, build: "big",
  },
  kevin: {
    name: "Kevin", skin: "#a56c45", shade: "#865333", hair: "#110b08", hairLight: "#2e211a",
    hairStyle: "messy", glasses: false, beard: false, build: "slim",
  },
  gio: {
    name: "Giofani", skin: "#eec49a", shade: "#d1a176", hair: "#1a1410", hairLight: "#3b2c24",
    hairStyle: "bangs", glasses: false, beard: false, build: "slim",
  },
};

export const BUILD = {
  normal: { shirt: 32, head: 24, leg: 24, lift: 0 },
  slim: { shirt: 28, head: 24, leg: 24, lift: 0 },
  tall: { shirt: 30, head: 24, leg: 26, lift: 2 },
  big: { shirt: 38, head: 28, leg: 24, lift: 0 },
};

export function rect(g, x, y, w, h, color) {
  g.fillStyle = color;
  g.fillRect(Math.round(x), Math.round(y), w, h);
}
const px = (g, pts, color, s = 2) => pts.forEach(([x, y]) => rect(g, x, y, s, s, color));

// Garis tepi 1 pixel di sekeliling gambar: bentuk jadi tegas walau pixelnya halus.
export function outline(g, W, H, rgb = [36, 21, 12]) {
  const img = g.getImageData(0, 0, W, H), d = img.data;
  const solid = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) solid[i] = d[i * 4 + 3] > 127 ? 1 : 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (solid[i]) continue;
    if ((x > 0 && solid[i - 1]) || (x < W - 1 && solid[i + 1]) || (y > 0 && solid[i - W]) || (y < H - 1 && solid[i + W])) {
      d.set([...rgb, 255], i * 4);
    }
  }
  g.putImageData(img, 0, 0);
}

// ---------------------------------------------------------------------------
// Rambut peraga (kepala 24–28 px). (x0, y0) = pojok kiri atas kepala.
export function drawHair(g, c, x0, y0, hw) {
  const H = c.hair, L = c.hairLight, x1 = x0 + hw;
  switch (c.hairStyle) {
    case "beret":
      rect(g, x0, y0, hw, 5, H); rect(g, x0, y0 + 5, 3, 7, H); rect(g, x1 - 3, y0 + 5, 3, 7, H);
      rect(g, x0 - 2, y0 - 6, hw + 2, 7, UNIFORM.pants); rect(g, x0 + 1, y0 - 8, hw - 5, 2, UNIFORM.pants);
      rect(g, x0 - 2, y0, hw + 3, 2, "#24150c"); rect(g, x0 + 2, y0 - 6, 8, 1, "#6e4a2c");
      rect(g, x1 - 7, y0 - 5, 5, 5, UNIFORM.badge); rect(g, x1 - 6, y0 - 4, 2, 2, "#fff0a8");
      break;
    case "side":
      rect(g, x0 + 3, y0 - 4, hw - 5, 2, H); rect(g, x0, y0 - 2, hw, 7, H); rect(g, x0, y0 + 5, 9, 2, H);
      rect(g, x0, y0 + 4, 3, 7, H); rect(g, x1 - 2, y0 + 4, 2, 4, H);
      rect(g, x0 + 9, y0 - 2, 6, 1, L); rect(g, x0 + 11, y0, 8, 1, L); rect(g, x0 + 8, y0 - 3, 1, 6, L);
      break;
    case "curly":
      rect(g, x0 - 2, y0 - 4, hw + 4, 9, H); rect(g, x0, y0 + 5, hw, 1, H);
      for (let x = x0 - 2; x < x1; x += 4) { rect(g, x + 1, y0 - 6, 3, 2, H); rect(g, x, y0 + 5, 2, 2, H); }
      rect(g, x0 - 2, y0 + 4, 3, 8, H); rect(g, x1 - 1, y0 + 4, 3, 8, H);
      for (let i = 0; i < 14; i++) rect(g, x0 + ((i * 7) % (hw - 2)), y0 - 4 + ((i * 3) % 8), 2, 1, L);
      break;
    case "messy":
      px(g, [[x0 + 2, y0 - 6], [x0 + 10, y0 - 8], [x0 + 18, y0 - 6], [x1 - 2, y0 - 4]], H);
      rect(g, x0, y0 - 4, hw, 8, H);
      px(g, [[x0 + 2, y0 + 4], [x0 + 4, y0 + 4], [x0 + 10, y0 + 4], [x0 + 12, y0 + 6], [x0 + 18, y0 + 4]], H);
      rect(g, x0, y0 + 4, 2, 8, H); rect(g, x1 - 2, y0 + 4, 2, 6, H);
      px(g, [[x0 + 6, y0 - 3], [x0 + 15, y0 - 2], [x0 + 9, y0]], L, 1);
      break;
    case "bangs":
      rect(g, x0 + 4, y0 - 6, hw - 8, 2, H); rect(g, x0 - 2, y0 - 4, hw + 4, 11, H);
      for (let x = x0 + 2; x < x1 - 3; x += 4) rect(g, x, y0 + 7, 2, 2, H);
      rect(g, x0 - 2, y0 + 7, 4, 10, H); rect(g, x1 - 2, y0 + 7, 4, 10, H);
      rect(g, x0 + 5, y0 - 2, 7, 1, L); rect(g, x0 + 14, y0 - 4, 5, 1, L);
      break;
  }
}

// Wajah (alis, mata berkilau, hidung, kacamata, mulut, jenggot).
export function drawFace(g, c, cx, y0, { blink = false, happy = false } = {}) {
  const E = UNIFORM.eye;
  const ey = y0 + 11;
  for (const x of [cx - 8, cx + 3]) {
    rect(g, x, ey - 3, 5, 1, c.hair);                                   // alis
    if (blink) rect(g, x + 1, ey + 2, 3, 1, E);
    else { rect(g, x + 1, ey, 3, 4, E); rect(g, x + 1, ey, 1, 1, UNIFORM.white); }
  }
  if (c.glasses) {
    const F = UNIFORM.frame;
    for (const x of [cx - 10, cx + 2]) {
      rect(g, x, ey - 1, 8, 1, F); rect(g, x, ey + 5, 8, 1, F); rect(g, x, ey, 1, 5, F); rect(g, x + 7, ey, 1, 5, F);
      rect(g, x + 5, ey, 1, 2, UNIFORM.lens);
    }
    rect(g, cx - 2, ey + 1, 4, 1, F);
  } else {
    rect(g, cx - 10, ey + 6, 4, 2, UNIFORM.cheek); rect(g, cx + 6, ey + 6, 4, 2, UNIFORM.cheek);
  }
  rect(g, cx - 1, ey + 5, 2, 2, c.shade);                               // hidung
  if (c.beard) { rect(g, cx - 5, ey + 8, 10, 1, c.hair); rect(g, cx - 3, ey + 12, 6, 6, c.hair); }
  if (happy) { rect(g, cx - 4, ey + 9, 8, 2, E); rect(g, cx - 3, ey + 11, 6, 1, E); rect(g, cx - 2, ey + 10, 4, 1, UNIFORM.red); }
  else { rect(g, cx - 3, ey + 10, 6, 1, E); rect(g, cx - 4, ey + 9, 1, 1, E); rect(g, cx + 3, ey + 9, 1, 1, E); }
}
