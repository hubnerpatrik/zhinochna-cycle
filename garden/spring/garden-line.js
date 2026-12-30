// garden/spring/garden-line.js — pure geometry of the garden strand (ported 1:1 from garden-scene.tsx).
// ─────────────────────────────────────────────
// One long diagonal strand; the focused month sits at a fixed anchor and every other month
// stands on its node at a distance table (index = |t|). No DOM here, so it is unit-tested.

/** How far the strand recedes while the bloom / day page is in front. */
export const DIM_SCALE = 0.9;
export const DIM_SHIFT = -0.06;
/** A closed bud draws small inside its box, so bud boxes are enlarged (buds never morph). */
export const BUD_BOOST = 1.6;

export const f1 = n => n.toFixed(1);

/** Opacity of a head by its distance from the focused one. */
export const depthOpacity = tIdx => (tIdx === 0 ? 1 : Math.max(0.42, 1 - Math.abs(tIdx) * 0.13));
/**
 * Head opacity, also while the bloom / day page is in front: an open flower at 0.4 still reads as
 * a full coloured flower behind the month flower, so it goes down to 0.2 (and drops its marks);
 * the new-map plus has no business next to an open map, so it fades out completely.
 */
export function headOpacity(tIdx, { dimmed, isAdd }) {
  if (!dimmed) return depthOpacity(tIdx);
  return isAdd ? 0 : 0.2;
}

/** Per-viewport layout: anchor of the focused node, slope, head size and the |t| tables. */
export function lineLayout({ width: W, height: H, compact }) {
  if (compact) {
    const anchor = { x: W * 0.42, y: H * 0.668 };
    const slope = 0.6;
    return {
      anchor,
      slope,
      angleDeg: (Math.atan(slope) * 180) / Math.PI,
      base: Math.min(W * 0.86, H * 0.42),
      k: [1, 0.55, 0.36, 0.25, 0.2],
      right: { dx: [0, 0.43, 0.7, 0.92, 1.1], hx: [0.09, 0.22, 0.2, 0.2], hy: [-0.6, -0.92, -1.1, -1.2] },
      left: { dx: [0, -0.33, -0.56, -0.76], hx: [0.09, -0.12, -0.1, -0.1], hy: [-0.6, -1.12, -1.2, -1.2] },
    };
  }
  // Designed on 1440×900: the strand runs from the bottom-left corner to the top-right one;
  // the focused head (≈ 44 vh of drawn flower) leans right of its node, clear of the caption.
  const anchor = { x: W * 0.34, y: H * 0.71 };
  const slope = (H * 0.45) / (W * 0.66);
  return {
    anchor,
    slope,
    angleDeg: (Math.atan(slope) * 180) / Math.PI,
    base: Math.min(H * 0.51, W * 0.33),
    k: [1, 0.64, 0.4, 0.25, 0.21, 0.18, 0.16],
    right: {
      dx: [0, 0.257, 0.396, 0.493, 0.563, 0.625, 0.68],
      hx: [0.27, 0.14, 0.11, 0.08, 0.06, 0.05],
      hy: [-0.52, -0.62, -0.88, -1.15, -1.3, -1.35, -1.4],
    },
    left: {
      dx: [0, -0.181, -0.3, -0.39, -0.46, -0.52],
      hx: [0.27, 0.24, 0.27, 0.25, 0.2],
      hy: [-0.52, -1.06, -1.16, -1.2, -1.2],
    },
  };
}

/** Table lookup; values past the end continue by the last step. */
export function pick(arr, i) {
  if (i < arr.length) return arr[i];
  const last = arr[arr.length - 1];
  const step = arr.length > 1 ? last - arr[arr.length - 2] : 0;
  return last + step * (i - arr.length + 1);
}

/** Node, head size, stem height and lean of the month at distance t from the focus. */
export function geomAt(t, L, vp) {
  const n = Math.abs(t);
  const side = t < 0 ? L.left : L.right;
  const k = Math.max(0.12, n < L.k.length ? L.k[n] : L.k[L.k.length - 1]);
  const size = L.base * k;
  const x = L.anchor.x + pick(side.dx, n) * vp.width;
  const hx = n < side.hx.length ? side.hx[n] : side.hx[side.hx.length - 1];
  const hy = n < side.hy.length ? side.hy[n] : side.hy[side.hy.length - 1];
  return {
    node: { x, y: L.anchor.y - (x - L.anchor.x) * L.slope },
    size,
    stemH: -hy * size,
    lean: hx * size,
    k,
  };
}

/** The same mapping as the receding decor layer (scale about the screen centre, shift left). */
export function dimPoint(p, vp, dimmed) {
  if (!dimmed) return p;
  const cx = vp.width / 2;
  const cy = vp.height / 2;
  return { x: cx + (p.x - cx) * DIM_SCALE + DIM_SHIFT * vp.width, y: cy + (p.y - cy) * DIM_SCALE };
}

