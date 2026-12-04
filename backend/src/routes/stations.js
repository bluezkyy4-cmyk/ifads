const express = require('express');
const { randomUUID } = require('crypto');
const prisma = require('../db/prisma');
const { authenticate, requireRole } = require('../middleware/auth');
const { ensureLegacyFiringPoints, hydrateFiringUnitLocation } = require('../services/firingPoints');
const {
  FIRING_POINT_ORDER_BY,
  nextFiringPointSortOrder,
  normalizeFiringPointOrder,
} = require('../services/firingPointOrder');
const {
  OBSERVER_ORDER_BY,
  nextObserverSortOrder,
  normalizeObserverOrder,
} = require('../services/observerOrder');
const { ensureObserverScenarioAccess, observerFiringUnitSelect } = require('../services/observerAccess');
const { canAccessScenario } = require('../services/scenarioAccess');
const { parseManualGridCoordinate, respondGridCoordinateError } = require('../utils/gridCoordinates');
const { recordActiveFiringPointChange } = require('../services/entityHistory');
const {
  FIRE_STATION_OWNER_INCLUDE,
  FDC_USER_SELECT,
  assertFireStationOperationalAuthority,
  firingUnitScopeForStation,
  serializeFireStation,
  stationOwnerUserIds,
  validateMatchedUser,
} = require('../services/fdcHierarchy');
const {
  replaceFireStationOwners,
  resolveCreateStationOwnerIds,
} = require('../services/fireStationOwnership');
const {
  assertFiringUnitDeletionAllowed,
  normalizeFiringUnitIds,
  replaceStationFiringUnits,
  stationFiringUnitIds,
} = require('../services/fireStationFiringUnits');
const { clearedObserverLocation } = require('../services/observerProfile');
const { staffScenarioRoom } = require('../socket/rooms');
const {
  createGunActiveFiringPointAlerts,
  emitOperationalAlert,
} = require('../services/operationalAlerts');
const {
  FIRST_GUN_PLATOON,
  SECOND_GUN_PLATOON,
} = require('../services/firingUnitPlatoons');
const {
  assertPlatoonStationMayDelete,
  reconcilePlatoonFdc,
} = require('../services/firingUnitPlatoonFdc');

const router = express.Router();

const STATION_MATCHED_USER_SELECT = FDC_USER_SELECT;

function nullableNumber(value) {
  return value === '' || value == null ? null : Number(value);
}

function jsonObjectOrNull(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
}

function withComputedFiringPoint(computedData, firingPointId) {
  const base = jsonObjectOrNull(computedData) || {};
  return {
    ...base,
    config: {
      ...(jsonObjectOrNull(base.config) || {}),
      firingPointId: firingPointId || null,
    },
  };
}

async function xoCanManageFiringUnit(req, firingUnitId, scenarioId) {
  if (req.user?.role !== 'XO') return true;
  const mapping = await prisma.xoUserMapping.findFirst({
    where: {
      userId: req.user.id,
      firingUnitId: String(firingUnitId || ''),
      scenarioId: String(scenarioId || ''),
      active: true,
    },
    select: { id: true },
  });
  return Boolean(mapping);
}

async function ensureRecordScenarioAccess(req, res, scenarioId) {
  const allowed = await canAccessScenario(prisma, req.user, scenarioId);
  if (allowed) return true;
  res.status(403).json({ error: 'Cannot access this scenario' });
  return false;
}

async function ensureStationMutationAuthority(req, res, station) {
  try {
    await assertFireStationOperationalAuthority(prisma, {
      scenarioId: station?.scenarioId,
      fireStationId: station?.id,
      actor: req.user,
    });
    return true;
  } catch (error) {
    res.status(error.status || 403).json({ error: error.message, code: error.code });
    return false;
  }
}

router.use(authenticate);

// --- Fire Stations (FDC / ปลายทาง) ---
router.get('/scenarios/:scenarioId/stations', async (req, res) => {
  const access = await ensureObserverScenarioAccess(prisma, req, res, req.params.scenarioId);
  if (!access.allowed) return;
  const stations = await prisma.fireStation.findMany({
    where: { scenarioId: req.params.scenarioId },
    orderBy: { createdAt: 'asc' },
    include: FIRE_STATION_OWNER_INCLUDE,
  });
  res.json(stations.map(serializeFireStation));
});

async function listStationMatchCandidates(req, res) {
  if (!await ensureRecordScenarioAccess(req, res, req.params.scenarioId)) return;
  const users = await prisma.user.findMany({
    where: { role: { in: ['FDO', 'COMPUTER'] }, status: 'APPROVED' },
    orderBy: [{ displayName: 'asc' }, { username: 'asc' }],
    select: STATION_MATCHED_USER_SELECT,
  });
  const assignments = await prisma.fireStationOwner.findMany({
    where: { scenarioId: req.params.scenarioId },
    select: { userId: true, fireStationId: true },
  });
  const stationsByUserId = new Map();
  assignments.forEach((item) => {
    const key = String(item.userId);
    if (!stationsByUserId.has(key)) stationsByUserId.set(key, []);
    stationsByUserId.get(key).push(item.fireStationId);
  });
  res.json(users.map((candidate) => ({
    ...candidate,
    ownerFireStationIds: stationsByUserId.get(String(candidate.id)) || [],
    ownerFireStationId: stationsByUserId.get(String(candidate.id))?.[0] || null,
  })));
}

router.get('/scenarios/:scenarioId/station-match-candidates', requireRole('ADMIN', 'FDO'), listStationMatchCandidates);
router.get('/scenarios/:scenarioId/station-owner-candidates', requireRole('ADMIN', 'FDO'), listStationMatchCandidates);

async function emitStationRecipientRefresh(req, scenarioId, stationId, userIds, reason) {
  // Owner or station deletion can change eligibility for every ancestor FDC.
  // Reconcile every approved FDC operator plus removed owners so no stale
  // pending alert survives a station-level hierarchy change.
  const operators = await prisma.user.findMany({
    where: { role: { in: ['FDO', 'COMPUTER'] }, status: 'APPROVED' },
    select: { id: true },
  });
  const ids = new Set([
    ...operators.map((operator) => operator.id),
    ...(Array.isArray(userIds) ? userIds : []),
  ]);
  ids.forEach((userId) => {
    req.io.toUser?.(userId).emit('cff:alerts:refresh', { scenarioId, fireStationId: stationId, reason });
    req.io.toUser?.(userId).emit('observer:alerts:refresh', { scenarioId, fireStationId: stationId, reason });
  });
  req.io.to(staffScenarioRoom(scenarioId)).emit('fdc-alerts:refresh', {
    scenarioId,
    fireStationId: stationId,
    reason,
  });
}

