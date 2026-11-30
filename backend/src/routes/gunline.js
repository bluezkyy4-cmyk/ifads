const express = require('express');
const bcrypt = require('bcryptjs');
const prisma = require('../db/prisma');
const { FIRING_POINT_ORDER_BY } = require('../services/firingPointOrder');
const { authenticate, requireRole } = require('../middleware/auth');
const {
  advanceGunlineShotFire,
  canGunFireCommand,
  getGunlineShotProgress,
  getGunlineShotAssignment,
  getGunlineShotStatus,
  getFiringUnitGunNumbers,
  getGunlineControlReadyState,
  getGunlineEvidenceGate,
  isGunlineCommandEndOfMission,
  mergeGunlinePresentationData,
  normalizeGunlineShotNumber,
  selectFiringSheetForCommand,
  validateGunlineActiveFiringPoint,
  withGunlineShotStatus,
} = require('../services/gunline');
const {
  assertGunlineSimulationAuthority,
  stationOwnerUserIds,
} = require('../services/fdcHierarchy');
const {
  buildFireAction,
  buildMassFireGroupFireAction,
  getEligibleCommands,
  publicFireEvent,
} = require('../services/fireConfirmation');
const { massFireMembers, massFireParticipatingMembers } = require('../services/massFire');
const { buildFireAlert, emitFireAlert } = require('../services/fireAlert');
const {
  createObserverFireAlert,
  emitObserverFireAlert,
} = require('../services/observerFireAlerts');
const { observerScenarioRoom } = require('../socket/rooms');
const { writeAuditLog } = require('../services/auditLog');
const { runSerializableTransactionWithRetry } = require('../services/missionNumbering');
const {
  emitOperationalAlert,
  reconcileGunlineStateAlerts,
  upsertGunProgressAlert,
} = require('../services/operationalAlerts');
const {
  canMoveGunUserMapping,
  publicGunAssignment,
  publicGunUser,
  validateGunNumberForUnit,
} = require('../services/gunUserAssignments');
const { gunBelongsToFiringUnit } = require('../services/firingUnitPlatoons');

const router = express.Router();
const sseClients = new Map();

async function emitChangedOperationalAlerts(io, results = []) {
  for (const result of results) {
    if (result?.changed && result?.alert) await emitOperationalAlert(io, prisma, result.alert);
  }
}

router.use(authenticate);

function mappingOperationalUnits(mapping) {
  const source = mapping?.firingUnit;
  if (!source) return [];
  return [source, ...(source.platoonUnits || []).filter((unit) => gunBelongsToFiringUnit(unit, mapping.gunNumber))];
}

function clientKeys(mapping) {
  return mappingOperationalUnits(mapping).map((unit) => `${mapping.scenarioId}:${unit.id}:${mapping.gunNumber}`);
}

function mappingForCommand(mapping, command) {
  const unit = mappingOperationalUnits(mapping).find((candidate) => String(candidate.id) === String(command?.firingUnitId));
  return unit ? { ...mapping, firingUnit: unit, firingUnitId: unit.id } : null;
}

function publicCommand(command) {
  return {
    id: command.id,
    executionId: command.executionId || command.commandData?.executionId || null,
    scenarioId: command.scenarioId,
    missionId: command.missionId,
    firingUnitId: command.firingUnitId,
    firingPointId: command.firingPointId,
    gunNumber: command.gunNumber,
    targetNumber: command.targetNumber,
    status: command.status,
    endOfMission: command.endOfMission === true,
    commandData: command.commandData || {},
    df: command.df,
    qe: command.qe,
    receivedAt: command.receivedAt,
    readyAt: command.readyAt,
    createdAt: command.createdAt,
    updatedAt: command.updatedAt,
  };
}

async function enrichCommandsWithRecordRows(commands, client = prisma) {
  const missionIds = [...new Set(commands.map((command) => command.missionId).filter(Boolean))];
  if (!missionIds.length) return commands;

  const sheets = await client.firingSheet.findMany({
    where: { missionId: { in: missionIds } },
    orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }],
  });
  const sheetsByMission = new Map();
  sheets.forEach((sheet) => {
    const rows = sheetsByMission.get(sheet.missionId) || [];
    rows.push(sheet);
    sheetsByMission.set(sheet.missionId, rows);
  });
  const rounds = await client.missionRound.findMany({
    where: { missionId: { in: missionIds } },
    orderBy: [{ missionId: 'asc' }, { roundSeq: 'asc' }],
  });
  const roundsByMission = new Map();
  rounds.forEach((round) => {
    const rows = roundsByMission.get(round.missionId) || [];
    rows.push(round);
    roundsByMission.set(round.missionId, rows);
  });

  return commands.map((command) => {
    const allMissionRounds = roundsByMission.get(command.missionId) || [];
    const executionId = String(command.executionId || command.commandData?.executionId || '').trim();
    const missionRounds = executionId
      ? allMissionRounds.filter((round) => String(round.executionId || '') === executionId)
      : allMissionRounds;
    const matchingSheet = selectFiringSheetForCommand(sheetsByMission.get(command.missionId) || [], command);
    return {
      ...command,
      endOfMission: isGunlineCommandEndOfMission(command, missionRounds),
      commandData: mergeGunlinePresentationData(
        command.commandData || {},
        matchingSheet,
        missionRounds,
      ),
    };
  });
}

function httpError(status, message, code = null, details = {}) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  error.details = details;
  return error;
}

function emitFireConfirmed(io, event) {
  if (!io || !event) return;
  const payload = { ...publicFireEvent(event), action: 'fire_confirmed' };
  io.to(event.scenarioId).emit('mission:fire-confirmed', payload);
  io.to(observerScenarioRoom(event.scenarioId)).emit('mission:fire-confirmed', payload);
  io.refreshObservers?.(event.scenarioId, `fire:${event.id}`);
}

async function loadMissionFireState(client, missionId, commandWhere = {}) {
  const mission = await client.fireMission.findUnique({
    where: { id: String(missionId) },
    include: {
      rounds: { orderBy: { roundSeq: 'asc' } },
      fireEvents: { orderBy: [{ shotNumber: 'desc' }, { firedAt: 'desc' }] },
      firingPointSetups: true,
    },
  });
  if (!mission) throw httpError(404, 'Mission not found', 'MISSION_NOT_FOUND');
  const exactSetup = commandWhere.firingUnitId && commandWhere.firingPointId
    ? (mission.firingPointSetups || []).find((setup) => (
        String(setup.firingUnitId || '') === String(commandWhere.firingUnitId)
        && String(setup.firingPointId || '') === String(commandWhere.firingPointId)
      ))
    : null;
  const executionId = String(
    commandWhere.executionId
    || exactSetup?.activeFireOrderExecutionId
    || exactSetup?.controls?.issuedFireOrder?.executionId
    || '',
  ).trim();
  const effectiveCommandWhere = executionId
    ? { ...commandWhere, executionId }
    : commandWhere;
  const commands = await client.gunlineCommand.findMany({
    where: { missionId: mission.id, ...effectiveCommandWhere },
    orderBy: [{ gunNumber: 'asc' }, { createdAt: 'desc' }],
  });
  const enrichedCommands = await enrichCommandsWithRecordRows(commands, client);
  const scopedMission = executionId
    ? {
        ...mission,
        rounds: (mission.rounds || []).filter((round) => String(round.executionId || '') === executionId),
        fireEvents: (mission.fireEvents || []).filter((event) => String(event.executionId || '') === executionId),
      }
    : mission;
  return { mission: scopedMission, commands: enrichedCommands };
}

function findIssuedMassFireOrder(mission = {}, groupId = '') {
  const normalizedGroupId = String(groupId || '').trim();
  if (!normalizedGroupId) return null;
  const candidateOrders = [
    mission?.fireOrder,
    ...(mission?.firingPointSetups || []).flatMap((setup) => [
      setup?.controls?.issuedFireOrder,
      setup?.computationSnapshot?.controls?.issuedFireOrder,
      setup?.computedData?.issuedFireOrder,
    ]),
  ].filter(Boolean);
  return candidateOrders.find((fireOrder) => (
    String(fireOrder?.massFire?.groupId || '') === normalizedGroupId
    && massFireMembers(fireOrder).length === 2
  )) || null;
}

async function assertMassFireHigherAuthority(client, { scenarioId, fireStationId, actor }) {
  const role = String(actor?.role || '').toUpperCase();
  if (role === 'ADMIN') return;
  if (role !== 'FDO' || !actor?.id) {
    throw httpError(403, 'ไม่มีสิทธิ์ควบคุม Mass Fire จาก Higher FDC', 'MASS_FIRE_HIGHER_FORBIDDEN');
  }
  const station = await client.fireStation.findFirst({
    where: { id: String(fireStationId || ''), scenarioId: String(scenarioId || '') },
    include: {
      ownerAssignments: { select: { userId: true } },
    },
  });
  if (!station || !stationOwnerUserIds(station).includes(String(actor.id))) {
    throw httpError(403, 'ผู้ใช้ไม่ได้เป็นเจ้าของ Higher FDC ของกลุ่มนี้', 'MASS_FIRE_HIGHER_OWNERSHIP_REQUIRED');
  }
}

function publicMassFireAction(action = {}) {
  return {
    canFire: Boolean(action.canFire),
    reason: action.reason || '',
    shotNumber: action.shotNumber || null,
    phase: action.phase || null,
    members: (action.members || []).map((member) => ({
      side: member.side,
      callSign: member.callSign || null,
      unitName: member.unitName || null,
      firingUnitId: member.firingUnitId || null,
      firingPointId: member.firingPointId || null,
      canFire: Boolean(member.canFire),
      participating: member.participating !== false,
      reason: member.reason || '',
      readyCount: Number(member.readyCount || 0),
      pendingCount: Number(member.pendingCount || 0),
      eligibleGunNumbers: member.eligibleGunNumbers || [],
      endOfMission: Boolean(member.endOfMission),
    })),
  };
}

function fireActionShotNumbers(action = {}) {
  const requested = normalizeGunlineShotNumber(action.shotNumber, 1);
  const start = Math.max(requested, normalizeGunlineShotNumber(action.groupStartShot, requested));
  const end = Math.max(start, normalizeGunlineShotNumber(action.groupEndShot, start));
  return Array.from({ length: end - start + 1 }, (_, index) => start + index);
}

