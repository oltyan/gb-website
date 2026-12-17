// Small starbursts: eight ink strokes around a point that grow and fade in
// about a second. State is pure (no DOM); drawFireworks paints it. No glow.

export const STROKES = 8;
export const MAX_SPARKS = 48; // six bursts
export const FIREWORK_COLORS = ["#c8a02a", "#8f2a1a", "#1d3a78", "#2f6b3a"];

export function createFireworks({ rand = Math.random, maxSparks = MAX_SPARKS } = {}) {
  let list = [];
  let nextBurst = 0.6;
  let stopped = false;
  return {
    // Call once per frame with the scene clock (seconds). At most one burst
    // per call, so a long gap between calls cannot release a pile of them.
    update(t) {
      list = list.filter((s) => t - s.born < s.life);
      if (!stopped && t >= nextBurst) {
        if (list.length + STROKES <= maxSparks) {
          const x = 0.08 + rand() * 0.84;
          const y = 0.06 + rand() * 0.34;
          const color = FIREWORK_COLORS[Math.floor(rand() * FIREWORK_COLORS.length)];
          const reach = 0.035 + rand() * 0.02; // shorter-side units
          const life = 0.9 + rand() * 0.2;
          const turn = rand() * (Math.PI / STROKES);
          for (let i = 0; i < STROKES; i++) {
            list.push({ x, y, angle: turn + (i / STROKES) * Math.PI * 2, reach, born: t, life, color });
          }
        }
        nextBurst = t + 0.8 + rand() * 0.5;
      }
    },
    sparks(t) {
      return list.map((s) => {
        const k = Math.min(1, Math.max(0, (t - s.born) / s.life));
        const outer = s.reach * (1 - (1 - k) * (1 - k)); // grows fast, then eases
        return {
          x: s.x,
          y: s.y,
          angle: s.angle,
          inner: outer * 0.4,
          outer,
          alpha: 1 - k,
          color: s.color,
        };
      });
    },
    count() { return list.length; },
    stop() { stopped = true; },
  };
}

export function drawFireworks(ctx, w, h, sparks) {
  const unit = Math.min(w, h);
  ctx.lineCap = "round";
  ctx.lineWidth = Math.max(2, unit * 0.006);
  let lastCentre = null;
  for (const s of sparks) {
    const cx = s.x * w, cy = s.y * h;
    const ca = Math.cos(s.angle), sa = Math.sin(s.angle);
    ctx.globalAlpha = s.alpha;
    ctx.strokeStyle = s.color;
    ctx.beginPath();
    ctx.moveTo(cx + ca * s.inner * unit, cy + sa * s.inner * unit);
    ctx.lineTo(cx + ca * s.outer * unit, cy + sa * s.outer * unit);
    ctx.stroke();
    // One small dot at the centre of each burst (first stroke of the burst).
    if (lastCentre !== `${s.x},${s.y}`) {
      lastCentre = `${s.x},${s.y}`;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(cx, cy, ctx.lineWidth * 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}
