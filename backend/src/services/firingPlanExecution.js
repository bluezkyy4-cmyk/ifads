const { FIRING_PLAN_RATE, projectEngagements } = require('./firingPlanSchedule');

const SHOT_INTERVAL_MS = 60_000 / FIRING_PLAN_RATE;
const COUNTDOWN_MS = 15_000;
const POST_FIRE_MS = 5_000;

function executionError(message, code, details = {}) {
  const error = new Error(message);
  error.status = 409;
  error.code = code;
  error.details = details;
  return error;
}

function roundHalfToEven(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric < 0) return null;
  const floor = Math.floor(numeric);
  const fraction = numeric - floor;
  if (Math.abs(fraction - 0.5) < 1e-10) return floor % 2 === 0 ? floor : floor + 1;
  return Math.round(numeric);
}

function timeOfFlightSeconds(source) {
  const values = source?.computationSnapshot?.values || {};
  return roundHalfToEven(
    values?.tableReadings?.F?.tof
      ?? values?.tableFReadingRow?.tof_sec
      ?? values?.tableReadings?.tof,
  );
}

function firingDataSnapshot(source) {
  const special = source?.activeSpecialBatch;
  if (special) {
    return {
      mode: 'SPECIAL',
      guns: [...(special.gunResults || [])]
        .sort((left, right) => Number(left?.gunNumber) - Number(right?.gunNumber))
        .map((row) => ({
          gunNumber: Number(row?.gunNumber),
          deflection: row?.finalData?.deflection ?? null,
          qe: row?.finalData?.qe ?? null,
        })),
    };
  }
  const values = source?.computationSnapshot?.values || {};
  return {
    mode: 'BASE',
    deflection: values.deflectionToFire ?? null,
    qe: values.qe ?? null,
  };
}

function engagementAssignments(plan, engagement) {
  if (Array.isArray(engagement?.pairAssignments)) {
    return engagement.pairAssignments;
  }
  return [{
    id: `${engagement.id}:legacy-pair`,
    computationStatus: engagement.computationStatus,
    computationSnapshot: engagement.computationSnapshot,
    stale: engagement.stale,
    activeSpecialBatch: engagement.activeSpecialBatch,
    pair: plan?.pairs?.[0] || {
      id: `${plan.id}:legacy-pair`,
      firingUnitId: plan.firingUnitId,
      firingPointId: plan.firingPointId,
      firingUnit: plan.firingUnit,
      firingPoint: plan.firingPoint,
    },
  }];
}

function assertExecutionReady(plan) {
  const engagements = plan?.engagements || [];
  if (!engagements.length) {
    throw executionError('ต้องมีเป้าหมายอย่างน้อย 1 เป้าหมายก่อนเปิดใช้งาน', 'FIRING_PLAN_EXECUTION_EMPTY');
  }
  const failures = [];
  engagements.forEach((engagement) => {
    const targetNumber = engagement?.target?.number || 'TGT';
    const assignments = engagementAssignments(plan, engagement);
    if (!assignments.length) failures.push(`${targetNumber}: ยังไม่ได้เลือกคู่หน่วยยิง–ที่ตั้งยิง`);
    assignments.forEach((assignment) => {
      const pair = assignment.pair || assignment.firingPlanPair || {};
      const pairLabel = pair.firingUnit?.callSign || pair.firingUnit?.shortName || pair.firingUnit?.unitName || 'หน่วยยิง';
      const status = String(assignment?.computationStatus || '').toUpperCase();
      const tof = timeOfFlightSeconds(assignment);
      const firingData = firingDataSnapshot(assignment);
      const gunCount = Number(pair?.firingUnit?.gunCount || 0);
      if (assignment?.stale || !['READY', 'UPDATED'].includes(status)) {
        failures.push(`${targetNumber} · ${pairLabel}: หลักฐานไม่พร้อมหรือข้อมูลล้าสมัย`);
      }
      if (tof == null) failures.push(`${targetNumber} · ${pairLabel}: ไม่มีเวลาแล่น Table F`);
      if (firingData.mode === 'BASE' && (firingData.deflection == null || firingData.qe == null)) {
        failures.push(`${targetNumber} · ${pairLabel}: มุมทิศหรือมุมยิงไม่ครบ`);
      }
      if (firingData.mode === 'SPECIAL') {
        const guns = firingData.guns || [];
        const numbers = new Set(guns.map((row) => row.gunNumber));
        if (
          guns.length !== gunCount
          || numbers.size !== gunCount
          || guns.some((row) => row.deflection == null || row.qe == null)
        ) failures.push(`${targetNumber} · ${pairLabel}: ตัวแก้พิเศษไม่ครบทุกกระบอก`);
      }
    });
  });
  if (failures.length) {
    throw executionError(
      `ยังเปิดใช้งานไม่ได้: ${failures.join(' · ')}`,
      'FIRING_PLAN_EXECUTION_NOT_READY',
      { failures },
    );
  }
}

