import test from 'node:test';
import assert from 'node:assert/strict';
import { getObserverFireButtonStatus } from './observerFireSignal.js';

test('shows the fire-order wait state on Observer record buttons', () => {
  assert.deepEqual(
    getObserverFireButtonStatus({ requiredShotNumber: 1, waitingReason: 'WAITING FIRE ORDER' }),
    {
      state: 'waiting-order',
      shotNumber: 1,
      summaryLabel: 'รอ FIRE ORDER',
    },
  );
});

test('shows the required shot on Observer record buttons while waiting for fire', () => {
  const status = getObserverFireButtonStatus({
    requiredShotNumber: 2,
    latestConfirmedShot: 1,
    canSubmitCorrection: false,
    waitingReason: 'WAITING FIRE · SHOT 2',
  });

  assert.equal(status.state, 'waiting-fire');
  assert.equal(status.summaryLabel, 'รอ FIRE นัดที่ 2');
});

test('shows an action state after every observation in the completed shot group is saved', () => {
  const status = getObserverFireButtonStatus({
    requiredShotNumber: 3,
    canSubmitCorrection: true,
  });

  assert.equal(status.state, 'action');
  assert.equal(status.summaryLabel, 'ผลการตรวจครบ · การปฏิบัติต่อไป');
});

test('shows EOM action after a non-record mission has fired', () => {
  const status = getObserverFireButtonStatus({
    latestConfirmedShot: 1,
    requiredShotNumber: 2,
    canSubmitEndOfMission: true,
  });

  assert.equal(status.state, 'end-of-mission-ready');
  assert.equal(status.shotNumber, 1);
  assert.equal(status.summaryLabel, 'ยิงครบแล้ว · เลือกจบภารกิจ');
});

test('falls back to shot one when signal data is unavailable', () => {
  const status = getObserverFireButtonStatus(null);

  assert.equal(status.state, 'waiting-fire');
  assert.equal(status.shotNumber, 1);
});
