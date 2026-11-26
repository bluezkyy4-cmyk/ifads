import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildObserverCorrectionFieldsForSend,
  buildObserverPairFieldsForSave,
  deriveCorrectionBurstFromObservation,
  deriveCorrectionDraftFromObservation,
  deriveCorrectionDeflectionFromObservation,
  deriveCorrectionRangeFromObservation,
  deriveObservationBurstFromCorrection,
  deriveObservationDeflectionFromCorrection,
  deriveObservationRangeFromCorrection,
  fillBlankObserverCorrectionWithZeros,
  fillBlankObserverObservationWithZeros,
  formatObserverDeflectionPreview,
} from './observerAdjustmentPair.js';

test('defaults every enabled Observer observation axis to zero when the form is completely blank', () => {
  const result = fillBlankObserverObservationWithZeros({
    observedDeflection: '',
    observedDeflectionSide: 'ขวา',
    observedRange: '',
    observedRangeSide: 'หน้า',
    observedBurst: '',
    observedBurstDirection: 'สูง',
  }, {
    deflection: true,
    range: true,
    burst: true,
  });

  assert.deepEqual(result, {
    observedDeflection: '0',
    observedDeflectionSide: '',
    observedRange: '0',
    observedRangeSide: '',
    observedBurst: '0',
    observedBurstDirection: '',
  });

  const saved = buildObserverPairFieldsForSave(result, 'observation');
  assert.equal(saved.recordKind, 'combined');
  assert.equal(saved.observedDeflection, 0);
  assert.equal(saved.observedRange, 0);
  assert.equal(saved.observedBurst, 0);
});

test('defaults only the enabled burst observation for time fuze', () => {
  const result = fillBlankObserverObservationWithZeros({
    observedDeflection: '',
    observedDeflectionSide: '',
    observedRange: '',
    observedRangeSide: '',
    observedBurst: '',
    observedBurstDirection: 'สูง',
  }, {
    deflection: false,
    range: false,
    burst: true,
  });

  assert.deepEqual(result, {
    observedDeflection: '',
    observedDeflectionSide: '',
    observedRange: '',
    observedRangeSide: '',
    observedBurst: '0',
    observedBurstDirection: '',
  });
});

test('does not fill sibling observation axes when the user entered any enabled value', () => {
  const draft = {
    observedDeflection: '',
    observedRange: '25',
    observedBurst: '',
  };

  assert.equal(fillBlankObserverObservationWithZeros(draft, {
    deflection: true,
    range: true,
    burst: true,
  }), draft);
});

test('defaults every enabled Observer correction axis to zero without populating disabled axes', () => {
  const result = fillBlankObserverCorrectionWithZeros({
    correctionDeflection: '',
    correctionRangeSide: '',
    correctionRange: '',
    correctionBurst: '',
    correctionBurstDirection: 'ต่ำลง',
  }, {
    deflection: true,
    range: false,
    burst: true,
  });

  assert.equal(result.correctionDeflection, 'ไม่แก้');
  assert.equal(result.correctionRange, '');
  assert.equal(result.correctionRangeSide, '');
  assert.equal(result.correctionBurst, 'ต่ำลง 0');
  assert.equal(result.correctionBurstDirection, 'ต่ำลง');
});

test('zeros only disabled correction axes for a new Observer correction', () => {
  const result = buildObserverCorrectionFieldsForSend({
    correctionDeflection: 'ซ้าย 30',
    correctionRangeSide: 'ลด',
    correctionRange: '200',
    correctionBurst: 'ต่ำลง 10',
    correctionBurstDirection: 'ต่ำลง',
  }, {
    deflection: false,
    range: true,
    burst: false,
  });

  assert.deepEqual(result, {
    correctionDeflection: 'ไม่แก้',
    correctionRangeSide: 'ลด',
    correctionRange: 200,
    correctionBurst: 'ต่ำลง 0',
    correctionBurstDirection: 'ต่ำลง',
  });
});

test('preserves disabled axes when editing an existing correction', () => {
  const result = buildObserverCorrectionFieldsForSend({
    correctionDeflection: 'ขวา 40',
    correctionRangeSide: 'เพิ่ม',
    correctionRange: '100',
    correctionBurst: 'สูงขึ้น 20',
    correctionBurstDirection: 'สูงขึ้น',
  }, {
    deflection: false,
    range: true,
    burst: false,
  }, {
    correctionDeflection: 'ซ้าย 20',
    correctionRangeSide: 'ลด',
    correctionRange: 300,
    correctionBurst: 'ต่ำลง 5',
    correctionBurstDirection: 'ต่ำลง',
  });

  assert.deepEqual(result, {
    correctionDeflection: 'ซ้าย 20',
    correctionRangeSide: 'เพิ่ม',
    correctionRange: 100,
    correctionBurst: 'ต่ำลง 5',
    correctionBurstDirection: 'ต่ำลง',
  });
});

