function firstPresent(...values) {
  return values.find((value) => value !== undefined && value !== null && value !== '');
}

export function formatUnitFiringPointLabel(unitName, firingPointName, fallback = '') {
  const unit = String(unitName || '').trim();
  const point = String(firingPointName || '').trim();
  if (unit && point) return `${unit} - ${point}`;
  return unit || point || fallback;
}

export function getFireOrderFiringPointId(fireOrder = {}) {
  return String(firstPresent(
    fireOrder?.computationSnapshot?.controls?.firingPointId,
    fireOrder?.computationSetup?.firingPointId,
    fireOrder?.controls?.firingPointId,
    fireOrder?.firingPointId,
  ) || '');
}

export function getSetupIssuedFireOrder(setup = {}) {
  const issued = setup?.controls?.issuedFireOrder;
  return issued && typeof issued === 'object' ? issued : null;
}

export function fireOrderMatchesFiringPoint(fireOrder = {}, firingPointId = '') {
  const orderPointId = getFireOrderFiringPointId(fireOrder);
  return Boolean(orderPointId && firingPointId && String(orderPointId) === String(firingPointId));
}

export function getMissionSetupForFiringPoint(mission = {}, firingPointId = '', scenarioSetups = []) {
  if (!mission?.id || !firingPointId) return null;
  const missionId = String(mission.id);
  const pointId = String(firingPointId);
  const allSetups = [
    ...(Array.isArray(mission?.firingPointSetups) ? mission.firingPointSetups : []),
    ...(Array.isArray(scenarioSetups) ? scenarioSetups : []),
  ];
  return allSetups.find((setup) => (
    String(setup?.missionId || missionId) === missionId
    && String(setup?.firingPointId || '') === pointId
  )) || null;
}

function getMissionFiringPointIds(mission = {}, scenarioSetups = []) {
  if (!mission?.id) return new Set();
  const missionId = String(mission.id);
  const allSetups = [
    ...(Array.isArray(mission?.firingPointSetups) ? mission.firingPointSetups : []),
    ...(Array.isArray(scenarioSetups) ? scenarioSetups : []),
  ];
  return new Set(allSetups
    .filter((setup) => !setup?.missionId || String(setup.missionId) === missionId)
    .map((setup) => String(setup?.firingPointId || ''))
    .filter(Boolean));
}

export function getIssuedFireOrderForFiringPoint(mission = {}, firingPointId = '', scenarioSetups = []) {
  if (!mission || !firingPointId) return null;
  const setup = getMissionSetupForFiringPoint(mission, firingPointId, scenarioSetups);
  const setupIssued = getSetupIssuedFireOrder(setup);
  if (setupIssued) return setupIssued;
  if (fireOrderMatchesFiringPoint(mission.fireOrder, firingPointId)) return mission.fireOrder;
  const legacyPointId = getFireOrderFiringPointId(mission.fireOrder);
  const configuredPointIds = getMissionFiringPointIds(mission, scenarioSetups);
  if (
    !legacyPointId
    && setup
    && mission.fireOrder
    && configuredPointIds.size === 1
    && configuredPointIds.has(String(firingPointId))
  ) return mission.fireOrder;
  return null;
}

export function missionHasIssuedFireOrderForFiringPoint(mission = {}, firingPointId = '', scenarioSetups = []) {
  return Boolean(getIssuedFireOrderForFiringPoint(mission, firingPointId, scenarioSetups));
}

export function findFiringSheetForFiringPoint(firingSheets = [], firingPointId = '') {
  if (!firingPointId) return (firingSheets || [])[0] || null;
  return (firingSheets || []).find((sheet) => fireOrderMatchesFiringPoint(sheet?.fireOrder, firingPointId)) || null;
}

export function buildFiringSheetNameForFireOrder(fireOrder = {}, fallback = 'Worksheet') {
  const controls = fireOrder?.computationSnapshot?.controls || fireOrder?.computationSetup || fireOrder?.controls || {};
  const label = firstPresent(
    controls.unitFiringPointLabel,
    formatUnitFiringPointLabel(controls.firingUnitName, controls.firingPointName),
  );
  return label ? `${fallback} ${label}` : fallback;
}
