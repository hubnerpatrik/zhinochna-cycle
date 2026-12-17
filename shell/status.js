// shell/status.js — the factual status chip of Variant D: "cycle 07 · day 014".
// ─────────────────────────────────────────────
// Pure: reads the cycle model only. It never counts down and never judges a day.

import { cycleModel } from '../cycle-model.js';
import { t } from '../i18n.js';
import { escapeHtml } from '../views/view-utils.js';

/** The cycle number and cycle day for a day key, or null before the first recorded cycle start. */
export function cycleStatus({ entries = {}, fertileRange = null, key } = {}) {
  if (!key) return null;
  const model = cycleModel({ entries, fertileRange });
  const day = model.cycleDay(key);
  if (day == null) return null;
  return { cycle: Number(model.cycleId(key).slice('cycle-'.length)), day };
}

/** Splits a number into dimmed padding zeros and its significant digits ("07" → "0" + "7"). */
export function paddedNumeral(value, digits) {
  const text = String(value);
  return { pad: '0'.repeat(Math.max(0, digits - text.length)), digits: text };
}

const numeral = (value, digits) => {
  const { pad, digits: significant } = paddedNumeral(value, digits);
  const padding = pad ? `<span class="d-pad" aria-hidden="true">${pad}</span>` : '';
  return `<span class="d-num">${padding}${escapeHtml(significant)}</span>`;
};

/** The chip's inner markup; empty when there is no status to state. */
export function statusChipMarkup(status) {
  if (!status) return '';
  return `<span class="d-cap">${escapeHtml(t('cycle', 'status'))}</span>${numeral(status.cycle, 2)}`
    + `<span class="d-cap">· ${escapeHtml(t('day', 'status'))}</span>${numeral(status.day, 3)}`;
}
