const test = require('node:test');
const assert = require('node:assert/strict');
const {
  assertDualSpecialGunRoster,
  firingUnitGunRoster,
  validateDualSpecialPairMembers,
} = require('../src/services/dualSpecialCorrection');

test('DUAL Special Correction uses each Unit actual dynamic gun roster', () => {
  assert.deepEqual(firingUnitGunRoster({ gunCount: 4 }), [1, 2, 3, 4]);
  assert.deepEqual(firingUnitGunRoster({ gunCount: 2, gunMvvs: [{ gun: 3 }, { gun: 6 }] }), [3, 6]);
});

test('DUAL Special Correction rejects a partial or phantom gun result set', () => {
  assert.throws(
    () => assertDualSpecialGunRoster({ callSign: 'LEFT', gunCount: 4 }, [{ gun: 1 }, { gun: 2 }, { gun: 3 }]),
    (error) => error.code === 'DUAL_SPECIAL_CORRECTION_GUN_ROSTER_MISMATCH' && error.status === 409,
  );
  assert.deepEqual(
    assertDualSpecialGunRoster({ gunCount: 2 }, [{ gunNumber: 2 }, { gunNumber: 1 }]),
    [1, 2],
  );
});

test('DUAL Special Correction pair requires LEFT and RIGHT with distinct Unit + FP', () => {
  assert.deepEqual(validateDualSpecialPairMembers([
    { workspaceSide: 'LEFT', firingUnitId: 'u1', firingPointId: 'fp1' },
    { workspaceSide: 'RIGHT', firingUnitId: 'u2', firingPointId: 'fp2' },
  ]), { valid: true, code: '' });
  assert.equal(validateDualSpecialPairMembers([
    { workspaceSide: 'LEFT', firingUnitId: 'u1', firingPointId: 'fp1' },
    { workspaceSide: 'RIGHT', firingUnitId: 'u1', firingPointId: 'fp2' },
  ]).code, 'DUAL_SPECIAL_CORRECTION_DISTINCT_UNITS_REQUIRED');
});
