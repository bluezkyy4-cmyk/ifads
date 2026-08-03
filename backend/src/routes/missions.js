const express = require('express');
const prisma = require('../db/prisma');
const { authenticate, requireRole } = require('../middleware/auth');
const { buildM17AdjustFiringProjection } = require('../services/m17AdjustFiring');
const { buildTpq36AdjustFiringProjection } = require('../services/tpq36AdjustFiring');
const { createGunlineCommandsForMission } = require('../services/gunline');
const {
  ensureObserverMissionOwnership,
  ensureObserverMissionScenarioAccess,
  ensureObserverScenarioAccess,
  normalizeObserverCff,
} = require('../services/observerAccess');
const gunlineRoutes = require('./gunline');

const router = express.Router();

router.use(authenticate);

const missionInclude = {
  rounds: { orderBy: { roundSeq: 'asc' } },
  createdBy: { select: { displayName: true, role: true } },
  firingPointSetups: { orderBy: { updatedAt: 'desc' } },
};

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

function getSetupIssuedFireOrder(setup = {}) {
  const issued = setup?.controls?.issuedFireOrder;
  return issued && typeof issued === 'object' ? issued : null;
}

function fireOrderMatchesFiringPoint(fireOrder = {}, firingPointId = '') {
  const orderPointId = getFireOrderFiringPointId(fireOrder);
  return Boolean(orderPointId && firingPointId && String(orderPointId) === String(firingPointId));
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
router.post('/cff', async (req, res) => {
  const { scenarioId, cff } = req.body;
  if (!scenarioId || !cff) return res.status(400).json({ error: 'scenarioId and cff required' });

  const normalized = await normalizeObserverCff(prisma, req, res, scenarioId, cff);
  if (!normalized.allowed) return;

  const scenario = await prisma.scenario.findUnique({ where: { id: scenarioId } });
  if (!scenario) return res.status(404).json({ error: 'Scenario not found' });

  const mission = await prisma.$transaction(async (tx) => {
    const aggregate = await tx.fireMission.aggregate({
      where: { scenarioId },
      _max: { cffNumber: true },
    });
    const cffNumber = (aggregate._max.cffNumber || 0) + 1;
    return tx.fireMission.create({
      data: { scenarioId, cffNumber, targetNumber: null, cff: normalized.cff, status: 'PENDING', createdById: req.user.id },
      include: { createdBy: { select: { username: true, displayName: true, role: true } } },
    });
  });

  req.io.to(scenarioId).emit('cff:received', mission);
  res.status(201).json(mission);
});

// Get missions for a scenario
router.get('/scenario/:scenarioId', async (req, res) => {
  const access = await ensureObserverScenarioAccess(prisma, req, res, req.params.scenarioId);
  if (!access.allowed) return;
  const missions = await prisma.fireMission.findMany({
    where: { scenarioId: req.params.scenarioId },
    orderBy: { createdAt: 'asc' },
    include: missionInclude,
  });
  res.json(missions);
});

router.get('/:id/m17-adjust-firing', async (req, res) => {
  try {
    const access = await ensureObserverMissionScenarioAccess(prisma, req, res, req.params.id);
    if (!access.allowed) return;
    const mission = await findMissionForM17Projection(req.params.id);
    if (!mission) return res.status(404).json({ error: 'Mission not found' });
    const firingTables = await findM17FiringTables(mission);
    res.json(buildM17AdjustFiringProjection({ mission, firingTables }));
  } catch (error) {
    console.error('M17 Adjust projection failed', error);
    res.status(400).json({ error: 'สร้าง M17 Adjust projection ไม่ได้' });
  }
});

router.post('/:id/m17-adjust-firing/preview', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  try {
    const mission = await findMissionForM17Projection(req.params.id);
    if (!mission) return res.status(404).json({ error: 'Mission not found' });
    const draftRows = Array.isArray(req.body?.draftRows) ? req.body.draftRows : [];
    const firingTables = await findM17FiringTables(mission);
    res.json(buildM17AdjustFiringProjection({ mission, draftRows, firingTables }));
  } catch (error) {
    console.error('M17 Adjust preview failed', error);
    res.status(400).json({ error: 'สร้าง M17 Adjust preview ไม่ได้' });
  }
});

