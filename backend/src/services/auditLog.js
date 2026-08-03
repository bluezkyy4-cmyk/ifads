function requestIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || null;
}

function requestUserAgent(req) {
  const userAgent = req.headers['user-agent'];
  return typeof userAgent === 'string' ? userAgent.slice(0, 500) : null;
}

function safeJson(value) {
  if (!value || typeof value !== 'object') return value || null;
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return null;
  }
}

async function writeAuditLog(prisma, req, data) {
  try {
    await prisma.auditLog.create({
      data: {
        userId: data.userId || req?.user?.id || null,
        sessionId: data.sessionId || req?.user?.sessionId || null,
        action: data.action,
        entityType: data.entityType || null,
        entityId: data.entityId || null,
        scenarioId: data.scenarioId || null,
        metadata: safeJson(data.metadata),
        ip: data.ip || (req ? requestIp(req) : null),
        userAgent: data.userAgent || (req ? requestUserAgent(req) : null),
      },
    });
  } catch (error) {
    console.error('audit log failed', error);
  }
}

module.exports = {
  requestIp,
  requestUserAgent,
  writeAuditLog,
};
