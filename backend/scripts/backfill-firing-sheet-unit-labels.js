const prisma = require('../src/db/prisma');
const {
  getIssuedFiringUnitId,
  patchFiringSheetUnitLabels,
} = require('../src/services/firingSheetUnitLabels');

const APPLY = process.argv.includes('--apply');

async function loadSheets(ids = null) {
  return prisma.firingSheet.findMany({
    where: ids ? { id: { in: ids } } : undefined,
    include: {
      mission: {
        select: {
          targetNumber: true,
          scenario: {
            select: {
              firingUnits: {
                select: { id: true, unitName: true, shortName: true, callSign: true },
              },
            },
          },
        },
      },
    },
    orderBy: { createdAt: 'asc' },
  });
}

function analyze(sheets) {
  const changes = [];
  const skipped = [];
  for (const sheet of sheets) {
    const fireOrder = sheet.fireOrder && typeof sheet.fireOrder === 'object' ? sheet.fireOrder : {};
    const firingUnitId = getIssuedFiringUnitId(fireOrder);
    const firingUnit = sheet.mission?.scenario?.firingUnits?.find((unit) => (
      String(unit.id) === String(firingUnitId)
    )) || null;
    const patched = patchFiringSheetUnitLabels(sheet.cellValues, fireOrder, firingUnit);
    if (!patched.expectedLabel) {
      skipped.push({
        sheetId: sheet.id,
        targetNumber: sheet.mission?.targetNumber || null,
        reason: 'missing issued Firing Unit identity',
      });
      continue;
    }
    if (patched.changed) {
      changes.push({
        sheetId: sheet.id,
        targetNumber: sheet.mission?.targetNumber || null,
        expectedLabel: patched.expectedLabel,
        cellValues: patched.cellValues,
      });
    }
  }
  return { changes, skipped };
}

async function main() {
  const sheets = await loadSheets();
  const { changes, skipped } = analyze(sheets);
  console.log(JSON.stringify({
    mode: APPLY ? 'apply' : 'dry-run',
    scanned: sheets.length,
    changed: changes.length,
    targets: changes.map(({ targetNumber, expectedLabel }) => ({ targetNumber, expectedLabel })),
    skipped,
  }, null, 2));
  if (!APPLY || !changes.length) return;

  await prisma.$transaction(async (tx) => {
    for (const change of changes) {
      await tx.firingSheet.update({
        where: { id: change.sheetId },
        data: { cellValues: change.cellValues },
      });
    }
  }, { isolationLevel: 'Serializable', timeout: 30000 });

  const verifiedSheets = await loadSheets(changes.map((change) => change.sheetId));
  const verification = analyze(verifiedSheets);
  console.log(JSON.stringify({
    verified: verifiedSheets.length,
    remaining: verification.changes.length,
  }, null, 2));
  if (verification.changes.length) throw new Error('Backfill verification failed');
}

main()
  .catch((error) => {
    console.error(error.message || error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
