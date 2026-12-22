// garden/spring/map-dialogs.js — "New map" and "Rename map" as garden paper sheets.
// ─────────────────────────────────────────────
// Same fields and limits as the classic Create map dialog (router.js): a name, and for a new
// map the settings stored with it (views/map-settings-fields.js, classic time picker restyled
// by classic-sheets.css). Saving goes through records.js (store.createMap / store.renameMap).
//
//   openMapSheet({ mode: 'create' | 'rename', name }) → Promise<{ name, settings } | null>

import { t, translateDOM } from '../../i18n.js';
import { store } from '../../store.js';
import { MAP_NAME_MAX_LENGTH } from '../../form-limits.js';
import { enhanceTimeInputs } from '../../ui/time-picker.js';
import { readMapSettings, renderMapSettingsFields } from '../../views/map-settings-fields.js';
import { h, nextId } from './day-dom.js';

const CLOSE_MS = 150;
let open = false;

function sheetButton(label, variant, type = 'button') {
  const button = h('button', `gs-sheet-btn${variant ? ` gs-sheet-btn--${variant}` : ''}`, { type });
  button.append(h('span', null, null, label));
  return button;
}

export function openMapSheet({ mode = 'create', name = '' } = {}) {
  if (open) return Promise.resolve(null);
  open = true;
  const creating = mode === 'create';
  return new Promise(resolve => {
    const titleId = nextId('gs-map-title');
    const dialog = h('dialog', 'gs-sheet gs-map-sheet', { 'aria-labelledby': titleId });
    const form = h('form', 'gs-map-form', { novalidate: '' });
    const field = h('label', 'gs-map-field');
    const input = h('input', 'gs-map-name', { name: 'mapName', type: 'text', required: '', maxlength: String(MAP_NAME_MAX_LENGTH), autocomplete: 'off' });
    input.value = name;
    field.append(h('span', 'gs-sheet-label', null, t('Map name')), input);
    const cancel = sheetButton(t('Cancel'));
    const submit = sheetButton(t(creating ? 'Create' : 'Save'), 'primary', 'submit');
    form.append(h('h2', 'gs-sheet-title', { id: titleId }, t(creating ? 'New map' : 'Rename map')), field);
    if (creating) {
      const settings = h('div', 'gs-map-settings');
      settings.innerHTML = renderMapSettingsFields(store.lastMapSettings());
      form.append(settings);
    }
    form.append(h('div', 'gs-sheet-actions', null, [cancel, submit]));
    dialog.append(form);

    const sync = () => { submit.disabled = !input.value.trim(); };
    sync();
    input.addEventListener('input', sync);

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
      if (!value) { input.focus(); return; }
      settle({ name: value, settings: creating ? readMapSettings(dialog) : null });
    });
    cancel.addEventListener('click', () => settle(null));
    dialog.addEventListener('cancel', event => { event.preventDefault(); settle(null); });
    dialog.addEventListener('click', event => { if (event.target === dialog) settle(null); });
    // The stage's own Esc handling must not see keys meant for the sheet.
    dialog.addEventListener('keydown', event => { if (event.key === 'Escape') event.stopPropagation(); });

    (document.querySelector('.gs-stage') || document.body).append(dialog);
    translateDOM(dialog);
    if (creating) enhanceTimeInputs(dialog);
    dialog.showModal();
    input.focus();
    if (!creating) input.select();
  });
}
