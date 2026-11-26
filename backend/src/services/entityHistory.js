const crypto = require('crypto');

const SUBJECT_TYPES = new Set(['UNIT', 'FP', 'TGT', 'OBSERVER']);
const VISIBLE_ENTITY_HISTORY_EVENT_TYPES = Object.freeze({
  UNIT: ['UNIT_FP_ENTERED'],
  FP: ['FP_UNIT_ENTERED'],
  TGT: ['TARGET_FIRE_ORDER_ISSUED'],
  OBSERVER: ['OBSERVER_CFF_SENT'],
});
const ALL_VISIBLE_ENTITY_HISTORY_EVENT_TYPES = Object.freeze(
  [...new Set(Object.values(VISIBLE_ENTITY_HISTORY_EVENT_TYPES).flat())],
);

function compactEntity(entity, fallbackLabel = '') {
  if (!entity) return null;
  return {
    id: String(entity.id || ''),
    label: entity.shortName || entity.unitName || entity.name || entity.callSign || entity.targetNumber || fallbackLabel || String(entity.id || ''),
  };
}

function observerIdFromCff(cff = {}) {
  return String(cff?.observer?.id || cff?.observerId || '');
}

function eventKey(prefix) {
  return `${prefix}:${crypto.randomUUID()}`;
}

async function recordEntityHistory(tx, data) {
  if (!SUBJECT_TYPES.has(data.subjectType) || !data.subjectId || !data.scenarioId) return null;
  // Lightweight route-test clients may not expose newly generated Prisma delegates.
  if (!tx?.entityHistoryEvent?.create) return null;
  return tx.entityHistoryEvent.create({
    data: {
      scenarioId: String(data.scenarioId),
      subjectType: data.subjectType,
      subjectId: String(data.subjectId),
      eventType: data.eventType,
      occurredAt: data.occurredAt || new Date(),
      sourceKey: data.sourceKey || eventKey(`${data.eventType}:${data.subjectId}`),
      metadata: data.metadata || undefined,
    },
  });
}

async function recordActiveFiringPointChange(tx, { scenarioId, unit, fromPoint, toPoint, sourceKey }) {
  const fromId = String(fromPoint?.id || '');
  const toId = String(toPoint?.id || '');
  if (!unit?.id || fromId === toId) return;
  const metadata = { unit: compactEntity(unit), fromFp: compactEntity(fromPoint), toFp: compactEntity(toPoint) };
  const base = sourceKey || eventKey(`active-fp:${unit.id}`);
  await recordEntityHistory(tx, { scenarioId, subjectType: 'UNIT', subjectId: unit.id, eventType: toPoint?.id ? 'UNIT_FP_ENTERED' : 'UNIT_FP_LEFT', sourceKey: `${base}:unit`, metadata });
  if (fromPoint?.id) await recordEntityHistory(tx, { scenarioId, subjectType: 'FP', subjectId: fromPoint.id, eventType: 'FP_UNIT_LEFT', sourceKey: `${base}:left`, metadata });
  if (toPoint?.id) await recordEntityHistory(tx, { scenarioId, subjectType: 'FP', subjectId: toPoint.id, eventType: 'FP_UNIT_ENTERED', sourceKey: `${base}:entered`, metadata });
}

module.exports = {
  ALL_VISIBLE_ENTITY_HISTORY_EVENT_TYPES,
  VISIBLE_ENTITY_HISTORY_EVENT_TYPES,
  compactEntity,
  observerIdFromCff,
  recordEntityHistory,
  recordActiveFiringPointChange,
};
