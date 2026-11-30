const test = require('node:test');
const assert = require('node:assert/strict');
const { summarizeGunEvidenceAttention } = require('../src/services/gunEvidenceAttention');

test('evidence attention is exact-row pending only when dispatch is required and missing or stale', () => {
  assert.deepEqual(summarizeGunEvidenceAttention([
    { dispatchRequired: true, fired: false, latest: null, stale: false, requiresRecheck: false },
    { dispatchRequired: true, fired: false, latest: { id: 'dispatch-2' }, stale: true, requiresRecheck: false },
    { dispatchRequired: true, fired: false, latest: { id: 'dispatch-3' }, stale: false, requiresRecheck: false },
    { dispatchRequired: false, fired: false, latest: null, stale: false, requiresRecheck: false },
    { dispatchRequired: true, fired: true, latest: null, stale: false, requiresRecheck: true },
  ]), {
    attentionRequired: true,
    pendingCount: 2,
    staleCount: 1,
  });
});

test('evidence attention clears after every required row has a current dispatch', () => {
  assert.deepEqual(summarizeGunEvidenceAttention([
    { dispatchRequired: true, fired: false, latest: { id: 'dispatch-1' }, stale: false, requiresRecheck: false },
  ]), {
    attentionRequired: false,
    pendingCount: 0,
    staleCount: 0,
  });
});
