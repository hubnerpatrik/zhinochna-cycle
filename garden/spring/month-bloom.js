// garden/spring/month-bloom.js — the plucked month flower, composed like a painted calendar page.
// ─────────────────────────────────────────────
// The month name cropped by the top edge, a big half gerbera on the right (hub right, one petal
// per calendar day fanning left), focusable petal twins laid over the drawn petals, and a white
// paper panel on the left with the lifted day in huge Didone numerals. Port of month-bloom.tsx.
//   createMonthBloom(ctx, props) → { el, update(props), leave() }
//   props = { monthKey, focusDay, detachedDay, dimmed, onFocusDay, onOpenDay, viewport, entries }
// Enter/exit animations follow the prototype's initial/animate/exit props; the shared flower
// element is claimed through ctx.layout.morph('flower-YYYY-MM', layer).

import { t } from '../../i18n.js';
import { WEEKDAYS } from './dates.js';
import { monthInfo, monthPetals } from './garden-model.js';
import { bloomLayout, bloomPoint, petalAngle } from './geometry.js';
import {
  EASE_OUT, EASE_WIPE, REDUCED, SPRING_PLUCK, SPRING_SNAP,
  animateTo, drawPath, play, prefersReducedMotion, setPathLength, setTo, tween,
} from './motion.js';
import { DATA_COLORS, INK, TONE_COLORS } from './palette.js';
import {
  createBrushStroke, createCompassLines, createCroppedTitle, createKeyHints, createPaintBlot, createSkewTag,
} from './atl.js';
import { createGerbera } from './gerbera.js';
import {
  COUNTER_BLOT, bezier, compassReach, factsOf, headerMetrics, noteOf, panelBox, raggedEdge,
} from './month-bloom-model.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const EASE_DEFAULT = 'ease-in-out'; // motion's default tween ease
const px = n => `${n}px`;
let uidCounter = 0;
const nextUid = () => `gsm${++uidCounter}`;

function h(tag, className, attrs) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (attrs) for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
}

function svgEl(tag, className, attrs) {
  const node = document.createElementNS(SVG_NS, tag);
  if (className) node.setAttribute('class', className);
  if (attrs) for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
}

const settled = animation => (animation ? animation.finished.catch(() => {}) : Promise.resolve());
const ms = seconds => Math.round(seconds * 1000);

/** motion `initial` → `animate` on one element (skipped when `instant`). */
function enter(el, from, to, transition, delay = 0, instant = false) {
  if (instant) { setTo(el, to); return null; }
  setTo(el, from);
  return animateTo(el, to, transition, { delay });
}

/** AnimatePresence mode="popLayout": freeze the leaving node where it is, play its exit, drop it. */
function popOut(el, target, transition) {
  if (el.offsetParent) {
    Object.assign(el.style, {
      position: 'absolute', top: px(el.offsetTop), left: px(el.offsetLeft),
      width: px(el.offsetWidth), height: px(el.offsetHeight), pointerEvents: 'none',
    });
  }
  const done = () => el.remove();
  const animation = animateTo(el, target, transition);
  if (!animation) done();
  else animation.finished.then(done, done);
}

/* ── Glyphs ───────────────────────────────────────────────────────────────── */

const PETAL_GLYPH = 'M0 6.5 C 3.6 3, 3.6 -3.5, 1.4 -6.5 L 0 -5.6 L -1.4 -6.5 C -3.6 -3.5, -3.6 3, 0 6.5 Z';

function glyphMarkup(kind, uid) {
  switch (kind) {
    case 'menstruation': return `<path d="M0 -6.5 C 3.6 -1.6, 4.4 1.4, 0 5.8 C -4.4 1.4, -3.6 -1.6, 0 -6.5 Z" fill="${DATA_COLORS.menstruation}"/>`;
    case 'spotting': return `<path d="M0 -6 C 3.4 -1.6, 4.2 1.2, 0 5.4 C -4.2 1.2, -3.4 -1.6, 0 -6 Z" fill="none" stroke="${DATA_COLORS.spotting}" stroke-width="1.4" stroke-dasharray="1.2 1.4"/>`;
    case 'fertile': return `<defs><pattern id="gh-${uid}" width="2.6" height="2.6" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><line x1="0" y1="0" x2="0" y2="2.6" stroke="${DATA_COLORS.fertile}" stroke-width="1.2"/></pattern></defs><rect x="-5.5" y="-5.5" width="11" height="11" rx="1.5" fill="url(#gh-${uid})" stroke="${DATA_COLORS.fertile}" stroke-width="0.9"/>`;
    case 'temp': return `<circle r="4.2" fill="none" stroke="${DATA_COLORS.temp}" stroke-width="1.8"/>`;
    case 'peak': return `<path d="M0 -6.5 L 1.8 -1.8 L 6.5 0 L 1.8 1.8 L 0 6.5 L -1.8 1.8 L -6.5 0 L -1.8 -1.8 Z" fill="${DATA_COLORS.peak}"/>`;
    case 'today': return `<circle r="2.8" fill="var(--g-snow)" stroke="${INK}" stroke-width="1.2"/><circle r="1" fill="${INK}"/><circle r="5.8" fill="none" stroke="${INK}" stroke-width="0.9"/>`;
    case 'empty': return `<path d="${PETAL_GLYPH}" fill="var(--g-snow)" stroke="${INK}" stroke-opacity="0.6" stroke-width="1"/>`;
    case 'future': return `<path d="${PETAL_GLYPH}" fill="none" stroke="${INK}" stroke-opacity="0.7" stroke-width="1" stroke-dasharray="2 1.6"/>`;
    case 'mucus': return '<path d="M-5.5 1 C -3.5 -3, -1.5 -3, 0 0 S 3.5 3, 5.5 -1" fill="none" stroke="var(--g-teal-deep)" stroke-width="1.5" stroke-linecap="round"/>';
    case 'cervix': return `<circle r="4.6" fill="none" stroke="${TONE_COLORS.sakura.deep}" stroke-width="1.3"/><circle r="1.5" fill="${TONE_COLORS.sakura.deep}"/>`;
    case 'sex': return `<path d="M0 -5 L 5 0 L 0 5 L -5 0 Z" fill="none" stroke="${INK}" stroke-width="1.3"/>`;
    case 'note': return `<path d="M-5 -4 H 5 M -5 0 H 5 M -5 4 H 2" stroke="${INK}" stroke-width="1.2" stroke-linecap="round"/>`;
    default: return '';
  }
}

