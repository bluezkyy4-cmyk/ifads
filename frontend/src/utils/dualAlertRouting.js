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
  const destinationFireStationId = String(
    alert.destinationFireStationId || alert.deliveryFireStationId || ''
  ).trim();
  if (!destinationFireStationId) return [];
  const matches = sideEntries
    .filter(([, context]) => sameId(context.fireStationId, destinationFireStationId))
    .map(([side]) => side);
  if (matches.length <= 1) return matches;
  return matches.includes(focusedSide) ? [focusedSide] : [matches[0]];
}
