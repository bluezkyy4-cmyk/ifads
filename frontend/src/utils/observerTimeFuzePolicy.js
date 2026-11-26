const TIME_FUZE_ALIASES = new Set(['TIME', 'TI', 'MTSQ', 'ช.เวลา']);

export function normalizeObserverFuzePhase(value) {
  const normalized = String(value || '').trim().toUpperCase();
  if (TIME_FUZE_ALIASES.has(normalized)) return 'TIME';
  if (['Q', 'QUICK', 'ช.ไว'].includes(normalized)) return 'Q';
  if (['VT', 'PROX', 'PROXIMITY'].includes(normalized)) return 'VT';
  return normalized || null;
}

export function getObserverObservationAxisPolicy(fuze) {
  const isTime = normalizeObserverFuzePhase(fuze) === 'TIME';
  return {
    deflection: !isTime,
    range: !isTime,
    burst: true,
    isTime,
  };
}

export function getObserverCorrectionAxisPolicy({ sourceFuze, nextFuze }) {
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

export function maskObserverObservationForFuze(corrections, policy) {
  if (policy?.deflection !== false && policy?.range !== false) return corrections;
  return {
    ...corrections,
    ...(policy?.deflection === false ? {
      observedDeflection: null,
      observedDeflectionSide: null,
      observerObservedDeflection: null,
      observerObservedDeflectionSide: null,
    } : {}),
    ...(policy?.range === false ? {
      observedRange: null,
      observedRangeSide: null,
      observerObservedRange: null,
      observerObservedRangeSide: null,
    } : {}),
  };
}

export function maskObserverCorrectionForFuze(corrections, policy) {
  if (policy?.deflection !== false && policy?.range !== false) return corrections;
  return {
    ...corrections,
    ...(policy?.deflection === false ? { correctionDeflection: null } : {}),
    ...(policy?.range === false ? {
      correctionRangeSide: null,
      correctionRange: null,
    } : {}),
  };
}
