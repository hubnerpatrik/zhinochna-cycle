// garden/spring/gerbera.js — the one flower drawing (ported 1:1 from the prototype gerbera.tsx).
// ─────────────────────────────────────────────
// An ink illustration on paper. One ray petal per calendar day; petal fill and marks come only
// from recorded data. The month's tone colours only the hub emblem: petals carry no month colour.
// Decorative SVG: interactive twins live in the scenes.
//
// A petal carries exactly the classic calendar legend (Patrik, 2026-12-23), plus today at its tip.
// Each mark has its own shape and its own place along the petal, so colour is never the only cue:
//   menstruation              solid crimson fill + white drop near the tip
//   spotting                  dotted crimson outline + hollow crimson drop
//   fertile                   teal diagonal hatching
//   influence factors         amber triangle (outer slot)
//   sex                       teal diamond (middle slot)
//   additional symptoms       violet dot (inner slot)
//   today                     ink double ring beyond the tip
// The petal's outline tells the day's state, which is no mark:
//   recorded day              paper fill, solid ink outline
//   empty past day            paler paper, lighter ink outline
//   future day                dashed ink outline, no fill
//   active (peeled)           lifted, heavier outline, hard offset ink shadow
// A bud (future month) is closed petals in the month tint, held by green sepals.
//
// createGerbera() builds the SVG once. update() patches the existing nodes (petal <g>s are kept per
// day), so mode changes, peel, detach and the unfurl stagger run as the prototype's CSS transitions.

import { DATA_COLORS, INK, SNOW, TONE_COLORS } from './palette.js';
import { discSeeds, FLOWER_VIEWBOX, HUB_RADIUS, petalAngle, petalHalfWidth, petalLength, petalPath } from './geometry.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

const SEEDS = discSeeds(36, 11.2);
const SEED_GOLD = TONE_COLORS.mustard.accent;
const FLORETS = Array.from({ length: 20 }, (_, i) => i * 18 + 9);
const TICKS = Array.from({ length: 32 }, (_, i) => i * (360 / 32));
const FLORET_PATH = 'M 0 -12 C 2.4 -16, 2.6 -21.5, 0 -26.5 C -2.6 -21.5, -2.4 -16, 0 -12 Z';
const SEPAL_PATH = 'M 0 3 C 8.5 -5, 8 -19, 0 -31 C -8 -19, -8.5 -5, 0 3 Z';
const SEPAL_ANGLES = [-30, 30, 0];
/** Screen-space direction of the hard shadow under a lifted petal. */
const SHADOW = { x: 2.2, y: 2.8 };

const ROTATE_EASE = 'cubic-bezier(0.2, 0.9, 0.25, 1)';
const LIFT_EASE = 'cubic-bezier(0.34, 1.56, 0.64, 1)';

// ── pure helpers (no DOM) ──────────────────────────────────────────────────

/** A closed-bud petal: plump at the base, its tip bent back onto the bud's axis. */
export function budPetalPath(angleDeg, length, r0) {
  const t = (angleDeg * Math.PI) / 180;
  const tx = -length * Math.sin(t);
  const ty = -length * Math.cos(t);
  const bw = 8.5;
  const y1 = -r0 - 12;
  return [
    `M 0 ${-r0}`,
    `C ${bw} ${y1}, ${bw * 0.8 + tx * 0.55} ${ty * 0.72}, ${tx} ${ty}`,
    `C ${-bw * 0.8 + tx * 0.55} ${ty * 0.72}, ${-bw} ${y1}, 0 ${-r0}`,
    'Z',
  ].join(' ');
}

/** A few short pen strokes shading the base of a petal. */
export function baseHatch(w, r0) {
  const segs = [];
  for (let k = 0; k < 2; k++) {
    const y = -r0 - 11 - k * 3.2;
    const half = w * (0.55 + k * 0.1);
    segs.push(`M ${-half} ${y + 1.4} L ${-half * 0.35} ${y - 1.2}`);
    segs.push(`M ${half * 0.35} ${y - 1.2} L ${half} ${y + 1.4}`);
  }
  return segs.join(' ');
}

