import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FIRING_CHART_MAX_ZOOM,
  FIRING_CHART_MIN_ZOOM,
  clampFiringChartZoom,
  panFiringChartViewport,
  pinchFiringChartZoom,
  scaleFiringChartZoom,
} from './firingChartViewport.js';

test('clamps Observer chart zoom and supports button scaling', () => {
  assert.equal(clampFiringChartZoom(99), FIRING_CHART_MAX_ZOOM);
  assert.equal(clampFiringChartZoom(0.01), FIRING_CHART_MIN_ZOOM);
  assert.equal(scaleFiringChartZoom(1, 1.25), 1.25);
});

test('derives pinch zoom from the two-pointer distance', () => {
  assert.equal(pinchFiringChartZoom(1, 100, 150), 1.5);
  assert.equal(pinchFiringChartZoom(2, 100, 25), FIRING_CHART_MIN_ZOOM);
});

test('converts a screen drag into grid pan offsets', () => {
  assert.deepEqual(
    panFiringChartViewport({ e: 2, n: -1 }, 100, -50, 50),
    { e: 0, n: -2 },
  );
});
