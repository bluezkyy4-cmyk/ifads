import test from 'node:test';
import assert from 'node:assert/strict';
import {
  gunIncomingAlertDedupKeys,
  matchesGunIncomingAlert,
  shouldSuppressGunlineEvidenceAlert,
} from './gunIncomingAlert.js';

const mapping = {
  scenarioId: 'scenario-1',
  firingUnitId: 'unit-1',
  gunNumber: 2,
  active: true,
};

test('matches an incoming alert only to the exact active Gun mapping', () => {
  const alert = { scenarioId: 'scenario-1', firingUnitId: 'unit-1', gunNumber: 2 };
  assert.equal(matchesGunIncomingAlert(alert, mapping), true);
  assert.equal(matchesGunIncomingAlert({ ...alert, gunNumber: 1 }, mapping), false);
  assert.equal(matchesGunIncomingAlert(alert, { ...mapping, active: false }), false);
});

test('matches an incoming alert from the mapped gun platoon child', () => {
  const splitMapping = {
    ...mapping,
    gunNumber: 5,
    firingUnit: {
      platoonUnits: [
        { id: 'unit-1-plt-1', gunMvvs: [{ gun: 1 }, { gun: 2 }, { gun: 3 }] },
        { id: 'unit-1-plt-2', gunMvvs: [{ gun: 4 }, { gun: 5 }, { gun: 6 }] },
      ],
    },
  };
  assert.equal(matchesGunIncomingAlert({
    scenarioId: 'scenario-1', firingUnitId: 'unit-1-plt-2', gunNumber: 5,
  }, splitMapping), true);
  assert.equal(matchesGunIncomingAlert({
    scenarioId: 'scenario-1', firingUnitId: 'unit-1-plt-1', gunNumber: 5,
  }, splitMapping), false);
});

test('creates command and dispatch deduplication keys', () => {
  assert.deepEqual(gunIncomingAlertDedupKeys({ commandId: 'command-1', dispatchId: 'dispatch-1' }), [
    'command:command-1',
    'dispatch:dispatch-1',
  ]);
});

test('suppresses the refresh-derived duplicate only while a direct alert is fresh', () => {
  const entries = new Map([
    ['dispatch:dispatch-1', 20_000],
    ['command:expired', 9_000],
  ]);
  assert.equal(shouldSuppressGunlineEvidenceAlert({
    commandId: 'command-1',
    record: { dispatchId: 'dispatch-1' },
  }, entries, 10_000), true);
  assert.equal(shouldSuppressGunlineEvidenceAlert({
    commandId: 'expired',
    isNewCommand: true,
  }, entries, 10_000), false);
  assert.equal(entries.has('command:expired'), false);
});
