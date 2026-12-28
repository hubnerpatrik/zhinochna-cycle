import test from 'node:test';
import assert from 'node:assert/strict';
import { TEMP_FACTORS } from '../core.js';
import { ENTRY_ENUMS } from '../data-validation.js';
import { BLEEDING_LABELS } from '../ui/bleeding-icons.js';
import { OBSERVATION_LABELS } from '../ui/observation-labels.js';

// Both looks build their day options from these label lists, so every value the
// data model accepts must have exactly one label here.
const valuesOf = labels => new Set(['', ...Object.keys(labels)]);

test('day option labels cover exactly the values the data model stores', () => {
  assert.deepEqual(valuesOf(TEMP_FACTORS), ENTRY_ENUMS.tempFactors);
  assert.deepEqual(valuesOf(BLEEDING_LABELS), ENTRY_ENUMS.bleedingIntensity);
  for (const field of ['sensation', 'consistency', 'color', 'cervixFirmness', 'cervixHeight', 'cervixOpenness']) {
    assert.deepEqual(valuesOf(OBSERVATION_LABELS[field]), ENTRY_ENUMS[field], field);
  }
});
