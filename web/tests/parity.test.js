// Uji paritas Python <-> JS. Jalankan: cd web && npm test
// Fixture dibuat oleh scripts/export_web_fixtures.py.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { normalizeBody, geoFeatures } from "../js/features.js";
import { Classifier } from "../js/classifier.js";
import { Decoder } from "../js/decoder.js";
import { SEMAPHORE, armErrors } from "../js/semaphore.js";

const fx = JSON.parse(readFileSync(new URL("./fixtures.json", import.meta.url)));
const model = new Classifier(JSON.parse(readFileSync(new URL("../assets/classifier_full_logreg_geo_none.json", import.meta.url))));

test("features.js == features.py (13 fitur geo)", () => {
  let maxDiff = 0;
  for (const f of fx.frames) {
    const lm = f.landmarks.map(([x, y]) => ({ x, y }));
    const got = geoFeatures(normalizeBody(lm, f.width, f.height));
    got.forEach((v, i) => { maxDiff = Math.max(maxDiff, Math.abs(v - f.features[i])); });
  }
  assert.ok(maxDiff < 1e-4, `selisih fitur maks ${maxDiff}`);
});

test("classifier.js == predict_json (probabilitas & label)", () => {
  let maxDiff = 0, same = 0;
  for (const f of fx.frames) {
    const p = model.predictProba(f.features);
    p.forEach((v, i) => { maxDiff = Math.max(maxDiff, Math.abs(v - f.proba[i])); });
    const argmax = (a) => a.indexOf(Math.max(...a));
    same += argmax(p) === argmax(f.proba);
  }
  assert.ok(maxDiff < 1e-5, `selisih probabilitas maks ${maxDiff}`);
  assert.equal(same, fx.frames.length);
});

test("decoder.js == decoder.py (event & teks)", () => {
  const { config, fps, probas, events, text } = fx.decoder;
  const dec = new Decoder(fx.classes, { alpha: config.alpha, threshold: config.threshold, holdMs: config.hold_ms });
  probas.forEach((p, i) => dec.step(p, (i * 1000) / fps));
  assert.deepEqual(dec.events.map((e) => [e.token, e.text, Math.round(e.t_ms)]),
                   events.map((e) => [e.token, e.text, Math.round(e.t_ms)]));
  assert.equal(dec.text, text);
});

test("tabel semaphore: 28 pasangan unik & armErrors nol di sudut ideal", () => {
  const pairs = new Set(Object.values(SEMAPHORE).map((v) => v.join("/")));
  assert.equal(pairs.size, 28);
  assert.deepEqual(armErrors("A", 225, 270), [0, 0]);
});

test("NUMERALS = toggle mode angka; J juga kembali ke huruf", () => {
  const dec = new Decoder(["A", "B", "J", "NUMERALS", "NONE"], { alpha: 1, threshold: 0.5, holdMs: 0 });
  const one = (lab) => ["A", "B", "J", "NUMERALS", "NONE"].map((c) => (c === lab ? 1 : 0));
  let t = 0;
  for (const lab of ["NUMERALS", "NONE", "A", "NONE", "NUMERALS", "NONE", "B", "NONE", "NUMERALS", "NONE", "B", "NONE", "J", "NONE", "A"]) {
    dec.step(one(lab), (t += 40));
  }
  assert.equal(dec.text, "1B2A");
});
