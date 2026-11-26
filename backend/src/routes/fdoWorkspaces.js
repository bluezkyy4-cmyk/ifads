const express = require('express');
const prisma = require('../db/prisma');
const { authenticate, requireRole } = require('../middleware/auth');
const { canAccessScenario } = require('../services/scenarioAccess');
const { staffScenarioRoom } = require('../socket/rooms');

const router = express.Router();
const READ_ROLES = ['ADMIN', 'FDO', 'COMMANDER', 'COMPUTER', 'HCO'];
const SOURCE_MODES = new Set(['HUB', 'DUAL', 'CLASSIC']);
const SOURCE_SIDES = new Set(['LEFT', 'RIGHT']);
const LIST_MODES = new Set(['cff', 'target']);

router.use(authenticate);

function cleanId(value) {
  const normalized = String(value || '').trim();
  return normalized || null;
}

function publicWorkspace(row) {
  return {
    id: row.id,
    scenarioId: row.scenarioId,
    userId: row.userId,
    sourceMode: row.sourceMode,
    sourceSide: row.sourceSide,
    revision: row.revision,
    state: row.state || {},
    updatedAt: row.updatedAt,
    user: row.user || undefined,
  };
}

async function validateWorkspaceState(scenarioId, rawState = {}) {
  const state = {
    unitId: cleanId(rawState.unitId),
    firingPointId: cleanId(rawState.firingPointId),
    missionId: cleanId(rawState.missionId),
    targetPositionId: cleanId(rawState.targetPositionId),
    listMode: LIST_MODES.has(rawState.listMode) ? rawState.listMode : 'cff',
  };
  const checks = [];
  if (state.unitId) checks.push(prisma.firingUnit.findFirst({ where: { id: state.unitId, scenarioId }, select: { id: true } }));
  if (state.firingPointId) checks.push(prisma.firingPoint.findFirst({ where: { id: state.firingPointId, scenarioId }, select: { id: true } }));
  if (state.missionId) checks.push(prisma.fireMission.findFirst({ where: { id: state.missionId, scenarioId }, select: { id: true } }));
  if (state.targetPositionId) checks.push(prisma.position.findFirst({
    where: { id: state.targetPositionId, scenarioId, type: { in: ['TARGET', 'TGT'] } },
    select: { id: true },
  }));
  const results = await Promise.all(checks);
  if (results.some((result) => !result)) {
    const error = new Error('Workspace อ้างอิงข้อมูลที่ไม่อยู่ใน Scenario นี้');
    error.status = 400;
    throw error;
  }
  if (state.missionId && state.targetPositionId) {
    const error = new Error('Workspace เลือก CFF และ Manual Target พร้อมกันไม่ได้');
    error.status = 400;
    throw error;
  }
  return state;
}

async function listWorkspaces(req, res) {
  const { scenarioId } = req.params;
  if (!await canAccessScenario(prisma, req.user, scenarioId)) {
    return res.status(403).json({ error: 'ไม่มีสิทธิ์ดู Scenario' });
  }
  const rows = await prisma.fdcWorkspaceState.findMany({
    where: { scenarioId },
    include: {
      user: { select: { id: true, username: true, displayName: true, role: true, status: true } },
    },
    orderBy: { updatedAt: 'desc' },
  });
  res.set('Cache-Control', 'no-store');
  res.json({ workspaces: rows.map(publicWorkspace) });
}

router.get('/:scenarioId/fdc-workspaces', requireRole(...READ_ROLES), listWorkspaces);
router.get('/:scenarioId/fdo-workspaces', requireRole(...READ_ROLES), listWorkspaces);

async function putWorkspace(req, res) {
  const { scenarioId } = req.params;
  if (!await canAccessScenario(prisma, req.user, scenarioId)) {
    return res.status(403).json({ error: 'ไม่มีสิทธิ์ใช้ Scenario' });
  }
  const sourceMode = String(req.body?.sourceMode || '').toUpperCase();
  const requestedSide = String(req.body?.sourceSide || '').toUpperCase();
  if (!SOURCE_MODES.has(sourceMode)) return res.status(400).json({ error: 'sourceMode ไม่ถูกต้อง' });
  if (req.user.role === 'COMPUTER' && sourceMode === 'DUAL') {
    return res.status(403).json({ error: 'COMPUTER ไม่สามารถเปิดหรือ publish DUAL workspace' });
  }
  const sourceSide = sourceMode === 'DUAL' && SOURCE_SIDES.has(requestedSide) ? requestedSide : null;
  const state = await validateWorkspaceState(scenarioId, req.body?.state || {});
  const workspace = await prisma.fdcWorkspaceState.upsert({
    where: { scenarioId_userId: { scenarioId, userId: req.user.id } },
    update: {
      sourceSessionId: req.user.sessionId,
      sourceMode,
      sourceSide,
      state,
      revision: { increment: 1 },
    },
    create: {
      scenarioId,
      userId: req.user.id,
      sourceSessionId: req.user.sessionId,
      sourceMode,
      sourceSide,
      state,
    },
    include: {
      user: { select: { id: true, username: true, displayName: true, role: true, status: true } },
    },
  });
  const payload = publicWorkspace(workspace);
  res.locals.suppressScenarioBroadcast = true;
  req.io.to(staffScenarioRoom(scenarioId)).emit('fdc-workspace:updated', payload);
  res.json({ workspace: payload });
}

router.put('/:scenarioId/fdc-workspace', requireRole('FDO', 'COMPUTER'), putWorkspace);
router.put('/:scenarioId/fdo-workspace', requireRole('FDO', 'COMPUTER'), putWorkspace);

module.exports = router;
