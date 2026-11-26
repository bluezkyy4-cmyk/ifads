const prisma = require('../src/db/prisma');
const {
  getFireOrderFiringPointId,
  getFireOrderFiringUnitId,
} = require('../src/services/fireConfirmation');
const { missionRoundContextKey } = require('../src/services/missionRoundContext');

const APPLY = process.argv.includes('--apply');

function cffUnitId(cff = {}) {
  return String(cff?.firingUnitId || cff?.firingUnit?.id || '');
}

function pair(firingUnitId, firingPointId, source) {
  if (!firingUnitId || !firingPointId) return null;
  return { firingUnitId: String(firingUnitId), firingPointId: String(firingPointId), source };
}

function inferRoundContext(mission, round) {
  const dispatchPairs = [...new Map((round.gunEvidenceDispatches || []).map((dispatch) => {
    const value = pair(dispatch.firingUnitId, dispatch.firingPointId, 'GUN_DISPATCH');
    return [missionRoundContextKey(value), value];
  }).filter(([key]) => key)).values()];
  if (dispatchPairs.length > 1) {
    return { error: `dispatch ระบุหลายคู่ (${dispatchPairs.map(missionRoundContextKey).join(', ')})` };
  }
  if (dispatchPairs.length === 1) return dispatchPairs[0];

  const firedAt = new Date(round.firedAt || 0).getTime();
  const precedingSetups = (mission.firingPointSetups || [])
    .filter((setup) => new Date(setup.createdAt || 0).getTime() <= firedAt)
    .sort((left, right) => new Date(right.createdAt || 0) - new Date(left.createdAt || 0));
  if (precedingSetups.length) {
    return pair(precedingSetups[0].firingUnitId, precedingSetups[0].firingPointId, 'SETUP_AT_RECORD_TIME');
  }

  if ((mission.firingPointSetups || []).length === 1) {
    const setup = mission.firingPointSetups[0];
    return pair(setup.firingUnitId, setup.firingPointId, 'ONLY_SETUP');
  }

  const orderPair = pair(
    getFireOrderFiringUnitId(mission.fireOrder || {}),
    getFireOrderFiringPointId(mission.fireOrder || {}),
    'LATEST_FIRE_ORDER',
  );
  if (orderPair) return orderPair;

  const unitId = cffUnitId(mission.cff);
  const unit = (mission.scenario?.firingUnits || []).find((item) => String(item.id) === unitId);
  if (unit?.activeFiringPointId) return pair(unitId, unit.activeFiringPointId, 'CFF_UNIT_ACTIVE_FP');
  const ownedPoints = (mission.scenario?.firingPoints || []).filter((point) => (
    String(point.firingUnitId || '') === unitId
  ));
  if (unitId && ownedPoints.length === 1) return pair(unitId, ownedPoints[0].id, 'CFF_UNIT_ONLY_FP');
  return { error: 'ไม่พบหลักฐาน Unit/FP ที่เชื่อถือได้' };
}

async function main() {
  const missions = await prisma.fireMission.findMany({
    where: { rounds: { some: {} } },
    include: {
      rounds: {
        include: { gunEvidenceDispatches: true },
        orderBy: [{ roundSeq: 'asc' }, { firedAt: 'asc' }],
      },
      firingPointSetups: { orderBy: { createdAt: 'asc' } },
      scenario: {
        select: {
          firingUnits: { select: { id: true, activeFiringPointId: true } },
          firingPoints: { select: { id: true, firingUnitId: true } },
        },
      },
    },
  });

  const assignments = [];
  const unresolved = [];
  for (const mission of missions) {
    const validUnits = new Set((mission.scenario?.firingUnits || []).map((item) => String(item.id)));
    const validPoints = new Set((mission.scenario?.firingPoints || []).map((item) => String(item.id)));
    for (const round of mission.rounds) {
      const existing = pair(round.firingUnitId, round.firingPointId, 'EXISTING');
      const inferred = existing || inferRoundContext(mission, round);
      if (!inferred || inferred.error || !validUnits.has(String(inferred.firingUnitId)) || !validPoints.has(String(inferred.firingPointId))) {
        unresolved.push({
          missionId: mission.id,
          cffNumber: mission.cffNumber,
          roundId: round.id,
          roundSeq: round.roundSeq,
          reason: inferred?.error || 'Unit/FP ไม่อยู่ใน Scenario',
        });
        continue;
      }
      assignments.push({
        missionId: mission.id,
        cffNumber: mission.cffNumber,
        roundId: round.id,
        oldRoundSeq: round.roundSeq,
        firedAt: round.firedAt,
        ...inferred,
      });
    }
  }

  const groups = new Map();
  for (const assignment of assignments) {
    const key = `${assignment.missionId}:${missionRoundContextKey(assignment)}`;
    const rows = groups.get(key) || [];
    rows.push(assignment);
    groups.set(key, rows);
  }
  for (const rows of groups.values()) {
    rows.sort((left, right) => (
      Number(left.oldRoundSeq) - Number(right.oldRoundSeq)
      || new Date(left.firedAt || 0) - new Date(right.firedAt || 0)
      || String(left.roundId).localeCompare(String(right.roundId))
    ));
    rows.forEach((row, index) => { row.newRoundSeq = index + 1; });
  }

  const report = {
    mode: APPLY ? 'apply' : 'dry-run',
    missions: missions.length,
    rounds: assignments.length + unresolved.length,
    assignments: assignments.length,
    contexts: groups.size,
    unresolved,
    sources: assignments.reduce((result, item) => {
      result[item.source] = (result[item.source] || 0) + 1;
      return result;
    }, {}),
  };
  console.log(JSON.stringify(report, null, 2));

  if (unresolved.length) {
    throw new Error(`ยกเลิก: มี ${unresolved.length} records ที่หา Unit/FP owner ไม่ได้`);
  }
  if (!APPLY) return;

  await prisma.$transaction(async (tx) => {
    for (const assignment of assignments) {
      await tx.missionRound.update({
        where: { id: assignment.roundId },
        data: {
          firingUnitId: assignment.firingUnitId,
          firingPointId: assignment.firingPointId,
          roundSeq: assignment.newRoundSeq,
        },
      });
    }
  }, { isolationLevel: 'Serializable', timeout: 30000 });

  const [missing, duplicateGroups, dispatchMismatches] = await Promise.all([
    prisma.missionRound.count({ where: { OR: [{ firingUnitId: null }, { firingPointId: null }] } }),
    prisma.$queryRaw`
      SELECT mission_id, firing_point_id, firing_unit_id, round_seq, COUNT(*)::int AS count
      FROM mission_rounds
      GROUP BY mission_id, firing_point_id, firing_unit_id, round_seq
      HAVING COUNT(*) > 1
    `,
    prisma.$queryRaw`
      SELECT d.id
      FROM mission_round_gun_dispatches d
      JOIN mission_rounds r ON r.id = d.round_id
      WHERE d.firing_point_id <> r.firing_point_id OR d.firing_unit_id <> r.firing_unit_id
    `,
  ]);
  console.log(JSON.stringify({ verified: { missing, duplicateGroups, dispatchMismatches } }, null, 2));
  if (missing || duplicateGroups.length || dispatchMismatches.length) {
    throw new Error('Backfill verification failed');
  }
}

main()
  .catch((error) => {
    console.error(error.message || error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
