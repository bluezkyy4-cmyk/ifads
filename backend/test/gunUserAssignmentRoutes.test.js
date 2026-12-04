const test = require('node:test');
const assert = require('node:assert/strict');

const targetScenarioId = 'scenario-target';
const previousScenarioId = 'scenario-previous';
const targetUnitId = 'unit-target';
const previousUnitId = 'unit-previous';
const gunUserId = 'gun-user-mapped';
const unmappedGunUserId = 'gun-user-unmapped';

const mappingsByUser = new Map();
let gunMappingCreateCalls = 0;

function mappedUser() {
  const mapping = mappingsByUser.get(gunUserId);
  return {
    id: gunUserId,
    username: 'mapped.gun',
    displayName: 'Mapped Gun',
    role: 'GUN',
    status: 'APPROVED',
    gunlineDeviceMappings: mapping ? [{
      ...mapping,
      scenario: { id: mapping.scenarioId, name: mapping.scenarioId === targetScenarioId ? 'Target' : 'Previous' },
      firingUnit: {
        id: mapping.firingUnitId,
        callSign: mapping.firingUnitId === targetUnitId ? 'TARGET' : 'PREVIOUS',
        unitName: mapping.firingUnitId === targetUnitId ? 'Target Unit' : 'Previous Unit',
        shortName: mapping.firingUnitId === targetUnitId ? 'TGT' : 'PREV',
      },
    }] : [],
  };
}

function unmappedUser() {
  return {
    id: unmappedGunUserId,
    username: 'unmapped.gun',
    displayName: 'Unmapped Gun',
    role: 'GUN',
    status: 'APPROVED',
    gunlineDeviceMappings: [],
  };
}

function publicMapping(mapping) {
  if (!mapping) return null;
  return {
    ...mapping,
    user: {
      id: gunUserId,
      username: 'mapped.gun',
      displayName: 'Mapped Gun',
      role: 'GUN',
      status: 'APPROVED',
    },
  };
}

const prisma = {
  scenario: {
    findUnique: async ({ where }) => (where.id === targetScenarioId ? { id: targetScenarioId } : null),
  },
  firingUnit: {
    findUnique: async ({ where }) => (where.id === targetUnitId ? {
      id: targetUnitId,
      scenarioId: targetScenarioId,
      gunCount: 6,
      unitName: 'Target Unit',
      callSign: 'TARGET',
    } : null),
  },
  user: {
    findMany: async ({ where }) => {
      if (where?.role === 'ADMIN') return [];
      return [mappedUser(), unmappedUser()];
    },
    findUnique: async ({ where }) => {
      if (where.id === gunUserId) return mappedUser();
      if (where.id === unmappedGunUserId) return unmappedUser();
      if (where.id === 'pending-gun') {
        return {
          id: 'pending-gun',
          username: 'pending.gun',
          displayName: 'Pending Gun',
          role: 'GUN',
          requestedRole: 'GUN',
          status: 'PENDING',
        };
      }
      return null;
    },
    update: async ({ where, data }) => ({
      id: where.id,
      username: data.username || (where.id === gunUserId ? 'mapped.gun' : 'pending.gun'),
      displayName: data.displayName || (where.id === gunUserId ? 'Mapped Gun' : 'Pending Gun'),
      requestedRole: data.requestedRole ?? 'GUN',
      role: data.role,
      status: data.status,
      reviewNote: data.reviewNote,
      reviewedAt: data.reviewedAt,
      createdAt: new Date('2026-12-04T00:00:00.000Z'),
      updatedAt: new Date('2026-12-04T00:00:00.000Z'),
      reviewedBy: null,
      authSessions: [],
      gunlineDeviceMappings: where.id === gunUserId && mappingsByUser.has(gunUserId)
        ? [publicMapping(mappingsByUser.get(gunUserId))]
        : [],
      xoUserMappings: [],
      observerUserMappings: [],
      _count: { authSessions: 0 },
    }),
    count: async () => 0,
  },
  gunlineDeviceMapping: {
    findMany: async ({ where }) => Array.from(mappingsByUser.values())
      .filter((mapping) => mapping.scenarioId === where.scenarioId && mapping.active)
      .map(publicMapping),
    findUnique: async ({ where }) => {
      if (where.userId) return mappingsByUser.get(String(where.userId)) || null;
      const key = where.scenarioId_firingUnitId_gunNumber;
      if (!key) return null;
      return Array.from(mappingsByUser.values()).find((mapping) => (
        mapping.scenarioId === key.scenarioId
        && mapping.firingUnitId === key.firingUnitId
        && mapping.gunNumber === key.gunNumber
      )) || null;
    },
    update: async ({ where, data }) => {
      const current = Array.from(mappingsByUser.values()).find((mapping) => mapping.id === where.id);
      const updated = { ...current, ...data };
      mappingsByUser.set(updated.userId, updated);
      return publicMapping(updated);
    },
    create: async ({ data }) => {
      gunMappingCreateCalls += 1;
      const created = { id: `mapping-${data.userId}`, ...data };
      mappingsByUser.set(data.userId, created);
      return publicMapping(created);
    },
    delete: async ({ where }) => {
      const current = Array.from(mappingsByUser.values()).find((mapping) => mapping.id === where.id);
      if (current) mappingsByUser.delete(current.userId);
      return current;
    },
    deleteMany: async ({ where }) => {
      const existed = mappingsByUser.delete(String(where.userId));
      return { count: existed ? 1 : 0 };
    },
  },
  xoUserMapping: {
    create: async () => { throw new Error('unexpected XO mapping create'); },
    deleteMany: async () => ({ count: 0 }),
  },
  observer: {
    create: async () => { throw new Error('unexpected Observer create'); },
  },
  observerUserMapping: {
    create: async () => { throw new Error('unexpected Observer mapping create'); },
    deleteMany: async () => ({ count: 0 }),
  },
  authSession: { updateMany: async () => ({ count: 0 }) },
  auditLog: { create: async () => ({ id: 'audit' }) },
  $transaction: async (operation) => operation(prisma),
};

