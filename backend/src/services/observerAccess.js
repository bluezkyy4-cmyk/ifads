const { canAccessScenario } = require('./scenarioAccess');
const { parseManualGridCoordinate, respondGridCoordinateError } = require('../utils/gridCoordinates');
const { calculateObserverTargetDirection } = require('../utils/observerTargetDirection');
const { buildObserverFireSignal } = require('./fireConfirmation');
const { scopeMissionRounds } = require('./missionRoundContext');
const { projectObserverMessages } = require('./observerMessages');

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

const observerFireStationSelect = {
  id: true, callSign: true, unitName: true,
};
const observerExecutionFiringUnitSelect = {
  id: true, callSign: true, unitName: true, shortName: true,
  fireStation: { select: observerFireStationSelect },
};
const observerExecutionFiringPointSelect = {
  id: true, name: true,
};
const observerRoundPublicSelect = {
  id: true, missionId: true, firingUnitId: true, firingPointId: true,
  roundSeq: true, corrections: true, ammo: true, firedAt: true,
};
const observerRoundSelect = {
  ...observerRoundPublicSelect,
  firingUnit: { select: observerExecutionFiringUnitSelect },
  firingPoint: { select: observerExecutionFiringPointSelect },
};
const observerMissionSelect = {
  id: true, scenarioId: true, cffNumber: true, targetNumber: true,
  status: true, cff: true, fireOrder: true, createdAt: true, updatedAt: true,
  rounds: { select: observerRoundSelect, orderBy: { roundSeq: 'asc' } },
  fireEvents: {
    select: {
      id: true, scenarioId: true, missionId: true, firingUnitId: true,
      firingPointId: true, shotNumber: true, source: true, firedAt: true,
      firingUnit: { select: observerExecutionFiringUnitSelect },
      firingPoint: { select: observerExecutionFiringPointSelect },
    },
    orderBy: [{ shotNumber: 'desc' }, { firedAt: 'desc' }],
  },
  firingPointSetups: {
    select: {
      firingUnitId: true, firingPointId: true, controls: true,
      computationSnapshot: true, computedData: true, createdAt: true, updatedAt: true,
      firingUnit: { select: observerExecutionFiringUnitSelect },
      firingPoint: { select: observerExecutionFiringPointSelect },
    },
    orderBy: { updatedAt: 'desc' },
  },
  firingSheets: {
    select: { observerMessage: true, fireOrder: true },
    orderBy: { updatedAt: 'asc' },
  },
};
const observerFiringUnitSelect = {
  id: true, scenarioId: true, callSign: true, unitName: true, shortName: true,
};
const observerChartFiringUnitSelect = {
  ...observerFiringUnitSelect,
  easting: true,
  northing: true,
  altitude: true,
  azimuthOfLay: true,
  deflection: true,
  activeFiringPointId: true,
  activeFiringPoint: {
    select: {
      id: true,
      name: true,
      easting: true,
      northing: true,
      altitude: true,
      azimuthOfLay: true,
      deflection: true,
    },
  },
};

function publicObserverChartFiringUnit(unit = {}) {
  const activePoint = unit.activeFiringPoint || null;
  return {
    ...unit,
    easting: activePoint?.easting ?? unit.easting ?? null,
    northing: activePoint?.northing ?? unit.northing ?? null,
    altitude: activePoint?.altitude ?? unit.altitude ?? null,
    azimuthOfLay: activePoint?.azimuthOfLay ?? unit.azimuthOfLay ?? null,
    deflection: activePoint?.deflection ?? unit.deflection ?? null,
  };
}

function publicObserverChartMission(mission = {}) {
  const cff = mission?.cff && typeof mission.cff === 'object' ? mission.cff : {};
  return {
    id: mission.id,
    targetNumber: mission.targetNumber || null,
    status: mission.status || null,
    cff: {
      targetNumber: cff.targetNumber || mission.targetNumber || null,
      targetDescription: cff.targetDescription || null,
      targetEasting: cff.targetEasting ?? null,
      targetNorthing: cff.targetNorthing ?? null,
      targetAltitude: cff.targetAltitude ?? null,
      targetVisible: cff.targetVisible !== false,
      fuze: cff.fuze || null,
      observer: cff.observer?.id ? { id: cff.observer.id } : null,
      firingUnit: cff.firingUnit?.id ? { id: cff.firingUnit.id } : null,
    },
  };
}

