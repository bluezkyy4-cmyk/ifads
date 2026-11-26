const test = require('node:test');
const assert = require('node:assert/strict');
const { notifyAdminUsersChanged } = require('../src/services/adminUserNotifications');

test('notifies approved admins with the current pending count', async () => {
  const emitted = [];
  const prisma = {
    user: {
      findMany: async (query) => {
        assert.deepEqual(query.where, { role: 'ADMIN', status: 'APPROVED' });
        return [{ id: 'admin-1' }, { id: 'admin-2' }];
      },
      count: async (query) => {
        assert.deepEqual(query.where, { status: 'PENDING' });
        return 3;
      },
    },
  };
  const io = {
    toUser: (userId) => ({
      emit: (name, payload) => emitted.push({ userId, name, payload }),
    }),
  };

  const event = await notifyAdminUsersChanged({
    prisma,
    io,
    action: 'registered',
    userId: 'pending-1',
    status: 'PENDING',
  });

  assert.equal(event.pendingCount, 3);
  assert.equal(event.action, 'registered');
  assert.deepEqual(emitted.map((item) => [item.userId, item.name]), [
    ['admin-1', 'admin:users-changed'],
    ['admin-2', 'admin:users-changed'],
  ]);
  assert.equal(emitted.every((item) => item.payload.pendingCount === 3), true);
});

test('notification failure does not fail the account mutation path', async () => {
  const errors = [];
  const event = await notifyAdminUsersChanged({
    prisma: {
      user: {
        findMany: async () => { throw new Error('database unavailable'); },
        count: async () => 0,
      },
    },
    io: { toUser: () => ({ emit() {} }) },
    action: 'updated',
    logger: { error: (...args) => errors.push(args) },
  });

  assert.equal(event, null);
  assert.equal(errors.length, 1);
});
