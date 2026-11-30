const test = require('node:test');
const assert = require('node:assert/strict');
const {
  AUDIENCE_GUN,
  AUDIENCE_STAFF,
  createGunActiveFiringPointAlerts,
  createGunDeliveryAlerts,
  createGunEndOfMissionAlerts,
  createStaffEvidenceAlert,
  createStaffFireOrderAlert,
  isAcknowledgementOnlyStaffAlert,
  listPendingOperationalAlerts,
  operationalAlertRouting,
  publicOperationalAlert,
  reconcileGunlineStateAlerts,
  upsertGunProgressAlert,
  upsertOperationalAlert,
} = require('../src/services/operationalAlerts');

function alert(overrides = {}) {
  return {
    id: 'alert-1',
    sourceKey: 'gun-ready:m1:u1:fp1:1',
    scenarioId: 'scenario-1',
    missionId: 'mission-1',
    firingUnitId: 'unit-1',
    firingPointId: 'fp-1',
    gunNumber: null,
    audience: AUDIENCE_STAFF,
    eventType: 'GUN_READY_PROGRESS',
    revision: 1,
    payload: { title: 'READY', guns: [{ gunNumber: 1, positive: false }] },
    occurredAt: new Date('2026-11-19T08:00:00.000Z'),
    updatedAt: new Date('2026-11-19T08:00:00.000Z'),
    ...overrides,
  };
}

test('mutable progress alerts increment revision only when their visible payload changes', async () => {
  let stored = alert();
  const client = {
    operationalAlert: {
      findUnique: async () => stored,
      update: async ({ data }) => {
        stored = {
          ...stored,
          ...data,
          revision: stored.revision + Number(data.revision?.increment || 0),
        };
        return stored;
      },
    },
  };
  const same = await upsertOperationalAlert(client, {
    sourceKey: stored.sourceKey,
    eventType: stored.eventType,
    payload: stored.payload,
  }, { mutable: true });
  assert.equal(same.changed, false);
  assert.equal(same.alert.revision, 1);

  const changed = await upsertOperationalAlert(client, {
    sourceKey: stored.sourceKey,
    eventType: stored.eventType,
    payload: { title: 'READY', guns: [{ gunNumber: 1, positive: true }] },
  }, { mutable: true });
  assert.equal(changed.changed, true);
  assert.equal(changed.alert.revision, 2);
});

test('pending staff alerts reopen when the alert revision exceeds the acknowledged revision', async () => {
  const rows = [
    alert({ id: 'acknowledged', eventType: 'GUN_FIRE_PROGRESS', revision: 2, acknowledgements: [{ acknowledgedRevision: 2 }] }),
    alert({ id: 'reopened', eventType: 'GUN_FIRE_PROGRESS', revision: 3, acknowledgements: [{ acknowledgedRevision: 2 }] }),
  ];
  const client = {
    scenario: { findUnique: async () => ({ id: 'scenario-1' }) },
    operationalAlert: { findMany: async () => rows },
  };
  const pending = await listPendingOperationalAlerts(client, { id: 'admin-1', role: 'ADMIN' }, { scenarioId: 'scenario-1' });
  assert.deepEqual(pending.map((item) => item.alertId), ['reopened']);
  assert.equal(pending[0].revision, 3);
});

test('legacy Fire Order and evidence staff alerts resolve to exact Direct FDC delivery', () => {
  ['FIRE_ORDER_ISSUED', 'EVIDENCE_DISPATCHED'].forEach((eventType) => {
    assert.deepEqual(operationalAlertRouting({
      audience: AUDIENCE_STAFF,
      eventType,
      firingUnit: { fireStationId: 'fdc-lower' },
      mission: { destinationFireStationId: 'fdc-higher' },
      payload: {
        routing: {
          actionFireStationId: 'fdc-higher',
          deliveryPolicy: 'UPWARD',
        },
      },
    }), {
      actionFireStationId: 'fdc-lower',
      deliveryPolicy: 'EXACT',
    });
  });
});

test('FIRE progress is acknowledgement-only and routes from the exact firing Unit station', () => {
  const fireAlert = alert({
    eventType: 'GUN_FIRE_PROGRESS',
    firingUnit: { fireStationId: 'fdc-unit' },
    mission: { destinationFireStationId: 'fdc-original' },
    payload: {},
  });
  assert.equal(isAcknowledgementOnlyStaffAlert(fireAlert), true);
  assert.deepEqual(operationalAlertRouting(fireAlert), {
    actionFireStationId: 'fdc-unit',
    deliveryPolicy: 'CHAIN',
  });
});

