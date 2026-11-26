const test = require('node:test');
const assert = require('node:assert/strict');
const { calculateObserverTargetDirection } = require('../src/utils/observerTargetDirection');

test('calculates canonical observer-to-target mil direction', () => {
  const observer = { easting: 5000, northing: 5000 };
  assert.equal(calculateObserverTargetDirection(observer, { easting: 5000, northing: 6000 }), 0);
  assert.equal(calculateObserverTargetDirection(observer, { easting: 6000, northing: 5000 }), 1600);
  assert.equal(calculateObserverTargetDirection(observer, { easting: 5000, northing: 4000 }), 3200);
  assert.equal(calculateObserverTargetDirection(observer, { easting: 4000, northing: 5000 }), 4800);
});

test('rejects incomplete coordinate pairs', () => {
  assert.equal(calculateObserverTargetDirection({ easting: null, northing: 1 }, { easting: 2, northing: 3 }), null);
});
