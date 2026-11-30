function objectValue(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
}

function cleanText(value) {
  return String(value ?? '').trim();
}

function normalizeObserverMessage(value) {
  const source = objectValue(value);
  if (!source) return null;
  const id = cleanText(source.id);
  const missionId = cleanText(source.missionId);
  const targetNumber = cleanText(source.targetNumber);
  const rounds = Number(source.rounds);
  if (!id || !missionId || !targetNumber || !Number.isInteger(rounds) || rounds < 1) return null;

  const firingUnits = (Array.isArray(source.firingUnits) ? source.firingUnits : [])
    .map((unit) => ({
      id: cleanText(unit?.id),
      label: cleanText(unit?.label),
    }))
    .filter((unit) => unit.id && unit.label);
  const memberContexts = (Array.isArray(source.memberContexts) ? source.memberContexts : [])
    .map((context) => ({
      firingUnitId: cleanText(context?.firingUnitId),
      firingPointId: cleanText(context?.firingPointId),
    }))
    .filter((context) => context.firingUnitId && context.firingPointId);

  return {
    id,
    missionId,
    executionId: cleanText(source.executionId) || null,
    massFireGroupId: cleanText(source.massFireGroupId) || null,
    targetNumber,
    unitToFireName: cleanText(source.unitToFireName),
    firingUnits,
    memberContexts,
    changeRequest: cleanText(source.changeRequest),
    rounds,
    sentAt: source.sentAt || null,
    sentBy: objectValue(source.sentBy) ? {
      id: cleanText(source.sentBy.id) || null,
      displayName: cleanText(source.sentBy.displayName) || null,
      role: cleanText(source.sentBy.role) || null,
    } : null,
  };
}

function projectObserverMessages(sheets = []) {
  const byId = new Map();
  (Array.isArray(sheets) ? sheets : []).forEach((sheet) => {
    const rawMessage = objectValue(sheet?.observerMessage);
    const inferredUnitToFireName = cleanText(
      sheet?.fireOrder?.massFire?.unitToFireName || sheet?.fireOrder?.unitToFireName
    );
    const message = normalizeObserverMessage(rawMessage ? {
      ...rawMessage,
      unitToFireName: cleanText(rawMessage.unitToFireName) || inferredUnitToFireName,
    } : null);
    if (!message) return;
    const existing = byId.get(message.id);
    const existingTime = Date.parse(existing?.sentAt || '') || 0;
    const nextTime = Date.parse(message.sentAt || '') || 0;
    if (!existing || nextTime >= existingTime) byId.set(message.id, message);
  });
  return [...byId.values()].sort((left, right) => (
    (Date.parse(left.sentAt || '') || 0) - (Date.parse(right.sentAt || '') || 0)
  ));
}

module.exports = {
  normalizeObserverMessage,
  projectObserverMessages,
};
