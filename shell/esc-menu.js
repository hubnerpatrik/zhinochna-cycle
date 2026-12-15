// shell/esc-menu.js — the Variant D hub: six words on an arc in a full-bleed native <dialog>.
// ─────────────────────────────────────────────
// showModal() gives the top layer, inertness behind it and Esc (the dialog's own cancel).
// Every word is a real link. Pointer bands along the arc select a word the moment the
// mouse enters them; the ground tint follows the selection. Positions live in
// styles/d-shell.css (per item index); JS only toggles classes and data attributes.

import { t, getLocale } from '../i18n.js';
import { escapeHtml } from '../views/view-utils.js';
import { applyLayoutClass } from '../ui/layout-classes.js';
import { statusChipMarkup } from './status.js';

export const HUB_ITEMS = Object.freeze([
  { id: 'flower', label: 'Flower', helper: 'The month as a flower' },
  { id: 'chart', label: 'Graph', helper: 'Cycle temperatures in a chart' },
  { id: 'garden', label: 'Garden', helper: 'All months side by side' },
  { id: 'maps', label: 'Maps', helper: 'Switch or create a map' },
  { id: 'backup', label: 'Backup', helper: 'Export and import · PDF, XLSX, JSON' },
  { id: 'profile', label: 'Profile', helper: 'Language, account and sign out' },
].map(Object.freeze));

const VIEW_ITEMS = new Set(['flower', 'chart', 'garden']);
// Export and import live on My Maps (per-map export, Import map).
const SCREEN_ITEMS = { maps: 'my-maps', backup: 'my-maps', profile: 'my-profile' };

/** The route a hub word opens. Map views need a map; without one they lead to My Maps. */
export function hubRoute(id, { mapId = null } = {}) {
  if (VIEW_ITEMS.has(id)) {
    if (!mapId) return { screen: 'my-maps', params: new URLSearchParams() };
    const params = new URLSearchParams({ map: mapId });
    if (id !== 'flower') params.set('view', id);
    return { screen: 'active-map', params };
  }
  return { screen: SCREEN_ITEMS[id] ?? 'menu', params: new URLSearchParams() };
}

export const routeHref = ({ screen, params }) => `#/${screen}${params?.size ? `?${params}` : ''}`;

/** The word for the screen the menu opens over. */
export function hubIndexForRoute(route) {
  if (route?.screen === 'active-map') {
    const index = HUB_ITEMS.findIndex(item => item.id === route.params?.get('view'));
    return Math.max(0, index);
  }
  if (route?.screen === 'my-maps') return 3;
  if (route?.screen === 'my-profile') return 5;
  return 0;
}

/** Arrow, Home and End movement along the arc; null for any other key. */
export function moveHubIndex(index, code) {
  const last = HUB_ITEMS.length - 1;
  if (code === 'ArrowDown') return Math.min(last, index + 1);
  if (code === 'ArrowUp') return Math.max(0, index - 1);
  if (code === 'Home') return 0;
  if (code === 'End') return last;
  return null;
}

/** Remembers the focused control and returns focus to it (or to a fallback) when a layer closes. */
export function createFocusReturn(document = globalThis.document) {
  let control = null;
  return {
    remember() {
      const active = document.activeElement;
      control = active && active !== document.body ? active : null;
    },
    restore(fallback) {
      const target = control?.isConnected ? control : fallback;
      control = null;
      if (target && target !== document.body) target.focus?.({ preventScroll: true });
    },
  };
}

function hubArt() {
  const petal = 'M0 -118 C 23 -172 21 -252 0 -294 C -21 -252 -23 -172 0 -118Z';
  const outer = Array.from({ length: 24 }, (_, index) => {
    const wash = index % 3 === 1 ? '' : `<path class="d-art-wash" d="${petal}" transform="translate(6 4) scale(0.96)"/>`;
    return `<g transform="rotate(${(index * 360 / 24).toFixed(2)})"><path class="d-art-base" d="${petal}"/>${wash}<path class="d-art-line" d="${petal}"/></g>`;
  }).join('');
  const inner = Array.from({ length: 24 }, (_, index) => `<path class="d-art-inner" transform="rotate(${((index + 0.5) * 360 / 24).toFixed(2)})" d="M0 -84 C 15 -116 13 -164 0 -190 C -13 -164 -15 -116 0 -84Z"/>`).join('');
  const fields = HUB_ITEMS.map(item => `<path class="d-art-field" data-item="${item.id}" d="M1236 0 L1500 0 L1500 900 L908 900Z"/>`).join('');
  return `<svg class="d-hub-art" viewBox="820 0 620 900" preserveAspectRatio="xMaxYMid slice" aria-hidden="true" focusable="false">
    ${fields}<line class="d-art-hair" x1="1240" y1="-10" x2="905" y2="910"/>
    <g transform="translate(1236 528)">
      <path class="d-art-stem" d="M-40 270 C -60 330 -30 380 -70 440"/>
      ${outer}${inner}
      <circle class="d-art-disc-wash" r="92" transform="translate(-7 5)"/><circle class="d-art-disc" r="92"/>
      <circle class="d-art-eye" r="64"/><circle class="d-art-heart-wash" r="30" transform="translate(4 -3)"/><circle class="d-art-heart" r="30"/>
    </g>
  </svg>`;
}

