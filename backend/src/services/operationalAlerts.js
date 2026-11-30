const { staffScenarioRoom } = require('../socket/rooms');
const { canAccessScenario } = require('./scenarioAccess');
const { getEligibleCommands } = require('./fireConfirmation');
const { getGunlineShotStatus } = require('./gunline');
const { getFiringUnitGunNumbers } = require('./firingUnitPlatoons');
const { massFireParticipatingMembers } = require('./massFire');
const {
  alertRecipientFromPayload,
  alertSenderFromPayload,
  buildAlertSender,
  fireStationAlertSender,
  firingUnitAlertSender,
} = require('./alertSender');
const {
  DELIVERY_POLICY_CHAIN,
  DELIVERY_POLICY_EXACT,
  DELIVERY_POLICY_UPWARD,
  decorateAlertDelivery,
  emitPersonalizedAlert,
  normalizeDeliveryPolicy,
  resolveAlertDeliveriesForUser,
} = require('./fdcAlertDelivery');

const STAFF_ROLES = new Set(['ADMIN', 'FDO', 'COMMANDER', 'COMPUTER', 'HCO']);
const AUDIENCE_STAFF = 'STAFF';
const AUDIENCE_GUN = 'GUN';
const GUN_UNIT_STATE_EVENT = 'GUN_UNIT_STATE';
const GUN_GROUP_STATE_EVENT = 'GUN_GROUP_STATE';
const GUN_STATE_READY = 'READY';
const GUN_STATE_HOLD = 'HOLD';
const GUN_STATE_PENDING = 'PENDING';
const EXACT_STAFF_DISPATCH_EVENT_TYPES = new Set([
  'FIRE_ORDER_ISSUED',
  'EVIDENCE_DISPATCHED',
]);
const ACKNOWLEDGEMENT_ONLY_STAFF_EVENT_TYPES = new Set([
  'GUN_FIRE_PROGRESS',
]);
const GUN_ACTIVE_FP_SCOPED_EVENT_TYPES = new Set([
  'FIRE_ORDER_RECEIVED',
  'EVIDENCE_DISPATCHED',
  'END_OF_MISSION_RECEIVED',
  'END_OF_MISSION_CANCELLED',
  'ACTIVE_FIRING_POINT_CHANGED',
]);

function normalizeJson(value) {
  if (Array.isArray(value)) return value.map(normalizeJson);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, normalizeJson(value[key])]));
  }
  return value;
}

function payloadSignature(payload) {
  return JSON.stringify(normalizeJson(payload || {}));
}

function operationalAlertRouting(alert = {}) {
  const payload = alert?.payload && typeof alert.payload === 'object' ? alert.payload : {};
  const routing = payload.routing && typeof payload.routing === 'object' ? payload.routing : {};
  const exactStaffDispatch = alert?.audience === AUDIENCE_STAFF
    && EXACT_STAFF_DISPATCH_EVENT_TYPES.has(String(alert?.eventType || '').toUpperCase());
  const directFiringUnitEvent = alert?.audience === AUDIENCE_STAFF
    && ACKNOWLEDGEMENT_ONLY_STAFF_EVENT_TYPES.has(String(alert?.eventType || '').toUpperCase());
  const directScopedEvent = exactStaffDispatch || directFiringUnitEvent;
  return {
    actionFireStationId: String(
      (directScopedEvent ? alert?.firingUnit?.fireStationId : '')
      || routing.actionFireStationId
      || payload.actionFireStationId
      || (directScopedEvent ? '' : alert?.mission?.destinationFireStationId)
      || (directScopedEvent ? '' : alert?.destinationFireStationId)
      || ''
    ).trim() || null,
    deliveryPolicy: exactStaffDispatch
      ? DELIVERY_POLICY_EXACT
      : normalizeDeliveryPolicy(routing.deliveryPolicy || DELIVERY_POLICY_CHAIN),
  };
}

function isAcknowledgementOnlyStaffAlert(alert = {}) {
  return alert?.audience === AUDIENCE_STAFF
    && ACKNOWLEDGEMENT_ONLY_STAFF_EVENT_TYPES.has(String(alert?.eventType || '').toUpperCase());
}

function isVisibleOperationalAlert(alert = {}) {
  const eventType = String(alert?.eventType || '').toUpperCase();
  if (eventType === 'GUN_READY_PROGRESS') return false;
  return alert?.payload?.active !== false;
}

function missionDestinationSnapshot(mission) {
  const cff = mission?.cff;
  return cff && typeof cff === 'object' && !Array.isArray(cff) ? cff.destination || {} : {};
}

async function resolveMissionFireStationSender(client, mission) {
  const snapshot = missionDestinationSnapshot(mission);
  const fromMission = fireStationAlertSender(mission?.destinationFireStation, snapshot);
  if (fromMission?.callSign && fromMission?.unitName) return fromMission;
  const stationId = String(mission?.destinationFireStationId || snapshot?.id || '').trim();
  if (!stationId || !client?.fireStation?.findUnique) return fromMission;
  const station = await client.fireStation.findUnique({
    where: { id: stationId },
    select: { callSign: true, unitName: true },
  });
  return fireStationAlertSender(station, snapshot) || fromMission;
}

async function resolveFiringUnitRecipient(client, firingUnitId, firingUnit = null) {
  const fromRelation = firingUnitAlertSender(firingUnit);
  if (fromRelation?.callSign && fromRelation?.unitName) return fromRelation;
  const unitId = String(firingUnitId || '').trim();
  if (!unitId || !client?.firingUnit?.findUnique) return fromRelation;
  const unit = await client.firingUnit.findUnique({
    where: { id: unitId },
    select: { callSign: true, unitName: true },
  });
  return firingUnitAlertSender(unit) || fromRelation;
}