const prismaPath = require.resolve('../src/db/prisma');
require.cache[prismaPath] = {
  id: prismaPath,
  filename: prismaPath,
  loaded: true,
  exports: prisma,
};

const gunlineRouter = require('../src/routes/gunline');
const authRouter = require('../src/routes/auth');

function routeHandler(router, path, method) {
  const layer = router.stack.find((candidate) => candidate.route?.path === path && candidate.route.methods?.[method]);
  assert.ok(layer, `Missing ${method.toUpperCase()} ${path}`);
  return layer.route.stack.at(-1).handle;
}

function responseRecorder() {
  return {
    statusCode: 200,
    body: null,
    status(statusCode) {
      this.statusCode = statusCode;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

function ioRecorder() {
  return {
    to: () => ({ emit() {} }),
    toUser: () => ({ emit() {} }),
    notifyObserverAccessChange() {},
  };
}

test.beforeEach(() => {
  mappingsByUser.clear();
  mappingsByUser.set(gunUserId, {
    id: 'mapping-existing',
    userId: gunUserId,
    scenarioId: previousScenarioId,
    firingUnitId: previousUnitId,
    gunNumber: 2,
    active: true,
  });
  gunMappingCreateCalls = 0;
});

test('FDO sees every approved Gun User even when a user is mapped in another Scenario', async () => {
  const handler = routeHandler(gunlineRouter, '/assignments', 'get');
  const req = {
    user: { id: 'fdo-user', role: 'FDO' },
    query: { scenarioId: targetScenarioId, firingUnitId: targetUnitId },
  };
  const res = responseRecorder();

  await handler(req, res);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.users.map((user) => user.id), [gunUserId, unmappedGunUserId]);
  assert.equal(res.body.users[0].mapping.scenarioId, previousScenarioId);
});

test('FDO assignment atomically moves a Gun User from another Scenario', async () => {
  const handler = routeHandler(gunlineRouter, '/assignments', 'put');
  const req = {
    user: { id: 'fdo-user', role: 'FDO' },
    body: {
      scenarioId: targetScenarioId,
      firingUnitId: targetUnitId,
      gunNumber: 4,
      userId: gunUserId,
    },
    headers: {},
    io: ioRecorder(),
  };
  const res = responseRecorder();

  await handler(req, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.assignment.scenarioId, targetScenarioId);
  assert.equal(res.body.assignment.firingUnitId, targetUnitId);
  assert.equal(res.body.assignment.gunNumber, 4);
  assert.equal(mappingsByUser.size, 1);
});

test('GUN approval ignores supplied Scenario mapping and creates no gun assignment', async () => {
  const handler = routeHandler(authRouter, '/admin/users/:id/approve', 'post');
  const req = {
    user: { id: 'admin-user', role: 'ADMIN' },
    params: { id: 'pending-gun' },
    body: {
      role: 'GUN',
      mapping: { scenarioId: targetScenarioId, firingUnitId: targetUnitId, gunNumber: 1 },
    },
    headers: {},
    io: ioRecorder(),
  };
  const res = responseRecorder();

  await handler(req, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.user.role, 'GUN');
  assert.equal(gunMappingCreateCalls, 0);
});

test('editing a GUN account preserves its Unit Detail assignment and ignores Scenario mapping input', async () => {
  const handler = routeHandler(authRouter, '/admin/users/:id', 'put');
  const req = {
    user: { id: 'admin-user', role: 'ADMIN', sessionId: 'admin-session' },
    params: { id: gunUserId },
    body: {
      username: 'mapped.gun',
      displayName: 'Mapped Gun Updated',
      password: '',
      role: 'GUN',
      requestedRole: 'GUN',
      status: 'APPROVED',
      reviewNote: '',
      mapping: { scenarioId: targetScenarioId, firingUnitId: targetUnitId, gunNumber: 6 },
    },
    headers: {},
    io: ioRecorder(),
  };
  const res = responseRecorder();

  await handler(req, res);

  assert.equal(res.statusCode, 200);
  assert.equal(mappingsByUser.get(gunUserId).scenarioId, previousScenarioId);
  assert.equal(mappingsByUser.get(gunUserId).firingUnitId, previousUnitId);
  assert.equal(mappingsByUser.get(gunUserId).gunNumber, 2);
});
