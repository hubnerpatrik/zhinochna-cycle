// Browser smoke tests of the new look's critical flows (?ui=d), against the Vite dev server
// with the local auth bypass and its seeded demo account. They drive the UI the way a person
// does and check what was stored (the dev account's localStorage) and what is shown after a
// reload, so they keep passing when the code behind a flow changes.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { startHarness } from './harness.js';

const MAPS_KEY = 'cycle-development:maps';
const ACTIVE_KEY = 'cycle-development:activeMapId';
let harness;

before(async () => { harness = await startHarness(); });
after(async () => { await harness?.close(); });

/** A fresh demo account in the new look, English, tips off, reduced motion (faster, same flows) unless motion is asked for. */
async function openGarden({ width = 1440, height = 900, touch = false, theme, motion = false } = {}) {
  const context = await harness.browser.newContext({ viewport: { width, height }, reducedMotion: motion ? 'no-preference' : 'reduce', acceptDownloads: true, hasTouch: touch, isMobile: touch });
  await context.addInitScript(() => {
    if (sessionStorage.getItem('e2e-seeded')) return;
    sessionStorage.setItem('e2e-seeded', '1');
    localStorage.setItem('cycle-app-language', 'en');
    localStorage.setItem('cycle-garden-tips', JSON.stringify({ off: true, seen: [] }));
  });
  if (theme) await context.addInitScript(value => localStorage.setItem('cycle-garden-theme', value), theme);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`${harness.base}/?ui=d`);
  await page.locator('.gs-title-word').first().waitFor();
  return { page, errors, close: () => context.close() };
}

const storedMaps = page => page.evaluate(key => JSON.parse(localStorage.getItem(key) || '{}'), MAPS_KEY);
const activeMapId = page => page.evaluate(key => localStorage.getItem(key), ACTIVE_KEY);
const todayKey = page => page.evaluate(() => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
});
async function storedDay(page, key) {
  const maps = await storedMaps(page);
  return maps[await activeMapId(page)]?.entries?.[key];
}

async function openTodayPage(page) {
  await page.getByRole('button', { name: "Today's petal" }).click();
  // In the panel on wide windows, in the bottom tab bar on phones.
  await page.getByRole('button', { name: 'Open petal' }).click();
  await page.locator('.gs-day-save').waitFor();
}

async function openMonth(page) {
  await page.getByRole('button', { name: 'Enter the garden' }).click();
  await page.locator('.gs-garden-hit').first().waitFor();
  await page.locator('.gs-garden-hit').first().click();
  await page.locator('.gs-month-rename').waitFor();
}

const toastAction = (page, label) => page.locator('.gs-toast, [role=status], [role=alert]').getByRole('button', { name: label });

async function saveTemperature(page, value) {
  const field = page.locator('.gs-day-temp-input');
  await field.fill(value);
  await page.locator('.gs-day-save').click();
  await page.getByText('Day saved').first().waitFor();
}

test('a different measurement time is saved only while its switch is on, as in classic', async () => {
  const { page, errors, close } = await openGarden();
  const key = await todayKey(page);
  await openTodayPage(page);
  const timeField = page.locator('.gs-time-text');
  const timeSwitch = page.getByRole('switch', { name: 'Different measurement time' });
  // The demo day may already have a time: start from the switch off.
  await timeSwitch.uncheck();
  assert.equal(await timeField.count(), 0, 'the time field is hidden while the switch is off');
  await timeSwitch.check();
  await timeField.fill('6:30');
  await timeField.press('Enter');
  await saveTemperature(page, '36.70');
  assert.equal((await storedDay(page, key))?.measurementTime, '06:30');

  await timeSwitch.uncheck();
  await page.locator('.gs-day-save').click();
  await page.getByText('Day saved').first().waitFor();
  assert.equal((await storedDay(page, key))?.measurementTime, undefined);
  assert.deepEqual(errors, []);
  await close();
});

test('a day saved in the garden is stored and still there after a reload', async () => {
  const { page, errors, close } = await openGarden();
  const key = await todayKey(page);
  await openTodayPage(page);
  await saveTemperature(page, '37.15');
  assert.equal((await storedDay(page, key))?.temp, 37.15);

  await page.reload();
  // A reload keeps the scene: the day page opens again, read back from storage.
  await page.locator('.gs-day-save').waitFor();
  assert.equal(await page.locator('.gs-day-temp-input').inputValue(), '37.15');
  assert.deepEqual(errors, []);
  await close();
});

test('Undo after saving puts the day back as it was', async () => {
  const { page, errors, close } = await openGarden();
  const key = await todayKey(page);
  const before = await storedDay(page, key);
  await openTodayPage(page);
  await saveTemperature(page, '37.25');
  assert.equal((await storedDay(page, key))?.temp, 37.25);

  await toastAction(page, 'Undo').click();
  await page.waitForFunction(([k, mapsKey, activeKey, was]) => {
    const maps = JSON.parse(localStorage.getItem(mapsKey) || '{}');
    return maps[localStorage.getItem(activeKey)]?.entries?.[k]?.temp === was;
  }, [key, MAPS_KEY, ACTIVE_KEY, before?.temp]);
  assert.deepEqual(await storedDay(page, key), before);
  assert.deepEqual(errors, []);
  await close();
});