router.post('/scenarios/:scenarioId/stations', requireRole('ADMIN', 'FDO', 'COMPUTER'), async (req, res) => {
  if (!await ensureRecordScenarioAccess(req, res, req.params.scenarioId)) return;
  const { callSign, unitName } = req.body;
  const massFireUnitName = String(req.body?.massFireUnitName || '').trim() || null;
  const firingUnitIds = normalizeFiringUnitIds(req.body?.firingUnitIds);
  let ownerUserIds;
  try {
    ownerUserIds = await resolveCreateStationOwnerIds(
      prisma,
      req.user,
      req.body?.ownerUserIds || req.body?.matchedUserId || req.body?.ownerUserId
    );
  } catch (error) {
    return res.status(error.status || 400).json({ error: error.message, code: error.code });
  }
  let created;
  try {
    created = await prisma.$transaction(async (tx) => {
      const station = await tx.fireStation.create({
        data: {
          scenarioId: req.params.scenarioId,
          matchedUserId: ownerUserIds.length === 1 ? ownerUserIds[0] : null,
          callSign, unitName,
          massFireUnitName,
          easting: null,
          northing: null,
          altitude: null,
          ownerAssignments: {
            create: ownerUserIds.map((userId, index) => ({
              scenarioId: req.params.scenarioId,
              userId,
              createdAt: new Date(Date.now() + index),
            })),
          },
        },
      });
      await replaceStationFiringUnits(tx, {
        stationId: station.id,
        scenarioId: req.params.scenarioId,
        firingUnitIds,
      });
      return tx.fireStation.findUnique({
        where: { id: station.id },
        include: FIRE_STATION_OWNER_INCLUDE,
      });
    }, { isolationLevel: 'Serializable' });
  } catch (error) {
    if (error.status || error.code === 'P2034') {
      return res.status(error.status || 409).json({
        error: error.code === 'P2034' ? 'FDC ถูกเปลี่ยนพร้อมกัน กรุณาลองใหม่' : error.message,
        code: error.code === 'P2034' ? 'FDC_FIRING_UNIT_CONFLICT' : error.code,
      });
    }
    throw error;
  }
  const station = serializeFireStation(created);
  res.locals.entityChange = {
    scenarioId: req.params.scenarioId,
    entityType: 'fdc-firing-unit',
    entityId: station.id,
    action: 'station-created',
  };
  req.io.to(req.params.scenarioId).emit('chart:update', { action: 'station_added', station });
  req.io.to(req.params.scenarioId).emit('fdc-hierarchy:updated', { scenarioId: req.params.scenarioId, stationId: station.id });
  res.status(201).json(station);
});

router.put('/stations/:id', requireRole('ADMIN', 'FDO', 'COMPUTER'), async (req, res) => {
  const { callSign, unitName } = req.body;
  const massFireUnitName = String(req.body?.massFireUnitName || '').trim() || null;
  const existing = await prisma.fireStation.findUnique({
    where: { id: req.params.id },
    include: {
      ...FIRE_STATION_OWNER_INCLUDE,
      lowerLevelEdges: { select: { id: true } },
    },
  });
  if (!existing) return res.status(404).json({ error: 'ไม่พบสถานี FDC' });
  if (!await ensureRecordScenarioAccess(req, res, existing.scenarioId)) return;
  if (!await ensureStationMutationAuthority(req, res, existing)) return;
  if (existing.lowerLevelEdges.length > 0 && !massFireUnitName) {
    return res.status(400).json({
      error: 'Higher Level FDC ต้องกรอกนามหน่วยยิง',
      code: 'MASS_FIRE_UNIT_NAME_REQUIRED',
    });
  }
  let updated;
  try {
    updated = await prisma.$transaction(async (tx) => {
      const requestedFiringUnitIds = req.body?.firingUnitIds === undefined
        ? stationFiringUnitIds(existing)
        : normalizeFiringUnitIds(req.body.firingUnitIds);
      const inheritedScope = requestedFiringUnitIds.length === 0
        ? await firingUnitScopeForStation(tx, existing.scenarioId, existing.id)
        : [];
      const hasLowerLevelFiringUnit = inheritedScope.some((unit) => (
        unit.fireStationId && String(unit.fireStationId) !== String(existing.id)
      ));
      await replaceStationFiringUnits(tx, {
        stationId: existing.id,
        scenarioId: existing.scenarioId,
        firingUnitIds: requestedFiringUnitIds,
        expectedFiringUnitIds: req.body?.expectedFiringUnitIds,
        allowEmpty: hasLowerLevelFiringUnit,
      });
      await tx.fireStation.update({
        where: { id: req.params.id },
        data: {
          callSign,
          unitName,
          massFireUnitName,
          easting: null,
          northing: null,
          altitude: null,
        },
      });
      return tx.fireStation.findUnique({
        where: { id: req.params.id },
        include: FIRE_STATION_OWNER_INCLUDE,
      });
    }, { isolationLevel: 'Serializable' });
  } catch (error) {
    if (error.status || error.code === 'P2034') {
      return res.status(error.status || 409).json({
        error: error.code === 'P2034' ? 'FDC ถูกเปลี่ยนพร้อมกัน กรุณาโหลดใหม่' : error.message,
        code: error.code === 'P2034' ? 'FDC_FIRING_UNIT_CONFLICT' : error.code,
      });
    }
    throw error;
  }
  const station = serializeFireStation(updated);
  if (existing?.scenarioId) {
    req.io.to(existing.scenarioId).emit('chart:update', { action: 'station_updated', station });
    req.io.to(existing.scenarioId).emit('fdc-hierarchy:updated', {
      scenarioId: existing.scenarioId,
      stationId: station.id,
    });
  }
  res.locals.entityChange = {
    scenarioId: existing.scenarioId,
    entityType: 'fdc-firing-unit',
    entityId: station.id,
    action: 'firing-units-replaced',
  };
  res.json(station);
});

router.post('/stations/:id/firing-units', requireRole('ADMIN', 'FDO', 'COMPUTER'), async (req, res) => {
  const firingUnitId = String(req.body?.firingUnitId || '').trim();
  if (!firingUnitId) {
    return res.status(400).json({ error: 'กรุณาเลือก Firing Unit', code: 'FDC_FIRING_UNIT_REQUIRED' });
  }
  const existing = await prisma.fireStation.findUnique({
    where: { id: req.params.id },
    include: FIRE_STATION_OWNER_INCLUDE,
  });
  if (!existing) return res.status(404).json({ error: 'ไม่พบสถานี FDC' });
  if (!await ensureRecordScenarioAccess(req, res, existing.scenarioId)) return;
  if (!await ensureStationMutationAuthority(req, res, existing)) return;

  let updated;
  try {
    updated = await prisma.$transaction(async (tx) => {
      const currentIds = stationFiringUnitIds(existing);
      const expectedIds = req.body?.expectedFiringUnitIds === undefined
        ? currentIds
        : req.body.expectedFiringUnitIds;
      await replaceStationFiringUnits(tx, {
        stationId: existing.id,
        scenarioId: existing.scenarioId,
        firingUnitIds: [...currentIds, firingUnitId],
        expectedFiringUnitIds: expectedIds,
      });
      return tx.fireStation.findUnique({
        where: { id: existing.id },
        include: FIRE_STATION_OWNER_INCLUDE,
      });
    }, { isolationLevel: 'Serializable' });
  } catch (error) {
    if (error.status || error.code === 'P2034') {
      return res.status(error.status || 409).json({
        error: error.code === 'P2034' ? 'FDC ถูกเปลี่ยนพร้อมกัน กรุณาโหลดใหม่' : error.message,
        code: error.code === 'P2034' ? 'FDC_FIRING_UNIT_CONFLICT' : error.code,
      });
    }
    throw error;
  }

  const station = serializeFireStation(updated);
  req.io.to(existing.scenarioId).emit('chart:update', { action: 'station_updated', station });
  req.io.to(existing.scenarioId).emit('fdc-hierarchy:updated', {
    scenarioId: existing.scenarioId,
    stationId: station.id,
  });
  res.locals.entityChange = {
    scenarioId: existing.scenarioId,
    entityType: 'fdc-firing-unit',
    entityId: station.id,
    action: 'firing-unit-added',
  };
  res.json(station);
});