function selectFields(record, selection) {
  if (!record) return record;
  return Object.fromEntries(Object.keys(selection)
    .filter((key) => Object.hasOwn(record, key))
    .map((key) => [key, record[key]]));
}

function publicObserverRound(round) {
  return selectFields(round, observerRoundPublicSelect);
}

function observerExecutionKey(firingUnitId, firingPointId) {
  const unit = String(firingUnitId || '').trim();
  const point = String(firingPointId || '').trim();
  return unit && point ? `exact:${unit}:${point}` : '';
}

function observerLegacyExecutionKey(firingUnitId, firingPointId) {
  return `legacy:${String(firingUnitId || 'unknown').trim() || 'unknown'}:${String(firingPointId || 'unknown').trim() || 'unknown'}`;
}

function timestampValue(value) {
  const parsed = value ? new Date(value).getTime() : 0;
  return Number.isFinite(parsed) ? parsed : 0;
}

function displayFiringUnit(unit = null) {
  if (!unit) return null;
  return {
    id: unit.id || null,
    callSign: unit.callSign || null,
    unitName: unit.unitName || null,
    shortName: unit.shortName || null,
  };
}

function displayFiringPoint(point = null) {
  if (!point) return null;
  return { id: point.id || null, name: point.name || null };
}

function displayFireStation(unit = null) {
  const station = unit?.fireStation;
  if (!station) return null;
  return { id: station.id || null, callSign: station.callSign || null, unitName: station.unitName || null };
}

function isObserverEndOfMissionRound(round = {}) {
  return String(round?.corrections?.fireType || '').trim() === 'จบภารกิจ';
}

function emptyLegacyFireSignal(group = {}) {
  return {
    requiredShotNumber: 1,
    firedShotNumbers: [],
    pendingObservationShots: [],
    latestConfirmedShot: 0,
    canSubmitObservation: false,
    canSubmitCorrection: false,
    canSubmitEndOfMission: false,
    activeGroup: null,
    firedAt: null,
    source: null,
    firingUnitId: group.firingUnitId || null,
    firingPointId: group.firingPointId || null,
    firingUnitLabel: group.firingUnit?.shortName || group.firingUnit?.unitName || group.firingUnit?.callSign || null,
    firingPointLabel: group.firingPoint?.name || null,
    waitingReason: 'ข้อมูลเดิมไม่มี Unit / FP context ครบ',
  };
}

