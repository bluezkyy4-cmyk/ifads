const FDC_FIRING_UNIT_SELECT = Object.freeze({
  id: true,
  scenarioId: true,
  fireStationId: true,
  callSign: true,
  unitName: true,
  shortName: true,
  createdAt: true,
});

const FIRE_STATION_FIRING_UNIT_INCLUDE = Object.freeze({
  firingUnits: {
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: FDC_FIRING_UNIT_SELECT,
  },
});

const { assertPlatoonFiringUnitsMayDetach } = require('./firingUnitPlatoonFdc');

function firingUnitAssignmentError(message, status = 400, code = 'INVALID_FDC_FIRING_UNIT') {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
}

function normalizeFiringUnitIds(value) {
  return [...new Set((Array.isArray(value) ? value : [])
    .map((id) => String(id || '').trim())
    .filter(Boolean))];
}

function stationFiringUnitIds(station) {
  const explicit = Array.isArray(station?.firingUnitIds)
    ? station.firingUnitIds
    : Array.isArray(station?.firingUnits)
      ? station.firingUnits.map((unit) => unit?.id)
      : [];
  return normalizeFiringUnitIds(explicit);
}

function sameIds(left, right) {
  const normalizedLeft = normalizeFiringUnitIds(left).sort();
  const normalizedRight = normalizeFiringUnitIds(right).sort();
  return JSON.stringify(normalizedLeft) === JSON.stringify(normalizedRight);
}

async function replaceStationFiringUnits(client, {
  stationId,
  scenarioId,
  firingUnitIds,
  expectedFiringUnitIds,
  allowEmpty = false,
}) {
  const normalizedStationId = String(stationId || '').trim();
  const normalizedScenarioId = String(scenarioId || '').trim();
  const nextIds = normalizeFiringUnitIds(firingUnitIds);
  if (!nextIds.length && !allowEmpty) {
    throw firingUnitAssignmentError(
      'FDC ต้องเลือก Firing Unit อย่างน้อย 1 หน่วย',
      400,
      'FDC_FIRING_UNIT_REQUIRED'
    );
  }

  const station = await client.fireStation.findFirst({
    where: { id: normalizedStationId, scenarioId: normalizedScenarioId },
    select: {
      id: true,
      firingUnits: { select: { id: true } },
    },
  });
  if (!station) {
    throw firingUnitAssignmentError('ไม่พบสถานี FDC', 404, 'FDC_NOT_FOUND');
  }

  const currentIds = stationFiringUnitIds(station);
  if (expectedFiringUnitIds !== undefined && !sameIds(currentIds, expectedFiringUnitIds)) {
    throw firingUnitAssignmentError(
      'Firing Unit ของ FDC ถูกเปลี่ยนจากหน้าจออื่น กรุณาโหลดใหม่',
      409,
      'FDC_FIRING_UNIT_CONFLICT'
    );
  }

  const detachedIds = currentIds.filter((unitId) => !nextIds.includes(unitId));
  await assertPlatoonFiringUnitsMayDetach(client, detachedIds);

  const units = await client.firingUnit.findMany({
    where: { id: { in: nextIds } },
    select: FDC_FIRING_UNIT_SELECT,
  });
  if (units.length !== nextIds.length || units.some((unit) => String(unit.scenarioId) !== normalizedScenarioId)) {
    throw firingUnitAssignmentError(
      'Firing Unit ต้องอยู่ใน Scenario เดียวกับ FDC',
      400,
      'FDC_FIRING_UNIT_SCENARIO_MISMATCH'
    );
  }

  const occupied = units.filter((unit) => (
    unit.fireStationId && String(unit.fireStationId) !== normalizedStationId
  ));
  if (occupied.length) {
    throw firingUnitAssignmentError(
      `Firing Unit ถูกกำหนดให้ FDC อื่นแล้ว: ${occupied.map((unit) => unit.callSign || unit.unitName || unit.id).join(', ')}`,
      409,
      'FIRING_UNIT_ALREADY_ASSIGNED'
    );
  }

  await client.firingUnit.updateMany({
    where: {
      fireStationId: normalizedStationId,
      id: { notIn: nextIds },
    },
    data: { fireStationId: null },
  });
  const assigned = await client.firingUnit.updateMany({
    where: {
      id: { in: nextIds },
      scenarioId: normalizedScenarioId,
      OR: [{ fireStationId: null }, { fireStationId: normalizedStationId }],
    },
    data: { fireStationId: normalizedStationId },
  });
  if (assigned.count !== nextIds.length) {
    throw firingUnitAssignmentError(
      'Firing Unit ถูกกำหนดจากหน้าจออื่น กรุณาโหลดใหม่',
      409,
      'FDC_FIRING_UNIT_CONFLICT'
    );
  }
  return nextIds;
}

async function assertFiringUnitDeletionAllowed(client, firingUnitId) {
  const unit = await client.firingUnit.findUnique({
    where: { id: String(firingUnitId || '') },
    select: { id: true, fireStationId: true, parentFiringUnitId: true, platoonUnits: { select: { id: true } } },
  });
  if (!unit) throw firingUnitAssignmentError('ไม่พบหน่วยยิง', 404, 'FIRING_UNIT_NOT_FOUND');
  if (unit.parentFiringUnitId || (unit.platoonUnits || []).length) {
    throw firingUnitAssignmentError(
      'หน่วยยิงที่อยู่ในชุดแยกหมวดยังลบไม่ได้',
      409,
      'FIRING_UNIT_SPLIT_DELETE_BLOCKED'
    );
  }
  if (!unit.fireStationId) return unit;
  const remaining = await client.firingUnit.count({
    where: {
      fireStationId: unit.fireStationId,
      NOT: { id: unit.id },
    },
  });
  if (remaining < 1) {
    throw firingUnitAssignmentError(
      'FDC ต้องมี Firing Unit อย่างน้อย 1 หน่วย กรุณากำหนดหน่วยทดแทนก่อนลบ',
      409,
      'FDC_LAST_FIRING_UNIT'
    );
  }
  return unit;
}

module.exports = {
  FDC_FIRING_UNIT_SELECT,
  FIRE_STATION_FIRING_UNIT_INCLUDE,
  assertFiringUnitDeletionAllowed,
  firingUnitAssignmentError,
  normalizeFiringUnitIds,
  replaceStationFiringUnits,
  sameIds,
  stationFiringUnitIds,
};
