// Per-letter spring hops for the "Happy Birthday" title. Pure: no DOM.

export const BOUNCE_SPRING = { k: 260, d: 9 };
export const HOP = 8; // px, peak kick: gentle, so the words stay readable
export const BOUNCE_RATE = 0.5; // the bounce runs on its own half-speed clock

// Damped spring from 0 to 1 as a function of time (seconds).
export function spring(t, k, d) {
  if (t <= 0) return 0;
  const w0 = Math.sqrt(k);
  const z = d / (2 * w0);
  if (z < 1) {
    const wd = w0 * Math.sqrt(1 - z * z);
    return 1 - Math.exp(-z * w0 * t) * (Math.cos(wd * t) + ((z * w0) / wd) * Math.sin(wd * t));
  }
  return 1 - Math.exp(-w0 * t) * (1 + w0 * t);
}

// Seconds after which |1 - spring| stays below eps.
export function settleTime(s, eps = 1e-3) {
  const dt = 1 / 480;
  let last = 0;
  for (let t = 0; t <= 20; t += dt) if (Math.abs(1 - spring(t, s.k, s.d)) >= eps) last = t;
  return last + dt;
}

// Each letter gets random kicks: up, then an equal kick back down 0.16 s later.
// A settled up/down pair sums to zero and is dropped, so a long run stays bounded.
export function createBounce(letters, rand = Math.random, s = BOUNCE_SPRING) {
  const T = settleTime(s);
  const kicks = Array.from({ length: letters }, () => []);
  const nextAt = Array.from({ length: letters }, () => 0.2 + rand() * 1.2);
  let stopped = false;
  return {
    at(wall) {
      const t = wall * BOUNCE_RATE;
      return kicks.map((list, i) => {
        while (!stopped && t >= nextAt[i]) {
          const amp = HOP * (0.6 + rand() * 0.6);
          list.push({ t: nextAt[i], delta: -amp }, { t: nextAt[i] + 0.16, delta: amp });
          nextAt[i] += 0.6 + rand() * 0.8;
        }
        while (list.length >= 2 && t - list[1].t > T) list.splice(0, 2);
        return list.reduce((v, k) => v + k.delta * spring(t - k.t, s.k, s.d), 0);
      });
    },
    // No new hops; hops under way finish and settle.
    stop() { stopped = true; },
    // Kicks still being summed (for tests: must not grow without bound).
    pending() { return kicks.reduce((n, l) => n + l.length, 0); },
  };
}
