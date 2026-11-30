export function parseRecordEvidenceRoundNumbers(value) {
  return (String(value ?? '').match(/\d+/g) || [])
    .map((item) => Number(item))
    .filter((item) => Number.isFinite(item) && item > 0);
}

export function getRecordEvidenceShotNumbers(round = {}) {
  const rawLabel = round?.ammo?.roundLabel
    ?? round?.corrections?.roundLabel
    ?? round?.roundSeq;
  const explicitNumbers = parseRecordEvidenceRoundNumbers(rawLabel);
  if (explicitNumbers.length > 1) return [...new Set(explicitNumbers)];

  const start = explicitNumbers[0] ?? Number(round?.roundSeq);
  if (!Number.isFinite(start) || start <= 0) return [];
  const rawCount = Number(round?.ammo?.count);
  const count = Number.isFinite(rawCount) && rawCount > 0
    ? Math.max(1, Math.floor(rawCount))
    : 1;
  return Array.from({ length: count }, (_, index) => start + index);
}

export function buildSequentialRecordRoundEntries(rounds = []) {
  const sorted = [...rounds].sort((left, right) => {
    const leftSeq = Number(left?.roundSeq);
    const rightSeq = Number(right?.roundSeq);
    if (Number.isFinite(leftSeq) && Number.isFinite(rightSeq) && leftSeq !== rightSeq) return leftSeq - rightSeq;
    const leftStart = getRecordEvidenceShotNumbers(left)[0] ?? Number.MAX_SAFE_INTEGER;
    const rightStart = getRecordEvidenceShotNumbers(right)[0] ?? Number.MAX_SAFE_INTEGER;
    return leftStart - rightStart;
  });

  let previousEnd = 1;
  return sorted.map((round) => {
    const storedNumbers = getRecordEvidenceShotNumbers(round);
    const storedStart = storedNumbers[0];
    const count = Math.max(1, storedNumbers.length || Number(round?.ammo?.count) || 1);
    const start = Number.isFinite(storedStart) && storedStart > previousEnd
      ? storedStart
      : previousEnd + 1;
    const numbers = Array.from({ length: count }, (_, index) => start + index);
    const end = numbers[numbers.length - 1];
    previousEnd = end;
    return {
      round,
      start,
      end,
      label: numbers.join(' - '),
      correctedOverlap: Number.isFinite(storedStart) && storedStart !== start,
    };
  });
}

export function isObservationOnlyRecord(round = {}) {
  return String(round?.corrections?.recordKind || round?.recordKind || 'combined').trim() === 'observation';
}

export function isEndOfMissionRecord(round = {}) {
  return String(round?.corrections?.fireType || '').trim() === 'จบภารกิจ';
}

export function isNoFireRecord(round = {}) {
  return round?.corrections?.noFire === true;
}

export function getObserverObservationShotNumber(round = {}) {
  if (!isObservationOnlyRecord(round)) return null;
  const explicit = Number(round?.corrections?.observedShotNumber);
  if (Number.isInteger(explicit) && explicit > 0) return explicit;
  return getRecordEvidenceShotNumbers(round)[0] ?? null;
}

export function findObserverObservationRound(rounds = [], shotNumber) {
  const target = Number(shotNumber);
  if (!Number.isInteger(target) || target < 1) return null;
  return (Array.isArray(rounds) ? rounds : []).find((round) => (
    getObserverObservationShotNumber(round) === target
  )) || null;
}

function hasEmbeddedObserverObservation(round = {}) {
  const corrections = round?.corrections || {};
  return [
    'observedDeflection',
    'observedRange',
    'observedBurst',
    'observerObservedDeflection',
    'observerObservedRange',
    'observerObservedBurst',
  ].some((key) => Object.hasOwn(corrections, key)
    && corrections[key] !== null
    && String(corrections[key]).trim() !== '');
}

function getObserverObservationResultShotNumber(round = {}) {
  const standaloneShot = getObserverObservationShotNumber(round);
  if (standaloneShot) return standaloneShot;
  if (!hasEmbeddedObserverObservation(round)) return null;
  const explicit = Number(round?.corrections?.observedShotNumber);
  if (Number.isInteger(explicit) && explicit > 0) return explicit;
  const correctionShot = getRecordEvidenceShotNumbers(round)[0];
  return Number.isInteger(correctionShot) && correctionShot > 1 ? correctionShot - 1 : null;
}

export function findLatestObserverObservationBeforeShot(rounds = [], shotNumber) {
  const currentShot = Number(shotNumber);
  if (!Number.isInteger(currentShot) || currentShot < 2) return null;
  return (Array.isArray(rounds) ? rounds : []).reduce((latest, round) => {
    const observedShot = getObserverObservationResultShotNumber(round);
    if (!Number.isInteger(observedShot) || observedShot >= currentShot) return latest;
    if (!latest || observedShot > latest.shotNumber) return { round, shotNumber: observedShot };
    return latest;
  }, null);
}

// A Record row is keyed by its correction shot. Prefer the canonical standalone
// observation for the preceding shot, then fall back to a legacy combined row.
export function findObserverObservationForCorrectionShot(rounds = [], correctionShotNumber) {
  const correctionShot = Number(correctionShotNumber);
  if (!Number.isInteger(correctionShot) || correctionShot < 2) return null;
  const observationShot = correctionShot - 1;
  const standalone = findObserverObservationRound(rounds, observationShot);
  if (standalone) return standalone;

  return (Array.isArray(rounds) ? rounds : []).find((round) => {
    if (isObservationOnlyRecord(round) || !hasEmbeddedObserverObservation(round)) return false;
    const explicit = Number(round?.corrections?.observedShotNumber);
    if (Number.isInteger(explicit) && explicit > 0) return explicit === observationShot;
    return getRecordEvidenceShotNumbers(round)[0] === correctionShot;
  }) || null;
}

