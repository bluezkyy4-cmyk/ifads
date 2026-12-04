const { writeAuditLog } = require('../services/auditLog');
const { recordUnitActivityFromMutation } = require('../services/unitActivityLog');
const { randomUUID } = require('crypto');

const MUTATION_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function captureJsonResponse(req, res, next) {
  const originalJson = res.json;
  res.json = function jsonWithCapture(body) {
    res.locals.responseBody = body;
    return originalJson.call(this, body);
  };
  next();
}

function firstString(...values) {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) return value;
  }
  return null;
}

function findScenarioId(value, depth = 0) {
  if (!value || depth > 4) return null;
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findScenarioId(item, depth + 1);
      if (found) return found;
    }
    return null;
  }
  if (typeof value !== 'object') return null;
  const direct = firstString(value.scenarioId, value.scenario?.id);
  if (direct) return direct;
  for (const nested of Object.values(value)) {
    const found = findScenarioId(nested, depth + 1);
    if (found) return found;
  }
  return null;
}

function inferScenarioId(req, body) {
  return firstString(
    resLocal(req, 'scenarioId'),
    req.res?.locals?.scenarioRooms instanceof Set ? [...req.res.locals.scenarioRooms][0] : null,
    req.body?.scenarioId,
    req.params?.scenarioId,
    req.params?.id && req.baseUrl === '/api/scenarios' ? req.params.id : null,
    body?.scenarioId,
    body?.scenario?.id,
    body?.mission?.scenarioId,
    body?.mapping?.scenarioId,
    body?.command?.scenarioId,
    Array.isArray(body?.commands) ? body.commands.find((row) => row?.scenarioId)?.scenarioId : null,
    Array.isArray(body?.rows) ? body.rows.find((row) => row?.command?.scenarioId)?.command?.scenarioId : null,
    findScenarioId(body),
  );
}

function entityTypeFromPath(req) {
  const path = String(req.originalUrl || '').split('?')[0].replace(/^\/api\//, '');
  const segments = path.split('/').filter(Boolean);
  const known = [
    ['firing-plan-engagements', 'firing-plan'],
    ['firing-plans', 'firing-plan'],
    ['safety-block-executions', 'safety-block-execution'],
    ['special-corrections', 'special-correction'],
    ['firing-point-setups', 'firing-point-setup'],
    ['firing-points', 'firing-point'],
    ['firing-units', 'firing-unit'],
    ['observers', 'observer'],
    ['firing-sheets', 'firing-sheet'],
    ['registration-corrections', 'registration-correction'],
    ['met-records', 'met-record'],
    ['positions', 'position'],
    ['rounds', 'round'],
    ['missions', 'mission'],
    ['scenarios', 'scenario'],
  ];
  return known.find(([segment]) => segments.includes(segment))?.[1] || null;
}

function resLocal(req, key) {
  return req.res?.locals?.entityChange?.[key] || null;
}

function normalizeEntityType(req, body) {
  const explicit = resLocal(req, 'entityType') || body?.type;
  if (explicit) return String(explicit);
  return entityTypeFromPath(req) || String(req.baseUrl || '')
    .replace(/^\/api\/?/, '')
    .replace(/\//g, ':')
    .replace(/s$/, '') || 'api';
}

function isNonPersistentRequest(req) {
  const path = String(req.originalUrl || '').split('?')[0];
  return path.includes('/preview') || path.startsWith('/api/compute');
}

function mutationAction(method) {
  if (method === 'DELETE') return 'deleted';
  if (method === 'POST') return 'created';
  return 'updated';
}

function inferEntity(req, body) {
  const baseType = String(req.baseUrl || '').replace(/^\/api\/?/, '').replace(/\//g, ':') || 'api';
  return {
    type: normalizeEntityType(req, body) || baseType,
    id: firstString(
      resLocal(req, 'entityId'),
      body?.id,
      body?.missionId,
      req.params?.id,
      req.params?.posId,
      req.params?.roundId,
      req.params?.recordId,
      req.params?.sheetId,
    ),
    action: resLocal(req, 'action') || mutationAction(req.method),
  };
}

function buildMutationEvent(req, body, now = new Date()) {
  const scenarioId = inferScenarioId(req, body);
  const entity = inferEntity(req, body);
  return {
    eventId: randomUUID(),
    scenarioId,
    entityType: entity.type,
    entityId: entity.id,
    action: entity.action,
    at: now.toISOString(),
    by: req.user
      ? {
          id: req.user.id,
          username: req.user.username,
          role: req.user.role,
          displayName: req.user.displayName,
          sessionId: req.user.sessionId,
        }
      : null,
  };
}

function installMutationEvents(prisma) {
  return (req, res, next) => {
    if (!MUTATION_METHODS.has(req.method) || isNonPersistentRequest(req)) return next();

    res.on('finish', () => {
      if (res.statusCode >= 400) return;

      const body = res.locals.responseBody || null;
      const event = buildMutationEvent(req, body);
      const { scenarioId } = event;
      const entity = { type: event.entityType, id: event.entityId, action: event.action };

      if (scenarioId && req.io && !res.locals.suppressScenarioBroadcast) {
        req.io.to(scenarioId).emit('entity:changed', event);
        req.io.to(scenarioId).emit('sync:required', event);
        req.io.refreshObservers?.(scenarioId, event.eventId);
      }

      if (req.user?.id) {
        writeAuditLog(prisma, req, {
          action: `${req.method} ${req.originalUrl.split('?')[0]}`,
          entityType: entity.type,
          entityId: entity.id,
          scenarioId,
          metadata: {
            statusCode: res.statusCode,
            params: req.params,
            query: req.query,
          },
        });
      }

      recordUnitActivityFromMutation(prisma, req, body, event)
        .then((activity) => {
          if (!activity || !req.io) return;
          req.io.to(activity.scenarioId).emit('unit-activity-log:created', {
            eventId: activity.id,
            scenarioId: activity.scenarioId,
            unitIds: activity.unitIds,
            unscoped: activity.unscoped,
            occurredAt: activity.occurredAt,
          });
        })
        .catch((error) => {
          // Operational logging must never turn a successful mission mutation into a failure.
          console.error('unit activity log write failed', error);
        });
    });

    next();
  };
}

module.exports = {
  buildMutationEvent,
  captureJsonResponse,
  installMutationEvents,
};
