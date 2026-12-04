const express = require('express');
const prisma = require('../db/prisma');
const { authenticate, requireRole } = require('../middleware/auth');
const { canAccessScenario } = require('../services/scenarioAccess');
const {
  firingUnitScopeForStation,
  ownedFireStationIdsForUser,
} = require('../services/fdcHierarchy');
const { runSerializableTransactionWithRetry } = require('../services/missionNumbering');
const {
  FIRING_PLAN_RATE,
  assertMarkerDoesNotTruncatePrevious,
  assertUniqueStarts,
  canShrinkPlan,
  normalizeEngagementDuration,
  normalizePlanDuration,
  normalizeStartTick,
  planEnd,
  plansRespectGap,
  projectEngagements,
  stableSignature,
} = require('../services/firingPlanSchedule');
const {
  buildExecutionSchedule,
  executionStatus,
} = require('../services/firingPlanExecution');

const router = express.Router();
const WRITE_ROLES = ['ADMIN', 'FDO', 'COMPUTER'];
const READ_ROLES = ['ADMIN', 'FDO', 'COMMANDER', 'COMPUTER', 'HCO'];
const COMPUTATION_STATUSES = new Set(['REQUIRED', 'COMPUTING', 'UPDATED', 'READY', 'STALE', 'ERROR']);
const SPECIAL_MODES = new Set(['CONVERGE', 'LINEAR_TARGET', 'SPECIAL_SHEAF']);
const SOURCE_MODES = new Set(['NO_CORR', 'REGISTRATION', 'MET']);

const PLAN_INCLUDE = {
  firingUnit: true,
  firingPoint: true,
  pairs: {
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    include: { firingUnit: true, firingPoint: true },
  },
  createdBy: { select: { id: true, displayName: true, username: true, role: true } },
  updatedBy: { select: { id: true, displayName: true, username: true, role: true } },
  engagements: {
    orderBy: [{ startTick: 'asc' }, { createdAt: 'asc' }],
    include: {
      mission: { select: { id: true, targetNumber: true, cff: true, updatedAt: true } },
      position: true,
      pairAssignments: {
        orderBy: { createdAt: 'asc' },
        include: {
          firingPlanPair: { include: { firingUnit: true, firingPoint: true } },
          specialBatches: {
            where: { isActive: true },
            orderBy: { createdAt: 'desc' },
            take: 1,
            include: { createdBy: { select: { id: true, displayName: true, username: true } } },
          },
        },
      },
      specialBatches: {
        where: { isActive: true },
        orderBy: { createdAt: 'desc' },
        take: 1,
        include: { createdBy: { select: { id: true, displayName: true, username: true } } },
      },
    },
  },
};

const EXECUTION_INCLUDE = {
  activatedBy: { select: { id: true, displayName: true, username: true, role: true } },
  cancelledBy: { select: { id: true, displayName: true, username: true, role: true } },
};

function routeError(message, status = 400, code = 'FIRING_PLAN_INVALID') {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
}

function cleanText(value, label, maxLength = 160) {
  const text = String(value || '').trim();
  if (!text) throw routeError(`กรุณากรอก${label}`);
  if (text.length > maxLength) throw routeError(`${label}ยาวเกิน ${maxLength} ตัวอักษร`);
  return text;
}

function validDate(value, label = 'วันและเวลา') {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw routeError(`${label}ไม่ถูกต้อง`);
  return date;
}

function assertHHourWithinWindow(hHourAt, startsAt, endsAt) {
  const referenceMs = hHourAt.getTime();
  if (referenceMs < startsAt.getTime() || referenceMs > endsAt.getTime()) {
    throw routeError('เวลา น. ต้องอยู่ระหว่างเวลาเริ่มและเวลาสิ้นสุด', 400, 'FIRING_PLAN_H_HOUR_OUTSIDE_WINDOW');
  }
}

function targetSnapshot(engagement) {
  if (engagement.mission) {
    const cff = engagement.mission.cff || {};
    return {
      kind: 'MISSION',
      id: engagement.mission.id,
      number: engagement.mission.targetNumber || cff.targetNumber || cff.targetNo || '',
      label: cff.targetDescription || cff.description || engagement.mission.targetNumber || 'MISSION TARGET',
      easting: cff.targetEasting ?? cff.gridEasting ?? null,
      northing: cff.targetNorthing ?? cff.gridNorthing ?? null,
      altitude: cff.targetAltitude ?? cff.gridAltitude ?? null,
      updatedAt: engagement.mission.updatedAt || null,
    };
  }
  const position = engagement.position;
  return {
    kind: 'POSITION',
    id: position?.id || null,
    number: position?.targetNumber || position?.label || '',
    label: position?.label || position?.targetNumber || 'MANUAL TARGET',
    easting: position?.easting ?? null,
    northing: position?.northing ?? null,
    altitude: position?.altitude ?? null,
    updatedAt: position?.createdAt || null,
  };
}

function currentSourceSignature(plan, engagement, assignment = null) {
  const pair = assignment?.firingPlanPair || plan.pairs?.[0] || {
    firingUnit: plan.firingUnit,
    firingPoint: plan.firingPoint,
  };
  return stableSignature({
    firingUnit: {
      id: pair.firingUnit?.id,
      gunCount: pair.firingUnit?.gunCount,
      azimuthOfLay: pair.firingUnit?.azimuthOfLay,
      deflection: pair.firingUnit?.deflection,
      sop: pair.firingUnit?.sop || null,
      gunMvvs: pair.firingUnit?.gunMvvs || null,
    },
    firingPoint: {
      id: pair.firingPoint?.id,
      easting: pair.firingPoint?.easting,
      northing: pair.firingPoint?.northing,
      altitude: pair.firingPoint?.altitude,
      azimuthOfLay: pair.firingPoint?.azimuthOfLay,
      deflection: pair.firingPoint?.deflection,
      updatedAt: pair.firingPoint?.updatedAt,
    },
    target: targetSnapshot(engagement),
    controls: assignment?.computationControls || engagement.computationControls || null,
  });
}

function serializePlanningSpecialBatch(batch) {
  if (!batch) return null;
  const inputs = batch.inputs && typeof batch.inputs === 'object' ? batch.inputs : {};
  const savedBatch = inputs.batch && typeof inputs.batch === 'object' ? inputs.batch : {};
  const source = inputs.source && typeof inputs.source === 'object' ? inputs.source : {};
  return {
    ...batch,
    mode: savedBatch.specialMode || batch.specialMode,
    batchId: savedBatch.batchId || batch.id,
    savedAt: savedBatch.savedAt || batch.createdAt,
    firingPointId: savedBatch.firingPointId || null,
    firingUnitId: savedBatch.firingUnitId || null,
    sourceKey: savedBatch.sourceKey || '',
    geometryKey: savedBatch.geometryKey || '',
    firingConditions: savedBatch.firingConditions || {},
    linearInputs: savedBatch.linearInputs || null,
    specialSheafInputs: savedBatch.specialSheafInputs || null,
    specialSheafBurstsByGun: savedBatch.specialSheafBurstsByGun || null,
    metadata: savedBatch.metadata || {},
    source,
    gunResults: Array.isArray(batch.gunResults) ? batch.gunResults : [],
  };
}

