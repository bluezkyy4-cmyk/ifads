const test = require('node:test');
const assert = require('node:assert/strict');
const {
  assertFiringUnitDeletionAllowed,
  normalizeFiringUnitIds,
  replaceStationFiringUnits,
  sameIds,
} = require('../src/services/fireStationFiringUnits');

test('normalizes assignment ids and compares them without ordering differences', () => {
  assert.deepEqual(normalizeFiringUnitIds([' unit-b ', 'unit-a', 'unit-b', null]), ['unit-b', 'unit-a']);
  assert.equal(sameIds(['unit-a', 'unit-b'], ['unit-b', 'unit-a']), true);
});

test('station assignment requires at least one Firing Unit', async () => {
  await assert.rejects(
    replaceStationFiringUnits({}, {
      stationId: 'fdc-a',
      scenarioId: 'scenario-1',
      firingUnitIds: [],
    }),
    (error) => error.status === 400 && error.code === 'FDC_FIRING_UNIT_REQUIRED'
  );
});

test('higher FDC may keep no direct unit when lower-level scope is available', async () => {
  const calls = [];
  const client = {
    fireStation: {
      findFirst: async () => ({ id: 'fdc-higher', firingUnits: [] }),
    },
    firingUnit: {
      findMany: async () => [],
      updateMany: async (args) => {
        calls.push(args);
        return { count: 0 };
      },
    },
  };
  const result = await replaceStationFiringUnits(client, {
    stationId: 'fdc-higher',
    scenarioId: 'scenario-1',
    firingUnitIds: [],
    allowEmpty: true,
  });
  assert.deepEqual(result, []);
  assert.equal(calls.length, 2);
});

test('station assignment rejects a Firing Unit already owned by another FDC', async () => {
  const client = {
    fireStation: {
      findFirst: async () => ({ id: 'fdc-a', firingUnits: [{ id: 'unit-a' }] }),
    },
    firingUnit: {
      findMany: async () => [{
        id: 'unit-b',
        scenarioId: 'scenario-1',
        fireStationId: 'fdc-b',
        callSign: 'B2',
      }],
    },
  };
  await assert.rejects(
    replaceStationFiringUnits(client, {
      stationId: 'fdc-a',
      scenarioId: 'scenario-1',
      firingUnitIds: ['unit-b'],
      expectedFiringUnitIds: ['unit-a'],
    }),
    (error) => error.status === 409 && error.code === 'FIRING_UNIT_ALREADY_ASSIGNED'
  );
});

test('station assignment replaces direct units atomically through the supplied client', async () => {
  const calls = [];
  const client = {
    fireStation: {
      findFirst: async () => ({ id: 'fdc-a', firingUnits: [{ id: 'unit-a' }] }),
    },
    firingUnit: {
      findMany: async () => [
        { id: 'unit-b', scenarioId: 'scenario-1', fireStationId: null },
        { id: 'unit-c', scenarioId: 'scenario-1', fireStationId: 'fdc-a' },
      ],
      updateMany: async (args) => {
        calls.push(args);
        return { count: args.data.fireStationId ? 2 : 1 };
      },
    },
  };
  const result = await replaceStationFiringUnits(client, {
    stationId: 'fdc-a',
    scenarioId: 'scenario-1',
    firingUnitIds: ['unit-b', 'unit-c'],
    expectedFiringUnitIds: ['unit-a'],
  });
  assert.deepEqual(result, ['unit-b', 'unit-c']);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].data.fireStationId, null);
  assert.equal(calls[1].data.fireStationId, 'fdc-a');
});

test('deleting the last direct Firing Unit of an FDC is blocked', async () => {
  const client = {
    firingUnit: {
      findUnique: async () => ({ id: 'unit-a', fireStationId: 'fdc-a' }),
      count: async () => 0,
    },
  };
  await assert.rejects(
    assertFiringUnitDeletionAllowed(client, 'unit-a'),
    (error) => error.status === 409 && error.code === 'FDC_LAST_FIRING_UNIT'
  );
});
