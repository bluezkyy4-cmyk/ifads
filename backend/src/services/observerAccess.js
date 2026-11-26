const { canAccessScenario } = require('./scenarioAccess');
const { parseManualGridCoordinate, respondGridCoordinateError } = require('../utils/gridCoordinates');
const { calculateObserverTargetDirection } = require('../utils/observerTargetDirection');
const { buildObserverFireSignal } = require('./fireConfirmation');
const { scopeMissionRounds } = require('./missionRoundContext');

const observerMappingInclude = {
  user: { select: { id: true, username: true, displayName: true, role: true } },
  scenario: { select: { id: true, name: true } },
  observer: {
    include: {
      positions: { orderBy: { createdAt: 'asc' } },
      activePosition: true,
    },
  },
};

async function getActiveObserverMappingForUser(prisma, userId) {
  if (!userId) return null;
  return prisma.observerUserMapping.findUnique({
    where: { userId },
    include: observerMappingInclude,
  });
}

function isObserverUser(req) {
  return req.user?.role === 'OBSERVER';
}

function publicObserverMapping(mapping) {
  if (!mapping) return null;
  return {
    id: mapping.id,
    userId: mapping.userId,
    scenarioId: mapping.scenarioId,
    observerId: mapping.observerId,
    active: mapping.active,
    user: mapping.user || null,
    scenario: mapping.scenario || null,
    observer: mapping.observer || null,
  };
}

function getCffObserverId(cff = {}) {
  return cff?.observerId || cff?.observer?.id || '';
}

function cffMatchesObserver(cff = {}, observerId = '') {
  const ids = [cff?.observerId, cff?.observer?.id]
    .filter((value) => value !== undefined && value !== null && value !== '')
    .map((value) => String(value));
  if (!ids.length || !observerId) return false;
  return ids.every((id) => id === String(observerId));
}

function missionMatchesObserverMapping(mission, mapping) {
  return Boolean(mapping?.active && mapping.observerId && mapping.scenarioId
    && String(mission?.scenarioId) === String(mapping.scenarioId)
    && cffMatchesObserver(mission?.cff, mapping.observerId));
}

const observerRoundSelect = {
  id: true, missionId: true, firingUnitId: true, firingPointId: true,
  roundSeq: true, corrections: true, ammo: true, firedAt: true,
};
const observerMissionSelect = {
  id: true, scenarioId: true, cffNumber: true, targetNumber: true,
  status: true, cff: true, fireOrder: true, createdAt: true, updatedAt: true,
  rounds: { select: observerRoundSelect, orderBy: { roundSeq: 'asc' } },
  fireEvents: {
    select: {
      id: true, scenarioId: true, missionId: true, firingUnitId: true,
      firingPointId: true, shotNumber: true, source: true, firedAt: true,
      firingUnit: { select: { id: true, callSign: true, unitName: true, shortName: true } },
      firingPoint: { select: { id: true, name: true } },
    },
    orderBy: [{ shotNumber: 'desc' }, { firedAt: 'desc' }],
  },
};
const observerFiringUnitSelect = {
  id: true, scenarioId: true, callSign: true, unitName: true, shortName: true,
};

function selectFields(record, selection) {
  if (!record) return record;
  return Object.fromEntries(Object.keys(selection)
    .filter((key) => Object.hasOwn(record, key))
    .map((key) => [key, record[key]]));
}

function publicObserverRound(round) {
  return selectFields(round, observerRoundSelect);
}

function publicObserverMission(mission) {
  if (!mission) return mission;
  const selected = selectFields(mission, observerMissionSelect);
  const { fireOrder: _fireOrder, fireEvents: _fireEvents, ...publicFields } = selected;
  const fireSignal = buildObserverFireSignal(mission);
  return {
    ...publicFields,
    rounds: scopeMissionRounds(mission.rounds || [], fireSignal).map(publicObserverRound),
    fireSignal,
  };
}

