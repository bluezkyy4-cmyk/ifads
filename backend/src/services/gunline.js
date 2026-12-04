const { buildCorrectionShotEntries } = require('./missionRoundBatch');
const { MASS_FIRE_RECORD_ROWS_KEY } = require('./massFire');

function firstPresent(...values) {
  for (const value of values) {
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return null;
}

function numberOrNull(value) {
  if (value === undefined || value === null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function integerOrNull(value) {
  if (value === undefined || value === null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? Math.floor(n) : null;
}

function textOrNull(value) {
  if (value === undefined || value === null) return null;
  const text = String(value).trim();
  return text ? text : null;
}

const GUNLINE_RECORD_START_CELL = 144;
const GUNLINE_RECORD_STRIDE = 16;
const GUNLINE_RECORD_LIMIT = 13;
const GUNLINE_INITIAL_RECORD_CELLS = {
  range: 87,
  chtDf: 89,
  qe: 91,
  projectile: 96,
  fuze: 102,
  fuzeSetting: 104,
  df: 106,
  count: 121,
};
const GUNLINE_RECORD_KIND_OBSERVATION = 'observation';
const GUNLINE_RECORD_KIND_CORRECTION = 'correction';
const GUNLINE_RECORD_KIND_COMBINED = 'combined';
const INITIAL_FIRE_ORDER_EVIDENCE_VERSION = 1;
const INITIAL_FIRE_ORDER_SOURCES = new Set([
  'FIRE_ORDER_SNAPSHOT',
  'SPECIAL_CORRECTION_SNAPSHOT',
]);

function sameId(left, right) {
  return Boolean(left && right && String(left) === String(right));
}

function formatCircledNumber(value) {
  const count = Number(value);
  if (!Number.isInteger(count) || count < 1) return textOrNull(value) || null;
  if (count <= 20) return String.fromCodePoint(0x245f + count);
  if (count <= 35) return String.fromCodePoint(0x3250 + (count - 20));
  if (count <= 50) return String.fromCodePoint(0x32b0 + (count - 35));
  return String(value);
}

function parseRoundCount(value, fallback = 1) {
  const text = String(value || '').trim();
  if (text.length === 1) {
    const codePoint = text.codePointAt(0);
    if (codePoint >= 0x2460 && codePoint <= 0x2473) return codePoint - 0x245f;
    if (codePoint >= 0x3251 && codePoint <= 0x325f) return codePoint - 0x3250 + 20;
    if (codePoint >= 0x32b1 && codePoint <= 0x32bf) return codePoint - 0x32b0 + 35;
  }
  const match = String(value || '').match(/\d+(?:\.\d+)?/);
  if (!match) return fallback;
  const parsed = Number(match[0]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function formatWarningOrderBadge(value) {
  const normalized = String(value || '').trim().toUpperCase();
  if (normalized === 'ADJUST FIRE' || normalized.includes('ADJUST')) return 'ปย.';
  if (normalized === 'FIRE FOR EFFECT' || normalized.includes('FIRE FOR EFFECT')) return 'ยผ.';
  if (normalized === 'SUPPRESSION') return 'ยข.';
  if (normalized === 'IMMEDIATE SUPPRESSION') return 'ยฉ.';
  if (normalized === 'IMMEDIATE SMOKE') return 'คฉ.';
  if (normalized === 'FINAL PROTECTIVE FIRES') return 'FPF';
  return textOrNull(value) || '-';
}

function formatWarningOrderFullLabel(value) {
  const normalized = String(value || '').trim().toUpperCase();
  if (normalized === 'ADJUST FIRE' || normalized.includes('ADJUST')) return 'ปรับการยิง';
  if (normalized === 'FIRE FOR EFFECT' || normalized.includes('FIRE FOR EFFECT')) return 'ยิงหาผล';
  if (normalized === 'SUPPRESSION') return 'ยิงข่ม';
  if (normalized === 'IMMEDIATE SUPPRESSION') return 'ยิงข่มฉับพลัน';
  if (normalized === 'IMMEDIATE SMOKE') return 'ควันฉับพลัน';
  if (normalized === 'FINAL PROTECTIVE FIRES') return 'แนวยิงป้องกันขั้นสุดท้าย';
  return textOrNull(value) || '-';
}

function isAdjustFireWarningOrder(value) {
  return String(value || '').trim().toUpperCase() === 'ADJUST FIRE';
}

function formatProjectileThai(value) {
  const normalized = String(value || '').trim().toUpperCase();
  if (!normalized) return null;
  if (normalized === 'HE') return 'รบ.';
  if (normalized === 'WP') return 'คข.';
  if (normalized === 'ILLUM') return 'สส.';
  if (normalized === 'SMOKE') return 'ควัน';
  return String(value).trim();
}

function formatFuzeThai(value) {
  const normalized = String(value || '').trim().toUpperCase();
  if (!normalized) return null;
  if (normalized === 'Q' || normalized === 'QUICK') return 'ช.ไว';
  if (normalized === 'TI' || normalized === 'TIME' || normalized === 'MTSQ') return 'ช.เวลา';
  if (normalized === 'VT' || normalized === 'PROX') return 'ช.วีที';
  return String(value).trim();
}

function normalizeFireOrderLot(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  const upper = text.toUpperCase();
  const thaiMatch = text.match(/งวดงาน\s*([กขค])|^([กขค])$/);
  if (thaiMatch) return thaiMatch[1] || thaiMatch[2];
  const lotMatch = upper.match(/\bLOT\s*([A-Z0-9กขค]+)\b/);
  if (lotMatch) return lotMatch[1];
  return text;
}

function formatChargeShort(value) {
  const text = String(value || '').trim();
  if (!text) return null;
  const match = text.match(/(?:CHG|บจ\.?|CHARGE)\s*([0-9A-Zกขค]+)/i);
  if (match) return match[1];
  const numberMatch = text.match(/\d+/);
  return numberMatch ? numberMatch[0] : text;
}

function formatTof(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return n.toFixed(1).replace(/\.0$/, '');
}

function buildAdjustEffect({ fireOrder, firingUnit }) {
  if (!isAdjustFireWarningOrder(fireOrder?.warningOrder)) return null;
  const count = buildRoundsToFireLabel(fireOrder);
  const unit = formatUnitToFireDisplay(fireOrder.unitToFire, firingUnit);
  return [unit, count].filter(Boolean).join(' ');
}

function parseAdjustingGunNumber(value) {
  const text = String(value || '').trim().toUpperCase();
  const match = text.match(/#\s*(\d+)|GUN[_\s-]*(\d+)|ปืน\s*(\d+)|หมู่\s*(\d+)/);
  const parsed = Number(match?.[1] || match?.[2] || match?.[3] || match?.[4]);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function formatAdjustingElementLabel(value) {
  const gunNumber = parseAdjustingGunNumber(value);
  if (gunNumber) return `#${gunNumber}`;
  return textOrNull(value);
}

function formatUnitToFireForGunline({ fireOrder, firingUnit, warningOrder }) {
  const unit = formatUnitToFireDisplay(fireOrder?.unitToFire, firingUnit);
  if (!isAdjustFireWarningOrder(warningOrder)) return unit;
  const adjustingElement = formatAdjustingElementLabel(fireOrder?.adjustingElement);
  return [unit, adjustingElement].filter(Boolean).join(' ');
}

function formatFiringUnitShortName(firingUnit) {
  const raw = textOrNull(firingUnit?.unitName)
    || textOrNull(firingUnit?.shortName)
    || textOrNull(firingUnit?.callSign);
  if (!raw) return null;
  return raw
    .replace(/^ร้อย\.ป\./, 'ร้อย.')
    .replace(/^ร้อยป\./, 'ร้อย.')
    .replace(/^ร้อย\s*ป\./, 'ร้อย.');
}

function formatUnitToFireDisplay(unitToFire, firingUnit) {
  const value = normalizeUnitToFire(unitToFire);
  if (value === 'BATTERY' || !value) return formatFiringUnitShortName(firingUnit) || textOrNull(unitToFire);
  if (value === '1ST_PLT') return 'มว.1';
  if (value === '2ND_PLT') return 'มว.2';
  if (value === 'LEFT') return 'ซ้าย';
  if (value === 'RIGHT') return 'ขวา';
  if (value === 'CENTER') return 'กลาง';
  if (value.startsWith('#')) return value;
  return textOrNull(unitToFire) || formatFiringUnitShortName(firingUnit);
}

function getFireOrderRoundsPerGun(fireOrder = {}, warningOrder = null) {
  return Math.max(1, Math.floor(parseRoundCount(
    isAdjustFireWarningOrder(warningOrder)
      ? firstPresent(fireOrder.adjustRounds, fireOrder.adjRounds)
      : firstPresent(fireOrder.methodOfFireEffect, fireOrder.methodOfFFE),
    1,
  )));
}

function buildRoundsToFireLabel(fireOrder = {}, warningOrder = null) {
  return formatCircledNumber(getFireOrderRoundsPerGun(fireOrder, warningOrder));
}

function normalizeUnitToFire(value) {
  const raw = String(value || '').trim().toUpperCase().replace(/\s+/g, '_');
  if (!raw) return '';
  if (raw === 'BTRY' || raw === 'BATTERY') return 'BATTERY';
  if (raw === 'PLATOON' || raw === '1ST_PLT' || raw === '1ST_PLATOON' || raw === '1_PLT' || raw === 'PLT_1') return '1ST_PLT';
  if (raw === '2ND_PLT' || raw === '2ND_PLATOON' || raw === '2_PLT' || raw === 'PLT_2') return '2ND_PLT';
  if (raw === 'CENTRE') return 'CENTER';
  return raw.replace(/^GUN_?/, '#');
}

function getGunNumbersForUnitToFire(unitToFire, unitOrGunCount = 4) {
  const all = getFiringUnitGunNumbers(unitOrGunCount);
  const count = all.length || 1;
  const value = normalizeUnitToFire(unitToFire);
  const single = String(value).match(/^#(\d+)$/);
  if (single) {
    const gun = Number(single[1]);
    return gun >= 1 && gun <= count ? [gun] : [];
  }
  if (value === 'BATTERY') return all;
  if (value === '1ST_PLT' && unitOrGunCount && typeof unitOrGunCount === 'object') {
    const rows = Array.isArray(unitOrGunCount.gunMvvs) ? unitOrGunCount.gunMvvs : [];
    const configured = rows.filter((row) => row?.platoon === '1ST_PLT').map((row) => Number(row.gun)).filter((gun) => all.includes(gun));
    if (configured.length) return configured;
  }
  if (value === '2ND_PLT' && unitOrGunCount && typeof unitOrGunCount === 'object') {
    const rows = Array.isArray(unitOrGunCount.gunMvvs) ? unitOrGunCount.gunMvvs : [];
    const configured = rows.filter((row) => row?.platoon === '2ND_PLT').map((row) => Number(row.gun)).filter((gun) => all.includes(gun));
    if (configured.length) return configured;
  }
  if (value === '1ST_PLT' || value === 'LEFT') return all.slice(0, Math.ceil(count / 2));
  if (value === '2ND_PLT' || value === 'RIGHT') return all.slice(Math.ceil(count / 2));
  if (value === 'CENTER') {
    if (count <= 2) return all;
    const mid = Math.ceil(count / 2);
    return [mid, Math.min(count, mid + 1)].filter((gun, index, arr) => arr.indexOf(gun) === index);
  }
  return all;
}

function getFiringUnitGunNumbers(unitOrGunCount = 4) {
  if (unitOrGunCount && typeof unitOrGunCount === 'object') {
    const { getFiringUnitGunNumbers: configuredGunNumbers } = require('./firingUnitPlatoons');
    const configured = configuredGunNumbers(unitOrGunCount);
    if (configured.length) return configured;
  }
  const count = Math.max(1, Math.min(24, Math.floor(Number(unitOrGunCount) || 4)));
  return Array.from({ length: count }, (_, index) => index + 1);
}

function getFireOrderFiringPointId(fireOrder = {}) {
  if (String(fireOrder?.massFire?.role || '').trim().toUpperCase() === 'MEMBER') {
    const viewFiringUnitId = textOrNull(fireOrder?.massFire?.viewFiringUnitId);
    const member = (Array.isArray(fireOrder?.massFire?.members) ? fireOrder.massFire.members : [])
      .find((item) => textOrNull(item?.firingUnitId) === viewFiringUnitId);
    return textOrNull(member?.firingPointId);
  }
  return firstPresent(
    fireOrder?.computationSnapshot?.controls?.firingPointId,
    fireOrder?.computationSetup?.firingPointId,
    fireOrder?.controls?.firingPointId,
    fireOrder?.firingPointId,
  );
}

function getFireOrderFiringUnitId(fireOrder = {}) {
  if (String(fireOrder?.massFire?.role || '').trim().toUpperCase() === 'MEMBER') {
    const viewFiringUnitId = textOrNull(fireOrder?.massFire?.viewFiringUnitId);
    const firingPointId = textOrNull(getFireOrderFiringPointId(fireOrder));
    const member = (Array.isArray(fireOrder?.massFire?.members) ? fireOrder.massFire.members : [])
      .find((item) => (
        textOrNull(item?.firingUnitId) === viewFiringUnitId
        && textOrNull(item?.firingPointId) === firingPointId
      ));
    return member ? viewFiringUnitId : null;
  }
  return firstPresent(
    fireOrder?.firingUnitId,
    fireOrder?.computationSnapshot?.controls?.selectedFiringUnitId,
    fireOrder?.computationSnapshot?.controls?.firingUnitId,
    fireOrder?.computationSetup?.selectedFiringUnitId,
    fireOrder?.computationSetup?.firingUnitId,
    fireOrder?.controls?.selectedFiringUnitId,
  );
}

function getFiringSheetContextKey(fireOrder = {}) {
  const firingPointId = textOrNull(getFireOrderFiringPointId(fireOrder));
  const firingUnitId = textOrNull(getFireOrderFiringUnitId(fireOrder));
  const groupId = textOrNull(fireOrder?.massFire?.groupId);
  const role = String(fireOrder?.massFire?.role || '').trim().toUpperCase();
  if (role === 'HIGHER' && groupId) return `mass-higher:${groupId}`;
  if (!firingPointId || !firingUnitId) return null;
  if (role === 'MEMBER' && groupId) {
    return `mass-member:${groupId}:${firingUnitId}:${firingPointId}`;
  }
  const specialBatchId = textOrNull(fireOrder?.specialCorrection?.batchId);
  const executionId = textOrNull(fireOrder?.executionId);
  if (specialBatchId) {
    const gunKey = textOrNull(
      fireOrder?.specialCorrection?.gunNumber || fireOrder?.gunNumber,
    ) || 'all';
    const baseKey = `special:${specialBatchId}:${firingUnitId}:${firingPointId}:${gunKey}`;
    return executionId ? `${baseKey}:execution:${executionId}` : baseKey;
  }
  const baseKey = `normal:${firingUnitId}:${firingPointId}`;
  return executionId ? `${baseKey}:execution:${executionId}` : baseKey;
}

function getSpecialCorrectionRow(fireOrder = {}, gunNumber) {
  const snapshot = fireOrder?.computationSnapshot?.specialCorrectionFireData
    || fireOrder?.specialCorrectionFireData
    || null;
  const rows = Array.isArray(snapshot?.rows) ? snapshot.rows : [];
  return rows.find((row) => Number(row?.gun ?? row?.gunNumber) === Number(gunNumber)) || null;
}

function getWorksheetTimeOfFlight({ values, mission }) {
  const tableReadings = values?.tableReadings || {};
  const issuedFReadings = tableReadings.F || {};
  const missionTableReadings = mission?.computedData?.tableReadings || {};
  return formatTof(firstPresent(
    issuedFReadings.tof,
    missionTableReadings.tof,
    issuedFReadings.tof_sec,
    tableReadings.tof,
    issuedFReadings.toc_sec,
  ));
}

function worksheetCellText(cellValues, cell) {
  if (!cellValues || typeof cellValues !== 'object') return null;
  return textOrNull(cellValues[cell]) || textOrNull(cellValues[String(cell)]);
}

function parseGunlineAmmoType(value) {
  const parts = String(value || '').split('/').map((part) => part.trim()).filter(Boolean);
  return {
    shell: parts[0] || null,
    fuze: parts.length > 1 ? parts.slice(1).join('/') : null,
  };
}

function getGunlineRoundRecordKind(round = {}) {
  const raw = String(round?.recordKind || round?.corrections?.recordKind || '').trim();
  if (
    raw === GUNLINE_RECORD_KIND_OBSERVATION
    || raw === GUNLINE_RECORD_KIND_CORRECTION
    || raw === GUNLINE_RECORD_KIND_COMBINED
  ) {
    return raw;
  }
  return GUNLINE_RECORD_KIND_COMBINED;
}

function isGunlineCorrectionRound(round = {}) {
  return getGunlineRoundRecordKind(round) !== GUNLINE_RECORD_KIND_OBSERVATION;
}

function normalizeGunlineRecordRounds(rounds = []) {
  return (Array.isArray(rounds) ? rounds : [])
    .filter(isGunlineCorrectionRound)
    .sort((left, right) => Number(left?.roundSeq || 0) - Number(right?.roundSeq || 0));
}

function formatMissionRoundCount(round) {
  if (!round) return null;
  const count = firstPresent(round?.ammo?.count, round?.count);
  return count === 0 || count === '0' ? '0' : formatCircledNumber(count);
}

function getMissionRoundFireType(round) {
  return textOrNull(round?.corrections?.fireType) || null;
}

function normalizeGunlineShotNumber(value, fallback = 1) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(1, Math.floor(parsed));
}

function getGunlineShotStatuses(commandData = {}) {
  const statuses = commandData?.shotStatuses;
  if (!statuses || typeof statuses !== 'object' || Array.isArray(statuses)) return {};
  return statuses;
}

function getGunlineShotStatus(command, shotNumber = 1) {
  const commandData = command?.commandData || {};
  const key = String(normalizeGunlineShotNumber(shotNumber));
  const statuses = getGunlineShotStatuses(commandData);
  const hasShotStatuses = Object.keys(statuses).length > 0;
  const shotStatus = statuses?.[key]?.status;
  if (hasShotStatuses) return String(shotStatus || 'NOT_READY').toUpperCase();
  return String(shotStatus || command?.status || 'NOT_READY').toUpperCase();
}

function validateGunlineActiveFiringPoint(mapping, command) {
  const activeFiringPointId = textOrNull(mapping?.firingUnit?.activeFiringPointId);
  if (!activeFiringPointId) {
    return {
      allowed: false,
      code: 'GUNLINE_ACTIVE_FP_REQUIRED',
      error: 'รอ FDO ACTIVE FP',
      activeFiringPointId: null,
    };
  }
  const commandFiringPointId = textOrNull(command?.firingPointId || command?.commandData?.firingPointId);
  if (!sameId(commandFiringPointId, activeFiringPointId)) {
    return {
      allowed: false,
      code: 'GUNLINE_ACTIVE_FP_MISMATCH',
      error: 'FDO เปลี่ยน Active FP แล้ว',
      activeFiringPointId,
    };
  }
  return {
    allowed: true,
    code: null,
    error: null,
    activeFiringPointId,
  };
}

function getGunlineRequiredRounds(command, shotNumber = 1) {
  const commandData = command?.commandData || command || {};
  const recordRow = getGunlineRecordRowForShot(commandData, shotNumber);
  return Math.max(1, Math.floor(parseRoundCount(firstPresent(
    recordRow?.count,
    commandData?.worksheetDetails?.roundsToFireLabel,
    commandData?.method,
  ), 1)));
}

function getGunlineRecordShotSpan(recordRow = null, fallbackShotNumber = 1) {
  const raw = recordRow?.shotSpan;
  const start = normalizeGunlineShotNumber(raw?.start ?? recordRow?.shotNumber, fallbackShotNumber);
  const count = Math.max(1, integerOrNull(raw?.count) || Math.floor(parseRoundCount(recordRow?.count, 1)));
  const storedEnd = integerOrNull(raw?.end);
  const end = storedEnd != null && storedEnd >= start ? storedEnd : start + count - 1;
  return { start, end, count: end - start + 1 };
}

function getGunlineShotProgress(command, shotNumber = 1) {
  const commandData = command?.commandData || {};
  const requestedShot = normalizeGunlineShotNumber(shotNumber);
  const recordRow = getGunlineRecordRowForShot(commandData, requestedShot);
  const shotSpan = getGunlineRecordShotSpan(recordRow, requestedShot);
  const statuses = getGunlineShotStatuses(commandData);
  const spanStatusKeys = Object.keys(statuses).filter((key) => {
    const value = Number(key);
    return value >= shotSpan.start && value <= shotSpan.end;
  });
  const requestedEntry = statuses[String(requestedShot)] || {};
  const hasActualShotState = (shotSpan.count === 1 && spanStatusKeys.length > 0)
    || spanStatusKeys.length > 1
    || requestedEntry.groupStartShot != null
    || requestedEntry.groupEndShot != null;
  const shotNumbers = Array.from({ length: shotSpan.count }, (_, index) => shotSpan.start + index);
  const completedRounds = hasActualShotState
    ? shotNumbers.filter((value) => String(statuses[String(value)]?.status || '').toUpperCase() === 'FIRED').length
    : Math.min(shotSpan.count, Math.max(0, integerOrNull(requestedEntry.completedRounds)
      ?? (getGunlineShotStatus(command, requestedShot) === 'FIRED' ? shotSpan.count : 0)));
  const currentShotNumber = completedRounds >= shotSpan.count
    ? shotSpan.end
    : shotNumbers.find((value) => (
        String(statuses[String(value)]?.status || '').toUpperCase() !== 'FIRED'
      )) || shotSpan.end;
  const status = String(
    statuses[String(currentShotNumber)]?.status
      || (hasActualShotState ? 'NOT_READY' : getGunlineShotStatus(command, requestedShot)),
  ).toUpperCase();
  return {
    status,
    requiredRounds: shotSpan.count,
    completedRounds,
    remainingRounds: Math.max(0, shotSpan.count - completedRounds),
    nextRound: Math.min(shotSpan.count, completedRounds + 1),
    currentShotNumber,
    groupStartShot: shotSpan.start,
    groupEndShot: shotSpan.end,
    groupShotCount: shotSpan.count,
  };
}

function withGunlineShotStatus(commandData = {}, shotNumber = 1, status = 'NOT_READY', at = new Date(), options = {}) {
  const key = String(normalizeGunlineShotNumber(shotNumber));
  const normalizedStatus = String(status || 'NOT_READY').toUpperCase();
  const nowIso = at instanceof Date ? at.toISOString() : new Date(at).toISOString();
  const prevStatuses = getGunlineShotStatuses(commandData);
  const prev = prevStatuses[key] || {};
  const next = {
    ...prev,
    status: normalizedStatus,
    updatedAt: nowIso,
  };
  const requiredRounds = Math.max(1, integerOrNull(options.requiredRounds)
    || integerOrNull(prev.requiredRounds)
    || getGunlineRequiredRounds({ commandData }, shotNumber));
  const prevCompletedRounds = Math.min(requiredRounds, Math.max(0, Math.floor(
    integerOrNull(prev.completedRounds) == null
      ? String(prev.status || '').toUpperCase() === 'FIRED' ? requiredRounds : 0
      : integerOrNull(prev.completedRounds),
  )));
  next.requiredRounds = requiredRounds;
  next.completedRounds = options.resetProgress
    ? 0
    : Math.min(requiredRounds, Math.max(0, Math.floor(
      integerOrNull(options.completedRounds) == null ? prevCompletedRounds : integerOrNull(options.completedRounds),
    )));

  if (normalizedStatus === 'READY') {
    next.receivedAt = prev.receivedAt || nowIso;
    next.readyAt = nowIso;
    next.firedAt = null;
  } else if (normalizedStatus === 'FIRED') {
    next.receivedAt = prev.receivedAt || nowIso;
    next.readyAt = prev.readyAt || nowIso;
    next.firedAt = nowIso;
    next.lastFiredAt = nowIso;
    next.completedRounds = requiredRounds;
  } else if (normalizedStatus === 'RECEIVED') {
    next.receivedAt = prev.receivedAt || nowIso;
    next.readyAt = prev.readyAt || null;
    next.firedAt = prev.firedAt || null;
  } else {
    next.receivedAt = prev.receivedAt || nowIso;
    next.readyAt = null;
    next.firedAt = null;
  }

  return {
    ...commandData,
    shotStatuses: {
      ...prevStatuses,
      [key]: next,
    },
  };
}

function advanceGunlineShotFire(command, shotNumber = 1, at = new Date()) {
  const commandData = command?.commandData || {};
  const progress = getGunlineShotProgress(command, shotNumber);
  const requestedShotNumber = normalizeGunlineShotNumber(shotNumber);
  const firedAt = at instanceof Date ? at.toISOString() : new Date(at).toISOString();
  if (requestedShotNumber !== progress.currentShotNumber) {
    throw new Error(`Gunline shot ${progress.currentShotNumber} must be completed first`);
  }

  // A grouped evidence row still shares one immutable firing solution, but
  // every physical shot requires its own READY -> FIRE cycle.
  let nextCommandData = withGunlineShotStatus(
    commandData,
    requestedShotNumber,
    'FIRED',
    at,
    { requiredRounds: 1, completedRounds: 1 },
  );
  nextCommandData.shotStatuses[String(requestedShotNumber)] = {
    ...nextCommandData.shotStatuses[String(requestedShotNumber)],
    groupStartShot: progress.groupStartShot,
    groupEndShot: progress.groupEndShot,
    groupShotCount: progress.groupShotCount,
    lastFiredAt: firedAt,
  };

  const groupShotNumbers = Array.from(
    { length: progress.groupShotCount },
    (_, index) => progress.groupStartShot + index,
  );
  const completedRounds = groupShotNumbers.filter((actualShotNumber) => (
    String(nextCommandData.shotStatuses?.[String(actualShotNumber)]?.status || '').toUpperCase() === 'FIRED'
  )).length;
  const nextPendingShotNumber = groupShotNumbers.find((actualShotNumber) => (
    String(nextCommandData.shotStatuses?.[String(actualShotNumber)]?.status || '').toUpperCase() !== 'FIRED'
  ));
  const final = nextPendingShotNumber == null;
  const currentShotNumber = final ? progress.groupEndShot : nextPendingShotNumber;
  if (!final) {
    nextCommandData = withGunlineShotStatus(
      nextCommandData,
      currentShotNumber,
      'NOT_READY',
      at,
      { requiredRounds: 1, completedRounds: 0 },
    );
    nextCommandData.shotStatuses[String(currentShotNumber)] = {
      ...nextCommandData.shotStatuses[String(currentShotNumber)],
      groupStartShot: progress.groupStartShot,
      groupEndShot: progress.groupEndShot,
      groupShotCount: progress.groupShotCount,
    };
  }

  return {
    commandData: nextCommandData,
    status: final ? 'FIRED' : 'NOT_READY',
    requiredRounds: progress.requiredRounds,
    completedRounds,
    remainingRounds: Math.max(0, progress.requiredRounds - completedRounds),
    final,
    firedShotNumbers: [requestedShotNumber],
    requestedShotNumber,
    currentShotNumber,
    groupStartShot: progress.groupStartShot,
    groupEndShot: progress.groupEndShot,
    groupShotCount: progress.groupShotCount,
  };
}

function getGunlineRecordRowForShot(commandData = {}, shotNumber = 1) {
  const rows = Array.isArray(commandData?.recordRows) ? commandData.recordRows : [];
  const normalizedShot = normalizeGunlineShotNumber(shotNumber);
  const projectedRow = rows.find((row) => {
    const span = getGunlineRecordShotSpan(row, row?.shotNumber || normalizedShot);
    return normalizedShot >= span.start && normalizedShot <= span.end;
  });
  if (projectedRow) return projectedRow;

  // Mass Fire member sheets are projected from canonical rounds at read time.
  // A dispatch can therefore already be persisted on the command while the
  // worksheet's stored recordRows still contains only the initial row. Treat
  // the immutable dispatch record as the canonical fallback for that shot.
  return Object.values(commandData?.gunEvidenceRows || {})
    .map((evidence) => evidence?.record || null)
    .find((record) => {
      if (!record) return false;
      const span = getGunlineRecordShotSpan(record, record?.shotNumber || normalizedShot);
      return normalizedShot >= span.start && normalizedShot <= span.end;
    }) || null;
}

function withGunlineEvidenceRecord(commandData = {}, evidenceEntry = {}) {
  const record = evidenceEntry?.record;
  if (!record) return commandData;
  const rows = Array.isArray(commandData?.recordRows) ? commandData.recordRows : [];
  const roundId = textOrNull(record.roundId);
  const evidenceRow = {
    ...record,
    dispatchId: evidenceEntry.dispatchId || null,
    dispatchVersion: evidenceEntry.version || 1,
    dispatchSignature: evidenceEntry.sourceSignature || null,
    dispatchedAt: evidenceEntry.sentAt || null,
  };
  const existingIndex = roundId
    ? rows.findIndex((row) => String(row?.roundId || '') === roundId)
    : -1;
  const nextRows = existingIndex >= 0
    ? rows.map((row, index) => (index === existingIndex ? evidenceRow : row))
    : [...rows, evidenceRow];
  nextRows.sort((left, right) => {
    const leftSpan = getGunlineRecordShotSpan(left, left?.shotNumber || 1);
    const rightSpan = getGunlineRecordShotSpan(right, right?.shotNumber || 1);
    return leftSpan.start - rightSpan.start;
  });
  return { ...commandData, recordRows: nextRows };
}

function isFireForEffectRecordType(value) {
  const normalized = String(value || '').trim().toUpperCase();
  return normalized === 'ยิงหาผล'
    || normalized === 'ยผ.'
    || normalized === 'ยผ'
    || normalized === 'FIRE FOR EFFECT'
    || normalized === 'FFE';
}

function initialEvidenceError(missingFields = []) {
  const normalized = [...new Set(missingFields.filter(Boolean))];
  const error = new Error(`Initial Fire Order ข้อมูลไม่ครบ: ${normalized.join(', ')}`);
  error.status = 400;
  error.code = 'INITIAL_FIRE_ORDER_EVIDENCE_INCOMPLETE';
  error.details = { missingFields: normalized };
  return error;
}

function normalizeEvidenceDate(value) {
  const text = textOrNull(value);
  if (!text) return null;
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function resolveInitialRoundsPerGun(commandData = {}) {
  const direct = integerOrNull(commandData.roundsPerGun);
  if (direct != null && direct > 0) return direct;
  const directFireForEffect = isFireForEffectRecordType(commandData.warningOrder);
  return Math.max(1, Math.floor(parseRoundCount(firstPresent(
    directFireForEffect ? commandData.method : null,
    commandData?.worksheetDetails?.roundsToFireLabel,
    commandData.method,
  ), 1)));
}

function buildInitialFireOrderEvidence(commandOrData = {}) {
  const commandData = commandOrData.commandData || commandOrData || {};
  const stored = commandData.initialEvidence || null;
  const source = textOrNull(firstPresent(stored?.source, commandData.source));
  const missionId = textOrNull(firstPresent(stored?.missionId, commandData.missionId, commandOrData.missionId));
  const firingUnitId = textOrNull(firstPresent(
    stored?.firingUnitId,
    commandData.firingUnitId,
    commandOrData.firingUnitId,
  ));
  const firingPointId = textOrNull(firstPresent(
    stored?.firingPointId,
    commandData.firingPointId,
    commandOrData.firingPointId,
  ));
  const gunNumber = integerOrNull(firstPresent(
    stored?.gunNumber,
    commandData.gunNumber,
    commandOrData.gunNumber,
  ));
  const issuedAt = normalizeEvidenceDate(firstPresent(stored?.issuedAt, commandData.issuedAt));
  const roundsPerGun = integerOrNull(stored?.shotSpan?.count)
    || resolveInitialRoundsPerGun(commandData);
  const df = numberOrNull(firstPresent(
    stored?.fireData?.df,
    stored?.df,
    commandData.df,
    commandOrData.df,
  ));
  const qe = numberOrNull(firstPresent(
    stored?.fireData?.qe,
    stored?.qe,
    commandData.qe,
    commandOrData.qe,
  ));
  const missingFields = [];
  if (!INITIAL_FIRE_ORDER_SOURCES.has(String(source || '').toUpperCase())) missingFields.push('source');
  if (!missionId) missingFields.push('missionId');
  if (!firingUnitId) missingFields.push('firingUnitId');
  if (!firingPointId) missingFields.push('firingPointId');
  if (!Number.isInteger(gunNumber) || gunNumber < 1) missingFields.push('gunNumber');
  if (!issuedAt) missingFields.push('issuedAt');
  if (!Number.isInteger(roundsPerGun) || roundsPerGun < 1) missingFields.push('roundsPerGun');
  if (df == null) missingFields.push('df');
  if (qe == null) missingFields.push('qe');

  const identityMismatch = [
    ['missionId', stored?.missionId, commandOrData.missionId || commandData.missionId],
    ['firingUnitId', stored?.firingUnitId, commandOrData.firingUnitId || commandData.firingUnitId],
    ['firingPointId', stored?.firingPointId, commandOrData.firingPointId || commandData.firingPointId],
    ['gunNumber', stored?.gunNumber, commandOrData.gunNumber || commandData.gunNumber],
  ].filter(([, left, right]) => left != null && right != null && String(left) !== String(right));
  identityMismatch.forEach(([field]) => missingFields.push(`${field}:mismatch`));

  if (missingFields.length) return { evidence: null, missingFields: [...new Set(missingFields)] };

  const evidence = {
    version: INITIAL_FIRE_ORDER_EVIDENCE_VERSION,
    kind: 'INITIAL_FIRE_ORDER',
    source: String(source).toUpperCase(),
    evidenceKey: [missionId, firingUnitId, firingPointId, gunNumber, issuedAt].join(':'),
    missionId,
    firingUnitId,
    firingPointId,
    gunNumber,
    issuedAt,
    shotSpan: { start: 1, end: roundsPerGun, count: roundsPerGun },
    fireData: {
      chartDeflection: firstPresent(
        stored?.fireData?.chartDeflection,
        commandData.chartDeflection,
      ),
      range: firstPresent(stored?.fireData?.range, commandData.range),
      df,
      qe,
      shell: firstPresent(stored?.fireData?.shell, commandData.projectile),
      fuze: firstPresent(stored?.fireData?.fuze, commandData.fuze),
      fuzeSetting: firstPresent(
        stored?.fireData?.fuzeSetting,
        commandData?.worksheetDetails?.fuzeSetting,
      ),
      charge: firstPresent(stored?.fireData?.charge, commandData.charge),
      lot: firstPresent(stored?.fireData?.lot, commandData?.worksheetDetails?.lot),
    },
  };
  return { evidence, missingFields: [] };
}

function requireInitialFireOrderEvidence(commandData = {}) {
  const result = buildInitialFireOrderEvidence(commandData);
  if (!result.evidence) throw initialEvidenceError(result.missingFields);
  return result.evidence;
}

function buildInitialGunlineRecordRow(cellValues, commandData = {}) {
  const cells = GUNLINE_INITIAL_RECORD_CELLS;
  const initialEvidence = buildInitialFireOrderEvidence(commandData).evidence;
  const projectile = firstPresent(
    initialEvidence?.fireData?.shell,
    worksheetCellText(cellValues, cells.projectile),
  );
  const fuze = firstPresent(
    initialEvidence?.fireData?.fuze,
    worksheetCellText(cellValues, cells.fuze),
  );
  const ammoType = [projectile, fuze].filter(Boolean).join('/') || null;
  const sheetValues = {
    chtDf: worksheetCellText(cellValues, cells.chtDf),
    range: worksheetCellText(cellValues, cells.range),
    df: worksheetCellText(cellValues, cells.df),
    qe: worksheetCellText(cellValues, cells.qe),
    count: worksheetCellText(cellValues, cells.count),
    fuzeSetting: worksheetCellText(cellValues, cells.fuzeSetting),
  };
  const hasInitialSheetValue = [
    ammoType,
    sheetValues.chtDf,
    sheetValues.range,
    sheetValues.df,
    sheetValues.qe,
    sheetValues.count,
  ].some(Boolean);
  if (!hasInitialSheetValue && !initialEvidence) return null;

  const directFireForEffect = isFireForEffectRecordType(commandData.warningOrder);
  const roundsPerGun = initialEvidence?.shotSpan?.count || Math.max(1, Math.floor(parseRoundCount(firstPresent(
    commandData.roundsPerGun,
    directFireForEffect ? commandData.method : null,
    directFireForEffect ? commandData?.worksheetDetails?.roundsToFireLabel : null,
    directFireForEffect ? null : sheetValues.count,
    commandData?.worksheetDetails?.roundsToFireLabel,
    commandData.method,
  ), 1)));

  const row = {
    shotNumber: 1,
    shotSpan: { start: 1, end: roundsPerGun, count: roundsPerGun },
    recordFireType: directFireForEffect ? 'ยิงหาผล' : 'ปรับการยิง',
    fireType: ammoType,
    chtDf: firstPresent(initialEvidence?.fireData?.chartDeflection, sheetValues.chtDf),
    range: firstPresent(initialEvidence?.fireData?.range, sheetValues.range),
    df: firstPresent(initialEvidence?.fireData?.df, sheetValues.df, textOrNull(commandData.df)),
    qe: firstPresent(initialEvidence?.fireData?.qe, sheetValues.qe, textOrNull(commandData.qe)),
    count: formatCircledNumber(roundsPerGun),
    worksheetTotalAmmoCount: sheetValues.count,
    ammoType,
    shell: projectile,
    fuze,
    fuzeSetting: firstPresent(initialEvidence?.fireData?.fuzeSetting, sheetValues.fuzeSetting),
    evidenceKey: initialEvidence?.evidenceKey || null,
    evidenceSource: initialEvidence ? 'FIRE_ORDER' : 'LEGACY_FIRING_SHEET',
    cells: {
      fireType: cells.projectile,
      projectile: cells.projectile,
      fuze: cells.fuze,
      fuzeSetting: cells.fuzeSetting,
      chtDf: cells.chtDf,
      range: cells.range,
      df: cells.df,
      qe: cells.qe,
      count: cells.count,
      ammoType: cells.projectile,
    },
  };
  return row;
}

function buildGunlineRecordRowsFromSheet(sheet, commandData = {}, rounds = []) {
  const cellValues = sheet?.cellValues || {};
  const rows = [];
  const recordRounds = normalizeGunlineRecordRounds(rounds);
  const correctionEntries = buildCorrectionShotEntries(recordRounds);
  const correctionEntryByRoundId = new Map(
    correctionEntries.map((entry) => [String(entry.round?.id || ''), entry]),
  );
  const initialRow = buildInitialGunlineRecordRow(cellValues, commandData);
  if (initialRow) rows.push(initialRow);
  const massFireRows = Array.isArray(cellValues?.[MASS_FIRE_RECORD_ROWS_KEY]?.rows)
    ? cellValues[MASS_FIRE_RECORD_ROWS_KEY].rows
      .map((record, rowIndex) => ({ record, rowIndex }))
      .filter(({ record }) => record?.roundId && !record?.separator)
    : null;
  if (massFireRows) {
    const roundById = new Map(recordRounds.map((round) => [String(round.id), round]));
    massFireRows.forEach(({ record, rowIndex: index }) => {
      const matchingRound = roundById.get(String(record.roundId)) || null;
      if (!matchingRound || matchingRound?.corrections?.noFire === true || Number(matchingRound?.ammo?.count) === 0) return;
      const matchingEntry = correctionEntryByRoundId.get(String(matchingRound.id)) || null;
      const dispatchedEvidence = commandData?.gunEvidenceRows?.[matchingRound.id];
      if (
        matchingRound.gunDispatchRequired === true
        && !dispatchedEvidence?.record
        && commandData?.allowUnsentEvidence !== true
      ) return;
      const recordCells = record.cells || {};
      const base = index < GUNLINE_RECORD_LIMIT
        ? GUNLINE_RECORD_START_CELL + (index * GUNLINE_RECORD_STRIDE)
        : `R${index + 1}`;
      const cellRef = (offset) => (typeof base === 'number' ? base + offset : `${base}.${offset + 1}`);
      if (dispatchedEvidence?.record) {
        const storedRecord = dispatchedEvidence.record;
        const storedAmmo = parseGunlineAmmoType(storedRecord.ammoType);
        rows.push({
          ...storedRecord,
          shotNumber: matchingEntry?.start || storedRecord.shotNumber || index + 2,
          shotSpan: matchingEntry
            ? { start: matchingEntry.start, end: matchingEntry.end, count: matchingEntry.count }
            : storedRecord.shotSpan,
          roundId: matchingRound.id,
          shell: firstPresent(storedRecord.shell, storedAmmo.shell, matchingRound?.ammo?.shell),
          fuze: firstPresent(storedRecord.fuze, storedAmmo.fuze, matchingRound?.ammo?.fuze),
          fuzeSetting: firstPresent(storedRecord.fuzeSetting, textOrNull(recordCells[5])),
          dispatchId: dispatchedEvidence.dispatchId || null,
          dispatchVersion: dispatchedEvidence.version || 1,
          dispatchSignature: dispatchedEvidence.sourceSignature || null,
          dispatchedAt: dispatchedEvidence.sentAt || null,
        });
        return;
      }
      const ammoType = textOrNull(recordCells[15]);
      const parsedAmmo = parseGunlineAmmoType(ammoType);
      const projectedRow = {
        shotNumber: matchingEntry?.start || index + 2,
        shotSpan: matchingEntry
          ? { start: matchingEntry.start, end: matchingEntry.end, count: matchingEntry.count }
          : undefined,
        roundId: matchingRound.id,
        recordFireType: getMissionRoundFireType(matchingRound) || 'ปรับการยิง',
        fireType: textOrNull(recordCells[0]),
        chtDf: textOrNull(recordCells[6]),
        range: textOrNull(recordCells[9]),
        df: textOrNull(recordCells[8]),
        qe: textOrNull(recordCells[13]),
        count: firstPresent(formatMissionRoundCount(matchingRound), textOrNull(recordCells[14])),
        ammoType,
        shell: firstPresent(matchingRound?.ammo?.shell, parsedAmmo.shell),
        fuze: firstPresent(matchingRound?.ammo?.fuze, parsedAmmo.fuze),
        fuzeSetting: textOrNull(recordCells[5]),
        cells: {
          fireType: cellRef(0),
          fuzeSetting: cellRef(5),
          chtDf: cellRef(6),
          range: cellRef(9),
          df: cellRef(8),
          qe: cellRef(13),
          count: cellRef(14),
          ammoType: cellRef(15),
        },
      };
      if ([
        projectedRow.fireType,
        projectedRow.chtDf,
        projectedRow.range,
        projectedRow.df,
        projectedRow.qe,
        projectedRow.count,
        projectedRow.ammoType,
      ].some(Boolean)) rows.push(projectedRow);
    });
    return rows;
  }
  for (let index = 0; index < GUNLINE_RECORD_LIMIT; index += 1) {
    const base = GUNLINE_RECORD_START_CELL + (index * GUNLINE_RECORD_STRIDE);
    const matchingRound = recordRounds[index] || null;
    const matchingEntry = matchingRound?.id
      ? correctionEntryByRoundId.get(String(matchingRound.id)) || null
      : null;
    if (matchingRound?.corrections?.noFire === true || Number(matchingRound?.ammo?.count) === 0) continue;
    const dispatchedEvidence = matchingRound?.id
      ? commandData?.gunEvidenceRows?.[matchingRound.id]
      : null;
    if (
      matchingRound?.gunDispatchRequired === true
      && !dispatchedEvidence?.record
      && commandData?.allowUnsentEvidence !== true
    ) continue;
    if (dispatchedEvidence?.record) {
      const storedRecord = dispatchedEvidence.record;
      const storedAmmo = parseGunlineAmmoType(storedRecord.ammoType);
      rows.push({
        ...storedRecord,
        shotNumber: matchingEntry?.start || storedRecord.shotNumber || index + 2,
        shotSpan: matchingEntry
          ? { start: matchingEntry.start, end: matchingEntry.end, count: matchingEntry.count }
          : storedRecord.shotSpan,
        roundId: matchingRound.id,
        shell: firstPresent(storedRecord.shell, storedAmmo.shell, matchingRound?.ammo?.shell),
        fuze: firstPresent(storedRecord.fuze, storedAmmo.fuze, matchingRound?.ammo?.fuze),
        fuzeSetting: firstPresent(storedRecord.fuzeSetting, worksheetCellText(cellValues, base + 5)),
        dispatchId: dispatchedEvidence.dispatchId || null,
        dispatchVersion: dispatchedEvidence.version || 1,
        dispatchSignature: dispatchedEvidence.sourceSignature || null,
        dispatchedAt: dispatchedEvidence.sentAt || null,
      });
      continue;
    }
    const ammoType = worksheetCellText(cellValues, base + 15);
    const parsedAmmo = parseGunlineAmmoType(ammoType);
    const row = {
      shotNumber: matchingEntry?.start || index + 2,
      shotSpan: matchingEntry
        ? { start: matchingEntry.start, end: matchingEntry.end, count: matchingEntry.count }
        : undefined,
      roundId: matchingRound?.id || null,
      recordFireType: getMissionRoundFireType(matchingRound) || 'ปรับการยิง',
      fireType: worksheetCellText(cellValues, base),
      chtDf: worksheetCellText(cellValues, base + 6),
      range: worksheetCellText(cellValues, base + 9),
      df: worksheetCellText(cellValues, base + 8),
      qe: worksheetCellText(cellValues, base + 13),
      count: firstPresent(formatMissionRoundCount(matchingRound), worksheetCellText(cellValues, base + 14)),
      ammoType,
      shell: firstPresent(matchingRound?.ammo?.shell, parsedAmmo.shell),
      fuze: firstPresent(matchingRound?.ammo?.fuze, parsedAmmo.fuze),
      fuzeSetting: worksheetCellText(cellValues, base + 5),
      cells: {
        fireType: base,
        fuzeSetting: base + 5,
        chtDf: base + 6,
        range: base + 9,
        df: base + 8,
        qe: base + 13,
        count: base + 14,
        ammoType: base + 15,
      },
    };
    const hasRecordValue = [
      row.fireType,
      row.chtDf,
      row.range,
      row.df,
      row.qe,
      row.count,
      row.ammoType,
    ].some(Boolean);
    if (hasRecordValue) rows.push(row);
  }
  return rows;
}

function selectFiringSheetForCommand(sheets = [], commandOrData = {}) {
  if (!Array.isArray(sheets) || !sheets.length) return null;
  const commandData = commandOrData.commandData || commandOrData;
  const executionId = textOrNull(firstPresent(
    commandOrData.executionId,
    commandData.executionId,
  ));
  const contextKey = textOrNull(firstPresent(
    commandOrData.firingSheetContextKey,
    commandData.firingSheetContextKey,
  ));
  if (contextKey) {
    const exactContext = sheets.find((sheet) => String(sheet?.contextKey || '') === contextKey) || null;
    if (exactContext) return exactContext;
    if (sheets.some((sheet) => Boolean(sheet?.contextKey))) return null;
  }
  const firingPointId = textOrNull(firstPresent(
    commandOrData.firingPointId,
    commandData.firingPointId,
    getFireOrderFiringPointId(commandData),
  ));
  const firingUnitId = textOrNull(firstPresent(
    commandOrData.firingUnitId,
    commandData.firingUnitId,
    getFireOrderFiringUnitId(commandData),
  ));
  if (firingPointId || firingUnitId) {
    if (!firingPointId || !firingUnitId) return null;
    const relationalMatches = sheets.filter((sheet) => (
      sameId(sheet?.firingPointId, firingPointId)
      && sameId(sheet?.firingUnitId, firingUnitId)
      && (!executionId || sameId(sheet?.executionId || sheet?.fireOrder?.executionId, executionId))
    ));
    if (relationalMatches.length === 1) return relationalMatches[0];
    if (relationalMatches.length > 1) {
      return relationalMatches.find((sheet) => Boolean(sheet?.contextKey)) || null;
    }
    const legacyMatches = sheets.filter((sheet) => (
      !sheet?.firingPointId
      && !sheet?.firingUnitId
      && sameId(getFireOrderFiringPointId(sheet.fireOrder || {}), firingPointId)
      && sameId(getFireOrderFiringUnitId(sheet.fireOrder || {}), firingUnitId)
    ));
    return legacyMatches.length === 1 ? legacyMatches[0] : null;
  }
  return sheets.length === 1 ? sheets[0] : null;
}

function mergeGunlinePresentationData(commandData = {}, sheet = null, rounds = []) {
  const merged = {
    ...commandData,
    recordRows: buildGunlineRecordRowsFromSheet(sheet, commandData, rounds),
  };
  return Object.values(commandData?.gunEvidenceRows || {}).reduce(
    (result, evidenceEntry) => withGunlineEvidenceRecord(result, evidenceEntry),
    merged,
  );
}

function getGunlineEvidenceGate(command, shotNumber = 1) {
  const commandData = command?.commandData || {};
  const normalizedShotNumber = normalizeGunlineShotNumber(shotNumber, 1);
  const initialEvidenceResult = buildInitialFireOrderEvidence(command);
  const initialEvidence = initialEvidenceResult.evidence;
  if (
    initialEvidence
    && normalizedShotNumber >= initialEvidence.shotSpan.start
    && normalizedShotNumber <= initialEvidence.shotSpan.end
  ) {
    return {
      allowed: true,
      code: null,
      reason: null,
      source: 'FIRE_ORDER',
      evidenceKey: initialEvidence.evidenceKey,
    };
  }

  const recordRow = getGunlineRecordRowForShot(commandData, normalizedShotNumber);
  if (!recordRow) {
    const initialSource = String(commandData.source || '').toUpperCase();
    const initialEvidenceInvalid = normalizedShotNumber === 1
      && INITIAL_FIRE_ORDER_SOURCES.has(initialSource)
      && initialEvidenceResult.missingFields.length > 0;
    return {
      allowed: false,
      code: initialEvidenceInvalid
        ? 'INITIAL_FIRE_ORDER_EVIDENCE_INVALID'
        : 'GUN_EVIDENCE_NOT_DISPATCHED',
      reason: initialEvidenceInvalid
        ? `หลักฐาน Fire Order เริ่มแรกไม่ครบ (${initialEvidenceResult.missingFields.join(', ')})`
        : `รอส่งหลักฐานนัดที่ ${normalizedShotNumber} ไปหมู่ปืน`,
    };
  }

  const shotSpan = getGunlineRecordShotSpan(recordRow, normalizedShotNumber);
  if (!recordRow.roundId) {
    const initialFireOrderEvidence = shotSpan.start === 1
      && normalizedShotNumber >= shotSpan.start
      && normalizedShotNumber <= shotSpan.end;
    return {
      allowed: initialFireOrderEvidence,
      code: initialFireOrderEvidence ? null : 'GUN_EVIDENCE_NOT_DISPATCHED',
      reason: initialFireOrderEvidence
        ? null
        : `รอส่งหลักฐานนัดที่ ${normalizedShotNumber} ไปหมู่ปืน`,
      source: initialFireOrderEvidence ? 'FIRE_ORDER' : null,
    };
  }

  const evidence = commandData?.gunEvidenceRows?.[recordRow.roundId] || null;
  const evidenceRecord = evidence?.record || null;
  const evidenceSpan = evidenceRecord
    ? getGunlineRecordShotSpan(evidenceRecord, evidenceRecord.shotNumber || normalizedShotNumber)
    : null;
  const dispatchPersisted = Boolean(
    evidenceRecord
    && (evidence?.dispatchId || evidence?.sentAt || evidence?.version)
    && normalizedShotNumber >= evidenceSpan.start
    && normalizedShotNumber <= evidenceSpan.end
  );
  return {
    allowed: dispatchPersisted,
    code: dispatchPersisted ? null : 'GUN_EVIDENCE_NOT_DISPATCHED',
    reason: dispatchPersisted
      ? null
      : `รอส่งหลักฐานนัดที่ ${normalizedShotNumber} ไปหมู่ปืน`,
    source: dispatchPersisted ? 'GUN_EVIDENCE_DISPATCH' : null,
  };
}

function getGunlineControlReadyState({
  command,
  fireAction,
  gunNumber,
  firingUnitId,
  firingPointId,
  endOfMission = false,
} = {}) {
  const shotNumber = Number(fireAction?.shotNumber);
  const status = command && Number.isInteger(shotNumber) && shotNumber > 0
    ? getGunlineShotStatus(command, shotNumber)
    : command?.status || 'NO_CMD';
  const contextMatches = Boolean(
    fireAction
    && String(fireAction.firingUnitId || '') === String(firingUnitId || '')
    && String(fireAction.firingPointId || '') === String(firingPointId || '')
  );
  const fireCheck = command && Number.isInteger(shotNumber) && shotNumber > 0
    ? canGunFireCommand(command, gunNumber, { shotNumber })
    : { allowed: false, code: null, reason: command ? 'ยังไม่มี actual shot' : 'ยังไม่มีคำสั่งยิง' };
  const commandEnded = command?.endOfMission === true;
  const allowed = Boolean(
    command
    && Number.isInteger(shotNumber)
    && shotNumber > 0
    && contextMatches
    && !endOfMission
    && !commandEnded
    && status !== 'FIRED'
    && fireCheck.allowed
  );

  let code = null;
  let reason = null;
  if (!allowed) {
    if (endOfMission || commandEnded) {
      code = 'GUNLINE_END_OF_MISSION';
      reason = 'จบภารกิจแล้ว';
    } else if (!command) {
      code = 'GUNLINE_COMMAND_NOT_FOUND';
      reason = 'ยังไม่มีคำสั่งยิง';
    } else if (!Number.isInteger(shotNumber) || shotNumber < 1) {
      code = 'GUNLINE_SHOT_REQUIRED';
      reason = 'ยังไม่มี actual shot';
    } else if (!contextMatches) {
      code = 'STALE_READY_CONTEXT';
      reason = 'Unit / FP ที่เลือกไม่ตรงกับ Fire Order ล่าสุด';
    } else if (status === 'FIRED') {
      code = 'FIRE_ALREADY_CONFIRMED';
      reason = 'นัดนี้ยืนยัน FIRE แล้ว';
    } else {
      code = fireCheck.code || 'GUN_NOT_ELIGIBLE';
      reason = fireCheck.reason || 'ปืนนี้ไม่ได้รับคำสั่งยิง';
    }
  }

  return {
    allowed,
    code,
    reason,
    status,
    fireCheck,
    contextMatches,
  };
}

function getGunlineShotAssignment(command, gunNumber, options = {}) {
  const commandData = command?.commandData || {};
  const shotNumber = normalizeGunlineShotNumber(options.shotNumber, 1);
  if (command?.endOfMission === true) {
    return {
      allowed: false,
      code: 'GUNLINE_END_OF_MISSION',
      reason: 'จบภารกิจแล้ว',
    };
  }
  const isAdjustFire = Boolean(commandData.isAdjustFire) || isAdjustFireWarningOrder(commandData.warningOrder);
  if (!isAdjustFire) return { allowed: true, reason: null, code: null };

  const recordRow = getGunlineRecordRowForShot(commandData, shotNumber);
  if (isFireForEffectRecordType(recordRow?.recordFireType)) {
    return { allowed: true, reason: null, code: null };
  }

  const adjustingGunNumber = numberOrNull(commandData.adjustingGunNumber)
    || parseAdjustingGunNumber(commandData.adjustingElement);
  if (!adjustingGunNumber) {
    return {
      allowed: false,
      reason: commandData.fireBlockedReason || 'ไม่พบ Adjusting Element',
      code: 'ADJUSTING_ELEMENT_REQUIRED',
    };
  }

  const allowed = Number(gunNumber) === Number(adjustingGunNumber);
  return {
    allowed,
    reason: allowed ? null : commandData.fireBlockedReason || `FIRE เฉพาะปืน #${adjustingGunNumber}`,
    code: allowed ? null : 'GUN_NOT_ELIGIBLE',
  };
}

function canGunFireCommand(command, gunNumber, options = {}) {
  const shotNumber = normalizeGunlineShotNumber(options.shotNumber, 1);
  const assignment = getGunlineShotAssignment(command, gunNumber, { shotNumber });
  if (!assignment.allowed && assignment.code === 'GUNLINE_END_OF_MISSION') return assignment;
  const evidenceGate = getGunlineEvidenceGate(command, shotNumber);
  if (!evidenceGate.allowed) return evidenceGate;
  return assignment;
}

async function findLatestFiringSheetForMission(prisma, missionId, fireOrder) {
  const firingPointId = textOrNull(getFireOrderFiringPointId(fireOrder || {}));
  const firingUnitId = textOrNull(getFireOrderFiringUnitId(fireOrder || {}));
  if (!firingPointId || !firingUnitId) return null;
  const sheets = await prisma.firingSheet.findMany({
    where: { missionId, firingPointId, firingUnitId },
    orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }],
  });
  return selectFiringSheetForCommand(sheets, {
    firingSheetContextKey: getFiringSheetContextKey(fireOrder || {}),
    firingPointId,
    firingUnitId,
    commandData: fireOrder || {},
  });
}

function buildGunlineCommandData({ mission, fireOrder, firingUnit, firingPoint, gunNumber, firingSheet = null, rounds = [] }) {
  const values = fireOrder?.computationSnapshot?.values || {};
  const controls = fireOrder?.computationSnapshot?.controls || fireOrder?.computationSetup || {};
  const specialRow = getSpecialCorrectionRow(fireOrder, gunNumber);
  const specialFinal = specialRow?.finalData || {};
  const warningOrder = mission.cff?.warningOrder || fireOrder.warningOrder || null;
  const isAdjustFire = isAdjustFireWarningOrder(warningOrder);
  const roundsPerGun = getFireOrderRoundsPerGun(fireOrder, warningOrder);
  const adjustingElement = textOrNull(fireOrder.adjustingElement);
  const adjustingGunNumber = parseAdjustingGunNumber(adjustingElement);
  const fireAllowedForGun = !isAdjustFire || (adjustingGunNumber != null && Number(gunNumber) === Number(adjustingGunNumber));
  const fireBlockedReason = fireAllowedForGun
    ? null
    : adjustingGunNumber == null
      ? 'ไม่พบ Adjusting Element'
      : `FIRE เฉพาะปืน ${formatAdjustingElementLabel(adjustingElement)}`;
  const projectile = firstPresent(fireOrder.projectileEffect, controls.shell, mission.cff?.projectile);
  const fuze = firstPresent(fireOrder.fuzeEffect, controls.fuze, mission.cff?.fuze);
  const lot = firstPresent(fireOrder.lotChgEffect, fireOrder.lotFFE, fireOrder.lotChgAdj);
  const charge = firstPresent(controls.charge, fireOrder.chargeFFE, fireOrder.lotChgEffect);
  const df = numberOrNull(firstPresent(
    specialFinal.deflection,
    specialFinal.deflectionToFire,
    specialRow?.deflection,
    specialRow?.deflectionToFire,
    values.deflectionToFire,
    values.deflection,
  ));
  const qe = numberOrNull(firstPresent(
    specialFinal.qe,
    specialRow?.qe,
    values.qe,
  ));
  const chartDeflection = numberOrNull(firstPresent(
    specialFinal.chartDeflection,
    specialRow?.chartDeflection,
    values.chartDeflection,
    values.chtDf,
  ));
  const range = numberOrNull(firstPresent(
    specialFinal.range,
    specialRow?.range,
    values.adjustedRange,
    values.entryRange,
    values.chartRange,
  ));
  const targetNumber = fireOrder.targetNumber || mission.targetNumber || mission.cff?.targetNumber || null;
  const executionLabel = textOrNull(fireOrder?.executionLabel)
    || (numberOrNull(fireOrder?.executionSequence) ? `#${numberOrNull(fireOrder.executionSequence)}` : null);
  let commandData = {
    missionId: mission.id,
    executionId: textOrNull(fireOrder?.executionId),
    executionSequence: numberOrNull(fireOrder?.executionSequence),
    executionLabel,
    cffNumber: String(mission.cffNumber),
    targetNumber,
    targetDisplayLabel: [targetNumber, executionLabel].filter(Boolean).join(' '),
    firingUnitId: firingUnit?.id || mission.cff?.firingUnit?.id || null,
    firingUnitCallSign: firingUnit?.callSign || mission.cff?.firingUnit?.callSign || null,
    firingPointId: firingPoint?.id || getFireOrderFiringPointId(fireOrder) || null,
    firingPointName: firingPoint?.name || null,
    firingSheetContextKey: getFiringSheetContextKey(fireOrder),
    gunNumber,
    unitToFire: fireOrder.unitToFire || null,
    chartDeflection,
    range,
    df,
    qe,
    warningOrder,
    isAdjustFire,
    adjustingElement,
    adjustingGunNumber,
    fireAllowedForGun,
    fireBlockedReason,
    methodBadge: formatWarningOrderBadge(warningOrder),
    methodFullLabel: formatWarningOrderFullLabel(warningOrder),
    charge,
    projectile,
    fuze,
    method: firstPresent(fireOrder.methodOfFireEffect, fireOrder.methodOfFFE),
    roundsPerGun,
    worksheetDetails: {
      unitToFireLabel: formatUnitToFireForGunline({ fireOrder, firingUnit, warningOrder }),
      roundsToFireLabel: formatCircledNumber(roundsPerGun),
      projectile: formatProjectileThai(projectile),
      lot: normalizeFireOrderLot(lot),
      charge: formatChargeShort(charge),
      fuze: formatFuzeThai(fuze),
      fuzeSetting: isTimeFuzeType(fuze) ? textOrNull(values.adjustedFuzeSetting) : null,
      timeOfFlight: getWorksheetTimeOfFlight({ values, mission }),
      adjustEffect: buildAdjustEffect({ fireOrder: { ...fireOrder, warningOrder }, firingUnit }),
    },
    issuedAt: fireOrder.issuedAt || null,
    source: specialRow ? 'SPECIAL_CORRECTION_SNAPSHOT' : 'FIRE_ORDER_SNAPSHOT',
  };
  commandData = {
    ...commandData,
    initialEvidence: requireInitialFireOrderEvidence(commandData),
  };
  return { df, qe, commandData: mergeGunlinePresentationData(commandData, firingSheet, rounds) };
}

function isTimeFuzeType(value) {
  const normalized = String(value || '').trim().toUpperCase();
  return normalized === 'TI' || normalized === 'TIME' || normalized === 'MTSQ';
}

function isGunlineCommandEndOfMission(command = {}, rounds = []) {
  const missionId = textOrNull(command.missionId || command.commandData?.missionId);
  const firingUnitId = textOrNull(command.firingUnitId || command.commandData?.firingUnitId);
  const firingPointId = textOrNull(command.firingPointId || command.commandData?.firingPointId);
  const executionId = textOrNull(command.executionId || command.commandData?.executionId);
  if (!missionId || !firingUnitId || !firingPointId) return false;
  return (Array.isArray(rounds) ? rounds : []).some((round) => (
    sameId(round?.missionId, missionId)
    && sameId(round?.firingUnitId, firingUnitId)
    && sameId(round?.firingPointId, firingPointId)
    && (!executionId || sameId(round?.executionId, executionId))
    && String(round?.corrections?.fireType || '').trim() === 'จบภารกิจ'
  ));
}

async function createGunlineCommandsForMission(prisma, missionId, options = {}) {
  const mission = await prisma.fireMission.findUnique({
    where: { id: missionId },
    include: {
      firingPointSetups: true,
      scenario: true,
    },
  });
  const fireOrder = options.fireOrder || mission?.fireOrder;
  if (!mission || !fireOrder) return [];

  const firingPointId = textOrNull(getFireOrderFiringPointId(fireOrder));
  const firingUnitId = textOrNull(getFireOrderFiringUnitId(fireOrder));
  if (!firingPointId || !firingUnitId) return [];
  const issuedSetup = mission.firingPointSetups.find((setup) => (
    sameId(setup.firingPointId, firingPointId)
    && sameId(setup.firingUnitId, firingUnitId)
  ));
  const setupFireOrder = issuedSetup?.controls?.issuedFireOrder;
  if (!issuedSetup
    || !sameId(getFireOrderFiringPointId(setupFireOrder || {}), firingPointId)
    || !sameId(getFireOrderFiringUnitId(setupFireOrder || {}), firingUnitId)) return [];
  const executionId = textOrNull(
    options.executionId
    || fireOrder?.executionId
    || issuedSetup?.activeFireOrderExecutionId
    || issuedSetup?.latestFireOrderExecutionId,
  );
  const [firingPoint, firingUnit] = await Promise.all([
    prisma.firingPoint.findFirst({
      where: { id: firingPointId, scenarioId: mission.scenarioId },
    }),
    prisma.firingUnit.findFirst({
      where: { id: firingUnitId, scenarioId: mission.scenarioId },
    }),
  ]);
  if (!firingPoint || !firingUnit) return [];

  const firingSheet = await findLatestFiringSheetForMission(prisma, mission.id, fireOrder);
  if (!firingSheet) return [];
  const rounds = await prisma.missionRound.findMany({
    where: executionId
      ? { executionId }
      : {
          missionId: mission.id,
          firingPointId,
          firingUnitId,
          executionId: null,
        },
    orderBy: { roundSeq: 'asc' },
  });
  const requestedGunNumbers = Array.isArray(options.gunNumbers)
    ? [...new Set(options.gunNumbers.map(Number).filter((gun) => Number.isInteger(gun) && gun > 0))]
    : null;
  const warningOrder = String(mission.cff?.warningOrder || fireOrder.warningOrder || '').trim().toUpperCase();
  const isFireForEffect = warningOrder.includes('FIRE FOR EFFECT') || warningOrder.includes('ยิงหาผล');
  const unitGunNumbers = getFiringUnitGunNumbers(firingUnit);
  const gunNumbers = (requestedGunNumbers?.length
    ? requestedGunNumbers.filter((gun) => unitGunNumbers.includes(gun))
    : isFireForEffect
      ? unitGunNumbers
      : getGunNumbersForUnitToFire(fireOrder.unitToFire, firingUnit));
  const created = [];
  for (const gunNumber of gunNumbers) {
    const commandKey = executionId
      ? `${mission.id}:${firingPoint?.id || 'default'}:${firingUnit.id}:${executionId}:${gunNumber}`
      : `${mission.id}:${firingPoint?.id || 'default'}:${firingUnit.id}:${gunNumber}`;
    const { df, qe, commandData } = buildGunlineCommandData({ mission, fireOrder, firingUnit, firingPoint, gunNumber, firingSheet, rounds });
    const record = await prisma.gunlineCommand.upsert({
      where: { commandKey },
      create: {
        commandKey,
        scenarioId: mission.scenarioId,
        missionId: mission.id,
        executionId,
        firingUnitId: firingUnit.id,
        firingPointId: firingPoint?.id || null,
        gunNumber,
        targetNumber: commandData.targetNumber,
        commandData,
        df,
        qe,
      },
      update: {
        scenarioId: mission.scenarioId,
        missionId: mission.id,
        executionId,
        firingUnitId: firingUnit.id,
        firingPointId: firingPoint?.id || null,
        gunNumber,
        targetNumber: commandData.targetNumber,
        commandData,
        df,
        qe,
        status: 'NOT_READY',
        receivedAt: null,
        readyAt: null,
      },
    });
    created.push(record);
  }
  return created;
}

module.exports = {
  advanceGunlineShotFire,
  buildInitialFireOrderEvidence,
  buildGunlineRecordRowsFromSheet,
  buildGunlineCommandData,
  canGunFireCommand,
  createGunlineCommandsForMission,
  getGunlineRecordRowForShot,
  getGunlineControlReadyState,
  getGunlineEvidenceGate,
  getGunlineRequiredRounds,
  getGunlineShotProgress,
  getGunlineShotAssignment,
  getGunlineShotStatus,
  getFireOrderRoundsPerGun,
  getFiringUnitGunNumbers,
  getGunNumbersForUnitToFire,
  isFireForEffectRecordType,
  isGunlineCommandEndOfMission,
  mergeGunlinePresentationData,
  normalizeGunlineShotNumber,
  selectFiringSheetForCommand,
  validateGunlineActiveFiringPoint,
  withGunlineEvidenceRecord,
  withGunlineShotStatus,
};
