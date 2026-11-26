import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getFireStationOwnerIds,
  getFireStationOwners,
  getFireStationMatchedUserId,
  normalizeFdcWorkspacePayload,
  resolveMirroredWorkspaceContext,
  shouldApplyFdcWorkspaceUpdate,
} from './fdoWorkspace.js';

test('normalizes a DUAL workspace without persisting transient UI state', () => {
  assert.deepEqual(normalizeFdcWorkspacePayload({
    sourceMode: 'dual',
    sourceSide: 'left',
    state: { unitId: 'u1', firingPointId: 'fp1', missionId: 'm1', listMode: 'target', draft: 'omit' },
  }), {
    sourceMode: 'DUAL',
    sourceSide: 'LEFT',
    state: { unitId: 'u1', firingPointId: 'fp1', missionId: 'm1', targetPositionId: null, listMode: 'target' },
  });
});

test('accepts only a newer workspace revision', () => {
  assert.equal(shouldApplyFdcWorkspaceUpdate({ revision: 4 }, { userId: 'f1', revision: 4 }), false);
  assert.equal(shouldApplyFdcWorkspaceUpdate({ revision: 4 }, { userId: 'f1', revision: 5 }), true);
});

test('resolves only canonical entities that still exist in the scenario', () => {
  const scenario = {
    firingUnits: [{ id: 'u1' }],
    firingPoints: [{ id: 'fp1' }],
    positions: [{ id: 't1', type: 'TARGET' }],
  };
  assert.deepEqual(resolveMirroredWorkspaceContext({
    state: { unitId: 'u1', firingPointId: 'fp1', missionId: 'missing', targetPositionId: 't1', listMode: 'target' },
  }, scenario, []), {
    unitId: 'u1', firingPointId: 'fp1', missionId: '', targetPositionId: 't1', listMode: 'target',
  });
});

test('resolves the user matched to an FDC from either relation shape', () => {
  assert.equal(getFireStationMatchedUserId({ matchedUserId: 'f1' }), 'f1');
  assert.equal(getFireStationMatchedUserId({ matchedUser: { id: 'f2' } }), 'f2');
});

test('keeps multi-owner stations explicit instead of choosing an implicit mirror owner', () => {
  const station = {
    ownerUserIds: ['f1', 'f2'],
    owners: [
      { id: 'f1', role: 'FDO', displayName: 'One' },
      { id: 'f2', role: 'COMPUTER', displayName: 'Two' },
    ],
  };
  assert.deepEqual(getFireStationOwnerIds(station), ['f1', 'f2']);
  assert.equal(getFireStationOwners(station).length, 2);
  assert.equal(getFireStationMatchedUserId(station), '');
});
