const test = require('node:test');
const assert = require('node:assert/strict');
const {
  alertRecipientFireStationIds,
  ancestorFireStationIds,
  assertFireStationOperationalAuthority,
  assertGunlineSimulationAuthority,
  assertFiringUnitAllowedForMissionAuthority,
  assertMassFireFiringUnitsInHigherSubtree,
  assertFiringUnitAllowedForStation,
  descendantFireStationIds,
  firingUnitScopeForStation,
  stationOwnerUserIds,
  setHierarchyParent,
} = require('../src/services/fdcHierarchy');

const actors = {
  'fdo-a': { id: 'fdo-a', role: 'FDO', status: 'APPROVED' },
  'fdo-outside': { id: 'fdo-outside', role: 'FDO', status: 'APPROVED' },
  'computer-a': { id: 'computer-a', role: 'COMPUTER', status: 'APPROVED' },
  admin: { id: 'admin', role: 'ADMIN', status: 'APPROVED' },
};
const stations = new Set(['fdc-a', 'fdc-b', 'fdc-c', 'fdc-outside']);
const ownerships = {
  'fdo-a': ['fdc-a'],
  'computer-a': ['fdc-b'],
  'fdo-outside': ['fdc-outside'],
};

function hierarchyClient(edges) {
  const tx = {
    scenario: { findUnique: async () => ({ id: 'scenario-1' }) },
    fireStation: {
      findFirst: async ({ where }) => (stations.has(where.id) ? { id: where.id } : null),
      findMany: async () => [],
    },
    fireStationOwner: {
      findMany: async ({ where }) => (ownerships[where.userId] || [])
        .map((fireStationId) => ({ fireStationId })),
    },
    fdcHierarchyEdge: {
      findMany: async () => edges,
      findUnique: async ({ where }) => {
        const childId = where.scenarioId_childFireStationId.childFireStationId;
        return edges.find((edge) => edge.childFireStationId === childId) || null;
      },
      upsert: async ({ create, update, where }) => ({
        id: 'edge-new',
        ...create,
        ...update,
        childFireStationId: where.scenarioId_childFireStationId.childFireStationId,
      }),
      delete: async () => null,
    },
  };
  return { $transaction: async (callback) => callback(tx) };
}

test('FDC subtree contains every nested station', () => {
  const edges = [
    { parentFireStationId: 'fdc-a', childFireStationId: 'fdc-b' },
    { parentFireStationId: 'fdc-b', childFireStationId: 'fdc-c' },
  ];
  assert.deepEqual(descendantFireStationIds('fdc-a', edges), ['fdc-a', 'fdc-b', 'fdc-c']);
  assert.deepEqual(ancestorFireStationIds('fdc-c', edges), ['fdc-b', 'fdc-a']);
  assert.deepEqual(alertRecipientFireStationIds('fdc-b', [
    ...edges,
    { parentFireStationId: 'fdc-a', childFireStationId: 'fdc-outside' },
  ]), ['fdc-b', 'fdc-a', 'fdc-c']);
});

test('station owner ids prefer the canonical multi-owner association', () => {
  assert.deepEqual(stationOwnerUserIds({
    matchedUserId: null,
    ownerAssignments: [{ userId: 'fdo-a' }, { userId: 'computer-a' }],
  }), ['fdo-a', 'computer-a']);
  assert.deepEqual(stationOwnerUserIds({ matchedUserId: 'fdo-a' }), ['fdo-a']);
});

