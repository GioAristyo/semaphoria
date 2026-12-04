// Aplikasi utama: kamera/video -> MediaPipe Pose -> fitur -> classifier -> decoder -> UI & suara.
import { createPose } from "./pose.js";
import { framingHint, PersonLock, drawGuide } from "./framing.js";
import { normalizeBody, geoFeatures, armAnglesDeg } from "./features.js";
import { Classifier } from "./classifier.js";
import { Decoder, NONE } from "./decoder.js";
import { drawOverlay } from "./overlay.js";
import { Mascot } from "./mascot.js";
import { Speaker, spellToken } from "./speech.js";
import { Lesson, LESSON_ORDER, feedback } from "./learn.js";
import { Challenge, cleanPhrase } from "./fun.js";
import { displayName, describe, NUMERAL_MAP } from "./semaphore.js";
import { TEAM } from "./team.js";
import { CHARACTERS } from "./characters.js";
import { renderMap, renderBadges, startCampfire, setupMembers } from "./about.js";
import { Film } from "./film.js";
import { applyScenery, animateCamp } from "./scene.js";
import { celebrate } from "./effects.js";
import { startLogos } from "./logo.js";
import { woodSelect } from "./dropdown.js";
import { setupMobile } from "./mobile.js";

const $ = (id) => document.getElementById(id);
const els = {
  status: $("status"), video: $("video"), overlay: $("overlay"), hint: $("hint"), start: $("start"),
  btnCamera: $("btn-camera"), fileVideo: $("file-video"), layout: $("layout"), camera: $("camera"),
  letter: $("letter"), letterSub: $("letter-sub"), hold: $("hold"), numericBadge: $("numeric-badge"),
  sentence: $("sentence"), sentenceText: $("sentence-text"), history: $("history"),
  panelTranslate: $("panel-translate"), panelLearn: $("panel-learn"), pageAbout: $("page-about"),
  learnTarget: $("learn-target"), stars: $("stars"), learnSteps: $("learn-steps"), learnFeedback: $("learn-feedback"),
  holdLearn: $("hold-learn"), praise: $("praise"), picker: $("picker"), fps: $("fps"),
  panelFun: $("panel-fun"), funNext: $("fun-next"), funScore: $("fun-score"), funTiles: $("fun-tiles"),
  funMsg: $("fun-msg"), holdFun: $("hold-fun"), funInput: $("fun-input"),
  optOverlay: $("opt-overlay"), optSound: $("opt-sound"), optSpeed: $("opt-speed"), optModel: $("opt-model"),
  optChar: $("opt-char"), optLock: $("opt-lock"), sourceSwitch: $("source-switch"),
};

const state = {
  page: "translate", out: "letter", overlay: true,
  pose: null, classifier: null, decoder: null, decoderCfg: null,
  running: false, lastVideoTime: -1, frameTimes: [], lastFrameAt: 0, inferEma: 0,
  history: [], mascotUntil: 0, learnSolvedAt: 0, funDoneAt: 0,
  source: "demo", stream: null, frameReq: null, facing: "user",
};
const speaker = new Speaker();
const lesson = new Lesson();
const personLock = new PersonLock();
// Peraga pilihan pengguna (disimpan di browser ini; aman bila penyimpanan diblokir)
const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* abaikan */ } },
};
const savedChar = CHARACTERS[store.get("peraga")] ? store.get("peraga") : "sema";
const mascotT = new Mascot($("mascot-translate"), savedChar);
const mascotL = new Mascot($("mascot-learn"), savedChar);
const mascotF = new Mascot($("mascot-fun"), savedChar);
const film = new Film($("film"));
const challenge = new Challenge();

