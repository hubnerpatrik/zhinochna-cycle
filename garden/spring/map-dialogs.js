// garden/spring/map-dialogs.js — "New map", "Rename map" and the map's own menu as garden paper sheets.
// ─────────────────────────────────────────────
// Same fields and limits as the classic Create map dialog (router.js): a name, and for a new
// map the settings stored with it (views/map-settings-fields.js, classic time picker restyled
// by classic-sheets.css). Saving goes through records.js (store.createMap / store.renameMap).
//
//   openMapSheet({ mode: 'create' | 'rename', name, back }) → Promise<{ name, settings } | SHEET_BACK | null>
//     back: opened from the map's menu, so Cancel becomes Back and Back, Esc or a pull down
//     resolve SHEET_BACK (sheet-back.js); a click outside still resolves null
//   openMapMenu({ name, actions, focus }) → Promise<'download' | 'rename' | 'close' | 'delete' | null>
//     focus: the row that gets the focus (the one the visitor came back from)

import { t, translateDOM } from '../../i18n.js';
import { store } from '../../store.js';
import { MAP_NAME_MAX_LENGTH } from '../../form-limits.js';
import { enhanceTimeInputs } from '../../ui/time-picker.js';
import { readMapSettings, renderMapSettingsFields } from '../../views/map-settings-fields.js';
import { h, icon, nextId } from './day-dom.js';
import { attachUnderline } from './underline.js';
import { SHEET_BACK, leaveLabel } from './sheet-back.js';

const CLOSE_MS = 150;
let open = false;

function sheetButton(label, variant, type = 'button') {
  const button = h('button', `gs-sheet-btn${variant ? ` gs-sheet-btn--${variant}` : ''}`, { type });
  button.append(h('span', null, null, label));
  return button;
}

export function openMapSheet({ mode = 'create', name = '', back = false } = {}) {
  if (open) return Promise.resolve(null);
  open = true;
  const creating = mode === 'create';
  return new Promise(resolve => {
    const titleId = nextId('gs-map-title');
    const dialog = h('dialog', `gs-sheet${creating ? '' : ' gs-sheet--staged'} gs-map-sheet`, { 'aria-labelledby': titleId });
    const form = h('form', 'gs-map-form', { novalidate: '' });
    const field = h('label', 'gs-map-field');
    const input = h('input', 'gs-map-name', { name: 'mapName', type: 'text', required: '', maxlength: String(MAP_NAME_MAX_LENGTH), autocomplete: 'off', enterkeyhint: 'done' });
    input.value = name;
    field.append(h('span', 'gs-sheet-label', null, t('Map name')), input);
    const cancel = sheetButton(t(leaveLabel(back, 'Cancel')));
    const submit = sheetButton(t(creating ? 'Create' : 'Save'), 'primary', 'submit');
    form.append(h('h2', 'gs-sheet-title', { id: titleId }, t(creating ? 'New map' : 'Rename map')), field);
    if (creating) {
      const settings = h('div', 'gs-map-settings');
      settings.innerHTML = renderMapSettingsFields(store.lastMapSettings());
      form.append(settings);
    }
    form.append(h('div', 'gs-sheet-actions', null, [cancel, submit]));
    dialog.append(form);

    // Create stays pressable: an empty name says what is missing instead of a silently grey button.
    const errorId = nextId('gs-map-error');
    const error = h('span', 'gs-map-error', { id: errorId, role: 'alert', hidden: '' });
    field.after(error);
    const showError = on => {
      error.hidden = !on;
      error.textContent = on ? t('Fill in this field.') : '';
      if (on) { input.setAttribute('aria-invalid', 'true'); input.setAttribute('aria-describedby', errorId); }
      else { input.removeAttribute('aria-invalid'); input.removeAttribute('aria-describedby'); }
    };
    input.addEventListener('input', () => { if (input.value.trim()) showError(false); });

    let settled = false;
    const settle = value => {
      if (settled) return;
      settled = true;
      open = false;
      dialog.dataset.state = 'closed';
      // Resolves once the sheet is gone and the browser has handed focus back to its opener,
      // so the caller can move focus on (e.g. to a new map's flower).
      window.setTimeout(() => {
        try { dialog.close(); } catch { /* already closed */ }
        dialog.remove();
        resolve(value);
      }, CLOSE_MS);
    };
    form.addEventListener('submit', event => {
      event.preventDefault();
      const value = input.value.trim();
      if (!value) { showError(true); input.focus(); return; }
      settle({ name: value, settings: creating ? readMapSettings(dialog) : null });
    });
    const leave = back ? SHEET_BACK : null;
    cancel.addEventListener('click', () => settle(leave));
    dialog.addEventListener('cancel', event => { event.preventDefault(); settle(leave); });
    dialog.addEventListener('click', event => { if (event.target === dialog) settle(null); });
    // The stage's own Esc handling must not see keys meant for the sheet.
    dialog.addEventListener('keydown', event => { if (event.key === 'Escape') event.stopPropagation(); });

    (document.querySelector('.gs-stage') || document.body).append(dialog);
    translateDOM(dialog);
    if (creating) {
      enhanceTimeInputs(dialog);
      // Phones show the digit keys for the age (views/map-settings-fields.js is shared with classic).
      dialog.querySelector('input[name="age"]')?.setAttribute('inputmode', 'numeric');
    }
    dialog.showModal();
    input.focus();
    if (!creating) input.select();
  });
}

