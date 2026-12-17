// garden/day-editor.js — the day scene writes and edits the day in place (DD-Petal).
// ─────────────────────────────────────────────
// Each row of the detached petal is a button; it opens in place into the pickers of
// day-editor-model.js. Saving goes through the classic editor's own path (updateSelectedEntry
// and persistStore from ui/modal-shared.js; the user mark through the marking calendar's
// applyFertileDays), so validation, the storage conflict model and the export format stay
// as they are. A saved row gets an ink blot and the "Saved" stamp. Esc closes an open row
// without saving; the next Esc leaves the scene (shell/keymap.js). No key hints on screen.

import { t } from '../i18n.js';
import { store } from '../store.js';
import { MEASUREMENT_TEMPERATURE_RANGE } from '../core.js';
import { escapeHtml } from '../views/view-utils.js';
import { bleedingIcon } from '../ui/bleeding-icons.js';
import { persistStore, updateSelectedEntry } from '../ui/modal-shared.js';
import { applyFertileDays, collectFertileDays } from '../ui/fertile-range-modal.js';
import { formatTemperature } from './petal-slip.js';
import {
  EDITOR_ROWS, rowPickers, draftFor, choose, patchFor, isDraftUnchanged, editorRows,
  enterTemperatureDigits, parseTemperatureDigits, temperatureSlots, stepTemperatureDigits,
} from './day-editor-model.js';

/**
 * Saves one row of day `key` through the classic save path.
 * Returns { status: 'saved' | 'unchanged' | 'invalid' | 'failed', field?, error? }.
 */
export function saveDayRow({ key, row, initial, draft }) {
  if (!key || isDraftUnchanged(initial, draft)) return { status: 'unchanged' };
  const result = patchFor(row, draft);
  if (result.error) return { status: 'invalid', field: result.field, error: result.error };
  if (row === 'mark') {
    const marked = collectFertileDays();
    if (result.mark) marked.add(key);
    else marked.delete(key);
    applyFertileDays(marked);
  } else {
    store.selectedKey = key;
    updateSelectedEntry(result.patch);
  }
  return persistStore() ? { status: 'saved' } : { status: 'failed' };
}

// ─── markup ───

const idFor = (row, part) => `dEdit-${row}-${part}`;
const attr = value => escapeHtml(String(value ?? ''));
const pressed = on => `aria-pressed="${on ? 'true' : 'false'}"`;

const TOGGLE_GLYPH = '<svg class="d-toggle-glyph" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><rect x="2" y="2" width="12" height="12"/><path class="d-toggle-tick" d="M4.5 8.5l2.5 2.5 4.5-6"/></svg>';
const MARK_GLYPH = '<svg class="d-mark-glyph" viewBox="0 0 18 18" aria-hidden="true" focusable="false"><circle cx="9" cy="9" r="7"/><circle class="d-mark-core" cx="9" cy="9" r="3"/></svg>';
const ADJUSTED_GLYPH = '<svg class="d-adjusted-glyph" viewBox="0 0 12 12" aria-hidden="true" focusable="false"><rect x="1.5" y="1.5" width="9" height="9"/></svg>';
const BLOT = '<svg class="d-stamp-blot" viewBox="0 0 120 64" aria-hidden="true" focusable="false">'
  + '<path d="M18 30C14 16 32 6 50 10C62 2 84 4 92 16C108 14 116 30 106 40C112 54 92 62 78 54C66 62 44 62 36 54C20 58 6 46 18 30Z"/>'
  + '<circle cx="112" cy="20" r="3"/><circle cx="8" cy="50" r="2.4"/><circle cx="100" cy="60" r="1.8"/></svg>';

function choiceGroup(picker, draft, row) {
  const labelId = idFor(row, picker.field);
  const buttons = picker.options.map(option => {
    const icon = picker.field === 'bleedingIntensity' ? `<span class="d-seg-icon">${bleedingIcon(option.value)}</span>` : '';
    const on = draft[picker.field] === option.value;
    return `<button type="button" class="d-seg-option" data-field="${picker.field}" data-value="${attr(option.value)}" ${pressed(on)}>${icon}<span>${escapeHtml(option.label)}</span></button>`;
  }).join('');
  const other = picker.other && draft[picker.field] === 'other'
    ? `<input class="d-text d-other-text" type="text" maxlength="1000" data-field="${picker.other}" value="${attr(draft[picker.other])}" aria-label="${attr(picker.field === 'color' ? t('Describe color') : t('Other'))}">`
    : '';
  return `<div class="d-pick"><span class="d-cap d-pick-label" id="${labelId}">${escapeHtml(picker.label)}</span>`
    + `<div class="d-pick-body"><div class="d-seg" role="group" aria-labelledby="${labelId}">${buttons}</div>${other}</div></div>`;
}