// ---------------------------------------------------------------- inisialisasi
function makeHold(el) {
  el.innerHTML = "<span></span>".repeat(10);
  return [...el.children];
}
const holdCells = makeHold(els.hold);
const holdLearnCells = makeHold(els.holdLearn);
const holdFunCells = makeHold(els.holdFun);
const setHold = (cells, p) => cells.forEach((c, i) => c.classList.toggle("on", i < Math.round(p * 10)));
// Tulis ke DOM hanya bila isinya berubah: dipanggil tiap frame, jadi penulisan ulang yang sama
// akan memaksa browser menghitung ulang tata letak dan merebut waktu dari deteksi pose.
const setText = (el, t) => { if (el.textContent !== t) el.textContent = t; };
const setHTML = (el, h) => { if (el._html !== h) { el._html = h; el.innerHTML = h; } };
const setHidden = (el, v) => { if (el.hidden !== v) el.hidden = v; };

const params = new URLSearchParams(location.search);
const hasWebGL = (() => { const c = document.createElement("canvas"); return Boolean(c.getContext("webgl2") || c.getContext("webgl")); })();

// "Kunci 1 orang": MediaPipe diminta melihat beberapa orang lalu satu dipilih. Lebih berat, jadi mati bawaan.
const LOCK_POSES = 3;

async function loadModels(variant) {
  setStatus([{ dot: "wait", text: `Memuat model pose ${variant}…` }]);
  els.btnCamera.disabled = true;
  state.pose?.landmarker?.close?.();
  state.pose = null;   // loop frame menunggu sampai model baru siap
  const replayUrl = params.get("replay");
  if (!replayUrl && !hasWebGL) {
    throw new Error("browser ini tidak mendukung WebGL. Buka di Chrome atau Edge terbaru dan pastikan akselerasi hardware aktif");
  }
  const [pose, classifier, decoderCfg] = await Promise.all([
    replayUrl ? loadReplay(replayUrl) : createPose(variant, "GPU", els.optLock.checked ? LOCK_POSES : 1),
    Classifier.load(`assets/classifier_${variant}_logreg_geo_none.json`),
    state.decoderCfg ?? fetch("assets/decoder_full.json").then((r) => r.json()),
  ]);
  Object.assign(state, { pose, classifier, decoderCfg });
  newDecoder();
  els.btnCamera.disabled = false;
  renderStatus();
  renderCredits();
}

function setStatus(chips) {
  els.status.innerHTML = chips.map(({ dot, label, text }) =>
    `<span class="chip">${dot ? `<i class="dot ${dot}"></i>` : ""}${label ? `${label} ` : ""}<b>${text}</b></span>`).join("");
}

function renderStatus() {
  const pose = state.pose;
  if (!pose) return;
  const voice = { piper: "Piper", browser: "browser", none: "tidak ada" }[speaker.engine];
  setStatus([
    { dot: "ok", text: pose.replay ? "Replay (uji)" : "Siap" },
    ...(pose.replay ? [] : [{ label: "Pose", text: pose.variant }, { text: pose.delegate }]),
    { dot: speaker.engine === "none" ? "err" : null, label: "Suara", text: voice },
  ]);
}

// Mode replay (khusus uji): landmark diambil dari file JSON hasil Python, disinkronkan dengan waktu video.
// replay=auto: landmark dicari per video contoh (dev/demo/{peraga}/{huruf}.json) -> uji Belajar/Susun Kalimat.
async function loadReplay(url) {
  window.semaphoreDebug = state;   // akses state dari console saat uji
  const data = url === "auto" ? { auto: new Map() } : await fetch(url).then((r) => r.json());
  return { replay: data, variant: "replay", delegate: "replay" };
}

function replayLandmarks(v) {
  let r = state.pose.replay;
  if (r.auto) {
    const key = (v.dataset.src ?? "").match(/demo\/(\w+\/\w+)\.mp4$/)?.[1];   // "{peraga}/{huruf}"
    if (!key) return null;
    const cache = r.auto;
    if (!cache.has(key)) {
      cache.set(key, null);
      fetch(`dev/demo/${key}.json`).then((x) => x.json()).then((d) => cache.set(key, d)).catch(() => {});
    }
    r = cache.get(key);
    if (!r) return null;
  }
  const f = r.frames[Math.min(r.frames.length - 1, Math.floor(v.currentTime * r.fps))];
  return f ? f.map(([x, y, visibility]) => ({ x, y, visibility })) : null;
}

