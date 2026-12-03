// Logo Semaphoria: dua bendera semaphore menyilang yang berkibar, dengan kilau cahaya yang lewat.
// Pixel art 128x76 digambar ke ImageData; satu loop untuk semua logo, hanya yang terlihat yang digambar.
const W = 128, H = 76;
const CX = W / 2;
const RED = [200, 16, 46], YELLOW = [242, 194, 48], WOOD = [160, 108, 66], GOLD = [255, 222, 120];
const INK = [36, 21, 12], WHITE = [255, 253, 249];
const FW = 34, FH = 27;                      // ukuran kain bendera
const SPARKS = [[16, 8, 0], [112, 8, 0.9], [64, 5, 1.7], [108, 50, 2.4], [18, 48, 3.1]];

const shade = (c, k) => c.map((v) => Math.max(0, Math.min(255, k > 0 ? v + (255 - v) * k : v * (1 + k))));

function drawLogo(img, t) {
  const d = img.data;
  d.fill(0);
  const set = (x, y, c) => {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = (y * W + x) * 4;
    d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
  };

  for (const side of [-1, 1]) {              // -1 bendera kiri, 1 bendera kanan
    const top = [CX + side * 31, 8], foot = [CX - side * 20, 72];
    const len = Math.hypot(foot[0] - top[0], foot[1] - top[1]);
    const ux = (foot[0] - top[0]) / len, uy = (foot[1] - top[1]) / len;
    // tongkat + ujung emas
    for (let s = 0; s <= len; s += 0.5) {
      const x = top[0] + ux * s, y = top[1] + uy * s;
      set(x - 1, y, shade(WOOD, 0.25)); set(x, y, WOOD); set(x + 1, y, shade(WOOD, -0.3));
    }
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if (i * i + j * j <= 5) set(top[0] + i, top[1] + j, i + j < 0 ? GOLD : shade(GOLD, -0.3));
    // kain: menempel di tongkat, berkibar ke luar; gelombang makin besar di ujung bebas
    const nx = side * Math.abs(uy), ny = Math.abs(ux);
    for (let a = 0; a <= FH; a += 0.5) {
      for (let b = 0; b <= FW; b += 0.5) {
        const f = b / FW;
        const phase = b * 0.27 - t * 7 + (side > 0 ? 1.8 : 0) + a * 0.06;
        const wave = Math.sin(phase) * 3.6 * f;
        const x = top[0] + ux * (a + 3) + nx * b;
        const y = top[1] + uy * (a + 3) + ny * b * 0.45 + wave - f * 3;
        const red = a / FH + f < 1;
        let c = red ? RED : YELLOW;
        const light = Math.cos(phase) * f;                       // lipatan kain: terang & gelap
        c = shade(c, light > 0 ? light * 0.32 : light * 0.38);
        if (a < 1 || a > FH - 1 || b > FW - 1) c = shade(c, -0.3);  // jahitan tepi
        set(x, y, c);
      }
    }
  }

  // garis tepi 1 px
  const solid = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) solid[i] = d[i * 4 + 3] ? 1 : 0;
  // kilau diagonal lewat tiap 2,4 detik
  const sweep = ((t % 2.4) / 0.9) * (W + H) - 10;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (solid[i]) {
      const dist = Math.abs(x + y * 0.8 - sweep);
      if (dist < 7) {
        const k = dist < 2 ? 0.85 : dist < 4 ? 0.5 : 0.22;
        for (let n = 0; n < 3; n++) d[i * 4 + n] += (255 - d[i * 4 + n]) * k;
      }
    } else if ((x > 0 && solid[i - 1]) || (x < W - 1 && solid[i + 1]) || (y > 0 && solid[i - W]) || (y < H - 1 && solid[i + W])) {
      set(x, y, INK);
    }
  }

  // blink-blink: bintang kecil berkelap-kelip
  for (const [x, y, delay] of SPARKS) {
    const p = ((t + delay) % 2) / 0.6;
    if (p > 1) continue;
    const r = Math.round(Math.sin(p * Math.PI) * 4);
    set(x, y, WHITE);
    for (let i = 1; i <= r; i++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) set(x + dx * i, y + dy * i, i === r ? GOLD : WHITE);
    if (r > 2) for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) set(x + dx, y + dy, WHITE);
  }
}

export function startLogos(canvases) {
  const logos = [...canvases].map((c) => {
    c.width = W; c.height = H;
    const g = c.getContext("2d");
    return { c, g, img: g.createImageData(W, H) };
  });
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const render = (ms) => {
    for (const { c, g, img } of logos) {
      if (!still && c.offsetParent === null) continue;
      drawLogo(img, still ? 1.4 : ms / 1000);
      g.putImageData(img, 0, 0);
    }
    if (!still) requestAnimationFrame(render);
  };
  render(0);
}