function pairSnapshot(engagement, assignment, impacts) {
  const pair = assignment.pair || assignment.firingPlanPair || {};
  const tof = timeOfFlightSeconds(assignment);
  const gunCount = Number(pair?.firingUnit?.gunCount || 0);
  return {
    assignmentId: assignment.id,
    pairId: pair.id,
    firingUnitId: pair.firingUnitId || pair.firingUnit?.id || null,
    firingUnitName: pair.firingUnit?.shortName || pair.firingUnit?.unitName || pair.firingUnit?.name || '',
    firingUnitCallSign: pair.firingUnit?.callSign || '',
    firingPointId: pair.firingPointId || pair.firingPoint?.id || null,
    firingPointName: pair.firingPoint?.name || '',
    gunCount,
    timeOfFlightSeconds: tof,
    totalRounds: impacts.length * gunCount,
    firingData: firingDataSnapshot(assignment),
    shots: impacts.map((impactAtMs, index) => ({
      id: `${engagement.id}:${assignment.id}:${index + 1}`,
      shotNumber: index + 1,
      fireAt: new Date(impactAtMs - tof * 1_000).toISOString(),
      impactAt: new Date(impactAtMs).toISOString(),
    })),
  };
}

function originalTargetSchedule(plan, engagement) {
  const planStartMs = new Date(plan.startsAt).getTime();
  const impacts = Array.from({ length: Number(engagement.shotCount || 0) }, (_, index) => (
    planStartMs + (Number(engagement.startTick) + index) * SHOT_INTERVAL_MS
  ));
  return {
    engagementId: engagement.id,
    targetNumber: engagement?.target?.number || 'TGT',
    targetLabel: engagement?.target?.label || '',
    impacts: impacts.map((impactAtMs, index) => ({
      shotNumber: index + 1,
      impactAt: new Date(impactAtMs).toISOString(),
    })),
    pairs: engagementAssignments(plan, engagement).map((assignment) => pairSnapshot(engagement, assignment, impacts)),
  };
}

function targetShots(target) {
  return (target?.pairs || []).flatMap((pair) => pair.shots || []);
}

function targetFirstFireMs(target) {
  return Math.min(...targetShots(target).map((shot) => new Date(shot.fireAt).getTime()));
}

function targetLastFireMs(target) {
  return Math.max(...targetShots(target).map((shot) => new Date(shot.fireAt).getTime()));
}

function restartTarget(target, nowMs) {
  const maxTof = Math.max(...(target.pairs || []).map((pair) => Number(pair.timeOfFlightSeconds || 0)));
  const firstImpactMs = nowMs + COUNTDOWN_MS + maxTof * 1_000;
  const impacts = (target.impacts || []).map((impact, index) => ({
    ...impact,
    impactAt: new Date(firstImpactMs + index * SHOT_INTERVAL_MS).toISOString(),
  }));
  const pairs = (target.pairs || []).map((pair) => ({
    ...pair,
    shots: impacts.map((impact, index) => {
      const impactAtMs = new Date(impact.impactAt).getTime();
      return {
        ...pair.shots[index],
        fireAt: new Date(impactAtMs - Number(pair.timeOfFlightSeconds || 0) * 1_000).toISOString(),
        impactAt: impact.impactAt,
      };
    }),
  }));
  return { ...target, impacts, pairs };
}

