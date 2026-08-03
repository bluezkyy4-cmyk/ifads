const express = require('express');
const prisma = require('../db/prisma');
const { authenticate, requireRole } = require('../middleware/auth');
const { ensureLegacyFiringPoints, hydrateFiringUnitLocation } = require('../services/firingPoints');
const { ensureObserverScenarioAccess } = require('../services/observerAccess');

const router = express.Router();

function nullableNumber(value) {
  return value === '' || value == null ? null : Number(value);
}

function normalizeScenarioGridCoord(value) {
  if (value === '' || value == null) return null;
  const cleaned = String(value).replace(/\s/g, '');
  if (!/^\d+$/.test(cleaned)) return nullableNumber(value);

  if (cleaned.length === 1) return Number(cleaned) * 1000;
  if (cleaned.length === 2) return Number(cleaned) * 100;
  if (cleaned.length === 3) return Number(cleaned) * 10;
  return Number(cleaned);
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

router.use(authenticate);

// --- Fire Stations (FDC / ปลายทาง) ---
router.get('/scenarios/:scenarioId/stations', async (req, res) => {
  const access = await ensureObserverScenarioAccess(prisma, req, res, req.params.scenarioId);
  if (!access.allowed) return;
  const stations = await prisma.fireStation.findMany({
    where: { scenarioId: req.params.scenarioId },
    orderBy: { createdAt: 'asc' },
  });
  res.json(stations);
});

router.post('/scenarios/:scenarioId/stations', requireRole('ADMIN', 'FDO'), async (req, res) => {
  const { callSign, unitName } = req.body;
  const station = await prisma.fireStation.create({
    data: {
      scenarioId: req.params.scenarioId,
      callSign, unitName,
      easting: null,
      northing: null,
      altitude: null,
    },
  });
  req.io.to(req.params.scenarioId).emit('chart:update', { action: 'station_added', station });
  res.status(201).json(station);
});

router.put('/stations/:id', requireRole('ADMIN', 'FDO'), async (req, res) => {
  const { callSign, unitName } = req.body;
  const existing = await prisma.fireStation.findUnique({
    where: { id: req.params.id },
    select: { scenarioId: true },
  });
  const station = await prisma.fireStation.update({
    where: { id: req.params.id },
    data: {
      callSign,
      unitName,
      easting: null,
      northing: null,
      altitude: null,
    },
  });
  if (existing?.scenarioId) {
    req.io.to(existing.scenarioId).emit('chart:update', { action: 'station_updated', station });
  }
  res.json(station);
});

router.delete('/stations/:id', requireRole('ADMIN', 'FDO'), async (req, res) => {
  const existing = await prisma.fireStation.findUnique({
    where: { id: req.params.id },
    select: { scenarioId: true },
  });
  await prisma.fireStation.delete({ where: { id: req.params.id } });
  if (existing?.scenarioId) {
    req.io.to(existing.scenarioId).emit('chart:update', { action: 'station_deleted', stationId: req.params.id });
  }
  res.json({ ok: true });
});

// --- Observers ---
router.get('/scenarios/:scenarioId/observers', async (req, res) => {
  const access = await ensureObserverScenarioAccess(prisma, req, res, req.params.scenarioId);
  if (!access.allowed) return;
  const observers = await prisma.observer.findMany({
    where: { scenarioId: req.params.scenarioId },
    orderBy: { createdAt: 'asc' },
  });
  res.json(observers);
});

router.post('/scenarios/:scenarioId/observers', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  const { callSign, name, shortName, easting, northing, altitude } = req.body;
  const observer = await prisma.observer.create({
    data: {
      scenarioId: req.params.scenarioId,
      callSign, name, shortName: shortName || null,
      easting: nullableNumber(easting),
      northing: nullableNumber(northing),
      altitude: nullableNumber(altitude),
    },
  });
  req.io.to(req.params.scenarioId).emit('chart:update', { action: 'observer_added', observer });
  res.status(201).json(observer);
});

