import { setText } from './i18n.js';
import { setChartWidth } from './ui/layout-classes.js';
import { initializeFieldErrors } from './ui/field-errors.js';
import { setupReleaseNotes } from './ui/release-notes.js';
import { setupHeaderLookSwitch, switchLook } from './ui/look-switch.js';
import { preloadUiVariant, setUiVariant } from './ui-variant.js';
import { notifyShell, provideShellHost, shellCoversStage } from './ui/variant-bridge.js';
// Application bootstrap and top-level active-map rendering.

import { DATA_REPLACED_EVENT, store } from "./store.js";
import { DATA_REPAIRED_EVENT, DATA_REPAIRED_MESSAGE } from "./storage/cloud-storage-adapter.js";
import { buildColumns } from "./domain.js";
import { createRouter } from "./router.js";
import { createChartInteractions } from "./active-map/chart-interactions.js";
import { initializeActiveMapControls } from "./active-map/bindings.js";
import { createMobileMap } from "./active-map/mobile-map.js";
import { configureModalNavigation, hideAllModals } from "./ui/modal-shared.js";
import {
  openActionModal,
  openModal,
  openBleedingModal,
  openMucusModal,
  openCervixModal,
  openOtherModal,
  openFertileRangeModal,
  openDayInfoModal,
  openMarkersModal,
  renderCalendar,
  renderMapRows,
  renderMonth,
  renderProfileInfo,
  renderTempScale,
  showMessage,
} from "./ui.js";
import { LAYOUT, chartWidth, columnX, columnCenterX, formatDateKey, getCalendarFocusDate, getElementById } from "./core.js";

const ZOOM_BASE = 50;
const PERCENT_SCALE = 100;

export let currentColumns = [];
let router = null;
let displayedMapId = null;

export function selectColumn(key, pointType = "temp") {
  store.selectedKey = key;
  store.selectedPointType = pointType;
  render();
  // Marker mode stays active; each selected day opens its marker editor.
  if (store.markerSelectionMode) openMarkersModal();
}

export function hoverColumn(key) {
  store.hoveredKey = key;
  chartInteractions.render();
}

export function clearHover() {
  store.hoveredKey = null;
  chartInteractions.render();
}

const chartInteractions = createChartInteractions({
  getColumns: () => currentColumns,
  renderApp: () => render(),
  selectColumn,
  showMessage,
  onToolCancel: () => mobileMap.returnToTools(),
  onToolEnd: () => mobileMap.discardToolOrigin(),
});

const mobileMap = createMobileMap({ render, getColumns: () => currentColumns, interactions: chartInteractions });

function renderActiveMapMeta() {
  const activeMap = store.getActiveMap();
  const name = getElementById("activeMapName");
  const status = getElementById("activeMapStatusPill");
  const save = getElementById("saveActiveMapBtn");
  if (!name || !status || !save) return;
  if (!activeMap) {
    setText(name, "No active map");
    status.classList.add("hidden");
    save.disabled = true;
    return;
  }
  if (activeMap.name) {
    name.removeAttribute("data-i18n");
    name.textContent = activeMap.name;
  } else setText(name, "Untitled map");
  setText(status, activeMap.status === "closed" ? "Closed" : "Open");
  status.classList.remove("hidden", "map-pill-closed");
  status.classList.toggle("map-pill-closed", activeMap.status === "closed");
  save.disabled = activeMap.status === "closed";
}

// A month change (arrows or calendar swipe) redraws the month label and grid only.
function renderMonthView() {
  renderMonth();
  renderCalendar(selectColumn);
}

export function render() {
  // The Variant D frame first, so a view's panels are visible before they are drawn.
  notifyShell();
  mobileMap.prepare();
  currentColumns = buildColumns();
  // The D flower hides the classic calendar, rows, chart and sidebar; they are drawn when shown again.
  if (shellCoversStage()) return;
  renderProfileInfo();
  renderActiveMapMeta();
  renderMonth();
  renderCalendar(selectColumn);
  renderTempScale();
  renderMapRows(currentColumns, selectColumn, hoverColumn, clearHover);
  chartInteractions.render();
  mobileMap.update();
}

function renderZoomLabel() {
  getElementById("zoomLabel").innerText = `${Math.round((LAYOUT.columnWidth / ZOOM_BASE) * PERCENT_SCALE)}%`;
}

