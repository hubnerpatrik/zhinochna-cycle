import test from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStorage } from './setup.js';

globalThis.localStorage = new MemoryStorage();
globalThis.requestAnimationFrame ??= () => 0; // the classic sheets toast "Saved"
globalThis.cancelAnimationFrame ??= () => {};
const { store, Store } = await import('../store.js');
const { setLanguage } = await import('../i18n.js');
const { TEMP_FACTORS } = await import('../core.js');
const model = await import('../garden/day-editor-model.js');
const { saveDayRow, dayEditorMarkup } = await import('../garden/day-editor.js');
const classic = await import('../ui/observation-modals.js');
const { toggleObservationChoice } = await import('../ui/modal-shared.js');
const { collectFertileDays } = await import('../ui/fertile-range-modal.js');

const KEY = '2026-12-15';
const clone = value => structuredClone(value);

/** A tiny document for the classic editor sheets: inputs by id, nothing rendered. */
function classicDocument(values = {}) {
  const elements = new Map();
  const element = id => {
    if (!elements.has(id)) {
      elements.set(id, {
        id, value: values[id] ?? '', checked: false, hidden: false, innerHTML: '',
        validity: {}, dataset: {},
        classList: { add() {}, remove() {}, contains: name => name === 'hidden', toggle() {} },
        reportValidity: () => true, setAttribute() {}, removeAttribute() {}, querySelector: () => null, querySelectorAll: () => [],
        focus() {}, addEventListener() {},
      });
    }
    return elements.get(id);
  };
  globalThis.document = {
    getElementById: element,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {},
    activeElement: null,
    body: {},
  };
  return element;
}

function freshStore(entry, { fertileRange } = {}) {
  store.reset();
  store.createMap('Day editor');
  if (entry) store.entries[KEY] = clone(entry);
  if (fertileRange) store.fertileRange = { ...fertileRange };
  store.selectedKey = KEY;
}

const saved = () => clone(new Store().getActiveMap().entries[KEY] ?? null);

test('every row of the day lists its pickers as segmented choices, never dropdowns', () => {
  setLanguage('en');
  assert.deepEqual(model.EDITOR_ROWS, ['temp', 'bleeding', 'mucus', 'cervix', 'sex', 'mark', 'note']);
  const kinds = new Set(model.EDITOR_ROWS.flatMap(row => model.rowPickers(row).map(picker => picker.kind)));
  assert.deepEqual([...kinds].sort(), ['choice', 'digits', 'text', 'time', 'toggle']);
  const picker = (row, field) => model.rowPickers(row).find(item => item.field === field);
  assert.deepEqual(picker('temp', 'tempFactors').options.map(option => option.value), Object.keys(TEMP_FACTORS));
  assert.deepEqual(picker('bleeding', 'bleedingIntensity').options.map(option => option.value), ['heavy', 'medium', 'light', 'spotting']);
  assert.deepEqual(picker('mucus', 'sensation').options.map(option => option.value), ['dry', 'moist', 'wet']);
  assert.deepEqual(picker('mucus', 'consistency').options.map(option => option.value), ['creamy', 'slightlyStretchy', 'stretchy']);
  assert.deepEqual(picker('mucus', 'color').options.map(option => option.value), ['white', 'whiteTranslucent', 'translucent', 'other']);
  assert.deepEqual(picker('cervix', 'cervixHeight').options.map(option => option.value), ['low', 'medium', 'high']);
  assert.deepEqual(picker('cervix', 'cervixFirmness').options.map(option => option.value), ['hard', 'soft']);
  assert.deepEqual(picker('cervix', 'cervixOpenness').options.map(option => option.value), ['closed', 'medium', 'open']);
  assert.equal(picker('mucus', 'stretch').kind, 'toggle');
  assert.equal(picker('bleeding', 'sediment').kind, 'toggle');
  assert.equal(picker('sex', 'sex').kind, 'toggle');
  assert.equal(picker('mark', 'mark').kind, 'toggle');
  assert.equal(picker('note', 'other').kind, 'text');
  assert.equal(picker('temp', 'temp').kind, 'digits');
  assert.equal(picker('temp', 'measurementTime').kind, 'time');
  assert.ok(model.EDITOR_ROWS.every(row => model.rowPickers(row).every(item => item.label)), 'every picker is labelled');
});