function newDecoder() {
  const numeric = state.decoder?.numeric ?? false;
  state.decoder = new Decoder(state.classifier.classes, {
    alpha: state.decoderCfg.alpha, threshold: state.decoderCfg.threshold, holdMs: Number(els.optSpeed.value),
  });
  state.decoder.numeric = numeric;
}

// ---------------------------------------------------------------- sumber video
async function startCamera() {
  try {
    state.stream ??= await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: state.facing }, audio: false,
    });
    els.video.srcObject = state.stream;
    els.video.dataset.src = "camera";
    els.video.loop = false;
    await els.video.play();
    begin();
    return true;
  } catch (err) {
    setStatus([{ dot: "err", text: "Kamera tidak bisa dibuka — izinkan akses kamera, atau putar video rekaman" }]);
    console.error(err);
    return false;
  }
}

// Ganti kamera depan <-> belakang (tombolnya hanya tampil di HP)
async function flipCamera() {
  const previous = state.facing;
  const use = (facing) => {
    state.stream?.getTracks().forEach((t) => t.stop());
    state.stream = null;
    state.facing = facing;
    return startCamera();
  };
  $("btn-flip").disabled = true;
  if (!await use(previous === "user" ? "environment" : "user")) await use(previous);
  $("btn-flip").disabled = false;
}

// Tombol ganti kamera & cermin hanya berlaku saat sumbernya kamera
function syncCameraUI() {
  const live = els.video.dataset.src === "camera";
  $("btn-flip").hidden = !live;
  els.camera.classList.toggle("rear", live && state.facing === "environment");
}

async function startVideo(url) {
  els.video.srcObject = null;
  els.video.src = url;
  els.video.dataset.src = url;
  els.video.loop = true;
  await els.video.play();
  begin();
}

function begin() {
  els.start.hidden = true;
  state.running = true;
  syncCameraUI();
  personLock.reset();
  state.decoder.reset();
  scheduleFrame();
}

// Tepat SATU loop frame. begin() dipanggil tiap kali sumber video berganti (video contoh berganti per huruf),
// jadi loop lama dibatalkan dulu -- tanpa ini loop menumpuk dan aplikasi makin berat setelah demo diputar.
function scheduleFrame() {
  const v = els.video;
  if (state.frameReq != null) {
    if (v.cancelVideoFrameCallback) v.cancelVideoFrameCallback(state.frameReq);
    else cancelAnimationFrame(state.frameReq);
  }
  state.frameReq = v.requestVideoFrameCallback ? v.requestVideoFrameCallback(onFrame) : requestAnimationFrame(onFrame);
}

// ---------------------------------------------------------------- sumber video Belajar & Susun Kalimat
// "demo" = video contoh rekaman asli (assets/demo/{peraga}/{huruf}.mp4) sesuai huruf yang sedang diminta
//          dan peraga yang dipilih (Kak Sema tidak punya rekaman -> memakai rekaman Naufal G),
// "camera" = kamera. Video contoh diproses MediaPipe persis seperti kamera.
const DEMO_DEFAULT_PERSON = "naufalG";
function demoPerson() {
  const id = els.optChar.value;
  return TEAM.some((m) => m.id === id) ? id : DEMO_DEFAULT_PERSON;
}

function demoTarget() {
  if (state.page === "learn") return lesson.target;
  if (state.page === "fun") return challenge.expected ?? challenge.words.at(-1).at(-1);
  return null;
}

