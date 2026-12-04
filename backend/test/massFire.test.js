const test = require('node:test');
const assert = require('node:assert/strict');
const {
  MASS_FIRE_RECORD_ROWS_KEY,
  analyzeMassFireRepeatPairs,
  buildMassFireRoundComputationSignature,
  buildMassFireWorksheetCellValues,
  formatCircledNumber,
  memberAmmoCount,
  projectMassFireRecordRows,
  selectMassFireCancellationArtifacts,
} = require('../src/services/massFire');

const mission = {
  cff: {
    warningOrder: 'FIRE FOR EFFECT',
    targetEasting: 8461,
    targetNorthing: 7330,
    targetAltitude: 210,
    observer: { callSign: 'obs2' },
  },
};

const commonFireOrder = {
  methodOfFireEffect: '1',
  projectileEffect: 'HE',
  fuzeEffect: 'QUICK',
};

const members = [
  {
    side: 'LEFT',
    firingUnitId: 'unit-472',
    callSign: 'ร้อย.ป.472',
    gunCount: 6,
    charge: '6',
    firingPointName: '472',
    computationSnapshot: {
      values: {
        chartDeflection: 408,
        directionCorrectionToFire: 6,
        deflectionToFire: 414,
        adjustedRange: 4410,
        site: 32,
        elevation: 199,
        qe: 231,
      },
    },
  },
  {
    side: 'RIGHT',
    firingUnitId: 'unit-473',
    callSign: 'ร้อย.ป.473',
    gunCount: 6,
    charge: '6',
    firingPointName: '473',
    computationSnapshot: {
      values: {
        chartDeflection: 501,
        directionCorrectionToFire: 7,
        deflectionToFire: 508,
        adjustedRange: 4620,
        site: 33,
        elevation: 211,
        qe: 244,
      },
    },
  },
];

test('Mass Fire cancellation selects only the two exact Unit + FP contexts', () => {
  const contexts = [
    { firingUnitId: 'unit-472', firingPointId: 'fp-472' },
    { firingUnitId: 'unit-473', firingPointId: 'fp-473' },
  ];
  const result = selectMassFireCancellationArtifacts({
    rounds: [
      { id: 'round-left-legacy', firingUnitId: 'unit-472', firingPointId: 'fp-472', corrections: {} },
      { id: 'round-right', firingUnitId: 'unit-473', firingPointId: 'fp-473', corrections: { massFireGroupId: 'group-1' } },
      { id: 'observer-result', firingUnitId: 'unit-472', firingPointId: 'fp-472', corrections: { recordKind: 'observation' } },
      { id: 'round-other-fp', firingUnitId: 'unit-472', firingPointId: 'fp-other' },
      { id: 'round-other-unit', firingUnitId: 'unit-other', firingPointId: 'fp-473' },
    ],
    fireEvents: [
      { id: 'fire-left', firingUnitId: 'unit-472', firingPointId: 'fp-472' },
      { id: 'fire-right', firingUnitId: 'unit-473', firingPointId: 'fp-473' },
      { id: 'fire-other', firingUnitId: 'unit-472', firingPointId: 'fp-other' },
    ],
  }, contexts);

  assert.deepEqual(result.rounds.map((round) => round.id), ['round-left-legacy', 'round-right']);
  assert.deepEqual(result.fireEvents.map((event) => event.id), ['fire-left', 'fire-right']);
});

function withSpecialCorrectionRows(member, baseDf, baseQe) {
  return {
    ...member,
    computationSnapshot: {
      ...member.computationSnapshot,
      controls: {
        selectedFiringUnitId: member.firingUnitId,
        firingPointId: member.firingPointId,
        specialCorrectionEnabled: true,
        charge: member.charge,
      },
      specialCorrectionFireData: {
        schemaVersion: 2,
        batchId: `batch-${member.firingUnitId}`,
        dualPairId: 'pair-special',
        primaryGunNumber: 1,
        rows: Array.from({ length: 6 }, (_, index) => ({
          gun: index + 1,
          chartDeflection: baseDf + index,
          totalDfCorrection: 7,
          deflection: baseDf + index + 7,
          range: 5000 + (index * 10),
          site: 13,
          elevation: baseQe - 13 + index,
          qe: baseQe + index,
          shell: 'HE',
          fuze: 'QUICK',
          finalData: { qeRaw: baseQe + index + 0.25 },
          totalCorrections: { totDfCorr: { value: 7 } },
          metadata: { specialCorrection: { gun: index + 1, sourceGun: 1 } },
        })),
      },
    },
  };
}

