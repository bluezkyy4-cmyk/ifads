const test = require('node:test');
const assert = require('node:assert/strict');
const { canAccessScenario } = require('../src/services/scenarioAccess');

test('COMMANDER can access every existing scenario without XO mapping', async () => {
  const prisma = {
    scenario: { findUnique: async ({ where }) => where.id === 'scenario-1' ? { id: 'scenario-1' } : null },
  };
  assert.equal(await canAccessScenario(prisma, { id: 'commander-1', role: 'COMMANDER' }, 'scenario-1'), true);
  assert.equal(await canAccessScenario(prisma, { id: 'commander-1', role: 'COMMANDER' }, 'missing'), false);
});
