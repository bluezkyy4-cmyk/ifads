export function isMissionOwnedByMappedObserver(mission, mapping) {
  if (!mapping?.active || !mapping.observerId || !mapping.scenarioId) return false;
  if (String(mission?.scenarioId) !== String(mapping.scenarioId)) return false;
  const ids = [mission?.cff?.observerId, mission?.cff?.observer?.id]
    .filter((id) => id !== undefined && id !== null && id !== '')
    .map(String);
  return ids.length > 0 && ids.every((id) => id === String(mapping.observerId));
}

export function ownObserverMissions(missions, mapping) {
  return (Array.isArray(missions) ? missions : [])
    .filter((mission) => isMissionOwnedByMappedObserver(mission, mapping));
}

export function isObserverAccessError(error) {
  return [401, 403, 404].includes(error?.response?.status);
}
