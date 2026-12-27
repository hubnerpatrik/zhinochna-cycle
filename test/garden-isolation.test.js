import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

// The garden's stylesheet stays loaded after a live switch back to the classic look, so none
// of its rules may reach a classic element unless the garden is on.
const dir = new URL('../styles/spring/', import.meta.url);
const GARDEN = /theme-d|d-active|data-garden-theme|\.(gs|dc|ga|g)-|look-switch|#garden-stage/;
const ON = /theme-d|d-active|data-garden-theme|\.gs-stage/;
// A classic class inside a garden-owned container (e.g. the garden's profile sheet) stays in the garden.
const insideGarden = selector => /^[^\s>+~]*\.(gs|dc|ga)-/.test(selector);
const CLASSIC = /(^|[\s>+~(,])(dialog\b|\.modal\b|\.modal-|\.map-dialog|\.cycle-summary-dialog|\.profile-details-dialog|\.mobile-tools-list|\.btn\b|#toast|#trackerApp|\.app-header|\.screen-hero)/;

function splitTop(selector) {
  const parts = [];
  let depth = 0;
  let current = '';
  for (const ch of selector) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) { parts.push(current); current = ''; } else current += ch;
  }
  return [...parts, current].map(part => part.trim()).filter(Boolean);
}

function selectors(css) {
  const out = [];
  const stack = [];
  let buffer = '';
  for (const ch of css.replace(/\/\*[\s\S]*?\*\//g, '')) {
    if (ch === '{') {
      const selector = buffer.trim();
      buffer = '';
      const inAtBlock = stack.some(s => /^@(keyframes|font-face|property)/.test(s));
      stack.push(selector);
      if (selector.startsWith('@') || inAtBlock || /^(from|to|[\d.]+%)/.test(selector)) continue;
      const parents = stack.slice(0, -1).filter(s => !s.startsWith('@'));
      for (const part of splitTop(selector)) out.push([...parents, part].join(' ').replace(/\s+/g, ' '));
    } else if (ch === '}') { stack.pop(); buffer = ''; } else if (ch === ';') buffer = ''; else buffer += ch;
  }
  return out;
}

test('every garden style rule is scoped to the garden, and rules that reach classic elements only apply while it is on', () => {
  const offenders = [];
  for (const name of readdirSync(dir).filter(file => file.endsWith('.css'))) {
    for (const selector of selectors(readFileSync(new URL(name, dir), 'utf8'))) {
      if (!GARDEN.test(selector)) offenders.push(`${name}: ${selector} (not a garden selector)`);
      else if (CLASSIC.test(selector) && !ON.test(selector) && !insideGarden(selector)) offenders.push(`${name}: ${selector} (reaches classic without d-active)`);
    }
  }
  assert.deepEqual(offenders, []);
});
