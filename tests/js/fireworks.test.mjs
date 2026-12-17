import { test } from "node:test";
import assert from "node:assert/strict";
import {
  STROKES, MAX_SPARKS, FIREWORK_COLORS, createFireworks, drawFireworks,
} from "../../app/static/bevinbday/fireworks.js";
import { mulberry32 } from "./rng.mjs";

test("bursts are eight strokes, in the manuscript colours, in the upper part of the page", () => {
  assert.equal(STROKES, 8);
  const f = createFireworks({ rand: mulberry32(1) });
  let seen = 0;
  for (let t = 0; t < 30; t += 1 / 60) {
    f.update(t);
    const sparks = f.sparks(t);
    assert.equal(sparks.length % STROKES, 0, "whole bursts only");
    for (const s of sparks) {
      seen++;
      assert.ok(s.x >= 0.08 && s.x <= 0.92, `x ${s.x}`);
      assert.ok(s.y >= 0.06 && s.y <= 0.4, `y ${s.y}`);
      assert.ok(s.alpha >= 0 && s.alpha <= 1, `alpha ${s.alpha}`);
      assert.ok(s.outer >= s.inner && s.inner >= 0, `${s.inner}..${s.outer}`);
      assert.ok(FIREWORK_COLORS.includes(s.color), s.color);
    }
  }
  assert.ok(seen > 0, "no sparks in 30 s");
});

test("one burst about every second", () => {
  const f = createFireworks({ rand: mulberry32(6) });
  let bursts = 0;
  let prev = 0;
  for (let t = 0; t < 60; t += 1 / 60) {
    f.update(t);
    // a new burst shows up as the live count rising
    if (f.count() > prev) bursts++;
    prev = f.count();
  }
  assert.ok(bursts >= 35 && bursts <= 80, `${bursts} bursts in a minute`);
});

test("a burst grows and fades within about a second", () => {
  const f = createFireworks({ rand: mulberry32(2) });
  let t0 = null;
  for (let t = 0; t < 5 && t0 === null; t += 1 / 120) {
    f.update(t);
    if (f.count() > 0) t0 = t;
  }
  assert.notEqual(t0, null);
  const early = f.sparks(t0 + 0.1)[0];
  const late = f.sparks(t0 + 0.7)[0];
  assert.ok(late.outer > early.outer, "grows");
  assert.ok(late.alpha < early.alpha, "fades");
  f.update(t0 + 1.3);
  const left = f.sparks(t0 + 1.3).filter((s) => s.alpha > 0);
  assert.ok(left.length <= STROKES, "the first burst is gone by 1.3 s");
});

test("the spark count never exceeds the cap, over an hour", () => {
  const f = createFireworks({ rand: mulberry32(3) });
  let peak = 0;
  for (let t = 0; t < 3600; t += 1 / 30) {
    f.update(t);
    peak = Math.max(peak, f.count());
  }
  assert.ok(peak > 0 && peak <= MAX_SPARKS, `peak ${peak}`);
});

test("every spark expires once bursts stop", () => {
  const f = createFireworks({ rand: mulberry32(4) });
  for (let t = 0; t < 10; t += 1 / 60) f.update(t);
  f.stop();
  f.update(12);
  assert.equal(f.count(), 0);
  assert.deepEqual(f.sparks(12), []);
});

test("a long gap between updates does not spawn a pile of bursts", () => {
  const f = createFireworks({ rand: mulberry32(5) });
  f.update(0);
  f.update(900);
  assert.ok(f.count() <= STROKES * 2, `count ${f.count()}`);
});

test("drawing has no glow", () => {
  let strokes = 0;
  const ctx = new Proxy(
    { globalAlpha: 1 },
    {
      get(target, prop) {
        if (prop === "stroke") return () => strokes++;
        if (prop in target) return target[prop];
        return () => {};
      },
      set(target, prop, value) {
        if (prop === "shadowBlur" && value) throw new Error("no glow");
        if (prop === "globalCompositeOperation" && value === "lighter") throw new Error("no glow");
        target[prop] = value;
        return true;
      },
    },
  );
  const sparks = Array.from({ length: STROKES }, (_, i) => ({
    x: 0.5, y: 0.2, angle: (i / STROKES) * Math.PI * 2, inner: 0.01, outer: 0.04, alpha: 0.8, color: "#c8a02a",
  }));
  drawFireworks(ctx, 800, 600, sparks);
  assert.equal(strokes, STROKES);
});