test('Clear day removes the observations after confirmation', async () => {
  const { page, errors, close } = await openGarden();
  const key = await todayKey(page);
  await openTodayPage(page);
  await saveTemperature(page, '37.35');

  await page.getByRole('button', { name: 'Clear day' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Clear', exact: true }).click();
  await page.getByText('Day cleared').first().waitFor();
  assert.equal((await storedDay(page, key))?.temp, undefined);

  await page.reload();
  await page.locator('.gs-day-save').waitFor();
  assert.equal(await page.locator('.gs-day-temp-input').inputValue(), '');
  assert.deepEqual(errors, []);
  await close();
});

test('a map is closed from its menu and stays closed after a reload', async () => {
  const { page, errors, close } = await openGarden();
  const id = await activeMapId(page);
  await openMonth(page);
  await page.locator('.gs-month-rename').click();
  await page.getByRole('menuitem', { name: 'Close map' }).or(page.getByRole('button', { name: 'Close map' })).click();
  await page.getByText('Map closed').first().waitFor();
  assert.equal((await storedMaps(page))[id]?.status, 'closed');

  await page.reload();
  // Closing a map leaves for the garden line, and a reload keeps that scene.
  await page.locator('.gs-garden-hit').first().waitFor();
  assert.equal((await storedMaps(page))[id]?.status, 'closed');
  assert.deepEqual(errors, []);
  await close();
});

test('a deleted map is gone, and Undo brings it back with its days', async () => {
  const { page, errors, close } = await openGarden();
  const id = await activeMapId(page);
  const days = Object.keys((await storedMaps(page))[id].entries).length;
  await openMonth(page);
  await page.locator('.gs-month-rename').click();
  await page.getByRole('menuitem', { name: 'Delete map' }).or(page.getByRole('button', { name: 'Delete map' })).click();
  await page.getByText('Map deleted').first().waitFor();
  assert.equal((await storedMaps(page))[id], undefined);

  await toastAction(page, 'Undo').click();
  await page.getByText('Map restored ✓').first().waitFor();
  assert.equal(Object.keys((await storedMaps(page))[id]?.entries ?? {}).length, days);
  assert.deepEqual(errors, []);
  await close();
});

test('a map downloaded as JSON imports back as a new map, each from its own sheet', async () => {
  const { page, errors, close } = await openGarden();
  const before = Object.keys(await storedMaps(page));
  await openMonth(page);
  await page.locator('.gs-month-rename').click();
  await page.getByRole('menuitem', { name: 'Download map' }).or(page.getByRole('button', { name: 'Download map' })).click();
  const sheet = page.locator('dialog.gs-data');
  await sheet.getByRole('heading', { name: 'Download map' }).waitFor();
  assert.equal(await sheet.locator('.gs-data-import').isVisible(), false, 'downloading shows no import');
  assert.equal(await sheet.getByText(/import/i).count(), 0, 'nothing in the download sheet talks about import');
  assert.equal(await sheet.locator('[data-share-format]').filter({ visible: true }).count(), 0, 'no second row of buttons on a desktop');
  const [download] = await Promise.all([page.waitForEvent('download'), sheet.getByRole('button', { name: 'JSON' }).click()]);
  const buffer = await readFile(await download.path());
  assert.match(buffer.toString('utf8'), /"maps"/);
  // Opened from the map's menu, Back returns there; Esc then closes the menu.
  await sheet.getByRole('button', { name: 'Back' }).click();
  await sheet.waitFor({ state: 'hidden' });
  await page.keyboard.press('Escape');

  await page.locator('.gs-hud-button', { hasText: 'Settings' }).click();
  await page.getByRole('button', { name: 'Import a map' }).click();
  await sheet.getByRole('heading', { name: 'Import a map' }).waitFor();
  assert.equal(await sheet.locator('[data-export-format]').filter({ visible: true }).count(), 0, 'importing offers no downloads');
  // The importer goes by the file's name and type, as a picked file has them.
  await page.locator('.gs-data-file').setInputFiles({ name: download.suggestedFilename(), mimeType: 'application/json', buffer });
  await page.getByText(/imported ✓/).first().waitFor();
  const after = Object.keys(await storedMaps(page));
  assert.equal(after.length, before.length + 1);
  const added = (await storedMaps(page))[after.find(key => !before.includes(key))];
  const original = (await storedMaps(page))[before[0]];
  assert.deepEqual(Object.keys(added.entries).sort(), Object.keys(original.entries).sort());
  assert.deepEqual(errors, []);
  await close();
});

test('Settings lists its rows in groups: data, look and feel, then help and the app', async () => {
  const { page, errors, close } = await openGarden();
  await page.locator('.gs-hud-button', { hasText: 'Settings' }).click();
  const rows = page.locator('dialog.gs-settings .gs-settings-item:not([hidden])');
  await rows.first().waitFor();
  const labels = (await rows.allInnerTexts()).map(text => text.trim());
  assert.deepEqual(labels, ['Import a map', 'Light mode', 'Pause garden motion', 'Show tips', "What's new", 'Changelog']);
  const groupStarts = await page.locator('dialog.gs-settings .gs-settings-item--group:not([hidden])').allInnerTexts();
  assert.deepEqual(groupStarts.map(text => text.trim()), ['Light mode', 'Show tips']);
  assert.deepEqual(errors, []);
  await close();
});

test('the year shown when the garden steps into another year stays on screen on a phone', async () => {
  const { page, errors, close } = await openGarden({ width: 320, height: 700 });
  // A second map a year earlier, so the garden line has a wall between two years.
  await page.evaluate(key => {
    const maps = JSON.parse(localStorage.getItem(key));
    const [, map] = Object.entries(maps)[0];
    const entries = Object.fromEntries(Object.entries(map.entries).map(([day, entry]) => [`${Number(day.slice(0, 4)) - 1}${day.slice(4)}`, entry]));
    const createdAt = new Date(Date.parse(map.createdAt) - 365 * 86400000).toISOString();
    maps['map-last-year'] = { ...map, id: 'map-last-year', name: 'Last year', status: 'closed', createdAt, entries };
    localStorage.setItem(key, JSON.stringify(maps));
  }, MAPS_KEY);
  await page.reload();
  await page.getByRole('button', { name: 'Enter the garden' }).click();
  await page.locator('.gs-garden-hit').first().waitFor();
  const year = page.locator('.gs-yearcross-year');
  // The first step back meets the wall, the next one crosses it.
  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(900);
  await page.keyboard.press('ArrowLeft');
  await page.locator('.gs-yearcross.is-on').waitFor();
  await page.waitForTimeout(300);
  const box = await year.boundingBox();
  assert.ok(box.x >= 0 && box.x + box.width <= 320, `year at ${box.x}..${box.x + box.width} is cut off`);
  assert.deepEqual(errors, []);
  await close();
});

test('the look switches to classic and back without a reload or an error', async () => {
  const { page, errors, close } = await openGarden();
  const html = page.locator('html');
  await page.locator('.gs-hud-classic').click();
  await page.waitForFunction(() => !document.documentElement.classList.contains('d-active'));
  await page.locator('#trackerApp').waitFor({ state: 'visible' });
  assert.equal(await page.evaluate(() => localStorage.getItem('cycle-app-ui')), 'classic');

  await page.locator('.look-switch--new:visible').first().click();
  await page.waitForFunction(() => document.documentElement.classList.contains('d-active'));
  await page.locator('.gs-title-word').first().waitFor();
  assert.match(await html.getAttribute('class'), /theme-d/);
  assert.equal(await page.evaluate(() => localStorage.getItem('cycle-app-ui')), 'd');
  assert.deepEqual(errors, []);
  await close();
});

test('the focused flower in the garden keeps its leaves the same green as the others', async () => {
  const { page, errors, close } = await openGarden();
  await page.getByRole('button', { name: 'Enter the garden' }).click();
  await page.locator('.gs-garden-hit').first().waitFor();
  await page.locator('.gs-garden-leaf').first().waitFor({ state: 'attached' });
  const fills = await page.locator('.gs-garden-leaf').evaluateAll(leaves => [...new Set(leaves.map(leaf => getComputedStyle(leaf).fill))]);
  assert.equal(fills.length, 1, `leaves use more than one colour: ${fills.join(', ')}`);
  assert.deepEqual(errors, []);
  await close();
});

test('hovering the month flower follows the pointer without redrawing the flower around it', async () => {
  const { page, errors, close } = await openGarden();
  try {
    await openMonth(page);
    const twins = page.locator('.gs-month-twin:not(.is-future)');
    await page.waitForFunction(() => !document.querySelector('.gs-month .gs-gerbera [vector-effect]'));
    // Tag the stem drawing: a hover must keep it, not parse it again.
    await page.evaluate(() => { document.querySelector('.gs-month-stem svg > *').dataset.kept = '1'; });
    const target = twins.nth(2);
    await target.hover();
    const day = await target.getAttribute('data-day-button');
    await page.waitForFunction(key => document.querySelector('.gs-month-twin[tabindex="0"]')?.dataset.dayButton === key, day);
    assert.equal(await page.locator('.gs-month-stem [data-kept]').count(), 1, 'the stem was not rebuilt');
    // A sweep over several petals in one frame lands on the last one.
    const keys = await page.evaluate(() => {
      const buttons = [...document.querySelectorAll('.gs-month-twin:not(.is-future)')].slice(4, 8);
      for (const b of buttons) b.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
      return buttons.map(b => b.dataset.dayButton);
    });
    await page.waitForFunction(key => document.querySelector('.gs-month-twin[tabindex="0"]')?.dataset.dayButton === key, keys.at(-1));
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});

test('chart markers and crossed cells can be set with the keyboard alone', async () => {
  const { page, errors, close } = await openGarden();
  await openMonth(page);
  await page.locator('.gs-month-chart').click();
  const sheet = page.locator('.dc-scroll');
  await sheet.waitFor();

  // Markers: the tool from the dock, back to the sheet, Enter opens the day's marker editor.
  await page.locator('.dc-tool[data-tool="markers"]').focus();
  await page.keyboard.press('Enter');
  await sheet.focus();
  await page.keyboard.press('Enter');
  await page.locator('#markersModal:not(.hidden)').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('#markersModal.hidden').waitFor({ state: 'attached' });
  await page.locator('.dc-dock-done').click();

  // Cross cells: Up picks the cell above, Enter crosses it, Save stores it.
  await page.locator('.dc-tool[data-tool="cross"]').focus();
  await page.keyboard.press('Enter');
  await sheet.focus();
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowUp');
  const cursor = page.locator('.dc-cell-cursor');
  assert.equal(await cursor.evaluate(el => getComputedStyle(el).opacity), '1', 'the keyboard cell is visible');
  const crossesBefore = await page.locator('.dc-cross').count();
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('.dc-cross').count(), crossesBefore + 1);
  await page.locator('.dc-dock-save').click();
  await page.getByText('Crossed cells saved.').first().waitFor();
  const maps = await storedMaps(page);
  const entries = maps[await activeMapId(page)].entries;
  assert.ok(Object.values(entries).some(entry => entry.crossedChartTemps?.length), 'a crossed cell is stored');
  assert.deepEqual(errors, []);
  await close();
});

/** WCAG contrast ratio of two opaque CSS rgb() colours. */
function contrastRatio(a, b) {
  const luminance = color => {
    const [r, g, bl] = color.match(/[\d.]+/g).slice(0, 3).map(Number).map(value => {
      const c = value / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

test('the chart dock prompt is readable on its ink strip in dark and light mode', async () => {
  for (const theme of ['dark', 'light']) {
    const { page, errors, close } = await openGarden({ theme });
    await openMonth(page);
    await page.locator('.gs-month-chart').click();
    for (const tool of ['coverline', 'markers', 'cross']) {
      await page.locator(`.dc-tool[data-tool="${tool}"]`).click();
      const { text, ground } = await page.locator('.dc-prompt').evaluate(prompt => ({
        text: getComputedStyle(prompt).color,
        ground: getComputedStyle(prompt.closest('.dc-dock')).backgroundColor,
      }));
      assert.ok(contrastRatio(text, ground) >= 4.5, `${theme} ${tool} prompt ${text} on ${ground}`);
      await page.locator('.dc-dock-cancel').click();
    }
    assert.deepEqual(errors, []);
    await close();
  }
});

test('the fertile range calendar shows its weekdays and day numbers in dark and light mode', async () => {
  for (const theme of ['dark', 'light']) {
    const { page, errors, close } = await openGarden({ theme });
    await openMonth(page);
    await page.locator('.gs-month-chart').click();
    await page.locator('.dc-tool[data-tool="fertile"]').click();
    await page.locator('#fertileRangeModal:not(.hidden) #fertileRangeCalendar button.day').first().waitFor();
    const days = await page.locator('#fertileRangeCalendar button.day').evaluateAll(buttons => {
      // Computed colours can come as oklab(); a 1 px canvas turns any CSS colour into rgb().
      const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      const rgb = color => {
        pen.clearRect(0, 0, 1, 1);
        pen.fillStyle = color;
        pen.fillRect(0, 0, 1, 1);
        const [r, g, b] = pen.getImageData(0, 0, 1, 1).data;
        return `rgb(${r}, ${g}, ${b})`;
      };
      const card = getComputedStyle(buttons[0].closest('.modal-card')).backgroundColor;
      const weekdays = [...document.querySelectorAll('#fertileRangeModal .calendar-weekday')].map(label => ({
        day: label.textContent.trim(),
        text: rgb(getComputedStyle(label).color),
        ground: rgb(card),
      }));
      return [...weekdays, ...buttons.map(button => ({
        day: button.textContent.trim(),
        text: rgb(getComputedStyle(button).color),
        ground: rgb(getComputedStyle(button).backgroundColor),
      }))];
    });
    assert.ok(days.length >= 35);
    for (const { day, text, ground } of days) {
      assert.ok(contrastRatio(text, ground) >= 4.5, `${theme} day ${day}: ${text} on ${ground}`);
    }
    assert.deepEqual(errors, []);
    await close();
  }
});

test('on a phone the month panel text stops above the torn paper edge', async () => {
  const { page, errors, close } = await openGarden({ width: 320, height: 700, theme: 'dark' });
  await openMonth(page);
  const { column, paper } = await page.locator('.gs-month-content').evaluate(content => ({
    column: content.getBoundingClientRect().bottom,
    paper: content.closest('.gs-month-panel').getBoundingClientRect().bottom,
  }));
  assert.ok(paper - column >= 20, `the scrolling column ends ${paper - column}px above the panel edge`);
  assert.deepEqual(errors, []);
  await close();
});

async function openChart(page) {
  await openMonth(page);
  await page.locator('.gs-month-chart').click();
  await page.locator('.dc-scroll').waitFor();
}

test('a reload on the chart page opens the chart again', async () => {
  const { page, errors, close } = await openGarden();
  await openChart(page);
  await page.reload();
  await page.locator('.dc-scroll').waitFor();
  assert.deepEqual(errors, []);
  await close();
});

test('chart tools: a second click undoes a crossed cell, and a tool started below the chart brings it into view', async () => {
  const { page, errors, close } = await openGarden();
  await openChart(page);
  const box = await page.locator('.dc-sheet').boundingBox();
  await page.locator('.dc-tool[data-tool="cross"]').click();
  const crosses = () => page.locator('.dc-cross').count();
  const before = await crosses();
  // The top cell: crossing it must not rescale the plot under the pointer.
  await page.mouse.click(box.x + 70, box.y + 100);
  assert.equal(await crosses(), before + 1);
  await page.mouse.click(box.x + 70, box.y + 100);
  assert.equal(await crosses(), before, 'the same cell is uncrossed');
  await page.locator('.dc-dock-cancel').click();

  await page.evaluate(() => { const scene = document.querySelector('.dc-scene'); scene.scrollTop = scene.scrollHeight; });
  await page.locator('.dc-tool[data-tool="coverline"]').click();
  await page.waitForFunction(() => {
    const plot = document.querySelector('.dc-sheet').getBoundingClientRect();
    return plot.top >= 0 && plot.top < innerHeight / 2;
  });
  assert.deepEqual(errors, []);
  await close();
});

test('on a phone a coverline follows the finger without scrolling the page', async () => {
  const { page, errors, close } = await openGarden({ width: 390, height: 844, touch: true });
  await openChart(page);
  await page.locator('.dc-tool[data-tool="coverline"]').tap();
  const box = await page.locator('.dc-sheet').boundingBox();
  // Placed left of the screen's middle, so the line reaches well across the screen.
  await page.touchscreen.tap(160, box.y + 220);
  const lineY = () => page.evaluate(() => Number(/M[\d.]+,([\d.]+)H/.exec(document.querySelector('.dc-cover-layer').innerHTML)[1]));
  const scrolled = () => page.evaluate(() => document.querySelector('.dc-scene').scrollTop);
  const fromY = await lineY();
  const startScroll = await scrolled();
  const cdp = await page.context().newCDPSession(page);
  // On the line, right of where it was placed (clear of its end handle) and inside the screen.
  const x = 290;
  const y = box.y + fromY;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let step = 1; step <= 10; step += 1) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - step * 5 }] });
    await page.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  assert.equal(await scrolled(), startScroll, 'the page stays put');
  const toY = await lineY();
  assert.ok(Math.abs(fromY - 50 - toY) <= 10, `the line is under the finger (${fromY} -> ${toY})`);
  assert.deepEqual(errors, []);
  await close();
});

test('on a phone the chart reads days under a held finger, zooms with two fingers and swipes between cycles', async () => {
  const { page, errors, close } = await openGarden({ width: 390, height: 780, touch: true });
  await page.addInitScript(() => { window.buzzes = []; navigator.vibrate = pattern => { window.buzzes.push(pattern); return true; }; });
  await page.goto(`${harness.base}/?ui=d&demo=garden`);
  await page.locator('.gs-title-word').first().waitFor();
  await openChart(page);
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  await page.evaluate(() => document.querySelector('.dc-scene').scrollTo(0, 300));
  const box = await page.locator('.dc-scroll').boundingBox();
  const y = box.y + 150;

  // Hold, then slide: the day under the finger is read out and chosen on release.
  const before = await page.locator('.dc-readout-date').textContent();
  await touch('touchStart', [[box.x + 20, y]]);
  await page.waitForTimeout(450);
  for (let step = 1; step <= 6; step += 1) await touch('touchMove', [[box.x + 20 + step * 12, y]]);
  assert.ok(await page.locator('.dc-scene.is-scrubbing').count(), 'the held finger reads days');
  assert.match(await page.locator('.dc-scrub').textContent(), /°C|–/);
  await touch('touchEnd', []);
  assert.notEqual(await page.locator('.dc-readout-date').textContent(), before, 'the day under the finger is chosen');
  assert.ok(await page.locator('.dc-scene.has-daybar').count(), 'the day bar shows while the readout is scrolled away');

  // Two fingers spread: the zoom level lands where the fingers asked for.
  const middle = box.x + box.width / 2;
  await touch('touchStart', [[middle - 30, y], [middle + 30, y]]);
  for (let step = 1; step <= 6; step += 1) await touch('touchMove', [[middle - 30 - step * 6, y], [middle + 30 + step * 6, y]]);
  await touch('touchEnd', []);
  assert.notEqual(await page.locator('.dc-chart-zoom .dc-zoom-label').textContent(), '100 %');

  // A swipe over the heading steps to the cycle before.
  await page.evaluate(() => document.querySelector('.dc-scene').scrollTo(0, 0));
  const title = await page.locator('.dc-title').textContent();
  await touch('touchStart', [[60, 120]]);
  for (let step = 1; step <= 6; step += 1) await touch('touchMove', [[60 + step * 30, 122]]);
  await touch('touchEnd', []);
  await page.waitForFunction(previous => document.querySelector('.dc-title').textContent !== previous, title);
  assert.ok((await page.evaluate(() => window.buzzes.length)) > 3, 'the gestures answer with vibrations');
  assert.deepEqual(errors, []);
  await close();
});

/** A finger drag from (x1, y1) to (x2, y2) through the browser's touch input. */
async function drag(page, [x1, y1], [x2, y2], steps = 10) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x1, y: y1 }] });
  for (let step = 1; step <= steps; step += 1) {
    const at = step / steps;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x1 + (x2 - x1) * at, y: y1 + (y2 - y1) * at }] });
    await page.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

