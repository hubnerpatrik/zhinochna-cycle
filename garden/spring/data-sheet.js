// garden/spring/data-sheet.js — "Import & export" as a paper sheet over the garden.
// ─────────────────────────────────────────────
// Patrik (2026-12-22): import and export must be reachable in the garden without getting in
// the way. The HUD's quiet share tag (garden scene) and a row in Settings open this sheet.
// Export downloads the shown map as PDF, Excel or JSON; each embeds the backup, so every file
// imports back. Import adds the file's map as a new map, keeps the shown one and offers to open
// the new one. The file work is the classic one (map-file-actions.js through the app host).
//
// The same sheet also downloads one chosen map (open({ mapId, download: true })): the map's menu
// and the Download tag on its flower open it for any map, as classic My Maps offers a download on
// every map card. Then it shows only the formats, and the active map does not change.
//
// Opened from a menu (open({ back: true }): Settings, a map's menu), its Close says Back and
// returns to that menu; Esc and a pull down go back too, a click outside closes everything.
//
// createDataSheet(host, { mapFiles, getMap, onOpenMap }) → { open({ mapId, download, back }?) }
//   open() resolves once the sheet is gone: SHEET_BACK after Back, otherwise null
//   mapFiles = { exportToFile(mapId, format), importFromFile(file) } (map-file-actions.js)
//   getMap(mapId?) → that map, or the shown map without an id, or null;
//   onOpenMap(mapId) shows another map in the garden.

import { t } from '../../i18n.js';
import { confirmDialog, showToast } from './day-dialogs.js';
import { RECORDS_CHANGED } from './records.js';
import { haptic } from './haptics.js';
import { shareableFormats, shareFile } from './phone.js';
import { SHEET_BACK, leaveLabel } from './sheet-back.js';

/** The formats offered, in the order people reach for them; all of them import back. */
export const EXPORT_CHOICES = Object.freeze([
  { format: 'pdf', label: 'PDF' },
  { format: 'xlsx', label: 'Excel' },
  { format: 'json', label: 'JSON' },
]);
/** The file types the exports carry, for the phone's share sheet. */
export const EXPORT_MIME_TYPES = Object.freeze({
  pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  json: 'application/json',
});
export const IMPORT_ACCEPT = '.json,.pdf,.xlsx,application/json,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function el(tag, className, parent, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  parent?.append(node);
  return node;
}

/** A paper-tag button; the label sits in a span so the tag can shear while the letters stay upright. */
function sheetButton(parent, text, variant) {
  const button = el('button', `g-focus gs-sheet-btn${variant ? ` gs-sheet-btn--${variant}` : ''}`, parent);
  button.type = 'button';
  el('span', null, button, text);
  return button;
}

