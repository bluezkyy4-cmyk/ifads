const express = require('express');
const prisma = require('../db/prisma');
const { authenticate, requireRole } = require('../middleware/auth');
const { ensureLegacyFiringPoints, hydrateScenarioFiringUnitLocations } = require('../services/firingPoints');
const { canAccessScenario } = require('../services/scenarioAccess');
const {
  ensureObserverScenarioAccess,
  getActiveObserverMappingForUser,
  findObserverScenario,
} = require('../services/observerAccess');
const { parseManualGridCoordinate, respondGridCoordinateError } = require('../utils/gridCoordinates');
const { FIRING_POINT_ORDER_BY } = require('../services/firingPointOrder');
const { OBSERVER_ORDER_BY } = require('../services/observerOrder');
const { visibleUnitActivityWhere } = require('../services/unitActivityLog');
const {
  ALL_VISIBLE_ENTITY_HISTORY_EVENT_TYPES,
  VISIBLE_ENTITY_HISTORY_EVENT_TYPES,
} = require('../services/entityHistory');
const {
  FIRE_STATION_OWNER_INCLUDE,
  serializeFireStation,
} = require('../services/fdcHierarchy');
const {
  listEntityNodeDismissals,
  setEntityNodeDismissal,
} = require('../services/entityNodeDismissals');
const { requestIp, requestUserAgent } = require('../services/auditLog');
const { runSerializableTransactionWithRetry } = require('../services/missionNumbering');
const {
  buildRegistrationSourceSnapshot,
  classifyTargetOwnedMetRecords,
  sanitizeWorkspaceStateForTargetClear,
} = require('../services/targetClear');
const {
  buildRegistrationTransferPreview,
  buildTransferredCorrectionData,
} = require('../services/registrationTransfer');

const router = express.Router();

router.use(authenticate);

const ENTITY_HISTORY_TYPES = new Set(['UNIT', 'FP', 'TGT', 'OBSERVER']);
const CHART_VISIBILITY_TYPES = {
  MISSION: { delegate: 'fireMission', field: 'missionId', key: 'missionIds' },
  POSITION: { delegate: 'position', field: 'positionId', key: 'positionIds' },
  OBSERVER: { delegate: 'observer', field: 'observerId', key: 'observerIds' },
};
const TARGET_POSITION_TYPES = ['TARGET', 'TGT', 'target', 'tgt'];
const REGISTRATION_CORRECTION_CLIENT_SELECT = {
  id: true,
  scenarioId: true,
  sourceMissionId: true,
  firingUnitId: true,
  transferredFromCorrectionId: true,
  weaponType: true,
  charge: true,
  curve: true,
  projectile: true,
  fuze: true,
  data: true,
  createdAt: true,
};

function encodeUnitActivityCursor(row) {
  if (!row) return null;
  return Buffer.from(JSON.stringify({ occurredAt: row.occurredAt.toISOString(), id: row.id })).toString('base64url');
}

function decodeUnitActivityCursor(value) {
  if (!value) return null;
  try {
    const parsed = JSON.parse(Buffer.from(String(value), 'base64url').toString('utf8'));
    const occurredAt = new Date(parsed.occurredAt);
    if (!parsed.id || Number.isNaN(occurredAt.getTime())) return null;
    return { occurredAt, id: String(parsed.id) };
  } catch {
    return null;
  }
}

router.get('/:id/unit-activity-logs', requireRole('ADMIN', 'COMMANDER', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  if (!await canAccessScenario(prisma, req.user, req.params.id)) {
    return res.status(403).json({ error: 'ไม่มีสิทธิ์ดู Scenario' });
  }
  const elevated = ['ADMIN', 'COMMANDER'].includes(req.user.role);
  const requestedScope = String(req.query.scope || '').toLowerCase();
  const unitId = String(req.query.unitId || '').trim();
  if (!elevated && (requestedScope === 'all' || requestedScope === 'system')) {
    return res.status(403).json({ error: 'สิทธิ์นี้ดู Log ได้เฉพาะหน่วยที่เลือก' });
  }
  if (!elevated && !unitId) {
    return res.json({ items: [], nextCursor: null, serverTimeZone: 'Asia/Bangkok' });
  }
  if (unitId) {
    const unit = await prisma.firingUnit.findFirst({ where: { id: unitId, scenarioId: req.params.id }, select: { id: true } });
    if (!unit) return res.status(404).json({ error: 'ไม่พบหน่วยยิงใน Scenario นี้' });
  }

  const cursor = decodeUnitActivityCursor(req.query.cursor);
  if (req.query.cursor && !cursor) return res.status(400).json({ error: 'cursor ไม่ถูกต้อง' });
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
  const q = String(req.query.q || '').trim();
  const and = [visibleUnitActivityWhere()];
  if (requestedScope === 'system') and.push({ unitScopes: { none: {} } });
  else if (unitId) and.push({ unitScopes: { some: { firingUnitId: unitId } } });
  if (q) {
    and.push({
      OR: [
        { searchText: { contains: q, mode: 'insensitive' } },
        { actionLabel: { contains: q, mode: 'insensitive' } },
        { actorName: { contains: q, mode: 'insensitive' } },
        { targetLabel: { contains: q, mode: 'insensitive' } },
        { observerLabel: { contains: q, mode: 'insensitive' } },
        { unitScopes: { some: { unitLabel: { contains: q, mode: 'insensitive' } } } },
      ],
    });
  }
  if (cursor) {
    and.push({
      OR: [
        { occurredAt: { lt: cursor.occurredAt } },
        { occurredAt: cursor.occurredAt, id: { lt: cursor.id } },
      ],
    });
  }
  const rows = await prisma.unitActivityLogEvent.findMany({
    where: { scenarioId: req.params.id, ...(and.length ? { AND: and } : {}) },
    include: { unitScopes: { orderBy: { unitLabel: 'asc' } } },
    orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
    take: limit + 1,
  });
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  res.set('Cache-Control', 'no-store');
  return res.json({
    items,
    nextCursor: hasMore ? encodeUnitActivityCursor(items[items.length - 1]) : null,
    serverTimeZone: 'Asia/Bangkok',
  });
});

function chartVisibilityPayload(rows = []) {
  const hidden = { missionIds: [], positionIds: [], observerIds: [] };
  rows.forEach((row) => {
    if (row.missionId) hidden.missionIds.push(row.missionId);
    if (row.positionId) hidden.positionIds.push(row.positionId);
    if (row.observerId) hidden.observerIds.push(row.observerId);
  });
  return { hidden };
}

router.get('/:id/chart-visibility', async (req, res) => {
  if (!await canAccessScenario(prisma, req.user, req.params.id)) {
    return res.status(403).json({ error: 'ไม่มีสิทธิ์ดู Scenario' });
  }
  const rows = await prisma.chartVisibilityPreference.findMany({
    where: { userId: req.user.id, scenarioId: req.params.id },
    select: { missionId: true, positionId: true, observerId: true },
  });
  res.json(chartVisibilityPayload(rows));
});

