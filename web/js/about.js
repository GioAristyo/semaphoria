// Halaman Tentang: peta penjelajahan "Cara kerja", lencana angka hasil, dan api unggun malam tim.
import { CHARACTERS } from "./characters.js";
import { drawSitter } from "./crew.js";
import { pixelText } from "./digits.js";
import { Mascot } from "./mascot.js";
import { SEMAPHORE } from "./semaphore.js";
import { TEAM } from "./team.js";

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const fillOn = (g) => (x, y, w, h, color) => { g.fillStyle = color; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };

function line(f, x0, y0, x1, y1, t, color) {
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0)) || 1;
  for (let i = 0; i <= n; i++) f(x0 + ((x1 - x0) * i) / n - t / 2, y0 + ((y1 - y0) * i) / n - t / 2, t, t, color);
}

// loop animasi yang hanya menggambar saat kanvasnya terlihat
function animate(canvas, draw) {
  const g = canvas.getContext("2d");
  let last = 0;
  const loop = (ms) => {
    requestAnimationFrame(loop);
    if (canvas.offsetParent === null || ms - last < 50) return;
    last = ms;
    g.clearRect(0, 0, canvas.width, canvas.height);
    draw(fillOn(g), still() ? 1 : ms / 1000, g);
  };
  draw(fillOn(g), 1, g);
  requestAnimationFrame(loop);
}

// ---------------------------------------------------------------- peta: enam pos (ikon 56x44)
function stick(f, t, color = "#4a2e1a", dots = null) {
  const a = Math.sin(t * 2) * 1.1, b = Math.cos(t * 1.4) * 1.1;
  const pts = [[22, 18], [34, 18], [22 - Math.cos(a) * 14, 18 - Math.sin(a) * 14], [34 + Math.cos(b) * 14, 18 - Math.sin(b) * 14], [24, 34], [32, 34]];
  f(25, 7, 7, 7, color);
  for (const [i, j] of [[0, 1], [0, 2], [1, 3], [0, 4], [1, 5], [4, 5]]) line(f, ...pts[i], ...pts[j], 2, color);
  if (dots) for (const [x, y] of pts) f(x - 2, y - 2, 4, 4, dots);
}

const STATIONS = [
  ["Kamera", "±30 gambar per detik", (f, t) => {
    f(10, 14, 36, 24, "#3a2414"); f(18, 9, 12, 5, "#3a2414"); f(20, 18, 16, 16, "#a9c0b4"); f(23, 21, 10, 10, "#24150c");
    f(25, 23, 3, 3, "#fffdf9"); f(39, 17, 4, 3, t % 1 < 0.5 ? "#c8102e" : "#7a5232");
  }],
  ["Titik tubuh", "MediaPipe: 33 titik", (f, t) => stick(f, t, "#4a2e1a", "#c8102e")],
  ["Normalisasi", "jarak ke kamera tak berpengaruh", (f, t, g) => {
    const s = 0.65 + 0.3 * (1 + Math.sin(t * 1.6)) / 2;
    g.save(); g.translate(28 * (1 - s), 24 * (1 - s)); g.scale(s, s); stick(f, 1.1); g.restore();
    for (const [x, y, dx, dy] of [[2, 2, 1, 1], [53, 2, -1, 1], [2, 41, 1, -1], [53, 41, -1, -1]]) { f(Math.min(x, x + dx * 7), y, 8, 1, "#4f7a2a"); f(x, Math.min(y, y + dy * 7), 1, 8, "#4f7a2a"); }
  }],
  ["13 fitur", "sudut lengan & posisi pergelangan", (f, t) => {
    const a = 0.2 + (1 + Math.sin(t * 1.8)) * 0.55;
    line(f, 14, 34, 46, 34, 2, "#4a2e1a"); line(f, 14, 34, 14 + Math.cos(a) * 30, 34 - Math.sin(a) * 30, 2, "#c8102e");
    for (let k = 0; k <= a; k += 0.12) f(14 + Math.cos(k) * 14, 34 - Math.sin(k) * 14, 2, 2, "#f2c230");
    f(12, 32, 5, 5, "#24150c");
  }],
  ["Model", "Logistic Regression", (f, t) => {
    const win = Math.floor(t) % 4;
    for (let i = 0; i < 4; i++) {
      const h = i === win ? 28 : 6 + ((i * 7 + Math.floor(t * 4)) % 8);
      f(8 + i * 11, 38 - h, 8, h, i === win ? "#4f7a2a" : "#c9a46c");
    }
    f(5, 38, 47, 2, "#4a2e1a");
  }],
  ["Suara", "Piper, Bahasa Indonesia", (f, t) => {
    f(10, 17, 7, 12, "#4a2e1a"); for (let i = 0; i < 9; i++) f(17 + i, 17 - i, 1, 12 + i * 2, "#4a2e1a");
    for (let i = 0; i < 3; i++) if (i <= (t * 4) % 4) { const x = 31 + i * 7, h = 8 + i * 8; f(x, 23 - h / 2, 2, h, "#c8102e"); }
  }],
];