export function createDataSheet(host, { mapFiles, getMap, onOpenMap }) {
  const dialog = el('dialog', 'gs-sheet gs-sheet--staged gs-data', host);
  dialog.setAttribute('aria-labelledby', 'gs-data-title');
  const title = el('h2', 'gs-sheet-title', dialog);
  title.id = 'gs-data-title';

  const exportSection = el('section', 'gs-data-section', dialog);
  exportSection.setAttribute('aria-labelledby', 'gs-data-export-label');
  const exportLabel = el('h3', 'gs-sheet-label', exportSection);
  exportLabel.id = 'gs-data-export-label';
  const mapName = el('p', 'gs-data-map', exportSection);
  const formats = el('div', 'gs-data-formats', exportSection);
  const exportButtons = EXPORT_CHOICES.map(({ format, label }) => {
    const button = sheetButton(formats, label);
    button.dataset.exportFormat = format;
    button.addEventListener('click', () => void runExport(format, button));
    return button;
  });
  // Phones: the same files straight into mail, a chat or Drive through the system share sheet,
  // for the formats this phone accepts (phone.js). Desktop browsers without it show nothing.
  const sendable = new Set(shareableFormats(EXPORT_MIME_TYPES));
  const sendRow = el('div', 'gs-data-send', exportSection);
  sendRow.hidden = sendable.size === 0;
  el('p', 'gs-sheet-label gs-data-send-label', sendRow, t('Send to an app'));
  const sendFormats = el('div', 'gs-data-formats', sendRow);
  const sendButtons = EXPORT_CHOICES.filter(({ format }) => sendable.has(format)).map(({ format, label }) => {
    const button = sheetButton(sendFormats, label);
    button.dataset.shareFormat = format;
    button.setAttribute('aria-label', `${t('Send to an app')}: ${label}`);
    button.addEventListener('click', () => void runExport(format, button, { share: file => shareFile(file) }));
    return button;
  });
  el('p', 'gs-data-note', exportSection, t('Every file can be imported back.'));

  const importSection = el('section', 'gs-data-section', dialog);
  importSection.setAttribute('aria-labelledby', 'gs-data-import-label');
  el('h3', 'gs-sheet-label', importSection, t('Import a map')).id = 'gs-data-import-label';
  el('p', 'gs-data-note', importSection, t('Adds a map from a PDF, Excel or JSON file exported by this app. Your current maps stay as they are.'));
  const input = el('input', 'gs-data-file', importSection);
  input.type = 'file';
  input.accept = IMPORT_ACCEPT;
  input.tabIndex = -1;
  input.setAttribute('aria-hidden', 'true');
  const choose = sheetButton(importSection, t('Choose file…'));
  choose.addEventListener('click', () => input.click());
  input.addEventListener('change', () => {
    const [file] = input.files;
    input.value = '';
    if (file) void runImport(file);
  });

  // Results show in the sheet itself: a toast would sit under the sheet's veil.
  const status = el('p', 'gs-data-status', dialog);
  status.setAttribute('role', 'status');

  const actions = el('div', 'gs-sheet-actions', dialog);
  const leaveButton = sheetButton(actions, t('Close'), 'primary');
  leaveButton.addEventListener('click', () => hide(backTo));

  function say(message, error = false) {
    status.textContent = message ? t(message) : '';
    status.classList.toggle('is-error', error);
  }

  let busy = false;
  function setBusy(on) {
    busy = on;
    dialog.setAttribute('aria-busy', String(on));
    [...exportButtons, ...sendButtons, choose].forEach(button => { button.disabled = on; });
  }

  // The map the sheet downloads: the chosen one, or the shown map when opened from the HUD.
  let chosenMapId = null;
  // SHEET_BACK while a menu opened the sheet (its Close goes back there), else null.
  let backTo = null;
  let resolveClosed = () => {};

  async function runExport(format, button, options) {
    const map = getMap(chosenMapId ?? undefined);
    if (busy || !map) return;
    haptic('tap');
    setBusy(true);
    say('');
    const result = await mapFiles.exportToFile(map.id, format, options);
    setBusy(false);
    button.focus();
    if (!result.cancelled) haptic(result.ok ? 'save' : 'error');
    say(result.message, !result.ok);
  }

  async function runImport(file) {
    if (busy) return;
    setBusy(true);
    say('');
    // A whole-account backup changes the maps already here (its days win), so it asks first.
    const result = await mapFiles.importFromFile(file, {
      confirmImport: kind => kind !== 'account' || confirmDialog({
        title: 'Restore this backup?',
        description: t('Its maps and days are added to your account; nothing is deleted.'),
        confirmLabel: 'Restore',
      }),
    });
    if (result.cancelled) { setBusy(false); return; }
    setBusy(false);
    if (!result.ok) {
      choose.focus();
      say(result.message, true);
      return;
    }
    hide();
    // The shown map stays; the new one grows on the garden line and is one tap away.
    globalThis.dispatchEvent?.(new Event(RECORDS_CHANGED));
    showToast(host, result.message, { duration: 8000, action: { label: 'Open map', onClick: () => onOpenMap(result.map.id) } });
  }

  function hide(outcome = null) {
    if (!dialog.open || dialog.dataset.state === 'closed') return;
    dialog.dataset.state = 'closed';
    const resolve = resolveClosed;
    resolveClosed = () => {};
    // The pop-out runs 150 ms; then the dialog leaves the top layer and focus returns.
    window.setTimeout(() => {
      if (dialog.dataset.state === 'closed') dialog.close();
      resolve(outcome);
    }, 150);
  }

  dialog.addEventListener('cancel', event => { event.preventDefault(); if (!busy) hide(backTo); });
  dialog.addEventListener('click', event => { if (event.target === dialog && !busy) hide(); });

  return {
    open({ mapId = null, download = false, back = false } = {}) {
      if (dialog.open && dialog.dataset.state === 'open') return Promise.resolve(null);
      chosenMapId = mapId;
      backTo = back ? SHEET_BACK : null;
      leaveButton.firstElementChild.textContent = t(leaveLabel(back, 'Close'));
      const map = getMap(mapId ?? undefined);
      title.textContent = t(download ? 'Download map' : 'Import & export');
      // Downloading one map: the title says what happens, the map's name says which map.
      exportLabel.textContent = t('Export this map');
      exportLabel.hidden = download;
      importSection.hidden = download;
      dialog.classList.toggle('gs-data--download', download);
      mapName.textContent = map?.name || t('Untitled map');
      exportButtons.forEach(button => { button.hidden = !map; });
      sendRow.hidden = !map || sendButtons.length === 0;
      say('');
      dialog.dataset.state = 'open';
      if (!dialog.open) dialog.showModal();
      (map ? exportButtons[0] : choose).focus();
      return new Promise(resolve => { resolveClosed = resolve; });
    },
  };
}
