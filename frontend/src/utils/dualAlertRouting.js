function sameId(left, right) {
  return Boolean(left && right && String(left) === String(right));
}

function dualAlertSourceKey(alert = {}) {
  const source = String(alert.source || 'CFF').trim().toUpperCase();
  const alertId = String(alert.alertId || alert.eventId || alert.missionId || '').trim();
  return alertId ? `${source}:${alertId}` : '';
}

export function resolveDualAlertSides(alert = {}, {
  scenarioId,
  contexts = {},
} = {}) {
  if (!sameId(alert.scenarioId, scenarioId)) return [];

  const sideEntries = [['left', contexts.left || {}], ['right', contexts.right || {}]];
  const firingUnitId = String(alert.firingUnitId || alert.executionContext?.firingUnitId || '').trim();
  const firingPointId = String(alert.firingPointId || alert.executionContext?.firingPointId || '').trim();
  if (firingUnitId && firingPointId) {
    const exactMatches = sideEntries
      .filter(([, context]) => sameId(context.unitId, firingUnitId)
        && sameId(context.firingPointId, firingPointId))
      .map(([side]) => side);
    if (exactMatches.length) return exactMatches;
  }
  if (firingUnitId) {
    const unitMatches = sideEntries
      .filter(([, context]) => sameId(context.unitId, firingUnitId))
      .map(([side]) => side);
    if (unitMatches.length) return unitMatches;
  }

  const actionFireStationId = String(
    alert.actionFireStationId || alert.destinationFireStationId || ''
  ).trim();
  const deliveryFireStationId = String(alert.deliveryFireStationId || '').trim();
  const deliveryMode = String(alert.deliveryMode || '').trim().toUpperCase();
  const matchingSides = (fireStationId) => sideEntries
    .filter(([, context]) => sameId(context.fireStationId, fireStationId))
    .map(([side]) => side);
  const isIncomingCff = String(alert.source || '').trim().toUpperCase() === 'CFF'
    || String(alert.eventType || '').trim().toUpperCase() === 'NEW_CFF';
  const actionMatches = actionFireStationId ? matchingSides(actionFireStationId) : [];
  if (deliveryMode === 'WATCH' && isIncomingCff && actionMatches.length) {
    return actionMatches;
  }
  const deliveryMatches = deliveryMode === 'WATCH' && deliveryFireStationId
    ? matchingSides(deliveryFireStationId)
    : [];
  const matches = deliveryMatches.length
    ? deliveryMatches
    : matchingSides(actionFireStationId || deliveryFireStationId);
  return matches;
}

export function shouldGloballyBlockDualOwnerAction(alert = {}, {
  scenarioId,
} = {}) {
  if (!sameId(alert.scenarioId, scenarioId)) return false;
  if (String(alert.deliveryMode || '').toUpperCase() !== 'ACTION') return false;
  if (alert.isProxyAcknowledgement) return false;

  const actionFireStationId = String(
    alert.actionFireStationId || alert.destinationFireStationId || ''
  ).trim();
  const deliveryFireStationId = String(alert.deliveryFireStationId || '').trim();
  return Boolean(
    actionFireStationId
    && deliveryFireStationId
    && actionFireStationId === deliveryFireStationId
  );
}

export function filterPreferredDualCffAlertDeliveries(alerts = [], routeData = {}) {
  const normalizedAlerts = Array.isArray(alerts) ? alerts : [];
  const renderableDirectActionKeys = new Set(normalizedAlerts.flatMap((alert) => {
    if (String(alert?.deliveryMode || '').trim().toUpperCase() !== 'ACTION') return [];
    if (alert?.isProxyAcknowledgement) return [];
    const key = dualAlertSourceKey(alert);
    if (!key) return [];
    const renderable = shouldGloballyBlockDualOwnerAction(alert, routeData)
      || resolveDualAlertSides(alert, routeData).length > 0;
    return renderable ? [key] : [];
  }));
  const renderableWatchKeys = new Set(normalizedAlerts.flatMap((alert) => {
    if (String(alert?.deliveryMode || '').trim().toUpperCase() !== 'WATCH') return [];
    const key = dualAlertSourceKey(alert);
    return key && resolveDualAlertSides(alert, routeData).length > 0 ? [key] : [];
  }));
  return normalizedAlerts.filter((alert) => {
    const isIncomingCff = String(alert?.source || '').trim().toUpperCase() === 'CFF'
      || String(alert?.eventType || '').trim().toUpperCase() === 'NEW_CFF';
    if (!isIncomingCff) return true;
    const key = dualAlertSourceKey(alert);
    if (!key) return true;
    const deliveryMode = String(alert?.deliveryMode || '').trim().toUpperCase();
    if (deliveryMode === 'WATCH') return !renderableDirectActionKeys.has(key);
    if (deliveryMode === 'ACTION' && alert?.isProxyAcknowledgement) {
      return !renderableDirectActionKeys.has(key) && !renderableWatchKeys.has(key);
    }
    return true;
  });
}