router.put('/:id/chart-visibility', async (req, res) => {
  if (!await canAccessScenario(prisma, req.user, req.params.id)) {
    return res.status(403).json({ error: 'ไม่มีสิทธิ์ดู Scenario' });
  }
  const entityType = String(req.body?.entityType || '').toUpperCase();
  const entityId = String(req.body?.entityId || '').trim();
  const hidden = req.body?.hidden === true;
  const config = CHART_VISIBILITY_TYPES[entityType];
  if (!config || !entityId || typeof req.body?.hidden !== 'boolean') {
    return res.status(400).json({ error: 'entityType, entityId และ hidden ไม่ถูกต้อง' });
  }

  const entity = await prisma[config.delegate].findFirst({
    where: { id: entityId, scenarioId: req.params.id },
    select: { id: true },
  });
  if (!entity) return res.status(404).json({ error: 'ไม่พบ entity ใน Scenario นี้' });

  const where = { userId: req.user.id, [config.field]: entityId };
  if (hidden) {
    const uniqueKey = `userId_${config.field}`;
    await prisma.chartVisibilityPreference.upsert({
      where: { [uniqueKey]: where },
      update: { scenarioId: req.params.id },
      create: {
        userId: req.user.id,
        scenarioId: req.params.id,
        [config.field]: entityId,
      },
    });
  } else {
    await prisma.chartVisibilityPreference.deleteMany({ where });
  }

  res.locals.suppressScenarioBroadcast = true;
  res.locals.entityChange = {
    scenarioId: req.params.id,
    entityType: 'chart-visibility',
    entityId,
    action: hidden ? 'hidden' : 'shown',
  };
  const payload = { scenarioId: req.params.id, entityType, entityId, hidden };
  req.io.toUser?.(req.user.id).emit('chart-visibility:updated', payload);
  res.json(payload);
});

router.get('/:id/entity-node-dismissals', requireRole('ADMIN', 'FDO', 'COMPUTER', 'COMMANDER'), async (req, res) => {
  if (!await canAccessScenario(prisma, req.user, req.params.id)) {
    return res.status(403).json({ error: 'ไม่มีสิทธิ์ดู Scenario' });
  }
  const nodeKeys = await listEntityNodeDismissals(prisma, req.user.id, req.params.id);
  res.set('Cache-Control', 'private, no-store');
  res.json({ nodeKeys });
});

router.put('/:id/entity-node-dismissals', requireRole('ADMIN', 'FDO', 'COMPUTER', 'COMMANDER'), async (req, res) => {
  if (!await canAccessScenario(prisma, req.user, req.params.id)) {
    return res.status(403).json({ error: 'ไม่มีสิทธิ์ดู Scenario' });
  }
  let payload;
  try {
    payload = await setEntityNodeDismissal(prisma, {
      userId: req.user.id,
      scenarioId: req.params.id,
      nodeKey: req.body?.nodeKey,
      dismissed: req.body?.dismissed,
    });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message, code: error.code });
    throw error;
  }
  res.locals.suppressScenarioBroadcast = true;
  res.locals.entityChange = {
    scenarioId: req.params.id,
    entityType: 'entity-node-dismissal',
    entityId: payload.nodeKey,
    action: payload.dismissed ? 'hidden' : 'shown',
  };
  req.io.toUser?.(req.user.id).emit('entity-node-dismissals:updated', payload);
  res.json(payload);
});

function encodeHistoryCursor(item) {
  return Buffer.from(JSON.stringify({ occurredAt: item.occurredAt.toISOString(), id: item.id })).toString('base64url');
}

function decodeHistoryCursor(value) {
  if (!value) return null;
  try {
    const parsed = JSON.parse(Buffer.from(String(value), 'base64url').toString('utf8'));
    const occurredAt = new Date(parsed.occurredAt);
    return parsed.id && !Number.isNaN(occurredAt.getTime()) ? { occurredAt, id: String(parsed.id) } : null;
  } catch { return null; }
}

router.get('/:id/entity-history/summary', requireRole('ADMIN', 'FDO', 'COMPUTER', 'COMMANDER'), async (req, res) => {
  if (!await canAccessScenario(prisma, req.user, req.params.id)) return res.status(403).json({ error: 'ไม่มีสิทธิ์ดู Scenario' });
  const rows = await prisma.entityHistoryEvent.groupBy({
    by: ['subjectType', 'subjectId'],
    where: { scenarioId: req.params.id, eventType: { in: ALL_VISIBLE_ENTITY_HISTORY_EVENT_TYPES } },
    _max: { occurredAt: true },
  });
  const summary = { UNIT: {}, FP: {}, TGT: {}, OBSERVER: {} };
  rows.forEach((row) => { if (summary[row.subjectType] && row._max.occurredAt) summary[row.subjectType][row.subjectId] = row._max.occurredAt; });
  res.json(summary);
});

router.get('/:id/entity-history', requireRole('ADMIN', 'FDO', 'COMPUTER', 'COMMANDER'), async (req, res) => {
  if (!await canAccessScenario(prisma, req.user, req.params.id)) return res.status(403).json({ error: 'ไม่มีสิทธิ์ดู Scenario' });
  const subjectType = String(req.query.subjectType || '').toUpperCase();
  const subjectId = String(req.query.subjectId || '');
  if (!ENTITY_HISTORY_TYPES.has(subjectType) || !subjectId) return res.status(400).json({ error: 'subjectType และ subjectId ไม่ถูกต้อง' });
  const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
  const cursor = decodeHistoryCursor(req.query.cursor);
  if (req.query.cursor && !cursor) return res.status(400).json({ error: 'cursor ไม่ถูกต้อง' });
  const rows = await prisma.entityHistoryEvent.findMany({
    where: {
      scenarioId: req.params.id,
      subjectType,
      subjectId,
      eventType: { in: VISIBLE_ENTITY_HISTORY_EVENT_TYPES[subjectType] },
      ...(cursor ? { OR: [{ occurredAt: { lt: cursor.occurredAt } }, { occurredAt: cursor.occurredAt, id: { lt: cursor.id } }] } : {}),
    },
    orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }], take: limit + 1,
    select: { id: true, eventType: true, occurredAt: true, metadata: true },
  });
  const items = rows.slice(0, limit);
  res.json({ items, nextCursor: rows.length > limit ? encodeHistoryCursor(items[items.length - 1]) : null });
});

