import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';

const { messages } = await import('../i18n/catalog.js');

const css = readFileSync(new URL('../styles/d-fonts.css', import.meta.url), 'utf8');
const fontFile = url => new URL(`../public${url}`, import.meta.url);

function faces() {
  return [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map(([, body]) => ({
    family: body.match(/font-family:\s*"([^"]+)"/)[1],
    url: body.match(/url\("([^"]+)"\)/)?.[1],
    local: body.match(/local\("([^"]+)"\)/)?.[1],
    style: body.match(/font-style:\s*(\w+)/)[1],
    weight: body.match(/font-weight:\s*([\d ]+)/)[1].trim(),
    display: body.match(/font-display:\s*(\w+)/)?.[1],
    range: body.match(/unicode-range:\s*([^;]+);/)?.[1],
    body,
  }));
}

function codePoints(range) {
  const points = new Set();
  for (const part of range.split(',')) {
    const [start, end = start] = part.trim().replace(/^U\+/, '').split('-').map(hex => parseInt(hex, 16));
    for (let point = start; point <= end; point += 1) points.add(point);
  }
  return points;
}

const webFaces = () => faces().filter(face => face.url);
const size = url => statSync(fontFile(url)).size;
const file = (stem, subset) => `/fonts/d/${stem}-${subset}.v1.woff2`;

test('every D face is a self-hosted woff2 subset with a unicode-range', () => {
  const list = webFaces();
  assert.ok(list.length >= 9);
  for (const face of list) {
    assert.match(face.url, /^\/fonts\/d\/[\w-]+\.v1\.woff2$/);
    assert.ok(existsSync(fontFile(face.url)), `${face.url} exists`);
    assert.ok(face.range, `${face.url} declares a unicode-range`);
    assert.ok(face.display, `${face.url} declares font-display`);
  }
  for (const licence of ['alegreya', 'playfairdisplay', 'instrumentserif']) {
    assert.ok(existsSync(new URL(`../public/fonts/d/${licence}-OFL.txt`, import.meta.url)), `${licence} OFL ships with the font`);
  }
});

test('Latin and Cyrillic files never overlap, so Czech pages never fetch Cyrillic', () => {
  for (const family of new Set(webFaces().map(face => `${face.family}|${face.style}`))) {
    const [latin, cyrillic] = ['latin', 'cyrillic'].map(subset => webFaces()
      .find(face => `${face.family}|${face.style}` === family && face.url.includes(`-${subset}.`)));
    if (!cyrillic) continue;
    const overlap = [...codePoints(latin.range)].filter(point => codePoints(cyrillic.range).has(point));
    assert.deepEqual(overlap, [], `${family} subsets overlap`);
  }
});

test('Instrument Serif draws digits and their separators only', () => {
  const instrument = webFaces().filter(face => face.family === 'D Instrument Serif');
  assert.equal(instrument.length, 1, 'one file, no Cyrillic');
  const allowed = new Set('0123456789.,:/'.split('').map(char => char.codePointAt(0)));
  for (const point of codePoints(instrument[0].range)) assert.ok(allowed.has(point), `U+${point.toString(16)} is not a numeral`);
});

test('every letter of the cs, sk and uk copy is covered by the body and display faces', () => {
  const letters = [new Set(), new Set(), new Set()];
  for (const translations of Object.values(messages)) {
    translations.forEach((text, index) => {
      for (const char of String(text ?? '')) if (/\p{L}/u.test(char)) letters[index].add(char.codePointAt(0));
    });
  }
  for (const family of ['D Alegreya', 'D Playfair Display']) {
    for (const style of ['normal', 'italic']) {
      const covered = new Set(webFaces().filter(face => face.family === family && face.style === style)
        .flatMap(face => [...codePoints(face.range)]));
      ['cs', 'sk', 'uk'].forEach((language, index) => {
        const missing = [...letters[index]].filter(point => !covered.has(point)).map(point => String.fromCodePoint(point));
        assert.deepEqual(missing, [], `${family} ${style} misses ${language} letters`);
      });
    }
  }
});

test('display faces avoid big layout shifts and body text swaps in on metric-matched fallbacks', () => {
  const display = webFaces().filter(face => face.family === 'D Playfair Display' && face.style === 'normal');
  for (const face of display) assert.equal(face.display, 'optional', 'a swapped 900-weight title is the worst shift');
  for (const face of webFaces().filter(face => face.family === 'D Alegreya')) assert.equal(face.display, 'swap');
  const fallbacks = faces().filter(face => face.local);
  for (const family of new Set(webFaces().map(face => face.family))) {
    const fallback = fallbacks.find(face => face.family === `${family} fallback`);
    assert.ok(fallback, `${family} has a fallback face`);
    for (const property of ['size-adjust', 'ascent-override', 'descent-override']) {
      assert.match(fallback.body, new RegExp(`${property}:\\s*[\\d.]+%`), `${family} fallback sets ${property}`);
    }
  }
});

test('critical D fonts stay within the budget: 110 KB for Czech, 170 KB for Ukrainian', () => {
  // Critical = everything except the secondary italic body face (tech spike §5/§6).
  const critical = ['alegreya', 'playfair-900', 'playfair-700-italic'];
  const latin = critical.reduce((sum, stem) => sum + size(file(stem, 'latin')), 0) + size('/fonts/d/instrument-serif-digits.v1.woff2');
  const cyrillic = critical.reduce((sum, stem) => sum + size(file(stem, 'cyrillic')), 0);
  assert.ok(latin <= 110 * 1024, `cs critical fonts are ${(latin / 1024).toFixed(1)} KB`);
  assert.ok(latin + cyrillic <= 170 * 1024, `uk critical fonts are ${((latin + cyrillic) / 1024).toFixed(1)} KB`);
});
