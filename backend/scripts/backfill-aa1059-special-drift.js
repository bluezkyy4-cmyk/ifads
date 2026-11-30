const prisma = require('../src/db/prisma');
const { roundHalfToEven } = require('../src/services/m17AdjustFiring');

const APPLY = process.argv.includes('--apply');
const MISSION_ID = 'a7f8fb4a-4571-4456-8e96-2ad66b0c05a1';
const TARGET_NUMBER = 'AA1059';

function clone(value) {
  return value == null ? value : JSON.parse(JSON.stringify(value));
}

function normalizeMils(value) {
  const rounded = roundHalfToEven(value, 1);
  return ((rounded % 6400) + 6400) % 6400;
}

function signedMils(value) {
  const rounded = roundHalfToEven(value, 1);
  return `${rounded >= 0 ? '+' : ''}${rounded}`;
}

function worksheetMils(value) {
  return String(roundHalfToEven(value, 1));
}

function patchTotals(totalCorrections, expected) {
  return {
    ...(totalCorrections || {}),
    totDfCorr: {
      value: expected.drift,
      display: signedMils(expected.drift),
    },
  };
}

function patchFinalData(finalData, expected) {
  return {
    ...(finalData || {}),
    tableFDriftRaw: expected.driftRaw,
    drift: expected.drift,
    directionCorrectionLabel: 'DFT',
    directionCorrectionToFire: expected.drift,
    totalDeflectionCorrection: expected.drift,
    deflection: expected.deflection,
  };
}

function patchWorksheetCells(worksheetCells, expected) {
  return {
    ...(worksheetCells || {}),
    63: signedMils(expected.drift),
    106: String(expected.deflection),
  };
}

function patchSubsequentResult(result, expected) {
  if (!result) return result;
  return {
    ...result,
    tableFDriftRaw: expected.driftRaw,
    driftMils: expected.drift,
    totDfCorr: expected.drift,
    directionCorrectionLabel: 'DFT',
    directionCorrectionToFire: expected.drift,
    result: result.result
      ? { ...result.result, deflection: expected.deflection }
      : result.result,
  };
}

function patchSpecialCorrection(specialCorrection, expected) {
  if (!specialCorrection) return specialCorrection;
  return {
    ...specialCorrection,
    driftRaw: expected.driftRaw,
    drift: expected.drift,
    directionCorrectionLabel: 'DFT',
    directionCorrectionToFire: expected.drift,
    deflectionToFire: expected.deflection,
    finalData: patchFinalData(specialCorrection.finalData, expected),
    totalCorrections: patchTotals(specialCorrection.totalCorrections, expected),
  };
}

function patchMetadata(metadata, expected) {
  if (!metadata) return metadata;
  const next = clone(metadata);
  next.specialCorrection = patchSpecialCorrection(next.specialCorrection, expected);
  next.subsequentResult = patchSubsequentResult(next.subsequentResult, expected);
  if (next.subsequentMeta) {
    next.subsequentMeta.totalCorrections = patchTotals(
      next.subsequentMeta.totalCorrections,
      expected,
    );
    next.subsequentMeta.specialCorrection = patchSpecialCorrection(
      next.subsequentMeta.specialCorrection,
      expected,
    );
  }
  return next;
}

function patchSnapshotRow(row, expected) {
  return {
    ...row,
    deflection: expected.deflection,
    totalDfCorrection: expected.drift,
    finalData: patchFinalData(row.finalData, expected),
    totalCorrections: patchTotals(row.totalCorrections, expected),
    worksheetCells: patchWorksheetCells(row.worksheetCells, expected),
    metadata: patchMetadata(row.metadata, expected),
  };
}

function patchSpecialFireData(snapshot, expectedByKey) {
  const batchId = snapshot?.batchId;
  if (!expectedByKey.has(`${batchId}:1`)) return snapshot;
  return {
    ...snapshot,
    rows: (snapshot.rows || []).map((row) => {
      const expected = expectedByKey.get(`${batchId}:${Number(row.gun)}`);
      return expected ? patchSnapshotRow(row, expected) : row;
    }),
  };
}

function patchIssuedFireOrder(fireOrder, expectedByKey) {
  if (!fireOrder) return fireOrder;
  const next = clone(fireOrder);
  if (next.computationSnapshot?.specialCorrectionFireData) {
    next.computationSnapshot.specialCorrectionFireData = patchSpecialFireData(
      next.computationSnapshot.specialCorrectionFireData,
      expectedByKey,
    );
  }
  if (next.specialCorrectionFireData) {
    next.specialCorrectionFireData = patchSpecialFireData(
      next.specialCorrectionFireData,
      expectedByKey,
    );
  }
  return next;
}

