import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lookSwitchMarkup, revealCircle, switchLook, LOOK_SWITCH_MS } from '../ui/look-switch.js';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

function fakeDoc({ transitions = true } = {}) {
  const classes = new Set();
  const animations = [];
  let finish;
  const doc = {
    documentElement: {
      classList: { add: name => classes.add(name), remove: name => classes.delete(name), contains: name => classes.has(name) },
      animate: (keyframes, options) => animations.push({ keyframes, options }),
    },
  };
  if (transitions) {
    doc.startViewTransition = update => {
      const updateCallbackDone = Promise.resolve().then(update);
      const finished = new Promise(resolve => { finish = resolve; });
      return { updateCallbackDone, ready: updateCallbackDone, finished };
    };
  }
  return { doc, classes, animations, finish: () => finish() };
}
const view = { innerWidth: 1000, innerHeight: 600 };
const tick = () => new Promise(resolve => setTimeout(resolve, 0));

test('each button wears the look it leads to and names it', () => {
  const toNew = lookSwitchMarkup('d');
  assert.match(toNew, /class="look-switch look-switch--new" data-look-switch="d"/);
  assert.match(toNew, /<span class="look-switch-label" data-i18n>New look<\/span>/, 'classic screens translate it');
  const toClassic = lookSwitchMarkup('classic', { label: 'Klasické <zobrazení>' });
  assert.match(toClassic, /class="look-switch look-switch--classic" data-look-switch="classic"/);
  assert.match(toClassic, /<span class="look-switch-label">Klasické &#60;zobrazení&#62;<\/span>/, 'a translated label is escaped and not translated again');
  assert.notEqual(toNew.match(/<svg[\s\S]*<\/svg>/)[0], toClassic.match(/<svg[\s\S]*<\/svg>/)[0], 'each carries its own look\'s flower');
});

test('the circle opens from the pressed button and reaches the farthest corner', () => {
  assert.deepEqual(revealCircle({ left: 20, top: 10, width: 40, height: 20 }, 1000, 600), { x: 40, y: 20, radius: Math.ceil(Math.hypot(960, 580)) });
  assert.deepEqual(revealCircle(null, 1000, 600), { x: 500, y: 300, radius: Math.ceil(Math.hypot(500, 300)) }, 'no button: from the middle');
});

test('without View Transitions or with less motion the look simply changes', async () => {
  for (const options of [{ ...fakeDoc({ transitions: false }), reducedMotion: () => false }, { ...fakeDoc(), reducedMotion: () => true }]) {
    let updates = 0;
    await switchLook(() => { updates += 1; }, { doc: options.doc, view, reducedMotion: options.reducedMotion });
    assert.equal(updates, 1);
    assert.equal(options.animations.length, 0);
  }
});

test('the new look opens in a circle from the button, once, and a second press waits for it', async () => {
  const { doc, classes, animations, finish } = fakeDoc();
  let updates = 0;
  const from = { getBoundingClientRect: () => ({ left: 900, top: 20, width: 80, height: 40 }) };
  const first = switchLook(() => { updates += 1; }, { from, doc, view, reducedMotion: () => false });
  assert.ok(classes.has('look-switching'), 'the switch marks the root while it runs');
  const second = switchLook(() => { updates += 1; }, { doc, view, reducedMotion: () => false });
  assert.equal(second, first, 'a second press is the same switch');
  await tick();
  assert.equal(updates, 1);
  assert.equal(animations.length, 1);
  const [{ keyframes, options }] = animations;
  assert.equal(options.pseudoElement, '::view-transition-new(root)');
  assert.equal(options.duration, LOOK_SWITCH_MS);
  assert.match(keyframes.clipPath[0], /^circle\(0px at 940px 40px\)$/);
  assert.match(keyframes.clipPath[1], /^circle\(\d+px at 940px 40px\)$/);
  finish();
  await first;
  assert.ok(!classes.has('look-switching'), 'the mark goes once the picture is done');
});

test('the switch animates only the circle and keeps the tab bar inside the picture', () => {
  const css = read('styles/look-switch.css');
  assert.match(css, /html\.look-switching::view-transition-old\(root\),\s*html\.look-switching::view-transition-new\(root\)\s*\{[^}]*animation:\s*none/);
  assert.match(css, /html\.look-switching \.header-nav\s*\{[^}]*view-transition-name:\s*none/);
  assert.match(read('styles/index.css'), /@import url\("\.\/look-switch\.css"\);/);
});
