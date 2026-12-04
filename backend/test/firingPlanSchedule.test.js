const test = require('node:test');
const assert = require('node:assert/strict');
const {
  FIRING_PLAN_RATE,
  assertMarkerDoesNotTruncatePrevious,
  canShrinkPlan,
  normalizePlanRate,
  plansRespectGap,
  projectEngagements,
  stableSignature,
} = require('../src/services/firingPlanSchedule');

test('Firing Plan rate is fixed at 3 rounds per minute', () => {
  assert.equal(FIRING_PLAN_RATE, 3);
  assert.equal(normalizePlanRate(3), 3);
  assert.throws(() => normalizePlanRate(2), /3-3/);
  assert.throws(() => normalizePlanRate(4), /3-3/);
});

test('3 rounds/minute for 2 minutes includes both endpoints', () => {
  const [row] = projectEngagements([
    { id: 'a', startTick: 0, requestedDurationMinutes: 2 },
  ], 3, 3, 6);
  assert.equal(row.effectiveEndTick, 6);
  assert.equal(row.shotCount, 7);
  assert.equal(row.totalRounds, 42);
});

test('later target clamps effective duration and preserves requested duration', () => {
  const rows = projectEngagements([
    { id: 'a', startTick: 0, requestedDurationMinutes: 4 },
    { id: 'b', startTick: 9, requestedDurationMinutes: 1 },
  ], 3, 10, 1);
  assert.equal(rows[0].requestedEndTick, 12);
  assert.equal(rows[0].effectiveEndTick, 6);
  assert.equal(rows[0].requestedDurationMinutes, 4);
  assert.equal(rows[0].wasClamped, true);
});

test('new marker cannot truncate the preceding requested engagement', () => {
  assert.throws(() => assertMarkerDoesNotTruncatePrevious([
    { id: 'a', startTick: 0, requestedDurationMinutes: 2 },
  ], { id: 'b', startTick: 8, requestedDurationMinutes: 1 }, 3), /อย่างน้อย 1 นาที/);
  assert.doesNotThrow(() => assertMarkerDoesNotTruncatePrevious([
    { id: 'a', startTick: 0, requestedDurationMinutes: 2 },
  ], { id: 'b', startTick: 9, requestedDurationMinutes: 1 }, 3));
  assert.throws(() => assertMarkerDoesNotTruncatePrevious([
    { id: 'next', startTick: 10, requestedDurationMinutes: 1 },
  ], { id: 'moved', startTick: 8, requestedDurationMinutes: 1 }, 3), /เป้าหมายถัดไป/);
});

test('same-unit plan gap is one full minute', () => {
  assert.equal(plansRespectGap('2026-11-30T00:00:00Z', '2026-11-30T00:10:00Z', '2026-11-30T00:11:00Z', '2026-11-30T00:20:00Z'), true);
  assert.equal(plansRespectGap('2026-11-30T00:00:00Z', '2026-11-30T00:10:00Z', '2026-11-30T00:10:59Z', '2026-11-30T00:20:00Z'), false);
});

test('plan cannot shrink below any requested engagement end', () => {
  const rows = [{ startTick: 3, requestedDurationMinutes: 2 }];
  assert.equal(canShrinkPlan(rows, 3, 3), true);
  assert.equal(canShrinkPlan(rows, 3, 2), false);
});

test('source signature is stable across object key order', () => {
  assert.equal(stableSignature({ b: 2, a: { y: 1, x: 0 } }), stableSignature({ a: { x: 0, y: 1 }, b: 2 }));
});
