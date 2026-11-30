const test = require('node:test');
const assert = require('node:assert/strict');
const {
  buildObserverMissionAlertPayload,
  canUserReceiveObserverMissionAlert,
  createObserverMissionAlert,
  describeObserverMissionEvent,
  listPendingObserverMissionAlerts,
  listPendingObserverMissionAlertsForScenario,
  shotDetail,
} = require('../src/services/observerMissionAlerts');

function createAlertPrisma({ executionFireStationId = 'fdc-execution' } = {}) {
  let createdData = null;
  const stations = {
    'fdc-original': {
      id: 'fdc-original', scenarioId: 'scenario-1', callSign: 'OLD', unitName: 'ศอย.เดิม',
      matchedUserId: null, ownerAssignments: [],
    },
    'fdc-execution': {
      id: 'fdc-execution', scenarioId: 'scenario-1', callSign: 'TEST-473-2', unitName: 'ศอย.ทดสอบ 473 มว.2',
      matchedUserId: null, ownerAssignments: [],
    },
    'fdc-higher': {
      id: 'fdc-higher', scenarioId: 'scenario-1', callSign: 'พัน.ป.47', unitName: 'ศอย.พัน.ป.47',
      matchedUserId: null, ownerAssignments: [],
    },
  };
  const prisma = {
    scenario: { findUnique: async () => ({ name: 'ทดสอบระบบ' }) },
    firingUnit: {
      findFirst: async ({ where }) => (
        where.id === 'unit-473-2' && where.scenarioId === 'scenario-1'
          ? { fireStationId: executionFireStationId }
          : null
      ),
    },
    fireStation: { findUnique: async ({ where }) => stations[where.id] || null },
    observerMissionAlert: {
      create: async ({ data }) => {
        createdData = data;
        return {
          ...data,
          occurredAt: new Date('2026-11-27T03:17:36.586Z'),
          fireStation: stations[data.fireStationId] || null,
          mission: { cff: { observer: { callSign: 'obs2', unitName: 'obs222222' } } },
        };
      },
    },
  };
  return { prisma, getCreatedData: () => createdData };
}

const alert = {
  id: 'alert-1',
  scenarioId: 'scenario-1',
  missionId: 'mission-1',
  fireStationId: 'fdc-1',
  eventType: 'CORRECTION_SAVED',
  occurredAt: new Date('2026-11-18T09:00:00.000Z'),
  fireStation: {
    id: 'fdc-1',
    scenarioId: 'scenario-1',
    matchedUserId: 'fdo-1',
    callSign: 'FDC-1',
    unitName: 'ศปย.1',
  },
  mission: { cff: { observer: { callSign: 'EAGLE', name: 'ชุดตรวจการณ์ 1' } } },
  payload: {
    title: 'ผู้ตรวจการณ์ส่งผลการแก้',
    targetLabel: 'AA1031',
    observerLabel: 'EAGLE',
    destinationLabel: 'FDC-1',
  },
};

function hierarchyPrisma(alerts = [alert], ownershipRows = null) {
  const ownerships = ownershipRows || [
    { fireStationId: 'fdc-1', userId: 'fdo-1' },
    { fireStationId: 'fdc-2', userId: 'computer-1' },
  ];
  return {
    observerMissionAlert: { findMany: async () => alerts },
    observerMissionAlertAcknowledgement: { findUnique: async () => null },
    fdcHierarchyEdge: {
      findMany: async () => [{
        parentFireStationId: 'fdc-1',
        childFireStationId: 'fdc-2',
      }],
    },
    fireStationOwner: {
      findMany: async ({ where }) => ownerships
        .filter((item) => (
          (!where.fireStationId?.in || where.fireStationId.in.includes(item.fireStationId))
          && (!where.userId || where.userId === item.userId)
        )),
      findFirst: async ({ where }) => {
        const found = ownerships.find((item) => item.userId === where.userId);
        return found ? { fireStationId: found.fireStationId } : null;
      },
    },
    fireStation: { findFirst: async () => null, findMany: async () => [] },
    fdcAlertStationAcknowledgement: { findMany: async () => [] },
    user: { findMany: async ({ where }) => (where.id.in || []).map((id) => ({ id })) },
  };
}

