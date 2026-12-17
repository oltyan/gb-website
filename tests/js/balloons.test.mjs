import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SLOTS, MAX_VISIBLE, INK, BALLOON_COLORS, createSlotPicker, createBalloons, drawBalloons,
} from "../../app/static/bevinbday/balloons.js";
import { mulberry32 } from "./rng.mjs";

test("every slot is used once before any repeats", () => {
  const pick = createSlotPicker(SLOTS, mulberry32(1));
  for (let bag = 0; bag < 50; bag++) {
    const seen = new Set();
    for (let i = 0; i < SLOTS; i++) seen.add(pick());
    assert.equal(seen.size, SLOTS, `bag ${bag}`);
  }
});

test("consecutive balloons never start in the same or an adjacent slot", () => {
  for (let seed = 1; seed <= 20; seed++) {
    const pick = createSlotPicker(SLOTS, mulberry32(seed));
    let prev = pick();
    for (let i = 0; i < 400; i++) {
      const s = pick();
      assert.ok(Math.abs(s - prev) > 1, `seed ${seed}: ${prev} then ${s}`);
      prev = s;
    }
  }
});

test("never more than five live, over an hour", () => {
  const b = createBalloons({ rand: mulberry32(7) });
  let peak = 0;
  for (let t = 0; t < 3600; t += 1 / 30) {
    b.update(t);
    peak = Math.max(peak, b.count());
  }
  assert.equal(peak, MAX_VISIBLE);
});

test("balloons rise from 0 to 1 and are removed at the top", () => {
  const b = createBalloons({ rand: mulberry32(9) });
  b.update(0);
  const first = b.live(0);
  assert.equal(first.length, 1);
  assert.equal(first[0].p, 0);
  assert.ok(first[0].x > 0 && first[0].x < 1);
  b.update(13); // longer than the slowest rise (12 s)
  for (const x of b.live(13)) assert.ok(x.p >= 0 && x.p < 1);
});

test("balloons move: progress and sway change from frame to frame", () => {
  const b = createBalloons({ rand: mulberry32(5) });
  b.update(0);
  const a = b.live(0)[0];
  const later = b.live(2)[0];
  assert.ok(later.p > a.p, "rises");
  assert.notEqual(later.sway, a.sway, "sways");
});

test("a long gap between updates does not spawn a burst", () => {
  const b = createBalloons({ rand: mulberry32(11) });
  b.update(0);
  b.update(600);
  assert.ok(b.count() <= 1, `count ${b.count()}`);
});

test("colours are the manuscript's red, blue, gold and green", () => {
  assert.deepEqual(BALLOON_COLORS, ["#8f2a1a", "#1d3a78", "#c8a02a", "#2f6b3a"]);
  const b = createBalloons({ rand: mulberry32(13) });
  const seen = new Set();
  for (let t = 0; t < 60; t += 1 / 30) {
    b.update(t);
    for (const x of b.live(t)) seen.add(x.color);
  }
  assert.deepEqual([...seen].sort(), [...BALLOON_COLORS].sort());
});

test("drawing is flat: ink outline, plain fill, no gradients or shadows", () => {
  const fills = [];
  let strokes = 0;
  const ctx = new Proxy(
    { fillStyle: "", strokeStyle: "", lineWidth: 0, shadowBlur: 0 },
    {
      get(target, prop) {
        if (prop === "fill") return () => fills.push(target.fillStyle);
        if (prop === "stroke") return () => { if (target.strokeStyle === INK) strokes++; };
        if (prop === "createRadialGradient" || prop === "createLinearGradient") {
          throw new Error("gradients are not flat");
        }
        if (prop in target) return target[prop];
        return () => {};
      },
      set(target, prop, value) {
        if (prop === "shadowBlur" && value) throw new Error("no glow");
        target[prop] = value;
        return true;
      },
    },
  );
  drawBalloons(ctx, 800, 600, [{ x: 0.5, p: 0.4, sway: 0.2, color: "#8f2a1a" }]);
  assert.ok(fills.includes("#8f2a1a"), "body filled in its colour");
  assert.ok(fills.every((f) => f === "#8f2a1a"), `only the body colour: ${fills}`);
  assert.ok(strokes >= 2, "outline and string are drawn in ink");
});
