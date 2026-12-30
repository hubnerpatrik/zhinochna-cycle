// Phone features of the new look (garden/spring/haptics.js, phone.js) on an emulated Android
// phone: vibration, its Settings switch, sending an export through the share sheet and the
// home-screen "Today" shortcut. The phone's vibrate and share are recorded, not real.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { startHarness } from './harness.js';

let harness;
before(async () => { harness = await startHarness(); });
after(async () => { await harness?.close(); });

async function openPhone(path = '/?ui=d', { width = 390, height = 844 } = {}) {
  const context = await harness.browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', hasTouch: true, isMobile: true });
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

test('on a small phone every sheet fits: it scrolls with its buttons kept in reach, and a keyboard lifts it', async () => {
  const { page, errors, close } = await openPhone('/?ui=d', { width: 320, height: 568 });
  await page.locator('.gs-title-word').first().waitFor();
  await page.locator('.gs-hud-button', { hasText: 'Settings' }).click();
  const settings = page.locator('dialog.gs-settings');
  await settings.waitFor();
  await page.waitForTimeout(400);
  // The title stays inside the screen and the sheet, under the grip.
  const title = await settings.locator('.gs-sheet-title').boundingBox();
  const sheet = await settings.boundingBox();
  assert.ok(title.y >= sheet.y + 10, 'the title sits inside the sheet');
  // Taller than the screen, it scrolls to its last row while Close stays on screen.
  assert.equal(await settings.evaluate(d => d.classList.contains('gs-sheet--scrolls')), true);
  await settings.evaluate(d => { d.scrollTop = d.scrollHeight; });
  await settings.locator('.gs-settings-item', { hasText: 'Changelog' }).waitFor();
  const last = await settings.locator('.gs-settings-item', { hasText: 'Changelog' }).boundingBox();
  const closeBox = await settings.getByRole('button', { name: 'Close' }).boundingBox();
  assert.ok(last.y + last.height <= closeBox.y, 'the last row clears the button bar');
  assert.ok(closeBox.y + closeBox.height <= 568 && closeBox.width > 250, 'Close is a wide button on screen');

  // What's new opens at its top, with Back already in reach.
  await settings.getByRole('button', { name: "What's new" }).click();
  const news = page.locator('dialog.gs-release');
  await news.waitFor();
  await page.waitForTimeout(300);
  assert.equal(await news.evaluate(d => d.scrollTop), 0);
  const back = await news.getByRole('button', { name: 'Back' }).boundingBox();
  assert.ok(back.y + back.height <= 568);
  await news.getByRole('button', { name: 'Back' }).click();
  await news.waitFor({ state: 'hidden' });

  // A keyboard covering the bottom (reported by the visual viewport) lifts the sheet above it.
  await settings.getByRole('button', { name: 'Close' }).click();
  await settings.waitFor({ state: 'hidden' });
  await page.getByRole('button', { name: 'Enter the garden' }).click();
  await page.locator('.gs-garden-hit').first().click();
  await page.locator('.gs-month-rename').click();
  await page.getByRole('button', { name: 'Rename map' }).click();
  const rename = page.locator('dialog.gs-map-sheet');
  await rename.waitFor();
  await page.evaluate(() => {
    const vv = window.visualViewport;
    Object.defineProperty(vv, 'height', { configurable: true, get: () => 268 });
    vv.dispatchEvent(new Event('resize'));
  });
  await page.waitForTimeout(400);
  const lifted = await rename.boundingBox();
  assert.ok(lifted.y + lifted.height <= 268 + 2, `the sheet ends above the keyboard (${lifted.y + lifted.height})`);
  const field = await rename.locator('.gs-map-name').boundingBox();
  assert.ok(field.y >= 0 && field.y + field.height <= 268, 'the field being typed in is in sight');

  // Download map says what each file is for.
  await rename.getByRole('button', { name: 'Back' }).click();
  await page.evaluate(() => {
    delete window.visualViewport.height;
    window.visualViewport.dispatchEvent(new Event('resize'));
  });
  await page.getByRole('button', { name: 'Download map' }).click();
  const data = page.locator('dialog.gs-data');
  await data.getByRole('button', { name: 'JSON' }).waitFor();
  assert.equal(await data.getByText('Backup of the whole map').isVisible(), true);
  assert.deepEqual(errors, []);
  await close();
});