router.delete('/stations/:id/firing-units/:firingUnitId', requireRole('ADMIN', 'FDO', 'COMPUTER'), async (req, res) => {
  const firingUnitId = String(req.params.firingUnitId || '').trim();
  if (!firingUnitId) {
    return res.status(400).json({ error: 'กรุณาเลือก Firing Unit', code: 'FDC_FIRING_UNIT_REQUIRED' });
  }
  const existing = await prisma.fireStation.findUnique({
    where: { id: req.params.id },
    include: FIRE_STATION_OWNER_INCLUDE,
  });
  if (!existing) return res.status(404).json({ error: 'ไม่พบสถานี FDC' });
  if (!await ensureRecordScenarioAccess(req, res, existing.scenarioId)) return;
  if (!await ensureStationMutationAuthority(req, res, existing)) return;

  let updated;
  try {
    updated = await prisma.$transaction(async (tx) => {
      const current = await tx.fireStation.findUnique({
        where: { id: existing.id },
        include: FIRE_STATION_OWNER_INCLUDE,
      });
      if (!current) {
        const error = new Error('ไม่พบสถานี FDC');
        error.status = 404;
        error.code = 'FDC_NOT_FOUND';
        throw error;
      }
      const currentIds = stationFiringUnitIds(current);
      if (!currentIds.includes(firingUnitId)) {
        const error = new Error('Firing Unit ไม่ได้ผูกตรงกับ FDC นี้');
        error.status = 404;
        error.code = 'FDC_FIRING_UNIT_NOT_ASSIGNED';
        throw error;
      }
      const nextIds = currentIds.filter((unitId) => unitId !== firingUnitId);
      const inheritedScope = nextIds.length === 0
        ? await firingUnitScopeForStation(tx, current.scenarioId, current.id)
        : [];
      const hasLowerLevelFiringUnit = inheritedScope.some((unit) => (
        unit.fireStationId && String(unit.fireStationId) !== String(current.id)
      ));
      await replaceStationFiringUnits(tx, {
        stationId: current.id,
        scenarioId: current.scenarioId,
        firingUnitIds: nextIds,
        expectedFiringUnitIds: req.body?.expectedFiringUnitIds,
        allowEmpty: hasLowerLevelFiringUnit,
      });
      return tx.fireStation.findUnique({
        where: { id: current.id },
        include: FIRE_STATION_OWNER_INCLUDE,
      });
    }, { isolationLevel: 'Serializable' });
  } catch (error) {
    if (error.status || error.code === 'P2034') {
      return res.status(error.status || 409).json({
        error: error.code === 'P2034' ? 'FDC ถูกเปลี่ยนพร้อมกัน กรุณาโหลดใหม่' : error.message,
        code: error.code === 'P2034' ? 'FDC_FIRING_UNIT_CONFLICT' : error.code,
      });
    }
    throw error;
  }

  const station = serializeFireStation(updated);
  req.io.to(existing.scenarioId).emit('chart:update', { action: 'station_updated', station });
  req.io.to(existing.scenarioId).emit('fdc-hierarchy:updated', {
    scenarioId: existing.scenarioId,
    stationId: station.id,
  });
  res.locals.entityChange = {
    scenarioId: existing.scenarioId,
    entityType: 'fdc-firing-unit',
    entityId: station.id,
    action: 'firing-unit-removed',
  };
  return res.json(station);
});

router.put('/stations/:id/owners', requireRole('ADMIN', 'FDO'), async (req, res) => {
  const previous = await prisma.fireStation.findUnique({
    where: { id: req.params.id },
    include: FIRE_STATION_OWNER_INCLUDE,
  });
  if (!previous) return res.status(404).json({ error: 'ไม่พบสถานี FDC' });
  if (!await ensureRecordScenarioAccess(req, res, previous.scenarioId)) return;
  if (!await ensureStationMutationAuthority(req, res, previous)) return;
  try {
    const station = await replaceFireStationOwners(prisma, {
      stationId: req.params.id,
      userIds: req.body?.userIds,
      expectedUserIds: req.body?.expectedUserIds,
    });
    const previousOwnerIds = stationOwnerUserIds(previous);
    res.locals.entityChange = {
      scenarioId: previous.scenarioId,
      entityType: 'fdc-hierarchy',
      entityId: station.id,
      action: 'owners-replaced',
    };
    req.io.to(previous.scenarioId).emit('fdc-hierarchy:updated', {
      scenarioId: previous.scenarioId,
      stationId: station.id,
    });
    req.io.to(previous.scenarioId).emit('chart:update', { action: 'station_updated', station });
    await emitStationRecipientRefresh(
      req,
      previous.scenarioId,
      station.id,
      [...previousOwnerIds, ...station.ownerUserIds],
      'station-owners-changed'
    );
    return res.json(station);
  } catch (error) {
    return res.status(error.status || 400).json({ error: error.message, code: error.code });
  }
});

router.patch('/stations/:id/match-user', requireRole('ADMIN', 'FDO'), async (req, res) => {
  const existing = await prisma.fireStation.findUnique({
    where: { id: req.params.id },
    include: FIRE_STATION_OWNER_INCLUDE,
  });
  if (!existing) return res.status(404).json({ error: 'ไม่พบสถานี FDC' });
  if (!await ensureRecordScenarioAccess(req, res, existing.scenarioId)) return;
  if (!await ensureStationMutationAuthority(req, res, existing)) return;
  const expected = req.body?.expectedMatchedUserId == null || String(req.body.expectedMatchedUserId).trim() === ''
    ? null
    : String(req.body.expectedMatchedUserId).trim();
  const currentOwnerIds = stationOwnerUserIds(existing);
  const currentSingleOwnerId = currentOwnerIds.length === 1 ? currentOwnerIds[0] : null;
  if (currentSingleOwnerId !== expected) {
    return res.status(409).json({
      error: 'Match to User ถูกเปลี่ยนจากหน้าจออื่น กรุณาโหลดใหม่',
      code: 'FDC_MATCH_CONFLICT',
    });
  }
  let matched;
  try {
    matched = await validateMatchedUser(prisma, req.body?.userId);
  } catch (error) {
    return res.status(error.status || 400).json({ error: error.message, code: error.code });
  }
  let station;
  try {
    station = await replaceFireStationOwners(prisma, {
      stationId: existing.id,
      userIds: [matched.id],
      expectedUserIds: currentOwnerIds,
    });
  } catch (error) {
    return res.status(error.status || 400).json({ error: error.message, code: error.code });
  }
  res.locals.entityChange = {
    scenarioId: existing.scenarioId,
    entityType: 'fdc-hierarchy',
    entityId: station.id,
    action: 'matched',
  };
  req.io.to(existing.scenarioId).emit('fdc-hierarchy:updated', {
    scenarioId: existing.scenarioId,
    stationId: station.id,
  });
  await emitStationRecipientRefresh(
    req,
    existing.scenarioId,
    station.id,
    [...currentOwnerIds, matched.id],
    'station-match-changed'
  );
  return res.json(station);
});

