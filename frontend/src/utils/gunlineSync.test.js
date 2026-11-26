import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GUNLINE_RECONCILE_INTERVAL_MS,
  GUNLINE_SYNC_EVENT_NAMES,
  shouldForceGunlineSync,
} from './gunlineSync.js';

test('Gun subscribes to every command, round, mission, and worksheet refresh source', () => {
  [
    'gunline:commands:updated',
    'fireorder:issued',
    'round:added',
    'round:updated',
    'round:deleted',
    'mission:status',
    'firing-sheet:updated',
  ].forEach((eventName) => assert.equal(GUNLINE_SYNC_EVENT_NAMES.includes(eventName), true));
});

test('Gun keeps a five-second reconciliation fallback even while socket is online', () => {
  assert.equal(GUNLINE_RECONCILE_INTERVAL_MS, 5000);
});

test('only a manual Gun sync forces a no-cache reconciliation', () => {
  assert.equal(shouldForceGunlineSync([{ source: 'socket' }, { source: 'manual-sync' }]), true);
  assert.equal(shouldForceGunlineSync([{ source: 'socket' }, { source: 'reconcile-poll' }]), false);
});
