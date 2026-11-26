function sameId(left, right) {
  return Boolean(left && right && String(left) === String(right));
}

export function matchesExactFireContext(alert, context = {}) {
  return Boolean(
    sameId(alert?.scenarioId, context.scenarioId)
    && sameId(alert?.missionId, context.missionId)
    && sameId(alert?.firingUnitId, context.firingUnitId)
    && sameId(alert?.firingPointId, context.firingPointId)
  );
}

export function matchesAnyFireContext(alert, contexts = []) {
  return (Array.isArray(contexts) ? contexts : []).some((context) => (
    matchesExactFireContext(alert, context)
  ));
}

export function matchesGunFireAlert(alert, {
  mapping,
  missionId,
  firingPointId,
} = {}) {
  const gunNumber = Number(mapping?.gunNumber);
  const eligibleGunNumbers = (alert?.eligibleGunNumbers || []).map(Number);
  return Boolean(
    sameId(alert?.scenarioId, mapping?.scenarioId)
    && sameId(alert?.firingUnitId, mapping?.firingUnitId)
    && sameId(alert?.missionId, missionId)
    && sameId(alert?.firingPointId, firingPointId)
    && Number.isInteger(gunNumber)
    && eligibleGunNumbers.includes(gunNumber)
  );
}

export function matchesXoFireAlert(alert, {
  mapping,
  missionId,
  firingPointId,
} = {}) {
  return Boolean(
    sameId(alert?.scenarioId, mapping?.scenarioId)
    && sameId(alert?.firingUnitId, mapping?.firingUnitId)
    && sameId(alert?.missionId, missionId)
    && sameId(alert?.firingPointId, firingPointId)
  );
}

export function matchesObserverFireAlert(alert, mapping = {}) {
  return Boolean(
    sameId(alert?.scenarioId, mapping?.scenarioId)
    && sameId(alert?.observerId, mapping?.observerId)
  );
}

export function matchesCommanderFireAlert(alert, scenarioId) {
  return sameId(alert?.scenarioId, scenarioId);
}

export function fireAlertSourceLabel(alert = {}) {
  if (alert.triggerGunNumber) return `GUN #${alert.triggerGunNumber}`;
  if (String(alert.triggerRole || '').toUpperCase() === 'ADMIN') return 'ADMIN';
  if (String(alert.source || '').toUpperCase() === 'FDO_CONTROL') return 'FDO';
  return String(alert.triggerRole || alert.source || 'FIRE').toUpperCase();
}