router.delete('/stations/:id', requireRole('ADMIN', 'FDO', 'COMPUTER'), async (req, res) => {
  const existing = await prisma.fireStation.findUnique({
    where: { id: req.params.id },
    include: FIRE_STATION_OWNER_INCLUDE,
  });
  if (!existing) return res.status(404).json({ error: 'ไม่พบสถานี FDC' });
  if (!await ensureRecordScenarioAccess(req, res, existing.scenarioId)) return;
  if (!await ensureStationMutationAuthority(req, res, existing)) return;
  try {
    await assertPlatoonStationMayDelete(prisma, existing.id);
  } catch (error) {
    return res.status(error.status || 409).json({ error: error.message, code: error.code });
  }
  await prisma.fireStation.delete({ where: { id: req.params.id } });
  if (existing?.scenarioId) {
    req.io.to(existing.scenarioId).emit('chart:update', { action: 'station_deleted', stationId: req.params.id });
  }
  const previousOwnerIds = stationOwnerUserIds(existing);
  if (previousOwnerIds.length) {
    await emitStationRecipientRefresh(
      req,
      existing.scenarioId,
      req.params.id,
      previousOwnerIds,
      'station-deleted'
    );
  }
  res.json({ ok: true });
});

// --- Observers ---
router.get('/scenarios/:scenarioId/observers', async (req, res) => {
  const access = await ensureObserverScenarioAccess(prisma, req, res, req.params.scenarioId);
  if (!access.allowed) return;
  const observers = await prisma.observer.findMany({
    where: {
      scenarioId: req.params.scenarioId,
      ...(access.mapping ? { id: access.mapping.observerId } : {}),
    },
    orderBy: OBSERVER_ORDER_BY,
  });
  res.json(observers);
});

router.put('/scenarios/:scenarioId/observers/order', requireRole('ADMIN', 'FDO', 'COMMANDER', 'COMPUTER', 'HCO'), async (req, res) => {
  if (!await ensureRecordScenarioAccess(req, res, req.params.scenarioId)) return;
  const currentObservers = await prisma.observer.findMany({
    where: { scenarioId: req.params.scenarioId },
    select: { id: true },
    orderBy: OBSERVER_ORDER_BY,
  });
  const normalized = normalizeObserverOrder(currentObservers, req.body?.observerIds);
  if (!normalized.ok) {
    return res.status(400).json({
      error: normalized.error,
      unknownIds: normalized.unknownIds || [],
    });
  }

  const observers = await prisma.$transaction(async (tx) => {
    for (const [sortOrder, id] of normalized.ids.entries()) {
      await tx.observer.update({ where: { id }, data: { sortOrder } });
    }
    return tx.observer.findMany({
      where: { scenarioId: req.params.scenarioId },
      orderBy: OBSERVER_ORDER_BY,
    });
  });

  res.locals.entityChange = {
    scenarioId: req.params.scenarioId,
    entityType: 'observer',
    entityId: req.params.scenarioId,
    action: 'reordered',
  };
  req.io.to(req.params.scenarioId).emit('chart:update', {
    action: 'observers_reordered',
    observerIds: normalized.ids,
  });
  res.json({ scenarioId: req.params.scenarioId, observerIds: normalized.ids, observers });
});

router.post('/scenarios/:scenarioId/observers', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  const { callSign, name, shortName, easting, northing, altitude } = req.body;
  let parsedEasting;
  let parsedNorthing;
  try {
    parsedEasting = parseManualGridCoordinate(easting);
    parsedNorthing = parseManualGridCoordinate(northing);
  } catch (error) {
    if (respondGridCoordinateError(res, error)) return;
    throw error;
  }
  const observer = await prisma.$transaction(async (tx) => {
    const sortOrder = await nextObserverSortOrder(tx, req.params.scenarioId);
    return tx.observer.create({
      data: {
        scenarioId: req.params.scenarioId,
        sortOrder,
        callSign, name, shortName: shortName || null,
        easting: parsedEasting,
        northing: parsedNorthing,
        altitude: nullableNumber(altitude),
      },
    });
  });
  req.io.to(req.params.scenarioId).emit('chart:update', { action: 'observer_added', observer });
  res.status(201).json(observer);
});

router.put('/observers/:id', requireRole('ADMIN', 'FDO', 'COMMANDER', 'COMPUTER', 'HCO'), async (req, res) => {
  const { callSign, name, shortName, easting, northing, altitude } = req.body;
  const existing = await prisma.observer.findUnique({
    where: { id: req.params.id },
    include: { activePosition: true },
  });
  if (!existing) return res.status(404).json({ error: 'ไม่พบ Observer' });
  if (!await ensureRecordScenarioAccess(req, res, existing.scenarioId)) return;

  const identityData = {};
  if (callSign !== undefined) identityData.callSign = String(callSign || '').trim();
  if (name !== undefined) identityData.name = String(name || '').trim();
  if (shortName !== undefined) identityData.shortName = String(shortName || '').trim() || null;

  const hasCoordinateUpdate = [easting, northing, altitude].some((value) => value !== undefined);
  let coordinateData = null;
  if (hasCoordinateUpdate) {
    try {
      const nextEasting = easting !== undefined ? easting : existing.activePosition?.easting ?? existing.easting;
      const nextNorthing = northing !== undefined ? northing : existing.activePosition?.northing ?? existing.northing;
      coordinateData = {
        easting: parseManualGridCoordinate(nextEasting, { required: true }),
        northing: parseManualGridCoordinate(nextNorthing, { required: true }),
        altitude: altitude !== undefined
          ? nullableNumber(altitude)
          : existing.activePosition?.altitude ?? existing.altitude,
      };
    } catch (error) {
      if (respondGridCoordinateError(res, error)) return;
      throw error;
    }
  }

  const observer = await prisma.$transaction(async (tx) => {
    let activePositionId = existing.activePositionId;
    if (coordinateData && activePositionId) {
      await tx.observerPosition.update({
        where: { id: activePositionId },
        data: coordinateData,
      });
    } else if (coordinateData) {
      const created = await tx.observerPosition.create({
        data: {
          observerId: existing.id,
          label: 'ตำแหน่ง 1',
          ...coordinateData,
        },
      });
      activePositionId = created.id;
    }

    return tx.observer.update({
      where: { id: req.params.id },
      data: {
        ...identityData,
        ...(coordinateData ? { ...coordinateData, activePositionId } : {}),
      },
      include: { activePosition: true, positions: { orderBy: { createdAt: 'asc' } } },
    });
  });
  if (existing?.scenarioId) {
    req.io.to(existing.scenarioId).emit('chart:update', { action: 'observer_updated', observer });
  }
  res.json(observer);
});

