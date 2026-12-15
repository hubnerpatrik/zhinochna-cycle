// garden/wheel.js — the month wheel: the one flower on the active map, one petal per day.
// ─────────────────────────────────────────────
// Three layers (d-tech-spike §1): an HTML rotor holding one SVG that turns as a whole,
// a lift overlay with at most two clones (hovered and selected) and a fixed frame with the
// notch and the hub. The wheel is built once per month; update() then only toggles classes.
// The listbox is the HTML wrapper with aria-activedescendant, so focus never moves into the
// turning SVG; the SVG and its wrappers are role="none", or Chromium reads options as groups.
// Geometry is written as SVG attributes; the rotor turns through one Web Animation whose
// keyframes are replaced each frame, so no inline style is ever written.

import { t, getLocale } from '../i18n.js';
import { escapeHtml } from '../views/view-utils.js';
import { BLEEDING_LABELS } from '../ui/bleeding-icons.js';
import { springStep, settled, rubberband, createVelocityTracker } from '../ui/motion.js';
import { WHEEL, petalAngle, rotationFor, hitTest, indexAtRotation, polar, sectorPath } from './petal-geometry.js';
import { formatTemperature } from './petal-slip.js';

const { size: VIEW, center: C, base: BASE } = WHEEL;
const SVG_NS = 'http://www.w3.org/2000/svg';
const PETAL = 'c28 -15 100 -22 150 0c-50 22 -122 15 -150 0Z';
const DROPS = { heavy: 3, medium: 2, light: 1 };
const STEP_RESPONSE = 0.13;
const FLING_RESPONSE = 0.28;
const MAX_DEGREES_PER_SECOND = 540;
const WHEEL_STEP_PX = 60;
const f1 = value => (Math.round(value * 10) / 10).toString();

/** The classes of a petal: recorded data, the calendar facts and the selection. */
export function petalClasses(day) {
  const classes = ['d-pc'];
  if (day.isFuture) classes.push('future');
  if (day.hasTemp) classes.push('temp');
  if (day.bleeding === 'menstruation') classes.push('bleed', ...(DROPS[day.intensity] ? [day.intensity] : []));
  if (day.bleeding === 'spotting') classes.push('spotting');
  if (day.userMark) classes.push('mark');
  if (day.isCycleStart) classes.push('start');
  if (day.isToday) classes.push('today');
  if (day.isSelected) classes.push('selected');
  return classes;
}

const dateWords = key => new Intl.DateTimeFormat(getLocale(), { weekday: 'short', day: 'numeric', month: 'numeric' })
  .format(new Date(`${key}T12:00:00`));
const cycleWords = day => (day.cycle == null || day.isFuture ? null : `${t('cycle', 'status')} ${day.cycle}, ${t('day', 'status')} ${day.cycleDay}`);

/** The live-region text after the wheel settles: "út 15. 12., cyklus 7, den 14". */
export const dayAnnouncement = day => [dateWords(day.key), cycleWords(day)].filter(Boolean).join(', ');

/** The spoken label of a petal option: date, cycle day and the recorded facts only. */
export function dayOptionLabel(day) {
  const parts = [dateWords(day.key), cycleWords(day)];
  if (day.hasTemp) parts.push(`${formatTemperature(day.temp)} °C`);
  else parts.push(day.isFuture ? t('nothing yet') : t('temperature not recorded'));
  if (day.bleeding === 'menstruation') {
    parts.push(BLEEDING_LABELS[day.intensity] && day.intensity !== 'spotting' ? `${t('Period')} · ${t(BLEEDING_LABELS[day.intensity])}` : t('Period'));
  }
  if (day.bleeding === 'spotting') parts.push(t('Spotting'));
  if (day.userMark) parts.push(t('your mark'));
  if (day.isCycleStart) parts.push(t('cycle start'));
  if (day.isToday) parts.push(t('today'));
  return parts.filter(Boolean).join(', ');
}

const drop = (x, y) => `M${x + 5} ${y}C${x + 1} ${y + 3} ${x - 3} ${y + 3} ${x - 3} ${y}C${x - 3} ${y - 3} ${x + 1} ${y - 3} ${x + 5} ${y}Z`;

