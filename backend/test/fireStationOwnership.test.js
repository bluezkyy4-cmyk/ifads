const test = require('node:test');
const assert = require('node:assert/strict');
const {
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

test('non-admin FDC operators cannot assign a different account as station owner', async () => {
  const client = {
    user: {
      findUnique: async ({ where }) => ({ id: where.id, role: 'FDO', status: 'APPROVED' }),
    },
  };
  await assert.rejects(
    resolveCreateStationOwnerIds(
      client,
      { id: 'fdo-1', role: 'FDO' },
      ['fdo-2']
    ),
    (error) => error.status === 403 && error.code === 'FDC_OWNER_ASSIGNMENT_FORBIDDEN'
  );
  assert.deepEqual(
    await resolveCreateStationOwnerIds(client, { id: 'fdo-1', role: 'FDO' }, []),
    ['fdo-1']
  );
});