async function resolveStaffAlertFiringUnitContext(client, firingUnitId) {
  const unitId = String(firingUnitId || '').trim();
  if (!unitId || !client?.firingUnit?.findUnique) {
    return { recipient: null, actionFireStationId: null };
  }
  const unit = await client.firingUnit.findUnique({
    where: { id: unitId },
    select: {
      callSign: true,
      unitName: true,
      fireStationId: true,
      parentFiringUnit: { select: { fireStationId: true } },
    },
  });
  return {
    recipient: firingUnitAlertSender(unit),
    actionFireStationId: String(
      unit?.fireStationId || unit?.parentFiringUnit?.fireStationId || ''
    ).trim() || null,
  };
}

async function resolveAssignmentFiringUnitId(client, firingUnitId) {
  const unitId = String(firingUnitId || '').trim();
  if (!unitId || !client?.firingUnit?.findUnique) return unitId;
  const unit = await client.firingUnit.findUnique({
    where: { id: unitId },
    select: { id: true, parentFiringUnitId: true },
  });
  return String(unit?.parentFiringUnitId || unit?.id || unitId);
}

async function resolveActiveFiringPointSender(client, {
  scenarioId,
  firingUnit,
  actorUserId,
}) {
  const unitFireStationId = String(firingUnit?.fireStationId || '').trim();
  if (unitFireStationId && client?.fireStation?.findFirst) {
    const station = await client.fireStation.findFirst({
      where: {
        id: unitFireStationId,
        scenarioId: String(scenarioId),
      },
      select: { callSign: true, unitName: true },
    });
    const sender = fireStationAlertSender(station);
    if (sender) return sender;
  }

  // Compatibility only: an old/unassigned Unit can fall back to the actor's
  // FDC when that assignment is unambiguous. A User may own many FDCs, so a
  // random first assignment must never be used as the operational sender.
  if (!client?.fireStationOwner?.findMany || !scenarioId || !actorUserId) return null;
  const assignments = await client.fireStationOwner.findMany({
    where: {
      scenarioId: String(scenarioId),
      userId: String(actorUserId),
    },
    take: 2,
    include: { fireStation: { select: { callSign: true, unitName: true } } },
  });
  if (assignments.length !== 1) return null;
  return fireStationAlertSender(assignments[0]?.fireStation);
}

function gunAlertMatchesActiveFiringPoint(alert, activeFiringPointId) {
  const eventType = String(alert?.eventType || '').toUpperCase();
  if (!GUN_ACTIVE_FP_SCOPED_EVENT_TYPES.has(eventType)) return true;
  return String(alert?.firingPointId || '') === String(activeFiringPointId || '');
}

function persistedOperationalSender(alert) {
  const fromPayload = alertSenderFromPayload(alert?.payload);
  if (fromPayload) return fromPayload;
  const eventType = String(alert?.eventType || '').toUpperCase();
  if (['FIRE_ORDER_RECEIVED', 'FIRE_ORDER_ISSUED', 'EVIDENCE_DISPATCHED'].includes(eventType)) {
    return fireStationAlertSender(
      alert?.mission?.destinationFireStation,
      missionDestinationSnapshot(alert?.mission),
    );
  }
  return firingUnitAlertSender(alert?.firingUnit);
}

function persistedOperationalRecipient(alert) {
  const fromPayload = alertRecipientFromPayload(alert?.payload);
  if (fromPayload) return fromPayload;
  const eventType = String(alert?.eventType || '').toUpperCase();
  if (['FIRE_ORDER_RECEIVED', 'FIRE_ORDER_ISSUED', 'EVIDENCE_DISPATCHED'].includes(eventType)) {
    return firingUnitAlertSender(alert?.firingUnit);
  }
  return fireStationAlertSender(
    alert?.mission?.destinationFireStation,
    missionDestinationSnapshot(alert?.mission),
  );
}

function publicOperationalAlert(alert) {
  if (!alert) return null;
  return {
    ...(alert.payload && typeof alert.payload === 'object' ? alert.payload : {}),
    recipient: persistedOperationalRecipient(alert),
    sender: persistedOperationalSender(alert),
    source: 'OPERATIONAL',
    alertId: alert.id,
    eventId: alert.id,
    sourceKey: alert.sourceKey,
    scenarioId: alert.scenarioId,
    missionId: alert.missionId,
    destinationFireStationId: alert?.mission?.destinationFireStationId || alert?.destinationFireStationId || null,
    firingUnitId: alert.firingUnitId,
    firingPointId: alert.firingPointId,
    gunNumber: alert.gunNumber,
    audience: alert.audience,
    eventType: alert.eventType,
    revision: alert.revision,
    occurredAt: alert.occurredAt,
    updatedAt: alert.updatedAt,
  };
}

async function upsertOperationalAlert(client, data, { mutable = false } = {}) {
  const sourceKey = String(data?.sourceKey || '').trim();
  if (!sourceKey) throw new Error('Operational alert sourceKey required');
  const existing = await client.operationalAlert.findUnique({ where: { sourceKey } });
  if (existing) {
    const sameEventType = String(existing.eventType || '') === String(data.eventType || existing.eventType || '');
    if (!mutable || (sameEventType && payloadSignature(existing.payload) === payloadSignature(data.payload))) {
      return { alert: existing, changed: false };
    }
    const updated = await client.operationalAlert.update({
      where: { id: existing.id },
      data: {
        payload: data.payload || {},
        eventType: data.eventType || existing.eventType,
        gunNumber: data.gunNumber ?? existing.gunNumber,
        occurredAt: data.occurredAt || new Date(),
        revision: { increment: 1 },
      },
    });
    return { alert: updated, changed: true };
  }
  const createData = {
      sourceKey,
      scenarioId: String(data.scenarioId),
      missionId: data.missionId ? String(data.missionId) : null,
      firingUnitId: data.firingUnitId ? String(data.firingUnitId) : null,
      firingPointId: data.firingPointId ? String(data.firingPointId) : null,
      gunNumber: Number.isInteger(Number(data.gunNumber)) ? Number(data.gunNumber) : null,
      audience: String(data.audience),
      eventType: String(data.eventType),
      payload: data.payload || {},
      occurredAt: data.occurredAt || new Date(),
  };
  const created = client.operationalAlert.upsert
    ? await client.operationalAlert.upsert({
      where: { sourceKey },
      create: createData,
      update: {},
    })
    : await client.operationalAlert.create({ data: createData });
  return { alert: created, changed: true };
}

