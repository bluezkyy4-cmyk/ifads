import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeScenarioRefreshMeta, resolveScenarioRefreshPlan } from './scenarioRefreshPolicy.js';

test('gunline and met events do not reload the scenario and mission payloads', () => {
  assert.deepEqual(resolveScenarioRefreshPlan([{ source: 'socket', eventName: 'gunline:commands:updated' }]), { scenario: false, missions: false });
  assert.deepEqual(resolveScenarioRefreshPlan([{ source: 'socket', eventName: 'met:record:updated' }]), { scenario: false, missions: false });
  assert.equal(normalizeScenarioRefreshMeta({ eventName: 'met:record:saved' }).entityType, 'met-record');
});

test('mission and scenario events fetch only their owning resource', () => {
  assert.deepEqual(resolveScenarioRefreshPlan([{ source: 'socket', eventName: 'round:updated' }]), { scenario: false, missions: true });
  assert.deepEqual(resolveScenarioRefreshPlan([{ source: 'socket', eventName: 'fdc-hierarchy:updated' }]), { scenario: true, missions: false });
});

test('batched refresh policies are unioned and initial loads fetch both', () => {
  assert.deepEqual(resolveScenarioRefreshPlan([
    { source: 'socket', eventName: 'round:updated' },
    { source: 'socket', eventName: 'chart:update' },
  ]), { scenario: true, missions: true });
  assert.deepEqual(resolveScenarioRefreshPlan([{ source: 'initial' }]), { scenario: true, missions: true });
});

test('targets cleared refreshes scenario and missions together', () => {
  assert.deepEqual(resolveScenarioRefreshPlan([
    { source: 'socket', eventName: 'targets:cleared' },
  ]), { scenario: true, missions: true });
});

