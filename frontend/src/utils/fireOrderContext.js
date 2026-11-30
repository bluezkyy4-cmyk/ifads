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

export function getFireOrderFiringUnitId({
  firingUnitOverride = null,
  computationSnapshot = null,
  setupDefaults = null,
  mission = null,
} = {}) {
  return String(firstPresent(
    firingUnitOverride?.id,
    computationSnapshot?.controls?.selectedFiringUnitId,
    computationSnapshot?.controls?.firingUnitId,
    setupDefaults?.selectedFiringUnitId,
    setupDefaults?.firingUnitId,
    mission?.cff?.firingUnit?.id,
  ) || '');
}

export function resolveFireOrderFiringUnit({
  scenario = null,
  firingUnitOverride = null,
  computationSnapshot = null,
  setupDefaults = null,
  mission = null,
} = {}) {
  if (firingUnitOverride) return firingUnitOverride;
  const firingUnitId = getFireOrderFiringUnitId({
    firingUnitOverride,
    computationSnapshot,
    setupDefaults,
    mission,
  });
  const scenarioUnit = (scenario?.firingUnits || [])
    .find((item) => String(item?.id || '') === firingUnitId);
  if (scenarioUnit) return scenarioUnit;
  return String(mission?.cff?.firingUnit?.id || '') === firingUnitId
    ? mission?.cff?.firingUnit || null
    : null;
}

function findScenarioFiringUnit(scenario, firingUnitId) {
  if (!firingUnitId) return null;
  return (scenario?.firingUnits || []).find((unit) => (
    String(unit?.id || '') === String(firingUnitId)
  )) || null;
}

function findScenarioFiringPoint(scenario, firingPointId) {
  if (!firingPointId) return null;
  return (scenario?.firingPoints || []).find((point) => (
    String(point?.id || '') === String(firingPointId)
  )) || null;
}

function firingUnitAtPoint(firingUnit, firingPoint) {
  if (!firingUnit || !firingPoint) return firingUnit || null;
  return {
    ...firingUnit,
    easting: firingPoint.easting ?? firingUnit.easting,
    northing: firingPoint.northing ?? firingUnit.northing,
    altitude: firingPoint.altitude ?? firingUnit.altitude,
    azimuthOfLay: firingPoint.azimuthOfLay ?? firingUnit.azimuthOfLay,
    deflection: firingPoint.deflection ?? firingUnit.deflection,
    activeFiringPointId: firingPoint.id ?? firingUnit.activeFiringPointId,
    activeFiringPoint: firingPoint,
  };
}

/**
 * Resolve the exact Unit + FP used by mission computation.
 * Issued Fire Order/setup context is immutable and wins over the current UI context.
 * Before issue, the selected HUB Unit and its Active FP are the working context.
 */
export function resolveMissionFiringContext({
  scenario = null,
  mission = null,
  fireOrder = null,
  currentFiringUnitId = '',
  currentFiringPointId = '',
} = {}) {
  const order = fireOrder || mission?.fireOrder || null;
  const issuedFiringPointId = getFireOrderFiringPointId(order || {});
  const orderFiringUnitId = getFireOrderFiringUnitId({
    computationSnapshot: order?.computationSnapshot || null,
    setupDefaults: order?.computationSetup || order?.controls || null,
    mission: null,
  });
  const scenarioSetups = scenario?.missionFiringPointSetups || [];
  let setup = null;
  if (issuedFiringPointId && (orderFiringUnitId || currentFiringUnitId)) {
    setup = getMissionSetupForFiringContext(
      mission || {},
      orderFiringUnitId || currentFiringUnitId,
      issuedFiringPointId,
      scenarioSetups,
    );
  }
  if (!setup && issuedFiringPointId && mission?.id) {
    setup = getMissionSetupForFiringPoint(mission, issuedFiringPointId, scenarioSetups);
  }
  const issuedFiringUnitId = String(firstPresent(
    orderFiringUnitId,
    setup?.computationSnapshot?.controls?.selectedFiringUnitId,
    setup?.computationSnapshot?.controls?.firingUnitId,
    setup?.controls?.selectedFiringUnitId,
    setup?.controls?.firingUnitId,
  ) || '');
  const setupFiringUnitId = String(firstPresent(
    setup?.firingUnitId,
    setup?.computationSnapshot?.controls?.selectedFiringUnitId,
    setup?.computationSnapshot?.controls?.firingUnitId,
    setup?.controls?.selectedFiringUnitId,
    setup?.controls?.firingUnitId,
  ) || '');
  const legacyFiringUnitId = String(mission?.cff?.firingUnit?.id || '');
  const firingUnitId = String(firstPresent(
    issuedFiringUnitId,
    setupFiringUnitId,
    currentFiringUnitId,
    legacyFiringUnitId,
  ) || '');

  const scenarioUnit = findScenarioFiringUnit(scenario, firingUnitId);
  const legacyUnit = String(mission?.cff?.firingUnit?.id || '') === firingUnitId
    ? mission?.cff?.firingUnit || null
    : null;
  const firingUnit = scenarioUnit || legacyUnit;
  const currentPointForUnit = currentFiringPointId
    || (String(currentFiringUnitId || '') === firingUnitId ? firingUnit?.activeFiringPointId : '');
  const firingPointId = String(firstPresent(
    issuedFiringPointId,
    setup?.firingPointId,
    currentPointForUnit,
    firingUnit?.activeFiringPointId,
  ) || '');
  const scenarioPoint = findScenarioFiringPoint(scenario, firingPointId);
  const embeddedPoint = firingPointId
    && String(firingUnit?.activeFiringPoint?.id || '') === firingPointId
    ? firingUnit?.activeFiringPoint || null
    : null;
  const firingPoint = scenarioPoint || embeddedPoint;
  const source = issuedFiringPointId || issuedFiringUnitId || setupFiringUnitId
    ? 'issued'
    : currentFiringUnitId
      ? 'current'
      : legacyFiringUnitId
        ? 'legacy'
        : 'none';

  return {
    source,
    firingUnitId,
    firingPointId,
    firingPoint: firingPoint || null,
    firingUnit: firingUnitAtPoint(firingUnit, firingPoint),
  };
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
  const candidates = allSetups.filter((setup) => (
    String(setup?.missionId || missionId) === missionId
    && String(setup?.firingPointId || '') === pointId
  ));
  if (candidates.length === 1) return candidates[0];
  const candidateIds = new Set(candidates.map((setup) => String(setup?.id || '')).filter(Boolean));
  return candidateIds.size === 1 ? candidates[0] : null;
}

