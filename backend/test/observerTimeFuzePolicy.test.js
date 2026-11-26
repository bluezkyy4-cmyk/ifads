const test = require('node:test');
const assert = require('node:assert/strict');
const {
  getInitialAdjustFuze,
  getObserverCorrectionAxisPolicy,
  normalizeCorrectionForFuze,
  normalizeObservationForFuze,
  normalizeObserverFuzePhase,
} = require('../src/services/observerTimeFuzePolicy');

test('direct Fire For Effect uses the effect fuze for Observer results', () => {
  assert.equal(getInitialAdjustFuze({
    cff: { warningOrder: 'FIRE FOR EFFECT', fuze: 'Q' },
    fireOrder: { fuzeAdj: 'Q', fuzeEffect: 'TIME' },
  }), 'TIME');
});

test('observer time fuze policy recognizes supported aliases', () => {
  assert.equal(normalizeObserverFuzePhase('TI'), 'TIME');
  assert.equal(normalizeObserverFuzePhase('MTSQ'), 'TIME');
  assert.equal(normalizeObserverFuzePhase('ช.เวลา'), 'TIME');
});

test('TIME observation normalization clears direction and range only', () => {
  const normalized = normalizeObservationForFuze({
    observedDeflection: 10,
    observerObservedDeflection: 10,
    observedRange: 100,
    observerObservedRange: 100,
    observedBurst: 0,
  }, 'TIME');
  assert.equal(normalized.observedDeflection, null);
  assert.equal(normalized.observedRange, null);
  assert.equal(normalized.observedBurst, 0);
  assert.equal(normalized.burstHeightType, 'ท');
  assert.equal(normalized.burstHeightValue, null);
});

test('numeric TIME burst observation becomes an air-burst record', () => {
  const normalized = normalizeObservationForFuze({ observedBurst: 30 }, 'TIME');
  assert.equal(normalized.burstHeightType, 'อ');
  assert.equal(normalized.burstHeightValue, 30);
  assert.equal(normalized.burstHeight, 'อ 30');
});

test('first transition to TIME keeps all corrections', () => {
  const policy = getObserverCorrectionAxisPolicy({ sourceFuze: 'Q', nextFuze: 'TIME' });
  assert.equal(policy.firstTimeTransition, true);
  const normalized = normalizeCorrectionForFuze({ correctionDeflection: 'ซ้าย 10', correctionRange: 50 }, 'Q', 'TIME');
  assert.equal(normalized.correctionDeflection, 'ซ้าย 10');
  assert.equal(normalized.correctionRange, 50);
});

test('subsequent TIME correction clears direction and range but keeps burst', () => {
  const normalized = normalizeCorrectionForFuze({
    correctionDeflection: 'ซ้าย 10',
    correctionRangeSide: 'เพิ่ม',
    correctionRange: 50,
    correctionBurst: 'สูงขึ้น 20',
  }, 'TIME', 'TIME');
  assert.equal(normalized.correctionDeflection, null);
  assert.equal(normalized.correctionRangeSide, null);
  assert.equal(normalized.correctionRange, null);
  assert.equal(normalized.correctionBurst, 'สูงขึ้น 20');
});
