require('dotenv').config();
const prisma = require('../src/db/prisma');
const { splitMissionRoundDraft } = require('../src/services/missionRoundBatch');

const apply = process.argv.includes('--apply');

async function main() {
  const missions = await prisma.fireMission.findMany({
    where: { rounds: { some: {} } },
    select: {
      id: true,
      targetNumber: true,
      cffNumber: true,
      rounds: {
        orderBy: [{ roundSeq: 'asc' }, { firedAt: 'asc' }],
        include: { _count: { select: { gunEvidenceDispatches: true } } },
      },
    },
  });

  const candidates = missions.flatMap((mission) => mission.rounds
    .filter((round) => splitMissionRoundDraft(round).length > 1)
    .map((round) => ({ mission, round, drafts: splitMissionRoundDraft(round) })));
  const blocked = candidates.filter(({ round }) => round._count.gunEvidenceDispatches > 0);
  if (blocked.length) {
    throw new Error(`Refusing to split ${blocked.length} dispatched MissionRound record(s)`);
  }

  console.log(JSON.stringify({
    mode: apply ? 'apply' : 'dry-run',
    records: candidates.length,
    rowsBefore: candidates.length,
    rowsAfter: candidates.reduce((sum, item) => sum + item.drafts.length, 0),
    targets: candidates.map(({ mission, round, drafts }) => ({
      targetNumber: mission.targetNumber,
      cffNumber: mission.cffNumber,
      roundId: round.id,
      labels: drafts.map((item) => item.ammo.roundLabel),
    })),
  }, null, 2));
  if (!apply) return;

  for (const mission of missions) {
    if (!mission.rounds.some((round) => splitMissionRoundDraft(round).length > 1)) continue;
    await prisma.$transaction(async (tx) => {
      let nextRoundSeq = 1;
      let nextCorrectionLabel = 2;
      for (const round of mission.rounds) {
        const isObservationOnly = String(round?.corrections?.recordKind || 'combined').trim() === 'observation';
        const drafts = splitMissionRoundDraft(round).map((draft) => {
          if (isObservationOnly) return draft;
          const label = String(nextCorrectionLabel);
          nextCorrectionLabel += 1;
          return {
            ...draft,
            corrections: { ...draft.corrections, roundLabel: label },
            ammo: { ...draft.ammo, roundLabel: label },
          };
        });
        const first = drafts[0];
        await tx.missionRound.update({
          where: { id: round.id },
          data: {
            roundSeq: nextRoundSeq,
            corrections: first.corrections,
            computed: first.computed,
            ammo: first.ammo,
          },
        });
        nextRoundSeq += 1;
        for (const draft of drafts.slice(1)) {
          await tx.missionRound.create({
            data: {
              missionId: mission.id,
              roundSeq: nextRoundSeq,
              corrections: draft.corrections,
              computed: draft.computed,
              ammo: draft.ammo,
              gunDispatchRequired: round.gunDispatchRequired,
              firedAt: round.firedAt,
            },
          });
          nextRoundSeq += 1;
        }
      }
    }, { isolationLevel: 'Serializable' });
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
