const observerScenarioRoom = (scenarioId) => `observer-scenario:${scenarioId}`;
const staffScenarioRoom = (scenarioId) => `staff-scenario:${scenarioId}`;
const presenceRoom = (scenarioId) => `presence:${scenarioId}`;
const userRoom = (userId) => `user:${userId}`;
const STAFF_SCENARIO_ROLES = new Set(['ADMIN', 'FDO', 'COMMANDER', 'COMPUTER', 'HCO']);

function isStaffScenarioRole(role) {
  return STAFF_SCENARIO_ROLES.has(String(role || '').toUpperCase());
}

async function emitPresence(io, scenarioId) {
  const sockets = await io.in(presenceRoom(scenarioId)).fetchSockets();
  const users = [];
  const seen = new Set();
  for (const socket of sockets) {
    const user = socket.data?.user || socket.user;
    if (!user) continue;
    const key = `${user.id}:${user.sessionId || ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    users.push({ id: user.id, username: user.username, role: user.role,
      displayName: user.displayName, sessionId: user.sessionId });
  }
  io.to(presenceRoom(scenarioId)).emit('presence:list', { scenarioId, users });
  io.to(presenceRoom(scenarioId)).emit('presence:updated', { scenarioId, users });
}

async function notifyObserverAccessChange(io, userId) {
  const room = userRoom(userId);
  const sockets = await io.in(room).fetchSockets();
  const oldScenarios = new Set();
  await Promise.all(sockets.map(async (socket) => {
    if (socket.data?.user?.role !== 'OBSERVER') return;
    for (const joined of socket.rooms) {
      if (joined.startsWith('presence:')) oldScenarios.add(joined.slice('presence:'.length));
    }
    // Drop all old scenario subscriptions before asking clients to reload.
    await Promise.all([...socket.rooms]
      .filter((joined) => joined !== socket.id && joined !== room)
      .map((joined) => socket.leave(joined)));
    socket.emit('observer:access-changed');
  }));
  await Promise.all([...oldScenarios].map((scenarioId) => emitPresence(io, scenarioId)));
}

async function disconnectReplacedUserSessions(io, userId, keepSessionId = null) {
  const sockets = await io.in(userRoom(userId)).fetchSockets();
  const disconnectedScenarioIds = new Set();
  await Promise.all(sockets.map(async (socket) => {
    const sessionId = socket.data?.user?.sessionId || socket.user?.sessionId || '';
    if (keepSessionId && String(sessionId) === String(keepSessionId)) return;
    for (const joined of socket.rooms) {
      if (joined.startsWith('presence:')) disconnectedScenarioIds.add(joined.slice('presence:'.length));
    }
    socket.emit('auth:session-replaced', {
      code: 'SESSION_REPLACED',
      message: 'บัญชีนี้เข้าสู่ระบบจากอุปกรณ์อื่นแล้ว',
    });
    socket.disconnect(true);
  }));
  await Promise.all([...disconnectedScenarioIds].map((scenarioId) => emitPresence(io, scenarioId)));
}

module.exports = {
  observerScenarioRoom,
  staffScenarioRoom,
  presenceRoom,
  userRoom,
  isStaffScenarioRole,
  emitPresence,
  notifyObserverAccessChange,
  disconnectReplacedUserSessions,
};