export function renderMap(list) {
  STATIONS.forEach(([name, note, draw], i) => {
    const li = document.createElement("li");
    li.innerHTML = `<span class="post"><b>${i + 1}</b><canvas width="56" height="44" aria-hidden="true"></canvas></span>
      <span class="post-name">${name}</span><span class="post-note">${note}</span>`;
    list.append(li);
    animate(li.querySelector("canvas"), draw);
  });
}

// ---------------------------------------------------------------- lencana angka hasil
export function renderBadges(list, badges) {
  list.innerHTML = badges.map(({ value, label, detail }) =>
    `<li><span class="badge-patch"><b>${pixelText(value)}</b></span><span class="badge-label">${label}</span><span class="badge-detail">${detail}</span></li>`).join("");
}

// ---------------------------------------------------------------- api unggun malam
const W = 480, H = 200;
const SEATS = [["naufalR", 130, 168], ["naufalG", 180, 150], ["sema", 240, 144], ["kevin", 300, 150], ["gio", 350, 168]];

function nightBase() {
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const f = fillOn(c.getContext("2d"));
  ["#0d1330", "#141d42", "#1d2a54", "#2a3a64"].forEach((col, i) => f(0, i * 30, W, 30, col));
  for (let i = 1; i < 4; i++) for (let x = 0; x < W; x += 2) f(x + (i % 2), i * 30 - 1, 1, 1, ["#141d42", "#1d2a54", "#2a3a64"][i - 1]);
  for (let r = 13; r > 0; r--) for (let x = -r; x <= r; x++) { const h = Math.round(Math.sqrt(r * r - x * x)); f(416 + x, 32 - h, 1, h * 2, r > 11 ? "#cfd6e8" : "#f4f1dc"); }
  f(410, 28, 4, 4, "#d8d4bc"); f(420, 36, 3, 3, "#d8d4bc");
  for (let x = 0; x < W; x++) f(x, 96 + Math.sin(x / 47) * 9 + Math.sin(x / 13) * 2, 1, H, "#16243a");
  for (let x = 6; x < W; x += 13) {                      // siluet pinus
    const h = 20 + ((x * 7) % 19), y = 128;
    for (let i = 0; i < h; i++) { const w = (i % 6) * 0.5 + i * 0.22; f(x - w, y - h + i, w * 2 + 1, 1, "#0b1a20"); }
  }
  f(0, 126, W, H - 126, "#1d3326");
  for (let i = 0; i < 900; i++) f((i * 197) % W, 128 + ((i * 89) % (H - 130)), 1, 2, i % 2 ? "#2a4a33" : "#13251a");
  return c;
}

