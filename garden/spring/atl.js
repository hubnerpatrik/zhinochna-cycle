// garden/spring/atl.js — graphic language of the spring garden.
// ─────────────────────────────────────────────
//   ScatterText   – word whose letters fly apart on exit and snap together on entry
//   BrushStroke   – dry-brush highlight that is drawn left → right behind a selected item
//   PaintBlot     – big torn paint blot with splatter (background colour fields, splashes)
//   SkewTag       – slanted caption plate with tracked capitals
//   CounterPlate  – white plate with a tiny caps label and a big Didone number
//   CompassLines  – fine construction circles, ticks and rules (Renaissance study sheet)
//   GardenDefs    – shared SVG defs (grain pattern, rough-edge filter); mount once
// Every factory returns { el, update(partialProps), leave?() → Promise }; the caller removes `el`.

import { t } from '../../i18n.js';
import { EASE_OUT, EASE_SLASH, SPRING_SCATTER, animateTo, prefersReducedMotion, setTo, tween } from './motion.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

// Baked dry-brush body for the paint blots (scripts/make-textures.py). A plain image pattern:
// the live noise filter it replaces was re-rasterised whenever a blot scaled.
const PAINT_TEXTURE = new URL('../../styles/spring/textures/paint.webp', import.meta.url).href;

// ── seeded randomness (stable between renders) ─────────────────────────────

/** The prototype's own generator, so seeded layouts stay identical. */
export function rng(seed) {
  let s = (seed * 9301 + 49297) % 233280 || 1;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

// ── small DOM helpers ──────────────────────────────────────────────────────

const cn = (...parts) => parts.filter(Boolean).join(' ');

function html(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function svgEl(tag, attrs = {}, className) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (value !== undefined && value !== null) el.setAttribute(name, String(value));
  }
  if (className) el.setAttribute('class', className);
  return el;
}

/** Puts a string, number or Node into `host` (replacing what was there). */
function fill(host, content) {
  if (content instanceof Node) host.replaceChildren(content);
  else host.textContent = content === undefined || content === null ? '' : String(content);
}

/** `style` prop: assigned to el.style (clears nothing already set by the component). */
function applyStyle(el, style) {
  if (style) Object.assign(el.style, style);
}

function setClass(el, className) {
  if (el instanceof SVGElement) el.setAttribute('class', className);
  else el.className = className;
}

const finished = animation => (animation ? animation.finished.catch(() => {}) : Promise.resolve());

// ── type ───────────────────────────────────────────────────────────────────

/**
 * Text for the Metaphor caps style: every word keeps its first letter and the rest is lowered,
 * so the display face's small caps (scaled capitals) set it as one big initial plus smaller
 * capitals. Used where the source string is already in capitals (title menu words).
 */
export function metaphorCaps(text) {
  return String(text).replace(/\S+/gu, word => {
    const [first = '', ...rest] = Array.from(word);
    return first + rest.join('').toLocaleLowerCase();
  });
}

/**
 * A word made of individually animated letters. On exit the letters scatter
 * (random drift, spin, fade); on entry they fly back together. The accessible
 * name is the plain text.
 */
