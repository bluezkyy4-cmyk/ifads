const test = require('node:test');
const assert = require('node:assert/strict');
const {
  actualRoundAmmoCount,
  patchWorksheetRepeatFireAmmo,
  resolveRepeatFireGunCount,
} = require('../src/services/repeatFireAmmo');

const round = (roundSeq, fireType, count = 1, recordKind = 'correction') => ({
  roundSeq,
  corrections: { fireType, recordKind },
  ammo: { count },
});

test('resolves repeat ammunition from the previous effective firing scope', () => {
  const adjustment = [round(1, 'ปรับการยิง'), round(2, 'ยิงซ้ำ')];
  const effect = [round(1, 'ยิงหาผล'), round(2, 'ยิงซ้ำ'), round(3, 'ยิงซ้ำ')];
  assert.equal(resolveRepeatFireGunCount(adjustment, 1, 4), 1);
  assert.equal(resolveRepeatFireGunCount(effect, 1, 6), 6);
  assert.equal(resolveRepeatFireGunCount(effect, 2, 6), 6);
});

test('fire for effect stores rounds per gun but expends the full firing unit total', () => {
  const records = [round(1, 'ยิงหาผล', 1)];
  assert.equal(actualRoundAmmoCount(records[0], records, 0, 4), 4);
  assert.equal(actualRoundAmmoCount(round(1, 'ยิงหาผล', 2), records, 0, 4), 8);
  assert.equal(actualRoundAmmoCount(round(1, 'ปรับการยิง', 1), records, 0, 4), 1);
});

test('first correction repeat inherits the initial Fire Order firing scope', () => {
  const records = [round(1, 'ยิงซ้ำ', 3)];
  assert.equal(resolveRepeatFireGunCount(records, 0, 4, 4), 4);
  assert.equal(actualRoundAmmoCount(records[0], records, 0, 4, 4), 12);
  const patched = patchWorksheetRepeatFireAmmo({ 121: '④' }, records, 4, 4);
  assert.equal(patched[158], '⑯');
});

test('patches only cumulative worksheet ammunition count cells', () => {
  const source = { 121: '①', 144: 'keep', 158: '②', 174: '③', 999: 'untouched' };
  const rounds = [round(1, 'ปรับการยิง'), round(2, 'ยิงซ้ำ', 2)];
  const patched = patchWorksheetRepeatFireAmmo(source, rounds, 4);
  assert.equal(patched[158], '②');
  assert.equal(patched[174], '④');
  assert.equal(patched[144], 'keep');
  assert.equal(patched[999], 'untouched');
});