function buildObserverExecutionHistories(mission) {
  const exactGroups = new Map();
  const legacyGroups = new Map();
  const setupByKey = new Map((mission?.firingPointSetups || []).map((setup) => [
    observerExecutionKey(setup.firingUnitId, setup.firingPointId),
    setup,
  ]).filter(([key]) => key));
  const ensureExact = (item = {}) => {
    const key = observerExecutionKey(item.firingUnitId, item.firingPointId);
    if (!key) return null;
    if (!exactGroups.has(key)) {
      exactGroups.set(key, {
        executionKey: key,
        firingUnitId: String(item.firingUnitId),
        firingPointId: String(item.firingPointId),
        firingUnit: item.firingUnit || null,
        firingPoint: item.firingPoint || null,
        rounds: [],
        fireEvents: [],
      });
    }
    const group = exactGroups.get(key);
    if (!group.firingUnit && item.firingUnit) group.firingUnit = item.firingUnit;
    if (!group.firingPoint && item.firingPoint) group.firingPoint = item.firingPoint;
    return group;
  };
  const ensureLegacy = (round = {}) => {
    const key = observerLegacyExecutionKey(round.firingUnitId, round.firingPointId);
    if (!legacyGroups.has(key)) {
      legacyGroups.set(key, {
        executionKey: key,
        firingUnitId: round.firingUnitId ? String(round.firingUnitId) : null,
        firingPointId: round.firingPointId ? String(round.firingPointId) : null,
        firingUnit: round.firingUnit || null,
        firingPoint: round.firingPoint || null,
        rounds: [],
        fireEvents: [],
        legacy: true,
      });
    }
    return legacyGroups.get(key);
  };

  (mission?.rounds || []).forEach((round) => {
    const group = ensureExact(round) || ensureLegacy(round);
    group.rounds.push(round);
  });
  (mission?.fireEvents || []).forEach((event) => {
    const group = ensureExact(event);
    if (group) group.fireEvents.push(event);
  });

  const currentSignal = buildObserverFireSignal(mission);
  const currentKey = observerExecutionKey(currentSignal.firingUnitId, currentSignal.firingPointId);
  if (currentKey && !exactGroups.has(currentKey)) {
    const setup = setupByKey.get(currentKey) || {};
    ensureExact({
      firingUnitId: currentSignal.firingUnitId,
      firingPointId: currentSignal.firingPointId,
      firingUnit: setup.firingUnit,
      firingPoint: setup.firingPoint,
    });
  }

  const exactHistories = [...exactGroups.values()].map((group) => {
    const setup = setupByKey.get(group.executionKey) || null;
    if (!group.firingUnit && setup?.firingUnit) group.firingUnit = setup.firingUnit;
    if (!group.firingPoint && setup?.firingPoint) group.firingPoint = setup.firingPoint;
    const signal = buildObserverFireSignal(mission, group);
    signal.firingUnitLabel = signal.firingUnitLabel
      || group.firingUnit?.shortName || group.firingUnit?.unitName || group.firingUnit?.callSign || null;
    signal.firingPointLabel = signal.firingPointLabel || group.firingPoint?.name || null;
    const eventTimes = group.fireEvents.map((event) => event.firedAt).filter(Boolean);
    const roundTimes = group.rounds.map((round) => round.firedAt).filter(Boolean);
    const times = eventTimes.length ? eventTimes : roundTimes;
    const sortedTimes = times.slice().sort((left, right) => timestampValue(left) - timestampValue(right));
    const shotNumbers = [...new Set(group.fireEvents
      .map((event) => Number(event.shotNumber))
      .filter((shot) => Number.isInteger(shot) && shot > 0))].sort((left, right) => left - right);
    const isCurrent = group.executionKey === currentKey;
    const ended = group.rounds.some(isObserverEndOfMissionRound);
    const status = ended
      ? 'END_OF_MISSION'
      : signal.canSubmitObservation || signal.canSubmitCorrection || signal.canSubmitEndOfMission
        ? 'ACTION_REQUIRED'
        : group.fireEvents.length
          ? 'FIRED'
          : isCurrent
            ? 'WAITING_FIRE'
            : 'RECORDED';
    return {
      missionId: mission.id,
      executionKey: group.executionKey,
      firingUnitId: group.firingUnitId,
      firingPointId: group.firingPointId,
      firingUnit: displayFiringUnit(group.firingUnit),
      firingPoint: displayFiringPoint(group.firingPoint),
      fireStation: displayFireStation(group.firingUnit),
      firstFiredAt: sortedTimes[0] || null,
      lastFiredAt: sortedTimes[sortedTimes.length - 1] || null,
      startedAt: sortedTimes[0] || setup?.createdAt || mission.createdAt || null,
      activityAt: sortedTimes[sortedTimes.length - 1] || setup?.updatedAt || mission.updatedAt || mission.createdAt || null,
      shotStart: shotNumbers[0] || null,
      shotEnd: shotNumbers[shotNumbers.length - 1] || null,
      shotCount: shotNumbers.length || group.rounds.length,
      recordCount: group.rounds.length,
      status,
      isCurrent,
      readOnly: false,
      legacy: false,
      rounds: group.rounds.map(publicObserverRound),
      fireSignal: signal,
    };
  });

  const legacyHistories = [...legacyGroups.values()].map((group) => {
    const sortedTimes = group.rounds.map((round) => round.firedAt).filter(Boolean)
      .sort((left, right) => timestampValue(left) - timestampValue(right));
    return {
      missionId: mission.id,
      executionKey: group.executionKey,
      firingUnitId: group.firingUnitId,
      firingPointId: group.firingPointId,
      firingUnit: displayFiringUnit(group.firingUnit),
      firingPoint: displayFiringPoint(group.firingPoint),
      fireStation: displayFireStation(group.firingUnit),
      firstFiredAt: sortedTimes[0] || null,
      lastFiredAt: sortedTimes[sortedTimes.length - 1] || null,
      startedAt: sortedTimes[0] || mission.createdAt || null,
      activityAt: sortedTimes[sortedTimes.length - 1] || mission.updatedAt || mission.createdAt || null,
      shotStart: null,
      shotEnd: null,
      shotCount: group.rounds.length,
      recordCount: group.rounds.length,
      status: 'LEGACY',
      isCurrent: false,
      readOnly: true,
      legacy: true,
      rounds: group.rounds.map(publicObserverRound),
      fireSignal: emptyLegacyFireSignal(group),
    };
  });

  const chronological = [...exactHistories, ...legacyHistories]
    .sort((left, right) => (
      timestampValue(left.startedAt) - timestampValue(right.startedAt)
      || String(left.executionKey).localeCompare(String(right.executionKey))
    ));
  chronological.forEach((history, index) => { history.sequence = index + 1; });
  return chronological.sort((left, right) => {
    if (left.isCurrent !== right.isCurrent) return left.isCurrent ? -1 : 1;
    return Number(right.sequence) - Number(left.sequence);
  });
}

