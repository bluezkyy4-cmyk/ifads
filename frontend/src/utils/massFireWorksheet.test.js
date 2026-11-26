import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMassFireComputedValues,
  buildMassFireDisplayRows,
  isMassFireMemberOrder,
} from './massFireWorksheet.js';

test('pads a Mass Fire member record surface to thirteen equal tracks', () => {
  const rows = buildMassFireDisplayRows([{ key: 'initial' }, { key: 'round-2' }]);
  assert.equal(rows.length, 13);
  assert.deepEqual(rows.slice(0, 2).map((row) => row.key), ['initial', 'round-2']);
  assert.equal(rows[12].kind, 'EMPTY');
});

test('keeps virtual record rows beyond the thirteen-row viewport', () => {
  const source = Array.from({ length: 15 }, (_, index) => ({ key: `row-${index}` }));
  assert.equal(buildMassFireDisplayRows(source), source);
});

test('requires both DF and QE before preparing a Mass Fire computed snapshot', () => {
  assert.equal(buildMassFireComputedValues({ newDf: 5837, newQe: null }), null);
  assert.deepEqual(buildMassFireComputedValues({
    newDf: 5837,
    newQe: 439,
    newChartRange: 6810,
    isTimeRound: false,
  }), {
    newOtlDir: null,
    newChartRange: 6810,
    newAdjRange: null,
    newTableFRange: null,
    newChtDf: null,
    newDrift: null,
    newEl: null,
    newQe: 439,
    newDf: 5837,
    newFsCorr: null,
    newFsToFire: null,
    hobCorr: null,
    totalSite: null,
    adjSite: null,
    adjQe: null,
    isTimeRound: false,
  });
});

test('detects only a Mass Fire member Fire Order', () => {
  assert.equal(isMassFireMemberOrder({ massFire: { groupId: 'g-1', role: 'MEMBER' } }), true);
  assert.equal(isMassFireMemberOrder({ massFire: { groupId: 'g-1', role: 'HIGHER' } }), false);
});
