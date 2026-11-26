const FIRING_POINT_ORDER_BY = [
  { sortOrder: 'asc' },
  { createdAt: 'asc' },
  { id: 'asc' },
];

function normalizeFiringPointOrder(currentPoints = [], requestedIds = []) {
  if (!Array.isArray(requestedIds)) {
    return { ok: false, error: 'firingPointIds must be an array' };
  }

  const currentIds = currentPoints.map((point) => String(point?.id || '')).filter(Boolean);
  const currentSet = new Set(currentIds);
  const normalizedRequested = requestedIds.map((id) => String(id || '').trim()).filter(Boolean);
  const requestedSet = new Set(normalizedRequested);

  if (requestedSet.size !== normalizedRequested.length) {
    return { ok: false, error: 'firingPointIds contains duplicates' };
  }

  const unknownIds = normalizedRequested.filter((id) => !currentSet.has(id));
  if (unknownIds.length) {
    return { ok: false, error: 'firingPointIds contains an unknown Firing Point', unknownIds };
  }

  const missingIds = currentIds.filter((id) => !requestedSet.has(id));
  return {
    ok: true,
    ids: [...normalizedRequested, ...missingIds],
    missingIds,
  };
}

async function nextFiringPointSortOrder(prisma, scenarioId) {
  const aggregate = await prisma.firingPoint.aggregate({
    where: { scenarioId },
    _max: { sortOrder: true },
  });
  return Number.isFinite(Number(aggregate?._max?.sortOrder))
    ? Number(aggregate._max.sortOrder) + 1
    : 0;
}

module.exports = {
  FIRING_POINT_ORDER_BY,
  nextFiringPointSortOrder,
  normalizeFiringPointOrder,
};