function toggle(picker, draft) {
  const on = picker.field === 'mark' ? draft.mark : draft[picker.field] === true;
  const glyph = picker.field === 'mark' ? MARK_GLYPH : TOGGLE_GLYPH;
  return `<button type="button" class="d-toggle${picker.field === 'mark' ? ' is-mark' : ''}" data-field="${picker.field}" data-value="true" ${pressed(on)}>`
    + `${glyph}<span>${escapeHtml(picker.label)}</span></button>`;
}

function digits(picker, draft, row, error) {
  const labelId = idFor(row, 'temp');
  const slots = temperatureSlots(draft.digits);
  const next = Math.min(draft.digits.length, slots.length - 1);
  const slot = index => `<span class="d-temp-slot${slots[index] ? ' is-filled' : ''}${index === next ? ' is-next' : ''}">${escapeHtml(slots[index])}</span>`;
  const { value } = parseTemperatureDigits(draft.digits);
  const spoken = value == null ? '' : `${formatTemperature(value)} °C`;
  return `<div class="d-pick d-pick-digits"><span class="d-sr-only" id="${labelId}">${escapeHtml(picker.label)}</span>
    <div class="d-pick-body d-temp-entry">
      <button type="button" class="d-temp-step" data-temp-step="-1" aria-label="${attr(t('0.05 °C lower'))}"><span aria-hidden="true">−</span></button>
      <span class="d-temp-field${error ? ' is-invalid' : ''}">
        <span class="d-temp-slots" aria-hidden="true">${slot(0)}${slot(1)}<span class="d-temp-comma">,</span>${slot(2)}${slot(3)}<span class="d-temp-unit">°C</span></span>
        <input class="d-temp-input" data-field="temp" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" maxlength="4"
          value="${attr(draft.digits)}" aria-labelledby="${labelId}" aria-describedby="${idFor(row, 'spoken')}"${error ? ' aria-invalid="true"' : ''}>
        <span class="d-sr-only" id="${idFor(row, 'spoken')}">${escapeHtml(spoken)}</span>
      </span>
      <button type="button" class="d-temp-step" data-temp-step="1" aria-label="${attr(t('0.05 °C higher'))}"><span aria-hidden="true">+</span></button>
      <button type="button" class="d-text-button d-temp-clear" data-temp-clear>${escapeHtml(t('Clear'))}</button>
    </div></div>`;
}

function time(picker, draft, row, usualTime) {
  const labelId = idFor(row, 'time');
  const usual = usualTime ? `${t('Usual time')} ${usualTime}` : t('Usual time');
  const enabled = Boolean(draft.measurementTimeEnabled);
  const option = (value, label) => `<button type="button" class="d-seg-option" data-field="measurementTimeEnabled" data-value="${value}" ${pressed(enabled === value)}><span>${escapeHtml(label)}</span></button>`;
  const input = enabled
    ? `<input class="d-text d-time-input" type="time" data-field="measurementTime" value="${attr(draft.measurementTime)}" aria-label="${attr(picker.label)}">`
    : '';
  return `<div class="d-pick"><span class="d-cap d-pick-label" id="${labelId}">${escapeHtml(picker.label)}</span>`
    + `<div class="d-pick-body"><div class="d-seg" role="group" aria-labelledby="${labelId}">${option(false, usual)}${option(true, t('Different measurement time'))}</div>${input}</div></div>`;
}

function text(picker, draft, row) {
  return `<div class="d-pick"><label class="d-cap d-pick-label" for="${idFor(row, 'text')}">${escapeHtml(picker.label)}</label>`
    + `<div class="d-pick-body"><input class="d-text d-note-input" id="${idFor(row, 'text')}" type="text" maxlength="1000" data-field="${picker.field}" value="${attr(draft[picker.field])}"></div></div>`;
}

const ERRORS = {
  incomplete: () => t('Type at least two digits.'),
  range: () => t(`Temperature must be between ${MEASUREMENT_TEMPERATURE_RANGE.min}–${MEASUREMENT_TEMPERATURE_RANGE.max} °C`),
};