async function findObserverScenario(prisma, mapping) {
  if (!mapping?.active || !mapping.scenarioId || !mapping.observerId) return null;
  const scenario = await prisma.scenario.findUnique({
    where: { id: mapping.scenarioId },
    select: {
      id: true, name: true, llhcEasting: true, llhcNorthing: true,
      positions: true,
      fireStations: true,
      firingUnits: { select: observerFiringUnitSelect, orderBy: { createdAt: 'asc' } },
      observers: { where: { id: mapping.observerId } },
      missions: { select: observerMissionSelect, orderBy: { createdAt: 'asc' } },
    },
  });
  if (!scenario) return null;
  const missions = scenario.missions.filter((mission) => missionMatchesObserverMapping(mission, mapping))
    .map(publicObserverMission);
  return { ...scenario, missions, _count: { missions: missions.length } };
}

async function ensureObserverScenarioAccess(prisma, req, res, scenarioId) {
  if (!isObserverUser(req)) {
    const allowed = await canAccessScenario(prisma, req.user, scenarioId);
    if (!allowed) {
      res.status(403).json({ error: 'Cannot access this scenario' });
      return { allowed: false, mapping: null };
    }
    return { allowed: true, mapping: null };
  }
  const mapping = await getActiveObserverMappingForUser(prisma, req.user.id);
  if (!mapping || !mapping.active) {
    res.status(404).json({ error: 'Observer mapping not found' });
    return { allowed: false, mapping: null };
  }
  if (String(mapping.scenarioId) !== String(scenarioId)) {
    res.status(403).json({ error: 'Observer cannot access this scenario' });
    return { allowed: false, mapping: null };
  }
  return { allowed: true, mapping };
}

async function ensureObserverMissionOwnership(prisma, req, res, missionId) {
  if (!isObserverUser(req)) return { allowed: true, mapping: null, mission: null };
  const mapping = await getActiveObserverMappingForUser(prisma, req.user.id);
  if (!mapping || !mapping.active) {
    res.status(404).json({ error: 'Observer mapping not found' });
    return { allowed: false, mapping: null, mission: null };
  }
  const mission = await prisma.fireMission.findUnique({
    where: { id: missionId },
    select: { id: true, scenarioId: true, cff: true },
  });
  if (!mission) {
    res.status(404).json({ error: 'Mission not found' });
    return { allowed: false, mapping, mission: null };
  }
  if (!missionMatchesObserverMapping(mission, mapping)) {
    res.status(404).json({ error: 'Mission not found' });
    return { allowed: false, mapping, mission: null };
  }
  return { allowed: true, mapping, mission };
}

async function ensureObserverMissionScenarioAccess(prisma, req, res, missionId) {
  if (!isObserverUser(req)) {
    const mission = await prisma.fireMission.findUnique({
      where: { id: missionId },
      select: { id: true, scenarioId: true },
    });
    if (!mission) {
      res.status(404).json({ error: 'Mission not found' });
      return { allowed: false, mapping: null, mission: null };
    }
    const allowed = await canAccessScenario(prisma, req.user, mission.scenarioId);
    if (!allowed) {
      res.status(403).json({ error: 'Cannot access this mission' });
      return { allowed: false, mapping: null, mission };
    }
    return { allowed: true, mapping: null, mission };
  }
  return ensureObserverMissionOwnership(prisma, req, res, missionId);
}

