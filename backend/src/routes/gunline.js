const express = require('express');
const bcrypt = require('bcryptjs');
const prisma = require('../db/prisma');
const { authenticate, requireRole } = require('../middleware/auth');
const {
  canGunFireCommand,
  getGunlineShotStatus,
  mergeGunlinePresentationData,
  normalizeGunlineShotNumber,
  selectFiringSheetForCommand,
  withGunlineShotStatus,
} = require('../services/gunline');

const router = express.Router();
const sseClients = new Map();

router.use(authenticate);

function clientKey(mapping) {
  return `${mapping.scenarioId}:${mapping.firingUnitId}:${mapping.gunNumber}`;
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

  const sheets = await prisma.firingSheet.findMany({
    where: { missionId: { in: missionIds } },
    orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }],
  });
  const sheetsByMission = new Map();
  sheets.forEach((sheet) => {
    const rows = sheetsByMission.get(sheet.missionId) || [];
    rows.push(sheet);
    sheetsByMission.set(sheet.missionId, rows);
  });
  const rounds = await prisma.missionRound.findMany({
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
    const matchingSheet = selectFiringSheetForCommand(sheetsByMission.get(command.missionId) || [], command);
    return {
      ...command,
      commandData: mergeGunlinePresentationData(
        command.commandData || {},
        matchingSheet,
        roundsByMission.get(command.missionId) || [],
      ),
    };
  });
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
  return prisma.gunlineDeviceMapping.findUnique({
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
            select: { id: true, name: true, easting: true, northing: true, altitude: true },
            orderBy: { createdAt: 'asc' },
          },
        },
      },
    },
  });
}

function requireGun(req, res, next) {
  if (req.user?.role !== 'GUN') return res.status(403).json({ error: 'GUN role required' });
  next();
}

router.get('/me', requireGun, async (req, res) => {
  const mapping = await getActiveMappingForUser(req.user.id);
  if (!mapping || !mapping.active) return res.status(404).json({ error: 'Gunline device mapping not found' });
  res.json({ mapping: publicMapping(mapping) });
});

