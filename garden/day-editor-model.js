// garden/day-editor-model.js — the rows of the day scene as in-place editors (DD-Petal).
// ─────────────────────────────────────────────
// Pure. Each row of the day opens in place into pickers: segmented choices and toggles in
// place of dropdowns, the temperature typed digit by digit on the 0.05 °C grid. A row edits
// a draft that starts exactly where the classic editor sheet starts (ui/observation-modals.js
// open*) and becomes exactly the patch that sheet saves (save*), so both editors store the
// same day. Values are only what the user records; nothing here judges or predicts.

import { t } from '../i18n.js';
import { MEASUREMENT_TEMPERATURE_RANGE, TEMP_FACTORS } from '../core.js';
import { OBSERVATION_LABELS } from '../ui/observation-labels.js';
import { BLEEDING_LABELS } from '../ui/bleeding-icons.js';
import { slipRows } from './petal-slip.js';

export const EDITOR_ROWS = Object.freeze(['temp', 'bleeding', 'mucus', 'cervix', 'sex', 'mark', 'note']);

const LABELS = { temp: 'Temperature', bleeding: 'Bleeding', mucus: 'Mucus', cervix: 'Cervix', sex: 'Sex', mark: 'Mark', note: 'Note' };

const options = (labels, context) => Object.entries(labels)
  .filter(([value]) => value !== '')
  .map(([value, label]) => ({ value, label: t(label, context) }));

/** The pickers of one row, in reading order. Kinds: digits, time, choice, toggle, text. */
export function rowPickers(row) {
  switch (row) {
    case 'temp': return [
      { field: 'temp', kind: 'digits', label: t('Temperature') },
      { field: 'measurementTime', kind: 'time', label: t('Measurement time') },
      { field: 'tempFactors', kind: 'choice', label: t('Influence factors'), options: options(TEMP_FACTORS), other: 'tempFactorsOther' },
    ];
    case 'bleeding': return [
      { field: 'bleedingIntensity', kind: 'choice', label: t('Period intensity'), options: options(BLEEDING_LABELS) },
      { field: 'sediment', kind: 'toggle', label: t('Clots') },
    ];
    case 'mucus': return [
      { field: 'sensation', kind: 'choice', label: t('Sensation'), options: options(OBSERVATION_LABELS.sensation) },
      { field: 'stretch', kind: 'toggle', label: t('Slippery when wiping?') },
      { field: 'visible', kind: 'toggle', label: t('Presence of discharge?') },
      { field: 'consistency', kind: 'choice', label: t('Consistency'), options: options(OBSERVATION_LABELS.consistency) },
      { field: 'color', kind: 'choice', label: t('Color'), options: options(OBSERVATION_LABELS.color), other: 'colorOther' },
    ];
    case 'cervix': return [
      { field: 'cervixHeight', kind: 'choice', label: t('Height'), options: options(OBSERVATION_LABELS.cervixHeight, 'cervix') },
      { field: 'cervixFirmness', kind: 'choice', label: t('Firmness'), options: options(OBSERVATION_LABELS.cervixFirmness, 'cervix') },
      { field: 'cervixOpenness', kind: 'choice', label: t('Openness'), options: options(OBSERVATION_LABELS.cervixOpenness, 'cervix') },
    ];
    case 'sex': return [{ field: 'sex', kind: 'toggle', label: t('Sex') }];
    case 'mark': return [{ field: 'mark', kind: 'toggle', label: t('your mark') }];
    case 'note': return [{ field: 'other', kind: 'text', label: t('Note') }];
    default: return [];
  }
}

// ─── the temperature, digit by digit ───

const GRID_DIGITS = 4; // 36,55 → "3655"
const MIN_HUNDREDTHS = Math.round(MEASUREMENT_TEMPERATURE_RANGE.min * 100);
const MAX_HUNDREDTHS = Math.round(MEASUREMENT_TEMPERATURE_RANGE.max * 100);
const GRID_STEP = 5; // hundredths of a degree: the app's 0.05 °C grid
const START_HUNDREDTHS = 3650;

