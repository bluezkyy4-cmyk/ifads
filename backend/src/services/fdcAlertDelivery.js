const {
  FDC_USER_ROLES,
  alertRecipientFireStationIds,
  ancestorFireStationIds,
  listScenarioEdges,
} = require('./fdcHierarchy');

const DELIVERY_ACTION = 'ACTION';
const DELIVERY_WATCH = 'WATCH';
const DELIVERY_POLICY_CHAIN = 'CHAIN';
const DELIVERY_POLICY_EXACT = 'EXACT';
const DELIVERY_POLICY_UPWARD = 'UPWARD';
const DELIVERY_POLICY_BRANCH_UPWARD = 'BRANCH_UPWARD';
const GLOBAL_WATCH_ROLES = new Set(['ADMIN', 'COMMANDER']);

function normalizeDeliveryPolicy(value) {
  const policy = String(value || DELIVERY_POLICY_CHAIN).trim().toUpperCase();
  return [
    DELIVERY_POLICY_EXACT,
    DELIVERY_POLICY_UPWARD,
    DELIVERY_POLICY_BRANCH_UPWARD,
  ].includes(policy)
    ? policy
    : DELIVERY_POLICY_CHAIN;
}

function normalizedIds(values) {
  return [...new Set((Array.isArray(values) ? values : [values])
    .map((value) => String(value || '').trim())
    .filter(Boolean))];
}

