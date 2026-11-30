import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildObserverExecutionMission,
  findObserverExecution,
  hasMultipleObserverExecutions,
  observerExecutionContextPayload,
  observerExecutionRangeLabel,
  observerExecutionSequenceLabel,
} from './observerExecutionHistory.js';

test('Observer execution labels use stable # numbering only when a target has multiple histories', () => {
  const mission = { executionCount: 3 };
  assert.equal(hasMultipleObserverExecutions(mission), true);
  assert.equal(observerExecutionRangeLabel(mission), '#3 ครั้ง');
  assert.equal(observerExecutionSequenceLabel({ sequence: 2 }, 3), '#2');
  assert.equal(observerExecutionSequenceLabel({ sequence: 1 }, 1), '');
});

test('Observer writes carry only the selected # Unit + FP execution context', () => {
  assert.deepEqual(observerExecutionContextPayload({
    firingUnitId: 'unit-1',
    firingPointId: 'fp-1',
    pendingObservationShots: [3],
  }), { firingUnitId: 'unit-1', firingPointId: 'fp-1' });
  assert.deepEqual(observerExecutionContextPayload({ fireSignal: {
    firingUnitId: 'unit-3',
    firingPointId: 'fp-3',
  } }), { firingUnitId: 'unit-3', firingPointId: 'fp-3' });
  assert.deepEqual(observerExecutionContextPayload({ firingUnitId: 'unit-only' }), {});
});

test('Selecting # history scopes Record rounds and FIRE signal without changing mission identity', () => {
  const mission = {
    id: 'm1',
    targetNumber: 'AA1054',
    rounds: [{ id: 'current' }],
    fireSignal: { firingUnitId: 'current-unit' },
    executionCount: 2,
  };
  const execution = {
    executionKey: 'exact:u1:fp1',
    sequence: 1,
    rounds: [{ id: 'historical' }],
    fireSignal: { firingUnitId: 'u1', firingPointId: 'fp1' },
  };
  const selected = buildObserverExecutionMission(mission, execution, 2);
  assert.equal(selected.id, 'm1');
  assert.equal(selected.targetNumber, 'AA1054');
  assert.deepEqual(selected.rounds, [{ id: 'historical' }]);
  assert.equal(selected.fireSignal.firingUnitId, 'u1');
  assert.equal(selected.observerExecution.sequence, 1);
  assert.equal(selected.observerExecutionCount, 2);
  assert.deepEqual(mission.rounds, [{ id: 'current' }]);
});

test('Execution lookup matches the exact Unit + FP key', () => {
  const rows = [{ executionKey: 'exact:u1:fp1' }, { executionKey: 'exact:u2:fp2' }];
  assert.equal(findObserverExecution(rows, 'exact:u2:fp2'), rows[1]);
  assert.equal(findObserverExecution(rows, 'exact:u2:fp9'), null);
});
