// garden/spring/day-parchment.js — the day page.
// ─────────────────────────────────────────────
// A snow-white painted sheet that sweeps in from the right over the dimmed garden and holds
// one day's observations as a list of settings rows. The flown-in petal lands big on a
// pressed-specimen card left of the sheet ([data-petal-target]; the header emblem on phones).
// On a wide desktop the open month's flower fills the empty left side; a petal there opens its day.
// Nothing here predicts, scores or advises; the fertile day and peak are only what the user
// marks by hand. Persistence goes only through records.js (saveEntry / clearEntry / readEntry).
//
// createDayParchment(ctx, props) → { el, update(props), leave() → Promise }
//   props = { dateKey, onClose, onShiftDay, viewport, entries }

import { t } from '../../i18n.js';
import { store } from '../../store.js';
import {
  createBrushStroke, createCompassLines, createPaintBlot, createSkewTag,
} from './atl.js';
import { addDays, dateLabel, longDateLabel, monthKeyOf, MONTHS_NOMINATIVE, parseDateKey, todayKey, weekdayIndex, WEEKDAYS } from './dates.js';
import { buildEntry, draftKey, isEmptyEntry, lastTempBefore, parseTemp, toDraft } from './day-draft.js';
import { confirmDialog, showToast } from './day-dialogs.js';
import { h, icon, nextId, svg } from './day-dom.js';
import { createDayForm } from './day-form.js';
import { DAY_SECTIONS, currentSection, filledSections } from './day-sections.js';
import { haptic } from './haptics.js';
import { createEmblemRing, createRestingPetal, createTape } from './day-petal.js';
import { createDayWheel } from './day-wheel.js';
import { cycleDayOf, cycleStarts, monthInfo } from './garden-model.js';
import {
  BACK_SPEED, EASE_OUT, EASE_WIPE, REDUCED, SPRING_PAPER, SPRING_SNAP, SPRING_STAMP,
  animateTo, drawPath, prefersReducedMotion, setPathLength, setTo, tween, settled,
} from './motion.js';
import { PAPER_DEEP, TONE_COLORS } from './palette.js';
import { clearEntry, readEntry, saveEntry } from './records.js';

const PANEL_TOP = 124;
const PANEL_BOTTOM = 22;
const TOAST_MS = 6000;
/** Space between the phone's section rail and a section bar it jumped to. */
const RAIL_GAP = 12;
// Gentle leave of the pinned specimen: slow start, soft landing (no snap).
const EASE_PEEL = 'cubic-bezier(.45,0,.35,1)';
const LEAVE_MS = 520;
/** The pinned petal is paper like the flower's petals: the month colour stays off petals. */
const PETAL_PAPER = PAPER_DEEP;

/* ── Torn paper edge ──────────────────────────────────────────────────── */

function noise(seed) {
  const v = Math.sin(seed * 91.17 + 12.9) * 43758.5453;
  return v - Math.floor(v);
}

/** Torn, dry-brush paper edge on all four sides (clip-path polygon). */
function raggedEdge(seed, amp, across, down) {
  const jag = (i, side) => {
    const n = noise(seed + i * 7.31 + side * 101.7);
    const notch = noise(seed + i * 3.17 + side * 57.3) > 0.88 ? 2.1 : 1;
    return (n * amp * notch).toFixed(1);
  };
  const pct = (i, steps) => ((i / steps) * 100).toFixed(2);
  const pts = [];
  for (let i = 0; i <= across; i += 1) pts.push(`${pct(i, across)}% ${jag(i, 0)}px`);
  for (let i = 1; i <= down; i += 1) pts.push(`calc(100% - ${jag(i, 1)}px) ${pct(i, down)}%`);
  for (let i = across - 1; i >= 0; i -= 1) pts.push(`${pct(i, across)}% calc(100% - ${jag(i, 2)}px)`);
  for (let i = down - 1; i >= 1; i -= 1) pts.push(`${jag(i, 3)}px ${pct(i, down)}%`);
  return `polygon(${pts.join(', ')})`;
}

const EDGE_WIDE = raggedEdge(3, 7, 72, 48);
const EDGE_COMPACT = raggedEdge(11, 5, 30, 44);

/* ── Small builders ───────────────────────────────────────────────────── */

function capsButton({ label, ariaLabel, iconName, iconAfter = false, className = '' }) {
  const button = h('button', `gs-day-caps g-focus${className ? ` ${className}` : ''}`, { type: 'button', 'aria-label': ariaLabel });
  const glyph = icon(iconName, label ? 'gs-day-icon' : 'gs-day-icon gs-day-icon--lg');
  button.append(...(iconAfter ? [label, glyph] : [glyph, label]).filter(Boolean));
  return button;
}

const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/* ── The page ─────────────────────────────────────────────────────────── */

