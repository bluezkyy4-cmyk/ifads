import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveDualAlertSides } from './dualAlertRouting.js';

const contexts = {
  left: { unitId: 'u-left', firingPointId: 'fp-left', fireStationId: 'fdc-left' },
  right: { unitId: 'u-right', firingPointId: 'fp-right', fireStationId: 'fdc-right' },
};

test('CFF without a destination FDC does not enter either DUAL side', () => {
  assert.deepEqual(resolveDualAlertSides({ scenarioId: 's1', missionId: 'm-new' }, {
    scenarioId: 's1', contexts, setups: [],
  }), []);
});

test('unlinked CFF follows the destination FDC selected by one DUAL side', () => {
  assert.deepEqual(resolveDualAlertSides({
    scenarioId: 's1', missionId: 'm-new', destinationFireStationId: 'fdc-471',
  }, {
    scenarioId: 's1',
    contexts: {
      left: { ...contexts.left, fireStationId: 'fdc-471' },
      right: { ...contexts.right, fireStationId: 'fdc-475' },
    },
    setups: [],
  }), ['left']);
});

test('a linked mission still routes strictly by its destination FDC', () => {
  assert.deepEqual(resolveDualAlertSides({
    scenarioId: 's1', missionId: 'm1', destinationFireStationId: 'fdc-left',
  }, {
    scenarioId: 's1',
    contexts,
    setups: [{ missionId: 'm1', firingPointId: 'fp-right', firingUnitId: 'u-right' }],
  }), ['left']);
});

test('Unit and FP fields do not route a CFF alert without its destination FDC', () => {
  assert.deepEqual(resolveDualAlertSides({
    scenarioId: 's1', missionId: 'm1', firingPointId: 'fp-left', firingUnitId: 'u-left',
  }, {
    scenarioId: 's1',
    contexts,
    setups: [{ missionId: 'm1', firingPointId: 'fp-right', firingUnitId: 'u-right' }],
  }), []);
});

test('alerts from another scenario do not enter the current DUAL surface', () => {
  assert.deepEqual(resolveDualAlertSides({ scenarioId: 's2', missionId: 'm1' }, {
    scenarioId: 's1', contexts, setups: [],
  }), []);
});

test('the focused side owns a CFF alert when both sides select the same FDC', () => {
  const sharedContexts = {
    left: { ...contexts.left, fireStationId: 'fdc-shared' },
    right: { ...contexts.right, fireStationId: 'fdc-shared' },
  };
  const alert = { scenarioId: 's1', missionId: 'm1', destinationFireStationId: 'fdc-shared' };
  assert.deepEqual(resolveDualAlertSides(alert, {
    scenarioId: 's1', contexts: sharedContexts, focusedSide: 'right',
  }), ['right']);
});

test('CFF destination wins over proxy delivery station', () => {
  assert.deepEqual(resolveDualAlertSides({
    scenarioId: 's1',
    destinationFireStationId: 'fdc-right',
    deliveryFireStationId: 'fdc-left',
  }, { scenarioId: 's1', contexts }), ['right']);
});
