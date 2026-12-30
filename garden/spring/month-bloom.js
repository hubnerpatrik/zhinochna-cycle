// garden/spring/month-bloom.js — the plucked month flower, composed like a painted calendar page.
// ─────────────────────────────────────────────
// A big half gerbera on the right (hub right, one petal per calendar day fanning left), focusable
// petal twins laid over the drawn petals, and a white paper panel on the left with the lifted
// day in huge Didone numerals.
// On a phone Previous, Open petal and Next sit in the ink tab bar on the bottom edge (phone-bar.js)
// and the legend folds away under "Key" (2026-12-30).
// The panel's head names the map (with Edit: rename, close, delete) and the month shown. The month
// is no control: a flower is one month. Previous / Next day walk past its first or last petal into
// the neighbouring month and the flower follows; small buds at the flower's ends show those
// neighbouring days (picking one turns the flower to it), as the classic calendar's grey days do.
// A month before the map's first month is marked "Before the map" until something is recorded.
//   createMonthBloom(ctx, props) → { el, update(props), leave() }
//   props = { mapId, mapName, hubTone, firstMonth, walk: { min, max }, monthKey, focusDay, dimmed,
//             onFocusDay, onOpenDay, onOpenChart, onStepDay(delta), onEditMap, viewport, entries }
// The shared flower element is claimed through ctx.layout.morph(mapLayoutId(mapId), layer).

import { getLocale, t } from '../../i18n.js';
import { WEEKDAYS, addDays, longDateLabel, monthKeyOf, todayKey } from './dates.js';
import { isBeforeMap, mapLayoutId, monthInfo, monthPetals, neighbourBuds } from './garden-model.js';
import { FLOWER_VIEWBOX, bloomLayout, bloomPoint, petalAngle } from './geometry.js';
import {
  EASE_OUT, EASE_WIPE, REDUCED, SPRING_PLUCK, SPRING_SNAP,
  animateTo, play, prefersReducedMotion, setTo, tween, settled,
} from './motion.js';
import { DATA_COLORS, INK, TONE_COLORS } from './palette.js';
import {
  createCompassLines, createPaintBlot, createSkewTag,
} from './atl.js';
import { createUnderline } from './underline.js';
import { gardenIcon } from './icons.js';
import { createPhoneBar } from './phone-bar.js';
import { createGerbera, markShape } from './gerbera.js';
import {
  counterBlot, bezier, compassReach, factsOf, noteOf, panelBox, raggedEdge,
} from './month-bloom-model.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const EASE_DEFAULT = 'ease-in-out'; // motion's default tween ease
const px = n => `${n}px`;
const VIEWBOX_SIZE = Number(FLOWER_VIEWBOX.split(' ')[2]);
let uidCounter = 0;
const nextUid = () => `gsm${++uidCounter}`;

function h(tag, className, attrs) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (attrs) for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
}

/**
 * Write helpers that skip a value the node already has. A petal hover re-renders the bloom, and
 * every text node swapped or attribute re-set there makes the browser re-check the document-wide
 * :has() rules (modal lock, chart theme) on the next style pass.
 */
function setText(node, text) {
  if (node.textContent !== text) node.textContent = text;
}

function setAttr(node, name, value) {
  if (value === null) { if (node.hasAttribute(name)) node.removeAttribute(name); }
  else if (node.getAttribute(name) !== value) node.setAttribute(name, value);
}

/**
 * Sets tabindex only when it changes, compared through the attribute: the tabIndex getter makes
 * the browser bring the page's style up to date, once per petal on every step of a scrub.
 */
function setTab(node, tab) {
  const value = String(tab);
  if (node.getAttribute('tabindex') !== value) node.setAttribute('tabindex', value);
}

const written = new WeakMap(); // node → { style property → last value written here }
function setStyle(node, styles) {
  let last = written.get(node);
  if (!last) { last = {}; written.set(node, last); }
  for (const [name, value] of Object.entries(styles)) {
    if (last[name] !== value) { node.style[name] = value; last[name] = value; }
  }
}

function svgEl(tag, className, attrs) {
  const node = document.createElementNS(SVG_NS, tag);
  if (className) node.setAttribute('class', className);
  if (attrs) for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
}

const ms = seconds => Math.round(seconds * 1000);

/** motion `initial` → `animate` on one element (skipped when `instant`). */
function enter(el, from, to, transition, delay = 0, instant = false) {
  if (instant) { setTo(el, to); return null; }
  setTo(el, from);
  return animateTo(el, to, transition, { delay });
}

/** Where a node sits in its offset parent, or null when it is not laid out. */
function boxOf(el) {
  return el?.offsetParent ? { top: el.offsetTop, left: el.offsetLeft, width: el.offsetWidth, height: el.offsetHeight } : null;
}

/**
 * AnimatePresence mode="popLayout": freeze the leaving node where it is, play its exit, drop it.
 * `box` is measured before the caller wrote anything (see DayPanel measure()): measuring here, after
 * the new day's writes, forced a synchronous layout on every petal hover.
 */
function popOut(el, target, transition, box = boxOf(el)) {
  if (box) {
    Object.assign(el.style, {
      position: 'absolute', top: px(box.top), left: px(box.left),
      width: px(box.width), height: px(box.height), pointerEvents: 'none',
    });
  }
  const animation = animateTo(el, target, transition);
  if (!animation) el.remove();
  else animation.finished.then(() => dropLater(el), () => dropLater(el));
}

