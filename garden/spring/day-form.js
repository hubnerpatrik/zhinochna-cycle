// garden/spring/day-form.js — the day page's form: six sections of settings rows.
// ─────────────────────────────────────────────
// Row = label on the left, controls on the right, a hairline under it; the row holding focus
// gets a teal brush behind its label and a ▶ marker. Native controls in the prototype's look:
// <select>, checkbox, aria-pressed toggle buttons, the Yes/No switch, the painted time picker. The form never owns the
// data: it reads the draft on sync() and reports edits through env.set(field, value).

import { t } from '../../i18n.js';
import { createBrushStroke, createSkewTag } from './atl.js';
import { NOTE_MAX, parseTemp } from './day-draft.js';
import { h, nextId } from './day-dom.js';
import { REDUCED, SPRING_SNAP, animateTo, prefersReducedMotion, setTo } from './motion.js';
import { createTimePicker } from './time-picker.js';

const FACTOR_NONE = '__none';
const FACTORS = [
  [FACTOR_NONE, '—'], ['alcohol', 'Alcohol'], ['travel', 'Travel'], ['stress', 'Stress'], ['medication', 'Medication'],
  ['illness', 'Illness'], ['restlessSleep', 'Restless sleep'], ['newThermometer', 'New thermometer'],
  ['physicalActivity', 'Physical activity'], ['other', 'Other'],
];
const BLEEDING = [['none', 'None'], ['spotting', 'Spotting'], ['menstruation', 'Period']];
const INTENSITY = [['heavy', 'Heavy'], ['medium', 'Medium'], ['light', 'Light'], ['spotting', 'Spotting']];
const SENSATION = [['dry', 'Dry'], ['moist', 'Moist'], ['wet', 'Wet']];
const CONSISTENCY = [['creamy', 'Creamy'], ['slightlyStretchy', 'Slightly stretchy'], ['stretchy', 'Stretchy']];
const COLOR = [['white', 'White'], ['whiteTranslucent', 'White-translucent'], ['translucent', 'Translucent'], ['other', 'Other']];
const FIRMNESS = [['hard', 'Hard'], ['soft', 'Soft']];
const HEIGHT = [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']];
const OPENNESS = [['closed', 'Closed'], ['medium', 'Medium'], ['open', 'Open']];

/* ── Entrance motion shared with the page ─────────────────────────────── */

/** Row slide-in (opacity + x −28 → 0); under reduced motion a plain fade. */
export function slideIn(el, delay = 0) {
  if (prefersReducedMotion()) {
    setTo(el, { opacity: 0 });
    animateTo(el, { opacity: 1 }, REDUCED);
    return;
  }
  setTo(el, { opacity: 0, x: -28 });
  animateTo(el, { opacity: 1, x: 0 }, SPRING_SNAP, { delay });
}

/** Holds a row in its closed pose until slideIn() runs. */
export function holdClosed(el) {
  setTo(el, prefersReducedMotion() ? { opacity: 0 } : { opacity: 0, x: -28 });
}

/* ── Rows ─────────────────────────────────────────────────────────────── */

function labelClass(compact, tall) {
  return `gs-day-label${compact ? ' gs-day-label--compact' : ''}${tall ? ' gs-day-label--tall' : ''}`;
}

/** One settings row; `add()` puts content in front of the hairline. */
function createRow(env, seed = 0) {
  const { compact } = env;
  const el = h('div', `gs-day-row${compact ? ' gs-day-row--compact' : ''}`);
  const brush = createBrushStroke({ color: 'var(--g-teal)', active: false, variant: seed % 3, className: 'gs-day-row-brush' });
  const marker = h('span', 'gs-day-row-marker', { 'aria-hidden': 'true' }, '▶');
  const rule = h('span', 'gs-day-row-rule', { 'aria-hidden': 'true' });
  el.append(brush.el, marker, rule);
  el.addEventListener('focusin', () => {
    marker.classList.add('is-active');
    brush.update({ active: true });
  });
  el.addEventListener('focusout', event => {
    if (event.relatedTarget && el.contains(event.relatedTarget)) return;
    marker.classList.remove('is-active');
    brush.update({ active: false });
  });
  return { el, add: (...nodes) => nodes.forEach(node => el.insertBefore(node, rule)) };
}

/** A segmented toggle group (aria-pressed buttons). */
function createChoice(env, { legend, field, options, clearable, seed, context }) {
  const row = createRow(env, seed);
  const id = nextId('gs-day-legend');
  const group = h('div', 'gs-day-toggles', { role: 'group', 'aria-labelledby': id });
  const buttons = options.map(([value, label]) => {
    const marker = h('span', 'gs-day-cell-marker', { 'aria-hidden': 'true', hidden: true }, '▶');
    const button = h('button', 'gs-day-cell g-focus', { type: 'button', 'aria-pressed': 'false', 'data-state': 'off' }, [marker, t(label, context)]);
    button.addEventListener('click', () => {
      if (env.getDraft()[field] === value) {
        if (clearable) env.set(field, '');
        return;
      }
      env.set(field, value);
    });
    return { value, button, marker };
  });
  group.append(...buttons.map(b => b.button));
  row.add(h('fieldset', 'gs-day-fieldset', null, [h('legend', labelClass(env.compact), { id }, t(legend)), group]));
  return {
    row,
    sync(draft) {
      buttons.forEach(({ value, button, marker }) => {
        const on = draft[field] === value;
        button.setAttribute('aria-pressed', on ? 'true' : 'false');
        button.dataset.state = on ? 'on' : 'off';
        marker.hidden = !on;
      });
    },
  };
}

/** A checkbox cell inside the "Properties" row. */
function createCheckCell(env, { label, field }) {
  const id = nextId('gs-day-check');
  const input = h('input', 'gs-day-checkbox g-focus', { type: 'checkbox', id });
  const text = h('label', 'gs-day-check-label', { for: id }, t(label));
  const el = h('div', 'gs-day-check', null, [input, text]);
  input.addEventListener('change', () => env.set(field, input.checked));
  return {
    el,
    sync(draft) {
      input.checked = draft[field] === true;
      el.classList.toggle('is-on', input.checked);
    },
  };
}

/** The Yes/No switch row. */
function createSwitchRow(env, { label, field, seed }) {
  const row = createRow(env, seed);
  const id = nextId('gs-day-switch');
  const input = h('input', 'gs-day-switch-input g-focus', { type: 'checkbox', role: 'switch', id });
  const thumb = h('span', 'gs-day-switch-thumb', { 'aria-hidden': 'true' });
  const noMarker = h('span', 'gs-day-switch-marker', null, '▶');
  const yesMarker = h('span', 'gs-day-switch-marker', null, '▶');
  const no = h('span', 'gs-day-switch-half', null, [noMarker, t('No')]);
  const yes = h('span', 'gs-day-switch-half', null, [yesMarker, t('Yes')]);
  const labels = h('span', 'gs-day-switch-labels', { 'aria-hidden': 'true' }, [no, yes]);
  input.addEventListener('change', () => env.set(field, input.checked));
  row.add(
    h('label', `${labelClass(env.compact)} gs-day-label--pointer`, { for: id }, t(label)),
    h('div', 'gs-day-switch', null, [input, thumb, labels]),
  );
  return {
    row,
    sync(draft) {
      const on = draft[field] === true;
      input.checked = on;
      no.classList.toggle('is-on', !on);
      yes.classList.toggle('is-on', on);
      noMarker.hidden = on;
      yesMarker.hidden = !on;
    },
  };
}

/** A labelled single-line text field (the "Other …" follow-ups). */
function createTextField(env, { label, field, seed }) {
  const row = createRow(env, seed);
  const id = nextId('gs-day-text');
  const input = h('input', 'gs-day-line-input g-focus', { id, type: 'text', lang: 'en', maxlength: NOTE_MAX, autocomplete: 'off' });
  input.addEventListener('input', () => env.set(field, input.value));
  row.add(h('label', labelClass(env.compact), { for: id }, t(label)), input);
  return { row, sync(draft) { if (input.value !== draft[field]) input.value = draft[field]; } };
}

/* ── Sections ─────────────────────────────────────────────────────────── */

function createSection(env, { numeral, title }) {
  const id = nextId('gs-day-section');
  const el = h('section', 'gs-day-section', { 'aria-labelledby': id });
  const bar = h('div', `gs-day-bar${env.compact ? ' gs-day-bar--compact' : ''}`, null, [
    h('span', 'gs-day-bar-numeral', { 'aria-hidden': 'true' }, numeral),
    h('span', 'gs-day-bar-divider', { 'aria-hidden': 'true' }),
    h('h3', 'gs-day-bar-title', { id, 'aria-label': t(title) }, t(title)),
  ]);
  el.append(bar);
  return { el, bar, rows: [] };
}

/**
 * Builds the form body. env = { compact, getDraft(), set(field, value) }.
 * Returns { sections: [{ el, bar, rows: [element] }], sync(draft) }.
 */
export function createDayForm(env) {
  const synced = []; // every control with a sync(draft)
  const sections = [];
  const addStatic = (section, control) => {
    section.el.append(control.row.el);
    section.rows.push(control.row.el);
    synced.push(control);
    return control;
  };

  /* I Temperature */
  const s1 = createSection(env, { numeral: 'I', title: 'Temperature' });
  const tempRow = createRow(env, 0);
  const tempId = nextId('gs-day-temp');
  const tempErrorId = nextId('gs-day-temp-error');
  const tempInput = h('input', 'gs-day-temp-input g-focus', { id: tempId, type: 'text', inputmode: 'decimal', lang: 'en', autocomplete: 'off' });
  const bang = h('span', 'gs-day-temp-bang', { 'aria-hidden': 'true', hidden: true }, createSkewTag({ text: '!', tone: 'crimson' }).el);
  const tempError = h('p', 'gs-day-temp-error', { id: tempErrorId, hidden: true }, t('Temperature must be 34–43 °C, with at most two decimals.'));
  tempInput.addEventListener('input', () => env.set('temp', tempInput.value));
  tempRow.add(
    h('label', labelClass(env.compact, true), { for: tempId }, t('Temperature (°C)')),
    h('div', 'gs-day-temp', null, [tempInput, h('span', 'gs-day-temp-unit', { 'aria-hidden': 'true' }, '°C'), bang]),
    tempError,
  );
  s1.el.append(tempRow.el);
  s1.rows.push(tempRow.el);
  synced.push({
    sync(draft) {
      if (tempInput.value !== draft.temp) tempInput.value = draft.temp;
      const valid = parseTemp(draft.temp).valid;
      tempInput.classList.toggle('is-invalid', !valid);
      if (valid) { tempInput.removeAttribute('aria-invalid'); tempInput.removeAttribute('aria-describedby'); }
      else { tempInput.setAttribute('aria-invalid', 'true'); tempInput.setAttribute('aria-describedby', tempErrorId); }
      bang.hidden = valid;
      tempError.hidden = valid;
    },
  });

  const timeRow = createRow(env, 1);
  const timeId = nextId('gs-day-time');
  const time = createTimePicker({ id: timeId, label: t('Measured at'), onChange: value => env.set('measurementTime', value) });
  timeRow.add(h('label', labelClass(env.compact), { for: timeId }, t('Measured at')), time.el);
  s1.el.append(timeRow.el);
  s1.rows.push(timeRow.el);
  synced.push({ sync(draft) { time.set(draft.measurementTime); } });

  const factorRow = createRow(env, 2);
  const factorId = nextId('gs-day-factor');
  const select = h('select', 'gs-day-line-input gs-day-select g-focus', { id: factorId },
    FACTORS.map(([value, label]) => h('option', null, { value }, t(label))));
  select.addEventListener('change', () => env.set('tempFactors', select.value === FACTOR_NONE ? '' : select.value));
  factorRow.add(h('label', labelClass(env.compact), { for: factorId }, t('Disturbing factors')), select);
  s1.el.append(factorRow.el);
  s1.rows.push(factorRow.el);
  synced.push({ sync(draft) { select.value = draft.tempFactors || FACTOR_NONE; } });

  const factorOther = createTextField(env, { label: 'Other factor', field: 'tempFactorsOther', seed: 3 });
  sections.push(s1);

  /* II Bleeding */
  const s2 = createSection(env, { numeral: 'II', title: 'Bleeding' });
  addStatic(s2, createChoice(env, {
    legend: 'Bleeding', field: 'bleeding', options: BLEEDING, clearable: false, seed: 1,
  }));
  const intensity = createChoice(env, { legend: 'Intensity', field: 'bleedingIntensity', options: INTENSITY, clearable: true, seed: 2 });
  sections.push(s2);

  /* III Mucus */
  const s3 = createSection(env, { numeral: 'III', title: 'Mucus' });
  addStatic(s3, createChoice(env, { legend: 'Sensation', field: 'sensation', options: SENSATION, clearable: true, seed: 0 }));
  const propsRow = createRow(env, 1);
  const checks = [
    createCheckCell(env, { label: 'Stretchy', field: 'stretch' }),
    createCheckCell(env, { label: 'Visible', field: 'visible' }),
    createCheckCell(env, { label: 'Sediment', field: 'sediment' }),
  ];
  propsRow.add(h('fieldset', 'gs-day-fieldset', null, [
    h('legend', labelClass(env.compact), null, t('Properties')),
    h('div', 'gs-day-checks', null, checks.map(c => c.el)),
  ]));
  s3.el.append(propsRow.el);
  s3.rows.push(propsRow.el);
  synced.push(...checks);
  addStatic(s3, createChoice(env, { legend: 'Consistency', field: 'consistency', options: CONSISTENCY, clearable: true, seed: 2 }));
  addStatic(s3, createChoice(env, { legend: 'Colour', field: 'color', options: COLOR, clearable: true, seed: 0 }));
  const colorOther = createTextField(env, { label: 'Other colour', field: 'colorOther', seed: 1 });
  sections.push(s3);

  /* IV Cervix */
  const s4 = createSection(env, { numeral: 'IV', title: 'Cervix' });
  addStatic(s4, createChoice(env, { legend: 'Firmness', field: 'cervixFirmness', options: FIRMNESS, clearable: true, seed: 1, context: 'cervix' }));
  addStatic(s4, createChoice(env, { legend: 'Height', field: 'cervixHeight', options: HEIGHT, clearable: true, seed: 2, context: 'cervix' }));
  addStatic(s4, createChoice(env, { legend: 'Openness', field: 'cervixOpenness', options: OPENNESS, clearable: true, seed: 0, context: 'cervix' }));
  sections.push(s4);

  /* V Marked by hand */
  const s5 = createSection(env, { numeral: 'V', title: 'Marked by hand' });
  addStatic(s5, createSwitchRow(env, { label: 'Fertile day (marked by me)', field: 'isFertile', seed: 2 }));
  addStatic(s5, createSwitchRow(env, { label: 'Peak day', field: 'isPeak', seed: 0 }));
  addStatic(s5, createSwitchRow(env, { label: 'Intercourse', field: 'sex', seed: 1 }));
  sections.push(s5);

  /* VI Note */
  const s6 = createSection(env, { numeral: 'VI', title: 'Note' });
  const noteRow = createRow(env, 2);
  const noteId = nextId('gs-day-note');
  const noteCountId = nextId('gs-day-note-count');
  const note = h('textarea', 'gs-day-note g-focus', { id: noteId, lang: 'en', maxlength: NOTE_MAX, rows: 4, 'aria-describedby': noteCountId });
  const noteCount = h('p', 'gs-day-note-count', { id: noteCountId });
  note.addEventListener('input', () => env.set('other', note.value.slice(0, NOTE_MAX)));
  noteRow.add(h('label', labelClass(env.compact), { for: noteId }, t('Note')), note, noteCount);
  s6.el.append(noteRow.el);
  s6.rows.push(noteRow.el);
  synced.push({
    sync(draft) {
      if (note.value !== draft.other) note.value = draft.other;
      noteCount.textContent = `${draft.other.length}/${NOTE_MAX}`;
    },
  });
  sections.push(s6);

  /* Conditional follow-up rows: mounted at the end of their section, sliding in when they appear. */
  const conditional = [
    { control: factorOther, section: s1, when: d => d.tempFactors === 'other' },
    { control: intensity, section: s2, when: d => d.bleeding === 'menstruation' },
    { control: colorOther, section: s3, when: d => d.color === 'other' },
  ];

  function sync(draft) {
    synced.forEach(c => c.sync(draft));
    conditional.forEach(({ control, section, when }) => {
      const show = when(draft);
      const mounted = control.row.el.isConnected;
      if (show && !mounted) {
        section.el.append(control.row.el);
        slideIn(control.row.el);
      } else if (!show && mounted) {
        control.row.el.remove();
      }
      if (show) control.sync(draft);
    });
  }

  return { sections, sync };
}
