const test = require('node:test');
const assert = require('node:assert/strict');
const {
  ALL_VISIBLE_ENTITY_HISTORY_EVENT_TYPES,
  VISIBLE_ENTITY_HISTORY_EVENT_TYPES,
  recordActiveFiringPointChange,
} = require('../src/services/entityHistory');

test('ENTITY API visibility is limited to relationship establishment events', () => {
  assert.deepEqual(VISIBLE_ENTITY_HISTORY_EVENT_TYPES, {
    UNIT: ['UNIT_FP_ENTERED'],
    FP: ['FP_UNIT_ENTERED'],
    TGT: ['TARGET_FIRE_ORDER_ISSUED'],
    OBSERVER: ['OBSERVER_CFF_SENT'],
  });
  assert.equal(ALL_VISIBLE_ENTITY_HISTORY_EVENT_TYPES.includes('UNIT_CREATED'), false);
  assert.equal(ALL_VISIBLE_ENTITY_HISTORY_EVENT_TYPES.includes('TARGET_FIRE_ORDER_CANCELLED'), false);
});

test('active FP changes retain enter and exit audit events with explicit types', async () => {
  const created = [];
  const tx = { entityHistoryEvent: { create: async ({ data }) => { created.push(data); return data; } } };
  const unit = { id: 'u1', shortName: '471' };
  const first = { id: 'fp1', name: 'FP-1' };
  const second = { id: 'fp2', name: 'FP-2' };

  await recordActiveFiringPointChange(tx, { scenarioId: 's1', unit, fromPoint: first, toPoint: second, sourceKey: 'move-1' });
  assert.deepEqual(created.map((event) => event.eventType), ['UNIT_FP_ENTERED', 'FP_UNIT_LEFT', 'FP_UNIT_ENTERED']);

  created.length = 0;
  await recordActiveFiringPointChange(tx, { scenarioId: 's1', unit, fromPoint: second, toPoint: null, sourceKey: 'move-2' });
  assert.deepEqual(created.map((event) => event.eventType), ['UNIT_FP_LEFT', 'FP_UNIT_LEFT']);
});
