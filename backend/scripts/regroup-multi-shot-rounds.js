require('dotenv').config();
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const prisma = require('../src/db/prisma');
const { explicitRoundNumbers } = require('../src/services/missionRoundBatch');

const apply = process.argv.includes('--apply');
const MAX_CREATED_GAP_MS = 100;

function jsonObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function isObservation(round) {
  return String(round?.corrections?.recordKind || '').trim().toLowerCase() === 'observation';
}

function stableValue(value) {
  if (Array.isArray(value)) return value.map(stableValue);
  if (!value || typeof value !== 'object') return value;
  return Object.keys(value).sort().reduce((result, key) => {
    result[key] = stableValue(value[key]);
    return result;
  }, {});
}

function payloadSignature(round) {
  const corrections = { ...jsonObject(round.corrections) };
  const ammo = { ...jsonObject(round.ammo) };
  delete corrections.roundLabel;
  delete corrections.shotSpan;
  delete ammo.roundLabel;
  delete ammo.count;
  const payload = stableValue({
    corrections,
    computed: round.computed,
    ammo,
    gunDispatchRequired: round.gunDispatchRequired,
  });
  return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

function roundShotNumber(round) {
  return explicitRoundNumbers(round?.ammo?.roundLabel ?? round?.corrections?.roundLabel)[0] || null;
}

function sameContext(left, right) {
  return String(left?.firingPointId || '') === String(right?.firingPointId || '')
    && String(left?.firingUnitId || '') === String(right?.firingUnitId || '');
}

function closeCreatedTime(left, right) {
  const leftTime = new Date(left?.firedAt || 0).getTime();
  const rightTime = new Date(right?.firedAt || 0).getTime();
  return Number.isFinite(leftTime)
    && Number.isFinite(rightTime)
    && Math.abs(rightTime - leftTime) <= MAX_CREATED_GAP_MS;
}

function findCandidateGroups(mission) {
  const dispatchRoundIds = new Set(mission.rounds
    .filter((round) => Number(round?._count?.gunEvidenceDispatches || 0) > 0)
    .map((round) => round.id));
  const observedShots = new Set(mission.rounds
    .filter(isObservation)
    .flatMap((round) => explicitRoundNumbers(round?.ammo?.roundLabel ?? round?.corrections?.roundLabel)));
  const firedShots = new Set((mission.fireEvents || []).map((event) => Number(event.shotNumber)));
  const corrections = mission.rounds.filter((round) => !isObservation(round) && Number(round?.ammo?.count || 1) === 1);
  const groups = [];
  let current = [];

  const flush = () => {
    if (current.length >= 2) groups.push(current);
    current = [];
  };

  corrections.forEach((round) => {
    const shot = roundShotNumber(round);
    const previous = current[current.length - 1];
    const previousShot = roundShotNumber(previous);
    const unsafe = !shot
      || dispatchRoundIds.has(round.id)
      || observedShots.has(shot)
      || firedShots.has(shot);
    const continues = previous
      && !unsafe
      && Number(round.roundSeq) === Number(previous.roundSeq) + 1
      && shot === previousShot + 1
      && sameContext(previous, round)
      && closeCreatedTime(previous, round)
      && payloadSignature(previous) === payloadSignature(round);

    if (!continues) flush();
    if (!unsafe) current.push(round);
  });
  flush();
  return groups;
}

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
      fireEvents: { select: { shotNumber: true, firingPointId: true, firingUnitId: true } },
    },
  });

  const candidates = missions.flatMap((mission) => (
    findCandidateGroups(mission).map((rounds) => ({ mission, rounds }))
  ));
  const report = {
    mode: apply ? 'apply' : 'dry-run',
    safetyWindowMs: MAX_CREATED_GAP_MS,
    groups: candidates.length,
    rowsBefore: candidates.reduce((sum, item) => sum + item.rounds.length, 0),
    rowsAfter: candidates.length,
    targets: candidates.map(({ mission, rounds }) => ({
      missionId: mission.id,
      targetNumber: mission.targetNumber,
      cffNumber: mission.cffNumber,
      survivorRoundId: rounds[0].id,
      removedRoundIds: rounds.slice(1).map((round) => round.id),
      shots: rounds.map(roundShotNumber),
    })),
  };
  console.log(JSON.stringify(report, null, 2));
  if (!apply) return;

  const backupPath = path.join(os.tmpdir(), `fdc-regroup-multi-shot-rounds-${Date.now()}.json`);
  fs.writeFileSync(backupPath, JSON.stringify({
    createdAt: new Date().toISOString(),
    report,
    groups: candidates.map(({ mission, rounds }) => ({ missionId: mission.id, rounds })),
  }, null, 2));
  console.log(`Backup: ${backupPath}`);

  for (const { rounds } of candidates) {
    const survivor = rounds[0];
    const shots = rounds.map(roundShotNumber);
    const start = shots[0];
    const end = shots[shots.length - 1];
    const count = shots.length;
    const roundLabel = shots.join(' - ');
    await prisma.$transaction(async (tx) => {
      await tx.missionRound.update({
        where: { id: survivor.id },
        data: {
          corrections: {
            ...jsonObject(survivor.corrections),
            roundLabel,
            shotSpan: { start, end, count },
          },
          ammo: { ...jsonObject(survivor.ammo), count, roundLabel },
        },
      });
      await tx.missionRound.deleteMany({
        where: { id: { in: rounds.slice(1).map((round) => round.id) } },
      });
    }, { isolationLevel: 'Serializable' });
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