function nullableNumber(value) {
  if (value === '' || value == null) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function nullableString(value) {
  if (typeof value !== 'string') return value == null ? null : String(value);
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

function normalizeFiringTableIdentity(value) {
  return String(value ?? '')
    .trim()
    .toUpperCase()
    .replace(/^(CHG|CHARGE|บจ\.?)\s*/i, '')
    .replace(/[^0-9A-Zก-๙]/g, '');
}

async function loadRegistrationTransferContext({ scenarioId, correctionId, destinationFiringUnitId }) {
  const destinationId = nullableString(destinationFiringUnitId);
  if (!destinationId) {
    const error = new Error('กรุณาเลือกหน่วยยิงปลายทาง');
    error.code = 'REGISTRATION_TRANSFER_DESTINATION_REQUIRED';
    error.status = 400;
    throw error;
  }

  const sourceCorrection = await prisma.registrationCorrection.findFirst({
    where: { id: correctionId, scenarioId },
  });
  if (!sourceCorrection) {
    const error = new Error('ไม่พบหลักฐาน Precision Registration ต้นทาง');
    error.code = 'REGISTRATION_TRANSFER_SOURCE_NOT_FOUND';
    error.status = 404;
    throw error;
  }
  if (sourceCorrection.transferredFromCorrectionId) {
    const error = new Error('หลักฐานที่ย้ายมาแล้วไม่สามารถใช้เป็นต้นทางย้ายต่อได้');
    error.code = 'REGISTRATION_TRANSFER_SOURCE_INVALID';
    error.status = 409;
    throw error;
  }

  const sourceData = sourceCorrection.data && typeof sourceCorrection.data === 'object'
    ? sourceCorrection.data
    : {};
  const sourceUnitId = nullableString(
    sourceCorrection.firingUnitId
      || sourceData?.firingConditions?.firingUnitId
      || sourceData?.snapshot?.firingConditions?.firingUnitId,
  );
  if (!sourceUnitId) {
    const error = new Error('หลักฐานต้นทางไม่ระบุหน่วยยิง');
    error.code = 'REGISTRATION_TRANSFER_SOURCE_UNIT_NOT_FOUND';
    error.status = 409;
    throw error;
  }

  const [sourceUnit, destinationUnit] = await Promise.all([
    prisma.firingUnit.findFirst({
      where: { id: sourceUnitId, scenarioId },
    }),
    prisma.firingUnit.findFirst({
      where: { id: destinationId, scenarioId },
    }),
  ]);
  if (!sourceUnit) {
    const error = new Error('ไม่พบหน่วยยิงต้นทางใน Scenario นี้');
    error.code = 'REGISTRATION_TRANSFER_SOURCE_UNIT_NOT_FOUND';
    error.status = 409;
    throw error;
  }
  if (!destinationUnit) {
    const error = new Error('ไม่พบหน่วยยิงปลายทางใน Scenario นี้');
    error.code = 'REGISTRATION_TRANSFER_DESTINATION_NOT_FOUND';
    error.status = 404;
    throw error;
  }
  if (String(sourceUnit.id) === String(destinationUnit.id)) {
    const error = new Error('หน่วยยิงปลายทางต้องต่างจากหน่วยต้นทาง');
    error.code = 'REGISTRATION_TRANSFER_SAME_UNIT';
    error.status = 400;
    throw error;
  }

  const weaponType = nullableString(
    sourceCorrection.weaponType
      || sourceData?.firingConditions?.weaponType
      || sourceData?.snapshot?.firingConditions?.weaponType,
  );
  const charge = nullableString(
    sourceCorrection.charge
      || sourceData?.firingConditions?.charge
      || sourceData?.snapshot?.firingConditions?.charge,
  );
  if (!weaponType || !charge) {
    const error = new Error('หลักฐานต้นทางไม่มี Weapon/Charge สำหรับเปิด Table F');
    error.code = 'REGISTRATION_TRANSFER_TABLE_CONTEXT';
    error.status = 409;
    throw error;
  }

  const tableCandidates = await prisma.firingTable.findMany({
    where: { tableType: 'F' },
    select: { id: true, name: true, weaponType: true, charge: true, data: true },
  });
  const table = tableCandidates.find((candidate) => (
    normalizeFiringTableIdentity(candidate.weaponType) === normalizeFiringTableIdentity(weaponType)
      && normalizeFiringTableIdentity(candidate.charge) === normalizeFiringTableIdentity(charge)
  ));
  if (!table || !Array.isArray(table.data)) {
    const error = new Error(`ไม่พบ Table F ของ ${weaponType} / CHG ${normalizeFiringTableIdentity(charge)}`);
    error.code = 'REGISTRATION_TRANSFER_TABLE_NOT_FOUND';
    error.status = 409;
    throw error;
  }

  const preview = buildRegistrationTransferPreview({
    sourceCorrection,
    sourceUnit,
    destinationUnit,
    tableRows: table.data,
  });
  return { sourceCorrection, sourceUnit, destinationUnit, table, preview };
}

function nullableBoolean(value) {
  if (value == null || value === '') return null;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  const normalized = String(value).trim().toLowerCase();
  if (['true', '1', 'yes', 'y', 'on'].includes(normalized)) return true;
  if (['false', '0', 'no', 'n', 'off'].includes(normalized)) return false;
  return null;
}

function jsonReferencesId(value, id) {
  if (!id || value == null) return false;
  try {
    return JSON.stringify(value).includes(String(id));
  } catch {
    return false;
  }
}

function addReference(referencedBy, item) {
  const key = [
    item.type || '',
    item.id || '',
    item.field || '',
    item.missionId || '',
    item.firingPointId || '',
  ].join(':');
  if (referencedBy.some((ref) => [
    ref.type || '',
    ref.id || '',
    ref.field || '',
    ref.missionId || '',
    ref.firingPointId || '',
  ].join(':') === key)) return;
  referencedBy.push(item);
}

async function findMetRecordReferences(scenarioId, recordId) {
  const [
    missions,
    setups,
    records,
    sheets,
  ] = await Promise.all([
    prisma.fireMission.findMany({
      where: { scenarioId },
      select: { id: true, targetNumber: true, cffNumber: true, fireOrder: true, computedData: true },
    }),
    prisma.missionFiringPointSetup.findMany({
      where: { scenarioId },
      select: { id: true, missionId: true, firingPointId: true, computedData: true, computationSnapshot: true, controls: true },
    }),
    prisma.metCorrectionRecord.findMany({
      where: { scenarioId, NOT: { id: recordId } },
      select: { id: true, mode: true, regLabel: true, computeResult: true, computeMeta: true },
    }),
    prisma.firingSheet.findMany({
      where: { mission: { scenarioId } },
      select: { id: true, missionId: true, name: true, fireOrder: true, cellValues: true },
    }),
  ]);

  const referencedBy = [];
  missions.forEach((mission) => {
    if (jsonReferencesId(mission.fireOrder, recordId)) {
      addReference(referencedBy, {
        type: 'fireMission',
        id: mission.id,
        missionId: mission.id,
        field: 'fireOrder',
        label: mission.targetNumber || `CFF #${mission.cffNumber || ''}`.trim(),
      });
    }
    if (jsonReferencesId(mission.computedData, recordId)) {
      addReference(referencedBy, {
        type: 'fireMission',
        id: mission.id,
        missionId: mission.id,
        field: 'computedData',
        label: mission.targetNumber || `CFF #${mission.cffNumber || ''}`.trim(),
      });
    }
  });
  setups.forEach((setup) => {
    ['computedData', 'computationSnapshot', 'controls'].forEach((field) => {
      if (jsonReferencesId(setup[field], recordId)) {
        addReference(referencedBy, {
          type: 'missionFiringPointSetup',
          id: setup.id,
          missionId: setup.missionId,
          firingPointId: setup.firingPointId,
          field,
        });
      }
    });
  });
  records.forEach((record) => {
    if (jsonReferencesId(record.computeMeta, recordId)) {
      addReference(referencedBy, {
        type: 'metRecord',
        id: record.id,
        field: 'computeMeta',
        mode: record.mode,
        label: record.regLabel || record.id,
      });
    }
    if (jsonReferencesId(record.computeResult, recordId)) {
      addReference(referencedBy, {
        type: 'metRecord',
        id: record.id,
        field: 'computeResult',
        mode: record.mode,
        label: record.regLabel || record.id,
      });
    }
  });
  sheets.forEach((sheet) => {
    if (jsonReferencesId(sheet.fireOrder, recordId)) {
      addReference(referencedBy, {
        type: 'firingSheet',
        id: sheet.id,
        missionId: sheet.missionId,
        field: 'fireOrder',
        label: sheet.name || sheet.id,
      });
    }
    if (jsonReferencesId(sheet.cellValues, recordId)) {
      addReference(referencedBy, {
        type: 'firingSheet',
        id: sheet.id,
        missionId: sheet.missionId,
        field: 'cellValues',
        label: sheet.name || sheet.id,
      });
    }
  });
  return referencedBy;
}

function normalizeSafetyBlockExecution(execution) {
  if (!execution) return null;
  return {
    id: execution.id,
    scenarioId: execution.scenarioId,
    firingPointId: execution.firingPointId,
    gunId: execution.gunId,
    charge: execution.charge,
    weaponType: execution.weaponType,
    curve: execution.curve,
    signature: execution.signature,
    rows: execution.rows,
    diagramDfPoints: execution.diagramDfPoints,
    safetyTBlocks: execution.safetyTBlocks,
    executedAt: execution.executedAt,
    updatedAt: execution.updatedAt,
  };
}

function sanitizeSafetyConfig(config) {
  if (!config || typeof config !== 'object' || Array.isArray(config)) return config;
  const {
    traverseLimits,
    safetyBlockExecutionsByPointCharge,
    safetyBlockExecutions,
    ...rest
  } = config;
  return rest;
}

router.get('/', async (req, res) => {
  if (req.user?.role === 'OBSERVER') {
    const mapping = await getActiveObserverMappingForUser(prisma, req.user.id);
    if (!mapping || !mapping.active) return res.json([]);
    const scenario = await findObserverScenario(prisma, mapping);
    return res.json(scenario ? [scenario] : []);
  }
  if (req.user?.role === 'XO') {
    const mapping = await prisma.xoUserMapping.findUnique({
      where: { userId: req.user.id },
      select: { scenarioId: true, active: true },
    });
    if (!mapping?.active) return res.json([]);
    const scenario = await prisma.scenario.findUnique({
      where: { id: mapping.scenarioId },
      include: { positions: true, _count: { select: { missions: true } } },
    });
    return res.json(scenario ? [scenario] : []);
  }
  const scenarios = await prisma.scenario.findMany({
    orderBy: { createdAt: 'desc' },
    include: { positions: true, _count: { select: { missions: true } } },
  });
  res.json(scenarios);
});

router.post('/', requireRole('ADMIN', 'FDO', 'COMPUTER'), async (req, res) => {
  const { name, llhcEasting, llhcNorthing, azimuthOfLay, gunAltitude, targetPrefix } = req.body;
  let parsedLlhcEasting;
  let parsedLlhcNorthing;
  try {
    parsedLlhcEasting = parseManualGridCoordinate(llhcEasting);
    parsedLlhcNorthing = parseManualGridCoordinate(llhcNorthing);
  } catch (error) {
    if (respondGridCoordinateError(res, error)) return;
    throw error;
  }
  const scenario = await prisma.scenario.create({
    data: { name, llhcEasting: parsedLlhcEasting, llhcNorthing: parsedLlhcNorthing, azimuthOfLay, gunAltitude, targetPrefix: targetPrefix || 'AA' },
  });
  res.status(201).json(scenario);
});

router.post('/:id/targets/clear', requireRole('ADMIN'), async (req, res) => {
  const scenarioId = String(req.params.id || '');
  const scenario = await prisma.scenario.findUnique({
    where: { id: scenarioId },
    select: { id: true, name: true },
  });
  if (!scenario) return res.status(404).json({ error: 'Scenario not found' });

  const confirmation = String(req.body?.confirmation || '').trim();
  if (!confirmation || confirmation !== String(scenario.name || '').trim()) {
    return res.status(400).json({
      error: 'พิมพ์ชื่อ Scenario ให้ตรงกันก่อนเคลียเป้าหมาย',
      code: 'TARGET_CLEAR_CONFIRMATION_REQUIRED',
    });
  }

  try {
    const result = await runSerializableTransactionWithRetry(prisma, async (tx) => {
      const [missions, targetPositions, metRecords, workspaces] = await Promise.all([
        tx.fireMission.findMany({
          where: { scenarioId },
          include: {
            firingSheets: true,
            firingPointSetups: true,
            fireOrderExecutions: true,
            rounds: { include: { gunEvidenceDispatches: true } },
            fireEvents: true,
          },
          orderBy: { createdAt: 'asc' },
        }),
        tx.position.findMany({
          where: { scenarioId, type: { in: TARGET_POSITION_TYPES } },
          select: { id: true, targetNumber: true, label: true },
        }),
        tx.metCorrectionRecord.findMany({ where: { scenarioId } }),
        tx.fdcWorkspaceState.findMany({ where: { scenarioId } }),
      ]);

      const missionIds = missions.map((mission) => String(mission.id));
      const targetPositionIds = targetPositions.map((position) => String(position.id));
      const missionIdSet = new Set(missionIds);
      const missionById = new Map(missions.map((mission) => [String(mission.id), mission]));
      const registrationCorrections = missionIds.length
        ? await tx.registrationCorrection.findMany({
          where: { scenarioId, sourceMissionId: { in: missionIds } },
        })
        : [];

      for (const correction of registrationCorrections) {
        const sourceMission = missionById.get(String(correction.sourceMissionId || '')) || null;
        await tx.registrationCorrection.update({
          where: { id: correction.id },
          data: {
            sourceSnapshot: correction.sourceSnapshot
              || buildRegistrationSourceSnapshot(correction, sourceMission),
            sourceMissionId: null,
          },
        });
      }

      const metCleanup = classifyTargetOwnedMetRecords(metRecords, missionIdSet);
      if (metCleanup.deleteIds.length) {
        await tx.metCorrectionRecord.deleteMany({
          where: { id: { in: metCleanup.deleteIds } },
        });
      }

      let workspaceStateCount = 0;
      for (const workspace of workspaces) {
        const nextState = sanitizeWorkspaceStateForTargetClear(workspace.state);
        if (JSON.stringify(nextState) === JSON.stringify(workspace.state || {})) continue;
        await tx.fdcWorkspaceState.update({
          where: { id: workspace.id },
          data: { state: nextState, revision: { increment: 1 } },
        });
        workspaceStateCount += 1;
      }

      const dismissedNodeKeys = [
        ...missionIds.map((id) => `tgt:${id}`),
        ...targetPositionIds.map((id) => `tgt:position:${id}`),
      ];
      const dismissed = dismissedNodeKeys.length
        ? await tx.entityNodeDismissal.deleteMany({
          where: { scenarioId, nodeKey: { in: dismissedNodeKeys } },
        })
        : { count: 0 };

      const deletedFiringPlans = await tx.firingPlan.deleteMany({ where: { scenarioId } });
      const deletedPositions = await tx.position.deleteMany({
        where: { scenarioId, type: { in: TARGET_POSITION_TYPES } },
      });
      const deletedMissions = await tx.fireMission.deleteMany({
        where: { scenarioId },
      });
      await tx.scenario.update({
        where: { id: scenarioId },
        data: { cffCounter: 0, missionCounter: 1000 },
      });

      const summary = {
        missions: deletedMissions.count,
        targetPositions: deletedPositions.count,
        registrationCorrectionsDetached: registrationCorrections.length,
        metCorrectionRecords: metCleanup.deleteIds.length,
        workspaceStates: workspaceStateCount,
        entityNodeDismissals: dismissed.count,
        firingPlans: deletedFiringPlans.count,
      };
      await tx.auditLog.create({
        data: {
          userId: req.user?.id || null,
          sessionId: req.user?.sessionId || null,
          action: 'SCENARIO_TARGETS_CLEARED',
          entityType: 'Scenario',
          entityId: scenarioId,
          scenarioId,
          metadata: {
            summary,
            preservedRegistrationCorrectionIds: registrationCorrections.map((item) => item.id),
            retainedMetCorrectionRecordIds: metCleanup.retainedIds,
            warnings: metCleanup.warnings,
          },
          ip: requestIp(req),
          userAgent: requestUserAgent(req),
        },
      });

      return {
        summary,
        deletedMissionIds: missionIds,
        deletedTargetPositionIds: targetPositionIds,
        deletedMetRecordIds: metCleanup.deleteIds,
        preservedRegistrationCorrectionIds: registrationCorrections.map((item) => item.id),
        warnings: metCleanup.warnings,
      };
    });

    const payload = { ok: true, scenarioId, ...result };
    req.io.to(scenarioId).emit('targets:cleared', payload);
    req.io.to(scenarioId).emit('chart:update', {
      scenarioId,
      action: 'targets_cleared',
      deletedMissionIds: result.deletedMissionIds,
      deletedTargetPositionIds: result.deletedTargetPositionIds,
    });
    result.deletedMetRecordIds.forEach((id) => {
      req.io.to(scenarioId).emit('met:record:deleted', { id, scenarioId });
    });
    result.deletedMissionIds.forEach((missionId) => {
      req.io.to(scenarioId).emit('gunline:commands:updated', {
        scenarioId,
        missionId,
        commands: [],
      });
    });
    return res.json(payload);
  } catch (error) {
    console.error('scenario targets clear failed', error);
    return res.status(500).json({
      error: 'เคลียเป้าหมายไม่สำเร็จ ข้อมูลเดิมยังไม่ถูกเปลี่ยนแปลง',
      code: 'TARGET_CLEAR_FAILED',
    });
  }
});

router.get('/:id', async (req, res) => {
  const access = await ensureObserverScenarioAccess(prisma, req, res, req.params.id);
  if (!access.allowed) return;
  if (access.mapping) {
    const scenario = await findObserverScenario(prisma, access.mapping);
    if (!scenario) return res.status(404).json({ error: 'Scenario not found' });
    return res.json(scenario);
  }
  await ensureLegacyFiringPoints(prisma, req.params.id);
  const includeMissions = String(req.query.includeMissions || '').toLowerCase() !== 'false';
  const scenario = await prisma.scenario.findUnique({
    where: { id: req.params.id },
    include: {
      positions: true,
      firingUnits: {
        include: { activeFiringPoint: true },
        orderBy: { createdAt: 'asc' },
      },
      firingPoints: {
        include: { firingUnit: true },
        orderBy: FIRING_POINT_ORDER_BY,
      },
      fireStations: {
        include: FIRE_STATION_OWNER_INCLUDE,
        orderBy: { createdAt: 'asc' },
      },
      fdcHierarchyEdges: {
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      },
      observers: { orderBy: OBSERVER_ORDER_BY },
      registrationCorrections: {
        orderBy: { createdAt: 'desc' },
        select: REGISTRATION_CORRECTION_CLIENT_SELECT,
      },
      safetyBlockExecutions: { orderBy: { updatedAt: 'desc' } },
      missionFiringPointSetups: { orderBy: { updatedAt: 'desc' } },
      ...(includeMissions ? { missions: { orderBy: { createdAt: 'asc' } } } : {}),
    },
  });
  if (!scenario) return res.status(404).json({ error: 'Scenario not found' });
  res.set('Cache-Control', 'private, no-cache');
  const hydrated = hydrateScenarioFiringUnitLocations(scenario);
  res.json({
    ...hydrated,
    fireStations: (hydrated.fireStations || []).map(serializeFireStation),
  });
});

router.put('/:id', requireRole('ADMIN', 'FDO', 'COMPUTER', 'XO'), async (req, res) => {
  if (req.user?.role === 'XO') {
    const allowed = await canAccessScenario(prisma, req.user, req.params.id);
    if (!allowed) return res.status(403).json({ error: 'XO cannot access this scenario' });
    const requestedFields = Object.keys(req.body || {}).filter((field) => req.body[field] !== undefined);
    if (requestedFields.some((field) => field !== 'safetyConfig')) {
      return res.status(403).json({ error: 'XO แก้ไขได้เฉพาะ Safety config จาก Hip Shoot' });
    }
  }
  const data = {};
  const fields = ['name', 'llhcEasting', 'llhcNorthing', 'azimuthOfLay', 'gunAltitude', 'targetPrefix', 'sop', 'safetyConfig'];
  fields.forEach(f => { if (req.body[f] !== undefined) data[f] = req.body[f]; });
  try {
    if (data.llhcEasting !== undefined) data.llhcEasting = parseManualGridCoordinate(data.llhcEasting);
    if (data.llhcNorthing !== undefined) data.llhcNorthing = parseManualGridCoordinate(data.llhcNorthing);
  } catch (error) {
    if (respondGridCoordinateError(res, error)) return;
    throw error;
  }
  if (data.safetyConfig !== undefined) data.safetyConfig = sanitizeSafetyConfig(data.safetyConfig);
  const scenario = await prisma.scenario.update({ where: { id: req.params.id }, data });
  res.json(scenario);
});

router.get('/:id/safety-block-executions', async (req, res) => {
  const access = await ensureObserverScenarioAccess(prisma, req, res, req.params.id);
  if (!access.allowed) return;
  const where = {
    scenarioId: req.params.id,
    ...(req.query.firingPointId ? { firingPointId: String(req.query.firingPointId) } : {}),
    ...(req.query.charge ? { charge: String(req.query.charge) } : {}),
  };
  const executions = await prisma.safetyBlockExecution.findMany({
    where,
    orderBy: { updatedAt: 'desc' },
  });
  res.json(executions.map(normalizeSafetyBlockExecution));
});

router.get('/:id/mission-firing-point-setups', async (req, res) => {
  const access = await ensureObserverScenarioAccess(prisma, req, res, req.params.id);
  if (!access.allowed) return;
  const setups = await prisma.missionFiringPointSetup.findMany({
    where: { scenarioId: req.params.id },
    orderBy: { updatedAt: 'desc' },
  });
  res.json(setups);
});

router.put('/:id/safety-block-executions', requireRole('ADMIN', 'FDO', 'COMPUTER', 'XO'), async (req, res) => {
  try {
    const {
      firingPointId,
      charge,
      gunId,
      weaponType,
      curve,
      signature,
      rows,
      diagramDfPoints,
      safetyTBlocks,
      executedAt,
    } = req.body;

    if (!firingPointId || !charge || !signature || !Array.isArray(rows)) {
      return res.status(400).json({ error: 'Safety Block execution payload ไม่ครบ' });
    }

    const firingPoint = await prisma.firingPoint.findUnique({
      where: { id: String(firingPointId) },
      select: { scenarioId: true, firingUnitId: true },
    });
    if (!firingPoint || firingPoint.scenarioId !== req.params.id) {
      return res.status(404).json({ error: 'Firing Point ไม่อยู่ใน scenario นี้' });
    }
    const executionUnitId = String(gunId || firingPoint.firingUnitId || '');
    const executionUnit = executionUnitId
      ? await prisma.firingUnit.findUnique({
          where: { id: executionUnitId },
          select: { id: true, scenarioId: true },
        })
      : null;
    if (!executionUnit || String(executionUnit.scenarioId) !== String(req.params.id)) {
      return res.status(400).json({ error: 'หน่วยยิงไม่อยู่ใน scenario นี้' });
    }
    if (req.user?.role === 'XO') {
      const mapping = await prisma.xoUserMapping.findFirst({
        where: {
          userId: req.user.id,
          scenarioId: req.params.id,
          firingUnitId: executionUnit.id,
          active: true,
        },
        select: { id: true },
      });
      if (!mapping) return res.status(403).json({ error: 'XO จัดการ Safety ได้เฉพาะหน่วยยิงที่กำหนด' });
    }

    const execution = await prisma.safetyBlockExecution.upsert({
      where: {
        scenarioId_firingPointId_charge: {
          scenarioId: req.params.id,
          firingPointId: String(firingPointId),
          charge: String(charge),
        },
      },
      create: {
        scenarioId: req.params.id,
        firingPointId: String(firingPointId),
        charge: String(charge),
        gunId: executionUnit.id,
        weaponType: nullableString(weaponType),
        curve: nullableString(curve),
        signature: String(signature),
        rows,
        diagramDfPoints: Array.isArray(diagramDfPoints) ? diagramDfPoints : [],
        safetyTBlocks: safetyTBlocks && typeof safetyTBlocks === 'object' ? safetyTBlocks : null,
        ...(executedAt ? { executedAt: new Date(executedAt) } : {}),
      },
      update: {
        gunId: executionUnit.id,
        weaponType: nullableString(weaponType),
        curve: nullableString(curve),
        signature: String(signature),
        rows,
        diagramDfPoints: Array.isArray(diagramDfPoints) ? diagramDfPoints : [],
        safetyTBlocks: safetyTBlocks && typeof safetyTBlocks === 'object' ? safetyTBlocks : null,
        executedAt: executedAt ? new Date(executedAt) : new Date(),
      },
    });

    req.io.to(req.params.id).emit('chart:update', { action: 'safety_block_execution_updated', execution: normalizeSafetyBlockExecution(execution) });
    res.json(normalizeSafetyBlockExecution(execution));
  } catch (error) {
    console.error('safety block execution save failed', error);
    res.status(400).json({ error: 'บันทึก Safety Block execution ไม่ได้' });
  }
});

router.delete('/:id/safety-block-executions', requireRole('ADMIN', 'FDO', 'COMPUTER'), async (req, res) => {
  const where = {
    scenarioId: req.params.id,
    ...(req.query.firingPointId ? { firingPointId: String(req.query.firingPointId) } : {}),
    ...(req.query.charge ? { charge: String(req.query.charge) } : {}),
  };
  await prisma.safetyBlockExecution.deleteMany({ where });
  req.io.to(req.params.id).emit('chart:update', { action: 'safety_block_execution_deleted' });
  res.json({ ok: true });
});

// Position management
router.post('/:id/positions', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  try {
    const {
      type,
      easting,
      northing,
      altitude,
      label,
      targetNumber,
      fuze,
      charge,
      highAngle,
      visible,
    } = req.body;
    const parsedEasting = parseManualGridCoordinate(easting, { required: true, allowComputedDecimal: true });
    const parsedNorthing = parseManualGridCoordinate(northing, { required: true, allowComputedDecimal: true });
    const parsedAltitude = nullableNumber(altitude) ?? 0;

    if (!type || parsedEasting == null || parsedNorthing == null) {
      return res.status(400).json({ error: 'ข้อมูลเป้าหมายไม่ครบหรือรูปแบบไม่ถูกต้อง' });
    }

    const position = await prisma.position.create({
      data: {
        scenarioId: req.params.id,
        type,
        easting: parsedEasting,
        northing: parsedNorthing,
        altitude: parsedAltitude,
        label: typeof label === 'string' ? label.trim() : '',
        targetNumber: nullableString(targetNumber),
        fuze: nullableString(fuze),
        charge: nullableString(charge),
        highAngle: highAngle == null ? null : Boolean(highAngle),
        visible: nullableBoolean(visible) ?? true,
      },
    });
    req.io.to(req.params.id).emit('chart:update', { action: 'position_added', position });
    res.status(201).json(position);
  } catch (error) {
    if (respondGridCoordinateError(res, error)) return;
    console.error('position create failed', error);
    res.status(400).json({ error: 'บันทึกเป้าหมายไม่ได้' });
  }
});

router.put('/:scenarioId/positions/:posId', requireRole('ADMIN', 'FDO', 'COMPUTER', 'COMMANDER', 'HCO'), async (req, res) => {
  try {
    const existing = await prisma.position.findUnique({
      where: { id: req.params.posId },
      select: { id: true, scenarioId: true },
    });
    if (!existing || String(existing.scenarioId) !== String(req.params.scenarioId)) {
      return res.status(404).json({ error: 'ไม่พบเป้าหมายใน Scenario นี้' });
    }
    const allowed = await canAccessScenario(prisma, req.user, existing.scenarioId);
    if (!allowed) return res.status(403).json({ error: 'Cannot access this scenario' });
    const {
      type,
      easting,
      northing,
      altitude,
      label,
      targetNumber,
      fuze,
      charge,
      highAngle,
      visible,
    } = req.body;
    const parsedEasting = parseManualGridCoordinate(easting, { required: true, allowComputedDecimal: true });
    const parsedNorthing = parseManualGridCoordinate(northing, { required: true, allowComputedDecimal: true });
    const parsedAltitude = nullableNumber(altitude) ?? 0;

    if (!type || parsedEasting == null || parsedNorthing == null) {
      return res.status(400).json({ error: 'ข้อมูลเป้าหมายไม่ครบหรือรูปแบบไม่ถูกต้อง' });
    }

    const data = {
      type,
      easting: parsedEasting,
      northing: parsedNorthing,
      altitude: parsedAltitude,
      label: typeof label === 'string' ? label.trim() : '',
      targetNumber: nullableString(targetNumber),
      fuze: nullableString(fuze),
      charge: nullableString(charge),
      highAngle: highAngle == null ? null : Boolean(highAngle),
    };
    if (visible !== undefined) data.visible = nullableBoolean(visible) ?? true;

    const position = await prisma.position.update({
      where: { id: req.params.posId },
      data,
    });
    req.io.to(req.params.scenarioId).emit('chart:update', { action: 'position_updated', position });
    res.json(position);
  } catch (error) {
    if (respondGridCoordinateError(res, error)) return;
    console.error('position update failed', error);
    res.status(400).json({ error: 'บันทึกเป้าหมายไม่ได้' });
  }
});

router.delete('/:scenarioId/positions/:posId', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  const linkedPlanCount = await prisma.firingPlanEngagement.count({ where: { positionId: req.params.posId } });
  if (linkedPlanCount > 0) {
    return res.status(409).json({
      error: `ลบเป้าหมายไม่ได้: ถูกใช้ในแผนการยิง ${linkedPlanCount} รายการ`,
      code: 'FIRING_PLAN_TARGET_IN_USE',
      firingPlanEngagementCount: linkedPlanCount,
    });
  }
  await prisma.position.delete({ where: { id: req.params.posId } });
  req.io.to(req.params.scenarioId).emit('chart:update', { action: 'position_deleted', positionId: req.params.posId });
  res.json({ ok: true });
});