test('on a phone a swipe walks the days, a vertical drag still scrolls, and a sheet closes when pulled down', async () => {
  const { page, errors, close } = await openGarden({ width: 390, height: 844, touch: true });
  await page.evaluate(() => { navigator.vibrate = pattern => { (window.buzz ||= []).push(pattern); return true; }; });
  await openMonth(page);
  const monthDay = () => page.locator('.gs-month-date').innerText();
  // The fan opens on today; earlier days lie to the right, so the finger runs right along the petals.
  const today = await monthDay();
  await drag(page, [140, 700], [260, 700]);
  assert.notEqual(await monthDay(), today, 'the fan stepped to an earlier day');
  // A person's next tap comes a moment later; a tap in the same instant can land as a fling stop.
  await page.waitForTimeout(300);
  await page.getByRole('navigation', { name: 'Day actions' }).getByRole('button', { name: 'Open petal' }).tap();
  await page.locator('.gs-day-save').waitFor();
  const heading = () => page.locator('.gs-day-heading').innerText();
  const before = await heading();
  // Swipe over a section bar: a swipe that starts on a field is left to the field.
  const barBox = await page.locator('.gs-day-bar').first().boundingBox();
  const y = Math.round(barBox.y + barBox.height / 2);
  await drag(page, [300, y], [90, y + 5]);
  await page.waitForFunction(text => document.querySelector('.gs-day-heading')?.innerText !== text, before);
  const next = await heading();
  await drag(page, [90, y], [300, y + 5]);
  await page.waitForFunction(text => document.querySelector('.gs-day-heading')?.innerText === text, before);
  assert.notEqual(next, before);
  // Near the screen edge the phone's back gesture wins: nothing steps.
  await drag(page, [8, y], [220, y + 5]);
  assert.equal(await heading(), before, 'an edge swipe is left to the system');
  // Up and down is still the page's scroll.
  const scroll = () => page.evaluate(() => document.querySelector('[data-day-scroll]').scrollTop);
  await drag(page, [200, 700], [204, 300]);
  assert.ok(await scroll() > 0, 'the form scrolled');
  assert.equal(await heading(), before);
  assert.ok((await page.evaluate(() => window.buzz?.length ?? 0)) >= 2, 'steps answer with a vibration');
  // Settings opens as a bottom sheet; a pull down closes it. (A tap during the scroll's fling only stops it.)
  await page.waitForTimeout(800);
  await page.getByRole('button', { name: 'Settings' }).tap();
  const sheet = page.locator('dialog.gs-settings');
  await sheet.waitFor();
  const box = await sheet.boundingBox();
  assert.ok(Math.abs(box.y + box.height - 844) <= 1, 'the sheet stands on the bottom edge');
  await drag(page, [200, box.y + 100], [200, box.y + 320]);
  await page.waitForFunction(() => !document.querySelector('dialog.gs-settings').open);
  assert.deepEqual(errors, []);
  await close();
});