test('FDC firing-unit scope is the union of direct units in its full Lower Level subtree', async () => {
  const edges = [
    { parentFireStationId: 'fdc-a', childFireStationId: 'fdc-b' },
    { parentFireStationId: 'fdc-b', childFireStationId: 'fdc-c' },
  ];
  const units = [
    { id: 'unit-a', scenarioId: 'scenario-1', fireStationId: 'fdc-a' },
    { id: 'unit-b', scenarioId: 'scenario-1', fireStationId: 'fdc-b' },
    { id: 'unit-c', scenarioId: 'scenario-1', fireStationId: 'fdc-c' },
    { id: 'unit-outside', scenarioId: 'scenario-1', fireStationId: 'fdc-outside' },
  ];
  const client = {
    fireStation: {
      findFirst: async ({ where }) => (stations.has(where.id) ? { id: where.id } : null),
    },
    fdcHierarchyEdge: { findMany: async () => edges },
    firingUnit: {
      findMany: async ({ where }) => units.filter((unit) => (
        unit.scenarioId === where.scenarioId && where.fireStationId.in.includes(unit.fireStationId)
      )),
    },
  };

  assert.deepEqual(
    (await firingUnitScopeForStation(client, 'scenario-1', 'fdc-a')).map((unit) => unit.id),
    ['unit-a', 'unit-b', 'unit-c']
  );
  assert.equal(
    (await assertFiringUnitAllowedForStation(client, {
      scenarioId: 'scenario-1',
      fireStationId: 'fdc-a',
      firingUnitId: 'unit-c',
    })).id,
    'unit-c'
  );
  await assert.rejects(
    assertFiringUnitAllowedForStation(client, {
      scenarioId: 'scenario-1',
      fireStationId: 'fdc-a',
      firingUnitId: 'unit-outside',
    }),
    (error) => error.status === 409 && error.code === 'FDC_FIRING_UNIT_NOT_ALLOWED'
  );
});

test('Gunline simulation is limited to an owned FDC and its firing-unit subtree', async () => {
  const edges = [
    { parentFireStationId: 'fdc-a', childFireStationId: 'fdc-b' },
    { parentFireStationId: 'fdc-b', childFireStationId: 'fdc-c' },
  ];
  const units = [
    { id: 'unit-a', scenarioId: 'scenario-1', fireStationId: 'fdc-a' },
    { id: 'unit-c', scenarioId: 'scenario-1', fireStationId: 'fdc-c' },
    { id: 'unit-outside', scenarioId: 'scenario-1', fireStationId: 'fdc-outside' },
  ];
  const client = {
    fireStation: {
      findFirst: async ({ where }) => (stations.has(where.id) ? { id: where.id } : null),
      findMany: async () => [],
    },
    fireStationOwner: {
      findMany: async ({ where }) => (ownerships[where.userId] || [])
        .map((fireStationId) => ({ fireStationId })),
    },
    fdcHierarchyEdge: { findMany: async () => edges },
    firingUnit: {
      findMany: async ({ where }) => units.filter((unit) => (
        unit.scenarioId === where.scenarioId && where.fireStationId.in.includes(unit.fireStationId)
      )),
    },
  };

  assert.equal(await assertGunlineSimulationAuthority(client, {
    scenarioId: 'scenario-1',
    firingUnitId: 'unit-c',
    actor: actors['fdo-a'],
  }), 'fdc-a');
  assert.equal(await assertGunlineSimulationAuthority(client, {
    scenarioId: 'scenario-1',
    fireStationId: 'fdc-b',
    firingUnitId: 'unit-c',
    actor: actors['fdo-a'],
  }), 'fdc-b');
  assert.equal(await assertGunlineSimulationAuthority(client, {
    scenarioId: 'scenario-1',
    fireStationId: 'fdc-b',
    firingUnitId: 'unit-c',
    actor: actors.admin,
  }), 'fdc-b');
  await assert.rejects(assertGunlineSimulationAuthority(client, {
    scenarioId: 'scenario-1',
    firingUnitId: 'unit-c',
    actor: actors['fdo-outside'],
  }), (error) => error.status === 403 && error.code === 'GUNLINE_UNIT_OUT_OF_FDC_SCOPE');

  assert.equal(await assertGunlineSimulationAuthority(client, {
    scenarioId: 'scenario-1',
    fireStationId: 'fdc-b',
    firingUnitId: 'unit-c',
    actor: actors['fdo-a'],
    surface: 'DUAL_CONTROL',
  }), 'fdc-b');
  await assert.rejects(assertGunlineSimulationAuthority(client, {
    scenarioId: 'scenario-1',
    firingUnitId: 'unit-c',
    actor: actors['fdo-a'],
    surface: 'DUAL_CONTROL',
  }), (error) => error.status === 400 && error.code === 'GUNLINE_FDC_REQUIRED');
  assert.equal(await assertGunlineSimulationAuthority(client, {
    scenarioId: 'scenario-1',
    fireStationId: 'fdc-b',
    firingUnitId: 'unit-c',
    actor: actors['computer-a'],
    surface: 'DUAL_CONTROL',
  }), 'fdc-b');
  await assert.rejects(assertGunlineSimulationAuthority(client, {
    scenarioId: 'scenario-1',
    fireStationId: 'fdc-b',
    firingUnitId: 'unit-c',
    actor: actors['fdo-outside'],
    surface: 'DUAL_CONTROL',
  }), (error) => error.status === 403 && error.code === 'FDC_OPERATION_OUT_OF_SCOPE');
});

