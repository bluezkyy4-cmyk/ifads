import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mergeOperationalAlerts,
  matchesGunOperationalAlert,
  removeOperationalAlert,
  resolveDualOperationalAlertSides,
  shouldCenterDualOperationalAlert,
} from './operationalAlerts.js';

test('Gun operational routing requires Scenario, Unit, Gun, and active FP', () => {
  const mapping = {
    scenarioId: 's1',
    firingUnitId: 'u1',
    gunNumber: 2,
    firingUnit: { activeFiringPointId: 'fp-active' },
  };
  const base = {
    audience: 'GUN',
    scenarioId: 's1',
    firingUnitId: 'u1',
    gunNumber: 2,
    eventType: 'EVIDENCE_DISPATCHED',
  };
  assert.equal(matchesGunOperationalAlert({ ...base, firingPointId: 'fp-active' }, mapping), true);
  assert.equal(matchesGunOperationalAlert({ ...base, firingPointId: 'fp-other' }, mapping), false);
  assert.equal(matchesGunOperationalAlert({ ...base, gunNumber: 3, firingPointId: 'fp-active' }, mapping), false);
  assert.equal(matchesGunOperationalAlert({ ...base, scenarioId: 's2', firingPointId: 'fp-active' }, mapping), false);
});

test('Gun active-FP clear alert matches a cleared active FP only', () => {
  const alert = {
    audience: 'GUN',
    scenarioId: 's1',
    firingUnitId: 'u1',
    gunNumber: 1,
    firingPointId: null,
    eventType: 'ACTIVE_FIRING_POINT_CHANGED',
  };
  assert.equal(matchesGunOperationalAlert(alert, {
    scenarioId: 's1', firingUnitId: 'u1', gunNumber: 1, firingUnit: { activeFiringPointId: null },
  }), true);
  assert.equal(matchesGunOperationalAlert(alert, {
    scenarioId: 's1', firingUnitId: 'u1', gunNumber: 1, firingUnit: { activeFiringPointId: 'fp1' },
  }), false);
});

test('newer alert revisions replace the same persistent card', () => {
  const current = [{ alertId: 'a1', revision: 1, title: 'READY 1/4' }];
  const merged = mergeOperationalAlerts(current, { alertId: 'a1', revision: 2, title: 'READY 2/4' });
  assert.equal(merged.length, 1);
  assert.equal(merged[0].revision, 2);
  assert.equal(merged[0].title, 'READY 2/4');
});

test('an acknowledgement removes only the revision that was tapped', () => {
  const current = [{ alertId: 'a1', revision: 3 }, { alertId: 'a2', revision: 1 }];
  assert.deepEqual(removeOperationalAlert(current, 'a1', 2), current);
  assert.deepEqual(removeOperationalAlert(current, 'a1', 3), [{ alertId: 'a2', revision: 1 }]);
});

test('DUAL operational alerts enter only the side selecting the exact Unit', () => {
  const routing = {
    scenarioId: 's1',
    contexts: {
      left: { unitId: 'u-left' },
      right: { unitId: 'u-right' },
    },
  };
  assert.deepEqual(resolveDualOperationalAlertSides({ scenarioId: 's1', firingUnitId: 'u-right' }, routing), ['right']);
  assert.deepEqual(resolveDualOperationalAlertSides({ scenarioId: 's1', firingUnitId: 'u-other' }, routing), []);
  assert.deepEqual(resolveDualOperationalAlertSides({ scenarioId: 's2', firingUnitId: 'u-right' }, routing), []);
});

test('DUAL operational routing uses exact FP and shows all matching Unit panels without focus gating', () => {
  const routing = {
    scenarioId: 's1',
    focusedSide: 'right',
    contexts: {
      left: { unitId: 'u1', firingPointId: 'fp-left' },
      right: { unitId: 'u1', firingPointId: 'fp-right' },
    },
  };
  assert.deepEqual(resolveDualOperationalAlertSides({
    scenarioId: 's1', firingUnitId: 'u1', firingPointId: 'fp-right',
  }, routing), ['right']);
  assert.deepEqual(resolveDualOperationalAlertSides({
    scenarioId: 's1', firingUnitId: 'u1', firingPointId: null,
  }, routing), ['left', 'right']);
});

