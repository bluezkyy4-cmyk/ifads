import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWaitingGunlineRows,
  getGunlineReadyGatePresentation,
  gunlineStatusEventMatchesContext,
  hasCompleteGunlineStatusContext,
  isGunEvidenceDispatchMutation,
  isGunlineStatusContextRequiredError,
} from './gunlineStatusRefresh.js';

const context = { scenarioId: 's1', missionId: 'm1', firingUnitId: 'u1', firingPointId: 'fp1' };

test('gunline events refresh only the matching Dual pair', () => {
  assert.equal(gunlineStatusEventMatchesContext({ scenarioId: 's1', missionId: 'm1', firingUnitId: 'u1' }, context), true);
  assert.equal(gunlineStatusEventMatchesContext({ scenarioId: 's1', missionId: 'm1', firingUnitId: 'u2' }, context), false);
  assert.equal(gunlineStatusEventMatchesContext({ missionId: 'm2', commands: [] }, context), false);
});

test('gunline event scope can be inferred from its command rows', () => {
  assert.equal(gunlineStatusEventMatchesContext({ commands: [{ missionId: 'm1', firingUnitId: 'u1', firingPointId: 'fp1' }] }, context), true);
  assert.equal(gunlineStatusEventMatchesContext({ commands: [{ missionId: 'm1', firingUnitId: 'u2', firingPointId: 'fp1' }] }, context), false);
});

test('local evidence dispatch refreshes only panels for the same mission', () => {
  const detail = {
    source: 'api',
    method: 'POST',
    url: '/missions/m1/firing-sheets/fs1/rounds/r1/gun-dispatch',
  };
  assert.equal(isGunEvidenceDispatchMutation(detail, context), true);
  assert.equal(isGunEvidenceDispatchMutation(detail, { ...context, missionId: 'm2' }), false);
  assert.equal(isGunEvidenceDispatchMutation({ ...detail, method: 'GET' }, context), false);
  assert.equal(isGunEvidenceDispatchMutation({ ...detail, url: '/missions/m1/firing-sheets/fs1' }, context), false);
});

test('gunline status waits for the complete exact pair before loading', () => {
  assert.equal(hasCompleteGunlineStatusContext(context), true);
  assert.equal(hasCompleteGunlineStatusContext({ ...context, missionId: '' }), false);
  assert.equal(hasCompleteGunlineStatusContext({ ...context, firingPointId: null }), false);
});

test('technical missing-context responses are identified without exposing their message', () => {
  assert.equal(isGunlineStatusContextRequiredError({
    response: { data: { code: 'GUNLINE_STATUS_CONTEXT_REQUIRED' } },
  }), true);
  assert.equal(isGunlineStatusContextRequiredError({
    response: { data: { code: 'GUNLINE_STATUS_GUN_SCOPE_DENIED' } },
  }), false);
});

test('selected Unit exposes its full waiting gun roster before Fire Order', () => {
  assert.deepEqual(buildWaitingGunlineRows(3).map((row) => ({
    gunNumber: row.gunNumber,
    status: row.status,
    readyAllowed: row.readyAllowed,
  })), [
    { gunNumber: 1, status: 'WAITING_FIRE_ORDER', readyAllowed: false },
    { gunNumber: 2, status: 'WAITING_FIRE_ORDER', readyAllowed: false },
    { gunNumber: 3, status: 'WAITING_FIRE_ORDER', readyAllowed: false },
  ]);
});

test('invalid or empty gun counts produce an empty waiting roster', () => {
  assert.deepEqual(buildWaitingGunlineRows(0), []);
  assert.deepEqual(buildWaitingGunlineRows('invalid'), []);
});

test('evidence wait is summarized in the header and removed from the panel body', () => {
  assert.deepEqual(getGunlineReadyGatePresentation([{
    requiredToFire: true,
    readyBlockedCode: 'GUN_EVIDENCE_NOT_DISPATCHED',
    readyBlockedReason: 'รอส่งหลักฐานนัดที่ 4 ไปหมู่ปืน',
  }]), {
    waitingForEvidence: true,
    headerLabel: 'รอรับหลักฐานยิง',
    bodyReason: '',
  });
});

test('non-evidence READY gates remain visible in the panel body', () => {
  assert.deepEqual(getGunlineReadyGatePresentation([{
    requiredToFire: true,
    readyBlockedCode: 'INITIAL_FIRE_ORDER_EVIDENCE_INVALID',
    readyBlockedReason: 'หลักฐาน Fire Order เริ่มแรกไม่ครบ',
  }]), {
    waitingForEvidence: false,
    headerLabel: '',
    bodyReason: 'หลักฐาน Fire Order เริ่มแรกไม่ครบ',
  });
});