export function createScatterText(props = {}) {
  const state = { text: '', seed: 1, delay: 0, className: '', letterClassName: '', spread: 1, ...props };
  const root = html('span');
  const sr = html('span', 'gs-sr-only');
  const visual = html('span');
  visual.setAttribute('aria-hidden', 'true');
  root.append(sr, visual);
  let letters = [];
  const reduce = prefersReducedMotion();

  const layout = () => {
    const r = rng(state.seed * 31 + state.text.length);
    return Array.from(state.text).map((ch, i) => ({
      ch,
      i,
      x: (r() - 0.5) * 220 * state.spread,
      y: (r() - 0.35) * 260 * state.spread,
      rot: (r() - 0.5) * 140,
      d: r() * 0.12,
    }));
  };

  const render = () => {
    root.className = cn('gs-atl-scatter', state.className);
    sr.textContent = state.text;
    const next = layout();
    const sameText = letters.length === next.length && letters.every((l, i) => l.ch === next[i].ch);
    letters = next.map((l, i) => ({ ...l, el: sameText ? letters[i].el : null }));
    if (sameText) {
      letters.forEach(l => { if (l.el) l.el.className = cn('gs-atl-letter', state.letterClassName); });
      return;
    }
    visual.replaceChildren();
    for (const l of letters) {
      if (l.ch === ' ') {
        l.el = html('span', 'gs-atl-space');
        visual.append(l.el);
        continue;
      }
      l.el = html('span', cn('gs-atl-letter', state.letterClassName), l.ch);
      visual.append(l.el);
      enter(l);
    }
  };

  const enter = l => {
    if (reduce) {
      setTo(l.el, { opacity: 0 });
      animateTo(l.el, { opacity: 1 }, tween(150, 'ease-out'));
    } else {
      setTo(l.el, { opacity: 0, x: l.x, y: l.y, rotate: l.rot, scale: 0.6 });
      animateTo(l.el, { opacity: 1, x: 0, y: 0, rotate: 0, scale: 1 }, SPRING_SCATTER, { delay: (state.delay + l.d) * 1000 });
    }
  };

  render();
  return {
    el: root,
    update(partial) { Object.assign(state, partial); render(); },
    leave() {
      const runs = letters.filter(l => l.ch !== ' ').map(l => {
        if (reduce) return finished(animateTo(l.el, { opacity: 0 }, tween(120, 'ease-out'), { reduced: false }));
        return finished(animateTo(
          l.el,
          { opacity: 0, x: l.x * 1.3, y: l.y * 1.1, rotate: l.rot * 1.4, scale: 0.5 },
          tween(340, 'cubic-bezier(.5,0,.75,0)'),
          { delay: l.d * 0.6 * 1000 },
        ));
      });
      return Promise.all(runs).then(() => {});
    },
  };
}

// ── paint ──────────────────────────────────────────────────────────────────

// Brush silhouettes (viewBox 400 × 60, stretched to the box), in the manner of Metaphor's
// menu slabs: one crisp, opaque stroke with a firm, slightly slanted start on the left,
// near-straight top and bottom edges centred on y = 30 (so text sits optically centred), and a
// dry-brush tail on the right that splits into tapering bristle fingers of uneven length, all
// inside the box (nothing sticks out to collide with neighbours). With bristles the notches
// between the fingers run on as hairline cracks into the body (dry-brush streaks).
const STROKE_SHAPES = [
  {
    top: 'M9 15 C 80 12.5, 190 14.5, 280 13 C 305 12.6, 322 12.8, 334 13.2',
    tips: [[398, 16.5], [381, 23.5], [399, 31], [377, 39.5], [391, 46.5]],
    notches: [[345, 19.8, 62], [349, 26.2, 26], [351, 35, 84], [338, 43, 30]],
    bottom: [330, 47.2, 'C 250 47.8, 150 45.5, 60 46.5 C 34 46.8, 16 46.6, 4 45 C 1 37, 2 24, 9 15 Z'],
  },
  {
    top: 'M7 16 C 70 13, 170 15, 260 13.5 C 290 13, 312 12.8, 326 13',
    tips: [[394, 14.8], [399, 22.5], [383, 30.5], [397, 38.5], [380, 46]],
    notches: [[340, 18.5, 34], [352, 26.5, 70], [346, 34, 22], [348, 41.5, 56]],
    bottom: [326, 47, 'C 250 47.2, 160 46, 70 47 C 40 47.3, 18 47, 3 45.5 C 0 38, 1 25, 7 16 Z'],
  },
  {
    top: 'M10 14.5 C 90 13, 200 15.5, 290 14 C 314 13.6, 330 13.8, 340 14.2',
    tips: [[389, 17.5], [399, 25.5], [384, 33], [396, 41], [372, 46.5]],
    notches: [[348, 20.5, 48], [344, 28.5, 76], [352, 36.5, 28], [341, 43.5, 40]],
    bottom: [330, 46.5, 'C 250 46.5, 150 45.5, 64 46.5 C 36 46.8, 15 46.5, 4 44.5 C 0 36, 3 23, 10 14.5 Z'],
  },
];

