const express = require('express');
const bcrypt = require('bcryptjs');
const prisma = require('../db/prisma');
const { authenticate, requireRole } = require('../middleware/auth');
const {
  getActiveObserverMappingForUser,
  observerMappingInclude,
  publicObserverMapping,
} = require('../services/observerAccess');
const {
  normalizeObserverPosition,
  normalizeObserverProfile,
  observerLocationFromPosition,
} = require('../services/observerProfile');
const { respondGridCoordinateError } = require('../utils/gridCoordinates');

const router = express.Router();

router.use(authenticate);

function requireObserver(req, res, next) {
  if (req.user?.role !== 'OBSERVER') return res.status(403).json({ error: 'OBSERVER role required' });
  next();
}

async function validateObserverScenario(observerId, scenarioId) {
  if (!observerId || !scenarioId) return null;
  const observer = await prisma.observer.findUnique({
    where: { id: observerId },
    select: { id: true, scenarioId: true },
  });
  if (!observer || String(observer.scenarioId) !== String(scenarioId)) return null;
  return observer;
}

router.get('/me', requireObserver, async (req, res) => {
  const mapping = await getActiveObserverMappingForUser(prisma, req.user.id);
  if (!mapping || !mapping.active) return res.status(404).json({ error: 'Observer mapping not found' });
  res.json({ mapping: publicObserverMapping(mapping) });
});

// Self-service mutations always resolve ownership from the authenticated mapping.
async function requireOwnObserverMapping(req, res) {
  const mapping = await getActiveObserverMappingForUser(prisma, req.user.id);
  if (!mapping || !mapping.active) {
    res.status(404).json({ error: 'Observer mapping not found' });
    return null;
  }
  return mapping;
}

async function respondWithOwnMapping(req, res) {
  const mapping = await getActiveObserverMappingForUser(prisma, req.user.id);
  res.json({ mapping: publicObserverMapping(mapping) });
}

router.patch('/me/profile', requireObserver, async (req, res) => {
  const mapping = await requireOwnObserverMapping(req, res);
  if (!mapping) return;
  const profile = normalizeObserverProfile(req.body || {});
  await prisma.observer.update({
    where: { id: mapping.observerId },
    data: profile,
  });
  await respondWithOwnMapping(req, res);
});

router.post('/me/positions', requireObserver, async (req, res) => {
  const mapping = await requireOwnObserverMapping(req, res);
  if (!mapping) return;
  let data;
  try {
    data = normalizeObserverPosition(req.body || {});
  } catch (error) {
    if (respondGridCoordinateError(res, error)) return;
    throw error;
  }
  await prisma.$transaction(async (tx) => {
    const position = await tx.observerPosition.create({
      data: { observerId: mapping.observerId, ...data },
    });
    if (!mapping.observer?.activePositionId) {
      await tx.observer.update({
        where: { id: mapping.observerId },
        data: {
          activePositionId: position.id,
          ...observerLocationFromPosition(position),
        },
      });
    }
  });
  await respondWithOwnMapping(req, res);
});

router.put('/me/positions/:positionId', requireObserver, async (req, res) => {
  const mapping = await requireOwnObserverMapping(req, res);
  if (!mapping) return;
  const positionId = String(req.params.positionId || '');
  const ownedPosition = mapping.observer?.positions?.find((position) => String(position.id) === positionId);
  if (!ownedPosition) return res.status(404).json({ error: 'Observer position not found' });
  let data;
  try {
    data = normalizeObserverPosition(req.body || {});
  } catch (error) {
    if (respondGridCoordinateError(res, error)) return;
    throw error;
  }
  await prisma.$transaction(async (tx) => {
    const position = await tx.observerPosition.update({ where: { id: positionId }, data });
    if (String(mapping.observer?.activePositionId || '') === positionId) {
      await tx.observer.update({
        where: { id: mapping.observerId },
        data: observerLocationFromPosition(position),
      });
    }
  });
  await respondWithOwnMapping(req, res);
});

