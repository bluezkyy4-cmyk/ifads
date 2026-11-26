const prisma = require('../src/db/prisma');
const { patchFiringSheetMils } = require('../src/services/firingSheetMils');

const APPLY = process.argv.includes('--apply');

async function loadSheets(ids = null) {
  return prisma.firingSheet.findMany({
    where: ids ? { id: { in: ids } } : undefined,
    select: {
      id: true,
      missionId: true,
      name: true,
      cellValues: true,
      mission: { select: { targetNumber: true } },
    },
    orderBy: { createdAt: 'asc' },
  });
}

function analyze(sheets) {
  return sheets.flatMap((sheet) => {
    const patched = patchFiringSheetMils(sheet.cellValues);
    if (!patched.changed) return [];
    return [{
      sheetId: sheet.id,
      missionId: sheet.missionId,
      targetNumber: sheet.mission?.targetNumber || null,
      name: sheet.name,
      changedCells: patched.changedCells,
      cellValues: patched.cellValues,
    }];
  });
}

async function main() {
  const sheets = await loadSheets();
  const changes = analyze(sheets);
  console.log(JSON.stringify({
    mode: APPLY ? 'apply' : 'dry-run',
    scanned: sheets.length,
    changed: changes.length,
    targets: changes.map(({ sheetId, targetNumber, name, changedCells }) => ({
      sheetId,
      targetNumber,
      name,
      changedCells,
    })),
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
  const remaining = analyze(verifiedSheets);
  console.log(JSON.stringify({
    verified: verifiedSheets.length,
    remaining: remaining.length,
  }, null, 2));
  if (remaining.length) throw new Error('Firing Sheet mil backfill verification failed');
}

main()
  .catch((error) => {
    console.error(error.message || error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