/** "3655" for 36.55 °C; '' for no temperature. Off-grid older values are shown as stored. */
export function temperatureDigits(value) {
  return Number.isFinite(value) ? value.toFixed(2).replace('.', '') : '';
}

/**
 * The digits after an input event. Only digits count, four at most; the last one (the
 * hundredths) snaps down onto the grid, so 7 becomes 5 and 4 becomes 0.
 */
export function enterTemperatureDigits(previous, raw) {
  const digits = String(raw ?? '').replace(/\D/g, '');
  if (digits.length > GRID_DIGITS) return previous;
  if (digits.length < GRID_DIGITS) return digits;
  const last = Number(digits[GRID_DIGITS - 1]);
  return digits.slice(0, GRID_DIGITS - 1) + (last < GRID_STEP ? '0' : String(GRID_STEP));
}

/** The temperature the digits name: { value, error }, error 'incomplete' or 'range'. */
export function parseTemperatureDigits(digits) {
  if (!digits) return { value: null, error: null };
  if (digits.length < 2) return { value: null, error: 'incomplete' };
  const value = Number(`${digits.slice(0, 2)}.${digits.slice(2).padEnd(2, '0')}`);
  if (!(value >= MEASUREMENT_TEMPERATURE_RANGE.min && value <= MEASUREMENT_TEMPERATURE_RANGE.max)) return { value: null, error: 'range' };
  return { value, error: null };
}

/** The four digit slots for display, '' where nothing is typed yet. */
export function temperatureSlots(digits) {
  return Array.from({ length: GRID_DIGITS }, (_, index) => digits[index] ?? '');
}

/** One grid step up (1) or down (-1); an empty field starts at 36,50, the range holds. */
export function stepTemperatureDigits(digits, direction) {
  const { value } = parseTemperatureDigits(digits);
  if (value == null) return String(START_HUNDREDTHS);
  const hundredths = Math.round(value * 100);
  const next = direction > 0
    ? Math.floor(hundredths / GRID_STEP) * GRID_STEP + GRID_STEP
    : Math.ceil(hundredths / GRID_STEP) * GRID_STEP - GRID_STEP;
  return String(Math.min(MAX_HUNDREDTHS, Math.max(MIN_HUNDREDTHS, next)));
}

// ─── drafts: where the classic sheets start ───

/** The draft of a row for a stored day. `userMark` is the cycle model's answer for the day. */
export function draftFor(row, entry = {}, { userMark = false } = {}) {
  const data = entry ?? {};
  switch (row) {
    case 'temp': return {
      digits: temperatureDigits(data.temp ?? null),
      tempFactors: data.tempFactors ?? '',
      tempFactorsOther: data.tempFactorsOther ?? '',
      measurementTime: data.measurementTime ?? '',
      measurementTimeEnabled: Boolean(data.measurementTime),
    };
    case 'bleeding': return {
      bleeding: data.bleeding,
      bleedingIntensity: data.bleedingIntensity || (data.bleeding === 'spotting' ? 'spotting' : undefined),
      sediment: data.sediment,
    };
    case 'mucus': return {
      sensation: data.sensation, stretch: data.stretch, visible: data.visible, consistency: data.consistency,
      color: data.color, colorOther: data.colorOther ?? '', isPeak: data.isPeak,
    };
    case 'cervix': return { cervixFirmness: data.cervixFirmness, cervixHeight: data.cervixHeight, cervixOpenness: data.cervixOpenness };
    case 'sex':
    case 'note': return { sex: data.sex, other: data.other ?? '' };
    case 'mark': return { mark: Boolean(userMark) };
    default: return {};
  }
}