const f1 = n => Number(n.toFixed(1));

/** A finger edge from (px, py) to (x, y), bowed slightly so the bristle tapers like a real stroke. */
const fingerEdge = (px, py, x, y) => `Q ${f1(px + (x - px) * 0.55)} ${f1(py + (y - py) * 0.2)} ${x} ${y}`;

function strokePath(shape, cracks) {
  const parts = [shape.top];
  let [px, py] = shape.top.trim().split(/[ ,]+/).slice(-2).map(Number);
  shape.tips.forEach(([tx, ty], i) => {
    parts.push(fingerEdge(px, py, tx, ty));
    const notch = shape.notches[i];
    if (notch) {
      const [nx, ny, crack] = notch;
      if (cracks) {
        parts.push(fingerEdge(tx, ty, nx, ny - 0.5), `L ${nx - crack} ${ny} L ${nx} ${f1(ny + 0.5)}`);
        [px, py] = [nx, ny + 0.5];
      } else {
        parts.push(fingerEdge(tx, ty, nx, ny));
        [px, py] = [nx, ny];
      }
    } else {
      const [bx, by, rest] = shape.bottom;
      parts.push(fingerEdge(tx, ty, bx, by), rest);
    }
  });
  return parts.join(' ');
}

const STROKES = STROKE_SHAPES.map(shape => ({ dry: strokePath(shape, true), clean: strokePath(shape, false) }));

const CLIP_HIDDEN = 'inset(-20% 104% -20% -4%)';
const CLIP_SHOWN = 'inset(-20% -4% -20% -4%)';

/** Independent per-property animations (motion's per-property transition), retargetable. */
const brushRuns = new WeakMap();

function runBrush(el, prop, value, { duration, easing, delay = 0 }) {
  for (const a of brushRuns.get(el) || []) {
    if (a.prop !== prop) continue;
    try { a.animation.commitStyles(); } catch { /* not rendered */ }
    a.animation.cancel();
  }
  const list = (brushRuns.get(el) || []).filter(a => a.prop !== prop);
  brushRuns.set(el, list);
  if (typeof el.animate !== 'function') { el.style[prop] = value; return Promise.resolve(); }
  const animation = el.animate([{ [prop]: value }], { duration, easing, delay, fill: 'both' });
  const entry = { prop, animation };
  list.push(entry);
  return animation.finished.then(() => {
    try { animation.commitStyles(); } catch { /* not rendered */ }
    animation.cancel();
    const rest = (brushRuns.get(el) || []).filter(a => a !== entry);
    brushRuns.set(el, rest);
  }, () => {});
}

/**
 * Dry-brush highlight behind a selected item. Absolutely positioned; size it with
 * className (e.g. "-inset-x-6 inset-y-0"). It is painted from left to right in ~300 ms
 * when it mounts active or when `active` turns on; when it turns off it is wiped away quickly.
 * Bristle streaks only read as dry paint on a big ribbon: stretched over a small box (tags,
 * weekday caps, buttons, setting rows) the hairline cracks shrink to smudgy white lines. So by
 * default (`bristles: 'auto'`) both silhouettes are drawn and CSS shows the clean one; a big
 * ribbon opts in to the streaks with `.gs-atl-brush-dry { display: inline }` in its own sheet
 * (see title.css). `bristles: true` / `false` forces one silhouette.
 */
