const crypto = require('crypto');

const FIRING_PLAN_RATE = 3;
const MIN_RATE = FIRING_PLAN_RATE;
const MAX_RATE = FIRING_PLAN_RATE;
const MIN_PLAN_MINUTES = 1;
const MAX_PLAN_MINUTES = 60;

function integerInRange(value, min, max, label) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < min || number > max) {
    const error = new Error(`${label} ต้องเป็นจำนวนเต็ม ${min}-${max}`);
    error.status = 400;
    error.code = 'FIRING_PLAN_INVALID_INPUT';
    throw error;
  }
  return number;
}

function normalizePlanRate(value) {
  return integerInRange(value, FIRING_PLAN_RATE, FIRING_PLAN_RATE, 'อัตราการยิง');
}

function normalizePlanDuration(value) {
  return integerInRange(value, MIN_PLAN_MINUTES, MAX_PLAN_MINUTES, 'ระยะเวลาแผน');
}

function normalizeEngagementDuration(value) {
  return integerInRange(value, 1, MAX_PLAN_MINUTES, 'ระยะเวลายิงเป้าหมาย');
}

function normalizeStartTick(value, totalTicks) {
  return integerInRange(value, 0, totalTicks, 'ตำแหน่งเริ่มยิง');
}

function planEnd(startsAt, durationMinutes) {
  return new Date(new Date(startsAt).getTime() + durationMinutes * 60_000);
}

function plansRespectGap(aStart, aEnd, bStart, bEnd, gapMs = 60_000) {
  const a0 = new Date(aStart).getTime();
  const a1 = new Date(aEnd).getTime();
  const b0 = new Date(bStart).getTime();
  const b1 = new Date(bEnd).getTime();
  return a1 + gapMs <= b0 || b1 + gapMs <= a0;
}

function projectEngagements(engagements, ratePerMinute, durationMinutes, gunCount) {
  const rate = normalizePlanRate(ratePerMinute);
  const planMinutes = normalizePlanDuration(durationMinutes);
  const totalTicks = planMinutes * rate;
  const guns = Math.max(0, Number.isInteger(Number(gunCount)) ? Number(gunCount) : 0);
  const sorted = [...(engagements || [])].sort((a, b) => (
    Number(a.startTick) - Number(b.startTick) || String(a.id || '').localeCompare(String(b.id || ''))
  ));

  return sorted.map((engagement, index) => {
    const startTick = normalizeStartTick(engagement.startTick, totalTicks);
    const requestedDurationMinutes = normalizeEngagementDuration(engagement.requestedDurationMinutes);
    const requestedEndTick = startTick + requestedDurationMinutes * rate;
    const nextStartTick = index + 1 < sorted.length ? Number(sorted[index + 1].startTick) : null;
    const nextLimit = Number.isInteger(nextStartTick) ? nextStartTick - rate : totalTicks;
    const effectiveEndTick = Math.max(startTick, Math.min(requestedEndTick, totalTicks, nextLimit));
    const shotCount = effectiveEndTick - startTick + 1;
    return {
      ...engagement,
      startTick,
      requestedDurationMinutes,
      requestedEndTick,
      effectiveEndTick,
      effectiveDurationTicks: effectiveEndTick - startTick,
      wasClamped: effectiveEndTick < requestedEndTick,
      shotCount,
      totalRounds: shotCount * guns,
    };
  });
}

function assertUniqueStarts(engagements) {
  const starts = new Set();
  for (const engagement of engagements || []) {
    const tick = Number(engagement.startTick);
    if (starts.has(tick)) {
      const error = new Error('มีเป้าหมายเริ่มที่ขีดเวลานี้แล้ว');
      error.status = 409;
      error.code = 'FIRING_PLAN_TICK_OCCUPIED';
      throw error;
    }
    starts.add(tick);
  }
}

// A newly inserted/moved marker must not shorten the engagement immediately
// before it. Existing later engagements may clamp this engagement so the
// requested duration can be restored automatically when space reopens.
function assertMarkerDoesNotTruncatePrevious(engagements, candidate, ratePerMinute) {
  const rate = normalizePlanRate(ratePerMinute);
  const others = (engagements || [])
    .filter((row) => String(row.id || '') !== String(candidate.id || ''))
    .sort((a, b) => Number(a.startTick) - Number(b.startTick));
  const previous = [...others].reverse().find((row) => Number(row.startTick) < Number(candidate.startTick));
  if (previous) {
    const previousRequestedEnd = Number(previous.startTick) + Number(previous.requestedDurationMinutes) * rate;
    if (Number(candidate.startTick) < previousRequestedEnd + rate) {
      const error = new Error('เป้าหมายต้องเริ่มหลังนัดสุดท้ายของเป้าหมายก่อนหน้าอย่างน้อย 1 นาที');
      error.status = 409;
      error.code = 'FIRING_PLAN_TARGET_GAP';
      throw error;
    }
  }
  const next = others.find((row) => Number(row.startTick) > Number(candidate.startTick));
  if (next && Number(next.startTick) < Number(candidate.startTick) + rate) {
    const error = new Error('เป้าหมายต้องห่างจากเป้าหมายถัดไปอย่างน้อย 1 นาที');
    error.status = 409;
    error.code = 'FIRING_PLAN_TARGET_GAP';
    throw error;
  }
}

function canShrinkPlan(engagements, ratePerMinute, nextDurationMinutes) {
  const rate = normalizePlanRate(ratePerMinute);
  const totalTicks = normalizePlanDuration(nextDurationMinutes) * rate;
  return (engagements || []).every((row) => (
    Number(row.startTick) + Number(row.requestedDurationMinutes) * rate <= totalTicks
  ));
}

function stableSignature(value) {
  const sort = (input) => {
    if (Array.isArray(input)) return input.map(sort);
    if (!input || typeof input !== 'object') return input;
    return Object.keys(input).sort().reduce((result, key) => {
      result[key] = sort(input[key]);
      return result;
    }, {});
  };
  return crypto.createHash('sha256').update(JSON.stringify(sort(value))).digest('hex');
}

module.exports = {
  FIRING_PLAN_RATE,
  MAX_PLAN_MINUTES,
  MAX_RATE,
  MIN_PLAN_MINUTES,
  MIN_RATE,
  assertMarkerDoesNotTruncatePrevious,
  assertUniqueStarts,
  canShrinkPlan,
  normalizeEngagementDuration,
  normalizePlanDuration,
  normalizePlanRate,
  normalizeStartTick,
  planEnd,
  plansRespectGap,
  projectEngagements,
  stableSignature,
};
