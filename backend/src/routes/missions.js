const express = require('express');
const { randomUUID } = require('crypto');
const prisma = require('../db/prisma');
const { authenticate, requireRole } = require('../middleware/auth');
const { buildM17AdjustFiringProjection } = require('../services/m17AdjustFiring');
const { buildTpq36AdjustFiringProjection } = require('../services/tpq36AdjustFiring');
const {
  buildGunlineRecordRowsFromSheet,
  createGunlineCommandsForMission,
  getFiringUnitGunNumbers,
  getGunNumbersForUnitToFire,
  mergeGunlinePresentationData,
  withGunlineEvidenceRecord,
  withGunlineShotStatus,
} = require('../services/gunline');
const {
  buildGunEvidenceSource,
  getGunEvidenceFireState,
  isCorrectionRound: isGunEvidenceCorrectionRound,
  isRepeatFireRound,
  rewindGunEvidenceState,
  rewindGunEvidenceSuffixState,
} = require('../services/gunEvidenceDispatch');
const { summarizeGunEvidenceAttention } = require('../services/gunEvidenceAttention');
const {
  ensureObserverMissionScenarioAccess,
  ensureObserverScenarioAccess,
  normalizeObserverCff,
  isObserverUser,
  missionMatchesObserverMapping,
  observerMissionSelect,
  publicObserverMission,
  publicObserverRound,
} = require('../services/observerAccess');
const {
  buildObserverFireSignal,
  getFireOrderFiringUnitId,
  getObserverInitialShotCount,
  isAdjustFireMission,
  isFireForEffectMission,
  isObserverRecordMission,
} = require('../services/fireConfirmation');
const {
  buildCorrectionShotEntries,
  explicitRoundNumbers,
  getNextCorrectionShotStart,
  splitMissionRoundDraft,
} = require('../services/missionRoundBatch');
const {
  hasMissionRoundContext,
  normalizeMissionRoundContext,
  scopeMissionRounds,
  withScopedMissionRounds,
} = require('../services/missionRoundContext');
const {
  normalizeUnitFpCffContext,
  resolveUnitFpCffContext,
} = require('../services/unitFpCffContext');
const gunlineRoutes = require('./gunline');
const { compactEntity, observerIdFromCff, recordEntityHistory } = require('../services/entityHistory');
const {
  destinationStationIdFromCff,
  emitCffAlertRefresh,
  emitNewCffAlert,
  findCffAlertRecipientIds,
} = require('../services/cffAlerts');
const {
  createObserverMissionAlert,
  emitObserverMissionAlert,
} = require('../services/observerMissionAlerts');
const { emitGunIncomingAlerts } = require('../services/gunIncomingAlerts');
const {
  createGunEndOfMissionAlerts,
  createGunDeliveryAlerts,
  createStaffFireOrderAlert,
  createStaffEvidenceAlert,
  emitOperationalAlert,
} = require('../services/operationalAlerts');
const {
  END_OF_MISSION_FIRE_TYPE,
  eomContextKey,
  isEndOfMissionRound,
  previousMissionStatusForEom,
  resolveEndOfMissionLifecycle,
  uniqueEomContexts,
} = require('../services/endOfMission');
const {
  getCommandFuzeForShot,
  getInitialAdjustFuze,
  getPreviousCommandFuze,
  normalizeCorrectionForFuze,
  normalizeObservationForFuze,
} = require('../services/observerTimeFuzePolicy');
const {
  allocateNextCffNumber,
  allocateNextTargetNumber,
  runSerializableTransactionWithRetry,
} = require('../services/missionNumbering');
const {
  assertFiringUnitAllowedForMissionAuthority,
  assertMassFireFiringUnitsInHigherSubtree,
  listScenarioEdges,
  resolveFdcHierarchyRecipientIds,
  stationOwnerUserIds,
} = require('../services/fdcHierarchy');
const {
  buildMassFireRoundComputationSignature,
  buildMassFireWorksheetCellValues,
  findMassFireCompanionRound,
  isAdjustFire,
  massFireActionId,
  massFireAdjustingContext,
  massFireGroupId,
  massFireHasEnteredEffect,
  massFireMembers,
  massFireRoundRequiresPair,
  projectMassFireRecordRows,
  resolveMassFireGroup,
  selectMassFireCancellationArtifacts,
  withMassFireActionMetadata,
} = require('../services/massFire');
const { patchFiringSheetMils } = require('../services/firingSheetMils');
const { assertDualSpecialGunRoster } = require('../services/dualSpecialCorrection');

const router = express.Router();
const RECORD_EVIDENCE_FIRE_TYPE = 'บันทึกหลักฐานกะกำหนด';

function observerRecordAlertType({ correctionInput, endOfMission, noFire, amendedAfterFire }) {
  if (endOfMission) return 'END_OF_MISSION';
  if (noFire) return 'NO_FIRE';
  if (amendedAfterFire) return 'POST_FIRE_AMENDMENT';
  if (String(correctionInput?.corrections?.recordKind || '').trim().toLowerCase() === 'observation') {
    return 'OBSERVATION_SAVED';
  }
  const fireType = String(correctionInput?.corrections?.fireType || '').trim();
  if (fireType === 'ยิงซ้ำ') return 'REPEAT_FIRE';
  if (fireType === 'ยิงหาผล') return 'FIRE_FOR_EFFECT';
  if (fireType === RECORD_EVIDENCE_FIRE_TYPE) return 'RECORD_EVIDENCE';
  return correctionInput ? 'CORRECTION_SAVED' : 'OBSERVATION_SAVED';
}

router.use(authenticate);

const missionInclude = {
  rounds: { orderBy: { roundSeq: 'asc' } },
  fireEvents: { orderBy: [{ shotNumber: 'asc' }, { firedAt: 'asc' }] },
  createdBy: { select: { displayName: true, role: true } },
  firingPointSetups: {
    orderBy: { updatedAt: 'desc' },
    include: {
      activeFireOrderExecution: true,
      latestFireOrderExecution: true,
    },
  },
  fireOrderExecutions: { orderBy: { sequence: 'asc' } },
};

async function resolveCffDestinationStation(scenarioId, cff, res) {
  const destinationId = destinationStationIdFromCff(cff);
  // Legacy integrations may omit destination. Those CFFs remain visible and
  // alert ADMIN/COMMANDER, but cannot produce a matched FDC subtree cue.
  if (!destinationId) return null;
  const station = await prisma.fireStation.findFirst({
    where: { id: destinationId, scenarioId },
    include: {
      matchedUser: { select: { id: true, role: true, status: true } },
      ownerAssignments: { select: { userId: true } },
    },
  });
  if (!station) {
    res.status(400).json({ error: 'FDC ปลายทางไม่อยู่ใน Scenario นี้', code: 'INVALID_CFF_DESTINATION' });
    return undefined;
  }
  return station;
}

function withCanonicalCffDestination(cff, station) {
  const { destination: _untrustedDestination, ...base } = jsonObjectOrNull(cff) || {};
  if (!station) return base;
  return {
    ...base,
    destination: {
      id: station.id,
      callSign: station.callSign,
      unitName: station.unitName,
    },
  };
}

async function findMissionWithRelations(id) {
  return prisma.fireMission.findUnique({
    where: { id },
    include: missionInclude,
  });
}

async function findMissionForM17Projection(id) {
  return prisma.fireMission.findUnique({
    where: { id },
    include: {
      ...missionInclude,
      scenario: {
        include: {
          observers: true,
          firingUnits: true,
          firingPoints: true,
          positions: true,
        },
      },
    },
  });
}

function resolveM17ComputedDataForTables(mission) {
  const setups = Array.isArray(mission?.firingPointSetups) ? mission.firingPointSetups : [];
  const setupComputedData = setups.find((setup) => jsonObjectOrNull(setup?.computedData))?.computedData;
  return jsonObjectOrNull(setupComputedData) || jsonObjectOrNull(mission?.computedData) || null;
}

async function findM17FiringTables(mission) {
  const computedData = resolveM17ComputedDataForTables(mission);
  const weaponType = firstPresent(computedData?.weaponType, mission?.computedData?.weaponType);
  const charge = firstPresent(computedData?.charge, mission?.computedData?.charge);
  if (!weaponType || !charge) return {};
  const tables = await prisma.firingTable.findMany({
    where: {
      weaponType: String(weaponType),
      charge: String(charge),
      tableType: { in: ['F', 'G'] },
    },
  });
  return {
    F: tables.find((table) => table.tableType === 'F') || null,
    G: tables.find((table) => table.tableType === 'G') || null,
  };
}

function jsonObjectOrNull(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
}

function stableJsonValue(value) {
  if (Array.isArray(value)) return value.map(stableJsonValue);
  if (!value || typeof value !== 'object') return value;
  return Object.keys(value).sort().reduce((result, key) => {
    result[key] = stableJsonValue(value[key]);
    return result;
  }, {});
}

function sameJsonValue(left, right) {
  return JSON.stringify(stableJsonValue(left)) === JSON.stringify(stableJsonValue(right));
}

function withComputedFiringPoint(computedData, firingPointId) {
  const base = jsonObjectOrNull(computedData) || {};
  return {
    ...base,
    config: {
      ...(jsonObjectOrNull(base.config) || {}),
      firingPointId: firingPointId || null,
    },
  };
}

function clearComputedFiringPoint(computedData, firingPointId) {
  const base = jsonObjectOrNull(computedData) || {};
  const config = jsonObjectOrNull(base.config) || {};
  if (firingPointId && config.firingPointId && String(config.firingPointId) !== String(firingPointId)) {
    return base;
  }
  return {
    ...base,
    config: {
      ...config,
      firingPointId: null,
    },
  };
}

const specialCorrectionBatchInclude = {
  gunResults: { orderBy: { gunNumber: 'asc' } },
  noCorrSource: true,
  regCorrSource: true,
  metVeCorrSource: true,
  subsMetCorrSource: true,
  applications: true,
};

function normalizeSpecialCorrectionSourceMode(value) {
  if (value === 'registration') return 'registration';
  if (value === 'met') return 'met';
  return 'none';
}

function normalizeSpecialCorrectionMetSubtype(value) {
  return value === 'metVE' ? 'metVE' : 'subsequent';
}

function buildSpecialCorrectionSourceKey({ sourceMode, metSubtype, registrationCorrectionId, concurrentRecordId, metMessageId } = {}) {
  const mode = normalizeSpecialCorrectionSourceMode(sourceMode);
  if (mode === 'registration') return `reg:${registrationCorrectionId || ''}`;
  if (mode === 'met' && normalizeSpecialCorrectionMetSubtype(metSubtype) === 'metVE') return `metVE:${metMessageId || ''}`;
  if (mode === 'met') return `subs:${concurrentRecordId || ''}:${metMessageId || ''}`;
  return 'none';
}

function serializeSpecialCorrectionBatch(batch) {
  if (!batch) return null;
  return {
    ...batch,
    rows: Array.isArray(batch.gunResults) ? batch.gunResults.map((result) => ({
      gun: result.gunNumber,
      gunNumber: result.gunNumber,
      gunPosition: result.gunPosition,
      adjust: result.adjust,
      totalCorrections: result.totalCorrections,
      finalData: result.finalData,
      worksheetCells: result.worksheetCells,
      firingSheetId: result.firingSheetId,
      metadata: result.metadata,
    })) : [],
  };
}

function specialCorrectionNumber(value) {
  if (value == null || value === '') return null;
  if (Number.isFinite(Number(value))) return Number(value);
  const raw = typeof value === 'object'
    ? firstPresent(value.value, value.total, value.correction, value.display, value.label)
    : value;
  const label = String(raw ?? '').trim();
  const match = label.match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const magnitude = Math.abs(Number(match[0]));
  if (!Number.isFinite(magnitude)) return null;
  if (/^(R|RIGHT|ขวา)\b/i.test(label)) return -magnitude;
  if (/^(L|LEFT|ซ้าย)\b/i.test(label)) return magnitude;
  return label.includes('-') ? -magnitude : magnitude;
}

function specialCorrectionReportNumber(report = {}, keys = []) {
  for (const key of keys) {
    const parsed = specialCorrectionNumber(report?.[key]);
    if (parsed != null) return parsed;
  }
  return null;
}

function specialCorrectionDateTime(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function buildIssuedSpecialCorrectionFireData(batch, application = null) {
  const serialized = serializeSpecialCorrectionBatch(batch);
  if (!serialized) return null;
  const firingConditions = jsonObjectOrNull(serialized.firingConditions) || {};
  const rows = (Array.isArray(serialized.rows) ? serialized.rows : [])
    .map((row) => {
      const finalData = jsonObjectOrNull(row.finalData) || {};
      const totals = jsonObjectOrNull(row.totalCorrections) || {};
      const metadata = jsonObjectOrNull(row.metadata) || {};
      const special = jsonObjectOrNull(metadata.specialCorrection)
        || jsonObjectOrNull(metadata?.subsequentMeta?.specialCorrection)
        || {};
      const shell = firstPresent(finalData.shell, firingConditions.shell, firingConditions.projectile);
      const fuze = firstPresent(finalData.fuze, firingConditions.fuze);
      return {
        gun: Number(row.gunNumber || row.gun),
        range: specialCorrectionNumber(firstPresent(finalData.range, finalData.entryRange, finalData.adjustedRange)),
        site: specialCorrectionNumber(firstPresent(finalData.site, finalData.totalSite, finalData?.siteData?.site)),
        elevation: specialCorrectionNumber(finalData.elevation),
        deflection: specialCorrectionNumber(firstPresent(finalData.deflection, finalData.deflectionToFire)),
        chartDeflection: specialCorrectionNumber(firstPresent(
          finalData.chartDeflection,
          special?.gunDirectionToAimpoint?.deflection,
        )),
        totalDfCorrection: specialCorrectionNumber(firstPresent(
          finalData.totalDeflectionCorrection,
          finalData.directionCorrectionToFire,
          specialCorrectionReportNumber(totals, ['totDfCorr', 'totalDfCorr', 'totalDeflectionCorrection']),
        )),
        qe: specialCorrectionNumber(finalData.qe),
        shell: shell || null,
        fuze: fuze || null,
        gunPosition: row.gunPosition || null,
        currentFrame: special.currentFrame || null,
        aimpointFrame: special.aimpointFrame || null,
        adjust: row.adjust || null,
        specialSheafBurst: special.specialSheafBurst || null,
        totalCorrections: row.totalCorrections || null,
        finalData: { ...finalData, ...(shell ? { shell } : {}), ...(fuze ? { fuze } : {}) },
        worksheetCells: row.worksheetCells || null,
        firingSheetId: row.firingSheetId || null,
        metadata: row.metadata || null,
        isPrimaryGun: Number(special.gun || row.gunNumber || row.gun) === Number(special.sourceGun),
      };
    })
    .filter((row) => Number.isInteger(row.gun) && row.gun > 0)
    .sort((left, right) => left.gun - right.gun);
  const primary = rows.find((row) => row.isPrimaryGun) || rows[0] || null;
  return {
    schemaVersion: 2,
    batchId: serialized.id,
    dualPairId: serialized.dualPairId || '',
    missionId: serialized.missionId,
    firingUnitId: serialized.firingUnitId,
    firingPointId: serialized.firingPointId,
    sourceMode: serialized.sourceMode,
    sourceKey: serialized.sourceKey,
    specialMode: serialized.specialMode,
    geometryKey: serialized.geometryKey,
    savedAt: specialCorrectionDateTime(serialized.savedAt || serialized.createdAt),
    appliedAt: specialCorrectionDateTime(application?.appliedAt),
    primaryGunNumber: primary?.gun || 1,
    firingConditions: serialized.firingConditions || null,
    linearInputs: serialized.linearInputs || null,
    specialSheafInputs: serialized.specialSheafInputs || null,
    specialSheafBurstsByGun: serialized.specialSheafBurstsByGun || null,
    correctionPolicy: serialized.metadata?.correctionPolicy || null,
    registrationBasis: serialized.metadata?.registrationBasis || null,
    concurrentValues: serialized.subsMetCorrSource?.posConstants || serialized.metadata?.concurrentMetValues || null,
    sourceEvidence: {
      noCorrection: serialized.noCorrSource || null,
      registration: serialized.regCorrSource || null,
      metPlusVe: serialized.metVeCorrSource || null,
      subsequentMet: serialized.subsMetCorrSource || null,
    },
    metadata: serialized.metadata || null,
    rows,
  };
}

function dualSpecialRequestError(message, status = 400, code = 'DUAL_SPECIAL_CORRECTION_INVALID') {
  return Object.assign(new Error(message), { status, code });
}

function normalizeDualWorkspaceSide(value) {
  const side = String(value || '').trim().toUpperCase();
  return side === 'LEFT' || side === 'RIGHT' ? side : '';
}

async function createSpecialCorrectionBatchInTransaction(tx, {
  mission,
  context,
  batch = {},
  source = {},
  gunResults = [],
  dualPairId = null,
  dualWorkspaceSide = null,
}) {
  const sourceMode = normalizeSpecialCorrectionSourceMode(batch.sourceMode || source.sourceMode);
  const metSubtype = normalizeSpecialCorrectionMetSubtype(batch.metSubtype || source.metSubtype);
  const sourceKey = batch.sourceKey || buildSpecialCorrectionSourceKey({
    sourceMode,
    metSubtype,
    registrationCorrectionId: source.registrationCorrectionId || batch.registrationCorrectionId,
    concurrentRecordId: source.concurrentRecordId || batch.concurrentRecordId,
    metMessageId: source.metMessageId || batch.metMessageId,
  });
  const newBatch = await tx.specialCorrectionBatch.create({
    data: {
      scenarioId: mission.scenarioId,
      missionId: mission.id,
      firingPointId: context.firingPointId,
      firingUnitId: context.firingUnitId,
      dualPairId,
      dualWorkspaceSide,
      specialMode: batch.specialMode || 'converge',
      sourceMode,
      sourceKey,
      geometryKey: batch.geometryKey || '',
      firingConditions: batch.firingConditions || null,
      linearInputs: batch.linearInputs || null,
      specialSheafInputs: batch.specialSheafInputs || null,
      specialSheafBurstsByGun: batch.specialSheafBurstsByGun || null,
      savedAt: batch.savedAt ? new Date(batch.savedAt) : new Date(),
      metadata: batch.metadata || null,
    },
  });

  if (sourceMode === 'registration') {
    await tx.specialCorrectionRegCorr.create({
      data: {
        batchId: newBatch.id,
        registrationCorrectionId: source.registrationCorrectionId || null,
        factors: source.factors || null,
        sourceIdentity: source.sourceIdentity || null,
        sourceSnapshot: source.sourceSnapshot || null,
      },
    });
  } else if (sourceMode === 'met' && metSubtype === 'metVE') {
    await tx.specialCorrectionMetVeCorr.create({
      data: {
        batchId: newBatch.id,
        metMessageId: source.metMessageId || null,
        metMessageSnapshot: source.metMessageSnapshot || null,
        sourceIdentity: source.sourceIdentity || null,
      },
    });
  } else if (sourceMode === 'met') {
    await tx.specialCorrectionSubsMetCorr.create({
      data: {
        batchId: newBatch.id,
        concurrentRecordId: source.concurrentRecordId || null,
        metMessageId: source.metMessageId || null,
        posConstants: source.posConstants || null,
        sourceIdentity: source.sourceIdentity || null,
        sourceSnapshot: source.sourceSnapshot || null,
      },
    });
  } else {
    await tx.specialCorrectionNoCorr.create({
      data: { batchId: newBatch.id, sourceSnapshot: source.sourceSnapshot || null },
    });
  }

  for (const item of gunResults) {
    let firingSheetId = item.firingSheetId || null;
    if (item.firingSheet) {
      const specialFireOrder = {
        ...(item.firingSheet.fireOrder || {}),
        firingUnitId: item.firingSheet.fireOrder?.firingUnitId || context.firingUnitId,
        firingPointId: item.firingSheet.fireOrder?.firingPointId || context.firingPointId,
        specialCorrection: {
          ...(item.firingSheet.fireOrder?.specialCorrection || {}),
          batchId: newBatch.id,
          dualPairId,
          dualWorkspaceSide,
          gunNumber: Number(item.gunNumber || item.gun),
          firingUnitId: context.firingUnitId,
          firingPointId: context.firingPointId,
        },
      };
      const sheetIdentity = getFiringSheetIdentity(mission.id, specialFireOrder);
      if (!sheetIdentity) {
        throw dualSpecialRequestError('Special Firing Sheet ไม่มี Unit/FP context', 409, 'FIRING_SHEET_CONTEXT_REQUIRED');
      }
      const sheet = await tx.firingSheet.create({
        data: {
          ...sheetIdentity,
          name: item.firingSheet.name,
          cellValues: item.firingSheet.cellValues || {},
          fireOrder: specialFireOrder,
          dtg: item.firingSheet.dtg || null,
        },
      });
      firingSheetId = sheet.id;
    }
    await tx.specialCorrectionGunResult.create({
      data: {
        batchId: newBatch.id,
        gunNumber: Number(item.gunNumber || item.gun),
        gunPosition: item.gunPosition || null,
        adjust: item.adjust || null,
        totalCorrections: item.totalCorrections || null,
        finalData: item.finalData || {},
        worksheetCells: item.worksheetCells || null,
        firingSheetId,
        metadata: item.metadata || null,
      },
    });
  }
  return tx.specialCorrectionBatch.findUnique({
    where: { id: newBatch.id },
    include: specialCorrectionBatchInclude,
  });
}

function serializeDualSpecialPair(pairId, batches = []) {
  const members = [...batches]
    .sort((left, right) => (
      String(left.dualWorkspaceSide || '').localeCompare(String(right.dualWorkspaceSide || ''))
    ))
    .map((batch) => ({
      workspaceSide: batch.dualWorkspaceSide,
      firingUnitId: batch.firingUnitId,
      firingPointId: batch.firingPointId,
      batch: serializeSpecialCorrectionBatch(batch),
    }));
  const first = members[0]?.batch || null;
  return {
    pairId,
    missionId: first?.missionId || null,
    specialMode: first?.specialMode || null,
    savedAt: members.reduce((latest, member) => {
      const value = member.batch?.savedAt || member.batch?.createdAt || null;
      return !latest || (value && new Date(value) > new Date(latest)) ? value : latest;
    }, null),
    members,
  };
}

function jsonReferencesId(value, id) {
  if (!id || value == null) return false;
  try {
    return JSON.stringify(value).includes(String(id));
  } catch {
    return false;
  }
}

function firstPresent(...values) {
  return values.find((value) => value !== undefined && value !== null && value !== '');
}

function getFireOrderFiringPointId(fireOrder = {}) {
  return String(firstPresent(
    fireOrder?.computationSnapshot?.controls?.firingPointId,
    fireOrder?.computationSetup?.firingPointId,
    fireOrder?.controls?.firingPointId,
    fireOrder?.firingPointId
  ) || '');
}

function getComputationFiringUnitId(payload = {}) {
  return String(firstPresent(
    payload?.firingUnitId,
    payload?.controls?.selectedFiringUnitId,
    payload?.computationSnapshot?.controls?.selectedFiringUnitId,
    payload?.computationSetup?.selectedFiringUnitId
  ) || '');
}

async function resolveScenarioFiringUnit(client, scenarioId, requestedFiringUnitId, legacyFiringUnitId = '') {
  const firingUnitId = String(requestedFiringUnitId || legacyFiringUnitId || '');
  if (!firingUnitId) return null;
  const unit = await client.firingUnit.findUnique({
    where: { id: firingUnitId },
    select: { id: true, scenarioId: true },
  });
  return unit && String(unit.scenarioId) === String(scenarioId) ? unit : null;
}

async function assertMissionFiringUnitAllowed(client, mission, firingUnitId, actor = null) {
  const fireStationId = String(mission?.destinationFireStationId || '').trim();
  if (!fireStationId) {
    const error = new Error('ภารกิจนี้ยังไม่มี Destination FDC จึงเลือก Firing Unit ไม่ได้');
    error.status = 409;
    error.code = 'FDC_FIRING_UNIT_NOT_ALLOWED';
    throw error;
  }
  return assertFiringUnitAllowedForMissionAuthority(client, {
    scenarioId: mission.scenarioId,
    destinationFireStationId: fireStationId,
    firingUnitId,
    actor,
  });
}

function getSetupIssuedFireOrder(setup = {}) {
  const issued = setup?.controls?.issuedFireOrder;
  return issued && typeof issued === 'object' ? issued : null;
}

function projectionRoundContext(mission, source = {}) {
  const requested = normalizeMissionRoundContext({
    firingPointId: source?.firingPointId,
    firingUnitId: source?.firingUnitId,
    executionId: source?.executionId,
  });
  if (hasMissionRoundContext(requested)) return requested;
  return normalizeMissionRoundContext({
    firingPointId: getFireOrderFiringPointId(mission?.fireOrder || {}),
    firingUnitId: getFireOrderFiringUnitId(mission?.fireOrder || {}),
    executionId: mission?.fireOrder?.executionId,
  });
}

function missionProjectionForRoundContext(mission, source = {}) {
  const context = projectionRoundContext(mission, source);
  if (!hasMissionRoundContext(context)) return { mission, context };
  const matchingSetup = (mission?.firingPointSetups || []).find((setup) => (
    String(setup?.firingPointId || '') === context.firingPointId
    && String(setup?.firingUnitId || '') === context.firingUnitId
  )) || null;
  const issuedFireOrder = getSetupIssuedFireOrder(matchingSetup);
  const executionId = context.executionId
    || String(matchingSetup?.activeFireOrderExecutionId || issuedFireOrder?.executionId || '').trim();
  const scopedContext = { ...context, executionId };
  return {
    context: scopedContext,
    mission: {
      ...withScopedMissionRounds(mission, scopedContext),
      firingPointSetups: matchingSetup ? [matchingSetup] : [],
      fireOrder: issuedFireOrder || null,
    },
  };
}

async function validateRoundWriteContext(client, mission, requested = {}) {
  const context = normalizeMissionRoundContext(requested);
  if (!hasMissionRoundContext(context)) {
    throw Object.assign(new Error('กรุณาเลือก Unit และ FP ก่อนบันทึกผลการยิง'), {
      status: 400,
      code: 'ROUND_CONTEXT_REQUIRED',
    });
  }
  const [firingUnit, firingPoint, setup] = await Promise.all([
    client.firingUnit.findFirst({ where: { id: context.firingUnitId, scenarioId: mission.scenarioId }, select: { id: true } }),
    client.firingPoint.findFirst({ where: { id: context.firingPointId, scenarioId: mission.scenarioId }, select: { id: true } }),
    client.missionFiringPointSetup.findUnique({
      where: {
        missionId_firingPointId_firingUnitId: {
          missionId: String(mission.id),
          firingPointId: context.firingPointId,
          firingUnitId: context.firingUnitId,
        },
      },
      select: { activeFireOrderExecutionId: true, latestFireOrderExecutionId: true, controls: true },
    }),
  ]);
  if (!firingUnit || !firingPoint) {
    throw Object.assign(new Error('Unit หรือ FP ไม่อยู่ใน Scenario ของภารกิจนี้'), {
      status: 409,
      code: 'ROUND_CONTEXT_INVALID',
    });
  }
  const issuedFireOrder = getSetupIssuedFireOrder(setup);
  return {
    ...context,
    executionId: context.executionId
      || String(setup?.activeFireOrderExecutionId || issuedFireOrder?.executionId || '').trim(),
  };
}

async function assertCanonicalExecutionSetup(client, mission, requested = {}, options = {}) {
  const context = await validateRoundWriteContext(client, mission, requested);
  const setup = await client.missionFiringPointSetup.findUnique({
    where: {
      missionId_firingPointId_firingUnitId: {
        missionId: String(mission.id),
        firingPointId: context.firingPointId,
        firingUnitId: context.firingUnitId,
      },
    },
  });
  if (!setup) {
    throw Object.assign(new Error('ไม่พบ Fire Mission Processing setup ของ Unit/FP ที่เลือก'), {
      status: 409,
      code: 'EXECUTION_SETUP_NOT_FOUND',
    });
  }
  if (options.requireIssued !== false) {
    const issuedFireOrder = getSetupIssuedFireOrder(setup);
    if (!issuedFireOrder || !fireOrderMatchesExecution(
      issuedFireOrder,
      context.firingUnitId,
      context.firingPointId,
    )) {
      throw Object.assign(new Error('Unit/FP ที่เลือกยังไม่มีคำสั่งยิง canonical'), {
        status: 409,
        code: 'EXECUTION_FIRE_ORDER_NOT_ISSUED',
      });
    }
  }
  return { context, setup };
}

async function assertOperationalExecutionAuthority(client, mission, requested = {}, actor = null, options = {}) {
  const resolved = await assertCanonicalExecutionSetup(client, mission, requested, options);
  await assertMissionFiringUnitAllowed(client, mission, resolved.context.firingUnitId, actor);
  return resolved;
}

async function assertOperationalUnitFpCffAuthority(client, mission, requested = {}, actor = null) {
  const context = await resolveUnitFpCffContext(client, mission, requested);
  await assertMissionFiringUnitAllowed(client, mission, context.firingUnitId, actor);
  return { context };
}

function buildCanonicalObserverFireSignal(mission = {}, requested = {}) {
  const exactContexts = new Map();
  (mission.firingPointSetups || []).forEach((setup) => {
    const context = normalizeMissionRoundContext(setup);
    if (!hasMissionRoundContext(context)) return;
    const issued = getSetupIssuedFireOrder(setup);
    if (!issued || !fireOrderMatchesExecution(issued, context.firingUnitId, context.firingPointId)) return;
    exactContexts.set(`${context.firingUnitId}:${context.firingPointId}`, context);
  });
  const requestedContext = normalizeMissionRoundContext(requested);
  if (requested?.firingUnitId || requested?.firingPointId) {
    if (!hasMissionRoundContext(requestedContext)) {
      throw Object.assign(new Error('ต้องระบุ Unit และ FP พร้อมกัน'), {
        status: 400,
        code: 'OBSERVER_EXECUTION_CONTEXT_REQUIRED',
      });
    }
    const exactContext = exactContexts.get(`${requestedContext.firingUnitId}:${requestedContext.firingPointId}`);
    if (!exactContext) {
      throw Object.assign(new Error('Unit/FP ที่เลือกไม่มี Fire Order ของ Observer mission นี้'), {
        status: 409,
        code: 'OBSERVER_EXECUTION_CONTEXT_INVALID',
      });
    }
    return buildObserverFireSignal(missionProjectionForRoundContext(mission, exactContext).mission);
  }
  const signals = [...exactContexts.values()].map((context) => {
    const projected = missionProjectionForRoundContext(mission, context).mission;
    return buildObserverFireSignal(projected);
  });
  const actionable = signals.filter((signal) => (
    signal.canSubmitObservation
    || signal.canSubmitCorrection
    || signal.canSubmitEndOfMission
  ));
  if (actionable.length === 1) return actionable[0];
  if (actionable.length > 1) {
    throw Object.assign(new Error('มีมากกว่าหนึ่ง Unit/FP ที่รอผลจาก Observer'), {
      status: 409,
      code: 'OBSERVER_EXECUTION_CONTEXT_AMBIGUOUS',
    });
  }
  const firedSignals = signals.filter((signal) => Number(signal.latestConfirmedShot || 0) > 0);
  if (firedSignals.length === 1) return firedSignals[0];
  if (signals.length === 1) return signals[0];
  throw Object.assign(new Error('ไม่สามารถระบุ Unit/FP จากสัญญาณ FIRE ได้อย่างเอกเทศ'), {
    status: 409,
    code: 'OBSERVER_EXECUTION_CONTEXT_AMBIGUOUS',
  });
}

function knownMissionRounds(mission, rounds = [], excludedRoundIds = []) {
  const excluded = new Set((Array.isArray(excludedRoundIds) ? excludedRoundIds : [])
    .map((id) => String(id || '').trim())
    .filter(Boolean));
  return [...(mission?.rounds || []), ...(rounds || [])].reduce((items, round, index) => {
    if (!round) return items;
    const key = String(round.id || `pending:${index}`);
    if (excluded.has(key)) return items;
    items.set(key, round);
    return items;
  }, new Map());
}

async function ensureEndOfMissionRoundInTransaction(client, mission, context, rounds = [], options = {}) {
  const recordEvidenceResult = jsonObjectOrNull(options.recordEvidenceResult);
  const triggerCorrections = jsonObjectOrNull(options.triggerCorrections);
  const triggerAmmo = jsonObjectOrNull(options.triggerAmmo);
  const hasTriggerComputed = Object.prototype.hasOwnProperty.call(options, 'triggerComputed');
  const recordEvidenceCorrectionFields = recordEvidenceResult ? {
    evidenceFireType: `${RECORD_EVIDENCE_FIRE_TYPE} จภ.`,
    sourceShotNumber: recordEvidenceResult.sourceShotNumber ?? null,
    correctionDeflection: recordEvidenceResult.correctionDeflection ?? null,
    correctionRangeSide: recordEvidenceResult.correctionRangeSide ?? null,
    correctionRange: recordEvidenceResult.correctionRange ?? null,
    correctionBurst: recordEvidenceResult.correctionBurst ?? null,
    correctionBurstDirection: recordEvidenceResult.correctionBurstDirection ?? null,
  } : {};
  const recordEvidenceAmmo = recordEvidenceResult ? {
    count: 0,
    shell: recordEvidenceResult.shell || null,
    fuze: recordEvidenceResult.fuze || null,
    roundLabel: null,
  } : {
    ...(triggerAmmo || {}),
    count: 0,
    roundLabel: null,
  };
  const knownRounds = [...knownMissionRounds(mission, rounds, options.excludedRoundIds).values()];
  const hasIssuedFireOrder = Boolean(
    jsonObjectOrNull(mission?.fireOrder)
    || (mission?.firingPointSetups || []).some((setup) => getSetupIssuedFireOrder(setup))
  );
  const hasSetup = Boolean((mission?.firingPointSetups || []).length || jsonObjectOrNull(mission?.computedData));
  const previousMissionStatus = options.previousMissionStatus || previousMissionStatusForEom({
    missionStatus: mission?.status,
    rounds: knownRounds,
    hasIssuedFireOrder,
    hasSetup,
  });
  const scopedRounds = scopeMissionRounds(knownRounds, context)
    .sort((left, right) => Number(left.roundSeq || 0) - Number(right.roundSeq || 0));
  let eomRound = scopedRounds.find((round) => (
    String(round?.corrections?.fireType || '').trim() === END_OF_MISSION_FIRE_TYPE
  )) || null;
  let eomCreated = false;
  let eomUpdated = false;

  if (!eomRound) {
    const nextRoundSeq = scopedRounds.reduce((max, round) => Math.max(max, Number(round.roundSeq) || 0), 0) + 1;
    eomRound = await client.missionRound.create({
      data: {
        executionId: context.executionId || null,
        missionId: mission.id,
        firingPointId: context.firingPointId,
        firingUnitId: context.firingUnitId,
        roundSeq: nextRoundSeq,
        corrections: {
          ...(triggerCorrections || {}),
          recordKind: 'correction',
          fireType: END_OF_MISSION_FIRE_TYPE,
          roundLabel: null,
          previousMissionStatus,
          eomScope: options.eomScope || 'PAIR',
          ...(options.massFireGroupId ? { massFireGroupId: options.massFireGroupId } : {}),
          ...recordEvidenceCorrectionFields,
          ...(recordEvidenceResult ? { recordEvidenceResult } : {}),
        },
        computed: hasTriggerComputed ? options.triggerComputed : null,
        ammo: recordEvidenceAmmo,
        gunDispatchRequired: false,
      },
    });
    eomCreated = true;
  } else if (recordEvidenceResult || triggerCorrections || triggerAmmo || hasTriggerComputed) {
    eomRound = await client.missionRound.update({
      where: { id: eomRound.id },
      data: {
        corrections: {
          ...(jsonObjectOrNull(eomRound.corrections) || {}),
          ...(triggerCorrections || {}),
          recordKind: 'correction',
          fireType: END_OF_MISSION_FIRE_TYPE,
          roundLabel: null,
          previousMissionStatus: eomRound?.corrections?.previousMissionStatus || previousMissionStatus,
          eomScope: options.eomScope || eomRound?.corrections?.eomScope || 'PAIR',
          ...(options.massFireGroupId ? { massFireGroupId: options.massFireGroupId } : {}),
          ...recordEvidenceCorrectionFields,
          recordEvidenceResult,
        },
        ...(hasTriggerComputed ? { computed: options.triggerComputed } : {}),
        ammo: recordEvidenceAmmo,
        gunDispatchRequired: false,
      },
    });
    eomUpdated = true;
  }

  return { eomRound, eomCreated, eomUpdated };
}

async function finalizeEndOfMissionInTransaction(client, mission, context, rounds = [], options = {}) {
  const lifecycle = resolveEndOfMissionLifecycle(mission, context);
  const knownRounds = [...knownMissionRounds(mission, rounds, options.excludedRoundIds).values()];
  const hasIssuedFireOrder = Boolean(
    jsonObjectOrNull(mission?.fireOrder)
    || (mission?.firingPointSetups || []).some((setup) => getSetupIssuedFireOrder(setup))
  );
  const hasSetup = Boolean((mission?.firingPointSetups || []).length || jsonObjectOrNull(mission?.computedData));
  const previousMissionStatus = previousMissionStatusForEom({
    missionStatus: mission?.status,
    rounds: knownRounds,
    hasIssuedFireOrder,
    hasSetup,
  });
  const triggerKey = eomContextKey(context);
  const eomResults = [];
  const lifecycleRounds = [...knownRounds];

  for (const lifecycleContext of lifecycle.contexts) {
    const isTriggerContext = eomContextKey(lifecycleContext) === triggerKey;
    const result = await ensureEndOfMissionRoundInTransaction(
      client,
      mission,
      lifecycleContext,
      lifecycleRounds,
      {
        excludedRoundIds: options.excludedRoundIds,
        previousMissionStatus,
        eomScope: lifecycle.eomScope,
        massFireGroupId: lifecycle.massFireGroupId,
        recordEvidenceResult: isTriggerContext ? options.recordEvidenceResult : null,
        ...(isTriggerContext && options.triggerCorrections ? { triggerCorrections: options.triggerCorrections } : {}),
        ...(isTriggerContext && options.triggerAmmo ? { triggerAmmo: options.triggerAmmo } : {}),
        ...(isTriggerContext && Object.prototype.hasOwnProperty.call(options, 'triggerComputed')
          ? { triggerComputed: options.triggerComputed }
          : {}),
      }
    );
    lifecycleRounds.push(result.eomRound);
    eomResults.push({ context: lifecycleContext, ...result });
  }

  for (const item of eomResults) {
    const executionId = String(item?.context?.executionId || item?.eomRound?.executionId || '').trim();
    if (!executionId) continue;
    await client.fireOrderExecution.updateMany({
      where: { id: executionId, status: 'ACTIVE' },
      data: { status: 'END_OF_MISSION', endedAt: new Date() },
    });
    await client.missionFiringPointSetup.updateMany({
      where: { activeFireOrderExecutionId: executionId },
      data: { activeFireOrderExecutionId: null },
    });
  }

  let targetNumber = firstPresent(mission.targetNumber, mission.cff?.targetNumber);
  if (!targetNumber) {
    targetNumber = await allocateNextTargetNumber(client, mission.scenarioId);
  }

  const issuedContextKeys = new Set((mission.firingPointSetups || [])
    .filter((setup) => {
      const setupContext = normalizeMissionRoundContext(setup);
      return hasMissionRoundContext(setupContext)
        && fireOrderMatchesExecution(
          getSetupIssuedFireOrder(setup),
          setupContext.firingUnitId,
          setupContext.firingPointId,
        );
    })
    .map((setup) => eomContextKey({
      ...setup,
      executionId: setup.activeFireOrderExecutionId || getSetupIssuedFireOrder(setup)?.executionId,
    })));
  const completedContextKeys = new Set(lifecycleRounds
    .filter(isEndOfMissionRound)
    .filter(hasMissionRoundContext)
    .map(eomContextKey));
  const allIssuedContextsComplete = issuedContextKeys.size === 0
    || [...issuedContextKeys].every((key) => completedContextKeys.has(key));
  const nextMissionStatus = allIssuedContextsComplete
    ? 'END_OF_MISSION'
    : (mission.status === 'END_OF_MISSION' ? 'FIRE_ORDER_ISSUED' : mission.status);

  const updatedMission = await client.fireMission.update({
    where: { id: mission.id },
    data: { status: nextMissionStatus, targetNumber },
    include: missionInclude,
  });
  const triggerResult = eomResults.find((item) => eomContextKey(item.context) === triggerKey) || eomResults[0];
  const changedEomResults = eomResults.filter((item) => item.eomCreated || item.eomUpdated);
  return {
    mission: updatedMission,
    lifecycle,
    eomRound: triggerResult?.eomRound || null,
    eomRounds: eomResults.map((item) => item.eomRound).filter(Boolean),
    eomCreated: eomResults.some((item) => item.eomCreated),
    eomUpdated: eomResults.some((item) => item.eomUpdated),
    eomResults,
    changedEomResults,
    affectedEomContexts: lifecycle.contexts,
    eomScope: lifecycle.eomScope,
    massFireGroupId: lifecycle.massFireGroupId,
  };
}

async function createScopedGunEndOfMissionAlerts(client, {
  mission,
  context,
  sourceId,
  cancelled = false,
  occurredAt = new Date(),
}) {
  if (!mission?.id || !hasMissionRoundContext(context) || !sourceId) return [];
  const commands = await client.gunlineCommand.findMany({
    where: {
      scenarioId: mission.scenarioId,
      missionId: mission.id,
      firingUnitId: context.firingUnitId,
      firingPointId: context.firingPointId,
      ...(context.executionId ? { executionId: context.executionId } : {}),
    },
    orderBy: { gunNumber: 'asc' },
  });
  return createGunEndOfMissionAlerts(client, {
    mission,
    commands,
    sourceId,
    cancelled,
    occurredAt,
  });
}

async function createLifecycleGunEndOfMissionAlerts(client, {
  mission,
  eomResults = [],
  sourceId = '',
  cancelled = false,
  occurredAt = new Date(),
}) {
  const alerts = [];
  for (const item of eomResults) {
    const context = normalizeMissionRoundContext(item?.context || item);
    const rowChanged = item?.eomCreated || item?.eomUpdated;
    if (!cancelled && !rowChanged) continue;
    const scoped = await createScopedGunEndOfMissionAlerts(client, {
      mission,
      context,
      sourceId: cancelled ? sourceId : item?.eomRound?.id,
      cancelled,
      occurredAt: cancelled
        ? occurredAt
        : item?.eomRound?.updatedAt || item?.eomRound?.firedAt || occurredAt,
    });
    alerts.push(...scoped);
  }
  return alerts;
}

function fireOrderMatchesFiringPoint(fireOrder = {}, firingPointId = '') {
  const orderPointId = getFireOrderFiringPointId(fireOrder);
  return Boolean(orderPointId && firingPointId && String(orderPointId) === String(firingPointId));
}

function fireOrderMatchesExecution(fireOrder = {}, firingUnitId = '', firingPointId = '') {
  return Boolean(
    firingUnitId
    && firingPointId
    && String(getFireOrderFiringUnitId(fireOrder) || '') === String(firingUnitId)
    && String(getFireOrderFiringPointId(fireOrder) || '') === String(firingPointId)
  );
}

function getFiringSheetIdentity(missionId, fireOrder = {}) {
  const groupId = String(massFireGroupId(fireOrder) || '');
  const role = String(fireOrder?.massFire?.role || '').trim().toUpperCase();
  const specialBatchId = String(fireOrder?.specialCorrection?.batchId || '');
  const executionId = String(fireOrder?.executionId || '').trim();
  if (role === 'HIGHER' && groupId) {
    return {
      missionId: String(missionId),
      firingUnitId: null,
      firingPointId: null,
      massFireGroupId: groupId,
      sheetKind: 'MASS_HIGHER',
      contextKey: `mass-higher:${groupId}`,
    };
  }
  let firingPointId = String(getFireOrderFiringPointId(fireOrder) || '');
  let firingUnitId = String(getFireOrderFiringUnitId(fireOrder) || '');
  if (role === 'MEMBER') {
    const viewFiringUnitId = String(fireOrder?.massFire?.viewFiringUnitId || '');
    const member = massFireMembers(fireOrder).find((item) => (
      String(item?.firingUnitId || '') === viewFiringUnitId
    )) || null;
    if (!member?.firingPointId) return null;
    firingUnitId = viewFiringUnitId;
    firingPointId = String(member.firingPointId);
  }
  if (!firingPointId || !firingUnitId) return null;
  if (role === 'MEMBER' && groupId) {
    return {
      missionId: String(missionId),
      firingUnitId,
      firingPointId,
      massFireGroupId: groupId,
      sheetKind: 'MASS_MEMBER',
      contextKey: `mass-member:${groupId}:${firingUnitId}:${firingPointId}`,
    };
  }
  if (specialBatchId) {
    const specialGunKey = String(
      fireOrder?.specialCorrection?.gunNumber
      || fireOrder?.gunNumber
      || 'all'
    );
    return {
      missionId: String(missionId),
      firingUnitId,
      firingPointId,
      massFireGroupId: null,
      sheetKind: 'SPECIAL',
      contextKey: `special:${specialBatchId}:${firingUnitId}:${firingPointId}:${specialGunKey}${executionId ? `:execution:${executionId}` : ''}`,
    };
  }
  return {
    missionId: String(missionId),
    firingUnitId,
    firingPointId,
    massFireGroupId: null,
    sheetKind: 'NORMAL',
    contextKey: `normal:${firingUnitId}:${firingPointId}${executionId ? `:execution:${executionId}` : ''}`,
  };
}

function setupMatchesExecution(setup = {}, firingUnitId = '', firingPointId = '') {
  return Boolean(
    setup?.firingUnitId
    && firingUnitId
    && firingPointId
    && String(setup.firingUnitId) === String(firingUnitId)
    && String(setup.firingPointId) === String(firingPointId)
  );
}

function mergeIssuedFireOrderControls(setup = {}, fireOrder = {}) {
  const baseControls = setup?.controls && typeof setup.controls === 'object' ? setup.controls : {};
  const snapshotControls = fireOrder?.computationSnapshot?.controls && typeof fireOrder.computationSnapshot.controls === 'object'
    ? fireOrder.computationSnapshot.controls
    : {};
  return {
    ...baseControls,
    ...snapshotControls,
    issuedFireOrder: fireOrder,
  };
}

function withoutIssuedFireOrder(controls = {}) {
  const base = controls && typeof controls === 'object' && !Array.isArray(controls) ? controls : {};
  const next = { ...base };
  delete next.issuedFireOrder;
  return next;
}

function massFireRequestError(message, status = 400, code = 'MASS_FIRE_INVALID') {
  return Object.assign(new Error(message), { status, code });
}

function massFireRequestMembers(value) {
  return (Array.isArray(value) ? value : []).map((member, index) => ({
    ...member,
    side: index === 0 ? 'LEFT' : 'RIGHT',
    firingUnitId: String(member?.firingUnitId || ''),
    firingPointId: String(member?.firingPointId || ''),
  }));
}

async function syncMassFireRepeatPair(tx, { mission, previousRound = null, sourceRound }) {
  if (!mission || !sourceRound) {
    return { sourceRound, companionRound: null, deletedRoundIds: [], worksheetSyncRequired: false };
  }
  const group = resolveMassFireGroup(mission, sourceRound);
  if (!group) {
    return { sourceRound, companionRound: null, deletedRoundIds: [], worksheetSyncRequired: false };
  }
  const knownRounds = Array.isArray(mission.rounds) ? mission.rounds : [];
  const previousActionId = massFireActionId(previousRound);
  const phaseMission = {
    ...mission,
    rounds: [
      ...knownRounds.filter((round) => (
        String(round?.id || '') !== String(sourceRound?.id || '')
        && !(previousActionId && massFireActionId(round) === previousActionId)
      )),
      sourceRound,
    ],
  };
  const adjustingContext = massFireAdjustingContext(group.fireOrder);
  const sourceKind = String(sourceRound?.corrections?.recordKind || 'combined').trim().toLowerCase();
  const sourceContextKey = `${String(sourceRound.firingUnitId || '')}:${String(sourceRound.firingPointId || '')}`;
  const adjustingContextKey = adjustingContext
    ? `${adjustingContext.firingUnitId}:${adjustingContext.firingPointId}`
    : '';
  if (adjustingContext
    && isAdjustFire(phaseMission)
    && !massFireHasEnteredEffect(phaseMission, group.fireOrder)
    && sourceKind !== 'observation'
    && sourceContextKey !== adjustingContextKey) {
    throw massFireRequestError(
      'ช่วงปรับการยิงต้องบันทึกจาก Adjusting Element ที่เลือกเท่านั้น',
      409,
      'MASS_FIRE_ADJUSTING_CONTEXT_REQUIRED'
    );
  }
  const requiresPair = massFireRoundRequiresPair(phaseMission, sourceRound, group);

  if (!requiresPair) {
    const sourceActionId = massFireActionId(sourceRound);
    const previousCompanion = previousActionId || sourceActionId
      ? findMassFireCompanionRound(knownRounds, previousRound || sourceRound, group)
      : null;
    let syncedSource = sourceRound;
    if (sourceActionId || String(sourceRound?.corrections?.massFireGroupId || '')) {
      const nextCorrections = { ...(sourceRound.corrections || {}) };
      delete nextCorrections.massFireGroupId;
      delete nextCorrections.massFireActionId;
      syncedSource = await tx.missionRound.update({
        where: { id: sourceRound.id },
        data: { corrections: nextCorrections },
      });
    }
    if (!previousCompanion) {
      return {
        sourceRound: syncedSource,
        companionRound: null,
        deletedRoundIds: [],
        worksheetSyncRequired: syncedSource !== sourceRound,
      };
    }
    await tx.missionRound.delete({ where: { id: previousCompanion.id } });
    return {
      sourceRound: syncedSource,
      companionRound: null,
      deletedRoundIds: [String(previousCompanion.id)],
      worksheetSyncRequired: true,
    };
  }

  const actionId = massFireActionId(sourceRound) || previousActionId || randomUUID();
  const nextCorrections = withMassFireActionMetadata(sourceRound.corrections || {}, group, actionId);
  let syncedSource = sourceRound;
  if (massFireActionId(sourceRound) !== actionId
    || String(sourceRound?.corrections?.massFireGroupId || '') !== String(group.groupId)) {
    syncedSource = await tx.missionRound.update({
      where: { id: sourceRound.id },
      data: { corrections: nextCorrections },
    });
  }

  const sourceKey = `${String(syncedSource.firingUnitId || '')}:${String(syncedSource.firingPointId || '')}`;
  const companionMember = massFireMembers(group.fireOrder).find((member) => (
    `${String(member.firingUnitId || '')}:${String(member.firingPointId || '')}` !== sourceKey
  ));
  if (!companionMember) {
    return { sourceRound: syncedSource, companionRound: null, deletedRoundIds: [], worksheetSyncRequired: true };
  }

  const searchRound = { ...syncedSource, corrections: nextCorrections };
  const existingCompanion = findMassFireCompanionRound(knownRounds, searchRound, group)
    || (previousActionId ? findMassFireCompanionRound(knownRounds, previousRound || searchRound, group) : null);
  const companionData = {
    firingPointId: companionMember.firingPointId,
    firingUnitId: companionMember.firingUnitId,
    corrections: nextCorrections,
    // Each unit retains its own computation context. Copying the source
    // computation across units would put the other battery's firing data on
    // its worksheet; the paired record only carries the common fire action.
    computed: null,
    ammo: syncedSource.ammo,
    gunDispatchRequired: syncedSource.gunDispatchRequired,
  };
  let companionRound;
  if (existingCompanion) {
    companionRound = await tx.missionRound.update({
      where: { id: existingCompanion.id },
      data: companionData,
    });
  } else {
    const companionRoundSeq = knownRounds
      .filter((round) => (
        String(round.firingUnitId || '') === String(companionMember.firingUnitId || '')
        && String(round.firingPointId || '') === String(companionMember.firingPointId || '')
      ))
      .reduce((max, round) => Math.max(max, Number(round.roundSeq) || 0), 0) + 1;
    companionRound = await tx.missionRound.create({
      data: {
        missionId: mission.id,
        ...companionData,
        roundSeq: companionRoundSeq,
      },
    });
  }
  return {
    sourceRound: syncedSource,
    companionRound,
    deletedRoundIds: [],
    worksheetSyncRequired: true,
  };
}

function expandMassFirePairedRoundIds(mission = {}, roundIds = []) {
  const allRounds = Array.isArray(mission.rounds) ? mission.rounds : [];
  const expanded = new Set((roundIds || []).map(String));
  const actionKeys = new Set();
  allRounds.forEach((round) => {
    if (!expanded.has(String(round.id))) return;
    const actionId = massFireActionId(round);
    const groupId = String(round?.corrections?.massFireGroupId || '');
    if (actionId && groupId) actionKeys.add(`${groupId}:${actionId}`);
  });
  allRounds.forEach((round) => {
    const actionId = massFireActionId(round);
    const groupId = String(round?.corrections?.massFireGroupId || '');
    if (actionId && groupId && actionKeys.has(`${groupId}:${actionId}`)) expanded.add(String(round.id));
  });
  return [...expanded];
}

function getMetRecordSourceConcurrentId(record) {
  const meta = jsonObjectOrNull(record?.computeMeta) || {};
  const sc = jsonObjectOrNull(meta.specialCorrection) || {};
  return firstPresent(
    meta.sourceConcurrentRecord?.id,
    sc.sourceConcurrentRecordId,
    sc.sourceConcurrent?.recordId
  ) || null;
}

function metRecordOwnerMatches(record, missionId, firingPointId) {
  const meta = jsonObjectOrNull(record?.computeMeta) || {};
  const owner = jsonObjectOrNull(meta.cleanupOwner) || {};
  if (!owner.missionId && !owner.firingPointId) return null;
  return String(owner.missionId || '') === String(missionId || '')
    && String(owner.firingPointId || '') === String(firingPointId || '');
}

function specialOwnerMatches(record, missionId, firingPointId) {
  const meta = jsonObjectOrNull(record?.computeMeta) || {};
  const sc = jsonObjectOrNull(meta.specialCorrection) || {};
  if (!String(record?.mode || '').startsWith('special-')) return false;
  return String(sc.missionId || '') === String(missionId || '')
    && String(sc.firingPointId || '') === String(firingPointId || '');
}

function collectMetIdFromSnapshot(snapshot, ids) {
  if (!snapshot || typeof snapshot !== 'object') return;
  const correction = jsonObjectOrNull(snapshot.correction) || {};
  const controls = jsonObjectOrNull(snapshot.controls) || {};
  if (correction.type && correction.type !== 'registration' && correction.id) ids.add(String(correction.id));
  if (controls.metCorrectionId) ids.add(String(controls.metCorrectionId));
}

function collectMetCandidateFromSnapshot(snapshot, addCandidate, reason = 'primary') {
  if (!snapshot || typeof snapshot !== 'object') return;
  const correction = jsonObjectOrNull(snapshot.correction) || {};
  const controls = jsonObjectOrNull(snapshot.controls) || {};
  if (correction.type && correction.type !== 'registration' && correction.id) addCandidate(correction.id, reason);
  if (controls.metCorrectionId) addCandidate(controls.metCorrectionId, reason);
}

function metRecordOwnerMissionMatches(record, missionId) {
  const meta = jsonObjectOrNull(record?.computeMeta) || {};
  const owner = jsonObjectOrNull(meta.cleanupOwner) || {};
  if (!owner.missionId) return null;
  return String(owner.missionId || '') === String(missionId || '');
}

function specialOwnerMissionMatches(record, missionId) {
  const meta = jsonObjectOrNull(record?.computeMeta) || {};
  const sc = jsonObjectOrNull(meta.specialCorrection) || {};
  if (!String(record?.mode || '').startsWith('special-')) return false;
  return String(sc.missionId || '') === String(missionId || '');
}

function metRecordLabel(record, fallbackId = '') {
  return record?.regLabel || record?.metDtg || record?.id || fallbackId;
}

function emptyDeletedCounts() {
  return {
    rounds: 0,
    firingSheets: 0,
    missionFiringPointSetups: 0,
    metCorrectionRecords: 0,
    missionFireEvents: 0,
    missionRoundGunDispatches: 0,
  };
}

function addOrphanCandidate(candidates, item) {
  if (!item?.id) return;
  const key = `${item.type || 'unknown'}:${item.id}:${item.reason || ''}`;
  if (candidates.some((candidate) => `${candidate.type || 'unknown'}:${candidate.id}:${candidate.reason || ''}` === key)) return;
  candidates.push(item);
}

function buildSkippedIds(skippedMetRecordIds = []) {
  return {
    metCorrectionRecords: [...new Set(skippedMetRecordIds)],
  };
}

// Submit Call for Fire
router.post('/cff', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO', 'OBSERVER'), async (req, res) => {
  const { scenarioId, cff } = req.body;
  if (!scenarioId || !cff) return res.status(400).json({ error: 'scenarioId and cff required' });

  const normalized = await normalizeObserverCff(prisma, req, res, scenarioId, cff);
  if (!normalized.allowed) return;

  const destinationFireStation = await resolveCffDestinationStation(scenarioId, normalized.cff, res);
  if (destinationFireStation === undefined) return;
  const canonicalCff = withCanonicalCffDestination(normalized.cff, destinationFireStation);

  const scenario = await prisma.scenario.findUnique({ where: { id: scenarioId } });
  if (!scenario) return res.status(404).json({ error: 'Scenario not found' });

  const mission = await prisma.$transaction(async (tx) => {
    const cffNumber = await allocateNextCffNumber(tx, scenarioId);
    const created = await tx.fireMission.create({
      data: {
        scenarioId,
        cffNumber,
        targetNumber: null,
        cff: canonicalCff,
        status: 'PENDING',
        createdById: req.user.id,
        destinationFireStationId: destinationFireStation?.id || null,
      },
      include: {
        createdBy: { select: { username: true, displayName: true, role: true } },
        scenario: { select: { id: true, name: true } },
        destinationFireStation: {
          select: {
            id: true,
            scenarioId: true,
            matchedUserId: true,
            callSign: true,
            unitName: true,
            ownerAssignments: { select: { userId: true } },
          },
        },
      },
    });
    const observerId = observerIdFromCff(canonicalCff);
    if (observerId) {
      const observer = await tx.observer.findUnique({ where: { id: observerId } });
      await recordEntityHistory(tx, { scenarioId, subjectType: 'OBSERVER', subjectId: observerId, eventType: 'OBSERVER_CFF_SENT', sourceKey: `mission:${created.id}:observer:${observerId}:sent`, occurredAt: created.createdAt, metadata: { observer: compactEntity(observer), target: { id: created.id, label: `CFF #${cffNumber}` } } });
    }
    return created;
  });

  req.io.to(scenarioId).emit('cff:received', mission);
  await emitNewCffAlert(prisma, req.io, mission);
  res.status(201).json(isObserverUser(req) ? publicObserverMission(mission) : mission);
});

