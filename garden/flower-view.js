// garden/flower-view.js — the Květ view of Variant D: the month wheel with the day card
// beside it, and the detached petal (the day as its own screen) on click or Enter.
// ─────────────────────────────────────────────
// Selection fast path (d-tech-spike §4): the wheel answers a step at once and the app's
// selectColumn runs once, 150 ms after the wheel settles, so a held arrow never re-renders the
// whole map. Month steps set store.month/year like the classic arrows. The detached view flies a
// clone of the petal (WAAPI, interruptible from its live transform) and returns focus on close.

import { store } from '../store.js';
import { t, getLocale } from '../i18n.js';
import { formatDateKey } from '../date-utils.js';
import { escapeHtml } from '../views/view-utils.js';
import { monthFlower } from './month-flower-model.js';
import { moveIndex } from './petal-geometry.js';
import { createWheel, dayAnnouncement, bigPetalMarkup, shapeCopy, PETAL_BOX } from './wheel.js';
import { slipRows, slipHeader, cardMarkup, detachedMarkup } from './petal-slip.js';

const COMMIT_DELAY = 150;
const STEP_INTERVAL = 83; // a held key steps at most 12 times a second
const EASE_OUT = 'cubic-bezier(0.2, 0.9, 0.25, 1)';
const EASE_IN = 'cubic-bezier(0.55, 0, 0.75, 0.2)';

const LEGEND = [
  ['bleed', 'bleeding'],
  ['mark', 'your mark'],
  ['temp', 'temperature recorded'],
  ['future', 'still to come'],
  ['start', 'cycle start'],
];
const legendGlyph = kind => `<svg class="d-legend-glyph is-${kind}" viewBox="-11 -7 22 14" aria-hidden="true" focusable="false">`
  + (kind === 'start' ? '<rect x="-1.5" y="-7" width="3" height="14"/>' : '<path d="M-9 0C-5-4 4-5 9 0C4 5-5 4-9 0Z"/>')
  + (kind === 'mark' ? '<circle cx="4" r="2.4"/>' : '') + (kind === 'temp' ? '<circle r="2.4"/>' : '') + '</svg>';

const STAGE = `
  <div class="d-flower-left">
    <div class="d-months">
      <button type="button" class="d-month-step" data-month="-1"></button>
      <button type="button" class="d-month-step" data-month="1"></button>
    </div>
    <div class="d-wheel-wrap">
      <div class="d-wheel" role="listbox" tabindex="0"></div>
      <button type="button" class="d-day-step is-prev" data-step="-1" tabindex="-1"></button>
      <button type="button" class="d-day-step is-next" data-step="1" tabindex="-1"></button>
      <svg class="d-flick" viewBox="0 0 128 18" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path class="d-flick-rose" d="M0 4C26 1 74 0 128 2L123 9L128 16C80 19 30 19 2 16L6 10Z"/><path class="d-flick-teal" d="M14 22H50"/></svg>
      <p class="d-notch-label" aria-hidden="true"><b class="d-notch-day"></b><i class="d-notch-weekday"></i></p>
    </div>
    <ul class="d-legend"></ul>
  </div>
  <div class="d-flower-right"></div>
  <div class="d-detached">
    <div class="d-detached-art" aria-hidden="true"></div>
    <button type="button" class="d-leaf-step is-prev" data-step="-1"></button>
    <button type="button" class="d-leaf-step is-next" data-step="1"></button>
    <div class="d-detached-slot"></div>
  </div>
  <p class="d-sr-only" aria-live="polite"></p>`;

const reducedMotionQuery = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const monthWord = (year, month) => new Intl.DateTimeFormat(getLocale(), { month: 'long' }).format(new Date(year, month, 1));
const shortDate = key => new Intl.DateTimeFormat(getLocale(), { day: 'numeric', month: 'numeric' }).format(new Date(`${key}T12:00:00`));
const shortWeekday = key => new Intl.DateTimeFormat(getLocale(), { weekday: 'short' }).format(new Date(`${key}T12:00:00`));

