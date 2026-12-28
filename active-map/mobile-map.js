import { EXPORT_FIELDS, EXPORT_LABELS, observationText } from '../export-data.js';
import { setText, setDateText, setMonthPeriod } from '../i18n.js';
import { store } from "../store.js";
import { openCycleSummary } from "../ui/cycle-summary.js";
import { openProfileInfo } from "../ui/profile-info-modal.js";
import { cycleStarts } from "../cycle-model.js";
import { buildColumns } from '../domain.js';
import { DEFAULT_LAYOUT, LAYOUT, PHONE_LAYOUT_QUERY, TEMP_FACTORS, chartY, formatDateKey, formatTemp, getAdjustedTemp, parseDateKey, getElementById, syncCSSVariables } from "../core.js";
import { makeSheetDialog } from "../ui/sheet-dialog.js";
import { applyLayoutClass } from '../ui/layout-classes.js';
import { ZOOM_MIN, ZOOM_MAX, clampZoom } from './map-gestures.js';
import { slideIn } from './tab-slide.js';
import { shellCoversStage } from '../ui/variant-bridge.js';

const MOBILE_AXIS_WIDTH = 48;
const CHART_BORDER_WIDTH = 2;
const MIN_READABLE_COLUMN_WIDTH = 32;
const MAX_READABLE_COLUMN_WIDTH = 56;
const INITIAL_CHART_HEIGHT = 340;
const MIN_EXPANDED_CHART_HEIGHT = 240;
const EXPANDED_CHART_RESERVED_HEIGHT = 120;
const MIN_CHART_HEIGHT = 320;
const MAX_CHART_HEIGHT = 560;
// Room below the plot for the floating navigation and the "Show observations" toggle, so neither is hidden at rest.
const CHART_RESERVED_HEIGHT = 185;
const SCREEN_HORIZONTAL_PADDING = 16;
const PLOT_EXTRA_HEIGHT = 30;
const MIN_LABEL_SPACING = 28;
const TOOL_MIN_COLUMN_WIDTH = 28;
const TOOL_SCROLL_LEFT_PADDING = 70;
const TOOL_SCROLL_TOP_PADDING = 28;
const DEFAULT_TOOL_TEMPERATURE = 36.7;
const MOBILE_ZOOM_FACTOR = 1.35;
const DESKTOP_ZOOM_STEP = 8;

export function fittedColumnWidth(viewportWidth, count, axisWidth = MOBILE_AXIS_WIDTH) {
  return Math.max(1, viewportWidth - axisWidth - CHART_BORDER_WIDTH) / Math.max(1, count);
}

export function readableColumnWidth(viewportWidth, count) {
  return Math.min(MAX_READABLE_COLUMN_WIDTH, Math.max(MIN_READABLE_COLUMN_WIDTH, fittedColumnWidth(viewportWidth, count)));
}