function buildExecutionSchedule(plan, { now = new Date() } = {}) {
  assertExecutionReady(plan);
  const nowMs = new Date(now).getTime();
  if (!Number.isFinite(nowMs)) throw executionError('เวลา Server ไม่ถูกต้อง', 'FIRING_PLAN_EXECUTION_TIME_INVALID');
  const projected = projectEngagements(plan.engagements || [], plan.ratePerMinute, plan.durationMinutes, 0);
  let targets = projected.map((engagement) => originalTargetSchedule(plan, engagement));
  let lateRestart = null;

  const currentIndex = targets.findIndex((target) => (
    nowMs >= targetFirstFireMs(target) && nowMs < targetLastFireMs(target) + POST_FIRE_MS
  ));
  if (currentIndex >= 0) {
    const current = targets[currentIndex];
    const restarted = restartTarget(current, nowMs);
    const next = targets[currentIndex + 1];
    if (next) {
      const availableUntilMs = targetFirstFireMs(next) - COUNTDOWN_MS;
      const requiredUntilMs = targetLastFireMs(restarted) + POST_FIRE_MS;
      if (requiredUntilMs > availableUntilMs) {
        const missingSeconds = Math.ceil((requiredUntilMs - availableUntilMs) / 1_000);
        throw executionError(
          `เริ่ม ${current.targetNumber} ใหม่ไม่ได้: ขาด ${missingSeconds} วินาทีก่อน ${next.targetNumber}`,
          'FIRING_PLAN_EXECUTION_LATE_COLLISION',
          { missingSeconds, currentTarget: current.targetNumber, nextTarget: next.targetNumber },
        );
      }
    }
    targets = targets.slice(currentIndex);
    targets[0] = restarted;
    lateRestart = {
      engagementId: current.engagementId,
      targetNumber: current.targetNumber,
      restartedAt: new Date(nowMs).toISOString(),
    };
  } else {
    targets = targets.filter((target) => targetLastFireMs(target) + POST_FIRE_MS > nowMs);
  }

  const allShots = targets.flatMap(targetShots);
  if (!allShots.length) {
    throw executionError('ห้วงเวลาสั่งยิงทั้งหมดผ่านไปแล้ว', 'FIRING_PLAN_EXECUTION_FINISHED');
  }
  const firstFireMs = Math.min(...allShots.map((shot) => new Date(shot.fireAt).getTime()));
  const lastImpactMs = Math.max(...allShots.map((shot) => new Date(shot.impactAt).getTime()));
  const planStartMs = new Date(plan.startsAt).getTime();
  const displayStartsAtMs = Math.min(planStartMs - 60_000, firstFireMs - COUNTDOWN_MS);
  const totalRounds = targets.reduce((sum, target) => (
    sum + (target.pairs || []).reduce((pairSum, pair) => pairSum + Number(pair.totalRounds || 0), 0)
  ), 0);

  return {
    displayStartsAt: new Date(displayStartsAtMs),
    executionStartsAt: new Date(firstFireMs),
    executionEndsAt: new Date(lastImpactMs),
    snapshot: {
      version: 2,
      plan: {
        id: plan.id,
        name: plan.name,
        startsAt: plan.startsAt,
        hHourAt: plan.hHourAt,
        endsAt: plan.endsAt,
        pairs: (plan.pairs || []).map((pair) => ({
          id: pair.id,
          firingUnitId: pair.firingUnitId,
          firingUnitName: pair.firingUnit?.shortName || pair.firingUnit?.unitName || pair.firingUnit?.name || '',
          firingUnitCallSign: pair.firingUnit?.callSign || '',
          firingPointId: pair.firingPointId,
          firingPointName: pair.firingPoint?.name || '',
          gunCount: Number(pair.firingUnit?.gunCount || 0),
        })),
      },
      ratePerMinute: FIRING_PLAN_RATE,
      totalRounds,
      lateRestart,
      targets,
    },
  };
}

function executionStatus(execution, now = new Date()) {
  if (execution?.cancelledAt) return 'CANCELLED';
  const nowMs = new Date(now).getTime();
  if (nowMs >= new Date(execution?.executionEndsAt).getTime()) return 'COMPLETED';
  if (nowMs < new Date(execution?.displayStartsAt).getTime()) return 'SCHEDULED';
  return 'RUNNING';
}

module.exports = {
  COUNTDOWN_MS,
  POST_FIRE_MS,
  SHOT_INTERVAL_MS,
  assertExecutionReady,
  buildExecutionSchedule,
  executionStatus,
  firingDataSnapshot,
  roundHalfToEven,
  timeOfFlightSeconds,
};
