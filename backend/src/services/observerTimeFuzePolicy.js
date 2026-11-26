const TIME_FUZE_ALIASES = new Set(['TIME', 'TI', 'MTSQ', 'ช.เวลา']);

function normalizeObserverFuzePhase(value) {
  const normalized = String(value || '').trim().toUpperCase();
  if (TIME_FUZE_ALIASES.has(normalized)) return 'TIME';
  if (['Q', 'QUICK', 'ช.ไว'].includes(normalized)) return 'Q';
  if (['VT', 'PROX', 'PROXIMITY'].includes(normalized)) return 'VT';
  return normalized || null;
}

function getInitialAdjustFuze(mission = {}) {
  const warningOrder = String(
    mission?.cff?.warningOrder || mission?.fireOrder?.warningOrder || '',
  ).trim().toUpperCase();
  if (warningOrder === 'FIRE FOR EFFECT') {
    return mission?.fireOrder?.fuzeEffect
      || mission?.fireOrder?.fuzeFFE
      || mission?.fireOrder?.fuze
      || mission?.cff?.fuze
      || null;
  }
  return mission?.fireOrder?.fuzeAdj
    || mission?.fireOrder?.fuze
    || mission?.cff?.fuze
    || null;
}

function getCommandFuzeForShot(correctionEntries = [], shotNumber, fallback = null) {
  const shot = Number(shotNumber);
  const entry = correctionEntries.find((candidate) => (
    shot >= Number(candidate.start) && shot <= Number(candidate.end)
  ));
  return entry?.round?.ammo?.fuze || fallback || null;
}

function getPreviousCommandFuze(correctionEntries = [], shotNumber, fallback = null) {
  const shot = Number(shotNumber);
  const entry = [...correctionEntries]
    .reverse()
    .find((candidate) => Number(candidate.end) < shot);
  return entry?.round?.ammo?.fuze || fallback || null;
}

function getObserverObservationAxisPolicy(fuze) {
  const isTime = normalizeObserverFuzePhase(fuze) === 'TIME';
  return { deflection: !isTime, range: !isTime, burst: true, isTime };
}

function getObserverCorrectionAxisPolicy({ sourceFuze, nextFuze }) {
  const sourcePhase = normalizeObserverFuzePhase(sourceFuze);
  const nextPhase = normalizeObserverFuzePhase(nextFuze);
  const isTime = nextPhase === 'TIME';
  const firstTimeTransition = isTime && Boolean(sourcePhase) && sourcePhase !== 'TIME';
  return {
    deflection: !isTime || firstTimeTransition,
    range: !isTime || firstTimeTransition,
    burst: true,
    isTime,
    firstTimeTransition,
  };
}

function normalizeObservationForFuze(corrections = {}, fuze) {
  const policy = getObserverObservationAxisPolicy(fuze);
  const observedBurst = corrections.observedBurst ?? corrections.observerObservedBurst;
  const numericBurst = observedBurst === '' || observedBurst == null ? null : Number(observedBurst);
  const hasNumericBurst = Number.isFinite(numericBurst);
  const burstHeightType = policy.isTime && hasNumericBurst
    ? (numericBurst === 0 ? 'ท' : 'อ')
    : corrections.burstHeightType;
  const burstHeightValue = policy.isTime && hasNumericBurst && numericBurst !== 0
    ? Math.abs(numericBurst)
    : policy.isTime && hasNumericBurst ? null : corrections.burstHeightValue;
  return {
    ...corrections,
    ...(policy.deflection ? {} : {
      observedDeflection: null,
      observedDeflectionSide: null,
      observerObservedDeflection: null,
      observerObservedDeflectionSide: null,
    }),
    ...(policy.range ? {} : {
      observedRange: null,
      observedRangeSide: null,
      observerObservedRange: null,
      observerObservedRangeSide: null,
    }),
    ...(policy.isTime && hasNumericBurst ? {
      burstHeightType,
      burstHeightValue,
      burstHeight: burstHeightType === 'ท' ? 'ท' : `อ ${burstHeightValue}`,
    } : {}),
  };
}

function normalizeCorrectionForFuze(corrections = {}, sourceFuze, nextFuze) {
  const policy = getObserverCorrectionAxisPolicy({ sourceFuze, nextFuze });
  return {
    ...corrections,
    ...(policy.deflection ? {} : { correctionDeflection: null }),
    ...(policy.range ? {} : { correctionRangeSide: null, correctionRange: null }),
  };
}

module.exports = {
  getCommandFuzeForShot,
  getInitialAdjustFuze,
  getObserverCorrectionAxisPolicy,
  getObserverObservationAxisPolicy,
  getPreviousCommandFuze,
  normalizeCorrectionForFuze,
  normalizeObservationForFuze,
  normalizeObserverFuzePhase,
};
