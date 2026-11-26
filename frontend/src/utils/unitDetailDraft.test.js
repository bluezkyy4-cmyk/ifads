import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hasUnitDetailDraftChanges,
  reconcileUnitDetailRecord,
  unitDetailRecordSignature,
} from './unitDetailDraft.js';

test('view mode syncs a changed server record', () => {
  const previous = { id: 'unit-1', callSign: 'A' };
  const latest = { id: 'unit-1', callSign: 'B' };
  const result = reconcileUnitDetailRecord({
    mode: 'view',
    selectedId: 'unit-1',
    records: [latest],
    acceptedSignature: unitDetailRecordSignature(previous),
  });
  assert.equal(result.type, 'sync');
  assert.equal(result.record.callSign, 'B');
});

test('edit mode preserves the local draft through realtime server changes', () => {
  const previous = { id: 'unit-1', callSign: 'A' };
  const latest = { id: 'unit-1', callSign: 'B' };
  const result = reconcileUnitDetailRecord({
    mode: 'edit',
    selectedId: 'unit-1',
    records: [latest],
    acceptedSignature: unitDetailRecordSignature(previous),
  });
  assert.equal(result.type, 'preserve');
  assert.equal(result.missing, false);
});

test('edit mode preserves a draft but reports when its source was deleted', () => {
  const result = reconcileUnitDetailRecord({
    mode: 'edit',
    selectedId: 'unit-1',
    records: [],
    acceptedSignature: '',
  });
  assert.equal(result.type, 'preserve');
  assert.equal(result.missing, true);
});

test('view mode resets a selection deleted on the server', () => {
  const result = reconcileUnitDetailRecord({
    mode: 'view',
    selectedId: 'unit-1',
    records: [],
    acceptedSignature: '',
  });
  assert.equal(result.type, 'reset');
});

test('draft change detection is scoped to edit and create modes', () => {
  const baseline = { callSign: 'A' };
  assert.equal(hasUnitDetailDraftChanges('view', { callSign: 'B' }, baseline), false);
  assert.equal(hasUnitDetailDraftChanges('edit', { callSign: 'A' }, baseline), false);
  assert.equal(hasUnitDetailDraftChanges('edit', { callSign: 'B' }, baseline), true);
  assert.equal(hasUnitDetailDraftChanges('create', { callSign: 'B' }, baseline), true);
});