// Get missions for a scenario
router.get('/scenario/:scenarioId', async (req, res) => {
  const access = await ensureObserverScenarioAccess(prisma, req, res, req.params.scenarioId);
  if (!access.allowed) return;
  const missions = await prisma.fireMission.findMany({
    where: { scenarioId: req.params.scenarioId },
    orderBy: { createdAt: 'asc' },
    ...(access.mapping ? { select: observerMissionSelect } : { include: missionInclude }),
  });
  res.set('Cache-Control', 'private, no-cache');
  res.json(access.mapping
    ? missions.filter((mission) => missionMatchesObserverMapping(mission, access.mapping)).map(publicObserverMission)
    : missions);
});

router.get('/:id/m17-adjust-firing', async (req, res) => {
  try {
    const access = await ensureObserverMissionScenarioAccess(prisma, req, res, req.params.id);
    if (!access.allowed) return;
    const loadedMission = await findMissionForM17Projection(req.params.id);
    if (!loadedMission) return res.status(404).json({ error: 'Mission not found' });
    const { mission, context } = missionProjectionForRoundContext(loadedMission, req.query);
    const firingTables = await findM17FiringTables(mission);
    res.json({ ...buildM17AdjustFiringProjection({ mission, firingTables }), recordContext: context });
  } catch (error) {
    console.error('M17 Adjust projection failed', error);
    res.status(400).json({ error: 'สร้าง M17 Adjust projection ไม่ได้' });
  }
});

router.post('/:id/m17-adjust-firing/preview', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  try {
    const access = await ensureObserverMissionScenarioAccess(prisma, req, res, req.params.id);
    if (!access.allowed) return;
    const loadedMission = await findMissionForM17Projection(req.params.id);
    if (!loadedMission) return res.status(404).json({ error: 'Mission not found' });
    const { mission, context } = missionProjectionForRoundContext(loadedMission, req.body);
    if (hasMissionRoundContext(context)) {
      await assertOperationalExecutionAuthority(prisma, loadedMission, context, req.user);
    }
    const draftRows = Array.isArray(req.body?.draftRows) ? req.body.draftRows : [];
    const firingTables = await findM17FiringTables(mission);
    res.json({ ...buildM17AdjustFiringProjection({ mission, draftRows, firingTables }), recordContext: context });
  } catch (error) {
    console.error('M17 Adjust preview failed', error);
    res.status(400).json({ error: 'สร้าง M17 Adjust preview ไม่ได้' });
  }
});

router.get('/:id/tpq36-adjust-firing', async (req, res) => {
  try {
    const access = await ensureObserverMissionScenarioAccess(prisma, req, res, req.params.id);
    if (!access.allowed) return;
    const loadedMission = await findMissionForM17Projection(req.params.id);
    if (!loadedMission) return res.status(404).json({ error: 'Mission not found' });
    const { mission, context } = missionProjectionForRoundContext(loadedMission, req.query);
    res.json({ ...buildTpq36AdjustFiringProjection({ mission }), recordContext: context });
  } catch (error) {
    console.error('AN/TPQ-36 Adjust projection failed', error);
    res.status(400).json({ error: 'สร้าง AN/TPQ-36 Adjust projection ไม่ได้' });
  }
});

router.post('/:id/tpq36-adjust-firing/preview', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  try {
    const access = await ensureObserverMissionScenarioAccess(prisma, req, res, req.params.id);
    if (!access.allowed) return;
    const loadedMission = await findMissionForM17Projection(req.params.id);
    if (!loadedMission) return res.status(404).json({ error: 'Mission not found' });
    const { mission, context } = missionProjectionForRoundContext(loadedMission, req.body);
    if (hasMissionRoundContext(context)) {
      await assertOperationalExecutionAuthority(prisma, loadedMission, context, req.user);
    }
    const draftRows = Array.isArray(req.body?.draftRows) ? req.body.draftRows : [];
    res.json({ ...buildTpq36AdjustFiringProjection({ mission, draftRows }), recordContext: context });
  } catch (error) {
    console.error('AN/TPQ-36 Adjust preview failed', error);
    res.status(400).json({ error: 'สร้าง AN/TPQ-36 Adjust preview ไม่ได้' });
  }
});

router.get('/:id', async (req, res) => {
  const access = await ensureObserverMissionScenarioAccess(prisma, req, res, req.params.id);
  if (!access.allowed) return;
  const mission = access.mapping
    ? await prisma.fireMission.findUnique({ where: { id: req.params.id }, select: observerMissionSelect })
    : await findMissionWithRelations(req.params.id);
  if (!mission) return res.status(404).json({ error: 'Mission not found' });
  if (access.mapping && !missionMatchesObserverMapping(mission, access.mapping)) {
    return res.status(404).json({ error: 'Mission not found' });
  }
  res.json(access.mapping
    ? publicObserverMission(mission, {
        includeExecutions: String(req.query.includeExecutions || '').toLowerCase() === 'true',
      })
    : mission);
});

router.put('/:id/cff', requireRole('ADMIN', 'FDO', 'COMMANDER', 'COMPUTER', 'HCO', 'OBSERVER'), async (req, res) => {
  const { cff } = req.body;
  if (!cff) return res.status(400).json({ error: 'cff required' });
  const access = await ensureObserverMissionScenarioAccess(prisma, req, res, req.params.id);
  if (!access.allowed) return;
  const normalized = await normalizeObserverCff(prisma, req, res, access.mission?.scenarioId || cff.scenarioId, cff);
  if (!normalized.allowed) return;
  const missionScenarioId = access.mission?.scenarioId || cff.scenarioId;
  const currentMission = await prisma.fireMission.findUnique({
    where: { id: req.params.id },
    include: {
      destinationFireStation: {
        include: { ownerAssignments: { select: { userId: true } } },
      },
      firingPointSetups: { select: { id: true, controls: true } },
      _count: {
        select: {
          firingSheets: true,
          rounds: true,
          fireEvents: true,
          gunlineCommands: true,
        },
      },
    },
  });
  if (!currentMission) return res.status(404).json({ error: 'Mission not found' });
  if (!isObserverUser(req) && req.user?.role !== 'ADMIN') {
    const recipientIds = currentMission.destinationFireStationId
      ? await resolveFdcHierarchyRecipientIds(
          prisma,
          currentMission.scenarioId,
          currentMission.destinationFireStationId,
        )
      : [];
    if (!recipientIds.map(String).includes(String(req.user?.id || ''))) {
      return res.status(403).json({
        error: 'ไม่มีสิทธิ์แก้ไข CFF ของ Destination FDC นี้',
        code: 'CFF_DESTINATION_AUTHORITY_REQUIRED',
      });
    }
  }
  let destinationFireStation = await resolveCffDestinationStation(missionScenarioId, normalized.cff, res);
  if (destinationFireStation === undefined) return;
  const hasExecutionArtifacts = currentMission.firingPointSetups.some((setup) => Boolean(getSetupIssuedFireOrder(setup)))
    || Object.values(currentMission._count || {}).some((count) => Number(count || 0) > 0);
  const destinationChanged = String(destinationFireStation?.id || '')
    !== String(currentMission.destinationFireStationId || '');
  if (isObserverUser(req)) {
    destinationFireStation = currentMission.destinationFireStation || null;
  } else if (destinationChanged && hasExecutionArtifacts) {
    return res.status(409).json({
      error: 'เปลี่ยน Destination FDC ไม่ได้หลังมี Fire Order/หลักฐาน/ประวัติการยิง กรุณายกเลิก execution context ก่อน',
      code: 'CFF_DESTINATION_EXECUTION_LOCKED',
    });
  }
  const canonicalCff = withCanonicalCffDestination(normalized.cff, destinationFireStation);
  const observerAlertId = isObserverUser(req) ? randomUUID() : null;

  const mission = await prisma.$transaction(async (tx) => {
    const before = await tx.fireMission.findUnique({
      where: { id: req.params.id },
      include: {
        destinationFireStation: {
          select: {
            id: true,
          },
        },
      },
    });
    const updated = await tx.fireMission.update({
      where: { id: req.params.id },
      data: { cff: canonicalCff, destinationFireStationId: destinationFireStation?.id || null },
      include: missionInclude,
    });
    const oldObserverId = observerIdFromCff(before?.cff);
    const newObserverId = observerIdFromCff(canonicalCff);
    if (oldObserverId !== newObserverId) {
      const target = { id: updated.id, label: updated.targetNumber || `CFF #${updated.cffNumber}` };
      if (oldObserverId) await recordEntityHistory(tx, { scenarioId: updated.scenarioId, subjectType: 'OBSERVER', subjectId: oldObserverId, eventType: 'OBSERVER_CFF_REASSIGNED_OUT', metadata: { target } });
      if (newObserverId) await recordEntityHistory(tx, { scenarioId: updated.scenarioId, subjectType: 'OBSERVER', subjectId: newObserverId, eventType: 'OBSERVER_CFF_REASSIGNED_IN', metadata: { target } });
    }
    const observerAlert = observerAlertId ? await createObserverMissionAlert(tx, {
      id: observerAlertId,
      mission: updated,
      sourceUserId: req.user.id,
      eventType: 'CFF_UPDATED',
      detail: updated.targetNumber || `CFF #${updated.cffNumber}`,
    }) : null;
    return {
      updated,
      observerAlert,
      previousFireStationId: before?.destinationFireStation?.id || null,
    };
  });

  req.io.to(mission.updated.scenarioId).emit('cff:received', mission.updated);
  if (mission.observerAlert) await emitObserverMissionAlert(prisma, req.io, mission.observerAlert);
  await emitCffAlertRefresh(prisma, req.io, mission.updated.id, 'cff-destination-changed');
  if (mission.previousFireStationId
    && mission.previousFireStationId !== (destinationFireStation?.id || null)) {
    const previousRecipients = await resolveFdcHierarchyRecipientIds(
      prisma,
      mission.updated.scenarioId,
      mission.previousFireStationId
    );
    previousRecipients.forEach((userId) => req.io.toUser?.(userId).emit('cff:alerts:refresh', {
        scenarioId: mission.updated.scenarioId,
        missionId: mission.updated.id,
        reason: 'cff-destination-changed',
      }));
  }
  res.json(isObserverUser(req) ? publicObserverMission(mission.updated) : mission.updated);
});

router.delete('/:id', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  const missionId = String(req.params.id);
  const existing = await prisma.fireMission.findUnique({
    where: { id: missionId },
    select: {
      id: true,
      scenarioId: true,
      destinationFireStationId: true,
      fireOrder: true,
      computedData: true,
      sourceRegistrationCorrections: { select: { id: true } },
      firingPointSetups: true,
      destinationFireStation: {
        select: {
          id: true,
          scenarioId: true,
          matchedUserId: true,
          ownerAssignments: { select: { userId: true } },
        },
      },
      _count: {
        select: {
          firingSheets: true,
          rounds: true,
          fireEvents: true,
          gunlineCommands: true,
        },
      },
    },
  });
  if (!existing) return res.status(404).json({ error: 'Mission not found' });
  const linkedFiringPlanEngagementCount = await prisma.firingPlanEngagement.count({ where: { missionId } });
  if (linkedFiringPlanEngagementCount > 0) {
    return res.status(409).json({
      error: `ลบ CFF ไม่ได้: ถูกใช้ในแผนการยิง ${linkedFiringPlanEngagementCount} รายการ`,
      code: 'FIRING_PLAN_TARGET_IN_USE',
      firingPlanEngagementCount: linkedFiringPlanEngagementCount,
    });
  }
  if (req.user?.role !== 'ADMIN') {
    const recipientIds = existing.destinationFireStationId
      ? await resolveFdcHierarchyRecipientIds(
          prisma,
          existing.scenarioId,
          existing.destinationFireStationId,
        )
      : [];
    if (!recipientIds.map(String).includes(String(req.user?.id || ''))) {
      return res.status(403).json({
        error: 'ไม่มีสิทธิ์ลบ CFF ของ Destination FDC นี้',
        code: 'CFF_DELETE_AUTHORITY_REQUIRED',
      });
    }
  }
  const hasExecutionHistory = Boolean(existing.fireOrder)
    || existing.firingPointSetups.some((setup) => Boolean(getSetupIssuedFireOrder(setup)))
    || Object.values(existing._count || {}).some((count) => Number(count || 0) > 0);
  if (hasExecutionHistory) {
    return res.status(409).json({
      error: 'CFF นี้มี Fire Order/หลักฐาน/ประวัติการยิง ต้องยกเลิกทีละ Unit/FP และเก็บประวัติไว้',
      code: 'CFF_EXECUTION_HISTORY_EXISTS',
    });
  }
  const cffAlertRecipientIds = await findCffAlertRecipientIds(prisma, existing.destinationFireStation)
    .catch((error) => {
      console.error('CFF delete alert reconciliation failed', error);
      return [];
    });
  const protectedRegistrationCorrectionIds = existing.sourceRegistrationCorrections.map((item) => item.id);
  if (protectedRegistrationCorrectionIds.length > 0) {
    return res.status(409).json({
      error: 'ลบ CFF ไม่ได้: CFF นี้เป็น source ของ Precision Registration',
      protectedRegistrationCorrectionIds,
    });
  }

  let deletedMetRecordIds = [];
  let deletedSheetIds = [];
  let deletedSetupIds = [];
  let skippedMetRecordIds = [];
  let orphanCandidates = [];
  let deletedCounts = emptyDeletedCounts();
  let warnings = [];

  await prisma.$transaction(async (tx) => {
    const [missionRounds, missionSheets, missionSetups, missionFireEventCount] = await Promise.all([
      tx.missionRound.findMany({ where: { missionId }, select: { id: true } }),
      tx.firingSheet.findMany({ where: { missionId }, select: { id: true } }),
      tx.missionFiringPointSetup.findMany({ where: { missionId }, select: { id: true } }),
      tx.missionFireEvent.count({ where: { missionId } }),
    ]);
    deletedSheetIds = missionSheets.map((sheet) => sheet.id);
    deletedSetupIds = missionSetups.map((setup) => setup.id);
    deletedCounts = {
      ...deletedCounts,
      rounds: missionRounds.length,
      firingSheets: missionSheets.length,
      missionFiringPointSetups: missionSetups.length,
      missionFireEvents: missionFireEventCount,
    };

    const allMetRecords = await tx.metCorrectionRecord.findMany({
      where: { scenarioId: existing.scenarioId },
    });
    const allSetups = await tx.missionFiringPointSetup.findMany({
      where: { scenarioId: existing.scenarioId },
    });
    const allMissions = await tx.fireMission.findMany({
      where: { scenarioId: existing.scenarioId },
      select: { id: true, fireOrder: true, computedData: true },
    });
    const recordById = new Map(allMetRecords.map((record) => [String(record.id), record]));
    const candidateIds = new Set();
    const candidateReasons = new Map();
    const addCandidate = (id, reason = 'met') => {
      if (!id) return;
      const key = String(id);
      if (!recordById.has(key)) return;
      candidateIds.add(key);
      if (!candidateReasons.has(key)) candidateReasons.set(key, reason);
      const sourceConcurrentId = getMetRecordSourceConcurrentId(recordById.get(key));
      if (sourceConcurrentId && recordById.has(String(sourceConcurrentId))) {
        const sourceKey = String(sourceConcurrentId);
        candidateIds.add(sourceKey);
        if (!candidateReasons.has(sourceKey)) candidateReasons.set(sourceKey, `${reason}:source-concurrent`);
      }
    };

    addCandidate(existing.computedData?.config?.metCorrectionId, 'primary');
    collectMetCandidateFromSnapshot(existing.fireOrder?.computationSnapshot, addCandidate, 'primary');
    if (existing.fireOrder?.computationSnapshot?.correction?.id) {
      addCandidate(existing.fireOrder.computationSnapshot.correction.id, 'primary');
    }

    for (const setup of existing.firingPointSetups || []) {
      addCandidate(setup.computedData?.config?.metCorrectionId, 'primary');
      addCandidate(setup.controls?.metCorrectionId, 'primary');
      addCandidate(setup.computationSnapshot?.controls?.metCorrectionId, 'primary');
      collectMetCandidateFromSnapshot(setup.computationSnapshot, addCandidate, 'primary');
    }

    allMetRecords.forEach((record) => {
      if (metRecordOwnerMissionMatches(record, missionId) === true) addCandidate(record.id, 'primary-owner');
      if (specialOwnerMissionMatches(record, missionId)) addCandidate(record.id, 'special');
    });

    const isShared = (recordId, deleteScopeIds) => {
      for (const setup of allSetups) {
        if (String(setup.missionId) === missionId) continue;
        if (jsonReferencesId(setup.computedData, recordId) || jsonReferencesId(setup.computationSnapshot, recordId) || jsonReferencesId(setup.controls, recordId)) {
          return true;
        }
      }
      for (const mission of allMissions) {
        if (String(mission.id) === missionId) continue;
        if (jsonReferencesId(mission.fireOrder, recordId) || jsonReferencesId(mission.computedData, recordId)) {
          return true;
        }
      }
      for (const record of allMetRecords) {
        if (String(record.id) === String(recordId) || deleteScopeIds.has(String(record.id))) continue;
        if (jsonReferencesId(record.computeMeta, recordId) || jsonReferencesId(record.computeResult, recordId)) {
          return true;
        }
      }
      return false;
    };

    const ownerEligibleIds = new Set();
    for (const id of candidateIds) {
      const record = recordById.get(id);
      const reason = candidateReasons.get(id) || 'met';
      if (reason.startsWith('special') && specialOwnerMissionMatches(record, missionId)) {
        ownerEligibleIds.add(id);
        continue;
      }

      const ownerMatch = metRecordOwnerMissionMatches(record, missionId);
      if (ownerMatch === true) {
        ownerEligibleIds.add(id);
      } else if (ownerMatch === false) {
        skippedMetRecordIds.push(id);
        addOrphanCandidate(orphanCandidates, {
          type: 'metCorrectionRecord',
          id,
          label: metRecordLabel(record, id),
          reason: 'owner-mismatch',
        });
        warnings.push(`ไม่ลบ ${metRecordLabel(record, id)}: owner ไม่ตรง CFF นี้`);
      } else {
        skippedMetRecordIds.push(id);
        addOrphanCandidate(orphanCandidates, {
          type: 'metCorrectionRecord',
          id,
          label: metRecordLabel(record, id),
          reason: 'owner-unclear',
        });
        warnings.push(`ไม่ลบ ${metRecordLabel(record, id)}: ownership ไม่ชัดเจน`);
      }
    }

    const finalDeleteMetIdSet = new Set(ownerEligibleIds);
    let sharedCheckChanged = true;
    while (sharedCheckChanged) {
      sharedCheckChanged = false;
      for (const id of [...finalDeleteMetIdSet]) {
        const record = recordById.get(id);
        if (isShared(id, finalDeleteMetIdSet)) {
          finalDeleteMetIdSet.delete(id);
          skippedMetRecordIds.push(id);
          addOrphanCandidate(orphanCandidates, {
            type: 'metCorrectionRecord',
            id,
            label: metRecordLabel(record, id),
            reason: 'shared',
          });
          warnings.push(`ไม่ลบ ${metRecordLabel(record, id)}: record ถูกใช้ร่วมกับ CFF/FP อื่น`);
          sharedCheckChanged = true;
        }
      }
    }

    deletedMetRecordIds = [...finalDeleteMetIdSet];
    if (deletedMetRecordIds.length) {
      await tx.metCorrectionRecord.deleteMany({ where: { id: { in: deletedMetRecordIds } } });
    }
    deletedCounts.metCorrectionRecords = deletedMetRecordIds.length;
    await tx.fireMission.delete({ where: { id: missionId } });
  });

  deletedMetRecordIds = [...new Set(deletedMetRecordIds)];
  deletedSheetIds = [...new Set(deletedSheetIds)];
  deletedSetupIds = [...new Set(deletedSetupIds)];
  skippedMetRecordIds = [...new Set(skippedMetRecordIds)];
  warnings = [...new Set(warnings)];

  deletedMetRecordIds.forEach((id) => {
    req.io.to(existing.scenarioId).emit('met:record:deleted', { id });
  });
  const payload = {
    ok: true,
    missionId,
    deletedCounts,
    deletedSheetIds,
    deletedSetupIds,
    deletedMetRecordIds,
    skippedMetRecordIds,
    skippedIds: buildSkippedIds(skippedMetRecordIds),
    orphanCandidates,
    warnings,
  };
  req.io.to(existing.scenarioId).emit('mission:deleted', payload);
  req.io.to(existing.scenarioId).emit('chart:update', {
    action: 'cff_deleted',
    missionId,
    deletedMetRecordIds,
    skippedMetRecordIds,
    warnings,
  });
  cffAlertRecipientIds.forEach((userId) => req.io.toUser?.(userId).emit('cff:alerts:refresh', {
    missionId,
    scenarioId: existing.scenarioId,
    reason: 'cff-deleted',
  }));
  res.json(payload);
});