export function buildObserverRecordProjection(rounds = []) {
  const entries = buildSequentialRecordRoundEntries(rounds.filter((round) => (
    !isObservationOnlyRecord(round) && !isEndOfMissionRecord(round) && !isNoFireRecord(round)
  )));
  const noFireEntries = rounds
    .filter(isNoFireRecord)
    .map((round) => {
      const sourceShot = Number(round?.corrections?.sourceShotNumber)
        || parseRecordEvidenceRoundNumbers(round?.corrections?.roundLabel)[0]
        || 2;
      return {
        round,
        start: sourceShot,
        end: sourceShot,
        displayShot: sourceShot,
        correctionShot: sourceShot,
        observationShot: Math.max(1, sourceShot - 1),
        displayCount: 0,
        noFire: true,
        displayKey: `no-fire:${round?.id || sourceShot}`,
        label: String(sourceShot),
      };
    });
  const entryById = new Map(entries.map((entry) => [entry.round.id, entry]));
  const evidenceRounds = rounds.map((round) => {
    const entry = entryById.get(round.id);
    if (!entry) return round;
    return {
      ...round,
      corrections: { ...(round.corrections || {}), roundLabel: entry.label },
      ammo: { ...(round.ammo || {}), roundLabel: entry.label },
    };
  });
  return {
    entries,
    noFireEntries,
    evidenceRounds,
    nextRoundStart: entries.length ? entries[entries.length - 1].end + 1 : 2,
  };
}

// Observer Record is an actual-shot view. A grouped correction remains one
// persisted command, but each shot gets its own visible row for field review.
export function buildObserverRecordDisplayEntries(entries = []) {
  return entries.flatMap((entry) => {
    const start = Number(entry?.start);
    const end = Number(entry?.end);
    if (!Number.isInteger(start) || !Number.isInteger(end) || end < start) return [];
    return Array.from({ length: end - start + 1 }, (_, index) => {
      const displayShot = start + index;
      return {
        ...entry,
        sourceStart: start,
        sourceEnd: end,
        displayShot,
        correctionShot: displayShot,
        observationShot: Math.max(1, displayShot - 1),
        displayCount: 1,
        displayKey: `${entry?.round?.id || 'round'}:${displayShot}`,
        label: String(displayShot),
      };
    });
  });
}

export function buildObserverFiredShotEntries(entries = [], firedShotNumbers = [], { includePendingCorrection = true } = {}) {
  const correctionEntries = buildObserverRecordDisplayEntries(entries);
  const correctionByShot = new Map(correctionEntries.map((entry) => [Number(entry.displayShot), entry]));
  const firedShots = [...new Set((Array.isArray(firedShotNumbers) ? firedShotNumbers : [])
    .map(Number)
    .filter((shotNumber) => Number.isInteger(shotNumber) && shotNumber > 0))]
    .sort((left, right) => left - right);
  const firedSet = new Set(firedShots);
  const correctionShots = [...new Set([
    ...correctionByShot.keys(),
    ...(includePendingCorrection ? firedShots.map((shotNumber) => shotNumber + 1) : []),
  ])]
    .filter((shotNumber) => Number.isInteger(shotNumber) && shotNumber >= 2)
    .sort((left, right) => left - right);
  return correctionShots.map((correctionShot) => {
    const correctionEntry = correctionByShot.get(correctionShot) || null;
    const observationShot = correctionShot - 1;
    return {
      ...(correctionEntry || {}),
      round: correctionEntry?.round || null,
      start: correctionShot,
      end: correctionShot,
      displayShot: correctionShot,
      correctionShot,
      observationShot,
      observationFired: firedSet.has(observationShot),
      displayCount: 1,
      displayKey: `correction-shot:${correctionShot}`,
      label: String(correctionShot),
    };
  });
}

// Creating the missing correction follows the persisted Record sequence, not
// only the latest FIRE event. This keeps a FIRE-confirmed gap editable even
// when a later shot has already been confirmed.
export function canCreateObserverCorrectionForShot({
  hasEditingRound = false,
  correctionShot,
  nextRoundStart,
  observationFired = false,
  groupObservationOnly = false,
} = {}) {
  return !hasEditingRound
    && Number(correctionShot) === Number(nextRoundStart)
    && Boolean(observationFired)
    && !groupObservationOnly;
}

export function getNextSequentialRecordRoundStart(rounds = []) {
  const entries = buildSequentialRecordRoundEntries(rounds);
  return entries.length ? entries[entries.length - 1].end + 1 : 2;
}

export function formatRecordEvidenceShotLabel(numbers = []) {
  const normalized = [...new Set(numbers)]
    .filter((item) => Number.isFinite(Number(item)))
    .map(Number)
    .sort((a, b) => a - b);
  return normalized.length ? `นัด ${normalized.join(' - ')}` : 'นัด —';
}

export function normalizeRecordEvidenceDeflectionObservation(observation = null) {
  const rawValue = String(observation?.value ?? '').trim();
  if (!rawValue || rawValue === '-' || rawValue === '—') {
    return { side: '', value: '0' };
  }
  return {
    side: String(observation?.side || '').trim(),
    value: rawValue,
  };
}
