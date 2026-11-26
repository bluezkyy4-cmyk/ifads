import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveRepeatFireGunCount, resolveRoundFiringGunCount } from './repeatFireAmmo.js';

const round = (fireType, recordKind = 'correction') => ({ corrections: { fireType, recordKind } });

test('repeat fire after adjustment expends one gun round', () => {
  assert.equal(resolveRepeatFireGunCount([round('ปรับการยิง'), round('ยิงซ้ำ')], 1, 4), 1);
});

test('repeat fire after fire for effect expends the battery gun count', () => {
  assert.equal(resolveRepeatFireGunCount([round('ยิงหาผล'), round('ยิงซ้ำ')], 1, 6), 6);
});

test('first correction repeat inherits the initial Fire Order firing scope', () => {
  assert.equal(resolveRepeatFireGunCount([round('ยิงซ้ำ')], 0, 4, 4), 4);
  assert.equal(resolveRoundFiringGunCount([round('ยิงซ้ำ')], 0, 4, 4), 4);
});

test('fire for effect uses every gun while adjustment remains a single-gun shot', () => {
  assert.equal(resolveRoundFiringGunCount([round('ยิงหาผล')], 0, 4), 4);
  assert.equal(resolveRoundFiringGunCount([round('ยิงหาผล')], 0, 6), 6);
  assert.equal(resolveRoundFiringGunCount([round('ปรับการยิง')], 0, 4), 1);
});

test('repeat chains inherit the original firing scope and skip observations', () => {
  const records = [
    round('ยิงหาผล'),
    round('ปรับการยิง', 'observation'),
    round('ยิงซ้ำ'),
    round('ยิงซ้ำ'),
  ];
  assert.equal(resolveRepeatFireGunCount(records, 2, 4), 4);
});