// Registration correction records are scenario-level chart corrections with mission audit trail.
router.get('/:id/registration-corrections', async (req, res) => {
  const access = await ensureObserverScenarioAccess(prisma, req, res, req.params.id);
  if (!access.allowed) return;
  const corrections = await prisma.registrationCorrection.findMany({
    where: { scenarioId: req.params.id },
    orderBy: { createdAt: 'desc' },
    select: REGISTRATION_CORRECTION_CLIENT_SELECT,
  });
  res.json(corrections);
});

router.post('/:id/registration-corrections', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  try {
    const {
      sourceMissionId,
      firingUnitId,
      weaponType,
      charge,
      curve,
      projectile,
      fuze,
      data,
    } = req.body;

    if (!sourceMissionId || !data || typeof data !== 'object') {
      return res.status(400).json({ error: 'registration correction payload ไม่ครบ' });
    }

    const mission = await prisma.fireMission.findUnique({
      where: { id: sourceMissionId },
      select: { scenarioId: true },
    });
    if (!mission || mission.scenarioId !== req.params.id) {
      return res.status(404).json({ error: 'Source CFF ไม่อยู่ใน scenario นี้' });
    }

    const normalizedFiringUnitId = nullableString(firingUnitId);
    let existing = await prisma.registrationCorrection.findFirst({
      where: {
        scenarioId: req.params.id,
        sourceMissionId,
        transferredFromCorrectionId: null,
        firingUnitId: normalizedFiringUnitId,
      },
      orderBy: { createdAt: 'desc' },
    });
    // Preserve legacy original corrections that predate firingUnitId without ever
    // selecting a transferred destination record as the write target.
    if (!existing && normalizedFiringUnitId) {
      existing = await prisma.registrationCorrection.findFirst({
        where: {
          scenarioId: req.params.id,
          sourceMissionId,
          transferredFromCorrectionId: null,
          firingUnitId: null,
        },
        orderBy: { createdAt: 'desc' },
      });
    }

    const correctionPayload = {
      firingUnitId: normalizedFiringUnitId,
      weaponType: nullableString(weaponType),
      charge: nullableString(charge),
      curve: nullableString(curve),
      projectile: nullableString(projectile),
      fuze: nullableString(fuze),
      data,
    };

    const correction = existing
      ? await prisma.registrationCorrection.update({
        where: { id: existing.id },
        data: correctionPayload,
      })
      : await prisma.registrationCorrection.create({
        data: {
          scenarioId: req.params.id,
          sourceMissionId,
          ...correctionPayload,
        },
    });

    req.io.to(req.params.id).emit('chart:update', { action: existing ? 'registration_correction_updated' : 'registration_correction_added', correction });
    res.status(existing ? 200 : 201).json(correction);
  } catch (error) {
    console.error('registration correction create failed', error);
    res.status(400).json({ error: 'บันทึกตัวแก้เข้า Chart ไม่ได้' });
  }
});