function createGlyph(kind, className) {
  const svg = svgEl('svg', className, { viewBox: '-8 -8 16 16', 'aria-hidden': 'true', focusable: 'false' });
  svg.innerHTML = glyphMarkup(kind, nextUid());
  return svg;
}

const LEGEND = [
  { kind: 'menstruation', label: 'period' },
  { kind: 'spotting', label: 'spotting' },
  { kind: 'fertile', label: 'fertile (marked by hand)' },
  { kind: 'temp', label: 'temperature' },
  { kind: 'peak', label: 'peak' },
  { kind: 'empty', label: 'no record' },
  { kind: 'future', label: 'future day' },
  { kind: 'today', label: 'today' },
];

/* ── Stem ─────────────────────────────────────────────────────────────────── */

const LEAF = 'M0 0 C 10 -11, 30 -13, 46 0 C 30 9, 10 9, 0 0 Z';

function stemMarkup({ layout, width, height, compact }, uid) {
  const { hx, hy, R } = layout;
  const p0 = { x: hx, y: hy };
  const end = compact ? { x: hx + 6, y: height - 10 } : { x: Math.min(width - 24, hx + width * 0.05), y: height - 52 };
  const p1 = compact ? { x: hx - 2, y: hy + (end.y - hy) * 0.35 } : { x: hx + width * 0.004, y: hy + height * 0.16 };
  const p2 = compact ? { x: hx + 5, y: hy + (end.y - hy) * 0.7 } : { x: hx + width * 0.05, y: end.y - height * 0.14 };
  const d = `M ${p0.x} ${p0.y} C ${p1.x} ${p1.y}, ${p2.x} ${p2.y}, ${end.x} ${end.y}`;
  const sw = Math.max(5, R * 0.03);
  const tail = bezier(p0, p1, p2, end, 1);
  const leafScale = Math.max(0.6, R / 260);
  const leaves = compact ? [] : [{ t: 0.5, side: -1 }, { t: 0.72, side: 1 }];
  const leafMarkup = leaves.map(({ t: at, side }) => {
    const b = bezier(p0, p1, p2, end, at);
    return `<g transform="translate(${b.p.x} ${b.p.y}) rotate(${b.angle + side * 128}) scale(${leafScale})"><path d="${LEAF}" fill="url(#leaf-${uid})" stroke="${INK}" stroke-width="1.1"/><path d="M2 0 C 16 -2, 30 -2, 42 0" fill="none" stroke="${INK}" stroke-opacity="0.5" stroke-width="0.7"/></g>`;
  }).join('');
  return `<defs>
    <linearGradient id="stem-${uid}" gradientUnits="userSpaceOnUse" x1="${p0.x}" y1="${p0.y}" x2="${end.x}" y2="${end.y}"><stop offset="0%" stop-color="#3f7a3a"/><stop offset="60%" stop-color="#5e9a4e"/><stop offset="100%" stop-color="#b5c92b"/></linearGradient>
    <linearGradient id="leaf-${uid}" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#4a8a40"/><stop offset="100%" stop-color="#b5c92b"/></linearGradient>
  </defs>${leafMarkup}
  <path d="${d}" fill="none" stroke="${INK}" stroke-width="${sw + 2.4}" stroke-linecap="round"/>
  <path d="${d}" fill="none" stroke="url(#stem-${uid})" stroke-width="${sw}" stroke-linecap="butt"/>
  <path d="${d}" fill="none" stroke="#fffdf8" stroke-opacity="0.45" stroke-width="${Math.max(1, sw * 0.2)}" transform="translate(-1 0)"/>
  <g transform="translate(${end.x} ${end.y}) rotate(${tail.angle - 90})">
    <path d="M ${-sw / 2} -2 L ${-sw * 0.3} ${sw * 0.7} L ${-sw * 0.05} ${sw * 0.2} L ${sw * 0.18} ${sw * 0.95} L ${sw * 0.35} ${sw * 0.25} L ${sw / 2} -2 Z" fill="#e8efbb" stroke="${INK}" stroke-width="1" stroke-linejoin="round"/>
    <path d="M ${-sw * 0.2} ${sw * 0.4} l -2 ${sw * 0.7} M ${sw * 0.1} ${sw * 0.6} l 1.5 ${sw * 0.8}" stroke="#5e9a4e" stroke-width="0.9"/>
  </g>`;
}

/** The green stem: it tenses, shakes and relaxes once, and ends in a torn end. */
function createStem(initial) {
  const uid = nextUid();
  const el = h('div', 'gs-month-fill gs-month-stem', { 'aria-hidden': 'true' });
  const scope = h('div', 'gs-month-fill');
  const svg = svgEl('svg', 'gs-month-fill', { 'aria-hidden': 'true', focusable: 'false' });
  scope.append(svg);
  el.append(scope);
  let cancelled = false;

  function update(next) {
    svg.setAttribute('viewBox', `0 0 ${next.width} ${next.height}`);
    svg.innerHTML = stemMarkup(next, uid);
    scope.style.transformOrigin = `${next.layout.hx}px ${next.layout.hy}px`;
  }

  async function shake() {
    await settled(animateTo(scope, { scaleY: 1.06 }, tween(140, 'ease-out')));
    if (cancelled) return;
    await play(scope, [{ rotate: '0deg' }, { rotate: '1.5deg' }, { rotate: '-1.5deg' }, { rotate: '1.5deg' }, { rotate: '-1.5deg' }, { rotate: '0deg' }], { duration: 240, easing: 'linear', fill: 'none' });
    if (cancelled) return;
    animateTo(scope, { scaleY: 1 }, SPRING_PLUCK);
  }

  update(initial);
  setTo(el, { opacity: 0 });
  animateTo(el, { opacity: 1, y: 0 }, tween(200, EASE_DEFAULT));
  if (!prefersReducedMotion()) void shake();

  return {
    el,
    update,
    leave() {
      cancelled = true;
      return settled(animateTo(el, { opacity: 0, y: 40 }, tween(180, EASE_WIPE)));
    },
  };
}

