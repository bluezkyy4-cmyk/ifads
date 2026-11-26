const express = require('express');
const prisma = require('../db/prisma');
const { authenticate, requireRole } = require('../middleware/auth');
const {
  canUserReceiveObserverFireAlert,
  findObserverFireMapping,
  listPendingObserverFireAlerts,
} = require('../services/observerFireAlerts');

const router = express.Router();

router.use(authenticate);
router.use(requireRole('OBSERVER'));

router.get('/pending', async (req, res) => {
  const alerts = await listPendingObserverFireAlerts(prisma, req.user);
  res.json({ alerts });
});

router.post('/acknowledge', async (req, res) => {
  const alertId = String(req.body?.alertId || '').trim();
  if (!alertId) return res.status(400).json({ error: 'alertId required' });

  const [alert, mapping] = await Promise.all([
    prisma.observerFireAlert.findUnique({ where: { id: alertId } }),
    findObserverFireMapping(prisma, req.user.id),
  ]);
  if (!alert) return res.status(404).json({ error: 'ไม่พบ FIRE alert' });
  if (!canUserReceiveObserverFireAlert(req.user, mapping, alert)) {
    return res.status(403).json({ error: 'บัญชีนี้ไม่ใช่ผู้ตรวจการณ์ของภารกิจนี้' });
  }

  const acknowledgement = await prisma.observerFireAlertAcknowledgement.upsert({
    where: { alertId_userId: { alertId: alert.id, userId: req.user.id } },
    update: { acknowledgedAt: new Date() },
    create: { alertId: alert.id, userId: req.user.id },
    select: { alertId: true, acknowledgedAt: true },
  });
  res.locals.suppressScenarioBroadcast = true;
  req.io.toUser?.(req.user.id).emit('observer:fire-alert-acknowledged', {
    alertId: alert.id,
    fireEventId: alert.fireEventId,
    missionId: alert.missionId,
    acknowledgedAt: acknowledgement.acknowledgedAt,
  });
  return res.json({ acknowledged: true, ...acknowledgement });
});

module.exports = router;
