const express = require('express');
const prisma = require('../db/prisma');
const { authenticate, requireRole } = require('../middleware/auth');
const { ensureLegacyFiringPoints, hydrateScenarioFiringUnitLocations } = require('../services/firingPoints');
const { canAccessScenario } = require('../services/scenarioAccess');
const {
  ensureObserverScenarioAccess,
  getActiveObserverMappingForUser,
} = require('../services/observerAccess');

const router = express.Router();

router.use(authenticate);

function nullableNumber(value) {
  if (value === '' || value == null) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function nullableString(value) {
  if (typeof value !== 'string') return value == null ? null : String(value);
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

function nullableBoolean(value) {
  if (value == null || value === '') return null;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  const normalized = String(value).trim().toLowerCase();
  if (['true', '1', 'yes', 'y', 'on'].includes(normalized)) return true;
  if (['false', '0', 'no', 'n', 'off'].includes(normalized)) return false;
  return null;
}

function jsonReferencesId(value, id) {
  if (!id || value == null) return false;
  try {
    return JSON.stringify(value).includes(String(id));
  } catch {
    return false;
  }
}

function addReference(referencedBy, item) {
  const key = [
    item.type || '',
    item.id || '',
    item.field || '',
    item.missionId || '',
    item.firingPointId || '',
  ].join(':');
  if (referencedBy.some((ref) => [
    ref.type || '',
    ref.id || '',
    ref.field || '',
    ref.missionId || '',
    ref.firingPointId || '',
  ].join(':') === key)) return;
  referencedBy.push(item);
}

async function findMetRecordReferences(scenarioId, recordId) {
  const [
    missions,
    setups,
    records,
    sheets,
  ] = await Promise.all([
    prisma.fireMission.findMany({
      where: { scenarioId },
      select: { id: true, targetNumber: true, cffNumber: true, fireOrder: true, computedData: true },
    }),
    prisma.missionFiringPointSetup.findMany({
      where: { scenarioId },
      select: { id: true, missionId: true, firingPointId: true, computedData: true, computationSnapshot: true, controls: true },
    }),
    prisma.metCorrectionRecord.findMany({
      where: { scenarioId, NOT: { id: recordId } },
      select: { id: true, mode: true, regLabel: true, computeResult: true, computeMeta: true },
    }),
    prisma.firingSheet.findMany({
      where: { mission: { scenarioId } },
      select: { id: true, missionId: true, name: true, fireOrder: true, cellValues: true },
    }),
  ]);

  const referencedBy = [];
  missions.forEach((mission) => {
    if (jsonReferencesId(mission.fireOrder, recordId)) {
      addReference(referencedBy, {
        type: 'fireMission',
        id: mission.id,
        missionId: mission.id,
        field: 'fireOrder',
        label: mission.targetNumber || `CFF #${mission.cffNumber || ''}`.trim(),
      });
    }
    if (jsonReferencesId(mission.computedData, recordId)) {
      addReference(referencedBy, {
        type: 'fireMission',
        id: mission.id,
        missionId: mission.id,
        field: 'computedData',
        label: mission.targetNumber || `CFF #${mission.cffNumber || ''}`.trim(),
      });
    }
  });
  setups.forEach((setup) => {
    ['computedData', 'computationSnapshot', 'controls'].forEach((field) => {
      if (jsonReferencesId(setup[field], recordId)) {
        addReference(referencedBy, {
          type: 'missionFiringPointSetup',
          id: setup.id,
          missionId: setup.missionId,
          firingPointId: setup.firingPointId,
          field,
        });
      }
    });
  });
  records.forEach((record) => {
    if (jsonReferencesId(record.computeMeta, recordId)) {
      addReference(referencedBy, {
        type: 'metRecord',
        id: record.id,
        field: 'computeMeta',
        mode: record.mode,
        label: record.regLabel || record.id,
      });
    }
    if (jsonReferencesId(record.computeResult, recordId)) {
      addReference(referencedBy, {
        type: 'metRecord',
        id: record.id,
        field: 'computeResult',
        mode: record.mode,
        label: record.regLabel || record.id,
      });
    }
  });
  sheets.forEach((sheet) => {
    if (jsonReferencesId(sheet.fireOrder, recordId)) {
      addReference(referencedBy, {
        type: 'firingSheet',
        id: sheet.id,
        missionId: sheet.missionId,
        field: 'fireOrder',
        label: sheet.name || sheet.id,
      });
    }
    if (jsonReferencesId(sheet.cellValues, recordId)) {
      addReference(referencedBy, {
        type: 'firingSheet',
        id: sheet.id,
        missionId: sheet.missionId,
        field: 'cellValues',
        label: sheet.name || sheet.id,
      });
    }
  });
  return referencedBy;
}

function normalizeSafetyBlockExecution(execution) {
  if (!execution) return null;
  return {
    id: execution.id,
    scenarioId: execution.scenarioId,
    firingPointId: execution.firingPointId,
    gunId: execution.gunId,
    charge: execution.charge,
    weaponType: execution.weaponType,
    curve: execution.curve,
    signature: execution.signature,
    rows: execution.rows,
    diagramDfPoints: execution.diagramDfPoints,
    safetyTBlocks: execution.safetyTBlocks,
    executedAt: execution.executedAt,
    updatedAt: execution.updatedAt,
  };
}

function sanitizeSafetyConfig(config) {
  if (!config || typeof config !== 'object' || Array.isArray(config)) return config;
  const {
    traverseLimits,
    safetyBlockExecutionsByPointCharge,
    safetyBlockExecutions,
    ...rest
  } = config;
  return rest;
}

router.get('/', async (req, res) => {
  if (req.user?.role === 'OBSERVER') {
    const mapping = await getActiveObserverMappingForUser(prisma, req.user.id);
    if (!mapping || !mapping.active) return res.json([]);
    const scenario = await prisma.scenario.findUnique({
      where: { id: mapping.scenarioId },
      include: { positions: true, _count: { select: { missions: true } } },
    });
    return res.json(scenario ? [scenario] : []);
  }
  if (req.user?.role === 'XO') {
    const mapping = await prisma.xoUserMapping.findUnique({
      where: { userId: req.user.id },
      select: { scenarioId: true, active: true },
    });
    if (!mapping?.active) return res.json([]);
    const scenario = await prisma.scenario.findUnique({
      where: { id: mapping.scenarioId },
      include: { positions: true, _count: { select: { missions: true } } },
    });
    return res.json(scenario ? [scenario] : []);
  }
  const scenarios = await prisma.scenario.findMany({
    orderBy: { createdAt: 'desc' },
    include: { positions: true, _count: { select: { missions: true } } },
  });
  res.json(scenarios);
});

router.post('/', requireRole('ADMIN', 'FDO'), async (req, res) => {
  const { name, llhcEasting, llhcNorthing, azimuthOfLay, gunAltitude, targetPrefix } = req.body;
  const scenario = await prisma.scenario.create({
    data: { name, llhcEasting, llhcNorthing, azimuthOfLay, gunAltitude, targetPrefix: targetPrefix || 'AA' },
  });
  res.status(201).json(scenario);
});

router.get('/:id', async (req, res) => {
  const access = await ensureObserverScenarioAccess(prisma, req, res, req.params.id);
  if (!access.allowed) return;
  await ensureLegacyFiringPoints(prisma, req.params.id);
  const scenario = await prisma.scenario.findUnique({
    where: { id: req.params.id },
    include: {
      positions: true,
      firingUnits: {
        include: { activeFiringPoint: true },
        orderBy: { createdAt: 'asc' },
      },
      firingPoints: {
        include: { firingUnit: true },
        orderBy: { createdAt: 'asc' },
      },
      fireStations: true,
      observers: true,
      registrationCorrections: { orderBy: { createdAt: 'desc' } },
      safetyBlockExecutions: { orderBy: { updatedAt: 'desc' } },
      missionFiringPointSetups: { orderBy: { updatedAt: 'desc' } },
      missions: { orderBy: { createdAt: 'asc' } },
    },
  });
  if (!scenario) return res.status(404).json({ error: 'Scenario not found' });
  res.json(hydrateScenarioFiringUnitLocations(scenario));
});

router.put('/:id', requireRole('ADMIN', 'FDO', 'XO'), async (req, res) => {
  if (req.user?.role === 'XO') {
    const allowed = await canAccessScenario(prisma, req.user, req.params.id);
    if (!allowed) return res.status(403).json({ error: 'XO cannot access this scenario' });
    const requestedFields = Object.keys(req.body || {}).filter((field) => req.body[field] !== undefined);
    if (requestedFields.some((field) => field !== 'safetyConfig')) {
      return res.status(403).json({ error: 'XO แก้ไขได้เฉพาะ Safety config จาก Hip Shoot' });
    }
  }
  const data = {};
  const fields = ['name', 'llhcEasting', 'llhcNorthing', 'azimuthOfLay', 'gunAltitude', 'targetPrefix', 'sop', 'safetyConfig'];
  fields.forEach(f => { if (req.body[f] !== undefined) data[f] = req.body[f]; });
  if (data.safetyConfig !== undefined) data.safetyConfig = sanitizeSafetyConfig(data.safetyConfig);
  const scenario = await prisma.scenario.update({ where: { id: req.params.id }, data });
  res.json(scenario);
});

router.get('/:id/safety-block-executions', async (req, res) => {
  const access = await ensureObserverScenarioAccess(prisma, req, res, req.params.id);
  if (!access.allowed) return;
  const where = {
    scenarioId: req.params.id,
    ...(req.query.firingPointId ? { firingPointId: String(req.query.firingPointId) } : {}),
    ...(req.query.charge ? { charge: String(req.query.charge) } : {}),
  };
  const executions = await prisma.safetyBlockExecution.findMany({
    where,
    orderBy: { updatedAt: 'desc' },
  });
  res.json(executions.map(normalizeSafetyBlockExecution));
});

router.get('/:id/mission-firing-point-setups', async (req, res) => {
  const access = await ensureObserverScenarioAccess(prisma, req, res, req.params.id);
  if (!access.allowed) return;
  const setups = await prisma.missionFiringPointSetup.findMany({
    where: { scenarioId: req.params.id },
    orderBy: { updatedAt: 'desc' },
  });
  res.json(setups);
});

router.put('/:id/safety-block-executions', requireRole('ADMIN', 'FDO', 'XO'), async (req, res) => {
  try {
    const {
      firingPointId,
      charge,
      gunId,
      weaponType,
      curve,
      signature,
      rows,
      diagramDfPoints,
      safetyTBlocks,
      executedAt,
    } = req.body;

    if (!firingPointId || !charge || !signature || !Array.isArray(rows)) {
      return res.status(400).json({ error: 'Safety Block execution payload ไม่ครบ' });
    }

    const firingPoint = await prisma.firingPoint.findUnique({
      where: { id: String(firingPointId) },
      select: { scenarioId: true, firingUnitId: true },
    });
    if (!firingPoint || firingPoint.scenarioId !== req.params.id) {
      return res.status(404).json({ error: 'Firing Point ไม่อยู่ใน scenario นี้' });
    }
    if (req.user?.role === 'XO') {
      const mapping = await prisma.xoUserMapping.findFirst({
        where: {
          userId: req.user.id,
          scenarioId: req.params.id,
          firingUnitId: firingPoint.firingUnitId,
          active: true,
        },
        select: { id: true },
      });
      if (!mapping) return res.status(403).json({ error: 'XO จัดการ Safety ได้เฉพาะหน่วยยิงที่กำหนด' });
    }

    const execution = await prisma.safetyBlockExecution.upsert({
      where: {
        scenarioId_firingPointId_charge: {
          scenarioId: req.params.id,
          firingPointId: String(firingPointId),
          charge: String(charge),
        },
      },
      create: {
        scenarioId: req.params.id,
        firingPointId: String(firingPointId),
        charge: String(charge),
        gunId: nullableString(gunId),
        weaponType: nullableString(weaponType),
        curve: nullableString(curve),
        signature: String(signature),
        rows,
        diagramDfPoints: Array.isArray(diagramDfPoints) ? diagramDfPoints : [],
        safetyTBlocks: safetyTBlocks && typeof safetyTBlocks === 'object' ? safetyTBlocks : null,
        ...(executedAt ? { executedAt: new Date(executedAt) } : {}),
      },
      update: {
        gunId: nullableString(gunId),
        weaponType: nullableString(weaponType),
        curve: nullableString(curve),
        signature: String(signature),
        rows,
        diagramDfPoints: Array.isArray(diagramDfPoints) ? diagramDfPoints : [],
        safetyTBlocks: safetyTBlocks && typeof safetyTBlocks === 'object' ? safetyTBlocks : null,
        executedAt: executedAt ? new Date(executedAt) : new Date(),
      },
    });

    req.io.to(req.params.id).emit('chart:update', { action: 'safety_block_execution_updated', execution: normalizeSafetyBlockExecution(execution) });
    res.json(normalizeSafetyBlockExecution(execution));
  } catch (error) {
    console.error('safety block execution save failed', error);
    res.status(400).json({ error: 'บันทึก Safety Block execution ไม่ได้' });
  }
});

router.delete('/:id/safety-block-executions', requireRole('ADMIN', 'FDO'), async (req, res) => {
  const where = {
    scenarioId: req.params.id,
    ...(req.query.firingPointId ? { firingPointId: String(req.query.firingPointId) } : {}),
    ...(req.query.charge ? { charge: String(req.query.charge) } : {}),
  };
  await prisma.safetyBlockExecution.deleteMany({ where });
  req.io.to(req.params.id).emit('chart:update', { action: 'safety_block_execution_deleted' });
  res.json({ ok: true });
});

// Position management
router.post('/:id/positions', requireRole('ADMIN', 'FDO', 'HCO'), async (req, res) => {
  try {
    const {
      type,
      easting,
      northing,
      altitude,
      label,
      targetNumber,
      fuze,
      charge,
      highAngle,
      visible,
    } = req.body;
    const parsedEasting = nullableNumber(easting);
    const parsedNorthing = nullableNumber(northing);
    const parsedAltitude = nullableNumber(altitude) ?? 0;

    if (!type || parsedEasting == null || parsedNorthing == null) {
      return res.status(400).json({ error: 'ข้อมูลเป้าหมายไม่ครบหรือรูปแบบไม่ถูกต้อง' });
    }

    const position = await prisma.position.create({
      data: {
        scenarioId: req.params.id,
        type,
        easting: parsedEasting,
        northing: parsedNorthing,
        altitude: parsedAltitude,
        label: typeof label === 'string' ? label.trim() : '',
        targetNumber: nullableString(targetNumber),
        fuze: nullableString(fuze),
        charge: nullableString(charge),
        highAngle: highAngle == null ? null : Boolean(highAngle),
        visible: nullableBoolean(visible) ?? true,
      },
    });
    req.io.to(req.params.id).emit('chart:update', { action: 'position_added', position });
    res.status(201).json(position);
  } catch (error) {
    console.error('position create failed', error);
    res.status(400).json({ error: 'บันทึกเป้าหมายไม่ได้' });
  }
});

router.put('/:scenarioId/positions/:posId', requireRole('ADMIN', 'FDO', 'HCO'), async (req, res) => {
  try {
    const {
      type,
      easting,
      northing,
      altitude,
      label,
      targetNumber,
      fuze,
      charge,
      highAngle,
      visible,
    } = req.body;
    const parsedEasting = nullableNumber(easting);
    const parsedNorthing = nullableNumber(northing);
    const parsedAltitude = nullableNumber(altitude) ?? 0;

    if (!type || parsedEasting == null || parsedNorthing == null) {
      return res.status(400).json({ error: 'ข้อมูลเป้าหมายไม่ครบหรือรูปแบบไม่ถูกต้อง' });
    }

    const data = {
      type,
      easting: parsedEasting,
      northing: parsedNorthing,
      altitude: parsedAltitude,
      label: typeof label === 'string' ? label.trim() : '',
      targetNumber: nullableString(targetNumber),
      fuze: nullableString(fuze),
      charge: nullableString(charge),
      highAngle: highAngle == null ? null : Boolean(highAngle),
    };
    if (visible !== undefined) data.visible = nullableBoolean(visible) ?? true;

    const position = await prisma.position.update({
      where: { id: req.params.posId },
      data,
    });
    req.io.to(req.params.scenarioId).emit('chart:update', { action: 'position_updated', position });
    res.json(position);
  } catch (error) {
    console.error('position update failed', error);
    res.status(400).json({ error: 'บันทึกเป้าหมายไม่ได้' });
  }
});

router.delete('/:scenarioId/positions/:posId', requireRole('ADMIN', 'FDO', 'HCO'), async (req, res) => {
  await prisma.position.delete({ where: { id: req.params.posId } });
  req.io.to(req.params.scenarioId).emit('chart:update', { action: 'position_deleted', positionId: req.params.posId });
  res.json({ ok: true });
});

// Registration correction records are scenario-level chart corrections with mission audit trail.
router.get('/:id/registration-corrections', async (req, res) => {
  const access = await ensureObserverScenarioAccess(prisma, req, res, req.params.id);
  if (!access.allowed) return;
  const corrections = await prisma.registrationCorrection.findMany({
    where: { scenarioId: req.params.id },
    orderBy: { createdAt: 'desc' },
  });
  res.json(corrections);
});

router.post('/:id/registration-corrections', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  try {
    const {
      sourceMissionId,
      firingUnitId,
      weaponType,
      charge,
      curve,
      projectile,
      fuze,
      data,
    } = req.body;

    if (!sourceMissionId || !data || typeof data !== 'object') {
      return res.status(400).json({ error: 'registration correction payload ไม่ครบ' });
    }

    const mission = await prisma.fireMission.findUnique({
      where: { id: sourceMissionId },
      select: { scenarioId: true },
    });
    if (!mission || mission.scenarioId !== req.params.id) {
      return res.status(404).json({ error: 'Source CFF ไม่อยู่ใน scenario นี้' });
    }

    const existing = await prisma.registrationCorrection.findFirst({
      where: {
        scenarioId: req.params.id,
        sourceMissionId,
      },
      orderBy: { createdAt: 'desc' },
    });

    const correctionPayload = {
      firingUnitId: nullableString(firingUnitId),
      weaponType: nullableString(weaponType),
      charge: nullableString(charge),
      curve: nullableString(curve),
      projectile: nullableString(projectile),
      fuze: nullableString(fuze),
      data,
    };

    const correction = existing
      ? await prisma.registrationCorrection.update({
        where: { id: existing.id },
        data: correctionPayload,
      })
      : await prisma.registrationCorrection.create({
        data: {
          scenarioId: req.params.id,
          sourceMissionId,
          ...correctionPayload,
        },
    });

    req.io.to(req.params.id).emit('chart:update', { action: existing ? 'registration_correction_updated' : 'registration_correction_added', correction });
    res.status(existing ? 200 : 201).json(correction);
  } catch (error) {
    console.error('registration correction create failed', error);
    res.status(400).json({ error: 'บันทึกตัวแก้เข้า Chart ไม่ได้' });
  }
});

router.delete('/:scenarioId/registration-corrections/:correctionId', requireRole('ADMIN', 'FDO'), async (req, res) => {
  const existing = await prisma.registrationCorrection.findUnique({
    where: { id: req.params.correctionId },
    select: { scenarioId: true },
  });
  if (!existing || existing.scenarioId !== req.params.scenarioId) {
    return res.status(404).json({ error: 'ไม่พบตัวแก้ใน scenario นี้' });
  }

  await prisma.registrationCorrection.delete({ where: { id: req.params.correctionId } });
  req.io.to(req.params.scenarioId).emit('chart:update', {
    action: 'registration_correction_deleted',
    correctionId: req.params.correctionId,
  });
  res.json({ ok: true });
});

// Met message
router.post('/:id/met', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  const { metData } = req.body;
  const met = await prisma.metMessage.create({
    data: { scenarioId: req.params.id, metData },
  });
  req.io.to(req.params.id).emit('met:updated', met);
  res.status(201).json(met);
});

