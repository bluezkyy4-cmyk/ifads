const test = require('node:test');
const assert = require('node:assert/strict');
const {
  buildObserverExecutionHistories,
  missionMatchesObserverMapping,
  publicObserverMission,
  ensureObserverMissionOwnership,
} = require('../src/services/observerAccess');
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

test('Observer execution history assigns stable # sequence per Unit + FP and scopes each Record', () => {
  const issuedOrderA = { firingUnitId: 'u1', firingPointId: 'fp1', warningOrder: 'ADJUST FIRE', roundsPerGun: 1 };
  const issuedOrderB = { firingUnitId: 'u2', firingPointId: 'fp2', warningOrder: 'ADJUST FIRE', roundsPerGun: 1 };
  const source = {
    ...mission,
    createdAt: '2026-11-27T01:00:00.000Z',
    updatedAt: '2026-11-27T02:20:00.000Z',
    fireOrder: issuedOrderB,
    firingPointSetups: [{
      firingUnitId: 'u1',
      firingPointId: 'fp1',
      controls: { issuedFireOrder: issuedOrderA },
      updatedAt: '2026-11-27T01:20:00.000Z',
      firingUnit: {
        id: 'u1', callSign: 'GUN-A', unitName: 'กองร้อย ก.', shortName: 'ร้อย.ก.',
        fireStation: { id: 'fdc1', callSign: 'FDC-A', unitName: 'ศอย.พัน.1' },
      },
      firingPoint: { id: 'fp1', name: 'FP 101' },
    }],
    rounds: [
      { id: 'r1', missionId: 'm1', firingUnitId: 'u1', firingPointId: 'fp1', roundSeq: 1, corrections: {}, firedAt: '2026-11-27T01:10:00.000Z' },
      { id: 'r2', missionId: 'm1', firingUnitId: 'u1', firingPointId: 'fp1', roundSeq: 2, corrections: {}, firedAt: '2026-11-27T01:12:00.000Z' },
      { id: 'r3', missionId: 'm1', firingUnitId: 'u2', firingPointId: 'fp2', roundSeq: 1, corrections: {}, firedAt: '2026-11-27T02:10:00.000Z' },
    ],
    fireEvents: [
      {
        id: 'e1', firingUnitId: 'u1', firingPointId: 'fp1', shotNumber: 1, firedAt: '2026-11-27T01:10:00.000Z',
        firingUnit: {
          id: 'u1', callSign: 'GUN-A', unitName: 'กองร้อย ก.', shortName: 'ร้อย.ก.',
          fireStation: { id: 'fdc1', callSign: 'FDC-A', unitName: 'ศอย.พัน.1' },
        },
        firingPoint: { id: 'fp1', name: 'FP 101' },
      },
      {
        id: 'e2', firingUnitId: 'u1', firingPointId: 'fp1', shotNumber: 2, firedAt: '2026-11-27T01:12:00.000Z',
        firingUnit: { id: 'u1', callSign: 'GUN-A', unitName: 'กองร้อย ก.', shortName: 'ร้อย.ก.' },
        firingPoint: { id: 'fp1', name: 'FP 101' },
      },
      {
        id: 'e3', firingUnitId: 'u2', firingPointId: 'fp2', shotNumber: 1, firedAt: '2026-11-27T02:10:00.000Z',
        firingUnit: {
          id: 'u2', callSign: 'GUN-B', unitName: 'กองร้อย ข.', shortName: 'ร้อย.ข.',
          fireStation: { id: 'fdc2', callSign: 'FDC-B', unitName: 'ศอย.พัน.2' },
        },
        firingPoint: { id: 'fp2', name: 'FP 202' },
      },
    ],
  };

  const histories = buildObserverExecutionHistories(source);
  assert.equal(histories.length, 2);
  assert.equal(histories[0].isCurrent, true);
  assert.equal(histories[0].sequence, 2);
  assert.equal(histories[0].executionKey, 'exact:u2:fp2');
  assert.equal(histories[0].fireStation.callSign, 'FDC-B');
  assert.deepEqual(histories[0].rounds.map((round) => round.id), ['r3']);

  const firstExecution = histories.find((history) => history.sequence === 1);
  assert.equal(firstExecution.executionKey, 'exact:u1:fp1');
  assert.equal(firstExecution.shotStart, 1);
  assert.equal(firstExecution.shotEnd, 2);
  assert.equal(firstExecution.recordCount, 2);
  assert.deepEqual(firstExecution.rounds.map((round) => round.id), ['r1', 'r2']);

  const summary = publicObserverMission(source);
  assert.equal(summary.executionCount, 2);
  assert.equal(summary.executionHistories, undefined);
  assert.deepEqual(summary.executionSummaries.map((history) => history.sequence), [2, 1]);

  const expanded = publicObserverMission(source, { includeExecutions: true });
  assert.equal(expanded.executionHistories.length, 2);
  assert.deepEqual(expanded.executionHistories[1].rounds.map((round) => round.id), ['r1', 'r2']);
});