/* ── Leader: ink line from the lifted petal tip to the paper panel ───────── */

function leaderGeometry({ layout, angle, box, compact }) {
  const tip = bloomPoint(layout, angle, 106);
  const out = bloomPoint(layout, angle, 118);
  const lab = bloomPoint(layout, angle, compact ? 124 : 136);
  // The plate sits below the giant cropped month word.
  const label = compact ? { x: lab.x - 14, y: Math.max(box.height + 14, lab.y) } : { x: lab.x, y: Math.max(152, lab.y - 20) };
  // Leaving the outer arc of a left (or upward) half-disc straight left (or up) never crosses
  // another petal; lines near the top bend down onto the paper instead (still outside the fan).
  const end = compact
    ? { x: out.x, y: box.top + box.height - 2 }
    : { x: box.left + box.width - 2, y: Math.min(box.height - 40, Math.max(out.y, box.contentTop + 24)) };
  return { tip, out, label, end, d: `M ${tip.x} ${tip.y} L ${out.x} ${out.y} L ${end.x} ${end.y}` };
}

function createLeader(initial) {
  const el = h('div', 'gs-month-fill gs-month-leader', { 'aria-hidden': 'true' });
  const svg = svgEl('svg', 'gs-month-leader-svg', { 'aria-hidden': 'true', focusable: 'false' });
  const diamond = svgEl('rect', null, { width: '10', height: '10', fill: INK });
  el.append(svg);
  let key = null;
  let parts = null;
  let state = 'in';
  let plate = null;

  function fresh(petalKey, g, compact, reduce) {
    svg.replaceChildren();
    plate?.remove();
    const path = svgEl('path', null, { d: g.d, fill: 'none', stroke: INK, 'stroke-width': '1.2' });
    const node = svgEl('g', 'gs-month-leader-node');
    node.append(
      svgEl('circle', null, { cx: g.tip.x, cy: g.tip.y, r: '7', fill: 'none', stroke: INK, 'stroke-width': '1.2' }),
      svgEl('circle', null, { cx: g.tip.x, cy: g.tip.y, r: '12', fill: 'none', stroke: INK, 'stroke-width': '0.6', 'stroke-dasharray': '1.5 3' }),
    );
    svg.append(path, node, diamond);
    plate = h('span', 'gs-month-leader-plate');
    svg.after(plate);
    parts = { path, node, circles: node.children };
    key = petalKey;
    if (reduce) {
      setTo(path, { opacity: 0 }); animateTo(path, { opacity: 1 }, REDUCED);
      setTo(node, { opacity: 0 }); animateTo(node, { opacity: 1 }, REDUCED);
      setTo(plate, { x: '-50%', y: '-50%', opacity: 0 }); animateTo(plate, { x: '-50%', y: '-50%', opacity: 1 }, REDUCED);
    } else {
      setPathLength(path, 0);
      drawPath(path, 1, tween(320, EASE_OUT));
      setTo(node, { opacity: 0, scale: 0.3 }); animateTo(node, { opacity: 1, scale: 1 }, SPRING_SNAP);
      setTo(plate, { x: '-50%', y: '-50%', opacity: 0, scale: 0.4, rotate: -20 });
      animateTo(plate, { x: '-50%', y: '-50%', opacity: 1, scale: 1, rotate: 0 }, SPRING_SNAP);
    }
  }

  function update(next) {
    const { petal, compact, reduce } = next;
    const g = leaderGeometry(next);
    if (key !== petal.dateKey || !parts) fresh(petal.dateKey, g, compact, reduce);
    parts.path.setAttribute('d', g.d);
    for (const c of parts.circles) { c.setAttribute('cx', g.tip.x); c.setAttribute('cy', g.tip.y); }
    diamond.setAttribute('x', g.end.x - 5);
    diamond.setAttribute('y', g.end.y - 5);
    diamond.setAttribute('transform', `rotate(45 ${g.end.x} ${g.end.y})`);
    plate.textContent = String(petal.day);
    plate.style.left = px(g.label.x);
    plate.style.top = px(g.label.y);
    plate.style.fontSize = px(compact ? 22 : 30);
  }

  update(initial);
  setTo(el, { opacity: 0 });
  animateTo(el, { opacity: 1 }, tween(120, EASE_DEFAULT));

  return {
    el,
    update(next) {
      if (state === 'out') { state = 'in'; animateTo(el, { opacity: 1 }, tween(120, EASE_DEFAULT)); }
      update(next);
    },
    /** AnimatePresence exit; `onGone` runs if it was not brought back meanwhile. */
    hide(onGone) {
      if (state === 'out') return;
      state = 'out';
      settled(animateTo(el, { opacity: 0 }, tween(100, EASE_DEFAULT))).then(() => { if (state === 'out') onGone(); });
    },
    leave() { return settled(animateTo(el, { opacity: 0 }, tween(100, EASE_DEFAULT))); },
  };
}

/* ── Panel pieces ─────────────────────────────────────────────────────────── */

function createInkBar(text, compact, accent, className) {
  const bar = h('div', `gs-month-inkbar${compact ? ' is-compact' : ''}${className ? ` ${className}` : ''}`);
  const dot = h('span', 'gs-month-inkbar-dot', { 'aria-hidden': 'true' });
  dot.style.background = accent;
  const label = h('span', 'gs-month-inkbar-label');
  label.textContent = text;
  bar.append(dot, label);
  return bar;
}

