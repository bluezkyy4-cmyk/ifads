const test = require('node:test');
const assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const path = require('node:path');
const { once } = require('node:events');
const { createObserverFixture } = require('./helpers/observerFixture');
// Reuse the client already installed by the frontend workspace.
const { io: connect } = createRequire(path.resolve(__dirname, '../../frontend/package.json'))('socket.io-client');
const { observerScenarioRoom, staffScenarioRoom, presenceRoom, userRoom } = require('../src/socket/rooms');

test('Observer sockets receive refresh signals and presence, never scenario payloads', { timeout: 10000 }, async (t) => {
  const fixture = createObserverFixture();
  const origin = await fixture.start();
  const clients = [];
  t.after(async () => { clients.forEach((client) => client.disconnect()); await fixture.close(); });
  async function client(id, claims = {}) {
    const socket = connect(origin, { auth: { token: fixture.token(id, claims) }, transports: ['websocket'], reconnection: false });
    clients.push(socket);
    await once(socket, 'connect');
    return socket;
  }
  const observer = await client('a', { role: 'ADMIN' });
  const staff = await client('staff');
  const received = [];
  observer.onAny((event, payload) => received.push({ event, payload }));
  assert.equal((await observer.emitWithAck('join:scenario', 's1')).ok, true);
  assert.equal((await staff.emitWithAck('join:scenario', 's1')).ok, true);
  const serverSocket = fixture.io.sockets.sockets.get(observer.id);
  assert.equal(serverSocket.user.role, 'OBSERVER', 'database role overrides the JWT claim');
  assert.equal(serverSocket.rooms.has('s1'), false);
  assert.equal(serverSocket.rooms.has(observerScenarioRoom('s1')), true);
  assert.equal(serverSocket.rooms.has(staffScenarioRoom('s1')), false);
  assert.equal(serverSocket.rooms.has(presenceRoom('s1')), true);
  const staffServerSocket = fixture.io.sockets.sockets.get(staff.id);
  assert.equal(staffServerSocket.rooms.has(staffScenarioRoom('s1')), true);
  const presence = received.filter((item) => item.event === 'presence:list').at(-1);
  assert.ok(presence.payload.users.some((user) => user.id === 'a'));

  const staffPayload = once(staff, 'cff:received');
  const refresh = once(observer, 'observer:refresh');
  for (const event of ['cff:received', 'round:added', 'round:updated', 'round:deleted', 'mission:status',
    'computation:done', 'chart:update', 'entity:changed', 'sync:required', 'fireorder:issued']) {
    fixture.io.to('s1').emit(event, { secret: 'OTHER-OBSERVER-CFF', missionId: 'm-b' });
  }
  fixture.io.to(observerScenarioRoom('s1')).emit('observer:refresh', { eventId: 'barrier', scenarioId: 's1' });
  assert.equal((await staffPayload)[0].secret, 'OTHER-OBSERVER-CFF');
  assert.deepEqual((await refresh)[0], { eventId: 'barrier', scenarioId: 's1' });
  assert.equal(JSON.stringify(received).includes('OTHER-OBSERVER-CFF'), false);
  assert.equal(JSON.stringify(received).includes('m-b'), false);
  assert.equal((await observer.emitWithAck('join:scenario', 's2')).ok, false);
  assert.equal((await observer.emitWithAck('join:scenario', 's1')).ok, true);

  fixture.users.set('admin', { id: 'admin', username: 'admin', displayName: 'Admin', role: 'ADMIN', status: 'APPROVED' });
  async function changeMapping(method, body) {
    const response = await fetch(`${origin}/api/observer/admin/users/mapping-a`, {
      method, headers: { Authorization: `Bearer ${fixture.token('admin')}`, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    assert.equal(response.status, 200, await response.text());
  }
  const remapped = once(observer, 'observer:access-changed');
  await changeMapping('PUT', { observerId: 'o2' });
  await remapped;
  assert.equal(fixture.mappings.get('a').observerId, 'o2');
  assert.deepEqual([...serverSocket.rooms].sort(), [observer.id, userRoom('a')].sort());
  assert.equal((await observer.emitWithAck('join:scenario', 's1')).ok, true);
  const accessChanged = once(observer, 'observer:access-changed');
  await changeMapping('DELETE');
  await accessChanged;
  assert.deepEqual([...serverSocket.rooms].sort(), [observer.id, userRoom('a')].sort());
  assert.equal((await observer.emitWithAck('join:scenario', 's1')).ok, false);

  await changeMapping('PUT', { active: true });
  assert.equal((await observer.emitWithAck('join:scenario', 's1')).ok, true);
  fixture.revoked.add('a');
  const disconnected = once(observer, 'disconnect');
  assert.equal((await observer.emitWithAck('join:scenario', 's1')).ok, false);
  await disconnected;

  fixture.users.get('b').status = 'SUSPENDED';
  const suspended = connect(origin, { auth: { token: fixture.token('b') }, transports: ['websocket'], reconnection: false });
  clients.push(suspended);
  assert.match((await once(suspended, 'connect_error'))[0].message, /not active/);
});
