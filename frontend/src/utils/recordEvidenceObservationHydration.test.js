import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRecordEvidenceOpenState,
  mergeRecordEvidenceDrafts,
  normalizeSavedTimeObservation,
} from './recordEvidenceObservationHydration.js';

test('reads canonical and legacy saved time observations', () => {
  assert.deepEqual(normalizeSavedTimeObservation({ burstHeightType: 'ท' }), { type: 'ท', value: '' });
  assert.deepEqual(
    normalizeSavedTimeObservation({ burstHeightType: 'อ', burstHeightValue: 20 }),
    { type: 'อ', value: 20 },
  );
  assert.deepEqual(normalizeSavedTimeObservation({ burstHeight: 'อ 15' }), { type: 'อ', value: '15' });
  assert.deepEqual(normalizeSavedTimeObservation({ observedBurst: 0 }), { type: 'ท', value: '' });
  assert.deepEqual(normalizeSavedTimeObservation({ observerObservedBurst: 30 }), { type: 'อ', value: 30 });
});

test('hydrates each shot and selects the latest four complete saved time observations', () => {
  const state = buildRecordEvidenceOpenState({
    timeRecords: [
      { key: 'shot-7', defaultType: '', defaultValue: '' },
      { key: 'shot-8', defaultType: 'ท', defaultValue: '' },
      { key: 'shot-9', defaultType: 'ท', defaultValue: '' },
      { key: 'shot-10', defaultType: 'ท', defaultValue: '' },
      { key: 'shot-11', defaultType: 'อ', defaultValue: 20 },
    ],
  });

  assert.deepEqual(state.timeShotDrafts['shot-8'], { type: 'ท', value: '' });
  assert.deepEqual(state.timeShotDrafts['shot-11'], { type: 'อ', value: 20 });
  assert.deepEqual(state.selectedTimeShotKeys, ['shot-8', 'shot-9', 'shot-10', 'shot-11']);
});

test('fills late saved values without replacing an in-progress user edit', () => {
  assert.deepEqual(
    mergeRecordEvidenceDrafts(
      { 'shot-11': { type: '', value: '25' } },
      { 'shot-11': { type: 'อ', value: '20' }, 'shot-10': { type: 'ท', value: '' } },
    ),
    {
      'shot-11': { type: 'อ', value: '25' },
      'shot-10': { type: 'ท', value: '' },
    },
  );
});
