const test = require('node:test');
const assert = require('node:assert/strict');
const {
  missionRoundContextKey,
  roundMatchesMissionContext,
  scopeMissionRounds,
  withScopedMissionRounds,
} = require('../src/services/missionRoundContext');

const rounds = [
  { id: 'a', firingPointId: 'fp-1', firingUnitId: 'unit-1' },
  { id: 'b', firingPointId: 'fp-2', firingUnitId: 'unit-1' },
  { id: 'c', firingPointId: 'fp-1', firingUnitId: 'unit-2' },
  { id: 'legacy', firingPointId: null, firingUnitId: null },
];

test('uses both firing point and firing unit as the record identity', () => {
  assert.equal(missionRoundContextKey({ firingPointId: 'fp-1', firingUnitId: 'unit-1' }), 'unit-1:fp-1');
  assert.equal(roundMatchesMissionContext(rounds[0], { firingPointId: 'fp-1', firingUnitId: 'unit-1' }), true);
  assert.equal(roundMatchesMissionContext(rounds[2], { firingPointId: 'fp-1', firingUnitId: 'unit-1' }), false);
});

test('does not leak records across point, unit, or legacy contexts', () => {
  assert.deepEqual(
    scopeMissionRounds(rounds, { firingPointId: 'fp-1', firingUnitId: 'unit-1' }).map((round) => round.id),
    ['a'],
  );
  assert.deepEqual(scopeMissionRounds(rounds, {}), []);
});

test('projects a mission with only the selected pair rounds', () => {
  const mission = withScopedMissionRounds(
    { id: 'mission-1', rounds },
    { firingPointId: 'fp-1', firingUnitId: 'unit-2' },
  );
  assert.deepEqual(mission.rounds.map((round) => round.id), ['c']);
});