function panel(row, draft, { usualMeasurementTime, error }) {
  // Neighbouring yes/no toggles share one line.
  const parts = [];
  for (const picker of rowPickers(row)) {
    if (picker.kind === 'toggle') {
      if (Array.isArray(parts.at(-1))) parts.at(-1).push(toggle(picker, draft));
      else parts.push([toggle(picker, draft)]);
    } else if (picker.kind === 'choice') parts.push(choiceGroup(picker, draft, row));
    else if (picker.kind === 'digits') parts.push(digits(picker, draft, row, error));
    else if (picker.kind === 'time') parts.push(time(picker, draft, row, usualMeasurementTime));
    else parts.push(text(picker, draft, row));
  }
  const pickers = parts.map(part => (Array.isArray(part)
    ? `<div class="d-pick"><span class="d-pick-label" aria-hidden="true"></span><div class="d-pick-body">${part.join('')}</div></div>` : part)).join('');
  const message = error ? `<p class="d-erow-error" role="alert">${escapeHtml(ERRORS[error]?.() ?? '')}</p>` : '';
  return `<div class="d-erow-panel" id="${idFor(row, 'panel')}" role="group" aria-labelledby="${idFor(row, 'label')}">${pickers}${message}
    <div class="d-erow-actions">
      <button type="button" class="d-brush-button d-erow-save" data-editor-action="save"><span>${escapeHtml(t('Save'))}</span></button>
      <button type="button" class="d-text-button" data-editor-action="cancel">${escapeHtml(t('Cancel'))}</button>
    </div></div>`;
}

const stamp = () => `<span class="d-stamp" aria-hidden="true">${BLOT}<span class="d-stamp-word">${escapeHtml(t('Saved'))}</span></span>`;

/**
 * The rows of the day. `open` is { row, draft } or null; `saved` names the row just saved;
 * `error` is the open row's problem ('incomplete' or 'range').
 */
export function dayEditorMarkup({ entry = {}, context = {}, open = null, saved = null, error = null, more = false }) {
  const all = editorRows(entry, context);
  // The three quiet rows stay folded away until asked for, unless they hold a record or are open.
  const quiet = item => EDITOR_ROWS.indexOf(item.id) >= PRIMARY_ROWS && item.muted && open?.row !== item.id && saved !== item.id;
  const hidden = all.filter(quiet);
  const rows = all.filter(item => more || !quiet(item)).map(item => {
    const isOpen = open?.row === item.id;
    const value = item.id === 'mark' && !item.muted ? `${MARK_GLYPH}${escapeHtml(item.value)}` : escapeHtml(item.value);
    return `<li class="d-erow${isOpen ? ' is-open' : ''}${saved === item.id ? ' is-saved' : ''}" data-row="${item.id}">`
      + `<button type="button" class="d-erow-toggle" data-edit-row="${item.id}" data-edit-word="${attr(t('Edit'))}" aria-expanded="${isOpen ? 'true' : 'false'}" aria-controls="${idFor(item.id, 'panel')}">`
      + '<span class="d-erow-brush" aria-hidden="true"></span>'
      + `<span class="d-cap d-erow-label" id="${idFor(item.id, 'label')}">${escapeHtml(item.label)}</span>`
      + `<span class="d-erow-value${item.muted ? ' d-muted' : ''}">${value}</span>`
      + (item.detail ? `<span class="d-erow-detail">${escapeHtml(item.detail)}</span>` : '')
      + (item.adjusted ? `<span class="d-erow-adjusted">${ADJUSTED_GLYPH}${escapeHtml(item.adjusted)}</span>` : '')
      + '</button>'
      + (saved === item.id ? stamp() : '')
      + (isOpen ? panel(item.id, open.draft, { usualMeasurementTime: context.usualMeasurementTime, error }) : '')
      + '</li>';
  }).join('');
  const toggleMore = hidden.length || more
    ? `<li class="d-erows-more"><button type="button" class="d-text-button" data-editor-more aria-expanded="${more ? 'true' : 'false'}">${escapeHtml(more ? t('Fewer records') : t('More records'))} <span aria-hidden="true">${more ? '‹' : '›'}</span></button></li>`
    : '';
  return `<ul class="d-erows" aria-label="${attr(t('Day records'))}">${rows}${toggleMore}</ul>`
    + `<p class="d-sr-only" aria-live="polite" data-editor-status>${saved ? escapeHtml(t('Saved')) : ''}</p>`;
}

