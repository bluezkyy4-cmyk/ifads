const test = require('node:test');
const assert = require('node:assert/strict');
const {
  advanceGunlineShotFire,
  buildGunlineCommandData,
  buildGunlineRecordRowsFromSheet,
  canGunFireCommand,
  getFiringUnitGunNumbers,
  getGunlineEvidenceGate,
  getGunlineRequiredRounds,
  getGunlineShotAssignment,
  getGunlineShotProgress,
  getGunlineShotStatus,
  withGunlineShotStatus,
} = require('../src/services/gunline');

function firingSheet(cellValues = {}) {
  return { cellValues };
}

test('builds every physical gun slot from Unit Detail gunCount', () => {
  assert.deepEqual(getFiringUnitGunNumbers(4), [1, 2, 3, 4]);
  assert.deepEqual(getFiringUnitGunNumbers(6), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(getFiringUnitGunNumbers(null), [1, 2, 3, 4]);
});

function commandFixture(overrides = {}) {
  return {
    id: 'command-1',
    gunNumber: 1,
    status: 'READY',
    commandData: {
      recordRows: [{ shotNumber: 1, count: '③' }],
      shotStatuses: {
        1: { status: 'READY' },
      },
    },
    ...overrides,
  };
}

test('reads the ordered round count from circled Gun evidence', () => {
  assert.equal(getGunlineRequiredRounds(commandFixture(), 1), 3);
  assert.equal(getGunlineRequiredRounds({
    commandData: { worksheetDetails: { roundsToFireLabel: '㉑' } },
  }, 1), 21);
});

test('direct fire for effect keeps per-gun shots separate from unit ammunition total', () => {
  const rows = buildGunlineRecordRowsFromSheet(firingSheet({
    96: 'รบ.',
    102: 'ช.ไว',
    121: '④',
  }), {
    warningOrder: 'FIRE FOR EFFECT',
    method: '1',
    worksheetDetails: { roundsToFireLabel: '①' },
  });

  assert.equal(rows.length, 1);
  assert.equal(rows[0].recordFireType, 'ยิงหาผล');
  assert.equal(rows[0].count, '①');
  assert.deepEqual(rows[0].shotSpan, { start: 1, end: 1, count: 1 });
  assert.equal(rows[0].worksheetTotalAmmoCount, '④');
  assert.equal(getGunlineShotProgress({ commandData: { recordRows: rows } }, 1).remainingRounds, 1);
  const staleReadyProgress = getGunlineShotProgress({
    commandData: {
      recordRows: rows,
      shotStatuses: { 1: { status: 'READY', requiredRounds: 4, completedRounds: 0 } },
    },
  }, 1);
  assert.equal(staleReadyProgress.requiredRounds, 1);
  assert.equal(staleReadyProgress.remainingRounds, 1);
});

test('direct fire for effect uses two shots per gun while retaining an eight-round unit total', () => {
  const rows = buildGunlineRecordRowsFromSheet(firingSheet({ 121: '⑧' }), {
    warningOrder: 'FIRE FOR EFFECT',
    roundsPerGun: 2,
    method: '2',
    worksheetDetails: { roundsToFireLabel: '②' },
  });

  assert.equal(rows[0].count, '②');
  assert.deepEqual(rows[0].shotSpan, { start: 1, end: 2, count: 2 });
  assert.equal(rows[0].worksheetTotalAmmoCount, '⑧');
});

test('reads Mass Fire evidence from projected rows beyond the 13 physical worksheet rows', () => {
  const repeatRound = {
    id: 'mass-repeat-14',
    roundSeq: 14,
    firingUnitId: 'unit-a',
    firingPointId: 'fp-a',
    corrections: { recordKind: 'correction', fireType: 'ยิงซ้ำ' },
    ammo: { count: 3, shell: 'HE', fuze: 'Q' },
    gunDispatchRequired: true,
  };
  const projectedRows = Array.from({ length: 14 }, (_, index) => (
    index === 13
      ? {
        key: 'round:mass-repeat-14',
        kind: 'REPEAT',
        roundId: repeatRound.id,
        cells: { 0: 'ยิงซ้ำ', 6: '5900', 8: '5906', 9: '6810', 13: '466', 14: '⑱', 15: 'รบ.ช.ไว' },
      }
      : { key: `separator:${index}`, separator: true, cells: {} }
  ));
  const rows = buildGunlineRecordRowsFromSheet(firingSheet({
    __massFireRecordRows: { version: 2, role: 'MEMBER', rows: projectedRows },
  }), { allowUnsentEvidence: true }, [repeatRound]);

  assert.equal(rows.length, 1);
  assert.equal(rows[0].roundId, repeatRound.id);
  assert.equal(rows[0].count, '③');
  assert.equal(rows[0].df, '5906');
  assert.equal(rows[0].cells.df, 'R14.9');
});

test('READY accepts Initial Fire Order evidence but blocks an unsent correction', () => {
  const initialCommand = {
    commandData: {
      recordRows: [{
        shotNumber: 1,
        shotSpan: { start: 1, end: 2, count: 2 },
        count: '②',
      }],
    },
  };
  assert.equal(getGunlineEvidenceGate(initialCommand, 1).allowed, true);
  assert.equal(getGunlineEvidenceGate(initialCommand, 2).allowed, true);
  assert.equal(getGunlineEvidenceGate(initialCommand, 3).allowed, false);
  assert.equal(getGunlineEvidenceGate(initialCommand, 3).code, 'GUN_EVIDENCE_NOT_DISPATCHED');

  const unsentCorrection = {
    commandData: {
      recordRows: [{
        roundId: 'round-2',
        shotNumber: 2,
        shotSpan: { start: 2, end: 2, count: 1 },
        count: '①',
      }],
    },
  };
  assert.equal(getGunlineEvidenceGate(unsentCorrection, 2).allowed, false);
  assert.match(getGunlineEvidenceGate(unsentCorrection, 2).reason, /ส่งหลักฐาน/);
});

test('EOM blocks Gunline before the missing-evidence gate is evaluated', () => {
  const result = canGunFireCommand({
    endOfMission: true,
    commandData: { recordRows: [] },
  }, 1, { shotNumber: 14 });

  assert.deepEqual(result, {
    allowed: false,
    code: 'GUNLINE_END_OF_MISSION',
    reason: 'จบภารกิจแล้ว',
  });
});

test('shot assignment identifies firing and loaded-only guns independently from evidence', () => {
  const command = {
    commandData: {
      isAdjustFire: true,
      adjustingGunNumber: 2,
      recordRows: [],
    },
  };
  assert.equal(getGunlineShotAssignment(command, 2, { shotNumber: 1 }).allowed, true);
  assert.equal(getGunlineShotAssignment(command, 1, { shotNumber: 1 }).code, 'GUN_NOT_ELIGIBLE');
  assert.equal(canGunFireCommand(command, 2, { shotNumber: 1 }).code, 'GUN_EVIDENCE_NOT_DISPATCHED');
});

test('READY unlocks every actual shot covered by persisted Gun evidence', () => {
  const dispatchedCommand = {
    commandData: {
      gunEvidenceRows: {
        'round-repeat': {
          dispatchId: 'dispatch-1',
          sentAt: '2026-11-18T09:00:00.000Z',
          version: 1,
          record: {
            roundId: 'round-repeat',
            shotNumber: 2,
            shotSpan: { start: 2, end: 4, count: 3 },
          },
        },
      },
      recordRows: [{
        roundId: 'round-repeat',
        dispatchId: 'dispatch-1',
        dispatchedAt: '2026-11-18T09:00:00.000Z',
        shotNumber: 2,
        shotSpan: { start: 2, end: 4, count: 3 },
        count: '③',
      }],
    },
  };

  assert.equal(getGunlineEvidenceGate(dispatchedCommand, 2).allowed, true);
  assert.equal(getGunlineEvidenceGate(dispatchedCommand, 3).allowed, true);
  assert.equal(getGunlineEvidenceGate(dispatchedCommand, 4).allowed, true);
  assert.equal(getGunlineEvidenceGate(dispatchedCommand, 5).allowed, false);
});

test('READY recovers a dispatched Mass Fire shot when stored recordRows has not been projected yet', () => {
  const dispatchedCommand = {
    commandData: {
      recordRows: [{
        shotNumber: 1,
        shotSpan: { start: 1, end: 1, count: 1 },
        count: '①',
      }],
      gunEvidenceRows: {
        'round-2': {
          dispatchId: 'dispatch-2',
          sentAt: '2026-11-26T10:16:35.591Z',
          version: 1,
          record: {
            roundId: 'round-2',
            shotNumber: 2,
            shotSpan: { start: 2, end: 2, count: 1 },
            recordFireType: 'ปรับการยิง',
            df: '0574',
            qe: '649',
          },
        },
      },
    },
  };

  assert.equal(getGunlineEvidenceGate(dispatchedCommand, 2).allowed, true);
  assert.equal(getGunlineEvidenceGate(dispatchedCommand, 2).source, 'GUN_EVIDENCE_DISPATCH');
});

test('legacy adjust fire continues to use its initial worksheet count per gun', () => {
  const rows = buildGunlineRecordRowsFromSheet(firingSheet({ 121: '②' }), {
    warningOrder: 'ADJUST FIRE',
    method: '1',
    worksheetDetails: { roundsToFireLabel: '①' },
  });

  assert.equal(rows[0].recordFireType, 'ปรับการยิง');
  assert.equal(rows[0].count, '②');
  assert.deepEqual(rows[0].shotSpan, { start: 1, end: 2, count: 2 });
});

test('new Gunline commands persist the correct initial rounds per gun', () => {
  const mission = {
    id: 'mission-ffe',
    cffNumber: 31,
    targetNumber: 'AA1031',
    cff: { warningOrder: 'FIRE FOR EFFECT', projectile: 'HE', fuze: 'Q' },
  };
  const firingUnit = { id: 'unit-473', unitName: 'ร้อย.ป.473', callSign: '473', gunCount: 4 };
  const firingPoint = { id: 'fp-a', name: 'FP A', firingUnitId: firingUnit.id };
  const fireOrder = {
    issuedAt: '2026-11-26T10:00:00.000Z',
    unitToFire: 'BATTERY',
    methodOfFireEffect: '1',
    computationSnapshot: {
      values: { deflectionToFire: 5964, qe: 370 },
      controls: { firingPointId: firingPoint.id, selectedFiringUnitId: firingUnit.id },
    },
  };
  const effect = buildGunlineCommandData({ mission, fireOrder, firingUnit, firingPoint, gunNumber: 1 });
  assert.equal(effect.commandData.roundsPerGun, 1);
  assert.equal(effect.commandData.worksheetDetails.roundsToFireLabel, '①');
  assert.equal(effect.commandData.initialEvidence.kind, 'INITIAL_FIRE_ORDER');
  assert.deepEqual(effect.commandData.initialEvidence.shotSpan, { start: 1, end: 1, count: 1 });
  assert.equal(effect.commandData.initialEvidence.fireData.df, 5964);
  assert.equal(effect.commandData.initialEvidence.fireData.qe, 370);
  assert.equal(effect.commandData.recordRows.length, 1);
  assert.equal(getGunlineEvidenceGate({ commandData: effect.commandData }, 1).allowed, true);

  const adjustment = buildGunlineCommandData({
    mission: { ...mission, cff: { ...mission.cff, warningOrder: 'ADJUST FIRE' } },
    fireOrder: { ...fireOrder, adjustRounds: '2' },
    firingUnit,
    firingPoint,
    gunNumber: 1,
  });
  assert.equal(adjustment.commandData.roundsPerGun, 2);
  assert.equal(adjustment.commandData.worksheetDetails.roundsToFireLabel, '②');
  assert.deepEqual(adjustment.commandData.initialEvidence.shotSpan, { start: 1, end: 2, count: 2 });
  assert.equal(getGunlineEvidenceGate({ commandData: adjustment.commandData }, 2).allowed, true);
  assert.equal(getGunlineEvidenceGate({ commandData: adjustment.commandData }, 3).allowed, false);
});

test('Initial Fire Order evidence is fail-closed when exact context or fire data is missing', () => {
  const mission = {
    id: 'mission-invalid',
    cffNumber: 32,
    targetNumber: 'AA1032',
    cff: { warningOrder: 'ADJUST FIRE', projectile: 'HE', fuze: 'Q' },
  };
  const firingUnit = { id: 'unit-473', callSign: '473', gunCount: 4 };
  const firingPoint = { id: 'fp-a', name: 'FP A' };
  const fireOrder = {
    issuedAt: '2026-11-26T10:00:00.000Z',
    unitToFire: 'BATTERY',
    adjustingElement: '#1',
    computationSnapshot: {
      controls: { firingPointId: firingPoint.id, selectedFiringUnitId: firingUnit.id },
      values: { deflectionToFire: 5964 },
    },
  };

  assert.throws(
    () => buildGunlineCommandData({ mission, fireOrder, firingUnit, firingPoint, gunNumber: 1 }),
    (error) => (
      error.code === 'INITIAL_FIRE_ORDER_EVIDENCE_INCOMPLETE'
      && error.details?.missingFields?.includes('qe')
    ),
  );
});

test('legacy Fire Order command recovers shot 1 without waiting for a Firing Sheet', () => {
  const command = {
    missionId: 'mission-legacy',
    firingUnitId: 'unit-legacy',
    firingPointId: 'fp-legacy',
    gunNumber: 1,
    df: 3200,
    qe: 400,
    commandData: {
      missionId: 'mission-legacy',
      firingUnitId: 'unit-legacy',
      firingPointId: 'fp-legacy',
      gunNumber: 1,
      source: 'FIRE_ORDER_SNAPSHOT',
      issuedAt: '2026-11-26T10:00:00.000Z',
      roundsPerGun: 1,
      warningOrder: 'ADJUST FIRE',
      df: 3200,
      qe: 400,
      recordRows: [],
    },
  };

  const gate = getGunlineEvidenceGate(command, 1);
  assert.equal(gate.allowed, true);
  assert.equal(gate.source, 'FIRE_ORDER');
});

test('Firing Sheet presentation cannot overwrite immutable Initial Fire Order DF/QE or shot span', () => {
  const mission = {
    id: 'mission-stable',
    cffNumber: 33,
    cff: { warningOrder: 'FIRE FOR EFFECT', projectile: 'HE', fuze: 'Q' },
  };
  const firingUnit = { id: 'unit-a', callSign: 'A', gunCount: 4 };
  const firingPoint = { id: 'fp-a', name: 'FP A' };
  const fireOrder = {
    issuedAt: '2026-11-26T10:00:00.000Z',
    unitToFire: 'BATTERY',
    methodOfFireEffect: '2',
    computationSnapshot: {
      controls: { firingPointId: firingPoint.id, selectedFiringUnitId: firingUnit.id },
      values: { deflectionToFire: 5964, qe: 370 },
    },
  };
  const built = buildGunlineCommandData({
    mission,
    fireOrder,
    firingUnit,
    firingPoint,
    gunNumber: 1,
    firingSheet: firingSheet({ 106: '1111', 91: '222', 121: '⑧' }),
  });

  assert.equal(built.commandData.recordRows[0].df, 5964);
  assert.equal(built.commandData.recordRows[0].qe, 370);
  assert.deepEqual(built.commandData.recordRows[0].shotSpan, { start: 1, end: 2, count: 2 });
});

test('each FIRE advances exactly one physical shot in a grouped evidence row', () => {
  const first = advanceGunlineShotFire(commandFixture(), 1, new Date('2026-11-16T08:00:00.000Z'));
  assert.equal(first.status, 'NOT_READY');
  assert.equal(first.completedRounds, 1);
  assert.equal(first.remainingRounds, 2);
  assert.equal(first.currentShotNumber, 2);
  assert.deepEqual(first.firedShotNumbers, [1]);

  const afterFirst = { status: first.status, commandData: first.commandData };
  assert.equal(getGunlineShotStatus(afterFirst, 1), 'FIRED');
  assert.equal(getGunlineShotProgress(afterFirst, 1).status, 'NOT_READY');
  assert.equal(getGunlineShotProgress(afterFirst, 1).currentShotNumber, 2);
  assert.equal(getGunlineShotProgress(afterFirst, 2).status, 'NOT_READY');
  assert.equal(getGunlineShotProgress(afterFirst, 3).status, 'NOT_READY');

  const readySecond = {
    status: 'READY',
    commandData: withGunlineShotStatus(first.commandData, 2, 'READY'),
  };
  const second = advanceGunlineShotFire(readySecond, 2, new Date('2026-11-16T08:01:00.000Z'));
  assert.equal(second.status, 'NOT_READY');
  assert.deepEqual(second.firedShotNumbers, [2]);
  assert.equal(second.currentShotNumber, 3);

  const readyThird = {
    status: 'READY',
    commandData: withGunlineShotStatus(second.commandData, 3, 'READY'),
  };
  const third = advanceGunlineShotFire(readyThird, 3, new Date('2026-11-16T08:02:00.000Z'));
  assert.equal(third.status, 'FIRED');
  assert.equal(third.completedRounds, 3);
  assert.equal(third.remainingRounds, 0);
  assert.deepEqual(third.firedShotNumbers, [3]);
});

test('legacy partially-fired grouped evidence completes only its remaining shots', () => {
  const command = commandFixture({
    status: 'READY',
    commandData: {
      recordRows: [{ shotNumber: 7, shotSpan: { start: 7, end: 8, count: 2 }, count: '②' }],
      shotStatuses: {
        7: { status: 'FIRED', groupStartShot: 7, groupEndShot: 8, groupShotCount: 2 },
        8: { status: 'READY', groupStartShot: 7, groupEndShot: 8, groupShotCount: 2 },
      },
    },
  });
  const result = advanceGunlineShotFire(command, 8, new Date('2026-11-16T08:00:00.000Z'));
  assert.deepEqual(result.firedShotNumbers, [8]);
  assert.equal(result.completedRounds, 2);
  assert.equal(result.remainingRounds, 0);
});

test('HOLD and operational RESET preserve fired progress while replacement evidence clears it', () => {
  const afterOne = advanceGunlineShotFire(commandFixture(), 1).commandData;
  const readySecond = withGunlineShotStatus(afterOne, 2, 'READY');
  const hold = withGunlineShotStatus(readySecond, 2, 'HOLD');
  assert.equal(getGunlineShotStatus({ status: 'NOT_READY', commandData: hold }, 1), 'FIRED');
  assert.equal(getGunlineShotStatus({ status: 'NOT_READY', commandData: hold }, 2), 'HOLD');

  const replacement = withGunlineShotStatus(afterOne, 1, 'NOT_READY', new Date(), { resetProgress: true });
  assert.equal(replacement.shotStatuses[1].completedRounds, 0);
});

test('legacy FIRED status remains fully complete', () => {
  const progress = getGunlineShotProgress(commandFixture({
    status: 'FIRED',
    commandData: {
      recordRows: [{ shotNumber: 1, count: '④' }],
      shotStatuses: { 1: { status: 'FIRED' } },
    },
  }), 1);
  assert.equal(progress.completedRounds, 4);
  assert.equal(progress.remainingRounds, 0);
});
