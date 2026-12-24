// garden/spring/day-wheel.js — the open month's flower on the left of the day page.
// ─────────────────────────────────────────────
// The whole month as one gerbera, turned so the open day's petal points at the pinned specimen
// card. Picking another petal opens that day (through the page's unsaved-edits guard). Only on
// desktops wide enough to leave the left side empty (day-wheel-model.js decides where and if).
//
// createDayWheel({ onPick }) → { el, update({ dateKey, entries, viewport, hubTone }), leave(transition) → Promise }

import { t } from '../../i18n.js';
import { longDateLabel, monthKeyOf, monthLabel } from './dates.js';
import { h } from './day-dom.js';
import { wheelBox, wheelTurn } from './day-wheel-model.js';
import { monthInfo, monthPetals } from './garden-model.js';
import { createGerbera } from './gerbera.js';
import { petalAngle } from './geometry.js';
import { EASE_OUT, REDUCED, SPRING_PLUCK, animateTo, prefersReducedMotion, setTo, tween } from './motion.js';

const px = value => `${Math.round(value)}px`;
const TWIN_AT = 62; // flower units from the hub to the centre of a petal's hit box

/** Resolves when an animation ends (or at once when nothing ran). */
const done = animation => (animation ? animation.finished.catch(() => {}) : Promise.resolve());

