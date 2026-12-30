// UX and accessibility fixes from the 2026-12-27 audit (garden look only).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createNavStore } from '../garden/spring/nav-store.js';
import { createNavHistory, restorableNav } from '../garden/spring/nav-history.js';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

const where = { mapIds: ['a', 'b'], activeMapId: 'a', today: '2026-12-27' };

test('a reload restores the scene the visitor stood on (U5)', () => {
  const saved = { scene: 'day', focusMap: 'a', openMap: 'a', openMonth: '2026-12', focusDay: '2026-12-20', openDay: '2026-12-20', dayReturn: null, gdepth: 3 };
  assert.deepEqual(restorableNav(saved, where), {
    scene: 'day', focusMap: 'a', openMap: 'a', openMonth: '2026-12', focusDay: '2026-12-20', openDay: '2026-12-20', dayReturn: null,
  });
  assert.equal(restorableNav({ scene: 'chart', focusMap: 'a', openMap: 'a', openMonth: '2026-12' }, where).scene, 'chart');
  assert.equal(restorableNav({ scene: 'garden', focusMap: 'b' }, where).focusMap, 'b');
});

test('a saved scene that no longer fits is not restored (U5)', () => {
  assert.equal(restorableNav(null, where), null);
  assert.equal(restorableNav({ scene: 'title' }, where), null, 'the title screen is the default anyway');
  assert.equal(restorableNav({ scene: 'month', openMap: 'b', openMonth: '2026-12' }, where), null, 'another map is active now');
  assert.equal(restorableNav({ scene: 'month', openMap: 'gone', openMonth: '2026-12' }, where), null, 'a deleted map');
  assert.equal(restorableNav({ scene: 'day', openMap: 'a', openMonth: '2026-12', openDay: '2026-12-28' }, where), null, 'a future day');
  assert.equal(restorableNav({ scene: 'day', openMap: 'a', openMonth: '2026-12', openDay: null }, where), null);
  assert.equal(restorableNav({ scene: 'garden', focusMap: 'gone' }, where).focusMap, 'a', 'focus falls back to the active map');
  assert.equal(restorableNav({ scene: 'nowhere' }, where), null);
});

test('after a reload on the title screen, Back no longer walks into the old scenes (U5)', () => {
  // The entry left by the page before the reload: a day, three scenes deep.
  const state = { garden: { scene: 'day', openMap: 'a', openMonth: '2026-12', openDay: '2026-12-20', gdepth: 3 } };
  const entries = [{ state }];
  const win = {
    location: { hash: '#/' },
    addEventListener() {}, removeEventListener() {},
    history: { get state() { return entries[0].state; }, replaceState(s) { entries[0] = { state: s }; }, pushState() {}, back() {} },
  };
  const nav = createNavStore({ today: () => '2026-12-27', gardenKeys: () => ['a', '+'] });
  const history = createNavHistory({ nav, window: win });
  history.start();
  assert.equal(entries[0].state.garden.scene, 'title');
  assert.equal(entries[0].state.garden.gdepth, 0, 'the title screen is depth 0, whatever the old entry said');
  assert.equal(history.back(), false);
});