export function createBrushStroke(props = {}) {
  const state = { color: '', active: true, variant: 0, className: '', style: undefined, delay: 0, bristles: 'auto', ...props };
  const el = svgEl('svg', { viewBox: '0 0 400 60', preserveAspectRatio: 'none', 'aria-hidden': 'true', focusable: 'false' });
  const reduce = prefersReducedMotion();
  let built = null;

  const drawShapes = () => {
    const v = STROKES[((state.variant % STROKES.length) + STROKES.length) % STROKES.length];
    const paint = d => [
      svgEl('path', { d, fill: state.color }),
      svgEl('path', { d, fill: 'url(#g-grain)', opacity: '0.12' }),
    ];
    if (state.bristles === 'auto') {
      const clean = svgEl('g', {}, 'gs-atl-brush-clean');
      const dry = svgEl('g', {}, 'gs-atl-brush-dry');
      clean.append(...paint(v.clean));
      dry.append(...paint(v.dry));
      el.replaceChildren(clean, dry);
    } else {
      el.replaceChildren(...paint(state.bristles ? v.dry : v.clean));
    }
  };

  const animateActive = () => {
    if (reduce) {
      runBrush(el, 'opacity', state.active ? '1' : '0', { duration: 120, easing: 'ease-out' });
    } else if (state.active) {
      runBrush(el, 'clipPath', CLIP_SHOWN, { duration: 300, easing: EASE_OUT, delay: state.delay * 1000 });
      runBrush(el, 'opacity', '1', { duration: 50, easing: 'ease-out', delay: state.delay * 1000 });
    } else {
      runBrush(el, 'clipPath', CLIP_HIDDEN, { duration: 160, easing: EASE_SLASH });
      runBrush(el, 'opacity', '0', { duration: 160, easing: 'ease-out' });
    }
  };

  const render = () => {
    setClass(el, cn('gs-atl-brush', state.className));
    applyStyle(el, state.style);
    const key = `${state.variant}|${state.color}|${state.bristles}`;
    if (key !== built) { built = key; drawShapes(); }
  };

  render();
  el.style.opacity = '0';
  if (!reduce) el.style.clipPath = CLIP_HIDDEN;
  animateActive();

  return {
    el,
    update(partial) {
      const was = state.active;
      Object.assign(state, partial);
      render();
      if (state.active !== was) animateActive();
    },
  };
}

/** The torn blot's control points and splatter drops (deterministic per seed). */
function blotShape(seed) {
  const r = rng(seed + 7);
  const n = 46;
  const points = [];
  const p1 = r() * 6;
  const p2 = r() * 6;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    let rad = 66 * (1 + 0.14 * Math.sin(3 * a + p1) + 0.09 * Math.sin(7 * a + p2) + 0.05 * Math.sin(13 * a));
    if (r() > 0.78) rad *= 1.18 + r() * 0.3; // torn spikes
    else if (r() > 0.85) rad *= 0.9;
    points.push([100 + Math.cos(a) * rad * 1.25, 100 + Math.sin(a) * rad * 0.82]);
  }
  const drops = Array.from({ length: 9 }, () => {
    const a = r() * Math.PI * 2;
    const dist = 92 + r() * 30;
    return { x: 100 + Math.cos(a) * dist * 1.2, y: 100 + Math.sin(a) * dist * 0.8, r: 1.2 + r() * 4.2 };
  });
  // Flung paint: a second, finer spray further out, from its own generator so the body and the
  // first drops keep their shapes. Elongated drops point away from the blot, like a flicked brush.
  const rf = rng(seed * 3 + 101);
  const flung = Array.from({ length: 16 }, () => {
    const a = rf() * Math.PI * 2;
    const dist = 84 + rf() * 46;
    return { x: 100 + Math.cos(a) * dist * 1.2, y: 100 + Math.sin(a) * dist * 0.8, r: 0.5 + rf() * 1.9, a, stretch: rf() > 0.6 ? 1.6 + rf() * 1.8 : 1 };
  });
  return { points, drops: drops.concat(flung) };
}

/** Builds the smooth blot outline and its splatter drops (deterministic per seed). */
export function blotPath(seed) {
  const { points, drops } = blotShape(seed);
  return { body: smoothClosed(points), drops };
}

// ── baked rough edge ───────────────────────────────────────────────────────
// The blots used an feTurbulence + feDisplacementMap filter for their torn edge. Filters are
// re-rasterised on every scale change, which made scene transitions stutter, so the same
// displacement (fractal noise, base frequency 0.035, 3 octaves, scale 9) is baked into the path.

function hash2(ix, iy, seed) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function valueNoise(x, y, seed) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const top = hash2(ix, iy, seed) + (hash2(ix + 1, iy, seed) - hash2(ix, iy, seed)) * sx;
  const bottom = hash2(ix, iy + 1, seed) + (hash2(ix + 1, iy + 1, seed) - hash2(ix, iy + 1, seed)) * sx;
  return top + (bottom - top) * sy;
}