export function startCampfire(canvas) {
  canvas.width = W; canvas.height = H;
  const base = nightBase();
  const sitters = SEATS.map(([id, x, y], i) => ({ x, y, draw: drawSitter(CHARACTERS[id], i * 700) }));
  animate(canvas, (f, t, g) => {
    g.drawImage(base, 0, 0);
    for (let i = 0; i < 70; i++) {                       // bintang berkelip
      const x = (i * 137) % W, y = (i * 53) % 84;
      if (Math.sin(t * 2 + i) > -0.6) f(x, y, 1, 1, i % 5 ? "#cfd6e8" : "#fff3c4");
    }
    const flick = Math.sin(t * 9) * 3;                   // cahaya api di tanah
    for (const [r, a] of [[96, 0.07], [66, 0.09], [40, 0.12]]) {
      g.fillStyle = `rgba(255, 170, 60, ${a})`;
      g.beginPath(); g.ellipse(240, 172, r + flick, (r + flick) * 0.34, 0, 0, Math.PI * 2); g.fill();
    }
    for (const s of [...sitters].sort((a, b) => a.y - b.y)) {
      g.fillStyle = "rgba(0,0,0,.4)"; g.fillRect(s.x - 13, s.y - 2, 26, 4);
      s.draw(g, s.x, s.y, t);
    }
    f(222, 180, 36, 4, "#3a2414"); f(228, 177, 24, 3, "#5a3a20");
    for (const [w, h, col, k] of [[20, 26, "#c8102e", 0], [13, 19, "#f08a24", 2], [7, 11, "#fbe06a", 4]]) {
      const hh = Math.round(h + Math.sin(t * 11 + k) * 3);
      for (let i = 0; i < hh; i++) {
        const half = Math.round((w / 2) * Math.sin(((i + 1) / (hh + 1)) * 2.4));
        f(240 - half + Math.sin(t * 9 + i * 0.35 + k) * 2 * (1 - i / hh), 177 - hh + i, half * 2, 1, col);
      }
    }
    for (let i = 0; i < 8; i++) { const p = (t * 0.6 + i / 8) % 1; f(240 + Math.sin(i * 7 + t * 3) * 14 * p, 156 - p * 55, 1, 1, "#fbe06a"); }
    for (let i = 0; i < 12; i++) {                       // kunang-kunang
      if (Math.sin(t * 1.7 + i * 2) < 0) continue;
      f(30 + ((i * 41) % 420) + Math.sin(t * 0.5 + i) * 14, 110 + ((i * 29) % 70) + Math.cos(t * 0.8 + i) * 8, 2, 2, "#d8ff7a");
    }
  });
}

// ---------------------------------------------------------------- kartu anggota
export function setupMembers(layer, dialog) {
  const mascot = new Mascot(dialog.querySelector(".card-mascot"), "sema");
  const nameEl = dialog.querySelector(".card-name");
  const roleEl = dialog.querySelector(".card-role");
  const spell = dialog.querySelector(".card-spell");
  let letters = [], index = 0;

  setInterval(() => {                                    // eja nama dengan semaphore
    if (!dialog.open || !letters.length) return;
    const letter = letters[index++ % letters.length];
    mascot.pose(SEMAPHORE[letter] ? letter : null);
    [...spell.children].forEach((s, i) => s.classList.toggle("now", i === (index - 1) % letters.length));
  }, 900);

  function open(id) {
    const member = TEAM.find((m) => m.id === id);
    const name = member?.name ?? CHARACTERS[id].name;
    nameEl.textContent = name;
    roleEl.textContent = member ? "Anggota tim" : "Maskot";
    mascot.setCharacter(id);
    letters = [...name.toUpperCase()].filter((c) => /[A-Z]/.test(c));
    index = 0;
    spell.innerHTML = letters.map((l) => `<span>${l}</span>`).join("");
    dialog.showModal();
  }

  for (const [id, x, y] of SEATS) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "seat";
    b.style.left = `${((x - 20) / W) * 100}%`;
    b.style.top = `${((y - 46) / H) * 100}%`;
    b.style.width = `${(40 / W) * 100}%`;
    b.style.height = `${(50 / H) * 100}%`;
    b.innerHTML = `<span>${CHARACTERS[id].name}</span>`;
    b.addEventListener("click", () => open(id));
    layer.append(b);
  }
}
