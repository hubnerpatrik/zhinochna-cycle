// garden/spring/title-screen.js — the entry screen (ported 1:1 from the prototype title-screen.tsx).
// ─────────────────────────────────────────────
// Built like a painterly game main menu: the menu IS the title art — giant tilted Didone words
// cascading down-right, the selected one sitting on a freshly painted brush stroke. On the right
// the current month's gerbera (the app logo) rests on a construction ring beside a cropped
// numeral of today's day. The logo is the active map's shared element (mapLayoutId), so entering the
// garden morphs it into its place on the garden line instead of fading it.
//
//   createTitleScreen(ctx, { onEnter, onToday, onProfile, viewport, entries, hubTone }) → { el, update(props), leave() }
//
// Enter: everything plays from "hidden" to "shown" (coming back from the garden ×0.8, no logo
// intro). Leave: letters scatter, a splash of the selected colour bursts behind the menu, the
// other parts slash out; the logo stays put for the shared-layout morph.

import { t } from '../../i18n.js';
import {
  createCompassLines, createCounterPlate,
  createPaintBlot, createScatterText, createSkewTag, metaphorCaps,
} from './atl.js';
import { MONTHS_NOMINATIVE, monthKeyOf, todayKey } from './dates.js';
import { cycleDayOf, cycleStarts, mapLayoutId, monthInfo, monthPetals } from './garden-model.js';
import { createGerbera } from './gerbera.js';
import {
  EASE_OUT, EASE_OVERSHOOT, EASE_WIPE, REDUCED, SPRING_PLUCK, SPRING_SNAP,
  animateTo, play, prefersReducedMotion, setTo, tween,
} from './motion.js';
import { MENU_ACCENTS, SNOW, TONE_COLORS } from './palette.js';
import { createUnderline } from './underline.js';
import { counterBlot } from './month-bloom-model.js';

/** A menu word as names read it: GARDEN → Garden (the face draws the capitals). */
const spokenWord = word => word.charAt(0) + word.slice(1).toLocaleLowerCase();
const MENU = [
  { key: 'enter', word: 'GARDEN', name: 'Enter the garden', caption: 'your maps', accent: MENU_ACCENTS[0], size: 1, indent: 0, hollow: false },
  { key: 'today', word: 'TODAY', name: "Today's petal", caption: "today's petal", accent: MENU_ACCENTS[1], size: 1.22, indent: 0.95, hollow: true },
  { key: 'profile', word: 'PROFILE', name: 'Profile and settings', caption: 'profile', accent: MENU_ACCENTS[2], size: 1.6, indent: 0.3, hollow: false },
];

/** Blot colour behind the logo: always a hue that is not the flower's own. */

/** The big splash behind the menu words: teal sets off every word's own stroke (crimson, orange, lime). */
const MENU_SPLASH = 'teal';

const WORD_STEP = 0.11;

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

// ── the screen ────────────────────────────────────────────────────────────