router.get('/:id/tpq36-adjust-firing', async (req, res) => {
  try {
    const access = await ensureObserverMissionScenarioAccess(prisma, req, res, req.params.id);
    if (!access.allowed) return;
    const mission = await findMissionForM17Projection(req.params.id);
    if (!mission) return res.status(404).json({ error: 'Mission not found' });
    res.json(buildTpq36AdjustFiringProjection({ mission }));
  } catch (error) {
    console.error('AN/TPQ-36 Adjust projection failed', error);
    res.status(400).json({ error: 'สร้าง AN/TPQ-36 Adjust projection ไม่ได้' });
  }
});

router.post('/:id/tpq36-adjust-firing/preview', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  try {
    const mission = await findMissionForM17Projection(req.params.id);
    if (!mission) return res.status(404).json({ error: 'Mission not found' });
    const draftRows = Array.isArray(req.body?.draftRows) ? req.body.draftRows : [];
    res.json(buildTpq36AdjustFiringProjection({ mission, draftRows }));
  } catch (error) {
    console.error('AN/TPQ-36 Adjust preview failed', error);
    res.status(400).json({ error: 'สร้าง AN/TPQ-36 Adjust preview ไม่ได้' });
  }
});

router.get('/:id', async (req, res) => {
  const access = await ensureObserverMissionScenarioAccess(prisma, req, res, req.params.id);
  if (!access.allowed) return;
  const mission = await findMissionWithRelations(req.params.id);
  if (!mission) return res.status(404).json({ error: 'Mission not found' });
  res.json(mission);
});

router.put('/:id/cff', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO', 'OBSERVER'), async (req, res) => {
  const { cff } = req.body;
  if (!cff) return res.status(400).json({ error: 'cff required' });
  const access = await ensureObserverMissionOwnership(prisma, req, res, req.params.id);
  if (!access.allowed) return;
  const normalized = await normalizeObserverCff(prisma, req, res, access.mission?.scenarioId || cff.scenarioId, cff);
  if (!normalized.allowed) return;

  const mission = await prisma.fireMission.update({
    where: { id: req.params.id },
    data: { cff: normalized.cff },
    include: missionInclude,
  });

  req.io.to(mission.scenarioId).emit('cff:received', mission);
  res.json(mission);
});

router.delete('/:id', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  const missionId = String(req.params.id);
  const existing = await prisma.fireMission.findUnique({
    where: { id: missionId },
    select: {
      id: true,
      scenarioId: true,
      fireOrder: true,
      computedData: true,
      sourceRegistrationCorrections: { select: { id: true } },
      firingPointSetups: true,
    },
  });
  if (!existing) return res.status(404).json({ error: 'Mission not found' });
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
    const [missionRounds, missionSheets, missionSetups] = await Promise.all([
      tx.missionRound.findMany({ where: { missionId }, select: { id: true } }),
      tx.firingSheet.findMany({ where: { missionId }, select: { id: true } }),
      tx.missionFiringPointSetup.findMany({ where: { missionId }, select: { id: true } }),
    ]);
    deletedSheetIds = missionSheets.map((sheet) => sheet.id);
    deletedSetupIds = missionSetups.map((setup) => setup.id);
    deletedCounts = {
      ...deletedCounts,
      rounds: missionRounds.length,
      firingSheets: missionSheets.length,
      missionFiringPointSetups: missionSetups.length,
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
  res.json(payload);
});