function normalizedEventTime(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function ownershipPredatesEvent(createdAt, occurredAt) {
  const eventTime = normalizedEventTime(occurredAt);
  if (!eventTime || !createdAt) return true;
  const ownershipTime = createdAt instanceof Date ? createdAt : new Date(createdAt);
  return !Number.isNaN(ownershipTime.getTime()) && ownershipTime.getTime() <= eventTime.getTime();
}

function deliveryModeForStation(actionFireStationId, fireStationId) {
  return String(actionFireStationId || '') === String(fireStationId || '')
    ? DELIVERY_ACTION
    : DELIVERY_WATCH;
}

function branchUpwardFireStationIds(actionFireStationId, branchFireStationId, edges = []) {
  const actionId = String(actionFireStationId || '').trim();
  const branchId = String(branchFireStationId || '').trim();
  if (!actionId) return [];
  const actionAncestors = ancestorFireStationIds(actionId, edges);
  if (!branchId || branchId === actionId) return normalizedIds([actionId, ...actionAncestors]);

  const branchAncestors = ancestorFireStationIds(branchId, edges);
  if (!branchAncestors.includes(actionId)) {
    // Fail closed when the supplied branch is unrelated to the action FDC.
    return normalizedIds([actionId, ...actionAncestors]);
  }
  const actionIndex = branchAncestors.indexOf(actionId);
  return normalizedIds([
    branchId,
    ...branchAncestors.slice(0, actionIndex + 1),
    ...actionAncestors,
  ]);
}

async function resolveFdcAlertStationDeliveries(client, scenarioId, actionFireStationId, {
  deliveryPolicy = DELIVERY_POLICY_CHAIN,
  branchFireStationId = null,
  occurredAt = null,
} = {}) {
  const normalizedScenarioId = String(scenarioId || '').trim();
  const actionId = String(actionFireStationId || '').trim();
  if (!normalizedScenarioId || !actionId) return [];
  const edges = await listScenarioEdges(client, normalizedScenarioId);
  const policy = normalizeDeliveryPolicy(deliveryPolicy);
  const stationIds = policy === DELIVERY_POLICY_EXACT
    ? [actionId]
    : policy === DELIVERY_POLICY_UPWARD
      ? [actionId, ...ancestorFireStationIds(actionId, edges)]
      : policy === DELIVERY_POLICY_BRANCH_UPWARD
        ? branchUpwardFireStationIds(actionId, branchFireStationId, edges)
      : alertRecipientFireStationIds(actionId, edges);
  if (!stationIds.length) return [];
  const assignments = await client.fireStationOwner.findMany({
    where: {
      scenarioId: normalizedScenarioId,
      fireStationId: { in: stationIds },
      ...(normalizedEventTime(occurredAt) ? { createdAt: { lte: normalizedEventTime(occurredAt) } } : {}),
      user: { role: { in: FDC_USER_ROLES }, status: 'APPROVED' },
    },
    select: { fireStationId: true, userId: true, createdAt: true },
  });
  const ownersByStation = new Map(stationIds.map((stationId) => [stationId, []]));
  assignments.filter((assignment) => ownershipPredatesEvent(assignment.createdAt, occurredAt)).forEach((assignment) => {
    const stationId = String(assignment.fireStationId || '');
    const userId = String(assignment.userId || '');
    if (!ownersByStation.has(stationId) || !userId) return;
    ownersByStation.get(stationId).push(userId);
  });
  return stationIds.map((fireStationId) => ({
    fireStationId,
    deliveryMode: deliveryModeForStation(actionId, fireStationId),
    ownerUserIds: [...new Set(ownersByStation.get(fireStationId) || [])],
  }));
}

async function findOwnedFireStationAssignments(client, userId, scenarioId, { occurredAt = null } = {}) {
  const normalizedUserId = String(userId || '').trim();
  const normalizedScenarioId = String(scenarioId || '').trim();
  if (!normalizedUserId || !normalizedScenarioId) return [];
  const eventTime = normalizedEventTime(occurredAt);
  const [assignments, legacyStations] = await Promise.all([
    client.fireStationOwner.findMany({
      where: {
        userId: normalizedUserId,
        scenarioId: normalizedScenarioId,
        ...(eventTime ? { createdAt: { lte: eventTime } } : {}),
      },
      select: { fireStationId: true, createdAt: true },
    }),
    client.fireStation.findMany({
      where: {
        scenarioId: normalizedScenarioId,
        matchedUserId: normalizedUserId,
        ownerAssignments: { none: {} },
      },
      select: { id: true, createdAt: true },
    }),
  ]);
  const rows = [
    ...assignments
      .filter((assignment) => ownershipPredatesEvent(assignment.createdAt, eventTime))
      .map((assignment) => ({
        fireStationId: String(assignment.fireStationId || ''),
        createdAt: assignment.createdAt || null,
        source: 'OWNER_ASSIGNMENT',
      })),
    ...legacyStations
      .filter((station) => ownershipPredatesEvent(station.createdAt, eventTime))
      .map((station) => ({
        fireStationId: String(station.id || ''),
        createdAt: station.createdAt || null,
        source: 'LEGACY_MATCH',
      })),
  ].filter((row) => row.fireStationId);
  return [...new Map(rows.map((row) => [row.fireStationId, row])).values()];
}

async function findOwnedFireStationIds(client, userId, scenarioId, options = {}) {
  return (await findOwnedFireStationAssignments(client, userId, scenarioId, options))
    .map((assignment) => assignment.fireStationId);
}

async function findOwnedFireStationId(client, userId, scenarioId) {
  return (await findOwnedFireStationIds(client, userId, scenarioId))[0] || null;
}

async function stationAcknowledgements(client, source, alertId, fireStationIds) {
  const stationIds = normalizedIds(fireStationIds);
  if (!stationIds.length || !client.fdcAlertStationAcknowledgement?.findMany) return new Map();
  const rows = await client.fdcAlertStationAcknowledgement.findMany({
    where: {
      source: String(source || ''),
      alertId: String(alertId || ''),
      fireStationId: { in: stationIds },
    },
  });
  return new Map(rows.map((row) => [String(row.fireStationId), row]));
}

async function resolveAlertDeliveriesForUser(client, {
  user,
  source,
  alertId,
  scenarioId,
  actionFireStationId,
  revision = 1,
  requestedFireStationIds = [],
  allowGlobalRoles = GLOBAL_WATCH_ROLES,
  deliveryPolicy = DELIVERY_POLICY_CHAIN,
  branchFireStationId = null,
  surface = 'HUB',
  occurredAt = null,
}) {
  const role = String(user?.role || '').toUpperCase();
  const policy = normalizeDeliveryPolicy(deliveryPolicy);
  const normalizedSurface = String(surface || 'HUB').trim().toUpperCase();
  if (allowGlobalRoles.has(role) && policy !== DELIVERY_POLICY_EXACT) {
    return [{
      deliveryFireStationId: null,
      deliveryMode: DELIVERY_WATCH,
      acknowledgedRevision: 0,
      canAcknowledge: true,
      isProxyAcknowledgement: false,
      personalDelivery: true,
    }];
  }
  const isExactAdminProxy = role === 'ADMIN'
    && policy === DELIVERY_POLICY_EXACT
    && normalizedSurface === 'DUAL';
  if ((!FDC_USER_ROLES.includes(role) && !isExactAdminProxy) || !user?.id || !actionFireStationId) return [];
  const [deliveries, ownedFireStationIds, edges] = await Promise.all([
    resolveFdcAlertStationDeliveries(client, scenarioId, actionFireStationId, {
      deliveryPolicy: policy,
      branchFireStationId,
      occurredAt,
    }),
    findOwnedFireStationIds(client, user.id, scenarioId, { occurredAt }),
    policy === DELIVERY_POLICY_EXACT ? listScenarioEdges(client, scenarioId) : Promise.resolve([]),
  ]);
  const ownedSet = new Set(ownedFireStationIds);
  const eligibleIds = new Set(deliveries.map((delivery) => delivery.fireStationId));
  let candidates;
  if (policy === DELIVERY_POLICY_EXACT) {
    const actionId = String(actionFireStationId);
    const requestedIds = new Set(normalizedIds(requestedFireStationIds));
    const ownsAction = ownedSet.has(actionId);
    const actionAncestors = new Set(ancestorFireStationIds(actionId, edges));
    const ownsAncestor = ownedFireStationIds.some((stationId) => actionAncestors.has(stationId));
    const canProxyFromDual = normalizedSurface === 'DUAL'
      && requestedIds.has(actionId)
      && (isExactAdminProxy || (role === 'FDO' && ownsAncestor));
    if (!ownsAction && !canProxyFromDual) return [];
    candidates = [actionId];
  } else {
    const ownedEligibleIds = ownedFireStationIds.filter((stationId) => eligibleIds.has(stationId));
    if (!ownedEligibleIds.length) return [];
    const allowRequestedPanelProxy = role === 'FDO'
      && String(source || '').trim().toUpperCase() !== 'CFF';
    candidates = allowRequestedPanelProxy
      ? normalizedIds([...ownedEligibleIds, ...requestedFireStationIds])
      : ownedEligibleIds;
  }
  const visibleIds = candidates.filter((stationId) => eligibleIds.has(stationId));
  const acknowledgements = await stationAcknowledgements(client, source, alertId, visibleIds);
  const deliveryByStation = new Map(deliveries.map((delivery) => [delivery.fireStationId, delivery]));
  return visibleIds.map((fireStationId) => {
    const acknowledgement = acknowledgements.get(fireStationId);
    return {
      deliveryFireStationId: fireStationId,
      deliveryMode: deliveryByStation.get(fireStationId)?.deliveryMode || DELIVERY_WATCH,
      acknowledgedRevision: Number(acknowledgement?.acknowledgedRevision || 0),
      canAcknowledge: true,
      isProxyAcknowledgement: !ownedSet.has(fireStationId),
      personalDelivery: false,
      pending: Number(acknowledgement?.acknowledgedRevision || 0) < Number(revision || 1),
    };
  }).filter((delivery) => delivery.pending !== false);
}

function decorateAlertDelivery(payload, delivery, actionFireStationId) {
  return {
    ...payload,
    actionFireStationId: actionFireStationId || null,
    deliveryFireStationId: delivery?.deliveryFireStationId || null,
    deliveryMode: delivery?.deliveryMode || DELIVERY_WATCH,
    acknowledgedRevision: Number(delivery?.acknowledgedRevision || 0),
    canAcknowledge: delivery?.canAcknowledge !== false,
    isProxyAcknowledgement: Boolean(delivery?.isProxyAcknowledgement),
  };
}

async function acknowledgeStationDelivery(client, {
  user,
  source,
  alertId,
  missionId,
  scenarioId,
  actionFireStationId,
  deliveryFireStationId,
  revision = 1,
  deliveryPolicy = DELIVERY_POLICY_CHAIN,
  branchFireStationId = null,
  surface = 'HUB',
  occurredAt = null,
}) {
  const role = String(user?.role || '').toUpperCase();
  const policy = normalizeDeliveryPolicy(deliveryPolicy);
  const normalizedSurface = String(surface || 'HUB').trim().toUpperCase();
  const isExactAdminProxy = role === 'ADMIN'
    && policy === DELIVERY_POLICY_EXACT
    && normalizedSurface === 'DUAL';
  if (!FDC_USER_ROLES.includes(role) && !isExactAdminProxy) return null;
  const [deliveries, ownedFireStationIds, edges] = await Promise.all([
    resolveFdcAlertStationDeliveries(client, scenarioId, actionFireStationId, {
      deliveryPolicy: policy,
      branchFireStationId,
      occurredAt,
    }),
    findOwnedFireStationIds(client, user.id, scenarioId, { occurredAt }),
    policy === DELIVERY_POLICY_EXACT ? listScenarioEdges(client, scenarioId) : Promise.resolve([]),
  ]);
  const ownedSet = new Set(ownedFireStationIds);
  const eligibleIds = new Set(deliveries.map((delivery) => delivery.fireStationId));
  const firstOwnedEligibleId = ownedFireStationIds.find((stationId) => eligibleIds.has(stationId)) || null;
  const targetId = String(deliveryFireStationId || firstOwnedEligibleId || '').trim();
  if (!targetId || !eligibleIds.has(targetId)) return null;
  let acknowledgedByFireStationId = ownedSet.has(targetId) ? targetId : firstOwnedEligibleId;
  if (policy === DELIVERY_POLICY_EXACT) {
    const ownsTarget = ownedSet.has(targetId);
    const targetAncestors = new Set(ancestorFireStationIds(targetId, edges));
    const ownedAncestorId = ownedFireStationIds.find((stationId) => targetAncestors.has(stationId)) || null;
    const ownsAncestor = Boolean(ownedAncestorId);
    const canDualProxy = normalizedSurface === 'DUAL'
      && targetId === String(actionFireStationId || '')
      && (isExactAdminProxy || (role === 'FDO' && ownsAncestor));
    if (!ownsTarget && !canDualProxy) return null;
    acknowledgedByFireStationId = ownsTarget ? targetId : ownedAncestorId;
  } else {
    if (!firstOwnedEligibleId) return null;
    if (!ownedSet.has(targetId) && role !== 'FDO') return null;
  }
  const deliveryMode = deliveryModeForStation(actionFireStationId, targetId);
  return client.fdcAlertStationAcknowledgement.upsert({
    where: {
      source_alertId_fireStationId: {
        source: String(source),
        alertId: String(alertId),
        fireStationId: targetId,
      },
    },
    update: {
      acknowledgedRevision: Number(revision) || 1,
      deliveryMode,
      acknowledgedByUserId: String(user.id),
      acknowledgedByFireStationId: acknowledgedByFireStationId || null,
      acknowledgedAt: new Date(),
    },
    create: {
      source: String(source),
      alertId: String(alertId),
      missionId: String(missionId),
      scenarioId: String(scenarioId),
      fireStationId: targetId,
      acknowledgedRevision: Number(revision) || 1,
      deliveryMode,
      acknowledgedByUserId: String(user.id),
      acknowledgedByFireStationId: acknowledgedByFireStationId || null,
    },
  });
}

async function emitPersonalizedAlert(client, io, {
  eventName,
  scenarioId,
  actionFireStationId,
  payload,
  globalRoles = ['ADMIN', 'COMMANDER'],
  deliveryPolicy = DELIVERY_POLICY_CHAIN,
  branchFireStationId = null,
  deliveryModeOverride = '',
  dedupePerUser = false,
  occurredAt = null,
}) {
  if (!io?.toUser) return [];
  const normalizedModeOverride = [DELIVERY_ACTION, DELIVERY_WATCH]
    .includes(String(deliveryModeOverride || '').trim().toUpperCase())
    ? String(deliveryModeOverride).trim().toUpperCase()
    : '';
  const [deliveries, globalUsers] = await Promise.all([
    resolveFdcAlertStationDeliveries(client, scenarioId, actionFireStationId, {
      deliveryPolicy,
      branchFireStationId,
      occurredAt,
    }),
    client.user.findMany({
      where: { status: 'APPROVED', role: { in: globalRoles } },
      select: { id: true },
    }),
  ]);
  const sent = new Set();
  deliveries.forEach((delivery) => {
    const personalized = decorateAlertDelivery(payload, {
      deliveryFireStationId: delivery.fireStationId,
      deliveryMode: normalizedModeOverride || delivery.deliveryMode,
    }, actionFireStationId);
    delivery.ownerUserIds.forEach((userId) => {
      const normalizedUserId = String(userId);
      if (dedupePerUser && sent.has(normalizedUserId)) return;
      sent.add(normalizedUserId);
      io.toUser(userId).emit(eventName, personalized);
    });
  });
  globalUsers.forEach(({ id }) => {
    const normalizedUserId = String(id);
    if (dedupePerUser && sent.has(normalizedUserId)) return;
    sent.add(normalizedUserId);
    io.toUser(id).emit(eventName, decorateAlertDelivery(payload, {
      deliveryFireStationId: null,
      deliveryMode: normalizedModeOverride || DELIVERY_WATCH,
    }, actionFireStationId));
  });
  return [...sent];
}

module.exports = {
  DELIVERY_ACTION,
  DELIVERY_POLICY_BRANCH_UPWARD,
  DELIVERY_POLICY_CHAIN,
  DELIVERY_POLICY_EXACT,
  DELIVERY_POLICY_UPWARD,
  DELIVERY_WATCH,
  GLOBAL_WATCH_ROLES,
  acknowledgeStationDelivery,
  branchUpwardFireStationIds,
  decorateAlertDelivery,
  deliveryModeForStation,
  emitPersonalizedAlert,
  findOwnedFireStationAssignments,
  findOwnedFireStationId,
  findOwnedFireStationIds,
  normalizeDeliveryPolicy,
  resolveAlertDeliveriesForUser,
  resolveFdcAlertStationDeliveries,
  stationAcknowledgements,
};
