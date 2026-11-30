import test from 'node:test';
import assert from 'node:assert/strict';
import {
  directFiringUnitIds,
  dualFireStationScope,
  firingUnitScopeEntries,
  firingUnitScopeIds,
  hubFiringUnitScope,
  mappedFiringUnits,
  missionFiringUnitScope,
} from './fdcFiringUnitScope.js';

const scenario = {
  fireStations: [
    { id: 'fdc-a', ownerUserIds: ['fdo-a'], firingUnitIds: ['u-a'] },
    { id: 'fdc-b', ownerUserIds: ['fdo-b'], firingUnits: [{ id: 'u-b' }] },
    { id: 'fdc-c', ownerUserIds: [], firingUnitIds: [] },
  ],
  fdcHierarchyEdges: [
    { parentFireStationId: 'fdc-a', childFireStationId: 'fdc-b' },
    { parentFireStationId: 'fdc-b', childFireStationId: 'fdc-c' },
  ],
  firingUnits: [
    { id: 'u-a', fireStationId: 'fdc-a' },
    { id: 'u-b', fireStationId: 'fdc-b' },
    { id: 'u-unmapped', fireStationId: null },
  ],
};

test('reads direct firing-unit assignments from ids or hydrated records', () => {
  assert.deepEqual(directFiringUnitIds(scenario.fireStations[0]), ['u-a']);
  assert.deepEqual(directFiringUnitIds(scenario.fireStations[1]), ['u-b']);
});

test('inherits firing units through the complete lower-level subtree', () => {
  assert.deepEqual(firingUnitScopeIds(scenario, 'fdc-a'), ['u-a', 'u-b']);
  assert.deepEqual(firingUnitScopeIds(scenario, 'fdc-b'), ['u-b']);
  assert.deepEqual(firingUnitScopeIds(scenario, 'fdc-c'), []);
});

test('describes inherited firing units with their lower-level source station', () => {
  const entries = firingUnitScopeEntries(scenario, 'fdc-a');
  assert.deepEqual(entries.map((entry) => ({
    id: entry.unit.id,
    inherited: entry.inherited,
    source: entry.sourceFireStationId,
  })), [
    { id: 'u-a', inherited: false, source: 'fdc-a' },
    { id: 'u-b', inherited: true, source: 'fdc-b' },
  ]);
});

test('limits FDO and COMPUTER HUB scope to their owned station subtree', () => {
  assert.deepEqual(hubFiringUnitScope(scenario, { id: 'fdo-a', role: 'FDO' }).map((unit) => unit.id), ['u-a', 'u-b']);
  assert.deepEqual(hubFiringUnitScope(scenario, { id: 'missing', role: 'COMPUTER' }), []);
});

test('limits DUAL FDC choices to owned roots and their descendants', () => {
  const branchScenario = {
    fireStations: [
      { id: 'higher', ownerUserIds: ['higher-fdo'] },
      { id: 'battery-472', ownerUserIds: ['btryfdc', 'multi-fdo'] },
      { id: 'battery-473', ownerUserIds: ['fdo-473', 'multi-fdo'] },
      { id: 'platoon-472-1', ownerUserIds: ['fdo-472-1'] },
      { id: 'platoon-472-2', ownerUserIds: ['fdo-472-2'] },
      { id: 'platoon-473-1', ownerUserIds: ['fdo-473-1'] },
    ],
    fdcHierarchyEdges: [
      { parentFireStationId: 'higher', childFireStationId: 'battery-472' },
      { parentFireStationId: 'higher', childFireStationId: 'battery-473' },
      { parentFireStationId: 'battery-472', childFireStationId: 'platoon-472-1' },
      { parentFireStationId: 'battery-472', childFireStationId: 'platoon-472-2' },
      { parentFireStationId: 'battery-473', childFireStationId: 'platoon-473-1' },
    ],
  };

  assert.deepEqual(
    dualFireStationScope(branchScenario, { id: 'btryfdc', role: 'FDO' }).map((station) => station.id),
    ['battery-472', 'platoon-472-1', 'platoon-472-2']
  );
  assert.deepEqual(
    dualFireStationScope(branchScenario, { id: 'fdo-472-1', role: 'FDO' }).map((station) => station.id),
    ['platoon-472-1']
  );
  assert.deepEqual(
    dualFireStationScope(branchScenario, { id: 'higher-fdo', role: 'FDO' }).map((station) => station.id),
    branchScenario.fireStations.map((station) => station.id)
  );
  assert.deepEqual(
    dualFireStationScope(branchScenario, { id: 'multi-fdo', role: 'FDO' }).map((station) => station.id),
    ['battery-472', 'battery-473', 'platoon-472-1', 'platoon-472-2', 'platoon-473-1']
  );
  assert.deepEqual(
    dualFireStationScope(branchScenario, { id: 'admin', role: 'ADMIN' }).map((station) => station.id),
    branchScenario.fireStations.map((station) => station.id)
  );
  assert.deepEqual(dualFireStationScope(branchScenario, { id: 'missing', role: 'FDO' }), []);
  assert.deepEqual(dualFireStationScope(branchScenario, { id: 'computer', role: 'COMPUTER' }), []);
});

test('non-owner command roles see every mapped unit but never an unmapped unit', () => {
  assert.deepEqual(mappedFiringUnits(scenario).map((unit) => unit.id), ['u-a', 'u-b']);
  assert.deepEqual(hubFiringUnitScope(scenario, { id: 'admin', role: 'ADMIN' }).map((unit) => unit.id), ['u-a', 'u-b']);
});

test('mission destination overrides generic HUB scope', () => {
  const units = missionFiringUnitScope(scenario, { destinationFireStationId: 'fdc-b' }, { id: 'admin', role: 'ADMIN' });
  assert.deepEqual(units.map((unit) => unit.id), ['u-b']);
});

test('Higher FDC owner may select sibling Lower Level units for a subordinate mission', () => {
  const authorityScenario = {
    ...scenario,
    fireStations: [
      ...scenario.fireStations,
      { id: 'fdc-d', ownerUserIds: ['fdo-d'], firingUnitIds: ['u-d'] },
    ],
    fdcHierarchyEdges: [
      ...scenario.fdcHierarchyEdges,
      { parentFireStationId: 'fdc-a', childFireStationId: 'fdc-d' },
    ],
    firingUnits: [
      ...scenario.firingUnits,
      { id: 'u-d', fireStationId: 'fdc-d' },
    ],
  };
  const mission = { destinationFireStationId: 'fdc-b' };
  assert.deepEqual(
    missionFiringUnitScope(authorityScenario, mission, { id: 'fdo-a', role: 'FDO' })
      .map((unit) => unit.id),
    ['u-b', 'u-a', 'u-d']
  );
  assert.deepEqual(
    missionFiringUnitScope(authorityScenario, mission, { id: 'fdo-b', role: 'FDO' })
      .map((unit) => unit.id),
    ['u-b']
  );
});