test('FIRE progress never falls back to the original CFF destination when the Unit has no Direct FDC', () => {
  assert.deepEqual(operationalAlertRouting(alert({
    eventType: 'GUN_FIRE_PROGRESS',
    firingUnit: { fireStationId: null },
    mission: { destinationFireStationId: 'fdc-original' },
    payload: {},
  })), {
    actionFireStationId: null,
    deliveryPolicy: 'CHAIN',
  });
});

test('FIRE progress persists direct FDC routing and WATCH-only acknowledgement metadata', async () => {
  const created = [];
  const client = {
    fireMission: {
      findUnique: async () => ({
        id: 'mission-1',
        targetNumber: 'AA1059',
        cffNumber: 59,
        cff: { destination: { callSign: 'ORIGINAL', unitName: 'ศปย.เดิม' } },
        fireOrder: {},
        destinationFireStationId: 'fdc-original',
        destinationFireStation: { callSign: 'ORIGINAL', unitName: 'ศปย.เดิม' },
      }),
    },
    gunlineCommand: {
      findMany: async () => [{
        missionId: 'mission-1',
        firingUnitId: 'unit-1',
        firingPointId: 'fp-1',
        gunNumber: 1,
        status: 'FIRED',
        commandData: { recordRows: [{ shotNumber: 1, count: 1 }] },
      }],
    },
    firingUnit: {
      findUnique: async () => ({
        callSign: 'GUNNER',
        unitName: 'ร้อย.ป.473',
        fireStationId: 'fdc-unit',
        fireStation: { callSign: 'FDC-UNIT', unitName: 'ศปย.473' },
      }),
    },
    operationalAlert: {
      findUnique: async () => null,
      create: async ({ data }) => {
        created.push(data);
        return alert({ id: 'fire-progress-1', ...data });
      },
    },
  };

  const result = await upsertGunProgressAlert(client, {
    scenarioId: 'scenario-1',
    missionId: 'mission-1',
    firingUnitId: 'unit-1',
    firingPointId: 'fp-1',
    shotNumber: 1,
    phase: 'FIRE',
  });

  assert.equal(result.changed, true);
  assert.equal(created.length, 1);
  assert.equal(created[0].payload.acknowledgementOnly, true);
  assert.deepEqual(created[0].payload.routing, {
    actionFireStationId: 'fdc-unit',
    deliveryPolicy: 'UPWARD',
  });
  assert.deepEqual(created[0].payload.recipient, {
    callSign: 'FDC-UNIT',
    unitName: 'ศปย.473',
  });
});

test('DUAL pending FIRE gives a Higher FDO one personal WATCH card without Lower ACTION proxy', async () => {
  const row = alert({
    id: 'fire-progress-dual',
    eventType: 'GUN_FIRE_PROGRESS',
    acknowledgements: [],
    firingUnit: {
      callSign: 'GUNNER', unitName: 'ร้อย.ป.473', fireStationId: 'fdc-lower', activeFiringPointId: 'fp-1',
    },
    mission: { destinationFireStationId: 'fdc-original', cff: {} },
    payload: { acknowledgementOnly: true },
  });
  const client = {
    scenario: { findUnique: async () => ({ id: 'scenario-1' }) },
    operationalAlert: { findMany: async () => [row] },
    fdcHierarchyEdge: {
      findMany: async () => [{ parentFireStationId: 'fdc-higher', childFireStationId: 'fdc-lower' }],
    },
    fireStationOwner: {
      findMany: async ({ where }) => where.userId
        ? [{ fireStationId: 'fdc-higher' }]
        : [{ fireStationId: 'fdc-higher', userId: 'fdo-higher' }],
    },
    fireStation: { findMany: async () => [] },
    fdcAlertStationAcknowledgement: { findMany: async () => [] },
  };

  const pending = await listPendingOperationalAlerts(
    client,
    { id: 'fdo-higher', role: 'FDO' },
    { scenarioId: 'scenario-1', requestedFireStationIds: ['fdc-lower'], surface: 'DUAL' },
  );

  assert.equal(pending.length, 1);
  assert.equal(pending[0].deliveryMode, 'WATCH');
  assert.equal(pending[0].deliveryFireStationId, 'fdc-higher');
  assert.equal(pending[0].isProxyAcknowledgement, false);
});