// Issue one atomic two-unit Mass Fire Order from the DUAL workspace.
router.put('/:id/mass-fire-order', requireRole('ADMIN', 'FDO'), async (req, res) => {
  const higherFireStationId = String(req.body?.higherFireStationId || '').trim();
  const requestId = String(req.body?.requestId || '').trim() || randomUUID();
  const commonFireOrder = jsonObjectOrNull(req.body?.commonFireOrder) || {};
  const requestedAdjustingContext = jsonObjectOrNull(req.body?.adjustingContext);
  const surveyConfirmation = jsonObjectOrNull(req.body?.surveyConfirmation) || {};
  const requestedMembers = massFireRequestMembers(req.body?.members);
  if (!higherFireStationId) {
    return res.status(400).json({ error: 'กรุณาระบุ Higher Level FDC', code: 'MASS_FIRE_HIGHER_FDC_REQUIRED' });
  }
  if (requestedMembers.length !== 2) {
    return res.status(400).json({ error: 'Mass Fire ใน DUAL ต้องมี 2 หน่วยยิง', code: 'MASS_FIRE_TWO_MEMBERS_REQUIRED' });
  }
  if (surveyConfirmation.confirmed !== true) {
    return res.status(400).json({ error: 'ต้องยืนยัน Common Survey / Common Azimuth ก่อนออก Mass Fire', code: 'MASS_FIRE_SURVEY_CONFIRMATION_REQUIRED' });
  }

  let result;
  try {
    result = await runSerializableTransactionWithRetry(prisma, async (tx) => {
      const mission = await tx.fireMission.findUnique({
        where: { id: req.params.id },
        include: {
          scenario: true,
          firingPointSetups: true,
        },
      });
      if (!mission) throw massFireRequestError('Mission not found', 404, 'MISSION_NOT_FOUND');

      const replayOrder = mission.firingPointSetups
        .map((setup) => getSetupIssuedFireOrder(setup))
        .find((order) => String(order?.massFire?.requestId || '') === requestId);
      if (replayOrder?.massFire?.groupId) {
        const replayMission = await tx.fireMission.findUnique({ where: { id: mission.id }, include: missionInclude });
        const replaySheets = await tx.firingSheet.findMany({ where: { missionId: mission.id }, orderBy: { createdAt: 'asc' } });
        const groupId = replayOrder.massFire.groupId;
        return {
          replayed: true,
          mission: replayMission,
          groupId,
          sheets: replaySheets.filter((sheet) => massFireGroupId(sheet.fireOrder) === groupId),
          commands: [], staffAlerts: [], gunAlerts: [], memberCommands: [],
        };
      }

      const [higherStation, edges] = await Promise.all([
        tx.fireStation.findFirst({
          where: { id: higherFireStationId, scenarioId: mission.scenarioId },
          select: {
            id: true,
            scenarioId: true,
            callSign: true,
            unitName: true,
            massFireUnitName: true,
            matchedUserId: true,
            ownerAssignments: { select: { userId: true } },
            lowerLevelEdges: { select: { childFireStationId: true } },
          },
        }),
        listScenarioEdges(tx, mission.scenarioId),
      ]);
      if (!higherStation) throw massFireRequestError('ไม่พบ Higher Level FDC ใน Scenario นี้', 404, 'MASS_FIRE_HIGHER_FDC_NOT_FOUND');
      if (!higherStation.lowerLevelEdges.length) {
        throw massFireRequestError('FDC ที่เลือกไม่มี Lower Level', 409, 'MASS_FIRE_HIGHER_FDC_REQUIRED');
      }
      const unitToFireName = String(higherStation.massFireUnitName || '').trim();
      if (!unitToFireName) {
        throw massFireRequestError('Higher Level FDC ต้องกรอกนามหน่วยยิงใน Unit Detail', 409, 'MASS_FIRE_UNIT_NAME_REQUIRED');
      }
      if (req.user.role !== 'ADMIN' && !stationOwnerUserIds(higherStation).includes(String(req.user.id))) {
        throw massFireRequestError('ไม่มีสิทธิ์ออก Mass Fire จาก Higher FDC นี้', 403, 'MASS_FIRE_FORBIDDEN');
      }

      const unitIds = requestedMembers.map((member) => member.firingUnitId);
      const pointIds = requestedMembers.map((member) => member.firingPointId);
      if (unitIds.some((id) => !id) || new Set(unitIds).size !== 2) {
        throw massFireRequestError('ต้องเลือก Firing Unit ต่างกัน 2 หน่วย', 409, 'MASS_FIRE_DISTINCT_UNITS_REQUIRED');
      }
      if (pointIds.some((id) => !id)) {
        throw massFireRequestError('ต้องเลือก Firing Point ให้ครบทั้งสองหน่วย', 409, 'MASS_FIRE_FIRING_POINTS_REQUIRED');
      }

      const [units, points] = await Promise.all([
        tx.firingUnit.findMany({
          where: { id: { in: unitIds }, scenarioId: mission.scenarioId },
          select: {
            id: true,
            fireStationId: true,
            activeFiringPointId: true,
            callSign: true,
            unitName: true,
            shortName: true,
            gunCount: true,
            gunMvvs: true,
          },
        }),
        tx.firingPoint.findMany({
          where: { id: { in: pointIds }, scenarioId: mission.scenarioId },
          select: { id: true, name: true, easting: true, northing: true, altitude: true, azimuthOfLay: true },
        }),
      ]);
      if (units.length !== 2 || points.length !== new Set(pointIds).size) {
        throw massFireRequestError('Firing Unit หรือ Firing Point ไม่อยู่ใน Scenario นี้', 409, 'MASS_FIRE_CONTEXT_INVALID');
      }
      const activeUnitById = new Map(units.map((unit) => [String(unit.id), unit]));
      const inactiveMember = requestedMembers.find((member) => (
        String(activeUnitById.get(String(member.firingUnitId))?.activeFiringPointId || '')
          !== String(member.firingPointId)
      ));
      if (inactiveMember) {
        throw massFireRequestError(
          'ต้อง Active Firing Point ของแต่ละหน่วยก่อนออก Mass Fire',
          409,
          'FIRE_ORDER_ACTIVE_FP_REQUIRED',
        );
      }
      assertMassFireFiringUnitsInHigherSubtree({
        higherFireStationId: higherStation.id,
        firingUnits: units,
        edges,
      });
      if (points.some((point) => (
        point.easting == null || point.northing == null || point.altitude == null || point.azimuthOfLay == null
      ))) {
        throw massFireRequestError('Firing Point ทั้งสองต้องมีพิกัด Altitude และ AOL ครบ', 409, 'MASS_FIRE_SURVEY_DATA_INCOMPLETE');
      }

      const setupByExecution = new Map(mission.firingPointSetups.map((setup) => [
        `${String(setup.firingUnitId || '')}:${String(setup.firingPointId || '')}`,
        setup,
      ]));
      requestedMembers.forEach((member) => {
        const snapshotControls = member?.computationSnapshot?.controls || {};
        if (String(snapshotControls.selectedFiringUnitId || '') !== member.firingUnitId
          || String(snapshotControls.firingPointId || '') !== member.firingPointId) {
          throw massFireRequestError('Computation snapshot ไม่ตรงกับ Unit + FP ของ DUAL', 409, 'MASS_FIRE_SNAPSHOT_MISMATCH');
        }
        if (!String(snapshotControls.charge || '').trim()) {
          throw massFireRequestError('ทั้งสองฝั่งต้องคำนวณ CHG ก่อนออก Mass Fire', 409, 'MASS_FIRE_CHARGE_REQUIRED');
        }
        const executionKey = `${member.firingUnitId}:${member.firingPointId}`;
        const existingSetupOrder = getSetupIssuedFireOrder(setupByExecution.get(executionKey));
        if (existingSetupOrder || fireOrderMatchesExecution(mission.fireOrder, member.firingUnitId, member.firingPointId)) {
          throw massFireRequestError('Unit + FP ฝั่งหนึ่งออก Fire Order แล้ว', 409, 'MASS_FIRE_MEMBER_ALREADY_ISSUED');
        }
      });
      const appliedSpecialByContext = new Map();
      const specialMembers = requestedMembers.filter((member) => (
        member?.computationSnapshot?.controls?.specialCorrectionEnabled
      ));
      if (specialMembers.length) {
        if (specialMembers.length !== 2) {
          throw massFireRequestError(
            'Mass Fire Special Correction ต้อง Apply ครบทั้งสองหน่วย',
            409,
            'MASS_FIRE_DUAL_SPECIAL_PAIR_REQUIRED',
          );
        }
        const requestedPairIds = new Set(specialMembers.map((member) => String(
          member?.computationSnapshot?.controls?.specialCorrectionPairId
          || member?.computationSnapshot?.specialCorrectionFireData?.dualPairId
          || '',
        )).filter(Boolean));
        if (requestedPairIds.size !== 1) {
          throw massFireRequestError(
            'Special Correction ของทั้งสองหน่วยไม่ได้มาจาก pair เดียวกัน',
            409,
            'MASS_FIRE_DUAL_SPECIAL_PAIR_MISMATCH',
          );
        }
        const applications = await tx.specialCorrectionApplication.findMany({
          where: {
            missionId: mission.id,
            OR: requestedMembers.map((member) => ({
              firingUnitId: member.firingUnitId,
              firingPointId: member.firingPointId,
            })),
          },
          include: { batch: { include: specialCorrectionBatchInclude } },
        });
        const pairId = [...requestedPairIds][0];
        if (applications.length !== 2 || applications.some((application) => (
          String(application.batch?.dualPairId || '') !== pairId
          || String(application.batchId || '') !== String(
            requestedMembers.find((member) => (
              String(member.firingUnitId) === String(application.firingUnitId)
              && String(member.firingPointId) === String(application.firingPointId)
            ))?.computationSnapshot?.controls?.specialCorrectionBatchId || ''
          )
        ))) {
          throw massFireRequestError(
            'Applied Special Correction pair ไม่ตรงกับ Unit + FP ของ DUAL',
            409,
            'MASS_FIRE_DUAL_SPECIAL_APPLICATION_MISMATCH',
          );
        }
        applications.forEach((application) => {
          assertDualSpecialGunRoster(
            activeUnitById.get(String(application.firingUnitId || '')),
            application.batch?.gunResults || [],
          );
          appliedSpecialByContext.set(
            `${String(application.firingUnitId || '')}:${String(application.firingPointId || '')}`,
            application,
          );
        });
      }
      let targetNumber = firstPresent(mission.targetNumber, mission.cff?.targetNumber);
      if (!targetNumber) targetNumber = await allocateNextTargetNumber(tx, mission.scenarioId);
      const issuedAt = new Date().toISOString();
      const groupId = randomUUID();
      const unitById = new Map(units.map((unit) => [String(unit.id), unit]));
      const pointById = new Map(points.map((point) => [String(point.id), point]));
      const frozenMembers = requestedMembers.map((member, index) => {
        const unit = unitById.get(member.firingUnitId);
        const point = pointById.get(member.firingPointId);
        const application = appliedSpecialByContext.get(`${member.firingUnitId}:${member.firingPointId}`) || null;
        const specialCorrectionFireData = application
          ? buildIssuedSpecialCorrectionFireData(application.batch, application)
          : null;
        const computationSnapshot = specialCorrectionFireData ? {
          ...member.computationSnapshot,
          specialCorrectionFireData,
          controls: {
            ...(member.computationSnapshot?.controls || {}),
            specialCorrectionEnabled: true,
            specialCorrectionBatchId: specialCorrectionFireData.batchId,
            specialCorrectionPairId: specialCorrectionFireData.dualPairId,
          },
        } : member.computationSnapshot;
        return {
          side: index === 0 ? 'LEFT' : 'RIGHT',
          orderIndex: index,
          firingUnitId: unit.id,
          fireStationId: unit.fireStationId,
          callSign: unit.callSign,
          unitName: unit.unitName,
          gunCount: unit.gunCount || 4,
          firingPointId: point.id,
          firingPointName: point.name,
          charge: computationSnapshot.controls.charge,
          computationSnapshot,
          fireOrder: jsonObjectOrNull(member.fireOrder) || {},
        };
      });
      let adjustingContext = null;
      if (isAdjustFireMission(mission)) {
        const requestedElement = String(requestedAdjustingContext?.adjustingElement || '').trim();
        const requestedUnitId = String(requestedAdjustingContext?.firingUnitId || '').trim();
        const requestedPointId = String(requestedAdjustingContext?.firingPointId || '').trim();
        const gunNumber = Number(requestedElement.match(/#?\s*(\d+)/)?.[1]);
        const selectedMember = frozenMembers.find((member) => (
          String(member.firingUnitId) === requestedUnitId
          && String(member.firingPointId) === requestedPointId
        ));
        if (!selectedMember || !Number.isInteger(gunNumber) || gunNumber < 1) {
          throw massFireRequestError(
            'ต้องเลือก Adjusting Element เพียง 1 กระบอกจากสองหน่วยยิง',
            409,
            'MASS_FIRE_ADJUSTING_ELEMENT_REQUIRED'
          );
        }
        const mapping = await tx.gunlineDeviceMapping.findFirst({
          where: {
            scenarioId: mission.scenarioId,
            firingUnitId: selectedMember.firingUnitId,
            gunNumber,
            active: true,
            user: { role: 'GUN', status: 'APPROVED' },
          },
          include: {
            user: { select: { id: true, username: true, displayName: true } },
          },
        });
        if (!mapping) {
          throw massFireRequestError(
            `ปืน #${gunNumber} ของหน่วยที่เลือกยังไม่ได้ match Gun User ที่ใช้งานได้`,
            409,
            'MASS_FIRE_ADJUSTING_GUN_NOT_MATCHED'
          );
        }
        adjustingContext = {
          side: selectedMember.side,
          firingUnitId: selectedMember.firingUnitId,
          firingPointId: selectedMember.firingPointId,
          adjustingElement: `#${gunNumber}`,
          gunNumber,
          gunUserId: mapping.userId,
          gunUserLabel: String(mapping.user?.displayName || mapping.user?.username || '').trim() || `Gun ${gunNumber}`,
        };
      }
      const groupMeta = {
        groupId,
        requestId,
        higherFireStationId: higherStation.id,
        unitToFireName,
        issuedById: req.user.id,
        issuedAt,
        surveyConfirmation: {
          confirmed: true,
          confirmedById: req.user.id,
          confirmedAt: issuedAt,
        },
        adjustingContext,
        members: frozenMembers.map(({ computationSnapshot, fireOrder, ...member }) => member),
      };
      const memberOrders = frozenMembers.map((member, index) => ({
        ...commonFireOrder,
        ...member.fireOrder,
        unitToFire: 'BATTERY',
        unitToFireName,
        targetNumber,
        cffNumber: mission.cffNumber,
        issuedAt,
        adjustingElement: adjustingContext
          && String(adjustingContext.firingUnitId) === String(member.firingUnitId)
          && String(adjustingContext.firingPointId) === String(member.firingPointId)
          ? adjustingContext.adjustingElement
          : '',
        computationSetup: member.computationSnapshot.controls,
        computationSnapshot: member.computationSnapshot,
        massFire: { ...groupMeta, role: 'MEMBER', orderIndex: index, viewFiringUnitId: member.firingUnitId },
      }));

      for (let index = 0; index < frozenMembers.length; index += 1) {
        const member = frozenMembers[index];
        const order = memberOrders[index];
        const existingSetup = setupByExecution.get(`${member.firingUnitId}:${member.firingPointId}`) || null;
        await tx.missionFiringPointSetup.upsert({
          where: {
            missionId_firingPointId_firingUnitId: {
              missionId: mission.id,
              firingPointId: member.firingPointId,
              firingUnitId: member.firingUnitId,
            },
          },
          create: {
            scenarioId: mission.scenarioId,
            missionId: mission.id,
            firingPointId: member.firingPointId,
            firingUnitId: member.firingUnitId,
            computedData: null,
            computationSnapshot: member.computationSnapshot,
            controls: mergeIssuedFireOrderControls(null, order),
          },
          update: {
            firingUnitId: member.firingUnitId,
            computationSnapshot: member.computationSnapshot,
            controls: mergeIssuedFireOrderControls(existingSetup, order),
          },
        });
        await recordEntityHistory(tx, {
          scenarioId: mission.scenarioId,
          subjectType: 'TGT',
          subjectId: mission.id,
          eventType: 'TARGET_MASS_FIRE_ORDER_ISSUED',
          sourceKey: `mission:${mission.id}:mass:${groupId}:fp:${member.firingPointId}`,
          occurredAt: new Date(issuedAt),
          metadata: {
            target: { id: mission.id, label: targetNumber },
            fp: { id: member.firingPointId, label: member.firingPointName },
            unit: { id: member.firingUnitId, label: member.callSign || member.unitName },
            massFireGroupId: groupId,
          },
        });
      }

      const updatedMission = await tx.fireMission.update({
        where: { id: mission.id },
        data: {
          fireOrder: memberOrders[Math.max(0, frozenMembers.findIndex((member) => (
            adjustingContext
            && String(member.firingUnitId) === String(adjustingContext.firingUnitId)
            && String(member.firingPointId) === String(adjustingContext.firingPointId)
          )))],
          targetNumber,
          status: 'FIRE_ORDER_ISSUED',
        },
        include: missionInclude,
      });
      const summaryFireOrder = {
        ...commonFireOrder,
        unitToFire: 'BATTERY',
        unitToFireName,
        targetNumber,
        cffNumber: mission.cffNumber,
        issuedAt,
        adjustingElement: adjustingContext?.adjustingElement || '',
        massFire: { ...groupMeta, role: 'HIGHER' },
      };
      const sheetDrafts = [
        ...frozenMembers.map((member, index) => ({
          name: `Mass Fire ${targetNumber} · ${member.callSign || member.unitName}`,
          fireOrder: memberOrders[index],
          cellValues: buildMassFireWorksheetCellValues({
            mission,
            targetNumber,
            unitToFireName,
            commonFireOrder: memberOrders[index],
            members: frozenMembers,
            viewRole: 'MEMBER',
            viewFiringUnitId: member.firingUnitId,
          }),
        })),
        {
          name: `Mass Fire ${targetNumber} · ${unitToFireName}`,
          fireOrder: summaryFireOrder,
          cellValues: buildMassFireWorksheetCellValues({
            mission, targetNumber, unitToFireName, commonFireOrder: summaryFireOrder, members: frozenMembers, viewRole: 'HIGHER',
          }),
        },
      ];
      const sheets = [];
      for (const sheet of sheetDrafts) {
        const identity = getFiringSheetIdentity(mission.id, sheet.fireOrder);
        if (!identity) {
          throw massFireRequestError('Firing Sheet ไม่มี Unit/FP context', 409, 'MASS_FIRE_SHEET_CONTEXT_REQUIRED');
        }
        sheets.push(await tx.firingSheet.create({
          data: {
            ...identity,
            name: sheet.name,
            cellValues: sheet.cellValues,
            fireOrder: sheet.fireOrder,
            dtg: issuedAt,
          },
        }));
      }

      const commands = [];
      const staffAlerts = [];
      const gunAlerts = [];
      const memberCommands = [];
      for (let index = 0; index < memberOrders.length; index += 1) {
        const order = memberOrders[index];
        const member = frozenMembers[index];
        const nextCommands = await createGunlineCommandsForMission(tx, mission.id, { fireOrder: order });
        const staffAlert = await createStaffFireOrderAlert(tx, {
          mission: updatedMission,
          firingUnitId: member.firingUnitId,
          firingPointId: member.firingPointId,
          occurredAt: issuedAt,
        });
        const nextGunAlerts = await createGunDeliveryAlerts(tx, {
          mission: updatedMission,
          commands: nextCommands,
          kind: 'FIRE_ORDER',
          shotNumber: 1,
          occurredAt: issuedAt,
        });
        commands.push(...nextCommands);
        staffAlerts.push(staffAlert);
        gunAlerts.push(...nextGunAlerts);
        memberCommands.push({ member, commands: nextCommands });
      }
      return { mission: updatedMission, groupId, sheets, commands, staffAlerts, gunAlerts, memberCommands, replayed: false };
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({
        error: error.message,
        code: error.code,
        ...(error.details || {}),
      });
    }
    if (error.code === 'P2034') {
      return res.status(409).json({ error: 'Mass Fire ถูกเปลี่ยนพร้อมกัน กรุณาลองใหม่', code: 'MASS_FIRE_CONFLICT' });
    }
    console.error('issue mass fire order failed', error);
    return res.status(400).json({ error: 'ออก Mass Fire ไม่ได้' });
  }

  if (!result.replayed) {
    req.io.to(result.mission.scenarioId).emit('fireorder:issued', result.mission);
    req.io.to(result.mission.scenarioId).emit('mass-fire-order:issued', {
      missionId: result.mission.id,
      groupId: result.groupId,
      sheetIds: result.sheets.map((sheet) => sheet.id),
    });
    await emitCffAlertRefresh(prisma, req.io, result.mission.id, 'mass-fire-order-issued');
    await Promise.all(result.staffAlerts.filter((item) => item?.changed).map((item) => emitOperationalAlert(req.io, prisma, item.alert)));
    await Promise.all(result.gunAlerts.filter((item) => item?.changed).map((item) => emitOperationalAlert(req.io, prisma, item.alert)));
    for (const item of result.memberCommands) {
      try {
        await emitGunIncomingAlerts(req.io, prisma, {
          mission: result.mission,
          commands: item.commands,
          kind: 'FIRE_ORDER',
          shotNumber: 1,
          sentAt: result.mission.fireOrder?.issuedAt || new Date(),
        });
      } catch (alertError) {
        console.error('emit Gun Mass Fire alert failed', alertError);
      }
    }
    result.commands.forEach((command) => gunlineRoutes.broadcastGunlineCommand(command));
    if (result.commands.length) {
      req.io.to(result.mission.scenarioId).emit('gunline:commands:updated', {
        missionId: result.mission.id,
        commands: result.commands,
      });
    }
  }
  res.json({
    mission: result.mission,
    groupId: result.groupId,
    replayed: result.replayed,
    firingSheets: result.sheets,
  });
});

// Cancel every member of an issued Mass Fire group together.
router.delete('/:id/mass-fire-orders/:groupId', requireRole('ADMIN', 'FDO'), async (req, res) => {
  let result;
  try {
    result = await runSerializableTransactionWithRetry(prisma, async (tx) => {
      const mission = await tx.fireMission.findUnique({
        where: { id: req.params.id },
        include: { firingPointSetups: true, rounds: true, fireEvents: true },
      });
      if (!mission) throw massFireRequestError('Mission not found', 404, 'MISSION_NOT_FOUND');
      const groupId = String(req.params.groupId || '');
      const groupSetups = mission.firingPointSetups.filter((setup) => massFireGroupId(getSetupIssuedFireOrder(setup)) === groupId);
      if (groupSetups.length !== 2) {
        throw massFireRequestError('ไม่พบ Mass Fire ที่ครบสองหน่วย', 404, 'MASS_FIRE_GROUP_NOT_FOUND');
      }
      const higherStationId = getSetupIssuedFireOrder(groupSetups[0])?.massFire?.higherFireStationId;
      if (req.user.role !== 'ADMIN') {
        const station = await tx.fireStation.findUnique({
          where: { id: higherStationId },
          select: { id: true, matchedUserId: true, ownerAssignments: { select: { userId: true } } },
        });
        if (!station || !stationOwnerUserIds(station).includes(String(req.user.id))) {
          throw massFireRequestError('ไม่มีสิทธิ์ยกเลิก Mass Fire กลุ่มนี้', 403, 'MASS_FIRE_FORBIDDEN');
        }
      }
      const contexts = groupSetups.map((setup) => ({
        firingPointId: String(setup.firingPointId),
        firingUnitId: String(setup.firingUnitId || getFireOrderFiringUnitId(getSetupIssuedFireOrder(setup)) || ''),
      }));
      const contextKeys = new Set(contexts.map((context) => `${context.firingUnitId}:${context.firingPointId}`));
      if (contexts.some((context) => !context.firingUnitId || !context.firingPointId) || contextKeys.size !== 2) {
        throw massFireRequestError(
          'ยกเลิก Mass Fire ไม่ได้เพราะข้อมูล Unit/FP ของกลุ่มไม่ครบ',
          409,
          'MASS_FIRE_GROUP_CONTEXT_INVALID',
        );
      }
      const cancellationArtifacts = selectMassFireCancellationArtifacts({
        rounds: mission.rounds,
        fireEvents: mission.fireEvents,
      }, contexts);
      const deletedRoundIds = cancellationArtifacts.rounds.map((round) => round.id);
      const deletedFireEventIds = cancellationArtifacts.fireEvents.map((event) => event.id);
      await tx.gunlineCommand.deleteMany({
        where: {
          missionId: mission.id,
          OR: contexts.map((context) => ({ firingPointId: context.firingPointId, firingUnitId: context.firingUnitId })),
        },
      });
      await tx.operationalAlert.deleteMany({
        where: {
          missionId: mission.id,
          OR: contexts.map((context) => ({ firingPointId: context.firingPointId, firingUnitId: context.firingUnitId })),
        },
      });
      if (deletedFireEventIds.length) {
        await tx.missionFireEvent.deleteMany({ where: { id: { in: deletedFireEventIds } } });
      }
      if (deletedRoundIds.length) {
        await tx.missionRound.deleteMany({ where: { id: { in: deletedRoundIds } } });
      }
      for (const setup of groupSetups) {
        await tx.missionFiringPointSetup.update({
          where: { id: setup.id },
          data: { controls: withoutIssuedFireOrder(setup.controls) },
        });
      }
      const allSheets = await tx.firingSheet.findMany({
        where: { missionId: mission.id },
        select: { id: true, massFireGroupId: true, fireOrder: true },
      });
      const groupSheetIds = allSheets
        .filter((sheet) => String(sheet.massFireGroupId || massFireGroupId(sheet.fireOrder)) === groupId)
        .map((sheet) => sheet.id);
      if (groupSheetIds.length) await tx.firingSheet.deleteMany({ where: { id: { in: groupSheetIds } } });
      const remainingSetups = mission.firingPointSetups.filter((setup) => !groupSetups.some((groupSetup) => groupSetup.id === setup.id));
      const remainingOrder = remainingSetups.map((setup) => getSetupIssuedFireOrder(setup)).find(Boolean) || null;
      const updatedMission = await tx.fireMission.update({
        where: { id: mission.id },
        data: { fireOrder: remainingOrder, status: remainingOrder ? 'FIRE_ORDER_ISSUED' : 'PENDING' },
        include: missionInclude,
      });
      return {
        mission: updatedMission,
        deletedFiringSheetIds: groupSheetIds,
        deletedRoundIds,
        deletedFireEventIds,
        deletedCounts: {
          firingSheets: groupSheetIds.length,
          records: deletedRoundIds.length,
          fireEvents: deletedFireEventIds.length,
        },
        worksheetSyncRequired: deletedRoundIds.length > 0,
        groupId,
      };
    });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message, code: error.code });
    console.error('cancel mass fire order failed', error);
    return res.status(400).json({ error: 'ยกเลิก Mass Fire ไม่ได้' });
  }
  req.io.to(result.mission.scenarioId).emit('mass-fire-order:cancelled', {
    missionId: result.mission.id,
    groupId: result.groupId,
    deletedFiringSheetIds: result.deletedFiringSheetIds,
    deletedRoundIds: result.deletedRoundIds,
    deletedFireEventIds: result.deletedFireEventIds,
    deletedCounts: result.deletedCounts,
    worksheetSyncRequired: result.worksheetSyncRequired,
  });
  result.deletedRoundIds.forEach((roundId) => {
    req.io.to(result.mission.scenarioId).emit('round:deleted', {
      ok: true,
      missionId: result.mission.id,
      roundId,
      deletedRoundId: roundId,
      deletedRoundIds: result.deletedRoundIds,
      deletedFireEventIds: result.deletedFireEventIds,
      massFireGroupId: result.groupId,
      worksheetSyncRequired: result.worksheetSyncRequired,
    });
  });
  req.io.to(result.mission.scenarioId).emit('firing-sheet:updated', {
    scenarioId: result.mission.scenarioId,
    missionId: result.mission.id,
    massFireGroupId: result.groupId,
    deletedFiringSheetIds: result.deletedFiringSheetIds,
    action: 'mass-fire-group-deleted',
  });
  req.io.to(result.mission.scenarioId).emit('gunline:commands:updated', { missionId: result.mission.id, commands: [] });
  req.io.to(result.mission.scenarioId).emit('operational-alerts:refresh', {
    missionId: result.mission.id,
    reason: 'mass-fire-order-cancelled',
  });
  await emitCffAlertRefresh(prisma, req.io, result.mission.id, 'mass-fire-order-cancelled');
  res.json(result);
});

// Issue the first Fire Order or create the next execution for an exact
// Mission + Firing Unit + Firing Point context.
async function issueFireOrderHandler(req, res) {
  const { fireOrder } = req.body;
  if (!fireOrder) return res.status(400).json({ error: 'fireOrder required' });
  const reissue = req.method === 'POST' || req.body?.reissue === true;
  const idempotencyKey = String(req.get('Idempotency-Key') || req.body?.idempotencyKey || '').trim() || null;
  let mission;
  let fireOrderStaffAlert = null;
  let fireOrderCommands = [];
  let fireOrderGunAlerts = [];
  let fireOrderDuplicate = false;
  try {
    const issued = await runSerializableTransactionWithRetry(prisma, async (tx) => {
      const existing = await tx.fireMission.findUnique({
        where: { id: req.params.id },
        include: {
          scenario: true,
          firingPointSetups: true,
        },
      });
      if (!existing) {
        const error = new Error('Mission not found');
        error.status = 404;
        throw error;
      }
      const requestedFiringPointId = getFireOrderFiringPointId(fireOrder);
      const requestedFiringUnitId = getComputationFiringUnitId(fireOrder);
      if (!requestedFiringPointId || !requestedFiringUnitId) {
        const error = new Error('ต้องระบุ Firing Unit และ Firing Point ก่อนออกคำสั่งยิง');
        error.status = 409;
        error.code = 'FIRE_ORDER_EXECUTION_CONTEXT_REQUIRED';
        throw error;
      }
      let resolvedFiringUnitId = requestedFiringUnitId;
      const existingSetup = existing.firingPointSetups.find((setup) => (
        setupMatchesExecution(setup, requestedFiringUnitId, requestedFiringPointId)
      )) || null;
      const setupIssuedFireOrder = getSetupIssuedFireOrder(existingSetup);
      const legacySameExecutionIssued = fireOrderMatchesExecution(
        existing.fireOrder,
        requestedFiringUnitId,
        requestedFiringPointId,
      );
      const priorExecutions = await tx.fireOrderExecution.findMany({
        where: {
          missionId: existing.id,
          firingUnitId: requestedFiringUnitId,
          firingPointId: requestedFiringPointId,
        },
        orderBy: { sequence: 'desc' },
      });
      const latestExecution = priorExecutions[0] || null;
      if (!reissue && (setupIssuedFireOrder || legacySameExecutionIssued || latestExecution)) {
        const error = new Error('CFF นี้ออกคำสั่งยิงแล้ว');
        error.status = 409;
        throw error;
      }
      if (reissue && (!setupIssuedFireOrder || !existingSetup)) {
        throw Object.assign(new Error('ไม่พบ Fire Order เดิมของ Unit/FP ที่เลือก'), {
          status: 409,
          code: 'PREVIOUS_FIRE_ORDER_NOT_FOUND',
        });
      }
      if (reissue && setupIssuedFireOrder?.massFire) {
        throw Object.assign(new Error('การออกคำสั่งยิงใหม่สำหรับ Mass Fire ยังไม่รองรับ'), {
          status: 409,
          code: 'MASS_FIRE_REISSUE_NOT_SUPPORTED',
        });
      }
      if (reissue && req.body?.previousExecutionId && latestExecution
        && String(req.body.previousExecutionId) !== String(latestExecution.id)) {
        throw Object.assign(new Error('Fire Order มี execution ใหม่กว่า กรุณารีเฟรชแล้วลองอีกครั้ง'), {
          status: 409,
          code: 'FIRE_ORDER_EXECUTION_STALE',
        });
      }
      if (idempotencyKey) {
        const duplicateExecution = await tx.fireOrderExecution.findUnique({
          where: { idempotencyKey },
        });
        if (duplicateExecution) {
          if (String(duplicateExecution.missionId) !== String(existing.id)
            || String(duplicateExecution.firingUnitId) !== String(requestedFiringUnitId)
            || String(duplicateExecution.firingPointId) !== String(requestedFiringPointId)) {
            throw Object.assign(new Error('Idempotency key ถูกใช้กับ execution อื่นแล้ว'), {
              status: 409,
              code: 'FIRE_ORDER_IDEMPOTENCY_CONFLICT',
            });
          }
          const duplicateMission = await tx.fireMission.findUnique({
            where: { id: existing.id },
            include: missionInclude,
          });
          return { mission: duplicateMission, staffAlert: null, commands: [], gunAlerts: [], duplicate: true };
        }
      }
      if (reissue) {
        const previousExecution = latestExecution;
        const contextRounds = await tx.missionRound.findMany({
          where: {
            missionId: existing.id,
            firingUnitId: requestedFiringUnitId,
            firingPointId: requestedFiringPointId,
            ...(previousExecution ? {
              OR: [
                { executionId: previousExecution.id },
                ...(previousExecution.sequence === 1 ? [{ executionId: null }] : []),
              ],
            } : {}),
          },
        });
        const previousEnded = previousExecution?.status === 'END_OF_MISSION'
          || contextRounds.some(isEndOfMissionRound);
        if (!previousEnded) {
          throw Object.assign(new Error('ต้องจบภารกิจของ Fire Order เดิมก่อนออกคำสั่งยิงใหม่'), {
            status: 409,
            code: 'PREVIOUS_FIRE_ORDER_NOT_ENDED',
          });
        }
        if (previousExecution?.status === 'ACTIVE') {
          await tx.fireOrderExecution.update({
            where: { id: previousExecution.id },
            data: { status: 'END_OF_MISSION', endedAt: new Date(), },
          });
        }
      }

      const executionId = randomUUID();
      const executionSequence = (latestExecution?.sequence || 0) + 1;

      let targetNumber = firstPresent(existing.targetNumber, existing.cff?.targetNumber);
      if (!targetNumber) {
        targetNumber = await allocateNextTargetNumber(tx, existing.scenarioId);
      }

      const fireOrderIssuedAt = new Date().toISOString();
      let nextFireOrder = {
        ...fireOrder,
        firingUnitId: requestedFiringUnitId,
        firingPointId: requestedFiringPointId,
        targetNumber,
        issuedAt: fireOrderIssuedAt,
        executionId,
        executionSequence,
        executionLabel: `#${executionSequence}`,
      };

      let persistedSetup = existingSetup;

      {
        const firingPoint = await tx.firingPoint.findUnique({
          where: { id: requestedFiringPointId },
          select: { id: true, scenarioId: true, firingUnitId: true, name: true },
        });
        if (!firingPoint || firingPoint.scenarioId !== existing.scenarioId) {
          const error = new Error('Firing Point ไม่อยู่ใน scenario นี้');
          error.status = 404;
          throw error;
        }
        const firingUnit = await resolveScenarioFiringUnit(
          tx,
          existing.scenarioId,
          requestedFiringUnitId,
        );
        if (!firingUnit) {
          const error = new Error('หน่วยยิงไม่อยู่ใน scenario นี้');
          error.status = 400;
          throw error;
        }
        await assertMissionFiringUnitAllowed(tx, existing, firingUnit.id, req.user);
        resolvedFiringUnitId = firingUnit.id;
        const setupUnitStructure = await tx.firingUnit.findUnique({
          where: { id: firingUnit.id },
          select: {
            activeFiringPointId: true,
            parentFiringUnitId: true,
            platoonUnits: { select: { id: true }, take: 1 },
          },
        });
        if (String(setupUnitStructure?.activeFiringPointId || '') !== String(requestedFiringPointId)) {
          throw Object.assign(new Error('ต้อง Active Firing Point นี้ให้หน่วยยิงก่อนออกคำสั่งยิง'), {
            status: 409,
            code: 'FIRE_ORDER_ACTIVE_FP_REQUIRED',
          });
        }
        if (setupUnitStructure?.parentFiringUnitId || setupUnitStructure?.platoonUnits?.length) {
          nextFireOrder = { ...nextFireOrder, unitToFire: 'BATTERY' };
        }
        persistedSetup = await tx.missionFiringPointSetup.upsert({
          where: {
            missionId_firingPointId_firingUnitId: {
              missionId: existing.id,
              firingPointId: requestedFiringPointId,
              firingUnitId: firingUnit.id,
            },
          },
          create: {
            scenarioId: existing.scenarioId,
            missionId: existing.id,
            firingPointId: requestedFiringPointId,
            firingUnitId: firingUnit.id,
            computedData: null,
            computationSnapshot: fireOrder.computationSnapshot || null,
            controls: mergeIssuedFireOrderControls(null, nextFireOrder),
            isPrecisionRegistration: Boolean(
              fireOrder?.computationSnapshot?.controls?.isPrecisionRegistration
              || fireOrder?.computationSetup?.isPrecisionRegistration
            ),
          },
          update: {
            ...(fireOrder.computationSnapshot ? { computationSnapshot: fireOrder.computationSnapshot } : {}),
            controls: mergeIssuedFireOrderControls(existingSetup, nextFireOrder),
            isPrecisionRegistration: Boolean(
              existingSetup?.isPrecisionRegistration
              || fireOrder?.computationSnapshot?.controls?.isPrecisionRegistration
              || fireOrder?.computationSetup?.isPrecisionRegistration
            ),
          },
        });
        const issuedAt = nextFireOrder.issuedAt ? new Date(nextFireOrder.issuedAt) : new Date();
        await recordEntityHistory(tx, {
          scenarioId: existing.scenarioId, subjectType: 'TGT', subjectId: existing.id,
          eventType: 'TARGET_FIRE_ORDER_ISSUED',
          sourceKey: `mission:${existing.id}:fp:${requestedFiringPointId}:issued:${Number.isNaN(issuedAt.getTime()) ? Date.now() : issuedAt.toISOString()}`,
          occurredAt: Number.isNaN(issuedAt.getTime()) ? new Date() : issuedAt,
          metadata: { target: { id: existing.id, label: targetNumber }, fp: compactEntity(firingPoint), unit: compactEntity(firingUnit) },
        });
      }

      const issuedUnitStructure = resolvedFiringUnitId
        ? await tx.firingUnit.findUnique({
            where: { id: resolvedFiringUnitId },
            select: { parentFiringUnitId: true, platoonUnits: { select: { id: true }, take: 1 } },
          })
        : null;
      if (issuedUnitStructure?.parentFiringUnitId || issuedUnitStructure?.platoonUnits?.length) {
        nextFireOrder = { ...nextFireOrder, unitToFire: 'BATTERY' };
      }

      const execution = await tx.fireOrderExecution.create({
        data: {
          id: executionId,
          scenarioId: existing.scenarioId,
          missionId: existing.id,
          setupId: persistedSetup.id,
          firingUnitId: resolvedFiringUnitId,
          firingPointId: requestedFiringPointId,
          sequence: executionSequence,
          status: 'ACTIVE',
          fireOrder: nextFireOrder,
          issuedById: req.user?.id || null,
          idempotencyKey,
          issuedAt: new Date(fireOrderIssuedAt),
        },
      });
      await tx.missionFiringPointSetup.update({
        where: { id: persistedSetup.id },
        data: {
          activeFireOrderExecutionId: execution.id,
          latestFireOrderExecutionId: execution.id,
          controls: mergeIssuedFireOrderControls(persistedSetup, nextFireOrder),
        },
      });

      const updatedMission = await tx.fireMission.update({
        where: { id: req.params.id },
        data: {
          fireOrder: nextFireOrder,
          targetNumber,
          status: 'FIRE_ORDER_ISSUED',
        },
        include: missionInclude,
      });
      const sheetIdentity = getFiringSheetIdentity(existing.id, nextFireOrder);
      if (!sheetIdentity) {
        const error = new Error('ไม่สามารถสร้าง Firing Sheet โดยไม่มี Unit/FP context');
        error.status = 409;
        error.code = 'FIRING_SHEET_CONTEXT_REQUIRED';
        throw error;
      }
      await tx.firingSheet.upsert({
        where: {
          missionId_contextKey: {
            missionId: existing.id,
            contextKey: sheetIdentity.contextKey,
          },
        },
        create: {
          ...sheetIdentity,
          executionId: execution.id,
          name: `Firing Sheet ${targetNumber} #${executionSequence}`,
          cellValues: {},
          fireOrder: nextFireOrder,
          dtg: fireOrderIssuedAt,
        },
        update: {
          executionId: execution.id,
          name: `Firing Sheet ${targetNumber} #${executionSequence}`,
          fireOrder: nextFireOrder,
          dtg: fireOrderIssuedAt,
        },
      });
      const issuedAt = nextFireOrder.issuedAt || new Date();
      const staffAlert = await createStaffFireOrderAlert(tx, {
        mission: updatedMission,
        firingUnitId: resolvedFiringUnitId,
        firingPointId: requestedFiringPointId,
        occurredAt: issuedAt,
      });
      const commands = await createGunlineCommandsForMission(tx, updatedMission.id, {
        fireOrder: nextFireOrder,
        executionId: execution.id,
      });
      const gunAlerts = await createGunDeliveryAlerts(tx, {
        mission: updatedMission,
        commands,
        kind: 'FIRE_ORDER',
        shotNumber: 1,
        occurredAt: issuedAt,
      });
      return { mission: updatedMission, staffAlert, commands, gunAlerts, execution, duplicate: false };
    });
    mission = issued.mission;
    fireOrderStaffAlert = issued.staffAlert;
    fireOrderCommands = issued.commands;
    fireOrderGunAlerts = issued.gunAlerts;
    fireOrderDuplicate = issued.duplicate === true;
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({
        error: error.message,
        code: error.code,
        ...(error.details || {}),
      });
    }
    if (error.code === 'P2034') {
      return res.status(409).json({
        error: 'มีผู้ใช้ออกหมายเลขพร้อมกัน กรุณาลองใหม่',
        code: 'MISSION_NUMBER_CONFLICT',
      });
    }
    console.error('issue fire order failed', error);
    return res.status(400).json({ error: 'ออกคำสั่งยิงไม่ได้' });
  }

  if (fireOrderDuplicate) return res.json(mission);

  req.io.to(mission.scenarioId).emit('fireorder:issued', mission);
  await emitCffAlertRefresh(prisma, req.io, mission.id, 'fire-order-issued');
  const occurredAt = mission.fireOrder?.issuedAt || new Date();
  if (fireOrderStaffAlert?.changed) {
    await emitOperationalAlert(req.io, prisma, fireOrderStaffAlert.alert);
  }
  await Promise.all(fireOrderGunAlerts
    .filter((item) => item.changed)
    .map((item) => emitOperationalAlert(req.io, prisma, item.alert)));
  try {
    await emitGunIncomingAlerts(req.io, prisma, {
      mission,
      commands: fireOrderCommands,
      kind: 'FIRE_ORDER',
      shotNumber: 1,
      sentAt: occurredAt,
    });
  } catch (alertError) {
    console.error('emit Gun Fire Order alert failed', alertError);
  }
  fireOrderCommands.forEach((command) => gunlineRoutes.broadcastGunlineCommand(command));
  if (fireOrderCommands.length) {
    req.io.to(mission.scenarioId).emit('gunline:commands:updated', {
      missionId: mission.id,
      commands: fireOrderCommands,
    });
  }
  res.json(mission);
}

