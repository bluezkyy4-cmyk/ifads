function positiveInteger(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export function getObserverExecutionCount(mission = {}) {
  const declared = positiveInteger(mission?.executionCount, 0);
  if (declared) return declared;
  if (Array.isArray(mission?.executionHistories)) return mission.executionHistories.length;
  if (Array.isArray(mission?.executionSummaries)) return mission.executionSummaries.length;
  return 0;
}

export function hasMultipleObserverExecutions(mission = {}) {
  return getObserverExecutionCount(mission) > 1;
}

export function observerExecutionSequenceLabel(execution = {}, total = 0) {
  if (positiveInteger(total, 0) <= 1) return '';
  return `#${positiveInteger(execution?.sequence, 1)}`;
}

export function observerExecutionRangeLabel(mission = {}) {
  const count = getObserverExecutionCount(mission);
  return count > 1 ? `#${count} ครั้ง` : '';
}

export function observerExecutionContextPayload(source = {}) {
  const signal = source?.fireSignal || source;
  const firingUnitId = String(signal?.firingUnitId || '').trim();
  const firingPointId = String(signal?.firingPointId || '').trim();
  if (!firingUnitId || !firingPointId) return {};
  return { firingUnitId, firingPointId };
}

export function buildObserverExecutionMission(mission, execution, total = 0) {
  if (!mission || !execution) return mission || null;
  const executionCount = positiveInteger(total, 0) || getObserverExecutionCount(mission) || 1;
  return {
    ...mission,
    rounds: Array.isArray(execution.rounds) ? execution.rounds : [],
    fireSignal: execution.fireSignal || null,
    observerExecution: { ...execution },
    observerExecutionCount: executionCount,
    executionCount,
  };
}

export function findObserverExecution(histories = [], executionKey = '') {
  const key = String(executionKey || '').trim();
  if (!key) return null;
  return (Array.isArray(histories) ? histories : [])
    .find((history) => String(history?.executionKey || '') === key) || null;
}