async function materializeShotGroupFireEvents(client, {
  mission,
  action,
  firingUnitId,
  firingPointId,
  executionId = null,
  source,
  confirmedById = null,
  firedAt = new Date(),
}) {
  const exactExecutionId = String(executionId || '').trim() || null;
  const existingEvents = Array.isArray(mission?.fireEvents) ? mission.fireEvents : [];
  const fireEvents = [];
  for (const shotNumber of fireActionShotNumbers(action)) {
    const existing = existingEvents.find((event) => (
      Number(event?.shotNumber) === Number(shotNumber)
      && String(event?.firingUnitId || '') === String(firingUnitId || '')
      && String(event?.firingPointId || '') === String(firingPointId || '')
      && (!exactExecutionId || String(event?.executionId || '') === exactExecutionId)
    ));
    if (existing) {
      fireEvents.push(existing);
      continue;
    }
    const data = {
      ...(exactExecutionId ? { executionId: exactExecutionId } : {}),
      scenarioId: mission.scenarioId,
      missionId: mission.id,
      firingUnitId: String(firingUnitId),
      firingPointId: String(firingPointId),
      shotNumber,
      source,
      confirmedById,
      firedAt,
    };
    const fireEvent = exactExecutionId
      ? await client.missionFireEvent.upsert({
          where: { executionId_shotNumber: { executionId: exactExecutionId, shotNumber } },
          create: data,
          update: {},
        })
      : await client.missionFireEvent.create({ data });
    fireEvents.push(fireEvent);
  }
  return fireEvents;
}

async function confirmCompletedGunFire(client, command, shotNumber, confirmedById) {
  if (!command?.firingPointId) return null;
  const { mission, commands } = await loadMissionFireState(client, command.missionId, {
    firingUnitId: command.firingUnitId,
    firingPointId: command.firingPointId,
    ...(command.executionId ? { executionId: command.executionId } : {}),
  });
  const action = buildFireAction({
    mission,
    commands,
    fireEvents: mission.fireEvents,
    expectedFiringUnitId: command.firingUnitId,
    expectedFiringPointId: command.firingPointId,
  });
  let fireEvents = [];
  if (
    Number(action.shotNumber) === Number(shotNumber)
    && !action.confirmed
    && action.eligibleGunNumbers.length
    && action.firedCount === action.eligibleGunNumbers.length
  ) {
    if (!command.executionId) {
      throw httpError(409, 'Fire Order นี้ไม่มี execution context กรุณารีเฟรชคำสั่งยิง', 'FIRE_ORDER_EXECUTION_REQUIRED');
    }
    fireEvents = await materializeShotGroupFireEvents(client, {
      mission,
      action,
      firingUnitId: command.firingUnitId,
      firingPointId: command.firingPointId,
      executionId: command.executionId,
      source: 'GUNLINE',
      confirmedById,
    });
  }
  const observerFireAlerts = [];
  for (const fireEvent of fireEvents) {
    const alert = await createObserverFireAlert(client, { fireEvent, mission });
    if (alert) observerFireAlerts.push(alert);
  }
  return {
    mission,
    commands,
    action,
    fireEvent: fireEvents[0] || null,
    fireEvents,
    observerFireAlert: observerFireAlerts[0] || null,
    observerFireAlerts,
  };
}

function publicMapping(mapping) {
  if (!mapping) return mapping;
  const activeFiringPointId = mapping.firingUnit?.activeFiringPointId || null;
  return {
    ...mapping,
    firingUnit: mapping.firingUnit
      ? {
          ...mapping.firingUnit,
          firingPoints: (mapping.firingUnit.firingPoints || []).map((point) => ({
            ...point,
            active: Boolean(activeFiringPointId && point.id === activeFiringPointId),
          })),
        }
      : mapping.firingUnit,
  };
}

function sendEvent(res, event, data) {
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

async function getActiveMappingForUser(userId) {
  const mapping = await prisma.gunlineDeviceMapping.findUnique({
    where: { userId },
    include: {
      user: { select: { id: true, username: true, displayName: true, role: true } },
      scenario: {
        select: {
          id: true,
          name: true,
          firingPoints: {
            select: { id: true, name: true, easting: true, northing: true, altitude: true },
            orderBy: FIRING_POINT_ORDER_BY,
          },
        },
      },
      firingUnit: {
        select: {
          id: true,
          callSign: true,
          unitName: true,
          shortName: true,
          gunCount: true,
          gunMvvs: true,
          parentFiringUnitId: true,
          platoonKey: true,
          activeFiringPointId: true,
          platoonUnits: {
            select: {
              id: true,
              callSign: true,
              unitName: true,
              shortName: true,
              gunCount: true,
              gunMvvs: true,
              parentFiringUnitId: true,
              platoonKey: true,
              activeFiringPointId: true,
            },
            orderBy: { platoonKey: 'asc' },
          },
        },
      },
    },
  });
  if (!mapping) return null;
  const scenarioFiringPoints = mapping.scenario?.firingPoints || [];
  return {
    ...mapping,
    scenario: mapping.scenario
      ? { id: mapping.scenario.id, name: mapping.scenario.name }
      : mapping.scenario,
    firingUnit: mapping.firingUnit
      ? { ...mapping.firingUnit, firingPoints: scenarioFiringPoints }
      : mapping.firingUnit,
  };
}

function requireGun(req, res, next) {
  if (req.user?.role !== 'GUN') return res.status(403).json({ error: 'GUN role required' });
  next();
}

async function resolveGunAssignmentScope(req, scenarioId, requestedFiringUnitId = null) {
  const normalizedScenarioId = String(scenarioId || '');
  if (!normalizedScenarioId) throw httpError(400, 'scenarioId required', 'SCENARIO_REQUIRED');

  if (req.user?.role === 'XO') {
    const mapping = await prisma.xoUserMapping.findFirst({
      where: { userId: req.user.id, scenarioId: normalizedScenarioId, active: true },
      select: { firingUnitId: true },
    });
    if (!mapping) throw httpError(403, 'XO ไม่มีสิทธิ์จัดการ Gun User ใน Scenario นี้', 'XO_ASSIGNMENT_DENIED');
    if (requestedFiringUnitId && String(requestedFiringUnitId) !== String(mapping.firingUnitId)) {
      throw httpError(403, 'XO จัดการ Gun User ได้เฉพาะหน่วยยิงของตน', 'XO_UNIT_ASSIGNMENT_DENIED');
    }
    return { scenarioId: normalizedScenarioId, firingUnitId: mapping.firingUnitId };
  }

  const scenario = await prisma.scenario.findUnique({ where: { id: normalizedScenarioId }, select: { id: true } });
  if (!scenario) throw httpError(404, 'Scenario not found', 'SCENARIO_NOT_FOUND');
  return { scenarioId: normalizedScenarioId, firingUnitId: requestedFiringUnitId || null };
}

router.get('/assignments', requireRole('ADMIN', 'FDO', 'XO', 'COMPUTER', 'HCO'), async (req, res) => {
  const scope = await resolveGunAssignmentScope(req, req.query.scenarioId, req.query.firingUnitId || null);
  const users = await prisma.user.findMany({
    where: { role: 'GUN', status: 'APPROVED' },
    select: {
      id: true,
      username: true,
      displayName: true,
      role: true,
      status: true,
      gunlineDeviceMappings: {
        take: 1,
        include: {
          scenario: { select: { id: true, name: true } },
          firingUnit: { select: { id: true, callSign: true, unitName: true, shortName: true } },
        },
      },
    },
    orderBy: [{ displayName: 'asc' }, { username: 'asc' }],
  });
  const visibleUsers = users
    .map(publicGunUser)
    .filter((user) => (
      req.user.role === 'ADMIN'
      || !user.mapping
      || String(user.mapping.scenarioId) === scope.scenarioId
    ));
  const assignments = await prisma.gunlineDeviceMapping.findMany({
    where: {
      scenarioId: scope.scenarioId,
      active: true,
      ...(scope.firingUnitId ? { firingUnitId: scope.firingUnitId } : {}),
    },
    include: {
      user: { select: { id: true, username: true, displayName: true, role: true, status: true } },
    },
    orderBy: [{ firingUnitId: 'asc' }, { gunNumber: 'asc' }],
  });
  res.json({
    scenarioId: scope.scenarioId,
    firingUnitId: scope.firingUnitId,
    canAssign: ['ADMIN', 'FDO', 'COMPUTER', 'XO'].includes(req.user.role),
    users: visibleUsers,
    assignments: assignments.map(publicGunAssignment).filter(Boolean),
  });
});

router.put('/assignments', requireRole('ADMIN', 'FDO', 'COMPUTER', 'XO'), async (req, res) => {
  const scenarioId = String(req.body?.scenarioId || '');
  const firingUnitId = String(req.body?.firingUnitId || '');
  const userId = req.body?.userId ? String(req.body.userId) : null;
  const scope = await resolveGunAssignmentScope(req, scenarioId, firingUnitId);
  const unit = await prisma.firingUnit.findUnique({
    where: { id: firingUnitId },
    select: { id: true, scenarioId: true, gunCount: true, unitName: true, callSign: true },
  });
  if (!unit || String(unit.scenarioId) !== scope.scenarioId) {
    throw httpError(400, 'Firing Unit ไม่อยู่ใน Scenario ที่เลือก', 'INVALID_FIRING_UNIT');
  }
  const gunValidation = validateGunNumberForUnit(req.body?.gunNumber, unit.gunCount);
  if (!gunValidation.valid) {
    throw httpError(400, `Gun Number ต้องอยู่ระหว่าง 1-${gunValidation.maxGunNumber}`, 'INVALID_GUN_NUMBER');
  }
  const gunNumber = gunValidation.gunNumber;

  const selectedUser = userId ? await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      username: true,
      displayName: true,
      role: true,
      status: true,
      gunlineDeviceMappings: { take: 1 },
    },
  }) : null;
  if (userId && (!selectedUser || selectedUser.role !== 'GUN' || selectedUser.status !== 'APPROVED')) {
    throw httpError(400, 'เลือกได้เฉพาะ Gun User ที่ได้รับอนุมัติ', 'INVALID_GUN_USER');
  }
  const selectedPreviousMapping = selectedUser?.gunlineDeviceMappings?.[0] || null;
  if (!canMoveGunUserMapping({ role: req.user.role, scenarioId, mapping: selectedPreviousMapping })) {
    throw httpError(403, 'Gun User นี้ถูกกำหนดอยู่ใน Scenario อื่น', 'CROSS_SCENARIO_ASSIGNMENT_DENIED');
  }

  let result;
  try {
    result = await prisma.$transaction(async (tx) => {
      const targetMapping = await tx.gunlineDeviceMapping.findUnique({
        where: { scenarioId_firingUnitId_gunNumber: { scenarioId, firingUnitId, gunNumber } },
        include: { user: { select: { id: true, username: true, displayName: true } } },
      });
      if (!userId) {
        if (targetMapping) await tx.gunlineDeviceMapping.delete({ where: { id: targetMapping.id } });
        return { assignment: null, targetMapping, selectedPreviousMapping: null };
      }
      if (targetMapping && String(targetMapping.userId) !== userId) {
        await tx.gunlineDeviceMapping.delete({ where: { id: targetMapping.id } });
      }
      const existingUserMapping = await tx.gunlineDeviceMapping.findUnique({ where: { userId } });
      if (!canMoveGunUserMapping({ role: req.user.role, scenarioId, mapping: existingUserMapping })) {
        throw httpError(403, 'Gun User นี้ถูกกำหนดอยู่ใน Scenario อื่น', 'CROSS_SCENARIO_ASSIGNMENT_DENIED');
      }
      const assignment = existingUserMapping
        ? await tx.gunlineDeviceMapping.update({
            where: { id: existingUserMapping.id },
            data: { scenarioId, firingUnitId, gunNumber, active: true },
            include: { user: { select: { id: true, username: true, displayName: true, role: true, status: true } } },
          })
        : await tx.gunlineDeviceMapping.create({
            data: { userId, scenarioId, firingUnitId, gunNumber, active: true },
            include: { user: { select: { id: true, username: true, displayName: true, role: true, status: true } } },
          });
      return { assignment, targetMapping, selectedPreviousMapping: existingUserMapping };
    }, { isolationLevel: 'Serializable' });
  } catch (error) {
    if (error?.code === 'P2002' || error?.code === 'P2034') {
      throw httpError(409, 'Gun User ถูกเปลี่ยนจากอีกหน้าจอ กรุณาลองใหม่', 'GUN_ASSIGNMENT_CONFLICT');
    }
    throw error;
  }

  const affectedScenarioIds = new Set([
    scenarioId,
    result.selectedPreviousMapping?.scenarioId,
  ].filter(Boolean).map(String));
  const baseEvent = {
    action: userId ? 'assigned' : 'unassigned',
    firingUnitId,
    gunNumber,
    userId,
    replacedUserId: result.targetMapping && String(result.targetMapping.userId) !== String(userId || '')
      ? result.targetMapping.userId
      : null,
  };
  affectedScenarioIds.forEach((affectedScenarioId) => {
    req.io.to(affectedScenarioId).emit('gunline:assignment:updated', {
      ...baseEvent,
      scenarioId: affectedScenarioId,
      targetScenarioId: scenarioId,
    });
  });
  const affectedUserIds = new Set([
    userId,
    result.targetMapping?.userId,
  ].filter(Boolean).map(String));
  affectedUserIds.forEach((affectedUserId) => {
    const previousScenarioId = String(
      affectedUserId === String(userId) && result.selectedPreviousMapping?.scenarioId
        ? result.selectedPreviousMapping.scenarioId
        : scenarioId,
    );
    req.io.toUser(affectedUserId).emit('gunline:assignment:updated', {
      ...baseEvent,
      scenarioId: previousScenarioId,
      targetScenarioId: scenarioId,
    });
  });
  await writeAuditLog(prisma, req, {
    action: userId ? 'gunline.assignment.set' : 'gunline.assignment.clear',
    entityType: 'gunline-device-mapping',
    entityId: result.assignment?.id || result.targetMapping?.id || null,
    scenarioId,
    metadata: {
      firingUnitId,
      gunNumber,
      userId,
      previousMapping: result.selectedPreviousMapping || null,
      replacedUserId: baseEvent.replacedUserId,
    },
  });
  res.json({
    scenarioId,
    firingUnitId,
    gunNumber,
    assignment: publicGunAssignment(result.assignment),
    replacedUserId: baseEvent.replacedUserId,
  });
});

