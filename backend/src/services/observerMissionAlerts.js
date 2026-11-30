const { randomUUID } = require('crypto');
const { observerLabel } = require('./cffAlerts');
const { staffScenarioRoom } = require('../socket/rooms');
const {
  alertRecipientFromPayload,
  alertSenderFromPayload,
  fireStationAlertSender,
  observerAlertSender,
} = require('./alertSender');
const {
  DELIVERY_POLICY_BRANCH_UPWARD,
  decorateAlertDelivery,
  emitPersonalizedAlert,
  resolveAlertDeliveriesForUser,
  resolveFdcAlertStationDeliveries,
} = require('./fdcAlertDelivery');
const { resolveMassFireGroup } = require('./massFire');

const ALERT_FIRE_STATION_SELECT = Object.freeze({
  id: true,
  scenarioId: true,
  matchedUserId: true,
  callSign: true,
  unitName: true,
  ownerAssignments: { select: { userId: true } },
});

const GLOBAL_OBSERVER_ALERT_ROLES = new Set(['ADMIN', 'COMMANDER']);
const SUPPRESSED_OBSERVER_ALERT_TYPES = new Set(['OBSERVATION_SAVED']);

const EVENT_COPY = {
  CFF_UPDATED: { kicker: 'OBSERVER UPDATE', title: 'ผู้ตรวจการณ์แก้ไขคำขอยิง' },
  OBSERVATION_SAVED: { kicker: 'OBSERVER REPORT', title: 'ผู้ตรวจการณ์ส่งผลการตรวจ' },
  CORRECTION_SAVED: { kicker: 'OBSERVER CORRECTION', title: 'ผู้ตรวจการณ์ส่งผลการแก้' },
  REPEAT_FIRE: { kicker: 'OBSERVER ACTION', title: 'ผู้ตรวจการณ์ขอยิงซ้ำ' },
  FIRE_FOR_EFFECT: { kicker: 'OBSERVER ACTION', title: 'ผู้ตรวจการณ์ขอยิงหาผล' },
  RECORD_EVIDENCE: { kicker: 'OBSERVER EVIDENCE', title: 'ผู้ตรวจการณ์ส่งหลักฐานกะกำหนด' },
  NO_FIRE: { kicker: 'OBSERVER ACTION', title: 'ผู้ตรวจการณ์บันทึกไม่ยิง' },
  END_OF_MISSION: { kicker: 'OBSERVER EOM', title: 'ผู้ตรวจการณ์ขอจบภารกิจ' },
  POST_FIRE_AMENDMENT: { kicker: 'OBSERVER AMENDMENT', title: 'ผู้ตรวจการณ์แก้ข้อมูลหลังยิง' },
};

function stationLabel(station) {
  const callSign = String(station?.callSign || '').trim();
  const unitName = String(station?.unitName || '').trim();
  if (callSign && unitName) return `${callSign} / ${unitName}`;
  return callSign || unitName || 'UNASSIGNED FDC';
}

function targetLabel(mission) {
  return String(mission?.targetNumber || '').trim() || `CFF #${mission?.cffNumber || '—'}`;
}

function shotDetail(shotNumbers = []) {
  const shots = [...new Set((shotNumbers || []).map(Number).filter((value) => Number.isInteger(value) && value > 0))]
    .sort((left, right) => left - right);
  if (!shots.length) return '';
  if (shots.length === 1) return `นัด ${shots[0]}`;
  return `นัด ${shots.join(', ')}`;
}

function shotNumberFromDetail(detail) {
  const match = String(detail || '').match(/นัด(?:ที่)?\s*(\d+)/u);
  const value = Number(match?.[1]);
  return Number.isInteger(value) && value > 0 ? value : null;
}

function describeObserverMissionEvent(eventType, options = {}) {
  const copy = EVENT_COPY[eventType] || EVENT_COPY.CORRECTION_SAVED;
  const detail = String(options.detail || '').trim() || shotDetail(options.shotNumbers);
  const shotNumber = (options.shotNumbers || [])
    .map(Number)
    .find((value) => Number.isInteger(value) && value > 0) || shotNumberFromDetail(detail);
  return { ...copy, detail, shotNumber };
}

function observerMissionAlertRouting(alert) {
  const payload = alert?.payload && typeof alert.payload === 'object' && !Array.isArray(alert.payload)
    ? alert.payload
    : {};
  const routing = payload.routing && typeof payload.routing === 'object' && !Array.isArray(payload.routing)
    ? payload.routing
    : {};
  return {
    deliveryPolicy: DELIVERY_POLICY_BRANCH_UPWARD,
    branchFireStationId: String(
      routing.branchFireStationId || alert?.fireStationId || alert?.fireStation?.id || ''
    ).trim() || null,
  };
}