router.delete('/observers/:id/active-position', requireRole('ADMIN', 'FDO', 'COMMANDER', 'COMPUTER', 'HCO'), async (req, res) => {
  const existing = await prisma.observer.findUnique({
    where: { id: req.params.id },
    select: { id: true, scenarioId: true },
  });
  if (!existing) return res.status(404).json({ error: 'ไม่พบ Observer' });
  if (!await ensureRecordScenarioAccess(req, res, existing.scenarioId)) return;

  const observer = await prisma.$transaction((tx) => tx.observer.update({
    where: { id: existing.id },
    data: clearedObserverLocation(),
    include: { activePosition: true, positions: { orderBy: { createdAt: 'asc' } } },
  }));

  req.io.to(existing.scenarioId).emit('chart:update', {
    action: 'observer_active_position_cleared',
    observer,
  });
  res.json(observer);
});

router.delete('/observers/:id', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  const existing = await prisma.observer.findUnique({
    where: { id: req.params.id },
    select: { scenarioId: true },
  });
  await prisma.observer.delete({ where: { id: req.params.id } });
  if (existing?.scenarioId) {
    req.io.to(existing.scenarioId).emit('chart:update', { action: 'observer_deleted', observerId: req.params.id });
  }
  res.json({ ok: true });
});

// --- Firing Units (หน่วยยิง / Battery) ---
router.get('/scenarios/:scenarioId/firing-units', async (req, res) => {
  const access = await ensureObserverScenarioAccess(prisma, req, res, req.params.scenarioId);
  if (!access.allowed) return;
  if (access.mapping) {
    const units = await prisma.firingUnit.findMany({
      where: { scenarioId: req.params.scenarioId },
      select: observerFiringUnitSelect,
      orderBy: { createdAt: 'asc' },
    });
    return res.json(units);
  }
  await ensureLegacyFiringPoints(prisma, req.params.scenarioId);
  const units = await prisma.firingUnit.findMany({
    where: { scenarioId: req.params.scenarioId },
    include: { activeFiringPoint: true },
    orderBy: { createdAt: 'asc' },
  });
  res.json(units.map(hydrateFiringUnitLocation));
});

router.post('/scenarios/:scenarioId/firing-units', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  const { callSign, unitName, shortName, azimuthOfLay, deflection, gunCount, gunMvvs, sop } = req.body;
  const parsedGunCount = nullableNumber(gunCount);
  const unit = await prisma.firingUnit.create({
    data: {
      scenarioId: req.params.scenarioId,
      callSign, unitName, shortName: shortName || null,
      azimuthOfLay: nullableNumber(azimuthOfLay),
      deflection: nullableNumber(deflection),
      gunCount: parsedGunCount,
      gunMvvs: Array.isArray(gunMvvs) ? gunMvvs : null,
      sop: sop && typeof sop === 'object' ? sop : null,
    },
  });
  req.io.to(req.params.scenarioId).emit('chart:update', { action: 'firing_unit_added', unit });
  res.status(201).json(unit);
});

router.put('/firing-units/:id', requireRole('ADMIN', 'FDO', 'COMMANDER', 'COMPUTER', 'HCO'), async (req, res) => {
  const { callSign, unitName, shortName, azimuthOfLay, deflection, gunCount, gunMvvs, sop } = req.body;
  const parsedGunCount = nullableNumber(gunCount);
  const existing = await prisma.firingUnit.findUnique({
    where: { id: req.params.id },
    select: { scenarioId: true, activeFiringPointId: true, gunCount: true },
  });
  if (!existing) return res.status(404).json({ error: 'ไม่พบหน่วยยิง' });
  if (!await ensureRecordScenarioAccess(req, res, existing.scenarioId)) return;
  if (gunCount !== undefined) {
    const nextGunCount = Math.max(0, Number(parsedGunCount) || 0);
    const orphanedMappings = await prisma.gunlineDeviceMapping.findMany({
      where: {
        firingUnitId: req.params.id,
        active: true,
        gunNumber: { gt: nextGunCount },
      },
      include: { user: { select: { id: true, username: true, displayName: true } } },
      orderBy: { gunNumber: 'asc' },
    });
    if (orphanedMappings.length) {
      return res.status(409).json({
        error: `ปลดหรือย้าย Gun User ของปืน ${orphanedMappings.map((mapping) => mapping.gunNumber).join(', ')} ก่อนลดจำนวนปืน`,
        code: 'GUN_USER_ASSIGNMENTS_OUT_OF_RANGE',
        assignments: orphanedMappings.map((mapping) => ({
          id: mapping.id,
          gunNumber: mapping.gunNumber,
          user: mapping.user,
        })),
      });
    }
  }
  const data = {};
  if (callSign !== undefined) data.callSign = callSign;
  if (unitName !== undefined) data.unitName = unitName;
  if (shortName !== undefined) data.shortName = shortName || null;
  if (azimuthOfLay !== undefined) data.azimuthOfLay = nullableNumber(azimuthOfLay);
  if (deflection !== undefined) data.deflection = nullableNumber(deflection);
  if (gunCount !== undefined) data.gunCount = parsedGunCount;
  if (gunMvvs !== undefined) data.gunMvvs = Array.isArray(gunMvvs) ? gunMvvs : null;
  if (sop !== undefined) data.sop = sop && typeof sop === 'object' ? sop : null;
  const unit = await prisma.firingUnit.update({
    where: { id: req.params.id },
    data,
  });
  if (existing?.activeFiringPointId && (azimuthOfLay !== undefined || deflection !== undefined)) {
    const pointData = {};
    if (azimuthOfLay !== undefined) pointData.azimuthOfLay = nullableNumber(azimuthOfLay);
    if (deflection !== undefined) pointData.deflection = nullableNumber(deflection);
    await prisma.firingPoint.update({
      where: { id: existing.activeFiringPointId },
      data: pointData,
    });
  }
  if (existing?.scenarioId) {
    req.io.to(existing.scenarioId).emit('chart:update', { action: 'firing_unit_updated', unit });
  }
  res.json(unit);
});

