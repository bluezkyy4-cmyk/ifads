import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { useScenario } from '../../context/ScenarioContext';
import api from '../../utils/api';
import {
  buildCorrectionIdentity,
  getConcurrentRecordDisplayName,
  getConcurrentRecordDisplayParts,
  getCorrectionDisplayName,
  getCorrectionIdentity,
  filterRegistrationCorrectionsForUnit,
} from '../../utils/correctionIdentity';
import { formatDtgStamp } from '../../utils/dtg';
import { isLegacyBadMetTemperatureEvidence, normalizeMetTemperature } from '../../utils/metTemperature';
import { expressRange10m, formatFiringUnitName, formatFuzeLabel, formatProjectileLabel, formatScenarioGridCoord, formatWarningOrderAbbr, missionDisplayName, pol, rec } from '../../utils/military';
import { resolvePlotToTarget } from '../../utils/specialCorrectionPlotting';
import {
  buildSpecialCorrectionContextQuery,
  resolveSelectedSpecialCorrectionContext,
} from '../../utils/specialCorrectionContext';
import { computeDirectSpecialCorrectionDeflection } from '../../utils/specialCorrectionFireData';
import Modal from '../common/Modal';
import DtgText from '../common/DtgText';
import DA4200Sheet, { buildDa4200MetVeEvidence } from '../MetCorrection/DA4200Sheet';
import M17Board from './M17Board';
import {
  buildSpecialCorrectionSummaryFromDedicatedBatch,
  buildSpecialCorrectionSummaryFromBatch,
  getLatestSpecialCorrectionBatch,
  isSpecialFiringPointStale,
  normalizeSpecialMode,
  specialCorrectionPolicyMatchesBatch,
  specialCorrectionSourceKey,
} from './savedBatch';

const DEFAULT_MET_LINE = '03';
const SPECIAL_CORRECTION_SOURCE_NONE = 'none';
const SPECIAL_CORRECTION_SOURCE_REGISTRATION = 'registration';
const SPECIAL_CORRECTION_SOURCE_MET = 'met';
const SPECIAL_CORRECTION_MET_VE = 'metVE';
const SPECIAL_CORRECTION_SUBSEQUENT = 'subsequent';

function sourceKeyPart(sourceKey, index) {
  const parts = String(sourceKey || '').split(':');
  return parts[index] || '';
}

function dedicatedBatchPolicy(batch = {}) {
  const sourceKey = String(batch?.sourceKey || batch?.metadata?.sourceKey || '');
  const metadataPolicy = batch?.metadata?.correctionPolicy || batch?.correctionPolicy || {};
  const sourceMode = [SPECIAL_CORRECTION_SOURCE_NONE, SPECIAL_CORRECTION_SOURCE_REGISTRATION, SPECIAL_CORRECTION_SOURCE_MET].includes(metadataPolicy.sourceMode)
    ? metadataPolicy.sourceMode
    : [SPECIAL_CORRECTION_SOURCE_NONE, SPECIAL_CORRECTION_SOURCE_REGISTRATION, SPECIAL_CORRECTION_SOURCE_MET].includes(batch?.sourceMode)
      ? batch.sourceMode
      : sourceKey.startsWith('reg:')
        ? SPECIAL_CORRECTION_SOURCE_REGISTRATION
        : sourceKey.startsWith('metVE:') || sourceKey.startsWith('subs:')
          ? SPECIAL_CORRECTION_SOURCE_MET
          : SPECIAL_CORRECTION_SOURCE_NONE;
  const metSubtype = sourceMode === SPECIAL_CORRECTION_SOURCE_MET
    ? (
      metadataPolicy.metSubtype === SPECIAL_CORRECTION_MET_VE
        || batch?.metVeCorrSource
        || sourceKey.startsWith('metVE:')
        ? SPECIAL_CORRECTION_MET_VE
        : SPECIAL_CORRECTION_SUBSEQUENT
    )
    : SPECIAL_CORRECTION_SUBSEQUENT;

  return {
    sourceMode,
    metSubtype,
    registrationCorrectionId: String(
      metadataPolicy.registrationCorrectionId
        || batch?.regCorrSource?.registrationCorrectionId
        || batch?.regCorrSource?.regCorrectionId
        || (sourceKey.startsWith('reg:') ? sourceKeyPart(sourceKey, 1) : '')
        || ''
    ),
    concurrentRecordId: String(
      metadataPolicy.concurrentRecordId
        || batch?.subsMetCorrSource?.concurrentRecordId
        || batch?.subsMetCorrSource?.sourceConcurrentRecordId
        || (sourceKey.startsWith('subs:') ? sourceKeyPart(sourceKey, 1) : '')
        || ''
    ),
    metMessageId: String(
      metadataPolicy.metMessageId
        || batch?.metVeCorrSource?.metMessageId
        || batch?.subsMetCorrSource?.metMessageId
        || (sourceKey.startsWith('metVE:') ? sourceKeyPart(sourceKey, 1) : '')
        || (sourceKey.startsWith('subs:') ? sourceKeyPart(sourceKey, 2) : '')
        || ''
    ),
  };
}

function dedicatedBatchMatchesPolicy(batch, policy = {}) {
  if (!batch) return false;
  const batchPolicy = dedicatedBatchPolicy(batch);
  const sourceMode = [SPECIAL_CORRECTION_SOURCE_NONE, SPECIAL_CORRECTION_SOURCE_REGISTRATION, SPECIAL_CORRECTION_SOURCE_MET].includes(policy.sourceMode)
    ? policy.sourceMode
    : SPECIAL_CORRECTION_SOURCE_NONE;
  if (batchPolicy.sourceMode !== sourceMode) return false;

  if (sourceMode === SPECIAL_CORRECTION_SOURCE_NONE) return true;

  if (sourceMode === SPECIAL_CORRECTION_SOURCE_REGISTRATION) {
    const selectedId = String(policy.registrationCorrectionId || '');
    if (!selectedId) return Boolean(batchPolicy.registrationCorrectionId);
    return batchPolicy.registrationCorrectionId === selectedId;
  }

  const metSubtype = policy.metSubtype === SPECIAL_CORRECTION_MET_VE
    ? SPECIAL_CORRECTION_MET_VE
    : SPECIAL_CORRECTION_SUBSEQUENT;
  if (batchPolicy.metSubtype !== metSubtype) return false;

  if (metSubtype === SPECIAL_CORRECTION_MET_VE) {
    const selectedMetId = String(policy.metMessageId || '');
    if (!selectedMetId) return Boolean(batchPolicy.metMessageId);
    return batchPolicy.metMessageId === selectedMetId;
  }

  const selectedConcurrentId = String(policy.concurrentRecordId || '');
  const selectedMetId = String(policy.metMessageId || '');
  if (selectedConcurrentId && batchPolicy.concurrentRecordId !== selectedConcurrentId) return false;
  if (selectedMetId && batchPolicy.metMessageId !== selectedMetId) return false;
  return Boolean(batchPolicy.concurrentRecordId || batchPolicy.metMessageId);
}

function firstPresent(...values) {
  return values.find((value) => value != null && value !== '');
}