router.put('/observers/:id', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  const { callSign, name, shortName, easting, northing, altitude } = req.body;
  const existing = await prisma.observer.findUnique({
    where: { id: req.params.id },
    select: { scenarioId: true },
  });
  const observer = await prisma.observer.update({
    where: { id: req.params.id },
    data: {
      callSign,
      name,
      shortName: shortName || null,
      easting: nullableNumber(easting),
      northing: nullableNumber(northing),
      altitude: nullableNumber(altitude),
    },
  });
  if (existing?.scenarioId) {
    req.io.to(existing.scenarioId).emit('chart:update', { action: 'observer_updated', observer });
  }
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

router.put('/firing-units/:id', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  const { callSign, unitName, shortName, azimuthOfLay, deflection, gunCount, gunMvvs, sop } = req.body;
  const parsedGunCount = nullableNumber(gunCount);
  const existing = await prisma.firingUnit.findUnique({
    where: { id: req.params.id },
    select: { scenarioId: true, activeFiringPointId: true },
  });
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

router.put('/firing-units/:id/active-firing-point', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO', 'XO'), async (req, res) => {
  const { firingPointId, azimuthOfLay, deflection } = req.body;
  const unit = await prisma.firingUnit.findUnique({
    where: { id: req.params.id },
    select: { id: true, scenarioId: true },
  });
  if (!unit) return res.status(404).json({ error: 'ไม่พบหน่วยยิง' });
  if (!await xoCanManageFiringUnit(req, unit.id, unit.scenarioId)) {
    return res.status(403).json({ error: 'XO จัดการได้เฉพาะหน่วยยิงที่กำหนด' });
  }

  let point = null;
  if (firingPointId) {
    point = await prisma.firingPoint.findUnique({ where: { id: firingPointId } });
    if (!point || point.firingUnitId !== unit.id || point.scenarioId !== unit.scenarioId) {
      return res.status(400).json({ error: 'Firing Point ไม่ตรงกับหน่วยยิง' });
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    let activePoint = point;
    if (activePoint) {
      const pointData = {};
      if (azimuthOfLay !== undefined) pointData.azimuthOfLay = nullableNumber(azimuthOfLay);
      if (deflection !== undefined) pointData.deflection = nullableNumber(deflection);
      if (Object.keys(pointData).length > 0) {
        activePoint = await tx.firingPoint.update({
          where: { id: activePoint.id },
          data: pointData,
        });
      }
    }

    return tx.firingUnit.update({
      where: { id: unit.id },
      data: {
        activeFiringPointId: activePoint?.id || null,
        azimuthOfLay: activePoint ? activePoint.azimuthOfLay : null,
        deflection: activePoint ? activePoint.deflection : null,
      },
      include: { activeFiringPoint: true },
    });
  });
  req.io.to(unit.scenarioId).emit('chart:update', { action: 'active_firing_point_updated', unit: updated });
  res.json(hydrateFiringUnitLocation(updated));
});

router.delete('/firing-units/:id', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  const existing = await prisma.firingUnit.findUnique({
    where: { id: req.params.id },
    select: { scenarioId: true },
  });
  await prisma.firingUnit.delete({ where: { id: req.params.id } });
  if (existing?.scenarioId) {
    req.io.to(existing.scenarioId).emit('chart:update', { action: 'firing_unit_deleted', unitId: req.params.id });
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
    orderBy: { createdAt: 'asc' },
  });
  res.json(points);
});

router.post('/scenarios/:scenarioId/firing-points', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO', 'XO'), async (req, res) => {
  const { firingUnitId, name, easting, northing, altitude, azimuthOfLay, deflection, setActive } = req.body;
  const unit = await prisma.firingUnit.findUnique({
    where: { id: firingUnitId },
    select: { id: true, scenarioId: true, callSign: true, unitName: true, shortName: true, azimuthOfLay: true, deflection: true },
  });
  if (!unit || unit.scenarioId !== req.params.scenarioId) {
    return res.status(400).json({ error: 'เลือกหน่วยยิงไม่ถูกต้อง' });
  }
  if (!await xoCanManageFiringUnit(req, unit.id, unit.scenarioId)) {
    return res.status(403).json({ error: 'XO สร้าง FP ได้เฉพาะหน่วยยิงที่กำหนด' });
  }

  const parsedEasting = normalizeScenarioGridCoord(easting);
  const parsedNorthing = normalizeScenarioGridCoord(northing);
  const parsedAltitude = nullableNumber(altitude);
  if (parsedEasting == null || parsedNorthing == null || parsedAltitude == null) {
    return res.status(400).json({ error: 'กรอกพิกัดและความสูงที่ตั้งยิงให้ครบ' });
  }

  const shouldSetActive = setActive !== false;
  const point = await prisma.firingPoint.create({
    data: {
      scenarioId: req.params.scenarioId,
      firingUnitId: unit.id,
      name: String(name || '').trim() || `${unit.unitName || unit.shortName || unit.callSign || 'FU'} FP`,
      easting: parsedEasting,
      northing: parsedNorthing,
      altitude: parsedAltitude,
      azimuthOfLay: azimuthOfLay !== undefined ? nullableNumber(azimuthOfLay) : (shouldSetActive ? unit.azimuthOfLay : null),
      deflection: deflection !== undefined ? nullableNumber(deflection) : (shouldSetActive ? unit.deflection : null),
    },
    include: { firingUnit: true },
  });

  if (shouldSetActive) {
    await prisma.firingUnit.update({
      where: { id: unit.id },
      data: {
        activeFiringPointId: point.id,
        azimuthOfLay: point.azimuthOfLay,
        deflection: point.deflection,
      },
    });
  }

  req.io.to(req.params.scenarioId).emit('chart:update', { action: 'firing_point_added', point });
  res.status(201).json(point);
});

