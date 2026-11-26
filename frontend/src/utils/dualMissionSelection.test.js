import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveDualSelectedMissionIds } from './dualMissionSelection.js';

test('returns both selected DUAL CFF ids in side order', () => {
  assert.deepEqual(resolveDualSelectedMissionIds({
    left: { missionId: 'cff-left' },
    right: { missionId: 'cff-right' },
  }), ['cff-left', 'cff-right']);
});

test('deduplicates the same CFF selected by both DUAL sides', () => {
  assert.deepEqual(resolveDualSelectedMissionIds({
    left: { missionId: 'cff-shared' },
    right: { missionId: 'cff-shared' },
  }), ['cff-shared']);
});

test('drops empty and stale DUAL CFF selections', () => {
  assert.deepEqual(resolveDualSelectedMissionIds({
    left: { missionId: 'missing' },
    right: { missionId: 'cff-live' },
  }, [{ id: 'cff-live' }]), ['cff-live']);
});
