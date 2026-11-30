import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterPreferredDualCffAlertDeliveries,
  resolveDualAlertSides,
  shouldGloballyBlockDualOwnerAction,
} from './dualAlertRouting.js';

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

test('a DUAL alert routes strictly by the action Fire Station carried in its payload', () => {
  assert.deepEqual(resolveDualAlertSides({
    scenarioId: 's1', missionId: 'm1', destinationFireStationId: 'fdc-left',
  }, {
    scenarioId: 's1',
    contexts,
    setups: [{ missionId: 'm1', firingPointId: 'fp-right', firingUnitId: 'u-right' }],
  }), ['left']);
});

test('Observer Unit and FP context routes before its delivery FDC', () => {
  assert.deepEqual(resolveDualAlertSides({
    scenarioId: 's1', missionId: 'm1', firingPointId: 'fp-left', firingUnitId: 'u-left',
  }, {
    scenarioId: 's1',
    contexts,
    setups: [{ missionId: 'm1', firingPointId: 'fp-right', firingUnitId: 'u-right' }],
  }), ['left']);
});

test('alerts from another scenario do not enter the current DUAL surface', () => {
  assert.deepEqual(resolveDualAlertSides({ scenarioId: 's2', missionId: 'm1' }, {
    scenarioId: 's1', contexts, setups: [],
  }), []);
});

test('both panels show an alert when both select the same FDC regardless of focus', () => {
  const sharedContexts = {
    left: { ...contexts.left, fireStationId: 'fdc-shared' },
    right: { ...contexts.right, fireStationId: 'fdc-shared' },
  };
  const alert = { scenarioId: 's1', missionId: 'm1', destinationFireStationId: 'fdc-shared' };
  assert.deepEqual(resolveDualAlertSides(alert, {
    scenarioId: 's1', contexts: sharedContexts, focusedSide: 'right',
  }), ['left', 'right']);
});

test('both panels show the same exact Unit and FP alert regardless of focus', () => {
  const sharedContexts = {
    left: { ...contexts.left, unitId: 'u-shared', firingPointId: 'fp-shared' },
    right: { ...contexts.right, unitId: 'u-shared', firingPointId: 'fp-shared' },
  };
  assert.deepEqual(resolveDualAlertSides({
    scenarioId: 's1',
    firingUnitId: 'u-shared',
    firingPointId: 'fp-shared',
    deliveryFireStationId: 'fdc-left',
    deliveryMode: 'WATCH',
  }, {
    scenarioId: 's1', contexts: sharedContexts, focusedSide: 'right',
  }), ['left', 'right']);
});

test('CFF destination wins over proxy delivery station', () => {
  assert.deepEqual(resolveDualAlertSides({
    scenarioId: 's1',
    destinationFireStationId: 'fdc-right',
    deliveryFireStationId: 'fdc-left',
    deliveryMode: 'ACTION',
  }, { scenarioId: 's1', contexts }), ['right']);
});

test('WATCH delivery uses the receiving Lower FDC panel when that panel is open', () => {
  assert.deepEqual(resolveDualAlertSides({
    scenarioId: 's1',
    source: 'OBSERVER_EVENT',
    routingBasis: 'MASS_FIRE_HIGHER_FDC',
    destinationFireStationId: 'fdc-higher',
    deliveryFireStationId: 'fdc-left',
    deliveryMode: 'WATCH',
  }, { scenarioId: 's1', contexts }), ['left']);
});

test('Observer execution alert stays in its exact panel even when Higher receives WATCH delivery', () => {
  assert.deepEqual(resolveDualAlertSides({
    scenarioId: 's1',
    source: 'OBSERVER_EVENT',
    routingBasis: 'EXECUTION_CONTEXT',
    destinationFireStationId: 'fdc-right',
    deliveryFireStationId: 'fdc-higher',
    deliveryMode: 'WATCH',
  }, { scenarioId: 's1', contexts }), ['right']);
});

test('direct ACTION for an FDC owned by the current operator blocks the whole DUAL surface', () => {
  assert.equal(shouldGloballyBlockDualOwnerAction({
    scenarioId: 's1',
    destinationFireStationId: 'fdc-higher',
    deliveryFireStationId: 'fdc-higher',
    deliveryMode: 'ACTION',
    isProxyAcknowledgement: false,
  }, { scenarioId: 's1' }), true);
});