router.get('/me', requireGun, async (req, res) => {
  const mapping = await getActiveMappingForUser(req.user.id);
  if (!mapping || !mapping.active) return res.status(404).json({ error: 'Gunline device mapping not found' });
  res.set('Cache-Control', 'no-store');
  res.json({ mapping: publicMapping(mapping) });
});

router.get('/commands', requireGun, async (req, res) => {
  const mapping = await getActiveMappingForUser(req.user.id);
  if (!mapping || !mapping.active) return res.status(404).json({ error: 'Gunline device mapping not found' });
  res.set('Cache-Control', 'no-store');
  const operationalUnitIds = mappingOperationalUnits(mapping).map((unit) => unit.id);
  const commands = await prisma.gunlineCommand.findMany({
    where: {
      scenarioId: mapping.scenarioId,
      firingUnitId: { in: operationalUnitIds },
      gunNumber: mapping.gunNumber,
    },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  const enrichedCommands = await enrichCommandsWithRecordRows(commands);
  res.json({ mapping: publicMapping(mapping), commands: enrichedCommands.map(publicCommand) });
});

router.get('/events', requireGun, async (req, res) => {
  const mapping = await getActiveMappingForUser(req.user.id);
  if (!mapping || !mapping.active) return res.status(404).json({ error: 'Gunline device mapping not found' });
  const keys = clientKeys(mapping);
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });
  sendEvent(res, 'hello', { ok: true, mappingId: mapping.id });
  keys.forEach((key) => {
    const clients = sseClients.get(key) || new Set();
    clients.add(res);
    sseClients.set(key, clients);
  });
  req.on('close', () => {
    keys.forEach((key) => {
      const clients = sseClients.get(key);
      if (!clients) return;
      clients.delete(res);
      if (!clients.size) sseClients.delete(key);
    });
  });
});