function createRow(compact, label, text, glyph) {
  const row = h('div', `gs-month-row${compact ? ' is-compact' : ''}`);
  const icon = h('span', 'gs-month-row-glyph');
  if (glyph) icon.append(createGlyph(glyph, compact ? 'gs-month-glyph is-s' : 'gs-month-glyph'));
  const name = h('span', 'gs-month-row-label');
  name.textContent = label;
  const value = h('span', 'gs-month-row-text');
  value.textContent = text;
  row.append(icon, name, value);
  return row;
}

function createStepButton(dir, compact, onClick) {
  const full = dir < 0 ? t('Previous day') : t('Next day');
  const short = dir < 0 ? t('Previous') : t('Next');
  const button = h('button', 'g-focus gs-month-step', { type: 'button' });
  if (compact) button.setAttribute('aria-label', full);
  const label = h('span', 'gs-month-step-label');
  label.textContent = compact ? short : full;
  const arrow = text => {
    const a = h('span', `gs-month-step-arrow ${dir < 0 ? 'is-prev' : 'is-next'}`, { 'aria-hidden': 'true' });
    a.textContent = text;
    return a;
  };
  if (dir < 0) button.append(arrow('‹'), label);
  else button.append(label, arrow('›'));
  button.addEventListener('click', onClick);
  return button;
}

function createExtras(current) {
  if (!current.isToday && current.cycleDay == null) return null;
  const box = h('div', 'gs-month-extras');
  if (current.isToday) box.append(createSkewTag({ text: t('Today'), tone: 'crimson' }).el);
  if (current.cycleDay != null) {
    const cycle = h('span', 'gs-month-cycle');
    const n = h('span', 'gs-month-cycle-n');
    n.textContent = String(current.cycleDay);
    cycle.append(`${t('Cycle day')} `, n);
    box.append(cycle);
  }
  return box;
}

/** Huge Didone numerals that roll and get slashed on change. */
function createDateBlock(compact) {
  const el = h('div', `gs-month-date${compact ? ' is-compact' : ''}`);
  const sr = h('p', 'gs-sr-only');
  const digits = h('div', 'gs-month-digits');
  const suffix = h('span', 'gs-month-suffix', { 'aria-hidden': 'true' });
  const caption = h('div', 'gs-month-caption');
  const weekdayEl = h('span', 'gs-month-weekday');
  const extrasHost = h('div', 'gs-month-extras-host');
  caption.append(weekdayEl);
  const lower = h('div', compact ? 'gs-month-date-side' : 'gs-month-date-lower');
  lower.append(caption, extrasHost);
  const row = h('div', compact ? 'gs-month-date-row' : 'gs-month-date-col');
  digits.append(suffix);
  row.append(digits, lower);
  el.append(sr, row);

  let key = null;
  let outer = null;
  let slash = null;
  let brush = null;

  function buildDigits(current, dayFont, reduce, delay, instant) {
    const span = h('span', 'gs-month-digit-word', { 'aria-hidden': 'true' });
    span.style.fontSize = px(dayFont);
    String(current.day).split('').forEach((ch, i) => {
      const c = h('span', 'gs-month-digit');
      c.textContent = ch;
      span.append(c);
      enter(
        c,
        reduce ? { opacity: 0 } : { opacity: 0, y: -dayFont * 0.35, rotate: -10 },
        { opacity: 1, y: 0, rotate: 0 },
        SPRING_SNAP, ms(delay + i * 0.04), instant,
      );
    });
    return span;
  }

  function slashIn(reduce) {
    const next = h('span', 'gs-month-slash', { 'aria-hidden': 'true' });
    if (reduce) return next;
    digits.append(next);
    play(next, [
      { scale: '0 1', opacity: 1, offset: 0 },
      { scale: '1 1', opacity: 1, offset: 0.45 },
      { scale: '1 1', opacity: 0, offset: 1 },
    ], { duration: 340, easing: EASE_OUT });
    return next;
  }

  function update({ current, tone, dayFont, reduce, delay, instant }) {
    const colors = TONE_COLORS[tone];
    const month = Number(current.dateKey.slice(5, 7));
    sr.textContent = `${t(WEEKDAYS[current.weekday])} ${current.day} ${t(monthName(month))}`;
    digits.style.height = px(dayFont * 0.8);
    suffix.style.fontSize = px(dayFont * 0.36);
    suffix.style.paddingBottom = px(dayFont * 0.02);
    suffix.textContent = `/${String(month).padStart(2, '0')}`;
    weekdayEl.textContent = t(WEEKDAYS[current.weekday]);
    weekdayEl.style.color = colors.ink;
    extrasHost.replaceChildren();
    const extras = createExtras(current);
    if (extras) extrasHost.append(extras);

    if (key === current.dateKey) {
      if (outer) outer.style.fontSize = px(dayFont);
      return;
    }
    const first = key === null;
    key = current.dateKey;
    // Digits: the old word slashes out (popLayout), the new one drops in.
    const old = outer;
    if (old) {
      popOut(old, reduce ? { opacity: 0 } : { opacity: 0, y: dayFont * 0.25, skewX: 14 }, reduce ? tween(80, EASE_DEFAULT) : tween(120, EASE_WIPE));
    }
    outer = buildDigits(current, dayFont, reduce, delay, instant || first);
    digits.insertBefore(outer, suffix);
    // The slash that crosses the numerals whenever the lifted day changes (not on first mount).
    if (slash) {
      const gone = slash;
      settled(animateTo(gone, { opacity: 0 }, tween(50, EASE_DEFAULT))).then(() => gone.remove());
    }
    slash = first || instant ? null : slashIn(reduce);
    // Weekday brush: replaced at once, painted left → right behind the name.
    brush?.remove();
    brush = h('div', 'gs-month-caption-brush', { 'aria-hidden': 'true' });
    brush.append(createBrushStroke({ color: colors.accent, variant: current.day % 3, className: 'gs-month-fill' }).el);
    caption.prepend(brush);
    enter(
      brush,
      reduce ? { opacity: 0 } : { clipPath: 'inset(-40% 100% -40% 0)' },
      reduce ? { opacity: 1 } : { clipPath: 'inset(-40% -8% -40% 0)' },
      tween(300, EASE_OUT), ms(delay * 0.6), instant,
    );
  }

  return { el, update };
}

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthName = month => MONTH_NAMES[month - 1];

