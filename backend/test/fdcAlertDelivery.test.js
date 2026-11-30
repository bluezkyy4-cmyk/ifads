const test = require('node:test');
const assert = require('node:assert/strict');
const {
  DELIVERY_POLICY_BRANCH_UPWARD,
  DELIVERY_POLICY_EXACT,
  DELIVERY_POLICY_UPWARD,
  acknowledgeStationDelivery,
  emitPersonalizedAlert,
  findOwnedFireStationIds,
  resolveAlertDeliveriesForUser,
  resolveFdcAlertStationDeliveries,
} = require('../src/services/fdcAlertDelivery');

const edges = [
  { parentFireStationId: 'fdc-1', childFireStationId: 'fdc-2' },
  { parentFireStationId: 'fdc-1', childFireStationId: 'fdc-3' },
  { parentFireStationId: 'fdc-3', childFireStationId: 'fdc-4' },
];
const owners = [
  { fireStationId: 'fdc-1', userId: 'fdo-1' },
  { fireStationId: 'fdc-2', userId: 'fdo-2' },
  { fireStationId: 'fdc-3', userId: 'fdo-3' },
  { fireStationId: 'fdc-3', userId: 'computer-3' },
  { fireStationId: 'fdc-4', userId: 'fdo-4' },
];

function client() {
  const writes = [];
  return {
    writes,
    fdcHierarchyEdge: { findMany: async () => edges },
    fireStationOwner: {
      findMany: async ({ where }) => owners.filter((item) => (
        (where.fireStationId?.in ? where.fireStationId.in.includes(item.fireStationId) : true)
        && (where.userId ? item.userId === where.userId : true)
      )),
      findFirst: async ({ where }) => {
        const owner = owners.find((item) => item.userId === where.userId);
        return owner ? { fireStationId: owner.fireStationId } : null;
      },
    },
    fireStation: { findFirst: async () => null, findMany: async () => [] },
    fdcAlertStationAcknowledgement: {
      findMany: async () => [],
      upsert: async (args) => {
        writes.push(args);
        return {
          ...args.create,
          acknowledgedAt: new Date('2026-11-22T10:00:00.000Z'),
        };
      },
    },
  };
}

test('alert delivery travels to ancestors and the target subtree without entering sibling branches', async () => {
  const deliveries = await resolveFdcAlertStationDeliveries(client(), 'scenario-1', 'fdc-3');
  assert.deepEqual(deliveries.map((item) => [item.fireStationId, item.deliveryMode]), [
    ['fdc-3', 'ACTION'],
    ['fdc-1', 'WATCH'],
    ['fdc-4', 'WATCH'],
  ]);
  assert.equal(deliveries.some((item) => item.fireStationId === 'fdc-2'), false);
});

test('Gunline state policies keep local alerts exact and group alerts upward-only', async () => {
  const exact = await resolveFdcAlertStationDeliveries(client(), 'scenario-1', 'fdc-3', {
    deliveryPolicy: DELIVERY_POLICY_EXACT,
  });
  assert.deepEqual(exact.map((item) => item.fireStationId), ['fdc-3']);

  const upward = await resolveFdcAlertStationDeliveries(client(), 'scenario-1', 'fdc-3', {
    deliveryPolicy: DELIVERY_POLICY_UPWARD,
  });
  assert.deepEqual(upward.map((item) => item.fireStationId), ['fdc-3', 'fdc-1']);
  assert.equal(upward.some((item) => item.fireStationId === 'fdc-4'), false);
});

test('branch-upward delivery keeps one explicit Lower branch plus Higher chain and excludes siblings', async () => {
  const deliveries = await resolveFdcAlertStationDeliveries(client(), 'scenario-1', 'fdc-1', {
    deliveryPolicy: DELIVERY_POLICY_BRANCH_UPWARD,
    branchFireStationId: 'fdc-4',
  });
  assert.deepEqual(deliveries.map((item) => [item.fireStationId, item.deliveryMode]), [
    ['fdc-4', 'WATCH'],
    ['fdc-3', 'WATCH'],
    ['fdc-1', 'ACTION'],
  ]);
  assert.equal(deliveries.some((item) => item.fireStationId === 'fdc-2'), false);

  const unrelatedBranch = await resolveFdcAlertStationDeliveries(client(), 'scenario-1', 'fdc-3', {
    deliveryPolicy: DELIVERY_POLICY_BRANCH_UPWARD,
    branchFireStationId: 'fdc-2',
  });
  assert.deepEqual(unrelatedBranch.map((item) => item.fireStationId), ['fdc-3', 'fdc-1']);
});

