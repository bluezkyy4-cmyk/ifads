import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDualWorkspaceSnapshot,
  normalizeDualFocusedSide,
  normalizeDualWorkspaceSide,
} from './dualWorkspaceState.js';

test('DUAL persistence retains the visible Unit, FP, CFF, list, charge, mode, and focused side', () => {
  const snapshot = buildDualWorkspaceSnapshot({
    left: {
      unitId: 'u-left',
      fireStationId: 'fdc-left',
      ownerUserId: 'owner-left',
      firingPointId: 'fp-left',
      missionId: 'mission-left',
      targetPositionId: '',
      listMode: 'cff',
      primaryCharge: 'CHG 5',
      workspaceMode: 'control',
    },
    right: {
      unitId: 'u-right',
      fireStationId: 'fdc-right',
      ownerUserId: 'owner-right',
      firingPointId: 'fp-right',
      missionId: '',
      targetPositionId: 'target-right',
      listMode: 'target',
      primaryCharge: '7',
      workspaceMode: 'mirror',
    },
  }, 'right');

  assert.equal(snapshot.focusedSide, 'right');
  assert.deepEqual(snapshot.left, {
    unitId: 'u-left', fireStationId: 'fdc-left', ownerUserId: 'owner-left',
    firingPointId: 'fp-left', missionId: 'mission-left', targetPositionId: '',
    primaryCharge: 'CHG 5', listMode: 'cff', workspaceMode: 'control',
  });
  assert.deepEqual(snapshot.right, {
    unitId: 'u-right', fireStationId: 'fdc-right', ownerUserId: 'owner-right',
    firingPointId: 'fp-right', missionId: '', targetPositionId: 'target-right',
    primaryCharge: '7', listMode: 'target', workspaceMode: 'mirror',
  });
});

test('DUAL persistence rejects unknown modes and focus values without discarding identifiers', () => {
  assert.deepEqual(normalizeDualWorkspaceSide({ missionId: 42, listMode: 'other', workspaceMode: 'other' }), {
    unitId: '', fireStationId: '', ownerUserId: '', firingPointId: '',
    missionId: '42', targetPositionId: '', primaryCharge: '',
    listMode: 'cff', workspaceMode: 'control',
  });
  assert.equal(normalizeDualFocusedSide('unknown'), 'left');
});