test('the stage restores the saved scene when it is first built (U5)', () => {
  const stage = read('garden/spring/stage.js');
  assert.match(stage, /restorableNav\(/);
});

test('leaving the garden from a day page asks about unsaved edits first (U4)', () => {
  const stage = read('garden/spring/stage.js');
  assert.match(stage, /const mayLeaveDay = async \(\) =>/);
  assert.match(stage, /onClassic: toClassic/, 'Classic view goes through the guard');
  assert.match(read('garden/spring/hud.js'), /await ctx\.mayLeave/, 'Sign out goes through the guard');
});

test('a reload or a closed tab with unsaved day edits lets the browser ask (U4)', () => {
  const page = read('garden/spring/day-parchment.js');
  assert.match(page, /addEventListener\('beforeunload', onBeforeUnload\)/);
  assert.match(page, /removeEventListener\('beforeunload', onBeforeUnload\)/);
});

test('the classic app under the garden is out of the keyboard and screen reader (U1)', () => {
  const entry = read('garden/index.js');
  assert.match(entry, /hideClassic\(true\)/);
  assert.match(entry, /hideClassic\(false\)/);
  // Closing a classic editor over the garden must not wake the classic app up again.
  assert.match(read('ui/modal-shared.js'), /\[data-garden-stage\]:not\(\[hidden\]\)/);
});

test('the day options draw their marker in CSS, so hover hints read the plain label (U10)', () => {
  assert.doesNotMatch(read('garden/spring/day-form.js'), /'gs-day-cell-marker'[^\n]*'▶'/);
  assert.match(read('styles/spring/day.css'), /\.gs-day-cell-marker::before \{ content: '▶'/);
});

test('focus returns to a redrawn twin of the control that opened an editor (U6)', async () => {
  const { redrawnTwin } = await import('../ui/modal-a11y.js');
  const opener = { tagName: 'BUTTON', attributes: [{ name: 'class', value: 'dc-tool' }, { name: 'data-tool', value: 'fertile' }, { name: 'data-i18n-title', value: 'x' }] };
  let asked = null;
  const twin = {};
  const doc = { querySelector: selector => { asked = selector; return twin; } };
  assert.equal(redrawnTwin(opener, doc), twin);
  assert.equal(asked, 'button[data-tool="fertile"]', 'translations are not part of the identity');
  assert.equal(redrawnTwin({ tagName: 'BUTTON', attributes: [{ name: 'class', value: 'x' }] }, doc), null, 'nothing to match on');
  assert.equal(redrawnTwin(null, doc), null);
});

// Deleting a map keeps the focus on the page too: tested on behaviour in map-actions.test.js.
test('saving a day and ending a chart tool keep the keyboard focus on the page (U6)', () => {
  const page = read('garden/spring/day-parchment.js');
  assert.match(page, /v\.status\.focus\(\{ preventScroll: true \}\)/);
  const chart = read('garden/chart/chart-scene.js');
  assert.match(chart, /\[data-tool="\$\{endedTool\}"\]/);
});

test('names start with the words on screen; the header comes first; an empty map name says why (U9, U13, U14)', () => {
  assert.match(read('garden/spring/title-screen.js'), /'aria-label': `\$\{spokenWord\(t\(item\.word\)\)\}, \$\{t\(item\.name\)\}`/);
  assert.match(read('garden/spring/hud.js'), /`\$\{languageLabel\(getLanguage\(\)\)\}, \$\{t\('Language'\)\}/);
  assert.match(read('garden/spring/stage.js'), /stage\.prepend\(hud\.el\)/);
  const sheet = read('garden/spring/map-dialogs.js');
  assert.doesNotMatch(sheet, /submit\.disabled = /, 'Create is never a silent grey button');
  assert.match(sheet, /t\('Fill in this field\.'\)/);
});

test('short windows scroll the whole day page and month panel instead of squeezing the form (U2)', () => {
  assert.match(read('styles/spring/day.css'), /@media \(max-height: 640px\) \{[^}]*\.gs-day-panel:not\(\.gs-day-panel--compact\)/);
  assert.match(read('styles/spring/day.css'), /\.gs-day-foot \{ position: sticky; bottom: 0;/);
  const month = read('styles/spring/month.css');
  assert.match(month, /\.gs-month-scroller \{ flex-shrink: 0;/);
  // Phones moved Open petal and both day arrows into one row of the tab bar (2026-12-30).
  assert.match(read('styles/spring/phone-bar.css'), /grid-auto-flow: column;/, 'the day buttons stay on one line at 320 px');
});

test('phones hide the HUD tags that Settings also offers, so the row fits with Sign out (U7)', () => {
  assert.match(read('styles/spring/hud.css'), /@media \(max-width: 419px\) \{ \.gs-hud-button\.gs-hud-news, \.gs-hud-button\.gs-hud-data \{ display: none; \} \}/);
});

test('the classic hover hints skip garden controls unless they have a real description', () => {
  assert.match(read('ui/help.js'), /if \(!description && element\.closest\?\.\("\[data-garden-stage\]"\)\) return;/);
});

test('the language list and the time card close when keyboard focus leaves them', () => {
  assert.match(read('garden/spring/hud.js'), /popover\.addEventListener\('focusout'/);
  const picker = read('garden/spring/time-picker.js');
  assert.match(picker, /document\.addEventListener\('focusin', onFocusElsewhere, true\)/);
  assert.match(picker, /document\.removeEventListener\('focusin', onFocusElsewhere, true\)/);
});

test('the sticky Save bar on short windows sits above the field labels (z-index 10)', () => {
  const css = read('styles/spring/day.css');
  const z = Number(css.match(/\.gs-day-foot \{ position: sticky; bottom: 0; z-index: (\d+);/)[1]);
  assert.ok(z > 10, `foot z-index ${z} must cover labels`);
  assert.ok(z < 60, 'and stay under the popovers');
});
