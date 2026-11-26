const { randomUUID } = require('crypto');
const prisma = require('../src/db/prisma');
const {
  analyzeMassFireRepeatPairs,
  withMassFireActionMetadata,
} = require('../src/services/massFire');
const { runSerializableTransactionWithRetry } = require('../src/services/missionNumbering');

const APPLY = process.argv.includes('--apply');
const targetArgIndex = process.argv.findIndex((arg) => arg === '--target');
const TARGET = targetArgIndex >= 0 ? String(process.argv[targetArgIndex + 1] || '').trim() : '';

async function loadMissions(ids = null) {
  return prisma.fireMission.findMany({
    where: {
      ...(TARGET ? { targetNumber: TARGET } : {}),
      ...(ids ? { id: { in: ids } } : {}),
      rounds: { some: {} },
      firingPointSetups: { some: {} },
    },
    include: {
      rounds: { orderBy: { roundSeq: 'asc' } },
      firingPointSetups: { orderBy: { updatedAt: 'desc' } },
    },
    orderBy: { createdAt: 'asc' },
  });
}

function analyzeMissions(missions = []) {
  const candidates = [];
  const invalid = [];
  missions.forEach((mission) => {
    const analysis = analyzeMassFireRepeatPairs(mission);
    invalid.push(...analysis.invalid);
    analysis.repairs.forEach((repair) => candidates.push({ mission, repair }));
  });
  return { candidates, invalid };
}

function publicCandidate({ mission, repair }) {
  return {
    missionId: mission.id,
    targetNumber: mission.targetNumber,
    massFireGroupId: repair.groupId,
    stageKey: repair.key,
    sourceRoundIds: repair.rounds.map((round) => round.id),
    missingContexts: repair.missingMembers.map((member) => ({
      firingUnitId: member.firingUnitId,
      firingPointId: member.firingPointId,
    })),
    metadataMismatch: repair.metadataMismatch,
  };
}

async function repairMission(missionId) {
  return runSerializableTransactionWithRetry(prisma, async (tx) => {
    const mission = await tx.fireMission.findUnique({
      where: { id: missionId },
      include: {
        rounds: { orderBy: { roundSeq: 'asc' } },
        firingPointSetups: { orderBy: { updatedAt: 'desc' } },
      },
    });
    if (!mission) return { updated: [], created: [] };
    const analysis = analyzeMassFireRepeatPairs(mission);
    if (analysis.invalid.length) {
      throw new Error(`ยกเลิก ${mission.targetNumber || mission.id}: พบข้อมูลยิงซ้ำซ้ำซ้อน`);
    }

    const updated = [];
    const created = [];
    for (const repair of analysis.repairs) {
      const actionId = repair.actionId || randomUUID();
      const sourceRound = repair.rounds[0];
      if (!sourceRound) continue;

      for (const round of repair.rounds) {
        const corrections = withMassFireActionMetadata(round.corrections || {}, repair.group, actionId);
        const nextRound = await tx.missionRound.update({
          where: { id: round.id },
          data: { corrections },
        });
        updated.push(nextRound);
        const index = mission.rounds.findIndex((item) => String(item.id) === String(nextRound.id));
        if (index >= 0) mission.rounds[index] = nextRound;
      }

      for (const member of repair.missingMembers) {
        const nextRoundSeq = mission.rounds
          .filter((round) => (
            String(round.firingUnitId || '') === String(member.firingUnitId || '')
            && String(round.firingPointId || '') === String(member.firingPointId || '')
          ))
          .reduce((max, round) => Math.max(max, Number(round.roundSeq) || 0), 0) + 1;
        const companion = await tx.missionRound.create({
          data: {
            missionId: mission.id,
            firingUnitId: member.firingUnitId,
            firingPointId: member.firingPointId,
            roundSeq: nextRoundSeq,
            corrections: withMassFireActionMetadata(sourceRound.corrections || {}, repair.group, actionId),
            computed: sourceRound.computed,
            ammo: sourceRound.ammo,
            gunDispatchRequired: sourceRound.gunDispatchRequired,
            firedAt: sourceRound.firedAt,
          },
        });
        created.push(companion);
        mission.rounds.push(companion);
      }
    }
    return { updated, created };
  });
}

async function main() {
  const missions = await loadMissions();
  const analysis = analyzeMissions(missions);
  console.log(JSON.stringify({
    mode: APPLY ? 'apply' : 'dry-run',
    target: TARGET || null,
    scannedMissions: missions.length,
    incompleteStages: analysis.candidates.length,
    missingCompanionRounds: analysis.candidates.reduce(
      (sum, item) => sum + item.repair.missingMembers.length,
      0,
    ),
    candidates: analysis.candidates.map(publicCandidate),
    invalid: analysis.invalid,
  }, null, 2));
  if (analysis.invalid.length) throw new Error('ยกเลิก: พบ Mass Fire repeat metadata ที่ซ้ำซ้อน');
  if (!APPLY || !analysis.candidates.length) return;

  const changedMissionIds = [...new Set(analysis.candidates.map(({ mission }) => mission.id))];
  const results = [];
  for (const missionId of changedMissionIds) results.push(await repairMission(missionId));

  const verified = analyzeMissions(await loadMissions(changedMissionIds));
  console.log(JSON.stringify({
    updatedRoundIds: results.flatMap((result) => result.updated.map((round) => round.id)),
    createdRounds: results.flatMap((result) => result.created.map((round) => ({
      id: round.id,
      missionId: round.missionId,
      firingUnitId: round.firingUnitId,
      firingPointId: round.firingPointId,
      roundSeq: round.roundSeq,
    }))),
    remainingIncompleteStages: verified.candidates.length,
    remainingInvalid: verified.invalid.length,
  }, null, 2));
  if (verified.candidates.length || verified.invalid.length) {
    throw new Error('Mass Fire repeat pair backfill verification failed');
  }
}

main()
  .catch((error) => {
    console.error(error.message || error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