/** The shape of one day's petal, lying along 0° with its base at the petal ring. */
function petalShape(day, idSuffix = '') {
  const bx = C + BASE;
  const drops = Array.from({ length: DROPS[day.intensity] && day.bleeding === 'menstruation' ? DROPS[day.intensity] : 0 }, (_, index) => drop(bx + 100 + 12 * index, C)).join('');
  return `<g class="${petalClasses(day).join(' ')}" id="d-pc-${day.key}${idSuffix}">`
    + `<path class="d-ps" d="M${bx} ${C}${PETAL}"/><path class="d-hx" d="M${bx} ${C}${PETAL}"/>`
    + `<circle class="d-tdot" cx="${bx + 78}" cy="${C}" r="3"/>${drops ? `<path class="d-drop" d="${drops}"/>` : ''}`
    + `<circle class="d-spot" cx="${bx + 112}" cy="${C}" r="3.2"/><circle class="d-mk" cx="${bx + 128}" cy="${C}" r="4"/>`
    + `<rect class="d-cs" x="${bx + 6}" y="${C - 9}" width="3" height="18"/></g>`;
}

const HATCH = '<pattern id="d-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path class="d-hatch-line" d="M0 0V5"/></pattern>';

/** The view box that frames one petal lying along 0°: used by the flying clone and the big petal. */
export const PETAL_BOX = Object.freeze({ x: C + BASE - 4, y: C - 26, width: 158, height: 52, baseX: 4, baseY: 26 });

/** A big copy of a day's petal for the detached view: outline, fill and hatch only. */
export function bigPetalMarkup(day) {
  const box = PETAL_BOX;
  return `<svg class="d-big-petal" viewBox="${box.x} ${box.y} ${box.width} ${box.height}" aria-hidden="true" focusable="false">`
    + `<defs><pattern id="d-hatch-big" width="2" height="2" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path class="d-hatch-line" d="M0 0V2"/></pattern></defs>`
    + petalShape({ ...day, isSelected: false }, '-big') + '</svg>';
}

function numeralTransform(index, count, rotation) {
  const [x, y] = polar(petalAngle(index, count), WHEEL.numeral);
  return `translate(${f1(x)} ${f1(y)}) rotate(${f1(-rotation)})`;
}

function tagTransform(index, count, rotation) {
  const [x, y] = polar(petalAngle(index, count), 326);
  return `translate(${f1(x)} ${f1(y)}) rotate(${f1(-rotation)})`;
}

const monthName = model => new Intl.DateTimeFormat(getLocale(), { month: 'long', year: 'numeric' }).format(new Date(model.year, model.month, 1));

