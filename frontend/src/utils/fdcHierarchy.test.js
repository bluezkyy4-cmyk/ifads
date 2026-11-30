import test from 'node:test';
import assert from 'node:assert/strict';
import {
  availableLowerLevelStations,
  canManageHierarchyParent,
  hierarchyAncestorIds,
  hierarchyDescendantIds,
  hierarchyRootStations,
} from './fdcHierarchy.js';

const stations = [
  { id: 'fdc-a', callSign: 'A', ownerUserIds: ['fdo-a'] },
  { id: 'fdc-b', callSign: 'B', ownerUserIds: ['fdo-b'] },
  { id: 'fdc-c', callSign: 'C', ownerUserIds: ['computer-a'] },
  { id: 'fdc-d', callSign: 'D', ownerUserIds: [] },
];
const edges = [
  { parentFireStationId: 'fdc-a', childFireStationId: 'fdc-b' },
  { parentFireStationId: 'fdc-b', childFireStationId: 'fdc-c' },
];

test('collects a live station subtree across every lower level', () => {
  assert.deepEqual(hierarchyDescendantIds('fdc-a', edges), ['fdc-a', 'fdc-b', 'fdc-c']);
});

test('collects the destination and Higher chain without entering descendants', () => {
  assert.deepEqual(hierarchyAncestorIds('fdc-c', edges), ['fdc-c', 'fdc-b', 'fdc-a']);
  assert.deepEqual(hierarchyAncestorIds('fdc-b', edges, false), ['fdc-a']);
  assert.deepEqual(hierarchyAncestorIds('fdc-a', edges), ['fdc-a']);
});

test('ancestor traversal fails closed when malformed edges contain a cycle', () => {
  assert.deepEqual(hierarchyAncestorIds('fdc-a', [
    ...edges,
    { parentFireStationId: 'fdc-c', childFireStationId: 'fdc-a' },
  ]), ['fdc-a', 'fdc-c', 'fdc-b']);
});

test('allows an FDO to manage only stations inside their owned authority subtree', () => {
  assert.equal(canManageHierarchyParent({ id: 'fdo-a', role: 'FDO' }, 'fdc-b', edges, stations), true);
  assert.equal(canManageHierarchyParent({ id: 'fdo-b', role: 'FDO' }, 'fdc-a', edges, stations), false);
  assert.equal(canManageHierarchyParent({ id: 'admin', role: 'ADMIN' }, 'fdc-a', edges, stations), true);
});

test('lower-level candidates prevent cycles but retain movable stations', () => {
  assert.deepEqual(
    availableLowerLevelStations('fdc-b', stations, edges).map((station) => station.id),
    ['fdc-d']
  );
  assert.deepEqual(hierarchyRootStations(stations, edges).map((station) => station.id), ['fdc-a', 'fdc-d']);
});
