// garden/spring/icons.js — the garden's own icon set, after the solid glyphs of Metaphor's menus.
// ─────────────────────────────────────────────
// Patrik (2026-12-23): stylised icons in the manner of Metaphor instead of the generic line icons.
// Our own drawings, not copies: solid ink silhouettes on a 24 × 24 grid, cut with sharp tips and
// blade-like tapers (arrows are wedges, chevrons are arrowheads, the gear is the astrolabe's
// compass star), slanted bars where a line icon has straight ones, no round caps. Holes are cut
// with the even-odd rule, so one path per shape and one fill colour (currentColor).
//
// gardenIcon(name, className) → SVGElement (decorative: aria-hidden, not focusable).

const SVG_NS = 'http://www.w3.org/2000/svg';

/** A closed polygon from [x, y] pairs. */
const poly = points => `M${points.map(([x, y]) => `${round(x)} ${round(y)}`).join('L')}Z`;
const round = value => Math.round(value * 100) / 100;

/** An n-pointed star (outer and inner radius) round a centre, first tip straight up. */
function star(cx, cy, tips, outer, inner, turn = 0) {
  const points = [];
  for (let i = 0; i < tips * 2; i += 1) {
    const radius = i % 2 ? inner : outer;
    const angle = ((i * Math.PI) / tips) + turn - Math.PI / 2;
    points.push([cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)]);
  }
  return poly(points);
}

