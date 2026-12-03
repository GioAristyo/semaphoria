// Posisi berdiri & pemilihan orang. Fungsi murni (tanpa MediaPipe/DOM kecuali drawGuide) agar bisa diuji.

const EDGE = 0.02;   // toleransi pergelangan sedikit di luar tepi gambar

// Cek apakah tubuh cukup terlihat untuk dibaca. Return null kalau oke, atau pesan petunjuk.
export function framingHint(lm) {
  if (!lm) return "Belum ada orang terlihat. Berdirilah di depan kamera.";
  const vis = (i) => lm[i].visibility ?? 1;
  if (vis(11) < 0.5 || vis(12) < 0.5) return "Bahu belum terlihat. Hadap ke kamera.";
  if (vis(23) < 0.4 || vis(24) < 0.4) return "Mundur sedikit sampai pinggang terlihat.";
  const height = Math.abs((lm[23].y + lm[24].y) / 2 - (lm[11].y + lm[12].y) / 2);
  if (height < 0.12) return "Maju sedikit, badanmu terlalu kecil di kamera.";
  const outside = [15, 16].some((i) => lm[i].x < -EDGE || lm[i].x > 1 + EDGE || lm[i].y < -EDGE || lm[i].y > 1 + EDGE);
  if (outside) {
    const center = (lm[11].x + lm[12].x) / 2;
    return center < 0.3 || center > 0.7 ? "Geser ke tengah, tanganmu keluar layar." : "Mundur sedikit, tanganmu keluar layar.";
  }
  return null;
}

// ---------------------------------------------------------------- kunci ke satu orang
const TORSO = [11, 12, 23, 24];
const MAX_JUMP = 0.15;     // perpindahan pusat badan maksimum antar frame (orang yang sama)
const TAKEOVER = 1.5;      // orang lain yang badannya sekian kali lebih besar (lebih dekat) mengambil alih
const LOST_MS = 1000;      // selama ini orang terkunci boleh hilang sebelum pindah ke orang lain

function measure(lm) {
  const x = TORSO.reduce((s, i) => s + lm[i].x, 0) / 4;
  const y = TORSO.reduce((s, i) => s + lm[i].y, 0) / 4;
  const size = Math.abs((lm[23].y + lm[24].y - lm[11].y - lm[12].y) / 2);
  return { lm, x, y, size };
}

// Pilih satu dari beberapa orang: yang terbesar & paling tengah, lalu tetap diikuti.
export class PersonLock {
  constructor() { this.reset(); }

  reset() { this.last = null; this.seenAt = 0; }

  pick(poses, now) {
    const people = (poses ?? []).map(measure);
    const score = (p) => p.size * (1 - Math.abs(p.x - 0.5));
    const best = people.reduce((a, b) => (!a || score(b) > score(a) ? b : a), null);
    let chosen = best;
    if (this.last) {
      const dist = (p) => Math.hypot(p.x - this.last.x, p.y - this.last.y);
      const same = people.filter((p) => dist(p) < MAX_JUMP).sort((a, b) => dist(a) - dist(b))[0];
      if (same) chosen = best.size > same.size * TAKEOVER ? best : same;
      else if (now - this.seenAt < LOST_MS) return null;
    }
    if (!chosen) { this.reset(); return null; }
    this.last = chosen;
    this.seenAt = now;
    return chosen.lm;
  }
}

// Siluet putus-putus "berdiri di sini", digambar di overlay saat posisi belum pas.
export function drawGuide(ctx, W, H) {
  const u = Math.max(3, W / 220);
  ctx.save();
  ctx.setLineDash([u * 3, u * 2]);
  ctx.lineWidth = u * 1.4;
  ctx.strokeStyle = "rgba(255,253,249,0.9)";
  ctx.beginPath(); ctx.arc(W / 2, H * 0.24, H * 0.08, 0, Math.PI * 2); ctx.stroke();   // kepala
  ctx.strokeRect(W / 2 - H * 0.13, H * 0.34, H * 0.26, H * 0.34);                      // badan sampai pinggang
  ctx.restore();
}
