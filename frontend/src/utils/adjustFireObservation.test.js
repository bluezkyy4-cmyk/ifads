import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDerivedObservationFallback,
  deriveObservationFromCorrection,
} from './adjustFireObservation.js';

test('derives the previous observation deflection with opposite side and OT division', () => {
  const result = deriveObservationFromCorrection({
    sourceId: 'round-2',
    otFactor: 0.7,
    correction: {
      roundsToFire: '2',
      correctionDeflection: 'ซ้าย 30',
    },
  });

  assert.equal(result.roundLabel, 1);
  assert.equal(result.observedDeflectionSide, 'ขวา');
  assert.equal(result.observedDeflection, '43');
  assert.equal(result.autoDerivedSourceId, 'round-2');
});

test('uses the first round in a range and applies half-to-even rounding', () => {
  const result = deriveObservationFromCorrection({
    otFactor: 2,
    correction: {
      roundLabel: '4 - 5',
      correctionDeflection: 'ขวา 5',
    },
  });

  assert.equal(result.roundLabel, 3);
  assert.equal(result.observedDeflectionSide, 'ซ้าย');
  assert.equal(result.observedDeflection, '2');
});

test('derives only front or back from range correction without carrying its amount', () => {
  const front = deriveObservationFromCorrection({
    correction: { roundsToFire: '2', correctionRangeSide: 'เพิ่ม', correctionRangeValue: '100' },
  });
  const back = deriveObservationFromCorrection({
    correction: { roundsToFire: '3', correctionRangeSide: 'ลด', correctionRangeValue: '200' },
  });

  assert.equal(front.observedRangeSide, 'หน้า');
  assert.equal(front.observedRangeTouched, true);
  assert.equal(front.observedRange, undefined);
  assert.equal(back.observedRangeSide, 'หลัง');
  assert.equal(back.observedRangeTouched, true);
});

test('represents no deflection correction as zero without a side', () => {
  const result = deriveObservationFromCorrection({
    correction: { roundsToFire: '2', correctionDeflection: 'ไม่แก้' },
  });

  assert.equal(result.observedDeflection, '0');
  assert.equal(result.observedDeflectionSide, '');
});

test('treats a saved empty or dash correction result as a zero observation', () => {
  for (const correctionDeflection of ['', '-', '—']) {
    const result = deriveObservationFromCorrection({
      correction: { roundsToFire: '2', correctionDeflection },
    });

    assert.equal(result.roundLabel, 1);
    assert.equal(result.observedDeflection, '0');
    assert.equal(result.observedDeflectionSide, '');
  }
});

test('invalid OT factor leaves deflection empty while range is still derived', () => {
  const result = deriveObservationFromCorrection({
    otFactor: 0,
    correction: {
      roundsToFire: '2',
      correctionDeflection: 'ซ้าย 30',
      correctionRangeSide: 'เพิ่ม',
    },
  });

  assert.equal(result.observedDeflection, '');
  assert.equal(result.observedDeflectionSide, '');
  assert.equal(result.observedRangeSide, 'หน้า');
});

test('does not derive unsupported lifecycle or first-round corrections', () => {
  assert.equal(deriveObservationFromCorrection({
    otFactor: 1,
    correction: { roundsToFire: '1', correctionDeflection: 'ซ้าย 20' },
  }), null);
  assert.equal(deriveObservationFromCorrection({
    otFactor: 1,
    correction: { roundsToFire: '2', fireType: 'ยิงซ้ำ', correctionDeflection: 'ซ้าย 20' },
  }), null);
  assert.equal(deriveObservationFromCorrection({
    otFactor: 1,
    correction: { roundsToFire: '2', fireType: 'จบภารกิจ', correctionRangeSide: 'เพิ่ม' },
  }), null);
  assert.equal(deriveObservationFromCorrection({
    otFactor: 1,
    correction: { roundsToFire: 'invalid', correctionDeflection: 'ซ้าย 20' },
  }), null);
});

test('fills a missing saved deflection without replacing the saved range result', () => {
  const row = {
    observedRangeSide: 'หลัง',
    observedRangeTouched: false,
    hasObservedRangeSide: true,
    observedDeflectionSide: 'ขวา',
    observedDeflection: '-',
  };
  const derived = deriveObservationFromCorrection({
    sourceId: 'round-2',
    otFactor: 3.1,
    correction: {
      roundsToFire: '2',
      correctionDeflection: 'ซ้าย 100',
      correctionRangeSide: 'ลด',
    },
  });

  const result = applyDerivedObservationFallback(row, derived);

  assert.equal(result.observedRangeSide, 'หลัง');
  assert.equal(result.observedDeflectionSide, 'ขวา');
  assert.equal(result.observedDeflection, '32');
  assert.equal(result.autoDerivedSourceRoundLabel, 2);
});

test('never replaces populated saved observation values', () => {
  const row = {
    observedRangeSide: 'หน้า',
    observedRangeTouched: true,
    hasObservedRangeSide: true,
    observedDeflectionSide: 'ซ้าย',
    observedDeflection: '12',
  };
  const derived = deriveObservationFromCorrection({
    otFactor: 1,
    correction: {
      roundsToFire: '2',
      correctionDeflection: 'ซ้าย 100',
      correctionRangeSide: 'ลด',
    },
  });

  assert.equal(applyDerivedObservationFallback(row, derived), row);
});