export function createMobileMap({ render, getColumns, interactions }) {
  const media = window.matchMedia(PHONE_LAYOUT_QUERY);
  const views = new Map();
  let ready = false;
  let desktopWidth = LAYOUT.columnWidth;
  let fitWidth = DEFAULT_LAYOUT.columnWidth;
  let fitHeight = INITIAL_CHART_HEIGHT;
  let renderFrame = null;
  let toastHome;
  let rowsHome;
  let toolsView = null;
  let toolOrigin = null;
  const active = () => media.matches && !getElementById("activeMapScreen")?.classList.contains("hidden");
  const view = () => {
    const id = store.getActiveMapId();
    if (!views.has(id)) views.set(id, { tab: "calendar", zoom: null, left: null, top: null });
    return views.get(id);
  };
  // Under the garden's stage the classic panels are not drawn (app.js render), and its render
  // would refresh the stage: a dock resize while the garden shows needs nothing.
  const schedule = () => {
    if (renderFrame !== null || !active() || shellCoversStage()) return;
    renderFrame = requestAnimationFrame(() => { renderFrame = null; render(); });
  };
  function switchTab(tab) {
    const scroll = document.querySelector(".map-scroll");
    if (view().tab === "graph") {
      view().left = scroll.scrollLeft;
      view().top = scroll.scrollTop;
    }
    const changed = view().tab !== tab;
    view().tab = tab;
    if (tab === "calendar" && store.selectedKey) {
      const date = parseDateKey(store.selectedKey);
      store.month = date.getMonth();
      store.year = date.getFullYear();
    }
    render();
    if (changed) {
      slideIn({
        direction: tab === "graph" ? 1 : -1,
        element: document.querySelector(tab === "graph" ? "#activeMapScreen > .chart-card" : "#activeMapScreen > .layout"),
        reducedMotion: () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      });
    }
    if (tab === "graph") {
      const firstVisit = view().left === null;
      scroll.scrollLeft = view().left ?? 0;
      scroll.scrollTop = view().top ?? 0;
      revealSelectedDay(scroll, { centerTemperature: firstVisit });
    }
  }
  // Brings the selected day into view: on the first graph visit, or when another day
  // was picked in the calendar outside the remembered scroll position.
  function revealSelectedDay(scroll, { centerTemperature = false } = {}) {
    const index = getColumns().findIndex(column => column.key === store.selectedKey);
    if (index < 0) return;
    const left = index * LAYOUT.columnWidth;
    const visibleWidth = scroll.clientWidth - LAYOUT.sideLabelWidth;
    const visible = left >= scroll.scrollLeft && left + LAYOUT.columnWidth <= scroll.scrollLeft + visibleWidth;
    if (!visible) scroll.scrollLeft = Math.max(0, left - TOOL_SCROLL_LEFT_PADDING);
    if (centerTemperature) {
      const temperature = store.entries[store.selectedKey]?.temp ?? DEFAULT_TOOL_TEMPERATURE;
      scroll.scrollTop = Math.max(0, chartY(temperature) - fitHeight / 2 + TOOL_SCROLL_TOP_PADDING);
    }
  }
  function feedback() {
    const toast = getElementById("toast");
    const persistent = active() && toast?.classList.contains("persistent-toast")
      && toast.classList.contains("show") && Boolean(toast.textContent.trim());
    getElementById("mobileMapActions")?.classList.toggle("hidden", persistent);
    getElementById("mobileCancelToolBtn")?.classList.toggle("hidden", !persistent || toast?.classList.contains("action-toast"));
  }
  function setChartExpanded(expanded) {
    getElementById("activeMapScreen").classList.toggle("mobile-chart-expanded", expanded);
    const button = getElementById("mobileExpandBtn");
    button.setAttribute("aria-pressed", String(expanded));
    setText(button, expanded ? "Close full screen" : "Expand chart");
  }
  function openTools() {
    if (!active()) return;
    const list = getElementById("mobileToolsList");
    if (list.open) return;
    const currentView = { ...view() };
    if (currentView.tab === "graph") {
      const scroll = document.querySelector(".map-scroll");
      currentView.left = scroll.scrollLeft;
      currentView.top = scroll.scrollTop;
    }
    toolsView = {
      mapId: store.getActiveMapId(),
      view: currentView,
      year: store.year,
      month: store.month,
      pageTop: window.scrollY,
      expanded: getElementById("activeMapScreen").classList.contains("mobile-chart-expanded"),
    };
    list.showModal();
    getElementById("mobileTools").setAttribute("aria-expanded", "true");
  }
  function discardToolOrigin() {
    toolOrigin = null;
  }
  function returnToTools(origin = toolOrigin) {
    discardToolOrigin();
    if (!active()) return;
    if (origin && origin.mapId === store.getActiveMapId()) {
      Object.assign(view(), origin.view);
      store.year = origin.year;
      store.month = origin.month;
      setChartExpanded(origin.expanded);
      render();
      if (origin.view.tab === "graph") {
        const scroll = document.querySelector(".map-scroll");
        scroll.scrollLeft = origin.view.left;
        scroll.scrollTop = origin.view.top;
      }
      window.scrollTo({ top: origin.pageTop, behavior: "instant" });
    }
    openTools();
  }
  return {
    active,
    isMobile: () => media.matches,
    discardToolOrigin,
    returnToTools,
    showCalendarOnEntry() {
      if (!media.matches) return;
      view().tab = "calendar";
      setChartExpanded(false);
    },
    init() {
      if (ready) return;
      ready = true;
      toastHome = document.createComment("Desktop notifications");
      getElementById("toast").before(toastHome);
      rowsHome = document.createComment('Desktop observations');
      getElementById('mapRows').before(rowsHome);
      const chartScroll = document.querySelector('.map-scroll');
      const tableScroll = getElementById('mobileObservationScroll');
      let scrollSource = null, scrollFrame = null;
      [[chartScroll, tableScroll], [tableScroll, chartScroll]].forEach(([source, target]) => {
        source.addEventListener('scroll', () => {
          if (!active() || (scrollSource && scrollSource !== source)) return;
          scrollSource = source;
          target.scrollLeft = source.scrollLeft;
          if (scrollFrame !== null) cancelAnimationFrame(scrollFrame);
          scrollFrame = requestAnimationFrame(() => { scrollSource = null; scrollFrame = null; });
        }, { passive: true });
      });
      getElementById("mobileSaveBtn").onclick = () => getElementById("saveActiveMapBtn").click();
      getElementById("mobileDayBtn").onclick = () => getElementById("editBtn").click();
      const toolsList = getElementById("mobileToolsList");
      makeSheetDialog(toolsList, ":scope > header");
      getElementById("mobileTools").onclick = openTools;
      getElementById("mobileCloseToolsBtn").onclick = () => toolsList.close();
      toolsList.addEventListener("close", () => getElementById("mobileTools").setAttribute("aria-expanded", String(toolsList.open)));
      getElementById("mobileExpandBtn").onclick = () => {
        setChartExpanded(!getElementById("activeMapScreen").classList.contains("mobile-chart-expanded"));
        render();
      };
      getElementById("mobileGraphTab").onclick = () => switchTab("graph");
      getElementById("mobileCalendarTab").onclick = () => switchTab("calendar");
      getElementById("mobileProfileBtn").onclick = () => openProfileInfo(getElementById("mobileProfileBtn"));
      getElementById("mobileSummaryBtn").onclick = () => openCycleSummary(getElementById("mobileSummaryBtn"));
      const tabs = [getElementById("mobileCalendarTab"), getElementById("mobileGraphTab")];
      tabs.forEach((tab, index) => tab.onkeydown = event => {
        if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
        event.preventDefault();
        tabs[1 - index].click(); tabs[1 - index].focus();
      });
      getElementById("mobileObservationsBtn").onclick = () => {
        const expanded = getElementById("activeMapScreen").classList.toggle("mobile-observations");
        getElementById("mobileObservationsBtn").setAttribute("aria-expanded", String(expanded));
        setText(getElementById("mobileObservationsBtn"), expanded ? "Hide observations" : "Show observations");
        getElementById('mobileObservationPanel').hidden = !expanded;
        if (expanded) {
          tableScroll.scrollLeft = chartScroll.scrollLeft;
          getElementById('mobileObservationsBtn').scrollIntoView({ block: 'start', behavior: 'auto' });
        }
      };
      document.querySelectorAll("[data-mobile-tool]").forEach(button => {
        button.onclick = () => {
          toolsList.close();
          getElementById("mobileTools").setAttribute("aria-expanded", "false");
          const id = button.dataset.mobileTool;
          if (id !== "fertileRangeActionBtn") {
            toolOrigin = toolsView;
            switchTab("graph");
            view().zoom = Math.max(view().zoom, TOOL_MIN_COLUMN_WIDTH / fitWidth);
            render();
            const index = getColumns().findIndex(column => column.key === store.selectedKey);
            chartScroll.scrollLeft = Math.max(0, index * LAYOUT.columnWidth - TOOL_SCROLL_LEFT_PADDING);
            chartScroll.scrollTop = Math.max(0, chartY(store.entries[store.selectedKey]?.temp ?? DEFAULT_TOOL_TEMPERATURE) - fitHeight / 2 + TOOL_SCROLL_TOP_PADDING);
          }
          getElementById(id).click();
        };
      });
      getElementById("mobileCancelToolBtn").onclick = () => {
        const origin = toolOrigin;
        interactions.deactivate();
        render();
        returnToTools(origin);
      };
      new MutationObserver(feedback).observe(getElementById("mobileToolFeedback"), { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] });
      new ResizeObserver(schedule).observe(getElementById("mobileMapDock"));
      window.addEventListener("resize", schedule);
      media.addEventListener("change", () => {
        if (media.matches) desktopWidth = LAYOUT.columnWidth;
        else {
          LAYOUT.columnWidth = desktopWidth;
          LAYOUT.chartHeight = DEFAULT_LAYOUT.chartHeight;
          LAYOUT.sideLabelWidth = DEFAULT_LAYOUT.sideLabelWidth;
          LAYOUT.tempScaleWidth = DEFAULT_LAYOUT.tempScaleWidth;
          syncCSSVariables();
        }
        render();
      });
    },
    prepare() {
      if (!ready) return;
      const rows = getElementById('mapRows');
      if (media.matches) {
        if (rows.parentElement !== getElementById('mobileObservationGrid')) getElementById('mobileObservationGrid').append(rows);
      } else if (rows.parentElement !== rowsHome.parentElement) rowsHome.after(rows);
      document.body.classList.toggle("mobile-map-active", active());
      const toast = getElementById("toast");
      if (active()) {
        if (toast.parentElement !== getElementById("mobileToolFeedback")) getElementById("mobileToolFeedback").append(toast);
        const screen = getElementById("activeMapScreen");
        const state = view();
        screen.classList.toggle("mobile-calendar-view", state.tab === "calendar");
        getElementById("mobileGraphTab").setAttribute("aria-selected", String(state.tab === "graph"));
        getElementById("mobileCalendarTab").setAttribute("aria-selected", String(state.tab === "calendar"));
        getElementById("mobileGraphTab").tabIndex = state.tab === "graph" ? 0 : -1;
        getElementById("mobileCalendarTab").tabIndex = state.tab === "calendar" ? 0 : -1;
        // Keep the plot readable; the page scrolls to records and tools below it.
        if (state.tab === "graph") {
          const top = document.querySelector(".cycle-map").getBoundingClientRect().top + window.scrollY;
          fitHeight = screen.classList.contains('mobile-chart-expanded')
            ? Math.max(MIN_EXPANDED_CHART_HEIGHT, window.innerHeight - EXPANDED_CHART_RESERVED_HEIGHT)
            : Math.max(MIN_CHART_HEIGHT, Math.min(MAX_CHART_HEIGHT, window.innerHeight - top - CHART_RESERVED_HEIGHT));
        }
        const count = buildColumns().length;
        const viewportWidth = screen.clientWidth - SCREEN_HORIZONTAL_PADDING;
        fitWidth = fittedColumnWidth(viewportWidth, count);
        if (state.zoom === null) state.zoom = readableColumnWidth(viewportWidth, count) / fitWidth;
        LAYOUT.sideLabelWidth = 0;
        LAYOUT.tempScaleWidth = MOBILE_AXIS_WIDTH;
        LAYOUT.columnWidth = fitWidth * state.zoom;
        LAYOUT.chartHeight = fitHeight;
        applyLayoutClass(screen, 'mobile-plot', { '--mobile-plot-height': fitHeight + PLOT_EXTRA_HEIGHT });
        screen.classList.toggle("mobile-map-overview", LAYOUT.columnWidth < ZOOM_MIN);
        if (!store.selectedKey) store.selectedKey = Object.keys(store.entries).sort().at(-1) || formatDateKey(new Date());
      } else if (toastHome && toast.parentElement === getElementById("mobileToolFeedback")) {
        toastHome.after(toast);
      }
      syncCSSVariables();
    },
    update() {
      if (!active()) return;
      setMonthPeriod(getElementById('mobileObservationPeriod'), getColumns().map(column => column.key));
      const mapName = getElementById("mobileMapName");
      if (store.getActiveMap()?.name) {
        mapName.removeAttribute("data-i18n");
        mapName.textContent = store.getActiveMap().name;
      } else setText(mapName, "Active map");
      getElementById("mobileSummaryBtn").disabled = cycleStarts(store.entries).length === 0;
      getElementById("mobileSummaryBtn").setAttribute("data-i18n-title", getElementById("mobileSummaryBtn").disabled ? "Record menstruation to start a cycle" : "Open cycle summary");
      getElementById("mobileSaveBtn").disabled = getElementById("saveActiveMapBtn").disabled;
      const key = store.selectedKey;
      if (key) {
        getElementById("mobileSelectedDate").removeAttribute("data-i18n");
        setDateText(getElementById("mobileSelectedDate"), parseDateKey(key), "short");
      } else {
        getElementById("mobileSelectedDate").removeAttribute("data-i18n-date");
        setText(getElementById("mobileSelectedDate"), "Select a day");
      }
      const column = getColumns().find(item => item.key === key);
      setText(getElementById("mobileSelectedCycle"), column?.cycleDay ? `Cycle day ${column.cycleDay}` : "");
      const temp = store.entries[key]?.temp;
      const selectedTemp = getElementById("mobileSelectedTemp");
      setText(selectedTemp, temp == null ? "No temperature" : `${formatTemp(temp)} °C`);
      selectedTemp.classList.toggle('is-empty', temp == null);
      const entry = store.entries[key];
      const factor = getElementById('mobileSelectedFactor');
      if (factor) {
        const custom = entry?.tempFactors === 'other' ? entry.tempFactorsOther?.trim() : '';
        factor.classList.toggle('hidden', !entry?.tempFactors);
        if (custom) { factor.removeAttribute('data-i18n'); factor.textContent = custom; }
        else setText(factor, TEMP_FACTORS[entry?.tempFactors] || '');
      }
      const details = getElementById("mobileDayDetails");
      const list = getElementById("mobileDayDetailsList");
      if (details.dataset.day !== key) {
        details.open = false;
        details.dataset.day = key || "";
      }
      const observations = EXPORT_FIELDS.flatMap((field, index) => {
        const value = entry?.[field];
        if (value == null || value === "" || (Array.isArray(value) && !value.length)) return [];
        const text = observationText(field, value);
        if (!text || text === "—") return [];
        const label = document.createElement("dt");
        const description = document.createElement("dd");
        setText(label, EXPORT_LABELS[index]);
        const adjusted = field === "temp" ? getAdjustedTemp(value, entry.measurementTime, store.getActiveMapProfile().usualMeasurementTime) : null;
        if (adjusted == null) description.textContent = text;
        else setText(description, `${text} (adjusted ${formatTemp(adjusted)} °C)`);
        return [label, description];
      });
      details.hidden = !observations.length;
      list.replaceChildren(...observations);
      getElementById("mobileDayBtn").disabled = !key;
      const labelInterval = Math.ceil(MIN_LABEL_SPACING / LAYOUT.columnWidth);
      [...getElementById("dayNumbers").children].forEach((cell, index) => {
        cell.classList.toggle('is-crowded-label', Boolean(index % labelInterval));
      });
      const tableDays = getElementById('mobileObservationDays');
      tableDays.replaceChildren(...[...getElementById('dayNumbers').children].map((cell, index) => {
        const day = document.createElement('button');
        day.type = 'button'; day.className = cell.className;
        day.textContent = cell.textContent;
        day.setAttribute('aria-label', getColumns()[index].key);
        day.onclick = () => getElementById('dayNumbers').children[index]?.click();
        return day;
      }));
      feedback();
    },
    clampWidth(width) { return active() ? Math.max(fitWidth, Math.min(Math.max(ZOOM_MAX, fitWidth), width)) : clampZoom(width); },
    setWidth(width) {
      if (active()) view().zoom = width / fitWidth; // callers clamp; a pinch may stretch past the limit while held
      else { desktopWidth = width; LAYOUT.columnWidth = width; }
    },
    zoomStep(direction, width = LAYOUT.columnWidth) {
      return active() ? width * (direction > 0 ? MOBILE_ZOOM_FACTOR : 1 / MOBILE_ZOOM_FACTOR) : width + direction * DESKTOP_ZOOM_STEP;
    },
  };
}