test('converts Observer deflection both ways with OT factor', () => {
  assert.deepEqual(
    deriveCorrectionDeflectionFromObservation('ขวา', '43', 0.7),
    { value: 'ซ้าย 30', derived: true },
  );
  assert.deepEqual(
    deriveObservationDeflectionFromCorrection('ซ้าย 30', 0.7),
    { side: 'ขวา', value: '43', derived: true },
  );
});

test('uses half-to-even rounding for Observer deflection correction', () => {
  assert.equal(deriveCorrectionDeflectionFromObservation('ซ้าย', '25', 1).value, 'ขวา 20');
  assert.equal(deriveCorrectionDeflectionFromObservation('ซ้าย', '35', 1).value, 'ขวา 40');
});

test('formats the preliminary Observer deflection calculation for the correction step', () => {
  assert.equal(
    formatObserverDeflectionPreview('ซ้าย', '5', 2.8),
    'ซ้าย 5 × ฟตม. 2.8 → ขวา 10',
  );
  assert.equal(formatObserverDeflectionPreview('', '0', null), '0 × ฟตม. — → ไม่แก้');
  assert.equal(formatObserverDeflectionPreview('ซ้าย', '5', null), '');
});

test('maps zero observation to no correction and back', () => {
  assert.deepEqual(
    deriveCorrectionDeflectionFromObservation('ซ้าย', '0', 0.7),
    { value: 'ไม่แก้', derived: true },
  );
  assert.deepEqual(
    deriveObservationDeflectionFromCorrection('ไม่แก้', 0.7),
    { side: '', value: '0', derived: true },
  );
});

test('keeps the source but reports an unavailable deflection derivation without OT factor', () => {
  assert.deepEqual(
    deriveCorrectionDeflectionFromObservation('ขวา', '40', ''),
    { value: '', derived: false },
  );
  assert.deepEqual(
    deriveObservationDeflectionFromCorrection('ซ้าย 40', null),
    { side: '', value: '', derived: false },
  );
});

test('maps Observer range words while preserving magnitude', () => {
  assert.deepEqual(deriveCorrectionRangeFromObservation('หน้า', '100'), { side: 'เพิ่ม', value: '100' });
  assert.deepEqual(deriveObservationRangeFromCorrection('ลด', '200'), { side: 'หลัง', value: '200' });
});

test('maps Observer burst direction while preserving magnitude', () => {
  assert.deepEqual(
    deriveCorrectionBurstFromObservation('สูง', '10'),
    { direction: 'ต่ำลง', value: '10', label: 'ต่ำลง 10' },
  );
  assert.deepEqual(
    deriveObservationBurstFromCorrection('สูงขึ้น', '20'),
    { direction: 'ต่ำ', value: '20' },
  );
});

test('builds the preliminary correction draft from the saved observation and OT factor', () => {
  assert.deepEqual(deriveCorrectionDraftFromObservation({
    observedDeflectionSide: 'ขวา',
    observedDeflection: '43',
    observedRangeSide: 'หลัง',
    observedRange: '200',
    observedBurstDirection: 'สูง',
    observedBurst: '10',
  }, 0.7), {
    correctionDeflection: 'ซ้าย 30',
    correctionRangeSide: 'ลด',
    correctionRange: '200',
    correctionBurst: 'ต่ำลง 10',
    correctionBurstDirection: 'ต่ำลง',
  });
});

test('clears the paired result when its source magnitude is cleared', () => {
  assert.deepEqual(deriveCorrectionRangeFromObservation('หน้า', ''), { side: '', value: '' });
  assert.deepEqual(deriveObservationBurstFromCorrection('ต่ำลง', ''), { direction: '', value: '' });
});

test('saves an omitted range correction as zero', () => {
  const result = buildObserverPairFieldsForSave({ correctionRange: '', correctionRangeSide: 'เพิ่ม' });
  assert.equal(result.correctionRange, 0);
  assert.equal(result.correctionRangeSide, null);
  assert.equal(result.recordKind, 'correction');
});

test('persists the visible default เพิ่ม side for a positive range correction', () => {
  const result = buildObserverCorrectionFieldsForSend({
    correctionRange: '25',
    correctionRangeSide: '',
  }, {
    deflection: true,
    range: true,
    burst: true,
  });

  assert.equal(result.correctionRangeSide, 'เพิ่ม');
  assert.equal(result.correctionRange, 25);
});

test('shares Observer observations through canonical FDO fields', () => {
  const result = buildObserverPairFieldsForSave({
    observedDeflection: '40',
    observedDeflectionSide: 'ขวา',
    observedRange: '100',
    observedRangeSide: 'หน้า',
    observedBurst: '10',
    observedBurstDirection: 'สูง',
    correctionRange: '100',
    correctionRangeSide: 'เพิ่ม',
  });

  assert.equal(result.recordKind, 'combined');
  assert.equal(result.observedDeflection, 40);
  assert.equal(result.observedDeflectionSide, 'ขวา');
  assert.equal(result.observedRange, 100);
  assert.equal(result.observedRangeSide, 'หน้า');
  assert.equal(result.observedBurst, 10);
  assert.equal(result.observedBurstDirection, 'สูง');
  assert.equal(result.correctionRange, 100);
  assert.equal(result.correctionRangeSide, 'เพิ่ม');
});
