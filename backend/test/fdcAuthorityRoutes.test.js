const test = require('node:test');
const assert = require('node:assert/strict');

const scenarioId = 'scenario-1';
const stations = new Map([
  ['fdc-higher', { id: 'fdc-higher', scenarioId }],
  ['fdc-left', { id: 'fdc-left', scenarioId }],
  ['fdc-right', { id: 'fdc-right', scenarioId }],
]);
const ownerships = new Map([
  ['fdo-left', ['fdc-left']],
]);
let transactionCalls = 0;

const prisma = {
  scenario: {
    findUnique: async ({ where }) => (where.id === scenarioId ? { id: scenarioId } : null),
  },
  fireStation: {
    findUnique: async ({ where }) => stations.get(String(where.id)) || null,
    findFirst: async ({ where }) => {
      const station = stations.get(String(where.id)) || null;
      return station && String(station.scenarioId) === String(where.scenarioId) ? station : null;
    },
    findMany: async () => [],
  },
  fireStationOwner: {
    findMany: async ({ where }) => (ownerships.get(String(where.userId)) || [])
      .map((fireStationId) => ({ fireStationId })),
  },
  fdcHierarchyEdge: {
    findMany: async () => [
      { parentFireStationId: 'fdc-higher', childFireStationId: 'fdc-left' },
      { parentFireStationId: 'fdc-higher', childFireStationId: 'fdc-right' },
    ],
  },
  $transaction: async (operation) => {
    transactionCalls += 1;
    return operation(prisma);
  },
};

const prismaPath = require.resolve('../src/db/prisma');
require.cache[prismaPath] = {
  id: prismaPath,
  filename: prismaPath,
  loaded: true,
  exports: prisma,
};

const stationsRouter = require('../src/routes/stations');
const gunlineRouter = require('../src/routes/gunline');

function routeHandler(router, path, method) {
  const layer = router.stack.find((candidate) => (
    candidate.route?.path === path && candidate.route.methods?.[method]
  ));
  assert.ok(layer, `Missing ${method.toUpperCase()} ${path}`);
  return layer.route.stack.at(-1).handle;
}

function responseRecorder() {
  return {
    statusCode: 200,
    body: null,
    locals: {},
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

function requestFor(user, overrides = {}) {
  return {
    user,
    params: {},
    body: {},
    io: { to: () => ({ emit() {} }), toUser: () => ({ emit() {} }) },
    ...overrides,
  };
}

test('station mutation route rejects a sibling Lower FDO and performs no write transaction', async () => {
  transactionCalls = 0;
  const handler = routeHandler(stationsRouter, '/stations/:id', 'put');
  const req = requestFor({ id: 'fdo-left', role: 'FDO', status: 'APPROVED' }, {
    params: { id: 'fdc-right' },
    body: { callSign: 'RIGHT', unitName: 'Right FDC' },
  });
  const res = responseRecorder();

  await handler(req, res);

  assert.equal(res.statusCode, 403);
  assert.equal(res.body.code, 'FDC_OPERATION_OUT_OF_SCOPE');
  assert.equal(transactionCalls, 0);
});

test('station delete route rejects an unmapped FDO before deleting the station', async () => {
  transactionCalls = 0;
  const handler = routeHandler(stationsRouter, '/stations/:id', 'delete');
  const req = requestFor({ id: 'fdo-unmapped', role: 'FDO', status: 'APPROVED' }, {
    params: { id: 'fdc-left' },
  });
  const res = responseRecorder();

  await handler(req, res);

  assert.equal(res.statusCode, 403);
  assert.equal(res.body.code, 'FDC_OPERATION_OUT_OF_SCOPE');
  assert.equal(transactionCalls, 0);
});

test('Firing Unit detach route rejects a sibling Lower FDO before changing assignments', async () => {
  transactionCalls = 0;
  const handler = routeHandler(stationsRouter, '/stations/:id/firing-units/:firingUnitId', 'delete');
  const req = requestFor({ id: 'fdo-left', role: 'FDO', status: 'APPROVED' }, {
    params: { id: 'fdc-right', firingUnitId: 'unit-right' },
    body: { expectedFiringUnitIds: ['unit-right'] },
  });
  const res = responseRecorder();

  await handler(req, res);

  assert.equal(res.statusCode, 403);
  assert.equal(res.body.code, 'FDC_OPERATION_OUT_OF_SCOPE');
  assert.equal(transactionCalls, 0);
});

test('single FIRE route applies the same DUAL FDC authority guard as READY and HOLD', async () => {
  transactionCalls = 0;
  const handler = routeHandler(gunlineRouter, '/status/fire', 'post');
  const req = requestFor({ id: 'fdo-left', role: 'FDO', status: 'APPROVED' }, {
    body: {
      scenarioId,
      missionId: 'mission-1',
      expectedFiringUnitId: 'unit-right',
      expectedFiringPointId: 'fp-right',
      fireStationId: 'fdc-right',
      simulationSurface: 'DUAL_CONTROL',
    },
  });
  const res = responseRecorder();

  await handler(req, res);

  assert.equal(res.statusCode, 403);
  assert.equal(res.body.code, 'FDC_OPERATION_OUT_OF_SCOPE');
  assert.equal(transactionCalls, 1);
});

test('DUAL single FIRE fails closed when the operator FDC is omitted', async () => {
  transactionCalls = 0;
  const handler = routeHandler(gunlineRouter, '/status/fire', 'post');
  const req = requestFor({ id: 'fdo-left', role: 'FDO', status: 'APPROVED' }, {
    body: {
      scenarioId,
      missionId: 'mission-1',
      expectedFiringUnitId: 'unit-left',
      expectedFiringPointId: 'fp-left',
      simulationSurface: 'DUAL_CONTROL',
    },
  });
  const res = responseRecorder();

  await handler(req, res);

  assert.equal(res.statusCode, 400);
  assert.equal(res.body.code, 'GUNLINE_FDC_REQUIRED');
  assert.equal(transactionCalls, 1);
});
