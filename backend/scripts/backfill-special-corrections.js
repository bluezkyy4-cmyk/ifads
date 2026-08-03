const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

function specialMeta(record) {
  return record?.computeMeta?.specialCorrection || {};
}

function sourceKey(policy = {}) {
  const sourceMode = ['none', 'registration', 'met'].includes(policy?.sourceMode) ? policy.sourceMode : 'none';
  if (sourceMode === 'registration') return `reg:${policy.registrationCorrectionId || ''}`;
  if (sourceMode === 'met' && policy.metSubtype === 'metVE') return `metVE:${policy.metMessageId || ''}`;
  if (sourceMode === 'met') return `subs:${policy.concurrentRecordId || ''}:${policy.metMessageId || ''}`;
  return 'none';
}

function geometryKey(sc = {}) {
  return JSON.stringify({
    mode: sc.specialMode || sc.mode || 'converge',
    firingPointId: sc.firingPointId || null,
    linearInputs: sc.linearInputs || null,
    specialSheafInputs: sc.specialSheafInputs || null,
    specialSheafBurstsByGun: sc.specialSheafBurstsByGun || null,
  });
}

async function main() {
  const legacyRecords = await prisma.metCorrectionRecord.findMany({
    where: { mode: { startsWith: 'special-' } },
    orderBy: { savedAt: 'asc' },
  });
  const groups = new Map();
  for (const record of legacyRecords) {
    const sc = specialMeta(record);
    if (!sc.batchId || !sc.missionId) continue;
    if (!groups.has(sc.batchId)) groups.set(sc.batchId, []);
    groups.get(sc.batchId).push(record);
  }

  let created = 0;
  for (const [legacyBatchId, records] of groups.entries()) {
    const first = records[0];
    const firstSc = specialMeta(first);
    const mission = await prisma.fireMission.findUnique({ where: { id: firstSc.missionId } });
    if (!mission) continue;
    const existing = await prisma.specialCorrectionBatch.findFirst({
      where: { missionId: mission.id, metadata: { path: ['legacyBatchId'], equals: legacyBatchId } },
    });
    if (existing) continue;

    const policy = firstSc.correctionPolicy || {};
    const sourceMode = policy.sourceMode || 'none';
    const batch = await prisma.$transaction(async (tx) => {
      const newBatch = await tx.specialCorrectionBatch.create({
        data: {
          scenarioId: mission.scenarioId,
          missionId: mission.id,
          firingPointId: firstSc.firingPointId || null,
          firingUnitId: firstSc.firingUnitId || first.computeMeta?.firingUnitId || null,
          specialMode: firstSc.specialMode || firstSc.mode || 'converge',
          sourceMode,
          sourceKey: sourceKey(policy),
          geometryKey: geometryKey(firstSc),
          firingConditions: first.computeMeta?.firingConditions || null,
          linearInputs: firstSc.linearInputs || null,
          specialSheafInputs: firstSc.specialSheafInputs || null,
          specialSheafBurstsByGun: firstSc.specialSheafBurstsByGun || null,
          savedAt: firstSc.savedAt ? new Date(firstSc.savedAt) : first.savedAt,
          metadata: { legacyBatchId, correctionPolicy: policy, legacy: true },
        },
      });

      if (sourceMode === 'registration') {
        await tx.specialCorrectionRegCorr.create({
          data: {
            batchId: newBatch.id,
            registrationCorrectionId: policy.registrationCorrectionId || firstSc.regCorrectionId || null,
            factors: {
              rk: firstSc.registrationRk,
              dk: firstSc.dk,
            },
            sourceIdentity: firstSc.sourceRegistrationIdentity || policy.sourceIdentities?.registration || null,
            sourceSnapshot: policy,
          },
        });
      } else if (sourceMode === 'met' && policy.metSubtype === 'metVE') {
        await tx.specialCorrectionMetVeCorr.create({
          data: {
            batchId: newBatch.id,
            metMessageId: policy.metMessageId || first.computeMeta?.metMessageId || null,
            metMessageSnapshot: policy.sourceIdentities?.metMessage || null,
            sourceIdentity: policy.sourceIdentities?.metMessage || null,
          },
        });
      } else if (sourceMode === 'met') {
        await tx.specialCorrectionSubsMetCorr.create({
          data: {
            batchId: newBatch.id,
            concurrentRecordId: policy.concurrentRecordId || firstSc.sourceConcurrentRecordId || firstSc.sourceConcurrent?.recordId || null,
            metMessageId: policy.metMessageId || first.computeMeta?.metMessageId || null,
            posConstants: firstSc.posConstants || first.computeMeta?.posConstants || null,
            sourceIdentity: policy.sourceIdentities || null,
            sourceSnapshot: policy,
          },
        });
      } else {
        await tx.specialCorrectionNoCorr.create({
          data: { batchId: newBatch.id, sourceSnapshot: policy || null },
        });
      }

      const subRecords = records.filter((record) => record.mode === 'special-subsequent');
      for (const record of subRecords) {
        const sc = specialMeta(record);
        const gunNumber = Number(sc.gun) || Number(record.regLabel?.match(/#(\d+)/)?.[1]) || 0;
        if (!gunNumber) continue;
        await tx.specialCorrectionGunResult.create({
          data: {
            batchId: newBatch.id,
            gunNumber,
            gunPosition: sc.gunPositionAol || sc.gunPositionInAol || sc.gunPosition || null,
            adjust: sc.linearAdjust || sc.specialSheafAdjust || sc.convergedAdjust || null,
            totalCorrections: sc.totalCorrections || record.computeMeta?.totalCorrections || record.computeMeta?.metVeTotals || null,
            finalData: sc.finalData || record.computeMeta?.finalData || record.computeResult?.result || record.computeResult || {},
            worksheetCells: null,
            firingSheetId: null,
            metadata: { legacyRecordId: record.id, specialCorrection: sc },
          },
        });
      }
      return newBatch;
    });
    created += 1;
    console.log(`backfilled ${legacyBatchId} -> ${batch.id}`);
  }
  console.log(`Backfill complete. Created ${created} Special Correction batches.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
