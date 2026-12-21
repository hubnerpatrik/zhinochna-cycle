import test from 'node:test';
import assert from 'node:assert/strict';
import { matchTypeahead, stepIndex } from '../garden/spring/select-menu.js';

test('garden drop-down: arrow, Home/End and page keys skip disabled options and stop at the ends', () => {
  const disabled = [false, true, false, false, true];
  assert.equal(stepIndex(disabled, 0, 'ArrowDown'), 2, 'the disabled option is skipped');
  assert.equal(stepIndex(disabled, 2, 'ArrowUp'), 0);
  assert.equal(stepIndex(disabled, 0, 'ArrowUp'), 0, 'stays on the first option');
  assert.equal(stepIndex(disabled, 3, 'ArrowDown'), 3, 'stays on the last enabled option');
  assert.equal(stepIndex(disabled, 2, 'Home'), 0);
  assert.equal(stepIndex(disabled, 0, 'End'), 3, 'End lands on the last enabled option');
  assert.equal(stepIndex(disabled, 0, 'PageDown', 3), 3);
  assert.equal(stepIndex(disabled, 3, 'PageUp', 3), 0);
  assert.equal(stepIndex([], 0, 'ArrowDown'), -1);
});

test('garden drop-down: typing jumps to the next matching option, a repeated letter cycles', () => {
  const labels = ['—', 'Alcohol', 'Travel', 'Stress', 'Medication', 'Illness', 'Restless sleep', 'New thermometer', 'Physical activity', 'Other'];
  const disabled = labels.map(() => false);
  assert.equal(matchTypeahead(labels, disabled, 0, 's'), 3);
  assert.equal(matchTypeahead(labels, disabled, 0, 'r'), 6);
  assert.equal(matchTypeahead(labels, disabled, 0, 'res'), 6, 'a longer prefix matches from the current option');
  assert.equal(matchTypeahead(labels, disabled, 3, 'ss'), 3, 'a repeated letter cycles and wraps');
  assert.equal(matchTypeahead(labels, disabled, 0, 'zz'), -1);
  assert.equal(matchTypeahead(labels, labels.map((_, i) => i === 3), 0, 's'), -1, 'disabled options are not chosen');
});