async function emitOperationalAlert(io, client, alert) {
  if (!io || !alert) return;
  const payload = publicOperationalAlert(alert);
  if (alert.audience === AUDIENCE_STAFF) {
    const mission = alert.mission?.destinationFireStationId !== undefined
      ? alert.mission
      : await client.fireMission.findUnique({
        where: { id: String(alert.missionId) },
        select: { destinationFireStationId: true },
      });
    const routing = operationalAlertRouting({ ...alert, mission });
    const actionFireStationId = routing.actionFireStationId;
    const acknowledgementOnly = isAcknowledgementOnlyStaffAlert(alert);
    await emitPersonalizedAlert(client, io, {
      eventName: 'operational-alert:upsert',
      scenarioId: alert.scenarioId,
      actionFireStationId,
      payload: { ...payload, destinationFireStationId: actionFireStationId },
      globalRoles: routing.deliveryPolicy === DELIVERY_POLICY_EXACT
        ? []
        : ['ADMIN', 'COMMANDER', 'HCO'],
      deliveryPolicy: routing.deliveryPolicy,
      deliveryModeOverride: acknowledgementOnly ? 'WATCH' : '',
      dedupePerUser: acknowledgementOnly,
      occurredAt: alert.occurredAt,
    });
    io.to(staffScenarioRoom(alert.scenarioId)).emit('fdc-alerts:refresh', {
      scenarioId: alert.scenarioId,
      reason: 'operational-alert',
    });
    return;
  }
  if (alert.audience === AUDIENCE_GUN && alert.firingUnitId && alert.gunNumber) {
    const assignmentFiringUnitId = await resolveAssignmentFiringUnitId(client, alert.firingUnitId);
    const mappings = await client.gunlineDeviceMapping.findMany({
      where: {
        scenarioId: alert.scenarioId,
        firingUnitId: assignmentFiringUnitId,
        gunNumber: alert.gunNumber,
        active: true,
      },
      select: { userId: true },
    });
    [...new Set(mappings.map((item) => item.userId).filter(Boolean))]
      .forEach((userId) => io.toUser?.(userId)?.emit('operational-alert:upsert', payload));
  }
}

function missionTargetLabel(mission = {}) {
  const target = String(mission.targetNumber || '').trim() || `CFF #${mission.cffNumber || '—'}`;
  const executionLabel = String(
    mission?.fireOrder?.executionLabel
    || (mission?.fireOrder?.executionSequence ? `#${mission.fireOrder.executionSequence}` : ''),
  ).trim();
  return [target, executionLabel].filter(Boolean).join(' ');
}

async function createGunDeliveryAlerts(client, {
  mission,
  commands = [],
  kind,
  shotNumber = 1,
  dispatchId = null,
  isUpdated = false,
  occurredAt = new Date(),
}) {
  const eventType = kind === 'FIRE_ORDER' ? 'FIRE_ORDER_RECEIVED' : 'EVIDENCE_DISPATCHED';
  const targetLabel = missionTargetLabel(mission);
  const sender = await resolveMissionFireStationSender(client, mission);
  const unitIds = [...new Set(commands.map((command) => String(command?.firingUnitId || '')).filter(Boolean))];
  const recipientEntries = await Promise.all(unitIds.map(async (unitId) => (
    [unitId, await resolveFiringUnitRecipient(client, unitId)]
  )));
  const recipientsByUnit = new Map(recipientEntries);
  const results = [];
  const occurredAtValue = occurredAt instanceof Date ? occurredAt : new Date(occurredAt);
  const occurredKey = Number.isNaN(occurredAtValue.getTime())
    ? String(occurredAt || 'unknown')
    : occurredAtValue.toISOString();
  for (const command of commands) {
    if (!command?.id || !command?.firingUnitId || !command?.gunNumber) continue;
    const identity = kind === 'FIRE_ORDER'
      ? `${command.id}:${occurredKey}`
      : `${dispatchId || 'dispatch'}:${command.gunNumber}`;
    const result = await upsertOperationalAlert(client, {
      sourceKey: `${eventType.toLowerCase()}:${identity}:gun`,
      scenarioId: command.scenarioId || mission?.scenarioId,
      missionId: command.missionId || mission?.id,
      firingUnitId: command.firingUnitId,
      firingPointId: command.firingPointId,
      gunNumber: Number(command.gunNumber),
      audience: AUDIENCE_GUN,
      eventType,
      occurredAt,
      payload: {
        title: kind === 'FIRE_ORDER' ? 'คำสั่งยิงใหม่' : isUpdated ? 'อัปเดตหลักฐาน' : 'หลักฐานนัดใหม่',
        targetLabel,
        shotNumber: Number(shotNumber) || 1,
        isUpdated: Boolean(isUpdated),
        recipient: recipientsByUnit.get(String(command.firingUnitId)) || null,
        sender,
      },
    });
    results.push(result);
  }
  return results;
}

