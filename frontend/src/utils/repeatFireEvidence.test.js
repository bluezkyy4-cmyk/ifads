import test from 'node:test';
import assert from 'node:assert/strict';
import {
  reusePreviousFireComputation,
  withoutRepeatFireCorrections,
} from './repeatFireEvidence.js';

test('repeat fire never reapplies the previous correction values', () => {
  assert.deepEqual(withoutRepeatFireCorrections({
    fireType: 'ยิงซ้ำ',
    correctionDeflection: 'ซ้าย 20',
    correctionRangeSide: 'ลด',
    correctionRange: 100,
    correctionBurst: 'สูงขึ้น 20',
    correctionBurstDirection: 'สูงขึ้น',
  }), {
    fireType: 'ยิงซ้ำ',
    correctionDeflection: null,
    correctionRangeSide: null,
    correctionRange: null,
    correctionBurst: null,
    correctionBurstDirection: null,
  });
});

test('repeat fire reuses the preceding computed firing evidence exactly', () => {
  const previous = {
    round: { id: 'round-8' },
    newDf: 3210,
    newQe: 410,
    newFsToFire: 19.4,
    newChartRange: 5820,
    isTimeRound: true,
  };
  const result = reusePreviousFireComputation({ round: { id: 'round-9' } }, previous);

  assert.equal(result.round.id, 'round-9');
  assert.equal(result.reusedEvidenceRoundId, 'round-8');
  assert.equal(result.newDf, 3210);
  assert.equal(result.newQe, 410);
  assert.equal(result.newFsToFire, 19.4);
  assert.equal(result.newChartRange, 5820);
  assert.equal(result.isTimeRound, true);
});
