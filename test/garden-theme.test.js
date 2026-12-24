import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GARDEN_THEMES, THEME_STORAGE_KEY, themePreference, applyGardenTheme } from '../garden/spring/theme.js';
import { messages } from '../i18n/catalog.js';
import { MemoryStorage } from './setup.js';

const src = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('the garden is dark until the person picks the light look, per device', () => {
  assert.deepEqual(GARDEN_THEMES, ['dark', 'light']);
  const storage = new MemoryStorage();
  const theme = themePreference(storage);
  assert.equal(theme.get(), 'dark');
  assert.equal(theme.toggle(), 'light');
  assert.equal(storage.getItem(THEME_STORAGE_KEY), 'light');
  assert.equal(themePreference(storage).get(), 'light');
  assert.equal(theme.toggle(), 'dark');
});

test('an unknown or unreadable saved theme falls back to dark', () => {
  const storage = new MemoryStorage();
  storage.setItem(THEME_STORAGE_KEY, 'sepia');
  assert.equal(themePreference(storage).get(), 'dark');
  assert.equal(themePreference(null).get(), 'dark');
  const broken = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  const theme = themePreference(broken);
  assert.equal(theme.get(), 'dark');
  assert.equal(theme.toggle(), 'light', 'kept for this visit');
});

test('the theme is a data attribute on the root, so the sign-in look and the stage both follow it', () => {
  const root = { dataset: {} };
  applyGardenTheme('light', root);
  assert.equal(root.dataset.gardenTheme, 'light');
  applyGardenTheme('nonsense', root);
  assert.equal(root.dataset.gardenTheme, 'dark');
});

test('the switch is translated and only garden styles read the attribute', () => {
  for (const text of ['Dark look', 'Light look']) assert.equal(messages[text]?.filter(Boolean).length, 3, text);
  assert.doesNotMatch(src('styles/index.css'), /data-garden-theme/);
  assert.match(src('styles/spring/index.css'), /dark\.css/);
});
