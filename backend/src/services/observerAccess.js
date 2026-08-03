async function getActiveObserverMappingForUser(prisma, userId) {
  if (!userId) return null;
  return prisma.observerUserMapping.findUnique({
    where: { userId },
    include: {
      user: { select: { id: true, username: true, displayName: true, role: true } },
      scenario: { select: { id: true, name: true } },
      observer: true,
    },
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
  if (String(mission.scenarioId) !== String(mapping.scenarioId)) {
    res.status(403).json({ error: 'Observer cannot access this mission' });
    return { allowed: false, mapping, mission };
  }
  const missionObserverId = getCffObserverId(mission.cff);
  if (!missionObserverId || String(missionObserverId) !== String(mapping.observerId)) {
    res.status(403).json({ error: 'Observer can modify CFF for mapped observer only' });
    return { allowed: false, mapping, mission };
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
  const mapping = await getActiveObserverMappingForUser(prisma, req.user.id);
  if (!mapping || !mapping.active) {
    res.status(404).json({ error: 'Observer mapping not found' });
    return { allowed: false, mapping: null, mission: null };
  }
  const mission = await prisma.fireMission.findUnique({
    where: { id: missionId },
    select: { id: true, scenarioId: true },
  });
  if (!mission) {
    res.status(404).json({ error: 'Mission not found' });
    return { allowed: false, mapping, mission: null };
  }
  if (String(mission.scenarioId) !== String(mapping.scenarioId)) {
    res.status(403).json({ error: 'Observer cannot access this mission' });
    return { allowed: false, mapping, mission };
  }
  return { allowed: true, mapping, mission };
}

async function normalizeObserverCff(prisma, req, res, scenarioId, cff) {
  if (!isObserverUser(req)) return { allowed: true, mapping: null, cff };
  const access = await ensureObserverScenarioAccess(prisma, req, res, scenarioId);
  if (!access.allowed) return { allowed: false, mapping: access.mapping, cff: null };
  const observer = access.mapping?.observer || null;
  if (!observer) {
    res.status(404).json({ error: 'Observer record not found' });
    return { allowed: false, mapping: access.mapping, cff: null };
  }
  if (!cffMatchesObserver(cff, observer.id) && (cff?.observerId || cff?.observer?.id)) {
    res.status(403).json({ error: 'Observer cannot submit as another observer' });
    return { allowed: false, mapping: access.mapping, cff: null };
  }
  return {
    allowed: true,
    mapping: access.mapping,
    cff: {
      ...cff,
      observerId: observer.id,
      observer: {
        id: observer.id,
        callSign: observer.callSign,
        name: observer.name,
        shortName: observer.shortName,
        easting: observer.easting,
        northing: observer.northing,
        altitude: observer.altitude,
      },
    },
  };
}

module.exports = {
  cffMatchesObserver,
  ensureObserverMissionScenarioAccess,
  ensureObserverMissionOwnership,
  ensureObserverScenarioAccess,
  getCffObserverId,
  getActiveObserverMappingForUser,
  isObserverUser,
  normalizeObserverCff,
  publicObserverMapping,
};
const { canAccessScenario } = require('./scenarioAccess');
