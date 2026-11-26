import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeCffAlerts, removeCffAlert, sortCffAlerts } from './cffAlertQueue.js';

test('orders CFF alerts oldest first and deduplicates one mission', () => {
  const later = { missionId: 'm2', createdAt: '2026-11-18T10:02:00.000Z', observerLabel: 'B' };
  const earlier = { missionId: 'm1', createdAt: '2026-11-18T10:01:00.000Z', observerLabel: 'A' };
  assert.deepEqual(sortCffAlerts([later, earlier]).map((item) => item.missionId), ['m1', 'm2']);
  const merged = mergeCffAlerts([earlier, later], { ...earlier, destinationLabel: 'FDC-1' });
  assert.equal(merged.length, 2);
  assert.equal(merged[0].destinationLabel, 'FDC-1');
});

test('acknowledging one CFF advances without clearing the remaining queue', () => {
  const alerts = [{ missionId: 'm1' }, { missionId: 'm2' }];
  assert.deepEqual(removeCffAlert(alerts, 'cff:m1'), [{ missionId: 'm2' }]);
});

test('keeps multiple Observer events for the same mission and removes only one event', () => {
  const first = { alertId: 'event-1', missionId: 'm1', createdAt: '2026-11-18T10:01:00.000Z' };
  const second = { alertId: 'event-2', missionId: 'm1', createdAt: '2026-11-18T10:02:00.000Z' };
  const alerts = mergeCffAlerts([first], second);
  assert.deepEqual(alerts.map((item) => item.alertId), ['event-1', 'event-2']);
  assert.deepEqual(removeCffAlert(alerts, 'event-1'), [second]);
});

test('keeps one station delivery per alert and removes only the acknowledged station', () => {
  const action = { alertId: 'cff:m1', deliveryFireStationId: 'fdc-3', deliveryMode: 'ACTION' };
  const watch = { alertId: 'cff:m1', deliveryFireStationId: 'fdc-1', deliveryMode: 'WATCH' };
  const alerts = mergeCffAlerts([watch], action);
  assert.equal(alerts.length, 2);
  assert.deepEqual(removeCffAlert(alerts, 'cff:m1::fdc-1'), [action]);
});
