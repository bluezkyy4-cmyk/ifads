const RECORD_KIND_OBSERVATION = 'observation';
const FIRE_TYPE_REPEAT = 'ยิงซ้ำ';
const FIRE_TYPE_EFFECT = 'ยิงหาผล';
const FIRE_TYPE_EOM = 'จบภารกิจ';

function roundFromEntry(entry = {}) {
  return entry?.round || entry;
}

export function worksheetCorrectionRounds(entries = []) {
  return (Array.isArray(entries) ? entries : [])
    .map(roundFromEntry)
    .filter((round) => String(round?.corrections?.recordKind || 'combined').trim().toLowerCase() !== RECORD_KIND_OBSERVATION);
}

function normalizeFiringGunCount(value, fallback = 1) {
  const count = Number(value);
  return Number.isInteger(count) && count > 0 ? count : fallback;
}

export function resolveRepeatFireGunCount(
  entries = [],
  repeatIndex = 0,
  batteryGunCount = 4,
  initialFiringGunCount = 1,
) {
  const records = worksheetCorrectionRounds(entries);
  const normalizedBatteryCount = normalizeFiringGunCount(batteryGunCount, 4);
  for (let index = Math.min(Number(repeatIndex) - 1, records.length - 1); index >= 0; index -= 1) {
    const fireType = String(records[index]?.corrections?.fireType || '').trim();
    if (!fireType || fireType === FIRE_TYPE_EOM || fireType === FIRE_TYPE_REPEAT) continue;
    return fireType === FIRE_TYPE_EFFECT ? normalizedBatteryCount : 1;
  }
  return normalizeFiringGunCount(initialFiringGunCount, 1);
}

export function resolveRoundFiringGunCount(
  entries = [],
  recordIndex = 0,
  batteryGunCount = 4,
  initialFiringGunCount = 1,
) {
  const records = worksheetCorrectionRounds(entries);
  const normalizedBatteryCount = normalizeFiringGunCount(batteryGunCount, 4);
  const fireType = String(records[recordIndex]?.corrections?.fireType || '').trim();
  if (fireType === FIRE_TYPE_EFFECT) return normalizedBatteryCount;
  if (fireType === FIRE_TYPE_REPEAT) {
    return resolveRepeatFireGunCount(
      records,
      recordIndex,
      normalizedBatteryCount,
      initialFiringGunCount,
    );
  }
  return 1;
}
