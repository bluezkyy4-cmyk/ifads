const FIXED_ABSOLUTE_MIL_CELLS = [30, 46, 89, 106];
const RECORD_START_CELL = 144;
const RECORD_STRIDE = 16;
const RECORD_ROW_COUNT = 13;
const RECORD_ABSOLUTE_MIL_OFFSETS = [6, 8];

function roundHalfToEven(value) {
  if (!Number.isFinite(Number(value))) return null;
  const numeric = Number(value);
  const floor = Math.floor(numeric);
  const fraction = numeric - floor;
  if (Math.abs(fraction - 0.5) < 1e-10) return floor % 2 === 0 ? floor : floor + 1;
  return Math.round(numeric);
}

function absoluteMilCellNumbers() {
  const cells = [...FIXED_ABSOLUTE_MIL_CELLS];
  for (let rowIndex = 0; rowIndex < RECORD_ROW_COUNT; rowIndex += 1) {
    const base = RECORD_START_CELL + (rowIndex * RECORD_STRIDE);
    RECORD_ABSOLUTE_MIL_OFFSETS.forEach((offset) => cells.push(base + offset));
  }
  return cells;
}

export function formatWorksheetMils4(value) {
  if (value == null || String(value).trim() === '') return '';
  const rounded = roundHalfToEven(value);
  if (rounded == null) return '';
  const normalized = ((rounded % 6400) + 6400) % 6400;
  return String(normalized).padStart(4, '0');
}

export function normalizeWorksheetMilsCellValues(cellValues = {}) {
  if (!cellValues || typeof cellValues !== 'object' || Array.isArray(cellValues)) return {};
  const normalized = { ...cellValues };
  absoluteMilCellNumbers().forEach((cell) => {
    const value = cellValues[cell];
    const formatted = formatWorksheetMils4(value);
    if (formatted) normalized[cell] = formatted;
  });
  return normalized;
}

export { absoluteMilCellNumbers };