async function syncSource() {
  const showSwitch = state.page === "learn" || state.page === "fun";
  els.sourceSwitch.hidden = !showSwitch;
  if (!showSwitch) {
    // Terjemah: pakai kamera kalau sudah pernah diizinkan, kalau belum tampilkan layar awal
    if (els.video.dataset.src?.includes("assets/demo/")) {
      if (state.stream) await startCamera();
      else { els.video.pause(); els.video.removeAttribute("src"); els.video.dataset.src = ""; els.start.hidden = false; state.running = false; syncCameraUI(); }
    }
    return;
  }
  document.querySelectorAll("[data-src]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.src === state.source)));
  if (state.source === "camera") {
    if (els.video.dataset.src !== "camera") await startCamera();
    return;
  }
  const url = `assets/demo/${demoPerson()}/${demoTarget()}.mp4`;
  if (els.video.dataset.src === url) return;
  try {
    await startVideo(url);
    state.decoder?.reset();
  } catch (err) {
    els.hint.hidden = false;
    els.hint.textContent = "Video contoh tidak tersedia di sini. Pilih Kamera.";
    console.error(err);
  }
}

// ---------------------------------------------------------------- loop per frame
function onFrame() {
  state.frameReq = null;
  tick();
  scheduleFrame();
}

// Cadangan: kalau callback frame ditahan browser (tab/pane tidak tampil), timer ini tetap memproses frame.
setInterval(() => { if (performance.now() - state.lastFrameAt > 120) tick(); }, 60);

function tick() {
  if (!state.running) return;
  const v = els.video;
  if (v.readyState >= 2 && v.currentTime !== state.lastVideoTime && state.pose) {
    state.lastVideoTime = v.currentTime;
    const now = performance.now();
    const t0 = performance.now();
    const lm = state.pose.replay ? replayLandmarks(v) : detect(v, now);
    state.inferEma = state.inferEma * 0.9 + (performance.now() - t0) * 0.1;
    process(lm, now);
    // FPS = jumlah frame yang diproses dalam 1 detik terakhir
    state.frameTimes.push(now);
    while (state.frameTimes[0] < now - 1000) state.frameTimes.shift();
    state.lastFrameAt = now;
    setText(els.fps, `${state.frameTimes.length} FPS · pose ${state.inferEma.toFixed(0)} ms`);
  }
}

function detect(v, now) {
  const poses = state.pose.landmarker.detectForVideo(v, now).landmarks;
  return els.optLock.checked ? personLock.pick(poses, now) : poses?.[0] ?? null;
}

function process(lm, now) {
  const W = els.video.videoWidth, H = els.video.videoHeight;
  if (els.overlay.width !== W) { els.overlay.width = W; els.overlay.height = H; }

  const hint = framingHint(lm);
  setHidden(els.hint, !hint);
  if (hint) setText(els.hint, hint);

  let proba, angles = null;
  if (lm && !hint) {
    const norm = normalizeBody(lm, W, H);
    proba = state.classifier.predictProba(geoFeatures(norm));
    angles = armAnglesDeg(norm);
  } else {
    // tidak ada orang / tubuh terpotong -> dianggap "bukan isyarat"
    proba = state.classifier.classes.map((c) => (c === NONE ? 1 : 0));
  }
  const step = state.decoder.step(proba, now);
  const target = state.page === "learn" ? lesson.target : null;
  drawOverlay(els.overlay.getContext("2d"), lm, W, H, { show: state.overlay, target, angles });
  if (hint && els.video.dataset.src === "camera") drawGuide(els.overlay.getContext("2d"), W, H);

  if (state.page === "learn") updateLearn(step, angles, now);
  else if (state.page === "fun") updateFun(step, now);
  else updateTranslate(step, now);
}

// ---------------------------------------------------------------- mode terjemah
function shown(token, numeric) {
  if (token === NONE) return "–";
  if (numeric && NUMERAL_MAP[token]) return NUMERAL_MAP[token];
  return displayName(token);
}

function updateTranslate(step, now) {
  const { label, stable, committed, progress } = step;
  setHold(holdCells, label === NONE ? 0 : progress);
  setHidden(els.numericBadge, !state.decoder.numeric);

  if (committed) {
    const visible = committed.text.trim() || displayName(committed.token);
    els.letter.textContent = visible;
    els.letter.classList.toggle("is-wide", visible.length > 2);
    els.letter.classList.remove("pop"); void els.letter.offsetWidth; els.letter.classList.add("pop");
    const modeSwitch = committed.token === "NUMERALS" || (committed.token === "J" && committed.text === "");
    els.letterSub.textContent = !modeSwitch ? "Terbaca" : state.decoder.numeric ? "Mode angka aktif" : "Kembali ke mode huruf";
    if (modeSwitch) syncNumericUI();
    state.history.unshift(visible === " " ? "␣" : visible);
    state.history = state.history.slice(0, 12);
    els.history.innerHTML = state.history.map((h) => `<li>${h}</li>`).join("");
    mascotT.pose(committed.token, "happy");
    celebrate(els.letter);
    state.mascotUntil = now + 1600;
    if (state.out === "letter" || modeSwitch) speaker.say(spellToken(committed.token, committed.text, state.decoder.numeric));
    else if (committed.token === "SPACE") speaker.say(lastWord(state.decoder.text));
    renderSentence();
  } else if (!stable) {
    if (label !== NONE && progress > 0) {
      setText(els.letterSub, `Membaca ${shown(label, state.decoder.numeric)}… tahan`);
    } else if (label === NONE) {
      setText(els.letterSub, "Tahan pose sampai kotak penuh");
    }
  }
  if (now > state.mascotUntil) mascotT.pose(null, "idle");
}

function lastWord(text) {
  const words = text.trim().split(/\s+/);
  return words[words.length - 1] ?? "";
}

function renderSentence() {
  const text = state.decoder?.text ?? "";
  els.sentenceText.textContent = text;
  els.sentenceText.insertAdjacentHTML("beforeend", '<span class="caret"></span>');
}

// ---------------------------------------------------------------- mode belajar
function renderLesson(speak = true) {
  const t = lesson.target;
  els.learnTarget.textContent = displayName(t);
  els.learnTarget.classList.toggle("is-wide", t.length > 1);
  els.learnSteps.innerHTML = describe(t).map((s) => `<li>${s}</li>`).join("");
  setHTML(els.learnFeedback, "");
  els.praise.textContent = "";
  els.stars.textContent = `${lesson.stars} dari ${LESSON_ORDER.length} bintang`;
  [...els.picker.children].forEach((b) => {
    b.setAttribute("aria-current", String(b.dataset.label === t));
    b.classList.toggle("done", lesson.done.has(b.dataset.label));
  });
  mascotL.pose(t, "idle");
  state.learnSolvedAt = 0;
  state.decoder.reset();
  if (speak) speaker.say(lesson.instruction());
  syncSource();
}

function updateLearn(step, angles, now) {
  const t = lesson.target;
  if (state.learnSolvedAt) {
    if (now - state.learnSolvedAt > 1800) { lesson.next(); renderLesson(); }
    return;
  }
  const isTarget = step.label === t;
  setHold(holdLearnCells, isTarget ? step.progress : 0);
  const fb = feedback(t, angles);
  if (fb) {
    setHTML(els.learnFeedback, fb.map((f) => `<li class="${f.ok ? "ok" : ""}">${f.ok ? "✓ " : ""}${f.text}</li>`).join(""));
  } else if (t === "SPACE") {
    setHTML(els.learnFeedback, `<li class="${isTarget ? "ok" : ""}">${isTarget ? "✓ Pas, tahan sebentar" : "Silangkan kedua tangan di bawah, di depan badan"}</li>`);
  }
  if (step.stable && isTarget) {
    const praise = lesson.succeed();
    els.praise.textContent = praise;
    els.stars.textContent = `${lesson.stars} dari ${LESSON_ORDER.length} bintang`;
    mascotL.pose(t, "happy");
    celebrate($("mascot-learn"), { big: true });
    speaker.say(praise);
    state.learnSolvedAt = now;
    return;
  }
  // petunjuk suara bila belum berhasil setelah beberapa detik
  if (angles && fb && now - lesson.startedAt > 7000 && now - lesson.lastHintAt > 6000) {
    const wrong = fb.find((f) => !f.ok);
    if (wrong) { speaker.say(wrong.text, { interrupt: false }); lesson.lastHintAt = now; }
  }
}

function buildPicker() {
  els.picker.innerHTML = LESSON_ORDER.map((l) =>
    `<button data-label="${l}" aria-label="${l === "SPACE" ? "Spasi" : l === "NUMERALS" ? "Tanda angka" : `Huruf ${l}`}">${l === "SPACE" ? "␣" : l === "NUMERALS" ? "#" : l}</button>`).join("");
  els.picker.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (b) { lesson.set(b.dataset.label); renderLesson(); }
  });
}