test('Higher Mass Fire sheet keeps adjacent member rows and independent ammo counts', () => {
  const cells = buildMassFireWorksheetCellValues({
    mission,
    targetNumber: 'AA1050',
    unitToFireName: 'พัน.ป.47',
    commonFireOrder,
    members,
    viewRole: 'HIGHER',
  });

  assert.equal(cells[148], 'ร้อย.ป.472 · บจ. 6');
  assert.equal(cells[150], '0408');
  assert.equal(cells[151], '6');
  assert.equal(cells[152], '0414');
  assert.equal(cells[153], '4410');
  assert.equal(cells[155], '32');
  assert.equal(cells[156], '199');
  assert.equal(cells[157], '231');
  assert.equal(cells[158], '⑥');
  assert.equal(cells[159], 'รบ.ช.ไว');
  assert.equal(cells[164], 'ร้อย.ป.473 · บจ. 6');
  assert.equal(cells[166], '0501');
  assert.equal(cells[167], '7');
  assert.equal(cells[168], '0508');
  assert.equal(cells[169], '4620');
  assert.equal(cells[171], '33');
  assert.equal(cells[172], '211');
  assert.equal(cells[173], '244');
  assert.equal(cells[174], '⑥');
  assert.equal(cells[175], 'รบ.ช.ไว');
  assert.equal(cells[121], '⑥ / ⑥');
});

test('Member Mass Fire sheet shows only its own computation and record row', () => {
  const left = buildMassFireWorksheetCellValues({
    mission,
    targetNumber: 'AA1050',
    unitToFireName: 'พัน.ป.47',
    commonFireOrder,
    members,
    viewRole: 'MEMBER',
    viewFiringUnitId: 'unit-472',
  });

  assert.equal(left[150], '0408');
  assert.equal(left[152], '0414');
  assert.equal(left[153], '4410');
  assert.equal(left[157], '231');
  assert.equal(left[158], '⑥');
  assert.equal(left[164], undefined);
  assert.equal(left[166], undefined);
  assert.equal(left[121], '⑥');
  assert.equal(left[87], '4410');
  assert.equal(left[89], '0408');
  assert.equal(left[91], '231');
  assert.equal(left[96], 'รบ.');
  assert.equal(left[100], '6');
  assert.equal(left[102], 'ช.ไว');
  assert.equal(left[106], '0414');
});

