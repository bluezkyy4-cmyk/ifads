const prisma = require('../src/db/prisma');
const {
  FIRST_GUN_PLATOON,
  SECOND_GUN_PLATOON,
} = require('../src/services/firingUnitPlatoons');
const {
  PLATOON_SPLIT_SOURCE_INCLUDE,
  analyzePlatoonFdcSource,
  reconcilePlatoonFdc,
  stationOwnerIds,
} = require('../src/services/firingUnitPlatoonFdc');

const APPLY = process.argv.includes('--apply');

function unitLabel(unit) {
  return unit?.shortName || unit?.unitName || unit?.callSign || unit?.id || 'unknown';
}

function ownerMap(source) {
  const ownerIds = stationOwnerIds(source?.fireStation);
  return {
    [FIRST_GUN_PLATOON]: ownerIds,
    [SECOND_GUN_PLATOON]: ownerIds,
  };
}

async function loadSources(ids = null) {
  return prisma.firingUnit.findMany({
    where: {
      parentFiringUnitId: null,
      platoonUnits: { some: {} },
      ...(ids ? { id: { in: ids } } : {}),
    },
    orderBy: [{ scenarioId: 'asc' }, { createdAt: 'asc' }],
    include: PLATOON_SPLIT_SOURCE_INCLUDE,
  });
}

function inspect(source) {
  const owners = ownerMap(source);
  if (!owners[FIRST_GUN_PLATOON].length) {
    return {
      status: 'conflict',
      code: 'PLATOON_SOURCE_FDC_OWNER_REQUIRED',
      reasons: ['FDC เดิมไม่มีเจ้าหน้าที่ให้ clone'],
    };
  }
  return analyzePlatoonFdcSource(source, { ownerUserIdsByPlatoon: owners });
}

function summarize(sources) {
  return sources.map((source) => ({
    sourceFiringUnitId: source.id,
    scenarioId: source.scenarioId,
    unit: unitLabel(source),
    sourceFireStationId: source.fireStationId || null,
    ownerUserIds: stationOwnerIds(source.fireStation),
    ...inspect(source),
  }));
}

async function main() {
  const sources = await loadSources();
  const before = summarize(sources);
  console.log(JSON.stringify({
    mode: APPLY ? 'apply' : 'dry-run',
    scanned: before.length,
    changed: before.filter((row) => row.status === 'changed').length,
    complete: before.filter((row) => row.status === 'complete').length,
    conflicts: before.filter((row) => row.status === 'conflict').length,
    groups: before,
  }, null, 2));
  if (!APPLY) return;

  const applied = [];
  const conflicts = before.filter((row) => row.status === 'conflict');
  for (const row of before.filter((candidate) => candidate.status === 'changed')) {
    try {
      const result = await prisma.$transaction(
        (tx) => reconcilePlatoonFdc(tx, {
          sourceFiringUnitId: row.sourceFiringUnitId,
          ownerUserIdsByPlatoon: {
            [FIRST_GUN_PLATOON]: row.ownerUserIds,
            [SECOND_GUN_PLATOON]: row.ownerUserIds,
          },
        }),
        { isolationLevel: 'Serializable', timeout: 30000 }
      );
      applied.push({
        sourceFiringUnitId: row.sourceFiringUnitId,
        unit: row.unit,
        firingUnitIds: result.units.map((unit) => unit.id),
        fireStationIds: result.stations.map((station) => station.id),
      });
    } catch (error) {
      conflicts.push({
        ...row,
        status: 'conflict',
        code: error.code || 'PLATOON_FDC_BACKFILL_FAILED',
        reasons: [error.message || String(error)],
      });
    }
  }

  const verifiedSources = await loadSources(applied.map((row) => row.sourceFiringUnitId));
  const verification = summarize(verifiedSources);
  const remaining = verification.filter((row) => row.status !== 'complete');
  console.log(JSON.stringify({
    applied,
    conflicts,
    verified: verification.length,
    remaining,
  }, null, 2));
  if (remaining.length) throw new Error('Platoon FDC backfill verification failed');
}

main()
  .catch((error) => {
    console.error(error.message || error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
