import test from 'node:test';
import assert from 'node:assert/strict';
import {
  captureComputationSnapshot,
  computationSnapshotFingerprint,
  massFireWorkspaceFingerprint,
} from './computationSnapshot.js';

test('snapshot fingerprint ignores capture time but retains operational values', () => {
  const first = { missionId: 'm1', capturedAt: '2026-01-01T00:00:00.000Z', values: { qe: 321 } };
  const second = { ...first, capturedAt: '2026-01-01T00:00:10.000Z' };
  assert.equal(computationSnapshotFingerprint(first), computationSnapshotFingerprint(second));
  assert.notEqual(
    computationSnapshotFingerprint(first),
    computationSnapshotFingerprint({ ...second, values: { qe: 322 } }),
  );
});

test('mass-fire workspace fingerprint stays stable across live capture timestamps', () => {
  const base = {
    side: 'left',
    context: { unitId: 'u1', firingPointId: 'fp1', missionId: 'm1' },
    computationSnapshot: { missionId: 'm1', capturedAt: '2026-01-01T00:00:00.000Z', values: { qe: 321 } },
  };
  assert.equal(
    massFireWorkspaceFingerprint(base),
    massFireWorkspaceFingerprint({
      ...base,
      computationSnapshot: { ...base.computationSnapshot, capturedAt: '2026-01-01T00:00:10.000Z' },
    }),
  );
});

test('capture time is added only when a live snapshot is issued or saved', () => {
  const live = { missionId: 'm1', values: { qe: 321 } };
  const captured = captureComputationSnapshot(live, '2026-11-23T08:15:00.000Z');
  assert.equal(live.capturedAt, undefined);
  assert.equal(captured.capturedAt, '2026-11-23T08:15:00.000Z');
});

