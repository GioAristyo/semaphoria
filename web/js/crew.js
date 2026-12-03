// Anak-anak perkemahan di layar awal: sprite kecil yang digambar LANGSUNG di kanvas latar (skala sama
// dengan tenda & rumput), dengan kegiatan acak: latihan semaphore, tidur, duduk, jalan, hormat, lompat.
import { CHARACTERS, UNIFORM as U, outline, rect } from "./characters.js";
import { mascotAngles } from "./mascot.js";

const SW = 48, SH = 56, FOOT = 52;          // kanvas sprite; (SW/2, FOOT) = titik pijak
const LETTERS = ["A", "B", "D", "F", "H", "J", "K", "N", "R", "U"];
const ACTIVITIES = ["latihan", "latihan", "latihan", "tidur", "duduk", "jalan", "jalan", "hormat", "lompat"];
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

function line(g, x0, y0, x1, y1, t, color) {
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2) || 1;
  for (let i = 0; i <= n; i++) rect(g, x0 + ((x1 - x0) * i) / n - t / 2, y0 + ((y1 - y0) * i) / n - t / 2, t, t, color);
}

// kepala 12x11 dengan rambut khas tiap orang; (x, y) = pojok kiri atas wajah
function head(g, c, x, y, { closed = false } = {}) {
  rect(g, x + 1, y, 10, 11, c.skin); rect(g, x, y + 1, 12, 8, c.skin);
  rect(g, x + 2, y + 10, 8, 1, c.shade);
  const H = c.hair;
  if (c.hairStyle === "beret") {
    rect(g, x, y, 12, 2, H); rect(g, x - 1, y - 3, 13, 4, U.pants); rect(g, x + 1, y - 4, 8, 1, U.pants); rect(g, x + 8, y - 2, 2, 2, U.badge);
  } else {
    rect(g, x, y - 1, 12, 3, H); rect(g, x + 1, y - 2, 10, 1, H); rect(g, x, y + 2, 1, 3, H); rect(g, x + 11, y + 2, 1, 3, H);
    if (c.hairStyle === "curly") for (let i = -1; i < 12; i += 2) { rect(g, x + i, y - 3, 1, 2, H); rect(g, x + i, y + 2, 1, 1, H); }
    if (c.hairStyle === "messy") { rect(g, x + 2, y - 4, 1, 2, H); rect(g, x + 7, y - 4, 2, 2, H); rect(g, x + 3, y + 2, 2, 1, H); }
    if (c.hairStyle === "bangs") { rect(g, x - 1, y, 2, 8, H); rect(g, x + 11, y, 2, 8, H); rect(g, x + 1, y + 2, 8, 1, H); }
    if (c.hairStyle === "side") rect(g, x, y + 2, 4, 1, H);
  }
  if (closed) { rect(g, x + 2, y + 5, 3, 1, U.eye); rect(g, x + 7, y + 5, 3, 1, U.eye); }
  else { rect(g, x + 3, y + 4, 1, 2, U.eye); rect(g, x + 8, y + 4, 1, 2, U.eye); }
  if (c.glasses) { for (const gx of [x + 1, x + 6]) { rect(g, gx, y + 3, 5, 1, U.frame); rect(g, gx, y + 6, 5, 1, U.frame); rect(g, gx, y + 4, 1, 2, U.frame); rect(g, gx + 4, y + 4, 1, 2, U.frame); } }
  if (c.beard) { rect(g, x + 3, y + 8, 6, 1, c.hair); rect(g, x + 4, y + 10, 4, 2, c.hair); }
  rect(g, x + 5, y + 8, 2, 1, "#8c3b30");
}

function torso(g, x, y, w, h) {
  rect(g, x - w / 2, y, w, h, U.shirt);
  rect(g, x - w / 2, y, 2, h, U.shirtDark); rect(g, x + w / 2 - 2, y, 2, h, U.shirtDark);
  for (let i = 0; i < 4; i++) rect(g, x - 4 + i, y + i, 8 - 2 * i, 1, i < 1 ? U.white : U.red);
  rect(g, x - 5, y + 5, 3, 3, U.pocket); rect(g, x + 2, y + 5, 3, 3, U.pocket);
  rect(g, x - w / 2, y + h - 2, w, 2, U.belt); rect(g, x - 1, y + h - 2, 2, 2, U.badge);
}