router.post('/me/positions/:positionId/activate', requireObserver, async (req, res) => {
  const mapping = await requireOwnObserverMapping(req, res);
  if (!mapping) return;
  const positionId = String(req.params.positionId || '');
  const position = mapping.observer?.positions?.find((item) => String(item.id) === positionId);
  if (!position) return res.status(404).json({ error: 'Observer position not found' });
  await prisma.observer.update({
    where: { id: mapping.observerId },
    data: {
      activePositionId: position.id,
      ...observerLocationFromPosition(position),
    },
  });
  await respondWithOwnMapping(req, res);
});

router.get('/admin/users', requireRole('ADMIN'), async (_req, res) => {
  const users = await prisma.observerUserMapping.findMany({
    include: {
      user: { select: { id: true, username: true, displayName: true, role: true } },
      scenario: { select: { id: true, name: true } },
      observer: { include: { positions: { orderBy: { createdAt: 'asc' } }, activePosition: true } },
    },
    orderBy: [{ scenarioId: 'asc' }, { observerId: 'asc' }, { createdAt: 'asc' }],
  });
  res.json(users.map(publicObserverMapping));
});

router.post('/admin/users', requireRole('ADMIN'), async (req, res) => {
  const { username, password, displayName, scenarioId, observerId, active = true } = req.body || {};
  if (!username || !password || !scenarioId || !observerId) {
    return res.status(400).json({ error: 'username, password, scenarioId, and observerId required' });
  }
  const observer = await validateObserverScenario(observerId, scenarioId);
  if (!observer) return res.status(400).json({ error: 'Observer must belong to selected scenario' });

  try {
    const passwordHash = await bcrypt.hash(password, 10);
    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          username: String(username).trim(),
          passwordHash,
          role: 'OBSERVER',
          displayName: String(displayName || username).trim(),
        },
      });
      return tx.observerUserMapping.create({
        data: {
          userId: user.id,
          scenarioId,
          observerId,
          active: Boolean(active),
        },
        include: observerMappingInclude,
      });
    });
    res.status(201).json(publicObserverMapping(result));
  } catch (error) {
    res.status(400).json({ error: 'สร้าง Observer user ไม่สำเร็จ' });
  }
});

router.put('/admin/users/:id', requireRole('ADMIN'), async (req, res) => {
  const { password, displayName, scenarioId, observerId, active } = req.body || {};
  const existing = await prisma.observerUserMapping.findUnique({ where: { id: req.params.id } });
  if (!existing) return res.status(404).json({ error: 'Observer user not found' });

  const nextScenarioId = scenarioId ?? existing.scenarioId;
  const nextObserverId = observerId ?? existing.observerId;
  const observer = await validateObserverScenario(nextObserverId, nextScenarioId);
  if (!observer) return res.status(400).json({ error: 'Observer must belong to selected scenario' });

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
      return tx.observerUserMapping.update({
        where: { id: existing.id },
        data: {
          ...(scenarioId !== undefined ? { scenarioId } : {}),
          ...(observerId !== undefined ? { observerId } : {}),
          ...(active !== undefined ? { active: Boolean(active) } : {}),
        },
        include: observerMappingInclude,
      });
    });
    await req.io.notifyObserverAccessChange(result.userId);
    res.json(publicObserverMapping(result));
  } catch (error) {
    res.status(400).json({ error: 'บันทึก Observer user ไม่สำเร็จ' });
  }
});

router.delete('/admin/users/:id', requireRole('ADMIN'), async (req, res) => {
  const existing = await prisma.observerUserMapping.findUnique({ where: { id: req.params.id } });
  if (!existing) return res.status(404).json({ error: 'Observer user not found' });
  const result = await prisma.observerUserMapping.update({
    where: { id: existing.id },
    data: { active: false },
    include: observerMappingInclude,
  });
  await req.io.notifyObserverAccessChange(result.userId);
  res.json(publicObserverMapping(result));
});

module.exports = router;
