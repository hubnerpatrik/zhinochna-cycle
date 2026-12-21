// garden/spring/title-screen.js — the entry screen (ported 1:1 from the prototype title-screen.tsx).
// ─────────────────────────────────────────────
// Built like a painterly game main menu: the menu IS the title art — giant tilted Didone words
// cascading down-right, the selected one sitting on a freshly painted brush stroke. On the right
// the current month's gerbera (the app logo) rests on a construction ring beside a cropped
// numeral of today's day. The logo is the shared element `flower-YYYY-MM`, so entering the
// garden morphs it into its place on the garden line instead of fading it.
//
//   createTitleScreen(ctx, { onEnter, onToday, viewport, entries }) → { el, update(props), leave() }
//
// Enter: everything plays from "hidden" to "shown" (coming back from the garden ×0.8, no logo
// intro). Leave: letters scatter, a splash of the selected colour bursts behind the menu, the
// other parts slash out; the logo stays put for the shared-layout morph.

import { t } from '../../i18n.js';
import {
  createBrushStroke, createCompassLines, createCounterPlate, createKeyHints,
  createPaintBlot, createScatterText, createSkewTag,
} from './atl.js';
import { MONTHS_NOMINATIVE, monthKeyOf, todayKey } from './dates.js';
import { cycleDayOf, cycleStarts, monthInfo, monthPetals } from './garden-model.js';
import { createGerbera } from './gerbera.js';
import {
  EASE_OUT, EASE_OVERSHOOT, EASE_WIPE, REDUCED, SPRING_PLUCK, SPRING_SNAP,
  animateTo, play, prefersReducedMotion, setTo, tween,
} from './motion.js';
import { DATA_COLORS, INK, MENU_ACCENTS, SNOW, TONE_COLORS } from './palette.js';

const MENU = [
  { key: 'enter', word: 'GARDEN', name: 'Enter the garden', caption: 'enter', accent: MENU_ACCENTS[0], size: 1, indent: 0, hollow: false },
  { key: 'today', word: 'TODAY', name: "Today's petal", caption: "today's petal", accent: MENU_ACCENTS[1], size: 1.22, indent: 0.95, hollow: true },
  { key: 'legend', word: 'KEY', name: 'Key: how to read the flower', caption: 'read the flower', accent: MENU_ACCENTS[2], size: 1.6, indent: 0.3, hollow: false },
];

/** Blot colour behind the logo: always a hue that is not the flower's own. */
const PARTNER = { crimson: 'teal', orange: 'teal', mustard: 'crimson', lime: 'crimson', teal: 'crimson', sakura: 'teal' };

const WORD_STEP = 0.11;

const LEGEND = [
  { key: 'menstruation', label: 'period' },
  { key: 'spotting', label: 'spotting' },
  { key: 'fertile', label: 'fertile (marked by hand)' },
  { key: 'temp', label: 'temperature' },
  { key: 'peak', label: 'peak' },
  { key: 'empty', label: 'no record' },
  { key: 'future', label: 'future day' },
  { key: 'today', label: 'today' },
];

const SAMPLE_PETAL = 'M0 -1 C -6.5 -6, -6.5 -19, 0 -26 C 6.5 -19, 6.5 -6, 0 -1 Z';
const SVG_NS = 'http://www.w3.org/2000/svg';

let uidCounter = 0;
const nextUid = () => `t${(uidCounter += 1)}`;

function h(tag, className, attrs = {}) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined) el.setAttribute(k, v);
  return el;
}

const finishedOf = animation => (animation ? animation.finished.catch(() => {}) : Promise.resolve());

// ── legend petal samples ──────────────────────────────────────────────────

function sampleDrop(hollow) {
  const y = -20;
  const stroke = hollow ? DATA_COLORS.spotting : INK;
  return `<path d="M 0 ${y - 3.6} C 2 ${y - 1}, 2.4 ${y + 0.6}, 0 ${y + 2} C -2.4 ${y + 0.6}, -2 ${y - 1}, 0 ${y - 3.6} Z" fill="${SNOW}" stroke="${stroke}" stroke-opacity="${hollow ? 1 : 0.55}" stroke-width="${hollow ? 0.9 : 0.5}"/>`;
}

