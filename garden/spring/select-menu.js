// garden/spring/select-menu.js — painted drop-down lists for every <select> in the garden.
// ─────────────────────────────────────────────
// The browser's own drop-down (blue system highlight, system font) breaks the garden's paper look.
// Each <select> under the garden (stage, garden sheets and the classic editors opened over it)
// gets a trigger button and a paper listbox in the time picker's look; the chosen option sits on
// the garden's teal swathe, the option under the pointer or the arrow keys gets the same swathe,
// faded. The native <select> stays in the DOM, hidden, as the only source of truth:
// forms, labels, names and every `select.value = …` keep working, and a pick sets its value and
// fires the usual input/change events.
//
// Keyboard (WAI-ARIA select-only combobox): Enter, Space, ↑/↓ or Alt+↓ open; ↑/↓, Home/End,
// PgUp/PgDn and typing move; Enter or Space picks; Esc closes without a change; Tab picks the
// highlighted option and moves on.
//
//   installSelectMenus(root = document) → () => void   (enhances present and future selects)
//   enhanceSelect(select) → { el, refresh(), destroy() } | null

import { applyLayoutClass } from '../../ui/layout-classes.js';
import { createUnderline, underlineState } from './underline.js';
import { prefersReducedMotion } from './motion.js';
import { haptic } from './haptics.js';

const ENHANCED = new WeakMap();
const SCOPE = '.gs-stage select, dialog select, .modal select';
const GAP = 6;
const EDGE = 8;
// The list fades out after a pick, so the swathe is seen landing on the chosen option.
const CLOSE_MS = 120;
let nextId = 0;

/** Index reached from `from` by a navigation key over `count` options (skipping disabled ones). */
export function stepIndex(disabled, from, key, page = 6) {
  const count = disabled.length;
  if (!count) return -1;
  const enabled = index => index >= 0 && index < count && !disabled[index];
  const walk = (start, dir) => {
    for (let i = start; i >= 0 && i < count; i += dir) if (enabled(i)) return i;
    return -1;
  };
  let target = from;
  if (key === 'Home') target = walk(0, 1);
  else if (key === 'End') target = walk(count - 1, -1);
  else if (key === 'ArrowDown') target = walk(from + 1, 1);
  else if (key === 'ArrowUp') target = walk(from - 1, -1);
  else if (key === 'PageDown') target = walk(Math.min(count - 1, from + page), -1);
  else if (key === 'PageUp') target = walk(Math.max(0, from - page), 1);
  return target === -1 ? from : target;
}

/** First option after `from` (wrapping) whose label starts with the typed text, or -1. */
export function matchTypeahead(labels, disabled, from, text) {
  const query = text.trim().toLocaleLowerCase();
  if (!query) return -1;
  const count = labels.length;
  // A repeated single letter cycles through the options with that letter.
  const repeated = [...query].every(ch => ch === query[0]);
  const needle = repeated ? query[0] : query;
  const start = repeated || query.length === 1 ? from + 1 : from;
  for (let k = 0; k < count; k += 1) {
    const i = (start + k + count) % count;
    if (!disabled[i] && labels[i].trim().toLocaleLowerCase().startsWith(needle)) return i;
  }
  return -1;
}

// Read lazily: the pure helpers above are also imported by node tests, which have no DOM.
const proto = () => globalThis.HTMLSelectElement.prototype;
const nativeValue = { get: function get() { return Object.getOwnPropertyDescriptor(proto(), 'value').get.call(this); },
  set: function set(v) { Object.getOwnPropertyDescriptor(proto(), 'value').set.call(this, v); } };
const nativeIndex = { get: function get() { return Object.getOwnPropertyDescriptor(proto(), 'selectedIndex').get.call(this); },
  set: function set(v) { Object.getOwnPropertyDescriptor(proto(), 'selectedIndex').set.call(this, v); } };