test('Higher FDO receives an exact Lower alert only as a requested DUAL proxy', async () => {
  const dual = await resolveAlertDeliveriesForUser(client(), {
    user: { id: 'fdo-1', role: 'FDO' },
    source: 'OPERATIONAL',
    alertId: 'unit-state-1',
    scenarioId: 'scenario-1',
    actionFireStationId: 'fdc-3',
    requestedFireStationIds: ['fdc-3'],
    deliveryPolicy: DELIVERY_POLICY_EXACT,
    surface: 'DUAL',
  });
  assert.deepEqual(dual.map((item) => ({
    station: item.deliveryFireStationId,
    mode: item.deliveryMode,
    proxy: item.isProxyAcknowledgement,
  })), [{ station: 'fdc-3', mode: 'ACTION', proxy: true }]);

  const hub = await resolveAlertDeliveriesForUser(client(), {
    user: { id: 'fdo-1', role: 'FDO' },
    source: 'OPERATIONAL',
    alertId: 'unit-state-1',
    scenarioId: 'scenario-1',
    actionFireStationId: 'fdc-3',
    requestedFireStationIds: ['fdc-3'],
    deliveryPolicy: DELIVERY_POLICY_EXACT,
    surface: 'HUB',
  });
  assert.deepEqual(hub, []);
});

test('Higher FDO may acknowledge an exact Lower alert from DUAL but a sibling FDO may not', async () => {
  const acknowledged = await acknowledgeStationDelivery(client(), {
    user: { id: 'fdo-1', role: 'FDO' },
    source: 'OPERATIONAL',
    alertId: 'unit-state-1',
    missionId: 'mission-1',
    scenarioId: 'scenario-1',
    actionFireStationId: 'fdc-3',
    deliveryFireStationId: 'fdc-3',
    deliveryPolicy: DELIVERY_POLICY_EXACT,
    surface: 'DUAL',
  });
  assert.equal(acknowledged.fireStationId, 'fdc-3');
  assert.equal(acknowledged.acknowledgedByFireStationId, 'fdc-1');

  assert.equal(await acknowledgeStationDelivery(client(), {
    user: { id: 'fdo-2', role: 'FDO' },
    source: 'OPERATIONAL',
    alertId: 'unit-state-1',
    missionId: 'mission-1',
    scenarioId: 'scenario-1',
    actionFireStationId: 'fdc-3',
    deliveryFireStationId: 'fdc-3',
    deliveryPolicy: DELIVERY_POLICY_EXACT,
    surface: 'DUAL',
  }), null);
});

test('DUAL CFF exposes only owned deliveries and never creates a requested Lower proxy', async () => {
  const deliveries = await resolveAlertDeliveriesForUser(client(), {
    user: { id: 'fdo-1', role: 'FDO' },
    source: 'CFF',
    alertId: 'cff:mission-1',
    scenarioId: 'scenario-1',
    actionFireStationId: 'fdc-3',
    requestedFireStationIds: ['fdc-2', 'fdc-3'],
  });
  assert.deepEqual(deliveries.map((item) => ({
    station: item.deliveryFireStationId,
    mode: item.deliveryMode,
    proxy: item.isProxyAcknowledgement,
  })), [
    { station: 'fdc-1', mode: 'WATCH', proxy: false },
  ]);
});

