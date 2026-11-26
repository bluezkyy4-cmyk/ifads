const prisma = require('../src/db/prisma');
const { patchWorksheetRepeatFireAmmo } = require('../src/services/repeatFireAmmo');
const { scopeMissionRounds } = require('../src/services/missionRoundContext');
const {
  getFireOrderFiringPointId,
  getFireOrderFiringUnitId,
} = require('../src/services/gunEvidenceDispatch');
const { getGunNumbersForUnitToFire } = require('../src/services/gunline');

const APPLY = process.argv.includes('--apply');

function jsonObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function isNormalWorksheet(sheet) {
  const fireOrder = jsonObject(sheet?.fireOrder);
  const snapshot = jsonObject(fireOrder.computationSnapshot);
  const values = jsonObject(snapshot.values);
  const controls = jsonObject(snapshot.controls);
  if (snapshot.specialCorrectionFireData) return false;
  if (values.isM17AdjustFirePrimary || values.tpq36 || controls.adjustFireMethod === 'm17-adjust-fire') return false;
  return fireOrder.autoWorksheet === true;
}

function isAdjustFireWarningOrder(value) {
  return String(value || '').trim().toUpperCase() === 'ADJUST FIRE';
}

async function main() {
  const sheets = await prisma.firingSheet.findMany({
    include: {
      mission: {
        include: {
          rounds: { orderBy: { roundSeq: 'asc' } },
          firingPointSetups: true,
          scenario: { select: { firingUnits: { select: { id: true, gunCount: true } } } },
        },
      },
    },
    orderBy: { createdAt: 'asc' },
  });

  const changes = [];
  const unresolved = [];
  for (const sheet of sheets.filter(isNormalWorksheet)) {
    const fireOrder = jsonObject(sheet.fireOrder);
    const firingPointId = getFireOrderFiringPointId(fireOrder);
    const fallbackFiringUnitId = (sheet.mission?.firingPointSetups || []).find((setup) => (
      String(setup.firingPointId || '') === String(firingPointId || '')
    ))?.firingUnitId || null;
    const firingUnitId = getFireOrderFiringUnitId(fireOrder) || fallbackFiringUnitId;
    if (!firingPointId || !firingUnitId) {
      unresolved.push({ sheetId: sheet.id, missionId: sheet.missionId, reason: 'missing Unit/FP context' });
      continue;
    }
    const firingUnit = sheet.mission?.scenario?.firingUnits?.find((unit) => String(unit.id) === String(firingUnitId));
    if (!firingUnit) {
      unresolved.push({ sheetId: sheet.id, missionId: sheet.missionId, reason: 'firing unit not found' });
      continue;
    }
    const rounds = scopeMissionRounds(sheet.mission?.rounds || [], { firingPointId, firingUnitId });
    const cellValues = jsonObject(sheet.cellValues);
    const adjustingElementApplies = fireOrder.adjustingElementApplicable !== false
      && isAdjustFireWarningOrder(sheet.mission?.cff?.warningOrder || fireOrder.warningOrder);
    const initialFiringGunCount = adjustingElementApplies
      ? 1
      : getGunNumbersForUnitToFire(fireOrder.unitToFire, firingUnit.gunCount || 4).length || 1;
    const patched = patchWorksheetRepeatFireAmmo(
      cellValues,
      rounds,
      firingUnit.gunCount || 4,
      initialFiringGunCount,
    );
    if (JSON.stringify(cellValues) !== JSON.stringify(patched)) {
      changes.push({ sheetId: sheet.id, missionId: sheet.missionId, cellValues: patched });
    }
  }

  const report = {
    mode: APPLY ? 'apply' : 'dry-run',
    scanned: sheets.length,
    normalWorksheets: sheets.filter(isNormalWorksheet).length,
    changed: changes.length,
    unresolved,
  };
  console.log(JSON.stringify(report, null, 2));
  if (unresolved.length) throw new Error(`ยกเลิก: มี ${unresolved.length} Firing Sheets ที่หา Unit/FP owner ไม่ได้`);
  if (!APPLY || !changes.length) return;

  await prisma.$transaction(async (tx) => {
    for (const change of changes) {
      await tx.firingSheet.update({ where: { id: change.sheetId }, data: { cellValues: change.cellValues } });
    }
  }, { isolationLevel: 'Serializable', timeout: 30000 });

  const verified = await prisma.firingSheet.findMany({
    where: { id: { in: changes.map((change) => change.sheetId) } },
    select: { id: true, cellValues: true },
  });
  const failed = verified.filter((sheet) => (
    JSON.stringify(sheet.cellValues) !== JSON.stringify(changes.find((change) => change.sheetId === sheet.id)?.cellValues)
  ));
  console.log(JSON.stringify({ verified: verified.length, failed: failed.map((sheet) => sheet.id) }, null, 2));
  if (failed.length) throw new Error('Backfill verification failed');
}

main()
  .catch((error) => {
    console.error(error.message || error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
