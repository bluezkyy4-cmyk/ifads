import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getObserverCorrectionAxisPolicy,
  getObserverObservationAxisPolicy,
  maskObserverCorrectionForFuze,
  maskObserverObservationForFuze,
  normalizeObserverFuzePhase,
} from './observerTimeFuzePolicy.js';

test('normalizes time fuze aliases', () => {
  assert.equal(normalizeObserverFuzePhase('TI'), 'TIME');
  assert.equal(normalizeObserverFuzePhase('MTSQ'), 'TIME');
  assert.equal(normalizeObserverFuzePhase('ช.เวลา'), 'TIME');
});

test('TIME observations accept only burst observations', () => {
  assert.deepEqual(getObserverObservationAxisPolicy('TIME'), {
    deflection: false, range: false, burst: true, isTime: true,
  });
  assert.equal(getObserverObservationAxisPolicy('Q').deflection, true);
});

test('only the first transition to TIME keeps deflection and range corrections', () => {
  assert.equal(getObserverCorrectionAxisPolicy({ sourceFuze: 'Q', nextFuze: 'TIME' }).firstTimeTransition, true);
  assert.equal(getObserverCorrectionAxisPolicy({ sourceFuze: 'VT', nextFuze: 'TIME' }).range, true);
  assert.equal(getObserverCorrectionAxisPolicy({ sourceFuze: 'TIME', nextFuze: 'TIME' }).range, false);
  assert.equal(getObserverCorrectionAxisPolicy({ sourceFuze: null, nextFuze: 'TIME' }).deflection, false);
  assert.equal(getObserverCorrectionAxisPolicy({ sourceFuze: 'TIME', nextFuze: 'Q' }).deflection, true);
});

test('masked TIME payloads clear disabled axes and preserve burst', () => {
  const observation = maskObserverObservationForFuze({
    observedDeflection: 10,
    observerObservedDeflection: 10,
    observedRange: 50,
    observerObservedRange: 50,
    observedBurst: 0,
  }, getObserverObservationAxisPolicy('TIME'));
  assert.equal(observation.observedDeflection, null);
  assert.equal(observation.observedRange, null);
  assert.equal(observation.observedBurst, 0);

  const correction = maskObserverCorrectionForFuze({
    correctionDeflection: 'ซ้าย 10', correctionRangeSide: 'เพิ่ม', correctionRange: 50, correctionBurst: 'สูงขึ้น 20',
  }, getObserverCorrectionAxisPolicy({ sourceFuze: 'TIME', nextFuze: 'TIME' }));
  assert.equal(correction.correctionDeflection, null);
  assert.equal(correction.correctionRange, null);
  assert.equal(correction.correctionBurst, 'สูงขึ้น 20');
});
