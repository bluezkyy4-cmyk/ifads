import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRecordEvidenceEomWorksheetCells,
  canCancelEndOfMission,
  endOfMissionActionKey,
  endOfMissionLifecycleForFireOrder,
  pairHasEndOfMission,
} from './endOfMission.js';

const rounds = [
  { id: 'a', firingUnitId: 'unit-a', firingPointId: 'fp-a', corrections: { fireType: 'จบภารกิจ' } },
  { id: 'b', firingUnitId: 'unit-b', firingPointId: 'fp-a', corrections: { fireType: 'จบภารกิจ' } },
];

test('detects EOM only for the exact Unit and FP pair', () => {
  assert.equal(pairHasEndOfMission(rounds, { firingUnitId: 'unit-a', firingPointId: 'fp-a' }), true);
  assert.equal(pairHasEndOfMission(rounds, { firingUnitId: 'unit-a', firingPointId: 'fp-b' }), false);
});

test('builds a stable busy-action key for one mission pair', () => {
  assert.equal(endOfMissionActionKey({ missionId: 'm', firingUnitId: 'u', firingPointId: 'p' }), 'm:u:p');
  assert.equal(endOfMissionActionKey({ missionId: 'm', massFireGroupId: 'g' }), 'm:group:g');
  assert.equal(endOfMissionActionKey({ missionId: 'm', firingUnitId: 'u' }), '');
});

test('maps Record Evidence EOM to its command cell without ammo cells', () => {
  assert.deepEqual(buildRecordEvidenceEomWorksheetCells(288), {
    288: 'บันทึกหลักฐานฯ/จภ.',
    292: 'บันทึกหลักฐานฯ/จภ.',
    302: null,
    303: null,
  });
});

test('identifies Mass Fire EOM as a group lifecycle', () => {
  assert.deepEqual(endOfMissionLifecycleForFireOrder({
    massFire: { groupId: 'group-1', higherFireStationId: 'fdc-high' },
  }), {
    eomScope: 'GROUP',
    massFireGroupId: 'group-1',
    higherFireStationId: 'fdc-high',
  });
});

test('allows group EOM cancellation only for ADMIN or the Higher FDC owner', () => {
  const fireOrder = { massFire: { groupId: 'group-1', higherFireStationId: 'fdc-high' } };
  const fireStations = [{ id: 'fdc-high', ownerUserIds: ['owner-1'] }];
  assert.equal(canCancelEndOfMission({ user: { id: 'admin', role: 'ADMIN' }, fireOrder, fireStations }), true);
  assert.equal(canCancelEndOfMission({ user: { id: 'owner-1', role: 'FDO' }, fireOrder, fireStations }), true);
  assert.equal(canCancelEndOfMission({ user: { id: 'lower', role: 'FDO' }, fireOrder, fireStations }), false);
  assert.equal(canCancelEndOfMission({ user: { id: 'computer', role: 'COMPUTER' }, fireOrder, fireStations }), false);
});

test('keeps ordinary pair cancellation role-compatible', () => {
  assert.equal(canCancelEndOfMission({ user: { role: 'COMPUTER' }, fireOrder: null }), true);
  assert.equal(canCancelEndOfMission({ user: { role: 'GUN' }, fireOrder: null }), false);
});

