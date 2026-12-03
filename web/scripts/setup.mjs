// Menyalin semua yang dibutuhkan web demo agar bisa jalan OFFLINE (penting untuk pameran):
//   - MediaPipe Tasks Vision (JS + WASM)        node_modules -> vendor/mediapipe/
//   - font Pixelify Sans & Nunito (woff2)        node_modules -> vendor/fonts/
//   - model pose MediaPipe (.task)               ../models/mediapipe -> assets/
//   - classifier & konfigurasi decoder (.json)   ../models -> assets/
//   - video contoh untuk demo tanpa kamera        web/demo -> assets/demo/{peraga}/{huruf}.mp4
// Jalankan: cd web && npm install && npm run setup
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const WEB = join(dirname(fileURLToPath(import.meta.url)), "..");
const ROOT = join(WEB, "..");
const NM = join(WEB, "node_modules");

const copies = [
  [join(NM, "@mediapipe/tasks-vision/vision_bundle.mjs"), "vendor/mediapipe/vision_bundle.mjs"],
  [join(NM, "@mediapipe/tasks-vision/wasm"), "vendor/mediapipe/wasm"],
  [join(NM, "@fontsource/pixelify-sans/files/pixelify-sans-latin-500-normal.woff2"), "vendor/fonts/pixelify-sans-500.woff2"],
  [join(NM, "@fontsource/pixelify-sans/files/pixelify-sans-latin-700-normal.woff2"), "vendor/fonts/pixelify-sans-700.woff2"],
  [join(NM, "@fontsource/nunito/files/nunito-latin-400-normal.woff2"), "vendor/fonts/nunito-400.woff2"],
  [join(NM, "@fontsource/nunito/files/nunito-latin-700-normal.woff2"), "vendor/fonts/nunito-700.woff2"],
  [join(NM, "@fontsource/nunito/files/nunito-latin-800-normal.woff2"), "vendor/fonts/nunito-800.woff2"],
  [join(ROOT, "models/mediapipe/pose_landmarker_full.task"), "assets/pose_landmarker_full.task"],
  [join(ROOT, "models/mediapipe/pose_landmarker_lite.task"), "assets/pose_landmarker_lite.task"],
  [join(ROOT, "models/classifier_full_logreg_geo_none.json"), "assets/classifier_full_logreg_geo_none.json"],
  [join(ROOT, "models/classifier_lite_logreg_geo_none.json"), "assets/classifier_lite_logreg_geo_none.json"],
  [join(ROOT, "models/decoder_full.json"), "assets/decoder_full.json"],
];

let missing = 0;
for (const [src, rel] of copies) {
  const dst = join(WEB, rel);
  if (!existsSync(src)) {
    console.warn(`! tidak ditemukan: ${src}`);
    missing++;
    continue;
  }
  mkdirSync(dirname(dst), { recursive: true });
  cpSync(src, dst, { recursive: true });
  console.log(`✓ ${rel}`);
}
if (missing) {
  console.warn(`\n${missing} file belum ada. Model pose diunduh lewat README (langkah 4); classifier & decoder dari src/semaphore.`);
  process.exitCode = 1;
}
// Video contoh (kepala sudah ditutup karakter, ikut di-commit; dibuat scripts/make_demo_videos.py)
const demo = join(WEB, "demo");
if (existsSync(demo)) {
  rmSync(join(WEB, "assets/demo"), { recursive: true, force: true });
  cpSync(demo, join(WEB, "assets/demo"), { recursive: true });
  console.log("✓ assets/demo/");
} else {
  console.warn("! web/demo/ belum ada (jalankan scripts/make_demo_videos.py)");
}
