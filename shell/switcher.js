// shell/switcher.js — the top-right controls of every Variant D scene. Pure markup.
// ─────────────────────────────────────────────
// `Zahrada · Graf` are real links (the current one has aria-current). Graf exists only for an
// open month (a flower, a day or the chart itself), so the garden shows Zahrada alone. A solid chip
// with the map name opens the map list. The account button
// opens a native popover with Mapy · Záloha · Profil · Odhlásit. The popover is a plain list
// of buttons, so Tab moves through it and Esc closes it natively.

import { t } from '../i18n.js';
import { escapeHtml } from '../views/view-utils.js';
import { sceneRoute } from './scene-route.js';

const SWITCH_ITEMS = Object.freeze([
  { scene: 'garden', label: 'Garden' },
  { scene: 'chart', label: 'Graph' },
]);
// The flower and the day live inside the garden.
const SWITCH_OWNER = { garden: 'garden', flower: 'garden', day: 'garden', chart: 'chart' };

export const ACCOUNT_ITEMS = Object.freeze([
  { id: 'maps', label: 'Maps' },
  { id: 'backup', label: 'Backup' },
  { id: 'profile', label: 'Profile' },
  { id: 'classic-look', label: 'Classic look' },
  { id: 'sign-out', label: 'Sign out', context: 'account' },
].map(Object.freeze));

const ACCOUNT_ACTIONS = {
  maps: { type: 'route', route: 'my-maps' },
  // Backup is the active map's export (PDF, XLSX, JSON with the embedded backup).
  backup: { type: 'export' },
  profile: { type: 'route', route: 'my-profile' },
  // The way back to the classic UI, in place (the same device preference as the Profile switch).
  'classic-look': { type: 'variant', variant: 'classic' },
  'sign-out': { type: 'sign-out' },
};

/** What an account item does. */
export const accountAction = id => (Object.hasOwn(ACCOUNT_ACTIONS, id) ? { ...ACCOUNT_ACTIONS[id] } : null);

export const routeHref = ({ screen, params }) => `#/${screen}${params?.size ? `?${params}` : ''}`;

const ACCOUNT_ICON = '<svg class="d-account-mark" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="8.5" r="4"/><path d="M4 21c1.2-4.4 4.3-6.6 8-6.6s6.8 2.2 8 6.6"/></svg>';

const MONTH_SCENES = new Set(['flower', 'day', 'chart']);

/** `Zahrada · Graf` and the account button. `scene` is null off the active map; `month` is the open month. */
export function switcherMarkup({ scene = null, mapId = null, month = null, mapName = '' } = {}) {
  const owner = SWITCH_OWNER[scene] ?? null;
  const openMonth = MONTH_SCENES.has(scene) && month ? month : null;
  const links = SWITCH_ITEMS.filter(item => item.scene !== 'chart' || openMonth).map(item => {
    const state = item.scene === 'chart' ? { scene: 'chart', month: openMonth } : { scene: item.scene };
    const href = routeHref(sceneRoute(mapId, state));
    const monthData = item.scene === 'chart' ? ` data-month="${escapeHtml(openMonth)}"` : '';
    const current = item.scene === owner ? ' aria-current="page"' : '';
    return `<a class="d-switch-link d-underlay" href="${escapeHtml(href)}" data-scene="${item.scene}"${monthData}${current}>${escapeHtml(t(item.label))}</a>`;
  }).join('<span class="d-switch-dot" aria-hidden="true">·</span>');
  const chip = mapId
    ? `<button type="button" class="d-map-chip" popovertarget="dMapMenu" aria-label="${escapeHtml(t('Maps'))}">${escapeHtml(mapName)}<span aria-hidden="true">▾</span></button>`
    : '';
  return `${chip}<nav class="d-switch" aria-label="${escapeHtml(t('Views'))}">${links}</nav>`
    + `<button type="button" class="d-account d-underlay" popovertarget="dAccountMenu" aria-label="${escapeHtml(t('Account'))}">${ACCOUNT_ICON}</button>`;
}

/** The map chip's popover: every map (the active one marked) and a new map. */
export function mapMenuMarkup({ maps = [], mapId = null } = {}) {
  const items = maps.map(map => {
    const href = routeHref({ screen: 'active-map', params: new URLSearchParams({ map: map.id }) });
    const current = map.id === mapId ? ' aria-current="true"' : '';
    return `<li><a class="d-account-item d-underlay" href="${escapeHtml(href)}"${current}>${escapeHtml(map.name || t('Untitled map'))}</a></li>`;
  }).join('');
  return `<div class="d-map-menu" id="dMapMenu" popover aria-label="${escapeHtml(t('Maps'))}"><ul>${items}`
    + `<li><button type="button" class="d-account-item d-underlay" data-map-new>+ ${escapeHtml(t('New map'))}</button></li></ul></div>`;
}

/** The account popover. Backup needs a map; sign-out needs a session. */
export function accountMenuMarkup({ hasMap = false, canSignOut = false } = {}) {
  const disabled = { backup: !hasMap, 'sign-out': !canSignOut };
  const items = ACCOUNT_ITEMS.map(item => `<li><button type="button" class="d-account-item d-underlay" data-account="${item.id}"${disabled[item.id] ? ' disabled' : ''}>`
    + `${escapeHtml(t(item.label, item.context))}</button></li>`).join('');
  return `<div class="d-account-menu" id="dAccountMenu" popover aria-label="${escapeHtml(t('Account'))}"><ul>${items}</ul></div>`;
}
