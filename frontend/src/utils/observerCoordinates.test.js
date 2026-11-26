import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getEffectiveObserverCoordinates,
  observerHasUsableCoordinates,
  observerPositionModalTitle,
} from './observerCoordinates.js';

test('Observer coordinate requirement accepts finite zero values and rejects partial coordinates', () => {
  assert.equal(observerHasUsableCoordinates({ easting: 0, northing: '0' }), true);
  assert.equal(observerHasUsableCoordinates({ easting: '', northing: 1200 }), false);
  assert.equal(observerHasUsableCoordinates({ easting: 4500, northing: null }), false);
  assert.equal(observerHasUsableCoordinates({ easting: 'invalid', northing: 1200 }), false);
});

test('Observer coordinate requirement follows backend active-position precedence', () => {
  const observer = {
    easting: 1111,
    northing: 2222,
    activePosition: { easting: 3333, northing: 4444, altitude: 90 },
  };
  assert.deepEqual(getEffectiveObserverCoordinates(observer), {
    easting: 3333,
    northing: 4444,
    altitude: 90,
  });
  assert.equal(observerHasUsableCoordinates({ ...observer, activePosition: { easting: '', northing: 4444 } }), false);
  assert.equal(observerHasUsableCoordinates({ easting: 1111, northing: 2222, activePosition: null }), true);
});

test('Observer position modal title prefers short name with stable fallbacks', () => {
  assert.equal(observerPositionModalTitle({ shortName: 'ผตน.1', callSign: 'A1', name: 'Alpha' }), 'รายการพิกัดที่อยู่ของ ผตน.1');
  assert.equal(observerPositionModalTitle({ shortName: ' ', callSign: 'A1', name: 'Alpha' }), 'รายการพิกัดที่อยู่ของ ผตน. A1');
  assert.equal(observerPositionModalTitle({}), 'รายการพิกัดที่อยู่ของ ผตน.');
});
