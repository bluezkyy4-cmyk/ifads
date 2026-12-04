export const FIRING_PLAN_RATE = 3;
export const FIRING_PLAN_MAX_MINUTES = 60;

function roundHalfToEven(value, step = 1) {
  const numeric = Number(value);
  const increment = Number(step);
  if (!Number.isFinite(numeric) || !Number.isFinite(increment) || increment <= 0) return null;
  const scaled = numeric / increment;
  const floor = Math.floor(scaled);
  const fraction = scaled - floor;
  const epsilon = 1e-10;
  if (Math.abs(fraction - 0.5) < epsilon) {
    return (floor % 2 === 0 ? floor : floor + 1) * increment;
  }
  return Math.round(scaled) * increment;
}

export function firingPlanRoundedTimeOfFlight(value) {
  if (value == null || value === '' || Number(value) < 0) return null;
  return roundHalfToEven(value, 1);
}

export function firingPlanTimeOfFlightFromValues(values = {}) {
  const rawTimeOfFlight = values?.tableReadings?.F?.tof
    ?? values?.tableFReadingRow?.tof_sec
    ?? values?.tableReadings?.tof
    ?? null;
  return firingPlanRoundedTimeOfFlight(rawTimeOfFlight);
}

export function firingPlanEngagementTimeOfFlight(engagement) {
  return firingPlanTimeOfFlightFromValues(engagement?.computationSnapshot?.values || {});
}

export function firingPlanEngagementEvidenceReady(engagement) {
  if (Array.isArray(engagement?.pairAssignments)) {
    return engagement.pairAssignments.length > 0
      && engagement.pairAssignments.every((assignment) => firingPlanEngagementEvidenceReady(assignment));
  }
  const status = String(engagement?.computationStatus || '').toUpperCase();
  return !engagement?.stale
    && ['READY', 'UPDATED'].includes(status)
    && firingPlanEngagementTimeOfFlight(engagement) != null;
}

export function projectFiringPlanEngagements(engagements = [], ratePerMinute, durationMinutes, gunCount = 0) {
  const rate = Number(ratePerMinute);
  const totalTicks = Number(durationMinutes) * rate;
  if (rate !== FIRING_PLAN_RATE) return [];
  if (!Number.isInteger(totalTicks) || totalTicks < rate) return [];
  const guns = Math.max(0, Number(gunCount) || 0);
  return [...engagements]
    .sort((left, right) => Number(left.startTick) - Number(right.startTick))
    .map((row, index, sorted) => {
      const startTick = Number(row.startTick);
      const requestedEndTick = startTick + Number(row.requestedDurationMinutes) * rate;
      const nextStartTick = sorted[index + 1] == null ? null : Number(sorted[index + 1].startTick);
      const effectiveEndTick = Math.max(
        startTick,
        Math.min(requestedEndTick, totalTicks, nextStartTick == null ? totalTicks : nextStartTick - rate),
      );
      const shotCount = effectiveEndTick - startTick + 1;
      return {
        ...row,
        startTick,
        requestedEndTick,
        effectiveEndTick,
        wasClamped: effectiveEndTick < requestedEndTick,
        shotCount,
        totalRounds: shotCount * guns,
      };
    });
}

