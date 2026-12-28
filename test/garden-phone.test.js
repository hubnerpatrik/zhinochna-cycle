import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { shareableFormats, shareFile, createInstallOffer, readLaunchAction, launchUrlWithout, themeColorFor } from '../garden/spring/phone.js';
import { messages } from '../i18n/catalog.js';
import { DYNAMIC_MESSAGE_PATTERNS } from '../i18n/dynamic-messages.js';

const src = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const MIME = { pdf: 'application/pdf', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', json: 'application/json' };

function sharer({ types = ['application/pdf'], fail = null } = {}) {
  const shared = [];
  return {
    shared,
    canShare: ({ files }) => files.every(file => types.includes(file.type)),
    share: async data => { if (fail) throw Object.assign(new Error(fail), { name: fail }); shared.push(data); },
  };
}

test('only the formats the phone can send are offered for sharing', () => {
  assert.deepEqual(shareableFormats(MIME, sharer({ types: [MIME.pdf, MIME.json] })), ['pdf', 'json']);
  assert.deepEqual(shareableFormats(MIME, {}), [], 'no share sheet (desktop Firefox)');
  assert.deepEqual(shareableFormats(MIME, { canShare() { throw new Error('x'); }, share() {} }), []);
});

test('a shared file carries no title or text: nothing about health shows in the share sheet', async () => {
  const phone = sharer();
  assert.equal(await shareFile({ contents: 'x', mimeType: MIME.pdf, filename: 'May.pdf' }, phone), 'shared');
  assert.equal(phone.shared.length, 1);
  const [data] = phone.shared;
  assert.deepEqual(Object.keys(data), ['files']);
  assert.equal(data.files[0].name, 'May.pdf');
  assert.equal(data.files[0].type, MIME.pdf);
});

test('closing the share sheet is a cancel, any other failure is an error', async () => {
  assert.equal(await shareFile({ contents: 'x', mimeType: MIME.pdf, filename: 'a.pdf' }, sharer({ fail: 'AbortError' })), 'cancelled');
  await assert.rejects(shareFile({ contents: 'x', mimeType: MIME.pdf, filename: 'a.pdf' }, sharer({ fail: 'NotAllowedError' })));
});

test('the install offer keeps the browser prompt and uses it once', async () => {
  const listeners = {};
  const win = { addEventListener: (type, fn) => { listeners[type] = fn; }, matchMedia: () => ({ matches: false }), navigator: {} };
  const offer = createInstallOffer(win);
  assert.equal(offer.available(), false);
  let prevented = false;
  let prompted = 0;
  listeners.beforeinstallprompt({ preventDefault() { prevented = true; }, prompt() { prompted += 1; }, userChoice: Promise.resolve({ outcome: 'accepted' }) });
  assert.equal(prevented, true);
  assert.equal(offer.available(), true);
  assert.equal(await offer.prompt(), 'accepted');
  assert.equal(prompted, 1);
  assert.equal(offer.available(), false, 'a prompt can be shown only once');
  assert.equal(await offer.prompt(), 'unavailable');
});

test('a prompt caught before the garden loaded is picked up, and an installed app offers nothing', () => {
  const early = { preventDefault() {}, prompt() {}, userChoice: Promise.resolve({ outcome: 'dismissed' }) };
  const win = { addEventListener() {}, matchMedia: () => ({ matches: false }), navigator: {}, __cycleInstallPrompt: early };
  assert.equal(createInstallOffer(win).available(), true);
  const installed = { addEventListener() {}, matchMedia: q => ({ matches: q === '(display-mode: standalone)' }), navigator: {}, __cycleInstallPrompt: early };
  assert.equal(createInstallOffer(installed).installed(), true);
  assert.equal(createInstallOffer(installed).available(), false);
});

test('the home-screen shortcut opens today, then leaves a clean address', () => {
  assert.equal(readLaunchAction('?go=today'), 'today');
  assert.equal(readLaunchAction('?go=elsewhere'), null);
  assert.equal(readLaunchAction(''), null);
  assert.equal(launchUrlWithout({ pathname: '/', search: '?go=today&ui=d', hash: '#x' }), '/?ui=d#x');
  assert.equal(launchUrlWithout({ pathname: '/', search: '?go=today', hash: '' }), '/');
});

test('the manifest shortcut is neutral: no cycle words in its name or address', () => {
  const manifest = JSON.parse(src('public/manifest.webmanifest'));
  assert.equal(manifest.shortcuts.length, 1);
  const [shortcut] = manifest.shortcuts;
  assert.equal(shortcut.url, '/?go=today');
  assert.equal(shortcut.name, 'Today');
  assert.doesNotMatch(JSON.stringify(shortcut), /cycle|period|fertil|menstru|temperature/i);
  assert.ok(shortcut.icons?.length, 'shortcut icon');
});

test('the phone status bar wears the garden theme; classic keeps the manifest colour', () => {
  const manifest = JSON.parse(src('public/manifest.webmanifest'));
  assert.equal(themeColorFor('dark'), '#121016');
  assert.equal(themeColorFor('light'), '#f6f2e9');
  assert.equal(themeColorFor(null), manifest.theme_color);
});

test('the new texts are translated', () => {
  for (const key of ['Turn vibration off', 'Turn vibration on', 'Install app', 'Send to an app', 'Today',
    'To add the app to your home screen, tap Share in Safari, then Add to Home Screen.']) {
    const row = messages[key];
    assert.ok(Array.isArray(row) && row.length === 3 && row.every(Boolean), key);
  }
});

test('the shared message is translated with the map name', () => {
  const row = DYNAMIC_MESSAGE_PATTERNS.find(([pattern]) => pattern.test('“May” shared ✓'));
  assert.ok(row && row[1].length === 3);
});

test('the install prompt is caught early only for the new look', () => {
  const html = src('index.html');
  assert.match(html, /beforeinstallprompt/);
  assert.match(html, /if \(u !== 'd'\) return;[\s\S]*beforeinstallprompt/);
});
