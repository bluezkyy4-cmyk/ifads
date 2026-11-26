import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chartPreferenceFromEntity,
  hiddenChartEntityIds,
  updateChartVisibility,
} from './chartVisibility.js';

test('maps selectable chart entities to persisted preference identities', () => {
  assert.deepEqual(chartPreferenceFromEntity({ id: 'tgt:m1', type: 'TGT' }), { entityType: 'MISSION', entityId: 'm1' });
  assert.deepEqual(chartPreferenceFromEntity({ id: 'pos:p1', type: 'TARGET' }), { entityType: 'POSITION', entityId: 'p1' });
  assert.deepEqual(chartPreferenceFromEntity({ id: 'ob:o1', type: 'OB' }), { entityType: 'OBSERVER', entityId: 'o1' });
  assert.equal(chartPreferenceFromEntity({ id: 'fp:f1', type: 'FP' }), null);
});

test('builds chart ids and updates one user preference without affecting other types', () => {
  const first = updateChartVisibility({}, 'MISSION', 'm1', true);
  const second = updateChartVisibility(first, 'OBSERVER', 'o1', true);
  const third = updateChartVisibility(second, 'MISSION', 'm1', false);
  assert.deepEqual([...hiddenChartEntityIds(second)].sort(), ['ob:o1', 'tgt:m1']);
  assert.deepEqual(third, { missionIds: [], positionIds: [], observerIds: ['o1'] });
});
