import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatMissionCffRouteLabel,
  getMissionCffRouteLabels,
} from './cffRouteLabel.js';

test('formats destination and source Call Signs for a CFF record', () => {
  assert.equal(formatMissionCffRouteLabel({
    cff: {
      destination: { id: 'fdc-1', callSign: 'มว.1' },
      observer: { id: 'observer-1', callSign: 'ต.1' },
    },
  }), 'มว.1 จาก ต.1');
});

test('prefers current Scenario labels over stale embedded CFF labels', () => {
  const mission = {
    destinationFireStationId: 'fdc-1',
    cff: {
      destination: { id: 'fdc-1', callSign: 'มว.เดิม' },
      observer: { id: 'observer-1', callSign: 'ต.เดิม' },
    },
  };

  assert.deepEqual(getMissionCffRouteLabels(mission, {
    fireStations: [{ id: 'fdc-1', callSign: 'มว.1' }],
    observers: [{ id: 'observer-1', callSign: 'ต.1' }],
  }), {
    destination: 'มว.1',
    source: 'ต.1',
  });
});

test('falls back to available entity names for legacy CFF data', () => {
  assert.equal(formatMissionCffRouteLabel({
    cff: {
      destination: { unitName: 'ศอย.ร้อย' },
      observer: { shortName: 'ผตน.1' },
    },
  }), 'ศอย.ร้อย จาก ผตน.1');
});

test('keeps route structure visible when one endpoint is missing', () => {
  assert.equal(formatMissionCffRouteLabel({
    cff: { observer: { callSign: 'ต.1' } },
  }), '— จาก ต.1');
});