router.put('/:id/fire-order', requireRole('ADMIN', 'FDO', 'COMPUTER'), issueFireOrderHandler);
router.post('/:id/fire-order-executions', requireRole('ADMIN', 'FDO', 'COMPUTER'), issueFireOrderHandler);

router.delete('/:id/fire-order', requireRole('ADMIN', 'FDO', 'COMPUTER'), async (req, res) => {
  const existing = await prisma.fireMission.findUnique({
    where: { id: req.params.id },
    select: {
      id: true,
      scenarioId: true,
      destinationFireStationId: true,
      status: true,
      computedData: true,
      fireOrder: true,
      firingPointSetups: true,
    },
  });
  if (!existing) return res.status(404).json({ error: 'Mission not found' });

  const explicitFiringPointId = firstPresent(
    req.query?.firingPointId,
    req.body?.firingPointId
  );
  const requestedFiringPointId = firstPresent(
    explicitFiringPointId,
    getFireOrderFiringPointId(existing.fireOrder),
    existing.fireOrder?.computationSnapshot?.controls?.firingPointId,
    existing.fireOrder?.computationSetup?.firingPointId,
    existing.computedData?.config?.firingPointId
  );
  const targetFiringPointId = requestedFiringPointId ? String(requestedFiringPointId) : '';
  const explicitFiringUnitId = firstPresent(
    req.query?.firingUnitId,
    req.body?.firingUnitId
  );
  const currentOrderFiringUnitId = !explicitFiringPointId
    && fireOrderMatchesFiringPoint(existing.fireOrder, targetFiringPointId)
      ? getFireOrderFiringUnitId(existing.fireOrder)
      : '';
  const pointSetups = existing.firingPointSetups.filter((setup) => (
    String(setup.firingPointId || '') === targetFiringPointId
  ));
  const canonicalPointSetups = pointSetups.filter((setup) => String(setup.firingUnitId || '').trim());
  const targetFiringUnitId = String(
    explicitFiringUnitId
    || currentOrderFiringUnitId
    || (canonicalPointSetups.length === 1 ? canonicalPointSetups[0].firingUnitId : '')
    || ''
  );
  if (!targetFiringPointId || !targetFiringUnitId) {
    return res.status(409).json({
      error: canonicalPointSetups.length > 1
        ? 'ต้องระบุ Firing Unit เพราะ Firing Point นี้ถูกใช้โดยหลายหน่วยยิง'
        : 'ต้องระบุ Firing Unit และ Firing Point ที่ต้องการยกเลิก',
      code: canonicalPointSetups.length > 1
        ? 'FIRE_ORDER_EXECUTION_AMBIGUOUS'
        : 'FIRE_ORDER_EXECUTION_CONTEXT_REQUIRED',
    });
  }
  const requestedSetup = pointSetups.find((setup) => (
    setupMatchesExecution(setup, targetFiringUnitId, targetFiringPointId)
  )) || null;
  const requestedSetupOrder = getSetupIssuedFireOrder(requestedSetup);
  const requestedOrder = requestedSetupOrder
    || (fireOrderMatchesExecution(existing.fireOrder, targetFiringUnitId, targetFiringPointId)
      ? existing.fireOrder
      : null);
  if (!requestedOrder) {
    return res.status(404).json({
      error: 'ไม่พบ Fire Order ของ Unit + FP ที่ระบุ',
      code: 'FIRE_ORDER_EXECUTION_NOT_FOUND',
    });
  }
  const requestedMassFireGroupId = massFireGroupId(requestedOrder);
  if (requestedMassFireGroupId) {
    return res.status(409).json({
      error: 'คำสั่งนี้เป็น Mass Fire ต้องยกเลิกทั้ง 2 หน่วยพร้อมกัน',
      code: 'MASS_FIRE_GROUP_CANCEL_REQUIRED',
      groupId: requestedMassFireGroupId,
      unitToFireName: requestedOrder?.massFire?.unitToFireName || '',
    });
  }
  try {
    await assertMissionFiringUnitAllowed(prisma, existing, targetFiringUnitId, req.user);
  } catch (error) {
    return res.status(error.status || 403).json({ error: error.message, code: error.code });
  }
  let deletedFiringPointIds = [];
  let deletedSheetIds = [];
  let deletedSetupIds = [];
  let deletedRoundIds = [];
  let deletedFireEventIds = [];
  let deletedGunEvidenceDispatchIds = [];
  let deletedMetRecordIds = [];
  let skippedMetRecordIds = [];
  let orphanCandidates = [];
  let deletedCounts = emptyDeletedCounts();
  let warnings = [];

  let mission;
  try {
    mission = await prisma.$transaction(async (tx) => {
    const targetSetup = targetFiringPointId
      ? await tx.missionFiringPointSetup.findUnique({
          where: {
            missionId_firingPointId_firingUnitId: {
              missionId: req.params.id,
              firingPointId: targetFiringPointId,
              firingUnitId: targetFiringUnitId,
            },
          },
        })
      : null;
    res.locals.unitActivity = {
      scenarioId: existing.scenarioId,
      missionId: existing.id,
      firingPointId: targetFiringPointId || null,
      unitIds: targetFiringUnitId ? [targetFiringUnitId] : [],
    };
    if (targetSetup) {
      const [historyPoint, historyUnit] = await Promise.all([
        tx.firingPoint.findUnique({ where: { id: targetSetup.firingPointId } }),
        targetSetup.firingUnitId ? tx.firingUnit.findUnique({ where: { id: targetSetup.firingUnitId } }) : null,
      ]);
      await recordEntityHistory(tx, {
        scenarioId: existing.scenarioId, subjectType: 'TGT', subjectId: existing.id,
        eventType: 'TARGET_FIRE_ORDER_CANCELLED',
        metadata: {
          target: { id: existing.id, label: existing.fireOrder?.targetNumber || existing.id },
          fp: compactEntity(historyPoint), unit: compactEntity(historyUnit),
        },
      });
    }
    const allMetRecords = await tx.metCorrectionRecord.findMany({
      where: { scenarioId: existing.scenarioId },
    });
    const allSetups = await tx.missionFiringPointSetup.findMany({
      where: { scenarioId: existing.scenarioId },
    });
    const allMissions = await tx.fireMission.findMany({
      where: { scenarioId: existing.scenarioId },
      select: { id: true, fireOrder: true, computedData: true },
    });
    const missionSheets = await tx.firingSheet.findMany({
      where: { missionId: req.params.id },
      select: {
        id: true,
        name: true,
        fireOrder: true,
        firingPointId: true,
        firingUnitId: true,
        contextKey: true,
      },
    });
    const hasTargetRoundContext = Boolean(targetFiringPointId && targetFiringUnitId);
    const missionRounds = hasTargetRoundContext
      ? await tx.missionRound.findMany({
          where: {
            missionId: req.params.id,
            firingPointId: targetFiringPointId,
            firingUnitId: targetFiringUnitId,
          },
          select: { id: true },
        })
      : [];
    const missionFireEvents = hasTargetRoundContext
      ? await tx.missionFireEvent.findMany({
          where: {
            missionId: req.params.id,
            firingPointId: targetFiringPointId,
            firingUnitId: targetFiringUnitId,
          },
          select: { id: true },
        })
      : [];
    const gunEvidenceDispatches = hasTargetRoundContext
      ? await tx.missionRoundGunDispatch.findMany({
          where: {
            missionId: req.params.id,
            firingPointId: targetFiringPointId,
            firingUnitId: targetFiringUnitId,
          },
          select: { id: true },
        })
      : [];
    if (missionRounds.length || missionFireEvents.length) {
      const error = new Error('ยกเลิก Fire Order ไม่ได้เพราะมีประวัติการยิงแล้ว ให้จบภารกิจตาม workflow');
      error.status = 409;
      error.code = 'FIRE_ORDER_HISTORY_EXISTS';
      throw error;
    }
    const recordById = new Map(allMetRecords.map((record) => [String(record.id), record]));
    const candidateIds = new Set();
    const candidateReasons = new Map();
    const addCandidate = (id, reason = 'met') => {
      if (!id) return;
      const key = String(id);
      candidateIds.add(key);
      candidateReasons.set(key, reason);
      const sourceConcurrentId = getMetRecordSourceConcurrentId(recordById.get(key));
      if (sourceConcurrentId) {
        candidateIds.add(String(sourceConcurrentId));
        candidateReasons.set(String(sourceConcurrentId), `${reason}:source-concurrent`);
      }
    };

    [
      targetSetup?.computedData?.config?.metCorrectionId,
      targetSetup?.controls?.metCorrectionId,
      targetSetup?.computationSnapshot?.controls?.metCorrectionId,
    ].forEach((id) => addCandidate(id, 'primary'));
    collectMetIdFromSnapshot(targetSetup?.computationSnapshot, candidateIds);
    if (targetSetup?.computationSnapshot?.correction?.id) {
      candidateReasons.set(String(targetSetup.computationSnapshot.correction.id), 'primary');
    }
    if (
      targetFiringPointId
      && String(existing.fireOrder?.computationSnapshot?.controls?.firingPointId || '') === targetFiringPointId
    ) {
      collectMetIdFromSnapshot(existing.fireOrder?.computationSnapshot, candidateIds);
      if (existing.fireOrder?.computationSnapshot?.correction?.id) {
        candidateReasons.set(String(existing.fireOrder.computationSnapshot.correction.id), 'primary');
      }
    }
    [...candidateIds].forEach((id) => {
      const sourceConcurrentId = getMetRecordSourceConcurrentId(recordById.get(id));
      if (sourceConcurrentId) {
        candidateIds.add(String(sourceConcurrentId));
        candidateReasons.set(String(sourceConcurrentId), `${candidateReasons.get(id) || 'primary'}:source-concurrent`);
      }
    });

    const specialSeedRecords = allMetRecords.filter((record) => specialOwnerMatches(record, req.params.id, targetFiringPointId));
    const specialBatchIds = new Set(specialSeedRecords.map((record) => record.computeMeta?.specialCorrection?.batchId).filter(Boolean));
    allMetRecords.forEach((record) => {
      if (!String(record?.mode || '').startsWith('special-')) return;
      const sc = record.computeMeta?.specialCorrection || {};
      if (String(sc.missionId || '') !== String(req.params.id)) return;
      if (specialBatchIds.has(sc.batchId) && String(sc.firingPointId || '') === targetFiringPointId) {
        candidateIds.add(String(record.id));
        candidateReasons.set(String(record.id), 'special');
      } else if (!sc.firingPointId && sc.batchId && String(sc.missionId || '') === String(req.params.id)) {
        addOrphanCandidate(orphanCandidates, {
          type: 'metCorrectionRecord',
          id: record.id,
          label: record.regLabel || record.id,
          reason: 'special-owner-unclear',
        });
        warnings.push(`ไม่ลบ Special record ${record.regLabel || record.id}: ไม่พบ firingPointId owner`);
      }
    });

    const candidateIdSet = new Set([...candidateIds].filter((id) => recordById.has(id)));
    const isShared = (recordId, deleteScopeIds) => {
      for (const setup of allSetups) {
        const isTargetSetup = String(setup.missionId) === String(req.params.id)
          && setupMatchesExecution(setup, targetFiringUnitId, targetFiringPointId);
        if (isTargetSetup) continue;
        if (jsonReferencesId(setup.computedData, recordId) || jsonReferencesId(setup.computationSnapshot, recordId) || jsonReferencesId(setup.controls, recordId)) {
          return true;
        }
      }
      for (const mission of allMissions) {
        if (String(mission.id) === String(req.params.id)) continue;
        if (jsonReferencesId(mission.fireOrder, recordId) || jsonReferencesId(mission.computedData, recordId)) {
          return true;
        }
      }
      for (const record of allMetRecords) {
        if (String(record.id) === String(recordId) || deleteScopeIds.has(String(record.id))) continue;
        if (jsonReferencesId(record.computeMeta, recordId) || jsonReferencesId(record.computeResult, recordId)) {
          return true;
        }
      }
      return false;
    };

    const ownerEligibleIds = new Set();
    for (const id of candidateIdSet) {
      const record = recordById.get(id);
      const reason = candidateReasons.get(id) || 'met';
      const ownerMatch = metRecordOwnerMatches(record, req.params.id, targetFiringPointId);
      if (reason === 'special' && !specialOwnerMatches(record, req.params.id, targetFiringPointId)) {
        skippedMetRecordIds.push(id);
        addOrphanCandidate(orphanCandidates, {
          type: 'metCorrectionRecord',
          id,
          label: record.regLabel || id,
          reason: 'special-owner-mismatch',
        });
        warnings.push(`ไม่ลบ ${record.regLabel || id}: Special owner ไม่ตรง Active FP`);
        continue;
      }
      if (ownerMatch === false) {
        skippedMetRecordIds.push(id);
        addOrphanCandidate(orphanCandidates, {
          type: 'metCorrectionRecord',
          id,
          label: record.regLabel || id,
          reason: 'owner-mismatch',
        });
        warnings.push(`ไม่ลบ ${record.regLabel || id}: owner ไม่ตรง Active FP`);
        continue;
      }
      ownerEligibleIds.add(id);
    }
    const finalDeleteMetIdSet = new Set(ownerEligibleIds);
    let sharedCheckChanged = true;
    while (sharedCheckChanged) {
      sharedCheckChanged = false;
      for (const id of [...finalDeleteMetIdSet]) {
        const record = recordById.get(id);
        if (isShared(id, finalDeleteMetIdSet)) {
          finalDeleteMetIdSet.delete(id);
          skippedMetRecordIds.push(id);
          addOrphanCandidate(orphanCandidates, {
            type: 'metCorrectionRecord',
            id,
            label: record?.regLabel || id,
            reason: 'shared',
          });
          warnings.push(`ไม่ลบ ${record?.regLabel || id}: record ถูกใช้ร่วมกับ CFF/FP อื่น`);
          sharedCheckChanged = true;
        }
      }
    }
    const finalDeleteMetIds = [...finalDeleteMetIdSet];

    const deletedSpecialBatchIds = new Set(finalDeleteMetIds
      .map((id) => recordById.get(id)?.computeMeta?.specialCorrection?.batchId)
      .filter(Boolean));
    const sheetBelongsToTargetExecution = (sheet) => {
      const relationalPointId = String(sheet.firingPointId || '');
      const relationalUnitId = String(sheet.firingUnitId || '');
      if (relationalPointId || relationalUnitId) {
        return relationalPointId === targetFiringPointId
          && relationalUnitId === targetFiringUnitId;
      }
      return fireOrderMatchesExecution(sheet.fireOrder, targetFiringUnitId, targetFiringPointId);
    };
    const sheetIdsToDelete = missionSheets
      .filter((sheet) => {
        if (!sheetBelongsToTargetExecution(sheet)) return false;
        const sc = sheet.fireOrder?.specialCorrection || null;
        if (!sc) return true;
        if (String(sc.missionId || '') !== String(req.params.id)) return false;
        if (targetFiringPointId && String(sc.firingPointId || '') === targetFiringPointId) return true;
        if (sc.batchId && deletedSpecialBatchIds.has(sc.batchId) && String(sc.firingPointId || '') === targetFiringPointId) return true;
        if (!sc.firingPointId) {
          addOrphanCandidate(orphanCandidates, {
            type: 'firingSheet',
            id: sheet.id,
            label: sheet.name || sheet.id,
            reason: 'special-owner-unclear',
          });
          warnings.push(`ไม่ลบ Special sheet ${sheet.name || sheet.id}: ไม่พบ firingPointId owner`);
        }
        return false;
      })
      .map((sheet) => sheet.id);
    deletedSheetIds = sheetIdsToDelete;

    if (sheetIdsToDelete.length) {
      await tx.firingSheet.deleteMany({ where: { id: { in: sheetIdsToDelete } } });
    }
    if (targetSetup) {
      await tx.missionFiringPointSetup.delete({
        where: { id: targetSetup.id },
      });
      deletedFiringPointIds = [targetFiringPointId];
      deletedSetupIds = [targetSetup.id];
    } else if (targetFiringPointId) {
      warnings.push('ไม่พบ Fire Mission Processing setup ของ Active FP');
    } else {
      warnings.push('ไม่ได้ระบุ Active FP จึงไม่ลบ Fire Mission Processing setup');
    }
    if (finalDeleteMetIds.length) {
      await tx.metCorrectionRecord.deleteMany({ where: { id: { in: finalDeleteMetIds } } });
      deletedMetRecordIds = finalDeleteMetIds;
    }
    await tx.gunlineCommand.deleteMany({
      where: {
        missionId: req.params.id,
        firingPointId: targetFiringPointId,
        firingUnitId: targetFiringUnitId,
      },
    });
    await tx.operationalAlert.deleteMany({
      where: {
        missionId: req.params.id,
        firingPointId: targetFiringPointId,
        firingUnitId: targetFiringUnitId,
      },
    });
    if (gunEvidenceDispatches.length) {
      deletedGunEvidenceDispatchIds = gunEvidenceDispatches.map((dispatch) => dispatch.id);
      await tx.missionRoundGunDispatch.deleteMany({ where: { id: { in: deletedGunEvidenceDispatchIds } } });
    }
    deletedCounts = {
      ...deletedCounts,
      firingSheets: sheetIdsToDelete.length,
      missionFiringPointSetups: deletedSetupIds.length,
      metCorrectionRecords: finalDeleteMetIds.length,
      missionFireEvents: deletedFireEventIds.length,
      missionRoundGunDispatches: deletedGunEvidenceDispatchIds.length,
    };

    const remainingIssuedFireOrders = allSetups
      .filter((setup) => (
        String(setup.missionId) === String(req.params.id)
        && !setupMatchesExecution(setup, targetFiringUnitId, targetFiringPointId)
      ))
      .sort((a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime())
      .map(getSetupIssuedFireOrder)
      .filter(Boolean);
    const currentFireOrderPointId = getFireOrderFiringPointId(existing.fireOrder);
    const shouldReplaceCurrentFireOrder = fireOrderMatchesExecution(
      existing.fireOrder,
      targetFiringUnitId,
      targetFiringPointId,
    ) || (!currentFireOrderPointId && Boolean(targetFiringPointId));
    const nextFireOrder = shouldReplaceCurrentFireOrder
      ? remainingIssuedFireOrders[0] || null
      : existing.fireOrder || null;
    deletedCounts.rounds = 0;

    return tx.fireMission.update({
      where: { id: req.params.id },
      data: {
        fireOrder: nextFireOrder,
        status: nextFireOrder
          ? existing.status === 'END_OF_MISSION' ? existing.status : 'FIRE_ORDER_ISSUED'
          : existing.status === 'FIRE_ORDER_ISSUED' ? 'PENDING' : existing.status,
        computedData: clearComputedFiringPoint(existing.computedData, targetFiringPointId),
      },
      include: missionInclude,
    });
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ error: error.message, code: error.code });
    }
    throw error;
  }

  deletedSheetIds = [...new Set(deletedSheetIds)];
  deletedSetupIds = [...new Set(deletedSetupIds)];
  deletedRoundIds = [...new Set(deletedRoundIds)];
  deletedFireEventIds = [...new Set(deletedFireEventIds)];
  deletedGunEvidenceDispatchIds = [...new Set(deletedGunEvidenceDispatchIds)];
  deletedMetRecordIds = [...new Set(deletedMetRecordIds)];
  skippedMetRecordIds = [...new Set(skippedMetRecordIds)];
  warnings = [...new Set(warnings)];

  const payload = {
    ...mission,
    deletedCounts,
    deletedFiringPointIds,
    deletedRoundIds,
    deletedFireEventIds,
    deletedGunEvidenceDispatchIds,
    deletedSheetIds,
    deletedSetupIds,
    deletedMetRecordIds,
    skippedMetRecordIds,
    skippedIds: buildSkippedIds(skippedMetRecordIds),
    orphanCandidates,
    warnings,
    worksheetSyncRequired: deletedRoundIds.length > 0,
  };
  deletedMetRecordIds.forEach((id) => {
    req.io.to(mission.scenarioId).emit('met:record:deleted', { id });
  });
  deletedRoundIds.forEach((id) => {
    req.io.to(mission.scenarioId).emit('round:deleted', {
      ok: true,
      missionId: mission.id,
      roundId: id,
      deletedRoundId: id,
      worksheetSyncRequired: true,
    });
  });
  req.io.to(mission.scenarioId).emit('fireorder:deleted', payload);
  req.io.to(mission.scenarioId).emit('chart:update', {
    action: 'fireorder_deleted',
    missionId: mission.id,
    deletedFiringPointIds,
    deletedRoundIds,
    deletedMetRecordIds,
    skippedMetRecordIds,
    warnings,
  });
  res.json(payload);
});

// Save mission setup / computed data
router.put('/:id/computed', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  const { computedData } = req.body;
  const mission = await prisma.fireMission.findUnique({
    where: { id: req.params.id },
    include: { firingPointSetups: true },
  });
  if (!mission) return res.status(404).json({ error: 'Mission not found' });
  let requestedContext = normalizeMissionRoundContext(req.body || {});
  if (!hasMissionRoundContext(requestedContext)) {
    const matchingSetups = mission.firingPointSetups.filter((setup) => (
      hasMissionRoundContext(setup) && sameJsonValue(setup.computedData, computedData)
    ));
    if (matchingSetups.length === 1) requestedContext = normalizeMissionRoundContext(matchingSetups[0]);
  }
  let resolved;
  try {
    resolved = await assertOperationalExecutionAuthority(
      prisma,
      mission,
      requestedContext,
      req.user,
      { requireIssued: false },
    );
  } catch (error) {
    return res.status(error.status || 403).json({ error: error.message, code: error.code });
  }
  const setup = await prisma.missionFiringPointSetup.update({
    where: { id: resolved.setup.id },
    data: { computedData: computedData && typeof computedData === 'object' ? computedData : null },
  });

  req.io.to(mission.scenarioId).emit('computation:done', {
    missionId: mission.id,
    firingUnitId: resolved.context.firingUnitId,
    firingPointId: resolved.context.firingPointId,
    computedData: setup.computedData,
  });
  res.json({
    ...mission,
    computedData: setup.computedData,
    computationContext: resolved.context,
  });
});

router.get('/:id/special-corrections/dual-pairs', async (req, res) => {
  try {
    const access = await ensureObserverMissionScenarioAccess(prisma, req, res, req.params.id);
    if (!access.allowed) return;
    const mission = await prisma.fireMission.findUnique({
      where: { id: req.params.id },
      select: { id: true, scenarioId: true },
    });
    if (!mission) return res.status(404).json({ error: 'Mission not found' });
    const requested = [
      {
        side: 'LEFT',
        firingUnitId: String(req.query.leftFiringUnitId || ''),
        firingPointId: String(req.query.leftFiringPointId || ''),
      },
      {
        side: 'RIGHT',
        firingUnitId: String(req.query.rightFiringUnitId || ''),
        firingPointId: String(req.query.rightFiringPointId || ''),
      },
    ];
    if (requested.some((member) => !member.firingUnitId || !member.firingPointId)) {
      throw dualSpecialRequestError(
        'ต้องระบุ Unit และ FP ของ LEFT/RIGHT ให้ครบ',
        400,
        'DUAL_SPECIAL_CORRECTION_CONTEXT_REQUIRED',
      );
    }
    const batches = await prisma.specialCorrectionBatch.findMany({
      where: {
        missionId: mission.id,
        dualPairId: { not: null },
        OR: requested.map((member) => ({
          dualWorkspaceSide: member.side,
          firingUnitId: member.firingUnitId,
          firingPointId: member.firingPointId,
        })),
      },
      include: specialCorrectionBatchInclude,
      orderBy: { savedAt: 'desc' },
    });
    const grouped = new Map();
    batches.forEach((batch) => {
      const pairId = String(batch.dualPairId || '');
      if (!pairId) return;
      if (!grouped.has(pairId)) grouped.set(pairId, []);
      grouped.get(pairId).push(batch);
    });
    const candidates = [...grouped.entries()]
      .filter(([, pairBatches]) => (
        pairBatches.length === 2
        && requested.every((member) => pairBatches.some((batch) => (
          batch.dualWorkspaceSide === member.side
          && String(batch.firingUnitId || '') === member.firingUnitId
          && String(batch.firingPointId || '') === member.firingPointId
        )))
      ))
      .map(([pairId, pairBatches]) => serializeDualSpecialPair(pairId, pairBatches))
      .sort((left, right) => new Date(right.savedAt || 0) - new Date(left.savedAt || 0));
    const applications = await prisma.specialCorrectionApplication.findMany({
      where: {
        missionId: mission.id,
        OR: requested.map((member) => ({
          firingUnitId: member.firingUnitId,
          firingPointId: member.firingPointId,
        })),
      },
      include: { batch: { include: specialCorrectionBatchInclude } },
    });
    const appliedPairId = applications.length === 2
      && applications.every((application) => application.batch?.dualPairId)
      && String(applications[0].batch.dualPairId) === String(applications[1].batch.dualPairId)
      ? String(applications[0].batch.dualPairId)
      : '';
    const applied = appliedPairId
      ? serializeDualSpecialPair(appliedPairId, applications.map((application) => application.batch))
      : null;
    res.json({ candidates, applied });
  } catch (error) {
    console.error('dual special correction list failed', error);
    res.status(error.status || 500).json({
      error: error.status ? error.message : 'โหลด DUAL Special Correction ไม่สำเร็จ',
      code: error.code,
    });
  }
});

router.post('/:id/special-corrections/dual-pairs', requireRole('ADMIN', 'FDO'), async (req, res) => {
  try {
    const mission = await prisma.fireMission.findUnique({
      where: { id: req.params.id },
      select: { id: true, scenarioId: true, destinationFireStationId: true },
    });
    if (!mission) return res.status(404).json({ error: 'Mission not found' });
    const pairId = String(req.body?.requestId || '').trim() || randomUUID();
    const shared = jsonObjectOrNull(req.body?.shared) || {};
    const members = Array.isArray(req.body?.members) ? req.body.members : [];
    if (members.length !== 2) {
      throw dualSpecialRequestError('DUAL Special Correction ต้องมีสมาชิก 2 Unit', 400, 'DUAL_SPECIAL_CORRECTION_TWO_MEMBERS_REQUIRED');
    }
    const normalized = members.map((member) => ({
      ...member,
      workspaceSide: normalizeDualWorkspaceSide(member?.workspaceSide || member?.side),
      firingUnitId: String(member?.firingUnitId || member?.batch?.firingUnitId || ''),
      firingPointId: String(member?.firingPointId || member?.batch?.firingPointId || ''),
      batch: jsonObjectOrNull(member?.batch) || {},
      source: jsonObjectOrNull(member?.source) || {},
      gunResults: Array.isArray(member?.gunResults) ? member.gunResults : [],
    }));
    if (new Set(normalized.map((member) => member.workspaceSide)).size !== 2
      || normalized.some((member) => !member.workspaceSide)) {
      throw dualSpecialRequestError('ต้องระบุ workspaceSide LEFT และ RIGHT อย่างละหนึ่ง', 400, 'DUAL_SPECIAL_CORRECTION_SIDE_REQUIRED');
    }
    if (new Set(normalized.map((member) => member.firingUnitId)).size !== 2) {
      throw dualSpecialRequestError('ต้องเลือก Firing Unit ต่างกัน 2 หน่วย', 409, 'DUAL_SPECIAL_CORRECTION_DISTINCT_UNITS_REQUIRED');
    }
    if (new Set(normalized.map((member) => member.firingPointId)).size !== 2) {
      throw dualSpecialRequestError('ต้องเลือก Firing Point ต่างกัน 2 แห่ง', 409, 'DUAL_SPECIAL_CORRECTION_DISTINCT_POINTS_REQUIRED');
    }
    const existing = await prisma.specialCorrectionBatch.findMany({
      where: { missionId: mission.id, dualPairId: pairId },
      include: specialCorrectionBatchInclude,
    });
    if (existing.length === 2) {
      return res.json({ ...serializeDualSpecialPair(pairId, existing), replayed: true });
    }
    if (existing.length) {
      throw dualSpecialRequestError('พบ DUAL pair ที่บันทึกไม่ครบ', 409, 'DUAL_SPECIAL_CORRECTION_PAIR_INCOMPLETE');
    }
    const contexts = await Promise.all(normalized.map((member) => (
      assertOperationalUnitFpCffAuthority(prisma, mission, member, req.user)
    )));
    const units = await prisma.firingUnit.findMany({
      where: { id: { in: normalized.map((member) => member.firingUnitId) }, scenarioId: mission.scenarioId },
      select: { id: true, callSign: true, unitName: true, gunCount: true, gunMvvs: true },
    });
    if (units.length !== 2) {
      throw dualSpecialRequestError('Firing Unit ไม่อยู่ใน Scenario นี้', 409, 'DUAL_SPECIAL_CORRECTION_CONTEXT_INVALID');
    }
    const unitById = new Map(units.map((unit) => [String(unit.id), unit]));
    normalized.forEach((member) => assertDualSpecialGunRoster(unitById.get(member.firingUnitId), member.gunResults));
    const specialMode = String(shared.specialMode || normalized[0].batch.specialMode || 'converge');
    if (normalized.some((member) => (
      String(member.batch.specialMode || specialMode) !== specialMode
    ))) {
      throw dualSpecialRequestError('Special Mode ของสอง Unit ต้องตรงกัน', 409, 'DUAL_SPECIAL_CORRECTION_MODE_MISMATCH');
    }
    const created = await prisma.$transaction(async (tx) => {
      const rows = [];
      for (let index = 0; index < normalized.length; index += 1) {
        const member = normalized[index];
        rows.push(await createSpecialCorrectionBatchInTransaction(tx, {
          mission,
          context: contexts[index].context,
          batch: {
            ...member.batch,
            specialMode,
            linearInputs: shared.linearInputs || member.batch.linearInputs || null,
            specialSheafInputs: shared.specialSheafInputs || member.batch.specialSheafInputs || null,
            metadata: {
              ...(member.batch.metadata || {}),
              dualPair: {
                pairId,
                workspaceSide: member.workspaceSide,
                plotSide: member.plotSide || null,
                sharedGeometryKey: shared.geometryKey || '',
              },
            },
          },
          source: member.source,
          gunResults: member.gunResults,
          dualPairId: pairId,
          dualWorkspaceSide: member.workspaceSide,
        }));
      }
      return rows;
    });
    req.io.to(mission.scenarioId).emit('special-correction:dual-pair:saved', {
      missionId: mission.id,
      pairId,
    });
    res.status(201).json(serializeDualSpecialPair(pairId, created));
  } catch (error) {
    console.error('dual special correction save failed', error);
    res.status(error.status || 500).json({
      error: error.message || 'บันทึก DUAL Special Correction ไม่สำเร็จ',
      code: error.code,
    });
  }
});

