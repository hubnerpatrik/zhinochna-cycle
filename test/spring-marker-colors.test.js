import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../styles/spring/classic-sheets.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');

const PEAK_TYPES = ['green', 'blue', 'orange']; // BBT, Mucus, Cervix (stored values, not the colours shown)

function luminance(hex) {
  const channels = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function hue(hex) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (!d) return 0;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}

function toneOf(value) {
  const selector = `html.d-active #markersModal button[data-group="markerColor"][data-value="${value}"]`;
  const body = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .find(([, selectors]) => selectors.split(',').some(part => part.replace(/\s+/g, ' ').trim() === selector))?.[2];
  assert.ok(body, `no new-look rule for the ${value} peak type`);
  return {
    tone: body.match(/--marker-tone:\s*(#[0-9a-fA-F]{6})/)?.[1],
    ink: body.match(/--marker-ink:\s*(#[0-9a-fA-F]{6})/)?.[1],
  };
}

test('each peak type in the new-look Markers dialog has its own colour', () => {
  const tones = PEAK_TYPES.map(value => toneOf(value).tone);
  tones.forEach(tone => assert.match(tone ?? '', /^#[0-9a-fA-F]{6}$/));
  assert.equal(new Set(tones.map(t => t.toLowerCase())).size, PEAK_TYPES.length);
});

test('peak type colours keep their labels readable and are neither red nor green', () => {
  for (const value of PEAK_TYPES) {
    const { tone, ink } = toneOf(value);
    assert.ok(contrast(tone, ink) >= 4.5, `${value}: label contrast ${contrast(tone, ink).toFixed(2)}`);
    const h = hue(tone);
    // Red reads as bleeding and green as a fertile day in the petals and the classic legend.
    assert.ok(!(h >= 340 || h < 20), `${value}: hue ${h.toFixed(0)} is red`);
    assert.ok(!(h >= 80 && h < 170), `${value}: hue ${h.toFixed(0)} is green`);
  }
});