function labelOf(select) {
  const label = select.labels?.[0];
  if (label) {
    if (!label.id) label.id = `gs-select-label-${++nextId}`;
    return { labelledBy: label.id };
  }
  if (select.getAttribute('aria-labelledby')) return { labelledBy: select.getAttribute('aria-labelledby') };
  return { label: select.getAttribute('aria-label') || select.name || '' };
}

export function enhanceSelect(select) {
  if (ENHANCED.has(select) || select.multiple || select.size > 1) return ENHANCED.get(select) ?? null;
  const id = ++nextId;
  const wrap = document.createElement('span');
  wrap.className = 'gs-select';
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.id = `gs-select-${id}`;
  trigger.className = `gs-select-trigger ${select.className}`.trim();
  trigger.setAttribute('role', 'combobox');
  trigger.setAttribute('aria-haspopup', 'listbox');
  trigger.setAttribute('aria-expanded', 'false');
  const value = document.createElement('span');
  value.className = 'gs-select-value';
  value.id = `gs-select-${id}-value`;
  const chevron = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  chevron.setAttribute('viewBox', '0 0 12 12');
  chevron.setAttribute('aria-hidden', 'true');
  chevron.setAttribute('class', 'gs-select-chevron');
  chevron.innerHTML = '<path d="M2 4.5 6 8.5l4-4" fill="none" stroke="currentColor" stroke-width="1.6"/>';
  trigger.append(value, chevron);
  const list = document.createElement('div');
  list.id = `gs-select-${id}-list`;
  list.className = 'gs-select-list';
  list.setAttribute('role', 'listbox');
  list.tabIndex = -1;
  list.hidden = true;
  // The top layer: no scrolling sheet or dialog can clip the list, and it sits above open dialogs.
  const topLayer = typeof list.showPopover === 'function';
  if (topLayer) list.popover = 'manual';
  trigger.setAttribute('aria-controls', list.id);

  const naming = labelOf(select);
  if (naming.labelledBy) {
    trigger.setAttribute('aria-labelledby', `${naming.labelledBy} ${value.id}`);
    list.setAttribute('aria-labelledby', naming.labelledBy);
  } else if (naming.label) {
    trigger.setAttribute('aria-label', naming.label);
    list.setAttribute('aria-label', naming.label);
  }

  select.classList.add('gs-select-native');
  select.tabIndex = -1;
  select.setAttribute('aria-hidden', 'true');
  select.before(wrap);
  // The trigger comes first: a wrapping <label> activates its first control.
  wrap.append(trigger, select, list);

  let active = -1;
  let underlines = [];
  let typed = '';
  let typedTimer = 0;
  let closing = null;
  const options = () => Array.from(select.options);
  const disabledFlags = () => options().map(o => o.disabled || o.parentElement?.disabled === true);

  function refresh() {
    const chosen = select.options[nativeIndex.get.call(select)];
    value.textContent = chosen ? chosen.textContent : '';
    trigger.disabled = select.disabled;
    trigger.classList.toggle('is-placeholder', !chosen || chosen.value === '');
  }

  // Code that sets select.value / selectedIndex directly must repaint the trigger too.
  Object.defineProperty(select, 'value', {
    configurable: true,
    get() { return nativeValue.get.call(this); },
    set(next) { nativeValue.set.call(this, next); refresh(); },
  });
  Object.defineProperty(select, 'selectedIndex', {
    configurable: true,
    get() { return nativeIndex.get.call(this); },
    set(next) { nativeIndex.set.call(this, next); refresh(); },
  });
  const observer = new MutationObserver(() => { refresh(); if (wrap.classList.contains('is-open')) build(); });
  observer.observe(select, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['disabled', 'selected', 'label'] });

  function build() {
    const current = nativeIndex.get.call(select);
    underlines = [];
    list.replaceChildren(...options().map((option, index) => {
      const item = document.createElement('div');
      item.id = `${list.id}-${index}`;
      item.className = 'gs-select-option';
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', String(index === current));
      if (option.disabled) item.setAttribute('aria-disabled', 'true');
      item.dataset.index = String(index);
      const underline = createUnderline({ kind: 'option', color: 'var(--g-teal, #1e9fa4)', seed: index, state: index === current ? 'on' : 'off', className: 'gs-select-underline' });
      underlines[index] = underline;
      item.append(underline.el, document.createTextNode(option.textContent));
      return item;
    }));
  }

  function paintUnderlines() {
    const chosen = nativeIndex.get.call(select);
    underlines.forEach((underline, index) => underline?.update({ state: underlineState({ selected: index === chosen, hovered: index === active }) }));
  }

  function highlight(index, scroll = true) {
    active = index;
    list.querySelectorAll('.gs-select-option').forEach(item => item.classList.toggle('is-active', Number(item.dataset.index) === index));
    paintUnderlines();
    const item = list.children[index];
    if (item) {
      trigger.setAttribute('aria-activedescendant', item.id);
      if (scroll) item.scrollIntoView({ block: 'nearest' });
    } else trigger.removeAttribute('aria-activedescendant');
  }

  // The list floats over everything (fixed, in the top layer where supported), under the field or
