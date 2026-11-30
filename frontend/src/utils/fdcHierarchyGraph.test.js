import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFdcHierarchyGraph,
  calculateFdcHierarchyFitZoom,
  fdcHierarchyNodeDetails,
  relatedFdcHierarchyNodeIds,
} from './fdcHierarchyGraph.js';

const owners = [
  { id: 'fdo-a', role: 'FDO', username: 'alpha', displayName: 'Alpha' },
  { id: 'fdo-b', role: 'FDO', username: 'bravo', displayName: 'Bravo' },
  { id: 'computer-a', role: 'COMPUTER', username: 'computer', displayName: 'Computer' },
];
const stations = [
  { id: 'station-a', callSign: 'K38', unitName: 'Battalion FDC', owners: [owners[0]], ownerUserIds: ['fdo-a'], firingUnits: [{ id: 'unit-a', callSign: 'ALPHA', unitName: 'Battery A' }] },
  { id: 'station-b', callSign: 'B22', unitName: 'Battery FDC', owners: [owners[1], owners[2]], ownerUserIds: ['fdo-b', 'computer-a'], firingUnits: [{ id: 'unit-b', callSign: 'BRAVO', unitName: 'Battery B' }] },
  { id: 'station-c', callSign: 'Z99', unitName: 'Unlinked FDC', owners: [], ownerUserIds: [] },
];

test('renders only FDC stations and their direct station relationships', () => {
  const graph = buildFdcHierarchyGraph({
    stations,
    edges: [{ id: 'edge-1', parentFireStationId: 'station-a', childFireStationId: 'station-b' }],
  });
  assert.deepEqual(graph.nodes.map((node) => node.id), [
    'station:station-b',
    'station:station-a',
    'station:station-c',
  ]);
  assert.equal(graph.edges.length, 1);
  assert.equal(graph.edges[0].source, 'station:station-a');
  assert.equal(graph.edges[0].target, 'station:station-b');
  assert.equal(graph.internalRelationships.length, 0);
  assert.deepEqual(graph.nodes.find((node) => node.id === 'station:station-b').ownerUserIds, ['fdo-b', 'computer-a']);
  assert.deepEqual(graph.nodes.find((node) => node.id === 'station:station-a').firingUnitIds, ['unit-a']);
  assert.deepEqual(
    graph.nodes.find((node) => node.id === 'station:station-a').firingUnits.map((unit) => ({ id: unit.id, inherited: unit.inheritedFromLower })),
    [{ id: 'unit-a', inherited: false }, { id: 'unit-b', inherited: true }]
  );
});

test('puts degree-zero FDC stations in a distinct band below the connected graph', () => {
  const graph = buildFdcHierarchyGraph({
    stations,
    edges: [{ id: 'edge-1', parentFireStationId: 'station-a', childFireStationId: 'station-b' }],
  });
  const unlinked = graph.nodes.find((node) => node.id === 'station:station-c');
  const linkedBottom = Math.max(...graph.nodes.filter((node) => !node.unlinked).map((node) => node.y + node.height));
  assert.equal(unlinked.unlinked, true);
  assert.ok(graph.unlinkedBand.y > linkedBottom);
  assert.ok(unlinked.y > graph.unlinkedBand.y);
});

test('highlights station ancestors and exposes station relationships', () => {
  const graph = buildFdcHierarchyGraph({
    stations,
    edges: [{ id: 'edge-1', parentFireStationId: 'station-a', childFireStationId: 'station-b' }],
  });
  assert.deepEqual(
    [...relatedFdcHierarchyNodeIds(graph, 'station:station-b')],
    ['station:station-b', 'station:station-a']
  );
  const details = fdcHierarchyNodeDetails(graph, 'station:station-b');
  assert.deepEqual(details.parents.map((node) => node.id), ['station:station-a']);
  assert.equal(details.incoming[0].parentFireStationId, 'station-a');
});

test('keeps split-platoon FDC nodes inside their own parent subtree', () => {
  const splitStations = [
    { id: 'battalion', callSign: 'พัน.ป.47', unitName: 'ศอย.พัน' },
    { id: 'battery-472', callSign: 'ร้อย.ป.472', unitName: 'ศอย.ร้อย.ป.472' },
    { id: 'battery-473', callSign: 'ร้อย.ป.473', unitName: 'ศอย.ร้อย.ป.473' },
    { id: 'platoon-472-1', callSign: 'ร้อย.ป.472 มว.1', unitName: 'ศอย.ร้อย.ป.472 มว.1' },
    { id: 'platoon-472-2', callSign: 'ร้อย.ป.472 มว.2', unitName: 'ศอย.ร้อย.ป.472 มว.2' },
    { id: 'platoon-473-1', callSign: 'ร้อย.ป.473 มว.1', unitName: 'ศอย.ร้อย.ป.473 มว.1' },
    { id: 'platoon-473-2', callSign: 'ร้อย.ป.473 มว.2', unitName: 'ศอย.ร้อย.ป.473 มว.2' },
  ];
  const splitEdges = [
    { parentFireStationId: 'battalion', childFireStationId: 'battery-472' },
    { parentFireStationId: 'battalion', childFireStationId: 'battery-473' },
    { parentFireStationId: 'battery-472', childFireStationId: 'platoon-472-1' },
    { parentFireStationId: 'battery-472', childFireStationId: 'platoon-472-2' },
    { parentFireStationId: 'battery-473', childFireStationId: 'platoon-473-1' },
    { parentFireStationId: 'battery-473', childFireStationId: 'platoon-473-2' },
  ];
  const graph = buildFdcHierarchyGraph({ stations: splitStations, edges: splitEdges });
  const byEntityId = new Map(graph.nodes.map((node) => [node.entityId, node]));
  const nodeCenter = (node) => node.x + (node.width / 2);
  const parent472 = byEntityId.get('battery-472');
  const parent473 = byEntityId.get('battery-473');
  const children472 = ['platoon-472-1', 'platoon-472-2'].map((id) => byEntityId.get(id));
  const children473 = ['platoon-473-1', 'platoon-473-2'].map((id) => byEntityId.get(id));

  assert.ok(Math.max(...children472.map((node) => node.x + node.width)) < Math.min(...children473.map((node) => node.x)));
  assert.equal(nodeCenter(parent472), (nodeCenter(children472[0]) + nodeCenter(children472[1])) / 2);
  assert.equal(nodeCenter(parent473), (nodeCenter(children473[0]) + nodeCenter(children473[1])) / 2);
  assert.deepEqual(
    graph.edges.filter((edge) => edge.source === parent472.id).map((edge) => edge.target).sort(),
    children472.map((node) => node.id).sort()
  );
  assert.deepEqual(
    graph.edges.filter((edge) => edge.source === parent473.id).map((edge) => edge.target).sort(),
    children473.map((node) => node.id).sort()
  );
});

test('fit zoom preserves readable minimum scaling', () => {
  assert.equal(calculateFdcHierarchyFitZoom({ width: 1200, viewportWidth: 300 }), 0.65);
  assert.equal(calculateFdcHierarchyFitZoom({ width: 600, viewportWidth: 600 }), 1);
});