/*
 * A node that has played its exit stays (invisible, inert) until the next render, which removes it
 * in the same style pass as its own new nodes. Every separate removal made the browser re-check
 * the document-wide :has() rules once more per hover; a short timer clears what is left once the
 * pointer rests.
 */
const leaving = new Set();
let leavingTimer = 0;
function dropLater(el) {
  if (!el.isConnected) return;
  el.style.visibility = 'hidden';
  leaving.add(el);
  window.clearTimeout(leavingTimer);
  leavingTimer = window.setTimeout(dropLeaving, 600);
}
function dropLeaving() {
  window.clearTimeout(leavingTimer);
  leavingTimer = 0;
  for (const el of leaving) el.remove();
  leaving.clear();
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
    // The petal's own legend marks (gerbera markShape), drawn bigger.
    case 'factorMark': return `<path d="${markShape('factor', 0, 5.6)}" fill="${DATA_COLORS.factor}"/>`;
    case 'sexMark': return `<path d="${markShape('sex', 0, 6)}" fill="${DATA_COLORS.sex}"/>`;
    case 'symptomsMark': return `<path d="${markShape('symptoms', 0, 6.4)}" fill="${DATA_COLORS.symptoms}"/>`;
    case 'note': return `<path d="M-5 -4 H 5 M -5 0 H 5 M -5 4 H 2" stroke="${INK}" stroke-width="1.2" stroke-linecap="round"/>`;
    default: return '';
  }
}

function createGlyph(kind, className) {
  const svg = svgEl('svg', className, { viewBox: '-8 -8 16 16', 'aria-hidden': 'true', focusable: 'false' });
  svg.innerHTML = glyphMarkup(kind, nextUid());
  return svg;
}