async function normalizeObserverCff(prisma, req, res, scenarioId, cff) {
  const {
    firingUnit: _legacyFiringUnit,
    firingUnitId: _legacyFiringUnitId,
    ...cffWithoutFiringUnit
  } = cff || {};
  let normalizedCff = cffWithoutFiringUnit;
  if (String(cff?.locMethod || '').toLowerCase() === 'grid') {
    try {
      const easting = parseManualGridCoordinate(cff.gridEasting ?? cff.targetEasting, { required: true });
      const northing = parseManualGridCoordinate(cff.gridNorthing ?? cff.targetNorthing, { required: true });
      normalizedCff = {
        ...cffWithoutFiringUnit,
        gridEasting: easting,
        gridNorthing: northing,
        targetEasting: easting,
        targetNorthing: northing,
      };
    } catch (error) {
      if (respondGridCoordinateError(res, error)) return { allowed: false, mapping: null, cff: null };
      throw error;
    }
  }
  const observerId = getCffObserverId(normalizedCff);
  const access = isObserverUser(req)
    ? await ensureObserverScenarioAccess(prisma, req, res, scenarioId)
    : { allowed: true, mapping: null };
  if (!access.allowed) return { allowed: false, mapping: access.mapping, cff: null };
  const observer = isObserverUser(req)
    ? access.mapping?.observer || null
    : observerId
      ? await prisma.observer.findUnique({ where: { id: observerId }, include: { activePosition: true } })
      : null;
  if (observer && String(observer.scenarioId) !== String(scenarioId)) {
    res.status(400).json({ error: 'Observer ไม่อยู่ใน Scenario นี้', code: 'INVALID_CFF_OBSERVER' });
    return { allowed: false, mapping: access.mapping, cff: null };
  }
  if (!observer) {
    if (String(normalizedCff?.locMethod || '').toLowerCase() === 'grid' || isObserverUser(req)) {
      res.status(400).json({
        error: 'ไม่พบตำแหน่ง Observer สำหรับคำนวณ DIR',
        code: 'OBSERVER_LOCATION_REQUIRED_FOR_DIRECTION',
      });
      return { allowed: false, mapping: access.mapping, cff: null };
    }
    return { allowed: true, mapping: access.mapping, cff: normalizedCff };
  }
  if (isObserverUser(req) && !cffMatchesObserver(normalizedCff, observer.id) && observerId) {
    res.status(403).json({ error: 'Observer cannot submit as another observer' });
    return { allowed: false, mapping: access.mapping, cff: null };
  }
  const activeLocation = observer.activePosition || observer;
  const observerSnapshot = {
    id: observer.id,
    callSign: observer.callSign,
    name: observer.name,
    shortName: observer.shortName,
    positionId: activeLocation.id || observer.activePositionId || null,
    easting: activeLocation.easting,
    northing: activeLocation.northing,
    altitude: activeLocation.altitude,
  };
  let observerTargetDirection = normalizedCff.observerTargetDirection ?? null;
  if (String(normalizedCff?.locMethod || '').toLowerCase() === 'grid') {
    observerTargetDirection = calculateObserverTargetDirection(observerSnapshot, {
      easting: normalizedCff.targetEasting,
      northing: normalizedCff.targetNorthing,
    });
    if (observerTargetDirection == null) {
      res.status(400).json({
        error: 'Observer ต้องมีพิกัด Easting และ Northing ก่อนส่ง Grid CFF',
        code: 'OBSERVER_LOCATION_REQUIRED_FOR_DIRECTION',
      });
      return { allowed: false, mapping: access.mapping, cff: null };
    }
  }
  return {
    allowed: true,
    mapping: access.mapping,
    cff: {
      ...normalizedCff,
      observerId: observer.id,
      observer: observerSnapshot,
      ...(observerTargetDirection == null ? {} : { observerTargetDirection }),
    },
  };
}

module.exports = {
  cffMatchesObserver,
  findObserverScenario,
  missionMatchesObserverMapping,
  observerFiringUnitSelect,
  observerMissionSelect,
  publicObserverMission,
  publicObserverRound,
  ensureObserverMissionScenarioAccess,
  ensureObserverMissionOwnership,
  ensureObserverScenarioAccess,
  getCffObserverId,
  getActiveObserverMappingForUser,
  isObserverUser,
  normalizeObserverCff,
  observerMappingInclude,
  publicObserverMapping,
};