router.put('/:scenarioId/met/:metId', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  const { metData } = req.body;
  const existing = await prisma.metMessage.findUnique({
    where: { id: req.params.metId },
    select: { scenarioId: true },
  });
  if (!existing || existing.scenarioId !== req.params.scenarioId) {
    return res.status(404).json({ error: 'ไม่พบ Met Message ใน scenario นี้' });
  }

  const met = await prisma.metMessage.update({
    where: { id: req.params.metId },
    data: { metData },
  });
  req.io.to(req.params.scenarioId).emit('met:updated', met);
  res.json(met);
});

router.delete('/:scenarioId/met/:metId', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  const existing = await prisma.metMessage.findUnique({
    where: { id: req.params.metId },
    select: { scenarioId: true },
  });
  if (!existing || existing.scenarioId !== req.params.scenarioId) {
    return res.status(404).json({ error: 'ไม่พบ Met Message ใน scenario นี้' });
  }

  await prisma.metMessage.delete({ where: { id: req.params.metId } });
  req.io.to(req.params.scenarioId).emit('met:updated', { id: req.params.metId, deleted: true });
  res.json({ ok: true });
});

router.get('/:id/met', async (req, res) => {
  const access = await ensureObserverScenarioAccess(prisma, req, res, req.params.id);
  if (!access.allowed) return;
  const mets = await prisma.metMessage.findMany({
    where: { scenarioId: req.params.id },
    orderBy: { validAt: 'desc' },
    take: 10,
  });
  res.json(mets);
});

