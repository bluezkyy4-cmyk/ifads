const prisma = require('../src/db/prisma');
const {
  END_OF_MISSION_FIRE_TYPE,
  eomContextKey,
  isEndOfMissionRound,
  previousMissionStatusForEom,
  resolveEndOfMissionLifecycle,
} = require('../src/services/endOfMission');
const { createGunEndOfMissionAlerts } = require('../src/services/operationalAlerts');
const { runSerializableTransactionWithRetry } = require('../src/services/missionNumbering');

const APPLY = process.argv.includes('--apply');

function issuedOrder(setup = {}) {
  const order = setup?.controls?.issuedFireOrder;
  return order && typeof order === 'object' && !Array.isArray(order) ? order : null;
}

function massFireCandidates(missions = []) {
  const candidates = [];
  const invalid = [];
  for (const mission of missions) {
    const lifecycles = new Map();
    for (const setup of mission.firingPointSetups || []) {
      if (!issuedOrder(setup)?.massFire) continue;
      const context = {
        firingUnitId: setup.firingUnitId,
        firingPointId: setup.firingPointId,
      };
      try {
        const lifecycle = resolveEndOfMissionLifecycle(mission, context);
        if (lifecycle.eomScope === 'GROUP') lifecycles.set(lifecycle.massFireGroupId, lifecycle);
      } catch (error) {
        invalid.push({
          missionId: mission.id,
          targetNumber: mission.targetNumber,
          firingUnitId: setup.firingUnitId,
          firingPointId: setup.firingPointId,
          reason: error.message,
        });
      }
    }

    for (const lifecycle of lifecycles.values()) {
      const lifecycleKeys = new Set(lifecycle.contexts.map(eomContextKey));
      const existingEomRounds = (mission.rounds || []).filter((round) => (
        isEndOfMissionRound(round) && lifecycleKeys.has(eomContextKey(round))
      ));
      if (!existingEomRounds.length) continue;
      const existingKeys = new Set(existingEomRounds.map(eomContextKey));
      const missingContexts = lifecycle.contexts.filter((context) => !existingKeys.has(eomContextKey(context)));
      if (!missingContexts.length) continue;
      candidates.push({
        missionId: mission.id,
        targetNumber: mission.targetNumber,
        lifecycle,
        existingEomRounds,
        missingContexts,
      });
    }
  }
  return { candidates, invalid };
}

async function loadMissions(ids = null) {
  return prisma.fireMission.findMany({
    where: {
      status: 'END_OF_MISSION',
      ...(ids ? { id: { in: ids } } : {}),
    },
    include: {
      rounds: { orderBy: { roundSeq: 'asc' } },
      firingPointSetups: { orderBy: { createdAt: 'asc' } },
    },
    orderBy: { createdAt: 'asc' },
  });
}

async function applyCandidate(candidate) {
  return runSerializableTransactionWithRetry(prisma, async (tx) => {
    const mission = await tx.fireMission.findUnique({
      where: { id: candidate.missionId },
      include: {
        rounds: { orderBy: { roundSeq: 'asc' } },
        firingPointSetups: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!mission || mission.status !== 'END_OF_MISSION') return [];
    const { candidates } = massFireCandidates([mission]);
    const current = candidates.find((item) => (
      item.lifecycle.massFireGroupId === candidate.lifecycle.massFireGroupId
    ));
    if (!current) return [];

    const previousMissionStatus = previousMissionStatusForEom({
      missionStatus: mission.status,
      rounds: current.existingEomRounds,
      hasIssuedFireOrder: true,
      hasSetup: true,
    });
    const created = [];
    for (const context of current.missingContexts) {
      const scopedRounds = (mission.rounds || []).filter((round) => eomContextKey(round) === eomContextKey(context));
      const nextRoundSeq = scopedRounds.reduce((max, round) => Math.max(max, Number(round.roundSeq) || 0), 0) + 1;
      const round = await tx.missionRound.create({
        data: {
          missionId: mission.id,
          firingUnitId: context.firingUnitId,
          firingPointId: context.firingPointId,
          roundSeq: nextRoundSeq,
          corrections: {
            recordKind: 'correction',
            fireType: END_OF_MISSION_FIRE_TYPE,
            roundLabel: null,
            previousMissionStatus,
            eomScope: 'GROUP',
            massFireGroupId: current.lifecycle.massFireGroupId,
          },
          computed: null,
          ammo: { count: 0, shell: null, fuze: null, roundLabel: null },
          gunDispatchRequired: false,
        },
      });
      const commands = await tx.gunlineCommand.findMany({
        where: {
          scenarioId: mission.scenarioId,
          missionId: mission.id,
          firingUnitId: context.firingUnitId,
          firingPointId: context.firingPointId,
        },
        orderBy: { gunNumber: 'asc' },
      });
      await createGunEndOfMissionAlerts(tx, {
        mission,
        commands,
        sourceId: round.id,
        occurredAt: round.firedAt,
      });
      created.push(round);
      mission.rounds.push(round);
    }
    return created;
  });
}

async function main() {
  const missions = await loadMissions();
  const analysis = massFireCandidates(missions);
  console.log(JSON.stringify({
    mode: APPLY ? 'apply' : 'dry-run',
    scannedMissions: missions.length,
    incompleteGroups: analysis.candidates.length,
    missingEomRows: analysis.candidates.reduce((sum, item) => sum + item.missingContexts.length, 0),
    targets: analysis.candidates.map((item) => ({
      missionId: item.missionId,
      targetNumber: item.targetNumber,
      massFireGroupId: item.lifecycle.massFireGroupId,
      existingContexts: item.existingEomRounds.map((round) => ({
        firingUnitId: round.firingUnitId,
        firingPointId: round.firingPointId,
      })),
      missingContexts: item.missingContexts,
    })),
    invalid: analysis.invalid,
  }, null, 2));
  if (analysis.invalid.length) throw new Error('ยกเลิก: พบ Mass Fire EOM metadata ที่ไม่สมบูรณ์');
  if (!APPLY || !analysis.candidates.length) return;

  const created = [];
  for (const candidate of analysis.candidates) {
    created.push(...await applyCandidate(candidate));
  }
  const verified = massFireCandidates(await loadMissions(analysis.candidates.map((item) => item.missionId)));
  console.log(JSON.stringify({
    created: created.map((round) => ({
      id: round.id,
      missionId: round.missionId,
      firingUnitId: round.firingUnitId,
      firingPointId: round.firingPointId,
    })),
    remainingIncompleteGroups: verified.candidates.length,
    remainingInvalid: verified.invalid.length,
  }, null, 2));
  if (verified.candidates.length || verified.invalid.length) throw new Error('Mass Fire EOM backfill verification failed');
}

main()
  .catch((error) => {
    console.error(error.message || error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());

