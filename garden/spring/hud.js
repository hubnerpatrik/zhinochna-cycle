// garden/spring/hud.js — the heads-up bar of the one-canvas app.
// ─────────────────────────────────────────────
// A slim bar over the garden stage: Back, the identity plate with "you are here" crumbs and,
// top right, the language menu and Settings (Patrik, 2026-12-21). Also holds the skip link and
// the settings sheet (garden motion, "Classic view") that Settings opens.
// Port of the HUD in the prototype app-shell.tsx (routing / Toaster plumbing is not part of it).
//
// createHud(ctx, props) → { el, update({ scene, mapName, openMonth, openDay, ambientPaused }) }
// ctx = { nav, onClassic, onLanguage, onData } — Back dispatches window "garden:back"; the sheet's
// motion button calls ctx.nav.toggleAmbient(); onData opens "Import & export" (Patrik, 2026-12-22:
// a quiet share tag in the garden scene and a row in Settings).
// Since 2026-12-23 "Classic view" stays in every scene and a "What's new" tag opens the release
// notes (release-sheet.js); Settings links them and the changelog too (Patrik's release notes).

import { getLanguage, languages, t } from '../../i18n.js';
import { dayOfMonthLabel, monthLabel } from './dates.js';
import { attachUnderline } from './underline.js';
import { lookSwitchMarkup } from '../../ui/look-switch.js';
import { currentRelease } from '../../release-notes.js';
import { createReleaseSheet } from './release-sheet.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