function serializePlan(plan) {
  const projected = projectEngagements(
    plan.engagements || [],
    plan.ratePerMinute,
    plan.durationMinutes,
    0,
  );
  const pairOrder = new Map((plan.pairs || []).map((pair, index) => [String(pair.id), index]));
  return {
    ...plan,
    engagements: projected.map((engagement) => {
      const pairAssignments = (engagement.pairAssignments || []).map((assignment) => {
        const currentSignature = currentSourceSignature(plan, engagement, assignment);
        const stale = Boolean(assignment.sourceSignature && assignment.sourceSignature !== currentSignature);
        const pair = assignment.firingPlanPair;
        return {
          ...assignment,
          pair,
          firingPlanPair: undefined,
          currentSourceSignature: currentSignature,
          computationStatus: stale ? 'STALE' : assignment.computationStatus,
          stale,
          totalRounds: Number(engagement.shotCount || 0) * Number(pair?.firingUnit?.gunCount || 0),
          activeSpecialBatch: serializePlanningSpecialBatch(assignment.specialBatches?.[0]),
          specialBatches: undefined,
        };
      }).sort((left, right) => (
        (pairOrder.get(String(left.firingPlanPairId)) ?? Number.MAX_SAFE_INTEGER)
        - (pairOrder.get(String(right.firingPlanPairId)) ?? Number.MAX_SAFE_INTEGER)
      ));
      const firstAssignment = pairAssignments[0] || null;
      const stale = pairAssignments.some((assignment) => assignment.stale);
      const ready = pairAssignments.length > 0 && pairAssignments.every((assignment) => (
        !assignment.stale && ['READY', 'UPDATED'].includes(String(assignment.computationStatus).toUpperCase())
      ));
      return {
        ...engagement,
        target: targetSnapshot(engagement),
        pairAssignments,
        currentSourceSignature: firstAssignment?.currentSourceSignature || null,
        computationControls: firstAssignment?.computationControls || engagement.computationControls,
        computationSnapshot: firstAssignment?.computationSnapshot || engagement.computationSnapshot,
        computationStatus: ready ? 'READY' : stale ? 'STALE' : 'REQUIRED',
        stale,
        activeSpecialBatch: firstAssignment?.activeSpecialBatch || serializePlanningSpecialBatch(engagement.specialBatches?.[0]),
        specialBatches: undefined,
        mission: undefined,
        position: undefined,
      };
    }),
  };
}

function serializeExecution(execution, now = new Date(), acknowledged = false) {
  return {
    ...execution,
    status: executionStatus(execution, now),
    acknowledged,
    acknowledgements: undefined,
  };
}

async function loadPlan(client, id) {
  return client.firingPlan.findUnique({ where: { id: String(id || '') }, include: PLAN_INCLUDE });
}

async function ensureScenarioAccess(req, res, scenarioId) {
  if (await canAccessScenario(prisma, req.user, scenarioId)) return true;
  res.status(403).json({ error: 'ไม่มีสิทธิ์ดู Scenario', code: 'FIRING_PLAN_FORBIDDEN' });
  return false;
}

async function assertUnitAuthority(client, actor, scenarioId, firingUnitId) {
  if (actor?.role === 'ADMIN') return;
  if (!['FDO', 'COMPUTER'].includes(actor?.role)) {
    throw routeError('ไม่มีสิทธิ์แก้ไขแผนการยิง', 403, 'FIRING_PLAN_FORBIDDEN');
  }
  const stationIds = await ownedFireStationIdsForUser(client, scenarioId, actor.id);
  const scoped = await Promise.all(stationIds.map((stationId) => (
    firingUnitScopeForStation(client, scenarioId, stationId)
  )));
  const allowed = new Set(scoped.flat().map((unit) => String(unit.id)));
  if (!allowed.has(String(firingUnitId))) {
    throw routeError('Firing Unit อยู่นอกขอบเขต FDC ที่รับผิดชอบ', 403, 'FIRING_PLAN_UNIT_FORBIDDEN');
  }
}

async function assertUnitsAuthority(client, actor, scenarioId, firingUnitIds) {
  for (const firingUnitId of [...new Set((firingUnitIds || []).map(String))]) {
    await assertUnitAuthority(client, actor, scenarioId, firingUnitId);
  }
}

async function assertPlanAuthority(client, actor, plan) {
  const unitIds = (plan?.pairs || []).map((pair) => pair.firingUnitId);
  if (!unitIds.length && plan?.firingUnitId) unitIds.push(plan.firingUnitId);
  await assertUnitsAuthority(client, actor, plan.scenarioId, unitIds);
}

async function validatePlanPairs(client, actor, scenarioId, rawPairs) {
  const pairs = Array.isArray(rawPairs) ? rawPairs.map((pair, index) => ({
    firingUnitId: String(pair?.firingUnitId || ''),
    firingPointId: String(pair?.firingPointId || ''),
    sortOrder: index,
  })) : [];
  if (!pairs.length) {
    throw routeError('ต้องเลือกคู่หน่วยยิง–ที่ตั้งยิงอย่างน้อย 1 คู่', 400, 'FIRING_PLAN_PAIR_REQUIRED');
  }
  const unitIds = new Set(pairs.map((pair) => pair.firingUnitId));
  if (unitIds.size !== pairs.length || [...unitIds].some((id) => !id)) {
    throw routeError('หนึ่งหน่วยยิงเลือกได้เพียงหนึ่งที่ตั้งยิงต่อแผน', 409, 'FIRING_PLAN_UNIT_DUPLICATE');
  }
  const pointIds = new Set(pairs.map((pair) => pair.firingPointId));
  if (pointIds.size !== pairs.length || [...pointIds].some((id) => !id)) {
    throw routeError('ที่ตั้งยิงซ้ำหรือไม่ถูกต้อง', 409, 'FIRING_PLAN_POINT_DUPLICATE');
  }
  const units = await client.firingUnit.findMany({
    where: { scenarioId, id: { in: [...unitIds] } },
    select: { id: true, gunCount: true },
  });
  if (units.length !== pairs.length) throw routeError('ไม่พบหน่วยยิงบางรายการใน Scenario นี้');
  const invalidGunUnit = units.find((unit) => !Number.isInteger(Number(unit.gunCount)) || Number(unit.gunCount) <= 0);
  if (invalidGunUnit) {
    throw routeError('ทุกหน่วยยิงต้องกำหนดจำนวนปืนมากกว่า 0 ก่อนสร้างแผน', 409, 'FIRING_PLAN_GUN_COUNT_REQUIRED');
  }
  const points = await client.firingPoint.findMany({
    where: { scenarioId, id: { in: [...pointIds] } },
    select: { id: true },
  });
  if (points.length !== pairs.length) throw routeError('ไม่พบที่ตั้งยิงบางรายการใน Scenario นี้');
  await assertUnitsAuthority(client, actor, scenarioId, [...unitIds]);
  return pairs;
}

async function assertPlanUnlocked(client, firingPlanId, now = new Date()) {
  const activeExecution = await client.firingPlanExecution.findFirst({
    where: {
      firingPlanId: String(firingPlanId || ''),
      cancelledAt: null,
      executionEndsAt: { gt: now },
    },
    select: { id: true, revision: true },
  });
  if (activeExecution) {
    throw routeError(
      `แผนกำลังเปิดใช้งาน Run #${activeExecution.revision} ต้องยกเลิกก่อนแก้ไข`,
      409,
      'FIRING_PLAN_EXECUTION_LOCKED',
    );
  }
}