async function createGunEndOfMissionAlerts(client, {
  mission,
  commands = [],
  sourceId,
  cancelled = false,
  occurredAt = new Date(),
}) {
  if (!mission?.id || !sourceId) return [];
  const eventType = cancelled ? 'END_OF_MISSION_CANCELLED' : 'END_OF_MISSION_RECEIVED';
  const sender = await resolveMissionFireStationSender(client, mission);
  const unitIds = [...new Set(commands.map((command) => String(command?.firingUnitId || '')).filter(Boolean))];
  const recipientEntries = await Promise.all(unitIds.map(async (unitId) => (
    [unitId, await resolveFiringUnitRecipient(client, unitId)]
  )));
  const recipientsByUnit = new Map(recipientEntries);
  const results = [];
  for (const command of commands) {
    if (!command?.id || !command?.firingUnitId || !command?.gunNumber) continue;
    results.push(await upsertOperationalAlert(client, {
      sourceKey: `${eventType.toLowerCase()}:${sourceId}:${command.id}:gun`,
      scenarioId: command.scenarioId || mission.scenarioId,
      missionId: command.missionId || mission.id,
      firingUnitId: command.firingUnitId,
      firingPointId: command.firingPointId,
      gunNumber: Number(command.gunNumber),
      audience: AUDIENCE_GUN,
      eventType,
      occurredAt,
      payload: {
        title: cancelled ? 'ยกเลิกจบภารกิจ' : 'จบภารกิจ',
        targetLabel: missionTargetLabel(mission),
        recipient: recipientsByUnit.get(String(command.firingUnitId)) || null,
        sender,
      },
    }, { mutable: !cancelled }));
  }
  return results;
}

async function createGunActiveFiringPointAlerts(client, {
  scenarioId,
  firingUnit,
  activeFiringPoint = null,
  changeId,
  actorUserId = null,
  occurredAt = new Date(),
}) {
  if (!scenarioId || !firingUnit?.id || !changeId) return [];
  const assignmentFiringUnitId = await resolveAssignmentFiringUnitId(client, firingUnit.id);
  const allowedGunNumbers = new Set(getFiringUnitGunNumbers(firingUnit));
  const mappings = client?.gunlineDeviceMapping?.findMany
    ? await client.gunlineDeviceMapping.findMany({
        where: {
          scenarioId: String(scenarioId),
          firingUnitId: assignmentFiringUnitId,
          active: true,
        },
        select: { gunNumber: true },
      })
    : [];
  const gunNumbers = [...new Set(mappings
    .map((mapping) => Number(mapping.gunNumber))
    .filter((gunNumber) => (
      Number.isInteger(gunNumber)
      && (allowedGunNumbers.size === 0 || allowedGunNumbers.has(gunNumber))
    )))];
  if (!gunNumbers.length) return [];
  const [recipient, sender] = await Promise.all([
    resolveFiringUnitRecipient(client, firingUnit.id, firingUnit),
    resolveActiveFiringPointSender(client, {
      scenarioId,
      firingUnit,
      actorUserId,
    }),
  ]);
  const targetLabel = activeFiringPoint?.name
    ? `FP ${activeFiringPoint.name}`
    : 'FP ไม่ระบุ';
  const results = [];
  for (const gunNumber of gunNumbers) {
    results.push(await upsertOperationalAlert(client, {
      sourceKey: `active-firing-point-changed:${changeId}:${firingUnit.id}:${gunNumber}:gun`,
      scenarioId: String(scenarioId),
      firingUnitId: String(firingUnit.id),
      firingPointId: activeFiringPoint?.id ? String(activeFiringPoint.id) : null,
      gunNumber,
      audience: AUDIENCE_GUN,
      eventType: 'ACTIVE_FIRING_POINT_CHANGED',
      occurredAt,
      payload: {
        title: activeFiringPoint ? 'เปลี่ยนที่ตั้งยิงใช้งาน' : 'ยกเลิกที่ตั้งยิงใช้งาน',
        targetLabel,
        primaryIdentity: 'FIRING_POINT',
        recipient,
        sender,
      },
    }));
  }
  return results;
}

async function createStaffFireOrderAlert(client, {
  mission,
  commands = [],
  firingUnitId = null,
  firingPointId = null,
  occurredAt = new Date(),
}) {
  const first = commands[0];
  const scopedFiringUnitId = firingUnitId || first?.firingUnitId;
  const scopedFiringPointId = firingPointId || first?.firingPointId || null;
  if (!mission?.id || !scopedFiringUnitId) return null;
  const issuedAt = occurredAt instanceof Date ? occurredAt : new Date(occurredAt);
  const issuedKey = Number.isNaN(issuedAt.getTime()) ? String(occurredAt || 'unknown') : issuedAt.toISOString();
  const sender = await resolveMissionFireStationSender(client, mission);
  const { recipient, actionFireStationId } = await resolveStaffAlertFiringUnitContext(
    client,
    scopedFiringUnitId,
  );
  return upsertOperationalAlert(client, {
    sourceKey: `fire-order-issued:${mission.id}:${scopedFiringUnitId}:${scopedFiringPointId || 'no-fp'}:${issuedKey}:staff`,
    scenarioId: mission.scenarioId,
    missionId: mission.id,
    firingUnitId: scopedFiringUnitId,
    firingPointId: scopedFiringPointId,
    audience: AUDIENCE_STAFF,
    eventType: 'FIRE_ORDER_ISSUED',
    occurredAt: Number.isNaN(issuedAt.getTime()) ? new Date() : issuedAt,
    payload: {
      title: 'ออกคำสั่งยิงแล้ว',
      targetLabel: missionTargetLabel(mission),
      shotNumber: 1,
      scope: 'UNIT',
      recipient,
      sender,
      routing: {
        actionFireStationId,
        deliveryPolicy: DELIVERY_POLICY_EXACT,
      },
    },
  });
}

