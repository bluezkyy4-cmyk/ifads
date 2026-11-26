import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getGunlineEndOfMissionUiState,
  isGunlineEndOfMission,
  isGunlineEndOfMissionError,
} from './gunlineEndOfMission.js';

test('uses the exact command projection for Gun EOM state', () => {
  assert.equal(isGunlineEndOfMission({ endOfMission: true }), true);
  assert.equal(isGunlineEndOfMission({ endOfMission: false, missionStatus: 'END_OF_MISSION' }), false);
  assert.equal(isGunlineEndOfMission({ missionStatus: 'END_OF_MISSION' }), false);
});

test('recognizes the server EOM race guard', () => {
  assert.equal(isGunlineEndOfMissionError({
    response: { data: { code: 'GUNLINE_END_OF_MISSION' } },
  }), true);
  assert.equal(isGunlineEndOfMissionError({
    response: { data: { code: 'GUNLINE_ACTIVE_FP_MISMATCH' } },
  }), false);
});

test('keeps the Gun screen and Record visible during EOM while hiding status actions', () => {
  assert.deepEqual(getGunlineEndOfMissionUiState({ endOfMission: true }), {
    active: true,
    blocksScreen: false,
    canViewRecord: true,
    canMutateStatus: false,
    showStatusControls: false,
  });
  assert.deepEqual(getGunlineEndOfMissionUiState({ endOfMission: false }), {
    active: false,
    blocksScreen: false,
    canViewRecord: true,
    canMutateStatus: true,
    showStatusControls: true,
  });
});
