import { test } from "node:test";
import assert from "node:assert/strict";
import { spring, settleTime, createBounce, BOUNCE_SPRING, HOP } from "../../app/static/bevinbday/bounce.js";
import { mulberry32 } from "./rng.mjs";

test("the peak hop is 8 px, gentler than the deck's 13", () => {
  assert.equal(HOP, 8);
});

test("spring starts at 0 and settles at 1", () => {
  assert.equal(spring(0, 260, 9), 0);
  assert.equal(spring(-1, 260, 9), 0);
  const T = settleTime(BOUNCE_SPRING);
  assert.ok(T > 0 && T < 5, `settle time ${T}`);
  assert.ok(Math.abs(1 - spring(T + 0.01, 260, 9)) < 1e-3);
});

test("letters start at rest", () => {
  const b = createBounce(14, mulberry32(1));
  assert.deepEqual(b.at(0), new Array(14).fill(0));
});

test("letters do hop, and independently", () => {
  const b = createBounce(6, mulberry32(2));
  let moved = new Array(6).fill(false);
  let differed = false;
  for (let t = 0; t < 20; t += 1 / 60) {
    const v = b.at(t);
    v.forEach((y, i) => { if (Math.abs(y) > 1) moved[i] = true; });
    if (Math.abs(v[0] - v[1]) > 1) differed = true;
  }
  assert.ok(moved.every(Boolean), "every letter moved");
  assert.ok(differed, "letters are not in lockstep");
});

test("offsets stay bounded and the kick list stays small over an hour", () => {
  const b = createBounce(14, mulberry32(3));
  let peak = 0;
  for (let t = 0; t < 3600; t += 1 / 30) {
    for (const y of b.at(t)) peak = Math.max(peak, Math.abs(y));
  }
  assert.ok(peak < HOP * 4, `peak ${peak}`);
  assert.ok(b.pending() < 14 * 12, `pending kicks ${b.pending()}`);
});

test("a hop returns to rest once kicks stop", () => {
  const b = createBounce(3, mulberry32(4));
  for (let t = 0; t < 5; t += 1 / 60) b.at(t);
  b.stop();
  const later = b.at(5 + 2 * settleTime(BOUNCE_SPRING) / 0.5 + 1);
  for (const y of later) assert.ok(Math.abs(y) < 0.05, `offset ${y}`);
});