async function updateCommandForGunUser(req, res, status) {
  const mapping = await getActiveMappingForUser(req.user.id);
  if (!mapping || !mapping.active) return res.status(404).json({ error: 'Gunline device mapping not found' });
  const command = await prisma.gunlineCommand.findFirst({
    where: {
      id: req.params.id,
      scenarioId: mapping.scenarioId,
      gunNumber: mapping.gunNumber,
    },
  });
  const commandMapping = command ? mappingForCommand(mapping, command) : null;
  if (!command || !commandMapping) return res.status(404).json({ error: 'Gunline command not found' });
  const activePointCheck = validateGunlineActiveFiringPoint(commandMapping, command);
  if (!activePointCheck.allowed) {
    return res.status(409).json({
      error: activePointCheck.error,
      code: activePointCheck.code,
      activeFiringPointId: activePointCheck.activeFiringPointId,
    });
  }

  const shotNumber = normalizeGunlineShotNumber(req.body?.shotNumber, 1);
  const [enrichedCommand] = await enrichCommandsWithRecordRows([command]);
  const commandForDecision = enrichedCommand || command;
  if (commandForDecision.endOfMission === true) {
    return res.status(409).json({
      error: 'จบภารกิจแล้ว',
      code: 'GUNLINE_END_OF_MISSION',
    });
  }
  const commandData = commandForDecision.commandData || {};
  const currentProgress = getGunlineShotProgress(commandForDecision, shotNumber);
  if (shotNumber !== currentProgress.currentShotNumber) {
    return res.status(409).json({
      error: `ต้องดำเนินการนัดที่ ${currentProgress.currentShotNumber} ก่อน`,
      code: 'SHOT_OUT_OF_SEQUENCE',
      currentShotNumber: currentProgress.currentShotNumber,
    });
  }
  const currentStatus = currentProgress.status;
  const evidenceGate = getGunlineEvidenceGate(commandForDecision, shotNumber);
  if (['READY', 'HOLD', 'FIRE'].includes(status) && !evidenceGate.allowed) {
    return res.status(409).json({
      error: evidenceGate.reason,
      code: evidenceGate.code,
      shotNumber,
    });
  }
  const now = new Date();
  let data;
  if (status === 'READY') {
    if (currentStatus === 'FIRED') return res.status(409).json({ error: 'Gunline command already fired' });
    data = { status: 'READY', receivedAt: command.receivedAt || now, readyAt: command.readyAt || now };
    data.commandData = withGunlineShotStatus(commandData, shotNumber, 'READY', now, {
      requiredRounds: currentProgress.requiredRounds,
    });
  } else if (status === 'HOLD') {
    if (currentStatus !== 'READY') return res.status(409).json({ error: 'Gunline command is not ready' });
    data = { status: 'NOT_READY', readyAt: null };
    data.commandData = withGunlineShotStatus(commandData, shotNumber, 'HOLD', now, {
      requiredRounds: currentProgress.requiredRounds,
    });
  } else if (status === 'FIRE') {
    if (currentStatus !== 'READY') return res.status(409).json({ error: 'Gunline command must be READY before FIRE' });
    const fireCheck = canGunFireCommand(commandForDecision, mapping.gunNumber, { shotNumber });
    if (!fireCheck.allowed) return res.status(409).json({ error: fireCheck.reason || 'Gunline command cannot FIRE from this gun' });
    const firedProgress = advanceGunlineShotFire(commandForDecision, shotNumber, now);
    data = {
      status: firedProgress.status,
      receivedAt: command.receivedAt || now,
      readyAt: firedProgress.final ? command.readyAt || now : null,
      commandData: firedProgress.commandData,
    };
  } else {
    const nextStatus = currentStatus === 'READY' || currentStatus === 'FIRED' ? currentStatus : 'RECEIVED';
    data = {
      status: command.status === 'READY' || command.status === 'FIRED' ? command.status : 'RECEIVED',
      receivedAt: command.receivedAt || now,
    };
    data.commandData = withGunlineShotStatus(commandData, shotNumber, nextStatus, now, {
      requiredRounds: currentProgress.requiredRounds,
    });
  }
  let updated;
  let visibleCommand;
  let fireResult = null;
  let stateAlertResults = [];
  if (status === 'FIRE') {
    const committed = await runSerializableTransactionWithRetry(prisma, async (tx) => {
      const txUpdated = await tx.gunlineCommand.update({
        where: { id: command.id },
        data,
      });
      const [txEnrichedUpdated] = await enrichCommandsWithRecordRows([txUpdated], tx);
      const txVisibleCommand = txEnrichedUpdated || txUpdated;
      const txFireResult = await confirmCompletedGunFire(
        tx,
        txVisibleCommand,
        shotNumber,
        req.user?.id || null,
      );
      return {
        updated: txUpdated,
        visibleCommand: txVisibleCommand,
        fireResult: txFireResult,
      };
    });
    ({ updated, visibleCommand, fireResult } = committed);
  } else if (['READY', 'HOLD'].includes(status)) {
    const committed = await runSerializableTransactionWithRetry(prisma, async (tx) => {
      const txUpdated = await tx.gunlineCommand.update({
        where: { id: command.id },
        data,
      });
      const txStateAlertResults = await reconcileGunlineStateAlerts(tx, {
        scenarioId: command.scenarioId,
        missionId: command.missionId,
        firingUnitId: command.firingUnitId,
        firingPointId: command.firingPointId,
        executionId: command.executionId || command.commandData?.executionId || null,
        shotNumber,
        occurredAt: now,
      });
      return { updated: txUpdated, stateAlertResults: txStateAlertResults };
    });
    ({ updated, stateAlertResults } = committed);
    const [enrichedUpdated] = await enrichCommandsWithRecordRows([updated]);
    visibleCommand = enrichedUpdated || updated;
  } else {
    updated = await prisma.gunlineCommand.update({ where: { id: command.id }, data });
    const [enrichedUpdated] = await enrichCommandsWithRecordRows([updated]);
    visibleCommand = enrichedUpdated || updated;
  }
  const publicUpdated = publicCommand(visibleCommand);
  broadcastGunlineCommand(visibleCommand);
  if (req.io) {
    req.io.to(command.scenarioId).emit('gunline:commands:updated', {
      missionId: command.missionId,
      firingUnitId: command.firingUnitId,
      gunNumber: command.gunNumber,
      action: String(status).toLowerCase(),
      command: publicUpdated,
      commands: [publicUpdated],
    });
  }
  if (status === 'FIRE') {
    if (fireResult) {
      const fireAlert = buildFireAlert({
        mission: fireResult.mission,
        commands: fireResult.commands,
        scenarioId: visibleCommand.scenarioId,
        missionId: visibleCommand.missionId,
        firingUnitId: visibleCommand.firingUnitId,
        firingPointId: visibleCommand.firingPointId,
        shotNumber,
        source: 'GUNLINE',
        triggerRole: req.user?.role,
        triggerGunNumber: visibleCommand.gunNumber,
        observerFireConfirmed: Boolean(fireResult.fireEvent),
        firedAt: now,
      });
      try {
        await emitFireAlert(req.io, prisma, fireAlert);
      } catch (error) {
        console.error('emit gun fire alert failed', error);
      }
      for (const observerFireAlert of fireResult.observerFireAlerts || []) {
        try {
          await emitObserverFireAlert(prisma, req.io, observerFireAlert);
        } catch (error) {
          console.error('emit Observer gun fire alert failed', error);
        }
      }
      (fireResult.fireEvents || []).forEach((fireEvent) => emitFireConfirmed(req.io, fireEvent));
    }
  }
  if (status === 'FIRE' && visibleCommand?.firingPointId) {
    try {
      const firedShotNumbers = fireResult?.fireEvents?.map((event) => event.shotNumber) || [shotNumber];
      for (const firedShotNumber of firedShotNumbers) {
        const progressAlert = await upsertGunProgressAlert(prisma, {
          scenarioId: visibleCommand.scenarioId,
          missionId: visibleCommand.missionId,
          firingUnitId: visibleCommand.firingUnitId,
          firingPointId: visibleCommand.firingPointId,
          executionId: visibleCommand.executionId || visibleCommand.commandData?.executionId || null,
          shotNumber: firedShotNumber,
          phase: 'FIRE',
          occurredAt: now,
        });
        if (progressAlert?.changed) await emitOperationalAlert(req.io, prisma, progressAlert.alert);
      }
    } catch (error) {
      console.error('persist Gun progress alert failed', error);
    }
  } else if (['READY', 'HOLD'].includes(status)) {
    try {
      await emitChangedOperationalAlerts(req.io, stateAlertResults);
    } catch (error) {
      console.error('emit Gunline state alert failed', error);
    }
  }
  res.json(publicUpdated);
}

router.post('/commands/:id/received', requireGun, (req, res) => updateCommandForGunUser(req, res, 'RECEIVED'));
router.post('/commands/:id/ready', requireGun, (req, res) => updateCommandForGunUser(req, res, 'READY'));
router.post('/commands/:id/hold', requireGun, (req, res) => updateCommandForGunUser(req, res, 'HOLD'));
router.post('/commands/:id/fire', requireGun, (req, res) => updateCommandForGunUser(req, res, 'FIRE'));

router.get('/status/mass-fire', requireRole('ADMIN', 'FDO'), async (req, res) => {
  const { scenarioId, missionId, groupId } = req.query || {};
  if (!scenarioId || !missionId || !groupId) {
    return res.status(400).json({
      error: 'scenarioId, missionId, and groupId required',
      code: 'MASS_FIRE_CONTEXT_REQUIRED',
    });
  }
  try {
    const { mission, commands } = await loadMissionFireState(prisma, missionId);
    if (String(mission.scenarioId) !== String(scenarioId)) {
      throw httpError(409, 'Scenario ไม่ตรงกับ Mass Fire ล่าสุด', 'STALE_MASS_FIRE_CONTEXT');
    }
    const fireOrder = findIssuedMassFireOrder(mission, groupId);
    if (!fireOrder) {
      throw httpError(404, 'ไม่พบ Mass Fire group ที่ออกคำสั่งยิงแล้ว', 'MASS_FIRE_GROUP_NOT_FOUND');
    }
    await assertMassFireHigherAuthority(prisma, {
      scenarioId,
      fireStationId: fireOrder.massFire.higherFireStationId,
      actor: req.user,
    });
    const action = buildMassFireGroupFireAction({
      mission,
      commands,
      fireEvents: mission.fireEvents,
      members: massFireMembers(fireOrder),
    });
    return res.json({
      ok: true,
      scenarioId: String(scenarioId),
      missionId: String(missionId),
      groupId: String(groupId),
      fireAction: publicMassFireAction(action),
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ error: error.message, code: error.code, ...error.details });
    }
    console.error('load Mass Fire group status failed', error);
    return res.status(400).json({ error: 'โหลดสถานะ Mass Fire ไม่สำเร็จ', code: 'MASS_FIRE_STATUS_FAILED' });
  }
});

