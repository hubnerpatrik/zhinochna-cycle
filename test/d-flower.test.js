import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MemoryStorage } from './setup.js';

globalThis.localStorage = new MemoryStorage();
const { setLanguage } = await import('../i18n.js');
const { createGardenEntries, GARDEN_TODAY_KEY } = await import('../dev/demo-garden.js');
const { monthFlower } = await import('../garden/month-flower-model.js');
const {
  ARC, petalAngle, petalPlace, selectedIndex, settleIndex, wrapDirection, hitIndex, rubberBand, wheelPetals, springStep, labelAnchor,
} = await import('../garden/flower-arc.js');
const { petalTone, mucusLevel, petalFacts, selectedLabel, flowerSceneMarkup, petalLabelMarkup } = await import('../garden/flower-markup.js');

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const entries = createGardenEntries();
const december = monthFlower({ entries, year: 2026, month: 11, todayKey: GARDEN_TODAY_KEY, selectedKey: GARDEN_TODAY_KEY });
const day = number => december.days[number - 1];
const close = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 1e-9, `${message ?? ''} ${actual} ≠ ${expected}`);

// ─── geometry: the half flower in the bottom-left corner ───

test('the petal at the arc position sits at the focus angle; its neighbours fan out one step apart', () => {
  close(petalAngle(14, 14, 14), ARC.focus, 'selected petal at the focus');
  close(petalAngle(15, 14, 14) - ARC.focus, ARC.step + ARC.extra * Math.tanh(1.6), 'next petal one step on, pushed aside');
  close(petalAngle(13, 14, 14) - ARC.focus, -(ARC.step + ARC.extra * Math.tanh(1.6)), 'symmetrical before');
  close(petalAngle(3, 3.5, 3), ARC.focus - ARC.step / 2, 'a half-way position puts the petal half a step back');
  assert.ok(petalAngle(0, 14, 14) < ARC.visibleFrom, 'far petals are off the arc');
  assert.ok(petalAngle(30, 14, 14) > ARC.visibleTo);
});

test('the selected petal grows and lifts; the others keep the resting size', () => {
  const selected = petalPlace(14, 14, 14);
  const other = petalPlace(16, 14, 14);
  assert.equal(selected.grow, 1);
  assert.equal(other.grow, 0);
  close(selected.scale, ARC.minScale + ARC.growScale);
  close(other.scale, ARC.minScale);
  assert.equal(selected.base, ARC.base + ARC.lift);
  assert.ok(selected.tip > other.tip);
});

test('an arc offset maps to the selected day, clamped to the month', () => {
  assert.equal(selectedIndex(14.4, 31), 14);
  assert.equal(selectedIndex(14.6, 31), 15);
  assert.equal(selectedIndex(-0.9, 31), 0);
  assert.equal(selectedIndex(33, 31), 30);
});

test('sliding past either end settles on the neighbour month and wraps to it', () => {
  assert.equal(settleIndex(-0.7, 31), -1);
  assert.equal(settleIndex(-3, 31), -1, 'never further than the neighbour');
  assert.equal(settleIndex(31.4, 31), 31);
  assert.equal(settleIndex(12.2, 31), 12);
  assert.equal(wrapDirection(-1, 31), -1, 'before day 1 is the previous month');
  assert.equal(wrapDirection(31, 31), 1, 'after the last day is the next month');
  assert.equal(wrapDirection(30, 31), 0);
  assert.equal(wrapDirection(0, 28), 0);
  assert.equal(wrapDirection(28, 28), 1, 'February ends sooner');
});

test('the arc stretches like rubber past the neighbour petals', () => {
  assert.equal(rubberBand(10, 31), 10);
  assert.ok(rubberBand(-5, 31) > -1.6 && rubberBand(-5, 31) < -1);
  assert.ok(rubberBand(40, 31) < 31.6 && rubberBand(40, 31) > 31);
});

test('wheel delta moves one petal per 60 px, lines and pages scaled, bursts capped', () => {
  assert.equal(wheelPetals({ deltaY: 60, deltaX: 0, deltaMode: 0 }), 1);
  assert.equal(wheelPetals({ deltaY: 0, deltaX: -120, deltaMode: 0 }), -2, 'horizontal swipes count too');
  close(wheelPetals({ deltaY: 3, deltaX: 0, deltaMode: 1 }), 99 / 60);
  assert.equal(wheelPetals({ deltaY: 2000, deltaX: 0, deltaMode: 0 }), 4);
});