async function assertPlanWindowAvailable(client, {
  scenarioId, firingUnitIds, firingUnitId, startsAt, endsAt, excludeId = null,
}) {
  const unitIds = [...new Set((firingUnitIds || [firingUnitId]).filter(Boolean).map(String))];
  const nearby = await client.firingPlan.findMany({
    where: {
      scenarioId,
      ...(excludeId ? { id: { not: excludeId } } : {}),
      OR: [
        { firingUnitId: { in: unitIds } },
        { pairs: { some: { firingUnitId: { in: unitIds } } } },
      ],
      startsAt: { lt: new Date(endsAt.getTime() + 60_000) },
      endsAt: { gt: new Date(startsAt.getTime() - 60_000) },
    },
    select: { id: true, name: true, startsAt: true, endsAt: true },
  });
  const conflict = nearby.find((row) => !plansRespectGap(startsAt, endsAt, row.startsAt, row.endsAt));
  if (conflict) {
    throw routeError(
      `ห้วงเวลาใกล้แผน “${conflict.name}” น้อยกว่า 1 นาที`,
      409,
      'FIRING_PLAN_WINDOW_CONFLICT',
    );
  }
}

async function assertTarget(client, scenarioId, missionId, positionId) {
  const hasMission = Boolean(missionId);
  const hasPosition = Boolean(positionId);
  if (hasMission === hasPosition) {
    throw routeError('ต้องเลือกเป้าหมายจาก CFF หรือ TGT List เพียงหนึ่งรายการ');
  }
  if (hasMission) {
    const mission = await client.fireMission.findFirst({ where: { id: String(missionId), scenarioId }, select: { id: true } });
    if (!mission) throw routeError('ไม่พบเป้าหมาย CFF ใน Scenario นี้', 404, 'FIRING_PLAN_TARGET_NOT_FOUND');
  } else {
    const position = await client.position.findFirst({
      where: { id: String(positionId), scenarioId, type: { in: ['TARGET', 'TGT'] } },
      select: { id: true },
    });
    if (!position) throw routeError('ไม่พบเป้าหมายใน TGT List ของ Scenario นี้', 404, 'FIRING_PLAN_TARGET_NOT_FOUND');
  }
}

function selectedPlanPairs(plan, pairIds) {
  const ids = [...new Set((Array.isArray(pairIds) ? pairIds : []).filter(Boolean).map(String))];
  if (!ids.length) {
    throw routeError('เป้าหมายต้องเลือกคู่หน่วยยิง–ที่ตั้งยิงอย่างน้อย 1 คู่', 400, 'FIRING_PLAN_TARGET_PAIR_REQUIRED');
  }
  const pairById = new Map((plan?.pairs || []).map((pair) => [String(pair.id), pair]));
  const pairs = ids.map((id) => pairById.get(id));
  if (pairs.some((pair) => !pair)) {
    throw routeError('คู่หน่วยยิง–ที่ตั้งยิงไม่อยู่ในแผนนี้', 409, 'FIRING_PLAN_TARGET_PAIR_INVALID');
  }
  return pairs;
}

router.use(authenticate);
router.use(requireRole(...READ_ROLES));

router.get('/scenarios/:scenarioId/firing-plans', async (req, res) => {
  const { scenarioId } = req.params;
  if (!await ensureScenarioAccess(req, res, scenarioId)) return;
  const plans = await prisma.firingPlan.findMany({
    where: { scenarioId },
    orderBy: [{ startsAt: 'asc' }, { createdAt: 'asc' }],
    include: PLAN_INCLUDE,
  });
  res.json(plans.map(serializePlan));
});

router.get('/scenarios/:scenarioId/firing-plan-executions', async (req, res) => {
  const { scenarioId } = req.params;
  if (!await ensureScenarioAccess(req, res, scenarioId)) return;
  const serverNow = new Date();
  const executions = await prisma.firingPlanExecution.findMany({
    where: { scenarioId, cancelledAt: null },
    orderBy: [{ activatedAt: 'asc' }, { revision: 'asc' }],
    include: {
      ...EXECUTION_INCLUDE,
      acknowledgements: {
        where: { userId: req.user.id },
        select: { id: true, acknowledgedAt: true },
        take: 1,
      },
    },
  });
  res.json({
    serverNow: serverNow.toISOString(),
    executions: executions
      .filter((execution) => executionStatus(execution, serverNow) !== 'COMPLETED'
        || execution.acknowledgements.length === 0)
      .map((execution) => serializeExecution(
        execution,
        serverNow,
        execution.acknowledgements.length > 0,
      )),
  });
});

router.post('/scenarios/:scenarioId/firing-plans', requireRole(...WRITE_ROLES), async (req, res) => {
  const { scenarioId } = req.params;
  if (!await ensureScenarioAccess(req, res, scenarioId)) return;
  try {
    const name = cleanText(req.body?.name, 'ชื่อแผนการยิง');
    const ratePerMinute = FIRING_PLAN_RATE;
    const durationMinutes = normalizePlanDuration(req.body?.durationMinutes);
    const startsAt = validDate(req.body?.startsAt);
    const hHourAt = validDate(req.body?.hHourAt, 'เวลา น.');
    const endsAt = planEnd(startsAt, durationMinutes);
    assertHHourWithinWindow(hHourAt, startsAt, endsAt);

    const created = await runSerializableTransactionWithRetry(prisma, async (tx) => {
      const rawPairs = Array.isArray(req.body?.pairs) ? req.body.pairs : (
        req.body?.firingUnitId && req.body?.firingPointId
          ? [{ firingUnitId: req.body.firingUnitId, firingPointId: req.body.firingPointId }]
          : []
      );
      const pairs = await validatePlanPairs(tx, req.user, scenarioId, rawPairs);
      await assertPlanWindowAvailable(tx, {
        scenarioId,
        firingUnitIds: pairs.map((pair) => pair.firingUnitId),
        startsAt,
        endsAt,
      });
      const firstPair = pairs[0];
      return tx.firingPlan.create({
        data: {
          scenarioId,
          name,
          firingUnitId: firstPair.firingUnitId,
          firingPointId: firstPair.firingPointId,
          startsAt,
          hHourAt,
          endsAt,
          ratePerMinute,
          durationMinutes,
          createdById: req.user.id,
          updatedById: req.user.id,
          pairs: {
            create: pairs.map((pair) => ({
              scenarioId,
              firingUnitId: pair.firingUnitId,
              firingPointId: pair.firingPointId,
              sortOrder: pair.sortOrder,
            })),
          },
        },
        include: PLAN_INCLUDE,
      });
    });
    res.locals.entityChange = { entityType: 'firing-plan', entityId: created.id, scenarioId };
    res.status(201).json(serializePlan(created));
  } catch (error) {
    res.status(error.status || (error.code === 'P2034' ? 409 : 400)).json({ error: error.message, code: error.code });
  }
});

router.get('/firing-plans/:id', async (req, res) => {
  const plan = await loadPlan(prisma, req.params.id);
  if (!plan) return res.status(404).json({ error: 'ไม่พบแผนการยิง' });
  if (!await ensureScenarioAccess(req, res, plan.scenarioId)) return;
  res.json(serializePlan(plan));
});

