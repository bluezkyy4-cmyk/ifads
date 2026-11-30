function contextId(value) {
  return value == null ? '' : String(value).trim();
}

export function normalizeMissionRoundContext(context = {}) {
  return {
    firingUnitId: contextId(context.firingUnitId),
    firingPointId: contextId(context.firingPointId),
    executionId: contextId(context.executionId),
    firingUnitLabel: String(context.firingUnitLabel || '').trim(),
    firingPointLabel: String(context.firingPointLabel || '').trim(),
  };
}

export function hasMissionRoundContext(context = {}) {
  const normalized = normalizeMissionRoundContext(context);
  return Boolean(normalized.firingUnitId && normalized.firingPointId);
}

export function missionRoundContextKey(context = {}) {
  const normalized = normalizeMissionRoundContext(context);
  return hasMissionRoundContext(normalized)
    ? `${normalized.firingUnitId}:${normalized.firingPointId}${normalized.executionId ? `:${normalized.executionId}` : ''}`
    : '';
}

export function roundMatchesMissionContext(round = {}, context = {}) {
  const normalized = normalizeMissionRoundContext(context);
  if (!hasMissionRoundContext(normalized)) return false;
  return contextId(round.firingUnitId) === normalized.firingUnitId
    && contextId(round.firingPointId) === normalized.firingPointId
    && (!normalized.executionId || contextId(round.executionId) === normalized.executionId);
}

export function scopeMissionRounds(rounds = [], context = {}) {
  return (Array.isArray(rounds) ? rounds : []).filter((round) => (
    roundMatchesMissionContext(round, context)
  ));
}

export function withScopedMissionRounds(mission = null, context = {}) {
  if (!mission) return mission;
  return { ...mission, rounds: scopeMissionRounds(mission.rounds, context) };
}