test('on a phone the garden and the month keep their actions in a tab bar under the thumb', async () => {
  const { page, errors, close } = await openGarden({ width: 390, height: 844, touch: true });
  await page.getByRole('button', { name: 'Enter the garden' }).tap();
  const mapBar = page.getByRole('navigation', { name: 'Map actions' });
  await mapBar.waitFor();
  // The flower stays clear: no Edit / Download tags hang on it any more.
  assert.equal(await page.locator('.gs-garden-menuwrap').count(), 0, 'no tags over the flower');
  const barBox = await mapBar.boundingBox();
  assert.ok(Math.abs(barBox.y + barBox.height - 844) <= 1, 'the bar stands on the bottom edge');
  for (const name of ['New map', 'Download map: Demo Map', 'Edit map: Demo Map', 'Open map: Demo Map']) {
    const box = await mapBar.getByRole('button', { name }).boundingBox();
    assert.ok(box.height >= 44, `${name}: ${box.height}px tall`);
  }

  // A second map: the diamonds show both and the plus; a tap brings a map to the front.
  await mapBar.getByRole('button', { name: 'New map' }).tap();
  const sheet = page.locator('dialog.gs-map-sheet');
  await sheet.waitFor();
  await sheet.locator('input[type=text]').first().fill('Second');
  await sheet.getByRole('button', { name: 'Create', exact: true }).tap();
  await sheet.waitFor({ state: 'hidden' });
  const pager = page.getByRole('navigation', { name: 'Map timeline' });
  await page.waitForFunction(() => document.querySelectorAll('.gs-garden-pagerbtn').length === 3);
  await page.waitForTimeout(400);
  await pager.getByRole('button', { name: 'Demo Map' }).tap();
  await page.waitForFunction(() => /^demo map$/i.test(document.querySelector('.gs-garden-pagerbtn.is-on')?.getAttribute('aria-label') ?? ''));
  await page.waitForTimeout(400);

  // Open map opens the centred map's month; its own bar walks the days and opens one.
  await mapBar.getByRole('button', { name: 'Open map: Demo Map' }).tap();
  const dayBar = page.getByRole('navigation', { name: 'Day actions' });
  await dayBar.waitFor();
  await page.waitForTimeout(300);
  const date = () => page.locator('.gs-month-date').innerText();
  const today = await date();
  await dayBar.getByRole('button', { name: 'Previous day' }).tap();
  await page.waitForFunction(text => document.querySelector('.gs-month-date')?.innerText !== text, today);

  // The legend folds away under Key and opens over the fan.
  const legend = page.locator('.gs-month-legend');
  assert.equal(await legend.isVisible(), false, 'the legend starts folded');
  await page.getByRole('button', { name: 'Key' }).tap();
  await legend.waitFor();
  assert.equal(await page.getByRole('button', { name: 'Key' }).getAttribute('aria-expanded'), 'true');
  await legend.tap();
  await legend.waitFor({ state: 'hidden' });

  // Behind the day page the month's bar steps aside for the day page's own Save.
  await dayBar.getByRole('button', { name: 'Open petal' }).tap();
  await page.locator('.gs-day-save').waitFor();
  await dayBar.waitFor({ state: 'hidden' });
  assert.deepEqual(errors, []);
  await close();
});

