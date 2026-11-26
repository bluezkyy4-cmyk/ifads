import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEntityGraphLayout,
  calculateEntityGraphFitZoom,
  clampEntityGraphZoom,
  followEntityGraphActivePath,
} from './entityGraphLayout.js';

const nodes = [
  { id: 'unit:1', type: 'UNIT' },
  { id: 'fp:1', type: 'FP' },
  { id: 'tgt:1', type: 'TGT' },
  { id: 'observer:1', type: 'OBSERVER' },
];

test('builds four deterministic graph columns and expands to the viewport width', () => {
  const compact = buildEntityGraphLayout(nodes, 600);
  const wide = buildEntityGraphLayout(nodes, 1600);
  assert.equal(compact.width, 1148);
  assert.equal(wide.width, 1600);
  assert.ok(compact.positions.get('unit:1').x < compact.positions.get('fp:1').x);
  assert.ok(compact.positions.get('fp:1').x < compact.positions.get('tgt:1').x);
  assert.ok(compact.positions.get('tgt:1').x < compact.positions.get('observer:1').x);
});

test('clamps graph zoom and calculates a bounded fit value', () => {
  assert.equal(clampEntityGraphZoom(0.1), 0.5);
  assert.equal(clampEntityGraphZoom(2), 1.6);
  assert.equal(calculateEntityGraphFitZoom({ width: 1200, height: 800, viewportWidth: 900, viewportHeight: 600 }), 0.75);
});

test('moves an off-screen connected node into the active viewport', () => {
  const positions = new Map([
    ['unit:1', { x: 0, y: 700 }],
    ['fp:1', { x: 300, y: 70 }],
  ]);
  const followed = followEntityGraphActivePath({
    nodes: nodes.slice(0, 2),
    positions,
    activePathIds: new Set(['unit:1', 'fp:1']),
    activeId: 'unit:1',
    scrollTop: 500,
    viewportHeight: 320,
    zoom: 1,
    canvasHeight: 1000,
  });
  assert.equal(followed.get('unit:1').y, 700);
  assert.ok(followed.get('fp:1').y >= 512);
  assert.ok(followed.get('fp:1').y + 56 <= 808);
});

test('compacts multiple active nodes in one column without overlap', () => {
  const targetNodes = Array.from({ length: 4 }, (_, index) => ({ id: `tgt:${index + 1}`, type: 'TGT' }));
  const positions = new Map([
    ['unit:1', { x: 0, y: 600 }],
    ...targetNodes.map((node, index) => [node.id, { x: 600, y: 52 + (index * 180) }]),
  ]);
  const followed = followEntityGraphActivePath({
    nodes: [{ id: 'unit:1', type: 'UNIT' }, ...targetNodes],
    positions,
    activePathIds: new Set(['unit:1', ...targetNodes.map((node) => node.id)]),
    activeId: 'unit:1',
    scrollTop: 430,
    viewportHeight: 360,
    zoom: 1,
    canvasHeight: 1000,
  });
  const ys = targetNodes.map((node) => followed.get(node.id).y);
  ys.slice(1).forEach((y, index) => assert.ok(y >= ys[index] + 56));
  assert.ok(ys[0] >= 442);
  assert.ok(ys.at(-1) + 56 <= 778);
});

test('keeps the active hovered node fixed while its same-column path follows around it', () => {
  const sameColumnNodes = [
    { id: 'tgt:1', type: 'TGT' },
    { id: 'tgt:2', type: 'TGT' },
    { id: 'tgt:3', type: 'TGT' },
  ];
  const positions = new Map([
    ['tgt:1', { x: 600, y: 80 }],
    ['tgt:2', { x: 600, y: 620 }],
    ['tgt:3', { x: 600, y: 900 }],
  ]);
  const followed = followEntityGraphActivePath({
    nodes: sameColumnNodes,
    positions,
    activePathIds: new Set(sameColumnNodes.map((node) => node.id)),
    activeId: 'tgt:2',
    scrollTop: 500,
    viewportHeight: 320,
    zoom: 1,
    canvasHeight: 1100,
  });
  assert.equal(followed.get('tgt:2').y, 620);
  assert.ok(followed.get('tgt:1').y < followed.get('tgt:2').y);
  assert.ok(followed.get('tgt:3').y > followed.get('tgt:2').y);
});