function getSetupFiringUnitId(setup = {}) {
  return String(firstPresent(
    setup?.firingUnitId,
    setup?.controls?.selectedFiringUnitId,
    setup?.controls?.firingUnitId,
    setup?.computationSnapshot?.controls?.selectedFiringUnitId,
    setup?.computationSnapshot?.controls?.firingUnitId,
  ) || '');
}

/**
 * Resolve a setup for an exact Mission + Unit + FP context.
 * A single unscoped legacy row remains readable, but an ambiguous legacy set
 * deliberately resolves to null instead of leaking another Unit's setup.
 */
export function getMissionSetupForFiringContext(
  mission = {},
  firingUnitId = '',
  firingPointId = '',
  scenarioSetups = [],
) {
  if (!mission?.id || !firingPointId || !firingUnitId) return null;
  const missionId = String(mission.id);
  const pointId = String(firingPointId);
  const unitId = String(firingUnitId);
  const candidates = [
    ...(Array.isArray(mission?.firingPointSetups) ? mission.firingPointSetups : []),
    ...(Array.isArray(scenarioSetups) ? scenarioSetups : []),
  ].filter((setup) => (
    String(setup?.missionId || missionId) === missionId
    && String(setup?.firingPointId || '') === pointId
  ));
  const exact = candidates.find((setup) => getSetupFiringUnitId(setup) === unitId) || null;
  if (exact) return exact;
  const legacy = candidates.filter((setup) => !getSetupFiringUnitId(setup));
  return candidates.length === 1 && legacy.length === 1 ? legacy[0] : null;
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

export function fireOrderMatchesFiringContext(
  fireOrder = {},
  firingUnitId = '',
  firingPointId = '',
) {
  if (!firingUnitId || !firingPointId || !fireOrderMatchesFiringPoint(fireOrder, firingPointId)) return false;
  const orderUnitId = getFireOrderFiringUnitId({
    computationSnapshot: fireOrder?.computationSnapshot || null,
    setupDefaults: fireOrder?.computationSetup || fireOrder?.controls || null,
    mission: null,
  });
  return Boolean(orderUnitId && orderUnitId === String(firingUnitId));
}

export function getIssuedFireOrderForFiringContext(
  mission = {},
  firingUnitId = '',
  firingPointId = '',
  scenarioSetups = [],
) {
  if (!mission?.id || !firingUnitId || !firingPointId) return null;
  const setup = getMissionSetupForFiringContext(
    mission,
    firingUnitId,
    firingPointId,
    scenarioSetups,
  );
  const setupIssued = getSetupIssuedFireOrder(setup);
  if (setupIssued) return setupIssued;
  if (fireOrderMatchesFiringContext(mission.fireOrder, firingUnitId, firingPointId)) {
    return mission.fireOrder;
  }
  const legacyPointId = getFireOrderFiringPointId(mission.fireOrder);
  const legacyOrderUnitId = getFireOrderFiringUnitId({
    computationSnapshot: mission?.fireOrder?.computationSnapshot || null,
    setupDefaults: mission?.fireOrder?.computationSetup || mission?.fireOrder?.controls || null,
    mission: null,
  });
  if (mission.fireOrder
    && !legacyOrderUnitId
    && (!legacyPointId || legacyPointId === String(firingPointId))
    && setup
    && !getSetupFiringUnitId(setup)) {
    return mission.fireOrder;
  }
  return null;
}

export function missionHasIssuedFireOrderForFiringPoint(mission = {}, firingPointId = '', scenarioSetups = []) {
  return Boolean(getIssuedFireOrderForFiringPoint(mission, firingPointId, scenarioSetups));
}

export function missionHasIssuedFireOrderForFiringContext(
  mission = {},
  firingUnitId = '',
  firingPointId = '',
  scenarioSetups = [],
) {
  return Boolean(getIssuedFireOrderForFiringContext(
    mission,
    firingUnitId,
    firingPointId,
    scenarioSetups,
  ));
}

export function findFiringSheetForFiringPoint(firingSheets = [], firingPointId = '') {
  if (!firingPointId) return (firingSheets || [])[0] || null;
  return (firingSheets || []).find((sheet) => fireOrderMatchesFiringPoint(sheet?.fireOrder, firingPointId)) || null;
}

export function findFiringSheetForFiringContext(
  firingSheets = [],
  firingUnitId = '',
  firingPointId = '',
  executionId = '',
) {
  if (!firingUnitId || !firingPointId) return null;
  const sheets = Array.isArray(firingSheets) ? firingSheets : [];
  const orderedSheets = [...sheets].sort((left, right) => (
    Number(right?.fireOrder?.executionSequence || 0) - Number(left?.fireOrder?.executionSequence || 0)
    || new Date(right?.updatedAt || right?.createdAt || 0).getTime() - new Date(left?.updatedAt || left?.createdAt || 0).getTime()
  ));
  const exactExecutionId = String(executionId || '').trim();
  const relational = orderedSheets.find((sheet) => (
    String(sheet?.firingUnitId || '') === String(firingUnitId)
    && String(sheet?.firingPointId || '') === String(firingPointId)
    && (!exactExecutionId || String(sheet?.executionId || sheet?.fireOrder?.executionId || '') === exactExecutionId)
  ));
  if (relational) return relational;
  const exact = orderedSheets.find((sheet) => fireOrderMatchesFiringContext(
    sheet?.fireOrder || {},
    firingUnitId,
    firingPointId,
  ) && (!exactExecutionId || String(sheet?.executionId || sheet?.fireOrder?.executionId || '') === exactExecutionId));
  if (exact) return exact;
  const pointMatches = sheets.filter((sheet) => fireOrderMatchesFiringPoint(
    sheet?.fireOrder || {},
    firingPointId,
  ));
  const unscoped = pointMatches.filter((sheet) => !getFireOrderFiringUnitId({
    computationSnapshot: sheet?.fireOrder?.computationSnapshot || null,
    setupDefaults: sheet?.fireOrder?.computationSetup || sheet?.fireOrder?.controls || null,
    mission: null,
  }));
  return pointMatches.length === 1 && unscoped.length === 1 ? unscoped[0] : null;
}

export function findFiringSheetForRequest(firingSheets = [], request = {}) {
  const sheets = Array.isArray(firingSheets) ? firingSheets : [];
  const sheetId = String(request?.sheetId || '');
  const massFireGroupId = String(request?.massFireGroupId || '');
  const massFireRole = String(request?.massFireRole || '').toUpperCase();
  const firingPointId = String(request?.firingPointId || '');
  const firingUnitId = String(request?.firingUnitId || '');
  const executionId = String(request?.executionId || '');

  if (sheetId) {
    const exactSheet = sheets.find((sheet) => String(sheet?.id || '') === sheetId);
    if (exactSheet) return exactSheet;
  }
  if (massFireGroupId) {
    return sheets.find((sheet) => (
      String(sheet?.fireOrder?.massFire?.groupId || '') === massFireGroupId
      && (!massFireRole || String(sheet?.fireOrder?.massFire?.role || '').toUpperCase() === massFireRole)
    )) || null;
  }
  if (firingUnitId && firingPointId) {
    return findFiringSheetForFiringContext(sheets, firingUnitId, firingPointId, executionId);
  }
  if (firingPointId) return findFiringSheetForFiringPoint(sheets, firingPointId);
  if (sheetId) return null;
  return sheets[0] || null;
}

export function getMassFireFiringSheetTabs(firingSheets = [], groupId = '') {
  const normalizedGroupId = String(groupId || '');
  if (!normalizedGroupId) return [];
  return (Array.isArray(firingSheets) ? firingSheets : [])
    .filter((sheet) => String(sheet?.fireOrder?.massFire?.groupId || '') === normalizedGroupId)
    .map((sheet) => {
      const massFire = sheet?.fireOrder?.massFire || {};
      const role = String(massFire.role || '').toUpperCase();
      const members = Array.isArray(massFire.members) ? massFire.members : [];
      const viewUnitId = String(massFire.viewFiringUnitId || '');
      const member = members.find((item) => String(item?.firingUnitId || '') === viewUnitId)
        || members[Number(massFire.orderIndex || 0)]
        || null;
      const side = role === 'HIGHER'
        ? 'HIGHER'
        : String(member?.side || (Number(massFire.orderIndex || 0) === 1 ? 'RIGHT' : 'LEFT')).toUpperCase();
      const unitLabel = member?.callSign || member?.shortName || member?.unitName || massFire.unitToFireName || '';
      return {
        id: String(sheet?.id || ''),
        role,
        side,
        label: role === 'HIGHER'
          ? `HIGHER · ${massFire.unitToFireName || 'รวม'}`
          : `${side} · ${unitLabel || 'UNIT'}`,
        order: role === 'HIGHER' ? 2 : Number(massFire.orderIndex || (side === 'RIGHT' ? 1 : 0)),
      };
    })
    .filter((tab) => tab.id)
    .sort((left, right) => left.order - right.order || left.label.localeCompare(right.label));
}

export function getFireOrderExecutionSheetTabs(firingSheets = [], activeSheet = null) {
  const sheets = Array.isArray(firingSheets) ? firingSheets : [];
  const activeFireOrder = activeSheet?.fireOrder || {};
  const activeMassFireGroupId = String(activeFireOrder?.massFire?.groupId || activeSheet?.massFireGroupId || '');
  if (activeMassFireGroupId) return [];
  const firingUnitId = String(activeSheet?.firingUnitId || getFireOrderFiringUnitId({
    computationSnapshot: activeFireOrder?.computationSnapshot || null,
    setupDefaults: activeFireOrder?.computationSetup || activeFireOrder?.controls || null,
    mission: null,
  }) || '');
  const firingPointId = String(activeSheet?.firingPointId || getFireOrderFiringPointId(activeFireOrder) || '');
  if (!firingUnitId || !firingPointId) return [];

  return sheets
    .filter((sheet) => {
      if (sheet?.fireOrder?.massFire?.groupId || sheet?.massFireGroupId) return false;
      const sheetFireOrder = sheet?.fireOrder || {};
      const sheetUnitId = String(sheet?.firingUnitId || getFireOrderFiringUnitId({
        computationSnapshot: sheetFireOrder?.computationSnapshot || null,
        setupDefaults: sheetFireOrder?.computationSetup || sheetFireOrder?.controls || null,
        mission: null,
      }) || '');
      const sheetPointId = String(sheet?.firingPointId || getFireOrderFiringPointId(sheetFireOrder) || '');
      return sheetUnitId === firingUnitId && sheetPointId === firingPointId;
    })
    .map((sheet) => {
      const sequence = Number(sheet?.executionSequence || sheet?.fireOrder?.executionSequence || 1);
      const executionLabel = String(sheet?.fireOrder?.executionLabel || `#${sequence}`).trim();
      const targetNumber = String(sheet?.fireOrder?.targetNumber || sheet?.targetNumber || '').trim();
      return {
        id: String(sheet?.id || ''),
        sequence: Number.isFinite(sequence) && sequence > 0 ? sequence : 1,
        executionLabel,
        targetNumber,
        createdAt: sheet?.createdAt || '',
      };
    })
    .filter((tab) => tab.id)
    .sort((left, right) => (
      left.sequence - right.sequence
      || String(left.createdAt).localeCompare(String(right.createdAt))
      || left.id.localeCompare(right.id)
    ));
}

export function isMassFireFiringSheetReadOnly({
  sheet,
  requestReadOnly = false,
  allowMemberDispatch = null,
} = {}) {
  const massFire = sheet?.fireOrder?.massFire;
  if (!massFire?.groupId) return Boolean(requestReadOnly);
  if (String(massFire.role || '').toUpperCase() === 'HIGHER') return true;
  return Boolean(requestReadOnly || allowMemberDispatch === false);
}

export function buildFiringSheetNameForFireOrder(fireOrder = {}, fallback = 'Worksheet') {
  const controls = fireOrder?.computationSnapshot?.controls || fireOrder?.computationSetup || fireOrder?.controls || {};
  const label = firstPresent(
    controls.unitFiringPointLabel,
    formatUnitFiringPointLabel(controls.firingUnitName, controls.firingPointName),
  );
  return label ? `${fallback} ${label}` : fallback;
}
