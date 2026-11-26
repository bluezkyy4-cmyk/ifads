const express = require('express');
const prisma = require('../db/prisma');
const { authenticate, requireRole } = require('../middleware/auth');
const { canAccessScenario } = require('../services/scenarioAccess');
const {
  loadFdcHierarchyProjection,
  setHierarchyParent,
} = require('../services/fdcHierarchy');
const { staffScenarioRoom } = require('../socket/rooms');

const router = express.Router();

router.use(authenticate);

router.get('/:scenarioId/fdc-hierarchy', requireRole('ADMIN', 'FDO', 'COMMANDER', 'COMPUTER', 'HCO'), async (req, res) => {
  const { scenarioId } = req.params;
  if (!await canAccessScenario(prisma, req.user, scenarioId)) {
    return res.status(403).json({ error: 'ไม่มีสิทธิ์ดู Scenario' });
  }
  res.set('Cache-Control', 'no-store');
  return res.json(await loadFdcHierarchyProjection(prisma, scenarioId));
});

router.put(
  '/:scenarioId/fdc-hierarchy/stations/:childFireStationId/parent',
  requireRole('ADMIN', 'FDO'),
  async (req, res) => {
    const { scenarioId, childFireStationId } = req.params;
    if (!await canAccessScenario(prisma, req.user, scenarioId)) {
      return res.status(403).json({ error: 'ไม่มีสิทธิ์ใช้ Scenario' });
    }
    await setHierarchyParent(prisma, {
      scenarioId,
      childFireStationId,
      parentFireStationId: req.body?.parentFireStationId,
      expectedParentFireStationId: req.body?.expectedParentFireStationId,
      actor: req.user,
    });
    res.locals.entityChange = {
      scenarioId,
      entityType: 'fdc-hierarchy',
      entityId: childFireStationId,
      action: 'reparented',
    };
    const projection = await loadFdcHierarchyProjection(prisma, scenarioId);
    req.io.to(scenarioId).emit('fdc-hierarchy:updated', {
      scenarioId,
      childFireStationId,
    });
    projection.users
      .filter((candidate) => candidate.status === 'APPROVED')
      .forEach((candidate) => {
        req.io.toUser?.(candidate.id).emit('cff:alerts:refresh', {
          scenarioId,
          reason: 'fdc-hierarchy-changed',
        });
        req.io.toUser?.(candidate.id).emit('observer:alerts:refresh', {
          scenarioId,
          reason: 'fdc-hierarchy-changed',
        });
      });
    req.io.to(staffScenarioRoom(scenarioId)).emit('fdc-alerts:refresh', {
      scenarioId,
      reason: 'fdc-hierarchy-changed',
    });
    return res.json(projection);
  }
);

module.exports = router;