async function createStaffEvidenceAlert(client, {
  mission,
  commands = [],
  dispatchId,
  shotNumber = 1,
  isUpdated = false,
  occurredAt = new Date(),
}) {
  const first = commands[0];
  if (!mission?.id || !first?.firingUnitId) return null;
  const gunNumbers = [...new Set(commands.map((item) => Number(item.gunNumber)).filter(Number.isInteger))].sort((a, b) => a - b);
  const sender = await resolveMissionFireStationSender(client, mission);
  const { recipient, actionFireStationId } = await resolveStaffAlertFiringUnitContext(
    client,
    first.firingUnitId,
  );
  return upsertOperationalAlert(client, {
    sourceKey: `evidence-dispatched:${dispatchId}:staff`,
    scenarioId: mission.scenarioId,
    missionId: mission.id,
    firingUnitId: first.firingUnitId,
    firingPointId: first.firingPointId,
    audience: AUDIENCE_STAFF,
    eventType: 'EVIDENCE_DISPATCHED',
    occurredAt,
    payload: {
      title: isUpdated ? 'ส่งหลักฐานใหม่ไปหมู่ปืน' : 'ส่งหลักฐานไปหมู่ปืน',
      targetLabel: missionTargetLabel(mission),
      shotNumber: Number(shotNumber) || 1,
      gunNumbers,
      isUpdated: Boolean(isUpdated),
      scope: 'UNIT',
      recipient,
      sender,
      routing: {
        actionFireStationId,
        deliveryPolicy: DELIVERY_POLICY_EXACT,
      },
    },
  });
}

function setupIssuedFireOrder(setup = {}) {
  return setup?.controls?.issuedFireOrder
    || setup?.computationSnapshot?.controls?.issuedFireOrder
    || setup?.computedData?.issuedFireOrder
    || null;
}

function massFireForPair(mission = {}, firingUnitId = '', firingPointId = '') {
  const unitId = String(firingUnitId || '');
  const pointId = String(firingPointId || '');
  const setup = (mission?.firingPointSetups || []).find((candidate) => (
    String(candidate?.firingUnitId || '') === unitId
    && String(candidate?.firingPointId || '') === pointId
  ));
  const setupMassFire = setupIssuedFireOrder(setup)?.massFire;
  if (setupMassFire?.groupId) return setupMassFire;
  const missionMassFire = mission?.fireOrder?.massFire;
  if (!missionMassFire?.groupId) return null;
  const exactMember = (missionMassFire.members || []).some((member) => (
    String(member?.firingUnitId || '') === unitId
    && String(member?.firingPointId || '') === pointId
  ));
  return exactMember ? missionMassFire : null;
}

function evaluateGunUnitState(commands = [], shotNumber = 1) {
  const eligible = getEligibleCommands(commands, Number(shotNumber) || 1);
  const gunStates = eligible.map((command) => ({
    gunNumber: Number(command.gunNumber),
    status: String(getGunlineShotStatus(command, Number(shotNumber) || 1) || '').toUpperCase(),
  }));
  const heldGunNumbers = gunStates
    .filter((gun) => gun.status === GUN_STATE_HOLD)
    .map((gun) => gun.gunNumber)
    .sort((left, right) => left - right);
  const ready = gunStates.length > 0
    && gunStates.every((gun) => ['READY', 'FIRED'].includes(gun.status));
  return {
    state: heldGunNumbers.length
      ? GUN_STATE_HOLD
      : ready
        ? GUN_STATE_READY
        : GUN_STATE_PENDING,
    requiredGunNumbers: gunStates.map((gun) => gun.gunNumber).sort((left, right) => left - right),
    heldGunNumbers,
  };
}

function combineGunGroupState(memberStates = []) {
  if (memberStates.some((member) => member.state === GUN_STATE_HOLD)) return GUN_STATE_HOLD;
  if (memberStates.length > 0 && memberStates.every((member) => member.state === GUN_STATE_READY)) {
    return GUN_STATE_READY;
  }
  return GUN_STATE_PENDING;
}

async function upsertGunStateAlert(client, data) {
  if (data?.payload?.active === false) {
    const existing = await client.operationalAlert.findUnique({ where: { sourceKey: data.sourceKey } });
    if (!existing) return { alert: null, changed: false };
  }
  return upsertOperationalAlert(client, data, { mutable: true });
}

function gunStateTitle(state, scope) {
  if (scope === 'GROUP') {
    if (state === GUN_STATE_READY) return 'ทุกหน่วยยิง READY';
    if (state === GUN_STATE_HOLD) return 'หน่วยยิงพร้อมกัน HOLD';
  }
  if (state === GUN_STATE_READY) return 'สถานะ READY จากหน่วยยิง';
  if (state === GUN_STATE_HOLD) return 'สถานะ HOLD จากหน่วยยิง';
  return 'สถานะ GUNLINE';
}

