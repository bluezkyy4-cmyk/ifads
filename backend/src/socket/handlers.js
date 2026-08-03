const jwt = require('jsonwebtoken');
const prisma = require('../db/prisma');
const { canAccessScenario } = require('../services/scenarioAccess');

async function authenticateSocket(token) {
  if (!token) throw new Error('No token');
  const payload = jwt.verify(token, process.env.JWT_SECRET);
  if (!payload.sid) throw new Error('Session required');
  const session = await prisma.authSession.findUnique({
    where: { id: payload.sid },
    select: { id: true, userId: true, revokedAt: true },
  });
  if (!session || session.revokedAt || String(session.userId) !== String(payload.id)) {
    throw new Error('Session revoked');
  }
  await prisma.authSession.update({
    where: { id: session.id },
    data: { lastSeenAt: new Date() },
  });
  return { ...payload, sessionId: payload.sid };
}

function publicPresence(socketLike) {
  const user = socketLike.data?.user || socketLike.user;
  if (!user) return null;
  return {
    id: user.id,
    username: user.username,
    role: user.role,
    displayName: user.displayName,
    sessionId: user.sessionId,
  };
}

async function emitPresence(io, scenarioId) {
  const sockets = await io.in(scenarioId).fetchSockets();
  const users = [];
  const seen = new Set();
  sockets.forEach((socketLike) => {
    const user = publicPresence(socketLike);
    if (!user) return;
    const key = `${user.id}:${user.sessionId || ''}`;
    if (seen.has(key)) return;
    seen.add(key);
    users.push(user);
  });
  io.to(scenarioId).emit('presence:list', { scenarioId, users });
  io.to(scenarioId).emit('presence:updated', { scenarioId, users });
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
    console.log(`Socket connected: ${socket.user.username} (${socket.user.role})`);

    // Join a scenario room
    socket.on('join:scenario', async (scenarioId) => {
      const normalizedScenarioId = String(scenarioId || '');
      if (!normalizedScenarioId) return;
      const allowed = await canAccessScenario(prisma, socket.user, normalizedScenarioId);
      if (!allowed) {
        socket.emit('access:denied', { scenarioId: normalizedScenarioId });
        return;
      }
      await socket.join(normalizedScenarioId);
      socket.data.scenarioIds.add(normalizedScenarioId);
      socket.to(normalizedScenarioId).emit('user:joined', {
        username: socket.user.username,
        role: socket.user.role,
        displayName: socket.user.displayName,
        sessionId: socket.user.sessionId,
      });
      await emitPresence(io, normalizedScenarioId);
      console.log(`${socket.user.username} joined scenario ${normalizedScenarioId}`);
    });

    socket.on('leave:scenario', async (scenarioId) => {
      const normalizedScenarioId = String(scenarioId || '');
      if (!normalizedScenarioId) return;
      await socket.leave(normalizedScenarioId);
      socket.data.scenarioIds.delete(normalizedScenarioId);
      socket.to(normalizedScenarioId).emit('user:left', {
        username: socket.user.username,
        sessionId: socket.user.sessionId,
      });
      await emitPresence(io, normalizedScenarioId);
    });

    // Chart annotation (HCO draws lines etc.)
    socket.on('chart:annotate', async ({ scenarioId, annotation }) => {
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

module.exports = { setupSocketHandlers };