router.post('/firing-plans/:id/executions', requireRole(...WRITE_ROLES), async (req, res) => {
  const serverNow = new Date();
  try {
    const execution = await runSerializableTransactionWithRetry(prisma, async (tx) => {
      const rawPlan = await loadPlan(tx, req.params.id);
      if (!rawPlan) throw routeError('ไม่พบแผนการยิง', 404, 'FIRING_PLAN_NOT_FOUND');
      await assertPlanAuthority(tx, req.user, rawPlan);
      await assertPlanUnlocked(tx, rawPlan.id, serverNow);
      const plan = serializePlan(rawPlan);
      const schedule = buildExecutionSchedule(plan, { now: serverNow });
      const latest = await tx.firingPlanExecution.aggregate({
        where: { firingPlanId: rawPlan.id },
        _max: { revision: true },
      });
      return tx.firingPlanExecution.create({
        data: {
          firingPlanId: rawPlan.id,
          scenarioId: rawPlan.scenarioId,
          firingUnitId: rawPlan.pairs?.[0]?.firingUnitId || rawPlan.firingUnitId,
          firingPointId: rawPlan.pairs?.[0]?.firingPointId || rawPlan.firingPointId,
          revision: Number(latest._max.revision || 0) + 1,
          activatedById: req.user.id,
          activatedAt: serverNow,
          displayStartsAt: schedule.displayStartsAt,
          executionStartsAt: schedule.executionStartsAt,
          executionEndsAt: schedule.executionEndsAt,
          scheduleSnapshot: schedule.snapshot,
        },
        include: EXECUTION_INCLUDE,
      });
    });
    res.locals.entityChange = {
      entityType: 'firing-plan-execution',
      entityId: execution.id,
      scenarioId: execution.scenarioId,
      action: 'activated',
    };
    const payload = { execution: serializeExecution(execution, serverNow), serverNow: serverNow.toISOString() };
    req.io?.to(execution.scenarioId).emit('firing-plan-execution:upsert', payload);
    res.status(201).json(payload);
  } catch (error) {
    res.status(error.status || (['P2034', 'P2002'].includes(error.code) ? 409 : 400)).json({
      error: error.message,
      code: error.code,
      details: error.details,
    });
  }
});

router.post('/firing-plan-executions/:id/cancel', requireRole(...WRITE_ROLES), async (req, res) => {
  const serverNow = new Date();
  try {
    const execution = await runSerializableTransactionWithRetry(prisma, async (tx) => {
      const current = await tx.firingPlanExecution.findUnique({
        where: { id: req.params.id },
        include: EXECUTION_INCLUDE,
      });
      if (!current) throw routeError('ไม่พบ Run ของแผนการยิง', 404, 'FIRING_PLAN_EXECUTION_NOT_FOUND');
      await assertPlanAuthority(tx, req.user, current);
      if (current.cancelledAt) return current;
      if (new Date(current.executionEndsAt).getTime() <= serverNow.getTime()) {
        throw routeError('Run นี้เสร็จสิ้นแล้ว ไม่สามารถยกเลิกได้', 409, 'FIRING_PLAN_EXECUTION_COMPLETED');
      }
      return tx.firingPlanExecution.update({
        where: { id: current.id },
        data: { cancelledAt: serverNow, cancelledById: req.user.id },
        include: EXECUTION_INCLUDE,
      });
    });
    res.locals.entityChange = {
      entityType: 'firing-plan-execution',
      entityId: execution.id,
      scenarioId: execution.scenarioId,
      action: 'cancelled',
    };
    const payload = { execution: serializeExecution(execution, serverNow), serverNow: serverNow.toISOString() };
    req.io?.to(execution.scenarioId).emit('firing-plan-execution:cancelled', payload);
    res.json(payload);
  } catch (error) {
    res.status(error.status || (error.code === 'P2034' ? 409 : 400)).json({ error: error.message, code: error.code });
  }
});

router.post('/firing-plan-executions/:id/acknowledge', async (req, res) => {
  const serverNow = new Date();
  try {
    const execution = await prisma.firingPlanExecution.findUnique({ where: { id: req.params.id } });
    if (!execution) throw routeError('ไม่พบ Run ของแผนการยิง', 404, 'FIRING_PLAN_EXECUTION_NOT_FOUND');
    if (!await ensureScenarioAccess(req, res, execution.scenarioId)) return;
    if (executionStatus(execution, serverNow) !== 'COMPLETED') {
      throw routeError('รับทราบได้หลังแผนการยิงเสร็จสิ้นแล้ว', 409, 'FIRING_PLAN_EXECUTION_NOT_COMPLETED');
    }
    const acknowledgement = await prisma.firingPlanExecutionAcknowledgement.upsert({
      where: { executionId_userId: { executionId: execution.id, userId: req.user.id } },
      create: { executionId: execution.id, userId: req.user.id },
      update: { acknowledgedAt: serverNow },
    });
    res.locals.entityChange = {
      entityType: 'firing-plan-execution-acknowledgement',
      entityId: acknowledgement.id,
      scenarioId: execution.scenarioId,
      action: 'acknowledged',
    };
    res.locals.suppressScenarioBroadcast = true;
    const payload = {
      executionId: execution.id,
      userId: req.user.id,
      acknowledgedAt: acknowledgement.acknowledgedAt,
    };
    req.io?.toUser(req.user.id).emit('firing-plan-execution:acknowledged', payload);
    res.json({ ok: true, ...payload });
  } catch (error) {
    res.status(error.status || 400).json({ error: error.message, code: error.code });
  }
});

router.patch('/firing-plans/:id', requireRole(...WRITE_ROLES), async (req, res) => {
  try {
    const updated = await runSerializableTransactionWithRetry(prisma, async (tx) => {
      const current = await loadPlan(tx, req.params.id);
      if (!current) throw routeError('ไม่พบแผนการยิง', 404, 'FIRING_PLAN_NOT_FOUND');
      await assertPlanAuthority(tx, req.user, current);
      await assertPlanUnlocked(tx, current.id);

      const data = { updatedById: req.user.id };
      if (req.body?.name !== undefined) data.name = cleanText(req.body.name, 'ชื่อแผนการยิง');
      const nextRate = FIRING_PLAN_RATE;
      data.ratePerMinute = nextRate;
      const nextDuration = req.body?.durationMinutes === undefined
        ? current.durationMinutes
        : normalizePlanDuration(req.body.durationMinutes);
      if (nextDuration < current.durationMinutes && !canShrinkPlan(current.engagements, nextRate, nextDuration)) {
        throw routeError('ลดระยะเวลาไม่ได้ เพราะยังมีเป้าหมายหรือช่วงยิงอยู่นอกแผน', 409, 'FIRING_PLAN_DURATION_IN_USE');
      }
      data.durationMinutes = nextDuration;
      const nextStart = req.body?.startsAt === undefined ? current.startsAt : validDate(req.body.startsAt);
      const nextHHour = req.body?.hHourAt === undefined ? current.hHourAt : validDate(req.body.hHourAt, 'เวลา น.');
      data.startsAt = nextStart;
      data.hHourAt = nextHHour;
      data.endsAt = planEnd(nextStart, nextDuration);
      assertHHourWithinWindow(data.hHourAt, data.startsAt, data.endsAt);
      await assertPlanWindowAvailable(tx, {
        scenarioId: current.scenarioId,
        firingUnitIds: (current.pairs || []).map((pair) => pair.firingUnitId),
        startsAt: data.startsAt,
        endsAt: data.endsAt,
        excludeId: current.id,
      });
      return tx.firingPlan.update({ where: { id: current.id }, data, include: PLAN_INCLUDE });
    });
    res.locals.entityChange = { entityType: 'firing-plan', entityId: updated.id, scenarioId: updated.scenarioId };
    res.json(serializePlan(updated));
  } catch (error) {
    res.status(error.status || (error.code === 'P2034' ? 409 : 400)).json({ error: error.message, code: error.code });
  }
});

