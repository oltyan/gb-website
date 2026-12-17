import { test } from "node:test";
import assert from "node:assert/strict";
import { DUCK, MUSIC, createAudio } from "../../app/static/bevinbday/audio.js";

// Minimal stand-in for AudioContext: records what the code asks of it.
function fakeCtx() {
  const sources = [];
  const gains = [];
  return {
    currentTime: 0,
    state: "suspended",
    destination: {},
    resumed: 0,
    resume() { this.resumed++; this.state = "running"; return Promise.resolve(); },
    createGain() {
      const g = { gain: { value: 1, target: 1, setTargetAtTime(v) { this.target = v; } }, connect() {} };
      gains.push(g);
      return g;
    },
    createBufferSource() {
      const s = {
        buffer: null, loop: false, started: false, stopped: false, onended: null,
        connect() {}, start() { this.started = true; },
        stop() { this.stopped = true; },
        finish() { if (this.onended) this.onended(); },
      };
      sources.push(s);
      return s;
    },
    sources, gains,
  };
}
const okLoad = async (url) => ({ url });
const tick = () => new Promise((r) => setImmediate(r));

test("music starts at 70% and a greeting drops it to a tenth of that", () => {
  assert.equal(MUSIC, 0.7);
  assert.equal(DUCK, 0.1);
});

test("music loops and plays at its base volume", async () => {
  const ctx = fakeCtx();
  const a = createAudio(ctx, okLoad);
  await a.startMusic("h.mp3");
  assert.equal(ctx.sources.length, 1);
  assert.equal(ctx.sources[0].loop, true);
  assert.equal(ctx.sources[0].started, true);
  assert.equal(ctx.gains[0].gain.target, MUSIC);
});

test("starting music twice does not layer two copies", async () => {
  const ctx = fakeCtx();
  const a = createAudio(ctx, okLoad);
  await Promise.all([a.startMusic("h.mp3"), a.startMusic("h.mp3")]);
  await a.startMusic("h.mp3");
  assert.equal(ctx.sources.length, 1);
});

test("a greeting ducks the music and restores it when it ends", async () => {
  const ctx = fakeCtx();
  const a = createAudio(ctx, okLoad);
  await a.startMusic("h.mp3");
  const done = a.speak("j.mp3");
  await tick();
  assert.equal(ctx.gains[0].gain.target, MUSIC * DUCK);
  ctx.sources[1].finish();
  assert.equal(await done, "ended");
  assert.equal(ctx.gains[0].gain.target, MUSIC);
});

test("a second greeting cuts the first, and the music stays ducked until the last ends", async () => {
  const ctx = fakeCtx();
  const a = createAudio(ctx, okLoad);
  await a.startMusic("h.mp3");
  const first = a.speak("j.mp3");
  await tick();
  const second = a.speak("m.mp3");
  await tick();
  assert.equal(await first, "interrupted");
  assert.equal(ctx.sources[1].stopped, true);
  ctx.sources[1].finish(); // the browser fires ended on the stopped source
  assert.equal(ctx.gains[0].gain.target, MUSIC * DUCK, "still ducked: the second voice is speaking");
  ctx.sources[2].finish();
  assert.equal(await second, "ended");
  assert.equal(ctx.gains[0].gain.target, MUSIC);
});

test("two quick clicks on the same member leave exactly one voice", async () => {
  const ctx = fakeCtx();
  const a = createAudio(ctx, okLoad);
  const p1 = a.speak("j.mp3");
  const p2 = a.speak("j.mp3");
  await tick();
  assert.equal(await p1, "interrupted");
  const playing = ctx.sources.filter((s) => s.started && !s.stopped);
  assert.equal(playing.length, 1);
  playing[0].finish();
  assert.equal(await p2, "ended");
});

test("a greeting that fails to load rejects and leaves the music at its base volume", async () => {
  const ctx = fakeCtx();
  const a = createAudio(ctx, async (url) => {
    if (url === "bad.mp3") throw new Error("404");
    return { url };
  });
  await a.startMusic("h.mp3");
  await assert.rejects(a.speak("bad.mp3"));
  assert.equal(ctx.gains[0].gain.target, MUSIC);
  const ok = a.speak("j.mp3"); // other tiles still work
  await tick();
  assert.equal(ctx.gains[0].gain.target, MUSIC * DUCK);
  ctx.sources.at(-1).finish();
  assert.equal(await ok, "ended");
});

test("a failed load is retried on the next call, a good one is cached", async () => {
  const ctx = fakeCtx();
  let calls = 0;
  let fail = true;
  const a = createAudio(ctx, async (url) => {
    calls++;
    if (fail) throw new Error("offline");
    return { url };
  });
  await assert.rejects(a.startMusic("h.mp3"));
  fail = false;
  await a.startMusic("h.mp3");
  a.stopMusic();
  await a.startMusic("h.mp3");
  assert.equal(calls, 2);
});

test("mute silences the music through a greeting and unmute restores it", async () => {
  const ctx = fakeCtx();
  const a = createAudio(ctx, okLoad);
  await a.startMusic("h.mp3");
  a.setMuted(true);
  assert.equal(a.isMuted(), true);
  assert.equal(ctx.gains[0].gain.target, 0);
  const p = a.speak("j.mp3");
  await tick();
  assert.equal(ctx.gains[0].gain.target, 0);
  ctx.sources[1].finish();
  await p;
  assert.equal(ctx.gains[0].gain.target, 0);
  a.setMuted(false);
  assert.equal(ctx.gains[0].gain.target, MUSIC);
});

test("stopMusic stops the loop and stopSpeaking stops the voice", async () => {
  const ctx = fakeCtx();
  const a = createAudio(ctx, okLoad);
  await a.startMusic("h.mp3");
  const p = a.speak("j.mp3");
  await tick();
  a.stopSpeaking();
  assert.equal(await p, "interrupted");
  a.stopMusic();
  assert.equal(ctx.sources[0].stopped, true);
  assert.equal(ctx.gains[0].gain.target, MUSIC);
});

test("resume resumes the context", () => {
  const ctx = fakeCtx();
  createAudio(ctx, okLoad).resume();
  assert.equal(ctx.resumed, 1);
});
