import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFiringPlanSimulationExecution,
  combinePlanReferenceDateTime,
  firingPlanEngagementEvidenceReady,
  firingPlanEngagementTimeOfFlight,
  firingPlanDurationMinutes,
  firingPlanExecutionReadiness,
  firingPlanExecutionState,
  firingPlanExecutionStates,
  firingPlanEndTime,
  firingPlanHHourWithinWindow,
  firingPlanRelativeMinuteLabel,
  firingPlanRoundedTimeOfFlight,
  firingPlanShotClock,
  firingPlanShotDisplayTime,
  firingPlanShotSchedule,
  firingPlanStartTime,
  firingPlanTickAvailability,
  firingPlanTickDisplayTime,
  firingPlanTickRelativeLabel,
  firingPlanTimeOfFlightFromValues,
  projectFiringPlanEngagements,
  sortFiringPlans,
} from './firingPlan.js';

function readyPlan() {
  return {
    id: 'plan-1',
    scenarioId: 'scenario-1',
    name: 'สายฟ้าฟาด',
    firingUnitId: 'unit-1',
    firingPointId: 'fp-1',
    startsAt: '2026-12-01T14:00:00.000Z',
    hHourAt: '2026-12-01T14:02:00.000Z',
    endsAt: '2026-12-01T14:03:00.000Z',
    ratePerMinute: 3,
    durationMinutes: 3,
    firingUnit: { id: 'unit-1', name: 'ร้อย.ป.472', gunCount: 6 },
    firingPoint: { id: 'fp-1', name: '472' },
    engagements: [{
      id: 'engagement-1',
      startTick: 0,
      requestedDurationMinutes: 3,
      target: { number: 'AA1000', label: 'กก' },
      computationStatus: 'UPDATED',
      stale: false,
      computationSnapshot: {
        values: {
          deflectionToFire: 4030,
          qe: 231,
          tableReadings: { F: { tof: 18 } },
        },
      },
    }],
  };
}

test('firing plan evidence requires current ready computation with time of flight', () => {
  const ready = {
    computationStatus: 'UPDATED',
    computationSnapshot: { values: { tableReadings: { F: { tof: 18.7 } } } },
  };
  assert.equal(firingPlanTimeOfFlightFromValues(ready.computationSnapshot.values), 19);
  assert.equal(firingPlanEngagementTimeOfFlight(ready), 19);
  assert.equal(firingPlanEngagementEvidenceReady(ready), true);
  assert.equal(firingPlanEngagementEvidenceReady({ ...ready, stale: true }), false);
  assert.equal(firingPlanEngagementEvidenceReady({ ...ready, computationStatus: 'REQUIRED' }), false);
  assert.equal(firingPlanEngagementEvidenceReady({ computationStatus: 'READY' }), false);
});

test('firing plan rounds time of flight to one whole second with half-to-even', () => {
  assert.equal(firingPlanRoundedTimeOfFlight(17.99), 18);
  assert.equal(firingPlanRoundedTimeOfFlight(18.5), 18);
  assert.equal(firingPlanRoundedTimeOfFlight(19.5), 20);
  assert.equal(firingPlanRoundedTimeOfFlight(null), null);
  assert.equal(firingPlanRoundedTimeOfFlight(-1), null);
});

test('firing plan window derives start, end, and duration in either direction', () => {
  assert.equal(firingPlanEndTime('21:30', 45), '22:15');
  assert.equal(firingPlanStartTime('22:15', 45), '21:30');
  assert.equal(firingPlanDurationMinutes('21:30', '22:15'), '45');
});

test('firing plan window calculations wrap across midnight', () => {
  assert.equal(firingPlanEndTime('23:50', 20), '00:10');
  assert.equal(firingPlanStartTime('00:10', 20), '23:50');
  assert.equal(firingPlanDurationMinutes('23:50', '00:10'), '20');
});

test('firing plan H-hour resolves to the plan day across midnight', () => {
  const sameDay = combinePlanReferenceDateTime('2026-11-30', '21:45', '21:35', 20);
  assert.equal(firingPlanRelativeMinuteLabel(sameDay, combinePlanReferenceDateTime('2026-11-30', '21:35', '21:35', 20)), 'น-10');
  assert.equal(firingPlanRelativeMinuteLabel(sameDay, combinePlanReferenceDateTime('2026-11-30', '21:55', '21:35', 20)), 'น+10');

  const overnight = combinePlanReferenceDateTime('2026-11-30', '00:00', '23:50', 20);
  assert.equal(new Date(overnight).getDate(), 1);
  assert.equal(firingPlanHHourWithinWindow(combinePlanReferenceDateTime('2026-11-30', '23:50', '23:50', 20), overnight, 20), true);
});