test('legacy Observer alerts stay on the captured station and its Higher chain without child branches', async () => {
  const prisma = hierarchyPrisma();
  assert.equal(await canUserReceiveObserverMissionAlert(prisma, { id: 'fdo-1', role: 'FDO' }, alert), true);
  assert.equal(await canUserReceiveObserverMissionAlert(prisma, { id: 'computer-1', role: 'COMPUTER' }, alert), false);
  assert.equal(await canUserReceiveObserverMissionAlert(prisma, { id: 'fdo-2', role: 'FDO' }, alert), false);
  assert.equal(await canUserReceiveObserverMissionAlert(prisma, { id: 'admin', role: 'ADMIN' }, { ...alert, fireStationId: null }), true);
  assert.equal(await canUserReceiveObserverMissionAlert(prisma, { id: 'commander', role: 'COMMANDER' }, { ...alert, fireStationId: null }), true);
  assert.equal(await canUserReceiveObserverMissionAlert(prisma, { id: 'fdo-1', role: 'FDO' }, { ...alert, fireStation: null }), false);
  assert.equal(await canUserReceiveObserverMissionAlert(
    prisma,
    { id: 'fdo-1', role: 'FDO' },
    { ...alert, eventType: 'OBSERVATION_SAVED' },
  ), false);
});

test('Mass Fire Observer alert reaches only its explicit Lower branch and Higher action station', async () => {
  const massAlert = {
    ...alert,
    fireStationId: 'fdc-1',
    fireStation: { ...alert.fireStation, id: 'fdc-1' },
    payload: {
      ...alert.payload,
      firingUnitId: 'unit-2',
      firingPointId: 'fp-2',
      routing: { deliveryPolicy: 'BRANCH_UPWARD', branchFireStationId: 'fdc-2' },
    },
  };
  const prisma = hierarchyPrisma([massAlert], [
    { fireStationId: 'fdc-1', userId: 'fdo-1' },
    { fireStationId: 'fdc-2', userId: 'computer-1' },
    { fireStationId: 'fdc-sibling', userId: 'fdo-sibling' },
  ]);
  assert.equal(await canUserReceiveObserverMissionAlert(
    prisma, { id: 'fdo-1', role: 'FDO' }, massAlert,
  ), true);
  assert.equal(await canUserReceiveObserverMissionAlert(
    prisma, { id: 'computer-1', role: 'COMPUTER' }, massAlert,
  ), true);
  assert.equal(await canUserReceiveObserverMissionAlert(
    prisma, { id: 'fdo-sibling', role: 'FDO' }, massAlert,
  ), false);
});

test('Observer event copy identifies actions and compacts shot numbers', () => {
  assert.equal(shotDetail([4, 2, 4]), 'นัด 2, 4');
  assert.deepEqual(describeObserverMissionEvent('REPEAT_FIRE', { shotNumbers: [3] }), {
    kicker: 'OBSERVER ACTION',
    title: 'ผู้ตรวจการณ์ขอยิงซ้ำ',
    detail: 'นัด 3',
    shotNumber: 3,
  });
});

test('Observer operational alert routes to the Direct FDC of the validated execution Unit', async () => {
  const { prisma, getCreatedData } = createAlertPrisma();
  await createObserverMissionAlert(prisma, {
    id: 'alert-execution',
    mission: {
      id: 'mission-1',
      scenarioId: 'scenario-1',
      targetNumber: 'AA1050',
      destinationFireStationId: 'fdc-original',
      cff: { observer: { callSign: 'obs2', unitName: 'obs222222' } },
    },
    sourceUserId: 'observer-user',
    eventType: 'END_OF_MISSION',
    executionContext: { firingUnitId: 'unit-473-2', firingPointId: 'fp-473' },
  });

  const created = getCreatedData();
  assert.equal(created.fireStationId, 'fdc-execution');
  assert.deepEqual(created.payload.recipient, {
    callSign: 'TEST-473-2',
    unitName: 'ศอย.ทดสอบ 473 มว.2',
  });
  assert.equal(created.payload.routingBasis, 'EXECUTION_CONTEXT');
  assert.deepEqual(created.payload.routing, {
    deliveryPolicy: 'BRANCH_UPWARD',
    branchFireStationId: 'fdc-execution',
  });
  assert.equal(created.payload.firingUnitId, 'unit-473-2');
  assert.equal(created.payload.firingPointId, 'fp-473');
  assert.deepEqual(created.payload.executionContext, {
    firingUnitId: 'unit-473-2',
    firingPointId: 'fp-473',
  });
});

test('Observer operational alert routes Mass Fire ACTION to its persisted Higher FDC', async () => {
  const { prisma, getCreatedData } = createAlertPrisma();
  await createObserverMissionAlert(prisma, {
    id: 'alert-mass-fire',
    mission: {
      id: 'mission-1',
      scenarioId: 'scenario-1',
      targetNumber: 'AA1059',
      destinationFireStationId: 'fdc-original',
      cff: { observer: { callSign: 'obs2', unitName: 'obs222222' } },
      fireOrder: {
        massFire: {
          groupId: 'mass-group-1',
          higherFireStationId: 'fdc-higher',
          members: [
            { firingUnitId: 'unit-473-2', firingPointId: 'fp-473', orderIndex: 0 },
            { firingUnitId: 'unit-472', firingPointId: 'fp-472', orderIndex: 1 },
          ],
        },
      },
    },
    sourceUserId: 'observer-user',
    eventType: 'REPEAT_FIRE',
    executionContext: { firingUnitId: 'unit-473-2', firingPointId: 'fp-473' },
  });

  const created = getCreatedData();
  assert.equal(created.fireStationId, 'fdc-higher');
  assert.deepEqual(created.payload.recipient, {
    callSign: 'พัน.ป.47',
    unitName: 'ศอย.พัน.ป.47',
  });
  assert.equal(created.payload.routingBasis, 'MASS_FIRE_HIGHER_FDC');
  assert.deepEqual(created.payload.routing, {
    deliveryPolicy: 'BRANCH_UPWARD',
    branchFireStationId: 'fdc-execution',
  });
  assert.deepEqual(created.payload.executionContext, {
    firingUnitId: 'unit-473-2',
    firingPointId: 'fp-473',
  });
});

