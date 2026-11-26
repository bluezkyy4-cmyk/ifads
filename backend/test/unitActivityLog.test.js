const test = require('node:test');
const assert = require('node:assert/strict');
const {
  classifyUnitActivity,
  resolveActivityContext,
  setupUnitIds,
  visibleUnitActivityWhere,
} = require('../src/services/unitActivityLog');

function request(path, method = 'POST', body = {}, role = 'OBSERVER') {
  return {
    originalUrl: path,
    method,
    body,
    user: { id: 'user-1', role },
    get: () => null,
    res: { locals: {} },
  };
}

test('observer correction is logged without correction amounts', () => {
  const req = request('/api/missions/m1/observer-records/2', 'PUT', {
    correction: { corrections: { direction: 100, range: 400 } },
  });
  const result = classifyUnitActivity(req, {});
  assert.deepEqual(result, ['CORRECTION_SAVED', 'บันทึกผลการแก้']);
  assert.equal(result.join(' ').includes('100'), false);
  assert.equal(result.join(' ').includes('400'), false);
});

test('observer paired-record endpoint follows the canonical saved result', () => {
  const observation = { corrections: { recordKind: 'observation' } };
  const correction = { corrections: { recordKind: 'correction', fireType: 'ปรับการยิง' } };
  const req = request('/api/missions/m1/observer-records/7', 'PUT');
  assert.deepEqual(classifyUnitActivity(req, { observationRound: observation, correctionRound: null }), ['OBSERVATION_SAVED', 'บันทึกผลการตรวจ']);
  assert.deepEqual(classifyUnitActivity(req, { observationRound: null, correctionRound: correction }), ['CORRECTION_SAVED', 'บันทึกผลการแก้']);
  assert.deepEqual(classifyUnitActivity(req, { observationRound: observation, correctionRound: correction }), ['OBSERVER_PAIRED_RECORD_SAVED', 'บันทึกผลการตรวจและผลการแก้']);
});

test('Gun and FDO fire routes are recorded as fired', () => {
  assert.deepEqual(
    classifyUnitActivity(request('/api/gunline/commands/c1/fire', 'POST', {}, 'GUN'), { status: 'READY' }),
    ['GUN_FIRE_CONFIRMED', 'ยิงไปแล้ว'],
  );
  assert.deepEqual(
    classifyUnitActivity(request('/api/gunline/status/fire', 'POST', {}, 'FDO'), { ok: true }),
    ['GUN_FIRE_CONFIRMED', 'ยิงไปแล้ว'],
  );
});

test('background worksheet sync and idempotent dispatch are ignored', () => {
  const sync = request('/api/missions/m1/firing-sheets', 'POST');
  sync.get = (name) => name === 'x-fdc-background-sync' ? 'worksheet' : null;
  assert.equal(classifyUnitActivity(sync, {}), null);
  assert.equal(classifyUnitActivity(request('/api/missions/m1/firing-sheets/s1/rounds/r1/gun-dispatch'), { idempotent: true }), null);
});

test('issued mission relationship uses only setups with a Fire Order', () => {
  assert.deepEqual(setupUnitIds({ firingPointSetups: [
    { firingUnitId: 'u-unissued', controls: {} },
    { firingUnitId: 'u-1', controls: { issuedFireOrder: { targetNumber: 'AA1001' } } },
    { firingUnitId: 'u-1', controls: { fireOrder: { targetNumber: 'AA1001' } } },
    { controls: { issuedFireOrder: { computationSnapshot: { controls: { selectedFiringUnitId: 'u-2' } } } } },
  ] }), ['u-1', 'u-2']);
});

test('one request resolves to one operational action', () => {
  assert.deepEqual(
    classifyUnitActivity(request('/api/missions/m1/fire-order', 'PUT', { fireOrder: {} }, 'FDO'), {}),
    ['FIRE_ORDER_ISSUED', 'ออกคำสั่งยิง'],
  );
});

test('mission-link records remain internal and are excluded from Activity Log queries', () => {
  assert.deepEqual(visibleUnitActivityWhere(), {
    actionCode: { notIn: ['MISSION_LINKED'] },
  });
});

test('Firing Point scope follows every active Unit, never its creator', async () => {
  const prisma = {
    firingUnit: { findMany: async () => [
      { id: 'creator', unitName: 'CREATOR', activeFiringPointId: null },
      { id: 'u1', unitName: 'UNIT 1', activeFiringPointId: 'fp1' },
      { id: 'u2', unitName: 'UNIT 2', activeFiringPointId: 'fp1' },
    ] },
    firingPoint: { findMany: async () => [{ id: 'fp1', name: 'FP ALPHA' }] },
    observer: { findMany: async () => [] },
  };
  const context = await resolveActivityContext(
    prisma,
    request('/api/stations/firing-points/fp1', 'PUT', {}, 'FDO'),
    { id: 'fp1', scenarioId: 's1', firingUnitId: 'creator' },
  );
  assert.deepEqual(context.scopes.map((scope) => scope.firingUnitId), ['u1', 'u2']);
});
