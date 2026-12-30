// garden/spring/map-actions.js — what the garden does to maps: open, create, download, rename, close, delete.
// ─────────────────────────────────────────────
// The stage owns the scenes; this module owns the map flow around them (confirmations, toasts,
// Undo, where the focus goes next). Dialogs, toasts and storage are passed in, so the flow can be
// tested without a page.
import { ADD_MAP_KEY, mapInfo, mapName } from './garden-model.js';
import { SHEET_BACK } from './sheet-back.js';

/** As the classic undo toast: long enough to notice and change your mind. */
export const UNDO_MS = 10000;
const SAVE_FAILED = 'Changes could not be saved. Please try again.';

/**
 * @param deps.maps / deps.mapId   read the current maps and the active map id (they change on refresh)
 * @param deps.records             { activeMapId, createGardenMap, renameGardenMap, closeGardenMap,
 *                                   reopenGardenMap, deleteGardenMap, restoreGardenMap }
 * @param deps.ui                  { confirm, toast(message, options), mapSheet, mapMenu, download(mapId, { back })? }
 *                                 download is left out when the app cannot save files (no host);
 *                                 a sheet opened with { back: true } resolves SHEET_BACK when the
 *                                 visitor goes back to the map's menu
 * @param deps.nav                 the garden nav store
 * @param deps.refresh             re-reads maps and records and renders
 * @param deps.focusScene          moves focus into the scene shown now
 * @param deps.focusAfterStep      moves focus to the focused flower after a step
 */
export function createMapActions({
  maps, mapId, records, ui, nav, refresh, focusScene, focusAfterStep,
  onOpenMap = () => {}, onLeaveMap = () => {}, t = text => text,
}) {
  const findMap = id => maps().find(m => m.id === id);
  const saveFailed = () => ui.toast(SAVE_FAILED, { error: true });

  /**
   * Plucks a map's flower on the month its garden head shows; another map becomes the active one.
   * A closed map is reopened only after the visitor says so (classic My Maps labels it "Reopen").
   */
  async function openMap(id) {
    const map = findMap(id);
    if (!map) return;
    if (map.status === 'closed' && id !== mapId()) {
      const reopen = await ui.confirm({
        title: 'Reopen this map?',
        description: t('The map is closed. Reopening makes it your active map again.'),
        confirmLabel: 'Reopen',
      });
      if (!reopen) return;
    }
    const { monthKey } = mapInfo(map, { activeMapId: mapId() });
    if (id !== mapId()) {
      onOpenMap(id);
      refresh();
      if (mapId() !== id) return;
    }
    nav.pluckMap(id, monthKey);
  }

  async function addMap() {
    const result = await ui.mapSheet({ mode: 'create' });
    if (!result) return;
    const created = records.createGardenMap(result.name, result.settings);
    if (!created) { saveFailed(); return; }
    onOpenMap(created.id);
    refresh();
    nav.setFocusMap(created.id);
    focusAfterStep();
    ui.toast('Map created ✓');
  }

  async function renameMap(id, { back = false } = {}) {
    const map = findMap(id);
    if (!map) return null;
    const result = await ui.mapSheet({ mode: 'rename', name: map.name, ...(back && { back }) });
    if (!result || result === SHEET_BACK) return result;
    if (!records.renameGardenMap(map.id, result.name)) { saveFailed(); return; }
    refresh();
    ui.toast('Map renamed ✓');
    return result;
  }

  /**
   * Downloads any map as a file, as classic My Maps does from each map card: the map stays where
   * it is and the active map does not change.
   */
  function downloadMap(id, options) {
    return findMap(id) ? ui.download?.(id, options) : null;
  }

  /**
   * A map's menu: from the month panel's "Edit" (the open map) or from the bubble over a flower in
   * the garden (any map). Download, Rename and Delete fit every map; Close only the active one,
   * because closing is what the app does to its active map (a closed map reopens when its flower
   * is opened). Download and Rename open their own sheet, whose Back returns to this menu.
   */
  async function editMap(id = mapId()) {
    let focus;
    for (;;) {
      const map = findMap(id);
      if (!map) return;
      const actions = id === mapId() && map.status !== 'closed' ? ['rename', 'close', 'delete'] : ['rename', 'delete'];
      if (ui.download) actions.unshift('download');
      const action = await ui.mapMenu({ name: mapName(map), actions, ...(focus && { focus }) });
      let outcome = null;
      if (action === 'download') outcome = await downloadMap(map.id, { back: true });
      else if (action === 'rename') outcome = await renameMap(map.id, { back: true });
      else if (action === 'close') closeMap(map.id);
      else if (action === 'delete') deleteMap(map.id);
      if (outcome !== SHEET_BACK) return;
      focus = action;
    }
  }

  /**
   * Back to the garden line, where the map's flower (or its neighbour) has the focus. The app leaves
   * the map's route only when the map that went was the active one.
   */
  function leaveMap(focusKey, wasActive = true) {
    if (wasActive) onLeaveMap();
    refresh();
    nav.setFocusMap(focusKey);
    // The map's menu (and its opener) are gone: the flower that took the focus gets it for real.
    focusScene(nav.get().scene);
  }

  // Closing and deleting are not confirmed up front (classic My Maps deletes the same way):
  // each is done at once and undone from its toast. A closed map stays in the line, tagged Closed.
  function closeMap(id) {
    if (!records.closeGardenMap(id)) { saveFailed(); return; }
    leaveMap(id);
    ui.toast('Map closed', {
      duration: UNDO_MS,
      action: { label: 'Undo', onClick: () => {
        if (!records.reopenGardenMap(id)) { saveFailed(); return; }
        onOpenMap(id);
        refresh();
        ui.toast('Map reopened ✓');
      } },
    });
  }

  function deleteMap(id) {
    const keys = maps().map(m => m.id);
    const at = keys.indexOf(id);
    const wasActive = id === mapId();
    const snapshot = records.deleteGardenMap(id);
    if (!snapshot) { saveFailed(); return; }
    // The flower before it takes the focus; the first map hands it to the next one, the last to the plus.
    leaveMap(keys[at - 1] ?? keys[at + 1] ?? ADD_MAP_KEY, wasActive);
    ui.toast('Map deleted', {
      duration: UNDO_MS,
      action: { label: 'Undo', onClick: () => {
        if (!records.restoreGardenMap(snapshot)) { saveFailed(); return; }
        if (records.activeMapId() === id) onOpenMap(id);
        refresh();
        nav.setFocusMap(id);
        focusScene(nav.get().scene);
        ui.toast('Map restored ✓');
      } },
    });
  }

  return { openMap, addMap, downloadMap, renameMap, editMap, closeMap, deleteMap };
}
