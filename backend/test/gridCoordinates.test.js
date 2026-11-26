const test = require('node:test');
const assert = require('node:assert/strict');
const {
  GridCoordinateValidationError,
  parseManualGridCoordinate,
} = require('../src/utils/gridCoordinates');

test('manual grid coordinates add precision zeros on the right', () => {
  assert.equal(parseManualGridCoordinate('7'), 7000);
  assert.equal(parseManualGridCoordinate('73'), 7300);
  assert.equal(parseManualGridCoordinate('735'), 7350);
  assert.equal(parseManualGridCoordinate('7350'), 7350);
  assert.equal(parseManualGridCoordinate('0073'), 73);
});

test('manual grid coordinates reject more than four digits and preserve optional empty', () => {
  assert.equal(parseManualGridCoordinate(''), null);
  assert.throws(() => parseManualGridCoordinate('12345'), GridCoordinateValidationError);
  assert.throws(() => parseManualGridCoordinate('73A'), GridCoordinateValidationError);
});

test('computed coordinate path permits decimals without applying manual precision padding', () => {
  assert.equal(parseManualGridCoordinate('735.25', { allowComputedDecimal: true }), 735.25);
  assert.equal(parseManualGridCoordinate(73, { allowComputedDecimal: true }), 73);
});
