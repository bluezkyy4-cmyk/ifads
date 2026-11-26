import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEntityDraft, buildEntityMutation, validateEntityDraft } from './entityEditor.js';

test('builds a safe composite Target/CFF mutation without dropping unrelated fields', () => {
  const node = { type: 'TGT', entityId: 'm1', data: { cff: { warningOrder: 'ADJUST FIRE', projectile: 'HE', observer: { id: 'old' } } } };
  const scenario = { observers: [{ id: 'ob2', callSign: 'EAGLE', name: 'Observer 2', easting: 8100, northing: 9200 }] };
  const mutation = buildEntityMutation(node, {
    observerId: 'ob2',
    warningOrder: 'FIRE FOR EFFECT',
    easting: '8123',
    northing: '9456',
    altitude: '120',
    targetDescription: 'armor',
    size: '2x3',
  }, scenario);
  assert.equal(mutation.url, '/missions/m1/cff');
  assert.equal(mutation.payload.cff.projectile, 'HE');
  assert.equal(mutation.payload.cff.observer.id, 'ob2');
  assert.equal(mutation.payload.cff.warningOrder, 'FIRE FOR EFFECT');
});

test('updates both target and grid coordinates for grid CFF', () => {
  const node = { type: 'TGT', entityId: 'm1', data: { cff: { locMethod: 'grid', remarks: 'keep' } } };
  const mutation = buildEntityMutation(node, {
    observerId: '', warningOrder: 'ADJUST FIRE', easting: '8123', northing: '9456', altitude: '120', targetDescription: 'armor', size: '2x3',
  });
  assert.equal(mutation.payload.cff.targetEasting, 8123);
  assert.equal(mutation.payload.cff.gridEasting, 8123);
  assert.equal(mutation.payload.cff.remarks, 'keep');
});

test('validates required operational values', () => {
  const node = { type: 'FP' };
  const errors = validateEntityDraft(node, buildEntityDraft({ type: 'FP', data: {} }));
  assert.ok(errors.firingUnitId);
  assert.ok(errors.name);
  assert.ok(errors.easting);
});
