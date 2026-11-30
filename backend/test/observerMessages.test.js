const test = require('node:test');
const assert = require('node:assert/strict');
const {
  normalizeObserverMessage,
  projectObserverMessages,
} = require('../src/services/observerMessages');

function message(overrides = {}) {
  return {
    id: 'message-1',
    missionId: 'mission-1',
    targetNumber: 'AA1060',
    unitToFireName: 'ร้อย.ป.471',
    firingUnits: [{ id: 'unit-1', label: 'ร้อย.ป.471' }],
    memberContexts: [{ firingUnitId: 'unit-1', firingPointId: 'fp-1' }],
    changeRequest: 'เปลี่ยนชนวน',
    rounds: 2,
    sentAt: '2026-11-29T10:00:00.000Z',
    ...overrides,
  };
}

test('normalizes a persistent observer message without exposing worksheet data', () => {
  assert.deepEqual(normalizeObserverMessage(message()), {
    id: 'message-1',
    missionId: 'mission-1',
    executionId: null,
    massFireGroupId: null,
    targetNumber: 'AA1060',
    unitToFireName: 'ร้อย.ป.471',
    firingUnits: [{ id: 'unit-1', label: 'ร้อย.ป.471' }],
    memberContexts: [{ firingUnitId: 'unit-1', firingPointId: 'fp-1' }],
    changeRequest: 'เปลี่ยนชนวน',
    rounds: 2,
    sentAt: '2026-11-29T10:00:00.000Z',
    sentBy: null,
  });
});

test('deduplicates one Mass Fire message projected from three sheets', () => {
  const shared = message({
    massFireGroupId: 'group-1',
    unitToFireName: '',
    firingUnits: [
      { id: 'unit-1', label: 'ร้อย.ป.471' },
      { id: 'unit-2', label: 'ร้อย.ป.472' },
    ],
  });
  assert.deepEqual(projectObserverMessages([
    { id: 'higher', observerMessage: shared, fireOrder: { massFire: { unitToFireName: 'พัน.ป.47' } } },
    { id: 'left', observerMessage: shared, fireOrder: { massFire: { unitToFireName: 'พัน.ป.47' } } },
    { id: 'right', observerMessage: shared, fireOrder: { massFire: { unitToFireName: 'พัน.ป.47' } } },
  ]), [normalizeObserverMessage({ ...shared, unitToFireName: 'พัน.ป.47' })]);
});

test('rejects incomplete or zero-round messages', () => {
  assert.equal(normalizeObserverMessage(null), null);
  assert.equal(normalizeObserverMessage(message({ rounds: 0 })), null);
  assert.equal(normalizeObserverMessage(message({ targetNumber: '' })), null);
});
