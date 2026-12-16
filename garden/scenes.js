// garden/scenes.js — the Variant D stage: one element that shows one scene at a time.
// ─────────────────────────────────────────────
// Scenes come from the URL (shell/scene-route.js): the garden of months, one month's flower,
// one day's detached petal and the classic chart (the stage steps aside for it). The stage
// only reads the route the shell passes in and navigates through the host, so browser Back
// walks the scenes. Opening a day flies its petal from the day button to the big petal (WAAPI
// FLIP, no inline styles); returning flies it back at 70 % of the time.

import { store } from '../store.js';
import { t } from '../i18n.js';
import { formatDateKey } from '../date-utils.js';
import { escapeHtml } from '../views/view-utils.js';
import { sceneRoute, sceneUp, neighbourMonth, neighbourDay } from '../shell/scene-route.js';
import { routeHref } from '../shell/switcher.js';
import { monthFlower } from './month-flower-model.js';
import { moveIndex } from './petal-geometry.js';
import { PETAL_DEFS, PETAL_BOX, bigPetalMarkup, dayAnnouncement } from './petal-art.js';
import { slipHeader, detachedMarkup } from './petal-slip.js';
import { createDayEditor } from './day-editor.js';
import { gardenMonths, gardenSceneMarkup, flowerSceneMarkup } from './scene-views.js';

const FLY_MS = 300;
const RETURN_MS = Math.round(FLY_MS * 0.7);
const STEP_INTERVAL = 83; // a held key steps at most 12 times a second
const EASE_OUT = 'cubic-bezier(0.2, 0.9, 0.25, 1)';

const STAGE = `${PETAL_DEFS}
  <div class="d-scene d-scene-garden"></div>
  <div class="d-scene d-scene-flower"></div>
  <div class="d-scene d-scene-day">
    <div class="d-detached-art" aria-hidden="true"></div>
    <button type="button" class="d-leaf-step is-prev" data-step="-1"></button>
    <button type="button" class="d-leaf-step is-next" data-step="1"></button>
    <div class="d-detached-slot"></div>
  </div>`;

/**
 * How Esc climbs one scene: 'back' through history when the parent scene is the entry just
 * before this one, 'navigate' to the parent otherwise (a deep link), null at the garden.
 */
export function upNavigation({ parentHash, previousHash, depth }) {
  if (!parentHash) return null;
  return depth > 0 && previousHash === parentHash ? 'back' : 'navigate';
}