test('operational authority accepts owned descendants and rejects unrelated or unmapped FDC users', async () => {
  const edges = [
    { parentFireStationId: 'fdc-a', childFireStationId: 'fdc-b' },
    { parentFireStationId: 'fdc-b', childFireStationId: 'fdc-c' },
  ];
  const client = {
    fireStation: {
      findFirst: async ({ where }) => (stations.has(where.id) ? { id: where.id } : null),
      findMany: async () => [],
    },
    fireStationOwner: {
      findMany: async ({ where }) => (ownerships[where.userId] || [])
        .map((fireStationId) => ({ fireStationId })),
    },
    fdcHierarchyEdge: { findMany: async () => edges },
  };

  assert.deepEqual(await assertFireStationOperationalAuthority(client, {
    scenarioId: 'scenario-1',
    fireStationId: 'fdc-c',
    actor: actors['fdo-a'],
  }), {
    fireStationId: 'fdc-c',
    operatorFireStationId: 'fdc-a',
    authorityRootFireStationIds: ['fdc-a'],
  });
  await assert.rejects(assertFireStationOperationalAuthority(client, {
    scenarioId: 'scenario-1',
    fireStationId: 'fdc-c',
    actor: actors['fdo-outside'],
  }), (error) => error.status === 403 && error.code === 'FDC_OPERATION_OUT_OF_SCOPE');
  await assert.rejects(assertFireStationOperationalAuthority(client, {
    scenarioId: 'scenario-1',
    fireStationId: 'fdc-c',
    actor: { id: 'unmapped', role: 'FDO' },
  }), (error) => error.status === 403 && error.code === 'FDC_OPERATION_OUT_OF_SCOPE');
});

test('Higher FDC owner may use sibling Lower Level firing units for a subordinate mission', async () => {
  const edges = [
    { parentFireStationId: 'fdc-a', childFireStationId: 'fdc-b' },
    { parentFireStationId: 'fdc-a', childFireStationId: 'fdc-c' },
  ];
  const units = [
    { id: 'unit-b', scenarioId: 'scenario-1', fireStationId: 'fdc-b' },
    { id: 'unit-c', scenarioId: 'scenario-1', fireStationId: 'fdc-c' },
  ];
  const ownedByUser = {
    'fdo-higher': ['fdc-a'],
    'fdo-b': ['fdc-b'],
  };
  const client = {
    fireStation: {
      findFirst: async ({ where }) => (stations.has(where.id) ? { id: where.id } : null),
      findMany: async () => [],
    },
    fireStationOwner: {
      findMany: async ({ where }) => (ownedByUser[where.userId] || [])
        .map((fireStationId) => ({ fireStationId })),
    },
    fdcHierarchyEdge: { findMany: async () => edges },
    firingUnit: {
      findMany: async ({ where }) => units.filter((unit) => (
        unit.scenarioId === where.scenarioId && where.fireStationId.in.includes(unit.fireStationId)
      )),
    },
  };

  assert.equal(
    (await assertFiringUnitAllowedForMissionAuthority(client, {
      scenarioId: 'scenario-1',
      destinationFireStationId: 'fdc-b',
      firingUnitId: 'unit-c',
      actor: { id: 'fdo-higher', role: 'FDO' },
    })).id,
    'unit-c'
  );
  await assert.rejects(
    assertFiringUnitAllowedForMissionAuthority(client, {
      scenarioId: 'scenario-1',
      destinationFireStationId: 'fdc-b',
      firingUnitId: 'unit-c',
      actor: { id: 'fdo-b', role: 'FDO' },
    }),
    (error) => error.status === 409 && error.code === 'FDC_FIRING_UNIT_NOT_ALLOWED'
  );
  await assert.rejects(
    assertFiringUnitAllowedForMissionAuthority(client, {
      scenarioId: 'scenario-1',
      destinationFireStationId: 'fdc-b',
      firingUnitId: 'unit-b',
      actor: { id: 'unmapped', role: 'FDO' },
    }),
    (error) => error.status === 409 && error.code === 'FDC_FIRING_UNIT_NOT_ALLOWED'
  );
});

