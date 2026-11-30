const ENTITY_NODE_KEY_PATTERN = /^(unit|fp|tgt|observer):[A-Za-z0-9:_-]+$/;
const ENTITY_NODE_KEY_MAX_LENGTH = 300;

function normalizeEntityNodeKey(value) {
  const nodeKey = String(value || '').trim();
  if (
    !nodeKey
    || nodeKey.length > ENTITY_NODE_KEY_MAX_LENGTH
    || !ENTITY_NODE_KEY_PATTERN.test(nodeKey)
  ) {
    return '';
  }
  return nodeKey;
}

async function listEntityNodeDismissals(client, userId, scenarioId) {
  const rows = await client.entityNodeDismissal.findMany({
    where: { userId: String(userId), scenarioId: String(scenarioId) },
    select: { nodeKey: true },
    orderBy: { createdAt: 'asc' },
  });
  return [...new Set(rows.map((row) => normalizeEntityNodeKey(row.nodeKey)).filter(Boolean))];
}

async function setEntityNodeDismissal(client, {
  userId,
  scenarioId,
  nodeKey,
  dismissed,
}) {
  const normalizedNodeKey = normalizeEntityNodeKey(nodeKey);
  if (!normalizedNodeKey || typeof dismissed !== 'boolean') {
    const error = new Error('nodeKey และ dismissed ไม่ถูกต้อง');
    error.status = 400;
    error.code = 'INVALID_ENTITY_NODE_DISMISSAL';
    throw error;
  }
  const normalizedUserId = String(userId);
  const normalizedScenarioId = String(scenarioId);
  if (dismissed) {
    await client.entityNodeDismissal.upsert({
      where: {
        userId_scenarioId_nodeKey: {
          userId: normalizedUserId,
          scenarioId: normalizedScenarioId,
          nodeKey: normalizedNodeKey,
        },
      },
      update: {},
      create: {
        userId: normalizedUserId,
        scenarioId: normalizedScenarioId,
        nodeKey: normalizedNodeKey,
      },
    });
  } else {
    await client.entityNodeDismissal.deleteMany({
      where: {
        userId: normalizedUserId,
        scenarioId: normalizedScenarioId,
        nodeKey: normalizedNodeKey,
      },
    });
  }
  return {
    scenarioId: normalizedScenarioId,
    nodeKey: normalizedNodeKey,
    dismissed,
  };
}

module.exports = {
  ENTITY_NODE_KEY_MAX_LENGTH,
  listEntityNodeDismissals,
  normalizeEntityNodeKey,
  setEntityNodeDismissal,
};
