import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GARDEN_TIPS, TIPS_STORAGE_KEY, tipsPreference } from '../garden/spring/tips.js';
import { messages } from '../i18n/catalog.js';
import { MemoryStorage } from './setup.js';

const src = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('each scene has a few short tips, translated, about using the app only', () => {
  assert.deepEqual(Object.keys(GARDEN_TIPS), ['title', 'garden', 'month', 'day', 'chart']);
  for (const [scene, { title, steps }] of Object.entries(GARDEN_TIPS)) {
    assert.ok(steps.length >= 1 && steps.length <= 3, `${scene}: at most three tips`);
    for (const text of [title, ...steps]) {
      assert.equal(messages[text]?.filter(Boolean).length, 3, text);
      // An educational tool: tips explain the controls, never fertility, contraception or advice.
      assert.doesNotMatch(text, /contracept|safe day|pregnan|ovulat|you should/i, text);
    }
  }
  for (const text of ['Tip', 'Next tip', 'Got it', 'Skip tips', 'Show tips', 'Hide tips']) {
    assert.equal(messages[text]?.filter(Boolean).length, 3, text);
  }
});

test('a scene\'s tips show once per device, until tips are switched off or back on', () => {
  const storage = new MemoryStorage();
  const tips = tipsPreference(storage);
  assert.equal(tips.enabled(), true);
  assert.equal(tips.shouldShow('garden'), true);
  tips.markSeen('garden');
  assert.equal(tips.shouldShow('garden'), false);
  assert.equal(tipsPreference(storage).shouldShow('garden'), false, 'kept on this device');
  assert.equal(tips.shouldShow('month'), true);
  tips.setEnabled(false);
  assert.equal(tips.shouldShow('month'), false, 'Skip tips switches all of them off');
  tips.setEnabled(true);
  assert.equal(tips.shouldShow('garden'), true, 'switching them on again starts over');
  assert.equal(tips.shouldShow('nowhere'), false);
  storage.setItem(TIPS_STORAGE_KEY, '{broken');
  assert.equal(tipsPreference(storage).shouldShow('day'), true, 'a broken value means fresh tips');
});

test('blocked storage never stops the garden', () => {
  const tips = tipsPreference({ getItem() { throw Error(); }, setItem() { throw Error(); } });
  assert.equal(tips.shouldShow('title'), true);
  tips.markSeen('title');
  assert.equal(tips.shouldShow('title'), false, 'remembered for this visit');
});

test('the stage shows tips after a scene change and Settings switches them', () => {
  const stage = src('garden/spring/stage.js');
  assert.match(stage, /createTips\(/);
  assert.match(stage, /tips\.sceneChanged\(s\.scene\)/);
  const hud = src('garden/spring/hud.js');
  assert.match(hud, /t\(tipsOn \? 'Hide tips' : 'Show tips'\)/, 'Settings row toggles the tips');
  const ui = src('garden/spring/tips.js');
  assert.match(ui, /dialog\[open\]/, 'never over an open dialog (first profile setup, sheets)');
  assert.match(ui, /prefers-reduced-motion|matchMedia/, 'respects reduced motion');
});
