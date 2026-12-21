// garden/spring/garden-scene.js — the garden: one long diagonal strand of months (ported 1:1 from garden-scene.tsx).
// ─────────────────────────────────────────────
// A timeline hairline with diamond nodes, ticks and a weaving second strand runs from the
// bottom-left to the top-right. Every month stands on its node on a swaying stem; the focused
// month is the biggest, sits in the left third and owns a freshly painted brush stroke behind
// its giant name. Heads share `flower-${monthKey}` with the title logo and the month bloom
// (ctx.layout). Heads are fixed-size boxes positioned by translate + scale (60 fps with 14 of
// them); only the hit target is sized from JS.
//
//   createGardenScene(ctx, props) → { el, update(props), leave() → Promise }
//   props: { months, focusMonth, pluckedMonth, dimmed, onFocusMonth, onOpenMonth, viewport, entries }

import { t } from '../../i18n.js';
import { escapeHtml } from '../../views/view-utils.js';
import { MONTHS_NOMINATIVE, parseMonthKey } from './dates.js';
import { monthFlowerLabel, monthInfo, monthPetals, recordedDaysLabel } from './garden-model.js';
import { DIM_SCALE, DIM_SHIFT, BUD_BOOST, f1, lineLayout, geomAt, headBox, helixPath, monthSeed, stalkShape, tornEnd } from './garden-line.js';
import {
  BACK_SPEED, EASE_OUT, EASE_WIPE, REDUCED, SPRING_DRIFT, SPRING_SNAP,
  animateTo, prefersReducedMotion, setTo, tween,
} from './motion.js';
import { INK, INK_SOFT, SNOW, TONE_COLORS } from './palette.js';
import { createBrushStroke, createCounterPlate, createSkewTag } from './atl.js';
import { createGerbera } from './gerbera.js';

/** Side of the fixed head box in px; must match `.gs-garden-headbox` in styles/spring/garden.css. */
const HEAD_BOX = 400;
/** motion's default tween ease for properties without an explicit one. */
const DEFAULT_EASE = 'cubic-bezier(.25,.1,.35,1)';
const NS = 'http://www.w3.org/2000/svg';
const D_SUPPORTED = (() => {
  try { return Boolean(globalThis.CSS?.supports?.('d', 'path("M0 0")')); } catch { return false; }
})();

// ── DOM helpers ───────────────────────────────────────────────────────────

function h(tag, className, children = []) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  el.append(...children);
  return el;
}

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(NS, tag);
  Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
  return el;
}

function setAttrs(el, attrs) {
  Object.entries(attrs).forEach(([k, v]) => {
    if (v === undefined || v === null) el.removeAttribute(k);
    else el.setAttribute(k, v);
  });
}

const slots = new WeakMap();
/** True when `value` differs from the last one stored under `name` for `el` (and stores it). */
function changed(el, name, value) {
  let s = slots.get(el);
  if (!s) slots.set(el, (s = {}));
  if (s[name] === value) return false;
  s[name] = value;
  return true;
}

