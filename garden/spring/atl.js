// garden/spring/atl.js — graphic language of the spring garden (ported 1:1 from the prototype atl.tsx).
// ─────────────────────────────────────────────
//   GiantTitle    – huge Didone word (decorative)
//   CroppedTitle  – giant word cut by the top edge of the screen, slides in from above
//   ScatterText   – word whose letters fly apart on exit and snap together on entry
//   BrushStroke   – dry-brush highlight that is drawn left → right behind a selected item
//   PaintBlot     – big torn paint blot with splatter (background colour fields, splashes)
//   SkewTag       – slanted caption plate with tracked capitals
//   CounterPlate  – white plate with a tiny caps label and a big Didone number
//   KeyHints      – "↵ Confirm · Esc Back" chips in the bottom corner
//   CompassLines  – fine construction circles, ticks and rules (Renaissance study sheet)
//   InkRule       – hairline with diamond ends
//   GardenDefs    – shared SVG defs (grain pattern, rough-edge filter); mount once
// Every factory returns { el, update(partialProps), leave?() → Promise }; the caller removes `el`.

import { t } from '../../i18n.js';
import { EASE_OUT, EASE_SLASH, SPRING_SCATTER, animateTo, prefersReducedMotion, setTo, tween } from './motion.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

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

export function createGiantTitle(props = {}) {
  const state = { children: '', className: '', style: undefined, ...props };
  const el = html('span');
  el.setAttribute('aria-hidden', 'true');
  const render = () => {
    el.className = cn('gs-atl-giant', state.className);
    applyStyle(el, state.style);
    fill(el, state.children);
  };
  render();
  return { el, update(partial) { Object.assign(state, partial); render(); } };
}

/**
 * Giant word cut by the top edge of the screen (the header of every scene).
 * Decorative: the real heading lives elsewhere (sr-only or visible).
 */
