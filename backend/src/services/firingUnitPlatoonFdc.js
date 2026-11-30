const {
  FIRST_GUN_PLATOON,
  SECOND_GUN_PLATOON,
  GUN_PLATOONS,
  validatePlatoonSplit,
} = require('./firingUnitPlatoons');

const PLATOON_SPLIT_SOURCE_INCLUDE = Object.freeze({
  fireStation: {
    include: {
      ownerAssignments: {
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        select: { userId: true, createdAt: true },
      },
    },
  },
  platoonUnits: {
    orderBy: [{ platoonKey: 'asc' }, { createdAt: 'asc' }],
    include: {
      fireStation: {
        include: {
          firingUnits: { select: { id: true } },
          higherLevelEdges: { select: { id: true, parentFireStationId: true } },
          ownerAssignments: {
            orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
            select: { userId: true, createdAt: true },
          },
        },
      },
    },
  },
});

function platoonFdcError(message, status = 400, code = 'INVALID_PLATOON_FDC') {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
}

function normalizeIds(value) {
  const list = Array.isArray(value) ? value : value ? [value] : [];
  return [...new Set(list.map((id) => String(id || '').trim()).filter(Boolean))];
}

function sameIds(left, right) {
  return JSON.stringify(normalizeIds(left).sort()) === JSON.stringify(normalizeIds(right).sort());
}

function appendPlatoonLabel(value, platoonKey) {
  const source = String(value || '').trim();
  const suffix = platoonKey === FIRST_GUN_PLATOON ? 'มว.1' : 'มว.2';
  return source ? `${source} ${suffix}` : suffix;
}

function buildPlatoonStationIdentity(sourceStation, platoonKey) {
  return {
    callSign: appendPlatoonLabel(sourceStation?.callSign, platoonKey),
    unitName: appendPlatoonLabel(sourceStation?.unitName, platoonKey),
  };
}

function stationOwnerIds(station) {
  const explicit = Array.isArray(station?.ownerAssignments)
    ? station.ownerAssignments.map((assignment) => assignment?.userId)
    : [];
  const normalized = normalizeIds(explicit);
  if (normalized.length) return normalized;
  return normalizeIds(station?.matchedUserId);
}

function ownerIdsForPlatoon(ownerUserIdsByPlatoon, platoonKey) {
  if (!ownerUserIdsByPlatoon || typeof ownerUserIdsByPlatoon !== 'object') return [];
  return normalizeIds(ownerUserIdsByPlatoon[platoonKey]);
}

function analyzePlatoonFdcSource(source, { ownerUserIdsByPlatoon = null } = {}) {
  if (!source?.id) {
    return { status: 'conflict', code: 'FIRING_UNIT_NOT_FOUND', reasons: ['ไม่พบหน่วยยิง'] };
  }
  if (source.parentFiringUnitId) {
    return { status: 'conflict', code: 'FIRING_UNIT_ALREADY_PLATOON', reasons: ['หน่วยหมวดย่อยไม่สามารถแยกซ้ำได้'] };
  }
  if (!source.fireStationId || !source.fireStation) {
    return { status: 'conflict', code: 'PLATOON_SOURCE_FDC_REQUIRED', reasons: ['หน่วยยิงเดิมยังไม่ได้ผูก FDC'] };
  }

  const validation = validatePlatoonSplit(source);
  if (!validation.valid) {
    return { status: 'conflict', code: validation.code, reasons: [validation.error] };
  }

  const byKey = new Map((source.platoonUnits || []).map((unit) => [unit.platoonKey, unit]));
  const reasons = [];
  const conflicts = [];
  const unknownChildren = (source.platoonUnits || []).filter((unit) => !GUN_PLATOONS.includes(unit.platoonKey));
  if (unknownChildren.length) {
    conflicts.push('พบหน่วยหมวดที่ไม่มีรหัส 1ST_PLT หรือ 2ND_PLT');
  }
  const dedicatedStationIds = new Set();
  for (const platoonKey of GUN_PLATOONS) {
    const unit = byKey.get(platoonKey);
    const requestedOwnerIds = ownerIdsForPlatoon(ownerUserIdsByPlatoon, platoonKey);
    if (!unit) {
      reasons.push(`${platoonKey}: ต้องสร้างหน่วยหมวดและ FDC`);
      continue;
    }
    const stationId = String(unit.fireStationId || '').trim();
    if (!stationId || stationId === String(source.fireStationId)) {
      reasons.push(`${platoonKey}: ต้องสร้าง FDC ประจำหมวด`);
      continue;
    }
    if (dedicatedStationIds.has(stationId)) {
      conflicts.push('มว.1 และ มว.2 ต้องใช้ FDC คนละสถานี');
      continue;
    }
    dedicatedStationIds.add(stationId);
    const station = unit.fireStation;
    if (!station || String(station.scenarioId || source.scenarioId) !== String(source.scenarioId)) {
      conflicts.push(`${platoonKey}: FDC ไม่อยู่ใน Scenario เดียวกัน`);
      continue;
    }
    const parentEdge = station.higherLevelEdges?.[0] || null;
    if (parentEdge && String(parentEdge.parentFireStationId) !== String(source.fireStationId)) {
      conflicts.push(`${platoonKey}: FDC ถูกผูกกับ Higher อื่นแล้ว`);
    } else if (!parentEdge) {
      reasons.push(`${platoonKey}: ต้องเชื่อม FDC เข้ากับ Higher เดิม`);
    }
    const otherDirectUnits = (station.firingUnits || []).filter((candidate) => String(candidate.id) !== String(unit.id));
    if (otherDirectUnits.length) {
      conflicts.push(`${platoonKey}: FDC มีหน่วยยิงอื่นผูกอยู่แล้ว`);
    }
    if (requestedOwnerIds.length && !sameIds(requestedOwnerIds, stationOwnerIds(station))) {
      reasons.push(`${platoonKey}: ต้องปรับเจ้าหน้าที่ประจำ FDC`);
    }
  }

  if (!String(source.fireStation.massFireUnitName || '').trim()) {
    reasons.push('Higher FDC ต้องกำหนดนามหน่วยยิง');
  }
  if (conflicts.length) {
    return { status: 'conflict', code: 'PLATOON_FDC_CONFLICT', reasons: [...new Set(conflicts)] };
  }
  return {
    status: reasons.length ? 'changed' : 'complete',
    code: reasons.length ? 'PLATOON_FDC_REPAIR_REQUIRED' : 'PLATOON_FDC_COMPLETE',
    reasons: [...new Set(reasons)],
  };
}

