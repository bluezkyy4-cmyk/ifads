import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getNextPendingGroupObservation,
  getObserverNextActionOptions,
  getObserverSequentialStage,
  isObserverRepeatFireAction,
  resolveObserverRepeatFireAmmo,
} from './observerSequentialWorkflow.js';

test('keeps AF and FFE next-action choices distinct', () => {
  assert.deepEqual(
    getObserverNextActionOptions('ADJUST_FIRE'),
    ['ปรับการยิง', 'ยิงซ้ำ', 'ยิงหาผล', 'จบภารกิจ'],
  );
  assert.deepEqual(getObserverNextActionOptions('FIRE_FOR_EFFECT'), ['ยิงซ้ำ', 'จบภารกิจ']);
  assert.deepEqual(getObserverNextActionOptions('END_OF_MISSION_ONLY'), ['จบภารกิจ']);
});

test('identifies repeat fire for the locked-ammunition correction step', () => {
  assert.equal(isObserverRepeatFireAction('ยิงซ้ำ'), true);
  assert.equal(isObserverRepeatFireAction('ปรับการยิง'), false);
});

test('repeat fire preserves the preceding time-fuze evidence instead of falling back to Q', () => {
  assert.deepEqual(resolveObserverRepeatFireAmmo({
    previousRound: { ammo: { shell: 'รบ.', fuze: 'ช.เวลา' } },
    currentDraft: { shell: 'ควัน', fuze: 'Q' },
  }), { shell: 'รบ.', fuze: 'TIME' });

  assert.deepEqual(resolveObserverRepeatFireAmmo({
    previousRound: { ammo: {} },
    currentDraft: { shell: 'รบ.', fuze: 'MTSQ' },
    initialFuze: 'Q',
  }), { shell: 'รบ.', fuze: 'TIME' });
});

test('opens the earliest FIRE-confirmed shot that still needs an observation', () => {
  assert.deepEqual(getObserverSequentialStage({
    canSubmitObservation: true,
    requiredShotNumber: 7,
  }), { stage: 'observation', shotNumber: 7 });
});

test('moves to the next-action step only after the shot group observations are complete', () => {
  assert.deepEqual(getObserverSequentialStage({
    canSubmitCorrection: true,
    requiredShotNumber: 10,
  }), { stage: 'action', shotNumber: 10 });
});

test('opens EOM-only action after a non-record mission has fired', () => {
  assert.deepEqual(getObserverSequentialStage({
    canSubmitEndOfMission: true,
    latestConfirmedShot: 1,
    requiredShotNumber: 2,
  }), { stage: 'action', shotNumber: 1 });
});

test('keeps the workflow waiting or ended when no record action is available', () => {
  assert.deepEqual(getObserverSequentialStage({ requiredShotNumber: 4 }), { stage: 'waiting', shotNumber: 4 });
  assert.deepEqual(getObserverSequentialStage(null, 'END_OF_MISSION'), { stage: 'ended', shotNumber: null });
});

test('advances only to another pending observation inside the same grouped command', () => {
  assert.equal(getNextPendingGroupObservation([6, 7, 8], 6, 8), 7);
  assert.equal(getNextPendingGroupObservation([9], 8, 8), null);
  assert.equal(getNextPendingGroupObservation([7, 9], 7, 8), null);
});
