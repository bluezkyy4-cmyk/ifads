const test = require('node:test');
const assert = require('node:assert/strict');
const {
  allocateNextCffNumber,
  allocateNextTargetNumber,
  runSerializableTransactionWithRetry,
} = require('../src/services/missionNumbering');

test('allocates CFF from the counter returned by the atomic update', async () => {
  const calls = [];
  const client = {
    scenario: {
      update: async (input) => {
        calls.push(input);
        return { cffCounter: 18 };
      },
    },
  };

  assert.equal(await allocateNextCffNumber(client, 'scenario-1'), 18);
  assert.deepEqual(calls[0], {
    where: { id: 'scenario-1' },
    data: { cffCounter: { increment: 1 } },
    select: { cffCounter: true },
  });
});

test('allocates TGT from the pre-increment value returned by the atomic update', async () => {
  const client = {
    scenario: {
      update: async () => ({ targetPrefix: 'AA', missionCounter: 1043 }),
    },
  };

  assert.equal(await allocateNextTargetNumber(client, 'scenario-1'), 'AA1042');
});

test('retries serializable conflicts and returns the committed result', async () => {
  let attempts = 0;
  const client = {
    $transaction: async (operation, options) => {
      attempts += 1;
      assert.deepEqual(options, { isolationLevel: 'Serializable' });
      if (attempts < 3) throw Object.assign(new Error('write conflict'), { code: 'P2034' });
      return operation({ attempt: attempts });
    },
  };

  const result = await runSerializableTransactionWithRetry(client, async (tx) => tx.attempt);
  assert.equal(result, 3);
  assert.equal(attempts, 3);
});

test('does not retry non-transaction failures', async () => {
  let attempts = 0;
  const client = {
    $transaction: async () => {
      attempts += 1;
      throw Object.assign(new Error('duplicate'), { code: 'P2002' });
    },
  };

  await assert.rejects(
    runSerializableTransactionWithRetry(client, async () => null),
    (error) => error.code === 'P2002',
  );
  assert.equal(attempts, 1);
});
