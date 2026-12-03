// Film kredit layar penuh (±55 detik): judul, cara kerja, angka hasil, pemeran, penutup.
// Latarnya perkemahan yang pelan berubah dari sore ke malam. Spasi = jeda, panah = adegan, Esc = tutup.
import { CHARACTERS } from "./characters.js";
import { pixelText } from "./digits.js";
import { startLogos } from "./logo.js";
import { Mascot } from "./mascot.js";
import { SEMAPHORE } from "./semaphore.js";
import { TEAM } from "./team.js";

const W = 320, H = 180;
const CAST = ["sema", ...TEAM.map((m) => m.id)];
const mix = (a, b, k) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(",")})`;
const fullName = (id) => TEAM.find((m) => m.id === id)?.name ?? CHARACTERS[id].name;

// ---------------------------------------------------------------- latar sore -> malam
function drawSky(g, night, t, fireworks) {
  const f = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); };
  const bands = [[[244, 128, 92], [10, 14, 38]], [[250, 160, 94], [16, 22, 52]], [[252, 190, 110], [24, 34, 68]], [[253, 214, 140], [34, 48, 86]], [[254, 232, 170], [44, 62, 98]]];
  bands.forEach(([day, dark], i) => f(0, i * 26, W, 26, mix(day, dark, night)));
  for (let i = 0; i < 90; i++) {
    if (night < 0.35 + (i % 5) * 0.08 || Math.sin(t * 2 + i) < -0.7) continue;
    f((i * 137) % W, (i * 53) % 92, 1, 1, i % 4 ? "#cfd6e8" : "#fff3c4");
  }
  const sunY = 70 + night * 90;                       // matahari terbenam, bulan terbit
  for (let x = -11; x <= 11; x++) { const h = Math.round(Math.sqrt(121 - x * x)); f(250 + x, sunY - h, 1, h * 2, "#ffe9a0"); }
  if (night > 0.4) { const y = 90 - night * 62; for (let x = -8; x <= 8; x++) { const h = Math.round(Math.sqrt(64 - x * x)); f(54 + x, y - h, 1, h * 2, "#f4f1dc"); } }
  for (let x = 0; x < W; x++) f(x, 118 + Math.sin(x / 37) * 8 + Math.sin(x / 11) * 2, 1, H, mix([128, 112, 118], [20, 32, 52], night));
  for (let x = 4; x < W; x += 9) {
    const h = 12 + ((x * 7) % 13);
    for (let i = 0; i < h; i++) { const w = Math.round((i % 5) * 0.4 + i * 0.22); f(x - w, 142 - h + i, w * 2 + 1, 1, mix([62, 74, 60], [10, 24, 28], night)); }
  }
  f(0, 140, W, 40, mix([96, 116, 62], [22, 40, 30], night));
  for (let i = 0; i < 260; i++) f((i * 197) % W, 142 + ((i * 89) % 36), 1, 2, mix([128, 148, 78], [34, 58, 42], night));
  if (fireworks) {
    for (let k = 0; k < 4; k++) {
      const p = (t * 0.55 + k * 0.27) % 1, round = Math.floor(t * 0.55 + k * 0.27);
      const cx = 40 + ((round * 83 + k * 71) % 240), cy = 22 + ((round * 31 + k * 17) % 46);
      const color = ["#ff6b7a", "#f2c230", "#9be36a", "#8fd0ff"][k];
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * Math.PI * 2, r = p * (i % 2 ? 30 : 20);
        if (p < 0.85 || i % 3 === 0) f(cx + Math.cos(a) * r, cy + Math.sin(a) * r + p * p * 12, 2, 2, color);
      }
    }
  }
}

// ---------------------------------------------------------------- adegan
const step = (n, title, text) => ({ dur: 6, html: `<p class="film-kicker">Cara kerja · ${n} dari 3</p><h3 class="film-title">${title}</h3><p class="film-text">${text}</p>` });

function buildScenes(numbers) {
  return [
    { dur: 5.5, html: `<canvas class="film-logo js-film-logo" width="128" height="76"></canvas><h3 class="film-brand">SEMAPHORIA</h3><p class="film-text">Penerjemah semaphore pramuka dari kamera</p>` },
    step(1, "Kamera melihat tubuhmu", "MediaPipe Pose menemukan bahu, siku, dan pergelangan tangan."),
    step(2, "Gerakan jadi angka", "13 fitur: arah kedua lengan dan posisi pergelangan, tak peduli jauh atau dekat."),
    step(3, "Angka jadi huruf dan suara", "Logistic Regression menebak isyarat, lalu Piper membacakannya."),
    { dur: 7, count: true, html: `<p class="film-kicker">Angka di balik layar</p><ul class="film-numbers">${numbers.map((n) => `<li><b data-value="${n.value}">${pixelText(n.value)}</b><span>${n.label}</span></li>`).join("")}</ul>` },
    ...CAST.map((id) => ({ dur: 4.5, cast: id })),
    { dur: 5, html: `<p class="film-kicker">Dibuat dengan</p><p class="film-text">MediaPipe · scikit-learn · Piper TTS</p><p class="film-text">Semua berjalan di laptop ini, tidak ada gambar yang dikirim ke mana pun.</p><p class="film-kicker">Proyek Sains Data</p>` },
    { dur: 9, finale: true, html: `<h3 class="film-brand">Salam Pramuka!</h3><ul class="film-crew"></ul>` },
  ];
}

// angka menghitung naik, mempertahankan format ("0,953", "5,8%", "9 KB")
function countUp(el, k) {
  const m = el.dataset.value.match(/^([\d,]+)(.*)$/);
  if (!m) return;
  const decimals = m[1].split(",")[1]?.length ?? 0;
  const text = (Number(m[1].replace(",", ".")) * k).toFixed(decimals).replace(".", ",") + m[2];
  if (el.dataset.shown !== text) { el.dataset.shown = text; el.innerHTML = pixelText(text); }
}

export class Film {
  constructor(dialog) {
    this.dialog = dialog;
    this.stage = dialog.querySelector(".film-stage");
    this.g = dialog.querySelector(".film-sky").getContext("2d");
    this.bar = dialog.querySelector(".film-progress i");
    this.playButton = dialog.querySelector("[data-film=play]");
    this.numbers = [];
    this.built = false;
    const actions = { play: () => this.setPaused(!this.paused), prev: () => this.go(this.index - 1), next: () => this.go(this.index + 1), close: () => dialog.close() };
    dialog.querySelectorAll("[data-film]").forEach((b) => b.addEventListener("click", () => actions[b.dataset.film]()));
    dialog.addEventListener("keydown", (e) => {
      const act = { " ": "play", ArrowLeft: "prev", ArrowRight: "next" }[e.key];
      if (act) { e.preventDefault(); actions[act](); }
    });
    this._loop = this._loop.bind(this);
  }

  setNumbers(numbers) { this.numbers = numbers; this.built = false; }

  build() {
    this.scenes = buildScenes(this.numbers);
    this.stage.innerHTML = "";
    for (const scene of this.scenes) {
      const el = document.createElement("section");
      el.className = "film-scene";
      el.hidden = true;
      if (scene.cast) this.buildCast(el, scene);
      else el.innerHTML = scene.html;
      if (scene.finale) {
        scene.dancers = CAST.map((id) => {
          const li = document.createElement("li");
          const c = this.canvas("mascot", 256, 248);
          li.append(c);
          el.querySelector(".film-crew").append(li);
          return new Mascot(c, id);
        });
      }
      this.stage.append(el);
      scene.el = el;
    }
    startLogos(this.stage.querySelectorAll(".js-film-logo"));
    this.built = true;
  }

  canvas(className, w, h) {
    const c = document.createElement("canvas");
    c.className = className; c.width = w; c.height = h;
    return c;
  }

  buildCast(el, scene) {
    const id = scene.cast, name = fullName(id), isTeam = id !== "sema";
    el.innerHTML = `<p class="film-kicker">${isTeam ? "Tim kami" : "Maskot"}</p><div class="film-art"></div><h3 class="film-title">${name}</h3><div class="film-spell"></div>`;
    const art = el.querySelector(".film-art");
    const c = this.canvas("mascot film-mascot", 256, 248);
    art.append(c);
    scene.mascot = new Mascot(c, id);
    scene.letters = [...name.toUpperCase()].filter((l) => SEMAPHORE[l]);
    scene.spell = el.querySelector(".film-spell");
    scene.spell.innerHTML = scene.letters.map((l) => `<span>${l}</span>`).join("");
  }

  open() {
    if (!this.built) this.build();
    this.dialog.showModal();
    this.setPaused(false);
    this.clock = 0;
    this.go(0);
    this.last = null;
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(this._loop);
  }

  go(i) {
    this.index = Math.max(0, Math.min(this.scenes.length - 1, i));
    this.time = 0;
    this.scenes.forEach((s, n) => { s.el.hidden = n !== this.index; });
  }

  setPaused(p) {
    this.paused = p;
    this.playButton.textContent = p ? "Putar" : "Jeda";
    this.dialog.classList.toggle("is-paused", p);
  }

  _loop(ms) {
    if (!this.dialog.open) return;
    this.frame = requestAnimationFrame(this._loop);
    const dt = this.last === null ? 0 : Math.min(0.5, (ms - this.last) / 1000);
    this.last = ms;
    const scene = this.scenes[this.index];
    if (!this.paused) { this.time += dt; this.clock += dt; }
    const total = this.scenes.reduce((s, x) => s + x.dur, 0);
    const before = this.scenes.slice(0, this.index).reduce((s, x) => s + x.dur, 0);
    const progress = Math.min(1, (before + this.time) / total);
    this.bar.style.width = `${progress * 100}%`;
    drawSky(this.g, Math.min(1, progress * 1.25), this.clock, scene.finale);

    if (scene.count) scene.el.querySelectorAll("[data-value]").forEach((el) => countUp(el, Math.min(1, this.time / 2)));
    if (scene.cast) {
      const i = Math.min(scene.letters.length - 1, Math.floor((this.time / scene.dur) * scene.letters.length));
      scene.mascot.pose(scene.letters[i]);
      [...scene.spell.children].forEach((s, n) => s.classList.toggle("now", n === i));
    }
    if (scene.finale) {
      const wave = ["B", "F", "R", "U", "D", null];
      scene.dancers.forEach((m, n) => m.pose(wave[(Math.floor(this.clock / 0.6) + n) % wave.length], "happy"));
    }
    if (this.time >= scene.dur) {
      if (this.index < this.scenes.length - 1) this.go(this.index + 1);
      else this.time = scene.dur;                     // berhenti di adegan penutup
    }
  }
}