test('Unit context wins over a conflicting delivery FDC', () => {
  const routing = {
    scenarioId: 's1',
    contexts: {
      left: { fireStationId: 'fdc-2', unitId: 'u-left' },
      right: { fireStationId: 'fdc-3', unitId: 'u-right' },
    },
  };
  assert.deepEqual(resolveDualOperationalAlertSides({
    scenarioId: 's1',
    deliveryFireStationId: 'fdc-3',
    firingUnitId: 'u-left',
  }, routing), ['left']);
  assert.deepEqual(resolveDualOperationalAlertSides({
    scenarioId: 's1', deliveryFireStationId: 'fdc-1',
  }, routing), []);
});

test('group and multi-unit alerts stay in the DUAL center deck', () => {
  const routing = {
    scenarioId: 's1',
    contexts: {
      left: { fireStationId: 'fdc-left', unitId: 'u-left', firingPointId: 'fp-left' },
      right: { fireStationId: 'fdc-right', unitId: 'u-right', firingPointId: 'fp-right' },
    },
  };
  ['GROUP', 'MULTI_UNIT'].forEach((scope) => {
    const alert = {
      scenarioId: 's1',
      scope,
      deliveryFireStationId: 'fdc-left',
      firingUnitId: 'u-left',
      firingPointId: 'fp-left',
    };
    assert.deepEqual(resolveDualOperationalAlertSides(alert, routing), []);
    assert.equal(shouldCenterDualOperationalAlert(alert, routing), true);
  });
});

test('authorized group alerts enter the DUAL center deck even when Higher FDC is not selected on a side', () => {
  const routing = {
    scenarioId: 's1',
    contexts: {
      left: { fireStationId: 'fdc-left' },
      right: { fireStationId: 'fdc-right' },
    },
  };
  assert.equal(shouldCenterDualOperationalAlert({
    scenarioId: 's1', scope: 'GROUP', actionFireStationId: 'fdc-unselected',
  }, routing), true);
  assert.equal(shouldCenterDualOperationalAlert({
    scenarioId: 's2', scope: 'GROUP', actionFireStationId: 'fdc-left',
  }, routing), false);
});

test('DUAL Unit state uses exact Unit and FP before a shared delivery station', () => {
  const alert = {
    scenarioId: 's1',
    scope: 'UNIT',
    deliveryFireStationId: 'fdc-shared',
    firingUnitId: 'u-right',
    firingPointId: 'fp-right',
  };
  const sides = resolveDualOperationalAlertSides(alert, {
    scenarioId: 's1',
    focusedSide: 'left',
    contexts: {
      left: { fireStationId: 'fdc-shared', unitId: 'u-left', firingPointId: 'fp-left' },
      right: { fireStationId: 'fdc-shared', unitId: 'u-right', firingPointId: 'fp-right' },
    },
  });
  assert.deepEqual(sides, ['right']);
});

test('DUAL Unit and FP routing uses the selected workspace in both CONTROL and MIRROR', () => {
  const routing = {
    scenarioId: 's1',
    contexts: {
      left: {
        workspaceMode: 'control',
        unitId: 'u-control',
        firingPointId: 'fp-control',
      },
      right: {
        workspaceMode: 'mirror',
        unitId: 'u-mirror',
        firingPointId: 'fp-mirror',
      },
    },
  };
  assert.deepEqual(resolveDualOperationalAlertSides({
    scenarioId: 's1', firingUnitId: 'u-control', firingPointId: 'fp-control',
  }, routing), ['left']);
  assert.deepEqual(resolveDualOperationalAlertSides({
    scenarioId: 's1', firingUnitId: 'u-mirror', firingPointId: 'fp-mirror',
  }, routing), ['right']);
});