async function validateOwnerIds(client, ownerIds, platoonKey) {
  const normalized = normalizeIds(ownerIds);
  if (!normalized.length) {
    throw platoonFdcError(
      `กรุณาเลือกเจ้าหน้าที่ของ ${platoonKey === FIRST_GUN_PLATOON ? 'มว.1' : 'มว.2'} อย่างน้อย 1 คน`,
      400,
      'PLATOON_FDC_OWNER_REQUIRED'
    );
  }
  const users = await client.user.findMany({
    where: {
      id: { in: normalized },
      role: { in: ['FDO', 'COMPUTER'] },
      status: 'APPROVED',
    },
    select: { id: true },
  });
  if (users.length !== normalized.length) {
    throw platoonFdcError(
      'เจ้าหน้าที่ FDC ต้องเป็นบัญชี FDO หรือ COMPUTER ที่ APPROVED',
      400,
      'PLATOON_FDC_OWNER_INVALID'
    );
  }
  return normalized;
}

async function syncStationOwners(client, station, ownerIds) {
  const current = stationOwnerIds(station);
  if (sameIds(current, ownerIds)) return false;
  await client.fireStationOwner.deleteMany({
    where: {
      fireStationId: station.id,
      ...(ownerIds.length ? { userId: { notIn: ownerIds } } : {}),
    },
  });
  const currentSet = new Set(current);
  for (const userId of ownerIds) {
    if (currentSet.has(userId)) continue;
    await client.fireStationOwner.create({
      data: {
        scenarioId: station.scenarioId,
        fireStationId: station.id,
        userId,
      },
    });
  }
  await client.fireStation.update({
    where: { id: station.id },
    data: { matchedUserId: ownerIds.length === 1 ? ownerIds[0] : null },
  });
  return true;
}

