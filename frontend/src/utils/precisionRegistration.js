import {
  isEndOfMissionWorksheetLabel,
  RECORD_EVIDENCE_EOM_WORKSHEET_LABEL,
} from './endOfMission.js';

const WORKSHEET_RECORD_START_CELL = 144;
const WORKSHEET_RECORD_STRIDE = 16;
const WORKSHEET_RECORD_LIMIT = 13;

function cellValue(cellValues, cellNumber) {
  return cellValues?.[String(cellNumber)] ?? cellValues?.[cellNumber] ?? null;
}

export function parsePrecisionWorksheetNumber(value) {
  const text = String(value ?? '').replace(/,/g, '').trim();
  if (!text || text === '—' || text === '-') return null;
  const match = text.match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const parsed = Number(match[0]);
  return Number.isFinite(parsed) ? parsed : null;
}

function isEndOfMissionRecord(cellValues, baseCell) {
  return [cellValue(cellValues, baseCell), cellValue(cellValues, baseCell + 4)]
    .some(isEndOfMissionWorksheetLabel);
}

function isRecordEvidenceEndOfMissionRecord(cellValues, baseCell) {
  return [cellValue(cellValues, baseCell), cellValue(cellValues, baseCell + 4)]
    .some((value) => String(value ?? '').trim() === RECORD_EVIDENCE_EOM_WORKSHEET_LABEL);
}

function roundHalfToEven(value, step = 1) {
  if (!Number.isFinite(Number(value)) || !Number.isFinite(Number(step)) || Number(step) <= 0) return null;
  const scaled = Number(value) / Number(step);
  const floor = Math.floor(scaled);
  const fraction = scaled - floor;
  const epsilon = 1e-10;
  const rounded = Math.abs(fraction - 0.5) < epsilon
    ? (floor % 2 === 0 ? floor : floor + 1)
    : Math.round(scaled);
  const result = rounded * Number(step);
  const stepText = String(step);
  const decimals = stepText.includes('.') ? stepText.split('.')[1].length : 0;
  return Number(result.toFixed(decimals));
}

export function interpolatePrecisionTableFTimeAtElevation(rows = [], elevation = null) {
  if (elevation == null || String(elevation).trim() === '') return null;
  const targetElevation = Number(elevation);
  if (!Number.isFinite(targetElevation)) return null;

  const usable = (Array.isArray(rows) ? rows : [])
    .filter((row) => (
      Number.isFinite(Number(row?.elevation_mils))
      && Number.isFinite(Number(row?.fuze_setting_graze))
    ))
    .sort((a, b) => Number(a.elevation_mils) - Number(b.elevation_mils));
  if (!usable.length) return null;

  const minimum = Number(usable[0].elevation_mils);
  const maximum = Number(usable[usable.length - 1].elevation_mils);
  if (targetElevation < minimum || targetElevation > maximum) return null;

  const exact = usable.find((row) => Number(row.elevation_mils) === targetElevation);
  if (exact) return roundHalfToEven(Number(exact.fuze_setting_graze), 0.1);

  for (let index = 0; index < usable.length - 1; index += 1) {
    const lower = usable[index];
    const upper = usable[index + 1];
    const lowerElevation = Number(lower.elevation_mils);
    const upperElevation = Number(upper.elevation_mils);
    if (lowerElevation > targetElevation || upperElevation < targetElevation) continue;
    if (lowerElevation === upperElevation) {
      return roundHalfToEven(Number(lower.fuze_setting_graze), 0.1);
    }
    const ratio = (targetElevation - lowerElevation) / (upperElevation - lowerElevation);
    const interpolated = Number(lower.fuze_setting_graze)
      + ratio * (Number(upper.fuze_setting_graze) - Number(lower.fuze_setting_graze));
    return roundHalfToEven(interpolated, 0.1);
  }

  return null;
}

export function derivePrecisionTimeFactors({ dhdTi = null, tiAtElevation = null } = {}) {
  if (dhdTi == null || tiAtElevation == null || String(dhdTi).trim() === '' || String(tiAtElevation).trim() === '') {
    return { totalFuzeCorrection: null, timeK: null };
  }
  const actualTi = Number(dhdTi);
  const standardTi = Number(tiAtElevation);
  if (!Number.isFinite(actualTi) || !Number.isFinite(standardTi)) {
    return { totalFuzeCorrection: null, timeK: null };
  }
  return {
    totalFuzeCorrection: roundHalfToEven(actualTi - standardTi, 0.1),
    timeK: standardTi === 0 ? null : roundHalfToEven(actualTi / standardTi, 0.001),
  };
}

export function buildPrecisionTableFSource(elevation, elevationCell = null) {
  if (elevation == null || String(elevation).trim() === '') return null;
  if (!Number.isFinite(Number(elevation))) return null;
  return {
    type: 'TABLE_F',
    elevation: Number(elevation),
    elevationCell: Number.isInteger(Number(elevationCell)) ? Number(elevationCell) : null,
  };
}

/**
 * Resolve the last complete firing record before the EOM boundary.
 * Offsets follow the canonical Firing Sheet record row (A-U) mapping.
 */
export function resolvePrecisionRegistrationRecord(cellValues = {}) {
  let latest = null;

  for (let rowIndex = 0; rowIndex < WORKSHEET_RECORD_LIMIT; rowIndex += 1) {
    const baseCell = WORKSHEET_RECORD_START_CELL + (rowIndex * WORKSHEET_RECORD_STRIDE);
    if (isEndOfMissionRecord(cellValues, baseCell)) {
      if (latest && isRecordEvidenceEndOfMissionRecord(cellValues, baseCell)) {
        const dhdTiCell = baseCell + 5;
        const evidenceDhdTi = parsePrecisionWorksheetNumber(cellValue(cellValues, dhdTiCell));
        if (evidenceDhdTi != null) {
          latest = {
            ...latest,
            dhdTi: evidenceDhdTi,
            recordEvidenceBaseCell: baseCell,
            sourceCells: {
              ...latest.sourceCells,
              dhdTi: dhdTiCell,
            },
          };
        }
      }
      break;
    }

    const sourceCells = {
      firingTi: baseCell + 5,
      dhdTi: baseCell + 5,
      // Legacy metadata key retained for existing saved Registration Corrections.
      tiAtElevation: baseCell + 5,
      dhdDf: baseCell + 8,
      rangeAtElevation: baseCell + 9,
      dhdElevation: baseCell + 12,
      adjustedQe: baseCell + 13,
    };
    const record = {
      rowIndex,
      baseCell,
      sourceCells,
      firingTi: parsePrecisionWorksheetNumber(cellValue(cellValues, sourceCells.firingTi)),
      dhdDf: parsePrecisionWorksheetNumber(cellValue(cellValues, sourceCells.dhdDf)),
      rangeAtElevation: parsePrecisionWorksheetNumber(cellValue(cellValues, sourceCells.rangeAtElevation)),
      dhdElevation: parsePrecisionWorksheetNumber(cellValue(cellValues, sourceCells.dhdElevation)),
      adjustedQe: parsePrecisionWorksheetNumber(cellValue(cellValues, sourceCells.adjustedQe)),
    };
    record.dhdTi = record.firingTi;

    const hasCompleteFireData = [
      record.dhdDf,
      record.rangeAtElevation,
      record.dhdElevation,
      record.adjustedQe,
    ].every((value) => value != null);
    if (hasCompleteFireData) latest = record;
  }

  return latest;
}

