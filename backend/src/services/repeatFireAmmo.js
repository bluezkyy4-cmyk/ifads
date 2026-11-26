const RECORD_KIND_OBSERVATION = 'observation';
const FIRE_TYPE_REPEAT = 'ยิงซ้ำ';
const FIRE_TYPE_EFFECT = 'ยิงหาผล';
const FIRE_TYPE_EOM = 'จบภารกิจ';
const WORKSHEET_INITIAL_AMMO_CELL = 121;
const WORKSHEET_RECORD_START_CELL = 144;
const WORKSHEET_RECORD_STRIDE = 16;
const WORKSHEET_AMMO_COUNT_OFFSET = 14;

function correctionRounds(rounds = []) {
  return (Array.isArray(rounds) ? rounds : [])
    .filter((round) => String(round?.corrections?.recordKind || 'combined').trim().toLowerCase() !== RECORD_KIND_OBSERVATION)
    .sort((left, right) => Number(left?.roundSeq || 0) - Number(right?.roundSeq || 0));
}

function normalizeBatteryGunCount(value) {
  const count = Number(value);
  return Number.isInteger(count) && count > 0 ? count : 4;
}

function normalizeFiringGunCount(value, fallback = 1) {
  const count = Number(value);
  return Number.isInteger(count) && count > 0 ? count : fallback;
}

function resolveRepeatFireGunCount(
  rounds = [],
  repeatIndex = 0,
  batteryGunCount = 4,
  initialFiringGunCount = 1,
) {
  const records = correctionRounds(rounds);
  for (let index = Math.min(Number(repeatIndex) - 1, records.length - 1); index >= 0; index -= 1) {
    const fireType = String(records[index]?.corrections?.fireType || '').trim();
    if (!fireType || fireType === FIRE_TYPE_EOM) continue;
    if (fireType === FIRE_TYPE_REPEAT) continue;
    return fireType === FIRE_TYPE_EFFECT ? normalizeBatteryGunCount(batteryGunCount) : 1;
  }
  return normalizeFiringGunCount(initialFiringGunCount, 1);
}

function actualRoundAmmoCount(
  round,
  records,
  recordIndex,
  batteryGunCount = 4,
  initialFiringGunCount = 1,
) {
  const count = Number(round?.ammo?.count);
  const perGunCount = Number.isFinite(count) && count >= 0 ? count : 1;
  const fireType = String(round?.corrections?.fireType || '').trim();
  if (fireType === FIRE_TYPE_EFFECT) {
    return perGunCount * normalizeBatteryGunCount(batteryGunCount);
  }
  if (fireType === FIRE_TYPE_REPEAT) {
    return perGunCount * resolveRepeatFireGunCount(
      records,
      recordIndex,
      batteryGunCount,
      initialFiringGunCount,
    );
  }
  return perGunCount || 1;
}

function formatCircledNumber(value) {
  const count = Number(value);
  if (!Number.isInteger(count) || count < 1) return String(value ?? '');
  if (count <= 20) return String.fromCodePoint(0x245f + count);
  if (count <= 35) return String.fromCodePoint(0x3250 + (count - 20));
  if (count <= 50) return String.fromCodePoint(0x32b0 + (count - 35));
  return String(value);
}

function parseCircledNumber(value, fallback = 1) {
  const text = String(value ?? '').trim();
  if (text) {
    const codePoint = text.codePointAt(0);
    if (codePoint >= 0x2460 && codePoint <= 0x2473) return codePoint - 0x245f;
    if (codePoint >= 0x3251 && codePoint <= 0x325f) return codePoint - 0x3250 + 20;
    if (codePoint >= 0x32b1 && codePoint <= 0x32bf) return codePoint - 0x32b0 + 35;
  }
  const match = text.match(/\d+(?:\.\d+)?/);
  const parsed = match ? Number(match[0]) : NaN;
  return Number.isFinite(parsed) ? parsed : fallback;
}

function patchWorksheetRepeatFireAmmo(
  cellValues = {},
  rounds = [],
  batteryGunCount = 4,
  initialFiringGunCount = 1,
) {
  const records = correctionRounds(rounds).slice(0, 13);
  const nextCellValues = { ...(cellValues || {}) };
  let runningCount = parseCircledNumber(nextCellValues[WORKSHEET_INITIAL_AMMO_CELL], 1);

  records.forEach((round, index) => {
    if (String(round?.corrections?.fireType || '').trim() === FIRE_TYPE_EOM) return;
    runningCount += actualRoundAmmoCount(
      round,
      records,
      index,
      batteryGunCount,
      initialFiringGunCount,
    );
    const countCell = WORKSHEET_RECORD_START_CELL + (index * WORKSHEET_RECORD_STRIDE) + WORKSHEET_AMMO_COUNT_OFFSET;
    nextCellValues[countCell] = formatCircledNumber(runningCount);
  });

  return nextCellValues;
}

module.exports = {
  actualRoundAmmoCount,
  correctionRounds,
  patchWorksheetRepeatFireAmmo,
  resolveRepeatFireGunCount,
};
