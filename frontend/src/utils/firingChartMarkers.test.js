import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DIMMED_FIRING_POINT_COLOR,
  OBSERVER_MARKER_DOT_RADIUS,
  OBSERVER_MARKER_HALF_SIZE,
  getObserverTrianglePoints,
  resolveDualFiringPointPlotColor,
} from './firingChartMarkers.js';

test('observer marker is an upright 20 by 20 triangle centered on the plotted coordinate', () => {
  const points = getObserverTrianglePoints(120, 80);

  assert.deepEqual(points, [
    { x: 120, y: 70 },
    { x: 110, y: 90 },
    { x: 130, y: 90 },
  ]);
  assert.equal(Math.max(...points.map((point) => point.x)) - Math.min(...points.map((point) => point.x)), 20);
  assert.equal(Math.max(...points.map((point) => point.y)) - Math.min(...points.map((point) => point.y)), 20);
  assert.equal(OBSERVER_MARKER_HALF_SIZE, 10);
  assert.equal(OBSERVER_MARKER_DOT_RADIUS, 1);
});

test('observer marker falls back to the standard size for an invalid override', () => {
  assert.deepEqual(getObserverTrianglePoints(0, 0, 0), [
    { x: 0, y: -10 },
    { x: -10, y: 10 },
    { x: 10, y: 10 },
  ]);
});

test('DUAL keeps every non-active firing point gray even when a unit color exists', () => {
  assert.equal(resolveDualFiringPointPlotColor({
    isActive: false,
    colorOverride: '',
    fallbackColor: '#ffb380',
  }), DIMMED_FIRING_POINT_COLOR);
});

test('DUAL keeps the side color for an active firing point', () => {
  assert.equal(resolveDualFiringPointPlotColor({
    isActive: true,
    colorOverride: '#38bdf8',
    fallbackColor: '#ffb380',
  }), '#38bdf8');
});
