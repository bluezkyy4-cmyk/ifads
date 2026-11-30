import test from 'node:test';
import assert from 'node:assert/strict';
import { layoutM17Labels } from './m17PlotLayout.js';

test('fans overlapping M17 labels without moving their plotted anchors', () => {
  const labels = layoutM17Labels([
    { id: 'LEFT:1', text: 'L1', anchorX: 180, anchorY: 180 },
    { id: 'RIGHT:1', text: 'R1', anchorX: 180, anchorY: 180 },
    { id: 'LEFT:2', text: 'L2', anchorX: 181, anchorY: 180 },
  ]);

  assert.equal(labels.length, 3);
  assert.deepEqual(labels.map((item) => [item.anchorX, item.anchorY]), [
    [180, 180],
    [180, 180],
    [181, 180],
  ]);
  assert.equal(new Set(labels.map((item) => `${item.x}:${item.y}`)).size, 3);
  assert.ok(labels.some((item) => item.displaced));
});

test('M17 label layout is deterministic and stays inside the viewBox', () => {
  const source = Array.from({ length: 8 }, (_, index) => ({
    id: `PAIR:${index + 1}`,
    text: `R${index + 1}`,
    anchorX: 351,
    anchorY: 9,
  }));
  const first = layoutM17Labels(source);
  const second = layoutM17Labels(source);

  assert.deepEqual(first, second);
  first.forEach((item) => {
    assert.ok(item.x >= 8 && item.x <= 352);
    assert.ok(item.y >= 8 && item.y <= 352);
  });
});

test('fans circular gun-number badges without moving plotted gun anchors', () => {
  const labels = layoutM17Labels([
    { id: 'gun:LEFT:1', text: '1', anchorX: 180, anchorY: 180, width: 16, height: 16 },
    { id: 'gun:RIGHT:1', text: '1', anchorX: 180, anchorY: 180, width: 16, height: 16 },
  ]);

  assert.deepEqual(labels.map((item) => [item.anchorX, item.anchorY]), [
    [180, 180],
    [180, 180],
  ]);
  assert.equal(new Set(labels.map((item) => `${item.x}:${item.y}`)).size, 2);
  assert.ok(labels.every((item) => item.width === 16 && item.height === 16));
});