test('on a phone the day page keeps a section rail: a tap jumps, the read section is lit, filled ones are marked', async () => {
  const { page, errors, close } = await openGarden({ width: 390, height: 844, touch: true });
  await page.evaluate(() => { navigator.vibrate = pattern => { (window.buzz ||= []).push(pattern); return true; }; });
  await openTodayPage(page);
  const rail = page.getByRole('navigation', { name: 'Sections' });
  const item = name => rail.getByRole('button', { name });
  await item('Temperature').waitFor();
  assert.equal(await item('Temperature').getAttribute('aria-current'), 'true');
  // A tap brings the Cervix section under the rail; the date has rolled into the rail.
  await item('Cervix').tap();
  await page.waitForFunction(() => document.querySelectorAll('.gs-day-rail-item')[3].getAttribute('aria-current') === 'true');
  const railBox = await rail.boundingBox();
  const barBox = await page.locator('.gs-day-bar').nth(3).boundingBox();
  assert.ok(Math.abs(barBox.y - (railBox.y + railBox.height)) < 20, 'the section bar sits right under the rail');
  assert.ok(await rail.evaluate(el => el.classList.contains('is-condensed')), 'the day number shows in the rail');
  // Choosing a cervix height marks the section as filled and answers with a vibration.
  const cervixFilled = () => page.evaluate(() => document.querySelectorAll('.gs-day-rail-item')[3].classList.contains('is-filled'));
  const height = page.getByRole('group', { name: 'Height' }).getByRole('button').last();
  await height.tap();
  assert.equal(await height.getAttribute('aria-pressed'), 'true');
  assert.equal(await cervixFilled(), true);
  assert.ok((await page.evaluate(() => window.buzz?.length ?? 0)) >= 1, 'a choice answers with a vibration');
  // Save stands alone in the bottom bar; Clear day waits under the last section.
  const foot = page.locator('.gs-day-foot');
  assert.equal(await foot.getByRole('button', { name: 'Clear day' }).count(), 0);
  assert.equal(await page.locator('[data-day-scroll] .gs-day-clear-end').getByRole('button', { name: 'Clear day' }).count(), 1);
  assert.deepEqual(errors, []);
  await close();
});

