import { useEffect, useMemo, useRef, useState } from 'react';
import api from '../utils/api';
import {
  ADJUST_FIRE_METHOD_PRECISION,
  ADJUST_FIRE_METHOD_M17,
  normalizeAdjustFireMethod,
  resolveAdjustFireMethodForMission,
} from '../utils/adjustFireMethod';
import { buildFiringTableChargeGroups } from '../utils/firingTableChoices';
import { formatUnitFiringPointLabel } from '../utils/fireOrderContext';
import { expressRange10m, formatFiringUnitName, FUZE_TYPES, pol, PROJECTILES } from '../utils/military';
import { calculateObserverTargetDirection, formatGridWithObserverDirection } from '../utils/observerTargetDirection';
import { computeBatteryMvv } from '../utils/firingUnitGuns';
import { captureComputationSnapshot } from '../utils/computationSnapshot';
import { loadFiringTableCatalog, loadFiringTableDetail } from '../utils/firingTableRepository';
import { filterRegistrationCorrectionsForUnit } from '../utils/correctionIdentity';

export const CORRECTION_MODE_MET_TO_TARGET = 'metToTarget';
export const CORRECTION_MODE_MET_VE = 'metVE';

function normalizeMils(value) {
  if (!Number.isFinite(Number(value))) return null;
  return ((Math.round(Number(value)) % 6400) + 6400) % 6400;
}

function roundTo(value, step = 1) {
  if (!Number.isFinite(Number(value))) return null;
  const rounded = Math.round(Number(value) / step) * step;
  const stepString = String(step);
  const decimals = stepString.includes('.') ? stepString.split('.')[1].length : 0;
  return Number(rounded.toFixed(decimals));
}

function roundHalfAwayFromZero(value, step = 1) {
  if (!Number.isFinite(Number(value))) return null;
  const scaled = Number(value) / step;
  const rounded = scaled >= 0 ? Math.round(scaled) : -Math.round(Math.abs(scaled));
  return rounded * step;
}

function formatSigned(value, step = 1) {
  const rounded = roundTo(value, step);
  if (rounded == null) return null;
  if (rounded > 0) return `+${rounded}`;
  if (rounded < 0) return `${rounded}`;
  return '0';
}

function formatFixed(value, decimals = 1) {
  if (!Number.isFinite(Number(value))) return null;
  return Number(value).toFixed(decimals);
}

function firstPresent(...values) {
  return values.find(value => value != null && value !== '');
}

