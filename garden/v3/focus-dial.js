// garden/v3/focus-dial.js — the garden's focus dial and its month-by-month wheel. Pure.
// ─────────────────────────────────────────────
// Behind the focused garden head stand two thin halo rings, the outer one with a tick
// scale: decoration only, it marks which month the garden is showing. The wheel moves the
// garden one whole month per gesture, so a fast spin or a trackpad fling never skips months.

const fixed = value => value.toFixed(1);

/** The dial behind the head at `pose` (gardenPose), `unit` = unitOf, as SVG markup. */
export function dialMarkup(pose, unit) {
  const x = pose.x;
  const y = pose.y;
  const reach = pose.s * 100 * 1.2 + 12 * unit;
  const inner = reach - 26 * unit;
  const outer = reach + 20 * unit;
  const ticks = [];
  // every 6°, longer every 30°
  for (let degrees = 0; degrees < 360; degrees += 6) {
    const a = (degrees * Math.PI) / 180;
    const to = outer + (degrees % 30 === 0 ? 8 : 4) * unit;
    ticks.push(`M${fixed(x + Math.cos(a) * outer)},${fixed(y + Math.sin(a) * outer)}L${fixed(x + Math.cos(a) * to)},${fixed(y + Math.sin(a) * to)}`);
  }
  return `<g class="v3-dial-g"><circle class="v3-dial" cx="${fixed(x)}" cy="${fixed(y)}" r="${fixed(inner)}"/>`
    + `<circle class="v3-dial" cx="${fixed(x)}" cy="${fixed(y)}" r="${fixed(outer)}"/><path class="v3-dial-ticks" d="${ticks.join('')}"/></g>`;
}

/**
 * A wheel gate: feed it each wheel delta with its time; it answers +1 (back in time), −1
 * (forward) or 0. One gesture moves one month: after a step it waits for the wheel to rest
 * `quiet` ms, so a quick spin or a trackpad fling with its momentum counts once.
 */
export function createMonthGate({ step = 55, quiet = 160 } = {}) {
  let sum = 0;
  let last = -Infinity;
  let locked = false;
  return (delta, now) => {
    if (now - last > quiet) { locked = false; sum = 0; }
    last = now;
    if (locked) return 0;
    sum += delta;
    if (Math.abs(sum) < step) return 0;
    locked = true;
    const direction = Math.sign(sum);
    sum = 0;
    return direction;
  };
}