/** The inside of the wheel for one month (the listbox wrapper itself stays in the page). */
export function wheelMarkup(model, { rotation = rotationFor(Math.max(0, model.selectedIndex), model.days.length) } = {}) {
  const count = model.days.length;
  let ticks = '';
  model.days.forEach((day, index) => {
    const [x1, y1] = polar(petalAngle(index, count), 292);
    const [x2, y2] = polar(petalAngle(index, count), day.isCycleStart ? 312 : 300);
    ticks += `M${f1(x1)} ${f1(y1)}L${f1(x2)} ${f1(y2)}`;
  });
  const options = model.days.map((day, index) => `<g class="d-opt" id="d-day-${day.key}" data-key="${day.key}" data-index="${index}" role="option"`
    + ` aria-selected="${day.isSelected}" aria-label="${escapeHtml(dayOptionLabel(day))}" transform="rotate(${petalAngle(index, count).toFixed(3)} ${C} ${C})">`
    + `<path class="d-hit" d="M${C + BASE - 6} ${C - 14}L${C + BASE + 186} ${C - 34}V${C + 34}L${C + BASE - 6} ${C + 14}Z"/>${petalShape(day)}</g>`).join('');
  const numerals = model.days.map((day, index) => `<text class="d-numeral${day.isFuture ? ' is-future' : ''}${day.isSelected ? ' is-hidden' : ''}" transform="${numeralTransform(index, count, rotation)}">${day.day}</text>`).join('');
  const today = model.todayIndex >= 0
    ? `<g class="d-today-tag${Math.abs(model.todayIndex - model.selectedIndex) <= 1 ? ' is-hidden' : ''}" data-index="${model.todayIndex}" transform="${tagTransform(model.todayIndex, count, rotation)}"><path d="M-21 -9H17L21 -4L17 9H-21L-17 0Z"/><text class="d-cap" y="4">${escapeHtml(t('today'))}</text></g>`
    : '';
  const name = monthName(model);
  return `<div class="d-flower" role="none">
    <div class="d-rotor" role="none"><svg class="d-rotor-svg" role="none" viewBox="0 0 ${VIEW} ${VIEW}" focusable="false"><defs>${HATCH}</defs>`
    + `<path class="d-ticks" d="${ticks}"/>${options}<g aria-hidden="true">${numerals}${today}</g></svg></div>
    <svg class="d-lift" viewBox="0 0 ${VIEW} ${VIEW}" aria-hidden="true" focusable="false">
      <g class="d-slot d-slot-hover"><g class="d-slot-turn"><path class="d-under" d="${sectorPath(count)}"/><g class="d-lifter"></g></g></g>
      <g class="d-slot d-slot-selected"><g class="d-slot-turn"><g class="d-lifter"></g></g></g>
    </svg>
  </div>
  <svg class="d-frame" viewBox="0 0 ${VIEW} ${VIEW}" aria-hidden="true" focusable="false">
    <circle class="d-frame-dots" cx="${C}" cy="${C}" r="336"/>
    <circle class="d-frame-hair" cx="${C}" cy="${C}" r="${WHEEL.inner}"/>
    <circle class="d-frame-ring" cx="${C}" cy="${C}" r="${WHEEL.ring}"/>
    <path class="d-notch" d="M672 330L648 340L672 350Z"/>
    <circle class="d-hub" cx="${C}" cy="${C}" r="100"/>
    <circle class="d-frame-dots" cx="${C}" cy="${C}" r="91"/>
    <text class="d-hub-number" x="${C}" y="${C + 12}">${model.month + 1}</text>
    <text class="d-hub-month d-cap" x="${C}" y="${C + 44}">${escapeHtml(name)}</text>
    <rect class="d-focus-halo" x="444" y="300" width="232" height="80" rx="10"/>
    <rect class="d-focus-mark" x="444" y="300" width="232" height="80" rx="10"/>
  </svg>`;
}

/**
 * A copy of a petal shape without its id. Copies, not <use>, so the page's styles reach them
 * (rules do not cross into a <use> shadow tree).
 */
export function shapeCopy(shape) {
  const copy = shape.cloneNode(true);
  copy.removeAttribute('id');
  return copy;
}

/** Changes that need a rebuild: anything recorded, not the selection. */
const dataSignature = model => model.days.map(day => petalClasses({ ...day, isSelected: false }).join('.') + (day.intensity ?? '') + (day.temp ?? '')).join('|');

/**
 * The wheel controller. `element` is the listbox wrapper. Callbacks:
 * onSelect(index, day) right after a selection moves, onSettle(index, day) once the rotor
 * rests, onActivate(index, day) for a click on a petal.
 */
