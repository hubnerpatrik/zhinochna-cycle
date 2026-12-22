import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { UNDERLINE_KINDS, UNDERLINE_SHAPES, createUnderline, underlineShape, underlineState } from '../garden/spring/underline.js';

const numbers = d => (d.match(/-?\d+(\.\d+)?/g) || []).map(Number);
const points = d => {
  const n = numbers(d);
  const out = [];
  for (let i = 0; i + 1 < n.length; i += 2) out.push([n[i], n[i + 1]]);
  return out;
};

/** Just enough DOM for createUnderline: elements with classes, attributes and children. */
function fakeDocument() {
  class Node {
    constructor(tag) { this.tagName = tag; this.children = []; this.attributes = {}; this.className = ''; }
    setAttribute(name, value) { this.attributes[name] = String(value); if (name === 'class') this.className = String(value); }
    getAttribute(name) { return this.attributes[name] ?? null; }
    append(...nodes) { this.children.push(...nodes); }
    replaceChildren(...nodes) { this.children = [...nodes]; }
  }
  return { createElement: tag => new Node(tag), createElementNS: (_, tag) => new Node(tag) };
}
const classesOf = node => String(node.className).split(/\s+/).filter(Boolean);
function find(node, cls) {
  const out = [];
  const walk = n => { if (classesOf(n).includes(cls)) out.push(n); n.children?.forEach(walk); };
  walk(node);
  return out;
}

function withDom(t) {
  const previous = { document: globalThis.document, raf: globalThis.requestAnimationFrame, caf: globalThis.cancelAnimationFrame };
  globalThis.document = fakeDocument();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  globalThis.requestAnimationFrame = cb => setTimeout(cb, 16);
  globalThis.cancelAnimationFrame = id => clearTimeout(id);
  t.after(() => {
    globalThis.document = previous.document;
    globalThis.requestAnimationFrame = previous.raf;
    globalThis.cancelAnimationFrame = previous.caf;
  });
}

test('underline: the swathe is a closed, pre-baked path inside its 400 × 60 box', () => {
  assert.ok(UNDERLINE_SHAPES.length >= 3, 'a few shapes so neighbouring rows do not repeat');
  for (const shape of UNDERLINE_SHAPES) {
    for (const d of [shape.body, shape.streaks, ...shape.spatter, ...shape.spatterExtra]) {
      assert.match(d, /^M /);
      assert.match(d.trim(), /Z$/);
      for (const [x, y] of points(d)) {
        assert.ok(x >= 0 && x <= 400, `x ${x} inside the box`);
        assert.ok(y >= 0 && y <= 60, `y ${y} inside the box`);
      }
    }
    const xs = points(shape.body).map(([x]) => x);
    assert.ok(Math.max(...xs) > 380, 'the frayed tail runs out near the right end');
    assert.ok(Math.min(...xs) < 16, 'the frayed head starts near the left end');
    assert.ok(shape.spatter.length >= 3, 'a few spatter drops at the ends');
    assert.equal(shape.strip, undefined, 'no snow strip any more (variant B is gone)');
  }
});

test('underline: shapes are deterministic per seed and differ between seeds', () => {
  assert.deepEqual(underlineShape(2), underlineShape(2));
  assert.equal(underlineShape(UNDERLINE_SHAPES.length + 1), underlineShape(1), 'seeds wrap around the baked set');
  assert.notEqual(UNDERLINE_SHAPES[0].body, UNDERLINE_SHAPES[1].body);
});

test('underline: chosen or focused is "on", a pointer over it is "hover", otherwise "off"', () => {
  assert.equal(underlineState({}), 'off');
  assert.equal(underlineState({ hovered: true }), 'hover');
  assert.equal(underlineState({ focused: true }), 'on');
  assert.equal(underlineState({ selected: true, hovered: true }), 'on');
});

test('underline: each place gets its own combination of swathe, hairline, snow line and spatter', t => {
  withDom(t);
  assert.deepEqual(Object.keys(UNDERLINE_KINDS).sort(), ['heading', 'label', 'option', 'row', 'title']);
  const parts = kind => {
    const { el } = createUnderline({ kind });
    return {
      kind: classesOf(el).includes(`gs-ul--${kind}`),
      line: find(el, 'gs-ul-line').length,
      shine: find(el, 'gs-ul-shine').length,
      streaks: find(el, 'gs-ul-streaks').length,
      extra: find(el, 'gs-ul-extra').length > 0,
      paint: find(el, 'gs-ul-paint').length,
    };
  };
  // Big words: streaked swathe, the snow line inside it and the ink hairline running on past the tail.
  assert.deepEqual(parts('title'), { kind: true, line: 1, shine: 1, streaks: 1, extra: false, paint: 1 });
  assert.deepEqual(parts('heading'), { kind: true, line: 1, shine: 1, streaks: 1, extra: true, paint: 1 });
  // Rows: a slimmer clean swathe, the row's hairline lit in ink (no snow line).
  assert.deepEqual(parts('row'), { kind: true, line: 1, shine: 0, streaks: 0, extra: false, paint: 1 });
  assert.deepEqual(parts('option'), { kind: true, line: 1, shine: 1, streaks: 0, extra: false, paint: 1 });
  // Small labels: a compact swathe with spatter, no hairline to cut its frayed edge.
  assert.deepEqual(parts('label'), { kind: true, line: 0, shine: 0, streaks: 0, extra: true, paint: 1 });
  assert.throws(() => createUnderline({ kind: 'b' }), /kind/);
});