test('the rows of a recorded day read like the petal: temperature with time and factor, sex, the user mark', () => {
  setLanguage('cs');
  const rows = model.editorRows({ temp: 36.55, measurementTime: '06:30', tempFactors: 'stress', sex: true, other: 'Málo spánku', isFertile: true },
    { usualMeasurementTime: '07:00', userMark: true });
  const value = id => rows.find(row => row.id === id);
  assert.deepEqual(rows.map(row => row.id), model.EDITOR_ROWS);
  assert.equal(value('temp').value, '36,55 °C · 06:30');
  assert.equal(value('temp').detail, 'Stres');
  assert.match(value('temp').adjusted, /07:00/);
  assert.equal(value('sex').value, 'Ano');
  assert.equal(value('mark').value, 'tvoje značka');
  assert.equal(value('note').value, 'Málo spánku');
  assert.equal(value('bleeding').muted, true);
  setLanguage('en');
});

test('temperature digits are typed one by one onto the 0.05 °C grid', () => {
  assert.equal(model.enterTemperatureDigits('', '3'), '3');
  assert.equal(model.enterTemperatureDigits('3', '36'), '36');
  assert.equal(model.enterTemperatureDigits('36', '36,5'), '365', 'separators are ignored');
  assert.equal(model.enterTemperatureDigits('365', '3657'), '3655', 'the last digit snaps down to 0 or 5');
  assert.equal(model.enterTemperatureDigits('365', '3658'), '3655');
  assert.equal(model.enterTemperatureDigits('365', '3654'), '3650');
  assert.equal(model.enterTemperatureDigits('3655', '36551'), '3655', 'four digits at most');
  assert.equal(model.enterTemperatureDigits('', 'a3b'), '3');

  assert.deepEqual(model.parseTemperatureDigits(''), { value: null, error: null });
  assert.deepEqual(model.parseTemperatureDigits('3'), { value: null, error: 'incomplete' });
  assert.deepEqual(model.parseTemperatureDigits('36'), { value: 36, error: null });
  assert.deepEqual(model.parseTemperatureDigits('365'), { value: 36.5, error: null });
  assert.deepEqual(model.parseTemperatureDigits('3655'), { value: 36.55, error: null });
  assert.deepEqual(model.parseTemperatureDigits('3595'), { value: null, error: 'range' });
  assert.deepEqual(model.parseTemperatureDigits('4305'), { value: null, error: 'range' });
  assert.deepEqual(model.parseTemperatureDigits('4300'), { value: 43, error: null });

  assert.equal(model.temperatureDigits(36.55), '3655');
  assert.equal(model.temperatureDigits(36.5), '3650');
  assert.equal(model.temperatureDigits(36.57), '3657', 'an older value off the grid is shown as stored');
  assert.equal(model.temperatureDigits(null), '');
  assert.deepEqual(model.temperatureSlots('365'), ['3', '6', '5', '']);
  assert.deepEqual(model.temperatureSlots(''), ['', '', '', '']);

  assert.equal(model.stepTemperatureDigits('3655', 1), '3660');
  assert.equal(model.stepTemperatureDigits('3655', -1), '3650');
  assert.equal(model.stepTemperatureDigits('3657', 1), '3660', 'an off-grid value steps onto the grid');
  assert.equal(model.stepTemperatureDigits('3657', -1), '3655');
  assert.equal(model.stepTemperatureDigits('', 1), '3650', 'an empty field starts at 36,50');
  assert.equal(model.stepTemperatureDigits('3600', -1), '3600', 'the range holds');
  assert.equal(model.stepTemperatureDigits('4300', 1), '4300');
});

test('choices toggle like the classic sheets: tapping the chosen one clears it; intensity sets the bleeding', () => {
  let draft = model.draftFor('bleeding', {});
  draft = model.choose(draft, 'bleeding', 'bleedingIntensity', 'medium');
  assert.equal(draft.bleeding, 'menstruation');
  draft = model.choose(draft, 'bleeding', 'bleedingIntensity', 'spotting');
  assert.equal(draft.bleeding, 'spotting');
  draft = model.choose(draft, 'bleeding', 'bleedingIntensity', 'spotting');
  assert.equal(draft.bleeding, undefined);
  assert.equal(draft.bleedingIntensity, undefined);
  draft = model.choose(draft, 'bleeding', 'sediment', true);
  assert.equal(draft.sediment, true);
  draft = model.choose(draft, 'bleeding', 'sediment', true);
  assert.equal(draft.sediment, undefined);
  let mucus = model.choose(model.draftFor('mucus', { color: 'white' }), 'mucus', 'color', 'other');
  assert.equal(mucus.color, 'other');
  mucus = model.choose(mucus, 'mucus', 'color', 'other');
  assert.equal(mucus.color, '', 'leaving "other" clears the colour like the classic checkbox');
  assert.equal(mucus.colorOther, '');
});