/** Mounts the flower view into the active map screen. `host` gives selectDay(key) and editDay(). */
export function createFlowerView({ document = globalThis.document, getHost = () => null } = {}) {
  const screen = document.getElementById('activeMapScreen');
  const stage = document.createElement('div');
  stage.className = 'd-flower-stage';
  stage.innerHTML = STAGE;
  screen?.prepend(stage);
  const $ = selector => stage.querySelector(selector);
  const wheelElement = $('.d-wheel');
  const wrap = $('.d-wheel-wrap');
  const right = $('.d-flower-right');
  const detached = $('.d-detached');
  const detachedSlot = $('.d-detached-slot');
  const art = $('.d-detached-art');
  const live = $('[aria-live]');
  const media = reducedMotionQuery();
  const reduced = () => Boolean(media?.matches);

  let pendingKey = null;
  let commitTimer = 0;
  let cardKey = '';
  let detachedKey = '';
  let open = false;
  let lastStep = 0;
  let flight = { generation: 0, animations: [], clone: null };

  const wheel = createWheel({
    element: wheelElement,
    reducedMotion: reduced,
    onSelect: (index, day) => {
      pendingKey = day.key;
      clearTimeout(commitTimer);
      renderSide(day);
    },
    onSettle: (index, day) => {
      clearTimeout(commitTimer);
      commitTimer = setTimeout(() => {
        live.textContent = dayAnnouncement(day);
        commit();
      }, COMMIT_DELAY);
    },
    onActivate: index => openDetached(index),
  });

  function commit() {
    clearTimeout(commitTimer);
    const key = pendingKey;
    pendingKey = null;
    if (key && key !== store.selectedKey) getHost()?.selectDay(key);
  }

  function modelFor(selectedKey) {
    return monthFlower({
      entries: store.entries,
      fertileRange: store.fertileRange,
      year: store.year,
      month: store.month,
      todayKey: formatDateKey(new Date()),
      selectedKey,
    });
  }

  const withSelection = (model, index) => ({
    ...model,
    selectedIndex: index,
    days: model.days.map((day, at) => ({ ...day, isSelected: at === index })),
  });

  function rowsFor(day) {
    return slipRows(store.entries[day.key], {
      usualMeasurementTime: store.getActiveMapProfile?.()?.usualMeasurementTime ?? null,
      isFuture: day.isFuture,
      userMark: day.userMark,
    });
  }

  function renderSide(day) {
    const header = slipHeader(day);
    const rows = rowsFor(day);
    const card = cardMarkup({ header, rows });
    if (card !== cardKey) {
      cardKey = card;
      right.innerHTML = card;
    }
    $('.d-notch-day').textContent = String(day.day);
    $('.d-notch-weekday').textContent = shortWeekday(day.key);
    const days = wheel.model?.days ?? [];
    const index = days.findIndex(item => item.key === day.key);
    for (const [selector, offset, label] of [['.d-day-step.is-prev', -1, 'Previous day'], ['.d-day-step.is-next', 1, 'Next day'],
      ['.d-leaf-step.is-prev', -1, 'Previous day'], ['.d-leaf-step.is-next', 1, 'Next day']]) {
      const button = $(selector);
      const neighbour = days[index + offset];
      button.classList.toggle('is-gone', !neighbour);
      if (!neighbour) continue;
      const words = `${neighbour.day}.`;
      button.innerHTML = offset < 0 ? `<span aria-hidden="true">‹</span> ${escapeHtml(words)}` : `${escapeHtml(words)} <span aria-hidden="true">›</span>`;
      button.setAttribute('aria-label', `${t(label)}, ${shortDate(neighbour.key)}`);
    }
    if (open) renderDetached(day, header, rows);
  }

  function renderDetached(day, header = slipHeader(day), rows = rowsFor(day)) {
    const body = detachedMarkup({ header, rows });
    if (body === detachedKey) return;
    const focused = detachedSlot.contains(document.activeElement) ? document.activeElement : null;
    const refocus = focused?.classList.contains('d-detached-title');
    detachedKey = body;
    detachedSlot.innerHTML = body;
    art.innerHTML = bigPetalMarkup(day);
    if (refocus) $('.d-detached-title')?.focus({ preventScroll: true });
  }

  function renderMonthButtons() {
    const { year, month } = store;
    for (const button of stage.querySelectorAll('.d-month-step')) {
      const direction = Number(button.dataset.month);
      const target = new Date(year, month + direction, 1);
      const word = monthWord(target.getFullYear(), target.getMonth());
      button.innerHTML = direction < 0 ? `<span aria-hidden="true">‹</span> ${escapeHtml(word)}` : `${escapeHtml(word)} <span aria-hidden="true">›</span>`;
      button.setAttribute('aria-label', `${t(direction < 0 ? 'Previous month' : 'Next month')}: ${word}`);
    }
  }

  function renderLegend() {
    $('.d-legend').setAttribute('aria-label', t('Petal legend'));
    $('.d-legend').innerHTML = LEGEND.map(([kind, label]) => `<li>${legendGlyph(kind)}${escapeHtml(t(label))}</li>`).join('');
  }

  let language = '';
  /** Follows the store after every render (and the shell's own updates). */
  function update() {
    if (!store.getActiveMapId?.()) return;
    if (document.documentElement.lang !== language) {
      language = document.documentElement.lang;
      cardKey = '';
      detachedKey = '';
      renderLegend();
      wheel.build(modelFor(pendingKey ?? wheel.model?.days[wheel.selected]?.key ?? store.selectedKey));
    }
    let model = modelFor(pendingKey ?? store.selectedKey);
    if (model.selectedIndex < 0) {
      const keep = wheel.model?.monthKey === model.monthKey ? wheel.selected : -1;
      const index = keep >= 0 ? keep : model.todayIndex >= 0 ? model.todayIndex : 0;
      model = withSelection(model, index);
      pendingKey = model.days[index].key;
      clearTimeout(commitTimer);
      commitTimer = setTimeout(commit, COMMIT_DELAY);
    }
    const rebuilt = wheel.update(model, { follow: !pendingKey });
    if (rebuilt && open) wheel.setDetached(wheel.selected);
    renderMonthButtons();
    renderSide(wheel.model.days[wheel.selected]);
  }

  // ─── day and month steps ───
  function step(move) {
    const time = performance.now();
    if (move.repeat && time - lastStep < STEP_INTERVAL) return;
    lastStep = time;
    if (!wheel.model) return;
    wheel.select(moveIndex(wheel.selected, wheel.count, move));
  }

  let monthAnimation = null;
  let pendingSwap = null;
  function changeMonth(direction) {
    if (!wheel.model) return;
    if (pendingSwap) {
      const swap = pendingSwap;
      pendingSwap = null;
      monthAnimation?.cancel();
      swap();
    }
    const keepDay = wheel.model.days[wheel.selected].day;
    const target = new Date(store.year, store.month + direction, 1);
    if (open) closeDetached({ instant: true });
    const swap = () => {
      store.year = target.getFullYear();
      store.month = target.getMonth();
      const last = new Date(store.year, store.month + 1, 0).getDate();
      const key = formatDateKey(new Date(store.year, store.month, Math.min(keepDay, last)));
      pendingKey = key;
      wheel.build(modelFor(key));
      renderMonthButtons();
      renderSide(wheel.model.days[wheel.selected]);
      clearTimeout(commitTimer);
      commitTimer = setTimeout(() => {
        live.textContent = dayAnnouncement(wheel.model.days[wheel.selected]);
        commit();
      }, COMMIT_DELAY);
    };
    monthAnimation?.cancel();
    if (reduced() || typeof wheelElement.animate !== 'function') {
      swap();
      monthAnimation = wheelElement.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 120 }) ?? null;
      return;
    }
    const distance = 0.03 * globalThis.innerWidth * direction;
    pendingSwap = swap;
    monthAnimation = wheelElement.animate([{ transform: 'none', opacity: 1 }, { transform: `translateX(${-distance}px)`, opacity: 0 }],
      { duration: 140, easing: EASE_IN });
    monthAnimation.finished.then(() => {
      if (pendingSwap !== swap) return;
      pendingSwap = null;
      swap();
      monthAnimation = wheelElement.animate([{ transform: `translateX(${distance}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }],
        { duration: 180, easing: EASE_OUT });
    }).catch(() => {});
  }

  // ─── the detached petal: fly, open, close ───
  function stopFlight() {
    const clone = flight.clone;
    const live = clone?.isConnected ? getComputedStyle(clone).transform : null;
    flight.animations.forEach(animation => animation.cancel());
    flight.animations = [];
    return live && live !== 'none' ? live : null;
  }

  function makeClone(key, unit) {
    flight.clone?.remove();
    const clone = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    clone.setAttribute('class', 'd-fly');
    clone.setAttribute('aria-hidden', 'true');
    clone.setAttribute('viewBox', `${PETAL_BOX.x} ${PETAL_BOX.y} ${PETAL_BOX.width} ${PETAL_BOX.height}`);
    clone.setAttribute('width', String(PETAL_BOX.width * unit));
    clone.setAttribute('height', String(PETAL_BOX.height * unit));
    const shape = document.getElementById(`d-pc-${key}`);
    if (shape) clone.append(shapeCopy(shape));
    document.body.append(clone);
    flight.clone = clone;
    return clone;
  }

  // A transform that puts the clone's petal base at (x, y), turned by `angle`, scaled by `k`.
  const placeAt = (x, y, angle, k, unit) => `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${angle.toFixed(2)}deg) scale(${k.toFixed(3)}) translate(${(-PETAL_BOX.baseX * unit).toFixed(1)}px, ${(-PETAL_BOX.baseY * unit).toFixed(1)}px)`;

  // The wheel's box once its own transition ends (layout offsets ignore the running transform).
  function restingWheelRect() {
    const stageRect = stage.getBoundingClientRect();
    const size = wheelElement.offsetWidth;
    return { left: stageRect.left + wrap.offsetLeft + wheelElement.offsetLeft, top: stageRect.top + wrap.offsetTop + wheelElement.offsetTop, width: size, height: size };
  }

  // Where the big petal lies: its base point and the clone's unit there (px per viewBox unit).
  function bigPetalTarget() {
    const rect = art.querySelector('.d-big-petal')?.getBoundingClientRect();
    if (!rect?.width) return null;
    const unit = rect.width / PETAL_BOX.width;
    return { x: rect.left + PETAL_BOX.baseX * unit, y: rect.top + rect.height / 2, unit };
  }

  function openDetached(index = wheel.selected) {
    if (!wheel.model) return;
    if (index !== wheel.selected) wheel.select(index);
    // The app follows after the flight, so opening never waits for a full render.
    if (pendingKey) {
      clearTimeout(commitTimer);
      commitTimer = setTimeout(commit, 320);
    }
    const day = wheel.model.days[wheel.selected];
    if (open) {
      $('.d-detached-title')?.focus({ preventScroll: true });
      return;
    }
    const generation = ++flight.generation;
    const from = stopFlight();
    const origin = wheel.petalOnScreen(wheel.selected, { rect: wheelElement.getBoundingClientRect(), rotation: wheel.restingRotation(wheel.selected) });
    open = true;
    renderDetached(day);
    wheel.setDetached(wheel.selected);
    stage.classList.add('is-detached');
    detached.classList.add('is-open');
    $('.d-detached-title')?.focus({ preventScroll: true });
    if (reduced() || typeof detached.animate !== 'function') return;
    const target = bigPetalTarget();
    if (!target) return;
    // FLIP: the clone is drawn at the big petal's size and starts scaled down onto the wheel.
    const clone = from && flight.clone?.isConnected ? flight.clone : makeClone(day.key, target.unit);
    art.classList.add('is-landing');
    const k = origin.unit / target.unit;
    const start = placeAt(origin.x, origin.y, origin.angle, k, target.unit);
    const lifted = placeAt(origin.x + 6 * origin.unit, origin.y, origin.angle, k * 1.04, target.unit);
    const end = placeAt(target.x, target.y, 0, 1, target.unit);
    const fly = clone.animate(from ? [{ transform: from }, { transform: end }] : [{ transform: start }, { transform: lifted, offset: 0.27 }, { transform: end }],
      { duration: from ? 220 : 300, easing: EASE_OUT, fill: 'forwards' });
    const body = detachedSlot.animate([{ opacity: 0, transform: 'translateX(-24px)' }, { opacity: 1, transform: 'none' }],
      { duration: 160, delay: from ? 0 : 180, easing: EASE_OUT, fill: 'backwards' });
    flight.animations = [fly, body];
    fly.finished.then(() => {
      if (generation !== flight.generation) return;
      art.classList.remove('is-landing');
      clone.remove();
      if (flight.clone === clone) flight.clone = null;
      flight.animations = [];
    }).catch(() => {});
  }

  /** Closes the detached petal; true when it was open. Focus returns to the wheel. */
  function closeDetached({ instant = false } = {}) {
    if (!open) return false;
    const generation = ++flight.generation;
    const from = stopFlight();
    const animate = !instant && !reduced() && typeof detached.animate === 'function';
    const target = animate ? bigPetalTarget() : null;
    open = false;
    const index = wheel.selected;
    const key = wheel.model.days[index].key;
    const focusInside = stage.contains(document.activeElement) && !wheelElement.contains(document.activeElement);
    stage.classList.remove('is-detached');
    detached.classList.remove('is-open');
    detachedKey = '';
    if (focusInside || document.activeElement === document.body) wheelElement.focus({ preventScroll: true });
    const finish = () => {
      if (generation !== flight.generation) return;
      flight.clone?.remove();
      flight.clone = null;
      flight.animations.forEach(animation => animation.cancel());
      flight.animations = [];
      art.classList.remove('is-landing');
      wheel.setDetached(-1);
    };
    const clone = from && flight.clone?.isConnected ? flight.clone : null;
    if (!animate || (!clone && !target)) { finish(); return true; }
    const unit = clone ? Number(clone.getAttribute('width')) / PETAL_BOX.width : target.unit;
    const resting = restingWheelRect();
    const origin = wheel.petalOnScreen(index, { rect: resting, rotation: wheel.restingRotation(index) });
    const flying = clone ?? makeClone(key, unit);
    const start = from ?? placeAt(target.x, target.y, 0, 1, unit);
    const fly = flying.animate([{ transform: start }, { transform: placeAt(origin.x, origin.y, origin.angle, origin.unit / unit, unit) }],
      { duration: 160, easing: EASE_OUT, fill: 'forwards' });
    flight.animations = [fly];
    fly.finished.then(finish).catch(() => {});
    return true;
  }

  function editDay() {
    commit();
    getHost()?.editDay();
  }

  stage.addEventListener('click', event => {
    const control = event.target.closest?.('button');
    if (!control || !stage.contains(control)) return;
    if (control.dataset.month) changeMonth(Number(control.dataset.month));
    else if (control.dataset.step) wheel.select(wheel.selected + Number(control.dataset.step));
    else if (control.dataset.action === 'open') openDetached();
    else if (control.dataset.action === 'close') closeDetached();
    else if (control.dataset.action === 'edit') editDay();
  });
  media?.addEventListener?.('change', () => { if (open) art.classList.remove('is-landing'); });

  return {
    update,
    /** Keyboard actions from the shell's keymap (flower scope). */
    handle(action) {
      if (action.action === 'day') step(action);
      else if (action.action === 'month') changeMonth(action.delta);
      else if (action.action === 'open') openDetached();
      else if (action.action === 'edit') editDay();
    },
    closeDetached,
    get isOpen() { return open; },
    wheel,
  };
}