router.post('/status/mass-fire/fire', requireRole('ADMIN', 'FDO'), async (req, res) => {
  const { scenarioId, missionId, groupId, expectedShotNumber } = req.body || {};
  const normalizedShotNumber = Number(expectedShotNumber);
  if (!scenarioId || !missionId || !groupId || !Number.isInteger(normalizedShotNumber) || normalizedShotNumber < 1) {
    return res.status(400).json({
      error: 'scenarioId, missionId, groupId, and expectedShotNumber required',
      code: 'MASS_FIRE_CONTEXT_REQUIRED',
    });
  }

  try {
    const result = await runSerializableTransactionWithRetry(prisma, async (tx) => {
      const { mission, commands } = await loadMissionFireState(tx, missionId);
      if (String(mission.scenarioId) !== String(scenarioId)) {
        throw httpError(409, 'Scenario ไม่ตรงกับ Mass Fire ล่าสุด', 'STALE_MASS_FIRE_CONTEXT');
      }
      const fireOrder = findIssuedMassFireOrder(mission, groupId);
      if (!fireOrder) {
        throw httpError(404, 'ไม่พบ Mass Fire group ที่ออกคำสั่งยิงแล้ว', 'MASS_FIRE_GROUP_NOT_FOUND');
      }
      await assertMassFireHigherAuthority(tx, {
        scenarioId,
        fireStationId: fireOrder.massFire.higherFireStationId,
        actor: req.user,
      });
      const members = massFireMembers(fireOrder);
      const participatingMembers = massFireParticipatingMembers(mission, fireOrder);
      const alreadyConfirmedEvents = participatingMembers.map((member) => (
        mission.fireEvents.find((event) => (
          String(event.firingUnitId) === String(member.firingUnitId)
          && String(event.firingPointId) === String(member.firingPointId)
          && Number(event.shotNumber) === normalizedShotNumber
        )) || null
      ));
      if (alreadyConfirmedEvents.every(Boolean)) {
        return {
          alreadyConfirmed: true,
          fireOrder,
          members,
          mission,
          commands,
          rows: [],
          fireEvents: alreadyConfirmedEvents,
          observerFireAlerts: [],
          progressAlertResults: [],
          firedAt: alreadyConfirmedEvents[0]?.firedAt || null,
          shotNumber: normalizedShotNumber,
        };
      }
      if (alreadyConfirmedEvents.some(Boolean)) {
        throw httpError(
          409,
          'พบสถานะยิงของ Mass Fire ไม่ครบทั้งสองหน่วย กรุณารีเฟรชก่อนยิงอีกครั้ง',
          'MASS_FIRE_PARTIAL_CONFIRMATION'
        );
      }

      const action = buildMassFireGroupFireAction({
        mission,
        commands,
        fireEvents: mission.fireEvents,
        members,
      });
      if (!action.canFire) {
        throw httpError(409, action.reason || 'ทั้งสองหน่วยยังไม่พร้อม FIRE', 'MASS_FIRE_NOT_READY', {
          fireAction: publicMassFireAction(action),
        });
      }
      if (Number(action.shotNumber) !== normalizedShotNumber) {
        throw httpError(409, 'นัดของ Mass Fire เปลี่ยนแล้ว กรุณารีเฟรชสถานะ', 'STALE_MASS_FIRE_SHOT', {
          fireAction: publicMassFireAction(action),
        });
      }

      const now = new Date();
      const rows = [];
      const memberResults = [];
      for (const memberAction of action.members.filter((member) => member.participating !== false)) {
        const eligibleNumbers = new Set(memberAction.eligibleGunNumbers.map(Number));
        const eligibleCommands = commands.filter((command) => (
          String(command.firingUnitId) === String(memberAction.firingUnitId)
          && String(command.firingPointId) === String(memberAction.firingPointId)
          && eligibleNumbers.has(Number(command.gunNumber))
        ));
        const memberRows = [];
        for (const command of eligibleCommands) {
          const currentStatus = getGunlineShotStatus(command, normalizedShotNumber);
          if (currentStatus !== 'READY') {
            throw httpError(409, `G${command.gunNumber} ของ ${memberAction.side} ยังไม่ READY`, 'MASS_FIRE_NOT_READY');
          }
          const firedProgress = advanceGunlineShotFire(command, normalizedShotNumber, now);
          const updated = await tx.gunlineCommand.update({
            where: { id: command.id },
            data: {
              status: firedProgress.status,
              receivedAt: command.receivedAt || now,
              readyAt: firedProgress.final ? command.readyAt || now : null,
              commandData: firedProgress.commandData,
            },
          });
          rows.push(updated);
          memberRows.push(updated);
        }
        const executionId = memberRows[0]?.executionId || memberRows[0]?.commandData?.executionId || null;
        const fireEvents = await materializeShotGroupFireEvents(tx, {
          mission,
          action: memberAction,
          firingUnitId: memberAction.firingUnitId,
          firingPointId: memberAction.firingPointId,
          executionId,
          source: 'MASS_FIRE_HIGHER',
          confirmedById: req.user.id,
          firedAt: now,
        });
        memberResults.push({ memberAction, rows: memberRows, fireEvents });
      }

      const observerFireAlerts = [];
      const progressAlertResults = [];
      for (const memberResult of memberResults) {
        for (const fireEvent of memberResult.fireEvents) {
          const observerAlert = await createObserverFireAlert(tx, { fireEvent, mission });
          if (observerAlert) observerFireAlerts.push(observerAlert);
          progressAlertResults.push(await upsertGunProgressAlert(tx, {
            scenarioId: mission.scenarioId,
            missionId: mission.id,
            firingUnitId: memberResult.memberAction.firingUnitId,
            firingPointId: memberResult.memberAction.firingPointId,
            executionId: memberResult.rows?.[0]?.executionId || memberResult.rows?.[0]?.commandData?.executionId || null,
            shotNumber: fireEvent.shotNumber,
            phase: 'FIRE',
            occurredAt: now,
          }));
        }
      }
      return {
        alreadyConfirmed: false,
        fireOrder,
        members,
        mission,
        commands,
        rows,
        memberResults,
        fireEvents: memberResults.flatMap((item) => item.fireEvents),
        observerFireAlerts,
        progressAlertResults,
        firedAt: now,
        shotNumber: normalizedShotNumber,
      };
    });

    const publicRows = result.rows.map(publicCommand);
    result.rows.forEach((command) => broadcastGunlineCommand(command));
    if (result.rows.length) {
      req.io?.to(String(scenarioId)).emit('gunline:commands:updated', {
        missionId: String(missionId),
        action: 'mass_fire',
        commands: publicRows,
      });
    }
    if (!result.alreadyConfirmed) {
      for (const memberResult of result.memberResults) {
        const fireAlert = buildFireAlert({
          mission: result.mission,
          commands: result.commands.filter((command) => (
            String(command.firingUnitId) === String(memberResult.memberAction.firingUnitId)
            && String(command.firingPointId) === String(memberResult.memberAction.firingPointId)
          )),
          scenarioId: String(scenarioId),
          missionId: String(missionId),
          firingUnitId: String(memberResult.memberAction.firingUnitId),
          firingPointId: String(memberResult.memberAction.firingPointId),
          shotNumber: result.shotNumber,
          source: 'FDO_CONTROL',
          triggerRole: req.user?.role,
          eligibleGunNumbers: memberResult.memberAction.eligibleGunNumbers,
          observerFireConfirmed: true,
          firedAt: result.firedAt,
        });
        try {
          await emitFireAlert(req.io, prisma, fireAlert);
        } catch (error) {
          console.error('emit Mass Fire gun alert failed', error);
        }
      }
      for (const observerAlert of result.observerFireAlerts) {
        try {
          await emitObserverFireAlert(prisma, req.io, observerAlert);
        } catch (error) {
          console.error('emit Observer Mass Fire alert failed', error);
        }
      }
      try {
        await emitChangedOperationalAlerts(req.io, result.progressAlertResults);
      } catch (error) {
        console.error('emit Mass Fire progress alert failed', error);
      }
      result.fireEvents.forEach((fireEvent) => emitFireConfirmed(req.io, fireEvent));
    }
    return res.json({
      ok: true,
      alreadyConfirmed: Boolean(result.alreadyConfirmed),
      scenarioId: String(scenarioId),
      missionId: String(missionId),
      groupId: String(groupId),
      shotNumber: result.shotNumber,
      firedAt: result.firedAt,
      fireEvents: result.fireEvents.map(publicFireEvent),
      rows: publicRows,
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ error: error.message, code: error.code, ...error.details });
    }
    if (error.code === 'P2002') {
      return res.status(409).json({ error: 'นัดนี้ยืนยัน FIRE แล้ว', code: 'MASS_FIRE_ALREADY_CONFIRMED' });
    }
    console.error('confirm Mass Fire group failed', error);
    return res.status(400).json({ error: 'ยืนยัน Mass Fire ไม่สำเร็จ', code: 'MASS_FIRE_CONFIRM_FAILED' });
  }
});

router.post('/status/fire', requireRole('ADMIN', 'FDO', 'COMPUTER'), async (req, res) => {
  const {
    scenarioId,
    missionId,
    expectedFiringUnitId,
    expectedFiringPointId,
    fireStationId,
    simulationSurface,
  } = req.body || {};
  if (!scenarioId || !missionId || !expectedFiringUnitId || !expectedFiringPointId) {
    return res.status(400).json({
      error: 'scenarioId, missionId, expectedFiringUnitId, and expectedFiringPointId required',
      code: 'FIRE_CONTEXT_REQUIRED',
    });
  }

  try {
    const result = await runSerializableTransactionWithRetry(prisma, async (tx) => {
      const authorityFireStationId = await assertGunlineSimulationAuthority(tx, {
        scenarioId,
        fireStationId,
        firingUnitId: expectedFiringUnitId,
        actor: req.user,
        surface: simulationSurface,
      });
      const { mission, commands } = await loadMissionFireState(tx, missionId, {
        scenarioId: String(scenarioId),
        firingUnitId: String(expectedFiringUnitId),
        firingPointId: String(expectedFiringPointId),
      });
      if (String(mission.scenarioId) !== String(scenarioId)) {
        throw httpError(409, 'Scenario ไม่ตรงกับ Fire Order ล่าสุด', 'STALE_FIRE_CONTEXT');
      }
      const fireAction = buildFireAction({
        mission,
        commands,
        fireEvents: mission.fireEvents,
        expectedFiringUnitId,
        expectedFiringPointId,
      });
      if (!fireAction.canFire) {
        throw httpError(409, fireAction.reason || 'ยังไม่พร้อม FIRE', 'FIRE_NOT_READY', { fireAction });
      }

      const now = new Date();
      const eligibleNumbers = new Set(fireAction.eligibleGunNumbers.map(Number));
      const eligibleCommands = getEligibleCommands(commands, fireAction.shotNumber)
        .filter((command) => eligibleNumbers.has(Number(command.gunNumber)));
      const updated = [];
      for (const command of eligibleCommands) {
        const currentStatus = getGunlineShotStatus(command, fireAction.shotNumber);
        if (currentStatus === 'FIRED') {
          updated.push(command);
          continue;
        }
        if (currentStatus !== 'READY') {
          throw httpError(409, `G${command.gunNumber} ยังไม่ READY`, 'FIRE_NOT_READY');
        }
        const firedProgress = advanceGunlineShotFire(command, fireAction.shotNumber, now);
        updated.push(await tx.gunlineCommand.update({
          where: { id: command.id },
          data: {
            status: firedProgress.status,
            receivedAt: command.receivedAt || now,
            readyAt: firedProgress.final ? command.readyAt || now : null,
            commandData: firedProgress.commandData,
          },
        }));
      }

      const completed = updated.every((command) => (
        getGunlineShotStatus(command, fireAction.shotNumber) === 'FIRED'
      ));
      const fireEvents = completed
        ? await materializeShotGroupFireEvents(tx, {
            mission,
            action: fireAction,
            firingUnitId: expectedFiringUnitId,
            firingPointId: expectedFiringPointId,
            executionId: updated[0]?.executionId || commands[0]?.executionId || null,
            source: 'HUB_STATUS',
            confirmedById: req.user.id,
            firedAt: now,
          })
        : [];
      const observerFireAlerts = [];
      for (const fireEvent of fireEvents) {
        const alert = await createObserverFireAlert(tx, { fireEvent, mission });
        if (alert) observerFireAlerts.push(alert);
      }
      const progresses = updated.map((command) => getGunlineShotProgress(command, fireAction.shotNumber));
      const requiredRounds = progresses.length
        ? Math.max(...progresses.map((item) => item.requiredRounds))
        : 1;
      const completedRounds = progresses.length
        ? Math.min(...progresses.map((item) => item.completedRounds))
        : 0;
      const progress = {
        completedRounds,
        requiredRounds,
        remainingRounds: Math.max(0, requiredRounds - completedRounds),
        currentShotNumber: fireAction.shotNumber,
      };
      return {
        fireEvent: fireEvents[0] || null,
        fireEvents,
        observerFireAlert: observerFireAlerts[0] || null,
        observerFireAlerts,
        rows: updated,
        fireAction,
        mission,
        commands,
        firedAt: now,
        progress,
        authorityFireStationId,
      };
    });

    const publicRows = result.rows.map(publicCommand);
    result.rows.forEach((command) => broadcastGunlineCommand(command));
    req.io?.to(String(scenarioId)).emit('gunline:commands:updated', {
      missionId: String(missionId),
      firingUnitId: String(expectedFiringUnitId),
      firingPointId: String(expectedFiringPointId),
      action: 'fire',
      commands: publicRows,
    });
    const fireAlert = buildFireAlert({
      mission: result.mission,
      commands: result.commands,
      scenarioId: String(scenarioId),
      missionId: String(missionId),
      firingUnitId: String(expectedFiringUnitId),
      firingPointId: String(expectedFiringPointId),
      shotNumber: result.fireAction.shotNumber,
      source: 'FDO_CONTROL',
      triggerRole: req.user?.role,
      eligibleGunNumbers: result.fireAction.eligibleGunNumbers,
      observerFireConfirmed: Boolean(result.fireEvent),
      firedAt: result.firedAt,
    });
    try {
      for (const fireEvent of result.fireEvents || []) {
        const progressAlert = await upsertGunProgressAlert(prisma, {
          scenarioId: String(scenarioId),
          missionId: String(missionId),
          firingUnitId: String(expectedFiringUnitId),
          firingPointId: String(expectedFiringPointId),
          executionId: result.commands?.[0]?.executionId || result.commands?.[0]?.commandData?.executionId || null,
          shotNumber: fireEvent.shotNumber,
          phase: 'FIRE',
          occurredAt: result.firedAt,
        });
        if (progressAlert?.changed) await emitOperationalAlert(req.io, prisma, progressAlert.alert);
      }
    } catch (error) {
      console.error('persist FDO FIRE progress alert failed', error);
    }
    try {
      await emitFireAlert(req.io, prisma, fireAlert);
    } catch (error) {
      console.error('emit FDO fire alert failed', error);
    }
    for (const observerFireAlert of result.observerFireAlerts || []) {
      try {
        await emitObserverFireAlert(prisma, req.io, observerFireAlert);
      } catch (error) {
        console.error('emit Observer FDO fire alert failed', error);
      }
    }
    (result.fireEvents || []).forEach((fireEvent) => emitFireConfirmed(req.io, fireEvent));
    await writeAuditLog(prisma, req, {
      action: 'gunline.status.fire',
      entityType: 'mission-fire-event',
      entityId: result.fireEvent?.id || String(missionId),
      scenarioId: String(scenarioId),
      metadata: {
        missionId: String(missionId),
        firingUnitId: String(expectedFiringUnitId),
        firingPointId: String(expectedFiringPointId),
        shotNumber: result.fireAction.shotNumber,
        shotNumbers: (result.fireEvents || []).map((event) => event.shotNumber),
        fireStationId: result.authorityFireStationId,
        confirmed: Boolean(result.fireEvent),
      },
    });
    return res.json({
      ok: true,
      scenarioId: String(scenarioId),
      fireEvent: publicFireEvent(result.fireEvent),
      fireEvents: (result.fireEvents || []).map(publicFireEvent),
      shotNumbers: (result.fireEvents || []).map((event) => event.shotNumber),
      shotNumber: result.fireAction.shotNumber,
      firedAt: result.firedAt,
      completedRounds: result.progress.completedRounds,
      requiredRounds: result.progress.requiredRounds,
      remainingRounds: result.progress.remainingRounds,
      confirmed: Boolean(result.fireEvent),
      rows: publicRows,
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ error: error.message, code: error.code, ...error.details });
    }
    if (error.code === 'P2002') {
      return res.status(409).json({ error: 'นัดนี้ยืนยัน FIRE แล้ว', code: 'FIRE_ALREADY_CONFIRMED' });
    }
    console.error('confirm HUB gunline fire failed', error);
    return res.status(400).json({ error: 'ยืนยัน FIRE ไม่สำเร็จ', code: 'FIRE_CONFIRM_FAILED' });
  }
});

