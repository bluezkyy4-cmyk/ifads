const {
  FIRE_STATION_FIRING_UNIT_INCLUDE,
  FDC_FIRING_UNIT_SELECT,
  stationFiringUnitIds,
} = require('./fireStationFiringUnits');
const { isManagedPlatoonHierarchyEdge } = require('./firingUnitPlatoonFdc');

const FDC_USER_ROLES = Object.freeze(['FDO', 'COMPUTER']);

const FDC_USER_SELECT = Object.freeze({
  id: true,
  username: true,
  displayName: true,
  role: true,
  status: true,
});

const FIRE_STATION_OWNER_INCLUDE = Object.freeze({
  ...FIRE_STATION_FIRING_UNIT_INCLUDE,
  matchedUser: { select: FDC_USER_SELECT },
  ownerAssignments: {
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    include: { user: { select: FDC_USER_SELECT } },
  },
});

function fdcHierarchyError(message, status = 400, code = 'INVALID_FDC_HIERARCHY') {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
}

function isFdcUser(user, { requireApproved = true } = {}) {
  return Boolean(
    user
    && FDC_USER_ROLES.includes(String(user.role || '').toUpperCase())
    && (!requireApproved || user.status === 'APPROVED')
  );
}

function stationOwnerUsers(station) {
  const explicitOwners = Array.isArray(station?.owners)
    ? station.owners
    : Array.isArray(station?.ownerAssignments)
      ? station.ownerAssignments.map((assignment) => assignment?.user).filter(Boolean)
      : [];
  if (explicitOwners.length) return explicitOwners;
  return station?.matchedUser ? [station.matchedUser] : [];
}

function stationOwnerUserIds(station) {
  const explicitIds = Array.isArray(station?.ownerUserIds)
    ? station.ownerUserIds
    : Array.isArray(station?.ownerAssignments)
      ? station.ownerAssignments.map((assignment) => assignment?.userId || assignment?.user?.id)
      : Array.isArray(station?.owners)
        ? station.owners.map((owner) => owner?.id)
        : [];
  const normalized = [...new Set(explicitIds.map((id) => String(id || '').trim()).filter(Boolean))];
  if (normalized.length) return normalized;
  const legacyId = String(station?.matchedUserId || station?.matchedUser?.id || '').trim();
  return legacyId ? [legacyId] : [];
}

function serializeFireStation(station) {
  if (!station) return station;
  const owners = stationOwnerUsers(station);
  const ownerUserIds = [...new Set(owners.map((owner) => String(owner?.id || '')).filter(Boolean))];
  const singleOwner = owners.length === 1 ? owners[0] : null;
  const { ownerAssignments, ...base } = station;
  return {
    ...base,
    firingUnits: Array.isArray(base.firingUnits) ? base.firingUnits : [],
    firingUnitIds: stationFiringUnitIds(base),
    owners,
    ownerUserIds,
    matchedUserId: singleOwner?.id || null,
    matchedUser: singleOwner,
  };
}

async function firingUnitScopeForStation(client, scenarioId, fireStationId) {
  const normalizedScenarioId = String(scenarioId || '').trim();
  const normalizedFireStationId = String(fireStationId || '').trim();
  if (!normalizedScenarioId || !normalizedFireStationId) return [];
  const station = await client.fireStation.findFirst({
    where: { id: normalizedFireStationId, scenarioId: normalizedScenarioId },
    select: { id: true },
  });
  if (!station) return [];
  const edges = await listScenarioEdges(client, normalizedScenarioId);
  const stationIds = descendantFireStationIds(normalizedFireStationId, edges);
  return client.firingUnit.findMany({
    where: {
      scenarioId: normalizedScenarioId,
      fireStationId: { in: stationIds },
    },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: FDC_FIRING_UNIT_SELECT,
  });
}