router.delete('/firing-plans/:id', requireRole(...WRITE_ROLES), async (req, res) => {
  try {
    const current = await loadPlan(prisma, req.params.id);
    if (!current) return res.status(404).json({ error: 'ไม่พบแผนการยิง' });
    await assertPlanAuthority(prisma, req.user, current);
    await assertPlanUnlocked(prisma, current.id);
    await prisma.firingPlan.delete({ where: { id: current.id } });
    res.locals.entityChange = { entityType: 'firing-plan', entityId: current.id, scenarioId: current.scenarioId };
    res.json({ ok: true, id: current.id, scenarioId: current.scenarioId });
  } catch (error) {
    res.status(error.status || 400).json({ error: error.message, code: error.code });
  }
});

router.post('/firing-plans/:id/pairs', requireRole(...WRITE_ROLES), async (req, res) => {
  try {
    const result = await runSerializableTransactionWithRetry(prisma, async (tx) => {
      const plan = await loadPlan(tx, req.params.id);
      if (!plan) throw routeError('ไม่พบแผนการยิง', 404, 'FIRING_PLAN_NOT_FOUND');
      await assertPlanAuthority(tx, req.user, plan);
      await assertPlanUnlocked(tx, plan.id);
      const candidate = {
        firingUnitId: req.body?.firingUnitId,
        firingPointId: req.body?.firingPointId,
      };
      const validated = await validatePlanPairs(tx, req.user, plan.scenarioId, [
        ...(plan.pairs || []).map((pair) => ({ firingUnitId: pair.firingUnitId, firingPointId: pair.firingPointId })),
        candidate,
      ]);
      const nextPair = validated[validated.length - 1];
      await assertPlanWindowAvailable(tx, {
        scenarioId: plan.scenarioId,
        firingUnitIds: [nextPair.firingUnitId],
        startsAt: plan.startsAt,
        endsAt: plan.endsAt,
        excludeId: plan.id,
      });
      await tx.firingPlanPair.create({
        data: {
          firingPlanId: plan.id,
          scenarioId: plan.scenarioId,
          firingUnitId: nextPair.firingUnitId,
          firingPointId: nextPair.firingPointId,
          sortOrder: plan.pairs.length,
        },
      });
      await tx.firingPlan.update({ where: { id: plan.id }, data: { updatedById: req.user.id } });
      return loadPlan(tx, plan.id);
    });
    res.locals.entityChange = { entityType: 'firing-plan', entityId: result.id, scenarioId: result.scenarioId };
    res.status(201).json(serializePlan(result));
  } catch (error) {
    res.status(error.status || (['P2002', 'P2034'].includes(error.code) ? 409 : 400)).json({ error: error.message, code: error.code });
  }
});

router.patch('/firing-plan-pairs/:id', requireRole(...WRITE_ROLES), async (req, res) => {
  try {
    const result = await runSerializableTransactionWithRetry(prisma, async (tx) => {
      const pair = await tx.firingPlanPair.findUnique({ where: { id: req.params.id } });
      if (!pair) throw routeError('ไม่พบคู่หน่วยยิง–ที่ตั้งยิง', 404, 'FIRING_PLAN_PAIR_NOT_FOUND');
      const plan = await loadPlan(tx, pair.firingPlanId);
      await assertPlanAuthority(tx, req.user, plan);
      await assertPlanUnlocked(tx, plan.id);
      if (req.body?.firingUnitId && String(req.body.firingUnitId) !== String(pair.firingUnitId)) {
        throw routeError('ไม่สามารถเปลี่ยนหน่วยของคู่เดิมได้ ให้ลบแล้วเพิ่มคู่ใหม่', 409, 'FIRING_PLAN_PAIR_UNIT_IMMUTABLE');
      }
      const firingPointId = String(req.body?.firingPointId || '');
      const point = await tx.firingPoint.findFirst({
        where: { id: firingPointId, scenarioId: plan.scenarioId },
        select: { id: true },
      });
      if (!point) throw routeError('ไม่พบที่ตั้งยิงใน Scenario นี้', 404, 'FIRING_PLAN_POINT_NOT_FOUND');
      await tx.firingPlanPair.update({ where: { id: pair.id }, data: { firingPointId } });
      await tx.firingPlanEngagementPair.updateMany({
        where: { firingPlanPairId: pair.id },
        data: { computationStatus: 'STALE' },
      });
      if (String(plan.firingUnitId) === String(pair.firingUnitId)) {
        await tx.firingPlan.update({
          where: { id: plan.id },
          data: { firingPointId, updatedById: req.user.id },
        });
      } else {
        await tx.firingPlan.update({ where: { id: plan.id }, data: { updatedById: req.user.id } });
      }
      return loadPlan(tx, plan.id);
    });
    res.locals.entityChange = { entityType: 'firing-plan', entityId: result.id, scenarioId: result.scenarioId };
    res.json(serializePlan(result));
  } catch (error) {
    res.status(error.status || (['P2002', 'P2034'].includes(error.code) ? 409 : 400)).json({ error: error.message, code: error.code });
  }
});

router.delete('/firing-plan-pairs/:id', requireRole(...WRITE_ROLES), async (req, res) => {
  try {
    const result = await runSerializableTransactionWithRetry(prisma, async (tx) => {
      const pair = await tx.firingPlanPair.findUnique({ where: { id: req.params.id } });
      if (!pair) throw routeError('ไม่พบคู่หน่วยยิง–ที่ตั้งยิง', 404, 'FIRING_PLAN_PAIR_NOT_FOUND');
      const plan = await loadPlan(tx, pair.firingPlanId);
      await assertPlanAuthority(tx, req.user, plan);
      await assertPlanUnlocked(tx, plan.id);
      if ((plan.pairs || []).length <= 1) {
        throw routeError('แผนต้องเหลือคู่หน่วยยิง–ที่ตั้งยิงอย่างน้อย 1 คู่', 409, 'FIRING_PLAN_PAIR_LAST');
      }
      const orphanTarget = (plan.engagements || []).find((engagement) => (
        engagement.pairAssignments?.length === 1
        && String(engagement.pairAssignments[0].firingPlanPairId) === String(pair.id)
      ));
      if (orphanTarget) {
        throw routeError(`ต้องเลือกคู่ยิงอื่นให้ ${targetSnapshot(orphanTarget).number || 'เป้าหมาย'} ก่อนลบคู่นี้`, 409, 'FIRING_PLAN_PAIR_IN_USE');
      }
      await tx.firingPlanPair.delete({ where: { id: pair.id } });
      const remaining = (plan.pairs || []).filter((item) => item.id !== pair.id);
      const first = remaining[0];
      await tx.firingPlan.update({
        where: { id: plan.id },
        data: {
          firingUnitId: first.firingUnitId,
          firingPointId: first.firingPointId,
          updatedById: req.user.id,
        },
      });
      return loadPlan(tx, plan.id);
    });
    res.locals.entityChange = { entityType: 'firing-plan', entityId: result.id, scenarioId: result.scenarioId };
    res.json(serializePlan(result));
  } catch (error) {
    res.status(error.status || (error.code === 'P2034' ? 409 : 400)).json({ error: error.message, code: error.code });
  }
});

