// shell/keymap.js — Variant D keyboard shortcuts: one document listener, pure matching.
// ─────────────────────────────────────────────
// Shortcuts work silently (no key caps on screen). Letters and digits match the physical
// key (`event.code`), so Czech and Ukrainian layouts behave like US. Phase 1 binds only
// 1/2/3 (map views) and Esc (hub menu); later phases add the wheel keys.

export const D_KEY_BINDINGS = Object.freeze({
  Digit1: { action: 'view', view: 'flower' },
  Digit2: { action: 'view', view: 'chart' },
  Digit3: { action: 'view', view: 'garden' },
  Numpad1: { action: 'view', view: 'flower' },
  Numpad2: { action: 'view', view: 'chart' },
  Numpad3: { action: 'view', view: 'garden' },
  Escape: { action: 'menu' },
});

const EDITABLE_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);
const EDITABLE_INSIDE = '[contenteditable]:not([contenteditable="false"]), .time-picker';
// Any of these owns the keyboard, Esc included: native dialogs (the hub menu, map dialogs),
// the observation editor sheets, popovers such as the export menu, and an open language picker.
const LAYERS = ['dialog[open]', '.modal.show', '.language-picker[open]'];
// IME composition reports keyCode 229 in browsers that do not set isComposing.
const IME_KEY_CODE = 229;

function isEditable(target) {
  if (!target) return false;
  if (EDITABLE_TAGS.has(target.tagName) || target.isContentEditable) return true;
  return Boolean(target.closest?.(EDITABLE_INSIDE));
}

/** Pure: the action for a keydown, or null when the key is not ours to handle. */
export function resolveKey(event, { layerOpen = false } = {}) {
  if (!event || event.defaultPrevented || event.isComposing || event.keyCode === IME_KEY_CODE) return null;
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  if (isEditable(event.target) || layerOpen) return null;
  const binding = D_KEY_BINDINGS[event.code] ?? (event.key === 'Escape' ? D_KEY_BINDINGS.Escape : null);
  if (!binding) return null;
  // A held Esc must never reopen the menu it just closed.
  if (binding.action === 'menu' && event.repeat) return null;
  return { ...binding };
}

/** True while a dialog, editor sheet, popover or open picker is on screen. */
export function hasOpenLayer(document) {
  if (LAYERS.some(selector => document.querySelector?.(selector))) return true;
  try {
    return Boolean(document.querySelector?.(':popover-open'));
  } catch {
    return false; // Browsers without popovers have none open.
  }
}

/** Installs the one keydown listener. `isActive` is read on every key, so a narrowed window stops it. */
export function installKeymap({ document = globalThis.document, isActive, onAction }) {
  const handle = event => {
    if (!isActive()) return;
    const action = resolveKey(event, { layerOpen: hasOpenLayer(document) });
    if (!action) return;
    event.preventDefault();
    onAction(action);
  };
  document.addEventListener('keydown', handle);
  return () => document.removeEventListener('keydown', handle);
}