router.put('/:id/special-corrections/dual-pairs/:pairId/apply', requireRole('ADMIN', 'FDO'), async (req, res) => {
  try {
    const mission = await prisma.fireMission.findUnique({
      where: { id: req.params.id },
      select: { id: true, scenarioId: true, destinationFireStationId: true },
    });
    if (!mission) return res.status(404).json({ error: 'Mission not found' });
    const pairId = String(req.params.pairId || '');
    const batches = await prisma.specialCorrectionBatch.findMany({
      where: { missionId: mission.id, dualPairId: pairId },
      include: specialCorrectionBatchInclude,
    });
    if (batches.length !== 2 || new Set(batches.map((batch) => batch.dualWorkspaceSide)).size !== 2) {
      throw dualSpecialRequestError('ไม่พบ DUAL Special Correction pair ที่ครบสองหน่วย', 404, 'DUAL_SPECIAL_CORRECTION_PAIR_NOT_FOUND');
    }
    await Promise.all(batches.map((batch) => assertOperationalUnitFpCffAuthority(prisma, mission, {
      firingUnitId: batch.firingUnitId,
      firingPointId: batch.firingPointId,
    }, req.user)));
    const appliedAt = new Date();
    const applications = await prisma.$transaction(async (tx) => {
      const rows = [];
      for (const batch of batches) {
        const applicationData = {
          scenarioId: mission.scenarioId,
          missionId: mission.id,
          firingPointId: batch.firingPointId,
          firingUnitId: batch.firingUnitId,
          batchId: batch.id,
          appliedAt,
        };
        const application = await tx.specialCorrectionApplication.upsert({
          where: {
            missionId_firingPointId_firingUnitId: {
              missionId: mission.id,
              firingPointId: batch.firingPointId,
              firingUnitId: batch.firingUnitId,
            },
          },
          create: applicationData,
          update: applicationData,
        });
        const setup = await tx.missionFiringPointSetup.findUnique({
          where: {
            missionId_firingPointId_firingUnitId: {
              missionId: mission.id,
              firingPointId: batch.firingPointId,
              firingUnitId: batch.firingUnitId,
            },
          },
        });
        if (setup) {
          const baseComputedData = jsonObjectOrNull(setup.computedData) || {};
          await tx.missionFiringPointSetup.update({
            where: { id: setup.id },
            data: {
              computedData: {
                ...baseComputedData,
                config: {
                  ...(jsonObjectOrNull(baseComputedData.config) || {}),
                  specialCorrectionEnabled: true,
                  specialCorrectionApplied: {
                    batchId: batch.id,
                    dualPairId: pairId,
                    missionId: mission.id,
                    firingPointId: batch.firingPointId,
                    firingUnitId: batch.firingUnitId,
                    specialMode: batch.specialMode,
                    sourceMode: batch.sourceMode,
                    sourceKey: batch.sourceKey,
                    appliedAt: appliedAt.toISOString(),
                  },
                },
              },
            },
          });
        }
        rows.push(application);
      }
      return rows;
    });
    req.io.to(mission.scenarioId).emit('special-correction:dual-pair:applied', {
      missionId: mission.id,
      pairId,
    });
    res.json({
      ...serializeDualSpecialPair(pairId, batches),
      appliedAt: appliedAt.toISOString(),
      applicationIds: applications.map((application) => application.id),
    });
  } catch (error) {
    console.error('dual special correction apply failed', error);
    res.status(error.status || 500).json({
      error: error.message || 'Apply DUAL Special Correction ไม่สำเร็จ',
      code: error.code,
    });
  }
});

router.get('/:id/special-corrections', async (req, res) => {
  try {
    const access = await ensureObserverMissionScenarioAccess(prisma, req, res, req.params.id);
    if (!access.allowed) return;
    const mission = await prisma.fireMission.findUnique({
      where: { id: req.params.id },
      select: { id: true, scenarioId: true },
    });
    if (!mission) return res.status(404).json({ error: 'Mission not found' });

    const requestedContext = normalizeMissionRoundContext(req.query || {});
    const hasPartialContext = Boolean(req.query.firingPointId || req.query.firingUnitId);
    if (hasPartialContext && !hasMissionRoundContext(requestedContext)) {
      throw Object.assign(new Error('ต้องระบุ firingUnitId และ firingPointId พร้อมกัน'), {
        status: 400,
        code: 'SPECIAL_CORRECTION_CONTEXT_REQUIRED',
      });
    }
    const canonicalContext = normalizeUnitFpCffContext(mission, requestedContext);
    const where = {
      missionId: canonicalContext.missionId,
      ...(hasMissionRoundContext(requestedContext) ? {
        firingUnitId: canonicalContext.firingUnitId,
        firingPointId: canonicalContext.firingPointId,
      } : {}),
    };
    if (req.query.specialMode) where.specialMode = String(req.query.specialMode);
    if (req.query.sourceKey) where.sourceKey = String(req.query.sourceKey);
    const batches = await prisma.specialCorrectionBatch.findMany({
      where,
      include: specialCorrectionBatchInclude,
      orderBy: { savedAt: 'desc' },
    });
    const applied = hasMissionRoundContext(requestedContext)
      ? await prisma.specialCorrectionApplication.findUnique({
          where: {
            missionId_firingPointId_firingUnitId: {
              missionId: mission.id,
              firingPointId: requestedContext.firingPointId,
              firingUnitId: requestedContext.firingUnitId,
            },
          },
          include: { batch: { include: specialCorrectionBatchInclude } },
        })
      : null;
    res.json({
      batches: batches.map(serializeSpecialCorrectionBatch),
      applied: applied ? { ...applied, batch: serializeSpecialCorrectionBatch(applied.batch) } : null,
    });
  } catch (error) {
    console.error('special correction list failed', error);
    res.status(error.status || 500).json({
      error: error.status ? error.message : 'โหลด Special Correction ไม่สำเร็จ',
      code: error.code,
    });
  }
});

router.post('/:id/special-corrections/batches', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  try {
    const mission = await prisma.fireMission.findUnique({
      where: { id: req.params.id },
      select: { id: true, scenarioId: true, destinationFireStationId: true },
    });
    if (!mission) return res.status(404).json({ error: 'Mission not found' });

    const {
      batch = {},
      source = {},
      gunResults = [],
    } = req.body || {};
    if (!Array.isArray(gunResults) || !gunResults.length) {
      return res.status(400).json({ error: 'ต้องมี gun results สำหรับ Special Correction' });
    }
    const batchContext = await assertOperationalUnitFpCffAuthority(prisma, mission, {
      firingUnitId: batch.firingUnitId,
      firingPointId: batch.firingPointId,
    }, req.user);
    const sourceMode = normalizeSpecialCorrectionSourceMode(batch.sourceMode || source.sourceMode);
    const metSubtype = normalizeSpecialCorrectionMetSubtype(batch.metSubtype || source.metSubtype);
    const sourceKey = batch.sourceKey || buildSpecialCorrectionSourceKey({
      sourceMode,
      metSubtype,
      registrationCorrectionId: source.registrationCorrectionId || batch.registrationCorrectionId,
      concurrentRecordId: source.concurrentRecordId || batch.concurrentRecordId,
      metMessageId: source.metMessageId || batch.metMessageId,
    });

    const created = await prisma.$transaction(async (tx) => {
      const newBatch = await tx.specialCorrectionBatch.create({
        data: {
          scenarioId: mission.scenarioId,
          missionId: mission.id,
          firingPointId: batchContext.context.firingPointId,
          firingUnitId: batchContext.context.firingUnitId,
          specialMode: batch.specialMode || 'converge',
          sourceMode,
          sourceKey,
          geometryKey: batch.geometryKey || '',
          firingConditions: batch.firingConditions || null,
          linearInputs: batch.linearInputs || null,
          specialSheafInputs: batch.specialSheafInputs || null,
          specialSheafBurstsByGun: batch.specialSheafBurstsByGun || null,
          savedAt: batch.savedAt ? new Date(batch.savedAt) : new Date(),
          metadata: batch.metadata || null,
        },
      });

      if (sourceMode === 'registration') {
        await tx.specialCorrectionRegCorr.create({
          data: {
            batchId: newBatch.id,
            registrationCorrectionId: source.registrationCorrectionId || null,
            factors: source.factors || null,
            sourceIdentity: source.sourceIdentity || null,
            sourceSnapshot: source.sourceSnapshot || null,
          },
        });
      } else if (sourceMode === 'met' && metSubtype === 'metVE') {
        await tx.specialCorrectionMetVeCorr.create({
          data: {
            batchId: newBatch.id,
            metMessageId: source.metMessageId || null,
            metMessageSnapshot: source.metMessageSnapshot || null,
            sourceIdentity: source.sourceIdentity || null,
          },
        });
      } else if (sourceMode === 'met') {
        await tx.specialCorrectionSubsMetCorr.create({
          data: {
            batchId: newBatch.id,
            concurrentRecordId: source.concurrentRecordId || null,
            metMessageId: source.metMessageId || null,
            posConstants: source.posConstants || null,
            sourceIdentity: source.sourceIdentity || null,
            sourceSnapshot: source.sourceSnapshot || null,
          },
        });
      } else {
        await tx.specialCorrectionNoCorr.create({
          data: {
            batchId: newBatch.id,
            sourceSnapshot: source.sourceSnapshot || null,
          },
        });
      }

      for (const item of gunResults) {
        let firingSheetId = item.firingSheetId || null;
        if (item.firingSheet) {
          const specialFireOrder = {
            ...(item.firingSheet.fireOrder || {}),
            firingUnitId: item.firingSheet.fireOrder?.firingUnitId || batchContext.context.firingUnitId,
            firingPointId: item.firingSheet.fireOrder?.firingPointId || batchContext.context.firingPointId,
            specialCorrection: {
              ...(item.firingSheet.fireOrder?.specialCorrection || {}),
              batchId: newBatch.id,
              gunNumber: Number(item.gunNumber || item.gun),
              firingUnitId: batchContext.context.firingUnitId,
              firingPointId: batchContext.context.firingPointId,
            },
          };
          const sheetIdentity = getFiringSheetIdentity(mission.id, specialFireOrder);
          if (!sheetIdentity) {
            throw Object.assign(new Error('Special Firing Sheet ไม่มี Unit/FP context'), {
              status: 409,
              code: 'FIRING_SHEET_CONTEXT_REQUIRED',
            });
          }
          const sheet = await tx.firingSheet.create({
            data: {
              ...sheetIdentity,
              name: item.firingSheet.name,
              cellValues: item.firingSheet.cellValues || {},
              fireOrder: specialFireOrder,
              dtg: item.firingSheet.dtg || null,
            },
          });
          firingSheetId = sheet.id;
        }
        await tx.specialCorrectionGunResult.create({
          data: {
            batchId: newBatch.id,
            gunNumber: Number(item.gunNumber || item.gun),
            gunPosition: item.gunPosition || null,
            adjust: item.adjust || null,
            totalCorrections: item.totalCorrections || null,
            finalData: item.finalData || {},
            worksheetCells: item.worksheetCells || null,
            firingSheetId,
            metadata: item.metadata || null,
          },
        });
      }

      return tx.specialCorrectionBatch.findUnique({
        where: { id: newBatch.id },
        include: specialCorrectionBatchInclude,
      });
    });

    req.io.to(mission.scenarioId).emit('special-correction:batch:saved', { missionId: mission.id, batchId: created.id });
    res.status(201).json(serializeSpecialCorrectionBatch(created));
  } catch (error) {
    console.error('special correction batch save failed', error);
    res.status(error.status || 500).json({
      error: error.message || 'บันทึก Special Correction ไม่สำเร็จ',
      code: error.code,
    });
  }
});

router.put('/:id/special-corrections/apply', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  try {
    const mission = await prisma.fireMission.findUnique({
      where: { id: req.params.id },
      select: { id: true, scenarioId: true, destinationFireStationId: true },
    });
    if (!mission) return res.status(404).json({ error: 'Mission not found' });
    const batch = await prisma.specialCorrectionBatch.findUnique({
      where: { id: String(req.body?.batchId || '') },
      include: specialCorrectionBatchInclude,
    });
    if (!batch || batch.missionId !== mission.id) {
      return res.status(404).json({ error: 'ไม่พบ Special Correction batch ของ CFF นี้' });
    }
    const requestedContext = normalizeMissionRoundContext({
      firingPointId: req.body?.firingPointId || batch.firingPointId,
      firingUnitId: req.body?.firingUnitId || batch.firingUnitId,
    });
    if (!hasMissionRoundContext(requestedContext)
      || String(batch.firingPointId || '') !== requestedContext.firingPointId
      || String(batch.firingUnitId || '') !== requestedContext.firingUnitId) {
      return res.status(409).json({
        error: 'Special Correction batch ไม่มี canonical Unit/FP context ที่ตรงกัน',
        code: 'SPECIAL_CORRECTION_CONTEXT_MISMATCH',
      });
    }
    await assertOperationalUnitFpCffAuthority(prisma, mission, requestedContext, req.user);
    const applied = await prisma.$transaction(async (tx) => {
      const applicationData = {
        scenarioId: mission.scenarioId,
        missionId: mission.id,
        firingPointId: requestedContext.firingPointId,
        firingUnitId: requestedContext.firingUnitId,
        batchId: batch.id,
        appliedAt: new Date(),
      };
      const application = await tx.specialCorrectionApplication.upsert({
        where: {
          missionId_firingPointId_firingUnitId: {
            missionId: mission.id,
            firingPointId: requestedContext.firingPointId,
            firingUnitId: requestedContext.firingUnitId,
          },
        },
        create: applicationData,
        update: applicationData,
      });
      const setup = await tx.missionFiringPointSetup.findUnique({
        where: {
          missionId_firingPointId_firingUnitId: {
            missionId: mission.id,
            firingPointId: requestedContext.firingPointId,
            firingUnitId: requestedContext.firingUnitId,
          },
        },
      });
      if (setup) {
        const baseComputedData = jsonObjectOrNull(setup.computedData) || {};
        await tx.missionFiringPointSetup.update({
          where: { id: setup.id },
          data: {
            computedData: {
              ...baseComputedData,
              config: {
                ...(jsonObjectOrNull(baseComputedData.config) || {}),
                specialCorrectionEnabled: true,
                specialCorrectionApplied: {
                  batchId: batch.id,
                  missionId: mission.id,
                  firingPointId: requestedContext.firingPointId,
                  firingUnitId: requestedContext.firingUnitId,
                  specialMode: batch.specialMode,
                  sourceMode: batch.sourceMode,
                  sourceKey: batch.sourceKey,
                  appliedAt: application.appliedAt.toISOString(),
                },
              },
            },
          },
        });
      }
      return tx.specialCorrectionApplication.findUnique({
        where: { id: application.id },
        include: { batch: { include: specialCorrectionBatchInclude } },
      });
    });
    req.io.to(mission.scenarioId).emit('special-correction:applied', { missionId: mission.id, batchId: batch.id });
    res.json({ ...applied, batch: serializeSpecialCorrectionBatch(applied.batch) });
  } catch (error) {
    console.error('special correction apply failed', error);
    res.status(error.status || 500).json({
      error: error.message || 'Apply Special Correction ไม่สำเร็จ',
      code: error.code,
    });
  }
});

router.put('/:id/firing-point-setups/:firingPointId', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  try {
    const missionId = String(req.params.id);
    const firingPointId = String(req.params.firingPointId);
    const {
      firingUnitId,
      computedData,
      computationSnapshot,
      controls,
      isPrecisionRegistration,
    } = req.body || {};

    const mission = await prisma.fireMission.findUnique({
      where: { id: missionId },
      select: {
        id: true,
        scenarioId: true,
        destinationFireStationId: true,
        computedData: true,
      },
    });
    if (!mission) return res.status(404).json({ error: 'Mission not found' });

    const firingPoint = await prisma.firingPoint.findUnique({
      where: { id: firingPointId },
      select: { id: true, name: true, scenarioId: true, firingUnitId: true },
    });
    if (!firingPoint || firingPoint.scenarioId !== mission.scenarioId) {
      return res.status(404).json({ error: 'Firing Point ไม่อยู่ใน scenario นี้' });
    }
    const requestedFiringUnitId = getComputationFiringUnitId({
      firingUnitId,
      controls,
      computationSnapshot,
    });
    const firingUnit = await resolveScenarioFiringUnit(
      prisma,
      mission.scenarioId,
      requestedFiringUnitId,
    );
    if (!firingUnit) {
      return res.status(409).json({
        error: 'ต้องระบุ Firing Unit ของ Fire Mission Processing โดยตรง',
        code: 'FIRING_SETUP_UNIT_REQUIRED',
      });
    }
    await assertMissionFiringUnitAllowed(prisma, mission, firingUnit.id, req.user);
    const existingSetup = await prisma.missionFiringPointSetup.findUnique({
      where: {
        missionId_firingPointId_firingUnitId: {
          missionId,
          firingPointId,
          firingUnitId: firingUnit.id,
        },
      },
    });
    const nextControls = controls && typeof controls === 'object'
      ? {
          ...controls,
          ...(getSetupIssuedFireOrder(existingSetup) && !controls.issuedFireOrder
            ? { issuedFireOrder: getSetupIssuedFireOrder(existingSetup) }
            : {}),
        }
      : null;

    const precisionFlag = isPrecisionRegistration !== undefined
      ? Boolean(isPrecisionRegistration)
      : Boolean(
        mission.computedData?.config?.isPrecisionRegistration
        || computedData?.config?.isPrecisionRegistration
        || computationSnapshot?.controls?.isPrecisionRegistration
      );

    if (precisionFlag) {
      const existingPrecisionSetup = await prisma.missionFiringPointSetup.findFirst({
        where: {
          missionId,
          firingUnitId: firingUnit.id,
          isPrecisionRegistration: true,
          NOT: { firingPointId },
        },
        include: {
          firingPoint: { select: { id: true, name: true } },
        },
        orderBy: { updatedAt: 'desc' },
      });
      if (existingPrecisionSetup) {
        return res.status(409).json({
          error: 'Precision Registration CFF นี้ผูกกับ Firing Point อื่นแล้ว',
          code: 'PRECISION_REGISTRATION_FP_LOCKED',
          existingFiringPointId: existingPrecisionSetup.firingPointId,
          existingFiringPointName: existingPrecisionSetup.firingPoint?.name || null,
        });
      }
    }

    const setup = await prisma.missionFiringPointSetup.upsert({
      where: {
        missionId_firingPointId_firingUnitId: {
          missionId,
          firingPointId,
          firingUnitId: firingUnit.id,
        },
      },
      create: {
        scenarioId: mission.scenarioId,
        missionId,
        firingPointId,
        firingUnitId: firingUnit.id,
        computedData: computedData && typeof computedData === 'object' ? computedData : null,
        computationSnapshot: computationSnapshot && typeof computationSnapshot === 'object' ? computationSnapshot : null,
        controls: nextControls,
        isPrecisionRegistration: precisionFlag,
      },
      update: {
        computedData: computedData && typeof computedData === 'object' ? computedData : null,
        computationSnapshot: computationSnapshot && typeof computationSnapshot === 'object' ? computationSnapshot : null,
        controls: nextControls,
        isPrecisionRegistration: precisionFlag,
      },
    });

    req.io.to(mission.scenarioId).emit('chart:update', { action: 'mission_firing_point_setup_updated', setup });
    res.json(setup);
  } catch (error) {
    console.error('mission firing point setup save failed', error);
    res.status(error.status || 400).json({
      error: error.status ? error.message : 'บันทึก Fire Mission Processing setup ไม่ได้',
      code: error.code,
    });
  }
});

router.delete('/:id/firing-point-setups/:firingPointId', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  try {
    const missionId = String(req.params.id);
    const firingPointId = String(req.params.firingPointId);

    const requestedFiringUnitId = String(req.query?.firingUnitId || req.body?.firingUnitId || '');
    const candidates = await prisma.missionFiringPointSetup.findMany({
      where: {
        missionId,
        firingPointId,
        ...(requestedFiringUnitId ? { firingUnitId: requestedFiringUnitId } : {}),
      },
      include: {
        mission: {
          select: {
            id: true,
            scenarioId: true,
            destinationFireStationId: true,
            computedData: true,
          },
        },
        firingPoint: { select: { id: true, name: true } },
      },
      take: 2,
    });
    if (!requestedFiringUnitId && candidates.length > 1) {
      return res.status(409).json({
        error: 'FP นี้เชื่อมหลายหน่วยยิง ต้องระบุ firingUnitId',
        code: 'FIRING_SETUP_EXECUTION_AMBIGUOUS',
      });
    }
    const setup = candidates[0] || null;
    if (!setup) return res.status(404).json({ error: 'Fire Mission Processing link not found' });
    if (!setup.firingUnitId) {
      return res.status(409).json({
        error: 'Fire Mission Processing link เดิมไม่มี Unit owner ที่แน่นอน',
        code: 'FIRING_SETUP_EXECUTION_AMBIGUOUS',
      });
    }
    await assertMissionFiringUnitAllowed(prisma, setup.mission, setup.firingUnitId, req.user);

    if (setup.isPrecisionRegistration) {
      return res.status(409).json({
        error: 'Precision Registration ต้องใช้ Reassign FP แทน Unlink',
        code: 'PRECISION_REGISTRATION_REASSIGN_REQUIRED',
        existingFiringPointId: setup.firingPointId,
        existingFiringPointName: setup.firingPoint?.name || null,
      });
    }

    await prisma.$transaction(async (tx) => {
      await tx.missionFiringPointSetup.delete({
        where: { id: setup.id },
      });

      if (setup.mission.computedData?.config?.firingPointId && String(setup.mission.computedData.config.firingPointId) === firingPointId) {
        await tx.fireMission.update({
          where: { id: missionId },
          data: { computedData: withComputedFiringPoint(setup.mission.computedData, null) },
        });
      }
    });

    req.io.to(setup.mission.scenarioId).emit('chart:update', {
      action: 'mission_firing_point_setup_deleted',
      missionId,
      firingPointId,
    });
    res.json({ ok: true, missionId, firingPointId });
  } catch (error) {
    console.error('mission firing point setup delete failed', error);
    res.status(400).json({ error: 'ลบ Fire Mission Processing link ไม่ได้' });
  }
});

router.put('/:id/firing-point-setups/:firingPointId/reassign', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  try {
    const missionId = String(req.params.id);
    const firingPointId = String(req.params.firingPointId);
    const {
      fromFiringPointId,
      sourceFiringUnitId,
      firingUnitId,
      computedData,
      computationSnapshot,
      controls,
    } = req.body || {};

    const mission = await prisma.fireMission.findUnique({
      where: { id: missionId },
      select: { id: true, scenarioId: true, destinationFireStationId: true, computedData: true },
    });
    if (!mission) return res.status(404).json({ error: 'Mission not found' });

    const targetFiringPoint = await prisma.firingPoint.findUnique({
      where: { id: firingPointId },
      select: { id: true, name: true, scenarioId: true, firingUnitId: true },
    });
    if (!targetFiringPoint || targetFiringPoint.scenarioId !== mission.scenarioId) {
      return res.status(404).json({ error: 'Firing Point ไม่อยู่ใน scenario นี้' });
    }
    const requestedFiringUnitId = getComputationFiringUnitId({
      firingUnitId,
      controls,
      computationSnapshot,
    });
    const firingUnit = await resolveScenarioFiringUnit(
      prisma,
      mission.scenarioId,
      requestedFiringUnitId,
    );
    if (!firingUnit) {
      return res.status(409).json({
        error: 'ต้องระบุ Firing Unit ปลายทางของ Reassign โดยตรง',
        code: 'FIRING_SETUP_UNIT_REQUIRED',
      });
    }
    await assertMissionFiringUnitAllowed(prisma, mission, firingUnit.id, req.user);

    const existingPrecisionSetups = await prisma.missionFiringPointSetup.findMany({
      where: {
        missionId,
        isPrecisionRegistration: true,
        ...(fromFiringPointId ? { firingPointId: String(fromFiringPointId) } : {}),
        ...(sourceFiringUnitId ? { firingUnitId: String(sourceFiringUnitId) } : {}),
      },
      orderBy: { updatedAt: 'desc' },
      take: 2,
    });
    if (!sourceFiringUnitId && existingPrecisionSetups.length > 1) {
      return res.status(409).json({
        error: 'Precision Registration link ต้นทางมีหลาย Unit ต้องระบุ sourceFiringUnitId',
        code: 'PRECISION_REGISTRATION_SOURCE_AMBIGUOUS',
      });
    }
    const existingPrecisionSetup = existingPrecisionSetups[0] || null;
    if (!existingPrecisionSetup) {
      return res.status(404).json({
        error: 'ไม่พบ Precision Registration link เดิมสำหรับ Reassign',
        code: 'PRECISION_REGISTRATION_LINK_NOT_FOUND',
      });
    }
    if (!existingPrecisionSetup.firingUnitId) {
      return res.status(409).json({
        error: 'Precision Registration link เดิมไม่มี Unit owner ที่แน่นอน',
        code: 'FIRING_SETUP_EXECUTION_AMBIGUOUS',
      });
    }
    await assertMissionFiringUnitAllowed(
      prisma,
      mission,
      existingPrecisionSetup.firingUnitId,
      req.user,
    );

    const incomingComputedData = jsonObjectOrNull(computedData);
    const nextComputedData = withComputedFiringPoint(incomingComputedData || existingPrecisionSetup.computedData || mission.computedData, firingPointId);
    const nextSnapshot = jsonObjectOrNull(computationSnapshot) || existingPrecisionSetup.computationSnapshot || null;
    const nextControls = jsonObjectOrNull(controls) || existingPrecisionSetup.controls || null;

    const setup = await prisma.$transaction(async (tx) => {
      await tx.missionFiringPointSetup.deleteMany({
        where: {
          missionId,
          firingUnitId: existingPrecisionSetup.firingUnitId,
          isPrecisionRegistration: true,
          NOT: { firingPointId: existingPrecisionSetup.firingPointId },
        },
      });

      if (existingPrecisionSetup.firingPointId !== firingPointId) {
        await tx.missionFiringPointSetup.deleteMany({
          where: {
            missionId,
            firingPointId,
            firingUnitId: firingUnit.id,
          },
        });
      }

      const updatedSetup = await tx.missionFiringPointSetup.update({
        where: { id: existingPrecisionSetup.id },
        data: {
          firingPointId,
          firingUnitId: firingUnit.id,
          computedData: nextComputedData,
          computationSnapshot: nextSnapshot,
          controls: nextControls,
          isPrecisionRegistration: true,
        },
      });

      await tx.fireMission.update({
        where: { id: missionId },
        data: { computedData: nextComputedData },
      });

      return updatedSetup;
    });

    req.io.to(mission.scenarioId).emit('chart:update', {
      action: 'mission_firing_point_setup_reassigned',
      setup,
      fromFiringPointId: existingPrecisionSetup.firingPointId,
      toFiringPointId: firingPointId,
    });
    res.json(setup);
  } catch (error) {
    console.error('mission firing point setup reassign failed', error);
    res.status(error.status || 400).json({
      error: error.status ? error.message : 'ย้าย Fire Mission Processing link ไม่ได้',
      code: error.code,
    });
  }
});

function normalizeManualObservation(input = {}) {
  const shotNumber = Number(input.shotNumber);
  if (!Number.isInteger(shotNumber) || shotNumber < 1) {
    throw Object.assign(new Error('เลขนัดผลการตรวจไม่ถูกต้อง'), { status: 400, code: 'INVALID_OBSERVATION_SHOT' });
  }
  const mode = String(input.mode || '').trim().toUpperCase() === 'TIME' ? 'TIME' : 'Q';
  const shell = String(input.shell || '').trim() || null;
  const fuze = String(input.fuze || (mode === 'TIME' ? 'TIME' : 'Q')).trim() || null;

  if (mode === 'TIME') {
    const burstHeightType = String(input.burstHeightType || '').trim();
    if (!['อ', 'ท'].includes(burstHeightType)) {
      throw Object.assign(new Error(`นัด ${shotNumber} ต้องเลือกแตกอากาศหรือกระทบแตก`), { status: 400, code: 'INVALID_TIME_OBSERVATION' });
    }
    const numericBurst = input.burstHeightValue === '' || input.burstHeightValue == null
      ? null
      : Number(input.burstHeightValue);
    if (burstHeightType === 'อ' && !Number.isFinite(numericBurst)) {
      throw Object.assign(new Error(`นัด ${shotNumber} ต้องใส่ค่า สกต.`), { status: 400, code: 'INVALID_TIME_OBSERVATION' });
    }
    return {
      shotNumber, mode, shell, fuze: 'TIME', burstHeightType,
      burstHeightValue: burstHeightType === 'อ' ? numericBurst : null,
      observedDeflection: null, observedDeflectionSide: null,
    };
  }

  const numericDeflection = Number(input.observedDeflection);
  if (!Number.isFinite(numericDeflection) || numericDeflection < 0) {
    throw Object.assign(new Error(`นัด ${shotNumber} ต้องใส่ผลการตรวจทางทิศเป็นเลขตั้งแต่ 0 ขึ้นไป`), { status: 400, code: 'INVALID_Q_OBSERVATION' });
  }
  const observedDeflectionSide = numericDeflection === 0
    ? null
    : String(input.observedDeflectionSide || '').trim();
  if (numericDeflection > 0 && !['ซ้าย', 'ขวา'].includes(observedDeflectionSide)) {
    throw Object.assign(new Error(`นัด ${shotNumber} ต้องเลือกซ้ายหรือขวา`), { status: 400, code: 'INVALID_Q_OBSERVATION' });
  }
  return {
    shotNumber, mode, shell, fuze,
    observedDeflection: numericDeflection,
    observedDeflectionSide,
    burstHeightType: null,
    burstHeightValue: null,
  };
}

function observationShotNumber(round = {}) {
  const explicit = Number(round?.corrections?.observedShotNumber);
  if (Number.isInteger(explicit) && explicit > 0) return explicit;
  return explicitRoundNumbers(
    round?.ammo?.roundLabel ?? round?.corrections?.roundLabel ?? round?.roundSeq,
  )[0] || null;
}

const OBSERVER_CORRECTION_KEYS = [
  'correctionDeflection',
  'correctionRangeSide',
  'correctionRange',
  'correctionBurst',
  'correctionBurstDirection',
];
const OBSERVER_EDITABLE_CORRECTION_KEYS = [
  'fireType',
  'recordKind',
  'roundLabel',
  'shotSpan',
  ...OBSERVER_CORRECTION_KEYS,
];
const OBSERVER_EDITABLE_AMMO_KEYS = ['count', 'shell', 'fuze', 'roundLabel'];

function normalizeObserverCorrectionFields(corrections = {}, shotNumber = null) {
  const rawRange = corrections.correctionRange;
  const correctionRange = rawRange === '' || rawRange == null ? null : Number(rawRange);
  if (correctionRange != null && (!Number.isFinite(correctionRange) || correctionRange < 0)) {
    throw Object.assign(new Error(`ผลการแก้ทางระยะนัด ${shotNumber || '—'} ไม่ถูกต้อง`), {
      status: 400,
      code: 'INVALID_CORRECTION_RANGE',
    });
  }
  const correctionRangeSide = correctionRange > 0
    ? String(corrections.correctionRangeSide || '').trim()
    : null;
  if (correctionRange > 0 && !['เพิ่ม', 'ลด'].includes(correctionRangeSide)) {
    throw Object.assign(new Error(`นัด ${shotNumber || '—'} ต้องเลือกเพิ่มหรือลดทางระยะ`), {
      status: 400,
      code: 'INVALID_CORRECTION_RANGE_SIDE',
    });
  }
  return {
    correctionDeflection: corrections.correctionDeflection || null,
    correctionRangeSide,
    correctionRange,
    correctionBurst: corrections.correctionBurst || null,
    correctionBurstDirection: corrections.correctionBurst
      ? (corrections.correctionBurstDirection || null)
      : null,
  };
}

function normalizeRoundInputForTimeFuzePolicy({
  mission,
  scopedRounds = [],
  corrections = {},
  ammo = {},
  startShot,
}) {
  const correctionEntries = buildCorrectionShotEntries(
    scopedRounds.filter(isGunEvidenceCorrectionRound),
  );
  const initialFuze = getInitialAdjustFuze(mission);
  const recordKind = String(corrections?.recordKind || '').trim().toLowerCase();
  if (recordKind === 'observation') {
    const observedShot = Number(corrections?.observedShotNumber)
      || Math.max(1, Number(startShot) - 1);
    const sourceFuze = getCommandFuzeForShot(
      correctionEntries,
      observedShot,
      initialFuze,
    );
    return {
      corrections: normalizeObservationForFuze(corrections, sourceFuze),
      ammo: { ...ammo, fuze: sourceFuze || ammo?.fuze || null },
    };
  }

  const sourceFuze = getPreviousCommandFuze(correctionEntries, startShot, initialFuze);
  const nextFuze = ammo?.fuze || sourceFuze;
  return {
    corrections: normalizeCorrectionForFuze(corrections, sourceFuze, nextFuze),
    ammo,
  };
}

function normalizeObserverRecordEvidenceResult(correctionInput = {}, observationInput = {}, shotNumber = null) {
  const corrections = jsonObjectOrNull(correctionInput.corrections) || {};
  const ammo = jsonObjectOrNull(correctionInput.ammo) || {};
  const observationCorrections = jsonObjectOrNull(observationInput?.corrections) || {};
  if (String(corrections.fireType || '').trim() !== RECORD_EVIDENCE_FIRE_TYPE) {
    throw Object.assign(new Error('จบภารกิจพร้อมบันทึกได้เฉพาะโหมดคำนวณหลักฐานกะกำหนด'), {
      status: 400,
      code: 'EOM_REQUIRES_RECORD_EVIDENCE',
    });
  }
  return {
    fireType: RECORD_EVIDENCE_FIRE_TYPE,
    sourceShotNumber: Number.isInteger(Number(shotNumber)) ? Number(shotNumber) : null,
    observedShotNumber: Number.isInteger(Number(shotNumber)) ? Number(shotNumber) - 1 : null,
    observedDeflection: observationCorrections.observedDeflection ?? observationCorrections.observerObservedDeflection ?? null,
    observedDeflectionSide: observationCorrections.observedDeflectionSide
      || observationCorrections.observerObservedDeflectionSide
      || null,
    observedRange: observationCorrections.observedRange ?? observationCorrections.observerObservedRange ?? null,
    observedRangeSide: observationCorrections.observedRangeSide
      || observationCorrections.observerObservedRangeSide
      || null,
    observedBurst: observationCorrections.observedBurst ?? observationCorrections.observerObservedBurst ?? null,
    observedBurstDirection: observationCorrections.observedBurstDirection
      || observationCorrections.observerObservedBurstDirection
      || null,
    ...normalizeObserverCorrectionFields(corrections, shotNumber),
    shell: String(ammo.shell || '').trim() || null,
    fuze: String(ammo.fuze || '').trim() || null,
  };
}

function editableObserverRecordChanged(beforeRound = {}, afterDraft = {}) {
  return OBSERVER_EDITABLE_CORRECTION_KEYS.some((key) => (
    JSON.stringify(beforeRound?.corrections?.[key] ?? null)
      !== JSON.stringify(afterDraft?.corrections?.[key] ?? null)
  )) || OBSERVER_EDITABLE_AMMO_KEYS.some((key) => (
    JSON.stringify(beforeRound?.ammo?.[key] ?? null)
      !== JSON.stringify(afterDraft?.ammo?.[key] ?? null)
  ));
}

function correctionAmendmentSnapshot(round = {}) {
  return {
    corrections: Object.fromEntries(
      OBSERVER_EDITABLE_CORRECTION_KEYS.map((key) => [key, round?.corrections?.[key] ?? null]),
    ),
    ammo: Object.fromEntries(
      OBSERVER_EDITABLE_AMMO_KEYS.map((key) => [key, round?.ammo?.[key] ?? null]),
    ),
  };
}

