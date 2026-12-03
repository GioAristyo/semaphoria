// Overlay pose di atas video. Kanvas ikut di-mirror lewat CSS bersama video,
// jadi di sini cukup menggambar di koordinat gambar mentah.
import { DIRECTIONS, SEMAPHORE, angleDiff } from "./semaphore.js";

const BONES = [[11, 12], [11, 23], [12, 24], [23, 24], [11, 13], [13, 15], [12, 14], [14, 16]];
const ARM_R = [12, 14, 16], ARM_L = [11, 13, 15];

export function drawOverlay(ctx, lm, W, H, { show = true, target = null, angles = null } = {}) {
  ctx.clearRect(0, 0, W, H);
  if (!lm) return;
  const P = (i) => [lm[i].x * W, lm[i].y * H];
  const u = Math.max(3, W / 220);

  // Panduan target (mode belajar): garis putus dari bahu ke arah yang diminta
  if (target && SEMAPHORE[target] && angles) {
    const [tr, tl] = SEMAPHORE[target];
    for (const [sh, dir, cur] of [[12, tr, angles.right], [11, tl, angles.left]]) {
      const [x, y] = P(sh);
      const len = Math.hypot(P(sh === 12 ? 16 : 15)[0] - x, P(sh === 12 ? 16 : 15)[1] - y) || W * 0.15;
      const a = (DIRECTIONS[dir] * Math.PI) / 180;
      const ok = Math.abs(angleDiff(cur, DIRECTIONS[dir])) < 22.5;
      ctx.save();
      ctx.setLineDash([u * 3, u * 2]);
      ctx.lineWidth = u * 2.2;
      ctx.strokeStyle = ok ? "#4f7a2a" : "rgba(255,253,249,0.95)";
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * len, y - Math.sin(a) * len); ctx.stroke();
      ctx.restore();
    }
  }
  if (!show) return;

  ctx.lineCap = "square";
  for (const [a, b] of BONES) {
    const arm = ARM_R.includes(a) && ARM_R.includes(b) ? "#c8102e" : ARM_L.includes(a) && ARM_L.includes(b) ? "#f2c230" : "#4a2e1a";
    ctx.strokeStyle = "#fffdf9"; ctx.lineWidth = u * 2.6;
    ctx.beginPath(); ctx.moveTo(...P(a)); ctx.lineTo(...P(b)); ctx.stroke();
    ctx.strokeStyle = arm; ctx.lineWidth = u * 1.4;
    ctx.beginPath(); ctx.moveTo(...P(a)); ctx.lineTo(...P(b)); ctx.stroke();
  }
  for (const i of [11, 12, 13, 14, 15, 16, 23, 24]) {
    const [x, y] = P(i);
    ctx.fillStyle = "#4a2e1a"; ctx.fillRect(x - u * 1.6, y - u * 1.6, u * 3.2, u * 3.2);
    ctx.fillStyle = "#fffdf9"; ctx.fillRect(x - u * 0.8, y - u * 0.8, u * 1.6, u * 1.6);
  }
}