async function reconcilePlatoonFdc(client, {
  sourceFiringUnitId,
  ownerUserIdsByPlatoon,
}) {
  const source = await client.firingUnit.findUnique({
    where: { id: String(sourceFiringUnitId || '') },
    include: PLATOON_SPLIT_SOURCE_INCLUDE,
  });
  const analysis = analyzePlatoonFdcSource(source, { ownerUserIdsByPlatoon });
  if (analysis.status === 'conflict') {
    throw platoonFdcError(analysis.reasons[0], 409, analysis.code);
  }

  const ownersByKey = {};
  for (const platoonKey of GUN_PLATOONS) {
    ownersByKey[platoonKey] = await validateOwnerIds(
      client,
      ownerIdsForPlatoon(ownerUserIdsByPlatoon, platoonKey),
      platoonKey
    );
  }

  const existingByKey = new Map((source.platoonUnits || []).map((unit) => [unit.platoonKey, unit]));
  const splitValidation = validatePlatoonSplit(source);
  const dataByKey = new Map(splitValidation.units.map((unit) => [unit.platoonKey, unit]));
  let unitsCreated = false;
  let stationsCreated = false;
  let repaired = false;
  const units = [];
  const stations = [];

  for (const platoonKey of GUN_PLATOONS) {
    let unit = existingByKey.get(platoonKey) || null;
    if (!unit) {
      unit = await client.firingUnit.create({
        data: { ...dataByKey.get(platoonKey), fireStationId: null },
      });
      unitsCreated = true;
    }

    let station = null;
    const currentStationId = String(unit.fireStationId || '').trim();
    if (currentStationId && currentStationId !== String(source.fireStationId)) {
      station = await client.fireStation.findUnique({
        where: { id: currentStationId },
        include: {
          firingUnits: { select: { id: true } },
          higherLevelEdges: { select: { id: true, parentFireStationId: true } },
          ownerAssignments: {
            orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
            select: { userId: true, createdAt: true },
          },
        },
      });
      const parentEdge = station?.higherLevelEdges?.[0] || null;
      const otherDirectUnits = (station?.firingUnits || []).filter((candidate) => String(candidate.id) !== String(unit.id));
      if (!station || String(station.scenarioId) !== String(source.scenarioId)) {
        throw platoonFdcError('FDC ของหน่วยหมวดไม่อยู่ใน Scenario เดียวกัน', 409, 'PLATOON_FDC_SCENARIO_CONFLICT');
      }
      if (parentEdge && String(parentEdge.parentFireStationId) !== String(source.fireStationId)) {
        throw platoonFdcError('FDC ของหน่วยหมวดถูกผูกกับ Higher อื่นแล้ว', 409, 'PLATOON_FDC_PARENT_CONFLICT');
      }
      if (otherDirectUnits.length) {
        throw platoonFdcError('FDC ของหน่วยหมวดมีหน่วยยิงอื่นผูกอยู่แล้ว', 409, 'PLATOON_FDC_UNIT_CONFLICT');
      }
    } else {
      const identity = buildPlatoonStationIdentity(source.fireStation, platoonKey);
      station = await client.fireStation.create({
        data: {
          scenarioId: source.scenarioId,
          matchedUserId: ownersByKey[platoonKey].length === 1 ? ownersByKey[platoonKey][0] : null,
          ...identity,
          massFireUnitName: null,
          ownerAssignments: {
            create: ownersByKey[platoonKey].map((userId) => ({
              scenarioId: source.scenarioId,
              userId,
            })),
          },
        },
        include: {
          firingUnits: { select: { id: true } },
          higherLevelEdges: { select: { id: true, parentFireStationId: true } },
          ownerAssignments: {
            orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
            select: { userId: true, createdAt: true },
          },
        },
      });
      stationsCreated = true;
    }

    if (stations.some((candidate) => String(candidate.id) === String(station.id))) {
      throw platoonFdcError('มว.1 และ มว.2 ต้องใช้ FDC คนละสถานี', 409, 'PLATOON_FDC_SHARED_STATION');
    }

    if (await syncStationOwners(client, station, ownersByKey[platoonKey])) repaired = true;
    const existingParentId = station.higherLevelEdges?.[0]?.parentFireStationId || null;
    if (String(existingParentId || '') !== String(source.fireStationId)) {
      await client.fdcHierarchyEdge.upsert({
        where: {
          scenarioId_childFireStationId: {
            scenarioId: source.scenarioId,
            childFireStationId: station.id,
          },
        },
        update: { parentFireStationId: source.fireStationId },
        create: {
          scenarioId: source.scenarioId,
          parentFireStationId: source.fireStationId,
          childFireStationId: station.id,
        },
      });
      repaired = true;
    }
    if (String(unit.fireStationId || '') !== String(station.id)) {
      unit = await client.firingUnit.update({
        where: { id: unit.id },
        data: { fireStationId: station.id },
      });
      repaired = true;
    }
    units.push(unit);
    stations.push(station);
  }

  if (!String(source.fireStation.massFireUnitName || '').trim()) {
    await client.fireStation.update({
      where: { id: source.fireStationId },
      data: { massFireUnitName: String(source.shortName || source.unitName || source.callSign || '').trim() || null },
    });
    repaired = true;
  }

  const freshStations = await client.fireStation.findMany({
    where: { id: { in: stations.map((station) => station.id) } },
    orderBy: { createdAt: 'asc' },
    include: {
      firingUnits: {
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          scenarioId: true,
          fireStationId: true,
          callSign: true,
          unitName: true,
          shortName: true,
          createdAt: true,
        },
      },
      matchedUser: { select: { id: true, username: true, displayName: true, role: true, status: true } },
      ownerAssignments: {
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        include: { user: { select: { id: true, username: true, displayName: true, role: true, status: true } } },
      },
    },
  });
  const freshUnits = await client.firingUnit.findMany({
    where: { id: { in: units.map((unit) => unit.id) } },
    orderBy: [{ platoonKey: 'asc' }, { createdAt: 'asc' }],
  });
  const freshSource = await client.firingUnit.findUnique({ where: { id: source.id } });

  return {
    source: freshSource,
    units: freshUnits,
    stations: freshStations,
    hierarchyEdges: await client.fdcHierarchyEdge.findMany({
      where: { childFireStationId: { in: freshStations.map((station) => station.id) } },
      orderBy: { createdAt: 'asc' },
    }),
    alreadySplit: !unitsCreated,
    repaired: repaired || stationsCreated,
    created: unitsCreated || stationsCreated,
  };
}

