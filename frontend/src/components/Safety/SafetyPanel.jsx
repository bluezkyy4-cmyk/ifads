import React, { useState, useMemo, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import toast from 'react-hot-toast';
import { useScenario } from '../../context/ScenarioContext';
import { CHARGES, formatFiringUnitName, formatScenarioGridCoord } from '../../utils/military';
import api from '../../utils/api';
import FiringChart from '../FiringChart/FiringChart';
import Modal from '../common/Modal';
import GridCoordinateInput from '../common/GridCoordinateInput';
import {
  computeSafetyGtlLine,
  computeSafetyDiagram,
  parseManualSafetyAol,
  resolveSafetyPointAol,
} from './safetyMath';

const LABEL     = 'text-label font-bold tracking-widest uppercase text-fdc-muted';
const INPUT     = 'h-7 w-full border border-lime-300/30 bg-lime-300/5 px-2 font-numeric text-xs text-fdc-yellow-text outline-none focus:border-lime-300/70';
const SEC_HDR   = 'text-micro font-bold tracking-widest uppercase text-fdc-lime/50 border-b border-fdc-lime/15 pb-0.5 mb-2';
const PANEL_HDR = 'shrink-0 px-3 py-1.5 border-b border-gray-800 text-micro font-bold tracking-widest uppercase text-fdc-lime/40 bg-black/20';
const SAFETY_BOX_COUNT = 3;

function clampValue(value, min, max) {
  return Math.max(min, Math.min(value, max));
}

// ── Editable corner row ───────────────────────────────────────────────────────
function CornerRow({ index, corner, onChange }) {
  const label = `C${index + 1}`;
  const [eStr, setEStr] = useState(corner ? formatScenarioGridCoord(corner.easting) : '');
  const [nStr, setNStr] = useState(corner ? formatScenarioGridCoord(corner.northing) : '');

  useEffect(() => {
    setEStr(corner ? formatScenarioGridCoord(corner.easting) : '');
    setNStr(corner ? formatScenarioGridCoord(corner.northing) : '');
  }, [corner?.easting, corner?.northing]);

  const commit = (newE, newN) => {
    const e = Number(newE), n = Number(newN);
    if (!isNaN(e) && !isNaN(n) && newE !== '' && newN !== '') {
      onChange(index, { easting: e, northing: n, label });
    }
  };

  return (
    <div className="grid grid-cols-[28px_1fr_1fr] gap-1.5 items-center">
      <span className={`font-numeric text-label font-bold text-center ${corner ? 'text-fdc-lime' : 'text-gray-600'}`}>
        {label}
      </span>
      <div>
        <GridCoordinateInput
          className={INPUT}
          placeholder="Easting"
          value={eStr}
          onValueChange={setEStr}
          onBlur={(_event, normalized) => commit(normalized, nStr)}
        />
      </div>
      <div>
        <GridCoordinateInput
          className={INPUT}
          placeholder="Northing"
          value={nStr}
          onValueChange={setNStr}
          onBlur={(_event, normalized) => commit(eStr, normalized)}
        />
      </div>
    </div>
  );
}

function normalizeMils(value) {
  if (value == null || value === '') return null;
  if (!Number.isFinite(Number(value))) return null;
  return ((Math.round(Number(value)) % 6400) + 6400) % 6400;
}

function roundHalfToEven(value) {
  if (value == null || value === '') return null;
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return null;
  const floor = Math.floor(numeric);
  const fraction = numeric - floor;
  const epsilon = 1e-10;
  if (Math.abs(fraction - 0.5) <= epsilon) return floor % 2 === 0 ? floor : floor + 1;
  return Math.round(numeric);
}

function roundHalfToEvenStep(value, step = 1) {
  if (value == null || value === '' || step == null || step === '') return null;
  if (!Number.isFinite(Number(value)) || !Number.isFinite(Number(step)) || Number(step) === 0) return null;
  return roundHalfToEven(Number(value) / Number(step)) * Number(step);
}

function roundAofTo100(value) {
  if (value == null || value === '') return null;
  if (!Number.isFinite(Number(value))) return null;
  return normalizeMils(roundHalfToEvenStep(value, 100));
}

function roundLimitToMil(value) {
  if (value == null || value === '') return null;
  if (!Number.isFinite(Number(value))) return null;
  return normalizeMils(roundHalfToEvenStep(value, 1));
}

function floorRangeTo10(value) {
  if (value == null || value === '') return null;
  if (!Number.isFinite(Number(value))) return null;
  // Safety diagram ranges are stored in chart coordinate units; 1 unit = 10 meters.
  return Math.floor(Number(value)) * 10;
}

function fmtRangeValue(value) {
  const rounded = floorRangeTo10(value);
  return rounded == null ? '----' : String(rounded);
}

function fmtLimit(value) {
  return value == null ? '----' : String(value).padStart(4, '0');
}

function stableDummyAlt(seed, base) {
  const text = String(seed || '');
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    hash = ((hash * 31) + text.charCodeAt(i)) % 10000;
  }
  return base + (hash % 100);
}

function rangeLineAltitudeValue(rgType, range) {
  const rangeValue = fmtRangeValue(range);
  if (rgType === 'MIN RG') {
    return { label: 'MAX ALT', value: stableDummyAlt(`rg-${rangeValue}-max`, 300) };
  }
  if (rgType === 'MAX RG') {
    return { label: 'MIN ALT', value: stableDummyAlt(`rg-${rangeValue}-min`, 200) };
  }
  return { label: 'ALT', value: '---' };
}

function rangeLineAltitudeText(rgType, range) {
  const alt = rangeLineAltitudeValue(rgType, range);
  return `${alt.label} ${alt.value}`;
}

function rangeLineCompactText(rgType, range) {
  const rangeValue = fmtRangeValue(range);
  const alt = rangeLineAltitudeValue(rgType, range);
  return `${rgType} ${rangeValue} ${alt.label} ${alt.value}`;
}

function interpolateRows(rows, range) {
  if (!Array.isArray(rows) || rows.length === 0 || !Number.isFinite(Number(range))) return null;
  const sorted = rows
    .filter(row => Number.isFinite(Number(row.range)))
    .sort((a, b) => Number(a.range) - Number(b.range));
  if (!sorted.length) return null;
  const target = Number(range);
  if (target < Number(sorted[0].range) || target > Number(sorted[sorted.length - 1].range)) return null;
  let lo = sorted[0];
  let hi = sorted[sorted.length - 1];
  for (let index = 0; index < sorted.length - 1; index += 1) {
    const current = Number(sorted[index].range);
    const next = Number(sorted[index + 1].range);
    if (current <= target && next >= target) {
      lo = sorted[index];
      hi = sorted[index + 1];
      break;
    }
  }
  if (Number(lo.range) === Number(hi.range)) return { ...lo, range: target };
  const t = (target - Number(lo.range)) / (Number(hi.range) - Number(lo.range));
  const out = { range: target };
  for (const key of Object.keys(lo)) {
    const a = Number(lo[key]);
    const b = Number(hi[key]);
    out[key] = Number.isFinite(a) && Number.isFinite(b) ? a + ((b - a) * t) : lo[key];
  }
  out.range = target;
  return out;
}

function interpolateRowsClamped(rows, range) {
  if (!Array.isArray(rows) || rows.length === 0 || !Number.isFinite(Number(range))) {
    return { row: null, clamped: false, entryRange: range };
  }
  const sorted = rows
    .filter(row => Number.isFinite(Number(row.range)))
    .sort((a, b) => Number(a.range) - Number(b.range));
  if (!sorted.length) return { row: null, clamped: false, entryRange: range };
  const target = Number(range);
  const minRange = Number(sorted[0].range);
  const maxRange = Number(sorted[sorted.length - 1].range);
  if (target < minRange) return { row: { ...sorted[0], range: minRange }, clamped: true, entryRange: minRange };
  if (target > maxRange) return { row: { ...sorted[sorted.length - 1], range: maxRange }, clamped: true, entryRange: maxRange };
  return { row: interpolateRows(sorted, target), clamped: false, entryRange: target };
}

function displayCell(value, fallback = '—') {
  if (value == null || value === '' || (typeof value === 'number' && !Number.isFinite(value))) return fallback;
  return String(value);
}

function formatFixed(value, digits = 0) {
  if (!Number.isFinite(Number(value))) return '—';
  return digits > 0 ? Number(value).toFixed(digits) : String(Math.round(Number(value)));
}

function lowAngleSiteFromVi(vi, range) {
  if (!Number.isFinite(Number(vi)) || !Number.isFinite(Number(range)) || Number(range) === 0) return null;
  const ratio = Math.abs(Number(vi) / Number(range));
  const basic = Math.abs(Number(vi)) * 1.0186 / (Number(range) / 1000);
  const largeAngle = Math.atan(ratio) * (6400 / (2 * Math.PI));
  const magnitude = Math.abs(basic) > 100 ? largeAngle : basic;
  return Number(vi) >= 0 ? magnitude : -magnitude;
}

function midpointAzimuth(fromAz, toAz, aof) {
  if (Number.isFinite(Number(aof))) {
    const left = signedMilsFromAof(fromAz, aof);
    const right = signedMilsFromAof(toAz, aof);
    if (left != null && right != null) return normalizeMils(Number(aof) + ((left + right) / 2));
  }
  if (!Number.isFinite(Number(fromAz)) || !Number.isFinite(Number(toAz))) return null;
  let span = ((Number(toAz) - Number(fromAz)) % 6400 + 6400) % 6400;
  if (span > 3200) span -= 6400;
  return normalizeMils(Number(fromAz) + (span / 2));
}

function blockCell(value, source, meta = {}) {
  return {
    value: displayCell(value),
    source,
    ...meta,
  };
}

function parseSafetyFactor(value) {
  if (value == null) return null;
  const match = String(value).match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const parsed = Number(match[0]);
  return Number.isFinite(parsed) ? parsed : null;
}

function signatureNumber(value, precision = 3) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return null;
  const factor = 10 ** precision;
  return Math.round(numeric * factor) / factor;
}

function resolveSafetyRangeK({ primaryRangeKContext = null } = {}) {
  const fallback = {
    value: 1,
    display: '1.0000',
    fallback: true,
    signature: primaryRangeKContext?.signature || 'primary:none:1.0000',
    source: primaryRangeKContext?.source || 'No correction selected; RK defaults to 1.0000',
  };
  if (!primaryRangeKContext || primaryRangeKContext.fallback) return fallback;

  const rk = parseSafetyFactor(primaryRangeKContext.value ?? primaryRangeKContext.display);
  if (!Number.isFinite(rk)) return fallback;
  const display = primaryRangeKContext.display || formatFixed(rk, 3);
  return {
    value: rk,
    display,
    fallback: false,
    correctionId: primaryRangeKContext.correctionId || '',
    missionId: primaryRangeKContext.missionId || '',
    signature: primaryRangeKContext.signature || `primary:${primaryRangeKContext.correctionId || ''}:${display}`,
    source: primaryRangeKContext.source || `Primary Computation RK ${display}`,
  };
}

function safetyRangeRowKey(row) {
  if (!row) return '';
  return [
    row.rgType || '',
    String(row.rg ?? ''),
    fmtLimit(row.fromAz),
    fmtLimit(row.toAz),
    fmtLimit(row.fromDf),
    fmtLimit(row.toDf),
    signatureNumber(row.fromD),
    signatureNumber(row.toD),
    signatureNumber(row.fromOffset),
    signatureNumber(row.toOffset),
    String(row.minAlt ?? ''),
    String(row.maxAlt ?? ''),
  ].join('|');
}

function buildExecutionRowMap(rows) {
  const map = new Map();
  (rows || []).forEach(row => {
    [row.key, row.sourceKey, safetyRangeRowKey(row)]
      .filter(Boolean)
      .forEach(key => {
        if (!map.has(key)) map.set(key, row);
      });
  });
  return map;
}

function executionRowFor(map, sourceRow) {
  if (!map || !sourceRow) return null;
  return map.get(safetyRangeRowKey(sourceRow)) || map.get(sourceRow.key) || null;
}

function buildSafetyBlockRows({ rows, gun, charge, tableFRows, curve = '0', rangeKContext = null }) {
  const aof = roundAofTo100(gun?.azimuthOfLay);
  const gunAlt = Number.isFinite(Number(gun?.altitude)) ? Number(gun.altitude) : null;
  const usableF = (tableFRows || []).filter(row => String(row.curve ?? 0) === String(curve));
  const numericRows = (rows || []).map(row => ({ ...row, numericRg: Number(row.rg) }));
  const minRgValue = Math.min(...numericRows.filter(row => row.rgType === 'MIN RG' && Number.isFinite(row.numericRg)).map(row => row.numericRg));
  const maxRgValue = Math.max(...numericRows.filter(row => row.rgType === 'MAX RG' && Number.isFinite(row.numericRg)).map(row => row.numericRg));

  return (rows || []).map(row => {
    const diagramRg = Number(row.rg);
    const corr = 0;
    const totalRg = Number.isFinite(diagramRg) ? diagramRg + corr : null;
    const k = Number.isFinite(Number(rangeKContext?.value)) ? Number(rangeKContext.value) : 1;
    const kDisplay = rangeKContext?.display || (rangeKContext?.fallback ? '1.0000' : formatFixed(k, 3));
    const kSource = rangeKContext?.source || 'No correction selected; RK defaults to 1.0000';
    const rgEntry = Number.isFinite(totalRg) ? roundHalfToEvenStep(totalRg * k, 10) : null;
    const selectedAlt = row.rgType === 'MIN RG' ? Number(row.maxAlt) : Number(row.minAlt);
    const selectedAltLabel = row.rgType === 'MIN RG' ? 'MAX ALT' : 'MIN ALT';
    const vi = gunAlt == null || !Number.isFinite(selectedAlt) ? null : selectedAlt - gunAlt;
    const siRaw = lowAngleSiteFromVi(vi, rgEntry);
    const si = siRaw == null ? null : roundHalfToEvenStep(siRaw, 1);
    const tableFResult = interpolateRowsClamped(usableF, rgEntry);
    const tableFRow = tableFResult.row;
    const tableFRange = tableFResult.entryRange;
    const tableFRangeNote = tableFResult.clamped
      ? `RG ENTRY ${rgEntry} outside Table F; using nearest Table F range ${tableFRange}`
      : `RG ENTRY ${rgEntry}`;
    const elevation = tableFRow?.elevation_mils == null ? null : roundHalfToEvenStep(tableFRow.elevation_mils, 1);
    const qe = elevation == null || si == null ? null : roundHalfToEvenStep(Number(elevation) + Number(si), 1);
    const shouldComputeTi = row.rgType === 'MIN RG';
    const ti = !shouldComputeTi || tableFRow?.fuze_setting_graze == null ? null : roundHalfToEvenStep(tableFRow.fuze_setting_graze, 0.1);
    const drift = tableFRow?.drift_mils == null ? null : roundHalfToEvenStep(tableFRow.drift_mils, 1);
    const midAz = midpointAzimuth(row.fromAz, row.toAz, aof);
    const shouldComputeDft = (row.rgType === 'MIN RG' && diagramRg === minRgValue)
      || (row.rgType === 'MAX RG' && diagramRg === maxRgValue);
    const dft = shouldComputeDft ? drift : null;
    const outOfRange = !tableFRow && Number.isFinite(Number(rgEntry));

    return {
      key: safetyRangeRowKey(row),
      sourceKey: row.key,
      rgType: row.rgType,
      fromAz: row.fromAz,
      toAz: row.toAz,
      fromD: row.fromD,
      toD: row.toD,
      fromOffset: row.fromOffset,
      toOffset: row.toOffset,
      fromDf: row.fromDf,
      toDf: row.toDf,
      rg: row.rg,
      minAlt: row.minAlt,
      maxAlt: row.maxAlt,
      cells: {
        diagramRg: blockCell(row.rg, `Corridor Range Line ${row.rgType}; AZ ${fmtLimit(row.fromAz)}-${fmtLimit(row.toAz)}`),
        corr: blockCell(0, 'Post-Occupation range correction cell remains 0; RK applies in Cell 4'),
        totRg: blockCell(totalRg, 'Cell 1 + Cell 2'),
        k: blockCell(kDisplay, kSource, { fallback: Boolean(rangeKContext?.fallback), correctionId: rangeKContext?.correctionId || '' }),
        rgEntry: blockCell(rgEntry, `Cell 3 x RK ${kDisplay}; rounded to nearest 10 by Bankers Rounding`),
        chg: blockCell(charge, 'Safety Information CHG selector / safetyConfig.formationCharge'),
        vi: blockCell(vi, `${selectedAltLabel} ${displayCell(selectedAlt)} - Firing Unit Alt ${displayCell(gunAlt)}`),
        si: blockCell(si, 'Low-angle site from VI and RG ENTRY; sign follows VI'),
        el: blockCell(elevation, outOfRange ? `No Table F row for RG ENTRY ${rgEntry}` : `Table F elevation_mils at ${tableFRangeNote}, curve ${curve}`),
        qe: blockCell(qe, 'Cell 9 + Cell 8; rounded to nearest 1 mil'),
        m564: blockCell(
          ti == null ? null : formatFixed(ti, 1),
          shouldComputeTi
            ? (outOfRange ? `No Table F row for RG ENTRY ${rgEntry}` : `MIN RG row only: Table F fuze_setting_graze at ${tableFRangeNote}, curve ${curve}`)
            : 'Ti is computed only for MIN RG rows by Safety Block rule',
        ),
        dfl: blockCell(
          dft == null ? null : `L${formatFixed(dft, 0)}`,
          shouldComputeDft
            ? (outOfRange ? `No Table F row for RG ENTRY ${rgEntry}` : `Boundary DFT uses Table F drift_mils ${displayCell(drift)} at ${tableFRangeNote}; mid-AZ reference ${fmtLimit(midAz)}`)
            : 'DFT/DRIFT is shown only for the lowest MIN RG row and highest MAX RG row',
          { rawDrift: shouldComputeDft ? drift : null },
        ),
      },
    };
  });
}

function makeSafetyBlockSignature({ rows, charge, gun, corners, diagram, rangeKContext = null }) {
  const canonicalRows = (rows || [])
    .map(row => [
      row.rgType || '',
      String(row.rg ?? ''),
      fmtLimit(row.fromAz),
      fmtLimit(row.toAz),
      fmtLimit(row.fromDf),
      fmtLimit(row.toDf),
      signatureNumber(row.fromD),
      signatureNumber(row.toD),
      signatureNumber(row.fromOffset),
      signatureNumber(row.toOffset),
      String(row.minAlt ?? ''),
      String(row.maxAlt ?? ''),
    ])
    .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  const canonicalPolygons = (diagram?.polygons || [])
    .map(box => [
      box.label || '',
      signatureNumber(box.r0),
      signatureNumber(box.r1),
      signatureNumber(box.leftD),
      signatureNumber(box.rightD),
      signatureNumber(box.leftK),
      signatureNumber(box.rightK),
      signatureNumber(box.nearLeftD),
      signatureNumber(box.nearRightD),
      signatureNumber(box.farLeftD),
      signatureNumber(box.farRightD),
    ])
    .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));

  return JSON.stringify({
    version: 'safety-block-v13',
    charge: charge || '',
    gunId: gun?.id || '',
    firingPointId: gun?.firingPointId || '',
    aof: signatureNumber(gun?.azimuthOfLay),
    deflection: signatureNumber(gun?.deflection),
    altitude: signatureNumber(gun?.altitude),
    rangeK: {
      value: signatureNumber(rangeKContext?.value),
      source: rangeKContext?.signature || '',
      fallback: Boolean(rangeKContext?.fallback),
    },
    corners: (corners || []).map(corner => [Math.round(Number(corner?.easting) || 0), Math.round(Number(corner?.northing) || 0)]),
    rows: canonicalRows,
    diagram: {
      layout: diagram?.layout || '',
      gtlAzMils: signatureNumber(diagram?.gtlAzMils),
      minRange: signatureNumber(diagram?.minRange),
      maxRange: signatureNumber(diagram?.maxRange),
      polygons: canonicalPolygons,
    },
  });
}

function safetyBlockSignatureVersion(signature) {
  if (!signature) return null;
  try {
    return JSON.parse(signature)?.version || null;
  } catch {
    return null;
  }
}

function legacyExecutionMatchesCurrentRows(execution, rows, charge, gun) {
  if (!execution?.rows?.length || !rows?.length) return false;
  if (String(execution.charge || '') !== String(charge || '')) return false;
  if (execution.gunId && gun?.id && String(execution.gunId) !== String(gun.id)) return false;
  if (execution.firingPointId && gun?.firingPointId && String(execution.firingPointId) !== String(gun.firingPointId)) return false;

  const executionRows = buildExecutionRowMap(execution.rows);
  const gunAlt = Number(gun?.altitude);
  return rows.every(row => {
    const executed = executionRowFor(executionRows, row);
    if (!executed?.cells) return false;
    if (!Number.isFinite(gunAlt)) return true;
    const selectedAlt = row.rgType === 'MIN RG' ? Number(row.maxAlt) : Number(row.minAlt);
    if (!Number.isFinite(selectedAlt)) return true;
    const expectedVi = selectedAlt - gunAlt;
    const actualVi = Number(executed.cells?.vi?.value);
    return !Number.isFinite(actualVi) || actualVi === expectedVi;
  });
}