router.get('/commands', requireGun, async (req, res) => {
  const mapping = await getActiveMappingForUser(req.user.id);
  if (!mapping || !mapping.active) return res.status(404).json({ error: 'Gunline device mapping not found' });
  const commands = await prisma.gunlineCommand.findMany({
    where: {
      scenarioId: mapping.scenarioId,
      firingUnitId: mapping.firingUnitId,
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
  const key = clientKey(mapping);
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });
  sendEvent(res, 'hello', { ok: true, mappingId: mapping.id });
  const clients = sseClients.get(key) || new Set();
  clients.add(res);
  sseClients.set(key, clients);
  req.on('close', () => {
    clients.delete(res);
    if (!clients.size) sseClients.delete(key);
  });
});

async function updateCommandForGunUser(req, res, status) {
  const mapping = await getActiveMappingForUser(req.user.id);
  if (!mapping || !mapping.active) return res.status(404).json({ error: 'Gunline device mapping not found' });
  const command = await prisma.gunlineCommand.findFirst({
    where: {
      id: req.params.id,
      scenarioId: mapping.scenarioId,
      firingUnitId: mapping.firingUnitId,
      gunNumber: mapping.gunNumber,
    },
  });
  if (!command) return res.status(404).json({ error: 'Gunline command not found' });

  const shotNumber = normalizeGunlineShotNumber(req.body?.shotNumber, 1);
  const [enrichedCommand] = await enrichCommandsWithRecordRows([command]);
  const commandForDecision = enrichedCommand || command;
  const commandData = commandForDecision.commandData || {};
  const usesShotStatus = Boolean(commandData.isAdjustFire)
    || String(commandData.warningOrder || '').trim().toUpperCase() === 'ADJUST FIRE';
  const currentStatus = usesShotStatus ? getGunlineShotStatus(commandForDecision, shotNumber) : command.status;
  const now = new Date();
  let data;
  if (status === 'READY') {
    if (currentStatus === 'FIRED') return res.status(409).json({ error: 'Gunline command already fired' });
    data = { status: 'READY', receivedAt: command.receivedAt || now, readyAt: command.readyAt || now };
    if (usesShotStatus) {
      data.commandData = withGunlineShotStatus(commandData, shotNumber, 'READY', now);
    }
  } else if (status === 'HOLD') {
    if (currentStatus !== 'READY') return res.status(409).json({ error: 'Gunline command is not ready' });
    data = { status: 'NOT_READY', readyAt: null };
    if (usesShotStatus) {
      data.commandData = withGunlineShotStatus(commandData, shotNumber, 'NOT_READY', now);
    }
  } else if (status === 'FIRE') {
    if (currentStatus !== 'READY') return res.status(409).json({ error: 'Gunline command must be READY before FIRE' });
    const fireCheck = canGunFireCommand(commandForDecision, mapping.gunNumber, { shotNumber });
    if (!fireCheck.allowed) return res.status(409).json({ error: fireCheck.reason || 'Gunline command cannot FIRE from this gun' });
    data = { status: 'FIRED', receivedAt: command.receivedAt || now, readyAt: command.readyAt || now };
    if (usesShotStatus) {
      data.commandData = withGunlineShotStatus(commandData, shotNumber, 'FIRED', now);
    }
  } else {
    const nextStatus = currentStatus === 'READY' || currentStatus === 'FIRED' ? currentStatus : 'RECEIVED';
    data = {
      status: command.status === 'READY' || command.status === 'FIRED' ? command.status : 'RECEIVED',
      receivedAt: command.receivedAt || now,
    };
    if (usesShotStatus) {
      data.commandData = withGunlineShotStatus(commandData, shotNumber, nextStatus, now);
    }
  }
  const updated = await prisma.gunlineCommand.update({
    where: { id: command.id },
    data,
  });
  const [enrichedUpdated] = await enrichCommandsWithRecordRows([updated]);
  const visibleCommand = enrichedUpdated || updated;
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
  res.json(publicUpdated);
}

router.post('/commands/:id/received', requireGun, (req, res) => updateCommandForGunUser(req, res, 'RECEIVED'));
router.post('/commands/:id/ready', requireGun, (req, res) => updateCommandForGunUser(req, res, 'READY'));
router.post('/commands/:id/hold', requireGun, (req, res) => updateCommandForGunUser(req, res, 'HOLD'));
router.post('/commands/:id/fire', requireGun, (req, res) => updateCommandForGunUser(req, res, 'FIRE'));

router.post('/status/reset', requireRole('ADMIN', 'FDO'), async (req, res) => {
  const { scenarioId, firingUnitId, missionId } = req.body || {};
  if (!scenarioId || !firingUnitId || !missionId) {
    return res.status(400).json({ error: 'scenarioId, firingUnitId, and missionId required' });
  }

  const scope = {
    scenarioId: String(scenarioId),
    firingUnitId: String(firingUnitId),
    missionId: String(missionId),
  };

  try {
    const result = await prisma.gunlineCommand.updateMany({
      where: scope,
      data: {
        status: 'NOT_READY',
        readyAt: null,
      },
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
        action: 'reset',
        commands: publicRows,
      });
    }
    return res.json({ ok: true, count: result.count, rows: publicRows });
  } catch (error) {
    console.error('reset gunline status failed', error);
    return res.status(400).json({ error: 'reset gunline status failed' });
  }
});

router.get('/status', async (req, res) => {
  const { scenarioId, firingUnitId, missionId } = req.query;
  if (!scenarioId || !firingUnitId) return res.status(400).json({ error: 'scenarioId and firingUnitId required' });
  const commandWhere = {
    scenarioId: String(scenarioId),
    firingUnitId: String(firingUnitId),
    ...(missionId ? { missionId: String(missionId) } : {}),
  };
  const mappings = await prisma.gunlineDeviceMapping.findMany({
    where: { scenarioId: String(scenarioId), firingUnitId: String(firingUnitId), active: true },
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
  res.json({
    rows: mappings.map((mapping) => {
      const command = latestByGun.get(mapping.gunNumber) || null;
      return {
        mappingId: mapping.id,
        gunNumber: mapping.gunNumber,
        username: mapping.user.username,
        displayName: mapping.user.displayName,
        status: command?.status || 'NO_CMD',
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