/** Fractal value noise in 0…1, like feTurbulence type="fractalNoise". */
function fractalNoise(x, y, seed, frequency = 0.035, octaves = 3, gain = 0.5) {
  let sum = 0;
  let amp = 1;
  let norm = 0;
  let f = frequency;
  for (let o = 0; o < octaves; o++) {
    sum += valueNoise(x * f, y * f, seed + o * 17) * amp;
    norm += amp;
    amp *= gain;
    f *= 2;
  }
  return sum / norm;
}

const ROUGH_SCALE = 9;
// Three octaves give the wobble of the original filter; two finer, stronger ones put back the
// fibre the filter added at pixel level.
const displace = ([x, y]) => [
  x + ROUGH_SCALE * (fractalNoise(x, y, 4, 0.035, 6, 0.62) - 0.5),
  y + ROUGH_SCALE * (fractalNoise(x, y, 9, 0.035, 6, 0.62) - 0.5),
];

/** Closed polyline through `pts`: keeps the fibre jagged instead of smoothing it away. */
function polyClosed(pts) {
  const f = v => v.toFixed(1);
  return `M ${pts.map(([x, y]) => `${f(x)} ${f(y)}`).join(' L ')} Z`;
}

/** Closed smooth path through `pts` (quadratic curves through the midpoints). */
function smoothClosed(pts) {
  const n = pts.length;
  const f = v => v.toFixed(1);
  let d = `M ${f((pts[0][0] + pts[n - 1][0]) / 2)} ${f((pts[0][1] + pts[n - 1][1]) / 2)}`;
  for (let i = 0; i < n; i++) {
    const [x, y] = pts[i];
    const [nx, ny] = pts[(i + 1) % n];
    d += ` Q ${f(x)} ${f(y)} ${f((x + nx) / 2)} ${f((y + ny) / 2)}`;
  }
  return `${d} Z`;
}

/** Points along the closed midpoint-quadratic curve through `ctrl`, `perSegment` per control point. */
function sampleClosed(ctrl, perSegment) {
  const n = ctrl.length;
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const out = [];
  for (let i = 0; i < n; i++) {
    const p0 = mid(ctrl[(i - 1 + n) % n], ctrl[i]);
    const p1 = ctrl[i];
    const p2 = mid(ctrl[i], ctrl[(i + 1) % n]);
    for (let k = 0; k < perSegment; k++) {
      const t = k / perSegment;
      const u = 1 - t;
      out.push([u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1]]);
    }
  }
  return out;
}

/**
 * Dry-brush drags: thin tapered tongues of paint pulled sideways out of the body, the way a loaded
 * brush leaves a painted splash. Their own generator, so the body and the drops keep their shapes.
 */
function blotStreaks(seed, outline) {
  const r = rng(seed * 5 + 211);
  // points on the left and right flanks with room for a drag before the view box edge
  const sides = outline.filter(([x]) => (x < 46 && x > 14) || (x > 154 && x < 186));
  if (!sides.length) return [];
  return Array.from({ length: 10 }, () => {
    const [x, y] = sides[Math.floor(r() * sides.length)];
    const dir = x < 100 ? -1 : 1;
    const room = dir < 0 ? x - 2 : 198 - x;
    const len = Math.min(room, 10 + r() * 34);
    const w = 0.7 + r() * 2;
    const slope = (r() - 0.5) * 5;
    if (len < 4) return null;
    const ex = x + dir * len;
    const ey = y + slope;
    return `M ${f1(x)} ${f1(y - w)} Q ${f1(x + dir * len * 0.45)} ${f1(y - w * 0.55 + slope * 0.4)} ${f1(ex)} ${f1(ey)}`
      + ` Q ${f1(x + dir * len * 0.45)} ${f1(y + w * 0.55 + slope * 0.4)} ${f1(x)} ${f1(y + w)} Z`;
  }).filter(Boolean);
}