async function isManagedPlatoonHierarchyEdge(client, parentFireStationId, childFireStationId) {
  const units = await client.firingUnit.findMany({
    where: {
      fireStationId: String(childFireStationId || ''),
      parentFiringUnitId: { not: null },
    },
    select: {
      parentFiringUnit: { select: { fireStationId: true } },
    },
  });
  return units.some((unit) => (
    String(unit.parentFiringUnit?.fireStationId || '') === String(parentFireStationId || '')
  ));
}

async function assertPlatoonFiringUnitsMayDetach(client, firingUnitIds) {
  const ids = normalizeIds(firingUnitIds);
  if (!ids.length) return;
  const units = await client.firingUnit.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      scenarioId: true,
      fireStationId: true,
      parentFiringUnitId: true,
      parentFiringUnit: { select: { fireStationId: true } },
      platoonUnits: { select: { fireStationId: true } },
    },
  });
  for (const unit of units) {
    if (unit.parentFiringUnitId && unit.fireStationId && unit.parentFiringUnit?.fireStationId) {
      const edge = await client.fdcHierarchyEdge.findUnique({
        where: {
          scenarioId_childFireStationId: {
            scenarioId: unit.scenarioId,
            childFireStationId: unit.fireStationId,
          },
        },
      });
      if (String(edge?.parentFireStationId || '') === String(unit.parentFiringUnit.fireStationId)) {
        throw platoonFdcError(
          'หน่วยยิงหมวดต้องผูกกับ FDC ประจำหมวดเดิม',
          409,
          'PLATOON_FDC_ASSIGNMENT_LOCKED'
        );
      }
    }
    if (!unit.parentFiringUnitId && unit.fireStationId) {
      const childStationIds = normalizeIds((unit.platoonUnits || []).map((child) => child.fireStationId));
      if (!childStationIds.length) continue;
      const protectedEdge = await client.fdcHierarchyEdge.findFirst({
        where: {
          parentFireStationId: unit.fireStationId,
          childFireStationId: { in: childStationIds },
        },
        select: { id: true },
      });
      if (protectedEdge) {
        throw platoonFdcError(
          'หน่วยยิงต้นทางต้องคงอยู่กับ Higher FDC ของชุดแยกหมวด',
          409,
          'PLATOON_HIGHER_FDC_ASSIGNMENT_LOCKED'
        );
      }
    }
  }
}

async function assertPlatoonStationMayDelete(client, fireStationId) {
  const stationId = String(fireStationId || '').trim();
  const station = await client.fireStation.findUnique({
    where: { id: stationId },
    select: {
      id: true,
      firingUnits: {
        select: {
          id: true,
          fireStationId: true,
          parentFiringUnitId: true,
          parentFiringUnit: { select: { fireStationId: true } },
          platoonUnits: { select: { fireStationId: true } },
        },
      },
    },
  });
  if (!station) return;
  for (const unit of station.firingUnits || []) {
    if (unit.parentFiringUnitId && unit.parentFiringUnit?.fireStationId) {
      if (await isManagedPlatoonHierarchyEdge(client, unit.parentFiringUnit.fireStationId, stationId)) {
        throw platoonFdcError('FDC ประจำหมวดของชุดแยกหมวดยังลบไม่ได้', 409, 'PLATOON_FDC_DELETE_LOCKED');
      }
    }
    if (!unit.parentFiringUnitId) {
      const childStationIds = normalizeIds((unit.platoonUnits || []).map((child) => child.fireStationId));
      if (!childStationIds.length) continue;
      const edge = await client.fdcHierarchyEdge.findFirst({
        where: { parentFireStationId: stationId, childFireStationId: { in: childStationIds } },
        select: { id: true },
      });
      if (edge) {
        throw platoonFdcError('Higher FDC ของชุดแยกหมวดยังลบไม่ได้', 409, 'PLATOON_HIGHER_FDC_DELETE_LOCKED');
      }
    }
  }
}

module.exports = {
  PLATOON_SPLIT_SOURCE_INCLUDE,
  analyzePlatoonFdcSource,
  assertPlatoonFiringUnitsMayDetach,
  assertPlatoonStationMayDelete,
  buildPlatoonStationIdentity,
  isManagedPlatoonHierarchyEdge,
  normalizeIds,
  platoonFdcError,
  reconcilePlatoonFdc,
  stationOwnerIds,
};