/** Blood / spotting drop outline centred at height y. */
export function dropPath(y) {
  return `M 0 ${y - 3.6} C 2 ${y - 1}, 2.4 ${y + 0.6}, 0 ${y + 2} C -2.4 ${y + 0.6}, -2 ${y - 1}, 0 ${y - 3.6} Z`;
}

/** Degrees a petal is pushed aside by the peeled petal (neighbours give way). */
export function petalNudge(i, activeIndex) {
  if (activeIndex < 0 || i === activeIndex) return 0;
  const gap = Math.abs(i - activeIndex);
  if (gap === 1) return i < activeIndex ? 2.2 : -2.2;
  if (gap === 2) return i < activeIndex ? 0.9 : -0.9;
  return 0;
}

/** Lift (flower units) and scale of a petal: the peeled one stands out, a hovered one just rises. */
export function petalPose(isActive, isHover) {
  if (isActive) return { lift: 9, scale: 1.07 };
  if (isHover) return { lift: 4, scale: 1.035 };
  return { lift: 0, scale: 1 };
}

/** Hard shadow offset of a petal drawn at `angle` degrees. */
export function shadowOffset(angle) {
  const rad = (angle * Math.PI) / 180;
  return {
    sx: SHADOW.x * Math.cos(rad) + SHADOW.y * Math.sin(rad),
    sy: -SHADOW.x * Math.sin(rad) + SHADOW.y * Math.cos(rad),
  };
}

/** Paint of one petal from its data (fill, opacities, stroke width/dash). */
export function petalPaint(p, { i, count, isActive, bud, marks, uid }) {
  const future = Boolean(p.isFuture) && !bud;
  const blood = !bud && p.bleeding === 'menstruation';
  const spot = !bud && p.bleeding === 'spotting';
  const recorded = !bud && Boolean(p.hasRecord);
  const fill = bud ? `url(#bud-${uid})` : future ? 'none' : blood ? `url(#blood-${uid})` : SNOW;
  const fillOpacity = bud || recorded || blood ? 1 : future ? 0 : 0.6;
  const budEdge = bud && (i === 0 || i === count - 1);
  const strokeOpacity = isActive || spot || recorded || blood || budEdge ? 1 : bud ? 0.18 : future ? 0.45 : 0.58;
  const strokeWidth = isActive ? 1.7 : spot ? 1.5 : recorded || blood ? 1.05 : marks ? 0.9 : 0.75;
  return {
    future, blood, spot, recorded, fill, fillOpacity, strokeOpacity, strokeWidth,
    stroke: spot ? DATA_COLORS.spotting : INK,
    dash: spot ? '0.1 3' : future ? '3.2 2.6' : undefined,
    linecap: spot ? 'round' : 'butt',
  };
}

/**
 * Everything a petal's inner markup depends on. update() only rebuilds a petal whose key changed,
 * so hovering a day touches two petals instead of re-creating the whole flower.
 */
export function petalContentKey(p, { i, count, isActive, angle, bud, marks, w, L, r0, detail, uid }) {
  const paint = petalPaint(p, { i, count, isActive, bud, marks, uid });
  return [
    p.dateKey, isActive ? angle : '', bud, w, L, r0, detail, p.isFertile, p.isFuture, p.hasFactors, p.sex, p.hasNote, p.isToday,
    paint.fill, paint.fillOpacity, paint.stroke, paint.strokeOpacity, paint.strokeWidth, paint.dash, paint.linecap,
    paint.blood, paint.spot, paint.recorded, paint.future,
  ].join('|');
}

// ── DOM helpers ────────────────────────────────────────────────────────────

function svg(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (value !== undefined && value !== null) el.setAttribute(name, String(value));
  }
  return el;
}

const NE = { 'vector-effect': 'non-scaling-stroke' };
let nextId = 0;
const round3 = n => String(Math.round(n * 1000) / 1000);

