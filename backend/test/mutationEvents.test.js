const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { buildMutationEvent, installMutationEvents } = require('../src/middleware/mutationEvents');

function request(overrides = {}) {
  const req = {
    method: 'PUT',
    baseUrl: '/api/scenarios',
    originalUrl: '/api/scenarios/scenario-1',
    body: {},
    params: { id: 'scenario-1' },
    query: {},
    user: null,
    ...overrides,
  };
  req.res = { locals: {} };
  return req;
}

test('builds a precise scenario mutation event', () => {
  const event = buildMutationEvent(request(), { id: 'scenario-1' }, new Date('2026-11-10T00:00:00.000Z'));
  assert.ok(event.eventId);
  assert.equal(event.scenarioId, 'scenario-1');
  assert.equal(event.entityType, 'scenario');
  assert.equal(event.entityId, 'scenario-1');
  assert.equal(event.action, 'updated');
  assert.equal(event.at, '2026-11-10T00:00:00.000Z');
});

test('classifies Observer updates as observer entity changes', () => {
  const event = buildMutationEvent(request({
    baseUrl: '/api',
    originalUrl: '/api/observers/observer-1',
    params: { id: 'observer-1' },
  }), { id: 'observer-1', scenarioId: 'scenario-1' });
  assert.equal(event.entityType, 'observer');
  assert.equal(event.entityId, 'observer-1');
  assert.equal(event.scenarioId, 'scenario-1');
});

test('emits entity:changed and compatibility sync:required after a successful save', async () => {
  const emitted = [];
  const res = new EventEmitter();
  res.statusCode = 200;
  res.locals = { responseBody: { id: 'scenario-1' } };
  const req = request({
    io: {
      to(room) {
        return { emit: (name, payload) => emitted.push({ room, name, payload }) };
      },
    },
  });
  req.res = res;
  installMutationEvents({})(req, res, () => {});
  res.emit('finish');
  assert.deepEqual(emitted.map((row) => row.name), ['entity:changed', 'sync:required']);
  assert.equal(emitted[0].room, 'scenario-1');
  assert.equal(emitted[0].payload.eventId, emitted[1].payload.eventId);
});

test('Observer invalidation receives only scenario id and shared event id', () => {
  const events = [];
  const refreshes = [];
  const res = new EventEmitter();
  res.statusCode = 200;
  res.locals = { responseBody: { id: 'private-mission', scenarioId: 'scenario-1', cff: { private: true } } };
  const req = request({ baseUrl: '/api/missions', originalUrl: '/api/missions/private-mission/cff',
    params: { id: 'private-mission' }, io: {
      to: () => ({ emit: (name, payload) => events.push(payload) }),
      refreshObservers: (...args) => refreshes.push(args),
    } });
  req.res = res;
  installMutationEvents({})(req, res, () => {});
  res.emit('finish');
  assert.deepEqual(refreshes, [['scenario-1', events[0].eventId]]);
  assert.equal(JSON.stringify(refreshes).includes('private-mission'), false);
});

test('personal chart visibility mutations do not broadcast scenario refreshes', () => {
  const emitted = [];
  const res = new EventEmitter();
  res.statusCode = 200;
  res.locals = {
    responseBody: { scenarioId: 'scenario-1', entityType: 'MISSION', entityId: 'mission-1', hidden: true },
    suppressScenarioBroadcast: true,
  };
  const req = request({
    originalUrl: '/api/scenarios/scenario-1/chart-visibility',
    params: { id: 'scenario-1' },
    io: { to: () => ({ emit: (...args) => emitted.push(args) }) },
  });
  req.res = res;
  installMutationEvents({})(req, res, () => {});
  res.emit('finish');
  assert.deepEqual(emitted, []);
});

