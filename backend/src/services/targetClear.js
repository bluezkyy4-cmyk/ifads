function jsonObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function jsonClone(value) {
  if (value == null) return value;
  return JSON.parse(JSON.stringify(value));
}

function cleanId(value) {
  const normalized = String(value || '').trim();
  return normalized || null;
}

function jsonTimestamp(value) {
  if (value == null || value === '') return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toISOString();
}

function sanitizeWorkspaceStateForTargetClear(rawState) {
  const state = jsonObject(rawState);
  return jsonClone({
    ...jsonClone(state),
    missionId: null,
    targetPositionId: null,
  });
}

function metCleanupOwnerMissionId(record) {
  const meta = jsonObject(record?.computeMeta);
  const cleanupOwner = jsonObject(meta.cleanupOwner);
  const specialCorrection = jsonObject(meta.specialCorrection);
  return cleanId(cleanupOwner.missionId) || cleanId(specialCorrection.missionId);
}

function classifyTargetOwnedMetRecords(records, missionIds) {
  const missionIdSet = missionIds instanceof Set
    ? missionIds
    : new Set((missionIds || []).map(String));
  const deleteIds = [];
  const retainedIds = [];
  const warnings = [];

  (records || []).forEach((record) => {
    const ownerMissionId = metCleanupOwnerMissionId(record);
    if (ownerMissionId && missionIdSet.has(ownerMissionId)) {
      deleteIds.push(String(record.id));
      return;
    }
    retainedIds.push(String(record.id));
    if (!ownerMissionId && String(record?.mode || '').startsWith('special-')) {
      warnings.push(`เก็บ Met record ${record.regLabel || record.metDtg || record.id}: ownership ไม่ชัดเจน`);
    }
  });

  return { deleteIds, retainedIds, warnings };
}

function buildRegistrationSourceSnapshot(correction, mission) {
  const correctionData = jsonClone(correction?.data) || {};
  const sourceMissionId = cleanId(correction?.sourceMissionId) || cleanId(mission?.id);
  const firingSheets = (mission?.firingSheets || []).map((sheet) => ({
    id: sheet.id,
    executionId: sheet.executionId || null,
    firingUnitId: sheet.firingUnitId || null,
    firingPointId: sheet.firingPointId || null,
    contextKey: sheet.contextKey || null,
    sheetKind: sheet.sheetKind || null,
    massFireGroupId: sheet.massFireGroupId || null,
    name: sheet.name || null,
    cellValues: jsonClone(sheet.cellValues) || {},
    observerMessage: jsonClone(sheet.observerMessage),
    fireOrder: jsonClone(sheet.fireOrder),
    dtg: sheet.dtg || null,
    createdAt: jsonTimestamp(sheet.createdAt),
    updatedAt: jsonTimestamp(sheet.updatedAt),
  }));
  const setups = (mission?.firingPointSetups || []).map((setup) => ({
    id: setup.id,
    firingUnitId: setup.firingUnitId || null,
    firingPointId: setup.firingPointId || null,
    controls: jsonClone(setup.controls),
    computedData: jsonClone(setup.computedData),
    computationSnapshot: jsonClone(setup.computationSnapshot),
    activeFireOrderExecutionId: setup.activeFireOrderExecutionId || null,
    latestFireOrderExecutionId: setup.latestFireOrderExecutionId || null,
    isPrecisionRegistration: Boolean(setup.isPrecisionRegistration),
  }));
  const executions = (mission?.fireOrderExecutions || []).map((execution) => ({
    id: execution.id,
    setupId: execution.setupId,
    firingUnitId: execution.firingUnitId,
    firingPointId: execution.firingPointId,
    sequence: execution.sequence,
    status: execution.status,
    fireOrder: jsonClone(execution.fireOrder),
    issuedAt: jsonTimestamp(execution.issuedAt),
    endedAt: jsonTimestamp(execution.endedAt),
    cancelledAt: jsonTimestamp(execution.cancelledAt),
  }));
  const rounds = (mission?.rounds || []).map((round) => ({
    id: round.id,
    executionId: round.executionId || null,
    firingUnitId: round.firingUnitId || null,
    firingPointId: round.firingPointId || null,
    roundSeq: round.roundSeq,
    corrections: jsonClone(round.corrections),
    computed: jsonClone(round.computed),
    ammo: jsonClone(round.ammo),
    gunDispatchRequired: Boolean(round.gunDispatchRequired),
    firedAt: jsonTimestamp(round.firedAt),
    gunEvidenceDispatches: (round.gunEvidenceDispatches || []).map((dispatch) => ({
      id: dispatch.id,
      firingSheetId: dispatch.firingSheetId || null,
      firingUnitId: dispatch.firingUnitId,
      firingPointId: dispatch.firingPointId,
      version: dispatch.version,
      sourceSignature: dispatch.sourceSignature,
      payload: jsonClone(dispatch.payload),
      sentAt: jsonTimestamp(dispatch.sentAt),
    })),
  }));
  const fireEvents = (mission?.fireEvents || []).map((event) => ({
    id: event.id,
    executionId: event.executionId || null,
    firingUnitId: event.firingUnitId,
    firingPointId: event.firingPointId,
    shotNumber: event.shotNumber,
    source: event.source,
    firedAt: jsonTimestamp(event.firedAt),
  }));

  return jsonClone({
    schemaVersion: 1,
    frozenAt: new Date().toISOString(),
    reason: 'ADMIN_TARGET_CLEAR',
    sourceMissionId,
    mission: {
      id: sourceMissionId,
      scenarioId: mission?.scenarioId || correction?.scenarioId || null,
      cffNumber: mission?.cffNumber ?? null,
      targetNumber: mission?.targetNumber || null,
      status: mission?.status || null,
      destinationFireStationId: mission?.destinationFireStationId || null,
      cff: jsonClone(mission?.cff),
      fireOrder: jsonClone(mission?.fireOrder),
      computedData: jsonClone(mission?.computedData),
      createdAt: jsonTimestamp(mission?.createdAt),
      updatedAt: jsonTimestamp(mission?.updatedAt),
    },
    firingUnitId: correction?.firingUnitId || null,
    correctionData,
    computationSnapshot: correctionData.snapshot || null,
    sourceCells: correctionData.sourceCells || correctionData.snapshot?.sourceCells || null,
    factors: correctionData.factors || correctionData.snapshot?.factors || null,
    worksheet: correctionData.worksheet || correctionData.snapshot?.worksheetRows || null,
    diagramData: correctionData.diagramData || correctionData.snapshot?.diagramData || null,
    diagramSvg: correctionData.diagramSvg || correctionData.snapshot?.diagramSvg || null,
    firingSheets,
    firingPointSetups: setups,
    fireOrderExecutions: executions,
    rounds,
    fireEvents,
  });
}

module.exports = {
  buildRegistrationSourceSnapshot,
  classifyTargetOwnedMetRecords,
  sanitizeWorkspaceStateForTargetClear,
};