/** Square box { left, top, width, height, opacity } of a head. */
export function headBox(g, vp, dimmed, opacity, lift = 0, bud = false) {
  const s = (dimmed ? DIM_SCALE : 1) * (bud ? BUD_BOOST : 1);
  const c = dimPoint({ x: g.node.x + g.lean, y: g.node.y - g.stemH - lift }, vp, dimmed);
  return { left: c.x - (g.size * s) / 2, top: c.y - (g.size * s) / 2, width: g.size * s, height: g.size * s, opacity };
}

/** Centre of the focused head at rest (the point the garden's backdrop ring frames). */
export function focusHeadCentre(vp) {
  const box = headBox(geomAt(0, lineLayout(vp), vp), vp, false, 1);
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
}

export function monthSeed(monthKey) {
  const [y, m] = monthKey.split('-').map(Number);
  return y * 12 + m;
}

export function bezierAt(s, u) {
  const v = 1 - u;
  const a = v * v * v;
  const b = 3 * v * v * u;
  const c = 3 * v * u * u;
  const d = u * u * u;
  return { x: a * s.p0.x + b * s.c1.x + c * s.c2.x + d * s.p3.x, y: a * s.p0.y + b * s.c1.y + c * s.c2.y + d * s.p3.y };
}

export function leafPath(base, angleDeg, length) {
  const r = (angleDeg * Math.PI) / 180;
  const ux = Math.cos(r);
  const uy = Math.sin(r);
  const tip = { x: base.x + ux * length, y: base.y + uy * length };
  const mid = { x: base.x + ux * length * 0.5, y: base.y + uy * length * 0.5 };
  const w = length * 0.34;
  return `M ${f1(base.x)} ${f1(base.y)} Q ${f1(mid.x - uy * w)} ${f1(mid.y + ux * w)}, ${f1(tip.x)} ${f1(tip.y)} Q ${f1(mid.x + uy * w * 0.6)} ${f1(mid.y - ux * w * 0.6)}, ${f1(base.x)} ${f1(base.y)} Z`;
}

export function tornEnd(p, w) {
  return [
    `M ${f1(p.x - w)} ${f1(p.y + 4)}`,
    `L ${f1(p.x - w * 0.8)} ${f1(p.y - w * 0.9)}`,
    `L ${f1(p.x - w * 0.25)} ${f1(p.y + w * 0.1)}`,
    `L ${f1(p.x + w * 0.1)} ${f1(p.y - w * 1.5)}`,
    `L ${f1(p.x + w * 0.5)} ${f1(p.y - w * 0.2)}`,
    `L ${f1(p.x + w)} ${f1(p.y - w * 0.8)}`,
    `L ${f1(p.x + w)} ${f1(p.y + 4)}`,
    'Z',
  ].join(' ');
}

/** One long sine strand in the strand's own frame (x along the line), cubic half-waves. */
export function helixPath(from, to, period, amp) {
  const half = period / 2;
  const n = Math.ceil((to - from) / half);
  let d = `M ${f1(from)} 0`;
  for (let i = 0; i < n; i++) {
    const x0 = from + i * half;
    const s = i % 2 === 0 ? -1 : 1;
    d += ` C ${f1(x0 + half * 0.36)} ${f1(s * amp * 1.33)}, ${f1(x0 + half * 0.64)} ${f1(s * amp * 1.33)}, ${f1(x0 + half)} 0`;
  }
  return d;
}

/** Stem Bézier of a month plus the leaf and tear positions along it. */
export function stalkShape(g, seed) {
  const h = g.stemH;
  const bow = (seed % 2 === 0 ? 1 : -1) * h * 0.08;
  const shape = {
    p0: { x: 0, y: 0 },
    c1: { x: bow, y: -h * 0.36 },
    c2: { x: g.lean + bow * 0.5, y: -h * 0.7 },
    p3: { x: g.lean, y: -h },
  };
  const d = `M 0 0 C ${f1(shape.c1.x)} ${f1(shape.c1.y)}, ${f1(shape.c2.x)} ${f1(shape.c2.y)}, ${f1(shape.p3.x)} ${f1(shape.p3.y)}`;
  const width = 1.8 + 4 * g.k;
  // Leaves grow on the part of the stem the head does not cover.
  const stemLen = Math.hypot(g.lean, h);
  const shown = Math.min(1, Math.max(0.22, 1 - (g.size * 0.4) / stemLen));
  const leafLen = Math.max(26, Math.min(g.size * 0.2, 86));
  const side = seed % 2 === 0 ? 1 : -1;
  const leaves = [
    leafPath(bezierAt(shape, shown * 0.38), side > 0 ? -24 : -156, leafLen),
    leafPath(bezierAt(shape, shown * 0.72), side > 0 ? -150 : -30, leafLen * 0.8),
  ];
  const tearAt = 0.58;
  const tear = bezierAt(shape, tearAt);
  return { d, width, leaves, tearAt, tear };
}
