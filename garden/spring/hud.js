// garden/spring/hud.js — the heads-up bar of the one-canvas app.
// ─────────────────────────────────────────────
// A slim bar over the garden stage: Back, the identity plate with "you are here" crumbs,
// Today, the motion pause, and the account menu (in the repo it replaces the prototype's
// storage note: one popover with the "Classic view" action). Also holds the skip link.
// Port of the HUD in the prototype app-shell.tsx (routing / Toaster plumbing is not part of it).
//
// createHud(ctx, props) → { el, update({ scene, focusMonth, openMonth, openDay, ambientPaused }) }
// ctx = { nav, onClassic } — Back dispatches window "garden:back", Today calls
// ctx.nav.goToToday(), Pause calls ctx.nav.toggleAmbient().

import { getLanguage, languages, t } from '../../i18n.js';
import { longDateLabel, monthLabel } from './dates.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

// lucide icon bodies (24 × 24, stroke 2, round caps and joins)
const ICONS = {
  'arrow-left': [['path', { d: 'm12 19-7-7 7-7' }], ['path', { d: 'M19 12H5' }]],
  sun: [
    ['circle', { cx: 12, cy: 12, r: 4 }],
    ['path', { d: 'M12 2v2' }], ['path', { d: 'M12 20v2' }],
    ['path', { d: 'm4.93 4.93 1.41 1.41' }], ['path', { d: 'm17.66 17.66 1.41 1.41' }],
    ['path', { d: 'M2 12h2' }], ['path', { d: 'M20 12h2' }],
    ['path', { d: 'm6.34 17.66-1.41 1.41' }], ['path', { d: 'm19.07 4.93-1.41 1.41' }],
  ],
  pause: [
    ['rect', { x: 14, y: 3, width: 5, height: 18, rx: 1 }],
    ['rect', { x: 5, y: 3, width: 5, height: 18, rx: 1 }],
  ],
  play: [['path', { d: 'M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z' }]],
  user: [['path', { d: 'M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2' }], ['circle', { cx: 12, cy: 7, r: 4 }]],
};

function svg(name, className) {
  const node = document.createElementNS(SVG_NS, 'svg');
  node.setAttribute('viewBox', '0 0 24 24');
  node.setAttribute('fill', 'none');
  node.setAttribute('stroke', 'currentColor');
  node.setAttribute('stroke-width', '2');
  node.setAttribute('stroke-linecap', 'round');
  node.setAttribute('stroke-linejoin', 'round');
  node.setAttribute('aria-hidden', 'true');
  node.setAttribute('class', className);
  for (const [tag, attrs] of ICONS[name]) {
    const child = document.createElementNS(SVG_NS, tag);
    for (const [key, value] of Object.entries(attrs)) child.setAttribute(key, String(value));
    node.append(child);
  }
  return node;
}

function el(tag, className, parent) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (parent) parent.append(node);
  return node;
}

function span(className, text, parent) {
  const node = el('span', className, parent);
  if (text !== undefined) node.textContent = text;
  return node;
}

/** A HUD button: the skewed paper tag whose label is un-skewed again. Returns { button, label }. */
function hudButton(parent) {
  const button = el('button', 'g-focus gs-hud-button', parent);
  button.type = 'button';
  const label = span('gs-hud-button-label', undefined, button);
  return { button, label };
}

// ── crumbs ──────────────────────────────────────────────────────────────────

function crumbItems({ scene, focusMonth, openMonth, openDay }) {
  const items = [t('Garden')];
  if (scene === 'month' || scene === 'day' || scene === 'chart') items.push(monthLabel(openMonth ?? focusMonth));
  if (scene === 'day' && openDay) items.push(longDateLabel(openDay));
  if (scene === 'chart') items.push(t('Graph'));
  return items;
}

function renderCrumbs(host, state) {
  host.replaceChildren();
  if (state.scene === 'title') return;
  const nav = el('nav', 'gs-hud-crumbs', host);
  nav.setAttribute('aria-label', t('You are here'));
  const list = el('ol', 'gs-hud-crumb-list', nav);
  const items = crumbItems(state);
  items.forEach((item, i) => {
    const li = el('li', 'gs-hud-crumb', list);
    const last = i === items.length - 1;
    if (last) li.setAttribute('aria-current', 'location');
    if (i > 0) span('gs-hud-crumb-diamond', undefined, li).setAttribute('aria-hidden', 'true');
    span(last ? 'gs-hud-crumb-current' : '', item, li);
  });
}

// ── identity plate ──────────────────────────────────────────────────────────

function buildLogo(parent) {
  const logo = document.createElementNS(SVG_NS, 'svg');
  logo.setAttribute('viewBox', '-12 -12 24 24');
  logo.setAttribute('aria-hidden', 'true');
  logo.setAttribute('class', 'gs-hud-logo');
  for (let i = 0; i < 10; i += 1) {
    const petal = document.createElementNS(SVG_NS, 'ellipse');
    const attrs = { cx: 0, cy: -6.5, rx: 2, ry: 5, fill: '#fffdf8', stroke: '#17131c', 'stroke-width': 0.8, transform: `rotate(${i * 36})` };
    for (const [key, value] of Object.entries(attrs)) petal.setAttribute(key, String(value));
    logo.append(petal);
  }
  const disc = document.createElementNS(SVG_NS, 'circle');
  const discAttrs = { r: 3.4, fill: '#da2149', stroke: '#17131c', 'stroke-width': 0.8 };
  for (const [key, value] of Object.entries(discAttrs)) disc.setAttribute(key, String(value));
  logo.append(disc);
  parent.append(logo);
}

// ── account menu (replaces the prototype's storage note) ────────────────────