router.post('/firing-plans/:id/engagements', requireRole(...WRITE_ROLES), async (req, res) => {
  try {
    const result = await runSerializableTransactionWithRetry(prisma, async (tx) => {
      const plan = await loadPlan(tx, req.params.id);
      if (!plan) throw routeError('ไม่พบแผนการยิง', 404, 'FIRING_PLAN_NOT_FOUND');
      await assertPlanAuthority(tx, req.user, plan);
      await assertPlanUnlocked(tx, plan.id);
      await assertTarget(tx, plan.scenarioId, req.body?.missionId, req.body?.positionId);
      const selectedPairs = selectedPlanPairs(plan, req.body?.pairIds);
      const startTick = normalizeStartTick(req.body?.startTick, plan.durationMinutes * plan.ratePerMinute);
      const requestedDurationMinutes = normalizeEngagementDuration(req.body?.requestedDurationMinutes ?? 1);
      const candidate = { startTick, requestedDurationMinutes };
      assertUniqueStarts([...plan.engagements, candidate]);
      assertMarkerDoesNotTruncatePrevious(plan.engagements, candidate, plan.ratePerMinute);
      await tx.firingPlanEngagement.create({
        data: {
          firingPlanId: plan.id,
          missionId: req.body?.missionId ? String(req.body.missionId) : null,
          positionId: req.body?.positionId ? String(req.body.positionId) : null,
          startTick,
          requestedDurationMinutes,
          computationControls: null,
          computationStatus: 'REQUIRED',
          pairAssignments: {
            create: selectedPairs.map((pair) => ({ firingPlanPairId: pair.id })),
          },
        },
      });
      await tx.firingPlan.update({ where: { id: plan.id }, data: { updatedById: req.user.id } });
      return loadPlan(tx, plan.id);
    });
    res.locals.entityChange = { entityType: 'firing-plan', entityId: result.id, scenarioId: result.scenarioId };
    res.status(201).json(serializePlan(result));
  } catch (error) {
    res.status(error.status || (error.code === 'P2034' || error.code === 'P2002' ? 409 : 400)).json({ error: error.message, code: error.code });
  }
});

router.put('/firing-plan-engagements/:id/pairs', requireRole(...WRITE_ROLES), async (req, res) => {
  try {
    const result = await runSerializableTransactionWithRetry(prisma, async (tx) => {
      const engagement = await tx.firingPlanEngagement.findUnique({ where: { id: req.params.id } });
      if (!engagement) throw routeError('ไม่พบรายการเป้าหมาย', 404, 'FIRING_PLAN_ENGAGEMENT_NOT_FOUND');
      const plan = await loadPlan(tx, engagement.firingPlanId);
      await assertPlanAuthority(tx, req.user, plan);
      await assertPlanUnlocked(tx, plan.id);
      const selectedPairs = selectedPlanPairs(plan, req.body?.pairIds);
      const selectedIds = new Set(selectedPairs.map((pair) => String(pair.id)));
      const currentAssignments = plan.engagements.find((row) => row.id === engagement.id)?.pairAssignments || [];
      const removeIds = currentAssignments
        .filter((assignment) => !selectedIds.has(String(assignment.firingPlanPairId)))
        .map((assignment) => assignment.id);
      if (removeIds.length) await tx.firingPlanEngagementPair.deleteMany({ where: { id: { in: removeIds } } });
      const currentPairIds = new Set(currentAssignments.map((assignment) => String(assignment.firingPlanPairId)));
      const addPairs = selectedPairs.filter((pair) => !currentPairIds.has(String(pair.id)));
      if (addPairs.length) {
        await tx.firingPlanEngagementPair.createMany({
          data: addPairs.map((pair) => ({ engagementId: engagement.id, firingPlanPairId: pair.id })),
        });
      }
      await tx.firingPlan.update({ where: { id: plan.id }, data: { updatedById: req.user.id } });
      return loadPlan(tx, plan.id);
    });
    res.locals.entityChange = { entityType: 'firing-plan', entityId: result.id, scenarioId: result.scenarioId };
    res.json(serializePlan(result));
  } catch (error) {
    res.status(error.status || (['P2002', 'P2034'].includes(error.code) ? 409 : 400)).json({ error: error.message, code: error.code });
  }
});

router.patch('/firing-plan-engagement-pairs/:id', requireRole(...WRITE_ROLES), async (req, res) => {
  try {
    const result = await runSerializableTransactionWithRetry(prisma, async (tx) => {
      const assignment = await tx.firingPlanEngagementPair.findUnique({
        where: { id: req.params.id },
        include: { engagement: true },
      });
      if (!assignment) throw routeError('ไม่พบคู่ยิงของเป้าหมาย', 404, 'FIRING_PLAN_ENGAGEMENT_PAIR_NOT_FOUND');
      const plan = await loadPlan(tx, assignment.engagement.firingPlanId);
      await assertPlanAuthority(tx, req.user, plan);
      await assertPlanUnlocked(tx, plan.id);
      const data = {};
      if (req.body?.computationControls !== undefined) data.computationControls = req.body.computationControls || null;
      if (req.body?.computationSnapshot !== undefined) data.computationSnapshot = req.body.computationSnapshot || null;
      if (req.body?.sourceSignature !== undefined && req.body.sourceSignature !== 'CURRENT') {
        data.sourceSignature = req.body.sourceSignature || null;
      }
      if (req.body?.computationStatus !== undefined) {
        const status = String(req.body.computationStatus || '').toUpperCase();
        if (!COMPUTATION_STATUSES.has(status)) throw routeError('สถานะการคำนวณไม่ถูกต้อง');
        data.computationStatus = status;
        data.computedAt = ['UPDATED', 'READY'].includes(status) ? new Date() : assignment.computedAt;
      }
      await tx.firingPlanEngagementPair.update({ where: { id: assignment.id }, data });
      await tx.firingPlan.update({ where: { id: plan.id }, data: { updatedById: req.user.id } });
      let refreshed = await loadPlan(tx, plan.id);
      if (req.body?.sourceSignature === 'CURRENT') {
        const refreshedEngagement = refreshed.engagements.find((row) => row.id === assignment.engagementId);
        const refreshedAssignment = refreshedEngagement?.pairAssignments.find((row) => row.id === assignment.id);
        await tx.firingPlanEngagementPair.update({
          where: { id: assignment.id },
          data: { sourceSignature: currentSourceSignature(refreshed, refreshedEngagement, refreshedAssignment) },
        });
        refreshed = await loadPlan(tx, plan.id);
      }
      return refreshed;
    });
    res.locals.entityChange = { entityType: 'firing-plan', entityId: result.id, scenarioId: result.scenarioId };
    res.json(serializePlan(result));
  } catch (error) {
    res.status(error.status || (['P2002', 'P2034'].includes(error.code) ? 409 : 400)).json({ error: error.message, code: error.code });
  }
});

