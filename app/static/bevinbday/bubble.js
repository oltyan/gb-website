// A speech bubble that pops up now and then. No DOM: main.js supplies
// show/hide and the timers.

export const BUBBLE_GAP = [20, 60]; // seconds of quiet before each appearance
export const BUBBLE_STAY = 5; // seconds on screen unless clicked away

export function nextGap(rand = Math.random) {
  return BUBBLE_GAP[0] + rand() * (BUBBLE_GAP[1] - BUBBLE_GAP[0]);
}

// start(): wait a random gap, show for BUBBLE_STAY, hide, repeat.
// close(): hide now (a click); the next gap starts from here.
// stop(): hide and schedule nothing more.
export function createBubbleCycle({ show, hide, rand = Math.random, setTimer, clearTimer }) {
  let timer = null;
  let running = false;
  let visible = false;
  const clear = () => { if (timer !== null) clearTimer(timer); timer = null; };
  const wait = () => {
    clear();
    timer = setTimer(() => {
      visible = true;
      show();
      timer = setTimer(close, BUBBLE_STAY * 1000);
    }, nextGap(rand) * 1000);
  };
  function close() {
    if (!running) return;
    if (visible) { visible = false; hide(); }
    wait();
  }
  return {
    start() { if (running) return; running = true; wait(); },
    close,
    stop() {
      running = false;
      clear();
      if (visible) { visible = false; hide(); }
    },
  };
}