router.post('/firing-units/:id/split-platoons', requireRole('ADMIN', 'FDO'), async (req, res) => {
  const source = await prisma.firingUnit.findUnique({
    where: { id: req.params.id },
    select: {
      id: true,
      scenarioId: true,
      fireStationId: true,
      parentFiringUnitId: true,
    },
  });
  if (!source) return res.status(404).json({ error: 'ไม่พบหน่วยยิง', code: 'FIRING_UNIT_NOT_FOUND' });
  if (!await ensureRecordScenarioAccess(req, res, source.scenarioId)) return;
  if (source.parentFiringUnitId) {
    return res.status(409).json({ error: 'หน่วยหมวดย่อยไม่สามารถแยกซ้ำได้', code: 'FIRING_UNIT_ALREADY_PLATOON' });
  }
  if (!source.fireStationId) {
    return res.status(409).json({
      error: 'ต้องผูกหน่วยยิงเดิมกับ FDC ก่อนแยกหมวด',
      code: 'PLATOON_SOURCE_FDC_REQUIRED',
    });
  }
  try {
    await assertFireStationOperationalAuthority(prisma, {
      scenarioId: source.scenarioId,
      fireStationId: source.fireStationId,
      actor: req.user,
    });
  } catch (error) {
    return res.status(error.status || 403).json({ error: error.message, code: error.code });
  }

  const stationRows = Array.isArray(req.body?.stations) ? req.body.stations : [];
  const ownerUserIdsByPlatoon = Object.fromEntries(stationRows.map((row) => [
    String(row?.platoonKey || '').trim(),
    row?.ownerUserIds,
  ]));

  let result;
  try {
    result = await prisma.$transaction(
      (tx) => reconcilePlatoonFdc(tx, {
        sourceFiringUnitId: source.id,
        ownerUserIdsByPlatoon: {
          [FIRST_GUN_PLATOON]: ownerUserIdsByPlatoon[FIRST_GUN_PLATOON],
          [SECOND_GUN_PLATOON]: ownerUserIdsByPlatoon[SECOND_GUN_PLATOON],
        },
      }),
      { isolationLevel: 'Serializable', timeout: 30000 }
    );
  } catch (error) {
    if (error.code === 'P2002' || error.code === 'P2034') {
      return res.status(409).json({
        error: 'ข้อมูลชุดแยกหมวดถูกเปลี่ยนจากหน้าจออื่น กรุณาโหลดใหม่',
        code: 'FIRING_UNIT_SPLIT_CONFLICT',
      });
    }
    return res.status(error.status || 400).json({ error: error.message || 'แยกหมวดปืนไม่ได้', code: error.code });
  }

  const stations = result.stations.map(serializeFireStation);
  req.io.to(source.scenarioId).emit('chart:update', {
    action: 'firing_unit_platoons_split',
    sourceUnitId: source.id,
    units: result.units,
    stations,
  });
  req.io.to(source.scenarioId).emit('fdc-hierarchy:updated', {
    scenarioId: source.scenarioId,
    stationId: source.fireStationId,
  });
  req.io.to(source.scenarioId).emit('entity:changed', {
    eventId: randomUUID(),
    scenarioId: source.scenarioId,
    entityType: 'firing-unit',
    entityId: source.id,
    action: 'split-platoons',
  });
  await emitStationRecipientRefresh(
    req,
    source.scenarioId,
    source.fireStationId,
    stations.flatMap((station) => station.ownerUserIds || []),
    'platoon-fdc-split'
  );
  res.locals.entityChange = {
    scenarioId: source.scenarioId,
    entityType: 'fdc-hierarchy',
    entityId: source.id,
    action: result.repaired ? 'platoon-fdc-reconciled' : 'platoon-fdc-confirmed',
  };
  res.status(result.created ? 201 : 200).json({ ...result, stations });
});

router.put('/firing-units/:id/active-firing-point', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO', 'XO'), async (req, res) => {
  const { firingPointId, azimuthOfLay, deflection } = req.body;
  const unit = await prisma.firingUnit.findUnique({
    where: { id: req.params.id },
    include: { activeFiringPoint: true },
  });
  if (!unit) return res.status(404).json({ error: 'ไม่พบหน่วยยิง' });
  if (!await xoCanManageFiringUnit(req, unit.id, unit.scenarioId)) {
    return res.status(403).json({ error: 'XO จัดการได้เฉพาะหน่วยยิงที่กำหนด' });
  }

  let point = null;
  if (firingPointId) {
    point = await prisma.firingPoint.findUnique({ where: { id: firingPointId } });
    if (!point || point.scenarioId !== unit.scenarioId) {
      return res.status(400).json({ error: 'Firing Point ไม่อยู่ใน scenario เดียวกับหน่วยยิง' });
    }
  }

  const changeId = randomUUID();
  const occurredAt = new Date();
  const change = await prisma.$transaction(async (tx) => {
    let activePoint = point;
    if (activePoint) {
      const pointData = {};
      if (azimuthOfLay !== undefined) pointData.azimuthOfLay = nullableNumber(azimuthOfLay);
      else if (activePoint.azimuthOfLay == null && unit.azimuthOfLay != null) pointData.azimuthOfLay = unit.azimuthOfLay;
      if (deflection !== undefined) pointData.deflection = nullableNumber(deflection);
      else if (activePoint.deflection == null && unit.deflection != null) pointData.deflection = unit.deflection;
      if (Object.keys(pointData).length > 0) {
        activePoint = await tx.firingPoint.update({
          where: { id: activePoint.id },
          data: pointData,
        });
      }
    }

    const result = await tx.firingUnit.update({
      where: { id: unit.id },
      data: {
        activeFiringPointId: activePoint?.id || null,
        azimuthOfLay: activePoint ? (activePoint.azimuthOfLay ?? unit.azimuthOfLay) : null,
        deflection: activePoint ? (activePoint.deflection ?? unit.deflection) : null,
      },
      include: { activeFiringPoint: true },
    });
    const activePointChanged = String(unit.activeFiringPoint?.id || '') !== String(activePoint?.id || '');
    let gunAlerts = [];
    if (activePointChanged) {
      await recordActiveFiringPointChange(tx, {
        scenarioId: unit.scenarioId,
        unit,
        fromPoint: unit.activeFiringPoint,
        toPoint: activePoint,
        sourceKey: `active-fp:${unit.id}:${changeId}`,
      });
      gunAlerts = await createGunActiveFiringPointAlerts(tx, {
        scenarioId: unit.scenarioId,
        firingUnit: result,
        activeFiringPoint: activePoint,
        changeId,
        actorUserId: req.user.id,
        occurredAt,
      });
    }
    return { unit: result, gunAlerts };
  });
  req.io.to(unit.scenarioId).emit('chart:update', { action: 'active_firing_point_updated', unit: change.unit });
  await Promise.all(change.gunAlerts
    .filter((item) => item.changed)
    .map((item) => emitOperationalAlert(req.io, prisma, item.alert)));
  res.json(hydrateFiringUnitLocation(change.unit));
});

router.delete('/firing-units/:id', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  let deletion;
  try {
    deletion = await prisma.$transaction(async (tx) => {
      const existing = await assertFiringUnitDeletionAllowed(tx, req.params.id);
      const linkedPlanCount = await tx.firingPlan.count({ where: { firingUnitId: req.params.id } });
      if (linkedPlanCount > 0) {
        const error = new Error(`ลบ Firing Unit ไม่ได้: ถูกใช้ในแผนการยิง ${linkedPlanCount} แผน`);
        error.status = 409;
        error.code = 'FIRING_PLAN_UNIT_IN_USE';
        throw error;
      }
      const deleted = await tx.firingUnit.delete({
        where: { id: req.params.id },
        select: { id: true, scenarioId: true },
      });
      return { existing, deleted };
    }, { isolationLevel: 'Serializable' });
  } catch (error) {
    const conflict = error.code === 'P2034';
    return res.status(conflict ? 409 : error.status || 400).json({
      error: conflict ? 'Firing Unit ถูกเปลี่ยนพร้อมกัน กรุณาลองใหม่' : error.message,
      code: conflict ? 'FDC_FIRING_UNIT_CONFLICT' : error.code,
    });
  }
  if (deletion.deleted?.scenarioId) {
    req.io.to(deletion.deleted.scenarioId).emit('chart:update', { action: 'firing_unit_deleted', unitId: req.params.id });
    if (deletion.existing?.fireStationId) {
      req.io.to(deletion.deleted.scenarioId).emit('fdc-hierarchy:updated', {
        scenarioId: deletion.deleted.scenarioId,
        stationId: deletion.existing.fireStationId,
      });
    }
  }
  res.json({ ok: true });
});

