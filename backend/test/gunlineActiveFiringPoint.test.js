const test = require('node:test');
const assert = require('node:assert/strict');
const {
  getGunlineControlReadyState,
  validateGunlineActiveFiringPoint,
} = require('../src/services/gunline');

function mapping(activeFiringPointId) {
  return { firingUnit: { activeFiringPointId } };
}

test('allows a Gun command only for the FDO active firing point', () => {
  assert.deepEqual(
    validateGunlineActiveFiringPoint(mapping('fp-2'), { firingPointId: 'fp-2' }),
    {
      allowed: true,
      code: null,
      error: null,
      activeFiringPointId: 'fp-2',
    },
  );
});

test('blocks Gun actions while the firing unit has no active firing point', () => {
  const result = validateGunlineActiveFiringPoint(mapping(null), { firingPointId: 'fp-1' });
  assert.equal(result.allowed, false);
  assert.equal(result.code, 'GUNLINE_ACTIVE_FP_REQUIRED');
  assert.equal(result.activeFiringPointId, null);
});

test('blocks a stale command after FDO switches active firing point', () => {
  const result = validateGunlineActiveFiringPoint(mapping('fp-2'), { firingPointId: 'fp-1' });
  assert.equal(result.allowed, false);
  assert.equal(result.code, 'GUNLINE_ACTIVE_FP_MISMATCH');
  assert.equal(result.activeFiringPointId, 'fp-2');
});

test('FDO gun control follows the selected Fire Order context instead of the Unit active FP', () => {
  const command = {
    gunNumber: 1,
    firingPointId: 'fp-1',
    status: 'NOT_READY',
    commandData: {
      recordRows: [{
        shotNumber: 1,
        shotSpan: { start: 1, end: 1, count: 1 },
      }],
    },
  };
  const fireAction = {
    shotNumber: 1,
    firingUnitId: 'unit-1',
    firingPointId: 'fp-1',
  };

  assert.equal(validateGunlineActiveFiringPoint(mapping('fp-2'), command).allowed, false);
  assert.deepEqual(
    getGunlineControlReadyState({
      command,
      fireAction,
      gunNumber: 1,
      firingUnitId: 'unit-1',
      firingPointId: 'fp-1',
    }),
    {
      allowed: true,
      code: null,
      reason: null,
      status: 'NOT_READY',
      fireCheck: { allowed: true, code: null, reason: null },
      contextMatches: true,
    },
  );
});

test('FDO gun control still blocks READY until correction evidence is dispatched', () => {
  const result = getGunlineControlReadyState({
    command: {
      gunNumber: 1,
      firingPointId: 'fp-1',
      status: 'NOT_READY',
      commandData: {
        recordRows: [{
          roundId: 'round-2',
          shotNumber: 2,
          shotSpan: { start: 2, end: 2, count: 1 },
        }],
      },
    },
    fireAction: {
      shotNumber: 2,
      firingUnitId: 'unit-1',
      firingPointId: 'fp-1',
    },
    gunNumber: 1,
    firingUnitId: 'unit-1',
    firingPointId: 'fp-1',
  });

  assert.equal(result.allowed, false);
  assert.equal(result.code, 'GUN_EVIDENCE_NOT_DISPATCHED');
  assert.match(result.reason, /ส่งหลักฐาน/);
});