test('new FDC owner does not inherit operational alerts from before assignment', async () => {
  let occurredAt = new Date('2026-11-30T03:59:59.000Z');
  const row = alert({
    id: 'operational-owner-cutoff',
    eventType: 'GUN_UNIT_STATE',
    occurredAt,
    acknowledgements: [],
    firingUnit: {
      callSign: 'GUNNER', unitName: 'ร้อย.ป.473', fireStationId: 'fdc-lower', activeFiringPointId: 'fp-1',
    },
    mission: { destinationFireStationId: 'fdc-lower', cff: {} },
    payload: { routing: { actionFireStationId: 'fdc-lower', deliveryPolicy: 'CHAIN' } },
  });
  const client = {
    scenario: { findUnique: async () => ({ id: 'scenario-1' }) },
    operationalAlert: {
      findMany: async () => [{ ...row, occurredAt }],
    },
    fdcHierarchyEdge: { findMany: async () => [] },
    fireStationOwner: {
      findMany: async ({ where }) => ([{
        fireStationId: 'fdc-lower',
        userId: 'fdo-new',
        createdAt: new Date('2026-11-30T04:00:00.000Z'),
      }].filter((item) => (
        (!where.fireStationId?.in || where.fireStationId.in.includes(item.fireStationId))
        && (!where.userId || where.userId === item.userId)
      ))),
    },
    fireStation: { findMany: async () => [] },
    fdcAlertStationAcknowledgement: { findMany: async () => [] },
  };
  const user = { id: 'fdo-new', role: 'FDO' };

  assert.deepEqual(
    await listPendingOperationalAlerts(client, user, { scenarioId: 'scenario-1' }),
    [],
  );

  occurredAt = new Date('2026-11-30T04:00:01.000Z');
  assert.deepEqual(
    (await listPendingOperationalAlerts(client, user, { scenarioId: 'scenario-1' }))
      .map((item) => item.alertId),
    ['operational-owner-cutoff'],
  );
});

test('legacy operational alerts hydrate the sender without exposing a user identity', () => {
  const payload = publicOperationalAlert(alert({
    firingUnit: { callSign: 'GUNNER', unitName: 'ร้อย.ป.1' },
  }));
  assert.deepEqual(payload.sender, { callSign: 'GUNNER', unitName: 'ร้อย.ป.1' });
  assert.equal(payload.displayName, undefined);
});

test('Gun delivery creates one persistent alert per eligible gun command', async () => {
  const created = [];
  const client = {
    firingUnit: {
      findUnique: async () => ({ callSign: 'BTRY-1', unitName: 'ร้อย.ป.1' }),
    },
    operationalAlert: {
      findUnique: async () => null,
      create: async ({ data }) => {
        const row = alert({ id: `alert-${created.length + 1}`, revision: 1, ...data });
        created.push(row);
        return row;
      },
    },
  };
  await createGunDeliveryAlerts(client, {
    mission: {
      id: 'mission-1',
      scenarioId: 'scenario-1',
      targetNumber: 'AA1046',
      cff: { destination: { callSign: 'FDC-1', unitName: 'ศปย.1' } },
    },
    commands: [
      { id: 'c1', scenarioId: 'scenario-1', missionId: 'mission-1', firingUnitId: 'unit-1', firingPointId: 'fp-1', gunNumber: 1 },
      { id: 'c2', scenarioId: 'scenario-1', missionId: 'mission-1', firingUnitId: 'unit-1', firingPointId: 'fp-1', gunNumber: 2 },
    ],
    kind: 'EVIDENCE',
    dispatchId: 'dispatch-1',
    shotNumber: 2,
  });
  assert.equal(created.length, 2);
  assert.deepEqual(created.map((item) => item.gunNumber), [1, 2]);
  assert.ok(created.every((item) => item.audience === AUDIENCE_GUN));
  assert.ok(created.every((item) => item.payload.targetLabel === 'AA1046'));
  assert.ok(created.every((item) => (
    item.payload.sender.callSign === 'FDC-1' && item.payload.sender.unitName === 'ศปย.1'
  )));
  assert.ok(created.every((item) => (
    item.payload.recipient.callSign === 'BTRY-1' && item.payload.recipient.unitName === 'ร้อย.ป.1'
  )));
});