test('Observer legacy history stays read-only when Unit + FP identity is incomplete', () => {
  const histories = buildObserverExecutionHistories({
    ...mission,
    rounds: [{ id: 'legacy-round', missionId: 'm1', firingUnitId: 'u1', firingPointId: null, roundSeq: 1, corrections: {}, firedAt: '2026-11-27T03:00:00.000Z' }],
    fireEvents: [],
    firingPointSetups: [],
  });
  assert.equal(histories.length, 1);
  assert.equal(histories[0].sequence, 1);
  assert.equal(histories[0].legacy, true);
  assert.equal(histories[0].readOnly, true);
  assert.equal(histories[0].status, 'LEGACY');
});

test('Observer pending results stay isolated inside the selected # Unit + FP', () => {
  const issuedOrderA = { firingUnitId: 'u1', firingPointId: 'fp1', warningOrder: 'ADJUST FIRE', roundsPerGun: 1 };
  const issuedOrderB = { firingUnitId: 'u2', firingPointId: 'fp2', warningOrder: 'ADJUST FIRE', roundsPerGun: 1 };
  const histories = buildObserverExecutionHistories({
    ...mission,
    cff: { ...mission.cff, warningOrder: 'ADJUST FIRE' },
    createdAt: '2026-11-27T01:00:00.000Z',
    updatedAt: '2026-11-27T02:00:00.000Z',
    fireOrder: issuedOrderB,
    firingPointSetups: [{
      firingUnitId: 'u1', firingPointId: 'fp1',
      controls: { issuedFireOrder: issuedOrderA },
      createdAt: '2026-11-27T01:00:00.000Z',
      updatedAt: '2026-11-27T01:30:00.000Z',
    }],
    rounds: [{
      id: 'observation-a1', missionId: 'm1', firingUnitId: 'u1', firingPointId: 'fp1', roundSeq: 1,
      corrections: { recordKind: 'observation', observedShotNumber: 1 }, ammo: { count: 0, roundLabel: '1' },
      firedAt: '2026-11-27T01:05:00.000Z',
    }],
    fireEvents: [
      { id: 'a1', firingUnitId: 'u1', firingPointId: 'fp1', shotNumber: 1, firedAt: '2026-11-27T01:05:00.000Z' },
      { id: 'a2', firingUnitId: 'u1', firingPointId: 'fp1', shotNumber: 2, firedAt: '2026-11-27T01:10:00.000Z' },
      { id: 'b1', firingUnitId: 'u2', firingPointId: 'fp2', shotNumber: 1, firedAt: '2026-11-27T02:00:00.000Z' },
    ],
  });
  const executionA = histories.find((history) => history.executionKey === 'exact:u1:fp1');
  const executionB = histories.find((history) => history.executionKey === 'exact:u2:fp2');
  assert.deepEqual(executionA.fireSignal.pendingObservationShots, [2]);
  assert.deepEqual(executionB.fireSignal.pendingObservationShots, [1]);
  assert.deepEqual(executionA.rounds.map((round) => round.id), ['observation-a1']);
  assert.deepEqual(executionB.rounds, []);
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
