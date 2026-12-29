import { setText } from '../i18n.js';
import { store } from "../store.js";
import { clearCycleCoverlineValues } from "../domain.js";
import {
  coverlineGrabOffset,
  getCoverlineDragTarget,
  handleCanvasClick,
  renderChart,
  renderedPixelRatio,
  updateCoverlineDrag,
} from "../chart.js";
import { chartPointY, pixelXToColumnKey, pixelYToChartCellTemp, getElementById } from "../core.js";

const POINT_HIT_RADIUS = 18;

export function canvasPointerPosition(event, canvas) {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const dpr = renderedPixelRatio(canvas);
  return {
    x: (event.clientX - rect.left) * (canvas.width / dpr / rect.width),
    y: (event.clientY - rect.top) * (canvas.height / dpr / rect.height),
  };
}

export function pixelToPointColumnHit(x, y, columns) {
  let closest = null;
  let minimumDistance = POINT_HIT_RADIUS;
  columns.forEach(column => {
    [[column.temp, "temp"], [column.adjustedTemp, "adjusted"]].forEach(([temp, type]) => {
      if (temp == null) return;
      const distance = Math.hypot(x - column.centerX, y - chartPointY(temp));
      if (distance < minimumDistance) {
        minimumDistance = distance;
        closest = { key: column.key, type };
      }
    });
  });
  return closest;
}