/** Mini petal drawn with the same marks as the garden flowers. */
function createPetalSample(kind, tone) {
  const uid = nextUid();
  const colors = TONE_COLORS[tone];
  const recorded = kind === 'fertile' || kind === 'temp' || kind === 'peak';
  const fill = kind === 'menstruation' ? DATA_COLORS.menstruation : kind === 'future' ? 'none' : recorded ? `url(#rec-${uid})` : SNOW;
  const strokeColor = kind === 'spotting' ? DATA_COLORS.spotting : INK;
  const strokeOpacity = kind === 'empty' ? 0.58 : kind === 'future' ? 0.5 : 1;
  const strokeWidth = kind === 'spotting' ? 1.5 : 1;
  const dash = kind === 'spotting' ? ' stroke-dasharray="0.1 3"' : kind === 'future' ? ' stroke-dasharray="3.2 2.6"' : '';
  const cap = kind === 'spotting' ? 'round' : 'butt';
  let marks = '';
  if (kind === 'fertile') marks = `<path d="${SAMPLE_PETAL}" fill="url(#hatch-${uid})"/>`;
  if (kind === 'menstruation') marks = sampleDrop(false);
  if (kind === 'spotting') marks = sampleDrop(true);
  if (kind === 'temp') {
    marks = `<g><circle cx="0" cy="-15" r="3.2" fill="none" stroke="${SNOW}" stroke-width="2.6"/><circle cx="0" cy="-15" r="3.2" fill="none" stroke="${DATA_COLORS.temp}" stroke-width="1.4"/></g>`;
  }
  if (kind === 'peak') {
    marks = `<path d="M 0 -18 L 1.2 -14.2 L 4.6 -13 L 1.2 -11.8 L 0 -8 L -1.2 -11.8 L -4.6 -13 L -1.2 -14.2 Z" fill="${DATA_COLORS.peak}" stroke="${SNOW}" stroke-width="0.8" stroke-linejoin="round" paint-order="stroke"/>`;
  }
  if (kind === 'today') {
    marks = `<g><circle cx="0" cy="-30.6" r="2.6" fill="${colors.accent}" stroke="${INK}" stroke-width="1"/><circle cx="0" cy="-30.6" r="4.6" fill="none" stroke="${INK}" stroke-width="0.8"/></g>`;
  }
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '-16 -36 32 38');
  svg.setAttribute('class', 'gs-title-sample');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.innerHTML = `<defs>
    <linearGradient id="rec-${uid}" x1="0" y1="1" x2="0" y2="0">
      <stop offset="0%" stop-color="${colors.accent}" stop-opacity="0.75"/>
      <stop offset="34%" stop-color="${colors.tint}"/>
      <stop offset="100%" stop-color="${colors.tint}"/>
    </linearGradient>
    <pattern id="hatch-${uid}" width="3.4" height="3.4" patternUnits="userSpaceOnUse" patternTransform="rotate(38)">
      <line x1="0.8" y1="0" x2="0.8" y2="3.4" stroke="${DATA_COLORS.fertile}" stroke-width="1.25"/>
    </pattern>
  </defs>
  <path d="${SAMPLE_PETAL}" fill="${fill}" stroke="${strokeColor}" stroke-opacity="${strokeOpacity}" stroke-width="${strokeWidth}"${dash} stroke-linecap="${cap}"/>${marks}`;
  return svg;
}

// ── the screen ────────────────────────────────────────────────────────────