test('wide windows keep the flower tags and the month buttons, without a tab bar', async () => {
  const { page, errors, close } = await openGarden();
  await openMonth(page);
  assert.equal(await page.locator('.gs-phone-bar').count(), 0, 'no tab bar on the desktop');
  assert.ok(await page.locator('.gs-month-actions .gs-month-open').isVisible(), 'Open petal stays in the panel');
  assert.ok(await page.locator('.gs-month-panel .gs-month-legend').isVisible(), 'the legend stays open');
  assert.deepEqual(errors, []);
  await close();
});

/** Presses the main mouse button on a list, pulls it by dy in small steps, pauses, lets go. */
async function mouseDrag(page, list, dy) {
  const box = await list.boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(x, y + dy * i / 10);
  await page.waitForTimeout(150); // a pause before letting go: no glide
  await page.mouse.up();
}

test('the time pickers turn by click and drag with the mouse', async () => {
  const { page, errors, close } = await openGarden();
  await openTodayPage(page);
  const field = page.locator('.gs-time-text');
  // The day page moves focus once it has settled in; open the card after that.
  await page.waitForTimeout(1000);
  await page.locator('.gs-time-trigger').click();
  const minutes = page.locator('.gs-time-panel .gs-time-col').nth(1);
  await minutes.waitFor();
  await page.waitForTimeout(300); // the card settles under the field
  const start = await field.inputValue();
  // Pulling the minutes up by five rows leaves five minutes later in the middle.
  await mouseDrag(page, minutes, -200);
  await page.waitForFunction(before => document.querySelector('.gs-time-text').value !== before, start);
  const [hh, mm] = (start || '07:00').split(':').map(Number);
  assert.equal(await field.inputValue(), `${String(hh).padStart(2, '0')}:${String(Math.min(59, mm + 5)).padStart(2, '0')}`);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Close' }).first().click().catch(() => {});

  // The classic drum in the new-map sheet: 40 px rows, minutes in steps of five.
  await page.goto(`${harness.base}/?ui=d`);
  await page.getByRole('button', { name: 'Enter the garden' }).click();
  await page.locator('.gs-stage [aria-label="New map"]:visible').first().click();
  const sheet = page.locator('dialog[open]');
  await sheet.locator('.time-picker-toggle').click();
  const input = sheet.locator('.time-picker input');
  const before = await input.inputValue();
  await mouseDrag(page, sheet.locator('.time-picker-options').nth(0), -80);
  await page.waitForFunction(value => document.querySelector('dialog[open] .time-picker input').value !== value, before);
  const hour = Number((before || '08:00').split(':')[0]);
  assert.equal((await input.inputValue()).slice(0, 2), String(hour + 2).padStart(2, '0'));
  assert.deepEqual(errors, []);
  await close();
});

