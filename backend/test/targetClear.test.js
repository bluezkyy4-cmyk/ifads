const test = require('node:test');
const assert = require('node:assert/strict');
const {
  buildRegistrationSourceSnapshot,
  classifyTargetOwnedMetRecords,
  sanitizeWorkspaceStateForTargetClear,
} = require('../src/services/targetClear');

test('target clear keeps workspace Unit/FP while clearing target selections', () => {
  assert.deepEqual(sanitizeWorkspaceStateForTargetClear({
    unitId: 'unit-1',
    firingPointId: 'fp-1',
    missionId: 'mission-1',
    targetPositionId: 'position-1',
    listMode: 'target',
  }), {
    unitId: 'unit-1',
    firingPointId: 'fp-1',
    missionId: null,
    targetPositionId: null,
    listMode: 'target',
  });
});

test('target clear deletes only Met records with explicit cleared mission ownership', () => {
  const result = classifyTargetOwnedMetRecords([
    { id: 'owned', computeMeta: { cleanupOwner: { missionId: 'm1' } } },
    { id: 'special', mode: 'special-subs', computeMeta: { specialCorrection: { missionId: 'm2' } } },
    { id: 'raw-concurrent', mode: 'concurrent', computeMeta: {} },
    { id: 'unclear-special', mode: 'special-met', computeMeta: {} },
  ], new Set(['m1', 'm2']));
  assert.deepEqual(result.deleteIds.sort(), ['owned', 'special']);
  assert.deepEqual(result.retainedIds.sort(), ['raw-concurrent', 'unclear-special']);
  assert.equal(result.warnings.length, 1);
});

test('registration source snapshot freezes worksheet and canonical execution context', () => {
  const snapshot = buildRegistrationSourceSnapshot({
    id: 'reg-1',
    scenarioId: 'scenario-1',
    sourceMissionId: 'mission-1',
    firingUnitId: 'unit-1',
    data: { sourceCells: { 87: 6810 }, factors: { rk: 1 } },
  }, {
    id: 'mission-1',
    scenarioId: 'scenario-1',
    cffNumber: 7,
    targetNumber: 'AA1025',
    cff: { warningOrder: 'PRECISION REGISTRATION' },
    firingSheets: [{
      id: 'sheet-1',
      firingUnitId: 'unit-1',
      firingPointId: 'fp-1',
      cellValues: { 87: 6810, 89: 5837 },
      fireOrder: { unitToFire: 'BATTERY' },
    }],
    firingPointSetups: [{ id: 'setup-1', firingUnitId: 'unit-1', firingPointId: 'fp-1' }],
    fireOrderExecutions: [{
      id: 'execution-1', setupId: 'setup-1', firingUnitId: 'unit-1', firingPointId: 'fp-1', sequence: 1, status: 'ENDED', fireOrder: {},
    }],
    rounds: [{
      id: 'round-1',
      executionId: 'execution-1',
      firingUnitId: 'unit-1',
      firingPointId: 'fp-1',
      roundSeq: 1,
      corrections: { shotSpan: { start: 1, end: 1 } },
      computed: { df: 5837, qe: 439 },
      ammo: { count: 1 },
      gunDispatchRequired: true,
      gunEvidenceDispatches: [{
        id: 'dispatch-1',
        firingSheetId: 'sheet-1',
        firingUnitId: 'unit-1',
        firingPointId: 'fp-1',
        version: 1,
        sourceSignature: 'source-1',
        payload: { df: 5837, qe: 439 },
      }],
    }],
    fireEvents: [{
      id: 'fire-1',
      executionId: 'execution-1',
      firingUnitId: 'unit-1',
      firingPointId: 'fp-1',
      shotNumber: 1,
      source: 'FDO',
    }],
  });
  assert.equal(snapshot.sourceMissionId, 'mission-1');
  assert.equal(snapshot.mission.targetNumber, 'AA1025');
  assert.equal(snapshot.firingSheets[0].cellValues[89], 5837);
  assert.equal(snapshot.fireOrderExecutions[0].firingPointId, 'fp-1');
  assert.equal(snapshot.rounds[0].gunEvidenceDispatches[0].payload.df, 5837);
  assert.equal(snapshot.fireEvents[0].shotNumber, 1);
  assert.deepEqual(snapshot.sourceCells, { 87: 6810 });
});
