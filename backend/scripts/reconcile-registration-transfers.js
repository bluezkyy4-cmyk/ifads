const prisma = require('../src/db/prisma');
const { isDeepStrictEqual } = require('node:util');
const {
  buildRegistrationTransferPreview,
  buildTransferredCorrectionData,
  applyTransferredCorrectionIdentity,
} = require('../src/services/registrationTransfer');

const APPLY = process.argv.includes('--apply');
const IDENTITY_ONLY = process.argv.includes('--identity-only');

function normalizeIdentity(value) {
  return String(value ?? '')
    .trim()
    .toUpperCase()
    .replace(/^(CHG|CHARGE|บจ\.?)\s*/i, '')
    .replace(/[^0-9A-Zก-๙]/g, '');
}

async function main() {
  const [transfers, units, tables] = await Promise.all([
    prisma.registrationCorrection.findMany({
      where: { transferredFromCorrectionId: { not: null } },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.firingUnit.findMany(),
    IDENTITY_ONLY
      ? Promise.resolve([])
      : prisma.firingTable.findMany({ where: { tableType: 'F' } }),
  ]);
  const unitsById = new Map(units.map((unit) => [unit.id, unit]));
  const sourceIds = [...new Set(transfers.map((row) => row.transferredFromCorrectionId).filter(Boolean))];
  const sources = await prisma.registrationCorrection.findMany({ where: { id: { in: sourceIds } } });
  const sourcesById = new Map(sources.map((source) => [source.id, source]));
  const changes = [];
  const skipped = [];

  for (const transfer of transfers) {
    try {
      const destinationUnit = unitsById.get(transfer.firingUnitId);
      if (!destinationUnit || destinationUnit.scenarioId !== transfer.scenarioId) {
        throw new Error('destination firing unit missing or scenario ownership mismatch');
      }

      if (IDENTITY_ONLY) {
        const data = applyTransferredCorrectionIdentity(transfer.data, destinationUnit);
        if (isDeepStrictEqual(data, transfer.data)) continue;
        changes.push({
          id: transfer.id,
          sourceCorrectionId: transfer.transferredFromCorrectionId,
          destinationUnit: destinationUnit.unitName || destinationUnit.shortName || destinationUnit.callSign,
          before: {
            displayName: transfer.data?.correctionIdentity?.displayName || null,
            firingUnitId: transfer.data?.correctionIdentity?.formation?.firingUnitId || null,
          },
          after: {
            displayName: data?.correctionIdentity?.displayName || null,
            firingUnitId: data?.correctionIdentity?.formation?.firingUnitId || null,
          },
          data,
        });
        continue;
      }

      const source = sourcesById.get(transfer.transferredFromCorrectionId);
      const sourceUnit = unitsById.get(source?.firingUnitId);
      if (!source || !sourceUnit || !destinationUnit) {
        throw new Error('source correction or firing unit missing');
      }
      if (source.scenarioId !== transfer.scenarioId
        || sourceUnit.scenarioId !== transfer.scenarioId
        || destinationUnit.scenarioId !== transfer.scenarioId) {
        throw new Error('scenario ownership mismatch');
      }
      const weaponType = source.weaponType
        || source.data?.firingConditions?.weaponType
        || source.data?.snapshot?.firingConditions?.weaponType;
      const charge = source.charge
        || source.data?.firingConditions?.charge
        || source.data?.snapshot?.firingConditions?.charge;
      const table = tables.find((candidate) => (
        normalizeIdentity(candidate.weaponType) === normalizeIdentity(weaponType)
        && normalizeIdentity(candidate.charge) === normalizeIdentity(charge)
      ));
      if (!table || !Array.isArray(table.data)) throw new Error('matching Table F missing');

      const preview = buildRegistrationTransferPreview({
        sourceCorrection: source,
        sourceUnit,
        destinationUnit,
        tableRows: table.data,
      });
      const transferredAt = transfer.data?.transfer?.transferredAt
        || transfer.data?.registration?.transferredAt
        || transfer.createdAt.toISOString();
      const data = buildTransferredCorrectionData({
        sourceCorrection: source,
        destinationUnit,
        preview,
        transferredAt,
      });
      if (isDeepStrictEqual(data, transfer.data)) continue;
      changes.push({
        id: transfer.id,
        sourceCorrectionId: source.id,
        sourceUnit: sourceUnit.unitName || sourceUnit.shortName || sourceUnit.callSign,
        destinationUnit: destinationUnit.unitName || destinationUnit.shortName || destinationUnit.callSign,
        targetNumber: source.data?.source?.targetNumber || source.data?.snapshot?.source?.targetNumber || null,
        before: {
          dhdTi: transfer.data?.dhd?.ti ?? null,
          tiAtElevation: transfer.data?.lazyZ?.tiAtAdjEl ?? null,
          tk: transfer.data?.factors?.tk ?? null,
          drift: transfer.data?.lazyZ?.driftAtAdjEl ?? null,
          dk: transfer.data?.factors?.dk ?? null,
        },
        after: {
          dhdTi: data.dhd?.ti ?? null,
          tiAtElevation: data.lazyZ?.tiAtAdjEl ?? null,
          tk: data.factors?.tk ?? null,
          drift: data.lazyZ?.driftAtAdjEl ?? null,
          dk: data.factors?.dk ?? null,
        },
        data,
      });
    } catch (error) {
      skipped.push({ id: transfer.id, reason: error.message || String(error) });
    }
  }

  console.log(JSON.stringify({
    mode: `${APPLY ? 'apply' : 'dry-run'}${IDENTITY_ONLY ? ':identity-only' : ':full'}`,
    scanned: transfers.length,
    changed: changes.length,
    skipped,
    changes: changes.map(({ data, ...summary }) => summary),
  }, null, 2));
  if (!APPLY || !changes.length) return;

  await prisma.$transaction(async (tx) => {
    for (const change of changes) {
      await tx.registrationCorrection.update({
        where: { id: change.id },
        data: { data: change.data },
      });
    }
  }, { isolationLevel: 'Serializable', timeout: 30000 });

  const verified = await prisma.registrationCorrection.findMany({
    where: { id: { in: changes.map((change) => change.id) } },
    select: { id: true, data: true },
  });
  const expectedById = new Map(changes.map((change) => [change.id, change.data]));
  const mismatches = verified
    .filter((row) => !isDeepStrictEqual(row.data, expectedById.get(row.id)))
    .map((row) => row.id);
  console.log(JSON.stringify({ verified: verified.length, mismatches }, null, 2));
  if (mismatches.length) throw new Error('registration transfer reconciliation verification failed');
}

main()
  .catch((error) => {
    console.error(error.message || error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
