// garden/flower-scene.js — the living flower scene: wheel, drag, hover and keys slide the days.
// ─────────────────────────────────────────────
// Renders flower-markup.js markup into the flower pane and moves it with one requestAnimationFrame
// loop that runs only while something springs. Each frame writes SVG transform attributes
// (no inline styles). Hover selects a petal in place; wheel, drag and the arrow keys slide the
// arc so the selected day sits at the focus; sliding past either end settles on the
// neighbour month. The brush underlay repaints like the main menu: the old swathe goes out in
// 60 ms, the new one paints in 150 ms (WAAPI).

import {
  ARC, pointAt, petalPlace, selectedIndex, settleIndex, wrapDirection, rubberBand, wheelPetals, polarOf, hitIndex, springStep, labelAnchor,
} from './flower-arc.js';
import {
  flowerSceneMarkup, petalLabelMarkup, selectedLabel, petalTransforms, ghostPlace, budPlace, brushTransforms, tickTurn, discTurn, petalTone,
} from './flower-markup.js';

const SNAP_MS = 120;
const OUT_MS = 60;
const PAINT_MS = 150;
const PAINT_EASE = 'cubic-bezier(0.3, 1.4, 0.5, 1)';
const DRAG_SLOP = 6;
const f1 = value => Math.round(value * 10) / 10;

/**
 * Mounts the scene logic on `root` (the flower pane). Callbacks: `onOpen(key, rect)` opens a
 * day, `onMonth(direction, dayKey)` shows the neighbour month with that day selected,
 * `onGarden()` goes back, `onSelect(key)` follows the selection.
 */
