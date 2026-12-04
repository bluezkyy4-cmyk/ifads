import { useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Check, LockKeyhole, PencilLine, RefreshCw, Send } from 'lucide-react';
import api from '../../utils/api';
import { useScenario } from '../../context/ScenarioContext';
import { useAuth } from '../../context/AuthContext';
import {
  expressRange10m,
  extractChargeValue,
  formatChargeCanonicalLabel,
  formatCircledNumber,
  formatFdcDtg,
  formatFiringUnitName,
  formatFuzeLabel,
  formatProjectileLabel,
  formatRoundsLabel,
  formatSpecialInstructions,
  formatWarningOrderAbbr,
  FUZE_TYPES,
  getUnitToFireGunCount,
  missionDisplayName,
  normalizeFireOrderLot,
  pol,
  PROJECTILES,
  rec,
} from '../../utils/military';
import {
  buildCorrectionIdentity,
  filterRegistrationCorrectionsForUnit,
  getCorrectionDisplayName,
  resolveRegistrationCorrectionFiringUnitId,
} from '../../utils/correctionIdentity';
import { buildFiringTableChargeGroups } from '../../utils/firingTableChoices';
import {
  buildFiringSheetNameForFireOrder,
  findFiringSheetForFiringContext,
  formatUnitFiringPointLabel,
  getFireOrderFiringPointId,
  getFireOrderFiringUnitId,
  resolveMissionFiringContext,
} from '../../utils/fireOrderContext';
import Modal from '../common/Modal';
import FireOrderPanel from '../FireOrder/FireOrderPanel';
import ObserverMessageComposer from '../FiringSheet/ObserverMessageComposer';
import { formatObserverMessageSummary } from '../../utils/observerMessages';
import { buildLazyZDiagramSvg } from './LazyZDiagram';
import { CORRECTION_MODE_MET_TO_TARGET, CORRECTION_MODE_MET_VE } from '../../hooks/useMissionComputation';
import { resolveRoundFiringGunCount } from '../../utils/repeatFireAmmo';
import {
  reusePreviousFireComputation,
  withoutRepeatFireCorrections,
} from '../../utils/repeatFireEvidence';
import {
  buildPrecisionTableFSource,
  derivePrecisionTimeFactors,
  interpolatePrecisionTableFTimeAtElevation,
  resolvePrecisionRegistrationRecord,
} from '../../utils/precisionRegistration';
import { buildRecordEvidenceEomWorksheetCells } from '../../utils/endOfMission';
import { calculateObserverTargetDirection, formatGridWithObserverDirection } from '../../utils/observerTargetDirection';
import {
  formatWorksheetCorrectionDisplay,
  formatWorksheetRecordCommand,
} from '../../utils/worksheetRecordDisplay';
import { computeBatteryMvv } from '../../utils/firingUnitGuns';
import {
  formatWorksheetBatteryLabel,
  formatWorksheetUnitToFireLabel,
  resolveWorksheetFiringUnit,
} from '../../utils/worksheetUnitContext';
import { normalizeWorksheetMilsCellValues } from '../../utils/worksheetMils';
import { loadFiringTableCatalog, loadFiringTableDetail } from '../../utils/firingTableRepository';
import {
  buildMassFireComputedValues,
  buildMassFireDisplayRows,
  isMassFireMemberOrder,
} from '../../utils/massFireWorksheet';
import SourceCellBadge from './PrecisionSourceBadge';

const ADJUST_FIRE_METHOD_M17 = 'm17-adjust-fire';
const ADJUST_FIRE_RECORD_KIND_OBSERVATION = 'observation';
const ADJUST_FIRE_RECORD_KIND_CORRECTION = 'correction';
const ADJUST_FIRE_RECORD_KIND_COMBINED = 'combined';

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