async function canUserReceiveObserverMissionAlert(prisma, user, alert) {
  if (SUPPRESSED_OBSERVER_ALERT_TYPES.has(String(alert?.eventType || ''))) return false;
  const role = String(user?.role || '').toUpperCase();
  if (GLOBAL_OBSERVER_ALERT_ROLES.has(role)) return true;
  if (!['FDO', 'COMPUTER'].includes(role) || !alert?.fireStation?.id || !user?.id) return false;
  const routing = observerMissionAlertRouting(alert);
  const deliveries = await resolveAlertDeliveriesForUser(prisma, {
    user,
    source: 'OBSERVER_EVENT',
    alertId: alert.id,
    scenarioId: alert.scenarioId,
    actionFireStationId: alert.fireStation.id,
    ...routing,
    occurredAt: alert.occurredAt,
  });
  return deliveries.length > 0;
}

function buildObserverMissionAlertPayload(alert) {
  const payload = alert?.payload && typeof alert.payload === 'object' && !Array.isArray(alert.payload)
    ? alert.payload
    : {};
  return {
    ...payload,
    shotNumber: Number(payload.shotNumber) || shotNumberFromDetail(payload.detail),
    recipient: alertRecipientFromPayload(payload) || fireStationAlertSender(
      alert?.fireStation,
      alert?.mission?.cff?.destination || {},
    ),
    sender: alertSenderFromPayload(payload) || observerAlertSender(alert?.mission?.cff),
    source: 'OBSERVER_EVENT',
    alertId: alert.id,
    eventId: alert.id,
    eventType: alert.eventType,
    missionId: alert.missionId,
    scenarioId: alert.scenarioId,
    destinationFireStationId: alert.fireStationId || null,
    firingUnitId: String(payload.firingUnitId || payload.executionContext?.firingUnitId || '').trim() || null,
    firingPointId: String(payload.firingPointId || payload.executionContext?.firingPointId || '').trim() || null,
    createdAt: alert.occurredAt,
    occurredAt: alert.occurredAt,
  };
}

async function createObserverMissionAlert(tx, {
  id = randomUUID(),
  mission,
  sourceUserId,
  eventType,
  detail,
  shotNumbers,
  executionContext = null,
}) {
  if (!mission?.id || !mission?.scenarioId) throw new Error('Observer alert requires mission context');
  const firingUnitId = String(executionContext?.firingUnitId || '').trim() || null;
  const firingPointId = String(executionContext?.firingPointId || '').trim() || null;
  const executionUnit = firingUnitId
    ? await tx.firingUnit.findFirst({
      where: { id: firingUnitId, scenarioId: mission.scenarioId },
      select: { fireStationId: true },
    })
    : null;
  const massFireGroup = firingUnitId && firingPointId
    ? resolveMassFireGroup(mission, { firingUnitId, firingPointId })
    : null;
  const controllingHigherFireStationId = String(
    massFireGroup?.fireOrder?.massFire?.higherFireStationId || ''
  ).trim() || null;
  const actionFireStationId = controllingHigherFireStationId
    || (firingUnitId ? executionUnit?.fireStationId || null : mission.destinationFireStationId || null);
  const branchFireStationId = String(executionUnit?.fireStationId || actionFireStationId || '').trim() || null;
  const routingBasis = controllingHigherFireStationId
    ? 'MASS_FIRE_HIGHER_FDC'
    : firingUnitId
      ? 'EXECUTION_CONTEXT'
      : 'CFF_DESTINATION';
  const [scenario, station] = await Promise.all([
    tx.scenario.findUnique({ where: { id: mission.scenarioId }, select: { name: true } }),
    actionFireStationId
      ? tx.fireStation.findUnique({
        where: { id: actionFireStationId },
        select: ALERT_FIRE_STATION_SELECT,
      })
      : null,
  ]);
  const copy = describeObserverMissionEvent(eventType, { detail, shotNumbers });
  return tx.observerMissionAlert.create({
    data: {
      id,
      scenarioId: mission.scenarioId,
      missionId: mission.id,
      fireStationId: station?.id || null,
      sourceUserId: sourceUserId || null,
      eventType,
      payload: {
        ...copy,
        targetLabel: targetLabel(mission),
        cffNumber: mission.cffNumber || null,
        observerLabel: observerLabel(mission.cff),
        recipient: fireStationAlertSender(station, mission?.cff?.destination || {}),
        sender: observerAlertSender(mission.cff),
        scenarioName: scenario?.name || '',
        destinationLabel: stationLabel(station),
        routingBasis,
        routing: {
          deliveryPolicy: DELIVERY_POLICY_BRANCH_UPWARD,
          branchFireStationId,
        },
        firingUnitId,
        firingPointId,
        executionContext: firingUnitId ? { firingUnitId, firingPointId } : null,
      },
    },
    include: {
      fireStation: { select: ALERT_FIRE_STATION_SELECT },
      mission: { select: { cff: true } },
    },
  });
}

async function findObserverMissionAlertRecipientIds(prisma, alert) {
  const globalUsers = await prisma.user.findMany({
    where: {
      status: 'APPROVED',
      role: { in: ['ADMIN', 'COMMANDER'] },
    },
    select: { id: true },
  });
  const routing = observerMissionAlertRouting(alert);
  const hierarchyRecipients = alert?.fireStation?.id
    ? (await resolveFdcAlertStationDeliveries(
      prisma,
      alert.scenarioId,
      alert.fireStation.id,
      routing,
    )).flatMap((delivery) => delivery.ownerUserIds)
    : [];
  return [...new Set([...globalUsers.map((user) => user.id), ...hierarchyRecipients])];
}