/** The classic calendar legend, which is all a petal shows, plus today and a future day. */
const LEGEND = [
  { kind: 'menstruation', label: 'Menstruation' },
  { kind: 'spotting', label: 'Spotting' },
  { kind: 'fertile', label: 'Fertile' },
  { kind: 'factorMark', label: 'Influence factors' },
  { kind: 'sexMark', label: 'Sex' },
  { kind: 'symptomsMark', label: 'Additional symptoms' },
  { kind: 'today', label: 'Today' },
  { kind: 'future', label: 'Future day' },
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

  let markup = null;
  function update(next) {
    // A hover re-renders the scene with the same geometry: re-parsing the stem would repaint it.
    const nextMarkup = stemMarkup(next, uid);
    if (nextMarkup === markup) return;
    markup = nextMarkup;
    svg.setAttribute('viewBox', `0 0 ${next.width} ${next.height}`);
    svg.innerHTML = nextMarkup;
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
  // Hidden until the flower head has landed: a stem standing at its place while the head still
  // flew in from the garden hung apart from it (2026-12-30).
  setTo(el, { opacity: 0 });
  let shown = false;

  return {
    el,
    update,
    /** Grows the stem out of the landed head, then lets it sway once. */
    reveal() {
      if (shown || cancelled) return;
      shown = true;
      const reduce = prefersReducedMotion();
      animateTo(el, { opacity: 1 }, reduce ? REDUCED : tween(200, EASE_DEFAULT));
      if (reduce) return;
      setTo(scope, { scaleY: 0.3 });
      void settled(animateTo(scope, { scaleY: 1 }, SPRING_SNAP)).then(() => { if (!cancelled) void shake(); });
    },
    leave() {
      cancelled = true;
      return settled(animateTo(el, { opacity: 0, y: 40 }, tween(180, EASE_WIPE)));
    },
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

function createStepButton(dir, onClick) {
  const button = h('button', 'g-focus gs-month-step', { type: 'button' });
  const label = h('span', 'gs-month-step-label');
  label.textContent = dir < 0 ? t('Previous day') : t('Next day');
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

/** Huge Didone numerals that roll on change. */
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
  let brush = null;
  let lastExtras = null;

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

  function update({ current, tone, dayFont, reduce, delay, instant, frozen }) {
    const colors = TONE_COLORS[tone];
    const month = Number(current.dateKey.slice(5, 7));
    setText(sr, `${t(WEEKDAYS[current.weekday])} ${current.day} ${t(monthName(month))}`);
    setStyle(digits, { height: px(dayFont * 0.8) });
    setStyle(suffix, { fontSize: px(dayFont * 0.36), paddingBottom: px(dayFont * 0.02) });
    setText(suffix, `/${String(month).padStart(2, '0')}`);
    setText(weekdayEl, t(WEEKDAYS[current.weekday]));
    setStyle(weekdayEl, { color: colors.ink });
    const extrasKey = `${current.dateKey}|${current.isToday}|${current.cycleDay}|${getLocale()}`;
    if (extrasKey !== lastExtras) {
      lastExtras = extrasKey;
      extrasHost.replaceChildren();
      const extras = createExtras(current);
      if (extras) extrasHost.append(extras);
    }

    if (key === current.dateKey) {
      if (outer) setStyle(outer, { fontSize: px(dayFont) });
      return;
    }
    const first = key === null;
    key = current.dateKey;
    // Digits: the old word slashes out (popLayout), the new one drops in.
    const old = outer;
    if (old) {
      popOut(old, reduce ? { opacity: 0 } : { opacity: 0, y: dayFont * 0.25, skewX: 14 }, reduce ? tween(80, EASE_DEFAULT) : tween(120, EASE_WIPE), frozen);
    }
    outer = buildDigits(current, dayFont, reduce, delay, instant || first);
    digits.insertBefore(outer, suffix);
    // Weekday brush: replaced at once, painted left → right behind the name.
    brush?.remove();
    brush = h('div', 'gs-month-caption-brush', { 'aria-hidden': 'true' });
    // No bristle lines: thin white streaks through small caps read as smudges, not paint.
    const underline = createUnderline({ kind: 'label', color: colors.accent, seed: current.day, state: instant ? 'on' : 'off', className: 'gs-month-fill' });
    brush.append(underline.el);
    caption.prepend(brush);
    if (!instant) underline.paintIn(ms(delay * 0.6));
  }

  return { el, update, measure: () => boxOf(outer) };
}

let shortFormat = null;
/** "3 Dec" for the neighbour tags; one formatter per language instead of one per render. */
function shortDate() {
  const locale = getLocale();
  if (shortFormat?.locale !== locale) shortFormat = { locale, format: new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }) };
  return shortFormat.format;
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
  // Phones: Previous, Open petal and Next live in the tab bar on the bottom edge (phone-bar.js).
  // Made once and kept across month rebuilds, so it does not rise again on every month.
  let bar = null;
  let keyOpen = false;
  const root = h('div', 'gs-month-panel');
  const timer = window.setTimeout(() => { entered = true; }, 900);
  const rowDelay = i => (entered ? i * 0.025 : 0.42 + i * 0.04);

  function wipeHidden(reduce) {
    return reduce ? { opacity: 0 } : s.compact ? { clipPath: 'inset(0 0 100% 0)' } : { clipPath: 'inset(0 100% 0 0)' };
  }
  // Shown leaves room past the torn edge so the paint blot that hangs over it is not cut flat.
  const wipeShown = reduce => (reduce ? { opacity: 1 } : { clipPath: 'inset(0 -72px -48px 0)' });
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
    // Desktop takes the star-shaped splat: variant 4's flat top read as a cut-off block on the edge.
    const blot = createPaintBlot({ color: colors.accent, variant: compact ? 4 : 1, className: 'gs-month-panel-blot' });
    paint.append(paintBg, blot.el);

    const paper = h('div', 'gs-month-panel-paper');
    const sheet = h('div', 'gs-month-sheet', { 'aria-hidden': 'true' });
    sheet.style.clipPath = raggedEdge(11, side, compact ? 9 : 12);
    sheet.append(h('div', 'g-grain gs-month-fill gs-month-grain'));
    const content = h('div', 'gs-month-content');
    paper.append(sheet, content);
    root.append(paint, paper);

    // The map this flower belongs to, with Edit (Patrik: the map's own actions live in the flower's
    // detail). Edit opens the map's menu: Rename, Close, Delete.
    const mapRow = h('div', 'gs-month-map');
    const mapNameEl = h('span', 'gs-month-map-name');
    const edit = h('button', 'g-focus gs-month-rename', { type: 'button', 'aria-haspopup': 'dialog' });
    const editLabel = h('span');
    editLabel.textContent = t('Edit');
    edit.append(editLabel);
    edit.setAttribute('aria-label', t('Edit map'));
    edit.addEventListener('click', () => s.onEditMap?.());
    mapRow.append(mapNameEl, edit);
    // Phones fold the legend away under "Key": the fan gets the room, the legend opens on demand.
    let keyToggle = null;
    if (compact) {
      keyToggle = h('button', 'g-focus gs-month-keytoggle', { type: 'button', 'aria-expanded': String(keyOpen) });
      const keyLabel = h('span');
      keyLabel.textContent = t('Key');
      keyToggle.append(keyLabel);
      keyToggle.addEventListener('click', () => setKeyOpen(!keyOpen));
      mapRow.append(keyToggle);
    }

    // Header: year tag, month name, hairline.
    const header = h('div', 'gs-month-header');
    const year = createSkewTag({ text: String(s.year), tone: 'ink' });
    const monthEl = h('span', 'gs-month-header-name');
    monthEl.textContent = t(s.monthName);
    // The month's temperature chart: a small ink tag at the end of the header line.
    const chart = h('button', 'g-focus gs-month-chart', { type: 'button' });
    const chartLabel = h('span', 'gs-month-chart-label');
    chartLabel.textContent = `${t('Graph')} ›`;
    chart.append(chartLabel);
    if (!s.onOpenChart) {
      // The chart is unfinished: the tag stays, inactive.
      chart.disabled = true;
      chart.title = t('Coming soon');
    }
    chart.addEventListener('click', () => s.onOpenChart?.());
    // A month before the map's first month says so (on phones on its own line, under the header).
    const before = s.beforeMap ? createSkewTag({ text: t('Before the map'), tone: 'paper', className: 'gs-month-before' }).el : null;
    header.append(year.el, monthEl);
    if (before && !compact) header.append(before);
    header.append(h('span', 'gs-month-header-rule', { 'aria-hidden': 'true' }), chart);
    const beforeRow = before && compact ? h('div', 'gs-month-before-row') : null;
    if (beforeRow) beforeRow.append(before);

    const date = createDateBlock(compact);
    const scroller = h('div', 'gs-month-scroller');

    // Actions: Open petal, divider, Previous / Next day.
    const actions = h('div', 'gs-month-actions');
    let open; let openLabel = null; let prev; let next;
    if (compact) {
      if (!bar) {
        bar = createPhoneBar({
          label: t('Day actions'),
          items: [
            { key: 'prev', icon: 'chevron-left', text: t('Previous'), aria: t('Previous day'), className: 'gs-month-barstep', onClick: () => s.onStepDay?.(-1) },
            { key: 'open', icon: 'petal', text: t('Open petal'), primary: true, className: 'gs-month-baropen', onClick: () => s.onOpenDay(s.current.dateKey) },
            { key: 'next', icon: 'chevron-right', text: t('Next'), aria: t('Next day'), className: 'gs-month-barstep', onClick: () => s.onStepDay?.(1) },
          ],
        });
      }
      open = bar.buttons.get('open');
      prev = bar.buttons.get('prev');
      next = bar.buttons.get('next');
    } else {
      bar?.el.remove();
      bar = null;
      open = h('button', 'g-focus gs-month-open', { type: 'button' });
      openLabel = h('span', 'gs-month-open-label');
      openLabel.textContent = t('Open petal');
      open.append(openLabel);
      open.addEventListener('click', () => s.onOpenDay(s.current.dateKey));
      prev = createStepButton(-1, () => s.onStepDay?.(-1));
      next = createStepButton(1, () => s.onStepDay?.(1));
      actions.append(open, h('span', 'gs-month-actions-divider', { 'aria-hidden': 'true' }), prev, next);
    }

    const legend = h('ul', `gs-month-legend${compact ? ' is-folded' : ''}${compact && keyOpen ? ' is-open' : ''}`, { 'aria-label': t('Key') });
    if (compact) legend.id = `gs-month-key-${s.monthKey}`;
    keyToggle?.setAttribute('aria-controls', legend.id);
    for (const l of LEGEND) {
      const li = h('li', 'gs-month-legend-item');
      const label = h('span');
      label.textContent = t(l.label);
      li.append(createGlyph(l.kind, 'gs-month-glyph is-s'), label);
      legend.append(li);
    }
    content.append(mapRow, header, ...(beforeRow ? [beforeRow] : []), date.el, scroller, ...(compact ? [] : [actions]));
    // On a phone the legend hangs over the fan, outside the scrolling paper.
    if (compact) {
      legend.addEventListener('click', () => setKeyOpen(false));
      root.append(legend);
    }
    else content.append(legend);

    parts = { paint, paper, content, header, mapName: mapNameEl, headerName: monthEl, yearTag: year, date, scroller, block: null, blockKey: null, open, openLabel, openBrush: null, brushKey: null, prev, next, legend, keyToggle };

    enter(mapRow, reduce ? { opacity: 0 } : { opacity: 0, x: -30 }, { opacity: 1, x: 0 }, SPRING_SNAP, ms(rowDelay(0)), instant);
    enter(header, reduce ? { opacity: 0 } : { opacity: 0, x: -30 }, { opacity: 1, x: 0 }, SPRING_SNAP, ms(rowDelay(0)), instant);
    if (!compact) enter(actions, reduce ? { opacity: 0 } : { opacity: 0, x: -30 }, { opacity: 1, x: 0 }, SPRING_SNAP, ms(rowDelay(9)), instant);
    if (!compact) enter(legend, { opacity: 0 }, { opacity: 1 }, tween(300, EASE_DEFAULT), ms(rowDelay(10)), instant);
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
    setStyle(root, { left: px(box.left), top: px(box.top), width: px(box.width), height: px(box.height) });
    if (root.inert !== s.dimmed) root.inert = s.dimmed;

    const padX = compact ? 18 : Math.max(32, Math.round(box.width * 0.085));
    setStyle(parts.content, {
      paddingLeft: px(padX), paddingRight: px(compact ? padX : padX + 12), paddingTop: px(box.contentTop),
    });
    setText(parts.headerName, t(s.monthName));
    setText(parts.mapName, s.mapName);
    // Short phones (under 700 px high) take smaller digits so the day buttons stay above the fan.
    const dayFont = compact ? (s.height < 700 ? 64 : 84) : Math.round(Math.min(168, Math.max(104, s.height * 0.17)));
    const instant = parts.instant;
    parts.date.update({ current, tone: s.tone, dayFont, reduce, delay: rowDelay(1), instant, frozen: s.frozen?.digits });

    // Records block: first fill is silent, a new day crossfades through popLayout.
    const blockKey = `${current.dateKey}|${s.entry ? JSON.stringify(s.entry) : ''}`;
    if (parts.blockKey !== blockKey) {
      const first = parts.block === null;
      const sameDay = parts.blockDay === current.dateKey;
      const old = parts.block;
      if (old) {
        if (sameDay) old.remove();
        else popOut(old, { opacity: 0 }, tween(reduce ? 100 : 80, 'ease-out'), s.frozen?.block);
      }
      parts.block = buildBlock(instant, first || sameDay);
      parts.scroller.append(parts.block);
      parts.blockKey = blockKey;
      parts.blockDay = current.dateKey;
    }

    // Open petal: brush on the month accent, or a dashed outline for a future day (the phone's bar
    // button only goes inactive).
    if (parts.open.disabled !== current.isFuture) parts.open.disabled = current.isFuture;
    if (parts.openLabel) setStyle(parts.openLabel, { color: current.isFuture ? 'var(--g-ink-soft)' : colors.ink });
    const brushKey = `${current.dateKey}|${current.isFuture}`;
    if (!compact && parts.brushKey !== brushKey) {
      parts.openBrush?.remove();
      if (current.isFuture) {
        parts.openBrush = h('span', 'gs-month-open-dashed', { 'aria-hidden': 'true' });
      } else {
        parts.openBrush = createUnderline({ kind: 'label', color: colors.accent, seed: 1, state: 'on', className: 'gs-month-open-brush' }).el;
      }
      parts.open.prepend(parts.openBrush);
      parts.brushKey = brushKey;
    }
    // The steps cross into the neighbouring month, as far as the walk goes (walkBounds).
    const day = s.current.dateKey;
    const prevOff = Boolean(s.walk) && addDays(day, -1) < s.walk.min;
    const nextOff = monthKeyOf(addDays(day, 1)) > monthKeyOf(todayKey());
    if (parts.prev.disabled !== prevOff) parts.prev.disabled = prevOff;
    if (parts.next.disabled !== nextOff) parts.next.disabled = nextOff;
    // Behind the day page the bar steps aside: the day page brings its own Save bar.
    if (bar) {
      bar.setHidden(s.dimmed);
      if (s.dimmed && keyOpen) setKeyOpen(false);
    }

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

  /** Phones: shows or folds the legend that hangs over the fan. */
  function setKeyOpen(open) {
    keyOpen = open;
    if (!parts?.keyToggle) return;
    parts.keyToggle.setAttribute('aria-expanded', String(open));
    parts.legend.classList.toggle('is-open', open);
  }

  function update(next) {
    // Another month brings its own colour and year: the panel is rebuilt in place, without entrance.
    const rebuilt = next.compact !== compact || !parts || next.monthKey !== s.monthKey || next.beforeMap !== s.beforeMap;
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
    /** Boxes of the pieces a new day replaces, read while the layout is still clean. */
    measure: () => (parts ? { digits: parts.date.measure(), block: boxOf(parts.block) } : null),
    /** The day the panel shows now (its record block), or null before the first fill. */
    shownDay: () => parts?.blockDay ?? null,
    /** The phone's tab bar, or null on wider windows; the scene hangs it on its own root. */
    bar: () => bar,
    leave() {
      window.clearTimeout(timer);
      bar?.setHidden(true);
      const reduce = prefersReducedMotion();
      const hidden = wipeHidden(reduce);
      return Promise.all([parts.paint, parts.paper].map(el => settled(animateTo(el, hidden, reduce ? REDUCED : tween(200, EASE_WIPE)))));
    },
    destroy() { window.clearTimeout(timer); },
  };
}

/* ── Scene ────────────────────────────────────────────────────────────────── */

/** The panel's leaving pieces without boxes: popOut lets them go where they are, without a layout. */
const UNMEASURED = Object.freeze({ digits: null, block: null });

export function createMonthBloom(ctx, initialProps) {
  let props = initialProps;
  let alive = true;
  const mode = 'half';
  let petals = [];
  let info = null;
  let memo = { monthKey: null, entries: null };
  let layerId = null;
  let mounted = false;
  let lastFocusDay;
  // Whether the last input inside the flower was a key (then focus follows the highlighted day).
  let byKeyboard = true;
  let lastDimmed = null;
  let lastTurn = null;
  let lastMonth = null;
  // A month switch in flight: { phase: 'fold' | 'open' | 'unfurl', petals: the folding month's petals, run }.
  let swap = null;
  let shownPetals = null;
  let swapRun = 0;
  // Fold: the top petal leaves first and sweeps the others down like a closing fan. Open: the
  // fan slides out from the top, its leading (bottom) petal first.
  const SWING_FOLD = Object.freeze({ ms: 380, stagger: 6 });
  const SWING_OPEN = Object.freeze({ ms: 560, stagger: 4, reverse: true });
  const swingTime = (swing, count) => swing.ms + swing.stagger * Math.max(0, count - 1);
  let flowerState = null; // { petals, tone, mode, activeDay, strokeScale } of the last render

  function flowerProps() {
    const { petals, tone, mode, activeDay, strokeScale } = flowerState;
    if (!swap) return { petals, tone, mode, activeDay, strokeScale, swing: null, fan: null, fade: false };
    if (swap.phase === 'fold') return { petals: swap.petals, tone, mode, activeDay: null, strokeScale, swing: SWING_FOLD, fan: 'bottom', fade: swap.fade };
    return { petals, tone, mode, activeDay, strokeScale, swing: SWING_OPEN, fan: swap.phase === 'open' ? 'top' : null, fade: swap.phase === 'open' && swap.fade };
  }

  /** Swap phases only repaint the flower, never the whole scene. */
  function paintFlower() {
    const gProps = flowerProps();
    gerbera.update(gProps);
    shownPetals = gProps.petals;
  }

  /** Folds the shown petals, swaps in the new month closed, then lets it open (see render). */
  function startSwap() {
    const run = ++swapRun;
    // A switch during a fold keeps folding the same petals; later phases fold what is shown now.
    const folding = swap?.phase === 'fold' ? swap.petals : shownPetals;
    swap = { phase: 'fold', petals: folding, run, fade: false };
    const foldMs = swingTime(SWING_FOLD, folding.length);
    // The folded stack fades out at the bottom while its last petals land.
    later(() => { if (alive && swap?.run === run && swap.phase === 'fold') { swap.fade = true; paintFlower(); } }, Math.max(0, foldMs - 160));
    later(() => {
      if (!alive || swap?.run !== run) return;
      swap = { phase: 'open', petals: null, run, fade: true };
      paintFlower();
      unfurl(run);
    }, foldMs);
  }

  /** The closed fan (phase 'open') turns open from the top down, its bottom petal leading. */
  function unfurl(run) {
    // Two frames so the closed petals are laid down before they turn open.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (!alive || swap?.run !== run) return;
      swap.phase = 'unfurl';
      paintFlower();
      later(() => { if (alive && swap?.run === run) { swap = null; paintFlower(); } }, swingTime(SWING_OPEN, flowerState.petals.length) + 60);
    }));
  }

  const el = h('section', 'gs-month');
  const srTitle = h('h2', 'gs-sr-only');
  el.append(srTitle);
  el.addEventListener('keydown', () => { byKeyboard = true; }, true);
  el.addEventListener('pointerdown', () => { byKeyboard = false; }, true);

  const stage = h('div', 'gs-month-stage');
  const blotBox = h('div', 'gs-month-box', { 'aria-hidden': 'true' });
  const compassBox = h('div', 'gs-month-box gs-month-compass', { 'aria-hidden': 'true' });
  const flowerBox = h('div', 'gs-month-box gs-month-flowerbox');
  const layer = h('div', 'gs-month-fill gs-month-flight');
  const rotator = h('div', 'gs-month-fill gs-month-turn');
  layer.append(rotator);
  flowerBox.append(layer);
  const twinsHost = h('div', 'gs-month-twins');
  let panel = null;
  let stem = null;
  let gerbera = null;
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
    const id = mapLayoutId(props.mapId);
    if (layerId && layerId !== id) ctx.layout.release(layerId, layer);
    layerId = id;
    const flight = ctx.layout.morph(id, layer);
    // While the flower flies in from another scene its size changes: hairlines stay in screen
    // pixels (non-scaling) until it has landed, then switch to the cheaper flower-unit strokes.
    if (!flight) { setCrisp(); stem?.reveal(); return; }
    crisp = false;
    const run = ++flightRun;
    const landed = () => { stem?.reveal(); if (run === flightRun) setCrisp(); };
    flight.finished.then(landed, landed);
  }

  let crisp = false;
  let flightRun = 0;
  function setCrisp() {
    if (crisp || !alive) return;
    crisp = true;
    if (!flowerState || !gerbera) return;
    flowerState = { ...flowerState, strokeScale: strokeScaleFor(lastLayout) };
    paintFlower();
  }
  let lastLayout = null;
  const strokeScaleFor = layout => (crisp && layout ? layout.S / VIEWBOX_SIZE : null);

  function whenConnected(fn) {
    if (el.isConnected) { fn(); return; }
    queueMicrotask(() => { if (el.isConnected) fn(); else requestAnimationFrame(fn); });
  }

  const twinBoxes = new WeakMap(); // twin button → last written geometry key

  // A fast sweep crosses several petals a frame: the first one lights at once, the rest of that
  // frame collapses into the last petal reached, so the scene renders at most once a frame.
  let hoverFrame = 0;
  let hoverPending = null;
  function hoverDay(dateKey) {
    if (hoverFrame) { hoverPending = dateKey; return; }
    props.onFocusDay(dateKey);
    hoverFrame = requestAnimationFrame(() => {
      hoverFrame = 0;
      const next = hoverPending;
      hoverPending = null;
      if (alive && next && next !== props.focusDay) props.onFocusDay(next);
    });
  }

  function syncTwins(layout, dimmed) {
    const { focusDay } = props;
    const seen = new Set();
    petals.forEach((p, i) => {
      seen.add(p.dateKey);
      let b = twins.get(p.dateKey);
      if (!b) {
        b = h('button', 'g-focus gs-month-twin', { type: 'button', 'data-day-button': p.dateKey });
        // Only a mouse previews by hovering: a finger that lands on a petal may be starting a
        // scrub of the fan (swipe.js), which must not jump to the petal under it.
        b.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') hoverDay(p.dateKey); });
        b.addEventListener('focus', () => props.onFocusDay(p.dateKey));
        b.addEventListener('click', () => { if (!b.classList.contains('is-future')) props.onOpenDay(p.dateKey); });
        twins.set(p.dateKey, b);
      }
      const angle = petalAngle(i, petals.length, 'half') + layout.turn;
      const c = bloomPoint(layout, angle, 62);
      const spacing = ((172 / Math.max(1, petals.length - 1)) * Math.PI) / 180 * 62 * layout.k;
      const w = Math.min(44, Math.max(24, spacing));
      const hgt = Math.max(44, 0.55 * layout.R);
      const isStop = focusDay ? p.dateKey === focusDay : i === 0;
      setAttr(b, 'aria-label', p.label);
      setAttr(b, 'aria-disabled', p.isFuture ? 'true' : null);
      setAttr(b, 'aria-current', p.isToday ? 'date' : null);
      const tab = isStop ? 0 : -1;
      setTab(b, tab);
      b.classList.toggle('is-future', p.isFuture);
      b.classList.toggle('is-off', dimmed);
      // Hovering re-renders the bloom; only touch the hit box when its geometry really moved.
      const box = `${c.x - w / 2}|${c.y - hgt / 2}|${w}|${hgt}|${angle}`;
      if (twinBoxes.get(b) !== box) {
        twinBoxes.set(b, box);
        Object.assign(b.style, {
          left: px(c.x - w / 2), top: px(c.y - hgt / 2), width: px(w), height: px(hgt), transform: `rotate(${angle}deg)`,
        });
      }
      if (!b.parentNode) twinsHost.append(b);
    });
    for (const [key, b] of twins) if (!seen.has(key)) { b.remove(); twins.delete(key); }
    syncBuds(layout, dimmed);
  }

  // ── neighbour marks ("buds") ──
  const BUD_GAP = 5; // degrees from the end petal to its bud (the stem leaves just past the last petal)
  const buds = new Map(); // dateKey → { el, shape, tag }
  /**
   * One mark past petal 1 (the previous month's last day) and one past the last petal (the next
   * month's first day): an ink diamond with an arrowhead and an ink tag naming that day (Patrik:
   * one each way, clearly marked, not a bud). Only a click or Enter turns the flower: hover leaves the month
   * alone, so a passing pointer never flips the flower.
   */
  function syncBuds(layout, dimmed) {
    const { before, after } = props.walk ? neighbourBuds(props.monthKey, props.walk, 1) : { before: [], after: [] };
    const count = petals.length;
    const step = 172 / Math.max(1, count - 1);
    const placed = [
      ...before.map(dateKey => ({ dateKey, dir: -1, angle: -4 + BUD_GAP })),
      ...after.map(dateKey => ({ dateKey, dir: 1, angle: -4 - (count - 1) * step - BUD_GAP })),
    ];
    const seen = new Set();
    for (const { dateKey, dir, angle: base } of placed) {
      seen.add(dateKey);
      let b = buds.get(dateKey);
      if (!b) {
        const el = h('button', `g-focus gs-month-bud ${dir < 0 ? 'is-prev' : 'is-next'}`, { type: 'button', 'data-bud': dateKey, 'aria-label': `${longDateLabel(dateKey)}, ${t(dir < 0 ? 'previous month' : 'next month')}` });
        // An ink diamond with an arrowhead (the garden's rail diamond), not a petal-like bud.
        const shape = h('span', 'gs-month-bud-mark', { 'aria-hidden': 'true' });
        shape.append(gardenIcon(dir < 0 ? 'chevron-left' : 'chevron-right', 'gs-month-bud-glyph'));
        const tag = h('span', 'gs-month-bud-tag', { 'aria-hidden': 'true' });
        const [y, m, d] = dateKey.split('-').map(Number);
        const label = shortDate().format(new Date(y, m - 1, d));
        tag.textContent = dir < 0 ? `‹ ${label}` : `${label} ›`;
        el.append(shape, tag);
        el.addEventListener('click', () => props.onFocusDay(dateKey));
        b = { el, shape, tag };
        buds.set(dateKey, b);
      }
      const angle = base + layout.turn;
      // The button is an anchor at the mark, just past the end petal; its tag stays upright
      // just beyond the petal tips.
      const c = bloomPoint(layout, angle, 78);
      // The tag kept inside the stage, clear of the top bar and the bottom edge.
      const far = bloomPoint(layout, angle, 94);
      const { width: vw, height: vh } = props.viewport;
      const out = { x: Math.min(vw - 60, Math.max(60, far.x)), y: Math.min(vh - 24, Math.max(84, far.y)) };
      // Where the stage edge pushes the tag onto the mark (phones), the tag alone marks the way.
      b.el.classList.toggle('is-tag-only', Math.hypot(out.x - c.x, out.y - c.y) < 40);
      b.el.classList.toggle('is-off', dimmed);
      const tab = dimmed ? -1 : 0;
      setTab(b.el, tab);
      setStyle(b.el, { left: px(c.x), top: px(c.y) });
      setStyle(b.tag, { transform: `translate(calc(${(out.x - c.x).toFixed(1)}px - 50%), calc(${(out.y - c.y).toFixed(1)}px - 50%))` });
      if (!b.el.parentNode) twinsHost.append(b.el);
    }
    for (const [key, b] of buds) if (!seen.has(key)) { b.el.remove(); buds.delete(key); }
  }

  function followFocus() {
    const { focusDay } = props;
    if (!focusDay || focusDay === lastFocusDay) { lastFocusDay = focusDay; return; }
    lastFocusDay = focusDay;
    const active = document.activeElement;
    // Focus follows the day for the keyboard only: a petal a finger pressed holds plain focus, and
    // moving it on every step of a scrub forced a layout per day (the scrub stuttered on phones).
    if (byKeyboard && active instanceof HTMLElement && twinsHost.contains(active) && active.dataset.dayButton !== focusDay) {
      twinsHost.querySelector(`[data-day-button="${focusDay}"]`)?.focus();
    }
  }

  // Undimmed means `filter: none`, not blur(0px): any filter keeps the whole flower in an offscreen
  // surface that the compositor redraws whenever something under it moves.
  function dimTarget(reduce, dimmed) {
    return reduce
      ? { opacity: dimmed ? 0.4 : 1 }
      : { x: dimmed ? '6%' : '0%', y: dimmed ? '3%' : '0%', scale: dimmed ? 0.94 : 1, opacity: dimmed ? 0.45 : 1, filter: dimmed ? 'blur(2px)' : 'none' };
  }

  function setBox(box, left, top, width, height) {
    setStyle(box, { left: px(left), top: px(top), width: px(width), height: px(height) });
  }

  function render() {
    // Read first: every write below dirties the layout, and the panel's leaving pieces need their boxes.
    // Only a new day has leaving pieces: measuring on every render forced a layout of the whole
    // page each time a scene changed behind or in front of the month.
    // Dimmed behind the day page the panel is wiped away: its pieces leave unseen, unmeasured.
    const frozen = !props.dimmed && panel && panel.shownDay() !== props.focusDay ? panel.measure() : UNMEASURED;
    dropLeaving();
    derive();
    const reduce = prefersReducedMotion();
    const { focusDay, dimmed, viewport, entries } = props;
    const { width, height, compact } = viewport;
    const layout = bloomLayout(width, height, compact);
    const box = panelBox(width, height, compact, layout);
    const first = !mounted;

    const focusIndex = focusDay ? petals.findIndex(p => p.dateKey === focusDay) : -1;
    const currentIndex = Math.max(0, focusIndex);
    const current = petals[currentIndex];
    el.classList.toggle('is-before-map', isBeforeMap(props.monthKey, props.firstMonth));
    const label = `${t(info.nameNominative)} ${info.year}`;
    setAttr(el, 'aria-label', `${label}, ${t('days')}`);
    setText(srTitle, label);

    // Day panel.
    const panelProps = {
      box, tone: info.tone, monthKey: props.monthKey, monthName: info.nameNominative, year: info.year, petals, current, currentIndex,
      mapName: props.mapName, walk: props.walk, beforeMap: isBeforeMap(props.monthKey, props.firstMonth),
      onStepDay: props.onStepDay, onEditMap: props.onEditMap,
      entry: entries[current.dateKey], compact, height, dimmed, onFocusDay: props.onFocusDay, onOpenDay: props.onOpenDay,
      onOpenChart: props.onOpenChart, frozen,
    };
    if (!panel) { panel = createDayPanel(panelProps); el.prepend(panel.el); } else panel.update(panelProps);
    const bar = panel.bar();
    if (bar && bar.el.parentNode !== el) el.append(bar.el);

    // Stage: the dimmed pose.
    setStyle(stage, { transformOrigin: `${layout.hx}px ${layout.hy}px` });
    if (stage.inert !== dimmed) stage.inert = dimmed;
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
    // Another month: the old petals fold shut from the top down, then the new month's petals
    // open from the top down (Patrik, 2026-12-24). Transform only, through the gerbera's swing.
    if (gerbera && lastMonth !== null && lastMonth !== props.monthKey && mode === 'half' && !reduce) startSwap();
    // The flower is drawn at S px for FLOWER_VIEWBOX: its hairlines can be written in flower units.
    lastLayout = layout;
    flowerState = { petals, tone: props.hubTone ?? info.tone, mode, activeDay: focusDay, strokeScale: strokeScaleFor(layout) };
    const gProps = flowerProps();
    if (!gerbera) {
      gerbera = createGerbera({ ...gProps, marks: true, unfurlStagger: true, className: 'gs-month-fill' });
      rotator.append(gerbera.el);
    } else paintFlower();
    // The fan arrives in its final turn: it opens from the top instead of spinning into place.
    if (lastTurn === null) setTo(rotator, { rotate: layout.turn });
    else if (lastTurn !== layout.turn) animateTo(rotator, { rotate: layout.turn }, reduce ? REDUCED : SPRING_PLUCK);
    lastTurn = layout.turn;

    syncTwins(layout, dimmed);
    followFocus();

    // Another month of the map: the counter blot and the compass label follow it.
    if (!first && lastMonth !== props.monthKey) {
      blot.update({ color: counterBlot(info.tone) });
      compass.update({ label: `${t(info.nameNominative).toUpperCase()} · ${info.year}` });
    }
    lastMonth = props.monthKey;
    lastDimmed = dimmed;
    if (first) mounted = true;
  }

  // Static scaffolding and entrance animations of the decorative layers.
  derive();
  el.append(stage);
  stage.append(blotBox, compassBox, flowerBox, twinsHost);
  const blot = createPaintBlot({ color: counterBlot(info.tone), variant: 2, className: 'gs-month-size-full' });
  blotBox.append(blot.el);
  const compass = createCompassLines({ label: `${t(info.nameNominative).toUpperCase()} · ${info.year}`, className: 'gs-month-fill' });
  compassBox.append(compass.el);
  {
    const reduce = prefersReducedMotion();
    enter(blotBox, reduce ? { opacity: 0 } : { opacity: 0, scale: 0.4, rotate: -14 }, { opacity: 0.92, scale: 1, rotate: 0 }, SPRING_SNAP, 180);
    enter(compassBox, reduce ? { opacity: 0 } : { opacity: 0, rotate: -30, scale: 0.9 }, { opacity: 0.2, rotate: 0, scale: 1 }, tween(800, EASE_OUT), 300);
  }
  // The fan flies in closed and opens from the top down while the head grows, as a month switch
  // opens its fan. Folding a full flower into the half fan swung the petals of its other half
  // through the bottom of the fan (2026-12-30).
  if (!prefersReducedMotion()) swap = { phase: 'open', petals: null, run: ++swapRun, fade: true };
  render();
  if (swap) unfurl(swap.run);
  whenConnected(claimFlower);

  return {
    el,
    update(next) {
      props = { ...props, ...next };
      render();
      if (layerId !== mapLayoutId(props.mapId)) claimFlower();
    },
    async leave() {
      alive = false;
      if (hoverFrame) cancelAnimationFrame(hoverFrame);
      timers.forEach(id => window.clearTimeout(id));
      const tasks = [
        panel.leave(),
        stem.leave(),
        settled(animateTo(blotBox, { opacity: 0 }, tween(160, EASE_DEFAULT))),
        settled(animateTo(compassBox, { opacity: 0 }, tween(150, EASE_DEFAULT))),
      ];
      await Promise.all(tasks);
      panel.destroy();
      if (layerId) ctx.layout.release(layerId, layer);
    },
  };
}