async function reconcileGunlineStateAlerts(client, {
  scenarioId,
  missionId,
  firingUnitId,
  firingPointId,
  executionId = null,
  shotNumber,
  occurredAt = new Date(),
}) {
  const normalizedScenarioId = String(scenarioId || '');
  const normalizedMissionId = String(missionId || '');
  const normalizedUnitId = String(firingUnitId || '');
  const normalizedPointId = String(firingPointId || '');
  const normalizedExecutionId = String(executionId || '');
  const normalizedShotNumber = Number(shotNumber) || 1;
  const [mission, allCommands] = await Promise.all([
    client.fireMission.findUnique({
      where: { id: normalizedMissionId },
      select: {
        id: true,
        scenarioId: true,
        targetNumber: true,
        cffNumber: true,
        cff: true,
        fireOrder: true,
        rounds: {
          select: {
            firingUnitId: true,
            firingPointId: true,
            corrections: true,
          },
          orderBy: { roundSeq: 'asc' },
        },
        destinationFireStationId: true,
        destinationFireStation: { select: { id: true, callSign: true, unitName: true } },
        firingPointSetups: {
          select: {
            firingUnitId: true,
            firingPointId: true,
            controls: true,
            computationSnapshot: true,
            computedData: true,
          },
        },
      },
    }),
    client.gunlineCommand.findMany({
      where: {
        scenarioId: normalizedScenarioId,
        missionId: normalizedMissionId,
        ...(normalizedExecutionId ? { executionId: normalizedExecutionId } : {}),
      },
      orderBy: [{ firingUnitId: 'asc' }, { gunNumber: 'asc' }],
    }),
  ]);
  if (!mission || String(mission.scenarioId) !== normalizedScenarioId) return [];
  const executionTargetLabel = String(
    allCommands.find((command) => command?.commandData?.targetDisplayLabel)?.commandData?.targetDisplayLabel
      || missionTargetLabel(mission),
  );
  const executionKey = normalizedExecutionId || 'legacy';

  const massFire = massFireForPair(mission, normalizedUnitId, normalizedPointId);
  const allMassMembers = massFire?.groupId
    ? (massFire.members || []).map((member) => ({
      firingUnitId: String(member?.firingUnitId || ''),
      firingPointId: String(member?.firingPointId || ''),
      fireStationId: String(member?.fireStationId || ''),
    })).filter((member) => member.firingUnitId && member.firingPointId)
    : [];
  const participatingMassMembers = massFire?.groupId
    ? massFireParticipatingMembers(mission, { massFire })
    : [];
  const massMembers = massFire?.groupId
    ? participatingMassMembers.map((member) => ({
      firingUnitId: String(member?.firingUnitId || ''),
      firingPointId: String(member?.firingPointId || ''),
      fireStationId: String(member?.fireStationId || ''),
    })).filter((member) => member.firingUnitId && member.firingPointId)
    : [];
  const hasMassGroup = Boolean(massFire?.groupId && allMassMembers.length > 1);
  const unitIds = [...new Set([
    normalizedUnitId,
    ...massMembers.map((member) => member.firingUnitId),
  ].filter(Boolean))];
  const units = await client.firingUnit.findMany({
    where: { id: { in: unitIds }, scenarioId: normalizedScenarioId },
    select: { id: true, fireStationId: true, callSign: true, unitName: true },
  });
  const unitById = new Map(units.map((unit) => [String(unit.id), unit]));
  const normalizedMembers = hasMassGroup
    ? massMembers.map((member) => ({
      ...member,
      fireStationId: member.fireStationId || String(unitById.get(member.firingUnitId)?.fireStationId || ''),
    }))
    : [{
      firingUnitId: normalizedUnitId,
      firingPointId: normalizedPointId,
      fireStationId: String(unitById.get(normalizedUnitId)?.fireStationId || ''),
    }];
  const stationIds = [...new Set([
    mission.destinationFireStationId,
    massFire?.higherFireStationId,
    ...normalizedMembers.map((member) => member.fireStationId),
  ].map((value) => String(value || '')).filter(Boolean))];
  const stations = stationIds.length && client?.fireStation?.findMany
    ? await client.fireStation.findMany({
      where: { id: { in: stationIds }, scenarioId: normalizedScenarioId },
      select: { id: true, callSign: true, unitName: true, massFireUnitName: true },
    })
    : [];
  const stationById = new Map(stations.map((station) => [String(station.id), station]));
  if (mission.destinationFireStation?.id && !stationById.has(String(mission.destinationFireStation.id))) {
    stationById.set(String(mission.destinationFireStation.id), mission.destinationFireStation);
  }

  const commandsForMember = (member) => allCommands.filter((command) => (
    String(command?.firingUnitId || '') === member.firingUnitId
    && String(command?.firingPointId || '') === member.firingPointId
  ));
  const memberStates = normalizedMembers.map((member) => ({
    ...member,
    ...evaluateGunUnitState(commandsForMember(member), normalizedShotNumber),
  }));
  const triggerMember = memberStates.find((member) => (
    member.firingUnitId === normalizedUnitId && member.firingPointId === normalizedPointId
  ));
  if (!triggerMember) return [];

  const results = [];
  const triggerUnit = unitById.get(normalizedUnitId) || null;
  const localStationId = String(triggerMember.fireStationId || '');
  if (localStationId) {
    const localStation = stationById.get(localStationId)
      || (localStationId === String(mission.destinationFireStationId || '')
        ? mission.destinationFireStation
        : null);
    const unitStateResult = await upsertGunStateAlert(client, {
      sourceKey: `gun-unit-state:${normalizedMissionId}:${normalizedUnitId}:${normalizedPointId}:${executionKey}:${normalizedShotNumber}`,
      scenarioId: normalizedScenarioId,
      missionId: normalizedMissionId,
      firingUnitId: normalizedUnitId,
      firingPointId: normalizedPointId,
      audience: AUDIENCE_STAFF,
      eventType: GUN_UNIT_STATE_EVENT,
      occurredAt,
      payload: {
        title: gunStateTitle(triggerMember.state, 'UNIT'),
        targetLabel: executionTargetLabel,
        shotNumber: normalizedShotNumber,
        scope: 'UNIT',
        state: triggerMember.state,
        phase: triggerMember.state,
        active: triggerMember.state !== GUN_STATE_PENDING,
        requiredGunNumbers: triggerMember.requiredGunNumbers,
        heldGunNumbers: triggerMember.heldGunNumbers,
        massFireGroupId: hasMassGroup ? String(massFire.groupId) : null,
        routing: {
          actionFireStationId: localStationId,
          deliveryPolicy: hasMassGroup ? DELIVERY_POLICY_EXACT : DELIVERY_POLICY_UPWARD,
        },
        recipient: fireStationAlertSender(localStation, missionDestinationSnapshot(mission)),
        sender: firingUnitAlertSender(triggerUnit),
      },
    });
    if (unitStateResult.alert) results.push(unitStateResult);
  }

  if (hasMassGroup && massFire?.higherFireStationId) {
    const groupState = combineGunGroupState(memberStates);
    const higherStationId = String(massFire.higherFireStationId);
    const higherStation = stationById.get(higherStationId) || null;
    const heldFiringUnitIds = memberStates
      .filter((member) => member.state === GUN_STATE_HOLD)
      .map((member) => member.firingUnitId)
      .sort();
    const groupStateResult = await upsertGunStateAlert(client, {
      sourceKey: `gun-group-state:${String(massFire.groupId)}:${normalizedShotNumber}`,
      scenarioId: normalizedScenarioId,
      missionId: normalizedMissionId,
      audience: AUDIENCE_STAFF,
      eventType: GUN_GROUP_STATE_EVENT,
      occurredAt,
      payload: {
        title: gunStateTitle(groupState, 'GROUP'),
        targetLabel: missionTargetLabel(mission),
        shotNumber: normalizedShotNumber,
        scope: 'GROUP',
        state: groupState,
        phase: groupState,
        active: groupState !== GUN_STATE_PENDING,
        memberCount: memberStates.length,
        heldFiringUnitIds,
        massFireGroupId: String(massFire.groupId),
        routing: {
          actionFireStationId: higherStationId,
          deliveryPolicy: DELIVERY_POLICY_UPWARD,
        },
        recipient: fireStationAlertSender(higherStation),
        sender: buildAlertSender(higherStation?.callSign, higherStation?.massFireUnitName),
      },
    });
    if (groupStateResult.alert) results.push(groupStateResult);
  }
  return results;
}

