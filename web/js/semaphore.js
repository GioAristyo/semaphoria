// Tabel semaphore (chart Britannica 2013) — cermin dari src/semaphore/semaphore_table.py.
// Arah di koordinat gambar TIDAK di-mirror: E = kanan layar, N = atas. 0° = E, berlawanan jarum jam.
// "kanan" = lengan kanan orang (landmark 12/14/16), tampil di sisi kiri gambar mentah.

export const DIRECTIONS = { E: 0, NE: 45, N: 90, NW: 135, W: 180, SW: 225, S: 270, SE: 315 };

// label -> [arah lengan kanan, arah lengan kiri]
export const SEMAPHORE = {
  A: ["SW", "S"], B: ["W", "S"], C: ["NW", "S"], D: ["N", "S"],
  E: ["S", "NE"], F: ["S", "E"], G: ["S", "SE"],
  H: ["W", "SW"], I: ["NW", "SW"], J: ["N", "E"], K: ["SW", "N"],
  L: ["SW", "NE"], M: ["SW", "E"], N: ["SW", "SE"],
  O: ["NW", "W"], P: ["W", "N"], Q: ["W", "NE"], R: ["W", "E"],
  S: ["W", "SE"], T: ["NW", "N"], U: ["NW", "NE"],
  V: ["N", "SE"], W: ["E", "NE"], X: ["SE", "NE"], Y: ["NW", "E"],
  Z: ["SE", "E"],
  SPACE: ["S", "S"],
  NUMERALS: ["N", "NE"],
};

export const NUMERAL_MAP = { A: "1", B: "2", C: "3", D: "4", E: "5", F: "6", G: "7", H: "8", I: "9", K: "0" };
export const LETTERS_FOLLOW = "J";

export function angleDiff(a, b) {
  return ((((a - b + 180) % 360) + 360) % 360) - 180;
}

export function armErrors(label, rightDeg, leftDeg) {
  const [r, l] = SEMAPHORE[label];
  return [angleDiff(rightDeg, DIRECTIONS[r]), angleDiff(leftDeg, DIRECTIONS[l])];
}

// Nama arah dari sudut pandang PENGGUNA yang melihat kamera seperti cermin.
// Koordinat gambar W (kiri layar mentah) = sisi kanan tubuh pengguna.
export const DIR_TEXT = {
  N: "lurus ke atas", S: "lurus ke bawah",
  W: "lurus ke samping kanan", E: "lurus ke samping kiri",
  NW: "serong ke kanan atas", NE: "serong ke kiri atas",
  SW: "serong ke kanan bawah", SE: "serong ke kiri bawah",
};

export function describe(label) {
  if (label === "SPACE") return ["Kedua tangan turun ke bawah", "lalu silangkan di depan badan"];
  const [r, l] = SEMAPHORE[label];
  const crossR = ["E", "NE", "SE"].includes(r);
  const crossL = ["W", "NW", "SW"].includes(l);
  return [
    `Tangan kanan ${DIR_TEXT[r]}${crossR ? " (menyilang di depan badan)" : ""}`,
    `Tangan kiri ${DIR_TEXT[l]}${crossL ? " (menyilang di depan badan)" : ""}`,
  ];
}

export function displayName(label) {
  if (label === "SPACE") return "Spasi";
  if (label === "NUMERALS") return "Angka";
  if (label === "NONE") return "–";
  return label;
}
