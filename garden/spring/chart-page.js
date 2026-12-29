// garden/spring/chart-page.js — the temperature chart of one cycle as a scene of the garden stage.
// ─────────────────────────────────────────────
// Wraps the chart page (garden/chart/chart-scene.js: plot, ledger, coverlines, markers, crossed
// cells, fertile marks, cycle summary, map info) in the stage's scene contract. The chart saves
// through the classic store paths and opens the classic editors (dialogs above the stage); a
// day's "petal" and "edit" open the garden's own day page instead of the classic day editor.
//
// It opens on the cycle the month picks (or `cycleKey`); `onCycle(key, options)` reports the
// cycle shown, see createChartScene.
//
//   createChartPage(ctx, { monthKey, cycleKey, focusDay, mapId, onOpenDay, onCycle, onBack }) → { el, update(props), leave() }

import { store } from '../../store.js';
import { createChartScene } from '../chart/chart-scene.js';
import { RECORDS_CHANGED } from './records.js';

export function createChartPage(ctx, props) {
  let current = props;
  // The cycle the chart picked and noted itself (onCycle follow: false): it is already drawn.
  let noted = null;
  const el = document.createElement('div');
  el.className = 'gs-chart-host';

  const openSelectedDay = () => {
    const key = store.selectedKey;
    if (key) current.onOpenDay(key);
  };
  const scene = createChartScene({
    parent: el,
    getHost: () => ({
      navigate: key => key && current.onOpenDay(key),
      editDay: openSelectedDay,
      // "Save map" re-renders the app; the garden only needs fresh records.
      render: () => window.dispatchEvent(new Event(RECORDS_CHANGED)),
    }),
    onUp: () => current.onBack(),
    onCycle: (key, options) => {
      noted = options?.follow === false ? key : null;
      current.onCycle?.(key, options);
    },
  });

  function show() {
    if (current.focusDay) store.selectedKey = current.focusDay;
    scene.show({ mapId: current.mapId, month: current.monthKey, cycle: current.cycleKey ?? null, routeOf: key => key });
  }
  show();

  return {
    el,
    /** Cancels an open chart tool (Esc steps out of the tool before it leaves the page). */
    cancelTool: () => scene.cancelTool(),
    update(next) {
      const cycleChanged = next.cycleKey !== current.cycleKey && next.cycleKey !== noted;
      const changed = next.monthKey !== current.monthKey || next.mapId !== current.mapId || cycleChanged;
      current = next;
      if (changed) show();
      else scene.refresh();
    },
    /** Leaves: an open tool is cancelled; the garden redraws from what the chart saved. */
    leave() {
      scene.destroy();
      window.dispatchEvent(new Event(RECORDS_CHANGED));
      return Promise.resolve();
    },
  };
}
