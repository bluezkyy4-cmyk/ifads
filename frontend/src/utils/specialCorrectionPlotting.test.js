import test from 'node:test';
import assert from 'node:assert/strict';
import {
  convertFrameOffset,
  resolvePlotToTarget,
} from './specialCorrectionPlotting.js';

test('DUAL plotting rail overrides the hidden panel plotting state', () => {
  assert.equal(resolvePlotToTarget(false, true), true);
  assert.equal(resolvePlotToTarget(true, false), false);
  assert.equal(resolvePlotToTarget(true, null), true);
});

test('converts a dragged burst from the shared GTL frame into each unit GTL frame', () => {
  assert.deepEqual(convertFrameOffset({ range: 100, lateral: 0 }, 0, 1600), {
    range: 0,
    lateral: 100,
  });
  assert.deepEqual(convertFrameOffset({ range: 0, lateral: 100 }, 0, 1600), {
    range: -100,
    lateral: 0,
  });
  assert.deepEqual(convertFrameOffset({ range: 75, lateral: -20 }, 900, 900), {
    range: 75,
    lateral: -20,
  });
});
