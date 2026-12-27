// garden/chart/chart-facts.js — the chart's read-out of one day as short translated phrases.
// ─────────────────────────────────────────────
// Lists everything the day editor records (bleeding, mucus, cervix, markers, hand-set marks,
// other), in the classic Day Info order, so the chart shows the same as the classic app.
// Pure: no DOM, no store.

import { t, getLocale } from '../../i18n.js';
import { BLEEDING_LABELS } from '../../ui/bleeding-icons.js';
import { OBSERVATION_LABELS } from '../../ui/observation-labels.js';

const SCALES = [
  ['sensation', 'Sensation'], ['stretch', 'Slippery'], ['visible', 'Discharge'],
  ['consistency', 'Consistency'], ['color', 'Color'],
  ['cervixFirmness', 'Firmness'], ['cervixHeight', 'Height'], ['cervixOpenness', 'Openness'],
];
const MARKERS = [['bbt', 'BBT Marker'], ['mucus', 'Mucus Marker'], ['cervix', 'Cervix Marker']];

/** The facts of a day: `entry` is the stored record, `column` its chart column (markers, fertile mark). */
export function dayFacts(entry = {}, column = {}) {
  const facts = [];
  if (entry.bleeding === 'menstruation') {
    const intensity = BLEEDING_LABELS[entry.bleedingIntensity];
    facts.push([t('Period'), intensity && t(intensity).toLocaleLowerCase(getLocale())].filter(Boolean).join(' · '));
  }
  if (entry.bleeding === 'spotting') facts.push(t('Spotting'));
  if (entry.sediment === true) facts.push(t('Clots'));
  for (const [field, label] of SCALES) {
    const value = entry[field];
    if (value === true) facts.push(t(label));
    if (typeof value !== 'string' || !value) continue;
    const name = OBSERVATION_LABELS[field]?.[value];
    if (!name) continue;
    const detail = field === 'color' && value === 'other' && entry.colorOther?.trim() ? ` (${entry.colorOther.trim()})` : '';
    facts.push(`${t(label)}: ${t(name, field === 'cervixOpenness' ? 'cervix' : undefined)}${detail}`);
  }
  for (const [type, label] of MARKERS) {
    const value = column?.markers?.[type]?.value;
    if (value) facts.push(`${t(label)} ${value}`);
  }
  if (entry.isPeak === true) facts.push(t('Jump control of STM'));
  if (column?.isFertile) facts.push(t('Fertile day'));
  if (entry.sex === true) facts.push(t('Sex'));
  if (entry.other?.trim()) facts.push(`${t('Additional symptoms')}: ${entry.other.trim()}`);
  return facts;
}
