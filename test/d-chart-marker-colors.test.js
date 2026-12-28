import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MemoryStorage } from './setup.js';

globalThis.localStorage ??= new MemoryStorage();
const { LEDGER_ROWS } = await import('../garden/chart/chart-draw.js');
const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

function luminance(hex) {
  const channels = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const token = (css, name) => css.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`))?.[1];

test('mucus and cervix peak markers in the chart ledger carry their own class', () => {
  const draw = id => LEDGER_ROWS.find(row => row.id === id).draw;
  const column = { markers: { mucus: { value: 'P' }, cervix: { value: '1' } } };
  assert.match(draw('blueMarkerRow')(column, 0, 0), /dc-led-peak--mucus/);
  assert.match(draw('orangeMarkerRow')(column, 0, 0), /dc-led-peak--cervix/);
});

test('the chart paints each marker type in the Markers dialog hue, readable on paper and on night', () => {
  const light = read('styles/spring/chart.css');
  const dark = read('styles/spring/dark-chart.css');
  for (const type of ['bbt', 'mucus', 'cervix']) {
    const onPaper = token(light, `--d-peak-${type}`);
    const onNight = token(dark, `--d-peak-${type}`);
    assert.ok(onPaper && onNight, `--d-peak-${type} missing`);
    assert.ok(contrast(onPaper, '#f6f2e9') >= 4.5, `${type} on paper: ${contrast(onPaper, '#f6f2e9').toFixed(2)}`);
    assert.ok(contrast(onNight, '#121016') >= 4.5, `${type} on night: ${contrast(onNight, '#121016').toFixed(2)}`);
  }
  assert.match(light, /\.dc-bbt-mark\s*\{[^}]*fill:\s*var\(--d-peak-bbt\)/);
  assert.match(light, /\.dc-led-peak--mucus\s*\{[^}]*fill:\s*var\(--d-peak-mucus\)/);
  assert.match(light, /\.dc-led-peak--cervix\s*\{[^}]*fill:\s*var\(--d-peak-cervix\)/);
});
