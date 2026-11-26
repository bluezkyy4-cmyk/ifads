const {
  normalizeDirectionMils,
  roundHalfToEven,
} = require('../utils/observerTargetDirection');

const FIXED_ABSOLUTE_MIL_CELLS = [30, 46, 89, 106];
const RECORD_START_CELL = 144;
const RECORD_STRIDE = 16;
const RECORD_ROW_COUNT = 13;
const RECORD_ABSOLUTE_MIL_OFFSETS = [6, 8];

function absoluteMilCellNumbers() {
  const cells = [...FIXED_ABSOLUTE_MIL_CELLS];
  for (let rowIndex = 0; rowIndex < RECORD_ROW_COUNT; rowIndex += 1) {
    const base = RECORD_START_CELL + (rowIndex * RECORD_STRIDE);
    RECORD_ABSOLUTE_MIL_OFFSETS.forEach((offset) => cells.push(base + offset));
  }
  return cells;
}

function formatWorksheetMils4(value) {
  if (value == null || String(value).trim() === '') return '';
  const rounded = roundHalfToEven(value);
  if (rounded == null) return '';
  const normalized = normalizeDirectionMils(rounded);
  return normalized == null ? '' : String(normalized).padStart(4, '0');
}

function patchFiringSheetMils(cellValues = {}) {
  const source = cellValues && typeof cellValues === 'object' && !Array.isArray(cellValues)
    ? cellValues
    : {};
  const patched = { ...source };
  const changedCells = [];
  absoluteMilCellNumbers().forEach((cell) => {
    const formatted = formatWorksheetMils4(source[cell]);
    if (!formatted || formatted === String(source[cell])) return;
    patched[cell] = formatted;
    changedCells.push(cell);
  });
  return {
    cellValues: patched,
    changed: changedCells.length > 0,
    changedCells,
  };
}

module.exports = {
  absoluteMilCellNumbers,
  formatWorksheetMils4,
  patchFiringSheetMils,
};
