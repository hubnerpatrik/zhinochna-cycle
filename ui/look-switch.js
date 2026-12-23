// ui/look-switch.js — the button that switches between the classic look and the new look, and the
// animation of the switch.
// ─────────────────────────────────────────────
// Each button wears the look it leads to, so it previews what is behind it (Patrik): the classic
// screens show "New look" drawn in the new look's style, the new look shows "Classic view" in the
// classic style. Its CSS is in styles/look-switch.css (loaded by both looks).
//
// The switch is one idea: the other look opens in a circle from the button that was pressed, as the
// garden opens from the flower after signing in. The circle is the View Transition of the root,
// so the old look stays still underneath and nothing jumps at the start.

export const LOOK_SWITCH_MS = 1100;
const LOOK_SWITCH_EASING = 'cubic-bezier(0.65, 0, 0.35, 1)';
const SWITCHING_CLASS = 'look-switching';

const LABELS = { d: 'New look', classic: 'Classic view' };

// The new look's gerbera as a plain ink ring of petals; the classic look's five-petal brand flower.
const NEW_LOOK_MARK = `<svg class="look-switch-mark" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><circle cx="16" cy="16" r="13.5" class="look-switch-ring"/>${
  Array.from({ length: 12 }, (_, i) => `<path d="M16 11.2C14.6 8.6 15 5.6 16 4.2C17 5.6 17.4 8.6 16 11.2Z" transform="rotate(${i * 30} 16 16)"/>`).join('')
}<circle cx="16" cy="16" r="3.2" class="look-switch-heart"/></svg>`;
const CLASSIC_MARK = `<svg class="look-switch-mark" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><g class="look-switch-petals">${
  [0, 72, 144, 216, 288].map(angle => `<ellipse cx="16" cy="9.2" rx="4.4" ry="6" transform="rotate(${angle} 16 16)"/>`).join('')
}</g><circle class="look-switch-heart" cx="16" cy="16" r="3.4"/></svg>`;

/**
 * The button that leads to `target` ('d' = the new look, 'classic'). Classic screens translate it through
 * data-i18n; the garden builds its words itself and passes `label` already translated.
 */
export function lookSwitchMarkup(target, { label = null } = {}) {
  const toNew = target === 'd';
  const text = label ?? LABELS[toNew ? 'd' : 'classic'];
  return `<button type="button" class="look-switch look-switch--${toNew ? 'new' : 'classic'}" data-look-switch="${toNew ? 'd' : 'classic'}">${
    toNew ? NEW_LOOK_MARK : CLASSIC_MARK}<span class="look-switch-label"${label === null ? ' data-i18n' : ''}>${escapeText(text)}</span></button>`;
}

/**
 * The classic header's "New look" button, so every classic screen has the way to the new look
 * (Patrik: the switch everywhere). Home hides it while its own hero button is on screen
 * (styles/look-switch.css). onSwitch(button) changes the look; onPreload() warms the garden's code.
 */
export function setupHeaderLookSwitch(app, { onSwitch, onPreload = () => {} } = {}) {
  const bar = app?.querySelector('.account-bar');
  if (!bar || bar.querySelector('.header-look-switch')) return null;
  const holder = app.ownerDocument.createElement('span');
  holder.className = 'header-look-switch';
  holder.innerHTML = lookSwitchMarkup('d');
  bar.prepend(holder);
  const button = holder.firstElementChild;
  button.addEventListener('pointerenter', onPreload, { once: true });
  button.addEventListener('focus', onPreload, { once: true });
  button.addEventListener('click', () => onSwitch?.(button));
  return button;
}

const escapeText = text => String(text).replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`);

/** The circle's centre (the pressed button) and the radius that reaches the farthest corner. */
export function revealCircle(rect, width, height) {
  const x = rect ? rect.left + rect.width / 2 : width / 2;
  const y = rect ? rect.top + rect.height / 2 : height / 2;
  const radius = Math.ceil(Math.hypot(Math.max(x, width - x), Math.max(y, height - y)));
  return { x: Math.round(x), y: Math.round(y), radius };
}

let running = null;

/**
 * Runs `update` (which changes the look; it may return a promise that settles once the new look is
 * drawn) inside the circle reveal. Without View Transitions, or when less motion is asked for, the
 * look simply changes. A second press while a switch runs is ignored.
 */
export function switchLook(update, {
  from = null,
  doc = globalThis.document,
  view = globalThis,
  reducedMotion = () => Boolean(view.matchMedia?.('(prefers-reduced-motion: reduce)').matches),
} = {}) {
  if (running) return running;
  if (typeof doc?.startViewTransition !== 'function' || reducedMotion()) {
    return Promise.resolve().then(update);
  }
  const root = doc.documentElement;
  const { x, y, radius } = revealCircle(from?.getBoundingClientRect?.(), view.innerWidth, view.innerHeight);
  // The class keeps the screen-change slide off and the tab bar inside the picture (styles/look-switch.css).
  root.classList.add(SWITCHING_CLASS);
  const transition = doc.startViewTransition(() => update());
  transition.ready.then(() => {
    root.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
      { duration: LOOK_SWITCH_MS, easing: LOOK_SWITCH_EASING, fill: 'both', pseudoElement: '::view-transition-new(root)' },
    );
  }).catch(() => { /* Skipped: the look has changed without the picture. */ });
  const done = () => { root.classList.remove(SWITCHING_CLASS); running = null; };
  running = Promise.resolve(transition.updateCallbackDone)
    .finally(() => Promise.resolve(transition.finished).catch(() => {}).then(done));
  running.catch(() => {});
  return running;
}