const RINGS = `<svg class="d-hub-rings" viewBox="0 0 1440 900" preserveAspectRatio="xMinYMid slice" aria-hidden="true" focusable="false">
  <circle cx="-560" cy="470" r="900"/><circle class="d-ring-dotted" cx="-560" cy="470" r="960"/><circle cx="-560" cy="470" r="1020"/>
</svg>`;

const EMBLEM = `<svg class="d-emblem-mark" viewBox="-18 -18 36 36" aria-hidden="true" focusable="false">${
  Array.from({ length: 12 }, (_, index) => `<path class="${index % 2 ? 'd-emblem-teal' : 'd-emblem-rose'}" transform="rotate(${index * 30})" d="M0 -5 C 4 -9 4 -14 0 -17 C -4 -14 -4 -9 0 -5Z"/>`).join('')
}<circle class="d-emblem-heart" r="5"/></svg>`;

function wordMarkup(item, index, selected, mapId) {
  const label = t(item.label);
  const initial = label.charAt(0);
  const rest = label.slice(1);
  const href = escapeHtml(routeHref(hubRoute(item.id, { mapId })));
  const state = index === selected ? 'd-hub-item is-selected' : 'd-hub-item';
  return `<li class="${state}" data-index="${index}" data-item="${item.id}">
      <span class="d-hub-node" aria-hidden="true"></span>
      <span class="d-hub-frame">
        <a class="d-hub-link" href="${href}" data-index="${index}" aria-describedby="dHubHelp${index}"><span class="d-hub-initial">${escapeHtml(initial)}</span><span class="d-hub-rest d-cap">${escapeHtml(rest)}</span><span class="d-hub-help" id="dHubHelp${index}" aria-hidden="true">${escapeHtml(t(item.helper))}</span></a>
      </span>
    </li>`;
}

/** The hub's inner markup. User text (map name) is escaped. */
export function hubMenuMarkup({ selected = 0, mapId = null, mapName = '', month = '', today = new Date(), status = null } = {}) {
  const locale = getLocale();
  const monthWord = new Intl.DateTimeFormat(locale, { month: 'long' }).format(today);
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'long' }).format(today);
  const context = [mapName, month].filter(Boolean).map(escapeHtml).join(' · ');
  const bands = HUB_ITEMS.map((item, index) => `<a class="d-hub-band" href="${escapeHtml(routeHref(hubRoute(item.id, { mapId })))}" data-index="${index}" tabindex="-1" aria-hidden="true"></a>`).join('');
  return `
    ${HUB_ITEMS.map(item => `<div class="d-hub-tint${item.id === HUB_ITEMS[selected].id ? ' is-on' : ''}" data-item="${item.id}" aria-hidden="true"></div>`).join('')}
    ${hubArt()}
    ${RINGS}
    <header class="d-hub-head">
      ${EMBLEM}
      <div>
        <h2 class="d-cap" id="dHubTitle">Cycle Tracker <span class="visually-hidden">– ${escapeHtml(t('Main menu'))}</span></h2>
        <p class="d-hub-context">${context}</p>
      </div>
    </header>
    <p class="d-hub-date" aria-hidden="true">
      <span class="d-hub-date-day">${today.getDate()}</span>
      <span class="d-hub-date-words">${escapeHtml(monthWord)} · ${escapeHtml(weekday)}</span>
      <span class="d-cap">${today.getFullYear()}</span>
    </p>
    <div class="d-hub-swathe" aria-hidden="true"><svg viewBox="0 0 1000 100" preserveAspectRatio="none" focusable="false"><path d="M0 12 C 200 2 520 8 820 4 C 880 2 930 10 962 6 L 948 22 L 1000 30 L 958 44 L 990 58 L 944 70 L 972 86 L 900 92 C 640 98 300 96 0 92Z"/><path class="d-hub-bristle" d="M80 96 L 380 99 M460 2 L 700 0 M560 97 L 760 99"/></svg><span class="d-hub-fleck"></span></div>
    <nav class="d-hub-nav" aria-label="${escapeHtml(t('Main menu'))}">
      <ol class="d-hub-list">${HUB_ITEMS.map((item, index) => wordMarkup(item, index, selected, mapId)).join('')}</ol>
    </nav>
    <div class="d-hub-bands">${bands}</div>
    <p class="d-status d-hub-status">${statusChipMarkup(status)}</p>
    <button type="button" class="d-hub-back">${escapeHtml(t('Back'))}</button>`;
}