test('each Fire Order reissue creates a distinct persistent Gun alert', async () => {
  const created = [];
  const client = {
    firingUnit: { findUnique: async () => ({ callSign: 'BTRY-1', unitName: 'ร้อย.ป.1' }) },
    operationalAlert: {
      findUnique: async () => null,
      create: async ({ data }) => {
        const row = alert({ id: `fire-order-${created.length + 1}`, ...data });
        created.push(row);
        return row;
      },
    },
  };
  const mission = {
    id: 'mission-1',
    scenarioId: 'scenario-1',
    targetNumber: 'AA1046',
    cff: { destination: { callSign: 'FDC-1', unitName: 'ศปย.1' } },
  };
  const commands = [{
    id: 'command-1', scenarioId: 'scenario-1', missionId: 'mission-1',
    firingUnitId: 'unit-1', firingPointId: 'fp-1', gunNumber: 1,
  }];
  await createGunDeliveryAlerts(client, {
    mission, commands, kind: 'FIRE_ORDER', occurredAt: new Date('2026-11-22T03:00:00.000Z'),
  });
  await createGunDeliveryAlerts(client, {
    mission, commands, kind: 'FIRE_ORDER', occurredAt: new Date('2026-11-22T03:01:00.000Z'),
  });
  assert.equal(created.length, 2);
  assert.notEqual(created[0].sourceKey, created[1].sourceKey);
});

test('EOM and Active FP changes create addressed persistent Gun alerts', async () => {
  const created = [];
  const client = {
    gunlineDeviceMapping: { findMany: async () => [{ gunNumber: 1 }, { gunNumber: 2 }] },
    firingUnit: { findUnique: async () => ({ callSign: 'BTRY-1', unitName: 'ร้อย.ป.1' }) },
    fireStation: {
      findFirst: async ({ where }) => (
        where.id === 'fdc-1'
          ? { callSign: 'FDC-1', unitName: 'ศปย.1' }
          : null
      ),
    },
    operationalAlert: {
      findUnique: async () => null,
      create: async ({ data }) => {
        const row = alert({ id: `event-${created.length + 1}`, ...data });
        created.push(row);
        return row;
      },
    },
  };
  const mission = {
    id: 'mission-1', scenarioId: 'scenario-1', targetNumber: 'AA1050',
    cff: { destination: { callSign: 'FDC-1', unitName: 'ศปย.1' } },
  };
  await createGunEndOfMissionAlerts(client, {
    mission,
    sourceId: 'eom-round-1',
    commands: [{
      id: 'command-1', scenarioId: 'scenario-1', missionId: 'mission-1',
      firingUnitId: 'unit-1', firingPointId: 'fp-1', gunNumber: 1,
    }],
  });
  await createGunActiveFiringPointAlerts(client, {
    scenarioId: 'scenario-1',
    firingUnit: {
      id: 'unit-1',
      fireStationId: 'fdc-1',
      callSign: 'BTRY-1',
      unitName: 'ร้อย.ป.1',
    },
    activeFiringPoint: { id: 'fp-2', name: 'Bravo' },
    changeId: 'change-1',
    actorUserId: 'fdo-1',
  });
  assert.equal(created[0].eventType, 'END_OF_MISSION_RECEIVED');
  assert.equal(created[0].payload.targetLabel, 'AA1050');
  assert.deepEqual(created.slice(1).map((item) => item.gunNumber), [1, 2]);
  assert.ok(created.slice(1).every((item) => item.eventType === 'ACTIVE_FIRING_POINT_CHANGED'));
  assert.ok(created.slice(1).every((item) => item.payload.targetLabel === 'FP Bravo'));
  assert.ok(created.slice(1).every((item) => item.payload.sender.callSign === 'FDC-1'));
});

test('Active FP sender never guesses when an FDO owns multiple FDCs', async () => {
  const created = [];
  const client = {
    gunlineDeviceMapping: { findMany: async () => [{ gunNumber: 1 }] },
    firingUnit: { findUnique: async () => ({ id: 'unit-unassigned' }) },
    fireStationOwner: {
      findMany: async () => ([
        { fireStation: { callSign: 'FDC-1', unitName: 'ศปย.1' } },
        { fireStation: { callSign: 'FDC-2', unitName: 'ศปย.2' } },
      ]),
    },
    operationalAlert: {
      findUnique: async () => null,
      create: async ({ data }) => {
        const row = alert({ id: 'active-fp-multi-owner', ...data });
        created.push(row);
        return row;
      },
    },
  };
  await createGunActiveFiringPointAlerts(client, {
    scenarioId: 'scenario-1',
    firingUnit: { id: 'unit-unassigned', callSign: 'BTRY-X', unitName: 'ร้อย.ป.X' },
    activeFiringPoint: { id: 'fp-x', name: 'X' },
    changeId: 'change-multi-owner',
    actorUserId: 'fdo-many',
  });
  assert.equal(created.length, 1);
  assert.equal(created[0].payload.sender, null);
});