export function createTitleScreen(ctx, initialProps) {
  const { nav, layout } = ctx;
  const reduce = prefersReducedMotion();
  // Coming back from the garden replays the entrance about 20% faster.
  const back = nav.get().direction === -1;
  const speed = back ? 0.8 : 1;
  const uid = nextUid();
  const headingId = `title-heading-${uid}`;

  let props = { ...initialProps };
  let selected = 0;
  let armed = false;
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

  // Like a painted game menu, the words sit on one big torn splash; the outer box carries the
  // menu's tilt. It keeps one colour: following the lit word cost 10-15 fps on every hover
  // (a repaint, or stacked layers to cross-fade, of a third of the screen).
  const menuSplash = h('div', 'gs-title-abs gs-title-menusplash', { 'aria-hidden': 'true' });
  const menuSplashInner = h('div', 'gs-title-fill');
  menuSplashInner.appendChild(createPaintBlot({ color: TONE_COLORS[MENU_SPLASH].accent, variant: 0, className: 'gs-title-fill-abs' }).el);
  menuSplash.appendChild(menuSplashInner);

  const menuList = h('ul', 'gs-title-menu');
  const words = MENU.map((item, i) => createMenuWord(item, i));
  words.forEach(w => menuList.appendChild(w.li));

  const counters = h('div', 'gs-title-abs gs-title-counters');

  el.append(partner, menuSplash, lines, numeralBox, ringBox, logoBox, headingWrap, splash, menuList, counters);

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
      hubTone: props.hubTone ?? tone,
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
    const setWords = size => words.forEach((word, i) => {
      const item = MENU[i];
      word.li.style.marginLeft = `${(compact ? item.indent * 0.35 : item.indent) * size}px`;
      word.li.style.marginTop = i === 0 ? '0px' : `${size * (compact ? 0.16 : 0.05)}px`;
      word.setFontSize(size * item.size);
    });
    setWords(base);
    // Longer words of other languages (ZAHRADA, ПРОФІЛЬ…) must not run off the screen, and on
    // wide screens the menu must not bury the gerbera's heart: the whole menu shrinks until the
    // right end of every word fits. The end is measured on the tilted line (lower words sit
    // further right), with room for the lit word's 6% growth (layout widths only: the scatter
    // letters are still flying in). Everything here scales with `base`, so one ratio fits.
    const limit = compact ? w - 12 : Math.min(w - 12, cx - size * 0.24);
    const cos = Math.cos((tilt * Math.PI) / 180);
    const sin = Math.sin((-tilt * Math.PI) / 180);
    const room = words.map(word => {
      const inked = word.button.offsetWidth * 1.06;
      const end = (parseFloat(word.li.style.marginLeft) + inked) * cos + (word.li.offsetTop + word.li.offsetHeight) * sin;
      return (limit - menuLeft) / Math.max(1, end);
    });
    const fit = Math.min(1, ...room);
    if (fit < 1) setWords(base * fit);
    // The splash covers the cascade in the menu's own tilted frame, with ragged room around it.
    const b = base * fit;
    const span = Math.max(...words.map(word => parseFloat(word.li.style.marginLeft) + word.button.offsetWidth));
    const last = words[words.length - 1].li;
    place(menuSplash, menuLeft - b * 0.9, menuTop - b * 0.75, span + b * 1.1, last.offsetTop + last.offsetHeight + b * 1.3);
    menuSplash.style.transformOrigin = `${b * 0.9}px ${b * 0.75}px`;
    menuSplash.style.transform = `rotate(${tilt}deg)`;
    pushBelow();
  }

  // ── the menu words ──
  function createMenuWord(item, index) {
    const li = document.createElement('li');
    const button = h('button', 'g-focus gs-title-word', {
      type: 'button',
      'data-title-item': item.key,
      // The name starts with the word on screen, so voice control ("click Garden") finds it.
      'aria-label': `${spokenWord(t(item.word))}, ${t(item.name)}`,
      'data-accent': item.accent.text === SNOW ? 'snow' : 'ink',
    });
    const strokeBox = h('span', 'gs-title-stroke', { 'aria-hidden': 'true' });
    const brush = createUnderline({ kind: 'title', color: item.accent.fill, seed: index, className: 'gs-title-fill-abs' });
    strokeBox.appendChild(brush.el);
    const word = h('span', item.hollow ? 'g-hollow gs-title-wordtext' : 'gs-title-wordtext');
    const scatter = createScatterText({ text: metaphorCaps(t(item.word)), seed: index * 7 + 3, delay: (0.18 + index * WORD_STEP) * speed, spread: 1.6 });
    word.appendChild(scatter.el);
    button.append(strokeBox, word);
    li.appendChild(button);

    let fontSize = 0;
    let lit = false;
    let caption = null;

    function setFontSize(px) {
      fontSize = px;
      button.style.fontSize = `${px}px`;
      if (lit && !reduce) {
        animateTo(word, { x: fontSize * 0.04 }, SPRING_SNAP);
        animateTo(strokeBox, { x: fontSize * 0.04 }, SPRING_SNAP);
      }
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

    // The lit word's caption hangs under it; the words below step aside so it never covers them.
    let pushed = 0;
    function setPush(px) {
      if (px === pushed) return;
      pushed = px;
      if (reduce) setTo(li, { y: px });
      else animateTo(li, { y: px }, SPRING_SNAP);
    }

    function setLit(next) {
      if (next === lit) return;
      lit = next;
      button.classList.toggle('is-lit', lit);
      word.classList.toggle('g-hollow', !lit && item.hollow);
      brush.update({ state: lit ? 'on' : 'off' });
      if (!reduce) {
        // The swathe leans and grows with its word, so no letter steps off the paint.
        const pose = lit ? { scale: 1.06, rotate: -2.5, x: fontSize * 0.04 } : { scale: 1, rotate: 0, x: 0 };
        animateTo(word, pose, SPRING_SNAP);
        animateTo(strokeBox, pose, SPRING_SNAP);
      }
      if (lit) showCaption(); else exitCaption();
    }

    // Press reply: the word and its swathe punch out and back at once (~120 ms), before the
    // scene's own exit starts; the transition keeps its length. Keyboard presses punch on click.
    function punch() {
      if (reduce || typeof button.animate !== 'function') return;
      button.animate([{ scale: '1' }, { scale: '1.1', offset: 0.35 }, { scale: '1' }], { duration: 120, easing: 'ease-out' });
    }
    button.addEventListener('pointerdown', event => { if (event.button === 0) punch(); });
    button.addEventListener('click', event => {
      if (event.detail === 0) punch();
      actions[index]();
    });
    button.addEventListener('pointerenter', () => {
      if (button.disabled) return;
      select(index);
      // One cursor, like a game menu: while focus is in the menu it follows the pointer, so the
      // lit word is always the focused one.
      if (button !== document.activeElement && menuList.contains(document.activeElement)) button.focus({ preventScroll: true });
    });
    button.addEventListener('focus', () => select(index));

    return {
      li, button, setFontSize, setLit, setPush,
      caption: () => caption,
      fontSize: () => fontSize,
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
    () => props.onProfile && props.onProfile(),
  ];

  function select(i) {
    if (selected === i) return;
    selected = i;
    refreshLit();
  }

  function refreshLit() {
    words.forEach((word, i) => word.setLit(armed && selected === i));
    pushBelow();
  }

  /** Room the lit word's caption needs below it (px, in the menu's own tilted frame). */
  function captionRoom(i) {
    const cap = words[i].caption();
    const next = words[i + 1];
    if (!cap || !next) return 0;
    const capBottom = words[i].li.offsetTop + cap.offsetTop + cap.offsetHeight;
    // Didone capitals rise a little above the tight 0.84 line box.
    const nextInk = next.li.offsetTop - next.fontSize() * 0.06;
    return Math.max(0, Math.ceil(capBottom + 6 - nextInk));
  }

  function pushBelow() {
    const lit = armed ? selected : -1;
    const room = lit >= 0 ? captionRoom(lit) : 0;
    words.forEach((word, i) => word.setPush(lit >= 0 && i > lit ? room : 0));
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
    enterBlot(menuSplashInner, 0.1);
    enterFade(lines, 0.2);
    enterFade(numeralBox, 0.12, { y: -60 });
    enterFade(ringBox, 0.08);
    if (!reduce) {
      setTo(ringInner, { rotate: -40 });
      animateTo(ringInner, { rotate: 0 }, tween(1400 * speed, EASE_OUT));
    }
    // Coming back, the garden's head usually flies in as the logo; without one (an empty
    // garden, or a map the garden does not show) the logo plays its own intro instead of popping in.
    if (!back || !layout.has(mapLayoutId(props.mapId))) {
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
  }

  /**
   * The logo normally stays for the garden head to fly out of. When nothing claims it (an empty
   * garden has only the "+"), it winds down the way it unfurled instead of vanishing with the
   * screen. The garden mounts first and claims the flower in a microtask, so check after it.
   */
  function logoLeave() {
    return new Promise(resolve => queueMicrotask(resolve)).then(() => {
      if (!flowerId || !layout.owns(flowerId, logoLayer)) return undefined;
      if (reduce) return finishedOf(animateTo(logoAnim, { opacity: 0 }, REDUCED));
      return finishedOf(animateTo(logoAnim, { opacity: 0, scale: 0.6, rotate: -24 }, tween(560, EASE_WIPE)));
    });
  }

  // ── content that follows props ──
  function renderPartner() {
    const key = state.tone;
    if (partner.dataset.tone === key) return;
    partner.dataset.tone = key;
    partner.replaceChildren(createPaintBlot({ color: counterBlot(key), variant: 2, className: 'gs-title-fill' }).el);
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
      gerbera = createGerbera({ petals: state.petals, tone: state.hubTone, mode: 'full', marks: true, unfurlStagger: true, className: 'gs-title-fill' });
      logoSway.appendChild(gerbera.el);
    } else {
      gerbera.update({ petals: state.petals, tone: state.hubTone });
    }
    const id = mapLayoutId(props.mapId);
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
  }

  // ── start ──
  refresh(true);
  // The display font may arrive after the first layout: fit the words again once it has.
  document.fonts?.ready.then(() => { if (!leaving) applyLayout(); });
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
      const jobs = [];
      // splash of the selected colour behind the scattering letters
      const accent = MENU[selected].accent.fill;
      splash.replaceChildren(createPaintBlot({ color: accent, variant: 3, className: 'gs-title-fill' }).el);
      jobs.push(play(splash, [
        { opacity: 0, scale: 0.3, offset: 0 },
        { opacity: 0.92, scale: 1.25, offset: 0.35 },
        { opacity: 0, scale: 1.5, offset: 1 },
      ], { duration: 500, easing: EASE_OUT, skipWhenReduced: true }));
      jobs.push(finishedOf(reduce
        ? animateTo(menuSplashInner, { opacity: 0 }, REDUCED)
        : animateTo(menuSplashInner, { opacity: 0, scale: 1.12 }, tween(260, EASE_WIPE))));
      jobs.push(exitFade(lines));
      jobs.push(exitFade(numeralBox, { y: -60 }));
      jobs.push(exitFade(ringBox));
      jobs.push(exitFade(headingInner, { x: -24 }));
      jobs.push(exitFade(counters, { x: 80 }));
      jobs.push(finishedOf(reduce
        ? animateTo(partner, { opacity: 0 }, REDUCED)
        : animateTo(partner, { opacity: 0, scale: 1.15 }, tween(280, EASE_WIPE))));
      jobs.push(...words.map(w => w.leave()));
      jobs.push(logoLeave());
      return Promise.all(jobs).then(() => {
        // Another owner has usually claimed the id already; release only drops our own claim.
        if (flowerId) layout.release(flowerId, logoLayer);
      });
    },
  };
}
