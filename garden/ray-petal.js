// garden/ray-petal.js — the one petal shape of Variant D. Pure.
// ─────────────────────────────────────────────
// A ray petal: narrow at the base, widest around three fifths of its length, then tapering to a
// softly pointed tip (a lancet). The big day petal, the day petals of the flower and the garden heads and
// the inner rays of the flower heart all draw this one outline, at their own size.

const n = value => Math.round(value * 10) / 10;

/**
 * The outline of a ray petal `length` long and `half` wide on each side of its middle line.
 * `start` is where the base sits along the line, `cross` shifts the middle line sideways;
 * `axis` is 'up' (base at the origin side, tip towards -y) or 'right' (tip towards +x).
 */
export function rayPetalPath({ length, half, start = 0, cross = 0, axis = 'up' }) {
  const point = (along, across) => (axis === 'right'
    ? `${n(start + along)} ${n(cross + across)}`
    : `${n(cross + across)} ${n(-(start + along))}`);
  const L = length;
  const side = sign => [
    `${point(L * 0.16, sign * half * 0.22)} ${point(L * 0.36, sign * half)} ${point(L * 0.62, sign * half)}`,
    `${point(L * 0.82, sign * half)} ${point(L * 0.94, sign * half * 0.5)} ${point(L, sign * half * 0.1)}`,
  ];
  const up = side(-1);
  // Back along the other side: the same curves reversed.
  const back = `C${point(L * 0.94, half * 0.5)} ${point(L * 0.82, half)} ${point(L * 0.62, half)}`
    + `C${point(L * 0.36, half)} ${point(L * 0.16, half * 0.22)} ${point(0, 0)}Z`;
  return `M${point(0, 0)}C${up[0]}C${up[1]}L${point(L, half * 0.1)}${back}`;
}