function syncNumericUI() {
  const on = state.decoder?.numeric ?? false;
  els.numericBadge.hidden = !on;
  document.querySelectorAll("[data-num]").forEach((b) => b.setAttribute("aria-pressed", String((b.dataset.num === "true") === on)));
}

// ---------------------------------------------------------------- mode fun: susun kalimat
function renderFun() {
  const ch = challenge;
  els.funTiles.innerHTML = ch.words.map((word, wi) => {
    const said = wi < ch.w || ch.done;
    const cells = [...word].map((letter, ci) => {
      const done = wi < ch.w || (wi === ch.w && ci < ch.c) || ch.done;
      const now = !ch.done && wi === ch.w && ci === ch.c;
      return `<span class="${done ? "done" : now ? "now" : ""}">${letter}</span>`;
    }).join("");
    return `<div class="word${said ? " said" : ""}" aria-label="${word}">${cells}</div>`;
  }).join("");
  els.funNext.textContent = ch.expected ?? "★";
  els.funScore.textContent = `${ch.completed} kalimat selesai`;
  mascotF.pose(ch.expected ?? null, ch.done ? "happy" : "idle");
  if (state.page === "fun") syncSource();
}

function updateFun(step, now) {
  state.decoder.numeric = false;   // mode fun hanya huruf
  if (state.funDoneAt) {
    if (now - state.funDoneAt > 4000) {
      state.funDoneAt = 0;
      challenge.next();
      renderFun();
      els.funMsg.className = "fun-msg";
      els.funMsg.textContent = "Kalimat baru! Contoh gerakan ada di peraga.";
      speaker.say(`Kalimat berikutnya: ${challenge.phrase.toLowerCase()}`, { interrupt: false });
    }
    return;
  }
  setHold(holdFunCells, step.label === challenge.expected ? step.progress : 0);
  if (!step.committed) return;
  handleFunResult(challenge.input(step.committed.token), now);
}

