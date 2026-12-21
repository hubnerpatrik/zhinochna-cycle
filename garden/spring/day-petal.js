// garden/spring/day-petal.js — the resting petal and the specimen pieces of the day page.
// ─────────────────────────────────────────────
// RestingPetal: the same shape, size, colouring and −18° tilt as the petal in flight, so the
// hand-off is seamless; then the day's marks (as on the flower) are inked onto it.

import { SPRING_SNAP, REDUCED, EASE_OUT, animateTo, prefersReducedMotion, setTo, tween } from './motion.js';
import { DATA_COLORS, INK, SNOW } from './palette.js';
import { h, nextId, svg } from './day-dom.js';

const PETAL_D = 'M 0 -2 C 11 -30, 12 -78, 8 -96 L 3 -100 L 0 -97 L -3 -100 L -8 -96 C -12 -78, -11 -30, 0 -2 Z';

const drop = y => `M 0 ${y - 7} C 4 ${y - 2}, 4.8 ${y + 1.2}, 0 ${y + 4} C -4.8 ${y + 1.2}, -4 ${y - 2}, 0 ${y - 7} Z`;
const star = (y, r) => `M 0 ${y - r} L ${r * 0.26} ${y - r * 0.26} L ${r} ${y} L ${r * 0.26} ${y + r * 0.26} L 0 ${y + r} L ${-r * 0.26} ${y + r * 0.26} L ${-r} ${y} L ${-r * 0.26} ${y - r * 0.26} Z`;

/** Order in which marks sit in the drawing (later ones paint over earlier ones). */
const WASH_KEYS = ['blood', 'fertile', 'spot'];
const INK_KEYS = ['drop', 'temp', 'peak', 'today'];

function linearGradient(id, stops) {
  const gradient = svg('linearGradient', { id, x1: '0', y1: '1', x2: '0', y2: '0' });
  stops.forEach(([offset, color]) => gradient.append(svg('stop', { offset, 'stop-color': color })));
  return gradient;
}

function setSize(root, length) {
  const width = Math.max(10, length * 0.2);
  root.style.width = `${width}px`;
  root.style.height = `${length}px`;
  root.style.marginLeft = `${-width / 2}px`;
  root.style.marginTop = `${-length / 2}px`;
}

function strokeAttrs(node, attrs) {
  Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, String(value)));
  return node;
}

