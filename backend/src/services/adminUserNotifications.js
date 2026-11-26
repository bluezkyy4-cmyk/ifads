const { randomUUID } = require('crypto');

async function notifyAdminUsersChanged({ prisma, io, action, userId, status, logger = console }) {
  if (!io?.toUser || !prisma?.user) return null;
  try {
    const [admins, pendingCount] = await Promise.all([
      prisma.user.findMany({
        where: { role: 'ADMIN', status: 'APPROVED' },
        select: { id: true },
      }),
      prisma.user.count({ where: { status: 'PENDING' } }),
    ]);
    const event = {
      eventId: randomUUID(),
      action: String(action || 'updated'),
      userId: userId ? String(userId) : null,
      status: status ? String(status) : null,
      pendingCount,
      at: new Date().toISOString(),
    };
    admins.forEach((admin) => io.toUser(admin.id).emit('admin:users-changed', event));
    return event;
  } catch (error) {
    logger.error?.('admin user notification failed', error);
    return null;
  }
}

module.exports = { notifyAdminUsersChanged };
