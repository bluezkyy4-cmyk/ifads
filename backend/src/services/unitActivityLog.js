function text(value) {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function pathOf(req) {
  return String(req.originalUrl || '').split('?')[0];
}

function correctionActivity(corrections = {}) {
  const fireType = text(corrections?.fireType);
  if (fireType === 'ยิงซ้ำ') return ['REPEAT_FIRE_RECORDED', 'บันทึกยิงซ้ำ'];
  if (fireType === 'ยิงหาผล') return ['FFE_RECORDED', 'บันทึกยิงหาผล'];
  if (fireType === 'บันทึกหลักฐานกะกำหนด') return ['RECORD_EVIDENCE_SAVED', 'บันทึกหลักฐานกะกำหนด'];
  return ['CORRECTION_SAVED', 'บันทึกผลการแก้'];
}

function classifyUnitActivity(req, responseBody = {}) {
  const path = pathOf(req);
  const action = String(req.res?.locals?.entityChange?.action || '');
  if (!req.user?.id) return null;
  if (responseBody?.idempotent === true || action === 'unchanged') return null;
  if (
    path.includes('/preview')
    || path.startsWith('/api/compute')
    || path.includes('/chart-visibility')
    || path.includes('/cff-alert')
    || path.includes('/alerts/')
    || path.endsWith('/computed')
    || req.get?.('x-fdc-background-sync')
  ) return null;

  if (/\/missions\/?$/.test(path) && req.method === 'POST') return ['CFF_CREATED', 'ส่ง CFF'];
  if (/\/missions\/[^/]+\/fire-order$/.test(path)) {
    return req.method === 'DELETE' ? ['FIRE_ORDER_CANCELLED', 'ยกเลิกคำสั่งยิง'] : ['FIRE_ORDER_ISSUED', 'ออกคำสั่งยิง'];
  }
  if (/\/missions\/[^/]+\/end-of-mission$/.test(path)) {
    return req.method === 'DELETE' ? ['EOM_CANCELLED', 'ยกเลิกจบภารกิจ'] : ['EOM_ISSUED', 'จบภารกิจ'];
  }
  if (/\/missions\/[^/]+$/.test(path)) {
    if (req.method === 'DELETE') return ['CFF_DELETED', 'ลบ CFF'];
    return ['CFF_UPDATED', 'แก้ไข CFF'];
  }
  if (path.includes('/gun-dispatch')) return ['EVIDENCE_DISPATCHED', 'ส่งหลักฐานไปหมู่ปืน'];
  if (path.includes('/observer-records')) {
    if (req.body?.endOfMission === true || responseBody?.eomRound) return ['EOM_ISSUED', 'จบภารกิจ'];
    if (req.body?.noFire === true || responseBody?.noFire === true) return ['NO_FIRE_RECORDED', 'บันทึกไม่ยิง'];
    const observationRound = responseBody?.observationRound || null;
    const correctionRound = responseBody?.correctionRound || null;
    if (observationRound && correctionRound) return ['OBSERVER_PAIRED_RECORD_SAVED', 'บันทึกผลการตรวจและผลการแก้'];
    if (observationRound) return ['OBSERVATION_SAVED', 'บันทึกผลการตรวจ'];
    if (correctionRound) return correctionActivity(correctionRound?.corrections || req.body?.correction?.corrections || {});
    if (req.body?.observation && !req.body?.correction) return ['OBSERVATION_SAVED', 'บันทึกผลการตรวจ'];
    return correctionActivity(req.body?.correction?.corrections || {});
  }
  if (path.includes('/rounds')) {
    const correction = req.body?.corrections || responseBody?.corrections || {};
    const kind = text(correction.recordKind)?.toLowerCase();
    if (kind === 'observation') return ['OBSERVATION_SAVED', req.method === 'DELETE' ? 'ลบผลการตรวจ' : 'บันทึกผลการตรวจ'];
    if (req.method === 'DELETE') return ['CORRECTION_DELETED', 'ลบผลการแก้'];
    return correctionActivity(correction);
  }
  if (path.includes('/firing-point-setups')) return [req.method === 'DELETE' ? 'MISSION_UNLINKED' : 'MISSION_LINKED', req.method === 'DELETE' ? 'ยกเลิกความสัมพันธ์ภารกิจ' : 'เชื่อมภารกิจกับที่ตั้งยิง'];
  if (path.includes('/special-corrections')) return ['SPECIAL_CORRECTION_SAVED', 'บันทึกการแก้พิเศษ'];
  if (path.includes('/firing-sheets')) return [req.method === 'DELETE' ? 'FIRING_SHEET_DELETED' : 'FIRING_SHEET_SAVED', req.method === 'DELETE' ? 'ลบบันทึกการยิง' : 'บันทึกการยิง'];
  if (path.includes('/gunline')) {
    if (/\/fire$/.test(path)) return ['GUN_FIRE_CONFIRMED', 'ยิงไปแล้ว'];
    const status = text(req.body?.status || responseBody?.status)?.toUpperCase();
    const labels = { READY: 'หมู่ปืน READY', NOT_READY: 'หมู่ปืน NOT READY', HOLD: 'หมู่ปืน HOLD', FIRE: 'หมู่ปืนยิงแล้ว' };
    if (status && labels[status]) return [`GUN_${status}`, labels[status]];
    if (path.includes('/assignments')) return ['GUN_ASSIGNED', 'กำหนดผู้ใช้งานหมู่ปืน'];
    return ['GUNLINE_UPDATED', 'อัปเดตสถานะหมู่ปืน'];
  }
  if (path.includes('/active-firing-point')) return ['UNIT_FP_ACTIVATED', 'เข้าที่ตั้งยิง'];
  if (path.includes('/firing-points')) return [`FP_${req.method}`, req.method === 'DELETE' ? 'ลบที่ตั้งยิง' : req.method === 'POST' ? 'เพิ่มที่ตั้งยิง' : 'แก้ไขที่ตั้งยิง'];
  if (path.includes('/firing-units')) return [`UNIT_${req.method}`, req.method === 'DELETE' ? 'ลบหน่วยยิง' : req.method === 'POST' ? 'เพิ่มหน่วยยิง' : 'แก้ไขหน่วยยิง'];
  if (path.includes('/observers')) return [`OBSERVER_${req.method}`, req.method === 'DELETE' ? 'ลบผู้ตรวจการณ์' : req.method === 'POST' ? 'เพิ่มผู้ตรวจการณ์' : 'แก้ไขผู้ตรวจการณ์'];
  if (path.includes('/positions')) return [`TARGET_${req.method}`, req.method === 'DELETE' ? 'ลบเป้าหมาย' : req.method === 'POST' ? 'เพิ่มเป้าหมาย' : 'แก้ไขเป้าหมาย'];
  if (path.includes('/met-records') || path.endsWith('/met')) return ['MET_UPDATED', 'อัปเดตข้อมูลอุตุนิยม'];
  if (path.includes('/registration-corrections')) return ['REGISTRATION_UPDATED', 'อัปเดตการยิงหาหลักฐาน'];
  if (path.includes('/safety-block-executions')) return ['SAFETY_UPDATED', 'อัปเดตข้อมูลความปลอดภัย'];
  if (path.includes('/fire-stations')) return ['FDC_UPDATED', 'อัปเดต FDC'];
  const generic = req.method === 'DELETE' ? ['OPERATION_DELETED', 'ลบข้อมูลการปฏิบัติ']
    : req.method === 'POST' ? ['OPERATION_CREATED', 'เพิ่มข้อมูลการปฏิบัติ']
      : ['OPERATION_UPDATED', 'อัปเดตข้อมูลการปฏิบัติ'];
  return generic;
}

function missionIdFrom(req, body = {}) {
  const match = pathOf(req).match(/\/missions\/([^/]+)/);
  return text(req.res?.locals?.unitActivity?.missionId)
    || text(body?.missionId)
    || text(body?.mission?.id)
    || text(body?.id && body?.cff ? body.id : null)
    || text(match?.[1]);
}

function issuedOrderFromSetup(setup = {}) {
  return setup?.controls?.issuedFireOrder || setup?.controls?.fireOrder || null;
}

function unitLabel(unit) {
  return unit?.shortName || unit?.unitName || unit?.callSign || unit?.id || '—';
}

function observerSnapshot(mission = {}, observerById = new Map()) {
  const cff = mission?.cff || {};
  const observerId = text(cff?.observer?.id) || text(cff?.observerId);
  const observer = observerById.get(observerId) || cff?.observer || {};
  return {
    observerId,
    observerLabel: observer?.shortName || observer?.name || observer?.callSign || observerId,
  };
}

function setupUnitIds(mission = {}) {
  return [...new Set((mission.firingPointSetups || [])
    .filter((setup) => issuedOrderFromSetup(setup))
    .map((setup) => text(setup.firingUnitId) || text(issuedOrderFromSetup(setup)?.computationSnapshot?.controls?.selectedFiringUnitId))
    .filter(Boolean))];
}

async function resolveActivityContext(prisma, req, body = {}) {
  const scenarioId = text(req.res?.locals?.entityChange?.scenarioId)
    || text(req.res?.locals?.unitActivity?.scenarioId)
    || text(req.body?.scenarioId)
    || text(req.params?.scenarioId)
    || text(body?.scenarioId)
    || text(body?.mission?.scenarioId);
  const missionId = missionIdFrom(req, body);
  let mission = null;
  let resolvedScenarioId = scenarioId;
  if (missionId) {
    mission = await prisma.fireMission.findUnique({
      where: { id: missionId },
      include: { firingPointSetups: true },
    });
    resolvedScenarioId ||= mission?.scenarioId;
  }
  if (!resolvedScenarioId) return null;

  const [units, points, observers] = await Promise.all([
    prisma.firingUnit.findMany({ where: { scenarioId: resolvedScenarioId }, select: { id: true, unitName: true, shortName: true, callSign: true, activeFiringPointId: true } }),
    prisma.firingPoint.findMany({ where: { scenarioId: resolvedScenarioId }, select: { id: true, name: true } }),
    prisma.observer.findMany({ where: { scenarioId: resolvedScenarioId }, select: { id: true, name: true, shortName: true, callSign: true } }),
  ]);
  const unitById = new Map(units.map((row) => [String(row.id), row]));
  const pointById = new Map(points.map((row) => [String(row.id), row]));
  const observerById = new Map(observers.map((row) => [String(row.id), row]));
  const explicit = req.res?.locals?.unitActivity || {};
  const path = pathOf(req);
  const fireOrder = req.body?.fireOrder || body?.fireOrder || {};
  const returnedRecord = body?.round || body?.rounds?.[0] || body?.observations?.[0] || null;
  let firingPointId = text(explicit.firingPointId)
    || text(req.body?.firingPointId)
    || text(body?.firingPointId)
    || text(body?.command?.firingPointId)
    || text(body?.dispatch?.firingPointId)
    || text(returnedRecord?.firingPointId)
    || text(fireOrder?.computationSnapshot?.controls?.firingPointId)
    || text(fireOrder?.computationSetup?.firingPointId)
    || text(fireOrder?.controls?.firingPointId)
    || text(fireOrder?.firingPointId);
  let unitIds = (explicit.unitIds || []).map(String).filter(Boolean);
  if (!unitIds.length) {
    // A Firing Point's creator/owner is not an operational relationship. FP
    // activity belongs only to Units currently active at that point.
    const directUnit = path.includes('/firing-points') && !mission
      ? null
      : text(req.body?.firingUnitId)
        || text(body?.firingUnitId)
        || text(body?.command?.firingUnitId)
        || text(body?.dispatch?.firingUnitId)
        || text(returnedRecord?.firingUnitId)
        || text(fireOrder?.computationSnapshot?.controls?.selectedFiringUnitId)
        || text(fireOrder?.computationSetup?.selectedFiringUnitId)
        || text(fireOrder?.controls?.selectedFiringUnitId)
        || text(fireOrder?.firingUnitId);
    if (directUnit) unitIds = [directUnit];
  }
  if (mission) {
    if (!unitIds.length) unitIds = setupUnitIds(mission);
    if (!firingPointId) {
      const matchingSetup = mission.firingPointSetups.find((setup) => unitIds.includes(String(setup.firingUnitId)) && issuedOrderFromSetup(setup));
      firingPointId = text(matchingSetup?.firingPointId);
    }
  }
  const pointMatch = path.match(/\/firing-points\/([^/]+)/);
  if (!firingPointId && pointMatch) firingPointId = pointMatch[1];
  if (!firingPointId && path.includes('/firing-points')) firingPointId = text(body?.id);
  if (firingPointId && !unitIds.length) {
    unitIds = units.filter((unit) => String(unit.activeFiringPointId || '') === String(firingPointId)).map((unit) => unit.id);
  }
  const unitMatch = path.match(/\/firing-units\/([^/]+)/);
  if (!unitIds.length && unitMatch) unitIds = [unitMatch[1]];

  const observer = mission ? observerSnapshot(mission, observerById) : {
    observerId: text(req.body?.observerId) || text(body?.observerId),
    observerLabel: null,
  };
  const observerMatch = path.match(/\/observers\/([^/]+)/);
  if (!observer.observerId && observerMatch) observer.observerId = observerMatch[1];
  if (observer.observerId && !mission && !unitIds.length) {
    const observerMissions = await prisma.fireMission.findMany({
      where: { scenarioId: resolvedScenarioId },
      select: { cff: true, firingPointSetups: true },
    });
    unitIds = [...new Set(observerMissions
      .filter((item) => String(item.cff?.observer?.id || item.cff?.observerId || '') === String(observer.observerId))
      .flatMap(setupUnitIds))];
  }
  if (observer.observerId && !observer.observerLabel) observer.observerLabel = observerById.get(observer.observerId)?.callSign || observerById.get(observer.observerId)?.name || observer.observerId;
  const targetLabel = text(mission?.targetNumber) || text(mission?.cff?.targetNumber) || (mission ? `CFF#${mission.cffNumber}` : text(body?.targetNumber));
  const scopes = unitIds.map((id) => ({ firingUnitId: id, unitLabel: unitLabel(unitById.get(String(id))) }));
  return {
    scenarioId: resolvedScenarioId,
    missionId: mission?.id || missionId,
    firingPointId,
    firingPointLabel: pointById.get(String(firingPointId))?.name || null,
    targetLabel,
    ...observer,
    scopes,
  };
}

function buildSearchText(event) {
  return [event.actorName, event.actorRole, event.actionLabel, event.firingPointLabel, event.targetLabel, event.observerLabel, ...event.scopes.map((scope) => scope.unitLabel)]
    .filter(Boolean).join(' ').toLowerCase();
}

function visibleUnitActivityWhere() {
  return { actionCode: { notIn: ['MISSION_LINKED'] } };
}

async function recordUnitActivityFromMutation(prisma, req, responseBody, mutationEvent) {
  // Route/unit tests may use intentionally narrow Prisma doubles. Logging remains optional there.
  if (!prisma?.unitActivityLogEvent || !prisma?.unitActivityLogUnitScope) return null;
  const classification = classifyUnitActivity(req, responseBody);
  if (!classification) return null;
  const context = await resolveActivityContext(prisma, req, responseBody);
  if (!context?.scenarioId) return null;
  const [actionCode, actionLabel] = classification;
  const event = {
    sourceKey: `mutation:${mutationEvent.eventId}`,
    scenarioId: context.scenarioId,
    actorUserId: req.user?.id || null,
    actorName: req.user?.displayName || req.user?.username || null,
    actorRole: req.user?.role || null,
    actionCode,
    actionLabel,
    entityType: mutationEvent.entityType || null,
    entityId: mutationEvent.entityId || null,
    missionId: context.missionId || null,
    firingPointId: context.firingPointId || null,
    firingPointLabel: context.firingPointLabel || null,
    targetLabel: context.targetLabel || null,
    observerId: context.observerId || null,
    observerLabel: context.observerLabel || null,
    context: { path: pathOf(req) },
    scopes: context.scopes,
  };
  const created = await prisma.$transaction(async (tx) => {
    const row = await tx.unitActivityLogEvent.create({
      data: {
        ...event,
        scopes: undefined,
        searchText: buildSearchText(event),
        unitScopes: { create: event.scopes },
      },
      include: { unitScopes: true },
    });
    if (event.missionId && event.scopes.length && ['FIRE_ORDER_ISSUED', 'MISSION_LINKED'].includes(actionCode)) {
      const prior = await tx.unitActivityLogEvent.findMany({ where: { scenarioId: event.scenarioId, missionId: event.missionId }, select: { id: true } });
      await tx.unitActivityLogUnitScope.createMany({
        data: prior.flatMap((item) => event.scopes.map((scope) => ({ eventId: item.id, ...scope }))),
        skipDuplicates: true,
      });
    }
    return row;
  });
  return { ...created, unitIds: event.scopes.map((scope) => scope.firingUnitId), unscoped: event.scopes.length === 0 };
}

module.exports = {
  buildSearchText,
  classifyUnitActivity,
  correctionActivity,
  recordUnitActivityFromMutation,
  resolveActivityContext,
  setupUnitIds,
  visibleUnitActivityWhere,
};