// above it when there is no room.
  // Measured against where it actually lands, so a transformed ancestor cannot shift it.
  function position() {
    const slot = `gs-select-${id}`;
    const field = trigger.getBoundingClientRect();
    const width = Math.max(field.width, 160);
    applyLayoutClass(list, slot, { '--gs-select-x': 0, '--gs-select-y': 0, '--gs-select-w': width });
    const origin = list.getBoundingClientRect();
    const height = origin.height;
    const below = window.innerHeight - field.bottom - GAP - EDGE;
    const above = field.top - GAP - EDGE;
    const up = height > below && above > below;
    const y = up ? field.top - GAP - Math.min(height, above) : field.bottom + GAP;
    const x = Math.min(Math.max(EDGE, field.left), window.innerWidth - width - EDGE);
    list.classList.toggle('is-up', up);
    applyLayoutClass(list, slot, {
      '--gs-select-x': x - origin.left,
      '--gs-select-y': y - origin.top,
      '--gs-select-w': width,
      '--gs-select-max': Math.max(120, up ? above : below),
    });
  }

  // Hides the list at once; a close still fading out is cut short.
  function hideList() {
    closing?.cancel();
    closing = null;
    list.classList.remove('is-closing');
    if (topLayer && list.matches(':popover-open')) list.hidePopover();
    list.hidden = true;
  }

  function open() {
    if (wrap.classList.contains('is-open') || trigger.disabled) return;
    hideList();
    build();
    list.hidden = false;
    if (topLayer) list.showPopover();
    trigger.setAttribute('aria-expanded', 'true');
    wrap.classList.add('is-open');
    position();
    highlight(Math.max(0, nativeIndex.get.call(select)));
    document.addEventListener('pointerdown', onOutside, true);
    window.addEventListener('resize', close);
    document.addEventListener('scroll', onScroll, true);
  }

  function close({ fade = false } = {}) {
    if (!wrap.classList.contains('is-open')) return;
    if (fade && !prefersReducedMotion() && typeof list.animate === 'function') {
      // Only opacity moves; the list no longer takes clicks while it fades.
      list.classList.add('is-closing');
      closing = list.animate([{ opacity: 1 }, { opacity: 0 }], { duration: CLOSE_MS, easing: 'ease-in', fill: 'forwards' });
      const done = closing;
      done.finished.then(() => { if (closing === done) hideList(); }, () => {});
    } else hideList();
    trigger.setAttribute('aria-expanded', 'false');
    trigger.removeAttribute('aria-activedescendant');
    wrap.classList.remove('is-open');
    document.removeEventListener('pointerdown', onOutside, true);
    window.removeEventListener('resize', close);
    document.removeEventListener('scroll', onScroll, true);
  }

  function pick(index) {
    const option = select.options[index];
    if (!option || option.disabled) return;
    const changed = nativeIndex.get.call(select) !== index;
    nativeIndex.set.call(select, index);
    refresh();
    if (changed) {
      select.dispatchEvent(new Event('input', { bubbles: true }));
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  function onOutside(event) {
    if (!wrap.contains(event.target)) close();
  }
  function onScroll(event) {
    if (event.target !== list && !list.contains(event.target)) close();
  }

  const isOpen = () => wrap.classList.contains('is-open');
  trigger.addEventListener('click', () => (isOpen() ? close() : open()));
  trigger.addEventListener('keydown', event => {
    const { key } = event;
    if (!isOpen()) {
      if (['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(key)) {
        event.preventDefault();
        open();
        if (key === 'ArrowUp') highlight(stepIndex(disabledFlags(), active, 'ArrowUp'));
        return;
      }
      if (key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        // Typing on a closed field changes the value directly, like a native select.
        typed += key;
        clearTimeout(typedTimer);
        typedTimer = setTimeout(() => { typed = ''; }, 600);
        const found = matchTypeahead(options().map(o => o.textContent), disabledFlags(), nativeIndex.get.call(select), typed);
        if (found >= 0) pick(found);
      }
      return;
    }
    if (key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (key === 'Enter' || key === ' ') {
      event.preventDefault();
      pick(active);
      close({ fade: true });
    } else if (key === 'Tab') {
      pick(active);
      close();
    } else if (['ArrowDown', 'ArrowUp', 'Home', 'End', 'PageDown', 'PageUp'].includes(key)) {
      event.preventDefault();
      if (event.altKey && key === 'ArrowUp') { pick(active); close(); return; }
      highlight(stepIndex(disabledFlags(), active, key));
    } else if (key.length === 1 && !event.ctrlKey && !event.metaKey) {
      typed += key;
      clearTimeout(typedTimer);
      typedTimer = setTimeout(() => { typed = ''; }, 600);
      const found = matchTypeahead(options().map(o => o.textContent), disabledFlags(), active, typed);
      if (found >= 0) highlight(found);
    }
  });
  trigger.addEventListener('blur', event => {
    if (!wrap.contains(event.relatedTarget)) close();
  });
  // Keep focus on the trigger while the list is used with the mouse.
  list.addEventListener('pointerdown', event => event.preventDefault());
  list.addEventListener('pointermove', event => {
    const item = event.target.closest?.('.gs-select-option');
    if (item && item.getAttribute('aria-disabled') !== 'true') highlight(Number(item.dataset.index), false);
  });
  list.addEventListener('click', event => {
    // The list lives inside the field's wrapper, often inside a <label>: without this the click
    // reaches the label, which "clicks" its first control (the trigger) and reopens the list.
    event.preventDefault();
    const item = event.target.closest?.('.gs-select-option');
    if (!item || item.getAttribute('aria-disabled') === 'true' || !isOpen()) return;
    pick(Number(item.dataset.index));
    haptic('tap');
    close({ fade: true });
    trigger.focus();
  });
  // A <label for> click lands on the hidden select: hand focus to the trigger.
  select.addEventListener('focus', () => trigger.focus());

  refresh();
  const api = {
    el: wrap,
    refresh,
    destroy() {
      close();
      observer.disconnect();
      delete select.value;
      delete select.selectedIndex;
      select.classList.remove('gs-select-native');
      select.removeAttribute('tabindex');
      select.removeAttribute('aria-hidden');
      wrap.before(select);
      wrap.remove();
      ENHANCED.delete(select);
    },
  };
  ENHANCED.set(select, api);
  return api;
}

/** Enhances every garden <select> now and whenever new ones appear (dialogs render later). */
export function installSelectMenus(root = document) {
  const scan = node => {
    if (node.nodeType !== 1) return;
    if (node.matches?.(SCOPE)) enhanceSelect(node);
    node.querySelectorAll?.(SCOPE).forEach(select => enhanceSelect(select));
  };
  scan(root.documentElement ?? root);
  const observer = new MutationObserver(records => {
    records.forEach(record => record.addedNodes.forEach(scan));
  });
  observer.observe(root.documentElement ?? root, { childList: true, subtree: true });
  return () => observer.disconnect();
}
