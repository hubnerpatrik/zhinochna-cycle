import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MemoryStorage } from './setup.js';

globalThis.localStorage = new MemoryStorage();
const { messages } = await import('../i18n/catalog.js');
const { setLanguage } = await import('../i18n.js');
const { createGardenEntries, GARDEN_TODAY_KEY } = await import('../dev/demo-garden.js');
const layout = await import('../garden/garden-layout.js');
const { gardenScene, monthLabel, countWords, COUNT_FORMS, petalLook } = await import('../garden/garden-model.js');
const { gardenMarkup, monthMarkup, backMarkup } = await import('../garden/garden-art.js');

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const entries = createGardenEntries();
const inCzech = run => {
  setLanguage('cs');
  try { return run(); } finally { setLanguage('en'); }
};
const scene = () => gardenScene({ entries, todayKey: GARDEN_TODAY_KEY, mapName: 'Demo <garden>' });

// ─── layout along the rod ───

test('the rod rises from the bottom-left corner to the right edge', () => {
  assert.equal(Math.round(layout.rodY(-30)), 856);
  let previous = Infinity;
  for (let x = 0; x <= 1440; x += 120) {
    assert.ok(layout.rodY(x) < previous, `the rod keeps rising at ${x}`);
    previous = layout.rodY(x);
  }
  assert.ok(layout.rodY(1440) > 250 && layout.rodY(1440) < 320, 'ends about a third from the top');
  const { tangent, normal } = layout.rodFrame(700);
  assert.ok(Math.abs(Math.hypot(...tangent) - 1) < 1e-9 && Math.abs(tangent[0] * normal[0] + tangent[1] * normal[1]) < 1e-9);
  assert.ok(normal[1] < 0, 'the normal points above the rod');
});

test('the month in focus sits in the biggest slot just right of centre; heads grow toward it', () => {
  const focus = layout.slotAt(layout.FOCUS_SLOT);
  assert.equal(focus.hx, 902);
  assert.equal(focus.r, 146);
  for (let q = 0; q < layout.FOCUS_SLOT; q += 1) assert.ok(layout.slotAt(q).r < layout.slotAt(q + 1).r, `slot ${q} is smaller than ${q + 1}`);
  assert.ok(layout.slotAt(layout.FOCUS_SLOT + 1).r < focus.r, 'the next month is smaller again');
  const half = layout.slotAt(2.5);
  assert.equal(half.hx, (layout.slotAt(2).hx + layout.slotAt(3).hx) / 2, 'a fractional slot blends its neighbours');
  const far = layout.slotAt(-2);
  assert.ok(far.hx + far.r < 0 && layout.slotAt(10).hx - layout.slotAt(10).r > 1440, 'far slots leave the scene');
  assert.deepEqual(layout.monthSlot(11, 11), focus, 'the focused month takes the focus slot');
  for (let q = 0; q <= 8; q += 1) {
    const [x, y] = layout.headCentre(layout.slotAt(q));
    assert.ok(y < layout.rodY(x) - 100, `head ${q} rises above the rod`);
  }
});

test('a stem coils around the rod, passing in front and behind it', () => {
  const slot = layout.slotAt(layout.FOCUS_SLOT);
  const coil = layout.coilPaths(slot);
  assert.ok(coil.frontRuns >= 2 && coil.backRuns >= 2, 'over and under crossings');
  assert.match(coil.front, /^M[\d.]+ [\d.]+L/);
  const reach = Math.abs(coil.end[1] - layout.rodY(coil.end[0]));
  assert.ok(reach < 20, 'the coil ends close to the rod');
  const partial = layout.coilPaths(slot, slot.w, 0.3);
  assert.ok(partial.front.length + partial.back.length < coil.front.length + coil.back.length, 'the entrance grows the coil');
  const rise = layout.risePath(coil.end, coil.tangent, layout.headCentre(slot), slot);
  assert.deepEqual(rise.points.at(-1), layout.headCentre(slot), 'the stem ends in the head');
  const start = layout.startMark(slot, 0.5);
  assert.match(start.notch, /^M.+L.+$/);
  assert.ok(start.label[1] > layout.rodY(start.label[0]), 'the C label hangs below the rod');
});

test('only the months near the focus are drawn, however long the map is', () => {
  assert.deepEqual(layout.visibleRange(8, 6), { first: 0, last: 7 }, 'the demo map: every month and the bud');
  const long = layout.visibleRange(121, 119);
  assert.ok(long.last === 120 && long.last - long.first + 1 <= 11, 'ten years draw about ten months');
  const middle = layout.visibleRange(121, 60);
  assert.ok(middle.first >= 53 && middle.last <= 64);
  const moving = layout.visibleRange(121, 60.5);
  assert.ok(moving.last - moving.first + 1 <= 11);
  assert.deepEqual(layout.visibleRange(2, 0), { first: 0, last: 1 });
});

