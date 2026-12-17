// Steps a sprite strip (one frame per delay) by elapsed time, and says when
// the voice should start. No DOM: main.js supplies show/hide and the clock.

// Frame showing `ms` after the start, or -1 once the strip has run out.
export function frameAt(delays, ms) {
  let end = 0;
  for (let i = 0; i < delays.length; i++) {
    end += delays[i];
    if (ms < end) return i;
  }
  return -1;
}

// at(ms) -> { frame, done, voice }. `voice` is true exactly once: on the first
// call at or past voiceFrame, even if a stalled tab skipped that frame.
export function createStepper(delays, voiceFrame) {
  let fired = false;
  return {
    at(ms) {
      const frame = frameAt(delays, Math.max(0, ms));
      const done = frame < 0;
      const voice = !fired && (done || frame >= voiceFrame);
      if (voice) fired = true;
      return { frame, done, voice };
    },
  };
}

// Plays the strip once. show(frame) per tick, onVoice() once, hide() when it
// finishes or is stopped. Returns stop(); stopping before voiceFrame means the
// voice never starts.
export function playSprite({ delays, voiceFrame, show, hide, onVoice, now, raf, caf }) {
  const stepper = createStepper(delays, voiceFrame);
  const t0 = now();
  let id = null;
  let over = false;
  const end = () => {
    if (over) return;
    over = true;
    if (id !== null) caf(id);
    hide();
  };
  const tick = () => {
    id = null;
    if (over) return;
    const s = stepper.at(now() - t0);
    if (s.voice) onVoice();
    if (over) return;
    if (s.done) { end(); return; }
    show(s.frame);
    id = raf(tick);
  };
  tick();
  return end;
}
