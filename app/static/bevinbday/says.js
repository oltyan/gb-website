// A member's written message: lines that pop up one under the other after a
// click, each staying on screen for a while. No DOM: main.js supplies
// show/hide and the timers.

export const SAY_GAP = 2.5; // seconds between one line appearing and the next
export const SAY_STAY = 7; // seconds each line stays on screen

// start(): show line 0 now, line i after i * SAY_GAP; each hides SAY_STAY
// after it appeared. Starting again mid-way hides what is showing and begins
// from the first line. stop(): hide everything and schedule nothing more.
// onDone() runs once the last line has gone.
export function createSayStack({ count, show, hide, onDone = () => {}, setTimer, clearTimer }) {
  let timers = [];
  const visible = new Set();
  function stop() {
    for (const id of timers) clearTimer(id);
    timers = [];
    for (const i of visible) hide(i);
    visible.clear();
  }
  return {
    start() {
      stop();
      for (let i = 0; i < count; i++) {
        const appear = () => {
          visible.add(i);
          show(i);
          timers.push(setTimer(() => {
            visible.delete(i);
            hide(i);
            if (i === count - 1) { timers = []; onDone(); }
          }, SAY_STAY * 1000));
        };
        if (i === 0) appear();
        else timers.push(setTimer(appear, i * SAY_GAP * 1000));
      }
    },
    stop,
  };
}
