const test = require('node:test');
const assert = require('node:assert/strict');
const {
  listEntityNodeDismissals,
  normalizeEntityNodeKey,
  setEntityNodeDismissal,
} = require('../src/services/entityNodeDismissals');

test('Entity node dismissal accepts only stable Entity projection keys', () => {
  assert.equal(normalizeEntityNodeKey('fp:orphan:missing-fp'), 'fp:orphan:missing-fp');
  assert.equal(normalizeEntityNodeKey('tgt:position:position-1'), 'tgt:position:position-1');
  assert.equal(normalizeEntityNodeKey('observer:abc_123'), 'observer:abc_123');
  assert.equal(normalizeEntityNodeKey('setup:setup-1'), '');
  assert.equal(normalizeEntityNodeKey('../tgt:mission-1'), '');
});

test('Entity node dismissals stay scoped to one User and Scenario', async () => {
  const calls = [];
  const client = {
    entityNodeDismissal: {
      findMany: async (query) => {
        calls.push(['findMany', query]);
        return [{ nodeKey: 'fp:orphan:missing-fp' }, { nodeKey: 'fp:orphan:missing-fp' }, { nodeKey: 'bad key' }];
      },
    },
  };
  const result = await listEntityNodeDismissals(client, 'user-1', 'scenario-1');
  assert.deepEqual(result, ['fp:orphan:missing-fp']);
  assert.deepEqual(calls[0][1].where, { userId: 'user-1', scenarioId: 'scenario-1' });
});

test('Entity node dismissal upserts hide and deletes undo idempotently', async () => {
  const calls = [];
  const client = {
    entityNodeDismissal: {
      upsert: async (query) => calls.push(['upsert', query]),
      deleteMany: async (query) => calls.push(['deleteMany', query]),
    },
  };
  const hidden = await setEntityNodeDismissal(client, {
    userId: 'user-1', scenarioId: 'scenario-1', nodeKey: 'tgt:mission-1', dismissed: true,
  });
  const shown = await setEntityNodeDismissal(client, {
    userId: 'user-1', scenarioId: 'scenario-1', nodeKey: 'tgt:mission-1', dismissed: false,
  });
  assert.deepEqual(hidden, { scenarioId: 'scenario-1', nodeKey: 'tgt:mission-1', dismissed: true });
  assert.deepEqual(shown, { scenarioId: 'scenario-1', nodeKey: 'tgt:mission-1', dismissed: false });
  assert.equal(calls[0][0], 'upsert');
  assert.deepEqual(calls[0][1].where.userId_scenarioId_nodeKey, {
    userId: 'user-1', scenarioId: 'scenario-1', nodeKey: 'tgt:mission-1',
  });
  assert.equal(calls[1][0], 'deleteMany');
});

test('Entity node dismissal rejects invalid payloads before persistence', async () => {
  const client = { entityNodeDismissal: { upsert: async () => assert.fail('must not persist') } };
  await assert.rejects(
    setEntityNodeDismissal(client, {
      userId: 'user-1', scenarioId: 'scenario-1', nodeKey: 'bad key', dismissed: true,
    }),
    (error) => error.code === 'INVALID_ENTITY_NODE_DISMISSAL' && error.status === 400,
  );
});