test('Observer CFF update keeps the original CFF destination before execution context exists', async () => {
  const { prisma, getCreatedData } = createAlertPrisma();
  await createObserverMissionAlert(prisma, {
    id: 'alert-cff-update',
    mission: {
      id: 'mission-1',
      scenarioId: 'scenario-1',
      targetNumber: 'AA1050',
      destinationFireStationId: 'fdc-original',
      cff: { observer: { callSign: 'obs2', unitName: 'obs222222' } },
    },
    sourceUserId: 'observer-user',
    eventType: 'CFF_UPDATED',
  });

  const created = getCreatedData();
  assert.equal(created.fireStationId, 'fdc-original');
  assert.equal(created.payload.routingBasis, 'CFF_DESTINATION');
  assert.equal(created.payload.executionContext, null);
});

test('pending query keeps multiple events for one mission and exposes opaque alert ids', async () => {
  const prisma = hierarchyPrisma([alert, { ...alert, id: 'alert-2', eventType: 'REPEAT_FIRE' }]);
  const result = await listPendingObserverMissionAlerts(prisma, { id: 'fdo-1', role: 'FDO' });
  assert.deepEqual(result.map((item) => item.alertId), ['alert-1', 'alert-2']);
  assert.equal(result[0].source, 'OBSERVER_EVENT');
  assert.equal(result[0].destinationFireStationId, 'fdc-1');
  assert.deepEqual(result[0].recipient, { callSign: 'FDC-1', unitName: 'ศปย.1' });
  assert.deepEqual(result[0].sender, { callSign: 'EAGLE', unitName: 'ชุดตรวจการณ์ 1' });
  assert.equal(buildObserverMissionAlertPayload(alert).targetLabel, 'AA1031');
});

test('DUAL pending legacy Observer events do not leak into a requested child branch', async () => {
  let receivedWhere;
  const prisma = hierarchyPrisma();
  prisma.observerMissionAlert.findMany = async ({ where }) => {
    receivedWhere = where;
    return [alert];
  };
  const result = await listPendingObserverMissionAlertsForScenario(
    prisma,
    { id: 'fdo-1', role: 'FDO' },
    'scenario-1',
    ['fdc-2', 'fdc-outside']
  );
  assert.equal(result.length, 1);
  assert.equal(result[0].destinationFireStationId, 'fdc-1');
  assert.deepEqual(result.map((item) => item.deliveryFireStationId), ['fdc-1']);
  assert.deepEqual(result.map((item) => item.deliveryMode), ['ACTION']);
  assert.equal(receivedWhere.scenarioId, 'scenario-1');
  assert.equal(receivedWhere.fireStation, undefined);
});

test('ADMIN and COMMANDER DUAL queues include only selected FDC observer events', async () => {
  const otherAlert = { ...alert, id: 'alert-outside', fireStationId: 'fdc-outside' };
  for (const role of ['ADMIN', 'COMMANDER']) {
    const result = await listPendingObserverMissionAlertsForScenario(
      hierarchyPrisma([alert, otherAlert]),
      { id: role.toLowerCase(), role },
      'scenario-1',
      ['fdc-1', 'fdc-2'],
    );
    assert.deepEqual(result.map((item) => item.alertId), ['alert-1']);
  }
});

test('new FDC owner does not inherit Observer events created before assignment', async () => {
  const prisma = hierarchyPrisma([alert], [{
    fireStationId: 'fdc-1',
    userId: 'fdo-new',
    createdAt: new Date('2026-11-18T10:00:00.000Z'),
  }]);
  const user = { id: 'fdo-new', role: 'FDO' };

  assert.deepEqual(await listPendingObserverMissionAlerts(prisma, user), []);

  prisma.observerMissionAlert.findMany = async () => [{
    ...alert,
    id: 'alert-after-assignment',
    occurredAt: new Date('2026-11-18T10:00:01.000Z'),
  }];
  assert.deepEqual(
    (await listPendingObserverMissionAlerts(prisma, user)).map((item) => item.alertId),
    ['alert-after-assignment'],
  );
});