// Issue Fire Order (FDO only)
router.put('/:id/fire-order', requireRole('ADMIN', 'FDO'), async (req, res) => {
  const { fireOrder } = req.body;
  if (!fireOrder) return res.status(400).json({ error: 'fireOrder required' });
  let mission;
  try {
    mission = await prisma.$transaction(async (tx) => {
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
      const existingSetup = requestedFiringPointId
        ? existing.firingPointSetups.find((setup) => String(setup.firingPointId) === String(requestedFiringPointId))
        : null;
      const setupIssuedFireOrder = getSetupIssuedFireOrder(existingSetup);
      const legacySameFiringPointIssued = requestedFiringPointId && fireOrderMatchesFiringPoint(existing.fireOrder, requestedFiringPointId);
      const legacyUnscopedIssued = existing.fireOrder && !requestedFiringPointId && !getFireOrderFiringPointId(existing.fireOrder);
      if (setupIssuedFireOrder || legacySameFiringPointIssued || legacyUnscopedIssued) {
        const error = new Error('CFF นี้ออกคำสั่งยิงแล้ว');
        error.status = 409;
        throw error;
      }

      let targetNumber = firstPresent(existing.targetNumber, existing.cff?.targetNumber);
      if (!targetNumber) {
        targetNumber = `${existing.scenario.targetPrefix}${existing.scenario.missionCounter}`;
        await tx.scenario.update({
          where: { id: existing.scenarioId },
          data: { missionCounter: { increment: 1 } },
        });
      }

      const nextFireOrder = { ...fireOrder, targetNumber };

      if (requestedFiringPointId) {
        const firingPoint = await tx.firingPoint.findUnique({
          where: { id: requestedFiringPointId },
          select: { id: true, scenarioId: true, firingUnitId: true },
        });
        if (!firingPoint || firingPoint.scenarioId !== existing.scenarioId) {
          const error = new Error('Firing Point ไม่อยู่ใน scenario นี้');
          error.status = 404;
          throw error;
        }
        await tx.missionFiringPointSetup.upsert({
          where: {
            missionId_firingPointId: {
              missionId: existing.id,
              firingPointId: requestedFiringPointId,
            },
          },
          create: {
            scenarioId: existing.scenarioId,
            missionId: existing.id,
            firingPointId: requestedFiringPointId,
            firingUnitId: firingPoint.firingUnitId,
            computedData: null,
            computationSnapshot: fireOrder.computationSnapshot || null,
            controls: mergeIssuedFireOrderControls(null, nextFireOrder),
            isPrecisionRegistration: Boolean(
              fireOrder?.computationSnapshot?.controls?.isPrecisionRegistration
              || fireOrder?.computationSetup?.isPrecisionRegistration
            ),
          },
          update: {
            firingUnitId: firingPoint.firingUnitId,
            ...(fireOrder.computationSnapshot ? { computationSnapshot: fireOrder.computationSnapshot } : {}),
            controls: mergeIssuedFireOrderControls(existingSetup, nextFireOrder),
            isPrecisionRegistration: Boolean(
              existingSetup?.isPrecisionRegistration
              || fireOrder?.computationSnapshot?.controls?.isPrecisionRegistration
              || fireOrder?.computationSetup?.isPrecisionRegistration
            ),
          },
        });
      }

      return tx.fireMission.update({
        where: { id: req.params.id },
        data: {
          fireOrder: nextFireOrder,
          targetNumber,
          status: 'FIRE_ORDER_ISSUED',
        },
        include: missionInclude,
      });
    }, {
      isolationLevel: 'Serializable',
    });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    console.error('issue fire order failed', error);
    return res.status(400).json({ error: 'ออกคำสั่งยิงไม่ได้' });
  }

  req.io.to(mission.scenarioId).emit('fireorder:issued', mission);
  try {
    const commands = await createGunlineCommandsForMission(prisma, mission.id);
    commands.forEach((command) => gunlineRoutes.broadcastGunlineCommand(command));
    if (commands.length) {
      req.io.to(mission.scenarioId).emit('gunline:commands:updated', {
        missionId: mission.id,
        commands,
      });
    }
  } catch (error) {
    console.error('create gunline commands failed', error);
  }
  res.json(mission);
});

