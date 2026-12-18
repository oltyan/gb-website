import { test } from "node:test";
import assert from "node:assert/strict";
import { createSayStack, SAY_GAP, SAY_STAY } from "../../app/static/bevinbday/says.js";

test("each line stays 7 seconds", () => {
  assert.equal(SAY_STAY, 7);
});

// Hand-cranked timers: run(ms) advances the clock, firing what falls due.
function rig(count) {
  const log = [];
  let t = 0;
  let nextId = 1;
  const timers = new Map();
  const stack = createSayStack({
    count,
    show: (i) => log.push(`show ${i} @${t}`),
    hide: (i) => log.push(`hide ${i} @${t}`),
    onDone: () => log.push(`done @${t}`),
    setTimer: (fn, ms) => { timers.set(nextId, { fn, at: t + ms }); return nextId++; },
    clearTimer: (id) => timers.delete(id),
  });
  function run(ms) {
    const until = t + ms;
    for (;;) {
      let due = null;
      for (const [id, x] of timers) {
        if (x.at <= until && (!due || x.at < due.at)) due = { id, ...x };
      }
      if (!due) break;
      timers.delete(due.id);
      t = due.at;
      due.fn();
    }
    t = until;
  }
  return { log, stack, run, pending: () => timers.size };
}

test("lines appear in turn and each stays 7 seconds", () => {
  const { log, stack, run, pending } = rig(2);
  const gap = SAY_GAP * 1000;
  stack.start();
  assert.deepEqual(log, ["show 0 @0"]);
  run(60000);
  assert.deepEqual(log, [
    "show 0 @0",
    `show 1 @${gap}`,
    "hide 0 @7000",
    `hide 1 @${gap + 7000}`,
    `done @${gap + 7000}`,
  ]);
  assert.equal(pending(), 0);
});

test("the second line appears while the first is still showing", () => {
  assert.ok(SAY_GAP < SAY_STAY);
});

test("starting again mid-way begins from the first line", () => {
  const { log, stack, run } = rig(2);
  stack.start();
  run(3000); // both showing
  log.length = 0;
  stack.start();
  assert.deepEqual(log, ["hide 0 @3000", "hide 1 @3000", "show 0 @3000"]);
  run(60000);
  assert.equal(log.filter((x) => x.startsWith("show 1")).length, 1);
  assert.equal(log.filter((x) => x.startsWith("done")).length, 1);
});

test("stop hides what is showing and schedules nothing more", () => {
  const { log, stack, run, pending } = rig(2);
  stack.start();
  run(1000);
  stack.stop();
  assert.deepEqual(log, ["show 0 @0", "hide 0 @1000"]);
  assert.equal(pending(), 0);
  run(60000);
  assert.equal(log.length, 2);
});