/**
 * Hairlines are meant in screen pixels. Without a known scale they use vector-effect:
 * non-scaling-stroke. A scene that knows how many CSS px one flower unit takes (strokeScale)
 * gets the same widths and dashes written in flower units instead: the browser then caches the
 * petal paths, where non-scaling strokes are re-tessellated on every repaint (a petal hover
 * repaints the flower for 0.8 s). `extraScale` undoes a scale the petal's own group adds.
 */
export function screenStroke(strokeScale) {
  if (!strokeScale) return attrs => ({ ...attrs, ...NE });
  return (attrs, extraScale = 1) => {
    const k = strokeScale * extraScale;
    const out = { ...attrs };
    if (out['stroke-width'] != null) out['stroke-width'] = round3(Number(out['stroke-width']) / k);
    if (out['stroke-dasharray'] != null) {
      out['stroke-dasharray'] = String(out['stroke-dasharray']).split(/[\s,]+/).map(v => round3(Number(v) / k)).join(' ');
    }
    return out;
  };
}

function dropEl(y, hollow, stroke, extraScale) {
  return svg('path', stroke({
    d: dropPath(y),
    fill: SNOW,
    stroke: hollow ? DATA_COLORS.spotting : INK,
    'stroke-opacity': hollow ? 1 : 0.55,
    'stroke-width': hollow ? 0.9 : 0.5,
    'fill-opacity': hollow ? 0.9 : 1,
  }, extraScale));
}

/** Where each legend mark sits along a petal (fractions of its length from the hub). */
export const MARK_SLOTS = Object.freeze({ factor: 0.64, sex: 0.5, symptoms: 0.36 });

/** One small legend mark (triangle, diamond or dot) centred at height y, snow-edged for red petals. */
export function markShape(kind, y, s) {
  if (kind === 'factor') return `M 0 ${y - s} L ${s * 0.95} ${y + s * 0.7} L ${-s * 0.95} ${y + s * 0.7} Z`;
  if (kind === 'sex') return `M 0 ${y - s} L ${s * 0.8} ${y} L 0 ${y + s} L ${-s * 0.8} ${y} Z`;
  const r = s * 0.72;
  return `M 0 ${y - r} A ${r} ${r} 0 1 1 0 ${y + r} A ${r} ${r} 0 1 1 0 ${y - r} Z`;
}

const MARK_COLOR = Object.freeze({ factor: DATA_COLORS.factor, sex: DATA_COLORS.sex, symptoms: DATA_COLORS.symptoms });

/** The legend marks a petal carries, in slot order. */
export function petalMarks(p) {
  return [p.hasFactors && 'factor', p.sex && 'sex', p.hasNote && 'symptoms'].filter(Boolean);
}

function markEl(kind, L, w, stroke, extraScale) {
  return svg('path', stroke({
    d: markShape(kind, -L * MARK_SLOTS[kind], Math.min(3.4, Math.max(1.8, w * 0.8))),
    fill: MARK_COLOR[kind],
    stroke: SNOW,
    'stroke-width': 0.8,
    'stroke-linejoin': 'round',
    'paint-order': 'stroke',
  }, extraScale));
}

function stop(offset, color) {
  return svg('stop', { offset, 'stop-color': color });
}

function gradient(id, stops) {
  const g = svg('linearGradient', { id, x1: 0, y1: 1, x2: 0, y2: 0 });
  g.append(...stops);
  return g;
}

const writtenStyles = new WeakMap(); // node → { property → value last written here }
/**
 * Writes only the inline styles that changed, so an unchanged petal costs no style invalidation.
 * Compares with what was written last rather than reading el.style back: reading serialises the
 * declaration, which cost more than the hover itself across 31 petals.
 */
function setStyles(el, styles) {
  let last = writtenStyles.get(el);
  if (!last) { last = {}; writtenStyles.set(el, last); }
  for (const [name, value] of Object.entries(styles)) {
    if (last[name] !== value) { el.style[name] = value; last[name] = value; }
  }
}

