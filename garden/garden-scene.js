// garden/garden-scene.js — the living garden scene: scroll along the rod, hover, entrance.
// ─────────────────────────────────────────────
// Mounted into the garden pane of the stage (garden/scenes.js). The markup comes from
// garden/garden-art.js; this module only places it. Wheel and drag slide the months along
// the rod with a spring that settles on a whole month; the hovered (or keyboard-focused)
// month lifts, gets the brush underlay and the big label. Positions are SVG attributes
// written in one rAF loop that runs only while something moves; the first showing draws the
// rod, coils the stems and opens the heads once. Only the months near the focus are in the
// DOM. Opening a month clicks its real button, so the stage's own click handling applies.

import { getLanguage } from '../i18n.js';
import {
  settleFrom, HEAD_UNITS, FOCUS_SLOT, WHEEL_PER_MONTH, DRAG_PER_MONTH, ROD_DIRECTION,
  rodY, rodFrame, slotAt, slotPosition, visibleRange, clampFocus, headCentre,
  coilPaths, risePath, startMark, petalTurn, hitMonth,
} from './garden-layout.js';
import { gardenMarkup, monthMarkup, backMarkup, startsMarkup, labelMarkup } from './garden-art.js';

const ENTRANCE_MS = 2000;
const SNAP_DELAY = 160;
const KEY_STEPS = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };
const OVERLAYS = 'button, a, .d-garden-head, .d-garden-legend';

// The entrance plays once per page, not every time the garden is shown again.
let entered = false;

const clamp01 = value => Math.max(0, Math.min(1, value));
const sine = value => 0.5 - 0.5 * Math.cos(Math.PI * clamp01(value));
const easeOut = value => 1 - (1 - clamp01(value)) ** 3;
const easeBack = value => 1 + 2.4 * (value - 1) ** 3 + 1.4 * (value - 1) ** 2;
const fixed = (value, digits = 1) => value.toFixed(digits);
const daysIn = month => new Date(month.year, month.month, 0).getDate();