router.post('/status/ready', requireRole('ADMIN', 'FDO', 'COMPUTER'), async (req, res) => {
  const {
    scenarioId,
    missionId,
    firingUnitId,
    firingPointId,
    gunNumber,
    shotNumber,
    ready,
    fireStationId,
    simulationSurface,
  } = req.body || {};
  const normalizedGunNumber = Number(gunNumber);
  const parsedShotNumber = Number(shotNumber);
  const normalizedShotNumber = normalizeGunlineShotNumber(parsedShotNumber, 0);
  if (
    !scenarioId
    || !missionId
    || !firingUnitId
    || !firingPointId
    || !Number.isInteger(normalizedGunNumber)
    || normalizedGunNumber < 1
    || !Number.isInteger(parsedShotNumber)
    || parsedShotNumber < 1
    || typeof ready !== 'boolean'
  ) {
    return res.status(400).json({
      error: 'Exact Unit/FP, gunNumber, shotNumber, and ready are required',
      code: 'READY_CONTEXT_REQUIRED',
    });
  }

  try {
    const result = await runSerializableTransactionWithRetry(prisma, async (tx) => {
      const authorityFireStationId = await assertGunlineSimulationAuthority(tx, {
        scenarioId,
        fireStationId,
        firingUnitId,
        actor: req.user,
        surface: simulationSurface,
      });
      const firingUnit = await tx.firingUnit.findFirst({
        where: { id: String(firingUnitId), scenarioId: String(scenarioId) },
        select: { id: true, gunCount: true, gunMvvs: true },
      });
      if (!firingUnit) throw httpError(404, 'ไม่พบหน่วยยิง', 'FIRING_UNIT_NOT_FOUND');
      const validGunNumbers = getFiringUnitGunNumbers(firingUnit);
      if (!validGunNumbers.includes(normalizedGunNumber)) {
        throw httpError(409, `G${normalizedGunNumber} อยู่นอกจำนวนปืนของหน่วย`, 'GUN_OUT_OF_RANGE');
      }

      const { mission, commands } = await loadMissionFireState(tx, missionId, {
        scenarioId: String(scenarioId),
        firingUnitId: String(firingUnitId),
        firingPointId: String(firingPointId),
      });
      if (String(mission.scenarioId) !== String(scenarioId)) {
        throw httpError(409, 'Scenario ไม่ตรงกับ Fire Order ล่าสุด', 'STALE_READY_CONTEXT');
      }
      const fireAction = buildFireAction({
        mission,
        commands,
        fireEvents: mission.fireEvents,
        expectedFiringUnitId: firingUnitId,
        expectedFiringPointId: firingPointId,
      });
      if (
        String(fireAction.firingUnitId || '') !== String(firingUnitId)
        || String(fireAction.firingPointId || '') !== String(firingPointId)
      ) {
        throw httpError(409, 'Unit / FP ที่เลือกไม่ตรงกับ Fire Order ล่าสุด', 'STALE_READY_CONTEXT');
      }
      if (Number(fireAction.shotNumber) !== normalizedShotNumber) {
        throw httpError(409, `ต้องดำเนินการนัดที่ ${fireAction.shotNumber} ก่อน`, 'SHOT_OUT_OF_SEQUENCE', {
          currentShotNumber: fireAction.shotNumber,
        });
      }

      const command = commands.find((item) => Number(item.gunNumber) === normalizedGunNumber) || null;
      if (!command) throw httpError(404, `ไม่พบคำสั่งของ G${normalizedGunNumber}`, 'GUNLINE_COMMAND_NOT_FOUND');
      if (command.endOfMission === true) {
        throw httpError(409, 'จบภารกิจแล้ว', 'GUNLINE_END_OF_MISSION');
      }
      const fireCheck = canGunFireCommand(command, normalizedGunNumber, { shotNumber: normalizedShotNumber });
      if (!fireCheck.allowed) {
        throw httpError(409, fireCheck.reason || 'ปืนนี้ไม่ได้รับคำสั่งยิง', 'GUN_NOT_ELIGIBLE');
      }
      const currentStatus = getGunlineShotStatus(command, normalizedShotNumber);
      if (currentStatus === 'FIRED') {
        throw httpError(409, 'นัดนี้ยืนยัน FIRE แล้ว', 'FIRE_ALREADY_CONFIRMED');
      }

      const targetShotStatus = ready ? 'READY' : 'HOLD';
      const targetCommandStatus = ready ? 'READY' : 'NOT_READY';
      if (currentStatus === targetShotStatus) {
        return {
          command,
          fireAction,
          changed: false,
          authorityFireStationId,
          stateAlertResults: [],
        };
      }
      if (!ready && currentStatus !== 'READY') {
        throw httpError(409, `G${normalizedGunNumber} ยังไม่ READY`, 'GUN_NOT_READY');
      }
      const now = new Date();
      const commandData = withGunlineShotStatus(
        command.commandData || {},
        normalizedShotNumber,
        targetShotStatus,
        now,
        { requiredRounds: 1, completedRounds: 0 },
      );
      const updated = await tx.gunlineCommand.update({
        where: { id: command.id },
        data: {
          status: targetCommandStatus,
          receivedAt: command.receivedAt || (ready ? now : command.receivedAt),
          readyAt: ready ? now : null,
          commandData,
        },
      });
      const stateAlertResults = await reconcileGunlineStateAlerts(tx, {
        scenarioId: String(scenarioId),
        missionId: String(missionId),
        firingUnitId: String(firingUnitId),
        firingPointId: String(firingPointId),
        executionId: command.executionId || command.commandData?.executionId || null,
        shotNumber: normalizedShotNumber,
        occurredAt: now,
      });
      return {
        command: updated,
        fireAction,
        changed: true,
        authorityFireStationId,
        stateAlertResults,
      };
    });

    const [visibleCommand] = await enrichCommandsWithRecordRows([result.command]);
    const command = visibleCommand || result.command;
    const publicUpdated = publicCommand(command);
    if (result.changed) {
      broadcastGunlineCommand(command);
      req.io?.to(String(scenarioId)).emit('gunline:commands:updated', {
        scenarioId: String(scenarioId),
        missionId: String(missionId),
        firingUnitId: String(firingUnitId),
        firingPointId: String(firingPointId),
        gunNumber: normalizedGunNumber,
        shotNumber: normalizedShotNumber,
        action: ready ? 'ready' : 'hold',
        command: publicUpdated,
        commands: [publicUpdated],
      });
      try {
        await emitChangedOperationalAlerts(req.io, result.stateAlertResults);
      } catch (error) {
        console.error('emit FDO READY/HOLD state alert failed', error);
      }
    }
    await writeAuditLog(prisma, req, {
      action: ready ? 'gunline.status.ready' : 'gunline.status.hold',
      entityType: 'gunline-command',
      entityId: command.id,
      scenarioId: String(scenarioId),
      metadata: {
        missionId: String(missionId),
        firingUnitId: String(firingUnitId),
        firingPointId: String(firingPointId),
        gunNumber: normalizedGunNumber,
        shotNumber: normalizedShotNumber,
        fireStationId: result.authorityFireStationId,
        changed: result.changed,
      },
    });
    return res.json({
      ok: true,
      changed: result.changed,
      status: ready ? 'READY' : 'HOLD',
      command: publicUpdated,
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ error: error.message, code: error.code, ...error.details });
    }
    console.error('update HUB gunline READY failed', error);
    return res.status(400).json({ error: 'เปลี่ยนสถานะ READY ไม่สำเร็จ', code: 'READY_UPDATE_FAILED' });
  }
});

