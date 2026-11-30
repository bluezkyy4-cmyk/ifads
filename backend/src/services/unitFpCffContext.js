function contextId(value) {
  return value == null ? '' : String(value).trim();
}

function contextError(message, status, code) {
  return Object.assign(new Error(message), { status, code });
}

function normalizeUnitFpCffContext(mission, requested = {}) {
  return {
    firingUnitId: contextId(requested.firingUnitId),
    firingPointId: contextId(requested.firingPointId),
    missionId: contextId(mission?.id),
  };
}

/**
 * Resolve the pre-issue operational context in canonical order:
 * Firing Unit + Firing Point + CFF (persisted as FireMission).
 *
 * A MissionFiringPointSetup is deliberately not required here. Candidate
 * computations such as Special Correction must be saveable before Fire Order
 * creates the execution setup.
 */
async function resolveUnitFpCffContext(client, mission, requested = {}) {
  const {
    firingUnitId,
    firingPointId,
    missionId,
  } = normalizeUnitFpCffContext(mission, requested);
  const scenarioId = contextId(mission?.scenarioId);

  if (!firingUnitId || !firingPointId || !missionId || !scenarioId) {
    throw contextError(
      'กรุณาเลือก Unit, FP และ CFF ให้ครบ',
      400,
      'UNIT_FP_CFF_CONTEXT_REQUIRED',
    );
  }

  const [firingUnit, firingPoint] = await Promise.all([
    client.firingUnit.findFirst({
      where: { id: firingUnitId, scenarioId },
      select: { id: true },
    }),
    client.firingPoint.findFirst({
      where: { id: firingPointId, scenarioId },
      select: { id: true },
    }),
  ]);

  if (!firingUnit || !firingPoint) {
    throw contextError(
      'Unit หรือ FP ไม่อยู่ใน Scenario ของ CFF นี้',
      409,
      'UNIT_FP_CFF_CONTEXT_INVALID',
    );
  }

  return {
    firingUnitId,
    firingPointId,
    missionId,
  };
}

module.exports = {
  normalizeUnitFpCffContext,
  resolveUnitFpCffContext,
};