test('pending Gun alerts include only the exact active FP and unacknowledged revision', async () => {
  const rows = [
    alert({
      id: 'right-fp', audience: AUDIENCE_GUN, gunNumber: 1, eventType: 'EVIDENCE_DISPATCHED',
      firingPointId: 'fp-active', acknowledgements: [],
    }),
    alert({
      id: 'wrong-fp', audience: AUDIENCE_GUN, gunNumber: 1, eventType: 'EVIDENCE_DISPATCHED',
      firingPointId: 'fp-other', acknowledgements: [],
    }),
    alert({
      id: 'already-read', audience: AUDIENCE_GUN, gunNumber: 1, eventType: 'FIRE_ORDER_RECEIVED',
      firingPointId: 'fp-active', revision: 2, acknowledgements: [{ acknowledgedRevision: 2 }],
    }),
  ];
  const client = {
    gunlineDeviceMapping: {
      findFirst: async () => ({
        scenarioId: 'scenario-1', firingUnitId: 'unit-1', gunNumber: 1,
        firingUnit: { activeFiringPointId: 'fp-active' },
      }),
    },
    operationalAlert: { findMany: async () => rows },
  };
  const pending = await listPendingOperationalAlerts(client, { id: 'gun-1', role: 'GUN' });
  assert.deepEqual(pending.map((item) => item.alertId), ['right-fp']);
});

test('Fire Order creates one persistent staff alert scoped to its Unit and FP', async () => {
  const created = [];
  const client = {
    firingUnit: {
      findUnique: async () => ({
        callSign: 'BTRY-2',
        unitName: 'ร้อย.ป.2',
        fireStationId: 'fdc-lower-2',
      }),
    },
    operationalAlert: {
      findUnique: async () => null,
      create: async ({ data }) => {
        const row = alert({ id: 'staff-fire-order', revision: 1, ...data });
        created.push(row);
        return row;
      },
    },
  };
  const result = await createStaffFireOrderAlert(client, {
    mission: {
      id: 'mission-1',
      scenarioId: 'scenario-1',
      targetNumber: 'AA1047',
      cff: { destination: { callSign: 'FDC-2', unitName: 'ศปย.2' } },
    },
    commands: [{ firingUnitId: 'unit-2', firingPointId: 'fp-2' }],
    occurredAt: new Date('2026-11-20T09:15:00.000Z'),
  });
  assert.equal(result.changed, true);
  assert.equal(created.length, 1);
  assert.equal(created[0].audience, AUDIENCE_STAFF);
  assert.equal(created[0].eventType, 'FIRE_ORDER_ISSUED');
  assert.equal(created[0].firingUnitId, 'unit-2');
  assert.equal(created[0].firingPointId, 'fp-2');
  assert.equal(created[0].payload.targetLabel, 'AA1047');
  assert.equal(created[0].payload.scope, 'UNIT');
  assert.deepEqual(created[0].payload.routing, {
    actionFireStationId: 'fdc-lower-2',
    deliveryPolicy: 'EXACT',
  });
  assert.deepEqual(created[0].payload.recipient, { callSign: 'BTRY-2', unitName: 'ร้อย.ป.2' });
  assert.deepEqual(created[0].payload.sender, { callSign: 'FDC-2', unitName: 'ศปย.2' });
});