test('a flower opening into its month never swings petals through the hidden half, and its stem waits for the head', async () => {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844, touch: true }]) {
    const { page, errors, close } = await openGarden({ ...viewport, motion: true });
    await page.getByRole('button', { name: 'Enter the garden' }).click();
    await page.locator('.gs-garden-hit').first().waitFor();
    await page.waitForTimeout(2500);
    await page.evaluate(() => {
      // Samples every frame of the opening: each petal's on-screen angle (its own turn plus the
      // rotator's) and whether the stem shows while the flower is still flying in.
      window.__opening = { worst: 0, stemEarly: false, frames: 0 };
      const angleOf = el => {
        const m = new DOMMatrix(getComputedStyle(el).transform);
        return Math.atan2(m.b, m.a) * 180 / Math.PI;
      };
      const t0 = performance.now();
      const loop = () => {
        const month = document.querySelector('.gs-month');
        const rotator = month?.querySelector('.gs-month-turn');
        if (month && rotator) {
          const o = window.__opening;
          o.frames += 1;
          // The rotator turns through the CSS rotate property, the petals through transform.
          const turn = angleOf(rotator) + (parseFloat(getComputedStyle(rotator).rotate) || 0);
          const settledTurn = innerWidth <= 640 ? 90 : 0;
          for (const anchor of month.querySelectorAll('[data-petal-anchor]')) {
            const g = anchor.parentNode.parentNode;
            // Angle measured from the fan's middle (-90° before the layout turn): the open half is ±90°.
            let a = angleOf(g) + turn - settledTurn + 90;
            a = ((a + 540) % 360) - 180;
            o.worst = Math.max(o.worst, Math.abs(a));
          }
          const flying = month.querySelector('.gs-month-flight')?.getAnimations().some(x => x.playState === 'running');
          const stem = month.querySelector('.gs-month-stem');
          if (flying && stem && Number(getComputedStyle(stem).opacity) > 0.05) o.stemEarly = true;
        }
        if (performance.now() - t0 < 2500) requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    });
    await page.locator('.gs-garden-hit').first().click();
    await page.waitForTimeout(2700);
    const o = await page.evaluate(() => window.__opening);
    assert.ok(o.frames > 10, `sampled ${o.frames} frames`);
    assert.ok(o.worst <= 95, `${viewport.width} px: a petal swung ${o.worst.toFixed(0)}° from the fan's middle`);
    assert.equal(o.stemEarly, false, `${viewport.width} px: the stem showed while the head was still flying in`);
    assert.deepEqual(errors, []);
    await close();
  }
});

test('a window opened from a menu goes back to that menu; a click outside closes them all', async () => {
  const { page, errors, close } = await openGarden();
  const settings = page.locator('dialog.gs-settings');
  const openSettings = async () => {
    await page.locator('.gs-hud-button', { hasText: 'Settings' }).click();
    await settings.waitFor();
  };
  const backTo = async (sheet, menu, row) => {
    await sheet.getByRole('button', { name: 'Back' }).click();
    await sheet.waitFor({ state: 'hidden' });
    await menu.waitFor();
    await page.waitForFunction(label => document.activeElement?.textContent?.trim() === label, row);
  };

  // Settings → What's new → Back, and → Import a map → Esc.
  await openSettings();
  await settings.getByRole('button', { name: "What's new" }).click();
  const news = page.locator('dialog.gs-release');
  await news.waitFor();
  await backTo(news, settings, "What's new");
  await settings.getByRole('button', { name: 'Import a map' }).click();
  const data = page.locator('dialog.gs-data');
  await data.waitFor();
  await page.keyboard.press('Escape');
  await data.waitFor({ state: 'hidden' });
  await settings.waitFor();
  await page.waitForFunction(() => document.activeElement?.textContent?.trim() === 'Import a map');
  await settings.getByRole('button', { name: 'Close' }).click();
  await settings.waitFor({ state: 'hidden' });

  // Opened straight from the HUD, What's new has nothing to go back to.
  await page.locator('.gs-hud-news').click();
  await news.getByRole('button', { name: 'Close' }).click();
  await news.waitFor({ state: 'hidden' });
  assert.equal(await settings.isVisible(), false);

  // A map's menu → Rename map → Back, → Download map → Back, then a click outside closes all.
  await openMonth(page);
  await page.locator('.gs-month-rename').click();
  const menu = page.locator('dialog.gs-map-menu');
  await menu.waitFor();
  await menu.getByRole('button', { name: 'Rename map' }).click();
  const rename = page.locator('dialog.gs-map-sheet');
  await rename.waitFor();
  await backTo(rename, menu, 'Rename map');
  await menu.getByRole('button', { name: 'Download map' }).click();
  await data.waitFor();
  await backTo(data, menu, 'Download map');
  await menu.getByRole('button', { name: 'Download map' }).click();
  await data.waitFor();
  await page.mouse.click(5, 5);
  await data.waitFor({ state: 'hidden' });
  await page.waitForTimeout(300);
  assert.equal(await menu.count(), 0, 'a click outside closes the window and its menu');
  assert.deepEqual(errors, []);
  await close();
});