router.patch('/firing-plan-engagements/:id', requireRole(...WRITE_ROLES), async (req, res) => {
  try {
    const result = await runSerializableTransactionWithRetry(prisma, async (tx) => {
      const engagement = await tx.firingPlanEngagement.findUnique({ where: { id: req.params.id } });
      if (!engagement) throw routeError('ไม่พบรายการเป้าหมาย', 404, 'FIRING_PLAN_ENGAGEMENT_NOT_FOUND');
      const plan = await loadPlan(tx, engagement.firingPlanId);
      await assertPlanAuthority(tx, req.user, plan);
      await assertPlanUnlocked(tx, plan.id);
      const data = {};
      const nextStart = req.body?.startTick === undefined
        ? engagement.startTick
        : normalizeStartTick(req.body.startTick, plan.durationMinutes * plan.ratePerMinute);
      const nextDuration = req.body?.requestedDurationMinutes === undefined
        ? engagement.requestedDurationMinutes
        : normalizeEngagementDuration(req.body.requestedDurationMinutes);
      const candidate = { ...engagement, startTick: nextStart, requestedDurationMinutes: nextDuration };
      assertUniqueStarts(plan.engagements.map((row) => (row.id === engagement.id ? candidate : row)));
      assertMarkerDoesNotTruncatePrevious(plan.engagements, candidate, plan.ratePerMinute);
      if (req.body?.startTick !== undefined) data.startTick = nextStart;
      if (req.body?.requestedDurationMinutes !== undefined) data.requestedDurationMinutes = nextDuration;
      if (req.body?.computationControls !== undefined) data.computationControls = req.body.computationControls || null;
      if (req.body?.computationSnapshot !== undefined) data.computationSnapshot = req.body.computationSnapshot || null;
      if (req.body?.sourceSignature !== undefined && req.body.sourceSignature !== 'CURRENT') {
        data.sourceSignature = req.body.sourceSignature || null;
      }
      if (req.body?.computationStatus !== undefined) {
        const status = String(req.body.computationStatus || '').toUpperCase();
        if (!COMPUTATION_STATUSES.has(status)) throw routeError('สถานะการคำนวณไม่ถูกต้อง');
        data.computationStatus = status;
        data.computedAt = ['UPDATED', 'READY'].includes(status) ? new Date() : engagement.computedAt;
      }
      await tx.firingPlanEngagement.update({ where: { id: engagement.id }, data });
      await tx.firingPlan.update({ where: { id: plan.id }, data: { updatedById: req.user.id } });
      let refreshed = await loadPlan(tx, plan.id);
      if (req.body?.sourceSignature === 'CURRENT') {
        const refreshedEngagement = refreshed.engagements.find((row) => row.id === engagement.id);
        await tx.firingPlanEngagement.update({
          where: { id: engagement.id },
          data: { sourceSignature: currentSourceSignature(refreshed, refreshedEngagement) },
        });
        refreshed = await loadPlan(tx, plan.id);
      }
      return refreshed;
    });
    res.locals.entityChange = { entityType: 'firing-plan', entityId: result.id, scenarioId: result.scenarioId };
    res.json(serializePlan(result));
  } catch (error) {
    res.status(error.status || (error.code === 'P2034' || error.code === 'P2002' ? 409 : 400)).json({ error: error.message, code: error.code });
  }
});

router.delete('/firing-plan-engagements/:id', requireRole(...WRITE_ROLES), async (req, res) => {
  try {
    const result = await runSerializableTransactionWithRetry(prisma, async (tx) => {
      const engagement = await tx.firingPlanEngagement.findUnique({ where: { id: req.params.id } });
      if (!engagement) throw routeError('ไม่พบรายการเป้าหมาย', 404, 'FIRING_PLAN_ENGAGEMENT_NOT_FOUND');
      const plan = await loadPlan(tx, engagement.firingPlanId);
      await assertPlanAuthority(tx, req.user, plan);
      await assertPlanUnlocked(tx, plan.id);
      await tx.firingPlanEngagement.delete({ where: { id: engagement.id } });
      await tx.firingPlan.update({ where: { id: plan.id }, data: { updatedById: req.user.id } });
      return loadPlan(tx, plan.id);
    });
    res.locals.entityChange = { entityType: 'firing-plan', entityId: result.id, scenarioId: result.scenarioId };
    res.json(serializePlan(result));
  } catch (error) {
    res.status(error.status || (error.code === 'P2034' ? 409 : 400)).json({ error: error.message, code: error.code });
  }
});

router.get([
  '/firing-plan-engagements/:id/special-corrections',
  '/firing-plan-engagement-pairs/:id/special-corrections',
], async (req, res) => {
  const pairRoute = req.path.includes('engagement-pairs');
  const assignment = pairRoute ? await prisma.firingPlanEngagementPair.findUnique({
    where: { id: req.params.id },
    include: { engagement: { include: { firingPlan: true } } },
  }) : null;
  const engagement = assignment?.engagement || await prisma.firingPlanEngagement.findUnique({
    where: { id: req.params.id },
    include: { firingPlan: true },
  });
  if (!engagement) return res.status(404).json({ error: 'ไม่พบรายการเป้าหมาย' });
  if (!await ensureScenarioAccess(req, res, engagement.firingPlan.scenarioId)) return;
  const batches = await prisma.firingPlanSpecialBatch.findMany({
    where: assignment ? { engagementPairId: assignment.id } : { engagementId: engagement.id },
    orderBy: { createdAt: 'desc' },
    include: { createdBy: { select: { id: true, displayName: true, username: true } } },
  });
  res.json(batches.map(serializePlanningSpecialBatch));
});

