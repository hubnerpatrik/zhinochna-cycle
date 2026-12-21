// garden/spring/stage.js — the one continuous canvas (port of the prototype's pages/home.tsx).
// ─────────────────────────────────────────────
// Owns scene order, keyboard, wheel, focus-follow, the petal flight and the scene wipes;
// scenes only draw themselves and report intent. Layers (z): 0 backdrop, 10 garden,
// 15 pluck splash, 20 title / bloom, 25 tear splash, 30 day page, 35 chart, 40 flight, 45 sweep, 50 HUD.
// A scene is created when the prototype would mount it and leaves (its exit motion) when
// it would unmount, like AnimatePresence.

import { addDays, daysInMonth, gardenMonthKeys, monthKeyOf, todayKey } from './dates.js';
import { monthInfo } from './garden-model.js';
import { bloomLayout, bloomPoint, petalAngle } from './geometry.js';
import { MENU_ACCENTS, TONE_COLORS } from './palette.js';
import { prefersReducedMotion } from './motion.js';
import { readViewport } from './viewport.js';
import { createNavStore } from './nav-store.js';
import { createSharedLayout } from './shared-layout.js';
import { createGardenDefs } from './atl.js';
import { createSpringBackdrop } from './spring-backdrop.js';
import { createGardenScene } from './garden-scene.js';
import { createTitleScreen } from './title-screen.js';
import { createMonthBloom } from './month-bloom.js';
import { createDayParchment } from './day-parchment.js';
import { createChartPage } from './chart-page.js';
import { createFlyingPetal } from './flying-petal.js';
import { createSceneWipe } from './scene-wipe.js';
import { createHud } from './hud.js';
import { createProfileDialog } from './profile-dialog.js';
import { RECORDS_CHANGED } from './records.js';
import { installSelectMenus } from './select-menu.js';

const WHEEL_STEP = 100;
/** The month chart is live again (Patrik, 2026-12-21); it is reached only through "Graph ›" in a month. */
const CHART_READY = true;

function rectOf(root, selector, rotate) {
  const el = root.querySelector(selector);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return null;
  return { x: r.x, y: r.y, width: r.width, height: r.height, rotate };
}

function layer(z, { passThrough = false } = {}) {
  const el = document.createElement('div');
  el.className = `gs-layer gs-z-${z}${passThrough ? ' gs-pass' : ''}`;
  return el;
}

/** A mounted-or-not scene slot: mount(create) once, update(props), unmount() plays its exit. */
function slot(parent) {
  let current = null;
  return {
    get scene() { return current; },
    sync(shouldMount, create, props) {
      if (shouldMount) {
        if (!current) {
          current = create(props);
          parent.append(current.el);
        } else current.update(props);
        return;
      }
      if (!current) return;
      const leaving = current;
      current = null;
      Promise.resolve(leaving.leave?.()).finally(() => leaving.el.remove());
    },
  };
}

