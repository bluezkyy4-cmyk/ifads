import test from 'node:test';
import assert from 'node:assert/strict';
import {
  countObserverFireAlertsByMission,
  countObserverFireAlertsForExecution,
  matchesObserverFireAlertContext,
  mergeObserverFireAlerts,
  observerFireAlertExecutionKey,
  observerFireAlertIdentity,
  removeObserverFireAlert,
  sortObserverFireAlerts,
} from './observerFireAlertQueue.js';

const first = {
  alertId: 'alert-1', shotNumber: 8, firedAt: '2026-11-18T10:00:00.000Z',
};
const second = {
  alertId: 'alert-2', shotNumber: 9, firedAt: '2026-11-18T10:01:00.000Z',
};

test('Observer FIRE queue sorts oldest first', () => {
  assert.deepEqual(sortObserverFireAlerts([second, first]).map((item) => item.alertId), [
    'alert-1', 'alert-2',
  ]);
});

test('Observer FIRE queue deduplicates socket and reconnect payloads by stable alert id', () => {
  const merged = mergeObserverFireAlerts([first], [second, { ...first, targetNumber: 'AA1040' }]);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].targetNumber, 'AA1040');
});

test('acknowledging one Observer FIRE alert advances the queue', () => {
  assert.deepEqual(removeObserverFireAlert([first, second], 'alert-1'), [second]);
  assert.equal(observerFireAlertIdentity({ eventId: 'legacy-alert' }), 'legacy-alert');
});

test('Observer FIRE context matches the selected mission and exact Unit plus FP', () => {
  const alert = {
    missionId: 'mission-1', firingUnitId: 'unit-1', firingPointId: 'fp-1',
  };
  assert.equal(observerFireAlertExecutionKey(alert), 'unit-1:fp-1');
  assert.equal(matchesObserverFireAlertContext(alert, {
    missionId: 'mission-1', firingUnitId: 'unit-1', firingPointId: 'fp-1',
  }), true);
  assert.equal(matchesObserverFireAlertContext(alert, {
    missionId: 'mission-1', firingUnitId: 'unit-2', firingPointId: 'fp-2',
  }), false);
  assert.equal(matchesObserverFireAlertContext(alert, {
    missionId: 'mission-2', firingUnitId: 'unit-1', firingPointId: 'fp-1',
  }), false);
});

test('legacy Observer FIRE alert falls back to mission identity', () => {
  assert.equal(matchesObserverFireAlertContext(
    { missionId: 'mission-1' },
    { missionId: 'mission-1', firingUnitId: 'unit-2', firingPointId: 'fp-2' },
  ), true);
});

test('counts only other-context alerts for menu and mission tags', () => {
  const alerts = [
    { alertId: 'a1', missionId: 'mission-1', firingUnitId: 'unit-1', firingPointId: 'fp-1' },
    { alertId: 'a2', missionId: 'mission-1', firingUnitId: 'unit-2', firingPointId: 'fp-2' },
    { alertId: 'a3', missionId: 'mission-2', firingUnitId: 'unit-3', firingPointId: 'fp-3' },
    { alertId: 'a4', missionId: 'mission-2', firingUnitId: 'unit-3', firingPointId: 'fp-3' },
  ];
  assert.deepEqual(countObserverFireAlertsByMission(alerts, {
    missionId: 'mission-1', firingUnitId: 'unit-1', firingPointId: 'fp-1',
  }), { 'mission-1': 1, 'mission-2': 2 });
  assert.equal(countObserverFireAlertsForExecution(alerts, 'mission-1', {
    firingUnitId: 'unit-2', firingPointId: 'fp-2',
  }), 1);
});