/** The white day panel on the left (top block on a phone). */
function createDayPanel(initial) {
  let s = initial;
  let compact = initial.compact;
  let entered = false;
  let lastDimmed = null;
  let parts = null;
  const root = h('div', 'gs-month-panel');
  const timer = window.setTimeout(() => { entered = true; }, 900);
  const rowDelay = i => (entered ? i * 0.025 : 0.42 + i * 0.04);

  function wipeHidden(reduce) {
    return reduce ? { opacity: 0 } : s.compact ? { clipPath: 'inset(0 0 100% 0)' } : { clipPath: 'inset(0 100% 0 0)' };
  }
  const wipeShown = reduce => (reduce ? { opacity: 1 } : { clipPath: 'inset(0 0% 0% 0)' });
  function sweep(delay, reduce) {
    if (reduce) return { transition: REDUCED, delay: 0 };
    return s.dimmed ? { transition: tween(240, EASE_WIPE), delay: 0 } : { transition: tween(460, EASE_OUT), delay: ms(delay) };
  }

  function build(instant) {
    root.replaceChildren();
    root.classList.toggle('is-compact', compact);
    const reduce = prefersReducedMotion();
    const colors = TONE_COLORS[s.tone];
    const side = compact ? 'bottom' : 'right';

    const paint = h('div', 'gs-month-panel-paint', { 'aria-hidden': 'true' });
    const paintBg = h('div', 'gs-month-fill');
    paintBg.style.background = colors.accent;
    paintBg.style.clipPath = raggedEdge(37, side, compact ? 14 : 18);
    const blot = createPaintBlot({ color: colors.accent, variant: 4, className: 'gs-month-panel-blot' });
    paint.append(paintBg, blot.el);

    const paper = h('div', 'gs-month-panel-paper');
    const sheet = h('div', 'gs-month-sheet', { 'aria-hidden': 'true' });
    sheet.style.clipPath = raggedEdge(11, side, compact ? 9 : 12);
    sheet.append(h('div', 'g-grain gs-month-fill gs-month-grain'));
    const content = h('div', 'gs-month-content');
    paper.append(sheet, content);
    root.append(paint, paper);

    // Header: year tag, month name, hairline.
    const header = h('div', 'gs-month-header');
    const year = createSkewTag({ text: String(s.year), tone: 'ink' });
    const monthEl = h('span', 'gs-month-header-name');
    monthEl.textContent = t(s.monthName);
    header.append(year.el, monthEl, h('span', 'gs-month-header-rule', { 'aria-hidden': 'true' }));

    const date = createDateBlock(compact);
    const scroller = h('div', 'gs-month-scroller');

    // Actions: Open petal, divider, Previous / Next day.
    const actions = h('div', 'gs-month-actions');
    const open = h('button', 'g-focus gs-month-open', { type: 'button' });
    const openLabel = h('span', 'gs-month-open-label');
    openLabel.textContent = t('Open petal');
    open.append(openLabel);
    open.addEventListener('click', () => s.onOpenDay(s.current.dateKey));
    const prev = createStepButton(-1, compact, () => { const p = s.petals[s.currentIndex - 1]; if (p) s.onFocusDay(p.dateKey); });
    const next = createStepButton(1, compact, () => { const p = s.petals[s.currentIndex + 1]; if (p) s.onFocusDay(p.dateKey); });
    actions.append(open, h('span', 'gs-month-actions-divider', { 'aria-hidden': 'true' }), prev, next);

    const legend = h('ul', 'gs-month-legend', { 'aria-label': t('Key') });
    for (const l of LEGEND) {
      const li = h('li', 'gs-month-legend-item');
      const label = h('span');
      label.textContent = t(l.label);
      li.append(createGlyph(l.kind, 'gs-month-glyph is-s'), label);
      legend.append(li);
    }
    content.append(header, date.el, scroller, actions, legend);

    parts = { paint, paper, content, header, headerName: monthEl, yearTag: year, date, scroller, block: null, blockKey: null, open, openBrush: null, brushKey: null, prev, next, legend };

    enter(header, reduce ? { opacity: 0 } : { opacity: 0, x: -30 }, { opacity: 1, x: 0 }, SPRING_SNAP, ms(rowDelay(0)), instant);
    enter(actions, reduce ? { opacity: 0 } : { opacity: 0, x: -30 }, { opacity: 1, x: 0 }, SPRING_SNAP, ms(rowDelay(9)), instant);
    enter(legend, { opacity: 0 }, { opacity: 1 }, tween(300, EASE_DEFAULT), ms(rowDelay(10)), instant);
    lastDimmed = null;
    parts.instant = instant;
  }

  function buildBlock(instant, first) {
    const reduce = prefersReducedMotion();
    const colors = TONE_COLORS[s.tone];
    const { current } = s;
    const facts = factsOf(s.entry, t);
    const note = noteOf(s.entry, compact ? 70 : 120);
    const block = h('div', 'gs-month-block');
    block.append(createInkBar(t('Record'), compact, colors.accent));
    if (current.isFuture) block.append(createRow(compact, t('Day'), t('Not yet')));
    else if (facts.length === 0) block.append(createRow(compact, t('Day'), t('No record')));
    else {
      const list = h('ul', 'gs-month-facts', { 'aria-label': t('Day record') });
      facts.forEach((f, i) => {
        const li = h('li');
        li.append(createRow(compact, f.label, f.text, f.glyph));
        list.append(li);
        const delay = Math.max(0, rowDelay(3 + i) - (entered ? 0 : 0.1));
        enter(li, reduce ? { opacity: 0 } : { opacity: 0, x: -18 }, { opacity: 1, x: 0 }, SPRING_SNAP, ms(delay), first || instant);
      });
      block.append(list);
    }
    if (!current.isFuture) {
      block.append(createInkBar(t('Note'), compact, colors.accent, compact ? 'is-gap-s' : 'is-gap'));
      const p = h('p', `gs-month-note${compact ? ' is-compact' : ''}`);
      if (note) p.textContent = `“${note}”`;
      else { const dash = h('span', 'gs-month-note-empty'); dash.textContent = '—'; p.append(dash); }
      block.append(p);
    }
    enter(block, reduce ? { opacity: 0 } : { opacity: 0, x: -14 }, { opacity: 1, x: 0 }, SPRING_SNAP, ms(entered ? 0 : rowDelay(2)), first || instant);
    return block;
  }

  /** Applies props; returns nothing. Keyed pieces are replaced when the lifted day changes. */
  function apply() {
    const reduce = prefersReducedMotion();
    const colors = TONE_COLORS[s.tone];
    const { box, current } = s;
    Object.assign(root.style, { left: px(box.left), top: px(box.top), width: px(box.width), height: px(box.height) });
    root.inert = s.dimmed;

    const padX = compact ? 18 : Math.max(32, Math.round(box.width * 0.085));
    Object.assign(parts.content.style, {
      paddingLeft: px(padX), paddingRight: px(compact ? padX : padX + 12), paddingTop: px(box.contentTop),
    });
    parts.headerName.textContent = t(s.monthName);
    const dayFont = compact ? 84 : Math.round(Math.min(168, Math.max(104, s.height * 0.17)));
    const instant = parts.instant;
    parts.date.update({ current, tone: s.tone, dayFont, reduce, delay: rowDelay(1), instant });

    // Records block: first fill is silent, a new day crossfades through popLayout.
    const blockKey = `${current.dateKey}|${s.entry ? JSON.stringify(s.entry) : ''}`;
    if (parts.blockKey !== blockKey) {
      const first = parts.block === null;
      const sameDay = parts.blockDay === current.dateKey;
      const old = parts.block;
      if (old) {
        if (sameDay) old.remove();
        else popOut(old, { opacity: 0 }, tween(reduce ? 100 : 80, 'ease-out'));
      }
      parts.block = buildBlock(instant, first || sameDay);
      parts.scroller.append(parts.block);
      parts.blockKey = blockKey;
      parts.blockDay = current.dateKey;
    }

    // Open petal: brush on the month accent, or a dashed outline for a future day.
    parts.open.disabled = current.isFuture;
    parts.open.querySelector('.gs-month-open-label').style.color = current.isFuture ? 'var(--g-ink-soft)' : colors.ink;
    const brushKey = `${current.dateKey}|${current.isFuture}`;
    if (parts.brushKey !== brushKey) {
      parts.openBrush?.remove();
      if (current.isFuture) {
        parts.openBrush = h('span', 'gs-month-open-dashed', { 'aria-hidden': 'true' });
      } else {
        parts.openBrush = createBrushStroke({ color: colors.accent, variant: 1, className: 'gs-month-open-brush' }).el;
      }
      parts.open.prepend(parts.openBrush);
      parts.brushKey = brushKey;
    }
    parts.prev.disabled = s.currentIndex <= 0;
    parts.next.disabled = s.currentIndex >= s.petals.length - 1;

    // Wipe in / out whenever the panel is dimmed or restored.
    if (lastDimmed !== s.dimmed) {
      const first = lastDimmed === null;
      const hidden = wipeHidden(reduce);
      const target = s.dimmed ? hidden : wipeShown(reduce);
      for (const [el, d] of [[parts.paint, 0.02], [parts.paper, 0.1]]) {
        const { transition, delay } = sweep(d, reduce);
        if (first && parts.instant) setTo(el, target);
        else {
          if (first) setTo(el, hidden);
          animateTo(el, target, transition, { delay });
        }
      }
      lastDimmed = s.dimmed;
    }
  }

  function update(next) {
    const rebuilt = next.compact !== compact || !parts;
    s = next;
    if (rebuilt) { const was = Boolean(parts); compact = next.compact; build(was); }
    apply();
    parts.instant = false;
  }

  s = initial;
  build(false);
  apply();
  parts.instant = false;

  return {
    el: root,
    update,
    leave() {
      window.clearTimeout(timer);
      const reduce = prefersReducedMotion();
      const hidden = wipeHidden(reduce);
      return Promise.all([parts.paint, parts.paper].map(el => settled(animateTo(el, hidden, reduce ? REDUCED : tween(200, EASE_WIPE)))));
    },
    destroy() { window.clearTimeout(timer); },
  };
}

