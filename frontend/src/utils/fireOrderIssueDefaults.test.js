import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAssignedAdjustingElementOptions,
  buildMassFireAdjustingElementOptions,
  combineIssueLotCharge,
  getIssueChargeInput,
  getIssueLotInput,
  isValidIssueLot,
  resolveAssignedAdjustingElement,
} from './fireOrderIssueDefaults.js';

test('buildAssignedAdjustingElementOptions keeps active matched Gun Users and sorts by gun', () => {
  const assignments = [
    { firingUnitId: 'u1', gunNumber: 3, active: true, user: { id: 'p3', username: 'gun3' } },
    { firingUnitId: 'u2', gunNumber: 1, active: true, user: { id: 'other', displayName: 'Other' } },
    { firingUnitId: 'u1', gunNumber: 2, active: false, user: { id: 'inactive', displayName: 'Inactive' } },
    { firingUnitId: 'u1', gunNumber: 1, active: true, user: { id: 'p1', displayName: 'User One' } },
  ];

  assert.deepEqual(buildAssignedAdjustingElementOptions(assignments, 'u1'), [
    { gunNumber: 1, value: '#1', label: '#1 User One', userId: 'p1' },
    { gunNumber: 3, value: '#3', label: '#3 gun3', userId: 'p3' },
  ]);
});

test('buildMassFireAdjustingElementOptions combines both units into one stable selector', () => {
  const members = [
    { side: 'LEFT', unit: { id: 'u1', shortName: 'ร้อย.471' }, firingPoint: { id: 'fp1' } },
    { side: 'RIGHT', unit: { id: 'u2', shortName: 'ร้อย.473' }, firingPoint: { id: 'fp2' } },
  ];
  const assignmentSets = [
    { assignments: [{ firingUnitId: 'u1', gunNumber: 2, active: true, user: { id: 'g2', displayName: 'Gun Two' } }] },
    { assignments: [{ firingUnitId: 'u2', gunNumber: 1, active: true, user: { id: 'g1', displayName: 'Gun One' } }] },
  ];
  const options = buildMassFireAdjustingElementOptions(members, assignmentSets);
  assert.deepEqual(options.map((option) => ({
    key: option.key,
    firingUnitId: option.firingUnitId,
    firingPointId: option.firingPointId,
    label: option.label,
  })), [
    { key: 'u1:#2', firingUnitId: 'u1', firingPointId: 'fp1', label: 'LEFT · ร้อย.471 · #2 Gun Two' },
    { key: 'u2:#1', firingUnitId: 'u2', firingPointId: 'fp2', label: 'RIGHT · ร้อย.473 · #1 Gun One' },
  ]);
});

test('resolveAssignedAdjustingElement preserves a valid choice and otherwise uses lowest gun', () => {
  const options = [{ value: '#1' }, { value: '#4' }];
  assert.equal(resolveAssignedAdjustingElement('#4', options), '#4');
  assert.equal(resolveAssignedAdjustingElement('#3', options), '#1');
  assert.equal(resolveAssignedAdjustingElement('#1', []), '');
});

test('issue lot and charge helpers normalize display inputs and canonical payload', () => {
  assert.equal(getIssueLotInput('งวดงาน ข'), 'ข');
  assert.equal(getIssueLotInput('LOT A/H'), 'ก');
  assert.equal(getIssueChargeInput('CHG 7'), '7');
  assert.equal(getIssueChargeInput('บจ. 4S'), '4S');
  assert.equal(combineIssueLotCharge('ก', '7'), 'งวดงาน ก บจ. 7');
  assert.equal(isValidIssueLot('ก'), true);
  assert.equal(isValidIssueLot('A'), false);
});
