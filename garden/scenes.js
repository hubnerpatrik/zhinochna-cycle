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
import { PETAL_DEFS, bigPetalMarkup, petalBodyMarkup, leafMarkup, miniFlowerMarkup, dayAnnouncement } from './petal-art.js';
import { slipHeader, detachedMarkup } from './petal-slip.js';
import { createFlowerScene } from './flower-scene.js';
// Phase C: the garden scene
import { gardenScene } from './garden-model.js';
import { createGardenScene } from './garden-scene.js';
// Phase D: the day is edited in place
import { createDayEditor } from './day-editor.js';
import { EASE_SNAP, playBarWipe, playRings, staggerIn } from './scene-motion.js';

const FLY_MS = 300;
const RETURN_MS = Math.round(FLY_MS * 0.7);
const PEEL_MS = 380;
const TUG_MS = 170;
const ZOOM_MS = 380;
const STEP_INTERVAL = 83; // a held key steps at most 12 times a second
const EASE_OUT = 'cubic-bezier(0.2, 0.9, 0.25, 1)';

const STAGE = `${PETAL_DEFS}
  <div class="d-scene d-scene-garden"></div>
  <div class="d-scene d-scene-flower"></div>
  <div class="d-scene d-scene-day">
    <div class="d-day-stage">
      <div class="d-detached-art" aria-hidden="true"></div>
      <button type="button" class="d-leaf-step is-prev" data-step="-1"></button>
      <button type="button" class="d-leaf-step is-next" data-step="1"></button>
      <div class="d-detached-slot"></div>
    </div>
  </div>`;

/**
 * How Esc climbs one scene: 'back' through history when the parent scene is the entry just
 * before this one, 'navigate' to the parent otherwise (a deep link), null at the garden.
 */
export function upNavigation({ parentHash, previousHash, depth }) {
  if (!parentHash) return null;
  return depth > 0 && previousHash === parentHash ? 'back' : 'navigate';
}

/**
 * The day a flower opens on: today when the month is entered from above (the garden or a
 * fresh load), otherwise the day kept in the store when it lies in this month.
 */
