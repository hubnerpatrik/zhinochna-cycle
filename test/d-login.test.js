import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const { armFlight, takeFlight, disarmFlight, isFlightArmed, loginPose, flightPoint, loginMonth } = await import('../garden/v3/handoff.js');
const { messages } = await import('../i18n/catalog.js').catch(() => ({ messages: null }));

test('the sign-in gerbera hands its place to the garden once, and only when armed', () => {
  disarmFlight();
  assert.equal(takeFlight({ fly: true }), null, 'nothing to take before sign-in');
  const calls = [];
  const pose = { x: 10, y: 20, rot: -4, s: 3 };
  armFlight(pose, fly => calls.push(fly));
  assert.equal(isFlightArmed(), true);
  assert.deepEqual(takeFlight({ fly: true }), pose);
  assert.deepEqual(calls, [true], 'the sign-in screen hears that the garden took the flower');
  assert.equal(takeFlight({ fly: true }), null, 'a second scene never flies the same flower');
  armFlight(pose, fly => calls.push(fly));
  disarmFlight();
  assert.equal(takeFlight({ fly: false }), null, 'a failed sign-in disarms the flight');
  assert.deepEqual(calls, [true]);
});

test('the sign-in gerbera sits left of the form and flies on a lifted arc', () => {
  const pose = loginPose(1440, 900);
  assert.ok(pose.x < 1440 / 2, 'left half');
  assert.equal(pose.y, 450);
  const to = { x: 840, y: 430, rot: 4, s: 1.1 };
  assert.deepEqual(flightPoint(pose, to, 72, 0), pose);
  const end = flightPoint(pose, to, 72, 1);
  for (const key of ['x', 'y', 'rot', 's']) assert.ok(Math.abs(end[key] - to[key]) < 1e-9, key);
  const middle = flightPoint(pose, to, 72, 0.5);
  assert.ok(middle.y < Math.min(pose.y, to.y), 'the arc lifts above both ends');
  assert.ok(Math.abs(middle.s - Math.sqrt(pose.s * to.s)) < 1e-9, 'the size shrinks evenly, not linearly');
});

test('the sign-in gerbera has one petal per day of today\'s month and shows no data', () => {
  const month = loginMonth('2026-12-17');
  assert.equal(month.key, '2026-12');
  assert.equal(month.days.length, 31);
  assert.equal(loginMonth('2027-02-03').days.length, 28);
  assert.ok(month.days.every(day => day.hasRecord && !day.bleeding && !day.userMark && !day.isFuture && day.cycle == null));
  // Every petal turns to its own place round the heart, as in the garden (not one stack at the top).
  assert.match(read('garden/v3/login-scene.js'), /petalTurnRules\(/);
});

test('Variant D sign-in is a lazy, presentation-only branch; classic loads nothing more', () => {
  const auth = read('views/auth.js');
  assert.doesNotMatch(auth, /^import[^;]*garden\//m, 'no static import of D code from the auth view');
  assert.match(auth, /import\(["']\.\.\/garden\/v3\/login-scene\.js["']\)/);
  assert.match(auth, /d-desktop/);
  const bootstrap = read('bootstrap.js');
  assert.match(bootstrap, /if \(!leaveAuthView\(root\)\) root\.classList\.add\("hidden"\)/);
  const scene = read('garden/v3/login-scene.js');
  assert.doesNotMatch(scene, /\.style\.|\.style\s*=|setProperty\(|\binfinite\b/);
  assert.match(read('garden/v3/stage.js'), /takeFlight\(/);
});

test('the D sign-in has stroke-only inputs, no disclaimer and calm motion', () => {
  const css = read('styles/d-login.css').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.match(css, /border:\s*0[\s\S]*border-bottom:/);
  assert.match(css, /\.auth-note\s*\{[^}]*display:\s*none/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.doesNotMatch(css, /#[0-9a-fA-F]{3,8}\b|\binfinite\b/);
  const outsideHover = css.replace(/@media \(hover: hover\)\s*\{(?:[^{}]*\{[^{}]*\})*\s*\}/g, '');
  for (const [, selectors] of outsideHover.matchAll(/([^{}]+)\{[^{}]*\}/g)) {
    if (/:hover/.test(selectors)) assert.fail(`${selectors.trim()} hovers outside @media (hover: hover)`);
  }
});

test('the D sign-in tagline is translated', () => {
  const auth = read('i18n/auth.js');
  assert.match(auth, /'Your cycle, day by day, as a garden\.': \['[^']+', '[^']+', '[^']+'\]/);
  if (messages) assert.equal(messages['Your cycle, day by day, as a garden.']?.length, 3);
});