export function firingPlanTickAvailability(engagements = [], tick, ratePerMinute, durationMinutes) {
  const rate = Number(ratePerMinute);
  const totalTicks = Number(durationMinutes) * rate;
  const candidate = Number(tick);
  if (!Number.isInteger(candidate) || candidate < 0 || candidate > totalTicks) {
    return { allowed: false, reason: 'อยู่นอกห้วงเวลาแผน' };
  }
  const sorted = [...engagements].sort((left, right) => Number(left.startTick) - Number(right.startTick));
  if (sorted.some((row) => Number(row.startTick) === candidate)) {
    return { allowed: false, reason: 'มีเป้าหมายเริ่มที่ขีดนี้แล้ว' };
  }
  const previous = [...sorted].reverse().find((row) => Number(row.startTick) < candidate);
  if (previous) {
    const previousRequestedEnd = Number(previous.startTick) + Number(previous.requestedDurationMinutes) * rate;
    if (candidate < previousRequestedEnd + rate) {
      return { allowed: false, reason: 'ต้องห่างจากนัดสุดท้ายก่อนหน้าอย่างน้อย 1 นาที' };
    }
  }
  const next = sorted.find((row) => Number(row.startTick) > candidate);
  if (next && Number(next.startTick) < candidate + rate) {
    return { allowed: false, reason: 'ต้องห่างจากเป้าหมายถัดไปอย่างน้อย 1 นาที' };
  }
  return { allowed: true, reason: '' };
}

export function combineLocalDateTime(date, time) {
  const matchDate = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date || ''));
  const matchTime = /^(\d{2}):(\d{2})$/.exec(String(time || ''));
  if (!matchDate || !matchTime) return '';
  const value = new Date(
    Number(matchDate[1]),
    Number(matchDate[2]) - 1,
    Number(matchDate[3]),
    Number(matchTime[1]),
    Number(matchTime[2]),
    0,
    0,
  );
  return Number.isNaN(value.getTime()) ? '' : value.toISOString();
}

