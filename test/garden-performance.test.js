import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { animateProp, animateTo, setTo, stop } from '../garden/spring/motion.js';

const src = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const flat = css => css.replace(/\s+/g, ' ');

/** A stand-in element whose animations are finished or stopped by hand; `progress` is their eased progress. */
function fakeElement() {
  const animations = [];
  const el = {
    style: {},
    animate(keyframes, options) {
      let finish;
      const animation = {
        keyframes, options, committed: 0, cancelled: 0, progress: 0,
        finished: new Promise(resolve => { finish = resolve; }),
        effect: { getComputedTiming: () => ({ progress: animation.progress }) },
        commitStyles() { this.committed += 1; },
        cancel() { this.cancelled += 1; },
        finish() { finish(this); },
      };
      animations.push(animation);
      return animation;
    },
  };
  return { el, animations };
}

test('a garden animation that runs to its end keeps its target without forcing a style read', async () => {
  const { el, animations } = fakeElement();
  animateTo(el, { opacity: 0.4, x: 12 }, { duration: 100, easing: 'linear' }, { reduced: false });
  animations[0].finish();
  await animations[0].finished;
  await Promise.resolve();
  assert.equal(animations[0].committed, 0, 'commitStyles recalculates the whole document: not needed at the end');
  assert.equal(animations[0].cancelled, 1);
  assert.equal(el.style.opacity, '0.4');
  assert.equal(el.style.translate, '12px 0px');
});

test('a garden animation retargeted half-way keeps the pose it reached, worked out from its progress', () => {
  const { el, animations } = fakeElement();
  setTo(el, { opacity: 1, x: 0, y: 10, rotate: 0, skewX: 0 });
  animateTo(el, { opacity: 0, x: 40, rotate: -10, skewX: 14 }, { duration: 100, easing: 'linear' }, { reduced: false });
  animations[0].progress = 0.25;
  stop(el);
  assert.equal(animations[0].committed, 0, 'every start value was written by motion itself');
  assert.equal(animations[0].cancelled, 1);
  assert.equal(el.style.opacity, '0.75');
  assert.equal(el.style.translate, '10px 10px');
  assert.equal(el.style.rotate, '-2.5deg');
  assert.equal(el.style.transform, 'skewX(3.5deg)', 'no skew is a skew of 0');
});

test('a value motion never wrote is still read back from the browser', () => {
  const { el, animations } = fakeElement();
  animateTo(el, { opacity: 0 }, { duration: 100, easing: 'linear' }, { reduced: false });
  animations[0].progress = 0.5;
  stop(el);
  assert.equal(animations[0].committed, 1, 'the start came from the stylesheet: only the browser knows it');
  assert.equal(animations[0].cancelled, 1);
});

test('a brush wiped away half-way starts from where it was, without forcing a style read', () => {
  const { el, animations } = fakeElement();
  el.style.clipPath = 'inset(-20% 104% -20% -4%)';
  animateProp(el, 'clipPath', 'inset(-20% -4% -20% -4%)', { duration: 300, easing: 'linear' });
  animations[0].progress = 0.5;
  animateProp(el, 'clipPath', 'inset(-20% 104% -20% -4%)', { duration: 160, easing: 'linear' });
  assert.equal(animations[0].committed, 0, 'typing on the day page retargets brushes on every key: no whole-document recalc');
  assert.equal(animations[0].cancelled, 1);
  assert.equal(el.style.clipPath, 'inset(-20% 50% -20% -4%)');
  assert.equal(animations.length, 2);
});

test('a brush property with no written start is still read back from the browser', () => {
  const { el, animations } = fakeElement();
  animateProp(el, 'opacity', '1', { duration: 50, easing: 'linear' });
  animations[0].progress = 0.5;
  animateProp(el, 'opacity', '0', { duration: 50, easing: 'linear' });
  assert.equal(animations[0].committed, 1);
  assert.equal(animations[0].cancelled, 1);
});

test('a finished brush keeps its keyframe and only retargets its own property', async () => {
  const { el, animations } = fakeElement();
  el.style.opacity = '0';
  animateProp(el, 'opacity', '1', { duration: 50, easing: 'linear' });
  animateProp(el, 'clipPath', 'inset(0%)', { duration: 50, easing: 'linear' });
  animations[0].finish();
  await animations[0].finished;
  await Promise.resolve();
  assert.equal(el.style.opacity, '1');
  assert.equal(animations[0].committed, 0);
  assert.equal(animations[1].cancelled, 0, 'the other property keeps running');
});

