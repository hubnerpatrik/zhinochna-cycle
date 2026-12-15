// shell/d-shell.js — the Variant D desktop frame around the existing screens.
// ─────────────────────────────────────────────
// A title band with a ghost word, the emblem with map and month (it opens the hub),
// the view tabs Květ · Graf · Zahrada and the status chip. On Květ the stage shows the month
// wheel (garden/flower-view.js, passed in as `flower`); Graf still hosts the classic chart.
// Built once and updated in place, so a focused tab keeps its focus across renders.

import { store } from '../store.js';
import { t, getLocale, onLanguageChange } from '../i18n.js';
import { formatDateKey } from '../date-utils.js';
import { escapeHtml } from '../views/view-utils.js';
import { installKeymap } from './keymap.js';
import { createHubMenu, hubRoute, routeHref } from './esc-menu.js';
import { cycleStatus, statusChipMarkup } from './status.js';

export { cycleStatus, paddedNumeral, statusChipMarkup } from './status.js';

const VIEW_TABS = Object.freeze([
  { view: 'flower', label: 'Flower' },
  { view: 'chart', label: 'Graph' },
  { view: 'garden', label: 'Garden' },
]);
const SCREEN_WORDS = { 'my-maps': 'Maps', 'my-profile': 'Profile', 'create-map': 'Maps' };

/** The view tabs: real links, the current view marked with aria-current. No key numbers. */
export function viewTabsMarkup({ view = null, mapId = null } = {}) {
  const tabs = VIEW_TABS.map(tab => {
    const href = routeHref(hubRoute(tab.view, { mapId }));
    const current = tab.view === view ? ' aria-current="page"' : '';
    return `<a class="d-tab" href="${escapeHtml(href)}" data-view="${tab.view}"${current}><span>${escapeHtml(t(tab.label))}</span></a>`;
  }).join('');
  return `<nav class="d-tabs" aria-label="${escapeHtml(t('Views'))}">${tabs}</nav>`;
}

/** The decorative word in the title band (English key, or the month already in words). */
export function ghostWord({ screen, view, month = '' } = {}) {
  if (screen === 'active-map') {
    if (view === 'chart') return 'Graph';
    if (view === 'garden') return 'Garden';
    return month;
  }
  return SCREEN_WORDS[screen] ?? 'Home';
}

const EMBLEM = `<svg class="d-emblem-mark" viewBox="-18 -18 36 36" aria-hidden="true" focusable="false">${
  Array.from({ length: 12 }, (_, index) => `<path class="${index % 2 ? 'd-emblem-teal' : 'd-emblem-rose'}" transform="rotate(${index * 30})" d="M0 -5 C 4 -9 4 -14 0 -17 C -4 -14 -4 -9 0 -5Z"/>`).join('')
}<circle class="d-emblem-heart" r="5"/></svg>`;

const SHELL_TOP = `
  <div class="d-band" aria-hidden="true"><span class="d-ghost"></span></div>
  <div class="d-context">
    <button type="button" class="d-emblem" aria-haspopup="dialog">
      ${EMBLEM}
      <span class="d-emblem-text"><span class="d-cap">Cycle Tracker</span><span class="d-emblem-sub"></span></span>
    </button>
    <div class="d-tabs-slot"></div>
  </div>
  <p class="d-stage-note"></p>`;

const monthWords = (options, year, month) => new Intl.DateTimeFormat(getLocale(), options).format(new Date(year, month, 1));

function viewState(host) {
  const route = host?.currentRoute() ?? null;
  const map = store.getActiveMap();
  const today = new Date();
  const key = store.selectedKey || formatDateKey(today);
  return {
    route,
    screen: route?.screen ?? null,
    view: host?.currentView() ?? null,
    mapId: map ? store.getActiveMapId() : null,
    mapName: map ? (map.name || t('Untitled map')) : '',
    month: monthWords({ month: 'long', year: 'numeric' }, store.year, store.month),
    monthWord: monthWords({ month: 'long' }, store.year, store.month),
    today,
    status: map ? cycleStatus({ entries: store.entries, fertileRange: store.fertileRange, key }) : null,
  };
}