test('hit testing finds the nearest petal by angle between the disc and the tips', () => {
  const at = (angle, radius) => [ARC.cx + radius * Math.cos(angle * Math.PI / 180), ARC.cy + radius * Math.sin(angle * Math.PI / 180)];
  assert.equal(hitIndex(...at(ARC.focus, 400), 14, 31), 14);
  assert.equal(hitIndex(...at(ARC.focus + ARC.step, 300), 14, 31), 15);
  assert.equal(hitIndex(...at(ARC.focus, 60), 14, 31), null, 'inside the disc');
  assert.equal(hitIndex(...at(ARC.focus, 900), 14, 31), null, 'far beyond the tips');
  assert.equal(hitIndex(...at(ARC.focus - ARC.step, 300), 0, 31), null, 'before day 1');
});

test('a spring settles on its target with a slight overshoot', () => {
  let state = { x: 0, v: 0 };
  let peak = 0;
  for (let frame = 0; frame < 120; frame += 1) {
    state = springStep(state, 1, 1 / 60);
    peak = Math.max(peak, state.x);
  }
  assert.ok(Math.abs(state.x - 1) < 0.001, 'settled');
  assert.ok(peak > 1 && peak < 1.15, `slight overshoot (${peak})`);
});

test('the day label anchors beyond the selected tip and stays in the free middle of the scene', () => {
  const anchor = labelAnchor(petalPlace(14, 14, 14));
  assert.ok(anchor.x >= ARC.label.left && anchor.x <= ARC.label.right);
  assert.ok(anchor.y >= ARC.label.top && anchor.y <= ARC.label.bottom);
});

// ─── colour and content from recorded data only ───

test('a petal tone comes only from what was recorded', () => {
  assert.equal(petalTone(day(2)), 'bleed-heavy');
  assert.equal(petalTone(day(4)), 'bleed-medium');
  assert.equal(petalTone(day(5)), 'bleed-light');
  assert.equal(petalTone(day(6)), 'spotting');
  assert.equal(petalTone(day(12)), 'mark', 'the user’s own mark');
  assert.equal(petalTone(day(8)), 'recorded', 'a day with a record but no bleeding or mark');
  assert.equal(petalTone(day(16)), 'future', 'days still to come have no colour, even with a mark');
  assert.equal(petalTone({ ...day(8), hasRecord: false }), 'empty');
  assert.equal(petalTone({ ...day(4), userMark: true }), 'bleed-medium', 'bleeding wins over the mark');
  assert.equal(petalTone({ ...day(2), intensity: null }), 'bleed-medium', 'bleeding without intensity');
});

test('mucus sensation becomes a small symbol level', () => {
  assert.equal(mucusLevel({ sensation: 'dry' }), 1);
  assert.equal(mucusLevel({ sensation: 'moist' }), 2);
  assert.equal(mucusLevel({ sensation: 'wet' }), 3);
  assert.equal(mucusLevel({}), 0);
  assert.equal(mucusLevel(undefined), 0);
});

test('petal facts: day number, cycle day, temperature, drops and the mucus symbol', () => {
  setLanguage('cs');
  const today = petalFacts(day(15), entries['2026-12-15']);
  const heavy = petalFacts(day(2), entries['2026-12-02']);
  const future = petalFacts(day(20), entries['2026-12-20']);
  setLanguage('en');
  assert.deepEqual(today, { tone: 'mark', number: '15', cycleDay: 'd14', temp: '36,55', drops: 0, spotting: false, mucus: 3, isToday: true, isStart: false, hatch: true });
  assert.equal(heavy.drops, 3);
  assert.equal(heavy.isStart, true);
  assert.equal(heavy.mucus, 0);
  assert.equal(petalFacts(day(6), entries['2026-12-06']).spotting, true);
  assert.equal(petalFacts(day(8), entries['2026-12-08']).temp, '–', 'a past day without a reading');
  assert.equal(future.temp, '', 'a future day shows nothing');
  assert.equal(future.tone, 'future');
});

test('the selected label: cycle and day padded, date words, a summary of recorded facts only', () => {
  setLanguage('cs');
  const today = selectedLabel(day(15), entries['2026-12-15']);
  const start = selectedLabel(day(2), entries['2026-12-02']);
  const future = selectedLabel(day(31), undefined);
  setLanguage('en');
  assert.equal(today.cycle, '07');
  assert.equal(today.cycleDay, '014');
  assert.equal(today.number, '15');
  assert.equal(today.month, 'prosince');
  assert.equal(today.weekday, 'úterý');
  assert.equal(today.isToday, true);
  assert.equal(today.summary, 'teplota 36,55 v 06:30 · hlen: mokrý · tvoje značka');
  assert.equal(today.action, 'Otevřít lístek');
  assert.match(start.summary, /Menstruace · /);
  assert.match(start.summary, /začátek cyklu/);
  assert.equal(future.summary, 'zatím nic nezapsáno');
  assert.equal(future.action, 'Zapsat den');
  for (const label of [today, start, future]) assert.doesNotMatch(label.summary, /plodn|fertile|ovul/i);
});

