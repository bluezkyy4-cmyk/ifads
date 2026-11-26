const test = require('node:test');
const assert = require('node:assert/strict');
const {
  missionStatusAfterEomCancellation,
  previousMissionStatusForEom,
  resolveEndOfMissionLifecycle,
  uniqueEomContexts,
} = require('../src/services/endOfMission');

const eom = (id, firingUnitId, firingPointId, previousMissionStatus) => ({
  id,
  firingUnitId,
  firingPointId,
  corrections: { fireType: 'จบภารกิจ', previousMissionStatus },
});

test('inherits the original pre-EOM status when another pair reaches EOM', () => {
  assert.equal(previousMissionStatusForEom({
    missionStatus: 'END_OF_MISSION',
    rounds: [eom('a', 'unit-a', 'fp-a', 'ADJUSTING')],
    hasIssuedFireOrder: true,
    hasSetup: true,
  }), 'ADJUSTING');
});

test('keeps mission EOM while another exact pair EOM remains', () => {
  assert.equal(missionStatusAfterEomCancellation({
    remainingEomRounds: [eom('b', 'unit-b', 'fp-b', 'ADJUSTING')],
    deletedEomRounds: [eom('a', 'unit-a', 'fp-a', 'ADJUSTING')],
  }), 'END_OF_MISSION');
});

test('restores stored status and falls back for legacy EOM rows', () => {
  assert.equal(missionStatusAfterEomCancellation({
    deletedEomRounds: [eom('a', 'unit-a', 'fp-a', 'FFE')],
  }), 'FFE');
  assert.equal(missionStatusAfterEomCancellation({
    deletedEomRounds: [eom('legacy', 'unit-a', 'fp-a')],
    hasIssuedFireOrder: true,
    hasSetup: true,
  }), 'FIRE_ORDER_ISSUED');
});

test('returns unique remaining Unit and FP EOM contexts', () => {
  assert.deepEqual(uniqueEomContexts([
    eom('a', 'unit-a', 'fp-a'),
    eom('a2', 'unit-a', 'fp-a'),
    eom('b', 'unit-b', 'fp-a'),
  ]), [
    { firingPointId: 'fp-a', firingUnitId: 'unit-a' },
    { firingPointId: 'fp-a', firingUnitId: 'unit-b' },
  ]);
});

test('resolves an exact issued Mass Fire member to both group contexts', () => {
  const massFire = {
    groupId: 'group-1',
    higherFireStationId: 'fdc-high',
    members: [
      { firingUnitId: 'unit-a', firingPointId: 'fp-a' },
      { firingUnitId: 'unit-b', firingPointId: 'fp-b' },
    ],
  };
  const mission = {
    fireOrder: { massFire },
    firingPointSetups: [
      {
        firingUnitId: 'unit-a',
        firingPointId: 'fp-a',
        controls: { issuedFireOrder: { massFire } },
      },
      {
        firingUnitId: 'unit-b',
        firingPointId: 'fp-b',
        controls: { issuedFireOrder: { massFire } },
      },
    ],
  };

  assert.deepEqual(resolveEndOfMissionLifecycle(mission, {
    firingUnitId: 'unit-b',
    firingPointId: 'fp-b',
  }), {
    eomScope: 'GROUP',
    massFireGroupId: 'group-1',
    higherFireStationId: 'fdc-high',
    contexts: [
      { firingPointId: 'fp-a', firingUnitId: 'unit-a' },
      { firingPointId: 'fp-b', firingUnitId: 'unit-b' },
    ],
  });
});

test('keeps ordinary issued orders pair-scoped', () => {
  assert.deepEqual(resolveEndOfMissionLifecycle({
    firingPointSetups: [{
      firingUnitId: 'unit-a',
      firingPointId: 'fp-a',
      controls: { issuedFireOrder: { targetNumber: 'AA1001' } },
    }],
  }, { firingUnitId: 'unit-a', firingPointId: 'fp-a' }), {
    eomScope: 'PAIR',
    massFireGroupId: null,
    higherFireStationId: null,
    contexts: [{ firingPointId: 'fp-a', firingUnitId: 'unit-a' }],
  });
});

test('rejects incomplete Mass Fire EOM metadata before any lifecycle write', () => {
  assert.throws(() => resolveEndOfMissionLifecycle({
    firingPointSetups: [{
      firingUnitId: 'unit-a',
      firingPointId: 'fp-a',
      controls: {
        issuedFireOrder: {
          massFire: {
            groupId: 'group-1',
            higherFireStationId: 'fdc-high',
            members: [{ firingUnitId: 'unit-a', firingPointId: 'fp-a' }],
          },
        },
      },
    }],
  }, { firingUnitId: 'unit-a', firingPointId: 'fp-a' }), (error) => (
    error?.status === 409 && error?.code === 'MASS_FIRE_EOM_CONTEXT_INVALID'
  ));
});