/** The blot of blotPath(seed) with its torn edge baked in: { body, drops: [path d], streaks: [path d] }. */
export function roughBlot(seed) {
  const { points, drops } = blotShape(seed);
  const outline = sampleClosed(points, 14).map(displace);
  const body = polyClosed(outline);
  const dropPaths = drops.map(({ x, y, r, a: dir = 0, stretch = 1 }) => {
    const ring = Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2;
      // stretched along the flight direction (tail outwards)
      const u = Math.cos(a) * r * stretch + (stretch > 1 ? r * (stretch - 1) : 0);
      const v = Math.sin(a) * r;
      return [x + u * Math.cos(dir) - v * Math.sin(dir), y + u * Math.sin(dir) + v * Math.cos(dir)];
    });
    return smoothClosed(ring.map(displace)); // drops stay round-ish, like wet paint
  });
  return { body, drops: dropPaths, streaks: blotStreaks(seed, outline) };
}

const BLOTS = Array.from({ length: 6 }, (_, i) => roughBlot(i * 13 + 3));

/** Big torn paint blot with splatter. Fills its box (viewBox 0 0 200 200, stretched). */
export function createPaintBlot(props = {}) {
  const state = { color: '', variant: 0, className: '', style: undefined, splatter: true, ...props };
  const el = svgEl('svg', { viewBox: '0 0 200 200', preserveAspectRatio: 'none', 'aria-hidden': 'true', focusable: 'false' });
  const render = () => {
    setClass(el, cn('gs-atl-blot', state.className));
    applyStyle(el, state.style);
    const b = BLOTS[((state.variant % BLOTS.length) + BLOTS.length) % BLOTS.length];
    const g = svgEl('g');
    g.append(svgEl('path', { d: b.body, fill: state.color }));
    if (state.splatter) for (const d of [...b.streaks, ...b.drops]) g.append(svgEl('path', { d, fill: state.color }));
    el.replaceChildren(g, svgEl('path', { d: b.body, fill: 'url(#g-paint)' }));
  };
  render();
  return { el, update(partial) { Object.assign(state, partial); render(); } };
}

// ── plates and tags ────────────────────────────────────────────────────────

const TAG_TONES = {
  ink: 'gs-atl-tag--ink',
  crimson: 'gs-atl-tag--crimson',
  paper: 'gs-atl-tag--paper',
  teal: 'gs-atl-tag--teal',
  mustard: 'gs-atl-tag--mustard',
  gold: 'gs-atl-tag--mustard',
  coral: 'gs-atl-tag--crimson',
};

/** Slanted caption plate. Content is `text` or a `children` Node. */
export function createSkewTag(props = {}) {
  const state = { text: undefined, children: undefined, tone: 'ink', className: '', ...props };
  const el = html('span');
  const inner = html('span', 'gs-atl-tag-text');
  el.append(inner);
  const render = () => {
    el.className = cn('gs-atl-tag', TAG_TONES[state.tone], state.className);
    fill(inner, state.children !== undefined ? state.children : state.text);
  };
  render();
  return { el, update(partial) { Object.assign(state, partial); render(); } };
}

/** White plate with a tiny caps label and a big Didone number (like a currency counter). */
export function createCounterPlate(props = {}) {
  const state = { label: '', value: '', unit: undefined, className: '', ...props };
  const el = html('div');
  const plate = html('div', 'gs-atl-plate');
  const labelEl = html('span', 'gs-atl-plate-label');
  const valueEl = html('span', 'gs-atl-plate-value');
  const unitEl = html('span', 'gs-atl-plate-unit');
  plate.append(labelEl, valueEl);
  const rule = html('span', 'gs-atl-plate-rule');
  rule.setAttribute('aria-hidden', 'true');
  el.append(plate, rule);
  const render = () => {
    el.className = cn('gs-atl-counter', state.className);
    labelEl.textContent = state.label;
    const parts = [state.value instanceof Node ? state.value : document.createTextNode(state.value === undefined || state.value === null ? '' : String(state.value))];
    if (state.unit) { unitEl.textContent = state.unit; parts.push(unitEl); }
    valueEl.replaceChildren(...parts);
  };
  render();
  return { el, update(partial) { Object.assign(state, partial); render(); } };
}

