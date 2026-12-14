import test from 'node:test';
import assert from 'node:assert/strict';
import { createShareMapRepository } from '../server/share-map-repository.js';

function recordingSql(rows) {
  const queries = [];
  const sql = (strings, ...values) => {
    queries.push({ text: strings.join('?').replace(/\s+/g, ' '), values });
    return Promise.resolve(rows);
  };
  return { sql, queries };
}

test('reading a shared map purges expired links and returns only an active map', async () => {
  const { sql, queries } = recordingSql([{ map: { name: 'Shared' } }]);
  const map = await createShareMapRepository(sql).read('id-1');

  assert.deepEqual(map, { name: 'Shared' });
  assert.equal(queries.length, 1);
  assert.match(queries[0].text, /DELETE FROM cycle_private\.shared_maps WHERE expires_at <= now\(\)/);
  assert.match(queries[0].text, /SELECT map FROM cycle_private\.shared_maps WHERE id = \?::uuid AND expires_at > now\(\)/);
  assert.deepEqual(queries[0].values, ['id-1']);
});

test('reading a missing or expired shared map returns null', async () => {
  const { sql } = recordingSql([]);
  assert.equal(await createShareMapRepository(sql).read('id-2'), null);
});