router.post(
  '/:id/registration-corrections/:correctionId/transfer-preview',
  requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'),
  async (req, res) => {
    try {
      if (!await canAccessScenario(prisma, req.user, req.params.id)) {
        return res.status(403).json({ error: 'ไม่มีสิทธิ์เข้าถึง Scenario นี้' });
      }
      const context = await loadRegistrationTransferContext({
        scenarioId: req.params.id,
        correctionId: req.params.correctionId,
        destinationFiringUnitId: req.body?.destinationFiringUnitId,
      });
      return res.json({
        ...context.preview,
        table: {
          id: context.table.id,
          name: context.table.name,
          weaponType: context.table.weaponType,
          charge: context.table.charge,
        },
      });
    } catch (error) {
      console.error('registration correction transfer preview failed', error);
      return res.status(error.status || 400).json({
        error: error.message || 'คำนวณการถ่ายทอดตัวแก้ไม่ได้',
        code: error.code || 'REGISTRATION_TRANSFER_PREVIEW_FAILED',
      });
    }
  },
);

router.post(
  '/:id/registration-corrections/:correctionId/transfer',
  requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'),
  async (req, res) => {
    try {
      if (!await canAccessScenario(prisma, req.user, req.params.id)) {
        return res.status(403).json({ error: 'ไม่มีสิทธิ์เข้าถึง Scenario นี้' });
      }
      const context = await loadRegistrationTransferContext({
        scenarioId: req.params.id,
        correctionId: req.params.correctionId,
        destinationFiringUnitId: req.body?.destinationFiringUnitId,
      });
      const transferredAt = new Date().toISOString();
      const data = buildTransferredCorrectionData({
        sourceCorrection: context.sourceCorrection,
        destinationUnit: context.destinationUnit,
        preview: context.preview,
        transferredAt,
      });
      const correctionPayload = {
        scenarioId: req.params.id,
        sourceMissionId: context.sourceCorrection.sourceMissionId,
        sourceSnapshot: context.sourceCorrection.sourceSnapshot,
        firingUnitId: context.destinationUnit.id,
        transferredFromCorrectionId: context.sourceCorrection.id,
        weaponType: context.sourceCorrection.weaponType,
        charge: context.sourceCorrection.charge,
        curve: context.sourceCorrection.curve,
        projectile: context.sourceCorrection.projectile,
        fuze: context.sourceCorrection.fuze,
        data,
      };
      const uniqueWhere = {
        transferredFromCorrectionId_firingUnitId: {
          transferredFromCorrectionId: context.sourceCorrection.id,
          firingUnitId: context.destinationUnit.id,
        },
      };
      const existing = await prisma.registrationCorrection.findUnique({ where: uniqueWhere });
      const correction = await prisma.registrationCorrection.upsert({
        where: uniqueWhere,
        create: correctionPayload,
        update: {
          sourceMissionId: correctionPayload.sourceMissionId,
          sourceSnapshot: correctionPayload.sourceSnapshot,
          weaponType: correctionPayload.weaponType,
          charge: correctionPayload.charge,
          curve: correctionPayload.curve,
          projectile: correctionPayload.projectile,
          fuze: correctionPayload.fuze,
          data: correctionPayload.data,
        },
        select: REGISTRATION_CORRECTION_CLIENT_SELECT,
      });

      req.io.to(req.params.id).emit('chart:update', {
        action: existing ? 'registration_correction_transfer_updated' : 'registration_correction_transfer_added',
        correction,
      });
      return res.status(existing ? 200 : 201).json({ correction, preview: context.preview });
    } catch (error) {
      console.error('registration correction transfer failed', error);
      return res.status(error.status || 400).json({
        error: error.message || 'ถ่ายทอดตัวแก้ไปหน่วยยิงอื่นไม่ได้',
        code: error.code || 'REGISTRATION_TRANSFER_FAILED',
      });
    }
  },
);

