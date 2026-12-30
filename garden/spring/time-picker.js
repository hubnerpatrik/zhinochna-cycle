// garden/spring/time-picker.js — the day page's "Measured at" field: a painted hour/minute picker.
// ─────────────────────────────────────────────
// Replaces the browser's native time dropdown (blue system list) with the garden's own look:
// the value is typed straight into the row's ink line ("715" or "7:15" → 07:15, read on Enter or
// when the field is left); the clock button opens a paper card with two columns,
// hours and minutes; the chosen number sits on the garden's teal swathe, the pointer draws it
// faded under a number (garden/spring/underline.js, the drop-downs' choice list). Keyboard: arrows move inside a
// column, Tab goes to the next one, Enter or Esc closes, Home/End jump. Mouse: one click per
// column, or click and drag a column (ui/drag-scroll.js) to pick the number left in the middle. "Now" fills in the current time. Alt+↓ in the field opens the card. The card floats on the stage (fixed, under the field) so no later row can cover it;
// it follows the field when the page scrolls and closes once the field scrolls away. It never owns data: `onChange("HH:MM" | "")` reports every pick.
//
//   createTimePicker({ id, label, onChange }) → { el, set(value) }

import { t } from '../../i18n.js';
import { applyLayoutClass } from '../../ui/layout-classes.js';
import { attachDragScroll } from '../../ui/drag-scroll.js';
import { createWheelStepper } from '../../ui/wheel-step.js';
import { h, icon, nextId } from './day-dom.js';
import { attachUnderline } from './underline.js';
import { REDUCED, SPRING_SNAP, animateTo, prefersReducedMotion, setTo, tween } from './motion.js';

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = Array.from({ length: 60 }, (_, i) => i);
const pad = n => String(n).padStart(2, '0');

/** "07:05" → { hour: 7, minute: 5 }; anything else → null. */
export function parseTime(value) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(value ?? ''));
  return match ? { hour: Number(match[1]), minute: Number(match[2]) } : null;
}

/**
 * A time typed by hand, read loosely: "7", "715", "0715", "7:15", "7.15" and "7 15" all work.
 * Returns "HH:MM", "" for an empty field, or null when it is not a time.
 */
export function readTypedTime(text) {
  const raw = String(text ?? '').trim();
  if (!raw) return '';
  let hour;
  let minute;
  const split = /^(\d{1,2})\s*[:.,\s]\s*(\d{1,2})$/.exec(raw);
  if (split) [hour, minute] = [split[1], split[2]];
  else if (/^\d{1,4}$/.test(raw)) [hour, minute] = raw.length <= 2 ? [raw, '0'] : [raw.slice(0, -2), raw.slice(-2)];
  else return null;
  const time = { hour: Number(hour), minute: Number(minute) };
  return time.hour <= 23 && time.minute <= 59 ? formatTime(time) : null;
}

/** { hour, minute } → "HH:MM". */
export const formatTime = ({ hour, minute }) => `${pad(hour)}:${pad(minute)}`;

/** One scrolling column (role listbox) of numbers; the chosen one is aria-selected. */
function createColumn({ label, values, onPick, onClose }) {
  const id = nextId('gs-time-col');
  const list = h('div', 'gs-time-col g-focus', { role: 'listbox', tabindex: '0', 'aria-label': label });
  const options = values.map(value => {
    const option = h('div', 'gs-time-opt', { role: 'option', id: `${id}-${value}`, 'aria-selected': 'false', 'data-value': String(value) }, pad(value));
    attachUnderline(option, { kind: 'option', color: 'var(--g-teal)', seed: value, className: 'gs-time-ul' }, { mode: 'choice' });
    list.append(option);
    return option;
  });
  let selected = null;

  function show(value, { scroll = true, smooth = false } = {}) {
    selected = value;
    options.forEach((option, i) => option.setAttribute('aria-selected', String(values[i] === value)));
    const option = value == null ? null : options[values.indexOf(value)];
    if (option) list.setAttribute('aria-activedescendant', option.id);
    else list.removeAttribute('aria-activedescendant');
    if (scroll && option) {
      const top = option.offsetTop - (list.clientHeight - option.offsetHeight) / 2;
      list.scrollTo({ top, behavior: smooth && !prefersReducedMotion() ? 'smooth' : 'auto' });
    }
  }

  list.addEventListener('click', event => {
    const option = event.target.closest?.('.gs-time-opt');
    if (!option) return;
    const value = Number(option.dataset.value);
    show(value, { scroll: false });
    onPick(value);
  });
  // Click and drag with the mouse scrolls the column; the number left in the middle is picked.
  attachDragScroll(list, {
    onEnd() {
      const middle = list.scrollTop + list.clientHeight / 2;
      const nearest = options.reduce((best, option) => (
        Math.abs(option.offsetTop + option.offsetHeight / 2 - middle) < Math.abs(best.offsetTop + best.offsetHeight / 2 - middle) ? option : best
      ));
      const value = Number(nearest.dataset.value);
      show(value, { smooth: true });
      onPick(value);
    },
  });
  function move(key) {
    const index = selected == null ? -1 : values.indexOf(selected);
    const moves = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: values.length - 1, PageDown: index + 6, PageUp: index - 6 };
    const next = values[Math.max(0, Math.min(values.length - 1, index < 0 && key === 'ArrowUp' ? 0 : moves[key]))];
    if (next === selected) return;
    show(next, { smooth: true });
    onPick(next);
  }
  // One wheel notch = one value (Patrik, 2026-12-21), like the arrow keys.
  const wheelStep = createWheelStepper();
  list.addEventListener('wheel', event => {
    event.preventDefault();
    const step = wheelStep(event.deltaY, event.deltaMode);
    if (step) move(step > 0 ? 'ArrowDown' : 'ArrowUp');
  }, { passive: false });
  list.addEventListener('keydown', event => {
    if (['ArrowDown', 'ArrowUp', 'Home', 'End', 'PageDown', 'PageUp'].includes(event.key)) {
      event.preventDefault();
      move(event.key);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onClose(true);
    }
  });
  return { el: list, show };
}