export function createTitleScreen(ctx, initialProps) {
  const { nav, layout } = ctx;
  const reduce = prefersReducedMotion();
  // Coming back from the garden replays the entrance about 20% faster.
  const back = nav.get().direction === -1;
  const speed = back ? 0.8 : 1;
  const uid = nextUid();
  const headingId = `title-heading-${uid}`;
  const legendId = `title-legend-${uid}`;

  let props = { ...initialProps };
  let selected = 0;
  let armed = false;
  let legendCard = null;
  let leaving = false;
  let state = null; // derived data: { month, tone, petals, recorded, cycleDay, ... }
  let flowerId = null;
  let armTimer = 0;

  // ── DOM skeleton ──
  const el = h('section', 'gs-title', { 'aria-labelledby': headingId });

  const partner = h('div', 'gs-title-abs');
  const lines = document.createElementNS(SVG_NS, 'svg');
  lines.setAttribute('class', 'gs-title-lines');
  lines.setAttribute('aria-hidden', 'true');
  lines.setAttribute('focusable', 'false');
  const lineEls = [0, 1, 2].map(() => document.createElementNS(SVG_NS, 'line'));
  const lineGroup = document.createElementNS(SVG_NS, 'g');
  lineGroup.setAttribute('fill', 'none');
  lineGroup.setAttribute('stroke', 'currentColor');
  lineEls.forEach(l => lineGroup.appendChild(l));
  lines.appendChild(lineGroup);

  const numeralBox = h('div', 'gs-title-abs gs-title-numeral', { 'aria-hidden': 'true' });
  const monthNameEl = h('span', 'gs-title-monthname');
  const dayNumeralEl = h('span', 'g-hollow gs-title-daynumeral');
  numeralBox.append(monthNameEl, dayNumeralEl);

  const ringBox = h('div', 'gs-title-abs', { 'aria-hidden': 'true' });
  const ringInner = h('div', 'gs-title-fill');
  const compass = createCompassLines({ className: 'gs-title-compass' });
  ringInner.appendChild(compass.el);
  ringBox.appendChild(ringInner);

  const logoBox = h('div', 'gs-title-abs');
  const logoLayer = h('div', 'gs-title-fill');
  const logoAnim = h('div', 'gs-title-fill');
  const logoSway = h('div', 'g-sway gs-title-fill');
  logoSway.style.setProperty('--sway-dur', '7.5s');
  logoLayer.appendChild(logoAnim);
  logoAnim.appendChild(logoSway);
  logoBox.appendChild(logoLayer);

  const headingWrap = h('div', 'gs-title-abs gs-title-heading-wrap');
  const headingInner = h('div', 'gs-title-heading');
  const badge = h('span', 'gs-title-badge', { 'aria-hidden': 'true' });
  badge.appendChild(h('span', 'gs-title-badge-dot'));
  const heading = h('h1', 'g-halo gs-title-h1', { id: headingId });
  heading.textContent = t('Cycle Garden');
  headingInner.append(badge, heading);
  headingWrap.appendChild(headingInner);

  const splash = h('div', 'gs-title-abs gs-title-splash', { 'aria-hidden': 'true' });

  const menuList = h('ul', 'gs-title-menu');
  const words = MENU.map((item, i) => createMenuWord(item, i));
  words.forEach(w => menuList.appendChild(w.li));

  const counters = h('div', 'gs-title-abs gs-title-counters');
  const hintsBox = h('div', 'gs-title-abs gs-title-hints');
  hintsBox.appendChild(createKeyHints({ items: [{ k: '↵', label: t('Confirm') }, { k: '↑↓', label: t('Select') }] }).el);
  const footer = h('p', 'gs-title-abs gs-title-footer');
  footer.textContent = t('Cycle Garden is a personal record. No medical advice, no predictions.');

  el.append(partner, lines, numeralBox, ringBox, logoBox, headingWrap, splash, menuList, counters, hintsBox, footer);

  let gerbera = null;
  let counterKey = '';

  // ── derived data ──
  function derive() {
    const entries = props.entries || {};
    const today = todayKey();
    const month = monthKeyOf(today);
    const petals = monthPetals(month, entries, today);
    const tone = monthInfo(month, entries, today).tone;
    state = {
      entries,
      today,
      month,
      petals,
      tone,
      recorded: petals.filter(p => p.hasRecord).length,
      cycleDay: cycleDayOf(today, cycleStarts(entries)),
      dayNumber: Number(today.slice(8)),
      monthName: MONTHS_NOMINATIVE[Number(month.slice(5)) - 1],
    };
  }

  // ── geometry (px) ──
  function place(node, left, top, width, height) {
    node.style.left = `${left}px`;
    node.style.top = `${top}px`;
    if (width !== undefined) { node.style.width = `${width}px`; node.style.height = `${height}px`; }
  }

  function applyLayout() {
    const { width: w, height: hgt, compact } = props.viewport;
    const size = compact ? Math.min(w * 0.8, hgt * 0.37) : Math.min(hgt * 0.9, w * 0.52);
    const cx = w - size * 0.42;
    const cy = compact ? 60 + size * 0.47 : hgt * 0.53;
    const ring = size * 1.32;
    const base = compact ? Math.min(w * 0.158, hgt * 0.08) : Math.min(w * 0.088, hgt * 0.145);
    const tilt = compact ? -12 : -14;
    const menuLeft = compact ? 14 : w * 0.045;
    const menuTop = compact ? hgt * 0.5 : hgt * 0.33;
    const numeral = compact ? Math.min(w * 0.5, 200) : Math.min(hgt * 0.6, w * 0.38);
    el.classList.toggle('is-compact', compact);

    place(partner, cx - size * 0.66, cy - size * 0.62, size * 1.0, size * 0.78);

    lines.setAttribute('viewBox', `0 0 ${w} ${hgt}`);
    const setLine = (node, x1, y1, x2, y2, sw, so, dash) => {
      node.setAttribute('x1', x1); node.setAttribute('y1', y1);
      node.setAttribute('x2', x2); node.setAttribute('y2', y2);
      node.setAttribute('stroke-width', sw); node.setAttribute('stroke-opacity', so);
      if (dash) node.setAttribute('stroke-dasharray', dash);
    };
    const yMenu = menuTop + base * 3.3;
    setLine(lineEls[0], 0, yMenu, w, yMenu - w * Math.tan((-tilt * Math.PI) / 180), 0.7, 0.45);
    setLine(lineEls[1], cx - hgt * 0.9, cy + hgt * 1.1, cx + hgt * 0.45, cy - hgt * 0.55, 0.6, 0.5);
    const yFoot = hgt - (compact ? 112 : 96);
    setLine(lineEls[2], 0, yFoot, w, yFoot, 0.5, 0.35, '2 6');

    numeralBox.style.marginRight = `${-numeral * 0.05}px`;
    numeralBox.style.marginTop = `${compact ? 58 : 60 - numeral * 0.06}px`;
    monthNameEl.style.marginTop = `${numeral * 0.06}px`;
    dayNumeralEl.style.fontSize = `${numeral}px`;

    place(ringBox, cx - ring / 2, cy - ring / 2, ring, ring);
    place(logoBox, cx - size / 2, cy - size / 2, size, size);
    place(headingWrap, compact ? cx - size * 0.5 : cx - size * 0.56, compact ? cy + size * 0.34 : cy + size * 0.42);
    place(splash, menuLeft - base * 0.5, menuTop - base * 1.2, base * 7, base * 4.6);

    menuList.style.left = `${menuLeft}px`;
    menuList.style.top = `${menuTop}px`;
    menuList.style.transform = `rotate(${tilt}deg)`;
    words.forEach((word, i) => {
      const item = MENU[i];
      word.li.style.marginLeft = `${(compact ? item.indent * 0.35 : item.indent) * base}px`;
      word.li.style.marginTop = i === 0 ? '0px' : `${base * (compact ? 0.16 : 0.05)}px`;
      word.setFontSize(base * item.size);
    });
  }

  // ── the menu words ──
  function createMenuWord(item, index) {
    const li = document.createElement('li');
    const button = h('button', 'g-focus gs-title-word', {
      type: 'button',
      'data-title-item': item.key,
      'aria-label': t(item.name),
      'data-accent': item.accent.text === SNOW ? 'snow' : 'ink',
    });
    if (item.key === 'legend') {
      button.setAttribute('aria-expanded', 'false');
      button.setAttribute('aria-controls', legendId);
    }
    const strokeBox = h('span', 'gs-title-stroke', { 'aria-hidden': 'true' });
    const brush = createBrushStroke({ color: item.accent.fill, active: false, variant: index, className: 'gs-title-fill-abs' });
    strokeBox.appendChild(brush.el);
    const word = h('span', item.hollow ? 'g-hollow gs-title-wordtext' : 'gs-title-wordtext');
    const scatter = createScatterText({ text: t(item.word), seed: index * 7 + 3, delay: (0.18 + index * WORD_STEP) * speed, spread: 1.6 });
    word.appendChild(scatter.el);
    button.append(strokeBox, word);
    li.appendChild(button);

    let fontSize = 0;
    let lit = false;
    let caption = null;

    function setFontSize(px) {
      fontSize = px;
      button.style.fontSize = `${px}px`;
      if (lit && !reduce) animateTo(word, { x: fontSize * 0.04 }, SPRING_SNAP);
    }

    function showCaption() {
      const box = h('span', 'gs-title-caption', { 'aria-hidden': 'true' });
      const tag = createSkewTag({ text: t(item.caption), tone: 'ink', className: ctxCompact() ? '' : 'gs-title-tag-lg' });
      box.appendChild(tag.el);
      button.appendChild(box);
      if (reduce) {
        setTo(box, { opacity: 0 });
        animateTo(box, { opacity: 1 }, REDUCED);
      } else {
        setTo(box, { opacity: 0, x: -18, skewX: -14 });
        animateTo(box, { opacity: 1, x: 0, skewX: 0 }, SPRING_SNAP, { delay: 120 });
      }
      caption = box;
    }

    function exitCaption() {
      const box = caption;
      caption = null;
      if (!box) return Promise.resolve();
      const anim = reduce
        ? animateTo(box, { opacity: 0 }, REDUCED)
        : animateTo(box, { opacity: 0, x: 14 }, tween(120, EASE_WIPE));
      return finishedOf(anim).then(() => box.remove());
    }

    function setLit(next) {
      if (next === lit) return;
      lit = next;
      button.classList.toggle('is-lit', lit);
      word.classList.toggle('g-hollow', !lit && item.hollow);
      brush.update({ active: lit });
      if (!reduce) {
        animateTo(word, lit ? { scale: 1.06, rotate: -2.5, x: fontSize * 0.04 } : { scale: 1, rotate: 0, x: 0 }, SPRING_SNAP);
      }
      if (lit) showCaption(); else exitCaption();
    }

    button.addEventListener('click', () => actions[index]());
    button.addEventListener('pointerenter', () => select(index));
    button.addEventListener('focus', () => select(index));

    return {
      li, button, setFontSize, setLit,
      setExpanded: open => button.setAttribute('aria-expanded', String(open)),
      leave() {
        const letters = scatter.leave ? scatter.leave() : Promise.resolve();
        // The brush stroke wipes off with the whole screen; a lit caption exits on its own.
        const strokeOut = finishedOf(reduce ? animateTo(strokeBox, { opacity: 0 }, REDUCED) : animateTo(strokeBox, { opacity: 0 }, tween(140, 'ease-out')));
        return Promise.all([letters, strokeOut, exitCaption()]);
      },
    };
  }

  const ctxCompact = () => Boolean(props.viewport && props.viewport.compact);
  const actions = [
    () => props.onEnter && props.onEnter(),
    () => props.onToday && props.onToday(),
    () => toggleLegend(),
  ];

  function select(i) {
    if (selected === i) return;
    selected = i;
    refreshLit();
  }

  function refreshLit() {
    words.forEach((word, i) => word.setLit(armed && selected === i));
  }

  // ── legend ──
  function onEscapeTitle() { closeLegend(); }

  function toggleLegend() {
    if (legendCard && !legendCard.exiting) closeLegend(); else openLegend();
  }

  function openLegend() {
    if (legendCard) legendCard.el.remove();
    legendCard = buildLegendCard();
    el.appendChild(legendCard.el);
    words[2].setExpanded(true);
    window.addEventListener('garden:escape-title', onEscapeTitle);
    const card = legendCard.el;
    if (reduce) {
      setTo(card, { opacity: 0 });
      animateTo(card, { opacity: 1 }, REDUCED);
    } else {
      setTo(card, { opacity: 0, x: 60, rotate: 3 });
      animateTo(card, { opacity: 1, x: 0, rotate: -1.5 }, SPRING_SNAP);
    }
  }

  function exitLegend() {
    const current = legendCard;
    if (!current || current.exiting) return Promise.resolve();
    current.exiting = true;
    const anim = reduce
      ? animateTo(current.el, { opacity: 0 }, REDUCED)
      : animateTo(current.el, { opacity: 0, x: 60, skewX: -8 }, tween(200, EASE_WIPE));
    return finishedOf(anim).then(() => {
      current.el.remove();
      if (legendCard === current) legendCard = null;
    });
  }

  function closeLegend({ focus = true } = {}) {
    if (!legendCard || legendCard.exiting) return;
    window.removeEventListener('garden:escape-title', onEscapeTitle);
    words[2].setExpanded(false);
    exitLegend();
    if (focus) words[2].button.focus();
  }

  function buildLegendCard() {
    const headId = `${legendId}-heading`;
    const card = h('div', 'gs-title-legend', { id: legendId, role: 'region', 'aria-labelledby': headId });
    const head = h('h2', 'gs-title-legend-head', { id: headId });
    head.textContent = t('How to read the flower');
    const list = h('ul', 'gs-title-legend-list');
    const rows = LEGEND.map(row => {
      const li = h('li', 'gs-title-legend-row');
      const label = document.createElement('span');
      label.textContent = t(row.label);
      li.appendChild(label);
      list.appendChild(li);
      return { li, row, label };
    });
    const close = h('button', 'g-focus gs-title-close', { type: 'button' });
    const closeLabel = document.createElement('span');
    closeLabel.textContent = t('Close');
    close.appendChild(closeLabel);
    close.addEventListener('click', () => closeLegend());
    card.append(head, list, close);
    const card_ = { el: card, exiting: false, rows, fill() { rows.forEach(r => { r.sample?.remove(); r.sample = createPetalSample(r.row.key, state.tone); r.li.prepend(r.sample); }); } };
    card_.tone = state.tone;
    card_.fill();
    return card_;
  }

  // ── motion: enter ──
  function enterFade(node, delay, from = {}) {
    if (reduce) {
      setTo(node, { opacity: 0 });
      animateTo(node, { opacity: 1 }, REDUCED);
      return;
    }
    setTo(node, { opacity: 0, ...from });
    animateTo(node, { opacity: 1, x: 0, y: 0 }, tween(500 * speed, EASE_OUT), { delay: delay * speed * 1000 });
  }

  function exitFade(node, from = {}) {
    if (reduce) return finishedOf(animateTo(node, { opacity: 0 }, REDUCED));
    return finishedOf(animateTo(node, { opacity: 0, x: (from.x ?? 0) * 0.6, y: (from.y ?? 0) * 0.6 }, tween(220, EASE_WIPE)));
  }

  function enterBlot(node, delay) {
    if (reduce) {
      setTo(node, { opacity: 0 });
      animateTo(node, { opacity: 1 }, REDUCED);
      return;
    }
    setTo(node, { opacity: 0, scale: 0.35, rotate: -8 });
    animateTo(node, { opacity: 1, scale: 1, rotate: 0 }, tween(550 * speed, EASE_OVERSHOOT), { delay: delay * speed * 1000 });
  }

  function enterAll() {
    enterBlot(partner, 0.05);
    enterFade(lines, 0.2);
    enterFade(numeralBox, 0.12, { y: -60 });
    enterFade(ringBox, 0.08);
    if (!reduce) {
      setTo(ringInner, { rotate: -40 });
      animateTo(ringInner, { rotate: 0 }, tween(1400 * speed, EASE_OUT));
    }
    // The logo intro is skipped when coming back.
    if (!back) {
      if (reduce) {
        setTo(logoAnim, { opacity: 0 });
        animateTo(logoAnim, { opacity: 1 }, REDUCED);
      } else {
        setTo(logoAnim, { opacity: 0, scale: 0.82, rotate: -24 });
        animateTo(logoAnim, { opacity: 1, scale: 1, rotate: 0 }, tween(1000, EASE_OUT));
      }
    }
    enterFade(headingInner, 0.5, { x: -24 });
    enterFade(counters, 0.55, { x: 80 });
    enterFade(hintsBox, 0.7, { x: 40 });
    enterFade(footer, 0.75);
  }

  // ── content that follows props ──
  function renderPartner() {
    const key = state.tone;
    if (partner.dataset.tone === key) return;
    partner.dataset.tone = key;
    partner.replaceChildren(createPaintBlot({ color: TONE_COLORS[PARTNER[key]].accent, variant: 2, className: 'gs-title-fill' }).el);
  }

  function renderCounters() {
    const key = `${state.recorded}|${state.cycleDay}`;
    if (key === counterKey) return;
    counterKey = key;
    const nodes = [createCounterPlate({ label: t('Records'), value: state.recorded, className: 'gs-title-plate gs-title-plate-records' }).el];
    if (state.cycleDay != null) {
      nodes.push(createCounterPlate({ label: t('Cycle day'), value: state.cycleDay, className: 'gs-title-plate gs-title-plate-cycle' }).el);
    }
    counters.replaceChildren(...nodes);
  }

  function renderLogo() {
    if (!gerbera) {
      gerbera = createGerbera({ petals: state.petals, tone: state.tone, mode: 'full', marks: true, unfurlStagger: true, className: 'gs-title-fill' });
      logoSway.appendChild(gerbera.el);
    } else {
      gerbera.update({ petals: state.petals, tone: state.tone });
    }
    const id = `flower-${state.month}`;
    if (id !== flowerId) {
      if (flowerId) layout.release(flowerId, logoLayer);
      flowerId = id;
      // The title sits at its final pose; the previous owner (garden head) flies in. The stage
      // appends `el` right after creation, so the morph measures on the next microtask.
      queueMicrotask(() => {
        if (leaving || flowerId !== id) return;
        if (el.isConnected) layout.morph(id, logoLayer, SPRING_PLUCK);
        else layout.register(id, logoLayer);
      });
    }
  }

  function renderText() {
    monthNameEl.textContent = t(state.monthName);
    dayNumeralEl.textContent = String(state.dayNumber).padStart(2, '0');
  }

  function refresh(first = false) {
    const prevEntries = state && state.entries;
    derive();
    applyLayout();
    renderText();
    renderPartner();
    renderCounters();
    if (first || prevEntries !== state.entries || !gerbera) renderLogo();
    if (legendCard && !legendCard.exiting && legendCard.tone !== state.tone) {
      legendCard.tone = state.tone;
      legendCard.fill();
    }
  }

  // ── start ──
  refresh(true);
  enterAll();
  armTimer = window.setTimeout(() => {
    armed = true;
    refreshLit();
  }, reduce ? 0 : (0.25 + MENU.length * WORD_STEP + 0.2) * speed * 1000);

  return {
    el,

    update(next) {
      props = { ...props, ...next };
      refresh(false);
    },

    /** Exit: letters scatter, a splash bursts, the rest slashes out; the logo stays for the morph. */
    leave() {
      if (leaving) return Promise.resolve();
      leaving = true;
      window.clearTimeout(armTimer);
      window.removeEventListener('garden:escape-title', onEscapeTitle);
      const jobs = [];
      // splash of the selected colour behind the scattering letters
      const accent = MENU[selected].accent.fill;
      splash.replaceChildren(createPaintBlot({ color: accent, variant: 3, className: 'gs-title-fill' }).el);
      jobs.push(play(splash, [
        { opacity: 0, scale: 0.3, offset: 0 },
        { opacity: 0.92, scale: 1.25, offset: 0.35 },
        { opacity: 0, scale: 1.5, offset: 1 },
      ], { duration: 500, easing: EASE_OUT, skipWhenReduced: true }));
      jobs.push(exitFade(lines));
      jobs.push(exitFade(numeralBox, { y: -60 }));
      jobs.push(exitFade(ringBox));
      jobs.push(exitFade(headingInner, { x: -24 }));
      jobs.push(exitFade(counters, { x: 80 }));
      jobs.push(exitFade(hintsBox, { x: 40 }));
      jobs.push(exitFade(footer));
      jobs.push(finishedOf(reduce
        ? animateTo(partner, { opacity: 0 }, REDUCED)
        : animateTo(partner, { opacity: 0, scale: 1.15 }, tween(280, EASE_WIPE))));
      jobs.push(...words.map(w => w.leave()));
      if (legendCard) jobs.push(exitLegend());
      return Promise.all(jobs).then(() => {
        // Another owner has usually claimed the id already; release only drops our own claim.
        if (flowerId) layout.release(flowerId, logoLayer);
      });
    },
  };
}
