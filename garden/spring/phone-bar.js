// garden/spring/phone-bar.js — the ink tab bar on a phone's bottom edge (2026-12-30).
// ─────────────────────────────────────────────
// Patrik asked for a friendlier phone layout in the same design language. On a phone every scene
// keeps its main actions in one place, under the thumb: the chart's tools and the day page's Save
// already sit on the bottom edge, and the garden and the month flower get the same strip here.
// Each button is a garden glyph over a short name; the main one wears the blush word colour.
// The strip is an ink band with a torn top edge, like the chart's dock (styles/spring/phone-bar.css).
//
//   createPhoneBar({ label, items: [{ key, icon, text, aria?, primary?, className?, onClick }] })
//     → { el, buttons: Map(key → button), setText(key, text), setDisabled(key, off), setHidden(hidden) }

import { gardenIcon } from './icons.js';
import { haptic } from './haptics.js';

export function createPhoneBar({ label, items }) {
  const el = document.createElement('nav');
  el.className = 'gs-phone-bar';
  el.setAttribute('aria-label', label);
  el.dataset.noSwipe = '';
  const buttons = new Map();
  const names = new Map();
  for (const item of items) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `g-focus gs-phone-bar-item${item.primary ? ' is-primary' : ''}${item.className ? ` ${item.className}` : ''}`;
    button.dataset.barKey = item.key;
    if (item.aria) button.setAttribute('aria-label', item.aria);
    if (item.popup) button.setAttribute('aria-haspopup', item.popup);
    const name = document.createElement('span');
    name.className = 'gs-phone-bar-name';
    name.textContent = item.text;
    button.append(gardenIcon(item.icon, 'gs-phone-bar-icon'), name);
    button.addEventListener('click', event => {
      haptic('tap');
      item.onClick?.(event);
    });
    buttons.set(item.key, button);
    names.set(item.key, name);
    el.append(button);
  }
  return {
    el,
    buttons,
    setText(key, text) {
      const name = names.get(key);
      if (name && name.textContent !== text) name.textContent = text;
    },
    setDisabled(key, off) {
      const button = buttons.get(key);
      if (button && button.disabled !== off) button.disabled = off;
    },
    /** Hidden slides the strip below the edge (transform only) and takes it out of reach. */
    setHidden(hidden) {
      if (el.classList.contains('is-hidden') === hidden) return;
      el.classList.toggle('is-hidden', hidden);
      el.inert = hidden;
    },
  };
}