test('DUAL Special Correction records every gun contiguously and leaves one blank row between units', () => {
  const specialMembers = [
    withSpecialCorrectionRows({ ...members[0], firingPointId: 'fp-472' }, 489, 493),
    withSpecialCorrectionRows({ ...members[1], firingPointId: 'fp-473' }, 512, 506),
  ];
  const higher = buildMassFireWorksheetCellValues({
    mission,
    targetNumber: 'AA1063',
    unitToFireName: 'พัน.ป.47',
    commonFireOrder,
    members: specialMembers,
    viewRole: 'HIGHER',
  });
  const rows = higher[MASS_FIRE_RECORD_ROWS_KEY].rows;

  assert.equal(rows.length, 13);
  assert.deepEqual(rows.map((row) => row.kind), [
    'INITIAL', 'INITIAL', 'INITIAL', 'INITIAL', 'INITIAL', 'INITIAL',
    'SEPARATOR',
    'INITIAL', 'INITIAL', 'INITIAL', 'INITIAL', 'INITIAL', 'INITIAL',
  ]);
  assert.deepEqual(rows.slice(0, 6).map((row) => row.gunNumber), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(rows.slice(7).map((row) => row.gunNumber), [1, 2, 3, 4, 5, 6]);
  assert.equal(rows[0].cells[4], 'ร้อย.ป.472 · #1 · บจ. 6');
  assert.equal(rows[5].cells[8], '0501');
  assert.equal(rows[7].cells[4], 'ร้อย.ป.473 · #1 · บจ. 6');
  assert.equal(rows[12].cells[13], '511');
  assert.equal(higher[148], 'ร้อย.ป.472 · #1 · บจ. 6');
  assert.equal(higher[244], undefined);
  assert.equal(higher[260], 'ร้อย.ป.473 · #1 · บจ. 6');

  const member = buildMassFireWorksheetCellValues({
    mission,
    targetNumber: 'AA1063',
    unitToFireName: 'พัน.ป.47',
    commonFireOrder,
    members: specialMembers,
    viewRole: 'MEMBER',
    viewFiringUnitId: 'unit-472',
  });
  const memberRows = member[MASS_FIRE_RECORD_ROWS_KEY].rows;
  assert.equal(memberRows.length, 6);
  assert.deepEqual(memberRows.map((row) => row.gunNumber), [1, 2, 3, 4, 5, 6]);
  assert.equal(memberRows.some((row) => row.separator), false);
  assert.equal(member[228], 'ร้อย.ป.472 · #6 · บจ. 6');
  assert.equal(member[244], undefined);
  assert.equal(member[89], '0489');
  assert.equal(member[91], '493');
  assert.equal(member[106], '0496');

  const fireOrder = {
    ...commonFireOrder,
    massFire: {
      groupId: 'mass-special',
      role: 'HIGHER',
      members: specialMembers.map((item, orderIndex) => ({ ...item, orderIndex })),
    },
  };
  const projected = projectMassFireRecordRows({ fireOrder, cellValues: higher }, { ...mission, rounds: [] });
  const projectedRows = projected.cellValues[MASS_FIRE_RECORD_ROWS_KEY].rows;
  assert.deepEqual(projectedRows.slice(0, 6).map((row) => row.cells[14]), ['①', '②', '③', '④', '⑤', '⑥']);
  assert.deepEqual(projectedRows.slice(7).map((row) => row.cells[14]), ['①', '②', '③', '④', '⑤', '⑥']);
});

test('projected Higher sheet pairs repeat rows, inserts a separator, and counts each unit independently', () => {
  const groupId = 'mass-1';
  const fireOrder = {
    ...commonFireOrder,
    massFire: {
      groupId,
      role: 'HIGHER',
      members: members.map((member, orderIndex) => ({ ...member, orderIndex })),
    },
  };
  const initialCells = buildMassFireWorksheetCellValues({
    mission,
    targetNumber: 'AA1050',
    unitToFireName: 'พัน.ป.47',
    commonFireOrder,
    members,
    viewRole: 'HIGHER',
  });
  const repeatCorrections = {
    fireType: 'ยิงซ้ำ',
    massFireGroupId: groupId,
    massFireActionId: 'repeat-1',
  };
  const projected = projectMassFireRecordRows({ fireOrder, cellValues: initialCells }, {
    ...mission,
    rounds: members.map((member, index) => ({
      id: `round-${index}`,
      firingUnitId: member.firingUnitId,
      firingPointId: member.firingPointId,
      roundSeq: 2,
      firedAt: `2026-11-23T00:00:0${index}Z`,
      corrections: repeatCorrections,
      ammo: { count: 3, shell: 'HE', fuze: 'QUICK' },
    })),
  });
  const rows = projected.cellValues[MASS_FIRE_RECORD_ROWS_KEY].rows;

  assert.equal(rows.length, 5);
  assert.deepEqual(rows.map((row) => row.kind), ['INITIAL', 'INITIAL', 'SEPARATOR', 'REPEAT', 'REPEAT']);
  assert.equal(rows[3].cells[14], '㉔');
  assert.equal(rows[4].cells[14], '㉔');
  assert.equal(rows[3].cells[4], 'ยซ. ③');
  assert.equal(rows[4].cells[4], 'ยซ. ③');
});

test('projected Member sheet keeps only its own contiguous history', () => {
  const groupId = 'mass-2';
  const memberOrder = {
    ...commonFireOrder,
    massFire: {
      groupId,
      role: 'MEMBER',
      viewFiringUnitId: members[1].firingUnitId,
      members: members.map((member, orderIndex) => ({ ...member, orderIndex })),
    },
  };
  const initialCells = buildMassFireWorksheetCellValues({
    mission,
    targetNumber: 'AA1050',
    unitToFireName: 'พัน.ป.47',
    commonFireOrder,
    members,
    viewRole: 'MEMBER',
    viewFiringUnitId: members[1].firingUnitId,
  });
  const projected = projectMassFireRecordRows({ fireOrder: memberOrder, cellValues: initialCells }, {
    ...mission,
    rounds: [{
      id: 'right-repeat',
      firingUnitId: members[1].firingUnitId,
      firingPointId: members[1].firingPointId,
      roundSeq: 2,
      corrections: { fireType: 'ยิงซ้ำ', massFireGroupId: groupId, massFireActionId: 'repeat-2' },
      ammo: { count: 3 },
    }],
  });
  const rows = projected.cellValues[MASS_FIRE_RECORD_ROWS_KEY].rows;

  assert.deepEqual(rows.map((row) => row.firingUnitId), [members[1].firingUnitId, members[1].firingUnitId]);
  assert.equal(rows[1].cells[14], '㉔');
});

test('legacy Higher cumulative count and one-sided repeat are projected as independent paired rows', () => {
  const groupId = 'mass-legacy';
  const fireOrder = {
    ...commonFireOrder,
    massFire: {
      groupId,
      role: 'HIGHER',
      members: members.map((member, orderIndex) => ({ ...member, orderIndex })),
    },
  };
  const legacyCells = buildMassFireWorksheetCellValues({
    mission,
    targetNumber: 'AA1050',
    unitToFireName: 'พัน.ป.47',
    commonFireOrder,
    members,
    viewRole: 'HIGHER',
  });
  legacyCells[MASS_FIRE_RECORD_ROWS_KEY].rows[1].cells[14] = '⑫';
  legacyCells[174] = '⑫';
  const projected = projectMassFireRecordRows({ fireOrder, cellValues: legacyCells }, {
    ...mission,
    rounds: [{
      id: 'legacy-left-repeat',
      firingUnitId: members[0].firingUnitId,
      firingPointId: members[0].firingPointId,
      roundSeq: 2,
      corrections: { fireType: 'ยิงซ้ำ', shotSpan: { start: 2, end: 4 } },
      ammo: { count: 3 },
    }],
  });
  const rows = projected.cellValues[MASS_FIRE_RECORD_ROWS_KEY].rows;

  assert.equal(projected.cellValues[121], '⑥ / ⑥');
  assert.equal(rows[1].cells[14], '⑥');
  assert.deepEqual(rows.slice(3).map((row) => row.kind), ['REPEAT', 'REPEAT']);
  assert.equal(rows[3].cells[14], '㉔');
  assert.equal(rows[4].cells[14], '㉔');
  assert.equal(rows[4].projectedLegacyCompanion, true);
  assert.equal(rows[4].roundId, null);
});

test('Mass Fire repeat analysis requires a canonical round for each Unit and FP', () => {
  const groupId = 'mass-repair';
  const pairMembers = members.map((member, index) => ({
    ...member,
    firingPointId: `fp-${index + 1}`,
    orderIndex: index,
  }));
  const fireOrder = {
    ...commonFireOrder,
    massFire: { groupId, role: 'MEMBER', members: pairMembers },
  };
  const sourceRound = {
    id: 'left-repeat-only',
    firingUnitId: pairMembers[0].firingUnitId,
    firingPointId: pairMembers[0].firingPointId,
    roundSeq: 2,
    corrections: { fireType: 'ยิงซ้ำ', shotSpan: { start: 2, end: 4 }, roundLabel: '2 - 3 - 4' },
    ammo: { count: 3 },
  };
  const analysis = analyzeMassFireRepeatPairs({
    id: 'mission-repair',
    targetNumber: 'AA1053',
    fireOrder,
    firingPointSetups: [],
    rounds: [sourceRound],
  });

  assert.equal(analysis.invalid.length, 0);
  assert.equal(analysis.repairs.length, 1);
  assert.equal(analysis.repairs[0].rounds[0].id, sourceRound.id);
  assert.equal(analysis.repairs[0].missingMembers.length, 1);
  assert.equal(analysis.repairs[0].missingMembers[0].firingUnitId, pairMembers[1].firingUnitId);
  assert.equal(analysis.repairs[0].metadataMismatch, true);
});

test('member projection uses only a computed snapshot that matches the current correction source', () => {
  const groupId = 'mass-computed';
  const pairMembers = members.map((member, index) => ({
    ...member,
    firingPointId: `fp-${index + 1}`,
    orderIndex: index,
  }));
  const fireOrder = {
    ...commonFireOrder,
    issuedAt: '2026-11-26T00:00:00.000Z',
    computationSnapshot: {
      controls: {
        selectedFiringUnitId: pairMembers[1].firingUnitId,
        firingPointId: pairMembers[1].firingPointId,
        charge: '6',
      },
    },
    massFire: {
      groupId,
      role: 'MEMBER',
      viewFiringUnitId: pairMembers[1].firingUnitId,
      members: pairMembers,
    },
  };
  const initialCells = buildMassFireWorksheetCellValues({
    mission,
    targetNumber: 'AA1054',
    unitToFireName: 'พัน.ป.47',
    commonFireOrder: fireOrder,
    members: pairMembers,
    viewRole: 'MEMBER',
    viewFiringUnitId: pairMembers[1].firingUnitId,
  });
  const round = {
    id: 'round-computed',
    firingUnitId: pairMembers[1].firingUnitId,
    firingPointId: pairMembers[1].firingPointId,
    roundSeq: 2,
    firedAt: '2026-11-26T00:01:00.000Z',
    corrections: {
      recordKind: 'correction',
      fireType: 'ปรับการยิง',
      correctionDeflection: 'ขวา 80',
      correctionRangeSide: 'เพิ่ม',
      correctionRange: 100,
    },
    ammo: { count: 1, shell: 'HE', fuze: 'QUICK' },
  };
  round.computed = {
    massFireSourceSignature: buildMassFireRoundComputationSignature(round, fireOrder),
    values: {
      newChtDf: 569,
      newDf: 585,
      newChartRange: 5820,
      totalSite: 15,
      newEl: 600,
      newQe: 615,
    },
  };

  const projected = projectMassFireRecordRows({ fireOrder, cellValues: initialCells }, {
    ...mission,
    rounds: [round],
  });
  const computedRow = projected.cellValues[MASS_FIRE_RECORD_ROWS_KEY].rows[1];
  assert.equal(computedRow.cells[8], '0585');
  assert.equal(computedRow.cells[13], '615');

  round.corrections = { ...round.corrections, correctionRange: 200 };
  const staleProjection = projectMassFireRecordRows({ fireOrder, cellValues: initialCells }, {
    ...mission,
    rounds: [round],
  });
  const staleRow = staleProjection.cellValues[MASS_FIRE_RECORD_ROWS_KEY].rows[1];
  assert.equal(staleRow.cells[8], undefined);
  assert.equal(staleRow.cells[13], undefined);
});

test('Mass Fire repeat analysis is clean when both canonical rounds share action metadata', () => {
  const groupId = 'mass-complete';
  const actionId = 'repeat-action';
  const pairMembers = members.map((member, index) => ({
    ...member,
    firingPointId: `fp-complete-${index + 1}`,
    orderIndex: index,
  }));
  const fireOrder = {
    ...commonFireOrder,
    massFire: { groupId, role: 'MEMBER', members: pairMembers },
  };
  const rounds = pairMembers.map((member, index) => ({
    id: `repeat-${index}`,
    firingUnitId: member.firingUnitId,
    firingPointId: member.firingPointId,
    roundSeq: 2,
    corrections: {
      fireType: 'ยิงซ้ำ',
      shotSpan: { start: 2, end: 4 },
      massFireGroupId: groupId,
      massFireActionId: actionId,
    },
    ammo: { count: 3 },
  }));

  const analysis = analyzeMassFireRepeatPairs({
    id: 'mission-complete',
    fireOrder,
    firingPointSetups: [],
    rounds,
  });
  assert.deepEqual(analysis, { repairs: [], invalid: [] });
});

test('Adjust Fire ammo count uses adjusting rounds per member', () => {
  const adjustMission = { cff: { warningOrder: 'ADJUST FIRE' } };
  const left = { ...members[0], fireOrder: { adjustRounds: '2' } };
  assert.equal(memberAmmoCount(adjustMission, { adjustRounds: '1' }, left), 2);
  assert.equal(formatCircledNumber(12), '⑫');
});

test('Mass Fire Adjust Fire assigns initial and pre-effect repeat ammunition only to the selected element', () => {
  const pairMembers = members.map((member, index) => ({
    ...member,
    firingPointId: `fp-adjust-${index + 1}`,
    orderIndex: index,
  }));
  const fireOrder = {
    ...commonFireOrder,
    adjustRounds: '1',
    massFire: {
      groupId: 'mass-adjust',
      role: 'HIGHER',
      adjustingContext: {
        firingUnitId: pairMembers[1].firingUnitId,
        firingPointId: pairMembers[1].firingPointId,
        adjustingElement: '#2',
        gunNumber: 2,
      },
      members: pairMembers,
    },
  };
  const adjustMission = { cff: { warningOrder: 'ADJUST FIRE' }, rounds: [] };
  const initialCells = buildMassFireWorksheetCellValues({
    mission: adjustMission,
    targetNumber: 'AA-ADJUST',
    unitToFireName: 'พัน.ป.47',
    commonFireOrder: fireOrder,
    members: pairMembers,
    viewRole: 'HIGHER',
  });
  assert.equal(initialCells[158], '0');
  assert.equal(initialCells[174], '①');
  assert.equal(initialCells[121], '0 / ①');

  const repeatRound = {
    id: 'right-adjust-repeat',
    firingUnitId: pairMembers[1].firingUnitId,
    firingPointId: pairMembers[1].firingPointId,
    roundSeq: 2,
    corrections: { fireType: 'ยิงซ้ำ' },
    ammo: { count: 3 },
  };
  const projected = projectMassFireRecordRows({ fireOrder, cellValues: initialCells }, {
    ...adjustMission,
    fireOrder,
    rounds: [repeatRound],
  });
  const rows = projected.cellValues[MASS_FIRE_RECORD_ROWS_KEY].rows;
  assert.equal(rows.filter((row) => row.kind === 'REPEAT').length, 1);
  assert.equal(rows.find((row) => row.kind === 'REPEAT').firingUnitId, pairMembers[1].firingUnitId);
  assert.equal(rows.find((row) => row.kind === 'REPEAT').cells[14], '④');
  assert.deepEqual(analyzeMassFireRepeatPairs({
    ...adjustMission,
    fireOrder,
    firingPointSetups: [],
    rounds: [repeatRound],
  }), { repairs: [], invalid: [] });
});

test('Mass Fire Fire for Effect and later repeats expend all guns independently for both units', () => {
  const pairMembers = members.map((member, index) => ({
    ...member,
    firingPointId: `fp-effect-${index + 1}`,
    orderIndex: index,
  }));
  const groupId = 'mass-effect';
  const fireOrder = {
    ...commonFireOrder,
    adjustRounds: '1',
    massFire: {
      groupId,
      role: 'HIGHER',
      adjustingContext: {
        firingUnitId: pairMembers[0].firingUnitId,
        firingPointId: pairMembers[0].firingPointId,
        adjustingElement: '#1',
        gunNumber: 1,
      },
      members: pairMembers,
    },
  };
  const adjustMission = { cff: { warningOrder: 'ADJUST FIRE' }, rounds: [] };
  const initialCells = buildMassFireWorksheetCellValues({
    mission: adjustMission,
    targetNumber: 'AA-EFFECT',
    unitToFireName: 'พัน.ป.47',
    commonFireOrder: fireOrder,
    members: pairMembers,
    viewRole: 'HIGHER',
  });
  const effectCorrections = { fireType: 'ยิงหาผล', massFireGroupId: groupId, massFireActionId: 'effect-1' };
  const repeatCorrections = { fireType: 'ยิงซ้ำ', massFireGroupId: groupId, massFireActionId: 'repeat-after-effect' };
  const rounds = [
    ...pairMembers.map((member, index) => ({
      id: `effect-${index}`,
      firingUnitId: member.firingUnitId,
      firingPointId: member.firingPointId,
      roundSeq: 2,
      firedAt: `2026-11-26T00:00:0${index}Z`,
      corrections: effectCorrections,
      ammo: { count: 1 },
    })),
    ...pairMembers.map((member, index) => ({
      id: `repeat-effect-${index}`,
      firingUnitId: member.firingUnitId,
      firingPointId: member.firingPointId,
      roundSeq: 3,
      firedAt: `2026-11-26T00:01:0${index}Z`,
      corrections: repeatCorrections,
      ammo: { count: 3 },
    })),
  ];
  const projected = projectMassFireRecordRows({ fireOrder, cellValues: initialCells }, {
    ...adjustMission,
    fireOrder,
    rounds,
  });
  const recordRows = projected.cellValues[MASS_FIRE_RECORD_ROWS_KEY].rows;
  const effectRows = recordRows.filter((row) => row.stageKey === 'effect-1');
  const repeatRows = recordRows.filter((row) => row.stageKey === 'repeat-after-effect');
  assert.deepEqual(effectRows.map((row) => row.cells[14]), ['⑦', '⑥']);
  assert.deepEqual(repeatRows.map((row) => row.cells[14]), ['㉕', '㉔']);
});
