import { test } from "node:test";
import assert from "node:assert/strict";
import { nextGap, createBubbleCycle, BUBBLE_STAY } from "../../app/static/bevinbday/bubble.js";
import { mulberry32 } from "./rng.mjs";

test("the bubble stays 5 seconds", () => {
  assert.equal(BUBBLE_STAY, 5);
});

test("gaps run from 20 seconds to a minute", () => {
  assert.equal(nextGap(() => 0), 20);
  assert.equal(nextGap(() => 0.5), 40);
  assert.ok(nextGap(() => 0.999999) < 60);
  const rand = mulberry32(7);
  let lo = Infinity, hi = 0;
  for (let i = 0; i < 2000; i++) {
    const g = nextGap(rand);
    lo = Math.min(lo, g);
    hi = Math.max(hi, g);
  }
  assert.ok(lo >= 20 && lo < 22, `shortest ${lo}`);
  assert.ok(hi <= 60 && hi > 58, `longest ${hi}`);
});

// Hand-cranked timers: run(ms) advances the clock, firing what falls due.
function rig(rand) {
  const log = [];
  let t = 0;
  let nextId = 1;
  const timers = new Map();
  const cycle = createBubbleCycle({
    show: () => log.push(`show ${t}`),
    hide: () => log.push(`hide ${t}`),
    rand,
    setTimer: (fn, ms) => { timers.set(nextId, { fn, at: t + ms }); return nextId++; },
    clearTimer: (id) => timers.delete(id),
  });
  function run(ms) {
    const until = t + ms;
    for (;;) {
      let due = null;
      for (const [id, x] of timers) if (x.at <= until && (!due || x.at < due.at)) due = { id, ...x };
      if (!due) break;
      timers.delete(due.id);
      t = due.at;
      due.fn();
    }
    t = until;
  }
  return { log, cycle, run, timers };
}

test("it appears after the gap, stays 5 seconds, and comes back", () => {
  const r = rig(() => 0); // every gap is 20 s
  r.cycle.start();
  r.run(19999);
  assert.deepEqual(r.log, []);
  r.run(1);
  assert.deepEqual(r.log, ["show 20000"]);
  r.run(5000);
  assert.deepEqual(r.log, ["show 20000", "hide 25000"]);
  r.run(20000);
  assert.deepEqual(r.log, ["show 20000", "hide 25000", "show 45000"]);
});

test("a click closes it at once and the next gap starts from the click", () => {
  const r = rig(() => 0);
  r.cycle.start();
  r.run(21000);
  r.cycle.close();
  assert.deepEqual(r.log, ["show 20000", "hide 21000"]);
  r.run(19999);
  assert.equal(r.log.length, 2); // the old 5-second timer did not fire
  r.run(1);
  assert.deepEqual(r.log, ["show 20000", "hide 21000", "show 41000"]);
});

test("stop hides it and schedules nothing more", () => {
  const r = rig(() => 0);
  r.cycle.start();
  r.run(20000);
  r.cycle.stop();
  assert.deepEqual(r.log, ["show 20000", "hide 20000"]);
  assert.equal(r.timers.size, 0);
  r.run(120000);
  r.cycle.close();
  assert.equal(r.log.length, 2);
  assert.equal(r.timers.size, 0);
});

test("starting twice keeps one schedule; it can start again after a stop", () => {
  const r = rig(() => 0);
  r.cycle.start();
  r.cycle.start();
  assert.equal(r.timers.size, 1);
  r.cycle.stop();
  r.cycle.start();
  r.run(20000);
  assert.deepEqual(r.log, ["show 20000"]);
});
