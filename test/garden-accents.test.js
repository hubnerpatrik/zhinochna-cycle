import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

// The new look reuses classic markup (dialogs, calendars, fields) that reads the classic accent
// tokens. While it is on, every one of them must carry a garden accent, never classic coral/pink.
const styles = new URL('../styles/', import.meta.url);
const spring = new URL('spring/', styles);
const strip = css => css.replace(/\/\*[\s\S]*?\*\//g, '');
const ACCENT = /^--(action[\w-]*|accent|focus-ring|danger[\w-]*)$/;

function declared(css, selector) {
  const body = [...strip(css).matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .find(([, sel]) => sel.trim() === selector)?.[2] ?? '';
  return new Map([...body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map(([, name, value]) => [name, value.trim()]));
}

const classicAccents = [...strip(readFileSync(new URL('tokens.css', styles), 'utf8')).split('@media')[0]
  .matchAll(/(--[\w-]+)\s*:/g)].map(m => m[1]).filter(name => ACCENT.test(name));
const accentsFile = new URL('accents.css', spring);

test('every classic accent token is swapped for a garden one in both themes of the new look', () => {
  assert.ok(existsSync(accentsFile), 'styles/spring/accents.css is missing');
  const css = readFileSync(accentsFile, 'utf8');
  for (const selector of ['html.d-active', 'html.d-active[data-garden-theme="dark"]']) {
    const tokens = declared(css, selector);
    const missing = classicAccents.filter(name => !tokens.has(name));
    assert.deepEqual(missing, [], `${selector} leaves classic accents: ${missing.join(', ')}`);
  }
});

test('text selection and carets in the new look do not use the classic accent', () => {
  const css = strip(readFileSync(accentsFile, 'utf8'));
  assert.match(css, /html\.d-active ::selection\s*\{[^}]*background:\s*var\(--action-tint\)/);
  assert.match(css, /html\.d-active :is\(input, textarea\)\s*\{[^}]*caret-color:\s*currentColor/);
});

test('no garden stylesheet sets an accent token to a pink or coral colour', () => {
  const offenders = [];
  for (const name of readdirSync(spring).filter(file => file.endsWith('.css'))) {
    const css = strip(readFileSync(new URL(name, spring), 'utf8'));
    for (const [, token, value] of css.matchAll(/(--action[\w-]*|--accent)\s*:\s*([^;]+);/g)) {
      if (/#(f2a7b8|f8d3db|e0674f|c84a32|ad3e29|fdeae4|6b1f33)\b/i.test(value) && !/look-switch--classic/.test(css.slice(0, css.indexOf(value)).split('}').pop())) offenders.push(`${name}: ${token}: ${value}`);
    }
  }
  assert.deepEqual(offenders, []);
});

test('accents.css loads after the classic dialog styles it overrides', () => {
  const imports = [...readFileSync(new URL('index.css', spring), 'utf8').matchAll(/@import url\("\.\/([^"]+)"\)/g)].map(m => m[1]);
  assert.ok(imports.indexOf('accents.css') > imports.indexOf('classic-sheets.css'));
});

test('the classic field hover (white box, grey border) does not reach the new look', () => {
  const css = strip(readFileSync(new URL('theme.css', styles), 'utf8'));
  const hover = [...css.matchAll(/([^{}]+)\{[^{}]*\}/g)].map(m => m[1]).filter(sel => /\b(input|select):hover/.test(sel));
  assert.ok(hover.length > 0);
  for (const selector of hover) for (const part of selector.split(',')) {
    if (/^\s*(input|select):hover/.test(part.trim()) || /@media[^]*?(input|select):hover/.test(part)) assert.match(part, /html:not\(\.d-active\)/, part.trim());
  }
});
