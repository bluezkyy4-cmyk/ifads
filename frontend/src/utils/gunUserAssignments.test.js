import test from 'node:test';
import assert from 'node:assert/strict';
import { buildGunAssignmentConfirmation, gunAssignmentKey } from './gunUserAssignments.js';

test('Gun assignment identity is scoped by Unit and Gun Number', () => {
  assert.equal(gunAssignmentKey('unit-a', 2), 'unit-a:2');
  assert.notEqual(gunAssignmentKey('unit-a', 2), gunAssignmentKey('unit-b', 2));
});

test('reassignment confirmation names both the previous and replaced assignments', () => {
  const message = buildGunAssignmentConfirmation({
    targetAssignment: {
      firingUnitId: 'unit-b', gunNumber: 2,
      user: { id: 'user-b', displayName: 'Gun B' },
    },
    selectedUser: {
      id: 'user-a', displayName: 'Gun A',
      mapping: {
        scenario: { name: 'Scenario' }, firingUnit: { shortName: 'UNIT A' },
        firingUnitId: 'unit-a', gunNumber: 1,
      },
    },
    unitLabel: 'UNIT B',
    gunNumber: 2,
  });
  assert.match(message, /Gun A/);
  assert.match(message, /UNIT A/);
  assert.match(message, /Gun B/);
  assert.match(message, /GUN #2/);
});