async function ownedFireStationIdsForUser(client, scenarioId, userId) {
  const normalizedScenarioId = String(scenarioId || '').trim();
  const normalizedUserId = String(userId || '').trim();
  if (!normalizedScenarioId || !normalizedUserId) return [];
  const [assignments, legacyStations] = await Promise.all([
    client.fireStationOwner.findMany({
      where: { scenarioId: normalizedScenarioId, userId: normalizedUserId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { fireStationId: true },
    }),
    client.fireStation.findMany({
      where: { scenarioId: normalizedScenarioId, matchedUserId: normalizedUserId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { id: true },
    }),
  ]);
  return [...new Set([
    ...assignments.map((assignment) => String(assignment.fireStationId || '').trim()),
    ...legacyStations.map((station) => String(station.id || '').trim()),
  ].filter(Boolean))];
}

async function assertFireStationOperationalAuthority(client, {
  scenarioId,
  fireStationId,
  actor,
}) {
  const normalizedScenarioId = String(scenarioId || '').trim();
  const normalizedStationId = String(fireStationId || '').trim();
  const role = String(actor?.role || '').trim().toUpperCase();
  if (!normalizedScenarioId || !normalizedStationId) {
    throw fdcHierarchyError('กรุณาเลือก FDC', 400, 'FDC_STATION_REQUIRED');
  }
  const station = await client.fireStation.findFirst({
    where: { id: normalizedStationId, scenarioId: normalizedScenarioId },
    select: { id: true },
  });
  if (!station) throw fdcHierarchyError('ไม่พบสถานี FDC', 404, 'FDC_STATION_NOT_FOUND');
  if (role === 'ADMIN') {
    return {
      fireStationId: normalizedStationId,
      operatorFireStationId: normalizedStationId,
      authorityRootFireStationIds: [normalizedStationId],
    };
  }
  if (!FDC_USER_ROLES.includes(role) || !actor?.id) {
    throw fdcHierarchyError('ไม่มีสิทธิ์ปฏิบัติการใน FDC นี้', 403, 'FDC_OPERATION_FORBIDDEN');
  }
  const [ownedStationIds, edges] = await Promise.all([
    ownedFireStationIdsForUser(client, normalizedScenarioId, actor.id),
    listScenarioEdges(client, normalizedScenarioId),
  ]);
  const authorityRoots = ownedStationIds.filter((ownedStationId) => (
    descendantFireStationIds(ownedStationId, edges).includes(normalizedStationId)
  ));
  if (!authorityRoots.length) {
    throw fdcHierarchyError(
      'FDC ที่เลือกไม่อยู่ในสายบังคับบัญชาที่ผู้ใช้รับผิดชอบ',
      403,
      'FDC_OPERATION_OUT_OF_SCOPE'
    );
  }
  const operatorFireStationId = authorityRoots.includes(normalizedStationId)
    ? normalizedStationId
    : authorityRoots[0];
  return {
    fireStationId: normalizedStationId,
    operatorFireStationId,
    authorityRootFireStationIds: authorityRoots,
  };
}

async function firingUnitScopeForMissionAuthority(client, {
  scenarioId,
  destinationFireStationId,
  actor,
}) {
  const normalizedScenarioId = String(scenarioId || '').trim();
  const destinationId = String(destinationFireStationId || '').trim();
  if (!normalizedScenarioId || !destinationId) return [];

  const role = String(actor?.role || '').trim().toUpperCase();
  const [destination, edges] = await Promise.all([
    client.fireStation.findFirst({
      where: { id: destinationId, scenarioId: normalizedScenarioId },
      select: { id: true },
    }),
    listScenarioEdges(client, normalizedScenarioId),
  ]);
  if (!destination) return [];
  if (role === 'ADMIN') {
    return client.firingUnit.findMany({
      where: { scenarioId: normalizedScenarioId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: FDC_FIRING_UNIT_SELECT,
    });
  }
  if (!FDC_USER_ROLES.includes(role) || !actor?.id) return [];
  const ownedStationIds = await ownedFireStationIdsForUser(
    client,
    normalizedScenarioId,
    actor.id
  );
  const authorityRoots = ownedStationIds.filter((stationId) => (
    descendantFireStationIds(stationId, edges).includes(destinationId)
  ));
  if (!authorityRoots.length) return [];
  const stationIds = [...new Set(
    authorityRoots.flatMap((stationId) => descendantFireStationIds(stationId, edges))
  )];

  return client.firingUnit.findMany({
    where: {
      scenarioId: normalizedScenarioId,
      fireStationId: { in: stationIds },
    },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: FDC_FIRING_UNIT_SELECT,
  });
}

async function assertFiringUnitAllowedForStation(client, {
  scenarioId,
  fireStationId,
  firingUnitId,
}) {
  const normalizedUnitId = String(firingUnitId || '').trim();
  if (!normalizedUnitId) {
    throw fdcHierarchyError('กรุณาเลือก Firing Unit', 400, 'FDC_FIRING_UNIT_REQUIRED');
  }
  const allowed = await firingUnitScopeForStation(client, scenarioId, fireStationId);
  const unit = allowed.find((candidate) => String(candidate.id) === normalizedUnitId) || null;
  if (!unit) {
    throw fdcHierarchyError(
      'Firing Unit ไม่อยู่ใน FDC หรือ Lower Level subtree ของภารกิจนี้',
      409,
      'FDC_FIRING_UNIT_NOT_ALLOWED'
    );
  }
  return unit;
}

async function assertGunlineSimulationAuthority(client, {
  scenarioId,
  fireStationId,
  firingUnitId,
  actor,
  surface = 'HUB',
}) {
  const role = String(actor?.role || '').toUpperCase();
  const normalizedScenarioId = String(scenarioId || '').trim();
  const normalizedStationId = String(fireStationId || '').trim();
  const normalizedUnitId = String(firingUnitId || '').trim();
  const normalizedSurface = String(surface || 'HUB').trim().toUpperCase();
  if (!['HUB', 'DUAL_CONTROL'].includes(normalizedSurface)) {
    throw fdcHierarchyError('รูปแบบการควบคุมปืนไม่ถูกต้อง', 400, 'GUNLINE_SIMULATION_SURFACE_INVALID');
  }
  if (normalizedSurface === 'DUAL_CONTROL') {
    if (role !== 'ADMIN' && !FDC_USER_ROLES.includes(role)) {
      throw fdcHierarchyError('ไม่มีสิทธิ์ควบคุมสถานะหมู่ปืนใน DUAL CONTROL', 403, 'GUNLINE_SIMULATION_FORBIDDEN');
    }
    if (!normalizedStationId) {
      throw fdcHierarchyError('กรุณาเลือก FDC สำหรับ DUAL CONTROL', 400, 'GUNLINE_FDC_REQUIRED');
    }
    await assertFireStationOperationalAuthority(client, {
      scenarioId: normalizedScenarioId,
      fireStationId: normalizedStationId,
      actor,
    });
    await assertFiringUnitAllowedForStation(client, {
      scenarioId: normalizedScenarioId,
      fireStationId: normalizedStationId,
      firingUnitId: normalizedUnitId,
    });
    return normalizedStationId;
  }
  if (role === 'ADMIN') {
    if (normalizedStationId) {
      await assertFiringUnitAllowedForStation(client, {
        scenarioId: normalizedScenarioId,
        fireStationId: normalizedStationId,
        firingUnitId: normalizedUnitId,
      });
    }
    return normalizedStationId || null;
  }
  if (!FDC_USER_ROLES.includes(role) || !actor?.id) {
    throw fdcHierarchyError('ไม่มีสิทธิ์ควบคุมสถานะหมู่ปืน', 403, 'GUNLINE_SIMULATION_FORBIDDEN');
  }

  const ownedStationIds = await ownedFireStationIdsForUser(client, normalizedScenarioId, actor.id);
  if (normalizedStationId) {
    await assertFireStationOperationalAuthority(client, {
      scenarioId: normalizedScenarioId,
      fireStationId: normalizedStationId,
      actor,
    });
  }
  const candidateIds = normalizedStationId ? [normalizedStationId] : ownedStationIds;
  for (const candidateId of candidateIds) {
    const scopedUnits = await firingUnitScopeForStation(client, normalizedScenarioId, candidateId);
    if (scopedUnits.some((unit) => String(unit.id) === normalizedUnitId)) return candidateId;
  }
  throw fdcHierarchyError(
    'หน่วยยิงไม่อยู่ใน FDC ที่ผู้ใช้รับผิดชอบ',
    403,
    'GUNLINE_UNIT_OUT_OF_FDC_SCOPE'
  );
}

async function assertFiringUnitAllowedForMissionAuthority(client, {
  scenarioId,
  destinationFireStationId,
  firingUnitId,
  actor,
}) {
  const normalizedUnitId = String(firingUnitId || '').trim();
  if (!normalizedUnitId) {
    throw fdcHierarchyError('กรุณาเลือก Firing Unit', 400, 'FDC_FIRING_UNIT_REQUIRED');
  }
  const allowed = await firingUnitScopeForMissionAuthority(client, {
    scenarioId,
    destinationFireStationId,
    actor,
  });
  const unit = allowed.find((candidate) => String(candidate.id) === normalizedUnitId) || null;
  if (!unit) {
    throw fdcHierarchyError(
      'Firing Unit ไม่อยู่ใน FDC หรือ Lower Level subtree ที่ FDC ผู้สั่งควบคุม',
      409,
      'FDC_FIRING_UNIT_NOT_ALLOWED'
    );
  }
  return unit;
}

function assertMassFireFiringUnitsInHigherSubtree({
  higherFireStationId,
  firingUnits = [],
  edges = [],
}) {
  const higherId = String(higherFireStationId || '').trim();
  const lowerStationIds = new Set(descendantFireStationIds(higherId, edges, { includeRoot: false }));
  const units = Array.isArray(firingUnits) ? firingUnits : [];
  if (!higherId || units.some((unit) => {
    const unitStationId = String(unit?.fireStationId || '').trim();
    return !unitStationId || !lowerStationIds.has(unitStationId);
  })) {
    throw fdcHierarchyError(
      'Firing Unit ต้องอยู่ใน Lower Level subtree ของ Higher FDC',
      409,
      'MASS_FIRE_UNIT_OUTSIDE_SUBTREE'
    );
  }
  return true;
}

function buildStationChildrenMap(edges = []) {
  const children = new Map();
  (Array.isArray(edges) ? edges : []).forEach((edge) => {
    const parentId = String(edge?.parentFireStationId || '');
    const childId = String(edge?.childFireStationId || '');
    if (!parentId || !childId) return;
    if (!children.has(parentId)) children.set(parentId, []);
    children.get(parentId).push(childId);
  });
  return children;
}

function descendantFireStationIds(rootFireStationId, edges = [], { includeRoot = true } = {}) {
  const rootId = String(rootFireStationId || '');
  if (!rootId) return [];
  const children = buildStationChildrenMap(edges);
  const visited = new Set(includeRoot ? [rootId] : []);
  const queue = [rootId];
  while (queue.length) {
    const current = queue.shift();
    (children.get(current) || []).forEach((childId) => {
      if (visited.has(childId)) return;
      visited.add(childId);
      queue.push(childId);
    });
  }
  if (!includeRoot) visited.delete(rootId);
  return [...visited];
}

function ancestorFireStationIds(rootFireStationId, edges = [], { includeRoot = false } = {}) {
  const rootId = String(rootFireStationId || '');
  if (!rootId) return [];
  const parentByChild = new Map();
  (Array.isArray(edges) ? edges : []).forEach((edge) => {
    const parentId = String(edge?.parentFireStationId || '');
    const childId = String(edge?.childFireStationId || '');
    if (parentId && childId && !parentByChild.has(childId)) parentByChild.set(childId, parentId);
  });
  const result = includeRoot ? [rootId] : [];
  const visited = new Set([rootId]);
  let current = rootId;
  while (parentByChild.has(current)) {
    const parentId = parentByChild.get(current);
    if (!parentId || visited.has(parentId)) break;
    visited.add(parentId);
    result.push(parentId);
    current = parentId;
  }
  return result;
}

function alertRecipientFireStationIds(actionFireStationId, edges = []) {
  const actionId = String(actionFireStationId || '').trim();
  if (!actionId) return [];
  return [...new Set([
    actionId,
    ...ancestorFireStationIds(actionId, edges),
    ...descendantFireStationIds(actionId, edges, { includeRoot: false }),
  ])];
}

async function listScenarioEdges(client, scenarioId) {
  return client.fdcHierarchyEdge.findMany({
    where: { scenarioId: String(scenarioId || '') },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });
}

async function loadFdcHierarchyProjection(client, scenarioId) {
  const normalizedScenarioId = String(scenarioId || '');
  const [stations, users, edges] = await Promise.all([
    client.fireStation.findMany({
      where: { scenarioId: normalizedScenarioId },
      orderBy: { createdAt: 'asc' },
      include: FIRE_STATION_OWNER_INCLUDE,
    }),
    client.user.findMany({
      where: { role: { in: FDC_USER_ROLES } },
      orderBy: [{ displayName: 'asc' }, { username: 'asc' }],
      select: FDC_USER_SELECT,
    }),
    listScenarioEdges(client, normalizedScenarioId),
  ]);
  const serializedStations = stations.map(serializeFireStation);
  const ownerStationsByUserId = new Map();
  serializedStations.forEach((station) => {
    station.ownerUserIds.forEach((userId) => {
      const key = String(userId);
      if (!ownerStationsByUserId.has(key)) ownerStationsByUserId.set(key, []);
      ownerStationsByUserId.get(key).push(station.id);
    });
  });
  return {
    scenarioId: normalizedScenarioId,
    stations: serializedStations,
    users: users.map((user) => ({
      ...user,
      ownerFireStationIds: ownerStationsByUserId.get(String(user.id)) || [],
      ownerFireStationId: ownerStationsByUserId.get(String(user.id))?.[0] || null,
    })),
    edges: edges.map((edge) => ({
      id: edge.id,
      parentFireStationId: edge.parentFireStationId,
      childFireStationId: edge.childFireStationId,
      updatedAt: edge.updatedAt,
    })),
  };
}

async function resolveFdcHierarchyRecipientIds(client, scenarioId, rootFireStationIds) {
  const roots = [...new Set((Array.isArray(rootFireStationIds) ? rootFireStationIds : [rootFireStationIds])
    .map((id) => String(id || '').trim())
    .filter(Boolean))];
  if (!roots.length) return [];
  const edges = await listScenarioEdges(client, scenarioId);
  const stationIds = [...new Set(roots.flatMap((rootId) => alertRecipientFireStationIds(rootId, edges)))];
  if (!stationIds.length) return [];
  const assignments = await client.fireStationOwner.findMany({
    where: {
      scenarioId: String(scenarioId || ''),
      fireStationId: { in: stationIds },
      user: { role: { in: FDC_USER_ROLES }, status: 'APPROVED' },
    },
    select: { userId: true },
  });
  return [...new Set(assignments.map((assignment) => String(assignment.userId || '')).filter(Boolean))];
}

async function validateMatchedUser(client, userId) {
  const normalizedUserId = String(userId || '').trim();
  if (!normalizedUserId) {
    throw fdcHierarchyError('กรุณาเลือก Match to User', 400, 'MATCHED_USER_REQUIRED');
  }
  const user = await client.user.findUnique({
    where: { id: normalizedUserId },
    select: FDC_USER_SELECT,
  });
  if (!isFdcUser(user)) {
    throw fdcHierarchyError(
      'Match to User ได้เฉพาะบัญชี FDO หรือ COMPUTER ที่ APPROVED',
      400,
      'INVALID_MATCHED_USER'
    );
  }
  return user;
}

function canFdoChangeStationParent({
  actor,
  currentParentFireStationId,
  nextParentFireStationId,
  edges,
  ownedFireStationIds,
}) {
  if (actor?.role === 'ADMIN') return true;
  if (actor?.role !== 'FDO') return false;
  const authority = new Set((ownedFireStationIds || [])
    .flatMap((stationId) => descendantFireStationIds(stationId, edges)));
  if (!authority.size) return false;
  if (currentParentFireStationId && !authority.has(String(currentParentFireStationId))) return false;
  if (nextParentFireStationId && !authority.has(String(nextParentFireStationId))) return false;
  return true;
}

async function setHierarchyParent(client, {
  scenarioId,
  childFireStationId,
  parentFireStationId,
  expectedParentFireStationId,
  actor,
}) {
  const normalizedScenarioId = String(scenarioId || '');
  const childId = String(childFireStationId || '').trim();
  const nextParentId = parentFireStationId == null || String(parentFireStationId).trim() === ''
    ? null
    : String(parentFireStationId).trim();
  const expected = expectedParentFireStationId == null || String(expectedParentFireStationId).trim() === ''
    ? null
    : String(expectedParentFireStationId).trim();
  if (!normalizedScenarioId || !childId) throw fdcHierarchyError('ข้อมูล hierarchy ไม่ครบ');
  if (nextParentId === childId) {
    throw fdcHierarchyError('FDC ไม่สามารถอยู่ใต้ตนเองได้', 400, 'FDC_HIERARCHY_CYCLE');
  }

  return client.$transaction(async (tx) => {
    const [scenario, childStation, parentStation, current, edges, ownedAssignments, legacyOwnedStations] = await Promise.all([
      tx.scenario.findUnique({ where: { id: normalizedScenarioId }, select: { id: true } }),
      tx.fireStation.findFirst({ where: { id: childId, scenarioId: normalizedScenarioId }, select: { id: true } }),
      nextParentId
        ? tx.fireStation.findFirst({ where: { id: nextParentId, scenarioId: normalizedScenarioId }, select: { id: true } })
        : null,
      tx.fdcHierarchyEdge.findUnique({
        where: {
          scenarioId_childFireStationId: {
            scenarioId: normalizedScenarioId,
            childFireStationId: childId,
          },
        },
      }),
      listScenarioEdges(tx, normalizedScenarioId),
      actor?.role === 'FDO'
        ? tx.fireStationOwner.findMany({
          where: { scenarioId: normalizedScenarioId, userId: actor.id },
          select: { fireStationId: true },
        })
        : [],
      actor?.role === 'FDO'
        ? tx.fireStation.findMany({
          where: { scenarioId: normalizedScenarioId, matchedUserId: actor.id },
          select: { id: true },
        })
        : [],
    ]);
    if (!scenario) throw fdcHierarchyError('ไม่พบ Scenario', 404, 'SCENARIO_NOT_FOUND');
    if (!childStation) throw fdcHierarchyError('ไม่พบสถานี Lower Level ใน Scenario นี้', 404, 'FDC_STATION_NOT_FOUND');
    if (nextParentId && !parentStation) {
      throw fdcHierarchyError('ไม่พบสถานี Higher Level ใน Scenario นี้', 404, 'FDC_PARENT_STATION_NOT_FOUND');
    }
    const currentParentId = current?.parentFireStationId || null;
    if (currentParentId !== expected) {
      throw fdcHierarchyError(
        'Hierarchy ถูกเปลี่ยนจากหน้าจออื่น กรุณาโหลดใหม่',
        409,
        'FDC_HIERARCHY_CONFLICT'
      );
    }
    if (
      currentParentId
      && currentParentId !== nextParentId
      && await isManagedPlatoonHierarchyEdge(tx, currentParentId, childId)
    ) {
      throw fdcHierarchyError(
        'FDC ประจำหมวดต้องอยู่ใต้ Higher FDC เดิมของชุดแยกหมวด',
        409,
        'PLATOON_FDC_HIERARCHY_LOCKED'
      );
    }
    const ownedFireStationIds = [...new Set([
      ...ownedAssignments.map((assignment) => assignment.fireStationId),
      ...legacyOwnedStations.map((station) => station.id),
    ])];
    if (!canFdoChangeStationParent({
      actor,
      currentParentFireStationId: currentParentId,
      nextParentFireStationId: nextParentId,
      edges,
      ownedFireStationIds,
    })) {
      throw fdcHierarchyError('ไม่มีสิทธิ์เปลี่ยน Lower Level นอกสายบังคับบัญชาของตน', 403, 'FDC_HIERARCHY_FORBIDDEN');
    }
    if (nextParentId) {
      const childDescendants = new Set(descendantFireStationIds(childId, edges));
      if (childDescendants.has(nextParentId)) {
        throw fdcHierarchyError('ไม่สามารถย้าย FDC ไปใต้ subtree ของตนเองได้', 400, 'FDC_HIERARCHY_CYCLE');
      }
    }
    if (currentParentId === nextParentId) return current;
    if (!nextParentId) {
      if (current) await tx.fdcHierarchyEdge.delete({ where: { id: current.id } });
      return null;
    }
    return tx.fdcHierarchyEdge.upsert({
      where: {
        scenarioId_childFireStationId: {
          scenarioId: normalizedScenarioId,
          childFireStationId: childId,
        },
      },
      update: { parentFireStationId: nextParentId },
      create: {
        scenarioId: normalizedScenarioId,
        parentFireStationId: nextParentId,
        childFireStationId: childId,
      },
    });
  }, { isolationLevel: 'Serializable' });
}

async function assertFdcRoleChangeAllowed(client, userId, nextRole) {
  const normalizedRole = String(nextRole || '').toUpperCase();
  const [ownerCount, legacyMatchedCount] = await Promise.all([
    client.fireStationOwner.count({ where: { userId } }),
    client.fireStation.count({ where: { matchedUserId: userId } }),
  ]);
  if ((ownerCount > 0 || legacyMatchedCount > 0) && !FDC_USER_ROLES.includes(normalizedRole)) {
    throw fdcHierarchyError(
      'ต้องถอด User ออกจาก Match to User ก่อนเปลี่ยน role',
      409,
      'FDC_HIERARCHY_ROLE_CONFLICT'
    );
  }
}

module.exports = {
  FDC_USER_ROLES,
  FDC_USER_SELECT,
  FIRE_STATION_OWNER_INCLUDE,
  alertRecipientFireStationIds,
  ancestorFireStationIds,
  assertFdcRoleChangeAllowed,
  assertFireStationOperationalAuthority,
  assertFiringUnitAllowedForMissionAuthority,
  assertMassFireFiringUnitsInHigherSubtree,
  buildStationChildrenMap,
  canFdoChangeStationParent,
  descendantFireStationIds,
  firingUnitScopeForMissionAuthority,
  firingUnitScopeForStation,
  fdcHierarchyError,
  isFdcUser,
  listScenarioEdges,
  loadFdcHierarchyProjection,
  ownedFireStationIdsForUser,
  resolveFdcHierarchyRecipientIds,
  serializeFireStation,
  setHierarchyParent,
  assertFiringUnitAllowedForStation,
  assertGunlineSimulationAuthority,
  stationOwnerUserIds,
  stationOwnerUsers,
  validateMatchedUser,
};
