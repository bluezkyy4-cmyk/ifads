import test from 'node:test';
import assert from 'node:assert/strict';
import {
  missionRoundContextKey,
  scopeMissionRounds,
  withScopedMissionRounds,
} from './missionRoundContext.js';

const rounds = [
  { id: 'fp1-u1', firingPointId: 'fp-1', firingUnitId: 'unit-1' },
  { id: 'fp2-u1', firingPointId: 'fp-2', firingUnitId: 'unit-1' },
  { id: 'fp1-u2', firingPointId: 'fp-1', firingUnitId: 'unit-2' },
];

test('builds a stable unit and firing-point context key', () => {
  assert.equal(missionRoundContextKey({ firingPointId: 'fp-1', firingUnitId: 'unit-1' }), 'unit-1:fp-1');
  assert.equal(missionRoundContextKey({ firingPointId: 'fp-1' }), '');
});

test('separates records for a different firing point or firing unit', () => {
  assert.deepEqual(
    scopeMissionRounds(rounds, { firingPointId: 'fp-1', firingUnitId: 'unit-1' }).map((round) => round.id),
    ['fp1-u1'],
  );
  assert.deepEqual(
    withScopedMissionRounds({ id: 'mission', rounds }, { firingPointId: 'fp-1', firingUnitId: 'unit-2' }).rounds,
    [rounds[2]],
  );
});

test('treats the same target at a different firing point as a distinct execution record', () => {
  const sameTargetRounds = [
    {
      id: 'aa1050-unit473-fp473',
      targetNumber: 'AA1050',
      firingUnitId: 'unit-473-mortar-2',
      firingPointId: 'fp-473',
    },
    {
      id: 'aa1050-unit473-fp472',
      targetNumber: 'AA1050',
      firingUnitId: 'unit-473-mortar-2',
      firingPointId: 'fp-472',
    },
  ];

  assert.deepEqual(
    scopeMissionRounds(sameTargetRounds, {
      firingUnitId: 'unit-473-mortar-2',
      firingPointId: 'fp-473',
    }).map((round) => round.id),
    ['aa1050-unit473-fp473'],
  );
  assert.deepEqual(
    scopeMissionRounds(sameTargetRounds, {
      firingUnitId: 'unit-473-mortar-2',
      firingPointId: 'fp-472',
    }).map((round) => round.id),
    ['aa1050-unit473-fp472'],
  );
});
