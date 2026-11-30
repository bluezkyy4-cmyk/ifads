const express = require('express');
const prisma = require('../db/prisma');
const { authenticate } = require('../middleware/auth');
const {
  canReceiveOperationalAlert,
  isAcknowledgementOnlyStaffAlert,
  listPendingOperationalAlerts,
  operationalAlertRouting,
} = require('../services/operationalAlerts');
const { acknowledgeStationDelivery } = require('../services/fdcAlertDelivery');
const { staffScenarioRoom } = require('../socket/rooms');

const router = express.Router();
router.use(authenticate);

router.get('/pending', async (req, res) => {
  const requestedFireStationIds = [...new Set(String(req.query?.fireStationIds || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean))];
  const alerts = await listPendingOperationalAlerts(prisma, req.user, {
    scenarioId: String(req.query?.scenarioId || ''),
    requestedFireStationIds,
    surface: String(req.query?.surface || 'HUB'),
  });
  res.set('Cache-Control', 'no-store');
  res.json({ alerts });
});

router.post('/:id/acknowledge', async (req, res) => {
  const alert = await prisma.operationalAlert.findUnique({
    where: { id: String(req.params.id) },
    include: {
      firingUnit: { select: { fireStationId: true } },
      mission: { select: { destinationFireStationId: true } },
    },
  });
  if (!alert) return res.status(404).json({ error: 'ไม่พบรายการแจ้งเตือน' });
  const requestedRevision = Number(req.body?.revision);
  const revision = Number.isInteger(requestedRevision) && requestedRevision > 0
    ? Math.min(requestedRevision, alert.revision)
    : alert.revision;
  if (alert.audience === 'STAFF') {
    if (alert?.payload?.active === false || String(alert.eventType || '').toUpperCase() === 'GUN_READY_PROGRESS') {
      return res.status(409).json({ error: 'รายการแจ้งเตือนนี้ไม่ใช่สถานะปัจจุบัน' });
    }
    if (isAcknowledgementOnlyStaffAlert(alert)) {
      if (!(await canReceiveOperationalAlert(prisma, req.user, alert))) {
        return res.status(403).json({ error: 'บัญชีนี้ไม่ใช่ผู้รับแจ้งเตือน' });
      }
      const acknowledgement = await prisma.operationalAlertAcknowledgement.upsert({
        where: { alertId_userId: { alertId: alert.id, userId: req.user.id } },
        update: { acknowledgedRevision: revision, acknowledgedAt: new Date() },
        create: { alertId: alert.id, userId: req.user.id, acknowledgedRevision: revision },
      });
      res.locals.suppressScenarioBroadcast = true;
      req.io.toUser?.(req.user.id)?.emit('operational-alert:acknowledged', {
        alertId: alert.id,
        revision,
        acknowledgedAt: acknowledgement.acknowledgedAt,
      });
      return res.json({ acknowledged: true, alertId: alert.id, revision });
    }
    const routing = operationalAlertRouting(alert);
    const stationAcknowledgement = await acknowledgeStationDelivery(prisma, {
      user: req.user,
      source: 'OPERATIONAL',
      alertId: alert.id,
      missionId: alert.missionId,
      scenarioId: alert.scenarioId,
      actionFireStationId: routing.actionFireStationId,
      deliveryFireStationId: String(req.body?.deliveryFireStationId || ''),
      revision,
      deliveryPolicy: routing.deliveryPolicy,
      surface: String(req.body?.surface || 'HUB'),
      occurredAt: alert.occurredAt,
    });
    if (stationAcknowledgement) {
      res.locals.suppressScenarioBroadcast = true;
      req.io.to(staffScenarioRoom(alert.scenarioId)).emit('fdc-alerts:refresh', {
        scenarioId: alert.scenarioId,
        reason: 'station-acknowledged',
        source: 'OPERATIONAL',
        alertId: alert.id,
        deliveryFireStationId: stationAcknowledgement.fireStationId,
      });
      return res.json({
        acknowledged: true,
        alertId: alert.id,
        revision,
        deliveryFireStationId: stationAcknowledgement.fireStationId,
        acknowledgedAt: stationAcknowledgement.acknowledgedAt,
        isProxyAcknowledgement: stationAcknowledgement.acknowledgedByFireStationId
          !== stationAcknowledgement.fireStationId,
      });
    }
    if (['FDO', 'COMPUTER'].includes(String(req.user?.role || '').toUpperCase())) {
      return res.status(403).json({ error: 'ไม่มีสิทธิ์รับทราบแทนสถานีนี้' });
    }
  }
  if (!(await canReceiveOperationalAlert(prisma, req.user, alert))) {
    return res.status(403).json({ error: 'บัญชีนี้ไม่ใช่ผู้รับแจ้งเตือน' });
  }
  const acknowledgement = await prisma.operationalAlertAcknowledgement.upsert({
    where: { alertId_userId: { alertId: alert.id, userId: req.user.id } },
    update: { acknowledgedRevision: revision, acknowledgedAt: new Date() },
    create: { alertId: alert.id, userId: req.user.id, acknowledgedRevision: revision },
  });
  res.locals.suppressScenarioBroadcast = true;
  req.io.toUser?.(req.user.id)?.emit('operational-alert:acknowledged', {
    alertId: alert.id,
    revision,
    acknowledgedAt: acknowledgement.acknowledgedAt,
  });
  return res.json({ acknowledged: true, alertId: alert.id, revision });
});

module.exports = router;
