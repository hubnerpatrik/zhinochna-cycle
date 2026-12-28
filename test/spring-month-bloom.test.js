import test from 'node:test';
import assert from 'node:assert/strict';
import { bezier, factsOf, headerMetrics, noteOf, panelBox, raggedEdge } from '../garden/spring/month-bloom-model.js';

test('headerMetrics clamps the desktop word and fixes the phone one', () => {
  assert.equal(headerMetrics(1440, false).size, 244.8);
  assert.equal(headerMetrics(400, false).size, 96);
  assert.deepEqual(headerMetrics(390, true), { size: 92, top: 34, bottom: 34 + 92 * 0.8 * 0.76 });
});

test('panelBox is a third of the screen on desktop and the top block on a phone', () => {
  const layout = { hx: 1231, hy: 468, R: 391, S: 860, k: 3.9, turn: 0 };
  assert.equal(panelBox(1440, 900, false, layout).width, 547);
  const phone = panelBox(390, 844, true, { hx: 195, hy: 700, R: 110, S: 242, k: 1.1, turn: 90 });
  assert.equal(phone.height, 577);
});

test('raggedEdge is deterministic and has 97 points', () => {
  const a = raggedEdge(11, 'right', 12);
  assert.equal(a, raggedEdge(11, 'right', 12));
  assert.equal(a.split('calc(').length - 1, 97);
  assert.ok(raggedEdge(11, 'bottom', 9).startsWith('polygon(0 0, 100% 0, '));
});

test('raggedEdge tears like paper fibre, not saw teeth', () => {
  for (const [seed, depth] of [[11, 12], [37, 18], [37, 14], [11, 9]]) {
    const insets = [...raggedEdge(seed, 'right', depth).matchAll(/100% - ([\d.]+)px/g)].map(m => Number(m[1]));
    assert.equal(insets.length, 97);
    for (const v of insets) assert.ok(v >= 2 && v <= 2 + depth * 1.4, `inset ${v} out of range for depth ${depth}`);
    for (let i = 1; i < insets.length; i++) {
      assert.ok(Math.abs(insets[i] - insets[i - 1]) <= depth * 0.6, `jump ${insets[i - 1]} → ${insets[i]} at depth ${depth}`);
    }
  }
});

test('bezier ends at the last control point', () => {
  const r = bezier({ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 2 }, { x: 2, y: 2 }, 1);
  assert.deepEqual(r.p, { x: 2, y: 2 });
});

test('factsOf lists records in order and noteOf trims', () => {
  const facts = factsOf({ bleeding: 'menstruation', bleedingIntensity: 'heavy', temp: 36.4, measurementTime: '06:30', sex: true });
  assert.deepEqual(facts.map(f => f.text), ['period · heavy', '36.40 °C · 06:30', 'yes']);
  assert.deepEqual(factsOf(undefined), []);
  assert.equal(noteOf({ other: '  a   b ' }, 10), 'a b');
  assert.equal(noteOf({ other: 'abcdefghij' }, 5), 'abcd…');
  assert.equal(noteOf({}, 5), null);
});

test('the month record list names every stored mucus, cervix and bleeding value', async () => {
  const { OBSERVATION_LABELS } = await import('../ui/observation-labels.js');
  const { BLEEDING_LABELS } = await import('../ui/bleeding-icons.js');
  const glyphFor = { sensation: 'mucus', consistency: 'mucus', cervixFirmness: 'cervix', cervixHeight: 'cervix', cervixOpenness: 'cervix' };
  for (const [field, glyph] of Object.entries(glyphFor)) {
    for (const value of Object.keys(OBSERVATION_LABELS[field]).filter(Boolean)) {
      const row = factsOf({ [field]: value }).find(fact => fact.glyph === glyph);
      assert.ok(row?.text, `${field}=${value} has a row`);
      assert.notEqual(row.text, 'noted', `${field}=${value} is named, not just noted`);
    }
  }
  for (const intensity of Object.keys(BLEEDING_LABELS)) {
    const row = factsOf({ bleeding: 'menstruation', bleedingIntensity: intensity }).find(fact => fact.glyph === 'menstruation');
    assert.match(row.text, /· \S/, `intensity ${intensity} is named`);
  }
});
