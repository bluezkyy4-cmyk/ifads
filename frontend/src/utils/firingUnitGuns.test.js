import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FIRST_GUN_PLATOON,
  SECOND_GUN_PLATOON,
  buildFiringUnitGunRows,
  computeBatteryMvv,
  getFiringUnitGunNumbers,
  serializeFiringUnitGunRows,
} from './firingUnitGuns.js';

test('legacy gun rows receive a stable half-and-half platoon default', () => {
  const rows = buildFiringUnitGunRows(4, [
    { gun: 1, mvv: null },
    { gun: 2, mvv: 2 },
    { gun: 3, mvv: -1 },
    { gun: 4, mvv: 0 },
  ]);
  assert.deepEqual(rows.map((row) => row.platoon), [
    FIRST_GUN_PLATOON,
    FIRST_GUN_PLATOON,
    SECOND_GUN_PLATOON,
    SECOND_GUN_PLATOON,
  ]);
});

test('saved platoons survive normalization by gun number', () => {
  const rows = buildFiringUnitGunRows(3, [
    { gun: 3, platoon: FIRST_GUN_PLATOON },
    { gun: 1, platoon: SECOND_GUN_PLATOON },
  ]);
  assert.equal(rows[0].platoon, SECOND_GUN_PLATOON);
  assert.equal(rows[1].platoon, FIRST_GUN_PLATOON);
  assert.equal(rows[2].platoon, FIRST_GUN_PLATOON);
});

test('blank MVV is displayed blank but serialized and averaged as zero', () => {
  const rows = buildFiringUnitGunRows(4, [
    { gun: 1, mvv: '' },
    { gun: 2, mvv: null },
    { gun: 3, mvv: 4 },
    { gun: 4, mvv: -2 },
  ]);
  assert.equal(rows[0].mvv, '');
  assert.equal(rows[1].mvv, '');
  assert.equal(computeBatteryMvv(rows, 4), 0.5);
  assert.deepEqual(serializeFiringUnitGunRows(rows, 1).map((row) => row.mvv), [0, 0, 4, -2]);
});

test('missing legacy gun rows still participate in the battery average as zero', () => {
  assert.equal(computeBatteryMvv([{ gun: 1, mvv: 4 }], 4), 1);
});

test('sparse physical gun numbers stay stable for a split platoon', () => {
  const unit = {
    gunCount: 3,
    gunMvvs: [
      { gun: 4, mvv: 4, platoon: SECOND_GUN_PLATOON },
      { gun: 5, mvv: 5, platoon: SECOND_GUN_PLATOON },
      { gun: 6, mvv: 6, platoon: SECOND_GUN_PLATOON },
    ],
  };
  assert.deepEqual(getFiringUnitGunNumbers(unit), [4, 5, 6]);
  assert.deepEqual(buildFiringUnitGunRows(3, unit.gunMvvs).map((row) => row.gun), [4, 5, 6]);
  assert.equal(computeBatteryMvv(unit.gunMvvs, unit.gunCount), 5);
});
