import test from 'node:test';
import assert from 'node:assert/strict';
import {
  matchesAnyFireContext,
  matchesCommanderFireAlert,
  matchesGunFireAlert,
  matchesObserverFireAlert,
  matchesXoFireAlert,
} from './fireAlert.js';

const alert = {
  scenarioId: 'scenario-1',
  missionId: 'mission-1',
  firingUnitId: 'unit-1',
  firingPointId: 'fp-1',
  observerId: 'observer-1',
  eligibleGunNumbers: [1, 2],
};

test('operational context requires scenario, mission, Unit and FP to match', () => {
  assert.equal(matchesAnyFireContext(alert, [{
    scenarioId: 'scenario-1',
    missionId: 'mission-1',
    firingUnitId: 'unit-1',
    firingPointId: 'fp-1',
  }]), true);
  assert.equal(matchesAnyFireContext(alert, [{
    scenarioId: 'scenario-1',
    missionId: 'mission-1',
    firingUnitId: 'unit-other',
    firingPointId: 'fp-1',
  }]), false);
  assert.equal(matchesAnyFireContext(alert, [{
    scenarioId: 'scenario-1',
    missionId: 'mission-1',
    firingUnitId: 'unit-1',
    firingPointId: 'fp-other',
  }]), false);
});

test('Gun requires an eligible mapped gun and the visible target context', () => {
  const context = {
    mapping: { scenarioId: 'scenario-1', firingUnitId: 'unit-1', gunNumber: 2 },
    missionId: 'mission-1',
    firingPointId: 'fp-1',
  };
  assert.equal(matchesGunFireAlert(alert, context), true);
  assert.equal(matchesGunFireAlert(alert, {
    ...context,
    mapping: { ...context.mapping, gunNumber: 3 },
  }), false);
  assert.equal(matchesGunFireAlert(alert, { ...context, missionId: 'mission-other' }), false);
});

test('XO uses mapped Unit plus the visible mission and FP', () => {
  const context = {
    mapping: { scenarioId: 'scenario-1', firingUnitId: 'unit-1' },
    missionId: 'mission-1',
    firingPointId: 'fp-1',
  };
  assert.equal(matchesXoFireAlert(alert, context), true);
  assert.equal(matchesXoFireAlert(alert, { ...context, firingPointId: 'fp-other' }), false);
});

test('Observer is exact while Commander receives every FIRE in the open scenario', () => {
  assert.equal(matchesObserverFireAlert(alert, {
    scenarioId: 'scenario-1', observerId: 'observer-1',
  }), true);
  assert.equal(matchesObserverFireAlert(alert, {
    scenarioId: 'scenario-1', observerId: 'observer-other',
  }), false);
  assert.equal(matchesCommanderFireAlert(alert, 'scenario-1'), true);
  assert.equal(matchesCommanderFireAlert(alert, 'scenario-other'), false);
});