export function splitLocalDateTime(value = new Date()) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return { date: '', time: '' };
  return {
    date: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`,
    time: `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`,
  };
}

function clockMinutes(value) {
  const match = /^(\d{2}):(\d{2})$/.exec(String(value || ''));
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

function formatClockMinutes(value) {
  const minutesInDay = 24 * 60;
  const normalized = ((Number(value) % minutesInDay) + minutesInDay) % minutesInDay;
  return `${String(Math.floor(normalized / 60)).padStart(2, '0')}:${String(normalized % 60).padStart(2, '0')}`;
}

export function firingPlanEndTime(startTime, durationMinutes) {
  const start = clockMinutes(startTime);
  const duration = Number(durationMinutes);
  if (start == null || !Number.isInteger(duration) || duration < 0) return '';
  return formatClockMinutes(start + duration);
}

export function firingPlanStartTime(endTime, durationMinutes) {
  const end = clockMinutes(endTime);
  const duration = Number(durationMinutes);
  if (end == null || !Number.isInteger(duration) || duration < 0) return '';
  return formatClockMinutes(end - duration);
}

export function firingPlanDurationMinutes(startTime, endTime) {
  const start = clockMinutes(startTime);
  const end = clockMinutes(endTime);
  if (start == null || end == null) return '';
  const difference = end - start;
  return String(difference < 0 ? difference + 24 * 60 : difference);
}

export function combinePlanReferenceDateTime(date, time, startTime, durationMinutes) {
  const startsAt = combineLocalDateTime(date, startTime);
  const baseReference = combineLocalDateTime(date, time);
  const duration = Number(durationMinutes);
  if (!startsAt || !baseReference || !Number.isInteger(duration) || duration < 0) return '';
  const startMs = new Date(startsAt).getTime();
  const midpointMs = startMs + duration * 30_000;
  const baseMs = new Date(baseReference).getTime();
  const dayMs = 24 * 60 * 60_000;
  const referenceMs = [baseMs - dayMs, baseMs, baseMs + dayMs]
    .sort((left, right) => Math.abs(left - midpointMs) - Math.abs(right - midpointMs))[0];
  return new Date(referenceMs).toISOString();
}

export function firingPlanRelativeMinuteLabel(referenceAt, valueAt) {
  const reference = new Date(referenceAt);
  const value = new Date(valueAt);
  if (Number.isNaN(reference.getTime()) || Number.isNaN(value.getTime())) return '';
  const offset = Math.round((value.getTime() - reference.getTime()) / 60_000);
  if (offset === 0) return 'น';
  return offset < 0 ? `น-${Math.abs(offset)}` : `น+${offset}`;
}

export function firingPlanTickRelativeLabel(startsAt, hHourAt, tick, ratePerMinute = FIRING_PLAN_RATE) {
  const start = new Date(startsAt);
  const rate = Number(ratePerMinute);
  if (Number.isNaN(start.getTime()) || rate !== FIRING_PLAN_RATE || !Number.isFinite(Number(tick))) return '';
  const tickAt = new Date(start.getTime() + Number(tick) * 60_000 / rate);
  return firingPlanRelativeMinuteLabel(hHourAt, tickAt);
}

export function firingPlanHHourWithinWindow(startsAt, hHourAt, durationMinutes) {
  const start = new Date(startsAt);
  const reference = new Date(hHourAt);
  const duration = Number(durationMinutes);
  if (Number.isNaN(start.getTime()) || Number.isNaN(reference.getTime()) || !Number.isInteger(duration) || duration < 0) return false;
  const endMs = start.getTime() + duration * 60_000;
  return reference.getTime() >= start.getTime() && reference.getTime() <= endMs;
}

export function firingPlanTickClock(startsAt, tick, ratePerMinute) {
  const date = new Date(startsAt);
  const rate = Number(ratePerMinute);
  if (Number.isNaN(date.getTime()) || !Number.isInteger(rate) || rate <= 0) return '';
  const next = new Date(date.getTime() + Number(tick) * 60_000 / rate);
  return `${String(next.getHours()).padStart(2, '0')}${String(next.getMinutes()).padStart(2, '0')}${String(next.getSeconds()).padStart(2, '0')}`;
}

export function firingPlanTickDisplayTime(startsAt, tick, ratePerMinute = FIRING_PLAN_RATE) {
  const compact = firingPlanTickClock(startsAt, tick, ratePerMinute);
  if (!/^\d{6}$/.test(compact)) return '';
  return `${compact.slice(0, 2)}:${compact.slice(2, 4)}:${compact.slice(4, 6)}`;
}

export function firingPlanShotClock(startsAt, tick, ratePerMinute, timeOfFlightSeconds) {
  const date = new Date(startsAt);
  const rate = Number(ratePerMinute);
  const timeOfFlight = firingPlanRoundedTimeOfFlight(timeOfFlightSeconds);
  if (
    Number.isNaN(date.getTime())
    || !Number.isInteger(rate)
    || rate <= 0
    || timeOfFlight == null
  ) return '';
  const impactTime = date.getTime() + Number(tick) * 60_000 / rate;
  const fireTime = new Date(impactTime - timeOfFlight * 1_000);
  return `${String(fireTime.getHours()).padStart(2, '0')}${String(fireTime.getMinutes()).padStart(2, '0')}${String(fireTime.getSeconds()).padStart(2, '0')}`;
}

export function firingPlanShotDisplayTime(startsAt, tick, ratePerMinute, timeOfFlightSeconds) {
  const compact = firingPlanShotClock(startsAt, tick, ratePerMinute, timeOfFlightSeconds);
  if (!/^\d{6}$/.test(compact)) return '';
  return `${compact.slice(0, 2)}:${compact.slice(2, 4)}:${compact.slice(4, 6)}`;
}

export function firingPlanShotSchedule(
  startsAt,
  startTick,
  shotCount,
  ratePerMinute = FIRING_PLAN_RATE,
  timeOfFlightSeconds = null,
) {
  const firstTick = Number(startTick);
  const count = Number(shotCount);
  if (!Number.isInteger(firstTick) || firstTick < 0 || !Number.isInteger(count) || count < 0) return [];
  return Array.from({ length: count }, (_, index) => {
    const shotTick = firstTick + index;
    return {
      shotNumber: index + 1,
      shotTick,
      impactTime: firingPlanTickDisplayTime(startsAt, shotTick, ratePerMinute),
      fireTime: firingPlanShotDisplayTime(startsAt, shotTick, ratePerMinute, timeOfFlightSeconds),
    };
  });
}

export function firingPlanExecutionReadiness(plan) {
  const projected = projectFiringPlanEngagements(
    plan?.engagements || [],
    plan?.ratePerMinute,
    plan?.durationMinutes,
    0,
  );
  const failures = [];
  if (!projected.length) failures.push('ต้องมีเป้าหมายอย่างน้อย 1 เป้าหมาย');
  projected.forEach((engagement) => {
    const targetNumber = engagement?.target?.number || 'TGT';
    const assignments = Array.isArray(engagement?.pairAssignments) ? engagement.pairAssignments : [{
      ...engagement,
      pair: plan?.pairs?.[0] || { firingUnit: plan?.firingUnit, firingPoint: plan?.firingPoint },
    }];
    if (!assignments.length) failures.push(`${targetNumber}: ยังไม่ได้เลือกคู่ยิง`);
    assignments.forEach((assignment) => {
      const pairLabel = assignment?.pair?.firingUnit?.callSign
        || assignment?.pair?.firingUnit?.shortName
        || assignment?.pair?.firingUnit?.unitName
        || 'หน่วยยิง';
      if (!firingPlanEngagementEvidenceReady(assignment)) {
        failures.push(`${targetNumber} · ${pairLabel}: หลักฐานยังไม่พร้อม`);
        return;
      }
      const values = assignment?.computationSnapshot?.values || {};
      const special = assignment?.activeSpecialBatch;
      if (special) {
        const gunCount = Number(assignment?.pair?.firingUnit?.gunCount || 0);
        const guns = special.gunResults || [];
        if (guns.length !== gunCount || guns.some((row) => row?.finalData?.deflection == null || row?.finalData?.qe == null)) {
          failures.push(`${targetNumber} · ${pairLabel}: ตัวแก้พิเศษไม่ครบทุกกระบอก`);
        }
      } else if (values.deflectionToFire == null || values.qe == null) {
        failures.push(`${targetNumber} · ${pairLabel}: มุมทิศหรือมุมยิงไม่ครบ`);
      }
    });
  });
  return { ready: failures.length === 0, failures, targetCount: projected.length };
}

function firingDataForRuntime(source) {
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
  return { mode: 'BASE', deflection: values.deflectionToFire ?? null, qe: values.qe ?? null };
}

function simulationAssignments(plan, engagement) {
  if (Array.isArray(engagement?.pairAssignments)) return engagement.pairAssignments;
  return [{
    id: `${engagement.id}:legacy-pair`,
    ...engagement,
    pair: plan?.pairs?.[0] || {
      id: `${plan.id}:legacy-pair`,
      firingUnitId: plan.firingUnitId,
      firingPointId: plan.firingPointId,
      firingUnit: plan.firingUnit,
      firingPoint: plan.firingPoint,
    },
  }];
}

export function buildFiringPlanSimulationExecution(plan) {
  const readiness = firingPlanExecutionReadiness(plan);
  if (!readiness.ready) return null;
  const rate = Number(plan.ratePerMinute || FIRING_PLAN_RATE);
  const projected = projectFiringPlanEngagements(
    plan.engagements || [],
    rate,
    plan.durationMinutes,
    0,
  );
  const planStartMs = new Date(plan.startsAt).getTime();
  const targets = projected.map((engagement) => {
    const impacts = Array.from({ length: engagement.shotCount }, (_, index) => {
      const impactAtMs = planStartMs + (engagement.startTick + index) * 60_000 / rate;
      return {
        shotNumber: index + 1,
        impactAt: new Date(impactAtMs).toISOString(),
      };
    });
    return {
      engagementId: engagement.id,
      targetNumber: engagement?.target?.number || 'TGT',
      targetLabel: engagement?.target?.label || '',
      impacts,
      pairs: simulationAssignments(plan, engagement).map((assignment) => {
        const pair = assignment.pair || {};
        const timeOfFlightSeconds = firingPlanEngagementTimeOfFlight(assignment);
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
          timeOfFlightSeconds,
          totalRounds: engagement.shotCount * gunCount,
          firingData: firingDataForRuntime(assignment),
          shots: impacts.map((impact, index) => {
            const impactAtMs = new Date(impact.impactAt).getTime();
            return {
              id: `${engagement.id}:${assignment.id}:${index + 1}`,
              shotNumber: index + 1,
              fireAt: new Date(impactAtMs - timeOfFlightSeconds * 1_000).toISOString(),
              impactAt: impact.impactAt,
            };
          }),
        };
      }),
    };
  });
  const shots = targets.flatMap((target) => target.pairs.flatMap((pair) => pair.shots));
  if (!shots.length) return null;
  const firstFireMs = Math.min(...shots.map((shot) => new Date(shot.fireAt).getTime()));
  const lastImpactMs = Math.max(...shots.map((shot) => new Date(shot.impactAt).getTime()));
  const displayStartsAtMs = Math.min(planStartMs - 60_000, firstFireMs - 15_000);
  return {
    id: `simulation:${plan.id}`,
    firingPlanId: plan.id,
    scenarioId: plan.scenarioId,
    revision: 1,
    simulation: true,
    displayStartsAt: new Date(displayStartsAtMs).toISOString(),
    executionStartsAt: new Date(firstFireMs).toISOString(),
    executionEndsAt: new Date(lastImpactMs).toISOString(),
    scheduleSnapshot: {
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
      ratePerMinute: rate,
      totalRounds: targets.reduce((sum, target) => sum + target.pairs.reduce((pairSum, pair) => pairSum + Number(pair.totalRounds || 0), 0), 0),
      lateRestart: null,
      targets,
    },
  };
}

export function firingPlanExecutionShots(execution, streamId = '') {
  return (execution?.scheduleSnapshot?.targets || []).flatMap((target, targetIndex) => {
    const pairs = target?.pairs?.length ? target.pairs : [{
      pairId: 'legacy',
      assignmentId: 'legacy',
      firingUnitName: execution?.scheduleSnapshot?.plan?.firingUnitName || '',
      firingPointName: execution?.scheduleSnapshot?.plan?.firingPointName || '',
      timeOfFlightSeconds: target.timeOfFlightSeconds,
      firingData: target.firingData,
      shots: target.shots || [],
    }];
    return pairs.flatMap((pair) => {
      const pairStreamId = String(pair.assignmentId || pair.pairId || 'legacy');
      if (streamId && pairStreamId !== String(streamId)) return [];
      return (pair.shots || []).map((shot, shotIndex) => ({
        ...shot,
        pair,
        streamId: pairStreamId,
        target,
        targetIndex,
        shotIndex,
        fireAtMs: new Date(shot.fireAt).getTime(),
        impactAtMs: new Date(shot.impactAt).getTime(),
      }));
    });
  }).sort((left, right) => left.fireAtMs - right.fireAtMs || left.targetIndex - right.targetIndex);
}

export function firingPlanExecutionState(execution, now = Date.now(), streamId = '') {
  const nowMs = Number(now);
  const shots = firingPlanExecutionShots(execution, streamId);
  const base = {
    execution,
    streamId: streamId || shots[0]?.streamId || 'legacy',
    pair: shots[0]?.pair || null,
    phase: 'SCHEDULED',
    nowMs,
    nextEventAt: Number.POSITIVE_INFINITY,
    eventKey: `${execution?.id || 'execution'}:${streamId || 'legacy'}:scheduled`,
  };
  if (!shots.length) return { ...base, phase: 'EMPTY' };
  if (execution?.cancelledAt) return { ...base, phase: 'CANCELLED' };
  const finalImpactMs = Math.max(...shots.map((shot) => shot.impactAtMs));
  if (nowMs >= finalImpactMs) {
    const last = shots[shots.length - 1];
    return { ...base, phase: 'COMPLETED', shot: last, target: last.target, nextEventAt: finalImpactMs };
  }

  const current = [...shots].reverse().find((shot) => shot.fireAtMs <= nowMs);
  if (current) {
    const elapsed = nowMs - current.fireAtMs;
    if (elapsed >= 0 && elapsed < 700) {
      return {
        ...base,
        phase: 'FIRE',
        shot: current,
        target: current.target,
        nextEventAt: current.fireAtMs,
        eventKey: `${execution.id}:${current.id}:fire`,
      };
    }
    if (elapsed >= 700 && elapsed < 5_000) {
      const postSecond = Math.min(4, Math.floor(elapsed / 1_000));
      return {
        ...base,
        phase: 'POST_FIRE',
        shot: current,
        target: current.target,
        postSecond,
        nextEventAt: current.fireAtMs + 5_000,
        eventKey: `${execution.id}:${current.id}:post:${postSecond}`,
      };
    }
  }

  const next = shots.find((shot) => shot.fireAtMs > nowMs);
  if (next) {
    const secondsToFire = Math.ceil((next.fireAtMs - nowMs) / 1_000);
    if (secondsToFire <= 15) {
      return {
        ...base,
        phase: 'COUNTDOWN',
        shot: next,
        target: next.target,
        secondsToFire,
        nextEventAt: next.fireAtMs,
        eventKey: `${execution.id}:${next.id}:countdown:${secondsToFire}`,
      };
    }
    const previous = current;
    const previousWasTargetEnd = previous
      && previous.shotIndex === (previous.pair?.shots?.length || 0) - 1
      && previous.targetIndex !== next.targetIndex;
    if (previousWasTargetEnd) {
      return {
        ...base,
        phase: 'TARGET_COMPLETE',
        shot: previous,
        target: previous.target,
        nextShot: next,
        nextTarget: next.target,
        secondsToNext: Math.max(0, Math.ceil((next.fireAtMs - nowMs) / 1_000)),
        nextEventAt: next.fireAtMs - 15_000,
        eventKey: `${execution.id}:${previous.target.engagementId}:complete`,
      };
    }
    return {
      ...base,
      phase: 'PREP',
      shot: next,
      target: next.target,
      secondsToFire,
      nextEventAt: next.fireAtMs - 15_000,
      eventKey: `${execution.id}:${next.id}:prep`,
    };
  }

  const last = shots[shots.length - 1];
  return {
    ...base,
    phase: 'WAIT_IMPACT',
    shot: last,
    target: last.target,
    secondsToImpact: Math.max(0, Math.ceil((finalImpactMs - nowMs) / 1_000)),
    nextEventAt: finalImpactMs,
    eventKey: `${execution.id}:wait-impact`,
  };
}

export function formatFiringPlanDuration(seconds) {
  const total = Math.max(0, Math.ceil(Number(seconds) || 0));
  const minutes = Math.floor(total / 60);
  const remainder = total % 60;
  return minutes > 0 ? `${minutes} นาที ${remainder} วินาที` : `${remainder} วินาที`;
}

export function firingPlanExecutionStates(execution, now = Date.now()) {
  const streamIds = [...new Set(firingPlanExecutionShots(execution).map((shot) => shot.streamId))];
  return (streamIds.length ? streamIds : ['legacy']).map((streamId) => (
    firingPlanExecutionState(execution, now, streamId)
  ));
}

export function sortFiringPlans(plans = [], now = Date.now()) {
  const time = Number(now);
  const upcoming = plans.filter((plan) => new Date(plan.endsAt).getTime() >= time)
    .sort((left, right) => new Date(left.startsAt) - new Date(right.startsAt));
  const past = plans.filter((plan) => new Date(plan.endsAt).getTime() < time)
    .sort((left, right) => new Date(right.startsAt) - new Date(left.startsAt));
  return [...upcoming, ...past];
}
