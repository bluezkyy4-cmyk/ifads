const END_OF_MISSION_FIRE_TYPE = 'จบภารกิจ';

const RESTORABLE_MISSION_STATUSES = new Set([
  'PENDING',
  'FIRE_ORDER_ISSUED',
  'ADJUSTING',
  'FFE',
]);

function jsonObjectOrNull(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
}

function normalizeEomContext(value = {}) {
  const context = {
    firingPointId: String(value?.firingPointId || '').trim(),
    firingUnitId: String(value?.firingUnitId || '').trim(),
  };
  const executionId = String(value?.executionId || '').trim();
  return executionId ? { ...context, executionId } : context;
}

function hasEomContext(value = {}) {
  const context = normalizeEomContext(value);
  return Boolean(context.firingPointId && context.firingUnitId);
}

function eomContextKey(value = {}) {
  const context = normalizeEomContext(value);
  return hasEomContext(context)
    ? `${context.firingUnitId}:${context.firingPointId}${context.executionId ? `:${context.executionId}` : ''}`
    : '';
}

function setupIssuedFireOrder(setup = {}) {
  return jsonObjectOrNull(setup?.controls)?.issuedFireOrder || null;
}

function massFireLifecycleError(message) {
  return Object.assign(new Error(message), {
    status: 409,
    code: 'MASS_FIRE_EOM_CONTEXT_INVALID',
  });
}

function pairLifecycle(context) {
  return {
    eomScope: 'PAIR',
    massFireGroupId: null,
    higherFireStationId: null,
    contexts: [normalizeEomContext(context)],
  };
}

/**
 * Resolve the canonical EOM lifecycle for the exact issued Unit + FP context.
 * A Mass Fire member always closes with its two-member group; ordinary orders
 * retain the legacy exact-pair lifecycle.
 */
function resolveEndOfMissionLifecycle(mission = {}, requestedContext = {}) {
  const context = normalizeEomContext(requestedContext);
  if (!hasEomContext(context)) return pairLifecycle(context);

  const matchingSetup = (Array.isArray(mission?.firingPointSetups) ? mission.firingPointSetups : [])
    .find((setup) => (
      String(setup?.firingPointId || '') === context.firingPointId
      && String(setup?.firingUnitId || '') === context.firingUnitId
    )) || null;
  const exactOrder = setupIssuedFireOrder(matchingSetup);
  const issuedOrder = exactOrder;
  const massFire = jsonObjectOrNull(issuedOrder?.massFire);
  if (!massFire) {
    return pairLifecycle({
      ...context,
      executionId: context.executionId
        || String(matchingSetup?.activeFireOrderExecutionId || issuedOrder?.executionId || '').trim(),
    });
  }

  const groupId = String(massFire.groupId || '').trim();
  const higherFireStationId = String(massFire.higherFireStationId || '').trim();
  const members = Array.isArray(massFire.members) ? massFire.members : [];
  const contexts = members.map(normalizeEomContext);
  const contextKeys = contexts.map(eomContextKey);
  if (
    !groupId
    || !higherFireStationId
    || contexts.length !== 2
    || contexts.some((member) => !hasEomContext(member))
    || new Set(contextKeys).size !== 2
    || !contextKeys.includes(eomContextKey(context))
  ) {
    throw massFireLifecycleError('ข้อมูล Mass Fire สำหรับจบภารกิจไม่ครบ กรุณาตรวจสอบ Fire Order ทั้งสองหน่วย');
  }

  return {
    eomScope: 'GROUP',
    massFireGroupId: groupId,
    higherFireStationId,
    contexts,
  };
}

function isEndOfMissionRound(round = {}) {
  return String(round?.corrections?.fireType || '').trim() === END_OF_MISSION_FIRE_TYPE;
}

function storedPreviousMissionStatus(rounds = []) {
  for (const round of Array.isArray(rounds) ? rounds : []) {
    if (!isEndOfMissionRound(round)) continue;
    const status = String(round?.corrections?.previousMissionStatus || '').trim();
    if (RESTORABLE_MISSION_STATUSES.has(status)) return status;
  }
  return '';
}

function fallbackMissionStatus({ hasIssuedFireOrder = false, hasSetup = false } = {}) {
  if (hasIssuedFireOrder) return 'FIRE_ORDER_ISSUED';
  if (hasSetup) return 'ADJUSTING';
  return 'PENDING';
}

function previousMissionStatusForEom({ missionStatus, rounds, hasIssuedFireOrder, hasSetup } = {}) {
  const inheritedStatus = storedPreviousMissionStatus(rounds);
  if (inheritedStatus) return inheritedStatus;
  const currentStatus = String(missionStatus || '').trim();
  if (RESTORABLE_MISSION_STATUSES.has(currentStatus)) return currentStatus;
  return fallbackMissionStatus({ hasIssuedFireOrder, hasSetup });
}

function missionStatusAfterEomCancellation({
  remainingEomRounds = [],
  deletedEomRounds = [],
  hasIssuedFireOrder = false,
  hasSetup = false,
} = {}) {
  if ((Array.isArray(remainingEomRounds) ? remainingEomRounds : []).some(isEndOfMissionRound)) {
    return 'END_OF_MISSION';
  }
  return storedPreviousMissionStatus(deletedEomRounds)
    || fallbackMissionStatus({ hasIssuedFireOrder, hasSetup });
}

function uniqueEomContexts(rounds = []) {
  const contexts = new Map();
  for (const round of Array.isArray(rounds) ? rounds : []) {
    if (!isEndOfMissionRound(round)) continue;
    const firingPointId = String(round?.firingPointId || '').trim();
    const firingUnitId = String(round?.firingUnitId || '').trim();
    if (!firingPointId || !firingUnitId) continue;
    const key = `${firingUnitId}:${firingPointId}`;
    if (!contexts.has(key)) contexts.set(key, { firingPointId, firingUnitId });
  }
  return [...contexts.values()];
}

module.exports = {
  END_OF_MISSION_FIRE_TYPE,
  eomContextKey,
  fallbackMissionStatus,
  isEndOfMissionRound,
  missionStatusAfterEomCancellation,
  previousMissionStatusForEom,
  resolveEndOfMissionLifecycle,
  storedPreviousMissionStatus,
  uniqueEomContexts,
};
