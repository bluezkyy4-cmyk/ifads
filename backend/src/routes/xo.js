const express = require('express');
const bcrypt = require('bcryptjs');
const prisma = require('../db/prisma');
const { FIRING_POINT_ORDER_BY } = require('../services/firingPointOrder');
const { authenticate, requireRole } = require('../middleware/auth');
const {
  mergeGunlinePresentationData,
  selectFiringSheetForCommand,
} = require('../services/gunline');

const router = express.Router();

router.use(authenticate);

function requireXo(req, res, next) {
  if (req.user?.role !== 'XO') return res.status(403).json({ error: 'XO role required' });
  next();
}

function publicCommand(command) {
  return {
    id: command.id,
    scenarioId: command.scenarioId,
    missionId: command.missionId,
    firingUnitId: command.firingUnitId,
    firingPointId: command.firingPointId,
    gunNumber: command.gunNumber,
    targetNumber: command.targetNumber,
    status: command.status,
    commandData: command.commandData || {},
    df: command.df,
    qe: command.qe,
    receivedAt: command.receivedAt,
    readyAt: command.readyAt,
    createdAt: command.createdAt,
    updatedAt: command.updatedAt,
  };
}

async function enrichCommandsWithRecordRows(commands) {
  const missionIds = [...new Set(commands.map((command) => command.missionId).filter(Boolean))];
  if (!missionIds.length) return commands;

  const [sheets, rounds] = await Promise.all([
    prisma.firingSheet.findMany({
      where: { missionId: { in: missionIds } },
      orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }],
    }),
    prisma.missionRound.findMany({
      where: { missionId: { in: missionIds } },
      orderBy: [{ missionId: 'asc' }, { roundSeq: 'asc' }],
    }),
  ]);

  const sheetsByMission = new Map();
  sheets.forEach((sheet) => {
    const rows = sheetsByMission.get(sheet.missionId) || [];
    rows.push(sheet);
    sheetsByMission.set(sheet.missionId, rows);
  });
  const roundsByMission = new Map();
  rounds.forEach((round) => {
    const rows = roundsByMission.get(round.missionId) || [];
    rows.push(round);
    roundsByMission.set(round.missionId, rows);
  });

  return commands.map((command) => ({
    ...command,
    commandData: mergeGunlinePresentationData(
      command.commandData || {},
      selectFiringSheetForCommand(sheetsByMission.get(command.missionId) || [], command),
      roundsByMission.get(command.missionId) || [],
    ),
  }));
}

function publicMapping(mapping) {
  if (!mapping) return null;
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
      : null,
  };
}

async function getActiveMappingForUser(userId) {
  return prisma.xoUserMapping.findUnique({
    where: { userId },
    include: {
      user: { select: { id: true, username: true, displayName: true, role: true } },
      scenario: { select: { id: true, name: true } },
      firingUnit: {
        select: {
          id: true,
          callSign: true,
          unitName: true,
          shortName: true,
          gunCount: true,
          activeFiringPointId: true,
          firingPoints: {
            select: {
              id: true,
              firingUnitId: true,
              name: true,
              easting: true,
              northing: true,
              altitude: true,
              azimuthOfLay: true,
              deflection: true,
            },
            orderBy: FIRING_POINT_ORDER_BY,
          },
        },
      },
    },
  });
}

router.get('/me', requireXo, async (req, res) => {
  const mapping = await getActiveMappingForUser(req.user.id);
  if (!mapping || !mapping.active) return res.status(404).json({ error: 'XO mapping not found' });
  res.json({ mapping: publicMapping(mapping) });
});

router.get('/commands', requireXo, async (req, res) => {
  const mapping = await getActiveMappingForUser(req.user.id);
  if (!mapping || !mapping.active) return res.status(404).json({ error: 'XO mapping not found' });
  const commands = await prisma.gunlineCommand.findMany({
    where: {
      scenarioId: mapping.scenarioId,
      firingUnitId: mapping.firingUnitId,
    },
    orderBy: { createdAt: 'desc' },
    take: 300,
  });
  const enrichedCommands = await enrichCommandsWithRecordRows(commands);
  res.json({
    mapping: publicMapping(mapping),
    commands: enrichedCommands.map(publicCommand),
  });
});

