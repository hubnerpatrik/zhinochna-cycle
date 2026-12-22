import test from 'node:test';
import assert from 'node:assert/strict';
import { cloudStatusInfo, publishCloudStatus, subscribeCloudStatus, setCloudActions, cloudActions } from '../storage/cloud-status-feed.js';

test('cloud status info says which states warn and which actions they offer', () => {
  assert.deepEqual(cloudStatusInfo('saved'), { state: 'saved', message: 'Saved to your account', warning: false, retry: false, reload: false, backup: false });
  assert.deepEqual(cloudStatusInfo('conflict'), {
    state: 'conflict', message: 'Maps changed on another device. Download your local backup, then load the cloud version.',
    warning: true, retry: false, reload: true, backup: true,
  });
  assert.equal(cloudStatusInfo('error').retry, true);
  assert.equal(cloudStatusInfo('nonsense').message, cloudStatusInfo('error').message);
});

test('a late subscriber (the garden) gets the current status at once, then every change', () => {
  publishCloudStatus('saving');
  const seen = [];
  const stop = subscribeCloudStatus(info => seen.push(info.state));
  publishCloudStatus('conflict');
  stop();
  publishCloudStatus('saved');
  assert.deepEqual(seen, ['saving', 'conflict']);
});

test('the actions of the status panel are shared with other views', () => {
  let retried = 0;
  setCloudActions({ retry: () => { retried += 1; } });
  cloudActions().retry();
  assert.equal(retried, 1);
});
