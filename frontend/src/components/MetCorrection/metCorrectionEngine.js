import api from '../../utils/api';
import { buildCorrectionIdentity } from '../../utils/correctionIdentity';
import { formatDtgStamp } from '../../utils/dtg';
import { normalizeMetTemperature } from '../../utils/metTemperature';
import { expandScenarioGridCoord, formatFiringUnitName, missionDisplayName, pol } from '../../utils/military';
import { buildMetGroups, parseMetGroups } from './metMessageGroups';

export const DEFAULT_MET_LINE = '03';

export function firstPresent(...values) {
  return values.find(value => value != null && value !== '');
}

function normalizeMils(value) {
  if (value == null || value === '') return null;
  return ((Math.round(Number(value)) % 6400) + 6400) % 6400;
}

function roundHalfToEvenStep(value, step = 1) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || !Number.isFinite(step) || step === 0) return null;
  const scaled = numeric / step;
  const floor = Math.floor(scaled);
  const fraction = scaled - floor;
  const epsilon = 1e-10;
  if (Math.abs(fraction - 0.5) <= epsilon) {
    return (floor % 2 === 0 ? floor : floor + 1) * step;
  }
  return Math.round(scaled) * step;
}

function asNumber(value) {
  if (value == null || value === '') return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function divideValues(left, right, step = 0.1) {
  const l = asNumber(left);
  const r = asNumber(right);
  if (l == null || r == null || r === 0) return null;
  return roundHalfToEvenStep(l / r, step);
}

function metGroupNumber(value) {
  const digits = String(value ?? '').replace(/\D/g, '');
  return digits === '' ? null : Number(digits);
}

function roundedTo10(value) {
  const numeric = asNumber(value);
  return numeric == null ? null : roundHalfToEvenStep(numeric, 10);
}

function latGroupRoundedTo10(latGroup) {
  const numeric = metGroupNumber(latGroup);
  if (numeric == null) return null;
  return roundedTo10(numeric / 10);
}

function tableAValue(row, ...keys) {
  for (const key of keys) {
    if (row?.[key] != null && row[key] !== '') return row[key];
  }
  return null;
}

function findMetLineNoFromTableA(tableAData = [], adjQe) {
  const qe = Number(adjQe);
  if (!Number.isFinite(qe)) return '';
  const row = (Array.isArray(tableAData) ? tableAData : []).find(item => {
    const min = Number(tableAValue(item, 'QE_min(mil)', 'QE_min', 'qe_min', 'qeMin'));
    const max = Number(tableAValue(item, 'QE_max(mil)', 'QE_max', 'qe_max', 'qeMax'));
    return Number.isFinite(min) && Number.isFinite(max) && qe >= min && qe <= max;
  });
  const lineNo = tableAValue(row, 'LineNo', 'lineNo', 'line_no', 'lineNumber');
  return lineNo == null || lineNo === '' ? '' : String(lineNo).padStart(2, '0');
}

function isTableA(table) {
  return table?.tableType === 'A' || /(?:^|\b)table\s*a\b|_tablea\b|tablea\b/i.test(String(table?.name || ''));
}

function isTableB(table) {
  return table?.tableType === 'B' || /(?:^|\b)table\s*b\b|_tableb\b|tableb\b/i.test(String(table?.name || ''));
}

function isTableE(table) {
  return table?.tableType === 'E' || /(?:^|\b)table\s*e\b|_tablee\b|tablee\b/i.test(String(table?.name || ''));
}

function isTableG(table) {
  return table?.tableType === 'G' || /(?:^|\b)table\s*g\b|_tableg\b|tableg\b/i.test(String(table?.name || ''));
}

function isTableI(table) {
  return table?.tableType === 'I' || /(?:^|\b)table\s*i\b|_tablei\b|tablei\b/i.test(String(table?.name || ''));
}

function isTableJ(table) {
  return table?.tableType === 'J' || /(?:^|\b)table\s*j\b|_tablej\b|tablej\b/i.test(String(table?.name || ''));
}

function isTableK(table) {
  return table?.tableType === 'K' || /(?:^|\b)table\s*k\b|_tablek\b|tablek\b/i.test(String(table?.name || ''));
}

function tableMetLineField(row, ...keys) {
  for (const key of keys) {
    if (row?.[key] != null && row[key] !== '') return row[key];
  }
  return null;
}

function tableHeightField(row, ...keys) {
  for (const key of keys) {
    if (row?.[key] != null && row[key] !== '') return Number(row[key]);
  }
  return null;
}

function normalizeTableBRow(row) {
  const metLine = tableMetLineField(row, 'met_line', 'MET_LINE', 'MetLine', 'metLine');
  const heightTrajectoryBaseM = tableHeightField(row, 'height_trajectory_base_m', 'HEIGHT_TRAJECTORY_BASE_M', 'heightTrajectoryBaseM');
  if (metLine == null || !Number.isFinite(heightTrajectoryBaseM)) return null;
  return {
    ...row,
    met_line: String(metLine).replace(/\D/g, '').padStart(2, '0').slice(-2),
    height_trajectory_base_m: heightTrajectoryBaseM,
  };
}

function normalizeTableKRow(row) {
  const chtRg = tableHeightField(row, 'cht_rg', 'CHT RG', 'CHT_RG', 'chtRg');
  const heightTrajectoryBaseM = tableHeightField(row, 'height_trajectory_base_m', 'HEIGHT_TRAJECTORY_BASE_M', 'heightTrajectoryBaseM');
  const curve = tableHeightField(row, 'curve', 'Curve');
  if (![chtRg, heightTrajectoryBaseM].every(Number.isFinite)) return null;
  return {
    ...row,
    cht_rg: chtRg,
    height_trajectory_base_m: heightTrajectoryBaseM,
    curve: Number.isFinite(curve) ? curve : 0,
  };
}

function lookupTableKAtRange(tableKData = [], chtRg, curve = 0) {
  const rows = (Array.isArray(tableKData) ? tableKData : []).map(normalizeTableKRow).filter(Boolean);
  if (!rows.length || !Number.isFinite(Number(chtRg))) return null;
  const curveRows = rows.filter(row => String(row.curve ?? 0) === String(curve ?? 0));
  const sourceRows = curveRows;
  const sorted = [...sourceRows]
    .filter(row => Number.isFinite(Number(row.cht_rg)))
    .sort((a, b) => Number(a.cht_rg) - Number(b.cht_rg));
  if (!sorted.length) return null;

  const target = Number(chtRg);
  if (target < Number(sorted[0].cht_rg) || target > Number(sorted[sorted.length - 1].cht_rg)) return null;

  let lo = sorted[0];
  let hi = sorted[sorted.length - 1];
  for (let index = 0; index < sorted.length - 1; index += 1) {
    const current = Number(sorted[index].cht_rg);
    const next = Number(sorted[index + 1].cht_rg);
    if (current <= target && target <= next) {
      lo = sorted[index];
      hi = sorted[index + 1];
      break;
    }
  }

  if (Number(lo.cht_rg) === Number(hi.cht_rg)) {
    return {
      cht_rg: target,
      height_trajectory_base_m: Number(lo.height_trajectory_base_m),
      curve: Number(lo.curve ?? curve ?? 0),
      sourceRows: { low: lo, high: hi },
    };
  }

  const height = interpolatePair(
    { x: Number(lo.cht_rg), y: Number(lo.height_trajectory_base_m) },
    { x: Number(hi.cht_rg), y: Number(hi.height_trajectory_base_m) },
    target
  );
  if (!Number.isFinite(Number(height))) return null;
  return {
    cht_rg: target,
    height_trajectory_base_m: Number(height),
    curve: Number(lo.curve ?? curve ?? 0),
    sourceRows: { low: lo, high: hi },
  };
}

function lookupMetLineFromTableB(tableBData = [], heightTrajectoryBaseM) {
  const target = Number(heightTrajectoryBaseM);
  if (!Number.isFinite(target)) return null;
  const rows = (Array.isArray(tableBData) ? tableBData : [])
    .map(normalizeTableBRow)
    .filter(Boolean)
    .sort((a, b) => Number(a.height_trajectory_base_m) - Number(b.height_trajectory_base_m));
  if (!rows.length) return null;
  return rows.find(row => Number(row.height_trajectory_base_m) >= target) || null;
}

function tableIField(row, ...keys) {
  for (const key of keys) {
    if (row?.[key] != null && row[key] !== '') return Number(row[key]);
  }
  return null;
}

function normalizeTableIRow(row) {
  const latitude = tableIField(row, 'latitude_deg', 'Latitude_deg', 'latitude', 'lat');
  const range = tableIField(row, 'range', 'Range(m)', 'Range');
  const azimuth = tableIField(row, 'azimuth', 'Azimuth(mil)', 'Azimuth');
  const deflCorr = tableIField(row, 'defl_corr', 'DeflCorr(mil)', 'DeflCorr');
  if (![latitude, range, azimuth, deflCorr].every(Number.isFinite)) return null;
  return { latitude, range, azimuth: normalizeMils(azimuth), deflCorr };
}

function tableGField(row, ...keys) {
  for (const key of keys) {
    if (row?.[key] != null && row[key] !== '') return Number(row[key]);
  }
  return null;
}

function normalizeTableGRow(row) {
  const range = tableGField(row, 'range', 'Range(m)', 'Range');
  const csfPlus = tableGField(row, 'csf_plus', 'CSF_plus', 'CSF+', 'csfPlus');
  const csfMinus = tableGField(row, 'csf_minus', 'CSF_minus', 'CSF-', 'csfMinus');
  const curve = tableGField(row, 'curve', 'Curve');
  if (![range, csfPlus, csfMinus].every(Number.isFinite)) return null;
  return {
    ...row,
    range,
    csf_plus: csfPlus,
    csf_minus: csfMinus,
    curve: Number.isFinite(curve) ? curve : 0,
  };
}

function bracketValues(values, target) {
  const sorted = [...new Set(values.filter(Number.isFinite))].sort((a, b) => a - b);
  if (!sorted.length || !Number.isFinite(Number(target))) return null;
  const numeric = Number(target);
  if (numeric <= sorted[0]) return [sorted[0], sorted[0]];
  if (numeric >= sorted[sorted.length - 1]) return [sorted[sorted.length - 1], sorted[sorted.length - 1]];
  for (let i = 0; i < sorted.length - 1; i += 1) {
    if (sorted[i] <= numeric && numeric <= sorted[i + 1]) return [sorted[i], sorted[i + 1]];
  }
  return null;
}

function lerp(a, b, t) {
  return Number(a) + ((Number(b) - Number(a)) * t);
}

function interpolatePair(a, b, target) {
  if (a == null || b == null) return null;
  if (a.x === b.x) return a.y;
  return lerp(a.y, b.y, (Number(target) - a.x) / (b.x - a.x));
}

function interpolateRowsByRange(rows, range) {
  if (!Array.isArray(rows) || rows.length === 0 || !Number.isFinite(Number(range))) return null;
  const sorted = [...rows]
    .filter(row => Number.isFinite(Number(row.range)))
    .sort((a, b) => Number(a.range) - Number(b.range));
  if (sorted.length === 0) return null;

  const target = Number(range);
  if (target < Number(sorted[0].range) || target > Number(sorted[sorted.length - 1].range)) return null;

  let lo = sorted[0];
  let hi = sorted[sorted.length - 1];
  for (let index = 0; index < sorted.length - 1; index += 1) {
    const current = Number(sorted[index].range);
    const next = Number(sorted[index + 1].range);
    if (current <= target && target <= next) {
      lo = sorted[index];
      hi = sorted[index + 1];
      break;
    }
  }

  if (Number(lo.range) === Number(hi.range)) return { ...lo, range: target };

  const t = (target - Number(lo.range)) / (Number(hi.range) - Number(lo.range));
  return Array.from(new Set([...Object.keys(lo), ...Object.keys(hi)])).reduce((result, key) => {
    const lowValue = lo[key];
    const highValue = hi[key];
    if (Number.isFinite(Number(lowValue)) && Number.isFinite(Number(highValue))) {
      result[key] = Number(lowValue) + t * (Number(highValue) - Number(lowValue));
      return result;
    }
    result[key] = lowValue ?? highValue ?? null;
    return result;
  }, { range: target });
}

function lookupTableGAtRange(tableGData = [], range, curve = 0) {
  const rows = (Array.isArray(tableGData) ? tableGData : []).map(normalizeTableGRow).filter(Boolean);
  if (!rows.length) return null;
  const curveRows = rows.filter(row => String(row.curve ?? 0) === String(curve ?? 0));
  return interpolateRowsByRange(curveRows.length ? curveRows : rows, range);
}

function computeSiteData({ chartRange, targetAltitude, gunAltitude, tableGRow, curve = 0 }) {
  const range = asNumber(chartRange);
  const targetAlt = asNumber(targetAltitude);
  const gunAlt = asNumber(gunAltitude);
  const viRaw = targetAlt == null || gunAlt == null ? null : targetAlt - gunAlt;
  const base = {
    vi: viRaw == null ? null : roundHalfToEvenStep(viRaw, 0.1),
    angleSi: null,
    csf: null,
    cas: null,
    siteRaw: null,
    site: null,
    tableGRow: tableGRow ? {
      range: tableGRow.range,
      csf_plus: tableGRow.csf_plus,
      csf_minus: tableGRow.csf_minus,
      curve: tableGRow.curve,
    } : null,
  };

  if (viRaw == null || range == null || range === 0) {
    return { ...base, missing: 'missing VI/range input' };
  }
  if (!tableGRow) return { ...base, missing: 'missing Table G/input' };

  const ratio = Math.abs(viRaw / range);
  const basic = Math.abs(viRaw) * 1.0186 / (range / 1000);
  const largeAngle = Math.atan(ratio) * (6400 / (2 * Math.PI));
  const magnitude = Math.abs(basic) > 100 ? largeAngle : basic;
  const lowAngleSi = viRaw >= 0 ? magnitude : -magnitude;
  const angleSiRaw = String(curve ?? 0) === '1' ? -lowAngleSi : lowAngleSi;
  const csfRaw = angleSiRaw >= 0 ? asNumber(tableGRow.csf_plus) : asNumber(tableGRow.csf_minus);
  if (csfRaw == null) {
    return {
      ...base,
      angleSi: roundHalfToEvenStep(angleSiRaw, 0.1),
      missing: 'missing Table G CSF',
    };
  }

  const casRaw = Math.abs(angleSiRaw) * csfRaw;
  const siteRaw = angleSiRaw + casRaw;
  return {
    ...base,
    angleSi: roundHalfToEvenStep(angleSiRaw, 0.1),
    csf: roundHalfToEvenStep(csfRaw, 0.001),
    cas: roundHalfToEvenStep(casRaw, 0.1),
    siteRaw: roundHalfToEvenStep(siteRaw, 0.1),
    site: roundHalfToEvenStep(siteRaw, 1),
    source: 'computed',
  };
}

export function computeLiveSiteDataFromTableG({ tableGData, chartRange, targetAltitude, gunAltitude, curve = 0 } = {}) {
  const tableGRow = lookupTableGAtRange(tableGData, chartRange, curve);
  return computeSiteData({ chartRange, targetAltitude, gunAltitude, tableGRow, curve });
}

function lookupTableIDeflCorr(tableIData = [], { latitude, range, azimuth }) {
  const rows = (Array.isArray(tableIData) ? tableIData : []).map(normalizeTableIRow).filter(Boolean);
  const lat = asNumber(latitude);
  const rg = asNumber(range);
  const az = normalizeMils(azimuth);
  if (!rows.length || lat == null || rg == null || az == null) return null;

  const latBracket = bracketValues(rows.map(row => row.latitude), lat);
  if (!latBracket) return null;

  const valueAtLat = (latValue) => {
    const latRows = rows.filter(row => row.latitude === latValue);
    const rangeBracket = bracketValues(latRows.map(row => row.range), rg);
    if (!rangeBracket) return null;

    const valueAtRange = (rangeValue) => {
      const rangeRows = latRows.filter(row => row.range === rangeValue);
      const azBracket = bracketValues(rangeRows.map(row => row.azimuth), az);
      if (!azBracket) return null;
      const lo = rangeRows.find(row => row.azimuth === azBracket[0]);
      const hi = rangeRows.find(row => row.azimuth === azBracket[1]);
      return interpolatePair(
        lo ? { x: lo.azimuth, y: lo.deflCorr } : null,
        hi ? { x: hi.azimuth, y: hi.deflCorr } : null,
        az
      );
    };

    const loValue = valueAtRange(rangeBracket[0]);
    const hiValue = valueAtRange(rangeBracket[1]);
    return interpolatePair(
      loValue == null ? null : { x: rangeBracket[0], y: loValue },
      hiValue == null ? null : { x: rangeBracket[1], y: hiValue },
      rg
    );
  };

  const loLatValue = valueAtLat(latBracket[0]);
  const hiLatValue = valueAtLat(latBracket[1]);
  const interpolated = interpolatePair(
    loLatValue == null ? null : { x: latBracket[0], y: loLatValue },
    hiLatValue == null ? null : { x: latBracket[1], y: hiLatValue },
    lat
  );
  return interpolated == null ? null : roundHalfToEvenStep(interpolated, 0.1);
}

export function extractMetFromDA3677(metData, lineNumber = DEFAULT_MET_LINE) {
  const zones = metData?.zones || [];
  const wantedLine = String(lineNumber || DEFAULT_MET_LINE).padStart(2, '0');
  const zone = zones.find(z => String(z.lineNumber ?? '').padStart(2, '0') === wantedLine) || zones[0] || {};
  const windDirDeg = (zone.windDir ?? 0) * 10;
  const windDirMils = normalizeMils((windDirDeg * 6400) / 360);
  const windSpeed = zone.windSpeed ?? 0;
  const temp = normalizeMetTemperature(zone.temperature);
  const airTempPercent = temp.airTempPercent;
  const pressure = zone.pressure ?? 1013;
  const airDensityPercent = Math.round((pressure / 1013.25) * 100);
  return {
    windDirectionMils: windDirMils,
    windSpeed,
    airTempPercent,
    airDensityPercent,
    propellantTempF: 70,
    mvVariationMps: 0,
    projectileWeightSquares: 0,
    _metLineNumber: wantedLine,
    _windDirMils: windDirMils,
    _metTemperatureRaw: temp.raw,
    _metTemperatureKelvin: temp.kelvin,
    _tempNormalizationSource: temp.source,
    _airTempPct: airTempPercent,
    _airDensityPct: airDensityPercent,
  };
}

export function getMissionFiringUnit(mission, firingUnits = []) {
  const unitId = firstPresent(
    mission?.cff?.firingUnit?.id,
    mission?.cff?.firingUnitId,
    mission?.fireOrder?.firingUnitId,
    mission?.computedData?.firingUnitId
  );
  return firingUnits.find(unit => unit.id === unitId) || mission?.cff?.firingUnit || null;
}

export function getMissionFiringPoint(mission, firingUnit, scenario = null, explicitFiringPointId = null) {
  const scenarioPoints = Array.isArray(scenario?.firingPoints) ? scenario.firingPoints : [];
  const setupCandidates = [
    ...(Array.isArray(mission?.firingPointSetups) ? mission.firingPointSetups : []),
    ...(Array.isArray(scenario?.missionFiringPointSetups)
      ? scenario.missionFiringPointSetups.filter(setup => String(setup?.missionId || '') === String(mission?.id || ''))
      : []),
  ];
  const firingPointId = firstPresent(
    explicitFiringPointId,
    mission?.computedData?.config?.firingPointId,
    mission?.fireOrder?.computationSnapshot?.controls?.firingPointId,
    mission?.fireOrder?.computationSetup?.firingPointId,
    mission?.fireOrder?.controls?.firingPointId,
    mission?.fireOrder?.firingPointId,
    setupCandidates.find(setup => setup?.computedData?.config?.firingPointId)?.computedData?.config?.firingPointId,
    setupCandidates.find(setup => setup?.firingPointId)?.firingPointId,
    firingUnit?.activeFiringPoint?.id,
    firingUnit?.activeFiringPointId
  );
  return scenarioPoints.find(point => String(point.id || '') === String(firingPointId || ''))
    || firingUnit?.activeFiringPoint
    || null;
}

export function getMissionChtRg(mission, firingUnits = [], scenario = null, explicitFiringPointId = null) {
  const firingUnit = getMissionFiringUnit(mission, firingUnits);
  const firingPoint = getMissionFiringPoint(mission, firingUnit, scenario, explicitFiringPointId);
  const origin = firingPoint || firingUnit;
  const cff = mission?.cff || {};
  if (
    origin?.easting != null && origin?.northing != null
    && cff.targetEasting != null && cff.targetNorthing != null
  ) {
    const polar = pol(
      expandScenarioGridCoord(origin.easting),
      expandScenarioGridCoord(origin.northing),
      expandScenarioGridCoord(cff.targetEasting),
      expandScenarioGridCoord(cff.targetNorthing),
    );
    if (polar?.distanceMeters != null) return Math.round(polar.distanceMeters);
  }

  const savedRange = firstPresent(
    mission?.computedData?.chartData?.chartRange,
    mission?.computedData?.chartRange,
    mission?.computedData?.shd?.range,
    mission?.computedData?.range,
    mission?.computedData?.tableReadings?.range,
    mission?.fireOrder?.chartRange,
    mission?.fireOrder?.range
  );
  return savedRange != null && savedRange !== '' ? savedRange : null;
}

export function getMissionCas(mission) {
  return firstPresent(
    mission?.computedData?.siteData?.cas,
    mission?.computedData?.siteData?.casRaw,
    mission?.computedData?.cas
  );
}

export function getRegistrationAdjQe(rc, meta = null) {
  const data = rc?.data || meta?.regCorr?.data || {};
  const inputAdjQe = Array.isArray(data.inputs)
    ? data.inputs.find(([label]) => String(label || '').toUpperCase().includes('ADJ QE'))?.[1]
    : null;
  return firstPresent(
    data.registration?.adjQe,
    data.snapshot?.registration?.adjQe,
    data.snapshot?.diagramData?.dhd?.qe,
    data.snapshot?.dhd?.qe,
    data.diagramData?.dhd?.qe,
    data.precisionReferenceRound?.newQe,
    inputAdjQe,
    data.dhd?.qe,
    meta?.regAdjQe,
    data.shd?.qe
  );
}

export function getRegistrationFiringUnitId(rc, meta = null) {
  const data = rc?.data || meta?.regCorr?.data || {};
  return firstPresent(
    rc?.firingUnitId,
    meta?.firingUnitId,
    meta?.regCorr?.firingUnitId,
    data.firingConditions?.firingUnitId
  );
}

export function getRegistrationCas(rc, meta = null, sourceMission = null) {
  const data = rc?.data || meta?.regCorr?.data || {};
  return firstPresent(
    meta?.cas,
    data.siteData?.cas,
    data.source?.cas,
    data.snapshot?.siteData?.cas,
    sourceMission?.computedData?.siteData?.cas
  );
}

export function getRegistrationAol(rc, meta = null, sourceMission = null) {
  const data = rc?.data || meta?.regCorr?.data || {};
  return firstPresent(
    meta?.aol,
    data.source?.aol,
    data.source?.directionGunToTarget,
    data.chartData?.gridAzimuth,
    sourceMission?.computedData?.chartData?.gridAzimuth
  );
}

export function getAvgMvv(unit) {
  const mvvs = Array.isArray(unit?.gunMvvs) ? unit.gunMvvs : [];
  const valid = mvvs
    .map(item => (item && typeof item === 'object' ? item.mvv : item))
    .filter(value => value !== '' && value != null && Number.isFinite(Number(value)))
    .map(Number);
  if (valid.length === 0) return null;
  return valid.reduce((s, v) => s + Number(v), 0) / valid.length;
}

export async function computeMetCorrection({
  mode,
  scenario,
  missions = [],
  firingUnits = [],
  regCorr = null,
  metMsg = null,
  selectedBattery = null,
  selectedGaugeMission = null,
  selectedGaugeFiringPointId = null,
  selectedConcurrentRecord = null,
  effectiveGaugeChtRg = null,
  metVeCharge = null,
  propellantTempF = 70,
  fallbackBatteryMvv = null,
  previousComputeMeta = null,
} = {}) {
  if (!['concurrent', 'metVE', 'subsequent'].includes(mode)) {
    throw new Error('Unsupported Met correction mode');
  }
  if (!metMsg) throw new Error('เลือก Met Message ก่อน');
  if (mode === 'concurrent' && !regCorr) throw new Error('เลือก Precision Registration ก่อน');
  if (mode === 'subsequent' && !selectedConcurrentRecord) throw new Error('เลือก Concurrent Met ก่อน');
  if (mode === 'metVE' && !selectedGaugeFiringPointId) throw new Error('เลือก FP ก่อน');
  if (mode === 'subsequent' && !selectedGaugeFiringPointId) throw new Error('เลือก FP สำหรับ Gauge Point ก่อน');
  if (mode === 'metVE' && !selectedGaugeMission) throw new Error('เลือก TGT LIST ก่อน');
  if (mode === 'subsequent' && !selectedGaugeMission) throw new Error('เลือก CFF สำหรับ Gauge Point Range ก่อน');

  const selectedGaugeChtRg = getMissionChtRg(selectedGaugeMission, firingUnits, scenario, selectedGaugeFiringPointId);
  const gaugeRange = firstPresent(effectiveGaugeChtRg, selectedGaugeChtRg);
  if ((mode === 'metVE' || mode === 'subsequent') && (gaugeRange == null || gaugeRange === '')) {
    throw new Error(mode === 'metVE' ? 'คำนวณระยะ FP -> TGT ไม่ได้' : 'CFF ที่เลือกยังไม่มี CHT RG');
  }

  const effectiveRegCorr = mode === 'subsequent'
    ? selectedConcurrentRecord?.computeMeta?.regCorr
    : regCorr;
  const gaugeMissionComputed = selectedGaugeMission?.computedData || {};
  const gaugeFiringConditions = {
    weaponType: firstPresent(gaugeMissionComputed.weaponType, gaugeMissionComputed.config?.weaponType),
    charge: firstPresent(mode === 'metVE' ? metVeCharge : null, gaugeMissionComputed.charge, gaugeMissionComputed.config?.charge),
    curve: firstPresent(gaugeMissionComputed.curve, gaugeMissionComputed.config?.curve),
  };
  const fc = mode === 'metVE' ? gaugeFiringConditions : (effectiveRegCorr?.data?.firingConditions || {});
  const shd = mode === 'metVE'
    ? { range: gaugeRange, df: firstPresent(gaugeMissionComputed.chartData?.chartDeflection, gaugeMissionComputed.chartData?.deflection, gaugeMissionComputed.shd?.df) }
    : (effectiveRegCorr?.data?.shd || {});
  const regAdjQe = getRegistrationAdjQe(effectiveRegCorr);

  const { data: tables } = await api.get('/firing-tables', {
    params: { weaponType: fc.weaponType || undefined, charge: fc.charge || undefined },
  });
  const fMeta = (tables || []).find(item => item.tableType === 'F') || tables?.[0] || null;
  const aMeta = (tables || []).find(isTableA) || null;
  const eMeta = (tables || []).find(isTableE) || null;
  const gMeta = (tables || []).find(isTableG) || null;
  const iMeta = (tables || []).find(isTableI) || null;
  const jMeta = (tables || []).find(isTableJ) || null;
  const bMeta = (tables || []).find(isTableB) || null;
  const kMeta = (tables || []).find(isTableK) || null;
  const firingTableId = fMeta?.id ?? null;
  if (!firingTableId) throw new Error('ไม่พบ Firing Table — ตรวจสอบ weapon type / charge ของ Registration');

  const [
    tableEResponse,
    tableFResponse,
    tableGResponse,
    tableIResponse,
    tableJResponse,
    tableAResponse,
    tableBResponse,
    tableKResponse,
  ] = await Promise.all([
    eMeta?.id ? api.get(`/firing-tables/${eMeta.id}`) : Promise.resolve({ data: null }),
    fMeta?.id ? api.get(`/firing-tables/${fMeta.id}`) : Promise.resolve({ data: null }),
    gMeta?.id ? api.get(`/firing-tables/${gMeta.id}`) : Promise.resolve({ data: null }),
    iMeta?.id ? api.get(`/firing-tables/${iMeta.id}`) : Promise.resolve({ data: null }),
    jMeta?.id ? api.get(`/firing-tables/${jMeta.id}`) : Promise.resolve({ data: null }),
    mode === 'concurrent' && aMeta?.id ? api.get(`/firing-tables/${aMeta.id}`) : Promise.resolve({ data: null }),
    mode === 'metVE' && bMeta?.id ? api.get(`/firing-tables/${bMeta.id}`) : Promise.resolve({ data: null }),
    mode === 'metVE' && kMeta?.id ? api.get(`/firing-tables/${kMeta.id}`) : Promise.resolve({ data: null }),
  ]);

  let selectedMetLineNo = DEFAULT_MET_LINE;
  let metLineSource = null;
  let metLineLookup = null;
  if (mode === 'concurrent') {
    if (!aMeta?.id) throw new Error('ไม่พบ Table A สำหรับเลือก Line No จาก ADJ QE');
    selectedMetLineNo = findMetLineNoFromTableA(tableAResponse?.data?.data, regAdjQe);
    if (!selectedMetLineNo) throw new Error('ADJ QE ไม่เข้า range ของ Table A — เลือก Line No ไม่ได้');
    metLineSource = 'tableA-adj-qe';
  } else if (mode === 'subsequent') {
    selectedMetLineNo = selectedConcurrentRecord?.computeMeta?.metLineNumber || DEFAULT_MET_LINE;
    metLineSource = 'source-concurrent';
  }

  const tableIData = tableIResponse?.data?.data || null;
  const tableEData = tableEResponse?.data?.data || null;
  const tableFData = tableFResponse?.data?.data || null;
  const tableGData = tableGResponse?.data?.data || null;
  const tableJData = tableJResponse?.data?.data || null;
  const tableBData = tableBResponse?.data?.data || null;
  const tableKData = tableKResponse?.data?.data || null;
  const chartRange = (mode === 'subsequent' || mode === 'metVE') ? (Number(gaugeRange) || 0) : (Number(shd.range) || 0);
  const chartDeflection = Number(shd.df) || 3200;
  const regFiringUnitId = getRegistrationFiringUnitId(effectiveRegCorr);
  const regFiringUnit = firingUnits.find(unit => unit.id === regFiringUnitId) || null;
  const selectedGaugeFiringUnit = getMissionFiringUnit(selectedGaugeMission, firingUnits);
  const selectedGaugeFiringPoint = getMissionFiringPoint(selectedGaugeMission, selectedGaugeFiringUnit, scenario, selectedGaugeFiringPointId);
  const effectiveGaugeFiringUnit = selectedBattery || selectedGaugeFiringUnit;
  const effectiveGaugePosition = mode === 'metVE'
    ? (selectedGaugeFiringPoint || selectedBattery || selectedGaugeFiringUnit)
    : (selectedGaugeFiringPoint || effectiveGaugeFiringUnit);
  const altSourceUnit = mode === 'subsequent'
    ? (effectiveGaugePosition || regFiringUnit)
    : mode === 'metVE'
      ? (selectedBattery || effectiveGaugePosition)
      : regFiringUnit;
  const gunAlt = Number(firstPresent(altSourceUnit?.altitude, scenario?.gunAltitude, 0));
  const sourceMissionId = effectiveRegCorr?.sourceMissionId || effectiveRegCorr?.data?.source?.missionId || null;
  const sourceMission = mode === 'metVE'
    ? selectedGaugeMission
    : (missions || []).find(mission => mission.id === sourceMissionId) || null;
  const aol = firstPresent(
    effectiveRegCorr?.data?.source?.aol,
    effectiveRegCorr?.data?.source?.directionGunToTarget,
    sourceMission?.computedData?.chartData?.gridAzimuth,
    effectiveRegCorr?.data?.chartData?.gridAzimuth
  );
  const selectedGaugeTargetAlt = firstPresent(
    selectedGaugeMission?.cff?.targetAltitude,
    selectedGaugeMission?.computedData?.targetAltitude,
    selectedGaugeMission?.computedData?.input?.targetAltitude
  );
  const targetAlt = Number(firstPresent(
    (mode === 'subsequent' || mode === 'metVE') ? selectedGaugeTargetAlt : null,
    effectiveRegCorr?.data?.source?.targetAltitude,
    sourceMission?.cff?.targetAltitude,
    sourceMission?.computedData?.targetAltitude,
    sourceMission?.computedData?.input?.targetAltitude,
    gunAlt
  ));
  const tableCurve = firstPresent(
    fc.curve,
    sourceMission?.computedData?.curve,
    sourceMission?.computedData?.config?.curve,
    effectiveRegCorr?.data?.source?.curve,
    effectiveRegCorr?.data?.firingConditions?.curve,
    0
  );
  if (mode === 'metVE') {
    if (!bMeta?.id || !Array.isArray(tableBData)) {
      throw new Error('ไม่พบ Table B สำหรับหา Met Line No ของ MET+VE');
    }
    if (!kMeta?.id || !Array.isArray(tableKData)) {
      throw new Error('ไม่พบ Table K สำหรับหา Met Line No ของ MET+VE');
    }
    const tableKLine = lookupTableKAtRange(tableKData, chartRange, tableCurve);
    if (!tableKLine) {
      throw new Error(`CHT RG ${chartRange} ไม่อยู่ใน range ของ Table K สำหรับ Curve ${tableCurve}`);
    }
    const tableBLine = lookupMetLineFromTableB(tableBData, tableKLine.height_trajectory_base_m);
    if (!tableBLine) {
      throw new Error(`HEIGHT_TRAJECTORY_BASE_M ${Number(tableKLine.height_trajectory_base_m).toFixed(1)} ไม่อยู่ใน range ของ Table B`);
    }
    selectedMetLineNo = tableBLine.met_line;
    metLineSource = 'tableK-tableB';
    metLineLookup = {
      chtRg: chartRange,
      curve: tableKLine.curve,
      tableKHeightTrajectoryBaseM: tableKLine.height_trajectory_base_m,
      tableBHeightTrajectoryBaseM: tableBLine.height_trajectory_base_m,
      tableBMetLine: tableBLine.met_line,
    };
  }
  const carriedGaugePointCas = getMissionCas(selectedGaugeMission);
  const registrationCas = getRegistrationCas(effectiveRegCorr, null, sourceMission);
  const tableGRow = (mode === 'subsequent' || mode === 'metVE')
    ? lookupTableGAtRange(tableGData, chartRange, tableCurve)
    : null;
  const computedSiteData = (mode === 'subsequent' || mode === 'metVE')
    ? computeSiteData({ chartRange, targetAltitude: targetAlt, gunAltitude: gunAlt, tableGRow, curve: tableCurve })
    : null;
  const casSource = (mode === 'subsequent' || mode === 'metVE')
    ? carriedGaugePointCas != null && carriedGaugePointCas !== ''
      ? 'carried'
      : computedSiteData?.cas != null
        ? 'computed'
        : registrationCas != null && registrationCas !== ''
          ? 'registration-fallback'
          : null
    : null;
  const cas = (mode === 'subsequent' || mode === 'metVE')
    ? firstPresent(carriedGaugePointCas, computedSiteData?.cas, registrationCas)
    : registrationCas;
  const siteData = (mode === 'subsequent' || mode === 'metVE')
    ? {
        ...(computedSiteData || {}),
        cas,
        source: casSource,
        carriedCas: carriedGaugePointCas ?? null,
        computedCas: computedSiteData?.cas ?? null,
        registrationCas: registrationCas ?? null,
      }
    : effectiveRegCorr?.data?.siteData || null;
  const gaugePointCas = (mode === 'subsequent' || mode === 'metVE') ? cas : null;
  const projectileWeight = Number(firstPresent(sourceMission?.computedData?.config?.selectedWeight, 2));
  const projectileWeightSquares = Number.isFinite(projectileWeight) ? projectileWeight - 2 : 0;

  const metObj = extractMetFromDA3677(metMsg?.metData, selectedMetLineNo);
  if (mode === 'concurrent' || mode === 'metVE' || mode === 'subsequent') {
    metObj.propellantTempF = Number(firstPresent(propellantTempF, 70));
  }
  metObj.projectileWeightSquares = projectileWeightSquares;
  const avgMvv = mode === 'metVE' || mode === 'subsequent'
    ? firstPresent(getAvgMvv(selectedBattery), fallbackBatteryMvv)
    : null;
  if ((mode === 'metVE' || mode === 'subsequent') && avgMvv != null) metObj.mvVariationMps = avgMvv;

  const fuzeRaw = (fc.fuze || '').toUpperCase();
  const fuzeType = fuzeRaw.includes('TIME') ? 'TIME'
    : fuzeRaw.includes('PROX') || fuzeRaw.includes('VT') ? 'PROX'
      : 'QUICK';

  const posConstants = mode === 'subsequent'
    ? {
        posDfCorr: selectedConcurrentRecord?.concurrentMetValues?.posDfCorr?.value
          ?? selectedConcurrentRecord?.computeMeta?.concurrentMetValues?.posDfCorr?.value ?? 0,
        posVe: selectedConcurrentRecord?.concurrentMetValues?.posVe?.value
          ?? selectedConcurrentRecord?.computeMeta?.concurrentMetValues?.posVe?.value ?? 0,
        posFuzeCorr: selectedConcurrentRecord?.concurrentMetValues?.posFuzeCorr?.value
          ?? selectedConcurrentRecord?.computeMeta?.concurrentMetValues?.posFuzeCorr?.value ?? 0,
      }
    : mode === 'metVE'
      ? { posDfCorr: 0, posVe: 0, posFuzeCorr: 0 }
      : undefined;

  const { data: result } = await api.post(mode === 'subsequent' ? '/compute/subsequent-met' : '/compute/concurrent-met', {
    firingTableId,
    chartRange,
    chartDeflection,
    targetAltitude: targetAlt,
    gunAltitude: gunAlt,
    met: {
      windDirectionMils: metObj.windDirectionMils,
      windSpeed: metObj.windSpeed,
      airTempPercent: metObj.airTempPercent,
      airDensityPercent: metObj.airDensityPercent,
      propellantTempF: metObj.propellantTempF,
      mvVariationMps: metObj.mvVariationMps,
      projectileWeightSquares: metObj.projectileWeightSquares,
    },
    fuzeType,
    ...(posConstants ? { posConstants } : {}),
  });

  const step1 = result.steps?.find(step => step.step === 1)?.output || {};
  const parsedMetGroups = parseMetGroups(buildMetGroups(metMsg?.metData || {}, selectedMetLineNo));
  const tableILatitude = latGroupRoundedTo10(parsedMetGroups.locationLat);
  const directionOfFireRaw = asNumber(shd.df) == null || asNumber(aol) == null
    ? (result.chartDeflection ?? chartDeflection)
    : normalizeMils(4400 - asNumber(shd.df) + asNumber(aol));
  const directionOfFire100 = normalizeMils(roundHalfToEvenStep(directionOfFireRaw, 100));
  const tableFCol5AtChtRg = firstPresent(step1.delta_range_per_mil, step1.deltaRangePerMil);
  const casCompRangeRaw = divideValues(asNumber(cas) == null ? null : asNumber(cas) * 100, tableFCol5AtChtRg, 0.1);
  const casCompRange = roundHalfToEvenStep(casCompRangeRaw, 10);
  const tableIEntryRange = asNumber(casCompRange) == null || asNumber(shd.range) == null
    ? null
    : asNumber(casCompRange) + asNumber(shd.range);
  const rotationDeflCorr = lookupTableIDeflCorr(tableIData, {
    latitude: tableILatitude,
    range: tableIEntryRange,
    azimuth: directionOfFire100,
  });

  const meta = {
    regCorr: effectiveRegCorr,
    regCorrectionId: effectiveRegCorr?.id || null,
    firingUnitId: firstPresent(altSourceUnit?.id, regFiringUnitId, effectiveRegCorr?.firingUnitId, null),
    firingUnitCallSign: formatFiringUnitName(altSourceUnit) || effectiveRegCorr?.data?.firingConditions?.firingUnitCallSign || null,
    regAdjQe,
    metLineNumber: selectedMetLineNo,
    metLineSource,
    metLineLookup,
    metMessageId: metMsg?.id || null,
    metData: { ...(metMsg?.metData || {}), ...metObj, _metLineNumber: selectedMetLineNo },
    mode,
    avgMvv,
    metVeCharge: mode === 'metVE' ? fc.charge : null,
    firingConditions: mode === 'metVE' ? fc : undefined,
    batteryMvv: mode === 'metVE'
      ? avgMvv
      : firstPresent(fc.batteryMvv, effectiveRegCorr?.data?.firingConditions?.batteryMvv, previousComputeMeta?.batteryMvv),
    targetAlt,
    gunAlt,
    siteData,
    altBtry: gunAlt,
    gaugePointMissionId: (mode === 'subsequent' || mode === 'metVE') ? selectedGaugeMission?.id || null : null,
    gaugePointMissionLabel: (mode === 'subsequent' || mode === 'metVE') ? missionDisplayName(selectedGaugeMission) : null,
    gaugePointRange: (mode === 'subsequent' || mode === 'metVE') ? chartRange : null,
    gaugePointFiringUnitId: (mode === 'subsequent' || mode === 'metVE') ? effectiveGaugeFiringUnit?.id || null : null,
    gaugePointFiringUnitCallSign: (mode === 'subsequent' || mode === 'metVE') ? formatFiringUnitName(effectiveGaugeFiringUnit) || null : null,
    gaugePointFiringPointId: (mode === 'subsequent' || mode === 'metVE') ? selectedGaugeFiringPoint?.id || null : null,
    gaugePointFiringPointName: (mode === 'subsequent' || mode === 'metVE') ? selectedGaugeFiringPoint?.name || null : null,
    gaugePointBatteryAltitude: (mode === 'subsequent' || mode === 'metVE') ? gunAlt : null,
    gaugePointTargetAltitude: (mode === 'subsequent' || mode === 'metVE') ? targetAlt : null,
    gaugePointCas: (mode === 'subsequent' || mode === 'metVE') ? gaugePointCas ?? null : null,
    cas,
    aol,
    cffDirectionGunToTarget: (mode === 'subsequent' || mode === 'metVE') ? (() => {
      const fu = effectiveGaugePosition;
      const tgt = selectedGaugeMission;
      if (!fu?.easting || !fu?.northing || !tgt?.cff?.targetEasting || !tgt?.cff?.targetNorthing) return null;
      const polar = pol(
        expandScenarioGridCoord(fu.easting),
        expandScenarioGridCoord(fu.northing),
        expandScenarioGridCoord(tgt.cff.targetEasting),
        expandScenarioGridCoord(tgt.cff.targetNorthing),
      );
      return normalizeMils(firstPresent(tgt?.computedData?.chartData?.gridAzimuth, polar?.directionMils));
    })() : null,
    totalDeflectionCorrection: firstPresent(
      effectiveRegCorr?.data?.lazyZ?.totalDeflectionCorrection,
      effectiveRegCorr?.data?.factors?.totalDeflectionCorrection,
      effectiveRegCorr?.data?.lazyZ?.totalDeflectionLabel,
      effectiveRegCorr?.data?.factors?.totalDeflectionLabel
    ),
    projectileWeight,
    projectileWeightSquares,
    rotationCorrection: {
      value: rotationDeflCorr,
      latitude: tableILatitude,
      range: tableIEntryRange,
      azimuth: directionOfFire100,
      rawAzimuth: directionOfFireRaw,
      source: 'Table I defl_corr',
      missing: rotationDeflCorr == null,
    },
    tableIData,
    tableEData,
    tableFData,
    tableGData,
    tableJData,
    curve: tableCurve,
    ...(posConstants ? {
      posConstants,
      posConstantsDisplay: mode === 'subsequent'
        ? {
            posDfCorr: selectedConcurrentRecord?.concurrentMetValues?.posDfCorr?.display
              ?? selectedConcurrentRecord?.computeMeta?.concurrentMetValues?.posDfCorr?.display ?? '',
            posVe: selectedConcurrentRecord?.concurrentMetValues?.posVe?.display
              ?? selectedConcurrentRecord?.computeMeta?.concurrentMetValues?.posVe?.display ?? '',
            posFuzeCorr: selectedConcurrentRecord?.concurrentMetValues?.posFuzeCorr?.display
              ?? selectedConcurrentRecord?.computeMeta?.concurrentMetValues?.posFuzeCorr?.display ?? '',
          }
        : {
            posDfCorr: 'L 0.0',
            posVe: '+0.0',
            posFuzeCorr: '+0.0',
          },
    } : {}),
    ...(mode === 'subsequent' && posConstants ? {
      sourceConcurrentRecord: selectedConcurrentRecord ? {
        id: selectedConcurrentRecord.id,
        metDtg: formatDtgStamp(selectedConcurrentRecord.savedAt || selectedConcurrentRecord.metDtg),
        regLabel: selectedConcurrentRecord.regLabel,
        batteryMvv: firstPresent(
          selectedConcurrentRecord.computeMeta?.batteryMvv,
          selectedConcurrentRecord.computeMeta?.regCorr?.data?.firingConditions?.batteryMvv
        ),
      } : null,
    } : {}),
  };

  return { result, meta };
}

export function buildMetCorrectionRecord({
  result,
  meta,
  metMessages = [],
  firingUnits = [],
  selectedBattery = null,
  selectedGaugeMission = null,
  concurrentMetValues = null,
  totalCorrections = null,
  activeRecord = null,
} = {}) {
  if (!result || !meta) return null;
  const lazyZSnapshot = totalCorrections?.lazyZSnapshot
    || meta.lazyZSnapshot
    || activeRecord?.computeMeta?.lazyZSnapshot
    || null;
  const battery = selectedBattery
    || firingUnits.find(u => u.id === meta.firingUnitId)
    || null;
  const metBatteryName = battery ? (battery.unitName || battery.shortName || battery.callSign || '').trim() : null;
  const metChargeRaw = meta.metVeCharge
    || meta.firingConditions?.charge
    || meta.regCorr?.charge
    || meta.regCorr?.data?.firingConditions?.charge
    || meta.sourceConcurrentRecord?.charge
    || null;
  const metCharge = metChargeRaw ? String(metChargeRaw).replace(/^CHG\s*/i, '') : null;
  const metLazyZ = totalCorrections?.lazyZSnapshot?.diagramData;
  const lazyZRg = metLazyZ?.dhd?.range;
  const lazyZEl = metLazyZ?.dhd?.el;
  const lazyZTi = metLazyZ?.dhd?.ti;
  const regDhd = meta.regCorr?.data?.dhd
    || meta.regCorr?.data?.snapshot?.diagramData?.dhd
    || meta.regCorr?.data?.snapshot?.dhd
    || meta.regCorr?.data?.diagramData?.dhd
    || {};
  const s9Out = result.steps?.find(s => s.step === 9)?.output || {};
  const concurrentEl = result.result?.elevation;
  const concurrentTi = result.result?.fuzeSetting;
  const concurrentRg = result.chartRange != null
    ? Math.round((result.chartRange + (s9Out.totalRangeCorr ?? 0)) / 10) * 10
    : null;
  const metRgSource = meta.mode === 'concurrent' ? regDhd.range : lazyZRg;
  const metElSource = meta.mode === 'concurrent' ? regDhd.el : lazyZEl;
  const metTiSource = meta.mode === 'concurrent' ? firstPresent(regDhd.ti, regDhd.fs) : lazyZTi;
  const metRg = metRgSource != null
    ? String(Math.round(Number(metRgSource) / 10) * 10)
    : result.entryRange != null
      ? String(Math.round(result.entryRange / 10) * 10)
      : (concurrentRg != null ? String(concurrentRg) : null);
  const metEl = (metElSource != null ? metElSource : result.adjElevation != null ? result.adjElevation : concurrentEl) != null
    ? String(Math.round(metElSource ?? result.adjElevation ?? concurrentEl))
    : null;
  const metTi = (metTiSource != null ? metTiSource : result.adjFs != null ? result.adjFs : concurrentTi) != null
    ? Number(metTiSource ?? result.adjFs ?? concurrentTi).toFixed(1)
    : null;
  const metGftLabel = [
    metBatteryName,
    metCharge ? `CHG ${metCharge}` : null,
    metRg ? `RG ${metRg}` : null,
    metEl ? `EL ${metEl}` : null,
    metTi ? `TI ${metTi}` : null,
  ].filter(Boolean).join(' ') || null;
  const correctionIdentity = buildCorrectionIdentity({
    sourceType: meta.mode,
    firingUnit: battery ? {
      id: battery.id,
      unitName: battery.unitName,
      shortName: battery.shortName,
      callSign: battery.callSign,
    } : {
      id: meta.firingUnitId || null,
      unitName: metBatteryName,
    },
    weaponType: meta.firingConditions?.weaponType || meta.regCorr?.weaponType || meta.regCorr?.data?.firingConditions?.weaponType || null,
    charge: metChargeRaw,
    curve: meta.curve,
    projectile: meta.firingConditions?.projectile || meta.regCorr?.projectile || meta.regCorr?.data?.firingConditions?.projectile || null,
    fuze: meta.firingConditions?.fuze || meta.regCorr?.fuze || meta.regCorr?.data?.firingConditions?.fuze || null,
    missionId: meta.gaugePointMissionId || meta.regCorr?.sourceMissionId || meta.regCorr?.data?.source?.missionId || null,
    targetNumber: selectedGaugeMission?.targetNumber || meta.gaugePointMissionLabel || meta.regCorr?.data?.source?.targetNumber || null,
    metMessageId: meta.metMessageId || null,
    registrationCorrectionId: meta.regCorrectionId || meta.regCorr?.id || null,
    savedAt: new Date().toISOString(),
    range: metRgSource ?? metRg,
    elevation: metElSource ?? metEl,
    time: metTiSource ?? metTi,
  });
  const recordComputeMeta = {
    ...meta,
    ...(concurrentMetValues ? { concurrentMetValues } : {}),
    ...(totalCorrections ? { totalCorrections, metVeTotals: totalCorrections } : {}),
    ...(lazyZSnapshot ? { lazyZSnapshot } : {}),
    gftLabel: metGftLabel,
    correctionIdentity,
  };
  return {
    id: activeRecord?.id || crypto.randomUUID(),
    savedAt: new Date().toISOString(),
    mode: meta.mode,
    metDtg: formatDtgStamp(new Date()),
    regLabel: meta.regCorr
      ? `#${meta.regCorr.data?.registration?.sequence} ${meta.regCorr.data?.registration?.dtg || ''}`
      : null,
    batteryName: metBatteryName,
    avgMvv: meta.avgMvv,
    computeResult: result,
    computeMeta: recordComputeMeta,
    concurrentMetValues,
    totalCorrections,
    metVeTotals: totalCorrections,
    lazyZSnapshot,
  };
}

export function buildMetRecordPayload(record) {
  return {
    mode: record.mode,
    metDtg: formatDtgStamp(record.metDtg || record.savedAt || new Date()) || null,
    regLabel: record.regLabel ?? null,
    batteryName: record.batteryName ?? null,
    avgMvv: record.avgMvv ?? null,
    computeResult: record.computeResult,
    computeMeta: record.computeMeta,
  };
}
