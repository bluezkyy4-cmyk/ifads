import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDualLinearAimpoints,
  dualSpecialGunRoster,
  getDualSpecialReadiness,
  resolveDualSpecialFormationOrder,
} from './dualSpecialCorrection.js';

const mission = {
  id: 'm1',
  cff: { targetEasting: 5000, targetNorthing: 6000 },
};

function member(side, unitId, pointId, easting, northing, gunCount = 6) {
  return {
    side,
    unit: { id: unitId, gunCount },
    firingPoint: { id: pointId, easting, northing, azimuthOfLay: 1200 },
    mission,
    workspaceMode: 'control',
    primaryCharge: '6',
    computationSnapshot: { controls: { charge: '6' } },
  };
}

test('orders DUAL formations left to right while facing the common target', () => {
  const rightPanel = member('RIGHT', 'u2', 'fp2', 5010, 5900);
  const leftPanel = member('LEFT', 'u1', 'fp1', 4990, 5900);
  const ordered = resolveDualSpecialFormationOrder([rightPanel, leftPanel], mission);
  assert.equal(ordered[0].unit.id, 'u1');
  assert.equal(ordered[0].plotSide, 'LEFT');
  assert.equal(ordered[1].unit.id, 'u2');
  assert.equal(ordered[1].plotSide, 'RIGHT');
});

test('builds one linear aimpoint sequence across dynamic N plus M rosters', () => {
  const ordered = resolveDualSpecialFormationOrder([
    member('LEFT', 'u1', 'fp1', 4990, 5900, 4),
    member('RIGHT', 'u2', 'fp2', 5010, 5900, 6),
  ], mission);
  const result = buildDualLinearAimpoints({
    orderedMembers: ordered,
    mission,
    targetAttitude: 1600,
    targetLength: 180,
    lethalRadius: 30,
  });
  assert.equal(Object.keys(result['u1:fp1']).length, 4);
  assert.equal(Object.keys(result['u2:fp2']).length, 6);
  const offsets = [
    ...Object.values(result['u1:fp1']),
    ...Object.values(result['u2:fp2']),
  ].map((row) => row.offset);
  assert.deepEqual(offsets, [-90, -70, -50, -30, -10, 10, 30, 50, 70, 90]);
});

test('uses the DUAL Linear Target defaults of 400m length and 30m lethal radius', () => {
  const ordered = resolveDualSpecialFormationOrder([
    member('LEFT', 'u1', 'fp1', 4990, 5900, 2),
    member('RIGHT', 'u2', 'fp2', 5010, 5900, 2),
  ], mission);
  const result = buildDualLinearAimpoints({
    orderedMembers: ordered,
    mission,
    targetAttitude: 1600,
  });
  const points = [
    ...Object.values(result['u1:fp1']),
    ...Object.values(result['u2:fp2']),
  ];

  assert.deepEqual(points.map((row) => row.offset), [-45, -15, 15, 45]);
  assert.ok(points.every((row) => row.radius === 15));
});

test('uses saved gun numbers only when they cover the configured roster', () => {
  assert.deepEqual(dualSpecialGunRoster({ gunCount: 3, gunMvvs: [{ gun: 2 }, { gun: 4 }, { gun: 7 }] }), [2, 4, 7]);
  assert.deepEqual(dualSpecialGunRoster({ gunCount: 3, gunMvvs: [{ gun: 2 }] }), [1, 2, 3]);
  assert.deepEqual(dualSpecialGunRoster({ gunCount: 3, gunMvvs: [{ gun: 4 }, { gun: 5 }, { gun: 6 }] }), [4, 5, 6]);
});

test('blocks Special Correction when DUAL panels select different CFF records', () => {
  const left = member('LEFT', 'u1', 'fp1', 4990, 5900);
  const right = { ...member('RIGHT', 'u2', 'fp2', 5010, 5900), mission: { ...mission, id: 'm2' } };
  const state = getDualSpecialReadiness({ members: [left, right] });
  assert.equal(state.ready, false);
  assert.equal(state.mismatch, true);
  assert.match(state.reason, /CFF MISMATCH/);
});