test('recipient FDO may acknowledge another recipient station but Computer and sibling FDO may not', async () => {
  const prisma = client();
  const acknowledged = await acknowledgeStationDelivery(prisma, {
    user: { id: 'fdo-1', role: 'FDO' },
    source: 'CFF',
    alertId: 'cff:mission-1',
    missionId: 'mission-1',
    scenarioId: 'scenario-1',
    actionFireStationId: 'fdc-3',
    deliveryFireStationId: 'fdc-3',
  });
  assert.equal(acknowledged.fireStationId, 'fdc-3');
  assert.equal(acknowledged.acknowledgedByFireStationId, 'fdc-1');
  assert.equal(prisma.writes.length, 1);

  assert.equal(await acknowledgeStationDelivery(client(), {
    user: { id: 'computer-3', role: 'COMPUTER' },
    source: 'CFF', alertId: 'cff:mission-1', missionId: 'mission-1', scenarioId: 'scenario-1',
    actionFireStationId: 'fdc-3', deliveryFireStationId: 'fdc-1',
  }), null);
  assert.equal(await acknowledgeStationDelivery(client(), {
    user: { id: 'fdo-2', role: 'FDO' },
    source: 'CFF', alertId: 'cff:mission-1', missionId: 'mission-1', scenarioId: 'scenario-1',
    actionFireStationId: 'fdc-3', deliveryFireStationId: 'fdc-3',
  }), null);
});

test('alert ownership lookup returns every FDC owned by the same operator', async () => {
  const prisma = client();
  prisma.fireStationOwner.findMany = async ({ where }) => {
    if (where.userId === 'fdo-many') {
      return [{ fireStationId: 'fdc-1' }, { fireStationId: 'fdc-3' }];
    }
    return owners.filter((item) => (
      (where.fireStationId?.in ? where.fireStationId.in.includes(item.fireStationId) : true)
      && (where.userId ? item.userId === where.userId : true)
    ));
  };
  assert.deepEqual(
    await findOwnedFireStationIds(prisma, 'fdo-many', 'scenario-1'),
    ['fdc-1', 'fdc-3']
  );
});

test('acknowledgement-only delivery emits one WATCH alert per user across owned stations', async () => {
  const prisma = client();
  prisma.fireStationOwner.findMany = async ({ where }) => {
    const duplicateOwnerRows = [
      { fireStationId: 'fdc-3', userId: 'fdo-many' },
      { fireStationId: 'fdc-1', userId: 'fdo-many' },
    ];
    return duplicateOwnerRows.filter((item) => where.fireStationId.in.includes(item.fireStationId));
  };
  prisma.user = { findMany: async () => [{ id: 'fdo-many' }, { id: 'commander-1' }] };
  const emissions = [];
  const io = {
    toUser: (userId) => ({
      emit: (eventName, payload) => emissions.push({ userId, eventName, payload }),
    }),
  };

  await emitPersonalizedAlert(prisma, io, {
    eventName: 'mission:fire-alert',
    scenarioId: 'scenario-1',
    actionFireStationId: 'fdc-3',
    payload: { eventId: 'fire-1' },
    deliveryModeOverride: 'WATCH',
    dedupePerUser: true,
  });

  assert.deepEqual(emissions.map((item) => [
    item.userId,
    item.payload.deliveryMode,
  ]), [
    ['fdo-many', 'WATCH'],
    ['commander-1', 'WATCH'],
  ]);
});

test('new FDC owner receives only alerts occurring after the ownership assignment', async () => {
  const prisma = client();
  prisma.fireStationOwner.findMany = async ({ where }) => ([{
    fireStationId: 'fdc-3',
    userId: 'fdo-new',
    createdAt: new Date('2026-11-30T03:00:00.000Z'),
  }].filter((item) => (
    (!where.fireStationId?.in || where.fireStationId.in.includes(item.fireStationId))
    && (!where.userId || where.userId === item.userId)
  )));

  const beforeAssignment = await resolveAlertDeliveriesForUser(prisma, {
    user: { id: 'fdo-new', role: 'FDO' },
    source: 'CFF',
    alertId: 'cff:old',
    scenarioId: 'scenario-1',
    actionFireStationId: 'fdc-3',
    occurredAt: '2026-11-30T02:59:59.000Z',
  });
  const afterAssignment = await resolveAlertDeliveriesForUser(prisma, {
    user: { id: 'fdo-new', role: 'FDO' },
    source: 'CFF',
    alertId: 'cff:new',
    scenarioId: 'scenario-1',
    actionFireStationId: 'fdc-3',
    occurredAt: '2026-11-30T03:00:01.000Z',
  });

  assert.deepEqual(beforeAssignment, []);
  assert.deepEqual(afterAssignment.map((item) => [
    item.deliveryFireStationId,
    item.deliveryMode,
  ]), [['fdc-3', 'ACTION']]);
});
