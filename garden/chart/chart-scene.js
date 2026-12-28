// garden/chart/chart-scene.js — the Variant D chart scene: the temperature chart of one cycle.
// ─────────────────────────────────────────────
// Its own full-window page over warm paper with the diagonal rose band: the cycle as a big
// italic title with its dates and steps to the cycles before and after, the selected day read
// out beside it, the plot and the ledger of observations on
// one SVG sheet (garden/chart/chart-draw.js), and an ink dock with the chart's tools. It keeps
// every classic chart tool and saves through the same store paths: coverlines are edited as a
// draft and saved or cancelled, markers and fertile marks open the classic editors, crossed
// cells use the store's draft, the day opens the classic day editor or the D petal. The plot
// never moves on its own: zoom settles with a short transform, scrolling is native.

import { store } from '../../store.js';
import { t, getLocale, onLanguageChange } from '../../i18n.js';
import { escapeHtml } from '../../views/view-utils.js';
import { formatDateKey } from '../../date-utils.js';
import { applyLayoutClass } from '../../ui/layout-classes.js';
import { buildColumns, activeCycleModel, getCycleCoverlineValues, setCycleCoverlineValues, clearCycleCoverlineValues } from '../../domain.js';
import { TEMP_FACTORS } from '../../core.js';
import { calculateSummary, buildCycleHistory, summaryRows } from '../../cycle-summary.js';
import { openCycleSummary } from '../../ui/cycle-summary.js';
import { profileInfoRows, canEditActiveMapSettings, openMapSettingsDialog } from '../../ui/profile-info-modal.js';
import { openMarkersModal } from '../../ui/observation-modals.js';
import { openFertileRangeModal } from '../../ui/fertile-range-modal.js';
import { openDayInfoModal } from '../../ui/day-info-modal.js';
import { showMessage } from '../../ui/toast.js';
import { interfaceIcon } from '../../ui/interface-icons.js';
import { saveActiveMap } from '../../active-map/bindings.js';
import { dayFacts } from './chart-facts.js';
import { cycleRuns, pickRun, earlierDay, cycleMonth, cycleColumns, monthColumns, cycleNumber, temperatureRange, rangeValues } from './chart-model.js';
import { createGeometry, coverlineTarget, grabOffset, dragValues, placeValues, pointAt } from './chart-geometry.js';
import { chartKeyCommand, stepCellTemp, startCellTemp, keyPlaceCoverline, nudgeCoverline } from './chart-keys.js';
import { sheetMarkup, gutterMarkup, coverMarkup, formatTemp } from './chart-draw.js';
import { attachUnderline } from '../spring/underline.js';

export const ZOOM_LEVELS = Object.freeze([1, 1.5, 2, 3, 4]);
const GUTTER = 150;
const GUTTER_TABLET = 112;
const GUTTER_PHONE = 84;
// Row name sizes in styles/spring/chart.css (.dc-row-name), used to measure names that must fit the gutter.
const LABEL_PX = 13;
const COMPACT_LABEL_PX = 11;
const PLOT_TOP = 30;
const MIN_COLUMN = 14;
const MAX_FIT_COLUMN = 46;
const MAX_COLUMN = 104;
const TARGET_PLOT = 380;
const MIN_STEP = 18;
const MAX_STEP = 24;
const PAN_THRESHOLD = 4;
/** Room left above the plot when a tool brings it into view (the HUD and the scale caption). */
const PLOT_REVEAL_OFFSET = 120;
const ENTER_MS = 2600;

/** The width of one day at a zoom level: the fitted width times the level, within bounds. */
export function columnWidth(available, count, level) {
  const fit = Math.min(MAX_FIT_COLUMN, Math.max(MIN_COLUMN, available / Math.max(1, count)));
  return Math.min(MAX_COLUMN, Math.round(fit * ZOOM_LEVELS[level] * 100) / 100);
}

/**
 * The width of the label gutter left of the plot: the full 150 px on a wide window, narrower on a
 * tablet and narrowest on a phone, so a 320 px screen still shows a week of the plot.
 */
export function gutterWidth(viewportWidth) {
  if (viewportWidth >= 760) return GUTTER;
  return viewportWidth >= 480 ? GUTTER_TABLET : GUTTER_PHONE;
}

/** The height of one 0.05 °C cell: the plot fills about TARGET_PLOT px, never under 18 px a step. */
export const cellHeight = slots => Math.min(MAX_STEP, Math.max(MIN_STEP, TARGET_PLOT / slots));

const capitalise = text => text.charAt(0).toLocaleUpperCase(getLocale()) + text.slice(1);
const monthName = (month, options = { month: 'long' }) => new Intl.DateTimeFormat(getLocale(), options).format(new Date(Number(month.slice(0, 4)), Number(month.slice(5)) - 1, 1));
const dateOf = key => new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, Number(key.slice(8)));

const TOOLS = [
  ['coverline', 'Coverlines', 'coverlines'],
  ['markers', 'Markers', 'markers'],
  ['cross', 'Cross cells', 'cross'],
  ['fertile', 'Fertile range', 'fertile'],
];

