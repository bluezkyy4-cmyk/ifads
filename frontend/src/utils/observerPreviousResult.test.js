import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPreviousCorrectionHints,
  buildPreviousObservationHints,
} from './observerPreviousResult.js';

test('formats the latest previous observation for each axis', () => {
  assert.deepEqual(buildPreviousObservationHints({
    observedBurstDirection: 'สูง',
    observedBurst: '10',
    observedRangeSide: 'หลัง',
    observedRange: '200',
    observedDeflectionSide: 'ขวา',
    observedDeflection: '5',
  }, 4), {
    burst: 'ผลการตรวจนัดที่ 4 · สูง 10',
    range: 'ผลการตรวจนัดที่ 4 · หลัง 200',
    deflection: 'ผลการตรวจนัดที่ 4 · ขวา 5',
  });
});

test('formats the latest previous correction and keeps zero explicit', () => {
  assert.deepEqual(buildPreviousCorrectionHints({
    correctionBurst: 'สูงขึ้น 20',
    correctionRangeSide: 'เพิ่ม',
    correctionRange: '0',
    correctionDeflection: 'ไม่แก้',
  }, 7), {
    burst: 'ผลการแก้นัดที่ 7 · สูงขึ้น 20',
    range: 'ผลการแก้นัดที่ 7 · 0',
    deflection: 'ผลการแก้นัดที่ 7 · ไม่แก้',
  });
});

test('adds a saved burst direction to a numeric previous correction', () => {
  assert.equal(
    buildPreviousCorrectionHints({ correctionBurstDirection: 'ต่ำลง', correctionBurst: '25' }, 8).burst,
    'ผลการแก้นัดที่ 8 · ต่ำลง 25',
  );
  assert.equal(
    buildPreviousCorrectionHints({ correctionBurstDirection: 'สูงขึ้น', correctionBurst: 'สูงขึ้น 20' }, 9).burst,
    'ผลการแก้นัดที่ 9 · สูงขึ้น 20',
  );
});

test('hides missing previous values and the first-shot placeholder', () => {
  assert.deepEqual(buildPreviousObservationHints({}, 1), {
    burst: '', range: '', deflection: '',
  });
  assert.deepEqual(buildPreviousCorrectionHints(null, null), {
    burst: '', range: '', deflection: '',
  });
});