function createAccountMenu(ctx, header, group) {
  const { button, label } = hudButton(group);
  label.append(svg('user', 'gs-hud-icon gs-hud-icon--small'));
  const text = t('Account');
  span('gs-hud-lg-only', text, label);
  span('gs-sr-only gs-hud-sr-below-lg', text, label);

  const popover = el('div', 'gs-hud-popover', header);
  popover.hidden = true;
  popover.id = 'gs-hud-account-menu';
  popover.setAttribute('role', 'dialog');
  popover.setAttribute('aria-label', text);
  // Language: four paper chips, the current one inked; the garden redraws in the new language.
  const langId = 'gs-hud-language-label';
  const langLabel = el('p', 'gs-hud-popover-label', popover);
  langLabel.id = langId;
  langLabel.textContent = t('Language');
  const langs = el('div', 'gs-hud-langs', popover);
  langs.setAttribute('role', 'group');
  langs.setAttribute('aria-labelledby', langId);
  for (const [code, name] of Object.entries(languages)) {
    const chip = el('button', 'g-focus gs-hud-lang', langs);
    chip.type = 'button';
    chip.lang = code;
    chip.setAttribute('aria-pressed', String(code === getLanguage()));
    chip.setAttribute('aria-label', name);
    span('gs-hud-lang-code', code.toUpperCase(), chip);
    span('gs-hud-lang-name', name, chip);
    chip.addEventListener('click', () => {
      if (code === getLanguage()) return;
      hide(false);
      ctx.onLanguage?.(code);
    });
  }
  const action = hudButton(popover);
  action.button.classList.add('gs-hud-popover-action');
  action.label.textContent = t('Classic view');
  button.setAttribute('aria-haspopup', 'dialog');
  button.setAttribute('aria-expanded', 'false');
  button.setAttribute('aria-controls', popover.id);

  let open = false;
  let hideTimer = 0;

  function place() {
    const rect = button.getBoundingClientRect();
    const width = popover.offsetWidth || 320;
    popover.style.top = `${rect.bottom + 4}px`;
    popover.style.left = `${Math.max(0, Math.min(rect.right - width, window.innerWidth - width))}px`;
  }

  function finishHide() {
    window.clearTimeout(hideTimer);
    if (!open) popover.hidden = true;
  }

  function show() {
    window.clearTimeout(hideTimer);
    open = true;
    popover.hidden = false;
    popover.dataset.state = 'open';
    button.setAttribute('aria-expanded', 'true');
    place();
    (langs.querySelector('[aria-pressed="true"]') ?? action.button).focus();
    document.addEventListener('pointerdown', onOutside, true);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', place);
  }

  function hide(returnFocus) {
    if (!open) return;
    open = false;
    popover.dataset.state = 'closed';
    button.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', onOutside, true);
    document.removeEventListener('keydown', onKey, true);
    window.removeEventListener('resize', place);
    hideTimer = window.setTimeout(finishHide, 160);
    if (returnFocus) button.focus();
  }

  function onOutside(event) {
    if (popover.contains(event.target) || button.contains(event.target)) return;
    hide(false);
  }

  function onKey(event) {
    if (event.key === 'Escape') hide(true);
  }

  button.addEventListener('click', () => (open ? hide(false) : show()));
  action.button.addEventListener('click', () => {
    hide(true);
    ctx.onClassic();
  });
}

// ── HUD ─────────────────────────────────────────────────────────────────────

export function createHud(ctx, props) {
  const root = el('div', 'gs-hud-root');

  const skip = el('a', 'g-focus gs-hud-skip', root);
  skip.href = '#garden-stage';
  skip.textContent = t('Skip to the garden');

  const header = el('header', 'gs-hud', root);

  const backSlot = el('span', 'gs-hud-contents', header);

  // identity plate: a paper tag so it stays readable over the giant cropped scene titles
  const plate = el('div', 'gs-hud-plate', header);
  const brand = span('gs-hud-brand', undefined, plate);
  buildLogo(brand);
  span('gs-hud-brand-name', t('Cycle Garden'), brand);
  const crumbHost = span('gs-hud-crumbs-wrap', undefined, plate);

  const group = el('div', 'gs-hud-group', header);

  const today = hudButton(group);
  today.button.title = t('Today (T)');
  today.label.append(svg('sun', 'gs-hud-icon'));
  span('gs-hud-sm-only', t('Today'), today.label);
  span('gs-sr-only gs-hud-sr-below-sm', t('Today'), today.label);
  today.button.addEventListener('click', () => ctx.nav.goToToday());

  const pause = hudButton(group);
  pause.button.addEventListener('click', () => ctx.nav.toggleAmbient());
  const pauseIcon = span('gs-hud-contents', undefined, pause.label);
  span('gs-sr-only', t('Pause garden motion'), pause.label);

  createAccountMenu(ctx, header, group);

  let backButton = null;
  let last = {};

  function update(next) {
    const state = { ...last, ...next };
    const { scene, ambientPaused } = state;

    if (scene !== 'title' && !backButton) {
      const back = hudButton(backSlot);
      back.button.title = t('Back (Esc)');
      back.label.append(svg('arrow-left', 'gs-hud-icon'), t('Back'));
      back.button.addEventListener('click', () => window.dispatchEvent(new Event('garden:back')));
      backButton = back.button;
    } else if (scene === 'title' && backButton) {
      backButton.remove();
      backButton = null;
    }

    today.button.disabled = scene === 'day';

    pause.button.setAttribute('aria-pressed', String(Boolean(ambientPaused)));
    pause.button.title = ambientPaused ? t('Resume garden motion') : t('Pause garden motion');
    pauseIcon.replaceChildren(svg(ambientPaused ? 'play' : 'pause', 'gs-hud-icon'));

    renderCrumbs(crumbHost, state);
    last = state;
  }

  update(props);
  return { el: root, update };
}
