const FULL_CIRCLE_MILS = 6400;
const HALF_CIRCLE_MILS = 3200;
const PARALLEL_EPSILON = 1e-4;
const BEHIND_EPSILON = -1e-6;

export function normalizeMils(value) {
  if (value === '' || value == null) return null;
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return null;
  const rounded = Math.round(numeric);
  if (Math.abs(numeric - rounded) > 1e-9) return null;
  if (rounded < 0 || rounded >= FULL_CIRCLE_MILS) return null;
  return rounded;
}

export function getBackDirection(directionMils) {
  const normalized = normalizeMils(directionMils);
  if (normalized == null) return null;
  return (normalized + HALF_CIRCLE_MILS) % FULL_CIRCLE_MILS;
}

function rayVector(directionMils) {
  const radians = Number(directionMils) * ((2 * Math.PI) / FULL_CIRCLE_MILS);
  return {
    e: Math.sin(radians),
    n: Math.cos(radians),
  };
}

function cross(left, right) {
  return (left.e * right.n) - (left.n * right.e);
}

function validReference(point) {
  return point
    && Number.isFinite(Number(point.easting))
    && Number.isFinite(Number(point.northing));
}

export function solveHipShootIntersection(refA, directionA, refB, directionB) {
  if (!validReference(refA) || !validReference(refB)) {
    return { ok: false, reason: 'missing-reference' };
  }

  const dirA = normalizeMils(directionA);
  const dirB = normalizeMils(directionB);
  if (dirA == null || dirB == null) {
    return { ok: false, reason: 'invalid-direction' };
  }

  const a = { e: Number(refA.easting), n: Number(refA.northing) };
  const b = { e: Number(refB.easting), n: Number(refB.northing) };
  if (Math.abs(a.e - b.e) < 1e-9 && Math.abs(a.n - b.n) < 1e-9) {
    return { ok: false, reason: 'duplicate-reference' };
  }

  const rayA = rayVector(getBackDirection(dirA));
  const rayB = rayVector(getBackDirection(dirB));
  const denominator = cross(rayA, rayB);
  if (Math.abs(denominator) < PARALLEL_EPSILON) {
    return { ok: false, reason: 'parallel-rays' };
  }

  const delta = { e: b.e - a.e, n: b.n - a.n };
  const distanceOnA = cross(delta, rayB) / denominator;
  const distanceOnB = cross(delta, rayA) / denominator;

  if (distanceOnA < BEHIND_EPSILON || distanceOnB < BEHIND_EPSILON) {
    return {
      ok: false,
      reason: 'behind-ray',
      distanceOnA,
      distanceOnB,
    };
  }

  return {
    ok: true,
    easting: a.e + (distanceOnA * rayA.e),
    northing: a.n + (distanceOnA * rayA.n),
    distanceOnA,
    distanceOnB,
    backDirectionA: getBackDirection(dirA),
    backDirectionB: getBackDirection(dirB),
  };
}
