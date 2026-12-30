// garden/spring/hud.js — the heads-up bar of the one-canvas app.
// ─────────────────────────────────────────────
// A slim bar over the garden stage: Back, the identity plate with "you are here" crumbs and,
// top right, the language menu and Settings (Patrik, 2026-12-21). Also holds the skip link and
// the settings sheet (garden motion, import and export) that Settings opens. The look is switched
// by the Classic view button in the HUD, not from Settings (Patrik, 2026-12-23).
// Port of the HUD in the prototype app-shell.tsx (routing / Toaster plumbing is not part of it).
//
// createHud(ctx, props) → { el, update({ scene, mapName, openMonth, openDay, ambientPaused }) }
// ctx = { nav, onClassic, onLanguage, onImport } — Back dispatches window "garden:back"; the sheet's
// motion button calls ctx.nav.toggleAmbient(); onImport opens "Import a map" (a quiet tag in the
// garden scene and a row in Settings; downloads stay on each map, Patrik 2026-12-30).
// Since 2026-12-23 "Classic view" stays in every scene and a "What's new" tag opens the release
// notes (release-sheet.js); Settings links them and the changelog too (Patrik's release notes).

import { getLanguage, languages, t } from '../../i18n.js';
import { dayOfMonthLabel, monthLabel } from './dates.js';
import { attachUnderline } from './underline.js';
import { lookSwitchMarkup } from '../../ui/look-switch.js';
import { currentRelease } from '../../release-notes.js';
import { createReleaseSheet } from './release-sheet.js';
import { gardenIcon } from './icons.js';
import { haptic, haptics } from './haptics.js';
import { SHEET_BACK } from './sheet-back.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** A HUD glyph from the garden's own Metaphor-style set (icons.js). */
const svg = (name, className) => gardenIcon(name, className);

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
  // The code on screen comes first, so voice control ("click EN") finds the button.
  button.setAttribute('aria-label', `${languageLabel(getLanguage())}, ${t('Language')}: ${languages[getLanguage()]}`);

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
  // Tab out of the list closes it, as a click outside does (it stayed open over the next scene).
  popover.addEventListener('focusout', event => {
    const next = event.relatedTarget;
    if (open && next && !popover.contains(next) && !button.contains(next)) hide(false);
  });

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
  const dialog = el('dialog', 'gs-sheet gs-sheet--staged gs-settings', parent);
  dialog.setAttribute('aria-labelledby', 'gs-settings-title');
  const heading = el('h2', 'gs-sheet-title', dialog);
  heading.id = 'gs-settings-title';
  heading.textContent = t('Settings');

  // The settings are a menu (Metaphor's System list): words on hairlines, the one under the
  // pointer or the keyboard focus on the crimson swathe. Close stays the sheet's ink button.
  const menu = el('div', 'gs-settings-menu', dialog);
  // Rows come in three groups, each opened by a small gap: your data, how the garden looks and
  // feels, then help and the app itself. A group's first row carries the gap even when an
  // earlier row of it is hidden (vibration and install exist only on some devices).
  let seed = 0;
  let groupStart = false;
  const startGroup = () => { groupStart = true; };
  const rowClass = () => {
    const className = groupStart ? 'g-focus gs-settings-item gs-settings-item--group' : 'g-focus gs-settings-item';
    groupStart = false;
    return className;
  };
  const underline = button => attachUnderline(button, { kind: 'option', color: 'var(--gs-sheet-accent, #da2149)', seed: seed++, className: 'gs-settings-ul' }, { mode: 'cursor' });
  const menuItem = () => {
    const button = el('button', rowClass(), menu);
    button.type = 'button';
    const label = span('gs-settings-btn-label', undefined, button);
    underline(button);
    return { button, label };
  };

  // Your data.
  if (ctx.onImport) {
    const data = menuItem();
    data.label.replaceChildren(svg('import', 'gs-hud-icon'), t('Import a map'));
    data.button.addEventListener('click', () => { close(); backHere(ctx.onImport({ back: true }), data.button); });
    startGroup();
  }

  // Look and feel. Dark or light look (theme.js): the row names the look it leads to, like the HUD's tag.
  const lookItem = ctx.theme ? menuItem() : null;
  const syncLook = () => {
    if (!lookItem) return;
    const next = ctx.theme.get() === 'dark' ? 'light' : 'dark';
    lookItem.label.replaceChildren(svg(next === 'dark' ? 'moon' : 'sun', 'gs-hud-icon'), t(next === 'dark' ? 'Dark mode' : 'Light mode'));
  };
  lookItem?.button.addEventListener('click', () => { ctx.theme.toggle(); syncLook(); });
  const motion = menuItem();
  motion.button.addEventListener('click', () => { ctx.nav.toggleAmbient(); syncMotion(); });
  // Vibration (haptics.js): only where the phone can vibrate; turning it on answers with a buzz.
  const buzzItem = haptics.supported ? menuItem() : null;
  const syncBuzz = () => {
    if (!buzzItem) return;
    const on = haptics.enabled();
    buzzItem.button.setAttribute('aria-pressed', String(on));
    buzzItem.label.replaceChildren(svg('vibrate', 'gs-hud-icon'), t(on ? 'Turn vibration off' : 'Turn vibration on'));
  };
  buzzItem?.button.addEventListener('click', () => {
    if (haptics.toggle()) haptic('toggle');
    syncBuzz();
  });

  // Help and the app. First-run tips (tips.js): hide them, or show them again from the start.
  startGroup();
  const tipsItem = ctx.tips ? menuItem() : null;
  const syncTips = () => {
    if (!tipsItem) return;
    const tipsOn = ctx.tips.enabled();
    tipsItem.button.setAttribute('aria-pressed', String(tipsOn));
    tipsItem.label.replaceChildren(svg('bubble', 'gs-hud-icon'), t(tipsOn ? 'Hide tips' : 'Show tips'));
  };
  tipsItem?.button.addEventListener('click', () => { ctx.tips.toggle(); syncTips(); });
  const news = menuItem();
  news.label.replaceChildren(svg('sparkle', 'gs-hud-icon'), t("What's new"));
  news.button.addEventListener('click', () => { close(); backHere(onNews({ back: true }), news.button); });
  // The changelog is a page on GitHub: a link that looks like the other rows.
  const changelog = el('a', rowClass(), menu);
  changelog.href = currentRelease.changelogUrl;
  changelog.target = '_blank';
  changelog.rel = 'noopener noreferrer';
  const changelogLabel = span('gs-settings-btn-label', undefined, changelog);
  changelogLabel.replaceChildren(svg('scroll', 'gs-hud-icon'), t('Changelog'));
  underline(changelog);
  // Home-screen install (phone.js): Android's own prompt, or Safari's steps on an iPhone.
  const installItem = ctx.install ? menuItem() : null;
  installItem?.label.replaceChildren(svg('download', 'gs-hud-icon'), t('Install app'));
  const syncInstall = () => {
    if (installItem) installItem.button.hidden = !(ctx.install.available() || ctx.install.needsSafariSteps());
  };
  installItem?.button.addEventListener('click', async () => {
    haptic('tap');
    if (ctx.install.available()) {
      await ctx.install.prompt();
      syncInstall();
      return;
    }
    installHint.hidden = false;
  });
  const installHint = el('p', 'gs-sheet-text gs-settings-hint', dialog);
  installHint.textContent = t('To add the app to your home screen, tap Share in Safari, then Add to Home Screen.');
  installHint.hidden = true;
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

  // A sheet opened from a row returns here with its Back, the focus on that row (sheet-back.js).
  async function backHere(closed, row) {
    if (await closed !== SHEET_BACK) return;
    open();
    row.focus();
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
    const items = [...menu.querySelectorAll('.gs-settings-item')].filter(item => !item.hidden);
    const at = items.indexOf(document.activeElement);
    if (at < 0) return;
    event.preventDefault();
    event.stopPropagation();
    items[(at + (event.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus();
  });

  // Esc and a click on the backdrop close it with the same pop-out.
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  dialog.addEventListener('click', event => { if (event.target === dialog) close(); });

  function open() {
    if (dialog.open && dialog.dataset.state === 'open') return;
    syncMotion();
    syncAccount();
    syncTips();
    syncBuzz();
    syncInstall();
    installHint.hidden = true;
    syncLook();
    dialog.dataset.state = 'open';
    if (!dialog.open) dialog.showModal();
    motion.button.focus();
  }

  return {
    open,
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
  // Import a map: an icon-only tag, only in the garden scene, so it never competes with a day.
  // Downloading lives on each map (its flower's Download tag and Edit menu), never here.
  let dataButton = null;
  if (ctx.onImport) {
    const data = hudButton(group);
    data.label.append(svg('import', 'gs-hud-icon gs-hud-icon--small'));
    data.button.classList.add('gs-hud-data');
    data.button.title = t('Import a map');
    data.button.setAttribute('aria-label', t('Import a map'));
    data.button.setAttribute('aria-haspopup', 'dialog');
    data.button.addEventListener('click', () => ctx.onImport());
    dataButton = data.button;
  }
  // What's new: a tag with the garden's crimson mark while the release is unread.
  const releaseSheet = createReleaseSheet(root, { onChange: () => update({}) });
  const openNews = options => releaseSheet.open(options);
  const news = hudButton(group);
  news.label.append(svg('sparkle', 'gs-hud-icon gs-hud-icon--small'));
  span('gs-hud-wide-only', t("What's new"), news.label);
  span('gs-sr-only gs-hud-sr-narrow', t("What's new"), news.label);
  span('gs-hud-news-mark', undefined, news.button).setAttribute('aria-hidden', 'true');
  news.button.classList.add('gs-hud-news');
  news.button.setAttribute('aria-haspopup', 'dialog');
  news.button.addEventListener('click', () => openNews());
  const newsButton = news.button;
  // Dark and light look (theme.js): an icon tag wearing the look it leads to.
  let themeButton = null;
  const syncTheme = () => {
    if (!themeButton) return;
    const next = ctx.theme.get() === 'dark' ? 'light' : 'dark';
    const label = t(next === 'dark' ? 'Dark mode' : 'Light mode');
    themeButton.button.title = label;
    themeButton.button.setAttribute('aria-label', label);
    themeButton.label.replaceChildren(svg(next === 'dark' ? 'moon' : 'sun', 'gs-hud-icon gs-hud-icon--small'));
  };
  if (ctx.theme) {
    themeButton = hudButton(group);
    themeButton.button.classList.add('gs-hud-theme');
    themeButton.button.addEventListener('click', () => ctx.theme.toggle());
    ctx.theme.subscribe?.(syncTheme);
    syncTheme();
  }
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
  signOut.button.addEventListener('click', async () => {
    // An unsaved day page asks first (the stage's guard).
    if (await ctx.mayLeave?.() ?? true) ctx.account?.()?.signOut();
  });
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
      back.button.title = t('Back');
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