function parseFactor(value) {
  if (value == null) return null;
  const match = String(value).match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const parsed = Number(match[0]);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseSignedCorrectionValue(item) {
  if (item == null) return null;
  if (item.value != null && item.value !== '' && Number.isFinite(Number(item.value))) return Number(item.value);
  const text = String(item.display ?? item.label ?? item).trim();
  if (!text || text === '—') return null;
  const match = text.match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const magnitude = Math.abs(Number(match[0]));
  if (!Number.isFinite(magnitude)) return null;
  const upper = text.toUpperCase();
  if (/^(R|ขวา)\b/.test(upper)) return -magnitude;
  if (/^(L|ซ้าย)\b/.test(upper)) return magnitude;
  if (text.includes('-')) return -magnitude;
  return magnitude;
}

function formatMetCorrectionValue(item, fallbackStep = 0.1) {
  if (!item) return '—';
  const display = String(item.display ?? '').trim();
  if (display) return display;
  const value = parseSignedCorrectionValue(item);
  return value == null ? '—' : formatSigned(value, fallbackStep);
}

function formatPlainCorrectionValue(item, decimals = 1) {
  if (item == null || item === '') return '—';
  const display = String(item.display ?? '').trim();
  if (display) return display;
  const value = item.value ?? item;
  if (!Number.isFinite(Number(value))) return '—';
  return Number(value).toFixed(decimals).replace(/\.0$/, '');
}

function modelValueOrDash(value) {
  return value == null || value === '' ? '—' : value;
}

function parseLateralCorrectionThai(value) {
  const text = String(value || '').trim();
  if (text === 'ตรง') return 0;
  const match = text.match(/^(ซ้าย|ขวา)\s+(-?\d+(?:\.\d+)?)$/);
  const englishMatch = text.match(/^(L|R|LEFT|RIGHT)\s*(-?\d+(?:\.\d+)?)$/i);
  if (!match && !englishMatch) return null;
  const magnitude = Number(match?.[2] ?? englishMatch?.[2]);
  if (!Number.isFinite(magnitude)) return null;
  const side = match?.[1] ?? englishMatch?.[1]?.toUpperCase();
  return side === 'ซ้าย' || side === 'L' || side === 'LEFT' ? magnitude : -magnitude;
}

function formatLateralCorrectionThai(value, step = 1) {
  const rounded = roundTo(value, step);
  if (rounded == null) return '—';
  if (rounded > 0) return `ซ้าย ${Math.abs(rounded)}`;
  if (rounded < 0) return `ขวา ${Math.abs(rounded)}`;
  return 'ตรง';
}

function interpolateRows(rows, range) {
  if (!Array.isArray(rows) || rows.length === 0 || !Number.isFinite(Number(range))) return null;
  const sorted = [...rows]
    .filter((row) => Number.isFinite(Number(row.range)))
    .sort((a, b) => Number(a.range) - Number(b.range));
  if (sorted.length === 0) return null;
  const minRange = Number(sorted[0].range);
  const maxRange = Number(sorted[sorted.length - 1].range);
  if (range < minRange || range > maxRange) return null;
  let lo = sorted[0];
  let hi = sorted[sorted.length - 1];
  for (let index = 0; index < sorted.length - 1; index += 1) {
    const current = Number(sorted[index].range);
    const next = Number(sorted[index + 1].range);
    if (current <= range && next >= range) {
      lo = sorted[index];
      hi = sorted[index + 1];
      break;
    }
  }
  if (Number(lo.range) === Number(hi.range)) return { ...lo, range };
  const t = (range - Number(lo.range)) / (Number(hi.range) - Number(lo.range));
  const keys = Array.from(new Set([...Object.keys(lo), ...Object.keys(hi)]));
  return keys.reduce((result, key) => {
    const lowValue = lo[key];
    const highValue = hi[key];
    if (Number.isFinite(Number(lowValue)) && Number.isFinite(Number(highValue))) {
      result[key] = Number(lowValue) + t * (Number(highValue) - Number(lowValue));
      return result;
    }
    result[key] = lowValue ?? highValue ?? null;
    return result;
  }, { range });
}

function getRangeMetaForRows(rows) {
  const ranges = (Array.isArray(rows) ? rows : [])
    .map((row) => Number(row?.range))
    .filter((value) => Number.isFinite(value));
  if (!ranges.length) {
    return { minRange: null, maxRange: null, display: '—' };
  }
  const minRange = Math.min(...ranges);
  const maxRange = Math.max(...ranges);
  const minDisplay = expressRange10m(minRange);
  const maxDisplay = expressRange10m(maxRange);
  return {
    minRange,
    maxRange,
    display: minDisplay == null || maxDisplay == null ? '—' : `${minDisplay} - ${maxDisplay}`,
  };
}

function getFiringTableRangeMeta(rows) {
  const sourceRows = Array.isArray(rows) ? rows : [];
  const allRanges = getRangeMetaForRows(sourceRows);
  const lowRows = sourceRows.filter((row) => String(row?.curve ?? '0').trim() === '0');
  const highRows = sourceRows.filter((row) => String(row?.curve ?? '').trim() === '1');
  return {
    minRange: allRanges.minRange,
    maxRange: allRanges.maxRange,
    rangeLabel: allRanges.display,
    rangeByCurve: {
      low: getRangeMetaForRows(lowRows),
      high: getRangeMetaForRows(highRows),
    },
  };
}

function interpolateRowsByField(rows, field, targetValue) {
  if (!Array.isArray(rows) || rows.length === 0 || !Number.isFinite(Number(targetValue))) return null;
  const sorted = [...rows]
    .filter((row) => Number.isFinite(Number(row[field])))
    .sort((a, b) => Number(a[field]) - Number(b[field]));
  if (sorted.length === 0) return null;
  const minValue = Number(sorted[0][field]);
  const maxValue = Number(sorted[sorted.length - 1][field]);
  if (Number(targetValue) < minValue || Number(targetValue) > maxValue) return null;
  let lo = sorted[0];
  let hi = sorted[sorted.length - 1];
  for (let index = 0; index < sorted.length - 1; index += 1) {
    const current = Number(sorted[index][field]);
    const next = Number(sorted[index + 1][field]);
    if (current <= Number(targetValue) && next >= Number(targetValue)) {
      lo = sorted[index];
      hi = sorted[index + 1];
      break;
    }
  }
  if (Number(lo[field]) === Number(hi[field])) return { ...lo, [field]: Number(targetValue) };
  const t = (Number(targetValue) - Number(lo[field])) / (Number(hi[field]) - Number(lo[field]));
  const keys = Array.from(new Set([...Object.keys(lo), ...Object.keys(hi)]));
  return keys.reduce((result, key) => {
    const lowValue = lo[key];
    const highValue = hi[key];
    if (Number.isFinite(Number(lowValue)) && Number.isFinite(Number(highValue))) {
      result[key] = Number(lowValue) + t * (Number(highValue) - Number(lowValue));
      return result;
    }
    result[key] = lowValue ?? highValue ?? null;
    return result;
  }, { [field]: Number(targetValue) });
}

function interpolateNonZeroField(rows, range, field) {
  const interpolated = interpolateRows(rows, range);
  const directValue = Number(interpolated?.[field]);
  if (Number.isFinite(directValue) && directValue !== 0) return directValue;
  if (!Array.isArray(rows) || !Number.isFinite(Number(range))) return directValue;
  const usable = rows
    .filter((row) => Number.isFinite(Number(row.range)) && Number.isFinite(Number(row[field])) && Number(row[field]) !== 0)
    .sort((a, b) => Number(a.range) - Number(b.range));
  if (usable.length === 0) return directValue;
  const target = Number(range);
  let lo = usable[0];
  let hi = usable[usable.length - 1];
  for (let index = 0; index < usable.length - 1; index += 1) {
    const current = Number(usable[index].range);
    const next = Number(usable[index + 1].range);
    if (current <= target && next >= target) {
      lo = usable[index];
      hi = usable[index + 1];
      break;
    }
  }
  if (target < Number(usable[0].range)) {
    lo = usable[0];
    hi = usable[1] || usable[0];
  } else if (target > Number(usable[usable.length - 1].range)) {
    lo = usable[usable.length - 2] || usable[usable.length - 1];
    hi = usable[usable.length - 1];
  }
  if (Number(lo.range) === Number(hi.range)) return Number(lo[field]);
  const t = (target - Number(lo.range)) / (Number(hi.range) - Number(lo.range));
  return Number(lo[field]) + t * (Number(hi[field]) - Number(lo[field]));
}

function isTimeFuzeType(value) {
  const normalized = String(value || '').trim().toUpperCase();
  return normalized === 'TIME'
    || normalized === 'TI'
    || normalized === 'MTSQ'
    || normalized.startsWith('TIME ')
    || normalized.startsWith('TI ')
    || normalized.startsWith('MTSQ ')
    || normalized.includes('ช.เวลา');
}

function normalizeChargeValue(value) {
  return String(value ?? '').trim().replace(/^CHG\s*/i, '').replace(/^CHG/i, '').trim().toUpperCase();
}

function sameNumber(left, right, tolerance = 0.01) {
  if (left == null || left === '' || right == null || right === '') return false;
  const l = Number(left);
  const r = Number(right);
  return Number.isFinite(l) && Number.isFinite(r) && Math.abs(l - r) <= tolerance;
}

function sameOptionalText(left, right, normalizer = (value) => String(value ?? '').trim().toUpperCase()) {
  if (left == null || left === '' || right == null || right === '') return true;
  return normalizer(left) === normalizer(right);
}

function recordDateValue(record) {
  return new Date(record?.updatedAt || record?.savedAt || record?.createdAt || record?.metDtg || 0).getTime() || 0;
}

function metRecordMatchesContext(record, context) {
  const meta = record?.computeMeta || {};
  const totals = record?.totalCorrections || record?.metVeTotals || meta.totalCorrections || meta.metVeTotals || {};
  const recordRange = firstPresent(meta.gaugePointRange, totals.gaugePointRange, record?.gaugePointRange);
  if (context.chartRange != null && recordRange != null && expressRange10m(context.chartRange) !== expressRange10m(recordRange)) return false;
  if (context.targetAltitude != null && !sameNumber(firstPresent(meta.gaugePointTargetAltitude, meta.targetAlt), context.targetAltitude, 0.5)) return false;
  if (context.gunAltitude != null && !sameNumber(firstPresent(meta.gaugePointBatteryAltitude, meta.gunAlt, meta.altBtry), context.gunAltitude, 0.5)) return false;
  if (!sameOptionalText(firstPresent(meta.gaugePointFiringUnitId, meta.firingUnitId), context.firingUnitId)) return false;
  if (!sameOptionalText(firstPresent(meta.firingConditions?.charge, meta.metVeCharge, meta.regCorr?.data?.firingConditions?.charge), context.charge, normalizeChargeValue)) return false;
  if (!sameOptionalText(firstPresent(meta.firingConditions?.weaponType, meta.regCorr?.data?.firingConditions?.weaponType), context.weaponType)) return false;
  if (!sameOptionalText(meta.curve, context.curve, (value) => String(value ?? '').trim())) return false;
  if (meta.gaugePointMissionId && context.missionId && meta.gaugePointMissionId !== context.missionId) return false;
  return true;
}

function concurrentMetRecordMatchesContext(record, context) {
  const meta = record?.computeMeta || {};
  if (!sameOptionalText(firstPresent(meta.gaugePointFiringUnitId, meta.firingUnitId), context.firingUnitId)) return false;
  if (!sameOptionalText(firstPresent(meta.firingConditions?.charge, meta.regCorr?.data?.firingConditions?.charge), context.charge, normalizeChargeValue)) return false;
  if (!sameOptionalText(firstPresent(meta.firingConditions?.weaponType, meta.regCorr?.data?.firingConditions?.weaponType), context.weaponType)) return false;
  if (!sameOptionalText(firstPresent(meta.firingConditions?.curve, meta.curve, meta.regCorr?.data?.firingConditions?.curve), context.curve, (value) => String(value ?? '').trim())) return false;
  return true;
}

export function useMissionComputation({
  scenario,
  activeMission,
  metRecords = [],
  activeFiringPoint = null,
  activeSetup = null,
  firingUnitContextId = null,
}) {
  const [tableChoices, setTableChoices] = useState([]);
  const [selectedTableKey, setSelectedTableKey] = useState('');
  const [selectedCurve, setSelectedCurve] = useState('0');
  const [selectedTables, setSelectedTables] = useState({ F: null, G: null });
  const [loadingTables, setLoadingTables] = useState(false);
  const [selectedFiringUnitId, setSelectedFiringUnitId] = useState('');
  const [selectedShell, setSelectedShell] = useState('HE');
  const [selectedFuze, setSelectedFuze] = useState('QUICK');
  const [selectedRegistrationCorrectionId, setSelectedRegistrationCorrectionId] = useState('');
  const [correctionLineOverride, setCorrectionLineOverride] = useState(null);
  const [isPrecisionRegistration, setIsPrecisionRegistration] = useState(false);
  const [selectedWeight] = useState('2');
  const [useUserMvvCorr] = useState(false);
  const restoreContextRef = useRef('');
  const chargeSelectionDirtyRef = useRef(false);
  const correctionSelectionDirtyRef = useRef(false);

  useEffect(() => {
    let ignore = false;
    async function loadTableChoices() {
      try {
        const catalog = await loadFiringTableCatalog();
        if (ignore) return;
        const enriched = buildFiringTableChargeGroups(catalog, { primaryOnly: true })
          .map((choice) => choice.rangeMetaByType?.F
            ? choice
            : { ...choice, ...getFiringTableRangeMeta([]) });
        if (ignore) return;
        setTableChoices(enriched);
        setSelectedTableKey((current) => {
          const next = current && enriched.some((item) => item.key === current) ? current : '';
          if (!next) chargeSelectionDirtyRef.current = false;
          return next;
        });
      } catch {
        if (!ignore) {
          setTableChoices([]);
          chargeSelectionDirtyRef.current = false;
          setSelectedTableKey('');
        }
      }
    }
    loadTableChoices();
    return () => { ignore = true; };
  }, []);

  useEffect(() => {
    let ignore = false;
    async function loadSelectedTables() {
      if (!selectedTableKey) {
        setSelectedTables({ F: null, G: null });
        return;
      }
      const selectedTable = tableChoices.find((item) => item.key === selectedTableKey);
      if (!selectedTable) return;
      setLoadingTables(true);
      try {
        const [tableF, tableG] = await Promise.all([
          loadFiringTableDetail(selectedTable.tableIds?.F),
          loadFiringTableDetail(selectedTable.tableIds?.G),
        ]);
        if (ignore) return;
        setSelectedTables({ F: tableF, G: tableG });
        const curves = Array.from(new Set((tableF?.data || []).map((row) => String(row.curve ?? 0)))).sort();
        setSelectedCurve((current) => (curves.includes(current) ? current : (curves[0] || '0')));
      } catch {
        if (!ignore) setSelectedTables({ F: null, G: null });
      } finally {
        if (!ignore) setLoadingTables(false);
      }
    }
    loadSelectedTables();
    return () => { ignore = true; };
  }, [selectedTableKey, tableChoices]);

  useEffect(() => {
    const issuedFireOrderControls = activeMission?.fireOrder?.computationSnapshot?.controls
      || activeMission?.fireOrder?.computationSetup
      || null;
    const hasActiveSetup = Boolean(activeSetup?.id);
    const computedData = activeSetup?.computedData || (issuedFireOrderControls ? activeMission?.computedData : null);
    const cff = activeMission?.cff || {};
    const issuedSnapshotControls = activeSetup?.computationSnapshot?.controls
      || issuedFireOrderControls
      || null;
    const restoreContextKey = [
      activeMission?.id || '',
      activeFiringPoint?.id || '',
      activeSetup?.id || '',
      activeMission?.fireOrder?.id || activeMission?.fireOrder?.createdAt || '',
      firingUnitContextId || '',
    ].join(':');
    const contextChanged = restoreContextRef.current !== restoreContextKey;
    if (contextChanged) {
      restoreContextRef.current = restoreContextKey;
      chargeSelectionDirtyRef.current = false;
      correctionSelectionDirtyRef.current = false;
    }
    setSelectedFiringUnitId(
      firingUnitContextId != null ? String(firingUnitContextId) : (cff.firingUnit?.id || ''),
    );
    if (!hasActiveSetup && !issuedSnapshotControls) {
      setSelectedShell(cff.projectile || 'HE');
      setSelectedFuze(cff.fuze || 'QUICK');
      setIsPrecisionRegistration(false);
      if (contextChanged) {
        setSelectedTableKey('');
        setSelectedRegistrationCorrectionId('');
        setCorrectionLineOverride(null);
      }
      return;
    }
    if (!computedData && !issuedSnapshotControls) {
      setSelectedShell(cff.projectile || 'HE');
      setSelectedFuze(cff.fuze || 'QUICK');
      setIsPrecisionRegistration(false);
      if (contextChanged) {
        setSelectedTableKey('');
        setSelectedRegistrationCorrectionId('');
        setCorrectionLineOverride(null);
      }
      return;
    }
    const matchedTableKey = tableChoices.find(
      (item) => item.charge === (issuedSnapshotControls?.charge || computedData?.charge)
        && item.weaponType === (issuedSnapshotControls?.weaponType || computedData?.weaponType),
    )?.key;
    if (contextChanged || !chargeSelectionDirtyRef.current) {
      if (matchedTableKey) {
        setSelectedTableKey((current) => (current === matchedTableKey ? current : matchedTableKey));
      } else {
        setSelectedTableKey('');
      }
    }
    const curve = issuedSnapshotControls?.curve ?? computedData?.curve;
    if (curve != null) setSelectedCurve(String(curve));
    setSelectedShell(issuedSnapshotControls?.shell || computedData?.config?.selectedShell || cff.projectile || 'HE');
    setSelectedFuze(issuedSnapshotControls?.fuze || computedData?.config?.selectedFuze || cff.fuze || 'QUICK');
    setIsPrecisionRegistration(Boolean(
      activeSetup?.isPrecisionRegistration
      || issuedSnapshotControls?.isPrecisionRegistration
      || computedData?.config?.isPrecisionRegistration
    ));
    if (contextChanged || !correctionSelectionDirtyRef.current) {
      const savedCorrectionMode = issuedSnapshotControls?.correctionMode || computedData?.config?.correctionMode || null;
      const correctionId = issuedSnapshotControls?.correctionId;
      if (correctionId != null && correctionId !== '') {
        setSelectedRegistrationCorrectionId(String(correctionId));
      } else if (savedCorrectionMode === CORRECTION_MODE_MET_TO_TARGET || savedCorrectionMode === CORRECTION_MODE_MET_VE) {
        setSelectedRegistrationCorrectionId(savedCorrectionMode);
      } else {
        setSelectedRegistrationCorrectionId(
          computedData?.config?.metCorrectionId
            ? `met:${computedData.config.metCorrectionId}`
            : String(computedData?.config?.registrationCorrectionId ?? ''),
        );
      }
      const nextLineOverride = issuedSnapshotControls?.correctionLineOverride
        ?? activeMission?.fireOrder?.computationSnapshot?.activeCorrectionPolicy?.selectedLine
        ?? computedData?.config?.correctionLineOverride
        ?? computedData?.config?.activeCorrectionPolicy?.selectedLine
        ?? null;
      setCorrectionLineOverride(['totals', 'factors'].includes(nextLineOverride) ? nextLineOverride : null);
    }
  }, [
    activeMission?.id,
    activeMission?.computedData,
    activeMission?.fireOrder?.createdAt,
    activeMission?.fireOrder?.id,
    activeMission?.fireOrder?.computationSnapshot,
    activeMission?.fireOrder?.computationSetup,
    activeFiringPoint?.id,
    activeSetup?.id,
    activeSetup?.computedData,
    activeSetup?.computationSnapshot,
    firingUnitContextId,
    tableChoices,
  ]);

  useEffect(() => {
    if (!selectedRegistrationCorrectionId) return;
    const registrationCorrectionIds = new Set((scenario?.registrationCorrections || []).map((item) => String(item.id)));
    const metRecordIds = new Set((metRecords || []).map((item) => String(item?.id || '')));
    const issuedFireOrderControls = activeMission?.fireOrder?.computationSnapshot?.controls
      || activeMission?.fireOrder?.computationSetup
      || null;
    const isSyntheticMetMode = selectedRegistrationCorrectionId === CORRECTION_MODE_MET_TO_TARGET
      || selectedRegistrationCorrectionId === CORRECTION_MODE_MET_VE;

    if (selectedRegistrationCorrectionId.startsWith('met:')) {
      const metId = selectedRegistrationCorrectionId.slice(4);
      if (metId && !metRecordIds.has(metId)) {
        correctionSelectionDirtyRef.current = true;
        setSelectedRegistrationCorrectionId('');
        setCorrectionLineOverride(null);
      }
      return;
    }

    if (isSyntheticMetMode) {
      return;
    }

    if (!registrationCorrectionIds.has(String(selectedRegistrationCorrectionId))) {
      correctionSelectionDirtyRef.current = true;
      setSelectedRegistrationCorrectionId('');
      setCorrectionLineOverride(null);
    }
  }, [
    activeMission?.computedData,
    activeMission?.fireOrder?.computationSetup,
    activeMission?.fireOrder?.computationSnapshot,
    activeSetup?.computedData,
    metRecords,
    scenario?.registrationCorrections,
    selectedRegistrationCorrectionId,
  ]);

  const selectedTable = tableChoices.find((item) => item.key === selectedTableKey) || null;
  const firingUnit = useMemo(() => {
    const selectedUnit = (scenario?.firingUnits || []).find((item) => item.id === selectedFiringUnitId) || null;
    const unit = selectedUnit || (firingUnitContextId == null
      ? (scenario?.firingUnits || []).find((item) => item.id === activeMission?.cff?.firingUnit?.id)
        || activeMission?.cff?.firingUnit
        || null
      : null);
    if (!unit || !activeFiringPoint) return unit;
    return {
      ...unit,
      easting: activeFiringPoint.easting,
      northing: activeFiringPoint.northing,
      altitude: activeFiringPoint.altitude,
      azimuthOfLay: activeFiringPoint.azimuthOfLay ?? unit.azimuthOfLay,
      deflection: activeFiringPoint.deflection ?? unit.deflection,
      activeFiringPointId: activeFiringPoint.id,
      activeFiringPoint,
    };
  }, [activeFiringPoint, activeMission?.cff?.firingUnit, firingUnitContextId, scenario?.firingUnits, selectedFiringUnitId]);

  const observer = useMemo(() => (
    (scenario?.observers || []).find((item) => item.id === activeMission?.cff?.observer?.id)
    || activeMission?.cff?.observer
    || null
  ), [activeMission?.cff?.observer, scenario?.observers]);

  const targetEasting = activeMission?.cff?.targetEasting == null ? null : Number(activeMission.cff.targetEasting);
  const targetNorthing = activeMission?.cff?.targetNorthing == null ? null : Number(activeMission.cff.targetNorthing);
  const targetAltitude = activeMission?.cff?.targetAltitude == null ? 0 : Number(activeMission.cff.targetAltitude);
  const missionTargetNumber = activeMission?.targetNumber || activeMission?.cff?.targetNumber || null;
  const gunAltitude = firingUnit?.altitude == null ? Number(scenario?.gunAltitude || 0) : Number(firingUnit.altitude);

  const gunPolar = useMemo(() => (
    firingUnit?.easting == null || firingUnit?.northing == null || targetEasting == null || targetNorthing == null
      ? null
      : pol(firingUnit.easting, firingUnit.northing, targetEasting, targetNorthing)
  ), [firingUnit?.easting, firingUnit?.northing, targetEasting, targetNorthing]);
  const observerPolar = useMemo(() => (
    observer?.easting == null || observer?.northing == null || targetEasting == null || targetNorthing == null
      ? null
      : pol(observer.easting, observer.northing, targetEasting, targetNorthing)
  ), [observer?.easting, observer?.northing, targetEasting, targetNorthing]);

  const baseDeflection = Number.isFinite(Number(firingUnit?.deflection)) ? Number(firingUnit.deflection) : 3200;
  const azimuthOfLay = Number.isFinite(Number(firingUnit?.azimuthOfLay))
    ? Number(firingUnit.azimuthOfLay)
    : Number(scenario?.azimuthOfLay || 3200);
  const chartRange = gunPolar?.distanceMeters ?? null;
  const chartDirection = gunPolar?.directionMils ?? null;
  const chartDeflection = chartDirection == null ? null : normalizeMils(baseDeflection + (azimuthOfLay - chartDirection));
  const angleT = useMemo(() => {
    if (chartDirection == null || !observerPolar) return null;
    let angle = Math.abs(Number(chartDirection) - Number(observerPolar.directionMils));
    if (angle > 3200) angle = 6400 - angle;
    return roundTo(angle, 10);
  }, [chartDirection, observerPolar]);

  const filteredFRows = useMemo(() => (
    (selectedTables.F?.data || []).filter((row) => String(row.curve ?? 0) === selectedCurve)
  ), [selectedTables.F, selectedCurve]);
  const filteredGRows = useMemo(() => (
    (selectedTables.G?.data || []).filter((row) => String(row.curve ?? 0) === selectedCurve)
  ), [selectedTables.G, selectedCurve]);
  const tableFRowAtChtRg = useMemo(() => interpolateRows(filteredFRows, chartRange), [filteredFRows, chartRange]);
  const mvvCol10AtChtRg = useMemo(() => interpolateNonZeroField(filteredFRows, chartRange, 'col10_mv_decrease'), [filteredFRows, chartRange]);
  const tableGRow = useMemo(() => interpolateRows(filteredGRows, chartRange), [filteredGRows, chartRange]);

  const batteryMvv = useMemo(
    () => computeBatteryMvv(firingUnit?.gunMvvs, firingUnit?.gunCount),
    [firingUnit?.gunCount, firingUnit?.gunMvvs],
  );
  const mvvRangeCorr = useMemo(() => {
    if (batteryMvv == null || tableFRowAtChtRg == null || Math.abs(batteryMvv) < 0.05) return null;
    if (batteryMvv < 0) return roundTo(Math.abs(batteryMvv) * Math.abs(Number(mvvCol10AtChtRg ?? 0)), 10);
    return roundTo(-batteryMvv * Math.abs(Number(tableFRowAtChtRg.col11_mv_increase ?? 0)), 10);
  }, [batteryMvv, mvvCol10AtChtRg, tableFRowAtChtRg]);
  const weightRangeCorr = useMemo(() => {
    if (!tableFRowAtChtRg) return null;
    const deviation = Number(selectedWeight) - 2;
    if (deviation === 0) return null;
    if (deviation < 0) return roundTo(-Math.abs(deviation) * Math.abs(Number(tableFRowAtChtRg.col18_weight_decrease ?? 0)), 10);
    return roundTo(Math.abs(deviation) * Math.abs(Number(tableFRowAtChtRg.col19_weight_increase ?? 0)), 10);
  }, [selectedWeight, tableFRowAtChtRg]);
  const rangeBeforeRegistration = useMemo(() => (
    chartRange == null ? null : chartRange + (useUserMvvCorr ? (mvvRangeCorr ?? 0) : 0) + (weightRangeCorr ?? 0)
  ), [chartRange, mvvRangeCorr, useUserMvvCorr, weightRangeCorr]);

  const matchingRegistrationCorrections = useMemo(() => {
    const firingUnitId = firingUnit?.id || activeMission?.cff?.firingUnit?.id || null;
    return filterRegistrationCorrectionsForUnit(
      scenario?.registrationCorrections,
      firingUnitId,
      {
        weaponType: selectedTable?.weaponType,
        charge: selectedTable?.charge,
        curve: selectedCurve,
      }
    );
  }, [activeMission?.cff?.firingUnit?.id, firingUnit?.id, scenario?.registrationCorrections, selectedCurve, selectedTable?.charge, selectedTable?.weaponType]);

  useEffect(() => {
    if (!selectedRegistrationCorrectionId
      || selectedRegistrationCorrectionId.startsWith('met:')
      || selectedRegistrationCorrectionId === CORRECTION_MODE_MET_TO_TARGET
      || selectedRegistrationCorrectionId === CORRECTION_MODE_MET_VE) return;
    if (matchingRegistrationCorrections.some((item) => String(item.id) === String(selectedRegistrationCorrectionId))) return;
    correctionSelectionDirtyRef.current = true;
    setSelectedRegistrationCorrectionId('');
    setCorrectionLineOverride(null);
  }, [matchingRegistrationCorrections, selectedRegistrationCorrectionId]);
  const matchingMetCorrections = useMemo(() => (
    (metRecords || []).filter((record) => ['subsequent', 'metVE'].includes(record?.mode))
  ), [metRecords]);

  const metMatchContext = useMemo(() => ({
    missionId: activeMission?.id || null,
    chartRange,
    targetAltitude,
    gunAltitude,
    firingUnitId: firingUnit?.id || activeMission?.cff?.firingUnit?.id || null,
    charge: selectedTable?.charge || null,
    weaponType: selectedTable?.weaponType || null,
    curve: selectedCurve,
  }), [
    activeMission?.cff?.firingUnit?.id,
    activeMission?.id,
    chartRange,
    firingUnit?.id,
    gunAltitude,
    selectedCurve,
    selectedTable?.charge,
    selectedTable?.weaponType,
    targetAltitude,
  ]);
  const matchingPosCorrRecords = useMemo(() => (
    (metRecords || [])
      .filter((record) => record?.mode === 'concurrent' && concurrentMetRecordMatchesContext(record, metMatchContext))
      .sort((a, b) => recordDateValue(b) - recordDateValue(a))
  ), [metRecords, metMatchContext]);
  const matchingMetToTargetRecord = useMemo(() => (
    matchingMetCorrections
      .filter((record) => record.mode === 'subsequent' && metRecordMatchesContext(record, metMatchContext))
      .sort((a, b) => recordDateValue(b) - recordDateValue(a))[0] || null
  ), [matchingMetCorrections, metMatchContext]);
  const matchingMetVeRecord = useMemo(() => (
    matchingMetCorrections
      .filter((record) => record.mode === 'metVE' && metRecordMatchesContext(record, metMatchContext))
      .sort((a, b) => recordDateValue(b) - recordDateValue(a))[0] || null
  ), [matchingMetCorrections, metMatchContext]);
  const legacySelectedMetCorrection = selectedRegistrationCorrectionId.startsWith('met:')
    ? matchingMetCorrections.find((item) => `met:${item.id}` === selectedRegistrationCorrectionId) || null
    : null;
  const correctionMode = selectedRegistrationCorrectionId === CORRECTION_MODE_MET_TO_TARGET
    ? CORRECTION_MODE_MET_TO_TARGET
    : selectedRegistrationCorrectionId === CORRECTION_MODE_MET_VE
      ? CORRECTION_MODE_MET_VE
      : legacySelectedMetCorrection
        ? (legacySelectedMetCorrection.mode === 'metVE' ? CORRECTION_MODE_MET_VE : CORRECTION_MODE_MET_TO_TARGET)
        : selectedRegistrationCorrectionId && !selectedRegistrationCorrectionId.startsWith('met:')
          ? 'precision'
          : 'none';
  const selectedRegistrationCorrection = correctionMode === 'precision'
    ? matchingRegistrationCorrections.find((item) => item.id === selectedRegistrationCorrectionId) || null
    : null;
  const selectedMetCorrection = correctionMode === CORRECTION_MODE_MET_TO_TARGET
    ? (legacySelectedMetCorrection?.mode === 'subsequent' ? legacySelectedMetCorrection : matchingMetToTargetRecord)
    : correctionMode === CORRECTION_MODE_MET_VE
      ? (legacySelectedMetCorrection?.mode === 'metVE' ? legacySelectedMetCorrection : matchingMetVeRecord)
      : null;

  const selectedMetTotals = selectedMetCorrection?.totalCorrections
    || selectedMetCorrection?.metVeTotals
    || selectedMetCorrection?.computeMeta?.totalCorrections
    || selectedMetCorrection?.computeMeta?.metVeTotals
    || null;
  const selectedMetLazyZSnapshot = selectedMetCorrection?.lazyZSnapshot
    || selectedMetCorrection?.computeMeta?.lazyZSnapshot
    || selectedMetTotals?.lazyZSnapshot
    || null;
  const rawMetTotalRangeCorr = parseSignedCorrectionValue(selectedMetTotals?.totRangeCorr)
    ?? (selectedMetCorrection?.computeResult?.totalRgCorr != null
      ? Number(selectedMetCorrection.computeResult.totalRgCorr)
      : null);
  const rawMetTotalDfCorr = parseSignedCorrectionValue(selectedMetTotals?.totDfCorr);
  const rawMetTotalFuzeCorr = parseSignedCorrectionValue(selectedMetTotals?.totFuzeCorr);
  const snapshot = selectedRegistrationCorrection?.data?.snapshot || null;
  const factors = snapshot?.factors || selectedRegistrationCorrection?.data?.factors || null;
  const fallbackDiagramData = selectedRegistrationCorrection?.data
    ? {
      shd: selectedRegistrationCorrection.data.shd,
      dhd: selectedRegistrationCorrection.data.dhd,
      lazyZ: selectedRegistrationCorrection.data.lazyZ,
    }
    : null;
  const diagramData = selectedMetCorrection
    ? selectedMetLazyZSnapshot?.diagramData || null
    : snapshot?.diagramData || fallbackDiagramData;
  const diagramSvg = selectedMetCorrection
    ? selectedMetLazyZSnapshot?.diagramSvg || null
    : snapshot?.diagramSvg || null;
  const lazyZ = diagramData?.lazyZ || null;
  const metLazyZ = selectedMetLazyZSnapshot?.diagramData?.lazyZ || null;
  const metExportedFactors = selectedMetTotals?.factors || {};
  const metGaugePointRange = selectedMetCorrection?.computeMeta?.gaugePointRange
    ?? selectedMetCorrection?.totalCorrections?.gaugePointRange
    ?? selectedMetCorrection?.metVeTotals?.gaugePointRange
    ?? null;
  const metRangeMatch = Boolean(
    selectedMetCorrection
    && chartRange != null
    && metGaugePointRange != null
    && expressRange10m(chartRange) === expressRange10m(metGaugePointRange),
  );
  const metFactorLine = {
    rk: firstPresent(metExportedFactors.rk, selectedMetTotals?.rk?.display, metLazyZ?.rangeKLabel) ?? '—',
    tk: firstPresent(metExportedFactors.tk, selectedMetTotals?.tk?.display, metLazyZ?.timeKLabel) ?? '—',
    dk: firstPresent(metExportedFactors.dk, selectedMetTotals?.dk?.display, metLazyZ?.gftDeflectionLabel) ?? '—',
  };
  const registrationFactorLine = {
    rk: factors?.rk ?? '—',
    tk: factors?.tk ?? '—',
    dk: factors?.dk ?? '—',
  };
  const defaultCorrectionLine = selectedRegistrationCorrection || selectedMetCorrection ? 'factors' : 'none';
  const selectedCorrectionLine = defaultCorrectionLine;
  const registrationTotalLine = {
    totalRangeCorr: modelValueOrDash(lazyZ?.totalRangeCorrection),
    totalDrCorr: lazyZ?.totalDeflectionLabel ?? '—',
    totalFuzeCorr: modelValueOrDash(lazyZ?.totalFuzeCorrection),
    elev: diagramData?.dhd?.el == null ? '—' : formatPlainCorrectionValue(diagramData.dhd.el),
  };
  const metTotalLine = {
    totalRangeCorr: formatMetCorrectionValue(selectedMetTotals?.totRangeCorr),
    totalDrCorr: formatMetCorrectionValue(selectedMetTotals?.totDfCorr),
    totalFuzeCorr: formatMetCorrectionValue(selectedMetTotals?.totFuzeCorr),
    elev: formatPlainCorrectionValue(selectedMetTotals?.lazyZElev ?? selectedMetLazyZSnapshot?.diagramData?.dhd?.el),
  };
  const activeCorrectionPolicy = selectedRegistrationCorrection ? {
    sourceType: 'registration',
    correctionMode,
    selectedLine: selectedCorrectionLine,
    defaultLine: defaultCorrectionLine,
    overrideLine: null,
    rangeMatch: null,
    cffChtRange: chartRange,
    correctionChtRange: selectedRegistrationCorrection?.data?.shd?.range ?? null,
    totalLine: registrationTotalLine,
    factorLine: registrationFactorLine,
  } : selectedMetCorrection ? {
    sourceType: correctionMode === CORRECTION_MODE_MET_VE ? 'metVE' : 'metToTarget',
    correctionMode,
    selectedLine: selectedCorrectionLine,
    defaultLine: defaultCorrectionLine,
    overrideLine: null,
    rangeMatch: metRangeMatch,
    cffChtRange: chartRange,
    correctionChtRange: metGaugePointRange,
    totalLine: metTotalLine,
    factorLine: metFactorLine,
  } : {
    sourceType: 'none',
    correctionMode,
    selectedLine: 'none',
    defaultLine: 'none',
    overrideLine: null,
    rangeMatch: null,
    cffChtRange: chartRange,
    correctionChtRange: null,
    totalLine: { totalRangeCorr: '—', totalDrCorr: '—', totalFuzeCorr: '—', elev: '—' },
    factorLine: { rk: '—', tk: '—', dk: '—' },
  };
  const registrationRangeK = selectedRegistrationCorrection
    ? activeCorrectionPolicy.selectedLine === 'factors'
      ? parseFactor(factors?.rk)
      : null
    : selectedMetCorrection && activeCorrectionPolicy.selectedLine === 'factors'
      ? parseFactor(metFactorLine.rk)
      : null;
  const registrationTimeK = selectedRegistrationCorrection
    ? activeCorrectionPolicy.selectedLine === 'factors'
      ? parseFactor(factors?.tk)
      : null
    : selectedMetCorrection && activeCorrectionPolicy.selectedLine === 'factors'
      ? parseFactor(metFactorLine.tk)
      : null;
  const registrationDkMils = selectedRegistrationCorrection
    ? activeCorrectionPolicy.selectedLine === 'factors'
      ? parseLateralCorrectionThai(factors?.dk)
      : null
    : selectedMetCorrection && activeCorrectionPolicy.selectedLine === 'factors'
      ? parseLateralCorrectionThai(metFactorLine.dk)
      : null;
  const registrationTotalRangeCorr = selectedRegistrationCorrection ? parseSignedCorrectionValue(lazyZ?.totalRangeCorrection) : null;
  const registrationTotalDfCorr = selectedRegistrationCorrection
    ? (parseLateralCorrectionThai(lazyZ?.totalDeflectionLabel) ?? parseSignedCorrectionValue(lazyZ?.totalDeflectionCorrection))
    : null;
  const registrationTotalFuzeCorr = selectedRegistrationCorrection ? parseSignedCorrectionValue(lazyZ?.totalFuzeCorrection) : null;
  const selectedTotalRangeCorr = selectedMetCorrection ? rawMetTotalRangeCorr : registrationTotalRangeCorr;
  const selectedTotalDfCorr = selectedMetCorrection ? rawMetTotalDfCorr : registrationTotalDfCorr;
  const selectedTotalFuzeCorr = selectedMetCorrection ? rawMetTotalFuzeCorr : registrationTotalFuzeCorr;
  const metTotalRangeCorr = activeCorrectionPolicy.selectedLine === 'totals' ? selectedTotalRangeCorr : null;
  const metTotalDfCorr = activeCorrectionPolicy.selectedLine === 'totals' ? selectedTotalDfCorr : null;
  const metTotalFuzeCorr = activeCorrectionPolicy.selectedLine === 'totals' ? selectedTotalFuzeCorr : null;
  const savedAdjustFireMethod = resolveAdjustFireMethodForMission(activeMission, {
    activePairSetup: activeSetup,
  });
  const effectiveAdjustFireMethod = isPrecisionRegistration ? ADJUST_FIRE_METHOD_PRECISION : savedAdjustFireMethod;
  const isM17AdjustFirePrimary = effectiveAdjustFireMethod === ADJUST_FIRE_METHOD_M17;

  const totalAdjustedRange = useMemo(() => {
    if (rangeBeforeRegistration == null) return null;
    if (metTotalRangeCorr != null) return roundTo(Number(rangeBeforeRegistration) + Number(metTotalRangeCorr), 10);
    if (registrationRangeK == null) return rangeBeforeRegistration;
    return roundTo(Number(rangeBeforeRegistration) * Number(registrationRangeK), 10);
  }, [metTotalRangeCorr, rangeBeforeRegistration, registrationRangeK]);
  const recordOfFireUsesChartRangeOnly = useMemo(() => {
    if (isM17AdjustFirePrimary) return true;
    if (chartRange == null || totalAdjustedRange == null) return false;
    return Math.round(Number(chartRange)) === Math.round(Number(totalAdjustedRange));
  }, [chartRange, isM17AdjustFirePrimary, totalAdjustedRange]);
  const firingTableLookupRange = isM17AdjustFirePrimary ? chartRange : totalAdjustedRange;
  const tableFRow = useMemo(() => interpolateRows(filteredFRows, firingTableLookupRange), [filteredFRows, firingTableLookupRange]);
  const tableFReadingRow = useMemo(() => interpolateRows(filteredFRows, firingTableLookupRange), [filteredFRows, firingTableLookupRange]);

  const vi = chartRange == null ? null : roundTo(targetAltitude - gunAltitude, 1);
  const lowAngleSi = useMemo(() => {
    if (!Number.isFinite(Number(vi)) || !Number.isFinite(Number(chartRange)) || Number(chartRange) === 0) return null;
    const ratio = Math.abs(Number(vi) / Number(chartRange));
    const basic = Math.abs(Number(vi)) * 1.0186 / (Number(chartRange) / 1000);
    const largeAngle = Math.atan(ratio) * (6400 / (2 * Math.PI));
    const magnitude = Math.abs(basic) > 100 ? largeAngle : basic;
    return Number(vi) >= 0 ? magnitude : -magnitude;
  }, [vi, chartRange]);
  const angleSi = lowAngleSi == null ? null : (selectedCurve === '1' ? -lowAngleSi : lowAngleSi);
  const csf = angleSi == null || !tableGRow ? null : (angleSi >= 0 ? Number(tableGRow.csf_plus ?? 0) : Number(tableGRow.csf_minus ?? 0));
  const cas = angleSi == null || csf == null ? null : Math.abs(angleSi) * csf;
  const siteRaw = angleSi == null || cas == null ? null : roundTo(angleSi + cas, 0.1);
  const site = siteRaw == null ? null : roundHalfAwayFromZero(siteRaw, 1);
  const elevation = tableFRow?.elevation_mils == null ? null : roundTo(tableFRow.elevation_mils, 1);
  const drift = tableFRow?.drift_mils == null ? null : roundTo(tableFRow.drift_mils, 1);
  const standardAtAdjustedElevation = useMemo(() => (
    elevation == null ? null : interpolateRowsByField(filteredFRows, 'elevation_mils', elevation)
  ), [elevation, filteredFRows]);
  const tiAtAdjustedElevation = standardAtAdjustedElevation?.fuze_setting_graze == null
    ? null
    : roundTo(standardAtAdjustedElevation.fuze_setting_graze, 0.1);
  const adjustedFuzeSetting = useMemo(() => {
    if (tiAtAdjustedElevation == null) return null;
    const baseTi = Number(tiAtAdjustedElevation);
    if (!Number.isFinite(baseTi)) return null;
    if (isM17AdjustFirePrimary) return roundTo(baseTi, 0.1);
    if (metTotalFuzeCorr != null) return roundTo(baseTi + Number(metTotalFuzeCorr), 0.1);
    return registrationTimeK == null ? roundTo(baseTi, 0.1) : roundTo(baseTi * Number(registrationTimeK), 0.1);
  }, [isM17AdjustFirePrimary, metTotalFuzeCorr, registrationTimeK, tiAtAdjustedElevation]);
  const usesTimeFuze = isTimeFuzeType(selectedFuze);
  const timeFuzeHobCorr = !isM17AdjustFirePrimary && usesTimeFuze && Number.isFinite(Number(chartRange)) && Number(chartRange) > 0
    ? roundTo(20 / (Number(chartRange) / 1000), 1)
    : null;
  const totalSite = isM17AdjustFirePrimary || site == null
    ? null
    : usesTimeFuze
      ? roundTo(Number(site) + Number(timeFuzeHobCorr || 0), 1)
      : site;
  const qe = isM17AdjustFirePrimary
    ? elevation
    : elevation == null || totalSite == null ? null : roundTo(elevation + totalSite, 1);
  const directionCorrectionLabel = isM17AdjustFirePrimary ? 'DFT' : activeCorrectionPolicy.selectedLine === 'totals'
    ? 'DR'
    : activeCorrectionPolicy.selectedLine === 'factors'
      ? 'DFT+DK'
      : 'DFT';
  const directionCorrectionToFire = isM17AdjustFirePrimary ? null : activeCorrectionPolicy.selectedLine === 'totals'
    ? (metTotalDfCorr == null ? null : roundTo(metTotalDfCorr, 0.1))
    : drift == null
      ? null
      : roundTo(Number(drift) + (activeCorrectionPolicy.selectedLine === 'factors' ? Number(registrationDkMils ?? 0) : 0), 0.1);
  const directionCorrectionInactive = isM17AdjustFirePrimary;
  const siteInactive = isM17AdjustFirePrimary;
  const deflectionToFire = isM17AdjustFirePrimary
    ? chartDeflection
    : chartDeflection == null || directionCorrectionToFire == null
      ? null
      : normalizeMils(Number(chartDeflection) + Number(directionCorrectionToFire));

  const expressedChartRange = chartRange == null ? null : expressRange10m(chartRange);
  const expressedRangeBeforeRegistration = rangeBeforeRegistration == null ? null : expressRange10m(rangeBeforeRegistration);
  const expressedAdjustedRange = totalAdjustedRange == null ? null : expressRange10m(totalAdjustedRange);
  const expressedFiringTableRange = firingTableLookupRange == null ? null : expressRange10m(firingTableLookupRange);
  const curvesAvailable = useMemo(() => (
    Array.from(new Set((selectedTables.F?.data || []).map((row) => String(row.curve ?? 0)))).sort()
  ), [selectedTables.F]);
  const correctionLabel = selectedRegistrationCorrection
    ? `RK ${factors?.rk ?? '—'} | TK ${factors?.tk ?? '—'} | DK ${factors?.dk ?? '—'}`
    : selectedMetCorrection
      ? `RK ${metFactorLine.rk} | TK ${metFactorLine.tk} | DK ${metFactorLine.dk}`
      : 'ไม่ใช้';
  const adjRangeFormula = `ADJ RG = (${expressedChartRange ?? '—'} + ${useUserMvvCorr && mvvRangeCorr != null ? mvvRangeCorr : 0} + ${weightRangeCorr ?? 0}${metTotalRangeCorr != null ? ` + MET ${formatSigned(metTotalRangeCorr, 1)}` : ''}${registrationRangeK != null ? ` = ${expressedRangeBeforeRegistration ?? '—'} × RK ${formatFixed(registrationRangeK, 3)}` : ''}) = ${expressedAdjustedRange ?? '—'}`;
  const chartRangeKm = Number.isFinite(Number(chartRange)) && Number(chartRange) > 0 ? Number(chartRange) / 1000 : null;
  const hundredOverRange = chartRangeKm == null ? null : roundTo((100 / chartRangeKm) * 1.0186, 1);
  const fortyOverRange = chartRangeKm == null ? null : roundTo((40 / chartRangeKm) * 1.0186, 1);
  const twentyOverRange = chartRangeKm == null ? null : roundTo((20 / chartRangeKm) * 1.0186, 1);
  const worksheetRangeDisplay = isM17AdjustFirePrimary
    ? expressedChartRange
    : (expressedChartRange && expressedAdjustedRange && expressedChartRange !== expressedAdjustedRange)
    ? `${expressedChartRange}(${expressedAdjustedRange})`
    : expressedChartRange;
  const totalDeflectionLabel = activeCorrectionPolicy.selectedLine === 'totals'
    ? formatLateralCorrectionThai(selectedTotalDfCorr, 1)
    : firstPresent(
      factors?.totalDeflectionCorrection,
      lazyZ?.totalDeflectionLabel,
      registrationDkMils == null ? null : formatLateralCorrectionThai(registrationDkMils, 1),
    );
  const gftDeflectionLabel = activeCorrectionPolicy.selectedLine === 'totals'
    ? formatLateralCorrectionThai(selectedTotalDfCorr, 1)
    : firstPresent(
      factors?.gftDeflectionCorrection,
      factors?.dk,
      lazyZ?.gftDeflectionLabel,
    );
  const positionDeflectionLabel = firstPresent(
    factors?.positionDeflectionCorrection,
    lazyZ?.positionDeflectionLabel,
  );
  const totalDeflectionToFireLabel = directionCorrectionToFire == null
    ? null
    : formatLateralCorrectionThai(directionCorrectionToFire, 1);
  const tableFReadingSnapshot = {
    elevation,
    fuzeSetting: adjustedFuzeSetting,
    tableFuzeSetting: tiAtAdjustedElevation,
    deltaFsPer10mHob: tableFReadingRow?.delta_fs_per_10m_hob == null ? null : roundTo(tableFReadingRow.delta_fs_per_10m_hob, 0.01),
    deltaRangePerMil: tableFReadingRow?.delta_range_per_mil == null ? null : roundTo(tableFReadingRow.delta_range_per_mil, 0.1),
    fork: tableFReadingRow?.fork == null ? null : roundTo(tableFReadingRow.fork, 0.1),
    tof: tableFReadingRow?.tof_sec == null ? null : roundTo(tableFReadingRow.tof_sec, 0.1),
    driftMils: directionCorrectionInactive ? null : drift,
  };
  const tableGReadingSnapshot = {
    peR: tableGRow?.pe_r == null ? null : roundTo(tableGRow.pe_r, 1),
    peD: tableGRow?.pe_d == null ? null : roundTo(tableGRow.pe_d, 1),
    csfPlus: tableGRow?.csf_plus == null ? null : roundTo(tableGRow.csf_plus, 0.001),
    csfMinus: tableGRow?.csf_minus == null ? null : roundTo(tableGRow.csf_minus, 0.001),
    angleOfFall: tableGRow?.angle_of_fall == null ? null : roundTo(tableGRow.angle_of_fall, 1),
  };
  const cffObserverTargetDirection = activeMission?.cff?.observerTargetDirection
    ?? calculateObserverTargetDirection(activeMission?.cff?.observer, {
      easting: activeMission?.cff?.targetEasting,
      northing: activeMission?.cff?.targetNorthing,
    });
  const issuedTargetGrid = String(activeMission?.cff?.locMethod || '').toLowerCase() === 'grid'
    ? formatGridWithObserverDirection(
      activeMission?.cff?.targetEasting,
      activeMission?.cff?.targetNorthing,
      cffObserverTargetDirection,
    )
    : '';
  const issueSnapshot = {
    missionId: activeMission?.id || null,
    targetNumber: missionTargetNumber,
    correctionLabel,
    activeCorrectionPolicy,
    correction: selectedRegistrationCorrection ? {
      type: 'registration',
      id: selectedRegistrationCorrection.id,
      selectedLine: activeCorrectionPolicy.selectedLine,
      rk: factors?.rk ?? null,
      tk: factors?.tk ?? null,
      dk: factors?.dk ?? null,
      totalRangeCorr: registrationTotalLine.totalRangeCorr,
      totalDfCorr: registrationTotalLine.totalDrCorr,
      totalFuzeCorr: registrationTotalLine.totalFuzeCorr,
      elev: registrationTotalLine.elev,
    } : selectedMetCorrection ? {
      type: correctionMode,
      id: selectedMetCorrection.id,
      selectedLine: activeCorrectionPolicy.selectedLine,
      totRangeCorr: formatMetCorrectionValue(selectedMetTotals?.totRangeCorr),
      totDfCorr: formatMetCorrectionValue(selectedMetTotals?.totDfCorr),
      totFuzeCorr: formatMetCorrectionValue(selectedMetTotals?.totFuzeCorr),
      elev: metTotalLine.elev,
      rk: metFactorLine.rk,
      tk: metFactorLine.tk,
      dk: metFactorLine.dk,
    } : null,
    controls: {
      selectedFiringUnitId,
      selectedTableKey,
      charge: selectedTable?.charge || null,
      weaponType: selectedTable?.weaponType || null,
      curve: selectedCurve,
      shell: selectedShell,
      fuze: selectedFuze,
      correctionId: selectedRegistrationCorrectionId || '',
      correctionMode,
      correctionLineOverride: null,
      isPrecisionRegistration,
      adjustFireMethod: effectiveAdjustFireMethod,
      firingUnitName: formatFiringUnitName(firingUnit) || null,
      firingPointId: activeFiringPoint?.id || null,
      firingPointName: activeFiringPoint?.name || null,
      unitFiringPointLabel: formatUnitFiringPointLabel(formatFiringUnitName(firingUnit), activeFiringPoint?.name) || null,
      firingPointEasting: activeFiringPoint?.easting ?? null,
      firingPointNorthing: activeFiringPoint?.northing ?? null,
      firingPointAltitude: activeFiringPoint?.altitude ?? null,
    },
    values: {
      chartRange,
      expressedChartRange,
      firingTableLookupRange,
      expressedFiringTableRange,
      totalAdjustedRange,
      expressedAdjustedRange,
      recordOfFireUsesChartRangeOnly,
      chartDeflection,
      directionCorrectionLabel,
      directionCorrectionToFire,
      deflectionToFire,
      adjustedFuzeSetting,
      tiAtAdjustedElevation,
      timeFuzeHobCorr,
      totalSite,
      qe,
      elevation,
      site: siteInactive ? null : site,
      directionCorrectionInactive,
      siteInactive,
      isM17AdjustFirePrimary,
      vi,
      targetAltitude,
      gunAltitude,
      angleSi,
      csf,
      cas,
      angleT,
      drift: directionCorrectionInactive ? null : drift,
      rangeFactors: {
        hundredOverRange,
        fortyOverRange,
        twentyOverRange,
      },
      worksheet: {
        chartRange10: expressedChartRange,
        adjustedRange10: isM17AdjustFirePrimary ? expressedChartRange : expressedAdjustedRange,
        worksheetRangeDisplay,
        targetGrid: issuedTargetGrid,
      },
      correctionDisplay: {
        totalDeflectionLabel,
        gftDeflectionLabel,
        positionDeflectionLabel,
        totalDeflectionToFireLabel,
      },
      tableReadings: {
        F: tableFReadingSnapshot,
        G: tableGReadingSnapshot,
      },
    },
  };

  function buildComputedDataSnapshot(overrides = {}) {
    const sourceComputedData = activeSetup?.computedData || activeMission?.computedData || {};
    const sourceConfig = sourceComputedData.config || {};
    const nextIsPrecisionRegistration = overrides.isPrecisionRegistration ?? isPrecisionRegistration;
    const nextAdjustFireMethod = normalizeAdjustFireMethod(
      overrides.adjustFireMethod ?? (nextIsPrecisionRegistration ? ADJUST_FIRE_METHOD_PRECISION : firstPresent(sourceConfig.adjustFireMethod, savedAdjustFireMethod, activeMission?.cff?.adjustFireMethod)),
    );
    return {
      ...sourceComputedData,
      charge: selectedTable?.charge || '',
      weaponType: selectedTable?.weaponType || '',
      curve: selectedCurve,
      config: {
        ...sourceConfig,
        selectedShell,
        selectedFuze,
        correctionMode,
        registrationCorrectionId: selectedRegistrationCorrection?.id || null,
        metCorrectionId: selectedMetCorrection?.id || null,
        correctionLineOverride: null,
        activeCorrectionPolicy,
        firingPointId: activeFiringPoint?.id || null,
        isPrecisionRegistration: Boolean(nextIsPrecisionRegistration),
        adjustFireMethod: nextAdjustFireMethod,
      },
    };
  }

  async function saveSetup(overrides = {}) {
    if (!activeMission?.id) return { ok: false };
    const computedData = buildComputedDataSnapshot(overrides);
    const snapshot = captureComputationSnapshot({
      ...issueSnapshot,
      controls: {
        ...issueSnapshot.controls,
        isPrecisionRegistration: Boolean(computedData.config?.isPrecisionRegistration),
        adjustFireMethod: computedData.config?.adjustFireMethod || '',
      },
    });
    try {
      if (activeFiringPoint?.id) {
        await api.put(`/missions/${activeMission.id}/firing-point-setups/${activeFiringPoint.id}`, {
          firingUnitId: selectedFiringUnitId || null,
          computedData,
          computationSnapshot: snapshot,
          controls: snapshot.controls,
          isPrecisionRegistration: Boolean(computedData.config?.isPrecisionRegistration),
        });
      }
      await api.put(`/missions/${activeMission.id}/computed`, {
        computedData,
      });
      chargeSelectionDirtyRef.current = false;
      return { ok: true };
    } catch (error) {
      return { ok: false, error };
    }
  }

  function setSelectedTableKeyFromUser(nextValue) {
    chargeSelectionDirtyRef.current = true;
    setSelectedTableKey(nextValue);
  }

  return {
    saveSetup,
    controls: {
      tableChoices,
      selectedTableKey,
      setSelectedTableKey: setSelectedTableKeyFromUser,
      curvesAvailable,
      selectedCurve,
      setSelectedCurve,
      selectedShell,
      setSelectedShell,
      selectedFuze,
      setSelectedFuze,
      firingUnits: scenario?.firingUnits || [],
      selectedFiringUnitId,
      setSelectedFiringUnitId,
      projectiles: PROJECTILES,
      fuzeTypes: FUZE_TYPES,
      correctionOptions: { registration: matchingRegistrationCorrections, met: matchingMetCorrections, posCorr: matchingPosCorrRecords },
      matchingMetToTargetRecord,
      matchingMetVeRecord,
      selectedRegistrationCorrectionId,
      isPrecisionRegistration,
      setIsPrecisionRegistration,
      setSelectedRegistrationCorrectionId: (value) => {
        correctionSelectionDirtyRef.current = true;
        setSelectedRegistrationCorrectionId(value);
        setCorrectionLineOverride(null);
      },
      correctionLineOverride,
      setCorrectionLineOverride,
    },
    loadingTables,
    selectedTable,
    firingUnit,
    correctionLabel,
    selectedRegistrationCorrection,
    selectedMetCorrection,
    selectedMetTotals,
    correctionMode,
    metMatchContext,
    matchingMetToTargetRecord,
    matchingMetVeRecord,
    diagramData,
    diagramSvg,
    lazyZ,
    factors,
    activeCorrectionPolicy,
    issueSnapshot,
    activeFiringPoint,
    activeSetup,
    hasActiveFiringPoint: Boolean(activeFiringPoint?.id),
    hasActivePairSetup: Boolean(activeSetup?.id),
    values: {
      chartRange,
      expressedChartRange,
      firingTableLookupRange,
      expressedFiringTableRange,
      expressedAdjustedRange,
      recordOfFireUsesChartRangeOnly,
      chartDeflection,
      drift: directionCorrectionInactive ? null : drift,
      directionCorrectionLabel,
      directionCorrectionToFire,
      directionCorrectionInactive,
      siteInactive,
      isM17AdjustFirePrimary,
      adjRangeFormula,
      vi,
      angleSi,
      angleT,
      site: siteInactive ? null : site,
      elevation,
      qe,
      deflectionToFire,
      adjustedFuzeSetting,
      tiAtAdjustedElevation,
      timeFuzeHobCorr,
      totalSite,
      tableFReadingRow,
      usesTimeFuze,
      metTotalRangeCorr,
      metTotalDfCorr,
      metTotalFuzeCorr,
      registrationRangeK,
      registrationTimeK,
      registrationDkMils,
    },
  };
}