/** Mounts the stage into the active map screen. `getHost()` gives navigate, back and editDay. */
export function createSceneStage({
  document = globalThis.document,
  getHost = () => null,
  historyDepth = () => globalThis.history?.state?.cycleNavigation?.depth ?? 0,
} = {}) {
  const screen = document.getElementById('activeMapScreen');
  const stage = document.createElement('div');
  stage.className = 'd-stage';
  stage.dataset.scene = 'garden';
  stage.innerHTML = STAGE;
  screen?.prepend(stage);
  const $ = selector => stage.querySelector(selector);
  const art = $('.d-detached-art');
  const slot = $('.d-detached-slot');
  const panes = { garden: $('.d-scene-garden'), flower: $('.d-scene-flower'), day: slot };
  const media = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const reduced = () => Boolean(media?.matches);
  // Phase D: the day's rows are edited in place; a save redraws the app like the classic editor.
  const editor = createDayEditor({ root: slot, onSaved: () => getHost()?.render?.() });

  let current = null;
  let mapId = null;
  // The scene URL at each history depth of this session, so Esc knows the entry before.
  const hashAtDepth = [];
  let html = { garden: '', flower: '', day: '' };
  let pendingFly = null;
  let flight = null;
  let lastStep = 0;

  const todayKey = () => formatDateKey(new Date());
  const go = (state, options) => getHost()?.navigate(sceneRoute(mapId, state), options);
  const focusIfStage = element => {
    const active = document.activeElement;
    if (element && (!active || active === document.body || stage.contains(active))) element.focus({ preventScroll: true });
  };

  function modelFor(month, selectedKey) {
    const [year, index] = month.split('-').map(Number);
    return monthFlower({ entries: store.entries, fertileRange: store.fertileRange, year, month: index - 1, todayKey: todayKey(), selectedKey });
  }

  function paint(name, markup) {
    if (html[name] === markup) return false;
    html[name] = markup;
    panes[name].innerHTML = markup;
    return true;
  }

  function showGarden() {
    const months = gardenMonths({ entries: store.entries, fertileRange: store.fertileRange, todayKey: todayKey() });
    const focused = document.activeElement?.dataset?.month;
    if (paint('garden', gardenSceneMarkup({ months, todayKey: todayKey() })) && focused) {
      stage.querySelector(`[data-month="${focused}"]`)?.focus({ preventScroll: true });
    }
  }

  function showFlower(state) {
    const [year, month] = state.month.split('-').map(Number);
    store.year = year;
    store.month = month - 1;
    const selectedKey = store.selectedKey?.startsWith(state.month) ? store.selectedKey : null;
    const focused = document.activeElement?.dataset?.day;
    if (paint('flower', flowerSceneMarkup(modelFor(state.month, selectedKey))) && focused) {
      stage.querySelector(`.d-day-button[data-day="${focused}"]`)?.focus({ preventScroll: true });
    }
  }

  function showDay(state) {
    const [year, month] = state.month.split('-').map(Number);
    store.year = year;
    store.month = month - 1;
    store.selectedKey = state.day;
    const day = modelFor(state.month, state.day).days[Number(state.day.slice(8)) - 1];
    const context = {
      usualMeasurementTime: store.getActiveMapProfile?.()?.usualMeasurementTime ?? null,
      isFuture: day.isFuture,
      userMark: day.userMark,
    };
    const refocus = slot.contains(document.activeElement) && document.activeElement.classList.contains('d-detached-title');
    const markup = detachedMarkup({ header: slipHeader(day), editorSlot: true, actionLabel: day.hasRecord ? 'Edit day' : 'Write day' });
    const painted = paint('day', markup);
    if (painted) editor.mount(slot.querySelector('.d-day-editor-slot'), { key: day.key, context });
    else editor.update({ key: day.key, context });
    if (!painted) return;
    art.innerHTML = bigPetalMarkup(day);
    for (const button of stage.querySelectorAll('.d-leaf-step')) {
      const direction = Number(button.dataset.step);
      const target = neighbourDay(state.day, direction);
      const words = `${Number(target.slice(8))}.`;
      button.innerHTML = direction < 0 ? `<span aria-hidden="true">‹</span> ${escapeHtml(words)}` : `${escapeHtml(words)} <span aria-hidden="true">›</span>`;
      const neighbour = modelFor(target.slice(0, 7), target).days[Number(target.slice(8)) - 1];
      button.setAttribute('aria-label', `${t(direction < 0 ? 'Previous day' : 'Next day')}, ${dayAnnouncement(neighbour)}`);
    }
    if (refocus) $('.d-detached-title')?.focus({ preventScroll: true });
  }

  // ─── the petal flight ───
  function stopFlight() {
    flight?.animation.cancel();
    flight?.clone.remove();
    art.classList.remove('is-landing');
    flight = null;
  }

  function fly(from, to, { duration, landing }) {
    stopFlight();
    if (reduced() || !from?.width || !to?.width || typeof art.animate !== 'function') return;
    const shape = art.querySelector('.d-pc');
    if (!shape) return;
    const clone = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    clone.setAttribute('class', 'd-fly');
    clone.setAttribute('aria-hidden', 'true');
    clone.setAttribute('viewBox', `${PETAL_BOX.x} ${PETAL_BOX.y} ${PETAL_BOX.width} ${PETAL_BOX.height}`);
    const big = landing ? to : from;
    clone.setAttribute('width', String(big.width));
    clone.setAttribute('height', String(big.height));
    const copy = shape.cloneNode(true);
    copy.removeAttribute('id');
    clone.append(copy);
    document.body.append(clone);
    const place = rect => `translate(${rect.left.toFixed(1)}px, ${rect.top.toFixed(1)}px) scale(${(rect.width / big.width).toFixed(4)})`;
    if (landing) art.classList.add('is-landing');
    const animation = clone.animate([{ transform: place(from) }, { transform: place(to) }], { duration, easing: EASE_OUT, fill: 'forwards' });
    flight = { animation, clone };
    animation.finished.then(() => { if (flight?.animation === animation) stopFlight(); }).catch(() => {});
  }

  const smallPetal = key => stage.querySelector(`.d-day-button[data-day="${key}"] .d-small-petal`);
  const bigPetal = () => art.querySelector('.d-big-petal');

  /** Shows the scene of the shown route. `route` is the router's current route. */
  function update(state, { route, mapId: id }) {
    mapId = id;
    if (route && !route.params.has('page')) hashAtDepth[historyDepth()] = routeHref(route);
    const previous = current;
    current = state;
    const changed = previous?.scene !== state.scene || previous?.day !== state.day || previous?.month !== state.month;
    const returning = previous?.scene === 'day' && state.scene === 'flower' ? { key: previous.day, rect: bigPetal()?.getBoundingClientRect() } : null;
    if (state.scene === 'garden') showGarden();
    if (state.scene === 'flower') showFlower(state);
    if (state.scene === 'day') showDay(state);
    stage.dataset.scene = state.scene;
    if (!changed) return;
    if (state.scene !== 'day') stopFlight();
    if (state.scene === 'day') {
      const from = pendingFly?.key === state.day ? pendingFly.rect : null;
      pendingFly = null;
      if (previous?.scene !== 'day') fly(from, bigPetal()?.getBoundingClientRect(), { duration: FLY_MS, landing: true });
      focusIfStage($('.d-detached-title'));
    } else if (state.scene === 'flower') {
      const target = returning?.key?.startsWith(state.month) ? returning.key : null;
      if (target) fly(returning.rect, smallPetal(target)?.getBoundingClientRect(), { duration: RETURN_MS, landing: false });
      focusIfStage(stage.querySelector(target ? `.d-day-button[data-day="${target}"]` : '.d-day-button[tabindex="0"]'));
    } else if (state.scene === 'garden') {
      const month = previous?.month ?? todayKey().slice(0, 7);
      focusIfStage(stage.querySelector(`[data-month="${month}"]`) ?? stage.querySelector('[data-month]'));
    }
  }

  function openDay(button) {
    pendingFly = { key: button.dataset.day, rect: button.querySelector('.d-small-petal')?.getBoundingClientRect() ?? null };
    go({ scene: 'day', day: button.dataset.day, month: button.dataset.day.slice(0, 7) });
  }

  /** One scene up (Esc, the Back links). True when there was a scene above. */
  function up() {
    if (!current || !mapId) return false;
    if (current.scene === 'day' && editor.closeRow()) return true;
    const parent = sceneUp(current);
    const depth = historyDepth();
    const how = upNavigation({ parentHash: parent && routeHref(sceneRoute(mapId, parent)), previousHash: hashAtDepth[depth - 1], depth });
    if (how === 'back') getHost()?.back();
    else if (how === 'navigate') go(parent);
    return Boolean(how);
  }

  function stepDayButton(move) {
    const buttons = [...stage.querySelectorAll('.d-day-button')];
    if (!buttons.length) return;
    const from = Math.max(0, buttons.findIndex(button => button.tabIndex === 0));
    const index = moveIndex(from, buttons.length, move);
    buttons[from].tabIndex = -1;
    buttons[index].tabIndex = 0;
    buttons[index].focus({ preventScroll: true });
    store.selectedKey = buttons[index].dataset.day;
  }

  /** Keyboard actions of the flower and day scopes (shell/keymap.js). */
  function handle(action) {
    if (!current) return;
    if (action.repeat) {
      const time = performance.now();
      if (time - lastStep < STEP_INTERVAL) return;
      lastStep = time;
    }
    if (action.action === 'edit') {
      // Variant D edits the day in place: in the flower E opens the day, in the day its first row.
      if (current.scene === 'day') editor.edit();
      else {
        const button = stage.querySelector('.d-day-button[tabindex="0"]');
        if (button) openDay(button);
      }
      return;
    }
    if (current.scene === 'flower') {
      if (action.action === 'day') stepDayButton(action);
      else if (action.action === 'month') go({ scene: 'flower', month: neighbourMonth(current.month, action.delta) }, { replace: true });
      else if (action.action === 'open') {
        const button = stage.querySelector('.d-day-button[tabindex="0"]');
        if (button) openDay(button);
      }
    } else if (current.scene === 'day' && action.action === 'day') {
      if (!editor.commit()) return;
      const [year, month] = current.month.split('-').map(Number);
      const last = new Date(year, month, 0).getDate();
      const day = action.edge === 'first' ? `${current.month}-01` : action.edge === 'last' ? `${current.month}-${last}`
        : neighbourDay(current.day, action.delta);
      go({ scene: 'day', day, month: day.slice(0, 7) }, { replace: true });
    }
  }

  stage.addEventListener('click', event => {
    const control = event.target.closest?.('button');
    if (!control || !stage.contains(control) || !current) return;
    if (control.classList.contains('d-day-button')) openDay(control);
    else if (control.dataset.month) go({ scene: 'flower', month: control.dataset.month });
    else if (control.dataset.monthStep) go({ scene: 'flower', month: neighbourMonth(current.month, Number(control.dataset.monthStep)) }, { replace: true });
    else if (control.dataset.action === 'today') go({ scene: 'day', day: control.dataset.day, month: control.dataset.day.slice(0, 7) });
    else if (control.dataset.step && current.scene === 'day') {
      if (!editor.commit()) return;
      const day = neighbourDay(current.day, Number(control.dataset.step));
      go({ scene: 'day', day, month: day.slice(0, 7) }, { replace: true });
    } else if (control.dataset.action === 'close') up();
    else if (control.dataset.action === 'edit') editor.edit();
  });
  // A click moves the roving tab stop, so Tab returns to the day last used.
  stage.addEventListener('focusin', event => {
    const button = event.target.closest?.('.d-day-button');
    if (!button) return;
    stage.querySelectorAll('.d-day-button[tabindex="0"]').forEach(other => { if (other !== button) other.tabIndex = -1; });
    button.tabIndex = 0;
  });

  return {
    update,
    up,
    handle,
    get scene() { return current?.scene ?? null; },
  };
}
