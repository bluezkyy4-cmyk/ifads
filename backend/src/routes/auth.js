const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const prisma = require('../db/prisma');
const { authenticate } = require('../middleware/auth');
const { requestIp, requestUserAgent, writeAuditLog } = require('../services/auditLog');

const router = express.Router();

function publicUser(user) {
  return {
    id: user.id,
    username: user.username,
    role: user.role,
    displayName: user.displayName,
  };
}

function publicSession(session) {
  return {
    id: session.id,
    userId: session.userId,
    deviceName: session.deviceName,
    userAgent: session.userAgent,
    ip: session.ip,
    createdAt: session.createdAt,
    lastSeenAt: session.lastSeenAt,
    revokedAt: session.revokedAt,
  };
}

router.post('/login', async (req, res) => {
  const { username, password, deviceName } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password required' });
  }
  const user = await prisma.user.findUnique({ where: { username } });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }
  const replaceSessions = process.env.AUTH_REPLACE_SESSIONS_ON_LOGIN === 'true';
  if (replaceSessions) {
    await prisma.authSession.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
  const session = await prisma.authSession.create({
    data: {
      userId: user.id,
      deviceName: typeof deviceName === 'string' && deviceName.trim() ? deviceName.trim().slice(0, 120) : null,
      userAgent: requestUserAgent(req),
      ip: requestIp(req),
    },
  });
  const token = jwt.sign(
    { id: user.id, sid: session.id, username: user.username, role: user.role, displayName: user.displayName },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN }
  );
  await writeAuditLog(prisma, req, {
    userId: user.id,
    sessionId: session.id,
    action: 'auth.login',
    entityType: 'authSession',
    entityId: session.id,
    metadata: { replacedPreviousSessions: replaceSessions },
  });
  res.json({ token, user: publicUser(user), session: publicSession(session) });
});

router.get('/me', authenticate, (req, res) => {
  res.json({ user: req.user });
});

router.get('/sessions', authenticate, async (req, res) => {
  const sessions = await prisma.authSession.findMany({
    where: { userId: req.user.id },
    orderBy: [{ revokedAt: 'asc' }, { lastSeenAt: 'desc' }],
    take: 50,
  });
  res.json({
    sessions: sessions.map((session) => ({
      ...publicSession(session),
      current: session.id === req.user.sessionId,
      active: !session.revokedAt,
    })),
  });
});

router.post('/logout', authenticate, async (req, res) => {
  await prisma.authSession.updateMany({
    where: { id: req.user.sessionId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  await writeAuditLog(prisma, req, {
    action: 'auth.logout',
    entityType: 'authSession',
    entityId: req.user.sessionId,
  });
  res.json({ ok: true });
});

router.delete('/sessions/:id', authenticate, async (req, res) => {
  const target = await prisma.authSession.findUnique({ where: { id: req.params.id } });
  if (!target) return res.status(404).json({ error: 'Session not found' });
  if (target.userId !== req.user.id && req.user.role !== 'ADMIN') {
    return res.status(403).json({ error: 'Insufficient permissions' });
  }
  const updated = await prisma.authSession.update({
    where: { id: target.id },
    data: { revokedAt: target.revokedAt || new Date() },
  });
  await writeAuditLog(prisma, req, {
    action: 'auth.session.revoke',
    entityType: 'authSession',
    entityId: target.id,
    metadata: { targetUserId: target.userId },
  });
  res.json({ session: { ...publicSession(updated), current: updated.id === req.user.sessionId, active: false } });
});

module.exports = router;