const SCENE_MARKUP = `
  <div class="dc-ground" aria-hidden="true"></div>
  <div class="dc-page">
    <header class="dc-head">
      <div class="dc-heading">
        <a class="dc-back dc-stg" href="#"><span aria-hidden="true">←</span> <span class="dc-back-month"></span></a>
        <p class="dc-kicker d-cap dc-stg"></p>
        <h1 class="dc-title dc-stg"></h1>
        <p class="dc-sub dc-stg"></p>
        <p class="dc-cycles dc-stg">
          <button type="button" class="dc-cycle-step dc-earlier" data-earlier="1" hidden></button>
          <button type="button" class="dc-cycle-step" data-cycle="-1"></button>
          <button type="button" class="dc-cycle-step" data-cycle="1"></button>
        </p>
      </div>
      <section class="dc-readout dc-stg" aria-live="polite"></section>
    </header>
    <div class="dc-chart dc-stg">
      <svg class="dc-gutter" aria-hidden="true"></svg>
      <div class="dc-scroll" tabindex="0">
        <svg class="dc-sheet" role="img"><g class="dc-sheet-body"></g></svg>
      </div>
    </div>
    <section class="dc-foot">
      <div class="dc-summary"></div>
      <div class="dc-info"></div>
    </section>
  </div>
  <div class="dc-dock" role="toolbar"></div>`;

/**
 * Builds the chart scene into `parent` (hidden until shown). `getHost()` gives the app host
 * (navigate, render, editDay); `onUp()` climbs to the month's flower; `onCycle(key, options)`
 * reports the cycle shown: `{ follow: true, month }` when the visitor stepped to it (`month` is
 * the one the cycle fills most), `{ follow: false }` when the chart picked it from the month.
 */