/** Mounts the shell into the tracker app. Returns the bridge object for ui/variant-bridge.js. */
export function mountDShell({ document = globalThis.document, flower = null } = {}) {
  const app = document.getElementById('trackerApp');
  const top = document.createElement('div');
  top.className = 'd-shell-top';
  top.innerHTML = SHELL_TOP;
  const status = document.createElement('p');
  status.className = 'd-status d-shell-status';
  app.prepend(top);
  app.append(status);
  const ghost = top.querySelector('.d-ghost');
  const emblem = top.querySelector('.d-emblem');
  const emblemSub = top.querySelector('.d-emblem-sub');
  const tabsSlot = top.querySelector('.d-tabs-slot');
  const note = top.querySelector('.d-stage-note');
  let host = null;
  let tabsKey = '';

  const hub = createHubMenu({
    document, host: { navigate: route => host?.navigate(route), currentRoute: () => host?.currentRoute() ?? null },
    context: () => viewState(host), fallbackFocus: () => emblem,
  });

  function update() {
    const state = viewState(host);
    const word = ghostWord(state);
    ghost.textContent = state.screen === 'active-map' && state.view === 'flower' ? state.monthWord : t(word);
    emblemSub.textContent = [state.mapName, state.month].filter(Boolean).join(' · ');
    emblem.setAttribute('aria-label', `${t('Open the main menu')}: ${emblemSub.textContent}`);
    // Rebuild the tabs only when they change, so a focused tab keeps focus.
    const nextKey = `${state.view}|${state.mapId}|${document.documentElement.lang}`;
    if (nextKey !== tabsKey) {
      tabsKey = nextKey;
      tabsSlot.innerHTML = viewTabsMarkup({ view: state.view, mapId: state.mapId });
    }
    note.textContent = state.view === 'flower' ? t('Which day do you want to see?')
      : t('The garden view arrives in a later version. The calendar and chart are below.');
    status.innerHTML = statusChipMarkup(state.status);
    for (const name of ['flower', 'chart', 'garden']) app.classList.toggle(`d-view-${name}`, state.view === name);
    app.classList.toggle('d-on-map', state.screen === 'active-map');
    top.dataset.band = state.screen === 'active-map' ? state.view : 'screen';
    if (state.screen === 'active-map') flower?.update();
  }

  emblem.addEventListener('click', () => hub.open());
  top.addEventListener('click', event => {
    const tab = event.target.closest?.('.d-tab');
    if (!tab || !host) return;
    event.preventDefault();
    if (tab.getAttribute('aria-current') !== 'page') host.navigate(hubRoute(tab.dataset.view, { mapId: viewState(host).mapId }));
  });
  installKeymap({
    document,
    isActive: () => document.documentElement.classList.contains('d-desktop'),
    scope: () => {
      const state = host ? { screen: host.currentRoute()?.screen, view: host.currentView() } : {};
      return flower && state.screen === 'active-map' && state.view === 'flower' ? 'flower' : null;
    },
    onAction: action => {
      if (action.action === 'menu') {
        if (!flower?.closeDetached()) hub.open();
        return;
      }
      if (['day', 'month', 'open', 'edit'].includes(action.action)) { flower?.handle(action); return; }
      const state = viewState(host);
      if (action.action === 'view' && host && (state.screen !== 'active-map' || state.view !== action.view)) {
        host.navigate(hubRoute(action.view, { mapId: state.mapId }));
      }
    },
  });
  onLanguageChange(() => { tabsKey = ''; update(); });
  // Month arrows redraw only the classic calendar; follow its label so the emblem shows the month.
  const monthLabel = document.getElementById('monthLabel');
  if (monthLabel) new MutationObserver(() => update()).observe(monthLabel, { childList: true, characterData: true, subtree: true });

  return {
    connect(value) { host = value; update(); },
    update,
  };
}
