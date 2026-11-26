import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import { entityHistoryLabel, entityHistorySubject, formatEntityRelativeTime } from './entityHistory.js';

describe('formatEntityRelativeTime', () => {
  const now = Date.parse('2026-11-15T12:00:00Z');
  [
    [59, 'NOW'], [60, '1 min ago'], [120, '2 mins ago'], [3540, '59 mins ago'],
    [3600, '1hr ago'], [7200, '2hrs ago'], [86400, '1d ago'], [30 * 86400, '1mo ago'],
  ].forEach(([seconds, expected]) => test(`formats ${seconds} seconds`, () => {
    assert.equal(formatEntityRelativeTime(new Date(now - seconds * 1000).toISOString(), now), expected);
  }));
});

test('maps stable node identity to history subject', () => {
  assert.deepEqual(entityHistorySubject({ type: 'TGT', entityId: 'mission-1' }), { subjectType: 'TGT', subjectId: 'mission-1' });
});

test('formats Observer CFF history from current target identity with snapshot fallback', () => {
  const event = { eventType: 'OBSERVER_CFF_SENT', metadata: { target: { id: 'm1', label: 'CFF #4' }, backfilled: true } };
  assert.deepEqual(entityHistoryLabel(event, { targetLabels: new Map([['m1', 'TGT AA1004']]) }), { title: 'CFF', context: 'TGT AA1004' });
  assert.deepEqual(entityHistoryLabel(event), { title: 'CFF#4', context: '' });
});

test('formats relationship-only Unit, FP, and Fire Order rows', () => {
  assert.deepEqual(entityHistoryLabel({ eventType: 'UNIT_FP_ENTERED', metadata: { toFp: { label: 'FP-2' } } }), { title: 'เข้าที่ตั้งยิง', context: 'FP-2' });
  assert.deepEqual(entityHistoryLabel({ eventType: 'FP_UNIT_ENTERED', metadata: { unit: { label: '471' } } }), { title: 'Unit 471', context: 'เข้าที่ตั้งยิง' });
  assert.deepEqual(entityHistoryLabel({ eventType: 'TARGET_FIRE_ORDER_ISSUED', metadata: { unit: { label: '471' }, fp: { label: 'FP-2' } } }), { title: 'Fire Order issued', context: 'Unit 471 + FP FP-2' });
});