// Met correction records
router.get('/:id/met-records', async (req, res) => {
  try {
    const access = await ensureObserverScenarioAccess(prisma, req, res, req.params.id);
    if (!access.allowed) return;
    const records = await prisma.metCorrectionRecord.findMany({
      where: { scenarioId: req.params.id },
      orderBy: { savedAt: 'desc' },
    });
    res.json(records);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/:id/met-records', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  try {
    const { mode, metDtg, regLabel, batteryName, avgMvv, computeResult, computeMeta } = req.body;
    const shouldUpsertByLabel = String(mode || '').startsWith('special-');
    const existing = shouldUpsertByLabel && regLabel
      ? await prisma.metCorrectionRecord.findFirst({
          where: { scenarioId: req.params.id, regLabel },
        })
      : null;
    let record;
    if (existing) {
      record = await prisma.metCorrectionRecord.update({
        where: { id: existing.id },
        data: {
          mode,
          metDtg: metDtg ?? null,
          batteryName: batteryName ?? null,
          avgMvv: avgMvv != null ? Number(avgMvv) : null,
          computeResult,
          computeMeta,
        },
      });
    } else {
      record = await prisma.metCorrectionRecord.create({
        data: {
          scenarioId: req.params.id,
          mode,
          metDtg: metDtg ?? null,
          regLabel: regLabel ?? null,
          batteryName: batteryName ?? null,
          avgMvv: avgMvv != null ? Number(avgMvv) : null,
          computeResult,
          computeMeta,
        },
      });
    }
    req.io.to(req.params.id).emit('met:record:saved', record);
    res.status(201).json(record);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:scenarioId/met-records/:recordId', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  try {
    const existing = await prisma.metCorrectionRecord.findUnique({
      where: { id: req.params.recordId },
      select: { scenarioId: true },
    });
    if (!existing || existing.scenarioId !== req.params.scenarioId) {
      return res.status(404).json({ error: 'ไม่พบ record' });
    }
    const { mode, metDtg, regLabel, batteryName, avgMvv, computeResult, computeMeta } = req.body;
    const record = await prisma.metCorrectionRecord.update({
      where: { id: req.params.recordId },
      data: {
        mode,
        metDtg: metDtg ?? null,
        regLabel: regLabel ?? null,
        batteryName: batteryName ?? null,
        avgMvv: avgMvv != null ? Number(avgMvv) : null,
        computeResult,
        computeMeta,
      },
    });
    req.io.to(req.params.scenarioId).emit('met:record:updated', record);
    res.json(record);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:scenarioId/met-records/:recordId', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  try {
    const existing = await prisma.metCorrectionRecord.findUnique({
      where: { id: req.params.recordId },
      select: { id: true, scenarioId: true },
    });
    if (!existing || existing.scenarioId !== req.params.scenarioId) {
      return res.status(404).json({ error: 'ไม่พบ Met Record ใน scenario นี้' });
    }

    const referencedBy = await findMetRecordReferences(req.params.scenarioId, req.params.recordId);
    if (referencedBy.length > 0) {
      return res.status(409).json({
        error: 'ลบ Met Record ไม่ได้: record นี้ยังถูกใช้งานอยู่',
        code: 'MET_RECORD_IN_USE',
        referencedBy,
      });
    }

    await prisma.metCorrectionRecord.delete({ where: { id: req.params.recordId } });
    req.io.to(req.params.scenarioId).emit('met:record:deleted', { id: req.params.recordId });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
