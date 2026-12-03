// Fitur F-geo (13) — port 1:1 dari src/semaphore/features.py (normalize_body + geo_features).
// Input: landmarks = array 33 titik {x, y} (koordinat ternormalisasi MediaPipe 0..1), width, height frame.

export const L_SHOULDER = 11, R_SHOULDER = 12, L_ELBOW = 13, R_ELBOW = 14;
export const L_WRIST = 15, R_WRIST = 16, L_HIP = 23, R_HIP = 24;

export const GEO_NAMES = [
  "r_sw_sin", "r_sw_cos", "l_sw_sin", "l_sw_cos",
  "r_ew_sin", "r_ew_cos", "l_ew_sin", "l_ew_cos",
  "wrist_dist", "r_wrist_x", "r_wrist_y", "l_wrist_x", "l_wrist_y",
];

const px = (p, W, H) => [p.x * W, -p.y * H]; // piksel, y ke atas

export function normalizeBody(landmarks, W, H) {
  const P = landmarks.map((p) => px(p, W, H));
  const sh = [(P[L_SHOULDER][0] + P[R_SHOULDER][0]) / 2, (P[L_SHOULDER][1] + P[R_SHOULDER][1]) / 2];
  const hip = [(P[L_HIP][0] + P[R_HIP][0]) / 2, (P[L_HIP][1] + P[R_HIP][1]) / 2];
  const scale = Math.hypot(sh[0] - hip[0], sh[1] - hip[1]);
  return P.map(([x, y]) => [(x - sh[0]) / scale, (y - sh[1]) / scale]);
}

const angle = (n, a, b) => Math.atan2(n[b][1] - n[a][1], n[b][0] - n[a][0]);

export function geoFeatures(norm) {
  const out = [];
  for (const [a, b] of [[R_SHOULDER, R_WRIST], [L_SHOULDER, L_WRIST], [R_ELBOW, R_WRIST], [L_ELBOW, L_WRIST]]) {
    const t = angle(norm, a, b);
    out.push(Math.sin(t), Math.cos(t));
  }
  const rw = norm[R_WRIST], lw = norm[L_WRIST];
  out.push(Math.hypot(lw[0] - rw[0], lw[1] - rw[1]), rw[0], rw[1], lw[0], lw[1]);
  return out;
}

// Sudut bahu->pergelangan (derajat, 0..360) kedua lengan, untuk mode belajar & overlay.
export function armAnglesDeg(norm) {
  const d = (a, b) => ((angle(norm, a, b) * 180) / Math.PI + 360) % 360;
  return { right: d(R_SHOULDER, R_WRIST), left: d(L_SHOULDER, L_WRIST) };
}