export function createChartInteractions({ getColumns, renderApp, selectColumn, showMessage, onToolCancel, onToolEnd }) {
  let activeDrag = null;
  let coverlineSelected = false;
  let suppressNextClick = false;
  let hintFrame = null;
  let coverlineDraft = null;

  function beginCoverlineEdit() {
    coverlineDraft ??= { target: store.coverlines, values: structuredClone(store.coverlines) };
  }

  function finishCoverlineEdit(cancel = false) {
    if (cancel && coverlineDraft) {
      Object.keys(coverlineDraft.target).forEach(key => delete coverlineDraft.target[key]);
      Object.assign(coverlineDraft.target, coverlineDraft.values);
      if (!persist()) return false;
    }
    if (!cancel && !persist()) return false;
    coverlineDraft = null;
    coverlineSelected = false;
    activeDrag = null;
    store.horizontalCoverlineMode = false;
    store.verticalCoverlineMode = false;
    setCoverlineButton(false);
    const canvas = getElementById("tempChart");
    if (canvas) setCursor(canvas, null);
    hideToolPill();
    if (!cancel) onToolEnd?.();
    renderApp();
    return true;
  }

  const renderCurrentChart = () => {
    getElementById("tempChart")?.classList.toggle("coverline-touch-edit", coverlineSelected);
    renderChart(getColumns(), { coverlineSelected });
  };

  function persist() {
    try {
      store.save();
      return true;
    } catch {
      showMessage("Changes could not be saved. Please try again.");
      return false;
    }
  }

  function setCursor(canvas, target, dragging = false) {
    canvas.classList.remove(
      "coverline-drag-horizontal",
      "coverline-drag-vertical",
      "coverline-resize-horizontal",
      "coverline-resize-vertical",
      "coverline-dragging",
    );
    if (target === "horizontal") canvas.classList.add("coverline-drag-horizontal");
    if (target === "vertical") canvas.classList.add("coverline-drag-vertical");
    if (target?.startsWith("horizontal-")) canvas.classList.add("coverline-resize-horizontal");
    if (target?.startsWith("vertical-")) canvas.classList.add("coverline-resize-vertical");
    if (dragging) canvas.classList.add("coverline-dragging");
  }

  function hideToolPill() {
    if (hintFrame !== null) cancelAnimationFrame(hintFrame);
    hintFrame = null;
    getElementById("toast")?.classList.remove("action-toast");
    showMessage("", 0);
  }

  function showPersistentHint(text) {
    if (hintFrame !== null) cancelAnimationFrame(hintFrame);
    showMessage("", null);
    const current = getElementById("toast");
    if (!current) return null;
    const toast = current.cloneNode(false);
    toast.className = "toast persistent-toast";
    toast.removeAttribute("data-i18n");
    const message = document.createElement("span");
    setText(message, text);
    toast.replaceChildren(message);
    current.replaceWith(toast);
    hintFrame = requestAnimationFrame(() => { hintFrame = null; toast.classList.add("show"); });
    return toast;
  }

  function setCrossCellButton(active) {
    const button = getElementById("crossCellsActionBtn");
    if (!button) return;
    button.classList.toggle("active", active);
    setText(button.querySelector?.('[data-i18n]') || button, "Cross cells");
  }

  function setCoverlineButton(active) {
    const button = getElementById("coverlineBtn");
    if (!button) return;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  }

  function cancelMarkerPlacement() {
    store.markerSelectionMode = false;
    getElementById("markersActionBtn")?.classList.remove("active");
  }

  // Marker mode stays on like Cross cells: every tapped day opens its marker editor until Done.
  function showMarkerPill() {
    const toast = showPersistentHint("");
    if (!toast) return;
    const label = document.createElement("span");
    setText(label, "Tap a day on the chart to add or change its marker.");
    const done = document.createElement("button");
    done.type = "button";
    done.className = "toast-action toast-action-primary";
    setText(done, "Done");
    done.onclick = finishMarkerPlacement;
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "toast-action toast-action-cancel";
    setText(cancel, "Cancel");
    cancel.onclick = () => {
      cancelMarkerPlacement();
      hideToolPill();
      onToolCancel?.();
    };
    toast.replaceChildren(label, cancel, done);
    toast.classList.add("action-toast");
  }

  function startMarkerPlacement() {
    clearModes();
    renderApp();
    store.markerSelectionMode = true;
    getElementById("markersActionBtn")?.classList.add("active");
    showMarkerPill();
  }

  function finishMarkerPlacement() {
    cancelMarkerPlacement();
    hideToolPill();
    onToolEnd?.();
  }

  function clearModes() {
    if (coverlineDraft) finishCoverlineEdit(true);
    coverlineSelected = false;
    store.horizontalCoverlineMode = false;
    store.verticalCoverlineMode = false;
    if (store.crossCellSelectionMode) store.cancelCrossCellSelection();
    cancelMarkerPlacement();
    setCrossCellButton(false);
    setCoverlineButton(false);
  }

  function showCrossCellPill() {
    const toast = showPersistentHint("");
    if (!toast) return;
    const label = document.createElement("span");
    const cancel = document.createElement("button");
    const save = document.createElement("button");
    setText(label, "Select cells directly in the temperature chart.");
    cancel.type = "button";
    cancel.className = "toast-action toast-action-cancel";
    setText(cancel, "Cancel");
    cancel.onclick = () => {
      cancelCrossCells();
      onToolCancel?.();
    };
    save.type = "button";
    save.className = "toast-action toast-action-primary";
    setText(save, "Save");
    save.onclick = startOrSaveCrossCells;
    toast.replaceChildren(label, cancel, save);
    toast.classList.add("action-toast");
  }

  function showCoverlinePill() {
    const toast = showPersistentHint("");
    if (!toast) return;
    const label = document.createElement("span");
    const remove = document.createElement("button");
    setText(label, store.horizontalCoverlineMode || store.verticalCoverlineMode
      ? "Tap the chart to place coverlines, then save or cancel."
      : "Drag a line or endpoint, then save or cancel.");
    const cancel = document.createElement("button");
    cancel.type = "button"; cancel.className = "toast-action toast-action-cancel";
    setText(cancel, "Cancel");
    cancel.onclick = () => {
      if (finishCoverlineEdit(true)) onToolCancel?.();
    };
    const save = document.createElement("button");
    save.type = "button"; save.className = "toast-action toast-action-primary";
    setText(save, "Save"); save.onclick = () => finishCoverlineEdit();
    remove.type = "button";
    remove.disabled = !Object.keys(store.coverlines).length;
    remove.className = "toast-action toast-action-danger";
    setText(remove, "Delete");
    remove.onclick = deleteCoverline;
    toast.replaceChildren(label, cancel, remove, save);
    toast.classList.add("action-toast");
  }

  function deleteCoverline() {
    if (!coverlineSelected || !clearCycleCoverlineValues()) return;
    coverlineSelected = false;
    activeDrag = null;
    const canvas = getElementById("tempChart");
    if (canvas) setCursor(canvas, null);
    hideToolPill();
    if (!persist()) {
      renderApp();
      return;
    }
    coverlineDraft = null;
    onToolEnd?.();
    renderApp();
    showMessage("Coverline deleted.");
  }

  function startOrSaveCrossCells() {
    if (store.crossCellSelectionMode) {
      try {
        store.commitCrossCellSelection();
      } catch {
        showMessage("Changes could not be saved. Please try again.");
        renderApp();
        return;
      }
      setCrossCellButton(false);
      hideToolPill();
      onToolEnd?.();
      renderApp();
      showMessage("Crossed cells saved.");
      return;
    }
    clearModes();
    store.beginCrossCellSelection();
    setCrossCellButton(true);
    showCrossCellPill();
    renderApp();
  }

  function cancelCrossCells() {
    store.cancelCrossCellSelection();
    setCrossCellButton(false);
    hideToolPill();
    renderApp();
  }

  function bindToolButtons() {
    const markerButton = getElementById("markersActionBtn");
    markerButton.onclick = () => {
      if (store.markerSelectionMode) finishMarkerPlacement();
      else startMarkerPlacement();
    };

    getElementById("crossCellsActionBtn").onclick = () => {
      if (store.crossCellSelectionMode) cancelCrossCells();
      else startOrSaveCrossCells();
    };

    getElementById("coverlineBtn").onclick = () => {
      if (coverlineDraft) { finishCoverlineEdit(true); return; }
      const active = !(store.horizontalCoverlineMode && store.verticalCoverlineMode);
      const hadOtherTool = store.crossCellSelectionMode || store.markerSelectionMode;
      const hadSelection = coverlineSelected;
      coverlineSelected = false;
      if (active && store.crossCellSelectionMode) {
        store.cancelCrossCellSelection();
        setCrossCellButton(false);
      }
      if (active && store.markerSelectionMode) cancelMarkerPlacement();
      if (active && hadOtherTool) renderApp();
      else if (hadSelection) renderCurrentChart();
      store.horizontalCoverlineMode = active;
      store.verticalCoverlineMode = active;
      setCoverlineButton(active);
      if (active) { beginCoverlineEdit(); showCoverlinePill(); }
      else hideToolPill();
    };
  }

  function bindCanvas() {
    const canvas = getElementById("tempChart");
    if (!canvas) return;
    canvas.addEventListener("pointerdown", event => {
      suppressNextClick = false;
      // First touch selects a line with a tap; swiping over it still scrolls the page.
      if (event.pointerType === "touch" && (!coverlineSelected || !event.isPrimary)) return;
      if (event.button !== 0 || store.crossCellSelectionMode || store.markerSelectionMode
        || store.horizontalCoverlineMode || store.verticalCoverlineMode) return;
      const point = canvasPointerPosition(event, canvas);
      const target = point && getCoverlineDragTarget(point.x, point.y, getColumns());
      if (!point || !target) return;
      event.preventDefault();
      beginCoverlineEdit();
      coverlineSelected = true;
      showCoverlinePill();
      renderCurrentChart();
      activeDrag = { pointerId: event.pointerId, target, startX: point.x, startY: point.y, moved: false, grab: coverlineGrabOffset(target, point.x, point.y, getColumns()) };
      canvas.setPointerCapture?.(event.pointerId);
      setCursor(canvas, target, true);
    });

    canvas.addEventListener("pointermove", event => {
      const point = canvasPointerPosition(event, canvas);
      if (!point) return;
      if (activeDrag?.pointerId === event.pointerId) {
        event.preventDefault();
        if (Math.hypot(point.x - activeDrag.startX, point.y - activeDrag.startY) >= 3) activeDrag.moved = true;
        if (activeDrag.moved && updateCoverlineDrag(activeDrag.target, point.x - activeDrag.grab.dx, point.y - activeDrag.grab.dy, getColumns())) {
          renderCurrentChart();
        }
        return;
      }
      if (store.crossCellSelectionMode || store.horizontalCoverlineMode || store.verticalCoverlineMode) {
        setCursor(canvas, null);
        return;
      }
      setCursor(canvas, getCoverlineDragTarget(point.x, point.y, getColumns()));
    });

    const finishDrag = event => {
      if (activeDrag?.pointerId !== event.pointerId) return;
      const moved = activeDrag.moved;
      canvas.releasePointerCapture?.(event.pointerId);
      activeDrag = null;
      setCursor(canvas, null);
      if (event.type === "pointerup") {
        suppressNextClick = true;
      }
      if (!moved) return;
      renderCurrentChart();
    };
    canvas.addEventListener("pointerup", finishDrag);
    canvas.addEventListener("pointercancel", finishDrag);

    canvas.addEventListener("click", event => {
      const suppressed = suppressNextClick && event.detail !== 0;
      suppressNextClick = false;
      if (suppressed) return;
      const point = canvasPointerPosition(event, canvas);
      if (!point) return;
      const columns = getColumns();
      if (!coverlineSelected && !store.crossCellSelectionMode && !store.markerSelectionMode
        && !store.horizontalCoverlineMode && !store.verticalCoverlineMode
        && getCoverlineDragTarget(point.x, point.y, columns)) {
        beginCoverlineEdit();
        coverlineSelected = true;
        showCoverlinePill();
        renderCurrentChart();
        return;
      }
      if (coverlineSelected && !getCoverlineDragTarget(point.x, point.y, columns)) {
        return;
      }
      if (store.crossCellSelectionMode) {
        const key = pixelXToColumnKey(point.x, columns);
        const temp = pixelYToChartCellTemp(point.y);
        if (key && temp != null) {
          store.toggleCrossedCell(key, temp);
          renderApp();
        }
        return;
      }
      if (store.horizontalCoverlineMode || store.verticalCoverlineMode) {
        if (handleCanvasClick(point.x, point.y, columns)) {
          coverlineSelected = true;
          renderApp();
          showCoverlinePill();
        }
        return;
      }
      const hit = pixelToPointColumnHit(point.x, point.y, columns);
      const key = hit?.key || pixelXToColumnKey(point.x, columns);
      if (key) selectColumn(key, hit?.type || "temp");
    });

    canvas.addEventListener("mousemove", event => {
      if (activeDrag) return;
      const point = canvasPointerPosition(event, canvas);
      if (!point) return;
      const hit = pixelToPointColumnHit(point.x, point.y, getColumns());
      const nextKey = hit?.key ?? null;
      if (store.hoveredKey !== nextKey) {
        store.hoveredKey = nextKey;
        renderCurrentChart();
      }
    });
    canvas.addEventListener("mouseleave", () => {
      if (!activeDrag) setCursor(canvas, null);
      if (store.hoveredKey) {
        store.hoveredKey = null;
        renderCurrentChart();
      }
    });
  }

  return {
    init() {
      bindToolButtons();
      bindCanvas();
    },
    render: renderCurrentChart,
    finishTouchDrag() {
      if (activeDrag) {
        const canvas = getElementById("tempChart");
        canvas?.releasePointerCapture?.(activeDrag.pointerId);
        activeDrag = null;
        if (canvas) setCursor(canvas, null);
      }
      renderCurrentChart();
    },
    finishMarkerPlacement,
    /** Shows the marker pill again after a marker editor opened from marker mode closes. */
    resumeMarkerPlacement() {
      if (!store.markerSelectionMode) return;
      getElementById("markersActionBtn")?.classList.add("active");
      showMarkerPill();
    },
    deactivate() {
      const active = coverlineSelected || store.horizontalCoverlineMode || store.verticalCoverlineMode
        || store.crossCellSelectionMode || store.markerSelectionMode;
      clearModes();
      onToolEnd?.();
      getElementById("tempChart")?.classList.remove("coverline-touch-edit");
      if (active) hideToolPill();
    },
  };
}
