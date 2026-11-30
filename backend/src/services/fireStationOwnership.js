const { randomUUID } = require('crypto');
const {
  FIRE_STATION_OWNER_INCLUDE,
  fdcHierarchyError,
  serializeFireStation,
  validateMatchedUser,
} = require('./fdcHierarchy');

function normalizeOwnerUserIds(value) {
  const list = Array.isArray(value) ? value : value ? [value] : [];
  return [...new Set(list.map((id) => String(id || '').trim()).filter(Boolean))];
}

async function resolveFireStationMatchedUser(client, user, requestedUserId) {
  const role = String(user?.role || '').toUpperCase();
  if (role === 'COMPUTER') return (await validateMatchedUser(client, user.id)).id;
  if (!['ADMIN', 'FDO'].includes(role)) {
    const error = new Error('ไม่มีสิทธิ์กำหนด Match to User');
    error.status = 403;
    throw error;
  }
  const requested = String(requestedUserId || '').trim() || (role === 'FDO' ? String(user.id) : '');
  return (await validateMatchedUser(client, requested)).id;
}

async function resolveCreateStationOwnerIds(client, user, requestedUserIds) {
  const role = String(user?.role || '').toUpperCase();
  if (role === 'COMPUTER') {
    return [(await validateMatchedUser(client, user.id)).id];
  }
  if (!['ADMIN', 'FDO'].includes(role)) {
    throw fdcHierarchyError('ไม่มีสิทธิ์กำหนด Match to User', 403, 'FDC_OWNER_FORBIDDEN');
  }
  const requested = normalizeOwnerUserIds(requestedUserIds);
  const fallback = role === 'FDO' && requested.length === 0 ? [String(user.id)] : requested;
  if (!fallback.length) {
    throw fdcHierarchyError('กรุณาเลือก Match to User อย่างน้อย 1 คน', 400, 'STATION_OWNER_REQUIRED');
  }
  const owners = await Promise.all(fallback.map((userId) => validateMatchedUser(client, userId)));
  return owners.map((owner) => owner.id);
}

async function replaceFireStationOwners(client, {
  stationId,
  userIds,
  expectedUserIds,
}) {
  const normalizedStationId = String(stationId || '').trim();
  const nextOwnerIds = normalizeOwnerUserIds(userIds);
  const expectedOwnerIds = normalizeOwnerUserIds(expectedUserIds).sort();
  if (!normalizedStationId) throw fdcHierarchyError('ไม่พบสถานี FDC', 404, 'FDC_STATION_NOT_FOUND');

  return client.$transaction(async (tx) => {
    const station = await tx.fireStation.findUnique({
      where: { id: normalizedStationId },
      select: { id: true, scenarioId: true },
    });
    if (!station) throw fdcHierarchyError('ไม่พบสถานี FDC', 404, 'FDC_STATION_NOT_FOUND');

    const currentAssignments = await tx.fireStationOwner.findMany({
      where: { fireStationId: station.id },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { userId: true },
    });
    const currentOwnerIds = currentAssignments.map((assignment) => String(assignment.userId));
    if (JSON.stringify([...currentOwnerIds].sort()) !== JSON.stringify(expectedOwnerIds)) {
      throw fdcHierarchyError(
        'Owner ของ FDC ถูกเปลี่ยนจากหน้าจออื่น กรุณาโหลดใหม่',
        409,
        'FDC_OWNER_CONFLICT'
      );
    }

    const owners = await Promise.all(nextOwnerIds.map((userId) => validateMatchedUser(tx, userId)));

    await tx.fireStationOwner.deleteMany({
      where: {
        fireStationId: station.id,
        ...(nextOwnerIds.length ? { userId: { notIn: nextOwnerIds } } : {}),
      },
    });
    const currentSet = new Set(currentOwnerIds);
    for (const owner of owners) {
      if (currentSet.has(String(owner.id))) continue;
      await tx.fireStationOwner.create({
        data: {
          id: randomUUID(),
          scenarioId: station.scenarioId,
          fireStationId: station.id,
          userId: owner.id,
        },
      });
    }
    await tx.fireStation.update({
      where: { id: station.id },
      data: { matchedUserId: owners.length === 1 ? owners[0].id : null },
    });
    const updated = await tx.fireStation.findUnique({
      where: { id: station.id },
      include: FIRE_STATION_OWNER_INCLUDE,
    });
    return serializeFireStation(updated);
  }, { isolationLevel: 'Serializable' });
}

module.exports = {
  normalizeOwnerUserIds,
  replaceFireStationOwners,
  resolveCreateStationOwnerIds,
  resolveFireStationMatchedUser,
  resolveFireStationOwner: resolveFireStationMatchedUser,
};