// The classic sheet and the in-place row, given the same answers, must store the same day.
const SCENARIOS = [
  {
    name: 'temperature with time and an influence factor',
    entry: { sensation: 'dry' },
    classic: () => {
      classicDocument({ tempInput: '36.55', tempFactorsInput: 'other', tempFactorsOtherInput: '  late night ', measurementTimeInput: '06:30' });
      classic.openModal([]);
      document.getElementById('tempInput').value = '36.55';
      document.getElementById('tempFactorsInput').value = 'other';
      document.getElementById('tempFactorsOtherInput').value = '  late night ';
      document.getElementById('measurementTimeInput').value = '06:30';
      store.modal.measurementTimeEnabled = true;
      classic.saveModal(() => {});
    },
    row: 'temp',
    edit: draft => ({ ...draft, digits: '3655', tempFactors: 'other', tempFactorsOther: '  late night ', measurementTimeEnabled: true, measurementTime: '06:30' }),
  },
  {
    name: 'temperature cleared, time back to the usual',
    entry: { temp: 36.4, measurementTime: '08:00', tempFactors: 'stress' },
    classic: () => {
      classicDocument();
      classic.openModal([]);
      document.getElementById('tempInput').value = '';
      document.getElementById('tempFactorsInput').value = 'stress';
      store.modal.measurementTimeEnabled = false;
      classic.saveModal(() => {});
    },
    row: 'temp',
    edit: draft => ({ ...draft, digits: '', measurementTimeEnabled: false }),
  },
  {
    name: 'bleeding intensity and clots',
    entry: { temp: 36.5 },
    classic: () => {
      classicDocument();
      classic.openBleedingModal();
      toggleObservationChoice('bleedingIntensity', 'heavy');
      store.modal.sediment = true;
      classic.saveBleedingModal(() => {});
    },
    row: 'bleeding',
    edit: draft => model.choose(model.choose(draft, 'bleeding', 'bleedingIntensity', 'heavy'), 'bleeding', 'sediment', true),
  },
  {
    name: 'mucus sensation, stretch, other colour',
    entry: { isPeak: true, consistency: 'creamy' },
    classic: () => {
      classicDocument();
      classic.openMucusModal();
      toggleObservationChoice('sensation', 'wet');
      store.modal.stretch = true;
      toggleObservationChoice('consistency', 'creamy');
      store.modal.color = 'other';
      store.modal.colorOther = 'yellowish';
      classic.saveMucusModal(() => {});
    },
    row: 'mucus',
    edit: draft => ({
      ...model.choose(model.choose(model.choose(model.choose(draft, 'mucus', 'sensation', 'wet'), 'mucus', 'stretch', true), 'mucus', 'consistency', 'creamy'), 'mucus', 'color', 'other'),
      colorOther: 'yellowish',
    }),
  },
  {
    name: 'cervix',
    entry: { cervixHeight: 'low' },
    classic: () => {
      classicDocument();
      classic.openCervixModal();
      toggleObservationChoice('cervixHeight', 'high');
      toggleObservationChoice('cervixFirmness', 'soft');
      classic.saveCervixModal(() => {});
    },
    row: 'cervix',
    edit: draft => model.choose(model.choose(draft, 'cervix', 'cervixHeight', 'high'), 'cervix', 'cervixFirmness', 'soft'),
  },
  {
    name: 'sex keeps the note',
    entry: { other: ' Tired ' },
    classic: () => {
      classicDocument({ otherModalInput: ' Tired ' });
      classic.openOtherModal();
      toggleObservationChoice('sex', true);
      classic.saveOtherModal(() => {});
    },
    row: 'sex',
    edit: draft => model.choose(draft, 'sex', 'sex', true),
  },
  {
    name: 'a new note',
    entry: { sex: true },
    classic: () => {
      classicDocument();
      classic.openOtherModal();
      store.modal.otherEnabled = true;
      document.getElementById('otherModalInput').value = '  Headache ';
      classic.saveOtherModal(() => {});
    },
    row: 'note',
    edit: draft => ({ ...draft, other: '  Headache ' }),
  },
];

for (const scenario of SCENARIOS) {
  test(`in place saving stores what the classic editor stores: ${scenario.name}`, () => {
    freshStore(scenario.entry);
    scenario.classic();
    const expected = saved();
    const expectedInMemory = clone(store.entries[KEY]);
    assert.ok(expected, 'the classic editor saved the day');

    freshStore(scenario.entry);
    const initial = model.draftFor(scenario.row, store.entries[KEY] ?? {});
    const result = saveDayRow({ key: KEY, row: scenario.row, initial, draft: scenario.edit(clone(initial)) });
    assert.equal(result.status, 'saved');
    assert.deepEqual(saved(), expected);
    assert.deepEqual(clone(store.entries[KEY]), expectedInMemory);
  });
}