router.get('/admin/users', requireRole('ADMIN'), async (_req, res) => {
  const mappings = await prisma.xoUserMapping.findMany({
    include: {
      user: { select: { id: true, username: true, displayName: true, role: true } },
      scenario: { select: { id: true, name: true } },
      firingUnit: { select: { id: true, callSign: true, unitName: true, shortName: true, gunCount: true } },
    },
    orderBy: [{ scenarioId: 'asc' }, { firingUnitId: 'asc' }],
  });
  res.json(mappings);
});

router.post('/admin/users', requireRole('ADMIN'), async (req, res) => {
  const {
    username,
    password,
    displayName,
    scenarioId,
    firingUnitId,
    active = true,
  } = req.body || {};
  if (!username || !password || !scenarioId || !firingUnitId) {
    return res.status(400).json({ error: 'username, password, scenarioId, and firingUnitId required' });
  }
  const unit = await prisma.firingUnit.findUnique({
    where: { id: firingUnitId },
    select: { scenarioId: true },
  });
  if (!unit || String(unit.scenarioId) !== String(scenarioId)) {
    return res.status(400).json({ error: 'Firing Unit ไม่อยู่ใน Scenario ที่เลือก' });
  }

  try {
    const passwordHash = await bcrypt.hash(password, 10);
    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          username: String(username).trim(),
          passwordHash,
          role: 'XO',
          displayName: String(displayName || username).trim(),
        },
      });
      return tx.xoUserMapping.create({
        data: {
          userId: user.id,
          scenarioId,
          firingUnitId,
          active: Boolean(active),
        },
      });
    });
    res.status(201).json(result);
  } catch {
    res.status(400).json({ error: 'สร้าง XO user ไม่สำเร็จ' });
  }
});

router.put('/admin/users/:id', requireRole('ADMIN'), async (req, res) => {
  const {
    password,
    displayName,
    scenarioId,
    firingUnitId,
    active,
  } = req.body || {};
  const existing = await prisma.xoUserMapping.findUnique({ where: { id: req.params.id } });
  if (!existing) return res.status(404).json({ error: 'XO mapping not found' });

  const nextScenarioId = scenarioId ?? existing.scenarioId;
  const nextFiringUnitId = firingUnitId ?? existing.firingUnitId;
  const unit = await prisma.firingUnit.findUnique({
    where: { id: nextFiringUnitId },
    select: { scenarioId: true },
  });
  if (!unit || String(unit.scenarioId) !== String(nextScenarioId)) {
    return res.status(400).json({ error: 'Firing Unit ไม่อยู่ใน Scenario ที่เลือก' });
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      if (password || displayName !== undefined) {
        await tx.user.update({
          where: { id: existing.userId },
          data: {
            ...(displayName !== undefined ? { displayName: String(displayName).trim() } : {}),
            ...(password ? { passwordHash: await bcrypt.hash(password, 10) } : {}),
          },
        });
      }
      return tx.xoUserMapping.update({
        where: { id: existing.id },
        data: {
          ...(scenarioId !== undefined ? { scenarioId } : {}),
          ...(firingUnitId !== undefined ? { firingUnitId } : {}),
          ...(active !== undefined ? { active: Boolean(active) } : {}),
        },
      });
    });
    res.json(result);
  } catch {
    res.status(400).json({ error: 'บันทึก XO user ไม่สำเร็จ' });
  }
});

router.delete('/admin/users/:id', requireRole('ADMIN'), async (req, res) => {
  const existing = await prisma.xoUserMapping.findUnique({ where: { id: req.params.id } });
  if (!existing) return res.status(404).json({ error: 'XO mapping not found' });
  const result = await prisma.xoUserMapping.update({
    where: { id: existing.id },
    data: { active: false },
  });
  res.json(result);
});

module.exports = router;