const kebab = name => name.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`);

/** Independent WAAPI animation per (element, property set), so `d`, dash offset, opacity can differ. */
const channelsOf = new WeakMap();
function tweenProps(el, css, transition, delay = 0) {
  let chans = channelsOf.get(el);
  if (!chans) channelsOf.set(el, (chans = new Map()));
  const name = Object.keys(css).join(',');
  const apply = () => Object.entries(css).forEach(([k, v]) => el.style.setProperty(kebab(k), String(v)));
  const prev = chans.get(name);
  if (prev) {
    try { prev.commitStyles(); } catch { /* detached */ }
    prev.cancel();
    chans.delete(name);
  }
  if (!transition.duration || typeof el.animate !== 'function') { apply(); return null; }
  const animation = el.animate([css], { duration: transition.duration, easing: transition.easing, delay, fill: 'both' });
  chans.set(name, animation);
  animation.finished.then(() => {
    try { animation.commitStyles(); } catch { /* detached */ }
    animation.cancel();
    if (chans.get(name) === animation) chans.delete(name);
  }, () => {});
  return animation;
}

const done = animation => (animation ? animation.finished.catch(() => {}) : Promise.resolve());

/** Sets a path's `d` (animated by the CSS `d` property where supported, snapped elsewhere). */
function morphD(path, d, transition, first) {
  if (first) {
    path.setAttribute('d', d);
    if (D_SUPPORTED) path.style.setProperty('d', `path("${d}")`);
    return;
  }
  if (D_SUPPORTED) tweenProps(path, { d: `path("${d}")` }, transition);
  else path.setAttribute('d', d);
}

const swayStyle = (el, seed) => {
  el.style.setProperty('--sway-dur', `${5.2 + (seed % 4) * 0.7}s`);
  el.style.animationDelay = `-${((seed * 7) % 10) * 0.55}s`;
};

const monthName = info => t(info.nameNominative);
function labelOf(monthKey) {
  const { year, month } = parseMonthKey(monthKey);
  return `${t(MONTHS_NOMINATIVE[month - 1])} ${year}`;
}
const depthOpacity = tIdx => (tIdx === 0 ? 1 : Math.max(0.42, 1 - Math.abs(tIdx) * 0.13));
/**
 * Head opacity while the bloom / day page is in front. A closed bud is drawn pale, so it keeps 0.4;
 * an open flower at 0.4 still reads as a full coloured flower behind the month flower, so it goes
 * down to the bud's visual weight (and drops its marks, see `updateHead`).
 */
const DIM_OPEN = 0.2;
const DIM_BUD = 0.4;

/** Resolves once `el` is in the document (the stage appends it right after creation). */
function afterMount(el, fn, tries = 10) {
  queueMicrotask(() => {
    if (el.isConnected) fn();
    else if (tries > 0) requestAnimationFrame(() => afterMount(el, fn, tries - 1));
  });
}

// ── Scene ─────────────────────────────────────────────────────────────────

export function createGardenScene(ctx, initialProps) {
  let props = initialProps;
  let gone = false;
  let flowers = [];
  let items = [];
  const timers = new Set();
  const st = { entering: true, lastPlucked: props.pluckedMonth, returning: null, hoverMonth: null, firstRender: true };

  const later = (fn, ms) => {
    const id = setTimeout(() => { timers.delete(id); if (!gone) fn(); }, ms);
    timers.add(id);
  };

  // ── static skeleton ──
  const root = h('section', 'gs-garden');
  root.setAttribute('aria-label', t('Garden of months'));

  const header = h('div', 'gs-garden-header');
  header.setAttribute('aria-hidden', 'true');
  const annotation = h('div', 'gs-garden-annotation');
  const annoDiamond = h('span', 'gs-garden-anno-diamond');
  const annoText = h('span');
  annotation.append(annoDiamond, annoText, h('span', 'gs-garden-anno-rule'));
  header.append(annotation);

  const decor = h('div', 'gs-garden-decor');
  decor.setAttribute('aria-hidden', 'true');
  const strandSvg = svgEl('svg', { class: 'gs-garden-strand', focusable: 'false' });
  const strandFrame = svgEl('g');
  const strandFade = svgEl('g', { class: 'gs-garden-strandfade' });
  const lineSecond = svgEl('line', { class: 'gs-garden-hair', 'stroke-width': 0.7, 'stroke-opacity': 0.4 });
  const scrollG = svgEl('g');
  const helix = svgEl('path', { class: 'gs-garden-hair', fill: 'none', 'stroke-width': 0.9, 'stroke-opacity': 0.55 });
  const tickMain = svgEl('line', { class: 'gs-garden-hair', 'stroke-opacity': 0.55, 'stroke-width': 6 });
  const tickSecond = svgEl('line', { class: 'gs-garden-hair', 'stroke-opacity': 0.5, 'stroke-width': 10 });
  const lineMain = svgEl('line', { class: 'gs-garden-hair', 'stroke-width': 1.3 });
  scrollG.append(helix, tickMain, tickSecond);
  strandFade.append(lineSecond, scrollG, lineMain);
  strandFrame.append(strandFade);
  strandSvg.append(strandFrame);
  decor.append(strandSvg);

  const headsHost = h('div', 'gs-garden-heads');
  const hoverHost = h('div', 'gs-garden-hosts');
  const captionHost = h('div', 'gs-garden-caption');
  captionHost.setAttribute('aria-hidden', 'true');
  const captionShift = h('div', 'gs-garden-captionshift');
  captionHost.append(captionShift);
  const live = h('span', 'gs-sr-only');
  live.setAttribute('aria-live', 'polite');
  root.append(header, decor, headsHost, hoverHost, captionHost, live);

  // ── per-month parts ──
  const marks = new Map(); // monthKey → { el }
  const stalks = new Map();
  const heads = new Map();
  let hoverCap = null; // { key, el }
  let caption = null; // { key, el, brush, span, ... }
  let rail = null;
  let plate = null;

  function preview(monthKey, on) {
    const next = on ? monthKey : st.hoverMonth === monthKey ? null : st.hoverMonth;
    if (next === st.hoverMonth) return;
    st.hoverMonth = next;
    render();
  }
  function handleClick(flower) {
    if (flower.monthKey !== props.focusMonth) props.onFocusMonth?.(flower.monthKey);
    else if (!flower.info.isFuture) props.onOpenMonth?.(flower.monthKey);
  }

  // ── strand marks ──
  /** Rough drawn length of a strand label (display caps ≈ 0.95 em each, plus the "· SOON" suffix). */
  function labelWidth(name, fontSize, suffix) {
    return name.length * fontSize * 0.95 + (suffix ? 6 + (t('Soon').length + 2) * 9 * 0.9 : 0);
  }
  /** False when a label running along the strand from `node` would be cut by the viewport edge. */
  function labelFits(node, before, width, r) {
    const a = (r.L.angleDeg * Math.PI) / 180;
    const reach = (before ? 12 : 10) + width;
    const endX = node.x + (before ? -1 : 1) * reach * Math.cos(a);
    const endY = node.y + (before ? 1 : -1) * reach * Math.sin(a);
    const pad = 6;
    return endX >= pad && endX <= r.vp.width - pad && endY <= r.vp.height - pad && endY >= pad;
  }

  /** How a month's name is drawn along the strand (or `show: false`). */
  function labelSpec(item, r) {
    const { flower: { info }, t: tIdx, g } = item;
    const near = Math.abs(tIdx) === 1;
    const fontSize = r.compact ? (near ? 15 : 12) : near ? 22 : Math.abs(tIdx) === 2 ? 16 : 12;
    const before = tIdx < 0;
    const suffix = info.isFuture && !r.compact && Math.abs(tIdx) <= 2;
    const width = labelWidth(monthName(info), fontSize, suffix);
    const show = tIdx !== 0 && Math.abs(tIdx) <= (r.compact ? 1 : 5) && labelFits(g.node, before, width, r);
    return { show, fontSize, before, suffix, width };
  }

  /**
   * True when the year marker (under the strand, left of January's node) would run into
   * December's name, which is drawn under the strand to the right of its own node.
   */
  function yearMeetsPrevName(item, r) {
    const prev = items[items.indexOf(item) - 1];
    if (!prev || prev.t <= 0) return false;
    const spec = labelSpec(prev, r);
    if (!spec.show) return false;
    const gap = Math.hypot(item.g.node.x - prev.g.node.x, item.g.node.y - prev.g.node.y);
    return 10 + spec.width + 8 + 34 > gap;
  }

  function updateMark(mark, item, r) {
    const { flower, t: tIdx, g } = item;
    const { info } = flower;
    const rad = tIdx === 0 ? 7 : 3 + 2.5 * g.k;
    const tone = TONE_COLORS[info.tone];
    const near = Math.abs(tIdx) === 1;
    const { show: showName, fontSize, before, suffix } = labelSpec(item, r);
    const hovered = st.hoverMonth === flower.monthKey;
    const rot = `rotate(${-r.L.angleDeg})`;
    let html = '';
    if (tIdx === 0) {
      html += `<circle r="18" fill="none" stroke="${INK}" stroke-width="0.8"/>`;
      html += `<circle r="26" fill="none" stroke="${INK}" stroke-width="0.6" stroke-dasharray="1.5 4"/>`;
    }
    html += `<path d="M 0 ${-rad} L ${rad} 0 L 0 ${rad} L ${-rad} 0 Z" fill="${info.isFuture ? SNOW : tIdx === 0 ? tone.accent : INK}" stroke="${INK}" stroke-width="${info.isFuture || tIdx === 0 ? 1.2 : 0}"${info.isFuture ? ' stroke-dasharray="2 2"' : ''}/>`;
    // Year marker under the strand, left of the node: clear of the stem, the name and the focus rings.
    // When December's name already runs up to the node there, it moves above the strand instead
    // (January's own name is then below, to the right).
    if (info.month === 1 && tIdx !== 0 && labelFits(g.node, true, 34, r)) {
      const y = tIdx > 0 && yearMeetsPrevName(item, r) ? -8 : 16;
      html += `<text transform="${rot}" x="-8" y="${y}" text-anchor="end" fill="${INK_SOFT}" font-size="10" letter-spacing="2.5" font-weight="700" class="gs-garden-svgtext">${info.year}</text>`;
    }
    if (showName) {
      html += `<text transform="${rot}" x="${before ? -12 : 10}" y="${before ? -9 : fontSize + 8}" text-anchor="${before ? 'end' : 'start'}" fill="${near || hovered ? INK : INK_SOFT}" font-size="${fontSize}" class="gs-garden-svgdisplay">${escapeHtml(monthName(info))}`;
      if (suffix) html += `<tspan dx="6" font-size="9" letter-spacing="2" font-weight="700" class="gs-garden-svgtext">· ${escapeHtml(t('Soon').toUpperCase())}</tspan>`;
      html += '</text>';
    }
    if (changed(mark.el, 'html', html)) mark.el.innerHTML = html;

    const delay = r.growIn ? 200 + 50 * Math.abs(tIdx) : 0;
    if (!mark.placed) {
      mark.placed = true;
      setTo(mark.el, { x: g.node.x, y: g.node.y });
      mark.el.style.opacity = delay ? '0' : '1';
      if (delay) tweenProps(mark.el, { opacity: '1' }, r.reduce ? { duration: 0 } : { duration: 300, easing: DEFAULT_EASE }, delay);
      mark.pos = `${g.node.x},${g.node.y}`;
    } else if (mark.pos !== `${g.node.x},${g.node.y}`) {
      mark.pos = `${g.node.x},${g.node.y}`;
      animateTo(mark.el, { x: g.node.x, y: g.node.y }, SPRING_DRIFT);
    }
  }

  // ── stalks ──
  function createStalk() {
    const el = h('div', 'gs-garden-stalk');
    const sway = h('div', 'gs-garden-stalksway');
    const svg = svgEl('svg', { class: 'gs-garden-stalksvg', width: 1, height: 1, focusable: 'false' });
    const stem = svgEl('path', { class: 'gs-garden-stem', fill: 'none', 'stroke-linecap': 'round' });
    const leaves = [0, 1].map(() => svgEl('path', { class: 'gs-garden-leaf', 'stroke-width': 0.7, 'stroke-opacity': 0.55 }));
    svg.append(stem, ...leaves);
    sway.append(svg);
    el.append(sway);
    return { el, sway, svg, stem, leaves, torn: null, tornLeaving: null, first: true };
  }

  function updateStalk(sk, item, r) {
    const { flower, t: tIdx, g } = item;
    const first = sk.first;
    sk.first = false;
    const shape = stalkShape(g, flower.seed);
    const opacity = depthOpacity(tIdx);
    const plucked = flower.monthKey === props.pluckedMonth;
    const delay = 80 + 60 * Math.abs(tIdx);
    const morph = r.reduce ? { duration: 0 } : SPRING_DRIFT;

    // root: node position + fade
    if (first) {
      setTo(sk.el, { x: g.node.x, y: g.node.y });
      sk.el.style.opacity = String(r.growIn ? opacity : 0);
    } else if (changed(sk.el, 'pos', `${g.node.x},${g.node.y}`)) {
      animateTo(sk.el, { x: g.node.x, y: g.node.y }, SPRING_DRIFT);
    }
    if (changed(sk.el, 'opacity', opacity) && (!first || !r.growIn)) {
      tweenProps(sk.el, { opacity: String(opacity) }, r.reduce ? REDUCED : tween(400, EASE_OUT));
    }
    sk.sway.classList.toggle('g-sway', !r.reduce);
    swayStyle(sk.sway, flower.seed);

    // stem: d morph + drawn length
    sk.stem.setAttribute('stroke-width', String(shape.width));
    if (changed(sk.stem, 'd', shape.d)) morphD(sk.stem, shape.d, morph, first);
    if (first) {
      sk.stem.setAttribute('pathLength', '1');
      sk.stem.style.strokeDasharray = '1 1';
      sk.stem.style.strokeDashoffset = r.growIn ? '1' : '0';
    }
    if (changed(sk.stem, 'len', plucked)) {
      if (first && !plucked && !r.growIn) { /* already full */ } else {
        const to = String(1 - (plucked ? shape.tearAt : 1));
        const tr = r.reduce ? { duration: 0 } : plucked ? { duration: 120, easing: DEFAULT_EASE } : tween(700, EASE_OUT);
        tweenProps(sk.stem, { strokeDashoffset: to }, tr, !plucked && r.growIn ? delay : 0);
      }
    }

    // leaves
    sk.leaves.forEach((leaf, i) => {
      const ld = shape.leaves[i];
      const lf = first;
      if (changed(leaf, 'd', ld)) morphD(leaf, ld, morph, lf);
      leaf.classList.toggle('gs-garden-leaf--lime', i === 0 && item.t === 0);
      if (lf) {
        const ld2 = r.growIn ? delay + 400 + i * 100 : 0;
        leaf.style.opacity = '0';
        leaf.style.scale = r.growIn ? '0' : '1';
        tweenProps(leaf, { opacity: '1' }, r.reduce ? REDUCED : { duration: 300, easing: DEFAULT_EASE }, ld2);
        if (r.growIn) tweenProps(leaf, { scale: '1' }, r.reduce ? REDUCED : SPRING_SNAP, ld2);
      }
    });

    // pluck stub
    if (plucked) {
      if (!sk.torn) {
        sk.tornLeaving = null;
        sk.torn = buildTorn(sk, r);
      }
      updateTorn(sk, shape);
    } else if (sk.torn) {
      const tornG = sk.torn;
      sk.torn = null;
      const a = tweenProps(tornG, { opacity: '0' }, r.reduce ? REDUCED : { duration: 150, easing: DEFAULT_EASE }, r.reduce ? 0 : 80);
      done(a).then(() => { if (!sk.torn) tornG.remove(); else if (sk.torn !== tornG) tornG.remove(); });
    }
  }

  function buildTorn(sk, r) {
    const g = svgEl('g');
    g.style.opacity = '0';
    const stub = svgEl('path', { class: 'gs-garden-stub', 'stroke-width': 0.7 });
    g.append(stub);
    g.fibres = [-1, 1].map(dir => {
      const p = svgEl('path', { class: 'gs-garden-fibre', fill: 'none', 'stroke-opacity': 0.6, 'stroke-width': 0.8, 'stroke-linecap': 'round' });
      p.dir = dir;
      g.append(p);
      if (r.reduce) p.style.opacity = '0.6';
      else {
        setTo(p, { opacity: 0.9, x: 0, y: 0 });
        animateTo(p, { opacity: 0, x: dir * 18, y: -40 }, { duration: 1400, easing: 'ease-out' }, { delay: 200 + (dir > 0 ? 150 : 0) });
      }
      return p;
    });
    g.stub = stub;
    sk.svg.append(g);
    tweenProps(g, { opacity: '1' }, r.reduce ? REDUCED : { duration: 150, easing: DEFAULT_EASE }, r.reduce ? 0 : 80);
    return g;
  }

  function updateTorn(sk, shape) {
    const { tear, width } = shape;
    sk.torn.stub.setAttribute('d', tornEnd(tear, width * 1.1));
    sk.torn.fibres.forEach(p => {
      const dir = p.dir;
      p.setAttribute('d', `M ${f1(tear.x + dir * width * 0.4)} ${f1(tear.y - 3)} q ${f1(dir * 4)} -9 ${f1(dir * 2)} -16`);
    });
  }

  // ── heads ──
  function createHead(item, r, isReturning) {
    const { flower } = item;
    const m = flower.monthKey;
    const wrapper = h('div', 'gs-garden-head');
    const box = h('div', 'gs-garden-headbox');
    const layer = h('div', 'gs-garden-headlayer');
    const depth = h('div', 'gs-garden-headdepth');
    const sway = h('div', 'gs-garden-headsway');
    const ring = svgEl('svg', { class: 'gs-garden-ring', viewBox: '0 0 100 100', 'aria-hidden': 'true', focusable: 'false' });
    ring.append(svgEl('circle', { class: 'gs-garden-ringcircle', cx: 50, cy: 50, r: 25.25 }));
    const gerbera = createGerbera({
      petals: flower.petals, tone: flower.info.tone, mode: flower.info.isFuture ? 'bud' : isReturning ? 'half' : 'full',
      marks: Math.abs(item.t) <= 1, className: 'gs-garden-gerbera',
    });
    sway.append(gerbera.el);
    depth.append(sway);
    layer.append(depth);
    box.append(layer);
    const button = h('button', 'g-focus gs-garden-hit');
    button.type = 'button';
    button.dataset.monthButton = m;
    button.addEventListener('click', () => handleClick(head.flower));
    button.addEventListener('pointerenter', () => preview(m, true));
    button.addEventListener('pointerleave', () => preview(m, false));
    button.addEventListener('focus', () => {
      preview(m, true);
      if (m !== props.focusMonth && button.matches(':focus-visible')) props.onFocusMonth?.(m);
    });
    button.addEventListener('blur', () => preview(m, false));
    wrapper.append(box, button);
    headsHost.append(wrapper);
    const head = {
      m, flower, wrapper, box, layer, depth, sway, ring, gerbera, button, folded: isReturning,
      first: true, gerberaSig: null, item, leaving: false,
    };
    if (isReturning) later(() => { head.folded = false; render(); }, 40);
    return head;
  }

  function initialHeadState(head, item, r, target, isReturning) {
    const { g } = item;
    const m = head.m;
    const currentMonth = flowers.find(f => f.info.isCurrent)?.monthKey ?? null;
    const scale = target.width / HEAD_BOX;
    const place = (x, y, s, opacity) => {
      setTo(head.box, { x, y, scale: s });
      head.wrapper.style.opacity = String(opacity);
    };
    if (isReturning || (st.entering && m === currentMonth)) place(target.left, target.top, scale, 1);
    else if (r.reduce) place(target.left, target.top, scale, 0);
    else if (st.entering) place(g.node.x, g.node.y, 0, 0);
    else place(target.left, target.top, scale, 0);
    head.fromTitle = isReturning || (st.entering && m === currentMonth);
    head.skipFade = head.fromTitle;
  }

  function updateHead(head, item, r) {
    const { flower, t: tIdx, g } = item;
    const { info } = flower;
    const m = flower.monthKey;
    head.flower = flower;
    head.item = item;
    const isReturning = m === st.returning;
    const isFocused = tIdx === 0;
    const isHover = st.hoverMonth === m && !props.dimmed;
    const lift = isHover && !isFocused ? g.size * 0.05 : 0;
    const target = headBox(g, r.vp, props.dimmed, 1, lift, info.isFuture);
    const scale = target.width / HEAD_BOX;
    const first = head.first;
    if (first) initialHeadState(head, item, r, target, isReturning);
    const moveDelay = r.growIn && !isReturning ? 320 + 60 * Math.abs(tIdx) : 0;

    head.wrapper.style.zIndex = String(isReturning ? 40 : 30 - Math.abs(tIdx) * 2);

    // box: translate + scale of the fixed-size square
    if (changed(head.box, 'pose', `${target.left},${target.top},${scale}`)) {
      animateTo(head.box, { x: target.left, y: target.top, scale }, SPRING_DRIFT, { delay: moveDelay });
    }
    // fade in (first appearance only: later the target stays 1)
    if (first && !head.skipFade) {
      animateTo(head.wrapper, { opacity: 1 }, r.reduce ? REDUCED : tween(350, EASE_OUT), { delay: moveDelay });
    }
    // depth (initial = false: no fade on first render)
    const depthTarget = props.dimmed ? (info.isFuture ? DIM_BUD : DIM_OPEN) : depthOpacity(tIdx);
    if (first) {
      head.depth.style.opacity = String(depthTarget);
      changed(head.depth, 'o', depthTarget);
    } else if (changed(head.depth, 'o', depthTarget)) {
      animateTo(head.depth, { opacity: depthTarget }, r.reduce ? REDUCED : tween(450, EASE_OUT));
    }

    // sway about the stem's node
    const boxSize = g.size * (info.isFuture ? BUD_BOOST : 1);
    head.sway.classList.toggle('g-sway', !r.reduce);
    swayStyle(head.sway, flower.seed);
    head.sway.style.transformOrigin = `${f1(50 - (g.lean / boxSize) * 100)}% ${f1(50 + (g.stemH / boxSize) * 100)}%`;
    if (info.isFuture && !head.ring.isConnected) head.sway.prepend(head.ring);
    if (!info.isFuture && head.ring.isConnected) head.ring.remove();

    // flower drawing
    const mode = info.isFuture ? 'bud' : head.folded ? 'half' : 'full';
    const marksOn = Math.abs(tIdx) <= 1 && !props.dimmed;
    const sig = `${mode}|${marksOn}|${info.tone}`;
    if (head.petalsRef !== flower.petals || head.gerberaSig !== sig) {
      if (!first) head.gerbera.update({ petals: flower.petals, tone: info.tone, mode, marks: marksOn });
      head.petalsRef = flower.petals;
      head.gerberaSig = sig;
    }

    // hit target (centre of the head, at least 44 px)
    const c = { x: target.left + target.width / 2, y: target.top + target.height / 2 };
    const hit = Math.max(44, target.width * 0.84);
    head.button.style.width = `${hit}px`;
    head.button.style.height = `${hit}px`;
    if (first) setTo(head.button, { x: c.x - hit / 2, y: c.y - hit / 2 });
    else if (changed(head.button, 'pose', `${c.x},${c.y},${hit}`)) animateTo(head.button, { x: c.x - hit / 2, y: c.y - hit / 2 }, SPRING_DRIFT, { delay: moveDelay });
    head.button.setAttribute('aria-label', monthFlowerLabel(info));
    setAttrs(head.button, {
      'aria-current': flower.info.isCurrent ? 'date' : null,
      'aria-disabled': info.isFuture ? 'true' : null,
      tabindex: isFocused ? '0' : '-1',
    });
    head.button.classList.toggle('gs-garden-hit--blocked', info.isFuture && isFocused);

    if (first) {
      head.first = false;
      head.petalsRef = flower.petals;
      const id = `flower-${m}`;
      const arrives = head.fromTitle;
      afterMount(head.layer, () => {
        if (head.leaving || heads.get(m) !== head) return;
        if (arrives) ctx.layout.morph(id, head.layer);
        else ctx.layout.register(id, head.layer);
      });
    }
  }

  function disposeHead(head) {
    head.leaving = true;
    ctx.layout.release(`flower-${head.m}`, head.layer);
    head.wrapper.remove();
  }

  /** The AnimatePresence "gone" variant of one head; resolves when it has played. */
  function exitHead(head, toTitle, r) {
    const m = head.m;
    head.leaving = true;
    const w = head.wrapper;
    const currentMonth = flowers.find(f => f.info.isCurrent)?.monthKey ?? null;
    const jobs = [];
    if (r.reduce) jobs.push(done(animateTo(w, { opacity: 0 }, REDUCED)));
    else if (props.pluckedMonth === m) { disposeHead(head); return Promise.resolve(); }
    else if (toTitle) {
      if (m === currentMonth) jobs.push(done(animateTo(w, { opacity: 0 }, tween(120, DEFAULT_EASE))));
      else {
        const tr = tween(300 * BACK_SPEED, EASE_WIPE);
        const delay = (4 - Math.min(Math.abs(head.item.t), 4)) * 25 * BACK_SPEED;
        const node = head.item.g.node;
        jobs.push(done(animateTo(head.box, { x: node.x, y: node.y, scale: 0 }, tr, { delay })));
        jobs.push(done(animateTo(w, { opacity: 0 }, tr, { delay })));
      }
    } else jobs.push(done(animateTo(w, { opacity: 0 }, tween(250, DEFAULT_EASE))));
    return Promise.all(jobs).then(() => disposeHead(head));
  }

  // ── hover caption ──
  function updateHoverCaption(r, hoveredItem) {
    const key = hoveredItem ? hoveredItem.flower.monthKey : null;
    if (hoverCap && hoverCap.key !== key) {
      const old = hoverCap;
      hoverCap = null;
      done(animateTo(old.el, { opacity: 0 }, tween(100, DEFAULT_EASE))).then(() => old.el.remove());
    }
    if (!hoveredItem) return;
    const { flower, g } = hoveredItem;
    const future = flower.info.isFuture;
    if (!hoverCap) {
      const tag = createSkewTag({
        text: `${labelOf(flower.monthKey)}${future ? ` · ${t('soon')}` : ''}`,
        tone: future ? 'paper' : 'ink',
        className: future ? 'gs-garden-dashed' : undefined,
      });
      const el = h('div', 'gs-garden-hovercap', [tag.el]);
      el.setAttribute('aria-hidden', 'true');
      hoverCap = { key, el };
      hoverHost.append(el);
      if (r.reduce) setTo(el, { opacity: 0, x: '-50%' });
      else setTo(el, { opacity: 0, x: '-50%', y: 8, skewX: -10 });
      animateTo(el, { opacity: 1, x: '-50%', y: 0, skewX: 0 }, SPRING_SNAP);
    }
    hoverCap.el.style.left = `${g.node.x + g.lean}px`;
    hoverCap.el.style.top = `${g.node.y - g.stemH - g.size * 0.62 - 34}px`;
  }

  // ── focus caption ──
  function buildCaption(flower, nameSize, r, delay, animate) {
    const { info } = flower;
    const el = h('div', 'gs-garden-cap');
    const tags = h('div', 'gs-garden-captags');
    tags.append(createSkewTag({ text: String(info.year), tone: 'ink' }).el);
    if (info.isCurrent) tags.append(createSkewTag({ text: t('This month'), tone: 'crimson' }).el);
    if (info.isFuture) tags.append(createSkewTag({ text: t('Soon'), tone: 'paper', className: 'gs-garden-dashed' }).el);
    const nameBox = h('div', 'gs-garden-capname');
    const brush = h('div', 'gs-garden-capbrush');
    const stroke = createBrushStroke({ color: TONE_COLORS[info.tone].accent, variant: info.month % 3, bristles: false, className: 'gs-garden-capstroke' });
    brush.append(stroke.el);
    const span = h('span', 'gs-garden-capword');
    nameBox.append(brush, span);
    const line = h('div', 'gs-garden-capline');
    const diamond = h('span', 'gs-garden-capdiamond');
    const days = h('span', 'gs-garden-capdays');
    line.append(diamond, days, h('span', 'gs-garden-caprule'));
    el.append(tags, nameBox, line);
    captionShift.append(el);
    if (animate) {
      if (r.reduce) {
        setTo(el, { opacity: 0 });
        setTo(brush, { opacity: 0 });
        animateTo(el, { opacity: 1 }, REDUCED);
        animateTo(brush, { opacity: 1 }, REDUCED);
      } else {
        setTo(el, { opacity: 0, x: -56, skewX: -16 });
        animateTo(el, { opacity: 1, x: 0, skewX: 0 }, SPRING_SNAP, { delay });
        setTo(brush, { clipPath: 'inset(-30% 100% -30% -6%)' });
        animateTo(brush, { clipPath: 'inset(-30% -6% -30% -6%)' }, tween(280, EASE_OUT), { delay });
        setTo(span, { scale: 1.12, rotate: -5 });
        animateTo(span, { scale: 1, rotate: 0 }, SPRING_SNAP, { delay: delay + 60 });
      }
    }
    return { key: flower.monthKey, el, brush, span, days, stroke, diamond, nameBox };
  }

  function exitCaption(cap, r) {
    const jobs = [];
    if (r.reduce) {
      jobs.push(done(animateTo(cap.el, { opacity: 0 }, REDUCED)));
      animateTo(cap.brush, { opacity: 0 }, REDUCED);
    } else {
      jobs.push(done(animateTo(cap.el, { opacity: 0, x: 70, skewX: -12 }, tween(200, EASE_WIPE))));
      animateTo(cap.brush, { clipPath: 'inset(-30% -6% -30% 100%)' }, tween(160, EASE_WIPE));
    }
    Promise.all(jobs).then(() => cap.el.remove());
  }

  function updateCaption(r, focused, nameSize) {
    if (caption && (!focused || caption.key !== focused.monthKey)) {
      exitCaption(caption, r);
      caption = null;
    }
    if (!focused) return;
    if (!caption) caption = buildCaption(focused, nameSize, r, r.growIn ? 450 : 0, !(st.firstRender && r.reduce));
    const { info } = focused;
    const tone = TONE_COLORS[info.tone];
    caption.nameBox.style.marginLeft = `${r.compact ? 4 : nameSize * 0.12}px`;
    // The tags sit on the slab's top edge, just clear of the cap line (scales with the name).
    caption.nameBox.style.marginTop = `${f1(10 - nameSize * 0.11)}px`;
    caption.span.style.fontSize = `${nameSize}px`;
    caption.span.style.color = tone.ink;
    caption.span.style.textShadow = `0.04em 0.045em 0 ${tone.ink === SNOW ? INK : SNOW}`;
    caption.span.textContent = monthName(info);
    caption.days.textContent = info.isFuture ? t('Bud') : recordedDaysLabel(info.recordedDays);
  }

  // ── month timeline (desktop) ──
  function buildRail() {
    const nav = h('nav', 'gs-garden-rail');
    nav.setAttribute('aria-label', t('Month timeline'));
    const hair = h('span', 'gs-garden-railhair');
    hair.setAttribute('aria-hidden', 'true');
    nav.append(hair);
    return { el: nav, buttons: new Map(), first: true };
  }

  function updateRail(r) {
    if (r.compact) {
      if (rail) { rail.el.remove(); rail = null; }
      return;
    }
    if (!rail) {
      rail = buildRail();
      root.insertBefore(rail.el, live);
      rail.el.style.opacity = '0';
    }
    const keys = flowers.map(f => f.monthKey);
    rail.buttons.forEach((b, k) => { if (!keys.includes(k)) { b.el.remove(); rail.buttons.delete(k); } });
    flowers.forEach(flower => {
      const m = flower.monthKey;
      const { info } = flower;
      let b = rail.buttons.get(m);
      if (!b) {
        const el = h('button', 'g-focus gs-garden-railbtn');
        el.type = 'button';
        el.dataset.railMonth = m;
        el.addEventListener('click', () => props.onFocusMonth?.(m));
        el.addEventListener('pointerenter', () => preview(m, true));
        el.addEventListener('pointerleave', () => preview(m, false));
        const dWrap = h('span', 'gs-garden-raildiamondwrap');
        dWrap.setAttribute('aria-hidden', 'true');
        const diamond = h('span');
        dWrap.append(diamond);
        const letter = h('span');
        letter.setAttribute('aria-hidden', 'true');
        el.append(dWrap, letter);
        b = { el, diamond, letter, year: null, first: true };
        rail.buttons.set(m, b);
      }
      const on = m === props.focusMonth;
      const accent = TONE_COLORS[info.tone];
      b.el.setAttribute('aria-label', labelOf(m));
      setAttrs(b.el, { 'aria-current': on ? 'true' : null, tabindex: on ? '0' : '-1' });
      if (info.month === 1 && !b.year) {
        b.year = h('span', 'gs-garden-railyear');
        b.year.setAttribute('aria-hidden', 'true');
        b.el.prepend(b.year);
      }
      if (b.year) b.year.textContent = String(info.year);
      b.diamond.className = `gs-garden-raildiamond ${info.isFuture ? 'is-future' : on ? 'is-on' : 'is-off'}`;
      b.diamond.style.background = on && !info.isFuture ? accent.accent : '';
      const size = on ? 11 : 6;
      if (b.first) { b.diamond.style.width = `${size}px`; b.diamond.style.height = `${size}px`; }
      else if (changed(b.diamond, 'size', size)) animateTo(b.diamond, { width: size, height: size }, r.reduce ? { duration: 0 } : SPRING_SNAP);
      changed(b.diamond, 'size', size);
      b.first = false;
      b.letter.className = `gs-garden-railletter ${on ? 'is-on' : info.isCurrent ? 'is-current' : 'is-off'}`;
      b.letter.textContent = t(MONTHS_NOMINATIVE[info.month - 1])[0];
      rail.el.append(b.el);
    });
    const target = props.dimmed ? 0 : 1;
    if (changed(rail.el, 'o', target)) {
      animateTo(rail.el, { opacity: target }, r.reduce ? REDUCED : tween(350, DEFAULT_EASE), { delay: st.entering ? 450 : 0 });
    }
  }

  // ── bottom-right plate ──
  function updatePlate(r, focused, focusIndex) {
    if (r.compact || !focused) {
      if (plate) { plate.el.remove(); plate = null; }
      return;
    }
    const value = `${String(focusIndex + 1).padStart(2, '0')}/${props.months.length}`;
    if (!plate) {
      const counter = createCounterPlate({ label: t('Month'), value });
      const el = h('div', 'gs-garden-plate', [counter.el]);
      el.setAttribute('aria-hidden', 'true');
      root.insertBefore(el, live);
      plate = { el, counter, value };
      setTo(el, r.reduce ? { opacity: 0 } : { opacity: 0, x: 40 });
    } else if (plate.value !== value) {
      plate.value = value;
      plate.counter.update({ value });
    }
    const target = props.dimmed ? 0 : 1;
    if (changed(plate.el, 'o', target)) {
      animateTo(plate.el, { opacity: target, x: 0 }, r.reduce ? REDUCED : SPRING_SNAP, { delay: st.entering ? 500 : 0 });
    }
  }

  // ── strand + stems layer ──
  function updateStrand(r, focusIndex) {
    const { L, vp } = r;
    const W = vp.width;
    const H = vp.height;
    strandSvg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    strandFrame.setAttribute('transform', `translate(${f1(L.anchor.x)} ${f1(L.anchor.y)}) rotate(${-L.angleDeg})`);
    const period = L.base * 0.6;
    const reach = Math.hypot(W, H) * 1.4;
    const second = r.compact ? 22 : 30;
    const end = reach + props.months.length * period;
    setAttrs(lineSecond, { x1: -reach, x2: reach, y1: second, y2: second });
    setAttrs(lineMain, { x1: -reach, x2: reach, y1: 0, y2: 0 });
    setAttrs(tickMain, { x1: -reach, x2: end, y1: 0, y2: 0, 'stroke-dasharray': `1 ${f1(period / 8 - 1)}` });
    setAttrs(tickSecond, { x1: -reach, x2: end, y1: second, y2: second, 'stroke-dasharray': `1.2 ${f1(period / 2 - 1.2)}` });
    helix.setAttribute('d', helixPath(-reach, end, period, r.compact ? 9 : 13));
    const scroll = -focusIndex * period;
    if (!scrollG.dataset.placed) {
      scrollG.dataset.placed = '1';
      setTo(scrollG, { x: scroll });
      changed(scrollG, 'x', scroll);
      // entrance: the strand draws out from its middle
      setTo(strandFade, r.growIn ? { opacity: 0, scaleX: 0 } : { opacity: 0 });
      animateTo(strandFade, { opacity: 1, scaleX: 1 }, r.reduce ? REDUCED : tween(700, EASE_OUT));
    } else if (changed(scrollG, 'x', scroll)) {
      animateTo(scrollG, { x: scroll }, SPRING_DRIFT);
    }
    // recede while the bloom / day page is in front
    const recede = props.dimmed ? { scale: DIM_SCALE, x: DIM_SHIFT * W, opacity: 0.24 } : { scale: 1, x: 0, opacity: 1 };
    const target = r.reduce ? { opacity: recede.opacity } : recede;
    const key = JSON.stringify(target);
    if (!decor.dataset.placed) { decor.dataset.placed = '1'; setTo(decor, target); changed(decor, 'r', key); }
    else if (changed(decor, 'r', key)) animateTo(decor, target, r.reduce ? REDUCED : SPRING_DRIFT);
  }

  // ── header ──
  function updateHeader(r) {
    const compact = r.compact;
    header.classList.toggle('gs-garden-header--compact', compact);
    annotation.classList.toggle('gs-garden-annotation--compact', compact);
    annoText.textContent = `${labelOf(props.months[0])} — ${labelOf(props.months[props.months.length - 1])}`;
    const target = { opacity: props.dimmed ? 0 : 1, y: props.dimmed && !r.reduce ? -24 : 0 };
    if (!header.dataset.placed) { header.dataset.placed = '1'; setTo(header, target); changed(header, 't', JSON.stringify(target)); }
    else if (changed(header, 't', JSON.stringify(target))) animateTo(header, target, r.reduce ? REDUCED : tween(400, EASE_OUT));
    if (!annotation.dataset.placed) {
      annotation.dataset.placed = '1';
      setTo(annotation, r.reduce ? { opacity: 0 } : { opacity: 0, x: -30 });
      animateTo(annotation, { opacity: 1, x: 0 }, SPRING_SNAP, { delay: 300 });
    }
  }

  // ── render ──
  function computeFlowers() {
    const prev = new Map(flowers.map(f => [f.monthKey, f]));
    flowers = props.months.map(m => {
      const petals = monthPetals(m, props.entries);
      const old = prev.get(m);
      // keep the old array when nothing changed, so the drawing is not updated for nothing
      const same = old && JSON.stringify(old.petals) === JSON.stringify(petals);
      return { monthKey: m, info: monthInfo(m, props.entries), petals: same ? old.petals : petals, seed: monthSeed(m) };
    });
  }

  function render() {
    if (gone) return;
    const reduce = prefersReducedMotion();
    const vp = props.viewport;
    const { width: W, height: H, compact } = vp;
    const L = lineLayout(vp);
    const growIn = st.entering && !reduce;
    const r = { reduce, vp, L, compact, growIn };

    // a head put back from the bloom re-folds from a half fan
    if (props.pluckedMonth !== st.lastPlucked) {
      const was = st.lastPlucked;
      st.lastPlucked = props.pluckedMonth;
      st.returning = was && props.pluckedMonth === null && ctx.nav.get().direction === -1 ? was : null;
      if (st.returning) {
        const key = st.returning;
        later(() => { if (st.returning === key) { st.returning = null; render(); } }, 900);
      }
    }

    const rawFocus = props.months.indexOf(props.focusMonth);
    const focusIndex = rawFocus >= 0 ? rawFocus : Math.max(0, props.months.length - 3);
    const focused = flowers[focusIndex];
    items = flowers.map((flower, index) => {
      const tIdx = index - focusIndex;
      return { flower, t: tIdx, g: geomAt(tIdx, L, vp) };
    });
    root.inert = Boolean(props.dimmed);

    updateHeader(r);
    updateStrand(r, focusIndex);

    // marks and stalks (created in month order)
    const keys = new Set(items.map(i => i.flower.monthKey));
    marks.forEach((v, k) => { if (!keys.has(k)) { v.el.remove(); marks.delete(k); } });
    stalks.forEach((v, k) => { if (!keys.has(k)) { v.el.remove(); stalks.delete(k); } });
    items.forEach(item => {
      const m = item.flower.monthKey;
      let mark = marks.get(m);
      if (!mark) { mark = { el: svgEl('g'), placed: false }; marks.set(m, mark); strandSvg.append(mark.el); }
      updateMark(mark, item, { ...r, growIn });
    });
    items.forEach(item => {
      const m = item.flower.monthKey;
      let sk = stalks.get(m);
      if (!sk) { sk = createStalk(); stalks.set(m, sk); decor.append(sk.el); }
      updateStalk(sk, item, r);
    });

    // heads (the plucked month shows its stub instead)
    heads.forEach((head, m) => {
      if (!keys.has(m) || m === props.pluckedMonth) {
        heads.delete(m);
        if (m === props.pluckedMonth) { disposeHead(head); return; }
        head.leaving = true;
        done(animateTo(head.wrapper, { opacity: 0 }, r.reduce ? REDUCED : tween(250, DEFAULT_EASE))).then(() => disposeHead(head));
      }
    });
    items.forEach(item => {
      const m = item.flower.monthKey;
      if (m === props.pluckedMonth) return;
      let head = heads.get(m);
      if (!head) {
        head = createHead(item, r, m === st.returning);
        heads.set(m, head);
      }
      updateHead(head, item, r);
    });

    // captions
    const hovered = st.hoverMonth && st.hoverMonth !== props.focusMonth ? flowers.find(f => f.monthKey === st.hoverMonth) : undefined;
    const hoveredItem = hovered ? items.find(i => i.flower.monthKey === hovered.monthKey) : undefined;
    updateHoverCaption(r, hoveredItem && !props.dimmed ? hoveredItem : null);

    const nameLen = focused ? monthName(focused.info).length * 0.9 : 8;
    const nameSize = compact ? Math.min(50, (W * 0.76) / nameLen) : Math.min(106, (W * 0.56) / nameLen);
    if (compact) { captionHost.style.left = '18px'; captionHost.style.right = '18px'; captionHost.style.top = `${H * 0.77}px`; }
    else { captionHost.style.left = `${W * 0.316}px`; captionHost.style.right = ''; captionHost.style.top = `${H * 0.74}px`; }
    const capTarget = { opacity: props.dimmed ? 0 : 1 };
    if (!captionHost.dataset.placed) { captionHost.dataset.placed = '1'; setTo(captionHost, capTarget); changed(captionHost, 'o', props.dimmed); }
    else if (changed(captionHost, 'o', props.dimmed)) animateTo(captionHost, capTarget, r.reduce ? REDUCED : tween(250, DEFAULT_EASE));
    const shiftTarget = { x: props.dimmed && !r.reduce ? -40 : 0 };
    if (!captionShift.dataset.placed) { captionShift.dataset.placed = '1'; setTo(captionShift, shiftTarget); changed(captionShift, 'x', shiftTarget.x); }
    else if (changed(captionShift, 'x', shiftTarget.x)) animateTo(captionShift, shiftTarget, r.reduce ? REDUCED : SPRING_DRIFT);
    updateCaption(r, focused, nameSize);

    updateRail(r);
    updatePlate(r, focused, focusIndex);
    live.textContent = focused && !props.dimmed ? monthFlowerLabel(focused.info) : '';
    st.firstRender = false;
  }

  // ── mount ──
  computeFlowers();
  setTo(root, { opacity: 0 });
  render();
  animateTo(root, { opacity: 1 }, tween(300, EASE_OUT));
  later(() => { st.entering = false; render(); }, 1100);

  return {
    el: root,

    update(next) {
      if (gone) return;
      props = { ...props, ...next };
      computeFlowers();
      render();
    },

    /** The exit: heads shrink back into their nodes (or fade), then the section fades out. */
    leave() {
      if (gone) return Promise.resolve();
      const reduce = prefersReducedMotion();
      const toTitle = ctx.nav.get().scene === 'title';
      gone = true;
      timers.forEach(clearTimeout);
      timers.clear();
      const r = { reduce };
      const jobs = [];
      const fade = reduce ? REDUCED : { duration: 0.26 * BACK_SPEED * 1000, easing: DEFAULT_EASE };
      jobs.push(done(animateTo(root, { opacity: 0 }, fade, { delay: reduce ? 0 : 0.24 * BACK_SPEED * 1000 })));
      heads.forEach(head => jobs.push(exitHead(head, toTitle, r)));
      if (hoverCap) hoverCap.el.remove();
      return Promise.all(jobs).then(() => {});
    },
  };
}
