// garden/spring/day-dialogs.js — the day page's confirm dialog and toasts, as native elements.
// ─────────────────────────────────────────────
// The prototype used shadcn AlertDialog and sonner. Here: a modal <dialog> (focus trapped by
// the browser, Esc = cancel, one at a time) and a small toast region inside the stage
// (same text, an Undo action, 6 s, paused while hovered or focused).

import { t } from '../../i18n.js';
import { h, icon, nextId } from './day-dom.js';

const CLOSE_MS = 150;
const MAX_TOASTS = 3;
let dialogOpen = false;

// The sheet's pop-out runs 150 ms (data-state="closed" in sheet.css); then the dialog is removed.
function animateClose(dialog) {
  dialog.dataset.state = 'closed';
  window.setTimeout(() => { try { dialog.close(); } catch { /* already closed */ } dialog.remove(); }, CLOSE_MS);
}

function sheetButton(label, variant) {
  const button = h('button', `gs-sheet-btn${variant ? ` gs-sheet-btn--${variant}` : ''}`, { type: 'button' });
  button.append(h('span', null, null, label));
  return button;
}

/**
 * Promise-based confirm: { title, description?, confirmLabel?, cancelLabel?, destructive? } → boolean.
 * A second call while one is open resolves false at once (like the prototype).
 */
export function confirmDialog({ title, description, confirmLabel, cancelLabel, destructive }) {
  if (dialogOpen) return Promise.resolve(false);
  dialogOpen = true;
  return new Promise(resolve => {
    const titleId = nextId('gs-dlg-title');
    const textId = nextId('gs-dlg-text');
    const dialog = h('dialog', 'gs-sheet', {
      role: 'alertdialog', 'aria-labelledby': titleId, 'aria-describedby': description ? textId : null,
    });
    const cancel = sheetButton(t(cancelLabel ?? 'Cancel'));
    const confirm = sheetButton(t(confirmLabel ?? 'Confirm'), destructive ? 'danger' : 'primary');
    dialog.append(
      h('h2', 'gs-sheet-title', { id: titleId }, t(title)),
      ...(description ? [h('p', 'gs-sheet-text', { id: textId }, description)] : []),
      h('div', 'gs-sheet-actions', null, [cancel, confirm]),
    );
    let settled = false;
    const settle = value => {
      if (settled) return;
      settled = true;
      dialogOpen = false;
      resolve(value);
      animateClose(dialog);
    };
    cancel.addEventListener('click', () => settle(false));
    confirm.addEventListener('click', () => settle(true));
    // Esc cancels; the browser would close the dialog itself, so we take over.
    dialog.addEventListener('cancel', event => { event.preventDefault(); settle(false); });
    // Closed from outside (the app covering itself when signed out): answer "cancel", so the
    // next confirmation can open and nobody waits on this one forever.
    dialog.addEventListener('close', () => settle(false));
    // A click on the veil around the sheet cancels too (the dialog itself is the click target there).
    dialog.addEventListener('click', event => { if (event.target === dialog) settle(false); });
    // The stage's own Esc handling must not see keys meant for the dialog.
    dialog.addEventListener('keydown', event => { if (event.key === 'Escape') event.stopPropagation(); });
    (document.querySelector('.gs-stage') || document.body).append(dialog);
    dialog.showModal();
    cancel.focus();
  });
}

function toastRegion(host) {
  const stage = host?.closest?.('.gs-stage') || document.querySelector('.gs-stage') || document.body;
  let region = stage.querySelector(':scope > .gs-day-toasts');
  if (!region) {
    region = h('div', 'gs-day-toasts', { role: 'region', 'aria-label': t('Notifications'), 'aria-live': 'polite' });
    stage.append(region);
  }
  return region;
}

/**
 * A toast in the stage: show(host, message, { duration = 4000, action: { label, onClick }, error }).
 * `host` is any element inside the stage (the toast region outlives the day page).
 */
export function showToast(host, message, { duration = 4000, action, error = false } = {}) {
  const region = toastRegion(host);
  const toast = h('div', 'gs-day-toast', { role: 'status' });
  if (error) toast.append(icon('octagon-x', 'gs-day-toast-icon'));
  toast.append(h('span', 'gs-day-toast-text', null, t(message)));
  let timer = 0;
  let remaining = duration;
  let startedAt = 0;
  let closed = false;
  const dismiss = () => {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    const gone = () => toast.remove();
    if (typeof toast.animate !== 'function') return gone();
    toast.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'ease-out', fill: 'forwards' }).finished.then(gone, gone);
  };
  let paused = false;
  const run = () => { paused = false; startedAt = Date.now(); timer = setTimeout(dismiss, remaining); };
  const pause = () => {
    if (paused || closed) return;
    paused = true;
    clearTimeout(timer);
    remaining -= Date.now() - startedAt;
  };
  if (action) {
    // The label sits in a span so the tag can shear while the caps stay upright.
    const button = h('button', 'gs-day-toast-action', { type: 'button' }, h('span', null, undefined, t(action.label)));
    button.addEventListener('click', () => { action.onClick(); dismiss(); });
    toast.append(button);
  }
  toast.addEventListener('pointerenter', pause);
  toast.addEventListener('pointerleave', () => { if (!closed && paused && !toast.matches(':focus-within')) run(); });
  toast.addEventListener('focusin', pause);
  toast.addEventListener('focusout', () => { if (!closed && paused && !toast.matches(':hover')) run(); });
  region.append(toast);
  while (region.children.length > MAX_TOASTS) region.firstElementChild.remove();
  if (typeof toast.animate === 'function') {
    toast.animate([{ opacity: 0, translate: '0 15px' }, { opacity: 1, translate: '0 0' }], { duration: 400, easing: 'cubic-bezier(.21,1.02,.73,1)' });
  }
  run();
  return { dismiss };
}