// Save manual observations for actual FIRE-confirmed shots without mutating correction records.
router.put('/:id/observations', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO', 'OBSERVER'), async (req, res) => {
  const access = await ensureObserverMissionScenarioAccess(prisma, req, res, req.params.id);
  if (!access.allowed) return;
  const rawObservations = Array.isArray(req.body?.observations) ? req.body.observations : [];
  if (!rawObservations.length || rawObservations.length > 4) {
    return res.status(400).json({ error: 'เลือกผลการตรวจ 1 ถึง 4 นัด', code: 'INVALID_OBSERVATION_BATCH' });
  }

  let observations;
  try {
    observations = rawObservations.map(normalizeManualObservation);
  } catch (error) {
    return res.status(error.status || 400).json({ error: error.message, code: error.code });
  }
  if (new Set(observations.map((item) => item.shotNumber)).size !== observations.length) {
    return res.status(400).json({ error: 'มีเลขนัดซ้ำในรายการผลการตรวจ', code: 'DUPLICATE_OBSERVATION_SHOT' });
  }

  let mission;
  let savedRounds;
  try {
    ({ mission, savedRounds } = await prisma.$transaction(async (tx) => {
      const currentMission = await tx.fireMission.findUnique({
        where: { id: req.params.id },
        include: {
          rounds: { orderBy: { roundSeq: 'asc' } },
          fireEvents: { orderBy: [{ shotNumber: 'asc' }, { firedAt: 'asc' }] },
          firingPointSetups: { orderBy: { updatedAt: 'desc' } },
        },
      });
      if (!currentMission) throw Object.assign(new Error('Mission not found'), { status: 404 });
      if (!isAdjustFireMission(currentMission)) {
        throw Object.assign(new Error('บันทึกผลการตรวจได้เฉพาะภารกิจ ADJUST FIRE'), { status: 409, code: 'NOT_ADJUST_FIRE' });
      }

      const observerSignal = isObserverUser(req)
        ? buildCanonicalObserverFireSignal(currentMission, req.body || {})
        : null;
      const context = await validateRoundWriteContext(
        tx,
        currentMission,
        isObserverUser(req)
          ? observerSignal
          : { firingPointId: req.body?.firingPointId, firingUnitId: req.body?.firingUnitId },
      );
      if (isObserverUser(req)) {
        await assertCanonicalExecutionSetup(tx, currentMission, context);
      } else {
        await assertOperationalExecutionAuthority(tx, currentMission, context, req.user);
      }
      const confirmedShots = new Set(currentMission.fireEvents
        .filter((event) => (
          String(event.firingPointId || '') === context.firingPointId
          && String(event.firingUnitId || '') === context.firingUnitId
          && (!context.executionId || String(event.executionId || '') === context.executionId)
        ))
        .map((event) => Number(event.shotNumber)));
      const unconfirmed = observations.find((item) => !confirmedShots.has(item.shotNumber));
      if (unconfirmed) {
        throw Object.assign(new Error(`นัด ${unconfirmed.shotNumber} ยังไม่ได้ยืนยัน FIRE`), {
          status: 409,
          code: 'SHOT_NOT_FIRED',
        });
      }

      const scopedRounds = scopeMissionRounds(currentMission.rounds || [], context);
      const existingByShot = new Map(scopedRounds
        .filter((round) => String(round?.corrections?.recordKind || '').trim().toLowerCase() === 'observation')
        .map((round) => [observationShotNumber(round), round])
        .filter(([shotNumber]) => Number.isInteger(shotNumber)));
      let nextRoundSeq = scopedRounds.reduce((max, round) => Math.max(max, Number(round.roundSeq) || 0), 0) + 1;
      const result = [];

      for (const observation of observations) {
        const existing = existingByShot.get(observation.shotNumber) || null;
        const burstHeight = observation.burstHeightType === 'อ'
          ? `อ ${observation.burstHeightValue}`
          : observation.burstHeightType === 'ท' ? 'ท' : null;
        const corrections = {
          ...(existing?.corrections || {}),
          recordKind: 'observation',
          observedShotNumber: observation.shotNumber,
          fireType: existing?.corrections?.fireType || 'ปรับการยิง',
          observedDeflection: observation.observedDeflection,
          observedDeflectionSide: observation.observedDeflectionSide,
          observerObservedDeflection: observation.observedDeflection,
          observerObservedDeflectionSide: observation.observedDeflectionSide,
          burstHeightType: observation.burstHeightType,
          burstHeightValue: observation.burstHeightValue,
          burstHeight,
          correctionDeflection: null,
          correctionRangeSide: null,
          correctionRange: null,
          correctionBurst: null,
          correctionBurstDirection: null,
          roundLabel: String(observation.shotNumber),
        };
        const ammo = {
          ...(existing?.ammo || {}),
          count: 0,
          shell: observation.shell || existing?.ammo?.shell || null,
          fuze: observation.fuze || existing?.ammo?.fuze || null,
          roundLabel: String(observation.shotNumber),
        };
        const saved = existing
          ? await tx.missionRound.update({ where: { id: existing.id }, data: { corrections, ammo } })
          : await tx.missionRound.create({
            data: {
              executionId: context.executionId || null,
              missionId: currentMission.id,
              firingPointId: context.firingPointId,
              firingUnitId: context.firingUnitId,
              roundSeq: nextRoundSeq++,
              corrections,
              computed: null,
              ammo,
              gunDispatchRequired: false,
            },
          });
        result.push(saved);
      }
      return { mission: currentMission, savedRounds: result };
    }, { isolationLevel: 'Serializable' }));
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message, code: error.code });
    if (error.code === 'P2034') {
      return res.status(409).json({ error: 'ผลการตรวจถูกแก้พร้อมกัน กรุณาลองใหม่', code: 'OBSERVATION_CONFLICT' });
    }
    throw error;
  }

  req.io.to(mission.scenarioId).emit('round:updated', {
    missionId: mission.id,
    round: savedRounds[0],
    rounds: savedRounds,
    observationBatch: true,
  });
  res.locals.entityChange = {
    scenarioId: mission.scenarioId,
    entityType: 'round',
    entityId: savedRounds[0]?.id || mission.id,
    action: 'updated',
  };
  res.json({
    observations: isObserverUser(req) ? savedRounds.map(publicObserverRound) : savedRounds,
  });
});

// Observer saves the paired observation N-1 and correction N atomically. Normal
// post-FIRE edits preserve Gun/FIRE evidence. Record-Evidence EOM and no-fire both
// rewind the selected source shot/suffix; no-fire remains a calculation-only row.
router.put('/:id/observer-records/:correctionShot', requireRole('OBSERVER'), async (req, res) => {
  const correctionShot = Number(req.params.correctionShot);
  if (!Number.isInteger(correctionShot) || correctionShot < 2) {
    return res.status(400).json({ error: 'เลขนัดผลการแก้ไม่ถูกต้อง', code: 'INVALID_CORRECTION_SHOT' });
  }
  const observationInput = jsonObjectOrNull(req.body?.observation);
  const correctionInput = jsonObjectOrNull(req.body?.correction);
  const endOfMission = req.body?.endOfMission === true;
  const noFire = req.body?.noFire === true;
  const requestedRoundId = String(req.body?.roundId || '').trim();
  if (!observationInput && !correctionInput) {
    return res.status(400).json({ error: 'ไม่มีข้อมูลผลการตรวจหรือผลการแก้', code: 'EMPTY_OBSERVER_RECORD' });
  }
  if ((endOfMission || noFire) && String(correctionInput?.corrections?.fireType || '').trim() !== RECORD_EVIDENCE_FIRE_TYPE) {
    return res.status(400).json({
      error: `${endOfMission ? 'จบภารกิจ' : 'ไม่ยิง'} พร้อมบันทึกได้เฉพาะโหมดคำนวณหลักฐานกะกำหนด`,
      code: endOfMission ? 'EOM_REQUIRES_RECORD_EVIDENCE' : 'NO_FIRE_REQUIRES_RECORD_EVIDENCE',
    });
  }

  const access = await ensureObserverMissionScenarioAccess(prisma, req, res, req.params.id);
  if (!access.allowed) return;

  let result;
  const observerAlertId = randomUUID();
  try {
    result = await prisma.$transaction(async (tx) => {
      const mission = await tx.fireMission.findUnique({
        where: { id: req.params.id },
        include: {
          rounds: { orderBy: { roundSeq: 'asc' } },
          fireEvents: { orderBy: { shotNumber: 'asc' } },
          firingPointSetups: { orderBy: { updatedAt: 'desc' } },
        },
      });
      if (!mission) throw Object.assign(new Error('Mission not found'), { status: 404 });
      if (!isObserverRecordMission(mission)) {
        throw Object.assign(new Error('บันทึก Record ได้เฉพาะภารกิจ ADJUST FIRE หรือ FIRE FOR EFFECT'), { status: 409, code: 'OBSERVER_RECORD_MODE_NOT_SUPPORTED' });
      }

      const incomingFireType = String(correctionInput?.corrections?.fireType || '').trim();
      if (isFireForEffectMission(mission) && correctionInput && incomingFireType !== 'ยิงซ้ำ') {
        throw Object.assign(new Error('FIRE FOR EFFECT เลือกยิงต่อได้เฉพาะ ยิงซ้ำ หรือ จบภารกิจ'), {
          status: 409,
          code: 'FFE_ACTION_NOT_ALLOWED',
        });
      }

      const fireSignal = buildCanonicalObserverFireSignal(mission, req.body || {});
      const context = await validateRoundWriteContext(tx, mission, fireSignal);
      const scopedRounds = scopeMissionRounds(mission.rounds || [], context)
        .sort((left, right) => Number(left.roundSeq || 0) - Number(right.roundSeq || 0));
      const observationShot = correctionShot - 1;
      const observationFired = mission.fireEvents.some((event) => (
        String(event.firingPointId || '') === context.firingPointId
        && String(event.firingUnitId || '') === context.firingUnitId
        && (!context.executionId || String(event.executionId || '') === context.executionId)
        && Number(event.shotNumber) === observationShot
      ));
      if (!observationFired && !endOfMission && !noFire) {
        throw Object.assign(new Error(`นัด ${observationShot} ยังไม่ได้ยืนยัน FIRE`), {
          status: 409,
          code: 'SHOT_NOT_FIRED',
        });
      }

      const initialShotCount = getObserverInitialShotCount(mission);
      const correctionEntries = buildCorrectionShotEntries(
        scopedRounds.filter(isGunEvidenceCorrectionRound),
        { initialShotNumber: initialShotCount },
      );
      const initialAdjustFuze = getInitialAdjustFuze(mission);
      const observationCommandFuze = getCommandFuzeForShot(
        correctionEntries,
        observationShot,
        initialAdjustFuze,
      );
      const previousCommandFuze = getPreviousCommandFuze(
        correctionEntries,
        correctionShot,
        initialAdjustFuze,
      );
      const correctionEntry = correctionEntries.find((entry) => (
        correctionShot >= Number(entry.start) && correctionShot <= Number(entry.end)
      )) || null;
      const existingCorrection = correctionEntry?.round || null;
      const existingNoFireRound = scopedRounds.find((round) => (
        round?.corrections?.noFire === true
        && (
          (requestedRoundId && String(round.id) === requestedRoundId)
          || (noFire && !requestedRoundId && Number(round?.corrections?.sourceShotNumber) === correctionShot)
        )
      )) || null;
      const hasNoFireAtCorrectionShot = scopedRounds.some((round) => (
        round?.corrections?.noFire === true
        && Number(round?.corrections?.sourceShotNumber) === correctionShot
      ));
      const existingObservation = scopedRounds.find((round) => (
        String(round?.corrections?.recordKind || '').trim().toLowerCase() === 'observation'
        && observationShotNumber(round) === observationShot
      )) || null;
      const incomingCompletesPendingObservations = Boolean(
        observationInput
        && (fireSignal.pendingObservationShots || []).length > 0
        && (fireSignal.pendingObservationShots || []).every((shotNumber) => Number(shotNumber) === observationShot)
        && (!fireSignal.activeGroup || observationShot >= Number(fireSignal.activeGroup.end || 0))
      );
      const creatingNextCorrection = Boolean(correctionInput && !existingCorrection && !existingNoFireRound);
      if (
        creatingNextCorrection
        && !fireSignal.canSubmitCorrection
        && !incomingCompletesPendingObservations
        && !hasNoFireAtCorrectionShot
      ) {
        throw Object.assign(new Error('ต้องบันทึกผลการตรวจของทุกนัดในชุดยิงให้ครบก่อนเลือกการยิงต่อ'), {
          status: 409,
          code: 'OBSERVATIONS_INCOMPLETE',
        });
      }
      let nextRoundSeq = scopedRounds.reduce((max, round) => Math.max(max, Number(round.roundSeq) || 0), 0) + 1;
      let observationRound = existingObservation;
      let correctionRound = existingCorrection;
      let amendedAfterFire = false;
      let worksheetSyncRequired = false;
      let eomRound = null;
      let eomRounds = [];
      let eomCreated = false;
      let eomUpdated = false;
      let eomScope = 'PAIR';
      let massFireGroupIdValue = null;
      let affectedEomContexts = [];
      let gunEomAlerts = [];
      let eomRecheck = null;
      let eomDeletedRoundIds = [];
      let massFireDeletedRoundIds = [];
      let recordEvidenceResult = null;
      let updatedMission = mission;
      let effectiveScopedRounds = [...scopedRounds];
      const changedRounds = [];

      if (endOfMission || noFire) {
        if (endOfMission) {
          const recordEvidenceAmmo = jsonObjectOrNull(correctionInput?.ammo) || {};
          const normalizedRecordEvidenceInput = {
            ...correctionInput,
            corrections: normalizeCorrectionForFuze(
              jsonObjectOrNull(correctionInput?.corrections) || {},
              previousCommandFuze,
              recordEvidenceAmmo.fuze || previousCommandFuze,
            ),
            ammo: recordEvidenceAmmo,
          };
          const recordEvidenceObservationInput = observationInput || (existingObservation ? {
            corrections: existingObservation.corrections,
            ammo: existingObservation.ammo,
          } : {});
          recordEvidenceResult = normalizeObserverRecordEvidenceResult(
            normalizedRecordEvidenceInput,
            {
              ...recordEvidenceObservationInput,
              corrections: normalizeObservationForFuze(
                jsonObjectOrNull(recordEvidenceObservationInput?.corrections) || {},
                observationCommandFuze,
              ),
            },
            correctionShot,
          );
        }
        const nextCorrectionShot = getNextCorrectionShotStart(scopedRounds, {
          initialShotNumber: initialShotCount,
        });
        if (!existingCorrection && !existingNoFireRound && correctionShot !== nextCorrectionShot) {
          throw Object.assign(new Error(`${endOfMission ? 'จบภารกิจ' : 'ไม่ยิง'} ต้องทำจาก Record ถัดไป นัด ${nextCorrectionShot}`), {
            status: 409,
            code: 'EOM_CORRECTION_SHOT_SEQUENCE_MISMATCH',
          });
        }
        if (existingCorrection) {
          eomRecheck = await rewindGunEvidenceSuffixState({
            tx,
            missionId: mission.id,
            rounds: scopedRounds,
            fromShotNumber: correctionShot,
            firingPointId: context.firingPointId,
            firingUnitId: context.firingUnitId,
            executionId: context.executionId,
          });

          const affectedCorrectionIds = correctionEntries
            .filter((entry) => Number(entry.end) >= correctionShot)
            .map((entry) => String(entry.round.id));
          const deletedObservationIds = scopedRounds
            .filter((round) => String(round?.corrections?.recordKind || '').trim().toLowerCase() === 'observation')
            .filter((round) => Number(observationShotNumber(round) || 0) >= correctionShot)
            .map((round) => String(round.id));
          const prefixCount = Math.max(0, correctionShot - Number(correctionEntry.start));
          let retainedPrefixRound = null;
          if (prefixCount > 0) {
            const [prefixDraft] = splitMissionRoundDraft({
              corrections: existingCorrection.corrections || {},
              computed: existingCorrection.computed,
              ammo: { ...(existingCorrection.ammo || {}), count: prefixCount },
              startShot: correctionEntry.start,
            });
            retainedPrefixRound = await tx.missionRound.update({
              where: { id: existingCorrection.id },
              data: {
                corrections: prefixDraft.corrections,
                computed: prefixDraft.computed,
                ammo: prefixDraft.ammo,
              },
            });
            changedRounds.push(retainedPrefixRound);
            correctionRound = retainedPrefixRound;
          } else {
            correctionRound = null;
          }

          eomDeletedRoundIds = [...new Set([
            ...affectedCorrectionIds.filter((id) => id !== String(retainedPrefixRound?.id || '')),
            ...deletedObservationIds,
          ])];
          if (eomDeletedRoundIds.length) {
            await tx.missionRound.deleteMany({ where: { id: { in: eomDeletedRoundIds } } });
          }
          effectiveScopedRounds = scopedRounds
            .filter((round) => !eomDeletedRoundIds.includes(String(round.id)))
            .map((round) => (
              retainedPrefixRound && String(round.id) === String(retainedPrefixRound.id)
                ? retainedPrefixRound
                : round
            ));
        }
      }

      if (observationInput) {
        const rawIncomingCorrections = jsonObjectOrNull(observationInput.corrections) || {};
        const incomingCorrections = normalizeObservationForFuze(
          rawIncomingCorrections,
          observationCommandFuze,
        );
        const incomingAmmo = jsonObjectOrNull(observationInput.ammo) || {};
        const nextObservationCorrections = {
          ...(existingObservation?.corrections || {}),
          ...incomingCorrections,
          recordKind: 'observation',
          observedShotNumber: observationShot,
          correctionDeflection: null,
          correctionRangeSide: null,
          correctionRange: null,
          correctionBurst: null,
          correctionBurstDirection: null,
          roundLabel: String(observationShot),
        };
        delete nextObservationCorrections.shotSpan;
        const nextObservationAmmo = {
          ...(existingObservation?.ammo || {}),
          ...incomingAmmo,
          count: 0,
          fuze: observationCommandFuze || incomingAmmo.fuze || existingObservation?.ammo?.fuze || null,
          roundLabel: String(observationShot),
        };
        observationRound = existingObservation
          ? await tx.missionRound.update({
            where: { id: existingObservation.id },
            data: { corrections: nextObservationCorrections, computed: existingObservation.computed, ammo: nextObservationAmmo },
          })
          : await tx.missionRound.create({
            data: {
              executionId: context.executionId || null,
              missionId: mission.id,
              firingPointId: context.firingPointId,
              firingUnitId: context.firingUnitId,
              roundSeq: nextRoundSeq++,
              corrections: nextObservationCorrections,
              computed: null,
              ammo: nextObservationAmmo,
              gunDispatchRequired: false,
            },
          });
        changedRounds.push(observationRound);
      }

      if (correctionInput && noFire) {
        const incomingAmmo = jsonObjectOrNull(correctionInput.ammo) || {};
        const incomingCorrections = normalizeCorrectionForFuze(
          jsonObjectOrNull(correctionInput.corrections) || {},
          previousCommandFuze,
          incomingAmmo.fuze || existingNoFireRound?.ammo?.fuze || previousCommandFuze,
        );
        const normalizedFields = normalizeObserverCorrectionFields(incomingCorrections, correctionShot);
        const noFireCorrections = {
          ...(existingNoFireRound?.corrections || {}),
          ...incomingCorrections,
          ...normalizedFields,
          recordKind: 'correction',
          noFire: true,
          sourceShotNumber: correctionShot,
          roundLabel: null,
        };
        delete noFireCorrections.shotSpan;
        const noFireAmmo = {
          ...(existingNoFireRound?.ammo || {}),
          ...incomingAmmo,
          count: 0,
          roundLabel: null,
        };
        correctionRound = existingNoFireRound
          ? await tx.missionRound.update({
            where: { id: existingNoFireRound.id },
            data: {
              corrections: noFireCorrections,
              computed: existingNoFireRound.computed,
              ammo: noFireAmmo,
              gunDispatchRequired: false,
            },
          })
          : await tx.missionRound.create({
            data: {
              executionId: context.executionId || null,
              missionId: mission.id,
              firingPointId: context.firingPointId,
              firingUnitId: context.firingUnitId,
              roundSeq: nextRoundSeq++,
              corrections: noFireCorrections,
              computed: null,
              ammo: noFireAmmo,
              gunDispatchRequired: false,
            },
          });
        changedRounds.push(correctionRound);
        worksheetSyncRequired = true;
      }

      if (correctionInput && !endOfMission && !noFire) {
        const incomingAmmo = jsonObjectOrNull(correctionInput.ammo) || {};
        const incomingCorrections = normalizeCorrectionForFuze(
          jsonObjectOrNull(correctionInput.corrections) || {},
          previousCommandFuze,
          incomingAmmo.fuze || existingCorrection?.ammo?.fuze || previousCommandFuze,
        );
        const normalizedFields = normalizeObserverCorrectionFields(incomingCorrections, correctionShot);
        if (existingCorrection) {
          const correctionStarted = mission.fireEvents.some((event) => (
            String(event.firingPointId || '') === context.firingPointId
            && String(event.firingUnitId || '') === context.firingUnitId
            && (!context.executionId || String(event.executionId || '') === context.executionId)
            && Number(event.shotNumber) >= Number(correctionEntry.start)
            && Number(event.shotNumber) <= Number(correctionEntry.end)
          ));
          const [normalizedDraft] = splitMissionRoundDraft({
            corrections: {
              ...(existingCorrection.corrections || {}),
              fireType: incomingCorrections.fireType
                || existingCorrection?.corrections?.fireType
                || 'ปรับการยิง',
              ...normalizedFields,
              recordKind: 'correction',
            },
            computed: existingCorrection.computed,
            ammo: {
              ...(existingCorrection.ammo || {}),
              count: incomingAmmo.count ?? existingCorrection?.ammo?.count ?? 1,
              shell: incomingAmmo.shell ?? existingCorrection?.ammo?.shell ?? null,
              fuze: incomingAmmo.fuze ?? existingCorrection?.ammo?.fuze ?? null,
            },
            startShot: correctionEntry.start,
          });
          const changed = editableObserverRecordChanged(existingCorrection, normalizedDraft);
          if (changed) {
            const nextCorrections = {
              ...normalizedDraft.corrections,
            };
            if (correctionStarted) {
              amendedAfterFire = true;
              nextCorrections.postFireAmendment = {
                revision: Math.max(0, Number(existingCorrection?.corrections?.postFireAmendment?.revision) || 0) + 1,
                amendedAt: new Date().toISOString(),
                amendedByUserId: req.user.id,
                amendedByRole: req.user.role,
                previous: correctionAmendmentSnapshot(existingCorrection),
              };
            }
            correctionRound = await tx.missionRound.update({
              where: { id: existingCorrection.id },
              data: {
                corrections: nextCorrections,
                computed: existingCorrection.computed,
                ammo: normalizedDraft.ammo,
              },
            });
            changedRounds.push(correctionRound);
            worksheetSyncRequired = true;
          }
        } else if (existingNoFireRound) {
          const nextCorrections = {
            ...(existingNoFireRound.corrections || {}),
            ...incomingCorrections,
            ...normalizedFields,
            recordKind: 'correction',
          };
          delete nextCorrections.noFire;
          delete nextCorrections.sourceShotNumber;
          const [draft] = splitMissionRoundDraft({
            corrections: nextCorrections,
            computed: existingNoFireRound.computed,
            ammo: {
              ...(existingNoFireRound.ammo || {}),
              ...incomingAmmo,
              count: incomingAmmo.count ?? 1,
            },
            startShot: correctionShot,
          });
          correctionRound = await tx.missionRound.update({
            where: { id: existingNoFireRound.id },
            data: {
              corrections: draft.corrections,
              computed: draft.computed,
              ammo: draft.ammo,
              gunDispatchRequired: true,
            },
          });
          changedRounds.push(correctionRound);
          worksheetSyncRequired = true;
        } else {
          const nextCorrectionShot = getNextCorrectionShotStart(scopedRounds, {
            initialShotNumber: initialShotCount,
          });
          if (correctionShot !== nextCorrectionShot) {
            throw Object.assign(new Error(`ผลการแก้ใหม่ต้องเริ่มที่นัด ${nextCorrectionShot}`), {
              status: 409,
              code: 'CORRECTION_SHOT_SEQUENCE_MISMATCH',
            });
          }
          const [draft] = splitMissionRoundDraft({
            corrections: {
              ...incomingCorrections,
              ...normalizedFields,
              recordKind: 'correction',
            },
            computed: null,
            ammo: incomingAmmo,
            startShot: correctionShot,
          });
          correctionRound = await tx.missionRound.create({
            data: {
              executionId: context.executionId || null,
              missionId: mission.id,
              firingPointId: context.firingPointId,
              firingUnitId: context.firingUnitId,
              roundSeq: nextRoundSeq++,
              corrections: draft.corrections,
              computed: null,
              ammo: draft.ammo,
            },
          });
          changedRounds.push(correctionRound);
          worksheetSyncRequired = true;
        }
      }

      if (correctionInput && !endOfMission && correctionRound) {
        const paired = await syncMassFireRepeatPair(tx, {
          mission,
          previousRound: existingCorrection || existingNoFireRound,
          sourceRound: correctionRound,
        });
        correctionRound = paired.sourceRound;
        const changedSourceIndex = changedRounds.findIndex((round) => String(round?.id) === String(correctionRound?.id));
        if (changedSourceIndex >= 0) changedRounds[changedSourceIndex] = correctionRound;
        else if (paired.worksheetSyncRequired) changedRounds.push(correctionRound);
        if (paired.companionRound) changedRounds.push(paired.companionRound);
        massFireDeletedRoundIds = paired.deletedRoundIds;
        worksheetSyncRequired = worksheetSyncRequired || paired.worksheetSyncRequired;
      }

      if (endOfMission) {
        const finalized = await finalizeEndOfMissionInTransaction(tx, mission, context, [
          ...effectiveScopedRounds,
          observationRound,
          correctionRound,
        ].filter(Boolean), { recordEvidenceResult, excludedRoundIds: eomDeletedRoundIds });
        updatedMission = finalized.mission;
        eomRound = finalized.eomRound;
        eomCreated = finalized.eomCreated;
        eomUpdated = finalized.eomUpdated;
        eomScope = finalized.eomScope;
        massFireGroupIdValue = finalized.massFireGroupId;
        affectedEomContexts = finalized.affectedEomContexts;
        eomRounds = finalized.eomRounds;
        if (eomCreated || eomUpdated) {
          changedRounds.push(...finalized.changedEomResults.map((item) => item.eomRound));
          gunEomAlerts = await createLifecycleGunEndOfMissionAlerts(tx, {
            mission: updatedMission,
            eomResults: finalized.changedEomResults,
          });
        }
        worksheetSyncRequired = true;
      }

      if (noFire) {
        updatedMission = await tx.fireMission.findUnique({
          where: { id: mission.id },
          include: missionInclude,
        });
      }

      const alertType = observerRecordAlertType({
        correctionInput,
        endOfMission,
        noFire,
        amendedAfterFire,
      });
      const alertDetails = [];
      if (observationInput) alertDetails.push(`ผลการตรวจนัด ${observationShot}`);
      if (correctionInput) alertDetails.push(`ผลการแก้นัด ${correctionShot}`);
      const observerAlert = alertType === 'OBSERVATION_SAVED' ? null : await createObserverMissionAlert(tx, {
        id: observerAlertId,
        mission: updatedMission,
        sourceUserId: req.user.id,
        eventType: alertType,
        detail: alertDetails.join(' · '),
        shotNumbers: correctionShot ? [correctionShot] : [],
        executionContext: context,
      });

      return {
        mission: updatedMission,
        observationRound,
        correctionRound,
        eomRound,
        eomRounds,
        eomCreated,
        eomUpdated,
        eomScope,
        massFireGroupId: massFireGroupIdValue,
        affectedEomContexts,
        eomRecheck,
        eomDeletedRoundIds,
        massFireDeletedRoundIds,
        changedRounds,
        amendedAfterFire,
        worksheetSyncRequired,
        observerAlert,
        gunEomAlerts,
      };
    }, { isolationLevel: 'Serializable' });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message, code: error.code });
    if (error.code === 'P2034') {
      return res.status(409).json({ error: 'Record ถูกแก้พร้อมกัน กรุณาลองใหม่', code: 'OBSERVER_RECORD_CONFLICT' });
    }
    throw error;
  }

  req.io.to(result.mission.scenarioId).emit('round:updated', {
    eventId: randomUUID(),
    scenarioId: result.mission.scenarioId,
    missionId: result.mission.id,
    round: result.changedRounds[0] || result.correctionRound || result.observationRound,
    rounds: result.changedRounds,
    worksheetSyncRequired: result.worksheetSyncRequired,
    amendedAfterFire: result.amendedAfterFire,
    deletedRoundIds: [...new Set([
      ...(result.eomDeletedRoundIds || []),
      ...(result.massFireDeletedRoundIds || []),
    ])],
    deletedFireEventIds: result.eomRecheck?.invalidatedFireEventIds || [],
    deletedDispatchIds: result.eomRecheck?.invalidatedDispatchIds || [],
    eomScope: result.eomScope,
    massFireGroupId: result.massFireGroupId,
    affectedEomContexts: result.affectedEomContexts,
  });
  if (result.observerAlert) await emitObserverMissionAlert(prisma, req.io, result.observerAlert);
  await Promise.all((result.gunEomAlerts || [])
    .filter((item) => item.changed)
    .map((item) => emitOperationalAlert(req.io, prisma, item.alert)));
  (result.eomRecheck?.updatedCommands || []).forEach((command) => gunlineRoutes.broadcastGunlineCommand(command));
  if (endOfMission) {
    req.io.to(result.mission.scenarioId).emit('mission:status', {
      missionId: result.mission.id,
      status: result.mission.status,
      mission: result.mission,
      worksheetSyncRequired: true,
      eomScope: result.eomScope,
      massFireGroupId: result.massFireGroupId,
      affectedEomContexts: result.affectedEomContexts,
    });
  }
  res.locals.entityChange = {
    scenarioId: result.mission.scenarioId,
    entityType: 'round',
    entityId: result.correctionRound?.id || result.observationRound?.id || result.mission.id,
    action: noFire ? 'marked-no-fire' : result.amendedAfterFire ? 'amended-after-fire' : 'updated',
  };
  res.json({
    observationRound: result.observationRound ? publicObserverRound(result.observationRound) : null,
    correctionRound: result.correctionRound ? publicObserverRound(result.correctionRound) : null,
    eomRound: result.eomRound ? publicObserverRound(result.eomRound) : null,
    eomRounds: (result.eomRounds || []).map(publicObserverRound),
    eomScope: result.eomScope,
    massFireGroupId: result.massFireGroupId,
    affectedEomContexts: result.affectedEomContexts,
    status: result.mission.status,
    noFire,
    amendedAfterFire: result.amendedAfterFire,
    worksheetSyncRequired: result.worksheetSyncRequired,
    deletedRoundIds: result.eomDeletedRoundIds,
    deletedFireEventIds: result.eomRecheck?.invalidatedFireEventIds || [],
  });
});

// Add adjustment round
router.post('/:id/rounds', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO', 'OBSERVER'), async (req, res) => {
  const { corrections, computed, ammo, firingPointId, firingUnitId } = req.body;
  const access = await ensureObserverMissionScenarioAccess(prisma, req, res, req.params.id);
  if (!access.allowed) return;
  let mission;
  let rounds;
  let observerAlert;
  let roundCreateResult;
  const observerAlertId = isObserverUser(req) ? randomUUID() : null;
  try {
    roundCreateResult = await prisma.$transaction(async (tx) => {
      const currentMission = await tx.fireMission.findUnique({
        where: { id: req.params.id },
        include: {
          rounds: { orderBy: { roundSeq: 'asc' } },
          firingPointSetups: { orderBy: { updatedAt: 'desc' } },
          fireEvents: {
            include: {
              firingUnit: { select: { id: true, callSign: true, unitName: true, shortName: true } },
              firingPoint: { select: { id: true, name: true } },
            },
            orderBy: [{ shotNumber: 'desc' }, { firedAt: 'desc' }],
          },
        },
      });
      if (!currentMission) throw Object.assign(new Error('Mission not found'), { status: 404 });
      let observerFireSignal = null;
      if (isObserverUser(req) && isFireForEffectMission(currentMission)) {
        throw Object.assign(new Error('FIRE FOR EFFECT ต้องบันทึกผ่านขั้นผลการตรวจและการยิงต่อ'), {
          status: 409,
          code: 'FFE_SEQUENTIAL_RECORD_REQUIRED',
        });
      }
      if (isObserverUser(req) && isAdjustFireMission(currentMission)) {
        observerFireSignal = buildCanonicalObserverFireSignal(currentMission, req.body || {});
        const incomingRecordKind = String(corrections?.recordKind || '').trim().toLowerCase();
        const savingObservation = incomingRecordKind === 'observation';
        const allowed = savingObservation
          ? observerFireSignal.canSubmitObservation
          : observerFireSignal.canSubmitCorrection;
        if (!allowed) {
          throw Object.assign(new Error(observerFireSignal.waitingReason || 'รอสัญญาณ FIRE ก่อนบันทึกการปรับแก้'), {
            status: 409,
            code: 'WAITING_FOR_FIRE',
            fireSignal: observerFireSignal,
          });
        }
      }
      const context = await validateRoundWriteContext(tx, currentMission, isObserverUser(req)
        ? observerFireSignal
        : { firingPointId, firingUnitId });
      if (isObserverUser(req)) {
        await assertCanonicalExecutionSetup(tx, currentMission, context);
      } else {
        await assertOperationalExecutionAuthority(tx, currentMission, context, req.user);
      }
      const scopedRounds = scopeMissionRounds(currentMission.rounds, context)
        .sort((left, right) => Number(left.roundSeq || 0) - Number(right.roundSeq || 0));
      const lastRound = scopedRounds[scopedRounds.length - 1] || null;
      const startRoundSeq = (lastRound?.roundSeq ?? 0) + 1;
      const startShot = getNextCorrectionShotStart(scopedRounds);
      const normalizedInput = normalizeRoundInputForTimeFuzePolicy({
        mission: currentMission,
        scopedRounds,
        corrections: corrections || {},
        ammo: ammo || {},
        startShot,
      });
      const drafts = splitMissionRoundDraft({
        corrections: normalizedInput.corrections,
        computed,
        ammo: normalizedInput.ammo,
        startShot,
      });
      const isEndOfMissionDraft = String(drafts[0]?.corrections?.fireType || '').trim() === END_OF_MISSION_FIRE_TYPE;
      if (isEndOfMissionDraft) {
        if (!['ADMIN', 'FDO', 'COMPUTER', 'OBSERVER'].includes(String(req.user?.role || '').toUpperCase())) {
          throw Object.assign(new Error('ไม่มีสิทธิ์จบภารกิจ'), { status: 403, code: 'EOM_FORBIDDEN' });
        }
        const finalized = await finalizeEndOfMissionInTransaction(tx, currentMission, context, currentMission.rounds || [], {
          triggerCorrections: drafts[0].corrections,
          triggerAmmo: drafts[0].ammo,
          triggerComputed: isObserverUser(req) ? null : drafts[0].computed,
        });
        const alerts = await createLifecycleGunEndOfMissionAlerts(tx, {
          mission: finalized.mission,
          eomResults: finalized.changedEomResults,
        });
        const alert = observerAlertId ? await createObserverMissionAlert(tx, {
          id: observerAlertId,
          mission: finalized.mission,
          sourceUserId: req.user.id,
          eventType: 'END_OF_MISSION',
          detail: `บันทึก Record จบภารกิจ`,
          shotNumbers: [startShot],
          executionContext: context,
        }) : null;
        return {
          mission: finalized.mission,
          rounds: [
            finalized.eomRound,
            ...finalized.eomRounds.filter((round) => String(round.id) !== String(finalized.eomRound?.id)),
          ].filter(Boolean),
          observerAlert: alert,
          gunEomAlerts: alerts,
          eom: finalized,
        };
      }
      const createdRounds = [];
      for (let index = 0; index < drafts.length; index += 1) {
        const draft = drafts[index];
        createdRounds.push(await tx.missionRound.create({
          data: {
            executionId: context.executionId || null,
            missionId: req.params.id,
            firingPointId: context.firingPointId,
            firingUnitId: context.firingUnitId,
            roundSeq: startRoundSeq + index,
            corrections: draft.corrections,
            computed: isObserverUser(req) ? undefined : draft.computed,
            ammo: draft.ammo,
          },
        }));
      }
      let worksheetSyncRequired = false;
      const pairedRounds = [];
      for (let index = 0; index < createdRounds.length; index += 1) {
        const paired = await syncMassFireRepeatPair(tx, {
          mission: currentMission,
          sourceRound: createdRounds[index],
        });
        createdRounds[index] = paired.sourceRound;
        if (paired.companionRound) pairedRounds.push(paired.companionRound);
        worksheetSyncRequired = worksheetSyncRequired || paired.worksheetSyncRequired;
      }
      createdRounds.push(...pairedRounds);
      const alertType = observerRecordAlertType({ correctionInput: { corrections } });
      const alert = observerAlertId && alertType !== 'OBSERVATION_SAVED' ? await createObserverMissionAlert(tx, {
        id: observerAlertId,
        mission: currentMission,
        sourceUserId: req.user.id,
        eventType: alertType,
        detail: `บันทึก Record ${createdRounds.length} รายการ`,
        shotNumbers: [startShot],
        executionContext: context,
      }) : null;
      return {
        mission: currentMission,
        rounds: createdRounds,
        observerAlert: alert,
        gunEomAlerts: [],
        eom: null,
        worksheetSyncRequired,
      };
    }, { isolationLevel: 'Serializable' });
    ({ mission, rounds, observerAlert } = roundCreateResult);
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ error: error.message, code: error.code, fireSignal: error.fireSignal });
    }
    if (error.code === 'P2034' && isObserverUser(req)) {
      return res.status(409).json({ error: 'สถานะ FIRE เปลี่ยนแล้ว กรุณาลองใหม่', code: 'FIRE_GATE_CHANGED' });
    }
    throw error;
  }

  req.io.to(mission.scenarioId).emit('round:added', {
    missionId: req.params.id,
    round: rounds[0],
    rounds,
    worksheetSyncRequired: Boolean(roundCreateResult.worksheetSyncRequired || roundCreateResult.eom),
    ...(roundCreateResult.eom ? {
      worksheetSyncRequired: true,
      eomScope: roundCreateResult.eom.eomScope,
      massFireGroupId: roundCreateResult.eom.massFireGroupId,
      affectedEomContexts: roundCreateResult.eom.affectedEomContexts,
    } : {}),
  });
  if (observerAlert) await emitObserverMissionAlert(prisma, req.io, observerAlert);
  await Promise.all((roundCreateResult.gunEomAlerts || [])
    .filter((item) => item.changed)
    .map((item) => emitOperationalAlert(req.io, prisma, item.alert)));
  if (roundCreateResult.eom) {
    req.io.to(mission.scenarioId).emit('mission:status', {
      missionId: mission.id,
      status: mission.status,
      mission,
      worksheetSyncRequired: true,
      eomScope: roundCreateResult.eom.eomScope,
      massFireGroupId: roundCreateResult.eom.massFireGroupId,
      affectedEomContexts: roundCreateResult.eom.affectedEomContexts,
    });
  }
  const publicRounds = isObserverUser(req) ? rounds.map(publicObserverRound) : rounds;
  const responseBody = publicRounds.length === 1 ? publicRounds[0] : {
    ...publicRounds[0],
    createdRounds: publicRounds,
  };
  res.status(201).json(roundCreateResult.eom ? {
    ...responseBody,
    eomScope: roundCreateResult.eom.eomScope,
    massFireGroupId: roundCreateResult.eom.massFireGroupId,
    affectedEomContexts: roundCreateResult.eom.affectedEomContexts,
    eomRoundIds: rounds.map((round) => round.id),
  } : responseBody);
});

