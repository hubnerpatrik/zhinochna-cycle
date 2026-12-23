import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { GARDEN_ICONS } from '../garden/spring/icons.js';

const dir = new URL('../garden/spring/', import.meta.url);
const sources = readdirSync(dir).filter(name => name.endsWith('.js')).map(name => readFileSync(new URL(name, dir), 'utf8')).join('\n');

test('the garden draws its own solid, sharp glyphs instead of round-capped line icons', () => {
  for (const [name, paths] of Object.entries(GARDEN_ICONS)) {
    assert.ok(paths.length > 0 && paths.every(d => /^M[\d.\s-]/.test(d) && d.endsWith('Z')), `${name}: closed shapes`);
  }
  for (const file of ['hud.js', 'day-dom.js']) {
    const source = readFileSync(new URL(file, dir), 'utf8');
    assert.match(source, /gardenIcon/, `${file} uses the garden set`);
    assert.doesNotMatch(source, /stroke-linecap', 'round'/, `${file}: no round-capped line icons left`);
  }
});

test('every glyph the garden asks for exists in the set', () => {
  const asked = new Set();
  for (const [, name] of sources.matchAll(/\b(?:icon|svg)\('([a-z-]+)', '(?:gs-|g-)/g)) asked.add(name);
  for (const [, name] of sources.matchAll(/iconName: '([a-z-]+)'/g)) asked.add(name);
  for (const name of ['play', 'pause']) asked.add(name);
  assert.ok(asked.size > 8);
  for (const name of asked) assert.ok(GARDEN_ICONS[name], `missing glyph: ${name}`);
});
