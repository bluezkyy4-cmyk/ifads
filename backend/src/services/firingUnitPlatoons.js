const FIRST_GUN_PLATOON = '1ST_PLT';
const SECOND_GUN_PLATOON = '2ND_PLT';
const GUN_PLATOONS = [FIRST_GUN_PLATOON, SECOND_GUN_PLATOON];

function finiteNumber(value, fallback = 0) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
}

function defaultGunPlatoon(gunNumber, gunCount) {
  const count = Math.max(0, Number(gunCount) || 0);
  const gun = Math.max(1, Number(gunNumber) || 1);
  return gun <= Math.ceil(count / 2) ? FIRST_GUN_PLATOON : SECOND_GUN_PLATOON;
}

function normalizeGunPlatoon(value, gunNumber, gunCount) {
  return GUN_PLATOONS.includes(value) ? value : defaultGunPlatoon(gunNumber, gunCount);
}

function firingUnitGunRows(unit = {}) {
  const source = Array.isArray(unit?.gunMvvs) ? unit.gunMvvs : [];
  const count = Math.max(0, Math.min(24, Number(unit?.gunCount) || source.length || 0));
  const seen = new Set();
  const rows = source
    .map((row, index) => {
      const objectRow = row && typeof row === 'object' && !Array.isArray(row) ? row : { mvv: row };
      const gun = Number(objectRow.gun) || index + 1;
      if (!Number.isInteger(gun) || gun <= 0 || seen.has(gun)) return null;
      seen.add(gun);
      return { ...objectRow, gun };
    })
    .filter(Boolean);
  if (rows.length < count) {
    for (let gun = 1; gun <= count; gun += 1) {
      if (!seen.has(gun)) rows.push({ gun });
    }
  }
  if (rows.length) return rows.sort((left, right) => left.gun - right.gun);
  return Array.from({ length: count }, (_, index) => ({ gun: index + 1 }));
}

function getFiringUnitGunNumbers(unit = {}) {
  return firingUnitGunRows(unit).map((row) => row.gun);
}

function gunBelongsToFiringUnit(unit, gunNumber) {
  return getFiringUnitGunNumbers(unit).includes(Number(gunNumber));
}

function assignmentSourceFiringUnitId(unit = {}) {
  return String(unit?.parentFiringUnitId || unit?.id || '');
}

function appendPlatoonLabel(value, platoonKey) {
  const source = String(value || '').trim();
  const suffix = platoonKey === FIRST_GUN_PLATOON ? 'มว.1' : 'มว.2';
  return source ? `${source} ${suffix}` : suffix;
}

function buildPlatoonRows(source, platoonKey) {
  const allRows = firingUnitGunRows(source);
  const gunCount = Math.max(Number(source?.gunCount) || 0, allRows.length);
  const members = allRows.filter((row) => (
    normalizeGunPlatoon(row.platoon, row.gun, gunCount) === platoonKey
  ));
  if (!members.length) return { rows: [], primaryGun: null };
  const primaryGun = Math.min(...members.map((row) => row.gun));
  const primary = members.find((row) => row.gun === primaryGun) || members[0];
  const primaryRange = finiteNumber(primary.rangeOffset);
  const primaryLateral = finiteNumber(primary.lateralOffset);
  return {
    primaryGun,
    rows: members.map((row) => ({
      ...row,
      platoon: platoonKey,
      rangeOffset: finiteNumber(row.rangeOffset) - primaryRange,
      lateralOffset: finiteNumber(row.lateralOffset) - primaryLateral,
    })),
  };
}

function buildPlatoonUnitData(source, platoonKey) {
  if (!source?.id || !GUN_PLATOONS.includes(platoonKey)) return null;
  const { rows, primaryGun } = buildPlatoonRows(source, platoonKey);
  if (!rows.length || !primaryGun) return null;
  const sop = source.sop && typeof source.sop === 'object' && !Array.isArray(source.sop)
    ? source.sop
    : {};
  return {
    scenarioId: source.scenarioId,
    // A split platoon receives a dedicated Lower Level FDC in the same
    // transaction. Never leave a new platoon attached to the source FDC.
    fireStationId: null,
    parentFiringUnitId: source.id,
    platoonKey,
    callSign: appendPlatoonLabel(source.callSign, platoonKey),
    unitName: appendPlatoonLabel(source.unitName, platoonKey),
    shortName: appendPlatoonLabel(source.shortName || source.unitName || source.callSign, platoonKey),
    azimuthOfLay: source.azimuthOfLay ?? null,
    deflection: source.deflection ?? null,
    easting: null,
    northing: null,
    altitude: null,
    activeFiringPointId: null,
    gunCount: rows.length,
    gunMvvs: rows,
    sop: { ...sop, primaryGun, unitToFire: 'BATTERY' },
  };
}

function validatePlatoonSplit(source = {}) {
  if (!source?.id) return { valid: false, code: 'FIRING_UNIT_NOT_FOUND', error: 'ไม่พบหน่วยยิง' };
  if (source.parentFiringUnitId) {
    return { valid: false, code: 'FIRING_UNIT_ALREADY_PLATOON', error: 'หน่วยหมวดย่อยไม่สามารถแยกซ้ำได้' };
  }
  const first = buildPlatoonUnitData(source, FIRST_GUN_PLATOON);
  const second = buildPlatoonUnitData(source, SECOND_GUN_PLATOON);
  if (!first || !second) {
    return { valid: false, code: 'FIRING_UNIT_PLATOON_EMPTY', error: 'ต้องกำหนดปืนให้ มว.1 และ มว.2 อย่างน้อยหมวดละ 1 กระบอก' };
  }
  return { valid: true, units: [first, second] };
}

module.exports = {
  FIRST_GUN_PLATOON,
  SECOND_GUN_PLATOON,
  GUN_PLATOONS,
  assignmentSourceFiringUnitId,
  buildPlatoonRows,
  buildPlatoonUnitData,
  firingUnitGunRows,
  getFiringUnitGunNumbers,
  gunBelongsToFiringUnit,
  normalizeGunPlatoon,
  validatePlatoonSplit,
};