test('scrolling settles on whole months between the oldest month and today', () => {
  assert.equal(layout.clampFocus(3.4, 6), 3);
  assert.equal(layout.clampFocus(-2, 6), 0);
  assert.equal(layout.clampFocus(9, 6), 6);
  const over = layout.clampFocus(8, 6, { rubber: true });
  assert.ok(over > 6 && over < 6.4, 'pulling past the end gives a little and springs back');
  assert.equal(layout.clampFocus(4.5, 6, { rubber: true }), 4.5);
  assert.equal(layout.settleFrom(6, 5.5), 5, 'one wheel notch moves one month');
  assert.equal(layout.settleFrom(6, 6.1), 6, 'a nudge stays');
  assert.equal(layout.settleFrom(3, 5.4), 5);
});

test('the pointer hits a month generously: head ring, rising stem and coil', () => {
  const month = { index: 3, head: [900, 280], radius: 146, rise: [[880, 500], [870, 520]], xa: 690, xb: 880 };
  assert.equal(layout.hitMonth([900 + 146 + 30, 280], [month]), 3, 'just outside the petals still counts');
  assert.equal(layout.hitMonth([875, 510], [month]), 3, 'the stem counts');
  assert.equal(layout.hitMonth([780, layout.rodY(780) + 20], [month]), 3, 'the coil on the rod counts');
  assert.equal(layout.hitMonth([200, 100], [month]), -1);
});

// ─── month summary and labels ───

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

test('the garden is a labelled list of month buttons, one in the tab order, with today marked', () => {
  const html = inCzech(() => gardenMarkup(scene()));
  const buttons = [...html.matchAll(/<button type="button" class="d-gm-button"[^>]*>/g)].map(([tag]) => tag);
  assert.equal(buttons.length, 8);
  assert.equal(buttons.filter(tag => tag.includes('tabindex="0"')).length, 1, 'a roving tab stop');
  assert.match(buttons[6], /data-month="2026-12"[^>]*tabindex="0"[^>]*aria-current="date"/);
  assert.match(buttons[6], /aria-label="prosinec 2026, cyklus 6–7, zapsáno 15 dní · 4 dny krvácení · 5 tvých značek"/);
  assert.match(html, /<ol class="d-gm-list"[^>]*aria-labelledby="dGardenTitle"/);
  assert.match(html, /id="dGardenTitle">Demo &lt;garden&gt;</, 'the map name is escaped');
  assert.match(html, /7 cyklů · zápisy od 7\. 6\. 2026/);
  assert.match(html, /data-action="today" data-day="2026-12-15"[\s\S]*Zapsat dnes[\s\S]*út 15\. 12\. · cyklus 7 · den 14/);
  assert.match(html, /<svg class="d-garden-art"[^>]*aria-hidden="true"/);
  assert.match(html, /Otevřít květ/);
  assert.doesNotMatch(html, /style=|<kbd|aria-keyshortcuts/);
});

test('a month is one group above the rod and its hidden coil one group under it, keyed alike', () => {
  const december = scene().months[6];
  const html = monthMarkup(december);
  assert.match(html, /^<g class="d-gm[^"]*" data-index="6"/);
  assert.match(backMarkup(december), /^<g class="d-gm-back" data-index="6">/, 'the coil behind the rod is drawn under it, not masked');
  for (const part of ['d-gm-rise', 'd-gm-front', 'd-gm-leaf', 'd-gm-head', 'd-gm-name']) assert.match(html, new RegExp(part));
  assert.equal((html.match(/class="d-gp /g) || []).length, 31, 'one petal per day');
  assert.match(html, /d-gm-today/, 'today is tagged');
  assert.match(monthMarkup(scene().months[7]), /d-gm-bud/, 'the next month is a bud');
});

test('the garden scene writes no inline styles, shows no key hints and runs no endless motion', () => {
  for (const path of ['garden/garden-layout.js', 'garden/garden-model.js', 'garden/garden-art.js', 'garden/garden-scene.js', 'styles/d-garden.css']) {
    const source = read(path);
    assert.doesNotMatch(source, /<kbd|aria-keyshortcuts|\binfinite\b/, path);
    assert.doesNotMatch(source, /\.style\.|\.style\s*=|setProperty\(/, `${path} writes no inline styles`);
  }
  assert.match(read('styles/d-garden.css'), /prefers-reduced-motion: reduce/);
  assert.match(read('styles/d-index.css'), /d-garden\.css/);
  assert.doesNotMatch(read('garden/garden-art.js') + read('styles/d-garden.css'), /helix|dna/i);
});
