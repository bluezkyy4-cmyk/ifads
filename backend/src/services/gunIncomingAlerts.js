const { randomUUID } = require('crypto');

function firstPresent(...values) {
  return values.find((value) => value !== undefined && value !== null && value !== '');
}

function normalizedGunNumber(value) {
  const gunNumber = Number(value);
  return Number.isInteger(gunNumber) && gunNumber > 0 ? gunNumber : null;
}

function isoDate(value) {
  const parsed = value instanceof Date ? value : new Date(value);
  return Number.isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
}

function commandScope(command = {}) {
  const gunNumber = normalizedGunNumber(command.gunNumber);
  const scenarioId = String(command.scenarioId || '');
  const firingUnitId = String(command.firingUnitId || '');
  if (!scenarioId || !firingUnitId || gunNumber == null) return null;
  return {
    scenarioId,
    firingUnitId,
    gunNumber,
    key: `${scenarioId}:${firingUnitId}:${gunNumber}`,
  };
}

async function assignmentSourceByUnitId(client, unitIds = []) {
  const ids = [...new Set(unitIds.map(String).filter(Boolean))];
  const result = new Map(ids.map((id) => [id, id]));
  if (!ids.length || !client?.firingUnit?.findMany) return result;
  const units = await client.firingUnit.findMany({
    where: { id: { in: ids } },
    select: { id: true, parentFiringUnitId: true },
  });
  units.forEach((unit) => result.set(String(unit.id), String(unit.parentFiringUnitId || unit.id)));
  return result;
}

function assignmentScope(scope, sourceByUnitId) {
  const firingUnitId = sourceByUnitId.get(scope.firingUnitId) || scope.firingUnitId;
  return {
    ...scope,
    firingUnitId,
    key: `${scope.scenarioId}:${firingUnitId}:${scope.gunNumber}`,
  };
}

function buildGunIncomingAlert({
  mission,
  command,
  kind,
  shotNumber = 1,
  dispatchId = null,
  isUpdated = false,
  sentAt = new Date(),
  eventId = randomUUID(),
} = {}) {
  const scope = commandScope(command);
  if (!scope || !command?.id) return null;
  const normalizedKind = String(kind || '').trim().toUpperCase();
  if (!['FIRE_ORDER', 'EVIDENCE'].includes(normalizedKind)) return null;
  const normalizedShotNumber = Math.max(1, Math.floor(Number(shotNumber) || 1));
  return {
    eventId: String(eventId),
    kind: normalizedKind,
    scenarioId: scope.scenarioId,
    missionId: String(command.missionId || mission?.id || ''),
    firingUnitId: scope.firingUnitId,
    firingPointId: String(command.firingPointId || ''),
    gunNumber: scope.gunNumber,
    commandId: String(command.id),
    targetNumber: String(firstPresent(
      command.commandData?.targetDisplayLabel,
      command.targetNumber,
      command.commandData?.targetNumber,
      mission?.targetNumber,
      mission?.cff?.targetNumber,
      mission?.cffNumber ? `CFF #${mission.cffNumber}` : null,
    ) || 'NO TARGET'),
    shotNumber: normalizedShotNumber,
    dispatchId: dispatchId ? String(dispatchId) : null,
    isUpdated: isUpdated === true,
    sentAt: isoDate(sentAt),
  };
}

async function emitGunIncomingAlerts(io, client, {
  mission,
  commands = [],
  kind,
  shotNumber = 1,
  dispatchId = null,
  isUpdated = false,
  sentAt = new Date(),
  eventId = randomUUID(),
} = {}) {
  if (!io?.toUser || !client?.gunlineDeviceMapping) return [];
  const commandList = (Array.isArray(commands) ? commands : []).filter((command) => commandScope(command));
  if (!commandList.length) return [];
  const sourceByUnitId = await assignmentSourceByUnitId(
    client,
    commandList.map((command) => command.firingUnitId),
  );

  const scopes = [...new Map(commandList.map((command) => {
    const scope = assignmentScope(commandScope(command), sourceByUnitId);
    return [scope.key, scope];
  })).values()];
  const mappings = await client.gunlineDeviceMapping.findMany({
    where: {
      active: true,
      OR: scopes.map(({ scenarioId, firingUnitId, gunNumber }) => ({
        scenarioId,
        firingUnitId,
        gunNumber,
      })),
    },
    select: {
      userId: true,
      scenarioId: true,
      firingUnitId: true,
      gunNumber: true,
    },
  });
  const mappingByScope = new Map(mappings.map((mapping) => {
    const scope = commandScope(mapping);
    return [scope?.key, mapping];
  }).filter(([key]) => key));

  const emitted = [];
  commandList.forEach((command) => {
    const scope = assignmentScope(commandScope(command), sourceByUnitId);
    const mapping = mappingByScope.get(scope.key);
    if (!mapping?.userId) return;
    const alert = buildGunIncomingAlert({
      mission,
      command,
      kind,
      shotNumber,
      dispatchId,
      isUpdated,
      sentAt,
      eventId: `${eventId}:${command.id}`,
    });
    if (!alert) return;
    io.toUser(mapping.userId).emit('gunline:incoming-alert', alert);
    emitted.push({ userId: String(mapping.userId), alert });
  });
  return emitted;
}

module.exports = {
  buildGunIncomingAlert,
  emitGunIncomingAlerts,
};