router.delete('/:id/fire-order', requireRole('ADMIN', 'FDO'), async (req, res) => {
  const existing = await prisma.fireMission.findUnique({
    where: { id: req.params.id },
    select: {
      id: true,
      scenarioId: true,
      status: true,
      computedData: true,
      fireOrder: true,
      firingPointSetups: true,
    },
  });
  if (!existing) return res.status(404).json({ error: 'Mission not found' });

  const requestedFiringPointId = firstPresent(
    req.query?.firingPointId,
    req.body?.firingPointId,
    existing.fireOrder?.computationSnapshot?.controls?.firingPointId,
    existing.fireOrder?.computationSetup?.firingPointId,
    existing.computedData?.config?.firingPointId
  );
  const targetFiringPointId = requestedFiringPointId ? String(requestedFiringPointId) : '';
  let deletedFiringPointIds = [];
  let deletedSheetIds = [];
  let deletedSetupIds = [];
  let deletedRoundIds = [];
  let deletedMetRecordIds = [];
  let skippedMetRecordIds = [];
  let orphanCandidates = [];
  let deletedCounts = emptyDeletedCounts();
  let warnings = [];

  const mission = await prisma.$transaction(async (tx) => {
    const targetSetup = targetFiringPointId
      ? await tx.missionFiringPointSetup.findUnique({
          where: {
            missionId_firingPointId: {
              missionId: req.params.id,
              firingPointId: targetFiringPointId,
            },
          },
        })
      : null;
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
      select: { id: true, name: true, fireOrder: true },
    });
    const missionRounds = await tx.missionRound.findMany({
      where: { missionId: req.params.id },
      select: { id: true },
    });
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
          && targetFiringPointId
          && String(setup.firingPointId) === targetFiringPointId;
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
    const sheetBelongsToTargetFiringPoint = (sheet) => {
      if (!targetFiringPointId) return true;
      const sheetPointId = getFireOrderFiringPointId(sheet.fireOrder);
      if (sheetPointId) return String(sheetPointId) === targetFiringPointId;
      const scPointId = sheet.fireOrder?.specialCorrection?.firingPointId;
      return scPointId && String(scPointId) === targetFiringPointId;
    };
    const sheetIdsToDelete = missionSheets
      .filter((sheet) => {
        if (!sheetBelongsToTargetFiringPoint(sheet)) return false;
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
        where: {
          missionId_firingPointId: {
            missionId: req.params.id,
            firingPointId: targetFiringPointId,
          },
        },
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
    deletedCounts = {
      ...deletedCounts,
      firingSheets: sheetIdsToDelete.length,
      missionFiringPointSetups: deletedSetupIds.length,
      metCorrectionRecords: finalDeleteMetIds.length,
    };

    const remainingIssuedFireOrders = allSetups
      .filter((setup) => (
        String(setup.missionId) === String(req.params.id)
        && (!targetFiringPointId || String(setup.firingPointId) !== targetFiringPointId)
      ))
      .sort((a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime())
      .map(getSetupIssuedFireOrder)
      .filter(Boolean);
    const currentFireOrderPointId = getFireOrderFiringPointId(existing.fireOrder);
    const shouldReplaceCurrentFireOrder = !targetFiringPointId
      || fireOrderMatchesFiringPoint(existing.fireOrder, targetFiringPointId)
      || (!currentFireOrderPointId && Boolean(targetFiringPointId));
    const nextFireOrder = shouldReplaceCurrentFireOrder
      ? remainingIssuedFireOrders[0] || null
      : existing.fireOrder || null;
    const shouldDeleteMissionRounds = shouldReplaceCurrentFireOrder && !nextFireOrder;
    if (shouldDeleteMissionRounds && missionRounds.length) {
      deletedRoundIds = missionRounds.map((round) => round.id);
      await tx.missionRound.deleteMany({ where: { id: { in: deletedRoundIds } } });
    } else if (!shouldDeleteMissionRounds && missionRounds.length) {
      warnings.push('ไม่ลบ Record of Fire: mission ยังมี Fire Order ของ FP อื่น หรือ Active FP ไม่ใช่ Fire Order ปัจจุบัน');
    }
    deletedCounts.rounds = deletedRoundIds.length;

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

  deletedSheetIds = [...new Set(deletedSheetIds)];
  deletedSetupIds = [...new Set(deletedSetupIds)];
  deletedRoundIds = [...new Set(deletedRoundIds)];
  deletedMetRecordIds = [...new Set(deletedMetRecordIds)];
  skippedMetRecordIds = [...new Set(skippedMetRecordIds)];
  warnings = [...new Set(warnings)];

  const payload = {
    ...mission,
    deletedCounts,
    deletedFiringPointIds,
    deletedRoundIds,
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
  const { computedData, status } = req.body;
  const updateData = { computedData };
  if (status) updateData.status = status;

  const mission = await prisma.fireMission.update({
    where: { id: req.params.id },
    data: updateData,
  });

  req.io.to(mission.scenarioId).emit('computation:done', { missionId: mission.id, computedData, status });
  res.json(mission);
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

    const where = { missionId: mission.id };
    if (req.query.firingPointId) where.firingPointId = String(req.query.firingPointId);
    if (req.query.specialMode) where.specialMode = String(req.query.specialMode);
    if (req.query.sourceKey) where.sourceKey = String(req.query.sourceKey);
    const batches = await prisma.specialCorrectionBatch.findMany({
      where,
      include: specialCorrectionBatchInclude,
      orderBy: { savedAt: 'desc' },
    });
    const applicationWhere = { missionId: mission.id };
    if (req.query.firingPointId) applicationWhere.firingPointId = String(req.query.firingPointId);
    const applied = await prisma.specialCorrectionApplication.findFirst({
      where: applicationWhere,
      include: { batch: { include: specialCorrectionBatchInclude } },
      orderBy: { appliedAt: 'desc' },
    });
    res.json({
      batches: batches.map(serializeSpecialCorrectionBatch),
      applied: applied ? { ...applied, batch: serializeSpecialCorrectionBatch(applied.batch) } : null,
    });
  } catch (error) {
    console.error('special correction list failed', error);
    res.status(500).json({ error: 'โหลด Special Correction ไม่สำเร็จ' });
  }
});

router.post('/:id/special-corrections/batches', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  try {
    const mission = await prisma.fireMission.findUnique({
      where: { id: req.params.id },
      select: { id: true, scenarioId: true },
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
          firingPointId: batch.firingPointId || null,
          firingUnitId: batch.firingUnitId || null,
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
          const sheet = await tx.firingSheet.create({
            data: {
              missionId: mission.id,
              name: item.firingSheet.name,
              cellValues: item.firingSheet.cellValues || {},
              fireOrder: item.firingSheet.fireOrder || null,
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
    res.status(500).json({ error: error.message || 'บันทึก Special Correction ไม่สำเร็จ' });
  }
});

router.put('/:id/special-corrections/apply', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  try {
    const mission = await prisma.fireMission.findUnique({
      where: { id: req.params.id },
      select: { id: true, scenarioId: true, computedData: true },
    });
    if (!mission) return res.status(404).json({ error: 'Mission not found' });
    const batch = await prisma.specialCorrectionBatch.findUnique({
      where: { id: String(req.body?.batchId || '') },
      include: specialCorrectionBatchInclude,
    });
    if (!batch || batch.missionId !== mission.id) {
      return res.status(404).json({ error: 'ไม่พบ Special Correction batch ของ CFF นี้' });
    }
    const firingPointId = req.body?.firingPointId || batch.firingPointId || null;
    const applied = await prisma.$transaction(async (tx) => {
      const existing = await tx.specialCorrectionApplication.findFirst({
        where: {
          missionId: mission.id,
          firingPointId,
        },
      });
      const applicationData = {
        scenarioId: mission.scenarioId,
        missionId: mission.id,
        firingPointId,
        batchId: batch.id,
        appliedAt: new Date(),
      };
      const application = existing
        ? await tx.specialCorrectionApplication.update({
            where: { id: existing.id },
            data: applicationData,
          })
        : await tx.specialCorrectionApplication.create({ data: applicationData });
      const baseComputedData = jsonObjectOrNull(mission.computedData) || {};
      await tx.fireMission.update({
        where: { id: mission.id },
        data: {
          isSpecialCorrection: true,
          computedData: {
            ...baseComputedData,
            config: {
              ...(jsonObjectOrNull(baseComputedData.config) || {}),
              specialCorrectionEnabled: true,
              specialCorrectionApplied: {
                batchId: batch.id,
                missionId: mission.id,
                firingPointId,
                specialMode: batch.specialMode,
                sourceMode: batch.sourceMode,
                sourceKey: batch.sourceKey,
                appliedAt: application.appliedAt.toISOString(),
              },
            },
          },
        },
      });
      return tx.specialCorrectionApplication.findUnique({
        where: { id: application.id },
        include: { batch: { include: specialCorrectionBatchInclude } },
      });
    });
    req.io.to(mission.scenarioId).emit('special-correction:applied', { missionId: mission.id, batchId: batch.id });
    res.json({ ...applied, batch: serializeSpecialCorrectionBatch(applied.batch) });
  } catch (error) {
    console.error('special correction apply failed', error);
    res.status(500).json({ error: error.message || 'Apply Special Correction ไม่สำเร็จ' });
  }
});

router.put('/:id/firing-point-setups/:firingPointId', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  try {
    const missionId = String(req.params.id);
    const firingPointId = String(req.params.firingPointId);
    const {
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
    const existingSetup = await prisma.missionFiringPointSetup.findUnique({
      where: {
        missionId_firingPointId: {
          missionId,
          firingPointId,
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
        missionId_firingPointId: {
          missionId,
          firingPointId,
        },
      },
      create: {
        scenarioId: mission.scenarioId,
        missionId,
        firingPointId,
        firingUnitId: firingPoint.firingUnitId,
        computedData: computedData && typeof computedData === 'object' ? computedData : null,
        computationSnapshot: computationSnapshot && typeof computationSnapshot === 'object' ? computationSnapshot : null,
        controls: nextControls,
        isPrecisionRegistration: precisionFlag,
      },
      update: {
        firingUnitId: firingPoint.firingUnitId,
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
    res.status(400).json({ error: 'บันทึก Fire Mission Processing setup ไม่ได้' });
  }
});

router.delete('/:id/firing-point-setups/:firingPointId', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  try {
    const missionId = String(req.params.id);
    const firingPointId = String(req.params.firingPointId);

    const setup = await prisma.missionFiringPointSetup.findUnique({
      where: {
        missionId_firingPointId: {
          missionId,
          firingPointId,
        },
      },
      include: {
        mission: { select: { id: true, scenarioId: true, computedData: true } },
        firingPoint: { select: { id: true, name: true } },
      },
    });
    if (!setup) return res.status(404).json({ error: 'Fire Mission Processing link not found' });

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
        where: {
          missionId_firingPointId: {
            missionId,
            firingPointId,
          },
        },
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
      computedData,
      computationSnapshot,
      controls,
    } = req.body || {};

    const mission = await prisma.fireMission.findUnique({
      where: { id: missionId },
      select: { id: true, scenarioId: true, computedData: true },
    });
    if (!mission) return res.status(404).json({ error: 'Mission not found' });

    const targetFiringPoint = await prisma.firingPoint.findUnique({
      where: { id: firingPointId },
      select: { id: true, name: true, scenarioId: true, firingUnitId: true },
    });
    if (!targetFiringPoint || targetFiringPoint.scenarioId !== mission.scenarioId) {
      return res.status(404).json({ error: 'Firing Point ไม่อยู่ใน scenario นี้' });
    }

    const existingPrecisionSetup = await prisma.missionFiringPointSetup.findFirst({
      where: {
        missionId,
        isPrecisionRegistration: true,
        ...(fromFiringPointId ? { firingPointId: String(fromFiringPointId) } : {}),
      },
      orderBy: { updatedAt: 'desc' },
    });
    if (!existingPrecisionSetup) {
      return res.status(404).json({
        error: 'ไม่พบ Precision Registration link เดิมสำหรับ Reassign',
        code: 'PRECISION_REGISTRATION_LINK_NOT_FOUND',
      });
    }

    const incomingComputedData = jsonObjectOrNull(computedData);
    const nextComputedData = withComputedFiringPoint(incomingComputedData || existingPrecisionSetup.computedData || mission.computedData, firingPointId);
    const nextSnapshot = jsonObjectOrNull(computationSnapshot) || existingPrecisionSetup.computationSnapshot || null;
    const nextControls = jsonObjectOrNull(controls) || existingPrecisionSetup.controls || null;

    const setup = await prisma.$transaction(async (tx) => {
      await tx.missionFiringPointSetup.deleteMany({
        where: {
          missionId,
          isPrecisionRegistration: true,
          NOT: { firingPointId: existingPrecisionSetup.firingPointId },
        },
      });

      if (existingPrecisionSetup.firingPointId !== firingPointId) {
        await tx.missionFiringPointSetup.deleteMany({
          where: {
            missionId,
            firingPointId,
          },
        });
      }

      const updatedSetup = await tx.missionFiringPointSetup.update({
        where: {
          missionId_firingPointId: {
            missionId,
            firingPointId: existingPrecisionSetup.firingPointId,
          },
        },
        data: {
          firingPointId,
          firingUnitId: targetFiringPoint.firingUnitId,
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
    res.status(400).json({ error: 'ย้าย Fire Mission Processing link ไม่ได้' });
  }
});

// Add adjustment round
router.post('/:id/rounds', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO', 'OBSERVER'), async (req, res) => {
  const { corrections, computed, ammo } = req.body;
  const access = await ensureObserverMissionOwnership(prisma, req, res, req.params.id);
  if (!access.allowed) return;
  const mission = await prisma.fireMission.findUnique({ where: { id: req.params.id }, select: { scenarioId: true } });
  if (!mission) return res.status(404).json({ error: 'Mission not found' });
  const lastRound = await prisma.missionRound.findFirst({
    where: { missionId: req.params.id }, orderBy: { roundSeq: 'desc' },
  });
  const roundSeq = (lastRound?.roundSeq ?? 0) + 1;

  const round = await prisma.missionRound.create({
    data: { missionId: req.params.id, roundSeq, corrections, computed, ammo },
  });

  req.io.to(mission.scenarioId).emit('round:added', { missionId: req.params.id, round });
  res.status(201).json(round);
});

router.put('/rounds/:roundId', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO', 'OBSERVER'), async (req, res) => {
  const { corrections, computed, ammo } = req.body;
  const existing = await prisma.missionRound.findUnique({
    where: { id: req.params.roundId },
    include: { mission: { select: { id: true, scenarioId: true } } },
  });
  if (!existing) return res.status(404).json({ error: 'Round not found' });
  const access = await ensureObserverMissionOwnership(prisma, req, res, existing.mission.id);
  if (!access.allowed) return;

  const round = await prisma.missionRound.update({
    where: { id: req.params.roundId },
    data: {
      corrections: corrections ?? existing.corrections,
      computed: computed ?? existing.computed,
      ammo: ammo ?? existing.ammo,
    },
  });

  req.io.to(existing.mission.scenarioId).emit('round:updated', {
    missionId: existing.mission.id,
    round,
  });
  res.json(round);
});

router.delete('/rounds/:roundId', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO', 'OBSERVER'), async (req, res) => {
  const existing = await prisma.missionRound.findUnique({
    where: { id: req.params.roundId },
    include: { mission: { select: { id: true, scenarioId: true } } },
  });
  if (!existing) return res.status(404).json({ error: 'Round not found' });
  const access = await ensureObserverMissionOwnership(prisma, req, res, existing.mission.id);
  if (!access.allowed) return;

  await prisma.missionRound.delete({ where: { id: req.params.roundId } });
  const payload = {
    missionId: existing.mission.id,
    roundId: req.params.roundId,
    deletedRoundId: req.params.roundId,
    worksheetSyncRequired: true,
  };
  req.io.to(existing.mission.scenarioId).emit('round:deleted', payload);
  res.json({ ok: true, ...payload });
});

// Update mission status (EOM, FFE, etc.)
router.put('/:id/status', requireRole('ADMIN', 'FDO', 'COMPUTER', 'OBSERVER'), async (req, res) => {
  const { status } = req.body;
  if (req.user?.role === 'OBSERVER' && status !== 'END_OF_MISSION') {
    return res.status(403).json({ error: 'Observer can set END_OF_MISSION only' });
  }
  const access = await ensureObserverMissionOwnership(prisma, req, res, req.params.id);
  if (!access.allowed) return;
  let mission;

  if (status === 'END_OF_MISSION') {
    mission = await prisma.$transaction(async (tx) => {
      const existing = await tx.fireMission.findUnique({
        where: { id: req.params.id },
        include: { scenario: true },
      });
      if (!existing) throw new Error('Mission not found');

      const existingTargetNumber = firstPresent(existing.targetNumber, existing.cff?.targetNumber);

      if (existingTargetNumber) {
        return tx.fireMission.update({
          where: { id: req.params.id },
          data: { status, targetNumber: existingTargetNumber },
          include: missionInclude,
        });
      }

      const targetNumber = `${existing.scenario.targetPrefix}${existing.scenario.missionCounter}`;
      await tx.scenario.update({
        where: { id: existing.scenarioId },
        data: { missionCounter: { increment: 1 } },
      });
      return tx.fireMission.update({
        where: { id: req.params.id },
        data: { status, targetNumber },
        include: missionInclude,
      });
    }, {
      isolationLevel: 'Serializable',
    });
  } else {
    mission = await prisma.fireMission.update({
      where: { id: req.params.id },
      data: { status },
      include: missionInclude,
    });
  }

  req.io.to(mission.scenarioId).emit('mission:status', { missionId: mission.id, status: mission.status, mission });
  res.json(mission);
});

// ─── Firing Sheets ───────────────────────────────────────────────────────────

router.get('/:id/firing-sheets', async (req, res) => {
  const access = await ensureObserverMissionScenarioAccess(prisma, req, res, req.params.id);
  if (!access.allowed) return;
  const sheets = await prisma.firingSheet.findMany({
    where: { missionId: req.params.id },
    orderBy: { createdAt: 'asc' },
  });
  res.json(sheets);
});

router.post('/:id/firing-sheets', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  const { name, cellValues, fireOrder, dtg } = req.body;
  if (!name || !cellValues) return res.status(400).json({ error: 'name and cellValues required' });
  const existingSheet = await prisma.firingSheet.findFirst({
    where: { missionId: req.params.id, name },
  });
  let sheet;
  if (existingSheet) {
    sheet = await prisma.firingSheet.update({
      where: { id: existingSheet.id },
      data: { cellValues, fireOrder: fireOrder || null, dtg: dtg || null },
    });
  } else {
    sheet = await prisma.firingSheet.create({
      data: { missionId: req.params.id, name, cellValues, fireOrder: fireOrder || null, dtg: dtg || null },
    });
  }
  res.status(201).json(sheet);
});

router.put('/firing-sheets/:sheetId', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  const { name, cellValues, fireOrder, dtg } = req.body;
  const sheet = await prisma.firingSheet.update({
    where: { id: req.params.sheetId },
    data: {
      ...(name != null ? { name } : {}),
      ...(cellValues != null ? { cellValues } : {}),
      ...(fireOrder !== undefined ? { fireOrder } : {}),
      ...(dtg !== undefined ? { dtg } : {}),
    },
  });
  res.json(sheet);
});

router.delete('/firing-sheets/:sheetId', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  await prisma.firingSheet.delete({ where: { id: req.params.sheetId } });
  res.json({ ok: true });
});

module.exports = router;
