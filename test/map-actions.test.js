import test from 'node:test';
import assert from 'node:assert/strict';
import { ADD_MAP_KEY } from '../garden/spring/garden-model.js';
import { UNDO_MS, createMapActions } from '../garden/spring/map-actions.js';
import { SHEET_BACK } from '../garden/spring/sheet-back.js';

const map = (id, extra = {}) => ({ id, name: id, createdAt: '2026-01-01', status: 'open', entries: {}, ...extra });

/** A garden with fake storage, dialogs and nav that records what the flow did. */
function harness({ maps = [map('a'), map('b'), map('c')], active = 'b', answers = {}, fail = [] } = {}) {
  const state = { maps: [...maps], active, log: [], toasts: [], focus: null, scenes: [] };
  const ok = name => !fail.includes(name);
  const records = {
    activeMapId: () => state.active,
    createGardenMap: (name) => (ok('create') ? (state.maps.push(map(`new-${name}`)), state.maps.at(-1)) : null),
    renameGardenMap: (id, name) => ok('rename') && Boolean(state.maps.find(m => m.id === id) && (state.maps.find(m => m.id === id).name = name)),
    closeGardenMap: id => ok('close') && Boolean((state.maps.find(m => m.id === id).status = 'closed')),
    reopenGardenMap: id => ok('reopen') && Boolean((state.maps.find(m => m.id === id).status = 'open')),
    deleteGardenMap: id => {
      if (!ok('delete')) return null;
      const at = state.maps.findIndex(m => m.id === id);
      const [gone] = state.maps.splice(at, 1);
      return { gone, at };
    },
    restoreGardenMap: snapshot => ok('restore') && Boolean(state.maps.splice(snapshot.at, 0, snapshot.gone)),
  };
  const ui = {
    confirm: async () => answers.confirm ?? true,
    toast: (message, options = {}) => state.toasts.push({ message, ...options }),
    mapSheet: async () => answers.sheet ?? null,
    mapMenu: async () => answers.menu ?? null,
  };
  const nav = {
    get: () => ({ scene: 'garden' }),
    setFocusMap: key => { state.focus = key; },
    pluckMap: (id, monthKey) => state.log.push(['pluck', id, monthKey]),
  };
  const actions = createMapActions({
    maps: () => state.maps,
    mapId: () => state.active,
    records, ui, nav,
    refresh: () => state.log.push(['refresh']),
    focusScene: scene => state.scenes.push(scene),
    focusAfterStep: () => state.log.push(['focusAfterStep']),
    onOpenMap: id => { state.active = id; state.log.push(['open', id]); },
    onLeaveMap: () => state.log.push(['leave']),
  });
  return { state, actions };
}

test('deleting a map hands the focus to the flower before it and offers Undo', () => {
  const { state, actions } = harness();
  actions.deleteMap('b');
  assert.deepEqual(state.maps.map(m => m.id), ['a', 'c']);
  assert.equal(state.focus, 'a');
  assert.deepEqual(state.scenes, ['garden'], 'the focus is moved into the page for real');
  assert.ok(state.log.some(([what]) => what === 'leave'), 'the active map was deleted, so the app leaves its route');
  const toast = state.toasts.at(-1);
  assert.equal(toast.message, 'Map deleted');
  assert.equal(toast.duration, UNDO_MS);

  toast.action.onClick();
  assert.deepEqual(state.maps.map(m => m.id), ['a', 'b', 'c'], 'Undo puts the map back in its place');
  assert.equal(state.focus, 'b');
  assert.equal(state.toasts.at(-1).message, 'Map restored ✓');
});

test('deleting the first map focuses the next one, the only map focuses the plus', () => {
  const first = harness();
  first.actions.deleteMap('a');
  assert.equal(first.state.focus, 'b');
  assert.ok(!first.state.log.some(([what]) => what === 'leave'), 'another map stays active');

  const only = harness({ maps: [map('a')], active: 'a' });
  only.actions.deleteMap('a');
  assert.equal(only.state.focus, ADD_MAP_KEY);
});

test('closing the active map leaves it, and Undo reopens it as the active map', () => {
  const { state, actions } = harness();
  actions.closeMap('b');
  assert.equal(state.maps[1].status, 'closed');
  assert.equal(state.focus, 'b');
  state.toasts.at(-1).action.onClick();
  assert.equal(state.maps[1].status, 'open');
  assert.equal(state.active, 'b');
  assert.equal(state.toasts.at(-1).message, 'Map reopened ✓');
});

test('a failed save says so and changes nothing else', () => {
  const { state, actions } = harness({ fail: ['delete', 'close'] });
  actions.deleteMap('b');
  actions.closeMap('b');
  assert.deepEqual(state.maps.map(m => m.id), ['a', 'b', 'c']);
  assert.equal(state.focus, null);
  assert.deepEqual(state.toasts.map(toast => toast.error), [true, true]);
});

test('a closed map opens only after the visitor agrees to reopen it', async () => {
  const declined = harness({ maps: [map('a', { status: 'closed' }), map('b')], answers: { confirm: false } });
  await declined.actions.openMap('a');
  assert.equal(declined.state.active, 'b');
  assert.deepEqual(declined.state.log, []);

  const agreed = harness({ maps: [map('a', { status: 'closed' }), map('b')] });
  await agreed.actions.openMap('a');
  assert.equal(agreed.state.active, 'a');
  assert.equal(agreed.state.log.at(-1)[0], 'pluck');
});