export function createCroppedTitle(props = {}) {
  const state = { text: '', className: '', style: undefined, delay: 0, hollow: false, ...props };
  const el = html('div');
  el.setAttribute('aria-hidden', 'true');
  const render = () => {
    el.className = cn('gs-atl-cropped', state.hollow ? 'g-hollow' : 'gs-atl-ink', state.className);
    applyStyle(el, state.style);
    el.textContent = state.text;
  };
  render();

  const reduce = prefersReducedMotion();
  if (reduce) {
    setTo(el, { opacity: 0 });
    animateTo(el, { opacity: 1 }, tween(150, 'ease-out'));
  } else {
    setTo(el, { y: '-70%', skewX: -10, opacity: 0 });
    animateTo(el, { y: '-24%', skewX: 0, opacity: 1 }, tween(550, EASE_OUT), { delay: state.delay * 1000 });
  }

  return {
    el,
    update(partial) { Object.assign(state, partial); render(); },
    leave() {
      if (reduce) return finished(animateTo(el, { opacity: 0 }, tween(150, 'ease-out')));
      return finished(animateTo(el, { y: '-80%', opacity: 0 }, tween(220, EASE_OUT)));
    },
  };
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

const STROKES = [
  {
    body: 'M6 30 C 24 16, 70 13, 130 15 C 200 17, 280 11, 344 15 C 368 16, 388 19, 398 25 L 383 28 L 396 33 C 378 38, 356 42, 326 44 C 256 49, 176 45, 108 48 C 66 49, 28 50, 11 44 C 1 40, -1 35, 6 30 Z',
    flicks: ['M352 14 L 400 11 L 362 20 Z', 'M338 44 L 398 49 L 350 40 Z', 'M2 22 L 30 19 L 8 27 Z'],
  },
  {
    body: 'M2 26 C 20 12, 90 18, 160 13 C 230 9, 300 16, 356 12 C 380 11, 396 16, 399 24 C 400 34, 384 40, 352 42 C 290 47, 210 41, 140 46 C 90 49, 40 51, 14 45 C 0 41, -3 32, 2 26 Z',
    flicks: ['M360 41 L 399 47 L 366 37 Z', 'M6 48 L 40 52 L 14 44 Z', 'M372 10 L 398 6 L 380 15 Z'],
  },
  {
    body: 'M10 24 C 40 10, 110 18, 180 12 C 250 6, 320 14, 372 18 C 392 20, 400 28, 394 34 C 386 42, 350 44, 300 45 C 230 47, 150 42, 90 47 C 50 50, 16 48, 6 40 C -2 34, 2 28, 10 24 Z',
    flicks: ['M386 18 L 400 12 L 392 22 Z', 'M0 36 L 22 34 L 6 41 Z', 'M320 46 L 372 52 L 330 43 Z'],
  },
];
const BRISTLES = ['M30 22 C 120 20, 220 19, 330 20', 'M24 33 C 110 31, 240 34, 360 31', 'M60 40 C 150 39, 250 40, 320 39', 'M90 27 C 160 27, 230 26, 300 27'];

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
 */
export function createBrushStroke(props = {}) {
  const state = { color: '', active: true, variant: 0, className: '', style: undefined, delay: 0, bristles: true, ...props };
  const el = svgEl('svg', { viewBox: '0 0 400 60', preserveAspectRatio: 'none', 'aria-hidden': 'true', focusable: 'false' });
  const reduce = prefersReducedMotion();
  let built = null;

  const drawShapes = () => {
    const v = STROKES[((state.variant % STROKES.length) + STROKES.length) % STROKES.length];
    el.replaceChildren(svgEl('path', { d: v.body, fill: state.color }));
    for (const f of v.flicks) el.append(svgEl('path', { d: f, fill: state.color }));
    if (state.bristles) {
      BRISTLES.forEach((b, i) => el.append(svgEl('path', {
        d: b,
        fill: 'none',
        stroke: 'var(--g-snow)',
        'stroke-opacity': 0.28 - i * 0.04,
        'stroke-width': i % 2 ? 0.9 : 1.6,
        'stroke-linecap': 'round',
        'vector-effect': 'non-scaling-stroke',
      })));
    }
    el.append(svgEl('path', { d: v.body, fill: 'url(#g-grain)', opacity: '0.22' }));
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

/** Static brush stroke (older call sites). */
export function createBrushBlot({ variant = 0, color = 'var(--g-crimson)', className, style } = {}) {
  return createBrushStroke({ color, variant, className, style });
}

/** Builds the torn blot outline and its splatter drops (deterministic per seed). */
export function blotPath(seed) {
  const r = rng(seed + 7);
  const n = 46;
  const pts = [];
  const p1 = r() * 6;
  const p2 = r() * 6;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    let rad = 66 * (1 + 0.14 * Math.sin(3 * a + p1) + 0.09 * Math.sin(7 * a + p2) + 0.05 * Math.sin(13 * a));
    if (r() > 0.78) rad *= 1.18 + r() * 0.3; // torn spikes
    else if (r() > 0.85) rad *= 0.9;
    pts.push([100 + Math.cos(a) * rad * 1.25, 100 + Math.sin(a) * rad * 0.82]);
  }
  let d = `M ${((pts[0][0] + pts[n - 1][0]) / 2).toFixed(1)} ${((pts[0][1] + pts[n - 1][1]) / 2).toFixed(1)}`;
  for (let i = 0; i < n; i++) {
    const [x, y] = pts[i];
    const [nx, ny] = pts[(i + 1) % n];
    d += ` Q ${x.toFixed(1)} ${y.toFixed(1)} ${((x + nx) / 2).toFixed(1)} ${((y + ny) / 2).toFixed(1)}`;
  }
  d += ' Z';
  const drops = Array.from({ length: 9 }, () => {
    const a = r() * Math.PI * 2;
    const dist = 92 + r() * 30;
    return { x: 100 + Math.cos(a) * dist * 1.2, y: 100 + Math.sin(a) * dist * 0.8, r: 1.2 + r() * 4.2 };
  });
  return { body: d, drops };
}
export const BLOTS = Array.from({ length: 6 }, (_, i) => blotPath(i * 13 + 3));

/** Big torn paint blot with splatter. Fills its box (viewBox 0 0 200 200, stretched). */
export function createPaintBlot(props = {}) {
  const state = { color: '', variant: 0, className: '', style: undefined, splatter: true, ...props };
  const el = svgEl('svg', { viewBox: '0 0 200 200', preserveAspectRatio: 'none', 'aria-hidden': 'true', focusable: 'false' });
  const render = () => {
    setClass(el, cn('gs-atl-blot', state.className));
    applyStyle(el, state.style);
    const b = BLOTS[((state.variant % BLOTS.length) + BLOTS.length) % BLOTS.length];
    const g = svgEl('g', { filter: 'url(#g-rough)' });
    g.append(svgEl('path', { d: b.body, fill: state.color }));
    if (state.splatter) for (const d of b.drops) g.append(svgEl('circle', { cx: d.x, cy: d.y, r: d.r, fill: state.color }));
    el.replaceChildren(g, svgEl('path', { d: b.body, fill: 'url(#g-grain)', opacity: '0.18' }));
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

/** Bottom-corner hints. Informational text, not controls. Hide them on touch-size screens. */
export function createKeyHints(props = {}) {
  const state = { items: [], className: '', ...props };
  const el = html('ul');
  el.setAttribute('aria-label', t('Keys'));
  const render = () => {
    el.className = cn('gs-atl-keys', state.className);
    el.replaceChildren(...state.items.map(h => {
      const li = html('li', 'gs-atl-key');
      li.append(html('span', 'gs-atl-key-cap', h.k), html('span', 'gs-atl-key-label', h.label));
      return li;
    }));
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
      svgEl('circle', { cx: 200, cy: 200, r: 196, 'stroke-width': '0.8' }),
      svgEl('circle', { cx: 200, cy: 200, r: 150, 'stroke-width': '0.5', 'stroke-dasharray': '2 5' }),
      svgEl('circle', { cx: 200, cy: 200, r: 62, 'stroke-width': '0.6' }),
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
      svgEl('path', { d: 'M-60 200 H460 M200 -60 V460', 'stroke-width': '0.45' }),
      svgEl('path', { d: 'M40 360 L 360 40', 'stroke-width': '0.6' }),
      svgEl('path', { d: 'M60 330 A 190 190 0 0 1 330 70', 'stroke-width': '0.5', 'stroke-dasharray': '1 4' }),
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

export function createInkRule(props = {}) {
  const state = { className: '', ...props };
  const el = html('div');
  el.setAttribute('aria-hidden', 'true');
  el.append(html('span', 'gs-atl-rule-diamond'), html('span', 'gs-atl-rule-line'), html('span', 'gs-atl-rule-diamond'));
  const render = () => { el.className = cn('gs-atl-rule', state.className); };
  render();
  return { el, update(partial) { Object.assign(state, partial); render(); } };
}

/** Older call sites. */
export const createSketchLines = createCompassLines;
export const createGoldRule = createInkRule;

/** Shared SVG defs (paper grain pattern, rough paint edge). Mount once at the stage root. */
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
  const rough = svgEl('filter', { id: 'g-rough', x: '-10%', y: '-10%', width: '120%', height: '120%' });
  rough.append(
    svgEl('feTurbulence', { type: 'fractalNoise', baseFrequency: '0.035', numOctaves: '3', seed: '4', result: 'n' }),
    svgEl('feDisplacementMap', { in: 'SourceGraphic', in2: 'n', scale: '9', xChannelSelector: 'R', yChannelSelector: 'G' }),
  );
  defs.append(grainFilter, pattern, rough);
  el.append(defs);
  return { el, update() {} };
}
