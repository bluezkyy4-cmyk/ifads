export function observerFireAlertIdentity(alert) {
  return String(alert?.alertId || alert?.eventId || '').trim();
}

function normalizedId(value) {
  return String(value || '').trim();
}

export function observerFireAlertExecutionKey(source = {}) {
  const firingUnitId = normalizedId(source?.firingUnitId || source?.fireSignal?.firingUnitId);
  const firingPointId = normalizedId(source?.firingPointId || source?.fireSignal?.firingPointId);
  return firingUnitId && firingPointId ? `${firingUnitId}:${firingPointId}` : '';
}

export function matchesObserverFireAlertContext(alert = {}, context = {}) {
  if (!normalizedId(context.missionId) || normalizedId(alert.missionId) !== normalizedId(context.missionId)) {
    return false;
  }
  const alertExecutionKey = observerFireAlertExecutionKey(alert);
  if (!alertExecutionKey) return true;
  return alertExecutionKey === observerFireAlertExecutionKey(context);
}

export function countObserverFireAlertsByMission(alerts = [], currentContext = {}) {
  return (Array.isArray(alerts) ? alerts : []).reduce((counts, alert) => {
    if (matchesObserverFireAlertContext(alert, currentContext)) return counts;
    const missionId = normalizedId(alert?.missionId);
    if (missionId) counts[missionId] = (counts[missionId] || 0) + 1;
    return counts;
  }, {});
}

export function countObserverFireAlertsForExecution(alerts = [], missionId, execution = {}) {
  const executionKey = observerFireAlertExecutionKey(execution);
  if (!executionKey) return 0;
  return (Array.isArray(alerts) ? alerts : []).filter((alert) => (
    normalizedId(alert?.missionId) === normalizedId(missionId)
    && observerFireAlertExecutionKey(alert) === executionKey
  )).length;
}

export function sortObserverFireAlerts(alerts = []) {
  return [...alerts].sort((left, right) => {
    const leftTime = new Date(left?.firedAt || left?.createdAt || 0).getTime() || 0;
    const rightTime = new Date(right?.firedAt || right?.createdAt || 0).getTime() || 0;
    return leftTime - rightTime
      || observerFireAlertIdentity(left).localeCompare(observerFireAlertIdentity(right));
  });
}

export function mergeObserverFireAlerts(current = [], incoming = []) {
  const byId = new Map(
    current.map((item) => [observerFireAlertIdentity(item), item]).filter(([key]) => key),
  );
  (Array.isArray(incoming) ? incoming : [incoming]).forEach((item) => {
    const alertId = observerFireAlertIdentity(item);
    if (alertId) byId.set(alertId, { ...byId.get(alertId), ...item });
  });
  return sortObserverFireAlerts([...byId.values()]);
}

export function removeObserverFireAlert(alerts = [], alertId) {
  return alerts.filter((item) => observerFireAlertIdentity(item) !== String(alertId || ''));
}