/** Creates the garden scene in `pane`. `reduced()` says whether motion is reduced. */
export function createGardenScene({ pane, document = globalThis.document, reduced = () => false }) {
  const now = () => globalThis.performance?.now?.() ?? Date.now();
  let scene = null;
  let sceneKey = '';
  let el = null;
  const drawn = new Map();
  const lifts = new Map();
  const m = {
    focus: 0, velocity: 0, target: 0, hover: -1, keyFocus: -1, label: -1,
    labelAt: null, labelVelocity: [0, 0], rings: null,
    entranceAt: null, running: false, visible: false, drag: null, wheelTimer: 0, last: 0,
    brush: { month: -1, slot: 0 },
    keyboard: false, wheelFrom: null,
  };

  const months = () => scene?.months ?? [];
  const maxFocus = () => scene?.maxFocus ?? 0;
  const button = index => pane.querySelector(`.d-gm-button[data-index="${index}"]`);

  // ─── building ───

  function rebuild() {
    const focusedMonth = pane.contains(document.activeElement) ? document.activeElement.dataset?.month : null;
    pane.innerHTML = gardenMarkup(scene);
    const $ = selector => pane.querySelector(selector);
    el = {
      art: $('.d-garden-art'),
      months: $('.d-garden-months'),
      starts: $('.d-garden-starts'),
      backs: $('.d-garden-backs'),
      reveal: $('.d-garden-reveal'),
      dry: $('.d-garden-rod-dry'),
      light: $('.d-garden-light'),
      rings: [...pane.querySelectorAll('.d-garden-rings circle')],
      ringsGroup: $('.d-garden-rings'),
      lead: $('.d-garden-lead'),
      leadPath: $('.d-garden-lead path'),
      leadDot: $('.d-garden-lead circle'),
      labelAt: $('.d-garden-label-at'),
      label: $('.d-gl'),
      brushes: [...pane.querySelectorAll('.d-gb-at')],
      brushGroup: $('.d-garden-brushes'),
    };
    drawn.clear();
    m.label = -1;
    m.brush = { month: -1, slot: 0 };
    draw(now());
    if (focusedMonth) pane.querySelector(`.d-gm-button[data-month="${focusedMonth}"]`)?.focus({ preventScroll: true });
  }

  function syncDrawn(first, last) {
    let changed = false;
    for (const [index, parts] of drawn) {
      if (index >= first && index <= last) continue;
      parts.group.remove();
      parts.starts.remove();
      parts.behind.remove();
      drawn.delete(index);
      changed = true;
    }
    for (let index = first; index <= last; index += 1) {
      if (drawn.has(index)) continue;
      const month = months()[index];
      el.months.insertAdjacentHTML('beforeend', monthMarkup(month, scene.today.key));
      el.starts.insertAdjacentHTML('beforeend', startsMarkup(month));
      el.backs.insertAdjacentHTML('beforeend', backMarkup(month));
      const group = el.months.lastElementChild;
      const starts = el.starts.lastElementChild;
      const behind = el.backs.lastElementChild;
      const q = selector => group.querySelector(selector);
      drawn.set(index, {
        month,
        group,
        starts,
        behind,
        back: [...behind.querySelectorAll('path')],
        rise: [...group.querySelectorAll('.d-gm-rise path')],
        front: [...group.querySelectorAll('.d-gm-front path')],
        leaf: q('.d-gm-leaf'),
        head: q('.d-gm-head') ?? q('.d-gm-bud'),
        shadows: q('.d-gm-shadows'),
        ring: q('.d-gm-ring'),
        today: q('.d-gm-today'),
        name: q('.d-gm-name'),
        marks: [...starts.querySelectorAll('.d-gs-start')].map((node, at) => ({
          node, start: month.starts[at],
          leaf: node.querySelector('.d-gs-leaf'), notch: [...node.querySelectorAll('.d-gs-notch-halo, .d-gs-notch')], text: node.querySelector('text'),
        })),
      });
      changed = true;
    }
    if (changed) {
      // Later months stay on top, as in the drawing.
      [...drawn.keys()].sort((a, b) => a - b).forEach(index => {
        el.months.append(drawn.get(index).group);
        el.starts.append(drawn.get(index).starts);
        el.backs.append(drawn.get(index).behind);
      });
      for (const [index, parts] of drawn) {
        parts.group.classList.toggle('is-focus', m.keyboard && index === m.keyFocus);
      }
    }
  }

  // ─── drawing one frame ───

  const set = (node, name, value) => { if (node && node.getAttribute(name) !== value) node.setAttribute(name, value); };
  const setAll = (nodes, name, value) => nodes.forEach(node => set(node, name, value));

  function placeMonth(parts, index, time) {
    const { month } = parts;
    const q = slotPosition(index, m.focus);
    const slot = slotAt(q);
    const lift = lifts.get(index)?.x ?? 0;
    const delay = 160 + 70 * Math.max(0, Math.min(8, Math.round(q)));
    const coilGrow = sine((time - delay) / 340);
    const riseGrow = easeOut((time - delay - 320) / 240);
    const open = clamp01((time - delay - 450) / 370);
    const unit = slot.r / HEAD_UNITS;
    const scale = unit * (1 + 0.07 * lift) * (open >= 1 ? 1 : Math.max(0.001, easeBack(open) * 0.75 + 0.25 * open));
    const radius = slot.r * (scale / unit);
    const turn = (m.focus - m.target) * 30 - (1 - easeOut(open)) * 50;
    const coil = coilPaths(slot, slot.w, coilGrow);
    let head = headCentre(slot);
    if (month.isBud) head = [slot.hx + 34, rodY(slot.hx + 34) - 122];
    head = [head[0] + lift * 4, head[1] - 12 * lift];
    const stemEnd = month.isBud ? head : [head[0], head[1] + slot.r * 0.35 * (scale / unit)];
    const rise = coilGrow >= 1 && riseGrow > 0 ? risePath(coil.end, coil.tangent, stemEnd, slot, riseGrow) : { d: '', points: [] };

    const w = slot.w;
    set(parts.back[0], 'd', coil.back || 'M0 0');
    set(parts.back[1], 'd', coil.back || 'M0 0');
    setAll(parts.rise, 'd', rise.d || 'M0 0');
    setAll(parts.front.slice(0, 3), 'd', coil.front || 'M0 0');
    set(parts.front[3], 'd', coil.highlight || 'M0 0');
    for (const [nodes, width] of [[[parts.back[0], parts.rise[0], parts.front[1]], w + 3], [[parts.back[1], parts.rise[1], parts.front[2]], w], [[parts.front[0]], w + 10], [[parts.front[3]], Math.max(1, w * 0.28)]]) {
      setAll(nodes, 'stroke-width', fixed(width));
    }

    if (parts.leaf) {
      const full = risePath(coil.end, coil.tangent, stemEnd, slot);
      const at = full.at(month.isCurrent ? 0.3 : 0.42);
      const side = index % 2 || month.isCurrent ? -1 : 1;
      const size = 0.11 + 0.035 * Math.min(q, FOCUS_SLOT) + 0.06 * clamp01(1 - Math.abs(q - FOCUS_SLOT));
      set(parts.leaf, 'transform', `translate(${fixed(at[0])} ${fixed(at[1])}) rotate(${side > 0 ? -28 : 208}) scale(${fixed(size, 3)} ${fixed(side * size, 3)})`);
      set(parts.leaf, 'opacity', fixed(clamp01(q - 1) * riseGrow, 2));
    }
    if (month.isBud) {
      set(parts.head, 'transform', `translate(${fixed(head[0])} ${fixed(head[1] + 88)}) rotate(6) scale(${fixed(0.55 * Math.max(0.001, easeBack(open)) * (1 + 0.07 * lift), 3)})`);
    } else {
      set(parts.head, 'transform', `translate(${fixed(head[0])} ${fixed(head[1])}) rotate(${fixed(turn, 2)}) scale(${fixed(scale, 4)})`);
      set(parts.shadows, 'opacity', fixed(0.85 * lift, 2));
    }
    set(parts.head, 'opacity', fixed(clamp01(open * 4), 2));
    if (parts.today) {
      const angle = ((petalTurn(month.todayDay, month.petals.length) - 90 + turn) * Math.PI) / 180;
      const reach = radius + 30;
      set(parts.today, 'transform', `translate(${fixed(head[0] + Math.cos(angle) * reach)} ${fixed(head[1] + Math.sin(angle) * reach)})`);
      set(parts.today, 'opacity', fixed(clamp01((time - 1300) / 300), 2));
    }
    const nameY = month.isBud ? head[1] - 100 : head[1] - radius - 12;
    set(parts.name, 'x', fixed(head[0] - 4));
    set(parts.name, 'y', fixed(nameY));
    set(parts.name, 'opacity', fixed(index === m.label ? 0 : clamp01((time - delay - 650) / 250), 2));

    const count = daysIn(month);
    for (const mark of parts.marks) {
      const spot = startMark(slot, (mark.start.day - 0.5) / count);
      set(mark.leaf, 'd', spot.leaf);
      setAll(mark.notch, 'd', spot.notch);
      set(mark.text, 'x', String(spot.label[0]));
      set(mark.text, 'y', String(spot.label[1]));
      set(mark.node, 'opacity', fixed(spot.x < 1480 ? clamp01((time - 250 - spot.x * 0.6) / 220) : 0, 2));
    }
    return { index, head, radius: month.isBud ? 60 : radius, rise: rise.points, xa: slot.xa, xb: slot.xb };
  }

  let hits = [];

  function labelIndex() {
    if (m.hover >= 0) return m.hover;
    if (m.keyboard && m.keyFocus >= 0) return m.keyFocus;
    return Math.max(0, Math.min(months().length - 1, Math.round(m.target)));
  }

  function draw(time) {
    if (!scene || !el) return;
    const entrance = m.entranceAt == null ? Infinity : time - m.entranceAt;
    const { first, last } = visibleRange(months().length, m.focus);
    syncDrawn(first, last);
    hits = [...drawn.entries()].map(([index, parts]) => placeMonth(parts, index, entrance));

    set(el.reveal, 'r', fixed(1900 * easeOut(entrance / 800)));
    set(el.dry, 'stroke-dashoffset', fixed(m.focus * 140));
    set(el.light, 'cx', fixed(760 - (m.focus - maxFocus()) * 60));

    // The label, its hairline, the rings and the brush follow the labelled month.
    const index = labelIndex();
    const month = months()[index];
    if (!month) return;
    if (index !== m.label) changeLabel(index, month);
    const slot = slotAt(slotPosition(index, m.focus));
    const hit = hits.find(item => item.index === index) ?? { head: headCentre(slot), radius: slot.r };
    const labelX = Math.max(600, Math.min(900, hit.head[0] - 66));
    const goal = [labelX, rodY(labelX) + 44];
    if (!m.labelAt || reduced()) m.labelAt = goal;
    set(el.labelAt, 'transform', `translate(${Math.round(m.labelAt[0])} ${Math.round(m.labelAt[1])}) rotate(-4)`);
    const show = fixed(clamp01((entrance - 1200) / 300), 2);
    const coilMiddle = rodFrame((slot.xa + slot.xb) / 2).point;
    const dot = [coilMiddle[0] + 4, coilMiddle[1] + 24];
    set(el.leadPath, 'd', `M${fixed(dot[0])} ${fixed(dot[1])}L${fixed(m.labelAt[0] - 10)} ${fixed(m.labelAt[1] + 34)}`);
    set(el.leadDot, 'cx', fixed(dot[0]));
    set(el.leadDot, 'cy', fixed(dot[1]));
    for (const node of [el.lead, el.labelAt, el.ringsGroup, el.brushGroup]) set(node, 'opacity', show);
    if (!m.rings || reduced()) m.rings = [...hit.head];
    el.rings.forEach((ring, at) => {
      set(ring, 'cx', fixed(m.rings[0]));
      set(ring, 'cy', fixed(m.rings[1]));
      set(ring, 'r', fixed(hit.radius + [44, 74, 260][at]));
    });
    const lift = lifts.get(index)?.x ?? 0;
    const size = Math.max(0.5, hit.radius / 146) * (1 + 0.05 * lift);
    set(el.brushes[m.brush.slot], 'transform', `translate(${fixed(hit.head[0] - 250 * size)} ${fixed(hit.head[1] - 30 * size)}) rotate(-14) scale(${fixed(0.52 * size, 4)} ${fixed(1.05 * size, 4)})`);
  }

  function changeLabel(index, month) {
    const first = m.label < 0;
    m.label = index;
    el.label.innerHTML = labelMarkup(month);
    // Brush: the old swathe wipes out (60 ms), the new one paints in (150 ms).
    if (m.brush.month !== index) {
      const old = el.brushes[m.brush.slot];
      if (m.brush.month >= 0) {
        old.firstElementChild.classList.remove('is-on');
        m.brush.slot = 1 - m.brush.slot;
      }
      m.brush.month = index;
      el.brushes[m.brush.slot].firstElementChild.classList.add('is-on');
    }
    for (const [at, parts] of drawn) parts.group.classList.toggle('is-labelled', at === index);
    if (!first && !reduced() && typeof el.label.animate === 'function') {
      el.label.animate([{ opacity: 0, transform: 'translateX(-16px)' }, { opacity: 1, transform: 'none' }],
        { duration: 140, delay: 40, easing: 'cubic-bezier(0.2, 0.9, 0.25, 1)', fill: 'backwards' });
    }
  }

  // ─── motion ───

  function spring(x, v, to, stiffness, damping, dt) {
    const a = -stiffness * (x - to) - damping * v;
    const velocity = v + a * dt;
    return [x + velocity * dt, velocity];
  }

  function step(time) {
    const dt = Math.min(0.033, Math.max(0.001, (time - m.last) / 1000));
    m.last = time;
    const still = reduced();
    let moving = false;
    if (still) { m.focus = m.target; m.velocity = 0; } else [m.focus, m.velocity] = spring(m.focus, m.velocity, m.target, 170, 24, dt);
    if (Math.abs(m.focus - m.target) > 0.0008 || Math.abs(m.velocity) > 0.002) moving = true;
    else { m.focus = m.target; m.velocity = 0; }
    for (const index of new Set([...lifts.keys(), m.hover, m.keyFocus])) {
      if (index < 0) continue;
      const item = lifts.get(index) ?? { x: 0, v: 0 };
      const to = index === m.hover || (m.keyboard && index === m.keyFocus) ? 1 : 0;
      if (still) { item.x = to; item.v = 0; } else [item.x, item.v] = spring(item.x, item.v, to, 420, 30, dt);
      if (Math.abs(item.x - to) > 0.002 || Math.abs(item.v) > 0.01) moving = true;
      else if (to === 0) { lifts.delete(index); continue; } else item.x = to;
      lifts.set(index, item);
    }
    draw(time);
    // The label and the rings trail the month a little: the light parallax.
    const index = labelIndex();
    const hit = hits.find(item => item.index === index);
    if (hit && m.labelAt && !still) {
      const labelX = Math.max(600, Math.min(900, hit.head[0] - 66));
      const goal = [labelX, rodY(labelX) + 44];
      for (const axis of [0, 1]) [m.labelAt[axis], m.labelVelocity[axis]] = spring(m.labelAt[axis], m.labelVelocity[axis], goal[axis], 260, 30, dt);
      m.rings = m.rings.map((value, axis) => value + (hit.head[axis] - value) * 0.16);
      if (Math.hypot(m.labelAt[0] - goal[0], m.labelAt[1] - goal[1]) > 0.3 || Math.hypot(m.rings[0] - hit.head[0], m.rings[1] - hit.head[1]) > 0.3) moving = true;
    }
    const entering = m.entranceAt != null && time - m.entranceAt < ENTRANCE_MS;
    if (!entering) m.entranceAt = null;
    return moving || entering || Boolean(m.drag);
  }

  function kick() {
    if (m.running || !m.visible || typeof globalThis.requestAnimationFrame !== 'function') return;
    m.running = true;
    m.last = now();
    const loop = () => {
      if (!m.visible) { m.running = false; return; }
      if (step(now())) globalThis.requestAnimationFrame(loop);
      else m.running = false;
    };
    globalThis.requestAnimationFrame(loop);
  }

  function setTarget(value, { snap = false } = {}) {
    m.target = snap ? clampFocus(value, maxFocus()) : clampFocus(value, maxFocus(), { rubber: true });
    // Tab returns to the month in focus, wherever the pointer scrolled.
    if (snap && !m.keyboard) {
      const next = button(m.target);
      if (next && next.tabIndex !== 0) {
        pane.querySelectorAll('.d-gm-button[tabindex="0"]').forEach(other => { other.tabIndex = -1; });
        next.tabIndex = 0;
      }
    }
    kick();
  }

  function setHover(index) {
    if (index === m.hover) return;
    m.hover = index;
    pane.classList.toggle('is-pointing', index >= 0);
    kick();
  }

  // ─── input ───

  function toScene(event) {
    const matrix = el?.art.getScreenCTM?.();
    if (!matrix) return null;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    return [point.x, point.y];
  }

  const onOverlay = event => Boolean(event.target.closest?.(OVERLAYS));

  pane.addEventListener('pointermove', event => {
    if (!scene) return;
    const point = toScene(event);
    if (!point) return;
    if (m.drag) {
      const dx = point[0] - m.drag.point[0];
      const dy = point[1] - m.drag.point[1];
      if (Math.hypot(dx, dy) > 6) m.drag.moved = true;
      if (m.drag.moved) {
        setHover(-1);
        setTarget(m.drag.from - (dx * ROD_DIRECTION[0] + dy * ROD_DIRECTION[1]) / DRAG_PER_MONTH);
      }
      return;
    }
    setHover(onOverlay(event) ? -1 : hitMonth(point, hits));
  });
  pane.addEventListener('pointerleave', () => { if (!m.drag) setHover(-1); });
  pane.addEventListener('pointerdown', event => {
    if (!scene || event.button !== 0 || onOverlay(event)) return;
    const point = toScene(event);
    if (!point) return;
    m.drag = { point, from: m.target, moved: false, month: hitMonth(point, hits) };
    pane.setPointerCapture?.(event.pointerId);
    kick();
  });
  const endDrag = event => {
    const drag = m.drag;
    m.drag = null;
    if (!drag) return;
    pane.releasePointerCapture?.(event.pointerId);
    if (drag.moved) setTarget(settleFrom(Math.round(drag.from), m.target), { snap: true });
    else if (drag.month >= 0 && event.type === 'pointerup') button(drag.month)?.click();
  };
  pane.addEventListener('pointerup', endDrag);
  pane.addEventListener('pointercancel', endDrag);
  pane.addEventListener('wheel', event => {
    if (!scene) return;
    event.preventDefault();
    let delta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
    if (event.deltaMode === 1) delta *= 33;
    else if (event.deltaMode === 2) delta *= 300;
    delta = Math.max(-WHEEL_PER_MONTH, Math.min(WHEEL_PER_MONTH, delta));
    if (m.wheelFrom == null) m.wheelFrom = Math.round(m.target);
    setTarget(m.target + delta / WHEEL_PER_MONTH);
    clearTimeout(m.wheelTimer);
    m.wheelTimer = setTimeout(() => {
      setTarget(settleFrom(m.wheelFrom, m.target), { snap: true });
      m.wheelFrom = null;
    }, SNAP_DELAY);
  }, { passive: false });

  // The focus ring and the focus lift show only while the keyboard is in use.
  document.addEventListener('keydown', () => { m.keyboard = true; }, true);
  document.addEventListener('pointerdown', () => { m.keyboard = false; }, true);

  // Months are buttons in a list: arrows move the focus, the focused month is labelled.
  pane.addEventListener('keydown', event => {
    const current = event.target.closest?.('.d-gm-button');
    if (!current || event.altKey || event.ctrlKey || event.metaKey) return;
    const count = months().length;
    const from = Number(current.dataset.index);
    const to = event.key === 'Home' ? 0 : event.key === 'End' ? count - 1 : KEY_STEPS[event.key] == null ? null
      : Math.max(0, Math.min(count - 1, from + KEY_STEPS[event.key]));
    if (to == null) return;
    event.preventDefault();
    button(to)?.focus({ preventScroll: true });
  });
  pane.addEventListener('focusin', event => {
    const current = event.target.closest?.('.d-gm-button');
    if (!current) return;
    const index = Number(current.dataset.index);
    pane.querySelectorAll('.d-gm-button[tabindex="0"]').forEach(other => { if (other !== current) other.tabIndex = -1; });
    current.tabIndex = 0;
    m.keyFocus = index;
    for (const [at, parts] of drawn) parts.group.classList.toggle('is-focus', m.keyboard && at === index);
    setTarget(index, { snap: true });
  });
  pane.addEventListener('focusout', event => {
    if (!event.target.closest?.('.d-gm-button')) return;
    m.keyFocus = -1;
    for (const parts of drawn.values()) parts.group.classList.remove('is-focus');
    kick();
  });

  return {
    /** Shows `next` (from garden/garden-model.js); rebuilds only when it changed. */
    update(next) {
      const key = JSON.stringify([next, getLanguage()]);
      const fresh = !scene;
      if (key !== sceneKey) {
        sceneKey = key;
        scene = next;
        if (fresh) m.focus = m.target = scene.focusIndex;
        else m.focus = m.target = clampFocus(m.target, maxFocus());
        m.labelAt = null;
        m.rings = null;
        rebuild();
      }
      m.visible = true;
      if (!entered) {
        entered = true;
        if (!reduced()) m.entranceAt = now();
        draw(now());
      }
      kick();
    },
    /** The garden left the screen: stop the loop. */
    hide() {
      m.visible = false;
      m.hover = -1;
      m.drag = null;
    },
  };
}