router.put('/rounds/:roundId', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO', 'OBSERVER'), async (req, res) => {
  const { corrections, computed, ammo, firingPointId, firingUnitId } = req.body;
  const existing = await prisma.missionRound.findUnique({
    where: { id: req.params.roundId },
    include: {
      mission: {
        select: {
          id: true,
          scenarioId: true,
          targetNumber: true,
          cffNumber: true,
          status: true,
          cff: true,
          fireOrder: true,
          computedData: true,
          destinationFireStationId: true,
          rounds: { orderBy: { roundSeq: 'asc' } },
          firingPointSetups: { orderBy: { updatedAt: 'desc' } },
          fireEvents: { orderBy: { shotNumber: 'asc' } },
        },
      },
    },
  });
  if (!existing) return res.status(404).json({ error: 'Round not found' });
  const access = await ensureObserverMissionScenarioAccess(prisma, req, res, existing.mission.id);
  if (!access.allowed) return;
  const existingContext = normalizeMissionRoundContext(existing);
  if (!hasMissionRoundContext(existingContext)) {
    return res.status(409).json({ error: 'Record เดิมยังไม่มี Unit/FP owner', code: 'ROUND_CONTEXT_MISSING' });
  }
  const requestedContext = normalizeMissionRoundContext({ firingPointId, firingUnitId });
  if (hasMissionRoundContext(requestedContext)
    && (requestedContext.firingPointId !== existingContext.firingPointId
      || requestedContext.firingUnitId !== existingContext.firingUnitId)) {
    return res.status(409).json({ error: 'ไม่สามารถย้าย Record ไป Unit/FP อื่นได้', code: 'ROUND_CONTEXT_IMMUTABLE' });
  }
  try {
    if (isObserverUser(req)) {
      await assertCanonicalExecutionSetup(prisma, existing.mission, existingContext);
    } else {
      await assertOperationalExecutionAuthority(prisma, existing.mission, existingContext, req.user);
    }
  } catch (error) {
    return res.status(error.status || 403).json({ error: error.message, code: error.code });
  }

  const scopedRounds = scopeMissionRounds(existing.mission.rounds || [], existingContext);
  const currentEntry = buildCorrectionShotEntries(
    scopedRounds.filter(isGunEvidenceCorrectionRound),
  ).find((entry) => String(entry.round?.id) === String(existing.id));
  const groupAlreadyStarted = currentEntry && existing.mission.fireEvents.some((event) => (
    String(event.firingPointId || '') === existingContext.firingPointId
    && String(event.firingUnitId || '') === existingContext.firingUnitId
    && (!existingContext.executionId || String(event.executionId || '') === existingContext.executionId)
    && Number(event.shotNumber) >= currentEntry.start
    && Number(event.shotNumber) <= currentEntry.end
  ));
  if (groupAlreadyStarted) {
    return res.status(409).json({
      error: `กลุ่มนัด ${currentEntry.label} เริ่มยิงแล้ว ไม่สามารถแก้ไขได้`,
      code: 'SHOT_GROUP_LOCKED',
    });
  }
  const startShot = currentEntry?.start
    || Number(corrections?.observedShotNumber ?? existing?.corrections?.observedShotNumber) + 1
    || getNextCorrectionShotStart(scopedRounds);
  const normalizedInput = normalizeRoundInputForTimeFuzePolicy({
    mission: existing.mission,
    scopedRounds: scopedRounds.filter((round) => String(round.id) !== String(existing.id)),
    corrections: corrections ?? existing.corrections,
    ammo: ammo ?? existing.ammo,
    startShot,
  });
  const drafts = splitMissionRoundDraft({
    corrections: normalizedInput.corrections,
    computed: isObserverUser(req) ? existing.computed : (computed ?? existing.computed),
    ammo: normalizedInput.ammo,
    startShot,
  });
  const isEndOfMissionDraft = String(drafts[0]?.corrections?.fireType || '').trim() === END_OF_MISSION_FIRE_TYPE;
  if (isEndOfMissionDraft && !['ADMIN', 'FDO', 'COMPUTER', 'OBSERVER'].includes(String(req.user?.role || '').toUpperCase())) {
    return res.status(403).json({ error: 'ไม่มีสิทธิ์จบภารกิจ', code: 'EOM_FORBIDDEN' });
  }
  const observerAlertId = isObserverUser(req) ? randomUUID() : null;
  const updateResult = await prisma.$transaction(async (tx) => {
    if (!isEndOfMissionDraft && drafts.length > 1) {
      await tx.missionRound.updateMany({
        where: {
          missionId: existing.mission.id,
          firingPointId: existingContext.firingPointId,
          firingUnitId: existingContext.firingUnitId,
          roundSeq: { gt: existing.roundSeq },
        },
        data: { roundSeq: { increment: drafts.length - 1 } },
      });
    }
    const updated = await tx.missionRound.update({
      where: { id: req.params.roundId },
      data: {
        corrections: drafts[0].corrections,
        computed: drafts[0].computed,
        ammo: drafts[0].ammo,
        ...(isEndOfMissionDraft ? { gunDispatchRequired: false } : {}),
      },
    });
    if (isEndOfMissionDraft) {
      const finalized = await finalizeEndOfMissionInTransaction(tx, existing.mission, existingContext, [updated], {
        triggerCorrections: drafts[0].corrections,
        triggerAmmo: drafts[0].ammo,
        triggerComputed: drafts[0].computed,
      });
      const alerts = await createLifecycleGunEndOfMissionAlerts(tx, {
        mission: finalized.mission,
        eomResults: finalized.changedEomResults,
      });
      const alert = observerAlertId ? await createObserverMissionAlert(tx, {
        id: observerAlertId,
        mission: finalized.mission,
        sourceUserId: req.user.id,
        eventType: 'END_OF_MISSION',
        detail: 'แก้ไข Record เป็นจบภารกิจ',
        shotNumbers: [startShot],
        executionContext: existingContext,
      }) : null;
      return {
        mission: finalized.mission,
        rounds: [
          finalized.eomRound,
          ...finalized.eomRounds.filter((round) => String(round.id) !== String(finalized.eomRound?.id)),
        ].filter(Boolean),
        observerAlert: alert,
        gunEomAlerts: alerts,
        eom: finalized,
      };
    }
    const result = [updated];
    for (let index = 1; index < drafts.length; index += 1) {
      const draft = drafts[index];
      result.push(await tx.missionRound.create({
        data: {
          executionId: existingContext.executionId || null,
          missionId: existing.mission.id,
          firingPointId: existingContext.firingPointId,
          firingUnitId: existingContext.firingUnitId,
          roundSeq: existing.roundSeq + index,
          corrections: draft.corrections,
          computed: draft.computed,
          ammo: draft.ammo,
          gunDispatchRequired: existing.gunDispatchRequired,
        },
      }));
    }
    const paired = await syncMassFireRepeatPair(tx, {
      mission: existing.mission,
      previousRound: existing,
      sourceRound: result[0],
    });
    result[0] = paired.sourceRound;
    if (paired.companionRound) result.push(paired.companionRound);
    const alertType = observerRecordAlertType({ correctionInput: { corrections } });
    const observerAlert = observerAlertId && alertType !== 'OBSERVATION_SAVED' ? await createObserverMissionAlert(tx, {
      id: observerAlertId,
      mission: existing.mission,
      sourceUserId: req.user.id,
      eventType: alertType,
      detail: `แก้ไข Record ${result.length} รายการ`,
      shotNumbers: [startShot],
      executionContext: existingContext,
    }) : null;
    return {
      mission: existing.mission,
      rounds: result,
      observerAlert,
      gunEomAlerts: [],
      eom: null,
      worksheetSyncRequired: paired.worksheetSyncRequired,
      deletedRoundIds: paired.deletedRoundIds,
    };
  }, { isolationLevel: 'Serializable' });
  const { mission: updatedMission, rounds, observerAlert } = updateResult;

  req.io.to(existing.mission.scenarioId).emit('round:updated', {
    missionId: existing.mission.id,
    round: rounds[0],
    rounds,
    worksheetSyncRequired: Boolean(updateResult.worksheetSyncRequired || updateResult.eom),
    deletedRoundIds: updateResult.deletedRoundIds || [],
    ...(updateResult.eom ? {
      worksheetSyncRequired: true,
      eomScope: updateResult.eom.eomScope,
      massFireGroupId: updateResult.eom.massFireGroupId,
      affectedEomContexts: updateResult.eom.affectedEomContexts,
    } : {}),
  });
  if (observerAlert) await emitObserverMissionAlert(prisma, req.io, observerAlert);
  await Promise.all((updateResult.gunEomAlerts || [])
    .filter((item) => item.changed)
    .map((item) => emitOperationalAlert(req.io, prisma, item.alert)));
  if (updateResult.eom) {
    req.io.to(existing.mission.scenarioId).emit('mission:status', {
      missionId: updatedMission.id,
      status: updatedMission.status,
      mission: updatedMission,
      worksheetSyncRequired: true,
      eomScope: updateResult.eom.eomScope,
      massFireGroupId: updateResult.eom.massFireGroupId,
      affectedEomContexts: updateResult.eom.affectedEomContexts,
    });
  }
  const publicRounds = isObserverUser(req) ? rounds.map(publicObserverRound) : rounds;
  const responseBody = publicRounds.length === 1 ? publicRounds[0] : {
    ...publicRounds[0],
    createdRounds: publicRounds,
  };
  res.json(updateResult.eom ? {
    ...responseBody,
    eomScope: updateResult.eom.eomScope,
    massFireGroupId: updateResult.eom.massFireGroupId,
    affectedEomContexts: updateResult.eom.affectedEomContexts,
    eomRoundIds: rounds.map((round) => round.id),
  } : responseBody);
});

router.delete('/rounds/:roundId', requireRole('ADMIN', 'FDO', 'COMPUTER'), async (req, res) => {
  const existing = await prisma.missionRound.findUnique({
    where: { id: req.params.roundId },
    include: {
      mission: {
        select: {
          id: true,
          scenarioId: true,
          cff: true,
          fireOrder: true,
          destinationFireStationId: true,
          rounds: { orderBy: { roundSeq: 'asc' } },
          firingPointSetups: { orderBy: { updatedAt: 'desc' } },
          fireEvents: { orderBy: { shotNumber: 'asc' } },
        },
      },
    },
  });
  if (!existing) return res.status(404).json({ error: 'Round not found' });
  const access = await ensureObserverMissionScenarioAccess(prisma, req, res, existing.mission.id);
  if (!access.allowed) return;

  const roundContext = normalizeMissionRoundContext(existing);
  if (!hasMissionRoundContext(roundContext)) {
    return res.status(409).json({ error: 'Record เดิมยังไม่มี Unit/FP owner', code: 'ROUND_CONTEXT_MISSING' });
  }
  try {
    await assertOperationalExecutionAuthority(prisma, existing.mission, roundContext, req.user);
  } catch (error) {
    return res.status(error.status || 403).json({ error: error.message, code: error.code });
  }
  const scopedRounds = scopeMissionRounds(existing.mission.rounds || [], roundContext);
  const correctionEntries = buildCorrectionShotEntries(scopedRounds.filter(isGunEvidenceCorrectionRound));
  const correctionEntry = correctionEntries.find((entry) => String(entry.round?.id) === String(existing.id)) || null;
  const deleteObservationOnly = String(req.query.mode || '').trim().toLowerCase() === 'observation';
  const existingRecordKind = String(existing?.corrections?.recordKind || 'combined').trim().toLowerCase();
  const observationShotNumber = (round) => {
    const explicit = Number(round?.corrections?.observedShotNumber);
    if (Number.isInteger(explicit) && explicit > 0) return explicit;
    return explicitRoundNumbers(round?.ammo?.roundLabel ?? round?.corrections?.roundLabel ?? round?.roundSeq)[0] || null;
  };

  const result = await prisma.$transaction(async (tx) => {
    if (deleteObservationOnly) {
      if (existingRecordKind === 'combined') {
        const corrections = { ...(existing.corrections || {}) };
        [
          'observedShotNumber',
          'burstHeightType',
          'burstHeightValue',
          'burstHeight',
          'observedRangeSide',
          'observedRange',
          'observedDeflectionSide',
          'observedDeflection',
          'observedBurst',
          'observedBurstDirection',
          'observerObservedRangeSide',
          'observerObservedRange',
          'observerObservedDeflectionSide',
          'observerObservedDeflection',
          'observerObservedBurst',
          'observerObservedBurstDirection',
        ].forEach((key) => delete corrections[key]);
        corrections.recordKind = 'correction';
        const updatedRound = await tx.missionRound.update({
          where: { id: existing.id },
          data: { corrections },
        });
        return {
          recheck: null,
          rewoundFromShot: null,
          deletedRoundIds: [],
          deletedObservationIds: [String(existing.id)],
          updatedRound,
          worksheetSyncRequired: false,
        };
      }
      await tx.missionRound.delete({ where: { id: req.params.roundId } });
      return {
        recheck: null,
        rewoundFromShot: null,
        deletedRoundIds: [String(req.params.roundId)],
        deletedObservationIds: [String(req.params.roundId)],
        worksheetSyncRequired: false,
      };
    }

    if (!isAdjustFireMission(existing.mission) || !correctionEntry) {
      const deletedRoundIds = expandMassFirePairedRoundIds(existing.mission, [req.params.roundId]);
      await tx.missionRound.deleteMany({ where: { id: { in: deletedRoundIds } } });
      return {
        recheck: null,
        rewoundFromShot: null,
        deletedRoundIds,
        deletedObservationIds: isGunEvidenceCorrectionRound(existing) ? [] : [String(req.params.roundId)],
        worksheetSyncRequired: true,
      };
    }

    const rewoundFromShot = correctionEntry.start;
    const deletedCorrectionIds = correctionEntries
      .filter((entry) => Number(entry.end) >= rewoundFromShot)
      .map((entry) => String(entry.round.id));
    const deletedObservationIds = scopedRounds
      .filter((round) => !isGunEvidenceCorrectionRound(round))
      .filter((round) => Number(observationShotNumber(round) || 0) >= rewoundFromShot)
      .map((round) => String(round.id));
    const deletedRoundIds = expandMassFirePairedRoundIds(existing.mission, [
      ...deletedCorrectionIds,
      ...deletedObservationIds,
    ]);
    const recheck = await rewindGunEvidenceSuffixState({
      tx,
      missionId: existing.mission.id,
      rounds: scopedRounds,
      fromShotNumber: rewoundFromShot,
      firingPointId: roundContext.firingPointId,
      firingUnitId: roundContext.firingUnitId,
      executionId: roundContext.executionId,
    });
    if (deletedRoundIds.length) {
      await tx.missionRound.deleteMany({ where: { id: { in: deletedRoundIds } } });
    }
    return {
      recheck,
      rewoundFromShot,
      deletedRoundIds,
      deletedObservationIds,
      worksheetSyncRequired: true,
    };
  }, { isolationLevel: 'Serializable' });
  const payload = {
    missionId: existing.mission.id,
    roundId: req.params.roundId,
    deletedRoundId: req.params.roundId,
    rewoundFromShot: result.rewoundFromShot,
    deletedRoundIds: result.deletedRoundIds,
    deletedObservationIds: result.deletedObservationIds,
    deletedFireEventIds: result.recheck?.invalidatedFireEventIds || [],
    deletedDispatchIds: result.recheck?.invalidatedDispatchIds || [],
    updatedCommandIds: (result.recheck?.updatedCommands || []).map((command) => command.id),
    worksheetSyncRequired: result.worksheetSyncRequired,
    recheck: publicGunEvidenceRecheck(result.recheck),
  };
  (result.recheck?.updatedCommands || []).forEach((command) => gunlineRoutes.broadcastGunlineCommand(command));
  if (result.recheck) {
    req.io.to(existing.mission.scenarioId).emit('gunline:commands:updated', {
      scenarioId: existing.mission.scenarioId,
      missionId: existing.mission.id,
      action: 'round-deleted-rewind',
      invalidatedShotNumber: result.recheck.invalidatedShotNumber,
      deletedRoundIds: result.deletedRoundIds,
    });
  }
  if (result.updatedRound) {
    req.io.to(existing.mission.scenarioId).emit('round:updated', {
      missionId: existing.mission.id,
      round: result.updatedRound,
      rounds: [result.updatedRound],
    });
  } else {
    req.io.to(existing.mission.scenarioId).emit('round:deleted', payload);
  }
  res.json({ ok: true, ...payload });
});

// Cancel the canonical EOM lifecycle. Mass Fire closes/reopens as one group;
// ordinary Fire Orders retain the exact Mission + Unit + FP pair behavior.
router.delete('/:id/end-of-mission', requireRole('ADMIN', 'FDO', 'COMPUTER'), async (req, res) => {
  const requestedContext = normalizeMissionRoundContext({
    firingPointId: req.query.firingPointId,
    firingUnitId: req.query.firingUnitId,
  });
  const eventId = randomUUID();
  const occurredAt = new Date();

  let result;
  try {
    result = await runSerializableTransactionWithRetry(prisma, async (tx) => {
      const mission = await tx.fireMission.findUnique({
        where: { id: req.params.id },
        include: missionInclude,
      });
      if (!mission) throw Object.assign(new Error('Mission not found'), { status: 404 });
      const { context } = await assertOperationalExecutionAuthority(
        tx,
        mission,
        requestedContext,
        req.user,
      );
      const lifecycle = resolveEndOfMissionLifecycle(mission, context);
      if (lifecycle.eomScope === 'GROUP' && req.user.role !== 'ADMIN') {
        if (req.user.role !== 'FDO') {
          throw Object.assign(new Error('การยกเลิก EOM ของ Mass Fire ทำได้เฉพาะ ADMIN หรือ FDO เจ้าของ Higher FDC'), {
            status: 403,
            code: 'MASS_FIRE_EOM_CANCEL_FORBIDDEN',
          });
        }
        const higherStation = await tx.fireStation.findFirst({
          where: { id: lifecycle.higherFireStationId, scenarioId: mission.scenarioId },
          select: {
            id: true,
            matchedUserId: true,
            ownerAssignments: { select: { userId: true } },
          },
        });
        if (!higherStation || !stationOwnerUserIds(higherStation).includes(String(req.user.id))) {
          throw Object.assign(new Error('ไม่มีสิทธิ์ยกเลิก EOM ของ Mass Fire กลุ่มนี้'), {
            status: 403,
            code: 'MASS_FIRE_EOM_CANCEL_FORBIDDEN',
          });
        }
      }
      const lifecycleContextKeys = new Set(lifecycle.contexts.map(eomContextKey));
      const eomRounds = (mission.rounds || []).filter((round) => (
        isEndOfMissionRound(round) && lifecycleContextKeys.has(eomContextKey(round))
      ));
      if (!eomRounds.length) {
        throw Object.assign(new Error('ไม่พบสถานะ EOM ของ Unit/FP หรือ Mass Fire กลุ่มที่เลือก กรุณาโหลดข้อมูลล่าสุด'), {
          status: 409,
          code: 'EOM_NOT_FOUND',
        });
      }

      const deletedRoundIds = eomRounds.map((round) => String(round.id));
      await tx.missionRound.deleteMany({ where: { id: { in: deletedRoundIds } } });

      for (const lifecycleContext of lifecycle.contexts) {
        const executionId = String(lifecycleContext?.executionId || '').trim();
        if (!executionId) continue;
        await tx.fireOrderExecution.updateMany({
          where: { id: executionId, status: 'END_OF_MISSION' },
          data: { status: 'ACTIVE', endedAt: null },
        });
        await tx.missionFiringPointSetup.updateMany({
          where: {
            missionId: mission.id,
            firingUnitId: lifecycleContext.firingUnitId,
            firingPointId: lifecycleContext.firingPointId,
            latestFireOrderExecutionId: executionId,
          },
          data: { activeFireOrderExecutionId: executionId },
        });
      }

      const remainingRounds = (mission.rounds || []).filter((round) => !deletedRoundIds.includes(String(round.id)));
      const remainingEomRounds = remainingRounds.filter(isEndOfMissionRound);
      const hasIssuedFireOrder = Boolean(
        jsonObjectOrNull(mission.fireOrder)
        || (mission.firingPointSetups || []).some((setup) => getSetupIssuedFireOrder(setup))
      );
      const hasSetup = Boolean((mission.firingPointSetups || []).length || jsonObjectOrNull(mission.computedData));
      const issuedContextKeys = new Set((mission.firingPointSetups || [])
        .filter((setup) => {
          const setupContext = normalizeMissionRoundContext(setup);
          return hasMissionRoundContext(setupContext)
            && fireOrderMatchesExecution(
              getSetupIssuedFireOrder(setup),
              setupContext.firingUnitId,
              setupContext.firingPointId,
            );
        })
        .map((setup) => eomContextKey({
          ...setup,
          executionId: setup.activeFireOrderExecutionId || getSetupIssuedFireOrder(setup)?.executionId,
        })));
      const remainingEomKeys = new Set(remainingEomRounds.map(eomContextKey));
      const allIssuedContextsComplete = issuedContextKeys.size > 0
        && [...issuedContextKeys].every((key) => remainingEomKeys.has(key));
      const status = allIssuedContextsComplete
        ? 'END_OF_MISSION'
        : previousMissionStatusForEom({
            missionStatus: mission.status,
            rounds: eomRounds,
            hasIssuedFireOrder,
            hasSetup,
          });
      const updatedMission = await tx.fireMission.update({
        where: { id: mission.id },
        data: { status },
        include: missionInclude,
      });
      const gunEomAlerts = await createLifecycleGunEndOfMissionAlerts(tx, {
        mission: updatedMission,
        eomResults: lifecycle.contexts.map((lifecycleContext) => ({ context: lifecycleContext })),
        sourceId: eventId,
        cancelled: true,
        occurredAt,
      });

      return {
        mission: updatedMission,
        context,
        lifecycle,
        status,
        deletedRoundIds,
        deletedEomRounds: eomRounds,
        remainingEomContexts: uniqueEomContexts(remainingEomRounds),
        gunEomAlerts,
      };
    });
  } catch (error) {
    if (error?.status) return res.status(error.status).json({ error: error.message, code: error.code });
    if (error?.code === 'P2034') {
      return res.status(409).json({
        error: 'สถานะ EOM ถูกแก้พร้อมกัน กรุณาโหลดข้อมูลล่าสุด',
        code: 'EOM_CANCEL_CONFLICT',
      });
    }
    throw error;
  }

  const payload = {
    eventId,
    scenarioId: result.mission.scenarioId,
    missionId: result.mission.id,
    firingPointId: result.context.firingPointId,
    firingUnitId: result.context.firingUnitId,
    eomScope: result.lifecycle.eomScope,
    massFireGroupId: result.lifecycle.massFireGroupId,
    affectedEomContexts: result.lifecycle.contexts,
    deletedRoundIds: result.deletedRoundIds,
    deletedEomRounds: result.deletedEomRounds,
    status: result.status,
    remainingEomContexts: result.remainingEomContexts,
    remainingEomContextCount: result.remainingEomContexts.length,
    worksheetSyncRequired: true,
  };
  req.io.to(result.mission.scenarioId).emit('round:deleted', payload);
  req.io.to(result.mission.scenarioId).emit('mission:status', {
    ...payload,
    mission: result.mission,
  });
  await Promise.all((result.gunEomAlerts || [])
    .filter((item) => item.changed)
    .map((item) => emitOperationalAlert(req.io, prisma, item.alert)));
  res.locals.entityChange = {
    scenarioId: result.mission.scenarioId,
    entityType: 'round',
    entityId: result.deletedRoundIds[0] || result.mission.id,
    action: 'eom-cancelled',
  };
  return res.json({ ok: true, mission: result.mission, ...payload });
});

// Update mission status (EOM, FFE, etc.)
router.put('/:id/status', requireRole('ADMIN', 'FDO', 'COMPUTER', 'OBSERVER'), async (req, res) => {
  const { status } = req.body;
  if (req.user?.role === 'OBSERVER' && status !== 'END_OF_MISSION') {
    return res.status(403).json({ error: 'Observer can set END_OF_MISSION only' });
  }
  const access = await ensureObserverMissionScenarioAccess(prisma, req, res, req.params.id);
  if (!access.allowed) return;
  let mission;
  let eomRound = null;
  let eomRounds = [];
  let eomCreated = false;
  let eomUpdated = false;
  let eomScope = null;
  let massFireGroupIdValue = null;
  let affectedEomContexts = [];
  let gunEomAlerts = [];
  let observerAlert = null;
  const observerAlertId = isObserverUser(req) ? randomUUID() : null;

  if (status === 'END_OF_MISSION') {
    const finalized = await prisma.$transaction(async (tx) => {
      const existing = await tx.fireMission.findUnique({
        where: { id: req.params.id },
        include: {
          ...missionInclude,
          scenario: true,
        },
      });
      if (!existing) throw Object.assign(new Error('Mission not found'), { status: 404 });

      if (isObserverUser(req) && isObserverRecordMission(existing)) {
        const observerSignal = buildCanonicalObserverFireSignal(existing, req.body || {});
        if (Number(observerSignal.latestConfirmedShot || 0) > 0 && !observerSignal.canSubmitEndOfMission) {
          const hasPendingObservation = (observerSignal.pendingObservationShots || []).length > 0;
          return {
            blocked: true,
            status: 409,
            error: hasPendingObservation
              ? 'ต้องบันทึกผลการตรวจของทุกนัดในชุดยิงให้ครบก่อนจบภารกิจ'
              : 'ต้องรอให้ยิงครบทุกนัดในชุดยิงก่อนจบภารกิจ',
            code: hasPendingObservation ? 'OBSERVATIONS_INCOMPLETE' : 'SHOT_GROUP_INCOMPLETE',
          };
        }
      }

      const requestedContext = isObserverUser(req)
        ? normalizeMissionRoundContext(buildCanonicalObserverFireSignal(existing, req.body || {}))
        : normalizeMissionRoundContext(req.body || {});
      const resolved = isObserverUser(req)
        ? await assertCanonicalExecutionSetup(tx, existing, requestedContext)
        : await assertOperationalExecutionAuthority(tx, existing, requestedContext, req.user);
      const context = resolved.context;
      const result = await finalizeEndOfMissionInTransaction(tx, existing, context, existing.rounds || []);
      const alerts = result.eomCreated || result.eomUpdated
        ? await createLifecycleGunEndOfMissionAlerts(tx, {
            mission: result.mission,
            eomResults: result.changedEomResults,
          })
        : [];
      const alert = observerAlertId ? await createObserverMissionAlert(tx, {
        id: observerAlertId,
        mission: result.mission,
        sourceUserId: req.user.id,
        eventType: 'END_OF_MISSION',
        executionContext: context,
      }) : null;
      return { ...result, observerAlert: alert, gunEomAlerts: alerts };
    }, {
      isolationLevel: 'Serializable',
    });
    if (finalized.blocked) {
      return res.status(finalized.status).json({ error: finalized.error, code: finalized.code });
    }
    mission = finalized.mission;
    eomRound = finalized.eomRound;
    eomRounds = finalized.eomRounds || [];
    eomCreated = finalized.eomCreated;
    eomUpdated = finalized.eomUpdated;
    eomScope = finalized.eomScope;
    massFireGroupIdValue = finalized.massFireGroupId;
    affectedEomContexts = finalized.affectedEomContexts || [];
    gunEomAlerts = finalized.gunEomAlerts || [];
    observerAlert = finalized.observerAlert || null;
  } else {
    const existing = await prisma.fireMission.findUnique({
      where: { id: req.params.id },
      include: missionInclude,
    });
    if (!existing) return res.status(404).json({ error: 'Mission not found' });
    try {
      await assertOperationalExecutionAuthority(
        prisma,
        existing,
        normalizeMissionRoundContext(req.body || {}),
        req.user,
      );
    } catch (error) {
      return res.status(error.status || 403).json({ error: error.message, code: error.code });
    }
    mission = await prisma.fireMission.update({
      where: { id: req.params.id },
      data: { status },
      include: missionInclude,
    });
  }

  if (eomCreated || eomUpdated) {
    req.io.to(mission.scenarioId).emit('round:updated', {
      eventId: randomUUID(),
      scenarioId: mission.scenarioId,
      missionId: mission.id,
      round: eomRound,
      rounds: eomRounds,
      worksheetSyncRequired: true,
      eomScope,
      massFireGroupId: massFireGroupIdValue,
      affectedEomContexts,
    });
  }
  req.io.to(mission.scenarioId).emit('mission:status', {
    missionId: mission.id,
    status: mission.status,
    mission,
    worksheetSyncRequired: status === 'END_OF_MISSION',
    eomScope,
    massFireGroupId: massFireGroupIdValue,
    affectedEomContexts,
  });
  if (observerAlert) await emitObserverMissionAlert(prisma, req.io, observerAlert);
  await Promise.all(gunEomAlerts
    .filter((item) => item.changed)
    .map((item) => emitOperationalAlert(req.io, prisma, item.alert)));
  const publicMission = isObserverUser(req) ? publicObserverMission(mission) : mission;
  res.json(status === 'END_OF_MISSION' ? {
    ...publicMission,
    eomScope,
    massFireGroupId: massFireGroupIdValue,
    affectedEomContexts,
    eomRoundIds: eomRounds.map((round) => round.id),
    eomRounds: isObserverUser(req) ? eomRounds.map(publicObserverRound) : eomRounds,
  } : publicMission);
});

// ─── Firing Sheets ───────────────────────────────────────────────────────────

router.get('/:id/firing-sheets', async (req, res) => {
  const access = await ensureObserverMissionScenarioAccess(prisma, req, res, req.params.id);
  if (!access.allowed) return;
  const [mission, sheets] = await Promise.all([
    prisma.fireMission.findUnique({
      where: { id: req.params.id },
      include: { rounds: { orderBy: [{ firedAt: 'asc' }, { roundSeq: 'asc' }] } },
    }),
    prisma.firingSheet.findMany({
      where: { missionId: req.params.id },
      orderBy: { createdAt: 'asc' },
    }),
  ]);
  const projected = sheets.map((sheet) => projectMassFireRecordRows(sheet, mission || {}));
  projected.sort((left, right) => {
    const leftMass = left?.fireOrder?.massFire;
    const rightMass = right?.fireOrder?.massFire;
    if (leftMass?.groupId && leftMass.groupId === rightMass?.groupId) {
      const order = (meta) => String(meta?.role || '').toUpperCase() === 'HIGHER'
        ? 2
        : Number(meta?.orderIndex || 0);
      return order(leftMass) - order(rightMass);
    }
    return new Date(left.createdAt || 0).getTime() - new Date(right.createdAt || 0).getTime();
  });
  res.json(projected);
});

function publicGunEvidenceDispatch(dispatch) {
  if (!dispatch) return null;
  return {
    id: dispatch.id,
    roundId: dispatch.roundId,
    firingSheetId: dispatch.firingSheetId,
    firingUnitId: dispatch.firingUnitId,
    firingPointId: dispatch.firingPointId,
    version: dispatch.version,
    sourceSignature: dispatch.sourceSignature,
    payload: dispatch.payload,
    sentAt: dispatch.sentAt,
    sentBy: dispatch.sentBy || null,
  };
}

function publicGunEvidenceRecheck(recheck) {
  if (!recheck) return null;
  return {
    invalidatedShotNumber: recheck.invalidatedShotNumber,
    affectedRoundIds: recheck.affectedRoundIds,
    invalidatedFireEventIds: recheck.invalidatedFireEventIds,
    invalidatedDispatchIds: recheck.invalidatedDispatchIds,
    updatedCommandIds: (recheck.updatedCommands || []).map((command) => command.id),
  };
}

function buildInitialFfePriorDispatch(mission, firingSheet) {
  if (!isFireForEffectMission(mission)) return null;
  const roundsPerGun = getObserverInitialShotCount(mission);
  const [record] = buildGunlineRecordRowsFromSheet(firingSheet, {
    warningOrder: 'FIRE FOR EFFECT',
    roundsPerGun,
    method: String(roundsPerGun),
  }, []);
  if (!record) return null;
  return {
    payload: {
      initialFireForEffect: true,
      unitToFire: mission?.fireOrder?.unitToFire || null,
      record,
    },
  };
}

async function loadGunEvidenceContext(missionId, sheetId, client = prisma) {
  const [mission, firingSheet] = await Promise.all([
    client.fireMission.findUnique({
      where: { id: missionId },
      include: {
        rounds: { orderBy: { roundSeq: 'asc' } },
        firingPointSetups: true,
        fireEvents: { orderBy: { firedAt: 'desc' } },
      },
    }),
    client.firingSheet.findUnique({ where: { id: sheetId } }),
  ]);
  if (!mission) return { error: 'Mission not found', status: 404 };
  if (!firingSheet || String(firingSheet.missionId) !== String(mission.id)) {
    return { error: 'Firing Sheet ไม่อยู่ในภารกิจนี้', status: 404 };
  }
  const relationalFiringPointId = String(firingSheet.firingPointId || '');
  const relationalFiringUnitId = String(firingSheet.firingUnitId || '');
  if (!relationalFiringPointId || !relationalFiringUnitId) {
    return {
      error: 'Firing Sheet นี้ยังไม่มี canonical Unit + FP identity',
      status: 409,
      code: 'FIRING_SHEET_CONTEXT_REQUIRED',
    };
  }
  const orderFiringPointId = String(getFireOrderFiringPointId(firingSheet.fireOrder || {}) || '');
  const orderFiringUnitId = String(getFireOrderFiringUnitId(firingSheet.fireOrder || {}) || '');
  if (orderFiringPointId !== relationalFiringPointId || orderFiringUnitId !== relationalFiringUnitId) {
    return {
      error: 'Firing Sheet identity ไม่ตรงกับ Fire Order snapshot',
      status: 409,
      code: 'FIRING_SHEET_CONTEXT_MISMATCH',
    };
  }
  const setup = mission.firingPointSetups.find((item) => (
    setupMatchesExecution(item, relationalFiringUnitId, relationalFiringPointId)
  )) || null;
  const setupOrder = getSetupIssuedFireOrder(setup);
  if (!setup || !fireOrderMatchesExecution(setupOrder, relationalFiringUnitId, relationalFiringPointId)) {
    return {
      error: 'ไม่พบ Fire Order setup ที่ออกให้ Unit + FP ของ Firing Sheet นี้',
      status: 409,
      code: 'FIRING_SHEET_SETUP_NOT_ISSUED',
    };
  }
  const expectedIdentity = getFiringSheetIdentity(mission.id, firingSheet.fireOrder || {});
  if (!expectedIdentity || (firingSheet.contextKey && firingSheet.contextKey !== expectedIdentity.contextKey)) {
    return {
      error: 'Firing Sheet canonical identity ไม่ตรงกับ execution context',
      status: 409,
      code: 'FIRING_SHEET_IDENTITY_MISMATCH',
    };
  }
  return {
    mission,
    firingSheet: projectMassFireRecordRows(firingSheet, mission),
    setup,
    executionContext: {
      firingPointId: relationalFiringPointId,
      firingUnitId: relationalFiringUnitId,
      executionId: String(firingSheet.executionId || firingSheet.fireOrder?.executionId || ''),
    },
  };
}

async function buildGunEvidenceRows({ mission, firingSheet, executionContext }, client = prisma) {
  const sheetFiringPointId = executionContext.firingPointId;
  const sheetFiringUnitId = executionContext.firingUnitId;
  const scopedRounds = scopeMissionRounds(mission.rounds, {
    firingPointId: sheetFiringPointId,
    firingUnitId: sheetFiringUnitId,
    executionId: executionContext.executionId,
  });
  const dispatches = sheetFiringPointId
    ? await client.missionRoundGunDispatch.findMany({
      where: {
        missionId: mission.id,
        firingSheetId: firingSheet.id,
        firingPointId: sheetFiringPointId,
        firingUnitId: sheetFiringUnitId,
      },
      include: { sentBy: { select: { id: true, displayName: true, username: true } } },
      orderBy: [{ version: 'desc' }, { sentAt: 'desc' }],
    })
    : [];
  const latestByRound = new Map();
  dispatches.forEach((dispatch) => {
    if (!latestByRound.has(dispatch.roundId)) latestByRound.set(dispatch.roundId, dispatch);
  });
  const correctionEntries = buildCorrectionShotEntries(
    scopedRounds.filter(isGunEvidenceCorrectionRound),
    { initialShotNumber: getObserverInitialShotCount(mission) },
  );
  const previousRoundById = new Map();
  correctionEntries.forEach((entry, index) => {
    previousRoundById.set(String(entry.round.id), correctionEntries[index - 1]?.round || null);
  });
  const scopedFireEvents = executionContext.executionId
    ? mission.fireEvents.filter((event) => String(event.executionId || '') === executionContext.executionId)
    : mission.fireEvents;
  return scopedRounds.map((round) => {
    const previousRound = previousRoundById.get(String(round.id));
    const priorDispatch = previousRound
      ? latestByRound.get(previousRound.id) || null
      : isRepeatFireRound(round)
        ? buildInitialFfePriorDispatch(mission, firingSheet)
        : null;
    const builtSource = buildGunEvidenceSource({
      round,
      rounds: scopedRounds,
      firingSheet,
      priorDispatch,
    });
    const source = isFireForEffectMission(mission) && !isRepeatFireRound(round)
      ? { eligible: false, reason: 'FIRE FOR EFFECT ส่งต่อได้เฉพาะ Record ยิงซ้ำ' }
      : builtSource;
    const latest = latestByRound.get(round.id) || null;
    const fireState = source.eligible
      ? getGunEvidenceFireState({
        round,
        source,
        latestDispatch: latest,
        fireEvents: scopedFireEvents,
      })
      : { fired: false, requiresRecheck: false };
    return {
      roundId: round.id,
      dispatchRequired: round.gunDispatchRequired === true,
      eligible: source.eligible,
      code: source.code || null,
      reason: source.reason || null,
      computationSourceSignature: buildMassFireRoundComputationSignature(
        round,
        firingSheet.fireOrder || {},
      ),
      shotNumber: source.shotNumber || null,
      currentSignature: source.signature || null,
      stale: Boolean(latest && source.signature && latest.sourceSignature !== source.signature),
      fired: fireState.fired,
      requiresRecheck: fireState.requiresRecheck,
      latest: publicGunEvidenceDispatch(latest),
    };
  });
}

