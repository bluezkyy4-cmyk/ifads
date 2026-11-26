const OBSERVER_ORDER_BY = [
  { sortOrder: 'asc' },
  { createdAt: 'asc' },
  { id: 'asc' },
];

function normalizeObserverOrder(currentObservers = [], requestedIds = []) {
  if (!Array.isArray(requestedIds)) {
    return { ok: false, error: 'observerIds must be an array' };
  }

  const currentIds = currentObservers.map((observer) => String(observer?.id || '')).filter(Boolean);
  const currentSet = new Set(currentIds);
  const normalizedRequested = requestedIds.map((id) => String(id || '').trim()).filter(Boolean);
  const requestedSet = new Set(normalizedRequested);

  if (requestedSet.size !== normalizedRequested.length) {
    return { ok: false, error: 'observerIds contains duplicates' };
  }

  const unknownIds = normalizedRequested.filter((id) => !currentSet.has(id));
  if (unknownIds.length) {
    return { ok: false, error: 'observerIds contains an unknown Observer', unknownIds };
  }

  const missingIds = currentIds.filter((id) => !requestedSet.has(id));
  return {
    ok: true,
    ids: [...normalizedRequested, ...missingIds],
    missingIds,
  };
}

async function nextObserverSortOrder(prisma, scenarioId) {
  const aggregate = await prisma.observer.aggregate({
    where: { scenarioId },
    _max: { sortOrder: true },
  });
  return Number.isFinite(Number(aggregate?._max?.sortOrder))
    ? Number(aggregate._max.sortOrder) + 1
    : 0;
}

module.exports = {
  OBSERVER_ORDER_BY,
  nextObserverSortOrder,
  normalizeObserverOrder,
};