// ── line work ──────────────────────────────────────────────────────────────

const COMPASS_TICKS = Array.from({ length: 72 }, (_, i) => i * 5);

/** Fine construction circles, ticks and rules. Colour via currentColor (text-ink/…). */
export function createCompassLines(props = {}) {
  const state = { className: '', style: undefined, label: undefined, ...props };
  const el = svgEl('svg', { viewBox: '0 0 400 400', 'aria-hidden': 'true', focusable: 'false' });
  const render = () => {
    setClass(el, cn('gs-atl-compass', state.className));
    applyStyle(el, state.style);
    const g = svgEl('g', { fill: 'none', stroke: 'currentColor' });
    g.append(
      svgEl('circle', { cx: 200, cy: 200, r: 196, 'stroke-width': '0.8' }, 'gs-atl-compass-rim'),
      svgEl('circle', { cx: 200, cy: 200, r: 150, 'stroke-width': '0.5', 'stroke-dasharray': '2 5' }, 'gs-atl-compass-fine'),
      svgEl('circle', { cx: 200, cy: 200, r: 62, 'stroke-width': '0.6' }, 'gs-atl-compass-hub'),
    );
    for (const a of COMPASS_TICKS) {
      const long = a % 30 === 0;
      const rad = (a * Math.PI) / 180;
      const r1 = long ? 180 : 188;
      g.append(svgEl('line', {
        x1: 200 + Math.cos(rad) * r1,
        y1: 200 + Math.sin(rad) * r1,
        x2: 200 + Math.cos(rad) * 196,
        y2: 200 + Math.sin(rad) * 196,
        'stroke-width': long ? 0.9 : 0.5,
      }));
    }
    g.append(
      svgEl('path', { d: 'M-60 200 H460 M200 -60 V460', 'stroke-width': '0.45' }, 'gs-atl-compass-cross'),
      svgEl('path', { d: 'M40 360 L 360 40', 'stroke-width': '0.6' }, 'gs-atl-compass-cross'),
      svgEl('path', { d: 'M60 330 A 190 190 0 0 1 330 70', 'stroke-width': '0.5', 'stroke-dasharray': '1 4' }, 'gs-atl-compass-fine'),
    );
    el.replaceChildren(g);
    if (state.label) {
      const text = svgEl('text', {
        x: 200, y: 200, fill: 'currentColor', 'font-size': '9', 'letter-spacing': '3',
        transform: 'rotate(-45 200 200) translate(0 -158)', 'text-anchor': 'middle',
      }, 'gs-atl-compass-label');
      text.textContent = state.label;
      el.append(text);
    }
  };
  render();
  return { el, update(partial) { Object.assign(state, partial); render(); } };
}

/** Shared SVG defs (paper grain and dry-paint patterns). Mount once at the stage root. */
export function createGardenDefs() {
  const el = svgEl('svg', { width: 0, height: 0, 'aria-hidden': 'true', focusable: 'false' }, 'gs-atl-defs');
  const defs = svgEl('defs');
  const grainFilter = svgEl('filter', { id: 'g-grain-filter' });
  grainFilter.append(
    svgEl('feTurbulence', { type: 'fractalNoise', baseFrequency: '0.9', numOctaves: '2', stitchTiles: 'stitch' }),
    svgEl('feColorMatrix', { values: '0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.7 0' }),
  );
  const pattern = svgEl('pattern', { id: 'g-grain', width: '120', height: '120', patternUnits: 'userSpaceOnUse' });
  pattern.append(svgEl('rect', { width: '120', height: '120', filter: 'url(#g-grain-filter)' }));
  // One texture tile per blot box (blots draw in a 200 × 200 view box).
  const paint = svgEl('pattern', { id: 'g-paint', width: '200', height: '200', patternUnits: 'userSpaceOnUse' });
  paint.append(svgEl('image', { href: PAINT_TEXTURE, width: '200', height: '200', preserveAspectRatio: 'none' }));
  defs.append(grainFilter, pattern, paint);
  el.append(defs);
  return { el, update() {} };
}
