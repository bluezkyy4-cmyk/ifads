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

function normalizedStatus(value) {
  return String(value || '').trim().toUpperCase();
}

function observerExecutions(mission = {}) {
  return Array.isArray(mission?.executionSummaries)
    ? mission.executionSummaries
    : Array.isArray(mission?.executionHistories)
      ? mission.executionHistories
      : [];
}

export function resolveObserverCffListStatus(mission = {}) {
  const missionStatus = normalizedStatus(mission?.status);
  const fireSignal = mission?.fireSignal || {};
  const executions = observerExecutions(mission);
  const executionStatuses = executions.map((execution) => normalizedStatus(execution?.status)).filter(Boolean);
  const currentExecution = executions.find((execution) => execution?.isCurrent)
    || (executions.length === 1 ? executions[0] : null);
  const currentExecutionStatus = normalizedStatus(currentExecution?.status);
  const requiresResult = Boolean(
    fireSignal?.canSubmitObservation
    || fireSignal?.canSubmitCorrection
    || fireSignal?.canSubmitEndOfMission
    || executionStatuses.includes('ACTION_REQUIRED')
  );

  if (missionStatus === 'CANCELLED') {
    return { key: 'cancelled', label: 'ยกเลิก', requiresAction: false };
  }
  if (
    fireSignal?.canSubmitEndOfMission
    && !fireSignal?.canSubmitObservation
    && !fireSignal?.canSubmitCorrection
  ) {
    return { key: 'action-required', label: 'รอ จภ.', requiresAction: true };
  }
  if (requiresResult) {
    return { key: 'action-required', label: 'รอส่งผลการแก้', requiresAction: true };
  }
  if (missionStatus === 'END_OF_MISSION' || currentExecutionStatus === 'END_OF_MISSION') {
    return { key: 'end-of-mission', label: 'จภ.', requiresAction: false };
  }

  const waitingReason = normalizedStatus(fireSignal?.waitingReason);
  const latestConfirmedShot = positiveInteger(fireSignal?.latestConfirmedShot, 0);
  if (waitingReason.startsWith('WAITING FIRE') || executionStatuses.includes('WAITING_FIRE')) {
    if (latestConfirmedShot > 0 || executionStatuses.some((status) => ['FIRED', 'RECORDED'].includes(status))) {
      return { key: 'result-sent', label: 'ส่งผลการแก้แล้ว', requiresAction: false };
    }
    return { key: 'waiting-fire', label: 'รอยิง', requiresAction: false };
  }
  if (executionStatuses.some((status) => ['FIRED', 'RECORDED'].includes(status))) {
    return { key: 'result-sent', label: 'ส่งผลการแก้แล้ว', requiresAction: false };
  }
  if (executionStatuses.length && executionStatuses.every((status) => status === 'LEGACY')) {
    return { key: 'legacy', label: 'ข้อมูลเดิม', requiresAction: false };
  }
  if (['FIRE_ORDER_ISSUED', 'ADJUSTING', 'FFE'].includes(missionStatus)) {
    return { key: 'waiting-fire', label: 'รอยิง', requiresAction: false };
  }
  return { key: 'submitted', label: 'ส่งคำขอยิงไปแล้ว', requiresAction: false };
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