/** Actions of the open map's menu, in menu order: [value, label, icon]. */
const MAP_ACTIONS = Object.freeze([
  ['download', 'Download map', 'download'],
  ['rename', 'Rename map', 'pencil'],
  ['close', 'Close map', 'archive'],
  ['delete', 'Delete map', 'trash'],
]);

/**
 * A map's menu: the Settings row menu (hud.js) with Rename, Close and Delete (`actions` picks
 * which, in that order). Nothing here asks again: closing and deleting are undone from the toast
 * that follows. Resolves with the chosen action once the sheet is gone, or null (Cancel, Esc,
 * outside click).
 */
export function openMapMenu({ name = '', actions = ['rename', 'close', 'delete'], focus = null } = {}) {
  if (open) return Promise.resolve(null);
  open = true;
  return new Promise(resolve => {
    const titleId = nextId('gs-map-menu-title');
    const dialog = h('dialog', 'gs-sheet gs-sheet--staged gs-settings gs-map-menu', { 'aria-labelledby': titleId });
    const title = h('h2', 'gs-sheet-title gs-map-menu-title', { id: titleId }, name || t('Map'));
    const menu = h('div', 'gs-settings-menu');
    const shown = MAP_ACTIONS.filter(([value]) => actions.includes(value));
    const items = shown.map(([value, label, glyph], seed) => {
      const button = h('button', 'g-focus gs-settings-item', { type: 'button' });
      button.append(h('span', 'gs-settings-btn-label', null, [icon(glyph, 'gs-hud-icon'), t(label)]));
      attachUnderline(button, { kind: 'option', color: 'var(--gs-sheet-accent, #da2149)', seed, className: 'gs-settings-ul' }, { mode: 'cursor' });
      button.addEventListener('click', () => settle(value));
      menu.append(button);
      return button;
    });
    const cancel = sheetButton(t('Cancel'), 'primary');
    dialog.append(title, menu, h('div', 'gs-sheet-actions', null, [cancel]));

    let settled = false;
    function settle(value) {
      if (settled) return;
      settled = true;
      open = false;
      dialog.dataset.state = 'closed';
      window.setTimeout(() => {
        try { dialog.close(); } catch { /* already closed */ }
        dialog.remove();
        resolve(value);
      }, CLOSE_MS);
    }
    cancel.addEventListener('click', () => settle(null));
    dialog.addEventListener('cancel', event => { event.preventDefault(); settle(null); });
    dialog.addEventListener('click', event => { if (event.target === dialog) settle(null); });
    dialog.addEventListener('keydown', event => {
      if (event.key === 'Escape') { event.stopPropagation(); return; }
      // Up and down walk the menu, as in Settings.
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      const at = items.indexOf(document.activeElement);
      if (at < 0) return;
      event.preventDefault();
      event.stopPropagation();
      items[(at + (event.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus();
    });

    (document.querySelector('.gs-stage') || document.body).append(dialog);
    dialog.dataset.state = 'open';
    dialog.showModal();
    items[Math.max(0, shown.findIndex(([value]) => value === focus))].focus();
  });
}