async function assertMassFireSheetDispatchAuthority(client, { mission, firingSheet, actor }) {
  const massFire = firingSheet?.fireOrder?.massFire;
  if (String(massFire?.role || '').toUpperCase() !== 'MEMBER') return;
  if (String(actor?.role || '').toUpperCase() === 'ADMIN') return;
  if (!actor?.id || !['FDO', 'COMPUTER'].includes(String(actor?.role || '').toUpperCase())) {
    throw Object.assign(new Error('ไม่มีสิทธิ์ส่งหลักฐานของ Mass Fire member'), {
      status: 403,
      code: 'MASS_FIRE_EVIDENCE_FORBIDDEN',
    });
  }

  const firingUnitId = String(firingSheet.firingUnitId || '');
  const member = massFireMembers(firingSheet.fireOrder).find((item) => (
    String(item?.firingUnitId || '') === String(firingUnitId || '')
  )) || null;
  let directFireStationId = String(member?.fireStationId || '');
  if (!directFireStationId && firingUnitId) {
    const unit = await client.firingUnit.findFirst({
      where: { id: String(firingUnitId), scenarioId: mission.scenarioId },
      select: { fireStationId: true },
    });
    directFireStationId = String(unit?.fireStationId || '');
  }
  const allowedStationIds = [...new Set([
    String(massFire?.higherFireStationId || ''),
    directFireStationId,
  ].filter(Boolean))];
  const stations = allowedStationIds.length
    ? await client.fireStation.findMany({
        where: { id: { in: allowedStationIds }, scenarioId: mission.scenarioId },
        include: { ownerAssignments: { select: { userId: true } } },
      })
    : [];
  if (!stations.some((station) => stationOwnerUserIds(station).includes(String(actor.id)))) {
    throw Object.assign(new Error('ต้องเป็นเจ้าของ Higher FDC หรือ FDC ของหน่วยยิงจึงจะส่งหลักฐานได้'), {
      status: 403,
      code: 'MASS_FIRE_EVIDENCE_OWNERSHIP_REQUIRED',
    });
  }
}

async function assertFiringSheetMutationAuthority(client, { mission, firingSheet, actor }) {
  if (firingSheet?.firingUnitId && firingSheet?.firingPointId) {
    await assertOperationalExecutionAuthority(client, mission, {
      firingUnitId: firingSheet.firingUnitId,
      firingPointId: firingSheet.firingPointId,
    }, actor);
    await assertMassFireSheetDispatchAuthority(client, { mission, firingSheet, actor });
    return;
  }
  if (String(firingSheet?.sheetKind || '').toUpperCase() === 'MASS_HIGHER') {
    if (String(actor?.role || '').toUpperCase() === 'ADMIN') return;
    const higherFireStationId = String(firingSheet?.fireOrder?.massFire?.higherFireStationId || '');
    const station = higherFireStationId ? await client.fireStation.findFirst({
      where: { id: higherFireStationId, scenarioId: mission.scenarioId },
      include: { ownerAssignments: { select: { userId: true } } },
    }) : null;
    if (station && stationOwnerUserIds(station).includes(String(actor?.id || ''))) return;
    throw Object.assign(new Error('ต้องเป็นเจ้าของ Higher FDC จึงจะแก้ไขแผ่นรวมได้'), {
      status: 403,
      code: 'MASS_FIRE_HIGHER_SHEET_FORBIDDEN',
    });
  }
  if (String(actor?.role || '').toUpperCase() !== 'ADMIN') {
    throw Object.assign(new Error('Firing Sheet เดิมไม่มี canonical Unit/FP owner'), {
      status: 409,
      code: 'FIRING_SHEET_CONTEXT_REQUIRED',
    });
  }
}

function observerMessageTargetLabel(mission = {}) {
  return String(
    mission.targetNumber
    || mission.cff?.targetNumber
    || (mission.cffNumber ? `CFF#${mission.cffNumber}` : '')
  ).trim();
}

function observerMessageUnitLabel(unit = {}) {
  return String(unit.shortName || unit.unitName || unit.callSign || '').trim();
}

router.post('/:id/firing-sheets/:sheetId/observer-message', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  const access = await ensureObserverMissionScenarioAccess(prisma, req, res, req.params.id);
  if (!access.allowed) return;

  const firingSheet = await prisma.firingSheet.findFirst({
    where: { id: req.params.sheetId, missionId: req.params.id },
    include: {
      mission: {
        include: {
          firingPointSetups: true,
          scenario: {
            select: {
              firingUnits: {
                select: { id: true, callSign: true, unitName: true, shortName: true },
                orderBy: { createdAt: 'asc' },
              },
            },
          },
        },
      },
    },
  });
  if (!firingSheet) return res.status(404).json({ error: 'Firing Sheet not found' });

  try {
    await assertFiringSheetMutationAuthority(prisma, {
      mission: firingSheet.mission,
      firingSheet,
      actor: req.user,
    });
  } catch (error) {
    return res.status(error.status || 403).json({ error: error.message, code: error.code });
  }

  const rounds = Number(req.body?.rounds);
  if (!Number.isInteger(rounds) || rounds < 1 || rounds > 99) {
    return res.status(400).json({ error: 'จำนวนนัดต้องอยู่ระหว่าง 1–99', code: 'OBSERVER_MESSAGE_ROUNDS_INVALID' });
  }
  const changeRequest = String(req.body?.changeRequest || '').trim();
  if (changeRequest.length > 500) {
    return res.status(400).json({ error: 'ข้อความต้องไม่เกิน 500 ตัวอักษร', code: 'OBSERVER_MESSAGE_TOO_LONG' });
  }
  const targetNumber = observerMessageTargetLabel(firingSheet.mission);
  if (!targetNumber) {
    return res.status(409).json({ error: 'ไม่พบหมายเลขเป้าหมายของ Firing Sheet', code: 'OBSERVER_MESSAGE_TARGET_REQUIRED' });
  }

  const allUnits = firingSheet.mission.scenario?.firingUnits || [];
  const unitById = new Map(allUnits.map((unit) => [String(unit.id), unit]));
  const massFire = firingSheet.fireOrder?.massFire || null;
  const groupId = String(firingSheet.massFireGroupId || massFire?.groupId || '').trim();
  const massMembers = groupId ? massFireMembers(firingSheet.fireOrder || {}) : [];
  let unitToFireName = '';
  let firingUnits = [];
  let memberContexts = [];

  if (groupId) {
    unitToFireName = String(massFire?.unitToFireName || firingSheet.fireOrder?.unitToFireName || '').trim();
    if (!massMembers.length) {
      return res.status(409).json({
        error: 'ไม่พบ Unit + FP ของ Mass Fire',
        code: 'OBSERVER_MESSAGE_MASS_CONTEXT_REQUIRED',
      });
    }
    firingUnits = massMembers.map((member) => {
      const unit = unitById.get(String(member.firingUnitId || ''));
      return unit ? { id: unit.id, label: observerMessageUnitLabel(unit) } : null;
    }).filter((unit) => unit?.id && unit?.label);
    memberContexts = massMembers.map((member) => ({
      firingUnitId: String(member.firingUnitId || '').trim(),
      firingPointId: String(member.firingPointId || '').trim(),
    })).filter((context) => context.firingUnitId && context.firingPointId);
    if (firingUnits.length !== massMembers.length || memberContexts.length !== massMembers.length) {
      return res.status(409).json({
        error: 'ข้อมูล Unit + FP ของ Mass Fire ไม่ครบ',
        code: 'OBSERVER_MESSAGE_MASS_CONTEXT_INVALID',
      });
    }
  } else {
    const selectedUnitId = String(req.body?.firingUnitId || firingSheet.firingUnitId || '').trim();
    const selectedUnit = unitById.get(selectedUnitId);
    if (!selectedUnit) {
      return res.status(400).json({ error: 'หน่วยที่จะยิงไม่อยู่ใน Scenario นี้', code: 'OBSERVER_MESSAGE_UNIT_INVALID' });
    }
    firingUnits = [{ id: selectedUnit.id, label: observerMessageUnitLabel(selectedUnit) }];
    unitToFireName = observerMessageUnitLabel(selectedUnit);
    if (firingSheet.firingUnitId && firingSheet.firingPointId) {
      memberContexts = [{
        firingUnitId: String(firingSheet.firingUnitId),
        firingPointId: String(firingSheet.firingPointId),
      }];
    }
  }

  const sentAt = new Date().toISOString();
  const observerMessage = {
    id: randomUUID(),
    missionId: firingSheet.missionId,
    executionId: groupId ? null : (firingSheet.executionId || null),
    massFireGroupId: groupId || null,
    targetNumber,
    unitToFireName,
    firingUnits,
    memberContexts,
    changeRequest,
    rounds,
    sentAt,
    sentBy: {
      id: req.user?.id || null,
      displayName: req.user?.displayName || req.user?.username || null,
      role: req.user?.role || null,
    },
  };

  const targetSheets = groupId
    ? await prisma.firingSheet.findMany({
        where: { missionId: firingSheet.missionId, massFireGroupId: groupId },
        select: { id: true, cellValues: true },
      })
    : [{ id: firingSheet.id, cellValues: firingSheet.cellValues }];
  if (!targetSheets.length) {
    return res.status(409).json({ error: 'ไม่พบ Firing Sheet ที่จะส่งข่าว', code: 'OBSERVER_MESSAGE_SHEET_REQUIRED' });
  }

  await prisma.$transaction(targetSheets.map((sheet) => prisma.firingSheet.update({
    where: { id: sheet.id },
    data: {
      observerMessage,
      cellValues: { ...(sheet.cellValues || {}), 110: '✎' },
    },
  })));

  res.locals.entityChange = {
    scenarioId: firingSheet.mission.scenarioId,
    entityType: 'firing-sheet',
    entityId: firingSheet.id,
    action: 'observer-message-sent',
  };
  req.io?.to(firingSheet.mission.scenarioId).emit('firing-sheet:updated', {
    scenarioId: firingSheet.mission.scenarioId,
    missionId: firingSheet.missionId,
    firingSheetId: firingSheet.id,
    massFireGroupId: groupId || null,
    action: 'observer-message-sent',
  });
  req.io?.refreshObservers?.(
    firingSheet.mission.scenarioId,
    `observer-message:${observerMessage.id}`,
  );
  return res.status(201).json({
    message: observerMessage,
    firingSheetIds: targetSheets.map((sheet) => sheet.id),
  });
});

router.get('/:id/gun-evidence-attention', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  const access = await ensureObserverMissionScenarioAccess(prisma, req, res, req.params.id);
  if (!access.allowed) return;
  const firingUnitId = String(req.query?.firingUnitId || '').trim();
  const firingPointId = String(req.query?.firingPointId || '').trim();
  const executionId = String(req.query?.executionId || '').trim();
  if (!firingUnitId || !firingPointId) {
    return res.status(400).json({
      error: 'firingUnitId และ firingPointId จำเป็นสำหรับสถานะหลักฐานยิง',
      code: 'GUN_EVIDENCE_CONTEXT_REQUIRED',
    });
  }
  const sheets = await prisma.firingSheet.findMany({
    where: {
      missionId: req.params.id,
      firingUnitId,
      firingPointId,
      ...(executionId ? { executionId } : {}),
    },
    orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }],
    select: { id: true },
  });
  if (!sheets.length) {
    return res.json({
      missionId: req.params.id,
      firingUnitId,
      firingPointId,
      executionId: executionId || null,
      firingSheetId: null,
      attentionRequired: false,
      pendingCount: 0,
      staleCount: 0,
    });
  }
  if (!executionId && sheets.length > 1) {
    return res.status(409).json({
      error: 'พบหลาย execution สำหรับ Unit + FP นี้ กรุณาระบุ executionId',
      code: 'GUN_EVIDENCE_EXECUTION_REQUIRED',
    });
  }
  const context = await loadGunEvidenceContext(req.params.id, sheets[0].id);
  if (context.error) return res.status(context.status).json({ error: context.error, code: context.code });
  try {
    await assertFiringSheetMutationAuthority(prisma, {
      mission: context.mission,
      firingSheet: context.firingSheet,
      actor: req.user,
    });
  } catch (error) {
    return res.status(error.status || 403).json({ error: error.message, code: error.code });
  }
  const rows = await buildGunEvidenceRows(context);
  const attention = summarizeGunEvidenceAttention(rows);
  return res.json({
    missionId: context.mission.id,
    firingUnitId,
    firingPointId,
    executionId: context.executionContext.executionId || null,
    firingSheetId: context.firingSheet.id,
    ...attention,
  });
});

router.get('/:id/firing-sheets/:sheetId/gun-dispatches', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  const access = await ensureObserverMissionScenarioAccess(prisma, req, res, req.params.id);
  if (!access.allowed) return;
  const context = await loadGunEvidenceContext(req.params.id, req.params.sheetId);
  if (context.error) return res.status(context.status).json({ error: context.error, code: context.code });
  const { mission, firingSheet, executionContext } = context;
  try {
    await assertFiringSheetMutationAuthority(prisma, {
      mission,
      firingSheet,
      actor: req.user,
    });
  } catch (error) {
    return res.status(error.status || 403).json({ error: error.message, code: error.code });
  }
  const rows = await buildGunEvidenceRows({ mission, firingSheet, executionContext });
  return res.json({ missionId: mission.id, firingSheetId: firingSheet.id, rows });
});

const MASS_FIRE_COMPUTED_VALUE_KEYS = [
  'newOtlDir',
  'newChartRange',
  'newAdjRange',
  'newTableFRange',
  'newChtDf',
  'newDrift',
  'newEl',
  'newQe',
  'newDf',
  'newFsCorr',
  'newFsToFire',
  'hobCorr',
  'totalSite',
  'adjSite',
  'adjQe',
  'isTimeRound',
];

function normalizeMassFireComputedValues(input = {}) {
  const values = {};
  MASS_FIRE_COMPUTED_VALUE_KEYS.forEach((key) => {
    const value = input?.[key];
    if (key === 'isTimeRound') {
      values[key] = value === true;
      return;
    }
    if (value == null || value === '') {
      values[key] = null;
      return;
    }
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) {
      throw Object.assign(new Error(`ค่าคำนวณ ${key} ไม่ถูกต้อง`), {
        status: 400,
        code: 'INVALID_MASS_FIRE_COMPUTED_VALUE',
      });
    }
    values[key] = numeric;
  });
  if (values.newDf == null || values.newQe == null) {
    throw Object.assign(new Error('หลักฐานยังไม่มี DF/QE พร้อมยิง'), {
      status: 409,
      code: 'MASS_FIRE_COMPUTATION_INCOMPLETE',
    });
  }
  return values;
}

router.put('/:id/firing-sheets/:sheetId/rounds/:roundId/computed', requireRole('ADMIN', 'FDO', 'COMPUTER'), async (req, res) => {
  try {
    const result = await prisma.$transaction(async (tx) => {
      const context = await loadGunEvidenceContext(req.params.id, req.params.sheetId, tx);
      if (context.error) {
        throw Object.assign(new Error(context.error), { status: context.status, code: context.code });
      }
      const { mission, firingSheet, executionContext } = context;
      if (String(firingSheet?.fireOrder?.massFire?.role || '').toUpperCase() !== 'MEMBER') {
        throw Object.assign(new Error('บันทึกค่าคำนวณได้เฉพาะ Firing Sheet ของหน่วยยิง'), {
          status: 409,
          code: 'MASS_FIRE_MEMBER_SHEET_REQUIRED',
        });
      }
      await assertMassFireSheetDispatchAuthority(tx, {
        mission,
        firingSheet,
        actor: req.user,
      });

      const round = (mission.rounds || []).find((item) => (
        String(item.id) === String(req.params.roundId)
      ));
      if (!round) {
        throw Object.assign(new Error('ไม่พบ Record ที่ต้องคำนวณ'), { status: 404 });
      }
      if (!isGunEvidenceCorrectionRound(round)
        || round?.corrections?.noFire === true
        || String(round?.corrections?.fireType || '').trim() === END_OF_MISSION_FIRE_TYPE) {
        throw Object.assign(new Error('Record นี้ไม่ใช่หลักฐานยิงที่คำนวณได้'), {
          status: 409,
          code: 'MASS_FIRE_ROUND_NOT_COMPUTABLE',
        });
      }

      const firingPointId = executionContext.firingPointId;
      const firingUnitId = executionContext.firingUnitId;
      if (!firingPointId || !firingUnitId
        || String(round.firingPointId || '') !== firingPointId
        || String(round.firingUnitId || '') !== firingUnitId) {
        throw Object.assign(new Error('Record ไม่ตรงกับ Unit/FP ของ Firing Sheet'), {
          status: 409,
          code: 'MASS_FIRE_ROUND_CONTEXT_MISMATCH',
        });
      }

      const expectedSignature = buildMassFireRoundComputationSignature(
        round,
        firingSheet.fireOrder || {},
      );
      if (!req.body?.sourceSignature
        || String(req.body.sourceSignature) !== expectedSignature) {
        throw Object.assign(new Error('ข้อมูลผลการแก้เปลี่ยนแล้ว กรุณาคำนวณใหม่'), {
          status: 409,
          code: 'MASS_FIRE_COMPUTATION_STALE',
        });
      }
      const values = normalizeMassFireComputedValues(req.body?.computed?.values || req.body?.computed || {});
      const computed = {
        version: 1,
        source: 'MASS_FIRE_MEMBER_FIRING_SHEET',
        massFireSourceSignature: expectedSignature,
        values,
      };
      const unchanged = JSON.stringify(round.computed || null) === JSON.stringify(computed);
      const savedRound = unchanged
        ? round
        : await tx.missionRound.update({
          where: { id: round.id },
          data: { computed },
        });
      return { mission, firingSheet, round: savedRound, computed, unchanged };
    });

    if (!result.unchanged) {
      req.io?.to(result.mission.scenarioId).emit('round:updated', {
        missionId: result.mission.id,
        round: result.round,
        massFireComputation: true,
      });
      req.io?.to(result.mission.scenarioId).emit('firing-sheet:updated', {
        scenarioId: result.mission.scenarioId,
        missionId: result.mission.id,
        firingSheetId: result.firingSheet.id,
        action: 'computed',
      });
      res.locals.entityChange = {
        scenarioId: result.mission.scenarioId,
        entityType: 'round',
        entityId: result.round.id,
        action: 'computed',
      };
    }
    return res.json({
      roundId: result.round.id,
      sourceSignature: result.computed.massFireSourceSignature,
      computed: result.computed,
      unchanged: result.unchanged,
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ error: error.message, code: error.code });
    }
    throw error;
  }
});

router.post('/:id/firing-sheets/:sheetId/rounds/:roundId/gun-dispatch', requireRole('ADMIN', 'FDO', 'COMPUTER'), async (req, res) => {
  try {
    const result = await prisma.$transaction(async (tx) => {
      const context = await loadGunEvidenceContext(req.params.id, req.params.sheetId, tx);
      if (context.error) {
        throw Object.assign(new Error(context.error), { status: context.status, code: context.code });
      }
      const { mission, firingSheet, executionContext } = context;
      await assertMassFireSheetDispatchAuthority(tx, {
        mission,
        firingSheet,
        actor: req.user,
      });
      if (String(firingSheet?.fireOrder?.massFire?.role || '').toUpperCase() !== 'MEMBER') {
        await assertMissionFiringUnitAllowed(tx, mission, executionContext.firingUnitId, req.user);
      }
      const round = mission.rounds.find((item) => String(item.id) === String(req.params.roundId));
      if (!round) throw Object.assign(new Error('ไม่พบ Record ในภารกิจนี้'), { status: 404 });
      if (!isAdjustFireMission(mission) && !isFireForEffectMission(mission)) {
        throw Object.assign(new Error('ส่งหลักฐานไป Gun ได้เฉพาะภารกิจ Adjust Fire หรือ Fire For Effect'), { status: 409 });
      }
      if (isFireForEffectMission(mission) && !isRepeatFireRound(round)) {
        throw Object.assign(new Error('FIRE FOR EFFECT ส่งต่อได้เฉพาะ Record ยิงซ้ำ'), {
          status: 409,
          code: 'FFE_ACTION_NOT_ALLOWED',
        });
      }
      const sheetFiringPointId = executionContext.firingPointId;
      const sheetFiringUnitId = executionContext.firingUnitId;
      const scopedRounds = scopeMissionRounds(mission.rounds, {
        firingPointId: sheetFiringPointId,
        firingUnitId: sheetFiringUnitId,
        executionId: executionContext.executionId,
      });
      if (!scopedRounds.some((item) => String(item.id) === String(round.id))) {
        throw Object.assign(new Error('Record นี้เป็นของ Unit/FP อื่น'), { status: 409 });
      }
      const correctionEntries = buildCorrectionShotEntries(
        scopedRounds.filter(isGunEvidenceCorrectionRound),
        { initialShotNumber: getObserverInitialShotCount(mission) },
      );
      const currentEntryIndex = correctionEntries.findIndex((entry) => String(entry.round?.id) === String(round.id));
      const previousRound = currentEntryIndex > 0 ? correctionEntries[currentEntryIndex - 1]?.round : null;
      let priorDispatch = isRepeatFireRound(round) && previousRound
        ? await tx.missionRoundGunDispatch.findFirst({
            where: {
              missionId: mission.id,
              roundId: previousRound.id,
              firingPointId: String(sheetFiringPointId),
              firingUnitId: String(sheetFiringUnitId),
            },
            orderBy: [{ version: 'desc' }, { sentAt: 'desc' }],
          })
        : null;
      if (isRepeatFireRound(round) && !priorDispatch && !previousRound) {
        priorDispatch = buildInitialFfePriorDispatch(mission, firingSheet);
      }
      const source = buildGunEvidenceSource({
        round,
        rounds: scopedRounds,
        firingSheet,
        priorDispatch,
      });
      if (!source.eligible) {
        throw Object.assign(new Error(source.reason || 'หลักฐานยังไม่พร้อมส่ง'), {
          status: 409,
          code: source.code || 'GUN_EVIDENCE_NOT_ELIGIBLE',
        });
      }
      const latestBeforeDispatch = await tx.missionRoundGunDispatch.findFirst({
        where: {
          roundId: round.id,
          firingPointId: source.firingPointId,
          firingUnitId: source.firingUnitId,
        },
        orderBy: [{ version: 'desc' }, { sentAt: 'desc' }],
      });
      const fireState = getGunEvidenceFireState({
        round,
        source,
        latestDispatch: latestBeforeDispatch,
        fireEvents: executionContext.executionId
          ? mission.fireEvents.filter((event) => String(event.executionId || '') === executionContext.executionId)
          : mission.fireEvents,
      });
      if (fireState.fired) {
        throw Object.assign(new Error(`นัดที่ ${source.shotNumber} ยิงแล้ว ไม่สามารถส่งหลักฐานชุดเดิมซ้ำ`), { status: 409 });
      }

      const firingUnit = await tx.firingUnit.findFirst({
        where: { id: source.firingUnitId, scenarioId: mission.scenarioId },
        select: { id: true, gunCount: true, gunMvvs: true },
      });
      if (!firingUnit) throw Object.assign(new Error('ไม่พบหน่วยยิงของ Firing Sheet'), { status: 409 });
      const repeatFromInitialFfe = priorDispatch?.payload?.initialFireForEffect === true;
      const repeatRecipients = isRepeatFireRound(round)
        ? priorDispatch?.payload?.recipientGunNumbers
        : null;
      const isFireForEffect = String(round?.corrections?.fireType || '').trim() === 'ยิงหาผล';
      const recipientGunNumbers = repeatFromInitialFfe
        ? getFiringUnitGunNumbers(firingUnit)
        : Array.isArray(repeatRecipients) && repeatRecipients.length
        ? repeatRecipients.map(Number)
        : isFireForEffect
          ? getFiringUnitGunNumbers(firingUnit)
          : getGunNumbersForUnitToFire(source.fireOrder.unitToFire, firingUnit);
      const recheck = fireState.requiresRecheck
        ? await rewindGunEvidenceState({
          tx,
          missionId: mission.id,
          rounds: scopedRounds,
          fromShotNumber: source.shotNumber,
          firingPointId: source.firingPointId,
          firingUnitId: source.firingUnitId,
          executionId: executionContext.executionId,
        })
        : null;
      let commands = await tx.gunlineCommand.findMany({
        where: {
          missionId: mission.id,
          ...(executionContext.executionId ? { executionId: executionContext.executionId } : {}),
          firingUnitId: source.firingUnitId,
          firingPointId: source.firingPointId,
          gunNumber: { in: recipientGunNumbers },
        },
        orderBy: { gunNumber: 'asc' },
      });
      let available = new Set(commands.map((command) => Number(command.gunNumber)));
      let missing = recipientGunNumbers.filter((gunNumber) => !available.has(Number(gunNumber)));
      if (isFireForEffect && missing.length) {
        await createGunlineCommandsForMission(tx, mission.id, {
          gunNumbers: missing,
          fireOrder: source.fireOrder,
        });
        commands = await tx.gunlineCommand.findMany({
          where: {
            missionId: mission.id,
            ...(executionContext.executionId ? { executionId: executionContext.executionId } : {}),
            firingUnitId: source.firingUnitId,
            firingPointId: source.firingPointId,
            gunNumber: { in: recipientGunNumbers },
          },
          orderBy: { gunNumber: 'asc' },
        });
        available = new Set(commands.map((command) => Number(command.gunNumber)));
        missing = recipientGunNumbers.filter((gunNumber) => !available.has(Number(gunNumber)));
      }
      if (!commands.length || missing.length) {
        throw Object.assign(new Error(`ไม่พบ Gunline command ครบตาม Unit to Fire${missing.length ? ` (ขาด G${missing.join(', G')})` : ''}`), { status: 409 });
      }

      const existing = await tx.missionRoundGunDispatch.findUnique({
        where: {
          roundId_firingPointId_sourceSignature: {
            roundId: round.id,
            firingPointId: source.firingPointId,
            sourceSignature: source.signature,
          },
        },
        include: { sentBy: { select: { id: true, displayName: true, username: true } } },
      });
      if (existing) return { mission, firingSheet, round, source, dispatch: existing, commands, recheck, idempotent: true };

      const latest = await tx.missionRoundGunDispatch.findFirst({
        where: {
          roundId: round.id,
          firingPointId: source.firingPointId,
          firingUnitId: source.firingUnitId,
        },
        orderBy: { version: 'desc' },
      });
      const version = Number(latest?.version || 0) + 1;
      const sentAt = new Date();
      const payload = {
        ...source.snapshot,
        recipientGunNumbers,
        sentAt: sentAt.toISOString(),
        sentById: req.user.id,
      };
      const dispatch = await tx.missionRoundGunDispatch.create({
        data: {
          scenarioId: mission.scenarioId,
          missionId: mission.id,
          roundId: round.id,
          firingSheetId: firingSheet.id,
          firingUnitId: source.firingUnitId,
          firingPointId: source.firingPointId,
          version,
          sourceSignature: source.signature,
          payload,
          sentById: req.user.id,
          sentAt,
        },
        include: { sentBy: { select: { id: true, displayName: true, username: true } } },
      });
      const evidenceEntry = {
        dispatchId: dispatch.id,
        version,
        sourceSignature: source.signature,
        sentAt: sentAt.toISOString(),
        record: source.record,
      };
      const updatedCommands = [];
      for (const command of commands) {
        const commandData = command.commandData || {};
        let nextCommandData = {
          ...commandData,
          gunEvidenceRows: {
            ...(commandData.gunEvidenceRows || {}),
            [round.id]: evidenceEntry,
          },
        };
        nextCommandData = withGunlineEvidenceRecord(nextCommandData, evidenceEntry);
        for (let shotNumber = source.shotSpan.start; shotNumber <= source.shotSpan.end; shotNumber += 1) {
          nextCommandData = withGunlineShotStatus(
            nextCommandData,
            shotNumber,
            'NOT_READY',
            sentAt,
            { resetProgress: true, requiredRounds: 1, completedRounds: 0 },
          );
          nextCommandData.shotStatuses[String(shotNumber)] = {
            ...nextCommandData.shotStatuses[String(shotNumber)],
            groupStartShot: source.shotSpan.start,
            groupEndShot: source.shotSpan.end,
            groupShotCount: source.shotSpan.count,
          };
        }
        updatedCommands.push(await tx.gunlineCommand.update({
          where: { id: command.id },
          data: {
            status: 'NOT_READY',
            readyAt: null,
            commandData: nextCommandData,
          },
        }));
      }
      const [staffAlert, gunAlerts] = await Promise.all([
        createStaffEvidenceAlert(tx, {
          mission,
          commands: updatedCommands,
          dispatchId: dispatch.id,
          shotNumber: source.shotNumber,
          isUpdated: version > 1 || Boolean(recheck),
          occurredAt: dispatch.sentAt,
        }),
        createGunDeliveryAlerts(tx, {
          mission,
          commands: updatedCommands,
          kind: 'EVIDENCE',
          shotNumber: source.shotNumber,
          dispatchId: dispatch.id,
          isUpdated: version > 1 || Boolean(recheck),
          occurredAt: dispatch.sentAt,
        }),
      ]);
      return {
        mission,
        firingSheet,
        round,
        source,
        dispatch,
        commands: updatedCommands,
        recheck,
        staffAlert,
        gunAlerts,
        idempotent: false,
      };
    }, { isolationLevel: 'Serializable' });

    const visibleCommands = result.commands.map((command) => ({
      ...command,
      commandData: mergeGunlinePresentationData(command.commandData || {}, result.firingSheet, result.mission.rounds),
    }));
    if (!result.idempotent) {
      const persistedAlerts = [result.staffAlert, ...(result.gunAlerts || [])]
        .filter((item) => item?.changed);
      await Promise.all(persistedAlerts.map((item) => emitOperationalAlert(req.io, prisma, item.alert)));
      try {
        await emitGunIncomingAlerts(req.io, prisma, {
          mission: result.mission,
          commands: result.commands,
          kind: 'EVIDENCE',
          shotNumber: result.source.shotNumber,
          dispatchId: result.dispatch.id,
          isUpdated: Number(result.dispatch.version || 1) > 1 || Boolean(result.recheck),
          sentAt: result.dispatch.sentAt,
        });
      } catch (alertError) {
        console.error('emit Gun evidence alert failed', alertError);
      }
    }
    const finalCommandIds = new Set(result.commands.map((command) => command.id));
    (result.recheck?.updatedCommands || [])
      .filter((command) => !finalCommandIds.has(command.id))
      .forEach((command) => gunlineRoutes.broadcastGunlineCommand(command));
    visibleCommands.forEach((command) => gunlineRoutes.broadcastGunlineCommand(command));
    req.io.to(result.mission.scenarioId).emit('gunline:commands:updated', {
      scenarioId: result.mission.scenarioId,
      missionId: result.mission.id,
      firingUnitId: result.source.firingUnitId,
      firingPointId: result.source.firingPointId,
      action: result.recheck ? 'evidence-rechecked' : result.idempotent ? 'evidence-already-sent' : 'evidence-dispatched',
      shotNumber: result.source.shotNumber,
      shotSpan: result.source.shotSpan,
      commands: visibleCommands,
    });
    res.locals.entityChange = {
      scenarioId: result.mission.scenarioId,
      entityType: 'mission-round-gun-dispatch',
      entityId: result.dispatch.id,
      action: result.idempotent ? 'unchanged' : 'created',
    };
    return res.status(result.idempotent ? 200 : 201).json({
      ok: true,
      idempotent: result.idempotent,
      shotNumber: result.source.shotNumber,
      shotSpan: result.source.shotSpan,
      groupRemainingShots: result.source.shotSpan.count,
      dispatch: publicGunEvidenceDispatch(result.dispatch),
      recipientGunNumbers: result.dispatch.payload?.recipientGunNumbers || [],
      recheck: publicGunEvidenceRecheck(result.recheck),
    });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message, code: error.code });
    if (error.code === 'P2002') return res.status(409).json({ error: 'หลักฐานชุดนี้ถูกส่งแล้ว กรุณา refresh' });
    console.error('dispatch gun evidence failed', error);
    return res.status(400).json({ error: 'ส่งหลักฐานไป Gun ไม่สำเร็จ' });
  }
});

router.post('/:id/firing-sheets', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  const { name, cellValues, fireOrder, dtg } = req.body;
  if (!name || !cellValues) return res.status(400).json({ error: 'name and cellValues required' });
  const normalizedCellValues = patchFiringSheetMils(cellValues).cellValues;
  const mission = await prisma.fireMission.findUnique({
    where: { id: req.params.id },
    include: { firingPointSetups: true },
  });
  if (!mission) return res.status(404).json({ error: 'Mission not found' });
  const identity = getFiringSheetIdentity(req.params.id, fireOrder || {});
  if (!identity) {
    return res.status(409).json({
      error: 'Firing Sheet ใหม่ต้องมี canonical Unit/FP หรือ Mass Fire context',
      code: 'FIRING_SHEET_CONTEXT_REQUIRED',
    });
  }
  if (identity?.firingUnitId && identity?.firingPointId) {
    const setup = mission.firingPointSetups.find((item) => (
      setupMatchesExecution(item, identity.firingUnitId, identity.firingPointId)
    ));
    if (!setup || !fireOrderMatchesExecution(
      getSetupIssuedFireOrder(setup),
      identity.firingUnitId,
      identity.firingPointId,
    )) {
      return res.status(409).json({
        error: 'ไม่พบ Fire Order setup ของ Unit + FP ที่จะบันทึก Firing Sheet',
        code: 'FIRING_SHEET_SETUP_NOT_ISSUED',
      });
    }
  }
  try {
    await assertFiringSheetMutationAuthority(prisma, {
      mission,
      firingSheet: { ...identity, fireOrder: fireOrder || null },
      actor: req.user,
    });
  } catch (error) {
    return res.status(error.status || 403).json({ error: error.message, code: error.code });
  }
  const existingSheet = identity?.contextKey
    ? await prisma.firingSheet.findUnique({
        where: {
          missionId_contextKey: {
            missionId: req.params.id,
            contextKey: identity.contextKey,
          },
        },
      })
    : await prisma.firingSheet.findFirst({
        where: { missionId: req.params.id, name, contextKey: null },
      });
  let sheet;
  if (existingSheet) {
    if (identity?.contextKey && existingSheet.contextKey !== identity.contextKey) {
      return res.status(409).json({
        error: 'Firing Sheet identity ไม่ตรงกับ execution context',
        code: 'FIRING_SHEET_IDENTITY_MISMATCH',
      });
    }
    sheet = await prisma.firingSheet.update({
      where: { id: existingSheet.id },
      data: {
        name,
        cellValues: normalizedCellValues,
        dtg: dtg || null,
        ...(!existingSheet.contextKey ? { fireOrder: fireOrder || null, ...(identity || {}) } : {}),
      },
    });
  } else {
    sheet = await prisma.firingSheet.create({
      data: {
        ...(identity || { missionId: req.params.id, sheetKind: 'LEGACY' }),
        name,
        cellValues: normalizedCellValues,
        fireOrder: fireOrder || null,
        dtg: dtg || null,
      },
    });
  }
  res.locals.entityChange = {
    scenarioId: mission.scenarioId,
    entityType: 'firing-sheet',
    entityId: sheet.id,
    action: existingSheet ? 'updated' : 'created',
  };
  req.io?.to(mission.scenarioId).emit('firing-sheet:updated', {
    scenarioId: mission.scenarioId,
    missionId: req.params.id,
    firingSheetId: sheet.id,
    action: existingSheet ? 'updated' : 'created',
  });
  res.status(201).json(sheet);
});

router.put('/firing-sheets/:sheetId', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  const { name, cellValues, fireOrder, dtg } = req.body;
  const normalizedCellValues = cellValues == null ? null : patchFiringSheetMils(cellValues).cellValues;
  const existing = await prisma.firingSheet.findUnique({
    where: { id: req.params.sheetId },
    include: {
      mission: {
        include: { firingPointSetups: true },
      },
    },
  });
  if (!existing) return res.status(404).json({ error: 'Firing Sheet not found' });
  try {
    await assertFiringSheetMutationAuthority(prisma, {
      mission: existing.mission,
      firingSheet: existing,
      actor: req.user,
    });
  } catch (error) {
    return res.status(error.status || 403).json({ error: error.message, code: error.code });
  }
  if (existing.contextKey && fireOrder !== undefined && !sameJsonValue(fireOrder, existing.fireOrder)) {
    return res.status(409).json({
      error: 'Fire Order snapshot และ Unit/FP identity ของ Firing Sheet เป็นค่าถาวร',
      code: 'FIRING_SHEET_FIRE_ORDER_IMMUTABLE',
    });
  }
  const sheet = await prisma.firingSheet.update({
    where: { id: req.params.sheetId },
    data: {
      ...(name != null ? { name } : {}),
      ...(normalizedCellValues != null ? { cellValues: normalizedCellValues } : {}),
      ...(!existing.contextKey && fireOrder !== undefined ? {
        fireOrder,
        ...(getFiringSheetIdentity(existing.missionId, fireOrder || {}) || {}),
      } : {}),
      ...(dtg !== undefined ? { dtg } : {}),
    },
  });
  res.locals.entityChange = {
    scenarioId: existing.mission.scenarioId,
    entityType: 'firing-sheet',
    entityId: sheet.id,
    action: 'updated',
  };
  req.io?.to(existing.mission.scenarioId).emit('firing-sheet:updated', {
    scenarioId: existing.mission.scenarioId,
    missionId: existing.missionId,
    firingSheetId: sheet.id,
    action: 'updated',
  });
  res.json(sheet);
});

router.delete('/firing-sheets/:sheetId', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  const existing = await prisma.firingSheet.findUnique({
    where: { id: req.params.sheetId },
    include: {
      mission: { include: { firingPointSetups: true } },
      gunEvidenceDispatches: { select: { id: true }, take: 1 },
    },
  });
  if (!existing) return res.status(404).json({ error: 'Firing Sheet not found' });
  try {
    await assertFiringSheetMutationAuthority(prisma, {
      mission: existing.mission,
      firingSheet: existing,
      actor: req.user,
    });
  } catch (error) {
    return res.status(error.status || 403).json({ error: error.message, code: error.code });
  }
  if (existing.gunEvidenceDispatches.length) {
    return res.status(409).json({
      error: 'Firing Sheet นี้ส่งหลักฐานแล้ว ไม่สามารถลบประวัติการยิงได้',
      code: 'FIRING_SHEET_HISTORY_EXISTS',
    });
  }
  await prisma.firingSheet.delete({ where: { id: req.params.sheetId } });
  res.locals.entityChange = {
    scenarioId: existing.mission.scenarioId,
    entityType: 'firing-sheet',
    entityId: existing.id,
    action: 'deleted',
  };
  res.json({ ok: true });
});

module.exports = router;
