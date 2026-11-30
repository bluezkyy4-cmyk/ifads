function sameId(left, right) {
  return Boolean(left && right && String(left) === String(right));
}

export function resolveDualAlertSides(alert = {}, {
  scenarioId,
  contexts = {},
  focusedSide = 'left',
} = {}) {
  if (!sameId(alert.scenarioId, scenarioId)) return [];

  const sideEntries = [['left', contexts.left || {}], ['right', contexts.right || {}]];
  const actionFireStationId = String(alert.destinationFireStationId || '').trim();
  const deliveryFireStationId = String(alert.deliveryFireStationId || '').trim();
  const deliveryMode = String(alert.deliveryMode || '').trim().toUpperCase();
  const matchingSides = (fireStationId) => sideEntries
    .filter(([, context]) => sameId(context.fireStationId, fireStationId))
    .map(([side]) => side);
  const deliveryMatches = deliveryMode === 'WATCH' && deliveryFireStationId
    ? matchingSides(deliveryFireStationId)
    : [];
  const matches = deliveryMatches.length
    ? deliveryMatches
    : matchingSides(actionFireStationId || deliveryFireStationId);
  if (matches.length <= 1) return matches;
  return matches.includes(focusedSide) ? [focusedSide] : [matches[0]];
}

export function shouldGloballyBlockDualOwnerAction(alert = {}, {
  scenarioId,
} = {}) {
  if (!sameId(alert.scenarioId, scenarioId)) return false;
  if (String(alert.deliveryMode || '').toUpperCase() !== 'ACTION') return false;
  if (alert.isProxyAcknowledgement) return false;

  const actionFireStationId = String(alert.destinationFireStationId || '').trim();
  const deliveryFireStationId = String(alert.deliveryFireStationId || '').trim();
  return Boolean(
    actionFireStationId
    && deliveryFireStationId
    && actionFireStationId === deliveryFireStationId
  );
}
