// garden/spring/day-draft.js — the day page's draft model as pure helpers (no DOM).
// ─────────────────────────────────────────────
// A draft holds the form's raw field values (strings, booleans); buildEntry() turns it into
// the clean entry that records.js saves, draftKey() is its comparable fingerprint (dirty check),
// parseTemp() validates the temperature text. The fields match the classic day editor:
// bleeding is chosen by its intensity. Chart markers stay on the chart (not part of the draft).

import { MEASUREMENT_TEMPERATURE_RANGE } from '../../core.js';

export const NOTE_MAX = 500;

/** The bleeding kind an intensity stands for, as the classic Period editor stores it. */
export function bleedingForIntensity(intensity) {
  if (!intensity) return 'none';
  return intensity === 'spotting' ? 'spotting' : 'menstruation';
}

/** True for a missing entry or one without any field. */
export function isEmptyEntry(entry) {
  return !entry || Object.keys(entry).length === 0;
}

/** The form draft for a saved entry (or an empty one). */
export function toDraft(e) {
  return {
    temp: e?.temp != null ? Number(e.temp).toFixed(2) : '',
    // Classic's "Different measurement time" checkbox: the time is only kept while it is on.
    timeDifferent: Boolean(e?.measurementTime),
    measurementTime: e?.measurementTime ?? '',
    tempFactors: e?.tempFactors ?? '',
    tempFactorsOther: e?.tempFactorsOther ?? '',
    bleeding: e?.bleeding ?? 'none',
    bleedingIntensity: e?.bleedingIntensity || (e?.bleeding === 'spotting' ? 'spotting' : ''),
    sensation: e?.sensation ?? '',
    stretch: e?.stretch === true,
    visible: e?.visible === true,
    sediment: e?.sediment === true,
    consistency: e?.consistency ?? '',
    color: e?.color ?? '',
    colorOther: e?.colorOther ?? '',
    cervixFirmness: e?.cervixFirmness ?? '',
    cervixHeight: e?.cervixHeight ?? '',
    cervixOpenness: e?.cervixOpenness ?? '',
    sex: e?.sex === true,
    isFertile: e?.isFertile === true,
    isPeak: e?.isPeak === true,
    other: e?.other ?? '',
  };
}

// The range a reading may take: the stored range, so storage, exports and the server accept it.
const TEMP_MIN = MEASUREMENT_TEMPERATURE_RANGE.min;
const TEMP_MAX = MEASUREMENT_TEMPERATURE_RANGE.max;
const TEMP_START = 36.5;

/** Accepts "36,5", "36.50", "36"; a null value means "not recorded". */
export function parseTemp(text) {
  const t = String(text ?? '').trim().replace(',', '.');
  if (t === '') return { value: null, valid: true };
  if (!/^\d{2}(?:\.\d{1,2})?$/.test(t)) return { value: null, valid: false };
  const n = Number(t);
  if (!Number.isFinite(n) || n < TEMP_MIN || n > TEMP_MAX) return { value: null, valid: false };
  return { value: Math.round(n * 100) / 100, valid: true };
}

/**
 * The temperature text one step (`delta` °C) away, for the − / + buttons, arrow keys and wheel.
 * An empty or unreadable field starts at `fallback` (the map's last reading) without stepping.
 */
export function stepTemp(text, delta, fallback = TEMP_START) {
  const current = parseTemp(text);
  if (current.value == null) return (Number.isFinite(fallback) ? fallback : TEMP_START).toFixed(2);
  const next = Math.round((current.value + delta) * 100) / 100;
  return Math.min(TEMP_MAX, Math.max(TEMP_MIN, next)).toFixed(2);
}

/** The temperature of the last day before `dateKey` that has one (keys are YYYY-MM-DD), or undefined. */
export function lastTempBefore(entries, dateKey) {
  let best;
  for (const [key, entry] of Object.entries(entries ?? {})) {
    if (key < dateKey && Number.isFinite(entry?.temp) && (!best || key > best)) best = key;
  }
  return best ? entries[best].temp : undefined;
}

/** A valid temperature written with two decimals ("36,7" → "36.70"); anything else stays as typed. */
export function formatTempText(text) {
  const { value, valid } = parseTemp(text);
  if (!valid) return String(text ?? '');
  return value == null ? '' : value.toFixed(2);
}

/** A clean entry: empty strings, false and null are omitted; hidden follow-up fields are dropped. */
export function buildEntry(d) {
  const out = {};
  const temp = parseTemp(d.temp).value;
  if (temp != null) out.temp = temp;
  if (d.timeDifferent && d.measurementTime) out.measurementTime = d.measurementTime;
  if (d.tempFactors) {
    out.tempFactors = d.tempFactors;
    const other = d.tempFactorsOther.trim();
    if (d.tempFactors === 'other' && other) out.tempFactorsOther = other.slice(0, NOTE_MAX);
  }
  if (d.bleedingIntensity) {
    out.bleeding = bleedingForIntensity(d.bleedingIntensity);
    out.bleedingIntensity = d.bleedingIntensity;
  } else if (d.bleeding === 'menstruation') {
    out.bleeding = 'menstruation'; // saved without an intensity: kept as it is
  }
  if (d.sensation) out.sensation = d.sensation;
  if (d.stretch) out.stretch = true;
  if (d.visible) out.visible = true;
  if (d.consistency) out.consistency = d.consistency;
  if (d.color) {
    out.color = d.color;
    const other = d.colorOther.trim();
    if (d.color === 'other' && other) out.colorOther = other.slice(0, NOTE_MAX);
  }
  if (d.sediment) out.sediment = true;
  if (d.cervixFirmness) out.cervixFirmness = d.cervixFirmness;
  if (d.cervixHeight) out.cervixHeight = d.cervixHeight;
  if (d.cervixOpenness) out.cervixOpenness = d.cervixOpenness;
  if (d.sex) out.sex = true;
  if (d.isFertile) out.isFertile = true;
  if (d.isPeak) out.isPeak = true;
  const note = d.other.slice(0, NOTE_MAX);
  if (note.trim()) out.other = note.trim();
  return out;
}

/** Comparable fingerprint of a draft; an unparseable temperature always counts as a change. */
export function draftKey(d) {
  const entry = JSON.stringify(buildEntry(d));
  return parseTemp(d.temp).valid ? entry : `${entry}|${d.temp}`;
}
