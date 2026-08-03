const { writeAuditLog } = require('../services/auditLog');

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

function inferScenarioId(req, body) {
  return firstString(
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
  );
}

function inferEntity(req, body) {
  const baseType = String(req.baseUrl || '').replace(/^\/api\/?/, '').replace(/\//g, ':') || 'api';
  return {
    type: body?.type || baseType,
    id: firstString(body?.id, body?.missionId, req.params?.id, req.params?.posId, req.params?.roundId),
    action: `${req.method} ${req.originalUrl.split('?')[0]}`,
  };
}

function installMutationEvents(prisma) {
  return (req, res, next) => {
    if (!MUTATION_METHODS.has(req.method)) return next();

    res.on('finish', () => {
      if (res.statusCode >= 400) return;

      const body = res.locals.responseBody || null;
      const scenarioId = inferScenarioId(req, body);
      const entity = inferEntity(req, body);
      const event = {
        scenarioId,
        entityType: entity.type,
        entityId: entity.id,
        action: entity.action,
        at: new Date().toISOString(),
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

      if (scenarioId && req.io) {
        req.io.to(scenarioId).emit('entity:changed', event);
        req.io.to(scenarioId).emit('sync:required', event);
      }

      if (req.user?.id) {
        writeAuditLog(prisma, req, {
          action: entity.action,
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
    });

    next();
  };
}

module.exports = {
  captureJsonResponse,
  installMutationEvents,
};