test('underline: state classes — hover lights the hairline only, on adds the swathe', t => {
  withDom(t);
  const ul = createUnderline({ kind: 'row' });
  assert.deepEqual(classesOf(ul.el).filter(c => c.startsWith('is-')), []);
  ul.update({ state: 'hover' });
  assert.deepEqual(classesOf(ul.el).filter(c => c.startsWith('is-')), ['is-hover']);
  ul.update({ state: 'on' });
  assert.deepEqual(classesOf(ul.el).filter(c => c.startsWith('is-')), ['is-hover', 'is-on']);
});

test('underline: paintIn waits two frames so the off pose is styled before the swathe draws in', t => {
  withDom(t);
  const ul = createUnderline({ kind: 'heading' });
  ul.paintIn();
  t.mock.timers.tick(16);
  assert.ok(!classesOf(ul.el).includes('is-on'), 'not yet: one frame is not enough for a freshly inserted element');
  t.mock.timers.tick(16);
  assert.ok(classesOf(ul.el).includes('is-on'));
});

test('underline: a later update cancels a pending paint-in (a leaving caption stays off)', t => {
  withDom(t);
  const ul = createUnderline({ kind: 'heading' });
  ul.paintIn(450);
  t.mock.timers.tick(200);
  ul.update({ state: 'off' });
  for (let i = 0; i < 40; i++) t.mock.timers.tick(25);
  assert.ok(!classesOf(ul.el).includes('is-on'), 'the delayed paint-in must not light a caption that already left');
  ul.paintIn(100);
  ul.paintIn(300);
  t.mock.timers.tick(150);
  assert.ok(!classesOf(ul.el).includes('is-on'), 'only the latest paint-in counts');
  t.mock.timers.tick(200);
  t.mock.timers.tick(16);
  t.mock.timers.tick(16);
  assert.ok(classesOf(ul.el).includes('is-on'));
});

test('underline: the shapes are built once, not on every state change (no restart flash)', t => {
  withDom(t);
  const ul = createUnderline({ kind: 'option' });
  const art = find(ul.el, 'gs-ul-art')[0];
  ul.update({ state: 'hover' });
  ul.update({ state: 'on' });
  ul.update({ state: 'off' });
  assert.equal(find(ul.el, 'gs-ul-art')[0], art);
});

const css = readFileSync(new URL('../styles/spring/underline.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

test('underline: motion only animates transform and opacity', () => {
  const transitions = [...css.matchAll(/transition(?:-property)?\s*:\s*([^;]+);/g)].map(m => m[1]);
  assert.ok(transitions.length > 0);
  for (const value of transitions) {
    if (/^none$/.test(value.trim())) continue;
    for (const part of value.split(',')) {
      const prop = part.trim().split(/\s+/)[0];
      assert.ok(['transform', 'opacity'].includes(prop), `transition on "${prop}" (${value})`);
    }
  }
  assert.doesNotMatch(css, /clip-path\s*:[^;]*;[^}]*transition/, 'no animated clip-path');
  const index = readFileSync(new URL('../styles/spring/index.css', import.meta.url), 'utf8');
  assert.match(index, /underline\.css/);
});

test('underline: the hairlines are solid colours, so drawing them in with scaleX does not slide a colour split through the word', () => {
  assert.doesNotMatch(css, /gradient\(/);
});

test('underline: one look — no variant switch left anywhere', () => {
  const files = ['styles/spring/underline.css', 'styles/spring/title.css', 'styles/spring/garden.css', 'styles/spring/month.css',
    'styles/spring/select.css', 'styles/spring/day.css', 'garden/spring/underline.js'];
  for (const file of files) {
    const text = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    assert.doesNotMatch(text, /data-underline|gs-ul-strip/, file);
    if (!file.endsWith('day.css')) assert.doesNotMatch(text, /!important/, `${file}: no overrides for the old variants`);
  }
});
