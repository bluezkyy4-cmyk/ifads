const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const prisma = require('../db/prisma');
const { authenticate, requireRole } = require('../middleware/auth');
const { requestIp, requestUserAgent, writeAuditLog } = require('../services/auditLog');
const {
  ACCOUNT_STATUSES,
  ADMIN_EDITABLE_ROLES,
  REQUESTABLE_ROLES,
  canTransitionAccountStatus,
  cleanReviewNote,
  observerIdentityForUser,
  requiresApprovalMapping,
  validateAdminUserUpdate,
  validateRegistration,
} = require('../services/accountPolicy');
const { consumeRegistrationAttempt, isLanRegistrationRequest } = require('../services/registrationRateLimit');
const { notifyAdminUsersChanged } = require('../services/adminUserNotifications');
const { requiresSessionTakeover, sessionDeviceLabel } = require('../services/activeSessionPolicy');
const { assertFdcRoleChangeAllowed } = require('../services/fdcHierarchy');

const router = express.Router();

function publicUser(user) {
  return {
    id: user.id,
    username: user.username,
    role: user.role,
    displayName: user.displayName,
    status: user.status,
  };
}

function publicAdminUser(user) {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    requestedRole: user.requestedRole,
    status: user.status,
    reviewNote: user.reviewNote,
    reviewedAt: user.reviewedAt,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    reviewedBy: user.reviewedBy || null,
    sessionCount: user._count?.authSessions ?? 0,
    lastSeenAt: user.authSessions?.[0]?.lastSeenAt || null,
    lastSessionActive: user.authSessions?.[0] ? !user.authSessions[0].revokedAt : false,
    gunlineMapping: user.gunlineDeviceMappings?.[0] || null,
    xoMapping: user.xoUserMappings?.[0] || null,
    observerMapping: user.observerUserMappings?.[0] || null,
  };
}