router.post('/status/hold', requireRole('ADMIN', 'FDO', 'COMPUTER'), async (req, res) => {
  const {
    scenarioId,
    missionId,
    firingUnitId,
    firingPointId,
    fireStationId,
    shotNumber,
    simulationSurface,
  } = req.body || {};
  const parsedShotNumber = Number(shotNumber);
  const normalizedShotNumber = normalizeGunlineShotNumber(parsedShotNumber, 0);
  if (
    !scenarioId
    || !missionId
    || !firingUnitId
    || !firingPointId
    || !Number.isInteger(parsedShotNumber)
    || parsedShotNumber < 1
  ) {
    return res.status(400).json({
      error: 'Exact Unit/FP and shotNumber are required',
      code: 'HOLD_CONTEXT_REQUIRED',
    });
  }

  try {
    const result = await runSerializableTransactionWithRetry(prisma, async (tx) => {
      const authorityFireStationId = await assertGunlineSimulationAuthority(tx, {
        scenarioId,
        fireStationId,
        firingUnitId,
        actor: req.user,
        surface: simulationSurface,
      });
      const { mission, commands } = await loadMissionFireState(tx, missionId, {
        scenarioId: String(scenarioId),
        firingUnitId: String(firingUnitId),
        firingPointId: String(firingPointId),
      });
      const fireAction = buildFireAction({
        mission,
        commands,
        fireEvents: mission.fireEvents,
        expectedFiringUnitId: firingUnitId,
        expectedFiringPointId: firingPointId,
      });
      if (
        String(fireAction.firingUnitId || '') !== String(firingUnitId)
        || String(fireAction.firingPointId || '') !== String(firingPointId)
      ) {
        throw httpError(409, 'Unit / FP ที่เลือกไม่ตรงกับ Fire Order ล่าสุด', 'STALE_HOLD_CONTEXT');
      }
      if (Number(fireAction.shotNumber) !== normalizedShotNumber) {
        throw httpError(409, `ต้องดำเนินการนัดที่ ${fireAction.shotNumber} ก่อน`, 'SHOT_OUT_OF_SEQUENCE', {
          currentShotNumber: fireAction.shotNumber,
        });
      }

      const eligibleNumbers = new Set(fireAction.eligibleGunNumbers.map(Number));
      const updated = [];
      const now = new Date();
      for (const command of commands) {
        if (!eligibleNumbers.has(Number(command.gunNumber))) continue;
        const currentStatus = getGunlineShotStatus(command, normalizedShotNumber);
        if (currentStatus !== 'READY') continue;
        const commandData = withGunlineShotStatus(
          command.commandData || {},
          normalizedShotNumber,
          'HOLD',
          now,
          { requiredRounds: 1, completedRounds: 0 },
        );
        updated.push(await tx.gunlineCommand.update({
          where: { id: command.id },
          data: {
            status: 'NOT_READY',
            readyAt: null,
            commandData,
          },
        }));
      }
      const stateAlertResults = updated.length
        ? await reconcileGunlineStateAlerts(tx, {
          scenarioId: String(scenarioId),
          missionId: String(missionId),
          firingUnitId: String(firingUnitId),
          firingPointId: String(firingPointId),
          executionId: commands[0]?.executionId || commands[0]?.commandData?.executionId || null,
          shotNumber: normalizedShotNumber,
          occurredAt: now,
        })
        : [];
      return { updated, fireAction, authorityFireStationId, stateAlertResults };
    });

    const visibleCommands = await enrichCommandsWithRecordRows(result.updated);
    const publicRows = visibleCommands.map(publicCommand);
    visibleCommands.forEach((command) => broadcastGunlineCommand(command));
    req.io?.to(String(scenarioId)).emit('gunline:commands:updated', {
      scenarioId: String(scenarioId),
      missionId: String(missionId),
      firingUnitId: String(firingUnitId),
      firingPointId: String(firingPointId),
      shotNumber: normalizedShotNumber,
      action: 'hold',
      commands: publicRows,
    });
    if (publicRows.length) {
      try {
        await emitChangedOperationalAlerts(req.io, result.stateAlertResults);
      } catch (error) {
        console.error('emit FDO HOLD state alert failed', error);
      }
    }
    await writeAuditLog(prisma, req, {
      action: 'gunline.status.hold-all',
      entityType: 'fire-mission',
      entityId: String(missionId),
      scenarioId: String(scenarioId),
      metadata: {
        missionId: String(missionId),
        firingUnitId: String(firingUnitId),
        firingPointId: String(firingPointId),
        fireStationId: result.authorityFireStationId,
        shotNumber: normalizedShotNumber,
        gunNumbers: visibleCommands.map((command) => Number(command.gunNumber)),
      },
    });
    return res.json({ ok: true, status: 'HOLD', count: publicRows.length, rows: publicRows });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ error: error.message, code: error.code, ...error.details });
    }
    console.error('update HUB gunline HOLD failed', error);
    return res.status(400).json({ error: 'เปลี่ยนสถานะ HOLD ไม่สำเร็จ', code: 'HOLD_UPDATE_FAILED' });
  }
});

router.post('/status/reset', requireRole('ADMIN', 'FDO', 'COMPUTER'), async (req, res) => {
  const {
    scenarioId,
    firingUnitId,
    firingPointId,
    missionId,
    fireStationId,
    simulationSurface,
  } = req.body || {};
  if (!scenarioId || !firingUnitId || !firingPointId || !missionId) {
    return res.status(400).json({
      error: 'scenarioId, missionId, firingUnitId, and firingPointId required',
      code: 'GUNLINE_RESET_CONTEXT_REQUIRED',
    });
  }

  const scope = {
    scenarioId: String(scenarioId),
    firingUnitId: String(firingUnitId),
    firingPointId: String(firingPointId),
    missionId: String(missionId),
  };

  try {
    const result = await runSerializableTransactionWithRetry(prisma, async (tx) => {
      const authorityFireStationId = await assertGunlineSimulationAuthority(tx, {
        scenarioId,
        fireStationId,
        firingUnitId,
        actor: req.user,
        surface: simulationSurface,
      });
      const { mission, commands } = await loadMissionFireState(tx, missionId, scope);
      if (String(mission.scenarioId) !== scope.scenarioId) {
        throw httpError(409, 'Mission ไม่อยู่ใน Scenario ที่เลือก', 'GUNLINE_RESET_CONTEXT_MISMATCH');
      }
      const exactSetup = mission.firingPointSetups.find((setup) => (
        String(setup.firingUnitId || '') === scope.firingUnitId
        && String(setup.firingPointId || '') === scope.firingPointId
        && setup?.controls?.issuedFireOrder
      ));
      if (!exactSetup) {
        throw httpError(409, 'ไม่พบ Fire Order ของ Unit/FP ที่เลือก', 'GUNLINE_RESET_CONTEXT_MISMATCH');
      }
      const fireAction = buildFireAction({
        mission,
        commands,
        fireEvents: mission.fireEvents,
        expectedFiringUnitId: firingUnitId,
        expectedFiringPointId: firingPointId,
      });
      let count = 0;
      const now = new Date();
      for (const command of commands) {
        const commandData = command.commandData || {};
        await tx.gunlineCommand.update({
          where: { id: command.id },
          data: {
            status: 'NOT_READY',
            readyAt: null,
            ...(!fireAction.confirmed ? {
              commandData: withGunlineShotStatus(commandData, fireAction.shotNumber, 'NOT_READY', now),
            } : {}),
          },
        });
        count += 1;
      }
      const stateAlertResults = !fireAction.confirmed && count > 0
        ? await reconcileGunlineStateAlerts(tx, {
          scenarioId: scope.scenarioId,
          missionId: scope.missionId,
          firingUnitId: scope.firingUnitId,
          firingPointId: String(fireAction.firingPointId || firingPointId || ''),
          executionId: commands[0]?.executionId || commands[0]?.commandData?.executionId || null,
          shotNumber: fireAction.shotNumber,
          occurredAt: now,
        })
        : [];
      return { count, stateAlertResults, authorityFireStationId };
    });
    const rows = await prisma.gunlineCommand.findMany({
      where: scope,
      orderBy: [{ gunNumber: 'asc' }, { createdAt: 'desc' }],
    });
    const publicRows = rows.map(publicCommand);
    rows.forEach((command) => broadcastGunlineCommand(command));
    if (req.io) {
      req.io.to(scope.scenarioId).emit('gunline:commands:updated', {
        missionId: scope.missionId,
        firingUnitId: scope.firingUnitId,
        firingPointId: scope.firingPointId,
        action: 'reset',
        commands: publicRows,
      });
    }
    try {
      await emitChangedOperationalAlerts(req.io, result.stateAlertResults);
    } catch (error) {
      console.error('emit reset Gunline state alert failed', error);
    }
    return res.json({ ok: true, count: result.count, rows: publicRows });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ error: error.message, code: error.code, ...error.details });
    }
    console.error('reset gunline status failed', error);
    return res.status(400).json({ error: 'reset gunline status failed' });
  }
});