function flag(g, x, y, ang) {
  const dx = Math.cos(ang), dy = -Math.sin(ang), sx = x + dx * 5, sy = y + dy * 5;
  line(g, x, y, sx, sy, 1, "#8c5d37");
  const ox = Math.round(sx - 3), oy = Math.round(sy - 3);
  for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) rect(g, ox + i, oy + j, 1, 1, i + j < 7 ? U.red : U.yellow);
}

// pose berdiri / duduk, digambar ke sprite kecil
function drawBody(g, c, a, t) {
  g.clearRect(0, 0, SW, SH);
  const cx = SW / 2, big = c.build === "big", w = big ? 16 : c.build === "slim" ? 12 : 14;
  const sit = a.act === "duduk", walk = a.act === "jalan";
  const step = walk ? Math.sin(t * 10) : 0;
  const hop = a.act === "lompat" ? Math.abs(Math.sin(t * 6)) * 6 : walk ? Math.abs(step) : 0;
  const top = FOOT - (sit ? 29 : c.build === "tall" ? 40 : 38) - hop;
  const waist = top + 26;
  if (sit) {                                       // kaki bersila
    rect(g, cx - 11, waist, 22, 4, U.pants); rect(g, cx - 12, waist + 2, 5, 3, U.shoe); rect(g, cx + 7, waist + 2, 5, 3, U.shoe);
  } else {
    for (const side of [-1, 1]) {
      const lift = walk ? Math.max(0, step * side) * 3 : 0;
      const lx = side < 0 ? cx - 6 : cx + 1, legH = FOOT - hop - waist - 2 - lift;
      rect(g, lx, waist, 5, legH, U.pants); rect(g, lx - (side < 0 ? 1 : 0), waist + legH, 6, 2, U.shoe);
    }
  }
  torso(g, cx, top + 12, w, 14);
  head(g, c, cx - 6, top + 1, { closed: (t * 1000 + a.seed) % 3200 < 140 });
  const sy = top + 14;
  for (const side of [-1, 1]) {                    // -1 sisi kiri layar, 1 sisi kanan
    const sx = cx + side * (w / 2 - 1);
    let hx = sx + side * 3, hy = sy + 10;          // lengan turun
    if (walk) { hx = sx + side * 2 + step * 3; }
    if (sit) { hx = cx + side * 4 + Math.sin(t * 3) * side; hy = sy + 8; }
    if (a.act === "lompat") { hx = sx + side * 7; hy = sy - 9; }
    if (a.act === "hormat" && side > 0) { line(g, sx, sy, sx + 7, sy + 1, 3, U.shirt); hx = cx + 6; hy = top + 4; line(g, sx + 7, sy + 1, hx, hy, 3, U.shirtDark); rect(g, hx - 2, hy - 1, 3, 3, c.skin); continue; }
    if (a.act === "latihan") {
      const ang = (a.arm[side < 0 ? "left" : "right"] * Math.PI) / 180;
      hx = sx + Math.cos(ang) * 11; hy = sy - Math.sin(ang) * 11;
      line(g, sx, sy, hx, hy, 3, U.shirt);
      flag(g, hx, hy, ang);
    } else line(g, sx, sy, hx, hy, 3, U.shirt);
    rect(g, hx - 1, hy - 1, 3, 3, c.skin);
  }
  outline(g, SW, SH);
}

// tidur telentang di atas tikar
function drawSleeper(g, c, t) {
  g.clearRect(0, 0, SW, SH);
  const y = FOOT - 12, breathe = Math.sin(t * 2) > 0.3 ? 1 : 0;
  rect(g, 2, FOOT - 3, 44, 4, "#92352a"); rect(g, 2, FOOT - 3, 44, 1, "#c8503c");
  head(g, c, 4, y - 1, { closed: true });
  rect(g, 16, y + 1 - breathe, 15, 8 + breathe, U.shirt); rect(g, 16, y + 1 - breathe, 3, 8, U.red);
  rect(g, 20, y + 5, 9, 2, c.skin); rect(g, 31, y + 3, 10, 6, U.pants); rect(g, 41, y + 2, 3, 7, U.shoe);
  outline(g, SW, SH);
}

