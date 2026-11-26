import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGunlineSimulationPreferenceKey,
  getDualGunlineSimulationState,
  gunlineRowAssignmentClass,
  readGunlineSimulationPreference,
  writeGunlineSimulationPreference,
} from './gunlineSimulation.js';

test('builds a user, scenario, and surface-specific simulation preference key', () => {
  assert.equal(
    buildGunlineSimulationPreferenceKey({ userId: 'u1', scenarioId: 's1', scope: 'dual-left' }),
    'fdc:gunline-simulation:u1:s1:dual-left',
  );
});

test('reads and writes the simulation preference without requiring browser storage', () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  writeGunlineSimulationPreference(storage, 'pref', true);
  assert.equal(readGunlineSimulationPreference(storage, 'pref'), true);
  writeGunlineSimulationPreference(storage, 'pref', false);
  assert.equal(readGunlineSimulationPreference(storage, 'pref'), false);
});

test('distinguishes firing, loaded-only, and unassigned gun rows', () => {
  assert.equal(gunlineRowAssignmentClass({ requiredToFire: true }), 'is-required-to-fire');
  assert.equal(gunlineRowAssignmentClass({ loadedOnly: true }), 'is-loaded-only');
  assert.equal(gunlineRowAssignmentClass({}), 'is-unassigned');
});

test('enables DUAL CONTROL simulation for ADMIN/FDO using the selected FDC context', () => {
  const context = {
    fireStationId: 'fdc-1',
    firingUnitId: 'unit-1',
    firingPointId: 'fp-1',
    missionId: 'mission-1',
  };
  assert.deepEqual(getDualGunlineSimulationState({ role: 'FDO', ...context }), {
    enabled: true,
    reason: '',
  });
  assert.deepEqual(getDualGunlineSimulationState({ role: 'ADMIN', ...context }), {
    enabled: true,
    reason: '',
  });
});

test('keeps the DUAL simulation control visible but disabled outside a complete CONTROL context', () => {
  assert.equal(getDualGunlineSimulationState({ role: 'FDO', mirrorReadOnly: true }).enabled, false);
  assert.match(getDualGunlineSimulationState({ role: 'FDO', mirrorReadOnly: true }).reason, /CONTROL/);
  assert.match(getDualGunlineSimulationState({ role: 'FDO', mirrorReadOnly: true }).reason, /ควบคุมปืน/);
  assert.match(getDualGunlineSimulationState({ role: 'FDO' }).reason, /ศอย/);
  assert.equal(getDualGunlineSimulationState({
    role: 'COMPUTER',
    fireStationId: 'fdc-1',
    firingUnitId: 'unit-1',
    firingPointId: 'fp-1',
    missionId: 'mission-1',
  }).enabled, false);
});