// --- Firing Points (ที่ตั้งยิง) ---
router.get('/scenarios/:scenarioId/firing-points', async (req, res) => {
  const access = await ensureObserverScenarioAccess(prisma, req, res, req.params.scenarioId);
  if (!access.allowed) return;
  await ensureLegacyFiringPoints(prisma, req.params.scenarioId);
  const points = await prisma.firingPoint.findMany({
    where: { scenarioId: req.params.scenarioId },
    include: { firingUnit: true },
    orderBy: FIRING_POINT_ORDER_BY,
  });
  res.json(points);
});

router.put('/scenarios/:scenarioId/firing-points/order', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  const currentPoints = await prisma.firingPoint.findMany({
    where: { scenarioId: req.params.scenarioId },
    select: { id: true },
    orderBy: FIRING_POINT_ORDER_BY,
  });
  const normalized = normalizeFiringPointOrder(currentPoints, req.body?.firingPointIds);
  if (!normalized.ok) {
    return res.status(400).json({
      error: normalized.error,
      unknownIds: normalized.unknownIds || [],
    });
  }

  const points = await prisma.$transaction(async (tx) => {
    for (const [sortOrder, id] of normalized.ids.entries()) {
      await tx.firingPoint.update({
        where: { id },
        data: { sortOrder },
      });
    }
    return tx.firingPoint.findMany({
      where: { scenarioId: req.params.scenarioId },
      include: { firingUnit: true },
      orderBy: FIRING_POINT_ORDER_BY,
    });
  });

  res.locals.entityChange = {
    scenarioId: req.params.scenarioId,
    entityType: 'firing-point',
    entityId: req.params.scenarioId,
    action: 'reordered',
  };
  req.io.to(req.params.scenarioId).emit('chart:update', {
    action: 'firing_points_reordered',
    firingPointIds: normalized.ids,
  });
  res.json({ scenarioId: req.params.scenarioId, firingPointIds: normalized.ids, firingPoints: points });
});

router.post('/scenarios/:scenarioId/firing-points', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO', 'XO'), async (req, res) => {
  const { firingUnitId, name, easting, northing, altitude, azimuthOfLay, deflection, setActive } = req.body;
  const unit = await prisma.firingUnit.findUnique({
    where: { id: firingUnitId },
    include: { activeFiringPoint: true },
  });
  if (!unit || unit.scenarioId !== req.params.scenarioId) {
    return res.status(400).json({ error: 'เลือกหน่วยยิงไม่ถูกต้อง' });
  }
  if (!await xoCanManageFiringUnit(req, unit.id, unit.scenarioId)) {
    return res.status(403).json({ error: 'XO สร้าง FP ได้เฉพาะหน่วยยิงที่กำหนด' });
  }

  let parsedEasting;
  let parsedNorthing;
  try {
    parsedEasting = parseManualGridCoordinate(easting, { required: true });
    parsedNorthing = parseManualGridCoordinate(northing, { required: true });
  } catch (error) {
    if (respondGridCoordinateError(res, error)) return;
    throw error;
  }
  const parsedAltitude = nullableNumber(altitude);
  if (parsedEasting == null || parsedNorthing == null || parsedAltitude == null) {
    return res.status(400).json({ error: 'กรอกพิกัดและความสูงที่ตั้งยิงให้ครบ' });
  }

  const shouldSetActive = setActive !== false;
  const activeChangeId = randomUUID();
  const activeChangedAt = new Date();
  const result = await prisma.$transaction(async (tx) => {
    const sortOrder = await nextFiringPointSortOrder(tx, req.params.scenarioId);
    const createdPoint = await tx.firingPoint.create({
      data: {
        scenarioId: req.params.scenarioId,
        firingUnitId: unit.id,
        sortOrder,
        name: String(name || '').trim() || `${unit.unitName || unit.shortName || unit.callSign || 'FU'} FP`,
        easting: parsedEasting,
        northing: parsedNorthing,
        altitude: parsedAltitude,
        azimuthOfLay: azimuthOfLay !== undefined ? nullableNumber(azimuthOfLay) : unit.azimuthOfLay,
        deflection: deflection !== undefined ? nullableNumber(deflection) : unit.deflection,
      },
      include: { firingUnit: true },
    });

    let gunAlerts = [];
    if (shouldSetActive) {
      const updatedUnit = await tx.firingUnit.update({
        where: { id: unit.id },
        data: {
          activeFiringPointId: createdPoint.id,
          azimuthOfLay: createdPoint.azimuthOfLay,
          deflection: createdPoint.deflection,
        },
        include: { activeFiringPoint: true },
      });
      await recordActiveFiringPointChange(tx, {
        scenarioId: unit.scenarioId,
        unit,
        fromPoint: unit.activeFiringPoint,
        toPoint: createdPoint,
        sourceKey: `active-fp:${unit.id}:${activeChangeId}`,
      });
      gunAlerts = await createGunActiveFiringPointAlerts(tx, {
        scenarioId: unit.scenarioId,
        firingUnit: updatedUnit,
        activeFiringPoint: createdPoint,
        changeId: activeChangeId,
        actorUserId: req.user.id,
        occurredAt: activeChangedAt,
      });
    }
    return { point: createdPoint, gunAlerts };
  });

  req.io.to(req.params.scenarioId).emit('chart:update', { action: 'firing_point_added', point: result.point });
  await Promise.all(result.gunAlerts
    .filter((item) => item.changed)
    .map((item) => emitOperationalAlert(req.io, prisma, item.alert)));
  res.status(201).json(result.point);
});

