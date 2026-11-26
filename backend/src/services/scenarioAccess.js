const STAFF_ROLES = new Set(['ADMIN', 'FDO', 'COMMANDER', 'COMPUTER', 'HCO']);

async function canAccessScenario(prisma, user, scenarioId) {
  const normalizedScenarioId = String(scenarioId || '');
  if (!user?.id || !normalizedScenarioId) return false;

  if (STAFF_ROLES.has(user.role)) {
    const scenario = await prisma.scenario.findUnique({
      where: { id: normalizedScenarioId },
      select: { id: true },
    });
    return Boolean(scenario);
  }

  if (user.role === 'GUN') {
    const mapping = await prisma.gunlineDeviceMapping.findFirst({
      where: {
        userId: user.id,
        scenarioId: normalizedScenarioId,
        active: true,
      },
      select: { id: true },
    });
    return Boolean(mapping);
  }

  if (user.role === 'XO') {
    const mapping = await prisma.xoUserMapping.findFirst({
      where: {
        userId: user.id,
        scenarioId: normalizedScenarioId,
        active: true,
      },
      select: { id: true },
    });
    return Boolean(mapping);
  }

  if (user.role === 'OBSERVER') {
    const mapping = await prisma.observerUserMapping.findFirst({
      where: {
        userId: user.id,
        scenarioId: normalizedScenarioId,
        active: true,
      },
      select: { id: true },
    });
    return Boolean(mapping);
  }

  return false;
}

module.exports = {
  canAccessScenario,
};
