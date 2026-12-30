// garden/spring/day-form.js — the day page's form: five sections of settings rows.
// ─────────────────────────────────────────────
// Row = label on the left, controls on the right, a hairline under it; the row under the pointer
// gets a faded teal swathe behind its label, the row holding focus the full swathe, its hairline lit
// in ink and a ▶ marker (garden/spring/underline.js). Native controls in the prototype's look:
// <select>, checkbox, aria-pressed toggle buttons, the Yes/No switch, the painted time picker. The form never owns the
// data: it reads the draft on sync() and reports edits through env.set(field, value).

import { t } from '../../i18n.js';
import { createSkewTag } from './atl.js';
import { createUnderline, underlineState } from './underline.js';
import { TEMP_FACTORS, getTimeAdjustment } from '../../core.js';
import { BLEEDING_LABELS } from '../../ui/bleeding-icons.js';
import { OBSERVATION_LABELS } from '../../ui/observation-labels.js';
import { NOTE_MAX, bleedingForIntensity, formatTempText, parseTemp, stepTemp } from './day-draft.js';
import { h, nextId } from './day-dom.js';
import { REDUCED, SPRING_SNAP, animateTo, prefersReducedMotion, setTo } from './motion.js';
import { createTimePicker } from './time-picker.js';
import { DAY_SECTIONS } from './day-sections.js';
import { haptic } from './haptics.js';
import { createWheelStepper } from '../../ui/wheel-step.js';

const FACTOR_NONE = '__none';
// Options come from the shared label lists (classic day info, exports), so a new value in the
// data model shows up in both looks. `[value, English label]`, empty "none" left out.
const optionsOf = labels => Object.entries(labels).filter(([value]) => value !== '');
const FACTORS = [[FACTOR_NONE, 'None'], ...optionsOf(TEMP_FACTORS)];
const INTENSITY = optionsOf(BLEEDING_LABELS);
const SENSATION = optionsOf(OBSERVATION_LABELS.sensation);
const CONSISTENCY = optionsOf(OBSERVATION_LABELS.consistency);
const COLOR = optionsOf(OBSERVATION_LABELS.color);
const FIRMNESS = optionsOf(OBSERVATION_LABELS.cervixFirmness);
const HEIGHT = optionsOf(OBSERVATION_LABELS.cervixHeight);
const OPENNESS = optionsOf(OBSERVATION_LABELS.cervixOpenness);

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
  const brush = createUnderline({ kind: 'row', color: 'var(--g-teal)', seed, className: 'gs-day-row-brush' });
  const marker = h('span', 'gs-day-row-marker', { 'aria-hidden': 'true' }, '▶');
  const rule = h('span', 'gs-day-row-rule', { 'aria-hidden': 'true' });
  el.append(brush.el, marker, rule);
  // Pointer over the row: its hairline lights in ink; focus inside it: the swathe and the ▶ marker too.
  const flags = { focused: false, hovered: false };
  const paint = () => brush.update({ state: underlineState(flags) });
  el.addEventListener('focusin', () => {
    flags.focused = true;
    marker.classList.add('is-active');
    paint();
  });
  el.addEventListener('focusout', event => {
    if (event.relatedTarget && el.contains(event.relatedTarget)) return;
    flags.focused = false;
    marker.classList.remove('is-active');
    paint();
  });
  el.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') { flags.hovered = true; paint(); } });
  el.addEventListener('pointerleave', () => { flags.hovered = false; paint(); });
  return { el, add: (...nodes) => nodes.forEach(node => el.insertBefore(node, rule)) };
}

