import test from 'node:test';
import assert from 'node:assert/strict';
import { isMissionOwnedByMappedObserver, ownObserverMissions } from './observerAccess.js';

const mapping = { active: true, scenarioId: 's1', observerId: 'o1' };
const mission = (cff, scenarioId = 's1') => ({ scenarioId, cff });

test('OWN requires active mapping, matching scenario, and unambiguous observer identity', () => {
  for (const cff of [{ observerId: 'o1' }, { observer: { id: 'o1' } }, { observerId: 'o1', observer: { id: 'o1' } }]) {
    assert.equal(isMissionOwnedByMappedObserver(mission(cff), mapping), true);
  }
  for (const cff of [null, {}, { observerId: 'o2' }, { observerId: 'o1', observer: { id: 'o2' } }]) {
    assert.equal(isMissionOwnedByMappedObserver(mission(cff), mapping), false);
  }
  assert.equal(isMissionOwnedByMappedObserver(mission({ observerId: 'o1' }, 's2'), mapping), false);
  assert.equal(isMissionOwnedByMappedObserver(mission({ observerId: 'o1' }), { ...mapping, active: false }), false);
  assert.equal(isMissionOwnedByMappedObserver(mission({ observerId: 'o1' }), null), false);
});

test('list excludes other owners and immediately follows mapping changes without mutating input', () => {
  const own = mission({ observerId: 'o1' });
  const other = mission({ observerId: 'o2' });
  const missions = [own, other, mission({})];
  assert.deepEqual(ownObserverMissions(missions, mapping), [own]);
  assert.deepEqual(ownObserverMissions(missions, { ...mapping, observerId: 'o2' }), [other]);
  assert.deepEqual(ownObserverMissions(missions, null), []);
  assert.equal(missions.length, 3);
});
