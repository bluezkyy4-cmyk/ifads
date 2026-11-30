const { randomUUID } = require('crypto');
const { getEligibleCommands } = require('./fireConfirmation');
const { buildAlertSender, fireStationAlertSender, firingUnitAlertSender } = require('./alertSender');
const { emitPersonalizedAlert } = require('./fdcAlertDelivery');

function firstPresent(...values) {
  return values.find((value) => value !== undefined && value !== null && value !== '');
}

function getMissionObserverId(mission = {}) {
  return String(firstPresent(mission?.cff?.observerId, mission?.cff?.observer?.id) || '');
}

function buildFireAlert({
  mission,
  commands = [],
  scenarioId,
  missionId,
  firingUnitId,
  firingPointId,
  shotNumber,
  source,
  triggerRole,
  triggerGunNumber = null,
  eligibleGunNumbers = null,
  observerFireConfirmed = false,
  firedAt = new Date(),
  eventId = randomUUID(),
} = {}) {
  const normalizedMissionId = String(missionId || mission?.id || '');
  const normalizedFiringUnitId = String(firingUnitId || '');
  const normalizedFiringPointId = String(firingPointId || '');
  const normalizedShotNumber = Math.max(1, Math.floor(Number(shotNumber) || 1));
  const scopedCommands = (Array.isArray(commands) ? commands : []).filter((command) => (
    String(command?.missionId || '') === normalizedMissionId
    && String(command?.firingUnitId || '') === normalizedFiringUnitId
    && String(command?.firingPointId || '') === normalizedFiringPointId
  ));
  const computedEligibleNumbers = getEligibleCommands(scopedCommands, normalizedShotNumber)
    .map((command) => Number(command.gunNumber))
    .filter((gunNumber) => Number.isInteger(gunNumber) && gunNumber > 0);
  const requestedEligibleNumbers = (Array.isArray(eligibleGunNumbers) ? eligibleGunNumbers : [])
    .map(Number)
    .filter((gunNumber) => Number.isInteger(gunNumber) && gunNumber > 0);
  const normalizedTriggerGunNumber = Number(triggerGunNumber);
  const recipientGunNumbers = [...new Set([
    ...(requestedEligibleNumbers.length ? requestedEligibleNumbers : computedEligibleNumbers),
    ...(Number.isInteger(normalizedTriggerGunNumber) && normalizedTriggerGunNumber > 0
      ? [normalizedTriggerGunNumber]
      : []),
  ])].sort((left, right) => left - right);

  return {
    eventId: String(eventId),
    scenarioId: String(scenarioId || mission?.scenarioId || ''),
    missionId: normalizedMissionId,
    firingUnitId: normalizedFiringUnitId,
    firingPointId: normalizedFiringPointId,
    observerId: getMissionObserverId(mission),
    shotNumber: normalizedShotNumber,
    targetNumber: String(firstPresent(
      scopedCommands[0]?.commandData?.targetDisplayLabel,
      mission?.targetNumber,
      mission?.cff?.targetNumber,
      mission?.cffNumber ? `CFF #${mission.cffNumber}` : null,
    ) || 'NO TARGET'),
    eligibleGunNumbers: recipientGunNumbers,
    triggerGunNumber: Number.isInteger(normalizedTriggerGunNumber) && normalizedTriggerGunNumber > 0
      ? normalizedTriggerGunNumber
      : null,
    source: String(source || 'UNKNOWN'),
    triggerRole: String(triggerRole || ''),
    observerFireConfirmed: observerFireConfirmed === true,
    firedAt: firedAt instanceof Date ? firedAt.toISOString() : new Date(firedAt).toISOString(),
  };
}

async function getFireAlertRecipientUserIds(client, alert) {
  if (!client || !alert?.scenarioId || !alert?.firingUnitId) {
    return { gunUserIds: [], xoUserIds: [], observerUserIds: [] };
  }
  const gunNumbers = (alert.eligibleGunNumbers || []).map(Number).filter(Number.isInteger);
  const [gunMappings, xoMappings, observerMappings] = await Promise.all([
    gunNumbers.length
      ? client.gunlineDeviceMapping.findMany({
          where: {
            scenarioId: alert.scenarioId,
            firingUnitId: alert.firingUnitId,
            gunNumber: { in: gunNumbers },
            active: true,
          },
          select: { userId: true },
        })
      : [],
    client.xoUserMapping.findMany({
      where: {
        scenarioId: alert.scenarioId,
        firingUnitId: alert.firingUnitId,
        active: true,
      },
      select: { userId: true },
    }),
    alert.observerId && alert.observerFireConfirmed === true
      ? client.observerUserMapping.findMany({
          where: {
            scenarioId: alert.scenarioId,
            observerId: alert.observerId,
            active: true,
          },
          select: { userId: true },
        })
      : [],
  ]);
  return {
    gunUserIds: gunMappings.map((mapping) => mapping.userId),
    xoUserIds: xoMappings.map((mapping) => mapping.userId),
    observerUserIds: observerMappings.map((mapping) => mapping.userId),
  };
}

async function emitFireAlert(io, client, alert) {
  if (!io || !alert?.scenarioId || !alert?.eventId) return;
  const [recipients, firingUnit, mission] = await Promise.all([
    getFireAlertRecipientUserIds(client, alert),
    alert.firingUnitId && client?.firingUnit?.findUnique
      ? client.firingUnit.findUnique({
          where: { id: String(alert.firingUnitId) },
          select: {
            callSign: true,
            unitName: true,
            fireStationId: true,
            fireStation: { select: { callSign: true, unitName: true } },
          },
        })
      : null,
    alert.missionId && client?.fireMission?.findUnique
      ? client.fireMission.findUnique({
          where: { id: String(alert.missionId) },
          select: {
            cff: true,
            destinationFireStationId: true,
            destinationFireStation: { select: { callSign: true, unitName: true } },
          },
        })
      : null,
  ]);
  const publicAlert = {
    ...alert,
    recipient: alert.recipient || fireStationAlertSender(
      mission?.destinationFireStation,
      mission?.cff?.destination || {},
    ),
    sender: alert.sender || firingUnitAlertSender(firingUnit),
  };
  const actionFireStationId = String(firingUnit?.fireStationId || '').trim() || null;
  const staffAlert = {
    ...publicAlert,
    recipient: fireStationAlertSender(firingUnit?.fireStation)
      || buildAlertSender('UNASSIGNED FDC', 'ไม่ระบุ'),
  };
  await emitPersonalizedAlert(client, io, {
    eventName: 'mission:fire-alert',
    scenarioId: alert.scenarioId,
    actionFireStationId,
    payload: {
      ...staffAlert,
      destinationFireStationId: actionFireStationId,
    },
    globalRoles: ['ADMIN', 'COMMANDER', 'HCO'],
    deliveryModeOverride: 'WATCH',
    dedupePerUser: true,
    occurredAt: alert.firedAt,
  });
  const userIds = new Set([
    ...recipients.gunUserIds,
    ...recipients.xoUserIds,
    ...recipients.observerUserIds,
  ].filter(Boolean).map(String));
  userIds.forEach((userId) => io.toUser(userId).emit('mission:fire-alert', publicAlert));
}

module.exports = {
  buildFireAlert,
  emitFireAlert,
  getFireAlertRecipientUserIds,
  getMissionObserverId,
};
