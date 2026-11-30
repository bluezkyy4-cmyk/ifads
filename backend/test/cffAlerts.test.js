const test = require('node:test');
const assert = require('node:assert/strict');
const {
  buildCffAlertPayload,
  canUserReceiveCffAlert,
  destinationStationIdFromCff,
  findCffAlertRecipientIds,
  isMissionAwaitingFirstFireOrder,
  listPendingCffAlerts,
  listPendingCffAlertsForScenario,
} = require('../src/services/cffAlerts');

const station = {
  id: 'fdc-1',
  scenarioId: 'scenario-1',
  matchedUserId: 'fdo-1',
  callSign: 'FDC-1',
  unitName: 'ศปย.1',
};
const mission = {
  id: 'mission-1',
  scenarioId: 'scenario-1',
  cffNumber: 31,
  status: 'PENDING',
  targetNumber: null,
  fireOrder: null,
  cff: {
    destination: { id: station.id, callSign: station.callSign },
    observer: { callSign: 'EAGLE', shortName: 'ต.1' },
  },
  firingPointSetups: [],
  destinationFireStationId: station.id,
  destinationFireStation: station,
  scenario: { id: 'scenario-1', name: 'ทดสอบระบบ' },
  createdAt: new Date('2026-11-18T08:00:00.000Z'),
  cffAlertAcknowledgements: [],
};

function hierarchyPrisma({
  missions = [mission],
  globalUsers = [],
  ownerships = [
    { fireStationId: 'fdc-1', userId: 'fdo-1' },
    { fireStationId: 'fdc-2', userId: 'computer-1' },
  ],
  stationAcknowledgements = [],
} = {}) {
  return {
    fireMission: { findMany: async () => missions },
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
        ))
        .map(({ fireStationId, userId, createdAt }) => ({ fireStationId, userId, createdAt })),
      findFirst: async ({ where }) => {
        const found = ownerships.find((item) => (
          item.userId === where.userId && (!where.scenarioId || where.scenarioId === 'scenario-1')
        ));
        return found ? { fireStationId: found.fireStationId } : null;
      },
    },
    fireStation: { findFirst: async () => null, findMany: async () => [] },
    fdcAlertStationAcknowledgement: {
      findMany: async ({ where }) => stationAcknowledgements.filter((item) => (
        item.source === where.source
        && item.alertId === where.alertId
        && where.fireStationId.in.includes(item.fireStationId)
      )),
    },
    user: {
      findMany: async ({ where }) => (
        where.role?.in?.includes('ADMIN')
          ? globalUsers
          : (where.id.in || []).map((id) => ({ id }))
      ),
    },
  };
}

test('CFF attention is routed to the destination FDC and its Higher chain without child branches', async () => {
  const prisma = hierarchyPrisma();
  assert.equal(destinationStationIdFromCff(mission.cff), 'fdc-1');
  assert.equal(await canUserReceiveCffAlert(prisma, { id: 'fdo-1', role: 'FDO' }, station), true);
  assert.equal(await canUserReceiveCffAlert(prisma, { id: 'computer-1', role: 'COMPUTER' }, station), false);
  assert.equal(await canUserReceiveCffAlert(prisma, { id: 'fdo-2', role: 'FDO' }, station), false);
  assert.equal(await canUserReceiveCffAlert(prisma, { id: 'admin', role: 'ADMIN' }, null), true);
  assert.equal(await canUserReceiveCffAlert(prisma, { id: 'commander', role: 'COMMANDER' }, null), true);
});

test('first Fire Order and acknowledgement remove a CFF from the pending queue', async () => {
  assert.equal(isMissionAwaitingFirstFireOrder(mission), true);
  assert.equal(isMissionAwaitingFirstFireOrder({ ...mission, targetNumber: 'AA1031' }), false);
  assert.equal(isMissionAwaitingFirstFireOrder({
    ...mission,
    firingPointSetups: [{ controls: { issuedFireOrder: { targetNumber: 'AA1031' } } }],
  }), false);

  const prisma = hierarchyPrisma();
  assert.equal((await listPendingCffAlerts(prisma, { id: 'fdo-1', role: 'FDO' })).length, 1);
  prisma.fdcAlertStationAcknowledgement.findMany = async () => [{
    source: 'CFF',
    alertId: 'cff:mission-1',
    fireStationId: 'fdc-1',
    acknowledgedRevision: 1,
  }];
  assert.equal((await listPendingCffAlerts(prisma, { id: 'fdo-1', role: 'FDO' })).length, 0);
});

