const test = require('node:test');
const assert = require('node:assert/strict');
const {
  canMoveGunUserMapping,
  publicGunUser,
  validateGunNumberForUnit,
} = require('../src/services/gunUserAssignments');

test('validates Gun Number against the configured Firing Unit count', () => {
  assert.deepEqual(validateGunNumberForUnit(4, 4), {
    gunNumber: 4,
    maxGunNumber: 4,
    allowedGunNumbers: [1, 2, 3, 4],
    valid: true,
  });
  assert.equal(validateGunNumberForUnit(5, 4).valid, false);
  assert.equal(validateGunNumberForUnit('1.5', 4).valid, false);
});

test('validates sparse physical Gun Numbers for a split platoon unit', () => {
  const platoon = { gunCount: 3, gunMvvs: [{ gun: 4 }, { gun: 5 }, { gun: 6 }] };
  assert.equal(validateGunNumberForUnit(5, platoon).valid, true);
  assert.equal(validateGunNumberForUnit(2, platoon).valid, false);
});

test('ADMIN may move across scenarios while FDO and XO remain scenario scoped', () => {
  const mapping = { scenarioId: 'scenario-a', active: true };
  assert.equal(canMoveGunUserMapping({ role: 'ADMIN', scenarioId: 'scenario-b', mapping }), true);
  assert.equal(canMoveGunUserMapping({ role: 'FDO', scenarioId: 'scenario-b', mapping }), false);
  assert.equal(canMoveGunUserMapping({ role: 'XO', scenarioId: 'scenario-a', mapping }), true);
  assert.equal(canMoveGunUserMapping({ role: 'XO', scenarioId: 'scenario-b', mapping: { ...mapping, active: false } }), true);
});

test('public Gun User exposes only the active operational mapping', () => {
  const user = publicGunUser({
    id: 'gun-user', username: 'gun1', displayName: 'Gun One', role: 'GUN', status: 'APPROVED',
    gunlineDeviceMappings: [{
      id: 'mapping-1', scenarioId: 'scenario-a', firingUnitId: 'unit-a', gunNumber: 2, active: true,
      scenario: { id: 'scenario-a', name: 'Scenario A' },
      firingUnit: { id: 'unit-a', unitName: 'Unit A' },
    }],
  });
  assert.equal(user.mapping.gunNumber, 2);
  assert.equal(user.mapping.firingUnit.unitName, 'Unit A');
  assert.equal('passwordHash' in user, false);
});