test('firing plan timeline labels every major tick relative to H-hour', () => {
  const startsAt = combinePlanReferenceDateTime('2026-11-30', '21:35', '21:35', 20);
  const hHourAt = combinePlanReferenceDateTime('2026-11-30', '21:45', '21:35', 20);
  assert.equal(firingPlanTickRelativeLabel(startsAt, hHourAt, 0, 3), 'น-10');
  assert.equal(firingPlanTickRelativeLabel(startsAt, hHourAt, 27, 3), 'น-1');
  assert.equal(firingPlanTickRelativeLabel(startsAt, hHourAt, 30, 3), 'น');
  assert.equal(firingPlanTickRelativeLabel(startsAt, hHourAt, 33, 3), 'น+1');
});

test('firing plan timeline uses endpoint-inclusive shot count', () => {
  const [row] = projectFiringPlanEngagements([
    { id: 'a', startTick: 0, requestedDurationMinutes: 2 },
  ], 3, 3, 6);
  assert.equal(row.shotCount, 7);
  assert.equal(row.totalRounds, 42);
});

test('firing plan circle total multiplies ten scheduled shots by six guns', () => {
  const [row] = projectFiringPlanEngagements([
    { id: 'a', startTick: 0, requestedDurationMinutes: 3 },
  ], 3, 3, 6);
  assert.equal(row.shotCount, 10);
  assert.equal(row.totalRounds, 60);
});

test('firing plan plus is disabled inside preceding engagement gap', () => {
  const rows = [{ id: 'a', startTick: 0, requestedDurationMinutes: 2 }];
  assert.equal(firingPlanTickAvailability(rows, 8, 3, 10).allowed, false);
  assert.equal(firingPlanTickAvailability(rows, 9, 3, 10).allowed, true);
  assert.equal(firingPlanTickAvailability([{ id: 'next', startTick: 10, requestedDurationMinutes: 1 }], 8, 3, 10).allowed, false);
});

test('firing plan sort keeps upcoming ascending then past newest first', () => {
  const rows = sortFiringPlans([
    { id: 'past-old', startsAt: '2026-01-01T00:00:00Z', endsAt: '2026-01-01T01:00:00Z' },
    { id: 'future-late', startsAt: '2027-01-02T00:00:00Z', endsAt: '2027-01-02T01:00:00Z' },
    { id: 'past-new', startsAt: '2026-02-01T00:00:00Z', endsAt: '2026-02-01T01:00:00Z' },
    { id: 'future-early', startsAt: '2027-01-01T00:00:00Z', endsAt: '2027-01-01T01:00:00Z' },
  ], new Date('2026-06-01T00:00:00Z').getTime());
  assert.deepEqual(rows.map((row) => row.id), ['future-early', 'future-late', 'past-new', 'past-old']);
});

test('firing plan derives each firing time from intersection time minus time of flight', () => {
  const startsAt = new Date(2026, 10, 30, 12, 0, 0).toISOString();
  assert.equal(firingPlanShotClock(startsAt, 1, 3, 20), '120000');
  assert.equal(firingPlanShotClock(startsAt, 2, 3, 7.5), '120032');
  assert.equal(firingPlanShotClock(startsAt, 2, 3, null), '');
  assert.equal(firingPlanShotDisplayTime(startsAt, 1, 3, 20), '12:00:00');
  assert.equal(firingPlanShotDisplayTime(startsAt, 2, 3, 7.5), '12:00:32');
  assert.equal(firingPlanShotDisplayTime(startsAt, 1, 3, 18.5), '12:00:02');
});

test('firing plan displays engagement tick time with seconds', () => {
  const startsAt = new Date(2026, 10, 30, 21, 35, 0).toISOString();
  assert.equal(firingPlanTickDisplayTime(startsAt, 0, 3), '21:35:00');
  assert.equal(firingPlanTickDisplayTime(startsAt, 1, 3), '21:35:20');
  assert.equal(firingPlanTickDisplayTime(startsAt, 2, 3), '21:35:40');
});