// Zoom changes geometry only. Keep row nodes, calendar and summary intact.
function renderZoom() {
  mobileMap.prepare();
  currentColumns.forEach((column, index) => {
    column.x = columnX(index);
    column.centerX = columnCenterX(index);
  });
  setChartWidth(getElementById("dayNumbers"), chartWidth(currentColumns));
  renderTempScale();
  chartInteractions.render();
  mobileMap.update();
  renderZoomLabel();
}

function showStandaloneScreen() {
  chartInteractions.deactivate();
  hideAllModals();
  getElementById("screenRoot")?.classList.remove("hidden");
  getElementById("activeMapScreen")?.classList.add("hidden");
  mobileMap.prepare();
}

function openActiveMapScreen() {
  initializeActiveMapControls({
    chartInteractions,
    mobileMap,
    getColumns: () => currentColumns,
    render,
    renderMonthView,
    renderZoom,
    renderZoomLabel,
  });
  // Returning from a marker editor keeps marker mode on the same, already visible map.
  const resumeMarkers = store.markerSelectionMode && displayedMapId === store.getActiveMapId()
    && !getElementById("activeMapScreen")?.classList.contains("hidden");
  if (!resumeMarkers) chartInteractions.deactivate();
  hideAllModals();
  if (displayedMapId !== store.getActiveMapId() || getElementById("activeMapScreen")?.classList.contains("hidden")) {
    const focusDate = getCalendarFocusDate(store.entries);
    if (!store.selectedKey) store.selectedKey = formatDateKey(focusDate);
    store.month = focusDate.getMonth();
    store.year = focusDate.getFullYear();
    mobileMap.showCalendarOnEntry();
  }
  displayedMapId = store.getActiveMapId();
  getElementById("screenRoot")?.classList.add("hidden");
  getElementById("activeMapScreen")?.classList.remove("hidden");
  mobileMap.init();
  render();
  renderZoomLabel();
  if (resumeMarkers) chartInteractions.resumeMarkerPlacement();
}

function bindNavigation() {
  [
    ["navMenuBtn", "menu"],
    ["navProfileBtn", "my-profile"],
    ["navMapsBtn", "my-maps"],
    ["navCreateMapBtn", "create-map"],
    ["navActiveMapBtn", "active-map"],
  ].forEach(([id, screen]) => {
    const button = getElementById(id);
    if (button) button.onclick = () => router?.navigate(screen);
  });
}

export function startApplication(auth) {
  if (router) return;
  initializeFieldErrors();
  // Another device's data reached the store (store.adoptExternalState): redraw the open map.
  // Other screens show it the next time they open; open editors keep what is being typed.
  window.addEventListener(DATA_REPLACED_EVENT, () => {
    if (!getElementById("activeMapScreen")?.classList.contains("hidden")) render();
  });
  // The new look shows this in its own toast (garden/index.js).
  window.addEventListener(DATA_REPAIRED_EVENT, () => {
    if (!document.documentElement.classList.contains("d-active")) showMessage(DATA_REPAIRED_MESSAGE, 15000);
  });
  router = createRouter({
    root: getElementById("screenRoot"),
    auth,
    showStandaloneScreen,
    openActiveMap: openActiveMapScreen,
    preferActiveMapOnResume: mobileMap.isMobile,
    openMapPage: page => {
      const pages = {
        "edit-day": openActionModal,
        temperature: () => openModal(currentColumns),
        bleeding: openBleedingModal,
        mucus: openMucusModal,
        cervix: openCervixModal,
        other: openOtherModal,
        markers: openMarkersModal,
        "fertile-range": openFertileRangeModal,
        "day-info": () => openDayInfoModal(currentColumns),
      };
      pages[page]?.();
    },
    showMessage,
    onRoute: notifyShell,
  });
  provideShellHost({
    navigate: (route, options) => router.navigate(route, options),
    currentRoute: () => router.currentRoute,
    render: () => render(),
    editDay: () => openActionModal(),
    back: () => router.back(),
    // A shell that leaves (D → classic) asks the app to draw the current screen again.
    refresh: () => router.start(),
    mapFiles: router.mapFiles,
  });
  bindNavigation();
  configureModalNavigation(router);
  router.start();
  // The way to the new look on every classic screen: the header, and the release notes' picture.
  const toNewLook = button => switchLook(() => setUiVariant('d'), { from: button });
  setupHeaderLookSwitch(getElementById('trackerApp'), { onSwitch: toNewLook, onPreload: preloadUiVariant });
  setupReleaseNotes(getElementById('trackerApp'), { onNewLook: toNewLook });
}
