export function cffAlertIdentity(alert) {
  const baseId = cffSourceAlertId(alert);
  if (!baseId) return '';
  const deliveryId = String(alert?.deliveryFireStationId || '').trim();
  return deliveryId ? `${baseId}::${deliveryId}` : baseId;
}

export function cffSourceAlertId(alert) {
  const alertId = String(alert?.alertId || '').trim();
  if (alertId) return alertId;
  const missionId = String(alert?.missionId || '').trim();
  return missionId ? `cff:${missionId}` : '';
}

export function sortCffAlerts(alerts = []) {
  return [...alerts].sort((left, right) => {
    const timeDifference = new Date(left?.createdAt || 0) - new Date(right?.createdAt || 0);
    return timeDifference || cffAlertIdentity(left).localeCompare(cffAlertIdentity(right));
  });
}

export function mergeCffAlerts(current = [], incoming = []) {
  const byAlert = new Map(current.map((item) => [cffAlertIdentity(item), item]).filter(([key]) => key));
  (Array.isArray(incoming) ? incoming : [incoming]).forEach((item) => {
    const alertId = cffAlertIdentity(item);
    if (alertId) byAlert.set(alertId, { ...byAlert.get(alertId), ...item });
  });
  return sortCffAlerts([...byAlert.values()]);
}

export function removeCffAlert(alerts = [], alertId) {
  return alerts.filter((item) => cffAlertIdentity(item) !== String(alertId || ''));
}