/** A circle as a path (two arcs), so it can cut a hole in the same path. */
const ring = (cx, cy, r) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`;

/** Separate blade rays round a centre (a sun's): each a thin wedge from r0 out to its tip at r1. */
function rays(cx, cy, count, r0, r1, half) {
  return Array.from({ length: count }, (_, i) => {
    const a = (i * 2 * Math.PI) / count - Math.PI / 2;
    const [ux, uy, nx, ny] = [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a)];
    return poly([[cx + ux * r0 + nx * half, cy + uy * r0 + ny * half], [cx + ux * r1, cy + uy * r1], [cx + ux * r0 - nx * half, cy + uy * r0 - ny * half]]);
  });
}

/** The crossed blades of the close glyph, scaled round (12, 12). */
function blades(scale = 1) {
  const s = ([x, y]) => [12 + (x - 12) * scale, 12 + (y - 12) * scale];
  return poly([[4, 2.5], [12, 9.6], [20, 2.5], [21.5, 4], [14.4, 12], [21.5, 20], [20, 21.5], [12, 14.4], [4, 21.5], [2.5, 20], [9.6, 12], [2.5, 4]].map(s));
}

export const GARDEN_ICONS = Object.freeze({
  // Back: a wedge head on a shaft that thins towards its tail.
  'arrow-left': [poly([[2.5, 12], [11, 4], [11, 9.4], [21.5, 10.9], [21.5, 13.1], [11, 14.6], [11, 20]])],
  'chevron-left': [poly([[16.5, 3], [6.5, 12], [16.5, 21], [11.6, 12]])],
  'chevron-right': [poly([[7.5, 3], [17.5, 12], [7.5, 21], [12.4, 12]])],
  'chevron-down': [poly([[3, 7.5], [12, 17.5], [21, 7.5], [12, 12.4]])],
  // Settings: the astrolabe's eight-pointed compass star with a round heart cut out.
  settings: [star(12, 12, 8, 11.5, 6.4, Math.PI / 8) + ring(12, 12, 2.9)],
  // Import a map: a wedge entering a page with one cut corner through a gap in its left edge.
  import: [
    poly([[8, 2], [16, 2], [21, 7], [21, 22], [8, 22], [8, 15.5], [10.6, 15.5], [10.6, 19.4], [18.4, 19.4], [18.4, 8.1], [14.9, 4.6], [10.6, 4.6], [10.6, 8.5], [8, 8.5]]),
    poly([[16.5, 12], [11.5, 8.6], [11.5, 10.6], [2, 11], [2, 13], [11.5, 13.4], [11.5, 15.4]]),
  ],
  // Download: a tray with one cut corner and an arrowhead coming down into it.
  download: [
    poly([[12, 16.5], [18.5, 9.4], [14.2, 9.4], [13.3, 1.5], [10.7, 1.5], [9.8, 9.4], [5.5, 9.4]]),
    poly([[2.5, 11.5], [5.6, 11.5], [5.6, 18.6], [18.4, 18.6], [18.4, 11.5], [21.5, 11.5], [21.5, 19.5], [19.5, 22], [2.5, 22]]),
  ],
  // Sign out: a door frame open on the right, a wedge leaving through it.
  'log-out': [
    poly([[2.5, 2.5], [12.5, 2.5], [12, 5.3], [5.4, 5.3], [5.4, 18.7], [12, 18.7], [12.5, 21.5], [2.5, 21.5]]),
    poly([[22.5, 12], [15.5, 5.5], [15.5, 9.6], [8.5, 10.6], [8.5, 13.4], [15.5, 14.4], [15.5, 18.5]]),
  ],
  // Look switch (theme.js): a sickle moon leads to the dark look, a sharp-rayed sun to the light one.
  moon: ['M15.5 2.2A10 10 0 1 0 21.8 16.2A8.2 8.2 0 0 1 15.5 2.2Z'],
  sun: [ring(12, 12, 4.4), ...rays(12, 12, 8, 6.6, 11.8, 1.5)],
  // Garden motion: two slanted bars; resume: a blade with a notched back.
  pause: [poly([[6, 3], [10.8, 3], [9.2, 21], [4.4, 21]]), poly([[15.2, 3], [20, 3], [18.4, 21], [13.6, 21]])],
  play: [poly([[5.5, 2.5], [21.5, 12], [5.5, 21.5], [8.6, 12]])],
  // Classic view: a calendar leaf with a solid header, two slanted rings and one marked day.
  calendar: [
    poly([[2.5, 4.5], [21.5, 4.5], [21.5, 21.5], [2.5, 21.5]])
      + poly([[5.2, 10], [18.8, 10], [18.8, 18.8], [5.2, 18.8]])
      + poly([[12, 11.4], [14.6, 14.4], [12, 17.4], [9.4, 14.4]]),
    poly([[6.6, 1.5], [9.2, 1.5], [8.7, 7.4], [6.1, 7.4]]),
    poly([[14.8, 1.5], [17.4, 1.5], [16.9, 7.4], [14.3, 7.4]]),
  ],
  // What's new: a four-pointed spark with a small one beside it.
  sparkle: [
    poly([[10.5, 2], [12.5, 10], [20.5, 12.5], [12.5, 15], [10.5, 23], [8.5, 15], [0.5, 12.5], [8.5, 10]]),
    poly([[19, 1], [20, 3.8], [23, 4.8], [20, 5.8], [19, 8.6], [18, 5.8], [15, 4.8], [18, 3.8]]),
  ],
  // Changelog: a page with a cut corner and three ruled lines.
  scroll: [
    poly([[4, 1.5], [15.5, 1.5], [20.5, 6.5], [20.5, 22.5], [4, 22.5]])
      + poly([[6.6, 4.2], [14.4, 4.2], [17.8, 7.6], [17.8, 19.8], [6.6, 19.8]]),
    poly([[8.8, 9], [15.6, 9], [15.3, 10.8], [8.5, 10.8]]),
    poly([[8.8, 12.6], [15.6, 12.6], [15.3, 14.4], [8.5, 14.4]]),
    poly([[8.8, 16.2], [13.2, 16.2], [12.9, 18], [8.5, 18]]),
  ],
  // Tips: an angular speech bubble with an "i" cut out of it.
  bubble: [
    poly([[2, 3], [22, 3], [22, 16.5], [11.5, 16.5], [5.5, 22], [6.6, 16.5], [2, 16.5]])
      + poly([[10.9, 5.4], [13.1, 5.4], [13.1, 7.6], [10.9, 7.6]])
      + poly([[10.9, 9.2], [13.1, 9.2], [12.8, 14.2], [11.2, 14.2]]),
  ],
  // Vibration: a phone with its screen cut out between two arrowhead buzz marks.
  vibrate: [
    poly([[7.2, 1.5], [16.8, 1.5], [16.8, 22.5], [7.2, 22.5]]) + poly([[9.2, 4.2], [14.8, 4.2], [14.8, 17.6], [9.2, 17.6]]),
    poly([[4.4, 6.5], [5.8, 6.5], [3.6, 12], [5.8, 17.5], [4.4, 17.5], [1.8, 12]]),
    poly([[19.6, 6.5], [18.2, 6.5], [20.4, 12], [18.2, 17.5], [19.6, 17.5], [22.2, 12]]),
  ],
  // Day page and dialogs.
  x: [blades()],
  clock: [
    ring(12, 12, 10.5) + ring(12, 12, 7.9),
    poly([[11, 5.2], [13, 5.2], [12.6, 12.6], [11.4, 12.6]]),
    poly([[11.5, 11.1], [17.6, 14.6], [16.9, 15.8], [11.2, 13]]),
  ],
  pencil: [poly([[17, 2.6], [21.4, 7], [19.4, 9], [15, 4.6]]), poly([[13.9, 5.7], [18.3, 10.1], [8, 20.4], [1.8, 22.2], [3.6, 16]])],
  archive: [
    poly([[1.8, 3], [22.2, 3], [21.7, 8], [2.3, 8]]),
    poly([[3.5, 9.6], [20.5, 9.6], [19.5, 21.8], [4.5, 21.8]]) + poly([[9.4, 12.2], [14.6, 12.2], [14.3, 14.2], [9.7, 14.2]]),
  ],
  trash: [
    poly([[2, 5], [22, 5], [21.6, 7.3], [2.4, 7.3]]),
    poly([[8.8, 1.8], [15.2, 1.8], [15.7, 4.2], [8.3, 4.2]]),
    poly([[4.4, 8.8], [19.6, 8.8], [18.1, 22.2], [5.9, 22.2]])
      + poly([[8.8, 11.4], [10.6, 11.4], [10.4, 19.4], [9.1, 19.4]])
      + poly([[13.4, 11.4], [15.2, 11.4], [14.9, 19.4], [13.6, 19.4]]),
  ],
  // New map: two crossed blades, the upright one slanted like the set's bars.
  plus: [poly([[11.2, 2], [14.2, 2], [13, 22], [10, 22]]) + poly([[2, 10.4], [22, 10.9], [22, 13.6], [2, 13.1]])],
  // Open: one gerbera petal, a long blade with a pointed tip and a notch at its root.
  petal: [poly([[12, 1.5], [15.6, 7], [16.4, 13.5], [14.6, 19.5], [12, 22.5], [9.4, 19.5], [7.6, 13.5], [8.4, 7]]) + poly([[12, 6], [12.9, 13], [12, 19], [11.1, 13]])],
  'octagon-x': [poly([[7.8, 1.5], [16.2, 1.5], [22.5, 7.8], [22.5, 16.2], [16.2, 22.5], [7.8, 22.5], [1.5, 16.2], [1.5, 7.8]]) + blades(0.5)],
});

export function gardenIcon(name, className) {
  const node = document.createElementNS(SVG_NS, 'svg');
  node.setAttribute('viewBox', '0 0 24 24');
  node.setAttribute('fill', 'currentColor');
  node.setAttribute('fill-rule', 'evenodd');
  node.setAttribute('aria-hidden', 'true');
  node.setAttribute('focusable', 'false');
  if (className) node.setAttribute('class', className);
  for (const d of GARDEN_ICONS[name]) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    node.append(path);
  }
  return node;
}
