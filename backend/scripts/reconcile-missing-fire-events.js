const prisma = require('../src/db/prisma');
const { buildFireAction } = require('../src/services/fireConfirmation');
const { getGunlineShotStatus } = require('../src/services/gunline');
const { createObserverFireAlert } = require('../src/services/observerFireAlerts');
const { runSerializableTransactionWithRetry } = require('../src/services/missionNumbering');

const APPLY = process.argv.includes('--apply');
const targetIndex = process.argv.findIndex((arg) => arg === '--target');
const TARGET = targetIndex >= 0 ? String(process.argv[targetIndex + 1] || '').trim() : '';

function scopeKey(command) {
  return [
    command.missionId,
    command.executionId,
    command.firingUnitId,
    command.firingPointId,
  ].map((value) => String(value || '')).join(':');
}

function firedShotNumbers(command) {
  const statuses = command?.commandData?.shotStatuses;
  if (!statuses || typeof statuses !== 'object' || Array.isArray(statuses)) return [];
  return Object.entries(statuses)
    .filter(([, entry]) => String(entry?.status || '').toUpperCase() === 'FIRED')
    .map(([shotNumber]) => Number(shotNumber))
    .filter((shotNumber) => Number.isInteger(shotNumber) && shotNumber > 0);
}

function exactShotFiredAt(commands, eligibleGunNumbers, shotNumber) {
  const eligible = new Set(eligibleGunNumbers.map(Number));
  const timestamps = commands
    .filter((command) => eligible.has(Number(command.gunNumber)))
    .filter((command) => getGunlineShotStatus(command, shotNumber) === 'FIRED')
    .map((command) => (
      command?.commandData?.shotStatuses?.[String(shotNumber)]?.firedAt
      || command.updatedAt
    ))
    .map((value) => new Date(value))
    .filter((value) => Number.isFinite(value.getTime()));
  if (!timestamps.length) return new Date();
  return new Date(Math.max(...timestamps.map((value) => value.getTime())));
}

async function loadScopes(client = prisma) {
  const commands = await client.gunlineCommand.findMany({
    where: {
      executionId: { not: null },
      firingPointId: { not: null },
      ...(TARGET ? { mission: { targetNumber: TARGET } } : {}),
    },
    orderBy: { updatedAt: 'asc' },
  });
  const missionIds = [...new Set(commands.map((command) => command.missionId))];
  const missions = await client.fireMission.findMany({
    where: { id: { in: missionIds } },
    include: {
      firingPointSetups: true,
      fireEvents: true,
    },
  });
  const missionById = new Map(missions.map((mission) => [mission.id, mission]));
  const scopes = new Map();
  commands.forEach((command) => {
    const key = scopeKey(command);
    if (!scopes.has(key)) scopes.set(key, []);
    scopes.get(key).push(command);
  });
  return { missionById, scopes };
}

function analyze({ missionById, scopes }) {
  const candidates = [];
  for (const commands of scopes.values()) {
    const sample = commands[0];
    const mission = missionById.get(sample.missionId);
    if (!mission) continue;
    const shots = [...new Set(commands.flatMap(firedShotNumbers))].sort((left, right) => left - right);
    shots.forEach((shotNumber) => {
      const action = buildFireAction({
        mission,
        commands,
        fireEvents: mission.fireEvents,
        expectedFiringUnitId: sample.firingUnitId,
        expectedFiringPointId: sample.firingPointId,
        shotNumberOverride: shotNumber,
      });
      if (action.confirmed
        || !action.eligibleGunNumbers.length
        || action.firedCount !== action.eligibleGunNumbers.length) return;
      candidates.push({
        scenarioId: sample.scenarioId,
        missionId: sample.missionId,
        targetNumber: mission.targetNumber,
        executionId: sample.executionId,
        firingUnitId: sample.firingUnitId,
        firingPointId: sample.firingPointId,
        shotNumber,
        eligibleGunNumbers: action.eligibleGunNumbers,
        firedAt: exactShotFiredAt(commands, action.eligibleGunNumbers, shotNumber),
      });
    });
  }
  return candidates;
}

async function applyCandidate(candidate) {
  return runSerializableTransactionWithRetry(prisma, async (tx) => {
    const mission = await tx.fireMission.findUnique({
      where: { id: candidate.missionId },
      include: { firingPointSetups: true, fireEvents: true },
    });
    const commands = await tx.gunlineCommand.findMany({
      where: {
        missionId: candidate.missionId,
        executionId: candidate.executionId,
        firingUnitId: candidate.firingUnitId,
        firingPointId: candidate.firingPointId,
      },
    });
    const action = buildFireAction({
      mission,
      commands,
      fireEvents: mission?.fireEvents || [],
      expectedFiringUnitId: candidate.firingUnitId,
      expectedFiringPointId: candidate.firingPointId,
      shotNumberOverride: candidate.shotNumber,
    });
    if (!mission || action.confirmed || !action.eligibleGunNumbers.length
      || action.firedCount !== action.eligibleGunNumbers.length) return null;
    const fireEvent = await tx.missionFireEvent.upsert({
      where: {
        executionId_shotNumber: {
          executionId: candidate.executionId,
          shotNumber: candidate.shotNumber,
        },
      },
      create: {
        executionId: candidate.executionId,
        scenarioId: candidate.scenarioId,
        missionId: candidate.missionId,
        firingUnitId: candidate.firingUnitId,
        firingPointId: candidate.firingPointId,
        shotNumber: candidate.shotNumber,
        source: 'GUNLINE_RECONCILED',
        firedAt: candidate.firedAt,
      },
      update: {},
    });
    await createObserverFireAlert(tx, { fireEvent, mission });
    return fireEvent;
  });
}

async function main() {
  const before = analyze(await loadScopes());
  console.log(JSON.stringify({
    mode: APPLY ? 'apply' : 'dry-run',
    target: TARGET || null,
    missingEvents: before.map((candidate) => ({
      ...candidate,
      firedAt: candidate.firedAt.toISOString(),
    })),
  }, null, 2));
  if (!APPLY) return;
  const created = [];
  for (const candidate of before) {
    const result = await applyCandidate(candidate);
    if (result) created.push(result);
  }
  const after = analyze(await loadScopes());
  console.log(JSON.stringify({
    createdEventIds: created.map((event) => event.id),
    remainingMissingEvents: after.length,
  }, null, 2));
  if (after.length) throw new Error('Fire-event reconciliation verification failed');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