function computeDfFromAof(baseDeflection, aof, azimuth) {
  if (baseDeflection == null || baseDeflection === '' || aof == null || aof === '' || azimuth == null || azimuth === '') return null;
  if (!Number.isFinite(Number(baseDeflection)) || !Number.isFinite(Number(aof)) || !Number.isFinite(Number(azimuth))) return null;
  return normalizeMils(Number(baseDeflection) + (Number(aof) - Number(azimuth)));
}

function gtlOffsetToMils(d, r) {
  if (d == null || d === '' || r == null || r === '') return null;
  const lateral = Number(d);
  const range = Number(r);
  if (!Number.isFinite(lateral) || !Number.isFinite(range) || Math.abs(range) <= 1e-7) return null;
  return roundHalfToEvenStep((Math.atan2(lateral, range) * 6400) / (2 * Math.PI), 1);
}

function shapeAzFromOffset(aof, offset) {
  if (aof == null || offset == null || !Number.isFinite(Number(aof)) || !Number.isFinite(Number(offset))) return null;
  return normalizeMils(Number(aof) + Number(offset));
}

function gtlPointToAz(aof, r, d) {
  return shapeAzFromOffset(aof, gtlOffsetToMils(d, r));
}

function buildSafetyDirectionPoint({ key = '', r, d, aof, baseDeflection = null, rawDrift = null, meta = {} }) {
  const offset = gtlOffsetToMils(d, r);
  const az = gtlPointToAz(aof, r, d);
  const baseDf = computeDfFromAof(baseDeflection, aof, az);
  const finalDf = baseDf == null || rawDrift == null
    ? null
    : normalizeMils(Number(baseDf) + Number(rawDrift));
  if (offset == null || az == null) return null;
  return {
    key,
    r,
    d,
    offset,
    az,
    baseDf,
    rawDrift,
    finalDf,
    ...meta,
  };
}

function signedMilsFromAof(azimuth, aof) {
  if (!Number.isFinite(Number(azimuth)) || !Number.isFinite(Number(aof))) return null;
  let diff = ((Number(azimuth) - Number(aof)) % 6400 + 6400) % 6400;
  if (diff > 3200) diff -= 6400;
  return diff;
}

function finiteOr(value, fallback) {
  return Number.isFinite(Number(value)) ? Number(value) : fallback;
}

function getFanBoxEdges(box) {
  const leftD = Number(box?.leftD);
  const rightD = Number(box?.rightD);
  const nearLeftD = finiteOr(box?.nearLeftD, leftD);
  const nearRightD = finiteOr(box?.nearRightD, rightD);
  const farLeftD = finiteOr(box?.farLeftD, leftD);
  const farRightD = finiteOr(box?.farRightD, rightD);
  return {
    nearLeftD,
    nearRightD,
    farLeftD,
    farRightD,
    leftD: (nearLeftD + farLeftD) / 2,
    rightD: (nearRightD + farRightD) / 2,
  };
}