async function upsertGunProgressAlert(client, {
  scenarioId,
  missionId,
  firingUnitId,
  firingPointId,
  executionId = null,
  shotNumber,
  phase,
  occurredAt = new Date(),
}) {
  const normalizedPhase = String(phase || '').toUpperCase();
  if (normalizedPhase !== 'FIRE') return null;
  const normalizedExecutionId = String(executionId || '');
  const [mission, commands, firingUnit] = await Promise.all([
    client.fireMission.findUnique({
      where: { id: String(missionId) },
      select: {
        id: true,
        targetNumber: true,
        cffNumber: true,
        cff: true,
        fireOrder: true,
        destinationFireStationId: true,
        destinationFireStation: { select: { callSign: true, unitName: true } },
      },
    }),
    client.gunlineCommand.findMany({
      where: {
        scenarioId: String(scenarioId),
        missionId: String(missionId),
        firingUnitId: String(firingUnitId),
        firingPointId: String(firingPointId),
        ...(normalizedExecutionId ? { executionId: normalizedExecutionId } : {}),
      },
      orderBy: { gunNumber: 'asc' },
    }),
    client?.firingUnit?.findUnique ? client.firingUnit.findUnique({
      where: { id: String(firingUnitId) },
      select: {
        callSign: true,
        unitName: true,
        fireStationId: true,
        fireStation: { select: { callSign: true, unitName: true } },
      },
    }) : null,
  ]);
  if (!mission) return null;
  const eligible = getEligibleCommands(commands, Number(shotNumber) || 1);
  if (!eligible.length) return null;
  const guns = eligible.map((command) => {
    const status = getGunlineShotStatus(command, Number(shotNumber) || 1);
    return {
      gunNumber: Number(command.gunNumber),
      status,
      positive: status === 'FIRED',
    };
  });
  const actionFireStationId = String(firingUnit?.fireStationId || '').trim() || null;
  const recipient = fireStationAlertSender(firingUnit?.fireStation)
    || buildAlertSender('UNASSIGNED FDC', 'ไม่ระบุ');
  const executionTargetLabel = String(
    commands.find((command) => command?.commandData?.targetDisplayLabel)?.commandData?.targetDisplayLabel
      || missionTargetLabel(mission),
  );
  return upsertOperationalAlert(client, {
    sourceKey: `gun-${normalizedPhase.toLowerCase()}:${missionId}:${firingUnitId}:${firingPointId}:${normalizedExecutionId || 'legacy'}:${shotNumber}`,
    scenarioId,
    missionId,
    firingUnitId,
    firingPointId,
    audience: AUDIENCE_STAFF,
    eventType: 'GUN_FIRE_PROGRESS',
    occurredAt,
    payload: {
      title: 'สถานะ FIRE จากหมู่ปืน',
      targetLabel: executionTargetLabel,
      shotNumber: Number(shotNumber) || 1,
      phase: normalizedPhase,
      guns,
      acknowledgementOnly: true,
      routing: {
        actionFireStationId,
        deliveryPolicy: DELIVERY_POLICY_UPWARD,
      },
      recipient,
      sender: firingUnitAlertSender(firingUnit),
    },
  }, { mutable: true });
}

async function canReceiveOperationalAlert(client, user, alert) {
  if (!user?.id || !alert) return false;
  if (alert.audience === AUDIENCE_STAFF) {
    const role = String(user.role || '').toUpperCase();
    if (
      !STAFF_ROLES.has(role)
      || !isVisibleOperationalAlert(alert)
      || !(await canAccessScenario(client, user, alert.scenarioId))
    ) return false;
    const mission = alert.mission?.destinationFireStationId !== undefined
      ? alert.mission
      : await client.fireMission.findUnique({
        where: { id: String(alert.missionId) },
        select: { destinationFireStationId: true },
      });
    const routing = operationalAlertRouting({ ...alert, mission });
    const deliveries = await resolveAlertDeliveriesForUser(client, {
      user,
      source: 'OPERATIONAL',
      alertId: alert.id,
      scenarioId: alert.scenarioId,
      actionFireStationId: routing.actionFireStationId,
      revision: alert.revision,
      allowGlobalRoles: new Set(['ADMIN', 'COMMANDER', 'HCO']),
      deliveryPolicy: routing.deliveryPolicy,
      occurredAt: alert.occurredAt,
    });
    return deliveries.length > 0;
  }
  if (alert.audience !== AUDIENCE_GUN || String(user.role || '').toUpperCase() !== 'GUN') return false;
  const assignmentFiringUnitId = await resolveAssignmentFiringUnitId(client, alert.firingUnitId);
  const operationalUnit = await client.firingUnit.findUnique({
    where: { id: String(alert.firingUnitId) },
    select: { activeFiringPointId: true },
  });
  const mapping = await client.gunlineDeviceMapping.findFirst({
    where: {
      userId: user.id,
      scenarioId: alert.scenarioId,
      firingUnitId: assignmentFiringUnitId,
      gunNumber: alert.gunNumber,
      active: true,
    },
    select: { id: true },
  });
  return Boolean(mapping && gunAlertMatchesActiveFiringPoint(
    alert,
    operationalUnit?.activeFiringPointId,
  ));
}