// ─── markup ───

const neighbours = { previous: { monthKey: '2026-11', days: 30 }, next: { monthKey: '2027-01' } };

test('the flower is a listbox of day petals in calendar order with one roving tab stop', () => {
  setLanguage('cs');
  const html = flowerSceneMarkup(december, { entries, ...neighbours });
  setLanguage('en');
  const options = [...html.matchAll(/<g [^>]*role="option"[^>]*>/g)].map(([tag]) => tag);
  assert.equal(options.length, 31);
  assert.deepEqual(options.map(tag => tag.match(/data-day="([^"]+)"/)[1]), december.days.map(item => item.key));
  assert.ok(options.every(tag => /aria-label="[^"]+"/.test(tag)), 'every petal is labelled');
  assert.equal(options.filter(tag => tag.includes('tabindex="0"')).length, 1, 'one tab stop');
  assert.match(options[14], /tabindex="0"/);
  assert.match(options[14], /aria-selected="true"/);
  assert.match(options[14], /aria-current="date"/);
  assert.match(html, /role="listbox"[^>]*aria-label="Dny měsíce"/);
  assert.match(html, /<h2[^>]*id="dFlowerTitle"[^>]*>[\s\S]*?prosinec[\s\S]*?2026[\s\S]*?<\/h2>/i);
  assert.match(html, /data-action="garden"[^>]*>[\s\S]*Zahrada/, 'back to the garden');
  assert.match(html, /tvoje značka/, 'the legend names the user’s mark');
  assert.match(html, /class="d-bloom"/, 'one swappable flower heart');
  assert.doesNotMatch(html, /style=|<kbd/);
});

test('petal classes carry the tone; today and the cycle start have their own cues', () => {
  const html = flowerSceneMarkup(december, { entries, ...neighbours });
  const petal = number => html.match(new RegExp(`<g [^>]*data-day="2026-12-${String(number).padStart(2, '0')}"[^>]*>`))[0];
  assert.match(petal(2), /class="d-fp [^"]*\bbleed-heavy\b[^"]*\bis-start\b/);
  assert.match(petal(12), /\bmark\b/);
  assert.match(petal(15), /\bis-today\b/);
  assert.match(petal(20), /\bfuture\b/);
  const css = read('styles/d-flower.css');
  assert.match(css, /\.d-fp\.future \.d-fp-shape\s*\{[^}]*stroke-dasharray/, 'future days are dashed');
  assert.match(css, /\.d-fp\.mark \.d-fp-hatch/, 'the mark has its hatching');
  assert.match(css, /prefers-reduced-motion/);
});

test('the neighbour months sit at the arc ends: the previous month’s last petals and the next month’s bud', () => {
  setLanguage('cs');
  const html = flowerSceneMarkup(december, { entries, ...neighbours });
  setLanguage('en');
  assert.equal((html.match(/class="d-fp-ghost"/g) || []).length, 3);
  assert.match(html, />30\.</);
  assert.match(html, /class="d-flower-bud\b/);
  assert.match(html, /data-month-step="-1"[^>]*>[^<]*<span[^>]*>‹<\/span>\s*listopad 2026/i);
  assert.match(html, /data-month-step="1"[^>]*>\s*leden 2027/i);
});

test('the label markup escapes its words and offers one action button', () => {
  const html = petalLabelMarkup({ cycle: '07', cycleDay: '014', number: '15', month: '<b>', weekday: 'x', summary: '<img src=x>', action: 'Open', isToday: true, key: '2026-12-15' });
  assert.doesNotMatch(html, /<img|<b>/);
  assert.match(html, /<button type="button" class="d-flower-open d-underlay" data-action="open-day" data-day="2026-12-15"/);
  assert.doesNotMatch(html, /style=|<kbd/);
});

test('the legend shows plain words in every language, never a context-tagged key', () => {
  for (const language of ['en', 'cs']) {
    setLanguage(language);
    const html = flowerSceneMarkup(december, { entries, ...neighbours });
    assert.doesNotMatch(html, /\|legend/);
  }
  setLanguage('en');
});
