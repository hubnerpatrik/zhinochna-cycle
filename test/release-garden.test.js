import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { currentRelease } from '../release-notes.js';
import { messages } from '../i18n/catalog.js';
import { hudTagVisibility } from '../garden/spring/hud.js';

const src = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const translated = text => assert.equal(messages[text]?.filter(Boolean).length, 3, text);

test('the release carries a picture of the new look and a changelog link', () => {
  const { image, changelogUrl } = currentRelease;
  assert.ok(image?.src?.startsWith('/release/'), 'the picture is served from public/release');
  assert.ok(existsSync(new URL(`../public${image.src}`, import.meta.url)), `public${image.src} exists`);
  assert.ok(image.width > 0 && image.height > 0, 'the picture keeps its room while it loads');
  translated(image.alt);
  assert.equal(changelogUrl, 'https://github.com/hubnerpatrik/zhinochna-cycle/blob/main/CHANGELOG.md');
});

test('the garden HUD shows the look switch in every scene and What\'s new on Home or while unread', () => {
  for (const scene of ['title', 'garden', 'month', 'day', 'chart']) {
    assert.equal(hudTagVisibility(scene).classic, true, `${scene}: Classic view`);
    assert.equal(hudTagVisibility(scene, { releaseUnread: true }).news, true, `${scene}: unread What's new`);
  }
  assert.equal(hudTagVisibility('title').news, true, 'Home always offers What\'s new');
  assert.equal(hudTagVisibility('day').news, false, 'a read release leaves the day page quiet');
  assert.equal(hudTagVisibility('garden').data, true);
  assert.equal(hudTagVisibility('month').data, false, 'import & export stays in the garden scene');
});

test('the garden has its own What\'s new sheet and Settings rows for it and the changelog', () => {
  const hud = src('garden/spring/hud.js');
  assert.match(hud, /createReleaseSheet/, 'the HUD opens the garden sheet');
  assert.match(hud, /news\.label\.replaceChildren\([^)]*\), t\("What's new"\)\)/, 'Settings row: What\'s new');
  assert.match(hud, /t\('Changelog'\)/, 'Settings row: Changelog');
  const sheet = src('garden/spring/release-sheet.js');
  assert.match(sheet, /releasePreference/, 'read state is shared with the classic dialog');
  assert.match(sheet, /currentRelease\.image/, 'the sheet shows the picture');
  assert.match(sheet, /changelogUrl/, 'the sheet links the changelog');
  assert.match(sheet, /dialog\.addEventListener\('cancel'/, 'Esc closes it');
  assert.match(sheet, /event\.target === dialog/, 'a click outside closes it');
});

test('the classic What\'s new shows the picture, the changelog and the way to the new look', () => {
  const classic = src('ui/release-notes.js');
  assert.match(classic, /currentRelease\.image/);
  assert.match(classic, /changelogUrl/);
  assert.match(classic, /lookSwitchMarkup\('d'\)/, 'the dialog offers the new look under the picture');
});

test('every classic screen has the New look button in its header', () => {
  const app = src('app.js');
  assert.match(app, /setupHeaderLookSwitch\(/, 'the classic header gets the switch');
  const css = src('styles/look-switch.css').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.match(css, /:has\(\.home-look-switch\)[^{]*\.header-look-switch[^{]*\{[^}]*display:\s*none/, 'Home keeps one switch, the hero one');
});

test('new garden release texts are translated', () => {
  for (const text of ["What's new", 'Changelog', 'Read changes', 'New version', ...currentRelease.changes]) translated(text);
});
