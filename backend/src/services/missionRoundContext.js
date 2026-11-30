function contextId(value) {
  return value == null ? '' : String(value).trim();
}

function normalizeMissionRoundContext(context = {}) {
  return {
    firingUnitId: contextId(context.firingUnitId),
    firingPointId: contextId(context.firingPointId),
    executionId: contextId(context.executionId),
  };
}

function hasMissionRoundContext(context = {}) {
  const normalized = normalizeMissionRoundContext(context);
  return Boolean(normalized.firingUnitId && normalized.firingPointId);
}

function missionRoundContextKey(context = {}) {
  const normalized = normalizeMissionRoundContext(context);
  return hasMissionRoundContext(normalized)
    ? `${normalized.firingUnitId}:${normalized.firingPointId}${normalized.executionId ? `:${normalized.executionId}` : ''}`
    : '';
}

function roundMatchesMissionContext(round = {}, context = {}) {
  const normalized = normalizeMissionRoundContext(context);
  if (!hasMissionRoundContext(normalized)) return false;
  return contextId(round.firingUnitId) === normalized.firingUnitId
    && contextId(round.firingPointId) === normalized.firingPointId
    && (!normalized.executionId || contextId(round.executionId) === normalized.executionId);
}

function scopeMissionRounds(rounds = [], context = {}) {
  return (Array.isArray(rounds) ? rounds : []).filter((round) => (
    roundMatchesMissionContext(round, context)
  ));
}

function withScopedMissionRounds(mission = null, context = {}) {
  if (!mission) return mission;
  return {
    ...mission,
    rounds: scopeMissionRounds(mission.rounds, context),
  };
}

module.exports = {
  hasMissionRoundContext,
  missionRoundContextKey,
  normalizeMissionRoundContext,
  roundMatchesMissionContext,
  scopeMissionRounds,
  withScopedMissionRounds,
};
