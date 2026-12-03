// Angka pixel 5x7 buatan sendiri: di font Pixelify, "5" mirip "S" sehingga angka hasil sulit dibaca.
const GLYPHS = {
  0: "01110 10001 10001 10001 10001 10001 01110",
  1: "00100 01100 00100 00100 00100 00100 01110",
  2: "01110 10001 00001 00010 00100 01000 11111",
  3: "11110 00001 00001 01110 00001 00001 11110",
  4: "00010 00110 01010 10010 11111 00010 00010",
  5: "11111 10000 11110 00001 00001 10001 01110",
  6: "00110 01000 10000 11110 10001 10001 01110",
  7: "11111 00001 00010 00100 01000 01000 01000",
  8: "01110 10001 10001 01110 10001 10001 01110",
  9: "01110 10001 10001 01111 00001 00010 01100",
  K: "10001 10010 10100 11000 10100 10010 10001",
  B: "11110 10001 10001 11110 10001 10001 11110",
  "%": "11001 11010 00010 00100 01000 01011 10011",
  ",": "00 00 00 00 00 01 10",
  " ": "00 00 00 00 00 00 00",
};

// teks -> SVG; tingginya 1em, warnanya mengikuti warna teks
export function pixelText(text) {
  let x = 0, path = "";
  for (const ch of String(text)) {
    const rows = GLYPHS[ch]?.split(" ");
    if (!rows) continue;
    rows.forEach((row, y) => [...row].forEach((bit, i) => { if (bit === "1") path += `M${x + i} ${y}h1v1h-1z`; }));
    x += rows[0].length + 1;
  }
  const w = Math.max(1, x - 1);
  return `<svg class="px-num" viewBox="0 0 ${w} 7" style="width:${(w / 7).toFixed(3)}em" role="img" aria-label="${text}" shape-rendering="crispEdges"><path fill="currentColor" d="${path}"/></svg>`;
}