/** A segmented toggle group (aria-pressed buttons). */
function createChoice(env, { legend, field, options, clearable, seed, context, pick = value => env.set(field, value) }) {
  const row = createRow(env, seed);
  const id = nextId('gs-day-legend');
  const group = h('div', 'gs-day-toggles', { role: 'group', 'aria-labelledby': id });
  const buttons = options.map(([value, label]) => {
    const marker = h('span', 'gs-day-cell-marker', { 'aria-hidden': 'true', hidden: true });
    const button = h('button', 'gs-day-cell g-focus', { type: 'button', 'aria-pressed': 'false', 'data-state': 'off' }, [marker, t(label, context)]);
    button.addEventListener('click', () => {
      if (env.getDraft()[field] === value) {
        if (!clearable) return;
        haptic('toggle');
        pick('');
        return;
      }
      haptic('toggle');
      pick(value);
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
  input.addEventListener('change', () => { haptic('toggle'); env.set(field, input.checked); });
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

/** The measurement time picker with the shift against the map's usual time (classic hint). */
function createTimeField(env) {
  const row = createRow(env, 2);
  const id = nextId('gs-day-time');
  const time = createTimePicker({ id, label: t('Measurement time'), onChange: value => env.set('measurementTime', value) });
  const hint = h('p', 'gs-day-hint', { 'aria-live': 'polite' });
  row.add(h('label', labelClass(env.compact), { for: id }, t('Measurement time')), time.el, hint);
  return {
    row,
    sync(draft) {
      time.set(draft.measurementTime);
      const adjustment = draft.measurementTime ? getTimeAdjustment(draft.measurementTime, env.usualTime?.()) : 0;
      const text = adjustment ? t(`≈ ${adjustment > 0 ? '+' : ''}${adjustment.toFixed(2)} °C vs usual time`) : '';
      if (hint.textContent !== text) hint.textContent = text;
      hint.hidden = !text;
    },
  };
}

/** A labelled single-line text field (the "Other …" follow-ups). */
function createTextField(env, { label, field, seed }) {
  const row = createRow(env, seed);
  const id = nextId('gs-day-text');
  const input = h('input', 'gs-day-line-input g-focus', { id, type: 'text', lang: 'en', maxlength: NOTE_MAX, autocomplete: 'off', enterkeyhint: 'done' });
  input.addEventListener('input', () => env.set(field, input.value));
  row.add(h('label', labelClass(env.compact), { for: id }, t(label)), input);
  return { row, sync(draft) { if (input.value !== draft[field]) input.value = draft[field]; } };
}

/** A labelled drop-down row (painted by the stage's select menus). */
function createSelectRow(env, { label, field, options, seed, none = '' }) {
  const row = createRow(env, seed);
  const id = nextId('gs-day-select');
  const select = h('select', 'gs-day-line-input gs-day-select g-focus', { id },
    options.map(([value, text]) => h('option', null, { value: value || none }, t(text))));
  select.addEventListener('change', () => env.set(field, select.value === none ? '' : select.value));
  row.add(h('label', labelClass(env.compact), { for: id }, t(label)), select);
  return { row, sync(draft) { select.value = draft[field] || none; } };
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
 * Builds the form body. env = { compact, getDraft(), set(field, value), usualTime() }.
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
  const s1 = createSection(env, DAY_SECTIONS[0]);
  const tempRow = createRow(env, 0);
  const tempId = nextId('gs-day-temp');
  const tempErrorId = nextId('gs-day-temp-error');
  const tempInput = h('input', 'gs-day-temp-input g-focus', { id: tempId, type: 'text', inputmode: 'decimal', lang: 'en', autocomplete: 'off', enterkeyhint: 'done' });
  const bang = h('span', 'gs-day-temp-bang', { 'aria-hidden': 'true', hidden: true }, createSkewTag({ text: '!', tone: 'crimson' }).el);
  const tempError = h('p', 'gs-day-temp-error', { id: tempErrorId, hidden: true }, t('Temperature must be 36–43 °C, with at most two decimals.'));
  tempInput.addEventListener('input', () => env.set('temp', tempInput.value));
  // Stepping: − / + by 0.05 °C, ↑/↓ by 0.01 (Shift: 0.1), the wheel over the focused field by 0.01.
  // An empty field starts at the map's last reading, so a typical morning is one or two taps.
  const stepBy = delta => {
    const next = stepTemp(tempInput.value, delta, env.lastTemp?.());
    tempInput.value = next;
    env.set('temp', next);
  };
  const stepButton = (delta, glyph, label) => {
    const button = h('button', 'gs-day-temp-step g-focus', { type: 'button', 'aria-label': t(label), 'aria-controls': tempId }, h('span', null, { 'aria-hidden': 'true' }, glyph));
    button.addEventListener('click', () => { haptic('tick'); stepBy(delta); });
    return button;
  };
  tempInput.addEventListener('keydown', event => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    stepBy((event.key === 'ArrowUp' ? 1 : -1) * (event.shiftKey ? 0.1 : 0.01));
  });
  const wheelStep = createWheelStepper();
  tempInput.addEventListener('wheel', event => {
    if (document.activeElement !== tempInput) return;
    event.preventDefault();
    const step = wheelStep(event.deltaY, event.deltaMode);
    if (step) stepBy(step > 0 ? -0.01 : 0.01);
  }, { passive: false });
  // Leaving the field writes the value with two decimals ("36,7" → "36.70").
  tempInput.addEventListener('change', () => {
    const tidy = formatTempText(tempInput.value);
    if (tidy !== tempInput.value) { tempInput.value = tidy; env.set('temp', tidy); }
  });
  tempRow.add(
    h('label', labelClass(env.compact, true), { for: tempId }, t('Temperature (°C)')),
    h('div', 'gs-day-temp', null, [
      tempInput, h('span', 'gs-day-temp-unit', { 'aria-hidden': 'true' }, '°C'),
      h('span', 'gs-day-temp-steps', null, [stepButton(-0.05, '−', 'Lower by 0.05 °C'), stepButton(0.05, '+', 'Raise by 0.05 °C')]),
      bang,
    ]),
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

  // Like the classic editor: the map's usual measurement time applies unless "Different
  // measurement time" is switched on; only then the time picker slides in under the switch.
  const timeSwitch = createSwitchRow(env, { label: 'Different measurement time', field: 'timeDifferent', seed: 1 });
  addStatic(s1, timeSwitch);
  const timeControl = createTimeField(env);
  addStatic(s1, createSelectRow(env, { label: 'Influence factors', field: 'tempFactors', options: FACTORS, seed: 2, none: FACTOR_NONE }));
  const factorOther = createTextField(env, { label: 'Other influence factor', field: 'tempFactorsOther', seed: 3 });
  sections.push(s1);

  /* II Period: the intensity decides the kind of bleeding, as in the classic Period editor */
  const s2 = createSection(env, DAY_SECTIONS[1]);
  addStatic(s2, createChoice(env, {
    legend: 'Period intensity', field: 'bleedingIntensity', options: INTENSITY, clearable: true, seed: 1,
    pick: value => { env.set('bleeding', bleedingForIntensity(value)); env.set('bleedingIntensity', value); },
  }));
  addStatic(s2, createSwitchRow(env, { label: 'Clots', field: 'sediment', seed: 2 }));
  sections.push(s2);

  /* III Mucus */
  const s3 = createSection(env, DAY_SECTIONS[2]);
  addStatic(s3, createChoice(env, { legend: 'Sensation', field: 'sensation', options: SENSATION, clearable: true, seed: 0 }));
  addStatic(s3, createSwitchRow(env, { label: 'Slippery when wiping?', field: 'stretch', seed: 1 }));
  addStatic(s3, createSwitchRow(env, { label: 'Presence of discharge?', field: 'visible', seed: 2 }));
  addStatic(s3, createChoice(env, { legend: 'Consistency', field: 'consistency', options: CONSISTENCY, clearable: true, seed: 2 }));
  addStatic(s3, createChoice(env, { legend: 'Color', field: 'color', options: COLOR, clearable: true, seed: 0 }));
  const colorOther = createTextField(env, { label: 'Describe color', field: 'colorOther', seed: 1 });
  sections.push(s3);

  /* IV Cervix */
  const s4 = createSection(env, DAY_SECTIONS[3]);
  addStatic(s4, createChoice(env, { legend: 'Firmness', field: 'cervixFirmness', options: FIRMNESS, clearable: true, seed: 1 }));
  addStatic(s4, createChoice(env, { legend: 'Openness', field: 'cervixOpenness', options: OPENNESS, clearable: true, seed: 0, context: 'cervix' }));
  addStatic(s4, createChoice(env, { legend: 'Height', field: 'cervixHeight', options: HEIGHT, clearable: true, seed: 2 }));
  sections.push(s4);

  /* Hand-set marks (STM jump control, fertile days) and the BBT, mucus and cervix markers are set on
     the chart only (Markers, Fertile range), never on the day page (Patrik, 2026-12-23). */

  /* V Other */
  const s5 = createSection(env, DAY_SECTIONS[4]);
  addStatic(s5, createSwitchRow(env, { label: 'Sex', field: 'sex', seed: 1 }));
  const noteRow = createRow(env, 2);
  const noteId = nextId('gs-day-note');
  const noteCountId = nextId('gs-day-note-count');
  const note = h('textarea', 'gs-day-note g-focus', { id: noteId, lang: 'en', maxlength: NOTE_MAX, rows: 4, 'aria-describedby': noteCountId });
  const noteCount = h('p', 'gs-day-note-count', { id: noteCountId });
  note.addEventListener('input', () => env.set('other', note.value.slice(0, NOTE_MAX)));
  noteRow.add(h('label', labelClass(env.compact), { for: noteId }, t('Additional symptoms')), note, noteCount);
  s5.el.append(noteRow.el);
  s5.rows.push(noteRow.el);
  synced.push({
    sync(draft) {
      if (note.value !== draft.other) note.value = draft.other;
      noteCount.textContent = `${draft.other.length}/${NOTE_MAX}`;
    },
  });
  sections.push(s5);

  /* Conditional follow-up rows: mounted at the end of their section, sliding in when they appear. */
  const conditional = [
    { control: timeControl, section: s1, after: timeSwitch.row.el, when: d => d.timeDifferent },
    { control: factorOther, section: s1, when: d => d.tempFactors === 'other' },
    { control: colorOther, section: s3, when: d => d.color === 'other' },
  ];

  function sync(draft) {
    synced.forEach(c => c.sync(draft));
    conditional.forEach(({ control, section, after, when }) => {
      const show = when(draft);
      const mounted = control.row.el.isConnected;
      if (show && !mounted) {
        if (after) after.after(control.row.el);
        else section.el.append(control.row.el);
        slideIn(control.row.el);
      } else if (!show && mounted) {
        control.row.el.remove();
      }
      if (show) control.sync(draft);
    });
  }

  return { sections, sync };
}