function patchDedicatedSheetFireOrder(fireOrder, expected) {
  if (!fireOrder) return fireOrder;
  return {
    ...fireOrder,
    specialCorrection: {
      ...(fireOrder.specialCorrection || {}),
      finalData: patchFinalData(fireOrder.specialCorrection?.finalData, expected),
      totalCorrections: patchTotals(fireOrder.specialCorrection?.totalCorrections, expected),
    },
  };
}

function extractGunNumber(label) {
  const match = String(label || '').match(/#\s*(\d+)/);
  return match ? Number(match[1]) : null;
}

function patchMassSheetCells(cellValues, expectedByUnitGun, primaryExpected = null) {
  const next = clone(cellValues || {});
  if (primaryExpected) {
    next['63'] = signedMils(primaryExpected.drift);
    next['106'] = String(primaryExpected.deflection);
  }
  const record = next.__massFireRecordRows;
  if (!Array.isArray(record?.rows)) return next;

  record.rows = record.rows.map((row, index) => {
    if (String(row?.kind || '').toUpperCase() !== 'INITIAL') return row;
    const gun = extractGunNumber(row?.cells?.['4']);
    const expected = expectedByUnitGun.get(`${row?.firingUnitId}:${gun}`);
    if (!expected) return row;
    const cells = {
      ...(row.cells || {}),
      7: worksheetMils(expected.drift),
      8: String(expected.deflection),
    };
    const base = 144 + (index * 16);
    next[String(base + 7)] = cells[7];
    next[String(base + 8)] = cells[8];
    return { ...row, cells };
  });
  return next;
}

function patchGunlineCommandData(commandData, expected) {
  const next = clone(commandData || {});
  next.df = expected.deflection;
  if (next.initialEvidence?.fireData) {
    next.initialEvidence.fireData.df = expected.deflection;
  }
  if (Array.isArray(next.recordRows)) {
    next.recordRows = next.recordRows.map((row) => ({ ...row, df: expected.deflection }));
  }
  return next;
}

function tableFDrift(gunResult) {
  const range = Number(gunResult.finalData?.entryRange ?? gunResult.finalData?.range);
  const curve = String(gunResult.metadata?.subsequentMeta?.curve ?? 0);
  const allRows = gunResult.metadata?.subsequentMeta?.tableFData;
  const rows = (Array.isArray(allRows) ? allRows : [])
    .filter((row) => String(row.curve ?? 0) === curve)
    .filter((row) => Number.isFinite(Number(row.range)) && Number.isFinite(Number(row.drift_mils)))
    .sort((left, right) => Number(left.range) - Number(right.range));
  if (!Number.isFinite(range) || rows.length < 2) {
    throw new Error(`Table F evidence missing for gun ${gunResult.gunNumber}`);
  }
  const lower = [...rows].reverse().find((row) => Number(row.range) <= range) || rows[0];
  const upper = rows.find((row) => Number(row.range) >= range) || rows[rows.length - 1];
  const lowerRange = Number(lower.range);
  const upperRange = Number(upper.range);
  const ratio = upperRange === lowerRange ? 0 : (range - lowerRange) / (upperRange - lowerRange);
  const raw = Number(lower.drift_mils)
    + ((Number(upper.drift_mils) - Number(lower.drift_mils)) * ratio);
  return {
    raw: roundHalfToEven(raw, 0.1),
    expressed: roundHalfToEven(raw, 1),
  };
}

function buildExpected(batch) {
  return batch.gunResults.map((gunResult) => {
    const chartDeflection = Number(gunResult.finalData?.chartDeflection);
    const driftEvidence = tableFDrift(gunResult);
    if (!Number.isFinite(chartDeflection)) {
      throw new Error(`Chart deflection missing for ${batch.id} gun ${gunResult.gunNumber}`);
    }
    return {
      batchId: batch.id,
      firingUnitId: batch.firingUnitId,
      gun: gunResult.gunNumber,
      firingSheetId: gunResult.firingSheetId,
      chartDeflection,
      driftRaw: driftEvidence.raw,
      drift: driftEvidence.expressed,
      deflection: normalizeMils(chartDeflection + driftEvidence.expressed),
    };
  });
}

function verificationProblems({
  gunResults,
  dedicatedSheets,
  setups,
  mission,
  massSheets,
  commands,
  expectedByKey,
  expectedByUnitGun,
}) {
  const problems = [];
  for (const result of gunResults) {
    const expected = expectedByKey.get(`${result.batchId}:${result.gunNumber}`);
    if (!expected) continue;
    if (Number(result.totalCorrections?.totDfCorr?.value) !== expected.drift) problems.push(`batch ${result.batchId} #${result.gunNumber} DFT`);
    if (Number(result.finalData?.deflection) !== expected.deflection) problems.push(`batch ${result.batchId} #${result.gunNumber} DF`);
    if (result.worksheetCells?.['63'] !== signedMils(expected.drift)) problems.push(`batch ${result.batchId} #${result.gunNumber} cell 63`);
    if (result.worksheetCells?.['106'] !== String(expected.deflection)) problems.push(`batch ${result.batchId} #${result.gunNumber} cell 106`);
  }
  for (const sheet of dedicatedSheets) {
    const expected = [...expectedByKey.values()].find((item) => item.firingSheetId === sheet.id);
    if (!expected) continue;
    if (sheet.cellValues?.['63'] !== signedMils(expected.drift)) problems.push(`${sheet.name} cell 63`);
    if (sheet.cellValues?.['106'] !== String(expected.deflection)) problems.push(`${sheet.name} cell 106`);
  }
  for (const setup of setups) {
    const snapshot = setup.controls?.issuedFireOrder?.computationSnapshot?.specialCorrectionFireData;
    for (const row of snapshot?.rows || []) {
      const expected = expectedByKey.get(`${snapshot.batchId}:${row.gun}`);
      if (expected && (Number(row.totalDfCorrection) !== expected.drift || Number(row.deflection) !== expected.deflection)) {
        problems.push(`setup ${setup.id} #${row.gun}`);
      }
    }
  }
  const legacy = mission.fireOrder?.computationSnapshot?.specialCorrectionFireData;
  for (const row of legacy?.rows || []) {
    const expected = expectedByKey.get(`${legacy.batchId}:${row.gun}`);
    if (expected && (Number(row.totalDfCorrection) !== expected.drift || Number(row.deflection) !== expected.deflection)) {
      problems.push(`legacy mission #${row.gun}`);
    }
  }
  for (const sheet of massSheets) {
    const snapshot = sheet.fireOrder?.computationSnapshot?.specialCorrectionFireData;
    const primaryExpected = sheet.firingUnitId
      ? expectedByUnitGun.get(`${sheet.firingUnitId}:${Number(snapshot?.primaryGunNumber || 1)}`)
      : null;
    if (primaryExpected && (
      sheet.cellValues?.['63'] !== signedMils(primaryExpected.drift)
      || sheet.cellValues?.['106'] !== String(primaryExpected.deflection)
    )) {
      problems.push(`${sheet.name} primary cells`);
    }
    for (const row of sheet.cellValues?.__massFireRecordRows?.rows || []) {
      if (String(row?.kind || '').toUpperCase() !== 'INITIAL') continue;
      const gun = extractGunNumber(row?.cells?.['4']);
      const expected = expectedByUnitGun.get(`${row.firingUnitId}:${gun}`);
      if (expected && (row.cells?.['7'] !== worksheetMils(expected.drift) || row.cells?.['8'] !== String(expected.deflection))) {
        problems.push(`${sheet.name} #${gun}`);
      }
    }
  }
  for (const command of commands) {
    const expected = expectedByUnitGun.get(`${command.firingUnitId}:${command.gunNumber}`);
    if (expected && Number(command.commandData?.df) !== expected.deflection) {
      problems.push(`gunline ${command.firingUnitId} #${command.gunNumber}`);
    }
  }
  return problems;
}

async function loadState() {
  const mission = await prisma.fireMission.findUnique({ where: { id: MISSION_ID } });
  if (!mission || mission.targetNumber !== TARGET_NUMBER) {
    throw new Error(`Expected ${TARGET_NUMBER} at mission ${MISSION_ID}`);
  }
  const setups = await prisma.missionFiringPointSetup.findMany({
    where: { missionId: MISSION_ID },
    orderBy: { firingUnitId: 'asc' },
  });
  const batchIds = [...new Set(setups
    .map((setup) => setup.controls?.issuedFireOrder?.computationSnapshot?.specialCorrectionFireData?.batchId)
    .filter(Boolean))];
  if (batchIds.length !== 2) throw new Error(`Expected 2 issued Special Correction batches, found ${batchIds.length}`);
  const batches = await prisma.specialCorrectionBatch.findMany({
    where: { id: { in: batchIds } },
    include: { gunResults: { orderBy: { gunNumber: 'asc' } } },
    orderBy: { firingUnitId: 'asc' },
  });
  if (batches.length !== 2 || batches.some((batch) => batch.gunResults.length !== 6)) {
    throw new Error('Expected exactly 6 guns in each issued Special Correction batch');
  }
  const expected = batches.flatMap(buildExpected);
  const firingSheetIds = expected.map((item) => item.firingSheetId).filter(Boolean);
  const massFireGroupId = setups
    .map((setup) => setup.controls?.issuedFireOrder?.massFire?.groupId)
    .find(Boolean);
  if (!massFireGroupId) throw new Error('Issued Mass Fire group is missing');
  const [dedicatedSheets, massSheets, commands] = await Promise.all([
    prisma.firingSheet.findMany({ where: { id: { in: firingSheetIds } } }),
    prisma.firingSheet.findMany({ where: { massFireGroupId } }),
    prisma.gunlineCommand.findMany({ where: { missionId: MISSION_ID } }),
  ]);
  if (dedicatedSheets.length !== 12 || massSheets.length !== 3 || commands.length !== 12) {
    throw new Error(`Evidence set mismatch: dedicated=${dedicatedSheets.length}, mass=${massSheets.length}, commands=${commands.length}`);
  }
  return { mission, setups, batches, expected, dedicatedSheets, massSheets, commands, massFireGroupId };
}

async function main() {
  const state = await loadState();
  const expectedByKey = new Map(state.expected.map((item) => [`${item.batchId}:${item.gun}`, item]));
  const expectedByUnitGun = new Map(state.expected.map((item) => [`${item.firingUnitId}:${item.gun}`, item]));
  console.log(JSON.stringify({
    mode: APPLY ? 'apply' : 'dry-run',
    missionId: MISSION_ID,
    targetNumber: TARGET_NUMBER,
    massFireGroupId: state.massFireGroupId,
    corrections: state.expected.map(({ firingUnitId, gun, chartDeflection, driftRaw, drift, deflection, firingSheetId }) => ({
      firingUnitId,
      gun,
      chartDeflection,
      driftRaw,
      drift,
      deflection,
      firingSheetId,
    })),
  }, null, 2));
  if (!APPLY) return;

  await prisma.$transaction(async (tx) => {
    for (const batch of state.batches) {
      for (const gunResult of batch.gunResults) {
        const expected = expectedByKey.get(`${batch.id}:${gunResult.gunNumber}`);
        await tx.specialCorrectionGunResult.update({
          where: { batchId_gunNumber: { batchId: batch.id, gunNumber: gunResult.gunNumber } },
          data: {
            totalCorrections: patchTotals(gunResult.totalCorrections, expected),
            finalData: patchFinalData(gunResult.finalData, expected),
            worksheetCells: patchWorksheetCells(gunResult.worksheetCells, expected),
            metadata: patchMetadata(gunResult.metadata, expected),
          },
        });
      }
    }

    for (const sheet of state.dedicatedSheets) {
      const expected = state.expected.find((item) => item.firingSheetId === sheet.id);
      await tx.firingSheet.update({
        where: { id: sheet.id },
        data: {
          cellValues: patchWorksheetCells(sheet.cellValues, expected),
          fireOrder: patchDedicatedSheetFireOrder(sheet.fireOrder, expected),
        },
      });
    }

    for (const setup of state.setups) {
      const controls = clone(setup.controls || {});
      controls.issuedFireOrder = patchIssuedFireOrder(controls.issuedFireOrder, expectedByKey);
      await tx.missionFiringPointSetup.update({
        where: { id: setup.id },
        data: { controls },
      });
    }

    await tx.fireMission.update({
      where: { id: MISSION_ID },
      data: { fireOrder: patchIssuedFireOrder(state.mission.fireOrder, expectedByKey) },
    });

    for (const sheet of state.massSheets) {
      const snapshot = sheet.fireOrder?.computationSnapshot?.specialCorrectionFireData;
      const primaryExpected = sheet.firingUnitId
        ? expectedByUnitGun.get(`${sheet.firingUnitId}:${Number(snapshot?.primaryGunNumber || 1)}`)
        : null;
      await tx.firingSheet.update({
        where: { id: sheet.id },
        data: {
          cellValues: patchMassSheetCells(sheet.cellValues, expectedByUnitGun, primaryExpected),
          fireOrder: patchIssuedFireOrder(sheet.fireOrder, expectedByKey),
        },
      });
    }

    for (const command of state.commands) {
      const expected = expectedByUnitGun.get(`${command.firingUnitId}:${command.gunNumber}`);
      await tx.gunlineCommand.update({
        where: { id: command.id },
        data: { commandData: patchGunlineCommandData(command.commandData, expected) },
      });
    }
  }, { isolationLevel: 'Serializable', timeout: 60000 });

  const verified = await loadState();
  const problems = verificationProblems({
    gunResults: verified.batches.flatMap((batch) => batch.gunResults),
    dedicatedSheets: verified.dedicatedSheets,
    setups: verified.setups,
    mission: verified.mission,
    massSheets: verified.massSheets,
    commands: verified.commands,
    expectedByKey,
    expectedByUnitGun,
  });
  console.log(JSON.stringify({ verified: problems.length === 0, problems }, null, 2));
  if (problems.length) throw new Error('AA1059 Special Correction drift verification failed');
}

main()
  .catch((error) => {
    console.error(error.stack || error.message || error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
