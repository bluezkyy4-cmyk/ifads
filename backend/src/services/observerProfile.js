const { parseManualGridCoordinate } = require('../utils/gridCoordinates');

class ObserverProfileValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ObserverProfileValidationError';
    this.status = 400;
  }
}

function requiredText(value, label, maxLength) {
  const text = String(value || '').trim();
  if (!text) throw new ObserverProfileValidationError(`กรอก${label}`);
  if (text.length > maxLength) throw new ObserverProfileValidationError(`${label}ต้องไม่เกิน ${maxLength} ตัวอักษร`);
  return text;
}

function optionalText(value, maxLength) {
  const text = String(value || '').trim();
  if (!text) return null;
  if (text.length > maxLength) throw new ObserverProfileValidationError(`ข้อความต้องไม่เกิน ${maxLength} ตัวอักษร`);
  return text;
}

function optionalAltitude(value) {
  if (value === '' || value == null) return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) throw new ObserverProfileValidationError('ความสูงต้องเป็นตัวเลข');
  return parsed;
}

function normalizeObserverProfile(input = {}) {
  return {
    callSign: requiredText(input.callSign, 'Call Sign', 80),
    name: requiredText(input.name, 'ชื่อ/ตำแหน่ง', 120),
    shortName: optionalText(input.shortName, 80),
  };
}

function normalizeObserverPosition(input = {}) {
  return {
    label: requiredText(input.label, 'ชื่อตำแหน่ง', 80),
    easting: parseManualGridCoordinate(input.easting, { required: true }),
    northing: parseManualGridCoordinate(input.northing, { required: true }),
    altitude: optionalAltitude(input.altitude),
  };
}

function observerLocationFromPosition(position) {
  return {
    easting: position.easting,
    northing: position.northing,
    altitude: position.altitude,
  };
}

function clearedObserverLocation() {
  return {
    activePositionId: null,
    easting: null,
    northing: null,
    altitude: null,
  };
}

module.exports = {
  clearedObserverLocation,
  ObserverProfileValidationError,
  normalizeObserverPosition,
  normalizeObserverProfile,
  observerLocationFromPosition,
};
