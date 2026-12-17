// shell/d-shell.js — the Variant D desktop frame around the scenes and the existing screens.
// ─────────────────────────────────────────────
// A title band with a ghost word, the map name top left, `Zahrada · Graf` and the account
// menu top right (shell/switcher.js), and the status chip. The scenes themselves live on one
// stage (garden/scenes.js, passed in as `stage`); the chart scene shows the classic chart.
// Without any map, My Maps becomes the first-run state: one bud and the create-map flow.
// Built once and updated in place, so a focused control keeps its focus across renders.

import { setUiVariant } from '../ui-variant.js';
import { store } from '../store.js';
import { t, getLocale, onLanguageChange } from '../i18n.js';
import { formatDateKey } from '../date-utils.js';
import { installKeymap } from './keymap.js';
import { cycleStatus, statusChipMarkup } from './status.js';
import { resolveScene, sceneRoute } from './scene-route.js';
import { switcherMarkup, accountMenuMarkup, mapMenuMarkup, accountAction } from './switcher.js';
import { openExportMenu } from '../ui/export-menu.js';
import { firstRunMarkup } from './first-run.js';

export { cycleStatus, paddedNumeral, statusChipMarkup } from './status.js';

const SCREEN_WORDS = { 'my-maps': 'Maps', 'my-profile': 'Profile', 'create-map': 'Maps' };
const SCENE_WORDS = { garden: 'Garden', chart: 'Graph' };

/** The decorative word in the title band (English key, or the month already in words). */
export function ghostWord({ screen, scene, month = '' } = {}) {
  if (screen === 'active-map') return SCENE_WORDS[scene] ?? month;
  return SCREEN_WORDS[screen] ?? 'Home';
}

const EMBLEM = `<svg class="d-emblem-mark" viewBox="-18 -18 36 36" aria-hidden="true" focusable="false">${
  Array.from({ length: 12 }, (_, index) => `<path class="${index % 2 ? 'd-emblem-teal' : 'd-emblem-rose'}" transform="rotate(${index * 30})" d="M0 -5 C 4 -9 4 -14 0 -17 C -4 -14 -4 -9 0 -5Z"/>`).join('')
}<circle class="d-emblem-heart" r="5"/></svg>`;

const SHELL_TOP = `
  <div class="d-band" aria-hidden="true"><span class="d-ghost"></span></div>
  <div class="d-context">
    <p class="d-emblem">
      ${EMBLEM}
      <span class="d-emblem-text"><span class="d-cap">Cycle Tracker</span><span class="d-emblem-sub"></span></span>
    </p>
    <div class="d-switch-slot"></div>
  </div>`;

const monthWords = (options, year, month) => new Intl.DateTimeFormat(getLocale(), options).format(new Date(year, month, 1));
const hasMaps = () => store.listMaps().length > 0;

function viewState(host) {
  const route = host?.currentRoute() ?? null;
  const map = store.getActiveMap();
  const today = formatDateKey(new Date());
  const scene = route?.screen === 'active-map' ? resolveScene(route.params, { todayKey: today }) : null;
  const statusKey = scene?.day ?? (store.selectedKey || today);
  return {
    route,
    screen: route?.screen ?? null,
    scene,
    mapId: map ? store.getActiveMapId() : null,
    mapName: map ? (map.name || t('Untitled map')) : '',
    month: monthWords({ month: 'long', year: 'numeric' }, store.year, store.month),
    sceneMonth: scene?.month ? monthWords({ month: 'long' }, Number(scene.month.slice(0, 4)), Number(scene.month.slice(5)) - 1) : '',
    firstRun: ['my-maps', 'create-map'].includes(route?.screen) && !hasMaps(),
    status: map ? cycleStatus({ entries: store.entries, fertileRange: store.fertileRange, key: statusKey }) : null,
  };
}