test('WATCH and proxy ACTION deliveries never become full-page owner alerts', () => {
  const base = {
    scenarioId: 's1',
    destinationFireStationId: 'fdc-lower',
    deliveryFireStationId: 'fdc-higher',
  };
  assert.equal(shouldGloballyBlockDualOwnerAction({
    ...base,
    deliveryMode: 'WATCH',
  }, { scenarioId: 's1' }), false);
  assert.equal(shouldGloballyBlockDualOwnerAction({
    ...base,
    destinationFireStationId: 'fdc-higher',
    deliveryMode: 'ACTION',
    isProxyAcknowledgement: true,
  }, { scenarioId: 's1' }), false);
});

test('owner ACTION from another Scenario does not block the current DUAL surface', () => {
  assert.equal(shouldGloballyBlockDualOwnerAction({
    scenarioId: 's2',
    destinationFireStationId: 'fdc-higher',
    deliveryFireStationId: 'fdc-higher',
    deliveryMode: 'ACTION',
  }, { scenarioId: 's1' }), false);
});

test('CFF Higher WATCH follows the destination branch and suppresses a duplicate Lower proxy ACTION', () => {
  const routeData = {
    scenarioId: 's1',
    contexts: {
      left: { fireStationId: 'fdc-higher', unitId: 'unit-mv1' },
      right: { fireStationId: 'fdc-mv2', unitId: 'unit-mv2' },
    },
  };
  const watch = {
    source: 'CFF', alertId: 'cff:9', missionId: 'm9', scenarioId: 's1',
    destinationFireStationId: 'fdc-mv2', actionFireStationId: 'fdc-mv2',
    deliveryFireStationId: 'fdc-higher', deliveryMode: 'WATCH',
  };
  const action = {
    ...watch,
    deliveryFireStationId: 'fdc-mv2',
    deliveryMode: 'ACTION',
    isProxyAcknowledgement: true,
  };
  assert.deepEqual(resolveDualAlertSides(watch, routeData), ['right']);
  assert.deepEqual(resolveDualAlertSides(action, routeData), ['right']);
  assert.deepEqual(filterPreferredDualCffAlertDeliveries([watch, action], routeData), [watch]);
});

test('Higher WATCH remains visible and an unplaced duplicate proxy stays suppressed', () => {
  const routeData = {
    scenarioId: 's1',
    contexts: {
      left: { fireStationId: 'fdc-higher', unitId: 'unit-mv1' },
      right: { fireStationId: 'fdc-mv1', unitId: 'unit-mv1' },
    },
  };
  const watch = {
    source: 'CFF', alertId: 'cff:9', missionId: 'm9', scenarioId: 's1',
    destinationFireStationId: 'fdc-mv2', actionFireStationId: 'fdc-mv2',
    deliveryFireStationId: 'fdc-higher', deliveryMode: 'WATCH',
  };
  const unplacedAction = {
    ...watch,
    deliveryFireStationId: 'fdc-mv2',
    deliveryMode: 'ACTION',
    isProxyAcknowledgement: true,
  };
  assert.deepEqual(filterPreferredDualCffAlertDeliveries([watch, unplacedAction], routeData), [watch]);
});

test('ACTION delivery never suppresses WATCH delivery from a different CFF source', () => {
  const routeData = { scenarioId: 's1', contexts };
  const watch = {
    source: 'CFF', alertId: 'cff:8', missionId: 'm8', scenarioId: 's1',
    destinationFireStationId: 'fdc-left', deliveryFireStationId: 'fdc-left', deliveryMode: 'WATCH',
  };
  const action = {
    source: 'CFF', alertId: 'cff:9', missionId: 'm9', scenarioId: 's1',
    destinationFireStationId: 'fdc-right', deliveryFireStationId: 'fdc-right', deliveryMode: 'ACTION',
    isProxyAcknowledgement: true,
  };
  assert.deepEqual(filterPreferredDualCffAlertDeliveries([watch, action], routeData), [watch, action]);
});

test('direct owner CFF ACTION still suppresses its duplicate ancestor WATCH delivery', () => {
  const routeData = { scenarioId: 's1', contexts };
  const watch = {
    source: 'CFF', alertId: 'cff:9', missionId: 'm9', scenarioId: 's1',
    destinationFireStationId: 'fdc-right', deliveryFireStationId: 'fdc-left', deliveryMode: 'WATCH',
  };
  const action = {
    ...watch,
    deliveryFireStationId: 'fdc-right',
    deliveryMode: 'ACTION',
    isProxyAcknowledgement: false,
  };
  assert.deepEqual(filterPreferredDualCffAlertDeliveries([watch, action], routeData), [action]);
});
