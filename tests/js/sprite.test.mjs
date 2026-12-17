import { test } from "node:test";
import assert from "node:assert/strict";
import { frameAt, createStepper, playSprite } from "../../app/static/bevinbday/sprite.js";

test("the frame for an elapsed time follows the delays", () => {
  const d = [100, 50, 200];
  assert.equal(frameAt(d, 0), 0);
  assert.equal(frameAt(d, 99), 0);
  assert.equal(frameAt(d, 100), 1);
  assert.equal(frameAt(d, 149), 1);
  assert.equal(frameAt(d, 150), 2);
  assert.equal(frameAt(d, 349), 2);
  assert.equal(frameAt(d, 350), -1);
});

test("the voice fires once, on its frame", () => {
  const s = createStepper([100, 100, 100, 100], 2);
  assert.deepEqual(s.at(0), { frame: 0, done: false, voice: false });
  assert.deepEqual(s.at(199), { frame: 1, done: false, voice: false });
  assert.deepEqual(s.at(200), { frame: 2, done: false, voice: true });
  assert.deepEqual(s.at(250), { frame: 2, done: false, voice: false });
  assert.deepEqual(s.at(399), { frame: 3, done: false, voice: false });
  assert.deepEqual(s.at(400), { frame: -1, done: true, voice: false });
});

test("a stall that skips the voice frame, or the whole strip, still fires it once", () => {
  const a = createStepper([100, 100, 100, 100], 1);
  assert.equal(a.at(0).voice, false);
  assert.equal(a.at(350).voice, true);
  assert.equal(a.at(360).voice, false);
  const b = createStepper([100, 100], 1);
  assert.deepEqual(b.at(5000), { frame: -1, done: true, voice: true });
  assert.equal(b.at(6000).voice, false);
});

// A hand-cranked clock and requestAnimationFrame.
function rig(delays, voiceFrame) {
  const log = [];
  let t = 0;
  let queued = null;
  let nextId = 1;
  const stop = playSprite({
    delays,
    voiceFrame,
    show: (f) => log.push(`show ${f}`),
    hide: () => log.push("hide"),
    onVoice: () => log.push("voice"),
    now: () => t,
    raf: (fn) => { queued = fn; return nextId++; },
    caf: () => { queued = null; },
  });
  return {
    log,
    stop,
    pending: () => queued !== null,
    step(ms) { t += ms; const fn = queued; queued = null; if (fn) fn(); },
  };
}

test("playing shows each frame, starts the voice on its frame, then restores the portrait", () => {
  const r = rig([100, 100, 100], 1);
  assert.deepEqual(r.log, ["show 0"]);
  r.step(50);
  r.step(50);
  r.step(100);
  r.step(100);
  assert.deepEqual(r.log, ["show 0", "show 0", "voice", "show 1", "show 2", "hide"]);
  assert.equal(r.pending(), false);
});

test("a voice on frame 0 starts with the first frame", () => {
  const r = rig([100, 100], 0);
  assert.deepEqual(r.log, ["voice", "show 0"]);
});

test("stopping early restores the portrait and the voice never starts", () => {
  const r = rig([100, 100, 100], 2);
  r.step(100);
  r.stop();
  assert.deepEqual(r.log, ["show 0", "show 1", "hide"]);
  assert.equal(r.pending(), false);
  r.step(500);
  r.stop();
  assert.deepEqual(r.log, ["show 0", "show 1", "hide"]);
});

test("stopping after it finished does not hide twice", () => {
  const r = rig([100], 0);
  r.step(100);
  r.stop();
  assert.deepEqual(r.log, ["voice", "show 0", "hide"]);
});