function roundHalfToEven(value, step = 1) {
  if (!Number.isFinite(Number(value))) return null;
  const scaled = Number(value) / step;
  const floor = Math.floor(scaled);
  const frac = scaled - floor;
  const EPSILON = 1e-10;
  const rounded = Math.abs(frac - 0.5) < EPSILON
    ? (floor % 2 === 0 ? floor : floor + 1)
    : Math.round(scaled);
  const result = rounded * step;
  const stepString = String(step);
  const decimals = stepString.includes('.') ? stepString.split('.')[1].length : 0;
  return Number(result.toFixed(decimals));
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

function formatLateralCorrectionThai(value, step = 1) {
  const rounded = roundTo(value, step);
  if (rounded == null) return '—';
  if (rounded > 0) return `ซ้าย ${Math.abs(rounded)}`;
  if (rounded < 0) return `ขวา ${Math.abs(rounded)}`;
  return 'ตรง';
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

function sumLateralCorrectionThaiLabels(labels, step = 1) {
  let hasValue = false;
  const total = labels.reduce((sum, label) => {
    const parsed = parseLateralCorrectionThai(label);
    if (parsed == null) return sum;
    hasValue = true;
    return sum + parsed;
  }, 0);
  return hasValue ? formatLateralCorrectionThai(total, step) : '';
}

function sumDeflectionWithLateralCorrection(deflection, correctionLabel) {
  if (!Number.isFinite(Number(deflection))) return '';
  const correction = parseLateralCorrectionThai(correctionLabel);
  if (correction == null) return '';
  return normalizeMils(Number(deflection) + correction);
}

function cloneSnapshot(value) {
  if (value == null) return value;
  return JSON.parse(JSON.stringify(value));
}

function registrationDtgNow() {
  const date = new Date();
  const dd = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const buddhistYear = String(date.getFullYear() + 543).slice(-2);
  return `${dd}${hh}${mm}${month}${buddhistYear}`;
}

function formatCorrectionRange(side, value) {
  if (!side) return '-';
  const displayValue = formatWorksheetCorrectionDisplay(value);
  if (displayValue === '-') return '-';
  return `${side} ${displayValue}`;
}

function getFiringSheetRoundRecordKind(round = {}) {
  const raw = String(round?.recordKind || round?.corrections?.recordKind || '').trim();
  if (
    raw === ADJUST_FIRE_RECORD_KIND_OBSERVATION
    || raw === ADJUST_FIRE_RECORD_KIND_CORRECTION
    || raw === ADJUST_FIRE_RECORD_KIND_COMBINED
  ) {
    return raw;
  }
  return ADJUST_FIRE_RECORD_KIND_COMBINED;
}

function isFiringSheetCorrectionRound(round = {}) {
  return getFiringSheetRoundRecordKind(round) !== ADJUST_FIRE_RECORD_KIND_OBSERVATION;
}

function getFiringSheetRecordEvidenceResult(round = {}) {
  const corrections = round?.corrections || {};
  if (corrections.fireType !== 'จบภารกิจ') return null;
  const result = corrections.recordEvidenceResult;
  return result && typeof result === 'object' ? result : null;
}

function getFiringSheetEffectiveCorrections(round = {}) {
  const corrections = round?.corrections || {};
  const recordEvidenceResult = getFiringSheetRecordEvidenceResult(round);
  if (!recordEvidenceResult) return withoutRepeatFireCorrections(corrections);
  return {
    ...corrections,
    ...recordEvidenceResult,
    fireType: corrections.fireType,
    evidenceFireType: corrections.evidenceFireType || 'บันทึกหลักฐานกะกำหนด จภ.',
  };
}

function getFiringSheetEffectiveAmmo(round = {}) {
  const ammo = round?.ammo || {};
  const recordEvidenceResult = getFiringSheetRecordEvidenceResult(round);
  if (!recordEvidenceResult) return ammo;
  return {
    ...ammo,
    count: 0,
    shell: recordEvidenceResult.shell || ammo.shell || null,
    fuze: recordEvidenceResult.fuze || ammo.fuze || null,
  };
}

function formatWorksheetCorrectionValue(value) {
  return formatWorksheetCorrectionDisplay(value);
}

function worksheetText(value) {
  if (value == null) return '';
  const text = String(value).trim();
  return text === '—' ? '' : text;
}

const WORKSHEET_LEGACY_SHIFT_START_CELL = 120;
const WORKSHEET_SHIFTED_VALUE_REPAIR_START_CELL = 121;
const WORKSHEET_SHIFTED_VALUE_REPAIR_SOURCE_END_CELL = 352;
const WORKSHEET_FOOTER_UNIT_MERGE_SHIFT_START_CELL = 354;
const WORKSHEET_INITIAL_AMMO_CELL = 121;
const WORKSHEET_RECORD_START_CELL = 144;
const WORKSHEET_FOOTER_UNIT_FP_CELL = 353;
const WORKSHEET_FOOTER_DTG_CELL = 355;
const WORKSHEET_FOOTER_SURVEY_GRID_CELL = 357;
const WORKSHEET_FOOTER_ALTITUDE_CELL = 359;
const WORKSHEET_FOOTER_TARGET_NUMBER_CELL = 361;
const M17_WORKSHEET_RECORD_START_CELL = WORKSHEET_RECORD_START_CELL;
const M17_WORKSHEET_RECORD_STRIDE = 16;
const SPECIAL_CORRECTION_WORKSHEET_FIRE_DATA_START_CELL = 148;
const SPECIAL_CORRECTION_WORKSHEET_FIRE_DATA_STRIDE = 16;

function isPreCell119LegacyWorksheetCellValues(cellValues = {}) {
  if (!cellValues || typeof cellValues !== 'object') return false;
  const hasValue = (cell) => Boolean(worksheetText(cellValues[cell]));
  return (
    (hasValue(120) && !hasValue(121))
    || (hasValue(143) && !hasValue(144))
    || (hasValue(147) && !hasValue(148))
  );
}

function shiftWorksheetCellValues(cellValues = {}, startCell = 0, delta = 1) {
  return Object.fromEntries(Object.entries(cellValues).map(([key, value]) => {
    const numericKey = Number(key);
    if (/^\d+$/.test(String(key)) && numericKey >= startCell) {
      return [String(numericKey + delta), value];
    }
    return [key, value];
  }));
}

function repairShiftedWorksheetBodyValues(cellValues = {}) {
  if (!cellValues || typeof cellValues !== 'object') return cellValues;
  const hasValue = (cell) => Boolean(worksheetText(cellValues[cell]));
  const shiftedInitialAmmo = !hasValue(121) && hasValue(122);
  const shiftedFirstRecordEnd = !hasValue(159) && hasValue(160);
  if (!shiftedInitialAmmo && !shiftedFirstRecordEnd) return cellValues;

  const repaired = { ...cellValues };
  for (let sourceCell = WORKSHEET_SHIFTED_VALUE_REPAIR_START_CELL + 1; sourceCell <= WORKSHEET_SHIFTED_VALUE_REPAIR_SOURCE_END_CELL; sourceCell += 1) {
    const value = cellValues[sourceCell];
    if (!worksheetText(value)) continue;
    repaired[String(sourceCell - 1)] = value;
    delete repaired[String(sourceCell)];
  }
  return repaired;
}

function normalizeFooterUnitMergeWorksheetCellValues(cellValues = {}) {
  if (!cellValues || typeof cellValues !== 'object') return cellValues;
  const hasValue = (cell) => Boolean(worksheetText(cellValues[cell]));
  if (hasValue(WORKSHEET_FOOTER_TARGET_NUMBER_CELL)) return cellValues;
  if (hasValue(362)) return shiftWorksheetCellValues(cellValues, WORKSHEET_FOOTER_UNIT_MERGE_SHIFT_START_CELL, -1);
  if (hasValue(363)) return shiftWorksheetCellValues(cellValues, WORKSHEET_FOOTER_UNIT_MERGE_SHIFT_START_CELL, -2);
  return cellValues;
}

function normalizeLegacyWorksheetCellValues(cellValues = {}) {
  if (!cellValues || typeof cellValues !== 'object') return {};
  let normalized = isPreCell119LegacyWorksheetCellValues(cellValues)
    ? shiftWorksheetCellValues(cellValues, WORKSHEET_LEGACY_SHIFT_START_CELL)
    : cellValues;
  normalized = normalizeFooterUnitMergeWorksheetCellValues(normalized);
  return normalizeWorksheetMilsCellValues(repairShiftedWorksheetBodyValues(normalized));
}

function formatWorksheetLotShort(value) {
  const text = worksheetText(value);
  if (!text) return '';
  const normalized = normalizeFireOrderLot(text, '');
  const lotText = normalized || text;
  const match = lotText.match(/งวดงาน\s*([กขค])|^([กขค])$/);
  return match ? (match[1] || match[2]) : lotText;
}

function formatWorksheetChargeShort(value) {
  const text = worksheetText(value);
  if (!text) return '';
  return extractChargeValue(text) || text.replace(/^(CHG|บจ\.?)\s*/i, '').trim();
}

function normalizeM17WorksheetEvidenceRows(rows) {
  return (Array.isArray(rows) ? rows : []).slice(0, 13).map((row, index) => ({
    id: row?.id || `m17-evidence-${index + 1}`,
    label: worksheetText(row?.label) || `นัด ${index + 1}`,
    source: worksheetText(row?.source),
    deflectionDisplay: worksheetText(row?.deflectionDisplay),
    elevationDisplay: worksheetText(row?.elevationDisplay),
    qeDisplay: worksheetText(row?.qeDisplay),
    selectedVerticalMode: row?.selectedVerticalMode === 'qe' ? 'qe' : 'elevation',
    selectedVerticalDisplay: worksheetText(row?.selectedVerticalDisplay ?? row?.verticalToFireDisplay ?? row?.qeDisplay),
    fireType: worksheetText(row?.fireType),
    ammoCount: row?.ammoCount == null || row?.ammoCount === '' ? null : Number(row.ammoCount),
    ammoShell: worksheetText(row?.ammoShell),
    ammoFuze: worksheetText(row?.ammoFuze),
    roundLabel: worksheetText(row?.roundLabel),
  })).filter((row) => row.label || row.deflectionDisplay || row.selectedVerticalDisplay || row.qeDisplay);
}

function getM17WorksheetEvidenceAmmoCount(row = {}, context = {}) {
  const perGunCount = getWorksheetPerGunCount(row.ammoCount, 0);
  if (!perGunCount) return 0;
  if (row.fireType === 'ยิงหาผล') {
    return perGunCount * getWorksheetUnitGunCount(context.fireOrder?.unitToFire, context.cff, context.firingUnit);
  }
  return perGunCount;
}

function overlayM17WorksheetEvidenceRows(cellValues, rows, context = {}) {
  if (!Array.isArray(rows) || rows.length === 0) return cellValues;
  rows.forEach((row, index) => {
    const base = M17_WORKSHEET_RECORD_START_CELL + (index * M17_WORKSHEET_RECORD_STRIDE);
    if (!worksheetText(cellValues[base]) && row.label) cellValues[base] = row.label;
    if (row.deflectionDisplay) cellValues[base + 8] = row.deflectionDisplay;
    const verticalToFire = row.selectedVerticalDisplay || row.qeDisplay;
    if (verticalToFire) cellValues[base + 13] = verticalToFire;
    const ammoCount = getM17WorksheetEvidenceAmmoCount(row, context);
    if (ammoCount > 0) cellValues[base + 14] = formatCircledNumber(ammoCount);
  });
  return cellValues;
}

function getSpecialCorrectionFireDataSnapshot(fireOrder = {}) {
  return fireOrder?.computationSnapshot?.specialCorrectionFireData
    || fireOrder?.specialCorrectionFireData
    || null;
}

function normalizeSpecialCorrectionFireDataRows(snapshot = {}) {
  return (Array.isArray(snapshot?.rows) ? snapshot.rows : [])
    .map((row) => ({
      ...row,
      gun: Number(row?.gun),
    }))
    .filter((row) => Number.isFinite(row.gun))
    .sort((a, b) => a.gun - b.gun);
}

function getSpecialCorrectionReservedWorksheetRows(snapshot = {}) {
  const rowCount = normalizeSpecialCorrectionFireDataRows(snapshot).length;
  return rowCount > 0 ? Math.min(13, rowCount) : 0;
}

function formatSpecialWorksheetMaybeDecimal(value, decimals = 1) {
  if (!Number.isFinite(Number(value))) return '';
  const numeric = Number(value);
  return Number.isInteger(numeric)
    ? formatWorksheetNumber(numeric, 0)
    : formatWorksheetNumber(numeric, decimals);
}

function formatSpecialWorksheetRange(value) {
  if (!Number.isFinite(Number(value))) return '';
  return expressRange10m(Number(value));
}

function formatSpecialWorksheetSigned(value, step = 0.1) {
  if (!Number.isFinite(Number(value))) return '';
  return formatSigned(Number(value), step) || '';
}

function overlaySpecialCorrectionWorksheetFireDataRows(cellValues, snapshot = {}, context = {}) {
  const rows = normalizeSpecialCorrectionFireDataRows(snapshot);
  if (!rows.length) return cellValues;
  const write = (cell, value) => {
    const text = worksheetText(value);
    if (text) cellValues[cell] = text;
  };
  const primaryGunNumber = Number(snapshot.primaryGunNumber);
  const primaryRow = rows.find((row) => Number(row.gun) === primaryGunNumber) || rows[0];
  if (primaryRow) {
    write(63, formatSpecialWorksheetSigned(primaryRow.totalDfCorrection, 0.1));
    write(73, formatSpecialWorksheetMaybeDecimal(primaryRow.site, 1));
    write(83, formatSpecialWorksheetMaybeDecimal(primaryRow.elevation, 1));
    write(87, formatSpecialWorksheetRange(primaryRow.range));
    write(89, formatWorksheetNumber(primaryRow.chartDeflection, 0));
    write(91, formatWorksheetNumber(primaryRow.qe, 0));
    write(106, formatWorksheetNumber(primaryRow.deflection, 0));
  }

  const roundsPerGun = getWorksheetCell67RoundsPerGun(context.fireOrder, false);
  rows.forEach((row, index) => {
    const start = SPECIAL_CORRECTION_WORKSHEET_FIRE_DATA_START_CELL + (index * SPECIAL_CORRECTION_WORKSHEET_FIRE_DATA_STRIDE);
    write(start, `#${row.gun}`);
    write(start + 2, formatWorksheetNumber(row.chartDeflection, 0));
    write(start + 3, formatSpecialWorksheetSigned(row.totalDfCorrection, 0.1));
    write(start + 4, formatWorksheetNumber(row.deflection, 0));
    write(start + 5, formatSpecialWorksheetRange(row.range));
    write(start + 7, formatSpecialWorksheetMaybeDecimal(row.site, 1));
    write(start + 8, formatSpecialWorksheetMaybeDecimal(row.elevation, 1));
    write(start + 9, formatWorksheetNumber(row.qe, 0));
    write(start + 10, formatCircledNumber(roundsPerGun * (index + 1)));
    write(
      start + 11,
      formatWorksheetAmmoCompactLabel(
        context.fireOrder?.projectileEffect || row.shell || context.currentProjectile,
        context.fireOrder?.fuzeEffect || row.fuze || context.currentFuze,
      )
    );
  });
  return cellValues;
}

function formatWorksheetNumber(value, decimals = 0) {
  if (!Number.isFinite(Number(value))) return '';
  const step = decimals > 0 ? 10 ** -decimals : 1;
  const rounded = roundHalfToEven(value, step);
  if (rounded == null) return '';
  return decimals > 0 ? rounded.toFixed(decimals) : String(rounded);
}

function formatWorksheetDateTime(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = String(date.getFullYear());
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

const WORKSHEET_COLUMN_ORDER = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'R2', 'S', 'T', 'U'];

function worksheetRowStart(row) {
  const text = String(row);
  const match = text.match(/\d+/);
  return match ? Number(match[0]) : 0;
}

function worksheetColumnStart(col) {
  const text = String(col || '').trim();
  const start = text.split('/')[0]?.trim();
  const index = WORKSHEET_COLUMN_ORDER.indexOf(start);
  return index === -1 ? WORKSHEET_COLUMN_ORDER.length : index;
}

function sortWorksheetCellsByGrid(cells) {
  return [...cells].sort((a, b) => {
    const rowDiff = worksheetRowStart(a[0]) - worksheetRowStart(b[0]);
    if (rowDiff !== 0) return rowDiff;
    return worksheetColumnStart(a[1]) - worksheetColumnStart(b[1]);
  });
}

function isWorksheetHiddenCell(className = '') {
  return String(className || '').includes('worksheet-hidden');
}

function numberWorksheetCells(cells, startNumber = 1) {
  let nextNumber = startNumber;
  const numberedCells = cells.map(([row, col, label, className = '']) => {
    if (isWorksheetHiddenCell(className)) {
      return { row, col, label, className, cellNumber: null };
    }
    const cellNumber = nextNumber;
    nextNumber += 1;
    return { row, col, label, className, cellNumber };
  });
  return { numberedCells, nextNumber };
}

function formatWorksheetGrid(easting, northing, direction = null) {
  return formatGridWithObserverDirection(easting, northing, direction);
}

function isAdjustFireWarningOrder(value) {
  return String(value || '').trim().toUpperCase() === 'ADJUST FIRE';
}

function formatCffVertical(side, value) {
  if (value == null || value === '') return '';
  if (side === 'U') return `สูงขึ้น ${value}`;
  if (side === 'D') return `ต่ำลง ${value}`;
  return String(value);
}

function formatCffLateral(side, value) {
  if (value == null || value === '') return '';
  if (side === 'L') return `ซ้าย ${value}`;
  if (side === 'R') return `ขวา ${value}`;
  return String(value);
}

function formatCffRange(side, value) {
  if (value == null || value === '') return '';
  if (side === '+') return `เพิ่ม ${value}`;
  if (side === '-') return `ลด ${value}`;
  return String(value);
}

function formatTransmission3Line(cff = {}) {
  return [
    cff.targetDescription,
    cff.size,
    cff.projectile,
    cff.fuze,
    cff.methodOfControl,
    cff.dangerClose ? 'DANGER CLOSE' : '',
    cff.remarks,
  ].filter(Boolean).join(' / ');
}

function parseRoundCount(value, fallback = 1) {
  const match = String(value || '').match(/\d+(?:\.\d+)?/);
  if (!match) return fallback;
  const parsed = Number(match[0]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function getBatteryGunCount(cff = {}, firingUnit = null) {
  const count = Number(firingUnit?.gunCount ?? cff.firingUnit?.gunCount);
  return Number.isFinite(count) && count > 0 ? count : null;
}

function getWorksheetUnitGunCount(unitToFire, cff = {}, firingUnit = null) {
  return getUnitToFireGunCount(unitToFire, {
    batteryGunCount: getBatteryGunCount(cff, firingUnit),
  });
}

function getWorksheetPerGunCount(value, fallback = 1) {
  if (value == null || value === '') return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

function getWorksheetRecordActualAmmoCount(corrections = {}, ammo = {}, firingGunCount = 1) {
  if (corrections.noFire === true || Number(ammo.count) === 0) return 0;
  const perGunCount = getWorksheetPerGunCount(ammo.count, 1);
  if (corrections.fireType === 'ยิงหาผล' || corrections.fireType === 'ยิงซ้ำ') {
    return perGunCount * Math.max(1, Number(firingGunCount) || 1);
  }
  return perGunCount || 1;
}

function getWorksheetCell67RoundsPerGun(fireOrder = {}, adjustingElementApplies = false) {
  if (adjustingElementApplies) return parseRoundCount(fireOrder.adjustRounds, 1);
  return parseRoundCount(firstPresent(fireOrder.methodOfFireEffect, fireOrder.methodOfFFE, fireOrder.adjustRounds), 1);
}

function getWorksheetInitialFireOrderAmmoCount(cff = {}, fireOrder = {}, firingUnit = null, adjustingElementApplies = false) {
  const roundsPerGun = getWorksheetCell67RoundsPerGun(fireOrder, adjustingElementApplies);
  if (adjustingElementApplies) return roundsPerGun;
  return roundsPerGun * getWorksheetUnitGunCount(fireOrder.unitToFire, cff, firingUnit);
}

function formatWorksheetAdjustCommandLabel(fireOrder = {}, currentProjectile = '', currentFuze = '', firingUnit = null) {
  const unitLabel = formatWorksheetUnitToFireLabel(fireOrder.unitToFire, fireOrder, firingUnit);
  const roundsLabel = formatCircledNumber(parseRoundCount(fireOrder.adjustRounds, 1));
  const projectile = formatProjectileLabel(firstPresent(fireOrder.projectileAdj, currentProjectile));
  const fuze = formatFuzeLabel(firstPresent(fireOrder.fuzeAdj, currentFuze));
  return [unitLabel, fireOrder.adjustingElement, roundsLabel, projectile, fuze].filter(Boolean).join(' ');
}

function formatWorksheetEffectCommandLabel(fireOrder = {}, currentProjectile = '', currentFuze = '', firingUnit = null) {
  const unitLabel = formatWorksheetUnitToFireLabel(fireOrder.unitToFire, fireOrder, firingUnit);
  const roundsLabel = formatCircledNumber(getWorksheetCell67RoundsPerGun(fireOrder, false));
  const projectile = formatProjectileLabel(firstPresent(fireOrder.projectileEffect, fireOrder.shellFFE, currentProjectile));
  const lotCharge = firstPresent(
    fireOrder.lotChgEffect,
    [fireOrder.lotFFE, fireOrder.chargeFFE].filter(Boolean).join(' '),
  );
  const fuze = formatFuzeLabel(firstPresent(fireOrder.fuzeEffect, fireOrder.fuzeFFE, currentFuze));
  return [unitLabel, roundsLabel, projectile, lotCharge, fuze].filter(Boolean).join(' ');
}

function fireTypeSummary(corrections, ammo, fallbackProjectile, fallbackFuze) {
  if (corrections.evidenceFireType) return corrections.evidenceFireType;
  const typeMap = { 'ปรับการยิง': 'ปย.', 'ยิงหาผล': 'ยผ.', 'ยิงซ้ำ': 'ยซ.', 'จบภารกิจ': 'จบ' };
  const typeLabel = typeMap[corrections.fireType] || corrections.fireType || 'ปย.';
  const shell = translateAmmoLabel(ammo.shell || fallbackProjectile || '');
  const fuze = translateAmmoLabel(ammo.fuze || fallbackFuze || '');
  const ammoLabel = [shell, fuze].filter(Boolean).join('/');
  const count = Number(ammo.count) || 1;
  const countLabel = count > 1 ? ` ${formatCircledNumber(count)}` : '';
  const noFireLabel = corrections.noFire === true ? ' · ไม่ยิง' : '';
  return [typeLabel, ammoLabel].filter(Boolean).join(' ') + countLabel + noFireLabel;
}

function getWorksheetAmmoType(entry, fallbackProjectile = '', fallbackFuze = '') {
  const ammo = getFiringSheetEffectiveAmmo(entry?.round || {});
  const shell = translateAmmoLabel(worksheetText(ammo.shell || fallbackProjectile));
  const fuze = translateAmmoLabel(worksheetText(ammo.fuze || fallbackFuze));
  return {
    shell,
    fuze,
    label: [shell, fuze].filter(Boolean).join('/'),
    signature: `${shell}::${fuze}`,
  };
}

function formatWorksheetAmmoCompactLabel(shellValue, fuzeValue) {
  return [
    translateAmmoLabel(worksheetText(shellValue)),
    translateAmmoLabel(worksheetText(fuzeValue)),
  ].filter(Boolean).join('');
}

function parseBurstCorrection(correctionBurst) {
  if (!correctionBurst) return { hobSign: 0, hobM: 0 };
  const str = String(correctionBurst).trim();
  const upMatch = str.match(/สูงขึ้น\s+(\d+(?:\.\d+)?)/);
  if (upMatch) return { hobSign: -1, hobM: Number(upMatch[1]) }; // Up → subtract FS
  const downMatch = str.match(/ลง\s+(\d+(?:\.\d+)?)/);
  if (downMatch) return { hobSign: 1, hobM: Number(downMatch[1]) }; // Down → add FS
  return { hobSign: 0, hobM: 0 };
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

function translateAmmoLabel(label) {
  if (!label) return label;
  const norm = String(label).trim().toUpperCase();
  const projectileLabel = formatProjectileLabel(norm);
  if (projectileLabel && projectileLabel !== norm) return projectileLabel;
  if (norm === 'TI' || norm === 'TIME') return 'ช.เวลา';
  if (norm === 'QUICK' || norm === 'Q') return 'ช.ไว';
  return label;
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

function interpolateRowsByField(rows, field, targetValue) {
  if (!Array.isArray(rows) || rows.length === 0 || !Number.isFinite(Number(targetValue))) return null;

  const sorted = [...rows]
    .filter((row) => Number.isFinite(Number(row[field])))
    .sort((a, b) => Number(a[field]) - Number(b[field]));

  if (sorted.length === 0) return null;

  const minValue = Number(sorted[0][field]);
  const maxValue = Number(sorted[sorted.length - 1][field]);
  if (targetValue < minValue || targetValue > maxValue) return null;

  let lo = sorted[0];
  let hi = sorted[sorted.length - 1];

  for (let index = 0; index < sorted.length - 1; index += 1) {
    const current = Number(sorted[index][field]);
    const next = Number(sorted[index + 1][field]);
    if (current <= targetValue && next >= targetValue) {
      lo = sorted[index];
      hi = sorted[index + 1];
      break;
    }
  }

  if (Number(lo[field]) === Number(hi[field])) return { ...lo, [field]: targetValue };

  const t = (targetValue - Number(lo[field])) / (Number(hi[field]) - Number(lo[field]));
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
  }, { [field]: targetValue });
}

function ValueField({
  label,
  value,
  mono = false,
  accent = false,
  formula = '',
  fieldId = '',
  activeEquation = null,
  onActivate = () => {},
  onDeactivate = () => {},
  registerRef = null,
}) {
  const formulaLines = Array.isArray(formula)
    ? formula
    : formula
      ? [formula, '']
      : [];
  const isSource = Boolean(activeEquation?.sourceIds?.includes(fieldId));
  const isTarget = Boolean(activeEquation?.targetId === fieldId);

  return (
    <div
      ref={(node) => registerRef?.(fieldId, node)}
      className={`group relative flex min-w-0 flex-col items-center rounded px-2 py-2 text-center transition-all ${
        isSource ? 'bg-fdc-dark/60 ring-1 ring-fdc-olive/20' : ''
      } ${
        isTarget ? 'bg-fdc-dark/70 ring-1 ring-fdc-yellow-focus shadow-[0_0_0_1px_var(--fdc-yellow-focus)]' : ''
      }`}
      onMouseEnter={() => {
        if (formulaLines.length > 0 && fieldId) onActivate();
      }}
      onMouseLeave={() => {
        if (formulaLines.length > 0 && fieldId) onDeactivate();
      }}
    >
      <div className="flex items-center justify-center gap-1 text-xs font-bold uppercase tracking-widest text-fdc-muted">
        <span>{label}</span>
      </div>
      <div className={`mt-1.5 min-h-[32px] text-center text-xl font-bold ${mono ? 'font-numeric' : ''} ${accent || isTarget ? 'text-fdc-yellow-text' : 'text-gray-200'}`}>
        {value === '' || value == null ? '—' : value}
      </div>
      {formulaLines.length > 0 ? (
        <div className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 hidden min-w-[220px] max-w-[300px] -translate-x-1/2 rounded border border-gray-600 bg-fdc-black px-3 py-2 shadow-lg group-hover:block">
          <div className="truncate text-xs leading-snug text-gray-200">{formulaLines[0]}</div>
          {formulaLines[1] ? (
            <div className="mt-1 truncate text-xs font-semibold leading-snug text-fdc-yellow-text">{formulaLines[1]}</div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function SurfaceSection({ title, children, className = '' }) {
  return (
    <section className={`border-t border-gray-800 pt-5 ${className}`}>
      <div className="mb-4 text-xs font-bold uppercase tracking-widest text-fdc-lime">{title}</div>
      {children}
    </section>
  );
}

function ComputationSection({ title, children, className = '' }) {
  return (
    <section className={`computation-section min-h-0 border-t border-fdc-grid/70 pt-2 ${className}`}>
      <div className="mb-1 truncate text-[clamp(8px,0.62vw,11px)] font-bold uppercase tracking-widest text-fdc-lime">
        {title}
      </div>
      {children}
    </section>
  );
}

function ComputationCell({ tag, value, source = '', mono = true, accent = false, highlight = false, textGlow = false, control = null, inactive = false, className = '' }) {
  return (
    <div
      className={`computation-cell flex min-w-0 flex-col items-center justify-center rounded-sm px-1.5 py-1.5 text-center ${
        highlight ? 'computation-cell-glow' : ''
      } ${inactive ? 'computation-cell-inactive' : ''} ${className}`.trim()}
    >
      <div className="computation-cell-label truncate font-bold uppercase text-fdc-muted">{tag}</div>
      {control || (
        <div className={`computation-cell-value mt-0.5 truncate font-bold ${mono ? 'font-numeric' : ''} ${accent || highlight || textGlow ? 'text-fdc-yellow-text' : 'text-gray-200'} ${textGlow ? 'computation-text-glow' : ''}`}>
          {value === '' || value == null ? '—' : value}
        </div>
      )}
      {source ? (
        <div className="computation-cell-source truncate font-numeric uppercase text-fdc-muted/70">{source}</div>
      ) : null}
    </div>
  );
}

function TaggedValue({ tag, value, mono = true, accent = false }) {
  return (
    <div className="flex min-w-0 flex-col items-center px-2 py-2 text-center">
      <div className="text-xs font-bold uppercase tracking-wider text-fdc-muted">
        {tag}
      </div>
      <div className={`mt-1.5 min-h-[32px] text-center text-xl font-bold ${mono ? 'font-numeric' : ''} ${accent ? 'text-fdc-yellow-text' : 'text-gray-200'}`}>
        {value === '' || value == null ? '—' : value}
      </div>
    </div>
  );
}

function ReadingLine({ title, items }) {
  return (
    <div className="min-w-0">
      <div className="computation-row-heading mb-1 truncate text-center font-bold uppercase text-fdc-muted">{title}</div>
      <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map((item) => (
          <ComputationCell
            key={item.tag || item[0]}
            tag={item.tag || item[0]}
            value={item.value ?? item[1]}
            source={item.source || ''}
            highlight={Boolean(item.highlight)}
            inactive={Boolean(item.inactive)}
          />
        ))}
      </div>
    </div>
  );
}

function PrecisionCell({ index, label, value, unit, sourceCell = null }) {
  return (
    <div className="precision-registration-row flex h-[56px] items-center justify-between gap-2 border-b border-fdc-grid/80 px-3 py-2">
      <div className="flex min-w-0 items-center gap-2">
        <span className="precision-registration-index shrink-0 text-h2 font-bold text-gray-500">({index})</span>
        <span className="precision-registration-label min-w-0 truncate whitespace-nowrap text-input font-semibold leading-none text-fdc-muted">{label}</span>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <SourceCellBadge cell={sourceCell} />
        <span className="precision-registration-value whitespace-nowrap font-numeric text-h2 font-bold leading-none text-fdc-yellow-text">{value ?? '—'}</span>
        <span className="precision-registration-unit whitespace-nowrap text-input leading-none text-gray-500">{unit}</span>
      </div>
    </div>
  );
}

function LazyZDiagram({ data }) {
  const chtRg = data?.dhd?.range ?? 'CHG RG';
  const rangeAtAdjEl = data?.lazyZ?.rangeAtAdjEl == null
    ? 'Range At adj Elev'
    : expressRange10m(data.lazyZ.rangeAtAdjEl);
  const adjEl = data?.dhd?.el == null ? 'adj Elev' : `${Math.round(Number(data.dhd.el))}`;
  const firstTi = data?.dhd?.ti == null ? 'First Ti' : `${formatFixed(data.dhd.ti, 1)}`;
  const tiAtAdjEl = data?.lazyZ?.tiAtAdjEl == null ? 'Ti At adj Elev' : `${formatFixed(data.lazyZ.tiAtAdjEl, 1)}`;
  const rangeDiff = data?.lazyZ?.totalRangeCorrection == null ? 'Range At adj Elev - CHG RG' : `ΔRG ${formatSigned(data.lazyZ.totalRangeCorrection, 1)}`;
  const tiDiff = data?.lazyZ?.totalFuzeCorrection == null ? 'First Ti - Ti At adj Elev' : `ΔTI ${formatSigned(roundTo(data.lazyZ.totalFuzeCorrection, 0.1), 0.1)}`;

  const left = 20;
  const top = 18;
  const cellWidth = 342;
  const cellHeight = 132;
  const width = cellWidth * 3;
  const height = cellHeight * 3;
  const x1 = left + cellWidth / 2;
  const x2 = left + cellWidth * 1.5;
  const x3 = left + cellWidth * 2.5;
  const y1 = top + cellHeight / 2;
  const y2 = top + cellHeight * 1.5;
  const y3 = top + cellHeight * 2.5;
  const diagonalStartOffsetX = 88;
  const diagonalStartOffsetY = 26;
  const diagonalEndOffsetX = 88;
  const diagonalEndOffsetY = 30;
  const topDiagonalX1 = x1 + diagonalStartOffsetX;
  const topDiagonalY1 = y2 - diagonalStartOffsetY;
  const topDiagonalX2 = x2 - diagonalEndOffsetX;
  const topDiagonalY2 = y1 + diagonalEndOffsetY;
  const bottomDiagonalX1 = x2 + diagonalStartOffsetX;
  const bottomDiagonalY1 = y3 - diagonalStartOffsetY;
  const bottomDiagonalX2 = x3 - diagonalEndOffsetX;
  const bottomDiagonalY2 = y2 + diagonalEndOffsetY;
  const topDiagonalAngle = -(Math.atan2(topDiagonalY1 - topDiagonalY2, topDiagonalX2 - topDiagonalX1) * 180) / Math.PI;
  const bottomDiagonalAngle = -(Math.atan2(bottomDiagonalY1 - bottomDiagonalY2, bottomDiagonalX2 - bottomDiagonalX1) * 180) / Math.PI;

  return (
    <div className="lazy-z-diagram -mt-2">
      <svg viewBox="0 0 1070 452" className="mx-auto h-[270px] w-full">
        <text x={x2} y={y1} textAnchor="middle" dominantBaseline="middle" fill="var(--fdc-registration-diagram-value)" fontSize="44" fontFamily="var(--font-family-numeric)" fontWeight="800">
          {String(rangeAtAdjEl)}
        </text>
        <text x={x1} y={y2} textAnchor="middle" dominantBaseline="middle" fill="var(--fdc-registration-diagram-value)" fontSize="44" fontFamily="var(--font-family-numeric)" fontWeight="800">
          {String(chtRg)}
        </text>
        <text x={x2} y={y2} textAnchor="middle" dominantBaseline="middle" fill="var(--fdc-registration-diagram-value)" fontSize="44" fontFamily="var(--font-family-numeric)" fontWeight="800">
          {String(adjEl)}
        </text>
        <text x={x3} y={y2} textAnchor="middle" dominantBaseline="middle" fill="var(--fdc-registration-diagram-value)" fontSize="44" fontFamily="var(--font-family-numeric)" fontWeight="800">
          {String(firstTi)}
        </text>
        <text x={x2} y={y3} textAnchor="middle" dominantBaseline="middle" fill="var(--fdc-registration-diagram-value)" fontSize="44" fontFamily="var(--font-family-numeric)" fontWeight="800">
          {String(tiAtAdjEl)}
        </text>

        <line x1={topDiagonalX1} y1={topDiagonalY1} x2={topDiagonalX2} y2={topDiagonalY2} stroke="var(--fdc-registration-diagram-line, #FFFFFF)" strokeWidth="7" />
        <line x1={x2} y1={y1 + 50} x2={x2} y2={y2 - 48} stroke="var(--fdc-registration-diagram-line, #FFFFFF)" strokeWidth="7" />
        <line x1={x2} y1={y2 + 50} x2={x2} y2={y3 - 48} stroke="var(--fdc-registration-diagram-line, #FFFFFF)" strokeWidth="7" />
        <line x1={bottomDiagonalX1} y1={bottomDiagonalY1} x2={bottomDiagonalX2} y2={bottomDiagonalY2} stroke="var(--fdc-registration-diagram-line, #FFFFFF)" strokeWidth="7" />

        <text
          x={(topDiagonalX1 + topDiagonalX2) / 2 - 8}
          y={(topDiagonalY1 + topDiagonalY2) / 2 - 18}
          fill="var(--fdc-registration-diagram-label, #FFFFFF)"
          fontSize="30" fontFamily="var(--font-family-numeric)"
          fontWeight="800"
          textAnchor="middle"
          transform={`rotate(${topDiagonalAngle} ${(topDiagonalX1 + topDiagonalX2) / 2 - 8} ${(topDiagonalY1 + topDiagonalY2) / 2 - 18})`}
        >
          {String(rangeDiff)}
        </text>
        <text
          x={(bottomDiagonalX1 + bottomDiagonalX2) / 2 + 6}
          y={(bottomDiagonalY1 + bottomDiagonalY2) / 2 + 34}
          fill="var(--fdc-registration-diagram-label, #FFFFFF)"
          fontSize="30" fontFamily="var(--font-family-numeric)"
          fontWeight="800"
          textAnchor="middle"
          transform={`rotate(${bottomDiagonalAngle} ${(bottomDiagonalX1 + bottomDiagonalX2) / 2 + 6} ${(bottomDiagonalY1 + bottomDiagonalY2) / 2 + 34})`}
        >
          {String(tiDiff)}
        </text>
      </svg>
    </div>
  );
}

export default function ComputationPanel({
  worksheetOnly = false,
  recordOfFireOnly = false,
  worksheetSyncOnly = false,
  autoSyncWorksheet = false,
  worksheetSyncRevision = 0,
  sheetCellValues = null,
  firingSheetId = null,
  preserveSavedWorksheetCells = false,
  showWorksheetCellNumbers = true,
  worksheetFontSizeDelta = 0,
  onSheetCreated = null,
  firingSheets = [],
  m17WorksheetEvidenceRows = [],
  onOpenFiringSheet = null,
  metRecords = [],
  readOnly = false,
  observerMessage = null,
  allowObserverMessage = false,
  onObserverMessageSent = null,
  previewSnapshot = null,
  missionOverride = null,
  currentFiringUnitId = '',
  currentFiringPointId = '',
  initialFocus = null,
  onRegistrationCorrectionSaved = null,
}) {
  const { activeMission: scenarioActiveMission, scenario, loadScenario } = useScenario();
  const activeMission = missionOverride || scenarioActiveMission;
  const { user } = useAuth();
  const [tableChoices, setTableChoices] = useState([]);
  const [selectedTableKey, setSelectedTableKey] = useState('');
  const [selectedCurve, setSelectedCurve] = useState('0');
  const [selectedTables, setSelectedTables] = useState({ F: null, G: null });
  const [loadingTables, setLoadingTables] = useState(false);
  const [saving, setSaving] = useState(false);
  const [useUserMvvCorr, setUseUserMvvCorr] = useState(false);
  const [activeEquation, setActiveEquation] = useState(null);
  const [showRoundsModal, setShowRoundsModal] = useState(false);
  const [showPrecisionModal, setShowPrecisionModal] = useState(false);
  const [precisionRangeSide, setPrecisionRangeSide] = useState('หน้า');
  const [precisionRangeValue, setPrecisionRangeValue] = useState('');
  const [precisionDeflectionSide, setPrecisionDeflectionSide] = useState('ซ้าย');
  const [precisionDeflectionValue, setPrecisionDeflectionValue] = useState('');
  const [selectedShell, setSelectedShell] = useState('HE');
  const [selectedFuze, setSelectedFuze] = useState('QUICK');
  const [selectedWeight, setSelectedWeight] = useState('2');
  const [isPrecisionRegistration, setIsPrecisionRegistration] = useState(false);
  const [selectedRegistrationCorrectionId, setSelectedRegistrationCorrectionId] = useState('');
  const [correctionLineOverride, setCorrectionLineOverride] = useState(null);
  const [savingRegistrationCorrection, setSavingRegistrationCorrection] = useState(false);
  const [showSavedRegistrationModal, setShowSavedRegistrationModal] = useState(false);
  const [deletingRegistrationCorrection, setDeletingRegistrationCorrection] = useState(false);
  const [showFiringSheetModal, setShowFiringSheetModal] = useState(false);
  const [showWorksheetModal, setShowWorksheetModal] = useState(false);
  const [showFiringSheetPicker, setShowFiringSheetPicker] = useState(false);
  const [showFireOrderModal, setShowFireOrderModal] = useState(false);
  const [savingFiringSheet, setSavingFiringSheet] = useState(false);
  const [fireOrderTargetSheetId, setFireOrderTargetSheetId] = useState(null);
  const [worksheetCorrectionSourceCell, setWorksheetCorrectionSourceCell] = useState('57');
  const [worksheetTooltip, setWorksheetTooltip] = useState(null);
  const [firingSheet, setFiringSheet] = useState(null);
  const [gunEvidenceDispatchRows, setGunEvidenceDispatchRows] = useState({});
  const [gunEvidenceLoadState, setGunEvidenceLoadState] = useState('idle');
  const [gunEvidenceLoadError, setGunEvidenceLoadError] = useState('');
  const [dispatchingEvidenceRoundId, setDispatchingEvidenceRoundId] = useState('');
  const [showObserverMessageComposer, setShowObserverMessageComposer] = useState(false);
  const [activeObserverMessage, setActiveObserverMessage] = useState(observerMessage);
  const normalizedM17WorksheetEvidenceRows = useMemo(
    () => normalizeM17WorksheetEvidenceRows(m17WorksheetEvidenceRows),
    [m17WorksheetEvidenceRows],
  );
  const m17WorksheetEvidenceSignature = useMemo(
    () => JSON.stringify(normalizedM17WorksheetEvidenceRows),
    [normalizedM17WorksheetEvidenceRows],
  );
  const worksheetSyncSignatureRef = useRef('');
  const massFireComputationSyncRef = useRef(new Set());
  const initialFocusKeyRef = useRef('');
  const normalizedUserRole = String(user?.role || '').toUpperCase();
  const canViewGunEvidence = ['ADMIN', 'FDO', 'COMPUTER', 'HCO'].includes(normalizedUserRole);
  const canDispatchGunEvidence = !readOnly && ['ADMIN', 'FDO', 'COMPUTER'].includes(normalizedUserRole);
  const canComposeObserverMessage = Boolean(
    worksheetOnly
    && allowObserverMessage
    && activeMission?.id
    && firingSheetId
    && ['ADMIN', 'FDO', 'COMPUTER', 'HCO'].includes(normalizedUserRole)
  );

  useEffect(() => {
    setActiveObserverMessage(observerMessage || null);
    setShowObserverMessageComposer(false);
  }, [firingSheetId, observerMessage]);
  const gunEvidenceRefreshSignature = useMemo(() => JSON.stringify({
    firingSheetId,
    sheetCellValues,
    rounds: (activeMission?.rounds || []).map((round) => ({
      id: round.id,
      corrections: round.corrections,
      ammo: round.ammo,
    })),
  }), [activeMission?.rounds, firingSheetId, sheetCellValues]);

  async function loadGunEvidenceDispatches() {
    if (!worksheetOnly || !activeMission?.id || !firingSheetId || !canViewGunEvidence) {
      setGunEvidenceDispatchRows({});
      setGunEvidenceLoadState('idle');
      setGunEvidenceLoadError('');
      return;
    }
    setGunEvidenceLoadState('loading');
    setGunEvidenceLoadError('');
    try {
      const { data } = await api.get(`/missions/${activeMission.id}/firing-sheets/${firingSheetId}/gun-dispatches`);
      setGunEvidenceDispatchRows(Object.fromEntries(
        (data?.rows || []).map((row) => [String(row.roundId), row]),
      ));
      setGunEvidenceLoadState('ready');
    } catch (error) {
      setGunEvidenceLoadState('error');
      setGunEvidenceLoadError(error?.response?.data?.error || 'โหลดสถานะการส่งหลักฐานไม่ได้');
      /* Preserve rows already shown while making the stale/error state explicit. */
    }
  }

  useEffect(() => {
    loadGunEvidenceDispatches();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [worksheetOnly, activeMission?.id, firingSheetId, canViewGunEvidence, gunEvidenceRefreshSignature]);

  async function handleDispatchGunEvidence(roundId) {
    if (readOnly || !activeMission?.id || !firingSheetId || !roundId || dispatchingEvidenceRoundId) return;
    setDispatchingEvidenceRoundId(String(roundId));
    try {
      const { data } = await api.post(
        `/missions/${activeMission.id}/firing-sheets/${firingSheetId}/rounds/${roundId}/gun-dispatch`,
      );
      setGunEvidenceDispatchRows((current) => {
        const key = String(roundId);
        const previous = current[key] || {};
        return {
          ...current,
          [key]: {
            ...previous,
            eligible: true,
            shotNumber: data?.shotNumber ?? previous.shotNumber,
            currentSignature: data?.dispatch?.sourceSignature ?? previous.currentSignature,
            stale: false,
            fired: false,
            requiresRecheck: false,
            latest: data?.dispatch || previous.latest,
          },
        };
      });
      await loadGunEvidenceDispatches();
      toast.success(`${data?.recheck ? 'ตรวจใหม่และ' : ''}ส่งหลักฐานนัดที่ ${data?.shotNumber || '—'} ไป G${(data?.recipientGunNumbers || []).join(', G')} แล้ว`);
    } catch (error) {
      toast.error(error.response?.data?.error || 'ส่งหลักฐานไป Gun ไม่สำเร็จ');
    } finally {
      setDispatchingEvidenceRoundId('');
    }
  }

  useEffect(() => {
    let ignore = false;

    async function loadTableChoices() {
      try {
        const catalog = await loadFiringTableCatalog();
        if (ignore) return;

        const grouped = buildFiringTableChargeGroups(catalog, { primaryOnly: true });

        setTableChoices(grouped);
        setSelectedTableKey((current) => (current && grouped.some((item) => item.key === current) ? current : ''));
      } catch {
        if (ignore) return;
        setTableChoices([]);
        setSelectedTableKey('');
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

        setSelectedTables({
          F: tableF,
          G: tableG,
        });

        const curves = Array.from(new Set((tableF?.data || []).map((row) => String(row.curve ?? 0)))).sort();
        setSelectedCurve((current) => (curves.includes(current) ? current : (curves[0] || '0')));
      } catch {
        if (ignore) return;
        setSelectedTables({ F: null, G: null });
      } finally {
        if (!ignore) setLoadingTables(false);
      }
    }

    loadSelectedTables();
    return () => { ignore = true; };
  }, [selectedTableKey, tableChoices]);

  useEffect(() => {
    const issuedSetup = activeMission?.fireOrder?.computationSetup || previewSnapshot?.controls || null;
    if (issuedSetup) {
      const matchedTableKey = tableChoices.find(
        (item) => item.charge === issuedSetup.charge && item.weaponType === issuedSetup.weaponType,
      )?.key || issuedSetup.selectedTableKey;

      if (matchedTableKey) {
        setSelectedTableKey((current) => (current === matchedTableKey ? current : matchedTableKey));
      }

      if (issuedSetup.curve != null) setSelectedCurve(String(issuedSetup.curve));
      setUseUserMvvCorr(false);
      setSelectedWeight('2');
      setSelectedShell(issuedSetup.shell || activeMission?.cff?.projectile || 'HE');
      setSelectedFuze(issuedSetup.fuze || activeMission?.cff?.fuze || 'QUICK');
      setIsPrecisionRegistration(false);
      const savedCorrectionMode = issuedSetup.correctionMode
        || previewSnapshot?.activeCorrectionPolicy?.correctionMode
        || previewSnapshot?.correction?.type
        || null;
      if (issuedSetup.correctionId) {
        setSelectedRegistrationCorrectionId(String(issuedSetup.correctionId));
      } else if (savedCorrectionMode === CORRECTION_MODE_MET_TO_TARGET || savedCorrectionMode === CORRECTION_MODE_MET_VE) {
        setSelectedRegistrationCorrectionId(savedCorrectionMode);
      } else {
        setSelectedRegistrationCorrectionId('');
      }
      setCorrectionLineOverride(
        ['totals', 'factors'].includes(issuedSetup.correctionLineOverride)
          ? issuedSetup.correctionLineOverride
          : ['totals', 'factors'].includes(previewSnapshot?.activeCorrectionPolicy?.selectedLine)
            ? previewSnapshot.activeCorrectionPolicy.selectedLine
            : null
      );
      return;
    }

    const computedData = activeMission?.computedData;
    if (!computedData) {
      setSelectedTableKey('');
      setUseUserMvvCorr(false);
      setSelectedWeight('2');
      setSelectedShell(activeMission?.cff?.projectile || 'HE');
      setSelectedFuze(activeMission?.cff?.fuze || 'QUICK');
      setIsPrecisionRegistration(false);
      setSelectedRegistrationCorrectionId('');
      setCorrectionLineOverride(null);
      return;
    }

    const matchedTableKey = tableChoices.find(
      (item) => item.charge === computedData.charge && item.weaponType === computedData.weaponType,
    )?.key;

    if (matchedTableKey) {
      setSelectedTableKey((current) => (current === matchedTableKey ? current : matchedTableKey));
    } else {
      setSelectedTableKey('');
    }

    if (computedData.curve != null) {
      setSelectedCurve(String(computedData.curve));
    }

    setUseUserMvvCorr(Boolean(computedData.config?.useUserMvvCorr));
    setSelectedWeight(String(computedData.config?.selectedWeight ?? '2'));
    setSelectedShell(computedData.config?.selectedShell || activeMission?.cff?.projectile || 'HE');
    setSelectedFuze(computedData.config?.selectedFuze || activeMission?.cff?.fuze || 'QUICK');
    setIsPrecisionRegistration(Boolean(computedData.config?.isPrecisionRegistration));
    const savedCorrectionMode = computedData.config?.correctionMode || null;
    if (savedCorrectionMode === CORRECTION_MODE_MET_TO_TARGET || savedCorrectionMode === CORRECTION_MODE_MET_VE) {
      setSelectedRegistrationCorrectionId(savedCorrectionMode);
    } else {
      setSelectedRegistrationCorrectionId(
        computedData.config?.metCorrectionId
          ? `met:${computedData.config.metCorrectionId}`
          : String(computedData.config?.registrationCorrectionId ?? ''),
      );
    }
    const nextLineOverride = computedData.config?.correctionLineOverride
      ?? computedData.config?.activeCorrectionPolicy?.selectedLine
      ?? null;
    setCorrectionLineOverride(['totals', 'factors'].includes(nextLineOverride) ? nextLineOverride : null);
  }, [activeMission?.id, activeMission?.fireOrder?.computationSetup, activeMission?.computedData, previewSnapshot, tableChoices]);

  const firingContext = useMemo(() => resolveMissionFiringContext({
    scenario,
    mission: activeMission,
    currentFiringUnitId,
    currentFiringPointId,
  }), [activeMission, currentFiringPointId, currentFiringUnitId, scenario]);
  const firingUnit = firingContext.firingUnit;
  const warningOrderLabel = String(activeMission?.cff?.warningOrder || '').trim().toUpperCase();
  const isAdjustFireMission = warningOrderLabel === 'AF' || warningOrderLabel.includes('ADJUST') || warningOrderLabel.includes('ปรับ');
  const precisionRegistrationEnabled = isAdjustFireMission && isPrecisionRegistration;

  useEffect(() => {
    if (initialFocus !== 'precision-registration') {
      if (!initialFocus) initialFocusKeyRef.current = '';
      return;
    }
    if (!activeMission?.id || !isAdjustFireMission) return;
    const focusKey = `${activeMission.id}:precision-registration`;
    if (initialFocusKeyRef.current === focusKey) return;
    initialFocusKeyRef.current = focusKey;
    setIsPrecisionRegistration(true);
    setShowRoundsModal(false);
    setShowPrecisionModal(true);
  }, [activeMission?.id, initialFocus, isAdjustFireMission]);

  const observer = useMemo(() => {
    if (!activeMission?.cff) return null;
    return (scenario?.observers || []).find((item) => item.id === activeMission.cff?.observer?.id) || activeMission.cff?.observer || null;
  }, [activeMission?.id, activeMission?.cff, scenario?.observers]);
  const activeMissionLabel = missionDisplayName(activeMission);
  const activeMissionTargetNumber = activeMission?.targetNumber || activeMission?.cff?.targetNumber || '';

  const targetEasting = activeMission?.cff?.targetEasting == null ? null : Number(activeMission.cff.targetEasting);
  const targetNorthing = activeMission?.cff?.targetNorthing == null ? null : Number(activeMission.cff.targetNorthing);
  const targetAltitude = activeMission?.cff?.targetAltitude == null ? 0 : Number(activeMission.cff.targetAltitude);
  const gunAltitude = firingUnit?.altitude == null ? Number(scenario?.gunAltitude || 0) : Number(firingUnit.altitude);

  const gunPolar = useMemo(() => {
    if (
      firingUnit?.easting == null
      || firingUnit?.northing == null
      || targetEasting == null
      || targetNorthing == null
    ) {
      return null;
    }
    return pol(firingUnit.easting, firingUnit.northing, targetEasting, targetNorthing);
  }, [firingUnit?.easting, firingUnit?.northing, targetEasting, targetNorthing]);

  const observerPolar = useMemo(() => {
    if (
      observer?.easting == null
      || observer?.northing == null
      || targetEasting == null
      || targetNorthing == null
    ) {
      return null;
    }
    return pol(observer.easting, observer.northing, targetEasting, targetNorthing);
  }, [observer?.easting, observer?.northing, targetEasting, targetNorthing]);

  const baseDeflection = Number.isFinite(Number(firstPresent(firingUnit?.activeFiringPoint?.deflection, firingUnit?.deflection)))
    ? Number(firstPresent(firingUnit?.activeFiringPoint?.deflection, firingUnit?.deflection))
    : 3200;
  const azimuthOfLay = Number.isFinite(Number(firstPresent(firingUnit?.activeFiringPoint?.azimuthOfLay, firingUnit?.azimuthOfLay)))
    ? Number(firstPresent(firingUnit?.activeFiringPoint?.azimuthOfLay, firingUnit?.azimuthOfLay))
    : Number(scenario?.azimuthOfLay || 3200);
  const chartRange = gunPolar?.distanceMeters ?? null;
  const chartDirection = gunPolar?.directionMils ?? null;
  const chartDeflection = chartDirection == null ? null : normalizeMils(baseDeflection + (azimuthOfLay - chartDirection));

  const filteredFRows = useMemo(() => (
    (selectedTables.F?.data || []).filter((row) => String(row.curve ?? 0) === selectedCurve)
  ), [selectedTables.F, selectedCurve]);

  const filteredGRows = useMemo(() => (
    (selectedTables.G?.data || []).filter((row) => String(row.curve ?? 0) === selectedCurve)
  ), [selectedTables.G, selectedCurve]);

  // Step 1: lookup at CHT RG → used only for col10/col11 correction factors
  const tableFRowAtChtRg = useMemo(() => interpolateRows(filteredFRows, chartRange), [filteredFRows, chartRange]);
  const mvvCol10AtChtRg = useMemo(() => (
    interpolateNonZeroField(filteredFRows, chartRange, 'col10_mv_decrease')
  ), [filteredFRows, chartRange]);
  const tableGRow = useMemo(() => interpolateRows(filteredGRows, chartRange), [filteredGRows, chartRange]);

  // ─── Battery MVV ───────────────────────────────────────────────────────────
  const batteryMvv = useMemo(
    () => computeBatteryMvv(firingUnit?.gunMvvs, firingUnit?.gunCount),
    [firingUnit?.gunCount, firingUnit?.gunMvvs],
  );

  // MVV range correction using col10/col11 at CHT RG
  const mvvRangeCorr = useMemo(() => {
    if (batteryMvv == null || tableFRowAtChtRg == null || Math.abs(batteryMvv) < 0.05) return null;
    if (batteryMvv < 0) {
      const factor = Math.abs(Number(mvvCol10AtChtRg ?? 0));
      return roundTo(Math.abs(batteryMvv) * factor, 10);
    }
    const factor = Math.abs(Number(tableFRowAtChtRg.col11_mv_increase ?? 0));
    return roundTo(-batteryMvv * factor, 10);
  }, [batteryMvv, mvvCol10AtChtRg, tableFRowAtChtRg]);

  const weightRangeCorr = useMemo(() => {
    if (!tableFRowAtChtRg) return null;
    const deviation = Number(selectedWeight) - 2;
    if (deviation === 0) return null;
    if (deviation < 0) {
      return roundTo(-Math.abs(deviation) * Math.abs(Number(tableFRowAtChtRg.col18_weight_decrease ?? 0)), 10);
    }
    return roundTo(Math.abs(deviation) * Math.abs(Number(tableFRowAtChtRg.col19_weight_increase ?? 0)), 10);
  }, [selectedWeight, tableFRowAtChtRg]);

  const rangeBeforeRegistration = useMemo(() => {
    if (chartRange == null) return null;
    return chartRange + (useUserMvvCorr ? (mvvRangeCorr ?? 0) : 0) + (weightRangeCorr ?? 0);
  }, [chartRange, useUserMvvCorr, mvvRangeCorr, weightRangeCorr]);

  const vi = chartRange == null ? null : roundTo(targetAltitude - gunAltitude, 1);
  const lowAngleSi = useMemo(() => {
    if (!Number.isFinite(Number(vi)) || !Number.isFinite(Number(chartRange)) || Number(chartRange) === 0) return null;
    const ratio = Math.abs(Number(vi) / Number(chartRange));
    const basic = Math.abs(Number(vi)) * 1.0186 / (Number(chartRange) / 1000);
    const largeAngle = Math.atan(ratio) * (6400 / (2 * Math.PI));
    const magnitude = Math.abs(basic) > 100 ? largeAngle : basic;
    return Number(vi) >= 0 ? magnitude : -magnitude;
  }, [vi, chartRange]);

  const angleSi = lowAngleSi == null
    ? null
    : (selectedCurve === '1' ? -lowAngleSi : lowAngleSi);

  const csf = angleSi == null || !tableGRow
    ? null
    : (angleSi >= 0 ? Number(tableGRow.csf_plus ?? 0) : Number(tableGRow.csf_minus ?? 0));
  const selectedCsfLabel = angleSi == null ? 'CSF' : (angleSi >= 0 ? 'CSF+' : 'CSF-');

  const cas = angleSi == null || csf == null ? null : Math.abs(angleSi) * csf;
  const siteRaw = angleSi == null || cas == null ? null : roundTo(angleSi + cas, 0.1);
  const site = siteRaw == null ? null : roundHalfAwayFromZero(siteRaw, 1);

  const angleT = useMemo(() => {
    if (chartDirection == null || !observerPolar) return null;
    let angle = Math.abs(Number(chartDirection) - Number(observerPolar.directionMils));
    if (angle > 3200) angle = 6400 - angle;
    return roundTo(angle, 10);
  }, [chartDirection, observerPolar]);

  const hobCorrBase = useMemo(() => {
    if (!Number.isFinite(Number(chartRange)) || Number(chartRange) <= 0) return null;
    return roundTo(20 / (Number(chartRange) / 1000), 1);
  }, [chartRange]);

  const selectedTable = tableChoices.find((item) => item.key === selectedTableKey) || null;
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
  }, [
    activeMission?.cff?.firingUnit?.id,
    firingUnit?.id,
    scenario?.registrationCorrections,
    selectedCurve,
    selectedTable?.charge,
    selectedTable?.weaponType,
  ]);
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

  useEffect(() => {
    if (!selectedRegistrationCorrectionId) return;
    if (selectedRegistrationCorrectionId === CORRECTION_MODE_MET_TO_TARGET || selectedRegistrationCorrectionId === CORRECTION_MODE_MET_VE) return;
    if (selectedRegistrationCorrectionId.startsWith('met:') && matchingMetCorrections.length === 0) return;
    const stillAvailable = selectedRegistrationCorrectionId.startsWith('met:')
      ? matchingMetCorrections.some((item) => `met:${item.id}` === selectedRegistrationCorrectionId)
      : matchingRegistrationCorrections.some((item) => item.id === selectedRegistrationCorrectionId);
    if (!stillAvailable) setSelectedRegistrationCorrectionId('');
  }, [matchingMetCorrections, matchingRegistrationCorrections, selectedRegistrationCorrectionId]);

  const selectedRegistrationCorrection = useMemo(() => (
    correctionMode !== 'precision'
      ? null
      : matchingRegistrationCorrections.find((item) => item.id === selectedRegistrationCorrectionId) || null
  ), [correctionMode, matchingRegistrationCorrections, selectedRegistrationCorrectionId]);
  const selectedMetCorrection = useMemo(() => (
    correctionMode === CORRECTION_MODE_MET_TO_TARGET
      ? (legacySelectedMetCorrection?.mode === 'subsequent' ? legacySelectedMetCorrection : matchingMetToTargetRecord)
      : correctionMode === CORRECTION_MODE_MET_VE
        ? (legacySelectedMetCorrection?.mode === 'metVE' ? legacySelectedMetCorrection : matchingMetVeRecord)
        : null
  ), [correctionMode, legacySelectedMetCorrection, matchingMetToTargetRecord, matchingMetVeRecord]);
  const activeMissionRegistrationCorrection = useMemo(() => {
    if (!activeMission?.id) return null;
    const currentFiringUnitId = firingUnit?.id || activeMission?.cff?.firingUnit?.id || null;
    const originals = (scenario?.registrationCorrections || []).filter((item) => (
      item.sourceMissionId === activeMission.id
      && !item.transferredFromCorrectionId
    ));
    return originals.find((item) => resolveRegistrationCorrectionFiringUnitId(item) === String(currentFiringUnitId))
      || originals.find((item) => !resolveRegistrationCorrectionFiringUnitId(item))
      || null;
  }, [
    activeMission?.cff?.firingUnit?.id,
    activeMission?.id,
    firingUnit?.id,
    scenario?.registrationCorrections,
  ]);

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
    rk: selectedRegistrationCorrection?.data?.factors?.rk ?? '—',
    tk: selectedRegistrationCorrection?.data?.factors?.tk ?? '—',
    dk: selectedRegistrationCorrection?.data?.factors?.dk ?? '—',
  };
  const defaultCorrectionLine = selectedRegistrationCorrection || selectedMetCorrection ? 'factors' : 'none';
  const selectedCorrectionLine = defaultCorrectionLine;
  const activeCorrectionPolicy = selectedRegistrationCorrection ? {
    sourceType: 'registration',
    correctionMode,
    selectedLine: selectedCorrectionLine,
    defaultLine: defaultCorrectionLine,
    overrideLine: null,
    rangeMatch: null,
    cffChtRange: chartRange,
    correctionChtRange: selectedRegistrationCorrection?.data?.shd?.range ?? null,
    totalLine: {
      totalRangeCorr: selectedRegistrationCorrection?.data?.lazyZ?.totalRangeCorrection ?? '—',
      totalDrCorr: selectedRegistrationCorrection?.data?.lazyZ?.totalDeflectionLabel ?? '—',
      totalFuzeCorr: selectedRegistrationCorrection?.data?.lazyZ?.totalFuzeCorrection ?? '—',
      elev: selectedRegistrationCorrection?.data?.dhd?.el == null ? '—' : formatPlainCorrectionValue(selectedRegistrationCorrection.data.dhd.el),
    },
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
    totalLine: {
      totalRangeCorr: formatMetCorrectionValue(selectedMetTotals?.totRangeCorr),
      totalDrCorr: formatMetCorrectionValue(selectedMetTotals?.totDfCorr),
      totalFuzeCorr: formatMetCorrectionValue(selectedMetTotals?.totFuzeCorr),
      elev: formatPlainCorrectionValue(selectedMetTotals?.lazyZElev ?? selectedMetLazyZSnapshot?.diagramData?.dhd?.el),
    },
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
  const metTotalRangeCorr = selectedMetCorrection && activeCorrectionPolicy.selectedLine === 'totals' ? rawMetTotalRangeCorr : null;
  const metTotalDfCorr = selectedMetCorrection && activeCorrectionPolicy.selectedLine === 'totals' ? rawMetTotalDfCorr : null;
  const metTotalFuzeCorr = selectedMetCorrection && activeCorrectionPolicy.selectedLine === 'totals' ? rawMetTotalFuzeCorr : null;

  const selectedRegistrationCorrectionLabel = selectedRegistrationCorrection
    ? `RK ${selectedRegistrationCorrection.data?.factors?.rk ?? '—'} | TK ${selectedRegistrationCorrection.data?.factors?.tk ?? '—'} | DK ${selectedRegistrationCorrection.data?.factors?.dk ?? '—'}`
    : selectedMetCorrection
      ? `RK ${metFactorLine.rk} | TK ${metFactorLine.tk} | DK ${metFactorLine.dk}`
      : correctionMode === CORRECTION_MODE_MET_TO_TARGET
        ? 'Met To Target'
        : correctionMode === CORRECTION_MODE_MET_VE
          ? 'Met + VE'
      : 'ไม่ใช้';
  const canDeleteRegistrationCorrection = ['ADMIN', 'FDO', 'COMPUTER'].includes(user?.role);
  const registrationRangeK = selectedRegistrationCorrection
    ? parseFactor(selectedRegistrationCorrection?.data?.factors?.rk)
    : selectedMetCorrection && activeCorrectionPolicy.selectedLine === 'factors'
      ? parseFactor(metFactorLine.rk)
      : null;
  const registrationTimeK = selectedRegistrationCorrection
    ? parseFactor(selectedRegistrationCorrection?.data?.factors?.tk)
    : selectedMetCorrection && activeCorrectionPolicy.selectedLine === 'factors'
      ? parseFactor(metFactorLine.tk)
      : null;
  const registrationDkMils = selectedRegistrationCorrection
    ? parseLateralCorrectionThai(selectedRegistrationCorrection?.data?.factors?.dk)
    : selectedMetCorrection && activeCorrectionPolicy.selectedLine === 'factors'
      ? parseLateralCorrectionThai(metFactorLine.dk)
      : null;
  const activeDkMils = activeCorrectionPolicy.selectedLine === 'factors' ? registrationDkMils : null;
  const activeDkDisplay = activeDkMils == null ? '—' : formatSigned(activeDkMils, 1);
  const selectedRegistrationSnapshot = useMemo(() => {
    const data = selectedRegistrationCorrection?.data;
    if (!data) return null;
    const carriedCas = firstPresent(
      data.siteData?.cas,
      data.source?.cas,
      data.snapshot?.siteData?.cas,
      data.snapshot?.source?.cas,
      data.snapshot?.diagramData?.siteData?.cas
    );
    const ensureCarriedCas = (snapshot) => {
      const inputs = Array.isArray(snapshot.inputs) ? snapshot.inputs : [];
      const hasCasInput = inputs.some((row) => String(row?.[0] || '').toUpperCase() === 'CAS');
      const nextInputs = hasCasInput
        ? inputs
        : [
            ...inputs.slice(0, 5),
            ['CAS', carriedCas],
            ...inputs.slice(5),
          ];
      const siteData = {
        ...(snapshot.siteData || {}),
        ...(data.siteData || {}),
        cas: carriedCas ?? snapshot.siteData?.cas ?? data.siteData?.cas ?? null,
      };
      return {
        ...snapshot,
        source: {
          ...(snapshot.source || {}),
          cas: firstPresent(snapshot.source?.cas, data.source?.cas, carriedCas),
        },
        siteData,
        inputs: nextInputs,
        diagramData: snapshot.diagramData
          ? {
              ...snapshot.diagramData,
              siteData: {
                ...(snapshot.diagramData.siteData || {}),
                ...siteData,
              },
            }
          : snapshot.diagramData,
      };
    };
    return ensureCarriedCas(data.snapshot || {
      registration: data.registration,
      source: data.source,
      siteData: data.siteData,
      inputs: [
        ['CHT RG', data.shd?.range],
        ['CHT DF', data.shd?.df],
        ['DHD DF', data.dhd?.df],
        ['DHD ELEV', data.dhd?.el],
        ['ADJ QE', data.registration?.adjQe ?? data.dhd?.adjQe ?? data.dhd?.qe],
        ['CAS', carriedCas],
        ['RG @ ELEV', data.lazyZ?.rangeAtAdjEl],
        ['DHD TI', data.dhd?.ti, data.sourceCells?.dhdTi ?? data.sourceCells?.tiAtElevation],
        ['TI @ ELEV', data.lazyZ?.tiAtAdjEl, data.sourceReferences?.tiAtElevation ?? data.sourceCells?.tiAtElevation],
      ],
      worksheetRows: [
        { index: 1, label: 'ระยะแผ่นเรขา', value: data.shd?.range, unit: '(10 ม.)' },
        { index: 2, label: 'ป.อยู่ หน้า/หลัง ศก.ร้อย', value: [data.worksheet?.rangeSide, data.worksheet?.rangeValue].filter(Boolean).join(' ') || '—', unit: '(10 ม.)' },
        { index: 3, label: 'ระยะที่ยิงได้ ((1) ± (2))', value: data.worksheet?.worksheetRange, unit: '(10 ม.)' },
        { index: 4, label: 'ป.อยู่ ซ้าย/ขวา ศก.ร้อย', value: [data.worksheet?.deflectionSide, data.worksheet?.deflectionValue].filter(Boolean).join(' ') || '—', unit: '(5 ม.)' },
        { index: 5, label: 'ระยะที่ยิงได้ (3)', value: data.worksheet?.worksheetRange, unit: '(10 ม.)' },
        { index: 9, label: 'มุมทิศกำหนด (7) ± (8)', value: data.worksheet?.worksheetDeflection, unit: '(1 มิล)' },
        { index: 10, label: 'มุมทิศแผ่นเรขา', value: data.shd?.df, unit: '(1 มิล)' },
        { index: 11, label: 'ตัวแก้มุมทิศทั้งสิ้น ((9) − (10))', value: data.lazyZ?.totalDeflectionLabel, unit: '(1 มิล)' },
        { index: 12, label: 'ตัวแก้มุมเยื้อง (ตรง สก)', value: data.lazyZ?.driftAtAdjEl == null ? '—' : formatLateralCorrectionThai(data.lazyZ.driftAtAdjEl, 1), unit: '(1 มิล)' },
        { index: 13, label: 'ตัวแก้มุมทิศประจำส่วนบรรจุ (11) − (12)', value: data.lazyZ?.gftDeflectionLabel, unit: '(1 มิล)' },
      ],
      diagramData: {
        shd: data.shd,
        dhd: data.dhd,
        lazyZ: data.lazyZ,
        siteData: data.siteData,
        sourceReferences: data.sourceReferences,
      },
      sourceReferences: data.sourceReferences,
      factors: data.factors,
    });
  }, [selectedRegistrationCorrection]);
  const totalAdjustedRange = useMemo(() => {
    if (rangeBeforeRegistration == null) return null;
    if (metTotalRangeCorr != null) return roundTo(Number(rangeBeforeRegistration) + Number(metTotalRangeCorr), 10);
    if (registrationRangeK == null) return rangeBeforeRegistration;
    return roundTo(Number(rangeBeforeRegistration) * Number(registrationRangeK), 10);
  }, [metTotalRangeCorr, rangeBeforeRegistration, registrationRangeK]);

  const recordOfFireUsesChartRangeOnly = useMemo(() => {
    if (String(activeMission?.computedData?.config?.adjustFireMethod || '') === ADJUST_FIRE_METHOD_M17) return true;
    if (chartRange == null || totalAdjustedRange == null) return false;
    return Math.round(Number(chartRange)) === Math.round(Number(totalAdjustedRange));
  }, [activeMission?.computedData?.config?.adjustFireMethod, chartRange, totalAdjustedRange]);

  const activeAdjustFireMethod = previewSnapshot?.controls?.adjustFireMethod
    || activeMission?.fireOrder?.computationSnapshot?.controls?.adjustFireMethod
    || activeMission?.fireOrder?.computationSetup?.adjustFireMethod
    || activeMission?.computedData?.config?.adjustFireMethod
    || '';
  const isM17AdjustFirePrimary = activeAdjustFireMethod === ADJUST_FIRE_METHOD_M17;
  const tableFLookupRange = useMemo(() => (
    isM17AdjustFirePrimary ? chartRange : totalAdjustedRange
  ), [chartRange, isM17AdjustFirePrimary, totalAdjustedRange]);

  // Step 2: main Table F lookup at final ADJ RG.
  const tableFRow = useMemo(() => interpolateRows(filteredFRows, tableFLookupRange), [filteredFRows, tableFLookupRange]);
  const tableFReadingRow = useMemo(() => interpolateRows(filteredFRows, tableFLookupRange), [filteredFRows, tableFLookupRange]);
  const adjustedFuzeSetting = useMemo(() => {
    if (tableFRow?.fuze_setting_graze == null) return null;
    const baseTi = Number(tableFRow.fuze_setting_graze);
    if (!Number.isFinite(baseTi)) return null;
    if (isM17AdjustFirePrimary) return roundTo(baseTi, 0.1);
    if (metTotalFuzeCorr != null) return roundTo(baseTi + Number(metTotalFuzeCorr), 0.1);
    return registrationTimeK == null ? roundTo(baseTi, 0.1) : roundTo(baseTi * Number(registrationTimeK), 0.1);
  }, [isM17AdjustFirePrimary, metTotalFuzeCorr, registrationTimeK, tableFRow]);
  const elevation = tableFRow?.elevation_mils == null ? null : roundTo(tableFRow.elevation_mils, 1);
  const drift = tableFRow?.drift_mils == null ? null : roundTo(tableFRow.drift_mils, 1);
  const directionCorrectionInactive = isM17AdjustFirePrimary;
  const siteInactive = isM17AdjustFirePrimary;
  const qe = isM17AdjustFirePrimary
    ? elevation
    : elevation == null || site == null ? null : roundTo(elevation + site, 1);
  const deflectionToFire = isM17AdjustFirePrimary
    ? chartDeflection
    : chartDeflection == null || (metTotalDfCorr == null && drift == null)
      ? null
      : normalizeMils(chartDeflection + (metTotalDfCorr ?? (drift + (registrationDkMils ?? 0))));
  // ───────────────────────────────────────────────────────────────────────────
  const expressedChartRange = chartRange == null ? null : expressRange10m(chartRange);
  const expressedRangeBeforeRegistration = rangeBeforeRegistration == null ? null : expressRange10m(rangeBeforeRegistration);
  const expressedAdjustedRange = totalAdjustedRange == null ? null : expressRange10m(totalAdjustedRange);
  const expressedFiringTableRange = tableFLookupRange == null ? null : expressRange10m(tableFLookupRange);
  const adjustedRangeChanged = expressedChartRange != null
    && expressedAdjustedRange != null
    && expressedChartRange !== expressedAdjustedRange;
  const usesMvvCol10 = useUserMvvCorr && batteryMvv != null && Number(batteryMvv) < -0.05;
  const usesMvvCol11 = useUserMvvCorr && batteryMvv != null && Number(batteryMvv) > 0.05;
  const weightDeviation = Number(selectedWeight) - 2;
  const usesWeightCol18 = weightDeviation < 0;
  const usesWeightCol19 = weightDeviation > 0;
  const usesTimeFuze = isTimeFuzeType(selectedFuze);

  const worksheetCellSourceMap = useMemo(() => {
    const chtKm = chartRange != null ? (chartRange / 1000).toFixed(3) : '—';
    const fmt = (v) => (v == null ? '—' : v);
    return {
      4: 'ผตก. / Observer callsign',
      6: 'ป.ยิง / Warning Order (CFF)',
      8: `หมายเลขเป้า: ${activeMissionLabel}`,
      12: `ความสูงเป้า / Target Alt (CFF): ${fmt(activeMission?.cff?.targetAltitude)} m`,
      14: 'ตัวแก้ ท ปจ.บจ. / GFT Deflection Corr',
      16: 'F:∆FS/10m HOB @ ADJ RG',
      18: 'พิกัดเป้า / Target Grid (CFF)',
      22: `ความสูงที่ตั้ง / Gun Alt: ${fmt(firingUnit?.altitude ?? gunAltitude)} m`,
      24: metTotalDfCorr != null ? null : `Drift (F:DRIFT @ ADJ RG): ${fmt(drift)} mils`,
      25: `100/R = (100 ÷ ${chtKm} km) × 1.0186`,
      26: `100/R = (100 ÷ ${chtKm} km) × 1.0186`,
      38: `VI = Target Alt − Gun Alt = ${fmt(vi)} m`,
      40: 'ตัวแก้ ท ที่ตั้ง / Position Deflection Corr',
      41: `40/R = (40 ÷ ${chtKm} km) × 1.0186`,
      42: `40/R = (40 ÷ ${chtKm} km) × 1.0186`,
      57: `20/R = (20 ÷ ${chtKm} km) × 1.0186`,
      58: `20/R = (20 ÷ ${chtKm} km) × 1.0186`,
      63: metTotalDfCorr != null
        ? `TOT DF (Met): ${fmt(metTotalDfCorr)} mils`
        : 'ตัวแก้มุมเยื้องรวม = GFT(14) + Drift(24) + Pos(40)',
      65: 'ตัวแก้ที่เลือก — เลือกจาก cell 25 / 41 / 57',
      67: 'Fire Command Summary',
      73: `Site = ∠SI + CAS = ${fmt(angleSi == null ? null : roundTo(angleSi, 0.1))} + ${fmt(cas == null ? null : roundTo(cas, 0.1))} = ${fmt(site)} mils`,
      77: 'Initial Fire Order command',
      83: `F:EL @ ADJ RG = ${fmt(elevation)} mils`,
      85: 'Special Instructions / Method of Control (CFF)',
      87: `Range: CHT ${fmt(expressedChartRange)}${adjustedRangeChanged ? ` → ADJ ${fmt(expressedAdjustedRange)}` : ''} (10m)`,
      89: `CHT DF = ${fmt(chartDeflection)} mils`,
      91: `QE = EL + Site = ${fmt(elevation)} + ${fmt(site)} = ${fmt(qe)} mils`,
      96: `Projectile: ${formatProjectileLabel(selectedShell, { field: 'thai', includeEnglish: true })}`,
      98: 'Lot / งวดงาน short display',
      100: `Charge short display: ${selectedTable?.charge || '—'}`,
      102: `Fuze: ${selectedFuze}`,
      104: `TI (F:FS adj) = ${fmt(adjustedFuzeSetting)}`,
      106: 'DEFL = CHT DF ± ตัวแก้มุมเยื้องรวม',
      110: 'Message to Observer',
      113: `Angle T = ${fmt(angleT)} mils`,
      115: `PE_R (G:PE_R) = ${tableGRow?.pe_r == null ? '—' : roundTo(tableGRow.pe_r, 1)} m`,
      117: `TOF (F:TOF) = ${tableFRow?.tof_sec == null ? '—' : roundTo(tableFRow.toc_sec, 0.1) ?? roundTo(tableFRow.tof_sec, 0.1)} s`,
      118: 'Adjust Fire: Unit to Fire + adjust rounds display',
      119: 'Adjust Fire: ใน ยผ. display label',
      [WORKSHEET_INITIAL_AMMO_CELL]: 'Initial Fire Order actual ammo count',
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeMission?.cff?.targetAltitude, activeMissionLabel, chartRange, chartDeflection, vi, drift, site, elevation, qe, angleSi, cas, adjustedFuzeSetting, selectedFuze, selectedShell, selectedTable?.charge, expressedChartRange, expressedAdjustedRange, adjustedRangeChanged, firingUnit?.altitude, gunAltitude, angleT, tableGRow?.pe_r, tableFRow?.tof_sec]);

  const hasRangeCorrection = (useUserMvvCorr && mvvRangeCorr != null && Number(mvvRangeCorr) !== 0)
    || (weightRangeCorr != null && Number(weightRangeCorr) !== 0)
    || (metTotalRangeCorr != null && Number(metTotalRangeCorr) !== 0)
    || (registrationRangeK != null && Number(registrationRangeK) !== 1);
  const curvesAvailable = useMemo(() => (
    Array.from(new Set((selectedTables.F?.data || []).map((row) => String(row.curve ?? 0)))).sort()
  ), [selectedTables.F]);

  const tableFReadings = useMemo(() => ([
    { tag: 'RG', value: expressedFiringTableRange, source: isM17AdjustFirePrimary ? 'F:RG CHT' : 'F:RG' },
    { tag: 'EL', value: tableFReadingRow?.elevation_mils == null ? null : roundTo(tableFReadingRow.elevation_mils, 1), source: 'F:EL' },
    { tag: usesTimeFuze ? 'TI' : 'FS', value: tableFReadingRow?.fuze_setting_graze == null ? null : formatFixed(tableFReadingRow.fuze_setting_graze, 1), source: usesTimeFuze ? 'F:TI' : 'F:FS' },
    { tag: 'ΔFS', value: tableFReadingRow?.delta_fs_per_10m_hob == null ? null : roundTo(tableFReadingRow.delta_fs_per_10m_hob, 0.01), source: 'F:ΔFS' },
    { tag: 'DR', value: tableFReadingRow?.delta_range_per_mil == null ? null : roundTo(tableFReadingRow.delta_range_per_mil, 0.1), source: 'F:DR' },
    { tag: 'TOF', value: tableFReadingRow?.tof_sec == null ? null : roundTo(tableFReadingRow.tof_sec, 0.1), source: 'F:TOF' },
    { tag: 'DRIFT', value: isM17AdjustFirePrimary || tableFReadingRow?.drift_mils == null ? null : roundTo(tableFReadingRow.drift_mils, 0.1), source: isM17AdjustFirePrimary ? 'UNUSED' : 'F:DRIFT', inactive: isM17AdjustFirePrimary },
  ]), [expressedFiringTableRange, isM17AdjustFirePrimary, tableFReadingRow, usesTimeFuze]);

  const tableGReadings = useMemo(() => ([
    { tag: 'RG', value: chartRange == null ? null : expressRange10m(chartRange), source: 'G:RG' },
    { tag: 'PE_R', value: tableGRow?.pe_r == null ? null : roundTo(tableGRow.pe_r, 1), source: 'G:PE_R' },
    { tag: 'PE_D', value: tableGRow?.pe_d == null ? null : roundTo(tableGRow.pe_d, 1), source: 'G:PE_D' },
    { tag: 'CSF+', value: tableGRow?.csf_plus == null ? null : formatSigned(tableGRow.csf_plus, 0.001), source: 'G:CSF+', highlight: angleSi != null && angleSi >= 0 },
    { tag: 'CSF-', value: tableGRow?.csf_minus == null ? null : formatSigned(tableGRow.csf_minus, 0.001), source: 'G:CSF-', highlight: angleSi != null && angleSi < 0 },
  ]), [angleSi, chartRange, tableGRow]);
  const canonicalSnapshot = readOnly ? (previewSnapshot || activeMission?.fireOrder?.computationSnapshot || null) : null;
  const canonicalValues = canonicalSnapshot?.values || {};
  const canonicalControls = canonicalSnapshot?.controls || {};
  const canonicalPolicy = canonicalSnapshot?.activeCorrectionPolicy || {};
  const canonicalTableReadings = canonicalValues.tableReadings || {};
  const canonicalFReadings = canonicalTableReadings.F || {};
  const canonicalGReadings = canonicalTableReadings.G || {};
  const displayIsM17AdjustFirePrimary = canonicalSnapshot
    ? Boolean(canonicalValues.isM17AdjustFirePrimary || canonicalControls.adjustFireMethod === ADJUST_FIRE_METHOD_M17)
    : isM17AdjustFirePrimary;
  const displayDirectionCorrectionInactive = Boolean(canonicalValues.directionCorrectionInactive || displayIsM17AdjustFirePrimary);
  const displaySiteInactive = Boolean(canonicalValues.siteInactive || displayIsM17AdjustFirePrimary);
  const displayCorrectionLine = displayIsM17AdjustFirePrimary ? 'factors' : canonicalPolicy.selectedLine || activeCorrectionPolicy.selectedLine;
  const displayExpressedChartRange = canonicalValues.expressedChartRange ?? expressedChartRange;
  const displayExpressedAdjustedRange = displayIsM17AdjustFirePrimary
    ? displayExpressedChartRange
    : canonicalValues.expressedAdjustedRange ?? expressedAdjustedRange;
  const displayChartDeflection = canonicalValues.chartDeflection ?? chartDeflection;
  const displayVi = canonicalValues.vi ?? vi;
  const displayAngleSi = displaySiteInactive ? null : canonicalValues.angleSi ?? angleSi;
  const displayCsf = displaySiteInactive ? null : canonicalValues.csf ?? csf;
  const displayCas = displaySiteInactive ? null : canonicalValues.cas ?? cas;
  const displayCsfLabel = displayAngleSi == null ? 'CSF' : (displayAngleSi >= 0 ? 'CSF+' : 'CSF-');
  const displaySite = displaySiteInactive ? null : canonicalValues.site ?? site;
  const displayTotalSite = displaySiteInactive ? null : canonicalValues.totalSite ?? displaySite;
  const displayElevation = canonicalValues.elevation ?? elevation;
  const displayQe = canonicalValues.qe ?? qe;
  const displayDrift = displayDirectionCorrectionInactive ? null : canonicalValues.drift ?? drift;
  const displayAdjustedFuzeSetting = canonicalValues.adjustedFuzeSetting ?? adjustedFuzeSetting;
  const displayDeflectionToFire = canonicalValues.deflectionToFire ?? deflectionToFire;
  const displayDirectionCorrectionToFire = displayDirectionCorrectionInactive ? null : canonicalValues.directionCorrectionToFire ?? metTotalDfCorr;
  const displayTimeFuzeHobCorr = canonicalValues.timeFuzeHobCorr ?? hobCorrBase;
  const displayFiringUnitName = canonicalControls.firingUnitName
    || formatFiringUnitName(firingUnit, '—');
  const displayTableFReadings = canonicalSnapshot ? [
    { tag: 'RG', value: displayIsM17AdjustFirePrimary ? displayExpressedChartRange : displayExpressedAdjustedRange, source: displayIsM17AdjustFirePrimary ? 'F:RG CHT' : 'F:RG' },
    { tag: 'EL', value: canonicalFReadings.elevation ?? displayElevation, source: 'F:EL' },
    { tag: usesTimeFuze ? 'TI' : 'FS', value: canonicalFReadings.tableFuzeSetting ?? canonicalValues.tiAtAdjustedElevation ?? displayAdjustedFuzeSetting, source: usesTimeFuze ? 'F:TI' : 'F:FS' },
    { tag: 'ΔFS', value: canonicalFReadings.deltaFsPer10mHob, source: 'F:ΔFS' },
    { tag: 'DR', value: canonicalFReadings.deltaRangePerMil, source: 'F:DR' },
    { tag: 'TOF', value: canonicalFReadings.tof, source: 'F:TOF' },
    { tag: 'DRIFT', value: displayDirectionCorrectionInactive ? null : canonicalFReadings.driftMils ?? displayDrift, source: displayDirectionCorrectionInactive ? 'UNUSED' : 'F:DRIFT', inactive: displayDirectionCorrectionInactive },
  ] : tableFReadings;
  const displayTableGReadings = canonicalSnapshot ? [
    { tag: 'RG', value: displayExpressedChartRange, source: 'G:RG' },
    { tag: 'PE_R', value: canonicalGReadings.peR, source: 'G:PE_R' },
    { tag: 'PE_D', value: canonicalGReadings.peD, source: 'G:PE_D' },
    { tag: 'CSF+', value: canonicalGReadings.csfPlus == null ? null : formatSigned(canonicalGReadings.csfPlus, 0.001), source: 'G:CSF+', highlight: displayAngleSi != null && displayAngleSi >= 0 },
    { tag: 'CSF-', value: canonicalGReadings.csfMinus == null ? null : formatSigned(canonicalGReadings.csfMinus, 0.001), source: 'G:CSF-', highlight: displayAngleSi != null && displayAngleSi < 0 },
  ] : tableGReadings;
  const precisionSiteData = useMemo(() => {
    const stored = activeMission?.computedData?.siteData || {};
    return {
      vi: firstPresent(vi, stored.vi),
      angleSi: firstPresent(siteInactive || angleSi == null ? null : roundTo(angleSi, 0.1), stored.angleSi),
      csf: firstPresent(siteInactive || csf == null ? null : roundTo(csf, 0.001), stored.csf),
      cas: firstPresent(siteInactive || cas == null ? null : roundTo(cas, 0.1), stored.cas, stored.casRaw),
      site: firstPresent(siteInactive ? null : site, stored.site),
      siteRaw: firstPresent(siteInactive ? null : siteRaw, stored.siteRaw),
      angleT: firstPresent(angleT, stored.angleT),
    };
  }, [activeMission?.computedData?.siteData, angleSi, angleT, cas, csf, site, siteInactive, siteRaw, vi]);

  const steps = useMemo(() => {
    if (!activeMission) return [];

    return [
      `RG ${chartRange == null ? '—' : expressRange10m(chartRange)} | DIR ${chartDirection ?? '—'} | DF ${chartDeflection ?? '—'}`,
      `VI ${vi ?? '—'} | ∠SI ${angleSi == null ? '—' : formatFixed(angleSi, 1)} | CSF ${csf == null ? '—' : roundTo(csf, 0.001)} | CAS ${cas == null ? '—' : formatFixed(cas, 1)} | SI ${site == null ? '—' : site}`,
      `EL ${elevation == null ? '—' : roundTo(elevation, 1)} | DRIFT ${drift == null ? '—' : roundTo(drift, 1)} | QE ${qe == null ? '—' : roundTo(qe, 1)} | DF TO FIRE ${deflectionToFire ?? '—'}`,
    ];
  }, [activeMission, angleSi, cas, chartDeflection, chartDirection, chartRange, csf, deflectionToFire, drift, elevation, qe, site, vi]);

  async function handleSaveComputation({ notify = true } = {}) {
    if (!activeMission) {
      toast.error('เลือก CFF ก่อน');
      return false;
    }
    if (!selectedTableKey || !selectedTable?.charge) {
      toast.error('เลือก CHG ก่อนออก Fire Order');
      return false;
    }
    if (!isM17AdjustFirePrimary && (correctionMode === CORRECTION_MODE_MET_TO_TARGET || correctionMode === CORRECTION_MODE_MET_VE) && !selectedMetCorrection) {
      toast.error('คำนวณและบันทึก Met Correction ก่อนออกคำสั่งยิง');
      return false;
    }
    if (deflectionToFire == null || qe == null || elevation == null || (!siteInactive && site == null)) {
      toast.error('ข้อมูลคำนวณยังไม่ครบ');
      return false;
    }

    setSaving(true);
    try {
      await api.put(`/missions/${activeMission.id}/computed`, {
        computedData: {
          charge: selectedTable?.charge || '',
          weaponType: selectedTable?.weaponType || '',
          curve: selectedCurve,
          config: {
            useUserMvvCorr,
            selectedWeight,
            selectedShell,
            selectedFuze,
            isPrecisionRegistration: isAdjustFireMission ? isPrecisionRegistration : false,
            correctionMode,
            registrationCorrectionId: selectedRegistrationCorrection?.id || null,
            metCorrectionId: selectedMetCorrection?.id || null,
            registrationRangeK,
            registrationTimeK,
            registrationDkMils,
            metTotalRangeCorr,
            metTotalDfCorr,
            metTotalFuzeCorr,
            correctionLineOverride,
            activeCorrectionPolicy,
            adjustFireMethod: activeAdjustFireMethod,
          },
          chartData: {
            chartRange,
            rangeBeforeRegistration,
            adjRange: totalAdjustedRange,
            chartDeflection,
            gridAzimuth: chartDirection,
          },
          siteData: {
            vi,
            angleSi: siteInactive || angleSi == null ? null : roundTo(angleSi, 0.1),
            csf: siteInactive || csf == null ? null : roundTo(csf, 0.001),
            cas: siteInactive || cas == null ? null : roundTo(cas, 0.1),
            site: siteInactive ? null : site,
            siteRaw: siteInactive ? null : siteRaw,
            angleT,
          },
          tableReadings: {
            elevation,
            fuzeSetting: adjustedFuzeSetting,
            tableFuzeSetting: tableFRow?.fuze_setting_graze == null ? null : roundTo(tableFRow.fuze_setting_graze, 0.1),
            dkMils: directionCorrectionInactive ? null : metTotalDfCorr ?? registrationDkMils,
            deltaFsPer10mHob: tableFRow?.delta_fs_per_10m_hob == null ? null : roundTo(tableFRow.delta_fs_per_10m_hob, 0.01),
            deltaRangePerMil: tableFRow?.delta_range_per_mil == null ? null : roundTo(tableFRow.delta_range_per_mil, 0.1),
            fork: tableFRow?.fork == null ? null : roundTo(tableFRow.fork, 0.1),
            tof: tableFRow?.tof_sec == null ? null : roundTo(tableFRow.tof_sec, 0.1),
            driftMils: directionCorrectionInactive ? null : drift,
            peR: tableGRow?.pe_r == null ? null : roundTo(tableGRow.pe_r, 1),
            angleOfFall: tableGRow?.angle_of_fall == null ? null : roundTo(tableGRow.angle_of_fall, 1),
          },
          steps,
          result: {
            deflection: deflectionToFire,
            qe,
            elevation,
            totalSite: siteInactive ? null : site,
            tof: tableFRow?.tof_sec == null ? null : roundTo(tableFRow.tof_sec, 0.1),
            per: tableGRow?.pe_r == null ? '—' : String(roundTo(tableGRow.pe_r, 1)),
            fork: tableFRow?.fork == null ? null : roundTo(tableFRow.fork, 0.1),
            driftMils: directionCorrectionInactive ? null : drift,
            fuzeSetting: adjustedFuzeSetting,
          },
        },
        status: 'ADJUSTING',
      });
      await loadScenario();
      if (notify) {
        toast.success('บันทึก Mission Setup แล้ว');
      }
      return true;
    } catch (error) {
      toast.error(error.response?.data?.error || 'บันทึก Mission Setup ไม่ได้');
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateFiringSheet(issuedFireOrder = null) {
    if (!activeMission) return;
    const sheetFireOrder = issuedFireOrder || activeMission.fireOrder || {};
    const sheetFiringPointId = getFireOrderFiringPointId(sheetFireOrder);
    const sheetFiringUnitId = getFireOrderFiringUnitId({
      computationSnapshot: sheetFireOrder?.computationSnapshot || null,
      setupDefaults: sheetFireOrder?.computationSetup || sheetFireOrder?.controls || null,
      mission: null,
    });
    if (!sheetFiringUnitId || !sheetFiringPointId) {
      toast.error('ไม่พบ Unit + FP ของ Fire Order จึงไม่สามารถสร้าง Firing Sheet ได้');
      return;
    }
    const existingSheet = findFiringSheetForFiringContext(
      firingSheets,
      sheetFiringUnitId,
      sheetFiringPointId,
    );
    const name = existingSheet?.name || buildFiringSheetNameForFireOrder(sheetFireOrder, 'Worksheet');
    const dtg = formatFdcDtg();
    setSavingFiringSheet(true);
    try {
      const existingCellValues = normalizeLegacyWorksheetCellValues(existingSheet?.cellValues || {});
      const sheetDtg = existingSheet?.dtg || existingCellValues[WORKSHEET_FOOTER_DTG_CELL] || dtg;
      const payload = {
        name,
        cellValues: { ...buildWorksheetValueByCellNumber(sheetFireOrder), [WORKSHEET_FOOTER_DTG_CELL]: sheetDtg },
        dtg: sheetDtg,
      };
      const { data } = existingSheet?.id
        ? await api.put(`/missions/firing-sheets/${existingSheet.id}`, payload)
        : await api.post(`/missions/${activeMission.id}/firing-sheets`, {
            ...payload,
            fireOrder: sheetFireOrder,
          });
      toast.success(existingSheet?.id ? `อัปเดต Worksheet "${name}" แล้ว` : `สร้าง Worksheet "${name}" แล้ว`);
      await onSheetCreated?.();
      onOpenFiringSheet?.(data.id);
    } catch (err) {
      toast.error(err.response?.data?.error || 'สร้าง Firing Sheet ไม่ได้');
    } finally {
      setSavingFiringSheet(false);
    }
  }

  async function handleOpenRecordOfFire() {
    const saved = await handleSaveComputation({ notify: false });
    if (!saved) return;
    setShowRoundsModal(true);
  }

  async function handleOpenInitialFireOrder() {
    const saved = await handleSaveComputation({ notify: false });
    if (!saved) return;
    setShowFiringSheetPicker(true);
  }

  function openPrecisionRegistration() {
    if (!isAdjustFireMission) return;
    if (!isPrecisionRegistration) {
      setIsPrecisionRegistration(true);
    }
    setShowRoundsModal(false);
    setShowPrecisionModal(true);
  }

  function handleOpenFiringSheet() {
    const emptyRow = Array.from({ length: 18 }, (_, index) => [`c${index + 1}`, ''])
      .reduce((row, [key, value]) => ({ ...row, [key]: value }), {});
    setFiringSheet({
      observer: observer?.callSign || observer?.position || '',
      targetNumber: activeMissionLabel,
      missionType: activeMission?.cff?.warningOrder || '',
      targetGrid: activeMission?.cff?.targetEasting != null && activeMission?.cff?.targetNorthing != null
        ? formatWorksheetGrid(
          activeMission.cff.targetEasting,
          activeMission.cff.targetNorthing,
          activeMission.cff.observerTargetDirection
            ?? calculateObserverTargetDirection(activeMission.cff.observer, {
              easting: activeMission.cff.targetEasting,
              northing: activeMission.cff.targetNorthing,
            }),
        )
        : '',
      initialRange: chartRange == null ? '' : expressRange10m(chartRange),
      initialTkh: deflectionToFire ?? '',
      initialSite: site == null ? '' : roundTo(site, 1),
      projectile: formatProjectileLabel(activeMission?.cff?.projectile || selectedShell),
      fuze: activeMission?.cff?.fuze || '',
      charge: selectedTable?.charge || '',
      targetDescription: activeMission?.cff?.targetDescription || '',
      fireUnit: formatFiringUnitName(firingUnit),
      dateTime: formatFdcDtg(),
      footerTargetNumber: activeMissionTargetNumber,
      rows: Array.from({ length: 13 }, () => ({ ...emptyRow })),
    });
    setShowFiringSheetModal(true);
  }

  function updateFS(key, val) {
    setFiringSheet(prev => ({ ...prev, [key]: val }));
  }

  function updateFSRow(rowIdx, col, val) {
    setFiringSheet(prev => {
      const rows = [...prev.rows];
      rows[rowIdx] = { ...rows[rowIdx], [col]: val };
      return { ...prev, rows };
    });
  }

  const massFireMemberWorksheet = worksheetOnly && isMassFireMemberOrder(activeMission?.fireOrder);
  const exactWorksheetContext = Boolean(
    activeMission?.fireOrder
    && firingContext.firingUnitId
    && firingContext.firingPointId
  );
  const firingSheetCorrectionRounds = useMemo(() => {
    const correctionRounds = (activeMission?.rounds || []).filter(isFiringSheetCorrectionRound);
    if (!exactWorksheetContext) return correctionRounds;
    return correctionRounds.filter((round) => (
      String(round?.firingUnitId || '') === String(firingContext.firingUnitId || '')
      && String(round?.firingPointId || '') === String(firingContext.firingPointId || '')
    ));
  }, [activeMission?.rounds, exactWorksheetContext, firingContext.firingPointId, firingContext.firingUnitId]);

  const otlTrack = useMemo(() => {
    const rounds = firingSheetCorrectionRounds;
    if (!rounds.length) return [];
    const obsE = observer?.easting;
    const obsN = observer?.northing;
    const tgtE = activeMission?.cff?.targetEasting;
    const tgtN = activeMission?.cff?.targetNorthing;
    if (tgtE == null || tgtN == null) return rounds.map((r) => ({ round: r, firedE: null, firedN: null, newE: null, newN: null, otlDir: null, rangeSign: 0, rangeM: 0, defSign: 0, defM: 0 }));

    let curE = Number(tgtE);
    let curN = Number(tgtN);

    return rounds.map((round = {}) => {
      const firedE = curE;
      const firedN = curN;
      const corrections = getFiringSheetEffectiveCorrections(round);

      const otlDir = corrections.observerDirection != null
        ? Number(corrections.observerDirection)
        : pol(obsE, obsN, firedE, firedN)?.directionMils ?? null;

      const rangeSign = corrections.correctionRangeSide === 'เพิ่ม' ? 1 : corrections.correctionRangeSide === 'ลด' ? -1 : 0;
      const rangeM = Number(corrections.correctionRange || 0);

      let defSign = 0;
      let defM = 0;
      const defMatch = String(corrections.correctionDeflection || '').match(/^(ขวา|ซ้าย)\s+(\d+(?:\.\d+)?)$/);
      if (defMatch) {
        defSign = defMatch[1] === 'ขวา' ? 1 : -1;
        defM = Number(defMatch[2]);
      }

      let newE = curE;
      let newN = curN;
      if (otlDir != null) {
        if (rangeM > 0 && rangeSign !== 0) {
          const r = rec(newE, newN, otlDir, rangeSign * rangeM);
          if (r) { newE = r.easting; newN = r.northing; }
        }
        if (defM > 0 && defSign !== 0) {
          const perpDir = ((otlDir + 1600) % 6400 + 6400) % 6400;
          const r = rec(newE, newN, perpDir, defSign * defM);
          if (r) { newE = r.easting; newN = r.northing; }
        }
      }

      const hasMoved = (rangeM > 0 && rangeSign !== 0) || (defM > 0 && defSign !== 0);
      curE = newE;
      curN = newN;

      return {
        round,
        effectiveCorrections: corrections,
        firedE, firedN,
        newE: hasMoved ? newE : null,
        newN: hasMoved ? newN : null,
        otlDir,
        rangeSign, rangeM,
        defSign, defM,
      };
    });
  }, [firingSheetCorrectionRounds, activeMission?.cff?.targetEasting, activeMission?.cff?.targetNorthing, observer?.easting, observer?.northing]);

  // SI ตัวแรกคงที่ตลอดห้วงการปรับ — ดึงจาก savedData ถ้ามี ไม่งั้นใช้ current
  const initialSite = activeMission?.fireOrder?.computationSnapshot?.values?.site
    ?? activeMission?.computedData?.siteData?.site
    ?? site;
  const recordOfFireFallbackFuze = selectedFuze
    || activeMission?.cff?.fuze
    || activeMission?.fireOrder?.fuzeAdj
    || activeMission?.fireOrder?.fuzeEffect
    || '';
  const missionUsesTimeFuze = isTimeFuzeType(recordOfFireFallbackFuze);

  const roundComputations = useMemo(() => {
    const empty = (entry) => ({
      ...entry,
      newOtlDir: null, newChartRange: null, newAdjRange: null, newChtDf: null, newDrift: null,
      newEl: null, newQe: null, newDf: null, newFsCorr: null, newFsToFire: null,
      hobCorr: null, totalSite: null, adjSite: null, adjQe: null, isTimeRound: false,
    });

    let fixedTimeHobCorr = null;
    let prevFs = activeMission?.computedData?.tableReadings?.fuzeSetting ?? null;
    const results = [];

    for (const entry of otlTrack) {
      const { newE, newN, firedE, firedN } = entry;
      const effectiveCorrections = entry?.effectiveCorrections
        || getFiringSheetEffectiveCorrections(entry?.round || {});
      const recordEvidenceResult = getFiringSheetRecordEvidenceResult(entry?.round || {});
      if (effectiveCorrections.fireType === 'จบภารกิจ' && !recordEvidenceResult) {
        results.push(empty(entry));
        continue;
      }
      if (effectiveCorrections.fireType === 'ยิงซ้ำ' && results.length) {
        const repeated = reusePreviousFireComputation(entry, results[results.length - 1]);
        if (repeated) {
          if (repeated.newFsToFire != null) prevFs = repeated.newFsToFire;
          results.push(repeated);
          continue;
        }
      }

      if (firingUnit?.easting == null || firingUnit?.northing == null) {
        results.push(empty(entry));
        continue;
      }

      const computeE = newE ?? firedE;
      const computeN = newN ?? firedN;
      if (computeE == null || computeN == null) {
        results.push(empty(entry));
        continue;
      }

      const newOtlPolar = (observer?.easting != null && observer?.northing != null)
        ? pol(observer.easting, observer.northing, computeE, computeN)
        : null;
      const newOtlDir = newOtlPolar?.directionMils ?? null;

      const newGunPolar = pol(firingUnit.easting, firingUnit.northing, computeE, computeN);
      if (!newGunPolar) {
        results.push(empty(entry));
        continue;
      }

      const newRg = newGunPolar.distanceMeters;
      const newDir = newGunPolar.directionMils;
      const newChtDf = normalizeMils(baseDeflection + (azimuthOfLay - newDir));
      const ammo = getFiringSheetEffectiveAmmo(entry.round || {});
      const isEOMRecord = effectiveCorrections.fireType === 'จบภารกิจ';
      const isTimeRound = isTimeFuzeType(ammo.fuze);
      const rowUsesTimeFuze = isTimeRound || (isEOMRecord && missionUsesTimeFuze);

      const effectiveMvvCorr = useUserMvvCorr ? (mvvRangeCorr ?? 0) : 0;
      const totalCorr = effectiveMvvCorr + (weightRangeCorr ?? 0);
      const hasCorr = (useUserMvvCorr && mvvRangeCorr != null) || weightRangeCorr != null;
      const rgBeforeRegistration = hasCorr ? newRg + totalCorr : newRg;
      const adjNewRg = metTotalRangeCorr != null
        ? roundTo(Number(rgBeforeRegistration) + Number(metTotalRangeCorr ?? 0), 10)
        : registrationRangeK == null
          ? rgBeforeRegistration
          : roundTo(Number(rgBeforeRegistration) * Number(registrationRangeK), 10);
      const tableFRangeForRound = recordOfFireUsesChartRangeOnly ? newRg : adjNewRg;

      // 20/R is fixed from initial CHT RG for the whole precision/record flow.
      if (rowUsesTimeFuze && fixedTimeHobCorr == null && hobCorrBase != null) {
        fixedTimeHobCorr = hobCorrBase;
      }
      const hobCorr = rowUsesTimeFuze ? fixedTimeHobCorr : null;

      const fRow = interpolateRows(filteredFRows, tableFRangeForRound);
      const newEl = fRow?.elevation_mils == null ? null : roundTo(fRow.elevation_mils, 1);
      const tableTiRaw = fRow?.fuze_setting_graze == null ? null : Number(fRow.fuze_setting_graze);
      const tableTiBase = tableTiRaw == null
        ? null
        : metTotalFuzeCorr != null
          ? roundTo(tableTiRaw + Number(metTotalFuzeCorr), 0.1)
          : registrationTimeK == null ? roundTo(tableTiRaw, 0.1) : roundTo(tableTiRaw * Number(registrationTimeK), 0.1);
      // Fired QE includes HOB correction for time-fuze rows; ADJ QE is the Lazy Z / CONC MET export.
      const adjSite = initialSite == null
        ? null
        : roundTo(Number(initialSite), 0.1);
      const totalSite = initialSite == null
        ? null
        : roundTo(Number(initialSite) + Number(hobCorr || 0), 0.1);
      const adjQe = newEl == null || adjSite == null ? null : roundTo(newEl + adjSite, 1);
      const newQe = newEl == null || totalSite == null ? null : roundTo(newEl + totalSite, 1);
      const roundDrift = fRow?.drift_mils != null ? roundTo(fRow.drift_mils, 1) : drift;
      const newDf = newChtDf == null || (metTotalDfCorr == null && roundDrift == null)
        ? null
        : normalizeMils(newChtDf + (metTotalDfCorr ?? (roundDrift + (registrationDkMils ?? 0))));

      // USDA rule: FS Corr = (HOB Corr ÷ 10) × ΔFS (signed per wiki ch09 Section VI)
      const { hobSign, hobM } = parseBurstCorrection(effectiveCorrections.correctionBurst);
      const deltaFs = fRow?.delta_fs_per_10m_hob ?? null;
      let newFsCorr = null;
      let newFsToFire = null;
      if (rowUsesTimeFuze) {
        const startingFs = prevFs ?? tableTiBase;
        newFsToFire = startingFs;
        if (!isEOMRecord || recordEvidenceResult) {
          newFsCorr = 0;
        }
        if ((!isEOMRecord || recordEvidenceResult) && hobM > 0 && hobSign !== 0 && deltaFs != null && startingFs != null) {
          newFsCorr = roundTo((hobM / 10) * deltaFs * hobSign, 0.1);
          newFsToFire = roundTo(startingFs + newFsCorr, 0.1);
        }
        if (newFsToFire != null) {
          prevFs = newFsToFire;
        }
      }

      results.push({
        ...entry,
        newOtlDir, newChartRange: newRg, newAdjRange: adjNewRg, newTableFRange: tableFRangeForRound, newChtDf, newDrift: drift, newEl, newQe, newDf,
        newFsCorr, newFsToFire, hobCorr, totalSite, adjSite, adjQe, isTimeRound,
      });
    }

    return results;
  }, [otlTrack, filteredFRows, firingUnit, baseDeflection, azimuthOfLay, initialSite, useUserMvvCorr, mvvRangeCorr, weightRangeCorr, drift, observer?.easting, observer?.northing, activeMission?.computedData?.tableReadings?.fuzeSetting, recordOfFireUsesChartRangeOnly, registrationRangeK, registrationTimeK, registrationDkMils, metTotalRangeCorr, metTotalFuzeCorr, metTotalDfCorr, missionUsesTimeFuze, hobCorrBase, selectedMetCorrection]);

  const massFireComputationStatusSignature = useMemo(() => JSON.stringify(
    Object.values(gunEvidenceDispatchRows || {}).map((state) => ({
      roundId: state?.roundId,
      eligible: state?.eligible,
      reason: state?.reason,
      computationSourceSignature: state?.computationSourceSignature,
    })),
  ), [gunEvidenceDispatchRows]);

  useEffect(() => {
    if (!massFireMemberWorksheet
      || readOnly
      || !canDispatchGunEvidence
      || !activeMission?.id
      || !firingSheetId) return undefined;

    const pending = roundComputations.flatMap((entry = {}) => {
      const round = entry?.round || {};
      const roundId = String(round?.id || '');
      const state = roundId ? gunEvidenceDispatchRows[roundId] : null;
      const fireType = String(entry?.effectiveCorrections?.fireType || round?.corrections?.fireType || '').trim();
      if (!roundId
        || !state?.computationSourceSignature
        || state.eligible
        || !String(state.reason || '').includes('DF/QE')
        || fireType === 'ยิงซ้ำ'
        || fireType === 'จบภารกิจ'
        || round?.corrections?.noFire === true) return [];
      const values = buildMassFireComputedValues(entry);
      if (!values) return [];
      const syncKey = `${roundId}:${state.computationSourceSignature}`;
      if (massFireComputationSyncRef.current.has(syncKey)) return [];
      return [{ roundId, sourceSignature: state.computationSourceSignature, values, syncKey }];
    });
    if (!pending.length) return undefined;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const results = await Promise.allSettled(pending.map(async (item) => {
          massFireComputationSyncRef.current.add(item.syncKey);
          await api.put(
            `/missions/${activeMission.id}/firing-sheets/${firingSheetId}/rounds/${item.roundId}/computed`,
            {
              sourceSignature: item.sourceSignature,
              computed: { values: item.values },
            },
            { headers: { 'X-FDC-Background-Sync': 'mass-fire-round-computation' } },
          );
        }));
      results.forEach((result, index) => {
        if (result.status === 'rejected') {
          massFireComputationSyncRef.current.delete(pending[index].syncKey);
        }
      });
      if (!cancelled && results.some((result) => result.status === 'fulfilled')) {
        await loadGunEvidenceDispatches();
        await onSheetCreated?.();
      }
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // loadGunEvidenceDispatches is stable for the mounted worksheet context.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    activeMission?.id,
    canDispatchGunEvidence,
    firingSheetId,
    massFireComputationStatusSignature,
    massFireMemberWorksheet,
    onSheetCreated,
    readOnly,
    roundComputations,
  ]);

  const precisionFireOrder = activeMission?.fireOrder || {};
  const precisionFiringPointId = getFireOrderFiringPointId(precisionFireOrder);
  const precisionFiringUnitId = getFireOrderFiringUnitId({
    computationSnapshot: precisionFireOrder?.computationSnapshot || null,
    setupDefaults: precisionFireOrder?.computationSetup || precisionFireOrder?.controls || null,
    mission: null,
  });
  const precisionFiringSheet = useMemo(
    () => findFiringSheetForFiringContext(
      firingSheets,
      precisionFiringUnitId,
      precisionFiringPointId,
    ),
    [firingSheets, precisionFiringPointId, precisionFiringUnitId],
  );
  const precisionSourceRecord = useMemo(() => {
    const cellValues = normalizeLegacyWorksheetCellValues(precisionFiringSheet?.cellValues || {});
    return resolvePrecisionRegistrationRecord(cellValues);
  }, [precisionFiringSheet?.cellValues]);

  const precisionReferenceRound = useMemo(() => {
    if (!roundComputations.length) return null;
    return [...roundComputations].reverse().find((entry) => {
      if (entry?.round?.corrections?.fireType === 'จบภารกิจ') return false;
      return [entry?.newDf, entry?.newEl, entry?.newQe].some((value) => value != null);
    }) || null;
  }, [roundComputations]);

  const precisionRegistrationData = useMemo(() => {
    if (!precisionReferenceRound) return null;

    const adjElevation = precisionSourceRecord?.dhdElevation ?? precisionReferenceRound.newEl;
    const adjQe = precisionSourceRecord?.adjustedQe ?? precisionReferenceRound.adjQe ?? precisionReferenceRound.newQe;
    const adjSite = precisionReferenceRound.adjSite ?? initialSite;
    const adjDf = precisionSourceRecord?.dhdDf ?? precisionReferenceRound.newDf;
    const adjFs = precisionSourceRecord?.dhdTi ?? precisionReferenceRound.newFsToFire;
    const computedData = activeMission?.computedData || {};
    const computedChartData = computedData.chartData || {};
    const computedResult = computedData.result || {};
    const computedTableReadings = computedData.tableReadings || {};
    const computedSiteData = computedData.siteData || {};

    const lastCorrections = precisionReferenceRound.round?.corrections || {};
    const defMatchObs = String(lastCorrections.correctionDeflection || '').match(/^(ขวา|ซ้าย)\s+(\d+(?:\.\d+)?)$/);
    const observed = {
      rangeSide: lastCorrections.correctionRangeSide === 'ลด' ? 'หน้า' : lastCorrections.correctionRangeSide === 'เพิ่ม' ? 'หลัง' : null,
      observedRange: lastCorrections.correctionRange ?? null,
      deflectionSide: defMatchObs ? defMatchObs[1] : null,
      observedDeflection: defMatchObs ? Number(defMatchObs[2]) : null,
    };
    const standardAtAdjEl = adjElevation == null
      ? null
      : interpolateRowsByField(filteredFRows, 'elevation_mils', adjElevation);
    const rgAtAdjEl = precisionSourceRecord?.rangeAtElevation
      ?? (standardAtAdjEl?.range == null ? null : expressRange10m(standardAtAdjEl.range));
    const tiAtAdjEl = interpolatePrecisionTableFTimeAtElevation(filteredFRows, adjElevation);
    const driftAtAdjEl = standardAtAdjEl?.drift_mils == null ? null : roundTo(standardAtAdjEl.drift_mils, 1);

    const shdChartRangeRaw = firstPresent(computedChartData.chartRange, chartRange);
    const shdRange = shdChartRangeRaw == null ? null : expressRange10m(shdChartRangeRaw);
    const shdDf = firstPresent(computedChartData.chartDeflection, chartDeflection) ?? null;
    const shdQe = firstPresent(computedResult.qe, qe) ?? null;
    const shdEl = firstPresent(computedTableReadings.elevation, elevation) ?? null;
    const shdFs = firstPresent(computedTableReadings.fuzeSetting, adjustedFuzeSetting) ?? null;
    const shdSite = firstPresent(computedSiteData.site, site) ?? null;
    const firstTi = adjFs ?? shdFs ?? adjustedFuzeSetting;

    const observedRangeValue = observed.observedRange == null ? null : Number(observed.observedRange);
    const computedDhdRange = shdRange == null || !Number.isFinite(observedRangeValue)
      ? shdRange
      : expressRange10m(
          Number(shdRange) + (
            observed.rangeSide === 'หลัง'
              ? observedRangeValue
              : observed.rangeSide === 'หน้า'
                ? -observedRangeValue
                : 0
          )
        );

    const totRangeCorr = rgAtAdjEl == null || shdRange == null ? null : roundTo(rgAtAdjEl - shdRange, 1);
    const { totalFuzeCorrection: totFuzeCorr } = derivePrecisionTimeFactors({
      dhdTi: firstTi,
      tiAtElevation: tiAtAdjEl,
    });
    const totDfCorrRaw = adjDf == null || shdDf == null ? null : normalizeMils(adjDf - shdDf);
    const normalizedDfDelta = totDfCorrRaw == null
      ? null
      : (totDfCorrRaw > 3200 ? totDfCorrRaw - 6400 : totDfCorrRaw);
    const gftDfCorrRaw = normalizedDfDelta == null || driftAtAdjEl == null
      ? null
      : roundTo(normalizedDfDelta - driftAtAdjEl, 1);

    return {
      observed,
      siteData: precisionSiteData,
      shd: {
        range: shdRange,
        df: shdDf,
        qe: shdQe,
        el: shdEl,
        fs: shdFs,
        site: shdSite,
      },
      dhd: {
        record: precisionReferenceRound.round?.ammo?.roundLabel || precisionReferenceRound.round?.roundSeq,
        range: computedDhdRange,
        chtDf: precisionReferenceRound.newChtDf,
        df: adjDf,
        qe: precisionReferenceRound.newQe,
        adjQe,
        el: adjElevation,
        fs: firstTi,
        ti: firstTi,
        site: precisionReferenceRound.totalSite ?? initialSite,
        adjSite,
        hobCorr: precisionReferenceRound.hobCorr,
      },
      sourceCells: precisionSourceRecord?.sourceCells || null,
      sourceReferences: {
        tiAtElevation: tiAtAdjEl == null
          ? null
          : buildPrecisionTableFSource(adjElevation, precisionSourceRecord?.sourceCells?.dhdElevation),
      },
      lazyZ: {
        rangeAtAdjEl: rgAtAdjEl,
        tiAtAdjEl,
        driftAtAdjEl,
        totalRangeCorrection: totRangeCorr,
        totalFuzeCorrection: totFuzeCorr,
        totalDeflectionCorrection: normalizedDfDelta,
        totalDeflectionLabel: formatLateralCorrectionThai(normalizedDfDelta, 1),
        gftDeflectionCorrection: gftDfCorrRaw,
        gftDeflectionLabel: formatLateralCorrectionThai(gftDfCorrRaw, 1),
      },
    };
  }, [
    activeMission?.computedData,
    adjustedFuzeSetting,
    chartDeflection,
    chartRange,
    elevation,
    filteredFRows,
    initialSite,
    precisionReferenceRound,
    precisionSourceRecord,
    precisionSiteData,
    qe,
    site,
  ]);

  useEffect(() => {
    if (!showPrecisionModal || !precisionRegistrationData) return;
    const savedWorksheet = activeMissionRegistrationCorrection?.data?.worksheet || null;
    setPrecisionRangeSide(savedWorksheet?.rangeSide || precisionRegistrationData?.observed?.rangeSide || 'หน้า');
    setPrecisionRangeValue(
      savedWorksheet?.rangeValue != null
        ? String(savedWorksheet.rangeValue)
        : precisionRegistrationData?.observed?.observedRange == null
        ? ''
        : String(precisionRegistrationData.observed.observedRange)
    );
    setPrecisionDeflectionSide(savedWorksheet?.deflectionSide || precisionRegistrationData?.observed?.deflectionSide || 'ซ้าย');
    setPrecisionDeflectionValue(
      savedWorksheet?.deflectionValue != null
        ? String(savedWorksheet.deflectionValue)
        : precisionRegistrationData?.observed?.observedDeflection == null
        ? ''
        : String(precisionRegistrationData.observed.observedDeflection)
    );
  }, [activeMissionRegistrationCorrection, showPrecisionModal, precisionRegistrationData]);

  const precisionWorksheetRange3 = useMemo(() => {
    const baseRange = precisionRegistrationData?.shd?.range == null ? null : Number(precisionRegistrationData.shd.range);
    const observedValue = precisionRangeValue === '' ? 0 : Number(precisionRangeValue);
    if (!Number.isFinite(baseRange)) return precisionRegistrationData?.dhd?.range ?? null;
    if (!Number.isFinite(observedValue)) return expressRange10m(baseRange);
    const adjustedRange = precisionRangeSide === 'หน้า'
      ? baseRange + observedValue
      : precisionRangeSide === 'หลัง'
        ? baseRange - observedValue
        : baseRange;
    return expressRange10m(adjustedRange);
  }, [precisionRangeSide, precisionRangeValue, precisionRegistrationData]);

  const precisionObservedDeflectionValue = useMemo(() => {
    if (precisionDeflectionValue === '') return null;
    const parsed = Number(precisionDeflectionValue);
    return Number.isFinite(parsed) ? parsed : null;
  }, [precisionDeflectionValue]);

  const precisionWorksheet6 = useMemo(() => {
    const deflection = precisionObservedDeflectionValue;
    const range = precisionWorksheetRange3 == null ? null : Number(precisionWorksheetRange3);
    if (!Number.isFinite(deflection) || !Number.isFinite(range) || range === 0) return '—';
    const mils = roundTo((deflection / (range / 1000)) * 1.0186, 1);
    if (!Number.isFinite(Number(mils))) return '—';
    return `${precisionDeflectionSide} ${Math.round(Number(mils))}`;
  }, [precisionDeflectionSide, precisionObservedDeflectionValue, precisionWorksheetRange3]);

  const precisionWorksheet9 = useMemo(() => {
    const baseDf = precisionRegistrationData?.dhd?.df;
    const sixMatch = String(precisionWorksheet6 || '').match(/^(ซ้าย|ขวา)\s+(\d+(?:\.\d+)?)$/);
    if (baseDf == null || !Number.isFinite(Number(baseDf))) return '—';
    if (!sixMatch) return Number(baseDf);
    const correction = Number(sixMatch[2]);
    const nextDf = sixMatch[1] === 'ซ้าย'
      ? Number(baseDf) + correction
      : Number(baseDf) - correction;
    return normalizeMils(nextDf);
  }, [precisionRegistrationData?.dhd?.df, precisionWorksheet6]);

  const precisionDiagramData = useMemo(() => {
    if (!precisionRegistrationData) return null;
    const dhdRange = precisionWorksheetRange3 ?? precisionRegistrationData.dhd?.range;
    const rangeAtAdjEl = precisionRegistrationData.lazyZ?.rangeAtAdjEl == null
      ? null
      : expressRange10m(precisionRegistrationData.lazyZ.rangeAtAdjEl);
    const liveRangeCorrection = rangeAtAdjEl == null || dhdRange == null
      ? precisionRegistrationData.lazyZ?.totalRangeCorrection
      : roundTo(Number(rangeAtAdjEl) - Number(dhdRange), 1);
    const liveTimeFactors = derivePrecisionTimeFactors({
      dhdTi: precisionRegistrationData.dhd?.ti,
      tiAtElevation: precisionRegistrationData.lazyZ?.tiAtAdjEl,
    });
    const liveFuzeCorrection = liveTimeFactors.totalFuzeCorrection
      ?? precisionRegistrationData.lazyZ?.totalFuzeCorrection;
    const liveDfRaw = precisionWorksheet9 == null || precisionRegistrationData.shd?.df == null
      ? null
      : normalizeMils(Number(precisionWorksheet9) - Number(precisionRegistrationData.shd.df));
    const liveDfDelta = liveDfRaw == null
      ? null
      : (liveDfRaw > 3200 ? liveDfRaw - 6400 : liveDfRaw);
    const liveGftDf = liveDfDelta == null || precisionRegistrationData.lazyZ?.driftAtAdjEl == null
      ? null
      : roundTo(liveDfDelta - Number(precisionRegistrationData.lazyZ.driftAtAdjEl), 1);
    const rangeK = rangeAtAdjEl == null
      || dhdRange == null
      || !Number.isFinite(Number(dhdRange))
      || Number(dhdRange) === 0
      ? null
      : roundTo(Number(rangeAtAdjEl) / Number(dhdRange), 0.001);
    const timeK = liveTimeFactors.timeK;

    return {
      ...precisionRegistrationData,
      dhd: {
        ...precisionRegistrationData.dhd,
        range: dhdRange,
      },
      lazyZ: {
        ...precisionRegistrationData.lazyZ,
        rangeAtAdjEl,
        totalRangeCorrection: liveRangeCorrection,
        totalFuzeCorrection: liveFuzeCorrection,
        rangeKLabel: rangeK == null ? '—' : formatFixed(rangeK, 3),
        timeKLabel: timeK == null ? '—' : formatFixed(timeK, 3),
        totalDeflectionLabel: liveDfDelta == null
          ? precisionRegistrationData.lazyZ?.totalDeflectionLabel
          : formatLateralCorrectionThai(liveDfDelta, 1),
        gftDeflectionLabel: liveGftDf == null
          ? precisionRegistrationData.lazyZ?.gftDeflectionLabel
          : formatLateralCorrectionThai(liveGftDf, 1),
      },
    };
  }, [precisionRegistrationData, precisionWorksheet9, precisionWorksheetRange3]);

  async function handleSaveRegistrationCorrection() {
    if (!scenario?.id || !activeMission?.id || !precisionDiagramData?.lazyZ) {
      toast.error('ข้อมูลตัวแก้ยังไม่ครบ');
      return;
    }
    if (
      precisionDiagramData.lazyZ.rangeKLabel === '—'
      || precisionDiagramData.lazyZ.timeKLabel === '—'
      || !precisionDiagramData.lazyZ.gftDeflectionLabel
    ) {
      toast.error('RK/TK/DK ยังไม่ครบ');
      return;
    }

    setSavingRegistrationCorrection(true);
    try {
      const existingRegistrationData = activeMissionRegistrationCorrection?.data || null;
      const registrationSequence = existingRegistrationData?.registration?.sequence ?? ((scenario?.registrationCorrections?.length || 0) + 1);
      const registrationDtg = registrationDtgNow();
      const carriedSiteData = precisionRegistrationData?.siteData || precisionSiteData;
      const carriedCas = carriedSiteData?.cas ?? null;
      const carriedCasDisplay = carriedCas == null ? '—' : formatFixed(carriedCas, 1);
      const snapshot = {
        registration: {
          sequence: registrationSequence,
          dtg: registrationDtg,
          adjQe: precisionRegistrationData?.dhd?.adjQe ?? null,
        },
        source: {
          missionId: activeMission.id,
          targetNumber: activeMission.targetNumber || activeMissionLabel,
          warningOrder: activeMission.cff?.warningOrder || null,
          cas: carriedCas,
          aol: chartDirection,
          directionGunToTarget: chartDirection,
        },
        firingConditions: {
          batteryMvv: batteryMvv == null ? null : roundTo(batteryMvv, 0.01),
          azimuthOfLay,
        },
        siteData: carriedSiteData,
        inputs: [
          ['CHT RG', precisionRegistrationData?.shd?.range, 87],
          ['CHT DF', precisionRegistrationData?.shd?.df, 89],
          ['DHD DF', precisionRegistrationData?.dhd?.df ?? '—', precisionSourceRecord?.sourceCells?.dhdDf],
          ['DHD ELEV', precisionRegistrationData?.dhd?.el ?? '—', precisionSourceRecord?.sourceCells?.dhdElevation],
          ['ADJ QE', precisionRegistrationData?.dhd?.adjQe ?? '—', precisionSourceRecord?.sourceCells?.adjustedQe],
          ['CAS', carriedCasDisplay],
          ['RG @ ELEV', precisionDiagramData?.lazyZ?.rangeAtAdjEl != null ? expressRange10m(precisionDiagramData.lazyZ.rangeAtAdjEl) : '—', precisionSourceRecord?.sourceCells?.rangeAtElevation],
          ['DHD TI', precisionDiagramData?.dhd?.ti != null ? formatFixed(precisionDiagramData.dhd.ti, 1) : '—', precisionSourceRecord?.sourceCells?.dhdTi ?? precisionSourceRecord?.sourceCells?.tiAtElevation],
          ['TI @ ELEV', precisionDiagramData?.lazyZ?.tiAtAdjEl != null ? formatFixed(precisionDiagramData.lazyZ.tiAtAdjEl, 1) : '—', precisionRegistrationData?.sourceReferences?.tiAtElevation],
        ],
        worksheetRows: [
          { index: 1, label: 'ระยะแผ่นเรขา', value: precisionRegistrationData?.shd?.range, unit: '(10 ม.)' },
          { index: 2, label: 'ป.อยู่ หน้า/หลัง ศก.ร้อย', value: [precisionRangeSide, precisionRangeValue || '—'].join(' '), unit: '(10 ม.)' },
          { index: 3, label: 'ระยะที่ยิงได้ ((1) ± (2))', value: precisionWorksheetRange3, unit: '(10 ม.)' },
          { index: 4, label: 'ป.อยู่ ซ้าย/ขวา ศก.ร้อย', value: [precisionDeflectionSide, precisionDeflectionValue || '—'].join(' '), unit: '(5 ม.)' },
          { index: 5, label: 'ระยะที่ยิงได้ (3)', value: precisionWorksheetRange3, unit: '(10 ม.)' },
          { index: 6, label: 'ตัวแก้มุมทิศปืนคลาดศูนย์ (4) ÷ (5) × 1.0186', value: precisionWorksheet6, unit: '(1 มิล)' },
          { index: 7, label: 'มุมทิศถูกต้องจาก ยฐ.', value: precisionRegistrationData?.dhd?.df ?? '—', unit: '(1 มิล)', sourceCell: precisionSourceRecord?.sourceCells?.dhdDf },
          { index: 8, label: 'ตัวแก้มุมทิศปืนคลาดศูนย์ (6)', value: precisionWorksheet6, unit: '(1 มิล)' },
          { index: 9, label: 'มุมทิศกำหนด (7) ± (8)', value: precisionWorksheet9, unit: '(1 มิล)' },
          { index: 10, label: 'มุมทิศแผ่นเรขา', value: precisionRegistrationData?.shd?.df, unit: '(1 มิล)' },
          { index: 11, label: 'ตัวแก้มุมทิศทั้งสิ้น ((9) − (10))', value: precisionDiagramData?.lazyZ?.totalDeflectionLabel, unit: '(1 มิล)' },
          { index: 12, label: 'ตัวแก้มุมเยื้อง (ตรง สก)', value: precisionRegistrationData?.lazyZ?.driftAtAdjEl != null ? formatLateralCorrectionThai(precisionRegistrationData.lazyZ.driftAtAdjEl, 1) : '—', unit: '(1 มิล)' },
          { index: 13, label: 'ตัวแก้มุมทิศประจำส่วนบรรจุ (11) − (12)', value: precisionDiagramData?.lazyZ?.gftDeflectionLabel, unit: '(1 มิล)' },
        ],
        diagramData: cloneSnapshot(precisionDiagramData),
        diagramSvg: buildLazyZDiagramSvg(precisionDiagramData),
        sourceCells: {
          firingSheetId: precisionFiringSheet?.id || null,
          recordBaseCell: precisionSourceRecord?.baseCell ?? null,
          recordEvidenceBaseCell: precisionSourceRecord?.recordEvidenceBaseCell ?? null,
          ...(precisionSourceRecord?.sourceCells || {}),
        },
        sourceReferences: cloneSnapshot(precisionRegistrationData?.sourceReferences || {}),
        factors: {
          rk: precisionDiagramData.lazyZ.rangeKLabel,
          tk: precisionDiagramData.lazyZ.timeKLabel,
          dk: precisionDiagramData.lazyZ.gftDeflectionLabel,
        },
      };

      const _regUnitName = formatFiringUnitName(firingUnit) || formatFiringUnitName(activeMission.cff?.firingUnit) || null;
      const _regChargeRaw = selectedTable?.charge || null;
      const _regCharge = _regChargeRaw ? _regChargeRaw.replace(/^CHG\s*/i, '') : null;
      const _regRg = precisionDiagramData?.dhd?.range != null
        ? expressRange10m(precisionDiagramData.dhd.range)
        : null;
      const _regEl = precisionDiagramData?.dhd?.el != null ? Math.round(precisionDiagramData.dhd.el) : null;
      const _regFuze = selectedFuze || activeMission.cff?.fuze || null;
      const _regTi = (precisionDiagramData?.dhd?.ti != null && _regFuze !== 'QUICK')
        ? Number(precisionDiagramData.dhd.ti).toFixed(1)
        : null;
      const gftLabel = [
        _regUnitName,
        _regCharge ? `CHG ${_regCharge}` : null,
        _regRg ? `RG ${_regRg}` : null,
        _regEl != null ? `EL ${_regEl}` : null,
        _regTi ? `TI ${_regTi}` : null,
      ].filter(Boolean).join(' ') || null;
      const correctionIdentity = buildCorrectionIdentity({
        sourceType: 'registration',
        firingUnit: {
          id: firingUnit?.id || activeMission.cff?.firingUnit?.id || null,
          unitName: _regUnitName,
          shortName: firingUnit?.shortName || activeMission.cff?.firingUnit?.shortName || null,
          callSign: formatFiringUnitName(firingUnit) || formatFiringUnitName(activeMission.cff?.firingUnit) || null,
        },
        weaponType: selectedTable?.weaponType || null,
        charge: selectedTable?.charge || null,
        curve: selectedCurve,
        projectile: selectedShell || activeMission.cff?.projectile || null,
        fuze: selectedFuze || activeMission.cff?.fuze || null,
        missionId: activeMission.id,
        targetNumber: activeMission.targetNumber || activeMissionLabel,
        savedAt: new Date().toISOString(),
        range: precisionDiagramData?.dhd?.range,
        elevation: precisionDiagramData?.dhd?.el,
        time: precisionDiagramData?.dhd?.ti,
      });

      const { data: correction } = await api.post(`/scenarios/${scenario.id}/registration-corrections`, {
        sourceMissionId: activeMission.id,
        firingUnitId: firingUnit?.id || activeMission.cff?.firingUnit?.id || null,
        weaponType: selectedTable?.weaponType || null,
        charge: selectedTable?.charge || null,
        curve: selectedCurve,
        projectile: selectedShell || activeMission.cff?.projectile || null,
        fuze: selectedFuze || activeMission.cff?.fuze || null,
        data: {
          version: 1,
          correctionIdentity,
          registration: {
            sequence: registrationSequence,
            dtg: registrationDtg,
            adjQe: precisionRegistrationData?.dhd?.adjQe ?? null,
            gftLabel,
          },
          source: {
            missionId: activeMission.id,
            targetNumber: activeMission.targetNumber || activeMissionLabel,
            warningOrder: activeMission.cff?.warningOrder || null,
            cas: carriedCas,
            aol: chartDirection,
            directionGunToTarget: chartDirection,
          },
          firingConditions: {
            firingUnitId: firingUnit?.id || activeMission.cff?.firingUnit?.id || null,
            firingUnitCallSign: formatFiringUnitName(firingUnit) || formatFiringUnitName(activeMission.cff?.firingUnit) || null,
            weaponType: selectedTable?.weaponType || null,
            charge: selectedTable?.charge || null,
            curve: selectedCurve,
            projectile: selectedShell || activeMission.cff?.projectile || null,
            fuze: selectedFuze || activeMission.cff?.fuze || null,
            batteryMvv: batteryMvv == null ? null : roundTo(batteryMvv, 0.01),
            azimuthOfLay,
          },
          factors: {
            rk: precisionDiagramData.lazyZ.rangeKLabel,
            tk: precisionDiagramData.lazyZ.timeKLabel,
            dk: precisionDiagramData.lazyZ.gftDeflectionLabel,
            gftDeflectionCorrection: precisionDiagramData.lazyZ.gftDeflectionLabel,
            totalDeflectionCorrection: precisionDiagramData.lazyZ.totalDeflectionLabel,
            totalRangeCorrection: precisionDiagramData.lazyZ.totalRangeCorrection,
            totalFuzeCorrection: precisionDiagramData.lazyZ.totalFuzeCorrection,
          },
          siteData: carriedSiteData,
          shd: precisionDiagramData.shd,
          dhd: precisionDiagramData.dhd,
          lazyZ: precisionDiagramData.lazyZ,
          sourceCells: {
            firingSheetId: precisionFiringSheet?.id || null,
            recordBaseCell: precisionSourceRecord?.baseCell ?? null,
            recordEvidenceBaseCell: precisionSourceRecord?.recordEvidenceBaseCell ?? null,
            ...(precisionSourceRecord?.sourceCells || {}),
          },
          sourceReferences: cloneSnapshot(precisionRegistrationData?.sourceReferences || {}),
          worksheet: {
            rangeSide: precisionRangeSide,
            rangeValue: precisionRangeValue === '' ? null : Number(precisionRangeValue),
            deflectionSide: precisionDeflectionSide,
            deflectionValue: precisionDeflectionValue === '' ? null : Number(precisionDeflectionValue),
            worksheetRange: precisionWorksheetRange3,
            worksheetDeflection: precisionWorksheet9,
          },
          snapshot,
        },
	      });
	      await loadScenario();
	      setSelectedRegistrationCorrectionId(correction.id);
	      onRegistrationCorrectionSaved?.(correction);
	      toast.success('บันทึกตัวแก้เข้า Chart แล้ว');
    } catch (error) {
      toast.error(error.response?.data?.error || 'บันทึกตัวแก้เข้า Chart ไม่ได้');
    } finally {
      setSavingRegistrationCorrection(false);
    }
  }

  async function handleDeleteRegistrationCorrection() {
    if (!scenario?.id || !selectedRegistrationCorrection?.id) return;
    const label = `ครั้งที่ ${selectedRegistrationCorrection.data?.registration?.sequence ?? '—'} ${selectedRegistrationCorrection.data?.registration?.dtg ?? ''}`.trim();
    const confirmed = window.confirm(`ลบตัวแก้ ${label} ?`);
    if (!confirmed) return;

    setDeletingRegistrationCorrection(true);
    try {
      await api.delete(`/scenarios/${scenario.id}/registration-corrections/${selectedRegistrationCorrection.id}`);
      setShowSavedRegistrationModal(false);
      setSelectedRegistrationCorrectionId('');
      await loadScenario();
      toast.success('ลบตัวแก้แล้ว');
    } catch (error) {
      toast.error(error.response?.data?.error || 'ลบตัวแก้ไม่ได้');
    } finally {
      setDeletingRegistrationCorrection(false);
    }
  }

  const firingSheetGridColumns = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'R2', 'T', 'U'];
  const getWorksheetColumnSpan = (col) => {
    if (!String(col).includes('/')) return 1;
    const [startRaw, endRaw] = String(col).split('/').map((part) => part.trim());
    const start = firingSheetGridColumns.indexOf(startRaw);
    const end = firingSheetGridColumns.indexOf(endRaw);
    if (start < 0 || end < 0 || end <= start) return 1;
    return end - start;
  };
  const getWorksheetRowSpan = (row) => {
    if (!String(row).includes('/')) return 1;
    const [start, end] = String(row).split('/').map((part) => Number(part.trim()));
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 1;
    return end - start;
  };
  const getWorksheetLabelStyle = (row, col, label, className = '') => {
    const fontSizeDeltaPx = Number.isFinite(Number(worksheetFontSizeDelta)) ? Number(worksheetFontSizeDelta) : 0;
    const colSpan = getWorksheetColumnSpan(col);
    const rowSpan = getWorksheetRowSpan(row);
    const isTitle = className.includes('worksheet-title');
    const isHeader = className.includes('worksheet-header');
    const isVertical = className.includes('worksheet-vertical');
    const charCount = label.replace(/\s/g, '').length || 1;
    const effectiveColSpan = isVertical ? 1 : colSpan;
    const preferredVw = Math.max(0.24, Math.min(isTitle ? 1.7 : 1.05, (effectiveColSpan * 0.48) / Math.max(1, charCount / (isHeader ? 7 : 6))));
    const maxPx = Math.max(
      isHeader ? 9 : 10,
      Math.min(isTitle ? 30 : 22, (isVertical ? rowSpan : effectiveColSpan) * (isHeader ? 3.8 : 4.8))
    );
    const minPx = isHeader ? 6 : 7;
    const preferredSize = fontSizeDeltaPx
      ? `calc(${preferredVw.toFixed(2)}vw + ${fontSizeDeltaPx}px)`
      : `${preferredVw.toFixed(2)}vw`;
    return {
      fontSize: `clamp(${minPx + fontSizeDeltaPx}px, ${preferredSize}, ${maxPx + fontSizeDeltaPx}px)`,
    };
  };
  const firingSheetFieldRef = (row, col) => {
    const rowLabel = String(row).includes('/')
      ? (() => {
          const [start, end] = String(row).split('/').map((part) => Number(part.trim()));
          return Number.isFinite(start) && Number.isFinite(end) ? `R${start}:${end - 1}` : `R${row}`;
        })()
      : `R${row}`;
    const colLabel = String(col).includes('/')
      ? (() => {
          const [startRaw, endRaw] = String(col).split('/').map((part) => part.trim());
          const endIndex = firingSheetGridColumns.indexOf(endRaw);
          const endDisplay = endIndex > 0 ? firingSheetGridColumns[endIndex - 1] : endRaw;
          return `${startRaw}:${endDisplay}`;
        })()
      : String(col);
    return `${rowLabel} ${colLabel}`;
  };

  const fsGridCell = ({ keyName, row, col, className = '', badgeTone = 'label', children }) => (
    <div
      key={keyName || `${row}-${col}`}
      className={`firing-sheet-cell ${className}`.trim()}
      style={{ gridColumn: col, gridRow: row }}
    >
      <span className={`firing-sheet-badge firing-sheet-badge-${badgeTone}`}>
        {firingSheetFieldRef(row, col)}
      </span>
      {children}
    </div>
  );

  const fsLabelCell = (text, row, col, className = '') => fsGridCell({
    keyName: `${row}-${col}-${text}`,
    row,
    col,
    className: `firing-sheet-label ${className}`,
    badgeTone: 'label',
    children: <span>{text}</span>,
  });

  const fsInputCell = (key, row, col, className = '') => fsGridCell({
    keyName: key,
    row,
    col,
    className: `firing-sheet-managed ${className}`,
    badgeTone: 'input',
    children: (
      <input
        aria-label={`Firing sheet field ${key} ${firingSheetFieldRef(row, col)}`}
        value={(firingSheet?.[key]) ?? ''}
        onChange={(event) => updateFS(key, event.target.value)}
      />
    ),
  });

  const fsFieldInputCell = (label, key, row, col, className = '') => fsGridCell({
    keyName: key,
    row,
    col,
    className: `firing-sheet-managed firing-sheet-managed-labeled ${className}`,
    badgeTone: 'input',
    children: (
      <>
        <span className="firing-sheet-field-label">{label}</span>
        <input
          aria-label={`Firing sheet field ${label} ${key} ${firingSheetFieldRef(row, col)}`}
          value={(firingSheet?.[key]) ?? ''}
          onChange={(event) => updateFS(key, event.target.value)}
        />
      </>
    ),
  });

  const fsRowInputCell = (rowIndex, colKey, row, col, className = '') => fsGridCell({
    keyName: `row-${rowIndex}-${colKey}`,
    row,
    col,
    className: `firing-sheet-managed ${className}`,
    badgeTone: 'input',
    children: (
      <input
        aria-label={`Firing sheet row ${rowIndex + 1} ${colKey} ${firingSheetFieldRef(row, col)}`}
        value={(firingSheet?.rows?.[rowIndex]?.[colKey]) ?? ''}
        onChange={(event) => updateFSRow(rowIndex, colKey, event.target.value)}
      />
    ),
  });

  const fsTextCell = (text, row, col, className = '') => fsGridCell({
    keyName: `${row}-${col}-${text}`,
    row,
    col,
    className: `firing-sheet-static ${className}`,
    badgeTone: 'label',
    children: <span>{text}</span>,
  });

  const fsFireTypeCell = (row, col) => {
    const warning = String(activeMission?.cff?.warningOrder || '').toUpperCase();
    const active = warning.includes('FIRE FOR EFFECT') ? 'ยผ.' : warning.includes('ADJUST') ? 'ปย.' : '';
    return fsGridCell({
      keyName: `fire-type-${row}-${col}`,
      row,
      col,
      className: 'firing-sheet-static firing-sheet-fire-type',
      badgeTone: 'input',
      children: (
        <div className="firing-sheet-fire-options" aria-label="Fire type">
          {['ปย.', 'ยผ.', 'ยฉ.', 'ยข.'].map((item) => (
            <span key={item} className={item === active ? 'is-active' : ''}>{item}</span>
          ))}
        </div>
      ),
    });
  };

  const firingSheetValueInputs = [
    ['observer', 2, 'D / F'],
    ['targetNumber', 2, 'K / M'],
    ['smValue', 2, 'N / O'],
    ['chargeCorrection', 2, 'P / R'],
    ['deltaFs', 2, 'S / U'],
    ['targetGrid', 3, 'D / M'],
    ['spValue', 3, 'N / O'],
    ['deflectionCorrection', 3, 'P / R'],
    ['hundredOverRange', 3, 'S / U'],
    ['polarDir', 4, 'F / G'],
    ['polarRange', 4, 'H / I'],
    ['polarSite', 4, 'J / K'],
    ['polarDelta', 4, 'L / M'],
    ['tsValue', 4, 'N / O'],
    ['totalDeflectionCorrection', 4, 'P / R'],
    ['rangeFactor', 4, 'S / U'],
    ['knownPointFrom', 5, 'D / E'],
    ['knownPointDir', 5, 'F / G'],
    ['knownPointLateral', 5, 'H / I'],
    ['knownPointRange', 5, 'J / K'],
    ['knownPointVertical', 5, 'L / M'],
    ['twentyOverRange', 5, 'S / U'],
    ['heightOverTen', 6, 'N / O'],
    ['heightMilToY', 6, 'P / R'],
    ['hobCorrection', 6, 'S / U'],
    ['battery', 26, 'C / D'],
    ['dateTime', 26, 'E / H'],
    ['newSurveyGrid', 26, 'J / L'],
    ['newSurveyAltitude', 26, 'M / P'],
    ['footerTargetNumber', 26, 'Q / U'],
  ];

  const firingSheetRowColumns = [
    'A / C', 'C / D', 'D / E', 'E / F', 'F / G', 'G / H',
    'H / I', 'I / J', 'J / K', 'K / L', 'L / M', 'M / N',
    'N / O', 'O / P', 'P / Q', 'Q / S', 'S / U',
  ];

  const worksheetAmmoRowMeta = useMemo(() => {
    const cff = activeMission?.cff || {};
    const fireOrder = activeMission?.fireOrder || {};
    const fallbackProjectile = selectedShell || cff.projectile || fireOrder.projectileAdj || fireOrder.projectileEffect || '';
    const fallbackFuze = selectedFuze || cff.fuze || fireOrder.fuzeAdj || fireOrder.fuzeEffect || '';
    const initialSignature = getWorksheetAmmoType(null, fallbackProjectile, fallbackFuze).signature;
    let currentSignature = initialSignature;
    let currentCount = 1;

    const rows = roundComputations.slice(0, 13);
    return rows.map((entry = {}, rowIndex) => {
      const current = getWorksheetAmmoType(entry, fallbackProjectile, fallbackFuze);
      const isNoFire = entry?.round?.corrections?.noFire === true;
      const excludesAmmo = isNoFire || Number(getFiringSheetEffectiveAmmo(entry?.round || {}).count || 0) === 0;
      const previousSignature = rowIndex === 0 ? initialSignature : currentSignature;
      if (!excludesAmmo) {
        currentCount = current.signature && current.signature === previousSignature ? currentCount + 1 : 1;
        currentSignature = current.signature;
      }

      const nextEntry = rows.slice(rowIndex + 1).find((candidate) => (
        candidate?.round?.corrections?.noFire !== true
      )) || null;
      const next = nextEntry ? getWorksheetAmmoType(nextEntry, fallbackProjectile, fallbackFuze) : null;
      const isEOM = (entry?.round?.corrections?.fireType) === 'จบภารกิจ';
      const nextIsEOM = (nextEntry?.round?.corrections?.fireType) === 'จบภารกิจ';
      const nextChangesAmmoType = Boolean(nextEntry && next?.signature && next.signature !== currentSignature);

      return {
        count: currentCount,
        isLastOfType: !excludesAmmo && !isEOM && Boolean(current.signature) && Boolean(nextEntry) && (nextIsEOM || nextChangesAmmoType),
        label: current.label,
      };
    });
  }, [activeMission, roundComputations, selectedFuze, selectedShell]);

  const worksheetImmediateEomBoundary = useMemo(() => {
    const worksheetRows = roundComputations.slice(0, 13);
    const firstEomIndex = worksheetRows.findIndex((entry) => (
      entry?.round?.corrections?.fireType === 'จบภารกิจ'
    ));
    if (firstEomIndex < 0) return false;
    return !worksheetRows.slice(0, firstEomIndex).some((entry) => (
      entry?.round
      && entry?.round?.corrections?.fireType !== 'จบภารกิจ'
      && entry?.round?.corrections?.noFire !== true
    ));
  }, [roundComputations]);

  const buildWorksheetValueByCellNumber = (fireOrderOverride = null) => {
    const cff = activeMission?.cff || {};
    const fireOrder = fireOrderOverride || activeMission?.fireOrder || {};
    const issuedSnapshot = fireOrder.computationSnapshot || {};
    const issuedValues = issuedSnapshot.values || {};
    const issuedControls = issuedSnapshot.controls || {};
    const issuedRangeFactors = issuedValues.rangeFactors || {};
    const issuedWorksheet = issuedValues.worksheet || {};
    const issuedCorrectionDisplay = issuedValues.correctionDisplay || {};
    const issuedTableReadings = issuedValues.tableReadings || {};
    const issuedFReadings = issuedTableReadings.F || issuedTableReadings;
    const issuedGReadings = issuedTableReadings.G || issuedTableReadings;
    const computedData = activeMission?.computedData || {};
    const isWorksheetM17AdjustFire = Boolean(
      issuedValues.isM17AdjustFirePrimary
      || issuedValues.directionCorrectionInactive
      || issuedValues.siteInactive
      || issuedControls.adjustFireMethod === ADJUST_FIRE_METHOD_M17
      || computedData.config?.adjustFireMethod === ADJUST_FIRE_METHOD_M17
    );
    const values = {};
    const setValue = (cell, value) => {
      const text = worksheetText(value);
      if (text) values[cell] = text;
    };
    const setNumber = (cell, value, decimals = 0) => {
      const text = formatWorksheetNumber(value, decimals);
      if (text) values[cell] = text;
    };

    const cffLocMethod = String(cff.locMethod || '').toLowerCase();
    const chtRange = issuedValues.chartRange ?? chartRange ?? computedData.chartData?.chartRange;
    const chtRangeKm = Number.isFinite(Number(chtRange)) && Number(chtRange) > 0
      ? Number(chtRange) / 1000
      : null;
    const hundredOverRange = issuedRangeFactors.hundredOverRange ?? (chtRangeKm == null ? null : roundTo((100 / chtRangeKm) * 1.0186, 1));
    const fortyOverRange = issuedRangeFactors.fortyOverRange ?? (chtRangeKm == null ? null : roundTo((40 / chtRangeKm) * 1.0186, 1));
    const twentyOverRange = issuedRangeFactors.twentyOverRange ?? (chtRangeKm == null ? null : roundTo((20 / chtRangeKm) * 1.0186, 1));
    const worksheetChartDeflection = issuedValues.chartDeflection ?? chartDeflection ?? computedData.chartData?.chartDeflection;
    const chartRange10 = chtRange == null ? null : expressRange10m(chtRange);
    const issuedAdjustedRange = isWorksheetM17AdjustFire ? chtRange : issuedValues.totalAdjustedRange ?? totalAdjustedRange;
    const adjustedRange10 = issuedAdjustedRange == null ? chartRange10 : expressRange10m(issuedAdjustedRange);
    const worksheetRangeDisplay = isWorksheetM17AdjustFire
      ? chartRange10
      : issuedWorksheet.worksheetRangeDisplay ?? ((chartRange10 && adjustedRange10 && chartRange10 !== adjustedRange10)
      ? `${chartRange10}(${adjustedRange10})`
      : chartRange10);
    const totalDeflectionLabel = worksheetText(
      issuedCorrectionDisplay.totalDeflectionLabel ?? (metTotalDfCorr == null ? (
        selectedRegistrationCorrection?.data?.factors?.totalDeflectionCorrection
      || selectedRegistrationCorrection?.data?.lazyZ?.totalDeflectionLabel
      || (registrationDkMils == null ? '' : formatLateralCorrectionThai(registrationDkMils, 1))
      ) : formatLateralCorrectionThai(metTotalDfCorr, 1))
    );
    const gftDeflectionLabel = worksheetText(
      issuedCorrectionDisplay.gftDeflectionLabel ?? (metTotalDfCorr == null ? (
        selectedRegistrationCorrection?.data?.factors?.gftDeflectionCorrection
      || selectedRegistrationCorrection?.data?.factors?.dk
      || selectedRegistrationCorrection?.data?.lazyZ?.gftDeflectionLabel
      ) : formatLateralCorrectionThai(metTotalDfCorr, 1))
    );
    const positionDeflectionLabel = worksheetText(
      issuedCorrectionDisplay.positionDeflectionLabel
      || selectedRegistrationCorrection?.data?.factors?.positionDeflectionCorrection
      || selectedRegistrationCorrection?.data?.lazyZ?.positionDeflectionLabel
    );
    const totalDeflectionToFireLabel = worksheetText(issuedCorrectionDisplay.totalDeflectionToFireLabel);
    const usesIssuedTotalDirection = issuedValues.directionCorrectionLabel === 'DR'
      || issuedSnapshot.activeCorrectionPolicy?.selectedLine === 'totals';
    const deltaFs = issuedFReadings.deltaFsPer10mHob ?? tableFRow?.delta_fs_per_10m_hob ?? computedData.tableReadings?.deltaFsPer10mHob;
    const driftValue = issuedValues.drift ?? drift ?? computedData.tableReadings?.driftMils;
    const fuzeSetting = issuedValues.adjustedFuzeSetting ?? adjustedFuzeSetting ?? computedData.tableReadings?.fuzeSetting;
    const tableFTof = issuedFReadings.tof ?? tableFRow?.tof_sec ?? computedData.tableReadings?.tof;
    const peR = issuedGReadings.peR ?? tableGRow?.pe_r ?? computedData.tableReadings?.peR;
    const adjustingElementApplies = fireOrder.adjustingElementApplicable !== false && isAdjustFireWarningOrder(cff.warningOrder);
    const applicableProjectileAdj = adjustingElementApplies ? fireOrder.projectileAdj : '';
    const applicableFuzeAdj = adjustingElementApplies ? fireOrder.fuzeAdj : '';
    const applicableLotChgAdj = adjustingElementApplies ? fireOrder.lotChgAdj : '';
    const currentProjectile = issuedControls.shell || selectedShell || cff.projectile || applicableProjectileAdj || fireOrder.projectileEffect || '';
    const currentFuze = issuedControls.fuze || selectedFuze || cff.fuze || applicableFuzeAdj || fireOrder.fuzeEffect || '';
    const specialCorrectionFireData = getSpecialCorrectionFireDataSnapshot(fireOrder);
    const specialCorrectionReservedRecordRows = getSpecialCorrectionReservedWorksheetRows(specialCorrectionFireData);
    const lotCharge = applicableLotChgAdj || fireOrder.lotChgEffect || '';
    const worksheetFiringUnit = resolveWorksheetFiringUnit(fireOrder, firingUnit);
    const adjustCommandSummary = formatWorksheetAdjustCommandLabel(
      fireOrder,
      currentProjectile,
      currentFuze,
      worksheetFiringUnit,
    );
    const effectCommandSummary = formatWorksheetEffectCommandLabel(
      fireOrder,
      currentProjectile,
      currentFuze,
      worksheetFiringUnit,
    );
    const fireCommandSummary = adjustingElementApplies ? adjustCommandSummary : effectCommandSummary;
    const fireOrderSummary = adjustingElementApplies
      ? adjustCommandSummary
      : [
        formatRoundsLabel(fireOrder.methodOfFireEffect),
        translateAmmoLabel(fireOrder.projectileEffect || currentProjectile),
        translateAmmoLabel(fireOrder.fuzeEffect || currentFuze),
      ].filter(Boolean).join(' ');
    const methodOfFireForEffectCount = formatCircledNumber(parseRoundCount(fireOrder.methodOfFireEffect, 1));
    const specialInstructions = formatSpecialInstructions(
      fireOrder.specialInstructions,
      { details: fireOrder.specialInstructionDetails }
    ) || cff.methodOfControl || cff.remarks || '';
    const messageToObserver = '';
    const transmission3Line = formatTransmission3Line(cff);
    const fallbackObserverTargetDirection = calculateObserverTargetDirection(cff.observer, {
      easting: cff.targetEasting,
      northing: cff.targetNorthing,
    });
    const targetGrid = issuedWorksheet.targetGrid || formatWorksheetGrid(
      cff.targetEasting,
      cff.targetNorthing,
      cff.observerTargetDirection ?? fallbackObserverTargetDirection,
    );
    const firingUnitName = issuedControls.firingUnitName || formatFiringUnitName(firingUnit);
    const unitFiringPointLabel = issuedControls.unitFiringPointLabel
      || formatUnitFiringPointLabel(firingUnitName, issuedControls.firingPointName)
      || firingUnitName;
    const newSurveyGrid = formatWorksheetGrid(
      issuedControls.firingPointEasting ?? firingUnit?.easting,
      issuedControls.firingPointNorthing ?? firingUnit?.northing,
    );
    const initialFireOrderAmmoCount = getWorksheetInitialFireOrderAmmoCount(cff, fireOrder, firingUnit, adjustingElementApplies);
    const initialFiringGunCount = adjustingElementApplies
      ? 1
      : getWorksheetUnitGunCount(fireOrder.unitToFire, cff, firingUnit);
    const sourceFactorMap = {
      25: hundredOverRange,
      41: fortyOverRange,
      57: twentyOverRange,
    };

    setValue(4, observer?.callSign);
    setValue(6, formatWarningOrderAbbr(cff.warningOrder));
    setValue(8, activeMissionLabel);
    setNumber(12, cff.targetAltitude, 0);
    setValue(14, gftDeflectionLabel);
    setNumber(16, deltaFs, 2);
    if (cffLocMethod === 'grid') setValue(18, targetGrid);
    setNumber(22, issuedValues.gunAltitude ?? issuedControls.firingPointAltitude ?? firingUnit?.altitude ?? gunAltitude, 0);
    setValue(24, isWorksheetM17AdjustFire || usesIssuedTotalDirection || metTotalDfCorr != null ? '' : (driftValue == null ? '' : formatLateralCorrectionThai(driftValue, 1)));
    setNumber(26, hundredOverRange, 0);
    if (cffLocMethod === 'polar') {
      setValue(30, cff.polarDir);
      setValue(32, cff.polarDist);
      setValue(34, formatCffVertical(cff.polarUD, cff.polarUDVal));
    }
    setNumber(38, issuedValues.vi ?? vi, 0);
    setValue(40, positionDeflectionLabel);
    setNumber(42, fortyOverRange, 0);
    if (cffLocMethod === 'shift') {
      setValue(44, cff.shiftKP || cff.shiftKnownPointId);
      setValue(46, cff.shiftObserverDir ?? cff.shiftDir);
      setValue(48, cff.shiftLRVal ? formatCffLateral(cff.shiftLR, cff.shiftLRVal) : '');
      setValue(50, cff.shiftRangeVal ? formatCffRange(cff.shiftPlusMinus, cff.shiftRangeVal) : '');
      setValue(52, cff.shiftUDVal ? formatCffVertical(cff.shiftUD, cff.shiftUDVal) : '');
    }
    setNumber(58, twentyOverRange, 0);
    setValue(59, transmission3Line);
    setValue(63, isWorksheetM17AdjustFire ? '' : totalDeflectionToFireLabel || (metTotalDfCorr != null
      ? formatLateralCorrectionThai(metTotalDfCorr, 1)
      : (sumLateralCorrectionThaiLabels([values[14], values[24], values[40]], 1) || totalDeflectionLabel)));
    if (!isWorksheetM17AdjustFire) setNumber(65, sourceFactorMap[worksheetCorrectionSourceCell], 0);
    setValue(67, fireCommandSummary);
    if (!isWorksheetM17AdjustFire) setNumber(73, issuedValues.site ?? site, 0);
    setValue(77, fireOrderSummary);
    setNumber(83, issuedValues.elevation ?? elevation, 0);
    setValue(85, specialInstructions);
    setValue(87, worksheetRangeDisplay);
    setValue(89, worksheetChartDeflection);
    setNumber(91, issuedValues.qe ?? (isWorksheetM17AdjustFire ? elevation : qe), 0);
    setValue(96, translateAmmoLabel(currentProjectile));
    setValue(98, formatWorksheetLotShort(lotCharge));
    setValue(100, formatWorksheetChargeShort(issuedControls.charge || selectedTable?.charge || computedData.charge || lotCharge));
    setValue(102, translateAmmoLabel(currentFuze));
    if (isTimeFuzeType(currentFuze)) {
      setNumber(104, fuzeSetting, 1);
    }
    const totalDeflectionCorrection = parseLateralCorrectionThai(values[63]);
    if (isWorksheetM17AdjustFire) {
      setValue(106, worksheetChartDeflection);
    } else if (worksheetChartDeflection != null && totalDeflectionCorrection != null) {
      setValue(106, normalizeMils(Number(worksheetChartDeflection) + totalDeflectionCorrection));
    }
    setValue(110, messageToObserver);
    setNumber(113, issuedValues.angleT ?? angleT, 0);
    setNumber(115, peR, 1);
    setNumber(117, tableFTof, 1);
    if (adjustingElementApplies) {
      setValue(118, `${formatWorksheetBatteryLabel(fireOrder, worksheetFiringUnit)} ①`);
      setValue(119, 'ใน ยผ.');
    }
    if (worksheetImmediateEomBoundary) {
      const ammoLabel = formatWorksheetAmmoCompactLabel(currentProjectile, currentFuze);
      setValue(WORKSHEET_INITIAL_AMMO_CELL, [formatCircledNumber(initialFireOrderAmmoCount), ammoLabel].filter(Boolean).join('/'));
    } else {
      setValue(WORKSHEET_INITIAL_AMMO_CELL, formatCircledNumber(initialFireOrderAmmoCount));
    }

    const recordStart = WORKSHEET_RECORD_START_CELL;
    let previousAmmoType = getWorksheetAmmoType(null, currentProjectile, currentFuze);
    let prevAmmoSig = previousAmmoType.signature;
    let runningCount = initialFireOrderAmmoCount ?? 1;
    const roundRowLimit = Math.max(0, 13 - specialCorrectionReservedRecordRows);
    roundComputations.slice(0, roundRowLimit).forEach((entry = {}, rowIndex) => {
      const base = recordStart + ((rowIndex + specialCorrectionReservedRecordRows) * 16);
      const round = entry.round || {};
      const corrections = getFiringSheetEffectiveCorrections(round);
      const ammo = getFiringSheetEffectiveAmmo(round);
      const recordEvidenceResult = getFiringSheetRecordEvidenceResult(round);
      const isNoFireRecord = corrections.noFire === true || Number(ammo.count) === 0;
      const currentAmmoType = getWorksheetAmmoType(entry, currentProjectile, currentFuze);
      const thisSig = currentAmmoType.signature;
      const ammoChanged = !isNoFireRecord && thisSig !== prevAmmoSig;
      const recordCommandLabel = isNoFireRecord ? '' : formatWorksheetRecordCommand({
        fireType: corrections.fireType,
        perGunCount: getWorksheetPerGunCount(ammo.count, 1),
        previousFuze: previousAmmoType.fuze,
        currentFuze: currentAmmoType.fuze,
      });
      if (!isNoFireRecord) {
        prevAmmoSig = thisSig;
        previousAmmoType = currentAmmoType;
      }
      const isEOMRecord = corrections.fireType === 'จบภารกิจ';
      if (isEOMRecord && !recordEvidenceResult) {
        setValue(base, 'จภ.');
        setValue(base + 4, 'จภ.');
        return;
      }
      const repeatContinuesInitialCount = initialFireOrderAmmoCount != null && corrections.fireType === 'ยิงซ้ำ';
      if (ammoChanged && !repeatContinuesInitialCount) runningCount = 0;
      const firingGunCount = resolveRoundFiringGunCount(
        roundComputations,
        rowIndex,
        getBatteryGunCount(cff, firingUnit) || 4,
        initialFiringGunCount,
      );
      runningCount += getWorksheetRecordActualAmmoCount(corrections, ammo, firingGunCount);
      const rowUsesTimeFuze = entry.isTimeRound || isTimeFuzeType(ammo.fuze || currentFuze);
      const recordEvidenceEomCells = recordEvidenceResult
        ? buildRecordEvidenceEomWorksheetCells(base)
        : null;
      setValue(base, recordEvidenceEomCells?.[base]
        || fireTypeSummary(corrections, ammo, currentProjectile, currentFuze));
      if (recordEvidenceResult) {
        setValue(base + 4, recordEvidenceEomCells[base + 4]);
      }
      if (!recordEvidenceResult && recordCommandLabel) {
        setValue(base + 4, recordCommandLabel);
      }
      setValue(base + 1, formatWorksheetCorrectionValue(corrections.correctionDeflection));
      setValue(base + 2, formatCorrectionRange(corrections.correctionRangeSide, corrections.correctionRange));
      setValue(base + 3, formatWorksheetCorrectionValue(corrections.correctionBurst));
      if (rowUsesTimeFuze) {
        setNumber(base + 5, entry.newFsToFire, 1);
      }
      setValue(base + 6, entry.newChtDf);
      setValue(base + 7, values[63]);
      setValue(base + 8, sumDeflectionWithLateralCorrection(values[base + 6], values[base + 7]) || entry.newDf);
      const rowChtRg10 = entry.newChartRange == null ? null : expressRange10m(entry.newChartRange);
      const rowAdjRg10 = entry.newAdjRange == null ? null : expressRange10m(entry.newAdjRange);
      setValue(base + 9, rowChtRg10 && rowAdjRg10 && rowChtRg10 !== rowAdjRg10 ? `${rowChtRg10}(${rowAdjRg10})` : (rowChtRg10 ?? ''));
      if (rowUsesTimeFuze) {
        setValue(base + 10, values[65]);
      }
      setValue(base + 11, values[73]);
      setNumber(base + 12, entry.newEl, 0);
      setNumber(base + 13, entry.newQe, 0);
      if (!recordEvidenceResult) {
        setValue(base + 14, formatCircledNumber(runningCount));
        setValue(base + 15, worksheetAmmoRowMeta[rowIndex]?.label || [translateAmmoLabel(ammo.shell || currentProjectile), translateAmmoLabel(ammo.fuze || currentFuze)].filter(Boolean).join('/'));
      }
    });

    overlaySpecialCorrectionWorksheetFireDataRows(values, specialCorrectionFireData, {
      fireOrder,
      currentProjectile,
      currentFuze,
    });
    overlayM17WorksheetEvidenceRows(values, normalizedM17WorksheetEvidenceRows, { fireOrder, cff, firingUnit });

    setValue(WORKSHEET_FOOTER_UNIT_FP_CELL, unitFiringPointLabel);
    setValue(WORKSHEET_FOOTER_DTG_CELL, formatFdcDtg());
    setValue(WORKSHEET_FOOTER_SURVEY_GRID_CELL, newSurveyGrid);
    setNumber(WORKSHEET_FOOTER_ALTITUDE_CELL, issuedValues.gunAltitude ?? issuedControls.firingPointAltitude ?? firingUnit?.altitude ?? gunAltitude, 0);
    setValue(WORKSHEET_FOOTER_TARGET_NUMBER_CELL, activeMissionTargetNumber);

    return normalizeWorksheetMilsCellValues(values);
  };

  const worksheetValueByCellNumber = useMemo(() => buildWorksheetValueByCellNumber(), [
    activeMission,
    activeMissionLabel,
    activeMissionTargetNumber,
    activeAdjustFireMethod,
    adjustedFuzeSetting,
    angleT,
    chartDeflection,
    chartRange,
    directionCorrectionInactive,
    drift,
    elevation,
    firingUnit,
    gunAltitude,
    metTotalDfCorr,
    observer?.callSign,
    observerPolar?.directionMils,
    qe,
    registrationDkMils,
    roundComputations,
    selectedRegistrationCorrection,
    selectedFuze,
    selectedShell,
    selectedTable?.charge,
    site,
    siteInactive,
    tableFRow,
    tableGRow,
    totalAdjustedRange,
    vi,
    worksheetCorrectionSourceCell,
    worksheetAmmoRowMeta,
    worksheetImmediateEomBoundary,
    m17WorksheetEvidenceSignature,
  ]);

  const activeSheetValues = useMemo(() => {
    const sourceValues = sheetCellValues == null
      ? worksheetValueByCellNumber
      : normalizeLegacyWorksheetCellValues(sheetCellValues);
    const baseValues = { ...((sourceValues) || {}) };
    if (
      worksheetOnly
      && preserveSavedWorksheetCells
      && sheetCellValues != null
      && Object.keys(baseValues).length > 0
    ) return baseValues;
    overlaySpecialCorrectionWorksheetFireDataRows(baseValues, getSpecialCorrectionFireDataSnapshot(activeMission?.fireOrder || {}), {
      fireOrder: activeMission?.fireOrder || {},
      currentProjectile: selectedShell || activeMission?.cff?.projectile || '',
      currentFuze: selectedFuze || activeMission?.cff?.fuze || '',
    });
    return normalizeWorksheetMilsCellValues(overlayM17WorksheetEvidenceRows(baseValues, normalizedM17WorksheetEvidenceRows, {
      fireOrder: activeMission?.fireOrder || {},
      cff: activeMission?.cff || {},
      firingUnit,
    }));
  }, [
    sheetCellValues,
    preserveSavedWorksheetCells,
    worksheetOnly,
    worksheetValueByCellNumber,
    normalizedM17WorksheetEvidenceRows,
    activeMission?.fireOrder,
    activeMission?.cff,
    firingUnit,
    selectedShell,
    selectedFuze,
  ]);

  useEffect(() => {
    if (!autoSyncWorksheet || !activeMission?.id || !activeMission?.fireOrder) return;
    // Mass Fire sheets are created atomically as one Higher summary and two
    // frozen member views; a normal auto-sync would erase their group rows.
    if (activeMission.fireOrder?.massFire?.groupId) return;
    const fireOrder = activeMission.fireOrder || {};
    const fireOrderFiringPointId = getFireOrderFiringPointId(fireOrder);
    const fireOrderFiringUnitId = getFireOrderFiringUnitId({
      computationSnapshot: fireOrder?.computationSnapshot || null,
      setupDefaults: fireOrder?.computationSetup || fireOrder?.controls || null,
      mission: null,
    });
    // Never create or overwrite a worksheet from an ambiguous FP-only context.
    if (!fireOrderFiringUnitId || !fireOrderFiringPointId) return;
    const autoSheet = findFiringSheetForFiringContext(
      firingSheets,
      fireOrderFiringUnitId,
      fireOrderFiringPointId,
    );
    const autoSheetCellValues = normalizeLegacyWorksheetCellValues(autoSheet?.cellValues || {});
    const dtg = autoSheet?.dtg || autoSheetCellValues[WORKSHEET_FOOTER_DTG_CELL] || formatFdcDtg();
    const cellValues = { ...worksheetValueByCellNumber, [WORKSHEET_FOOTER_DTG_CELL]: dtg };
    const signature = JSON.stringify({
      missionId: activeMission.id,
      sheetId: autoSheet?.id || null,
      worksheetSyncRevision,
      fireOrder,
      cellValues,
    });
    if (worksheetSyncSignatureRef.current === signature) return;
    worksheetSyncSignatureRef.current = signature;

    let cancelled = false;
    async function syncWorksheet() {
      try {
        if (autoSheet?.id) {
          await api.put(`/missions/firing-sheets/${autoSheet.id}`, {
            name: autoSheet.name || 'Auto Worksheet',
            cellValues,
            dtg,
          }, { headers: { 'X-FDC-Background-Sync': 'worksheet' } });
        } else {
          const { data } = await api.post(`/missions/${activeMission.id}/firing-sheets`, {
            name: buildFiringSheetNameForFireOrder(fireOrder, 'Auto Worksheet'),
            cellValues,
            fireOrder,
            dtg,
          }, { headers: { 'X-FDC-Background-Sync': 'worksheet' } });
          if (!cancelled) onOpenFiringSheet?.(data.id);
        }
        if (!cancelled) await onSheetCreated?.();
      } catch (error) {
        if (!cancelled) {
          worksheetSyncSignatureRef.current = '';
          toast.error(error.response?.data?.error || 'Sync Worksheet ไม่ได้');
        }
      }
    }

    syncWorksheet();
    return () => {
      cancelled = true;
    };
  }, [activeMission?.id, activeMission?.fireOrder, autoSyncWorksheet, firingSheets, onOpenFiringSheet, onSheetCreated, worksheetSyncRevision, worksheetValueByCellNumber]);

  if (worksheetSyncOnly) {
    return null;
  }

  if (!activeMission && !worksheetOnly && !recordOfFireOnly) {
    return <div className="panel py-8 text-center text-fdc-muted">เลือก CFF จากแถบซ้ายก่อน</div>;
  }

  const activeWorksheetLocMethod = String(activeMission?.cff?.locMethod || '').toLowerCase();
  const isActiveWorksheetLocCell = (cellNumber) => (
    (activeWorksheetLocMethod === 'grid' && cellNumber >= 17 && cellNumber <= 18)
    || (activeWorksheetLocMethod === 'polar' && cellNumber >= 27 && cellNumber <= 34)
    || (activeWorksheetLocMethod === 'shift' && cellNumber >= 43 && cellNumber <= 52)
  );
  const isActiveWorksheetLocFrameStart = (cellNumber) => (
    (activeWorksheetLocMethod === 'grid' && cellNumber === 17)
    || (activeWorksheetLocMethod === 'polar' && cellNumber === 27)
    || (activeWorksheetLocMethod === 'shift' && cellNumber === 43)
  );
  const isActiveWorksheetLocFrameEnd = (cellNumber) => (
    (activeWorksheetLocMethod === 'grid' && cellNumber === 18)
    || (activeWorksheetLocMethod === 'polar' && cellNumber === 34)
    || (activeWorksheetLocMethod === 'shift' && cellNumber === 52)
  );
  const worksheetCellDetailMap = {
    134: 'ทข = CHT DF (Chart Deflection)',
    137: 'รข = CHT RG (Chart Range); with corrections display is CHT RG(ENTRY RG)',
  };
  const worksheetAdjustingElementApplies = activeMission?.fireOrder?.adjustingElementApplicable !== false
    && isAdjustFireWarningOrder(activeMission?.cff?.warningOrder);

  const worksheetGridCell = ({
    keyName,
    row,
    col,
    label = '',
    className = '',
    cellNumber = null,
    valueOverride,
    badgeOverride = null,
    virtualCell = false,
  }) => {
    if (isWorksheetHiddenCell(className) || (!virtualCell && cellNumber == null)) {
      return null;
    }
    const value = valueOverride !== undefined ? valueOverride : activeSheetValues[cellNumber];
    const isSourceSelector = !virtualCell && [25, 41, 57].includes(cellNumber);
    const sourceComment = virtualCell ? null : worksheetCellSourceMap[cellNumber] || worksheetCellDetailMap[cellNumber];
    const hasComment = Boolean(sourceComment) && Boolean(value || worksheetCellDetailMap[cellNumber]);
    const stateClassName = !virtualCell && cellNumber === WORKSHEET_INITIAL_AMMO_CELL && worksheetImmediateEomBoundary ? 'worksheet-ammo-type-end' : '';
    const isObserverMessageCell = !virtualCell
      && worksheetOnly
      && cellNumber === 110
      && (allowObserverMessage || Boolean(activeObserverMessage));
    const badge = badgeOverride ?? cellNumber;

    return (
      <div
        key={keyName || `worksheet-${badge}-${row}-${col}-${label}`}
        className={`worksheet-cell ${virtualCell ? 'worksheet-cell-virtual' : `worksheet-cell-${cellNumber}`} ${className} ${stateClassName} ${isObserverMessageCell ? `worksheet-observer-message-cell ${activeObserverMessage ? 'is-sent' : 'is-pending'}` : ''} ${!virtualCell && isActiveWorksheetLocCell(cellNumber) ? 'worksheet-loc-active' : ''} ${!virtualCell && isActiveWorksheetLocFrameStart(cellNumber) ? 'worksheet-loc-frame-start' : ''} ${!virtualCell && isActiveWorksheetLocFrameEnd(cellNumber) ? 'worksheet-loc-frame-end' : ''}`.trim()}
        style={{ gridColumn: col, gridRow: row }}
        title={sourceComment || undefined}
        onMouseEnter={hasComment ? (e) => setWorksheetTooltip({ text: sourceComment, x: e.clientX, y: e.clientY }) : undefined}
        onMouseMove={hasComment ? (e) => setWorksheetTooltip((t) => (t ? { ...t, x: e.clientX, y: e.clientY } : null)) : undefined}
        onMouseLeave={hasComment ? () => setWorksheetTooltip(null) : undefined}
      >
        {hasComment && <span className="worksheet-comment-marker" />}
        <span className="worksheet-badge">{badge}</span>
        {isSourceSelector ? (
          <label className="worksheet-source-toggle" aria-label={`Use worksheet source cell ${cellNumber}`}>
            <input
              type="checkbox"
              checked={worksheetCorrectionSourceCell === String(cellNumber)}
              onChange={() => setWorksheetCorrectionSourceCell(String(cellNumber))}
            />
          </label>
        ) : null}
        {isObserverMessageCell ? (
          <button
            type="button"
            className="worksheet-observer-message-trigger"
            disabled={!canComposeObserverMessage}
            onClick={() => setShowObserverMessageComposer(true)}
            aria-label={activeObserverMessage ? 'แก้ไขและส่งข่าวถึงผู้ตรวจการณ์อีกครั้ง' : 'เขียนข่าวถึงผู้ตรวจการณ์'}
            title={activeObserverMessage ? 'ส่งข่าวถึงผู้ตรวจการณ์แล้ว' : 'ยังไม่ได้ส่งข่าวถึงผู้ตรวจการณ์'}
          >
            <PencilLine aria-hidden="true" />
            <span>{activeObserverMessage ? formatObserverMessageSummary({
              ...activeObserverMessage,
              unitToFireName: activeObserverMessage.unitToFireName
                || activeMission?.fireOrder?.massFire?.unitToFireName
                || activeMission?.fireOrder?.unitToFireName
                || '',
            }) : 'เขียนข่าว'}</span>
          </button>
        ) : label ? (
          <span className="worksheet-label-text" style={getWorksheetLabelStyle(row, col, label, className)}>
            {label}
          </span>
        ) : null}
        {!isObserverMessageCell && value ? (
          <span className={`worksheet-value-text ${virtualCell ? '' : `worksheet-value-cell-${cellNumber}`} ${label ? 'worksheet-value-with-label' : ''}`}>
            {value}
          </span>
        ) : null}
      </div>
    );
  };

  const worksheetCells = [
    [1, 'A / U', 'บันทึกการยิง', 'worksheet-title'],
    ['2 / 7', 'A / C', 'คำขอยิง', 'worksheet-section'],
    [2, 'C / D', 'ผู้ตรวจการณ์', 'worksheet-heading'],
    [2, 'D / E', '', 'worksheet-empty'],
    [2, 'E / G', 'ปย./ ยผ./ ยฉ./ ยข', 'worksheet-heading worksheet-fire-types'],
    [2, 'G / H', '', 'worksheet-empty'],
    [2, 'H / I', 'เป้าหมาย', 'worksheet-heading'],
    [2, 'I / K', '', 'worksheet-empty'],
    [2, 'J / K', '', 'worksheet-hidden'],
    [2, 'K / L', '', 'worksheet-empty'],
    [2, 'L / M', '', 'worksheet-empty'],
    [2, 'M / N', 'สม.', 'worksheet-heading'],
    [2, 'N / O', '', 'worksheet-empty'],
    [2, 'O / P', 'ตัวแก้ ท ปจ.บจ.', 'worksheet-heading'],
    [2, 'P / Q', '', 'worksheet-empty'],
    [2, 'Q / S', '△ FS', 'worksheet-heading'],
    [2, 'R / S', '', 'worksheet-hidden'],
    [2, 'S / U', '', 'worksheet-empty'],
    [3, 'C / D', 'พิกัด', 'worksheet-heading'],
    [3, 'D / K', '', 'worksheet-empty'],
    [3, 'K / L', '', 'worksheet-empty'],
    [3, 'L / M', '', 'worksheet-empty'],
    [3, 'M / N', 'สป.', 'worksheet-heading'],
    [3, 'N / O', '', 'worksheet-empty'],
    [3, 'O / P', 'ตัวแก้มุมเยื้อง', 'worksheet-heading'],
    [3, 'P / Q', '', 'worksheet-empty'],
    [3, 'Q / S', '100 / ร.', 'worksheet-heading'],
    [3, 'S / U', '', 'worksheet-empty'],
    [4, 'C / D', 'โปล่าร์', 'worksheet-heading'],
    [4, 'E / F', 'ภต', 'worksheet-heading'],
    [4, 'F / G', '', 'worksheet-empty'],
    [4, 'G / H', 'ระยะ', 'worksheet-heading'],
    [4, 'H / I', '', 'worksheet-empty'],
    [4, 'I / J', 'สูงขึ้น / ต่ำลง', 'worksheet-heading'],
    [4, 'J / K', '', 'worksheet-empty'],
    [4, 'K / L', '', 'worksheet-empty'],
    [4, 'L / M', '', 'worksheet-empty'],
    [4, 'D / E', '', 'worksheet-empty'],
    [4, 'M / N', 'ตส.', 'worksheet-heading'],
    [4, 'N / O', '', 'worksheet-empty'],
    [4, 'O / P', 'ตัวแก้ ท ที่ตั้ง', 'worksheet-heading'],
    [4, 'P / Q', '', 'worksheet-empty'],
    [4, 'Q / S', '/ ร.', 'worksheet-heading'],
    [4, 'S / U', '', 'worksheet-empty'],
    [5, 'C / D', 'จาก', 'worksheet-heading'],
    [5, 'E / F', 'ภต', 'worksheet-heading'],
    [5, 'F / G', '', 'worksheet-empty'],
    [5, 'G / H', 'ขวา / ซ้าย', 'worksheet-heading'],
    [5, 'H / I', '', 'worksheet-empty'],
    [5, 'I / J', 'เพิ่ม / ลด', 'worksheet-heading'],
    [5, 'J / K', '', 'worksheet-empty'],
    [5, 'K / L', 'สูงขึ้น / ต่ำลง', 'worksheet-heading'],
    [5, 'L / M', '', 'worksheet-empty'],
    [5, 'D / E', '', 'worksheet-empty'],
    [5, 'M / N', '^พ ÷ 10', 'worksheet-heading'],
    [5, 'N / O', '', 'worksheet-empty'],
    [5, 'O / P', 'พ 10 มิล ได้ พย =', 'worksheet-heading'],
    [5, 'P / Q', '', 'worksheet-empty'],
    [5, 'Q / S', '20 / ร.', 'worksheet-heading'],
    [5, 'S / U', '', 'worksheet-empty'],
    [6, 'C / M', '', 'worksheet-empty'],
    [6, 'K / L', '', 'worksheet-hidden'],
    [6, 'L / M', '', 'worksheet-hidden'],
    [6, 'M / N', '', 'worksheet-empty'],
    [6, 'N / O', '', 'worksheet-empty'],
    [6, 'O / P', 'ตัวแก้ ท ทั้งสิ้น', 'worksheet-heading'],
    [6, 'P / Q', '', 'worksheet-empty'],
    [6, 'Q / S', 'ตัวแก้ สกต.', 'worksheet-heading'],
    [6, 'S / U', '', 'worksheet-empty'],
    [7, 'A / C', 'คำสั่งการยิง', 'worksheet-section'],
    [7, 'C / M', '', 'worksheet-empty worksheet-command-space'],
    [7, 'M / N', '', 'worksheet-empty worksheet-command-space'],
    [7, 'N / O', '', 'worksheet-empty worksheet-command-space'],
    [7, 'O / P', '', 'worksheet-empty worksheet-command-space'],
    [7, 'P / Q', '', 'worksheet-empty'],
    [7, 'Q / S', 'พย', 'worksheet-heading'],
    [7, 'S / U', '', 'worksheet-empty'],
    [8, 'A / C', 'คำสั่งยิงเริ่มแรก', 'worksheet-section'],
    [8, 'C / D', 'ภย.', 'worksheet-heading'],
    [8, 'D / E', 'วิธียิง', 'worksheet-heading'],
    [8, 'E / M', '', 'worksheet-empty'],
    [8, 'K / L', '', 'worksheet-hidden'],
    [8, 'L / M', '', 'worksheet-hidden'],
    [8, 'M / N', '', 'worksheet-empty'],
    [8, 'N / O', '', 'worksheet-empty'],
    [8, 'O / P', '', 'worksheet-empty'],
    [8, 'P / Q', '', 'worksheet-empty'],
    [8, 'Q / S', 'ส', 'worksheet-heading'],
    [8, 'S / U', '', 'worksheet-empty'],
    [9, 'A / C', 'คำแนะนำพิเศษ', 'worksheet-section'],
    [9, 'C / M', '', 'worksheet-empty worksheet-command-space'],
    [9, 'F / G', '', 'worksheet-hidden'],
    [9, 'G / H', '', 'worksheet-hidden'],
    [9, 'H / I', '', 'worksheet-hidden'],
    [9, 'I / J', '', 'worksheet-hidden'],
    [9, 'J / K', '', 'worksheet-hidden'],
    [9, 'K / L', '', 'worksheet-hidden'],
    [9, 'L / M', '', 'worksheet-hidden'],
    [9, 'M / N', 'ระยะ', 'worksheet-heading'],
    [9, 'N / O', '', 'worksheet-empty worksheet-command-space'],
    [9, 'O / P', 'ทข', 'worksheet-heading'],
    [9, 'P / Q', '', 'worksheet-empty worksheet-command-space'],
    [9, 'Q / S', 'ย.', 'worksheet-heading'],
    [9, 'S / U', '', 'worksheet-empty'],
    [10, 'A / C', '', 'worksheet-empty'],
    [10, 'C / D', '', 'worksheet-empty'],
    [10, 'D / E', '', 'worksheet-empty'],
    [10, 'E / F', 'กส.', 'worksheet-heading'],
    [10, 'F / G', '', 'worksheet-empty'],
    [10, 'G / H', 'งวดงาน', 'worksheet-heading'],
    [10, 'H / I', '', 'worksheet-empty'],
    [10, 'I / J', 'บจ.', 'worksheet-heading'],
    [10, 'J / K', '', 'worksheet-empty'],
    [10, 'K / L', 'ชนวน', 'worksheet-heading'],
    [10, 'L / M', '', 'worksheet-empty'],
    [10, 'M / N', 'ว.', 'worksheet-heading'],
    [10, 'N / O', '', 'worksheet-empty'],
    [10, 'O / P', 'ทป.', 'worksheet-heading'],
    [10, 'P / Q', '', 'worksheet-empty'],
    [10, 'Q / S', '', 'worksheet-empty'],
    [10, 'S / U', '', 'worksheet-empty'],
    [11, 'A / C', 'ข่าวถึง ผต.', 'worksheet-section'],
    [11, 'C / H', '', 'worksheet-empty worksheet-command-space'],
    [11, 'H / I', '', 'worksheet-empty worksheet-command-space'],
    [11, 'I / J', 'ต.', 'worksheet-heading'],
    [11, 'J / K', '', 'worksheet-empty worksheet-command-space'],
    [11, 'K / L', 'ยคร.', 'worksheet-heading'],
    [11, 'L / M', '', 'worksheet-empty worksheet-command-space'],
    [11, 'M / N', 'ว.แล่น', 'worksheet-heading'],
    [11, 'N / O', '', 'worksheet-empty worksheet-command-space'],
    [11, 'O / P', worksheetAdjustingElementApplies ? '' : 'ใน ยผ.', `worksheet-heading ${worksheetAdjustingElementApplies ? 'worksheet-adjust-cell-118-bg' : ''}`],
    [11, 'P / Q', '', `worksheet-empty worksheet-command-space ${worksheetAdjustingElementApplies ? 'worksheet-adjust-cell-119-bg' : ''}`],
    [11, 'Q / S', 'ใช้กระสุน', 'worksheet-heading'],
    [11, 'S / U', '', 'worksheet-empty worksheet-command-space'],
    [12, 'A / C', 'เป้าหมาย', 'worksheet-section'],
    [12, 'C / D', 'ที่ตั้ง', 'worksheet-heading'],
    [12, 'D / E', 'ความสำคัญ', 'worksheet-heading'],
    [12, 'E / F', 'หน่วยยิง', 'worksheet-heading'],
    [12, 'F / Q', 'คำสั่งยิงขั้นต่อไป', 'worksheet-heading worksheet-middle-text'],
    [12, 'Q / U', 'ใช้กระสุน', 'worksheet-heading worksheet-middle-text'],
    [13, 'A / C', 'ภต/วิธียิง/กส./ชนวน', 'worksheet-header'],
    [13, 'C / D', 'แก้ทางข้าง', 'worksheet-header'],
    [13, 'D / E', 'แก้ทางระยะ', 'worksheet-header'],
    [13, 'E / F', 'แก้ สกต.', 'worksheet-header'],
    [13, 'F / H', 'วิธียิง/กส./งวด/ชนวน', 'worksheet-header'],
    [13, 'H / I', 'ว.', 'worksheet-header'],
    [13, 'I / J', 'ทข', 'worksheet-header'],
    [13, 'J / K', 'ตัวแก้ ท', 'worksheet-header'],
    [13, 'K / L', 'ท ที่ใช้ยิง', 'worksheet-header'],
    [13, 'L / M', 'รข.', 'worksheet-header'],
    [13, 'M / N', 'ตัวแก้ สกต.', 'worksheet-header'],
    [13, 'N / O', 'พย', 'worksheet-header'],
    [13, 'O / P', 'ส', 'worksheet-header'],
    [13, 'P / Q', 'ย', 'worksheet-header'],
    [13, 'Q / S', 'จำนวน', 'worksheet-header'],
    [13, 'S / U', 'ชนิด', 'worksheet-header'],
  ];

  const worksheetFooterCells = [
    [27, 'A / C', 'กองร้อย', 'worksheet-section'],
    [27, 'C / E', '', 'worksheet-empty'],
    [27, 'E / F', 'วัน และ เวลา', 'worksheet-heading'],
    [27, 'F / H', '', 'worksheet-empty'],
    [27, 'H / J', 'หลักฐานกรุยใหม่ พิกัด', 'worksheet-heading'],
    [27, 'J / L', '', 'worksheet-empty'],
    [27, 'L / M', 'ความสูง', 'worksheet-heading'],
    [27, 'M / O', '', 'worksheet-empty'],
    [27, 'O / Q', 'หมายเลขเป้าหมาย', 'worksheet-heading'],
    [27, 'Q / U', '', 'worksheet-empty'],
  ];

  const renderWorksheetRecordRows = () => Array.from({ length: 13 }, (_, rowIndex) => (
    firingSheetRowColumns.map((col, colIndex) => {
      const hidden = colIndex === 5;
      const visibleIndex = colIndex > 5 ? colIndex - 1 : colIndex;
      const cellNumber = hidden
        ? null
        : worksheetRecordStartNumber + (rowIndex * worksheetRecordRowWidth) + visibleIndex;
      return worksheetGridCell({
        keyName: `worksheet-row-${rowIndex}-${colIndex}`,
        row: rowIndex + 14,
        col: colIndex === 4 ? 'F / H' : col,
        cellNumber,
        className: `worksheet-empty worksheet-record-cell ${hidden ? 'worksheet-hidden' : ''} ${
          worksheetAmmoRowMeta[rowIndex]?.isLastOfType && colIndex >= 15 ? 'worksheet-ammo-type-end' : ''
        }`,
      });
    })
  ));

  const massFireRecordProjection = activeSheetValues?.__massFireRecordRows;
  const massFireRecordRows = Array.isArray(massFireRecordProjection?.rows)
    ? massFireRecordProjection.rows
    : null;
  const massFireDisplayRows = massFireRecordRows
    ? buildMassFireDisplayRows(massFireRecordRows, 13)
    : null;

  const worksheetEvidenceRows = massFireRecordRows || roundComputations.slice(0, 13);
  const worksheetDispatchActions = firingSheetId
    ? worksheetEvidenceRows.flatMap((entry = {}, rowIndex) => {
      const roundId = massFireRecordRows ? entry?.roundId : entry?.round?.id;
      // The initial Fire Order row is embedded in the sheet; it is not a
      // correction evidence dispatch and intentionally has no action.
      if (!roundId) return [];
      const loadedState = gunEvidenceDispatchRows[String(roundId)] || null;
      const unavailableReason = !canViewGunEvidence
        ? 'สิทธิ์นี้ดูสถานะหลักฐานไม่ได้'
        : readOnly
          ? 'แผ่นนี้เป็นโหมดดูอย่างเดียว จึงส่งหลักฐานไม่ได้'
          : !canDispatchGunEvidence
            ? 'สิทธิ์นี้ดูสถานะได้ แต่ส่งหลักฐานไม่ได้'
          : gunEvidenceLoadState === 'error'
            ? `${gunEvidenceLoadError || 'โหลดสถานะหลักฐานไม่ได้'} · กดลองใหม่`
            : gunEvidenceLoadState === 'loading'
              ? 'กำลังตรวจสอบสถานะหลักฐาน'
              : 'ยังไม่พบสถานะหลักฐานของนัดนี้';
      const state = loadedState || {
        roundId,
        eligible: false,
        reason: unavailableReason,
        shotNumber: null,
      };
      const busy = String(dispatchingEvidenceRoundId) === String(roundId);
      const eligible = Boolean(state.eligible) && canDispatchGunEvidence;
      const sent = Boolean(state.latest);
      const stale = Boolean(state.stale);
      const fired = Boolean(state.fired);
      const requiresRecheck = Boolean(state.requiresRecheck);
      const retry = gunEvidenceLoadState === 'error' && canViewGunEvidence;
      const label = readOnly
        ? 'แผ่นนี้เป็นโหมดดูอย่างเดียว จึงส่งหลักฐานไม่ได้'
        : !canViewGunEvidence
          ? 'สิทธิ์นี้ดูสถานะหลักฐานไม่ได้'
          : !canDispatchGunEvidence
            ? 'สิทธิ์นี้ดูสถานะได้ แต่ส่งหลักฐานไม่ได้'
          : retry
            ? `${gunEvidenceLoadError || 'โหลดสถานะหลักฐานไม่ได้'} · กดลองใหม่`
            : !eligible
        ? state.reason || unavailableReason
        : fired
        ? `นัดที่ ${state.shotNumber} ยิงแล้ว`
        : requiresRecheck
          ? `ตรวจใหม่และส่งหลักฐานนัดที่ ${state.shotNumber}`
          : sent && stale
            ? `ส่งหลักฐานนัดที่ ${state.shotNumber} ใหม่`
            : sent
              ? `ส่งหลักฐานนัดที่ ${state.shotNumber} แล้ว`
              : `ส่งหลักฐานนัดที่ ${state.shotNumber}`;
      const Icon = retry ? RefreshCw : !eligible || fired ? LockKeyhole : requiresRecheck || (sent && stale) ? RefreshCw : sent ? Check : Send;
      return [{ roundId, rowIndex, state, busy, eligible, sent, stale, fired, requiresRecheck, retry, label, Icon }];
    })
    : [];
  const showWorksheetDispatchSurface = worksheetDispatchActions.length > 0;

  const renderWorksheetDispatchButton = (action, mobile = false) => {
    const { roundId, busy, eligible, sent, stale, fired, requiresRecheck, retry, label, Icon } = action;
    const disabled = retry
      ? busy
      : !eligible || busy || fired || (sent && !stale && !requiresRecheck);
    return (
      <button
        key={`${mobile ? 'mobile-' : ''}gun-evidence-${roundId}`}
        type="button"
        className={`worksheet-dispatch-btn ${mobile ? 'is-mobile' : ''} ${!eligible ? 'is-unavailable' : ''} ${sent ? 'is-sent' : ''} ${stale || requiresRecheck ? 'is-stale' : ''} ${fired ? 'is-fired' : ''}`}
        onClick={() => retry ? loadGunEvidenceDispatches() : handleDispatchGunEvidence(roundId)}
        disabled={disabled}
        title={label}
        aria-label={label}
      >
        <Icon aria-hidden="true" />
        {mobile ? <span>{label}</span> : null}
      </button>
    );
  };

  const sortedWorksheetCells = sortWorksheetCellsByGrid(worksheetCells);
  const sortedWorksheetFooterCells = sortWorksheetCellsByGrid(worksheetFooterCells);
  const { numberedCells: numberedWorksheetCells, nextNumber: worksheetRecordStartNumber } = numberWorksheetCells(sortedWorksheetCells, 1);
  const worksheetRecordRowWidth = firingSheetRowColumns.filter((_, colIndex) => colIndex !== 5).length;
  const worksheetFooterStartNumber = worksheetRecordStartNumber + (13 * worksheetRecordRowWidth);
  const { numberedCells: numberedWorksheetFooterCells } = numberWorksheetCells(sortedWorksheetFooterCells, worksheetFooterStartNumber);
  const worksheetDispatchActionByRow = new Map(
    worksheetDispatchActions.map((action) => [action.rowIndex + 14, action]),
  );

  const worksheetDispatchActionByRecordIndex = new Map(
    worksheetDispatchActions.map((action) => [action.rowIndex, action]),
  );

  const renderMassFireRecordRows = () => (
    <div
      className={`mass-fire-record-scroll ${showWorksheetDispatchSurface ? 'has-dispatch-column' : ''}`}
      style={{ gridRow: '14 / 27' }}
      role="region"
      aria-label="Mass Fire record rows starting at Cell 144"
      tabIndex={0}
    >
      <div className={`mass-fire-record-grid ${showWorksheetDispatchSurface ? 'has-dispatch-column' : ''}`}>
        {massFireDisplayRows.flatMap((record, rowIndex) => {
          if (record?.separator) {
            return [(
              <div
                key={record.key || `mass-separator-${rowIndex}`}
                className={`mass-fire-record-separator ${showWorksheetDispatchSurface ? 'has-dispatch-column' : ''}`}
                style={{ gridRow: rowIndex + 1 }}
                aria-hidden="true"
              />
            )];
          }
          const rowCells = firingSheetRowColumns.map((col, colIndex) => {
            const hidden = colIndex === 5;
            const visibleIndex = colIndex > 5 ? colIndex - 1 : colIndex;
            if (hidden) return null;
            const physicalCell = rowIndex < 13
              ? worksheetRecordStartNumber + (rowIndex * worksheetRecordRowWidth) + visibleIndex
              : null;
            const badge = physicalCell || `R${rowIndex + 1}.${visibleIndex + 1}`;
            return worksheetGridCell({
              keyName: `mass-record-${record.key || rowIndex}-${visibleIndex}`,
              row: rowIndex + 1,
              col: colIndex === 4 ? 'F / H' : col,
              cellNumber: physicalCell,
              valueOverride: record?.cells?.[visibleIndex] ?? '',
              badgeOverride: badge,
              virtualCell: physicalCell == null,
              className: `worksheet-empty worksheet-record-cell ${record?.ammoBoundary && colIndex >= 15 ? 'worksheet-ammo-type-end' : ''}`,
            });
          }).filter(Boolean);
          const action = worksheetDispatchActionByRecordIndex.get(rowIndex);
          if (showWorksheetDispatchSurface) {
            rowCells.push(
              <div
                key={`mass-dispatch-${record.key || rowIndex}`}
                className={`worksheet-dispatch-cell ${action ? 'has-action' : ''}`}
                style={{ gridColumn: 'U / ACTION_END', gridRow: rowIndex + 1 }}
                aria-hidden={action ? undefined : 'true'}
              >
                {action ? renderWorksheetDispatchButton(action) : null}
              </div>,
            );
          }
          return rowCells;
        })}
      </div>
    </div>
  );

  if (worksheetOnly) {
    return (
      <>
        <div className={`worksheet-screen h-full overflow-hidden ${worksheetDispatchActions.length ? 'has-dispatch-actions' : ''}`}>
          <div
            className={`worksheet-grid ${showWorksheetDispatchSurface ? 'has-dispatch-column' : ''} ${showWorksheetCellNumbers ? '' : 'worksheet-cell-numbers-hidden'}`.trim()}
            aria-label="Blank firing worksheet layout"
          >
            {numberedWorksheetCells.map(({ row, col, label, className, cellNumber }) => (
              worksheetGridCell({ row, col, label, className, cellNumber })
            ))}
            {massFireRecordRows ? renderMassFireRecordRows() : renderWorksheetRecordRows()}
            {numberedWorksheetFooterCells.map(({ row, col, label, className, cellNumber }) => (
              worksheetGridCell({ row, col, label, className, cellNumber })
            ))}
            {showWorksheetDispatchSurface ? Array.from({ length: 27 }, (_, rowIndex) => {
              const row = rowIndex + 1;
              if (massFireRecordRows && row >= 14 && row <= 26) return null;
              const action = worksheetDispatchActionByRow.get(row);
              return (
                <div
                  key={`worksheet-dispatch-cell-${row}`}
                  className={`worksheet-dispatch-cell ${action ? 'has-action' : ''}`}
                  style={{ gridColumn: 'U / ACTION_END', gridRow: row }}
                  aria-hidden={action ? undefined : 'true'}
                >
                  {action ? renderWorksheetDispatchButton(action) : null}
                </div>
              );
            }) : null}
          </div>
          {worksheetDispatchActions.length ? (
            <div className="worksheet-dispatch-mobile-dock" aria-label="ส่งหลักฐานไป Gun">
              {worksheetDispatchActions.map((action) => renderWorksheetDispatchButton(action, true))}
            </div>
          ) : null}
        </div>
        <ObserverMessageComposer
          open={showObserverMessageComposer}
          onClose={() => setShowObserverMessageComposer(false)}
          onSent={async (message) => {
            setActiveObserverMessage(message);
            await onObserverMessageSent?.(message);
          }}
          missionId={activeMission?.id || ''}
          firingSheetId={firingSheetId || ''}
          firingUnits={scenario?.firingUnits || []}
          initialFiringUnitId={activeObserverMessage?.firingUnits?.[0]?.id || firingContext.firingUnitId || ''}
          massFireMembers={activeMission?.fireOrder?.massFire?.members || []}
          massFireUnitName={activeMission?.fireOrder?.massFire?.unitToFireName || activeMission?.fireOrder?.unitToFireName || ''}
          targetNumber={activeMissionTargetNumber || activeMissionLabel}
          defaultRounds={parseRoundCount(
            activeMission?.fireOrder?.methodOfFireEffect
            || activeMission?.fireOrder?.adjustRounds,
            1,
          )}
          initialMessage={activeObserverMessage}
        />
      </>
    );
  }

  if (recordOfFireOnly) {
    if (!activeMission) {
      return <div className="panel py-8 text-center text-fdc-muted">เลือก CFF จากแถบซ้ายก่อน</div>;
    }

    return (
      <>
      <div className="record-fire-readable record-fire-fit flex h-full min-h-0 flex-col overflow-hidden rounded border border-fdc-grid/40 bg-fdc-panel/80 p-3">
        <div className="mb-2 flex flex-shrink-0 items-center justify-between gap-3 border-b border-fdc-grid/50 pb-2">
          <span className="record-fire-title text-sm font-bold uppercase tracking-widest text-fdc-lime">
            RECORD OF FIRE — {activeMissionLabel}
          </span>
        </div>

        <div className="min-h-0 flex-1 overflow-hidden">
          <div className="mb-3">
            <div className="record-fire-section-title mb-2 text-xs font-bold uppercase tracking-widest text-fdc-lime">
              Fire Data เริ่มแรก / Initial Fire Data
            </div>

            <div className="rounded border border-fdc-olive/20 bg-fdc-black/60 px-2 py-2">
              <div className="overflow-hidden">
                <div className="grid grid-cols-12 gap-2 px-1 py-1">
                  {[
                    ['CFF', activeMissionLabel],
                    ['Mission', activeMission.cff?.warningOrder || '—'],
                    ['Observer', observer ? `${observer.callSign || observer.name || '—'}` : '—'],
                    ['Fire Unit', formatFiringUnitName(firingUnit, '—')],
                    ['CHT RG', activeMission.computedData?.chartData?.chartRange != null ? `${expressRange10m(activeMission.computedData.chartData.chartRange)} m` : null],
                    ...(!recordOfFireUsesChartRangeOnly ? [['ADJ RG', totalAdjustedRange != null ? `${expressRange10m(totalAdjustedRange)} m` : null]] : []),
                    ['CHT DF', chartDeflection],
                    ['DRIFT', displayDirectionCorrectionInactive || drift == null ? null : formatFixed(drift, 1)],
                    ['DF', deflectionToFire],
                    ['20/R', hobCorrBase != null ? formatFixed(hobCorrBase, 0) : null],
                    ['SI', displaySiteInactive || site == null ? null : formatFixed(site, 1)],
                    ['ELEV', elevation != null ? formatFixed(elevation, 1) : null],
                    ['QE', qe != null ? formatFixed(qe, 1) : null],
                  ].map(([tag, val]) => (
                    <div key={tag} className="flex min-w-0 flex-col items-center px-1 py-1 text-center">
                      <span className="record-fire-summary-label text-xs font-bold uppercase tracking-wider text-fdc-muted">{tag}</span>
                      <span className="record-fire-summary-value mt-2 whitespace-nowrap font-numeric text-xl font-bold text-fdc-yellow-text">{val ?? '—'}</span>
                    </div>
                  ))}
                </div>
              </div>
              {!activeMission.computedData ? (
                <div className="mt-2 text-xs italic text-fdc-muted">
                  ยังไม่ได้บันทึก Mission Setup — ไปที่แถบ Mission Setup แล้วกดบันทึกก่อน
                </div>
              ) : null}
            </div>
          </div>

          <div>
            <div className="mb-3 flex items-center justify-between">
              <div className="record-fire-section-title text-xs font-bold uppercase tracking-widest text-fdc-lime">
                ผลการยิง / Round Track
              </div>
            </div>

            {roundComputations.length ? (
              <div className="overflow-hidden">
                <table className="record-fire-table w-full table-fixed border-collapse text-sm">
                  <colgroup>
                    <col className="w-[3.5%]" />
                    <col className="w-[10%]" />
                    <col className="w-[6%]" />
                    <col className="w-[6%]" />
                    <col className="w-[6%]" />
                    <col className="w-[5.5%]" />
                    {!recordOfFireUsesChartRangeOnly ? <col className="w-[5.5%]" /> : null}
                    <col className="w-[5.5%]" />
                    <col className="w-[5.5%]" />
                    <col className="w-[5.5%]" />
                    <col className="w-[5.5%]" />
                    <col className="w-[5.5%]" />
                    <col className="w-[5.5%]" />
                    <col className="w-[5.5%]" />
                    <col className="w-[5.5%]" />
                    <col className="w-[5.5%]" />
                  </colgroup>
                  <thead>
                    <tr className="border-b border-gray-700 text-center text-xs font-bold uppercase tracking-wider">
                      <th className="px-2 py-2 text-fdc-muted" rowSpan={2}>#</th>
                      <th className="px-2 py-2 text-left text-fdc-muted" rowSpan={2}>ประเภท<br/>กระสุน</th>
                      <th className="border-l border-gray-700 px-2 py-2 text-fdc-muted" colSpan={3}>ผลการแก้</th>
                      <th className="border-l border-gray-700 px-2 py-2 text-blue-400/80" colSpan={recordOfFireUsesChartRangeOnly ? 10 : 11}>คำนวณจากปืน</th>
                    </tr>
                    <tr className="border-b border-gray-800 text-xs font-bold uppercase tracking-wider text-fdc-muted">
                      <th className="border-l border-gray-700 px-2 py-2">แก้ทิศ</th>
                      <th className="px-2 py-2">แก้ระยะ</th>
                      <th className="px-2 py-2">สูงกระสุน</th>
                      <th className="border-l border-gray-700 px-2 py-2">CHT RG</th>
                      {!recordOfFireUsesChartRangeOnly ? <th className="px-2 py-2 text-fdc-yellow-text">ADJ RG</th> : null}
                      <th className="px-2 py-2">FS Corr</th>
                      <th className="px-2 py-2">TI</th>
                      <th className="px-2 py-2">DRIFT</th>
                      <th className="px-2 py-2">CHT DF</th>
                      <th className="px-2 py-2">DF</th>
                      <th className="px-2 py-2">20/R</th>
                      <th className="px-2 py-2">SI</th>
                      <th className="px-2 py-2">ELEV</th>
                      <th className="px-2 py-2">QE</th>
                    </tr>
                  </thead>
                  <tbody>
                    {roundComputations.map((entry = {}, index) => {
                      const { round, newChartRange, newAdjRange, newChtDf, newDrift, newEl, newQe, newDf, newFsCorr, newFsToFire, hobCorr, isTimeRound } = entry;
                      const corrections = getFiringSheetEffectiveCorrections(round || {});
                      const ammo = getFiringSheetEffectiveAmmo(round || {});
                      const recordEvidenceResult = getFiringSheetRecordEvidenceResult(round || {});
                      const isEOMRecord = corrections.fireType === 'จบภารกิจ';
                      const roundLabel = isEOMRecord ? 'EOM' : ammo.roundLabel || corrections.roundLabel || round?.roundSeq;
                      const rowUsesTimeFuze = isTimeRound || isTimeFuzeType(ammo.fuze || recordOfFireFallbackFuze);
                      const dfBreakdown = newChtDf != null && newDrift != null
                        ? `${newChtDf}+${roundTo(newDrift, 1)}`
                        : null;

                      return (
                        <tr key={round?.id || `round-computation-inline-${index}`} className={`border-b border-fdc-grid/80 text-center align-middle transition-colors hover:bg-white/[0.02] ${isEOMRecord ? 'bg-red-950/20' : ''}`}>
                          <td className="px-2 py-3">
                            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-fdc-olive text-xs font-bold text-fdc-yellow-text">
                              {roundLabel}
                            </span>
                          </td>
                          <td className="px-2 py-3 text-left">
                            <div className="text-sm font-semibold text-fdc-yellow-text">
                              {recordEvidenceResult ? 'บันทึกหลักฐานกะกำหนด จภ.' : corrections.fireType || '—'}
                            </div>
                            <div className="text-xs font-numeric text-fdc-muted">{ammo.shell || '—'}/{ammo.fuze || '—'}</div>
                          </td>
                          <td className="border-l border-gray-800 px-2 py-3 font-numeric text-base font-bold text-fdc-yellow-text">
                            {formatWorksheetCorrectionValue(corrections.correctionDeflection)}
                          </td>
                          <td className="px-2 py-3 font-numeric text-base font-bold text-fdc-yellow-text">
                            {formatCorrectionRange(corrections.correctionRangeSide, corrections.correctionRange)}
                          </td>
                          <td className="px-2 py-3 font-numeric text-base font-bold text-fdc-yellow-text">
                            {formatWorksheetCorrectionValue(corrections.correctionBurst)}
                          </td>
                          <td className="border-l border-gray-800 px-2 py-3 font-numeric text-base text-blue-300/80">
                            {newChartRange != null ? `${expressRange10m(newChartRange)} m` : '—'}
                          </td>
                          {!recordOfFireUsesChartRangeOnly ? (
                            <td className="px-2 py-3 font-numeric text-base font-bold text-fdc-yellow-text">
                              {newAdjRange != null ? `${expressRange10m(newAdjRange)} m` : '—'}
                            </td>
                          ) : null}
                          <td className="px-2 py-3 font-numeric text-base text-fdc-yellow-text">
                            {newFsCorr != null ? formatFixed(newFsCorr, 1) : '—'}
                          </td>
                          <td className="px-2 py-3 font-numeric text-base text-fdc-yellow-text">
                            {rowUsesTimeFuze && newFsToFire != null ? formatFixed(newFsToFire, 1) : '—'}
                          </td>
                          <td className="px-2 py-3 font-numeric text-base text-blue-300/80">
                            {newDrift != null ? formatFixed(newDrift, 1) : '—'}
                          </td>
                          <td className="px-2 py-3 font-numeric text-base text-blue-300/80">
                            {newChtDf ?? '—'}
                          </td>
                          <td className="px-2 py-3">
                            <div className="font-numeric text-base font-bold text-blue-200">{newDf ?? '—'}</div>
                            {dfBreakdown && <div className="text-xs font-numeric text-gray-600">{dfBreakdown}</div>}
                          </td>
                          <td className="px-2 py-3 font-numeric text-base text-blue-300/80">
                            {rowUsesTimeFuze && hobCorr != null ? formatFixed(hobCorr, 0) : '—'}
                          </td>
                          <td className="px-2 py-3 font-numeric text-base text-blue-300/80">
                            {initialSite != null ? formatFixed(initialSite, 1) : '—'}
                          </td>
                          <td className="px-2 py-3 font-numeric text-base text-blue-300/80">
                            {newEl ?? '—'}
                          </td>
                          <td className="px-2 py-3 font-numeric text-base font-bold text-blue-200">
                            {newQe ?? '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="rounded border border-gray-800 bg-fdc-black/50 px-3 py-8 text-center text-sm text-fdc-muted">
                ยังไม่มีผลการยิงที่บันทึกไว้
              </div>
            )}
          </div>
        </div>

        {isAdjustFireMission ? (
          <div className="record-fire-footer mt-2 flex flex-shrink-0 justify-center border-t border-fdc-grid/50 pt-2">
            <button
              type="button"
              className="record-fire-action record-fire-lazy-z-action rounded border border-lime-300/80 bg-lime-400/15 px-8 py-2.5 text-sm font-black uppercase tracking-widest text-lime-100 shadow-[0_0_18px_rgba(132,255,0,0.34),0_0_34px_rgba(34,197,94,0.2)] transition-colors hover:border-lime-200 hover:bg-lime-400/25 hover:text-white"
              onClick={openPrecisionRegistration}
            >
              Lazy Z / ตัวแก้
            </button>
          </div>
        ) : null}
      </div>

      <Modal
        open={showPrecisionModal}
        onClose={() => {
          setShowPrecisionModal(false);
        }}
        title={`PRECISION REGISTRATION — ${activeMissionLabel}`}
        panelClassName="precision-registration-modal-panel w-[92vw] max-w-none"
        panelStyle={{ maxHeight: '84vh', overflow: 'hidden' }}
        accessible
      >
        <div className="space-y-4">
          <section className="border-b border-gray-800/80 pb-3">
            <div className="text-xs font-bold uppercase tracking-widest text-fdc-lime">
              Precision Registration Inputs
            </div>
            <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3 sm:grid-cols-4 xl:grid-cols-9">
              {[
                ['CHT RG', precisionRegistrationData?.shd?.range, 87],
                ['CHT DF', precisionRegistrationData?.shd?.df, 89],
                ['DHD DF', precisionRegistrationData?.dhd?.df ?? '—', precisionSourceRecord?.sourceCells?.dhdDf],
                ['DHD ELEV', precisionRegistrationData?.dhd?.el ?? '—', precisionSourceRecord?.sourceCells?.dhdElevation],
                ['ADJ QE', precisionRegistrationData?.dhd?.adjQe ?? '—', precisionSourceRecord?.sourceCells?.adjustedQe],
                ['CAS', precisionSiteData.cas == null ? '—' : formatFixed(precisionSiteData.cas, 1)],
                ['RG @ ELEV', precisionDiagramData?.lazyZ?.rangeAtAdjEl != null ? expressRange10m(precisionDiagramData.lazyZ.rangeAtAdjEl) : '—', precisionSourceRecord?.sourceCells?.rangeAtElevation],
                ['DHD TI', precisionDiagramData?.dhd?.ti != null ? formatFixed(precisionDiagramData.dhd.ti, 1) : '—', precisionSourceRecord?.sourceCells?.dhdTi ?? precisionSourceRecord?.sourceCells?.tiAtElevation],
                ['TI @ ELEV', precisionDiagramData?.lazyZ?.tiAtAdjEl != null ? formatFixed(precisionDiagramData.lazyZ.tiAtAdjEl, 1) : '—', precisionRegistrationData?.sourceReferences?.tiAtElevation],
              ].map(([label, value, sourceCell]) => (
                <div key={label} className="flex min-w-0 flex-col items-center justify-center text-center">
                  <div className="w-full truncate text-xs font-bold uppercase tracking-wider text-fdc-muted">{label}</div>
                  <div className="mt-1 w-full truncate font-numeric text-lg font-bold text-fdc-yellow-text">{value ?? '—'}</div>
                  <div className="mt-1 h-4"><SourceCellBadge cell={sourceCell} /></div>
                </div>
              ))}
            </div>
          </section>

          <section className="grid gap-4 xl:grid-cols-[1.45fr_1fr]">
            <div className="min-w-0 overflow-hidden">
              <div className="border-b border-gray-800/80 py-3 text-center text-h2 font-bold tracking-widest text-fdc-lime">
                แผ่นคำนวณตัวแก้จากการยิงหาหลักฐาน
              </div>
              <div className="grid grid-cols-2">
                <div className="border-r border-gray-800/80">
                  <div className="flex h-[46px] items-center justify-center border-b border-gray-800/80 px-3 text-center text-h2 font-bold uppercase tracking-widest text-fdc-lime">
                    ระยะเที่ยงได้
                  </div>
                  <PrecisionCell index="1" label="ระยะแผ่นเรขา" value={precisionRegistrationData?.shd?.range} unit="(10 ม.)" />
                  <div className="flex h-[56px] items-center justify-between gap-2 border-b border-fdc-grid/80 px-3 py-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="shrink-0 text-h2 font-bold text-gray-500">(2)</span>
                      <span className="min-w-0 truncate whitespace-nowrap text-input font-semibold leading-none text-fdc-muted">ป.อยู่ หน้า/หลัง ศก.ร้อย</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <div className="inline-flex overflow-hidden rounded border border-gray-700 bg-fdc-black/70">
                        {['หน้า', 'หลัง'].map((option) => (
                          <button
                            key={option}
                            type="button"
                            onClick={() => setPrecisionRangeSide(option)}
                            aria-pressed={precisionRangeSide === option}
                            className={`precision-registration-segment-option px-2.5 py-1 text-input font-bold leading-none ${
                              precisionRangeSide === option
                                ? 'is-active'
                                : 'is-inactive'
                            }`}
                          >
                            {option}
                          </button>
                        ))}
                      </div>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={precisionRangeValue}
                        onChange={(event) => setPrecisionRangeValue(event.target.value.replace(/[^\d.-]/g, ''))}
                        className="w-16 border-b border-gray-600 bg-transparent px-1.5 py-1 text-center font-numeric text-h2 font-bold leading-none text-fdc-yellow-text outline-none"
                        placeholder="—"
                      />
                      <span className="whitespace-nowrap text-input leading-none text-gray-500">(10 ม.)</span>
                    </div>
                  </div>
                  <PrecisionCell index="3" label="ระยะที่ยิงได้ ((1) ± (2))" value={precisionWorksheetRange3} unit="(10 ม.)" />
                  <div className="flex h-[56px] items-center justify-center border-b border-gray-800/80 px-3 text-center text-input font-bold uppercase tracking-widest text-fdc-lime">
                    ตัวแก้มุมทิศ ป.คลาดศูนย์
                  </div>
                  <div className="flex h-[56px] items-center justify-between gap-2 border-b border-fdc-grid/80 px-3 py-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="shrink-0 text-h2 font-bold text-gray-500">(4)</span>
                      <span className="min-w-0 truncate whitespace-nowrap text-input font-semibold leading-none text-fdc-muted">ป.อยู่ ซ้าย/ขวา ศก.ร้อย</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <div className="inline-flex overflow-hidden rounded border border-gray-700 bg-fdc-black/70">
                        {['ซ้าย', 'ขวา'].map((option) => (
                          <button
                            key={option}
                            type="button"
                            onClick={() => setPrecisionDeflectionSide(option)}
                            aria-pressed={precisionDeflectionSide === option}
                            className={`precision-registration-segment-option px-2.5 py-1 text-input font-bold leading-none ${
                              precisionDeflectionSide === option
                                ? 'is-active'
                                : 'is-inactive'
                            }`}
                          >
                            {option}
                          </button>
                        ))}
                      </div>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={precisionDeflectionValue}
                        onChange={(event) => setPrecisionDeflectionValue(event.target.value.replace(/[^\d.-]/g, ''))}
                        className="w-16 border-b border-gray-600 bg-transparent px-1.5 py-1 text-center font-numeric text-h2 font-bold leading-none text-fdc-yellow-text outline-none"
                        placeholder="—"
                      />
                      <span className="whitespace-nowrap text-input leading-none text-gray-500">(5 ม.)</span>
                    </div>
                  </div>
                  <PrecisionCell index="5" label="ระยะที่ยิงได้ (3)" value={precisionWorksheetRange3} unit="(10 ม.)" />
                  <PrecisionCell index="6" label="ตัวแก้มุมทิศปืนคลาดศูนย์ (4) ÷ (5) × 1.0186" value={precisionWorksheet6} unit="(1 มิล)" />
                </div>
                <div>
                  <div className="flex h-[46px] items-center justify-center border-b border-gray-800/80 px-3 text-center text-h2 font-bold uppercase tracking-widest text-fdc-lime">
                    ตัวแก้มุมทิศ
                  </div>
                  <PrecisionCell index="7" label="มุมทิศถูกต้องจาก ยฐ." value={precisionRegistrationData?.dhd?.df ?? '—'} unit="(1 มิล)" sourceCell={precisionSourceRecord?.sourceCells?.dhdDf} />
                  <PrecisionCell
                    index="8"
                    label="ตัวแก้มุมทิศปืนคลาดศูนย์ (6)"
                    value={precisionWorksheet6}
                    unit="(1 มิล)"
                  />
                  <PrecisionCell index="9" label="มุมทิศกำหนด (7) ± (8)" value={precisionWorksheet9} unit="(1 มิล)" />
                  <PrecisionCell index="10" label="มุมทิศแผ่นเรขา" value={precisionRegistrationData?.shd?.df} unit="(1 มิล)" />
                  <PrecisionCell index="11" label="ตัวแก้มุมทิศทั้งสิ้น ((9) − (10))" value={precisionDiagramData?.lazyZ?.totalDeflectionLabel} unit="(1 มิล)" />
                  <PrecisionCell index="12" label="ตัวแก้มุมเยื้อง (ตรง สก)" value={precisionRegistrationData?.lazyZ?.driftAtAdjEl != null ? formatLateralCorrectionThai(precisionRegistrationData.lazyZ.driftAtAdjEl, 1) : '—'} unit="(1 มิล)" />
                  <PrecisionCell index="13" label="ตัวแก้มุมทิศประจำส่วนบรรจุ (11) − (12)" value={precisionDiagramData?.lazyZ?.gftDeflectionLabel} unit="(1 มิล)" />
                </div>
              </div>
            </div>

            <div className="flex min-w-0 flex-col border-l border-gray-800/80 pl-4">
              <div className="mb-0 text-xs font-bold uppercase tracking-widest text-fdc-lime">
                Lazy Z / Registration Corrections
              </div>
              <LazyZDiagram data={precisionDiagramData} />
              <div className="-mt-1 grid grid-cols-2 gap-2">
                <div className="text-center">
                  <div className="truncate text-input font-semibold text-fdc-muted">
                    ตัวแก้มุมทิศทั้งสิ้น
                  </div>
                  <div className="mt-1 truncate font-numeric text-4xl font-black text-fdc-yellow-text">
                    {precisionDiagramData?.lazyZ?.totalDeflectionLabel ?? '—'}
                  </div>
                </div>
                <div className="text-center">
                  <div className="truncate text-input font-semibold text-fdc-muted">
                    ตัวแก้มุมทิศประจำส่วนบรรจุ
                  </div>
                  <div className="mt-1 truncate font-numeric text-4xl font-black text-fdc-yellow-text">
                    {precisionDiagramData?.lazyZ?.gftDeflectionLabel ?? '—'}
                  </div>
                </div>
              </div>
              <div className="grid flex-1 grid-cols-2 items-center gap-3 pt-2">
                <div className="flex h-full items-center justify-center">
                  <div className="w-full max-w-[240px] space-y-0.5">
                    {[
                      ['RK', precisionDiagramData?.lazyZ?.rangeKLabel ?? '—'],
                      ['TK', precisionDiagramData?.lazyZ?.timeKLabel ?? '—'],
                      ['DK', precisionDiagramData?.lazyZ?.gftDeflectionLabel ?? '—'],
                    ].map(([label, value]) => (
                      <div key={label} className="grid grid-cols-[38px_minmax(0,1fr)] items-center border-t border-fdc-grid/60 py-0.5 text-center">
                        <div className="font-numeric text-detail font-black tracking-widest text-fdc-lime">{label}</div>
                        <div className="min-w-0 truncate font-numeric text-xs font-black text-fdc-yellow-text">{value}</div>
                      </div>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleSaveRegistrationCorrection}
                  disabled={savingRegistrationCorrection}
                  className="precision-registration-save self-center rounded border px-3 py-2 text-center text-value font-bold uppercase tracking-wider transition-colors"
                >
                  {savingRegistrationCorrection ? 'กำลังบันทึก...' : 'บันทึกตัวแก้'}
                </button>
              </div>
            </div>
          </section>
        </div>
      </Modal>
      </>
    );
  }

  const correctionSelectValue = selectedRegistrationCorrectionId.startsWith('met:')
    ? correctionMode
    : selectedRegistrationCorrectionId;

  return (
    <div className="computation-main-panel panel relative flex h-[90vh] w-full max-w-none flex-col overflow-hidden p-3">
      {isAdjustFireMission && !readOnly ? (
        <label
          className={`absolute right-3 top-3 z-10 inline-flex cursor-pointer items-center gap-2 rounded border px-2 py-1 text-[clamp(8px,0.62vw,11px)] font-bold uppercase tracking-wider transition-colors ${
            isPrecisionRegistration
              ? 'border-fdc-lime/70 bg-fdc-lime/10 text-fdc-yellow-text shadow-[0_0_16px_rgba(132,204,22,0.18)]'
              : 'border-gray-700 bg-fdc-black/70 text-fdc-muted hover:border-fdc-olive/70 hover:text-fdc-yellow-text'
          }`}
        >
          <input
            type="checkbox"
            className="h-3.5 w-3.5 accent-fdc-lime"
            checked={isPrecisionRegistration}
            onChange={(event) => setIsPrecisionRegistration(event.target.checked)}
          />
          <span>Precision Registration</span>
        </label>
      ) : null}

      <ComputationSection title="Mission / Setup" className="border-t-0 pt-0">
        <div className="grid grid-cols-[repeat(7,minmax(0,1fr))] gap-1">
          <ComputationCell tag="CFF" value={activeMissionLabel} accent />
          <ComputationCell tag="Mission" value={activeMission.cff?.warningOrder || '—'} mono={false} />
          <ComputationCell tag="Fire Unit" value={displayFiringUnitName} mono={false} />
          <ComputationCell
            tag="Angle"
            control={(
              <select className="computation-select" value={selectedCurve} onChange={(e) => setSelectedCurve(e.target.value)} disabled={readOnly}>
                {curvesAvailable.map((curve) => (
                  <option key={curve} value={curve}>
                    {curve === '1' ? 'มุมยิงใหญ่' : 'มุมยิงเล็ก'}
                  </option>
                ))}
              </select>
            )}
          />
          <ComputationCell
            tag="Charge"
            className={selectedTable ? 'fdc-charge-selected' : ''}
            control={(
              <select
                className={`computation-select ${!readOnly && !selectedTableKey ? 'computation-charge-required' : ''}`}
                value={selectedTableKey}
                onChange={(e) => setSelectedTableKey(e.target.value)}
                disabled={readOnly}
              >
                <option value="" disabled>SELECT CHG</option>
                {tableChoices.map((item) => (
                  <option key={item.key} value={item.key}>{formatChargeCanonicalLabel(item.charge, item.charge)}</option>
                ))}
              </select>
            )}
          />
          <ComputationCell
            tag="Shell"
            control={(
              <select className="computation-select" value={selectedShell} onChange={(e) => setSelectedShell(e.target.value)} disabled={readOnly}>
                {PROJECTILES.map((item) => (
                  <option key={item} value={item}>{formatProjectileLabel(item, { field: 'thai', includeEnglish: true })}</option>
                ))}
              </select>
            )}
          />
          <ComputationCell
            tag="Fuze"
            control={(
              <select className="computation-select" value={selectedFuze} onChange={(e) => setSelectedFuze(e.target.value)} disabled={readOnly}>
                {FUZE_TYPES.map((item) => (
                  <option key={item} value={item}>{formatFuzeLabel(item)}</option>
                ))}
              </select>
            )}
          />
        </div>
        {loadingTables && <div className="mt-1 text-detail text-fdc-muted">กำลังโหลด...</div>}
        <div className="mt-1 grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)_minmax(96px,0.8fr)] gap-1">
          <ComputationCell
            tag="Correction"
            control={(
              <select
                className={`computation-select ${selectedRegistrationCorrectionId ? 'computation-select-active' : ''}`}
                value={correctionSelectValue}
                onChange={(e) => {
                  setSelectedRegistrationCorrectionId(e.target.value);
                  setCorrectionLineOverride(null);
                }}
                disabled={readOnly}
              >
                <option value="">ไม่ใช้ตัวแก้</option>
                {matchingRegistrationCorrections.length > 0 && (
                  <optgroup label="Precision">
                    {matchingRegistrationCorrections.map((item) => (
                      <option key={item.id} value={item.id}>
                        {getCorrectionDisplayName(item, `ครั้งที่ ${item.data?.registration?.sequence ?? '—'} ${item.data?.registration?.dtg ?? '—'} | ${item.data?.source?.targetNumber || 'REG'} | ${item.charge || '-'}`)}
                      </option>
                    ))}
                  </optgroup>
                )}
                <optgroup label="Met Correction">
                  <option value={CORRECTION_MODE_MET_TO_TARGET}>Met To Target</option>
                  <option value={CORRECTION_MODE_MET_VE}>Met + VE</option>
                </optgroup>
              </select>
            )}
            highlight={Boolean(selectedRegistrationCorrectionId)}
          />
          <ComputationCell
            tag="Selected Correction"
            value={selectedRegistrationCorrectionLabel}
            mono={false}
            highlight={Boolean(selectedRegistrationCorrectionId)}
          />
          <div className="flex min-w-0 items-stretch">
            <button
              type="button"
              disabled={readOnly || !selectedRegistrationCorrection}
              onClick={() => setShowSavedRegistrationModal(true)}
              className={`w-full rounded-sm border px-2 py-1 text-center text-[clamp(9px,0.75vw,12px)] font-black uppercase tracking-wide transition-colors ${
                selectedRegistrationCorrection
                  ? 'border-fdc-lime/60 bg-fdc-lime/10 text-fdc-yellow-text hover:border-fdc-lime'
                  : 'border-gray-800 bg-fdc-black/40 text-fdc-muted/50'
              }`}
            >
              ดู Lazy Z
            </button>
          </div>
        </div>
      </ComputationSection>

      <ComputationSection title="" className="mt-2">
        <div className="mb-1 grid grid-cols-4 gap-1">
          <div className="flex min-h-[34px] items-center justify-center rounded-sm border border-fdc-grid/70 bg-fdc-black/35 px-2 text-center computation-row-heading font-bold uppercase text-fdc-lime">
            MVV / Nonstandard MV
          </div>
          <div className="inline-flex min-h-[34px] overflow-hidden rounded-sm border border-fdc-grid/70 bg-fdc-black/70">
            {[['off', false], ['on', true]].map(([label, value]) => (
              <button
                key={label}
                type="button"
                onClick={() => setUseUserMvvCorr(value)}
                disabled={readOnly}
                className={`flex-1 px-2 py-1 text-[clamp(8px,0.62vw,11px)] font-bold uppercase tracking-wide ${
                  useUserMvvCorr === value
                    ? 'bg-fdc-olive/25 text-fdc-yellow-text'
                    : 'text-fdc-muted'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="flex min-h-[34px] items-center justify-center rounded-sm border border-fdc-grid/70 bg-fdc-black/35 px-2 text-center computation-row-heading font-bold uppercase text-fdc-lime">
            Weight
          </div>
          <select className={`computation-select ${weightDeviation !== 0 ? 'computation-select-active' : ''}`} value={selectedWeight} onChange={(e) => setSelectedWeight(e.target.value)} disabled={readOnly}>
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <option key={n} value={String(n)}>
                {'□'.repeat(n)}{n === 2 ? ' (STD)' : ''}
              </option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-1">
          <div className="min-w-0">
            <div className="grid grid-cols-4 gap-1">
              <ComputationCell tag="MVV" value={batteryMvv == null ? null : `${batteryMvv >= 0 ? '+' : ''}${batteryMvv.toFixed(2)}`} source="m/s" accent={batteryMvv != null} />
              <ComputationCell tag="Col 10" value={mvvCol10AtChtRg == null ? null : formatSigned(mvvCol10AtChtRg, 0.1)} source="MVV−" highlight={usesMvvCol10} />
              <ComputationCell tag="Col 11" value={tableFRowAtChtRg?.col11_mv_increase == null ? null : formatSigned(tableFRowAtChtRg.col11_mv_increase, 0.1)} source="MVV+" highlight={usesMvvCol11} />
              <ComputationCell tag="MVV Corr" value={useUserMvvCorr && mvvRangeCorr != null ? `${mvvRangeCorr > 0 ? '+' : ''}${mvvRangeCorr} m` : '—'} highlight={useUserMvvCorr && mvvRangeCorr != null} />
            </div>
          </div>

          <div className="min-w-0">
            <div className="grid grid-cols-3 gap-1">
              <ComputationCell tag="Col 18" value={tableFRowAtChtRg?.col18_weight_decrease == null ? null : formatSigned(tableFRowAtChtRg.col18_weight_decrease, 0.1)} source="WT−" highlight={usesWeightCol18} />
              <ComputationCell tag="Col 19" value={tableFRowAtChtRg?.col19_weight_increase == null ? null : formatSigned(tableFRowAtChtRg.col19_weight_increase, 0.1)} source="WT+" highlight={usesWeightCol19} />
              <ComputationCell tag="WT Corr" value={weightRangeCorr == null ? null : `${weightRangeCorr > 0 ? '+' : ''}${weightRangeCorr} m`} highlight={weightRangeCorr != null} />
            </div>
          </div>
        </div>
        <div className="mt-1">
          <div className="computation-row-heading mb-1 truncate text-center font-bold uppercase text-fdc-lime">Chart Data</div>
          <div className="grid grid-cols-4 gap-1">
            <ComputationCell tag="CHT Range" value={displayExpressedChartRange == null ? null : `${displayExpressedChartRange} m`} accent />
            <ComputationCell tag="CHT DF" value={displayChartDeflection} accent />
            <ComputationCell tag="VI" value={displayVi} accent />
            <ComputationCell tag="20/R" value={displayTimeFuzeHobCorr == null ? null : formatFixed(displayTimeFuzeHobCorr, 0)} accent />
          </div>
        </div>
        <div className={`computation-formula-row mt-1 rounded-sm px-2 py-1 text-center font-numeric font-bold ${hasRangeCorrection ? 'computation-cell-glow text-fdc-yellow-text' : 'text-fdc-muted'}`}>
          ADJ RG = ({displayExpressedChartRange ?? '—'} + {useUserMvvCorr && mvvRangeCorr != null ? mvvRangeCorr : 0} + {weightRangeCorr ?? 0}
          {metTotalRangeCorr != null ? ` + MET ${formatSigned(metTotalRangeCorr, 1)}` : ''}
          {registrationRangeK != null ? ` = ${expressedRangeBeforeRegistration ?? '—'} × RK ${formatFixed(registrationRangeK, 3)}` : ''}) = {displayExpressedAdjustedRange ?? '—'}
        </div>
      </ComputationSection>

      {/* ── Section 3: Table Data ── */}
      <ComputationSection title="Table Reading" className="mt-2">
        <div className="grid grid-cols-2 gap-2">
          <ReadingLine title={displayIsM17AdjustFirePrimary ? 'Table F @ CHT RG' : 'Table F @ ADJ RG'} items={displayTableFReadings} />
          <ReadingLine title="Table G @ CHT RG" items={displayTableGReadings} />
        </div>
      </ComputationSection>

      {/* ── Section 4: DF / QE ── */}
      <ComputationSection title="Fire Data" className="mt-2">
        <div className={`grid ${displayCorrectionLine === 'totals' ? 'grid-cols-4' : 'grid-cols-5'} gap-1`}>
          <ComputationCell
            tag="ADJ TI"
            value={displayAdjustedFuzeSetting == null ? null : formatFixed(displayAdjustedFuzeSetting, 1)}
            source={metTotalFuzeCorr != null ? `MET FZ ${formatSigned(metTotalFuzeCorr, 0.1)}` : registrationTimeK == null ? (usesTimeFuze ? 'F:TI' : 'F:FS') : `TI@EL×TK ${formatFixed(registrationTimeK, 3)}`}
            highlight={usesTimeFuze || registrationTimeK != null || metTotalFuzeCorr != null}
          />
          <ComputationCell tag="CHT DF" value={displayChartDeflection} accent />
          {displayCorrectionLine === 'totals' ? (
            <ComputationCell
              tag="TOTAL CORRECTION"
              value={displayDirectionCorrectionToFire == null ? '—' : formatSigned(displayDirectionCorrectionToFire, 1)}
              source="TOT DR CORR"
              highlight={displayDirectionCorrectionToFire != null}
              textGlow={displayDirectionCorrectionToFire != null}
            />
          ) : (
            <>
              <ComputationCell tag="DRIFT" value={displayDrift == null ? null : roundTo(displayDrift, 1)} source={displayDirectionCorrectionInactive ? 'UNUSED' : 'F:DRIFT'} inactive={displayDirectionCorrectionInactive} />
              <ComputationCell
                tag="DK"
                value={displayDirectionCorrectionInactive ? null : activeDkDisplay}
                source={selectedMetCorrection ? 'MET RK/TK/DK' : selectedRegistrationCorrection ? 'REG RK/TK/DK' : ''}
                textGlow={activeDkMils != null}
                inactive={displayDirectionCorrectionInactive}
              />
            </>
          )}
          <ComputationCell tag="DF" value={displayDeflectionToFire} highlight accent />
        </div>
        <div className="mt-1 grid grid-cols-[repeat(7,minmax(0,1fr))] gap-1">
          <ComputationCell tag="VI" value={displayVi} />
          <ComputationCell tag="∠SI" value={displayAngleSi == null ? null : formatFixed(displayAngleSi, 1)} inactive={displaySiteInactive} />
          <ComputationCell tag={displayCsfLabel} value={displayCsf == null ? null : formatSigned(displayCsf, 0.001)} textGlow={!displaySiteInactive} source={displaySiteInactive ? 'UNUSED' : displayCsfLabel === 'CSF+' ? 'G:CSF+' : 'G:CSF-'} inactive={displaySiteInactive} />
          <ComputationCell tag="CAS" value={displayCas == null ? null : formatFixed(displayCas, 1)} inactive={displaySiteInactive} />
          <ComputationCell tag="SI" value={displayTotalSite == null ? null : roundTo(displayTotalSite, 1)} accent inactive={displaySiteInactive} />
          <ComputationCell tag="EL" value={displayElevation == null ? null : roundTo(displayElevation, 1)} source="F:EL" accent />
          <ComputationCell tag="QE" value={displayQe == null ? null : roundTo(displayQe, 1)} highlight accent />
        </div>
        <div className="hidden">
          <ValueField label="VI" value={vi} mono fieldId="vi" activeEquation={activeEquation} />
          <ValueField
            label="∠SI"
            value={angleSi == null ? null : formatFixed(angleSi, 1)}
            mono
            fieldId="angleSi"
            activeEquation={activeEquation}
            onActivate={() => setActiveEquation({ targetId: 'angleSi', sourceIds: ['vi'] })}
            onDeactivate={() => setActiveEquation(null)}
            formula={[
              '∠SI = (VI / RG_thousands) × 1.0186',
              vi == null || chartRange == null
                ? ''
                : `${vi} / ${(expressRange10m(chartRange) / 1000).toFixed(3)} × 1.0186 = ${formatFixed(angleSi, 1)}`,
            ]}
          />
          <ValueField label={selectedCsfLabel} value={csf == null ? null : formatSigned(csf, 0.001)} mono fieldId="csf" activeEquation={activeEquation} />
          <ValueField
            label="CAS"
            value={cas == null ? null : formatFixed(cas, 1)}
            mono
            fieldId="cas"
            activeEquation={activeEquation}
            onActivate={() => setActiveEquation({ targetId: 'cas', sourceIds: ['angleSi', 'csf'] })}
            onDeactivate={() => setActiveEquation(null)}
            formula={[
              'CAS = |∠SI| × CSF',
              angleSi == null || csf == null
                ? ''
                : `|${formatFixed(angleSi, 1)}| × ${formatSigned(csf, 0.001)} = ${formatFixed(cas, 1)}`,
            ]}
          />
          <ValueField
            label="SI"
            value={site == null ? null : roundTo(site, 1)}
            mono
            accent
            fieldId="site"
            activeEquation={activeEquation}
            onActivate={() => setActiveEquation({ targetId: 'site', sourceIds: ['angleSi', 'cas'] })}
            onDeactivate={() => setActiveEquation(null)}
            formula={[
              'SI = ∠SI + CAS',
              angleSi == null || cas == null
                ? ''
                : `${formatFixed(angleSi, 1)} + ${formatFixed(cas, 1)} = ${formatFixed(siteRaw, 1)}`,
            ]}
          />
          <ValueField label="EL" value={elevation == null ? null : roundTo(elevation, 1)} mono accent fieldId="elevation" activeEquation={activeEquation} />
          <ValueField
            label="QE"
            value={qe == null ? null : roundTo(qe, 1)}
            mono
            accent
            fieldId="qe"
            activeEquation={activeEquation}
            onActivate={() => setActiveEquation({ targetId: 'qe', sourceIds: ['elevation', 'site'] })}
            onDeactivate={() => setActiveEquation(null)}
            formula={[
              'QE = EL + SI',
              elevation == null || site == null
                ? ''
                : `${roundTo(elevation, 1)} + ${roundTo(site, 1)} = ${roundTo(qe, 1)}`,
            ]}
          />
        </div>
      </ComputationSection>

      {!readOnly && (
        <ComputationSection title="Action" className="mt-2 pb-0">
          <div className="flex gap-2">
            <button
              className="btn-secondary flex-1 border-fdc-olive/70 bg-fdc-olive/10 py-2 text-[clamp(10px,0.82vw,13px)] font-bold text-fdc-yellow-text hover:border-fdc-lime/70 hover:bg-fdc-lime/10"
              type="button"
              onClick={() => setShowWorksheetModal(true)}
            >
              Worksheet
            </button>
            <button
              className="btn-secondary flex-1 border-fdc-yellow-border bg-fdc-yellow-accent py-2 text-[clamp(10px,0.82vw,13px)] font-bold text-fdc-on-yellow hover:border-fdc-yellow-border hover:bg-fdc-yellow-accent-hover"
              type="button"
              onClick={handleOpenInitialFireOrder}
              disabled={saving}
            >
              {saving ? 'กำลังบันทึก...' : 'ออกคำสั่งยิงเริ่มแรก'}
            </button>
            <button
              className="btn-primary flex-1 py-2 text-[clamp(10px,0.82vw,13px)] font-bold"
              type="button"
              onClick={handleOpenRecordOfFire}
              disabled={saving}
            >
              {saving ? 'กำลังบันทึก...' : 'ผลการยิง / Record of Fire'}
            </button>
          </div>
        </ComputationSection>
      )}

      <Modal
        open={showWorksheetModal}
        onClose={() => setShowWorksheetModal(false)}
        title="Worksheet"
        panelClassName="worksheet-modal h-[95vh] w-[96vw] max-w-none overflow-hidden"
        panelStyle={{ height: '95vh', maxHeight: '95vh', width: '96vw', maxWidth: '96vw' }}
      >
        <div className="worksheet-screen">
          {worksheetTooltip && (
            <div
              style={{
                position: 'fixed',
                left: worksheetTooltip.x + 14,
                top: worksheetTooltip.y - 12,
                zIndex: 9999,
                background: '#111a11',
                border: '1px solid rgba(122,154,58,0.55)',
                color: '#c8d8a8',
                fontSize: 'var(--font-size-detail)',
                fontFamily: 'var(--font-family-numeric)',
                padding: '5px 10px',
                borderRadius: '4px',
                maxWidth: '340px',
                whiteSpace: 'pre-wrap',
                pointerEvents: 'none',
                boxShadow: '0 4px 16px rgba(0,0,0,0.6)',
                lineHeight: 1.5,
              }}
            >
              {worksheetTooltip.text}
            </div>
          )}
          <div
            className={`worksheet-grid ${showWorksheetCellNumbers ? '' : 'worksheet-cell-numbers-hidden'}`.trim()}
            aria-label="Blank firing worksheet layout"
          >
            {numberedWorksheetCells.map(({ row, col, label, className, cellNumber }) => (
              worksheetGridCell({ row, col, label, className, cellNumber })
            ))}
            {renderWorksheetRecordRows()}
            {numberedWorksheetFooterCells.map(({ row, col, label, className, cellNumber }) => (
              worksheetGridCell({ row, col, label, className, cellNumber })
            ))}
          </div>
        </div>
      </Modal>

      <Modal
        open={showFiringSheetPicker}
        onClose={() => setShowFiringSheetPicker(false)}
        title={`Firing Sheet — ${activeMissionLabel}`}
        panelClassName="w-[420px] max-w-[95vw]"
        panelStyle={{ maxHeight: '70vh' }}
      >
        <div className="flex flex-col overflow-hidden">
          {firingSheets.length > 0 && (
            <div className="overflow-y-auto" style={{ maxHeight: '45vh' }}>
              <div className="px-4 py-2 text-label font-bold tracking-widest text-fdc-muted uppercase border-b border-fdc-grid/30">
                Firing Sheet ที่มีอยู่
              </div>
              {firingSheets.map(sheet => (
                <div key={sheet.id} className="flex items-center gap-2 px-4 py-2 border-b border-fdc-grid/20 hover:bg-fdc-panel/40">
                  <div className="flex-1 min-w-0">
                    <div className="text-detail font-bold font-numeric text-fdc-yellow-text truncate">{sheet.name}</div>
                    <div className="text-micro text-fdc-muted">
                      {sheet.dtg || formatFdcDtg(sheet.createdAt)}
                    </div>
                  </div>
                  <button
                    className="btn-secondary flex-shrink-0 px-3 py-1 text-label font-bold text-fdc-lime border-fdc-lime/50 hover:bg-fdc-lime/10"
                    onClick={() => {
                      setShowFiringSheetPicker(false);
                      setFireOrderTargetSheetId(null);
                      onOpenFiringSheet?.(sheet.id);
                    }}
                  >
                    เปิด
                  </button>
                </div>
              ))}
            </div>
          )}
          <div className={`px-4 py-4 ${firingSheets.length > 0 ? 'border-t border-fdc-grid/30' : ''}`}>
            {firingSheets.length === 0 && (
              <p className="text-label text-fdc-muted mb-3 text-center">ยังไม่มี Firing Sheet สำหรับ CFF นี้</p>
            )}
            <button
              className="btn-secondary w-full py-2.5 text-detail font-bold text-fdc-on-yellow border-fdc-yellow-border bg-fdc-yellow-accent hover:bg-fdc-yellow-accent-hover hover:border-fdc-yellow-border"
              disabled={!selectedTableKey || !selectedTable?.charge}
              title={!selectedTableKey || !selectedTable?.charge ? 'เลือก CHG ก่อนออก Fire Order' : undefined}
              onClick={() => {
                if (!selectedTableKey || !selectedTable?.charge) {
                  toast.error('เลือก CHG ก่อนออก Fire Order');
                  return;
                }
                setFireOrderTargetSheetId(null);
                setShowFiringSheetPicker(false);
                setShowFireOrderModal(true);
              }}
            >
              + สร้าง Firing Sheet ใหม่
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        open={showFireOrderModal}
        onClose={() => {
          setShowFireOrderModal(false);
          setFireOrderTargetSheetId(null);
        }}
        title={`ออกคำสั่งยิงเริ่มแรก — ${activeMissionLabel}`}
        panelClassName="w-[680px] max-w-[95vw]"
        panelStyle={{ maxHeight: '88vh' }}
      >
        <FireOrderPanel
          firingUnitOverride={firingUnit}
          setupDefaults={{
            shell: selectedShell,
            fuze: selectedFuze,
            charge: selectedTable?.charge || '',
          }}
          computationSnapshot={{
            missionId: activeMission?.id || null,
            capturedAt: new Date().toISOString(),
            correctionLabel: selectedRegistrationCorrectionLabel || 'ไม่ใช้',
            activeCorrectionPolicy,
            correction: selectedRegistrationCorrection ? {
              type: 'registration',
              id: selectedRegistrationCorrection.id,
              rk: selectedRegistrationCorrection.data?.factors?.rk ?? null,
              tk: selectedRegistrationCorrection.data?.factors?.tk ?? null,
              dk: selectedRegistrationCorrection.data?.factors?.dk ?? null,
            } : selectedMetCorrection ? {
              type: correctionMode,
              id: selectedMetCorrection.id,
              selectedLine: activeCorrectionPolicy.selectedLine,
              totRangeCorr: formatMetCorrectionValue(selectedMetTotals?.totRangeCorr),
              totDfCorr: formatMetCorrectionValue(selectedMetTotals?.totDfCorr),
              totFuzeCorr: formatMetCorrectionValue(selectedMetTotals?.totFuzeCorr),
            } : null,
            controls: {
              selectedFiringUnitId: firingUnit?.id || activeMission?.cff?.firingUnit?.id || null,
              selectedTableKey,
              charge: selectedTable?.charge || null,
              weaponType: selectedTable?.weaponType || null,
              curve: selectedCurve,
              shell: selectedShell,
              fuze: selectedFuze,
              correctionId: selectedRegistrationCorrectionId || '',
              correctionMode,
              correctionLineOverride: null,
              adjustFireMethod: activeAdjustFireMethod,
            },
            values: {
              chartRange,
              expressedChartRange,
              totalAdjustedRange,
              expressedAdjustedRange,
              recordOfFireUsesChartRangeOnly,
              chartDeflection,
              deflectionToFire,
              adjustedFuzeSetting,
              qe,
              elevation,
              site: siteInactive ? null : site,
              totalSite: siteInactive ? null : site,
              directionCorrectionInactive,
              siteInactive,
              isM17AdjustFirePrimary,
              vi,
              angleSi: siteInactive ? null : angleSi,
              drift: directionCorrectionInactive ? null : drift,
            },
          }}
          onSuccess={async (issuedFireOrder) => {
            setShowFireOrderModal(false);
            if (fireOrderTargetSheetId) {
              onOpenFiringSheet?.(fireOrderTargetSheetId);
              setFireOrderTargetSheetId(null);
              return;
            }
            await handleCreateFiringSheet(issuedFireOrder);
          }}
        />
      </Modal>

      <Modal
        open={showRoundsModal}
        onClose={() => {
          setShowRoundsModal(false);
        }}
        title={`RECORD OF FIRE — ${activeMissionLabel}`}
        panelClassName="record-fire-readable w-[92vw] max-w-none"
        panelStyle={{ maxHeight: '80vh' }}
        headerContent={(
          <div className="flex items-center justify-between gap-3">
            <span className="record-fire-title text-sm font-bold tracking-widest uppercase text-fdc-lime">
              RECORD OF FIRE — {activeMissionLabel}
            </span>
            {precisionRegistrationEnabled ? (
              <button
                type="button"
                className="record-fire-action rounded border border-fdc-lime/60 bg-fdc-lime/10 px-3 py-1.5 text-xs font-bold tracking-wider uppercase text-fdc-yellow-text transition-colors hover:border-fdc-lime hover:bg-fdc-lime/15"
                onClick={openPrecisionRegistration}
              >
                Lazy Z / ตัวแก้
              </button>
            ) : null}
          </div>
        )}
      >
        {/* ─── Section 1: Initial Fire Data ─── */}
        <div className="mb-6">
          <div className="record-fire-section-title mb-3 text-xs font-bold uppercase tracking-widest text-fdc-lime">
            Fire Data เริ่มแรก / Initial Fire Data
          </div>

          <div className="rounded border border-fdc-olive/20 bg-fdc-black/60 px-4 py-4">
            <div className="overflow-x-auto">
              <div className="flex min-w-max justify-center gap-x-8 px-4 py-2">
                {[
                  ['CFF', activeMissionLabel],
                  ['Mission', activeMission.cff?.warningOrder || '—'],
                  ['Observer', observer ? `${observer.callSign || observer.name || '—'}` : '—'],
                  ['Fire Unit', formatFiringUnitName(firingUnit, '—')],
                  ['CHT RG', activeMission.computedData?.chartData?.chartRange != null ? `${expressRange10m(activeMission.computedData.chartData.chartRange)} m` : null],
                  ...(!recordOfFireUsesChartRangeOnly ? [['ADJ RG', totalAdjustedRange != null ? `${expressRange10m(totalAdjustedRange)} m` : null]] : []),
                  ['CHT DF', chartDeflection],
                  ['DRIFT', displayDirectionCorrectionInactive || drift == null ? null : formatFixed(drift, 1)],
                  ['DF', deflectionToFire],
                  ['20/R', hobCorrBase != null ? formatFixed(hobCorrBase, 0) : null],
                  ['SI', displaySiteInactive || site == null ? null : formatFixed(site, 1)],
                  ['ELEV', elevation != null ? formatFixed(elevation, 1) : null],
                  ['QE', qe != null ? formatFixed(qe, 1) : null],
                ].map(([tag, val]) => (
                  <div key={tag} className="flex flex-col items-center px-3 py-1 text-center">
                    <span className="record-fire-summary-label text-xs font-bold uppercase tracking-wider text-fdc-muted">{tag}</span>
                    <span className="record-fire-summary-value mt-2 whitespace-nowrap font-numeric text-xl font-bold text-fdc-yellow-text">{val ?? '—'}</span>
                  </div>
                ))}
              </div>
            </div>
            {!activeMission.computedData ? (
              <div className="mt-2 text-xs italic text-fdc-muted">
                ยังไม่ได้บันทึก Mission Setup — ไปที่แถบ Mission Setup แล้วกดบันทึกก่อน
              </div>
            ) : null}
          </div>
        </div>

        {/* ─── Section 2: ผลการยิง + OTL ─── */}
        <div>
          <div className="mb-3 flex items-center justify-between">
            <div className="record-fire-section-title text-xs font-bold uppercase tracking-widest text-fdc-lime">
              ผลการยิง / Round Track
            </div>
          </div>

          {roundComputations.length ? (
            <div className="overflow-x-auto">
              <table className="record-fire-table w-full min-w-[1100px] border-collapse text-sm">
                <colgroup>
                  <col className="w-[3.5%]" />
                  <col className="w-[10%]" />
                  <col className="w-[6%]" />
                  <col className="w-[6%]" />
                  <col className="w-[6%]" />
                  <col className="w-[5.5%]" />
                  {!recordOfFireUsesChartRangeOnly ? <col className="w-[5.5%]" /> : null}
                  <col className="w-[5.5%]" />
                  <col className="w-[5.5%]" />
                  <col className="w-[5.5%]" />
                  <col className="w-[5.5%]" />
                  <col className="w-[5.5%]" />
                  <col className="w-[5.5%]" />
                  <col className="w-[5.5%]" />
                  <col className="w-[5.5%]" />
                  <col className="w-[5.5%]" />
                </colgroup>
                <thead>
                  <tr className="border-b border-gray-700 text-center text-xs font-bold uppercase tracking-wider">
                    <th className="px-2 py-2 text-fdc-muted" rowSpan={2}>#</th>
                    <th className="px-2 py-2 text-left text-fdc-muted" rowSpan={2}>ประเภท<br/>กระสุน</th>
                    <th className="border-l border-gray-700 px-2 py-2 text-fdc-muted" colSpan={3}>ผลการแก้</th>
                    <th className="border-l border-gray-700 px-2 py-2 text-blue-400/80" colSpan={recordOfFireUsesChartRangeOnly ? 10 : 11}>คำนวณจากปืน</th>
                  </tr>
                  <tr className="border-b border-gray-800 text-xs font-bold uppercase tracking-wider text-fdc-muted">
                    <th className="border-l border-gray-700 px-2 py-2">แก้ทิศ</th>
                    <th className="px-2 py-2">แก้ระยะ</th>
                    <th className="px-2 py-2">สูงกระสุน</th>
                    <th className="border-l border-gray-700 px-2 py-2">CHT RG</th>
                    {!recordOfFireUsesChartRangeOnly ? <th className="px-2 py-2 text-fdc-yellow-text">ADJ RG</th> : null}
                    <th className="px-2 py-2">FS Corr</th>
                    <th className="px-2 py-2">TI</th>
                    <th className="px-2 py-2">DRIFT</th>
                    <th className="px-2 py-2">CHT DF</th>
                    <th className="px-2 py-2">DF</th>
                    <th className="px-2 py-2">20/R</th>
                    <th className="px-2 py-2">SI</th>
                    <th className="px-2 py-2">ELEV</th>
                    <th className="px-2 py-2">QE</th>
                  </tr>
                </thead>
                <tbody>
                  {roundComputations.map((entry = {}, index) => {
                    const { round, newChartRange, newAdjRange, newChtDf, newDrift, newEl, newQe, newDf, newFsCorr, newFsToFire, hobCorr, isTimeRound } = entry;
                    const storedCorrections = round?.corrections || {};
                    const corrections = getFiringSheetEffectiveCorrections(round || {});
                    const isEOMRecord = corrections.fireType === 'จบภารกิจ';
                    const isNoFireRecord = corrections.noFire === true;
                    const recordEvidenceResult = getFiringSheetRecordEvidenceResult(round || {});
                    const displayCorrections = corrections;
                    const ammo = getFiringSheetEffectiveAmmo(round || {});
                    const roundLabel = isEOMRecord
                      ? 'EOM'
                      : isNoFireRecord
                        ? corrections.sourceShotNumber || '—'
                        : ammo.roundLabel || corrections.roundLabel || round?.roundSeq;
                    const rowUsesTimeFuze = isTimeRound || isTimeFuzeType(ammo.fuze || recordOfFireFallbackFuze);

                    const dfBreakdown = newChtDf != null && newDrift != null
                      ? `${newChtDf}+${roundTo(newDrift, 1)}`
                      : null;

                    return (
                      <tr
                        key={round?.id || `round-computation-${index}`}
                        className={`border-b border-fdc-grid/80 text-center align-middle transition-colors hover:bg-white/[0.02] ${isEOMRecord ? 'bg-red-950/20' : isNoFireRecord ? 'bg-fdc-yellow-accent' : ''}`}
                      >
                        <td className="px-2 py-3">
                          <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-fdc-olive text-xs font-bold text-fdc-yellow-text">
                            {roundLabel}
                          </span>
                        </td>
                        <td className="px-2 py-3 text-left">
                          <div className="text-sm font-semibold text-fdc-yellow-text">
                            {recordEvidenceResult ? 'บันทึกหลักฐานกะกำหนด จภ.' : corrections.fireType || '—'}
                          </div>
                          {recordEvidenceResult ? (
                            <div className="text-xs font-bold text-red-200">
                              หลักฐานนัด {recordEvidenceResult.sourceShotNumber || storedCorrections.sourceShotNumber || '—'} · ไม่นับนัด · {ammo.shell || '—'}/{ammo.fuze || '—'}
                            </div>
                          ) : isNoFireRecord ? (
                            <div className="text-xs font-bold text-fdc-yellow-text">
                              ไม่ยิง · ไม่จำหน่ายกระสุน · {ammo.shell || '—'}/{ammo.fuze || '—'}
                            </div>
                          ) : (
                            <div className="text-xs font-numeric text-fdc-muted">{ammo.shell || '—'}/{ammo.fuze || '—'}</div>
                          )}
                        </td>
                        <td className="border-l border-gray-800 px-2 py-3 font-numeric text-base font-bold text-fdc-yellow-text">
                          {formatWorksheetCorrectionValue(displayCorrections.correctionDeflection)}
                        </td>
                        <td className="px-2 py-3 font-numeric text-base font-bold text-fdc-yellow-text">
                          {formatCorrectionRange(displayCorrections.correctionRangeSide, displayCorrections.correctionRange)}
                        </td>
                        <td className="px-2 py-3 font-numeric text-base font-bold text-fdc-yellow-text">
                          {formatWorksheetCorrectionValue(displayCorrections.correctionBurst)}
                        </td>
                        <td className="border-l border-gray-800 px-2 py-3 font-numeric text-base text-blue-300/80">
                          {newChartRange != null ? `${expressRange10m(newChartRange)} m` : '—'}
                        </td>
                        {!recordOfFireUsesChartRangeOnly ? (
                          <td className="px-2 py-3 font-numeric text-base font-bold text-fdc-yellow-text">
                            {newAdjRange != null ? `${expressRange10m(newAdjRange)} m` : '—'}
                          </td>
                        ) : null}
                        <td className="px-2 py-3 font-numeric text-base text-fdc-yellow-text">
                          {newFsCorr != null ? formatFixed(newFsCorr, 1) : '—'}
                        </td>
                        <td className="px-2 py-3 font-numeric text-base text-fdc-yellow-text">
                          {rowUsesTimeFuze && newFsToFire != null ? formatFixed(newFsToFire, 1) : '—'}
                        </td>
                        <td className="px-2 py-3 font-numeric text-base text-blue-300/80">
                          {newDrift != null ? formatFixed(newDrift, 1) : '—'}
                        </td>
                        <td className="px-2 py-3 font-numeric text-base text-blue-300/80">
                          {newChtDf ?? '—'}
                        </td>
                        <td className="px-2 py-3">
                          <div className="font-numeric text-base font-bold text-blue-200">{newDf ?? '—'}</div>
                          {dfBreakdown && (
                            <div className="text-xs font-numeric text-gray-600">{dfBreakdown}</div>
                          )}
                        </td>
                        <td className="px-2 py-3 font-numeric text-base text-blue-300/80">
                          {rowUsesTimeFuze && hobCorr != null ? formatFixed(hobCorr, 0) : '—'}
                        </td>
                        <td className="px-2 py-3 font-numeric text-base text-blue-300/80">
                          {initialSite != null ? formatFixed(initialSite, 1) : '—'}
                        </td>
                        <td className="px-2 py-3 font-numeric text-base text-blue-300/80">
                          {newEl ?? '—'}
                        </td>
                        <td className="px-2 py-3 font-numeric text-base font-bold text-blue-200">
                          {newQe ?? '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="rounded border border-gray-800 bg-fdc-black/50 px-3 py-8 text-center text-sm text-fdc-muted">
              ยังไม่มีผลการยิงที่บันทึกไว้
            </div>
          )}
        </div>
      </Modal>

      <Modal
        open={showPrecisionModal}
        onClose={() => {
          setShowPrecisionModal(false);
        }}
        title={`PRECISION REGISTRATION — ${activeMissionLabel}`}
        panelClassName="precision-registration-modal-panel w-[92vw] max-w-none"
        panelStyle={{ maxHeight: '84vh', overflow: 'hidden' }}
        accessible
      >
        <div className="space-y-4">
          <section className="border-b border-gray-800/80 pb-3">
            <div className="text-xs font-bold uppercase tracking-widest text-fdc-lime">
              Precision Registration Inputs
            </div>
            <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3 sm:grid-cols-4 xl:grid-cols-9">
              {[
                ['CHT RG', precisionRegistrationData?.shd?.range, 87],
                ['CHT DF', precisionRegistrationData?.shd?.df, 89],
                ['DHD DF', precisionRegistrationData?.dhd?.df ?? '—', precisionSourceRecord?.sourceCells?.dhdDf],
                ['DHD ELEV', precisionRegistrationData?.dhd?.el ?? '—', precisionSourceRecord?.sourceCells?.dhdElevation],
                ['ADJ QE', precisionRegistrationData?.dhd?.adjQe ?? '—', precisionSourceRecord?.sourceCells?.adjustedQe],
                ['CAS', precisionSiteData.cas == null ? '—' : formatFixed(precisionSiteData.cas, 1)],
                ['RG @ ELEV', precisionDiagramData?.lazyZ?.rangeAtAdjEl != null ? expressRange10m(precisionDiagramData.lazyZ.rangeAtAdjEl) : '—', precisionSourceRecord?.sourceCells?.rangeAtElevation],
                ['DHD TI', precisionDiagramData?.dhd?.ti != null ? formatFixed(precisionDiagramData.dhd.ti, 1) : '—', precisionSourceRecord?.sourceCells?.dhdTi ?? precisionSourceRecord?.sourceCells?.tiAtElevation],
                ['TI @ ELEV', precisionDiagramData?.lazyZ?.tiAtAdjEl != null ? formatFixed(precisionDiagramData.lazyZ.tiAtAdjEl, 1) : '—', precisionRegistrationData?.sourceReferences?.tiAtElevation],
              ].map(([label, value, sourceCell]) => (
                <div key={label} className="flex min-w-0 flex-col items-center justify-center text-center">
                  <div className="w-full truncate text-xs font-bold uppercase tracking-wider text-fdc-muted">{label}</div>
                  <div className="mt-1 w-full truncate font-numeric text-lg font-bold text-fdc-yellow-text">{value ?? '—'}</div>
                  <div className="mt-1 h-4"><SourceCellBadge cell={sourceCell} /></div>
                </div>
              ))}
            </div>
          </section>

          <section className="grid gap-4 xl:grid-cols-[1.45fr_1fr]">
            <div className="min-w-0 overflow-hidden">
              <div className="border-b border-gray-800/80 py-3 text-center text-h2 font-bold tracking-widest text-fdc-lime">
                แผ่นคำนวณตัวแก้จากการยิงหาหลักฐาน
              </div>
              <div className="grid grid-cols-2">
                <div className="border-r border-gray-800/80">
                  <div className="flex h-[46px] items-center justify-center border-b border-gray-800/80 px-3 text-center text-h2 font-bold uppercase tracking-widest text-fdc-lime">
                    ระยะเที่ยงได้
                  </div>
                  <PrecisionCell index="1" label="ระยะแผ่นเรขา" value={precisionRegistrationData?.shd?.range} unit="(10 ม.)" />
                  <div className="flex h-[56px] items-center justify-between gap-2 border-b border-fdc-grid/80 px-3 py-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="shrink-0 text-h2 font-bold text-gray-500">(2)</span>
                      <span className="min-w-0 truncate whitespace-nowrap text-input font-semibold leading-none text-fdc-muted">ป.อยู่ หน้า/หลัง ศก.ร้อย</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <div className="inline-flex overflow-hidden rounded border border-gray-700 bg-fdc-black/70">
                        {['หน้า', 'หลัง'].map((option) => (
                          <button
                            key={option}
                            type="button"
                            onClick={() => setPrecisionRangeSide(option)}
                            aria-pressed={precisionRangeSide === option}
                            className={`precision-registration-segment-option px-2.5 py-1 text-input font-bold leading-none ${
                              precisionRangeSide === option
                                ? 'is-active'
                                : 'is-inactive'
                            }`}
                          >
                            {option}
                          </button>
                        ))}
                      </div>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={precisionRangeValue}
                        onChange={(event) => setPrecisionRangeValue(event.target.value.replace(/[^\d.-]/g, ''))}
                        className="w-16 border-b border-gray-600 bg-transparent px-1.5 py-1 text-center font-numeric text-h2 font-bold leading-none text-fdc-yellow-text outline-none"
                        placeholder="—"
                      />
                      <span className="whitespace-nowrap text-input leading-none text-gray-500">(10 ม.)</span>
                    </div>
                  </div>
                  <PrecisionCell index="3" label="ระยะที่ยิงได้ ((1) ± (2))" value={precisionWorksheetRange3} unit="(10 ม.)" />
                  <div className="flex h-[56px] items-center justify-center border-b border-gray-800/80 px-3 text-center text-input font-bold uppercase tracking-widest text-fdc-lime">
                    ตัวแก้มุมทิศ ป.คลาดศูนย์
                  </div>
                  <div className="flex h-[56px] items-center justify-between gap-2 border-b border-fdc-grid/80 px-3 py-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="shrink-0 text-h2 font-bold text-gray-500">(4)</span>
                      <span className="min-w-0 truncate whitespace-nowrap text-input font-semibold leading-none text-fdc-muted">ป.อยู่ ซ้าย/ขวา ศก.ร้อย</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <div className="inline-flex overflow-hidden rounded border border-gray-700 bg-fdc-black/70">
                        {['ซ้าย', 'ขวา'].map((option) => (
                          <button
                            key={option}
                            type="button"
                            onClick={() => setPrecisionDeflectionSide(option)}
                            aria-pressed={precisionDeflectionSide === option}
                            className={`precision-registration-segment-option px-2.5 py-1 text-input font-bold leading-none ${
                              precisionDeflectionSide === option
                                ? 'is-active'
                                : 'is-inactive'
                            }`}
                          >
                            {option}
                          </button>
                        ))}
                      </div>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={precisionDeflectionValue}
                        onChange={(event) => setPrecisionDeflectionValue(event.target.value.replace(/[^\d.-]/g, ''))}
                        className="w-16 border-b border-gray-600 bg-transparent px-1.5 py-1 text-center font-numeric text-h2 font-bold leading-none text-fdc-yellow-text outline-none"
                        placeholder="—"
                      />
                      <span className="whitespace-nowrap text-input leading-none text-gray-500">(5 ม.)</span>
                    </div>
                  </div>
                  <PrecisionCell index="5" label="ระยะที่ยิงได้ (3)" value={precisionWorksheetRange3} unit="(10 ม.)" />
                  <PrecisionCell
                    index="6"
                    label="ตัวแก้มุมทิศปืนคลาดศูนย์ (4) ÷ (5) × 1.0186"
                    value={precisionWorksheet6}
                    unit="(1 มิล)"
                  />
                </div>

                <div>
                  <div className="flex h-[46px] items-center justify-center border-b border-gray-800/80 px-3 text-center text-h2 font-bold uppercase tracking-widest text-fdc-lime">
                    ตัวแก้มุมทิศ
                  </div>
                  <PrecisionCell index="7" label="มุมทิศถูกต้องจาก ยฐ." value={precisionRegistrationData?.dhd?.df ?? '—'} unit="(1 มิล)" sourceCell={precisionSourceRecord?.sourceCells?.dhdDf} />
                  <PrecisionCell
                    index="8"
                    label="ตัวแก้มุมทิศปืนคลาดศูนย์ (6)"
                    value={precisionWorksheet6}
                    unit="(1 มิล)"
                  />
                  <PrecisionCell index="9" label="มุมทิศกำหนด (7) ± (8)" value={precisionWorksheet9} unit="(1 มิล)" />
                  <PrecisionCell index="10" label="มุมทิศแผ่นเรขา" value={precisionRegistrationData?.shd?.df} unit="(1 มิล)" />
                  <PrecisionCell index="11" label="ตัวแก้มุมทิศทั้งสิ้น ((9) − (10))" value={precisionDiagramData?.lazyZ?.totalDeflectionLabel} unit="(1 มิล)" />
                  <PrecisionCell
                    index="12"
                    label="ตัวแก้มุมเยื้อง (ตรง สก)"
                    value={precisionRegistrationData?.lazyZ?.driftAtAdjEl != null ? formatLateralCorrectionThai(precisionRegistrationData.lazyZ.driftAtAdjEl, 1) : '—'}
                    unit="(1 มิล)"
                  />
                  <PrecisionCell index="13" label="ตัวแก้มุมทิศประจำส่วนบรรจุ (11) − (12)" value={precisionDiagramData?.lazyZ?.gftDeflectionLabel} unit="(1 มิล)" />
                </div>
              </div>
            </div>

            <div className="flex min-w-0 flex-col border-l border-gray-800/80 pl-4">
              <div className="mb-0 text-xs font-bold uppercase tracking-widest text-fdc-lime">
                Lazy Z / Registration Corrections
              </div>
              <LazyZDiagram data={precisionDiagramData} />
              <div className="-mt-1 grid grid-cols-2 gap-2">
                <div className="text-center">
                  <div className="truncate text-input font-semibold text-fdc-muted">
                    ตัวแก้มุมทิศทั้งสิ้น
                  </div>
                  <div className="mt-1 truncate font-numeric text-4xl font-black text-fdc-yellow-text">
                    {precisionDiagramData?.lazyZ?.totalDeflectionLabel ?? '—'}
                  </div>
                </div>
                <div className="text-center">
                  <div className="truncate text-input font-semibold text-fdc-muted">
                    ตัวแก้มุมทิศประจำส่วนบรรจุ
                  </div>
                  <div className="mt-1 truncate font-numeric text-4xl font-black text-fdc-yellow-text">
                    {precisionDiagramData?.lazyZ?.gftDeflectionLabel ?? '—'}
                  </div>
                </div>
              </div>
              <div className="grid flex-1 grid-cols-2 items-center gap-3 pt-2">
                <div className="flex h-full items-center justify-center">
                  <div className="w-full max-w-[240px] space-y-0.5">
                  {[
                    ['RK', precisionDiagramData?.lazyZ?.rangeKLabel ?? '—'],
                    ['TK', precisionDiagramData?.lazyZ?.timeKLabel ?? '—'],
                    ['DK', precisionDiagramData?.lazyZ?.gftDeflectionLabel ?? '—'],
                  ].map(([label, value]) => (
                    <div key={label} className="grid grid-cols-[38px_minmax(0,1fr)] items-center border-t border-fdc-grid/60 py-0.5 text-center">
                      <div className="font-numeric text-detail font-black tracking-widest text-fdc-lime">{label}</div>
                      <div className="min-w-0 truncate font-numeric text-xs font-black text-fdc-yellow-text">{value}</div>
                    </div>
                  ))}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleSaveRegistrationCorrection}
                  disabled={savingRegistrationCorrection}
                  className="precision-registration-save self-center rounded border px-3 py-2 text-center text-value font-bold uppercase tracking-wider transition-colors"
                >
                  {savingRegistrationCorrection ? 'กำลังบันทึก...' : 'บันทึกตัวแก้'}
                </button>
              </div>
            </div>
          </section>
        </div>
      </Modal>

      <Modal
        open={showSavedRegistrationModal}
        onClose={() => setShowSavedRegistrationModal(false)}
        title={`ครั้งที่ ${selectedRegistrationSnapshot?.registration?.sequence ?? '—'} ${selectedRegistrationSnapshot?.registration?.dtg ?? '—'} — SAVED LAZY Z — ${selectedRegistrationSnapshot?.source?.targetNumber || 'REG'}`}
        headerContent={(
          <div className="flex min-w-0 items-center justify-between gap-3">
            <span
              className="min-w-0 truncate text-xs font-bold uppercase tracking-widest text-fdc-yellow-text"
              style={{ fontFamily: 'var(--font-family-heading)' }}
            >
              ▶ ครั้งที่ {selectedRegistrationSnapshot?.registration?.sequence ?? '—'} {selectedRegistrationSnapshot?.registration?.dtg ?? '—'} — SAVED LAZY Z — {selectedRegistrationSnapshot?.source?.targetNumber || 'REG'}
            </span>
            {canDeleteRegistrationCorrection ? (
              <button
                type="button"
                onClick={handleDeleteRegistrationCorrection}
                disabled={deletingRegistrationCorrection}
                className="shrink-0 rounded border border-red-500/70 bg-red-950/40 px-3 py-1 text-label font-black uppercase tracking-wider text-red-200 transition-colors hover:border-red-400 hover:bg-red-900/60 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {deletingRegistrationCorrection ? 'กำลังลบ...' : 'ลบตัวแก้'}
              </button>
            ) : null}
          </div>
        )}
        panelClassName="w-[76vw] max-w-none"
        panelStyle={{ maxHeight: '76vh', overflow: 'hidden' }}
      >
        {!selectedRegistrationSnapshot ? (
          <div className="py-10 text-center text-sm text-fdc-muted">ยังไม่ได้เลือกตัวแก้</div>
        ) : (
          <div className="flex min-h-[72vh] flex-col space-y-4">
            <section className="border-b border-gray-800/80 pb-3">
              <div className="text-xs font-bold uppercase tracking-widest text-fdc-lime">
                Saved Precision Registration Inputs
              </div>
              <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3 sm:grid-cols-4 xl:grid-cols-9">
                {(selectedRegistrationSnapshot.inputs || []).map(([label, value]) => (
                  <div key={label} className="flex min-w-0 flex-col items-center justify-center text-center">
                    <div className="w-full truncate text-xs font-bold uppercase tracking-wider text-fdc-muted">{label}</div>
                    <div className="mt-1 w-full truncate font-numeric text-lg font-bold text-fdc-yellow-text">{value ?? '—'}</div>
                  </div>
                ))}
              </div>
            </section>

            <section className="grid gap-4 xl:grid-cols-[1.25fr_1fr]">
              <div className="min-w-0 overflow-hidden">
                <div className="border-b border-gray-800/80 py-3 text-center text-h2 font-bold tracking-widest text-fdc-lime">
                  แผ่นคำนวณตัวแก้ที่บันทึกไว้
                </div>
                <div className="grid grid-cols-2">
                  <div className="border-r border-gray-800/80">
                    {(selectedRegistrationSnapshot.worksheetRows || []).slice(0, 6).map((row) => (
                      <PrecisionCell key={row.index} index={row.index} label={row.label} value={row.value} unit={row.unit} />
                    ))}
                  </div>
                  <div>
                    {(selectedRegistrationSnapshot.worksheetRows || []).slice(6).map((row) => (
                      <PrecisionCell key={row.index} index={row.index} label={row.label} value={row.value} unit={row.unit} />
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex min-w-0 flex-col border-l border-gray-800/80 pl-4">
                <div className="mb-0 text-xs font-bold uppercase tracking-widest text-fdc-lime">
                  Saved Lazy Z / Registration Corrections
                </div>
                <LazyZDiagram data={selectedRegistrationSnapshot.diagramData} />
                <div className="-mt-1 grid grid-cols-2 gap-2">
                  <div className="text-center">
                    <div className="truncate text-input font-semibold text-fdc-muted">ตัวแก้มุมทิศทั้งสิ้น</div>
                    <div className="mt-1 truncate font-numeric text-4xl font-black text-fdc-yellow-text">
                      {selectedRegistrationSnapshot.diagramData?.lazyZ?.totalDeflectionLabel ?? '—'}
                    </div>
                  </div>
                  <div className="text-center">
                    <div className="truncate text-input font-semibold text-fdc-muted">ตัวแก้มุมทิศประจำส่วนบรรจุ</div>
                    <div className="mt-1 truncate font-numeric text-4xl font-black text-fdc-yellow-text">
                      {selectedRegistrationSnapshot.diagramData?.lazyZ?.gftDeflectionLabel ?? selectedRegistrationSnapshot.factors?.dk ?? '—'}
                    </div>
                  </div>
                </div>
                <div className="flex flex-1 items-center justify-center">
                  <div className="w-full max-w-[280px] space-y-0.5">
                    {[
                      ['RK', selectedRegistrationSnapshot.factors?.rk ?? selectedRegistrationSnapshot.diagramData?.lazyZ?.rangeKLabel ?? '—'],
                      ['TK', selectedRegistrationSnapshot.factors?.tk ?? selectedRegistrationSnapshot.diagramData?.lazyZ?.timeKLabel ?? '—'],
                      ['DK', selectedRegistrationSnapshot.factors?.dk ?? selectedRegistrationSnapshot.diagramData?.lazyZ?.gftDeflectionLabel ?? '—'],
                    ].map(([label, value]) => (
                      <div key={label} className="grid grid-cols-[46px_minmax(0,1fr)] items-center border-t border-fdc-grid/60 py-1 text-center">
                        <div className="font-numeric text-detail font-black tracking-widest text-fdc-lime">{label}</div>
                        <div className="min-w-0 truncate font-numeric text-sm font-black text-fdc-yellow-text">{value}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}
      </Modal>

    </div>
  );
}
