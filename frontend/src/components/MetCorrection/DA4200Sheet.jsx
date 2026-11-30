import { useEffect, useRef } from 'react';
import { buildMetGroups, parseMetGroups } from './metMessageGroups';
import { expressRange10m } from '../../utils/military';
import DtgText from '../common/DtgText';
import { buildLazyZDiagramSvg } from '../ComputationPanel/LazyZDiagram';

/* helpers */
function getStep(steps, n) {
  return steps?.find(s => s.step === n)?.output ?? {};
}
function v(val, unit = '') {
  if (val == null || val === '') return '';
  return unit ? `${val} ${unit}` : String(val);
}
function signed(n) {
  if (n == null) return '';
  return n >= 0 ? `+${n}` : String(n);
}
function formatSigned(value, step = 1) {
  const rounded = roundHalfToEvenStep(value, step);
  if (rounded == null) return '';
  return rounded >= 0 ? `+${displayNumber(rounded)}` : displayNumber(rounded);
}
function formatSignedFixed(value, step = 1, digits = 1) {
  const rounded = roundHalfToEvenStep(value, step);
  if (rounded == null) return '';
  const text = Math.abs(rounded).toFixed(digits);
  return rounded >= 0 ? `+${text}` : `-${text}`;
}
function pm(n) {
  if (n == null || n === 0) return { plus: '', minus: '' };
  return n > 0 ? { plus: String(Math.abs(n)), minus: '' } : { plus: '', minus: String(Math.abs(n)) };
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
function normalizeMils(value) {
  if (value == null || value === '') return null;
  return ((Math.round(Number(value)) % 6400) + 6400) % 6400;
}
function firstPresent(...values) {
  return values.find(value => value != null && value !== '');
}
function asNumber(value) {
  if (value == null || value === '') return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}
function floorFuzeCorrectionEntry(value) {
  const numeric = asNumber(value);
  return numeric == null ? null : Math.floor(numeric);
}
function addValues(...values) {
  const numeric = values.map(asNumber);
  if (numeric.some(value => value == null)) return null;
  return numeric.reduce((sum, value) => sum + value, 0);
}
function addValuesWithBlankAsZero(requiredValue, optionalValue) {
  const required = asNumber(requiredValue);
  if (required == null) return null;
  return required + (asNumber(optionalValue) ?? 0);
}
function subtractValues(left, right) {
  const l = asNumber(left);
  const r = asNumber(right);
  if (l == null || r == null) return null;
  return l - r;
}
function divideValues(left, right, step = 0.1) {
  const l = asNumber(left);
  const r = asNumber(right);
  if (l == null || r == null || r === 0) return null;
  return roundHalfToEvenStep(l / r, step);
}
function splitSigned(value) {
  const numeric = asNumber(value);
  if (numeric == null || numeric === 0) return { plus: '', minus: '' };
  return numeric > 0 ? { plus: String(Math.abs(numeric)), minus: '' } : { plus: '', minus: String(Math.abs(numeric)) };
}
function displayNumber(value) {
  if (value == null || value === '') return '';
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return String(value);
  return Number.isInteger(numeric) ? String(numeric) : String(Number(numeric.toFixed(1)));
}
function formatFourDigitMils(value) {
  const numeric = asNumber(value);
  if (numeric == null) return '';
  return String(Math.trunc(Math.abs(numeric))).padStart(4, '0');
}
function metGroupNumber(value) {
  const digits = String(value ?? '').replace(/\D/g, '');
  return digits === '' ? null : Number(digits);
}
function roundedTo10(value) {
  const numeric = asNumber(value);
  return numeric == null ? null : roundHalfToEvenStep(numeric, 10);
}
function roundEntryRangeForTable(value) {
  const numeric = asNumber(value);
  return numeric == null ? null : roundHalfToEvenStep(numeric, 100);
}
function latGroupRoundedTo10(latGroup) {
  const numeric = metGroupNumber(latGroup);
  if (numeric == null) return null;
  return roundedTo10(numeric / 10);
}
function metDecimalHourToHhmm(timeGroup) {
  const raw = String(timeGroup ?? '').replace(/\D/g, '');
  if (!raw) return '';
  const digits = raw.padStart(3, '0').slice(-3);
  const hour = Number(digits.slice(0, 2));
  const tenths = Number(digits.slice(2, 3));
  if (!Number.isFinite(hour) || !Number.isFinite(tenths)) return '';
  const minutes = Math.round((tenths / 10) * 60);
  const normalizedHour = (hour + Math.floor(minutes / 60)) % 24;
  const normalizedMinutes = minutes % 60;
  return `${String(normalizedHour).padStart(2, '0')}${String(normalizedMinutes).padStart(2, '0')}`;
}
function decodeMetThreeDigitDecimal(value) {
  const raw = String(value ?? '').replace(/\D/g, '');
  if (!raw) return '';
  const digits = raw.padStart(3, '0').slice(-3);
  const zone = Number(digits.slice(0, 1));
  const decimal = Number(digits.slice(1, 3)) / 10;
  if (!Number.isFinite(zone) || !Number.isFinite(decimal)) return '';
  const base = zone === 9 ? 90 : 100 + (zone * 10);
  return (base + decimal).toFixed(1);
}
function metWindDirToHundreds(value) {
  const raw = String(value ?? '').replace(/\D/g, '');
  if (!raw) return '';
  const digits = raw.padStart(2, '0').slice(-2);
  return String(Number(digits) * 100);
}
function findMetLine(metData, lineNumber) {
  const zones = Array.isArray(metData?.zones) ? metData.zones : [];
  const wanted = String(lineNumber ?? '').padStart(2, '0');
  return zones.find(zone => String(zone.lineNumber ?? '').padStart(2, '0') === wanted) || {};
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
function interpolatePair(a, b, target) {
  if (a == null || b == null) return null;
  if (a.x === b.x) return a.y;
  return Number(a.y) + ((Number(b.y) - Number(a.y)) * ((Number(target) - a.x) / (b.x - a.x)));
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
function tableFField(row, ...keys) {
  for (const key of keys) {
    if (row?.[key] != null && row[key] !== '') return Number(row[key]);
  }
  return null;
}
function tableEField(row, ...keys) {
  for (const key of keys) {
    if (row?.[key] != null && row[key] !== '') return Number(row[key]);
  }
  return null;
}
function normalizeTableERow(row) {
  const tempF = tableEField(row, 'temp_f', 'TEMP_F', 'Temp_F', 'TempF', 'tempF');
  const deltaMv = tableEField(row, 'delta_mv_ms', 'DELTA_V_MS', 'DeltaMV_ms', 'DeltaMV', 'deltaMv');
  const curve = tableEField(row, 'curve', 'Curve');
  if (!Number.isFinite(tempF) || !Number.isFinite(deltaMv)) return null;
  return { temp_f: tempF, delta_mv_ms: deltaMv, curve: Number.isFinite(curve) ? curve : 0 };
}
function lookupTableEAtTemp(tableEData = [], tempF, curve = null) {
  const target = asNumber(tempF);
  const wantedCurve = curve == null || curve === '' ? null : String(curve);
  const rows = (Array.isArray(tableEData) ? tableEData : [])
    .map(normalizeTableERow)
    .filter(Boolean)
    .filter(row => wantedCurve == null || String(row.curve ?? 0) === wantedCurve)
    .sort((a, b) => a.temp_f - b.temp_f);
  if (!rows.length || target == null) return { row: null, lo: null, hi: null };
  if (target <= rows[0].temp_f) return { row: { ...rows[0], temp_f: target }, lo: rows[0], hi: rows[0] };
  if (target >= rows[rows.length - 1].temp_f) return { row: { ...rows[rows.length - 1], temp_f: target }, lo: rows[rows.length - 1], hi: rows[rows.length - 1] };
  let lo = rows[0];
  let hi = rows[rows.length - 1];
  for (let i = 0; i < rows.length - 1; i += 1) {
    if (rows[i].temp_f <= target && target <= rows[i + 1].temp_f) {
      lo = rows[i];
      hi = rows[i + 1];
      break;
    }
  }
  if (lo.temp_f === hi.temp_f) return { row: { ...lo }, lo, hi };
  const t = (target - lo.temp_f) / (hi.temp_f - lo.temp_f);
  const deltaMv = lo.delta_mv_ms + t * (hi.delta_mv_ms - lo.delta_mv_ms);
  return { row: { temp_f: target, delta_mv_ms: deltaMv, curve: lo.curve }, lo, hi };
}
function normalizeTableFRow(row) {
  const range = tableFField(row, 'range', 'Range(m)', 'Range');
  if (!Number.isFinite(range)) return null;
  return {
    range,
    curve: tableFField(row, 'curve', 'Curve'),
    delta_range_per_mil: tableFField(row, 'delta_range_per_mil', 'DeltaRangePerMil', 'RangeChangePerMil', 'DR/MIL', 'Col5'),
    elevation_mils: tableFField(row, 'elevation_mils', 'Elevation(mil)', 'Elevation'),
    fuze_setting_graze: tableFField(row, 'fuze_setting_graze', 'FuzeSetting(sec)', 'FuzeSetting', 'FS'),
    drift_mils: tableFField(row, 'drift_mils', 'Drift(mil)', 'Drift'),
    col9_crosswind: tableFField(row, 'col9_crosswind', 'CrossWind', 'XW'),
    col10_mv_decrease: tableFField(row, 'col10_mv_decrease', 'RngCorr_MV_Dec(m)', 'MV_Dec'),
    col11_mv_increase: tableFField(row, 'col11_mv_increase', 'RngCorr_MV_Inc(m)', 'MV_Inc'),
    col12_headwind: tableFField(row, 'col12_headwind', 'RngCorr_HeadWind(m)', 'HeadWind'),
    col13_tailwind: tableFField(row, 'col13_tailwind', 'RngCorr_TailWind(m)', 'TailWind'),
    col14_temp_decrease: tableFField(row, 'col14_temp_decrease', 'RngCorr_AirTemp_Dec(m)', 'AirTemp_Dec'),
    col15_temp_increase: tableFField(row, 'col15_temp_increase', 'RngCorr_AirTemp_Inc(m)', 'AirTemp_Inc'),
    col16_density_decrease: tableFField(row, 'col16_density_decrease', 'RngCorr_AirDens_Dec(m)', 'AirDens_Dec'),
    col17_density_increase: tableFField(row, 'col17_density_increase', 'RngCorr_AirDens_Inc(m)', 'AirDens_Inc'),
    col18_weight_decrease: tableFField(row, 'col18_weight_decrease', 'RngCorr_ProjWt_Dec(m)', 'ProjWt_Dec'),
    col19_weight_increase: tableFField(row, 'col19_weight_increase', 'RngCorr_ProjWt_Inc(m)', 'ProjWt_Inc'),
  };
}
function lookupTableFAtRange(tableFData = [], range, curve = null) {
  const target = asNumber(range);
  const wantedCurve = curve == null || curve === '' ? null : String(curve);
  const rows = (Array.isArray(tableFData) ? tableFData : [])
    .map(normalizeTableFRow)
    .filter(Boolean)
    .filter(row => wantedCurve == null || String(row.curve ?? 0) === wantedCurve)
    .sort((a, b) => a.range - b.range);
  if (!rows.length || target == null) return { row: null, lo: null, hi: null };
  if (target < rows[0].range || target > rows[rows.length - 1].range) return { row: null, lo: rows[0], hi: rows[rows.length - 1] };
  let lo = rows[0];
  let hi = rows[rows.length - 1];
  for (let i = 0; i < rows.length - 1; i += 1) {
    if (rows[i].range <= target && target <= rows[i + 1].range) {
      lo = rows[i];
      hi = rows[i + 1];
      break;
    }
  }
  if (lo.range === hi.range) return { row: { ...lo }, lo, hi };
  const t = (target - lo.range) / (hi.range - lo.range);
  const interp = (key) => {
    const lv = Number(lo[key]);
    const hv = Number(hi[key]);
    if (!Number.isFinite(lv) || !Number.isFinite(hv)) return null;
    return lv + t * (hv - lv);
  };
  return {
    row: {
      range: target,
      curve: lo.curve,
      delta_range_per_mil: interp('delta_range_per_mil'),
      elevation_mils: interp('elevation_mils'),
      fuze_setting_graze: interp('fuze_setting_graze'),
      drift_mils: interp('drift_mils'),
      col9_crosswind: interp('col9_crosswind'),
      col10_mv_decrease: interp('col10_mv_decrease'),
      col11_mv_increase: interp('col11_mv_increase'),
      col12_headwind: interp('col12_headwind'),
      col13_tailwind: interp('col13_tailwind'),
      col14_temp_decrease: interp('col14_temp_decrease'),
      col15_temp_increase: interp('col15_temp_increase'),
      col16_density_decrease: interp('col16_density_decrease'),
      col17_density_increase: interp('col17_density_increase'),
      col18_weight_decrease: interp('col18_weight_decrease'),
      col19_weight_increase: interp('col19_weight_increase'),
    },
    lo,
    hi,
  };
}
function lookupTableFAtElevation(tableFData = [], elevation, curve = null) {
  const target = asNumber(elevation);
  const wantedCurve = curve == null || curve === '' ? null : String(curve);
  const rows = (Array.isArray(tableFData) ? tableFData : [])
    .map(normalizeTableFRow)
    .filter(Boolean)
    .filter(row => wantedCurve == null || String(row.curve ?? 0) === wantedCurve)
    .filter(row => Number.isFinite(row.elevation_mils))
    .sort((a, b) => a.elevation_mils - b.elevation_mils);
  if (!rows.length || target == null) return { row: null, lo: null, hi: null };
  if (target < rows[0].elevation_mils || target > rows[rows.length - 1].elevation_mils) return { row: null, lo: rows[0], hi: rows[rows.length - 1] };
  let lo = rows[0];
  let hi = rows[rows.length - 1];
  for (let i = 0; i < rows.length - 1; i += 1) {
    if (rows[i].elevation_mils <= target && target <= rows[i + 1].elevation_mils) {
      lo = rows[i];
      hi = rows[i + 1];
      break;
    }
  }
  if (lo.elevation_mils === hi.elevation_mils) return { row: { ...lo }, lo, hi };
  const t = (target - lo.elevation_mils) / (hi.elevation_mils - lo.elevation_mils);
  const interp = (key) => {
    const lv = Number(lo[key]);
    const hv = Number(hi[key]);
    if (!Number.isFinite(lv) || !Number.isFinite(hv)) return null;
    return lv + t * (hv - lv);
  };
  return {
    row: {
      range: interp('range'),
      curve: lo.curve,
      elevation_mils: target,
      fuze_setting_graze: interp('fuze_setting_graze'),
      drift_mils: interp('drift_mils'),
    },
    lo,
    hi,
  };
}
function tableJField(row, ...keys) {
  for (const key of keys) {
    if (row?.[key] != null && row[key] !== '') return Number(row[key]);
  }
  return null;
}
function normalizeTableJRow(row) {
  const fuzeSetting = tableJField(row, 'fuze_setting', 'FuzeSetting', 'FuzeSetting(sec)', 'FS');
  if (!Number.isFinite(fuzeSetting)) return null;
  return {
    fuze_setting: fuzeSetting,
    fs_mv_dec: tableJField(row, 'fs_mv_dec', 'FS_MV_Dec', 'MV_Dec'),
    fs_mv_inc: tableJField(row, 'fs_mv_inc', 'FS_MV_Inc', 'MV_Inc'),
    fs_headwind: tableJField(row, 'fs_headwind', 'FS_HeadWind', 'HeadWind'),
    fs_tailwind: tableJField(row, 'fs_tailwind', 'FS_TailWind', 'TailWind'),
    fs_temp_dec: tableJField(row, 'fs_temp_dec', 'FS_AirTemp_Dec', 'AirTemp_Dec', 'TEMP DEC'),
    fs_temp_inc: tableJField(row, 'fs_temp_inc', 'FS_AirTemp_Inc', 'AirTemp_Inc', 'TEMP INC'),
    fs_dens_dec: tableJField(row, 'fs_dens_dec', 'FS_AirDens_Dec', 'AirDens_Dec', 'DEN DEC'),
    fs_dens_inc: tableJField(row, 'fs_dens_inc', 'FS_AirDens_Inc', 'AirDens_Inc', 'DEN INC'),
    fs_wt_dec: tableJField(row, 'fs_wt_dec', 'FS_ProjWt_Dec', 'ProjWt_Dec'),
    fs_wt_inc: tableJField(row, 'fs_wt_inc', 'FS_ProjWt_Inc', 'ProjWt_Inc'),
  };
}
function lookupTableJAtFuzeSetting(tableJData = [], fuzeSetting) {
  const target = asNumber(fuzeSetting);
  const rows = (Array.isArray(tableJData) ? tableJData : []).map(normalizeTableJRow).filter(Boolean).sort((a, b) => a.fuze_setting - b.fuze_setting);
  if (!rows.length || target == null) return { row: null, lo: null, hi: null };
  if (target < rows[0].fuze_setting || target > rows[rows.length - 1].fuze_setting) return { row: null, lo: rows[0], hi: rows[rows.length - 1] };
  const exact = rows.find(row => row.fuze_setting === target);
  if (exact) return { row: { ...exact }, lo: exact, hi: exact };
  let lo = rows[0];
  let hi = rows[rows.length - 1];
  for (let i = 0; i < rows.length - 1; i += 1) {
    if (rows[i].fuze_setting <= target && target <= rows[i + 1].fuze_setting) {
      lo = rows[i];
      hi = rows[i + 1];
      break;
    }
  }
  if (lo.fuze_setting === hi.fuze_setting) return { row: { ...lo }, lo, hi };
  const t = (target - lo.fuze_setting) / (hi.fuze_setting - lo.fuze_setting);
  const interp = (key) => {
    const lv = Number(lo[key]);
    const hv = Number(hi[key]);
    if (!Number.isFinite(lv) || !Number.isFinite(hv)) return null;
    return lv + t * (hv - lv);
  };
  return {
    row: {
      fuze_setting: target,
      fs_mv_dec: interp('fs_mv_dec'),
      fs_mv_inc: interp('fs_mv_inc'),
      fs_headwind: interp('fs_headwind'),
      fs_tailwind: interp('fs_tailwind'),
      fs_temp_dec: interp('fs_temp_dec'),
      fs_temp_inc: interp('fs_temp_inc'),
      fs_dens_dec: interp('fs_dens_dec'),
      fs_dens_inc: interp('fs_dens_inc'),
      fs_wt_dec: interp('fs_wt_dec'),
      fs_wt_inc: interp('fs_wt_inc'),
    },
    lo,
    hi,
  };
}
function tableCFromMils(value) {
  const mils = normalizeMils(value);
  if (mils == null) return { crosswind: null, rangeWind: null };
  const rad = (mils / 6400) * 2 * Math.PI;
  return {
    crosswind: Math.sin(rad),
    rangeWind: Math.cos(rad),
  };
}
function lrSelected(value) {
  const numeric = asNumber(value);
  if (numeric == null) return null;
  return numeric >= 0 ? 'L' : 'R';
}
function crosswindLrSelected(value) {
  const numeric = asNumber(value);
  if (numeric == null) return null;
  return numeric >= 0 ? 'R' : 'L';
}
function htSelected(value) {
  const numeric = asNumber(value);
  if (numeric == null) return null;
  return numeric >= 0 ? 'H' : 'T';
}
function diSelected(value) {
  const numeric = asNumber(value);
  if (numeric == null || numeric === 0) return null;
  return numeric < 0 ? 'D' : 'I';
}
function lrText(value, digits = 1) {
  const numeric = asNumber(value);
  if (numeric == null) return '';
  const side = numeric >= 0 ? 'L' : 'R';
  return `${side} ${Math.abs(numeric).toFixed(digits)}`;
}
function parseLateralCorrection(value) {
  const numeric = asNumber(value);
  if (numeric != null) return numeric;
  const text = String(value || '').trim();
  if (!text || text === '—') return null;
  if (text === 'ตรง') return 0;
  const thaiMatch = text.match(/^(ซ้าย|ขวา)\s+(-?\d+(?:\.\d+)?)/);
  if (thaiMatch) {
    const magnitude = Number(thaiMatch[2]);
    if (!Number.isFinite(magnitude)) return null;
    return thaiMatch[1] === 'ซ้าย' ? magnitude : -magnitude;
  }
  const lrMatch = text.match(/^(L|R)\s*\/?\s*(-?\d+(?:\.\d+)?)/i) || text.match(/^(L|R)\s+(-?\d+(?:\.\d+)?)/i);
  if (lrMatch) {
    const magnitude = Number(lrMatch[2]);
    if (!Number.isFinite(magnitude)) return null;
    return lrMatch[1].toUpperCase() === 'L' ? magnitude : -magnitude;
  }
  return null;
}
function choiceValue(value, options, selected, digits = 1) {
  const numeric = asNumber(value);
  return (
    <CorrectionChoiceValue
      value={numeric == null ? '' : Math.abs(numeric).toFixed(digits)}
      options={options}
      selected={selected}
    />
  );
}
function signedChoiceValue(value, options, selected, digits = 1, sign = null) {
  const numeric = asNumber(value);
  const absValue = numeric == null ? '' : Math.abs(numeric).toFixed(digits);
  const signedValue = absValue === '' ? '' : `${sign === '-' ? '-' : '+'}${absValue}`;
  return (
    <CorrectionChoiceValue
      value={signedValue}
      options={options}
      selected={selected}
    />
  );
}
function signedSplitValue(value, { showZero = false } = {}) {
  const numeric = asNumber(value);
  if (numeric == null) return { plus: '', minus: '' };
  if (numeric === 0) return showZero ? { plus: '0', minus: '' } : { plus: '', minus: '' };
  return numeric > 0
    ? { plus: `+${displayNumber(Math.abs(numeric))}`, minus: '' }
    : { plus: '', minus: `-${displayNumber(Math.abs(numeric))}` };
}

/* ─── design tokens — edit here to restyle globally ─── */
const CELL_H = '40px';                              // ← cell height (all cells)
const BD     = '1px solid rgba(150,160,140,0.50)';
const C_VAL  = 'var(--fdc-yellow-value)';
const C_HL   = '#7A9A3A';
const C_LBL  = '#8A9A80';
const C_HDR  = 'var(--fdc-yellow-value)';
const C_NUM  = '#FF6B6B';

function entryRangeDisplay(raw, tableEntry) {
  const rawText = displayNumber(raw);
  if (!rawText) return '';
  const entryText = displayNumber(tableEntry);
  return (
    <>
      {rawText}
      {entryText ? <span style={{ color: C_NUM }}>({entryText})</span> : null}
    </>
  );
}

function SectionHdr({ title }) {
  return (
    <div style={{ borderBottom: BD, textAlign: 'center', padding: '3px 4px', fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-detail)', letterSpacing: 'var(--letter-spacing-label)', color: C_HDR, fontWeight: 700 }}>
      {title}
    </div>
  );
}

function numberedCell(n, style = {}) {
  if (n == null) return null;
  return (
    <span className="da4200-cell-number" style={{ position: 'absolute', top: '1px', right: '2px', fontSize: 'var(--font-size-micro)', color: C_NUM, fontFamily: 'var(--font-family-numeric)', lineHeight: 1, zIndex: 2, ...style }}>
      {n}
    </span>
  );
}

/* TH — table header cell */
const TH = ({ children, align = 'center', n }) => (
  <th style={{ border: BD, padding: '2px 4px', height: CELL_H, fontSize: 'var(--font-size-micro)', color: C_LBL, fontWeight: 700, textAlign: align, verticalAlign: 'middle', background: 'transparent', position: 'relative' }}>
    {numberedCell(n)}
    {children}
  </th>
);

/* TD — value table cell */
const TD = ({ children, color = C_VAL, align = 'center', colSpan, n, style = {}, comment = null, glow = false }) => (
  <td className={`da4200-comment-cell${glow ? ' da4200-output-glow' : ''}`} colSpan={colSpan} style={{ border: BD, padding: '2px 4px', height: CELL_H, fontFamily: 'var(--font-family-numeric)', fontSize: 'var(--font-size-value)', color, fontWeight: 600, textAlign: align, verticalAlign: 'middle', position: 'relative', ...style }}>
    {numberedCell(n, { zIndex: 1 })}
    {children}
    <CellComment>{comment}</CellComment>
  </td>
);

/* TDLabel — two-line label cell (left column of range/fuze tables) */
const TDLabel = ({ line1, line2, n }) => (
  <td style={{ border: BD, padding: 0, position: 'relative' }}>
    {numberedCell(n)}
    <div style={{ height: CELL_H, overflow: 'hidden', padding: '2px 4px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
      <div style={{ fontSize: 'var(--font-size-label)', color: C_LBL, fontWeight: 700, textTransform: 'uppercase', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{line1}</div>
      {line2 ? <div style={{ fontSize: 'var(--font-size-micro)', color: C_LBL, whiteSpace: 'nowrap' }}>{line2}</div> : null}
    </div>
  </td>
);

/* TC — labeled-value table cell (replaces Cell inside <table>) */
const CellComment = ({ children }) => {
  if (!children) return null;
  return (
    <div className="da4200-cell-comment">
      {children}
    </div>
  );
};

/* TC — labeled-value table cell (replaces Cell inside <table>) */
const TC = ({ label, value, hl = false, sub = '', n, colSpan, rowSpan, style = {}, comment = null, glow = false }) => (
  <td className={`da4200-comment-cell${glow ? ' da4200-output-glow' : ''}`} colSpan={colSpan} rowSpan={rowSpan} style={{ border: BD, padding: 0, position: 'relative', ...style }}>
    {numberedCell(n)}
    <div style={{ height: CELL_H, overflow: 'hidden', padding: '2px 4px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
      {label ? (
        <div style={{ fontSize: 'var(--font-size-label)', color: C_LBL, fontWeight: 600, textTransform: 'uppercase', lineHeight: 1.1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {label}{sub ? <span style={{ fontWeight: 400, marginLeft: '2px' }}>{sub}</span> : null}
        </div>
      ) : null}
      <div style={{ textAlign: 'center', fontFamily: 'var(--font-family-numeric)', fontSize: 'var(--font-size-value)', fontWeight: 700, color: hl ? C_HL : C_VAL, lineHeight: 1.2 }}>{value ?? ''}</div>
    </div>
    <CellComment>{comment}</CellComment>
  </td>
);

const SplitLabelValueCell = ({ label, value, n, colSpan, hl = false }) => (
  <td colSpan={colSpan} style={{ border: BD, padding: 0, position: 'relative' }}>
    {numberedCell(n)}
    <div style={{ height: CELL_H, display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
      <div style={{ borderRight: BD, padding: '2px 4px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: C_LBL, fontSize: 'var(--font-size-label)', fontWeight: 600, lineHeight: 1.1, textTransform: 'uppercase', textAlign: 'center' }}>
        {label}
      </div>
      <div style={{ padding: '2px 4px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: hl ? C_HL : C_VAL, fontFamily: 'var(--font-family-numeric)', fontSize: 'var(--font-size-value)', fontWeight: 700, lineHeight: 1.2, textAlign: 'center' }}>
        {value ?? ''}
      </div>
    </div>
  </td>
);

const CorrectionChoiceLabel = ({ options, selected }) => {
  const selectedValue = selected == null ? '' : String(selected).toUpperCase();
  const mark = (value) => {
    const isSelected = selectedValue === value;
    return isSelected ? (
      <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '18px', height: '18px', border: `1px solid ${C_HL}`, borderRadius: '999px', color: C_HL, fontWeight: 800, lineHeight: 1 }}>
        {value}
      </span>
    ) : (
      <span style={{ color: C_LBL, fontWeight: 700 }}>{value}</span>
    );
  };
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '3px' }}>
      {options.map((option, index) => (
        <span key={option} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '3px' }}>
          {index > 0 ? <span style={{ color: C_LBL, fontWeight: 700 }}>/</span> : null}
          {mark(option)}
        </span>
      ))}
    </span>
  );
};

const DirectionCircle = ({ dir }) => <CorrectionChoiceLabel options={['L', 'R']} selected={dir} />;

const LabeledCorrectionChoice = ({ title, options, selected }) => (
  <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}>
    <span>{title}</span>
    <CorrectionChoiceLabel options={options} selected={selected} />
  </span>
);

const CorrectionChoiceValue = ({ value, options, selected }) => (
  <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}>
    <CorrectionChoiceLabel options={options} selected={selected} />
    <span>{value ?? ''}</span>
  </span>
);

const FuzeChoiceValue = ({ value, options, selected }) => (
  <span style={{ display: 'grid', gridTemplateColumns: 'auto 1fr auto', alignItems: 'center', width: '100%', gap: '4px' }}>
    <span style={{ justifySelf: 'start' }}><CorrectionChoiceLabel options={options} selected={selected} /></span>
    <span style={{ justifySelf: 'center' }}>{value ?? ''}</span>
    <span />
  </span>
);

const ConcurrentValuesReporter = ({ mode, values, onChange, reportKey = null }) => {
  const lastSignatureRef = useRef('');
  const lastReportKeyRef = useRef(null);
  useEffect(() => {
    if (mode !== 'concurrent') {
      lastSignatureRef.current = '';
      lastReportKeyRef.current = null;
      return;
    }
    if (lastReportKeyRef.current !== reportKey) {
      lastSignatureRef.current = '';
      lastReportKeyRef.current = reportKey;
    }
    const signature = JSON.stringify({
      posDfCorr: values?.posDfCorr,
      posVe: values?.posVe,
      posFuzeCorr: values?.posFuzeCorr,
    });
    if (signature === lastSignatureRef.current) return;
    lastSignatureRef.current = signature;
    onChange?.(values);
  });
  return null;
};

const TotalCorrectionsReporter = ({ mode, values, onChange, reportKey = null }) => {
  const lastSignatureRef = useRef('');
  const lastReportKeyRef = useRef(null);
  useEffect(() => {
    if (mode !== 'metVE' && mode !== 'subsequent') {
      lastSignatureRef.current = '';
      lastReportKeyRef.current = null;
      return;
    }
    if (lastReportKeyRef.current !== reportKey) {
      lastSignatureRef.current = '';
      lastReportKeyRef.current = reportKey;
    }
    const signature = JSON.stringify({
      totRangeCorr: values?.totRangeCorr,
      totDfCorr: values?.totDfCorr,
      totFuzeCorr: values?.totFuzeCorr,
      rk: values?.rk,
      tk: values?.tk,
      dk: values?.dk,
      lazyZSnapshot: values?.lazyZSnapshot
        ? {
            mode: values.lazyZSnapshot.mode,
            diagramData: values.lazyZSnapshot.diagramData,
          }
        : null,
    });
    if (signature === lastSignatureRef.current) return;
    lastSignatureRef.current = signature;
    onChange?.(values);
  });
  return null;
};

/* TLC — two-line label value cell */
const TLC = ({ line1, line2, value, hl = false, n, colSpan, rowSpan }) => (
  <td colSpan={colSpan} rowSpan={rowSpan} style={{ border: BD, padding: 0, position: 'relative' }}>
    {numberedCell(n)}
    <div style={{ height: CELL_H, overflow: 'hidden', padding: '2px 4px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
      <div style={{ fontSize: 'var(--font-size-label)', color: C_LBL, fontWeight: 600, textTransform: 'uppercase', lineHeight: 1.1, whiteSpace: 'nowrap' }}>{line1}</div>
      <div style={{ fontSize: 'var(--font-size-label)', color: C_LBL, fontWeight: 400, lineHeight: 1.1, whiteSpace: 'nowrap' }}>{line2}</div>
      <div style={{ textAlign: 'center', fontFamily: 'var(--font-family-numeric)', fontSize: 'var(--font-size-value)', fontWeight: 700, color: hl ? C_HL : C_VAL }}>{value ?? ''}</div>
    </div>
  </td>
);

const VerticalSplitFormulaCell = ({ line1, line2, value, n, rowSpan = 2 }) => (
  <td rowSpan={rowSpan} style={{ border: BD, padding: 0, position: 'relative' }}>
    {numberedCell(n)}
    <div style={{ height: `calc(${CELL_H} * ${rowSpan})`, display: 'grid', gridTemplateRows: '1fr 1fr' }}>
      <div style={{ borderBottom: BD, padding: '2px 4px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
        <div style={{ fontSize: 'var(--font-size-label)', color: C_LBL, fontWeight: 600, textTransform: 'uppercase', lineHeight: 1.1, whiteSpace: 'nowrap' }}>{line1}</div>
        <div style={{ fontSize: 'var(--font-size-label)', color: C_LBL, fontWeight: 400, lineHeight: 1.1, whiteSpace: 'nowrap' }}>{line2}</div>
      </div>
      <div style={{ padding: '2px 4px', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', textAlign: 'center', fontFamily: 'var(--font-family-numeric)', fontSize: 'var(--font-size-value)', fontWeight: 700, color: C_VAL }}>
        {value ?? ''}
      </div>
    </div>
  </td>
);

/* SpacerTD — empty numbered filler cell */
const SpacerTD = ({ colSpan = 1, rowSpan, n }) => (
  <td colSpan={colSpan} rowSpan={rowSpan} style={{ border: BD, height: CELL_H, position: 'relative' }}>
    {numberedCell(n, { zIndex: 1 })}
  </td>
);

const DA4200LazyZSkeleton = ({ n, data = null }) => {
  const lazyZ = data?.lazyZ || {};
  const dhd = data?.dhd || {};
  const rangeValue = (value, fallback) => {
    if (value == null || value === '') return fallback;
    const expressed = expressRange10m(value);
    return expressed == null ? String(value) : String(expressed);
  };
  const fixedValue = (value, decimals, fallback) => (
    value == null || value === '' || !Number.isFinite(Number(value))
      ? fallback
      : Number(value).toFixed(decimals)
  );
  const lazyValues = {
    rangeAtAdjEl: rangeValue(lazyZ.rangeAtAdjEl, 'RG @ ELEV'),
    chgRg: rangeValue(dhd.range, 'CHG RG'),
    adjElev: fixedValue(dhd.el, 1, 'ADJ ELEV'),
    firstTi: fixedValue(firstPresent(dhd.ti, dhd.fs), 1, 'TI @ RG'),
    tiAtAdjEl: fixedValue(lazyZ.tiAtAdjEl, 1, 'TI @ ELEV'),
    rangeDiff: lazyZ.totalRangeCorrection == null ? '' : `ΔRG ${formatSigned(lazyZ.totalRangeCorrection, 1)}`,
    tiDiff: lazyZ.totalFuzeCorrection == null ? '' : `ΔTI ${formatSigned(lazyZ.totalFuzeCorrection, 0.1)}`,
  };

  const box = (x, y, _label, value) => (
    <g>
      <text x={x} y={y + 2} textAnchor="middle" dominantBaseline="middle" fill="var(--fdc-yellow-accent)" fontSize="16.4" fontFamily="var(--font-family-numeric)" fontWeight="800">
        {value}
      </text>
    </g>
  );

  return (
    <td colSpan={2} rowSpan={5} style={{ border: BD, height: `calc(${CELL_H} * 5)`, padding: 0, position: 'relative', verticalAlign: 'middle' }}>
      {numberedCell(n)}
      <svg viewBox="0 0 220 190" preserveAspectRatio="xMidYMid meet" style={{ display: 'block', width: '124%', height: '100%', marginLeft: '-12%', overflow: 'visible' }}>
        <line x1="4" y1="95" x2="110" y2="37" stroke="#2b6f93" strokeWidth="2.5" />
        <line x1="110" y1="50" x2="110" y2="82" stroke="#2b6f93" strokeWidth="2.5" />
        <line x1="110" y1="108" x2="110" y2="140" stroke="#2b6f93" strokeWidth="2.5" />
        <line x1="110" y1="153" x2="216" y2="95" stroke="#2b6f93" strokeWidth="2.5" />
        {lazyValues.rangeDiff ? (
          <text x="56" y="55" textAnchor="middle" fill="#e5e7eb" fontSize="16" fontFamily="var(--font-family-numeric)" fontWeight="800" transform="rotate(-29 56 55)">
            {lazyValues.rangeDiff}
          </text>
        ) : null}
        {lazyValues.tiDiff ? (
          <text x="165" y="138" textAnchor="middle" fill="#e5e7eb" fontSize="16" fontFamily="var(--font-family-numeric)" fontWeight="800" transform="rotate(-29 165 138)">
            {lazyValues.tiDiff}
          </text>
        ) : null}
        {box(110, 30, 'RG @ ELEV', lazyValues.rangeAtAdjEl)}
        {box(4, 95, 'CHG RG', lazyValues.chgRg)}
        {box(110, 95, 'ADJ ELEV', lazyValues.adjElev)}
        {box(216, 95, 'FIRST TI', lazyValues.firstTi)}
        {box(110, 160, 'TI @ ELEV', lazyValues.tiAtAdjEl)}
      </svg>
    </td>
  );
};

function compactCell(cell, value, display, source) {
  return { cell, value: value == null || value === '' ? null : value, display: display ?? '', source };
}

function signedDisplay(value, step = 1, digits = null) {
  const rounded = roundHalfToEvenStep(value, step);
  if (rounded == null) return '';
  if (digits != null) {
    const text = Math.abs(rounded).toFixed(digits);
    return rounded >= 0 ? `+${text}` : `-${text}`;
  }
  return rounded >= 0 ? `+${displayNumber(rounded)}` : displayNumber(rounded);
}

function splitProduct(value) {
  const numeric = asNumber(value);
  if (numeric == null || numeric === 0) return { plus: 0, minus: 0 };
  return numeric > 0 ? { plus: numeric, minus: 0 } : { plus: 0, minus: Math.abs(numeric) };
}

export function buildDa4200MetVeEvidence({
  computeResult,
  metData,
  computeMeta = {},
  targetAlt,
  gunAlt,
  avgMvv,
} = {}) {
  const steps = computeResult?.steps || [];
  const s1 = getStep(steps, 1);
  const fc = computeMeta?.firingConditions || {};
  const tableFCurve = firstPresent(computeMeta?.curve, computeMeta?.selectedCurve, fc.curve, 0);
  const preferredMetLineNumber = computeMeta?.metLineNumber || metData?._metLineNumber || '03';
  const metGroups = buildMetGroups(metData || {}, preferredMetLineNumber);
  const parsedMetGroups = parseMetGroups(metGroups);
  const selectedMetLineNumber = String(preferredMetLineNumber || parsedMetGroups.lineNumber || '03').padStart(2, '0');
  const selectedMetLine = findMetLine(metData, selectedMetLineNumber);
  const cellSourceMap = {};
  const setCell = (cellNumber, config) => { cellSourceMap[cellNumber] = config || {}; };
  const cellValue = (cellNumber) => cellSourceMap[cellNumber]?.value ?? null;
  const cellTableValue = (cellNumber) => cellSourceMap[cellNumber]?.tableValue ?? cellValue(cellNumber);

  const chartRangeValue = asNumber(firstPresent(
    computeMeta?.gaugePointRange,
    computeMeta?.specialCorrection?.chartRange,
    computeMeta?.siteData?.cell87ChtRg,
    computeMeta?.chartRange,
    computeResult?.chartRange
  ));
  const directionOfFireRaw = asNumber(firstPresent(
    computeMeta?.cffDirectionGunToTarget,
    computeMeta?.aol,
    computeMeta?.specialCorrection?.chartDeflection
  ));
  const directionOfFire100 = normalizeMils(roundHalfToEvenStep(directionOfFireRaw, 100));
  const selectedWindDirection = metWindDirToHundreds(firstPresent(selectedMetLine.windDir, parsedMetGroups.windDir));
  const windDirectionCell102 = selectedWindDirection === '' ? null : Number(selectedWindDirection);
  const rawChartWindDirection = windDirectionCell102 != null && directionOfFire100 != null
    ? Number(windDirectionCell102) - Number(directionOfFire100)
    : null;
  const adjustedWindDirection = rawChartWindDirection != null && rawChartWindDirection < 0
    ? Number(windDirectionCell102) + 6400
    : windDirectionCell102;
  const chartWindDirection = adjustedWindDirection != null && directionOfFire100 != null
    ? Number(adjustedWindDirection) - Number(directionOfFire100)
    : null;

  const btryAltRaw = firstPresent(computeMeta?.gaugePointBatteryAltitude, computeMeta?.altBtry, computeMeta?.gunAlt, gunAlt);
  const btryAltRounded = roundedTo10(btryAltRaw);
  const targetAltRaw = firstPresent(computeMeta?.gaugePointTargetAltitude, computeMeta?.targetAlt, targetAlt);
  const targetAltRounded = roundedTo10(targetAltRaw);
  const altMdp = metGroupNumber(parsedMetGroups.stationHeight) == null ? null : metGroupNumber(parsedMetGroups.stationHeight) * 10;
  const deltaH = subtractValues(btryAltRounded, altMdp);
  const airTempConversionRatio = deltaH != null ? ((Number(deltaH) * 6.5) / 2880.16).toFixed(4) : null;
  const airDensityConversionRatio = deltaH != null ? ((Number(deltaH) * 5.6) / 600).toFixed(4) : null;
  const airTempCell59 = airTempConversionRatio != null ? -Number(airTempConversionRatio) : null;
  const airDensityCell60 = airDensityConversionRatio != null ? -Number(airDensityConversionRatio) : null;
  const selectedAirTempRaw = firstPresent(selectedMetLine.temperature, parsedMetGroups.airTemp);
  const selectedAirDensityRaw = firstPresent(selectedMetLine.pressure, parsedMetGroups.airDensity);
  const decodedAirTemp = decodeMetThreeDigitDecimal(selectedAirTempRaw);
  const decodedAirDensity = decodeMetThreeDigitDecimal(selectedAirDensityRaw);
  const correctedAirTemp = decodedAirTemp !== '' && airTempCell59 != null ? (Number(decodedAirTemp) + airTempCell59).toFixed(1) : (decodedAirTemp || null);
  const correctedAirDensity = decodedAirDensity !== '' && airDensityCell60 != null ? (Number(decodedAirDensity) + airDensityCell60).toFixed(1) : (decodedAirDensity || null);

  const tableFAtCht = lookupTableFAtRange(computeMeta?.tableFData, chartRangeValue, tableFCurve).row || {};
  const tableFCol5AtChtRg = firstPresent(s1.delta_range_per_mil, s1.deltaRangePerMil, tableFAtCht.delta_range_per_mil);
  const cas = firstPresent(computeMeta?.siteData?.cas, computeMeta?.gaugePointCas, computeMeta?.cas, computeMeta?.specialCorrection?.cas);
  const casCompRange = roundHalfToEvenStep(divideValues(asNumber(cas) == null ? null : asNumber(cas) * 100, tableFCol5AtChtRg, 0.1), 10);

  setCell(4, { value: latGroupRoundedTo10(parsedMetGroups.locationLat) });
  setCell(7, { value: btryAltRounded });
  setCell(11, { value: altMdp });
  setCell(17, { value: targetAltRaw });
  setCell(19, { value: targetAltRounded });
  setCell(23, { value: 0 });
  setCell(27, { value: addValuesWithBlankAsZero(targetAltRounded, 0) });
  setCell(31, { value: btryAltRaw });
  setCell(35, { value: subtractValues(cellValue(27), cellValue(31)) });
  setCell(51, { value: selectedWindDirection });
  setCell(52, { value: firstPresent(selectedMetLine.windSpeed, parsedMetGroups.windSpeed) });
  setCell(53, { value: decodedAirTemp });
  setCell(54, { value: decodedAirDensity });
  setCell(55, { value: deltaH });
  setCell(65, { value: correctedAirTemp });
  setCell(66, { value: correctedAirDensity });
  setCell(85, { value: casCompRange });
  setCell(87, { value: chartRangeValue });
  const entryRaw = addValues(cellValue(85), cellValue(87));
  setCell(89, { value: entryRaw, tableValue: roundEntryRangeForTable(entryRaw) });
  setCell(102, { value: cellValue(51) });
  setCell(118, { value: directionOfFireRaw });
  setCell(120, { value: directionOfFire100 });
  setCell(126, {
    value: lookupTableIDeflCorr(computeMeta?.tableIData, {
      latitude: cellValue(4),
      range: cellTableValue(89),
      azimuth: cellValue(120),
    }),
  });

  const tableFEntryRow = lookupTableFAtRange(computeMeta?.tableFData, cellTableValue(89), tableFCurve).row || {};
  const liveTableC = tableCFromMils(chartWindDirection);
  setCell(135, { value: tableFEntryRow.drift_mils });
  setCell(136, { value: cellValue(52) });
  setCell(138, { value: liveTableC.crosswind });
  setCell(140, { value: asNumber(cellValue(136)) == null || asNumber(cellValue(138)) == null ? null : asNumber(cellValue(136)) * asNumber(cellValue(138)) });
  setCell(142, { value: tableFEntryRow.col9_crosswind });
  setCell(144, { value: asNumber(cellValue(140)) == null || asNumber(cellValue(142)) == null ? null : asNumber(cellValue(140)) * asNumber(cellValue(142)) });
  setCell(145, { value: cellValue(52) });
  setCell(147, { value: liveTableC.rangeWind });
  setCell(149, { value: asNumber(cellValue(145)) == null || asNumber(cellValue(147)) == null ? null : asNumber(cellValue(145)) * asNumber(cellValue(147)) });
  setCell(151, { value: roundHalfToEvenStep(cellValue(149), 1) });
  setCell(153, { value: addValues(cellValue(126), cellValue(135), cellValue(144)) });
  setCell(95, { value: 0 });
  setCell(105, { value: cellValue(153) });
  setCell(113, { value: addValues(cellValue(95), cellValue(105)) });

  const productWithUnit = (variation, unit) => {
    const vNum = asNumber(variation);
    const uNum = asNumber(unit);
    if (vNum == null || uNum == null) return null;
    return Math.abs(vNum) * Math.abs(uNum) * (uNum < 0 ? -1 : 1);
  };
  const rangeWindVariation = cellValue(151);
  const rangeUnitCorrection = roundHalfToEvenStep(htSelected(rangeWindVariation) === 'T' ? tableFEntryRow.col13_tailwind : tableFEntryRow.col12_headwind, 0.1);
  const airTempVariation = subtractValues(cellValue(65), 100);
  const airTempUnitCorrection = roundHalfToEvenStep(diSelected(airTempVariation) === 'D' ? tableFEntryRow.col14_temp_decrease : tableFEntryRow.col15_temp_increase, 0.1);
  const airDensityVariation = subtractValues(cellValue(66), 100);
  const airDensityUnitCorrection = roundHalfToEvenStep(diSelected(airDensityVariation) === 'D' ? tableFEntryRow.col16_density_decrease : tableFEntryRow.col17_density_increase, 0.1);
  const projectileWeight = firstPresent(computeMeta?.projectileWeight, 2);
  const projectileWeightVariation = subtractValues(projectileWeight, 2);
  const projectileWeightUnitCorrection = roundHalfToEvenStep(diSelected(projectileWeightVariation) === 'D' ? tableFEntryRow.col18_weight_decrease : tableFEntryRow.col19_weight_increase, 0.1);
  const rangeProducts = [
    productWithUnit(rangeWindVariation, rangeUnitCorrection),
    productWithUnit(airTempVariation, airTempUnitCorrection),
    productWithUnit(airDensityVariation, airDensityUnitCorrection),
    productWithUnit(projectileWeightVariation, projectileWeightUnitCorrection),
  ];
  const plusTotal = rangeProducts.reduce((sum, value) => sum + splitProduct(value).plus, 0);
  const minusTotal = rangeProducts.reduce((sum, value) => sum + splitProduct(value).minus, 0);
  const rangeDifference = rangeProducts.some((value) => value == null) ? null : roundHalfToEvenStep(Math.abs(plusTotal - minusTotal), 1);
  const metRangeCorrectionForVe = rangeDifference == null ? null : plusTotal >= minusTotal ? rangeDifference : -rangeDifference;
  setCell(223, { value: metRangeCorrectionForVe });

  const propTempF = metData?.propellantTempF ?? 70;
  const propTempMvChange = roundHalfToEvenStep(lookupTableEAtTemp(computeMeta?.tableEData, propTempF, tableFCurve).row?.delta_mv_ms, 0.1);
  const mvDecreaseUnitCorrection = asNumber(tableFEntryRow.col10_mv_decrease) == null ? null : roundHalfToEvenStep(Math.abs(asNumber(tableFEntryRow.col10_mv_decrease)), 0.1);
  const mvIncreaseUnitCorrection = asNumber(tableFEntryRow.col11_mv_increase) == null ? null : -roundHalfToEvenStep(Math.abs(asNumber(tableFEntryRow.col11_mv_increase)), 0.1);
  const batteryMvv = firstPresent(fc.batteryMvv, computeMeta?.batteryMvv, avgMvv);
  setCell(212, { value: roundHalfToEvenStep(addValues(0, batteryMvv), 0.1) });
  setCell(214, { value: mvDecreaseUnitCorrection });
  setCell(219, { value: propTempMvChange });
  setCell(221, { value: mvIncreaseUnitCorrection });
  setCell(226, { value: roundHalfToEvenStep(addValues(cellValue(212), cellValue(219)), 0.1) });
  const mvUnitChoice = asNumber(cellValue(226)) == null ? '' : asNumber(cellValue(226)) >= 0 ? 'Increase' : 'Decrease';
  const mvUnitCorrection = mvUnitChoice === 'Increase' ? cellValue(221) : mvUnitChoice === 'Decrease' ? cellValue(214) : null;
  const totalMvRangeRaw = asNumber(cellValue(226)) == null || asNumber(mvUnitCorrection) == null
    ? null
    : Math.abs(asNumber(cellValue(226))) * Math.abs(asNumber(mvUnitCorrection)) * (asNumber(mvUnitCorrection) < 0 ? -1 : 1);
  setCell(228, { value: mvUnitCorrection });
  setCell(230, { value: roundHalfToEvenStep(totalMvRangeRaw, 1) });
  setCell(237, { value: addValues(cellValue(223), cellValue(230)) });

  const totalRangeCorrectionRaw = cellValue(237);
  const totalRangeCorrectionRounded = roundHalfToEvenStep(totalRangeCorrectionRaw, 10);
  const firingRange = addValues(chartRangeValue, totalRangeCorrectionRounded);
  const tableFAtFiringRange = lookupTableFAtRange(computeMeta?.tableFData, firingRange, tableFCurve).row || {};
  const elevation = tableFAtFiringRange.elevation_mils == null ? null : roundHalfToEvenStep(tableFAtFiringRange.elevation_mils, 0.1);
  const siteValue = asNumber(computeMeta?.siteData?.site);
  const qeRaw = elevation == null || siteValue == null ? null : elevation + siteValue;
  const qe = roundHalfToEvenStep(qeRaw, 1);

  setCell(245, { value: tableFAtFiringRange.fuze_setting_graze });
  const tableJFuzeEntry = floorFuzeCorrectionEntry(cellValue(245));
  const tableJEntryRow = lookupTableJAtFuzeSetting(computeMeta?.tableJData, tableJFuzeEntry).row || {};
  const tableJProduct = (variation, selected, fields, fallbackZero = false) => {
    const field = selected ? fields[selected] : null;
    const unit = field ? tableJEntryRow[field] : (fallbackZero ? 0 : null);
    return productWithUnit(variation, unit);
  };
  const fuzeProducts = [
    tableJProduct(roundHalfToEvenStep(cellValue(226), 0.1), diSelected(cellValue(226)), { D: 'fs_mv_dec', I: 'fs_mv_inc' }),
    tableJProduct(cellValue(151), htSelected(cellValue(151)), { H: 'fs_headwind', T: 'fs_tailwind' }),
    tableJProduct(airTempVariation, diSelected(airTempVariation), { D: 'fs_temp_dec', I: 'fs_temp_inc' }),
    tableJProduct(airDensityVariation, diSelected(airDensityVariation), { D: 'fs_dens_dec', I: 'fs_dens_inc' }),
    tableJProduct(asNumber(projectileWeightVariation) ?? 0, diSelected(projectileWeightVariation), { D: 'fs_wt_dec', I: 'fs_wt_inc' }, true),
  ];
  const fuzePlusTotal = fuzeProducts.reduce((sum, value) => sum + splitProduct(value).plus, 0);
  const fuzeMinusTotal = fuzeProducts.reduce((sum, value) => sum + splitProduct(value).minus, 0);
  const fuzeDifference = fuzeProducts.some((value) => value == null) ? null : Math.abs(fuzePlusTotal - fuzeMinusTotal);
  const totalFuzeCorrection = fuzeDifference == null ? null : roundHalfToEvenStep(fuzePlusTotal >= fuzeMinusTotal ? fuzeDifference : -fuzeDifference, 0.1);
  setCell(300, { value: totalFuzeCorrection });
  setCell(307, { value: 0 });
  setCell(314, { value: addValues(cellValue(307), cellValue(300)) });

  const totalDeflectionCorrection = cellValue(113);
  const chartDeflection = asNumber(computeMeta?.specialCorrection?.chartDeflection);
  const deflection = chartDeflection == null || asNumber(totalDeflectionCorrection) == null
    ? null
    : normalizeMils(chartDeflection + asNumber(totalDeflectionCorrection));
  const totalCorrections = {
    totRangeCorr: compactCell(237, totalRangeCorrectionRaw, signedDisplay(totalRangeCorrectionRaw, 1, 1), 'DA4200 Cell 237: cell 223 + cell 230'),
    totDfCorr: compactCell(113, totalDeflectionCorrection, lrText(totalDeflectionCorrection, 1), 'DA4200 Cell 113: cell 95 + cell 105'),
    totFuzeCorr: compactCell(314, cellValue(314), formatSignedFixed(cellValue(314), 0.1, 1), 'DA4200 Cell 314: cell 307 + cell 300'),
  };
  return {
    mode: 'metVE',
    cells: {
      113: totalCorrections.totDfCorr,
      237: totalCorrections.totRangeCorr,
      314: totalCorrections.totFuzeCorr,
    },
    totalCorrections,
    finalData: {
      range: firingRange,
      entryRange: firingRange,
      totalRangeCorrection: totalRangeCorrectionRounded,
      totalRangeCorrectionRaw,
      totalDeflectionCorrection,
      totalFuzeCorrection: cellValue(314),
      elevation,
      site: siteValue,
      qe,
      qeRaw,
      deflection,
      tableFRangeUsed: firingRange,
      metVeCanonicalSource: 'da4200-cell237',
      metRangeCorrectionSource: 'da4200-cell237',
      rangeCorrectionSource: 'met-ve-cell237',
      rangeCorrectionLabel: 'DA4200 Cell 237',
      worksheetCells: {
        totalRangeCorrectionCell: 237,
        totalDeflectionCorrectionCell: 113,
        totalFuzeCorrectionCell: 314,
      },
    },
    evidence: {
      chartRange: chartRangeValue,
      cas,
      casCompRange,
      cell89Raw: entryRaw,
      cell89TableEntry: cellTableValue(89),
      entryRange: firingRange,
      tableFCurve,
      tableFEntryRange: cellTableValue(89),
      tableFRangeUsed: firingRange,
      metRangeCorrectionForVe,
      mvRangeCorrection: cellValue(230),
      propTempMvChange,
      subsequentDeltaV: cellValue(226),
    },
  };
}

const WRAP = { borderBottom: BD, marginBottom: '10px', paddingBottom: '26px' };
const TBL  = { width: '100%', borderCollapse: 'collapse' };

/* ══════════════════════════════════════════════════════════════════ */
export default function DA4200Sheet({ computeResult, regCorr, metData, mode, avgMvv, targetAlt, gunAlt, computeMeta = null, toolbar = null, onConcurrentValuesChange = null, onTotalCorrectionsChange = null, showCellNumbers = false }) {
  if (!computeResult) {
    return (
      <div className="h-full min-h-0 relative">
        {toolbar ? (
          <div style={{ position: 'absolute', top: '4px', right: '6px', zIndex: 5 }}>
            {toolbar}
          </div>
        ) : null}
        <div className="flex items-center justify-center h-full text-fdc-muted text-xs text-center px-4">
          เลือกข้อมูลและกด <span className="text-fdc-yellow-text font-bold mx-1">คำนวณ</span> เพื่อแสดง DA Form 4200
        </div>
      </div>
    );
  }

  const steps = computeResult.steps || [];
  const da4200Mode = mode === 'subsequent' ? 'subsequent' : mode === 'concurrent' ? 'concurrent' : 'metVE';
  const usesSubsequentLogic = da4200Mode === 'subsequent' || da4200Mode === 'metVE';
  const s1  = getStep(steps, 1);
  const s2  = getStep(steps, 2);
  const s4  = getStep(steps, 4);
  const s5  = getStep(steps, 5);
  const s6  = getStep(steps, 6);
  const s7  = getStep(steps, 7);
  const s9  = getStep(steps, 9);
  const s10 = getStep(steps, 10);
  const s11 = getStep(steps, 11);
  const s12 = getStep(steps, 12);
  const s13 = getStep(steps, 13);

  const rd  = regCorr?.data || {};
  const fc  = rd.firingConditions || {};
  const shd = {
    ...(rd.shd || {}),
    ...(usesSubsequentLogic && computeMeta?.gaugePointRange != null && computeMeta.gaugePointRange !== ''
      ? { range: computeMeta.gaugePointRange }
      : {}),
  };

  const preferredMetLineNumber = computeMeta?.metLineNumber || metData?._metLineNumber || '03';
  const metGroups = buildMetGroups(metData || {}, preferredMetLineNumber);
  const parsedMetGroups = parseMetGroups(metGroups);
  const selectedMetLineNumber = String(preferredMetLineNumber || parsedMetGroups.lineNumber || '03').padStart(2, '0');
  const z03 = findMetLine(metData, '03');
  const selectedMetLine = findMetLine(metData, selectedMetLineNumber);

  const drift       = s1.drift_mils ?? 0;
  const crossWind   = s4.crosswindMils ?? 0;
  const crosswindComponent = s4.crosswindComponent ?? null;
  const crossWindCorrFromCells = crosswindComponent != null && z03.windSpeed != null
    ? Number(z03.windSpeed) * Math.abs(Number(crosswindComponent))
    : null;
  const rangeWindComponent = s4.rangeWindComponent ?? null;
  const rangeWindCorrFromCells = rangeWindComponent != null && z03.windSpeed != null
    ? Number(z03.windSpeed) * Math.abs(Number(rangeWindComponent))
    : null;
  const metDeflCorr = drift + crossWind;

  const rwCorr         = s9.rangeWindCorr  ?? 0;
  const tpCorr         = s9.tempCorr       ?? 0;
  const dnCorr         = s9.densityCorr    ?? 0;
  const mvCorr         = s9.mvCorr         ?? 0;
  const totalRangeCorr = s9.totalRangeCorr ?? 0;

  const rw = pm(rwCorr); const tp = pm(tpCorr);
  const dn = pm(dnCorr); const wt = pm(s9.weightCorr ?? 0);

  const propTempF  = metData?.propellantTempF ?? 70;
  const mvFromProp = s7.mvFromPropTemp ?? 0;
  const deltaV     = s7.totalMvVariation ?? 0;
  const mvUnitCorr = mvCorr;
  const batteryMvv = firstPresent(fc.batteryMvv, computeMeta?.batteryMvv);
  const aol = firstPresent(computeMeta?.cffDirectionGunToTarget, computeMeta?.aol, rd.source?.aol, rd.source?.directionGunToTarget, rd.chartData?.gridAzimuth);
  const inputAdjQe = Array.isArray(rd.inputs)
    ? rd.inputs.find(([label]) => String(label || '').toUpperCase().includes('ADJ QE'))?.[1]
    : null;
  const registrationAdjQe = firstPresent(
    rd.registration?.adjQe,
    rd.snapshot?.registration?.adjQe,
    rd.snapshot?.diagramData?.dhd?.qe,
    rd.snapshot?.dhd?.qe,
    rd.diagramData?.dhd?.qe,
    rd.precisionReferenceRound?.newQe,
    inputAdjQe,
    rd.dhd?.qe,
    computeMeta?.regAdjQe,
    rd.shd?.qe
  );
  const directionOfFireRaw = asNumber(aol);
  const directionOfFire100 = normalizeMils(roundHalfToEvenStep(directionOfFireRaw, 100));
  const selectedWindDirection = metWindDirToHundreds(firstPresent(selectedMetLine.windDir, parsedMetGroups.windDir));
  const windDirectionCell102 = selectedWindDirection === '' ? null : Number(selectedWindDirection);
  const rawChartWindDirection = windDirectionCell102 != null && directionOfFire100 != null
    ? Number(windDirectionCell102) - Number(directionOfFire100)
    : null;
  const adjustedWindDirection = rawChartWindDirection != null && rawChartWindDirection < 0
    ? Number(windDirectionCell102) + 6400
    : windDirectionCell102;
  const chartWindDirection = adjustedWindDirection != null && directionOfFire100 != null
    ? Number(adjustedWindDirection) - Number(directionOfFire100)
    : null;

  const avgVe = batteryMvv != null && avgMvv != null
    ? ((Number(batteryMvv) + avgMvv) / 2).toFixed(2) : '';

  const btryAltRaw = firstPresent(computeMeta?.altBtry, computeMeta?.gunAlt, gunAlt);
  const btryAltRounded = roundedTo10(btryAltRaw);
  const altMdp = metGroupNumber(parsedMetGroups.stationHeight) == null ? null : metGroupNumber(parsedMetGroups.stationHeight) * 10;
  const btryMdpDelta = subtractValues(btryAltRounded, altMdp);
  const btryMdpSplit = splitSigned(btryMdpDelta);
  const targetAltRaw = firstPresent(
    rd.source?.targetAltitude,
    rd.source?.targetAlt,
    rd.dhd?.targetAltitude,
    rd.dhd?.targetAlt,
    computeMeta?.targetAlt,
    targetAlt
  );
  const hobRaw = null;
  const targetAltRounded = roundedTo10(targetAltRaw);
  const hobRounded = roundedTo10(hobRaw);
  const burstAltAuto = addValuesWithBlankAsZero(targetAltRounded, hobRounded);
  const burstTargetAboveGun = subtractValues(burstAltAuto, btryAltRaw);
  const cas = usesSubsequentLogic
    ? firstPresent(
        computeMeta?.siteData?.cas,
        computeMeta?.gaugePointCas,
        computeMeta?.cas,
        rd.siteData?.cas,
        rd.source?.cas,
        rd.snapshot?.siteData?.cas,
        rd.snapshot?.source?.cas,
        rd.snapshot?.diagramData?.siteData?.cas
      )
    : firstPresent(
        computeMeta?.cas,
        rd.siteData?.cas,
        rd.source?.cas,
        rd.snapshot?.siteData?.cas,
        rd.snapshot?.source?.cas,
        rd.snapshot?.diagramData?.siteData?.cas
      );
  const casSource = firstPresent(
    computeMeta?.siteData?.source,
    computeMeta?.siteData?.missing,
    usesSubsequentLogic && computeMeta?.gaugePointCas != null ? 'gauge point CAS' : null
  );
  const tableFCol5AtChtRg = firstPresent(s1.delta_range_per_mil, s1.deltaRangePerMil);
  const casCompRangeRaw = divideValues(asNumber(cas) == null ? null : asNumber(cas) * 100, tableFCol5AtChtRg, 0.1);
  const casCompRange = roundHalfToEvenStep(casCompRangeRaw, 10);
  const entryRange = addValues(casCompRange, shd.range);
  const deltaHBase = btryMdpDelta;
  const airTempConversionRatio = deltaHBase != null ? ((Number(deltaHBase) * 6.5) / 2880.16).toFixed(4) : null;
  const airDensityConversionRatio = deltaHBase != null ? ((Number(deltaHBase) * 5.6) / 600).toFixed(4) : null;
  const airTempCell59 = airTempConversionRatio != null ? -Number(airTempConversionRatio) : null;
  const airDensityCell60 = airDensityConversionRatio != null ? -Number(airDensityConversionRatio) : null;
  const selectedAirTempRaw = firstPresent(selectedMetLine.temperature, parsedMetGroups.airTemp);
  const selectedAirDensityRaw = firstPresent(selectedMetLine.pressure, parsedMetGroups.airDensity);
  const decodedAirTemp53 = decodeMetThreeDigitDecimal(selectedAirTempRaw);
  const correctedAirTemp = decodedAirTemp53 !== '' && airTempCell59 != null
    ? (Number(decodedAirTemp53) + airTempCell59).toFixed(1)
    : (decodedAirTemp53 || null);
  const decodedAirDensity54 = decodeMetThreeDigitDecimal(selectedAirDensityRaw);
  const correctedAirDensity = decodedAirDensity54 !== '' && airDensityCell60 != null
    ? (Number(decodedAirDensity54) + airDensityCell60).toFixed(1)
    : (decodedAirDensity54 || null);

  const buildBaseCells = () => ({
    1: { value: fc.charge, source: 'regCorr.data.firingConditions.charge' },
    2: { value: registrationAdjQe, source: 'Registration ADJ QE priority: registration.adjQe || snapshot/diagramData/newQe || dhd.qe' },
    3: { value: shd.range, source: usesSubsequentLogic ? 'selected CFF CHT RG from computeMeta.gaugePointRange' : 'regCorr.data.shd.range' },
    4: { value: latGroupRoundedTo10(parsedMetGroups.locationLat), source: 'MET group B1-B3 / 10 rounded to 10' },
    5: { value: btryAltRaw, source: 'registration firing unit altitude raw' },
    7: { value: btryAltRounded, source: 'cell 5 rounded to 10m' },
    11: { value: altMdp, source: 'MET group D1-D3 * 10' },
    13: { value: '', source: 'manual blank' },
    15: { value: btryMdpSplit.plus, source: 'cell 7 - cell 11 if positive' },
    16: { value: btryMdpSplit.minus, source: 'abs(cell 7 - cell 11) if negative' },
    17: { value: targetAltRaw, source: 'registration source mission target altitude' },
    19: { value: targetAltRounded, source: 'cell 17 rounded to 10m' },
    21: { value: '', source: 'manual blank' },
    23: { value: hobRounded, source: 'cell 21 rounded to 10m if available' },
    25: { value: '', source: 'manual blank' },
    27: { value: burstAltAuto, source: 'cell 19 + cell 23' },
    29: { value: btryAltRaw, source: 'registration firing unit altitude raw' },
    31: { value: btryAltRaw, source: 'same as cell 29' },
    33: { value: '', source: 'no filled value' },
    35: { value: burstTargetAboveGun, source: 'cell 27 - cell 31' },
    37: { value: parsedMetGroups.identification, source: 'MET group A1-A5' },
    39: { value: parsedMetGroups.octant, source: 'MET group A6' },
    41: { value: parsedMetGroups.areaUnit, source: 'MET group B1-B3 / B4-B6' },
    43: { value: parsedMetGroups.date, source: 'MET group C1-C2' },
    45: { value: metDecimalHourToHhmm(parsedMetGroups.time), source: 'MET group C3-C5 decimal hour to HHMM' },
    47: { value: altMdp, source: 'MET group D1-D3 * 10' },
    48: { value: decodeMetThreeDigitDecimal(parsedMetGroups.mdpPressure), source: 'MET group D4-D6 three-digit decimal decode' },
    49: { value: selectedMetLineNumber, source: 'selected MET line number' },
    51: { value: selectedWindDirection, source: 'selected line E3-E4 * 100' },
    52: { value: firstPresent(selectedMetLine.windSpeed, parsedMetGroups.windSpeed), source: 'selected line E5-E6' },
    53: { value: decodeMetThreeDigitDecimal(selectedAirTempRaw), source: 'selected line F1-F3 three-digit decimal decode' },
    54: { value: decodeMetThreeDigitDecimal(selectedAirDensityRaw), source: 'selected line F4-F6 three-digit decimal decode' },
    55: { value: deltaHBase, source: 'cells 15/16 delta H base' },
    59: { value: <CorrectionChoiceValue options={['+', '−']} selected={airTempCell59 != null ? (airTempCell59 >= 0 ? '+' : '−') : null} value={airTempCell59 != null ? Math.abs(airTempCell59).toFixed(1) : ''} />, source: '(cell 69) × −1' },
    60: { value: <CorrectionChoiceValue options={['+', '−']} selected={airDensityCell60 != null ? (airDensityCell60 >= 0 ? '+' : '−') : null} value={airDensityCell60 != null ? Math.abs(airDensityCell60).toFixed(1) : ''} />, source: '(cell 72) × −1' },
    61: { value: '', source: 'manual blank' },
    65: { value: correctedAirTemp, source: 'cell 53 combined with cell 59' },
    66: { value: correctedAirDensity, source: 'cell 54 combined with cell 60' },
    85: {
      value: casCompRange,
      source: '((CAS x 100) / Table F col 5 at CHT RG) rounded to 10',
      comment: (
        <>
          <div className="da4200-comment-title">Cell 85 — COMP RG</div>
          <div>Formula: (CAS x 100) / Table F Col 5</div>
          <div>CAS: {v(cas)}{usesSubsequentLogic ? ' (CFF gauge point)' : ''}</div>
          {casSource ? <div>CAS Source: {casSource}</div> : null}
          <div>Table F Col 5 @ CHT RG: {v(tableFCol5AtChtRg)}</div>
          <div>Raw Result: {v(casCompRangeRaw)}</div>
          <div>Rounded Result: {v(casCompRange)}</div>
        </>
      ),
    },
    87: { value: shd.range, source: usesSubsequentLogic ? 'selected CFF CHT RG from computeMeta.gaugePointRange' : 'regCorr.data.shd.range' },
  });
  const cellSourceMap = buildBaseCells();
  const cellValue = (cellNumber) => cellSourceMap[cellNumber]?.value ?? '';
  const cellDisplay = (cellNumber) => cellSourceMap[cellNumber]?.display ?? cellSourceMap[cellNumber]?.value ?? '';
  const cellTableValue = (cellNumber) => cellSourceMap[cellNumber]?.tableValue ?? cellValue(cellNumber);
  const cellComment = (cellNumber) => cellSourceMap[cellNumber]?.comment ?? cellSourceMap[cellNumber]?.source ?? '';
  const setCell = (cellNumber, config) => {
    cellSourceMap[cellNumber] = config;
  };
  const makeEntryRangeCell = (rawValue, source) => {
    const tableEntry = roundEntryRangeForTable(rawValue);
    return {
      value: rawValue,
      tableValue: tableEntry,
      display: entryRangeDisplay(rawValue, tableEntry),
      source,
      comment: (
        <>
          <div className="da4200-comment-title">Cell 89 — ENTRY RG</div>
          <div>Formula: cell 85 + cell 87</div>
          <div>Raw Entry RG: {v(rawValue)}</div>
          <div>Table entry rounded to 100: {v(tableEntry)}</div>
          <div>Rounding: Round Half to Even, step 100</div>
        </>
      ),
    };
  };

  setCell(89, makeEntryRangeCell(addValues(cellValue(85), cellValue(87)), 'cell 85 + cell 87; table entry rounds to nearest 100'));
  setCell(102, { value: cellValue(51), source: 'same as cell 51' });
  setCell(111, {
    value: rawChartWindDirection != null && rawChartWindDirection < 0 ? adjustedWindDirection : '',
    source: 'cell 102 + 6400 when cell 102 - cell 120 is negative',
  });
  setCell(118, {
    value: directionOfFireRaw,
    source: 'AOL from Registration / direction gun to target',
  });
  setCell(120, { value: directionOfFire100, source: 'cell 118 rounded to nearest 100' });

  const liveRotationValue = lookupTableIDeflCorr(computeMeta?.tableIData, {
    latitude: cellValue(4),
    range: cellTableValue(89),
    azimuth: cellValue(120),
  });
  const rotationCorrectionValue = liveRotationValue;
  const rotationCorrectionChoice = rotationCorrectionValue == null
    ? '—'
    : (
      <CorrectionChoiceValue
        value={Math.abs(Number(rotationCorrectionValue)).toFixed(1)}
        options={['L', 'R']}
        selected={lrSelected(rotationCorrectionValue)}
      />
    );
  setCell(126, {
    value: rotationCorrectionValue,
    display: rotationCorrectionChoice,
    source: 'Table I entry: LAT cell 4, RG cell 89 rounded table entry, AZ cell 120 -> DF_CORR',
    comment: (
      <>
        <div className="da4200-comment-title">Cell 126 — ROTATION CORR</div>
        <div>Table I entry: LAT cell 4, RG cell 89 rounded table entry, AZ cell 120</div>
        <div>LAT: {v(cellValue(4))}</div>
        <div>Entry RG raw cell 89: {v(cellValue(89))}</div>
        <div>Table entry rounded to 100: {v(cellTableValue(89))}</div>
        <div>AZ: {v(cellValue(120))}</div>
        <div>DF_CORR: {rotationCorrectionValue == null ? 'missing Table I/input' : v(rotationCorrectionValue)}</div>
      </>
    ),
  });

  const tableFCurve = firstPresent(computeMeta?.curve, computeMeta?.selectedCurve, fc.curve, rd.source?.curve, rd.computedData?.curve, 0);
  const tableFEntryLookup = lookupTableFAtRange(computeMeta?.tableFData, cellTableValue(89), tableFCurve);
  const tableFEntryRow = tableFEntryLookup.row || {};
  const tableFEntryComment = (fieldLabel, value) => (
    <>
      <div className="da4200-comment-title">Table F — {fieldLabel}</div>
      <div>Entry RG raw cell 89: {v(cellValue(89))}</div>
      <div>Table entry rounded to 100: {v(cellTableValue(89))}</div>
      <div>Curve: {v(tableFCurve)}</div>
      <div>Bracket: {tableFEntryLookup.lo && tableFEntryLookup.hi ? `${tableFEntryLookup.lo.range} / ${tableFEntryLookup.hi.range}` : 'missing Table F/input'}</div>
      <div>Interpolated {fieldLabel}: {value == null ? 'missing Table F/input' : v(Number(value).toFixed(1))}</div>
    </>
  );
  const gftDfElev = firstPresent(rd.dhd?.el, rd.shd?.el, computeMeta?.adjElevation, s12.adjElevation, tableFEntryRow.elevation_mils);
  const tableFDriftAtElevLookup = lookupTableFAtElevation(computeMeta?.tableFData, gftDfElev, tableFCurve);
  const driftFromElev = tableFDriftAtElevLookup.row?.drift_mils;
  const totalDfForGft = usesSubsequentLogic
    ? cellValue(113)
    : da4200Mode === 'concurrent'
      ? cellValue(96)
      : null;
  const gftDfCorr = subtractValues(totalDfForGft, driftFromElev);
  setCell(122, {
    value: gftDfCorr,
    display: gftDfCorr == null ? '' : lrText(gftDfCorr, 1),
    source: 'Total DF - drift from ELEV',
    comment: (
      <>
        <div className="da4200-comment-title">Cell 122 — GFT DF CORR</div>
        <div>Formula: Total DF - drift from ELEV</div>
        <div>Total DF: {totalDfForGft == null || totalDfForGft === '' ? 'missing input' : lrText(totalDfForGft, 1)}</div>
        <div>ELEV: {gftDfElev == null || gftDfElev === '' ? 'missing input' : v(gftDfElev)}</div>
        <div>Curve: {v(tableFCurve)}</div>
        <div>Table F ELEV bracket: {tableFDriftAtElevLookup.lo && tableFDriftAtElevLookup.hi ? `${Number(tableFDriftAtElevLookup.lo.elevation_mils).toFixed(1)} / ${Number(tableFDriftAtElevLookup.hi.elevation_mils).toFixed(1)}` : 'missing Table F/input'}</div>
        <div>Drift from ELEV: {driftFromElev == null ? 'missing Table F/input' : Number(driftFromElev).toFixed(1)}</div>
        <div>Result: {gftDfCorr == null ? 'missing input' : lrText(gftDfCorr, 1)}</div>
      </>
    ),
  });
  setCell(129, {
    value: rawChartWindDirection == null ? null : normalizeMils(rawChartWindDirection),
    display: formatFourDigitMils(rawChartWindDirection == null ? null : normalizeMils(rawChartWindDirection)),
    source: 'cell 111 (or cell 102) - cell 120, normalized',
    comment: (
      <>
        <div className="da4200-comment-title">Cell 129 — CHART DIRECTION OF WIND</div>
        <div>Formula: cell 111 if adjusted exists, otherwise cell 102, minus cell 120</div>
        <div>Cell 102: {v(cellValue(102))}</div>
        <div>Cell 111: {v(cellValue(111))}</div>
        <div>Cell 120: {v(cellValue(120))}</div>
        <div>Result: {v(rawChartWindDirection == null ? null : normalizeMils(rawChartWindDirection))}</div>
      </>
    ),
  });
  const liveTableC = tableCFromMils(cellValue(129));
  const crosswindComponentDirectional = asNumber(liveTableC.crosswind) == null ? null : -asNumber(liveTableC.crosswind);
  setCell(135, {
    value: tableFEntryRow.drift_mils,
    display: choiceValue(tableFEntryRow.drift_mils, ['L', 'R'], lrSelected(tableFEntryRow.drift_mils)),
    source: 'Table F drift_mils at Entry RG cell 89',
    comment: tableFEntryComment('drift_mils', tableFEntryRow.drift_mils),
  });
  setCell(136, { value: cellValue(52), source: 'same as cell 52' });
  setCell(138, {
    value: crosswindComponentDirectional,
    display: choiceValue(crosswindComponentDirectional, ['L', 'R'], lrSelected(crosswindComponentDirectional)),
    source: 'Table C crosswind component from cell 129 converted to L/R signed value',
    comment: (
      <>
        <div className="da4200-comment-title">Cell 138 — CROSSWIND COMP</div>
        <div>Table C entry: cell 129</div>
        <div>Cell 129: {v(cellValue(129))}</div>
        <div>Table C raw crosswind: {liveTableC.crosswind == null ? 'missing input' : v(liveTableC.crosswind.toFixed(3))}</div>
        <div>Signed for worksheet: {crosswindComponentDirectional == null ? 'missing input' : v(crosswindComponentDirectional.toFixed(3))}</div>
        <div>Worksheet convention: L = positive, R = negative</div>
      </>
    ),
  });
  setCell(140, {
    value: asNumber(cellValue(136)) == null || asNumber(cellValue(138)) == null ? null : asNumber(cellValue(136)) * asNumber(cellValue(138)),
    display: choiceValue(asNumber(cellValue(136)) == null || asNumber(cellValue(138)) == null ? null : asNumber(cellValue(136)) * asNumber(cellValue(138)), ['L', 'R'], lrSelected(asNumber(cellValue(136)) == null || asNumber(cellValue(138)) == null ? null : asNumber(cellValue(136)) * asNumber(cellValue(138)))),
    source: 'cell 136 x cell 138; L positive / R negative',
    comment: (
      <>
        <div className="da4200-comment-title">Cell 140 — CROSS WIND SPEED COMPONENT</div>
        <div>Formula: cell 136 x cell 138</div>
        <div>Cell 136: {v(cellValue(136))}</div>
        <div>Cell 138: {v(cellValue(138) == null ? null : Number(cellValue(138)).toFixed(3))}</div>
        <div>Result: {v(cellValue(140) == null ? null : Number(cellValue(140)).toFixed(1))}</div>
        <div>Worksheet convention: L = positive, R = negative</div>
      </>
    ),
  });
  setCell(142, {
    value: tableFEntryRow.col9_crosswind,
    source: 'Table F col9_crosswind at Entry RG cell 89',
    comment: tableFEntryComment('col9_crosswind', tableFEntryRow.col9_crosswind),
  });
  setCell(144, {
    value: asNumber(cellValue(140)) == null || asNumber(cellValue(142)) == null ? null : asNumber(cellValue(140)) * asNumber(cellValue(142)),
    display: choiceValue(asNumber(cellValue(140)) == null || asNumber(cellValue(142)) == null ? null : asNumber(cellValue(140)) * asNumber(cellValue(142)), ['L', 'R'], lrSelected(asNumber(cellValue(140)) == null || asNumber(cellValue(142)) == null ? null : asNumber(cellValue(140)) * asNumber(cellValue(142)))),
    source: 'cell 140 x cell 142; L positive / R negative',
    comment: (
      <>
        <div className="da4200-comment-title">Cell 144 — CROSS WIND CORR</div>
        <div>Formula: cell 140 x cell 142</div>
        <div>Cell 140: {v(cellValue(140) == null ? null : Number(cellValue(140)).toFixed(1))}</div>
        <div>Cell 142: {v(cellValue(142) == null ? null : Number(cellValue(142)).toFixed(1))}</div>
        <div>Result: {v(cellValue(144) == null ? null : Number(cellValue(144)).toFixed(1))}</div>
        <div>Worksheet convention: L = positive, R = negative</div>
      </>
    ),
  });
  setCell(145, { value: cellValue(52), source: 'same as cell 52' });
  setCell(147, {
    value: liveTableC.rangeWind,
    display: choiceValue(liveTableC.rangeWind, ['T', 'H'], htSelected(liveTableC.rangeWind)),
    source: 'Table C range wind component from cell 129',
    comment: (
      <>
        <div className="da4200-comment-title">Cell 147 — RANGE WIND COMP</div>
        <div>Table C entry: cell 129</div>
        <div>Cell 129: {v(cellValue(129))}</div>
        <div>Range component: {liveTableC.rangeWind == null ? 'missing input' : v(liveTableC.rangeWind.toFixed(3))}</div>
      </>
    ),
  });
  setCell(149, {
    value: asNumber(cellValue(145)) == null || asNumber(cellValue(147)) == null ? null : asNumber(cellValue(145)) * asNumber(cellValue(147)),
    display: choiceValue(asNumber(cellValue(145)) == null || asNumber(cellValue(147)) == null ? null : asNumber(cellValue(145)) * asNumber(cellValue(147)), ['T', 'H'], htSelected(asNumber(cellValue(145)) == null || asNumber(cellValue(147)) == null ? null : asNumber(cellValue(145)) * asNumber(cellValue(147)))),
    source: 'cell 145 x cell 147',
    comment: (
      <>
        <div className="da4200-comment-title">Cell 149 — RANGE WIND COMPONENT</div>
        <div>Formula: cell 145 x cell 147</div>
        <div>Cell 145: {v(cellValue(145))}</div>
        <div>Cell 147: {v(cellValue(147) == null ? null : Number(cellValue(147)).toFixed(3))}</div>
        <div>Result: {v(cellValue(149) == null ? null : Number(cellValue(149)).toFixed(1))}</div>
      </>
    ),
  });
  setCell(151, {
    value: roundHalfToEvenStep(cellValue(149), 1),
    display: choiceValue(roundHalfToEvenStep(cellValue(149), 1), ['T', 'H'], htSelected(cellValue(149)), 0),
    source: 'cell 149 rounded to nearest 1',
    comment: (
      <>
        <div className="da4200-comment-title">Cell 151 — RANGE WIND ROUNDED</div>
        <div>Formula: cell 149 rounded to nearest 1</div>
        <div>Cell 149: {v(cellValue(149) == null ? null : Number(cellValue(149)).toFixed(1))}</div>
        <div>Result: {v(roundHalfToEvenStep(cellValue(149), 1))}</div>
      </>
    ),
  });
  setCell(153, {
    value: addValues(cellValue(126), cellValue(135), cellValue(144)),
    display: choiceValue(addValues(cellValue(126), cellValue(135), cellValue(144)), ['L', 'R'], lrSelected(addValues(cellValue(126), cellValue(135), cellValue(144)))),
    source: 'cell 126 + cell 135 + cell 144',
    comment: (
      <>
        <div className="da4200-comment-title">Cell 153 — MET DEFL CORR</div>
        <div>Formula: cell 126 + cell 135 + cell 144</div>
        <div>Cell 126: {v(cellValue(126) == null ? null : Number(cellValue(126)).toFixed(1))}</div>
        <div>Cell 135: {v(cellValue(135) == null ? null : Number(cellValue(135)).toFixed(1))}</div>
        <div>Cell 144: {v(cellValue(144) == null ? null : Number(cellValue(144)).toFixed(1))}</div>
        <div>Result: {v(cellValue(153) == null ? null : Number(cellValue(153)).toFixed(1))}</div>
      </>
    ),
  });
  const registrationTotalDeflectionCorrectionRaw = firstPresent(
    computeMeta?.totalDeflectionCorrection,
    rd.lazyZ?.totalDeflectionCorrection,
    rd.factors?.totalDeflectionCorrection,
    rd.lazyZ?.totalDeflectionLabel,
    rd.factors?.totalDeflectionLabel
  );
  const registrationTotalDeflectionCorrection = parseLateralCorrection(registrationTotalDeflectionCorrectionRaw);
  const buildConcurrentCells = () => {
    setCell(96, {
      value: registrationTotalDeflectionCorrection,
      display: choiceValue(registrationTotalDeflectionCorrection, ['L', 'R'], lrSelected(registrationTotalDeflectionCorrection)),
      source: 'CONC MET: Registration total deflection correction',
      comment: (
        <>
          <div className="da4200-comment-title">Cell 96 — TOTAL DEFL CORR</div>
          <div>Source: Registration ตัวแก้มุมทิศทั้งสิ้น</div>
          <div>Raw: {v(registrationTotalDeflectionCorrectionRaw)}</div>
          <div>Parsed: {registrationTotalDeflectionCorrection == null ? 'missing Registration value' : v(Number(registrationTotalDeflectionCorrection).toFixed(1))}</div>
        </>
      ),
    });
    setCell(105, {
      value: cellValue(153),
      display: cellDisplay(153),
      source: 'CONC MET: same as cell 153',
      comment: (
        <>
          <div className="da4200-comment-title">Cell 105 — MET DEFL CORR</div>
          <div>Source: cell 153</div>
          <div>Value: {v(cellValue(153) == null ? null : Number(cellValue(153)).toFixed(1))}</div>
        </>
      ),
    });
    const posDeflectionCorrection = subtractValues(cellValue(96), cellValue(105));
    setCell(114, {
      value: posDeflectionCorrection,
      display: choiceValue(posDeflectionCorrection, ['L', 'R'], lrSelected(posDeflectionCorrection)),
      source: 'CONC MET: cell 96 - cell 105',
      comment: (
        <>
          <div className="da4200-comment-title">Cell 114 — POS DF CORR</div>
          <div>Formula: cell 96 - cell 105</div>
          <div>Cell 96: {v(cellValue(96) == null ? null : Number(cellValue(96)).toFixed(1))}</div>
          <div>Cell 105: {v(cellValue(105) == null ? null : Number(cellValue(105)).toFixed(1))}</div>
          <div>Result: {posDeflectionCorrection == null ? 'missing input' : v(Number(posDeflectionCorrection).toFixed(1))}</div>
        </>
      ),
    });
  };

  const buildSubsequentCells = () => {
    const subsequentBtryAltRaw = firstPresent(computeMeta?.gaugePointBatteryAltitude, computeMeta?.altBtry, computeMeta?.gunAlt, gunAlt);
    const subsequentBtryAltRounded = roundedTo10(subsequentBtryAltRaw);
    const subsequentTargetAltRaw = firstPresent(computeMeta?.gaugePointTargetAltitude, computeMeta?.targetAlt, targetAlt);
    const subsequentTargetAltRounded = roundedTo10(subsequentTargetAltRaw);
    const subsequentDeltaH = subtractValues(subsequentBtryAltRounded, altMdp);
    const subsequentDeltaHSplit = splitSigned(subsequentDeltaH);
    const subsequentHobRounded = 0;
    const subsequentBurstAlt = addValuesWithBlankAsZero(subsequentTargetAltRounded, subsequentHobRounded);
    const subsequentHeightAboveGun = subtractValues(subsequentBurstAlt, subsequentBtryAltRaw);
    const subsequentChartRange = firstPresent(computeMeta?.gaugePointRange, shd.range);
    setCell(1, da4200Mode === 'metVE'
      ? {
          value: firstPresent(computeMeta?.metVeCharge, computeMeta?.firingConditions?.charge),
          source: 'MET + VE: firing unit CHG carried from selector',
        }
      : { value: fc.charge, source: 'SUBSEQUENT MET: charge from Concurrent Registration' });
    setCell(2, { value: '', source: 'SUBSEQUENT MET: ADJ QE blank by rule' });
    setCell(3, { value: subsequentChartRange, source: 'SUBSEQUENT MET: CFF CHT RG from selected gauge point' });
    setCell(4, { value: latGroupRoundedTo10(parsedMetGroups.locationLat), source: 'SUBSEQUENT MET: MET group B1-B3 / 10 rounded to 10' });
    setCell(5, { value: subsequentBtryAltRaw, source: 'SUBSEQUENT MET: selected CFF firing unit altitude raw' });
    setCell(7, { value: subsequentBtryAltRounded, source: 'SUBSEQUENT MET: cell 5 rounded to nearest 10m' });
    setCell(11, { value: altMdp, source: 'SUBSEQUENT MET: MET group D1-D3 * 10' });
    setCell(13, { value: '', source: 'SUBSEQUENT MET: label only' });
    setCell(15, { value: subsequentDeltaHSplit.plus, source: 'SUBSEQUENT MET: cell 7 - cell 11 if positive' });
    setCell(16, { value: subsequentDeltaHSplit.minus, source: 'SUBSEQUENT MET: abs(cell 7 - cell 11) if negative' });
    setCell(17, { value: subsequentTargetAltRaw, source: 'SUBSEQUENT MET: selected CFF target altitude raw' });
    setCell(19, { value: subsequentTargetAltRounded, source: 'SUBSEQUENT MET: cell 17 rounded to nearest 10m' });
    setCell(21, { value: '', source: 'SUBSEQUENT MET: blank HOB raw' });
    setCell(23, { value: 0, source: 'SUBSEQUENT MET: HOB rounded defaults to 0' });
    setCell(25, { value: '', source: 'SUBSEQUENT MET: label only' });
    setCell(27, { value: subsequentBurstAlt, source: 'SUBSEQUENT MET: cell 19 + cell 23' });
    setCell(29, { value: subsequentBtryAltRaw, source: 'SUBSEQUENT MET: selected CFF firing unit altitude raw' });
    setCell(31, { value: subsequentBtryAltRaw, source: 'SUBSEQUENT MET: same as cell 29' });
    setCell(33, { value: '', source: 'SUBSEQUENT MET: label only' });
    setCell(35, { value: subsequentHeightAboveGun, source: 'SUBSEQUENT MET: cell 27 - cell 31' });
    setCell(37, { value: parsedMetGroups.identification, source: 'SUBSEQUENT MET: new MET message group A1-A5' });
    setCell(39, { value: parsedMetGroups.octant, source: 'SUBSEQUENT MET: new MET message group A6' });
    setCell(41, { value: parsedMetGroups.areaUnit, source: 'SUBSEQUENT MET: new MET message group B1-B3 / B4-B6' });
    setCell(43, { value: parsedMetGroups.date, source: 'SUBSEQUENT MET: new MET message group C1-C2' });
    setCell(45, { value: metDecimalHourToHhmm(parsedMetGroups.time), source: 'SUBSEQUENT MET: new MET message group C3-C5 decimal hour to HHMM' });
    setCell(47, { value: altMdp, source: 'SUBSEQUENT MET: new MET message group D1-D3 * 10' });
    setCell(48, { value: decodeMetThreeDigitDecimal(parsedMetGroups.mdpPressure), source: 'SUBSEQUENT MET: new MET message group D4-D6 three-digit decimal decode' });
    setCell(49, { value: selectedMetLineNumber, source: 'SUBSEQUENT MET: line no inherited from Concurrent Met' });
    setCell(51, { value: selectedWindDirection, source: 'SUBSEQUENT MET: new MET message selected line E3-E4 * 100' });
    setCell(52, { value: firstPresent(selectedMetLine.windSpeed, parsedMetGroups.windSpeed), source: 'SUBSEQUENT MET: new MET message selected line E5-E6' });
    setCell(53, { value: decodeMetThreeDigitDecimal(selectedAirTempRaw), source: 'SUBSEQUENT MET: new MET message selected line F1-F3 three-digit decimal decode' });
    setCell(54, { value: decodeMetThreeDigitDecimal(selectedAirDensityRaw), source: 'SUBSEQUENT MET: new MET message selected line F4-F6 three-digit decimal decode' });
    setCell(55, { value: subsequentDeltaH, source: 'SUBSEQUENT MET: cell 7 - cell 11' });
    setCell(85, {
      value: casCompRange,
      source: 'SUBSEQUENT MET: (CFF CAS x 100) / Table F col 5 at CFF CHT RG, rounded to 10',
      comment: (
        <>
          <div className="da4200-comment-title">Cell 85 — COMP RG</div>
          <div>Formula: (CAS x 100) / Table F Col 5</div>
          <div>CAS from per-gun CHT RG / cell 87: {v(cas)}</div>
          {casSource ? <div>CAS Source: {casSource}</div> : null}
          <div>Table F Col 5 @ cell 87 CHT RG: {v(tableFCol5AtChtRg)}</div>
          <div>Raw Result: {v(casCompRangeRaw)}</div>
          <div>Rounded Result: {v(casCompRange)}</div>
        </>
      ),
    });
    setCell(87, { value: subsequentChartRange, source: 'SUBSEQUENT MET: per-gun CHT RG / Gun Direction to Aimpoint' });
    setCell(89, makeEntryRangeCell(addValues(cellValue(85), cellValue(87)), 'SUBSEQUENT MET: cell 85 + cell 87; table entry rounds to nearest 100'));
    setCell(95, {
      value: da4200Mode === 'metVE' ? 0 : computeMeta?.posConstants?.posDfCorr,
      display: da4200Mode === 'metVE' ? lrText(0, 1) : (computeMeta?.posConstantsDisplay?.posDfCorr || lrText(computeMeta?.posConstants?.posDfCorr, 1)),
      source: da4200Mode === 'metVE' ? 'MET + VE: no Concurrent position constant, fixed 0' : 'SUBSEQUENT MET: POS DF CORR from Concurrent Met constants',
      comment: (
        <>
          <div className="da4200-comment-title">Cell 95 — POS DF CORR</div>
          <div>Source: {da4200Mode === 'metVE' ? 'MET + VE fixed zero position constant' : 'Concurrent Met POS DF CORR'}</div>
          <div>Value: {da4200Mode === 'metVE' ? lrText(0, 1) : (computeMeta?.posConstantsDisplay?.posDfCorr || lrText(computeMeta?.posConstants?.posDfCorr, 1) || 'missing input')}</div>
        </>
      ),
    });
    setCell(96, {
      value: registrationTotalDeflectionCorrection,
      display: choiceValue(registrationTotalDeflectionCorrection, ['L', 'R'], lrSelected(registrationTotalDeflectionCorrection)),
      source: 'SUBSEQUENT MET: hidden Registration total deflection correction for POS DF formula',
    });
    setCell(105, {
      value: cellValue(153),
      display: cellDisplay(153),
      source: 'SUBSEQUENT MET: same as cell 153',
      comment: (
        <>
          <div className="da4200-comment-title">Cell 105 — MET DEFL CORR</div>
          <div>Source: cell 153</div>
          <div>Value: {v(cellValue(153) == null ? null : Number(cellValue(153)).toFixed(1))}</div>
        </>
      ),
    });
    const totalDfCorrection = addValues(cellValue(95), cellValue(105));
    const totalDfCell = {
      value: totalDfCorrection,
      display: totalDfCorrection != null ? lrText(totalDfCorrection, 1) : '',
      source: 'SUBSEQUENT MET: cell 95 + cell 105',
      comment: (
        <>
          <div className="da4200-comment-title">Cell 113 — TOTAL DF CORR</div>
          <div>Formula: cell 95 POS DF CORR + cell 105 MET DEFL CORR</div>
          <div>Cell 95: {cellDisplay(95) || '—'}</div>
          <div>Cell 105: {cellDisplay(105) || '—'}</div>
          <div>Result: {totalDfCorrection == null ? 'missing input' : lrText(totalDfCorrection, 1)}</div>
        </>
      ),
    };
    setCell(113, totalDfCell);
    setCell(114, {
      ...totalDfCell,
      source: 'SUBSEQUENT MET: same as cell 113',
      comment: (
        <>
          <div className="da4200-comment-title">Cell 114 — TOTAL DF CORR</div>
          <div>Source: cell 113</div>
          <div>Value: {totalDfCorrection == null ? 'missing input' : lrText(totalDfCorrection, 1)}</div>
        </>
      ),
    });
  };

  const buildMetVeCells = () => {
    setCell(95, { value: '', source: 'MET+VE: no concurrent/subsequent deflection constant' });
    setCell(96, { value: '', source: 'MET+VE: no Registration total deflection correction' });
    setCell(105, { value: '', source: 'MET+VE: no MET DEFL summary cell' });
    setCell(114, { value: '', source: 'MET+VE: no POS DF CORR' });
  };

  if (usesSubsequentLogic) buildSubsequentCells();
  else if (da4200Mode === 'concurrent') buildConcurrentCells();
  else buildMetVeCells();

  const projectileWeight = firstPresent(computeMeta?.projectileWeight, 2);
  const rangeWindVariation = cellValue(151);
  const rangeUnitCorrectionRaw = htSelected(rangeWindVariation) === 'T'
    ? tableFEntryRow.col13_tailwind
    : tableFEntryRow.col12_headwind;
  const rangeUnitCorrection = roundHalfToEvenStep(rangeUnitCorrectionRaw, 0.1);
  const rangeWindRangeCorrection = asNumber(rangeWindVariation) == null || asNumber(rangeUnitCorrection) == null
    ? null
    : Math.abs(asNumber(rangeWindVariation)) * asNumber(rangeUnitCorrection);
  const airTempVariation = subtractValues(cellValue(65), 100);
  const airTempUnitCorrectionRaw = diSelected(airTempVariation) === 'D'
    ? tableFEntryRow.col14_temp_decrease
    : tableFEntryRow.col15_temp_increase;
  const airTempUnitCorrection = roundHalfToEvenStep(airTempUnitCorrectionRaw, 0.1);
  const airTempRangeCorrection = asNumber(airTempVariation) == null || asNumber(airTempUnitCorrection) == null
    ? null
    : Math.abs(asNumber(airTempVariation)) * asNumber(airTempUnitCorrection);
  const airDensityVariation = subtractValues(cellValue(66), 100);
  const airDensityUnitCorrectionRaw = diSelected(airDensityVariation) === 'D'
    ? tableFEntryRow.col16_density_decrease
    : tableFEntryRow.col17_density_increase;
  const airDensityUnitCorrection = roundHalfToEvenStep(airDensityUnitCorrectionRaw, 0.1);
  const airDensityRangeCorrection = asNumber(airDensityVariation) == null || asNumber(airDensityUnitCorrection) == null
    ? null
    : Math.abs(asNumber(airDensityVariation)) * asNumber(airDensityUnitCorrection);
  const projectileWeightVariation = subtractValues(projectileWeight, 2);
  const projectileWeightUnitCorrectionRaw = diSelected(projectileWeightVariation) === 'D'
    ? tableFEntryRow.col18_weight_decrease
    : tableFEntryRow.col19_weight_increase;
  const projectileWeightUnitCorrection = roundHalfToEvenStep(projectileWeightUnitCorrectionRaw, 0.1);
  const projectileWeightRangeCorrection = asNumber(projectileWeightVariation) == null || asNumber(projectileWeightUnitCorrection) == null
    ? null
    : Math.abs(asNumber(projectileWeightVariation)) * asNumber(projectileWeightUnitCorrection);
  const metRangeCorrectionTotal = addValues(
    rangeWindRangeCorrection,
    airTempRangeCorrection,
    airDensityRangeCorrection,
    projectileWeightRangeCorrection
  );
  const metRangeCorrectionTotalRounded = roundHalfToEvenStep(metRangeCorrectionTotal, 1);
  const rangeRowComment = (cellNumber, title, lines = []) => (
    <>
      <div className="da4200-comment-title">Cell {cellNumber} — {title}</div>
      {lines.map((line, index) => <div key={`${cellNumber}-line-${index}`}>{line}</div>)}
    </>
  );
  const entryRgSourceLines = () => [
    `Entry RG raw cell 89: ${v(cellValue(89))}`,
    `Table entry rounded to 100: ${v(cellTableValue(89))}`,
  ];
  const setSignedSplitCells = (plusCell, minusCell, value, source, options = {}) => {
    const split = signedSplitValue(value, options);
    setCell(plusCell, { value: split.plus, source: `${source} if positive` });
    setCell(minusCell, { value: split.minus, source: `${source} if negative` });
  };

  setCell(155, { value: cellValue(151), display: cellDisplay(151), source: 'same as cell 151' });
  setCell(156, { value: 0, source: 'standard range wind' });
  setCell(157, { value: rangeWindVariation, display: cellDisplay(151), source: 'same as cell 151' });
  setCell(158, {
    value: rangeUnitCorrection,
    display: signed(rangeUnitCorrection == null ? null : Number(rangeUnitCorrection).toFixed(1)),
    source: 'Table F col12_headwind or col13_tailwind at Entry RG cell 89',
    comment: rangeRowComment(158, 'RANGE WIND UNIT CORR', [
      ...entryRgSourceLines(),
      `Choice: ${htSelected(rangeWindVariation) || '—'}`,
      `Raw Unit Corr: ${rangeUnitCorrectionRaw == null ? 'missing Table F/input' : Number(rangeUnitCorrectionRaw).toFixed(3)}`,
      `Unit Corr: ${rangeUnitCorrection == null ? 'missing Table F/input' : Number(rangeUnitCorrection).toFixed(1)}`,
    ]),
  });
  setSignedSplitCells(159, 160, rangeWindRangeCorrection, 'abs(cell 157) x cell 158');

  setCell(162, { value: cellValue(65), source: 'same as cell 65' });
  setCell(163, { value: 100, source: 'standard air temp' });
  setCell(164, {
    value: airTempVariation,
    display: choiceValue(airTempVariation, ['D', 'I'], diSelected(airTempVariation)),
    source: 'cell 65 - 100',
    comment: rangeRowComment(164, 'AIR TEMP VARIATION', [
      `Cell 65: ${v(cellValue(65))}`,
      'Standard: 100',
      `Variation: ${airTempVariation == null ? 'missing input' : Number(airTempVariation).toFixed(1)}`,
    ]),
  });
  setCell(165, {
    value: airTempUnitCorrection,
    display: signed(airTempUnitCorrection == null ? null : Number(airTempUnitCorrection).toFixed(1)),
    source: 'Table F col14_temp_decrease or col15_temp_increase at Entry RG cell 89',
    comment: rangeRowComment(165, 'AIR TEMP UNIT CORR', [
      ...entryRgSourceLines(),
      `Choice: ${diSelected(airTempVariation) || '—'}`,
      `Raw Unit Corr: ${airTempUnitCorrectionRaw == null ? 'missing Table F/input' : Number(airTempUnitCorrectionRaw).toFixed(3)}`,
      `Unit Corr: ${airTempUnitCorrection == null ? 'missing Table F/input' : Number(airTempUnitCorrection).toFixed(1)}`,
    ]),
  });
  setSignedSplitCells(166, 167, airTempRangeCorrection, 'abs(cell 164) x cell 165');

  setCell(169, { value: cellValue(66), source: 'same as cell 66' });
  setCell(170, { value: 100, source: 'standard air density' });
  setCell(171, {
    value: airDensityVariation,
    display: choiceValue(airDensityVariation, ['D', 'I'], diSelected(airDensityVariation)),
    source: 'cell 66 - 100',
    comment: rangeRowComment(171, 'AIR DENSITY VARIATION', [
      `Cell 66: ${v(cellValue(66))}`,
      'Standard: 100',
      `Variation: ${airDensityVariation == null ? 'missing input' : Number(airDensityVariation).toFixed(1)}`,
    ]),
  });
  setCell(172, {
    value: airDensityUnitCorrection,
    display: signed(airDensityUnitCorrection == null ? null : Number(airDensityUnitCorrection).toFixed(1)),
    source: 'Table F col16_density_decrease or col17_density_increase at Entry RG cell 89',
    comment: rangeRowComment(172, 'AIR DENSITY UNIT CORR', [
      ...entryRgSourceLines(),
      `Choice: ${diSelected(airDensityVariation) || '—'}`,
      `Raw Unit Corr: ${airDensityUnitCorrectionRaw == null ? 'missing Table F/input' : Number(airDensityUnitCorrectionRaw).toFixed(3)}`,
      `Unit Corr: ${airDensityUnitCorrection == null ? 'missing Table F/input' : Number(airDensityUnitCorrection).toFixed(1)}`,
    ]),
  });
  setSignedSplitCells(173, 174, airDensityRangeCorrection, 'abs(cell 171) x cell 172');

  setCell(176, { value: projectileWeight, source: 'source mission computedData.config.selectedWeight fallback 2' });
  setCell(177, { value: 2, source: 'standard projectile weight' });
  setCell(178, {
    value: projectileWeightVariation,
    display: choiceValue(projectileWeightVariation, ['D', 'I'], diSelected(projectileWeightVariation)),
    source: 'cell 176 - 2',
    comment: rangeRowComment(178, 'PROJ WEIGHT VARIATION', [
      `Source weight: ${v(projectileWeight)}`,
      'Standard: 2',
      `Variation: ${projectileWeightVariation == null ? 'missing input' : Number(projectileWeightVariation).toFixed(1)}`,
    ]),
  });
  setCell(179, {
    value: projectileWeightUnitCorrection,
    display: signed(projectileWeightUnitCorrection == null ? null : Number(projectileWeightUnitCorrection).toFixed(1)),
    source: 'Table F col18_weight_decrease or col19_weight_increase at Entry RG cell 89',
    comment: rangeRowComment(179, 'PROJ WEIGHT UNIT CORR', [
      ...entryRgSourceLines(),
      `Choice: ${diSelected(projectileWeightVariation) || '—'}`,
      `Raw Unit Corr: ${projectileWeightUnitCorrectionRaw == null ? 'missing Table F/input' : Number(projectileWeightUnitCorrectionRaw).toFixed(3)}`,
      `Unit Corr: ${projectileWeightUnitCorrection == null ? 'missing Table F/input' : Number(projectileWeightUnitCorrection).toFixed(1)}`,
    ]),
  });
  setSignedSplitCells(180, 181, projectileWeightRangeCorrection, 'abs(cell 178) x cell 179', { showZero: true });
  const totalRangeCorrectionPlus = addValues(
    asNumber(cellValue(159)) ?? 0,
    asNumber(cellValue(166)) ?? 0,
    asNumber(cellValue(173)) ?? 0,
    asNumber(cellValue(180)) ?? 0
  );
  const totalRangeCorrectionMinusSigned = addValues(
    asNumber(cellValue(160)) ?? 0,
    asNumber(cellValue(167)) ?? 0,
    asNumber(cellValue(174)) ?? 0,
    asNumber(cellValue(181)) ?? 0
  );
  const totalRangeCorrectionMinus = totalRangeCorrectionMinusSigned == null ? null : Math.abs(totalRangeCorrectionMinusSigned);
  setCell(194, {
    value: totalRangeCorrectionPlus,
    display: totalRangeCorrectionPlus == null ? '' : `+${Number(totalRangeCorrectionPlus).toFixed(1)}`,
    source: 'sum of MET RANGE plus column cells 159,166,173,180',
    comment: rangeRowComment(194, 'TOTAL RANGE CORRECTION PLUS', [
      `159: ${v(cellValue(159))}`,
      `166: ${v(cellValue(166))}`,
      `173: ${v(cellValue(173))}`,
      `180: ${v(cellValue(180))}`,
      `Total: ${totalRangeCorrectionPlus == null ? 'missing input' : `+${Number(totalRangeCorrectionPlus).toFixed(1)}`}`,
    ]),
  });
  setCell(195, {
    value: totalRangeCorrectionMinus,
    display: totalRangeCorrectionMinus == null ? '' : `-${Number(totalRangeCorrectionMinus).toFixed(1)}`,
    source: 'sum of MET RANGE minus column cells 160,167,174,181 as magnitude',
    comment: rangeRowComment(195, 'TOTAL RANGE CORRECTION MINUS', [
      `160: ${v(cellValue(160))}`,
      `167: ${v(cellValue(167))}`,
      `174: ${v(cellValue(174))}`,
      `181: ${v(cellValue(181))}`,
      `Total: ${totalRangeCorrectionMinus == null ? 'missing input' : `-${Number(totalRangeCorrectionMinus).toFixed(1)}`}`,
    ]),
  });

  const totalRangePlusNumber = asNumber(cellValue(194));
  const totalRangeMinusNumber = asNumber(cellValue(195));
  const smallerRangeTotal = totalRangePlusNumber == null || totalRangeMinusNumber == null
    ? null
    : Math.min(Math.abs(totalRangePlusNumber), Math.abs(totalRangeMinusNumber));
  const largerRangeColumn = smallerRangeTotal == null
    ? null
    : Math.abs(totalRangePlusNumber) >= Math.abs(totalRangeMinusNumber) ? 'plus' : 'minus';
  setCell(201, {
    value: largerRangeColumn === 'plus' ? smallerRangeTotal : null,
    display: largerRangeColumn === 'plus' ? `+${Number(smallerRangeTotal).toFixed(1)}` : '',
    source: 'smaller value between cells 194 and 195 displayed in larger plus column',
    comment: rangeRowComment(201, 'SMALLER RANGE TOTAL PLUS', [
      `Cell 194: ${totalRangePlusNumber == null ? '—' : `+${Number(totalRangePlusNumber).toFixed(1)}`}`,
      `Cell 195: ${totalRangeMinusNumber == null ? '—' : `-${Number(totalRangeMinusNumber).toFixed(1)}`}`,
      `Smaller: ${smallerRangeTotal == null ? 'missing input' : Number(smallerRangeTotal).toFixed(1)}`,
      `Displayed in larger column: ${largerRangeColumn || '—'}`,
    ]),
  });
  setCell(202, {
    value: largerRangeColumn === 'minus' ? smallerRangeTotal : null,
    display: largerRangeColumn === 'minus' ? `-${Number(smallerRangeTotal).toFixed(1)}` : '',
    source: 'smaller value between cells 194 and 195 displayed in larger minus column',
    comment: rangeRowComment(202, 'SMALLER RANGE TOTAL MINUS', [
      `Cell 194: ${totalRangePlusNumber == null ? '—' : `+${Number(totalRangePlusNumber).toFixed(1)}`}`,
      `Cell 195: ${totalRangeMinusNumber == null ? '—' : `-${Number(totalRangeMinusNumber).toFixed(1)}`}`,
      `Smaller: ${smallerRangeTotal == null ? 'missing input' : Number(smallerRangeTotal).toFixed(1)}`,
      `Displayed in larger column: ${largerRangeColumn || '—'}`,
    ]),
  });

  const rangeDifferenceRaw = totalRangePlusNumber == null || totalRangeMinusNumber == null
    ? null
    : Math.abs(Math.abs(totalRangePlusNumber) - Math.abs(totalRangeMinusNumber));
  const rangeDifference = rangeDifferenceRaw == null ? null : roundHalfToEvenStep(rangeDifferenceRaw, 1);
  setCell(208, {
    value: largerRangeColumn === 'plus' ? rangeDifference : null,
    display: largerRangeColumn === 'plus' ? `+${Number(rangeDifference).toFixed(0)}` : '',
    source: 'difference between cells 194 and 195 displayed in plus column when plus is larger, rounded to nearest 1',
    comment: rangeRowComment(208, 'MET RANGE CORR PLUS', [
      `Cell 194: ${totalRangePlusNumber == null ? '—' : `+${Number(totalRangePlusNumber).toFixed(1)}`}`,
      `Cell 195: ${totalRangeMinusNumber == null ? '—' : `-${Number(totalRangeMinusNumber).toFixed(1)}`}`,
      `Raw Difference: ${rangeDifferenceRaw == null ? 'missing input' : Number(rangeDifferenceRaw).toFixed(1)}`,
      `Rounded Difference: ${rangeDifference == null ? 'missing input' : `+${Number(rangeDifference).toFixed(0)}`}`,
      `Range Wind: ${rangeWindRangeCorrection == null ? '—' : Number(rangeWindRangeCorrection).toFixed(1)}`,
      `Air Temp: ${airTempRangeCorrection == null ? '—' : Number(airTempRangeCorrection).toFixed(1)}`,
      `Air Density: ${airDensityRangeCorrection == null ? '—' : Number(airDensityRangeCorrection).toFixed(1)}`,
      `Proj Weight: ${projectileWeightRangeCorrection == null ? '—' : Number(projectileWeightRangeCorrection).toFixed(1)}`,
      `Raw Total: ${metRangeCorrectionTotal == null ? 'missing input' : Number(metRangeCorrectionTotal).toFixed(1)}`,
      `Old direct rounded total: ${metRangeCorrectionTotalRounded == null ? 'missing input' : Number(metRangeCorrectionTotalRounded).toFixed(0)}`,
    ]),
  });
  setCell(209, {
    value: largerRangeColumn === 'minus' ? rangeDifference : null,
    display: largerRangeColumn === 'minus' ? `-${Number(rangeDifference).toFixed(0)}` : '',
    source: 'difference between cells 194 and 195 displayed in minus column when minus is larger, rounded to nearest 1',
    comment: rangeRowComment(209, 'MET RANGE CORR MINUS', [
      `Cell 194: ${totalRangePlusNumber == null ? '—' : `+${Number(totalRangePlusNumber).toFixed(1)}`}`,
      `Cell 195: ${totalRangeMinusNumber == null ? '—' : `-${Number(totalRangeMinusNumber).toFixed(1)}`}`,
      `Raw Difference: ${rangeDifferenceRaw == null ? 'missing input' : Number(rangeDifferenceRaw).toFixed(1)}`,
      `Rounded Difference: ${rangeDifference == null ? 'missing input' : `-${Number(rangeDifference).toFixed(0)}`}`,
    ]),
  });

  const isConcurrentMet = da4200Mode === 'concurrent';
  const metRangeCorrectionForVe = addValues(asNumber(cellValue(208)) ?? 0, -(asNumber(cellValue(209)) ?? 0));
  const lazyZRangeCorrection = rd.lazyZ?.totalRangeCorrection;
  const veInput = isConcurrentMet ? batteryMvv : avgMvv;
  const tableEEntryLookup = lookupTableEAtTemp(computeMeta?.tableEData, propTempF, tableFCurve);
  const propTempMvChange = roundHalfToEvenStep(tableEEntryLookup.row?.delta_mv_ms, 0.1);
  const totalMvVariationLive = addValuesWithBlankAsZero(veInput, propTempMvChange);
  const mvDecreaseUnitCorrection = asNumber(tableFEntryRow.col10_mv_decrease) == null
    ? null
    : roundHalfToEvenStep(Math.abs(asNumber(tableFEntryRow.col10_mv_decrease)), 0.1);
  const mvIncreaseUnitCorrection = asNumber(tableFEntryRow.col11_mv_increase) == null
    ? null
    : -roundHalfToEvenStep(Math.abs(asNumber(tableFEntryRow.col11_mv_increase)), 0.1);
  const mvUnitCorrectionLive = asNumber(totalMvVariationLive) == null
    ? null
    : asNumber(totalMvVariationLive) < 0
      ? mvDecreaseUnitCorrection
      : asNumber(mvIncreaseUnitCorrection) == null ? null : Math.abs(mvIncreaseUnitCorrection);
  const deltaVRangeCorrectionLive = asNumber(totalMvVariationLive) == null || asNumber(mvUnitCorrectionLive) == null
    ? null
    : roundHalfToEvenStep(Math.abs(asNumber(totalMvVariationLive)) * asNumber(mvUnitCorrectionLive), 1);
  const deltaVRangeCorrectionSigned = asNumber(totalMvVariationLive) == null || deltaVRangeCorrectionLive == null
    ? null
    : asNumber(totalMvVariationLive) < 0 ? Math.abs(deltaVRangeCorrectionLive) : -Math.abs(deltaVRangeCorrectionLive);
  const concurrentTotalRangeCorrection = subtractValues(lazyZRangeCorrection, metRangeCorrectionForVe);
  const lazyPlusMetRangeCorrection = isConcurrentMet
    ? concurrentTotalRangeCorrection
    : addValues(lazyZRangeCorrection, metRangeCorrectionForVe);
  const mvUnitChoiceText = isConcurrentMet && asNumber(lazyPlusMetRangeCorrection) != null
    ? asNumber(lazyPlusMetRangeCorrection) >= 0 ? 'Decrease' : 'Increase'
    : '';
  const mvUnitCorrectionFromCell228 = mvUnitChoiceText === 'Decrease'
    ? mvDecreaseUnitCorrection
    : mvUnitChoiceText === 'Increase'
      ? mvIncreaseUnitCorrection
      : null;
  const deltaVFromRangeCorrectionRaw = divideValues(lazyPlusMetRangeCorrection, mvUnitCorrectionFromCell228, 0.01);
  const deltaVFromRangeCorrectionSignedRaw = deltaVFromRangeCorrectionRaw == null
    ? null
    : mvUnitChoiceText === 'Decrease'
      ? -Math.abs(deltaVFromRangeCorrectionRaw)
      : mvUnitChoiceText === 'Increase'
        ? Math.abs(deltaVFromRangeCorrectionRaw)
        : deltaVFromRangeCorrectionRaw;
  const deltaVFromRangeCorrection = roundHalfToEvenStep(deltaVFromRangeCorrectionSignedRaw, 0.1);
  const veFromDeltaVAndPropTempRaw = subtractValues(deltaVFromRangeCorrection, propTempMvChange);
  const veFromDeltaVAndPropTemp = roundHalfToEvenStep(veFromDeltaVAndPropTempRaw, 0.1);
  const posVeRaw = subtractValues(veFromDeltaVAndPropTemp, batteryMvv);
  const posVe = roundHalfToEvenStep(posVeRaw, 0.1);
  const concurrentPosVeForSubsequent = da4200Mode === 'metVE'
    ? 0
    : firstPresent(computeMeta?.posConstants?.posVe, computeMeta?.posVe);
  const subsequentVeRaw = addValues(concurrentPosVeForSubsequent, batteryMvv);
  const subsequentVe = roundHalfToEvenStep(subsequentVeRaw, 0.1);
  const totalRangeCorrectionWithVe = addValuesWithBlankAsZero(lazyPlusMetRangeCorrection, deltaVRangeCorrectionSigned);
  const veComment = (cellNumber, title, lines = []) => rangeRowComment(cellNumber, title, lines);
  const adjElForFuze = rd.dhd?.el;
  const adjTiAtAdjEl = rd.lazyZ?.tiAtAdjEl;
  const adjTiAtAdjElEntry = floorFuzeCorrectionEntry(adjTiAtAdjEl);
  const fsAtAdjElValue = adjElForFuze == null ? '—' : displayNumber(adjElForFuze);
  const adjTiAtAdjElValue = adjTiAtAdjEl == null ? '—' : Number(adjTiAtAdjEl).toFixed(1);
  const fsAtAdjElLabel = (
    <span style={{ fontSize: 'var(--font-size-body)', lineHeight: 1.1, fontWeight: 800 }}>
      FS@ADJ EL(<span style={{ color: C_HL }}>{fsAtAdjElValue}</span>) = <span style={{ color: C_HL }}>{adjTiAtAdjElValue}</span>{adjTiAtAdjElEntry == null ? null : <span style={{ color: C_NUM }}>({adjTiAtAdjElEntry})</span>}
    </span>
  );
  setCell(245, {
    value: adjTiAtAdjEl,
    display: fsAtAdjElLabel,
    source: 'Registration Lazy Z tiAtAdjEl from ADJ EL table interpolation',
    comment: rangeRowComment(245, 'FS@ADJ EL', [
      `ADJ EL: ${adjElForFuze == null ? '—' : displayNumber(adjElForFuze)}`,
      `ADJ TI: ${adjTiAtAdjEl == null ? '—' : Number(adjTiAtAdjEl).toFixed(1)}`,
      `Table J entry: ${adjTiAtAdjEl == null ? '—' : `${Number(adjTiAtAdjEl).toFixed(1)} -> ${adjTiAtAdjElEntry}`} (floor, no rounding up)`,
      'Source: regCorr.data.lazyZ.tiAtAdjEl',
    ]),
  });

  setCell(210, { value: propTempF, source: 'metData.propellantTempF fallback 70' });
  if (usesSubsequentLogic) {
    setCell(212, {
      value: subsequentVe,
      display: subsequentVe == null ? '' : signed(Number(subsequentVe).toFixed(1)),
      source: 'SUBSEQUENT MET: same as cell 231',
      comment: veComment(212, 'VE', [
        `Cell 231 VE: ${subsequentVe == null ? 'missing input' : signed(Number(subsequentVe).toFixed(1))}`,
        `Formula: 212 = 231`,
      ]),
    });
  } else {
    setCell(212, {
      value: veFromDeltaVAndPropTemp,
      display: veFromDeltaVAndPropTemp == null ? '' : Number(veFromDeltaVAndPropTemp).toFixed(1),
      source: 'cell 226 - cell 219 rounded to nearest 0.1',
      comment: veComment(212, 'VE', [
        `Cell 226 ΔV: ${deltaVFromRangeCorrection == null ? '—' : Number(deltaVFromRangeCorrection).toFixed(1)}`,
        `Cell 219 Prop Temp MV Change: ${propTempMvChange == null ? '—' : signed(Number(propTempMvChange).toFixed(1))}`,
        `Formula: 226 - 219`,
        `Raw VE: ${veFromDeltaVAndPropTempRaw == null ? 'missing input' : Number(veFromDeltaVAndPropTempRaw).toFixed(2)}`,
        `Rounded to 0.1: ${veFromDeltaVAndPropTemp == null ? 'missing input' : Number(veFromDeltaVAndPropTemp).toFixed(1)}`,
      ]),
    });
  }
  setCell(214, {
    value: mvDecreaseUnitCorrection,
    display: mvDecreaseUnitCorrection == null ? '' : signed(Number(mvDecreaseUnitCorrection).toFixed(1)),
    source: 'Table F col10_mv_decrease at Entry RG cell 89',
    comment: veComment(214, 'MV DECREASE UNIT CORRECTION', [
      ...entryRgSourceLines(),
      `Table F Col 10: ${mvDecreaseUnitCorrection == null ? 'missing Table F/input' : signed(Number(mvDecreaseUnitCorrection).toFixed(1))}`,
    ]),
  });
  if (usesSubsequentLogic) {
    setCell(216, {
      value: '',
      display: '',
      source: 'SUBSEQUENT MET: cleared by rule',
    });
  } else {
    setCell(216, {
      value: lazyZRangeCorrection,
      display: lazyZRangeCorrection == null ? '' : formatSigned(lazyZRangeCorrection, 1),
      source: 'Registration Lazy Z totalRangeCorrection',
      comment: veComment(216, 'TOTAL RANGE CORRECTION', [
        `Lazy Z ΔRG: ${lazyZRangeCorrection == null ? 'missing Registration Lazy Z' : formatSigned(lazyZRangeCorrection, 1)}`,
      ]),
    });
  }
  setCell(219, {
    value: propTempMvChange,
    display: signed(propTempMvChange == null ? null : Number(propTempMvChange).toFixed(1)),
    source: 'Table E delta_mv_ms at PROP TEMP cell 210',
    comment: veComment(219, 'CHANGE TO MV FOR PROP TEMP', [
      `Prop Temp: ${v(propTempF)}`,
      `Curve: ${v(tableFCurve)}`,
      `Table E bracket: ${tableEEntryLookup.lo && tableEEntryLookup.hi ? `${tableEEntryLookup.lo.temp_f} / ${tableEEntryLookup.hi.temp_f}` : 'missing Table E/input'}`,
      `Interpolated ΔMV: ${tableEEntryLookup.row?.delta_mv_ms == null ? 'missing Table E/input' : signed(Number(tableEEntryLookup.row.delta_mv_ms).toFixed(2))}`,
      `Rounded Result: ${propTempMvChange == null ? 'missing input' : signed(Number(propTempMvChange).toFixed(1))}`,
    ]),
  });
  setCell(221, {
    value: mvIncreaseUnitCorrection,
    display: mvIncreaseUnitCorrection == null ? '' : signed(Number(mvIncreaseUnitCorrection).toFixed(1)),
    source: 'Table F col11_mv_increase at Entry RG cell 89',
    comment: veComment(221, 'MV INCREASE UNIT CORRECTION', [
      ...entryRgSourceLines(),
      `Table F Col 11: ${mvIncreaseUnitCorrection == null ? 'missing Table F/input' : signed(Number(mvIncreaseUnitCorrection).toFixed(1))}`,
    ]),
  });
  setCell(223, {
    value: metRangeCorrectionForVe,
    display: metRangeCorrectionForVe == null ? '' : formatSigned(metRangeCorrectionForVe, 1),
    source: 'cell 208 - cell 209',
  });
  const subsequentDeltaVRaw = addValues(cellValue(212), cellValue(219));
  const subsequentDeltaV = roundHalfToEvenStep(subsequentDeltaVRaw, 0.1);
  if (usesSubsequentLogic) {
    setCell(226, {
      value: subsequentDeltaV,
      display: subsequentDeltaV == null ? '' : signed(Number(subsequentDeltaV).toFixed(1)),
      source: 'SUBSEQUENT MET: cell 212 + cell 219 rounded to nearest 0.1',
      comment: veComment(226, 'DELTA V', [
        `Cell 212 VE: ${cellValue(212) == null ? '—' : signed(Number(cellValue(212)).toFixed(1))}`,
        `Cell 219 Prop Temp MV Change: ${cellValue(219) == null ? '—' : signed(Number(cellValue(219)).toFixed(1))}`,
        `Formula: 212 + 219`,
        `Raw Result: ${subsequentDeltaVRaw == null ? 'missing input' : signed(Number(subsequentDeltaVRaw).toFixed(2))}`,
        `Rounded to 0.1: ${subsequentDeltaV == null ? 'missing input' : signed(Number(subsequentDeltaV).toFixed(1))}`,
      ]),
    });
  } else {
    setCell(226, {
      value: deltaVFromRangeCorrection,
      display: signedChoiceValue(
        deltaVFromRangeCorrection,
        ['D', 'I'],
        mvUnitChoiceText === 'Decrease' ? 'D' : mvUnitChoiceText === 'Increase' ? 'I' : null,
        1,
        mvUnitChoiceText === 'Decrease' ? '-' : mvUnitChoiceText === 'Increase' ? '+' : null
      ),
      source: 'Concurrent Met: cell 230 / cell 228 unit correction rounded to nearest 0.1',
      comment: veComment(226, 'DELTA V', [
        `Cell 230 Total RG Corr: ${lazyPlusMetRangeCorrection == null ? '—' : formatSigned(lazyPlusMetRangeCorrection, 1)}`,
        `Cell 228 Choice: ${mvUnitChoiceText || '—'}`,
        `Cell 228 Unit Corr: ${mvUnitCorrectionFromCell228 == null ? '—' : signed(Number(mvUnitCorrectionFromCell228).toFixed(1))}`,
        `Formula: 230 / 228`,
        `Raw Result: ${deltaVFromRangeCorrectionRaw == null ? 'missing input' : Number(deltaVFromRangeCorrectionRaw).toFixed(2)}`,
        `Signed Raw: ${deltaVFromRangeCorrectionSignedRaw == null ? 'missing input' : signed(Number(deltaVFromRangeCorrectionSignedRaw).toFixed(2))}`,
        `Rounded to 0.1: ${deltaVFromRangeCorrection == null ? 'missing input' : signed(Number(deltaVFromRangeCorrection).toFixed(1))}`,
      ]),
    });
  }
  const subsequentMvUnitChoiceText = asNumber(cellValue(226)) == null
    ? ''
    : asNumber(cellValue(226)) >= 0 ? 'Increase' : 'Decrease';
  const subsequentMvUnitCorrection = subsequentMvUnitChoiceText === 'Increase'
    ? cellValue(221)
    : subsequentMvUnitChoiceText === 'Decrease'
      ? cellValue(214)
      : null;
  const subsequentDeltaVForRangeCorrection = asNumber(cellValue(226));
  const subsequentMvUnitCorrectionNumber = asNumber(subsequentMvUnitCorrection);
  const subsequentTotalRangeCorrectionRaw = subsequentDeltaVForRangeCorrection == null || subsequentMvUnitCorrectionNumber == null
    ? null
    : Math.abs(subsequentDeltaVForRangeCorrection) * Math.abs(subsequentMvUnitCorrectionNumber) * (subsequentMvUnitCorrectionNumber < 0 ? -1 : 1);
  const subsequentTotalRangeCorrection = roundHalfToEvenStep(subsequentTotalRangeCorrectionRaw, 1);
  if (usesSubsequentLogic) {
    setCell(228, {
      value: subsequentMvUnitCorrection,
      display: subsequentMvUnitCorrection == null ? '' : `${subsequentMvUnitChoiceText} ${signed(Number(subsequentMvUnitCorrection).toFixed(1))}`,
      source: 'SUBSEQUENT MET: cell 226 sign selects cell 221 if positive, cell 214 if negative',
      comment: veComment(228, 'MV UNIT CORRECTION', [
        `Cell 226 ΔV: ${cellValue(226) == null ? '—' : signed(Number(cellValue(226)).toFixed(1))}`,
        `Choice: ${subsequentMvUnitChoiceText || '—'}`,
        `Source Cell: ${subsequentMvUnitChoiceText === 'Increase' ? '221' : subsequentMvUnitChoiceText === 'Decrease' ? '214' : '—'}`,
        `Filled Value: ${subsequentMvUnitCorrection == null ? 'missing input' : signed(Number(subsequentMvUnitCorrection).toFixed(1))}`,
      ]),
    });
    setCell(229, { value: '', display: '', source: 'SUBSEQUENT MET: unit correction is displayed in cell 228' });
    setCell(230, {
      value: subsequentTotalRangeCorrection,
      display: subsequentTotalRangeCorrection == null ? '' : formatSigned(subsequentTotalRangeCorrection, 1),
      source: 'SUBSEQUENT MET: abs(cell 226) x abs(cell 228); sign follows cell 228 filled value',
      comment: veComment(230, 'TOTAL RG CORR', [
        `Cell 226 ΔV: ${cellValue(226) == null ? '—' : signed(Number(cellValue(226)).toFixed(1))}`,
        `Cell 228 Unit Corr: ${subsequentMvUnitCorrection == null ? '—' : signed(Number(subsequentMvUnitCorrection).toFixed(1))}`,
        `Formula: abs(226) x abs(228), sign follows cell 228`,
        `Raw Result: ${subsequentTotalRangeCorrectionRaw == null ? 'missing input' : signed(Number(subsequentTotalRangeCorrectionRaw).toFixed(2))}`,
        `Rounded Result: ${subsequentTotalRangeCorrection == null ? 'missing input' : formatSigned(subsequentTotalRangeCorrection, 1)}`,
      ]),
    });
  } else {
    setCell(228, { value: mvUnitChoiceText, source: 'Concurrent Met cell 230 sign: + Decrease / - Increase' });
    setCell(229, {
      value: mvUnitCorrectionFromCell228,
      display: signed(mvUnitCorrectionFromCell228 == null ? null : Number(mvUnitCorrectionFromCell228).toFixed(1)),
      source: 'Cell 228 choice selects Table F col10 or col11 at Entry RG cell 89',
      comment: veComment(229, 'MV UNIT CORRECTION', [
        ...entryRgSourceLines(),
        `Cell 228 Choice: ${mvUnitChoiceText || '—'}`,
        `Unit Corr: ${mvUnitCorrectionFromCell228 == null ? 'missing Table F/input' : signed(Number(mvUnitCorrectionFromCell228).toFixed(1))}`,
      ]),
    });
    setCell(230, {
      value: lazyPlusMetRangeCorrection,
      display: lazyPlusMetRangeCorrection == null ? '' : formatSigned(lazyPlusMetRangeCorrection, 1),
      source: da4200Mode === 'concurrent' ? 'CONCURRENT MET: cell 216 - cell 223' : 'cell 216 + cell 223',
      comment: veComment(230, 'TOTAL RANGE CORRECTION', [
        `Cell 216 ΔRG: ${lazyZRangeCorrection == null ? '—' : formatSigned(lazyZRangeCorrection, 1)}`,
        ...(da4200Mode === 'concurrent'
          ? [
              `Cell 223 MET Range Corr: ${cellValue(223) == null ? '—' : formatSigned(cellValue(223), 1)}`,
              'Formula: 216 - 223',
            ]
          : [
              `Cell 223 MET Range Corr: ${metRangeCorrectionForVe == null ? '—' : formatSigned(metRangeCorrectionForVe, 1)}`,
              'Formula: 216 + 223',
            ]),
        `Result: ${lazyPlusMetRangeCorrection == null ? 'missing input' : formatSigned(lazyPlusMetRangeCorrection, 1)}`,
      ]),
    });
  }
  if (usesSubsequentLogic) {
    setCell(231, {
      value: da4200Mode === 'metVE' ? 0 : subsequentVe,
      display: da4200Mode === 'metVE' ? signed(Number(0).toFixed(1)) : (subsequentVe == null ? '' : signed(Number(subsequentVe).toFixed(1))),
      source: da4200Mode === 'metVE' ? 'MET + VE: no POS VE position constant, fixed 0' : 'SUBSEQUENT MET: VE = POS VE + MVV rounded to nearest 0.1',
      comment: veComment(231, 'VE', [
        `POS VE: ${da4200Mode === 'metVE' ? '+0.0 (fixed)' : (concurrentPosVeForSubsequent == null ? '—' : signed(Number(concurrentPosVeForSubsequent).toFixed(1)))}`,
        `MVV: ${batteryMvv == null ? '—' : Number(batteryMvv).toFixed(2)}`,
        `Formula: ${da4200Mode === 'metVE' ? 'POS VE fixed 0 for this mode' : 'VE = POS VE + MVV'}`,
        `Raw VE: ${subsequentVeRaw == null ? 'missing input' : signed(Number(subsequentVeRaw).toFixed(2))}`,
        `Rounded to 0.1: ${da4200Mode === 'metVE' ? '+0.0' : (subsequentVe == null ? 'missing input' : signed(Number(subsequentVe).toFixed(1)))}`,
      ]),
    });
  } else {
    setCell(231, {
      value: posVe,
      display: posVe == null ? '' : signed(Number(posVe).toFixed(1)),
      source: 'POS VE = VE - MVV rounded to nearest 0.1',
      comment: veComment(231, 'POS VE', [
        `VE: ${veFromDeltaVAndPropTemp == null ? '—' : signed(Number(veFromDeltaVAndPropTemp).toFixed(1))}`,
        `MVV: ${batteryMvv == null ? '—' : Number(batteryMvv).toFixed(2)}`,
        `Formula: POS VE = VE - MVV`,
        `Raw POS VE: ${posVeRaw == null ? 'missing input' : signed(Number(posVeRaw).toFixed(2))}`,
        `Rounded to 0.1: ${posVe == null ? 'missing input' : signed(Number(posVe).toFixed(1))}`,
      ]),
    });
  }
  const subsequentCell237Value = addValues(cellValue(223), cellValue(230));
  if (usesSubsequentLogic) {
    setCell(237, {
      value: subsequentCell237Value,
      display: subsequentCell237Value == null ? '' : formatSigned(subsequentCell237Value, 1),
      source: 'SUBSEQUENT MET: cell 223 + cell 230',
      comment: veComment(237, 'TOTAL RANGE CORRECTION', [
        `Cell 223 MET Range Corr: ${cellValue(223) == null ? '—' : formatSigned(cellValue(223), 1)}`,
        `Cell 230 Total RG Corr: ${cellValue(230) == null ? '—' : formatSigned(cellValue(230), 1)}`,
        `Formula: 223 + 230`,
        `Result: ${subsequentCell237Value == null ? 'missing input' : formatSigned(subsequentCell237Value, 1)}`,
      ]),
    });
  } else {
    setCell(237, {
      value: '',
      display: '',
      source: 'cleared by rule',
    });
  }
  const subsequentLazyZDeltaRg = roundHalfToEvenStep(cellValue(237), 10);
  const subsequentLazyZChtRg = cellValue(87);
  const subsequentLazyZRangeAtAdjEl = addValues(subsequentLazyZChtRg, subsequentLazyZDeltaRg);
  const subsequentLazyZTableFAtRg = lookupTableFAtRange(computeMeta?.tableFData, subsequentLazyZRangeAtAdjEl, tableFCurve).row || {};
  const subsequentLazyZElevAtRg = subsequentLazyZTableFAtRg.elevation_mils;
  const subsequentLazyZTiAtRg = subsequentLazyZTableFAtRg.fuze_setting_graze;
  const subsequentLazyZRightTi = addValues(subsequentLazyZTiAtRg, rd.lazyZ?.totalFuzeCorrection);
  if (usesSubsequentLogic) {
    const tableFDriftAtLazyZElevLookup = lookupTableFAtElevation(computeMeta?.tableFData, subsequentLazyZElevAtRg, tableFCurve);
    const driftFromLazyZElev = tableFDriftAtLazyZElevLookup.row?.drift_mils;
    const gftDfCorrFromLazyZ = subtractValues(cellValue(113), driftFromLazyZElev);
    setCell(122, {
      value: gftDfCorrFromLazyZ,
      display: gftDfCorrFromLazyZ == null ? '' : lrText(gftDfCorrFromLazyZ, 1),
      source: 'SUBSEQUENT MET: Total DF - drift from Lazy Z ELEV',
      comment: (
        <>
          <div className="da4200-comment-title">Cell 122 — GFT DF CORR</div>
          <div>Formula: Total DF - drift from Lazy Z ELEV</div>
          <div>Total DF cell 113: {cellValue(113) == null || cellValue(113) === '' ? 'missing input' : lrText(cellValue(113), 1)}</div>
          <div>Lazy Z RG: {subsequentLazyZRangeAtAdjEl == null ? 'missing input' : displayNumber(subsequentLazyZRangeAtAdjEl)}</div>
          <div>Lazy Z ELEV: {subsequentLazyZElevAtRg == null ? 'missing Table F/input' : displayNumber(subsequentLazyZElevAtRg)}</div>
          <div>Curve: {v(tableFCurve)}</div>
          <div>Table F ELEV bracket: {tableFDriftAtLazyZElevLookup.lo && tableFDriftAtLazyZElevLookup.hi ? `${Number(tableFDriftAtLazyZElevLookup.lo.elevation_mils).toFixed(1)} / ${Number(tableFDriftAtLazyZElevLookup.hi.elevation_mils).toFixed(1)}` : 'missing Table F/input'}</div>
          <div>Drift from Lazy Z ELEV: {driftFromLazyZElev == null ? 'missing Table F/input' : Number(driftFromLazyZElev).toFixed(1)}</div>
          <div>Result: {gftDfCorrFromLazyZ == null ? 'missing input' : lrText(gftDfCorrFromLazyZ, 1)}</div>
        </>
      ),
    });
  }
  const fuzeLazyZData = {
    dhd: {
      ...(rd.dhd || {}),
      ...(usesSubsequentLogic
        ? { range: subsequentLazyZChtRg, el: subsequentLazyZElevAtRg, ti: subsequentLazyZRightTi }
        : {}),
    },
    lazyZ: {
      ...(rd.lazyZ || {}),
      ...(usesSubsequentLogic
        ? {
            totalRangeCorrection: subsequentLazyZDeltaRg,
            rangeAtAdjEl: subsequentLazyZRangeAtAdjEl,
            tiAtAdjEl: subsequentLazyZTiAtRg,
      }
        : {}),
    },
  };
  if (usesSubsequentLogic) {
    const subsequentLazyZTiEntry = floorFuzeCorrectionEntry(subsequentLazyZTiAtRg);
    const subsequentFuzeHeaderLabel = (
      <span style={{ fontSize: 'var(--font-size-body)', lineHeight: 1.1, fontWeight: 800 }}>
        FS@ADJ EL(<span style={{ color: C_HL }}>{subsequentLazyZElevAtRg == null ? '—' : displayNumber(subsequentLazyZElevAtRg)}</span>) = <span style={{ color: C_HL }}>{subsequentLazyZTiAtRg == null ? '—' : Number(subsequentLazyZTiAtRg).toFixed(1)}</span>{subsequentLazyZTiEntry == null ? null : <span style={{ color: C_NUM }}>({subsequentLazyZTiEntry})</span>}
      </span>
    );
    setCell(245, {
      value: subsequentLazyZTiAtRg,
      display: subsequentFuzeHeaderLabel,
      source: 'SUBSEQUENT MET: FS at ELEV from current Lazy Z RG lookup',
      comment: rangeRowComment(245, 'FS@ADJ EL', [
        `Lazy Z RG: ${subsequentLazyZRangeAtAdjEl == null ? '—' : displayNumber(subsequentLazyZRangeAtAdjEl)}`,
        `ELEV from current Lazy Z: ${subsequentLazyZElevAtRg == null ? 'missing Table F/input' : displayNumber(subsequentLazyZElevAtRg)}`,
        `TI from current Lazy Z RG: ${subsequentLazyZTiAtRg == null ? 'missing Table F/input' : Number(subsequentLazyZTiAtRg).toFixed(1)}`,
        `Table J entry: ${subsequentLazyZTiAtRg == null ? '—' : `${Number(subsequentLazyZTiAtRg).toFixed(1)} -> ${subsequentLazyZTiEntry}`} (floor, no rounding up)`,
      ]),
    });
  }

  const copyCellValue = (targetCell, sourceCell, title) => {
    setCell(targetCell, {
      value: cellValue(sourceCell),
      display: cellDisplay(sourceCell),
      source: `same as cell ${sourceCell}`,
      comment: rangeRowComment(targetCell, title, [
        `Source: cell ${sourceCell}`,
        `Value: ${v(cellValue(sourceCell))}`,
      ]),
    });
  };
  const fuzeDeltaVVariation = roundHalfToEvenStep(cellValue(226), 0.1);
  setCell(253, {
    value: fuzeDeltaVVariation,
    display: signedChoiceValue(
      fuzeDeltaVVariation,
      ['D', 'I'],
      diSelected(fuzeDeltaVVariation),
      1,
      asNumber(fuzeDeltaVVariation) == null ? null : asNumber(fuzeDeltaVVariation) < 0 ? '-' : '+'
    ),
    source: 'cell 226 rounded to nearest 0.1',
    comment: rangeRowComment(253, 'FUZE ΔV VARIATION', [
      'Source: cell 226',
      `Raw Value: ${v(cellValue(226))}`,
      `Rounded to 0.1: ${fuzeDeltaVVariation == null ? 'missing input' : signed(Number(fuzeDeltaVVariation).toFixed(1))}`,
    ]),
  });
  copyCellValue(260, 155, 'FUZE RANGE WIND VARIATION');
  copyCellValue(267, 164, 'FUZE AIR TEMP VARIATION');
  copyCellValue(274, 171, 'FUZE AIR DENSITY VARIATION');
  const fuzeProjWeightVariation = asNumber(cellValue(178));
  setCell(281, {
    value: fuzeProjWeightVariation ?? 0,
    display: fuzeProjWeightVariation == null ? '0' : cellDisplay(178),
    source: 'same as cell 178, fallback 0 when missing',
    comment: rangeRowComment(281, 'FUZE PROJ WEIGHT VARIATION', [
      'Source: cell 178',
      `Value: ${fuzeProjWeightVariation == null ? 'missing -> 0' : v(fuzeProjWeightVariation)}`,
    ]),
  });

  const tableJFuzeEntry = floorFuzeCorrectionEntry(cellValue(245));
  const tableJEntryLookup = lookupTableJAtFuzeSetting(computeMeta?.tableJData, tableJFuzeEntry);
  const tableJEntryRow = tableJEntryLookup.row || {};
  const tableJFieldDisplay = (value) => value == null ? '' : signed(Number(value).toFixed(3));
  const tableJProductDisplay = (value) => value == null ? '' : value === 0 ? '0.000' : signed(Number(value).toFixed(3));
  const setTableJCorrectionCells = ({ unitCell, plusCell, minusCell, variationCell, title, fields, selector, fallbackUnitZero = false }) => {
    const selected = selector(cellValue(variationCell));
    const unitField = selected ? fields[selected] : null;
    const unitValue = unitField ? tableJEntryRow[unitField] : (fallbackUnitZero ? 0 : null);
    const variation = asNumber(cellValue(variationCell));
    const unitNumber = asNumber(unitValue);
    const product = variation == null || unitNumber == null
      ? null
      : Math.abs(variation) * Math.abs(unitNumber) * (unitNumber < 0 ? -1 : 1);
    setCell(unitCell, {
      value: unitValue,
      display: fallbackUnitZero && !unitField && asNumber(unitValue) === 0 ? '0' : tableJFieldDisplay(unitValue),
      source: `Table J ${unitField || 'missing field'} at floored FS entry from cell 245`,
      comment: rangeRowComment(unitCell, `${title} UNIT CORR`, [
        `FS cell 245 raw TI: ${cellValue(245) == null ? '—' : Number(cellValue(245)).toFixed(1)}`,
        `Table J entry: ${tableJFuzeEntry == null ? '—' : tableJFuzeEntry} (floor, no rounding up)`,
        `Bracket: ${tableJEntryLookup.lo && tableJEntryLookup.hi ? `${tableJEntryLookup.lo.fuze_setting} / ${tableJEntryLookup.hi.fuze_setting}` : 'missing Table J/input'}`,
        `Choice from cell ${variationCell}: ${selected || '—'}`,
        `Field: ${unitField || '—'}`,
        `Interpolated value: ${unitValue == null ? 'missing Table J/input' : (fallbackUnitZero && !unitField && asNumber(unitValue) === 0 ? '0' : signed(Number(unitValue).toFixed(3)))}`,
      ]),
    });
    setCell(plusCell, {
      value: product != null && product >= 0 ? product : null,
      display: product != null && product >= 0 ? tableJProductDisplay(product) : '',
      source: `abs(cell ${variationCell}) x abs(cell ${unitCell}); sign follows UNIT CORRECTION`,
      comment: rangeRowComment(plusCell, `${title} PLUS`, [
        `Cell ${variationCell}: ${v(cellValue(variationCell))}`,
        `Cell ${unitCell}: ${unitValue == null ? '—' : signed(Number(unitValue).toFixed(3))}`,
        'Sign Source: UNIT CORRECTION',
        `Product: ${product == null ? 'missing input' : tableJProductDisplay(product)}`,
      ]),
    });
    setCell(minusCell, {
      value: product != null && product < 0 ? product : null,
      display: product != null && product < 0 ? tableJProductDisplay(product) : '',
      source: `abs(cell ${variationCell}) x abs(cell ${unitCell}); sign follows UNIT CORRECTION`,
      comment: rangeRowComment(minusCell, `${title} MINUS`, [
        `Cell ${variationCell}: ${v(cellValue(variationCell))}`,
        `Cell ${unitCell}: ${unitValue == null ? '—' : signed(Number(unitValue).toFixed(3))}`,
        'Sign Source: UNIT CORRECTION',
        `Product: ${product == null ? 'missing input' : tableJProductDisplay(product)}`,
      ]),
    });
  };
  setTableJCorrectionCells({
    unitCell: 254,
    plusCell: 255,
    minusCell: 256,
    variationCell: 253,
    title: 'FUZE ΔV',
    selector: diSelected,
    fields: { D: 'fs_mv_dec', I: 'fs_mv_inc' },
  });
  setTableJCorrectionCells({
    unitCell: 261,
    plusCell: 262,
    minusCell: 263,
    variationCell: 260,
    title: 'FUZE RANGE WIND',
    selector: htSelected,
    fields: { H: 'fs_headwind', T: 'fs_tailwind' },
  });
  setTableJCorrectionCells({
    unitCell: 268,
    plusCell: 269,
    minusCell: 270,
    variationCell: 267,
    title: 'FUZE AIR TEMP',
    selector: diSelected,
    fields: { D: 'fs_temp_dec', I: 'fs_temp_inc' },
  });
  setTableJCorrectionCells({
    unitCell: 275,
    plusCell: 276,
    minusCell: 277,
    variationCell: 274,
    title: 'FUZE AIR DENSITY',
    selector: diSelected,
    fields: { D: 'fs_dens_dec', I: 'fs_dens_inc' },
  });
  setTableJCorrectionCells({
    unitCell: 282,
    plusCell: 283,
    minusCell: 284,
    variationCell: 281,
    title: 'FUZE PROJ WEIGHT',
    selector: diSelected,
    fields: { D: 'fs_wt_dec', I: 'fs_wt_inc' },
    fallbackUnitZero: true,
  });
  const totalFuzeCorrectionPlus = addValues(
    asNumber(cellValue(255)) ?? 0,
    asNumber(cellValue(262)) ?? 0,
    asNumber(cellValue(269)) ?? 0,
    asNumber(cellValue(276)) ?? 0,
    asNumber(cellValue(283)) ?? 0
  );
  const totalFuzeCorrectionMinus = addValues(
    asNumber(cellValue(256)) ?? 0,
    asNumber(cellValue(263)) ?? 0,
    asNumber(cellValue(270)) ?? 0,
    asNumber(cellValue(277)) ?? 0,
    asNumber(cellValue(284)) ?? 0
  );
  setCell(290, {
    value: totalFuzeCorrectionPlus,
    display: totalFuzeCorrectionPlus == null ? '' : Number(totalFuzeCorrectionPlus).toFixed(2),
    source: 'sum of MET FUZE plus column cells 255,262,269,276,283',
    comment: rangeRowComment(290, 'TOTAL FUZE CORRECTION PLUS', [
      `255: ${v(cellValue(255))}`,
      `262: ${v(cellValue(262))}`,
      `269: ${v(cellValue(269))}`,
      `276: ${v(cellValue(276))}`,
      `283: ${v(cellValue(283))}`,
      `Total: ${totalFuzeCorrectionPlus == null ? 'missing input' : Number(totalFuzeCorrectionPlus).toFixed(2)}`,
    ]),
  });
  setCell(291, {
    value: totalFuzeCorrectionMinus,
    display: totalFuzeCorrectionMinus == null ? '' : Number(totalFuzeCorrectionMinus).toFixed(2),
    source: 'sum of MET FUZE minus column cells 256,263,270,277,284',
    comment: rangeRowComment(291, 'TOTAL FUZE CORRECTION MINUS', [
      `256: ${v(cellValue(256))}`,
      `263: ${v(cellValue(263))}`,
      `270: ${v(cellValue(270))}`,
      `277: ${v(cellValue(277))}`,
      `284: ${v(cellValue(284))}`,
      `Total: ${totalFuzeCorrectionMinus == null ? 'missing input' : Number(totalFuzeCorrectionMinus).toFixed(2)}`,
    ]),
  });
  const lazyZFuzeCorrection = rd.lazyZ?.totalFuzeCorrection;
  setCell(292, {
    value: lazyZFuzeCorrection,
    display: lazyZFuzeCorrection == null ? '' : signed(lazyZFuzeCorrection),
    source: 'Registration Lazy Z totalFuzeCorrection',
    comment: rangeRowComment(292, 'LAZY Z ΔTI', [
      `Lazy Z ΔTI: ${lazyZFuzeCorrection == null ? 'missing Registration Lazy Z' : signed(lazyZFuzeCorrection)}`,
      'No additional rounding applied',
    ]),
  });
  setCell(293, usesSubsequentLogic
    ? { value: '', display: '', source: 'SUBSEQUENT MET: cleared by rule' }
    : { ...cellSourceMap[292], source: 'same as cell 292' });
  const totalFuzePlusNumber = asNumber(totalFuzeCorrectionPlus);
  const totalFuzeMinusNumber = asNumber(totalFuzeCorrectionMinus);
  const smallerFuzeTotal = totalFuzePlusNumber == null || totalFuzeMinusNumber == null
    ? null
    : Math.min(Math.abs(totalFuzePlusNumber), Math.abs(totalFuzeMinusNumber));
  const largerFuzeColumn = smallerFuzeTotal == null
    ? null
    : Math.abs(totalFuzePlusNumber) >= Math.abs(totalFuzeMinusNumber) ? 'plus' : 'minus';
  setCell(297, {
    value: largerFuzeColumn === 'plus' ? smallerFuzeTotal : null,
    display: largerFuzeColumn === 'plus' ? Number(smallerFuzeTotal).toFixed(2) : '',
    source: 'smaller value between cells 290 and 291 displayed in larger plus column',
    comment: rangeRowComment(297, 'SMALLER FUZE TOTAL PLUS', [
      `Cell 290: ${totalFuzePlusNumber == null ? '—' : Number(totalFuzePlusNumber).toFixed(2)}`,
      `Cell 291: ${totalFuzeMinusNumber == null ? '—' : Number(totalFuzeMinusNumber).toFixed(2)}`,
      `Smaller: ${smallerFuzeTotal == null ? 'missing input' : Number(smallerFuzeTotal).toFixed(2)}`,
      `Displayed in larger column: ${largerFuzeColumn || '—'}`,
    ]),
  });
  setCell(298, {
    value: largerFuzeColumn === 'minus' ? smallerFuzeTotal : null,
    display: largerFuzeColumn === 'minus' ? Number(smallerFuzeTotal).toFixed(2) : '',
    source: 'smaller value between cells 290 and 291 displayed in larger minus column',
    comment: rangeRowComment(298, 'SMALLER FUZE TOTAL MINUS', [
      `Cell 290: ${totalFuzePlusNumber == null ? '—' : Number(totalFuzePlusNumber).toFixed(2)}`,
      `Cell 291: ${totalFuzeMinusNumber == null ? '—' : Number(totalFuzeMinusNumber).toFixed(2)}`,
      `Smaller: ${smallerFuzeTotal == null ? 'missing input' : Number(smallerFuzeTotal).toFixed(2)}`,
      `Displayed in larger column: ${largerFuzeColumn || '—'}`,
    ]),
  });
  const fuzeDifference = totalFuzePlusNumber == null || totalFuzeMinusNumber == null
    ? null
    : Math.abs(Math.abs(totalFuzePlusNumber) - Math.abs(totalFuzeMinusNumber));
  const metFuzeCorrectionSigned = fuzeDifference == null
    ? null
    : largerFuzeColumn === 'plus'
      ? fuzeDifference
      : largerFuzeColumn === 'minus'
        ? -fuzeDifference
        : null;
  const metFuzeCorrectionRounded = metFuzeCorrectionSigned == null ? null : roundHalfToEvenStep(metFuzeCorrectionSigned, 0.1);
  setCell(304, {
    value: largerFuzeColumn === 'plus' ? fuzeDifference : null,
    display: largerFuzeColumn === 'plus' ? Number(fuzeDifference).toFixed(2) : '',
    source: 'difference between cells 290 and 291 displayed in plus column when plus is larger',
    comment: rangeRowComment(304, 'FUZE DIFFERENCE PLUS', [
      `Cell 290: ${totalFuzePlusNumber == null ? '—' : Number(totalFuzePlusNumber).toFixed(2)}`,
      `Cell 291: ${totalFuzeMinusNumber == null ? '—' : Number(totalFuzeMinusNumber).toFixed(2)}`,
      `Difference: ${fuzeDifference == null ? 'missing input' : Number(fuzeDifference).toFixed(2)}`,
    ]),
  });
  setCell(305, {
    value: largerFuzeColumn === 'minus' ? fuzeDifference : null,
    display: largerFuzeColumn === 'minus' ? Number(fuzeDifference).toFixed(2) : '',
    source: 'difference between cells 290 and 291 displayed in minus column when minus is larger',
    comment: rangeRowComment(305, 'FUZE DIFFERENCE MINUS', [
      `Cell 290: ${totalFuzePlusNumber == null ? '—' : Number(totalFuzePlusNumber).toFixed(2)}`,
      `Cell 291: ${totalFuzeMinusNumber == null ? '—' : Number(totalFuzeMinusNumber).toFixed(2)}`,
      `Difference: ${fuzeDifference == null ? 'missing input' : Number(fuzeDifference).toFixed(2)}`,
    ]),
  });
  setCell(306, {
    value: metFuzeCorrectionRounded,
    display: metFuzeCorrectionRounded == null ? '' : formatSignedFixed(metFuzeCorrectionRounded, 0.1, 1),
    source: 'reference from cells 304/305 rounded to 0.1 with plus/minus sign',
    comment: rangeRowComment(306, 'MET FUZE CORRECTION REFERENCE', [
      `Cell 304: ${v(cellValue(304))}`,
      `Cell 305: ${v(cellValue(305))}`,
      `Raw Signed: ${metFuzeCorrectionSigned == null ? 'missing input' : signed(Number(metFuzeCorrectionSigned).toFixed(2))}`,
      `Rounded: ${metFuzeCorrectionRounded == null ? 'missing input' : formatSignedFixed(metFuzeCorrectionRounded, 0.1, 1)}`,
    ]),
  });
  setCell(300, {
    ...cellSourceMap[306],
    source: 'same as cell 306',
  });
  const posFuzeCorrection = subtractValues(cellValue(292), cellValue(306));
  const carriedPosFuzeCorrection = firstPresent(
    computeMeta?.posConstants?.posFuzeCorr,
    computeMeta?.concurrentMetValues?.posFuzeCorr?.value,
    computeMeta?.posConstantsDisplay?.posFuzeCorr
  );
  const carriedPosFuzeCorrectionValue = asNumber(carriedPosFuzeCorrection);
  setCell(313, da4200Mode === 'metVE'
    ? {
        value: 0,
        display: formatSignedFixed(0, 0.1, 1),
        source: 'MET + VE: no POS FUZE CORR position constant, fixed 0',
        comment: rangeRowComment(313, 'POS FUZE CORRECTION', [
          'MET + VE does not use Concurrent position constants in this flow',
          'Result: +0.0',
        ]),
      }
    : {
        value: posFuzeCorrection,
        display: posFuzeCorrection == null ? '' : formatSignedFixed(posFuzeCorrection, 0.1, 1),
        source: 'cell 292 TOTAL FUZE CORRECTION - cell 306 MET FUZE CORRECTION',
        comment: rangeRowComment(313, 'POS FUZE CORRECTION', [
          `TOTAL FUZE CORRECTION cell 292: ${v(cellValue(292))}`,
          `MET FUZE CORRECTION cell 306: ${v(cellValue(306))}`,
          `Formula: 292 - 306`,
          `Result: ${posFuzeCorrection == null ? 'missing input' : formatSignedFixed(posFuzeCorrection, 0.1, 1)}`,
        ]),
      });
  setCell(307, da4200Mode === 'concurrent'
    ? {
        value: posFuzeCorrection,
        display: posFuzeCorrection == null ? '' : formatSignedFixed(posFuzeCorrection, 0.1, 1),
        source: 'CONC MET: cell 292 (Lazy Z ΔTI) - cell 306 (Met Fuze Correction)',
        comment: rangeRowComment(307, 'POS FUZE CORRECTION', [
          'CONC MET: Lazy Z ΔTI minus concurrent Met Fuze Correction',
          `Cell 292 Lazy Z ΔTI: ${v(cellValue(292))}`,
          `Cell 306 Met Fuze Corr: ${v(cellValue(306))}`,
          `Formula: 292 - 306`,
          `Result: ${posFuzeCorrection == null ? 'missing input' : formatSignedFixed(posFuzeCorrection, 0.1, 1)}`,
        ]),
      }
    : da4200Mode === 'subsequent'
      ? {
          value: carriedPosFuzeCorrectionValue,
          display: carriedPosFuzeCorrectionValue == null ? '' : formatSignedFixed(carriedPosFuzeCorrectionValue, 0.1, 1),
          source: 'SUBSEQUENT MET: carried POS FUZE CORR from selected Concurrent Met',
          comment: rangeRowComment(307, 'POS FUZE CORRECTION', [
            'SUBSEQUENT MET: use POS FUZE CORR carried from selected Concurrent Met',
            `Carried POS FUZE CORR: ${carriedPosFuzeCorrectionValue == null ? 'missing input' : formatSignedFixed(carriedPosFuzeCorrectionValue, 0.1, 1)}`,
          ]),
        }
    : {
        ...cellSourceMap[313],
        source: 'same as POS FUZE CORRECTION output cell',
      });
  const subsequentTotalFuzeCorrection = addValues(cellValue(307), cellValue(300));
  setCell(314, usesSubsequentLogic
    ? {
        value: subsequentTotalFuzeCorrection,
        display: subsequentTotalFuzeCorrection == null ? '' : formatSignedFixed(subsequentTotalFuzeCorrection, 0.1, 1),
        source: 'SUBSEQUENT MET: cell 307 + cell 300',
        comment: rangeRowComment(314, 'TOTAL FUZE CORRECTION', [
          `Cell 307 POS FUZE CORR: ${cellValue(307) == null ? '—' : formatSignedFixed(cellValue(307), 0.1, 1)}`,
          `Cell 300 MET FUZE CORR: ${cellValue(300) == null ? '—' : formatSignedFixed(cellValue(300), 0.1, 1)}`,
          `Formula: 307 + 300`,
          `Result: ${subsequentTotalFuzeCorrection == null ? 'missing input' : formatSignedFixed(subsequentTotalFuzeCorrection, 0.1, 1)}`,
        ]),
      }
    : { value: '', display: '', source: 'blank' });

  const lazyZDeltaTiFromCell314 = usesSubsequentLogic ? cellValue(314) : null;
  const visibleLazyZRightTi = usesSubsequentLogic
    ? addValues(subsequentLazyZTiAtRg, lazyZDeltaTiFromCell314)
    : null;
  const metRangeK = usesSubsequentLogic
    ? divideValues(subsequentLazyZRangeAtAdjEl, cellValue(87), 0.001)
    : null;
  const metTimeK = usesSubsequentLogic
    ? divideValues(visibleLazyZRightTi, subsequentLazyZTiAtRg, 0.001)
    : null;
  const metRangeKDisplay = metRangeK == null ? '' : Number(metRangeK).toFixed(3);
  const metTimeKDisplay = metTimeK == null ? '' : Number(metTimeK).toFixed(3);
  const metDkDisplay = usesSubsequentLogic ? cellDisplay(122) : '';
  const visibleLazyZRightTiDisplay = asNumber(visibleLazyZRightTi) == null ? '—' : Number(visibleLazyZRightTi).toFixed(1);
  const subsequentLazyZTiAtRgDisplay = asNumber(subsequentLazyZTiAtRg) == null ? '—' : Number(subsequentLazyZTiAtRg).toFixed(1);
  setCell(287, usesSubsequentLogic
    ? {
        value: metRangeK,
        display: metRangeKDisplay,
        source: 'SUBSEQUENT MET: ADJ RG / CHT RG',
        comment: rangeRowComment(287, 'RK', [
          `ADJ RG: ${subsequentLazyZRangeAtAdjEl == null ? '—' : displayNumber(subsequentLazyZRangeAtAdjEl)}`,
          `CHT RG cell 87: ${cellValue(87) == null ? '—' : displayNumber(cellValue(87))}`,
          'Formula: ADJ RG / CHT RG',
          `Result: ${metRangeKDisplay || 'missing input'}`,
        ]),
      }
    : { value: '', display: '', source: 'blank' });
  setCell(294, usesSubsequentLogic
    ? {
        value: metTimeK,
        display: metTimeKDisplay,
        source: 'SUBSEQUENT MET: Lazy Z right TI / TI @ ELEV',
        comment: rangeRowComment(294, 'TK', [
          `Lazy Z right TI: ${visibleLazyZRightTiDisplay}`,
          `TI @ ELEV: ${subsequentLazyZTiAtRgDisplay}`,
          'Formula: Lazy Z right TI / TI @ ELEV',
          `Result: ${metTimeKDisplay || 'missing input'}`,
        ]),
      }
    : { value: '', display: '', source: 'blank' });
  setCell(301, usesSubsequentLogic
    ? {
        value: cellValue(122),
        display: metDkDisplay,
        source: 'SUBSEQUENT MET: same as cell 122',
        comment: rangeRowComment(301, 'DK', [
          'Source: cell 122',
          `Value: ${metDkDisplay || 'missing input'}`,
        ]),
      }
    : { value: '', display: '', source: 'blank' });

  if (usesSubsequentLogic) {
    fuzeLazyZData.lazyZ.totalFuzeCorrection = lazyZDeltaTiFromCell314;
    fuzeLazyZData.dhd.ti = visibleLazyZRightTi;
    fuzeLazyZData.lazyZ.rangeK = metRangeK;
    fuzeLazyZData.lazyZ.rangeKLabel = metRangeKDisplay || '—';
    fuzeLazyZData.lazyZ.timeK = metTimeK;
    fuzeLazyZData.lazyZ.timeKLabel = metTimeKDisplay || '—';
    fuzeLazyZData.lazyZ.gftDeflectionCorrection = cellValue(122);
    fuzeLazyZData.lazyZ.gftDeflectionLabel = metDkDisplay || '—';
  }

  const concurrentValues = {
    posDfCorr: {
      cell: 114,
      value: cellValue(114),
      display: lrText(cellValue(114), 1),
    },
    posVe: {
      cell: 231,
      value: cellValue(231),
      display: cellDisplay(231),
    },
    posFuzeCorr: {
      cell: 307,
      value: cellValue(307),
      display: cellDisplay(307),
    },
  };
  const totalCorrections = {
    totRangeCorr: {
      cell: 237,
      value: cellValue(237),
      display: cellDisplay(237),
    },
    totDfCorr: {
      cell: 113,
      value: cellValue(113),
      display: cellDisplay(113),
    },
    totFuzeCorr: {
      cell: 314,
      value: cellValue(314),
      display: cellDisplay(314),
    },
    rk: {
      cell: 287,
      value: cellValue(287),
      display: cellDisplay(287),
    },
    tk: {
      cell: 294,
      value: cellValue(294),
      display: cellDisplay(294),
    },
    dk: {
      cell: 301,
      value: cellValue(301),
      display: cellDisplay(301),
    },
    factors: {
      rk: cellDisplay(287) || '—',
      tk: cellDisplay(294) || '—',
      dk: cellDisplay(301) || '—',
    },
    lazyZElev: {
      source: 'Lazy Z ELEV',
      value: usesSubsequentLogic ? subsequentLazyZElevAtRg : null,
      display: usesSubsequentLogic && subsequentLazyZElevAtRg != null ? displayNumber(subsequentLazyZElevAtRg) : '',
    },
    lazyZSnapshot: usesSubsequentLogic ? {
      mode: da4200Mode,
      savedAt: new Date().toISOString(),
      diagramData: fuzeLazyZData,
      diagramSvg: buildLazyZDiagramSvg(fuzeLazyZData),
    } : null,
  };

  /* sequential cell counter — global across all visible DA4200 grid cells */
  let c = 0;
  const nextCell = (span = 1) => {
    const current = c + 1;
    c += span;
    return current;
  };
  const consumeCells = (count = 1) => {
    c += count;
    return null;
  };

  return (
    <div className={`da4200-scroll ${showCellNumbers ? '' : 'da4200-cell-numbers-hidden'}`.trim()} style={{ overflowY: 'auto', height: '100%', padding: '4px 6px', fontSize: 'var(--font-size-label)', userSelect: 'text' }}>
      <ConcurrentValuesReporter mode={da4200Mode} values={concurrentValues} onChange={onConcurrentValuesChange} reportKey={computeResult} />
      <TotalCorrectionsReporter mode={da4200Mode} values={totalCorrections} onChange={onTotalCorrectionsChange} reportKey={computeResult} />

      {/* Title */}
      <div style={{ position: 'relative', minHeight: toolbar ? '34px' : 'auto' }}>
        {toolbar ? (
          <div style={{ position: 'absolute', top: 0, right: 0, zIndex: 5 }}>
            {toolbar}
          </div>
        ) : null}
        {usesSubsequentLogic && (
          <div style={{ position: 'absolute', top: 0, left: 0, zIndex: 5, fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-label)', fontWeight: 700, letterSpacing: 'var(--letter-spacing-label)', color: da4200Mode === 'metVE' ? 'var(--fdc-yellow-value)' : '#38BDF8', lineHeight: 1 }}>
            {da4200Mode === 'metVE' ? 'MET + VE' : 'SUBSEQUENT MET'}
          </div>
        )}
      <div style={{ textAlign: 'center', color: C_HDR, fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-value)', fontWeight: 700, letterSpacing: 'var(--letter-spacing-command)', marginBottom: '1px' }}>
        MET DATA CORRECTION SHEET
      </div>
      <div style={{ textAlign: 'center', color: C_LBL, fontSize: 'var(--font-size-micro)', marginBottom: '5px' }}>
        For use of this form, see TC 3-09.81; the proponent agency is TRADOC.
      </div>
      </div>


      {/* ══ TABLE 1: BATTERY DATA + MET MESSAGE ══ */}
      <div style={WRAP}>
        <table style={TBL}>
          <colgroup>
            <col style={{ width: '46%' }} />
            <col style={{ width: '54%' }} />
          </colgroup>
          <tbody>
            <tr>
              {/* ─ BATTERY DATA ─ */}
              <td style={{ verticalAlign: 'top', padding: 0, borderRight: BD }}>
                <table style={{ ...TBL, tableLayout: 'fixed' }}>
                  <colgroup>
                    {Array.from({ length: 4 }).map((_, i) => <col key={i} style={{ width: '25%' }} />)}
                  </colgroup>
                  <thead>
                    <tr>
                      <th colSpan={4} style={{ borderBottom: BD, textAlign: 'center', padding: '3px 4px', fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-detail)', letterSpacing: 'var(--letter-spacing-label)', color: C_HDR, fontWeight: 700 }}>
                        BATTERY DATA
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <TC n={nextCell()} label="CHARGE"   value={v(cellValue(1))} />
                      <TC n={nextCell()} label="ADJ QE"   value={v(cellValue(2))} hl />
                      <TC n={nextCell()} label="CHART RG" value={v(cellValue(3))} />
                      <TC n={nextCell()} label="LATITUDE" value={v(cellValue(4))} />
                    </tr>
                    <tr>
                      <TC n={nextCell(2)} label="ALT OF BTRY" value={v(cellValue(5))} colSpan={2} />
                      <TC colSpan={2} n={nextCell(2)} label="ALT OF BTRY" sub="(10 m)" value={v(cellValue(7))} />
                    </tr>
                    <tr>
                      <TC n={nextCell(2)} label="ALT OF MDP" value="" colSpan={2} />
                      <TC n={nextCell(2)} label="ALT OF MDP" value={v(cellValue(11))} colSpan={2} />
                    </tr>
                    <tr>
                      <TC n={nextCell(2)} label="BTRY ABOVE BELOW MDP" sub="(Δ h)" value={v(cellValue(13))} colSpan={2} />
                      <TC n={nextCell()} label="+" value={v(cellValue(15))} />
                      <TC n={nextCell()} label="−" value={v(cellValue(16))} />
                    </tr>
                    <tr>
                      <TC n={nextCell(2)} label="ALT OF TARGET" sub="(nearest meter)" value={v(cellValue(17))} colSpan={2} />
                      <TC colSpan={2} n={nextCell(2)} label="ALT OF TARGET" sub="(10 m)" value={v(cellValue(19))} />
                    </tr>
                    <tr>
                      <TC n={nextCell(2)} label="HEIGHT OF BURST ABOVE TARGET" value={v(cellValue(21))} colSpan={2} />
                      <TC colSpan={2} n={nextCell(2)} label="HOB" sub="(10 m)" value={v(cellValue(23))} />
                    </tr>
                    <tr>
                      <TC n={nextCell(2)} label="ALT OF BURST" value={v(cellValue(25))} colSpan={2} />
                      <TC colSpan={2} n={nextCell(2)} label="ALT OF BURST" value={v(cellValue(27))} />
                    </tr>
                    <tr>
                      <TC n={nextCell(2)} label="ALT OF BTRY" sub="(nearest meter)" value={v(cellValue(29))} colSpan={2} />
                      <TC colSpan={2} n={nextCell(2)} label="ALT OF BTRY" value={v(cellValue(31))} />
                    </tr>
                    <tr>
                      <TC n={nextCell(2)} label="HEIGHT OF TARGET (burst) ABOVE GUN" sub="(m)" value={v(cellValue(33))} hl colSpan={2} />
                      <TC colSpan={2} n={nextCell(2)} label="HEIGHT ABOVE GUN" value={v(cellValue(35))} hl />
                    </tr>
                  </tbody>
                </table>
              </td>

              {/* ─ MET MESSAGE ─ */}
              <td style={{ verticalAlign: 'top', padding: 0 }}>
                <table style={{ ...TBL, tableLayout: 'fixed' }}>
                  <colgroup>
                    {Array.from({ length: 6 }).map((_, i) => <col key={i} style={{ width: '16.6667%' }} />)}
                  </colgroup>
                  <thead>
                    <tr>
                      <th colSpan={6} style={{ borderBottom: BD, textAlign: 'center', padding: '3px 4px', fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-detail)', letterSpacing: 'var(--letter-spacing-label)', color: C_HDR, fontWeight: 700 }}>
                        MET MESSAGE
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <TC n={nextCell(2)} label="TYPE MESSAGE" value={v(cellValue(37))} colSpan={2} />
                      <TC n={nextCell(2)} label="OCTANT"       value={v(cellValue(39))} colSpan={2} />
                      <TC n={nextCell(2)} label="AREA / UNIT"  value={v(cellValue(41))} colSpan={2} />
                    </tr>
                    <tr>
                      <TC n={nextCell(2)} label="DATE"     value={v(cellValue(43))} colSpan={2} />
                      <TC n={nextCell(2)} label="TIME"     value={v(cellValue(45))} colSpan={2} />
                      <TC n={nextCell()} label="ALT MDP"  value={v(cellValue(47))} />
                      <TC n={nextCell()} label="PRESSURE" value={v(cellValue(48))} />
                    </tr>
                    <tr>
                      <TC n={nextCell(2)} label="LINE NO."    value={v(cellValue(49))} colSpan={2} />
                      <TC n={nextCell()} label="WIND DIR"    value={v(cellValue(51))} />
                      <TC n={nextCell()} label="WIND SPEED"  value={v(cellValue(52))} />
                      <TC n={nextCell()} label="AIR TEMP"    value={v(cellValue(53))} />
                      <TC n={nextCell()} label="AIR DENSITY" value={v(cellValue(54))} />
                    </tr>
                    <tr>
                      <TC n={nextCell(4)} label="Δ h CORRECTION" value={v(cellValue(55))} colSpan={4} />
                      <TC n={nextCell()} label="+" value={cellValue(59)} />
                      <TC n={nextCell()} label="−" value={cellValue(60)} />
                    </tr>
                    <tr>
                      <TC n={nextCell(4)} label="CORRECTED VALUES" value={v(cellValue(61))} colSpan={4} />
                      <TC n={nextCell()} label="" value={v(cellValue(65))} />
                      <TC n={nextCell()} label="" value={v(cellValue(66))} />
                    </tr>
                    <tr>
                      <TLC n={nextCell()} line1="Air Temp" line2="Conversion Ratio" value="" />
                      <SpacerTD n={nextCell()} />
                      <VerticalSplitFormulaCell n={nextCell()} line1={`(${v(cellValue(55)) || '—'} × 6.5)`} line2="÷ 2880.16" value={v(airTempConversionRatio)} />
                      <TLC n={nextCell()} line1="Air Density" line2="Conversion Ratio" value="" />
                      <SpacerTD n={nextCell()} />
                      <VerticalSplitFormulaCell n={nextCell()} line1={`(${v(cellValue(55)) || '—'} × 5.6)`} line2="÷ 600" value={v(airDensityConversionRatio)} />
                    </tr>
                    <tr>
                      <SpacerTD n={nextCell()} />
                      <SpacerTD n={nextCell()} />
                      {nextCell(), undefined}
                      <SpacerTD n={nextCell()} />
                      <SpacerTD n={nextCell()} />
                      {nextCell(), undefined}
                    </tr>
                    <tr>
                      {Array.from({ length: 6 }).map((_, i) => <SpacerTD key={`met-fill-c-${i}`} n={nextCell()} />)}
                    </tr>
                    <tr>
                      <TC n={nextCell(2)} label="COMP RG"  value={v(cellValue(85))} colSpan={2} comment={cellComment(85)} />
                      <TC n={nextCell(2)} label="CHART RG" value={v(cellValue(87))} colSpan={2} />
                      <TC n={nextCell(2)} label="ENTRY RG" value={cellDisplay(89)} comment={cellComment(89)} colSpan={2} />
                    </tr>
                  </tbody>
                </table>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* ══ TABLE 2: WIND COMPONENTS AND DEFLECTION ══ */}
      <div style={WRAP}>
        <SectionHdr title={`WIND COMPONENTS AND DEFLECTION${da4200Mode === 'concurrent' ? ' (CONCURRENT MET)' : da4200Mode === 'subsequent' ? ' (SUBSEQUENT MET)' : da4200Mode === 'metVE' ? ' (MET + VE)' : ''}`} />
        <table style={TBL}>
          <colgroup>
            {Array.from({ length: 9 }).map((_, i) => <col key={i} style={{ width: '11.11%' }} />)}
          </colgroup>
          <tbody>
            <tr>
              <TC n={nextCell(2)} label="WHEN DIRECTION OF WIND IS LESS THAN DIR FIRE ADD" value="" colSpan={2} />
              <TC n={nextCell(2)} label="" value="6400" colSpan={2} />
              {usesSubsequentLogic ? (
                <TC n={nextCell(2)} label="POS DF CORR" value={cellDisplay(95)} comment={cellComment(95)} colSpan={2} />
              ) : da4200Mode === 'concurrent' ? (
                <>
                  <TC n={nextCell()} label="Total DEFL CORR" value="" />
                  <TC n={nextCell()} label="" value={cellDisplay(96)} comment={cellComment(96)} />
                </>
              ) : (
                <SpacerTD n={nextCell(2)} colSpan={2} />
              )}
              <SpacerTD n={nextCell()} />
              <SpacerTD n={nextCell()} />
              <SpacerTD n={nextCell()} />
            </tr>
            <tr>
              <TC n={nextCell(2)} label="DIRECTION OF WIND" value="" colSpan={2} />
              <TC n={nextCell(2)} label="" value={v(cellValue(102))} colSpan={2} />
              {usesSubsequentLogic ? (
                <TC n={nextCell(2)} label="Met DEFL CORR" value={cellDisplay(105)} comment={cellComment(105)} colSpan={2} />
              ) : da4200Mode === 'concurrent' ? (
                <>
                  <TC n={nextCell()} label="Met DEFL CORR" value="" />
                  <TC n={nextCell()} label="" value={cellDisplay(105)} comment={cellComment(105)} />
                </>
              ) : (
                <SpacerTD n={nextCell(2)} colSpan={2} />
              )}
              <SpacerTD n={nextCell()} />
              <SpacerTD n={nextCell()} />
              <SpacerTD n={nextCell()} />
            </tr>
            <tr>
              <SpacerTD colSpan={2} n={nextCell(2)} height="16px" />
              <TC n={nextCell(2)} label="" value={v(cellValue(111))} colSpan={2} />
              {usesSubsequentLogic ? (
                <TC n={nextCell(2)} label="TOTAL DF CORR" value={cellDisplay(113)} comment={cellComment(113)} colSpan={2} glow />
              ) : da4200Mode === 'concurrent' ? (
                <>
                  <TC n={nextCell()} label="POS DF CORR" value="" />
                  <TC n={nextCell()} label="" value={cellDisplay(114)} comment={cellComment(114)} glow />
                </>
              ) : (
                <SpacerTD n={nextCell(2)} colSpan={2} height="16px" />
              )}
              {Array.from({ length: 3 }).map((_, i) => <SpacerTD key={`wind-separator-${i}`} n={nextCell()} height="16px" />)}
            </tr>
            <tr>
              <TC n={nextCell(2)} label="DIRECTION OF FIRE" value={formatFourDigitMils(cellValue(118))} colSpan={2} />
              <TC n={nextCell(2)} label="" value={formatFourDigitMils(cellValue(120))} colSpan={2} />
              {usesSubsequentLogic ? (
                <TC n={nextCell(2)} label="GFT DF CORR" value={cellDisplay(122)} comment={cellComment(122)} colSpan={2} />
              ) : (
                <SpacerTD n={nextCell(2)} colSpan={2} />
              )}
              <SpacerTD n={nextCell()} />
              <TC n={nextCell()} label="ROTATION CORR" value="" />
              <TC n={nextCell()} label="" value={cellDisplay(126)} comment={cellComment(126)} />
            </tr>
            <tr>
              <TC n={nextCell(2)} label="CHART DIRECTION OF WIND" value="" colSpan={2} />
              <TC n={nextCell(2)} label="" value={cellDisplay(129)} colSpan={2} comment={cellComment(129)} />
              <SpacerTD n={nextCell()} />
              <SpacerTD n={nextCell()} />
              <SpacerTD n={nextCell()} />
              <TC n={nextCell()} label="Drift Corr" value="" hl />
              <TC n={nextCell()} label="" value={cellDisplay(135)} hl comment={cellComment(135)} />
            </tr>
            <tr>
              <TC n={nextCell(2)} label="Cross Wind Speed" value={v(cellValue(136))} colSpan={2} />
              <TC
                n={nextCell(2)}
                label="Crosswind Comp"
                value={cellDisplay(138)}
                colSpan={2}
                comment={cellComment(138)}
              />
              <TC
                n={nextCell(2)}
                label=""
                value={cellDisplay(140)}
                colSpan={2}
                hl
                comment={cellComment(140)}
              />
              <TC  n={nextCell()} label="UNIT CORR" value={v(asNumber(cellValue(142)) == null ? null : Number(cellValue(142)).toFixed(1))} comment={cellComment(142)} />
              <TC n={nextCell()} label="CROSS WIND CORR" value="" />
              <TC n={nextCell()} label="" value={cellDisplay(144)} comment={cellComment(144)} />
            </tr>
            <tr>
              <TC  n={nextCell(2)} label="RANGE WIND SPEED" value={v(cellValue(145))} colSpan={2} />
              <TC
                n={nextCell(2)}
                label="Range Wind Comp"
                value={cellDisplay(147)}
                colSpan={2}
                comment={cellComment(147)}
              />
              <TC
                n={nextCell(2)}
                label=""
                value={cellDisplay(149)}
                colSpan={2}
                comment={cellComment(149)}
              />
              <TC  n={nextCell()} label="" value={cellDisplay(151)} comment={cellComment(151)} />
              <TC  n={nextCell()} label="MET DEFL CORR" value="" hl />
              <TC  n={nextCell()} label="" value={cellDisplay(153)} hl comment={cellComment(153)} />
            </tr>
          </tbody>
        </table>
      </div>

      {/* ══ TABLE 3: MET RANGE CORRECTION ══ */}
      <div style={WRAP}>
        <SectionHdr title="MET RANGE CORRECTION" />
        <table style={{ ...TBL, tableLayout: 'fixed' }}>
          <colgroup>
            {[0,1,2,3,4,5,6].map(i => <col key={i} style={{ width: '14.28%' }} />)}
          </colgroup>
          <thead>
            <tr>
              <TH align="left"> </TH>
              <TH>KNOWN VALUES</TH>
              <TH>STANDARD VALUES</TH>
              <TH>VARIATIONS FROM STANDARD</TH>
              <TH>UNIT CORRECTIONS</TH>
              <TH>PLUS</TH>
              <TH>MINUS</TH>
            </tr>
          </thead>
          <tbody>
            {[
              { l1: 'RANGE WIND', l2: 'T/H', cells: [155, 156, 157, 158, 159, 160] },
              { l1: 'AIR TEMP', l2: 'D/I', cells: [162, 163, 164, 165, 166, 167] },
              { l1: 'AIR DENSITY', l2: 'D/I', cells: [169, 170, 171, 172, 173, 174] },
              { l1: 'PROJ WEIGHT', l2: 'D/I', cells: [176, 177, 178, 179, 180, 181] },
              { l1: 'ROTATION', l2: '', cells: [183, 184, 185, 186, 187, 188] },
            ].map((row) => (
              <tr key={row.l1}>
                <TDLabel n={nextCell()} line1={row.l1} line2={row.l2} />
                {row.cells.map((cellNumber, index) => (
                  <TD
                    key={cellNumber}
                    n={nextCell()}
                    color={index === 4 ? C_HL : index === 5 ? C_VAL : C_VAL}
                    comment={cellComment(cellNumber)}
                  >
                    {cellDisplay(cellNumber)}
                  </TD>
                ))}
              </tr>
            ))}
            <tr>
              <SpacerTD colSpan={5} n={nextCell(5)} />
              <TD n={nextCell()} color={C_HL} comment={cellComment(194)}>{cellDisplay(194)}</TD>
              <TD n={nextCell()} color={C_VAL} comment={cellComment(195)}>{cellDisplay(195)}</TD>
            </tr>
            <tr>
              <SpacerTD colSpan={5} n={nextCell(5)} />
              <TD n={nextCell()} color={C_HL} comment={cellComment(201)}>{cellDisplay(201)}</TD>
              <TD n={nextCell()} color={C_VAL} comment={cellComment(202)}>{cellDisplay(202)}</TD>
            </tr>
            <tr>
              <TD colSpan={5} align="right" n={nextCell(5)} style={{ fontSize: 'var(--font-size-label)', color: C_LBL, fontWeight: 700 }}>MET RANGE CORR</TD>
              <TD color={C_HL} n={nextCell()} style={{ fontSize: 'var(--font-size-input)', fontWeight: 700 }} comment={cellComment(208)}>{cellDisplay(208)}</TD>
              <TD color={C_VAL} n={nextCell()} style={{ fontSize: 'var(--font-size-input)', fontWeight: 700 }} comment={cellComment(209)}>{cellDisplay(209)}</TD>
            </tr>
          </tbody>
        </table>
      </div>

      {/* ══ TABLE 4: COMPUTATION OF VE ══ */}
      <div style={WRAP}>
        <SectionHdr title={`COMPUTATION OF VE${da4200Mode === 'concurrent' ? ' (CONCURRENT MET)' : da4200Mode === 'subsequent' ? ' (SUBSEQUENT MET)' : da4200Mode === 'metVE' ? ' (MET + VE)' : ''}`} />
        <table style={{ ...TBL, tableLayout: 'fixed' }}>
          <colgroup>
            <col style={{ width: '14%' }} />
            <col style={{ width: '14%' }} />
            <col style={{ width: '14%' }} />
            <col style={{ width: '14%' }} />
            <col style={{ width: '15.4%' }} />
            <col style={{ width: '14.3%' }} />
            <col style={{ width: '14.3%' }} />
          </colgroup>
          <tbody>
            <tr>
              <TC n={nextCell()} label="PROP TEMP" value={v(cellValue(210))} rowSpan={2} />
              <TC n={nextCell()} label="VE" value="" hl={da4200Mode === 'metVE' || da4200Mode === 'concurrent'} />
              <TC n={nextCell(2)} label="" value={cellDisplay(212)} colSpan={2} hl={da4200Mode === 'metVE' || da4200Mode === 'concurrent'} comment={cellComment(212)} />
              <TC n={nextCell()} label="Decrease +" value={cellDisplay(214)} comment={cellComment(214)} />
              <TD n={nextCell()} color={C_LBL} style={{ fontSize: 'var(--font-size-label)', fontFamily: 'inherit', fontWeight: 700 }}>TOTAL RANGE CORRECTION</TD>
              <TD n={nextCell()} color={C_HL} comment={cellComment(216)}>{cellDisplay(216)}</TD>
            </tr>
            <tr>
              {consumeCells(1)}
              <TC n={nextCell()} label="CHANGE TO MV FOR PROP TEMP" value="" />
              <TC n={nextCell(2)} label="" value={cellDisplay(219)} colSpan={2} comment={cellComment(219)} />
              <TC n={nextCell()} label="Increase -" value={cellDisplay(221)} comment={cellComment(221)} />
              <TD n={nextCell()} color={C_LBL} style={{ fontSize: 'var(--font-size-label)', fontFamily: 'inherit', fontWeight: 700 }}>MET RANGE CORRECTION</TD>
              <TD n={nextCell()}>{cellDisplay(223)}</TD>
            </tr>
            <tr>
              <TC n={nextCell()} label="" value="" />
              <TC n={nextCell()} label="Δ V" value="" />
              <TC n={nextCell(2)} label="" value={cellDisplay(226)} colSpan={2} comment={cellComment(226)} />
              <TC
                n={nextCell()}
                label="MV UNIT CORRECTION"
                value={(
                  <span style={{ display: 'inline-flex', alignItems: 'baseline', justifyContent: 'center', gap: '4px', whiteSpace: 'nowrap' }}>
                    {cellDisplay(228) ? <span style={{ fontSize: 'var(--font-size-label)', fontFamily: 'inherit' }}>{cellDisplay(228)}</span> : null}
                    <span>{cellDisplay(229)}</span>
                  </span>
                )}
                comment={cellComment(229)}
              />
              <TD n={nextCell()} color={C_LBL} style={{ fontSize: 'var(--font-size-label)', fontFamily: 'inherit', fontWeight: 700 }}>TOTAL RG CORR</TD>
              <TD n={nextCell()} color={C_HL} comment={cellComment(230)}>{cellDisplay(230)}</TD>
            </tr>
            <tr>
              <TC n={nextCell(4)} colSpan={4} label={usesSubsequentLogic ? 'VE = POS VE + MVV' : 'POS VE = VE - MVV'} value={cellDisplay(231)} comment={cellComment(231)} glow={da4200Mode === 'concurrent'} />
              <SpacerTD n={nextCell()} />
              <TD n={nextCell()} color={C_LBL} style={{ fontSize: 'var(--font-size-label)', fontFamily: 'inherit', fontWeight: 700 }}>TOTAL RANGE CORRECTION</TD>
              <TD n={nextCell()} color={C_HL} comment={cellComment(237)}>{cellDisplay(237)}</TD>
            </tr>
            <tr>
              <td colSpan={7} style={{ border: BD, position: 'relative' }}>
                {numberedCell(nextCell(7), { zIndex: 1 })}
                <div style={{ padding: '3px 6px', display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 'var(--font-size-detail)', color: C_LBL }}>OLD VE</span>
                  <span style={{ color: C_VAL, fontFamily: 'var(--font-family-numeric)', fontWeight: 700, fontSize: 'var(--font-size-detail)' }}>{v(batteryMvv)}</span>
                  <span style={{ fontSize: 'var(--font-size-detail)', color: C_LBL }}>+ NEW VE</span>
                  <span style={{ color: C_VAL, fontFamily: 'var(--font-family-numeric)', fontWeight: 700, fontSize: 'var(--font-size-detail)' }}>{v(avgMvv != null ? avgMvv.toFixed(2) : '')}</span>
                  <span style={{ fontSize: 'var(--font-size-detail)', color: C_LBL }}>=</span>
                  <span style={{ color: C_HL, fontFamily: 'var(--font-family-numeric)', fontWeight: 700, fontSize: 'var(--font-size-detail)' }}>{avgVe}</span>
                  <span style={{ fontSize: 'var(--font-size-detail)', color: C_LBL }}>÷ 2 = AVG VE</span>
                  <span style={{ color: C_HL, fontFamily: 'var(--font-family-numeric)', fontWeight: 700, fontSize: 'var(--font-size-body)' }}>{avgVe ? `${avgVe} M/S` : ''}</span>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* ══ TABLE 5: MET FUZE CORRECTION ══ */}
      <div style={WRAP}>
        <SectionHdr title={`MET FUZE CORRECTION${da4200Mode === 'subsequent' ? ' (SUBSEQUENT MET)' : da4200Mode === 'metVE' ? ' (MET + VE)' : ''}`} />
        <table style={{ ...TBL, tableLayout: 'fixed' }}>
          <colgroup>
            {Array.from({ length: 7 }).map((_, i) => <col key={`fuze-col-${i}`} style={{ width: '14.2857%' }} />)}
          </colgroup>
          <thead>
            <tr>
              <TH align="left" n={nextCell()}>{cellDisplay(245) || fsAtAdjElLabel}</TH>
              <TH n={nextCell()}>VARIATION FROM STANDARD</TH>
              <TH n={nextCell()}>UNIT CORRECTION</TH>
              <TH n={nextCell()}>PLUS</TH>
              <TH n={nextCell()}>MINUS</TH>
              <TH n={nextCell()}> </TH>
              <TH n={nextCell()}> </TH>
            </tr>
          </thead>
          <tbody>
            {[
              {
                l1: 'Δ V',
                l2: '',
                devCell: 253,
                unitCell: 254,
                plusCell: 255,
                minusCell: 256,
                summaryLabel: 'TOTAL FUZE CORRECTION',
                summaryValue: '',
                summaryHl: false,
              },
              {
                l1: 'RANGE WIND',
                l2: '',
                devCell: 260,
                unitCell: 261,
                plusCell: 262,
                minusCell: 263,
                summaryLabel: 'MET FUZE CORRECTION',
                summaryValue: v(s10.fuzeSetting),
                summaryHl: true,
              },
              {
                l1: 'AIR TEMP',
                l2: '',
                devCell: 267,
                unitCell: 268,
                plusCell: 269,
                minusCell: 270,
                summaryLabel: 'FUZE CORRECTION',
                summaryValue: '',
                summaryHl: false,
              },
              {
                l1: 'AIR DENSITY',
                l2: '',
                devCell: 274,
                unitCell: 275,
                plusCell: 276,
                minusCell: 277,
                summaryLabel: 'TOTAL FUZE CORRECTION',
                summaryValue: '',
                summaryHl: false,
              },
              {
                l1: 'PROJ WEIGHT',
                l2: '',
                devCell: 281,
                unitCell: 282,
                plusCell: 283,
                minusCell: 284,
                summaryLabel: '',
                summaryValue: '',
                summaryHl: false,
              },
            ].map((row, rowIndex) => (
              <tr key={row.l1}>
                <TDLabel n={nextCell()} line1={row.l1} line2={row.l2} />
                {(() => {
                  const cellNumber = nextCell();
                  return (
                    <TD n={cellNumber} comment={row.devCell ? cellComment(row.devCell) : null}>
                      {row.devCell ? cellDisplay(row.devCell) : row.dev}
                    </TD>
                  );
                })()}
                {(() => {
                  const cellNumber = nextCell();
                  return <TD n={cellNumber} comment={row.unitCell ? cellComment(row.unitCell) : null}>{row.unitCell ? cellDisplay(row.unitCell) : row.unit}</TD>;
                })()}
                {(() => {
                  const cellNumber = nextCell();
                  return <TD n={cellNumber} color={C_HL} comment={row.plusCell ? cellComment(row.plusCell) : null}>{row.plusCell ? cellDisplay(row.plusCell) : row.plus}</TD>;
                })()}
                {(() => {
                  const cellNumber = nextCell();
                  return <TD n={cellNumber} color={C_VAL} comment={row.minusCell ? cellComment(row.minusCell) : null}>{row.minusCell ? cellDisplay(row.minusCell) : row.minus}</TD>;
                })()}
                {rowIndex === 0 ? <DA4200LazyZSkeleton n={nextCell(2)} data={fuzeLazyZData} /> : consumeCells(2)}
              </tr>
            ))}
            <tr>
              <SpacerTD n={nextCell()} />
              <TD n={nextCell()} color={C_HL} comment={cellComment(287)} style={{ fontFamily: 'inherit', padding: '1px 3px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', alignItems: 'center', gap: '4px' }}>
                  <span style={{ color: C_LBL, fontSize: 'var(--font-size-label)', fontWeight: 800 }}>Rk</span>
                  <span style={{ fontFamily: 'var(--font-family-numeric)', fontSize: 'var(--font-size-body)' }}>{cellDisplay(287)}</span>
                </div>
              </TD>
              <SpacerTD n={nextCell()} />
              <TD n={nextCell()} color={C_HL} comment={cellComment(290)}>{cellDisplay(290)}</TD>
              <TD n={nextCell()} color={C_VAL} comment={cellComment(291)}>{cellDisplay(291)}</TD>
              <TD n={nextCell()} color={C_LBL} style={{ fontSize: 'var(--font-size-label)', fontFamily: 'inherit', fontWeight: 700 }}>TOTAL FUZE CORRECTION</TD>
              <TD n={nextCell()} color={C_HL} comment={cellComment(293)}>{cellDisplay(293)}</TD>
            </tr>
            <tr>
              <SpacerTD n={nextCell()} />
              <TD n={nextCell()} color={C_HL} comment={cellComment(294)} style={{ fontFamily: 'inherit', padding: '1px 3px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', alignItems: 'center', gap: '4px' }}>
                  <span style={{ color: C_LBL, fontSize: 'var(--font-size-label)', fontWeight: 800 }}>Tk</span>
                  <span style={{ fontFamily: 'var(--font-family-numeric)', fontSize: 'var(--font-size-body)' }}>{cellDisplay(294)}</span>
                </div>
              </TD>
              <SpacerTD n={nextCell()} />
              <TD n={nextCell()} color={C_HL} comment={cellComment(297)}>{cellDisplay(297)}</TD>
              <TD n={nextCell()} color={C_VAL} comment={cellComment(298)}>{cellDisplay(298)}</TD>
              <TD n={nextCell()} color={C_LBL} style={{ fontSize: 'var(--font-size-label)', fontFamily: 'inherit', fontWeight: 700 }}>MET FUZE CORRECTION</TD>
              <TD n={nextCell()} color={C_HL} comment={cellComment(300)}>{cellDisplay(300)}</TD>
            </tr>
            <tr>
              <SpacerTD n={nextCell()} />
              <TD n={nextCell()} color={C_HL} comment={cellComment(301)} style={{ fontFamily: 'inherit', padding: '1px 3px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', alignItems: 'center', gap: '4px' }}>
                  <span style={{ color: C_LBL, fontSize: 'var(--font-size-label)', fontWeight: 800 }}>Dk</span>
                  <span style={{ fontFamily: 'var(--font-family-numeric)', fontSize: 'var(--font-size-body)' }}>{cellDisplay(301)}</span>
                </div>
              </TD>
              <SpacerTD n={nextCell()} />
              <TD n={nextCell()} color={C_HL} comment={cellComment(304)}>{cellDisplay(304)}</TD>
              <TD n={nextCell()} color={C_VAL} comment={cellComment(305)}>{cellDisplay(305)}</TD>
              <TD n={nextCell()} color={C_LBL} style={{ fontSize: 'var(--font-size-label)', fontFamily: 'inherit', fontWeight: 700 }}>POS FUZE CORRECTION</TD>
              <TD n={nextCell()} color={C_HL} comment={cellComment(307)} glow={da4200Mode === 'concurrent'}>{cellDisplay(307)}</TD>
            </tr>
            <tr>
              <TD colSpan={3} align="right" n={nextCell(3)} style={{ fontSize: 'var(--font-size-label)', color: C_LBL, fontWeight: 700 }}>MET FUZE CORR</TD>
              <TD colSpan={2} color={C_HL} n={nextCell(2)} style={{ fontSize: 'var(--font-size-input)', fontWeight: 700 }}>{v(s10.fuzeSetting)}</TD>
              <TD n={nextCell()} color={C_LBL} style={{ fontSize: 'var(--font-size-label)', fontFamily: 'inherit', fontWeight: 700 }}>TOTAL FUZE CORRECTION</TD>
              <TD n={nextCell()} color={C_HL} comment={cellComment(314)}>{cellDisplay(314)}</TD>
            </tr>
            <tr>
              <td colSpan={7} style={{ border: BD, position: 'relative' }}>
                {numberedCell(nextCell(7), { zIndex: 1 })}
                <div style={{ padding: '3px 6px', display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 'var(--font-size-detail)', color: C_LBL }}>OLD FZ COMP</span>
                  <span style={{ color: C_VAL, fontFamily: 'var(--font-family-numeric)', fontWeight: 700, borderBottom: '1px solid ' + C_LBL, minWidth: '40px', display: 'inline-block', textAlign: 'center' }}>&nbsp;</span>
                  <span style={{ fontSize: 'var(--font-size-detail)', color: C_LBL }}>+ NEW FZ CORR</span>
                  <span style={{ color: C_VAL, fontFamily: 'var(--font-family-numeric)', fontWeight: 700, borderBottom: '1px solid ' + C_LBL, minWidth: '40px', display: 'inline-block', textAlign: 'center' }}>&nbsp;</span>
                  <span style={{ fontSize: 'var(--font-size-detail)', color: C_LBL }}>=</span>
                  <span style={{ color: C_HL, fontFamily: 'var(--font-family-numeric)', fontWeight: 700, borderBottom: '1px solid ' + C_LBL, minWidth: '40px', display: 'inline-block', textAlign: 'center' }}>&nbsp;</span>
                  <span style={{ fontSize: 'var(--font-size-detail)', color: C_LBL }}>÷ 2 = AVG FZ CORR</span>
                  <span style={{ color: C_HL, fontFamily: 'var(--font-family-numeric)', fontWeight: 700, borderBottom: '1px solid ' + C_LBL, minWidth: '40px', display: 'inline-block', textAlign: 'center' }}>&nbsp;</span>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* ══ TABLE 6: FOOTER ══ */}
      <div style={{ marginBottom: 0 }}>
        <table style={TBL}>
          <tbody>
            <tr>
              <TC n={nextCell()} label="TARGET NO."  value={v(rd.source?.targetNumber)} />
              <TC n={nextCell()} label="BATTERY"     value={v(fc.firingUnitCallSign)} />
              <TC n={nextCell()} label="DATE / TIME" value={<DtgText value={new Date()} />} />
            </tr>
          </tbody>
        </table>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '3px', fontSize: 'var(--font-size-micro)', color: C_LBL }}>
        <span>DA FORM 4200, JAN 2016</span>
        <span>PREVIOUS EDITIONS ARE OBSOLETE.</span>
      </div>

    </div>
  );
}