router.post([
  '/firing-plan-engagements/:id/special-corrections',
  '/firing-plan-engagement-pairs/:id/special-corrections',
], requireRole(...WRITE_ROLES), async (req, res) => {
  try {
    const specialMode = String(req.body?.specialMode || '').toUpperCase();
    const sourceMode = String(req.body?.sourceMode || '').toUpperCase();
    if (!SPECIAL_MODES.has(specialMode)) throw routeError('รูปแบบ Special Correction ไม่ถูกต้อง');
    if (!SOURCE_MODES.has(sourceMode)) throw routeError('แหล่ง Correction ไม่ถูกต้อง');
    const result = await runSerializableTransactionWithRetry(prisma, async (tx) => {
      const pairRoute = req.path.includes('engagement-pairs');
      const assignment = pairRoute ? await tx.firingPlanEngagementPair.findUnique({
        where: { id: req.params.id },
        include: {
          engagement: { include: { firingPlan: true } },
          firingPlanPair: true,
        },
      }) : null;
      const engagement = assignment?.engagement || await tx.firingPlanEngagement.findUnique({
        where: { id: req.params.id },
        include: { firingPlan: true },
      });
      if (!engagement) throw routeError('ไม่พบรายการเป้าหมาย', 404, 'FIRING_PLAN_ENGAGEMENT_NOT_FOUND');
      if (assignment) await assertUnitAuthority(tx, req.user, engagement.firingPlan.scenarioId, assignment.firingPlanPair.firingUnitId);
      else await assertUnitAuthority(tx, req.user, engagement.firingPlan.scenarioId, engagement.firingPlan.firingUnitId);
      await assertPlanUnlocked(tx, engagement.firingPlanId);
      const inputs = req.body?.inputs && typeof req.body.inputs === 'object' ? req.body.inputs : {};
      const sourceInput = inputs.source && typeof inputs.source === 'object' ? inputs.source : {};
      const batchInput = inputs.batch && typeof inputs.batch === 'object' ? inputs.batch : {};
      const metSubtype = String(sourceInput.metSubtype || batchInput.metSubtype || '').trim();
      const inferredSourceReferenceId = sourceMode === 'REGISTRATION'
        ? sourceInput.registrationCorrectionId
        : sourceMode === 'MET' && metSubtype === 'metVE'
          ? sourceInput.metMessageId
          : sourceMode === 'MET'
            ? sourceInput.concurrentRecordId
            : null;
      const sourceReferenceId = (req.body?.sourceReferenceId || inferredSourceReferenceId)
        ? String(req.body?.sourceReferenceId || inferredSourceReferenceId)
        : null;
      if (sourceMode !== 'NO_CORR' && !sourceReferenceId) {
        throw routeError('ต้องเลือก Saved Correction source');
      }
      if (sourceMode === 'REGISTRATION') {
        const source = await tx.registrationCorrection.findFirst({
          where: { id: sourceReferenceId, scenarioId: engagement.firingPlan.scenarioId },
          select: { id: true },
        });
        if (!source) throw routeError('ไม่พบ Registration Correction ใน Scenario นี้', 404, 'FIRING_PLAN_CORRECTION_NOT_FOUND');
      }
      if (sourceMode === 'MET') {
        if (metSubtype === 'metVE') {
          const metMessageId = sourceInput.metMessageId || sourceReferenceId;
          const metMessage = await tx.metMessage.findFirst({
            where: { id: String(metMessageId), scenarioId: engagement.firingPlan.scenarioId },
            select: { id: true },
          });
          if (!metMessage) throw routeError('ไม่พบข่าวอุตุนิยมใน Scenario นี้', 404, 'FIRING_PLAN_CORRECTION_NOT_FOUND');
        } else {
          const concurrentRecordId = sourceInput.concurrentRecordId || sourceReferenceId;
          const concurrent = await tx.metCorrectionRecord.findFirst({
            where: { id: String(concurrentRecordId), scenarioId: engagement.firingPlan.scenarioId, mode: 'concurrent' },
            select: { id: true },
          });
          if (!concurrent) throw routeError('ไม่พบ Concurrent Met Correction ใน Scenario นี้', 404, 'FIRING_PLAN_CORRECTION_NOT_FOUND');
          if (!sourceInput.metMessageId) throw routeError('ต้องเลือกข่าวอุตุนิยมสำหรับ Subsequent Met');
          const metMessage = await tx.metMessage.findFirst({
            where: { id: String(sourceInput.metMessageId), scenarioId: engagement.firingPlan.scenarioId },
            select: { id: true },
          });
          if (!metMessage) throw routeError('ไม่พบข่าวอุตุนิยมใน Scenario นี้', 404, 'FIRING_PLAN_CORRECTION_NOT_FOUND');
        }
      }
      const unit = await tx.firingUnit.findUnique({
        where: { id: assignment?.firingPlanPair?.firingUnitId || engagement.firingPlan.firingUnitId },
        select: { gunCount: true },
      });
      const gunCount = Number(unit?.gunCount || 0);
      const gunResults = Array.isArray(req.body?.gunResults) ? req.body.gunResults : [];
      const gunNumbers = new Set(gunResults.map((row) => Number(row?.gunNumber)));
      if (gunResults.length !== gunCount || gunNumbers.size !== gunCount
        || [...gunNumbers].some((gun) => !Number.isInteger(gun) || gun < 1 || gun > gunCount)) {
        throw routeError('ผล Planning Special Correction ต้องครบทุกปืนของหน่วย', 409, 'FIRING_PLAN_SPECIAL_GUNS_INCOMPLETE');
      }
      if (gunResults.some((row) => !row?.finalData || row.finalData.deflection == null || row.finalData.qe == null)) {
        throw routeError('ผล Planning Special Correction ต้องมี ท. และ QE ครบทุกปืน', 409, 'FIRING_PLAN_SPECIAL_DATA_INCOMPLETE');
      }
      await tx.firingPlanSpecialBatch.updateMany({
        where: assignment
          ? { engagementPairId: assignment.id, isActive: true }
          : { engagementId: engagement.id, isActive: true },
        data: { isActive: false },
      });
      const batch = await tx.firingPlanSpecialBatch.create({
        data: {
          engagementId: engagement.id,
          engagementPairId: assignment?.id || null,
          specialMode,
          sourceMode,
          sourceReferenceId,
          inputs,
          gunResults,
          sourceSignature: req.body?.sourceSignature || null,
          createdById: req.user.id,
        },
        include: { createdBy: { select: { id: true, displayName: true, username: true } } },
      });
      if (assignment) {
        await tx.firingPlanEngagementPair.update({
          where: { id: assignment.id },
          data: { computationStatus: 'READY', computedAt: new Date() },
        });
      } else {
        await tx.firingPlanEngagement.update({
          where: { id: engagement.id },
          data: { computationStatus: 'READY', computedAt: new Date() },
        });
      }
      await tx.firingPlan.update({ where: { id: engagement.firingPlanId }, data: { updatedById: req.user.id } });
      return { batch, scenarioId: engagement.firingPlan.scenarioId, planId: engagement.firingPlanId };
    });
    res.locals.entityChange = { entityType: 'firing-plan', entityId: result.planId, scenarioId: result.scenarioId };
    res.status(201).json(serializePlanningSpecialBatch(result.batch));
  } catch (error) {
    res.status(error.status || (error.code === 'P2034' ? 409 : 400)).json({ error: error.message, code: error.code });
  }
});

router.delete([
  '/firing-plan-engagements/:id/special-corrections/active',
  '/firing-plan-engagement-pairs/:id/special-corrections/active',
], requireRole(...WRITE_ROLES), async (req, res) => {
  try {
    const result = await runSerializableTransactionWithRetry(prisma, async (tx) => {
      const pairRoute = req.path.includes('engagement-pairs');
      const assignment = pairRoute ? await tx.firingPlanEngagementPair.findUnique({
        where: { id: req.params.id },
        include: {
          engagement: { include: { firingPlan: true } },
          firingPlanPair: true,
        },
      }) : null;
      const engagement = assignment?.engagement || await tx.firingPlanEngagement.findUnique({
        where: { id: req.params.id },
        include: { firingPlan: true },
      });
      if (!engagement) throw routeError('ไม่พบรายการเป้าหมาย', 404, 'FIRING_PLAN_ENGAGEMENT_NOT_FOUND');
      if (assignment) await assertUnitAuthority(tx, req.user, engagement.firingPlan.scenarioId, assignment.firingPlanPair.firingUnitId);
      else await assertUnitAuthority(tx, req.user, engagement.firingPlan.scenarioId, engagement.firingPlan.firingUnitId);
      await assertPlanUnlocked(tx, engagement.firingPlanId);
      await tx.firingPlanSpecialBatch.updateMany({
        where: assignment
          ? { engagementPairId: assignment.id, isActive: true }
          : { engagementId: engagement.id, isActive: true },
        data: { isActive: false },
      });
      if (assignment) {
        await tx.firingPlanEngagementPair.update({
          where: { id: assignment.id },
          data: { computationStatus: assignment.computationSnapshot ? 'UPDATED' : 'REQUIRED' },
        });
      } else {
        await tx.firingPlanEngagement.update({
          where: { id: engagement.id },
          data: { computationStatus: engagement.computationSnapshot ? 'UPDATED' : 'REQUIRED' },
        });
      }
      await tx.firingPlan.update({
        where: { id: engagement.firingPlanId },
        data: { updatedById: req.user.id },
      });
      return loadPlan(tx, engagement.firingPlanId);
    });
    res.locals.entityChange = { entityType: 'firing-plan', entityId: result.id, scenarioId: result.scenarioId };
    res.json(serializePlan(result));
  } catch (error) {
    res.status(error.status || (error.code === 'P2034' ? 409 : 400)).json({ error: error.message, code: error.code });
  }
});

module.exports = router;
