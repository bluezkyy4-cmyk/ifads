const test = require('node:test');
const assert = require('node:assert/strict');
const {
  normalizeUnitFpCffContext,
  resolveUnitFpCffContext,
} = require('../src/services/unitFpCffContext');

function contextClient({ unitScenarioId = 'scenario-1', pointScenarioId = 'scenario-1' } = {}) {
  return {
    firingUnit: {
      findFirst: async ({ where }) => (
        where.id === 'unit-1' && where.scenarioId === unitScenarioId ? { id: where.id } : null
      ),
    },
    firingPoint: {
      findFirst: async ({ where }) => (
        where.id === 'fp-shared' && where.scenarioId === pointScenarioId ? { id: where.id } : null
      ),
    },
    missionFiringPointSetup: {
      findUnique: async () => {
        throw new Error('pre-issue context must not query Fire Mission Processing setup');
      },
    },
  };
}

test('resolves the pre-issue identity in Unit + FP + CFF order without a setup', async () => {
  const context = await resolveUnitFpCffContext(
    contextClient(),
    { id: 'cff-63', scenarioId: 'scenario-1' },
    { firingUnitId: 'unit-1', firingPointId: 'fp-shared' },
  );

  assert.deepEqual(Object.keys(context), ['firingUnitId', 'firingPointId', 'missionId']);
  assert.deepEqual(context, {
    firingUnitId: 'unit-1',
    firingPointId: 'fp-shared',
    missionId: 'cff-63',
  });
});

test('normalizes only Unit + FP + CFF and never leaks round execution fields', () => {
  const context = normalizeUnitFpCffContext(
    { id: 'cff-63' },
    { firingUnitId: 'unit-1', firingPointId: 'fp-shared', executionId: 'round-only' },
  );

  assert.deepEqual(context, {
    firingUnitId: 'unit-1',
    firingPointId: 'fp-shared',
    missionId: 'cff-63',
  });
  assert.equal(Object.hasOwn(context, 'executionId'), false);
});

test('accepts a shared FP independently of its administrative firing unit', async () => {
  const context = await resolveUnitFpCffContext(
    contextClient(),
    { id: 'cff-63', scenarioId: 'scenario-1' },
    { firingUnitId: 'unit-1', firingPointId: 'fp-shared' },
  );

  assert.equal(context.firingUnitId, 'unit-1');
  assert.equal(context.firingPointId, 'fp-shared');
});

test('rejects partial or cross-Scenario Unit + FP context', async () => {
  await assert.rejects(
    resolveUnitFpCffContext(
      contextClient(),
      { id: 'cff-63', scenarioId: 'scenario-1' },
      { firingUnitId: 'unit-1' },
    ),
    { code: 'UNIT_FP_CFF_CONTEXT_REQUIRED' },
  );

  await assert.rejects(
    resolveUnitFpCffContext(
      contextClient({ pointScenarioId: 'scenario-2' }),
      { id: 'cff-63', scenarioId: 'scenario-1' },
      { firingUnitId: 'unit-1', firingPointId: 'fp-shared' },
    ),
    { code: 'UNIT_FP_CFF_CONTEXT_INVALID' },
  );
});
