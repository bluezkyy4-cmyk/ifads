export const FIRST_GUN_PLATOON = '1ST_PLT';
export const SECOND_GUN_PLATOON = '2ND_PLT';

export function defaultGunPlatoon(gunNumber, gunCount) {
  const count = Math.max(0, Number(gunCount) || 0);
  const gun = Math.max(1, Number(gunNumber) || 1);
  return gun <= Math.ceil(count / 2) ? FIRST_GUN_PLATOON : SECOND_GUN_PLATOON;
}

export function normalizeGunPlatoon(value, gunNumber, gunCount) {
  if (value === FIRST_GUN_PLATOON || value === SECOND_GUN_PLATOON) return value;
  return defaultGunPlatoon(gunNumber, gunCount);
}

export function gunMvvValue(value) {
  if (value === '' || value == null) return 0;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : 0;
}

export function gunMvvInputValue(value) {
  const numeric = gunMvvValue(value);
  return numeric === 0 ? '' : numeric;
}

export function getFiringUnitGunNumbers(unit = {}) {
  const source = Array.isArray(unit?.gunMvvs) ? unit.gunMvvs : [];
  const count = Math.max(0, Math.min(24, Number(unit?.gunCount) || source.length || 0));
  const configured = [...new Set(source
    .map((row, index) => Number(row && typeof row === 'object' ? row.gun : index + 1))
    .filter((gun) => Number.isInteger(gun) && gun > 0))]
    .sort((left, right) => left - right);
  if (configured.length === count && configured.length > 0) return configured;
  return Array.from({ length: count }, (_, index) => index + 1);
}

export function buildFiringUnitGunRows(count, existing = []) {
  const gunCount = Math.max(0, Math.min(24, Number(count) || 0));
  const byGun = new Map((Array.isArray(existing) ? existing : []).map((item, index) => [
    Number(item?.gun) || index + 1,
    item,
  ]));

  const configuredGunNumbers = [...byGun.keys()]
    .filter((gun) => Number.isInteger(gun) && gun > 0)
    .sort((left, right) => left - right);
  const gunNumbers = configuredGunNumbers.length === gunCount
    ? configuredGunNumbers
    : Array.from({ length: gunCount }, (_, index) => index + 1);

  return gunNumbers.map((gun, index) => {
    const source = byGun.get(gun) || {};
    const objectSource = source && typeof source === 'object' ? source : {};
    const sourceMvv = source && typeof source === 'object' ? source.mvv : source;
    return {
      gun,
      mvv: gunMvvInputValue(sourceMvv),
      rangeOffset: objectSource.rangeOffset ?? '',
      lateralOffset: objectSource.lateralOffset ?? '',
      platoon: normalizeGunPlatoon(objectSource.platoon, gun, gunCount),
    };
  });
}

export function serializeFiringUnitGunRows(rows = [], primaryGun = 1) {
  return (Array.isArray(rows) ? rows : []).map((row, index, source) => {
    const gun = Number(row?.gun) || index + 1;
    const isPrimary = gun === Number(primaryGun);
    return {
      gun,
      mvv: gunMvvValue(row?.mvv),
      rangeOffset: isPrimary || row?.rangeOffset === '' || row?.rangeOffset == null ? 0 : Number(row.rangeOffset),
      lateralOffset: isPrimary || row?.lateralOffset === '' || row?.lateralOffset == null ? 0 : Number(row.lateralOffset),
      platoon: normalizeGunPlatoon(row?.platoon, gun, source.length),
    };
  });
}

export function computeBatteryMvv(gunMvvs, gunCount = null) {
  const source = Array.isArray(gunMvvs) ? gunMvvs : [];
  const configuredCount = Math.max(0, Number(gunCount) || 0);
  const count = configuredCount || source.length;
  if (count === 0) return null;

  const byGun = new Map(source.map((item, index) => [
    Number(item?.gun) || index + 1,
    item,
  ]));
  const configuredGunNumbers = [...byGun.keys()]
    .filter((gun) => Number.isInteger(gun) && gun > 0)
    .sort((left, right) => left - right);
  const gunNumbers = configuredGunNumbers.length === count
    ? configuredGunNumbers
    : Array.from({ length: count }, (_, index) => index + 1);
  let total = 0;
  for (const gun of gunNumbers) {
    const sourceRow = byGun.get(gun);
    total += gunMvvValue(sourceRow && typeof sourceRow === 'object' ? sourceRow.mvv : sourceRow);
  }
  return total / count;
}

export function firingUnitGunMvvValues(unit) {
  const rows = buildFiringUnitGunRows(unit?.gunCount ?? unit?.gunMvvs?.length ?? 0, unit?.gunMvvs);
  return rows.map((row) => gunMvvValue(row.mvv));
}