/** Mounts the shell into the tracker app. Returns the bridge object for ui/variant-bridge.js. */
export function mountDShell({ document = globalThis.document, stage = null } = {}) {
  const app = document.getElementById('trackerApp');
  const top = document.createElement('div');
  top.className = 'd-shell-top';
  top.innerHTML = SHELL_TOP;
  const firstRun = document.createElement('div');
  firstRun.className = 'd-first-run';
  const status = document.createElement('p');
  status.className = 'd-status d-shell-status';
  const account = document.createElement('div');
  account.className = 'd-account-host';
  app.prepend(top);
  top.after(firstRun);
  app.append(status);
  document.body.append(account);
  const ghost = top.querySelector('.d-ghost');
  const emblemSub = top.querySelector('.d-emblem-sub');
  const switchSlot = top.querySelector('.d-switch-slot');
  let host = null;
  let switchKey = '';
  let firstRunKey = '';

  const signOutButton = () => document.getElementById('signOutBtn');

  function update() {
    const state = viewState(host);
    const scene = state.scene?.scene ?? null;
    const word = ghostWord({ screen: state.screen, scene, month: state.sceneMonth });
    ghost.textContent = (SCENE_WORDS[scene] || state.screen !== 'active-map') ? t(word) : word;
    emblemSub.textContent = state.mapName;
    // Rebuild the switcher only when it changes, so a focused link keeps focus.
    const maps = store.listMaps().map(map => ({ id: map.id, name: map.name || t('Untitled map') }));
    const nextKey = `${scene}|${state.scene?.month}|${state.mapId}|${state.mapName}|${maps.map(map => `${map.id}:${map.name}`).join(',')}|${document.documentElement.lang}`;
    if (nextKey !== switchKey) {
      switchKey = nextKey;
      switchSlot.innerHTML = switcherMarkup({ scene, mapId: state.mapId, month: state.scene?.month ?? null, mapName: state.mapName });
      account.innerHTML = accountMenuMarkup({ hasMap: Boolean(state.mapId), canSignOut: Boolean(signOutButton()) })
        + (state.mapId ? mapMenuMarkup({ maps, mapId: state.mapId }) : '');
    }
    const runKey = state.firstRun ? document.documentElement.lang : '';
    if (runKey !== firstRunKey) {
      firstRunKey = runKey;
      firstRun.innerHTML = state.firstRun ? firstRunMarkup() : '';
    }
    status.innerHTML = statusChipMarkup(scene === 'garden' || state.screen !== 'active-map' ? null : state.status);
    for (const name of ['garden', 'flower', 'day', 'chart']) app.classList.toggle(`d-scene-${name}`, scene === name);
    app.classList.toggle('d-on-map', state.screen === 'active-map');
    app.classList.toggle('d-first-run-on', state.firstRun);
    top.dataset.band = scene ?? 'screen';
    if (state.scene) stage?.update(state.scene, { route: state.route, mapId: state.mapId });
  }

  const go = state => host?.navigate(sceneRoute(viewState(host).mapId, state));

  top.addEventListener('click', event => {
    const link = event.target.closest?.('.d-switch-link');
    if (!link || !host) return;
    event.preventDefault();
    if (link.getAttribute('aria-current') === 'page' && viewState(host).scene?.scene === link.dataset.scene) return;
    go({ scene: link.dataset.scene, month: link.dataset.month ?? null });
  });

  account.addEventListener('click', event => {
    if (event.target.closest?.('[data-map-new]') && host) {
      account.querySelector('.d-map-menu')?.hidePopover?.();
      host.navigate('create-map');
      return;
    }
    if (event.target.closest?.('.d-map-menu a')) account.querySelector('.d-map-menu')?.hidePopover?.();
    const item = event.target.closest?.('[data-account]');
    if (!item || item.disabled || !host) return;
    const action = accountAction(item.dataset.account);
    const menu = account.querySelector('.d-account-menu');
    menu?.hidePopover?.();
    if (action?.type === 'route') host.navigate(action.route);
    else if (action?.type === 'variant') setUiVariant(action.variant);
    else if (action?.type === 'export') {
      const trigger = top.querySelector('.d-account');
      if (trigger) openExportMenu(trigger, format => host.exportActiveMap(format));
    } else if (action?.type === 'sign-out') signOutButton()?.click();
  });

  firstRun.addEventListener('click', event => {
    const control = event.target.closest?.('[data-action]');
    if (!control || !host) return;
    if (control.dataset.action === 'create-map') host.navigate('create-map');
    // The import input and its parsing stay on My Maps, under the first-run state.
    if (control.dataset.action === 'import-map') document.getElementById('myMapsImportBtn')?.click();
  });

  installKeymap({
    document,
    isActive: () => document.documentElement.classList.contains('d-desktop'),
    // Read only the scene here: viewState() also counts the cycle status, too slow per key.
    scope: () => {
      const route = host?.currentRoute();
      const scene = route?.screen === 'active-map' ? resolveScene(route.params, { todayKey: formatDateKey(new Date()) }).scene : null;
      return scene === 'flower' || scene === 'day' ? scene : null;
    },
    onAction: action => {
      if (['day', 'month', 'open', 'edit'].includes(action.action)) { stage?.handle(action); return; }
      const state = viewState(host);
      if (action.action === 'up') { if (state.scene) stage?.up(); return; }
      if (action.action !== 'view' || !host || !state.mapId || state.scene?.scene === action.view) return;
      // The chart belongs to an open month: 2 works from a flower or a day, not from the garden.
      if (action.view === 'chart') { if (state.scene?.month) go({ scene: 'chart', month: state.scene.month }); return; }
      go({ scene: action.view });
    },
  });
  onLanguageChange(() => { switchKey = ''; firstRunKey = ''; update(); });

  return {
    connect(value) { host = value; update(); },
    update,
  };
}