export function createWheel({
  element,
  onSelect = () => {},
  onSettle = () => {},
  onActivate = () => {},
  reducedMotion = () => false,
  schedule = callback => requestAnimationFrame(callback),
  cancelSchedule = frame => cancelAnimationFrame(frame),
  now = () => performance.now(),
}) {
  const state = { model: null, signature: '', count: 0, selected: 0, rotation: 0, hover: -1, detached: -1, moving: false };
  let rotor = null;
  let rotorAnimation = null;
  let options = [];
  let shapes = [];
  let numerals = [];
  let todayTag = null;
  let hoverSlot = null;
  let selectedSlot = null;
  let box = null;
  let scale = 1;
  const spring = { x: 0, v: 0, target: 0, response: STEP_RESPONSE, frame: null, last: 0 };

  const rimPx = () => WHEEL.tip * scale;
  const degToPx = degrees => (degrees * Math.PI / 180) * rimPx();
  const pxToDeg = px => (px / rimPx()) * 180 / Math.PI;

  function measure() {
    const rect = element.getBoundingClientRect();
    box = { cx: rect.left + rect.width / 2, cy: rect.top + rect.height / 2, left: rect.left, top: rect.top, width: rect.width };
    scale = rect.width / VIEW || 1;
    return box;
  }

  function writeRotation(degrees) {
    state.rotation = degrees;
    if (!rotor) return;
    const frames = [{ transform: `rotate(${degrees.toFixed(3)}deg)` }];
    if (rotorAnimation && typeof rotorAnimation.effect?.setKeyframes === 'function') rotorAnimation.effect.setKeyframes(frames);
    else if (typeof rotor.animate === 'function') rotorAnimation = rotor.animate(frames, { duration: 0, fill: 'forwards' });
  }

  function slotAt(slot, index) {
    slot.querySelector('.d-slot-turn').setAttribute('transform', `rotate(${(petalAngle(index, state.count) + state.rotation).toFixed(3)} ${C} ${C})`);
    const lifter = slot.querySelector('.d-lifter');
    if (lifter.dataset.index !== String(index) || lifter.dataset.classes !== shapes[index].getAttribute('class')) {
      lifter.replaceChildren(shapeCopy(shapes[index]));
      lifter.dataset.index = String(index);
      lifter.dataset.classes = shapes[index].getAttribute('class');
    }
  }

  function uprightLabels() {
    const { count, rotation, selected } = state;
    numerals.forEach((text, index) => {
      text.setAttribute('transform', numeralTransform(index, count, rotation));
      text.classList.toggle('is-hidden', index === selected);
    });
    if (todayTag) {
      const index = Number(todayTag.dataset.index);
      todayTag.setAttribute('transform', tagTransform(index, count, rotation));
      todayTag.classList.toggle('is-hidden', Math.abs(index - selected) <= 1);
    }
  }

  function showSelectedLift() {
    const index = state.selected;
    if (!selectedSlot) return;
    if (state.moving || index === state.detached || index === state.hover) { selectedSlot.classList.remove('is-on'); return; }
    slotAt(selectedSlot, index);
    options[index]?.classList.add('is-lifted');
    selectedSlot.classList.add('is-on');
  }

  function setHover(index) {
    if (index === state.hover) return;
    const previous = state.hover;
    if (previous >= 0 && previous !== state.selected) options[previous]?.classList.remove('is-lifted');
    state.hover = index;
    element.classList.toggle('is-over', index >= 0);
    if (!hoverSlot) return;
    if (index < 0 || index === state.detached || state.moving) {
      hoverSlot.classList.remove('is-on', 'is-up', 'is-pressed');
      if (state.moving) state.hover = -1;
      if (previous === state.selected) showSelectedLift();
      return;
    }
    slotAt(hoverSlot, index);
    hoverSlot.classList.remove('is-pressed');
    hoverSlot.classList.add('is-on', 'is-up');
    options[index].classList.add('is-lifted');
    if (index === state.selected) selectedSlot.classList.remove('is-on');
    else if (previous === state.selected) showSelectedLift();
  }

  function startMoving() {
    if (state.moving) return;
    setHover(-1);
    state.moving = true;
    element.classList.add('is-moving');
    selectedSlot?.classList.remove('is-on');
    options.forEach(option => option.classList.remove('is-lifted'));
  }

  let lastPointer = null;
  let dragging = false;

  function settle() {
    state.moving = false;
    element.classList.remove('is-moving');
    uprightLabels();
    showSelectedLift();
    if (lastPointer && !dragging) setHover(pick(lastPointer.x, lastPointer.y));
    onSettle(state.selected, state.model.days[state.selected]);
  }

  function tick() {
    const time = now();
    const dt = (time - spring.last) / 1000;
    spring.last = time;
    const next = springStep(spring, spring.target, dt, spring.response);
    const limit = degToPx(MAX_DEGREES_PER_SECOND);
    spring.x = next.x;
    spring.v = Math.max(-limit, Math.min(limit, next.v));
    if (settled(spring, spring.target)) {
      spring.x = spring.target;
      spring.v = 0;
      spring.frame = null;
      writeRotation(pxToDeg(spring.x));
      settle();
      return;
    }
    writeRotation(pxToDeg(spring.x));
    spring.frame = schedule(tick);
  }

  function stopSpring() {
    if (spring.frame !== null) cancelSchedule(spring.frame);
    spring.frame = null;
  }

  function turnTo(degrees, response = STEP_RESPONSE, velocityPx) {
    if (!box) measure();
    if (reducedMotion() || !box.width) {
      stopSpring();
      startMoving();
      writeRotation(degrees);
      spring.x = spring.target = degToPx(degrees);
      spring.v = 0;
      settle();
      return;
    }
    spring.target = degToPx(degrees);
    spring.response = response;
    if (velocityPx != null) spring.v = velocityPx;
    if (spring.frame === null) {
      spring.x = degToPx(state.rotation);
      spring.last = now();
      startMoving();
      spring.frame = schedule(tick);
    }
  }

  function markSelected(index) {
    shapes[state.selected]?.classList.remove('selected');
    options[state.selected]?.setAttribute('aria-selected', 'false');
    if (state.detached >= 0 && state.detached !== index) {
      options[state.detached]?.classList.remove('is-detached');
      state.detached = index;
      options[index].classList.add('is-detached');
    }
    state.selected = index;
    shapes[index].classList.add('selected');
    options[index].setAttribute('aria-selected', 'true');
    element.setAttribute('aria-activedescendant', options[index].id);
  }

  /** Moves the selection; the rotor turns unless `spin` is false. */
  function select(index, { spin = true, response, velocity, silent = false } = {}) {
    if (!state.model) return;
    const next = Math.max(0, Math.min(state.count - 1, index));
    const changed = next !== state.selected;
    markSelected(next);
    if (changed && !silent) onSelect(next, state.model.days[next]);
    if (spin) turnTo(rotationFor(next, state.count), response, velocity);
  }

  function build(model) {
    stopSpring();
    rotorAnimation?.cancel();
    rotorAnimation = null;
    state.model = model;
    state.signature = dataSignature(model);
    state.count = model.days.length;
    state.selected = Math.max(0, model.selectedIndex);
    state.hover = -1;
    state.detached = -1;
    state.moving = false;
    element.classList.remove('is-moving', 'is-over');
    const rotation = rotationFor(state.selected, state.count);
    element.innerHTML = wheelMarkup({ ...model, selectedIndex: state.selected, days: model.days.map((day, index) => ({ ...day, isSelected: index === state.selected })) }, { rotation });
    element.setAttribute('aria-label', monthName(model));
    rotor = element.querySelector('.d-rotor');
    options = [...element.querySelectorAll('.d-opt')];
    shapes = options.map(option => option.querySelector('.d-pc'));
    numerals = [...element.querySelectorAll('.d-numeral')];
    todayTag = element.querySelector('.d-today-tag');
    hoverSlot = element.querySelector('.d-slot-hover');
    selectedSlot = element.querySelector('.d-slot-selected');
    element.setAttribute('aria-activedescendant', options[state.selected]?.id ?? '');
    writeRotation(rotation);
    spring.x = spring.target = degToPx(rotation);
    spring.v = 0;
    showSelectedLift();
  }

  /** Follows the store: rebuilds for another month or new data, otherwise moves the selection. */
  function update(model, { follow = true } = {}) {
    if (!state.model || model.monthKey !== state.model.monthKey || dataSignature(model) !== state.signature) {
      const keep = state.model?.monthKey === model.monthKey && !follow ? state.selected : model.selectedIndex;
      const detached = state.model?.monthKey === model.monthKey ? state.detached : -1;
      build({ ...model, selectedIndex: keep });
      if (detached >= 0) setDetached(state.selected);
      return true;
    }
    state.model = { ...model, days: model.days };
    if (follow && model.selectedIndex >= 0 && model.selectedIndex !== state.selected) select(model.selectedIndex, { silent: true });
    return false;
  }

  function setDetached(index) {
    if (state.detached >= 0) options[state.detached]?.classList.remove('is-detached');
    state.detached = index;
    if (index >= 0) {
      options[index].classList.add('is-detached');
      options[index].classList.remove('is-lifted');
      if (state.hover === index) hoverSlot.classList.remove('is-on');
      selectedSlot.classList.remove('is-on');
    } else showSelectedLift();
  }

  // ─── pointer: one listener set, polar maths ───
  const tracker = createVelocityTracker();
  let down = null;
  const local = (x, y) => [(x - box.cx) / scale, (y - box.cy) / scale];
  function pick(x, y) {
    if (!state.model) return -1;
    if (!box) measure();
    const [dx, dy] = local(x, y);
    return hitTest(dx, dy, state.rotation, state.count);
  }
  const angleOf = (x, y) => Math.atan2(y - box.cy, x - box.cx) * 180 / Math.PI;

  element.addEventListener('pointerenter', measure);
  element.addEventListener('pointermove', event => {
    lastPointer = { x: event.clientX, y: event.clientY };
    if (down) {
      const moved = Math.hypot(event.clientX - down.x, event.clientY - down.y);
      if (!dragging && moved > (event.pointerType === 'touch' ? 8 : 4)) {
        dragging = true;
        element.classList.add('is-dragging');
        element.setPointerCapture?.(event.pointerId);
        stopSpring();
        startMoving();
        down.angle = angleOf(event.clientX, event.clientY);
        down.rotation = state.rotation;
        down.turned = 0;
        tracker.reset();
      }
      if (dragging) {
        let delta = angleOf(event.clientX, event.clientY) - down.angle;
        delta = ((delta + 540) % 360) - 180;
        down.angle += delta;
        down.turned += delta;
        const raw = down.rotation + down.turned;
        const min = rotationFor(state.count - 1, state.count);
        let rotation = raw;
        if (raw > 0) rotation = rubberband(raw, 60);
        else if (raw < min) rotation = min - rubberband(min - raw, 60);
        writeRotation(rotation);
        tracker.add(raw, event.timeStamp);
        const near = indexAtRotation(rotation, state.count);
        if (near !== state.selected) select(near, { spin: false });
        return;
      }
    }
    if (!state.moving) setHover(pick(event.clientX, event.clientY));
  });
  element.addEventListener('pointerleave', () => {
    lastPointer = null;
    if (!dragging) {
      down = null;
      hoverSlot?.classList.remove('is-pressed');
      setHover(-1);
    }
  });
  element.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !state.model) return;
    measure();
    const [dx, dy] = local(event.clientX, event.clientY);
    const radius = Math.hypot(dx, dy);
    if (radius < 60 || radius > 340) return;
    down = { x: event.clientX, y: event.clientY, index: pick(event.clientX, event.clientY) };
    if (down.index >= 0 && down.index === state.hover) hoverSlot.classList.add('is-pressed');
  });
  function endPointer(event) {
    if (!down) return;
    const pressed = down;
    down = null;
    hoverSlot?.classList.remove('is-pressed');
    if (dragging) {
      dragging = false;
      element.classList.remove('is-dragging');
      const velocity = Math.max(-MAX_DEGREES_PER_SECOND, Math.min(MAX_DEGREES_PER_SECOND, tracker.velocity()));
      const projected = state.rotation + velocity * 0.12;
      select(indexAtRotation(projected, state.count), { response: FLING_RESPONSE, velocity: degToPx(velocity) });
      return;
    }
    if (event.type === 'pointercancel' || pressed.index < 0) return;
    element.focus({ preventScroll: true });
    select(pressed.index);
    onActivate(pressed.index, state.model.days[pressed.index]);
  }
  element.addEventListener('pointerup', endPointer);
  element.addEventListener('pointercancel', endPointer);
  element.addEventListener('lostpointercapture', event => { if (dragging) endPointer(event); });

  // Mouse wheel and trackpad: one petal per notch; a trackpad steps every 60 px.
  let wheelDistance = 0;
  let wheelTimer = 0;
  element.addEventListener('wheel', event => {
    if (!state.model) return;
    event.preventDefault();
    const delta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
    if (event.deltaMode !== 0 || Math.abs(delta) >= 50) {
      wheelDistance = 0;
      select(state.selected + Math.sign(delta));
      return;
    }
    wheelDistance += delta;
    clearTimeout(wheelTimer);
    wheelTimer = setTimeout(() => { wheelDistance = 0; }, 120);
    while (Math.abs(wheelDistance) >= WHEEL_STEP_PX) {
      const direction = Math.sign(wheelDistance);
      wheelDistance -= WHEEL_STEP_PX * direction;
      select(state.selected + direction);
    }
  }, { passive: false });

  return {
    build,
    update,
    select,
    measure,
    setDetached,
    get selected() { return state.selected; },
    get count() { return state.count; },
    get model() { return state.model; },
    get moving() { return state.moving; },
    get rotation() { return state.rotation; },
    get scale() { return scale; },
    /** Screen point of a petal's base and its angle, from geometry and one cached box. */
    petalOnScreen(index, { rect = measure(), rotation = state.rotation } = {}) {
      const unit = rect.width / VIEW;
      const angle = petalAngle(index, state.count) + rotation;
      const [x, y] = polar(angle, BASE + 6);
      return { x: rect.left + x * unit, y: rect.top + y * unit, angle, unit };
    },
    /** Settled rotation for a petal (its place at the notch). */
    restingRotation: index => rotationFor(index, state.count),
    svgNamespace: SVG_NS,
  };
}
