import { test } from "node:test";
import assert from "node:assert/strict";
import { framingHint, PersonLock } from "../js/framing.js";

// orang sintetis: pusat x, tinggi badan (bahu->pinggang)
function person(x, size = 0.3, wrist = {}) {
  const lm = Array.from({ length: 33 }, () => ({ x, y: 0.5, visibility: 1 }));
  for (const i of [11, 12]) lm[i] = { x, y: 0.5 - size / 2, visibility: 1 };
  for (const i of [23, 24]) lm[i] = { x, y: 0.5 + size / 2, visibility: 1 };
  Object.assign(lm[15], wrist);
  return lm;
}

test("framingHint: tangan keluar layar", () => {
  assert.equal(framingHint(person(0.5)), null);
  assert.match(framingHint(person(0.5, 0.3, { x: 1.1 })), /Mundur sedikit, tangan/);
  assert.match(framingHint(person(0.8, 0.3, { x: 1.1 })), /Geser ke tengah/);
});

test("PersonLock: tetap pada orang yang sama, pindah hanya bila perlu", () => {
  const lock = new PersonLock();
  const main = person(0.5), passer = person(0.85, 0.2);
  assert.equal(lock.pick([passer, main], 0), main);
  assert.equal(lock.pick([passer, main], 100), main);
  assert.equal(lock.pick([passer], 200), null);                 // sesaat hilang: jangan loncat
  assert.equal(lock.pick([passer], 1500), passer);              // sudah lama hilang: pindah
  const closer = person(0.45, 0.4);
  assert.equal(lock.pick([passer, closer], 1600), closer);
  assert.equal(lock.pick([], 3000), null);
});
