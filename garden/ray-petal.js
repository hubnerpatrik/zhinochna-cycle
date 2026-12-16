// garden/ray-petal.js — the one petal shape of Variant D. Pure.
// ─────────────────────────────────────────────
// A ray petal: a short narrow base, sides nearly parallel, a softly rounded tip with
// a slight notch. The big day petal, the day petals of the flower and the garden heads, and
// the inner rays of the flower heart all draw this one outline, at their own size.

const n = value => Math.round(value * 10) / 10;

/**
 * The outline of a ray petal `length` long and `half` wide on each side of its middle line.
 * `start` is where the base sits along the line, `cross` shifts the middle line sideways;
 * `axis` is 'up' (base at the origin side, tip towards -y) or 'right' (tip towards +x).
 */
export function rayPetalPath({ length, half, start = 0, cross = 0, axis = 'up' }) {
  const tip = half * 1.3;
  const notch = Math.min(half * 0.28, 8);
  const point = (along, across) => (axis === 'right'
    ? `${n(start + along)} ${n(cross + across)}`
    : `${n(cross + across)} ${n(-(start + along))}`);
  const side = sign => [
    `${point(length * 0.07, sign * half * 0.6)} ${point(length * 0.14, sign * half)} ${point(length * 0.3, sign * half)}`,
    `${point(length - tip, sign * half)}`,
    `${point(length - tip * 0.3, sign * half)} ${point(length, sign * half * 0.55)} ${point(length, sign * half * 0.12)}`,
  ];
  const up = side(-1);
  return `M${point(0, 0)}C${up[0]}L${up[1]}C${up[2]}L${point(length - notch, 0)}`
    + `L${point(length, half * 0.12)}C${point(length, half * 0.55)} ${point(length - tip * 0.3, half)} ${point(length - tip, half)}`
    + `L${point(length * 0.3, half)}C${point(length * 0.14, half)} ${point(length * 0.07, half * 0.6)} ${point(0, 0)}Z`;
}