function handleFunResult(res, now) {
  if (res.type === "wrong") {
    speaker.blip(false);
    els.funMsg.className = "fun-msg";
    els.funMsg.textContent = `Terbaca ${displayName(res.got)}, yang dicari ${res.want}. Coba lagi!`;
    els.funTiles.classList.remove("shake"); void els.funTiles.offsetWidth; els.funTiles.classList.add("shake");
    return;
  }
  if (res.type !== "correct") return;
  renderFun();
  if (res.wordDone) {
    speaker.say(res.wordDone.toLowerCase());
    els.funMsg.textContent = `Kata "${res.wordDone}" selesai!`;
  } else {
    speaker.blip(true);
    els.funMsg.textContent = "Benar! Lanjut huruf berikutnya.";
  }
  els.funMsg.className = "fun-msg";
  if (res.phraseDone) {
    speaker.say(res.phraseDone.toLowerCase(), { interrupt: false });
    els.funMsg.className = "fun-msg win";
    els.funMsg.textContent = `${res.phraseDone}! Selesai dalam ${Math.round(res.seconds)} detik`;
    state.funDoneAt = now;
    celebrate($("mascot-fun"), { big: true });
  }
}

$("btn-fun-skip").addEventListener("click", () => handleFunResult(challenge.skip(), performance.now()));
$("btn-fun-say").addEventListener("click", () => speaker.say(challenge.phrase.toLowerCase()));
$("btn-fun-next").addEventListener("click", () => {
  state.funDoneAt = 0;
  challenge.shuffle();
  renderFun();
  els.funMsg.className = "fun-msg";
  els.funMsg.textContent = "Contoh gerakan ada di peraga. Tahan sampai kotak penuh.";
  speaker.say(`Ayo susun kalimat: ${challenge.phrase.toLowerCase()}`);
});
$("fun-custom").addEventListener("submit", (e) => {
  e.preventDefault();
  const phrase = cleanPhrase(els.funInput.value);
  if (!phrase) { els.funMsg.textContent = "Tulis huruf A–Z saja, boleh pakai spasi."; return; }
  state.funDoneAt = 0;
  challenge.load(phrase);
  renderFun();
  els.funInput.value = "";
  speaker.say(`Ayo susun kalimat: ${phrase.toLowerCase()}`);
});

