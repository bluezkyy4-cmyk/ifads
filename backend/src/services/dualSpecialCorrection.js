function firingUnitGunRoster(unit = {}) {
  const saved = Array.isArray(unit?.gunMvvs) ? unit.gunMvvs : [];
  const count = Math.max(0, Number(unit?.gunCount) || saved.length || 0);
  const savedNumbers = [...new Set(saved.map((row, index) => Number(row?.gun) || index + 1))]
    .filter((gun) => Number.isInteger(gun) && gun > 0);
  return (savedNumbers.length === count
    ? savedNumbers
    : Array.from({ length: count }, (_, index) => index + 1))
    .sort((left, right) => left - right);
}

function assertDualSpecialGunRoster(unit, gunResults = []) {
  const expected = firingUnitGunRoster(unit);
  const actual = [...new Set((Array.isArray(gunResults) ? gunResults : [])
    .map((row) => Number(row?.gunNumber || row?.gun))
    .filter((gun) => Number.isInteger(gun) && gun > 0))]
    .sort((left, right) => left - right);
  if (!expected.length || expected.length !== actual.length
    || expected.some((gun, index) => gun !== actual[index])) {
    const expectedLabel = expected.length ? expected.map((gun) => `#${gun}`).join(', ') : 'ไม่มี roster';
    const actualLabel = actual.length ? actual.map((gun) => `#${gun}`).join(', ') : 'ไม่มีผลคำนวณ';
    throw Object.assign(new Error(
      `ผล Special Correction ไม่ครบตาม gun roster ของ ${unit?.callSign || unit?.unitName || unit?.id || 'Unit'}: ต้องมี ${expectedLabel} แต่ได้รับ ${actualLabel}`
    ), {
      status: 409,
      code: 'DUAL_SPECIAL_CORRECTION_GUN_ROSTER_MISMATCH',
    });
  }
  return actual;
}

function validateDualSpecialPairMembers(members = []) {
  const rows = Array.isArray(members) ? members : [];
  if (rows.length !== 2) return { valid: false, code: 'DUAL_SPECIAL_CORRECTION_TWO_MEMBERS_REQUIRED' };
  const sides = new Set(rows.map((member) => String(member?.workspaceSide || member?.side || '').toUpperCase()));
  if (sides.size !== 2 || !sides.has('LEFT') || !sides.has('RIGHT')) {
    return { valid: false, code: 'DUAL_SPECIAL_CORRECTION_SIDE_REQUIRED' };
  }
  if (new Set(rows.map((member) => String(member?.firingUnitId || ''))).size !== 2) {
    return { valid: false, code: 'DUAL_SPECIAL_CORRECTION_DISTINCT_UNITS_REQUIRED' };
  }
  if (new Set(rows.map((member) => String(member?.firingPointId || ''))).size !== 2) {
    return { valid: false, code: 'DUAL_SPECIAL_CORRECTION_DISTINCT_POINTS_REQUIRED' };
  }
  return { valid: true, code: '' };
}

module.exports = {
  assertDualSpecialGunRoster,
  firingUnitGunRoster,
  validateDualSpecialPairMembers,
};
