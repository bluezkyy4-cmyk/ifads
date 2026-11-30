const express = require('express');
const prisma = require('../db/prisma');
const { authenticate, requireRole } = require('../middleware/auth');
const { canUserReceiveCffAlert, listPendingCffAlerts } = require('../services/cffAlerts');
const {
  DELIVERY_POLICY_BRANCH_UPWARD,
  acknowledgeStationDelivery,
} = require('../services/fdcAlertDelivery');
const { staffScenarioRoom } = require('../socket/rooms');

const router = express.Router();

router.use(authenticate);
router.use(requireRole('ADMIN', 'FDO', 'COMMANDER', 'COMPUTER'));

router.get('/pending', async (req, res) => {
  res.json({ alerts: await listPendingCffAlerts(prisma, req.user) });
});

router.post('/:missionId/acknowledge', async (req, res) => {
  const mission = await prisma.fireMission.findUnique({
    where: { id: req.params.missionId },
    include: {
      destinationFireStation: {
        select: {
          id: true,
          scenarioId: true,
          matchedUserId: true,
          ownerAssignments: { select: { userId: true } },
        },
      },
    },
  });
  if (!mission) return res.status(404).json({ error: 'ไม่พบ CFF' });
  const stationAcknowledgement = await acknowledgeStationDelivery(prisma, {
    user: req.user,
    source: 'CFF',
    alertId: `cff:${mission.id}`,
    missionId: mission.id,
    scenarioId: mission.scenarioId,
    actionFireStationId: mission.destinationFireStationId,
    branchFireStationId: mission.destinationFireStationId,
    deliveryPolicy: DELIVERY_POLICY_BRANCH_UPWARD,
    deliveryFireStationId: String(req.body?.deliveryFireStationId || ''),
    revision: 1,
    occurredAt: mission.createdAt,
  });
  if (stationAcknowledgement) {
    res.locals.suppressScenarioBroadcast = true;
    req.io.to(staffScenarioRoom(mission.scenarioId)).emit('fdc-alerts:refresh', {
      scenarioId: mission.scenarioId,
      reason: 'station-acknowledged',
      source: 'CFF',
      alertId: `cff:${mission.id}`,
      deliveryFireStationId: stationAcknowledgement.fireStationId,
    });
    return res.json({
      acknowledged: true,
      missionId: mission.id,
      deliveryFireStationId: stationAcknowledgement.fireStationId,
      acknowledgedAt: stationAcknowledgement.acknowledgedAt,
    });
  }
  if (['FDO', 'COMPUTER'].includes(String(req.user?.role || '').toUpperCase())) {
    return res.status(403).json({ error: 'ไม่มีสิทธิ์รับทราบแทนสถานีนี้' });
  }
  if (!await canUserReceiveCffAlert(
    prisma,
    req.user,
    mission.destinationFireStation,
    mission.scenarioId,
    mission.createdAt,
  )) {
    return res.status(403).json({ error: 'บัญชีนี้ไม่ใช่ผู้รับแจ้งเตือนของ FDC ปลายทาง' });
  }

  const acknowledgement = await prisma.cffAlertAcknowledgement.upsert({
    where: { userId_missionId: { userId: req.user.id, missionId: mission.id } },
    update: { acknowledgedAt: new Date() },
    create: { userId: req.user.id, missionId: mission.id },
    select: { missionId: true, acknowledgedAt: true },
  });
  res.locals.suppressScenarioBroadcast = true;
  req.io.toUser?.(req.user.id).emit('cff:alert-acknowledged', {
    missionId: mission.id,
    acknowledgedAt: acknowledgement.acknowledgedAt,
  });
  res.json({ acknowledged: true, ...acknowledgement });
});

module.exports = router;