export function createChartScene({ document = globalThis.document, parent, getHost = () => null, onUp = () => {}, onCycle = () => {} }) {
  const view = document.defaultView;
  const root = document.createElement('div');
  root.className = 'dc-scene';
  root.hidden = true;
  root.innerHTML = SCENE_MARKUP;
  parent?.append(root);
  const $ = selector => root.querySelector(selector);
  const sheet = $('.dc-sheet');
  const body = $('.dc-sheet-body');
  const gutter = $('.dc-gutter');
  const scroll = $('.dc-scroll');
  const dock = $('.dc-dock');
  const readout = $('.dc-readout');

  let mapId = null;
  let month = null;
  /** First day of the cycle asked for; null lets the month pick it. */
  let cycle = null;
  /** The map's cycles as column runs, and the one shown (null on an empty map). */
  let runs = [];
  let run = null;
  let shown = false;
  let level = 0;
  let geometry = null;
  let columns = [];
  let starts = [];
  /** null | 'coverline' | 'markers' | 'cross' */
  let tool = null;
  /** The tool whose dock button gets the focus back when the dock is redrawn (drawDock). */
  let endedTool = null;
  let coverDraft = null;
  let coverEditing = false;
  let drag = null;
  /** The cross-cell tool's keyboard cell on the selected day (°C), set on the first draw of the tool. */
  let cellTemp = null;
  /** The plot's scale while a tool is on: what the tool adds never rescales the plot under the pointer. */
  let toolRange = null;
  let pan = null;
  let suppressClick = false;
  let enterTimer = 0;

  // ─── drawing ───

  // The stored record of the open map, for its name, status and cycle notes. The store's getActiveMap()
  // would normalise every day of the map on each draw (~25 ms per cycle step with five years of days).
  const activeMapRecord = () => store.maps?.[store.activeMapId] ?? null;

  /** Picks the cycle shown and its columns. A cycle whose start was removed falls back to the one holding that day. */
  function pickColumns() {
    const model = activeCycleModel();
    const all = buildColumns(model);
    starts = model.starts;
    runs = cycleRuns(all, starts);
    run = pickRun(runs, cycle, month);
    columns = run ? cycleColumns(all, runs, run, model) : monthColumns(month, model);
  }

  /** Redraws the page; `picked` when the caller has just run pickColumns() (show). */
  function draw({ picked = false } = {}) {
    if (!shown || !month) return;
    if (!picked) pickColumns();
    const coverline = getCycleCoverlineValues();
    const crossDraft = tool === 'cross' ? store.crossCellDraft : null;
    const range = tool && toolRange ? toolRange : temperatureRange(rangeValues(columns, store.entries, coverline, crossDraft));
    toolRange = tool ? range : null;
    const slots = Math.round((range.max - range.min) / 0.05) + 1;
    const gutterPx = gutterWidth(view.innerWidth);
    const compact = gutterPx < GUTTER;
    const available = Math.max(320, scroll.clientWidth || view.innerWidth - gutterPx - 120);
    const colWidth = columnWidth(available, columns.length, level);
    geometry = createGeometry({ columns, colWidth, top: PLOT_TOP, step: cellHeight(slots), range });
    if (tool === 'cross') {
      const selected = columns.find(column => column.key === store.selectedKey);
      cellTemp = cellTemp == null ? startCellTemp(selected?.temp ?? null, range) : stepCellTemp(cellTemp, 0, range);
    }
    const { markup, height, layout } = sheetMarkup(geometry, {
      entries: store.entries, coverline, editingCoverline: coverEditing, crossDraft,
      cellCursor: tool === 'cross' && cellTemp != null ? { key: store.selectedKey, temp: cellTemp } : null,
      selectedKey: store.selectedKey, todayKey: formatDateKey(new Date()), starts,
    });
    body.innerHTML = markup;
    sheet.setAttribute('width', String(Math.ceil(geometry.width)));
    sheet.setAttribute('height', String(Math.ceil(height)));
    sheet.setAttribute('viewBox', `0 0 ${Math.ceil(geometry.width)} ${Math.ceil(height)}`);
    gutter.classList.toggle('is-compact', compact);
    gutter.setAttribute('width', String(gutterPx));
    gutter.setAttribute('height', String(Math.ceil(height)));
    gutter.innerHTML = gutterMarkup(geometry, layout, gutterPx, { compact, measure: text => measureLabel(text, compact ? COMPACT_LABEL_PX : LABEL_PX) });
    root.classList.toggle('is-zoomed', geometry.width > scroll.clientWidth + 1);
    root.dataset.tool = tool ?? '';
    drawHeading();
    drawReadout();
    drawFoot();
    drawDock();
  }

  let labelContext = null;
  /** The width of a compact gutter label in the page's body face (see .dc-gutter.is-compact). */
  function measureLabel(text, px) {
    labelContext ??= document.createElement('canvas').getContext?.('2d') ?? null;
    if (!labelContext) return text.length * px * 0.55;
    const family = view.getComputedStyle(root).getPropertyValue('--d-font-body').trim() || 'serif';
    labelContext.font = `${px}px ${family}`;
    return labelContext.measureText(text).width;
  }

  function drawCoverOnly() {
    const layer = body.querySelector('.dc-cover-layer');
    if (layer && geometry) layer.innerHTML = coverMarkup(geometry, getCycleCoverlineValues(), coverEditing);
  }

  /** "Cycle 5", or the days before the first recorded start. */
  const cycleTitle = item => {
    const number = cycleNumber(item.key, starts);
    return number ? `${t('Cycle')} ${number}` : t('Before the first cycle');
  };

  function drawHeading() {
    const year = month.slice(0, 4);
    const all = runs.length ? runs.at(-1).end + 1 : 0;
    const title = run ? cycleTitle(run) : `${capitalise(monthName(month))} ${year}`;
    $('.dc-back-month').textContent = monthName(month);
    $('.dc-back').setAttribute('aria-label', t('Back to the flower'));
    $('.dc-kicker').textContent = t('Temperature chart');
    $('.dc-title').textContent = title;
    if (run) {
      const first = columns[0].key;
      const last = columns[run.end - run.start].key;
      const dates = new Intl.DateTimeFormat(getLocale(), { day: 'numeric', month: 'long', year: 'numeric' }).formatRange(dateOf(first), dateOf(last));
      $('.dc-sub').textContent = `${dates} · ${t(`${run.end - run.start + 1} ${run.end === run.start ? 'day' : 'days'}`)}`;
    } else $('.dc-sub').textContent = '';
    const index = runs.indexOf(run);
    for (const button of root.querySelectorAll('.dc-cycle-step')) {
      const delta = Number(button.dataset.cycle);
      const neighbour = run && all ? runs[index + delta] : null;
      button.hidden = !neighbour;
      if (!neighbour) continue;
      const name = cycleTitle(neighbour);
      button.innerHTML = delta < 0 ? `<span aria-hidden="true">‹</span> ${escapeHtml(name)}` : `${escapeHtml(name)} <span aria-hidden="true">›</span>`;
      button.setAttribute('aria-label', `${t(delta < 0 ? 'Previous cycle' : 'Next cycle')}: ${name}`);
    }
    // The first cycle has nothing before it: a forgotten day before the map opens from here.
    const earlier = $('.dc-earlier');
    const before = run === runs[0] ? earlierDay(runs) : null;
    earlier.hidden = !before;
    if (before) {
      const date = new Intl.DateTimeFormat(getLocale(), { day: 'numeric', month: 'long' }).format(dateOf(before));
      earlier.innerHTML = `<span aria-hidden="true">+</span> ${escapeHtml(t('Earlier day'))}`;
      earlier.setAttribute('aria-label', `${t('Earlier day')}: ${date}`);
      earlier.title = date;
    }
    sheet.setAttribute('aria-label', `${t('Temperature chart')} · ${title}`);
    scroll.setAttribute('aria-label', t('Cycle chart'));
  }

  /** Steps to the cycle `delta` runs away, if there is one. */
  function stepCycle(delta) {
    const neighbour = run ? runs[runs.indexOf(run) + delta] : null;
    if (neighbour) onCycle(neighbour.key, { follow: true, month: cycleMonth(neighbour) });
  }

  /**
   * Opens the day before the map's first day. The chart notes that day as its cycle, so coming
   * back shows the first run, and the day too once something was written into it.
   */
  function openEarlierDay() {
    const key = earlierDay(runs);
    if (!key || tool) return;
    onCycle(key, { follow: false });
    getHost()?.navigate?.(key);
  }

  function readDay(key) {
    const column = columns.find(item => item.key === key);
    const entry = store.entries[key] ?? {};
    return { column, entry, facts: dayFacts(entry, column) };
  }

  function drawReadout() {
    const key = store.selectedKey;
    if (!key || !columns.some(column => column.key === key)) {
      readout.innerHTML = `<p class="dc-readout-empty">${escapeHtml(t('Select a day'))}</p>`;
      return;
    }
    const { column, entry, facts } = readDay(key);
    const date = dateOf(key);
    const cycleDay = cycleNumber(key, starts) == null ? null : column.cycleDay;
    const kicker = [new Intl.DateTimeFormat(getLocale(), { weekday: 'long' }).format(date), cycleDay == null ? '' : `${t('Cycle day')} ${cycleDay}`].filter(Boolean).join(' · ');
    const values = [];
    if (entry.temp != null) {
      values.push(`${formatTemp(entry.temp)} °C`);
      if (entry.measurementTime) values.push(entry.measurementTime);
      if (column.adjustedTemp != null) values.push(`${t('adjusted')} ${formatTemp(column.adjustedTemp)} °C`);
      if (entry.tempFactors) values.push(entry.tempFactors === 'other' && entry.tempFactorsOther ? entry.tempFactorsOther : t(TEMP_FACTORS[entry.tempFactors] ?? entry.tempFactors));
    } else values.push(t('No temperature'));
    readout.innerHTML = `
      <p class="dc-readout-kicker d-cap">${escapeHtml(kicker)}</p>
      <p class="dc-readout-date">${escapeHtml(new Intl.DateTimeFormat(getLocale(), { day: 'numeric', month: 'long' }).format(date))}</p>
      <p class="dc-readout-values">${values.map(value => `<span>${escapeHtml(value)}</span>`).join('<span class="dc-readout-sep" aria-hidden="true">·</span>')}</p>
      ${facts.length ? `<p class="dc-readout-facts">${escapeHtml(facts.join(' · '))}</p>` : ''}
      <p class="dc-readout-actions">
        <button type="button" class="dc-link" data-day="edit">${escapeHtml(t('Edit Day'))}</button>
        <button type="button" class="dc-link" data-day="petal">${escapeHtml(t('Open the petal'))}</button>
        <button type="button" class="dc-link" data-day="info">${escapeHtml(t('Day Info'))}</button>
      </p>
      ${toolStatus(key)}`;
  }

  /** What the keyboard is on in the cross-cell and coverline tools, for screen readers only. */
  function toolStatus(key) {
    let status = '';
    if (tool === 'cross' && cellTemp != null) {
      const crossed = (store.crossCellDraft?.[key] ?? []).some(temp => Math.abs(temp - cellTemp) < 0.001);
      status = `${formatTemp(cellTemp)} °C · ${t(crossed ? 'Crossed cell' : 'Cell not crossed')}`;
    } else if (tool === 'coverline') {
      const temp = getCycleCoverlineValues().horizontalTemp;
      if (temp != null) status = `${t('Coverline')} ${formatTemp(temp)} °C`;
    }
    return status ? `<p class="gs-sr-only">${escapeHtml(status)}</p>` : '';
  }

  function drawFoot() {
    const map = activeMapRecord();
    const summary = $('.dc-summary');
    const info = $('.dc-info');
    if (!map) { summary.innerHTML = ''; info.innerHTML = ''; return; }
    const start = run && starts.includes(run.key) ? run.key : null;
    if (start) {
      const manual = map.cycleSummaries?.[start] ?? {};
      const { maps, activeMapId } = store.getPersistentState();
      const result = calculateSummary(store.entries, start, manual, buildCycleHistory(maps, activeMapId));
      const rows = summaryRows(manual, result);
      summary.innerHTML = `
        <p class="dc-foot-kicker d-cap">${escapeHtml(`${t('Cycle')} ${cycleNumber(start, starts)}`)}</p>
        <h2 class="dc-foot-title">${escapeHtml(t('Cycle summary'))}</h2>
        <p class="dc-foot-note">${escapeHtml(t(`From ${start} · history ${result.available}/${result.count}${result.historyIncomplete ? ' · incomplete records' : ''}`))}</p>
        <dl class="dc-rows">${rows.map(([label, value]) => `<div><dt>${escapeHtml(t(label))}</dt><dd>${escapeHtml(t(value))}</dd></div>`).join('')}</dl>
        <button type="button" class="dc-link" data-foot="summary">${escapeHtml(t('Open cycle summary'))}</button>`;
    } else {
      summary.innerHTML = `<h2 class="dc-foot-title">${escapeHtml(t('Cycle summary'))}</h2><p class="dc-foot-note">${escapeHtml(t('Record menstruation to start a cycle'))}</p>`;
    }
    const rows = profileInfoRows(store.getActiveMapProfile()).filter(([, value]) => value);
    info.innerHTML = `
      <p class="dc-foot-kicker d-cap">${escapeHtml(map.name || t('Untitled map'))}</p>
      <h2 class="dc-foot-title">${escapeHtml(t('Map info'))}</h2>
      ${map.profileSnapshotLocked ? `<p class="dc-foot-note">${escapeHtml(t("Shared map: these are the author's details and measurement settings."))}</p>` : ''}
      <dl class="dc-rows">${rows.map(([label, value]) => `<div><dt>${escapeHtml(t(label))}</dt><dd>${escapeHtml(label === 'Measurement method' ? t(value) : value)}</dd></div>`).join('')}</dl>
      ${canEditActiveMapSettings() ? `<button type="button" class="dc-link" data-foot="settings">${escapeHtml(t('Edit map settings'))}</button>` : ''}`;
  }

  // The dock's words are a menu of actions: the one under the pointer or the keyboard focus sits
  // on a crimson swathe (garden/spring/underline.js), as on the title menu. Save and Done keep
  // their own blush brush, zoom its plain glyphs.
  let dockUnderlines = [];
  function underlineDock() {
    dockUnderlines.forEach(bound => bound.destroy());
    dockUnderlines = [...dock.querySelectorAll('.dc-tool, .dc-dock-cancel, .dc-dock-delete')].map((button, index) =>
      attachUnderline(button, { kind: 'label', color: 'var(--g-crimson, #da2149)', seed: index, className: 'dc-dock-ul' }, { mode: 'cursor' }));
  }

  function drawDock() {
    dock.setAttribute('aria-label', t('Tools'));
    // The dock is redrawn as a whole; a keyboard user inside it lands on the tool that just ended.
    const hadFocus = dock.contains(document.activeElement) || document.activeElement === document.body;
    if (tool) {
      const prompts = {
        coverline: coverEditing || hasCoverline() ? 'Drag a line or endpoint, then save or cancel.' : 'Tap the chart to place coverlines, then save or cancel.',
        markers: 'Tap a day on the chart to add or change its marker.',
        cross: 'Select cells directly in the temperature chart.',
      };
      const actions = tool === 'markers'
        ? [['cancel', 'Cancel'], ['done', 'Done']]
        : tool === 'coverline'
          ? [['cancel', 'Cancel'], ['delete', 'Delete'], ['save', 'Save']]
          : [['cancel', 'Cancel'], ['save', 'Save']];
      dock.innerHTML = `<p class="dc-prompt">${escapeHtml(t(prompts[tool]))}</p>${actions.map(([action, label]) => `<button type="button" class="dc-dock-btn dc-dock-${action}" data-act="${action}"${action === 'delete' && !hasCoverline() ? ' disabled' : ''}>${escapeHtml(t(label))}</button>`).join('')}`;
      dock.classList.add('is-prompt');
      dock.classList.remove('is-tight');
      underlineDock();
      return;
    }
    dock.classList.remove('is-prompt');
    const closed = activeMapRecord()?.status === 'closed';
    dock.innerHTML = `${TOOLS.map(([id, label, icon]) => `<button type="button" class="dc-tool" data-tool="${id}" aria-label="${escapeHtml(t(label))}">${interfaceIcon(icon)}<span class="dc-tool-label">${escapeHtml(t(label))}</span></button>`).join('<span class="dc-dock-dot" aria-hidden="true">·</span>')}
      <span class="dc-dock-break" aria-hidden="true"></span>
      <span class="dc-zoom">
        <button type="button" class="dc-zoom-btn" data-zoom="-1" aria-label="${escapeHtml(t('Zoom out'))}"${level === 0 ? ' disabled' : ''}>−</button>
        <span class="dc-zoom-label">${Math.round(ZOOM_LEVELS[level] * 100)} %</span>
        <button type="button" class="dc-zoom-btn" data-zoom="1" aria-label="${escapeHtml(t('Zoom in'))}"${level === ZOOM_LEVELS.length - 1 ? ' disabled' : ''}>+</button>
      </span>
      <button type="button" class="dc-save" data-act="save-map"${closed ? ' disabled' : ''}>${escapeHtml(t('Save Map'))}</button>`;
    underlineDock();
    fitDock();
    if (endedTool && hadFocus) dock.querySelector(`[data-tool="${endedTool}"]`)?.focus({ preventScroll: true });
    endedTool = null;
  }

  /**
   * On a narrow window the labelled dock can wrap to three rows (always at 320 px, in Czech even
   * at 390 px). Then it turns tight: the tools show their icons only (names stay as aria-labels)
   * and zoom with Save Map take the second row.
   */
  function fitDock() {
    dock.classList.remove('is-tight');
    if (view.innerWidth >= 760) return;
    const tops = [...dock.querySelectorAll('button')].map(button => button.offsetTop).sort((a, b) => a - b);
    const rows = tops.filter((top, index) => index === 0 || top - tops[index - 1] > 12).length;
    dock.classList.toggle('is-tight', rows > 2);
  }

  const hasCoverline = () => Object.keys(getCycleCoverlineValues()).length > 0;

  // ─── tools ───

  function persist() {
    try {
      store.save();
      return true;
    } catch {
      showMessage('Changes could not be saved. Please try again.');
      return false;
    }
  }

  function startTool(id) {
    cancelTool();
    endedTool = null;
    if (id === 'fertile') { openFertileRangeModal(); return; }
    tool = id;
    if (id === 'coverline') {
      coverDraft = structuredClone(store.coverlines);
      coverEditing = hasCoverline();
    }
    if (id === 'cross') store.beginCrossCellSelection();
    draw();
    dock.querySelector('button')?.focus({ preventScroll: true });
    revealPlot();
  }

  /** Brings the plot into view when a tool starts while it is scrolled away (the tools act on it). */
  function revealPlot() {
    const top = sheet.getBoundingClientRect().top;
    if (top >= 0 && top < view.innerHeight / 2) return;
    const smooth = !view.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    root.scrollTo?.({ top: Math.max(0, root.scrollTop + top - PLOT_REVEAL_OFFSET), behavior: smooth ? 'smooth' : 'auto' });
  }

  function endTool() {
    endedTool = tool;
    tool = null;
    coverDraft = null;
    coverEditing = false;
    cellTemp = null;
    toolRange = null;
    drag = null;
  }

  /** Cancels the active tool as its Cancel does. True when a tool was on. */
  function cancelTool() {
    if (!tool) return false;
    if (tool === 'coverline' && coverDraft) {
      // Leaving with nothing dragged writes nothing.
      const changed = JSON.stringify(store.coverlines) !== JSON.stringify(coverDraft);
      Object.keys(store.coverlines).forEach(key => delete store.coverlines[key]);
      Object.assign(store.coverlines, coverDraft);
      if (changed) persist();
    }
    if (tool === 'cross') store.cancelCrossCellSelection();
    endTool();
    if (shown) draw();
    return true;
  }

  function dockAction(action) {
    if (action === 'cancel') { cancelTool(); return; }
    if (action === 'done') { endTool(); draw(); return; }
    if (action === 'save-map') { saveActiveMap({ renderApp: () => getHost()?.render?.() }); return; }
    if (tool === 'coverline' && action === 'save') {
      if (!persist()) return;
      endTool();
      draw();
      return;
    }
    if (tool === 'coverline' && action === 'delete') {
      if (!clearCycleCoverlineValues() || !persist()) { draw(); return; }
      endTool();
      draw();
      showMessage('Coverline deleted.');
      return;
    }
    if (tool === 'cross' && action === 'save') {
      try {
        store.commitCrossCellSelection();
      } catch {
        showMessage('Changes could not be saved. Please try again.');
        draw();
        return;
      }
      endTool();
      draw();
      showMessage('Crossed cells saved.');
    }
  }

  // ─── zoom ───

  function zoomTo(next, anchorClientX = null) {
    const target = Math.max(0, Math.min(ZOOM_LEVELS.length - 1, next));
    if (target === level || !geometry) return;
    const box = scroll.getBoundingClientRect();
    const anchor = anchorClientX == null ? box.width / 2 : anchorClientX - box.left;
    const dayAt = (scroll.scrollLeft + anchor) / geometry.colWidth;
    const before = geometry.colWidth;
    level = target;
    draw();
    const ratio = before / geometry.colWidth;
    scroll.scrollLeft = Math.max(0, dayAt * geometry.colWidth - anchor);
    if (view.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    // The new drawing starts at the old scale around the anchor and settles: transform only.
    applyLayoutClass(sheet, 'dc-zoom', { '--dc-zoom-from': String(ratio), '--dc-zoom-origin': `${Math.round(dayAt * geometry.colWidth)}px` });
    sheet.classList.remove('is-zooming');
    void sheet.getBoundingClientRect();
    sheet.classList.add('is-zooming');
  }

  // ─── pointer on the sheet ───

  const pointOf = event => {
    const box = sheet.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };

  function setCursor(target, dragging = false) {
    sheet.classList.toggle('is-grab-h', target === 'horizontal');
    sheet.classList.toggle('is-grab-v', target === 'vertical');
    sheet.classList.toggle('is-resize-h', Boolean(target?.startsWith('horizontal-')));
    sheet.classList.toggle('is-resize-v', Boolean(target?.startsWith('vertical-')));
    sheet.classList.toggle('is-dragging', dragging);
  }

  function hover(x) {
    const rect = body.querySelector('.dc-hover');
    const column = geometry?.columnAt(x);
    if (!rect) return;
    rect.classList.toggle('is-on', Boolean(column) && column.key !== store.selectedKey);
    if (column) rect.setAttribute('x', String(column.index * geometry.colWidth));
  }

  function select(key, pointType = 'temp') {
    store.selectedKey = key;
    store.selectedPointType = pointType;
    draw();
  }

  sheet.addEventListener('pointerdown', event => {
    root.classList.remove('is-keys');
    if (event.button !== 0 || !geometry) return;
    suppressClick = false;
    const { x, y } = pointOf(event);
    const placing = tool === 'coverline' && !coverEditing;
    const target = !placing && (tool === null || tool === 'coverline') ? coverlineTarget(getCycleCoverlineValues(), geometry, x, y) : null;
    if (target) {
      event.preventDefault();
      if (tool !== 'coverline') {
        tool = 'coverline';
        coverDraft = structuredClone(store.coverlines);
      }
      coverEditing = true;
      draw();
      drag = { id: event.pointerId, target, x, y, moved: false, grab: grabOffset(target, getCycleCoverlineValues(), geometry, x, y) };
      sheet.setPointerCapture?.(event.pointerId);
      setCursor(target, true);
      return;
    }
    if (root.classList.contains('is-zoomed') && event.pointerType === 'mouse') {
      pan = { id: event.pointerId, startX: event.clientX, scroll: scroll.scrollLeft, moved: false };
    }
  });

  sheet.addEventListener('pointermove', event => {
    if (!geometry) return;
    const { x, y } = pointOf(event);
    if (drag?.id === event.pointerId) {
      event.preventDefault();
      if (Math.hypot(x - drag.x, y - drag.y) >= 3) drag.moved = true;
      if (!drag.moved) return;
      const values = dragValues(drag.target, geometry, x - drag.grab.dx, y - drag.grab.dy);
      if (values) { setCycleCoverlineValues(values); drawCoverOnly(); }
      return;
    }
    if (pan?.id === event.pointerId) {
      const dx = event.clientX - pan.startX;
      if (!pan.moved && Math.abs(dx) < PAN_THRESHOLD) return;
      if (!pan.moved) { pan.moved = true; sheet.setPointerCapture?.(event.pointerId); sheet.classList.add('is-panning'); }
      scroll.scrollLeft = pan.scroll - dx;
      return;
    }
    hover(x);
    setCursor(tool === null || (tool === 'coverline' && coverEditing) ? coverlineTarget(getCycleCoverlineValues(), geometry, x, y) : null);
  });

  const endPointer = event => {
    if (drag?.id === event.pointerId) {
      const moved = drag.moved;
      drag = null;
      sheet.releasePointerCapture?.(event.pointerId);
      setCursor(null);
      if (event.type === 'pointerup') suppressClick = true;
      if (moved) draw();
      return;
    }
    if (pan?.id === event.pointerId) {
      if (pan.moved) { suppressClick = true; sheet.releasePointerCapture?.(event.pointerId); }
      pan = null;
      sheet.classList.remove('is-panning');
    }
  };
  sheet.addEventListener('pointerup', endPointer);
  sheet.addEventListener('pointercancel', endPointer);
  sheet.addEventListener('pointerleave', () => { body.querySelector('.dc-hover')?.classList.remove('is-on'); });

  sheet.addEventListener('click', event => {
    if (suppressClick && event.detail !== 0) { suppressClick = false; return; }
    suppressClick = false;
    if (!geometry) return;
    const { x, y } = pointOf(event);
    const column = geometry.columnAt(x);
    if (tool === 'coverline') {
      if (coverEditing) return;
      const values = placeValues(geometry, x, y);
      if (!values) return;
      setCycleCoverlineValues(values);
      coverEditing = true;
      draw();
      return;
    }
    if (tool === 'cross') {
      const temp = geometry.cellTempAt(y);
      if (column && temp != null) { store.toggleCrossedCell(column.key, temp); draw(); }
      return;
    }
    if (!column) return;
    const hit = y < geometry.bottom ? pointAt(geometry, x, y) : null;
    select(hit?.key ?? column.key, hit?.type ?? 'temp');
    // Marker mode stays on: every chosen day opens its marker editor until Done.
    if (tool === 'markers') openMarkersModal();
  });

  sheet.addEventListener('dblclick', event => {
    if (tool || !geometry) return;
    const column = geometry.columnAt(pointOf(event).x);
    if (column) getHost()?.editDay?.();
  });

  scroll.addEventListener('wheel', event => {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    zoomTo(level + (event.deltaY < 0 ? 1 : -1), event.clientX);
  }, { passive: false });

  scroll.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || !columns.length) return;
    const command = chartKeyCommand(event.key, tool);
    if (!command) return;
    event.preventDefault();
    root.classList.add('is-keys');
    const index = Math.max(0, columns.findIndex(column => column.key === store.selectedKey));
    if (command.type === 'cycle') stepCycle(command.step);
    else if (command.type === 'edit') getHost()?.editDay?.();
    else if (command.type === 'markers') openMarkersModal();
    else if (command.type === 'day') {
      const next = command.move === 'first' ? 0 : command.move === 'last' ? columns.length - 1
        : Math.max(0, Math.min(columns.length - 1, index + command.move));
      select(columns[next].key);
      const left = next * geometry.colWidth;
      if (left < scroll.scrollLeft || left + geometry.colWidth > scroll.scrollLeft + scroll.clientWidth) {
        scroll.scrollLeft = Math.max(0, left - scroll.clientWidth / 2);
      }
    } else if (command.type === 'cell') {
      cellTemp = stepCellTemp(cellTemp, command.step, geometry.range);
      draw();
    } else if (command.type === 'toggle-cell') {
      store.toggleCrossedCell(store.selectedKey, cellTemp);
      draw();
    } else if (command.type === 'place-line') {
      const values = getCycleCoverlineValues();
      const temp = values.horizontalTemp ?? startCellTemp(columns[index].temp ?? null, geometry.range);
      setCycleCoverlineValues(keyPlaceCoverline(values, geometry, index, temp));
      coverEditing = true;
      draw();
    } else if (command.type === 'line') {
      const values = nudgeCoverline(getCycleCoverlineValues(), command.step, geometry.range);
      if (values) { setCycleCoverlineValues(values); draw(); }
    }
  });

  // ─── buttons ───

  root.addEventListener('click', event => {
    const control = event.target.closest?.('button, a');
    if (!control || !root.contains(control)) return;
    if (control.classList.contains('dc-back')) { event.preventDefault(); onUp(); return; }
    const { tool: toolId, act, zoom, day, foot, cycle: step, earlier } = control.dataset;
    if (step) stepCycle(Number(step));
    else if (earlier) openEarlierDay();
    else if (toolId) startTool(toolId);
    else if (act) dockAction(act);
    else if (zoom) zoomTo(level + Number(zoom));
    else if (day === 'edit') getHost()?.editDay?.();
    else if (day === 'info') openDayInfoModal(buildColumns());
    else if (day === 'petal' && store.selectedKey) {
      getHost()?.navigate?.(petalRoute(store.selectedKey));
    } else if (foot === 'summary') {
      openCycleSummary(control);
      // The summary editor saves into the map; redraw this page when it closes.
      document.querySelector('dialog.cycle-summary-dialog')?.addEventListener('close', () => draw(), { once: true });
    } else if (foot === 'settings') openMapSettingsDialog();
  });

  let petalRoute = () => null;

  // Past the heading the page slides under the top bar: a paper veil keeps the bar readable.
  root.addEventListener('scroll', () => root.classList.toggle('is-scrolled', root.scrollTop > 24), { passive: true });
  // Window and language listeners go with the scene (destroy): each chart visit builds a new one.
  const listening = new AbortController();
  const { signal } = listening;
  view.addEventListener('resize', () => { if (shown) { draw(); } }, { signal });
  const stopLanguage = onLanguageChange(() => { if (shown) { draw(); } });

  return {
    /**
     * Shows the chart of map `mapId`: the cycle starting on `cycle`, or without it the cycle
     * `month` ("YYYY-MM") opens. `routeOf(key)` gives the route of a day's petal. Another cycle
     * or map starts fitted; the selected day stays when the cycle holds it, else today or day 1.
     */
    show({ mapId: id, month: next, cycle: wanted = null, routeOf = null }) {
      if (routeOf) petalRoute = routeOf;
      const before = run?.key ?? null;
      const entering = !shown;
      const mapChanged = id !== mapId;
      mapId = id;
      month = next;
      cycle = wanted;
      pickColumns();
      const changed = mapChanged || entering || (run?.key ?? null) !== before;
      if (changed) { level = 0; if (tool) cancelTool(); }
      if (!columns.some(column => column.key === store.selectedKey)) {
        const today = formatDateKey(new Date());
        store.selectedKey = columns.some(column => column.key === today) ? today : columns[0]?.key ?? null;
      }
      shown = true;
      root.hidden = false;
      if (entering) {
        root.classList.remove('is-entering');
        void root.getBoundingClientRect();
        root.classList.add('is-entering');
        view.clearTimeout(enterTimer);
        enterTimer = view.setTimeout(() => root.classList.remove('is-entering'), ENTER_MS);
        root.scrollTop = 0;
      }
      draw({ picked: true });
      if (changed) scroll.scrollLeft = 0;
      // The month picked a cycle: note it, so a day opened from here comes back to the same one.
      // A day before the map (see openEarlierDay) stays noted: once written it opens its own run.
      if (run && run.key !== wanted && !(wanted && wanted < run.key)) queueMicrotask(() => onCycle(run.key, { follow: false }));
    },
    /** Leaves the scene: an open tool is cancelled. */
    hide() {
      if (!shown) return;
      cancelTool();
      shown = false;
      root.hidden = true;
      root.classList.remove('is-entering');
    },
    /** Leaves for good: hides and lets go of the window and the language. */
    destroy() {
      this.hide();
      view.clearTimeout(enterTimer);
      listening.abort();
      stopLanguage();
    },
    cancelTool,
    get tool() { return tool; },
    get shown() { return shown; },
    /** For tests and the scene stage: redraws from the store. */
    refresh: draw,
  };
}
