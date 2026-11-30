import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatObserverMessageSummary,
  formatObserverMessageUnits,
  observerMessageMatchesExecution,
  selectObserverMessages,
} from './observerMessages.js';

const normal = {
  id: 'normal',
  sentAt: '2026-11-29T09:00:00.000Z',
  firingUnits: [{ id: 'unit-a', label: 'ร้อย.ป.471' }],
  targetNumber: 'AA1059',
  rounds: 1,
  memberContexts: [{ firingUnitId: 'unit-a', firingPointId: 'fp-a' }],
};
const mass = {
  id: 'mass',
  sentAt: '2026-11-29T10:00:00.000Z',
  firingUnits: [
    { id: 'unit-a', label: 'ร้อย.ป.471' },
    { id: 'unit-b', label: 'ร้อย.ป.472' },
  ],
  unitToFireName: 'พัน.ป.47',
  targetNumber: 'AA1059',
  rounds: 1,
  memberContexts: [
    { firingUnitId: 'unit-a', firingPointId: 'fp-a' },
    { firingUnitId: 'unit-b', firingPointId: 'fp-b' },
  ],
};

test('matches a normal observer message to its exact Unit + FP execution', () => {
  assert.equal(observerMessageMatchesExecution(normal, { firingUnitId: 'unit-a', firingPointId: 'fp-a' }), true);
  assert.equal(observerMessageMatchesExecution(normal, { firingUnitId: 'unit-a', firingPointId: 'fp-b' }), false);
});

test('Mass Fire message is visible from either member execution', () => {
  assert.equal(observerMessageMatchesExecution(mass, { firingUnitId: 'unit-a', firingPointId: 'fp-a' }), true);
  assert.equal(observerMessageMatchesExecution(mass, { firingUnitId: 'unit-b', firingPointId: 'fp-b' }), true);
});

test('selects newest matching messages and formats combined units', () => {
  const selected = selectObserverMessages({
    observerExecution: { firingUnitId: 'unit-a', firingPointId: 'fp-a' },
    observerMessages: [normal, mass],
  });
  assert.deepEqual(selected.map((item) => item.id), ['mass', 'normal']);
  assert.equal(formatObserverMessageUnits(mass), 'พัน.ป.47');
  assert.equal(formatObserverMessageSummary(mass), 'พัน.ป.47 ① AA1059');
});
