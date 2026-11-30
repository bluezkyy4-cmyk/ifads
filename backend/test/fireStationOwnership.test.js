const test = require('node:test');
const assert = require('node:assert/strict');
const {
  replaceFireStationOwners,
  resolveCreateStationOwnerIds,
  resolveFireStationMatchedUser,
} = require('../src/services/fireStationOwnership');

test('an FDO defaults Match to User to their own approved account', async () => {
  const client = { user: { findUnique: async ({ where }) => ({ id: where.id, role: 'FDO', status: 'APPROVED' }) } };
  assert.equal(await resolveFireStationMatchedUser(client, { id: 'fdo-1', role: 'FDO' }, ''), 'fdo-1');
});

test('ADMIN can match the same approved FDO or Computer to multiple FDC records', async () => {
  let lookups = 0;
  const client = {
    user: {
      findUnique: async ({ where }) => {
        lookups += 1;
        return { id: where.id, role: where.id.startsWith('fdo') ? 'FDO' : 'COMPUTER', status: 'APPROVED' };
      },
    },
  };
  assert.equal(await resolveFireStationMatchedUser(client, { id: 'admin-1', role: 'ADMIN' }, 'fdo-1'), 'fdo-1');
  assert.equal(await resolveFireStationMatchedUser(client, { id: 'admin-1', role: 'ADMIN' }, 'computer-1'), 'computer-1');
  assert.equal(lookups, 2);
});

test('ADMIN must select an approved FDO or Computer match', async () => {
  const client = { user: { findUnique: async () => null } };
  await assert.rejects(
    resolveFireStationMatchedUser(client, { id: 'admin-1', role: 'ADMIN' }, ''),
    /กรุณาเลือก Match to User/,
  );
  await assert.rejects(
    resolveFireStationMatchedUser(client, { id: 'admin-1', role: 'ADMIN' }, 'user-1'),
    /FDO หรือ COMPUTER ที่ APPROVED/,
  );
});

test('Computer-created FDC always matches the Computer account itself', async () => {
  const client = { user: { findUnique: async ({ where }) => ({ id: where.id, role: 'COMPUTER', status: 'APPROVED' }) } };
  assert.equal(
    await resolveFireStationMatchedUser(client, { id: 'computer-1', role: 'COMPUTER' }, 'fdo-1'),
    'computer-1'
  );
});

test('FDO may assign multiple approved FDO or Computer owners', async () => {
  const client = {
    user: {
      findUnique: async ({ where }) => ({
        id: where.id,
        role: where.id.startsWith('computer') ? 'COMPUTER' : 'FDO',
        status: 'APPROVED',
      }),
    },
  };
  assert.deepEqual(
    await resolveCreateStationOwnerIds(
      client,
      { id: 'fdo-1', role: 'FDO' },
      ['fdo-2', 'computer-1']
    ),
    ['fdo-2', 'computer-1']
  );
  assert.deepEqual(
    await resolveCreateStationOwnerIds(client, { id: 'fdo-1', role: 'FDO' }, []),
    ['fdo-1']
  );
});

test('FDO may remove one owner while retaining multiple other owners', async () => {
  let ownerIds = ['btryfdc', 'computer-1', 'petch'];
  const users = new Map([
    ['btryfdc', { id: 'btryfdc', username: 'btryfdc', displayName: 'นอย.472', role: 'FDO', status: 'APPROVED' }],
    ['computer-1', { id: 'computer-1', username: 'computer-1', displayName: 'Computer', role: 'COMPUTER', status: 'APPROVED' }],
    ['petch', { id: 'petch', username: 'petch', displayName: 'Petch', role: 'FDO', status: 'APPROVED' }],
  ]);
  const client = {
    $transaction: async (operation) => operation(client),
    user: { findUnique: async ({ where }) => users.get(where.id) || null },
    fireStationOwner: {
      findMany: async () => ownerIds.map((userId) => ({ userId })),
      deleteMany: async ({ where }) => {
        ownerIds = ownerIds.filter((userId) => where.userId?.notIn?.includes(userId));
        return { count: 1 };
      },
      create: async ({ data }) => {
        ownerIds.push(data.userId);
        return data;
      },
    },
    fireStation: {
      findUnique: async ({ include }) => {
        if (!include) return { id: 'fdc-472-1', scenarioId: 'scenario-1' };
        return {
          id: 'fdc-472-1',
          scenarioId: 'scenario-1',
          matchedUserId: null,
          firingUnits: [],
          ownerAssignments: ownerIds.map((userId) => ({ userId, user: users.get(userId) })),
        };
      },
      update: async () => ({ id: 'fdc-472-1' }),
    },
  };

  const station = await replaceFireStationOwners(client, {
    stationId: 'fdc-472-1',
    userIds: ['btryfdc', 'computer-1'],
    expectedUserIds: ['btryfdc', 'computer-1', 'petch'],
  });

  assert.deepEqual(station.ownerUserIds.sort(), ['btryfdc', 'computer-1']);
  assert.equal(ownerIds.includes('petch'), false);
});
