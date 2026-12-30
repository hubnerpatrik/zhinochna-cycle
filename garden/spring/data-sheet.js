// garden/spring/data-sheet.js — "Download map" and "Import a map" as paper sheets over the garden.
// ─────────────────────────────────────────────
// Patrik (2026-12-30): download and import must be clearly separate. One paper sheet serves
// both, but it only ever shows one of them:
// - download(mapId): the map's Edit menu and the Download tag on its flower, for any map, as
//   classic My Maps offers a download on every map card. PDF, Excel or JSON (each embeds the
//   backup); phones also get a row that sends the file through the system share sheet. The
//   active map does not change.
// - importMap(): the HUD's import tag (garden scene) and the Settings row. Import adds the file's
//   map as a new map, keeps the shown one and offers to open the new one.
// The file work is the classic one (map-file-actions.js through the app host).
//
// Opened from a menu (back: true: Settings, a map's menu), its Close says Back and returns to that
// menu; Esc and a pull down go back too, a click outside closes everything.
//
// createDataSheet(host, { mapFiles, getMap, onOpenMap }) → { download(mapId?, { back }?), importMap({ back }?) }
//   both resolve once the sheet is gone: SHEET_BACK after Back, otherwise null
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
  { format: 'pdf', label: 'PDF', hint: 'Chart and table to print' },
  { format: 'xlsx', label: 'Excel', hint: 'Table for a spreadsheet app' },
  { format: 'json', label: 'JSON', hint: 'Backup of the whole map' },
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

  const exportSection = el('section', 'gs-data-section gs-data-export', dialog);
  const mapName = el('p', 'gs-data-map', exportSection);
  // Named only when the share row below offers the same formats a second way.
  const saveLabel = el('p', 'gs-sheet-label gs-data-save-label', exportSection, t('Save the file'));
  const formats = el('div', 'gs-data-formats', exportSection);
  const exportButtons = EXPORT_CHOICES.map(({ format, label, hint }) => {
    const button = sheetButton(formats, label);
    button.dataset.exportFormat = format;
    // Phones stack the formats as rows and say what each file is for (hud.css shows it there only);
    // the word stays the button's name, the line its description.
    const note = el('span', 'gs-data-hint', button.firstElementChild, t(hint));
    note.id = `gs-data-hint-${format}`;
    button.setAttribute('aria-label', label);
    button.setAttribute('aria-describedby', note.id);
    button.addEventListener('click', () => void runExport(format, button));
    return button;
  });
  // Phones: the same files straight into mail, a chat or Drive through the system share sheet,
  // for the formats this phone accepts (phone.js). Desktops get none: there a second row of the
  // same buttons only read as something else (Patrik, 2026-12-30).
  const touchFirst = globalThis.matchMedia?.('(pointer: coarse)').matches ?? false;
  const sendable = new Set(touchFirst ? shareableFormats(EXPORT_MIME_TYPES) : []);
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

  const importSection = el('section', 'gs-data-section gs-data-import', dialog);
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

  // The map the sheet downloads: the chosen one, or the shown map without an id.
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

  function show(download, mapId, back) {
    if (dialog.open && dialog.dataset.state === 'open') return Promise.resolve(null);
    chosenMapId = mapId;
    backTo = back ? SHEET_BACK : null;
    leaveButton.firstElementChild.textContent = t(leaveLabel(back, 'Close'));
    const map = download ? getMap(mapId ?? undefined) : null;
    title.textContent = t(download ? 'Download map' : 'Import a map');
    exportSection.hidden = !download;
    importSection.hidden = download;
    mapName.textContent = map?.name || t('Untitled map');
    exportButtons.forEach(button => { button.hidden = !map; });
    sendRow.hidden = !map || sendButtons.length === 0;
    saveLabel.hidden = sendRow.hidden;
    say('');
    dialog.dataset.state = 'open';
    if (!dialog.open) dialog.showModal();
    (download ? (map ? exportButtons[0] : leaveButton) : choose).focus();
    return new Promise(resolve => { resolveClosed = resolve; });
  }

  return {
    download: (mapId = null, { back = false } = {}) => show(true, mapId, back),
    importMap: ({ back = false } = {}) => show(false, null, back),
  };
}