test('DUAL pending CFF does not leak from a Higher destination into a requested child branch', async () => {
  let receivedWhere;
  const prisma = hierarchyPrisma();
  prisma.fireMission.findMany = async ({ where }) => {
    receivedWhere = where;
    return [mission];
  };
  const alerts = await listPendingCffAlertsForScenario(
    prisma,
    { id: 'fdo-1', role: 'FDO' },
    'scenario-1',
    ['fdc-2', 'fdc-outside']
  );
  assert.equal(alerts.length, 1);
  assert.deepEqual(alerts.map((item) => [item.deliveryFireStationId, item.deliveryMode]), [
    ['fdc-1', 'ACTION'],
  ]);
  assert.equal(alerts[0].destinationFireStationId, 'fdc-1');
  assert.equal(receivedWhere.scenarioId, 'scenario-1');
});

test('ADMIN and COMMANDER DUAL queues include only selected FDC destinations', async () => {
  const otherMission = {
    ...mission,
    id: 'mission-other',
    destinationFireStationId: 'fdc-outside',
    cff: { ...mission.cff, destination: { id: 'fdc-outside' } },
  };
  for (const role of ['ADMIN', 'COMMANDER']) {
    const alerts = await listPendingCffAlertsForScenario(
      hierarchyPrisma({ missions: [mission, otherMission] }),
      { id: role.toLowerCase(), role },
      'scenario-1',
      ['fdc-1', 'fdc-2'],
    );
    assert.deepEqual(alerts.map((item) => item.missionId), ['mission-1']);
  }
});

test('alert payload carries CFF, Observer, Scenario and FDC context', () => {
  assert.deepEqual(buildCffAlertPayload(mission), {
    source: 'CFF',
    alertId: 'cff:mission-1',
    eventId: 'cff:new:mission-1',
    eventType: 'NEW_CFF',
    kicker: 'INCOMING CFF',
    title: 'มีคำขอยิงใหม่',
    targetLabel: 'CFF #31',
    missionId: 'mission-1',
    scenarioId: 'scenario-1',
    scenarioName: 'ทดสอบระบบ',
    destinationFireStationId: 'fdc-1',
    destinationLabel: 'FDC-1 / ศปย.1',
    cffNumber: 31,
    observerLabel: 'EAGLE - ต.1',
    recipient: { callSign: 'FDC-1', unitName: 'ศปย.1' },
    sender: { callSign: 'EAGLE', unitName: 'ต.1' },
    createdAt: mission.createdAt,
  });
});

test('recipient list includes global command roles plus the addressed FDC and Higher chain only', async () => {
  const prisma = hierarchyPrisma({ globalUsers: [{ id: 'admin' }, { id: 'commander' }] });
  assert.deepEqual(
    await findCffAlertRecipientIds(prisma, station),
    ['admin', 'commander', 'fdo-1']
  );
});

test('multi-owner FDC unions and deduplicates addressed-station owners without child branches', async () => {
  const multiOwnerStation = {
    ...station,
    matchedUserId: null,
    ownerAssignments: [{ userId: 'fdo-1' }, { userId: 'fdo-2' }],
  };
  const prisma = hierarchyPrisma({
    ownerships: [
      { fireStationId: 'fdc-1', userId: 'fdo-1' },
      { fireStationId: 'fdc-1', userId: 'fdo-2' },
      { fireStationId: 'fdc-2', userId: 'computer-1' },
    ],
  });
  assert.equal(
    await canUserReceiveCffAlert(prisma, { id: 'fdo-2', role: 'FDO' }, multiOwnerStation),
    true,
  );
  assert.deepEqual(
    await findCffAlertRecipientIds(prisma, multiOwnerStation),
    ['fdo-1', 'fdo-2'],
  );
});

test('new FDC owner does not inherit CFF alerts created before assignment', async () => {
  const assignedAt = new Date('2026-11-18T09:00:00.000Z');
  const prisma = hierarchyPrisma({
    ownerships: [{ fireStationId: 'fdc-1', userId: 'fdo-new', createdAt: assignedAt }],
  });
  const user = { id: 'fdo-new', role: 'FDO' };

  assert.deepEqual(await listPendingCffAlerts(prisma, user), []);

  prisma.fireMission.findMany = async () => [{
    ...mission,
    id: 'mission-after-assignment',
    createdAt: new Date('2026-11-18T09:00:01.000Z'),
  }];
  assert.deepEqual(
    (await listPendingCffAlerts(prisma, user)).map((item) => item.missionId),
    ['mission-after-assignment'],
  );
});
