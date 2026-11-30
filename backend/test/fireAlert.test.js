const test = require('node:test');
const assert = require('node:assert/strict');
const {
  buildFireAlert,
  emitFireAlert,
  getFireAlertRecipientUserIds,
} = require('../src/services/fireAlert');

function command(gunNumber, adjustingGunNumber = null) {
  return {
    missionId: 'mission-1',
    firingUnitId: 'unit-1',
    firingPointId: 'fp-1',
    gunNumber,
    commandData: adjustingGunNumber
      ? { isAdjustFire: true, adjustingGunNumber }
      : {},
  };
}

test('fire alert carries exact mission scope and eligible gun recipients', () => {
  const alert = buildFireAlert({
    mission: {
      id: 'mission-1',
      scenarioId: 'scenario-1',
      targetNumber: 'TGT 101',
      cff: { observerId: 'observer-1' },
    },
    commands: [command(1, 1), command(2, 1)],
    firingUnitId: 'unit-1',
    firingPointId: 'fp-1',
    shotNumber: 2,
    source: 'GUNLINE',
    triggerRole: 'GUN',
    triggerGunNumber: 1,
    observerFireConfirmed: true,
    eventId: 'alert-1',
    firedAt: '2026-11-16T08:00:00.000Z',
  });

  assert.equal(alert.eventId, 'alert-1');
  assert.equal(alert.scenarioId, 'scenario-1');
  assert.equal(alert.missionId, 'mission-1');
  assert.equal(alert.firingUnitId, 'unit-1');
  assert.equal(alert.firingPointId, 'fp-1');
  assert.equal(alert.observerId, 'observer-1');
  assert.deepEqual(alert.eligibleGunNumbers, [1]);
  assert.equal(alert.triggerGunNumber, 1);
  assert.equal(alert.targetNumber, 'TGT 101');
  assert.equal(alert.observerFireConfirmed, true);
});

test('fire alert recipient queries stay inside Unit, scenario and Observer mapping', async () => {
  const calls = [];
  const client = {
    gunlineDeviceMapping: {
      findMany: async (args) => {
        calls.push(['gun', args.where]);
        return [{ userId: 'gun-user' }];
      },
    },
    xoUserMapping: {
      findMany: async (args) => {
        calls.push(['xo', args.where]);
        return [{ userId: 'xo-user' }];
      },
    },
    observerUserMapping: {
      findMany: async (args) => {
        calls.push(['observer', args.where]);
        return [{ userId: 'observer-user' }];
      },
    },
  };
  const recipients = await getFireAlertRecipientUserIds(client, {
    scenarioId: 'scenario-1',
    firingUnitId: 'unit-1',
    observerId: 'observer-1',
    eligibleGunNumbers: [1, 3],
    observerFireConfirmed: true,
  });
  assert.deepEqual(recipients, {
    gunUserIds: ['gun-user'],
    xoUserIds: ['xo-user'],
    observerUserIds: ['observer-user'],
  });
  assert.deepEqual(calls[0][1], {
    scenarioId: 'scenario-1',
    firingUnitId: 'unit-1',
    gunNumber: { in: [1, 3] },
    active: true,
  });
  assert.deepEqual(calls[1][1], {
    scenarioId: 'scenario-1',
    firingUnitId: 'unit-1',
    active: true,
  });
  assert.deepEqual(calls[2][1], {
    scenarioId: 'scenario-1',
    observerId: 'observer-1',
    active: true,
  });
});

test('fire alert sends FDC one WATCH-only notice at the firing Unit station and keeps mapped role recipients unchanged', async () => {
  const emissions = [];
  const io = {
    to: (room) => ({ emit: (event, payload) => emissions.push([
      room, event, payload.eventId, payload.recipient, payload.sender, payload.deliveryMode,
    ]) }),
    toUser: (userId) => ({ emit: (event, payload) => emissions.push([
      `user:${userId}`, event, payload.eventId, payload.recipient, payload.sender, payload.deliveryMode,
    ]) }),
  };
  const client = {
    gunlineDeviceMapping: { findMany: async () => [{ userId: 'gun-user' }] },
    xoUserMapping: { findMany: async () => [{ userId: 'xo-user' }] },
    observerUserMapping: { findMany: async () => [{ userId: 'observer-user' }] },
    firingUnit: {
      findUnique: async () => ({
        callSign: 'GUNNER',
        unitName: 'ร้อย.ป.1',
        fireStationId: 'fdc-unit',
        fireStation: { callSign: 'FDC-UNIT', unitName: 'ศปย.หน่วยยิง' },
      }),
    },
    fireMission: {
      findUnique: async () => ({
        cff: { destination: { callSign: 'FDC-1', unitName: 'ศปย.1' } },
        destinationFireStationId: 'fdc-1',
        destinationFireStation: { callSign: 'FDC-1', unitName: 'ศปย.1' },
      }),
    },
    fdcHierarchyEdge: {
      findMany: async () => [{ parentFireStationId: 'fdc-higher', childFireStationId: 'fdc-unit' }],
    },
    fireStationOwner: {
      findMany: async () => ([
        { fireStationId: 'fdc-unit', userId: 'fdo-user' },
        { fireStationId: 'fdc-higher', userId: 'fdo-user' },
      ]),
    },
    user: { findMany: async () => [{ id: 'admin-user' }] },
  };
  await emitFireAlert(io, client, {
    eventId: 'alert-1',
    scenarioId: 'scenario-1',
    missionId: 'mission-1',
    firingUnitId: 'unit-1',
    observerId: 'observer-1',
    eligibleGunNumbers: [1],
    observerFireConfirmed: true,
  });
  const staffRecipient = { callSign: 'FDC-UNIT', unitName: 'ศปย.หน่วยยิง' };
  const mappedRecipient = { callSign: 'FDC-1', unitName: 'ศปย.1' };
  const sender = { callSign: 'GUNNER', unitName: 'ร้อย.ป.1' };
  assert.deepEqual(emissions, [
    ['user:fdo-user', 'mission:fire-alert', 'alert-1', staffRecipient, sender, 'WATCH'],
    ['user:admin-user', 'mission:fire-alert', 'alert-1', staffRecipient, sender, 'WATCH'],
    ['user:gun-user', 'mission:fire-alert', 'alert-1', mappedRecipient, sender, undefined],
    ['user:xo-user', 'mission:fire-alert', 'alert-1', mappedRecipient, sender, undefined],
    ['user:observer-user', 'mission:fire-alert', 'alert-1', mappedRecipient, sender, undefined],
  ]);
});

test('Observer does not receive a per-gun FIRE alert before the canonical shot is confirmed', async () => {
  let observerQueries = 0;
  const client = {
    gunlineDeviceMapping: { findMany: async () => [] },
    xoUserMapping: { findMany: async () => [] },
    observerUserMapping: {
      findMany: async () => {
        observerQueries += 1;
        return [{ userId: 'observer-user' }];
      },
    },
  };
  const recipients = await getFireAlertRecipientUserIds(client, {
    scenarioId: 'scenario-1',
    firingUnitId: 'unit-1',
    observerId: 'observer-1',
    eligibleGunNumbers: [1],
    observerFireConfirmed: false,
  });
  assert.deepEqual(recipients.observerUserIds, []);
  assert.equal(observerQueries, 0);
});