// ─── the controller ───

const PRIMARY_ROWS = 4; // temperature, bleeding, mucus, cervix

const ARROWS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown']);

/**
 * Binds the editor to `root` (a stable element of the day scene). `mount` and `update` show
 * day `key` in the `.d-day-editor-slot` inside it; `onSaved` lets the app redraw after a save.
 */
export function createDayEditor({ root, onSaved = () => {} }) {
  let container = null;
  let key = null;
  let entry = {};
  let snapshot = '';
  let context = {};
  let open = null; // { row, initial, draft }
  let saved = null;
  let error = null;
  let more = false;

  const isEditable = target => ['INPUT', 'TEXTAREA'].includes(target?.tagName);

  function render(focusSelector = null) {
    if (!container) return;
    const keepFocus = focusSelector ?? (container.contains(document.activeElement) ? selectorOf(document.activeElement) : null);
    container.innerHTML = dayEditorMarkup({ entry, context, open, saved, error, more });
    if (keepFocus) container.querySelector(keepFocus)?.focus({ preventScroll: true });
  }

  function selectorOf(element) {
    if (element.dataset.editRow) return `[data-edit-row="${element.dataset.editRow}"]`;
    if (element.dataset.tempStep) return `[data-temp-step="${element.dataset.tempStep}"]`;
    if (element.dataset.editorAction) return `[data-editor-action="${element.dataset.editorAction}"]`;
    if (element.dataset.field && element.dataset.value != null) return `[data-field="${element.dataset.field}"][data-value="${CSS.escape(element.dataset.value)}"]`;
    if (element.dataset.field) return `[data-field="${element.dataset.field}"]`;
    return null;
  }

  function show(target, value) {
    const changedDay = value.key !== key;
    if (changedDay) { open = null; saved = null; error = null; more = false; }
    key = value.key;
    entry = store.entries[key] ?? {};
    context = value.context ?? {};
    snapshot = JSON.stringify([entry, context]);
    container = target;
  }

  /** Shows day `key` in a fresh slot. */
  function mount(target, value) {
    show(target, value);
    render();
  }

  /** The same slot after a redraw of the app: repaints only when the day or its data changed. */
  function update(value) {
    const next = JSON.stringify([store.entries[value.key] ?? {}, value.context ?? {}]);
    if (value.key === key && next === snapshot && container?.isConnected) return;
    show(container, value);
    render();
  }

  function openRow(row) {
    if (open?.row === row) return;
    if (open && !commit()) return;
    const initial = draftFor(row, entry, { userMark: context.userMark });
    open = { row, initial, draft: structuredClone(initial) };
    saved = null;
    error = null;
    render(row === 'temp' ? '.d-temp-input' : `[data-row="${row}"] .d-erow-panel button, [data-row="${row}"] .d-erow-panel input`);
  }

  function close() {
    const row = open?.row;
    open = null;
    error = null;
    render(row ? `[data-edit-row="${row}"]` : null);
  }

  /** Saves the open row. False when it could not be saved and stays open. */
  function save({ focus = true, notify = true } = {}) {
    if (!open) return true;
    const row = open.row;
    const result = saveDayRow({ key, row, initial: open.initial, draft: open.draft });
    if (result.status === 'invalid') {
      error = result.error;
      render('.d-temp-input');
      return false;
    }
    if (result.status === 'failed') return false;
    open = null;
    error = null;
    saved = result.status === 'saved' ? row : null;
    entry = store.entries[key] ?? {};
    snapshot = JSON.stringify([entry, context]);
    if (result.status === 'saved' && notify) onSaved();
    render(focus ? `[data-edit-row="${row}"]` : null);
    return true;
  }

  /** Before leaving the row or the day: an unchanged row just closes, a changed one is saved. */
  function commit({ notify = true } = {}) {
    if (!open) return true;
    if (isDraftUnchanged(open.initial, open.draft)) { open = null; error = null; return true; }
    return save({ focus: false, notify });
  }

  function setDraft(draft, focusSelector) {
    open.draft = draft;
    error = null;
    render(focusSelector);
  }

  root.addEventListener('click', event => {
    const control = event.target.closest?.('button');
    if (!control || !container?.contains(control)) return;
    if (control.dataset.editRow) {
      if (open?.row === control.dataset.editRow) { if (commit()) render(`[data-edit-row="${control.dataset.editRow}"]`); } else openRow(control.dataset.editRow);
      return;
    }
    if ('editorMore' in control.dataset) { more = !more; render('[data-editor-more]'); return; }
    if (!open) return;
    if (control.dataset.editorAction === 'save') save();
    else if (control.dataset.editorAction === 'cancel') close();
    else if (control.dataset.tempStep) setDraft({ ...open.draft, digits: stepTemperatureDigits(open.draft.digits, Number(control.dataset.tempStep)) }, selectorOf(control));
    else if ('tempClear' in control.dataset) setDraft({ ...open.draft, digits: '' }, '.d-temp-input');
    else if (control.dataset.field) {
      const raw = control.dataset.value;
      const value = raw === 'true' ? true : raw === 'false' ? false : raw;
      const draft = choose(open.draft, open.row, control.dataset.field, value);
      const opensText = (control.dataset.field === 'color' || control.dataset.field === 'tempFactors') && value === 'other' && draft[control.dataset.field] === 'other';
      const opensTime = control.dataset.field === 'measurementTimeEnabled' && value === true;
      setDraft(draft, opensText ? '.d-other-text' : opensTime ? '.d-time-input' : selectorOf(control));
    }
  });

  root.addEventListener('input', event => {
    const input = event.target;
    if (!open || !container?.contains(input) || !input.dataset.field) return;
    if (input.dataset.field !== 'temp') {
      open.draft = { ...open.draft, [input.dataset.field]: input.value };
      return;
    }
    const digits = enterTemperatureDigits(open.draft.digits, input.value);
    open.draft = { ...open.draft, digits };
    if (input.value !== digits) input.value = digits;
    paintSlots(input, digits);
  });

  function paintSlots(input, digits) {
    const field = input.closest('.d-temp-field');
    const slots = temperatureSlots(digits);
    const next = Math.min(digits.length, slots.length - 1);
    field.classList.remove('is-invalid');
    input.removeAttribute('aria-invalid');
    field.querySelectorAll('.d-temp-slot').forEach((slot, index) => {
      slot.textContent = slots[index];
      slot.classList.toggle('is-filled', Boolean(slots[index]));
      slot.classList.toggle('is-next', index === next);
    });
    const { value } = parseTemperatureDigits(digits);
    const spoken = field.querySelector('.d-sr-only');
    if (spoken) spoken.textContent = value == null ? '' : `${formatTemperature(value)} °C`;
    if (error) { error = null; container.querySelector('.d-erow-error')?.remove(); }
  }

  // Digits are typed at the end, wherever the click lands.
  const caretToEnd = event => {
    const input = event.target;
    if (!input?.classList?.contains('d-temp-input')) return;
    const end = input.value.length;
    requestAnimationFrame(() => input.setSelectionRange?.(end, end));
  };
  root.addEventListener('focusin', caretToEnd);
  root.addEventListener('click', caretToEnd);

  root.addEventListener('keydown', event => {
    if (!open || !container?.contains(event.target) || event.isComposing) return;
    const target = event.target;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    if (event.key === 'Enter' && isEditable(target)) {
      event.preventDefault();
      save();
      return;
    }
    if (target.dataset?.field === 'temp' && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      event.preventDefault();
      setDraft({ ...open.draft, digits: stepTemperatureDigits(open.draft.digits, event.key === 'ArrowUp' ? 1 : -1) }, '.d-temp-input');
      return;
    }
    if (!ARROWS.has(event.key) || isEditable(target) || !target.closest('.d-erow-panel')) return;
    // Inside an open row the arrows move between the choices and never step the day.
    event.preventDefault();
    const group = target.closest('.d-seg');
    if (!group) return;
    const buttons = [...group.querySelectorAll('button')];
    const index = buttons.indexOf(target);
    const step = event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : 0;
    const nextIndex = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (index + step + buttons.length) % buttons.length;
    buttons[nextIndex]?.focus();
  });

  return {
    mount,
    update,
    /** Opens a row in place (the first row by default): the "Edit day" action. */
    edit(row = EDITOR_ROWS[0]) { openRow(row); },
    commit,
    /** Esc's first step: closes an open row without saving. True when a row was open. */
    closeRow() {
      if (!open) return false;
      close();
      return true;
    },
    get isOpen() { return Boolean(open); },
  };
}
