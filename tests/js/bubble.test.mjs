import { test } from "node:test";
import assert from "node:assert/strict";
import { nextGap, createBubbleCycle, BUBBLE_STAY } from "../../app/static/bevinbday/bubble.js";
import { mulberry32 } from "./rng.mjs";

test("the bubble stays 7 seconds", () => {
  assert.equal(BUBBLE_STAY, 7);
});

test("gaps run from 10 to 20 seconds", () => {
  assert.equal(nextGap(() => 0), 10);
  assert.equal(nextGap(() => 0.5), 15);
  assert.ok(nextGap(() => 0.999999) < 20);
  const rand = mulberry32(7);
  let lo = Infinity, hi = 0;
  for (let i = 0; i < 2000; i++) {
    const g = nextGap(rand);
    lo = Math.min(lo, g);
    hi = Math.max(hi, g);
  }
  assert.ok(lo >= 10 && lo < 10.5, `shortest ${lo}`);
  assert.ok(hi <= 20 && hi > 19.5, `longest ${hi}`);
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

test("it appears after the gap, stays 7 seconds, and comes back", () => {
  const r = rig(() => 0); // every gap is 10 s
  r.cycle.start();
  r.run(9999);
  assert.deepEqual(r.log, []);
  r.run(1);
  assert.deepEqual(r.log, ["show 10000"]);
  r.run(6999);
  assert.deepEqual(r.log, ["show 10000"]);
  r.run(1);
  assert.deepEqual(r.log, ["show 10000", "hide 17000"]);
  r.run(10000);
  assert.deepEqual(r.log, ["show 10000", "hide 17000", "show 27000"]);
});

test("a click closes it at once and the next gap starts from the click", () => {
  const r = rig(() => 0);
  r.cycle.start();
  r.run(11000);
  r.cycle.close();
  assert.deepEqual(r.log, ["show 10000", "hide 11000"]);
  r.run(9999);
  assert.equal(r.log.length, 2); // the old 7-second timer did not fire
  r.run(1);
  assert.deepEqual(r.log, ["show 10000", "hide 11000", "show 21000"]);
});

test("stop hides it and schedules nothing more", () => {
  const r = rig(() => 0);
  r.cycle.start();
  r.run(10000);
  r.cycle.stop();
  assert.deepEqual(r.log, ["show 10000", "hide 10000"]);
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
  r.run(10000);
  assert.deepEqual(r.log, ["show 10000"]);
});