function viewBoxStyle(el, transform, extra = {}) {
  setStyles(el, { transformBox: 'view-box', transformOrigin: '0px 0px', ...extra, transform });
}

// ── the flower ─────────────────────────────────────────────────────────────

/**
 * createGerbera({ petals, tone, mode, activeDay, hoverDay, detachedDay, marks, unfurlStagger, swing, strokeScale, className, style })
 * swing = { ms, stagger, reverse } times the petals' turn (default 760 ms, 14 ms a petal from the top;
 *   reverse = the bottom petal first). fan = 'top' | 'bottom' stacks every petal on the fan's first or
 *   last petal (a month switch folds the fan down and opens the next from the top); fade hides them.
 * hoverDay only raises a petal (no redraw), so pointer hover stays cheap.
 * strokeScale = CSS px per flower unit when the scene knows it (see screenStroke); hairlines then
 *   skip non-scaling-stroke and look the same at that size.
 *   → { el: <svg>, update(partialProps) }
 */
export function createGerbera(props = {}) {
  const state = {
    petals: [], tone: 'crimson', mode: 'full', activeDay: null, hoverDay: null, detachedDay: null,
    marks: true, unfurlStagger: true, swing: null, fan: null, fade: false, strokeScale: null, className: undefined, style: undefined, ...props,
  };
  let stroke = screenStroke(state.strokeScale);
  const uid = `g${++nextId}`;

  const el = svg('svg', { viewBox: FLOWER_VIEWBOX, 'aria-hidden': 'true', focusable: 'false' });
  const defs = svg('defs');
  const petalHost = svg('g');
  const hub = svg('g');
  const sepals = svg('g');
  el.append(defs, petalHost, hub, sepals);
  const petalNodes = new Map(); // dateKey → { rotateG, liftG }

  function renderDefs(colors) {
    const pattern = svg('pattern', { id: `hatch-${uid}`, width: 3.4, height: 3.4, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(38)' });
    pattern.append(svg('line', { x1: 0.8, y1: 0, x2: 0.8, y2: 3.4, stroke: DATA_COLORS.fertile, 'stroke-width': 1.25 }));
    defs.replaceChildren(
      pattern,
      gradient(`blood-${uid}`, [stop('0%', DATA_COLORS.menstruation), stop('62%', DATA_COLORS.menstruation), stop('100%', DATA_COLORS.menstruationLight)]),
      gradient(`bud-${uid}`, [stop('0%', colors.accent), stop('70%', colors.tint), stop('100%', SNOW)]),
    );
  }

  function petalNode(key) {
    let node = petalNodes.get(key);
    if (!node) {
      const rotateG = svg('g');
      const liftG = svg('g');
      rotateG.append(liftG);
      node = { rotateG, liftG, key: null };
      petalNodes.set(key, node);
    }
    return node;
  }

  function renderPetal(p, i, ctx) {
    const { count, activeIndex, bud, marks, w, L, r0, d, hatch, detail } = ctx;
    const angle = state.fan ? petalAngle(state.fan === 'top' ? 0 : count - 1, count, state.mode)
      : petalAngle(i, count, state.mode) + petalNudge(i, activeIndex);
    const isActive = i === activeIndex;
    const { lift, scale } = petalPose(isActive, p.dateKey === state.hoverDay);
    const hidden = p.dateKey === state.detachedDay;
    const paint = petalPaint(p, { i, count, isActive, bud, marks, uid });
    const { blood, spot, recorded, future } = paint;
    const shape = bud ? budPetalPath(angle, L, r0) : d;
    const node = petalNode(p.dateKey);
    const { rotateG, liftG } = node;

    viewBoxStyle(rotateG, `rotate(${angle}deg)`, {
      transition: `transform ${state.swing?.ms ?? 760}ms ${ROTATE_EASE} ${state.unfurlStagger ? (state.swing?.reverse ? count - 1 - i : i) * (state.swing?.stagger ?? 14) : 0}ms`,
    });
    viewBoxStyle(liftG, `translateY(${-lift}px) scale(${scale})`, {
      transition: `transform 240ms ${LIFT_EASE}, opacity 160ms linear`,
      opacity: hidden ? '0' : '1',
    });

    const key = `${petalContentKey(p, { i, count, isActive, angle, bud, marks, w, L, r0, detail, uid })}|${state.strokeScale}`;
    if (node.key === key) return rotateG;
    node.key = key;
    // The peeled petal's own scale would thicken flower-unit strokes; screen hairlines never grow.
    const k = isActive ? scale : 1;
    const ink = attrs => stroke(attrs, k);

    const content = [];
    if (isActive) {
      const { sx, sy } = shadowOffset(angle);
      content.push(svg('path', { d: shape, transform: `translate(${sx} ${sy})`, fill: INK, 'fill-opacity': 0.25 }));
    }
    content.push(svg('path', ink({
      d: shape,
      // Theme hooks (styles/spring/dark.css): future and unrecorded petals are drawn for paper.
      class: paint.future ? 'gs-petal-face is-future' : !bud && !paint.recorded && !paint.blood ? 'gs-petal-face is-blank' : 'gs-petal-face',
      'data-petal-anchor': p.dateKey,
      fill: paint.fill,
      'fill-opacity': paint.fillOpacity,
      stroke: paint.stroke,
      'stroke-opacity': paint.strokeOpacity,
      'stroke-width': paint.strokeWidth,
      'stroke-dasharray': paint.dash,
      'stroke-linecap': paint.linecap,
      'stroke-linejoin': 'round',
    })));
    if (detail && p.isFertile && !p.isFuture) content.push(svg('path', { d, fill: `url(#hatch-${uid})` }));
    if (detail && !future) {
      content.push(
        svg('path', ink({ d, transform: 'rotate(0.9)', fill: 'none', stroke: INK, 'stroke-opacity': recorded || blood ? 0.3 : 0.18, 'stroke-width': 0.6 })),
        svg('path', ink({ d: hatch, stroke: blood ? SNOW : INK, 'stroke-opacity': blood ? 0.5 : 0.22, 'stroke-width': 0.55 })),
        svg('line', ink({
          x1: 0, y1: -r0 - 1, x2: 0, y2: -L * 0.86,
          stroke: blood ? SNOW : INK,
          'stroke-opacity': blood ? 0.6 : recorded ? 0.5 : 0.3,
          'stroke-width': 0.6,
        })),
      );
    }
    if (detail && (blood || spot)) content.push(dropEl(-L * 0.8, spot, stroke, k));
    if (detail && !future) for (const kind of petalMarks(p)) content.push(markEl(kind, L, w, stroke, k));
    if (p.isToday && !bud) {
      const g = svg('g');
      g.append(
        svg('circle', ink({ cx: 0, cy: -L - 4.6, r: 3, fill: SNOW, stroke: INK, 'stroke-width': 1.2 })),
        svg('circle', { cx: 0, cy: -L - 4.6, r: 1.1, fill: INK }),
        svg('circle', ink({ cx: 0, cy: -L - 4.6, r: 5.4, fill: 'none', stroke: INK, 'stroke-width': 0.9 })),
      );
      content.push(g);
    }
    liftG.replaceChildren(...content);
    return rotateG;
  }

  function renderHub(ctx) {
    const { bud, marks, colors, detail } = ctx;
    viewBoxStyle(hub, `scale(${bud ? 0.35 : 1})`, {
      opacity: bud ? '0' : '1',
      transition: `transform 700ms ${ROTATE_EASE}, opacity 400ms linear`,
    });
    const content = [];
    if (detail) content.push(svg('circle', stroke({ r: HUB_RADIUS + 9, fill: 'none', stroke: INK, 'stroke-opacity': 0.4, 'stroke-width': 0.6 })));
    for (const a of FLORETS) {
      content.push(svg('path', stroke({
        d: FLORET_PATH, transform: `rotate(${a})`, fill: colors.accent, stroke: INK,
        'stroke-width': marks ? 0.8 : 0.6, 'stroke-linejoin': 'round',
      })));
    }
    content.push(
      svg('circle', { r: HUB_RADIUS - 4, fill: INK }),
      svg('circle', { r: 14.4, fill: 'none', stroke: colors.accent, 'stroke-width': 1.7 }),
    );
    if (marks) {
      for (const a of TICKS) {
        content.push(svg('line', { x1: 0, y1: -15.6, x2: 0, y2: -16.7, transform: `rotate(${a})`, stroke: SNOW, 'stroke-opacity': 0.75, 'stroke-width': 0.45 }));
      }
    }
    SEEDS.forEach((s, i) => {
      content.push(svg('circle', { cx: s.x, cy: s.y, r: s.r * 0.85, fill: i % 3 === 0 ? SEED_GOLD : SNOW, opacity: 0.7 + (i % 4) * 0.1 }));
    });
    content.push(svg('circle', { r: 3, fill: colors.accent, stroke: SNOW, 'stroke-width': 0.7 }));
    hub.replaceChildren(...content);
  }

  function renderSepals(bud) {
    sepals.style.opacity = bud ? '1' : '0';
    sepals.style.transition = 'opacity 400ms linear';
    const content = [];
    if (bud) {
      for (const a of SEPAL_ANGLES) {
        content.push(svg('path', stroke({
          d: SEPAL_PATH, transform: `rotate(${a})`, class: 'gs-gerbera-sepal', stroke: INK,
          'stroke-width': 0.9, 'stroke-linejoin': 'round',
        })));
      }
      content.push(svg('line', stroke({ x1: 0, y1: 1, x2: 0, y2: -24, stroke: INK, 'stroke-opacity': 0.45, 'stroke-width': 0.6 })));
    }
    sepals.replaceChildren(...content);
  }

  function render() {
    const { petals, mode } = state;
    const colors = TONE_COLORS[state.tone];
    const bud = mode === 'bud';
    const count = petals.length;
    const w = petalHalfWidth(count, mode);
    const L = petalLength(mode);
    const r0 = HUB_RADIUS - 3;
    const ctx = {
      count, bud, marks: state.marks, colors, w, L, r0,
      d: petalPath(w, L),
      hatch: baseHatch(w, r0),
      activeIndex: state.activeDay ? petals.findIndex(p => p.dateKey === state.activeDay) : -1,
      detail: state.marks && !bud,
    };

    const className = ['gs-gerbera', state.className].filter(Boolean).join(' ');
    if (el.getAttribute('class') !== className) el.setAttribute('class', className);
    if (state.style) setStyles(el, state.style);
    const frameKey = [state.tone, bud, state.marks, ctx.detail, state.strokeScale].join('|');
    if (frameKey !== lastFrameKey) stroke = screenStroke(state.strokeScale);
    const frameChanged = frameKey !== lastFrameKey;
    lastFrameKey = frameKey;
    if (frameChanged) renderDefs(colors);

    const keys = new Set(petals.map(p => p.dateKey));
    for (const key of [...petalNodes.keys()]) {
      if (!keys.has(key)) { petalNodes.get(key).rotateG.remove(); petalNodes.delete(key); }
    }
    const ordered = petals.map((p, i) => renderPetal(p, i, ctx));
    if (ordered.some((node, i) => petalHost.children[i] !== node)) petalHost.replaceChildren(...ordered);
    setStyles(petalHost, { opacity: state.fade ? '0' : '1', transition: `opacity ${state.fade ? 180 : 140}ms linear` });

    if (frameChanged) {
      renderHub(ctx);
      renderSepals(bud);
    }
  }

  let lastFrameKey = null;
  render();
  return {
    el,
    update(partial) {
      Object.assign(state, partial);
      render();
    },
  };
}