test('Evidence staff alert targets only the Direct FDC of its Unit', async () => {
  const created = [];
  const client = {
    firingUnit: {
      findUnique: async () => ({
        callSign: 'BTRY-3',
        unitName: 'ร้อย.ป.3',
        fireStationId: 'fdc-lower-3',
      }),
    },
    operationalAlert: {
      findUnique: async () => null,
      create: async ({ data }) => {
        const row = alert({ id: 'staff-evidence', revision: 1, ...data });
        created.push(row);
        return row;
      },
    },
  };
  const result = await createStaffEvidenceAlert(client, {
    mission: {
      id: 'mission-2',
      scenarioId: 'scenario-1',
      targetNumber: 'AA1048',
      cff: { destination: { callSign: 'HIGHER', unitName: 'ศปย.หลัก' } },
    },
    commands: [{ firingUnitId: 'unit-3', firingPointId: 'fp-3', gunNumber: 1 }],
    dispatchId: 'dispatch-3',
    shotNumber: 2,
  });
  assert.equal(result.changed, true);
  assert.equal(created.length, 1);
  assert.equal(created[0].payload.scope, 'UNIT');
  assert.deepEqual(created[0].payload.routing, {
    actionFireStationId: 'fdc-lower-3',
    deliveryPolicy: 'EXACT',
  });
});

function stateAlertClient({ mission, commands, units, stations }) {
  const stored = new Map();
  let nextId = 1;
  return {
    stored,
    fireMission: { findUnique: async () => mission },
    gunlineCommand: { findMany: async () => commands },
    firingUnit: { findMany: async () => units },
    fireStation: { findMany: async () => stations },
    operationalAlert: {
      findUnique: async ({ where }) => stored.get(where.sourceKey) || null,
      create: async ({ data }) => {
        const row = alert({ id: `state-${nextId++}`, revision: 1, ...data });
        stored.set(row.sourceKey, row);
        return row;
      },
      update: async ({ where, data }) => {
        const current = [...stored.values()].find((item) => item.id === where.id);
        const row = {
          ...current,
          ...data,
          revision: current.revision + Number(data.revision?.increment || 0),
        };
        stored.set(row.sourceKey, row);
        return row;
      },
    },
  };
}

function readyCommand({ unitId, pointId, gunNumber, status }) {
  return {
    id: `${unitId}-${gunNumber}`,
    scenarioId: 'scenario-1',
    missionId: 'mission-1',
    firingUnitId: unitId,
    firingPointId: pointId,
    gunNumber,
    status,
    commandData: { recordRows: [{ shotNumber: 1, count: 1 }] },
  };
}

test('Unit READY alert waits until every eligible gun is READY', async () => {
  const commands = [
    readyCommand({ unitId: 'unit-3', pointId: 'fp-3', gunNumber: 1, status: 'READY' }),
    readyCommand({ unitId: 'unit-3', pointId: 'fp-3', gunNumber: 2, status: 'NOT_READY' }),
  ];
  const client = {
    ...stateAlertClient({
      mission: {
        id: 'mission-1',
        scenarioId: 'scenario-1',
        targetNumber: 'AA1048',
        cffNumber: 48,
        fireOrder: {},
        firingPointSetups: [],
        cff: { destination: { callSign: 'FDC-3', unitName: 'ศปย.3' } },
        destinationFireStationId: 'fdc-3',
        destinationFireStation: { id: 'fdc-3', callSign: 'FDC-3', unitName: 'ศปย.3' },
      },
      commands,
      units: [{ id: 'unit-3', fireStationId: 'fdc-3', callSign: 'BTRY-3', unitName: 'ร้อย.ป.3' }],
      stations: [{ id: 'fdc-3', callSign: 'FDC-3', unitName: 'ศปย.3' }],
    }),
  };
  const partial = await reconcileGunlineStateAlerts(client, {
    scenarioId: 'scenario-1',
    missionId: 'mission-1',
    firingUnitId: 'unit-3',
    firingPointId: 'fp-3',
    shotNumber: 1,
  });
  assert.equal(partial.length, 0);

  commands[1].status = 'READY';
  const complete = await reconcileGunlineStateAlerts(client, {
    scenarioId: 'scenario-1', missionId: 'mission-1', firingUnitId: 'unit-3', firingPointId: 'fp-3', shotNumber: 1,
  });
  assert.equal(complete.length, 1);
  assert.equal(complete[0].alert.eventType, 'GUN_UNIT_STATE');
  assert.equal(complete[0].alert.payload.state, 'READY');
  assert.equal(complete[0].alert.payload.active, true);
  assert.deepEqual(complete[0].alert.payload.requiredGunNumbers, [1, 2]);
  assert.deepEqual(complete[0].alert.payload.recipient, { callSign: 'FDC-3', unitName: 'ศปย.3' });
  assert.deepEqual(complete[0].alert.payload.sender, { callSign: 'BTRY-3', unitName: 'ร้อย.ป.3' });

  commands[0].status = 'HOLD';
  const held = await reconcileGunlineStateAlerts(client, {
    scenarioId: 'scenario-1', missionId: 'mission-1', firingUnitId: 'unit-3', firingPointId: 'fp-3', shotNumber: 1,
  });
  assert.equal(held[0].alert.payload.state, 'HOLD');
  assert.equal(held[0].alert.payload.active, true);

  commands[0].status = 'READY';
  commands[1].status = 'NOT_READY';
  const withdrawn = await reconcileGunlineStateAlerts(client, {
    scenarioId: 'scenario-1', missionId: 'mission-1', firingUnitId: 'unit-3', firingPointId: 'fp-3', shotNumber: 1,
  });
  assert.equal(withdrawn[0].alert.payload.state, 'PENDING');
  assert.equal(withdrawn[0].alert.payload.active, false);
});