test('the map menu offers Close only for the open active map', async () => {
  const offered = [];
  const actions = createMapActions({
    maps: () => [map('a'), map('b', { status: 'closed' }), map('c')],
    mapId: () => 'c',
    records: {}, nav: {}, refresh() {}, focusScene() {}, focusAfterStep() {},
    ui: { mapMenu: async ({ actions: list }) => { offered.push(list); return null; } },
  });
  await actions.editMap('c');
  await actions.editMap('a');
  await actions.editMap('b');
  assert.deepEqual(offered, [['rename', 'close', 'delete'], ['rename', 'delete'], ['rename', 'delete']]);
});

test('creating a map opens it, focuses its flower and confirms', async () => {
  const { state, actions } = harness({ answers: { sheet: { name: 'Spring', settings: {} } } });
  await actions.addMap();
  assert.equal(state.active, 'new-Spring');
  assert.equal(state.focus, 'new-Spring');
  assert.equal(state.toasts.at(-1).message, 'Map created ✓');
});

test('the map menu offers Download first for every map when the garden can save files', async () => {
  const offered = [];
  const downloaded = [];
  const actions = createMapActions({
    maps: () => [map('a'), map('b', { status: 'closed' }), map('c')],
    mapId: () => 'c',
    records: {}, nav: {}, refresh() {}, focusScene() {}, focusAfterStep() {},
    ui: {
      mapMenu: async ({ actions: list }) => { offered.push(list); return 'download'; },
      download: id => downloaded.push(id),
    },
  });
  await actions.editMap('c');
  await actions.editMap('b');
  assert.deepEqual(offered, [['download', 'rename', 'close', 'delete'], ['download', 'rename', 'delete']]);
  assert.deepEqual(downloaded, ['c', 'b'], 'the chosen map is downloaded, not the active one');
});

test('downloading a map that is not the active one keeps the active map', () => {
  const downloaded = [];
  const actions = createMapActions({
    maps: () => [map('a'), map('b')],
    mapId: () => 'b',
    records: {}, nav: {}, refresh() {}, focusScene() {}, focusAfterStep() {},
    onOpenMap: () => assert.fail('a download must not open the map'),
    ui: { download: id => downloaded.push(id) },
  });
  actions.downloadMap('a');
  actions.downloadMap('missing');
  assert.deepEqual(downloaded, ['a']);
});

test('Back from Rename map returns to the map menu, with focus on Rename', async () => {
  const menus = [];
  const sheets = [];
  const answers = ['rename', null];
  const actions = createMapActions({
    maps: () => [map('a'), map('b')],
    mapId: () => 'b',
    records: { renameGardenMap: () => assert.fail('going back must not rename') },
    nav: {}, refresh() {}, focusScene() {}, focusAfterStep() {},
    ui: {
      mapMenu: async options => { menus.push(options); return answers.shift(); },
      mapSheet: async options => { sheets.push(options); return SHEET_BACK; },
      toast: () => assert.fail('nothing happened, so nothing is announced'),
    },
  });
  await actions.editMap('a');
  assert.equal(menus.length, 2, 'the menu opens again after Back');
  assert.equal(menus[1].focus, 'rename', 'the row the visitor came from has the focus');
  assert.equal(sheets[0].back, true, 'the rename sheet offers Back, not Cancel');
});

test('Back from Download map returns to the map menu; a rename done from the menu ends it', async () => {
  const menus = [];
  const answers = ['download', 'rename'];
  const downloads = [];
  const renamed = [];
  const actions = createMapActions({
    maps: () => [map('a'), map('b')],
    mapId: () => 'b',
    records: { renameGardenMap: (id, name) => renamed.push([id, name]) },
    nav: {}, refresh() {}, focusScene() {}, focusAfterStep() {},
    ui: {
      mapMenu: async options => { menus.push(options); return answers.shift() ?? null; },
      mapSheet: async () => ({ name: 'Autumn' }),
      download: async (id, options) => { downloads.push([id, options]); return SHEET_BACK; },
      toast() {},
    },
  });
  await actions.editMap('a');
  assert.deepEqual(downloads, [['a', { back: true }]]);
  assert.equal(menus.length, 2, 'Back from the download sheet opens the menu again, a finished rename does not');
  assert.equal(menus[1].focus, 'download');
  assert.deepEqual(renamed, [['a', 'Autumn']]);
});

test('closing a sheet opened from the map menu without Back closes it all', async () => {
  let menus = 0;
  const actions = createMapActions({
    maps: () => [map('a')],
    mapId: () => 'a',
    records: {}, nav: {}, refresh() {}, focusScene() {}, focusAfterStep() {},
    ui: {
      mapMenu: async () => { menus += 1; return 'rename'; },
      mapSheet: async () => null,
      download: async () => null,
    },
  });
  await actions.editMap('a');
  assert.equal(menus, 1);
});

test('the Download tag on a flower opens the download sheet without a way back to a menu', () => {
  const downloads = [];
  const actions = createMapActions({
    maps: () => [map('a')],
    mapId: () => 'a',
    records: {}, nav: {}, refresh() {}, focusScene() {}, focusAfterStep() {},
    ui: { download: (id, options) => downloads.push([id, options]) },
  });
  actions.downloadMap('a');
  assert.deepEqual(downloads, [['a', undefined]]);
});