function asNumber(value) {
  if (value == null || value === '') return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function isValidNumberText(value) {
  return asNumber(String(value ?? '').trim()) != null;
}

function sameNumberText(left, right) {
  const leftNumber = asNumber(String(left ?? '').trim());
  const rightNumber = asNumber(String(right ?? '').trim());
  return leftNumber != null && rightNumber != null && Math.abs(leftNumber - rightNumber) < 1e-9;
}

function stableJsonStringify(value) {
  const normalize = (item) => {
    if (Array.isArray(item)) return item.map(normalize);
    if (item && typeof item === 'object') {
      return Object.keys(item)
        .sort()
        .reduce((next, key) => {
          next[key] = normalize(item[key]);
          return next;
        }, {});
    }
    return item;
  };
  return JSON.stringify(normalize(value));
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

function roundTo(value, step = 1) {
  if (!Number.isFinite(Number(value)) || !Number.isFinite(Number(step)) || Number(step) === 0) return null;
  return Math.round(Number(value) / Number(step)) * Number(step);
}

function roundHalfAwayFromZero(value, step = 1) {
  if (!Number.isFinite(Number(value)) || !Number.isFinite(Number(step)) || Number(step) === 0) return null;
  const scaled = Number(value) / Number(step);
  const sign = scaled < 0 ? -1 : 1;
  return sign * Math.round(Math.abs(scaled)) * Number(step);
}

function formatFdcDtg(date = new Date()) {
  return formatDtgStamp(date);
}

function formatMetMessageTime(msg) {
  if (!msg?.validAt) return msg?.metData?.dtg || '';
  return formatDtgStamp(msg.validAt);
}

function msgLabel(msg) {
  return formatMetMessageTime(msg) || `ID ${msg?.id?.slice(0, 8)}`;
}

function gunLabel(gun) {
  return gun == null || gun === '' ? '#' : `#${gun}`;
}

function regLabel(rc) {
  const identityLabel = getCorrectionDisplayName(rc);
  if (identityLabel) return identityLabel;
  const seq = rc?.data?.registration?.sequence ?? '?';
  const dtg = rc?.data?.registration?.dtg ?? '';
  const tgt = rc?.data?.source?.targetNumber ?? '';
  const charge = rc?.data?.firingConditions?.charge ?? '';
  return `#${seq} ${dtg} — TGT ${tgt} Chg ${charge}`;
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
  const row = (Array.isArray(tableAData) ? tableAData : []).find((item) => {
    const min = Number(tableAValue(item, 'QE_min(mil)', 'QE_min', 'qe_min', 'qeMin'));
    const max = Number(tableAValue(item, 'QE_max(mil)', 'QE_max', 'qe_max', 'qeMax'));
    return Number.isFinite(min) && Number.isFinite(max) && qe >= min && qe <= max;
  });
  const lineNo = tableAValue(row, 'LineNo', 'lineNo', 'line_no', 'lineNumber');
  return lineNo == null || lineNo === '' ? '' : String(lineNo).padStart(2, '0');
}

function isTableType(table, type) {
  const letter = String(type || '').toUpperCase();
  const pattern = new RegExp(`(?:^|\\b)table\\s*${letter}\\b|_table${letter}\\b|table${letter}\\b`, 'i');
  return table?.tableType === letter || pattern.test(String(table?.name || ''));
}

function tableField(row, ...keys) {
  for (const key of keys) {
    if (row?.[key] != null && row[key] !== '') return row[key];
  }
  return null;
}

function tableNumberField(row, ...keys) {
  const value = tableField(row, ...keys);
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function normalizeTableBRow(row) {
  const metLine = tableField(row, 'met_line', 'MET_LINE', 'MetLine', 'metLine');
  const heightTrajectoryBaseM = tableNumberField(row, 'height_trajectory_base_m', 'HEIGHT_TRAJECTORY_BASE_M', 'heightTrajectoryBaseM');
  if (metLine == null || !Number.isFinite(heightTrajectoryBaseM)) return null;
  return {
    ...row,
    met_line: String(metLine).replace(/\D/g, '').padStart(2, '0').slice(-2),
    height_trajectory_base_m: heightTrajectoryBaseM,
  };
}

function normalizeTableKRow(row) {
  const chtRg = tableNumberField(row, 'cht_rg', 'CHT RG', 'CHT_RG', 'chtRg');
  const heightTrajectoryBaseM = tableNumberField(row, 'height_trajectory_base_m', 'HEIGHT_TRAJECTORY_BASE_M', 'heightTrajectoryBaseM');
  const curve = tableNumberField(row, 'curve', 'Curve');
  if (![chtRg, heightTrajectoryBaseM].every(Number.isFinite)) return null;
  return {
    ...row,
    cht_rg: chtRg,
    height_trajectory_base_m: heightTrajectoryBaseM,
    curve: Number.isFinite(curve) ? curve : 0,
  };
}

function interpolatePair(lo, hi, target) {
  if (!lo || !hi || !Number.isFinite(Number(target))) return null;
  if (Number(lo.x) === Number(hi.x)) return Number(lo.y);
  const t = (Number(target) - Number(lo.x)) / (Number(hi.x) - Number(lo.x));
  return Number(lo.y) + (Number(hi.y) - Number(lo.y)) * t;
}

function lookupTableKAtRange(tableKData = [], chtRg, curve = 0) {
  const rows = (Array.isArray(tableKData) ? tableKData : []).map(normalizeTableKRow).filter(Boolean);
  if (!rows.length || !Number.isFinite(Number(chtRg))) return null;
  const curveRows = rows.filter((row) => String(row.curve ?? 0) === String(curve ?? 0));
  const sorted = [...(curveRows.length ? curveRows : rows)]
    .filter((row) => Number.isFinite(Number(row.cht_rg)))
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

  const height = Number(lo.cht_rg) === Number(hi.cht_rg)
    ? Number(lo.height_trajectory_base_m)
    : interpolatePair(
      { x: Number(lo.cht_rg), y: Number(lo.height_trajectory_base_m) },
      { x: Number(hi.cht_rg), y: Number(hi.height_trajectory_base_m) },
      target
    );
  if (!Number.isFinite(Number(height))) return null;
  return {
    cht_rg: target,
    height_trajectory_base_m: Number(height),
    curve: Number(lo.curve ?? curve ?? 0),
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
  return rows.find((row) => Number(row.height_trajectory_base_m) >= target) || null;
}

function interpolateRows(rows, range) {
  if (!Array.isArray(rows) || rows.length === 0 || !Number.isFinite(Number(range))) return null;
  const sorted = [...rows]
    .filter((row) => Number.isFinite(Number(row.range)))
    .sort((a, b) => Number(a.range) - Number(b.range));
  if (!sorted.length) return null;
  const target = Number(range);
  if (target < Number(sorted[0].range) || target > Number(sorted[sorted.length - 1].range)) return null;
  let lo = sorted[0];
  let hi = sorted[sorted.length - 1];
  for (let index = 0; index < sorted.length - 1; index += 1) {
    if (Number(sorted[index].range) <= target && Number(sorted[index + 1].range) >= target) {
      lo = sorted[index];
      hi = sorted[index + 1];
      break;
    }
  }
  if (Number(lo.range) === Number(hi.range)) return { ...lo, range: target };
  const t = (target - Number(lo.range)) / (Number(hi.range) - Number(lo.range));
  const keys = Array.from(new Set([...Object.keys(lo), ...Object.keys(hi)]));
  return keys.reduce((result, key) => {
    const lowValue = lo[key];
    const highValue = hi[key];
    if (Number.isFinite(Number(lowValue)) && Number.isFinite(Number(highValue))) {
      result[key] = Number(lowValue) + t * (Number(highValue) - Number(lowValue));
    } else {
      result[key] = lowValue ?? highValue ?? null;
    }
    return result;
  }, { range: target });
}

function extractMetFromDA3677(metData, lineNumber = DEFAULT_MET_LINE) {
  const zones = metData?.zones || [];
  const wantedLine = String(lineNumber || DEFAULT_MET_LINE).padStart(2, '0');
  const zone = zones.find((z) => String(z.lineNumber ?? '').padStart(2, '0') === wantedLine) || zones[0] || {};
  const windDirDeg = (zone.windDir ?? 0) * 10;
  const windDirectionMils = normalizeMils((windDirDeg * 6400) / 360);
  const temp = normalizeMetTemperature(zone.temperature);
  const airTempPercent = temp.airTempPercent;
  const airDensityPercent = Math.round(((zone.pressure ?? 1013) / 1013.25) * 100);
  return {
    windDirectionMils,
    windSpeed: zone.windSpeed ?? 0,
    airTempPercent,
    airDensityPercent,
    propellantTempF: 70,
    mvVariationMps: 0,
    projectileWeightSquares: 0,
    _metLineNumber: wantedLine,
    _windDirMils: windDirectionMils,
    _metTemperatureRaw: temp.raw,
    _metTemperatureKelvin: temp.kelvin,
    _tempNormalizationSource: temp.source,
    _airTempPct: airTempPercent,
    _airDensityPct: airDensityPercent,
  };
}

function metLineZone(metData = {}, lineNumber = DEFAULT_MET_LINE) {
  const zones = Array.isArray(metData?.zones) ? metData.zones : [];
  const wantedLine = String(lineNumber || metData?._metLineNumber || DEFAULT_MET_LINE).padStart(2, '0');
  return zones.find((zone) => String(zone?.lineNumber ?? '').padStart(2, '0') === wantedLine) || zones[0] || null;
}

function hasLegacyBadMetTemperatureInMeta(meta = {}) {
  if (!meta || typeof meta !== 'object') return false;
  if (isLegacyBadMetTemperatureEvidence(meta)) return true;
  if (isLegacyBadMetTemperatureEvidence(meta.specialCorrection || {})) return true;
  if (isLegacyBadMetTemperatureEvidence(meta.finalData || {})) return true;
  if (isLegacyBadMetTemperatureEvidence(meta.result || {})) return true;

  const metData = meta.metData || meta.subsequentMeta?.metData || {};
  if (isLegacyBadMetTemperatureEvidence(metData)) return true;
  const lineNumber = firstPresent(meta.metLineNumber, meta.subsequentMeta?.metLineNumber, metData._metLineNumber, DEFAULT_MET_LINE);
  const zone = metLineZone(metData, lineNumber);
  if (!zone) return false;
  return isLegacyBadMetTemperatureEvidence({
    metTemperatureRaw: zone.temperature,
    airTempPercent: firstPresent(
      metData.airTempPercent,
      metData._airTempPct,
      meta.airTempPercent,
      meta.specialCorrection?.airTempPercent,
      meta.finalData?.airTempPercent
    ),
  });
}

function hasCanonicalMetVeCellEvidence(payload = {}) {
  const finalData = payload.finalData || payload.metadata?.specialCorrection?.finalData || payload.specialCorrection?.finalData || {};
  const totals = payload.totalCorrections
    || payload.metadata?.totalCorrections
    || payload.metadata?.specialCorrection?.totalCorrections
    || payload.metadata?.subsequentMeta?.totalCorrections
    || payload.specialCorrection?.totalCorrections
    || {};
  const rangeCell = totals?.totRangeCorr?.cell ?? finalData?.worksheetCells?.totalRangeCorrectionCell;
  return finalData.metVeCanonicalSource === 'da4200-cell237'
    || finalData.metRangeCorrectionSource === 'da4200-cell237'
    || finalData.rangeCorrectionSource === 'met-ve-cell237'
    || Number(rangeCell) === 237;
}

function isLegacyBadMetVeBatch(batch) {
  if (!batch) return false;
  const sourceKey = String(batch.sourceKey || '');
  const policy = batch.correctionPolicy || batch.metadata?.correctionPolicy || {};
  const isMetVe = sourceKey.startsWith('metVE:')
    || (policy.sourceMode === SPECIAL_CORRECTION_SOURCE_MET && policy.metSubtype === SPECIAL_CORRECTION_MET_VE)
    || (Array.isArray(batch.records) && batch.records.some((record) => {
      const meta = record?.computeMeta || {};
      const sc = meta.specialCorrection || {};
      const recordPolicy = sc.correctionPolicy || meta.correctionPolicy || {};
      return meta.sheetMode === SPECIAL_CORRECTION_MET_VE
        || meta.mode === SPECIAL_CORRECTION_MET_VE
        || sc.stage === SPECIAL_CORRECTION_MET_VE
        || (recordPolicy.sourceMode === SPECIAL_CORRECTION_SOURCE_MET && recordPolicy.metSubtype === SPECIAL_CORRECTION_MET_VE);
    }));
  if (!isMetVe) return false;

  const dedicatedResults = Array.isArray(batch.gunResults) ? batch.gunResults : [];
  if (dedicatedResults.length && dedicatedResults.some((result) => !hasCanonicalMetVeCellEvidence(result))) {
    return true;
  }
  if (dedicatedResults.some((result) => hasLegacyBadMetTemperatureInMeta({
    ...(result.metadata || {}),
    finalData: result.finalData,
    result: result.computeResult || result.subsequentResult,
  }) || hasLegacyBadMetTemperatureInMeta(result.metadata?.subsequentMeta || {}))) {
    return true;
  }

  const legacyRecords = Array.isArray(batch.records) ? batch.records : [];
  if (legacyRecords.length && legacyRecords.some((record) => !hasCanonicalMetVeCellEvidence({
    ...(record?.computeMeta || {}),
    finalData: record?.computeMeta?.specialCorrection?.finalData,
    totalCorrections: record?.computeMeta?.specialCorrection?.totalCorrections || record?.computeMeta?.totalCorrections,
  }))) {
    return true;
  }
  return legacyRecords.some((record) => hasLegacyBadMetTemperatureInMeta({
    ...(record?.computeMeta || {}),
    finalData: record?.computeMeta?.specialCorrection?.finalData,
    result: record?.computeResult,
  }));
}

function getRegistrationAdjQe(rc) {
  const data = rc?.data || {};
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
    data.shd?.qe
  );
}

function getRegistrationAdjElevation(rc) {
  const data = rc?.data || {};
  return firstPresent(
    data.dhd?.el,
    data.snapshot?.diagramData?.dhd?.el,
    data.snapshot?.dhd?.el,
    data.diagramData?.dhd?.el,
    data.registration?.adjElevation,
    data.lazyZ?.adjElevation
  );
}

function getRegistrationTi(rc) {
  const data = rc?.data || {};
  return firstPresent(
    data.dhd?.ti,
    data.dhd?.fs,
    data.snapshot?.diagramData?.dhd?.ti,
    data.snapshot?.diagramData?.dhd?.fs,
    data.snapshot?.dhd?.ti,
    data.snapshot?.dhd?.fs,
    data.diagramData?.dhd?.ti,
    data.diagramData?.dhd?.fs,
    data.lazyZ?.tiAtAdjEl,
    data.registration?.adjTi
  );
}

function getRegistrationBasis(rc, {
  sourceMission = null,
  registrationTarget = null,
  primaryChartRange = null,
  primaryChartDeflection = null,
  primaryGunMvv = null,
  charge = null,
} = {}) {
  const data = rc?.data || {};
  return {
    registrationId: rc?.id || null,
    sourceMissionId: rc?.sourceMissionId || data.source?.missionId || sourceMission?.id || null,
    sourceMissionLabel: sourceMission ? missionDisplayName(sourceMission) : data.source?.missionLabel || null,
    adjElevation: getRegistrationAdjElevation(rc),
    adjQe: getRegistrationAdjQe(rc),
    chgRange: firstPresent(
      data.shd?.range,
      data.dhd?.range,
      data.snapshot?.diagramData?.dhd?.range,
      data.snapshot?.dhd?.range,
      data.diagramData?.dhd?.range,
      primaryChartRange
    ),
    charge: firstPresent(charge, data.firingConditions?.charge),
    registrationTarget,
    primaryGunMvv,
    primaryChartRange,
    primaryChartDeflection,
  };
}

function getRegistrationCas(rc, sourceMission = null) {
  const data = rc?.data || {};
  return firstPresent(
    data.siteData?.cas,
    data.source?.cas,
    data.snapshot?.siteData?.cas,
    sourceMission?.computedData?.siteData?.cas
  );
}

function getRegistrationTargetPoint(rc, missions = []) {
  const sourceMissionId = rc?.sourceMissionId || rc?.data?.source?.missionId;
  const sourceMission = missions.find((mission) => mission.id === sourceMissionId) || null;
  const cff = sourceMission?.cff || {};
  const source = rc?.data?.source || {};
  const easting = firstPresent(cff.targetEasting, source.targetEasting, source.easting);
  const northing = firstPresent(cff.targetNorthing, source.targetNorthing, source.northing);
  if (easting == null || northing == null) return { sourceMission, point: null };
  return {
    sourceMission,
    point: { easting: Number(easting), northing: Number(northing) },
  };
}

function getFuzeType(value) {
  const fuzeRaw = String(value || '').toUpperCase();
  if (fuzeRaw.includes('TIME')) return 'TIME';
  if (fuzeRaw.includes('PROX') || fuzeRaw.includes('VT')) return 'PROX';
  return 'QUICK';
}

function reportDisplay(report, key, fallback = '—') {
  return report?.[key]?.display || (report?.[key]?.value != null ? String(report[key].value) : fallback);
}

function reportValue(report, key, fallback = null) {
  const value = report?.[key]?.value;
  return value == null || value === '' ? fallback : value;
}

function signed(value, decimals = 0) {
  if (value == null || !Number.isFinite(Number(value))) return '—';
  const numeric = Number(value);
  return `${numeric >= 0 ? '+' : ''}${numeric.toFixed(decimals)}`;
}

function fixed(value, decimals = 1) {
  if (value == null || !Number.isFinite(Number(value))) return '—';
  return Number(value).toFixed(decimals);
}

function parseFactor(value) {
  if (value == null || value === '') return null;
  const match = String(value).match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const numeric = Number(match[0]);
  return Number.isFinite(numeric) ? numeric : null;
}

function parseLateralCorrectionValue(value) {
  if (value == null || value === '') return null;
  if (typeof value === 'object') {
    const directionText = [
      value.display,
      value.label,
      value.direction,
      value.side,
      value.choice,
    ].find((candidate) => candidate != null && String(candidate).trim() !== '');
    const parsedDirectionValue = parseLateralCorrectionValue(directionText);
    if (parsedDirectionValue != null) return parsedDirectionValue;
    if (directionText != null && Number.isFinite(Number(value.value))) {
      const parsedCombinedValue = parseLateralCorrectionValue(`${directionText} ${value.value}`);
      if (parsedCombinedValue != null) return parsedCombinedValue;
    }
    if (Number.isFinite(Number(value.value))) return Number(value.value);
    return null;
  }
  const text = String(value).trim();
  if (!text || text === '—' || text === 'ตรง') return text === 'ตรง' ? 0 : null;
  const match = text.match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const magnitude = Math.abs(Number(match[0]));
  if (!Number.isFinite(magnitude)) return null;
  const upper = text.toUpperCase();
  const compact = text.replace(/\s+/g, '').toUpperCase();
  if (
    compact.startsWith('ขวา')
    || compact.startsWith('RIGHT')
    || compact.startsWith('R')
  ) return -magnitude;
  if (
    compact.startsWith('ซ้าย')
    || compact.startsWith('LEFT')
    || compact.startsWith('L')
  ) return magnitude;
  if (text.includes('-')) return -magnitude;
  return magnitude;
}

function normalizeDeflectionCorrectionValue(value, { defaultDirection = 'left' } = {}) {
  const parsed = parseLateralCorrectionValue(value);
  if (parsed != null) return parsed;
  if (Number.isFinite(Number(value))) {
    return Number(value);
  }
  return null;
}

function getRegistrationFactorDisplay(regCorr) {
  const data = regCorr?.data || {};
  const factors = data.factors || {};
  const lazyZ = data.lazyZ || data.snapshot?.diagramData?.lazyZ || data.diagramData?.lazyZ || {};
  const rkDisplay = firstPresent(factors.rk, lazyZ.rangeKLabel);
  const tkDisplay = firstPresent(factors.tk, lazyZ.timeKLabel);
  const dkDisplay = firstPresent(factors.dk, lazyZ.gftDeflectionLabel);
  const rk = parseFactor(rkDisplay);
  const tk = parseFactor(tkDisplay);
  const dk = normalizeDeflectionCorrectionValue(dkDisplay);
  return {
    rk,
    tk,
    dk,
    rkDisplay: rkDisplay ?? '—',
    tkDisplay: tkDisplay ?? '—',
    dkDisplay: dkDisplay ?? '—',
    complete: rk != null && tk != null && dk != null,
  };
}

function makeTotalReport({ range = 0, deflection = 0, fuze = 0, elevation = null } = {}) {
  return {
    totRangeCorr: {
      value: Number.isFinite(Number(range)) ? Number(range) : 0,
      display: signed(Number.isFinite(Number(range)) ? Number(range) : 0, 0),
    },
    totDfCorr: {
      value: Number.isFinite(Number(deflection)) ? Number(deflection) : 0,
      display: signed(Number.isFinite(Number(deflection)) ? Number(deflection) : 0, 1),
    },
    totFuzeCorr: {
      value: Number.isFinite(Number(fuze)) ? Number(fuze) : 0,
      display: signed(Number.isFinite(Number(fuze)) ? Number(fuze) : 0, 1),
    },
    ...(elevation != null ? { lazyZElev: { value: elevation, display: String(elevation) } } : {}),
  };
}

function metMessageComment(msg) {
  return String(msg?.metData?.comment ?? msg?.comment ?? '').trim();
}

function buildSpecialWorksheetCells({ activeMission, firingUnit, row, finalData, totalReport, charge, shell, fuze, scenario }) {
  const cff = activeMission?.cff || {};
  const dtg = formatFdcDtg();
  const values = {};
  const set = (cell, value) => {
    if (value != null && value !== '') values[cell] = String(value);
  };
  set(4, cff.observerId || cff.observer?.callSign);
  set(6, formatWarningOrderAbbr(cff.warningOrder));
  set(8, missionDisplayName(activeMission));
  set(12, cff.targetAltitude);
  set(18, cff.targetEasting != null && cff.targetNorthing != null ? `${formatScenarioGridCoord(cff.targetEasting, scenario?.llhcEasting)} ${formatScenarioGridCoord(cff.targetNorthing, scenario?.llhcNorthing)}` : '');
  set(22, firingUnit?.altitude);
  set(63, reportDisplay(totalReport, 'totDfCorr'));
  set(73, finalData?.site);
  set(83, finalData?.elevation);
  set(87, finalData?.range == null ? '' : expressRange10m(finalData.range));
  set(89, finalData?.chartDeflection);
  set(91, finalData?.qe);
  set(96, formatProjectileLabel(shell || cff.projectile));
  set(100, charge);
  set(102, fuze || cff.fuze);
  set(104, finalData?.fuzeSetting);
  set(106, finalData?.deflection);
  set(352, [formatFiringUnitName(firingUnit), gunLabel(row.gun)].filter(Boolean).join(' '));
  set(354, dtg);
  set(356, row.position ? `${formatScenarioGridCoord(row.position.easting, scenario?.llhcEasting)} ${formatScenarioGridCoord(row.position.northing, scenario?.llhcNorthing)}` : '');
  set(358, firingUnit?.altitude);
  set(360, activeMission?.targetNumber || missionDisplayName(activeMission));
  return { values, dtg };
}

function getGunRows(firingUnit) {
  const existing = Array.isArray(firingUnit?.gunMvvs) ? firingUnit.gunMvvs : [];
  const count = Math.max(0, Number(firingUnit?.gunCount) || 0);
  const length = count || existing.length;
  const primaryGun = getPrimaryGun(firingUnit, length);
  return Array.from({ length }, (_, index) => {
    const row = existing[index] || {};
    const gun = Number(row.gun) || index + 1;
    const isPrimaryGun = gun === primaryGun;
    return {
      gun,
      isPrimaryGun,
      mvv: row.mvv,
      rangeOffset: isPrimaryGun || !Number.isFinite(Number(row.rangeOffset)) ? 0 : Number(row.rangeOffset),
      lateralOffset: isPrimaryGun || !Number.isFinite(Number(row.lateralOffset)) ? 0 : Number(row.lateralOffset),
    };
  });
}

function getPrimaryGun(firingUnit, fallbackCount = 0) {
  const count = Number(firingUnit?.gunCount) || fallbackCount || 0;
  const existingNumbers = (Array.isArray(firingUnit?.gunMvvs) ? firingUnit.gunMvvs : [])
    .map((row, index) => Number(row?.gun) || index + 1)
    .filter((gun) => Number.isInteger(gun) && gun > 0);
  const gunNumbers = existingNumbers.length === count
    ? existingNumbers
    : Array.from({ length: count }, (_, index) => index + 1);
  const primaryGun = Number(firingUnit?.sop?.primaryGun) || 1;
  if (!gunNumbers.length) return 1;
  return gunNumbers.includes(primaryGun) ? primaryGun : gunNumbers[0];
}

function normalizeMils(value) {
  return ((Math.round(Number(value)) % 6400) + 6400) % 6400;
}

function formatMils4(value) {
  if (value == null || !Number.isFinite(Number(value))) return '—';
  return String(normalizeMils(value)).padStart(4, '0');
}

function computeGunPosition(firingUnit, row, aol) {
  if (
    firingUnit?.easting == null
    || firingUnit?.northing == null
    || aol == null
  ) {
    return null;
  }

  const rangePoint = rec(firingUnit.easting, firingUnit.northing, aol, row.rangeOffset || 0);
  if (!rangePoint) return null;
  const leftDirection = normalizeMils(Number(aol) - 1600);
  return rec(rangePoint.easting, rangePoint.northing, leftDirection, row.lateralOffset || 0);
}

function projectAolOffsetToFrame(row, aol, frameMils) {
  if (aol == null || frameMils == null) return row;
  const along = Number(row.rangeOffset) || 0;
  const right = -(Number(row.lateralOffset) || 0);
  const aolRad = Number(aol) * (2 * Math.PI / 6400);
  const frameRad = Number(frameMils) * (2 * Math.PI / 6400);
  const dE = along * Math.sin(aolRad) + right * Math.cos(aolRad);
  const dN = along * Math.cos(aolRad) - right * Math.sin(aolRad);
  const frameAlong = dE * Math.sin(frameRad) + dN * Math.cos(frameRad);
  const frameRight = dE * Math.cos(frameRad) - dN * Math.sin(frameRad);
  return {
    ...row,
    rangeOffset: Math.round(frameAlong),
    lateralOffset: Math.round(-frameRight),
  };
}

function projectGridDeltaToFrame(fromPoint, toPoint, frameMils) {
  if (
    !fromPoint
    || !toPoint
    || frameMils == null
    || fromPoint.easting == null
    || fromPoint.northing == null
    || toPoint.easting == null
    || toPoint.northing == null
  ) return null;
  const dE = (Number(toPoint.easting) - Number(fromPoint.easting)) * 10;
  const dN = (Number(toPoint.northing) - Number(fromPoint.northing)) * 10;
  const rad = Number(frameMils) * (2 * Math.PI / 6400);
  return {
    range: dE * Math.sin(rad) + dN * Math.cos(rad),
    lateral: dE * Math.cos(rad) - dN * Math.sin(rad),
  };
}

function frameOffsetToGrid(fromPoint, frameMils, offset) {
  if (
    !fromPoint
    || frameMils == null
    || offset?.range == null
    || offset?.lateral == null
    || fromPoint.easting == null
    || fromPoint.northing == null
  ) return null;
  const rangePoint = rec(fromPoint.easting, fromPoint.northing, frameMils, Number(offset.range) || 0);
  if (!rangePoint) return null;
  const leftDirection = normalizeMils(Number(frameMils) - 1600);
  return rec(rangePoint.easting, rangePoint.northing, leftDirection, Number(offset.lateral) || 0);
}

function formatSignedAxis(value, positiveLabel, negativeLabel) {
  if (value == null || !Number.isFinite(Number(value))) return '—';
  const rounded = Math.round(Number(value));
  if (rounded === 0) return '0m';
  return `${rounded > 0 ? positiveLabel : negativeLabel} ${Math.abs(rounded)}m`;
}

function formatConvergeRangeAdjust(value) {
  if (value == null || !Number.isFinite(Number(value))) return '—';
  const rounded = Math.round(Number(value));
  if (rounded === 0) return '0m';
  return `${rounded > 0 ? 'ลด' : 'เพิ่ม'} ${Math.abs(rounded)}m`;
}

function formatRangeMove(value) {
  if (value == null || !Number.isFinite(Number(value))) return '—';
  const rounded = Math.round(Number(value));
  if (rounded === 0) return '0m';
  return `${rounded > 0 ? 'เพิ่ม' : 'ลด'} ${Math.abs(rounded)}m`;
}

function invertFrameOffset(offset) {
  if (!offset) return null;
  return {
    lateral: Number.isFinite(Number(offset.lateral)) ? -Number(offset.lateral) : null,
    range: Number.isFinite(Number(offset.range)) ? -Number(offset.range) : null,
  };
}

function formatRangeOffset(value) {
  const amount = Math.abs(Number(value) || 0);
  if (amount === 0) return '0 m';
  return `${Number(value) >= 0 ? 'หน้า' : 'หลัง'} ${amount} m`;
}

function formatLateralOffset(value) {
  const amount = Math.abs(Number(value) || 0);
  if (amount === 0) return '0 m';
  return `${Number(value) >= 0 ? 'ซ้าย' : 'ขวา'} ${amount} m`;
}

function normalizeChargeValue(value) {
  return String(value ?? '').trim().replace(/^CHG\s*/i, '').replace(/^CHG/i, '').trim().toUpperCase();
}

function formatChargeDisplay(value) {
  const normalized = normalizeChargeValue(value);
  return normalized ? `CHG ${normalized}` : 'CHG —';
}

function sameOptionalValue(left, right, normalizer = (value) => String(value ?? '').trim().toUpperCase()) {
  if (left == null || left === '' || right == null || right === '') return true;
  return normalizer(left) === normalizer(right);
}

function getConcurrentRecordValues(record) {
  const meta = record?.computeMeta || {};
  const values = meta.concurrentMetValues || record?.concurrentMetValues || meta.specialCorrection?.concurrentMetValues || null;
  if (values?.posDfCorr || values?.posVe || values?.posFuzeCorr) return values;
  const pos = meta.posConstants || {};
  const display = meta.posConstantsDisplay || {};
  if (!Object.keys(pos).length && !Object.keys(display).length) return null;
  return {
    posDfCorr: { value: pos.posDfCorr, display: display.posDfCorr || (pos.posDfCorr == null ? undefined : signed(pos.posDfCorr, 0)) },
    posVe: { value: pos.posVe, display: display.posVe || (pos.posVe == null ? undefined : signed(pos.posVe, 1)) },
    posFuzeCorr: { value: pos.posFuzeCorr, display: display.posFuzeCorr || (pos.posFuzeCorr == null ? undefined : signed(pos.posFuzeCorr, 1)) },
  };
}

function getConcurrentDdlParts(record, index) {
  const parts = getConcurrentRecordDisplayParts(record, index);
  return { ...parts, concLabel: parts.conc };
}

function getConcurrentDdlLabel(record, index) {
  return getConcurrentRecordDisplayName(record, index);
}

function getConcurrentPosDdlLabel(record, index) {
  const values = getConcurrentRecordValues(record);
  return [
    `CONC#${index}`,
    `DF ${reportDisplay(values, 'posDfCorr')}`,
    `VE ${reportDisplay(values, 'posVe')}`,
    `FZ ${reportDisplay(values, 'posFuzeCorr')}`,
  ].join(' | ');
}

function getConcurrentWorksheetSource(record, fallbackRow) {
  const fallbackConcurrent = fallbackRow?.concurrent || null;
  const recordMeta = record?.computeMeta || null;
  const fallbackMeta = fallbackConcurrent?.meta || null;
  const meta = recordMeta || fallbackMeta || null;
  return {
    computeResult: record?.computeResult || fallbackConcurrent?.result || null,
    computeMeta: meta,
    regCorr: recordMeta?.regCorr || fallbackMeta?.regCorr || null,
    metData: recordMeta?.metData || fallbackMeta?.metData || null,
    avgMvv: recordMeta?.avgMvv ?? recordMeta?.batteryMvv ?? fallbackMeta?.avgMvv ?? fallbackMeta?.batteryMvv ?? null,
    targetAlt: recordMeta?.targetAlt ?? fallbackMeta?.targetAlt ?? null,
    gunAlt: recordMeta?.gunAlt ?? fallbackMeta?.gunAlt ?? null,
  };
}

const SpecialCorrectionPanel = forwardRef(function SpecialCorrectionPanel({
  metRecords = [],
  onRecordsChanged = null,
  onSheetsChanged = null,
  onWorkflowStateChange = null,
  activeMissionOverride = null,
  activeFiringUnitId = null,
  activeFiringPointId = null,
  primaryCharge = null,
  primaryFiringConditions = null,
  controlledSpecialMode = null,
  controlledLinearInputs = null,
  externalAimpointsByGun = null,
  plottingIndexMilsOverride = null,
  plotToTargetOverride = null,
  planningMode = false,
  planningActiveBatch = null,
  planningSourceSignature = null,
  onPlanningBatchSaved = null,
  onPlanningDeactivate = null,
}, ref) {
  const { activeMission: scenarioActiveMission, scenario, missions } = useScenario();
  const activeMission = activeMissionOverride || scenarioActiveMission;
  const [plotToTarget, setPlotToTarget] = useState(false);
  const effectivePlotToTarget = resolvePlotToTarget(plotToTarget, plotToTargetOverride);
  const [specialMode, setSpecialMode] = useState('converge');
  const [manualModeSelection, setManualModeSelection] = useState(false);
  const [alignLinearAxis, setAlignLinearAxis] = useState(false);
  const [linearInputs, setLinearInputs] = useState({
    targetAttitude: '',
    targetLength: 150,
    lethalRadius: 30,
  });
  const [specialSheafBurstsByGun, setSpecialSheafBurstsByGun] = useState({});
  const [metMessages, setMetMessages] = useState([]);
  const [correctionSourceMode, setCorrectionSourceMode] = useState(SPECIAL_CORRECTION_SOURCE_NONE);
  const [metCorrectionSubtype, setMetCorrectionSubtype] = useState(SPECIAL_CORRECTION_SUBSEQUENT);
  const [manualCorrectionPolicySelection, setManualCorrectionPolicySelection] = useState(false);
  const [selectedSpecialRegCorrId, setSelectedSpecialRegCorrId] = useState('');
  const [metVeMetMsgId, setMetVeMetMsgId] = useState('');
  const [selectedRegCorrId, setSelectedRegCorrId] = useState('');
  const [selectedConcurrentRecordId, setSelectedConcurrentRecordId] = useState('');
  const [subMetMsgId, setSubMetMsgId] = useState('');
  const [subPropTempsByGun, setSubPropTempsByGun] = useState({});
  const [specialResults, setSpecialResults] = useState([]);
  const [reportedConcurrent, setReportedConcurrent] = useState({});
  const [reportedTotals, setReportedTotals] = useState({});
  const [pendingSubsequentRunId, setPendingSubsequentRunId] = useState('');
  const [pendingAutoSaveRunId, setPendingAutoSaveRunId] = useState('');
  const [concurrentWorksheetOpen, setConcurrentWorksheetOpen] = useState(false);
  const [setupGun, setSetupGun] = useState('');
  const [setupModalView, setSetupModalView] = useState('fireData');
  const [computingSpecial, setComputingSpecial] = useState(false);
  const [computingSubsequent, setComputingSubsequent] = useState(false);
  const [savingBatch, setSavingBatch] = useState(false);
  const [dedicatedSpecialBatches, setDedicatedSpecialBatches] = useState([]);
  const [dedicatedSpecialApplied, setDedicatedSpecialApplied] = useState(null);
  const subsequentRunRef = useRef('');
  const suppressResetRef = useRef(false);
  const loadedBatchRef = useRef('');
  const prepareBatchRef = useRef(null);
  const cff = activeMission?.cff || null;
  const activeSpecialFiringUnitId = activeFiringUnitId || null;
  const activeSpecialFiringPointId = activeFiringPointId || null;
  const selectedSpecialCorrectionContext = useMemo(() => (
    resolveSelectedSpecialCorrectionContext({
      scenario,
      firingUnitId: activeSpecialFiringUnitId,
      firingPointId: activeSpecialFiringPointId,
    })
  ), [activeSpecialFiringPointId, activeSpecialFiringUnitId, scenario?.firingPoints, scenario?.firingUnits]);
  const firingUnit = selectedSpecialCorrectionContext.firingUnit;
  const regCorrections = useMemo(() => (
    filterRegistrationCorrectionsForUnit(
      scenario?.registrationCorrections,
      activeSpecialFiringUnitId
    )
  ), [activeSpecialFiringUnitId, scenario?.registrationCorrections]);
  const selectedRegCorr = regCorrections.find((item) => item.id === selectedRegCorrId) || null;
  const selectedSpecialRegCorr = regCorrections.find((item) => item.id === selectedSpecialRegCorrId) || null;
  const selectedSpecialRegFactors = useMemo(
    () => getRegistrationFactorDisplay(selectedSpecialRegCorr),
    [selectedSpecialRegCorr]
  );
  const selectedConcurrentRecord = useMemo(() => (
    (metRecords || []).find((record) => record.id === selectedConcurrentRecordId && record.mode === 'concurrent') || null
  ), [metRecords, selectedConcurrentRecordId]);
  const selectedConcurrentMeta = selectedConcurrentRecord?.computeMeta || null;
  const selectedConcurrentReport = useMemo(() => getConcurrentRecordValues(selectedConcurrentRecord), [selectedConcurrentRecord]);
  const subMetMsg = metMessages.find((item) => item.id === subMetMsgId) || null;
  const metVeMetMsg = metMessages.find((item) => item.id === metVeMetMsgId) || null;

  useEffect(() => () => {
    const pending = prepareBatchRef.current;
    prepareBatchRef.current = null;
    pending?.reject(new Error('Special Correction context ถูกปิดก่อนคำนวณเสร็จ'));
  }, []);

  useEffect(() => {
    if (!controlledSpecialMode) return;
    const nextMode = normalizeSpecialMode(controlledSpecialMode);
    setSpecialMode((current) => current === nextMode ? current : nextMode);
  }, [controlledSpecialMode]);

  useEffect(() => {
    if (!controlledLinearInputs || typeof controlledLinearInputs !== 'object') return;
    setLinearInputs((current) => {
      const next = {
        ...current,
        ...Object.fromEntries(['targetAttitude', 'targetLength', 'lethalRadius']
          .filter((field) => controlledLinearInputs[field] !== undefined)
          .map((field) => [field, controlledLinearInputs[field]])),
      };
      return JSON.stringify(next) === JSON.stringify(current) ? current : next;
    });
  }, [controlledLinearInputs]);

  useEffect(() => {
    if (!scenario?.id) return;
    let cancelled = false;
    async function fetchMetMessages() {
      try {
        const { data } = await api.get(`/scenarios/${scenario.id}/met`);
        if (!cancelled) setMetMessages(data || []);
      } catch {
        if (!cancelled) setMetMessages([]);
      }
    }
    fetchMetMessages();
    return () => { cancelled = true; };
  }, [scenario?.id]);

  const refreshDedicatedSpecialCorrections = useCallback(async () => {
    if (planningMode) {
      setDedicatedSpecialBatches(planningActiveBatch ? [planningActiveBatch] : []);
      setDedicatedSpecialApplied(planningActiveBatch ? { batch: planningActiveBatch } : null);
      return;
    }
    if (!activeMission?.id || !selectedSpecialCorrectionContext.ready) {
      setDedicatedSpecialBatches([]);
      setDedicatedSpecialApplied(null);
      return;
    }
    try {
      const query = buildSpecialCorrectionContextQuery(selectedSpecialCorrectionContext);
      const { data } = await api.get(`/missions/${activeMission.id}/special-corrections${query ? `?${query}` : ''}`);
      setDedicatedSpecialBatches(Array.isArray(data?.batches) ? data.batches : []);
      setDedicatedSpecialApplied(data?.applied || null);
    } catch (error) {
      setDedicatedSpecialBatches([]);
      setDedicatedSpecialApplied(null);
      // Keep legacy special-* records usable if the dedicated route is not migrated yet.
      if (error?.response?.status !== 404) {
        console.warn('load dedicated special corrections failed', error);
      }
    }
  }, [activeMission?.id, planningActiveBatch, planningMode, selectedSpecialCorrectionContext]);

  useEffect(() => {
    refreshDedicatedSpecialCorrections();
  }, [refreshDedicatedSpecialCorrections]);

  useEffect(() => {
    if (suppressResetRef.current) {
      suppressResetRef.current = false;
      return;
    }
    loadedBatchRef.current = '';
    setSpecialResults([]);
    setReportedConcurrent({});
    setReportedTotals({});
    setSubPropTempsByGun({});
    setSpecialSheafBurstsByGun({});
    setPendingSubsequentRunId('');
    setPendingAutoSaveRunId('');
    setConcurrentWorksheetOpen(false);
    subsequentRunRef.current = '';
  }, [
    activeMission?.id,
    activeSpecialFiringPointId,
    activeSpecialFiringUnitId,
    specialMode,
  ]);

  const concurrentRecordOptions = useMemo(() => {
    const selectedFc = selectedRegCorr?.data?.firingConditions || {};
    const activeFc = activeMission?.computedData?.config || activeMission?.computedData || {};
    const expected = {
      firingUnitId: firingUnit?.id || null,
      weaponType: firstPresent(activeFc.weaponType, selectedFc.weaponType),
      charge: firstPresent(activeFc.charge, selectedFc.charge),
      curve: firstPresent(activeFc.curve, selectedFc.curve),
    };
    return (metRecords || [])
      .filter((record) => record?.mode === 'concurrent' && getConcurrentRecordValues(record))
      .filter((record) => {
        const meta = record.computeMeta || {};
        const fc = meta.firingConditions || meta.regCorr?.data?.firingConditions || {};
        const recordFiringUnitId = firstPresent(meta.firingUnitId, meta.gaugePointFiringUnitId, meta.regCorr?.firingUnitId, meta.regCorr?.data?.source?.firingUnitId);
        if (expected.firingUnitId && recordFiringUnitId && recordFiringUnitId !== expected.firingUnitId) return false;
        if (!sameOptionalValue(fc.weaponType || meta.weaponType, expected.weaponType)) return false;
        if (!sameOptionalValue(fc.charge || meta.charge, expected.charge, normalizeChargeValue)) return false;
        if (!sameOptionalValue(fc.curve ?? meta.curve, expected.curve, (value) => String(value ?? '').trim())) return false;
        return true;
      })
      .sort((a, b) => new Date(b.updatedAt || b.savedAt || b.createdAt || 0) - new Date(a.updatedAt || a.savedAt || a.createdAt || 0));
  }, [activeMission?.computedData, firingUnit?.id, metRecords, selectedRegCorr]);

  useEffect(() => {
    if (!selectedConcurrentRecordId) return;
    if (specialResults.some((row) => row.restoredFromBatch)) return;
    if (!concurrentRecordOptions.some((record) => record.id === selectedConcurrentRecordId)) {
      setSelectedConcurrentRecordId('');
    }
  }, [concurrentRecordOptions, selectedConcurrentRecordId, specialResults]);

  useEffect(() => {
    if (selectedRegCorrId && !regCorrections.some((item) => String(item.id) === String(selectedRegCorrId))) {
      setSelectedRegCorrId('');
    }
    if (selectedSpecialRegCorrId && !regCorrections.some((item) => String(item.id) === String(selectedSpecialRegCorrId))) {
      setSelectedSpecialRegCorrId('');
    }
  }, [regCorrections, selectedRegCorrId, selectedSpecialRegCorrId]);

  useEffect(() => {
    const sourceRegId = firstPresent(
      selectedConcurrentMeta?.regCorrectionId,
      selectedConcurrentMeta?.regCorr?.id,
      selectedConcurrentMeta?.specialCorrection?.sourceRegistrationIdentity?.source?.registrationCorrectionId
    );
    if (sourceRegId
      && sourceRegId !== selectedRegCorrId
      && regCorrections.some((item) => String(item.id) === String(sourceRegId))) {
      setSelectedRegCorrId(sourceRegId);
    }
  }, [regCorrections, selectedConcurrentMeta, selectedRegCorrId]);

  const chartData = useMemo(() => {
    if (
      firingUnit?.easting == null
      || firingUnit?.northing == null
      || cff?.targetEasting == null
      || cff?.targetNorthing == null
    ) {
      return null;
    }
    return pol(firingUnit.easting, firingUnit.northing, cff.targetEasting, cff.targetNorthing);
  }, [cff?.targetEasting, cff?.targetNorthing, firingUnit?.easting, firingUnit?.northing]);

  const chartRange = chartData?.distanceMeters ?? activeMission?.computedData?.chartData?.chartRange ?? null;
  const chartDirection = chartData?.directionMils ?? activeMission?.computedData?.chartData?.gridAzimuth ?? null;
  const baseDeflection = Number.isFinite(Number(firstPresent(firingUnit?.activeFiringPoint?.deflection, firingUnit?.deflection)))
    ? Number(firstPresent(firingUnit?.activeFiringPoint?.deflection, firingUnit?.deflection))
    : 3200;
  const azimuthOfLay = Number.isFinite(Number(firstPresent(firingUnit?.activeFiringPoint?.azimuthOfLay, firingUnit?.azimuthOfLay)))
    ? normalizeMils(firstPresent(firingUnit?.activeFiringPoint?.azimuthOfLay, firingUnit?.azimuthOfLay))
    : Number.isFinite(Number(scenario?.azimuthOfLay))
      ? normalizeMils(scenario.azimuthOfLay)
      : null;
  const liveChartDeflection = chartDirection == null || azimuthOfLay == null
    ? null
    : normalizeMils(baseDeflection + (azimuthOfLay - chartDirection));
  const chartDeflection = liveChartDeflection ?? (
    Number.isFinite(Number(activeMission?.computedData?.chartData?.chartDeflection))
      ? normalizeMils(activeMission.computedData.chartData.chartDeflection)
      : null
  );
  const gunRows = useMemo(() => getGunRows(firingUnit), [firingUnit]);
  const primaryGunRow = useMemo(() => gunRows.find((row) => row.isPrimaryGun) || gunRows[0] || null, [gunRows]);
  const primaryGunMvv = Number.isFinite(Number(primaryGunRow?.mvv)) ? Number(primaryGunRow.mvv) : 0;
  const isLinearMode = specialMode === 'linear';
  const isSpecialSheafMode = specialMode === 'specialSheaf';
  const isTargetAttitudeMode = isLinearMode || isSpecialSheafMode;
  const showLinearOverlay = isLinearMode && (effectivePlotToTarget || alignLinearAxis);
  const showSpecialSheafOverlay = isSpecialSheafMode && effectivePlotToTarget && chartDirection != null;
  const effectiveTargetAttitude = Number.isFinite(Number(linearInputs.targetAttitude))
    ? normalizeMils(linearInputs.targetAttitude)
    : chartDirection != null
      ? normalizeMils(chartDirection)
      : azimuthOfLay;
  const hasPlottingIndexOverride = plottingIndexMilsOverride != null
    && Number.isFinite(Number(plottingIndexMilsOverride));
  const plottingIndexMils = hasPlottingIndexOverride
    ? normalizeMils(plottingIndexMilsOverride)
    : isLinearMode && alignLinearAxis && effectiveTargetAttitude != null
      ? effectiveTargetAttitude
      : effectivePlotToTarget && chartDirection != null
        ? normalizeMils(chartDirection)
        : azimuthOfLay;
  const plottingIndexLabel = hasPlottingIndexOverride
    ? 'DUAL RAIL'
    : isLinearMode && alignLinearAxis && effectiveTargetAttitude != null
      ? 'LINEAR AXIS'
      : effectivePlotToTarget && chartDirection != null
        ? 'GTL DIR'
        : 'AOL';
  const boardGunRows = useMemo(() => (
    gunRows.map((row) => projectAolOffsetToFrame(row, azimuthOfLay, plottingIndexMils))
  ), [azimuthOfLay, gunRows, plottingIndexMils]);
  const gunTableRows = useMemo(() => gunRows.map((row) => {
    const position = computeGunPosition(firingUnit, row, azimuthOfLay);
    const polar = position && cff?.targetEasting != null && cff?.targetNorthing != null
      ? pol(position.easting, position.northing, cff.targetEasting, cff.targetNorthing)
      : null;
    return { ...row, position, polar };
  }), [azimuthOfLay, cff?.targetEasting, cff?.targetNorthing, firingUnit, gunRows]);
  const gunPlotRows = useMemo(() => {
    const primaryPosition = firingUnit?.easting == null || firingUnit?.northing == null
      ? null
      : { easting: firingUnit.easting, northing: firingUnit.northing };
    return gunTableRows.map((row) => {
      const gunPositionInAol = projectGridDeltaToFrame(primaryPosition, row.position, azimuthOfLay);
      const burstPositionInGt = projectGridDeltaToFrame(primaryPosition, row.position, chartDirection);
      const convergedAdjust = invertFrameOffset(burstPositionInGt);
      const direction = row.polar?.directionMils ?? null;
      const deflection = direction == null || azimuthOfLay == null
        ? null
        : normalizeMils(baseDeflection + (azimuthOfLay - direction));
      return {
        ...row,
        gunPositionInAol,
        burstPositionInGt,
        convergedAdjust,
        direction,
        deflection,
        range: row.polar?.distanceMeters ?? null,
      };
    });
  }, [azimuthOfLay, baseDeflection, chartDirection, firingUnit?.easting, firingUnit?.northing, gunTableRows]);
  const targetCenter = useMemo(() => (
    cff?.targetEasting == null || cff?.targetNorthing == null
      ? null
      : { easting: cff.targetEasting, northing: cff.targetNorthing }
  ), [cff?.targetEasting, cff?.targetNorthing]);
  const linearTargetLength = Math.max(0, Number(linearInputs.targetLength) || 0);
  const linearLethalRadius = Math.max(0, Number(linearInputs.lethalRadius) || 0);
  const linearAimpointData = useMemo(() => {
    const count = gunRows.length;
    if (!targetCenter || effectiveTargetAttitude == null || plottingIndexMils == null || count === 0) {
      return { points: [], spacing: 0, coveredWidth: 0, shortCoverage: false };
    }

    const maxSpacing = count > 1 && linearTargetLength > 0 ? linearTargetLength / (count - 1) : 0;
    const doctrinalSpacing = linearLethalRadius > 0 ? linearLethalRadius : maxSpacing;
    const spacing = count > 1
      ? (maxSpacing > 0 ? Math.min(doctrinalSpacing || maxSpacing, maxSpacing) : doctrinalSpacing)
      : 0;
    const coveredWidth = count > 1 ? spacing * (count - 1) : 0;
    const shortCoverage = count > 1 && linearTargetLength > 0 && coveredWidth < linearTargetLength;
    const points = gunRows.map((row, index) => {
      const external = externalAimpointsByGun?.[row.gun] || null;
      const offset = external?.offset ?? ((index - (count - 1) / 2) * spacing);
      const position = external?.position
        || rec(targetCenter.easting, targetCenter.northing, effectiveTargetAttitude, offset);
      const frame = projectGridDeltaToFrame(targetCenter, position, plottingIndexMils);
      return {
        ...row,
        label: row.gun,
        plotLabel: `3-${row.gun}`,
        offset,
        position,
        along: frame?.range ?? 0,
        right: frame?.lateral ?? 0,
        radius: external?.radius ?? (linearLethalRadius / 2),
      };
    });
    return { points, spacing, coveredWidth, shortCoverage };
  }, [effectiveTargetAttitude, externalAimpointsByGun, gunRows, linearLethalRadius, linearTargetLength, plottingIndexMils, targetCenter]);
  const linearImpactLine = useMemo(() => {
    if (!targetCenter || effectiveTargetAttitude == null || plottingIndexMils == null || linearTargetLength <= 0) return null;
    const startPosition = rec(targetCenter.easting, targetCenter.northing, effectiveTargetAttitude, -linearTargetLength / 2);
    const endPosition = rec(targetCenter.easting, targetCenter.northing, effectiveTargetAttitude, linearTargetLength / 2);
    const start = projectGridDeltaToFrame(targetCenter, startPosition, plottingIndexMils);
    const end = projectGridDeltaToFrame(targetCenter, endPosition, plottingIndexMils);
    if (!start || !end) return null;
    return {
      start: { along: start.range, right: start.lateral },
      end: { along: end.range, right: end.lateral },
    };
  }, [effectiveTargetAttitude, linearTargetLength, plottingIndexMils, targetCenter]);
  const specialSheafImpactLine = useMemo(() => {
    if (!targetCenter || effectiveTargetAttitude == null || plottingIndexMils == null) return null;
    const startPosition = rec(targetCenter.easting, targetCenter.northing, effectiveTargetAttitude, -50);
    const endPosition = rec(targetCenter.easting, targetCenter.northing, effectiveTargetAttitude, 50);
    const start = projectGridDeltaToFrame(targetCenter, startPosition, plottingIndexMils);
    const end = projectGridDeltaToFrame(targetCenter, endPosition, plottingIndexMils);
    if (!start || !end) return null;
    return {
      start: { along: start.range, right: start.lateral },
      end: { along: end.range, right: end.lateral },
    };
  }, [effectiveTargetAttitude, plottingIndexMils, targetCenter]);
  const convergeAimpointData = useMemo(() => (
    gunRows.map((row) => ({
      ...row,
      label: row.gun,
      along: 0,
      right: 0,
      radius: 0,
      visible: false,
    }))
  ), [gunRows]);
  const linearGunRows = useMemo(() => (
    gunTableRows.map((row, index) => {
      const aimpoint = linearAimpointData.points[index] || null;
      const primaryPosition = firingUnit?.easting == null || firingUnit?.northing == null
        ? null
        : { easting: firingUnit.easting, northing: firingUnit.northing };
      const polar = row.position && aimpoint?.position
        ? pol(row.position.easting, row.position.northing, aimpoint.position.easting, aimpoint.position.northing)
        : null;
      const direction = polar?.directionMils ?? null;
      const deflection = direction == null || azimuthOfLay == null
        ? null
        : normalizeMils(baseDeflection + (azimuthOfLay - direction));
      const gunPositionAol = {
        range: Math.round(Number(row.rangeOffset) || 0),
        lateral: Math.round(Number(row.lateralOffset) || 0),
      };
      const currentGt = chartDirection != null
        ? projectGridDeltaToFrame(primaryPosition, row.position, chartDirection)
        : null;
      const aimpointGt = chartDirection != null && aimpoint?.position
        ? projectGridDeltaToFrame(targetCenter, aimpoint.position, chartDirection)
        : null;
      const aimpointFrame = aimpointGt
        ? {
            range: Math.round(Number(aimpointGt.range) || 0),
            lateral: Math.round(-(Number(aimpointGt.lateral) || 0)),
          }
        : null;
      const currentFrame = currentGt
        ? {
            range: Math.round(Number(currentGt.range) || 0),
            lateral: Math.round(-(Number(currentGt.lateral) || 0)),
          }
        : null;
      const linearAdjust = aimpointFrame && currentFrame
        ? {
            range: Math.round(aimpointFrame.range - currentFrame.range),
            lateral: Math.round(aimpointFrame.lateral - currentFrame.lateral),
          }
        : null;
      return {
        ...row,
        aimpoint,
        gunPositionAol,
        currentFrame,
        aimpointFrame,
        linearAdjust,
        direction,
        deflection,
        range: polar?.distanceMeters ?? null,
      };
    })
  ), [azimuthOfLay, baseDeflection, chartDirection, firingUnit?.easting, firingUnit?.northing, gunTableRows, linearAimpointData.points, targetCenter]);
  const specialSheafBursts = useMemo(() => {
    if (!targetCenter || chartDirection == null) return [];
    return gunRows.map((row) => {
      const saved = specialSheafBurstsByGun[row.gun] || {};
      const range = Number.isFinite(Number(saved.range)) ? Math.round(Number(saved.range)) : 0;
      const lateral = Number.isFinite(Number(saved.lateral)) ? Math.round(Number(saved.lateral)) : 0;
      const position = frameOffsetToGrid(targetCenter, chartDirection, { range, lateral });
      const frame = plottingIndexMils == null || !position
        ? null
        : projectGridDeltaToFrame(targetCenter, position, plottingIndexMils);
      return {
        ...row,
        label: row.gun,
        plotLabel: `B-${row.gun}`,
        range,
        lateral,
        position,
        along: frame?.range ?? range,
        right: frame?.lateral ?? -lateral,
        radius: linearLethalRadius / 2,
      };
    });
  }, [chartDirection, gunRows, linearLethalRadius, plottingIndexMils, specialSheafBurstsByGun, targetCenter]);
  const specialSheafGunRows = useMemo(() => (
    gunTableRows.map((row, index) => {
      const burst = specialSheafBursts[index] || null;
      const primaryPosition = firingUnit?.easting == null || firingUnit?.northing == null
        ? null
        : { easting: firingUnit.easting, northing: firingUnit.northing };
      const polar = row.position && burst?.position
        ? pol(row.position.easting, row.position.northing, burst.position.easting, burst.position.northing)
        : null;
      const direction = polar?.directionMils ?? null;
      const deflection = direction == null || azimuthOfLay == null
        ? null
        : normalizeMils(baseDeflection + (azimuthOfLay - direction));
      const gunPositionAol = {
        range: Math.round(Number(row.rangeOffset) || 0),
        lateral: Math.round(Number(row.lateralOffset) || 0),
      };
      const currentGt = chartDirection != null
        ? projectGridDeltaToFrame(primaryPosition, row.position, chartDirection)
        : null;
      const currentFrame = currentGt
        ? {
            range: Math.round(Number(currentGt.range) || 0),
            lateral: Math.round(-(Number(currentGt.lateral) || 0)),
          }
        : null;
      const aimpointFrame = burst
        ? {
            range: Math.round(Number(burst.range) || 0),
            lateral: Math.round(Number(burst.lateral) || 0),
          }
        : null;
      const specialSheafAdjust = aimpointFrame && currentFrame
        ? {
            range: Math.round(aimpointFrame.range - currentFrame.range),
            lateral: Math.round(aimpointFrame.lateral - currentFrame.lateral),
          }
        : null;
      return {
        ...row,
        aimpoint: burst ? { ...burst, position: burst.position } : null,
        burst,
        gunPositionAol,
        currentFrame,
        aimpointFrame,
        specialSheafAdjust,
        direction,
        deflection,
        range: polar?.distanceMeters ?? null,
      };
    })
  ), [azimuthOfLay, baseDeflection, chartDirection, firingUnit?.easting, firingUnit?.northing, gunTableRows, specialSheafBursts]);
  const boardPlotRows = useMemo(() => (
    isTargetAttitudeMode
      ? boardGunRows.map((row) => ({ ...row, plotLabel: `2-${row.gun}` }))
      : boardGunRows
  ), [boardGunRows, isTargetAttitudeMode]);
  const showConvergeAdjustLinks = !isTargetAttitudeMode && effectivePlotToTarget && chartDirection != null;
  const specialGunRows = isLinearMode ? linearGunRows : isSpecialSheafMode ? specialSheafGunRows : gunPlotRows;
  const geometryReady = Boolean(
    activeMission?.id
    && firingUnit
    && specialGunRows.length > 0
  );
  const primaryFiringConditionsResolved = useMemo(() => {
    const activeFc = activeMission?.computedData?.config || activeMission?.computedData || {};
    const primaryFc = primaryFiringConditions || {};
    return {
      weaponType: firstPresent(primaryFc.weaponType, activeFc.weaponType, activeMission?.computedData?.weaponType),
      charge: firstPresent(primaryFc.charge, primaryCharge, activeFc.charge, activeMission?.computedData?.charge),
      curve: firstPresent(primaryFc.curve, activeFc.curve, activeMission?.computedData?.curve, 0),
      projectile: firstPresent(primaryFc.projectile, activeFc.selectedShell, activeMission?.cff?.projectile),
      fuze: firstPresent(primaryFc.fuze, activeFc.selectedFuze, activeMission?.cff?.fuze),
    };
  }, [
    activeMission?.cff?.fuze,
    activeMission?.cff?.projectile,
    activeMission?.computedData,
    primaryCharge,
    primaryFiringConditions,
  ]);
  const metVePrimaryReady = Boolean(
    primaryFiringConditionsResolved.charge
    && primaryFiringConditionsResolved.weaponType
  );
  const chargeCheck = useMemo(() => {
    const primaryRaw = firstPresent(
      primaryFiringConditionsResolved.charge,
      primaryCharge
    );
    const primaryNormalized = normalizeChargeValue(primaryRaw);
    const base = {
      primaryCharge: primaryRaw || null,
      primaryDisplay: formatChargeDisplay(primaryRaw),
      sourceCharge: null,
      sourceDisplay: '',
      sourceLabel: 'SOURCE',
      chargeMatchState: 'not-applicable',
      blocksCompute: false,
    };

    if (correctionSourceMode === SPECIAL_CORRECTION_SOURCE_NONE) return base;
    if (correctionSourceMode === SPECIAL_CORRECTION_SOURCE_MET && metCorrectionSubtype === SPECIAL_CORRECTION_MET_VE) {
      return {
        ...base,
        sourceCharge: primaryRaw || null,
        sourceDisplay: primaryNormalized ? 'PRIMARY' : 'PRIMARY —',
        sourceLabel: 'SOURCE',
        chargeMatchState: primaryNormalized ? 'not-applicable' : 'missing',
        blocksCompute: false,
      };
    }

    let sourceRaw = null;
    if (correctionSourceMode === SPECIAL_CORRECTION_SOURCE_REGISTRATION) {
      const identity = getCorrectionIdentity(selectedSpecialRegCorr);
      sourceRaw = firstPresent(
        selectedSpecialRegCorr?.data?.firingConditions?.charge,
        identity?.formation?.charge,
        identity?.ucaret?.charge,
        selectedSpecialRegCorr?.charge
      );
    } else if (correctionSourceMode === SPECIAL_CORRECTION_SOURCE_MET && metCorrectionSubtype === SPECIAL_CORRECTION_SUBSEQUENT) {
      const identity = getCorrectionIdentity(selectedConcurrentRecord);
      sourceRaw = firstPresent(
        selectedConcurrentMeta?.firingConditions?.charge,
        selectedConcurrentMeta?.correctionIdentity?.formation?.charge,
        selectedConcurrentMeta?.regCorr?.data?.firingConditions?.charge,
        identity?.formation?.charge,
        identity?.ucaret?.charge,
        selectedConcurrentRecord?.charge
      );
    }

    const sourceNormalized = normalizeChargeValue(sourceRaw);
    const state = !primaryNormalized || !sourceNormalized
      ? 'missing'
      : primaryNormalized === sourceNormalized
        ? 'match'
        : 'mismatch';
    return {
      ...base,
      sourceCharge: sourceRaw || null,
      sourceDisplay: formatChargeDisplay(sourceRaw),
      chargeMatchState: state,
      blocksCompute: state === 'mismatch',
    };
  }, [
    correctionSourceMode,
    metCorrectionSubtype,
    primaryCharge,
    primaryFiringConditionsResolved.charge,
    selectedConcurrentMeta,
    selectedConcurrentRecord,
    selectedSpecialRegCorr,
  ]);
  const regCorrectionFactorsMissing = Boolean(
    correctionSourceMode === SPECIAL_CORRECTION_SOURCE_REGISTRATION
    && selectedSpecialRegCorr
    && !selectedSpecialRegFactors.complete
  );
  const batchReady = Boolean(
    geometryReady
    && !chargeCheck.blocksCompute
    && (
      correctionSourceMode === SPECIAL_CORRECTION_SOURCE_NONE
      || (correctionSourceMode === SPECIAL_CORRECTION_SOURCE_REGISTRATION && selectedSpecialRegCorr && selectedSpecialRegFactors.complete)
      || (
        correctionSourceMode === SPECIAL_CORRECTION_SOURCE_MET
        && metCorrectionSubtype === SPECIAL_CORRECTION_MET_VE
        && metVeMetMsg
        && metVePrimaryReady
      )
      || (
        correctionSourceMode === SPECIAL_CORRECTION_SOURCE_MET
        && metCorrectionSubtype === SPECIAL_CORRECTION_SUBSEQUENT
        && selectedConcurrentRecord
        && selectedConcurrentReport
        && subMetMsg
      )
    )
  );

  const reportKey = useCallback((runId, gun, stage) => `${runId}:${gun}:${stage}`, []);
  const handleConcurrentReport = useCallback((runId, gun, values) => {
    if (!runId || !gun || !values) return;
    const key = reportKey(runId, gun, 'concurrent');
    setReportedConcurrent((prev) => {
      const old = prev[key];
      if (
        old?.posDfCorr?.value === values?.posDfCorr?.value
        && old?.posVe?.value === values?.posVe?.value
        && old?.posFuzeCorr?.value === values?.posFuzeCorr?.value
      ) return prev;
      return { ...prev, [key]: values };
    });
  }, [reportKey]);
  const handleTotalReport = useCallback((runId, gun, values) => {
    if (!runId || !gun || !values) return;
    const key = reportKey(runId, gun, 'subsequent');
    setReportedTotals((prev) => {
      const old = prev[key];
      if (
        old?.totRangeCorr?.value === values?.totRangeCorr?.value
        && old?.totDfCorr?.value === values?.totDfCorr?.value
        && old?.totFuzeCorr?.value === values?.totFuzeCorr?.value
      ) return prev;
      return { ...prev, [key]: values };
    });
  }, [reportKey]);
  const getSubPropTemp = useCallback((gun) => {
    const value = subPropTempsByGun?.[gun];
    return value == null ? '' : String(value);
  }, [subPropTempsByGun]);
  const handleSubPropTempChange = useCallback((gun, value) => {
    setSubPropTempsByGun((prev) => ({ ...prev, [gun]: value }));
    setPendingSubsequentRunId('');
    setPendingAutoSaveRunId('');
    subsequentRunRef.current = '';
  }, []);
  const handleSpecialSheafBurstChange = useCallback((gun, burst) => {
    if (!gun || !burst) return;
    setSpecialSheafBurstsByGun((prev) => ({
      ...prev,
      [gun]: {
        range: Math.round(Number(burst.range) || 0),
        lateral: Math.round(Number(burst.lateral) || 0),
      },
    }));
    setPendingSubsequentRunId('');
    setPendingAutoSaveRunId('');
    subsequentRunRef.current = '';
  }, []);
  const getConcurrentReportGun = useCallback((row) => row?.concurrentReportGun ?? row?.concurrent?.meta?.specialCorrection?.sourceGun ?? row?.gun, []);
  const getConcurrentReport = useCallback((row) => {
    if (!row?.runId) return null;
    return reportedConcurrent[reportKey(row.runId, getConcurrentReportGun(row), 'concurrent')]
      || row?.concurrent?.meta?.concurrentMetValues
      || row?.concurrent?.meta?.specialCorrection?.concurrentMetValues
      || getConcurrentRecordValues(row?.concurrent ? { computeMeta: row.concurrent.meta, concurrentMetValues: row.concurrent.meta?.concurrentMetValues } : null);
  }, [getConcurrentReportGun, reportedConcurrent, reportKey]);

  useEffect(() => {
    loadedBatchRef.current = '';
    setManualModeSelection(false);
    setManualCorrectionPolicySelection(false);
  }, [activeMission?.id, activeSpecialFiringPointId, activeSpecialFiringUnitId]);

  const currentCorrectionPolicySnapshot = useMemo(() => ({
    sourceMode: correctionSourceMode,
    metSubtype: correctionSourceMode === SPECIAL_CORRECTION_SOURCE_MET ? metCorrectionSubtype : null,
    registrationCorrectionId: correctionSourceMode === SPECIAL_CORRECTION_SOURCE_REGISTRATION ? selectedSpecialRegCorrId : null,
    concurrentRecordId: correctionSourceMode === SPECIAL_CORRECTION_SOURCE_MET && metCorrectionSubtype === SPECIAL_CORRECTION_SUBSEQUENT ? selectedConcurrentRecordId : null,
    metMessageId: correctionSourceMode === SPECIAL_CORRECTION_SOURCE_MET
      ? (metCorrectionSubtype === SPECIAL_CORRECTION_MET_VE ? metVeMetMsgId : subMetMsgId)
      : null,
  }), [
    correctionSourceMode,
    metCorrectionSubtype,
    metVeMetMsgId,
    selectedConcurrentRecordId,
    selectedSpecialRegCorrId,
    subMetMsgId,
  ]);
  const currentGeometryKey = useMemo(() => stableJsonStringify({
    mode: specialMode,
    firingUnitId: activeSpecialFiringUnitId || null,
    firingPointId: activeSpecialFiringPointId || null,
    linearInputs: specialMode === 'linear' ? {
      targetAttitude: linearInputs.targetAttitude ?? '',
      targetLength: linearInputs.targetLength ?? '',
      lethalRadius: linearInputs.lethalRadius ?? '',
      effectiveTargetAttitude,
    } : null,
    specialSheafInputs: specialMode === 'specialSheaf' ? {
      targetAttitude: linearInputs.targetAttitude ?? '',
      lethalRadius: linearInputs.lethalRadius ?? '',
      effectiveTargetAttitude,
    } : null,
    specialSheafBurstsByGun: specialMode === 'specialSheaf' ? specialSheafBurstsByGun : null,
  }), [
    activeSpecialFiringPointId,
    activeSpecialFiringUnitId,
    effectiveTargetAttitude,
    linearInputs.lethalRadius,
    linearInputs.targetAttitude,
    linearInputs.targetLength,
    specialMode,
    specialSheafBurstsByGun,
  ]);
  const latestDedicatedBatch = useMemo(() => {
    const batches = Array.isArray(dedicatedSpecialBatches) ? dedicatedSpecialBatches : [];
    return batches
      .filter((batch) => !manualModeSelection || normalizeSpecialMode(batch.specialMode || batch.mode) === specialMode)
      .sort((a, b) => new Date(b.savedAt || b.createdAt || 0) - new Date(a.savedAt || a.createdAt || 0))[0] || null;
  }, [dedicatedSpecialBatches, manualModeSelection, specialMode]);
  const matchingDedicatedBatch = useMemo(() => {
    const batches = Array.isArray(dedicatedSpecialBatches) ? dedicatedSpecialBatches : [];
    return batches
      .filter((batch) => normalizeSpecialMode(batch.specialMode || batch.mode) === specialMode)
      .filter((batch) => dedicatedBatchMatchesPolicy(batch, currentCorrectionPolicySnapshot))
      .sort((a, b) => new Date(b.savedAt || b.createdAt || 0) - new Date(a.savedAt || a.createdAt || 0))[0] || null;
  }, [currentCorrectionPolicySnapshot, dedicatedSpecialBatches, specialMode]);
  const legacyLatestSavedBatch = useMemo(() => {
    return getLatestSpecialCorrectionBatch(activeMission, metRecords, {
      mode: manualModeSelection ? specialMode : null,
      firingUnitId: activeSpecialFiringUnitId,
      firingPointId: activeSpecialFiringPointId,
    });
  }, [activeMission?.id, activeSpecialFiringPointId, activeSpecialFiringUnitId, manualModeSelection, metRecords, specialMode]);
  const legacyMatchingSavedBatch = useMemo(() => (
    getLatestSpecialCorrectionBatch(activeMission, metRecords, {
      mode: specialMode,
      policy: currentCorrectionPolicySnapshot,
      firingUnitId: activeSpecialFiringUnitId,
      firingPointId: activeSpecialFiringPointId,
    })
  ), [activeMission?.id, activeSpecialFiringPointId, activeSpecialFiringUnitId, currentCorrectionPolicySnapshot, metRecords, specialMode]);
  const latestSavedBatch = latestDedicatedBatch || legacyLatestSavedBatch;
  const matchingSavedBatch = matchingDedicatedBatch || legacyMatchingSavedBatch;
  const displaySavedBatch = manualCorrectionPolicySelection ? matchingSavedBatch : latestSavedBatch;
  const firingPointEvidenceStale = isSpecialFiringPointStale(displaySavedBatch?.firingPointId, activeSpecialFiringPointId);
  const dedicatedGeometryStale = Boolean(
    displaySavedBatch?.id
    && displaySavedBatch?.geometryKey
    && currentGeometryKey
    && String(displaySavedBatch.geometryKey) !== String(currentGeometryKey)
  );
  const correctionPolicyEvidenceStale = Boolean(
    displaySavedBatch
    && manualCorrectionPolicySelection
    && (
      displaySavedBatch?.id
        ? !dedicatedBatchMatchesPolicy(displaySavedBatch, currentCorrectionPolicySnapshot)
        : !specialCorrectionPolicyMatchesBatch(displaySavedBatch, currentCorrectionPolicySnapshot)
    )
  );
  const metTemperatureEvidenceStale = isLegacyBadMetVeBatch(displaySavedBatch);
  const specialEvidenceStale = firingPointEvidenceStale
    || correctionPolicyEvidenceStale
    || dedicatedGeometryStale
    || metTemperatureEvidenceStale;
  const matchingSummary = useMemo(() => (
    matchingSavedBatch?.id
      ? buildSpecialCorrectionSummaryFromDedicatedBatch(matchingSavedBatch)
      : buildSpecialCorrectionSummaryFromBatch(matchingSavedBatch)
  ), [matchingSavedBatch]);
  const latestSummary = useMemo(() => (
    latestSavedBatch?.id
      ? buildSpecialCorrectionSummaryFromDedicatedBatch(latestSavedBatch)
      : buildSpecialCorrectionSummaryFromBatch(latestSavedBatch)
  ), [latestSavedBatch]);
  const appliedDedicatedSummary = useMemo(() => (
    dedicatedSpecialApplied?.batch
      ? buildSpecialCorrectionSummaryFromDedicatedBatch(dedicatedSpecialApplied.batch)
      : null
  ), [dedicatedSpecialApplied]);
  const appliedSpecialCorrection = activeMission?.computedData?.config?.specialCorrectionApplied || null;
  const canApplyMatchingBatch = Boolean(matchingSavedBatch && !specialEvidenceStale);

  async function handleApplyCurrentBatch() {
    if (!activeMission?.id) return null;
    if (!matchingSavedBatch) {
      toast.error('ต้อง Compute source นี้ก่อน Apply');
      return null;
    }
    if (specialEvidenceStale) {
      toast.error('NEED COMPUTE');
      return null;
    }
    if (matchingSavedBatch.id) {
      const { data } = await api.put(`/missions/${activeMission.id}/special-corrections/apply`, {
        batchId: matchingSavedBatch.id,
        firingUnitId: matchingSavedBatch.firingUnitId || activeSpecialFiringUnitId || null,
        firingPointId: matchingSavedBatch.firingPointId || activeSpecialFiringPointId || null,
      });
      await refreshDedicatedSpecialCorrections();
      toast.success('Apply Special Correction แล้ว');
      return data;
    }
    const appliedAt = new Date().toISOString();
    const applied = {
      batchId: matchingSavedBatch.batchId,
      missionId: activeMission.id,
      firingUnitId: matchingSavedBatch.firingUnitId || activeSpecialFiringUnitId || null,
      firingPointId: matchingSavedBatch.firingPointId || activeSpecialFiringPointId || null,
      specialMode: matchingSavedBatch.mode,
      correctionPolicy: matchingSavedBatch.correctionPolicy || currentCorrectionPolicySnapshot,
      appliedAt,
    };
    const baseComputedData = activeMission.computedData && typeof activeMission.computedData === 'object'
      ? activeMission.computedData
      : {};
    const computedData = {
      ...baseComputedData,
      config: {
        ...(baseComputedData.config || {}),
        specialCorrectionEnabled: true,
        specialCorrectionApplied: applied,
      },
    };
    await api.put(`/missions/${activeMission.id}/computed`, {
      computedData,
      firingUnitId: activeSpecialFiringUnitId,
      firingPointId: activeSpecialFiringPointId,
    });
    toast.success('Apply Special Correction แล้ว');
    return applied;
  }

  useEffect(() => {
    if (!displaySavedBatch || !activeMission?.id) return;
    const restoreKey = `${activeMission.id}:${displaySavedBatch.id || displaySavedBatch.batchId}:${displaySavedBatch.savedAt || ''}`;
    if (loadedBatchRef.current === restoreKey) return;

    if (displaySavedBatch.id) {
      const summary = buildSpecialCorrectionSummaryFromDedicatedBatch(displaySavedBatch);
      const summaryRows = summary?.rows || [];
      if (!summaryRows.length) return;
      const batchMode = normalizeSpecialMode(displaySavedBatch.specialMode || displaySavedBatch.mode);
      const savedLinearInputs = displaySavedBatch.linearInputs || displaySavedBatch.metadata?.linearInputs || {};
      const savedSpecialSheafInputs = displaySavedBatch.specialSheafInputs || displaySavedBatch.metadata?.specialSheafInputs || savedLinearInputs || {};
      const savedBursts = displaySavedBatch.specialSheafBurstsByGun || displaySavedBatch.metadata?.specialSheafBurstsByGun || {};
      const baseByGun = new Map(specialGunRows.map((row) => [Number(row.gun), row]));
      const runId = displaySavedBatch.id;
      const commonReport = displaySavedBatch.subsMetCorrSource?.posConstants
        || displaySavedBatch.metadata?.concurrentMetValues
        || null;
      const sourceGun = Number(displaySavedBatch.metadata?.sourceGun)
        || Number(summaryRows.find((row) => row.isPrimaryGun)?.gun)
        || Number(summaryRows[0]?.gun)
        || 1;

      const restoredRows = summaryRows.map((summaryRow) => {
        const result = summaryRow.result || {};
        const metadata = result.metadata || {};
        const sc = metadata.specialCorrection || metadata.subsequentMeta?.specialCorrection || {};
        const gun = Number(summaryRow.gun);
        const base = baseByGun.get(gun) || {};
        const finalData = summaryRow.finalData || result.finalData || sc.finalData || null;
        const gunDirection = sc.gunDirectionToAimpoint || {};
        const range = gunDirection.range ?? finalData?.chartRange ?? finalData?.range ?? base.range ?? null;
        const deflection = gunDirection.deflection ?? finalData?.chartDeflection ?? base.deflection ?? null;
        const direction = gunDirection.direction ?? finalData?.direction ?? base.direction ?? null;
        const subsequentMeta = metadata.subsequentMeta || {
          ...metadata,
          specialCorrection: sc,
          totalCorrections: result.totalCorrections || sc.totalCorrections || result.totalCorrections,
          firingConditions: displaySavedBatch.firingConditions || {},
        };
        return {
          ...base,
          gun,
          runId,
          mvv: sc.gunMvv ?? metadata.avgMvv ?? result.avgMvv ?? base.mvv,
          isPrimaryGun: base.isPrimaryGun || gun === sourceGun,
          position: sc.gunPosition || base.position || null,
          aimpoint: sc.aimpoint ? { ...(base.aimpoint || {}), position: sc.aimpoint } : base.aimpoint,
          gunPositionInAol: sc.gunPositionInAol || summaryRow.gunPosition || base.gunPositionInAol,
          burstPositionInGt: sc.burstPositionInGt || base.burstPositionInGt,
          convergedAdjust: sc.convergedAdjust || summaryRow.convergeAdjust || base.convergedAdjust,
          gunPositionAol: sc.gunPositionAol || summaryRow.gunPosition || base.gunPositionAol,
          currentFrame: sc.currentFrame || summaryRow.currentFrame || base.currentFrame,
          aimpointFrame: sc.aimpointFrame || summaryRow.aimpointFrame || base.aimpointFrame,
          linearAdjust: sc.linearAdjust || summaryRow.linearAdjust || base.linearAdjust,
          specialSheafAdjust: sc.specialSheafAdjust || summaryRow.specialSheafAdjust || base.specialSheafAdjust,
          burst: sc.specialSheafBurst || summaryRow.specialSheafBurst || base.burst,
          direction,
          deflection,
          range,
          subsequentPolar: { directionMils: direction, distanceMeters: range },
          subsequentChartDeflection: deflection,
          concurrentMvv: metadata.concurrentMeta?.avgMvv ?? metadata.concurrentMeta?.batteryMvv ?? null,
          concurrentReportGun: sourceGun,
          concurrent: metadata.concurrentMeta || commonReport
            ? { result: metadata.concurrentResult || null, meta: { ...(metadata.concurrentMeta || {}), concurrentMetValues: commonReport } }
            : null,
          subsequent: { result: metadata.subsequentResult || result, meta: subsequentMeta },
          finalData,
          restoredFromBatch: true,
        };
      }).filter((row) => row.gun);

      const nextTotals = {};
      summaryRows.forEach((summaryRow) => {
        const result = summaryRow.result || {};
        const metadata = result.metadata || {};
        const sc = metadata.specialCorrection || metadata.subsequentMeta?.specialCorrection || {};
        const totals = result.totalCorrections || metadata.totalCorrections || metadata.metVeTotals || sc.totalCorrections || summaryRow.totalCorrections;
        if (summaryRow.gun && totals) nextTotals[reportKey(runId, summaryRow.gun, 'subsequent')] = totals;
      });
      const nextConcurrent = {};
      if (commonReport) nextConcurrent[reportKey(runId, sourceGun, 'concurrent')] = commonReport;
      const nextSubTemps = {};
      summaryRows.forEach((summaryRow) => {
        const metadata = summaryRow.result?.metadata || {};
        const sc = metadata.specialCorrection || metadata.subsequentMeta?.specialCorrection || {};
        if (!summaryRow.gun) return;
        nextSubTemps[summaryRow.gun] = sc.gunMetInputs?.subPropellantTempF == null
          ? ''
          : String(sc.gunMetInputs.subPropellantTempF);
      });

      suppressResetRef.current = true;
      const shouldRestoreBatchModeState = !controlledSpecialMode
        || normalizeSpecialMode(controlledSpecialMode) === batchMode;
      if (!controlledSpecialMode && !manualModeSelection) setSpecialMode(batchMode);
      if (shouldRestoreBatchModeState) {
        if (batchMode === 'linear') {
          setSpecialSheafBurstsByGun({});
          if (!controlledLinearInputs) {
            setLinearInputs({
              targetAttitude: savedLinearInputs.targetAttitude ?? savedLinearInputs.effectiveTargetAttitude ?? '',
              targetLength: savedLinearInputs.targetLength ?? 150,
              lethalRadius: savedLinearInputs.lethalRadius ?? 30,
            });
          }
        } else if (batchMode === 'specialSheaf') {
          if (!controlledLinearInputs) {
            setLinearInputs((next) => ({
              ...next,
              targetAttitude: savedSpecialSheafInputs.targetAttitude ?? savedSpecialSheafInputs.effectiveTargetAttitude ?? '',
              lethalRadius: savedSpecialSheafInputs.lethalRadius ?? 30,
            }));
          }
          setSpecialSheafBurstsByGun(savedBursts || {});
        } else {
          setSpecialSheafBurstsByGun({});
        }
      }

      const restoredPolicy = dedicatedBatchPolicy(displaySavedBatch);
      const restoredSourceMode = restoredPolicy.sourceMode;
      const restoredMetSubtype = restoredPolicy.metSubtype;
      if (!manualCorrectionPolicySelection) {
        setCorrectionSourceMode(restoredSourceMode);
        setMetCorrectionSubtype(restoredMetSubtype);
        setSelectedSpecialRegCorrId(restoredPolicy.registrationCorrectionId || '');
        setMetVeMetMsgId(restoredMetSubtype === SPECIAL_CORRECTION_MET_VE ? restoredPolicy.metMessageId || '' : '');
        setSelectedConcurrentRecordId(restoredMetSubtype === SPECIAL_CORRECTION_SUBSEQUENT ? restoredPolicy.concurrentRecordId || '' : '');
        setSubMetMsgId(restoredMetSubtype === SPECIAL_CORRECTION_SUBSEQUENT ? restoredPolicy.metMessageId || '' : '');
      } else if (restoredSourceMode === correctionSourceMode) {
        if (
          restoredSourceMode === SPECIAL_CORRECTION_SOURCE_REGISTRATION
          && !selectedSpecialRegCorrId
          && restoredPolicy.registrationCorrectionId
        ) {
          setSelectedSpecialRegCorrId(restoredPolicy.registrationCorrectionId);
        }
        if (
          restoredSourceMode === SPECIAL_CORRECTION_SOURCE_MET
          && restoredMetSubtype === metCorrectionSubtype
          && restoredMetSubtype === SPECIAL_CORRECTION_MET_VE
          && !metVeMetMsgId
          && restoredPolicy.metMessageId
        ) {
          setMetVeMetMsgId(restoredPolicy.metMessageId);
        }
        if (
          restoredSourceMode === SPECIAL_CORRECTION_SOURCE_MET
          && restoredMetSubtype === metCorrectionSubtype
          && restoredMetSubtype === SPECIAL_CORRECTION_SUBSEQUENT
        ) {
          if (!selectedConcurrentRecordId && restoredPolicy.concurrentRecordId) {
            setSelectedConcurrentRecordId(restoredPolicy.concurrentRecordId);
          }
          if (!subMetMsgId && restoredPolicy.metMessageId) {
            setSubMetMsgId(restoredPolicy.metMessageId);
          }
        }
      }
      setSpecialResults(restoredRows);
      setReportedConcurrent(nextConcurrent);
      setReportedTotals(nextTotals);
      setSubPropTempsByGun(nextSubTemps);
      setPendingSubsequentRunId('');
      subsequentRunRef.current = '';
      loadedBatchRef.current = restoreKey;
      window.setTimeout(() => {
        suppressResetRef.current = false;
      }, 0);
      return;
    }

    const subsequentRecords = displaySavedBatch.records
      .filter((record) => record.mode === 'special-subsequent')
      .sort((a, b) => {
        const gunA = Number(a.computeMeta?.specialCorrection?.gun) || 0;
        const gunB = Number(b.computeMeta?.specialCorrection?.gun) || 0;
        return gunA - gunB;
      });
    if (!subsequentRecords.length) return;

    const concurrentRecords = displaySavedBatch.records.filter((record) => record.mode === 'special-concurrent');
    const firstSubMeta = subsequentRecords[0]?.computeMeta || {};
    const firstSubSc = firstSubMeta.specialCorrection || {};
    const sourceGun = Number(firstSubSc.sourceGun || firstSubMeta.sourceConcurrentRecord?.id?.match(/gun-(\d+)/)?.[1]) || Number(firstSubSc.gun) || 1;
    const sourceConcurrentRecordId = firstSubSc.sourceConcurrentRecordId || firstSubSc.sourceConcurrent?.recordId || firstSubMeta.sourceConcurrentRecord?.id || null;
    const originalConcurrentRecord = sourceConcurrentRecordId
      ? (metRecords || []).find((record) => record.id === sourceConcurrentRecordId && record.mode === 'concurrent')
      : null;
    const sourceConcurrentRecord = originalConcurrentRecord
      || concurrentRecords.find((record) => Number(record.computeMeta?.specialCorrection?.sourceGun || record.computeMeta?.specialCorrection?.gun) === sourceGun)
      || concurrentRecords[0]
      || null;
    const concurrentMeta = sourceConcurrentRecord?.computeMeta || subsequentRecords[0]?.computeMeta?.sourceConcurrentRecord || firstSubMeta;
    const concurrentReport = sourceConcurrentRecord?.computeMeta?.concurrentMetValues
      || sourceConcurrentRecord?.computeMeta?.specialCorrection?.concurrentMetValues
      || null;
    const synthesizeConcurrentReport = (meta) => {
      const pos = meta?.posConstants || {};
      const display = meta?.posConstantsDisplay || {};
      if (!Object.keys(pos).length && !Object.keys(display).length) return null;
      return {
        posDfCorr: { value: pos.posDfCorr, display: display.posDfCorr || (pos.posDfCorr == null ? undefined : signed(pos.posDfCorr, 0)) },
        posVe: { value: pos.posVe, display: display.posVe || (pos.posVe == null ? undefined : signed(pos.posVe, 1)) },
        posFuzeCorr: { value: pos.posFuzeCorr, display: display.posFuzeCorr || (pos.posFuzeCorr == null ? undefined : signed(pos.posFuzeCorr, 1)) },
      };
    };
    const commonReport = concurrentReport
      || firstSubSc.concurrentMetValues
      || firstSubMeta.concurrentMetValues
      || synthesizeConcurrentReport(firstSubMeta);

    const batchMode = normalizeSpecialMode(displaySavedBatch.mode);
    const savedLinearInputs = displaySavedBatch.linearInputs || {};
    const savedSpecialSheafInputs = displaySavedBatch.specialSheafInputs || savedLinearInputs || {};
    const baseByGun = new Map(specialGunRows.map((row) => [Number(row.gun), row]));
    const runId = displaySavedBatch.batchId;
    const restoredRows = subsequentRecords.map((record) => {
      const meta = record.computeMeta || {};
      const sc = meta.specialCorrection || {};
      const gun = Number(sc.gun) || Number(record.regLabel?.match(/กบ\.(\d+)/)?.[1]) || 0;
      const base = baseByGun.get(gun) || {};
      const finalData = sc.finalData || meta.finalData || record.computeResult?.result || null;
      const gunDirection = sc.gunDirectionToAimpoint || {};
      const range = gunDirection.range ?? finalData?.chartRange ?? sc.chartRange ?? meta.chartRange ?? base.range ?? null;
      const deflection = gunDirection.deflection ?? finalData?.chartDeflection ?? sc.chartDeflection ?? base.deflection ?? null;
      const direction = gunDirection.direction ?? finalData?.direction ?? base.direction ?? null;
      return {
        ...base,
        gun,
        runId,
        mvv: meta.avgMvv ?? record.avgMvv ?? base.mvv,
        isPrimaryGun: base.isPrimaryGun || gun === sourceGun,
        position: sc.gunPosition || base.position || null,
        aimpoint: sc.aimpoint ? { ...(base.aimpoint || {}), position: sc.aimpoint } : base.aimpoint,
        gunPositionInAol: sc.gunPositionInAol || base.gunPositionInAol,
        burstPositionInGt: sc.burstPositionInGt || base.burstPositionInGt,
        convergedAdjust: sc.convergedAdjust || base.convergedAdjust,
        gunPositionAol: sc.gunPositionAol || base.gunPositionAol,
        currentFrame: sc.currentFrame || base.currentFrame,
        aimpointFrame: sc.aimpointFrame || base.aimpointFrame,
        linearAdjust: sc.linearAdjust || base.linearAdjust,
        specialSheafAdjust: sc.specialSheafAdjust || base.specialSheafAdjust,
        burst: sc.specialSheafBurst || base.burst,
        direction,
        deflection,
        range,
        subsequentPolar: { directionMils: direction, distanceMeters: range },
        subsequentChartDeflection: deflection,
        concurrentMvv: concurrentMeta?.avgMvv ?? concurrentMeta?.batteryMvv ?? null,
        concurrentReportGun: sourceGun,
        concurrent: sourceConcurrentRecord
          ? { result: sourceConcurrentRecord.computeResult, meta: sourceConcurrentRecord.computeMeta }
          : { result: record.computeResult, meta: concurrentMeta },
        subsequent: { result: record.computeResult, meta },
        finalData,
        restoredFromBatch: true,
      };
    }).filter((row) => row.gun);

    const nextTotals = {};
    subsequentRecords.forEach((record) => {
      const meta = record.computeMeta || {};
      const sc = meta.specialCorrection || {};
      const gun = Number(sc.gun) || Number(record.regLabel?.match(/กบ\.(\d+)/)?.[1]);
      if (!gun) return;
      const totals = meta.totalCorrections || meta.metVeTotals || sc.totalCorrections;
      if (totals) nextTotals[reportKey(runId, gun, 'subsequent')] = totals;
    });
    const nextConcurrent = {};
    if (commonReport) nextConcurrent[reportKey(runId, sourceGun, 'concurrent')] = commonReport;
    const nextSubTemps = {};
    subsequentRecords.forEach((record) => {
      const meta = record.computeMeta || {};
      const sc = meta.specialCorrection || {};
      const gun = Number(sc.gun) || Number(record.regLabel?.match(/กบ\.(\d+)/)?.[1]);
      if (!gun) return;
      nextSubTemps[gun] = sc.gunMetInputs?.subPropellantTempF == null
        ? ''
        : String(sc.gunMetInputs.subPropellantTempF);
    });

    suppressResetRef.current = true;
    const shouldRestoreBatchModeState = !controlledSpecialMode
      || normalizeSpecialMode(controlledSpecialMode) === batchMode;
    if (!controlledSpecialMode && !manualModeSelection) {
      setSpecialMode(batchMode);
    }
    if (shouldRestoreBatchModeState) {
      if (batchMode === 'linear') {
        setSpecialSheafBurstsByGun({});
        if (!controlledLinearInputs) {
          setLinearInputs({
            targetAttitude: savedLinearInputs.targetAttitude ?? savedLinearInputs.effectiveTargetAttitude ?? '',
            targetLength: savedLinearInputs.targetLength ?? 150,
            lethalRadius: savedLinearInputs.lethalRadius ?? 30,
          });
        }
      } else if (batchMode === 'specialSheaf') {
        if (!controlledLinearInputs) {
          setLinearInputs((next) => ({
            ...next,
            targetAttitude: savedSpecialSheafInputs.targetAttitude ?? savedSpecialSheafInputs.effectiveTargetAttitude ?? '',
            lethalRadius: savedSpecialSheafInputs.lethalRadius ?? 30,
          }));
        }
        const nextBursts = {};
        subsequentRecords.forEach((record) => {
          const sc = record.computeMeta?.specialCorrection || {};
          const gun = Number(sc.gun) || Number(record.regLabel?.match(/กบ\.(\d+)/)?.[1]);
          if (!gun || !sc.specialSheafBurst) return;
          nextBursts[gun] = {
            range: Number(sc.specialSheafBurst.range) || 0,
            lateral: Number(sc.specialSheafBurst.lateral) || 0,
          };
        });
        setSpecialSheafBurstsByGun(nextBursts);
      } else {
        setSpecialSheafBurstsByGun({});
      }
    }
    const restoredPolicy = firstSubSc.correctionPolicy || {};
    const restoredSourceMode = [SPECIAL_CORRECTION_SOURCE_NONE, SPECIAL_CORRECTION_SOURCE_REGISTRATION, SPECIAL_CORRECTION_SOURCE_MET].includes(restoredPolicy.sourceMode)
      ? restoredPolicy.sourceMode
      : (firstSubMeta.mode === SPECIAL_CORRECTION_MET_VE ? SPECIAL_CORRECTION_SOURCE_MET : SPECIAL_CORRECTION_SOURCE_MET);
    const restoredMetSubtype = restoredSourceMode === SPECIAL_CORRECTION_SOURCE_MET
      ? (restoredPolicy.metSubtype === SPECIAL_CORRECTION_MET_VE ? SPECIAL_CORRECTION_MET_VE : SPECIAL_CORRECTION_SUBSEQUENT)
      : SPECIAL_CORRECTION_SUBSEQUENT;
    if (!manualCorrectionPolicySelection) {
      setCorrectionSourceMode(restoredSourceMode);
      setMetCorrectionSubtype(restoredMetSubtype);
      setSelectedSpecialRegCorrId(restoredPolicy.registrationCorrectionId || (restoredSourceMode === SPECIAL_CORRECTION_SOURCE_REGISTRATION ? firstSubMeta.regCorrectionId || '' : ''));
      setMetVeMetMsgId(restoredMetSubtype === SPECIAL_CORRECTION_MET_VE ? restoredPolicy.metMessageId || firstSubMeta.metMessageId || '' : '');
      setSelectedRegCorrId(firstSubMeta.regCorrectionId || restoredPolicy.sourceIdentities?.registration?.source?.registrationCorrectionId || '');
      setSelectedConcurrentRecordId(originalConcurrentRecord?.id || '');
      setSubMetMsgId(restoredMetSubtype === SPECIAL_CORRECTION_SUBSEQUENT ? restoredPolicy.metMessageId || firstSubMeta.metMessageId || '' : '');
    }
    setSpecialResults(restoredRows);
    setReportedConcurrent(nextConcurrent);
    setReportedTotals(nextTotals);
    setSubPropTempsByGun(nextSubTemps);
    setPendingSubsequentRunId('');
    subsequentRunRef.current = '';
    loadedBatchRef.current = restoreKey;
    window.setTimeout(() => {
      suppressResetRef.current = false;
    }, 0);
  }, [
    activeMission?.id,
    correctionSourceMode,
    controlledLinearInputs,
    controlledSpecialMode,
    displaySavedBatch,
    manualCorrectionPolicySelection,
    manualModeSelection,
    metCorrectionSubtype,
    metRecords,
    metVeMetMsgId,
    reportKey,
    selectedConcurrentRecordId,
    selectedSpecialRegCorrId,
    specialGunRows,
    subMetMsgId,
  ]);

  useEffect(() => {
    if (!displaySavedBatch?.id || !manualCorrectionPolicySelection) return;
    const restoredPolicy = dedicatedBatchPolicy(displaySavedBatch);
    if (restoredPolicy.sourceMode !== correctionSourceMode) return;

    if (
      restoredPolicy.sourceMode === SPECIAL_CORRECTION_SOURCE_REGISTRATION
      && !selectedSpecialRegCorrId
      && restoredPolicy.registrationCorrectionId
    ) {
      setSelectedSpecialRegCorrId(restoredPolicy.registrationCorrectionId);
      return;
    }

    if (restoredPolicy.sourceMode !== SPECIAL_CORRECTION_SOURCE_MET) return;
    if (restoredPolicy.metSubtype !== metCorrectionSubtype) return;

    if (
      restoredPolicy.metSubtype === SPECIAL_CORRECTION_MET_VE
      && !metVeMetMsgId
      && restoredPolicy.metMessageId
    ) {
      setMetVeMetMsgId(restoredPolicy.metMessageId);
      return;
    }

    if (restoredPolicy.metSubtype === SPECIAL_CORRECTION_SUBSEQUENT) {
      if (!selectedConcurrentRecordId && restoredPolicy.concurrentRecordId) {
        setSelectedConcurrentRecordId(restoredPolicy.concurrentRecordId);
      }
      if (!subMetMsgId && restoredPolicy.metMessageId) {
        setSubMetMsgId(restoredPolicy.metMessageId);
      }
    }
  }, [
    correctionSourceMode,
    displaySavedBatch,
    manualCorrectionPolicySelection,
    metCorrectionSubtype,
    metVeMetMsgId,
    selectedConcurrentRecordId,
    selectedSpecialRegCorrId,
    subMetMsgId,
  ]);

  async function fetchTableBundle(fc) {
    const { data: tables } = await api.get('/firing-tables', {
      params: { weaponType: fc.weaponType || undefined, charge: fc.charge || undefined },
    });
    const meta = {
      A: (tables || []).find((item) => isTableType(item, 'A')) || null,
      B: (tables || []).find((item) => isTableType(item, 'B')) || null,
      E: (tables || []).find((item) => isTableType(item, 'E')) || null,
      F: (tables || []).find((item) => isTableType(item, 'F')) || tables?.[0] || null,
      G: (tables || []).find((item) => isTableType(item, 'G')) || null,
      I: (tables || []).find((item) => isTableType(item, 'I')) || null,
      J: (tables || []).find((item) => isTableType(item, 'J')) || null,
      K: (tables || []).find((item) => isTableType(item, 'K')) || null,
    };
    const load = async (item) => {
      if (!item?.id) return null;
      const { data } = await api.get(`/firing-tables/${item.id}`);
      return data?.data || null;
    };
    const [tableAData, tableBData, tableEData, tableFData, tableGData, tableIData, tableJData, tableKData] = await Promise.all([
      load(meta.A),
      load(meta.B),
      load(meta.E),
      load(meta.F),
      load(meta.G),
      load(meta.I),
      load(meta.J),
      load(meta.K),
    ]);
    return {
      firingTableId: meta.F?.id || null,
      tableAData,
      tableBData,
      tableEData,
      tableFData,
      tableGData,
      tableIData,
      tableJData,
      tableKData,
    };
  }

  function resolveMetVeLineNumber({ tables, chartRange, curve }) {
    if (!Array.isArray(tables.tableBData)) throw new Error('ไม่พบ Table B สำหรับหา Met Line No ของ MET + VE');
    if (!Array.isArray(tables.tableKData)) throw new Error('ไม่พบ Table K สำหรับหา Met Line No ของ MET + VE');
    const tableKLine = lookupTableKAtRange(tables.tableKData, chartRange, curve);
    if (!tableKLine) throw new Error(`CHT RG ${Math.round(Number(chartRange) || 0)} ไม่อยู่ใน range ของ Table K`);
    const tableBLine = lookupMetLineFromTableB(tables.tableBData, tableKLine.height_trajectory_base_m);
    if (!tableBLine) throw new Error(`HEIGHT TRAJECTORY ${Number(tableKLine.height_trajectory_base_m).toFixed(1)} ไม่อยู่ใน range ของ Table B`);
    return {
      lineNumber: tableBLine.met_line,
      lookup: {
        chtRg: Number(chartRange),
        curve: tableKLine.curve,
        tableKHeightTrajectoryBaseM: tableKLine.height_trajectory_base_m,
        tableBHeightTrajectoryBaseM: tableBLine.height_trajectory_base_m,
        tableBMetLine: tableBLine.met_line,
      },
    };
  }

  function assertMetVeTableBundle(tables, fc) {
    const sourceLabel = [fc.weaponType, formatChargeDisplay(fc.charge)].filter(Boolean).join(' / ');
    const suffix = sourceLabel ? ` / ${sourceLabel}` : '';
    if (!tables.firingTableId || !Array.isArray(tables.tableFData)) {
      throw new Error(`ไม่พบ Table F สำหรับ MET + VE${suffix}`);
    }
    if (!Array.isArray(tables.tableBData)) {
      throw new Error(`ไม่พบ Table B สำหรับ MET + VE${suffix}`);
    }
    if (!Array.isArray(tables.tableKData)) {
      throw new Error(`ไม่พบ Table K สำหรับ MET + VE${suffix}`);
    }
    if (!Array.isArray(tables.tableGData)) {
      throw new Error(`ไม่พบ Table G สำหรับ MET + VE${suffix}`);
    }
  }

  function resolveMetVeLineForGun({ tables, chartRange, curve, fc, gun }) {
    const chartRangeValue = Number(chartRange);
    const gunPrefix = gun ? `${gunLabel(gun)} ` : '';
    const sourceSuffix = [formatChargeDisplay(fc.charge), fc.weaponType, `Curve ${firstPresent(curve, 0)}`]
      .filter(Boolean)
      .join(' / ');
    if (!Number.isFinite(chartRangeValue)) {
      throw new Error(`${gunPrefix}CHT RG ไม่ถูกต้องสำหรับ MET + VE`);
    }
    const tableKLine = lookupTableKAtRange(tables.tableKData, chartRangeValue, curve);
    if (!tableKLine) {
      throw new Error(`${gunPrefix}CHT RG ${Math.round(chartRangeValue)} ไม่อยู่ใน Table K / ${sourceSuffix}`);
    }
    const tableBLine = lookupMetLineFromTableB(tables.tableBData, tableKLine.height_trajectory_base_m);
    if (!tableBLine) {
      throw new Error(`${gunPrefix}HEIGHT TRAJECTORY ${Number(tableKLine.height_trajectory_base_m).toFixed(1)} ไม่อยู่ใน Table B / ${sourceSuffix}`);
    }
    const lineNumber = tableBLine.met_line == null || tableBLine.met_line === ''
      ? ''
      : String(tableBLine.met_line).replace(/\D/g, '').padStart(2, '0').slice(-2);
    if (!lineNumber) {
      throw new Error(`${gunPrefix}Table B ไม่มี Met Line สำหรับ MET + VE / ${sourceSuffix}`);
    }
    return {
      lineNumber,
      lookup: {
        chtRg: chartRangeValue,
        curve: tableKLine.curve,
        tableKHeightTrajectoryBaseM: tableKLine.height_trajectory_base_m,
        tableBHeightTrajectoryBaseM: tableBLine.height_trajectory_base_m,
        tableBMetLine: lineNumber,
      },
    };
  }

  function computePerGunSiteData({ range, targetAlt, gunAlt, tableGData, curve }) {
    const chartRangeValue = Number(range);
    const vi = Number(targetAlt) - Number(gunAlt);
    if (!Number.isFinite(chartRangeValue) || chartRangeValue === 0 || !Number.isFinite(vi)) {
      return { cell87ChtRg: range, vi: Number.isFinite(vi) ? vi : null };
    }
    const ratio = Math.abs(vi / chartRangeValue);
    const basic = Math.abs(vi) * 1.0186 / (chartRangeValue / 1000);
    const largeAngle = Math.atan(ratio) * (6400 / (2 * Math.PI));
    const magnitude = Math.abs(basic) > 100 ? largeAngle : basic;
    const angleSi = vi >= 0 ? magnitude : -magnitude;
    const curveId = String(firstPresent(curve, 0));
    const tableGRows = Array.isArray(tableGData)
      ? tableGData.filter((row) => String(row.curve ?? 0) === curveId)
      : [];
    const tableGRow = interpolateRows(tableGRows.length ? tableGRows : tableGData, chartRangeValue);
    const csfLabel = angleSi >= 0 ? 'CSF+' : 'CSF-';
    const csf = tableGRow ? Number(angleSi >= 0 ? tableGRow.csf_plus ?? 0 : tableGRow.csf_minus ?? 0) : null;
    const cas = csf == null || !Number.isFinite(csf) ? null : Math.abs(angleSi) * csf;
    const siteRaw = cas == null ? null : roundTo(angleSi + cas, 0.1);
    const site = siteRaw == null ? null : roundHalfAwayFromZero(siteRaw, 1);
    return {
      cell87ChtRg: chartRangeValue,
      vi: roundTo(vi, 1),
      angleSi: roundTo(angleSi, 0.1),
      csf,
      csfLabel,
      cas: cas == null ? null : roundTo(cas, 0.1),
      siteRaw,
      site,
      tableGRow,
    };
  }

  function buildMetObject(metMsg, lineNo, { propTemp = 70, mvv = 0, projectileWeightSquares = 0, strictLine = false, gun = null } = {}) {
    if (strictLine) {
      const wantedLine = String(lineNo || '').padStart(2, '0');
      const hasLine = (metMsg?.metData?.zones || []).some((zone) => String(zone.lineNumber ?? '').padStart(2, '0') === wantedLine);
      if (!wantedLine || !hasLine) {
        throw new Error(`${gun ? `${gunLabel(gun)} ` : ''}Met Message ไม่มี Line ${wantedLine || '—'} สำหรับ MET + VE`);
      }
    }
    const metObj = extractMetFromDA3677(metMsg?.metData, lineNo);
    metObj.propellantTempF = Number(firstPresent(propTemp, 70));
    metObj.mvVariationMps = Number(firstPresent(mvv, 0));
    metObj.projectileWeightSquares = Number(firstPresent(projectileWeightSquares, 0));
    return metObj;
  }

  function getActiveFiringConditions(fallback = {}, { preferPrimary = false } = {}) {
    const activeFc = activeMission?.computedData?.config || activeMission?.computedData || {};
    const primaryFc = primaryFiringConditionsResolved || {};
    const pick = (key, ...extra) => (
      preferPrimary
        ? firstPresent(primaryFc[key], fallback[key], ...extra)
        : firstPresent(fallback[key], primaryFc[key], ...extra)
    );
    return {
      ...fallback,
      weaponType: pick('weaponType', activeFc.weaponType, activeMission?.computedData?.weaponType),
      charge: pick('charge', activeFc.charge, activeMission?.computedData?.charge),
      curve: pick('curve', activeFc.curve, activeMission?.computedData?.curve, 0),
      projectile: pick('projectile', activeFc.selectedShell, activeMission?.cff?.projectile),
      fuze: pick('fuze', activeFc.selectedFuze, activeMission?.cff?.fuze),
    };
  }

  function getSpecialCorrectionPolicySnapshot({ savedAt = new Date().toISOString(), modeOverride = null } = {}) {
    const sourceMode = modeOverride || correctionSourceMode;
    const subtype = sourceMode === SPECIAL_CORRECTION_SOURCE_MET ? metCorrectionSubtype : null;
    const registrationIdentity = sourceMode === SPECIAL_CORRECTION_SOURCE_REGISTRATION
      ? getCorrectionIdentity(selectedSpecialRegCorr)
      : sourceMode === SPECIAL_CORRECTION_SOURCE_MET && subtype === SPECIAL_CORRECTION_SUBSEQUENT
        ? (
          selectedConcurrentMeta?.specialCorrection?.sourceRegistrationIdentity
          || getCorrectionIdentity(selectedConcurrentMeta?.regCorr)
          || getCorrectionIdentity(selectedRegCorr)
        )
        : null;
    const sourceIdentities = {
      registration: registrationIdentity,
      concurrent: sourceMode === SPECIAL_CORRECTION_SOURCE_MET && subtype === SPECIAL_CORRECTION_SUBSEQUENT
        ? getCorrectionIdentity(selectedConcurrentRecord)
        : null,
      metMessage: sourceMode === SPECIAL_CORRECTION_SOURCE_MET
        ? {
            id: subtype === SPECIAL_CORRECTION_MET_VE ? metVeMetMsg?.id || null : subMetMsg?.id || null,
            label: msgLabel(subtype === SPECIAL_CORRECTION_MET_VE ? metVeMetMsg : subMetMsg),
            comment: metMessageComment(subtype === SPECIAL_CORRECTION_MET_VE ? metVeMetMsg : subMetMsg),
          }
        : null,
    };
    return {
      sourceMode,
      metSubtype: subtype,
      registrationCorrectionId: sourceMode === SPECIAL_CORRECTION_SOURCE_REGISTRATION ? selectedSpecialRegCorr?.id || null : null,
      concurrentRecordId: sourceMode === SPECIAL_CORRECTION_SOURCE_MET && subtype === SPECIAL_CORRECTION_SUBSEQUENT
        ? selectedConcurrentRecord?.id || null
        : null,
      metMessageId: sourceMode === SPECIAL_CORRECTION_SOURCE_MET
        ? (subtype === SPECIAL_CORRECTION_MET_VE ? metVeMetMsg?.id || null : subMetMsg?.id || null)
        : null,
      sourceIdentities,
      selectedAt: savedAt,
    };
  }

  function computeDirectFiringData({ row, tables, fc, targetAlt, gunAlt, mode, regCorr = null }) {
    const chartRangeValue = Number(row.range);
    const chartDeflectionValue = Number(row.deflection);
    if (!Number.isFinite(chartRangeValue) || !Number.isFinite(chartDeflectionValue)) {
      throw new Error(`คำนวณ chart data ของ ${gunLabel(row.gun)} ไม่ได้`);
    }
    const factorDisplay = getRegistrationFactorDisplay(regCorr);
    const isRegistrationCorrection = mode === SPECIAL_CORRECTION_SOURCE_REGISTRATION;
    const rk = isRegistrationCorrection ? factorDisplay.rk : null;
    const tk = isRegistrationCorrection ? factorDisplay.tk : null;
    const dk = isRegistrationCorrection ? factorDisplay.dk : null;
    if (isRegistrationCorrection && !factorDisplay.complete) {
      throw new Error(`Precision Registration ของ ${gunLabel(row.gun)} ไม่มี RK / TK / DK ครบ`);
    }
    const firingRange = rk == null
      ? Math.round(chartRangeValue)
      : Math.round(roundHalfToEvenStep(chartRangeValue * rk, 10));
    const totalRangeCorrection = firingRange - Math.round(chartRangeValue);
    const entryRangeFormula = isRegistrationCorrection
      ? `${expressRange10m(chartRangeValue)} × RK ${fixed(rk, 3)} = ${expressRange10m(firingRange)}`
      : null;
    const siteData = computePerGunSiteData({
      range: chartRangeValue,
      targetAlt,
      gunAlt,
      tableGData: tables.tableGData,
      curve: fc.curve,
    });
    const curveId = String(firstPresent(fc.curve, 0));
    const tableFRows = Array.isArray(tables.tableFData)
      ? tables.tableFData.filter((item) => String(item.curve ?? 0) === curveId)
      : [];
    const tableFRow = interpolateRows(tableFRows.length ? tableFRows : tables.tableFData, firingRange) || {};
    const baseTi = Number(tableFRow.fuze_setting_graze);
    const adjustedFuze = Number.isFinite(baseTi) && tk != null ? roundTo(baseTi * tk, 0.1) : (Number.isFinite(baseTi) ? roundTo(baseTi, 0.1) : null);
    const totalFuzeCorrection = adjustedFuze != null && Number.isFinite(baseTi) ? roundTo(adjustedFuze - baseTi, 0.1) : 0;
    const drift = tableFRow.drift_mils == null
      ? null
      : normalizeDeflectionCorrectionValue(tableFRow.drift_mils, { defaultDirection: 'left' });
    const directionSolution = computeDirectSpecialCorrectionDeflection({
      chartDeflection: chartDeflectionValue,
      drift,
      registrationDk: isRegistrationCorrection ? dk : 0,
    });
    if (!directionSolution) {
      throw new Error(`Table F DRIFT ของ ${gunLabel(row.gun)} ไม่พร้อมสำหรับ Special Correction`);
    }
    const totalDeflectionCorrection = directionSolution.totalDeflectionCorrection;
    const elevation = tableFRow.elevation_mils == null ? null : roundTo(tableFRow.elevation_mils, 1);
    const qe = elevation != null && siteData.site != null ? Number(elevation) + Number(siteData.site) : null;
    const finalData = {
      range: firingRange,
      chartRange: chartRangeValue,
      chartDeflection: chartDeflectionValue,
      direction: row.direction,
      totalRangeCorrection,
      rangeCorrectionSource: isRegistrationCorrection ? 'registration-rk' : 'none',
      rangeCorrectionLabel: isRegistrationCorrection ? 'CHT RG × RK' : 'NO CORR',
      entryRange: firingRange,
      entryRangeFormula,
      registrationRk: isRegistrationCorrection ? rk : null,
      registrationRkDisplay: isRegistrationCorrection ? factorDisplay.rkDisplay : null,
      registrationDkDisplay: isRegistrationCorrection ? factorDisplay.dkDisplay : null,
      totalDeflectionCorrection,
      tableFDriftRaw: directionSolution.driftRaw,
      drift: directionSolution.drift,
      registrationDkRaw: isRegistrationCorrection ? directionSolution.registrationDkRaw : null,
      registrationDk: isRegistrationCorrection ? directionSolution.registrationDk : null,
      directionCorrectionLabel: isRegistrationCorrection ? 'DFT+DK' : 'DFT',
      directionCorrectionToFire: totalDeflectionCorrection,
      elevation,
      site: siteData.site,
      siteData,
      qe,
      deflection: directionSolution.deflection,
      fuzeSetting: adjustedFuze,
    };
    const totalReport = makeTotalReport({
      range: totalRangeCorrection,
      deflection: totalDeflectionCorrection,
      fuze: totalFuzeCorrection,
      elevation,
    });
    totalReport.totDfCorr.display = signed(totalDeflectionCorrection, 0);
    const result = {
      chartRange: chartRangeValue,
      chartDeflection: chartDeflectionValue,
      totalRgCorr: totalRangeCorrection,
      totDfCorr: totalDeflectionCorrection,
      totFuzeCorr: totalFuzeCorrection,
      rangeCorrectionSource: isRegistrationCorrection ? 'registration-rk' : 'none',
      rangeCorrectionLabel: isRegistrationCorrection ? 'CHT RG × RK' : 'NO CORR',
      entryRange: firingRange,
      entryRangeFormula,
      registrationRk: isRegistrationCorrection ? rk : null,
      registrationRkDisplay: isRegistrationCorrection ? factorDisplay.rkDisplay : null,
      registrationDkDisplay: isRegistrationCorrection ? factorDisplay.dkDisplay : null,
      tableFDriftRaw: directionSolution.driftRaw,
      driftMils: directionSolution.drift,
      registrationDkRaw: isRegistrationCorrection ? directionSolution.registrationDkRaw : null,
      registrationDkMils: isRegistrationCorrection ? directionSolution.registrationDk : null,
      directionCorrectionLabel: isRegistrationCorrection ? 'DFT+DK' : 'DFT',
      directionCorrectionToFire: totalDeflectionCorrection,
      adjElevation: elevation,
      adjQe: qe,
      adjFs: adjustedFuze,
      result: {
        range: firingRange,
        deflection: finalData.deflection,
        elevation,
        qe,
        fuzeSetting: adjustedFuze,
      },
    };
    return { finalData, totalReport, result, siteData };
  }

  function buildSpecialMeta({
    stage,
    runId,
    row,
    result,
    regCorr,
    metMsg,
    metObj,
    metLineNumber,
    metLineLookup = null,
    chartRangeValue,
    chartDeflectionValue,
    targetAlt,
    gunAlt,
    tables,
    fc,
    posConstants = null,
    posConstantsDisplay = null,
    sourceConcurrentRecord = null,
    aimpoint = null,
    sourceMission = null,
    mvvOverride = null,
    siteData = null,
    registrationBasis = null,
    primaryGunMvv = null,
    sourceConcurrent = null,
    gunMvv = null,
    gunMetInputs = null,
    sourceRegCorrOverride = null,
    correctionPolicy = null,
    finalData = null,
    totalCorrections = null,
    worksheetEvidence = null,
  }) {
    const metaMvv = mvvOverride != null ? mvvOverride : row.mvv;
    const sourceRegCorr = sourceRegCorrOverride !== undefined ? sourceRegCorrOverride : (regCorr || selectedRegCorr);
    const fallbackCas = getRegistrationCas(sourceRegCorr, sourceMission) ?? null;
    const effectiveCas = siteData?.cas ?? fallbackCas;
    const sourceRegistrationIdentity = getCorrectionIdentity(sourceRegCorr);
    const sheetMode = stage === SPECIAL_CORRECTION_MET_VE
      ? SPECIAL_CORRECTION_MET_VE
      : stage === SPECIAL_CORRECTION_SUBSEQUENT
        ? SPECIAL_CORRECTION_SUBSEQUENT
        : stage;
    const correctionIdentity = buildCorrectionIdentity({
      sourceType: `special-${sheetMode}`,
      firingUnit: firingUnit ? {
        id: firingUnit.id,
        unitName: firingUnit.unitName,
        shortName: firingUnit.shortName,
        callSign: firingUnit.callSign,
      } : null,
      weaponType: firstPresent(fc.weaponType, activeMission?.computedData?.weaponType, activeMission?.computedData?.config?.weaponType),
      charge: fc.charge,
      curve: firstPresent(fc.curve, activeMission?.computedData?.curve, activeMission?.computedData?.config?.curve, 0),
      projectile: firstPresent(fc.projectile, activeMission?.cff?.projectile, activeMission?.computedData?.config?.selectedShell),
      fuze: firstPresent(fc.fuze, activeMission?.cff?.fuze, activeMission?.computedData?.config?.selectedFuze),
      missionId: activeMission?.id || null,
      targetNumber: activeMission?.targetNumber || activeMission?.cff?.targetNumber || missionDisplayName(activeMission),
      metMessageId: metMsg?.id || null,
      registrationCorrectionId: sourceRegCorr?.id || null,
      range: chartRangeValue,
      elevation: firstPresent(result?.adjElevation, result?.result?.elevation),
      time: firstPresent(result?.adjFs, result?.result?.fuzeSetting),
    });
    return {
      regCorr,
      regCorrectionId: sourceRegCorr?.id || null,
      correctionIdentity,
      firingUnitId: firingUnit?.id || null,
      firingUnitCallSign: formatFiringUnitName(firingUnit) || null,
      regAdjQe: getRegistrationAdjQe(regCorr),
      metLineNumber,
      ...(metLineLookup ? { metLineSource: 'tableK-tableB', metLineLookup } : {}),
      metMessageId: metMsg?.id || null,
      metData: { ...(metMsg?.metData || {}), ...metObj, _metLineNumber: metLineNumber },
      mode: sheetMode,
      sheetMode,
      avgMvv: metaMvv == null || metaMvv === '' ? null : Number(metaMvv),
      batteryMvv: metaMvv == null || metaMvv === '' ? null : Number(metaMvv),
      targetAlt,
      gunAlt,
      altBtry: gunAlt,
      gaugePointRange: sheetMode !== 'concurrent' ? chartRangeValue : null,
      gaugePointMissionId: activeMission?.id || null,
      gaugePointMissionLabel: missionDisplayName(activeMission),
      gaugePointFiringUnitId: firingUnit?.id || null,
      gaugePointFiringUnitCallSign: formatFiringUnitName(firingUnit) || null,
      gaugePointBatteryAltitude: gunAlt,
      gaugePointTargetAltitude: targetAlt,
      gaugePointCas: effectiveCas,
      cas: effectiveCas,
      siteData: siteData || null,
      aol: azimuthOfLay,
      cffDirectionGunToTarget: chartDirection ?? null,
      projectileWeight: 2,
      projectileWeightSquares: 0,
      firingConditions: fc,
      tableEData: tables.tableEData,
      tableFData: tables.tableFData,
      tableGData: tables.tableGData,
      tableIData: tables.tableIData,
      tableJData: tables.tableJData,
      curve: firstPresent(fc.curve, activeMission?.computedData?.curve, activeMission?.computedData?.config?.curve, 0),
      ...(posConstants ? { posConstants } : {}),
      ...(posConstantsDisplay ? { posConstantsDisplay } : {}),
      ...(sourceConcurrentRecord ? { sourceConcurrentRecord } : {}),
      specialCorrection: {
        batchId: runId,
        missionId: activeMission?.id || null,
        firingPointId: activeSpecialFiringPointId || null,
        missionLabel: missionDisplayName(activeMission),
        gun: row.gun,
        specialMode,
        stage,
        gunPosition: row.position,
        aimpoint,
        specialSheafBurst: row.burst ? { range: row.burst.range, lateral: row.burst.lateral } : null,
        specialSheafAdjust: row.specialSheafAdjust || null,
        cell87ChtRg: siteData?.cell87ChtRg ?? (sheetMode !== 'concurrent' ? chartRangeValue : null),
        chartRange: chartRangeValue,
        chartDeflection: chartDeflectionValue,
        rangeCorrectionSource: result?.rangeCorrectionSource ?? null,
        rangeCorrectionLabel: result?.rangeCorrectionLabel ?? null,
        entryRange: result?.entryRange ?? null,
        entryRangeFormula: result?.entryRangeFormula ?? null,
        metTemperatureRaw: metObj?._metTemperatureRaw ?? null,
        airTempPercent: metObj?.airTempPercent ?? metObj?._airTempPct ?? null,
        tempNormalizationSource: metObj?._tempNormalizationSource ?? null,
        registrationRk: result?.registrationRk ?? null,
        registrationRkDisplay: result?.registrationRkDisplay ?? null,
        registrationDkDisplay: result?.registrationDkDisplay ?? null,
        driftRaw: result?.tableFDriftRaw ?? null,
        drift: result?.driftMils ?? null,
        dkRaw: result?.registrationDkRaw ?? null,
        dk: result?.registrationDkMils ?? null,
        directionCorrectionLabel: result?.directionCorrectionLabel ?? null,
        directionCorrectionToFire: result?.directionCorrectionToFire ?? result?.totDfCorr ?? null,
        deflectionToFire: result?.result?.deflection ?? null,
        correctionIdentity,
        ...(sourceRegistrationIdentity ? { sourceRegistrationIdentity } : {}),
        ...(registrationBasis ? { registrationBasis } : {}),
        ...(primaryGunMvv != null ? { primaryGunMvv } : {}),
        ...(sourceConcurrent ? { sourceConcurrent } : {}),
        ...(gunMvv != null ? { gunMvv } : {}),
        ...(gunMetInputs ? { gunMetInputs } : {}),
        ...(posConstants ? { posConstants } : {}),
        ...(correctionPolicy ? { correctionPolicy } : {}),
        ...(finalData ? { finalData } : {}),
        ...(totalCorrections ? { totalCorrections } : {}),
        ...(worksheetEvidence ? { worksheetEvidence } : {}),
      },
    };
  }

  async function handleComputeSpecial({ saveAfter = false } = {}) {
    if (chargeCheck.blocksCompute) {
      toast.error('CHG MISMATCH');
      return;
    }
    if (regCorrectionFactorsMissing) {
      toast.error('Precision Registration ต้องมี RK / TK / DK ครบก่อน Compute');
      return;
    }
    if (!batchReady) {
      toast.error('เลือกข้อมูล Special Correction ให้ครบก่อน');
      return;
    }
    const usesMetComputation = correctionSourceMode === SPECIAL_CORRECTION_SOURCE_MET;
    if (usesMetComputation) {
      const invalidSubTempRow = specialGunRows.find((row) => !isValidNumberText(getSubPropTemp(row.gun)));
      if (invalidSubTempRow) {
        toast.error(`กรอก SUB TEMP ${gunLabel(invalidSubTempRow.gun)} ก่อน`);
        return;
      }
    }
    setComputingSpecial(true);
    setComputingSubsequent(false);
    setSpecialResults([]);
    setReportedConcurrent({});
    setReportedTotals({});
    setPendingSubsequentRunId('');
    setPendingAutoSaveRunId('');
    subsequentRunRef.current = '';
    try {
      const policySnapshot = getSpecialCorrectionPolicySnapshot();
      const isMetVeCompute = correctionSourceMode === SPECIAL_CORRECTION_SOURCE_MET
        && metCorrectionSubtype === SPECIAL_CORRECTION_MET_VE;
      const fcBase = isMetVeCompute
        ? {}
        : correctionSourceMode === SPECIAL_CORRECTION_SOURCE_REGISTRATION
        ? selectedSpecialRegCorr?.data?.firingConditions || {}
        : selectedConcurrentMeta?.firingConditions || selectedRegCorr?.data?.firingConditions || {};
      const fc = getActiveFiringConditions(fcBase, { preferPrimary: isMetVeCompute });
      if (isMetVeCompute && (!fc.charge || !fc.weaponType)) {
        throw new Error('MET + VE ต้องมี Primary CHG และ Weapon Type ก่อน Compute');
      }
      const runId = `spc-${activeMission.id}-${Date.now()}`;
      const primarySpecialRow = specialGunRows.find((row) => row.isPrimaryGun) || specialGunRows[0];

      if (
        correctionSourceMode === SPECIAL_CORRECTION_SOURCE_NONE
        || correctionSourceMode === SPECIAL_CORRECTION_SOURCE_REGISTRATION
      ) {
        const tableBundle = await fetchTableBundle(fc);
        const gunAlt = Number(firstPresent(firingUnit?.altitude, scenario?.gunAltitude, 0));
        const targetAlt = Number(firstPresent(
          activeMission?.cff?.targetAltitude,
          activeMission?.computedData?.targetAltitude,
          activeMission?.computedData?.input?.targetAltitude,
          gunAlt
        ));
        const nextTotals = {};
        const rows = specialGunRows.map((row) => {
          const { finalData, totalReport, result, siteData } = computeDirectFiringData({
            row,
            tables: tableBundle,
            fc,
            targetAlt,
            gunAlt,
            mode: correctionSourceMode,
            regCorr: selectedSpecialRegCorr,
          });
          const meta = buildSpecialMeta({
            stage: correctionSourceMode,
            runId,
            row,
            result,
            regCorr: selectedSpecialRegCorr,
            metMsg: null,
            metObj: null,
            metLineNumber: null,
            chartRangeValue: finalData.chartRange,
            chartDeflectionValue: finalData.chartDeflection,
            targetAlt,
            gunAlt,
            tables: tableBundle,
            fc,
            aimpoint: isTargetAttitudeMode ? row.aimpoint?.position : targetCenter,
            siteData,
            sourceRegCorrOverride: selectedSpecialRegCorr,
            correctionPolicy: policySnapshot,
          });
          nextTotals[reportKey(runId, row.gun, 'subsequent')] = totalReport;
          return {
            ...row,
            runId,
            concurrent: null,
            subsequent: { result, meta },
            finalData,
          };
        });
        setSpecialResults(rows);
        setReportedTotals(nextTotals);
        if (saveAfter) setPendingAutoSaveRunId(runId);
        toast.success(correctionSourceMode === SPECIAL_CORRECTION_SOURCE_NONE ? 'คำนวณ Special Correction แบบไม่ใช้ตัวแก้แล้ว' : 'คำนวณ Special Correction ด้วย REG CORR แล้ว');
        return;
      }

      if (metCorrectionSubtype === SPECIAL_CORRECTION_MET_VE) {
        const tableBundle = await fetchTableBundle(fc);
        assertMetVeTableBundle(tableBundle, fc);
        const gunAlt = Number(firstPresent(firingUnit?.altitude, scenario?.gunAltitude, 0));
        const targetAlt = Number(firstPresent(
          activeMission?.cff?.targetAltitude,
          activeMission?.computedData?.targetAltitude,
          activeMission?.computedData?.input?.targetAltitude,
          gunAlt
        ));
        const fuzeType = getFuzeType(firstPresent(fc.fuze, activeMission?.cff?.fuze));
        const nextTotals = {};
        const rows = await Promise.all(specialGunRows.map(async (row) => {
          const chartRangeValue = Number(row.range);
          const chartDeflectionValue = Number(row.deflection);
          if (!Number.isFinite(chartRangeValue) || !Number.isFinite(chartDeflectionValue)) {
            throw new Error(`คำนวณ CHT ของ ${gunLabel(row.gun)} ไม่ได้`);
          }
          const metLine = resolveMetVeLineForGun({
            tables: tableBundle,
            chartRange: chartRangeValue,
            curve: fc.curve,
            fc,
            gun: row.gun,
          });
          const metLineNumber = metLine.lineNumber;
          const gunMvv = Number.isFinite(Number(row.mvv)) ? Number(row.mvv) : 0;
          const propTempForGun = getSubPropTemp(row.gun);
          const siteData = computePerGunSiteData({
            range: chartRangeValue,
            targetAlt,
            gunAlt,
            tableGData: tableBundle.tableGData,
            curve: fc.curve,
          });
          const metObj = buildMetObject(metVeMetMsg, metLineNumber, {
            propTemp: propTempForGun,
            mvv: gunMvv,
            strictLine: true,
            gun: row.gun,
          });
          const posConstants = { posDfCorr: 0, posVe: 0, posFuzeCorr: 0 };
          const posConstantsDisplay = { posDfCorr: '0', posVe: '+0.0', posFuzeCorr: '+0.0' };
          const { data: result } = await api.post('/compute/concurrent-met', {
            firingTableId: tableBundle.firingTableId,
            chartRange: chartRangeValue,
            chartDeflection: chartDeflectionValue,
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
            posConstants,
          });
          const metDataForWorksheet = { ...(metVeMetMsg?.metData || {}), ...metObj, _metLineNumber: metLineNumber };
          const computeMetaForWorksheet = {
            firingConditions: fc,
            metLineNumber,
            mode: SPECIAL_CORRECTION_MET_VE,
            sheetMode: SPECIAL_CORRECTION_MET_VE,
            avgMvv: gunMvv,
            batteryMvv: gunMvv,
            targetAlt,
            gunAlt,
            altBtry: gunAlt,
            gaugePointRange: chartRangeValue,
            gaugePointMissionId: activeMission?.id || null,
            gaugePointMissionLabel: missionDisplayName(activeMission),
            gaugePointFiringUnitId: firingUnit?.id || null,
            gaugePointFiringUnitCallSign: formatFiringUnitName(firingUnit) || null,
            gaugePointBatteryAltitude: gunAlt,
            gaugePointTargetAltitude: targetAlt,
            gaugePointCas: siteData?.cas,
            cas: siteData?.cas,
            siteData,
            aol: azimuthOfLay,
            cffDirectionGunToTarget: chartDirection ?? null,
            projectileWeight: 2,
            projectileWeightSquares: 0,
            tableEData: tableBundle.tableEData,
            tableFData: tableBundle.tableFData,
            tableGData: tableBundle.tableGData,
            tableIData: tableBundle.tableIData,
            tableJData: tableBundle.tableJData,
            curve: firstPresent(fc.curve, activeMission?.computedData?.curve, activeMission?.computedData?.config?.curve, 0),
            posConstants,
            posConstantsDisplay,
            specialCorrection: {
              missionId: activeMission?.id || null,
              gun: row.gun,
              stage: SPECIAL_CORRECTION_MET_VE,
              chartRange: chartRangeValue,
              chartDeflection: chartDeflectionValue,
              cell87ChtRg: siteData?.cell87ChtRg ?? chartRangeValue,
              gunMetInputs: { subPropellantTempF: propTempForGun },
              correctionPolicy: policySnapshot,
            },
          };
          const worksheetEvidence = buildDa4200MetVeEvidence({
            computeResult: result,
            metData: metDataForWorksheet,
            computeMeta: computeMetaForWorksheet,
            targetAlt,
            gunAlt,
            avgMvv: gunMvv,
          });
          const totalRangeCorrectionRaw = worksheetEvidence?.totalCorrections?.totRangeCorr?.value;
          if (!Number.isFinite(Number(totalRangeCorrectionRaw))) {
            throw new Error(`${gunLabel(row.gun)} MET + VE ไม่มี TOTAL RG CORR จาก DA4200 Cell 237`);
          }
          const totalRangeCorrection = Number(worksheetEvidence.finalData.totalRangeCorrection);
          if (!Number.isFinite(totalRangeCorrection)) {
            throw new Error(`${gunLabel(row.gun)} MET + VE ไม่มี TOTAL RG CORR ที่ปัดจาก DA4200 Cell 237`);
          }
          const totalDeflectionCorrectionRaw = worksheetEvidence?.totalCorrections?.totDfCorr?.value;
          if (!Number.isFinite(Number(totalDeflectionCorrectionRaw))) {
            throw new Error(`${gunLabel(row.gun)} MET + VE ไม่มี TOTAL DF CORR จาก DA4200 Cell 113`);
          }
          const totalDeflectionCorrection = Number(totalDeflectionCorrectionRaw);
          const firingRange = Number(worksheetEvidence.finalData.range);
          if (!Number.isFinite(firingRange)) {
            throw new Error(`${gunLabel(row.gun)} MET + VE ไม่มี ENTRY RG จาก CHT RG + DA4200 Cell 237`);
          }
          const deflection = Number.isFinite(Number(worksheetEvidence.finalData.deflection))
            ? Number(worksheetEvidence.finalData.deflection)
            : normalizeMils(chartDeflectionValue + totalDeflectionCorrection);
          const endpointElevationEvidence = {
            endpointAdjElevation: result?.adjElevation ?? null,
            endpointStep10Elevation: result?.steps?.find((step) => Number(step?.step) === 10)?.output?.elevation ?? result?.result?.elevation ?? null,
            tableFElevationAtEntry: worksheetEvidence?.finalData?.elevation ?? null,
            source: 'DA4200 Cell 237 -> Table F @ ENTRY RG',
          };
          const metTemperatureEvidence = {
            metTemperatureRaw: metObj?._metTemperatureRaw ?? null,
            airTempPercent: metObj?.airTempPercent ?? metObj?._airTempPct ?? null,
            tempNormalizationSource: metObj?._tempNormalizationSource ?? null,
          };
          const elevation = worksheetEvidence?.finalData?.elevation;
          if (!Number.isFinite(Number(elevation))) {
            throw new Error(`${gunLabel(row.gun)} MET + VE ไม่มี ELEV จาก Table F @ ENTRY RG ${firingRange}`);
          }
          const siteValue = worksheetEvidence?.finalData?.site;
          const qe = worksheetEvidence?.finalData?.qe;
          const canonicalTotalReport = {
            ...makeTotalReport({
              range: totalRangeCorrection,
              deflection: totalDeflectionCorrection,
              fuze: Number.isFinite(Number(worksheetEvidence?.totalCorrections?.totFuzeCorr?.value))
                ? Number(worksheetEvidence.totalCorrections.totFuzeCorr.value)
                : 0,
              elevation,
            }),
            totRangeCorr: worksheetEvidence.totalCorrections.totRangeCorr,
            totDfCorr: worksheetEvidence.totalCorrections.totDfCorr,
            totFuzeCorr: worksheetEvidence.totalCorrections.totFuzeCorr,
            lazyZElev: { value: elevation, display: String(elevation), source: 'Table F @ ENTRY RG from DA4200 Cell 237' },
          };
          const finalData = {
            ...worksheetEvidence.finalData,
            range: firingRange,
            chartRange: chartRangeValue,
            chartDeflection: chartDeflectionValue,
            direction: row.direction,
            entryRange: firingRange,
            totalRangeCorrection,
            totalRangeCorrectionRaw: Number(totalRangeCorrectionRaw),
            totalDeflectionCorrection,
            rangeCorrectionSource: 'met-ve-cell237',
            rangeCorrectionLabel: 'DA4200 Cell 237',
            metRangeCorrectionSource: 'da4200-cell237',
            tableFRangeUsed: firingRange,
            metVeElevationSource: 'table-f-entry-range',
            endpointElevationEvidence,
            worksheetEvidence: {
              cells: worksheetEvidence.cells,
              evidence: worksheetEvidence.evidence,
              source: 'da4200-met-ve-helper',
            },
            totalCorrections: worksheetEvidence.totalCorrections,
            ...metTemperatureEvidence,
            elevation,
            site: siteValue,
            siteData,
            qe,
            deflection,
            fuzeSetting: result?.adjFs ?? result?.result?.fuzeSetting,
          };
          const normalizedResult = {
            ...result,
            totalRgCorr: totalRangeCorrection,
            totDfCorr: totalDeflectionCorrection,
            entryRange: firingRange,
            adjElevation: elevation,
            adjQe: qe,
            metRangeCorrectionSource: 'da4200-cell237',
            tableFRangeUsed: firingRange,
            metVeElevationSource: 'table-f-entry-range',
            endpointElevationEvidence,
            worksheetEvidence,
            totalCorrections: worksheetEvidence.totalCorrections,
            finalData,
            ...metTemperatureEvidence,
            result: {
              ...(result?.result || {}),
              range: firingRange,
              deflection,
              elevation,
              qe,
            },
          };
          const meta = buildSpecialMeta({
            stage: SPECIAL_CORRECTION_MET_VE,
            runId,
            row,
            result: normalizedResult,
            regCorr: null,
            metMsg: metVeMetMsg,
            metObj,
            metLineNumber,
            metLineLookup: metLine.lookup,
            chartRangeValue,
            chartDeflectionValue,
            targetAlt,
            gunAlt,
            tables: tableBundle,
            fc,
            posConstants,
            posConstantsDisplay,
            aimpoint: isTargetAttitudeMode ? row.aimpoint?.position : targetCenter,
            siteData,
            gunMvv,
            gunMetInputs: { subPropellantTempF: propTempForGun },
            sourceRegCorrOverride: null,
            correctionPolicy: policySnapshot,
            finalData,
            totalCorrections: canonicalTotalReport,
            worksheetEvidence,
          });
          nextTotals[reportKey(runId, row.gun, 'subsequent')] = canonicalTotalReport;
          return {
            ...row,
            runId,
            concurrent: null,
            subsequent: { result: normalizedResult, meta },
            finalData,
          };
        }));
        setSpecialResults(rows);
        setReportedTotals(nextTotals);
        if (saveAfter) setPendingAutoSaveRunId(runId);
        toast.success('คำนวณ Special Correction ด้วย MET + VE แล้ว');
        return;
      }

      if (!selectedConcurrentRecord || !selectedConcurrentReport) throw new Error('เลือก Concurrent Met record ที่คำนวณไว้แล้วก่อน');
      const sourceGun = Number(firstPresent(
        selectedConcurrentMeta?.specialCorrection?.sourceGun,
        selectedConcurrentMeta?.specialCorrection?.gun,
        primarySpecialRow?.gun,
        1
      ));
      const concurrentMvv = firstPresent(selectedConcurrentMeta?.avgMvv, selectedConcurrentMeta?.batteryMvv, selectedConcurrentRecord.avgMvv, primaryGunMvv);
      const concurrentMeta = {
        ...(selectedConcurrentMeta || {}),
        firingConditions: fc,
        specialCorrection: {
          ...(selectedConcurrentMeta?.specialCorrection || {}),
          sourceConcurrentRecordId: selectedConcurrentRecord.id,
          sourceConcurrentIdentity: getCorrectionIdentity(selectedConcurrentRecord),
          sourceRegistrationIdentity: getCorrectionIdentity(selectedConcurrentMeta?.regCorr) || selectedConcurrentMeta?.specialCorrection?.sourceRegistrationIdentity || getCorrectionIdentity(selectedRegCorr),
          sourceGun,
          primaryGunMvv: concurrentMvv,
          registrationBasis: selectedConcurrentMeta?.specialCorrection?.registrationBasis || getRegistrationBasis(selectedRegCorr),
          commonPositionConstants: true,
          sourceChain: 'saved concurrent record -> common POS constants',
          concurrentMetValues: selectedConcurrentReport,
          correctionPolicy: policySnapshot,
        },
        concurrentMetValues: selectedConcurrentReport,
      };
      const commonConcurrent = { result: selectedConcurrentRecord.computeResult, meta: concurrentMeta };
      const rows = specialGunRows.map((row) => ({
        ...row,
        runId,
        concurrentMvv,
        concurrentReportGun: sourceGun,
        registrationPolar: null,
        registrationChartDeflection: null,
        concurrent: commonConcurrent,
        subsequent: null,
        missionSetup: null,
        finalData: null,
      }));
      setSpecialResults(rows);
      setReportedConcurrent({
        [reportKey(runId, sourceGun, 'concurrent')]: selectedConcurrentReport,
      });
      setPendingSubsequentRunId(runId);
      if (saveAfter) setPendingAutoSaveRunId(runId);
      toast.success('ใช้ Concurrent Met ที่บันทึกไว้แล้ว กำลังสร้าง Subsequent รายปืน');
    } catch (error) {
      const message = error.response?.data?.error || error.message || 'คำนวณ Special Correction ไม่ได้';
      const pending = prepareBatchRef.current;
      if (pending) {
        prepareBatchRef.current = null;
        pending.reject(error instanceof Error ? error : new Error(message));
      } else {
        toast.error(message);
      }
    } finally {
      setComputingSpecial(false);
    }
  }

  useEffect(() => {
    if (!pendingSubsequentRunId || subsequentRunRef.current === pendingSubsequentRunId) return;
    const rows = specialResults.filter((row) => row.runId === pendingSubsequentRunId && row.concurrent);
    if (!rows.length) return;
    const commonReport = getConcurrentReport(rows[0]);
    if (!commonReport?.posDfCorr || !commonReport?.posVe || !commonReport?.posFuzeCorr) return;
    let cancelled = false;
    async function computeSubsequentRows() {
      subsequentRunRef.current = pendingSubsequentRunId;
      setComputingSubsequent(true);
      try {
        const fc = rows[0]?.concurrent?.meta?.firingConditions || {};
        const tables = {
          firingTableId: null,
          tableEData: rows[0]?.concurrent?.meta?.tableEData,
          tableFData: rows[0]?.concurrent?.meta?.tableFData,
          tableGData: rows[0]?.concurrent?.meta?.tableGData,
          tableIData: rows[0]?.concurrent?.meta?.tableIData,
          tableJData: rows[0]?.concurrent?.meta?.tableJData,
        };
        const tableBundle = await fetchTableBundle(fc);
        tables.firingTableId = tableBundle.firingTableId;
        tables.tableEData = tableBundle.tableEData;
        tables.tableFData = tableBundle.tableFData;
        tables.tableGData = tableBundle.tableGData;
        tables.tableIData = tableBundle.tableIData;
        tables.tableJData = tableBundle.tableJData;
        const metLineNumber = rows[0]?.concurrent?.meta?.metLineNumber || DEFAULT_MET_LINE;
        const gunAlt = Number(firstPresent(firingUnit?.altitude, scenario?.gunAltitude, 0));
        const targetAlt = Number(firstPresent(
          activeMission?.cff?.targetAltitude,
          activeMission?.computedData?.targetAltitude,
          activeMission?.computedData?.input?.targetAltitude,
          gunAlt
        ));
        const fuzeType = getFuzeType(firstPresent(fc.fuze, activeMission?.cff?.fuze));
        const nextRows = await Promise.all(rows.map(async (row) => {
          const report = commonReport;
          const aimpoint = isTargetAttitudeMode ? row.aimpoint?.position : targetCenter;
          const polar = row.position && aimpoint
            ? pol(row.position.easting, row.position.northing, aimpoint.easting, aimpoint.northing)
            : null;
          if (!polar?.distanceMeters || polar.directionMils == null) throw new Error(`คำนวณ CHT Subsequent ของ ${gunLabel(row.gun)} ไม่ได้`);
          const chartDeflectionValue = normalizeMils(baseDeflection + (azimuthOfLay - polar.directionMils));
          const gunMvv = Number.isFinite(Number(row.mvv)) ? Number(row.mvv) : 0;
          const propTempForGun = getSubPropTemp(row.gun);
          const siteData = computePerGunSiteData({
            range: polar.distanceMeters,
            targetAlt,
            gunAlt,
            tableGData: tables.tableGData,
            curve: fc.curve,
          });
          const metObj = buildMetObject(subMetMsg, metLineNumber, {
            propTemp: propTempForGun,
            mvv: gunMvv,
          });
          const posConstants = {
            posDfCorr: Number(reportValue(report, 'posDfCorr', 0)) || 0,
            posVe: Number(reportValue(report, 'posVe', 0)) || 0,
            posFuzeCorr: Number(reportValue(report, 'posFuzeCorr', 0)) || 0,
          };
          const posConstantsDisplay = {
            posDfCorr: reportDisplay(report, 'posDfCorr', ''),
            posVe: reportDisplay(report, 'posVe', ''),
            posFuzeCorr: reportDisplay(report, 'posFuzeCorr', ''),
          };
          const { data: result } = await api.post('/compute/subsequent-met', {
            firingTableId: tables.firingTableId,
            chartRange: polar.distanceMeters,
            chartDeflection: chartDeflectionValue,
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
            posConstants,
          });
          const sourceConcurrentRecord = {
            id: row.concurrent?.meta?.specialCorrection?.sourceConcurrentRecordId || selectedConcurrentRecord?.id || `${row.runId}-gun-${getConcurrentReportGun(row)}-concurrent`,
            metDtg: formatDtgStamp(selectedConcurrentRecord?.savedAt || row.concurrent?.meta?.metDtg || selectedConcurrentRecord?.metDtg || selectedConcurrentRecord?.computeMeta?.metData?.dtg) || '',
            regLabel: regLabel(selectedRegCorr),
            batteryMvv: row.concurrentMvv ?? row.concurrent?.meta?.batteryMvv ?? null,
          };
          const sourceConcurrent = {
            batchId: row.runId,
            sourceGun: getConcurrentReportGun(row),
            primaryGunMvv: row.concurrentMvv ?? row.concurrent?.meta?.batteryMvv ?? null,
            commonPositionConstants: true,
            registrationBasis: row.concurrent?.meta?.specialCorrection?.registrationBasis || null,
          };
          const concRegCorr = row.concurrent.meta.regCorr;
          const perGunRegCorr = gunMvv != null ? {
            ...concRegCorr,
            data: {
              ...(concRegCorr.data || {}),
              firingConditions: {
                ...(concRegCorr.data?.firingConditions || {}),
                batteryMvv: gunMvv,
              },
            },
          } : concRegCorr;
          const subsequentMeta = buildSpecialMeta({
            stage: 'subsequent',
            runId: row.runId,
            row: { ...row, direction: polar.directionMils },
            result,
            regCorr: perGunRegCorr,
            metMsg: subMetMsg,
            metObj,
            metLineNumber,
            chartRangeValue: polar.distanceMeters,
            chartDeflectionValue,
            targetAlt,
            gunAlt,
            tables,
            fc,
            posConstants,
            posConstantsDisplay,
            sourceConcurrentRecord,
            aimpoint,
            siteData,
            registrationBasis: row.concurrent?.meta?.specialCorrection?.registrationBasis || null,
            primaryGunMvv: row.concurrentMvv ?? row.concurrent?.meta?.batteryMvv ?? null,
            sourceConcurrent,
            gunMvv,
            gunMetInputs: { subPropellantTempF: propTempForGun },
            correctionPolicy: row.concurrent?.meta?.specialCorrection?.correctionPolicy || getSpecialCorrectionPolicySnapshot(),
          });
          const totalRangeCorrection = Number.isFinite(Number(result?.totalRgCorr)) ? Number(result.totalRgCorr) : null;
          const totalDeflectionCorrection = Number.isFinite(Number(result?.totDfCorr)) ? Number(result.totDfCorr) : null;
          const firingRange = totalRangeCorrection == null
            ? (result?.entryRange ?? polar.distanceMeters)
            : Math.round(Number(polar.distanceMeters) + totalRangeCorrection);
          const deflection = totalDeflectionCorrection == null
            ? result?.result?.deflection
            : normalizeMils(chartDeflectionValue + totalDeflectionCorrection);
          const elevationValue = result?.adjElevation ?? result?.result?.elevation;
          const siteValue = siteData.site ?? result?.result?.totalSite;
          const elevationNumber = Number(elevationValue);
          const siteNumber = Number(siteValue);
          const qeRaw = Number.isFinite(elevationNumber) && Number.isFinite(siteNumber)
            ? elevationNumber + siteNumber
            : firstPresent(result?.adjQe, result?.result?.qe, null);
          const qeRounded = qeRaw == null ? null : roundHalfToEvenStep(qeRaw, 1);
          const finalData = {
            range: firingRange,
            chartRange: polar.distanceMeters,
            chartDeflection: chartDeflectionValue,
            direction: polar.directionMils,
            totalRangeCorrection,
            totalDeflectionCorrection,
            elevation: elevationValue,
            site: siteValue,
            siteData,
            qe: qeRounded,
            qeRaw,
            qeRoundingSource: 'subsequent-met-finalData',
            deflection,
            fuzeSetting: result?.adjFs ?? result?.result?.fuzeSetting,
          };
          return {
            ...row,
            subsequentPolar: polar,
            subsequentChartDeflection: chartDeflectionValue,
            direction: polar.directionMils,
            deflection: chartDeflectionValue,
            range: polar.distanceMeters,
            subsequent: { result, meta: subsequentMeta },
            finalData,
          };
        }));
        if (!cancelled) {
          setSpecialResults((current) => current.map((row) => nextRows.find((next) => next.gun === row.gun && next.runId === row.runId) || row));
          setPendingSubsequentRunId('');
          toast.success('คำนวณ Subsequent Met รายปืนแล้ว');
        }
      } catch (error) {
        if (!cancelled) {
          setPendingSubsequentRunId('');
          subsequentRunRef.current = '';
          const message = error.response?.data?.error || error.message || 'คำนวณ Subsequent Met รายปืนไม่ได้';
          const pending = prepareBatchRef.current;
          if (pending) {
            prepareBatchRef.current = null;
            pending.reject(error instanceof Error ? error : new Error(message));
          } else {
            toast.error(message);
          }
        }
      } finally {
        if (!cancelled) setComputingSubsequent(false);
      }
    }
    computeSubsequentRows();
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingSubsequentRunId, getConcurrentReport, specialResults, activeMission?.id, selectedConcurrentRecord, selectedRegCorr, subMetMsgId]);

  const getComputedSubPropTemp = useCallback((row) => (
    row?.subsequent?.meta?.specialCorrection?.gunMetInputs?.subPropellantTempF
  ), []);

  const isSubPropTempStale = useCallback((row) => {
    const computedTemp = getComputedSubPropTemp(row);
    if (!row?.subsequent || computedTemp == null) return false;
    const inputTemp = getSubPropTemp(row.gun);
    if (!isValidNumberText(inputTemp)) return false;
    return !sameNumberText(inputTemp, computedTemp);
  }, [getComputedSubPropTemp, getSubPropTemp]);

  async function handleSaveBatch({ persist = true } = {}) {
    const rows = specialResults.filter((row) => row.subsequent);
    if (!rows.length || rows.some((row) => !row.finalData || !reportedTotals[reportKey(row.runId, row.gun, 'subsequent')])) {
      const error = new Error('ต้อง Compute ให้ได้ Subsequent ครบทุกปืนก่อน Save Batch');
      if (persist) toast.error(error.message);
      throw error;
    }
    if (persist) setSavingBatch(true);
    try {
      const fc = rows[0]?.subsequent?.meta?.firingConditions || rows[0]?.concurrent?.meta?.firingConditions || {};
      const shell = firstPresent(activeMission?.cff?.projectile, activeMission?.computedData?.config?.selectedShell);
      const fuze = firstPresent(fc.fuze, activeMission?.cff?.fuze, activeMission?.computedData?.config?.selectedFuze);
      const batchId = rows[0].runId;
      const savedAt = new Date().toISOString();
      const batchSnapshot = {
        batchId,
        missionId: activeMission?.id,
        firingPointId: activeSpecialFiringPointId || null,
        firingUnitId: activeSpecialFiringUnitId || null,
        specialMode,
        linearInputs: {
          targetAttitude: linearInputs.targetAttitude,
          targetLength: linearInputs.targetLength,
          lethalRadius: linearInputs.lethalRadius,
          effectiveTargetAttitude,
        },
        specialSheafInputs: {
          targetAttitude: linearInputs.targetAttitude,
          lethalRadius: linearInputs.lethalRadius,
          effectiveTargetAttitude,
        },
        specialSheafBurstsByGun,
        savedAt,
      };
      const policySnapshot = {
        ...getSpecialCorrectionPolicySnapshot({ savedAt }),
        selectedAt: savedAt,
      };
      const sourceRegistrationIdentity = policySnapshot.sourceIdentities?.registration
        || (
          policySnapshot.sourceMode === SPECIAL_CORRECTION_SOURCE_REGISTRATION
            ? getCorrectionIdentity(selectedSpecialRegCorr)
            : null
        )
        || (
          policySnapshot.sourceMode === SPECIAL_CORRECTION_SOURCE_MET && policySnapshot.metSubtype === SPECIAL_CORRECTION_SUBSEQUENT
            ? (
              selectedConcurrentMeta?.specialCorrection?.sourceRegistrationIdentity
              || getCorrectionIdentity(selectedConcurrentMeta?.regCorr)
              || getCorrectionIdentity(selectedRegCorr)
            )
            : null
        );
      const stampIdentity = (identity) => {
        if (!identity) return null;
        return {
          ...identity,
          source: {
            ...(identity.source || {}),
            savedAt: identity.source?.savedAt || savedAt,
          },
        };
      };
      const sourceKey = specialCorrectionSourceKey(policySnapshot);
      const makeSourcePayload = () => {
        if (policySnapshot.sourceMode === SPECIAL_CORRECTION_SOURCE_REGISTRATION) {
          return {
            sourceMode: SPECIAL_CORRECTION_SOURCE_REGISTRATION,
            registrationCorrectionId: selectedSpecialRegCorr?.id || null,
            factors: selectedSpecialRegFactors || null,
            sourceIdentity: stampIdentity(getCorrectionIdentity(selectedSpecialRegCorr)),
            sourceSnapshot: selectedSpecialRegCorr || null,
          };
        }
        if (policySnapshot.sourceMode === SPECIAL_CORRECTION_SOURCE_MET && policySnapshot.metSubtype === SPECIAL_CORRECTION_MET_VE) {
          return {
            sourceMode: SPECIAL_CORRECTION_SOURCE_MET,
            metSubtype: SPECIAL_CORRECTION_MET_VE,
            metMessageId: metVeMetMsg?.id || null,
            metMessageSnapshot: metVeMetMsg || null,
            sourceIdentity: policySnapshot.sourceIdentities?.metMessage || null,
          };
        }
        if (policySnapshot.sourceMode === SPECIAL_CORRECTION_SOURCE_MET) {
          return {
            sourceMode: SPECIAL_CORRECTION_SOURCE_MET,
            metSubtype: SPECIAL_CORRECTION_SUBSEQUENT,
            concurrentRecordId: selectedConcurrentRecord?.id || null,
            metMessageId: subMetMsg?.id || null,
            posConstants: selectedConcurrentReport || getConcurrentRecordValues(selectedConcurrentRecord),
            sourceIdentity: {
              concurrent: policySnapshot.sourceIdentities?.concurrent || getCorrectionIdentity(selectedConcurrentRecord),
              metMessage: policySnapshot.sourceIdentities?.metMessage || null,
            },
            sourceSnapshot: {
              concurrentRecord: selectedConcurrentRecord || null,
              metMessage: subMetMsg || null,
            },
          };
        }
        return {
          sourceMode: SPECIAL_CORRECTION_SOURCE_NONE,
          sourceSnapshot: policySnapshot,
        };
      };

      const gunResults = rows.map((row) => {
        const concReport = getConcurrentReport(row);
        const totalReport = reportedTotals[reportKey(row.runId, row.gun, 'subsequent')];
        const firingData = getFiringDataFromTotals(row, totalReport) || row.finalData;
        const concurrentIdentity = row.concurrent?.meta ? stampIdentity(row.concurrent.meta.correctionIdentity) : null;
        const subsequentIdentity = stampIdentity(row.subsequent.meta.correctionIdentity);
        const concurrentMeta = row.concurrent?.meta ? {
          ...row.concurrent.meta,
          ...(concurrentIdentity ? { correctionIdentity: concurrentIdentity } : {}),
          concurrentMetValues: concReport,
          specialCorrection: {
            ...row.concurrent.meta.specialCorrection,
            ...batchSnapshot,
            correctionPolicy: policySnapshot,
            ...(concurrentIdentity ? { correctionIdentity: concurrentIdentity, sourceConcurrentIdentity: concurrentIdentity } : {}),
            ...(sourceRegistrationIdentity ? { sourceRegistrationIdentity } : {}),
            gun: row.gun,
            sourceConcurrentRecordId: row.concurrent?.meta?.specialCorrection?.sourceConcurrentRecordId || selectedConcurrentRecord?.id || null,
            sourceGun: getConcurrentReportGun(row),
            primaryGunMvv: row.concurrentMvv ?? row.concurrent?.meta?.batteryMvv ?? null,
            registrationBasis: row.concurrent.meta.specialCorrection?.registrationBasis || null,
            commonPositionConstants: true,
            batchId,
            savedAt,
            concurrentMetValues: concReport,
            sourceChain: 'registration -> concurrent/common POS constants',
          },
        } : null;
        const subsequentMeta = {
          ...row.subsequent.meta,
          ...(subsequentIdentity ? { correctionIdentity: subsequentIdentity } : {}),
          totalCorrections: totalReport,
          metVeTotals: totalReport,
          lazyZSnapshot: totalReport?.lazyZSnapshot || null,
          specialCorrection: {
            ...row.subsequent.meta.specialCorrection,
            ...batchSnapshot,
            correctionPolicy: policySnapshot,
            ...(subsequentIdentity ? { correctionIdentity: subsequentIdentity, sourceSubsequentIdentity: subsequentIdentity } : {}),
            ...(concurrentIdentity ? { sourceConcurrentIdentity: concurrentIdentity } : {}),
            ...(sourceRegistrationIdentity ? { sourceRegistrationIdentity } : {}),
            batchId,
            savedAt,
            sourceGun: getConcurrentReportGun(row),
            sourceConcurrentRecordId: row.concurrent?.meta?.specialCorrection?.sourceConcurrentRecordId || selectedConcurrentRecord?.id || null,
            sourceConcurrentBatchId: row.runId,
            sourceConcurrent: {
              batchId: row.runId,
              recordId: row.concurrent?.meta?.specialCorrection?.sourceConcurrentRecordId || selectedConcurrentRecord?.id || null,
              sourceGun: getConcurrentReportGun(row),
              primaryGunMvv: row.concurrentMvv ?? row.concurrent?.meta?.batteryMvv ?? null,
              commonPositionConstants: true,
              registrationBasis: row.concurrent?.meta?.specialCorrection?.registrationBasis || null,
            },
            primaryGunMvv: row.concurrentMvv ?? row.concurrent?.meta?.batteryMvv ?? null,
            registrationBasis: row.concurrent?.meta?.specialCorrection?.registrationBasis || null,
            commonPositionConstants: true,
            linearInputs: batchSnapshot.linearInputs,
            specialSheafInputs: batchSnapshot.specialSheafInputs,
            specialSheafBurstsByGun: batchSnapshot.specialSheafBurstsByGun,
            gunPositionInAol: row.gunPositionInAol || row.gunPositionAol || null,
            burstPositionInGt: row.burstPositionInGt || null,
            convergedAdjust: row.convergedAdjust || null,
            gunPositionAol: row.gunPositionAol || null,
            currentFrame: row.currentFrame || null,
            aimpointFrame: row.aimpointFrame || null,
            linearAdjust: row.linearAdjust || null,
            specialSheafBurst: row.burst ? { range: row.burst.range, lateral: row.burst.lateral } : null,
            specialSheafAdjust: row.specialSheafAdjust || null,
            gunDirectionToAimpoint: {
              direction: firingData?.direction ?? row.direction ?? null,
              deflection: firingData?.chartDeflection ?? row.deflection ?? null,
              range: firingData?.chartRange ?? row.range ?? null,
            },
            posConstants: row.subsequent.meta.posConstants || null,
            gunMvv: row.mvv == null || row.mvv === '' ? null : Number(row.mvv),
            gunMetInputs: {
              subPropellantTempF: firstPresent(
                row.subsequent.meta.specialCorrection?.gunMetInputs?.subPropellantTempF,
                row.subsequent.meta.metData?.propellantTempF,
                getSubPropTemp(row.gun)
              ),
            },
            totalCorrections: totalReport,
            finalData: firingData,
          },
        };
        const { values, dtg } = buildSpecialWorksheetCells({
          activeMission,
          firingUnit,
          row,
          finalData: firingData,
          totalReport,
          charge: fc.charge,
          shell,
          fuze,
          scenario,
        });
        const sheetPayload = {
          name: `SPC ${missionDisplayName(activeMission)} ${isLinearMode ? 'Linear Target' : isSpecialSheafMode ? 'Special Sheaf' : 'Converge'} ${gunLabel(row.gun)}`,
          cellValues: values,
          fireOrder: {
            ...(activeMission?.fireOrder || {}),
            specialCorrection: {
              batchId,
              missionId: activeMission?.id,
              firingUnitId: activeSpecialFiringUnitId || null,
              firingPointId: activeSpecialFiringPointId || null,
              gun: row.gun,
              mode: specialMode,
              finalData: firingData,
              totalCorrections: totalReport,
            },
          },
          dtg,
        };
        const adjust = isLinearMode
          ? row.linearAdjust
          : isSpecialSheafMode
            ? row.specialSheafAdjust
            : row.convergedAdjust || row.convergeAdjust;
        return {
          gunNumber: row.gun,
          gunPosition: row.gunPositionAol || row.gunPositionInAol || row.position || null,
          adjust: adjust || null,
          totalCorrections: totalReport,
          finalData: firingData,
          worksheetCells: values,
          firingSheet: sheetPayload,
          metadata: {
            concurrentMeta,
            concurrentResult: row.concurrent?.result || null,
            subsequentMeta,
            subsequentResult: row.subsequent?.result || null,
            specialCorrection: subsequentMeta.specialCorrection,
          },
        };
      });

      const payload = {
        batch: {
          ...batchSnapshot,
          specialMode,
          sourceMode: policySnapshot.sourceMode || SPECIAL_CORRECTION_SOURCE_NONE,
          metSubtype: policySnapshot.metSubtype || null,
          sourceKey,
          geometryKey: currentGeometryKey,
          firingConditions: fc,
          metadata: {
            ...batchSnapshot,
            correctionPolicy: policySnapshot,
            sourceKey,
            sourceRegistrationIdentity: stampIdentity(sourceRegistrationIdentity),
            concurrentMetValues: getConcurrentReport(rows[0]) || selectedConcurrentReport || null,
            registrationBasis: rows[0]?.subsequent?.meta?.specialCorrection?.registrationBasis
              || rows[0]?.concurrent?.meta?.specialCorrection?.registrationBasis
              || null,
          },
        },
        source: makeSourcePayload(),
        gunResults,
      };
      if (!persist) return payload;
      if (planningMode) {
        if (typeof onPlanningBatchSaved !== 'function') {
          throw new Error('Planning Special Correction ไม่มีตัวบันทึกผล');
        }
        const planningPayload = {
          ...payload,
          sourceSignature: planningSourceSignature || null,
          gunResults: payload.gunResults.map(({ firingSheet, ...result }) => result),
        };
        const data = await onPlanningBatchSaved(planningPayload);
        if (data) {
          setDedicatedSpecialBatches([data]);
          setDedicatedSpecialApplied({ batch: data });
        }
        setManualCorrectionPolicySelection(false);
        toast.success('คำนวณและใช้ตัวแก้พิเศษกับแผนแล้ว');
        return data;
      }
      const { data } = await api.post(`/missions/${activeMission.id}/special-corrections/batches`, payload);
      await refreshDedicatedSpecialCorrections();
      if (typeof onRecordsChanged === 'function') {
        await onRecordsChanged();
      }
      if (typeof onSheetsChanged === 'function') {
        await onSheetsChanged();
      }
      setManualCorrectionPolicySelection(false);
      toast.success('บันทึก Special Correction Batch แล้ว');
      return data;
    } catch (error) {
      if (!persist) throw error;
      toast.error(error.response?.data?.error || error.message || 'Save Batch ไม่สำเร็จ');
      return null;
    } finally {
      if (persist) setSavingBatch(false);
    }
  }

  function validateSpecialComputeRequest() {
    if (chargeCheck.blocksCompute) {
      return 'CHG MISMATCH';
    }
    if (regCorrectionFactorsMissing) {
      return 'Precision Registration ต้องมี RK / TK / DK ครบก่อน Compute';
    }
    if (!batchReady) {
      return 'เลือกข้อมูล Special Correction ให้ครบก่อน';
    }
    if (correctionSourceMode === SPECIAL_CORRECTION_SOURCE_MET) {
      const invalidSubTempRow = specialGunRows.find((row) => !isValidNumberText(getSubPropTemp(row.gun)));
      if (invalidSubTempRow) {
        return `กรอก SUB TEMP ${gunLabel(invalidSubTempRow.gun)} ก่อน`;
      }
    }
    return '';
  }

  async function handleComputeAndSave() {
    const errorMessage = validateSpecialComputeRequest();
    if (errorMessage) {
      toast.error(errorMessage);
      return null;
    }
    return handleComputeSpecial({ saveAfter: true });
  }

  async function handlePrepareBatch() {
    const errorMessage = validateSpecialComputeRequest();
    if (errorMessage) throw new Error(errorMessage);
    if (prepareBatchRef.current) throw new Error('กำลังคำนวณ Special Correction อยู่');
    return new Promise((resolve, reject) => {
      prepareBatchRef.current = { resolve, reject };
      Promise.resolve(handleComputeSpecial({ saveAfter: false })).catch((error) => {
        const pending = prepareBatchRef.current;
        prepareBatchRef.current = null;
        pending?.reject(error);
      });
    });
  }

  const resultByGun = useMemo(() => {
    const map = new Map();
    specialResults.forEach((row) => map.set(row.gun, row));
    return map;
  }, [specialResults]);
  const displayConvergeRows = !isLinearMode && specialResults.length ? specialResults : gunPlotRows;
  const displayLinearRows = isLinearMode && specialResults.length ? specialResults : linearGunRows;
  const displaySpecialSheafRows = useMemo(() => {
    if (!isSpecialSheafMode || !specialResults.length) return specialSheafGunRows;
    const liveByGun = new Map(specialSheafGunRows.map((row) => [Number(row.gun), row]));
    return specialResults.map((row) => {
      const live = liveByGun.get(Number(row.gun));
      return live
        ? {
            ...row,
            aimpoint: live.aimpoint,
            burst: live.burst,
            currentFrame: live.currentFrame,
            aimpointFrame: live.aimpointFrame,
            specialSheafAdjust: live.specialSheafAdjust,
            direction: live.direction,
            deflection: live.deflection,
            range: live.range,
          }
        : row;
    });
  }, [isSpecialSheafMode, specialResults, specialSheafGunRows]);
  const allSpecialResultsReady = specialResults.length > 0 && specialResults.every((row) => (
    row.subsequent && row.finalData && reportedTotals[reportKey(row.runId, row.gun, 'subsequent')]
  ));

  useEffect(() => {
    if (!pendingAutoSaveRunId || savingBatch || computingSpecial || computingSubsequent || !allSpecialResultsReady) return;
    const readyRunId = specialResults[0]?.runId;
    if (readyRunId !== pendingAutoSaveRunId) return;
    setPendingAutoSaveRunId('');
    handleSaveBatch();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingAutoSaveRunId, savingBatch, computingSpecial, computingSubsequent, allSpecialResultsReady, specialResults]);

  useEffect(() => {
    if (!prepareBatchRef.current || savingBatch || computingSpecial || computingSubsequent || !allSpecialResultsReady) return;
    const pending = prepareBatchRef.current;
    prepareBatchRef.current = null;
    Promise.resolve(handleSaveBatch({ persist: false })).then(pending.resolve, pending.reject);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savingBatch, computingSpecial, computingSubsequent, allSpecialResultsReady, specialResults]);
  const concurrentWorksheetRow = specialResults.find((row) => row.concurrent && row.gun === getConcurrentReportGun(row))
    || specialResults.find((row) => row.concurrent)
    || null;
  const workflowConcurrentReport = correctionSourceMode === SPECIAL_CORRECTION_SOURCE_MET && metCorrectionSubtype === SPECIAL_CORRECTION_SUBSEQUENT
    ? (getConcurrentReport(concurrentWorksheetRow || specialResults[0]) || selectedConcurrentReport)
    : null;
  const concurrentWorksheetSource = useMemo(() => (
    getConcurrentWorksheetSource(selectedConcurrentRecord, concurrentWorksheetRow)
  ), [selectedConcurrentRecord, concurrentWorksheetRow]);
  const concurrentOptionItems = useMemo(() => (
    concurrentRecordOptions.map((item, index) => {
      const parts = getConcurrentDdlParts(item, index + 1);
      const posValues = getConcurrentRecordValues(item);
      return {
        id: item.id,
        label: getConcurrentPosDdlLabel(item, index + 1),
        concLabel: parts.concLabel,
        posCorr: {
          posDfCorr: reportDisplay(posValues, 'posDfCorr'),
          posVe: reportDisplay(posValues, 'posVe'),
          posFuzeCorr: reportDisplay(posValues, 'posFuzeCorr'),
        },
        unitCharge: parts.unitCharge,
        dtg: parts.dtg,
        dtgParts: parts.dtgParts,
        group: 'Met CONC',
        sourceLabel: getCorrectionDisplayName(item, formatDtgStamp(item.savedAt || item.metDtg || item.createdAt) || 'CONCURRENT'),
      };
    })
  ), [concurrentRecordOptions]);
  const selectedConcurrentOption = useMemo(() => (
    concurrentOptionItems.find((item) => item.id === selectedConcurrentRecordId) || null
  ), [concurrentOptionItems, selectedConcurrentRecordId]);
  const concurrentHeaderContent = selectedConcurrentOption ? (
    <span className="inline-flex min-w-0 items-baseline gap-2 overflow-hidden align-baseline font-numeric">
      <span className="shrink-0 text-fdc-lime">{selectedConcurrentOption.concLabel}</span>
      <span className="min-w-0 truncate text-cyan-300">{selectedConcurrentOption.unitCharge || 'Fire Unit / CHG —'}</span>
      <span className="shrink-0"><DtgText parts={selectedConcurrentOption.dtgParts} /></span>
    </span>
  ) : 'CONCURRENT MET';
  const workflowState = useMemo(() => {
    const registrationBasis = selectedConcurrentMeta?.specialCorrection?.registrationBasis || getRegistrationBasis(selectedRegCorr);
    const registrationTi = getRegistrationTi(selectedRegCorr);
    const hubShowLinearOverlay = isLinearMode;
    const hubShowSpecialSheafOverlay = isSpecialSheafMode && effectivePlotToTarget && chartDirection != null;
    return {
      regOptions: regCorrections.map((item) => ({ id: item.id, label: regLabel(item), group: 'Precision' })),
      metOptions: metMessages.map((item) => ({ id: item.id, label: msgLabel(item), comment: metMessageComment(item), dtg: msgLabel(item) })),
      concurrentOptions: concurrentOptionItems,
      selectedConcurrentOption,
      chargeCheck,
      correctionSourceMode,
      metCorrectionSubtype,
      selectedSpecialRegCorrId,
      regCorrectionFactors: {
        rk: selectedSpecialRegFactors.rkDisplay,
        tk: selectedSpecialRegFactors.tkDisplay,
        dk: selectedSpecialRegFactors.dkDisplay,
        complete: selectedSpecialRegFactors.complete,
      },
      metVeMetMsgId,
      specialMode,
      modeLabel: isLinearMode ? 'Linear Target' : isSpecialSheafMode ? 'Special Sheaf' : 'Converged',
      linearInputs: {
        targetAttitude: linearInputs.targetAttitude,
        targetLength: linearInputs.targetLength,
        lethalRadius: linearInputs.lethalRadius,
        effectiveTargetAttitude,
      },
      m17Projection: {
        guns: boardPlotRows,
        azimuthOfLay,
        chartDirection,
        firingUnitId: activeSpecialFiringUnitId,
        firingPointId: activeSpecialFiringPointId,
        firingUnitLabel: formatFiringUnitName(firingUnit, activeSpecialFiringUnitId || '—'),
        gunPositions: gunRows.map((row) => ({
          gun: row.gun,
          mvv: row.mvv,
          isPrimaryGun: row.isPrimaryGun,
          rangeOffset: Number(row.rangeOffset) || 0,
          lateralOffset: Number(row.lateralOffset) || 0,
        })),
        targetAlong: isTargetAttitudeMode ? ((hubShowLinearOverlay || hubShowSpecialSheafOverlay) ? 0 : null) : (showConvergeAdjustLinks ? 0 : null),
        targetRight: isTargetAttitudeMode ? ((hubShowLinearOverlay || hubShowSpecialSheafOverlay) ? 0 : null) : (showConvergeAdjustLinks ? 0 : null),
        indexMils: plottingIndexMils,
        indexLabel: plottingIndexLabel,
        hotPlot: effectivePlotToTarget && chartDirection != null && !(isLinearMode && alignLinearAxis),
        aimpoints: hubShowLinearOverlay
          ? linearAimpointData.points
          : hubShowSpecialSheafOverlay
            ? specialSheafBursts.map((point) => ({ ...point, visible: false }))
            : (showConvergeAdjustLinks ? convergeAimpointData : []),
        bursts: hubShowSpecialSheafOverlay ? specialSheafBursts : [],
        editableBurstMode: hubShowSpecialSheafOverlay,
        impactLine: hubShowLinearOverlay ? linearImpactLine : hubShowSpecialSheafOverlay ? specialSheafImpactLine : null,
        targetAttitudeMils: (hubShowLinearOverlay || hubShowSpecialSheafOverlay) ? effectiveTargetAttitude : null,
        showAdjustLinks: hubShowLinearOverlay || hubShowSpecialSheafOverlay || showConvergeAdjustLinks,
      },
      displayRows: specialGunRows.map((row) => ({
        gun: row.gun,
        linearAdjust: row.linearAdjust || null,
        specialSheafAdjust: row.specialSheafAdjust || null,
        convergeAdjust: row.convergedAdjust || row.convergeAdjust || null,
      })),
      selectedRegCorrId,
      selectedConcurrentRecordId,
      subMetMsgId,
      selectedSubMetMessage: subMetMsg,
      matchingSummary,
      latestSummary,
      appliedSummary: appliedDedicatedSummary,
      matchingSavedBatchId: matchingSavedBatch?.id || matchingSavedBatch?.batchId || '',
      hasManualCorrectionPolicySelection: manualCorrectionPolicySelection,
      canApply: canApplyMatchingBatch,
      appliedBatchId: dedicatedSpecialApplied?.batchId || appliedSpecialCorrection?.batchId || '',
      appliedCorrectionPolicy: dedicatedSpecialApplied?.batch?.metadata?.correctionPolicy || appliedSpecialCorrection?.correctionPolicy || null,
      activeFiringUnitId: activeSpecialFiringUnitId,
      activeFiringPointId: activeSpecialFiringPointId,
      savedFiringPointId: displaySavedBatch?.firingPointId || null,
      firingPointEvidenceStale,
      correctionPolicyEvidenceStale,
      metTemperatureEvidenceStale,
      specialEvidenceStale,
      registrationBasis: {
        chartRange: registrationBasis.chgRange ?? null,
        adjElevation: registrationBasis.adjElevation ?? null,
        ti: registrationTi ?? null,
      },
      posCorr: {
        posDf: reportDisplay(workflowConcurrentReport, 'posDfCorr'),
        posVe: reportDisplay(workflowConcurrentReport, 'posVe'),
        posFz: reportDisplay(workflowConcurrentReport, 'posFuzeCorr'),
      },
      subTemps: specialGunRows.map((row) => ({
        gun: row.gun,
        value: getSubPropTemp(row.gun),
        valid: isValidNumberText(getSubPropTemp(row.gun)),
      })),
      concurrentWorksheetReady: Boolean(selectedConcurrentRecord || concurrentWorksheetRow?.concurrent),
      computing: Boolean(savingBatch || computingSpecial || computingSubsequent || pendingAutoSaveRunId),
      canCompute: Boolean(batchReady),
    };
  }, [
    batchReady,
    alignLinearAxis,
    azimuthOfLay,
    boardPlotRows,
    chartDirection,
    chargeCheck,
    convergeAimpointData,
    effectiveTargetAttitude,
    concurrentRecordOptions,
    concurrentOptionItems,
    correctionSourceMode,
    concurrentWorksheetRow?.concurrent,
    computingSpecial,
    computingSubsequent,
    getSubPropTemp,
    gunRows,
    isLinearMode,
    isSpecialSheafMode,
    isTargetAttitudeMode,
    linearAimpointData.points,
    linearImpactLine,
    specialSheafImpactLine,
    specialSheafBursts,
    linearInputs.lethalRadius,
    linearInputs.targetAttitude,
    linearInputs.targetLength,
    activeSpecialFiringPointId,
    activeSpecialFiringUnitId,
    firingUnit,
    correctionPolicyEvidenceStale,
    firingPointEvidenceStale,
    metTemperatureEvidenceStale,
    appliedSpecialCorrection,
    appliedDedicatedSummary,
    dedicatedSpecialApplied,
    specialEvidenceStale,
    canApplyMatchingBatch,
    displaySavedBatch?.firingPointId,
    latestSummary,
    manualCorrectionPolicySelection,
    matchingSavedBatch?.id,
    matchingSavedBatch?.batchId,
    matchingSummary,
    metMessages,
    metCorrectionSubtype,
    metVeMetMsgId,
    pendingAutoSaveRunId,
    effectivePlotToTarget,
    plottingIndexLabel,
    plottingIndexMils,
    regCorrections,
    savingBatch,
    selectedConcurrentRecord,
    selectedConcurrentRecordId,
    selectedConcurrentOption,
    subMetMsg,
    selectedConcurrentMeta,
    selectedRegCorr,
    selectedRegCorrId,
    selectedSpecialRegFactors.complete,
    selectedSpecialRegFactors.dkDisplay,
    selectedSpecialRegFactors.rkDisplay,
    selectedSpecialRegFactors.tkDisplay,
    selectedSpecialRegCorrId,
    showConvergeAdjustLinks,
    specialMode,
    specialGunRows,
    subMetMsgId,
    workflowConcurrentReport,
  ]);

  useEffect(() => {
    if (typeof onWorkflowStateChange === 'function') onWorkflowStateChange(workflowState);
  }, [onWorkflowStateChange, workflowState]);

  const markManualCorrectionPolicy = useCallback(() => {
    setManualCorrectionPolicySelection(true);
    setPendingAutoSaveRunId('');
    setPendingSubsequentRunId('');
    subsequentRunRef.current = '';
  }, []);

  const selectCorrectionSourceMode = useCallback((mode) => {
    markManualCorrectionPolicy();
    setCorrectionSourceMode([
      SPECIAL_CORRECTION_SOURCE_NONE,
      SPECIAL_CORRECTION_SOURCE_REGISTRATION,
      SPECIAL_CORRECTION_SOURCE_MET,
    ].includes(mode) ? mode : SPECIAL_CORRECTION_SOURCE_NONE);
  }, [markManualCorrectionPolicy]);

  const selectMetCorrectionSubtype = useCallback((subtype) => {
    markManualCorrectionPolicy();
    setMetCorrectionSubtype(subtype === SPECIAL_CORRECTION_MET_VE ? SPECIAL_CORRECTION_MET_VE : SPECIAL_CORRECTION_SUBSEQUENT);
  }, [markManualCorrectionPolicy]);

  const selectSpecialRegCorrId = useCallback((value) => {
    markManualCorrectionPolicy();
    setSelectedSpecialRegCorrId(value);
  }, [markManualCorrectionPolicy]);

  const selectMetVeMetMsgId = useCallback((value) => {
    markManualCorrectionPolicy();
    setMetVeMetMsgId(value);
  }, [markManualCorrectionPolicy]);

  const selectConcurrentRecordId = useCallback((value) => {
    markManualCorrectionPolicy();
    setSelectedConcurrentRecordId(value);
  }, [markManualCorrectionPolicy]);

  const selectSubMetMsgId = useCallback((value) => {
    markManualCorrectionPolicy();
    setSubMetMsgId(value);
  }, [markManualCorrectionPolicy]);

  useImperativeHandle(ref, () => ({
    computeAndSave: handleComputeAndSave,
    prepareBatch: handlePrepareBatch,
    applyCurrentBatch: handleApplyCurrentBatch,
    refresh: refreshDedicatedSpecialCorrections,
    setSelectedRegCorrId,
    setSpecialMode: (mode) => {
      setManualModeSelection(true);
      setSpecialMode(mode === 'linear' ? 'linear' : mode === 'specialSheaf' ? 'specialSheaf' : 'converge');
    },
    setLinearInput: (field, value) => {
      if (!['targetAttitude', 'targetLength', 'lethalRadius'].includes(field)) return;
      setLinearInputs((next) => ({ ...next, [field]: value }));
      setPendingAutoSaveRunId('');
    },
    setPlotMode: (mode) => {
      if (mode === 'gtl') {
        setAlignLinearAxis(false);
        setPlotToTarget(true);
      } else {
        setAlignLinearAxis(false);
        setPlotToTarget(false);
      }
    },
    setSelectedConcurrentRecordId: selectConcurrentRecordId,
    setSubMetMsgId: selectSubMetMsgId,
    setCorrectionSourceMode: selectCorrectionSourceMode,
    setMetCorrectionSubtype: selectMetCorrectionSubtype,
    setSelectedSpecialRegCorrId: selectSpecialRegCorrId,
    setMetVeMetMsgId: selectMetVeMetMsgId,
    setSubPropTemp: handleSubPropTempChange,
    setSpecialSheafBurst: handleSpecialSheafBurstChange,
    openConcurrentWorksheet: () => {
      if (selectedConcurrentRecord || concurrentWorksheetRow?.concurrent) setConcurrentWorksheetOpen(true);
    },
    openSetup: (gun = null) => {
      const requestedSetupRow = gun == null ? null : setupRows.find((row) => String(row.gun) === String(gun));
      const firstSetupRow = requestedSetupRow || setupRows[0];
      if (firstSetupRow?.gun != null) {
        setSetupModalView('fireData');
        setSetupGun(String(firstSetupRow.gun));
      }
    },
    getWorkflowState: () => workflowState,
  }));
  const selectedSetupRow = setupGun ? resultByGun.get(Number(setupGun)) : null;
  const selectedSetupTotalReport = selectedSetupRow ? reportedTotals[reportKey(selectedSetupRow.runId, selectedSetupRow.gun, 'subsequent')] : null;
  const selectedSetupConcReport = getConcurrentReport(selectedSetupRow);
  const setupRows = specialResults
    .filter((row) => row.subsequent && row.finalData)
    .sort((a, b) => Number(a.gun) - Number(b.gun));
  const setupReferenceRow = selectedSetupRow || setupRows[0] || null;
  const renderSetupTile = (label, value, className = '') => (
    <div className={`rounded border border-fdc-grid/50 bg-fdc-black/35 px-3 py-2 ${className}`.trim()}>
      <div className="text-micro font-bold uppercase tracking-widest text-fdc-muted">{label}</div>
      <div className="mt-1 font-numeric text-lg font-bold text-fdc-yellow-text">{value ?? '—'}</div>
    </div>
  );
  const setupDisplay = (value) => (value == null || value === '' ? '—' : value);
  const setupMil01 = (value) => {
    const rounded = roundHalfToEvenStep(Number(value), 0.1);
    return rounded == null ? '—' : Number(rounded).toFixed(1);
  };
  const setupMil001 = (value) => {
    const rounded = roundHalfToEvenStep(Number(value), 0.001);
    return rounded == null ? '—' : Number(rounded).toFixed(3);
  };
  const setupQe = (value) => {
    const rounded = roundHalfToEvenStep(Number(value), 1);
    return rounded == null ? '—' : String(rounded);
  };
  const setupEvidenceTile = (label, value, tone = 'text-fdc-yellow-text', comment = '') => (
    <div className="group relative flex min-h-[52px] flex-col items-center justify-center rounded border border-fdc-grid/55 bg-fdc-black/35 px-1.5 py-1.5 text-center font-numeric">
      <div className="text-micro font-bold uppercase tracking-wider text-fdc-muted">{label}</div>
      <div className={`mt-0.5 max-w-full break-words text-sm font-bold leading-tight ${tone}`}>{setupDisplay(value)}</div>
      {comment && (
        <div className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 hidden w-72 -translate-x-1/2 rounded border border-fdc-lime/60 bg-fdc-black px-3 py-2 text-left text-label font-bold leading-relaxed text-fdc-yellow-text shadow-[0_0_18px_rgba(128,255,96,0.2)] group-hover:block">
          {comment}
        </div>
      )}
    </div>
  );
  const setupSplitEvidenceTile = (items = []) => (
    <div className="grid min-h-[52px] grid-cols-3 overflow-hidden rounded border border-fdc-grid/55 bg-fdc-black/35 text-center font-numeric">
      {items.map((item, index) => (
        <div
          key={`${item.label}-${index}`}
          className={`flex min-w-0 flex-col items-center justify-center px-1 py-1.5 ${
            index < items.length - 1 ? 'border-r border-fdc-grid/45' : ''
          }`}
        >
          <div className="text-micro font-bold uppercase tracking-wider text-fdc-muted">{item.label}</div>
          <div className={`mt-0.5 max-w-full break-words text-sm font-bold leading-tight ${item.tone || 'text-fdc-yellow-text'}`}>
            {setupDisplay(item.value)}
          </div>
        </div>
      ))}
    </div>
  );
  const setupInlineMetric = (label, value, tone = 'text-fdc-yellow-text') => (
    <span className="inline-flex min-w-0 max-w-full items-baseline gap-1 overflow-hidden whitespace-nowrap">
      <span className="shrink-0 text-micro font-bold uppercase tracking-wider text-fdc-muted">{label}</span>
      <span className={`min-w-0 truncate text-value font-bold ${tone}`} title={String(setupDisplay(value))}>{setupDisplay(value)}</span>
    </span>
  );
  const getFiringDataFromTotals = useCallback((row, totalReport = null) => {
    if (!row?.finalData) return null;
    const rangeCorrectionSource = firstPresent(
      row.finalData.rangeCorrectionSource,
      row.subsequent?.result?.rangeCorrectionSource,
      row.subsequent?.meta?.specialCorrection?.rangeCorrectionSource
    );
    const correctionPolicy = row.subsequent?.meta?.specialCorrection?.correctionPolicy || {};
    const isRegistrationRangeCorrection = rangeCorrectionSource === 'registration-rk'
      || correctionPolicy.sourceMode === SPECIAL_CORRECTION_SOURCE_REGISTRATION;
    const isCanonicalMetVe = row.finalData.metVeCanonicalSource === 'da4200-cell237'
      || row.finalData.metRangeCorrectionSource === 'da4200-cell237'
      || row.finalData.rangeCorrectionSource === 'met-ve-cell237'
      || (
        correctionPolicy.sourceMode === SPECIAL_CORRECTION_SOURCE_MET
        && correctionPolicy.metSubtype === SPECIAL_CORRECTION_MET_VE
        && row.subsequent?.meta?.specialCorrection?.totalCorrections?.totRangeCorr?.cell === 237
      );
    if (isCanonicalMetVe) {
      return {
        ...row.finalData,
        range: Number.isFinite(Number(row.finalData.range)) ? Number(row.finalData.range) : row.finalData.range,
        entryRange: Number.isFinite(Number(row.finalData.entryRange)) ? Number(row.finalData.entryRange) : row.finalData.entryRange,
        totalRangeCorrection: Number.isFinite(Number(row.finalData.totalRangeCorrection)) ? Number(row.finalData.totalRangeCorrection) : row.finalData.totalRangeCorrection,
        totalDeflectionCorrection: Number.isFinite(Number(row.finalData.totalDeflectionCorrection)) ? Number(row.finalData.totalDeflectionCorrection) : row.finalData.totalDeflectionCorrection,
        elevation: Number.isFinite(Number(row.finalData.elevation)) ? Number(row.finalData.elevation) : row.finalData.elevation,
        qe: Number.isFinite(Number(row.finalData.qe)) ? Number(row.finalData.qe) : row.finalData.qe,
        deflection: Number.isFinite(Number(row.finalData.deflection)) ? Number(row.finalData.deflection) : row.finalData.deflection,
      };
    }
    const totalDeflectionCorrection = Number(reportValue(totalReport, 'totDfCorr', row.finalData.totalDeflectionCorrection));
    const chartRangeValue = Number(row.finalData.chartRange ?? row.range);
    const chartDeflectionValue = Number(row.finalData.chartDeflection ?? row.deflection);
    const savedEntryRange = Number(firstPresent(
      row.finalData.entryRange,
      row.subsequent?.result?.entryRange,
      row.subsequent?.meta?.specialCorrection?.entryRange,
      row.finalData.range
    ));
    const reportedRangeCorrection = Number(reportValue(totalReport, 'totRangeCorr', row.finalData.totalRangeCorrection));
    const totalRangeCorrection = Number.isFinite(reportedRangeCorrection)
      ? reportedRangeCorrection
      : (isRegistrationRangeCorrection && Number.isFinite(chartRangeValue) && Number.isFinite(savedEntryRange)
        ? Math.round(savedEntryRange) - Math.round(chartRangeValue)
        : reportedRangeCorrection);
    const metRange = Number.isFinite(chartRangeValue) && Number.isFinite(totalRangeCorrection)
      ? Math.round(chartRangeValue + totalRangeCorrection)
      : row.finalData.range;
    const range = isRegistrationRangeCorrection && Number.isFinite(savedEntryRange)
      ? Math.round(savedEntryRange)
      : metRange;
    const deflection = Number.isFinite(chartDeflectionValue) && Number.isFinite(totalDeflectionCorrection)
      ? normalizeMils(chartDeflectionValue + totalDeflectionCorrection)
      : row.finalData.deflection;
    const elevation = Number.isFinite(Number(totalReport?.lazyZElev?.value))
      ? Number(totalReport.lazyZElev.value)
      : row.finalData.elevation;
    const qe = Number.isFinite(Number(elevation)) && Number.isFinite(Number(row.finalData.site))
      ? Number(elevation) + Number(row.finalData.site)
      : row.finalData.qe;
    const rkRaw = firstPresent(
      row.finalData.registrationRk,
      row.subsequent?.result?.registrationRk,
      row.subsequent?.meta?.specialCorrection?.registrationRk
    );
    return {
      ...row.finalData,
      range,
      entryRange: isRegistrationRangeCorrection ? range : (row.finalData.entryRange ?? range),
      entryRangeFormula: isRegistrationRangeCorrection && Number.isFinite(chartRangeValue) && Number.isFinite(range)
        ? (
          row.finalData.entryRangeFormula
          || row.subsequent?.result?.entryRangeFormula
          || row.subsequent?.meta?.specialCorrection?.entryRangeFormula
          || `${expressRange10m(chartRangeValue)} × RK ${fixed(rkRaw, 3)} = ${expressRange10m(range)}`
        )
        : row.finalData.entryRangeFormula,
      deflection,
      elevation,
      qe,
      totalRangeCorrection: Number.isFinite(totalRangeCorrection) ? totalRangeCorrection : row.finalData.totalRangeCorrection,
      totalDeflectionCorrection: Number.isFinite(totalDeflectionCorrection) ? totalDeflectionCorrection : row.finalData.totalDeflectionCorrection,
    };
  }, []);
  const selectedSetupSheetMode = selectedSetupRow?.subsequent?.meta?.sheetMode || selectedSetupRow?.subsequent?.meta?.mode;
  const selectedSetupMetWorksheetReady = Boolean(
    selectedSetupRow?.subsequent
    && [SPECIAL_CORRECTION_SUBSEQUENT, SPECIAL_CORRECTION_MET_VE].includes(selectedSetupSheetMode)
  );
  const effectiveSetupModalView = setupModalView === 'metWorksheet' && selectedSetupMetWorksheetReady
    ? 'metWorksheet'
    : 'fireData';
  const renderMetColumns = (row) => {
    const resultRow = resultByGun.get(row.gun);
    const concReport = getConcurrentReport(resultRow);
    const totalReport = resultRow ? reportedTotals[reportKey(resultRow.runId, resultRow.gun, 'subsequent')] : null;
    const finalData = getFiringDataFromTotals(resultRow, totalReport);
    const subTempValue = getSubPropTemp(row.gun);
    const subTempReady = isValidNumberText(subTempValue);
    const rowSheetMode = resultRow?.subsequent?.meta?.sheetMode || resultRow?.subsequent?.meta?.mode;
    const hasMetWorksheet = [SPECIAL_CORRECTION_SUBSEQUENT, SPECIAL_CORRECTION_MET_VE].includes(rowSheetMode);
    const showSubTemp = correctionSourceMode === SPECIAL_CORRECTION_SOURCE_MET;
    return (
      <>
        <div>
          <div className="text-micro font-bold uppercase tracking-wider text-fdc-muted">POS CORR</div>
          <div className="space-y-0.5">
            <div className="text-cyan-300">DF {reportDisplay(concReport, 'posDfCorr')}</div>
            <div className="text-fdc-lime">VE {reportDisplay(concReport, 'posVe')}</div>
            <div className="text-fdc-yellow-text">FZ {reportDisplay(concReport, 'posFuzeCorr')}</div>
          </div>
        </div>
        {showSubTemp ? (
          <label className="block">
            <span className="text-micro font-bold uppercase tracking-wider text-fdc-muted">SUB TEMP</span>
            <input
              type="text"
              inputMode="decimal"
              className={`mt-0.5 w-full rounded border bg-fdc-black px-2 py-1 font-numeric text-xs font-bold outline-none ${
                subTempReady
                  ? 'border-fdc-lime/70 text-fdc-lime focus:border-fdc-lime'
                  : 'border-red-500/80 text-red-300 focus:border-red-400'
              }`}
              value={subTempValue}
              onChange={(event) => handleSubPropTempChange(row.gun, event.target.value)}
            />
          </label>
        ) : (
          <div>
            <div className="text-micro font-bold uppercase tracking-wider text-fdc-muted">SUB TEMP</div>
            <div className="mt-0.5 rounded border border-fdc-grid/40 bg-fdc-black/30 px-2 py-1 text-center text-fdc-muted">—</div>
          </div>
        )}
        <div>
          <div className="text-micro font-bold uppercase tracking-wider text-fdc-muted">TOTAL CORR</div>
          <div className="space-y-0.5">
            <div className="text-cyan-300">RG {reportDisplay(totalReport, 'totRangeCorr', resultRow?.subsequent?.result?.totalRgCorr == null ? '—' : signed(resultRow.subsequent.result.totalRgCorr, 0))}</div>
            <div className="text-fdc-lime">DF {reportDisplay(totalReport, 'totDfCorr', resultRow?.subsequent?.result?.totDfCorr == null ? '—' : signed(resultRow.subsequent.result.totDfCorr, 1))}</div>
            <div className="text-fdc-yellow-text">FZ {reportDisplay(totalReport, 'totFuzeCorr', resultRow?.subsequent?.result?.totFuzeCorr == null ? '—' : signed(resultRow.subsequent.result.totFuzeCorr, 1))}</div>
          </div>
        </div>
        <div>
          <div className="text-micro font-bold uppercase tracking-wider text-fdc-muted">Met Flow</div>
          <button
            type="button"
            className="mt-0.5 w-full rounded border border-fdc-grid/70 bg-fdc-black/40 px-2 py-1 text-micro font-bold uppercase tracking-wide text-fdc-yellow-text hover:border-fdc-lime hover:text-fdc-lime disabled:opacity-40"
            disabled={!hasMetWorksheet}
            onClick={() => {
              setSetupModalView('metWorksheet');
              setSetupGun(String(row.gun));
            }}
          >
            Met Worksheet
          </button>
        </div>
        <div>
          <div className="text-micro font-bold uppercase tracking-wider text-fdc-muted">ใช้ยิง</div>
          <div className={specialEvidenceStale ? 'hub-special-fire-stale' : ''}>
            <div className="grid grid-cols-3 gap-1 text-center">
              <span className="rounded bg-sky-400/10 px-1 py-0.5 text-sky-300">RG {finalData?.range == null ? '—' : expressRange10m(finalData.range)}</span>
              <span className="rounded bg-fdc-lime/10 px-1 py-0.5 text-fdc-lime">DF {finalData?.deflection ?? '—'}</span>
              <span className="rounded bg-fdc-yellow-accent px-1 py-0.5 text-fdc-on-yellow">QE {finalData?.qe ?? '—'}</span>
            </div>
          </div>
          {specialEvidenceStale && <div className="mt-1 text-micro font-bold uppercase tracking-wider text-red-300">NEED COMPUTE</div>}
        </div>
        <div>
          <div className="text-micro font-bold uppercase tracking-wider text-fdc-muted">Fire Data</div>
          <button
            type="button"
            className="mt-0.5 w-full rounded border border-fdc-yellow-border bg-fdc-yellow-accent px-2 py-1 text-micro font-bold uppercase tracking-wide text-fdc-on-yellow hover:border-fdc-yellow-border hover:bg-fdc-yellow-accent-hover disabled:cursor-not-allowed disabled:border-fdc-grid/70 disabled:bg-fdc-black/35 disabled:text-fdc-muted disabled:opacity-50"
            disabled={!resultRow?.finalData}
            onClick={() => {
              setSetupModalView('fireData');
              setSetupGun(String(row.gun));
            }}
          >
            Fire Data
          </button>
        </div>
      </>
    );
  };
  const renderMetWorkflow = () => {
    const registrationBasis = selectedConcurrentMeta?.specialCorrection?.registrationBasis || getRegistrationBasis(selectedRegCorr);
    const registrationTi = getRegistrationTi(selectedRegCorr);
    const displayValue = (value) => (value == null || value === '' ? '—' : value);
    const displayRange = (value) => (Number.isFinite(Number(value)) ? `${expressRange10m(value)} m` : '—');
    const metricTile = (label, value, tone = 'text-fdc-yellow-text') => (
      <div className="flex min-h-[58px] flex-col items-center justify-center bg-fdc-black/25 px-2 py-1.5 text-center font-numeric text-xs">
        <div className="text-micro font-bold uppercase tracking-wider text-fdc-muted">{label}</div>
        <div className={`font-bold ${tone}`}>{displayValue(value)}</div>
      </div>
    );
    return (
      <div className="rounded border border-fdc-grid/70 bg-fdc-black/30 p-2">
        <div className="grid gap-2 md:grid-cols-3">
          <div className="min-w-0 border-b border-fdc-grid/50 pb-2 md:border-b-0 md:border-r md:pb-0 md:pr-2">
            <div className="mb-2 text-micro font-bold uppercase tracking-widest text-fdc-lime">Registration Basis</div>
            <label className="block min-w-0">
              <span className="text-micro font-bold uppercase tracking-wider text-fdc-muted">Precision Registration</span>
              <select
                className="mt-1 w-full rounded border border-fdc-grid/70 bg-fdc-black px-2 py-2 font-numeric text-xs font-bold text-fdc-yellow-text outline-none focus:border-fdc-lime"
                value={selectedRegCorrId}
                onChange={(event) => setSelectedRegCorrId(event.target.value)}
              >
                <option value="">— เลือก Precision Registration —</option>
                {regCorrections.length > 0 && (
                  <optgroup label="Precision">
                    {regCorrections.map((item) => (
                      <option key={item.id} value={item.id}>{regLabel(item)}</option>
                    ))}
                  </optgroup>
                )}
              </select>
            </label>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {metricTile('CHT RG', displayRange(registrationBasis.chgRange), 'text-cyan-300')}
              {metricTile('ADJ ELEV', registrationBasis.adjElevation, 'text-fdc-lime')}
              {metricTile('TI', registrationTi, 'text-fdc-yellow-text')}
            </div>
          </div>
          <div className="min-w-0 border-b border-fdc-grid/50 pb-2 md:border-b-0 md:border-r md:pb-0 md:pr-2">
            <div className="mb-2 flex min-w-0 items-baseline gap-2 overflow-hidden text-micro font-bold uppercase tracking-widest text-fdc-muted">
              <span className="shrink-0">Concurrent</span>
              <span className="text-fdc-border">:</span>
              <span className="min-w-0 normal-case tracking-normal">{concurrentHeaderContent}</span>
            </div>
            <div className="grid grid-cols-[1fr_94px] gap-2">
              <label className="block min-w-0">
                <span className="text-micro font-bold uppercase tracking-wider text-fdc-muted">Concurrent Met</span>
                <select
                  className="mt-1 w-full rounded border border-fdc-grid/70 bg-fdc-black px-2 py-2 font-numeric text-xs font-bold text-fdc-yellow-text outline-none focus:border-fdc-lime"
                  value={selectedConcurrentRecordId}
                  onChange={(event) => selectConcurrentRecordId(event.target.value)}
                >
                  <option value="">— เลือก Concurrent —</option>
                  {concurrentOptionItems.length > 0 && (
                    <optgroup label="Met CONC">
                      {concurrentOptionItems.map((item) => (
                        <option key={item.id} value={item.id}>{item.label}</option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </label>
              <div className="min-w-0">
                <span className="text-micro font-bold uppercase tracking-wider text-fdc-muted">Sheet</span>
                <button
                  type="button"
                  className="mt-1 w-full rounded border border-fdc-lime/70 bg-fdc-lime/15 px-2 py-2 text-micro font-bold uppercase tracking-wide text-fdc-lime transition-colors hover:bg-fdc-lime/25 disabled:cursor-not-allowed disabled:border-fdc-grid/70 disabled:bg-fdc-black/40 disabled:text-fdc-muted disabled:opacity-60"
                  disabled={!selectedConcurrentRecord && !concurrentWorksheetRow?.concurrent}
                  onClick={() => setConcurrentWorksheetOpen(true)}
                >
                  Met Sheet
                </button>
              </div>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {metricTile('POS DF', reportDisplay(workflowConcurrentReport, 'posDfCorr'), 'text-cyan-300')}
              {metricTile('POS VE', reportDisplay(workflowConcurrentReport, 'posVe'), 'text-fdc-lime')}
              {metricTile('POS FZ', reportDisplay(workflowConcurrentReport, 'posFuzeCorr'), 'text-fdc-yellow-text')}
            </div>
          </div>
          <div className="min-w-0">
            <div className="mb-2 text-micro font-bold uppercase tracking-widest text-sky-300">Subsequent Met Per Gun</div>
            <label className="block min-w-0">
              <span className="text-micro font-bold uppercase tracking-wider text-fdc-muted">Met Message</span>
              <select
                className="mt-1 w-full rounded border border-fdc-grid/70 bg-fdc-black px-2 py-2 font-numeric text-xs font-bold text-fdc-yellow-text outline-none focus:border-sky-300"
                value={subMetMsgId}
                onChange={(event) => selectSubMetMsgId(event.target.value)}
              >
                <option value="">— เลือกข่าว —</option>
                {metMessages.map((item) => (
                  <option key={item.id} value={item.id}>{msgLabel(item)}</option>
                ))}
              </select>
            </label>
            <div className="mt-2 grid grid-cols-2 gap-2 xl:grid-cols-4">
              {specialGunRows.map((row) => {
                const tempValue = getSubPropTemp(row.gun);
                const tempReady = isValidNumberText(tempValue);
                return (
                  <label key={`workflow-sub-temp-${row.gun}`} className="flex min-h-[58px] flex-col items-center justify-center bg-fdc-black/25 px-2 py-1.5 text-center">
                    <span className="text-micro font-bold uppercase tracking-wider text-fdc-muted">{gunLabel(row.gun)}</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      className={`mt-1 w-full rounded border bg-fdc-black px-2 py-1 text-center font-numeric text-xs font-bold outline-none ${
                        tempReady
                          ? 'border-fdc-lime/70 text-fdc-lime focus:border-fdc-lime'
                          : 'border-red-500/80 text-red-300 focus:border-red-400'
                      }`}
                      value={tempValue}
                      onChange={(event) => handleSubPropTempChange(row.gun, event.target.value)}
                    />
                  </label>
                );
              })}
            </div>
          </div>
          {!planningMode && (
            <button
              type="button"
              className="rounded border border-sky-400/70 bg-sky-400/15 px-3 py-2 text-xs font-bold uppercase tracking-wider text-sky-300 transition-colors hover:bg-sky-400/25 disabled:cursor-not-allowed disabled:opacity-40 md:col-span-3"
              disabled={savingBatch || computingSpecial || computingSubsequent || !batchReady}
              onClick={handleComputeAndSave}
            >
              {savingBatch
                ? 'Saving'
                : computingSpecial || computingSubsequent || pendingAutoSaveRunId
                  ? 'Computing'
                  : 'Compute'}
            </button>
          )}
        </div>
      </div>
    );
  };

  if (!activeMission) {
    return (
      <div className="panel flex h-full items-center justify-center p-6 text-center text-fdc-muted">
        เลือก CFF จาก sidebar เพื่อเริ่ม Special Correction
      </div>
    );
  }

  return (
    <div className={`panel flex h-full min-h-0 flex-col overflow-hidden p-3 ${planningMode ? 'fp-planning-special-engine' : ''}`.trim()}>
      <div className="mb-3 flex shrink-0 items-center justify-between border-b border-fdc-grid/70 pb-2">
        <div className="min-w-0">
          <div className="text-detail font-bold uppercase tracking-widest text-fdc-lime">Special Correction</div>
          <div className="mt-1 flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1 font-numeric text-xs">
            <span className="text-sm font-bold text-fdc-yellow-text">{missionDisplayName(activeMission)}</span>
            <span className="flex items-baseline gap-1">
              <span className="text-micro font-bold uppercase tracking-wider text-fdc-muted">Firing Unit</span>
              <span className="font-bold text-fdc-yellow-text">{formatFiringUnitName(firingUnit, '—')}</span>
            </span>
            <span className="flex items-baseline gap-1">
              <span className="text-micro font-bold uppercase tracking-wider text-fdc-muted">CHT RG</span>
              <span className="font-bold text-fdc-lime">{chartRange == null ? '—' : `${expressRange10m(chartRange)} m`}</span>
            </span>
            <span className="flex items-baseline gap-1">
              <span className="text-micro font-bold uppercase tracking-wider text-fdc-muted">DEFL</span>
              <span className="font-bold text-fdc-yellow-text">{formatMils4(chartDeflection)}</span>
            </span>
            <span className="flex items-baseline gap-1">
              <span className="text-micro font-bold uppercase tracking-wider text-fdc-muted">AOL</span>
              <span className="font-bold text-fdc-yellow-text">{formatMils4(azimuthOfLay)}</span>
            </span>
            <span className="flex items-baseline gap-1">
              <span className="text-micro font-bold uppercase tracking-wider text-fdc-muted">GTL</span>
              <span className="font-bold text-fdc-yellow-text">{formatMils4(chartDirection)}</span>
            </span>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-4 text-xs font-bold uppercase tracking-wider">
          <button
            type="button"
            className={`border-b-2 pb-1 transition-colors ${
              !isLinearMode
                ? 'border-fdc-lime text-fdc-lime'
                : 'border-transparent text-fdc-muted hover:border-fdc-lime/60 hover:text-fdc-yellow-text'
            }`}
            onClick={() => {
              setManualModeSelection(true);
              setSpecialMode('converge');
            }}
          >
            {planningMode ? 'กรวยปิด' : 'Converge'}
          </button>
          <button
            type="button"
            className={`border-b-2 pb-1 transition-colors ${
              isLinearMode
                ? 'border-fdc-yellow-border text-fdc-yellow-text'
                : 'border-transparent text-fdc-muted hover:border-fdc-yellow-border hover:text-fdc-yellow-text'
            }`}
            onClick={() => {
              setManualModeSelection(true);
              setSpecialMode('linear');
            }}
          >
            {planningMode ? 'เป้าหมายเป็นแนว' : 'Linear Target'}
          </button>
          <button
            type="button"
            className={`border-b-2 pb-1 transition-colors ${
              isSpecialSheafMode
                ? 'border-red-400 text-red-300'
                : 'border-transparent text-fdc-muted hover:border-red-400/60 hover:text-fdc-yellow-text'
            }`}
            onClick={() => {
              setManualModeSelection(true);
              setSpecialMode('specialSheaf');
            }}
          >
            {planningMode ? 'กรวยพิเศษ' : 'Special Sheaf'}
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        <section>
          {planningMode && (
            <div className="fp-planning-special-source" aria-label="แหล่งตัวแก้พิเศษ">
              <div className="fp-planning-special-source-tabs" role="group" aria-label="เลือกแหล่งตัวแก้">
                <button type="button" aria-pressed={correctionSourceMode === SPECIAL_CORRECTION_SOURCE_NONE} onClick={() => selectCorrectionSourceMode(SPECIAL_CORRECTION_SOURCE_NONE)}>ไม่ใช้ตัวแก้</button>
                <button type="button" aria-pressed={correctionSourceMode === SPECIAL_CORRECTION_SOURCE_REGISTRATION} onClick={() => selectCorrectionSourceMode(SPECIAL_CORRECTION_SOURCE_REGISTRATION)}>ตัวแก้ทะเบียน</button>
                <button type="button" aria-pressed={correctionSourceMode === SPECIAL_CORRECTION_SOURCE_MET} onClick={() => selectCorrectionSourceMode(SPECIAL_CORRECTION_SOURCE_MET)}>ตัวแก้อุตุนิยม</button>
              </div>
              {correctionSourceMode === SPECIAL_CORRECTION_SOURCE_REGISTRATION && (
                <label>ตัวแก้ทะเบียน
                  <select value={selectedSpecialRegCorrId} onChange={(event) => selectSpecialRegCorrId(event.target.value)}>
                    <option value="">— เลือกตัวแก้ทะเบียน —</option>
                    {regCorrections.map((item) => <option key={item.id} value={item.id}>{regLabel(item)}</option>)}
                  </select>
                </label>
              )}
              {correctionSourceMode === SPECIAL_CORRECTION_SOURCE_MET && (
                <>
                  <div className="fp-planning-special-source-tabs" role="group" aria-label="เลือกรูปแบบตัวแก้อุตุนิยม">
                    <button type="button" aria-pressed={metCorrectionSubtype === SPECIAL_CORRECTION_MET_VE} onClick={() => selectMetCorrectionSubtype(SPECIAL_CORRECTION_MET_VE)}>MET + VE</button>
                    <button type="button" aria-pressed={metCorrectionSubtype === SPECIAL_CORRECTION_SUBSEQUENT} onClick={() => selectMetCorrectionSubtype(SPECIAL_CORRECTION_SUBSEQUENT)}>SUBSEQUENT MET</button>
                  </div>
                  {metCorrectionSubtype === SPECIAL_CORRECTION_MET_VE && (
                    <>
                      <label>ข่าวอุตุนิยม
                        <select value={metVeMetMsgId} onChange={(event) => selectMetVeMetMsgId(event.target.value)}>
                          <option value="">— เลือกข่าวอุตุนิยม —</option>
                          {metMessages.map((item) => <option key={item.id} value={item.id}>{msgLabel(item)}</option>)}
                        </select>
                      </label>
                      <div className="fp-planning-special-temp-grid" aria-label="อุณหภูมิดินส่งรายปืน">
                        {specialGunRows.map((row) => (
                          <label key={`planning-temp-${row.gun}`}>SUB TEMP #{row.gun}
                            <input type="text" inputMode="decimal" value={getSubPropTemp(row.gun)} onChange={(event) => handleSubPropTempChange(row.gun, event.target.value)} />
                          </label>
                        ))}
                      </div>
                    </>
                  )}
                </>
              )}
            </div>
          )}
          {azimuthOfLay == null ? (
            <div className="rounded border border-dashed border-fdc-grid/70 bg-fdc-black/25 px-4 py-8 text-center text-xs text-fdc-muted">
              ต้องการ AOL — กรอก Azimuth of Lay ใน Firing Unit
            </div>
          ) : (
            <div className="space-y-3">
              {isTargetAttitudeMode && (
                <div className="border-b border-fdc-grid/60 pb-3">
                  <div className={`grid gap-2 ${isLinearMode ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}>
                    <label className="block">
                      <span className="text-micro font-bold uppercase tracking-wider text-fdc-muted">Target Attitude</span>
                      <input
                        type="number"
                        min="0"
                        max="6399"
                        className="mt-1 w-full rounded border border-fdc-grid/70 bg-fdc-black px-2 py-2 font-numeric text-sm font-bold text-fdc-yellow-text outline-none focus:border-fdc-yellow-border"
                        value={linearInputs.targetAttitude}
                        placeholder={chartDirection == null ? 'mils' : String(chartDirection)}
                        onChange={(event) => setLinearInputs((next) => ({ ...next, targetAttitude: event.target.value }))}
                      />
                    </label>
                    {isLinearMode && (
                      <label className="block">
                        <span className="text-micro font-bold uppercase tracking-wider text-fdc-muted">Target Length (m)</span>
                        <input
                          type="number"
                          min="0"
                          className="mt-1 w-full rounded border border-fdc-grid/70 bg-fdc-black px-2 py-2 font-numeric text-sm font-bold text-fdc-yellow-text outline-none focus:border-fdc-yellow-border"
                          value={linearInputs.targetLength}
                          onChange={(event) => setLinearInputs((next) => ({ ...next, targetLength: event.target.value }))}
                        />
                      </label>
                    )}
                    <label className="block">
                      <span className="text-micro font-bold uppercase tracking-wider text-fdc-muted">Lethal Radius (m)</span>
                      <input
                        type="number"
                        min="0"
                        className="mt-1 w-full rounded border border-fdc-grid/70 bg-fdc-black px-2 py-2 font-numeric text-sm font-bold text-fdc-yellow-text outline-none focus:border-fdc-yellow-border"
                        value={linearInputs.lethalRadius}
                        onChange={(event) => setLinearInputs((next) => ({ ...next, lethalRadius: event.target.value }))}
                      />
                    </label>
                  </div>
                </div>
                )}
              <div className="relative mx-auto w-full max-w-[960px]">
                <button
                  type="button"
                  className={`absolute left-0 top-0 z-10 min-h-[60px] min-w-[240px] rounded border px-8 py-3 text-3xl font-bold uppercase tracking-wider transition-colors ${
                    !effectivePlotToTarget && !(isLinearMode && alignLinearAxis)
                      ? 'border-fdc-lime bg-fdc-lime/15 text-fdc-lime shadow-[0_0_14px_rgba(122,154,58,0.18)]'
                      : 'border-fdc-grid/70 bg-fdc-black/35 text-fdc-muted hover:border-fdc-lime/60 hover:text-fdc-lime'
                  }`}
                  onClick={() => {
                    setPlotToTarget(false);
                    setAlignLinearAxis(false);
                  }}
                >
                  AOL
                </button>
                <div className="mx-auto flex aspect-square w-full max-w-[860px] items-center justify-center">
                  <M17Board
                    guns={boardPlotRows}
                    targetAlong={isTargetAttitudeMode ? ((showLinearOverlay || showSpecialSheafOverlay) ? 0 : null) : (showConvergeAdjustLinks ? 0 : null)}
                    targetRight={isTargetAttitudeMode ? ((showLinearOverlay || showSpecialSheafOverlay) ? 0 : null) : (showConvergeAdjustLinks ? 0 : null)}
                    indexMils={plottingIndexMils}
                    indexLabel={plottingIndexLabel}
                    hotPlot={effectivePlotToTarget && chartDirection != null && !(isLinearMode && alignLinearAxis)}
                    aimpoints={showLinearOverlay ? linearAimpointData.points : showSpecialSheafOverlay ? specialSheafBursts.map((point) => ({ ...point, visible: false })) : (showConvergeAdjustLinks ? convergeAimpointData : [])}
                    bursts={showSpecialSheafOverlay ? specialSheafBursts : []}
                    editableBurstMode={showSpecialSheafOverlay}
                    onBurstChange={handleSpecialSheafBurstChange}
                    impactLine={showLinearOverlay ? linearImpactLine : showSpecialSheafOverlay ? specialSheafImpactLine : null}
                    targetAttitudeMils={(showLinearOverlay || showSpecialSheafOverlay) ? effectiveTargetAttitude : null}
                    showAdjustLinks={showLinearOverlay || showSpecialSheafOverlay || showConvergeAdjustLinks}
                  />
                </div>
                <button
                  type="button"
                  className={`absolute right-0 top-0 z-10 min-h-[60px] min-w-[240px] rounded border px-8 py-3 text-3xl font-bold uppercase tracking-wider transition-colors ${
                    effectivePlotToTarget && chartDirection != null && !(isLinearMode && alignLinearAxis)
                      ? 'border-red-400 bg-red-500/20 text-red-200 shadow-[0_0_14px_rgba(248,113,113,0.25)]'
                      : 'border-fdc-grid/70 bg-fdc-black/35 text-fdc-muted hover:border-red-400/80 hover:text-red-200'
                  } ${chartDirection == null ? 'cursor-not-allowed opacity-50' : ''}`}
                  disabled={chartDirection == null}
                  onClick={() => {
                    setAlignLinearAxis(false);
                    setPlotToTarget(true);
                  }}
                >
                  GTL
                </button>
              </div>
              {renderMetWorkflow()}
              <div className="min-w-0 space-y-2 border-t border-fdc-grid/60 pt-2">
                <div className="mb-2 text-micro font-bold uppercase tracking-widest text-fdc-muted/80">
                  ข้อมูลรายปืน / {isLinearMode ? 'Linear Target' : isSpecialSheafMode ? 'Special Sheaf' : 'กรวยปิด'}
                </div>
                {!isTargetAttitudeMode ? (
                  <div className="space-y-1.5">
	                  {displayConvergeRows.map((row) => {
	                    const gunGrid = row.position
	                      ? `${formatScenarioGridCoord(row.position.easting, scenario?.llhcEasting)} ${formatScenarioGridCoord(row.position.northing, scenario?.llhcNorthing)}`
	                      : '—';
	                    const col = row.isPrimaryGun ? 'text-fdc-lime' : 'text-fdc-yellow-text';
	                    return (
	                      <div key={row.gun} className="grid gap-2 rounded border border-fdc-grid/60 bg-fdc-black/30 px-2 py-2 font-numeric text-xs md:grid-cols-[78px_1.1fr_0.9fr_1.05fr_0.8fr_80px_0.8fr_0.75fr_1fr_90px]">
                        <div className="flex items-center gap-2">
                          <span className={`font-bold ${col}`}>{gunLabel(row.gun)}</span>
                          {row.isPrimaryGun && <span className="rounded border border-fdc-lime/50 px-1 py-0.5 text-micro text-fdc-lime">หลัก</span>}
	                        </div>
	                        <div>
	                          <div className="text-micro font-bold uppercase tracking-wider text-fdc-muted">Gun Position (Mode AOL)</div>
                          <div className="text-fdc-yellow-text">{gunGrid}</div>
                          <div className="mt-0.5 flex flex-wrap gap-x-2 gap-y-0.5">
                            <span className="text-cyan-300">
                              {formatSignedAxis(row.gunPositionInAol?.lateral, 'ขวา', 'ซ้าย')}
                            </span>
                            <span className="text-fdc-yellow-text">
                              {formatSignedAxis(row.gunPositionInAol?.range, 'หน้า', 'หลัง')}
                            </span>
                          </div>
                        </div>
                        <div>
                          <div className="text-micro font-bold uppercase tracking-wider text-fdc-muted">Converge Adjust</div>
                          <div className="flex flex-wrap gap-x-2 gap-y-0.5">
                            <span className="text-cyan-300">
                              {formatSignedAxis(row.convergedAdjust?.lateral, 'ขวา', 'ซ้าย')}
                            </span>
                            <span className="text-fdc-yellow-text">
                              {formatConvergeRangeAdjust(row.convergedAdjust?.range)}
                            </span>
                          </div>
                        </div>
                        <div>
                          <div className="text-micro font-bold uppercase tracking-wider text-fdc-muted">Gun Direction to Aimpoint</div>
                          <div className="grid grid-cols-2 gap-1 text-center">
                            <span className="rounded bg-fdc-dark/60 px-1 py-0.5 text-fdc-yellow-text">RG {row.range == null ? '—' : expressRange10m(row.range)}</span>
                            <span className="rounded bg-fdc-dark/60 px-1 py-0.5 text-fdc-lime">DF {row.deflection ?? '—'}</span>
                          </div>
                        </div>
                        {renderMetColumns(row)}
                      </div>
                    );
                  })}
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {(isSpecialSheafMode ? displaySpecialSheafRows : displayLinearRows).map((row) => {
                      const gunGrid = row.position
                        ? `${formatScenarioGridCoord(row.position.easting, scenario?.llhcEasting)} ${formatScenarioGridCoord(row.position.northing, scenario?.llhcNorthing)}`
                        : '—';
                      return (
	                        <div key={row.gun} className="grid gap-2 rounded border border-fdc-grid/60 bg-fdc-black/30 px-2 py-2 font-numeric text-xs md:grid-cols-[78px_1.1fr_0.9fr_1.05fr_0.8fr_80px_0.8fr_0.75fr_1fr_90px]">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-fdc-yellow-text">{gunLabel(row.gun)}</span>
                            {row.isPrimaryGun && <span className="rounded border border-fdc-lime/50 px-1 py-0.5 text-micro text-fdc-lime">หลัก</span>}
                          </div>
                          <div>
                            <div className="text-micro font-bold uppercase tracking-wider text-fdc-muted">Gun Position (Mode AOL)</div>
                            <div className="text-fdc-yellow-text">{gunGrid}</div>
                            <div className="mt-0.5 flex flex-wrap gap-x-2 gap-y-0.5">
                              <span className="text-cyan-300">{formatLateralOffset(row.gunPositionAol?.lateral)}</span>
                              <span className="text-fdc-yellow-text">{formatRangeOffset(row.gunPositionAol?.range)}</span>
                            </div>
                          </div>
                          <div>
                            <div className="text-micro font-bold uppercase tracking-wider text-fdc-muted">{isSpecialSheafMode ? 'Adjust To Burst' : 'Adjust To Linear'}</div>
                            <div className="text-fdc-yellow-text">{isSpecialSheafMode ? 'Burst Adjust' : 'G-T Adjust'}</div>
                            <div className="mt-0.5 flex flex-wrap gap-x-2 gap-y-0.5">
                              <span className="text-cyan-300">{formatLateralOffset((isSpecialSheafMode ? row.specialSheafAdjust : row.linearAdjust)?.lateral)}</span>
                              <span className="text-fdc-yellow-text">{formatRangeMove((isSpecialSheafMode ? row.specialSheafAdjust : row.linearAdjust)?.range)}</span>
                            </div>
                          </div>
                          <div>
                            <div className="text-micro font-bold uppercase tracking-wider text-fdc-muted">Gun Direction to Aimpoint</div>
                            <div className="grid grid-cols-2 gap-1 text-center">
                              <span className="rounded bg-fdc-dark/60 px-1 py-0.5 text-fdc-yellow-text">RG {row.range == null ? '—' : expressRange10m(row.range)}</span>
                              <span className="rounded bg-fdc-dark/60 px-1 py-0.5 text-fdc-lime">DF {row.deflection ?? '—'}</span>
                            </div>
                          </div>
                          {renderMetColumns(row)}
                        </div>
                      );
                    })}
                  </div>
                )}
	                <button
	                  type="button"
	                  className="mt-2 w-full rounded border border-fdc-yellow-border bg-fdc-yellow-accent px-3 py-2 text-xs font-bold uppercase tracking-wider text-fdc-on-yellow transition-colors hover:bg-fdc-yellow-accent-hover disabled:cursor-not-allowed disabled:border-fdc-grid/70 disabled:bg-fdc-black/35 disabled:text-fdc-muted disabled:opacity-60"
	                  disabled={!setupRows.length}
	                  onClick={() => {
	                    const firstSetupRow = setupRows[0];
	                    if (firstSetupRow?.gun != null) setSetupGun(String(firstSetupRow.gun));
	                  }}
	                >
	                  Setup
	                </button>
	              </div>
	            </div>
	          )}
	        </section>
	        {planningMode && (
	          <div className="fp-planning-special-footer">
	            {planningActiveBatch && typeof onPlanningDeactivate === 'function' && (
	              <button
	                type="button"
	                className="fp-planning-deactivate-action"
	                disabled={savingBatch || computingSpecial || computingSubsequent}
	                onClick={onPlanningDeactivate}
	              >
	                ยกเลิกการใช้ตัวแก้พิเศษ
	              </button>
	            )}
	            <button
	              type="button"
	              className="fp-planning-compute-action"
	              disabled={savingBatch || computingSpecial || computingSubsequent || !batchReady}
	              onClick={handleComputeAndSave}
	            >
	              {savingBatch
	                ? 'กำลังบันทึก…'
	                : computingSpecial || computingSubsequent || pendingAutoSaveRunId
	                  ? 'กำลังคำนวณ…'
	                  : 'คำนวณและใช้กับแผน'}
	            </button>
	          </div>
	        )}
        <div className="hidden">
          {specialResults.map((row) => (
            <React.Fragment key={`report-${row.runId}-${row.gun}`}>
              {row.concurrent && row.gun === getConcurrentReportGun(row) && (
                <DA4200Sheet
                  computeResult={row.concurrent.result}
                  regCorr={row.concurrent.meta.regCorr}
                  metData={row.concurrent.meta.metData}
                  mode="concurrent"
                  avgMvv={row.concurrent.meta.avgMvv}
                  targetAlt={row.concurrent.meta.targetAlt}
                  gunAlt={row.concurrent.meta.gunAlt}
                  computeMeta={row.concurrent.meta}
                  onConcurrentValuesChange={(values) => handleConcurrentReport(row.runId, row.gun, values)}
                />
              )}
              {row.subsequent && [SPECIAL_CORRECTION_SUBSEQUENT, SPECIAL_CORRECTION_MET_VE].includes(row.subsequent.meta?.sheetMode || row.subsequent.meta?.mode) && (
                <DA4200Sheet
                  computeResult={row.subsequent.result}
                  regCorr={row.subsequent.meta.regCorr}
                  metData={row.subsequent.meta.metData}
                  mode={row.subsequent.meta?.sheetMode === SPECIAL_CORRECTION_MET_VE ? SPECIAL_CORRECTION_MET_VE : SPECIAL_CORRECTION_SUBSEQUENT}
                  avgMvv={row.subsequent.meta.avgMvv}
                  targetAlt={row.subsequent.meta.targetAlt}
                  gunAlt={row.subsequent.meta.gunAlt}
                  computeMeta={row.subsequent.meta}
                  onTotalCorrectionsChange={(values) => handleTotalReport(row.runId, row.gun, values)}
                />
              )}
            </React.Fragment>
          ))}
        </div>
        <Modal
          open={Boolean(concurrentWorksheetOpen && (selectedConcurrentRecord || concurrentWorksheetRow?.concurrent))}
          onClose={() => setConcurrentWorksheetOpen(false)}
          title={`CONCURRENT WORKSHEET / ${selectedConcurrentOption?.label || (selectedConcurrentRecord ? getCorrectionDisplayName(selectedConcurrentRecord, 'CONCURRENT') : gunLabel(concurrentWorksheetRow?.gun))}`}
          variant="hud-center"
          panelClassName="h-[90vh] w-[90vw] max-w-none"
        >
          {(selectedConcurrentRecord || concurrentWorksheetRow?.concurrent) && (
            <div className="h-full overflow-auto bg-fdc-black/40 p-3">
              <DA4200Sheet
                computeResult={concurrentWorksheetSource.computeResult}
                regCorr={concurrentWorksheetSource.regCorr}
                metData={concurrentWorksheetSource.metData}
                mode="concurrent"
                avgMvv={concurrentWorksheetSource.avgMvv}
                targetAlt={concurrentWorksheetSource.targetAlt}
                gunAlt={concurrentWorksheetSource.gunAlt}
                computeMeta={concurrentWorksheetSource.computeMeta}
              />
            </div>
          )}
        </Modal>
        <Modal
          open={Boolean(selectedSetupRow?.finalData)}
          onClose={() => {
            setSetupGun('');
            setSetupModalView('fireData');
          }}
          title={`MISSION / SETUP · ${gunLabel(selectedSetupRow?.gun)}`}
          headerContent={(
            <span className="font-condensed text-label tracking-widest uppercase text-fdc-yellow-text">
              ▶ MISSION / SETUP · {gunLabel(selectedSetupRow?.gun)}
            </span>
          )}
          headerActions={(
            <div className="flex overflow-hidden rounded border border-fdc-grid/70 bg-fdc-black/45 font-numeric text-micro font-bold uppercase tracking-wider">
              <button
                type="button"
                className={`px-3 py-1.5 transition-colors ${
                  effectiveSetupModalView === 'fireData'
                    ? 'bg-fdc-yellow-accent text-fdc-on-yellow'
                    : 'text-fdc-muted hover:text-fdc-yellow-text'
                }`}
                onClick={() => setSetupModalView('fireData')}
              >
                FIRE DATA
              </button>
              <button
                type="button"
                className={`border-l border-fdc-grid/70 px-3 py-1.5 transition-colors ${
                  effectiveSetupModalView === 'metWorksheet'
                    ? 'bg-fdc-lime/15 text-fdc-lime'
                    : 'text-fdc-muted hover:text-fdc-lime'
                } disabled:cursor-not-allowed disabled:text-fdc-muted disabled:opacity-40`}
                disabled={!selectedSetupMetWorksheetReady}
                onClick={() => {
                  if (selectedSetupMetWorksheetReady) setSetupModalView('metWorksheet');
                }}
              >
                MET WORKSHEET
              </button>
            </div>
          )}
          variant="hud-center"
          panelClassName="h-[90vh] w-[90vw] max-w-none"
        >
          {selectedSetupRow?.finalData && effectiveSetupModalView === 'metWorksheet' && selectedSetupRow?.subsequent ? (
            <div className="h-full overflow-auto bg-fdc-black/40 p-3">
              <DA4200Sheet
                computeResult={selectedSetupRow.subsequent.result}
                regCorr={selectedSetupRow.subsequent.meta.regCorr}
                metData={selectedSetupRow.subsequent.meta.metData}
                mode={selectedSetupRow.subsequent.meta?.sheetMode === SPECIAL_CORRECTION_MET_VE ? SPECIAL_CORRECTION_MET_VE : SPECIAL_CORRECTION_SUBSEQUENT}
                avgMvv={selectedSetupRow.subsequent.meta.avgMvv}
                targetAlt={selectedSetupRow.subsequent.meta.targetAlt}
                gunAlt={selectedSetupRow.subsequent.meta.gunAlt}
                computeMeta={selectedSetupRow.subsequent.meta}
              />
            </div>
          ) : selectedSetupRow?.finalData && (
            <div className="h-full overflow-auto bg-fdc-black/60 p-3 font-numeric text-xs">
              <div className="flex max-w-full flex-nowrap items-center gap-x-4 overflow-hidden rounded border border-fdc-grid/60 bg-fdc-black/25 px-3 py-2">
                {setupInlineMetric('CFF', activeMission?.targetNumber || missionDisplayName(activeMission), 'text-fdc-yellow-text')}
                {setupInlineMetric('Mission', activeMission?.cff?.warningOrder || activeMission?.missionType || 'ADJUST FIRE', 'text-fdc-yellow-text')}
                {setupInlineMetric('Fire Unit', formatFiringUnitName(firingUnit), 'text-fdc-yellow-text')}
                {setupInlineMetric('Charge', setupReferenceRow?.subsequent?.meta?.firingConditions?.charge || activeMission?.computedData?.charge, 'text-fdc-yellow-text')}
                {setupInlineMetric('Shell', formatProjectileLabel(firstPresent(activeMission?.cff?.projectile, activeMission?.computedData?.config?.selectedShell)), 'text-fdc-yellow-text')}
                {setupInlineMetric('Fuze', formatFuzeLabel(firstPresent(setupReferenceRow?.subsequent?.meta?.firingConditions?.fuze, activeMission?.cff?.fuze)), 'text-fdc-yellow-text')}
                {setupInlineMetric('CHT RG', chartRange == null ? '—' : `${expressRange10m(chartRange)} m`, 'text-cyan-300')}
                {setupInlineMetric('GTL', formatMils4(chartDirection), 'text-fdc-lime')}
                {setupInlineMetric('CHT DEFL', formatMils4(chartDeflection), 'text-fdc-yellow-text')}
              </div>

              <div className="mt-3 space-y-3">
                {setupRows.map((row) => {
                  const totalReport = reportedTotals[reportKey(row.runId, row.gun, 'subsequent')];
                  const firingData = getFiringDataFromTotals(row, totalReport) || row.finalData;
                  const chartRangeValue = firingData?.chartRange ?? row.finalData?.chartRange ?? row.range;
                  const chartDeflectionValue = firingData?.chartDeflection ?? row.finalData?.chartDeflection ?? row.deflection;
                  const totalRangeCorrectionSource = firstPresent(
                    row.subsequent?.result?.totalRgCorr,
                    firingData?.totalRangeCorrection
                  );
                  const totalDeflectionCorrectionSource = firstPresent(
                    row.subsequent?.result?.totDfCorr,
                    firingData?.directionCorrectionToFire,
                    firingData?.totalDeflectionCorrection
                  );
                  const totalRangeCorrection = reportDisplay(
                    totalReport,
                    'totRangeCorr',
                    totalRangeCorrectionSource == null ? '—' : signed(totalRangeCorrectionSource, 0)
                  );
                  const totalDeflectionCorrection = reportDisplay(
                    totalReport,
                    'totDfCorr',
                    totalDeflectionCorrectionSource == null ? '—' : signed(totalDeflectionCorrectionSource, 1)
                  );
                  const totalFuzeCorrection = reportDisplay(
                    totalReport,
                    'totFuzeCorr',
                    row.subsequent?.result?.totFuzeCorr == null ? '—' : signed(row.subsequent.result.totFuzeCorr, 1)
                  );
                  const correctionPolicy = row.subsequent?.meta?.specialCorrection?.correctionPolicy || {};
                  const rangeCorrectionSource = firstPresent(
                    firingData?.rangeCorrectionSource,
                    row.subsequent?.result?.rangeCorrectionSource,
                    row.subsequent?.meta?.specialCorrection?.rangeCorrectionSource
                  );
                  const isRegistrationRangeCorrection = rangeCorrectionSource === 'registration-rk'
                    || correctionPolicy.sourceMode === SPECIAL_CORRECTION_SOURCE_REGISTRATION;
                  const rkRaw = firstPresent(
                    firingData?.registrationRk,
                    row.subsequent?.result?.registrationRk,
                    row.subsequent?.meta?.specialCorrection?.registrationRk
                  );
                  const rkDisplay = firstPresent(
                    firingData?.registrationRkDisplay,
                    row.subsequent?.result?.registrationRkDisplay,
                    row.subsequent?.meta?.specialCorrection?.registrationRkDisplay,
                    Number.isFinite(Number(rkRaw)) ? fixed(rkRaw, 3) : null
                  );
                  const entryRangeValue = firstPresent(
                    firingData?.entryRange,
                    row.subsequent?.result?.entryRange,
                    row.subsequent?.meta?.specialCorrection?.entryRange,
                    firingData?.range
                  );
                  const dkRaw = firstPresent(
                    firingData?.registrationDk,
                    row.subsequent?.result?.registrationDkMils,
                    row.subsequent?.meta?.specialCorrection?.dk
                  );
                  const dkSourceDisplay = firstPresent(
                    firingData?.registrationDkDisplay,
                    row.subsequent?.result?.registrationDkDisplay,
                    row.subsequent?.meta?.specialCorrection?.registrationDkDisplay,
                    row.subsequent?.meta?.regCorr?.data?.factors?.dk,
                    row.subsequent?.meta?.regCorr?.data?.lazyZ?.gftDeflectionLabel,
                    row.subsequent?.meta?.regCorr?.data?.snapshot?.diagramData?.lazyZ?.gftDeflectionLabel,
                    row.subsequent?.meta?.regCorr?.data?.diagramData?.lazyZ?.gftDeflectionLabel
                  );
                  const driftRaw = firstPresent(
                    firingData?.drift,
                    row.subsequent?.result?.driftMils,
                    row.subsequent?.meta?.specialCorrection?.drift
                  );
                  const directionCorrectionRaw = firstPresent(
                    firingData?.directionCorrectionToFire,
                    row.subsequent?.result?.directionCorrectionToFire,
                    row.subsequent?.meta?.specialCorrection?.directionCorrectionToFire
                  );
                  const dkSigned = normalizeDeflectionCorrectionValue(firstPresent(dkRaw, dkSourceDisplay));
                  const driftSigned = normalizeDeflectionCorrectionValue(driftRaw, { defaultDirection: 'left' });
                  const directionCorrectionSigned = dkSigned != null && driftSigned != null
                    ? roundHalfToEvenStep(Number(driftSigned) + Number(dkSigned), 1)
                    : normalizeDeflectionCorrectionValue(directionCorrectionRaw);
                  const dkDisplay = dkSigned != null ? signed(dkSigned, 0) : setupDisplay(dkRaw);
                  const driftDisplay = driftSigned != null ? signed(driftSigned, 0) : setupDisplay(driftRaw);
                  const directionCorrectionDisplay = directionCorrectionSigned != null
                    ? signed(directionCorrectionSigned, 0)
                    : totalDeflectionCorrection;
                  const site = firingData?.siteData || {};
                  const elevation = Number.isFinite(Number(firingData?.elevation)) ? Number(firingData.elevation) : null;
                  const siteValue = Number.isFinite(Number(firingData?.site)) ? Number(firingData.site) : null;
                  const qeRaw = elevation != null && siteValue != null ? elevation + siteValue : null;
                  const casRaw = Number.isFinite(Number(site.angleSi)) && Number.isFinite(Number(site.csf))
                    ? Math.abs(Number(site.angleSi)) * Number(site.csf)
                    : null;
                  const casComment = `CAS raw = |∠SI| × ${site.csfLabel || 'CSF'} = |${setupMil001(site.angleSi)}| × ${setupMil001(site.csf)} = ${setupMil001(casRaw)} mil; CAS rounded = ${setupMil01(site.cas)} mil`;
	                  const qeComment = `QE raw = ELEV + SI = ${setupMil01(elevation)} + ${setupMil01(siteValue)} = ${setupMil01(qeRaw)} mil; QE = ${setupQe(qeRaw)} mil`;
	                  return (
	                    <div key={`setup-evidence-${row.gun}`} className="space-y-2 rounded border border-fdc-grid/60 bg-fdc-black/20 p-2">
	                      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 px-1">
	                        {setupInlineMetric('GUN', gunLabel(row.gun), 'text-fdc-lime')}
	                        {isRegistrationRangeCorrection && setupInlineMetric('RK', setupDisplay(rkDisplay), 'text-cyan-300')}
	                        {isRegistrationRangeCorrection
                              ? setupInlineMetric('ENTRY RG', entryRangeValue == null ? '—' : expressRange10m(entryRangeValue), 'text-cyan-300')
                              : setupInlineMetric('TOT RG', totalRangeCorrection, 'text-cyan-300')}
	                        {setupInlineMetric(isRegistrationRangeCorrection ? 'DFT+DK' : 'TOT DF', isRegistrationRangeCorrection ? directionCorrectionDisplay : totalDeflectionCorrection, 'text-fdc-lime')}
	                        {setupInlineMetric('TOT TI', totalFuzeCorrection, 'text-fdc-yellow-text')}
	                        {setupInlineMetric('ELEV', setupMil01(elevation), 'text-fdc-yellow-text')}
	                        {setupInlineMetric('QE', setupQe(qeRaw), 'text-fdc-yellow-text')}
	                      </div>
	                      <div className={`grid gap-2 ${isRegistrationRangeCorrection ? 'md:grid-cols-5' : 'md:grid-cols-6'}`}>
	                        {setupEvidenceTile('CHT RG', chartRangeValue == null ? '—' : `${expressRange10m(chartRangeValue)} m`, 'text-cyan-300')}
                        {isRegistrationRangeCorrection
                          ? setupEvidenceTile('ENTRY RG', entryRangeValue == null ? '—' : `${expressRange10m(entryRangeValue)} m`, 'text-sky-300')
                          : setupEvidenceTile('TOT RG CORR', totalRangeCorrection, 'text-cyan-300')}
                        {!isRegistrationRangeCorrection && setupEvidenceTile('ENTRY RG', firingData?.range == null ? '—' : `${expressRange10m(firingData.range)} m`, 'text-sky-300')}
                        {setupEvidenceTile('CHT DF', chartDeflectionValue ?? '—', 'text-fdc-lime')}
                        {isRegistrationRangeCorrection
                          ? setupSplitEvidenceTile([
                            { label: 'DK', value: dkDisplay, tone: 'text-fdc-yellow-text' },
                            { label: 'DRIFT', value: driftDisplay, tone: 'text-sky-300' },
                            { label: 'TOT DF CORR', value: directionCorrectionDisplay, tone: 'text-fdc-lime' },
                          ])
                          : setupEvidenceTile('TOT DF CORR', totalDeflectionCorrection, 'text-fdc-lime')}
                        {setupEvidenceTile('DF TO FIRE', firingData?.deflection ?? '—', 'text-fdc-lime')}
                      </div>
	                      <div className="grid gap-2 md:grid-cols-6">
                        {setupEvidenceTile('VI', site.vi ?? '—', 'text-fdc-yellow-text')}
                        {setupEvidenceTile('∠SI', setupMil01(site.angleSi), 'text-fdc-yellow-text')}
                        {setupEvidenceTile('CAS', setupMil01(site.cas), 'text-fdc-yellow-text', casComment)}
                        {setupEvidenceTile('SI', setupMil01(siteValue), 'text-fdc-lime')}
                        {setupEvidenceTile('ELEV', setupMil01(elevation), 'text-fdc-yellow-text')}
                        {setupEvidenceTile('QE', setupQe(qeRaw), 'text-fdc-yellow-text', qeComment)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </Modal>
      </div>
    </div>
  );
});

export default SpecialCorrectionPanel;
