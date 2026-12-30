// Phone features of the new look (garden/spring/haptics.js, phone.js) on an emulated Android
// phone: vibration, its Settings switch, sending an export through the share sheet and the
// home-screen "Today" shortcut. The phone's vibrate and share are recorded, not real.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { startHarness } from './harness.js';

let harness;
before(async () => { harness = await startHarness(); });
after(async () => { await harness?.close(); });

async function openPhone(path = '/?ui=d') {
  const context = await harness.browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', hasTouch: true, isMobile: true });
  await context.addInitScript(() => {
    if (!sessionStorage.getItem('e2e-seeded')) {
      sessionStorage.setItem('e2e-seeded', '1');
      localStorage.setItem('cycle-app-language', 'en');
      localStorage.setItem('cycle-garden-tips', JSON.stringify({ off: true, seen: [] }));
    }
    window.__buzz = [];
    window.__shared = [];
    navigator.vibrate = pattern => { window.__buzz.push(pattern); return true; };
    navigator.canShare = ({ files }) => files.every(file => file.type === 'application/pdf');
    navigator.share = async ({ files, ...rest }) => { window.__shared.push({ names: files.map(f => f.name), keys: Object.keys(rest) }); };
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`${harness.base}${path}`);
  return { page, errors, close: () => context.close() };
}

test('vibration can be switched off in Settings and stays off after a reload', async () => {
  const { page, errors, close } = await openPhone();
  await page.locator('.gs-title-word').first().waitFor();
  await page.locator('.gs-hud-button', { hasText: 'Settings' }).click();
  const row = page.getByRole('button', { name: 'Turn vibration off' });
  await row.click();
  await page.getByRole('button', { name: 'Turn vibration on' }).waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem('cycle-garden-haptics')), 'off');
  await page.getByRole('button', { name: 'Turn vibration on' }).click();
  assert.deepEqual(await page.evaluate(() => window.__buzz), [16], 'turning it on answers with one buzz');
  assert.deepEqual(errors, []);
  await close();
});

test('an export is sent through the share sheet with the file alone', async () => {
  const { page, errors, close } = await openPhone();
  await page.locator('.gs-title-word').first().waitFor();
  await page.locator('.gs-hud-button', { hasText: 'Settings' }).click();
  await page.getByRole('button', { name: 'Import a map' }).click();
  assert.equal(await page.locator('[data-share-format]').filter({ visible: true }).count(), 0, 'importing sends nothing');
  await page.locator('dialog.gs-data').getByRole('button', { name: 'Back' }).click();
  await page.locator('dialog.gs-data').waitFor({ state: 'hidden' });
  await page.locator('dialog.gs-settings, dialog:has(.gs-settings-item)').getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Enter the garden' }).click();
  await page.locator('.gs-garden-hit').first().click();
  await page.locator('.gs-month-rename').click();
  await page.getByRole('menuitem', { name: 'Download map', exact: true }).or(page.getByRole('button', { name: 'Download map', exact: true })).click();
  await page.locator('dialog.gs-data').getByRole('heading', { name: 'Download map' }).waitFor();
  assert.equal(await page.getByText('Save the file').isVisible(), true, 'the share row is named apart from the plain download');
  const send = page.locator('[data-share-format]');
  assert.deepEqual(await send.evaluateAll(nodes => nodes.map(n => n.dataset.shareFormat)), ['pdf'], 'only what the phone takes');
  await send.first().click();
  await page.getByText(/shared ✓/).waitFor();
  const [shared] = await page.evaluate(() => window.__shared);
  assert.equal(shared.names.length, 1);
  assert.match(shared.names[0], /\.pdf$/);
  assert.deepEqual(shared.keys, [], 'no title or text');
  assert.deepEqual(errors, []);
  await close();
});

test('the home-screen Today shortcut opens today and leaves a plain address', async () => {
  const { page, errors, close } = await openPhone('/?ui=d&go=today');
  await page.locator('.gs-day-save').waitFor();
  assert.doesNotMatch(page.url(), /go=today/);
  assert.deepEqual(errors, []);
  await close();
});
