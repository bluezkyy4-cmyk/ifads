const test = require('node:test');
const assert = require('node:assert/strict');
const {
  buildObserverFireAlertPayload,
  canUserReceiveObserverFireAlert,
  createObserverFireAlert,
  emitObserverFireAlert,
  listPendingObserverFireAlerts,
} = require('../src/services/observerFireAlerts');

const firedAt = new Date('2026-11-18T12:00:00.000Z');
const alert = {
  id: 'alert-1',
  fireEventId: 'fire-1',
  scenarioId: 'scenario-1',
  missionId: 'mission-1',
  observerId: 'observer-1',
  shotNumber: 8,
  targetLabel: 'AA1040',
  source: 'GUNLINE',
  fireEvent: { firingUnit: { callSign: 'GUNNER', unitName: 'ร้อย.ป.1' } },
  observer: { callSign: 'EAGLE', name: 'ชุดตรวจการณ์ 1' },
  firedAt,
  createdAt: firedAt,
};

test('canonical fire event creates one persistent Observer alert with stable scope', async () => {
  let upsertArgs;
  const client = {
    observer: { findFirst: async () => ({ id: 'observer-1' }) },
    observerFireAlert: {
      upsert: async (args) => {
        upsertArgs = args;
        return { id: 'alert-1', ...args.create };
      },
    },
  };
  const result = await createObserverFireAlert(client, {
    fireEvent: {
      id: 'fire-1', scenarioId: 'scenario-1', missionId: 'mission-1', shotNumber: 8,
      source: 'GUNLINE', firedAt,
    },
    mission: {
      id: 'mission-1', targetNumber: 'AA1040', cff: { observerId: 'observer-1' },
    },
  });
  assert.equal(upsertArgs.where.fireEventId, 'fire-1');
  assert.equal(upsertArgs.create.observerId, 'observer-1');
  assert.equal(upsertArgs.create.shotNumber, 8);
  assert.equal(result.targetLabel, 'AA1040');
});

test('missing or stale Observer identity never blocks FIRE with an invalid alert', async () => {
  const client = {
    observer: { findFirst: async () => null },
    observerFireAlert: { upsert: async () => assert.fail('must not create an alert') },
  };
  const result = await createObserverFireAlert(client, {
    fireEvent: {
      id: 'fire-1', scenarioId: 'scenario-1', missionId: 'mission-1', shotNumber: 8,
      source: 'GUNLINE', firedAt,
    },
    mission: { id: 'mission-1', cff: { observerId: 'observer-stale' } },
  });
  assert.equal(result, null);
});

test('pending alerts are limited to the active mapped Observer and oldest first', async () => {
  let findArgs;
  const client = {
    observerUserMapping: {
      findUnique: async () => ({
        userId: 'user-1', scenarioId: 'scenario-1', observerId: 'observer-1', active: true,
      }),
    },
    observerFireAlert: {
      findMany: async (args) => {
        findArgs = args;
        return [alert, { ...alert, id: 'alert-2', fireEventId: 'fire-2', shotNumber: 9 }];
      },
    },
  };
  const result = await listPendingObserverFireAlerts(client, { id: 'user-1', role: 'OBSERVER' });
  assert.deepEqual(findArgs.where, {
    scenarioId: 'scenario-1',
    observerId: 'observer-1',
    acknowledgements: { none: { userId: 'user-1' } },
  });
  assert.deepEqual(findArgs.orderBy, [{ firedAt: 'asc' }, { id: 'asc' }]);
  assert.deepEqual(result.map((item) => item.shotNumber), [8, 9]);
  assert.equal(result[0].source, 'OBSERVER_FIRE');
  assert.deepEqual(result[0].recipient, { callSign: 'EAGLE', unitName: 'ชุดตรวจการณ์ 1' });
  assert.deepEqual(result[0].sender, { callSign: 'GUNNER', unitName: 'ร้อย.ป.1' });
});

test('acknowledgement authorization requires the exact active Observer mapping', () => {
  const user = { id: 'user-1', role: 'OBSERVER' };
  const mapping = {
    userId: 'user-1', scenarioId: 'scenario-1', observerId: 'observer-1', active: true,
  };
  assert.equal(canUserReceiveObserverFireAlert(user, mapping, alert), true);
  assert.equal(canUserReceiveObserverFireAlert(user, { ...mapping, observerId: 'observer-2' }, alert), false);
  assert.equal(canUserReceiveObserverFireAlert(user, { ...mapping, active: false }, alert), false);
  assert.equal(canUserReceiveObserverFireAlert({ ...user, role: 'FDO' }, mapping, alert), false);
});

test('Observer fire alert emits only to exact active mapped user rooms', async () => {
  const emissions = [];
  const client = {
    observerUserMapping: {
      findMany: async (args) => {
        assert.deepEqual(args.where, {
          scenarioId: 'scenario-1', observerId: 'observer-1', active: true,
        });
        return [{ userId: 'user-1' }, { userId: 'user-1' }];
      },
    },
  };
  const io = {
    toUser: (userId) => ({
      emit: (event, payload) => emissions.push([userId, event, payload.alertId]),
    }),
  };
  const recipients = await emitObserverFireAlert(client, io, alert);
  assert.deepEqual(recipients, ['user-1']);
  assert.deepEqual(emissions, [['user-1', 'observer:fire-alert', 'alert-1']]);
  assert.equal(buildObserverFireAlertPayload(alert).targetNumber, 'AA1040');
  assert.deepEqual(buildObserverFireAlertPayload(alert).recipient, { callSign: 'EAGLE', unitName: 'ชุดตรวจการณ์ 1' });
  assert.deepEqual(buildObserverFireAlertPayload(alert).sender, { callSign: 'GUNNER', unitName: 'ร้อย.ป.1' });
});

test('Observer FIRE alert payload carries its exact execution context', () => {
  const payload = buildObserverFireAlertPayload({
    id: 'observer-alert-1',
    fireEventId: 'fire-event-1',
    scenarioId: 'scenario-1',
    missionId: 'mission-1',
    observerId: 'observer-1',
    shotNumber: 4,
    targetLabel: 'AA1044 #2',
    source: 'GUNLINE',
    firedAt: new Date('2026-11-30T08:00:00.000Z'),
    createdAt: new Date('2026-11-30T08:00:01.000Z'),
    fireEvent: {
      executionId: 'execution-2',
      firingUnitId: 'unit-2',
      firingPointId: 'fp-2',
      firingUnit: { callSign: 'B2', unitName: 'ร้อย.ป.2' },
    },
    observer: { callSign: 'OBS-1', name: 'ผตน.1' },
  });

  assert.equal(payload.executionId, 'execution-2');
  assert.equal(payload.firingUnitId, 'unit-2');
  assert.equal(payload.firingPointId, 'fp-2');
  assert.equal(payload.missionId, 'mission-1');
  assert.equal(payload.targetNumber, 'AA1044 #2');
});

test('legacy Observer FIRE alert payload keeps nullable execution context', () => {
  const payload = buildObserverFireAlertPayload({
    id: 'observer-alert-legacy',
    scenarioId: 'scenario-1',
    missionId: 'mission-1',
    observerId: 'observer-1',
    shotNumber: 1,
    targetLabel: 'AA1001',
    source: 'GUNLINE',
  });

  assert.equal(payload.executionId, null);
  assert.equal(payload.firingUnitId, null);
  assert.equal(payload.firingPointId, null);
});
