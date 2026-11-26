import test from 'node:test';
import assert from 'node:assert/strict';
import { computeRecordEvidenceDeflection } from './recordEvidenceCalculation.js';

const records = [
  { key: 'one', side: 'ซ้าย', value: 10, signed: 10, shotCount: 1 },
  { key: 'two', side: 'ซ้าย', value: 20, signed: 20, shotCount: 1 },
  { key: 'three', side: 'ขวา', value: 10, signed: -10, shotCount: 1 },
  { key: 'four', side: 'ซ้าย', value: 40, signed: 40, shotCount: 1 },
];

test('uses the number of selected quick-fuze records as the denominator', () => {
  const one = computeRecordEvidenceDeflection(records, ['one'], 1);
  const two = computeRecordEvidenceDeflection(records, ['one', 'two'], 1);
  const three = computeRecordEvidenceDeflection(records, ['one', 'two', 'three'], 1);
  const four = computeRecordEvidenceDeflection(records, ['one', 'two', 'three', 'four'], 1);

  assert.deepEqual([one.denominator, two.denominator, three.denominator, four.denominator], [1, 2, 3, 4]);
  assert.deepEqual([one.quotient, two.quotient, three.quotient, four.quotient], [10, 15, 20 / 3, 15]);
});

test('counts expanded shots when a selected record represents more than one shot', () => {
  const result = computeRecordEvidenceDeflection([
    { key: 'multi', side: 'ซ้าย', value: 30, signed: 30, shotCount: 2 },
    { key: 'single', side: 'ขวา', value: 15, signed: -15, shotCount: 1 },
  ], ['multi', 'single'], 1);

  assert.equal(result.denominator, 3);
  assert.equal(result.quotient, 15);
});
