import test from 'node:test';
import assert from 'node:assert/strict';
import { applyDualEntityActivation, resolveEntityActivationContext } from './entityActivation.js';

function fixture() {
  const setup = {
    id: 'setup-1',
    missionId: 'mission-1',
    firingPointId: 'fp-1',
    firingUnitId: 'unit-1',
    controls: {
      issuedFireOrder: {
        computationSnapshot: {
          controls: { firingPointId: 'fp-1', selectedFiringUnitId: 'unit-1' },
        },
      },
    },
  };
  const scenario = {
    firingUnits: [{ id: 'unit-1' }, { id: 'unit-2' }],
    firingPoints: [{ id: 'fp-1' }, { id: 'fp-2' }],
    missionFiringPointSetups: [setup],
  };
  const missions = [{ id: 'mission-1', firingPointSetups: [setup], cff: {} }];
  return { scenario, missions, setup };
}

test('resolves only the current issued Unit, FP, and Target relationship', () => {
  const { scenario, missions } = fixture();
  const resolved = resolveEntityActivationContext({
    scenario,
    missions,
    scenarioSetups: scenario.missionFiringPointSetups,
    request: { missionId: 'mission-1', firingPointId: 'fp-1', firingUnitId: 'unit-1' },
  });
  assert.equal(resolved.mission.id, 'mission-1');
  assert.equal(resolved.point.id, 'fp-1');
  assert.equal(resolved.unit.id, 'unit-1');
  assert.throws(() => resolveEntityActivationContext({
    scenario,
    missions,
    scenarioSetups: scenario.missionFiringPointSetups,
    request: { missionId: 'mission-1', firingPointId: 'fp-1', firingUnitId: 'unit-2' },
  }), /หน่วยยิง/);
});

test('applies Entity activation only to the requested DUAL panel', () => {
  const contexts = {
    scope: 'scenario:user:ready',
    left: { unitId: 'old-left', firingPointId: 'old-fp-left', missionId: 'old-target-left', targetPositionId: 'manual-left', listMode: 'cff' },
    right: { unitId: 'old-right', firingPointId: 'old-fp-right', missionId: 'old-target-right', targetPositionId: 'manual-right', listMode: 'cff' },
  };
  const request = { firingUnitId: 'unit-1', firingPointId: 'fp-1', missionId: 'mission-1' };
  const next = applyDualEntityActivation(contexts, 'dual-right', request);
  assert.deepEqual(next.left, contexts.left);
  assert.deepEqual(next.right, {
    ...contexts.right,
    unitId: 'unit-1',
    firingPointId: 'fp-1',
    missionId: 'mission-1',
    targetPositionId: '',
    listMode: 'target',
  });
  assert.equal(next.scope, contexts.scope);
});
