// shell/keymap.js — Variant D keyboard shortcuts: one document listener, pure matching.
// ─────────────────────────────────────────────
// Shortcuts work silently (no key caps on screen). Letters and digits match the physical
// key (`event.code`), so Czech and Ukrainian layouts behave like US. Global keys: 1/2
// (garden, chart) and Esc or Backspace (one scene up). In the flower and day scopes: arrows
// step a day (Shift ±7), PageUp/PageDown a month, Home/End the month ends, Enter opens the
// day, E edits it.

export const D_KEY_BINDINGS = Object.freeze({
  Digit1: { action: 'view', view: 'garden' },
  Digit2: { action: 'view', view: 'chart' },
  Numpad1: { action: 'view', view: 'garden' },
  Numpad2: { action: 'view', view: 'chart' },
  Escape: { action: 'up' },
  Backspace: { action: 'up' },
});
const SCENE_SCOPES = new Set(['flower', 'day']);

/** Keys of the month flower and the day; they act only while one of those scenes is shown. */
export const D_FLOWER_BINDINGS = Object.freeze({
  ArrowLeft: { action: 'day', delta: -1 },
  ArrowUp: { action: 'day', delta: -1 },
  ArrowRight: { action: 'day', delta: 1 },
  ArrowDown: { action: 'day', delta: 1 },
  PageUp: { action: 'month', delta: -1 },
  PageDown: { action: 'month', delta: 1 },
  Home: { action: 'day', edge: 'first' },
  End: { action: 'day', edge: 'last' },
  Enter: { action: 'open' },
  NumpadEnter: { action: 'open' },
  KeyE: { action: 'edit' },
});
// Links and buttons keep Enter (and E) as their own activation; the switcher keeps its arrows.
const ACTIVATES = new Set(['A', 'BUTTON', 'SUMMARY']);
const OWN_ARROWS = '.d-switch, [role="tablist"], [role="menu"], [role="radiogroup"]';

const EDITABLE_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);
const EDITABLE_INSIDE = '[contenteditable]:not([contenteditable="false"]), .time-picker';
// Any of these owns the keyboard, Esc included: native dialogs (map dialogs), the observation
// editor sheets, popovers such as the account and export menus, and an open language picker.
const LAYERS = ['dialog[open]', '.modal.show', '.language-picker[open]'];
// IME composition reports keyCode 229 in browsers that do not set isComposing.
const IME_KEY_CODE = 229;

function isEditable(target) {
  if (!target) return false;
  if (EDITABLE_TAGS.has(target.tagName) || target.isContentEditable) return true;
  return Boolean(target.closest?.(EDITABLE_INSIDE));
}

/** Pure: the action for a keydown, or null when the key is not ours to handle. */
export function resolveKey(event, { layerOpen = false, scope = null } = {}) {
  if (!event || event.defaultPrevented || event.isComposing || event.keyCode === IME_KEY_CODE) return null;
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  if (isEditable(event.target) || layerOpen) return null;
  const binding = D_KEY_BINDINGS[event.code] ?? (event.key === 'Escape' ? D_KEY_BINDINGS.Escape : null);
  if (binding) {
    // A held Esc must climb one scene, never all the way to the garden.
    if (binding.action === 'up' && event.repeat) return null;
    return { ...binding };
  }
  return SCENE_SCOPES.has(scope) ? flowerAction(event) : null;
}

function flowerAction(event) {
  const binding = D_FLOWER_BINDINGS[event.code];
  if (!binding) return null;
  const target = event.target;
  if (binding.action === 'open' || binding.action === 'edit') {
    if (event.repeat || ACTIVATES.has(target?.tagName) || target?.getAttribute?.('role') === 'button') return null;
    return { ...binding };
  }
  if (binding.action === 'day' && binding.delta && target?.closest?.(OWN_ARROWS)) return null;
  const held = event.repeat ? { repeat: true } : {};
  if (binding.action === 'day' && binding.delta && event.shiftKey) return { action: 'day', delta: binding.delta * 7, ...held };
  return { ...binding, ...held };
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
export function installKeymap({ document = globalThis.document, isActive, onAction, scope = () => null }) {
  const handle = event => {
    if (!isActive()) return;
    const action = resolveKey(event, { layerOpen: hasOpenLayer(document), scope: scope() });
    if (!action) return;
    event.preventDefault();
    onAction(action);
  };
  document.addEventListener('keydown', handle);
  return () => document.removeEventListener('keydown', handle);
}
