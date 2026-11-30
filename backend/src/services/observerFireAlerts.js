const { getMissionObserverId } = require('./fireAlert');
const { firingUnitAlertSender, observerEntityAlertParty } = require('./alertSender');

function firstPresent(...values) {
  return values.find((value) => value !== undefined && value !== null && value !== '');
}

function targetLabel(mission = {}) {
  const target = String(firstPresent(
    mission.targetNumber,
    mission.cff?.targetNumber,
    mission.cffNumber ? `CFF #${mission.cffNumber}` : null,
  ) || 'NO TARGET');
  const executionLabel = String(
    mission?.fireOrder?.executionLabel
    || (mission?.fireOrder?.executionSequence ? `#${mission.fireOrder.executionSequence}` : ''),
  ).trim();
  return [target, executionLabel].filter(Boolean).join(' ');
}

function buildObserverFireAlertPayload(alert) {
  if (!alert) return null;
  return {
    source: 'OBSERVER_FIRE',
    alertId: alert.id,
    eventId: alert.id,
    fireEventId: alert.fireEventId,
    scenarioId: alert.scenarioId,
    missionId: alert.missionId,
    executionId: alert.fireEvent?.executionId || null,
    firingUnitId: alert.fireEvent?.firingUnitId || null,
    firingPointId: alert.fireEvent?.firingPointId || null,
    observerId: alert.observerId,
    shotNumber: alert.shotNumber,
    targetNumber: alert.targetLabel,
    recipient: observerEntityAlertParty(alert.observer),
    sender: firingUnitAlertSender(alert.fireEvent?.firingUnit),
    fireSource: alert.source,
    firedAt: alert.firedAt,
    createdAt: alert.createdAt,
  };
}

async function createObserverFireAlert(client, { fireEvent, mission } = {}) {
  if (!client || !fireEvent?.id || !mission?.id) return null;
  const observerId = getMissionObserverId(mission);
  if (!observerId) return null;
  const observer = await client.observer.findFirst({
    where: { id: observerId, scenarioId: fireEvent.scenarioId },
    select: { id: true, callSign: true, name: true },
  });
  if (!observer) return null;
  return client.observerFireAlert.upsert({
    where: { fireEventId: fireEvent.id },
    create: {
      fireEventId: fireEvent.id,
      scenarioId: fireEvent.scenarioId,
      missionId: fireEvent.missionId,
      observerId,
      shotNumber: fireEvent.shotNumber,
      targetLabel: targetLabel(mission),
      source: fireEvent.source,
      firedAt: fireEvent.firedAt,
    },
    update: {},
    include: {
      fireEvent: {
        select: {
          executionId: true,
          firingUnitId: true,
          firingPointId: true,
          firingUnit: { select: { callSign: true, unitName: true } },
        },
      },
      observer: { select: { callSign: true, name: true } },
    },
  });
}

function canUserReceiveObserverFireAlert(user, mapping, alert) {
  return Boolean(
    String(user?.role || '').toUpperCase() === 'OBSERVER'
    && mapping?.active === true
    && String(mapping.userId || '') === String(user?.id || '')
    && String(mapping.scenarioId || '') === String(alert?.scenarioId || '')
    && String(mapping.observerId || '') === String(alert?.observerId || ''),
  );
}

async function findObserverFireMapping(client, userId) {
  if (!client || !userId) return null;
  return client.observerUserMapping.findUnique({
    where: { userId: String(userId) },
    select: {
      userId: true,
      scenarioId: true,
      observerId: true,
      active: true,
    },
  });
}

async function listPendingObserverFireAlerts(client, user) {
  if (String(user?.role || '').toUpperCase() !== 'OBSERVER') return [];
  const mapping = await findObserverFireMapping(client, user.id);
  if (!mapping?.active) return [];
  const alerts = await client.observerFireAlert.findMany({
    where: {
      scenarioId: mapping.scenarioId,
      observerId: mapping.observerId,
      acknowledgements: { none: { userId: user.id } },
    },
    include: {
      fireEvent: {
        select: {
          executionId: true,
          firingUnitId: true,
          firingPointId: true,
          firingUnit: { select: { callSign: true, unitName: true } },
        },
      },
      observer: { select: { callSign: true, name: true } },
    },
    orderBy: [{ firedAt: 'asc' }, { id: 'asc' }],
  });
  return alerts.map(buildObserverFireAlertPayload);
}

async function findObserverFireAlertRecipientIds(client, alert) {
  if (!client || !alert?.scenarioId || !alert?.observerId) return [];
  const mappings = await client.observerUserMapping.findMany({
    where: {
      scenarioId: alert.scenarioId,
      observerId: alert.observerId,
      active: true,
    },
    select: { userId: true },
  });
  return [...new Set(mappings.map((mapping) => mapping.userId).filter(Boolean).map(String))];
}

async function emitObserverFireAlert(client, io, alert) {
  if (!io?.toUser || !alert) return [];
  const recipientIds = await findObserverFireAlertRecipientIds(client, alert);
  const hydratedAlert = (alert.fireEvent?.firingUnit && alert.observer) || !client?.observerFireAlert?.findUnique
    ? alert
    : (await client.observerFireAlert.findUnique({
        where: { id: alert.id },
        include: {
          fireEvent: {
            select: {
              executionId: true,
              firingUnitId: true,
              firingPointId: true,
              firingUnit: { select: { callSign: true, unitName: true } },
            },
          },
          observer: { select: { callSign: true, name: true } },
        },
      })) || alert;
  const payload = buildObserverFireAlertPayload(hydratedAlert);
  recipientIds.forEach((userId) => io.toUser(userId).emit('observer:fire-alert', payload));
  return recipientIds;
}

module.exports = {
  buildObserverFireAlertPayload,
  canUserReceiveObserverFireAlert,
  createObserverFireAlert,
  emitObserverFireAlert,
  findObserverFireAlertRecipientIds,
  findObserverFireMapping,
  listPendingObserverFireAlerts,
  targetLabel,
};