router.put('/firing-points/:id', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  const { firingUnitId, name, easting, northing, altitude, azimuthOfLay, deflection } = req.body;
  const existing = await prisma.firingPoint.findUnique({ where: { id: req.params.id } });
  if (!existing) return res.status(404).json({ error: 'ไม่พบ Firing Point' });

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
  if (easting !== undefined) data.easting = normalizeScenarioGridCoord(easting);
  if (northing !== undefined) data.northing = normalizeScenarioGridCoord(northing);
  if (altitude !== undefined) data.altitude = nullableNumber(altitude);
  if (azimuthOfLay !== undefined) data.azimuthOfLay = nullableNumber(azimuthOfLay);
  if (deflection !== undefined) data.deflection = nullableNumber(deflection);
  const nextEasting = easting !== undefined ? data.easting : existing.easting;
  const nextNorthing = northing !== undefined ? data.northing : existing.northing;
  const nextAltitude = altitude !== undefined ? data.altitude : existing.altitude;
  if (nextEasting == null || nextNorthing == null || nextAltitude == null) {
    return res.status(400).json({ error: 'กรอกพิกัดและความสูงที่ตั้งยิงให้ครบ' });
  }

  const point = await prisma.firingPoint.update({
    where: { id: req.params.id },
    data,
    include: { firingUnit: true },
  });
  const activeUnit = await prisma.firingUnit.findFirst({
    where: { id: point.firingUnitId, activeFiringPointId: point.id },
    select: { id: true },
  });
  if (activeUnit) {
    await prisma.firingUnit.update({
      where: { id: activeUnit.id },
      data: {
        azimuthOfLay: point.azimuthOfLay,
        deflection: point.deflection,
      },
    });
  }

  if (firingUnitId !== undefined && firingUnitId !== existing.firingUnitId) {
    const oldUnit = await prisma.firingUnit.findUnique({
      where: { id: existing.firingUnitId },
      select: { activeFiringPointId: true },
    });
    if (oldUnit?.activeFiringPointId === existing.id) {
      await prisma.firingUnit.update({
        where: { id: existing.firingUnitId },
        data: { activeFiringPointId: null },
      });
    }
    const newUnit = await prisma.firingUnit.findUnique({
      where: { id: nextFiringUnitId },
      select: { activeFiringPointId: true },
    });
    if (!newUnit?.activeFiringPointId) {
      await prisma.firingUnit.update({
        where: { id: nextFiringUnitId },
        data: {
          activeFiringPointId: point.id,
          azimuthOfLay: point.azimuthOfLay,
          deflection: point.deflection,
        },
      });
    }
  }

  req.io.to(existing.scenarioId).emit('chart:update', { action: 'firing_point_updated', point });
  res.json(point);
});

router.delete('/firing-points/:id', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  const existing = await prisma.firingPoint.findUnique({ where: { id: req.params.id } });
  if (!existing) return res.status(404).json({ error: 'ไม่พบ Firing Point' });
  const unitBeforeDelete = await prisma.firingUnit.findUnique({
    where: { id: existing.firingUnitId },
    select: { activeFiringPointId: true },
  });
  const wasActive = unitBeforeDelete?.activeFiringPointId === existing.id;

  const linkedSetups = await prisma.missionFiringPointSetup.findMany({
    where: { firingPointId: existing.id },
    include: {
      mission: { select: { id: true, computedData: true } },
    },
  });
  const unlinkedMissionIds = [...new Set(linkedSetups.map((setup) => setup.missionId).filter(Boolean))];

  const fallback = await prisma.$transaction(async (tx) => {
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

    if (!wasActive) return null;
    const nextFallback = await tx.firingPoint.findFirst({
      where: { scenarioId: existing.scenarioId, firingUnitId: existing.firingUnitId },
      orderBy: { createdAt: 'asc' },
    });
    await tx.firingUnit.update({
      where: { id: existing.firingUnitId },
      data: { activeFiringPointId: nextFallback?.id || null },
    });
    return nextFallback;
  });

  req.io.to(existing.scenarioId).emit('chart:update', {
    action: 'firing_point_deleted',
    pointId: existing.id,
    unlinkedMissionIds,
    fallbackFiringPointId: fallback?.id || null,
  });
  res.json({ ok: true, unlinkedMissionIds, fallbackFiringPointId: fallback?.id || null });
});

module.exports = router;
