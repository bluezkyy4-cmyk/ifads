function eventValue(payload, field) {
  if (payload?.[field] != null) return payload[field];
  const commands = Array.isArray(payload?.commands) ? payload.commands : [];
  const values = [...new Set(commands.map((command) => command?.[field]).filter((value) => value != null).map(String))];
  return values.length === 1 ? values[0] : null;
}

const GUNLINE_CONTEXT_FIELDS = ['scenarioId', 'missionId', 'firingUnitId', 'firingPointId'];

export function hasCompleteGunlineStatusContext(context = {}) {
  return GUNLINE_CONTEXT_FIELDS.every((field) => {
    const value = context?.[field];
    return value != null && String(value).trim() !== '';
  });
}

export function isGunlineStatusContextRequiredError(error) {
  return String(error?.response?.data?.code || '') === 'GUNLINE_STATUS_CONTEXT_REQUIRED';
}

export function buildWaitingGunlineRows(gunCount) {
  const count = Math.max(0, Math.trunc(Number(gunCount) || 0));
  return Array.from({ length: count }, (_, index) => ({
    gunNumber: index + 1,
    command: null,
    status: 'WAITING_FIRE_ORDER',
    requiredToFire: false,
    readyAllowed: false,
    readyBlockedCode: 'FIRE_ORDER_PENDING',
    readyBlockedReason: 'รอ Fire Order',
  }));
}

export function getGunlineReadyGatePresentation(rows = [], { endOfMission = false } = {}) {
  if (endOfMission) {
    return { waitingForEvidence: false, headerLabel: '', bodyReason: '' };
  }
  const blockedRow = (Array.isArray(rows) ? rows : []).find((row) => (
    row?.requiredToFire && row?.readyBlockedReason
  ));
  const waitingForEvidence = blockedRow?.readyBlockedCode === 'GUN_EVIDENCE_NOT_DISPATCHED';
  return {
    waitingForEvidence,
    headerLabel: waitingForEvidence ? 'รอรับหลักฐานยิง' : '',
    bodyReason: waitingForEvidence ? '' : String(blockedRow?.readyBlockedReason || ''),
  };
}

export function gunlineStatusEventMatchesContext(payload = {}, context = {}) {
  return GUNLINE_CONTEXT_FIELDS.every((field) => {
    const eventScopedValue = eventValue(payload, field);
    const contextValue = context?.[field];
    if (eventScopedValue == null || eventScopedValue === '' || contextValue == null || contextValue === '') return true;
    return String(eventScopedValue) === String(contextValue);
  });
}

export function isGunEvidenceDispatchMutation(detail = {}, context = {}) {
  const method = String(detail?.method || '').toUpperCase();
  const path = String(detail?.url || '').split('?')[0];
  const missionId = String(context?.missionId || '').trim();
  if (method !== 'POST' || !missionId || !path.endsWith('/gun-dispatch')) return false;
  return path.split('/').some((segment, index, segments) => (
    segment === 'missions' && String(segments[index + 1] || '') === missionId
  ));
}

