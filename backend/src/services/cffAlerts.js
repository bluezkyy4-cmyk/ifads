const { staffScenarioRoom } = require('../socket/rooms');
const { fireStationAlertSender, observerAlertSender } = require('./alertSender');
const {
  DELIVERY_POLICY_BRANCH_UPWARD,
  decorateAlertDelivery,
  emitPersonalizedAlert,
  resolveAlertDeliveriesForUser,
  resolveFdcAlertStationDeliveries,
} = require('./fdcAlertDelivery');

const GLOBAL_CFF_ALERT_ROLES = new Set(['ADMIN', 'COMMANDER']);

function objectRecord(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
}

function destinationStationIdFromCff(cff) {
  return String(objectRecord(cff)?.destination?.id || '').trim() || null;
}

function setupHasIssuedFireOrder(setup) {
  return Boolean(objectRecord(objectRecord(setup)?.controls)?.issuedFireOrder);
}

function isMissionAwaitingFirstFireOrder(mission) {
  if (!objectRecord(mission?.cff)) return false;
  if (String(mission?.status || '').toUpperCase() !== 'PENDING') return false;
  if (String(mission?.targetNumber || '').trim()) return false;
  if (objectRecord(mission?.fireOrder)) return false;
  return !(mission?.firingPointSetups || []).some(setupHasIssuedFireOrder);
}

async function canUserReceiveCffAlert(
  prisma,
  user,
  destinationFireStation,
  scenarioId = null,
  occurredAt = null,
) {
  const role = String(user?.role || '').toUpperCase();
  if (GLOBAL_CFF_ALERT_ROLES.has(role)) return true;
  if (!['FDO', 'COMPUTER'].includes(role) || !user?.id || !destinationFireStation?.id) return false;
  const deliveries = await resolveAlertDeliveriesForUser(prisma, {
    user,
    source: 'CFF',
    alertId: '',
    scenarioId: scenarioId || destinationFireStation.scenarioId,
    actionFireStationId: destinationFireStation.id,
    branchFireStationId: destinationFireStation.id,
    deliveryPolicy: DELIVERY_POLICY_BRANCH_UPWARD,
    occurredAt,
  });
  return deliveries.length > 0;
}

function observerLabel(cff) {
  const observer = objectRecord(cff)?.observer || {};
  const callSign = String(observer.callSign || '').trim();
  const name = String(observer.shortName || observer.name || '').trim();
  if (callSign && name) return `${callSign} - ${name}`;
  return callSign || name || 'ผู้ตรวจการณ์ไม่ระบุ';
}

function destinationLabel(mission) {
  const station = mission?.destinationFireStation;
  const snapshot = objectRecord(mission?.cff)?.destination || {};
  const callSign = String(station?.callSign || snapshot.callSign || '').trim();
  const unitName = String(station?.unitName || snapshot.unitName || '').trim();
  if (callSign && unitName) return `${callSign} / ${unitName}`;
  return callSign || unitName || 'FDC ไม่ระบุ';
}

function buildCffAlertPayload(mission) {
  const destinationSnapshot = objectRecord(mission?.cff)?.destination || {};
  return {
    source: 'CFF',
    alertId: `cff:${mission.id}`,
    eventId: `cff:new:${mission.id}`,
    eventType: 'NEW_CFF',
    kicker: 'INCOMING CFF',
    title: 'มีคำขอยิงใหม่',
    targetLabel: `CFF #${mission.cffNumber || '—'}`,
    missionId: mission.id,
    scenarioId: mission.scenarioId,
    scenarioName: mission.scenario?.name || '',
    destinationFireStationId: mission.destinationFireStationId || null,
    destinationLabel: destinationLabel(mission),
    cffNumber: mission.cffNumber,
    observerLabel: observerLabel(mission.cff),
    recipient: fireStationAlertSender(mission.destinationFireStation, destinationSnapshot),
    sender: observerAlertSender(mission.cff),
    createdAt: mission.createdAt,
  };
}

async function findCffAlertRecipientIds(prisma, destinationFireStation) {
  const globalUsers = await prisma.user.findMany({
    where: {
      status: 'APPROVED',
      role: { in: ['ADMIN', 'COMMANDER'] },
    },
    select: { id: true },
  });
  const hierarchyRecipients = destinationFireStation?.id
    ? (await resolveFdcAlertStationDeliveries(
      prisma,
      destinationFireStation.scenarioId,
      destinationFireStation.id,
      {
        deliveryPolicy: DELIVERY_POLICY_BRANCH_UPWARD,
        branchFireStationId: destinationFireStation.id,
      },
    )).flatMap((delivery) => delivery.ownerUserIds)
    : [];
  return [...new Set([...globalUsers.map((user) => user.id), ...hierarchyRecipients])];
}

