const RECORD_KIND_OBSERVATION = 'observation';
const REPEAT_FIRE_TYPE = 'ยิงซ้ำ';

function positiveCount(value, fallback = 1) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.max(1, Math.floor(parsed));
}

function explicitRoundNumbers(value) {
  return (String(value ?? '').match(/\d+/g) || [])
    .map(Number)
    .filter((item) => Number.isFinite(item) && item > 0);
}

function jsonObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function isObservationRecord(round = {}) {
  return String(round?.recordKind || round?.corrections?.recordKind || '').trim().toLowerCase()
    === RECORD_KIND_OBSERVATION;
}

function isEndOfMissionRecord(round = {}) {
  return String(round?.corrections?.fireType || '').trim() === 'จบภารกิจ';
}

function normalizeStoredShotSpan(value = null) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const start = Number(value.start);
  const end = Number(value.end);
  const count = Number(value.count);
  if (!Number.isInteger(start) || start < 1) return null;
  if (!Number.isInteger(end) || end < start) return null;
  if (!Number.isInteger(count) || count < 1 || count !== end - start + 1) return null;
  return { start, end, count };
}

function shotNumbersForSpan(span) {
  if (!span) return [];
  return Array.from({ length: span.count }, (_, index) => span.start + index);
}

function formatShotSpanLabel(span) {
  return shotNumbersForSpan(span).join(' - ');
}

function getMissionRoundShotSpan(round = {}, fallbackStart = null) {
  if (isObservationRecord(round) || isEndOfMissionRecord(round)) return null;
  if (Number(round?.ammo?.count) === 0) return null;

  const stored = normalizeStoredShotSpan(round?.corrections?.shotSpan || round?.shotSpan);
  if (stored) return stored;

  const count = positiveCount(round?.ammo?.count, 1);
  const explicit = explicitRoundNumbers(
    round?.ammo?.roundLabel ?? round?.corrections?.roundLabel ?? round?.roundSeq,
  );
  const start = explicit[0] || (Number.isInteger(Number(fallbackStart)) ? Number(fallbackStart) : null);
  if (!start || start < 1) return null;
  return { start, end: start + count - 1, count };
}

function buildCorrectionShotEntries(rounds = [], { initialShotNumber = 1 } = {}) {
  const source = (Array.isArray(rounds) ? rounds : [])
    .filter((round) => !isObservationRecord(round) && !isEndOfMissionRecord(round) && Number(round?.ammo?.count) !== 0)
    .sort((left, right) => Number(left?.roundSeq || 0) - Number(right?.roundSeq || 0));

  let cursor = Math.max(1, Math.floor(Number(initialShotNumber) || 1)) + 1;
  return source.map((round) => {
    const stored = getMissionRoundShotSpan(round, cursor);
    const start = stored && stored.start >= cursor ? stored.start : cursor;
    const count = stored?.count || positiveCount(round?.ammo?.count, 1);
    const span = { start, end: start + count - 1, count };
    cursor = span.end + 1;
    return {
      round,
      ...span,
      shotNumbers: shotNumbersForSpan(span),
      label: formatShotSpanLabel(span),
    };
  });
}

function getNextCorrectionShotStart(rounds = [], options = {}) {
  const entries = buildCorrectionShotEntries(rounds, options);
  const initialShotNumber = Math.max(1, Math.floor(Number(options.initialShotNumber) || 1));
  return entries.length ? entries[entries.length - 1].end + 1 : initialShotNumber + 1;
}

function normalizeMissionRoundDraft({ corrections = {}, computed = null, ammo = {}, startShot = null } = {}) {
  const incomingCorrections = jsonObject(corrections);
  const normalizedCorrections = String(incomingCorrections.fireType || '').trim() === REPEAT_FIRE_TYPE
    ? {
        ...incomingCorrections,
        correctionDeflection: null,
        correctionRangeSide: null,
        correctionRange: null,
        correctionBurst: null,
        correctionBurstDirection: null,
      }
    : incomingCorrections;
  const normalizedAmmo = jsonObject(ammo);
  if (
    Number(normalizedAmmo.count) === 0
    || isObservationRecord({ corrections: normalizedCorrections })
    || isEndOfMissionRecord({ corrections: normalizedCorrections })
  ) {
    const { shotSpan: _discardedShotSpan, ...withoutShotSpan } = normalizedCorrections;
    return { corrections: withoutShotSpan, computed, ammo: normalizedAmmo };
  }

  const count = positiveCount(normalizedAmmo.count, 1);
  const storedSpan = normalizeStoredShotSpan(normalizedCorrections.shotSpan);
  const explicit = explicitRoundNumbers(normalizedAmmo.roundLabel ?? normalizedCorrections.roundLabel);
  const candidateStart = Number(startShot) || storedSpan?.start || explicit[0] || 2;
  const start = Math.max(1, Math.floor(candidateStart));
  const shotSpan = { start, end: start + count - 1, count };
  const roundLabel = formatShotSpanLabel(shotSpan);

  return {
    corrections: { ...normalizedCorrections, roundLabel, shotSpan },
    computed,
    ammo: { ...normalizedAmmo, count, roundLabel },
  };
}

// Compatibility name retained for route callers. One firing command now stays
// one MissionRound even when it orders multiple actual shots.
function splitMissionRoundDraft(options = {}) {
  return [normalizeMissionRoundDraft(options)];
}

module.exports = {
  buildCorrectionShotEntries,
  explicitRoundNumbers,
  formatShotSpanLabel,
  getMissionRoundShotSpan,
  getNextCorrectionShotStart,
  isObservationRecord,
  normalizeMissionRoundDraft,
  shotNumbersForSpan,
  splitMissionRoundDraft,
};
