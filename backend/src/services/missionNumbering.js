async function allocateNextCffNumber(client, scenarioId) {
  const scenario = await client.scenario.update({
    where: { id: scenarioId },
    data: { cffCounter: { increment: 1 } },
    select: { cffCounter: true },
  });
  return scenario.cffCounter;
}

async function allocateNextTargetNumber(client, scenarioId) {
  const scenario = await client.scenario.update({
    where: { id: scenarioId },
    data: { missionCounter: { increment: 1 } },
    select: { targetPrefix: true, missionCounter: true },
  });
  const allocatedCounter = Number(scenario.missionCounter) - 1;
  return `${scenario.targetPrefix}${allocatedCounter}`;
}

async function runSerializableTransactionWithRetry(client, operation, maxAttempts = 5) {
  let attempt = 0;
  while (attempt < maxAttempts) {
    attempt += 1;
    try {
      return await client.$transaction(operation, { isolationLevel: 'Serializable' });
    } catch (error) {
      if (error?.code !== 'P2034' || attempt >= maxAttempts) throw error;
    }
  }
  throw new Error('Serializable transaction retry exhausted');
}

module.exports = {
  allocateNextCffNumber,
  allocateNextTargetNumber,
  runSerializableTransactionWithRetry,
};
