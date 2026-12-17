import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MemoryStorage } from './setup.js';

globalThis.localStorage = new MemoryStorage();
const { messages } = await import('../i18n/catalog.js');
const { setLanguage } = await import('../i18n.js');
const { createGardenEntries, GARDEN_TODAY_KEY } = await import('../dev/demo-garden.js');
const { gardenScene, monthLabel, countWords, COUNT_FORMS, petalLook } = await import('../garden/garden-model.js');

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const entries = createGardenEntries();
const inCzech = run => {
  setLanguage('cs');
  try { return run(); } finally { setLanguage('en'); }
};
const scene = () => gardenScene({ entries, todayKey: GARDEN_TODAY_KEY, mapName: 'Demo <garden>' });

test('each month counts only what was recorded up to today', () => {
  const { months, focusIndex, maxFocus } = scene();
  assert.deepEqual(months.map(month => month.key), ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12', '2027-01']);
  assert.equal(focusIndex, 6, 'the garden opens on this month');
  assert.equal(maxFocus, 6, 'scrolling stops at this month; the bud waits');
  const december = months[6];
  assert.deepEqual(december.summary, { recorded: 15, bleeding: 4, marks: 5 });
  assert.deepEqual(december.cycles, [6, 7]);
  assert.deepEqual(december.starts, [{ day: 2, cycle: 7 }]);
  assert.equal(months[7].isBud, true);
  assert.deepEqual(months[7].summary, { recorded: 0, bleeding: 0, marks: 0 });
  const empty = gardenScene({ entries: {}, todayKey: GARDEN_TODAY_KEY, mapName: 'x' });
  assert.deepEqual(empty.months.map(month => month.key), ['2026-12', '2027-01']);
  assert.equal(empty.focusIndex, 0);
});

test('petals are coloured only from recorded data', () => {
  const december = scene().months[6];
  const look = day => december.petals[day - 1];
  assert.equal(look(2), 'bleed heavy');
  assert.equal(look(4), 'bleed medium');
  assert.equal(look(5), 'bleed light');
  assert.equal(look(6), 'spotting');
  assert.equal(look(12), 'mark');
  assert.equal(look(15), 'mark today');
  assert.equal(look(9), 'recorded');
  assert.equal(look(16), 'future');
  assert.equal(petalLook({ hasRecord: false }), 'blank');
  assert.equal(petalLook({ hasRecord: true, isFuture: true, userMark: true }), 'future', 'nothing is drawn ahead of today');
});

test('the label of a month names it, its cycles and its recorded counts in Czech', () => {
  const { months } = scene();
  const label = inCzech(() => monthLabel(months[6]));
  assert.deepEqual(label, {
    name: 'prosinec',
    year: '2026',
    cycles: 'cyklus 6–7',
    summary: 'zapsáno 15 dní · 4 dny krvácení · 5 tvých značek',
  });
  const bud = inCzech(() => monthLabel(months[7]));
  assert.equal(bud.name, 'leden');
  assert.equal(bud.summary, 'zatím nic');
  assert.equal(monthLabel(months[6]).summary, 'recorded 15 days · 4 days of bleeding · 5 days with your mark');
  assert.doesNotMatch(JSON.stringify(label), /plodn|fertile|okno/i);
});

test('counted words follow each language’s plural forms', () => {
  inCzech(() => {
    assert.equal(countWords('recorded', 1), 'zapsán 1 den');
    assert.equal(countWords('recorded', 3), 'zapsány 3 dny');
    assert.equal(countWords('marks', 4), '4 tvoje značky');
    assert.equal(countWords('cycles', 7), '7 cyklů');
  });
  setLanguage('uk');
  assert.equal(countWords('cycles', 21), '21 цикл');
  assert.equal(countWords('bleeding', 5), '5 днів кровотечі');
  setLanguage('en');
  assert.equal(countWords('cycles', 1), '1 cycle');
  for (const [one, other] of Object.values(COUNT_FORMS)) {
    for (const key of [`${one}|one`, other, `${other}|few`, `${other}|many`]) {
      assert.ok(messages[key]?.length === 3 && messages[key].every(text => text.includes('N')), `${key} has three translations`);
    }
  }
});

// ─── markup ───