function statusLoginError(user) {
  const messages = {
    PENDING: 'Account is waiting for administrator approval',
    REJECTED: 'Account registration was rejected',
    SUSPENDED: 'Account is suspended',
  };
  return {
    error: messages[user.status] || 'Account is not active',
    code: `ACCOUNT_${user.status}`,
    ...(user.reviewNote ? { reviewNote: user.reviewNote } : {}),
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

function activeSessionConflict(res, session) {
  return res.status(409).json({
    error: 'Account already has an active session',
    code: 'ACTIVE_SESSION',
    activeSession: {
      deviceLabel: sessionDeviceLabel(session),
      lastSeenAt: session.lastSeenAt,
      createdAt: session.createdAt,
    },
  });
}

router.post('/login', async (req, res) => {
  const { username, password, deviceName, replaceActiveSession = false } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password required' });
  }
  const user = await prisma.user.findUnique({ where: { username } });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }
  if (user.status !== 'APPROVED') {
    return res.status(403).json(statusLoginError(user));
  }
  const activeSession = await prisma.authSession.findFirst({
    where: { userId: user.id, revokedAt: null },
    orderBy: [{ lastSeenAt: 'desc' }, { createdAt: 'desc' }],
  });
  if (requiresSessionTakeover(activeSession, replaceActiveSession)) {
    return activeSessionConflict(res, activeSession);
  }
  let session;
  try {
    session = await prisma.$transaction(async (tx) => {
      if (replaceActiveSession === true) {
        await tx.authSession.updateMany({
          where: { userId: user.id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      return tx.authSession.create({
        data: {
          userId: user.id,
          deviceName: typeof deviceName === 'string' && deviceName.trim() ? deviceName.trim().slice(0, 120) : null,
          userAgent: requestUserAgent(req),
          ip: requestIp(req),
        },
      });
    });
  } catch (error) {
    if (error?.code === 'P2002') {
      const concurrentSession = await prisma.authSession.findFirst({
        where: { userId: user.id, revokedAt: null },
        orderBy: [{ lastSeenAt: 'desc' }, { createdAt: 'desc' }],
      });
      if (concurrentSession) return activeSessionConflict(res, concurrentSession);
    }
    throw error;
  }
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
    metadata: { replacedPreviousSessions: Boolean(activeSession && replaceActiveSession === true) },
  });
  if (replaceActiveSession === true) {
    await req.io?.disconnectReplacedUserSessions?.(user.id, session.id);
  }
  res.json({ token, user: publicUser(user), session: publicSession(session) });
});

router.post('/register', async (req, res) => {
  const validation = validateRegistration(req.body || {});
  if (validation.error) {
    return res.status(400).json({ error: validation.error, code: validation.code });
  }
  const value = validation.value;
  const clientIp = requestIp(req);
  const lanBypass = isLanRegistrationRequest({ ip: clientIp, origin: req.get('origin') });

  let rate;
  if (lanBypass) {
    res.set('X-RateLimit-Policy', 'lan-bypass');
  } else {
    try {
      rate = await consumeRegistrationAttempt(clientIp);
    } catch (error) {
      console.error('registration rate limiter unavailable', error);
      return res.status(503).json({ error: 'Registration is temporarily unavailable', code: 'REGISTER_RATE_LIMIT_UNAVAILABLE' });
    }
    res.set('X-RateLimit-Remaining', String(rate.remaining));
    if (!rate.allowed) {
      res.set('Retry-After', String(rate.retryAfter));
      return res.status(429).json({
        error: 'Too many registration attempts',
        code: 'REGISTER_RATE_LIMITED',
        retryAfterSeconds: rate.retryAfter,
      });
    }
  }
  const existing = await prisma.user.findUnique({ where: { username: value.username }, select: { id: true } });
  if (existing) {
    return res.status(409).json({ error: 'Username already exists', code: 'USERNAME_EXISTS' });
  }

  try {
    const passwordHash = await bcrypt.hash(value.password, 10);
    const user = await prisma.user.create({
      data: {
        username: value.username,
        passwordHash,
        displayName: value.displayName,
        role: value.requestedRole,
        requestedRole: value.requestedRole,
        status: 'PENDING',
      },
    });
    await writeAuditLog(prisma, req, {
      userId: user.id,
      action: 'auth.register',
      entityType: 'user',
      entityId: user.id,
      metadata: { requestedRole: user.requestedRole },
    });
    await notifyAdminUsersChanged({
      prisma,
      io: req.io,
      action: 'registered',
      userId: user.id,
      status: user.status,
    });
    return res.status(201).json({
      user: {
        id: user.id,
        username: user.username,
        displayName: user.displayName,
        requestedRole: user.requestedRole,
        status: user.status,
      },
    });
  } catch (error) {
    if (error?.code === 'P2002') {
      return res.status(409).json({ error: 'Username already exists', code: 'USERNAME_EXISTS' });
    }
    throw error;
  }
});

const adminUserInclude = {
  reviewedBy: { select: { id: true, username: true, displayName: true } },
  _count: { select: { authSessions: true } },
  authSessions: {
    take: 1,
    orderBy: { lastSeenAt: 'desc' },
    select: { createdAt: true, lastSeenAt: true, revokedAt: true },
  },
  gunlineDeviceMappings: {
    take: 1,
    include: {
      scenario: { select: { id: true, name: true } },
      firingUnit: { select: { id: true, callSign: true, unitName: true } },
    },
  },
  xoUserMappings: {
    take: 1,
    include: {
      scenario: { select: { id: true, name: true } },
      firingUnit: { select: { id: true, callSign: true, unitName: true } },
    },
  },
  observerUserMappings: {
    take: 1,
    include: {
      scenario: { select: { id: true, name: true } },
      observer: { select: { id: true, callSign: true, name: true } },
    },
  },
};

router.get('/admin/users', authenticate, requireRole('ADMIN'), async (req, res) => {
  const status = String(req.query.status || '').toUpperCase();
  const users = await prisma.user.findMany({
    where: ACCOUNT_STATUSES.includes(status) ? { status } : undefined,
    include: adminUserInclude,
    orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
  });
  res.json({
    users: users.map(publicAdminUser),
    currentUserId: req.user.id,
    requestableRoles: REQUESTABLE_ROLES,
    editableRoles: ADMIN_EDITABLE_ROLES,
    accountStatuses: ACCOUNT_STATUSES,
  });
});

async function validateApprovalMapping(tx, role, mapping) {
  if (!['GUN', 'XO', 'OBSERVER'].includes(role)) return null;
  const scenarioId = String(mapping?.scenarioId || '');
  if (!scenarioId) throw Object.assign(new Error('Scenario is required for this role'), { status: 400 });

  if (role === 'OBSERVER') {
    const scenario = await tx.scenario.findUnique({ where: { id: scenarioId }, select: { id: true } });
    if (!scenario) throw Object.assign(new Error('Scenario not found'), { status: 400 });
    return { scenarioId };
  }

  const firingUnitId = String(mapping?.firingUnitId || '');
  const unit = await tx.firingUnit.findUnique({
    where: { id: firingUnitId },
    select: { id: true, scenarioId: true, gunCount: true },
  });
  if (!unit || String(unit.scenarioId) !== scenarioId) {
    throw Object.assign(new Error('Firing Unit must belong to the selected scenario'), { status: 400 });
  }
  if (role === 'GUN') {
    const gunNumber = Number(mapping?.gunNumber);
    const maxGunNumber = Math.max(1, Number(unit.gunCount) || 4);
    if (!Number.isInteger(gunNumber) || gunNumber < 1 || gunNumber > maxGunNumber) {
      throw Object.assign(new Error(`Gun number must be between 1 and ${maxGunNumber}`), { status: 400 });
    }
    return { scenarioId, firingUnitId, gunNumber };
  }
  return { scenarioId, firingUnitId };
}

async function applyAdminUserMapping(tx, target, role, status, mapping) {
  const mappingActive = mapping?.active !== false;
  const hasMappingInput = Boolean(mapping?.scenarioId);
  const mappingRequired = status === 'APPROVED' && requiresApprovalMapping(role);

  if (!['GUN', 'XO', 'OBSERVER'].includes(role)) {
    await tx.gunlineDeviceMapping.deleteMany({ where: { userId: target.id } });
    await tx.xoUserMapping.deleteMany({ where: { userId: target.id } });
    await tx.observerUserMapping.deleteMany({ where: { userId: target.id } });
    return null;
  }
  if (!hasMappingInput && !mappingRequired) {
    await tx.gunlineDeviceMapping.deleteMany({ where: { userId: target.id } });
    await tx.xoUserMapping.deleteMany({ where: { userId: target.id } });
    await tx.observerUserMapping.deleteMany({ where: { userId: target.id } });
    return null;
  }
  if (!hasMappingInput) {
    throw Object.assign(new Error('Scenario mapping is required for an approved special-role account'), { status: 400 });
  }

  const validated = await validateApprovalMapping(tx, role, mapping);
  if (role === 'GUN') {
    await tx.xoUserMapping.deleteMany({ where: { userId: target.id } });
    await tx.observerUserMapping.deleteMany({ where: { userId: target.id } });
    return tx.gunlineDeviceMapping.upsert({
      where: { userId: target.id },
      create: { userId: target.id, ...validated, active: mappingActive },
      update: { ...validated, active: mappingActive },
    });
  }
  if (role === 'XO') {
    await tx.gunlineDeviceMapping.deleteMany({ where: { userId: target.id } });
    await tx.observerUserMapping.deleteMany({ where: { userId: target.id } });
    return tx.xoUserMapping.upsert({
      where: { userId: target.id },
      create: { userId: target.id, ...validated, active: mappingActive },
      update: { ...validated, active: mappingActive },
    });
  }

  await tx.gunlineDeviceMapping.deleteMany({ where: { userId: target.id } });
  await tx.xoUserMapping.deleteMany({ where: { userId: target.id } });
  const currentMapping = await tx.observerUserMapping.findUnique({ where: { userId: target.id } });
  let observerId = currentMapping?.scenarioId === validated.scenarioId ? currentMapping.observerId : null;
  if (!observerId) {
    const observer = await tx.observer.create({
      data: { scenarioId: validated.scenarioId, ...observerIdentityForUser(target) },
    });
    observerId = observer.id;
  }
  return tx.observerUserMapping.upsert({
    where: { userId: target.id },
    create: { userId: target.id, scenarioId: validated.scenarioId, observerId, active: mappingActive },
    update: { scenarioId: validated.scenarioId, observerId, active: mappingActive },
  });
}

router.put('/admin/users/:id', authenticate, requireRole('ADMIN'), async (req, res) => {
  const validation = validateAdminUserUpdate(req.body || {});
  if (validation.error) {
    return res.status(400).json({ error: validation.error, code: validation.code });
  }
  const value = validation.value;
  try {
    const user = await prisma.$transaction(async (tx) => {
      const target = await tx.user.findUnique({ where: { id: req.params.id } });
      if (!target) throw Object.assign(new Error('User not found'), { status: 404 });
      const isSelf = String(target.id) === String(req.user.id);
      if (isSelf && (value.role !== target.role || value.status !== target.status)) {
        throw Object.assign(new Error('You cannot change your own role or account status'), { status: 400 });
      }
      if (value.role !== target.role) {
        await assertFdcRoleChangeAllowed(tx, target.id, value.role);
      }

      const passwordHash = value.password ? await bcrypt.hash(value.password, 10) : undefined;
      const updatedIdentity = { ...target, username: value.username, displayName: value.displayName };
      await applyAdminUserMapping(tx, updatedIdentity, value.role, value.status, req.body?.mapping);

      if (value.password || value.status !== 'APPROVED') {
        await tx.authSession.updateMany({
          where: {
            userId: target.id,
            revokedAt: null,
            ...(isSelf && value.status === 'APPROVED' ? { id: { not: req.user.sessionId } } : {}),
          },
          data: { revokedAt: new Date() },
        });
      }

      return tx.user.update({
        where: { id: target.id },
        data: {
          username: value.username,
          displayName: value.displayName,
          role: value.role,
          requestedRole: value.requestedRole,
          status: value.status,
          reviewNote: value.reviewNote,
          reviewedAt: new Date(),
          reviewedById: req.user.id,
          ...(passwordHash ? { passwordHash } : {}),
        },
        include: adminUserInclude,
      });
    });
    await writeAuditLog(prisma, req, {
      action: 'auth.user.update',
      entityType: 'user',
      entityId: user.id,
      metadata: {
        username: user.username,
        role: user.role,
        requestedRole: user.requestedRole,
        status: user.status,
        passwordChanged: Boolean(value.password),
        mappingType: ['GUN', 'XO', 'OBSERVER'].includes(user.role) ? user.role : null,
      },
    });
    req.io?.notifyObserverAccessChange?.(user.id);
    await notifyAdminUsersChanged({
      prisma,
      io: req.io,
      action: 'updated',
      userId: user.id,
      status: user.status,
    });
    return res.json({ user: publicAdminUser(user) });
  } catch (error) {
    if (error?.code === 'P2002') {
      return res.status(409).json({ error: 'Username or selected role mapping is already assigned', code: 'ACCOUNT_UPDATE_CONFLICT' });
    }
    throw error;
  }
});

function assertModerationTarget(req, target) {
  if (!target) throw Object.assign(new Error('User not found'), { status: 404 });
  if (String(target.id) === String(req.user.id)) {
    throw Object.assign(new Error('You cannot change your own account status'), { status: 400 });
  }
}

router.post('/admin/users/:id/approve', authenticate, requireRole('ADMIN'), async (req, res) => {
  const role = String(req.body?.role || '').toUpperCase();
  if (!REQUESTABLE_ROLES.includes(role)) {
    return res.status(400).json({ error: 'Approved role is not allowed', code: 'INVALID_APPROVED_ROLE' });
  }
  const note = cleanReviewNote(req.body?.reviewNote);
  try {
    const user = await prisma.$transaction(async (tx) => {
      const target = await tx.user.findUnique({ where: { id: req.params.id } });
      assertModerationTarget(req, target);
      if (!canTransitionAccountStatus(target.status, 'APPROVED')) {
        throw Object.assign(new Error('Only pending or rejected accounts can be approved'), { status: 409 });
      }
      const hasMappingInput = Boolean(req.body?.mapping?.scenarioId);
      const mapping = requiresApprovalMapping(role) || hasMappingInput
        ? await validateApprovalMapping(tx, role, req.body?.mapping)
        : null;
      if (role === 'GUN' && mapping) {
        await tx.gunlineDeviceMapping.create({ data: { userId: target.id, ...mapping, active: true } });
      } else if (role === 'XO') {
        await tx.xoUserMapping.create({ data: { userId: target.id, ...mapping, active: true } });
      } else if (role === 'OBSERVER') {
        const observer = await tx.observer.create({
          data: { scenarioId: mapping.scenarioId, ...observerIdentityForUser(target) },
        });
        await tx.observerUserMapping.create({
          data: { userId: target.id, scenarioId: mapping.scenarioId, observerId: observer.id, active: true },
        });
      }
      return tx.user.update({
        where: { id: target.id },
        data: {
          role,
          status: 'APPROVED',
          reviewNote: note,
          reviewedAt: new Date(),
          reviewedById: req.user.id,
        },
        include: adminUserInclude,
      });
    });
    await writeAuditLog(prisma, req, {
      action: 'auth.user.approve', entityType: 'user', entityId: user.id,
      metadata: { requestedRole: user.requestedRole, approvedRole: user.role, reviewNote: note },
    });
    await notifyAdminUsersChanged({
      prisma,
      io: req.io,
      action: 'approved',
      userId: user.id,
      status: user.status,
    });
    res.json({ user: publicAdminUser(user) });
  } catch (error) {
    if (error?.code === 'P2002') {
      return res.status(409).json({ error: 'Selected role mapping is already assigned', code: 'MAPPING_CONFLICT' });
    }
    throw error;
  }
});

async function changeAccountStatus(req, res, nextStatus, allowedStatuses, auditAction) {
  const note = cleanReviewNote(req.body?.reviewNote);
  const user = await prisma.$transaction(async (tx) => {
    const target = await tx.user.findUnique({ where: { id: req.params.id } });
    assertModerationTarget(req, target);
    if (!allowedStatuses.includes(target.status) || !canTransitionAccountStatus(target.status, nextStatus)) {
      throw Object.assign(new Error(`Account cannot change from ${target.status} to ${nextStatus}`), { status: 409 });
    }
    if (nextStatus !== 'APPROVED') {
      await tx.authSession.updateMany({
        where: { userId: target.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    return tx.user.update({
      where: { id: target.id },
      data: {
        status: nextStatus,
        reviewNote: note,
        reviewedAt: new Date(),
        reviewedById: req.user.id,
      },
      include: adminUserInclude,
    });
  });
  await writeAuditLog(prisma, req, {
    action: auditAction, entityType: 'user', entityId: user.id,
    metadata: { status: nextStatus, reviewNote: note },
  });
  await notifyAdminUsersChanged({
    prisma,
    io: req.io,
    action: nextStatus.toLowerCase(),
    userId: user.id,
    status: user.status,
  });
  res.json({ user: publicAdminUser(user) });
}

router.post('/admin/users/:id/reject', authenticate, requireRole('ADMIN'), (req, res) => (
  changeAccountStatus(req, res, 'REJECTED', ['PENDING'], 'auth.user.reject')
));

router.post('/admin/users/:id/suspend', authenticate, requireRole('ADMIN'), (req, res) => (
  changeAccountStatus(req, res, 'SUSPENDED', ['APPROVED'], 'auth.user.suspend')
));

router.post('/admin/users/:id/reactivate', authenticate, requireRole('ADMIN'), (req, res) => (
  changeAccountStatus(req, res, 'APPROVED', ['SUSPENDED'], 'auth.user.reactivate')
));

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
  if (!target.revokedAt) {
    await req.io?.disconnectReplacedUserSessions?.(target.userId, null);
  }
  res.json({ session: { ...publicSession(updated), current: updated.id === req.user.sessionId, active: false } });
});

module.exports = router;
