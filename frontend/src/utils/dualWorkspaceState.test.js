import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDualWorkspaceSnapshot,
  normalizeDualFocusedSide,
  normalizeDualWorkspaceSide,
  validateDualWorkspaceSelections,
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

test('DUAL restore clears a stale sibling-branch station and all dependent context', () => {
  const scenario = {
    fireStations: [
      { id: 'fdc-472', ownerUserIds: ['btryfdc'], firingUnitIds: ['unit-472'] },
      { id: 'fdc-473', ownerUserIds: ['fdo-473'], firingUnitIds: ['unit-473'] },
    ],
    firingUnits: [
      { id: 'unit-472', fireStationId: 'fdc-472' },
      { id: 'unit-473', fireStationId: 'fdc-473' },
    ],
    firingPoints: [{ id: 'fp-473' }],
    fdcHierarchyEdges: [],
  };
  const stale = {
    left: {
      fireStationId: 'fdc-473',
      ownerUserId: 'fdo-473',
      unitId: 'unit-473',
      firingPointId: 'fp-473',
      missionId: 'mission-473',
      targetPositionId: 'target-473',
      primaryCharge: '5',
      listMode: 'target',
      workspaceMode: 'mirror',
    },
    right: { fireStationId: 'fdc-472' },
  };

  const valid = validateDualWorkspaceSelections(stale, scenario, { id: 'btryfdc', role: 'FDO' });
  assert.deepEqual(valid.left, normalizeDualWorkspaceSide());
  assert.equal(valid.right.fireStationId, 'fdc-472');
  assert.equal(valid.right.unitId, '');
  assert.equal(valid.right.workspaceMode, 'control');
});
