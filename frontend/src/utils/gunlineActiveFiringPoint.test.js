import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getGunlineActiveFiringPointId,
  isGunlineActivePointError,
} from './gunlineActiveFiringPoint.js';

test('uses the FDO active firing point even when another point was previously selected', () => {
  const mapping = {
    firingUnit: {
      activeFiringPointId: 'fp-2',
      firingPoints: [{ id: 'fp-1' }, { id: 'fp-2', active: true }],
    },
  };
  assert.equal(getGunlineActiveFiringPointId(mapping), 'fp-2');
});

test('returns no Gun context when FDO clears or references an unavailable firing point', () => {
  assert.equal(getGunlineActiveFiringPointId({
    firingUnit: { activeFiringPointId: null, firingPoints: [{ id: 'fp-1', active: true }] },
  }), null);
  assert.equal(getGunlineActiveFiringPointId({
    firingUnit: { activeFiringPointId: 'missing', firingPoints: [{ id: 'fp-1' }] },
  }), null);
});

test('supports the public active marker as a compatibility fallback', () => {
  assert.equal(getGunlineActiveFiringPointId({
    firingUnit: { firingPoints: [{ id: 'fp-1' }, { id: 'fp-2', active: true }] },
  }), 'fp-2');
});

test('recognizes active-FP conflict responses from Gun action endpoints', () => {
  assert.equal(isGunlineActivePointError({ response: { data: { code: 'GUNLINE_ACTIVE_FP_REQUIRED' } } }), true);
  assert.equal(isGunlineActivePointError({ response: { data: { code: 'GUNLINE_ACTIVE_FP_MISMATCH' } } }), true);
  assert.equal(isGunlineActivePointError({ response: { data: { code: 'OTHER' } } }), false);
});