/**
 * The live hub. `host` navigates (`navigate(route)`) and names the current route;
 * `context()` returns what the hub shows (map, month, today, status).
 */
export function createHubMenu({ document = globalThis.document, host, context, fallbackFocus = () => null }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'd-hub d-motion';
  dialog.setAttribute('aria-labelledby', 'dHubTitle');
  document.body.append(dialog);
  const focusReturn = createFocusReturn(document);
  let selected = 0;
  let mapId = null;

  const items = () => [...dialog.querySelectorAll('.d-hub-item')];

  function paintSwathe({ delayed = false } = {}) {
    const swathe = dialog.querySelector('.d-hub-swathe');
    const link = dialog.querySelector(`.d-hub-item[data-index="${selected}"] .d-hub-link`);
    if (!swathe || !link) return;
    // The brush runs past the word end, so it needs the selected word's laid-out width.
    applyLayoutClass(swathe, 'hub-swathe', { '--d-word-width': link.offsetWidth });
    swathe.classList.remove('is-painting', 'is-delayed');
    void swathe.offsetWidth; // Restart the paint-in on the new word.
    swathe.classList.add('is-painting');
    swathe.classList.toggle('is-delayed', delayed);
  }

  function select(index, { focus = false, delayed = false } = {}) {
    if (index == null || index < 0 || index >= HUB_ITEMS.length) return;
    const changed = index !== selected;
    selected = index;
    dialog.dataset.selected = String(index);
    items().forEach(item => item.classList.toggle('is-selected', Number(item.dataset.index) === index));
    const id = HUB_ITEMS[index].id;
    dialog.querySelectorAll('[data-item]').forEach(layer => {
      if (!layer.classList.contains('d-hub-item')) layer.classList.toggle('is-on', layer.dataset.item === id);
    });
    if (changed || delayed) paintSwathe({ delayed });
    if (focus) dialog.querySelector(`.d-hub-link[data-index="${index}"]`)?.focus({ preventScroll: true });
  }

  function follow(index) {
    const route = hubRoute(HUB_ITEMS[index].id, { mapId });
    dialog.close();
    host.navigate(route);
  }

  dialog.addEventListener('click', event => {
    const target = event.target.closest?.('.d-hub-link, .d-hub-band, .d-hub-back');
    if (!target) return;
    event.preventDefault();
    if (target.classList.contains('d-hub-back')) dialog.close();
    else follow(Number(target.dataset.index));
  });
  // Hover selects at once; the whole band along the arc counts, not just the glyphs.
  const hover = event => {
    // While the mouse drives, the swathe marks the selection; the focus ring returns with the keys.
    dialog.classList.add('is-pointer');
    const band = event.target.closest?.('.d-hub-band, .d-hub-link');
    if (band && Number(band.dataset.index) !== selected) select(Number(band.dataset.index), { focus: true });
  };
  dialog.addEventListener('pointerover', hover);
  dialog.addEventListener('pointermove', hover);
  dialog.addEventListener('focusin', event => {
    const link = event.target.closest?.('.d-hub-link');
    if (link) select(Number(link.dataset.index));
  });
  dialog.addEventListener('keydown', event => {
    dialog.classList.remove('is-pointer');
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const next = moveHubIndex(selected, event.code || event.key);
    if (next == null) return;
    event.preventDefault();
    select(next, { focus: true });
  });
  dialog.addEventListener('close', () => focusReturn.restore(fallbackFocus()));

  return {
    get isOpen() { return dialog.open; },
    open() {
      if (dialog.open) return;
      const view = context();
      mapId = view.mapId ?? null;
      selected = hubIndexForRoute(host.currentRoute());
      dialog.dataset.selected = String(selected);
      dialog.classList.remove('is-pointer');
      dialog.innerHTML = hubMenuMarkup({ ...view, selected });
      focusReturn.remember();
      dialog.showModal();
      // The brush paints last, after the words have arrived.
      select(selected, { focus: true, delayed: true });
    },
    close() { if (dialog.open) dialog.close(); },
  };
}