export function createFlowerScene({ root, document = globalThis.document, reduced = () => false, onOpen, onMonth, onGarden, onSelect }) {
  let model = null;
  let entries = {};
  let markupKey = '';
  let els = null;
  let count = 0;
  let labelQueued = false;
  // Motion state: arc position (p) and its target, the springing selection (sv) and the label.
  const A = { p: 0, v: 0, target: 0, sel: 0, sv: 0, svv: 0, ax: 0, ay: 0, axv: 0, ayv: 0, last: 0, running: false, drag: null, wheelTimer: 0, hoverLock: false, lockAt: null, wrapping: 0, enter: 0 };
  const written = new WeakMap();
  const write = (element, name, value) => {
    let cache = written.get(element);
    if (!cache) written.set(element, (cache = {}));
    if (cache[name] === value) return;
    cache[name] = value;
    element.setAttribute(name, value);
  };
  const toggle = (element, name, on) => { if (element.classList.contains(name) !== on) element.classList.toggle(name, on); };

  function collect() {
    const $ = selector => root.querySelector(selector);
    const part = (el, name) => el.querySelector(`.d-fp-${name}`);
    els = {
      svg: $('.d-flower-art'),
      petals: [...root.querySelectorAll('.d-fp')].map(el => ({
        el, body: part(el, 'body'), number: part(el, 'number'), cycle: part(el, 'cycle'), temp: part(el, 'temp'), mark: part(el, 'mark'), mucus: part(el, 'mucus'), tag: part(el, 'tag'),
      })),
      ticks: [...root.querySelectorAll('.d-ft')].map(el => ({ el, index: Number(el.dataset.index) })),
      tickLabels: [...root.querySelectorAll('.d-ft-label')].map(el => ({ el, index: Number(el.dataset.index) })),
      ghosts: [...root.querySelectorAll('.d-fp-ghost')].map(el => ({ el, j: Number(el.dataset.ghost), body: el.querySelector('path'), number: el.querySelector('text') })),
      ghostWord: $('.d-fp-ghost-word'),
      bud: $('.d-flower-bud'),
      budBody: $('.d-fb'),
      budWord: $('.d-fb-word'),
      brushes: [...root.querySelectorAll('.d-fbrush')],
      disc: $('.d-flower-disc'),
      label: $('.d-flower-label'),
      labelBox: $('.d-flower-label-box'),
      chips: { '-1': $('[data-chip="-1"]'), 1: $('[data-chip="1"]') },
    };
    els.brush = els.brushes[0];
  }

  // ─── rendering ───

  /** Shows a month model; re-renders only when the month or its data changed. */
  function show(next, { entries: records = {}, previous, following }) {
    const key = `${next.monthKey}|${JSON.stringify(next.days)}|${document.documentElement.lang}`;
    const sameMonth = model?.monthKey === next.monthKey;
    model = next;
    entries = records;
    count = next.days.length;
    if (key === markupKey) return;
    markupKey = key;
    const selected = Math.max(0, next.selectedIndex >= 0 ? next.selectedIndex : next.todayIndex);
    root.innerHTML = flowerSceneMarkup(next, { entries: records, previous, next: following });
    collect();
    A.sel = selected;
    A.sv = selected;
    A.svv = 0;
    if (!sameMonth) {
      // A fresh month opens like a fan; a neighbour month slides in from the side it came from.
      const from = A.enter > 0 ? -1 : A.enter < 0 ? count : selected - 4.5;
      A.p = reduced() ? selected : from;
      A.v = 0;
      A.target = selected;
      A.wrapping = 0;
      const anchor = labelAnchor(petalPlace(selected, selected, selected));
      A.ax = anchor.x;
      A.ay = anchor.y;
    }
    A.enter = 0;
    frame();
    kick();
  }

  function frame() {
    if (!els) return;
    const { p, sv } = A;
    els.petals.forEach((petal, index) => {
      const place = petalPlace(index, p, sv);
      const off = place.angle < ARC.visibleFrom || place.angle > ARC.visibleTo;
      toggle(petal.el, 'is-off', off);
      if (off) return;
      const tr = petalTransforms(place);
      write(petal.body, 'transform', tr.body);
      write(petal.number, 'transform', tr.number);
      write(petal.cycle, 'transform', tr.cycle);
      write(petal.temp, 'transform', tr.temp);
      write(petal.mark, 'transform', tr.mark);
      write(petal.mucus, 'transform', tr.mucus);
      write(petal.tag, 'transform', tr.tag);
    });
    for (const tick of els.ticks) {
      const angle = petalPlace(tick.index, p, sv).angle - (tick.index < 0 ? 4 : 0);
      const off = angle < ARC.visibleFrom || angle > 30;
      toggle(tick.el, 'is-off', off);
      if (!off) write(tick.el, 'transform', tickTurn(angle));
    }
    for (const label of els.tickLabels) {
      const angle = petalPlace(label.index, p, sv).angle;
      const [x, y] = pointAt(angle, 662);
      toggle(label.el, 'is-off', angle < ARC.visibleFrom || angle > 30 || Math.abs(A.sel - label.index) <= 3);
      write(label.el, 'x', String(f1(x)));
      write(label.el, 'y', String(f1(y)));
    }
    const nearStart = p < -0.5;
    const nearEnd = p > count - 0.5;
    for (const ghost of els.ghosts) {
      const g = ghostPlace(ghost.j, p, sv);
      const off = g.angle < -150;
      toggle(ghost.el, 'is-off', off);
      if (off) continue;
      write(ghost.el, 'opacity', g.opacity.toFixed(2));
      write(ghost.body, 'transform', g.body);
      write(ghost.number, 'transform', g.number);
    }
    const word = ghostPlace(2, p, sv);
    write(els.ghostWord, 'x', String(f1(word.word[0] + 6)));
    write(els.ghostWord, 'y', String(f1(word.word[1])));
    write(els.ghostWord, 'opacity', nearStart ? '0' : word.opacity.toFixed(2));
    const bud = budPlace(count, p, sv);
    toggle(els.bud, 'is-off', !bud.shown);
    write(els.budBody, 'transform', bud.body);
    write(els.budWord, 'x', String(f1(bud.word[0] + 6)));
    write(els.budWord, 'y', String(f1(bud.word[1] - 6)));
    toggle(els.budWord, 'is-off', nearEnd);
    placeChip(-1, nearStart, Math.max(150, word.word[0] - 2), Math.max(150, word.word[1] - 26));
    placeChip(1, nearEnd, Math.min(1180, bud.word[0] - 4), Math.min(800, bud.word[1] - 34));
    const brush = brushTransforms(petalPlace(A.sel, p, sv));
    write(els.brush, 'transform', brush.turn);
    write(els.brush.firstElementChild.firstElementChild, 'transform', brush.size);
    write(els.disc, 'transform', discTurn(p));
    write(els.label, 'x', String(f1(A.ax)));
    write(els.label, 'y', String(f1(A.ay - 300)));
  }

  function placeChip(direction, shown, x, y) {
    const chip = els.chips[direction];
    toggle(chip, 'is-hidden', !shown);
    if (!shown) return;
    write(chip, 'x', String(f1(x)));
    write(chip, 'y', String(f1(y)));
  }

  // ─── motion ───

  function kick() {
    if (A.running || !els) return;
    A.running = true;
    A.last = performance.now();
    requestAnimationFrame(loop);
  }

  function loop(time) {
    if (!els) { A.running = false; return; }
    const moving = step(time);
    frame();
    if (moving) requestAnimationFrame(loop);
    else {
      A.running = false;
      settled();
    }
  }

  function step(time) {
    const dt = Math.min(0.033, Math.max(0.001, (time - A.last) / 1000));
    A.last = time;
    const anchor = labelAnchor(petalPlace(A.sel, A.target, A.sel));
    if (reduced()) {
      Object.assign(A, { p: A.target, v: 0, sv: A.sel, svv: 0, ax: anchor.x, ay: anchor.y, axv: 0, ayv: 0 });
      return false;
    }
    ({ x: A.p, v: A.v } = springStep({ x: A.p, v: A.v }, A.target, dt));
    ({ x: A.sv, v: A.svv } = springStep({ x: A.sv, v: A.svv }, A.sel, dt, 900, 60));
    const live = labelAnchor(petalPlace(A.sel, A.p, A.sv));
    ({ x: A.ax, v: A.axv } = springStep({ x: A.ax, v: A.axv }, live.x, dt, 520, 46));
    ({ x: A.ay, v: A.ayv } = springStep({ x: A.ay, v: A.ayv }, live.y, dt, 520, 46));
    const moving = Math.abs(A.p - A.target) > 0.0008 || Math.abs(A.v) > 0.002 || Math.abs(A.sv - A.sel) > 0.001 || Math.abs(A.svv) > 0.01
      || Math.abs(A.ax - live.x) > 0.3 || Math.abs(A.ay - live.y) > 0.3 || Math.abs(A.axv) + Math.abs(A.ayv) > 0.5 || Boolean(A.drag);
    if (!moving) Object.assign(A, { p: A.target, v: 0, sv: A.sel, svv: 0 });
    return moving;
  }

  /** At rest past either end: show the neighbour month. */
  function settled() {
    if (A.drag || A.wheelTimer) return;
    const index = settleIndex(A.target, count);
    const direction = wrapDirection(index, count);
    if (!direction || A.target !== index || A.wrapping) return;
    A.wrapping = direction;
    A.enter = direction;
    onMonth?.(direction, direction > 0 ? 'first' : 'last');
  }

  function setTarget(value, snap) {
    let target = rubberBand(value, count);
    if (snap) target = settleIndex(target, count);
    A.target = target;
    kick();
  }

  function select(index, { focus = false } = {}) {
    if (!els || index < 0 || index >= count) return;
    // Focus first, while the tree is still clean, so it forces no second layout.
    const moveFocus = focus && index !== A.sel && root.contains(document.activeElement);
    if (moveFocus) {
      els.petals[A.sel].el.tabIndex = -1;
      els.petals[index].el.tabIndex = 0;
      els.petals[index].el.focus({ preventScroll: true });
    }
    if (index !== A.sel) {
      const old = els.petals[A.sel];
      const now = els.petals[index];
      if (old) {
        old.el.classList.remove('is-selected');
        old.el.setAttribute('aria-selected', 'false');
        old.el.tabIndex = -1;
      }
      now.el.classList.add('is-selected');
      now.el.setAttribute('aria-selected', 'true');
      now.el.tabIndex = 0;
      A.sel = index;
      repaintBrush(index);
      const day = model.days[index];
      // The label fades in after 60 ms anyway: write it after the first frame is painted.
      els.labelBox.classList.add('is-swapping');
      if (!labelQueued) {
        labelQueued = true;
        requestAnimationFrame(() => setTimeout(writeLabel, 0));
      }
      onSelect?.(day.key);
      kick();
    }
  }

  function writeLabel() {
    labelQueued = false;
    if (!els) return;
    const day = model.days[A.sel];
    els.labelBox.innerHTML = petalLabelMarkup(selectedLabel(day, entries[day.key]));
    els.labelBox.classList.remove('is-swapping');
  }

  function repaintBrush(index) {
    const previous = els.brush;
    const next = els.brushes.find(brush => brush !== previous);
    els.brush = next;
    const tone = petalTone(model.days[index]);
    toggle(next, 'is-teal', tone.startsWith('bleed') || tone === 'spotting');
    next.classList.remove('is-idle');
    if (reduced() || typeof next.animate !== 'function') {
      previous.classList.add('is-idle');
      return;
    }
    previous.getAnimations?.().forEach(animation => animation.cancel());
    previous.animate([{ opacity: 1 }, { opacity: 0 }], { duration: OUT_MS, easing: 'linear' })
      .finished.then(() => { if (els?.brush !== previous) previous.classList.add('is-idle'); }).catch(() => {});
    next.firstElementChild.animate([{ transform: 'scaleX(0.001)' }, { transform: 'scaleX(1)' }], { duration: PAINT_MS, easing: PAINT_EASE });
  }

  // ─── input ───

  function scenePoint(event) {
    const matrix = els?.svg.getScreenCTM?.();
    if (!matrix) return null;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    return { x: point.x, y: point.y };
  }

  function open(index = A.sel) {
    const petal = els?.petals[index];
    if (!petal) return;
    onOpen?.(model.days[index].key, petal.body.getBoundingClientRect());
  }

  root.addEventListener('pointermove', event => {
    if (!els) return;
    const q = scenePoint(event);
    if (!q) return;
    if (A.drag) {
      if (Math.hypot(q.x - A.drag.x, q.y - A.drag.y) > DRAG_SLOP) A.drag.moved = true;
      if (A.drag.moved) {
        setTarget(A.drag.t0 - (polarOf(q.x, q.y).angle - A.drag.a0) / ARC.step, false);
        select(selectedIndex(A.target, count));
      }
      return;
    }
    if (A.hoverLock) {
      if (A.lockAt && Math.hypot(q.x - A.lockAt.x, q.y - A.lockAt.y) < 4) return;
      A.hoverLock = false;
    }
    A.lockAt = q;
    const index = hitIndex(q.x, q.y, A.p, count);
    toggle(root, 'is-pointing', index != null);
    if (index != null) select(index);
  });

  root.addEventListener('pointerdown', event => {
    if (!els || event.button !== 0 || event.target.closest?.('button, foreignObject')) return;
    const q = scenePoint(event);
    if (!q) return;
    A.drag = { x: q.x, y: q.y, a0: polarOf(q.x, q.y).angle, t0: A.target, moved: false, index: hitIndex(q.x, q.y, A.p, count) };
    root.setPointerCapture?.(event.pointerId);
  });

  const release = event => {
    const drag = A.drag;
    A.drag = null;
    if (!drag) return;
    root.releasePointerCapture?.(event.pointerId);
    if (drag.moved) { setTarget(A.target, true); return; }
    if (drag.index != null && event.type === 'pointerup') {
      select(drag.index);
      open(drag.index);
    }
  };
  root.addEventListener('pointerup', release);
  root.addEventListener('pointercancel', release);

  root.addEventListener('wheel', event => {
    if (!els) return;
    event.preventDefault();
    setTarget(A.target + wheelPetals(event), false);
    select(selectedIndex(A.target, count));
    A.hoverLock = true;
    clearTimeout(A.wheelTimer);
    A.wheelTimer = setTimeout(() => {
      A.wheelTimer = 0;
      setTarget(A.target, true);
    }, SNAP_MS);
  }, { passive: false });

  root.addEventListener('click', event => {
    const control = event.target.closest?.('button');
    if (!control || !root.contains(control)) return;
    event.stopPropagation();
    if (control.dataset.action === 'garden') onGarden?.();
    else if (control.dataset.action === 'open-day') open();
    else if (control.dataset.monthStep) {
      const direction = Number(control.dataset.monthStep);
      A.enter = direction;
      onMonth?.(direction, direction > 0 ? 'first' : 'last');
    }
  });

  // A petal focused by Tab or a click becomes the selection.
  root.addEventListener('focusin', event => {
    const petal = event.target.closest?.('.d-fp');
    if (petal) select(Number(petal.dataset.index));
  });

  /** Keyboard actions of the flower scope (shell/keymap.js). */
  function handle(action) {
    if (!els) return;
    A.hoverLock = true;
    if (action.action === 'open') { open(); return; }
    if (action.action === 'month') {
      A.enter = 0;
      onMonth?.(action.delta, 'same');
      return;
    }
    if (action.action !== 'day') return;
    const base = settleIndex(A.target, count);
    const index = action.edge === 'first' ? 0 : action.edge === 'last' ? count - 1 : Math.max(-1, Math.min(count, base + action.delta));
    setTarget(index, true);
    select(Math.max(0, Math.min(count - 1, index)), { focus: true });
  }

  return {
    show,
    handle,
    /** The on-screen box of a day's petal (the return flight lands there). */
    petalRect: key => els?.petals.find(petal => petal.el.dataset.day === key)?.body.getBoundingClientRect() ?? null,
    /** The element that takes focus: the given day, else the selected petal. */
    focusTarget: key => (key && root.querySelector(`.d-fp[data-day="${key}"]`)) || root.querySelector('.d-fp[tabindex="0"]'),
  };
}