async function emitNewCffAlert(prisma, io, mission) {
  if (!io?.toUser || !mission) return [];
  try {
    const payload = buildCffAlertPayload(mission);
    const recipientIds = await emitPersonalizedAlert(prisma, io, {
      eventName: 'cff:new-alert',
      scenarioId: mission.scenarioId,
      actionFireStationId: mission.destinationFireStationId,
      branchFireStationId: mission.destinationFireStationId,
      deliveryPolicy: DELIVERY_POLICY_BRANCH_UPWARD,
      payload,
      occurredAt: mission.createdAt,
    });
    io.to(staffScenarioRoom(mission.scenarioId)).emit('fdc-alerts:refresh', {
      scenarioId: mission.scenarioId,
      reason: 'new-cff',
    });
    return recipientIds;
  } catch (error) {
    console.error('CFF alert delivery failed', error);
    return [];
  }
}

async function emitCffAlertRefresh(prisma, io, missionId, reason) {
  if (!io?.toUser || !missionId) return [];
  try {
    const mission = await prisma.fireMission.findUnique({
      where: { id: missionId },
      include: {
        destinationFireStation: {
          select: {
            id: true,
            scenarioId: true,
            matchedUserId: true,
            ownerAssignments: { select: { userId: true } },
          },
        },
      },
    });
    const recipientIds = await findCffAlertRecipientIds(prisma, mission?.destinationFireStation || null);
    recipientIds.forEach((userId) => io.toUser(userId).emit('cff:alerts:refresh', {
      missionId,
      scenarioId: mission?.scenarioId || null,
      reason,
    }));
    if (mission?.scenarioId) {
      io.to(staffScenarioRoom(mission.scenarioId)).emit('dual:cff-alerts:refresh', {
        missionId,
        scenarioId: mission.scenarioId,
        reason,
      });
    }
    return recipientIds;
  } catch (error) {
    console.error('CFF alert reconciliation failed', error);
    return [];
  }
}

async function listPendingCffAlerts(prisma, user, { scenarioId = '', requestedFireStationIds = [] } = {}) {
  const role = String(user?.role || '').toUpperCase();
  if (!GLOBAL_CFF_ALERT_ROLES.has(role) && !['FDO', 'COMPUTER'].includes(role)) return [];
  const requestedStationSet = new Set((requestedFireStationIds || [])
    .map((value) => String(value || '').trim())
    .filter(Boolean));
  const missions = await prisma.fireMission.findMany({
    where: {
      status: 'PENDING',
      targetNumber: null,
      ...(scenarioId ? { scenarioId: String(scenarioId) } : {}),
    },
    include: {
      scenario: { select: { id: true, name: true } },
      destinationFireStation: {
        select: {
          id: true,
          scenarioId: true,
          matchedUserId: true,
          callSign: true,
          unitName: true,
          ownerAssignments: { select: { userId: true } },
        },
      },
      firingPointSetups: { select: { controls: true } },
      cffAlertAcknowledgements: {
        where: { userId: user.id },
        select: { id: true },
      },
    },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });
  const result = [];
  for (const mission of missions) {
    if (!isMissionAwaitingFirstFireOrder(mission)) continue;
    const role = String(user?.role || '').toUpperCase();
    if (GLOBAL_CFF_ALERT_ROLES.has(role)) {
      if (scenarioId && !requestedStationSet.has(String(mission.destinationFireStationId || ''))) {
        continue;
      }
      if (mission.cffAlertAcknowledgements.length === 0) {
        result.push(decorateAlertDelivery(buildCffAlertPayload(mission), {
          deliveryFireStationId: null,
          deliveryMode: 'WATCH',
          canAcknowledge: true,
        }, mission.destinationFireStationId));
      }
      continue;
    }
    const deliveries = await resolveAlertDeliveriesForUser(prisma, {
      user,
      source: 'CFF',
      alertId: `cff:${mission.id}`,
      scenarioId: mission.scenarioId,
      actionFireStationId: mission.destinationFireStationId,
      branchFireStationId: mission.destinationFireStationId,
      deliveryPolicy: DELIVERY_POLICY_BRANCH_UPWARD,
      requestedFireStationIds,
      occurredAt: mission.createdAt,
    });
    deliveries.forEach((delivery) => {
      result.push(decorateAlertDelivery(
        buildCffAlertPayload(mission),
        delivery,
        mission.destinationFireStationId
      ));
    });
  }
  return result;
}

async function listPendingCffAlertsForScenario(prisma, user, scenarioId, requestedFireStationIds = []) {
  const normalizedScenarioId = String(scenarioId || '').trim();
  if (!user?.id || !normalizedScenarioId) return [];
  return listPendingCffAlerts(prisma, user, {
    scenarioId: normalizedScenarioId,
    requestedFireStationIds,
  });
}

module.exports = {
  GLOBAL_CFF_ALERT_ROLES,
  buildCffAlertPayload,
  canUserReceiveCffAlert,
  destinationStationIdFromCff,
  emitCffAlertRefresh,
  emitNewCffAlert,
  findCffAlertRecipientIds,
  isMissionAwaitingFirstFireOrder,
  listPendingCffAlerts,
  listPendingCffAlertsForScenario,
  observerLabel,
};
