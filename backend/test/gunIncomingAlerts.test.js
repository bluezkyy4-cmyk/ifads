const test = require('node:test');
const assert = require('node:assert/strict');
const {
  buildGunIncomingAlert,
  emitGunIncomingAlerts,
} = require('../src/services/gunIncomingAlerts');

function command(id, gunNumber, overrides = {}) {
  return {
    id,
    scenarioId: 'scenario-1',
    missionId: 'mission-1',
    firingUnitId: 'unit-1',
    firingPointId: 'fp-1',
    gunNumber,
    targetNumber: 'AA1031',
    ...overrides,
  };
}

test('builds a Gun-only incoming alert from the exact command scope', () => {
  const alert = buildGunIncomingAlert({
    command: command('command-1', 2),
    kind: 'EVIDENCE',
    shotNumber: 6,
    dispatchId: 'dispatch-1',
    isUpdated: true,
    sentAt: '2026-11-18T06:00:00.000Z',
    eventId: 'event-1',
  });
  assert.deepEqual(alert, {
    eventId: 'event-1',
    kind: 'EVIDENCE',
    scenarioId: 'scenario-1',
    missionId: 'mission-1',
    firingUnitId: 'unit-1',
    firingPointId: 'fp-1',
    gunNumber: 2,
    commandId: 'command-1',
    targetNumber: 'AA1031',
    shotNumber: 6,
    dispatchId: 'dispatch-1',
    isUpdated: true,
    sentAt: '2026-11-18T06:00:00.000Z',
  });
});

test('emits only to active Gun Users mapped to recipient commands', async () => {
  const emissions = [];
  const queries = [];
  const io = {
    toUser: (userId) => ({
      emit: (event, payload) => emissions.push({ userId, event, payload }),
    }),
  };
  const client = {
    gunlineDeviceMapping: {
      findMany: async (args) => {
        queries.push(args);
        return [{
          userId: 'gun-user-2',
          scenarioId: 'scenario-1',
          firingUnitId: 'unit-1',
          gunNumber: 2,
        }];
      },
    },
  };
  const emitted = await emitGunIncomingAlerts(io, client, {
    commands: [command('command-1', 1), command('command-2', 2)],
    kind: 'FIRE_ORDER',
    shotNumber: 1,
    eventId: 'issue-1',
  });

  assert.equal(queries.length, 1);
  assert.equal(queries[0].where.active, true);
  assert.deepEqual(queries[0].where.OR, [
    { scenarioId: 'scenario-1', firingUnitId: 'unit-1', gunNumber: 1 },
    { scenarioId: 'scenario-1', firingUnitId: 'unit-1', gunNumber: 2 },
  ]);
  assert.equal(emissions.length, 1);
  assert.equal(emissions[0].userId, 'gun-user-2');
  assert.equal(emissions[0].event, 'gunline:incoming-alert');
  assert.equal(emissions[0].payload.commandId, 'command-2');
  assert.equal(emissions[0].payload.eventId, 'issue-1:command-2');
  assert.equal(emitted.length, 1);
});

test('does not query or emit when no valid Gun command exists', async () => {
  let queries = 0;
  const emitted = await emitGunIncomingAlerts(
    { toUser: () => ({ emit() {} }) },
    { gunlineDeviceMapping: { findMany: async () => { queries += 1; return []; } } },
    { commands: [{ id: 'missing-scope' }], kind: 'FIRE_ORDER' },
  );
  assert.deepEqual(emitted, []);
  assert.equal(queries, 0);
});