// lucide icon bodies (24 × 24, stroke 2, round caps and joins)
const ICONS = {
  'arrow-left': [['path', { d: 'm12 19-7-7 7-7' }], ['path', { d: 'M19 12H5' }]],
  pause: [
    ['rect', { x: 14, y: 3, width: 5, height: 18, rx: 1 }],
    ['rect', { x: 5, y: 3, width: 5, height: 18, rx: 1 }],
  ],
  'chevron-down': [['path', { d: 'm6 9 6 6 6-6' }]],
  // lucide "share": the tray with an arrow out (Patrik's pick for import & export)
  share: [
    ['path', { d: 'M12 2v13' }], ['path', { d: 'm16 6-4-4-4 4' }],
    ['path', { d: 'M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8' }],
  ],
  settings: [
    ['path', { d: 'M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z' }],
    ['circle', { cx: 12, cy: 12, r: 3 }],
  ],
  // lucide "calendar": the classic view is the calendar grid
  calendar: [
    ['path', { d: 'M8 2v4' }], ['path', { d: 'M16 2v4' }],
    ['rect', { width: 18, height: 18, x: 3, y: 4, rx: 2 }], ['path', { d: 'M3 10h18' }],
  ],
  // lucide "log-out"
  // lucide "arrow-left-right": switch between the two looks
  'arrow-left-right': [['path', { d: 'M8 3 4 7l4 4' }], ['path', { d: 'M4 7h16' }], ['path', { d: 'm16 21 4-4-4-4' }], ['path', { d: 'M20 17H4' }]],
  'log-out': [['path', { d: 'm16 17 5-5-5-5' }], ['path', { d: 'M21 12H9' }], ['path', { d: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4' }]],
  // lucide "sparkles": what is new
  sparkle: [
    ['path', { d: 'M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z' }],
    ['path', { d: 'M20 3v4' }], ['path', { d: 'M22 5h-4' }],
  ],
  // lucide "scroll-text": the changelog
  scroll: [
    ['path', { d: 'M15 12h-5' }], ['path', { d: 'M15 8h-5' }], ['path', { d: 'M19 17V5a2 2 0 0 0-2-2H4' }],
    ['path', { d: 'M8 21h12a2 2 0 0 0 2-2v-1a1 1 0 0 0-1-1H11a1 1 0 0 0-1 1v1a2 2 0 1 1-4 0V5a2 2 0 1 0-4 0v2a1 1 0 0 0 1 1h3' }],
  ],
  play: [['path', { d: 'M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z' }]],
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

/**
 * Which optional tags the HUD shows in a scene. The way back to the classic look is in every scene
 * (Patrik: the switch everywhere); What's new sits on the title screen (the garden's Home) and,
 * while a release is unread, everywhere; import & export only in the garden scene.
 */
export function hudTagVisibility(scene, { releaseUnread = false } = {}) {
  return {
    classic: true,
    news: scene === 'title' || releaseUnread,
    data: scene === 'garden',
  };
}

// ── crumbs ──────────────────────────────────────────────────────────────────

/** The "you are here" trail; the open day follows its month, so it names only weekday and day. */
export function crumbItems({ scene, mapName, openMonth, openDay }) {
  const items = [t('Garden')];
  if ((scene === 'month' || scene === 'day' || scene === 'chart') && openMonth) {
    if (mapName) items.push(mapName);
    items.push(monthLabel(openMonth));
  }
  if (scene === 'day' && openDay) items.push(dayOfMonthLabel(openDay));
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

// ── language menu (top right) ───────────────────────────────────────────────

/** Labels people know from flags and country codes (Patrik); the locale codes stay as they are. */
const LANGUAGE_LABELS = { en: 'EN', uk: 'UA', cs: 'CZ', sk: 'SK' };
const languageLabel = code => LANGUAGE_LABELS[code] ?? code.toUpperCase();

function createLanguageMenu(ctx, header, group) {
  const { button, label } = hudButton(group);
  span('gs-hud-lang-current', languageLabel(getLanguage()), label);
  label.append(svg('chevron-down', 'gs-hud-icon gs-hud-icon--small'));
  button.setAttribute('aria-label', `${t('Language')}: ${languages[getLanguage()]}`);

  const popover = el('div', 'gs-hud-popover', header);
  popover.hidden = true;
  popover.id = 'gs-hud-language-menu';
  popover.setAttribute('role', 'dialog');
  popover.setAttribute('aria-label', t('Language'));
  // A short list on hairlines: the current language sits on the garden's teal swathe, the
  // pointer or keyboard cursor draws the ink hairline in (the drop-downs' choice list); the
  // garden redraws in the new language.
  const langs = el('div', 'gs-hud-langs', popover);
  Object.entries(languages).forEach(([code, name], index) => {
    const chip = el('button', 'g-focus gs-hud-lang', langs);
    chip.type = 'button';
    chip.lang = code;
    chip.setAttribute('aria-pressed', String(code === getLanguage()));
    chip.setAttribute('aria-label', name);
    span('gs-hud-lang-code', languageLabel(code), chip);
    span('gs-hud-lang-name', name, chip);
    attachUnderline(chip, { kind: 'option', color: 'var(--g-teal, #1e9fa4)', seed: index, className: 'gs-hud-lang-ul' }, { mode: 'choice' });
    chip.addEventListener('click', () => {
      hide(false);
      if (code !== getLanguage()) ctx.onLanguage?.(code);
    });
  });
  button.setAttribute('aria-haspopup', 'dialog');
  button.setAttribute('aria-expanded', 'false');
  button.setAttribute('aria-controls', popover.id);

  let open = false;
  let hideTimer = 0;

  function place() {
    const rect = button.getBoundingClientRect();
    const width = popover.offsetWidth || 320;
    popover.style.top = `${rect.bottom + 4}px`;
    // Keep an 8 px paper margin from the screen edges (it touched the left edge on phones).
    popover.style.left = `${Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8))}px`;
  }

  function show() {
    window.clearTimeout(hideTimer);
    open = true;
    popover.hidden = false;
    popover.dataset.state = 'open';
    button.setAttribute('aria-expanded', 'true');
    place();
    langs.querySelector('[aria-pressed="true"]')?.focus();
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
    hideTimer = window.setTimeout(() => { if (!open) popover.hidden = true; }, 160);
    if (returnFocus) button.focus();
  }

  function onOutside(event) {
    if (popover.contains(event.target) || button.contains(event.target)) return;
    hide(false);
  }

  function onKey(event) {
    const chips = [...langs.querySelectorAll('.gs-hud-lang')];
    const at = chips.indexOf(document.activeElement);
    if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && at >= 0) {
      // Up and down walk the list (the stage would take them for the garden).
      event.stopPropagation();
      event.preventDefault();
      chips[(at + (event.key === 'ArrowDown' ? 1 : chips.length - 1)) % chips.length].focus();
      return;
    }
    if (event.key !== 'Escape') return;
    // The stage would take Esc as "back"; here it only closes the menu.
    event.stopPropagation();
    event.preventDefault();
    hide(true);
  }

  button.addEventListener('click', () => (open ? hide(false) : show()));
}

// ── settings sheet (the Settings button; replaces the Account popover) ──

function createSettingsSheet(ctx, parent, getPaused, onNews) {
  const dialog = el('dialog', 'gs-sheet gs-settings', parent);
  dialog.setAttribute('aria-labelledby', 'gs-settings-title');
  const heading = el('h2', 'gs-sheet-title', dialog);
  heading.id = 'gs-settings-title';
  heading.textContent = t('Settings');

  // The settings are a menu (Metaphor's System list): words on hairlines, the one under the
  // pointer or the keyboard focus on the crimson swathe. Close stays the sheet's ink button.
  const menu = el('div', 'gs-settings-menu', dialog);
  let seed = 0;
  const menuItem = () => {
    const button = el('button', 'g-focus gs-settings-item', menu);
    button.type = 'button';
    const label = span('gs-settings-btn-label', undefined, button);
    attachUnderline(button, { kind: 'option', color: 'var(--gs-sheet-accent, #da2149)', seed: seed++, className: 'gs-settings-ul' }, { mode: 'cursor' });
    return { button, label };
  };
  const motion = menuItem();
  motion.button.addEventListener('click', () => { ctx.nav.toggleAmbient(); syncMotion(); });
  if (ctx.onData) {
    const data = menuItem();
    data.label.replaceChildren(svg('share', 'gs-hud-icon'), t('Import & export'));
    data.button.addEventListener('click', () => { close(); ctx.onData(); });
  }
  const classic = menuItem();
  classic.label.replaceChildren(svg('calendar', 'gs-hud-icon'), t('Classic view'));
  classic.button.addEventListener('click', () => { close(); ctx.onClassic(); });
  const news = menuItem();
  news.label.replaceChildren(svg('sparkle', 'gs-hud-icon'), t("What's new"));
  news.button.addEventListener('click', () => { close(); onNews(); });
  // The changelog is a page on GitHub: a link that looks like the other rows.
  const changelog = el('a', 'g-focus gs-settings-item', menu);
  changelog.href = currentRelease.changelogUrl;
  changelog.target = '_blank';
  changelog.rel = 'noopener noreferrer';
  const changelogLabel = span('gs-settings-btn-label', undefined, changelog);
  changelogLabel.replaceChildren(svg('scroll', 'gs-hud-icon'), t('Changelog'));
  attachUnderline(changelog, { kind: 'option', color: 'var(--gs-sheet-accent, #da2149)', seed: seed++, className: 'gs-settings-ul' }, { mode: 'cursor' });
  // The signed-in email (the classic header with it sits under the stage); Sign out is its own HUD tag.
  const accountLine = el('p', 'gs-sheet-text gs-settings-account', dialog);
  const actions = el('div', 'gs-sheet-actions gs-settings-actions', dialog);
  const done = el('button', 'g-focus gs-sheet-btn gs-sheet-btn--primary', actions);
  done.type = 'button';
  span('gs-settings-btn-label', t('Close'), done);
  done.addEventListener('click', () => close());

  function syncAccount() {
    const account = ctx.account?.();
    accountLine.hidden = !account?.email;
    accountLine.textContent = account?.email ? `${t('Signed in as')} ${account.email}` : '';
  }

  function syncMotion() {
    const paused = Boolean(getPaused());
    motion.button.setAttribute('aria-pressed', String(paused));
    motion.label.replaceChildren(svg(paused ? 'play' : 'pause', 'gs-hud-icon'), t(paused ? 'Resume garden motion' : 'Pause garden motion'));
  }

  function close() {
    if (!dialog.open || dialog.dataset.state === 'closed') return;
    dialog.dataset.state = 'closed';
    // The pop-out runs 150 ms; then the dialog leaves the top layer and focus returns.
    window.setTimeout(() => { if (dialog.dataset.state === 'closed') dialog.close(); }, 150);
  }

  // Up and down walk the menu, as on the title screen.
  menu.addEventListener('keydown', event => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const items = [...menu.querySelectorAll('.gs-settings-item')];
    const at = items.indexOf(document.activeElement);
    if (at < 0) return;
    event.preventDefault();
    event.stopPropagation();
    items[(at + (event.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus();
  });

  // Esc and a click on the backdrop close it with the same pop-out.
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  dialog.addEventListener('click', event => { if (event.target === dialog) close(); });

  return {
    open() {
      if (dialog.open && dialog.dataset.state === 'open') return;
      syncMotion();
      syncAccount();
      dialog.dataset.state = 'open';
      if (!dialog.open) dialog.showModal();
      motion.button.focus();
    },
    syncMotion() { if (dialog.open) syncMotion(); },
    isOpen: () => dialog.open,
  };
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
  // Classic view: on the title screen (the garden's Home) the look is switched right there (Patrik).
  // The button wears the classic look it leads to, and the classic app opens in a circle from it.
  let classicButton = null;
  if (ctx.onClassic) {
    const holder = document.createElement('span');
    holder.innerHTML = lookSwitchMarkup('classic', { label: t('Classic view') });
    classicButton = holder.firstElementChild;
    classicButton.classList.add('gs-hud-classic');
    group.append(classicButton);
    classicButton.addEventListener('click', () => ctx.onClassic(classicButton));
  }
  // Import & export: an icon-only tag, only in the garden scene, so it never competes with a day.
  let dataButton = null;
  if (ctx.onData) {
    const data = hudButton(group);
    data.label.append(svg('share', 'gs-hud-icon gs-hud-icon--small'));
    data.button.classList.add('gs-hud-data');
    data.button.title = t('Import & export');
    data.button.setAttribute('aria-label', t('Import & export'));
    data.button.setAttribute('aria-haspopup', 'dialog');
    data.button.addEventListener('click', () => ctx.onData());
    dataButton = data.button;
  }
  // What's new: a tag with the garden's crimson mark while the release is unread.
  const releaseSheet = createReleaseSheet(root, { onChange: () => update({}) });
  const openNews = () => releaseSheet.open();
  const news = hudButton(group);
  news.label.append(svg('sparkle', 'gs-hud-icon gs-hud-icon--small'));
  span('gs-hud-wide-only', t("What's new"), news.label);
  span('gs-sr-only gs-hud-sr-narrow', t("What's new"), news.label);
  span('gs-hud-news-mark', undefined, news.button).setAttribute('aria-hidden', 'true');
  news.button.classList.add('gs-hud-news');
  news.button.setAttribute('aria-haspopup', 'dialog');
  news.button.addEventListener('click', openNews);
  const newsButton = news.button;
  createLanguageMenu(ctx, header, group);
  const settings = hudButton(group);
  settings.label.append(svg('settings', 'gs-hud-icon gs-hud-icon--small'));
  // The word stays visible (Patrik); only the narrowest phones fall back to the gear alone.
  span('gs-hud-wide-only', t('Settings'), settings.label);
  span('gs-sr-only gs-hud-sr-narrow', t('Settings'), settings.label);
  settings.button.setAttribute('aria-haspopup', 'dialog');

  // Sign out: its own tag right of Settings (Patrik), shown once an account is signed in.
  const signOut = hudButton(group);
  signOut.label.append(svg('log-out', 'gs-hud-icon gs-hud-icon--small'));
  span('gs-hud-wide-only', t('Sign out'), signOut.label);
  span('gs-sr-only gs-hud-sr-narrow', t('Sign out'), signOut.label);
  signOut.button.classList.add('gs-hud-signout');
  signOut.button.addEventListener('click', () => ctx.account?.()?.signOut());
  const syncSignOut = () => { signOut.button.hidden = !ctx.account?.()?.signOut; };
  syncSignOut();

  let backButton = null;
  let last = {};
  const settingsSheet = createSettingsSheet(ctx, root, () => last.ambientPaused, openNews);
  settings.button.addEventListener('click', () => settingsSheet.open());

  function update(next) {
    const state = { ...last, ...next };
    syncSignOut();
    const { scene } = state;

    if (scene !== 'title' && !backButton) {
      const back = hudButton(backSlot);
      back.button.title = t('Back (Esc)');
      back.label.append(svg('arrow-left', 'gs-hud-icon'));
      span('gs-hud-wide-only', t('Back'), back.label);
      span('gs-sr-only gs-hud-sr-narrow', t('Back'), back.label);
      back.button.addEventListener('click', () => window.dispatchEvent(new Event('garden:back')));
      backButton = back.button;
    } else if (scene === 'title' && backButton) {
      backButton.remove();
      backButton = null;
    }

    const releaseUnread = releaseSheet.isUnread();
    const shown = hudTagVisibility(scene, { releaseUnread });
    if (dataButton) dataButton.hidden = !shown.data;
    if (classicButton) classicButton.hidden = !shown.classic;
    newsButton.hidden = !shown.news;
    newsButton.classList.toggle('is-unread', releaseUnread);
    newsButton.title = releaseUnread ? `${t("What's new")} · ${t('New version')}` : t("What's new");
    renderCrumbs(crumbHost, state);
    last = state;
    settingsSheet.syncMotion();
  }

  update(props);
  return { el: root, update };
}
