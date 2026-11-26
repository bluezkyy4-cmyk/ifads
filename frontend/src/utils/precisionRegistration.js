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
    .some((value) => String(value ?? '').trim() === 'จภ.');
}

/**
 * Resolve the last complete firing record before the EOM boundary.
 * Offsets follow the canonical Firing Sheet record row (A-U) mapping.
 */
export function resolvePrecisionRegistrationRecord(cellValues = {}) {
  let latest = null;

  for (let rowIndex = 0; rowIndex < WORKSHEET_RECORD_LIMIT; rowIndex += 1) {
    const baseCell = WORKSHEET_RECORD_START_CELL + (rowIndex * WORKSHEET_RECORD_STRIDE);
    if (isEndOfMissionRecord(cellValues, baseCell)) break;

    const sourceCells = {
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
      tiAtElevation: parsePrecisionWorksheetNumber(cellValue(cellValues, sourceCells.tiAtElevation)),
      dhdDf: parsePrecisionWorksheetNumber(cellValue(cellValues, sourceCells.dhdDf)),
      rangeAtElevation: parsePrecisionWorksheetNumber(cellValue(cellValues, sourceCells.rangeAtElevation)),
      dhdElevation: parsePrecisionWorksheetNumber(cellValue(cellValues, sourceCells.dhdElevation)),
      adjustedQe: parsePrecisionWorksheetNumber(cellValue(cellValues, sourceCells.adjustedQe)),
    };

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

