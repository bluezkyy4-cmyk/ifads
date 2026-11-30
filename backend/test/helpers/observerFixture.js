const express = require('express');
const http = require('node:http');
const jwt = require('jsonwebtoken');
const { Server } = require('socket.io');
require('express-async-errors');

// An isolated in-memory database for authorization tests and browser QA.
function createObserverFixture() {
  const users = new Map(['a', 'a2', 'b', 'inactive', 'unmapped', 'staff'].map((id) => [id, {
    id, username: id, displayName: `Test ${id}`, role: id === 'staff' ? 'FDO' : 'OBSERVER', status: 'APPROVED',
  }]));
  const mappings = new Map(['a', 'a2', 'b', 'inactive'].map((userId) => [userId, {
    id: `mapping-${userId}`, userId, scenarioId: 's1', observerId: userId === 'b' ? 'o2' : 'o1', active: userId !== 'inactive',
  }]));
  const observers = ['o1', 'o2'].map((id) => ({ id, scenarioId: 's1', name: `Observer ${id}`, callSign: id.toUpperCase(),
    easting: 1000, northing: 2000, altitude: 0, positions: [], activePosition: null }));
  const missions = new Map([
    ['m-a', 'o1', 1], ['m-b', 'o2', 2], ['m-legacy', 'o1', 3], ['m-conflict', 'o1', 4], ['m-unowned', null, 5],
  ].map(([id, observerId, cffNumber]) => [id, {
    id, scenarioId: 's1', cffNumber, targetNumber: `TEST-${cffNumber}`, status: 'PENDING',
    cff: { observerId, observer: { id: observerId, callSign: observerId }, warningOrder: 'ADJUST FIRE', targetDescription: id },
    fireOrder: {
      confidential: 'REPORT-ONLY',
      computationSnapshot: { controls: { firingPointId: 'fp1', selectedFiringUnitId: 'u1' } },
    }, computedData: { confidential: 'REPORT-ONLY' }, firingPointSetups: [],
    createdAt: '2026-11-14T00:00:00Z', updatedAt: '2026-11-14T00:00:00Z',
  }]));
  // Observer write routes intentionally resolve the execution owner from the
  // canonical MissionFiringPointSetup, not from the legacy mission.fireOrder
  // projection. Keep this fixture production-shaped so authorization tests do
  // not accidentally depend on the removed FP-only/newest-order fallback.
  for (const mission of missions.values()) {
    mission.firingPointSetups = [{
      id: `setup-${mission.id}-u1-fp1`,
      missionId: mission.id,
      firingUnitId: 'u1',
      firingPointId: 'fp1',
      controls: {
        issuedFireOrder: structuredClone(mission.fireOrder),
      },
    }];
  }
  delete missions.get('m-legacy').cff.observerId;
  missions.get('m-conflict').cff.observer.id = 'o2';
  const rounds = new Map(['a', 'b'].map((id) => [`r-${id}`, {
    id: `r-${id}`, missionId: `m-${id}`, firingUnitId: 'u1', firingPointId: 'fp1',
    roundSeq: 1, corrections: { fireType: 'ปรับการยิง' },
    ammo: { count: 1, shell: 'รบ.', fuze: 'Q' }, computed: { confidential: 'REPORT-ONLY' },
  }]));
  const fireEvents = new Map([['fire-a-2', {
    id: 'fire-a-2', scenarioId: 's1', missionId: 'm-a', firingUnitId: 'u1', firingPointId: 'fp1',
    shotNumber: 2, source: 'HUB_STATUS', firedAt: '2026-11-14T00:01:00Z',
    firingUnit: { id: 'u1', unitName: 'Unit 1', shortName: 'U1', callSign: 'U1' },
    firingPoint: { id: 'fp1', name: 'FP 1' },
  }]]);
  let cffCounter = Math.max(...[...missions.values()].map((mission) => Number(mission.cffNumber) || 0));
  let missionCounter = 1000;
  const revoked = new Set();
  const writes = [];
  const events = [];
  const observerMissionAlerts = new Map();
  const matches = (row, where = {}) => Object.entries(where).every(([key, value]) => {
    const actual = row?.[key];
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      if (Array.isArray(value.in)) return value.in.includes(actual);
      if (value.gte != null && !(Number(actual) >= Number(value.gte))) return false;
      if (value.lte != null && !(Number(actual) <= Number(value.lte))) return false;
      return true;
    }
    return actual === value;
  });
  function project(row, query = {}) {
    if (!row) return null;
    if (!query.select) return structuredClone(row);
    return Object.fromEntries(Object.entries(query.select).map(([key, choice]) => {
      let value = row[key];
      if (Array.isArray(value) && choice !== true) {
        value = value.filter((item) => matches(item, choice.where)).map((item) => project(item, choice));
      } else if (value && typeof value === 'object' && choice !== true) value = project(value, choice);
      return [key, structuredClone(value)];
    }));
  }
  function fullMission(row) {
    return row && {
      ...row,
      rounds: [...rounds.values()].filter((round) => round.missionId === row.id),
      fireEvents: [...fireEvents.values()].filter((event) => event.missionId === row.id),
    };
  }
  function fullMapping(row) {
    return row && { ...row, observer: observers.find((observer) => observer.id === row.observerId),
      scenario: { id: row.scenarioId, name: 'Observer Access QA' }, user: users.get(row.userId) };
  }
  const scenario = () => ({ id: 's1', name: 'Observer Access QA', llhcEasting: 0, llhcNorthing: 0,
    targetPrefix: 'TEST-', missionCounter, cffCounter,
    positions: [], fireStations: [{ id: 'station-1', scenarioId: 's1', callSign: 'TEST' }],
    firingUnits: [], firingPoints: [], observers, missions: [...missions.values()].map(fullMission),
    registrationCorrections: [{ sourceMissionId: 'm-b' }], missionFiringPointSetups: [{ missionId: 'm-b' }],
    safetyConfig: { confidential: 'REPORT-ONLY' }, safetyBlockExecutions: [], _count: { missions: missions.size },
  });
  const prisma = {
    user: {
      findMany: async ({ where } = {}) => [...users.values()].filter((user) => {
        if (where?.status && user.status !== where.status) return false;
        if (!Array.isArray(where?.OR)) return true;
        return where.OR.some((clause) => (
          (!clause.id || clause.id === user.id)
          && (!clause.role || clause.role === user.role)
          && (!clause.role?.in || clause.role.in.includes(user.role))
        ));
      }),
    },
    authSession: {
      findUnique: async ({ where }) => {
        const userId = where.id.replace('session-', '');
        const user = users.get(userId);
        return user && { id: where.id, userId, user, revokedAt: revoked.has(userId) ? new Date() : null, lastSeenAt: new Date() };
      },
      update: async () => ({}),
    },
    observerUserMapping: {
      findUnique: async ({ where }) => fullMapping(where.userId ? mappings.get(where.userId) : [...mappings.values()].find((m) => m.id === where.id)),
      findFirst: async ({ where }) => fullMapping([...mappings.values()].find((m) => matches(m, where))),
      update: async ({ where, data }) => {
        const row = [...mappings.values()].find((m) => m.id === where.id);
        Object.assign(row, data); writes.push('mapping'); return fullMapping(row);
      },
    },
    observer: {
      findUnique: async ({ where, ...query }) => project(observers.find((o) => o.id === where.id), query),
      findMany: async ({ where }) => observers.filter((o) => matches(o, where)),
    },
    scenario: {
      findUnique: async ({ where, ...query }) => where.id === 's1' ? project(scenario(), query) : null,
      update: async ({ where, data, ...query }) => {
        if (where.id !== 's1') return null;
        cffCounter += Number(data?.cffCounter?.increment || 0);
        missionCounter += Number(data?.missionCounter?.increment || 0);
        return project(scenario(), query);
      },
    },
    firingUnit: {
      findMany: async () => [],
      findFirst: async ({ where }) => where.id === 'u1' && where.scenarioId === 's1'
        ? { id: 'u1', fireStationId: 'station-1' }
        : null,
    },
    firingPoint: {
      findFirst: async ({ where }) => where.id === 'fp1' && where.scenarioId === 's1' ? { id: 'fp1' } : null,
    },
    missionFiringPointSetup: {
      findUnique: async ({ where }) => {
        const identity = where?.missionId_firingPointId_firingUnitId;
        if (!identity) return null;
        const mission = missions.get(identity.missionId);
        const setup = mission?.firingPointSetups?.find((item) => (
          item.firingPointId === identity.firingPointId
          && item.firingUnitId === identity.firingUnitId
        ));
        return setup ? structuredClone(setup) : null;
      },
    },
    fireStation: {
      findMany: async () => scenario().fireStations,
      findUnique: async ({ where }) => scenario().fireStations.find((station) => station.id === where.id) || null,
    },
    fireMission: {
      findUnique: async ({ where, ...query }) => project(fullMission(missions.get(where.id)), query),
      findMany: async ({ where, ...query }) => [...missions.values()].filter((m) => matches(m, where)).map((m) => project(fullMission(m), query)),
      aggregate: async () => ({ _max: { cffNumber: missions.size } }),
      create: async ({ data }) => {
        const row = { id: `new-${missions.size}`, ...data };
        missions.set(row.id, row); writes.push('mission:create'); return fullMission(row);
      },
      update: async ({ where, data }) => {
        const row = missions.get(where.id); Object.assign(row, data); writes.push('mission:update'); return fullMission(row);
      },
    },
    missionRound: {
      findUnique: async ({ where }) => {
        const row = rounds.get(where.id);
        return row && { ...row, mission: fullMission(missions.get(row.missionId)) };
      },
      findFirst: async ({ where }) => [...rounds.values()].filter((r) => matches(r, where)).at(-1),
      create: async ({ data }) => {
        const row = { id: `r-new-${rounds.size}`, ...data }; rounds.set(row.id, row); writes.push('round:create'); return row;
      },
      update: async ({ where, data }) => {
        const row = rounds.get(where.id); Object.assign(row, data); writes.push('round:update'); return row;
      },
      delete: async ({ where }) => { writes.push('round:delete'); rounds.delete(where.id); return {}; },
      deleteMany: async ({ where }) => {
        const rows = [...rounds.values()].filter((round) => matches(round, where));
        rows.forEach((round) => rounds.delete(round.id));
        writes.push('round:deleteMany');
        return { count: rows.length };
      },
    },
    missionFireEvent: {
      findMany: async ({ where }) => [...fireEvents.values()]
        .filter((event) => matches(event, where))
        .map((event) => ({ id: event.id })),
      deleteMany: async ({ where }) => {
        const ids = new Set(where.id.in);
        ids.forEach((id) => fireEvents.delete(id));
        return { count: ids.size };
      },
    },
    missionRoundGunDispatch: {
      findMany: async () => [],
      deleteMany: async () => ({ count: 0 }),
    },
    observerMissionAlert: {
      create: async ({ data }) => {
        const row = {
          ...data,
          occurredAt: new Date(),
          fireStation: data.fireStationId
            ? scenario().fireStations.find((station) => station.id === data.fireStationId) || null
            : null,
        };
        observerMissionAlerts.set(row.id, row);
        writes.push('observer-alert:create');
        return structuredClone(row);
      },
      findUnique: async ({ where }) => structuredClone(observerMissionAlerts.get(where.id) || null),
      findMany: async () => [...observerMissionAlerts.values()].map((row) => structuredClone(row)),
    },
    gunlineCommand: {
      findMany: async () => [],
      update: async () => ({}),
    },
    auditLog: { create: async () => ({}) },
    $transaction: async (callback) => callback(prisma),
  };
  const modulePath = require.resolve('../../src/db/prisma');
  require.cache[modulePath] = { id: modulePath, filename: modulePath, loaded: true, exports: prisma };
  process.env.JWT_SECRET = 'observer-isolated-test-secret';
  const app = express();
  const server = http.createServer(app);
  const io = new Server(server);
  const { notifyObserverAccessChange, observerScenarioRoom } = require('../../src/socket/rooms');
  const { captureJsonResponse, installMutationEvents } = require('../../src/middleware/mutationEvents');
  app.use(express.json());
  app.use(captureJsonResponse);
  app.use((req, res, next) => {
    res.locals.scenarioRooms = new Set();
    req.io = {
      notifyObserverAccessChange: (id) => notifyObserverAccessChange(io, id),
      refreshObservers: (scenarioId, eventId) => io.to(observerScenarioRoom(scenarioId)).emit('observer:refresh', { scenarioId, eventId }),
      toUser(userId) {
        return { emit(name, payload) { events.push({ room: `user:${userId}`, name, payload }); } };
      },
      to(room) {
        res.locals.scenarioRooms.add(room);
        return { emit(name, payload) { events.push({ room, name, payload }); io.to(room).emit(name, payload); } };
      },
    };
    next();
  });
  app.use(installMutationEvents(prisma));
  app.use('/api/auth', require('../../src/routes/auth'));
  app.use('/api/missions', require('../../src/routes/missions'));
  app.use('/api/scenarios', require('../../src/routes/scenarios'));
  app.use('/api/observer', require('../../src/routes/observer'));
  app.use('/api/gunline', require('../../src/routes/gunline'));
  app.use('/api/compute', require('../../src/routes/computations'));
  app.use('/api/firing-tables', require('../../src/routes/firingTables'));
  app.use('/api', require('../../src/routes/stations'));
  app.use((error, req, res, next) => res.status(500).json({ error: error.message }));
  require('../../src/socket/handlers').setupSocketHandlers(io);
  const token = (id, claims = {}) => jwt.sign({ id, sid: `session-${id}`, role: users.get(id)?.role, ...claims }, process.env.JWT_SECRET);
  return { app, server, io, prisma, users, mappings, missions, rounds, fireEvents, revoked, writes, events, token,
    async start() { await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve)); return `http://127.0.0.1:${server.address().port}`; },
    async close() { await new Promise((resolve) => io.close(resolve)); },
  };
}

module.exports = { createObserverFixture };
