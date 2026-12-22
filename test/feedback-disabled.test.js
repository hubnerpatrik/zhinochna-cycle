import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FEEDBACK_ENABLED } from '../feature-flags.js';
import handler from '../api/feedback.js';

function fakeResponse() {
  return {
    statusCode: 0, headers: {}, body: undefined,
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

test('in-app feedback is switched off', () => {
  assert.equal(FEEDBACK_ENABLED, false);
});

test('the app mounts the feedback button only when feedback is enabled', () => {
  const bootstrap = readFileSync(new URL('../bootstrap.js', import.meta.url), 'utf8');
  assert.match(bootstrap, /if \(FEEDBACK_ENABLED\) setupFeedback\(/);
});

test('the feedback endpoint answers 404 without touching storage while disabled', async () => {
  const response = fakeResponse();
  await handler({ method: 'GET', headers: {}, query: {} }, response);
  assert.equal(response.statusCode, 404);
  assert.deepEqual(response.body, { error: 'feedback_disabled' });
  assert.equal(response.headers['Cache-Control'], 'no-store');
});