async function emitObserverMissionAlert(prisma, io, alert) {
  if (!io?.toUser || !alert) return [];
  if (SUPPRESSED_OBSERVER_ALERT_TYPES.has(String(alert.eventType || ''))) return [];
  try {
    const hydrated = alert.fireStation !== undefined ? alert : await prisma.observerMissionAlert.findUnique({
      where: { id: alert.id },
      include: {
        fireStation: { select: ALERT_FIRE_STATION_SELECT },
        mission: { select: { cff: true } },
      },
    });
    if (!hydrated) return [];
    const payload = buildObserverMissionAlertPayload(hydrated);
    const routing = observerMissionAlertRouting(hydrated);
    const recipientIds = await emitPersonalizedAlert(prisma, io, {
      eventName: 'observer:mission-alert',
      scenarioId: hydrated.scenarioId,
      actionFireStationId: hydrated.fireStationId,
      ...routing,
      payload,
      occurredAt: hydrated.occurredAt,
    });
    io.to(staffScenarioRoom(hydrated.scenarioId)).emit('fdc-alerts:refresh', {
      scenarioId: hydrated.scenarioId,
      reason: 'observer-event',
    });
    return recipientIds;
  } catch (error) {
    console.error('Observer mission alert delivery failed', error);
    return [];
  }
}

async function listPendingObserverMissionAlerts(prisma, user, { scenarioId = '', requestedFireStationIds = [] } = {}) {
  const role = String(user?.role || '').toUpperCase();
  if (!GLOBAL_OBSERVER_ALERT_ROLES.has(role) && !['FDO', 'COMPUTER'].includes(role)) return [];
  const requestedStationSet = new Set((requestedFireStationIds || [])
    .map((value) => String(value || '').trim())
    .filter(Boolean));
  const alerts = await prisma.observerMissionAlert.findMany({
    where: {
      ...(scenarioId ? { scenarioId: String(scenarioId) } : {}),
      eventType: { notIn: [...SUPPRESSED_OBSERVER_ALERT_TYPES] },
    },
    include: {
      fireStation: { select: ALERT_FIRE_STATION_SELECT },
      mission: { select: { cff: true } },
    },
    orderBy: [{ occurredAt: 'asc' }, { id: 'asc' }],
  });
  const result = [];
  for (const alert of alerts) {
    const role = String(user?.role || '').toUpperCase();
    const routing = observerMissionAlertRouting(alert);
    if (GLOBAL_OBSERVER_ALERT_ROLES.has(role)) {
      if (scenarioId && ![
        String(alert.fireStationId || ''),
        String(routing.branchFireStationId || ''),
      ].some((stationId) => requestedStationSet.has(stationId))) {
        continue;
      }
      const personalAcknowledged = await prisma.observerMissionAlertAcknowledgement.findUnique({
        where: { alertId_userId: { alertId: alert.id, userId: user.id } },
        select: { id: true },
      });
      if (!personalAcknowledged) {
        result.push(decorateAlertDelivery(buildObserverMissionAlertPayload(alert), {
          deliveryFireStationId: null,
          deliveryMode: 'WATCH',
          canAcknowledge: true,
        }, alert.fireStationId));
      }
      continue;
    }
    const deliveries = await resolveAlertDeliveriesForUser(prisma, {
      user,
      source: 'OBSERVER_EVENT',
      alertId: alert.id,
      scenarioId: alert.scenarioId,
      actionFireStationId: alert.fireStationId,
      ...routing,
      requestedFireStationIds,
      occurredAt: alert.occurredAt,
    });
    deliveries.forEach((delivery) => result.push(decorateAlertDelivery(
      buildObserverMissionAlertPayload(alert),
      delivery,
      alert.fireStationId
    )));
  }
  return result;
}

async function listPendingObserverMissionAlertsForScenario(prisma, user, scenarioId, requestedFireStationIds = []) {
  const normalizedScenarioId = String(scenarioId || '').trim();
  if (!user?.id || !normalizedScenarioId) return [];
  return listPendingObserverMissionAlerts(prisma, user, {
    scenarioId: normalizedScenarioId,
    requestedFireStationIds,
  });
}

module.exports = {
  GLOBAL_OBSERVER_ALERT_ROLES,
  SUPPRESSED_OBSERVER_ALERT_TYPES,
  buildObserverMissionAlertPayload,
  canUserReceiveObserverMissionAlert,
  createObserverMissionAlert,
  describeObserverMissionEvent,
  emitObserverMissionAlert,
  findObserverMissionAlertRecipientIds,
  listPendingObserverMissionAlerts,
  listPendingObserverMissionAlertsForScenario,
  observerMissionAlertRouting,
  shotDetail,
};
