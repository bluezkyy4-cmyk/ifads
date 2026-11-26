import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mergeObserverFireAlerts,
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
