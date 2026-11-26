function normalizeGunNumber(value) {
  const gunNumber = Number(value);
  return Number.isInteger(gunNumber) && gunNumber > 0 ? gunNumber : null;
}

const { getFiringUnitGunNumbers } = require('./firingUnitPlatoons');

function validateGunNumberForUnit(value, unitOrGunCount) {
  const gunNumber = normalizeGunNumber(value);
  const allowedGunNumbers = unitOrGunCount && typeof unitOrGunCount === 'object'
    ? getFiringUnitGunNumbers(unitOrGunCount)
    : Array.from({ length: Math.max(0, Number(unitOrGunCount) || 0) }, (_, index) => index + 1);
  const maxGunNumber = allowedGunNumbers.length ? Math.max(...allowedGunNumbers) : 0;
  return {
    gunNumber,
    maxGunNumber,
    allowedGunNumbers,
    valid: Boolean(gunNumber && allowedGunNumbers.includes(gunNumber)),
  };
}

function canMoveGunUserMapping({ role, scenarioId, mapping }) {
  if (!mapping || !mapping.active) return true;
  if (role === 'ADMIN') return true;
  return String(mapping.scenarioId || '') === String(scenarioId || '');
}

function publicGunUser(user) {
  const mapping = user?.gunlineDeviceMappings?.[0] || null;
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    status: user.status,
    mapping: mapping && mapping.active ? {
      id: mapping.id,
      scenarioId: mapping.scenarioId,
      firingUnitId: mapping.firingUnitId,
      gunNumber: mapping.gunNumber,
      active: true,
      scenario: mapping.scenario || null,
      firingUnit: mapping.firingUnit || null,
    } : null,
  };
}

function publicGunAssignment(mapping) {
  if (!mapping || !mapping.active) return null;
  return {
    id: mapping.id,
    scenarioId: mapping.scenarioId,
    firingUnitId: mapping.firingUnitId,
    gunNumber: mapping.gunNumber,
    active: true,
    user: mapping.user ? {
      id: mapping.user.id,
      username: mapping.user.username,
      displayName: mapping.user.displayName,
      role: mapping.user.role,
      status: mapping.user.status,
    } : null,
  };
}

module.exports = {
  canMoveGunUserMapping,
  normalizeGunNumber,
  publicGunAssignment,
  publicGunUser,
  validateGunNumberForUnit,
};
