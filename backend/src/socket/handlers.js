const jwt = require('jsonwebtoken');
const prisma = require('../db/prisma');
const { canAccessScenario } = require('../services/scenarioAccess');
const {
  observerScenarioRoom,
  staffScenarioRoom,
  presenceRoom,
  userRoom,
  isStaffScenarioRole,
  emitPresence,
} = require('./rooms');

async function authenticateSocket(token) {
  if (!token) throw new Error('No token');
  const payload = jwt.verify(token, process.env.JWT_SECRET);
  if (!payload.sid) throw new Error('Session required');
  const session = await prisma.authSession.findUnique({
    where: { id: payload.sid },
    select: {
      id: true, userId: true, revokedAt: true,
      user: { select: { id: true, username: true, displayName: true, role: true, status: true } },
    },
  });
  if (!session || session.revokedAt || String(session.userId) !== String(payload.id)) {
    throw new Error('Session revoked');
  }
  if (!session.user || session.user.status !== 'APPROVED') throw new Error('Account is not active');
  await prisma.authSession.update({
    where: { id: session.id },
    data: { lastSeenAt: new Date() },
  });
  return { ...session.user, sessionId: payload.sid };
}

function setupSocketHandlers(io) {
  // Auth middleware for sockets
  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token;
    try {
      socket.user = await authenticateSocket(token);
      socket.data.user = socket.user;
      socket.data.scenarioIds = new Set();
      next();
    } catch (error) {
      next(error);
    }
  });

  io.on('connection', (socket) => {
    socket.join(userRoom(socket.user.id));
    console.log(`Socket connected: ${socket.user.username} (${socket.user.role})`);

    // Join a scenario room
    socket.on('join:scenario', async (scenarioId, acknowledge) => {
      const normalizedScenarioId = String(scenarioId || '');
      const ack = typeof acknowledge === 'function' ? acknowledge : () => {};
      if (!normalizedScenarioId) {
        ack({ ok: false, error: 'SCENARIO_REQUIRED' });
        return;
      }
      try {
        socket.user = await authenticateSocket(socket.handshake.auth?.token);
        socket.data.user = socket.user;
        // Fresh database role controls every join, including stale JWTs.
        if (socket.user.role === 'OBSERVER') {
          for (const joined of socket.data.scenarioIds) await socket.leave(joined);
        }
        const allowed = await canAccessScenario(prisma, socket.user, normalizedScenarioId);
        if (!allowed) {
          await socket.leave(normalizedScenarioId);
          await socket.leave(observerScenarioRoom(normalizedScenarioId));
          await socket.leave(staffScenarioRoom(normalizedScenarioId));
          await socket.leave(presenceRoom(normalizedScenarioId));
          socket.emit('access:denied', { scenarioId: normalizedScenarioId });
          ack({ ok: false, scenarioId: normalizedScenarioId, error: 'ACCESS_DENIED' });
          return;
        }
        const alreadyJoined = socket.data.scenarioIds.has(normalizedScenarioId);
        await socket.leave(staffScenarioRoom(normalizedScenarioId));
        await socket.join(socket.user.role === 'OBSERVER'
          ? observerScenarioRoom(normalizedScenarioId) : normalizedScenarioId);
        if (isStaffScenarioRole(socket.user.role)) {
          await socket.join(staffScenarioRoom(normalizedScenarioId));
        }
        await socket.join(presenceRoom(normalizedScenarioId));
        socket.data.scenarioIds.add(normalizedScenarioId);
        if (!alreadyJoined) {
          socket.to(presenceRoom(normalizedScenarioId)).emit('user:joined', {
            username: socket.user.username,
            role: socket.user.role,
            displayName: socket.user.displayName,
            sessionId: socket.user.sessionId,
          });
        }
        await emitPresence(io, normalizedScenarioId);
        ack({ ok: true, scenarioId: normalizedScenarioId, joinedAt: new Date().toISOString() });
        console.log(`${socket.user.username} joined scenario ${normalizedScenarioId}`);
      } catch (error) {
        ack({ ok: false, scenarioId: normalizedScenarioId, error: 'JOIN_FAILED' });
        socket.disconnect(true);
      }
    });

    socket.on('leave:scenario', async (scenarioId) => {
      const normalizedScenarioId = String(scenarioId || '');
      if (!normalizedScenarioId) return;
      await socket.leave(normalizedScenarioId);
      await socket.leave(observerScenarioRoom(normalizedScenarioId));
      await socket.leave(staffScenarioRoom(normalizedScenarioId));
      await socket.leave(presenceRoom(normalizedScenarioId));
      socket.data.scenarioIds.delete(normalizedScenarioId);
      socket.to(presenceRoom(normalizedScenarioId)).emit('user:left', {
        username: socket.user.username,
        sessionId: socket.user.sessionId,
      });
      await emitPresence(io, normalizedScenarioId);
    });

    // Chart annotation (HCO draws lines etc.)
    socket.on('chart:annotate', async ({ scenarioId, annotation }) => {
      if (socket.user.role === 'OBSERVER') return;
      const normalizedScenarioId = String(scenarioId || '');
      if (!socket.data.scenarioIds.has(normalizedScenarioId)) return;
      socket.to(normalizedScenarioId).emit('chart:annotate', annotation);
    });

    socket.on('disconnect', async () => {
      const scenarioIds = [...(socket.data.scenarioIds || [])];
      await Promise.all(scenarioIds.map((scenarioId) => emitPresence(io, scenarioId).catch(() => {})));
      console.log(`Socket disconnected: ${socket.user.username}`);
    });
  });
}

module.exports = { authenticateSocket, setupSocketHandlers };
