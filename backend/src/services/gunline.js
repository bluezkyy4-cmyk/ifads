function firstPresent(...values) {
  for (const value of values) {
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return null;
}

function numberOrNull(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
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
  df: 106,
  count: 121,
};
const GUNLINE_RECORD_KIND_OBSERVATION = 'observation';
const GUNLINE_RECORD_KIND_CORRECTION = 'correction';
const GUNLINE_RECORD_KIND_COMBINED = 'combined';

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

function buildRoundsToFireLabel(fireOrder = {}) {
  return formatCircledNumber(parseRoundCount(
    firstPresent(fireOrder.methodOfFireEffect, fireOrder.methodOfFFE),
    1,
  ));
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

function getGunNumbersForUnitToFire(unitToFire, gunCount = 4) {
  const count = Math.max(1, Number(gunCount) || 4);
  const all = Array.from({ length: count }, (_, index) => index + 1);
  const value = normalizeUnitToFire(unitToFire);
  const single = String(value).match(/^#(\d+)$/);
  if (single) {
    const gun = Number(single[1]);
    return gun >= 1 && gun <= count ? [gun] : [];
  }
  if (value === 'BATTERY') return all;
  if (value === '1ST_PLT' || value === 'LEFT') return all.filter((gun) => gun <= Math.ceil(count / 2));
  if (value === '2ND_PLT' || value === 'RIGHT') return all.filter((gun) => gun > Math.ceil(count / 2));
  if (value === 'CENTER') {
    if (count <= 2) return all;
    const mid = Math.ceil(count / 2);
    return [mid, Math.min(count, mid + 1)].filter((gun, index, arr) => arr.indexOf(gun) === index);
  }
  return all;
}

function getFireOrderFiringPointId(fireOrder = {}) {
  return firstPresent(
    fireOrder?.computationSnapshot?.controls?.firingPointId,
    fireOrder?.computationSetup?.firingPointId,
    fireOrder?.controls?.firingPointId,
    fireOrder?.firingPointId,
  );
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

function withGunlineShotStatus(commandData = {}, shotNumber = 1, status = 'NOT_READY', at = new Date()) {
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

  if (normalizedStatus === 'READY') {
    next.receivedAt = prev.receivedAt || nowIso;
    next.readyAt = prev.readyAt || nowIso;
    next.firedAt = null;
  } else if (normalizedStatus === 'FIRED') {
    next.receivedAt = prev.receivedAt || nowIso;
    next.readyAt = prev.readyAt || nowIso;
    next.firedAt = nowIso;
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

function getGunlineRecordRowForShot(commandData = {}, shotNumber = 1) {
  const rows = Array.isArray(commandData?.recordRows) ? commandData.recordRows : [];
  const normalizedShot = normalizeGunlineShotNumber(shotNumber);
  return rows.find((row) => Number(row?.shotNumber) === normalizedShot) || null;
}

function isFireForEffectRecordType(value) {
  const normalized = String(value || '').trim().toUpperCase();
  return normalized === 'ยิงหาผล'
    || normalized === 'ยผ.'
    || normalized === 'ยผ'
    || normalized === 'FIRE FOR EFFECT'
    || normalized === 'FFE';
}

function buildInitialGunlineRecordRow(cellValues, commandData = {}) {
  const cells = GUNLINE_INITIAL_RECORD_CELLS;
  const projectile = worksheetCellText(cellValues, cells.projectile);
  const fuze = worksheetCellText(cellValues, cells.fuze);
  const ammoType = [projectile, fuze].filter(Boolean).join('/') || null;
  const sheetValues = {
    chtDf: worksheetCellText(cellValues, cells.chtDf),
    range: worksheetCellText(cellValues, cells.range),
    df: worksheetCellText(cellValues, cells.df),
    qe: worksheetCellText(cellValues, cells.qe),
    count: worksheetCellText(cellValues, cells.count),
  };
  const hasInitialSheetValue = [
    ammoType,
    sheetValues.chtDf,
    sheetValues.range,
    sheetValues.df,
    sheetValues.qe,
    sheetValues.count,
  ].some(Boolean);
  if (!hasInitialSheetValue) return null;

  const row = {
    shotNumber: 1,
    recordFireType: 'ปรับการยิง',
    fireType: ammoType,
    chtDf: sheetValues.chtDf,
    range: sheetValues.range,
    df: firstPresent(sheetValues.df, textOrNull(commandData.df)),
    qe: firstPresent(sheetValues.qe, textOrNull(commandData.qe)),
    count: sheetValues.count,
    ammoType,
    cells: {
      fireType: cells.projectile,
      projectile: cells.projectile,
      fuze: cells.fuze,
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
  const correctionRounds = normalizeGunlineRecordRounds(rounds);
  const initialRow = buildInitialGunlineRecordRow(cellValues, commandData);
  if (initialRow) rows.push(initialRow);
  for (let index = 0; index < GUNLINE_RECORD_LIMIT; index += 1) {
    const base = GUNLINE_RECORD_START_CELL + (index * GUNLINE_RECORD_STRIDE);
    const matchingRound = correctionRounds[index] || null;
    const row = {
      shotNumber: index + 2,
      recordFireType: getMissionRoundFireType(matchingRound) || 'ปรับการยิง',
      fireType: worksheetCellText(cellValues, base),
      chtDf: worksheetCellText(cellValues, base + 6),
      range: worksheetCellText(cellValues, base + 9),
      df: worksheetCellText(cellValues, base + 8),
      qe: worksheetCellText(cellValues, base + 13),
      count: firstPresent(formatMissionRoundCount(matchingRound), worksheetCellText(cellValues, base + 14)),
      ammoType: worksheetCellText(cellValues, base + 15),
      cells: {
        fireType: base,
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
  const firingPointId = firstPresent(commandOrData.firingPointId, commandData.firingPointId);
  if (firingPointId) {
    const match = sheets.find((sheet) => sameId(getFireOrderFiringPointId(sheet.fireOrder || {}), firingPointId));
    if (match) return match;
  }
  return sheets[0] || null;
}

function mergeGunlinePresentationData(commandData = {}, sheet = null, rounds = []) {
  return {
    ...commandData,
    recordRows: buildGunlineRecordRowsFromSheet(sheet, commandData, rounds),
  };
}

function canGunFireCommand(command, gunNumber, options = {}) {
  const commandData = command?.commandData || {};
  const isAdjustFire = Boolean(commandData.isAdjustFire) || isAdjustFireWarningOrder(commandData.warningOrder);
  if (!isAdjustFire) return { allowed: true, reason: null };

  const shotNumber = normalizeGunlineShotNumber(options.shotNumber, 1);
  const recordRow = getGunlineRecordRowForShot(commandData, shotNumber);
  if (isFireForEffectRecordType(recordRow?.recordFireType)) {
    return { allowed: true, reason: null };
  }

  const adjustingGunNumber = numberOrNull(commandData.adjustingGunNumber)
    || parseAdjustingGunNumber(commandData.adjustingElement);
  if (!adjustingGunNumber) {
    return { allowed: false, reason: commandData.fireBlockedReason || 'ไม่พบ Adjusting Element' };
  }

  const allowed = Number(gunNumber) === Number(adjustingGunNumber);
  return {
    allowed,
    reason: allowed ? null : commandData.fireBlockedReason || `FIRE เฉพาะปืน #${adjustingGunNumber}`,
  };
}

async function findLatestFiringSheetForMission(prisma, missionId, fireOrder) {
  const sheets = await prisma.firingSheet.findMany({
    where: { missionId },
    orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }],
  });
  return selectFiringSheetForCommand(sheets, {
    firingPointId: getFireOrderFiringPointId(fireOrder || {}),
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
  const commandData = {
    missionId: mission.id,
    cffNumber: String(mission.cffNumber),
    targetNumber: fireOrder.targetNumber || mission.targetNumber || mission.cff?.targetNumber || null,
    firingUnitId: firingUnit?.id || mission.cff?.firingUnit?.id || null,
    firingUnitCallSign: firingUnit?.callSign || mission.cff?.firingUnit?.callSign || null,
    firingPointId: firingPoint?.id || getFireOrderFiringPointId(fireOrder) || null,
    firingPointName: firingPoint?.name || null,
    gunNumber,
    unitToFire: fireOrder.unitToFire || null,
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
    worksheetDetails: {
      unitToFireLabel: formatUnitToFireForGunline({ fireOrder, firingUnit, warningOrder }),
      roundsToFireLabel: buildRoundsToFireLabel(fireOrder),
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
  return { df, qe, commandData: mergeGunlinePresentationData(commandData, firingSheet, rounds) };
}

function isTimeFuzeType(value) {
  const normalized = String(value || '').trim().toUpperCase();
  return normalized === 'TI' || normalized === 'TIME' || normalized === 'MTSQ';
}

async function createGunlineCommandsForMission(prisma, missionId) {
  const mission = await prisma.fireMission.findUnique({
    where: { id: missionId },
    include: {
      firingPointSetups: true,
      scenario: true,
    },
  });
  const fireOrder = mission?.fireOrder;
  if (!mission || !fireOrder) return [];

  const firingPointId = getFireOrderFiringPointId(fireOrder);
  const firingPoint = firingPointId
    ? await prisma.firingPoint.findUnique({ where: { id: firingPointId }, include: { firingUnit: true } })
    : null;
  const firingUnitId = firingPoint?.firingUnitId || fireOrder?.computationSnapshot?.controls?.selectedFiringUnitId || mission.cff?.firingUnit?.id;
  if (!firingUnitId) return [];
  const firingUnit = firingPoint?.firingUnit || await prisma.firingUnit.findUnique({ where: { id: firingUnitId } });
  if (!firingUnit) return [];

  const firingSheet = await findLatestFiringSheetForMission(prisma, mission.id, fireOrder);
  const rounds = await prisma.missionRound.findMany({
    where: { missionId: mission.id },
    orderBy: { roundSeq: 'asc' },
  });
  const gunNumbers = getGunNumbersForUnitToFire(fireOrder.unitToFire, firingUnit.gunCount || 4);
  const created = [];
  for (const gunNumber of gunNumbers) {
    const commandKey = `${mission.id}:${firingPoint?.id || 'default'}:${gunNumber}`;
    const { df, qe, commandData } = buildGunlineCommandData({ mission, fireOrder, firingUnit, firingPoint, gunNumber, firingSheet, rounds });
    const record = await prisma.gunlineCommand.upsert({
      where: { commandKey },
      create: {
        commandKey,
        scenarioId: mission.scenarioId,
        missionId: mission.id,
        firingUnitId: firingUnit.id,
        firingPointId: firingPoint?.id || null,
        gunNumber,
        targetNumber: commandData.targetNumber,
        commandData,
        df,
        qe,
      },
      update: {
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
  buildGunlineRecordRowsFromSheet,
  buildGunlineCommandData,
  canGunFireCommand,
  createGunlineCommandsForMission,
  getGunlineRecordRowForShot,
  getGunlineShotStatus,
  getGunNumbersForUnitToFire,
  isFireForEffectRecordType,
  mergeGunlinePresentationData,
  normalizeGunlineShotNumber,
  selectFiringSheetForCommand,
  withGunlineShotStatus,
};