router.get('/status', async (req, res) => {
  const {
    scenarioId,
    firingUnitId,
    firingPointId,
    missionId,
    fireStationId,
    simulationSurface,
  } = req.query;
  if (!scenarioId || !missionId || !firingUnitId || !firingPointId) {
    return res.status(400).json({
      error: 'scenarioId, missionId, firingUnitId, and firingPointId required',
      code: 'GUNLINE_STATUS_CONTEXT_REQUIRED',
    });
  }
  const firingUnit = await prisma.firingUnit.findFirst({
    where: { id: String(firingUnitId), scenarioId: String(scenarioId) },
    select: { id: true, gunCount: true, gunMvvs: true, parentFiringUnitId: true },
  });
  if (!firingUnit) return res.status(404).json({ error: 'Firing Unit not found' });
  let assignedGunNumber = null;
  const role = String(req.user?.role || '').toUpperCase();
  try {
    if (role === 'GUN') {
      const assignment = await prisma.gunlineDeviceMapping.findFirst({
        where: { userId: req.user.id, scenarioId: String(scenarioId), active: true },
        select: { firingUnitId: true, gunNumber: true },
      });
      const allowedUnitIds = new Set([
        String(firingUnit.id),
        String(firingUnit.parentFiringUnitId || ''),
      ].filter(Boolean));
      if (!assignment || !allowedUnitIds.has(String(assignment.firingUnitId))) {
        throw httpError(403, 'Gun User ไม่มีสิทธิ์ดูสถานะของหน่วยยิงนี้', 'GUNLINE_STATUS_GUN_SCOPE_DENIED');
      }
      assignedGunNumber = Number(assignment.gunNumber);
    } else if (!['ADMIN', 'COMMANDER'].includes(role)) {
      if (!['FDO', 'COMPUTER', 'HCO'].includes(role)) {
        throw httpError(403, 'ไม่มีสิทธิ์ดู Gunline Status', 'GUNLINE_STATUS_FORBIDDEN');
      }
      await assertGunlineSimulationAuthority(prisma, {
        scenarioId,
        fireStationId,
        firingUnitId,
        actor: req.user,
        surface: simulationSurface,
      });
    }
  } catch (error) {
    return res.status(error.status || 403).json({ error: error.message, code: error.code, ...error.details });
  }
  const mission = await prisma.fireMission.findUnique({
    where: { id: String(missionId) },
    include: {
      rounds: { orderBy: { roundSeq: 'asc' } },
      fireEvents: { orderBy: [{ shotNumber: 'desc' }, { firedAt: 'desc' }] },
      firingPointSetups: true,
    },
  });
  if (!mission || String(mission.scenarioId) !== String(scenarioId)) {
    return res.status(409).json({
      error: 'Mission ไม่อยู่ใน Scenario ที่เลือก',
      code: 'GUNLINE_STATUS_CONTEXT_MISMATCH',
    });
  }
  const exactSetup = mission.firingPointSetups.find((setup) => (
    String(setup.firingUnitId || '') === String(firingUnitId)
    && String(setup.firingPointId || '') === String(firingPointId)
    && setup?.controls?.issuedFireOrder
  ));
  if (!exactSetup) {
    return res.status(409).json({
      error: 'ไม่พบ Fire Order ของ Unit/FP ที่เลือก',
      code: 'GUNLINE_STATUS_CONTEXT_MISMATCH',
    });
  }
  const executionId = String(
    exactSetup.activeFireOrderExecutionId
    || exactSetup.controls?.issuedFireOrder?.executionId
    || exactSetup.latestFireOrderExecutionId
    || '',
  ).trim();
  const commandWhere = {
    scenarioId: String(scenarioId),
    firingUnitId: String(firingUnitId),
    firingPointId: String(firingPointId),
    missionId: String(missionId),
    ...(executionId ? { executionId } : {}),
  };
  const mappings = await prisma.gunlineDeviceMapping.findMany({
    where: {
      scenarioId: String(scenarioId),
      firingUnitId: String(firingUnit.parentFiringUnitId || firingUnitId),
      active: true,
      ...(assignedGunNumber ? { gunNumber: assignedGunNumber } : {}),
    },
    include: { user: { select: { username: true, displayName: true } } },
    orderBy: { gunNumber: 'asc' },
  });
  const commands = await prisma.gunlineCommand.findMany({
    where: commandWhere,
    orderBy: { createdAt: 'desc' },
  });
  const latestByGun = new Map();
  commands.forEach((command) => {
    if (!latestByGun.has(command.gunNumber)) latestByGun.set(command.gunNumber, command);
  });
  let fireAction = null;
  let endOfMission = false;
  if (missionId) {
      const scopedRounds = executionId
        ? mission.rounds.filter((round) => String(round.executionId || '') === executionId)
        : mission.rounds;
      const scopedFireEvents = executionId
        ? mission.fireEvents.filter((event) => String(event.executionId || '') === executionId)
        : mission.fireEvents;
      endOfMission = isGunlineCommandEndOfMission({
        missionId: String(missionId),
        executionId,
        firingUnitId: String(firingUnitId),
        firingPointId: firingPointId ? String(firingPointId) : null,
      }, scopedRounds);
      const enrichedCommands = await enrichCommandsWithRecordRows(commands);
      fireAction = buildFireAction({
        mission: { ...mission, rounds: scopedRounds, fireEvents: scopedFireEvents },
        commands: enrichedCommands,
        fireEvents: scopedFireEvents,
        expectedFiringUnitId: firingUnitId,
        expectedFiringPointId: firingPointId,
      });
      if (fireAction && endOfMission) {
        fireAction = {
          ...fireAction,
          canFire: false,
          reason: 'จบภารกิจแล้ว',
          endOfMission: true,
        };
      }
      enrichedCommands.forEach((command) => latestByGun.set(command.gunNumber, command));
  }
  const mappingsByGun = new Map(mappings.map((mapping) => [Number(mapping.gunNumber), mapping]));
  const gunNumbers = assignedGunNumber
    ? [assignedGunNumber]
    : getFiringUnitGunNumbers(firingUnit);
  res.json({
    endOfMission,
    fireAction,
    rows: gunNumbers.map((gunNumber) => {
      const mapping = mappingsByGun.get(gunNumber) || null;
      const command = latestByGun.get(gunNumber) || null;
      const readyState = getGunlineControlReadyState({
        command,
        fireAction,
        gunNumber,
        firingUnitId,
        firingPointId,
        endOfMission,
      });
      const { status, fireCheck, contextMatches } = readyState;
      const progress = command && fireAction?.shotNumber
        ? getGunlineShotProgress(command, fireAction.shotNumber)
        : null;
      const shotAssignment = command && fireAction?.shotNumber
        ? getGunlineShotAssignment(command, gunNumber, { shotNumber: fireAction.shotNumber })
        : { allowed: false, reason: command ? 'ยังไม่มี actual shot' : 'ยังไม่มีคำสั่งยิง' };
      const readyAllowed = readyState.allowed;
      const requiredToFire = Boolean(command && contextMatches && shotAssignment.allowed);
      const loadedOnly = Boolean(command && contextMatches && !requiredToFire);
      return {
        mappingId: mapping?.id || null,
        gunNumber,
        username: mapping?.user?.username || null,
        displayName: mapping?.user?.displayName || null,
        status,
        progress,
        requiredToFire,
        loadedOnly,
        readyAllowed,
        readyBlockedCode: readyState.code,
        readyBlockedReason: readyState.reason,
        command: command ? publicCommand(command) : null,
      };
    }),
  });
});

router.get('/admin/devices', requireRole('ADMIN'), async (_req, res) => {
  const devices = await prisma.gunlineDeviceMapping.findMany({
    include: {
      user: { select: { id: true, username: true, displayName: true, role: true } },
      scenario: { select: { id: true, name: true } },
      firingUnit: { select: { id: true, callSign: true, unitName: true, shortName: true, gunCount: true } },
    },
    orderBy: [{ scenarioId: 'asc' }, { firingUnitId: 'asc' }, { gunNumber: 'asc' }],
  });
  res.json(devices);
});

router.post('/admin/devices', requireRole('ADMIN'), async (req, res) => {
  const { username, password, displayName, scenarioId, firingUnitId, gunNumber, active = true } = req.body;
  if (!username || !password || !scenarioId || !firingUnitId || !gunNumber) {
    return res.status(400).json({ error: 'username, password, scenarioId, firingUnitId, and gunNumber required' });
  }
  const passwordHash = await bcrypt.hash(password, 10);
  try {
    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          username: String(username).trim(),
          passwordHash,
          role: 'GUN',
          displayName: String(displayName || username).trim(),
        },
      });
      return tx.gunlineDeviceMapping.create({
        data: {
          userId: user.id,
          scenarioId,
          firingUnitId,
          gunNumber: Number(gunNumber),
          active: Boolean(active),
        },
      });
    });
    res.status(201).json(result);
  } catch (error) {
    res.status(400).json({ error: 'สร้าง Gunline device ไม่สำเร็จ' });
  }
});

router.put('/admin/devices/:id', requireRole('ADMIN'), async (req, res) => {
  const { password, displayName, scenarioId, firingUnitId, gunNumber, active } = req.body;
  const existing = await prisma.gunlineDeviceMapping.findUnique({ where: { id: req.params.id } });
  if (!existing) return res.status(404).json({ error: 'Gunline device not found' });
  try {
    const result = await prisma.$transaction(async (tx) => {
      if (password || displayName) {
        await tx.user.update({
          where: { id: existing.userId },
          data: {
            ...(displayName !== undefined ? { displayName: String(displayName).trim() } : {}),
            ...(password ? { passwordHash: await bcrypt.hash(password, 10) } : {}),
          },
        });
      }
      return tx.gunlineDeviceMapping.update({
        where: { id: existing.id },
        data: {
          ...(scenarioId !== undefined ? { scenarioId } : {}),
          ...(firingUnitId !== undefined ? { firingUnitId } : {}),
          ...(gunNumber !== undefined ? { gunNumber: Number(gunNumber) } : {}),
          ...(active !== undefined ? { active: Boolean(active) } : {}),
        },
      });
    });
    res.json(result);
  } catch (error) {
    res.status(400).json({ error: 'บันทึก Gunline device ไม่สำเร็จ' });
  }
});

router.delete('/admin/devices/:id', requireRole('ADMIN'), async (req, res) => {
  const existing = await prisma.gunlineDeviceMapping.findUnique({ where: { id: req.params.id } });
  if (!existing) return res.status(404).json({ error: 'Gunline device not found' });
  const result = await prisma.gunlineDeviceMapping.update({
    where: { id: existing.id },
    data: { active: false },
  });
  res.json(result);
});

function broadcastGunlineCommand(command) {
  const key = `${command.scenarioId}:${command.firingUnitId}:${command.gunNumber}`;
  const clients = sseClients.get(key);
  if (clients) {
    clients.forEach((client) => sendEvent(client, 'command', publicCommand(command)));
  }
}

router.broadcastGunlineCommand = broadcastGunlineCommand;

module.exports = router;