test('saving without a change is a no-op: nothing is written or stored', () => {
  for (const row of model.EDITOR_ROWS) {
    freshStore({ temp: 36.5, other: 'Note', sensation: 'dry' });
    const before = clone(store.entries);
    const writes = [];
    const original = store.save.bind(store);
    store.save = () => { writes.push(row); return original(); };
    const initial = model.draftFor(row, store.entries[KEY], { userMark: false });
    const result = saveDayRow({ key: KEY, row, initial, draft: clone(initial) });
    store.save = original;
    assert.equal(result.status, 'unchanged', row);
    assert.deepEqual(writes, [], row);
    assert.deepEqual(store.entries, before, row);
  }
});

test('an invalid temperature is not saved and names the problem', () => {
  freshStore({ temp: 36.5 });
  const initial = model.draftFor('temp', store.entries[KEY]);
  const result = saveDayRow({ key: KEY, row: 'temp', initial, draft: { ...initial, digits: '3' } });
  assert.equal(result.status, 'invalid');
  assert.equal(result.field, 'temp');
  assert.equal(store.entries[KEY].temp, 36.5);
});

test('the user mark toggles one day like the classic marking calendar, a legacy range becomes day marks', () => {
  freshStore({ temp: 36.5 });
  store.entries['2026-12-14'] = { isFertile: true };
  let initial = model.draftFor('mark', store.entries[KEY], { userMark: false });
  assert.equal(saveDayRow({ key: KEY, row: 'mark', initial, draft: model.choose(initial, 'mark', 'mark', true) }).status, 'saved');
  assert.equal(saved().isFertile, true);
  assert.equal(new Store().getActiveMap().entries['2026-12-14'].isFertile, true);
  initial = model.draftFor('mark', store.entries[KEY], { userMark: true });
  saveDayRow({ key: KEY, row: 'mark', initial, draft: model.choose(initial, 'mark', 'mark', true) });
  assert.equal(Object.hasOwn(saved(), 'isFertile'), false);

  freshStore(null, { fertileRange: { start: '2026-12-13', end: '2026-12-16' } });
  initial = model.draftFor('mark', {}, { userMark: true });
  saveDayRow({ key: KEY, row: 'mark', initial, draft: model.choose(initial, 'mark', 'mark', true) });
  assert.deepEqual(store.fertileRange, { start: null, end: null });
  assert.deepEqual([...collectFertileDays()].sort(), ['2026-12-13', '2026-12-14', '2026-12-16']);
  assert.equal(store.entries[KEY], undefined, 'an unmarked day that held nothing else is not kept');
});

test('the editor markup: rows are buttons that expand in place; every value is escaped', () => {
  setLanguage('cs');
  const entry = { temp: 36.55, other: '<img src=x onerror=alert(1)>' };
  const closed = dayEditorMarkup({ entry, context: { usualMeasurementTime: '', userMark: false }, open: null });
  // Sex and the user mark hold nothing here, so they stay folded behind "More records".
  assert.equal((closed.match(/data-edit-row=/g) ?? []).length, model.EDITOR_ROWS.length - 2);
  assert.match(closed, /data-editor-more[^>]*aria-expanded="false"/);
  const unfolded = dayEditorMarkup({ entry, context: { usualMeasurementTime: '', userMark: false }, open: null, more: true });
  assert.equal((unfolded.match(/data-edit-row=/g) ?? []).length, model.EDITOR_ROWS.length);
  assert.match(unfolded, /data-editor-more[^>]*aria-expanded="true"/);
  assert.ok(!closed.includes('<img'), 'the note is escaped');
  assert.ok(!/<select/.test(closed));
  const open = dayEditorMarkup({ entry, context: { usualMeasurementTime: '', userMark: false }, open: { row: 'temp', draft: model.draftFor('temp', entry) } });
  assert.match(open, /data-edit-row="temp"[^>]*aria-expanded="true"|aria-expanded="true"[^>]*data-edit-row="temp"/);
  assert.match(open, /class="d-temp-slot[^"]*">3</);
  assert.ok(!/<kbd/i.test(open), 'no key hints');
  const mucus = dayEditorMarkup({ entry: {}, context: {}, open: { row: 'mucus', draft: model.choose(model.draftFor('mucus', {}), 'mucus', 'sensation', 'wet') } });
  assert.match(mucus, /data-field="sensation" data-value="wet"[^>]*aria-pressed="true"/);
  assert.ok(!/<select/.test(mucus));
  setLanguage('en');
});