// ---------------------------------------------------------------- halaman tentang
function renderCredits() {
  const m = state.classifier?.meta ?? {};
  const d = state.decoderCfg?.metrics ?? {};
  const dec = (x, n) => x.toFixed(n).replace(".", ",");
  const badges = [
    { value: m.nested_loso_macro_f1 ? dec(m.nested_loso_macro_f1, 3) : "0,954", label: "macro-F1", detail: "Ketepatan ke orang yang tidak ikut data latih (leave-one-subject-out)" },
    { value: d.sentence_cer != null ? `${dec(d.sentence_cer * 100, 1)}%` : "–", label: "salah huruf", detail: "Character error rate saat menyusun kalimat dari video" },
    { value: "112", label: "video latih", detail: "4 orang, masing-masing 28 isyarat" },
    { value: "28", label: "isyarat", detail: "A–Z, spasi, dan tanda angka" },
    { value: "9 KB", label: "ukuran model", detail: "Classifier Logistic Regression dalam format JSON" },
  ];
  renderBadges($("badges"), badges);
  film.setNumbers(badges);
}

// ---------------------------------------------------------------- laci pengaturan (Belajar & Susun Kalimat)
function setDrawer(drawer, open) {
  drawer.classList.toggle("open", open);
  drawer.parentElement.querySelector(".drawer-tab").setAttribute("aria-expanded", String(open));
  if (open) drawer.querySelector("button, input")?.focus({ preventScroll: true });
}
document.querySelectorAll(".drawer").forEach((drawer) => {
  const tab = drawer.parentElement.querySelector(".drawer-tab");
  tab.addEventListener("click", () => setDrawer(drawer, !drawer.classList.contains("open")));
  drawer.querySelector(".drawer-close").addEventListener("click", () => { setDrawer(drawer, false); tab.focus({ preventScroll: true }); });
  drawer.addEventListener("keydown", (e) => { if (e.key === "Escape") { setDrawer(drawer, false); tab.focus({ preventScroll: true }); } });
});
const closeDrawers = () => document.querySelectorAll(".drawer.open").forEach((d) => setDrawer(d, false));

// ---------------------------------------------------------------- tombol sumber video (Belajar & Susun Kalimat)
document.querySelectorAll("[data-src]").forEach((b) => b.addEventListener("click", () => {
  state.source = b.dataset.src;
  syncSource();
}));

// ---------------------------------------------------------------- pilihan peraga
for (const [id, c] of Object.entries(CHARACTERS)) els.optChar.add(new Option(c.name, id));
els.optChar.value = savedChar;
els.optChar.addEventListener("change", () => {
  const id = els.optChar.value;
  [mascotT, mascotL, mascotF].forEach((m) => m.setCharacter(id));
  store.set("peraga", id);
  syncSource();   // video contoh ikut berganti ke rekaman peraga yang dipilih
});

