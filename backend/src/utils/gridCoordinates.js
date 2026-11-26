class GridCoordinateValidationError extends Error {
  constructor(message = 'พิกัด Grid ต้องเป็นตัวเลขไม่เกิน 4 หลัก') {
    super(message);
    this.name = 'GridCoordinateValidationError';
    this.status = 400;
  }
}

function parseManualGridCoordinate(value, { required = false, allowComputedDecimal = false } = {}) {
  if (value === '' || value == null) {
    if (required) throw new GridCoordinateValidationError('กรอกพิกัด Grid ให้ครบ');
    return null;
  }
  if (allowComputedDecimal && typeof value === 'number' && Number.isFinite(value) && value >= 0 && value < 10000) {
    return value;
  }
  const raw = String(value).trim().replace(/\s/g, '');
  if (allowComputedDecimal && /^\d{1,4}(?:\.\d+)?$/.test(raw) && raw.includes('.')) {
    const numeric = Number(raw);
    if (Number.isFinite(numeric) && numeric >= 0 && numeric < 10000) return numeric;
  }
  if (!/^\d{1,4}$/.test(raw)) throw new GridCoordinateValidationError();
  return Number(raw.length < 4 ? raw.padEnd(4, '0') : raw);
}

function respondGridCoordinateError(res, error) {
  if (!(error instanceof GridCoordinateValidationError)) return false;
  res.status(400).json({ error: error.message, code: 'INVALID_GRID_COORDINATE' });
  return true;
}

module.exports = {
  GridCoordinateValidationError,
  parseManualGridCoordinate,
  respondGridCoordinateError,
};
