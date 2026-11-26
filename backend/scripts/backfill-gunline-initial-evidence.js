const prisma = require('../src/db/prisma');
const {
  buildInitialFireOrderEvidence,
  mergeGunlinePresentationData,
  selectFiringSheetForCommand,
} = require('../src/services/gunline');

const APPLY = process.argv.includes('--apply');
const INITIAL_SOURCES = new Set(['FIRE_ORDER_SNAPSHOT', 'SPECIAL_CORRECTION_SNAPSHOT']);

function isInitialCommand(command = {}) {
  return INITIAL_SOURCES.has(String(command?.commandData?.source || '').toUpperCase());
}

function hasInitialRecord(commandData = {}) {
  return (Array.isArray(commandData.recordRows) ? commandData.recordRows : []).some((row) => {
    if (row?.roundId) return false;
    const start = Number(row?.shotSpan?.start ?? row?.shotNumber);
    const end = Number(row?.shotSpan?.end ?? row?.shotNumber);
    return Number.isInteger(start) && Number.isInteger(end) && start <= 1 && end >= 1;
  });
}

function groupByMission(records = []) {
  return records.reduce((map, record) => {
    const rows = map.get(record.missionId) || [];
    rows.push(record);
    map.set(record.missionId, rows);
    return map;
  }, new Map());
}

async function loadCommands(ids = null) {
  return prisma.gunlineCommand.findMany({
    where: ids ? { id: { in: ids } } : undefined,
    orderBy: [{ createdAt: 'asc' }, { gunNumber: 'asc' }],
  });
}

function verify(commands = []) {
  return commands.flatMap((command) => {
    if (!isInitialCommand(command)) return [];
    const result = buildInitialFireOrderEvidence(command);
    const problems = [...result.missingFields];
    if (!result.evidence) problems.push('initialEvidence');
    if (!hasInitialRecord(command.commandData)) problems.push('initialRecord');
    return problems.length ? [{ commandId: command.id, targetNumber: command.targetNumber, problems }] : [];
  });
}

async function main() {
  const commands = (await loadCommands()).filter(isInitialCommand);
  const missionIds = [...new Set(commands.map((command) => command.missionId))];
  const [sheets, rounds] = await Promise.all([
    prisma.firingSheet.findMany({
      where: { missionId: { in: missionIds } },
      orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }],
    }),
    prisma.missionRound.findMany({
      where: { missionId: { in: missionIds } },
      orderBy: [{ missionId: 'asc' }, { roundSeq: 'asc' }, { firedAt: 'asc' }],
    }),
  ]);
  const sheetsByMission = groupByMission(sheets);
  const roundsByMission = groupByMission(rounds);
  const changes = [];
  const unresolved = [];

  for (const command of commands) {
    const result = buildInitialFireOrderEvidence(command);
    if (!result.evidence) {
      unresolved.push({
        commandId: command.id,
        missionId: command.missionId,
        targetNumber: command.targetNumber,
        gunNumber: command.gunNumber,
        missingFields: result.missingFields,
      });
      continue;
    }
    const hasEvidence = Boolean(command.commandData?.initialEvidence);
    const hasRecord = hasInitialRecord(command.commandData);
    if (hasEvidence && hasRecord) continue;

    const missionSheets = sheetsByMission.get(command.missionId) || [];
    const sheet = selectFiringSheetForCommand(missionSheets, command);
    const commandData = mergeGunlinePresentationData({
      ...command.commandData,
      initialEvidence: result.evidence,
    }, sheet, roundsByMission.get(command.missionId) || []);
    changes.push({ command, commandData, repairedEvidence: !hasEvidence, repairedRecord: !hasRecord });
  }

  console.log(JSON.stringify({
    mode: APPLY ? 'apply' : 'dry-run',
    scanned: commands.length,
    repairable: changes.length,
    unresolved,
    targets: changes.map(({ command, repairedEvidence, repairedRecord }) => ({
      commandId: command.id,
      missionId: command.missionId,
      targetNumber: command.targetNumber,
      gunNumber: command.gunNumber,
      repairedEvidence,
      repairedRecord,
    })),
  }, null, 2));

  if (unresolved.length) {
    throw new Error(`ยกเลิก: มี ${unresolved.length} คำสั่งที่หา Initial Fire Order evidence แบบ deterministic ไม่ได้`);
  }
  if (!APPLY || !changes.length) return;

  await prisma.$transaction(async (tx) => {
    for (const change of changes) {
      await tx.gunlineCommand.update({
        where: { id: change.command.id },
        data: { commandData: change.commandData },
      });
    }
  }, { isolationLevel: 'Serializable', timeout: 30000 });

  const repaired = await loadCommands(changes.map(({ command }) => command.id));
  const remaining = verify(repaired);
  console.log(JSON.stringify({ verified: repaired.length, remaining }, null, 2));
  if (remaining.length) throw new Error('Gunline Initial Fire Order evidence backfill verification failed');
}

main()
  .catch((error) => {
    console.error(error.message || error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