test('each firing plan target owns a one-by-one shot schedule', () => {
  const startsAt = new Date(2026, 10, 30, 21, 35, 0).toISOString();
  const firstTarget = firingPlanShotSchedule(startsAt, 0, 4, 3, 20);
  const secondTarget = firingPlanShotSchedule(startsAt, 6, 2, 3, 20);
  assert.deepEqual(firstTarget.map((row) => row.shotNumber), [1, 2, 3, 4]);
  assert.deepEqual(secondTarget.map((row) => row.shotNumber), [1, 2]);
  assert.equal(firstTarget[1].impactTime, '21:35:20');
  assert.equal(firstTarget[1].fireTime, '21:35:00');
});

test('simulation snapshot starts at least one minute before the plan', () => {
  const plan = readyPlan();
  assert.equal(firingPlanExecutionReadiness(plan).ready, true);
  const execution = buildFiringPlanSimulationExecution(plan);
  assert.ok(execution);
  assert.equal(new Date(plan.startsAt) - new Date(execution.displayStartsAt) >= 60_000, true);
  assert.equal(execution.scheduleSnapshot.targets[0].pairs[0].shots.length, 10);
  assert.equal(execution.scheduleSnapshot.totalRounds, 60);
});

test('canonical firing plan target with no pair assignment cannot execute', () => {
  const plan = readyPlan();
  plan.engagements[0].pairAssignments = [];
  const readiness = firingPlanExecutionReadiness(plan);
  assert.equal(readiness.ready, false);
  assert.equal(readiness.failures.some((failure) => failure.includes('ยังไม่ได้เลือกคู่ยิง')), true);
  assert.equal(buildFiringPlanSimulationExecution(plan), null);
});

test('runtime sequence is countdown, FIRE, post-fire 0-4, then next countdown 15', () => {
  const execution = buildFiringPlanSimulationExecution(readyPlan());
  const first = execution.scheduleSnapshot.targets[0].pairs[0].shots[0];
  const firstFire = new Date(first.fireAt).getTime();
  assert.equal(firingPlanExecutionState(execution, firstFire - 14_500).phase, 'COUNTDOWN');
  assert.equal(firingPlanExecutionState(execution, firstFire - 14_500).secondsToFire, 15);
  assert.equal(firingPlanExecutionState(execution, firstFire + 100).phase, 'FIRE');
  assert.equal(firingPlanExecutionState(execution, firstFire + 900).postSecond, 0);
  assert.equal(firingPlanExecutionState(execution, firstFire + 4_100).postSecond, 4);
  const nextCountdown = firingPlanExecutionState(execution, firstFire + 5_000);
  assert.equal(nextCountdown.phase, 'COUNTDOWN');
  assert.equal(nextCountdown.secondsToFire, 15);
});

test('completed simulation remains completed after the final impact', () => {
  const execution = buildFiringPlanSimulationExecution(readyPlan());
  const finalImpact = new Date(execution.executionEndsAt).getTime();
  assert.equal(firingPlanExecutionState(execution, finalImpact - 1).phase, 'WAIT_IMPACT');
  assert.equal(firingPlanExecutionState(execution, finalImpact).phase, 'COMPLETED');
});

test('multi-unit simulation exposes one alert stream per pair with shared impact time', () => {
  const plan = readyPlan();
  const base = plan.engagements[0];
  plan.pairs = [
    { id: 'pair-1', firingUnitId: 'unit-1', firingPointId: 'fp-1', firingUnit: { id: 'unit-1', callSign: 'A', gunCount: 6 }, firingPoint: { id: 'fp-1', name: 'FP A' } },
    { id: 'pair-2', firingUnitId: 'unit-2', firingPointId: 'fp-2', firingUnit: { id: 'unit-2', callSign: 'B', gunCount: 4 }, firingPoint: { id: 'fp-2', name: 'FP B' } },
  ];
  base.pairAssignments = [
    { id: 'assignment-1', pair: plan.pairs[0], computationStatus: 'UPDATED', computationSnapshot: base.computationSnapshot },
    {
      id: 'assignment-2',
      pair: plan.pairs[1],
      computationStatus: 'UPDATED',
      computationSnapshot: { values: { deflectionToFire: 4100, qe: 240, tableReadings: { F: { tof: 26 } } } },
    },
  ];
  const execution = buildFiringPlanSimulationExecution(plan);
  const [left, right] = execution.scheduleSnapshot.targets[0].pairs;
  assert.equal(left.shots[0].impactAt, right.shots[0].impactAt);
  assert.notEqual(left.shots[0].fireAt, right.shots[0].fireAt);
  assert.equal(execution.scheduleSnapshot.totalRounds, 100);
  assert.equal(firingPlanExecutionStates(execution, new Date(left.shots[0].fireAt).getTime() - 1_000).length, 2);
});