test('Mass Fire releases one group READY only after both units and switches it to HOLD immediately', async () => {
  const members = [
    { firingUnitId: 'unit-left', firingPointId: 'fp-left', fireStationId: 'fdc-left' },
    { firingUnitId: 'unit-right', firingPointId: 'fp-right', fireStationId: 'fdc-right' },
  ];
  const massFire = {
    groupId: 'mass-1',
    higherFireStationId: 'fdc-main',
    members,
  };
  const commands = [
    readyCommand({ unitId: 'unit-left', pointId: 'fp-left', gunNumber: 1, status: 'READY' }),
    readyCommand({ unitId: 'unit-right', pointId: 'fp-right', gunNumber: 1, status: 'NOT_READY' }),
  ];
  const client = stateAlertClient({
    mission: {
      id: 'mission-1', scenarioId: 'scenario-1', targetNumber: 'AA1052', cffNumber: 52,
      cff: {}, fireOrder: { massFire }, firingPointSetups: [],
      destinationFireStationId: 'fdc-main',
      destinationFireStation: { id: 'fdc-main', callSign: 'MAIN', unitName: 'ศปย.หลัก' },
    },
    commands,
    units: [
      { id: 'unit-left', fireStationId: 'fdc-left', callSign: 'L1', unitName: 'ร้อย.ป.1' },
      { id: 'unit-right', fireStationId: 'fdc-right', callSign: 'R1', unitName: 'ร้อย.ป.2' },
    ],
    stations: [
      { id: 'fdc-left', callSign: 'LFDC', unitName: 'ศปย.รอง 1' },
      { id: 'fdc-right', callSign: 'RFDC', unitName: 'ศปย.รอง 2' },
      { id: 'fdc-main', callSign: 'MAIN', unitName: 'ศปย.หลัก', massFireUnitName: 'กองพัน ป.1' },
    ],
  });

  const left = await reconcileGunlineStateAlerts(client, {
    scenarioId: 'scenario-1', missionId: 'mission-1', firingUnitId: 'unit-left', firingPointId: 'fp-left', shotNumber: 1,
  });
  assert.deepEqual(left.map((item) => item.alert.payload.scope), ['UNIT']);
  assert.equal(left[0].alert.payload.routing.deliveryPolicy, 'EXACT');

  commands[1].status = 'READY';
  const right = await reconcileGunlineStateAlerts(client, {
    scenarioId: 'scenario-1', missionId: 'mission-1', firingUnitId: 'unit-right', firingPointId: 'fp-right', shotNumber: 1,
  });
  const groupReady = right.find((item) => item.alert.payload.scope === 'GROUP').alert;
  assert.equal(groupReady.payload.state, 'READY');
  assert.equal(groupReady.payload.memberCount, 2);
  assert.deepEqual(groupReady.payload.sender, { callSign: 'MAIN', unitName: 'กองพัน ป.1' });
  assert.deepEqual(groupReady.payload.recipient, { callSign: 'MAIN', unitName: 'ศปย.หลัก' });

  commands[0].status = 'HOLD';
  const held = await reconcileGunlineStateAlerts(client, {
    scenarioId: 'scenario-1', missionId: 'mission-1', firingUnitId: 'unit-left', firingPointId: 'fp-left', shotNumber: 1,
  });
  const groupHold = held.find((item) => item.alert.payload.scope === 'GROUP').alert;
  assert.equal(groupHold.payload.state, 'HOLD');
  assert.equal(groupHold.revision, 2);
  assert.deepEqual(groupHold.payload.heldFiringUnitIds, ['unit-left']);
});

