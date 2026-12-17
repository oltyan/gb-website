// Slow rising balloons: state is pure (no DOM); drawBalloons paints it on a canvas.
// Flat manuscript style: a plain fill and an ink outline, no shading.

export const SLOTS = 8;
export const MAX_VISIBLE = 5;
const RISE_MIN = 8, RISE_MAX = 12; // seconds, bottom to top
export const INK = "#2a1c10";
export const BALLOON_COLORS = ["#8f2a1a", "#1d3a78", "#c8a02a", "#2f6b3a"];

function shuffle(a, rand) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Uses every slot once per bag, and never returns a slot equal or adjacent to
// the previous one. Each bag is the even slots then the odd slots (or the
// reverse): slots of one parity are never adjacent to each other, so only the
// first of each half can touch the previous pick, and it is swapped for one
// that does not (at most two of a half's slots are adjacent to any given slot).
export function createSlotPicker(n, rand) {
  let queue = [];
  let prev = -99;
  let evensFirst = true;
  const half = (parity) => {
    const h = [];
    for (let i = parity; i < n; i += 2) h.push(i);
    return shuffle(h, rand);
  };
  const lead = (h, before) => {
    const ok = h.findIndex((s) => Math.abs(s - before) > 1);
    if (ok > 0) [h[0], h[ok]] = [h[ok], h[0]];
    return h;
  };
  return () => {
    if (queue.length === 0) {
      const a = lead(half(evensFirst ? 0 : 1), prev);
      const b = lead(half(evensFirst ? 1 : 0), a[a.length - 1]);
      queue = a.concat(b);
      evensFirst = rand() < 0.5;
    }
    prev = queue.shift();
    return prev;
  };
}

const BLOW_ACCEL = 1.1; // screen widths per second squared
const HIT_SLACK = 1.3; // the target is a little bigger than the body: fingers are not mouse pointers
// Blown far enough that the whole balloon is past either side edge.
function offSide(b, t) {
  const dt = t - b.blownAt;
  const x = b.x + b.dir * BLOW_ACCEL * dt * dt;
  return x < -0.15 || x > 1.15;
}

// Where a live balloon is drawn on a w x h canvas: body centre and radius.
export function balloonGeometry(b, w, h) {
  const r = Math.max(14, Math.min(w, h) * 0.03);
  const tall = r * 4.2; // body + knot + string
  return {
    r,
    cx: b.x * w + b.sway * r * 0.6,
    cy: h + r * 1.2 - b.p * (h + tall + r * 1.2),
  };
}

export function createBalloons({
  rand = Math.random,
  maxVisible = MAX_VISIBLE,
  colors = BALLOON_COLORS,
} = {}) {
  const pick = createSlotPicker(SLOTS, rand);
  let list = [];
  let nextSpawn = 0;
  let n = 0;
  return {
    // Call once per frame with the scene clock (seconds). At most one balloon
    // spawns per call, so a long gap between calls cannot release a burst.
    update(t) {
      list = list.filter((b) => t - b.born < b.rise && !(b.blownAt !== undefined && offSide(b, t)));
      if (t >= nextSpawn) {
        if (list.length < maxVisible) {
          list.push({
            x: (pick() + 0.5) / SLOTS,
            born: t,
            rise: RISE_MIN + rand() * (RISE_MAX - RISE_MIN),
            swayHz: 0.15 + rand() * 0.15,
            phase: rand() * Math.PI * 2,
            color: colors[n++ % colors.length],
          });
        }
        nextSpawn = t + 1.6 + rand() * 1.4;
      }
    },
    live(t) {
      return list.map((b) => {
        const age = t - b.born;
        const dt = b.blownAt === undefined ? 0 : Math.max(0, t - b.blownAt);
        return {
          x: b.x + (b.dir || 0) * BLOW_ACCEL * dt * dt,
          p: Math.min(1, Math.max(0, age / b.rise)),
          sway: Math.sin(age * b.swayHz * Math.PI * 2 + b.phase),
          tilt: (b.dir || 0) * Math.min(0.7, dt * 2.4), // leans into the gust
          color: b.color,
        };
      });
    },
    // A click or tap at canvas pixel (px, py): the front-most balloon under it
    // is blown off the nearer side of the screen. Returns whether one was hit.
    blowAt(t, px, py, w, h) {
      const live = this.live(t);
      for (let i = list.length - 1; i >= 0; i--) {
        if (list[i].blownAt !== undefined) continue;
        const g = balloonGeometry(live[i], w, h);
        const dx = (px - g.cx) / (g.r * HIT_SLACK);
        const dy = (py - g.cy) / (g.r * 1.15 * HIT_SLACK);
        if (dx * dx + dy * dy > 1) continue;
        list[i].blownAt = t;
        list[i].dir = g.cx < w / 2 ? -1 : 1;
        return true;
      }
      return false;
    },
    count() { return list.length; },
  };
}

// Balloon body is about 6% of the shorter side wide; it starts fully below the
// bottom edge and ends fully above the top.
export function drawBalloons(ctx, w, h, balloons) {
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  for (const b of balloons) {
    const { r, cx, cy } = balloonGeometry(b, w, h);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(b.sway * 0.07 + (b.tilt || 0));
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(2, r * 0.12);
    // string
    ctx.beginPath();
    ctx.moveTo(0, r * 1.3);
    ctx.bezierCurveTo(-r * 0.25, r * 1.9, r * 0.25, r * 2.4, 0, r * 3.0);
    ctx.stroke();
    // body and knot: one flat colour, ink outline
    ctx.fillStyle = b.color;
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * 1.15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-r * 0.16, r * 1.3);
    ctx.lineTo(r * 0.16, r * 1.3);
    ctx.lineTo(0, r * 1.12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
