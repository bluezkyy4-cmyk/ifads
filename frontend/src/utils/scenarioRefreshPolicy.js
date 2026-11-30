const FULL_REFRESH_SOURCES = new Set(['', 'initial', 'join-ack', 'visibility', 'offline-poll', 'manual']);
const MISSION_EVENTS = new Set([
  'cff:received',
  'fireorder:issued',
  'computation:done',
  'round:added',
  'round:updated',
  'round:deleted',
  'mission:status',
  'mission:deleted',
  'targets:cleared',
  'mission:fire-confirmed',
  'special-correction:batch:saved',
  'special-correction:applied',
]);
const SCENARIO_EVENTS = new Set(['chart:update', 'gunline:assignment:updated', 'fdc-hierarchy:updated']);
const RESOURCE_ENTITY_TYPES = new Set(['met', 'met-record', 'gunline-command', 'unit-activity-log']);
const MISSION_ENTITY_TYPES = new Set(['mission', 'round', 'fire-order', 'firing-sheet', 'special-correction']);
const SCENARIO_ENTITY_TYPES = new Set([
  'scenario',
  'firing-unit',
  'firing-point',
  'position',
  'observer',
  'registration-correction',
  'safety-block-execution',
  'fdc-hierarchy',
]);

export function normalizeScenarioRefreshMeta(meta = {}) {
  const eventName = String(meta.eventName || '');
  if (meta.entityType) return meta;
  if (eventName.startsWith('met:')) return { ...meta, entityType: 'met-record' };
  if (eventName === 'gunline:commands:updated') return { ...meta, entityType: 'gunline-command' };
  if (MISSION_EVENTS.has(eventName)) {
    if (eventName.startsWith('round:')) return { ...meta, entityType: 'round' };
    if (eventName.startsWith('special-correction:')) return { ...meta, entityType: 'special-correction' };
    return { ...meta, entityType: 'mission' };
  }
  if (eventName === 'fdc-hierarchy:updated') return { ...meta, entityType: 'fdc-hierarchy' };
  if (eventName === 'gunline:assignment:updated') return { ...meta, entityType: 'firing-unit' };
  return meta;
}

function planForMeta(rawMeta = {}) {
  const meta = normalizeScenarioRefreshMeta(rawMeta);
  const source = String(meta.source || '');
  const eventName = String(meta.eventName || '');
  const entityType = String(meta.entityType || '');
  if (FULL_REFRESH_SOURCES.has(source) && !eventName && !entityType) return { scenario: true, missions: true };
  if (eventName === 'observer:refresh') return { scenario: true, missions: true };
  if (eventName === 'targets:cleared') return { scenario: true, missions: true };
  if (eventName === 'gunline:commands:updated' || RESOURCE_ENTITY_TYPES.has(entityType)) return { scenario: false, missions: false };
  if (MISSION_EVENTS.has(eventName) || MISSION_ENTITY_TYPES.has(entityType)) return { scenario: false, missions: true };
  if (SCENARIO_EVENTS.has(eventName) || SCENARIO_ENTITY_TYPES.has(entityType)) return { scenario: true, missions: false };
  if (eventName === 'entity:changed' || eventName === 'sync:required') return { scenario: true, missions: true };
  if (source === 'api' && entityType) return { scenario: true, missions: true };
  return { scenario: true, missions: true };
}

export function resolveScenarioRefreshPlan(batch = []) {
  const rows = Array.isArray(batch) && batch.length ? batch : [{}];
  return rows.reduce((plan, meta) => {
    const next = planForMeta(meta);
    return {
      scenario: plan.scenario || next.scenario,
      missions: plan.missions || next.missions,
    };
  }, { scenario: false, missions: false });
}