/** Mounts the garden stage into `root`. Returns { el, refresh(), destroy() }. */
export function createSpringStage({ root = document.body, readEntries, onClassic, onLanguage, mapId = null, initialNav = null } = {}) {
  const nav = createNavStore({ initial: initialNav });
  const layout = createSharedLayout();
  // A language change may leave the day page: it asks the page's guard (unsaved edits) first.
  const changeLanguage = async code => {
    const { scene, dayGuard } = nav.get();
    if (scene === 'day' && dayGuard && !(await dayGuard())) return;
    onLanguage?.(code);
  };
  const ctx = { nav, layout, onClassic, onLanguage: changeLanguage };

  const stage = document.createElement('main');
  stage.id = 'garden-stage';
  stage.className = 'gs-stage';
  stage.tabIndex = -1;
  stage.dataset.gardenStage = '';
  stage.dataset.ambient = 'running';

  const backdropLayer = layer(0, { passThrough: true });
  const gardenLayer = layer(10);
  const pluckSplashLayer = layer(15, { passThrough: true });
  const frontLayer = layer(20, { passThrough: true });
  const tearSplashLayer = layer(25, { passThrough: true });
  const dayLayer = layer(30, { passThrough: true });
  const chartLayer = layer(35, { passThrough: true });
  const sweepLayer = layer(45, { passThrough: true });
  stage.append(createGardenDefs().el, backdropLayer, gardenLayer, pluckSplashLayer, frontLayer, tearSplashLayer, dayLayer, chartLayer, sweepLayer);

  let viewport = readViewport();
  let entries = readEntries();
  const backdrop = createSpringBackdrop({ scene: nav.get().scene, viewport });
  backdropLayer.append(backdrop.el);
  const hud = createHud(ctx, nav.get());
  stage.append(hud.el);
  const profile = createProfileDialog(stage);
  // Every <select> in the garden and its dialogs opens a painted list, not the system drop-down.
  const uninstallSelects = installSelectMenus(document);
  root.append(stage);

  const garden = slot(gardenLayer);
  const title = slot(frontLayer);
  const bloom = slot(frontLayer);
  const day = slot(dayLayer);
  const chart = slot(chartLayer);

  // Flight state (petal → page and back).
  let flight = null;
  let flightEl = null;
  let flightId = 0;
  // A stage rebuilt on the day page (language change) shows the page at once, with no flight.
  let petalArrived = nav.get().scene === 'day';
  let returningDay = null;
  let lastTarget = null;
  let lastOpenDay = nav.get().openDay;
  let wheelAcc = 0;
  let focusTimer = 0;

  const angleOf = dateKey => {
    const index = Number(dateKey.slice(8, 10)) - 1;
    return petalAngle(index, daysInMonth(monthKeyOf(dateKey)), 'half') + (viewport.compact ? 90 : 0);
  };
  const accentOf = month => TONE_COLORS[monthInfo(month, entries).tone].accent;

  function startFlight(next) {
    flightEl?.remove();
    flight = next;
    if (!next) { flightEl = null; return; }
    const id = next.id;
    const petal = createFlyingPetal({
      flight: next,
      color: accentOf(monthKeyOf(next.dateKey)),
      onDone: () => {
        if (flight?.id !== id) return;
        if (next.direction === 1) petalArrived = true;
        else returningDay = null;
        startFlight(null);
        render();
      },
    });
    flightEl = petal.el;
    stage.append(flightEl);
  }

  // ── petal → page ──
  function openDayPage(dateKey, returnTo = null) {
    if (dateKey > todayKey()) return;
    const from = returnTo ? null : rectOf(stage, `[data-petal-anchor="${dateKey}"]`, angleOf(dateKey));
    petalArrived = false;
    returningDay = null;
    startFlight(null);
    nav.openDayPage(dateKey, from, returnTo);
    // Launch once the page has mounted and its slot can be measured.
    let tries = 0;
    const launch = () => {
      const to = rectOf(stage, '[data-petal-target]', -18);
      if (!to && tries++ < 30) { requestAnimationFrame(launch); return; }
      if (nav.get().scene !== 'day') return;
      if (!to || !from || prefersReducedMotion()) { petalArrived = true; render(); return; }
      lastTarget = to;
      startFlight({ id: ++flightId, dateKey, from, to, direction: 1 });
    };
    requestAnimationFrame(() => requestAnimationFrame(launch));
  }

  async function back() {
    if (nav.get().scene === 'day') {
      const guard = nav.get().dayGuard;
      if (guard && !(await guard())) return;
      lastTarget = rectOf(stage, '[data-petal-target]', -18) ?? lastTarget;
      petalArrived = false;
      startFlight(null);
    }
    nav.back();
  }

  // ── scene-change paint ──
  function wipe(before, scene) {
    if (before === scene || prefersReducedMotion()) return;
    const { openMonth, focusMonth } = nav.get();
    const accent = accentOf(openMonth ?? focusMonth);
    let host = null;
    let shot = null;
    if (before === 'title' || scene === 'title') {
      host = sweepLayer;
      shot = { kind: 'sweep', direction: scene === 'title' ? -1 : 1, color: scene === 'title' ? MENU_ACCENTS[3].fill : MENU_ACCENTS[0].fill };
    } else if (before === 'garden' && scene === 'month') {
      const l = bloomLayout(viewport.width, viewport.height, viewport.compact);
      host = pluckSplashLayer;
      shot = { kind: 'splash', direction: 1, color: accent, x: l.hx - l.R * 0.45, y: l.hy };
    } else if (before === 'month' && scene === 'day') {
      host = tearSplashLayer;
      shot = { kind: 'splash', direction: 1, color: accent, x: viewport.width * 0.62, y: viewport.height * 0.45 };
    }
    if (!host) return;
    host.replaceChildren();
    const effect = createSceneWipe({ shot: { id: Date.now(), ...shot }, onDone: () => effect.el.remove() });
    host.append(effect.el);
  }

  // Back from the page: the petal flies home before it re-attaches.
  function returnFlight(before, scene) {
    if (before !== 'day' || scene === 'day') return;
    const dayKey = lastOpenDay;
    if (scene !== 'month' || !dayKey || !lastTarget || prefersReducedMotion()) return;
    returningDay = dayKey;
    // Land where the petal will rest once the flower has come forward again.
    const l = bloomLayout(viewport.width, viewport.height, viewport.compact);
    const angle = angleOf(dayKey);
    const mid = bloomPoint(l, angle, 59);
    const side = 64 * l.k;
    startFlight({ id: ++flightId, dateKey: dayKey, from: lastTarget, to: { x: mid.x - side / 2, y: mid.y - side / 2, width: side, height: side, rotate: angle }, direction: -1 });
  }

  function focusScene(scene) {
    clearTimeout(focusTimer);
    focusTimer = setTimeout(() => {
      const { focusMonth, focusDay } = nav.get();
      const selector = scene === 'title' ? '[data-title-item]'
        : scene === 'garden' ? `[data-month-button="${focusMonth}"]`
          : scene === 'month' ? `[data-day-button="${focusDay}"]`
            : scene === 'chart' ? '.dc-scroll'
              : '[data-parchment-start]';
      stage.querySelector(selector)?.focus({ preventScroll: true });
    }, scene === 'day' ? 560 : 280);
  }

  // ── render: mount, update or unmount each scene ──
  function render() {
    const s = nav.get();
    const common = { viewport, entries };
    const bloomMonth = s.scene === 'month' || s.scene === 'day' ? s.openMonth : null;
    stage.dataset.ambient = s.ambientPaused ? 'paused' : 'running';
    stage.dataset.scene = s.scene;
    backdrop.update({ scene: s.scene === 'chart' ? 'month' : s.scene, viewport });
    hud.update(s);

    garden.sync(s.scene !== 'title', props => createGardenScene(ctx, props), {
      ...common,
      months: gardenMonthKeys(),
      focusMonth: s.focusMonth,
      pluckedMonth: bloomMonth,
      dimmed: s.scene === 'month' || s.scene === 'day' || s.scene === 'chart',
      onFocusMonth: m => nav.setFocusMonth(m),
      onOpenMonth: m => nav.pluckMonth(m),
    });
    title.sync(s.scene === 'title', props => createTitleScreen(ctx, props), {
      ...common,
      onEnter: () => nav.enterGarden(),
      onToday: () => nav.goToToday(),
      onProfile: () => profile.open(),
    });
    bloom.sync(Boolean(bloomMonth), props => createMonthBloom(ctx, props), {
      ...common,
      monthKey: bloomMonth,
      focusDay: s.focusDay,
      detachedDay: s.openDay ?? returningDay,
      dimmed: s.scene === 'day',
      onFocusDay: d => nav.setFocusDay(d),
      onOpenDay: openDayPage,
      onOpenChart: CHART_READY ? () => nav.openChart(bloomMonth) : null,
    });
    day.sync(s.scene === 'day' && Boolean(s.openDay), props => createDayParchment(ctx, props), {
      ...common,
      dateKey: s.openDay,
      petalArrived,
      onClose: () => void back(),
      onShiftDay: d => nav.shiftOpenDay(d),
    });
    chart.sync(s.scene === 'chart' && Boolean(s.openMonth), props => createChartPage(ctx, props), {
      monthKey: s.openMonth,
      focusDay: s.focusDay,
      mapId,
      onOpenDay: dateKey => openDayPage(dateKey, 'chart'),
      onBack: () => void back(),
    });
  }

  nav.subscribe((s, prev) => {
    if (s.scene !== prev.scene) layout.snapshot();
    if (s.scene === 'day' && s.openDay) lastOpenDay = s.openDay;
    if (s.scene !== prev.scene) returnFlight(prev.scene, s.scene);
    render();
    if (s.scene !== prev.scene) {
      wipe(prev.scene, s.scene);
      focusScene(s.scene);
    }
  });

  /** After a keyboard step, focus follows the focused month or day (also when it stayed put at an end). */
  function focusAfterStep() {
    requestAnimationFrame(() => {
      const s = nav.get();
      const sel = s.scene === 'garden' ? `[data-month-button="${s.focusMonth}"]` : s.scene === 'month' ? `[data-day-button="${s.focusDay}"]` : null;
      if (sel) stage.querySelector(sel)?.focus({ preventScroll: true });
    });
  }

  // ── stepping ──
  function stepDay(delta) {
    const { focusDay, openMonth } = nav.get();
    if (!openMonth) return;
    const next = addDays(focusDay ?? `${openMonth}-01`, delta);
    if (monthKeyOf(next) !== openMonth) return;
    nav.setFocusDay(next);
  }

  function step(delta) {
    const scene = nav.get().scene;
    if (scene === 'garden') nav.focusMonthBy(delta);
    else if (scene === 'month') stepDay(delta);
  }

  function moveTitleFocus(delta) {
    const items = [...stage.querySelectorAll('[data-title-item]:not(:disabled)')];
    if (!items.length) return;
    const i = items.indexOf(document.activeElement);
    items[(i + delta + items.length) % items.length].focus();
  }

  function arrow(key) {
    const scene = nav.get().scene;
    if (scene === 'title') return moveTitleFocus(key === 'ArrowUp' || key === 'ArrowLeft' ? -1 : 1);
    focusAfterStep();
    if (scene === 'garden') return step(key === 'ArrowRight' || key === 'ArrowUp' ? 1 : -1);
    if (scene === 'month') {
      // Desktop: days run top → bottom. Phone: the fan opens upwards, days run right → left.
      const forward = viewport.compact ? key === 'ArrowLeft' || key === 'ArrowUp' : key === 'ArrowDown' || key === 'ArrowRight';
      step(forward ? 1 : -1);
    }
  }

  const isFormTag = target => target instanceof Element && Boolean(target.closest('input, textarea, select, [contenteditable="true"]'));

  function onKeyDown(event) {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.target instanceof Element && event.target.closest('dialog')) return;
    // A modal over the garden owns the keys, even when focus fell back to <body>: Esc is its close.
    if (document.querySelector('dialog[open], .modal.show')) return;
    const scene = nav.get().scene;
    const navKeys = scene === 'title' || scene === 'garden' || scene === 'month';
    if (event.key === 'Escape') {
      event.preventDefault();
      if (scene === 'title') return;
      if (scene === 'chart' && chart.scene?.cancelTool()) return;
      void back();
      return;
    }
    if (!navKeys || isFormTag(event.target)) return;
    if (['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
      event.preventDefault();
      arrow(event.key);
    } else if (event.key === 'Home' && !event.repeat) {
      event.preventDefault();
      focusAfterStep();
      const { openMonth } = nav.get();
      if (scene === 'garden') nav.setFocusMonth(gardenMonthKeys()[0]);
      else if (scene === 'month' && openMonth) nav.setFocusDay(`${openMonth}-01`);
    } else if (event.key === 'End' && !event.repeat) {
      event.preventDefault();
      focusAfterStep();
      const { openMonth } = nav.get();
      if (scene === 'garden') nav.setFocusMonth(monthKeyOf(todayKey()));
      else if (scene === 'month' && openMonth) {
        const last = `${openMonth}-${String(daysInMonth(openMonth)).padStart(2, '0')}`;
        nav.setFocusDay(last > todayKey() ? todayKey() : last);
      }
    } else if ((event.key === 't' || event.key === 'T') && !event.repeat) {
      nav.goToToday();
    }
  }

  function onWheel(event) {
    const scene = nav.get().scene;
    if (scene !== 'garden' && scene !== 'month') return;
    const delta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
    if (delta === 0) return;
    // Reversed (Patrik, 2026-12-21): wheel down steps back, wheel up steps forward.
    if (event.deltaMode === 1) { step(-Math.sign(delta)); return; }
    wheelAcc += delta;
    if (Math.abs(wheelAcc) >= WHEEL_STEP) {
      step(-Math.sign(wheelAcc));
      wheelAcc = 0;
    }
  }

  const onBack = () => void back();
  let resizeFrame = 0;
  const onResize = () => {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => { viewport = readViewport(); render(); });
  };

  // Keys are heard on the document: after a save or a closed dialog focus may rest on <body>.
  const onRecords = () => refresh();
  stage.addEventListener('wheel', onWheel, { passive: true });

  // A click on the veil around a classic editor's <dialog> closes it, like the garden's own sheets
  // (which run their own closing motion and are left to it).
  function onBackdropClick(event) {
    const dialog = event.target;
    if (!(dialog instanceof HTMLDialogElement) || !dialog.open || dialog.classList.contains('gs-sheet')) return;
    const r = dialog.getBoundingClientRect();
    const inside = event.clientX >= r.left && event.clientX <= r.right && event.clientY >= r.top && event.clientY <= r.bottom;
    if (!inside) dialog.close();
  }

  function listen(on) {
    const method = on ? 'addEventListener' : 'removeEventListener';
    document[method]('keydown', onKeyDown);
    document[method]('click', onBackdropClick);
    window[method]('garden:back', onBack);
    window[method]('resize', onResize);
    window[method](RECORDS_CHANGED, onRecords);
  }
  listen(true);

  function refresh() {
    entries = readEntries();
    render();
  }

  render();
  focusScene(nav.get().scene);

  return {
    el: stage,
    nav,
    /** Records changed (a save here, another tab, a cloud sync): redraw with fresh entries. */
    refresh,
    /** Hides the stage and stops its keys, keeping where the visitor is (e.g. a narrowed window). */
    suspend() {
      if (stage.hidden) return;
      stage.hidden = true;
      clearTimeout(focusTimer);
      listen(false);
    },
    /** Shows a suspended stage again with fresh records and viewport. */
    resume() {
      if (!stage.hidden) { refresh(); return; }
      stage.hidden = false;
      listen(true);
      viewport = readViewport();
      refresh();
    },
    destroy() {
      clearTimeout(focusTimer);
      listen(false);
      uninstallSelects();
      startFlight(null);
      stage.remove();
    },
  };
}
