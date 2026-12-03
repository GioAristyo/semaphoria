// Mode fun "Susun Kalimat": peragakan huruf satu per satu untuk menyusun kalimat target.
// Tiap kata selesai -> kata dibacakan; seluruh kalimat selesai -> kalimat penuh dibacakan.
// Batas antar kata otomatis (tidak perlu isyarat spasi).

export const PHRASES = [
  "SAINS DATA",
  "SALAM PRAMUKA",
  "TUNAS KELAPA",
  "SIAP GRAK",
  "DATA SAINS",
  "PRAMUKA JAYA",
  "AYO BELAJAR",
  "JAMBORE",
  "SEMAPHORE",
  "MODEL PINTAR",
];

export function cleanPhrase(text) {
  return text.toUpperCase().replace(/[^A-Z ]/g, "").replace(/\s+/g, " ").trim();
}

export class Challenge {
  constructor(phrases = PHRASES) {
    this.phrases = phrases;
    this.index = 0;
    this.completed = 0;
    this.load(phrases[0]);
  }

  load(phrase) {
    this.phrase = cleanPhrase(phrase);
    this.words = this.phrase.split(" ");
    this.w = 0;
    this.c = 0;
    this.done = false;
    this.startedAt = performance.now();
  }

  get expected() {
    return this.done ? null : this.words[this.w][this.c];
  }

  // Masukkan token hasil decoder. Return {type, wordDone?, phraseDone?}
  input(token) {
    if (this.done || token === "SPACE" || token === "NUMERALS" || token === "NONE") return { type: "ignored" };
    if (token !== this.expected) return { type: "wrong", got: token, want: this.expected };
    return this._advance();
  }

  skip() {
    return this.done ? { type: "ignored" } : this._advance();
  }

  _advance() {
    const res = { type: "correct" };
    this.c++;
    if (this.c === this.words[this.w].length) {
      res.wordDone = this.words[this.w];
      this.w++;
      this.c = 0;
      if (this.w === this.words.length) {
        this.done = true;
        this.completed++;
        res.phraseDone = this.phrase;
        res.seconds = (performance.now() - this.startedAt) / 1000;
      }
    }
    return res;
  }

  next() {
    this.index = (this.index + 1) % this.phrases.length;
    this.load(this.phrases[this.index]);
  }

  shuffle() {
    let i = this.index;
    while (this.phrases.length > 1 && i === this.index) i = Math.floor(Math.random() * this.phrases.length);
    this.index = i;
    this.load(this.phrases[i]);
  }
}