export function flowerEntryDay({ previousScene, month, selectedKey, todayKey }) {
  const fromAbove = previousScene !== 'day' && previousScene !== 'flower';
  if (fromAbove && todayKey.startsWith(month)) return todayKey;
  return selectedKey?.startsWith(month) ? selectedKey : null;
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

  // ── flower scene (garden/flower-scene.js) ──
  const flower = createFlowerScene({
    root: panes.flower,
    document,
    reduced,
    onOpen: (key, rect) => openDayAt(key, rect),
    onMonth: (direction, which) => {
      const month = neighbourMonth(current.month, direction);
      const [year, index] = month.split('-').map(Number);
      const last = new Date(year, index, 0).getDate();
      const day = which === 'first' ? 1 : which === 'last' ? last : Math.min(last, Number(store.selectedKey?.slice(8)) || 1);
      store.selectedKey = `${month}-${String(day).padStart(2, '0')}`;
      go({ scene: 'flower', month }, { replace: true });
    },
    onGarden: () => up(),
    onSelect: key => { store.selectedKey = key; },
  });
  // ── end flower scene ──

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

  // Phase C: the garden scene draws and moves itself (garden/garden-scene.js).
  let garden = null;
  function showGarden() {
    garden ??= createGardenScene({ pane: panes.garden, document, reduced });
    const map = store.getActiveMap?.();
    garden.update(gardenScene({ entries: store.entries, fertileRange: store.fertileRange, todayKey: todayKey(), mapName: map?.name || t('Untitled map') }));
  }

  function showFlower(state, previousScene) {
    const [year, month] = state.month.split('-').map(Number);
    store.year = year;
    store.month = month - 1;
    const selectedKey = flowerEntryDay({ previousScene, month: state.month, selectedKey: store.selectedKey, todayKey: todayKey() });
    if (selectedKey) store.selectedKey = selectedKey;
    const focused = panes.flower.contains(document.activeElement) ? document.activeElement.dataset?.day : null;
    const neighbour = direction => neighbourMonth(state.month, direction);
    const [py, pm] = neighbour(-1).split('-').map(Number);
    flower.show(modelFor(state.month, selectedKey), {
      entries: store.entries,
      previous: { monthKey: neighbour(-1), days: new Date(py, pm, 0).getDate() },
      following: { monthKey: neighbour(1) },
    });
    if (focused) flower.focusTarget(focused)?.focus({ preventScroll: true });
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
    const markup = detachedMarkup({ header: slipHeader(day), mini: miniFlowerMarkup(modelFor(state.month, state.day).days, state.day), editorSlot: true, actionLabel: day.hasRecord ? 'Edit day' : 'Write day' });
    const painted = paint('day', markup);
    if (painted) editor.mount(slot.querySelector('.d-day-editor-slot'), { key: day.key, context });
    else editor.update({ key: day.key, context });
    if (!painted) return;
    art.innerHTML = petalBodyMarkup(day) + bigPetalMarkup(day);
    for (const button of stage.querySelectorAll('.d-leaf-step')) {
      const direction = Number(button.dataset.step);
      const target = neighbourDay(state.day, direction);
      const words = `${Number(target.slice(8))}.`;
      const neighbour = modelFor(target.slice(0, 7), target).days[Number(target.slice(8)) - 1];
      const label = `<span class="d-leaf-label">${direction < 0 ? '<span aria-hidden="true">‹</span> ' : ''}${escapeHtml(words)}${direction > 0 ? ' <span aria-hidden="true">›</span>' : ''}</span>`;
      button.innerHTML = leafMarkup(neighbour) + label;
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

  // The petal peels off its flower and pops onto the day: it grows from the small petal's place,
  // overshoots a little (the "pup") and settles. Going back plays the same move in reverse.
  const PEEL_TURN = -22;
  const centre = rect => [rect.left + rect.width / 2, rect.top + rect.height / 2];

  function fly(from, to, { duration, landing }) {
    stopFlight();
    const body = art.querySelector('.d-petal-body');
    if (reduced() || !from?.width || !to?.width || !body || typeof body.animate !== 'function') return;
    const [fx, fy] = centre(from);
    const [tx, ty] = centre(to);
    const length = Math.max(from.width, from.height);
    const small = Math.max(0.06, Math.min(0.5, length / to.width));
    if (landing) {
      const start = `translate(${(fx - tx).toFixed(1)}px, ${(fy - ty).toFixed(1)}px) rotate(${PEEL_TURN}deg) scale(${small.toFixed(3)})`;
      const animation = body.animate([
        { transform: start, opacity: 0.55, offset: 0 },
        { transform: 'translate(0, 0) rotate(1deg) scale(1.03)', opacity: 1, offset: 0.62 },
        { transform: 'none', opacity: 1, offset: 1 },
      ], { duration: PEEL_MS, easing: EASE_OUT });
      // R10: the wipe opens the panel 120 ms in, the rows arrive staggered, the title last
      playBarWipe({ delay: 120, duration: 160 });
      staggerIn(stage.querySelectorAll('.d-detached-rows .d-erow, .d-detached-rows .d-row'), { delay: 140 });
      staggerIn(stage.querySelectorAll('.d-detached-head'), { delay: 260, distance: 12 });
      flight = { animation, clone: { remove() {} } };
      animation.finished.then(() => { if (flight?.animation === animation) flight = null; }).catch(() => {});
      return;
    }
    const clone = body.cloneNode(true);
    clone.removeAttribute('class');
    clone.setAttribute('class', 'd-fly');
    clone.setAttribute('width', String(from.width));
    clone.setAttribute('height', String(from.height));
    document.body.append(clone);
    const place = (x, y, scale, turn) => `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${turn}deg) scale(${scale.toFixed(3)})`;
    const origin = [from.left, from.top];
    const end = [tx - (from.width * small) / 2, ty - (from.height * small) / 2];
    const animation = clone.animate([
      { transform: place(origin[0], origin[1], 1, 0), opacity: 1, offset: 0 },
      { transform: place(end[0], end[1], small, PEEL_TURN), opacity: 0.4, offset: 1 },
    ], { duration, easing: EASE_OUT, fill: 'forwards' });
    flight = { animation, clone };
    animation.finished.then(() => { if (flight?.animation === animation) stopFlight(); }).catch(() => {});
  }

  // Garden → flower: the stem jerks, then the flower zooms from its head into the flower scene.
  let zoomFrom = null;
  function tugAndGo(control, next) {
    const month = control.dataset.index;
    const group = month == null ? null : panes.garden.querySelector(`.d-gm[data-index="${month}"]`);
    zoomFrom = centre(control.getBoundingClientRect());
    if (reduced() || !group || typeof group.animate !== 'function') { next(); return; }
    group.classList.add('is-tugged');
    // Anticipation: a quick pull down and back (R1 snap), then the yank free with an overshoot.
    const tug = group.animate([
      { transform: 'rotate(0deg) scaleY(1)' },
      { transform: 'rotate(2.2deg) scaleY(0.96)', offset: 0.45 },
      { transform: 'rotate(-4.5deg) scaleY(1.05)', offset: 0.8 },
      { transform: 'rotate(-3deg) scaleY(1.04)' },
    ], { duration: TUG_MS, easing: 'ease-in' });
    const finish = () => { group.classList.remove('is-tugged'); next(); };
    tug.finished.then(finish).catch(finish);
  }

  function zoomIn() {
    const pane = panes.flower;
    if (!zoomFrom || reduced() || typeof pane.animate !== 'function') { zoomFrom = null; return; }
    const rect = pane.getBoundingClientRect();
    const [x, y] = centre(rect);
    const dx = zoomFrom[0] - x;
    const dy = zoomFrom[1] - y;
    zoomFrom = null;
    // The flower comes closer with a slight overshoot; hairline rings announce the arrival (R7),
    // a bar wipe crosses at the same time (R4) and the petals arrive 20 ms apart (R5).
    pane.animate([
      { transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(0.35)`, opacity: 0 },
      { transform: 'scale(1.03)', opacity: 1, offset: 0.7 },
      { transform: 'none', opacity: 1 },
    ], { duration: ZOOM_MS, easing: EASE_SNAP });
    playBarWipe({ delay: 40, duration: 170 });
    playRings(x + dx, y + dy);
    staggerIn(pane.querySelectorAll('.d-fp'), { delay: 140, distance: 10 });
  }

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
    else garden?.hide();
    if (state.scene === 'flower') showFlower(state, previous?.scene ?? null);
    if (state.scene === 'flower' && previous?.scene === 'garden') zoomIn();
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
      if (target) fly(returning.rect, flower.petalRect(target), { duration: RETURN_MS, landing: false });
      focusIfStage(flower.focusTarget(target));
    } else if (state.scene === 'garden') {
      const month = previous?.month ?? todayKey().slice(0, 7);
      focusIfStage(stage.querySelector(`[data-month="${month}"]`) ?? stage.querySelector('[data-month]'));
    }
  }

  function openDayAt(key, rect) {
    pendingFly = { key, rect };
    go({ scene: 'day', day: key, month: key.slice(0, 7) });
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
      else if (current.scene === 'flower') flower.handle({ action: 'open' });
      return;
    }
    if (current.scene === 'flower') flower.handle(action);
    else if (current.scene === 'day' && action.action === 'day') {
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
    if (control.dataset.month) tugAndGo(control, () => go({ scene: 'flower', month: control.dataset.month }));
    else if (control.dataset.monthStep) go({ scene: 'flower', month: neighbourMonth(current.month, Number(control.dataset.monthStep)) }, { replace: true });
    else if (control.dataset.action === 'today') go({ scene: 'day', day: control.dataset.day, month: control.dataset.day.slice(0, 7) });
    else if (control.dataset.step && current.scene === 'day') {
      if (!editor.commit()) return;
      const day = neighbourDay(current.day, Number(control.dataset.step));
      go({ scene: 'day', day, month: day.slice(0, 7) }, { replace: true });
    } else if (control.dataset.action === 'close') up();
    else if (control.dataset.action === 'edit') editor.edit();
  });
  return {
    update,
    up,
    handle,
    get scene() { return current?.scene ?? null; },
  };
}
