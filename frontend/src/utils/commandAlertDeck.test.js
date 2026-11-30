import test from 'node:test';
import assert from 'node:assert/strict';
import {
  combineCommandAlerts,
  commandAlertIdentity,
  commandAlertKicker,
  commandAlertTone,
  matchesHubObserverAlert,
  matchesHubOperationalAlert,
} from './commandAlertDeck.js';

test('command deck combines sources and keeps the oldest alert in front', () => {
  const rows = combineCommandAlerts(
    [{ source: 'CFF', alertId: 'cff:m1', scenarioId: 's1', createdAt: '2026-11-20T09:00:02.000Z' }],
    [{ source: 'OPERATIONAL', alertId: 'o1', scenarioId: 's1', occurredAt: '2026-11-20T09:00:01.000Z' }],
  );
  assert.deepEqual(rows.map(commandAlertIdentity), ['operational:o1', 'observer:cff:m1']);
});

test('command deck keeps the newest revision without changing source identity', () => {
  const rows = combineCommandAlerts(
    [{ source: 'OPERATIONAL', alertId: 'o1', revision: 1, title: 'READY 1/4' }],
    [{ source: 'OPERATIONAL', alertId: 'o1', revision: 2, title: 'READY 2/4' }],
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].revision, 2);
  assert.equal(rows[0].title, 'READY 2/4');
});

test('command deck maps operational event types to distinct tones', () => {
  assert.equal(commandAlertTone({ eventType: 'GUN_FIRE_PROGRESS' }), 'fire');
  assert.equal(commandAlertTone({ eventType: 'GUN_READY_PROGRESS' }), 'ready');
  assert.equal(commandAlertTone({ eventType: 'GUN_UNIT_STATE', state: 'READY' }), 'ready');
  assert.equal(commandAlertTone({ eventType: 'GUN_GROUP_STATE', state: 'HOLD' }), 'hold');
  assert.equal(commandAlertTone({ eventType: 'FIRE_ORDER_ISSUED' }), 'dispatch');
  assert.equal(commandAlertTone({ eventType: 'END_OF_MISSION_RECEIVED' }), 'fire');
  assert.equal(commandAlertTone({ eventType: 'END_OF_MISSION' }), 'fire');
  assert.equal(commandAlertTone({ eventType: 'END_OF_MISSION_CANCELLED' }), 'dispatch');
  assert.equal(commandAlertTone({ eventType: 'ACTIVE_FIRING_POINT_CHANGED' }), 'dispatch');
  assert.equal(commandAlertTone({ source: 'CFF' }), 'incoming');
});

test('command deck uses Gun-specific kickers instead of generic fire status copy', () => {
  assert.equal(commandAlertKicker({
    eventType: 'END_OF_MISSION_RECEIVED',
    kicker: 'FIRE CONFIRMED',
  }), 'END OF MISSION');
  assert.equal(commandAlertKicker({ eventType: 'END_OF_MISSION' }), 'END OF MISSION');
  assert.equal(commandAlertKicker({ eventType: 'END_OF_MISSION_CANCELLED' }), 'END OF MISSION CANCELLED');
  assert.equal(commandAlertKicker({ eventType: 'ACTIVE_FIRING_POINT_CHANGED' }), 'FIRING POINT UPDATE');
  assert.equal(commandAlertKicker({ eventType: 'FIRE_ORDER_RECEIVED' }), 'FIRE COMMAND');
  assert.equal(commandAlertKicker({ eventType: 'GUN_GROUP_STATE', state: 'HOLD' }), 'GUNLINE STATUS');
});

test('HUB observer alerts match Scenario while operational alerts also match Unit and available FP', () => {
  const route = { scenarioId: 's1', firingUnitId: 'u1', firingPointId: 'fp1' };
  assert.equal(matchesHubObserverAlert({ scenarioId: 's1' }, route), true);
  assert.equal(matchesHubObserverAlert({ scenarioId: 's2' }, route), false);
  assert.equal(matchesHubOperationalAlert({ scenarioId: 's1', firingUnitId: 'u1', firingPointId: 'fp1' }, route), true);
  assert.equal(matchesHubOperationalAlert({ scenarioId: 's1', firingUnitId: 'u1', firingPointId: 'fp2' }, route), false);
  assert.equal(matchesHubOperationalAlert({ scenarioId: 's1', firingUnitId: 'u2', firingPointId: 'fp1' }, route), false);
  assert.equal(matchesHubOperationalAlert({
    scenarioId: 's1', deliveryMode: 'WATCH', firingUnitId: 'u2', firingPointId: 'fp2',
  }, route), true);
});
