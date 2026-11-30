const express = require('express');
const prisma = require('../db/prisma');
const { authenticate, requireRole } = require('../middleware/auth');
const {
  canUserReceiveCffAlert,
  listPendingCffAlerts,
  listPendingCffAlertsForScenario,
} = require('../services/cffAlerts');
const {
  canUserReceiveObserverMissionAlert,
  listPendingObserverMissionAlerts,
  listPendingObserverMissionAlertsForScenario,
  observerMissionAlertRouting,
} = require('../services/observerMissionAlerts');
const { canAccessScenario } = require('../services/scenarioAccess');
const {
  DELIVERY_POLICY_BRANCH_UPWARD,
  acknowledgeStationDelivery,
} = require('../services/fdcAlertDelivery');
const { staffScenarioRoom } = require('../socket/rooms');

const router = express.Router();

router.use(authenticate);
router.use(requireRole('ADMIN', 'FDO', 'COMMANDER', 'COMPUTER', 'HCO'));

const OWNER_ALERT_ROLES = new Set(['ADMIN', 'FDO', 'COMMANDER', 'COMPUTER']);

function sortOldestFirst(alerts) {
  return alerts.sort((left, right) => {
    const time = new Date(left?.createdAt || left?.occurredAt || 0)
      - new Date(right?.createdAt || right?.occurredAt || 0);
    return time || String(left?.alertId || '').localeCompare(String(right?.alertId || ''));
  });
}

function requestedFireStationIds(value) {
  const values = Array.isArray(value) ? value : String(value || '').split(',');
  return [...new Set(values.map((item) => String(item || '').trim()).filter(Boolean))];
}

router.get('/pending', async (req, res) => {
  const dualSurface = String(req.query?.surface || '').toUpperCase() === 'DUAL';
  if (dualSurface) {
    const scenarioId = String(req.query?.scenarioId || '').trim();
    if (!scenarioId || !(await canAccessScenario(prisma, req.user, scenarioId))) {
      return res.status(403).json({ error: 'Cannot access this DUAL scenario' });
    }
    const [cffAlerts, observerAlerts] = await Promise.all([
      listPendingCffAlertsForScenario(
        prisma,
        req.user,
        scenarioId,
        requestedFireStationIds(req.query?.fireStationIds)
      ),
      listPendingObserverMissionAlertsForScenario(
        prisma,
        req.user,
        scenarioId,
        requestedFireStationIds(req.query?.fireStationIds)
      ),
    ]);
    return res.json({ alerts: sortOldestFirst([...cffAlerts, ...observerAlerts]) });
  }
  if (!OWNER_ALERT_ROLES.has(String(req.user?.role || '').toUpperCase())) {
    return res.status(403).json({ error: 'Role cannot receive owner-routed alerts' });
  }
  const [cffAlerts, observerAlerts] = await Promise.all([
    listPendingCffAlerts(prisma, req.user),
    listPendingObserverMissionAlerts(prisma, req.user),
  ]);
  res.json({ alerts: sortOldestFirst([...cffAlerts, ...observerAlerts]) });
});

router.post('/acknowledge', async (req, res) => {
  const source = String(req.body?.source || '').trim().toUpperCase();
  const alertId = String(req.body?.alertId || '').trim();
  const missionId = String(req.body?.missionId || '').trim();
  const requestedFireStationId = String(req.body?.fireStationId || '').trim();
  const deliveryFireStationId = String(
    req.body?.deliveryFireStationId || requestedFireStationId || ''
  ).trim();

  if (source === 'CFF' || alertId.startsWith('cff:')) {
    const resolvedMissionId = missionId || alertId.slice(4);
    const mission = await prisma.fireMission.findUnique({
      where: { id: resolvedMissionId },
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
      deliveryFireStationId,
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
        source: 'CFF',
        alertId: `cff:${mission.id}`,
        deliveryFireStationId: stationAcknowledgement.fireStationId,
        acknowledgedAt: stationAcknowledgement.acknowledgedAt,
        isProxyAcknowledgement: stationAcknowledgement.acknowledgedByFireStationId
          !== stationAcknowledgement.fireStationId,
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
    req.io.toUser?.(req.user.id).emit('observer:alert-acknowledged', {
      source: 'CFF',
      alertId: `cff:${mission.id}`,
      missionId: mission.id,
      acknowledgedAt: acknowledgement.acknowledgedAt,
    });
    return res.json({ acknowledged: true, source: 'CFF', alertId: `cff:${mission.id}`, ...acknowledgement });
  }

  if (!alertId) return res.status(400).json({ error: 'alertId required' });
  const alert = await prisma.observerMissionAlert.findUnique({
    where: { id: alertId },
    include: {
      fireStation: {
        select: {
          id: true,
          scenarioId: true,
          matchedUserId: true,
          ownerAssignments: { select: { userId: true } },
        },
      },
    },
  });
  if (!alert) return res.status(404).json({ error: 'ไม่พบรายการแจ้งเตือน' });
  const routing = observerMissionAlertRouting(alert);
  const stationAcknowledgement = await acknowledgeStationDelivery(prisma, {
    user: req.user,
    source: 'OBSERVER_EVENT',
    alertId: alert.id,
    missionId: alert.missionId,
    scenarioId: alert.scenarioId,
    actionFireStationId: alert.fireStationId,
    ...routing,
    deliveryFireStationId,
    revision: 1,
    occurredAt: alert.occurredAt,
  });
  if (stationAcknowledgement) {
    res.locals.suppressScenarioBroadcast = true;
    req.io.to(staffScenarioRoom(alert.scenarioId)).emit('fdc-alerts:refresh', {
      scenarioId: alert.scenarioId,
      reason: 'station-acknowledged',
      source: 'OBSERVER_EVENT',
      alertId: alert.id,
      deliveryFireStationId: stationAcknowledgement.fireStationId,
    });
    return res.json({
      acknowledged: true,
      source: 'OBSERVER_EVENT',
      alertId: alert.id,
      deliveryFireStationId: stationAcknowledgement.fireStationId,
      acknowledgedAt: stationAcknowledgement.acknowledgedAt,
      isProxyAcknowledgement: stationAcknowledgement.acknowledgedByFireStationId
        !== stationAcknowledgement.fireStationId,
    });
  }
  if (['FDO', 'COMPUTER'].includes(String(req.user?.role || '').toUpperCase())) {
    return res.status(403).json({ error: 'ไม่มีสิทธิ์รับทราบแทนสถานีนี้' });
  }
  if (!await canUserReceiveObserverMissionAlert(prisma, req.user, alert)) {
    return res.status(403).json({ error: 'บัญชีนี้ไม่ใช่ผู้รับแจ้งเตือนของ FDC ปลายทาง' });
  }
  const acknowledgement = await prisma.observerMissionAlertAcknowledgement.upsert({
    where: { alertId_userId: { alertId: alert.id, userId: req.user.id } },
    update: { acknowledgedAt: new Date() },
    create: { alertId: alert.id, userId: req.user.id },
    select: { alertId: true, acknowledgedAt: true },
  });
  res.locals.suppressScenarioBroadcast = true;
  req.io.toUser?.(req.user.id).emit('observer:alert-acknowledged', {
    source: 'OBSERVER_EVENT',
    alertId: alert.id,
    missionId: alert.missionId,
    acknowledgedAt: acknowledgement.acknowledgedAt,
  });
  return res.json({ acknowledged: true, source: 'OBSERVER_EVENT', ...acknowledgement });
});

module.exports = router;