test('the month compass turns only while the month is the scene', () => {
  const css = flat(src('styles/spring/month.css'));
  assert.match(css, /\.gs-stage:not\(\[data-scene="month"\]\) \.gs-month-compass > \.gs-atl-compass \{[^}]*animation-play-state: paused/,
    'behind the day page the compass is almost invisible, yet its turn redraws every layer of the stage');
});

test('the garden behind an open map stays a layer about the size of the screen', () => {
  const css = flat(src('styles/spring/garden.css'));
  const decor = css.match(/\.gs-garden-decor \{([^}]*)\}/)?.[1] ?? '';
  assert.match(decor, /overflow: clip/, 'the strand runs far past the screen: unclipped it becomes an 8x screen layer');
  assert.match(decor, /overflow-clip-margin: \d+vw/, 'scaled down behind the month, the strand near the edge must still show');
  assert.match(css, /\.gs-stage:is\(\[data-scene="month"\], \[data-scene="day"\], \[data-scene="chart"\]\) \.gs-garden \.g-sway \{[^}]*animation-play-state: paused/,
    'swaying stems faded behind the month redraw the whole receded garden');
});

test('the sign-in astrolabe turns whole drawings, never groups inside one drawing', () => {
  const css = flat(src('styles/spring/auth.css'));
  const js = src('garden/auth-look.js');
  for (const name of ['ga-ring-outer', 'ga-ring-inner', 'ga-head-turn']) {
    assert.match(css, new RegExp(`\\.${name} \\{ animation: ga-turn`), `${name} keeps turning`);
    assert.match(js, new RegExp(`svg\\('svg', \\{[^}]*class: 'ga-layer ${name}'`), `${name} is its own <svg>, so the turn is composited, not repainted`);
  }
  assert.doesNotMatch(js, /svg\('g', \{ class: 'ga-(ring-outer|ring-inner|head-turn)'/);
});

test('a chart page lets go of the window and the language when it leaves', () => {
  const scene = src('garden/chart/chart-scene.js');
  const page = src('garden/spring/chart-page.js');
  assert.match(scene, /addEventListener\('resize', [^\n]*\{ signal \}/, 'the resize listener can be removed');
  assert.match(scene, /destroy\(\) \{[^}]*abort\(\)[^}]*stopLanguage\(\)/s);
  assert.match(page, /leave\(\) \{[^}]*scene\.destroy\(\)/s, 'each visit builds a new chart: the old one must not stay reachable');
});

test('a petal hover inside the open month moves only the highlighted day', async () => {
  const { createNavStore, onlyFocusDayMoved } = await import('../garden/spring/nav-store.js');
  const nav = createNavStore({ today: () => '2026-12-27', gardenKeys: () => ['map-a'], firstMonth: () => '2026-01' });
  nav.enterGarden('map-a');
  nav.set({ scene: 'month', openMap: 'map-a', openMonth: '2026-12', focusDay: '2026-12-10' });
  let seen = null;
  nav.subscribe((next, prev) => { seen = onlyFocusDayMoved(next, prev); });
  nav.setFocusDay('2026-12-11');
  assert.equal(seen, true, 'the rest of the stage has nothing new to draw');
  nav.setFocusDay('2026-11-30');
  assert.equal(seen, false, 'a bud of the month before turns the flower: a full render');
  nav.set({ scene: 'month', openMonth: '2026-12', focusDay: '2026-12-11' });
  nav.set({ scene: 'day', openDay: '2026-12-11' });
  assert.equal(seen, false);
  nav.set({ focusDay: '2026-12-12' });
  assert.equal(seen, false, 'only inside the month scene');
});

test('a translate the browser shortened still works out half-way', () => {
  const { el, animations } = fakeElement();
  setTo(el, { opacity: 1, x: -14, y: 0 });
  el.style.translate = '-14px';
  animateTo(el, { opacity: 0, x: 0, y: 20 }, { duration: 100, easing: 'linear' }, { reduced: false });
  animations[0].progress = 0.5;
  stop(el);
  assert.equal(animations[0].committed, 0);
  assert.equal(el.style.translate, '-7px 10px');
});

test('drawing the chart reuses its cycle model and never normalises the whole map', () => {
  const scene = src('garden/chart/chart-scene.js');
  assert.match(scene, /const model = activeCycleModel\(\);\s*const all = buildColumns\(model\);/);
  assert.doesNotMatch(scene, /store\.getActiveMap\(\)/, 'getActiveMap() normalises every record of the map');
});