test('a drop-down inside a label closes on a pick instead of opening again', async () => {
  const { page, errors, close } = await openGarden();
  await page.getByRole('button', { name: 'Enter the garden' }).click();
  await page.getByRole('button', { name: 'New map' }).first().click();
  const sheet = page.locator('dialog.gs-map-sheet');
  await sheet.waitFor();
  // Wait until the sheet has slid into place, so the fixed list opens where the field rests.
  await page.waitForFunction(() => document.getAnimations().every(a => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity));
  const combo = sheet.getByRole('combobox');
  const list = page.locator(`#${await combo.getAttribute('aria-controls')}`);
  await combo.click();
  await list.waitFor();
  await list.getByRole('option', { name: 'Vaginal' }).click();
  await list.waitFor({ state: 'hidden' });
  // The list must stay shut: a click bubbling to the wrapping <label> used to reopen it.
  await page.waitForTimeout(300);
  assert.equal(await combo.getAttribute('aria-expanded'), 'false');
  assert.equal(await list.isVisible(), false);
  assert.equal(await sheet.locator('select[name=measurementMethod]').inputValue(), 'vaginal');
  assert.match(await combo.innerText(), /Vaginal/);
  // The field's caption still opens it, like a native select's label.
  await sheet.getByText('Measurement method', { exact: true }).click();
  await list.waitFor();
  assert.equal(await combo.getAttribute('aria-expanded'), 'true', 'the caption opens the list');
  // A click on the list's padding (no option) neither picks nor toggles it.
  const box = await list.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + 3);
  await page.waitForTimeout(300);
  assert.equal(await combo.getAttribute('aria-expanded'), 'true', 'a click on the padding keeps it open');
  await page.keyboard.press('Escape');
  await list.waitFor({ state: 'hidden' });
  assert.deepEqual(errors, []);
  await close();
});

test('on a phone the chart tools sit in one bar on the bottom edge, zoom sits on the chart and the day actions are thumb-sized', async () => {
  for (const [width, height] of [[390, 844], [320, 640]]) {
    const { page, errors, close } = await openGarden({ width, height, touch: true });
    await openChart(page);
    const dock = page.locator('.dc-dock');
    const bar = await dock.boundingBox();
    assert.ok(Math.abs(bar.y + bar.height - height) <= 1, `${width}: the bar stands on the bottom edge`);
    assert.ok(bar.x <= 0 && bar.width >= width - 1, `${width}: the bar spans the screen`);
    assert.ok(bar.height <= 80, `${width}: one row (${bar.height} px)`);
    const tabs = await dock.locator('button').evaluateAll(buttons => buttons.filter(b => b.offsetParent).map(b => b.getBoundingClientRect()));
    assert.equal(tabs.length, 5, 'four tools and Save Map');
    assert.ok(tabs.every(box => box.height >= 44 && box.width >= 44), `${width}: every tab is thumb-sized`);
    assert.equal(new Set(tabs.map(box => Math.round(box.top))).size, 1, `${width}: the tabs share one row`);
    // Zoom moves onto the chart's corner; pinch has its visible twin there.
    const zoomIn = page.locator('.dc-chart-zoom [data-zoom="1"]');
    assert.ok(await zoomIn.isVisible(), 'zoom sits on the chart');
    await zoomIn.tap();
    await page.waitForFunction(() => document.querySelector('.dc-chart-zoom .dc-zoom-label').textContent !== '100 %');
    // The day's actions and the cycle step are easy to hit.
    for (const selector of ['.dc-readout-actions .dc-link', '.dc-cycle-step:not([hidden])']) {
      const heights = await page.locator(selector).evaluateAll(items => items.map(item => item.getBoundingClientRect().height));
      assert.ok(heights.length && heights.every(h => h >= 44), `${width}: ${selector} ${heights}`);
    }
    // The last of the page is not hidden under the bar.
    await page.evaluate(() => { const scene = document.querySelector('.dc-scene'); scene.scrollTo(0, scene.scrollHeight); });
    const lastBottom = await page.locator('.dc-info .dc-link').last().evaluate(item => item.getBoundingClientRect().bottom);
    assert.ok(lastBottom <= bar.y, `${width}: the page ends above the bar`);
    // A tool turns the bar into its prompt with large actions, still on the bottom edge.
    await dock.locator('[data-tool="coverline"]').tap();
    const prompt = await dock.boundingBox();
    assert.ok(Math.abs(prompt.y + prompt.height - height) <= 1, 'the prompt stands on the bottom edge');
    const actions = await dock.locator('.dc-dock-btn').evaluateAll(items => items.map(item => item.getBoundingClientRect().height));
    assert.ok(actions.every(h => h >= 44), `actions ${actions}`);
    await dock.locator('[data-act="cancel"]').tap();
    assert.deepEqual(errors, []);
    await close();
  }
});
