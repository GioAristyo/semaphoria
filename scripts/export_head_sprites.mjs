// Kepala karakter (dari web/js/characters.js) -> piksel JSON, dipakai make_demo_videos.py.
import { CHARACTERS, BUILD, drawHair, drawFace, rect } from "../web/js/characters.js";

const W = 44, H = 44, out = {};
for (const id of ["naufalR", "naufalG", "kevin", "gio"]) {
  const c = CHARACTERS[id], hw = BUILD[c.build].head;
  const px = Array.from({ length: H }, () => Array(W).fill(null));
  const g = {
    fillStyle: "",
    fillRect(x, y, w, h) {
      for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (px[j]?.[i] !== undefined) px[j][i] = this.fillStyle;
    },
  };
  const cx = W / 2, top = 4, hx = cx - Math.floor(hw / 2);
  rect(g, hx - 2, top + 18, 2, 6, c.skin); rect(g, hx + hw, top + 18, 2, 6, c.shade);
  rect(g, hx + 2, top + 8, hw - 4, 24, c.skin); rect(g, hx, top + 10, hw, 19, c.skin);
  rect(g, hx + 2, top + 29, hw - 4, 2, c.shade); rect(g, hx + hw - 2, top + 12, 2, 16, c.shade);
  drawHair(g, c, hx, top + 8, hw);
  drawFace(g, c, cx, top + 8, {});
  // anchor = pusat wajah, width = lebar wajah (piksel sprite)
  out[id] = { pixels: px, anchor: [cx, top + 20], width: hw };
}
process.stdout.write(JSON.stringify(out));
