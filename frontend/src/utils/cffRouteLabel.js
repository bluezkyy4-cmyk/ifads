function normalizeText(value) {
  return String(value ?? '').trim();
}

function entityCallLabel(entity = null) {
  return normalizeText(
    entity?.callSign
    || entity?.shortName
    || entity?.unitName
    || entity?.name
  );
}

function findEntityById(items = [], entityId = '') {
  const normalizedId = normalizeText(entityId);
  if (!normalizedId) return null;
  return items.find((item) => normalizeText(item?.id) === normalizedId) || null;
}

export function getMissionCffRouteLabels(mission = {}, options = {}) {
  const cff = mission?.cff || {};
  const destinationId = normalizeText(
    mission?.destinationFireStationId
    || cff?.destination?.id
    || cff?.destinationId
  );
  const observerId = normalizeText(cff?.observer?.id || cff?.observerId);

  const currentDestination = findEntityById(options.fireStations, destinationId);
  const currentObserver = findEntityById(options.observers, observerId);

  return {
    destination: entityCallLabel(currentDestination) || entityCallLabel(cff.destination) || '—',
    source: entityCallLabel(currentObserver) || entityCallLabel(cff.observer) || '—',
  };
}

export function formatMissionCffRouteLabel(mission = {}, options = {}) {
  const labels = getMissionCffRouteLabels(mission, options);
  return `${labels.destination} จาก ${labels.source}`;
}