function zzz(fill, x, y, t) {
  for (let i = 0; i < 3; i++) {
    const p = (t * 0.45 + i / 3) % 1, s = 3 + Math.round(p * 3), px = x + p * 12, py = y - p * 20;
    fill(px, py, s, 1, "#fffdf9"); fill(px, py + s - 1, s, 1, "#fffdf9");
    for (let k = 0; k < s; k++) fill(px + s - 1 - k, py + k, 1, 1, "#fffdf9");
  }
}

// satu anak yang duduk bersila (dipakai api unggun di halaman Tentang)
export function drawSitter(character, seed) {
  const sprite = document.createElement("canvas");
  sprite.width = SW; sprite.height = SH;
  const sg = sprite.getContext("2d", { willReadFrequently: true });
  return (g, x, y, t) => {
    drawBody(sg, character, { act: "duduk", seed, arm: { right: 270, left: 270 } }, t);
    g.drawImage(sprite, Math.round(x - SW / 2), y - FOOT);
  };
}

export function createCrew() {
  // posisi awal di rumput (koordinat kanvas latar 640x360), di dalam area yang selalu terlihat
  const spots = [
    ["naufalR", 150, 336, "latihan"], ["naufalG", 232, 308, "duduk"], ["sema", 345, 330, "latihan"],
    ["kevin", 430, 346, "tidur"], ["gio", 505, 322, "jalan"],
  ];
  const people = spots.map(([id, x, y, act], i) => {
    const sprite = document.createElement("canvas");
    sprite.width = SW; sprite.height = SH;
    return {
      c: CHARACTERS[id], x, y, home: x, act, seed: i * 700, until: rand(5, 11), next: 0,
      goal: x + rand(-45, 45), arm: { right: 270, left: 270 }, target: mascotAngles(null),
      sprite, g: sprite.getContext("2d", { willReadFrequently: true }),
    };
  });
  let last = null;

  function update(a, t, dt) {
    if (t > a.until) {
      let act = pick(ACTIVITIES.filter((x) => x !== a.act || x === "latihan"));
      if (act === "tidur" && people.some((p) => p !== a && p.act === "tidur")) act = "latihan";
      a.act = act;
      a.until = t + (act === "tidur" ? rand(9, 16) : act === "lompat" || act === "hormat" ? rand(2, 3.5) : rand(5, 10));
      a.goal = a.home + rand(-45, 45);
    }
    if (a.act === "jalan") {
      const d = a.goal - a.x;
      if (Math.abs(d) < 1) a.goal = a.home + rand(-45, 45);
      else a.x += Math.sign(d) * Math.min(Math.abs(d), 14 * dt);
    }
    if (a.act === "latihan") {
      if (t > a.next) { a.target = mascotAngles(pick(LETTERS)); a.next = t + rand(0.9, 1.6); }
      for (const k of ["right", "left"]) {
        const d = ((((a.target[k] - a.arm[k] + 180) % 360) + 360) % 360) - 180;
        a.arm[k] = (a.arm[k] + d * Math.min(1, dt * 10) + 360) % 360;
      }
    }
  }

  return function draw(g, fill, t) {
    const dt = last === null ? 0.3 : Math.min(0.1, t - last);
    if (last === null) people.forEach((a) => { a.until += t; });
    last = t;
    for (const a of [...people].sort((p, q) => p.y - q.y)) {   // yang lebih depan digambar belakangan
      update(a, t, dt);
      const half = a.act === "tidur" ? 23 : 12;
      g.fillStyle = "rgba(25, 40, 12, 0.35)";                  // bayangan di rumput
      g.fillRect(Math.round(a.x - half), a.y - 2, half * 2, 3);
      g.fillRect(Math.round(a.x - half + 3), a.y + 1, half * 2 - 6, 1);
      if (a.act === "tidur") drawSleeper(a.g, a.c, t); else drawBody(a.g, a.c, a, t);
      g.drawImage(a.sprite, Math.round(a.x - SW / 2), a.y - FOOT);
      for (let i = -half; i <= half; i += 3) {                 // helai rumput menutupi kaki
        const h = 1 + (Math.abs(i * 7 + a.seed) % 3);
        fill(a.x + i, a.y + 1 - h, 1, h + 1, i % 2 ? "#6f8f3e" : "#8dac52");
      }
      if (a.act === "tidur") zzz(fill, a.x - 12, a.y - 18, t);
    }
  };
}
