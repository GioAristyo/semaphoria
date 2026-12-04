// Penyesuaian HP: lembar pengaturan, memindah huruf hasil ke atas kamera, memindah laci ke bawah kamera,
// bentuk bingkai kamera mengikuti video, dan menjaga layar tetap menyala.
// COMPACT harus sama dengan media query di css/mobile.css.
const COMPACT = "(max-width: 700px), (max-height: 520px) and (max-width: 1000px)";

export function setupMobile() {
  const $ = (id) => document.getElementById(id);
  const camera = $("camera"), video = $("video"), layout = $("layout"), controls = $("controls");
  const boardLetter = document.querySelector("#panel-translate .board-letter");
  const board = boardLetter.parentElement;
  const drawers = [...document.querySelectorAll(".drawer")].map((el) => ({ el, home: el.parentElement }));
  const mq = matchMedia(COMPACT);

  const shade = $("sheet-shade"), gear = $("btn-settings");
  const sheet = (open) => {
    controls.classList.toggle("open", open);
    shade.classList.toggle("open", open);
    gear.setAttribute("aria-expanded", String(open));
  };
  gear.addEventListener("click", () => sheet(!controls.classList.contains("open")));
  $("sheet-close").addEventListener("click", () => sheet(false));
  shade.addEventListener("click", () => sheet(false));
  addEventListener("keydown", (e) => { if (e.key === "Escape") sheet(false); });

  const arrange = () => {
    sheet(false);
    (mq.matches ? camera : board).append(boardLetter);
    for (const { el, home } of drawers) {
      el.classList.remove("open");
      (mq.matches ? layout : home).append(el);
    }
  };
  mq.addEventListener("change", arrange);
  arrange();

  // Bingkai mengikuti bentuk video kamera (tegak di HP); video contoh yang lebar dipangkas sisinya jadi 4:3.
  const fit = () => {
    const demo = Boolean(video.dataset.src?.includes("assets/demo/"));
    camera.classList.toggle("demo", demo);
    if (!video.videoWidth) return;
    const ratio = demo ? 4 / 3 : Math.min(16 / 9, Math.max(3 / 4, video.videoWidth / video.videoHeight));
    camera.style.setProperty("--ar", String(ratio));
  };
  video.addEventListener("loadedmetadata", fit);
  video.addEventListener("resize", fit);

  // Layar tidak mati sendiri selama video/kamera berjalan (diabaikan bila browser tidak mendukung)
  let lock = null;
  const keepAwake = async () => {
    if (lock || document.hidden || video.paused) return;
    try {
      lock = await navigator.wakeLock?.request("screen") ?? null;
      lock?.addEventListener("release", () => { lock = null; });
    } catch { /* ditolak, mis. mode hemat daya */ }
  };
  video.addEventListener("playing", keepAwake);
  document.addEventListener("visibilitychange", keepAwake);
}
