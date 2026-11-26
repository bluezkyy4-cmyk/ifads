const jwt = require('jsonwebtoken');
const prisma = require('../db/prisma');
const { authorizeObserverRoute } = require('./observerRoutePolicy');

async function authenticate(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'No token provided' });
  }
  const token = header.slice(7);
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if (!payload.sid) {
      return res.status(401).json({ error: 'Session required' });
    }
    const session = await prisma.authSession.findUnique({
      where: { id: payload.sid },
      select: {
        id: true,
        userId: true,
        revokedAt: true,
        lastSeenAt: true,
        user: {
          select: {
            id: true,
            username: true,
            role: true,
            displayName: true,
            status: true,
          },
        },
      },
    });
    if (!session || session.revokedAt || String(session.userId) !== String(payload.id)) {
      return res.status(401).json({ error: 'Session revoked', code: 'SESSION_REVOKED' });
    }
    if (!session.user || session.user.status !== 'APPROVED') {
      return res.status(401).json({ error: 'Account is not active', code: `ACCOUNT_${session.user?.status || 'INVALID'}` });
    }
    const now = new Date();
    if (now.getTime() - new Date(session.lastSeenAt).getTime() > 60_000) {
      prisma.authSession.update({
        where: { id: session.id },
        data: { lastSeenAt: now },
      }).catch((error) => console.error('session heartbeat failed', error));
    }
    req.user = {
      id: session.user.id,
      sessionId: payload.sid,
      username: session.user.username,
      role: session.user.role,
      displayName: session.user.displayName,
      status: session.user.status,
    };
    return authorizeObserverRoute(req, res, next);
  } catch {
    res.status(401).json({ error: 'Invalid token' });
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user?.role)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }
    next();
  };
}

module.exports = { authenticate, requireRole };