function buildCorridorFireLineRows(diagram, gun) {
  if (!diagram?.polygons?.length || !gun) return [];
  const aof = roundAofTo100(gun.azimuthOfLay);
  const baseDeflection = gun.deflection == null || gun.deflection === '' || !Number.isFinite(Number(gun.deflection))
    ? null
    : normalizeMils(gun.deflection);

  const boxes = diagram.polygons
    .map((box, index) => {
      const r0 = Number(box.r0);
      const r1 = Number(box.r1);
      const edges = getFanBoxEdges(box);
      const { leftD, rightD, nearLeftD, nearRightD, farLeftD, farRightD } = edges;
      const rMid = Number.isFinite(r0) && Number.isFinite(r1) ? (r0 + r1) / 2 : null;
      const leftPoint = buildSafetyDirectionPoint({ r: rMid, d: leftD, aof, baseDeflection: null });
      const rightPoint = buildSafetyDirectionPoint({ r: rMid, d: rightD, aof, baseDeflection: null });
      if (
        leftPoint?.az == null
        || rightPoint?.az == null
        || leftPoint?.offset == null
        || rightPoint?.offset == null
        || !Number.isFinite(r0)
        || !Number.isFinite(r1)
        || !Number.isFinite(leftD)
        || !Number.isFinite(rightD)
        || !Number.isFinite(nearLeftD)
        || !Number.isFinite(nearRightD)
        || !Number.isFinite(farLeftD)
        || !Number.isFinite(farRightD)
      ) return null;

      return {
        id: box.label || `BOX ${index + 1}`,
        index: box.index ?? index + 1,
        r0,
        r1,
        leftD,
        rightD,
        nearLeftD,
        nearRightD,
        farLeftD,
        farRightD,
        leftDiff: leftPoint.offset,
        rightDiff: rightPoint.offset,
        fromAz: leftPoint.az,
        toAz: rightPoint.az,
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.r0 - b.r0);

  const rows = [];
  boxes.forEach((box, index) => {
    const prev = boxes[index - 1];
    const next = boxes[index + 1];
    const bottomShared = prev && Math.abs(box.r0 - prev.r1) <= 1e-7
      ? overlapRange(box.nearLeftD, box.nearRightD, prev.farLeftD, prev.farRightD)
      : null;
    const topShared = next && Math.abs(box.r1 - next.r0) <= 1e-7
      ? overlapRange(box.farLeftD, box.farRightD, next.nearLeftD, next.nearRightD)
      : null;

    visibleEdgeSegments(box.nearLeftD, box.nearRightD, bottomShared).forEach((segment, segmentIndex) => {
      const key = `${box.id}-${box.r0}-min-${segmentIndex}`;
      const fromPoint = buildSafetyDirectionPoint({ key: `${key}-from`, r: box.r0, d: segment.start, aof, baseDeflection });
      const toPoint = buildSafetyDirectionPoint({ key: `${key}-to`, r: box.r0, d: segment.end, aof, baseDeflection });
      rows.push({
        key,
        sortRange: box.r0,
        sortType: 0,
        sortAz: segment.start,
        fromAz: fromPoint?.az ?? null,
        toAz: toPoint?.az ?? null,
        fromD: segment.start,
        toD: segment.end,
        fromOffset: fromPoint?.offset ?? null,
        toOffset: toPoint?.offset ?? null,
        fromDf: fromPoint?.baseDf ?? null,
        toDf: toPoint?.baseDf ?? null,
        rgType: 'MIN RG',
        rg: fmtRangeValue(box.r0),
        minAlt: stableDummyAlt(`rg-${fmtRangeValue(box.r0)}-min`, 200),
        maxAlt: stableDummyAlt(`rg-${fmtRangeValue(box.r0)}-max`, 300),
      });
    });

    visibleEdgeSegments(box.farLeftD, box.farRightD, topShared).forEach((segment, segmentIndex) => {
      const key = `${box.id}-${box.r1}-max-${segmentIndex}`;
      const fromPoint = buildSafetyDirectionPoint({ key: `${key}-from`, r: box.r1, d: segment.start, aof, baseDeflection });
      const toPoint = buildSafetyDirectionPoint({ key: `${key}-to`, r: box.r1, d: segment.end, aof, baseDeflection });
      rows.push({
        key,
        sortRange: box.r1,
        sortType: 1,
        sortAz: segment.start,
        fromAz: fromPoint?.az ?? null,
        toAz: toPoint?.az ?? null,
        fromD: segment.start,
        toD: segment.end,
        fromOffset: fromPoint?.offset ?? null,
        toOffset: toPoint?.offset ?? null,
        fromDf: fromPoint?.baseDf ?? null,
        toDf: toPoint?.baseDf ?? null,
        rgType: 'MAX RG',
        rg: fmtRangeValue(box.r1),
        minAlt: stableDummyAlt(`rg-${fmtRangeValue(box.r1)}-min`, 200),
        maxAlt: stableDummyAlt(`rg-${fmtRangeValue(box.r1)}-max`, 300),
      });
    });
  });

  return rows
    .filter(row => row.fromAz != null && row.toAz != null)
    .sort((a, b) => a.sortRange - b.sortRange || a.sortType - b.sortType || a.sortAz - b.sortAz);
}

function isCurrentSafetyDiagram(diagram) {
  if (!diagram?.polygons?.length) return false;
  return diagram.layout === 'gtl-fan-box-envelope-v2' && diagram.polygons.length <= SAFETY_BOX_COUNT;
}

function withoutTraverseData(config) {
  const {
    traverseLimits,
    safetyBlockExecutionsByPointCharge,
    safetyBlockExecutions,
    aolModeByPoint,
    manualAolByPoint,
    ...rest
  } = config || {};
  return rest;
}

function normalizeSafetyBlockExecution(record) {
  if (!record || typeof record !== 'object') return null;
  return {
    id: record.id || '',
    scenarioId: record.scenarioId || '',
    gunId: record.gunId || '',
    firingPointId: record.firingPointId || '',
    charge: record.charge || '',
    weaponType: record.weaponType || '',
    curve: record.curve || '',
    executedAt: record.executedAt || '',
    signature: record.signature || '',
    rows: Array.isArray(record.rows) ? record.rows : [],
    diagramDfPoints: Array.isArray(record.diagramDfPoints) ? record.diagramDfPoints : [],
    safetyTBlocks: record.safetyTBlocks || null,
  };
}

function buildSafetyBlockExecutionMap(scenario) {
  const map = {};
  const add = (pointKey, charge, execution) => {
    if (!pointKey || !charge || !execution) return;
    const normalized = normalizeSafetyBlockExecution({
      ...execution,
      firingPointId: execution.firingPointId || pointKey,
      charge: execution.charge || charge,
    });
    if (!normalized) return;
    if (!map[pointKey]) map[pointKey] = {};
    if (!map[pointKey][charge]) map[pointKey][charge] = normalized;
  };

  (scenario?.safetyBlockExecutions || []).forEach((execution) => {
    add(execution?.firingPointId, execution?.charge, execution);
  });

  const byPointCharge = scenario?.safetyConfig?.safetyBlockExecutionsByPointCharge || {};
  Object.entries(byPointCharge).forEach(([pointKey, charges]) => {
    Object.entries(charges || {}).forEach(([charge, execution]) => add(pointKey, charge, execution));
  });

  const legacyByPoint = scenario?.safetyConfig?.safetyBlockExecutions || {};
  Object.entries(legacyByPoint).forEach(([pointKey, execution]) => {
    add(pointKey, execution?.charge, execution);
  });

  return map;
}

function getSafetyBlockExecution(scenario, pointKey, charge) {
  if (!pointKey || !charge) return null;
  return buildSafetyBlockExecutionMap(scenario)?.[pointKey]?.[charge] || null;
}

async function persistSafetyBlockExecution(scenarioId, execution) {
  if (!scenarioId) throw new Error('ไม่พบ scenario สำหรับบันทึก Safety Block');
  const response = await api.put(`/scenarios/${scenarioId}/safety-block-executions`, {
    firingPointId: execution.firingPointId,
    charge: execution.charge,
    gunId: execution.gunId,
    weaponType: execution.weaponType,
    curve: execution.curve,
    signature: execution.signature,
    rows: execution.rows,
    diagramDfPoints: execution.diagramDfPoints,
    safetyTBlocks: execution.safetyTBlocks,
    executedAt: execution.executedAt,
  });
  return normalizeSafetyBlockExecution(response.data) || execution;
}

const safetyBlockPersistQueues = new Map();

async function persistSafetyBlockExecutionQueued(scenarioId, execution, shouldPersist = null) {
  const queueKey = [scenarioId, execution?.firingPointId, execution?.charge].map(value => String(value || '')).join('|');
  const previous = safetyBlockPersistQueues.get(queueKey) || Promise.resolve();
  const task = previous
    .catch(() => {})
    .then(async () => {
      if (typeof shouldPersist === 'function' && !shouldPersist()) return null;
      return persistSafetyBlockExecution(scenarioId, execution);
    });
  safetyBlockPersistQueues.set(queueKey, task);
  try {
    return await task;
  } finally {
    if (safetyBlockPersistQueues.get(queueKey) === task) safetyBlockPersistQueues.delete(queueKey);
  }
}

function addSvgSegment(segments, x1, y1, x2, y2) {
  if (Math.abs(x1 - x2) <= 1e-7 && Math.abs(y1 - y2) <= 1e-7) return;
  segments.push({ x1, y1, x2, y2 });
}

function overlapRange(a0, a1, b0, b1) {
  const start = Math.max(a0, b0);
  const end = Math.min(a1, b1);
  return end > start + 1e-7 ? { start, end } : null;
}

function addHorizontalSvgSegments(segments, y, x0, x1, shared) {
  if (!shared) {
    addSvgSegment(segments, x0, y, x1, y);
    return;
  }
  if (shared.start > x0 + 1e-7) addSvgSegment(segments, x0, y, shared.start, y);
  if (x1 > shared.end + 1e-7) addSvgSegment(segments, shared.end, y, x1, y);
}

function buildPanelSegments(rects) {
  const outline = [];
  const separators = [];
  rects.forEach((rect, index) => {
    const prev = rects[index - 1];
    const next = rects[index + 1];
    const prevShared = prev && Math.abs((rect.y + rect.height) - prev.y) <= 1e-7
      ? overlapRange(rect.x, rect.x + rect.width, prev.x, prev.x + prev.width)
      : null;
    const nextShared = next && Math.abs(rect.y - (next.y + next.height)) <= 1e-7
      ? overlapRange(rect.x, rect.x + rect.width, next.x, next.x + next.width)
      : null;

    addSvgSegment(outline, rect.x, rect.y, rect.x, rect.y + rect.height);
    addSvgSegment(outline, rect.x + rect.width, rect.y, rect.x + rect.width, rect.y + rect.height);
    addHorizontalSvgSegments(outline, rect.y + rect.height, rect.x, rect.x + rect.width, prevShared);
    addHorizontalSvgSegments(outline, rect.y, rect.x, rect.x + rect.width, nextShared);

    if (nextShared) addSvgSegment(separators, nextShared.start, rect.y, nextShared.end, rect.y);
  });
  return { outline, separators };
}

function estimateSvgTextWidth(text, fontSize) {
  return String(text || '').length * fontSize * 0.62;
}

function makeSvgTextBox(x, y, text, fontSize) {
  const width = estimateSvgTextWidth(text, fontSize) + 4;
  const height = fontSize + 3;
  return {
    x: x - width / 2,
    y: y - fontSize,
    width,
    height,
  };
}

function rectsOverlap(a, b, pad = 0) {
  return (
    a.x < b.x + b.width + pad
    && a.x + a.width > b.x - pad
    && a.y < b.y + b.height + pad
    && a.y + a.height > b.y - pad
  );
}

function findFreeLabelX({ targetX, labelBox, occupiedRects, canvasWidth, anchorStart, anchorEnd }) {
  const labelHalf = labelBox.width / 2;
  const minX = Math.max(8 + labelHalf, Math.min(anchorStart, anchorEnd));
  const maxX = Math.min(canvasWidth - 8 - labelHalf, Math.max(anchorStart, anchorEnd));
  if (maxX < minX) return null;
  let intervals = [{ start: minX, end: maxX }];
  const band = { x: 0, y: labelBox.y, width: canvasWidth, height: labelBox.height };

  occupiedRects
    .filter(rect => rectsOverlap(band, rect, 1))
    .forEach(rect => {
      const blockStart = Math.max(minX, rect.x - labelHalf - 4);
      const blockEnd = Math.min(maxX, rect.x + rect.width + labelHalf + 4);
      intervals = intervals.flatMap(interval => {
        if (blockEnd <= interval.start || blockStart >= interval.end) return [interval];
        return [
          { start: interval.start, end: Math.max(interval.start, blockStart) },
          { start: Math.min(interval.end, blockEnd), end: interval.end },
        ].filter(next => next.end >= next.start);
      });
    });

  if (!intervals.length) return null;
  const usable = intervals.filter(interval => interval.end >= interval.start);
  if (!usable.length) return null;

  const containing = usable.find(interval => targetX >= interval.start && targetX <= interval.end);
  if (containing) return (containing.start + containing.end) / 2;

  const nearest = [...usable].sort((a, b) => {
    const ac = (a.start + a.end) / 2;
    const bc = (b.start + b.end) / 2;
    return Math.abs(ac - targetX) - Math.abs(bc - targetX);
  })[0];
  return (nearest.start + nearest.end) / 2;
}

function placeRangeBoundaryLabel(spec, occupiedRects, placedLabelRects, canvasWidth, canvasHeight) {
  const fontSize = spec.critical ? 10 : 9.6;
  const edgeStart = Math.min(spec.edge.x0, spec.edge.x1);
  const edgeEnd = Math.max(spec.edge.x0, spec.edge.x1);
  const edgeWidth = edgeEnd - edgeStart;
  const targetX = (edgeStart + edgeEnd) / 2;
  const boundaryY = spec.edge.y;
  const anchor = { x: targetX, y: boundaryY };
  const occupied = [...occupiedRects, ...placedLabelRects];
  const yCandidates = (spec.type === 'max'
    ? [boundaryY - 8, boundaryY - 14, boundaryY - 20]
    : [boundaryY + fontSize + 6, boundaryY + fontSize + 12, boundaryY + fontSize + 18]
  )
    .map(y => clampValue(y, fontSize + 4, canvasHeight - 38))
    .filter((y, index, values) => values.indexOf(y) === index);
  const sampleBox = makeSvgTextBox(targetX, yCandidates[0], spec.text, fontSize);
  const labelHalf = sampleBox.width / 2;
  const endpointGutter = spec.type === 'min' && edgeWidth > sampleBox.width + 12
    ? labelHalf + 6
    : 0;
  const anchorPad = endpointGutter
    ? -endpointGutter
    : (spec.critical
      ? Math.min(18, Math.max(8, edgeWidth * 0.15))
      : Math.min(52, Math.max(18, edgeWidth * 0.22)));
  const crossesVerticalBoundary = box => (
    spec.type === 'min'
    && (
      (box.x - 3 < edgeStart && box.x + box.width + 3 > edgeStart)
      || (box.x - 3 < edgeEnd && box.x + box.width + 3 > edgeEnd)
    )
  );

  const tryNearBoundary = (text, size) => {
    for (const y of yCandidates) {
      const trialBox = makeSvgTextBox(targetX, y, text, size);
      const x = findFreeLabelX({
        targetX,
        labelBox: trialBox,
        occupiedRects: occupied,
        canvasWidth,
        anchorStart: edgeStart - anchorPad,
        anchorEnd: edgeEnd + anchorPad,
      });
      if (x == null) continue;
      const box = makeSvgTextBox(x, y, text, size);
      if (!crossesVerticalBoundary(box) && !occupied.some(rect => rectsOverlap(box, rect, 1))) {
        return { ...spec, text, x, y, fontSize: size, box, visible: true };
      }
    }
    return null;
  };

  const nearFull = tryNearBoundary(spec.text, fontSize);
  if (nearFull) return nearFull;

  const compactText = spec.compactText || spec.text;
  const compactFontSize = 9.4;
  if (compactText !== spec.text) {
    const nearCompact = tryNearBoundary(compactText, compactFontSize);
    if (nearCompact) return nearCompact;
  }

  const placeInSideMargin = (text, size) => {
    const boxAtCenter = makeSvgTextBox(targetX, yCandidates[0], text, size);
    const marginXCandidates = [
      { x: Math.max(8 + boxAtCenter.width / 2, Math.min(edgeStart - boxAtCenter.width / 2 - 10, 62)), side: 'left' },
      { x: Math.min(canvasWidth - 8 - boxAtCenter.width / 2, Math.max(edgeEnd + boxAtCenter.width / 2 + 10, canvasWidth - 62)), side: 'right' },
    ].sort((a, b) => Math.abs(a.x - targetX) - Math.abs(b.x - targetX));

    for (const candidate of marginXCandidates) {
      const yBase = yCandidates[0];
      const yOffsets = [0, -12, 12, -24, 24, -36, 36, -48, 48, -60, 60];
      for (const offset of yOffsets) {
        const y = clampValue(yBase + offset, size + 4, canvasHeight - 38);
        const box = makeSvgTextBox(candidate.x, y, text, size);
        if (!occupied.some(rect => rectsOverlap(box, rect, 1))) {
          return {
            ...spec,
            text,
            x: candidate.x,
            y,
            fontSize: size,
            box,
            visible: true,
            leader: { x1: candidate.x, y1: y - size * 0.38, x2: anchor.x, y2: anchor.y },
          };
        }
      }
    }
    return null;
  };

  const marginCompact = placeInSideMargin(compactText, compactFontSize);
  if (marginCompact) return marginCompact;

  const marginFull = placeInSideMargin(spec.text, fontSize);
  if (marginFull) return marginFull;

  const y = yCandidates[0];
  const forcedText = compactText;
  const forcedSize = compactFontSize;
  const forcedBox = makeSvgTextBox(targetX, y, forcedText, forcedSize);
  const forcedLeft = forcedBox.x < canvasWidth / 2;
  const forcedX = forcedLeft
    ? Math.max(8 + forcedBox.width / 2, Math.min(targetX, canvasWidth * 0.24))
    : Math.min(canvasWidth - 8 - forcedBox.width / 2, Math.max(targetX, canvasWidth * 0.76));
  const finalBox = makeSvgTextBox(forcedX, y, forcedText, forcedSize);
  return {
    ...spec,
    text: forcedText,
    x: forcedX,
    y,
    fontSize: forcedSize,
    box: finalBox,
    visible: true,
    leader: { x1: forcedX, y1: y - forcedSize * 0.38, x2: anchor.x, y2: anchor.y },
  };
}

function visibleEdgeSegments(x0, x1, shared) {
  if (!shared) return [{ start: x0, end: x1 }];
  return [
    { start: x0, end: shared.start },
    { start: shared.end, end: x1 },
  ].filter(segment => segment.end - segment.start >= 4);
}

function bestVisibleEdgeSegment(x0, x1, shared) {
  return visibleEdgeSegments(x0, x1, shared)
    .sort((a, b) => (b.end - b.start) - (a.end - a.start))[0] || null;
}

function buildRangeBoundaryLabels(rects, diagramMinRange, diagramMaxRange, canvasWidth, canvasHeight, centerLineX, extraOccupiedRects = []) {
  const specs = [];
  rects.forEach((row, index) => {
    const prev = rects[index - 1];
    const next = rects[index + 1];
    const bottomShared = prev && Math.abs(row.nearY - prev.farY) <= 1e-7
      ? overlapRange(row.nearLeftX, row.nearRightX, prev.farLeftX, prev.farRightX)
      : null;
    const topShared = next && Math.abs(row.farY - next.nearY) <= 1e-7
      ? overlapRange(row.farLeftX, row.farRightX, next.nearLeftX, next.nearRightX)
      : null;
    const isTopMax = Number.isFinite(diagramMaxRange) && Math.abs(row.r1 - diagramMaxRange) <= 1e-7;
    // Use visible segment if available; fall back to full edge so shared boundaries still get labels
    const topEdge = bestVisibleEdgeSegment(row.farLeftX, row.farRightX, topShared)
      ?? { start: row.farLeftX, end: row.farRightX };
    const bottomEdge = bestVisibleEdgeSegment(row.nearLeftX, row.nearRightX, bottomShared);
    const minEdges = bottomEdge
      ? [bottomEdge]
      : (bottomShared ? [] : [{ start: row.nearLeftX, end: row.nearRightX }]);

    specs.push({
      key: `${row.id}-${row.r1}-max`,
      type: 'max',
      text: `MAX RG ${fmtRangeValue(row.r1)} ${rangeLineAltitudeText('MAX RG', row.r1)}`,
      compactText: rangeLineCompactText('MAX RG', row.r1),
      edge: { x0: topEdge.start, x1: topEdge.end, y: row.farY },
      critical: isTopMax,
    });

    minEdges.forEach((bottomEdge, segmentIndex) => {
      specs.push({
        key: `${row.id}-${row.r0}-min-${segmentIndex}`,
        type: 'min',
        text: `MIN RG ${fmtRangeValue(row.r0)} ${rangeLineAltitudeText('MIN RG', row.r0)}`,
        compactText: rangeLineCompactText('MIN RG', row.r0),
        edge: { x0: bottomEdge.start, x1: bottomEdge.end, y: row.nearY },
        critical: true,
      });
    });
  });

  const boxRects = rects.map(rect => ({ x: rect.x, y: rect.y, width: rect.width, height: rect.height }));
  const centerLineBlocker = Number.isFinite(centerLineX)
    ? [{ x: centerLineX - 7, y: 0, width: 14, height: canvasHeight }]
    : [];
  const staticOccupiedRects = [...boxRects, ...centerLineBlocker, ...extraOccupiedRects];
  const placedLabelRects = [];
  const orderedSpecs = specs.sort((a, b) => Number(b.critical) - Number(a.critical));
  return orderedSpecs.map(spec => {
    const placed = placeRangeBoundaryLabel(spec, staticOccupiedRects, placedLabelRects, canvasWidth, canvasHeight);
    if (placed.visible && placed.box) placedLabelRects.push(placed.box);
    return placed;
  }).filter(label => label.visible);
}

function addTextBlock(blocks, x, y, text, fontSize, anchor = 'middle') {
  if (text == null || text === '') return;
  const width = estimateSvgTextWidth(text, fontSize) + 6;
  const height = fontSize + 3;
  const left = anchor === 'end' ? x - width : anchor === 'start' ? x : x - width / 2;
  blocks.push({ x: left, y: y - fontSize, width, height });
}

function buildNonRangeLabelBlocks(rects) {
  const blocks = [];
  rects.forEach(row => {
    addTextBlock(blocks, row.leftLabelX, row.leftLabelY, `AZ ${fmtLimit(row.leftLimit)}`, 8.5, 'end');
    addTextBlock(blocks, row.leftLabelX, row.leftLabelY + 12, `DF ${fmtLimit(row.leftDf)}`, 8.5, 'end');
    if (row.leftDrift != null) {
      addTextBlock(blocks, row.leftLabelX, row.leftLabelY + 25, `+ L${formatFixed(row.leftDrift, 0)}`, 8.2, 'end');
      addTextBlock(blocks, row.leftLabelX, row.leftLabelY + 39, `= ${fmtLimit(row.leftDft)}`, 8.2, 'end');
    }
    addTextBlock(blocks, row.rightLabelX, row.rightLabelY, `AZ ${fmtLimit(row.rightLimit)}`, 8.5, 'start');
    addTextBlock(blocks, row.rightLabelX, row.rightLabelY + 12, `DF ${fmtLimit(row.rightDf)}`, 8.5, 'start');
    if (row.rightDrift != null) {
      addTextBlock(blocks, row.rightLabelX, row.rightLabelY + 25, `+ L${formatFixed(row.rightDrift, 0)}`, 8.2, 'start');
      addTextBlock(blocks, row.rightLabelX, row.rightLabelY + 39, `= ${fmtLimit(row.rightDft)}`, 8.2, 'start');
    }
    if (row.showLeftAmount) {
      addTextBlock(blocks, row.leftAmountLabelX, row.leftArrow.y1 - 3, `L ${fmtLimit(row.leftAmount)}`, 7.8);
    }
    if (row.showRightAmount) {
      addTextBlock(blocks, row.rightAmountLabelX, row.rightArrow.y1 + 9, `R ${fmtLimit(row.rightAmount)}`, 7.8);
    }
  });
  return blocks;
}

function extractExecutionDrifts(execution) {
  const values = (execution?.rows || [])
    .map(row => {
      const dflCell = row?.cells?.dfl;
      const value = Number(dflCell?.rawDrift);
      if (!Number.isFinite(value)) return null;
      if (dflCell?.value == null || dflCell.value === '—' || dflCell.value === '-') return null;
      return value;
    })
    .filter(value => Number.isFinite(value));
  if (!values.length) return { min: null, max: null };
  const positiveValues = values.filter(value => value > 0);
  const usableValues = positiveValues.length ? positiveValues : values;
  return { min: Math.min(...usableValues), max: Math.max(...usableValues) };
}

function visibleDriftForOffset(offset, driftSummary) {
  if (!Number.isFinite(Number(offset)) || !driftSummary) return null;
  if (Number(offset) < -1e-7) return driftSummary.min ?? null;
  if (Number(offset) > 1e-7) return driftSummary.max ?? null;
  return null;
}

function buildSafetyDisplayModel({ diagram, gun, execution = null }) {
  if (!diagram?.polygons?.length || !gun) return { diagramDfPoints: [], diagramSidePoints: [] };
  const aof = roundAofTo100(gun.azimuthOfLay);
  const baseDeflection = gun.deflection == null || gun.deflection === '' || !Number.isFinite(Number(gun.deflection))
    ? null
    : normalizeMils(gun.deflection);
  if (aof == null || baseDeflection == null) return { diagramDfPoints: [], diagramSidePoints: [] };

  const driftSummary = extractExecutionDrifts(execution);
  const rawPoints = diagram.polygons
    .map((box, index) => {
      const id = box.label || `BOX ${index + 1}`;
      const { leftD, rightD } = getFanBoxEdges(box);
      const r0 = Number(box.r0);
      const r1 = Number(box.r1);
      if (!Number.isFinite(leftD) || !Number.isFinite(rightD)) return [];
      const rMid = Number.isFinite(r0) && Number.isFinite(r1) ? (r0 + r1) / 2 : null;
      const leftBase = buildSafetyDirectionPoint({
        key: `${id}-left`,
        r: rMid,
        d: leftD,
        aof,
        baseDeflection,
        meta: { boxId: id, side: 'left', rMid: rMid ?? index },
      });
      const rightBase = buildSafetyDirectionPoint({
        key: `${id}-right`,
        r: rMid,
        d: rightD,
        aof,
        baseDeflection,
        meta: { boxId: id, side: 'right', rMid: rMid ?? index },
      });
      if (!leftBase || !rightBase) return [];
      const leftDrift = visibleDriftForOffset(leftBase.offset, driftSummary);
      const rightDrift = visibleDriftForOffset(rightBase.offset, driftSummary);
      const leftPoint = {
        ...leftBase,
        rawDrift: leftDrift,
        finalDf: leftBase.baseDf == null || leftDrift == null ? null : normalizeMils(Number(leftBase.baseDf) + Number(leftDrift)),
      };
      const rightPoint = {
        ...rightBase,
        rawDrift: rightDrift,
        finalDf: rightBase.baseDf == null || rightDrift == null ? null : normalizeMils(Number(rightBase.baseDf) + Number(rightDrift)),
      };
      return [
        {
          ...leftPoint,
          rawDrift: leftDrift,
        },
        {
          ...rightPoint,
          rawDrift: rightDrift,
        },
      ];
    })
    .flat()
    .filter(point => Number.isFinite(Number(point.offset)));

  const diagramDfPoints = rawPoints
    .sort((a, b) => Number(a.offset) - Number(b.offset) || Number(a.rMid) - Number(b.rMid) || String(a.key).localeCompare(String(b.key)));

  return { diagramDfPoints, diagramSidePoints: rawPoints };
}

function makeAnchoredTextBlock(x, baselineY, text, fontSize, anchor) {
  const width = estimateSvgTextWidth(text, fontSize) + 6;
  const left = anchor === 'end' ? x - width : anchor === 'start' ? x : x - width / 2;
  return { x: left, y: baselineY - fontSize, width, height: fontSize + 3 };
}

function makeSideLabelStackBlock(row, side, baselineY) {
  const isLeft = side === 'left';
  const x = isLeft ? row.leftLabelX : row.rightLabelX;
  const anchor = isLeft ? 'end' : 'start';
  const limit = isLeft ? row.leftLimit : row.rightLimit;
  const df = isLeft ? row.leftDf : row.rightDf;
  const drift = isLeft ? row.leftDrift : row.rightDrift;
  const dft = isLeft ? row.leftDft : row.rightDft;
  const boxes = [
    makeAnchoredTextBlock(x, baselineY, `AZ ${fmtLimit(limit)}`, 8.5, anchor),
    makeAnchoredTextBlock(x, baselineY + 12, `DF ${fmtLimit(df)}`, 8.5, anchor),
  ];
  if (drift != null) {
    boxes.push(makeAnchoredTextBlock(x, baselineY + 25, `+ L${formatFixed(drift, 0)}`, 8.2, anchor));
    boxes.push(makeAnchoredTextBlock(x, baselineY + 39, `= ${fmtLimit(dft)}`, 8.2, anchor));
    const lineX0 = anchor === 'end' ? x - 34 : x;
    const lineX1 = anchor === 'end' ? x : x + 34;
    boxes.push({ x: Math.min(lineX0, lineX1), y: baselineY + 27, width: Math.abs(lineX1 - lineX0), height: 3 });
  }
  const x0 = Math.min(...boxes.map(box => box.x));
  const y0 = Math.min(...boxes.map(box => box.y));
  const x1 = Math.max(...boxes.map(box => box.x + box.width));
  const y1 = Math.max(...boxes.map(box => box.y + box.height));
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

function placeSideLabelStacks(rects, canvasWidth, canvasHeight) {
  const boxBlocks = rects.map(row => ({ x: row.x, y: row.y, width: row.width, height: row.height }));
  const occupied = [...boxBlocks];
  rects.forEach(row => {
    if (row.showLeftAmount) addTextBlock(occupied, row.leftAmountLabelX, row.leftArrow.y1 - 3, `L ${fmtLimit(row.leftAmount)}`, 7.8);
    if (row.showRightAmount) addTextBlock(occupied, row.rightAmountLabelX, row.rightArrow.y1 + 9, `R ${fmtLimit(row.rightAmount)}`, 7.8);
  });

  const placeOne = (row, side) => {
    const candidates = [
      row.cy - 3,
      row.cy - 26,
      row.cy + 18,
      row.y - 6,
      row.y + row.height - 32,
      row.y + row.height + 16,
      row.cy - 48,
      row.cy + 40,
    ].map(value => Math.min(canvasHeight - 48, Math.max(22, value)));
    for (const candidate of candidates) {
      const block = makeSideLabelStackBlock(row, side, candidate);
      const inCanvas = block.x >= 0 && block.x + block.width <= canvasWidth && block.y >= 0 && block.y + block.height <= canvasHeight;
      if (inCanvas && !occupied.some(rect => rectsOverlap(block, rect, 2))) {
        occupied.push(block);
        return candidate;
      }
    }
    const fallback = Math.min(canvasHeight - 48, Math.max(22, row.cy - 3));
    occupied.push(makeSideLabelStackBlock(row, side, fallback));
    return fallback;
  };

  return rects.map(row => ({
    ...row,
    leftLabelY: placeOne(row, 'left'),
    rightLabelY: placeOne(row, 'right'),
  }));
}

function SafetyCorridorDiagram({ diagram, gun, execution = null, displayModel = null }) {
  const resolvedDisplayModel = useMemo(
    () => displayModel || buildSafetyDisplayModel({ diagram, gun, execution }),
    [displayModel, diagram, gun, execution]
  );
  const diagramPointByKey = useMemo(
    () => new Map((resolvedDisplayModel?.diagramSidePoints || resolvedDisplayModel?.diagramDfPoints || []).map(point => [point.key, point])),
    [resolvedDisplayModel]
  );
  const rows = useMemo(() => {
    if (!diagram?.polygons?.length || !gun) return [];
    return diagram.polygons
      .map((box, index) => {
        const id = box.label || `BOX ${index + 1}`;
        const edges = getFanBoxEdges(box);
        const { leftD, rightD, nearLeftD, nearRightD, farLeftD, farRightD } = edges;
        const r0 = Number(box.r0);
        const r1 = Number(box.r1);
        if (
          !Number.isFinite(leftD)
          || !Number.isFinite(rightD)
          || !Number.isFinite(nearLeftD)
          || !Number.isFinite(nearRightD)
          || !Number.isFinite(farLeftD)
          || !Number.isFinite(farRightD)
        ) return null;
        const leftPoint = diagramPointByKey.get(`${id}-left`);
        const rightPoint = diagramPointByKey.get(`${id}-right`);
        if (!leftPoint || !rightPoint || leftPoint.az == null || rightPoint.az == null) return null;
        return {
          id,
          index: box.index ?? index + 1,
          r0,
          r1,
          leftD,
          rightD,
          nearLeftD,
          nearRightD,
          farLeftD,
          farRightD,
          area: Number(box.area),
          leftLimit: leftPoint.az,
          rightLimit: rightPoint.az,
          leftDf: leftPoint.baseDf,
          rightDf: rightPoint.baseDf,
          leftDiff: leftPoint.offset,
          rightDiff: rightPoint.offset,
        };
      })
      .filter(Boolean)
      .sort((a, b) => a.r0 - b.r0);
  }, [diagram?.polygons, gun, diagramPointByKey]);

  const aof = roundAofTo100(gun?.azimuthOfLay);
  const centerDf = gun?.deflection == null || gun.deflection === '' || !Number.isFinite(Number(gun.deflection))
    ? null
    : normalizeMils(gun.deflection);
  const hasDiagram = rows.length > 0;
  const W = 760;
  const H = 360;
  const padX = 86;
  const padTop = 34;
  const padBottom = 70;
  const centerX = W / 2;
  const plotTop = padTop;
  const plotBottom = H - padBottom;
  const plotHeight = plotBottom - plotTop;
  const rowMinRange = rows.length ? Math.min(...rows.map(row => row.r0).filter(Number.isFinite)) : null;
  const rowMaxRange = rows.length ? Math.max(...rows.map(row => row.r1).filter(Number.isFinite)) : null;
  const diagramMinRange = Number.isFinite(Number(diagram?.minRange)) ? Number(diagram.minRange) : rowMinRange;
  const diagramMaxRange = Number.isFinite(Number(diagram?.maxRange)) ? Number(diagram.maxRange) : rowMaxRange;
  const diagramRangeSpan = Number.isFinite(diagramMinRange) && Number.isFinite(diagramMaxRange) && diagramMaxRange > diagramMinRange
    ? diagramMaxRange - diagramMinRange
    : null;
  const maxAbsD = rows.reduce((max, row) => {
    const values = [row.nearLeftD, row.nearRightD, row.farLeftD, row.farRightD]
      .map(value => Number(value))
      .filter(Number.isFinite);
    if (!values.length) return max;
    return Math.max(max, ...values.map(value => Math.abs(value)));
  }, 0);
  const xScale = maxAbsD > 0 ? ((W / 2) - padX) / (maxAbsD * 1.12) : 1;
  const fallbackBoxWidth = 250;

  const xFromD = d => centerX + d * xScale;
  const yFromRange = range => plotBottom - ((range - diagramMinRange) / diagramRangeSpan) * plotHeight;
  const rawPanelRects = rows.map((row, rowIndex) => {
    const hasRange = diagramRangeSpan && Number.isFinite(row.r0) && Number.isFinite(row.r1);
    const fallbackHeight = plotHeight / rows.length;
    const fallbackBottom = plotBottom - rowIndex * fallbackHeight;
    const rawY0 = hasRange ? yFromRange(row.r0) : fallbackBottom;
    const rawY1 = hasRange ? yFromRange(row.r1) : fallbackBottom - fallbackHeight;
    const y = Math.min(rawY0, rawY1);
    const height = Math.max(1, Math.abs(rawY0 - rawY1));
    const nearLeftX = Number.isFinite(row.nearLeftD) ? xFromD(row.nearLeftD) : centerX - fallbackBoxWidth / 2;
    const nearRightX = Number.isFinite(row.nearRightD) ? xFromD(row.nearRightD) : centerX + fallbackBoxWidth / 2;
    const farLeftX = Number.isFinite(row.farLeftD) ? xFromD(row.farLeftD) : centerX - fallbackBoxWidth / 2;
    const farRightX = Number.isFinite(row.farRightD) ? xFromD(row.farRightD) : centerX + fallbackBoxWidth / 2;
    const leftX = Number.isFinite(row.leftD) ? xFromD(row.leftD) : (nearLeftX + farLeftX) / 2;
    const rightX = Number.isFinite(row.rightD) ? xFromD(row.rightD) : (nearRightX + farRightX) / 2;
    const xValues = [nearLeftX, nearRightX, farLeftX, farRightX].filter(Number.isFinite);
    const x = xValues.length ? Math.min(...xValues) : Math.min(leftX, rightX);
    const width = Math.max(1, xValues.length ? Math.max(...xValues) - x : Math.abs(rightX - leftX));
    const cy = y + height / 2;
    const edgeStartX = Math.min(leftX, rightX);
    const edgeEndX = Math.max(leftX, rightX);
    const edgeWidth = Math.max(1, edgeEndX - edgeStartX);
    const innerPad = Math.min(16, Math.max(5, edgeWidth * 0.08));
    const centerStartX = Math.min(edgeEndX - innerPad, Math.max(edgeStartX + innerPad, centerX));
    const leftEdgeX = edgeStartX + 3;
    const rightEdgeX = edgeEndX - 3;
    const arrowYOffset = Math.min(13, Math.max(6, height * 0.18));
    const leftArrowY = cy - arrowYOffset;
    const rightArrowY = cy + arrowYOffset;
    const crossesCenter = row.leftDiff != null && row.rightDiff != null && row.leftDiff <= 0 && row.rightDiff >= 0;
    const rightOfCenter = row.leftDiff != null && row.rightDiff != null && row.leftDiff > 0 && row.rightDiff > 0;
    const leftOfCenter = row.leftDiff != null && row.rightDiff != null && row.leftDiff < 0 && row.rightDiff < 0;
    const edgeWidthAmount = row.leftDiff != null && row.rightDiff != null
      ? roundLimitToMil(Math.abs(row.rightDiff - row.leftDiff))
      : null;

    let leftArrow = null;
    let rightArrow = null;
    let leftAmount = null;
    let rightAmount = null;

    if (leftOfCenter) {
      leftArrow = { x1: rightEdgeX, y1: cy, x2: leftEdgeX, y2: cy, length: Math.abs(rightEdgeX - leftEdgeX) };
      leftAmount = edgeWidthAmount;
    } else if (rightOfCenter) {
      rightArrow = { x1: leftEdgeX, y1: cy, x2: rightEdgeX, y2: cy, length: Math.abs(rightEdgeX - leftEdgeX) };
      rightAmount = edgeWidthAmount;
    } else if (crossesCenter) {
      leftArrow = { x1: centerStartX, y1: leftArrowY, x2: leftEdgeX, y2: leftArrowY, length: Math.abs(centerStartX - leftEdgeX) };
      rightArrow = { x1: centerStartX, y1: rightArrowY, x2: rightEdgeX, y2: rightArrowY, length: Math.abs(rightEdgeX - centerStartX) };
      leftAmount = row.leftDiff == null ? null : roundLimitToMil(Math.abs(row.leftDiff));
      rightAmount = row.rightDiff == null ? null : roundLimitToMil(Math.abs(row.rightDiff));
    } else {
      leftArrow = { x1: centerStartX, y1: leftArrowY, x2: leftEdgeX, y2: leftArrowY, length: Math.abs(centerStartX - leftEdgeX) };
      rightArrow = { x1: centerStartX, y1: rightArrowY, x2: rightEdgeX, y2: rightArrowY, length: Math.abs(rightEdgeX - centerStartX) };
      leftAmount = row.leftDiff == null ? null : roundLimitToMil(Math.abs(row.leftDiff));
      rightAmount = row.rightDiff == null ? null : roundLimitToMil(Math.abs(row.rightDiff));
    }
    return {
      ...row,
      x,
      y,
      width,
      height,
      cy,
      nearLeftX,
      nearRightX,
      farLeftX,
      farRightX,
      nearY: rawY0,
      farY: rawY1,
      polygonPoints: [
        [nearRightX, rawY0],
        [farRightX, rawY1],
        [farLeftX, rawY1],
        [nearLeftX, rawY0],
      ].map(([px, py]) => `${px},${py}`).join(' '),
      leftLabelX: Math.max(10, x - 8),
      rightLabelX: Math.min(W - 10, x + width + 8),
      centerLabelX: Math.min(
        W - 10,
        Math.max(10, centerX >= x + 10 && centerX <= x + width - 10 ? centerX : x + width / 2)
      ),
      leftAmount,
      rightAmount,
      leftArrow,
      rightArrow,
      leftDrift: diagramPointByKey.get(`${row.id}-left`)?.rawDrift ?? null,
      rightDrift: diagramPointByKey.get(`${row.id}-right`)?.rawDrift ?? null,
      leftDft: diagramPointByKey.get(`${row.id}-left`)?.finalDf ?? null,
      rightDft: diagramPointByKey.get(`${row.id}-right`)?.finalDf ?? null,
    };
  });
  const scaledPanelRects = rawPanelRects.map(row => {
    const leftArrow = row.leftArrow;
    const rightArrow = row.rightArrow;
    const showLeftAmount = row.leftAmount != null && leftArrow?.length >= 32 && row.height >= 22;
    const showRightAmount = row.rightAmount != null && rightArrow?.length >= 32 && row.height >= 22;
    return {
      ...row,
      leftArrow,
      rightArrow,
      showLeftAmount,
      showRightAmount,
      leftAmountLabelX: leftArrow ? Math.max(12, Math.min(W - 12, (leftArrow.x1 + leftArrow.x2) / 2)) : 12,
      rightAmountLabelX: rightArrow ? Math.max(12, Math.min(W - 12, (rightArrow.x1 + rightArrow.x2) / 2)) : W - 12,
    };
  });
  const panelRects = placeSideLabelStacks(scaledPanelRects, W, H);
  const toSvgSegment = segment => ({
    x1: xFromD(Number(segment.from?.d)),
    y1: yFromRange(Number(segment.from?.r)),
    x2: xFromD(Number(segment.to?.d)),
    y2: yFromRange(Number(segment.to?.r)),
  });
  const hasGtlSegments = Array.isArray(diagram?.outlineGtl) && diagram.outlineGtl.length > 0;
  const panelSegments = hasGtlSegments
    ? {
      outline: diagram.outlineGtl.map(toSvgSegment).filter(segment => Object.values(segment).every(Number.isFinite)),
      separators: (diagram.separatorGtl || []).map(toSvgSegment).filter(segment => Object.values(segment).every(Number.isFinite)),
    }
    : buildPanelSegments(panelRects);
  const nonRangeLabelBlocks = buildNonRangeLabelBlocks(panelRects);
  const rangeBoundaryLabels = buildRangeBoundaryLabels(panelRects, diagramMinRange, diagramMaxRange, W, H, centerX, nonRangeLabelBlocks);

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      <div className="relative flex-1 min-h-0 overflow-hidden bg-black/10">
        {!hasDiagram && (
          <div className="flex h-full items-center justify-center px-6 text-center font-numeric text-label uppercase tracking-widest text-fdc-muted/55">
            Plot 4 corners and execute corridor to generate safety boxes
          </div>
        )}
        {hasDiagram && (
          <svg
            className="block h-full w-full"
            viewBox={`0 0 ${W} ${H}`}
            role="img"
            aria-label="Straightened safety corridor diagram with per-box left and right azimuths"
            preserveAspectRatio="none"
          >
            <defs>
              <marker id="safety-arrow-head" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="5" markerHeight="5" orient="auto">
                <path d="M0 0 L6 3 L0 6 Z" fill="context-stroke" />
              </marker>
            </defs>
            <rect x="0" y="0" width={W} height={H} fill="rgba(0,0,0,0.12)" />
            <line x1={centerX} y1={16} x2={centerX} y2={H - 14} stroke="rgba(147,197,253,0.78)" strokeWidth="1.5" strokeDasharray="7 5" />
            <text x="18" y="22" fontSize="11" fontFamily="var(--font-family-numeric)" fontWeight="700" fill="rgba(163,230,53,0.45)">LEFT</text>
            <text x={W - 18} y="22" textAnchor="end" fontSize="11" fontFamily="var(--font-family-numeric)" fontWeight="700" fill="rgba(163,230,53,0.45)">RIGHT</text>
            {panelRects.map(row => (
              <polygon
                key={`${row.id}-${row.r0}-fill`}
                points={row.polygonPoints}
                fill="rgba(59,130,246,0.16)"
                stroke="none"
              />
            ))}
            {panelSegments.outline.map((segment, index) => (
              <line
                key={`outline-${index}`}
                x1={segment.x1}
                y1={segment.y1}
                x2={segment.x2}
                y2={segment.y2}
                stroke="rgba(96,165,250,0.9)"
                strokeWidth="1.25"
              />
            ))}
            {panelSegments.separators.map((segment, index) => (
              <line
                key={`separator-${index}`}
                x1={segment.x1}
                y1={segment.y1}
                x2={segment.x2}
                y2={segment.y2}
                stroke="rgba(191,219,254,0.35)"
                strokeWidth="1"
              />
            ))}
            {panelRects.map(row => (
              <g key={`${row.id}-${row.r0}-arrows`}>
                {row.leftArrow?.length >= 8 && (
                  <line
                    x1={row.leftArrow.x1}
                    y1={row.leftArrow.y1}
                    x2={row.leftArrow.x2}
                    y2={row.leftArrow.y2}
                    stroke="rgba(163,230,53,0.82)"
                    strokeWidth="0.9"
                    markerEnd="url(#safety-arrow-head)"
                  />
                )}
                {row.rightArrow?.length >= 8 && (
                  <line
                    x1={row.rightArrow.x1}
                    y1={row.rightArrow.y1}
                    x2={row.rightArrow.x2}
                    y2={row.rightArrow.y2}
                    stroke="rgba(125,211,252,0.82)"
                    strokeWidth="0.9"
                    markerEnd="url(#safety-arrow-head)"
                  />
                )}
                {row.showLeftAmount && (
                  <text
                    x={row.leftAmountLabelX}
                    y={row.leftArrow.y1 - 3}
                    textAnchor="middle"
                    fontSize="9.8"
                    fontFamily="var(--font-family-numeric)"
                    fontWeight="700"
                    fill="rgba(163,230,53,0.9)"
                  >
                    L {fmtLimit(row.leftAmount)}
                  </text>
                )}
                {row.showRightAmount && (
                  <text
                    x={row.rightAmountLabelX}
                    y={row.rightArrow.y1 + 9}
                    textAnchor="middle"
                    fontSize="9.8"
                    fontFamily="var(--font-family-numeric)"
                    fontWeight="700"
                    fill="rgba(125,211,252,0.9)"
                  >
                    R {fmtLimit(row.rightAmount)}
                  </text>
                )}
              </g>
            ))}
            {panelRects.map(row => (
              <g key={`${row.id}-${row.r0}-labels`}>
                <line x1={row.x} y1={row.cy} x2={row.x + row.width} y2={row.cy} stroke="rgba(191,219,254,0.16)" strokeWidth="1" />
                <text x={row.leftLabelX} y={row.leftLabelY} textAnchor="end" fontSize="10.5" fontFamily="var(--font-family-numeric)" fontWeight="700" fill="rgba(163,230,53,0.84)">
                  AZ {fmtLimit(row.leftLimit)}
                </text>
                <text x={row.leftLabelX} y={row.leftLabelY + 12} textAnchor="end" fontSize="10.5" fontFamily="var(--font-family-numeric)" fontWeight="700" fill="rgba(147,197,253,0.84)">
                  DF {fmtLimit(row.leftDf)}
                </text>
                {row.leftDrift != null && (
                  <>
                    <text x={row.leftLabelX} y={row.leftLabelY + 25} textAnchor="end" fontSize="10.2" fontFamily="var(--font-family-numeric)" fontWeight="700" fill="rgba(203,213,225,0.92)">
                      + L{formatFixed(row.leftDrift, 0)}
                    </text>
                    <line x1={row.leftLabelX - 32} y1={row.leftLabelY + 28} x2={row.leftLabelX} y2={row.leftLabelY + 28} stroke="rgba(203,213,225,0.62)" strokeWidth="0.8" />
                    <text x={row.leftLabelX} y={row.leftLabelY + 39} textAnchor="end" fontSize="10.2" fontFamily="var(--font-family-numeric)" fontWeight="700" fill="rgba(226,232,240,0.92)">
                      = {fmtLimit(row.leftDft)}
                    </text>
                  </>
                )}
                <text x={row.rightLabelX} y={row.rightLabelY} textAnchor="start" fontSize="10.5" fontFamily="var(--font-family-numeric)" fontWeight="700" fill="rgba(163,230,53,0.84)">
                  AZ {fmtLimit(row.rightLimit)}
                </text>
                <text x={row.rightLabelX} y={row.rightLabelY + 12} textAnchor="start" fontSize="10.5" fontFamily="var(--font-family-numeric)" fontWeight="700" fill="rgba(147,197,253,0.84)">
                  DF {fmtLimit(row.rightDf)}
                </text>
                {row.rightDrift != null && (
                  <>
                    <text x={row.rightLabelX} y={row.rightLabelY + 25} textAnchor="start" fontSize="10.2" fontFamily="var(--font-family-numeric)" fontWeight="700" fill="rgba(203,213,225,0.92)">
                      + L{formatFixed(row.rightDrift, 0)}
                    </text>
                    <line x1={row.rightLabelX} y1={row.rightLabelY + 28} x2={row.rightLabelX + 32} y2={row.rightLabelY + 28} stroke="rgba(203,213,225,0.62)" strokeWidth="0.8" />
                    <text x={row.rightLabelX} y={row.rightLabelY + 39} textAnchor="start" fontSize="10.2" fontFamily="var(--font-family-numeric)" fontWeight="700" fill="rgba(226,232,240,0.92)">
                      = {fmtLimit(row.rightDft)}
                    </text>
                  </>
                )}
              </g>
            ))}
            {rangeBoundaryLabels.map(label => (
              <text
                key={label.key}
                x={label.x}
                y={label.y}
                textAnchor="middle"
                fontSize={label.fontSize}
                fontFamily="var(--font-family-numeric)"
                fontWeight="700"
                fill="rgba(248,113,113,0.95)"
              >
                {label.text}
              </text>
            ))}
            <text x={centerX} y={H - 28} textAnchor="middle" fontSize="12" fontFamily="var(--font-family-numeric)" fontWeight="700" fill="rgba(147,197,253,0.94)">
              AOF {aof == null ? '--' : fmtLimit(aof)}
            </text>
            <text x={centerX} y={H - 15} textAnchor="middle" fontSize="12" fontFamily="var(--font-family-numeric)" fontWeight="700" fill="rgba(147,197,253,0.84)">
              DF {fmtLimit(centerDf)}
            </text>
          </svg>
        )}
      </div>
    </div>
  );
}

function CorridorRangeLinesTable({ rows, compact = false }) {
  if (!rows?.length) {
    return (
      <div className="flex h-full min-h-[120px] items-center justify-center px-4 text-center font-numeric text-label uppercase tracking-widest text-fdc-muted/55">
        No corridor range lines
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <div className={SEC_HDR}>Corridor Range Lines</div>
      <div className="grid grid-cols-[minmax(0,1fr)_52px_52px] gap-x-2 px-2 font-numeric text-micro font-bold uppercase tracking-widest text-fdc-muted">
        <span />
        <span className="text-center">MIN ALT</span>
        <span className="text-center">MAX ALT</span>
      </div>
      <div className="space-y-1">
        {rows.map(row => {
          const useMinAlt = row.rgType === 'MAX RG';
          const useMaxAlt = row.rgType === 'MIN RG';
          return (
            <div
              key={row.key}
              className={`grid grid-cols-[minmax(0,1fr)_52px_52px] gap-x-2 border border-blue-400/20 bg-blue-400/5 px-2 py-1.5 font-numeric leading-snug text-blue-100/85 ${compact ? 'text-label' : 'text-detail'}`}
            >
              <span className="min-w-0">
                <span>AZ {fmtLimit(row.fromAz)} - AZ {fmtLimit(row.toAz)} </span>
                <span className={row.rgType === 'MIN RG' ? 'text-fdc-lime' : 'text-fdc-yellow-text'}>
                  {row.rgType}
                </span>
                <span> {row.rg}</span>
              </span>
              <span className="text-center">
                <span
                  className={`mx-auto inline-flex h-5 min-w-9 items-center justify-center rounded-full border px-1.5 text-fdc-lime ${
                    useMinAlt
                      ? 'border-fdc-lime bg-fdc-lime/10 shadow-[0_0_8px_rgba(163,230,53,0.32)]'
                      : 'border-transparent'
                  }`}
                  title={useMinAlt ? 'Selected altitude for this MAX RG line' : undefined}
                >
                  {row.minAlt}
                </span>
              </span>
              <span className="text-center">
                <span
                  className={`mx-auto inline-flex h-5 min-w-9 items-center justify-center rounded-full border px-1.5 text-fdc-yellow-text ${
                    useMaxAlt
                      ? 'border-fdc-yellow-border bg-fdc-yellow-accent shadow-[0_0_8px_var(--fdc-yellow-glow)]'
                      : 'border-transparent'
                  }`}
                  title={useMaxAlt ? 'Selected altitude for this MIN RG line' : undefined}
                >
                  {row.maxAlt}
                </span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const SAFETY_BLOCK_COLUMNS = [
  { key: 'diagramRg', label: 'DIAGRAM RG', className: 'text-left', toneClass: 'text-fdc-yellow-text', widthWeight: 116 },
  { key: 'corr', label: '+ CORR', className: '', toneClass: 'text-lime-100', widthWeight: 54 },
  { key: 'totRg', label: '= TOT RG', className: '', toneClass: 'text-lime-100', widthWeight: 70 },
  { key: 'k', label: 'x K', className: '', toneClass: 'text-emerald-100', widthWeight: 68 },
  { key: 'rgEntry', label: '= RG ENTRY', className: '', toneClass: 'text-emerald-100', widthWeight: 112 },
  { key: 'chg', label: 'CHG', className: '', toneClass: 'text-fdc-yellow-text', widthWeight: 46 },
  { key: 'vi', label: 'VI', className: '', toneClass: 'text-teal-100', widthWeight: 30.24 },
  { key: 'si', label: 'SI', className: 'border-r-lime-300/80 shadow-[inset_-1px_0_0_rgba(190,242,100,0.7)]', toneClass: 'text-teal-100', widthWeight: 30.24 },
  { key: 'el', label: '+ EL', className: 'border-l-lime-300/80 shadow-[inset_1px_0_0_rgba(190,242,100,0.7)]', toneClass: 'text-sky-100', widthWeight: 33.12 },
  { key: 'qe', label: '= QE', className: '', toneClass: 'text-sky-100', widthWeight: 36 },
  { key: 'm564', label: 'Ti', className: '', toneClass: 'text-cyan-100', widthWeight: 53.28 },
  { key: 'dfl', label: 'DFT', className: '', toneClass: 'text-violet-100', widthWeight: 33.12 },
];

const SAFETY_BLOCK_TOTAL_WIDTH_WEIGHT = SAFETY_BLOCK_COLUMNS.reduce((sum, column) => sum + column.widthWeight, 0);

function SafetyBlockCell({
  as: Tag = 'td',
  number,
  children,
  className = '',
  comment = '',
  commentCellNumber = number,
  onCommentShow = null,
  onCommentHide = null,
}) {
  const showComment = event => {
    if (!comment || !onCommentShow) return;
    onCommentShow({
      comment,
      commentCellNumber,
      rect: event.currentTarget.getBoundingClientRect(),
    });
  };
  const hideComment = () => {
    if (onCommentHide) onCommentHide();
  };

  return (
    <Tag
      className={`group relative overflow-visible border border-fdc-lime/20 bg-black/25 px-2 py-1.5 align-middle font-numeric ${className}`}
      onMouseEnter={showComment}
      onMouseLeave={hideComment}
      onFocus={showComment}
      onBlur={hideComment}
    >
      <span className="pointer-events-none absolute right-1 top-0.5 text-micro font-bold leading-none text-fdc-muted/40">
        {number}
      </span>
      <span tabIndex={comment ? 0 : undefined} className="block min-w-0 truncate pt-1 outline-none">
        {children}
      </span>
    </Tag>
  );
}

function SafetyCorridorBlockTable({ rows, execution = null, stale = false, gun = null, displayModel = null }) {
  const [commentTooltip, setCommentTooltip] = useState(null);
  const showCommentTooltip = ({ comment, commentCellNumber, rect }) => {
    const width = 224;
    const estimatedHeight = 92;
    const gap = 8;
    const viewportWidth = window.innerWidth || 1024;
    const viewportHeight = window.innerHeight || 768;
    const left = clampValue(rect.left + (rect.width / 2) - (width / 2), gap, Math.max(gap, viewportWidth - width - gap));
    const belowTop = rect.bottom + gap;
    const top = belowTop + estimatedHeight <= viewportHeight - gap
      ? belowTop
      : clampValue(rect.top - estimatedHeight - gap, gap, Math.max(gap, viewportHeight - estimatedHeight - gap));
    setCommentTooltip({ comment, commentCellNumber, left, top, width });
  };
  const hideCommentTooltip = () => setCommentTooltip(null);

  if (!rows?.length) {
    return (
      <div className="flex h-full min-h-[120px] items-center justify-center px-4 text-center font-numeric text-label uppercase tracking-widest text-fdc-muted/55">
        No corridor block data
      </div>
    );
  }

  let cellNumber = 1;
  const nextCellNumber = () => cellNumber++;
  const placeholder = '—';
  const executionByKey = buildExecutionRowMap(execution?.rows);
  const driftSummary = extractExecutionDrifts(execution);
  const finalDfForEndpoint = (baseDf, offset) => {
    const drift = visibleDriftForOffset(offset, driftSummary);
    if (baseDf == null || drift == null) return null;
    return normalizeMils(Number(baseDf) + Number(drift));
  };
  const dfIntervalText = row => {
    const fromDf = finalDfForEndpoint(row.fromDf, row.fromOffset);
    const toDf = finalDfForEndpoint(row.toDf, row.toOffset);
    if (fromDf == null && toDf == null) return 'DF ----';
    return `DF ${fmtLimit(fromDf)}-${fmtLimit(toDf)}`;
  };
  const diagramRgCell = row => (
    <span className="flex min-w-0 flex-col items-center justify-center gap-0.5 leading-tight">
      <span className={`rounded-sm border px-1 py-px text-micro font-bold tracking-wider ${
        row.rgType === 'MIN RG'
          ? 'border-fdc-lime/45 text-fdc-lime'
          : 'border-fdc-yellow-border text-fdc-yellow-text'
      }`}>
        {row.rgType === 'MIN RG' ? 'MIN' : 'MAX'}
      </span>
      <span className="text-body font-bold text-fdc-yellow-text">{row.rg}</span>
      <span className="text-micro font-bold tracking-wide text-blue-100/70">
        {dfIntervalText(row)}
      </span>
    </span>
  );
  const seenDisplayRows = new Set();
  const displayRows = rows.filter(row => {
    const dedupeKey = `${row.rgType || ''}::${row.rg ?? ''}`;
    if (seenDisplayRows.has(dedupeKey)) return false;
    seenDisplayRows.add(dedupeKey);
    return true;
  });
  const blockRows = displayRows.map(row => {
    const executed = executionRowFor(executionByKey, row);
    if (executed?.cells) {
      return {
        key: row.key,
        rgType: row.rgType,
        cells: executed.cells,
        diagramRg: diagramRgCell(row),
      };
    }
    return {
      key: row.key,
      rgType: row.rgType,
      cells: null,
      diagramRg: diagramRgCell(row),
      corr: '0',
      totRg: row.rg,
      k: '1.0000',
      rgEntry: row.rg,
      chg: placeholder,
      vi: placeholder,
      si: placeholder,
      el: placeholder,
      qe: placeholder,
      m564: placeholder,
      dfl: placeholder,
    };
  });

  return (
    <div className="h-full min-h-0 w-full max-w-full overflow-auto overscroll-contain">
      <table className="h-full min-h-full w-full min-w-[800px] table-fixed border-collapse text-label leading-tight xl:min-w-[860px] 2xl:min-w-[920px]">
        <colgroup>
          {SAFETY_BLOCK_COLUMNS.map(column => (
            <col
              key={column.key}
              style={{ width: `${(column.widthWeight / SAFETY_BLOCK_TOTAL_WIDTH_WEIGHT) * 100}%` }}
            />
          ))}
        </colgroup>
        <thead className="sticky top-0 z-10 bg-[#050b05] text-label font-bold uppercase tracking-wide text-fdc-muted">
          <tr>
            <th
              colSpan={8}
              className="border border-fdc-lime/20 border-r-lime-300/80 bg-fdc-lime/10 px-2 py-1.5 text-center font-numeric text-micro font-bold uppercase tracking-wider text-fdc-lime/75 shadow-[inset_-1px_0_0_rgba(190,242,100,0.7)]"
            >
              Range Data
            </th>
            <th
              colSpan={4}
              className="border border-fdc-lime/20 border-l-lime-300/80 bg-fdc-lime/10 px-2 py-1.5 text-center font-numeric text-micro font-bold uppercase tracking-wider text-fdc-lime/75 shadow-[inset_1px_0_0_rgba(190,242,100,0.7)]"
            >
              Entry Range
            </th>
          </tr>
          <tr>
            {SAFETY_BLOCK_COLUMNS.map(column => (
              <SafetyBlockCell
                key={column.key}
                as="th"
                number={nextCellNumber()}
                className={`${column.className || ''} bg-fdc-lime/10 ${column.toneClass || ''} text-center`}
              >
                {column.label}
              </SafetyBlockCell>
            ))}
          </tr>
        </thead>
        <tbody className="font-bold text-blue-100/85">
          {blockRows.map(row => (
            <tr key={row.key} className={`hover:bg-blue-400/5 ${stale ? 'opacity-70' : ''}`}>
              {SAFETY_BLOCK_COLUMNS.map((column, columnIndex) => {
                const cell = row.cells?.[column.key];
                const displayValue = column.key === 'diagramRg'
                  ? row.diagramRg
                  : (cell?.value ?? row[column.key]);
                return (
                  <SafetyBlockCell
                    key={`${row.key}-${column.key}`}
                    number={nextCellNumber()}
                    commentCellNumber={columnIndex + 1}
                    comment={cell?.source || ''}
                    onCommentShow={showCommentTooltip}
                    onCommentHide={hideCommentTooltip}
                    className={`${column.className || ''} ${column.toneClass || ''} text-center`}
                  >
                    {displayValue}
                  </SafetyBlockCell>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {commentTooltip ? (
        <div
          className="pointer-events-none fixed z-[9999] border border-lime-300/35 bg-black/95 p-2 text-left font-numeric text-micro font-bold leading-snug text-blue-100 shadow-[0_0_14px_rgba(132,204,22,0.28)]"
          style={{ left: commentTooltip.left, top: commentTooltip.top, width: commentTooltip.width }}
        >
          <div className="mb-1 text-micro uppercase tracking-widest text-fdc-lime/70">
            Cell {commentTooltip.commentCellNumber} Source
          </div>
          <div className="normal-case tracking-normal text-blue-100/85">{commentTooltip.comment}</div>
        </div>
      ) : null}
    </div>
  );
}

function numericCellValue(cell) {
  if (cell?.value == null || cell.value === '—') return null;
  const value = Number(String(cell.value).replace(/^L/i, ''));
  return Number.isFinite(value) ? value : null;
}

function rowCoversOffset(row, offset) {
  if (!Number.isFinite(Number(row?.fromOffset)) || !Number.isFinite(Number(row?.toOffset)) || !Number.isFinite(Number(offset))) return false;
  const start = Math.min(Number(row.fromOffset), Number(row.toOffset));
  const end = Math.max(Number(row.fromOffset), Number(row.toOffset));
  return Number(offset) >= start - 1e-7 && Number(offset) <= end + 1e-7;
}

function safetyTOffsetKey(value) {
  const rounded = roundHalfToEvenStep(Number(value), 1);
  return Number.isFinite(Number(rounded)) ? String(Math.round(Number(rounded))) : '';
}

function emptySafetyTLayout() {
  return { dfCells: [], blocks: { maxQe: [], minQe: [], minTi: [] } };
}

function addSafetyTDfCell(pointMap, point) {
  if (!point || !Number.isFinite(Number(point.offset))) return;
  const df = point.df ?? point.finalDf ?? point.baseDf;
  if (!Number.isFinite(Number(df))) return;
  const offsetKey = safetyTOffsetKey(point.offset);
  if (!offsetKey) return;
  const normalized = {
    key: point.key || `${point.source || 'df'}-${offsetKey}`,
    offset: Number(point.offset),
    d: Number.isFinite(Number(point.d)) ? Number(point.d) : Number(point.offset),
    df: normalizeMils(df),
    hasDrift: Boolean(point.hasDrift || point.rawDrift != null),
    source: point.source || 'df',
  };
  const existing = pointMap.get(offsetKey);
  if (!existing || (!existing.hasDrift && normalized.hasDrift)) {
    pointMap.set(offsetKey, normalized);
  }
}

function buildSafetyTDfCells({ diagramDfPoints, gun }) {
  const pointMap = new Map();

  (diagramDfPoints || []).forEach(point => {
    addSafetyTDfCell(pointMap, {
      key: point.key,
      offset: point.offset,
      d: point.d,
      df: point.finalDf ?? point.baseDf,
      rawDrift: point.rawDrift,
      source: 'diagram',
    });
  });

  const hasLeft = Array.from(pointMap.values()).some(point => Number(point.offset) < -1e-7);
  const hasRight = Array.from(pointMap.values()).some(point => Number(point.offset) > 1e-7);
  const baseDeflection = gun?.deflection == null || gun.deflection === '' || !Number.isFinite(Number(gun.deflection))
    ? null
    : normalizeMils(gun.deflection);
  if (hasLeft && hasRight && baseDeflection != null) {
    addSafetyTDfCell(pointMap, {
      key: 'aof-center',
      offset: 0,
      d: 0,
      df: baseDeflection,
      rawDrift: null,
      source: 'aof',
    });
  }

  return Array.from(pointMap.values())
    .sort((a, b) => Number(a.offset) - Number(b.offset) || String(a.key).localeCompare(String(b.key)));
}

function parseFireSolutionNumber(value) {
  if (value == null || value === '') return null;
  const numeric = Number(String(value).replace(/[^\d.-]/g, ''));
  return Number.isFinite(numeric) ? numeric : null;
}

function isMilsBetweenInclusive(value, a, b) {
  const target = Number(value);
  const start = Number(a);
  const end = Number(b);
  if (![target, start, end].every(Number.isFinite)) return false;
  const directSpan = Math.abs(end - start);
  if (directSpan <= 3200) {
    return target >= Math.min(start, end) - 1e-7 && target <= Math.max(start, end) + 1e-7;
  }
  const low = Math.min(start, end);
  const high = Math.max(start, end);
  return target >= high - 1e-7 || target <= low + 1e-7;
}

function signedMilsDelta(start, end) {
  if (![start, end].every(value => Number.isFinite(Number(value)))) return null;
  let diff = ((Number(end) - Number(start)) % 6400 + 6400) % 6400;
  if (diff > 3200) diff -= 6400;
  return diff;
}

function midpointMils(start, end) {
  const delta = signedMilsDelta(start, end);
  if (delta == null) return null;
  return normalizeMils(Number(start) + (delta / 2));
}

function finalDfForSafetyTEndpoint(baseDf, offset, driftSummary) {
  if (baseDf == null || !Number.isFinite(Number(baseDf))) return null;
  const drift = visibleDriftForOffset(offset, driftSummary);
  if (drift == null || !Number.isFinite(Number(drift))) return normalizeMils(baseDf);
  return normalizeMils(Number(baseDf) + Number(drift));
}

function buildSafetyDiagramRangeSpans({ rows, execution, driftSummary: providedDriftSummary = null }) {
  if (!rows?.length || !execution?.rows?.length) return [];
  const executionByKey = buildExecutionRowMap(execution.rows);
  const driftSummary = providedDriftSummary || extractExecutionDrifts(execution);
  return (rows || [])
    .map(row => {
      const executed = executionRowFor(executionByKey, row);
      if (!executed?.cells) return null;
      const fromD = Number(row.fromD);
      const toD = Number(row.toD);
      const fromOffset = Number(row.fromOffset);
      const toOffset = Number(row.toOffset);
      return {
        key: safetyRangeRowKey(row),
        sourceRowKey: row.key || '',
        executionRowKey: executed.key || '',
        rgType: row.rgType,
        rg: row.rg,
        selectedAlt: row.rgType === 'MIN RG' ? row.maxAlt : row.minAlt,
        minAlt: row.minAlt,
        maxAlt: row.maxAlt,
        cells: executed.cells,
        fromD: Number.isFinite(fromD) ? fromD : null,
        toD: Number.isFinite(toD) ? toD : null,
        fromOffset: Number.isFinite(fromOffset) ? fromOffset : null,
        toOffset: Number.isFinite(toOffset) ? toOffset : null,
        fromDf: row.fromDf,
        toDf: row.toDf,
        fromFinalDf: finalDfForSafetyTEndpoint(row.fromDf, fromOffset, driftSummary),
        toFinalDf: finalDfForSafetyTEndpoint(row.toDf, toOffset, driftSummary),
      };
    })
    .filter(Boolean);
}

function blockCoversSafetyTSegment(block, segmentIndex) {
  if (!block || !Number.isInteger(segmentIndex)) return false;
  const start = Math.min(Number(block.startIndex), Number(block.endIndex));
  const end = Math.max(Number(block.startIndex), Number(block.endIndex));
  return segmentIndex >= start && segmentIndex + 1 <= end;
}

function emptySafetyTVerdict() {
  return {
    status: 'none',
    reason: '',
    safe: { dfIndices: new Set(), maxQeKeys: new Set(), minQeKeys: new Set() },
    unsafe: { dfIndices: new Set(), maxQeKeys: new Set(), minQeKeys: new Set() },
  };
}

function milDistance(a, b) {
  const left = normalizeMils(a);
  const right = normalizeMils(b);
  const direct = Math.abs(left - right);
  return Math.min(direct, 6400 - direct);
}

function findNearestSafetyTDfIndex(dfCells, deflectionToFire) {
  let nearestIndex = -1;
  let nearestDistance = Infinity;
  (dfCells || []).forEach((cell, index) => {
    if (!Number.isFinite(Number(cell?.df))) return;
    const distance = milDistance(deflectionToFire, cell.df);
    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearestIndex = index;
    }
  });
  return nearestIndex;
}

function buildSafetyTFireVerdict(layout, fireSolution, stale = false, activeCharge = '', context = {}) {
  const empty = emptySafetyTVerdict();
  if (context.invalidGtl) {
    return { ...empty, status: 'invalid', reason: 'INVALID GTL' };
  }
  if (context.noSafetyBox) {
    return { ...empty, status: 'no-box', reason: 'NO SAFETY BOX' };
  }
  if (context.verifying || stale) {
    return { ...empty, status: 'verifying', reason: 'RECALCULATING SAFETY' };
  }
  if (!layout?.dfCells?.length || !fireSolution) {
    return empty;
  }
  if (fireSolution.charge && activeCharge && String(fireSolution.charge) !== String(activeCharge)) {
    return { ...empty, status: 'unsafe', reason: 'CHG MISMATCH' };
  }
  const deflectionToFire = parseFireSolutionNumber(fireSolution.deflectionToFire);
  const qe = parseFireSolutionNumber(fireSolution.qe);
  if (!Number.isFinite(deflectionToFire) || !Number.isFinite(qe)) {
    return empty;
  }

  const dfCells = layout.dfCells || [];
  const nearestDfIndex = findNearestSafetyTDfIndex(dfCells, deflectionToFire);
  for (let index = 0; index < dfCells.length - 1; index += 1) {
    if (!isMilsBetweenInclusive(deflectionToFire, dfCells[index]?.df, dfCells[index + 1]?.df)) {
      continue;
    }
    const maxBlock = (layout.blocks?.maxQe || []).find(block => (
      blockCoversSafetyTSegment(block, index)
      && Number.isFinite(Number(block.value))
    ));
    const minBlock = (layout.blocks?.minQe || []).find(block => (
      blockCoversSafetyTSegment(block, index)
      && Number.isFinite(Number(block.value))
    ));
    const maxQe = Number(maxBlock?.value);
    const minQe = Number(minBlock?.value);
    if (!Number.isFinite(maxQe) || !Number.isFinite(minQe)) {
      continue;
    }
    const minEnvelope = Math.min(minQe, maxQe);
    const maxEnvelope = Math.max(minQe, maxQe);
    const dfIndices = new Set([index, index + 1]);
    const maxQeKeys = new Set([maxBlock.key]);
    const minQeKeys = new Set([minBlock.key]);
    if (qe < minEnvelope - 1e-7) {
      return {
        ...empty,
        status: 'unsafe',
        reason: 'QE LOW',
        unsafe: { dfIndices, maxQeKeys, minQeKeys },
      };
    }
    if (qe > maxEnvelope + 1e-7) {
      return {
        ...empty,
        status: 'unsafe',
        reason: 'QE HIGH',
        unsafe: { dfIndices, maxQeKeys, minQeKeys },
      };
    }
    return {
      ...empty,
      status: 'safe',
      reason: 'IN SAFETY BOX',
      safe: { dfIndices, maxQeKeys, minQeKeys },
    };
  }
  if (nearestDfIndex >= 0) {
    return {
      ...empty,
      status: 'unsafe',
      reason: 'DEFL OUT',
      unsafe: { ...empty.unsafe, dfIndices: new Set([nearestDfIndex]) },
    };
  }
  return empty;
}

function buildSafetyTLayout({ rows, execution, gun, displayModel = null }) {
  if (!rows?.length || !execution?.rows?.length || !gun) return emptySafetyTLayout();
  const aof = roundAofTo100(gun.azimuthOfLay);
  if (aof == null) return emptySafetyTLayout();
  const diagramDfPoints = (
    displayModel?.diagramDfPoints?.length
      ? displayModel.diagramDfPoints
      : execution?.diagramDfPoints
  ) || [];
  if (!diagramDfPoints.length) return emptySafetyTLayout();

  const driftSummary = extractExecutionDrifts(execution);
  const diagramRangeSpans = (
    displayModel?.diagramRangeSpans?.length
      ? displayModel.diagramRangeSpans
      : (Array.isArray(execution?.safetyTBlocks?.diagramRangeSpans) && execution.safetyTBlocks.diagramRangeSpans.length
        ? execution.safetyTBlocks.diagramRangeSpans
        : buildSafetyDiagramRangeSpans({ rows, execution, driftSummary }))
  ) || [];
  if (!diagramRangeSpans.length) return emptySafetyTLayout();

  const dfCells = buildSafetyTDfCells({ diagramDfPoints, gun });
  if (dfCells.length < 2) return emptySafetyTLayout();

  const dfSegments = dfCells.slice(0, -1)
    .map((leftCell, index) => {
      const leftOffset = Number(leftCell.offset);
      const rightOffset = Number(dfCells[index + 1]?.offset);
      const leftD = Number(leftCell.d);
      const rightD = Number(dfCells[index + 1]?.d);
      const leftDf = Number(leftCell.df);
      const rightDf = Number(dfCells[index + 1]?.df);
      const midpointDf = midpointMils(leftDf, rightDf);
      if (!Number.isFinite(leftOffset) || !Number.isFinite(rightOffset) || midpointDf == null) return null;
      const startOffset = Math.min(leftOffset, rightOffset);
      const endOffset = Math.max(leftOffset, rightOffset);
      const width = endOffset - startOffset;
      const hasD = Number.isFinite(leftD) && Number.isFinite(rightD);
      const startD = hasD ? Math.min(leftD, rightD) : null;
      const endD = hasD ? Math.max(leftD, rightD) : null;
      const widthD = hasD ? endD - startD : null;
      if (width <= 1e-7 && (!hasD || widthD <= 1e-7)) return null;
      return {
        index,
        startOffset,
        endOffset,
        midpoint: (startOffset + endOffset) / 2,
        width,
        startD,
        endD,
        midpointD: hasD ? (startD + endD) / 2 : null,
        widthD,
        leftDf,
        rightDf,
        midpointDf,
        dfSpan: Math.abs(signedMilsDelta(leftDf, rightDf) ?? 0),
      };
    })
    .filter(Boolean);

  const segmentCoverageForSpan = (span, segment) => {
    const spanStartD = Math.min(Number(span.fromD), Number(span.toD));
    const spanEndD = Math.max(Number(span.fromD), Number(span.toD));
    if (
      [spanStartD, spanEndD, segment?.midpointD, segment?.startD, segment?.endD].every(Number.isFinite)
      && Number(segment.widthD) > 1e-7
    ) {
      const overlap = Math.min(spanEndD, segment.endD) - Math.max(spanStartD, segment.startD);
      const midpointCovered = Number(segment.midpointD) >= spanStartD - 1e-7 && Number(segment.midpointD) <= spanEndD + 1e-7;
      if (midpointCovered) {
        return {
          overlap: Math.max(0, overlap),
          ratio: Math.max(0, overlap) / segment.widthD,
          mode: 'diagram-d',
        };
      }
    }

    const rowFromDf = Number(span.fromFinalDf);
    const rowToDf = Number(span.toFinalDf);
    if (
      [rowFromDf, rowToDf, segment?.midpointDf, segment?.leftDf, segment?.rightDf].every(Number.isFinite)
      && Number(segment.dfSpan) > 1e-7
    ) {
      const midpointCovered = isMilsBetweenInclusive(segment.midpointDf, rowFromDf, rowToDf);
      if (!midpointCovered) return null;
      return {
        overlap: Number(segment.dfSpan),
        ratio: 1,
        mode: 'final-df',
      };
    }

    const rowStart = Math.min(Number(span.fromOffset), Number(span.toOffset));
    const rowEnd = Math.max(Number(span.fromOffset), Number(span.toOffset));
    if (![rowStart, rowEnd, segment?.startOffset, segment?.endOffset].every(Number.isFinite)) return null;
    const overlap = Math.min(rowEnd, segment.endOffset) - Math.max(rowStart, segment.startOffset);
    const midpointCovered = segment.midpoint >= rowStart - 1e-7 && segment.midpoint <= rowEnd + 1e-7;
    if (overlap <= 1e-7 && !midpointCovered) return null;
    const ratio = Math.max(0, overlap) / segment.width;
    if (!midpointCovered && ratio < 0.5) return null;
    return { overlap: Math.max(0, overlap), ratio };
  };

  const chooseSegmentAssignment = (segment, rgType, cellKey) => {
    const candidates = diagramRangeSpans
      .filter(span => span.rgType === rgType)
      .map(span => {
        const coverage = segmentCoverageForSpan(span, segment);
        const value = numericCellValue(span.cells?.[cellKey]);
        if (!coverage || value == null || value === '—') return null;
        return {
          key: `${span.key}-${cellKey}`,
          row: span,
          value,
          coverage,
        };
      })
      .filter(Boolean);
    if (!candidates.length) return null;
    return candidates.sort((a, b) => {
      const leftValue = Number(a.value);
      const rightValue = Number(b.value);
      if (rgType === 'MAX RG' && cellKey === 'qe' && Number.isFinite(leftValue) && Number.isFinite(rightValue) && leftValue !== rightValue) {
        return leftValue - rightValue;
      }
      if (rgType === 'MIN RG' && cellKey === 'qe' && Number.isFinite(leftValue) && Number.isFinite(rightValue) && leftValue !== rightValue) {
        return rightValue - leftValue;
      }
      return Number(b.coverage.ratio) - Number(a.coverage.ratio)
        || Number(b.coverage.overlap) - Number(a.coverage.overlap)
        || String(a.key).localeCompare(String(b.key));
    })[0];
  };

  const makeSegmentAssignments = (rgType, cellKey) => (
    dfSegments.map(segment => chooseSegmentAssignment(segment, rgType, cellKey))
  );

  const makeMinTiAssignments = minQeAssignments => (
    minQeAssignments.map(assignment => {
      if (!assignment?.row) return null;
      const value = numericCellValue(assignment.row.cells?.m564);
      if (value == null || value === '—') return null;
      return {
        ...assignment,
        key: `${assignment.row.key}-m564`,
        value,
      };
    })
  );

  const makeBlocksFromAssignments = segmentChoices => {
    if (!dfSegments.length || !segmentChoices?.length) return [];
    const blocks = [];
    let active = null;
    let activeStart = 0;
    segmentChoices.forEach((choice, segmentIndex) => {
      const choiceKey = choice ? `${choice.key}:${choice.value}` : '';
      const activeKey = active ? `${active.key}:${active.value}` : '';
      if (choiceKey === activeKey) return;
      if (active) {
        blocks.push({
          key: `${active.key}-${activeStart}-${segmentIndex}`,
          value: active.value,
          startIndex: activeStart,
          endIndex: segmentIndex,
        });
      }
      active = choice;
      activeStart = segmentIndex;
    });
    if (active) {
      blocks.push({
        key: `${active.key}-${activeStart}-${segmentChoices.length}`,
        value: active.value,
        startIndex: activeStart,
        endIndex: segmentChoices.length,
      });
    }
    return blocks;
  };

  const maxQeAssignments = makeSegmentAssignments('MAX RG', 'qe');
  const minQeAssignments = makeSegmentAssignments('MIN RG', 'qe');

  return {
    dfCells,
    diagramRangeSpans,
    blocks: {
      maxQe: makeBlocksFromAssignments(maxQeAssignments),
      minQe: makeBlocksFromAssignments(minQeAssignments),
      minTi: makeBlocksFromAssignments(makeMinTiAssignments(minQeAssignments)),
    },
  };
}

function resolveSafetyGun(scenario, selectedGunId = '', selectedFiringPointId = '', { fallbackToFirst = false } = {}) {
  const firingUnits = scenario?.firingUnits || [];
  const firingPoints = scenario?.firingPoints || [];
  const unit = firingUnits.find(u => String(u.id) === String(selectedGunId))
    || (fallbackToFirst ? firingUnits.find(u => u.activeFiringPointId) || firingUnits[0] : null)
    || null;
  if (!unit) return null;

  const point = selectedFiringPointId
    ? firingPoints.find(p => String(p.id) === String(selectedFiringPointId)) || null
    : firingPoints.find(p => (
      String(p.id) === String(unit.activeFiringPointId)
      && String(p.firingUnitId) === String(unit.id)
    ))
      || (fallbackToFirst ? firingPoints.find(p => String(p.firingUnitId) === String(unit.id)) : null)
      || null;

  if (!point) return unit;
  return {
    ...unit,
    easting: point.easting,
    northing: point.northing,
    altitude: point.altitude,
    azimuthOfLay: point.azimuthOfLay ?? unit.azimuthOfLay,
    deflection: point.deflection ?? unit.deflection,
    firingPointId: point.id,
    firingPointName: point.name,
  };
}

export function getSafetyTRuntime({
  scenario,
  selectedGunId = '',
  selectedFiringPointId = '',
  primaryCharge = '',
  primaryRangeKContext = null,
  preferPrimaryCharge = false,
  fallbackToFirst = false,
  blockExecutionOverride = null,
}) {
  const corners = Array.isArray(scenario?.safetyConfig?.corners)
    ? scenario.safetyConfig.corners.slice(0, 4)
    : [];
  const diagram = isCurrentSafetyDiagram(scenario?.safetyConfig?.diagram)
    ? scenario.safetyConfig.diagram
    : null;
  const rawGun = resolveSafetyGun(scenario, selectedGunId, selectedFiringPointId, { fallbackToFirst });
  const runtimeAolResolution = corners.length >= 4
    ? resolveSafetyPointAol(rawGun, corners, scenario?.safetyConfig)
    : { activeAol: rawGun?.azimuthOfLay ?? null, invalidReason: '' };
  const gun = rawGun && corners.length >= 4
    ? { ...rawGun, azimuthOfLay: runtimeAolResolution.activeAol ?? null }
    : rawGun;
  const activeSafetyPointKey = gun?.firingPointId || selectedFiringPointId || (gun?.id ? `unit:${gun.id}` : '');
  const formationChargeByPoint = scenario?.safetyConfig?.formationChargeByPoint || {};
  const savedFormationCharge = (activeSafetyPointKey && formationChargeByPoint[activeSafetyPointKey])
    || scenario?.safetyConfig?.formationCharge
    || '';
  const formationCharge = preferPrimaryCharge
    ? (primaryCharge || savedFormationCharge)
    : (savedFormationCharge || primaryCharge || '');
  const corridorFireLineRows = buildCorridorFireLineRows(diagram, gun);
  const rangeKContext = resolveSafetyRangeK({
    primaryRangeKContext,
  });
  const currentBlockSignature = makeSafetyBlockSignature({
    rows: corridorFireLineRows,
    charge: formationCharge,
    gun,
    corners,
    diagram,
    rangeKContext,
  });
  const overrideMatches = !!(
    blockExecutionOverride
    && String(blockExecutionOverride.firingPointId || '') === String(activeSafetyPointKey || '')
    && String(blockExecutionOverride.charge || '') === String(formationCharge || '')
    && (
      !blockExecutionOverride.gunId
      || !gun?.id
      || String(blockExecutionOverride.gunId) === String(gun.id)
    )
  );
  const activeBlockExecution = overrideMatches
    ? blockExecutionOverride
    : getSafetyBlockExecution(scenario, activeSafetyPointKey, formationCharge);
  const activeBlockSignatureVersion = safetyBlockSignatureVersion(activeBlockExecution?.signature);
  const activeBlockExecutionStale = !!(
    activeBlockExecution
    && activeBlockExecution.signature !== currentBlockSignature
    && !(
      activeBlockSignatureVersion == null
      && rangeKContext?.fallback
      && legacyExecutionMatchesCurrentRows(activeBlockExecution, corridorFireLineRows, formationCharge, gun)
    )
  );
  const safetyDisplayModel = buildSafetyDisplayModel({ diagram, gun, execution: activeBlockExecution });
  const canExecuteBlock = !!(
    activeSafetyPointKey
    && gun?.easting != null
    && gun?.northing != null
    && corners.length === 4
    && diagram
    && corridorFireLineRows.length > 0
    && formationCharge
  );

  return {
    corners,
    diagram,
    gun,
    gtlInvalid: corners.length === 4 && runtimeAolResolution.activeAol == null,
    gtlInvalidReason: runtimeAolResolution.invalidReason || '',
    activeSafetyPointKey,
    formationCharge,
    corridorFireLineRows,
    rangeKContext,
    currentBlockSignature,
    activeBlockExecution,
    activeBlockExecutionStale,
    safetyDisplayModel,
    canExecuteBlock,
  };
}

export async function executeSafetyBlockSnapshot({
  scenario,
  updateSafetyConfig,
  selectedGunId = '',
  selectedFiringPointId = '',
  primaryCharge = '',
  primaryRangeKContext = null,
  preferPrimaryCharge = false,
  fallbackToFirst = false,
  persistFormationCharge = true,
  shouldPersistExecution = null,
}) {
  const runtime = getSafetyTRuntime({
    scenario,
    selectedGunId,
    selectedFiringPointId,
    primaryCharge,
    primaryRangeKContext,
    preferPrimaryCharge,
    fallbackToFirst,
  });
  const {
    gun,
    diagram,
    activeSafetyPointKey,
    formationCharge,
    corridorFireLineRows,
    rangeKContext,
    currentBlockSignature,
  } = runtime;

  if (!runtime.canExecuteBlock) {
    throw new Error('เลือก Firing Point, CHG และสร้าง Safety Corridor ให้ครบก่อน');
  }
  if (persistFormationCharge && !updateSafetyConfig) {
    throw new Error('ไม่พบ updateSafetyConfig สำหรับบันทึก Safety');
  }

  const listResponse = await api.get('/firing-tables', { params: { charge: formationCharge } });
  const summaries = listResponse.data || [];
  const fMeta = summaries.find(item => item.tableType === 'F');
  if (!fMeta) throw new Error(`ไม่พบ Table F สำหรับ ${formationCharge}`);

  const fResponse = await api.get(`/firing-tables/${fMeta.id}`);
  const tableFRows = Array.isArray(fResponse.data?.data) ? fResponse.data.data : [];
  if (!tableFRows.length) throw new Error(`Table F สำหรับ ${formationCharge} ไม่มีข้อมูล`);

  const filledRows = buildSafetyBlockRows({
    rows: corridorFireLineRows,
    gun,
    charge: formationCharge,
    tableFRows,
    curve: '0',
    rangeKContext,
  });
  const executionModel = { rows: filledRows };
  const diagramDfPoints = buildSafetyDisplayModel({ diagram, gun, execution: executionModel }).diagramDfPoints;
  const safetyTBlocks = buildSafetyTLayout({
    rows: corridorFireLineRows,
    execution: { ...executionModel, diagramDfPoints },
    gun,
    displayModel: { diagramDfPoints },
  });
  const nextExecution = {
    gunId: selectedGunId || gun?.id || '',
    firingPointId: activeSafetyPointKey,
    charge: formationCharge,
    weaponType: fMeta.weaponType || fResponse.data?.weaponType || '',
    curve: '0',
    executedAt: new Date().toISOString(),
    signature: currentBlockSignature,
    rows: filledRows,
    diagramDfPoints,
    safetyTBlocks,
  };
  const savedExecution = await persistSafetyBlockExecutionQueued(
    scenario?.id,
    nextExecution,
    shouldPersistExecution,
  );
  if (!savedExecution) {
    return { ...runtime, execution: null, safetyConfig: scenario?.safetyConfig || null, aborted: true };
  }
  if (!persistFormationCharge) {
    return { ...runtime, execution: savedExecution, safetyConfig: scenario?.safetyConfig || null };
  }
  const nextByPoint = {
    ...(scenario?.safetyConfig?.formationChargeByPoint || {}),
    [activeSafetyPointKey]: formationCharge,
  };
  const nextConfig = {
    ...withoutTraverseData(scenario?.safetyConfig),
    formationCharge,
    formationChargeByPoint: nextByPoint,
  };
  const savedConfig = await updateSafetyConfig(nextConfig, { silent: false });
  return { ...runtime, execution: savedExecution, safetyConfig: savedConfig || nextConfig };
}

function SafetyTCell({ children, className = '', style = undefined }) {
  return (
    <div
      className={`absolute box-border flex min-w-0 items-center justify-center border border-lime-200/55 bg-[#071207] px-1 text-center font-numeric text-micro font-bold leading-none shadow-[inset_0_0_0_1px_rgba(190,242,100,0.12)] ${className}`}
      style={style}
    >
      <span className="whitespace-nowrap">{children ?? '—'}</span>
    </div>
  );
}

function SafetyTPanel({ rows, execution, stale, gun, charge = '', displayModel = null, fireSolution = null, showHeader = true, showMetadata = true, compact = false, verdictContext = null }) {
  const diagramRegionRef = useRef(null);
  const measurementRef = useRef(null);
  const [diagramViewportWidth, setDiagramViewportWidth] = useState(0);
  const [contentMeasurements, setContentMeasurements] = useState({ values: [], labels: [] });
  const layout = useMemo(
    () => (!execution ? emptySafetyTLayout() : buildSafetyTLayout({ rows, execution, gun, displayModel })),
    [rows, execution, gun, displayModel]
  );
  const dfCells = layout.dfCells || [];
  const blocks = layout.blocks || { maxQe: [], minQe: [], minTi: [] };
  const fireVerdict = useMemo(
    () => buildSafetyTFireVerdict(layout, fireSolution, stale, execution?.charge || charge, verdictContext || {}),
    [charge, execution?.charge, fireSolution, layout, stale, verdictContext]
  );
  const emptyText = !execution || stale
    ? 'Execute Safety Block'
    : 'No Safety T Data';
  const valueTexts = useMemo(() => [
    ...blocks.maxQe.map(block => displayCell(block.value)),
    ...dfCells.map(cell => fmtLimit(cell.df)),
    ...blocks.minQe.map(block => displayCell(block.value)),
    ...blocks.minTi.map(block => block.value == null ? '—' : formatFixed(block.value, 1)),
  ], [blocks, dfCells]);
  const rowLabels = ['MAX QE', 'DF', 'MIN QE', 'MIN TI'];

  useLayoutEffect(() => {
    let active = true;
    const measureContent = () => {
      const root = measurementRef.current;
      if (!root) return;
      const values = [...root.querySelectorAll('[data-safety-t-measure="value"]')]
        .map(node => Math.ceil(node.getBoundingClientRect().width));
      const labels = [...root.querySelectorAll('[data-safety-t-measure="label"]')]
        .map(node => Math.ceil(node.getBoundingClientRect().width));
      setContentMeasurements(current => (
        current.values.length === values.length
        && current.labels.length === labels.length
        && current.values.every((width, index) => width === values[index])
        && current.labels.every((width, index) => width === labels[index])
          ? current
          : { values, labels }
      ));
    };

    measureContent();
    window.addEventListener('resize', measureContent);
    document.fonts?.ready?.then(() => {
      if (active) measureContent();
    });
    return () => {
      active = false;
      window.removeEventListener('resize', measureContent);
    };
  }, [valueTexts]);

  const valueWidthByText = useMemo(() => {
    const widths = new Map();
    valueTexts.forEach((value, index) => {
      widths.set(value, Math.max(widths.get(value) || 0, contentMeasurements.values[index] || 0));
    });
    return widths;
  }, [contentMeasurements.values, valueTexts]);
  const cellWidth = Math.max(1, ...contentMeasurements.values);
  const cellHeight = compact ? 16 : 28;
  const rowGap = 0;
  const labelWidth = Math.max(1, ...contentMeasurements.labels);
  const rowTop = row => row * (cellHeight + rowGap);
  const dataWidth = dfCells.length * cellWidth;
  const canvasWidth = dataWidth + labelWidth + 10;
  const canvasHeight = (cellHeight * 4) + (rowGap * 3);
  const compactScale = compact && diagramViewportWidth > 0
    ? Math.min(1, Math.max(0, diagramViewportWidth - 8) / Math.max(canvasWidth, 1))
    : 1;
  const dfCenterX = index => (index * cellWidth) + (cellWidth / 2);
  const dfCellStyle = (index, row) => ({
    left: `${index * cellWidth}px`,
    top: `${rowTop(row)}px`,
    width: `${cellWidth}px`,
    height: `${cellHeight}px`,
  });
  const blockStyle = (startIndex, endIndex, row, valueText) => {
    const start = dfCenterX(Math.min(startIndex, endIndex));
    const end = dfCenterX(Math.max(startIndex, endIndex));
    if (Math.abs(end - start) <= 1e-7) {
      const width = Math.max(cellWidth * 0.7, valueWidthByText.get(valueText) || 0);
      return {
        left: `${start - (width / 2)}px`,
        top: `${rowTop(row)}px`,
        width: `${width}px`,
        height: `${cellHeight}px`,
      };
    }
    return {
      left: `${start}px`,
      top: `${rowTop(row)}px`,
      width: `${end - start}px`,
      height: `${cellHeight}px`,
    };
  };
  const labelStyle = row => ({
    left: `${dataWidth + 10}px`,
    top: `${rowTop(row)}px`,
    width: `${labelWidth}px`,
    height: `${cellHeight}px`,
  });
  const leftLimit = dfCells[0]?.df ?? null;
  const rightLimit = dfCells[dfCells.length - 1]?.df ?? null;
  const locationLabel = gun?.firingPointName || formatFiringUnitName(gun, '—');
  const gridLabel = `${gun?.easting ?? '—'} ${gun?.northing ?? '—'}`;
  const altLabel = gun?.altitude ?? '—';
  const chargeLabel = charge || execution?.charge || '—';
  const aolLabel = gun?.azimuthOfLay ?? '—';

  useEffect(() => {
    if (!compact || !diagramRegionRef.current) {
      setDiagramViewportWidth(0);
      return undefined;
    }

    const region = diagramRegionRef.current;
    const updateWidth = () => {
      const nextWidth = Math.floor(region.getBoundingClientRect().width);
      setDiagramViewportWidth(current => current === nextWidth ? current : nextWidth);
    };
    updateWidth();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateWidth);
      return () => window.removeEventListener('resize', updateWidth);
    }

    const observer = new ResizeObserver(updateWidth);
    observer.observe(region);
    return () => observer.disconnect();
  }, [compact]);

  return (
    <div className={`safety-t-panel-content flex h-full min-h-0 flex-col overflow-hidden bg-black/5 ${compact ? 'is-compact' : ''}`}>
      <div
        ref={measurementRef}
        aria-hidden="true"
        className="pointer-events-none fixed left-[-10000px] top-0 whitespace-nowrap"
        style={{ visibility: 'hidden' }}
      >
        {valueTexts.map((value, index) => (
          <span
            key={`value-${index}`}
            data-safety-t-measure="value"
            className="box-border inline-flex w-max items-center justify-center border px-1 font-numeric text-micro font-bold leading-none"
          >
            {value}
          </span>
        ))}
        {rowLabels.map(label => (
          <span
            key={`label-${label}`}
            data-safety-t-measure="label"
            className="inline-flex w-max font-numeric text-label font-bold uppercase tracking-wider"
          >
            {label}
          </span>
        ))}
      </div>
      {showHeader && (
        <div className={`${PANEL_HDR} flex items-center justify-between gap-2`}>
          <span>Safety T</span>
          {stale ? <span className="text-micro text-fdc-yellow-text">STALE</span> : null}
        </div>
      )}
      {showMetadata && (
        <div className="shrink-0 overflow-x-auto border-b border-gray-800/70 px-2 py-1.5 text-center">
          <div className="inline-flex min-w-max items-center justify-center gap-2 whitespace-nowrap font-numeric text-label font-bold uppercase tracking-wider">
            <span className="text-fdc-lime">{locationLabel}</span>
            <span className="text-fdc-yellow-text">{gridLabel}</span>
            <span className="text-fdc-muted">Alt :</span>
            <span className="text-fdc-yellow-text">{altLabel}</span>
            <span className="text-fdc-muted">CHG</span>
            <span className="text-fdc-yellow-text">{chargeLabel}</span>
            <span className="text-fdc-muted">AOL :</span>
            <span className="text-fdc-yellow-text">{aolLabel}</span>
          </div>
        </div>
      )}
      <div ref={diagramRegionRef} className={`safety-t-diagram-region flex min-h-0 flex-1 items-center justify-center ${compact ? 'overflow-hidden p-1' : 'overflow-auto p-2'}`}>
        {!dfCells.length ? (
          <div className="flex h-full min-h-[96px] items-center justify-center px-3 text-center font-numeric text-label font-bold uppercase tracking-widest text-fdc-muted/55">
            {emptyText}
          </div>
        ) : (
          <div className="relative max-w-none" style={{ width: `${canvasWidth}px`, minWidth: `${canvasWidth}px`, height: `${canvasHeight}px`, transform: compactScale < 1 ? `scale(${compactScale})` : undefined, transformOrigin: 'center' }}>
            {blocks.maxQe.map(block => (
              <SafetyTCell
                key={`max-${block.key}`}
                className={`text-fdc-yellow-text ${fireVerdict.safe.maxQeKeys.has(block.key) ? 'safety-t-fire-highlight' : ''} ${fireVerdict.unsafe.maxQeKeys.has(block.key) ? 'safety-t-fire-unsafe' : ''}`}
                style={blockStyle(block.startIndex, block.endIndex, 0, displayCell(block.value))}
              >
                {displayCell(block.value)}
              </SafetyTCell>
            ))}
            <div className="absolute flex items-center whitespace-nowrap font-numeric text-micro font-bold uppercase tracking-wider text-fdc-yellow-text drop-shadow-[0_0_5px_var(--fdc-yellow-glow)]" style={labelStyle(0)}>MAX QE</div>

            {dfCells.map((cell, index) => (
              <SafetyTCell
                key={`df-${cell.key}`}
                className={`text-blue-100 ${fireVerdict.safe.dfIndices.has(index) ? 'safety-t-fire-highlight' : ''} ${fireVerdict.unsafe.dfIndices.has(index) ? 'safety-t-fire-unsafe' : ''}`}
                style={dfCellStyle(index, 1)}
              >
                {fmtLimit(cell.df)}
              </SafetyTCell>
            ))}
            <div className="absolute flex items-center whitespace-nowrap font-numeric text-micro font-bold uppercase tracking-wider text-blue-100 drop-shadow-[0_0_5px_rgba(147,197,253,0.55)]" style={labelStyle(1)}>DF</div>

            {blocks.minQe.map(block => (
              <SafetyTCell
                key={`minqe-${block.key}`}
                className={`text-fdc-lime ${fireVerdict.safe.minQeKeys.has(block.key) ? 'safety-t-fire-highlight' : ''} ${fireVerdict.unsafe.minQeKeys.has(block.key) ? 'safety-t-fire-unsafe' : ''}`}
                style={blockStyle(block.startIndex, block.endIndex, 2, displayCell(block.value))}
              >
                {displayCell(block.value)}
              </SafetyTCell>
            ))}
            <div className="absolute flex items-center whitespace-nowrap font-numeric text-micro font-bold uppercase tracking-wider text-fdc-lime drop-shadow-[0_0_5px_rgba(163,230,53,0.55)]" style={labelStyle(2)}>MIN QE</div>

            {blocks.minTi.map(block => (
              <SafetyTCell key={`minti-${block.key}`} className="text-blue-100/90" style={blockStyle(block.startIndex, block.endIndex, 3, block.value == null ? '—' : formatFixed(block.value, 1))}>
                {block.value == null ? '—' : formatFixed(block.value, 1)}
              </SafetyTCell>
            ))}
            <div className="absolute flex items-center whitespace-nowrap font-numeric text-micro font-bold uppercase tracking-wider text-cyan-200 drop-shadow-[0_0_5px_rgba(125,211,252,0.55)]" style={labelStyle(3)}>MIN TI</div>
          </div>
        )}
      </div>
      {fireVerdict.status !== 'none' && fireVerdict.reason ? (
        <div className={`shrink-0 border-t px-2 py-1 text-center font-numeric text-micro font-bold uppercase tracking-widest ${
          fireVerdict.status === 'safe'
            ? 'border-lime-400/35 bg-lime-950/20 text-fdc-lime'
            : fireVerdict.status === 'verifying'
              ? 'border-fdc-yellow-border bg-fdc-yellow-accent text-fdc-on-yellow'
              : 'border-red-500/35 bg-red-950/20 text-red-300'
        }`}>
          {fireVerdict.status === 'safe'
            ? 'SAFE · IN SAFETY BOX'
            : fireVerdict.status === 'verifying'
              ? 'VERIFYING · RECALCULATING SAFETY'
              : fireVerdict.status === 'unsafe'
                ? `UNSAFE · ${fireVerdict.reason}`
                : fireVerdict.reason}
        </div>
      ) : null}
      <div className={`safety-t-limit-footer shrink-0 border-t border-gray-800/70 ${compact ? 'px-1 py-1' : 'px-2 py-1.5'}`}>
        <div className={`grid grid-cols-2 ${compact ? 'gap-1 text-micro' : 'gap-2 text-label'} font-numeric font-bold uppercase tracking-wider`}>
          <div className={`flex min-w-0 items-center justify-center ${compact ? 'gap-1 px-1 py-0.5' : 'gap-2 px-2 py-1'} border border-lime-300/35 bg-lime-950/20 text-fdc-lime`}>
            <span className="shrink-0 whitespace-nowrap text-fdc-muted">Left Limit</span>
            <strong className="shrink-0 whitespace-nowrap text-blue-100">{fmtLimit(leftLimit)}</strong>
          </div>
          <div className={`flex min-w-0 items-center justify-center ${compact ? 'gap-1 px-1 py-0.5' : 'gap-2 px-2 py-1'} border border-cyan-300/35 bg-cyan-950/20 text-cyan-200`}>
            <span className="shrink-0 whitespace-nowrap text-fdc-muted">Right Limit</span>
            <strong className="shrink-0 whitespace-nowrap text-blue-100">{fmtLimit(rightLimit)}</strong>
          </div>
        </div>
      </div>
    </div>
  );
}

export function SafetyTPreview({
  scenario,
  selectedGunId = '',
  selectedFiringPointId = '',
  primaryCharge = '',
  primaryRangeKContext = null,
  preferPrimaryCharge = false,
  fireSolution = null,
  showMetadata = true,
  compact = false,
  blockExecutionOverride = null,
}) {
  const runtime = useMemo(
    () => getSafetyTRuntime({
      scenario,
      selectedGunId,
      selectedFiringPointId,
      primaryCharge,
      primaryRangeKContext,
      preferPrimaryCharge,
      fallbackToFirst: true,
      blockExecutionOverride,
    }),
    [blockExecutionOverride, preferPrimaryCharge, primaryCharge, primaryRangeKContext, scenario, selectedFiringPointId, selectedGunId]
  );
  const verdictContext = useMemo(() => ({
    invalidGtl: !!runtime.gtlInvalid,
    noSafetyBox: !runtime.gtlInvalid && !runtime.diagram,
    verifying: !runtime.gtlInvalid && runtime.canExecuteBlock && (!runtime.activeBlockExecution || runtime.activeBlockExecutionStale),
  }), [runtime]);

  return (
    <SafetyTPanel
      rows={runtime.corridorFireLineRows}
      execution={runtime.activeBlockExecution}
      stale={runtime.activeBlockExecutionStale}
      gun={runtime.gun}
      charge={runtime.formationCharge}
      displayModel={runtime.safetyDisplayModel}
      fireSolution={fireSolution}
      verdictContext={verdictContext}
      showHeader={false}
      showMetadata={showMetadata}
      compact={compact}
    />
  );
}

// ── Main Panel ────────────────────────────────────────────────────────────────
export default function SafetyPanel({
  selectedGunId,
  selectedFiringPointId = '',
  primaryCharge = '',
  primaryRangeKContext = null,
  preferPrimaryCharge = false,
  fireSolution = null,
  showFormationHeader = true,
}) {
  const { scenario, updateSafetyConfig, loadScenario } = useScenario();

  const firingUnits = scenario?.firingUnits || [];
  const firingPoints = scenario?.firingPoints || [];

  const [corners, setCorners] = useState(() => {
    const saved = scenario?.safetyConfig?.corners;
    return Array.isArray(saved) ? saved.slice(0, 4) : [];
  });
  const [diagram, setDiagram] = useState(
    () => {
      const saved = scenario?.safetyConfig?.diagram;
      return isCurrentSafetyDiagram(saved) ? saved : null;
    }
  );
  const [showCorridorDetail, setShowCorridorDetail] = useState(false);
  const [executingBlock, setExecutingBlock] = useState(false);
  const [blockExecuteStatus, setBlockExecuteStatus] = useState({ tone: 'idle', message: '' });
  const [localBlockExecution, setLocalBlockExecution] = useState(null);
  const [localGtlSourceByPoint, setLocalGtlSourceByPoint] = useState({});
  const [manualGtlDraft, setManualGtlDraft] = useState('');
  const autoExecuteAttemptKeyRef = useRef('');
  const autoExecuteFailedKeyRef = useRef('');
  const blockExecutionContextRef = useRef('');
  const blockExecutionMountedRef = useRef(false);

  useEffect(() => {
    blockExecutionMountedRef.current = true;
    return () => {
      blockExecutionMountedRef.current = false;
      blockExecutionContextRef.current = '';
    };
  }, []);

  // Hydrate corners from saved config when scenario loads
  useEffect(() => {
    const saved = scenario?.safetyConfig?.corners;
    if (Array.isArray(saved) && saved.length > 0 && corners.length === 0) {
      setCorners(saved.slice(0, 4));
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scenario?.safetyConfig?.corners]);

  useEffect(() => {
    const saved = scenario?.safetyConfig?.diagram;
    if (isCurrentSafetyDiagram(saved) && !diagram) setDiagram(saved);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scenario?.safetyConfig?.diagram]);

  const gun = useMemo(
    () => resolveSafetyGun({ firingUnits, firingPoints }, selectedGunId, selectedFiringPointId),
    [firingUnits, firingPoints, selectedGunId, selectedFiringPointId]
  );

  const activeSafetyPointKey = gun?.firingPointId || selectedFiringPointId || (selectedGunId ? `unit:${selectedGunId}` : '');
  const formationChargeByPoint = scenario?.safetyConfig?.formationChargeByPoint || {};
  const savedFormationCharge = (activeSafetyPointKey && formationChargeByPoint[activeSafetyPointKey])
    || scenario?.safetyConfig?.formationCharge
    || '';
  const formationCharge = preferPrimaryCharge
    ? (primaryCharge || savedFormationCharge)
    : (savedFormationCharge || primaryCharge || '');
  const safetyConfigForGtl = useMemo(() => {
    const base = scenario?.safetyConfig || {};
    const override = activeSafetyPointKey ? localGtlSourceByPoint[activeSafetyPointKey] : null;
    if (!override) return base;
    return {
      ...base,
      gtlModeByPoint: {
        ...(base.gtlModeByPoint || {}),
        [activeSafetyPointKey]: override.mode,
      },
      manualGtlAolByPoint: {
        ...(base.manualGtlAolByPoint || {}),
        ...(override.manualAol != null ? { [activeSafetyPointKey]: override.manualAol } : {}),
      },
    };
  }, [activeSafetyPointKey, localGtlSourceByPoint, scenario?.safetyConfig]);
  const gtlAolResolution = useMemo(
    () => (corners.length >= 4 ? resolveSafetyPointAol(gun, corners, safetyConfigForGtl) : {
      mode: 'auto',
      autoAol: null,
      manualAol: null,
      activeAol: null,
      invalidReason: '',
    }),
    [corners, gun, safetyConfigForGtl]
  );
  const gtlMode = gtlAolResolution.mode;
  const activeGtlAol = gtlAolResolution.activeAol;
  const gtlInvalidReason = corners.length >= 4 && activeGtlAol == null ? gtlAolResolution.invalidReason || 'INVALID GTL' : '';
  const effectiveGun = useMemo(() => {
    if (!gun) return gun;
    if (corners.length < 4) return gun;
    return { ...gun, azimuthOfLay: activeGtlAol ?? null };
  }, [gun, activeGtlAol, corners.length]);

  const gtlAzMils = useMemo(() => {
    if (activeGtlAol != null) return activeGtlAol;
    if (corners.length >= 4) return null;
    return diagram?.gtlAzMils ?? null;
  }, [diagram?.gtlAzMils, activeGtlAol, corners.length]);

  useEffect(() => {
    const draftSource = gtlAolResolution.manualAol ?? activeGtlAol ?? gun?.azimuthOfLay ?? '';
    setManualGtlDraft(draftSource === '' || draftSource == null ? '' : fmtLimit(draftSource));
  }, [activeSafetyPointKey, gtlMode, gtlAolResolution.manualAol, activeGtlAol, gun?.azimuthOfLay]);

  const safetyGtlLine = useMemo(() => {
    if (effectiveGun?.easting == null || effectiveGun?.northing == null || corners.length < 4 || activeGtlAol == null) return null;
    return computeSafetyGtlLine(effectiveGun.easting, effectiveGun.northing, corners, activeGtlAol);
  }, [activeGtlAol, effectiveGun?.easting, effectiveGun?.northing, corners]);

  const corridorFireLineRows = useMemo(
    () => buildCorridorFireLineRows(diagram, effectiveGun),
    [diagram, effectiveGun]
  );

  const rangeKContext = useMemo(
    () => resolveSafetyRangeK({
      primaryRangeKContext,
    }),
    [primaryRangeKContext]
  );

  const currentBlockSignature = useMemo(() => makeSafetyBlockSignature({
    rows: corridorFireLineRows,
    charge: formationCharge,
    gun: effectiveGun,
    corners,
    diagram,
    rangeKContext,
  }), [corridorFireLineRows, formationCharge, effectiveGun, corners, diagram, rangeKContext]);
  const blockExecutionContextKey = [
    scenario?.id || '',
    selectedGunId || effectiveGun?.id || '',
    activeSafetyPointKey || '',
    formationCharge || '',
    currentBlockSignature || '',
  ].join('|');
  blockExecutionContextRef.current = blockExecutionContextKey;

  const scenarioBlockExecution = useMemo(
    () => getSafetyBlockExecution(scenario, activeSafetyPointKey, formationCharge),
    [scenario, activeSafetyPointKey, formationCharge]
  );
  const localBlockExecutionMatches = !!(
    localBlockExecution
    && String(localBlockExecution.firingPointId || '') === String(activeSafetyPointKey || '')
    && String(localBlockExecution.charge || '') === String(formationCharge || '')
  );
  const activeBlockExecution = localBlockExecutionMatches ? localBlockExecution : scenarioBlockExecution;
  const activeBlockSignatureVersion = safetyBlockSignatureVersion(activeBlockExecution?.signature);
  const activeBlockExecutionStale = !!(
    activeBlockExecution
    && activeBlockExecution.signature !== currentBlockSignature
    && !(
      activeBlockSignatureVersion == null
      && rangeKContext?.fallback
      && legacyExecutionMatchesCurrentRows(activeBlockExecution, corridorFireLineRows, formationCharge, effectiveGun)
    )
  );
  const safetyDisplayModel = useMemo(
    () => buildSafetyDisplayModel({ diagram, gun: effectiveGun, execution: activeBlockExecution }),
    [diagram, effectiveGun, activeBlockExecution]
  );
  const canExecuteBlock = !!(
    activeSafetyPointKey
    && effectiveGun?.easting != null
    && effectiveGun?.northing != null
    && corners.length === 4
    && diagram
    && corridorFireLineRows.length > 0
    && formationCharge
    && !executingBlock
  );
  const shouldAutoExecuteBlock = !!(
    canExecuteBlock
    && (!activeBlockExecution || activeBlockExecutionStale)
  );
  const autoExecuteKey = shouldAutoExecuteBlock
    ? `${activeSafetyPointKey || ''}|${formationCharge || ''}|${currentBlockSignature || ''}`
    : '';
  const safetyTInvalidGtl = corners.length === 4 && (
    activeGtlAol == null || (activeGtlAol != null && !safetyGtlLine)
  );
  const safetyTVerifying = !safetyTInvalidGtl && corners.length === 4 && (
    executingBlock
    || shouldAutoExecuteBlock
    || activeBlockExecutionStale
    || (!!activeGtlAol && !!safetyGtlLine && !diagram)
  );
  const safetyTVerdictContext = useMemo(() => ({
    invalidGtl: safetyTInvalidGtl,
    noSafetyBox: !safetyTInvalidGtl && !safetyTVerifying && !diagram,
    verifying: safetyTVerifying,
  }), [diagram, safetyTInvalidGtl, safetyTVerifying]);

  const clearDiagram = () => {
    if (!diagram) return;
    setDiagram(null);
    prevSaveRef.current = null;
  };

  // Auto-save when 4 corners placed
  const saveTimer = useRef(null);
  const serverSafetyApplyRef = useRef(false);
  useEffect(() => () => { if (saveTimer.current) clearTimeout(saveTimer.current); }, []);
  useEffect(() => {
    const handleServerState = (event) => {
      const detail = event?.detail || {};
      const entityType = String(detail.entityType || '');
      if (String(detail.scenarioId || '') !== String(scenario?.id || '')) return;
      if (entityType && !entityType.includes('scenario')) return;
      serverSafetyApplyRef.current = true;
      if (saveTimer.current) {
        clearTimeout(saveTimer.current);
        saveTimer.current = null;
      }
    };
    window.addEventListener('fdc:server-state-applied', handleServerState);
    return () => window.removeEventListener('fdc:server-state-applied', handleServerState);
  }, [scenario?.id]);
  const prevSaveRef = useRef(null);
  const prevFiringPointKeyRef = useRef(`${selectedGunId || ''}:${selectedFiringPointId || ''}`);

  useEffect(() => {
    if (corners.length < 4 || gun?.easting == null || gun?.northing == null || activeGtlAol != null || !diagram) return;
    setDiagram(null);
    const payload = {
      ...withoutTraverseData(scenario?.safetyConfig),
      corners,
      gunId: selectedGunId || '',
      firingPointId: gun?.firingPointId || selectedFiringPointId || '',
      diagram: null,
    };
    prevSaveRef.current = JSON.stringify(payload);
    updateSafetyConfig(payload);
  }, [activeGtlAol, corners, diagram, gun?.easting, gun?.northing, gun?.firingPointId, selectedGunId, selectedFiringPointId, scenario?.safetyConfig, updateSafetyConfig]);

  useEffect(() => {
    if (corners.length < 4 || activeGtlAol == null || safetyGtlLine || !diagram) return;
    setDiagram(null);
    setLocalBlockExecution(null);
    const payload = {
      ...withoutTraverseData(scenario?.safetyConfig),
      corners,
      gunId: selectedGunId || '',
      firingPointId: gun?.firingPointId || selectedFiringPointId || '',
      diagram: null,
    };
    prevSaveRef.current = JSON.stringify(payload);
    updateSafetyConfig(payload);
  }, [activeGtlAol, corners, diagram, gun?.firingPointId, safetyGtlLine, scenario?.safetyConfig, selectedFiringPointId, selectedGunId, updateSafetyConfig]);

  useEffect(() => {
    const prevKey = prevFiringPointKeyRef.current;
    const nextGunId = selectedGunId || '';
    const nextKey = `${nextGunId}:${selectedFiringPointId || ''}`;
    prevFiringPointKeyRef.current = nextKey;
    if (!nextGunId || prevKey === nextKey) return;

    if (gun?.easting == null || gun?.northing == null || corners.length < 4 || activeGtlAol == null) {
      if (diagram) {
        setDiagram(null);
        prevSaveRef.current = null;
      }
      return;
    }

    const gtlOverride = activeGtlAol;
    const result = computeSafetyDiagram(gun.easting, gun.northing, corners, SAFETY_BOX_COUNT, gtlOverride);
    setDiagram(result || null);
    const payload = {
      ...withoutTraverseData(scenario?.safetyConfig),
      corners,
      gunId: nextGunId,
      firingPointId: selectedFiringPointId || '',
      diagram: result || null,
    };
    prevSaveRef.current = JSON.stringify(payload);
    updateSafetyConfig(payload);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedGunId, selectedFiringPointId, gun?.easting, gun?.northing, activeGtlAol]);

  useEffect(() => {
    if (diagram || gun?.easting == null || gun?.northing == null || corners.length < 4 || activeGtlAol == null) return;
    const gtlOverride = activeGtlAol;
    const result = computeSafetyDiagram(gun.easting, gun.northing, corners, SAFETY_BOX_COUNT, gtlOverride);
    if (!result) return;
    setDiagram(result);
    const payload = {
      ...withoutTraverseData(scenario?.safetyConfig),
      corners,
      gunId: selectedGunId || '',
      firingPointId: selectedFiringPointId || '',
      diagram: result,
    };
    prevSaveRef.current = JSON.stringify(payload);
    updateSafetyConfig(payload);
  }, [diagram, gun?.easting, gun?.northing, activeGtlAol, corners, selectedGunId, selectedFiringPointId, scenario?.safetyConfig, updateSafetyConfig]);

  useEffect(() => {
    if (!diagram || gun?.easting == null || gun?.northing == null || corners.length < 4 || activeGtlAol == null) return;
    if (normalizeMils(diagram.gtlAzMils) === normalizeMils(activeGtlAol)) return;
    const result = computeSafetyDiagram(gun.easting, gun.northing, corners, SAFETY_BOX_COUNT, activeGtlAol);
    if (!result) return;
    setDiagram(result);
    const payload = {
      ...withoutTraverseData(scenario?.safetyConfig),
      corners,
      gunId: selectedGunId || '',
      firingPointId: gun?.firingPointId || selectedFiringPointId || '',
      diagram: result,
    };
    prevSaveRef.current = JSON.stringify(payload);
    updateSafetyConfig(payload);
  }, [diagram, gun?.easting, gun?.northing, gun?.firingPointId, activeGtlAol, corners, selectedGunId, selectedFiringPointId, scenario?.safetyConfig, updateSafetyConfig]);

  useEffect(() => {
    if (corners.length !== 4) return;
    if (!diagram && gun?.easting && gun?.northing) return;
    const payload = {
      ...withoutTraverseData(scenario?.safetyConfig),
      corners,
      gunId: selectedGunId || '',
      firingPointId: selectedFiringPointId || '',
      diagram,
    };
    const s = JSON.stringify(payload);
    if (s === prevSaveRef.current) return;
    if (serverSafetyApplyRef.current) {
      serverSafetyApplyRef.current = false;
      prevSaveRef.current = s;
      return;
    }
    prevSaveRef.current = s;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => updateSafetyConfig(payload), 800);
  }, [corners, selectedGunId, selectedFiringPointId, diagram, gun?.easting, gun?.northing, scenario?.safetyConfig, updateSafetyConfig]);

  const handleCornerClick = (easting, northing) => {
    clearDiagram();
    setCorners(prev => {
      if (prev.length >= 4) return prev;
      const n = prev.length + 1;
      return [...prev, { easting: Math.round(easting), northing: Math.round(northing), label: `C${n}` }];
    });
  };

  const handleCornerChange = (index, updated) => {
    clearDiagram();
    setCorners(prev => {
      const next = [...prev];
      // Extend array if needed
      while (next.length <= index) next.push(null);
      next[index] = { ...updated, label: `C${index + 1}` };
      // Filter nulls only from the end
      return next.filter((c, i) => c !== null || i < index);
    });
  };

  const handleReset = () => {
    setCorners([]);
    setDiagram(null);
    prevSaveRef.current = null;
    const payload = { ...withoutTraverseData(scenario?.safetyConfig), corners: [], diagram: null };
    updateSafetyConfig(payload);
  };

  const handleFormationChargeChange = (event) => {
    const value = event.target.value;
    const nextByPoint = {
      ...(scenario?.safetyConfig?.formationChargeByPoint || {}),
      ...(activeSafetyPointKey ? { [activeSafetyPointKey]: value } : {}),
    };
    updateSafetyConfig({
      ...withoutTraverseData(scenario?.safetyConfig),
      formationCharge: value,
      formationChargeByPoint: nextByPoint,
    });
  };

  const persistGtlSource = useCallback(async ({ mode, manualValue = null }) => {
    if (!activeSafetyPointKey || !effectiveGun) {
      toast.error('เลือก Firing Point ก่อน');
      return;
    }
    const nextMode = mode === 'manual' ? 'manual' : 'auto';
    const roundedManual = nextMode === 'manual' ? parseManualSafetyAol(manualValue) : null;
    if (nextMode === 'manual' && roundedManual == null) {
      toast.error('AOL manual ไม่ถูกต้อง');
      return;
    }
    const nextAol = nextMode === 'manual' ? roundedManual : gtlAolResolution.autoAol;
    if (nextAol == null) {
      toast.error('INVALID GTL');
      return;
    }

    const nextModeByPoint = {
      ...(scenario?.safetyConfig?.gtlModeByPoint || {}),
      [activeSafetyPointKey]: nextMode,
    };
    const nextManualByPoint = {
      ...(scenario?.safetyConfig?.manualGtlAolByPoint || {}),
    };
    if (nextMode === 'manual') {
      nextManualByPoint[activeSafetyPointKey] = roundedManual;
    }

    setLocalGtlSourceByPoint(prev => ({
      ...prev,
      [activeSafetyPointKey]: {
        mode: nextMode,
        manualAol: nextManualByPoint[activeSafetyPointKey] ?? null,
      },
    }));
    setManualGtlDraft(fmtLimit(nextAol));
    setDiagram(null);
    setLocalBlockExecution(null);
    prevSaveRef.current = null;
    autoExecuteAttemptKeyRef.current = '';
    autoExecuteFailedKeyRef.current = '';

    const nextConfig = {
      ...withoutTraverseData(scenario?.safetyConfig),
      corners,
      gunId: selectedGunId || '',
      firingPointId: effectiveGun?.firingPointId || selectedFiringPointId || '',
      diagram: null,
      gtlModeByPoint: nextModeByPoint,
      manualGtlAolByPoint: nextManualByPoint,
    };

    try {
      if (selectedGunId && effectiveGun?.firingPointId) {
        await api.put(`/firing-units/${selectedGunId}/active-firing-point`, {
          firingPointId: effectiveGun.firingPointId,
          azimuthOfLay: nextAol,
          deflection: effectiveGun.deflection ?? 4400,
        });
      }
      await updateSafetyConfig(nextConfig, { silent: false });
      setBlockExecuteStatus({ tone: 'pending', message: 'VERIFYING · RECALCULATING SAFETY' });
      toast.success(`AOL ${fmtLimit(nextAol)} · ${nextMode.toUpperCase()}`);
      loadScenario?.();
    } catch (error) {
      toast.error(error?.response?.data?.error || error?.message || 'บันทึก AOL/GTL ไม่สำเร็จ');
    }
  }, [
    activeSafetyPointKey,
    corners,
    effectiveGun,
    gtlAolResolution.autoAol,
    activeGtlAol,
    loadScenario,
    manualGtlDraft,
    scenario?.safetyConfig,
    selectedFiringPointId,
    selectedGunId,
    updateSafetyConfig,
  ]);

  const handleGtlModeChange = (mode) => {
    if (mode === 'manual') {
      const seed = parseManualSafetyAol(manualGtlDraft) ?? activeGtlAol ?? gtlAolResolution.autoAol ?? effectiveGun?.azimuthOfLay;
      persistGtlSource({ mode: 'manual', manualValue: seed });
      return;
    }
    persistGtlSource({ mode: 'auto' });
  };

  const commitManualGtlAol = () => {
    if (gtlMode !== 'manual') return;
    persistGtlSource({ mode: 'manual', manualValue: manualGtlDraft });
  };

  useEffect(() => {
    setBlockExecuteStatus({ tone: 'idle', message: '' });
  }, [activeSafetyPointKey, formationCharge, currentBlockSignature]);

  const executeSafetyBlock = useCallback(async ({ automatic = false } = {}) => {
    if (!canExecuteBlock) {
      const message = 'เลือก Firing Point, CHG และสร้าง Safety Corridor ให้ครบก่อน';
      setBlockExecuteStatus({ tone: 'error', message });
      if (!automatic) toast.error(message);
      return;
    }
    if (saveTimer.current) {
      clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }
    setExecutingBlock(true);
    setBlockExecuteStatus({
      tone: 'pending',
      message: automatic ? 'Auto executing...' : 'Executing...',
    });
    const requestedContextKey = blockExecutionContextKey;
    try {
      const listResponse = await api.get('/firing-tables', { params: { charge: formationCharge } });
      const summaries = listResponse.data || [];
      const fMeta = summaries.find(item => item.tableType === 'F');
      if (!fMeta) {
        throw new Error(`ไม่พบ Table F สำหรับ ${formationCharge}`);
      }
      const fResponse = await api.get(`/firing-tables/${fMeta.id}`);
      const tableFRows = Array.isArray(fResponse.data?.data) ? fResponse.data.data : [];
      if (!tableFRows.length) {
        throw new Error(`Table F สำหรับ ${formationCharge} ไม่มีข้อมูล`);
      }
      const filledRows = buildSafetyBlockRows({
        rows: corridorFireLineRows,
        gun: effectiveGun,
        charge: formationCharge,
        tableFRows,
        curve: '0',
        rangeKContext,
      });
      const executionModel = { rows: filledRows };
      const diagramDfPoints = buildSafetyDisplayModel({ diagram, gun: effectiveGun, execution: executionModel }).diagramDfPoints;
      const safetyTBlocks = buildSafetyTLayout({
        rows: corridorFireLineRows,
        execution: { ...executionModel, diagramDfPoints },
        gun: effectiveGun,
        displayModel: { diagramDfPoints },
      });
      const nextExecution = {
        gunId: selectedGunId || effectiveGun?.id || '',
        firingPointId: activeSafetyPointKey,
        charge: formationCharge,
        weaponType: fMeta.weaponType || fResponse.data?.weaponType || '',
        curve: '0',
        executedAt: new Date().toISOString(),
        signature: currentBlockSignature,
        rows: filledRows,
        diagramDfPoints,
        safetyTBlocks,
      };
      const savedExecution = await persistSafetyBlockExecutionQueued(
        scenario?.id,
        nextExecution,
        () => (
          blockExecutionMountedRef.current
          && blockExecutionContextRef.current === requestedContextKey
        ),
      );
      if (
        !savedExecution
        || !blockExecutionMountedRef.current
        || blockExecutionContextRef.current !== requestedContextKey
      ) {
        if (!blockExecutionMountedRef.current) return;
        setBlockExecuteStatus({ tone: 'idle', message: '' });
        return;
      }
      const nextByPoint = {
        ...(scenario?.safetyConfig?.formationChargeByPoint || {}),
        [activeSafetyPointKey]: formationCharge,
      };
      const nextConfig = {
        ...withoutTraverseData(scenario?.safetyConfig),
        corners,
        gunId: selectedGunId || '',
        firingPointId: selectedFiringPointId || '',
        diagram,
        formationCharge,
        formationChargeByPoint: nextByPoint,
      };
      prevSaveRef.current = JSON.stringify(nextConfig);
      await updateSafetyConfig(nextConfig, { silent: false });
      if (
        !blockExecutionMountedRef.current
        || blockExecutionContextRef.current !== requestedContextKey
      ) return;
      setLocalBlockExecution(savedExecution);
      autoExecuteFailedKeyRef.current = '';
      setBlockExecuteStatus({ tone: 'success', message: `Block saved · ${formationCharge || 'CHG —'}` });
      if (!automatic) toast.success('Safety Block executed');
    } catch (error) {
      if (!blockExecutionMountedRef.current) return;
      const message = error?.response?.data?.error || error?.message || 'คำนวณ Safety Block ไม่ได้';
      if (autoExecuteKey) autoExecuteFailedKeyRef.current = autoExecuteKey;
      setBlockExecuteStatus({
        tone: 'error',
        message: automatic ? `Auto execute failed: ${message}` : `Execute failed: ${message}`,
      });
      if (!automatic) toast.error(message);
    } finally {
      if (blockExecutionMountedRef.current) setExecutingBlock(false);
    }
  }, [
    activeSafetyPointKey,
    autoExecuteKey,
    blockExecutionContextKey,
    canExecuteBlock,
    corners,
    corridorFireLineRows,
    currentBlockSignature,
    diagram,
    formationCharge,
    effectiveGun,
    rangeKContext,
    scenario?.id,
    scenario?.safetyConfig,
    selectedFiringPointId,
    selectedGunId,
    setLocalBlockExecution,
    updateSafetyConfig,
  ]);

  useEffect(() => {
    if (!autoExecuteKey) return;
    if (autoExecuteFailedKeyRef.current === autoExecuteKey) return;
    if (autoExecuteAttemptKeyRef.current === autoExecuteKey) return;
    autoExecuteAttemptKeyRef.current = autoExecuteKey;
    executeSafetyBlock({ automatic: true });
  }, [autoExecuteKey, executeSafetyBlock]);

  const handleExecuteBlock = () => {
    autoExecuteFailedKeyRef.current = '';
    autoExecuteAttemptKeyRef.current = '';
    executeSafetyBlock({ automatic: false });
  };

  const blockStatusMessage = executingBlock
    ? (blockExecuteStatus.message || 'Executing...')
    : (
      blockExecuteStatus.message
      || (activeBlockExecution
        ? (activeBlockExecutionStale ? 'Block stale · execute again' : `Block saved · ${activeBlockExecution.charge || 'CHG —'}`)
        : (canExecuteBlock ? 'Block pending · auto execute' : ''))
    );
  const blockStatusTone = executingBlock
    ? 'text-fdc-yellow-text'
    : (
      blockExecuteStatus.tone === 'error'
        ? 'text-red-300'
        : blockExecuteStatus.tone === 'success' || (activeBlockExecution && !activeBlockExecutionStale)
          ? 'text-fdc-lime/75'
          : 'text-fdc-yellow-text'
    );

  return (
    <div className="flex h-full flex-col overflow-hidden">

      <div className="grid flex-1 min-h-0 grid-cols-6 grid-rows-2 overflow-hidden">

        {/* ── TOP LEFT: information + chart ── */}
        <div className="col-span-3 row-start-1 flex min-w-0 flex-col overflow-hidden border-b border-r border-gray-800">
          {showFormationHeader ? (
            <div className={`${PANEL_HDR} flex items-center gap-2 overflow-x-auto whitespace-nowrap`}>
              {effectiveGun ? (
                <>
                  <span className="shrink-0">
                    <span className="text-fdc-muted">Location :</span>{' '}
                    <span className="text-fdc-lime">{effectiveGun.firingPointName || formatFiringUnitName(effectiveGun, '—')}</span>
                  </span>
                  <span className="shrink-0">
                    <span className="text-fdc-muted">Grid :</span>{' '}
                    <span className="text-fdc-yellow-text">{effectiveGun.easting ?? '—'} {effectiveGun.northing ?? '—'}</span>
                  </span>
                  <span className="shrink-0">
                    <span className="text-fdc-muted">Alt :</span>{' '}
                    <span className="text-fdc-yellow-text">{effectiveGun.altitude ?? '—'}</span>
                  </span>
                  <label htmlFor="safety-formation-charge" className="shrink-0 text-fdc-muted">
                    CHG :
                  </label>
                  <select
                    id="safety-formation-charge"
                    value={formationCharge}
                    onChange={handleFormationChargeChange}
                    className="h-6 min-w-[88px] shrink-0 border border-lime-300/30 bg-black/55 px-2 font-numeric text-label font-bold uppercase tracking-wide text-fdc-yellow-text outline-none focus:border-lime-300/70"
                  >
                    <option value="">—</option>
                    {CHARGES.map(charge => (
                      <option key={charge} value={charge}>{charge}</option>
                    ))}
                  </select>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="text-fdc-muted">AOL :</span>
                    {gtlMode === 'manual' ? (
                      <input
                        type="text"
                        inputMode="numeric"
                        value={manualGtlDraft}
                        onChange={event => setManualGtlDraft(event.target.value)}
                        onBlur={commitManualGtlAol}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') event.currentTarget.blur();
                        }}
                        className="h-6 w-16 border border-fdc-yellow-border bg-black/55 px-1.5 text-center font-numeric text-label font-bold text-fdc-yellow-text outline-none focus:border-fdc-yellow-border"
                      />
                    ) : (
                      <span className="font-numeric text-fdc-yellow-text">{effectiveGun.azimuthOfLay ?? '—'}</span>
                    )}
                    <button
                      type="button"
                      onClick={() => handleGtlModeChange('auto')}
                      className={`h-6 border px-2 font-numeric text-micro font-bold uppercase tracking-widest ${
                        gtlMode === 'auto'
                          ? 'border-lime-300/65 bg-lime-400/15 text-fdc-lime'
                          : 'border-gray-700 bg-black/40 text-fdc-muted hover:border-lime-300/45'
                      }`}
                    >
                      AUTO
                    </button>
                    <button
                      type="button"
                      onClick={() => handleGtlModeChange('manual')}
                      className={`h-6 border px-2 font-numeric text-micro font-bold uppercase tracking-widest ${
                        gtlMode === 'manual'
                          ? 'border-fdc-yellow-border bg-fdc-yellow-accent text-fdc-on-yellow'
                          : 'border-gray-700 bg-black/40 text-fdc-muted hover:border-fdc-yellow-border'
                      }`}
                    >
                      MANUAL
                    </button>
                  </div>
                  {gtlInvalidReason ? (
                    <span className="shrink-0 font-numeric text-red-300">{gtlInvalidReason}</span>
                  ) : null}
                </>
              ) : (
                <span className="text-fdc-muted/60">Select Firing Point from sidebar</span>
              )}
            </div>
          ) : null}
          <div className="grid flex-1 min-h-0 grid-cols-2 overflow-hidden divide-x divide-gray-800">
            <div className="flex min-w-0 flex-col overflow-hidden">
              <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
                <div className="space-y-1.5">
                  <div className={SEC_HDR}>Safety Zone</div>
                  <div className="grid grid-cols-[28px_1fr_1fr] gap-1.5" style={{ fontSize: 'var(--font-size-micro)' }}>
                    <span />
                    <span className="font-numeric text-fdc-muted uppercase tracking-widest text-center">E</span>
                    <span className="font-numeric text-fdc-muted uppercase tracking-widest text-center">N</span>
                  </div>
                  {[0, 1, 2, 3].map(i => (
                    <CornerRow key={i} index={i} corner={corners[i] || null} onChange={handleCornerChange} />
                  ))}
                </div>
              </div>
              <div className="shrink-0 space-y-2 border-t border-gray-800 px-3 py-2">
                <button
                  type="button"
                  onClick={handleExecuteBlock}
                  disabled={!canExecuteBlock}
                  className={`h-8 w-full border font-numeric text-label font-bold uppercase tracking-widest transition-colors ${
                    canExecuteBlock
                      ? 'border-lime-300/45 text-fdc-lime hover:border-lime-200 hover:bg-lime-300/10'
                      : 'cursor-not-allowed border-gray-700 text-gray-600'
                  }`}
                >
                  {executingBlock ? 'Executing...' : 'Execute'}
                </button>
                {blockStatusMessage ? (
                  <div className={`min-h-3 truncate font-numeric text-micro font-bold uppercase tracking-wider ${blockStatusTone}`}>
                    {blockStatusMessage}
                  </div>
                ) : null}
                <button
                  type="button"
                  onClick={handleReset}
                  disabled={corners.length === 0 && !diagram}
                  className={`h-8 w-full border font-numeric text-label font-bold uppercase tracking-widest transition-colors ${
                    corners.length > 0 || diagram
                      ? 'border-red-500/35 text-red-400/80 hover:border-red-500/65 hover:bg-red-500/10 hover:text-red-300'
                      : 'cursor-not-allowed border-gray-700 text-gray-600'
                  }`}
                >
                  Reset
                </button>
              </div>
            </div>

            <div className="flex min-w-0 flex-col overflow-hidden">
              <div className="flex-1 min-h-0 overflow-hidden">
                <FiringChart
                  safetyMode
                  safetyCorners={corners}
                  safetyGtlLine={safetyGtlLine}
                  onSafetyCornerClick={handleCornerClick}
                  safetyDiagram={diagram}
                />
              </div>
            </div>
          </div>
        </div>

        {/* ── BOTTOM LEFT: safety block spans left half + one third of lower-right ── */}
        <div className="col-span-4 row-start-2 flex min-w-0 flex-col overflow-hidden border-r border-b border-gray-800">
          <div className={PANEL_HDR}>Safety Block</div>
          <div className="min-w-0 flex-1 min-h-0 overflow-hidden">
            <SafetyCorridorBlockTable
              rows={corridorFireLineRows}
              execution={activeBlockExecution}
              stale={activeBlockExecutionStale}
              gun={effectiveGun}
              displayModel={safetyDisplayModel}
            />
          </div>
        </div>

        {/* ── TOP RIGHT: straightened corridor diagram ── */}
        <div className="relative col-span-3 col-start-4 row-start-1 min-w-0 overflow-hidden border-b border-gray-800">
          <SafetyCorridorDiagram
            diagram={diagram}
            gun={effectiveGun}
            execution={activeBlockExecution}
            displayModel={safetyDisplayModel}
          />
          <button
            type="button"
            onClick={() => setShowCorridorDetail(true)}
            disabled={corridorFireLineRows.length === 0}
            className={`absolute bottom-2 right-2 z-10 h-7 border px-3 font-numeric text-micro font-bold uppercase tracking-widest transition-colors ${
              corridorFireLineRows.length > 0
                ? 'border-blue-300/45 bg-black/65 text-blue-200 hover:border-blue-200 hover:bg-blue-400/10'
                : 'cursor-not-allowed border-gray-700 bg-black/35 text-gray-600'
            }`}
          >
            Detail
          </button>
        </div>

        {/* ── BOTTOM RIGHT: safety t ── */}
        <div className="col-span-2 col-start-5 row-start-2 min-w-0 overflow-hidden border-b border-gray-800 bg-black/5">
          <SafetyTPanel
            rows={corridorFireLineRows}
            execution={activeBlockExecution}
            stale={activeBlockExecutionStale}
            gun={effectiveGun}
            charge={formationCharge}
            displayModel={safetyDisplayModel}
            fireSolution={fireSolution}
            verdictContext={safetyTVerdictContext}
          />
        </div>

      </div>
      <Modal
        open={showCorridorDetail}
        onClose={() => setShowCorridorDetail(false)}
        title="CORRIDOR RANGE LINES"
        variant="hud-center"
        panelClassName="max-w-4xl"
      >
        <div className="p-4">
          <CorridorRangeLinesTable rows={corridorFireLineRows} />
        </div>
      </Modal>
    </div>
  );
}