export function createDayWheel({ onPick }) {
  const el = h('div', 'gs-day-wheel');
  const turner = h('div', 'gs-day-wheel-turner');
  const twinsHost = h('div', 'gs-day-wheel-twins', { role: 'group' });
  const caption = h('p', 'gs-day-wheel-caption', { 'aria-hidden': 'true' });
  turner.append(twinsHost);
  el.append(turner, caption);

  const twins = new Map(); // dateKey → button
  const state = {
    dateKey: null, entries: null, monthKey: null, petals: [], tone: 'crimson',
    hover: null, turn: null, box: null, entered: false, left: false,
  };
  let gerbera = null;

  function setHover(key) {
    if (key && state.petals.find(p => p.dateKey === key)?.isFuture) key = null; // future days can't be picked
    if (state.hover === key || state.left) return;
    state.hover = key;
    gerbera?.update({ hoverDay: key && key !== state.dateKey ? key : null });
    // Only a hovered other day is named: the page heading already names the open day and month.
    caption.textContent = key && key !== state.dateKey ? longDateLabel(key) : '';
  }

  function pick(key) {
    const petal = state.petals.find(p => p.dateKey === key);
    if (!petal || petal.isFuture || key === state.dateKey) return;
    onPick(key);
  }

  /** Arrow keys walk the petals in day order; Enter or Space opens the focused one. */
  function onKey(event, index) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    event.stopPropagation();
    const next = state.petals[Math.min(state.petals.length - 1, Math.max(0, index + step))];
    twins.get(next.dateKey)?.focus();
  }

  function syncTwins() {
    const { petals, box } = state;
    const k = box.size / 220;
    const spacing = ((360 / petals.length) * Math.PI) / 180 * TWIN_AT * k;
    const w = Math.min(40, Math.max(12, spacing * 0.95));
    const hgt = Math.max(36, 0.5 * 100 * k);
    const seen = new Set();
    petals.forEach((p, i) => {
      seen.add(p.dateKey);
      let b = twins.get(p.dateKey);
      if (!b) {
        b = h('button', 'g-focus gs-day-wheel-twin', { type: 'button', 'data-wheel-day': p.dateKey });
        b.addEventListener('pointerenter', () => setHover(p.dateKey));
        b.addEventListener('pointerleave', () => { if (state.hover === p.dateKey) setHover(null); });
        b.addEventListener('focus', () => setHover(p.dateKey));
        b.addEventListener('blur', () => { if (state.hover === p.dateKey) setHover(null); });
        b.addEventListener('click', () => pick(p.dateKey));
        twins.set(p.dateKey, b);
      }
      b.onkeydown = event => onKey(event, i);
      if (b.getAttribute('aria-label') !== p.label) b.setAttribute('aria-label', p.label);
      if (p.isFuture) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
      if (p.dateKey === state.dateKey) b.setAttribute('aria-current', 'date'); else b.removeAttribute('aria-current');
      b.classList.toggle('is-future', p.isFuture);
      b.tabIndex = p.dateKey === state.dateKey ? 0 : -1;
      // Rotate around the hub, then push out along the petal.
      const angle = petalAngle(i, petals.length, 'full');
      Object.assign(b.style, {
        width: px(w), height: px(hgt), left: px(box.size / 2 - w / 2), top: px(box.size / 2 - hgt / 2),
        transform: `rotate(${angle}deg) translateY(${-TWIN_AT * k}px)`,
      });
      if (!b.parentNode) twinsHost.append(b);
    });
    for (const [key, b] of twins) if (!seen.has(key)) { b.remove(); twins.delete(key); }
  }

  function update({ dateKey, entries, viewport, hubTone }) {
    if (state.left) return;
    const box = wheelBox(viewport.width, viewport.height, viewport.compact);
    el.hidden = !box;
    if (!box) return;
    const monthKey = monthKeyOf(dateKey);
    const monthChanged = monthKey !== state.monthKey;
    if (monthChanged || entries !== state.entries || dateKey !== state.dateKey) {
      state.petals = monthPetals(monthKey, entries);
      state.tone = monthInfo(monthKey, entries).tone;
    }
    state.dateKey = dateKey;
    state.entries = entries;
    state.monthKey = monthKey;
    state.box = box;

    Object.assign(el.style, { left: px(box.cx - box.size / 2), top: px(box.cy - box.size / 2), width: px(box.size), height: px(box.size) });
    twinsHost.setAttribute('aria-label', `${monthLabel(monthKey)}, ${t('days')}`);
    if (!state.hover || state.hover === dateKey) caption.textContent = '';

    const gProps = { petals: state.petals, tone: hubTone ?? state.tone, activeDay: dateKey, hoverDay: state.hover !== dateKey ? state.hover : null };
    if (!gerbera) {
      gerbera = createGerbera({ ...gProps, mode: 'full', marks: true, unfurlStagger: false, className: 'gs-day-wheel-flower' });
      turner.prepend(gerbera.el);
    } else gerbera.update(gProps);
    syncTwins();

    // Turn the open day's petal towards the specimen card.
    const index = Math.max(0, state.petals.findIndex(p => p.dateKey === dateKey));
    const reduce = prefersReducedMotion();
    if (!state.entered) {
      state.entered = true;
      state.turn = wheelTurn(index, state.petals.length, null);
      if (reduce) {
        setTo(turner, { rotate: state.turn, opacity: 0 });
        animateTo(turner, { opacity: 1 }, REDUCED);
      } else {
        // Comes in a quarter turn behind and settles as the card is pinned.
        setTo(turner, { rotate: state.turn - 50, scale: 0.86, opacity: 0 });
        animateTo(turner, { rotate: state.turn, scale: 1, opacity: 1 }, SPRING_PLUCK, { delay: 160 });
      }
      setTo(caption, { opacity: 0 });
      animateTo(caption, { opacity: 1 }, reduce ? REDUCED : tween(400, EASE_OUT), { delay: reduce ? 0 : 520 });
      return;
    }
    const next = monthChanged ? wheelTurn(index, state.petals.length, null) : wheelTurn(index, state.petals.length, state.turn);
    if (next !== state.turn) {
      state.turn = next;
      animateTo(turner, { rotate: next }, reduce ? REDUCED : SPRING_PLUCK);
    }
  }

  function leave(transition) {
    if (state.left) return Promise.resolve();
    state.left = true;
    if (el.hidden) return Promise.resolve();
    const reduce = prefersReducedMotion();
    caption.style.opacity = '0';
    return done(animateTo(turner, reduce ? { opacity: 0 } : { opacity: 0, scale: 0.9, rotate: state.turn - 24 }, transition));
  }

  return { el, update, leave };
}