test('Mass Fire authorizes both sibling Units from the selected Higher FDC subtree', () => {
  const edges = [
    { parentFireStationId: 'fdc-higher', childFireStationId: 'fdc-left' },
    { parentFireStationId: 'fdc-higher', childFireStationId: 'fdc-right' },
  ];
  assert.equal(assertMassFireFiringUnitsInHigherSubtree({
    higherFireStationId: 'fdc-higher',
    firingUnits: [
      { id: 'unit-left', fireStationId: 'fdc-left' },
      { id: 'unit-right', fireStationId: 'fdc-right' },
    ],
    edges,
  }), true);

  assert.throws(() => assertMassFireFiringUnitsInHigherSubtree({
    higherFireStationId: 'fdc-higher',
    firingUnits: [
      { id: 'unit-left', fireStationId: 'fdc-left' },
      { id: 'unit-outside', fireStationId: 'fdc-outside' },
    ],
    edges,
  }), (error) => error.status === 409 && error.code === 'MASS_FIRE_UNIT_OUTSIDE_SUBTREE');
});

test('FDO may attach a station only under their owned authority subtree', async () => {
  const edges = [{
    id: 'edge-1',
    scenarioId: 'scenario-1',
    parentFireStationId: 'fdc-a',
    childFireStationId: 'fdc-b',
  }];
  const result = await setHierarchyParent(hierarchyClient(edges), {
    scenarioId: 'scenario-1',
    childFireStationId: 'fdc-c',
    parentFireStationId: 'fdc-b',
    expectedParentFireStationId: null,
    actor: actors['fdo-a'],
  });
  assert.equal(result.parentFireStationId, 'fdc-b');

  await assert.rejects(
    setHierarchyParent(hierarchyClient(edges), {
      scenarioId: 'scenario-1',
      childFireStationId: 'fdc-c',
      parentFireStationId: 'fdc-outside',
      expectedParentFireStationId: null,
      actor: actors['fdo-a'],
    }),
    /นอกสายบังคับบัญชา/
  );
});

test('station hierarchy rejects self-parenting and descendant cycles', async () => {
  await assert.rejects(
    setHierarchyParent(hierarchyClient([]), {
      scenarioId: 'scenario-1',
      childFireStationId: 'fdc-a',
      parentFireStationId: 'fdc-a',
      expectedParentFireStationId: null,
      actor: actors.admin,
    }),
    /ตนเอง/
  );

  const edges = [{
    id: 'edge-1',
    scenarioId: 'scenario-1',
    parentFireStationId: 'fdc-a',
    childFireStationId: 'fdc-b',
  }];
  await assert.rejects(
    setHierarchyParent(hierarchyClient(edges), {
      scenarioId: 'scenario-1',
      childFireStationId: 'fdc-a',
      parentFireStationId: 'fdc-b',
      expectedParentFireStationId: null,
      actor: actors.admin,
    }),
    /subtree ของตนเอง/
  );
});