test('Mass Fire Adjust phase aggregates READY from only the selected adjusting member', async () => {
  const members = [
    { firingUnitId: 'unit-left', firingPointId: 'fp-left', fireStationId: 'fdc-left' },
    { firingUnitId: 'unit-right', firingPointId: 'fp-right', fireStationId: 'fdc-right' },
  ];
  const massFire = {
    groupId: 'mass-adjust',
    higherFireStationId: 'fdc-main',
    adjustingContext: {
      firingUnitId: 'unit-right', firingPointId: 'fp-right', adjustingElement: '#1', gunNumber: 1,
    },
    members,
  };
  const commands = [
    readyCommand({ unitId: 'unit-left', pointId: 'fp-left', gunNumber: 1, status: 'NOT_READY' }),
    readyCommand({ unitId: 'unit-right', pointId: 'fp-right', gunNumber: 1, status: 'READY' }),
  ];
  const client = stateAlertClient({
    mission: {
      id: 'mission-1', scenarioId: 'scenario-1', targetNumber: 'AA-ADJUST', cffNumber: 60,
      cff: { warningOrder: 'ADJUST FIRE' }, fireOrder: { massFire }, firingPointSetups: [], rounds: [],
      destinationFireStationId: 'fdc-main',
      destinationFireStation: { id: 'fdc-main', callSign: 'MAIN', unitName: 'ศปย.หลัก' },
    },
    commands,
    units: [
      { id: 'unit-left', fireStationId: 'fdc-left', callSign: 'L1', unitName: 'ร้อย.ป.1' },
      { id: 'unit-right', fireStationId: 'fdc-right', callSign: 'R1', unitName: 'ร้อย.ป.2' },
    ],
    stations: [
      { id: 'fdc-left', callSign: 'LFDC', unitName: 'ศปย.รอง 1' },
      { id: 'fdc-right', callSign: 'RFDC', unitName: 'ศปย.รอง 2' },
      { id: 'fdc-main', callSign: 'MAIN', unitName: 'ศปย.หลัก', massFireUnitName: 'กองพัน ป.1' },
    ],
  });

  const standby = await reconcileGunlineStateAlerts(client, {
    scenarioId: 'scenario-1', missionId: 'mission-1', firingUnitId: 'unit-left', firingPointId: 'fp-left', shotNumber: 1,
  });
  assert.deepEqual(standby, []);

  const adjusting = await reconcileGunlineStateAlerts(client, {
    scenarioId: 'scenario-1', missionId: 'mission-1', firingUnitId: 'unit-right', firingPointId: 'fp-right', shotNumber: 1,
  });
  assert.deepEqual(adjusting.map((item) => item.alert.payload.scope), ['UNIT', 'GROUP']);
  const groupReady = adjusting.find((item) => item.alert.payload.scope === 'GROUP').alert;
  assert.equal(groupReady.payload.state, 'READY');
  assert.equal(groupReady.payload.memberCount, 1);
});

test('legacy READY progress cards are excluded from the pending staff queue', async () => {
  const client = {
    scenario: { findUnique: async () => ({ id: 'scenario-1' }) },
    operationalAlert: { findMany: async () => [alert({ acknowledgements: [] })] },
  };
  const pending = await listPendingOperationalAlerts(client, { id: 'admin-1', role: 'ADMIN' }, { scenarioId: 'scenario-1' });
  assert.deepEqual(pending, []);
});

test('Fire Order staff alert remains available before any Gun command is projected', async () => {
  const created = [];
  const client = {
    operationalAlert: {
      findUnique: async () => null,
      create: async ({ data }) => {
        const row = alert({ id: 'staff-fire-order-no-guns', revision: 1, ...data });
        created.push(row);
        return row;
      },
    },
  };
  const result = await createStaffFireOrderAlert(client, {
    mission: { id: 'mission-2', scenarioId: 'scenario-1', cffNumber: 48 },
    commands: [],
    firingUnitId: 'unit-3',
    firingPointId: 'fp-3',
    occurredAt: new Date('2026-11-20T09:16:00.000Z'),
  });
  assert.equal(result.changed, true);
  assert.equal(created.length, 1);
  assert.equal(created[0].firingUnitId, 'unit-3');
  assert.equal(created[0].firingPointId, 'fp-3');
  assert.equal(created[0].payload.targetLabel, 'CFF #48');
});