async function listPendingOperationalAlerts(client, user, {
  scenarioId = '',
  requestedFireStationIds = [],
  surface = 'HUB',
} = {}) {
  const role = String(user?.role || '').toUpperCase();
  let where;
  let gunMapping = null;
  if (STAFF_ROLES.has(role)) {
    if (!scenarioId || !(await canAccessScenario(client, user, scenarioId))) return [];
    where = { scenarioId: String(scenarioId), audience: AUDIENCE_STAFF };
  } else if (role === 'GUN') {
    gunMapping = await client.gunlineDeviceMapping.findFirst({
      where: { userId: user.id, active: true },
      include: { firingUnit: { select: { id: true, activeFiringPointId: true } } },
    });
    if (!gunMapping) return [];
    const relatedUnits = client?.firingUnit?.findMany
      ? await client.firingUnit.findMany({
          where: {
            OR: [
              { id: gunMapping.firingUnitId },
              { parentFiringUnitId: gunMapping.firingUnitId },
            ],
          },
          select: { id: true, parentFiringUnitId: true, gunCount: true, gunMvvs: true },
        })
      : [{ id: gunMapping.firingUnitId, parentFiringUnitId: null }];
    const operationalUnitIds = relatedUnits
      .filter((unit) => (
        !unit.parentFiringUnitId
        || getFiringUnitGunNumbers(unit).includes(Number(gunMapping.gunNumber))
      ))
      .map((unit) => unit.id);
    where = {
      scenarioId: gunMapping.scenarioId,
      firingUnitId: { in: operationalUnitIds.length ? operationalUnitIds : [gunMapping.firingUnitId] },
      gunNumber: gunMapping.gunNumber,
      audience: AUDIENCE_GUN,
    };
  } else return [];
  const alerts = await client.operationalAlert.findMany({
    where,
    include: {
      acknowledgements: { where: { userId: user.id }, take: 1 },
      firingUnit: {
        select: {
          callSign: true,
          unitName: true,
          fireStationId: true,
          activeFiringPointId: true,
        },
      },
      mission: {
        select: {
          cff: true,
          destinationFireStationId: true,
          destinationFireStation: { select: { callSign: true, unitName: true } },
        },
      },
    },
    orderBy: [{ occurredAt: 'asc' }, { id: 'asc' }],
    take: 250,
  });
  if (role === 'GUN') {
    return alerts
      .filter((alert) => gunAlertMatchesActiveFiringPoint(
        alert,
        alert.firingUnit?.activeFiringPointId
          ?? (String(alert.firingUnitId) === String(gunMapping.firingUnitId)
            ? gunMapping.firingUnit?.activeFiringPointId
            : null),
      ))
      .filter((alert) => Number(alert.acknowledgements[0]?.acknowledgedRevision || 0) < Number(alert.revision || 1))
      .map(publicOperationalAlert);
  }
  const result = [];
  for (const alert of alerts) {
    if (!isVisibleOperationalAlert(alert)) continue;
    const acknowledgementOnly = isAcknowledgementOnlyStaffAlert(alert);
    const personalAcknowledgedRevision = Number(alert.acknowledgements[0]?.acknowledgedRevision || 0);
    if (acknowledgementOnly && personalAcknowledgedRevision >= Number(alert.revision || 1)) continue;
    const routing = operationalAlertRouting(alert);
    const actionFireStationId = routing.actionFireStationId;
    const deliveries = await resolveAlertDeliveriesForUser(client, {
      user,
      source: 'OPERATIONAL',
      alertId: alert.id,
      scenarioId: alert.scenarioId,
      actionFireStationId,
      revision: alert.revision,
      requestedFireStationIds: acknowledgementOnly ? [] : requestedFireStationIds,
      allowGlobalRoles: new Set(['ADMIN', 'COMMANDER', 'HCO']),
      deliveryPolicy: routing.deliveryPolicy,
      surface,
      occurredAt: alert.occurredAt,
    });
    const visibleDeliveries = acknowledgementOnly
      ? deliveries.slice(0, 1).map((delivery) => ({
          ...delivery,
          deliveryMode: 'WATCH',
          isProxyAcknowledgement: false,
          personalDelivery: true,
        }))
      : deliveries;
    visibleDeliveries.forEach((delivery) => {
      if (delivery.personalDelivery && personalAcknowledgedRevision >= Number(alert.revision || 1)) return;
      result.push(decorateAlertDelivery(
        publicOperationalAlert(alert),
        delivery.personalDelivery
          ? { ...delivery, acknowledgedRevision: personalAcknowledgedRevision }
          : delivery,
        actionFireStationId
      ));
    });
  }
  return result;
}

module.exports = {
  AUDIENCE_GUN,
  AUDIENCE_STAFF,
  STAFF_ROLES,
  canReceiveOperationalAlert,
  createGunActiveFiringPointAlerts,
  createGunDeliveryAlerts,
  createGunEndOfMissionAlerts,
  createStaffFireOrderAlert,
  createStaffEvidenceAlert,
  emitOperationalAlert,
  isAcknowledgementOnlyStaffAlert,
  listPendingOperationalAlerts,
  operationalAlertRouting,
  publicOperationalAlert,
  reconcileGunlineStateAlerts,
  upsertGunProgressAlert,
  upsertOperationalAlert,
};