/** A tap on a choice or toggle. The chosen value tapped again clears it, as in the classic sheets. */
export function choose(draft, row, field, value) {
  const next = { ...draft };
  if (row === 'mark') return { mark: !draft.mark };
  if (field === 'color' && (value === 'other' || draft.color === 'other')) {
    // The classic "Other" colour is a checkbox: on → "other", off → no colour and no words.
    next.color = draft.color === 'other' && value === 'other' ? '' : value;
    if (next.color !== 'other') next.colorOther = '';
    return next;
  }
  if (field === 'tempFactors') {
    next.tempFactors = draft.tempFactors === value ? '' : value;
    return next;
  }
  if (field === 'measurementTimeEnabled') {
    next.measurementTimeEnabled = value;
    if (!value) next.measurementTime = '';
    return next;
  }
  next[field] = draft[field] === value ? undefined : value;
  if (field === 'bleedingIntensity') {
    next.bleeding = next.bleedingIntensity === 'spotting' ? 'spotting' : next.bleedingIntensity ? 'menstruation' : undefined;
  }
  return next;
}

const sameValue = (a, b) => (a ?? null) === (b ?? null);

/** True when the draft holds nothing the user changed since the row opened. */
export function isDraftUnchanged(initial, draft) {
  const fields = new Set([...Object.keys(initial ?? {}), ...Object.keys(draft ?? {})]);
  return [...fields].every(field => sameValue(initial?.[field], draft?.[field]));
}

// ─── patches: what the classic sheets save ───

/**
 * The entry patch of a row, as the classic sheet saves it: { patch } or { error, field }.
 * The mark row answers { mark } instead: the user mark is a set of days, not one field.
 */
export function patchFor(row, draft) {
  switch (row) {
    case 'temp': {
      const { value, error } = parseTemperatureDigits(draft.digits);
      if (error) return { error, field: 'temp' };
      return {
        patch: {
          temp: value,
          tempFactors: draft.tempFactors ?? '',
          tempFactorsOther: draft.tempFactors === 'other' ? String(draft.tempFactorsOther ?? '').trim() : '',
          measurementTime: draft.measurementTimeEnabled ? draft.measurementTime ?? '' : '',
        },
      };
    }
    case 'bleeding': return { patch: { bleeding: draft.bleeding, bleedingIntensity: draft.bleedingIntensity, sediment: draft.sediment } };
    case 'mucus': return {
      patch: {
        sensation: draft.sensation, stretch: draft.stretch, visible: draft.visible, consistency: draft.consistency,
        color: draft.color, colorOther: draft.colorOther, isPeak: draft.isPeak,
      },
    };
    case 'cervix': return { patch: { cervixFirmness: draft.cervixFirmness, cervixHeight: draft.cervixHeight, cervixOpenness: draft.cervixOpenness } };
    case 'sex':
    case 'note': {
      // The classic "Other" sheet: the note is kept only when it has words; sex is a yes or nothing.
      const words = String(draft.other ?? '').trim();
      return { patch: { other: words, sex: draft.sex } };
    }
    case 'mark': return { mark: Boolean(draft.mark) };
    default: return { patch: {} };
  }
}

// ─── the closed rows: what is recorded ───

/** The rows of the day as read, in the order of DD-Petal: the petal's facts plus sex and factors. */
export function editorRows(entry = {}, { usualMeasurementTime = null, isFuture = false, userMark = false } = {}) {
  const data = entry ?? {};
  const slip = Object.fromEntries(slipRows(data, { usualMeasurementTime, isFuture, userMark }).map(row => [row.id, row]));
  const factor = data.tempFactors === 'other' ? (data.tempFactorsOther?.trim() || t('Other')) : TEMP_FACTORS[data.tempFactors] ? t(TEMP_FACTORS[data.tempFactors]) : '';
  const sex = data.sex === true ? t('Yes') : null;
  const rows = {
    ...slip,
    temp: { ...slip.temp, detail: factor || null },
    sex: { id: 'sex', label: t('Sex'), value: sex ?? '—', muted: !sex },
  };
  return EDITOR_ROWS.map(id => ({ ...rows[id], id, label: t(LABELS[id]) }));
}