router.delete('/:scenarioId/registration-corrections/:correctionId', requireRole('ADMIN', 'FDO', 'COMPUTER'), async (req, res) => {
  const existing = await prisma.registrationCorrection.findUnique({
    where: { id: req.params.correctionId },
    select: { scenarioId: true },
  });
  if (!existing || existing.scenarioId !== req.params.scenarioId) {
    return res.status(404).json({ error: 'ไม่พบตัวแก้ใน scenario นี้' });
  }

  await prisma.registrationCorrection.delete({ where: { id: req.params.correctionId } });
  req.io.to(req.params.scenarioId).emit('chart:update', {
    action: 'registration_correction_deleted',
    correctionId: req.params.correctionId,
  });
  res.json({ ok: true });
});

// Met message
router.post('/:id/met', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  const { metData } = req.body;
  const met = await prisma.metMessage.create({
    data: { scenarioId: req.params.id, metData },
  });
  req.io.to(req.params.id).emit('met:updated', met);
  res.status(201).json(met);
});

router.put('/:scenarioId/met/:metId', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  const { metData } = req.body;
  const existing = await prisma.metMessage.findUnique({
    where: { id: req.params.metId },
    select: { scenarioId: true },
  });
  if (!existing || existing.scenarioId !== req.params.scenarioId) {
    return res.status(404).json({ error: 'ไม่พบ Met Message ใน scenario นี้' });
  }

  const met = await prisma.metMessage.update({
    where: { id: req.params.metId },
    data: { metData },
  });
  req.io.to(req.params.scenarioId).emit('met:updated', met);
  res.json(met);
});

