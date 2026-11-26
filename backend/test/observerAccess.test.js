const test = require('node:test');
const assert = require('node:assert/strict');
const { missionMatchesObserverMapping, publicObserverMission, ensureObserverMissionOwnership } = require('../src/services/observerAccess');
const { authorizeObserverRoute } = require('../src/middleware/observerRoutePolicy');

const mapping = { active: true, scenarioId: 's1', observerId: 'o1' };
const mission = { id: 'm1', scenarioId: 's1', cff: { observerId: 'o1' } };
function response() {
  return { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
}

test('ownership rejects missing, conflicting, inactive, and cross-scenario mappings', () => {
  assert.equal(missionMatchesObserverMapping(mission, mapping), true);
  assert.equal(missionMatchesObserverMapping({ ...mission, cff: { observer: { id: 'o1' } } }, mapping), true);
  for (const cff of [null, {}, { observerId: 'o2' }, { observerId: 'o1', observer: { id: 'o2' } }]) {
    assert.equal(missionMatchesObserverMapping({ ...mission, cff }, mapping), false);
  }
  assert.equal(missionMatchesObserverMapping(mission, { ...mapping, scenarioId: 's2' }), false);
  assert.equal(missionMatchesObserverMapping(mission, { ...mapping, active: false }), false);
  assert.equal(missionMatchesObserverMapping(mission, null), false);
});

test('hidden missions and missing missions have the same response', async () => {
  const req = { user: { role: 'OBSERVER', id: 'u1' } };
  const responses = [];
  for (const row of [null, { ...mission, cff: { observerId: 'o2' } }, { ...mission, scenarioId: 's2' }]) {
    const res = response();
    const prisma = { observerUserMapping: { findUnique: async () => mapping }, fireMission: { findUnique: async () => row } };
    assert.equal((await ensureObserverMissionOwnership(prisma, req, res, 'm1')).allowed, false);
    responses.push([res.statusCode, res.body]);
  }
  assert.deepEqual(responses, Array(3).fill([404, { error: 'Mission not found' }]));
});

test('Observer mission projection omits reports and computed round data', () => {
  const result = publicObserverMission({ ...mission,
    fireOrder: { secret: true, computationSnapshot: { controls: { firingPointId: 'fp1', selectedFiringUnitId: 'u1' } } },
    computedData: { secret: true }, firingPointSetups: [{ missionId: 'other' }],
    rounds: [{ id: 'r1', firingPointId: 'fp1', firingUnitId: 'u1', corrections: {}, computed: { secret: true } }] });
  assert.equal(result.fireOrder, undefined);
  assert.equal(result.computedData, undefined);
  assert.deepEqual(result.rounds, [{ id: 'r1', firingPointId: 'fp1', firingUnitId: 'u1', corrections: {} }]);
  assert.equal(result.fireSignal.canSubmitCorrection, false);
  assert.equal(result.fireSignal.requiredShotNumber, 1);
});

test('route policy defaults to deny, accepts HEAD and standard route casing, and leaves staff unchanged', () => {
  for (const [method, path, allowed] of [
    ['GET', '/api/missions/scenario/s1', true], ['HEAD', '/api/missions/m1', true],
    ['GET', '/API/MISSIONS/m1/?x=1', true], ['PUT', '/api/missions/rounds/r1', true],
    ['PUT', '/api/missions/m1/observer-records/9', true],
    ['GET', '/api/observer-fire-alerts/pending', true],
    ['POST', '/api/observer-fire-alerts/acknowledge', true],
    ['DELETE', '/api/observer-fire-alerts/acknowledge', false],
    ['GET', '/api/missions/m1/firing-sheets', false], ['GET', '/api/gunline/status?scenarioId=s1', false],
    ['GET', '/api/scenarios/s1/met-records', false], ['POST', '/api/compute/chart-data', false],
    ['GET', '/api/future-report', false], ['DELETE', '/api/missions/m1', false],
  ]) {
    const res = response();
    let next = false;
    authorizeObserverRoute({ method, originalUrl: path, user: { role: 'OBSERVER' } }, res, () => { next = true; });
    assert.equal(next, allowed, `${method} ${path}`);
    if (!allowed) assert.equal(res.statusCode, 403);
  }
  for (const role of ['ADMIN', 'FDO', 'COMMANDER', 'COMPUTER', 'HCO', 'GUN', 'XO']) {
    let next = false;
    authorizeObserverRoute({ method: 'GET', originalUrl: '/api/report', user: { role } }, response(), () => { next = true; });
    assert.equal(next, true);
  }
});
