import test from 'node:test';
import assert from 'node:assert/strict';
import { createMapFileActions } from '../map-file-actions.js';

const MAP = { id: 'm1', name: 'Spring', entries: {} };

function fakes({ maps = { m1: MAP }, importFails = false, readFails = false, exportFails = false } = {}) {
  const downloads = [];
  const store = {
    getMap: id => maps[id] ?? null,
    getProfile: () => ({ name: 'Ann' }),
    getActiveMapId: () => 'm1',
    restoreAccountBackup(state) { this.restored = state; return { ...state, activeMapId: 'm1' }; },
    importMapState(state) {
      if (importFails) throw new Error('A shared-map backup must contain exactly one map.');
      return { ...state.map, id: 'm2' };
    },
  };
  const actions = createMapFileActions({
    store,
    exportMap: async (map, format, options) => {
      if (exportFails) throw new Error('boom');
      return { contents: `${map.id}:${format}:${options.active}`, mimeType: 'x/y', filename: `${map.name}.${format}` };
    },
    readImport: async file => {
      if (readFails) throw new Error('Supported import formats: JSON, PDF and Excel (.xlsx).');
      return file.account ? { kind: 'account', state: { maps: { m1: MAP } } } : { kind: 'map', state: { map: { name: file.name } } };
    },
    downloadFile: (...args) => downloads.push(args),
  });
  return { actions, downloads, store };
}

test('export downloads the map and names it in the message', async () => {
  const { actions, downloads } = fakes();
  const result = await actions.exportToFile('m1', 'pdf');
  assert.deepEqual(result, { ok: true, message: '“Spring” exported ✓' });
  assert.equal(downloads.length, 1);
  assert.equal(downloads[0][0], 'm1:pdf:true');
  assert.equal(downloads[0][2], 'Spring.pdf');
});

test('a JSON backup link is revoked right away; other formats keep the default lifetime', async () => {
  const { actions, downloads } = fakes();
  await actions.exportToFile('m1', 'json');
  await actions.exportToFile('m1', 'xlsx');
  assert.deepEqual(downloads[0][3], { urlLifetimeMs: 0 });
  assert.equal(downloads[1][3], undefined);
});

test('a failed or missing export reports it and downloads nothing', async () => {
  for (const [setup, mapId] of [[{ exportFails: true }, 'm1'], [{}, 'missing']]) {
    const { actions, downloads } = fakes(setup);
    const result = await actions.exportToFile(mapId, 'pdf');
    assert.deepEqual(result, { ok: false, message: 'Map export failed. Your data was not changed.' });
    assert.equal(downloads.length, 0);
  }
});

test('import adds the map and returns it', async () => {
  const { actions } = fakes();
  const result = await actions.importFromFile({ name: 'Autumn' });
  assert.equal(result.ok, true);
  assert.equal(result.map.id, 'm2');
  assert.equal(result.message, '“Autumn” imported ✓');
});

test('import can be cancelled after the file was read', async () => {
  const { actions } = fakes();
  let asked = 0;
  const result = await actions.importFromFile({ name: 'Autumn' }, { confirmImport: () => { asked += 1; return false; } });
  assert.deepEqual(result, { ok: false, cancelled: true });
  assert.equal(asked, 1);
});

test('an unreadable file or a refused import keeps the reason and never asks', async () => {
  const unreadable = await fakes({ readFails: true }).actions.importFromFile({ name: 'x.doc' }, {
    confirmImport: () => assert.fail('must not ask for an unreadable file'),
  });
  assert.deepEqual(unreadable, { ok: false, message: 'Supported import formats: JSON, PDF and Excel (.xlsx).' });

  const refused = await fakes({ importFails: true }).actions.importFromFile({ name: 'x.json' });
  assert.deepEqual(refused, { ok: false, message: 'A shared-map backup must contain exactly one map.' });
});

test('a whole-account backup is restored into the account, after asking with its kind', async () => {
  const { actions, store } = fakes();
  const kinds = [];
  const result = await actions.importFromFile({ name: 'backup.json', account: true }, { confirmImport: kind => { kinds.push(kind); return true; } });
  assert.deepEqual(kinds, ['account']);
  assert.equal(result.ok, true);
  assert.equal(result.kind, 'account');
  assert.equal(result.map.id, 'm1');
  assert.equal(result.message, 'Backup restored ✓');
  assert.deepEqual(store.restored, { maps: { m1: MAP } });
});