export function createDayParchment(ctx, initialProps) {
  const headingId = nextId('gs-day-heading');
  const root = h('section', 'gs-day', { 'aria-labelledby': headingId });
  const state = {
    props: initialProps,
    compact: initialProps.viewport.compact,
    draft: null,
    base: { dateKey: initialProps.dateKey, saved: initialProps.entries?.[initialProps.dateKey] },
    saveState: 'idle', // idle | saved | failed
    saveCount: 0,
    left: false,
    view: null,
  };
  state.draft = toDraft(state.base.saved);

  /* Draft model ------------------------------------------------------- */

  const baseKeyOf = () => {
    if (state.baseKeyFor !== state.base.saved || state.baseKey === undefined) {
      state.baseKey = draftKey(toDraft(state.base.saved));
      state.baseKeyFor = state.base.saved;
    }
    return state.baseKey;
  };
  const isDirty = () => draftKey(state.draft) !== baseKeyOf();
  const canSave = () => isDirty() && parseTemp(state.draft.temp).valid;
  const saved = () => state.base.saved;

  /** A change from another tab replaces the draft only while it holds no unsaved edits. */
  function followSaved(next) {
    if (same(next, state.base.saved)) return;
    const wasDirty = isDirty();
    state.base = { dateKey: state.props.dateKey, saved: next };
    if (!wasDirty) state.draft = toDraft(next);
  }

  function setField(field, value) {
    state.draft = { ...state.draft, [field]: value };
    state.released = false;
    state.saveState = 'idle';
    render();
  }

  /* Dialogs, guard, saving -------------------------------------------- */

  // Ask before discarding a draft. "Keep editing" puts focus back where it was (the dialog
  // may have been opened by Esc, which has no trigger element to return focus to).
  async function confirmDiscard() {
    const active = document.activeElement;
    const before = active instanceof HTMLElement && active !== document.body ? active : null;
    const ok = await confirmDialog({
      title: 'Discard unsaved changes?', confirmLabel: 'Discard', cancelLabel: 'Keep editing', destructive: true,
    });
    if (!ok) {
      // After the dialog's own close/focus handling has finished, move focus back with a real
      // focus event so the stage's keyboard scope (Esc) is active again.
      window.setTimeout(() => {
        const target = before?.isConnected ? before : document.querySelector('[data-parchment-start]');
        if (!target) return;
        if (document.activeElement === target) target.blur();
        target.focus({ preventScroll: true });
      }, 260);
    }
    return ok;
  }

  // The stage asks this guard before every close (Esc, HUD Back, the close button).
  // `released` remembers a "Discard" until the next edit, so the browser doesn't ask again.
  const guard = async () => {
    if (!isDirty()) return true;
    state.released = await confirmDiscard();
    return state.released;
  };
  queueMicrotask(() => { if (!state.left) ctx.nav.setDayGuard(guard); });
  // A reload or a closed tab can't wait for our dialog: the browser asks in its own words.
  const onBeforeUnload = event => {
    if (state.left || state.released || !root.isConnected || !isDirty()) return;
    event.preventDefault();
    event.returnValue = '';
  };
  window.addEventListener('beforeunload', onBeforeUnload);

  async function shiftDay(key) {
    if (isDirty() && !(await confirmDiscard())) return;
    state.props.onShiftDay(key);
  }

  const wheel = createDayWheel({ onPick: key => { shiftDay(key); } });

  function toast(message, options) {
    showToast(root, message, options);
  }

  function restore(key, previous) {
    const ok = isEmptyEntry(previous) ? clearEntry(key) : saveEntry(key, previous);
    if (!ok) toast('Undo could not be saved in this browser.', { error: true });
    else if (key === state.props.dateKey && !state.left) { followSaved(readEntry(key)); render(); }
  }

  function onSubmit(event) {
    event.preventDefault();
    if (!canSave()) return;
    const previous = saved();
    const key = state.props.dateKey;
    if (!saveEntry(key, buildEntry(state.draft))) {
      state.saveState = 'failed';
      haptic('error');
      render();
      return;
    }
    haptic('save');
    followSaved(readEntry(key));
    state.saveState = 'saved';
    state.saveCount += 1;
    render();
    const v = state.view;
    if (v && (document.activeElement === v.save || document.activeElement === document.body)) v.status.focus({ preventScroll: true });
    pulse();
    toast('Day saved', { duration: TOAST_MS, action: { label: 'Undo', onClick: () => restore(key, previous) } });
  }

  async function onClear() {
    const dateRest = dateLabel(state.props.dateKey);
    const ok = await confirmDialog({
      title: 'Clear day?',
      description: `${t('All observations from')} ${dateRest} ${t('will be removed.')}`,
      confirmLabel: 'Clear',
      cancelLabel: 'Keep',
      destructive: true,
    });
    if (!ok || state.left) return;
    const previous = saved();
    const key = state.props.dateKey;
    const cleared = clearEntry(key);
    if (cleared) followSaved(readEntry(key));
    state.draft = toDraft(undefined);
    state.saveState = cleared ? 'idle' : 'failed';
    haptic(cleared ? 'toggle' : 'error');
    render();
    if (cleared) toast('Day cleared', { duration: TOAST_MS, action: { label: 'Undo', onClick: () => restore(key, previous) } });
  }

  /* Save feedback ----------------------------------------------------- */

  function showSavedStamp() {
    const v = state.view;
    if (!v) return;
    const stamp = h('span', 'gs-day-stamp', null, createSkewTag({ text: t('Saved'), tone: 'teal', className: 'gs-day-stamp-tag' }).el);
    v.status.replaceChildren(stamp);
    v.statusKind = 'saved';
    if (prefersReducedMotion()) {
      setTo(stamp, { opacity: 0 });
      animateTo(stamp, { opacity: 1 }, REDUCED);
    } else {
      setTo(stamp, { opacity: 0, scale: 1.7, rotate: -14, x: -10 });
      animateTo(stamp, { opacity: 1, scale: 1, rotate: -3, x: 0 }, SPRING_STAMP);
    }
  }

  /** A teal ring expands around the petal. */
  function pulse() {
    const v = state.view;
    if (!v || prefersReducedMotion()) return;
    v.slot.querySelector(':scope > .gs-day-pulse')?.remove();
    const ring = h('span', `gs-day-pulse${v.compact ? ' gs-day-pulse--round' : ''}`, { 'aria-hidden': 'true' });
    v.slot.append(ring);
    setTo(ring, { scale: 0.6, opacity: 1 });
    settled(animateTo(ring, { scale: 1.5, opacity: 0 }, tween(700, EASE_OUT))).then(() => ring.remove());
  }

  /* Building the view ------------------------------------------------- */

  function buildView(animate) {
    const compact = state.compact;
    const reduce = prefersReducedMotion();
    const queue = [];
    const v = { compact, specKey: '', statusKind: '', petal: null, petalWrap: null, petalEnters: animate };

    // A "variant" in motion terms: the closed pose is set now, the open animation starts after mount.
    const reveal = (el, closed, open, transition, delay = 0) => {
      if (!animate) { setTo(el, open); return; }
      setTo(el, closed);
      queue.push(() => animateTo(el, open, transition, { delay: reduce ? 0 : delay }));
    };
    const fade = el => reveal(el, { opacity: 0 }, { opacity: 1 }, REDUCED);
    const item = (el, index) => (reduce
      ? fade(el)
      : reveal(el, { opacity: 0, x: -26, skewX: -8 }, { opacity: 1, x: 0, skewX: 0 }, SPRING_SNAP, 180 + index * 50));

    root.replaceChildren();

    /* Backdrop: veil, snow band. */
    v.veil = h('div', 'gs-day-veil', { 'aria-hidden': 'true' });
    reduce
      ? fade(v.veil)
      : reveal(v.veil, { opacity: 0 }, { opacity: 1 }, tween(350, EASE_OUT));
    root.append(v.veil);
    if (!reduce && animate) {
      v.band = h('div', 'gs-day-band', { 'aria-hidden': 'true' });
      setTo(v.band, { x: '110vw', opacity: 1 });
      queue.push(() => {
        animateTo(v.band, { x: '-45vw' }, tween(520, EASE_WIPE));
        v.band.animate(
          [{ opacity: 1, easing: EASE_WIPE }, { opacity: 1, easing: EASE_WIPE }, { opacity: 0 }],
          { duration: 520, fill: 'both' },
        );
      });
      root.append(v.band);
    }

    /* Panel with blots, the sheet and (desktop) the specimen. */
    v.panel = h('div', `gs-day-panel${compact ? ' gs-day-panel--compact' : ''}`);
    v.blotA = createPaintBlot({ color: '#000', variant: 2, className: 'gs-day-fill' });
    v.blotAWrap = h('div', `gs-day-blot ${compact ? 'gs-day-blot--a-compact' : 'gs-day-blot--a'}`, { 'aria-hidden': 'true' }, v.blotA.el);
    v.panel.append(v.blotAWrap);
    const blots = [v.blotAWrap];
    if (!compact) {
      v.blotB = createPaintBlot({ color: 'var(--g-teal)', variant: 4, className: 'gs-day-fill' });
      const wrap = h('div', 'gs-day-blot gs-day-blot--b', { 'aria-hidden': 'true' }, v.blotB.el);
      v.panel.append(wrap);
      blots.push(wrap);
    }
    blots.forEach(el => (reduce
      ? fade(el)
      : reveal(el, { opacity: 0, scale: 0.35, rotate: -34 }, { opacity: 1, scale: 1, rotate: -8 }, SPRING_SNAP, 240)));
    v.blots = blots;

    v.sheet = h('div', 'gs-day-sheet');
    reduce
      ? fade(v.sheet)
      : reveal(v.sheet, { clipPath: 'inset(-60px -60px -60px 100%)' }, { clipPath: 'inset(-60px -60px -60px 0%)' }, tween(460, EASE_OUT), 60);

    /* The paper: torn white sheet with a hard ink shadow. */
    const edge = compact ? EDGE_COMPACT : EDGE_WIDE;
    const shadow = h('div', 'gs-day-paper-shadow');
    shadow.style.clipPath = edge;
    const paperFace = h('div', 'gs-day-paper-face', null, [
      h('div', 'g-grain gs-day-grain'),
      createCompassLines({ className: 'gs-day-compass' }).el,
    ]);
    paperFace.style.clipPath = edge;
    v.paper = h('div', 'gs-day-paper', { 'aria-hidden': 'true' }, [shadow, paperFace]);
    if (!reduce) reveal(v.paper, { x: 90, rotate: -1.5 }, { x: 0, rotate: 0 }, SPRING_PAPER, 60);

    v.content = h('div', 'gs-day-content');
    v.sheet.append(v.paper, v.content);
    v.panel.append(v.sheet);

    /* Header. */
    let index = 0; // position among the content's animated children
    // Phones: the date heading is the top of the scrolling form, so it rolls away and gives the
    // observations the whole sheet; the sticky section rail below it keeps the date and the way around.
    const header = h('header', `gs-day-header ${compact ? 'gs-day-header--inline' : 'gs-day-pad'}`);
    const headRow = h('div', `gs-day-headrow${compact ? ' gs-day-headrow--compact' : ''}`);

    if (compact) {
      v.slot = h('div', 'gs-day-emblem', { 'data-petal-target': '' });
      v.emblemBlot = createPaintBlot({ color: '#000', variant: 5, splatter: false, className: 'gs-day-emblem-blot' });
      const ring = h('div', 'gs-day-emblem-wrap', { 'aria-hidden': 'true' }, [v.emblemBlot.el, createEmblemRing()]);
      reduce
        ? fade(ring)
        : reveal(ring, { opacity: 0, rotate: -120 }, { opacity: 1, rotate: 0 }, tween(600, EASE_OUT), 180 + index * 50);
      index += 1;
      v.slot.append(ring);
      headRow.append(v.slot);
    }

    v.sr = h('span', 'gs-sr-only');
    v.dayNum = h('span', `gs-day-daynum${compact ? ' gs-day-daynum--compact' : ''}`, { 'aria-hidden': 'true' });
    v.weekday = h('span', 'gs-day-weekday');
    v.monthText = document.createTextNode('');
    v.year = h('span', 'gs-day-year');
    const monthLine = h('span', `gs-day-monthline${compact ? ' gs-day-monthline--compact' : ''}`, null, [v.monthText, ' ', v.year]);
    const heading = h('h2', 'gs-day-heading', { id: headingId, tabindex: '-1', 'data-parchment-start': '' }, [
      v.sr, v.dayNum, h('span', 'gs-day-headmeta', { 'aria-hidden': 'true' }, [v.weekday, monthLine]),
    ]);
    const headingItem = h('div', 'gs-day-item', null, heading);
    item(headingItem, index);
    index += 1;
    headRow.append(headingItem);

    if (!compact) {
      const close = capsButton({ label: t('Close'), iconName: 'x' });
      v.prev = capsButton({ label: t('Previous'), ariaLabel: t('Previous day'), iconName: 'chevron-left' });
      v.next = capsButton({ label: t('Next'), ariaLabel: t('Next day'), iconName: 'chevron-right', iconAfter: true });
      close.addEventListener('click', () => state.props.onClose());
      const actions = h('div', 'gs-day-actions gs-day-item', null, [close, h('div', 'gs-day-actions-nav', null, [v.prev, v.next])]);
      item(actions, index);
      index += 1;
      headRow.append(actions);
    }

    v.todayTag = createSkewTag({ text: t('Today'), tone: 'crimson' });
    v.cycleSlot = h('span', 'gs-day-cycle');
    const tags = h('div', 'gs-day-tags gs-day-item', null, [v.todayTag.el, v.cycleSlot]);
    if (compact) {
      v.prev = capsButton({ ariaLabel: t('Previous day'), iconName: 'chevron-left', className: 'gs-day-caps--icon' });
      v.next = capsButton({ ariaLabel: t('Next day'), iconName: 'chevron-right', className: 'gs-day-caps--icon' });
      // Phones: an icon-only close keeps the tags and the day steps on one line.
      const close = capsButton({ ariaLabel: t('Close'), iconName: 'x', className: 'gs-day-caps--icon' });
      close.addEventListener('click', () => state.props.onClose());
      tags.append(h('div', 'gs-day-tags-nav', null, [v.prev, v.next, close]));
    }
    item(tags, index);
    index += 1;
    // Swipes on the page (stage.js, swipe.js) press these, so they keep the unsaved-edits guard.
    v.prev.dataset.dayStep = '-1';
    v.next.dataset.dayStep = '1';
    v.prev.addEventListener('click', () => shiftDay(addDays(state.props.dateKey, -1)));
    v.next.addEventListener('click', () => shiftDay(addDays(state.props.dateKey, 1)));

    // Phones: the rail's ink edge right below stands in for the heading's rule.
    header.append(...[headRow, tags, compact ? null : h('span', 'gs-day-rule gs-day-rule--bottom', { 'aria-hidden': 'true' })].filter(Boolean));

    /* Form and save bar. */
    const form = h('form', 'gs-day-form', { novalidate: true });
    form.addEventListener('submit', onSubmit);
    v.form = createDayForm({
      compact, getDraft: () => state.draft, set: setField,
      usualTime: () => store.getActiveMapProfile?.().usualMeasurementTime,
      lastTemp: () => lastTempBefore(state.props.entries, state.props.dateKey),
    });
    v.form.sync(state.draft);
    const scroll = h('div', `gs-day-scroll ${compact ? 'gs-day-pad--compact' : 'gs-day-pad'}`, { 'data-day-scroll': '' });
    // The sections land one after another, 60 ms apart (Metaphor's lists build row by row while the
    // screen settles); their rows follow the bar at 30 ms, so the last row lands when it did before.
    const sectionStart = 180 + index * 50 - 10;
    v.form.sections.forEach((section, n) => {
      scroll.append(section.el);
      const base = sectionStart + n * 60;
      const rows = [...section.el.querySelectorAll(':scope > .gs-day-row')];
      if (reduce) { fade(section.bar); rows.forEach(fade); return; }
      reveal(section.bar, { opacity: 0, x: -48, skewX: -14 }, { opacity: 1, x: 0, skewX: 0 }, SPRING_SNAP, base);
      rows.forEach((row, i) => reveal(row, { opacity: 0, x: -28 }, { opacity: 1, x: 0 }, SPRING_SNAP, base + (i + 1) * 30));
    });

    const foot = h('div', `gs-day-foot${compact ? ' gs-day-foot--compact' : ''}`);
    foot.append(h('span', `gs-day-rule gs-day-rule--top${compact ? ' gs-day-rule--compact' : ''}`, { 'aria-hidden': 'true' }));
    // tabindex -1: after Save disables its button, focus lands here instead of falling to the page.
    v.status = h('p', `gs-day-status${compact ? ' gs-day-status--compact' : ''}`, { 'aria-live': 'polite', tabindex: '-1' });
    v.clear = h('button', 'gs-day-caps gs-day-caps--danger g-focus', { type: 'button' }, t('Clear day'));
    v.clear.addEventListener('click', () => { onClear(); });
    v.save = h('button', `gs-day-save g-focus${compact ? ' gs-day-save--compact' : ''}`, { type: 'submit' });
    v.saveDeep = createBrushStroke({ color: 'var(--g-paper-deep)', variant: 1, bristles: false, className: 'gs-day-fill' });
    v.saveBrush = createBrushStroke({ color: 'var(--g-crimson)', variant: 1, active: false, className: 'gs-day-fill' });
    v.saveText = h('span', 'gs-day-save-text', null, t('Save'));
    v.save.append(v.saveDeep.el, v.saveBrush.el, v.saveText);
    // Phones: Save owns the thumb bar alone; the rarely used, destructive Clear day waits under the
    // last section, where it can't be hit on the way to Save.
    if (compact) scroll.append(h('div', 'gs-day-clear-end', null, v.clear));
    foot.append(
      ...[v.status, compact ? null : v.clear].filter(Boolean),
      h('div', `gs-day-save-wrap${compact ? ' gs-day-save-wrap--compact' : ''}`, null, [
        compact ? null : h('span', 'gs-day-save-line', { 'aria-hidden': 'true' }),
        v.save,
      ]),
    );
    reduce ? fade(foot) : reveal(foot, { opacity: 0, y: 28 }, { opacity: 1, y: 0 }, SPRING_SNAP, 300);
    form.append(scroll, foot);
    if (compact) {
      scroll.prepend(header, buildRail(v, scroll, v.form.sections));
      v.content.append(form);
    } else {
      v.content.append(header, form);
    }

    /* Specimen (desktop). */
    if (!compact) buildSpecimen(v, { reveal, fade, reduce, animate, queue });
    else v.petalHost = v.slot;

    root.append(v.panel, wheel.el);
    state.view = v;
    if (animate) queueMicrotask(() => queue.forEach(run => run()));
    return v;
  }

  /**
   * Phones: a sticky rail of the section numerals under the date. A tap scrolls to the section,
   * the section being read is lit, a section that holds an observation gets a teal stroke, and once
   * the big date has rolled away the rail shows the day's number at its left.
   */
  function buildRail(v, scroller, sections) {
    const mini = h('span', 'gs-day-rail-date', { 'aria-hidden': 'true' }, [
      v.railDay = h('span', 'gs-day-rail-daynum'),
      v.railWeek = h('span', 'gs-day-rail-week'),
    ]);
    const list = h('div', 'gs-day-rail-list');
    v.railButtons = DAY_SECTIONS.map((section, index) => {
      const button = h('button', 'gs-day-rail-item g-focus', { type: 'button', 'aria-label': t(section.title) },
        h('span', 'gs-day-rail-numeral', { 'aria-hidden': 'true' }, section.numeral));
      button.addEventListener('click', () => {
        haptic('tap');
        // The section's ink bar lands a little under the rail (the first section: back to the date).
        const top = index === 0 ? 0 : sections[index].bar.offsetTop - rail.offsetHeight - RAIL_GAP;
        scroller.scrollTo({ top, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
      });
      list.append(button);
      return button;
    });
    const rail = h('nav', 'gs-day-rail', { 'aria-label': t('Sections') }, [mini, list]);
    v.rail = rail;
    v.railActive = -1;

    let frame = 0;
    const spy = () => {
      frame = 0;
      if (state.left || state.view !== v) return;
      const railH = rail.offsetHeight;
      const index = currentSection({
        tops: sections.map(s => s.el.offsetTop - railH),
        scrollTop: scroller.scrollTop,
        viewHeight: scroller.clientHeight,
        scrollHeight: scroller.scrollHeight,
      });
      // The date sits in the rail once the heading has rolled under it.
      rail.classList.toggle('is-condensed', scroller.scrollTop > rail.offsetTop - railH * 0.5);
      if (index === v.railActive) return;
      v.railActive = index;
      v.railButtons.forEach((button, i) => {
        if (i === index) button.setAttribute('aria-current', 'true');
        else button.removeAttribute('aria-current');
      });
    };
    scroller.addEventListener('scroll', () => { if (!frame) frame = requestAnimationFrame(spy); }, { passive: true });
    requestAnimationFrame(spy);
    return rail;
  }

  /** Pressed-petal specimen: card behind, the landing slot, then tape, pin line and tag on top. */
  function buildSpecimen(v, { reveal, fade, reduce, animate, queue }) {
    v.card = h('div', 'gs-day-card', { 'aria-hidden': 'true' }, [
      h('div', 'g-grain gs-day-grain'),
      h('span', 'gs-day-card-frame gs-day-card-frame--outer'),
      h('span', 'gs-day-card-frame gs-day-card-frame--inner'),
      ...['tl', 'tr', 'bl', 'br'].map(pos => h('span', `gs-day-card-corner gs-day-card-corner--${pos}`)),
      createCompassLines({ className: 'gs-day-card-compass' }).el,
    ]);
    setTo(v.card, { rotate: 2 });
    reduce
      ? fade(v.card)
      : reveal(v.card, { opacity: 0, x: -70, rotate: -7 }, { opacity: 1, x: 0, rotate: 2 }, SPRING_SNAP, 80);

    v.slot = h('div', 'gs-day-slot', { 'data-petal-target': '' });
    v.petalHost = v.slot;
    v.tapeA = createTape({ tone: 'mustard', tilt: -30 });
    v.tapeB = createTape({ tone: 'teal', tilt: -6 });
    v.pinPath = svg('path', { fill: 'none', stroke: 'currentColor', 'stroke-width': '1' });
    v.pinRect = svg('rect', { width: '6', height: '6', fill: 'currentColor', class: 'gs-day-pin-rect' });
    v.pin = svg('svg', { 'aria-hidden': 'true', focusable: 'false', class: 'gs-day-pin', width: '1', height: '1' }, [v.pinPath, v.pinRect]);
    v.tagNum = h('span', 'gs-day-tag-num');
    v.tagWeek = h('span', 'gs-day-tag-week');
    v.tag = h('div', 'gs-day-tag', { 'aria-hidden': 'true' }, [v.tagNum, v.tagWeek, h('span', 'gs-day-tag-hole')]);
    setTo(v.tag, { rotate: -3 });
    const pinned = [v.tapeA, v.tapeB, v.pinRect, v.tag];
    pinned.forEach(el => (reduce
      ? fade(el)
      : reveal(el, { opacity: 0, scale: 1.6 }, { opacity: 1, scale: 1 }, SPRING_SNAP, 820)));
    if (reduce) {
      fade(v.pinPath);
    } else if (animate) {
      setPathLength(v.pinPath, 0);
      setTo(v.pinPath, { opacity: 0 });
      queue.push(() => {
        v.pinPath.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 350, delay: 950, easing: EASE_OUT, fill: 'both' });
        drawPath(v.pinPath, 1, tween(350, EASE_OUT), { delay: 950 });
      });
    } else {
      setPathLength(v.pinPath, 1);
    }
    // The pin's thread is drawn over the tag so it ends in the tag's eyelet.
    v.panel.append(v.card, v.slot, v.tapeA, v.tapeB, v.tag, v.pin);
  }

  /* Geometry of the specimen from the viewport height. */
  function placeSpecimen(v, height) {
    const key = String(height);
    if (v.specKey === key) return;
    v.specKey = key;
    const specH = Math.round(Math.max(240, Math.min(400, height - PANEL_TOP - PANEL_BOTTOM - 110)));
    const specW = Math.round(specH * 0.35);
    const cardW = specW + 56;
    const cardH = specH + 56;
    const cardLeft = -(cardW - 14);
    const specLeft = cardLeft + 28;
    const specLen = Math.hypot(specW, specH) * 0.84; // leaves the tip and its today ring clear of the frame corner
    // Where the tilted petal's tip and base sit, relative to the slot centre.
    const tilt = (18 * Math.PI) / 180;
    const tipX = -Math.sin(tilt) * specLen * 0.36;
    const tipY = -Math.cos(tilt) * specLen * 0.36;
    const place = (el, props) => Object.entries(props).forEach(([k, val]) => { el.style[k] = typeof val === 'number' ? `${val}px` : val; });
    place(v.card, { left: cardLeft, top: `calc(50% - ${cardH / 2}px)`, width: cardW, height: cardH });
    place(v.slot, { left: specLeft, top: `calc(50% - ${specH / 2}px)`, width: specW, height: specH });
    place(v.tapeA, { left: specLeft + specW / 2 + tipX - 39, top: `calc(50% + ${tipY - 11}px)` });
    place(v.tapeB, { left: specLeft + specW / 2 - tipX - 39, top: `calc(50% + ${-tipY - 11}px)` });
    place(v.pin, { left: specLeft + specW / 2, top: '50%' });
    // Thread from the pin to the eyelet of the tag (tag rotated −3°: eyelet ≈ 118 px right, 7 px down from its corner).
    v.pinPath.setAttribute('d', `M ${-tipX * 0.25} ${-tipY * 0.25} L ${cardLeft - 40 + 118 - (specLeft + specW / 2)} ${cardH / 2 - 26 + 7}`);
    v.pinRect.setAttribute('x', String(-tipX * 0.25 - 3));
    v.pinRect.setAttribute('y', String(-tipY * 0.25 - 3));
    v.pinRect.setAttribute('transform', `rotate(45 ${-tipX * 0.25} ${-tipY * 0.25})`);
    place(v.tag, { left: cardLeft - 40, top: `calc(50% + ${cardH / 2 - 26}px)` });
    v.petalLength = specLen;
  }

  /* Rendering from props + state ------------------------------------- */

  function render() {
    const v = state.view;
    if (!v || state.left) return;
    const { dateKey, viewport } = state.props;
    const entries = state.props.entries || {};
    const today = todayKey();
    const isToday = dateKey === today;
    const weekday = WEEKDAYS[weekdayIndex(dateKey)];
    const date = parseDateKey(dateKey);
    const monthName = MONTHS_NOMINATIVE[date.getMonth()];
    const tone = TONE_COLORS[monthInfo(monthKeyOf(dateKey), entries).tone];
    const cycleDay = cycleDayOf(dateKey, cycleStarts(entries));
    const entry = saved();

    /* Header. */
    v.sr.textContent = longDateLabel(dateKey);
    v.dayNum.textContent = String(date.getDate());
    v.weekday.textContent = t(weekday);
    v.monthText.nodeValue = t(monthName);
    v.year.textContent = String(date.getFullYear());
    v.todayTag.el.hidden = !isToday;
    if (v.cycleKey !== cycleDay) {
      v.cycleKey = cycleDay;
      v.cycleSlot.replaceChildren(...(cycleDay != null ? [createSkewTag({ text: `${t('Cycle day')} ${cycleDay}`, tone: 'ink' }).el] : []));
    }
    // Previous / Next cross into the neighbouring month, as far as the walk goes (walkBounds).
    const walk = state.props.walk;
    v.prev.disabled = Boolean(walk) && addDays(dateKey, -1) < walk.min;
    v.next.disabled = addDays(dateKey, 1) > today;
    v.blotA.update?.({ color: tone.accent });
    v.emblemBlot?.update?.({ color: tone.tint });
    if (v.railDay) {
      v.railDay.textContent = String(date.getDate());
      v.railWeek.textContent = t(weekday);
      filledSections(state.draft).forEach((filled, i) => v.railButtons[i].classList.toggle('is-filled', filled));
    }
    if (v.tagNum) { v.tagNum.textContent = String(date.getDate()); v.tagWeek.textContent = t(weekday); }

    /* Specimen and the resting petal. */
    const slotSize = 56;
    if (!v.compact) placeSpecimen(v, viewport.height);
    const length = v.compact ? Math.hypot(slotSize, slotSize) * 0.9 : v.petalLength;
    // The same marks as the day's petal on the flower: the classic legend and today.
    const marks = {
      blood: entry?.bleeding === 'menstruation',
      spot: entry?.bleeding === 'spotting',
      fertile: entry?.isFertile === true,
      factor: Boolean(entry?.tempFactors),
      sex: entry?.sex === true,
      symptoms: Boolean(String(entry?.other ?? '').trim()),
      today: isToday,
    };
    if (!v.petal) {
      v.petal = createRestingPetal({ color: PETAL_PAPER, length, marks });
      v.petalWrap = h('div', 'gs-day-petal-wrap', { 'aria-hidden': 'true' }, v.petal.el);
      v.petalHost.prepend(v.petalWrap);
      // Laid on the card once it has slid in, just before the tape presses it down.
      if (v.petalEnters) {
        setTo(v.petalWrap, { opacity: 0, y: -18, rotate: -5 });
        animateTo(v.petalWrap, { opacity: 1, y: 0, rotate: 0 }, SPRING_PAPER, { delay: 380 });
      }
    } else {
      v.petal.update({ color: PETAL_PAPER, length, marks });
    }

    wheel.update({ dateKey, entries, viewport, hubTone: state.props.hubTone });

    /* Form and save bar. */
    v.form.sync(state.draft);
    const savable = canSave();
    v.save.disabled = !savable;
    v.saveBrush.update({ active: savable });
    v.saveText.classList.toggle('is-active', savable);
    v.saveText.classList.toggle('g-kick', savable);
    v.clear.hidden = isEmptyEntry(entry);
    renderStatus(v);
  }

  function renderStatus(v) {
    // Phones show "Day saved" in the toast; the stamp stays for screen readers, a failure stays in sight.
    v.status.classList.toggle('is-failed', state.saveState === 'failed');
    if (state.saveState === 'failed') {
      if (v.statusKind !== 'failed') {
        v.status.textContent = t('Changes could not be saved in this browser. Keep the page open to keep them.');
        v.statusKind = 'failed';
      }
    } else if (state.saveState === 'saved') {
      if (v.statusKind !== 'saved') showSavedStamp();
    } else if (v.statusKind) {
      v.status.replaceChildren();
      v.statusKind = '';
    }
  }

  /* Public API -------------------------------------------------------- */

  function update(next) {
    if (state.left) return;
    const previous = state.props;
    state.props = { ...previous, ...next };
    const { dateKey, entries } = state.props;
    const entry = entries?.[dateKey];
    if (dateKey !== previous.dateKey) {
      // A new day starts a fresh draft.
      state.base = { dateKey, saved: entry };
      state.draft = toDraft(entry);
      state.saveState = 'idle';
    } else {
      followSaved(entry);
    }
    if (state.props.viewport.compact !== state.compact) {
      state.compact = state.props.viewport.compact;
      buildView(false);
    }
    render();
  }

  function leave() {
    if (state.left) return Promise.resolve();
    state.left = true;
    window.removeEventListener('beforeunload', onBeforeUnload);
    queueMicrotask(() => { if (ctx.nav.get().dayGuard === guard) ctx.nav.setDayGuard(null); });
    const v = state.view;
    if (!v) return Promise.resolve();
    const reduce = prefersReducedMotion();
    const out = [];
    const exit = (el, target, transition) => { if (el) out.push(settled(animateTo(el, target, transition))); };
    const gone = { opacity: 0 };

    exit(v.veil, gone, reduce ? REDUCED : tween(300 * BACK_SPEED, EASE_OUT));
    if (v.band) v.band.style.opacity = '0';
    // One beat for everything (Patrik, 2026-12-21): the menu sheet and the pinned petal leave together;
    // the tag lifts, the tapes peel off and the petal rises while the card and sheet slide away.
    const together = reduce ? REDUCED : tween(LEAVE_MS, EASE_PEEL);
    exit(v.sheet, reduce ? gone : { x: '112%', rotate: 1.5 }, together);
    v.blots.forEach(el => exit(el, reduce ? gone : { opacity: 0, scale: 0.6, x: 120 }, together));
    if (!v.compact) {
      exit(v.tag, reduce ? gone : { opacity: 0, y: -16, rotate: -9 }, together);
      exit(v.pinRect, gone, together);
      exit(v.pinPath, gone, together);
      exit(v.tapeA, reduce ? gone : { opacity: 0, scale: 1.25, rotate: -42, y: -12 }, together);
      exit(v.tapeB, reduce ? gone : { opacity: 0, scale: 1.25, rotate: 6, y: -12 }, together);
      exit(v.card, reduce ? gone : { opacity: 0, x: -90, rotate: -5 }, together);
    }
    exit(v.petalWrap, reduce ? gone : { opacity: 0, y: -22, rotate: -6 }, together);
    out.push(wheel.leave(together));
    const cap = new Promise(resolve => setTimeout(resolve, 1200));
    return Promise.race([Promise.all(out), cap]).then(() => {});
  }

  buildView(true);
  render();
  return { el: root, update, leave };
}
