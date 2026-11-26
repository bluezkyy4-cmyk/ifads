export function observerFireAlertIdentity(alert) {
  return String(alert?.alertId || alert?.eventId || '').trim();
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
