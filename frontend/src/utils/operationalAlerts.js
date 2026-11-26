export function operationalAlertIdentity(alert) {
  const baseId = operationalAlertBaseId(alert);
  if (!baseId) return '';
  const deliveryId = String(alert?.deliveryFireStationId || '').trim();
  return deliveryId ? `${baseId}::${deliveryId}` : baseId;
}

export function operationalAlertBaseId(alert) {
  return String(alert?.alertId || alert?.eventId || alert?.sourceKey || '');
}

export function sortOperationalAlerts(alerts = []) {
  return [...alerts].sort((left, right) => {
    const delta = new Date(left?.occurredAt || left?.createdAt || 0)
      - new Date(right?.occurredAt || right?.createdAt || 0);
    return delta || operationalAlertIdentity(left).localeCompare(operationalAlertIdentity(right));
  });
}

const GUN_ACTIVE_FP_SCOPED_EVENT_TYPES = new Set([
  'FIRE_ORDER_RECEIVED',
  'EVIDENCE_DISPATCHED',
  'END_OF_MISSION_RECEIVED',
  'END_OF_MISSION_CANCELLED',
  'ACTIVE_FIRING_POINT_CHANGED',
]);

export function matchesGunOperationalAlert(alert, mapping) {
  const baseMatch = String(alert?.audience || '') === 'GUN'
    && String(alert?.scenarioId || '') === String(mapping?.scenarioId || '')
    && String(alert?.firingUnitId || '') === String(mapping?.firingUnitId || '')
    && Number(alert?.gunNumber) === Number(mapping?.gunNumber);
  if (!baseMatch) return false;
  if (!GUN_ACTIVE_FP_SCOPED_EVENT_TYPES.has(String(alert?.eventType || '').toUpperCase())) return true;
  return String(alert?.firingPointId || '')
    === String(mapping?.firingUnit?.activeFiringPointId || '');
}

export function mergeOperationalAlerts(current = [], incoming = []) {
  const rows = Array.isArray(incoming) ? incoming : [incoming];
  const byId = new Map((current || []).map((item) => [operationalAlertIdentity(item), item]));
  rows.forEach((item) => {
    const id = operationalAlertIdentity(item);
    if (!id) return;
    const existing = byId.get(id);
    if (!existing || Number(item?.revision || 1) >= Number(existing?.revision || 1)) byId.set(id, item);
  });
  return sortOperationalAlerts([...byId.values()]);
}

export function removeOperationalAlert(current = [], alertId, revision = Infinity) {
  return (current || []).filter((item) => (
    operationalAlertIdentity(item) !== String(alertId)
    || Number(item?.revision || 1) > Number(revision)
  ));
}

export function resolveDualOperationalAlertSides(alert = {}, {
  scenarioId,
  contexts = {},
  focusedSide = 'left',
} = {}) {
  if (!alert?.scenarioId || String(alert.scenarioId) !== String(scenarioId || '')) return [];
  const scope = String(alert?.scope || '').toUpperCase();
  if (scope === 'GROUP' || scope === 'MULTI_UNIT') return [];
  const pickFocused = (matches) => {
    if (matches.length <= 1) return matches;
    return matches.includes(focusedSide) ? [focusedSide] : [matches[0]];
  };

  const firingUnitId = String(alert?.firingUnitId || '').trim();
  const firingPointId = String(alert?.firingPointId || '').trim();
  if (firingUnitId && firingPointId) {
    return pickFocused(['left', 'right'].filter((side) => {
      const context = contexts?.[side] || {};
      return String(context.unitId || '') === firingUnitId
        && String(context.firingPointId || '') === firingPointId;
    }));
  }
  if (firingUnitId) {
    return pickFocused(['left', 'right'].filter((side) => (
      String(contexts?.[side]?.unitId || '') === firingUnitId
    )));
  }

  const destinationFireStationId = String(
    alert?.destinationFireStationId || alert?.deliveryFireStationId || '',
  ).trim();
  if (destinationFireStationId) {
    const matches = ['left', 'right'].filter((side) => (
      String(contexts?.[side]?.fireStationId || '') === destinationFireStationId
    ));
    return pickFocused(matches);
  }
  return [];
}

export function shouldCenterDualOperationalAlert(alert = {}, {
  scenarioId,
  contexts = {},
} = {}) {
  if (!alert?.scenarioId || String(alert.scenarioId) !== String(scenarioId || '')) return false;
  const scope = String(alert?.scope || '').toUpperCase();
  if (!['GROUP', 'MULTI_UNIT'].includes(scope)) return false;
  const selectedStationIds = new Set(['left', 'right']
    .map((side) => String(contexts?.[side]?.fireStationId || '').trim())
    .filter(Boolean));
  if (!selectedStationIds.size) return false;
  return [
    alert?.actionFireStationId,
    alert?.destinationFireStationId,
    alert?.deliveryFireStationId,
  ].some((value) => selectedStationIds.has(String(value || '').trim()));
}