/** Marks as { blood, spot, temp, fertile, peak, today } booleans. */
export function createRestingPetal({ color, length, marks }) {
  const uid = nextId('gs-petal');
  const reduced = prefersReducedMotion();
  const root = svg('svg', {
    viewBox: '-12 -100 24 100', preserveAspectRatio: 'none', 'aria-hidden': 'true', focusable: 'false', class: 'gs-day-petal',
  });
  const baseStops = linearGradient(`${uid}-base`, [['0%', color], ['100%', SNOW]]);
  const defs = svg('defs', null, [
    baseStops,
    linearGradient(`${uid}-blood`, [['0%', DATA_COLORS.menstruation], ['62%', DATA_COLORS.menstruation], ['100%', DATA_COLORS.menstruationLight]]),
    svg('pattern', { id: `${uid}-hatch`, width: '3.2', height: '3.2', patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(38)' }, [
      svg('line', { x1: '0.8', y1: '0', x2: '0.8', y2: '3.2', stroke: DATA_COLORS.fertile, 'stroke-width': '0.75' }),
    ]),
  ]);
  const base = strokeAttrs(svg('path', { d: PETAL_D, fill: `url(#${uid}-base)` }), { stroke: INK, 'stroke-width': '1.1', 'vector-effect': 'non-scaling-stroke' });
  const vein = svg('line', {
    x1: '0', y1: '-4', x2: '0', y2: '-88', 'stroke-opacity': '0.4', 'stroke-width': '0.8', 'vector-effect': 'non-scaling-stroke',
  });
  // Marks are drawn in square units (the petal box is stretched 1.2× in height).
  const group = svg('g', { transform: 'scale(0.8333 1)' });
  root.append(defs, base, vein, group);

  const mounted = {}; // key → element
  const builders = {
    blood: () => strokeAttrs(svg('path', { d: PETAL_D, fill: `url(#${uid}-blood)` }), { stroke: INK, 'stroke-width': '1.1', 'vector-effect': 'non-scaling-stroke' }),
    fertile: () => svg('path', { d: PETAL_D, fill: `url(#${uid}-hatch)` }),
    spot: () => strokeAttrs(svg('path', { d: PETAL_D, fill: 'none' }), {
      stroke: DATA_COLORS.spotting, 'stroke-width': '2.6', 'stroke-dasharray': '0.1 6', 'stroke-linecap': 'round', 'vector-effect': 'non-scaling-stroke',
    }),
    drop: () => svg('path', { d: drop(-80), fill: SNOW, 'vector-effect': 'non-scaling-stroke' }),
    temp: () => svg('g', null, [
      strokeAttrs(svg('circle', { cx: '0', cy: '-62', r: '4.4', fill: 'none' }), { stroke: SNOW, 'stroke-width': '3.6', 'vector-effect': 'non-scaling-stroke' }),
      strokeAttrs(svg('circle', { cx: '0', cy: '-62', r: '4.4', fill: 'none' }), { stroke: DATA_COLORS.temp, 'stroke-width': '2', 'vector-effect': 'non-scaling-stroke' }),
    ]),
    peak: () => strokeAttrs(svg('path', { d: star(-44, 7), fill: DATA_COLORS.peak }), {
      stroke: SNOW, 'stroke-width': '1.2', 'stroke-linejoin': 'round', 'paint-order': 'stroke', 'vector-effect': 'non-scaling-stroke',
    }),
    today: () => svg('g', null, [
      strokeAttrs(svg('circle', { cx: '0', cy: '-109', r: '3.2', fill: SNOW }), { stroke: INK, 'stroke-width': '1.4', 'vector-effect': 'non-scaling-stroke' }),
      svg('circle', { cx: '0', cy: '-109', r: '1.2', fill: INK }),
      strokeAttrs(svg('circle', { cx: '0', cy: '-109', r: '6', fill: 'none' }), { stroke: INK, 'stroke-width': '1', 'vector-effect': 'non-scaling-stroke' }),
    ]),
  };

  function wantedKeys(m) {
    return {
      blood: m.blood, fertile: m.fertile, spot: m.spot,
      drop: m.blood || m.spot, temp: m.temp, peak: m.peak, today: m.today,
    };
  }

  /** Places `node` before the next mounted sibling in drawing order. */
  function place(key, node) {
    const washing = WASH_KEYS.includes(key);
    const order = washing ? WASH_KEYS : INK_KEYS;
    const parent = washing ? root : group;
    const later = order.slice(order.indexOf(key) + 1).map(k => mounted[k]).find(Boolean);
    parent.insertBefore(node, later || (washing ? vein : null));
  }

  function animateIn(key, node) {
    if (WASH_KEYS.includes(key)) {
      setTo(node, { opacity: 0 });
      animateTo(node, { opacity: 1 }, reduced ? REDUCED : tween(350, EASE_OUT));
      return;
    }
    const i = INK_KEYS.indexOf(key);
    if (reduced) {
      setTo(node, { opacity: 0 });
      animateTo(node, { opacity: 1 }, REDUCED);
    } else {
      setTo(node, { opacity: 0, scale: 0.2 });
      animateTo(node, { opacity: 1, scale: 1 }, SPRING_SNAP, { delay: 100 + i * 90 });
    }
  }

  function restyleDrop(m) {
    const node = mounted.drop;
    if (!node) return;
    const spotOnly = m.spot && !m.blood;
    node.setAttribute('fill-opacity', spotOnly ? '0.9' : '1');
    node.setAttribute('stroke', m.blood ? INK : DATA_COLORS.spotting);
    node.setAttribute('stroke-opacity', m.blood ? '0.55' : '1');
    node.setAttribute('stroke-width', m.blood ? '0.8' : '1.5');
  }

  function update(next = {}) {
    if (next.color !== undefined) {
      color = next.color;
      baseStops.firstElementChild.setAttribute('stop-color', color);
    }
    if (next.length !== undefined) { length = next.length; setSize(root, length); }
    if (next.marks) {
      const m = next.marks;
      vein.setAttribute('stroke', m.blood ? SNOW : INK);
      const wanted = wantedKeys(m);
      [...WASH_KEYS, ...INK_KEYS].forEach(key => {
        if (wanted[key] && !mounted[key]) {
          const node = builders[key]();
          node.classList.add('gs-day-mark');
          mounted[key] = node;
          place(key, node);
          animateIn(key, node);
        } else if (!wanted[key] && mounted[key]) {
          mounted[key].remove();
          delete mounted[key];
        }
      });
      restyleDrop(m);
    }
  }

  setSize(root, length);
  update({ marks });
  return { el: root, update };
}

/** A strip of semi-transparent tape with torn ends, pinning the specimen. `tilt` in degrees. */
export function createTape({ tone = 'mustard', tilt }) {
  const el = h('span', `gs-day-tape gs-day-tape--${tone}`, { 'aria-hidden': 'true' });
  setTo(el, { rotate: tilt });
  return el;
}

/** Thin compass ring with ticks around the emblem slot. */
export function createEmblemRing() {
  const root = svg('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true', focusable: 'false', class: 'gs-day-emblem-ring' });
  const lines = svg('g', { fill: 'none', stroke: 'currentColor' }, [
    svg('circle', { cx: '50', cy: '50', r: '48', 'stroke-width': '1.2' }),
    svg('circle', { cx: '50', cy: '50', r: '40', 'stroke-width': '0.6', 'stroke-dasharray': '1.5 3' }),
  ]);
  for (let i = 0; i < 24; i += 1) {
    const a = (i * 15 * Math.PI) / 180;
    const r1 = i % 6 === 0 ? 41 : 44;
    lines.append(svg('line', {
      x1: 50 + Math.cos(a) * r1, y1: 50 + Math.sin(a) * r1,
      x2: 50 + Math.cos(a) * 48, y2: 50 + Math.sin(a) * 48,
      'stroke-width': i % 6 === 0 ? 1.2 : 0.6,
    }));
  }
  lines.append(svg('path', { d: 'M-14 50 H 114 M 50 -14 V 114', 'stroke-width': '0.5' }));
  const diamonds = svg('g', { fill: 'currentColor' }, [
    svg('rect', { x: '47.5', y: '-17.5', width: '5', height: '5', transform: 'rotate(45 50 -15)' }),
    svg('rect', { x: '111.5', y: '47.5', width: '5', height: '5', transform: 'rotate(45 114 50)' }),
  ]);
  root.append(lines, diamonds);
  return root;
}
