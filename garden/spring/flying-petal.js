// garden/spring/flying-petal.js — the torn-off petal in flight between the open flower and the parchment.
// ─────────────────────────────────────────────
// It travels on an arc (up and over), turning upright, shedding a short trail of paint flecks.
// A fixed-position copy: keyframes at 0 / .16 / .6 / 1, 720 ms forwards, 580 ms back.
// Under reduced motion the stage skips flights; if asked anyway, onDone fires at once.

import { prefersReducedMotion } from './motion.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const PETAL_D = 'M 0 -2 C 11 -30, 12 -78, 8 -96 L 3 -100 L 0 -97 L -3 -100 L -8 -96 C -12 -78, -11 -30, 0 -2 Z';
const FLIGHT_EASE = 'cubic-bezier(.45,0,.2,1)';
const INK = '#17131c';

const centre = r => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });

function svg(tag, attrs) {
  const node = document.createElementNS(SVG_NS, tag);
  Object.entries(attrs || {}).forEach(([k, v]) => node.setAttribute(k, v));
  return node;
}

function buildPetal(id, color) {
  const root = svg('svg', { viewBox: '-12 -100 24 100', preserveAspectRatio: 'none', class: 'gs-flight-svg' });
  const defs = svg('defs');
  const gradient = svg('linearGradient', { id: `fly-${id}`, x1: '0', y1: '1', x2: '0', y2: '0' });
  gradient.append(svg('stop', { offset: '0%', 'stop-color': color }), svg('stop', { offset: '100%', 'stop-color': '#fffdf8' }));
  defs.append(gradient);
  root.append(defs, svg('path', {
    d: PETAL_D, fill: `url(#fly-${id})`, stroke: INK, 'stroke-width': '1.1', 'vector-effect': 'non-scaling-stroke',
  }));
  return root;
}

/** Keyframes of the arc: position, tilt and scale at offsets 0 / .16 / .6 / 1. */
function arcFrames(flight) {
  const a = centre(flight.from);
  const b = centre(flight.to);
  const len = Math.max(24, Math.hypot(flight.from.width, flight.from.height));
  const toLen = Math.max(24, Math.hypot(flight.to.width, flight.to.height) * 0.9);
  const fromRot = flight.from.rotate ?? 0;
  const toRot = flight.to.rotate ?? -18;
  // Arc apex: above both ends, pulled towards the destination.
  const apex = {
    x: a.x + (b.x - a.x) * 0.55,
    y: Math.max(96, Math.min(a.y, b.y) - Math.max(90, Math.abs(b.x - a.x) * 0.22)),
  };
  const s0 = 1;
  const s2 = toLen / len;
  const xs = [a.x, a.x + (apex.x - a.x) * 0.25, apex.x, b.x];
  const ys = [a.y, a.y - 26, apex.y, b.y];
  const rs = [fromRot, fromRot + (flight.direction === 1 ? -14 : 14), (fromRot + toRot) / 2 - 30, toRot];
  const ss = [s0, s0 * 1.08, (s0 + s2) / 2 + 0.15, s2];
  const times = [0, 0.16, 0.6, 1];
  const frames = times.map((offset, i) => ({
    offset,
    transform: `translate(${xs[i]}px, ${ys[i]}px) scale(${ss[i]}) rotate(${rs[i]}deg)`,
    opacity: 1,
    // One cubic-bezier applies to every interval, like the prototype's single `ease`.
    ...(i < 3 ? { easing: FLIGHT_EASE } : {}),
  }));
  return { frames, len, start: frames[0].transform };
}

function addFlecks(el, color, duration) {
  [0, 1, 2].forEach(i => {
    const fleck = document.createElement('span');
    fleck.className = 'gs-flight-fleck';
    fleck.style.backgroundColor = i === 1 ? INK : color;
    el.append(fleck);
    const timing = { duration: duration * 0.9, delay: 80 + i * 70, easing: 'ease-out', fill: 'both' };
    // Opacity has three keyframes, each interval eased; the drift has two.
    fleck.animate(
      [{ opacity: 0, easing: 'ease-out' }, { opacity: 0.9, offset: 0.5, easing: 'ease-out' }, { opacity: 0 }],
      { ...timing, easing: 'linear' },
    );
    fleck.animate(
      [{ translate: '0px 0px' }, { translate: `${(i - 1) * 14}px ${18 + i * 10}px` }],
      timing,
    );
  });
}

/**
 * `flight` = { id, dateKey, from: Rect, to: Rect, direction: 1 | -1 } (Rect has x, y, width, height, rotate?).
 * Returns { el }; `onDone` fires when the flight has finished. The caller removes `el`.
 */
export function createFlyingPetal({ flight, color, onDone }) {
  const { frames, len, start } = arcFrames(flight);
  const width = Math.max(10, len * 0.2);
  const duration = flight.direction === 1 ? 720 : 580;

  const el = document.createElement('div');
  el.className = 'gs-flight';
  el.setAttribute('aria-hidden', 'true');
  el.style.width = `${width}px`;
  el.style.height = `${len}px`;
  el.style.marginLeft = `${-width / 2}px`;
  el.style.marginTop = `${-len / 2}px`;
  el.style.transform = start;
  el.append(buildPetal(flight.id, color));

  const finish = () => { if (onDone) onDone(); };
  if (prefersReducedMotion() || typeof el.animate !== 'function') {
    queueMicrotask(finish);
    return { el };
  }
  addFlecks(el, color, duration);
  const animation = el.animate(frames, { duration, easing: 'linear', fill: 'both' });
  animation.finished.then(finish, () => {});
  return { el };
}