router.put('/firing-points/:id', requireRole('ADMIN', 'FDO', 'COMMANDER', 'COMPUTER', 'HCO'), async (req, res) => {
  const { firingUnitId, name, easting, northing, altitude, azimuthOfLay, deflection } = req.body;
  const existing = await prisma.firingPoint.findUnique({ where: { id: req.params.id } });
  if (!existing) return res.status(404).json({ error: 'ไม่พบ Firing Point' });
  if (!await ensureRecordScenarioAccess(req, res, existing.scenarioId)) return;

  const data = {};
  const nextFiringUnitId = firingUnitId || existing.firingUnitId;
  if (firingUnitId !== undefined) {
    const unit = await prisma.firingUnit.findUnique({
      where: { id: firingUnitId },
      select: { id: true, scenarioId: true },
    });
    if (!unit || unit.scenarioId !== existing.scenarioId) {
      return res.status(400).json({ error: 'เลือกหน่วยยิงไม่ถูกต้อง' });
    }
    data.firingUnitId = unit.id;
  }
  if (name !== undefined) data.name = String(name || '').trim() || 'Firing Point';
  try {
    if (easting !== undefined) data.easting = parseManualGridCoordinate(easting, { required: true });
    if (northing !== undefined) data.northing = parseManualGridCoordinate(northing, { required: true });
  } catch (error) {
    if (respondGridCoordinateError(res, error)) return;
    throw error;
  }
  if (altitude !== undefined) data.altitude = nullableNumber(altitude);
  if (azimuthOfLay !== undefined) data.azimuthOfLay = nullableNumber(azimuthOfLay);
  if (deflection !== undefined) data.deflection = nullableNumber(deflection);
  const nextEasting = easting !== undefined ? data.easting : existing.easting;
  const nextNorthing = northing !== undefined ? data.northing : existing.northing;
  const nextAltitude = altitude !== undefined ? data.altitude : existing.altitude;
  if (nextEasting == null || nextNorthing == null || nextAltitude == null) {
    return res.status(400).json({ error: 'กรอกพิกัดและความสูงที่ตั้งยิงให้ครบ' });
  }

  const moveChangeId = randomUUID();
  const movedAt = new Date();
  const result = await prisma.$transaction(async (tx) => {
    const updatedPoint = await tx.firingPoint.update({
      where: { id: req.params.id }, data, include: { firingUnit: true },
    });
    const activeUnit = await tx.firingUnit.findFirst({
      where: { id: updatedPoint.firingUnitId, activeFiringPointId: updatedPoint.id },
    });
    if (activeUnit) {
      await tx.firingUnit.update({ where: { id: activeUnit.id }, data: { azimuthOfLay: updatedPoint.azimuthOfLay, deflection: updatedPoint.deflection } });
    }

    const gunAlerts = [];
    if (firingUnitId !== undefined && firingUnitId !== existing.firingUnitId) {
      const oldUnit = await tx.firingUnit.findUnique({ where: { id: existing.firingUnitId }, include: { activeFiringPoint: true } });
      if (oldUnit?.activeFiringPointId === existing.id) {
        await tx.firingUnit.update({ where: { id: existing.firingUnitId }, data: { activeFiringPointId: null } });
        await recordActiveFiringPointChange(tx, {
          scenarioId: existing.scenarioId,
          unit: oldUnit,
          fromPoint: existing,
          toPoint: null,
          sourceKey: `active-fp:${oldUnit.id}:${moveChangeId}:old`,
        });
        gunAlerts.push(...await createGunActiveFiringPointAlerts(tx, {
          scenarioId: existing.scenarioId,
          firingUnit: oldUnit,
          activeFiringPoint: null,
          changeId: `${moveChangeId}:old`,
          actorUserId: req.user.id,
          occurredAt: movedAt,
        }));
      }
      const newUnit = await tx.firingUnit.findUnique({ where: { id: nextFiringUnitId }, include: { activeFiringPoint: true } });
      if (!newUnit?.activeFiringPointId) {
        const updatedUnit = await tx.firingUnit.update({
          where: { id: nextFiringUnitId },
          data: { activeFiringPointId: updatedPoint.id, azimuthOfLay: updatedPoint.azimuthOfLay, deflection: updatedPoint.deflection },
          include: { activeFiringPoint: true },
        });
        await recordActiveFiringPointChange(tx, {
          scenarioId: existing.scenarioId,
          unit: newUnit,
          fromPoint: null,
          toPoint: updatedPoint,
          sourceKey: `active-fp:${newUnit.id}:${moveChangeId}:new`,
        });
        gunAlerts.push(...await createGunActiveFiringPointAlerts(tx, {
          scenarioId: existing.scenarioId,
          firingUnit: updatedUnit,
          activeFiringPoint: updatedPoint,
          changeId: `${moveChangeId}:new`,
          actorUserId: req.user.id,
          occurredAt: movedAt,
        }));
      }
    }
    return { point: updatedPoint, gunAlerts };
  });

  req.io.to(existing.scenarioId).emit('chart:update', { action: 'firing_point_updated', point: result.point });
  await Promise.all(result.gunAlerts
    .filter((item) => item.changed)
    .map((item) => emitOperationalAlert(req.io, prisma, item.alert)));
  res.json(result.point);
});

router.delete('/firing-points/:id', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  const existing = await prisma.firingPoint.findUnique({ where: { id: req.params.id } });
  if (!existing) return res.status(404).json({ error: 'ไม่พบ Firing Point' });
  const linkedPlanCount = await prisma.firingPlan.count({ where: { firingPointId: existing.id } });
  if (linkedPlanCount > 0) {
    return res.status(409).json({
      error: `ลบ Firing Point ไม่ได้: ถูกใช้ในแผนการยิง ${linkedPlanCount} แผน`,
      code: 'FIRING_PLAN_POINT_IN_USE',
      firingPlanCount: linkedPlanCount,
    });
  }
  const unitBeforeDelete = await prisma.firingUnit.findUnique({
    where: { id: existing.firingUnitId },
    include: { activeFiringPoint: true },
  });
  const wasActive = unitBeforeDelete?.activeFiringPointId === existing.id;

  const linkedSetups = await prisma.missionFiringPointSetup.findMany({
    where: { firingPointId: existing.id },
    include: {
      mission: { select: { id: true, computedData: true } },
    },
  });
  const unlinkedMissionIds = [...new Set(linkedSetups.map((setup) => setup.missionId).filter(Boolean))];

  const deleteChangeId = randomUUID();
  const deletedAt = new Date();
  const result = await prisma.$transaction(async (tx) => {
    await tx.missionFiringPointSetup.deleteMany({ where: { firingPointId: existing.id } });

    for (const setup of linkedSetups) {
      const missionComputedData = setup.mission?.computedData;
      if (String(missionComputedData?.config?.firingPointId || '') === String(existing.id)) {
        await tx.fireMission.update({
          where: { id: setup.missionId },
          data: { computedData: withComputedFiringPoint(missionComputedData, null) },
        });
      }
    }

    await tx.firingPoint.delete({ where: { id: existing.id } });

    if (!wasActive) return { fallback: null, gunAlerts: [] };
    const nextFallback = await tx.firingPoint.findFirst({
      where: { scenarioId: existing.scenarioId, firingUnitId: existing.firingUnitId },
      orderBy: FIRING_POINT_ORDER_BY,
    });
    const updatedUnit = await tx.firingUnit.update({
      where: { id: existing.firingUnitId },
      data: { activeFiringPointId: nextFallback?.id || null },
      include: { activeFiringPoint: true },
    });
    await recordActiveFiringPointChange(tx, {
      scenarioId: existing.scenarioId,
      unit: unitBeforeDelete,
      fromPoint: existing,
      toPoint: nextFallback,
      sourceKey: `active-fp:${existing.firingUnitId}:${deleteChangeId}`,
    });
    const gunAlerts = await createGunActiveFiringPointAlerts(tx, {
      scenarioId: existing.scenarioId,
      firingUnit: updatedUnit,
      activeFiringPoint: nextFallback,
      changeId: deleteChangeId,
      actorUserId: req.user.id,
      occurredAt: deletedAt,
    });
    return { fallback: nextFallback, gunAlerts };
  });

  req.io.to(existing.scenarioId).emit('chart:update', {
    action: 'firing_point_deleted',
    pointId: existing.id,
    unlinkedMissionIds,
    fallbackFiringPointId: result.fallback?.id || null,
  });
  await Promise.all(result.gunAlerts
    .filter((item) => item.changed)
    .map((item) => emitOperationalAlert(req.io, prisma, item.alert)));
  res.json({ ok: true, unlinkedMissionIds, fallbackFiringPointId: result.fallback?.id || null });
});

module.exports = router;