// ---------------------------------------------------------------- navigasi & pengaturan
function setPage(page) {
  state.page = page;
  document.querySelectorAll(".tab").forEach((t) => t.setAttribute("aria-pressed", String(t.dataset.page === page)));
  els.panelTranslate.hidden = page !== "translate";
  els.panelLearn.hidden = page !== "learn";
  els.panelFun.hidden = page !== "fun";
  els.pageAbout.hidden = page !== "about";
  els.camera.parentElement.hidden = page === "about";
  els.layout.classList.toggle("is-about", page === "about");
  els.layout.classList.toggle("is-translate", page === "translate");
  els.layout.classList.toggle("is-show", page === "learn" || page === "fun");
  closeDrawers();
  document.querySelectorAll('.seg[data-for="translate"]').forEach((s) => { s.hidden = page !== "translate"; });
  if (state.decoder) state.decoder.reset();
  if (page === "learn") renderLesson();
  else if (page === "fun") { renderFun(); speaker.say(`Ayo susun kalimat: ${challenge.phrase.toLowerCase()}`); }
  else syncSource();
}

function bindSeg(selector, attr, onChange) {
  document.querySelectorAll(selector).forEach((btn) => btn.addEventListener("click", () => {
    btn.parentElement.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
    onChange(btn.dataset[attr]);
  }));
}

document.querySelectorAll(".tab").forEach((t) => t.addEventListener("click", () => setPage(t.dataset.page)));
bindSeg("[data-out]", "out", (v) => {
  state.out = v;
  els.sentence.hidden = v !== "sentence";
  els.history.hidden = v === "sentence";
});
bindSeg("[data-num]", "num", (v) => { state.decoder.numeric = v === "true"; syncNumericUI(); });
els.optOverlay.addEventListener("change", () => { state.overlay = els.optOverlay.checked; });
els.optSound.addEventListener("change", () => { speaker.enabled = els.optSound.checked; if (!speaker.enabled) speaker.stop(); });
els.optSpeed.addEventListener("change", newDecoder);
els.optModel.addEventListener("change", () => loadModels(els.optModel.value));
els.optLock.checked = store.get("kunci") === "1";
els.optLock.addEventListener("change", () => {
  store.set("kunci", els.optLock.checked ? "1" : "0");
  personLock.reset();
  loadModels(els.optModel.value);
});
els.btnCamera.addEventListener("click", startCamera);
$("btn-flip").addEventListener("click", flipCamera);
document.querySelectorAll(".tab").forEach((t) => t.addEventListener("click", () => scrollTo(0, 0)));
els.fileVideo.addEventListener("change", () => {
  const f = els.fileVideo.files?.[0];
  if (f) startVideo(URL.createObjectURL(f));
});
$("btn-backspace").addEventListener("click", () => { state.decoder.backspace(); renderSentence(); });
$("btn-clear").addEventListener("click", () => { state.decoder.text = ""; renderSentence(); });
$("btn-speak").addEventListener("click", () => speaker.say(state.decoder.text.toLowerCase() || "Belum ada kalimat"));
$("btn-next").addEventListener("click", () => { lesson.next(); renderLesson(); });
$("btn-prev").addEventListener("click", () => { lesson.prev(); renderLesson(); });
$("btn-repeat").addEventListener("click", () => speaker.say(lesson.instruction()));

// ---------------------------------------------------------------- mulai
applyScenery();
setupMobile();
document.querySelectorAll(".controls select").forEach(woodSelect);
animateCamp($("start-bg"));
startLogos(document.querySelectorAll(".js-logo"));
els.sentence.hidden = true;
buildPicker();
renderMap($("map"));
startCampfire($("campfire"));
setupMembers($("seats"), $("member"));
$("btn-roll").addEventListener("click", () => film.open());
renderCredits();
renderSentence();
speaker.init().then(() => {
  speaker.preload([..."abcdefghijklmnopqrstuvwxyz"].map((c) => spellToken(c.toUpperCase(), c.toUpperCase())));
  renderCredits();
  renderStatus();
});
loadModels("full").then(() => {
  // ?video=path untuk demo/uji dengan rekaman (mis. ?video=dev/halo.mp4)
  const src = params.get("video");
  if (src) startVideo(src).catch((e) => { setStatus([{ dot: "err", text: `Video gagal diputar: ${src}` }]); console.error(e); });
}).catch((err) => {
  setStatus([{ dot: "err", text: `Model gagal dimuat: ${err.message}. Jalankan "npm run setup" di folder web.` }]);
  console.error(err);
});
