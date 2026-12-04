const test = require('node:test');
const assert = require('node:assert/strict');
const {
  buildExecutionSchedule,
  executionStatus,
} = require('../src/services/firingPlanExecution');

function engagement(id, startTick, duration = 1) {
  return {
    id,
    startTick,
    requestedDurationMinutes: duration,
    target: { number: id.toUpperCase(), label: `Target ${id}` },
    computationStatus: 'UPDATED',
    stale: false,
    computationSnapshot: {
      values: {
        deflectionToFire: 4030,
        qe: 231,
        tableReadings: { F: { tof: 18 } },
      },
    },
  };
}

function plan(rows = [engagement('a', 0)]) {
  return {
    id: 'plan-1',
    scenarioId: 'scenario-1',
    name: 'สายฟ้าฟาด',
    firingUnitId: 'unit-1',
    firingPointId: 'fp-1',
    startsAt: '2026-12-01T14:00:00.000Z',
    hHourAt: '2026-12-01T14:02:00.000Z',
    endsAt: '2026-12-01T14:05:00.000Z',
    ratePerMinute: 3,
    durationMinutes: 5,
    firingUnit: { id: 'unit-1', name: 'ร้อย.ป.472', gunCount: 6 },
    firingPoint: { id: 'fp-1', name: '472' },
    engagements: rows,
  };
}

test('execution schedule uses 20-second shots and at least one-minute pre-roll', () => {
  const result = buildExecutionSchedule(plan(), { now: new Date('2026-12-01T13:58:00.000Z') });
  const shots = result.snapshot.targets[0].pairs[0].shots;
  assert.equal(shots.length, 4);
  assert.equal(new Date(shots[1].fireAt) - new Date(shots[0].fireAt), 20_000);
  assert.equal(new Date(result.displayStartsAt).getTime() <= new Date(plan().startsAt).getTime() - 60_000, true);
  assert.equal(result.snapshot.totalRounds, 24);
});

test('late activation restarts the current target from shot one after a full 15 seconds', () => {
  const input = plan([engagement('a', 0), engagement('b', 6)]);
  const now = new Date('2026-12-01T13:59:52.000Z'); // 10 s after A first command
  const result = buildExecutionSchedule(input, { now });
  assert.equal(result.snapshot.lateRestart.targetNumber, 'A');
  assert.equal(new Date(result.snapshot.targets[0].pairs[0].shots[0].fireAt) - now, 15_000);
  assert.equal(result.snapshot.targets[0].pairs[0].shots[0].shotNumber, 1);
  assert.equal(result.snapshot.targets[1].targetNumber, 'B');
});

test('late restart is blocked when it would enter the next target countdown', () => {
  const input = plan([engagement('a', 0), engagement('b', 6)]);
  assert.throws(
    () => buildExecutionSchedule(input, { now: new Date('2026-12-01T14:00:22.000Z') }),
    (error) => error.code === 'FIRING_PLAN_EXECUTION_LATE_COLLISION' && error.details.missingSeconds > 0,
  );
});

test('execution status is derived from server time and cancellation', () => {
  const execution = {
    displayStartsAt: '2026-12-01T13:59:00.000Z',
    executionEndsAt: '2026-12-01T14:05:00.000Z',
  };
  assert.equal(executionStatus(execution, new Date('2026-12-01T13:58:00.000Z')), 'SCHEDULED');
  assert.equal(executionStatus(execution, new Date('2026-12-01T14:00:00.000Z')), 'RUNNING');
  assert.equal(executionStatus(execution, new Date('2026-12-01T14:06:00.000Z')), 'COMPLETED');
  assert.equal(executionStatus({ ...execution, cancelledAt: '2026-12-01T14:01:00.000Z' }, new Date('2026-12-01T14:02:00.000Z')), 'CANCELLED');
});

test('execution rejects a canonical target with no selected firing pair', () => {
  const input = plan();
  input.engagements[0].pairAssignments = [];
  assert.throws(
    () => buildExecutionSchedule(input, { now: new Date('2026-12-01T13:58:00.000Z') }),
    (error) => error.code === 'FIRING_PLAN_EXECUTION_NOT_READY'
      && error.details.failures.some((failure) => failure.includes('ยังไม่ได้เลือกคู่หน่วยยิง–ที่ตั้งยิง')),
  );
});

test('multi-unit target shares impacts but keeps pair-specific command times and totals', () => {
  const first = engagement('a', 0);
  first.pairAssignments = [
    {
      id: 'assignment-1',
      computationStatus: 'UPDATED',
      computationSnapshot: first.computationSnapshot,
      pair: {
        id: 'pair-1',
        firingUnitId: 'unit-1',
        firingPointId: 'fp-1',
        firingUnit: { id: 'unit-1', callSign: 'A', gunCount: 6 },
        firingPoint: { id: 'fp-1', name: 'FP A' },
      },
    },
    {
      id: 'assignment-2',
      computationStatus: 'UPDATED',
      computationSnapshot: {
        values: {
          deflectionToFire: 4100,
          qe: 240,
          tableReadings: { F: { tof: 26 } },
        },
      },
      pair: {
        id: 'pair-2',
        firingUnitId: 'unit-2',
        firingPointId: 'fp-2',
        firingUnit: { id: 'unit-2', callSign: 'B', gunCount: 4 },
        firingPoint: { id: 'fp-2', name: 'FP B' },
      },
    },
  ];
  const input = plan([first]);
  input.pairs = first.pairAssignments.map((assignment) => assignment.pair);
  const result = buildExecutionSchedule(input, { now: new Date('2026-12-01T13:58:00.000Z') });
  const [left, right] = result.snapshot.targets[0].pairs;
  assert.equal(result.snapshot.version, 2);
  assert.equal(left.shots[0].impactAt, right.shots[0].impactAt);
  assert.equal(new Date(left.shots[0].fireAt) - new Date(right.shots[0].fireAt), 8_000);
  assert.equal(left.totalRounds, 24);
  assert.equal(right.totalRounds, 16);
  assert.equal(result.snapshot.totalRounds, 40);
});