function observerExecutionSummary(history = {}) {
  const { rounds: _rounds, fireSignal: _fireSignal, ...summary } = history;
  return summary;
}

function publicObserverMission(mission, options = {}) {
  if (!mission) return mission;
  const selected = selectFields(mission, observerMissionSelect);
  const {
    fireOrder: _fireOrder,
    fireEvents: _fireEvents,
    firingPointSetups: _firingPointSetups,
    firingSheets: _firingSheets,
    ...publicFields
  } = selected;
  const fireSignal = buildObserverFireSignal(mission);
  const executionHistories = buildObserverExecutionHistories(mission);
  const publicMission = {
    ...publicFields,
    rounds: scopeMissionRounds(mission.rounds || [], fireSignal).map(publicObserverRound),
    fireSignal,
    observerMessages: projectObserverMessages(mission.firingSheets || []),
    executionCount: executionHistories.length,
    executionSummaries: executionHistories.map(observerExecutionSummary),
  };
  if (options.includeExecutions) publicMission.executionHistories = executionHistories;
  return publicMission;
}

async function findObserverScenario(prisma, mapping) {
  if (!mapping?.active || !mapping.scenarioId || !mapping.observerId) return null;
  const scenario = await prisma.scenario.findUnique({
    where: { id: mapping.scenarioId },
    select: {
      id: true, name: true, llhcEasting: true, llhcNorthing: true,
      positions: true,
      fireStations: true,
      firingUnits: { select: observerChartFiringUnitSelect, orderBy: { createdAt: 'asc' } },
      firingPoints: {
        select: {
          id: true, scenarioId: true, firingUnitId: true, sortOrder: true,
          name: true, easting: true, northing: true, altitude: true,
          azimuthOfLay: true, deflection: true,
        },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      },
      observers: true,
      missions: { select: observerMissionSelect, orderBy: { createdAt: 'asc' } },
    },
  });
  if (!scenario) return null;
  const missions = scenario.missions.filter((mission) => missionMatchesObserverMapping(mission, mapping))
    .map(publicObserverMission);
  const chartMissions = scenario.missions.map(publicObserverChartMission);
  const { missions: _allMissions, ...scenarioFields } = scenario;
  return {
    ...scenarioFields,
    firingUnits: (scenarioFields.firingUnits || []).map(publicObserverChartFiringUnit),
    missions,
    chartMissions,
    _count: { missions: missions.length },
  };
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
  buildObserverExecutionHistories,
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
