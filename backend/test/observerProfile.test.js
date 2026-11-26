const test = require('node:test');
const assert = require('node:assert/strict');

const {
  clearedObserverLocation,
  normalizeObserverPosition,
  normalizeObserverProfile,
  observerLocationFromPosition,
} = require('../src/services/observerProfile');

test('observer profile trims identity fields and preserves optional short name', () => {
  assert.deepEqual(
    normalizeObserverProfile({ callSign: ' C19 ', name: ' ผู้ตรวจการณ์ 1 ', shortName: ' ต.1 ' }),
    { callSign: 'C19', name: 'ผู้ตรวจการณ์ 1', shortName: 'ต.1' },
  );
  assert.equal(normalizeObserverProfile({ callSign: 'C20', name: 'Observer', shortName: ' ' }).shortName, null);
});

test('observer positions use four-digit manual grid normalization', () => {
  assert.deepEqual(
    normalizeObserverPosition({ label: ' OP 2 ', easting: '73', northing: '9', altitude: '210' }),
    { label: 'OP 2', easting: 7300, northing: 9000, altitude: 210 },
  );
  assert.throws(
    () => normalizeObserverPosition({ label: 'OP', easting: '12345', northing: '9000' }),
    /พิกัด Grid/,
  );
});

test('active observer position mirrors the legacy observer location fields', () => {
  assert.deepEqual(
    observerLocationFromPosition({ id: 'pos-1', easting: 8391, northing: 9615, altitude: 210 }),
    { easting: 8391, northing: 9615, altitude: 210 },
  );
});

test('clearing active observer location preserves position records by only clearing the active mirror', () => {
  assert.deepEqual(clearedObserverLocation(), {
    activePositionId: null,
    easting: null,
    northing: null,
    altitude: null,
  });
});
