import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateObserverTargetDirection,
  formatGridWithObserverDirection,
  formatObserverTargetDirection,
} from './observerTargetDirection.js';

test('calculates observer-to-target direction in the four cardinal directions', () => {
  const observer = { easting: 5000, northing: 5000 };
  assert.equal(calculateObserverTargetDirection(observer, { easting: 5000, northing: 6000 }), 0);
  assert.equal(calculateObserverTargetDirection(observer, { easting: 6000, northing: 5000 }), 1600);
  assert.equal(calculateObserverTargetDirection(observer, { easting: 5000, northing: 4000 }), 3200);
  assert.equal(calculateObserverTargetDirection(observer, { easting: 4000, northing: 5000 }), 4800);
});

test('formats DIR and grid with four digits', () => {
  assert.equal(formatObserverTargetDirection(123), '0123');
  assert.equal(formatGridWithObserverDirection(3485, 32, 123), '3485 0032 (ภต 0123)');
  assert.equal(formatGridWithObserverDirection(3485, 32, null), '3485 0032');
});

test('returns null when a required coordinate is unavailable', () => {
  assert.equal(calculateObserverTargetDirection({ easting: null, northing: 1 }, { easting: 2, northing: 3 }), null);
});