export function createTimePicker({ id, label, onChange }) {
  const el = h('div', 'gs-time');
  const field = h('div', 'gs-day-line-input gs-day-time-input gs-time-field');
  const input = h('input', 'gs-time-text', {
    id, type: 'text', inputmode: 'numeric', autocomplete: 'off', spellcheck: 'false', maxlength: '5', placeholder: '--:--',
  });
  const panelId = nextId('gs-time-panel');
  const trigger = h('button', 'gs-time-trigger g-focus', {
    type: 'button', 'aria-label': t('Choose time'), 'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'aria-controls': panelId,
  }, icon('clock', 'gs-time-icon'));
  const panel = h('div', 'gs-time-panel', { id: panelId, role: 'dialog', 'aria-label': label, hidden: true });
  field.append(input, trigger);
  el.append(field);
  const inside = node => el.contains(node) || panel.contains(node);

  let value = '';
  let open = false;

  const current = () => parseTime(value);
  function pick(part, number) {
    const now = current() ?? { hour: 7, minute: 0 };
    value = formatTime({ ...now, [part]: number });
    render();
    hours.show(parseTime(value).hour, { scroll: false });
    minutes.show(parseTime(value).minute, { scroll: false });
    onChange(value);
  }

  const hours = createColumn({ label: t('Hours'), values: HOURS, onPick: n => pick('hour', n), onClose: close });
  const minutes = createColumn({ label: t('Minutes'), values: MINUTES, onPick: n => pick('minute', n), onClose: close });
  const sep = h('span', 'gs-time-sep', { 'aria-hidden': 'true' }, ':');
  // The label sits in a span so the slab can shear while the caps stay upright.
  const clear = h('button', 'gs-time-btn g-focus', { type: 'button' }, h('span', null, undefined, t('Clear')));
  const now = h('button', 'gs-time-btn g-focus', { type: 'button' }, h('span', null, undefined, t('Now')));
  const done = h('button', 'gs-time-btn gs-time-btn--ink g-focus', { type: 'button' }, h('span', null, undefined, t('Done')));
  const columns = h('div', 'gs-time-cols', undefined, [hours.el, sep, minutes.el]);
  panel.append(columns, h('div', 'gs-time-foot', undefined, [clear, now, done]));

  /** Takes a new value from typing or "Now", reports it and moves the open card's columns. */
  function commit(next) {
    if (next === value) { render(); return; }
    value = next;
    render();
    const time = parseTime(value);
    if (open) { hours.show(time?.hour ?? null, { smooth: true }); minutes.show(time?.minute ?? null, { smooth: true }); }
    onChange(value);
  }
  now.addEventListener('click', () => {
    const date = new Date();
    commit(formatTime({ hour: date.getHours(), minute: date.getMinutes() }));
    close(true);
  });
  // Typing: a value that is not a time is marked while typing and put back when the field is left.
  input.addEventListener('input', () => input.classList.toggle('is-invalid', readTypedTime(input.value) === null));
  input.addEventListener('change', () => {
    const typed = readTypedTime(input.value);
    commit(typed === null ? value : typed);
  });
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter') {
      event.preventDefault();
      const typed = readTypedTime(input.value);
      commit(typed === null ? value : typed);
    } else if (event.key === 'ArrowDown' && event.altKey) {
      event.preventDefault();
      openPanel();
    }
  });

  clear.addEventListener('click', () => {
    value = '';
    render();
    onChange('');
    close(true);
  });
  done.addEventListener('click', () => close(true));

  function render() {
    input.value = value;
    input.classList.remove('is-invalid');
    clear.disabled = !value;
  }

  // The page scrolled under the card (not a column inside it): the card would drift, so close.
  function onScroll(event) {
    if (event?.target instanceof Node && panel.contains(event.target)) return;
    const box = field.getBoundingClientRect();
    if (box.bottom < 0 || box.top > window.innerHeight) { close(false); return; }
    position();
  }

  function onOutside(event) {
    if (!inside(event.target)) close(false);
  }

  const place = (x, y) => applyLayoutClass(panel, panelId, { '--gs-time-x': x, '--gs-time-y': y });

  /** Under the field, or above it when there is no room below. */
  function position() {
    const box = field.getBoundingClientRect();
    const left = Math.max(8, Math.min(box.left, window.innerWidth - panel.offsetWidth - 8));
    const below = box.bottom + 6;
    const height = panel.offsetHeight;
    place(left, below + height > window.innerHeight - 8 ? Math.max(8, box.top - 6 - height) : below);
  }

  /** Scrolls the day page so the card fits under the field instead of covering the heading above it. */
  function makeRoomBelow() {
    const scroller = el.closest('[data-day-scroll]');
    if (!scroller) return;
    const box = field.getBoundingClientRect();
    const need = box.bottom + 6 + panel.offsetHeight - (window.innerHeight - 8);
    const room = scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop;
    if (need > 0 && room > 0) scroller.scrollTop += Math.min(need, room);
  }

  function openPanel() {
    if (open) return;
    open = true;
    (el.closest('.gs-stage') ?? document.body).append(panel);
    panel.hidden = false;
    makeRoomBelow();
    position();

    trigger.setAttribute('aria-expanded', 'true');
    const time = current();
    hours.show(time?.hour ?? 7);
    minutes.show(time?.minute ?? 0);
    if (!time) { hours.show(null, { scroll: false }); minutes.show(null, { scroll: false }); }
    if (prefersReducedMotion()) { setTo(panel, { opacity: 0 }); animateTo(panel, { opacity: 1 }, REDUCED); }
    else { setTo(panel, { opacity: 0, y: -10, skewX: -6 }); animateTo(panel, { opacity: 1, y: 0, skewX: 0 }, SPRING_SNAP); }
    hours.el.focus({ preventScroll: true });
    document.addEventListener('pointerdown', onOutside, true);
    document.addEventListener('focusin', onFocusElsewhere, true);
    document.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll);
  }

  // Tab past the card's last list moves focus out with no relatedTarget (the browser bar first):
  // the card closes when focus lands anywhere outside it.
  function onFocusElsewhere(event) {
    if (open && !inside(event.target)) close(false);
  }

  function close(focusTrigger) {
    if (!open) return;
    open = false;
    trigger.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', onOutside, true);
    document.removeEventListener('focusin', onFocusElsewhere, true);
    document.removeEventListener('scroll', onScroll, true);
    window.removeEventListener('resize', onScroll);
    const finish = () => { if (!open) { panel.hidden = true; panel.remove(); } };
    const anim = animateTo(panel, { opacity: 0, y: -6 }, prefersReducedMotion() ? REDUCED : tween(140, 'ease-out'));
    if (anim?.finished) anim.finished.then(finish, finish); else finish();
    if (focusTrigger) trigger.focus({ preventScroll: true });
  }

  trigger.addEventListener('click', () => (open ? close(true) : openPanel()));
  // Keys inside the card belong to it: Esc closes the card, not the day page.
  panel.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.preventDefault(); close(true); }
    event.stopPropagation();
  });
  el.addEventListener('focusout', event => {
    if (open && event.relatedTarget && !inside(event.relatedTarget)) close(false);
  });
  panel.addEventListener('focusout', event => {
    if (open && event.relatedTarget && !inside(event.relatedTarget)) close(false);
  });

  render();
  return {
    el,
    /** Shows the draft's value ("HH:MM" or ""), without reporting a change. */
    set(next) {
      const clean = parseTime(next) ? next : '';
      if (clean === value) return;
      value = clean;
      render();
    },
  };
}

// The classic dialogs the garden opens (map settings, new map) bring the classic hour/minute drum
// (ui/time-picker.js). Its chosen number gets the same teal swathe instead of an ink slab: every
// option button that shows up while the garden runs gets an underline bound to its aria-selected.
const CLASSIC_OPTIONS = '.time-picker-options button[role="option"]';

export function installClassicTimePickerUnderlines(root = document) {
  const bound = new WeakSet();
  const bind = button => {
    if (bound.has(button)) return;
    bound.add(button);
    attachUnderline(button, { kind: 'option', color: 'var(--g-teal, #1e9fa4)', seed: Number(button.textContent) || 0, className: 'gs-time-ul' }, { mode: 'choice' });
  };
  const scan = node => {
    if (node.nodeType !== 1) return;
    if (node.matches?.(CLASSIC_OPTIONS)) bind(node);
    node.querySelectorAll?.(CLASSIC_OPTIONS).forEach(bind);
  };
  const top = root.documentElement ?? root;
  scan(top);
  const observer = new MutationObserver(records => records.forEach(record => record.addedNodes.forEach(scan)));
  observer.observe(top, { childList: true, subtree: true });
  return () => observer.disconnect();
}
