import test from 'node:test';
import assert from 'node:assert/strict';
import { keyboardInset, sheetOverflows } from '../garden/spring/phone-sheets.js';

test('the on-screen keyboard inset is the part of the layout viewport the visual viewport lost at the bottom', () => {
  assert.equal(keyboardInset({ layoutHeight: 844, visualHeight: 844, visualTop: 0 }), 0);
  assert.equal(keyboardInset({ layoutHeight: 844, visualHeight: 500, visualTop: 0 }), 344);
  // A visual viewport scrolled down by the browser still leaves the keyboard's height below it.
  assert.equal(keyboardInset({ layoutHeight: 844, visualHeight: 500, visualTop: 120 }), 224);
});

test('small differences (browser bars, pinch zoom rounding) are not a keyboard', () => {
  assert.equal(keyboardInset({ layoutHeight: 844, visualHeight: 790, visualTop: 0 }), 0);
  assert.equal(keyboardInset({ layoutHeight: 844, visualHeight: 860, visualTop: 0 }), 0);
  assert.equal(keyboardInset({ layoutHeight: 0, visualHeight: 0, visualTop: 0 }), 0);
});

test('a sheet overflows only when its content is taller than its box', () => {
  assert.equal(sheetOverflows({ scrollHeight: 600, clientHeight: 600 }), false);
  assert.equal(sheetOverflows({ scrollHeight: 601, clientHeight: 600 }), false);
  assert.equal(sheetOverflows({ scrollHeight: 640, clientHeight: 600 }), true);
});