router.delete('/:scenarioId/met/:metId', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  const existing = await prisma.metMessage.findUnique({
    where: { id: req.params.metId },
    select: { scenarioId: true },
  });
  if (!existing || existing.scenarioId !== req.params.scenarioId) {
    return res.status(404).json({ error: 'ไม่พบ Met Message ใน scenario นี้' });
  }

  await prisma.metMessage.delete({ where: { id: req.params.metId } });
  req.io.to(req.params.scenarioId).emit('met:updated', { id: req.params.metId, deleted: true });
  res.json({ ok: true });
});

router.get('/:id/met', async (req, res) => {
  const access = await ensureObserverScenarioAccess(prisma, req, res, req.params.id);
  if (!access.allowed) return;
  const mets = await prisma.metMessage.findMany({
    where: { scenarioId: req.params.id },
    orderBy: { validAt: 'desc' },
    take: 10,
  });
  res.json(mets);
});

// Met correction records
router.get('/:id/met-records', async (req, res) => {
  try {
    const access = await ensureObserverScenarioAccess(prisma, req, res, req.params.id);
    if (!access.allowed) return;
    const records = await prisma.metCorrectionRecord.findMany({
      where: { scenarioId: req.params.id },
      orderBy: { savedAt: 'desc' },
    });
    res.json(records);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/:id/met-records', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  try {
    const { mode, metDtg, regLabel, batteryName, avgMvv, computeResult, computeMeta } = req.body;
    const shouldUpsertByLabel = String(mode || '').startsWith('special-');
    const existing = shouldUpsertByLabel && regLabel
      ? await prisma.metCorrectionRecord.findFirst({
          where: { scenarioId: req.params.id, regLabel },
        })
      : null;
    let record;
    if (existing) {
      record = await prisma.metCorrectionRecord.update({
        where: { id: existing.id },
        data: {
          mode,
          metDtg: metDtg ?? null,
          batteryName: batteryName ?? null,
          avgMvv: avgMvv != null ? Number(avgMvv) : null,
          computeResult,
          computeMeta,
        },
      });
    } else {
      record = await prisma.metCorrectionRecord.create({
        data: {
          scenarioId: req.params.id,
          mode,
          metDtg: metDtg ?? null,
          regLabel: regLabel ?? null,
          batteryName: batteryName ?? null,
          avgMvv: avgMvv != null ? Number(avgMvv) : null,
          computeResult,
          computeMeta,
        },
      });
    }
    req.io.to(req.params.id).emit('met:record:saved', record);
    res.status(201).json(record);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:scenarioId/met-records/:recordId', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  try {
    const existing = await prisma.metCorrectionRecord.findUnique({
      where: { id: req.params.recordId },
      select: { scenarioId: true },
    });
    if (!existing || existing.scenarioId !== req.params.scenarioId) {
      return res.status(404).json({ error: 'ไม่พบ record' });
    }
    const { mode, metDtg, regLabel, batteryName, avgMvv, computeResult, computeMeta } = req.body;
    const record = await prisma.metCorrectionRecord.update({
      where: { id: req.params.recordId },
      data: {
        mode,
        metDtg: metDtg ?? null,
        regLabel: regLabel ?? null,
        batteryName: batteryName ?? null,
        avgMvv: avgMvv != null ? Number(avgMvv) : null,
        computeResult,
        computeMeta,
      },
    });
    req.io.to(req.params.scenarioId).emit('met:record:updated', record);
    res.json(record);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:scenarioId/met-records/:recordId', requireRole('ADMIN', 'FDO', 'COMPUTER', 'HCO'), async (req, res) => {
  try {
    const existing = await prisma.metCorrectionRecord.findUnique({
      where: { id: req.params.recordId },
      select: { id: true, scenarioId: true },
    });
    if (!existing || existing.scenarioId !== req.params.scenarioId) {
      return res.status(404).json({ error: 'ไม่พบ Met Record ใน scenario นี้' });
    }

    const referencedBy = await findMetRecordReferences(req.params.scenarioId, req.params.recordId);
    if (referencedBy.length > 0) {
      return res.status(409).json({
        error: 'ลบ Met Record ไม่ได้: record นี้ยังถูกใช้งานอยู่',
        code: 'MET_RECORD_IN_USE',
        referencedBy,
      });
    }

    await prisma.metCorrectionRecord.delete({ where: { id: req.params.recordId } });
    req.io.to(req.params.scenarioId).emit('met:record:deleted', { id: req.params.recordId });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