/* ── Scene ────────────────────────────────────────────────────────────────── */

export function createMonthBloom(ctx, initialProps) {
  let props = initialProps;
  let alive = true;
  let mode = 'full';
  let petals = [];
  let info = null;
  let memo = { monthKey: null, entries: null };
  let layerId = null;
  let mounted = false;
  let lastFocusDay;
  let lastDimmed = null;
  let lastTurn = null;
  let hintsDimmed = null;
  let leaderNode = null;

  const el = h('section', 'gs-month');
  const srTitle = h('h2', 'gs-sr-only');
  el.append(srTitle);

  const stage = h('div', 'gs-month-stage');
  const blotBox = h('div', 'gs-month-box', { 'aria-hidden': 'true' });
  const compassBox = h('div', 'gs-month-box gs-month-compass', { 'aria-hidden': 'true' });
  const flowerBox = h('div', 'gs-month-box');
  const layer = h('div', 'gs-month-fill');
  const rotator = h('div', 'gs-month-fill');
  layer.append(rotator);
  flowerBox.append(layer);
  const twinsHost = h('div', 'gs-month-twins');
  const titleHost = h('div', 'gs-month-titlehost', { 'aria-hidden': 'true' });
  let panel = null;
  let title = null;
  let titleText = null;
  let stem = null;
  let gerbera = null;
  let hints = null;
  const twins = new Map();

  const timers = [];
  const later = (fn, delay) => { const id = window.setTimeout(fn, delay); timers.push(id); };

  function derive() {
    const { monthKey, entries } = props;
    if (memo.monthKey !== monthKey || memo.entries !== entries) {
      petals = monthPetals(monthKey, entries);
      info = monthInfo(monthKey, entries);
      memo = { monthKey, entries };
    }
  }

  function claimFlower() {
    if (!alive) return;
    const id = `flower-${props.monthKey}`;
    if (layerId && layerId !== id) ctx.layout.release(layerId, layer);
    layerId = id;
    ctx.layout.morph(id, layer);
  }

  function whenConnected(fn) {
    if (el.isConnected) { fn(); return; }
    queueMicrotask(() => { if (el.isConnected) fn(); else requestAnimationFrame(fn); });
  }

  function syncTwins(layout, dimmed) {
    const { focusDay, detachedDay } = props;
    const seen = new Set();
    petals.forEach((p, i) => {
      seen.add(p.dateKey);
      let b = twins.get(p.dateKey);
      if (!b) {
        b = h('button', 'g-focus gs-month-twin', { type: 'button', 'data-day-button': p.dateKey });
        b.addEventListener('pointerenter', () => props.onFocusDay(p.dateKey));
        b.addEventListener('focus', () => props.onFocusDay(p.dateKey));
        b.addEventListener('click', () => { if (!b.classList.contains('is-future')) props.onOpenDay(p.dateKey); });
        twins.set(p.dateKey, b);
      }
      const angle = petalAngle(i, petals.length, 'half') + layout.turn;
      const c = bloomPoint(layout, angle, 62);
      const spacing = ((172 / Math.max(1, petals.length - 1)) * Math.PI) / 180 * 62 * layout.k;
      const w = Math.min(44, Math.max(24, spacing));
      const hgt = Math.max(44, 0.55 * layout.R);
      const hidden = p.dateKey === detachedDay;
      const isStop = focusDay ? p.dateKey === focusDay : i === 0;
      b.setAttribute('aria-label', p.label);
      if (p.isFuture) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
      if (p.isToday) b.setAttribute('aria-current', 'date'); else b.removeAttribute('aria-current');
      b.tabIndex = hidden ? -1 : isStop ? 0 : -1;
      b.classList.toggle('is-future', p.isFuture);
      b.classList.toggle('is-off', hidden || dimmed);
      Object.assign(b.style, {
        left: px(c.x - w / 2), top: px(c.y - hgt / 2), width: px(w), height: px(hgt), transform: `rotate(${angle}deg)`,
      });
      if (!b.parentNode) twinsHost.append(b);
    });
    for (const [key, b] of twins) if (!seen.has(key)) { b.remove(); twins.delete(key); }
  }

  function followFocus() {
    const { focusDay } = props;
    if (!focusDay || focusDay === lastFocusDay) { lastFocusDay = focusDay; return; }
    lastFocusDay = focusDay;
    const active = document.activeElement;
    if (active instanceof HTMLElement && twinsHost.contains(active) && active.dataset.dayButton !== focusDay) {
      twinsHost.querySelector(`[data-day-button="${focusDay}"]`)?.focus();
    }
  }

  function dimTarget(reduce, dimmed) {
    return reduce
      ? { opacity: dimmed ? 0.4 : 1 }
      : { x: dimmed ? '6%' : '0%', y: dimmed ? '3%' : '0%', scale: dimmed ? 0.94 : 1, opacity: dimmed ? 0.45 : 1, filter: dimmed ? 'blur(2px)' : 'blur(0px)' };
  }

  function setBox(box, left, top, width, height) {
    Object.assign(box.style, { left: px(left), top: px(top), width: px(width), height: px(height) });
  }

  function render() {
    derive();
    const reduce = prefersReducedMotion();
    const { focusDay, detachedDay, dimmed, viewport, entries } = props;
    const { width, height, compact } = viewport;
    const layout = bloomLayout(width, height, compact);
    const box = panelBox(width, height, compact, layout);
    const head = headerMetrics(width, compact);
    const first = !mounted;

    const focusIndex = focusDay ? petals.findIndex(p => p.dateKey === focusDay) : -1;
    const currentIndex = Math.max(0, focusIndex);
    const current = petals[currentIndex];
    const label = `${t(info.nameNominative)} ${info.year}`;
    el.setAttribute('aria-label', `${label}, ${t('days')}`);
    srTitle.textContent = label;

    // Day panel.
    const panelProps = {
      box, tone: info.tone, monthName: info.nameNominative, year: info.year, petals, current, currentIndex,
      entry: entries[current.dateKey], compact, height, dimmed, onFocusDay: props.onFocusDay, onOpenDay: props.onOpenDay,
    };
    if (!panel) { panel = createDayPanel(panelProps); el.prepend(panel.el); } else panel.update(panelProps);

    // Giant month word, cut by the top edge.
    const text = t(info.nameNominative).toUpperCase();
    if (!title) {
      title = createCroppedTitle({ text, delay: 0.16, hollow: true, className: 'gs-month-title' });
      titleHost.append(title.el);
    } else if (titleText !== text) title.update?.({ text });
    titleText = text;
    Object.assign(title.el.style, { fontSize: px(head.size), top: px(head.top) });
    if (lastDimmed === null) setTo(titleHost, { opacity: dimmed ? 0 : 1 });
    else if (lastDimmed !== dimmed) animateTo(titleHost, { opacity: dimmed ? 0 : 1 }, reduce ? REDUCED : tween(250, EASE_DEFAULT));

    // Stage: the dimmed pose.
    stage.style.transformOrigin = `${layout.hx}px ${layout.hy}px`;
    stage.inert = dimmed;
    if (lastDimmed === null) setTo(stage, dimTarget(reduce, dimmed));
    else if (lastDimmed !== dimmed) animateTo(stage, dimTarget(reduce, dimmed), reduce ? REDUCED : tween(420, EASE_OUT));

    // Counter blot and compass rings.
    if (compact) setBox(blotBox, layout.hx - layout.R * 0.95, layout.hy - layout.R * 0.5, layout.R * 1.9, layout.R * 1.2);
    else setBox(blotBox, layout.hx - layout.R * 0.42, layout.hy - layout.R * 0.62, layout.R * 1.05, layout.R * 1.3);
    const reach = compassReach(compact);
    setBox(compassBox, layout.hx - layout.R * reach, layout.hy - layout.R * reach, layout.R * 2 * reach, layout.R * 2 * reach);

    const stemProps = { layout, width, height, compact };
    if (!stem) { stem = createStem(stemProps); stage.insertBefore(stem.el, flowerBox); } else stem.update(stemProps);

    // The flower and its rotation.
    setBox(flowerBox, layout.hx - layout.S / 2, layout.hy - layout.S / 2, layout.S, layout.S);
    const markPetal = focusIndex >= 0 && mode === 'half' && !dimmed && petals[focusIndex].dateKey !== detachedDay ? petals[focusIndex] : null;
    const gProps = { petals, tone: info.tone, mode, activeDay: focusDay, detachedDay };
    if (!gerbera) {
      gerbera = createGerbera({ ...gProps, marks: true, unfurlStagger: true, className: 'gs-month-fill' });
      rotator.append(gerbera.el);
    } else gerbera.update(gProps);
    if (lastTurn === null) {
      if (reduce) setTo(rotator, { rotate: layout.turn });
      else { setTo(rotator, { rotate: 0 }); animateTo(rotator, { rotate: layout.turn }, SPRING_PLUCK); }
    } else if (lastTurn !== layout.turn) animateTo(rotator, { rotate: layout.turn }, reduce ? REDUCED : SPRING_PLUCK);
    lastTurn = layout.turn;

    syncTwins(layout, dimmed);
    followFocus();

    // Leader line and day plate for the lifted petal.
    if (markPetal) {
      const angle = petalAngle(focusIndex, petals.length, 'half') + layout.turn;
      const leaderProps = { layout, angle, petal: markPetal, box, compact, reduce };
      if (!leaderNode) { leaderNode = createLeader(leaderProps); el.insertBefore(leaderNode.el, hints ? hints.el : null); }
      else leaderNode.update(leaderProps);
    } else if (leaderNode) {
      const gone = leaderNode;
      gone.hide(() => { gone.el.remove(); if (leaderNode === gone) leaderNode = null; });
    }

    renderHints(compact, dimmed, reduce);
    lastDimmed = dimmed;
    if (first) mounted = true;
  }

  function renderHints(compact, dimmed, reduce) {
    if (compact) {
      if (hints) { hints.el.remove(); hints = null; hintsDimmed = null; }
      return;
    }
    if (!hints) {
      const keys = createKeyHints({ items: [{ k: '↵', label: t('Tear off') }, { k: '↑↓', label: t('Day') }, { k: 'Esc', label: t('Back') }] });
      const wrap = h('div', 'gs-month-hints');
      wrap.append(keys.el);
      hints = { el: wrap };
      el.append(wrap);
      setTo(wrap, reduce ? { opacity: 0 } : { opacity: 0, x: 40 });
      animateTo(wrap, dimmed ? { opacity: 0, x: 0 } : { opacity: 1, x: 0 }, SPRING_SNAP, { delay: dimmed ? 0 : 450 });
    } else if (hintsDimmed !== dimmed) {
      animateTo(hints.el, dimmed ? { opacity: 0, x: 0 } : { opacity: 1, x: 0 }, SPRING_SNAP, { delay: dimmed ? 0 : 450 });
    }
    hintsDimmed = dimmed;
  }

  // Static scaffolding and entrance animations of the decorative layers.
  derive();
  el.append(titleHost, stage);
  stage.append(blotBox, compassBox, flowerBox, twinsHost);
  const blot = createPaintBlot({ color: COUNTER_BLOT[info.tone], variant: 2, className: 'gs-month-size-full' });
  blotBox.append(blot.el);
  const compass = createCompassLines({ label: `${t(info.nameNominative).toUpperCase()} · ${info.year}`, className: 'gs-month-fill' });
  compassBox.append(compass.el);
  {
    const reduce = prefersReducedMotion();
    enter(blotBox, reduce ? { opacity: 0 } : { opacity: 0, scale: 0.4, rotate: -14 }, { opacity: 0.92, scale: 1, rotate: 0 }, SPRING_SNAP, 180);
    enter(compassBox, reduce ? { opacity: 0 } : { opacity: 0, rotate: -30, scale: 0.9 }, { opacity: 0.2, rotate: 0, scale: 1 }, tween(800, EASE_OUT), 300);
  }
  render();
  // Mount as a full flower, then fold into the left half-fan while the head grows.
  later(() => { if (alive) { mode = 'half'; render(); } }, 60);
  whenConnected(claimFlower);

  return {
    el,
    update(next) {
      props = { ...props, ...next };
      render();
      if (layerId !== `flower-${props.monthKey}`) claimFlower();
    },
    async leave() {
      alive = false;
      timers.forEach(id => window.clearTimeout(id));
      const tasks = [
        panel.leave(),
        stem.leave(),
        settled(animateTo(blotBox, { opacity: 0 }, tween(160, EASE_DEFAULT))),
        settled(animateTo(compassBox, { opacity: 0 }, tween(150, EASE_DEFAULT))),
      ];
      if (title.leave) tasks.push(title.leave());
      if (leaderNode) tasks.push(leaderNode.leave());
      if (hints) tasks.push(settled(animateTo(hints.el, { opacity: 0 }, tween(120, EASE_DEFAULT))));
      await Promise.all(tasks);
      panel.destroy();
      if (layerId) ctx.layout.release(layerId, layer);
    },
  };
}
