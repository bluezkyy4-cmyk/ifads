const test = require('node:test');
const assert = require('node:assert/strict');
const {
  buildGunEvidenceSource,
  getGunEvidenceAffectedRoundIds,
  getGunEvidenceFireState,
  rewindGunlineCommandData,
  rewindGunlineCommandSuffixData,
} = require('../src/services/gunEvidenceDispatch');
const { buildGunlineRecordRowsFromSheet } = require('../src/services/gunline');

function firingSheet(cellValues = {}) {
  return {
    id: 'sheet-a',
    firingPointId: 'fp-a',
    firingUnitId: 'unit-a',
    contextKey: 'normal:unit-a:fp-a',
    cellValues,
    fireOrder: {
      unitToFire: 'BATTERY',
      issuedAt: '2026-11-16T00:00:00.000Z',
      computationSnapshot: {
        controls: { firingPointId: 'fp-a', selectedFiringUnitId: 'unit-a' },
      },
    },
  };
}

test('rejects a sheet whose relational Unit + FP identity conflicts with its frozen Fire Order', () => {
  const round = {
    id: 'round-context-mismatch',
    roundSeq: 1,
    firingPointId: 'fp-a',
    firingUnitId: 'unit-a',
    corrections: {
      recordKind: 'correction',
      fireType: 'ปรับการยิง',
      correctionDeflection: 'ซ้าย 10',
    },
    ammo: { shell: 'HE', fuze: 'Q', count: 1 },
  };
  const sheet = firingSheet({ 152: '3210', 157: '410' });
  sheet.firingUnitId = 'unit-b';

  const source = buildGunEvidenceSource({ round, rounds: [round], firingSheet: sheet });
  assert.equal(source.eligible, false);
  assert.equal(source.code, 'FIRING_SHEET_CONTEXT_MISMATCH');
});

test('builds a sendable shot snapshot from a saved correction row', () => {
  const round = {
    id: 'round-a',
    roundSeq: 1,
    firingPointId: 'fp-a',
    firingUnitId: 'unit-a',
    gunDispatchRequired: true,
    corrections: {
      recordKind: 'correction',
      fireType: 'บันทึกหลักฐานกะกำหนด',
      correctionDeflection: 'ซ้าย 10',
      correctionRangeSide: 'เพิ่ม',
      correctionRange: 20,
    },
    ammo: { shell: 'HE', fuze: 'Q', count: 1 },
  };
  const sheet = firingSheet({
    144: 'ปย.',
    150: '3200',
    152: '3210',
    153: '4500',
    157: '410',
    158: '①',
    159: 'รบ./ช.ไว',
  });
  const source = buildGunEvidenceSource({ round, rounds: [round], firingSheet: sheet });
  assert.equal(source.eligible, true);
  assert.equal(source.shotNumber, 2);
  assert.equal(source.firingUnitId, 'unit-a');
  assert.equal(source.firingPointId, 'fp-a');
  assert.equal(source.record.df, '3210');
  assert.equal(source.record.qe, '410');
  assert.equal(source.record.correctionDeflection, 'ซ้าย 10');
  assert.match(source.signature, /^[a-f0-9]{64}$/);
});

test('persists the shot-specific time fuze setting in a dispatch snapshot', () => {
  const round = {
    id: 'round-time',
    roundSeq: 1,
    firingPointId: 'fp-a',
    firingUnitId: 'unit-a',
    gunDispatchRequired: true,
    corrections: { recordKind: 'correction', fireType: 'ปรับการยิง', correctionDeflection: 'ซ้าย 10' },
    ammo: { shell: 'HE', fuze: 'TIME', count: 1 },
  };
  const source = buildGunEvidenceSource({
    round,
    rounds: [round],
    firingSheet: firingSheet({
      144: 'ปย. รบ./ช.เวลา',
      149: '17.8',
      152: '5784',
      157: '366',
      158: '①',
      159: 'รบ./ช.เวลา',
    }),
  });
  assert.equal(source.eligible, true);
  assert.equal(source.record.shell, 'HE');
  assert.equal(source.record.fuze, 'TIME');
  assert.equal(source.record.fuzeSetting, '17.8');
  assert.equal(source.snapshot.record.fuzeSetting, '17.8');
});

test('dispatches one immutable evidence row for a three-shot actual span', () => {
  const round = {
    id: 'round-group',
    roundSeq: 1,
    firingPointId: 'fp-a',
    firingUnitId: 'unit-a',
    gunDispatchRequired: true,
    corrections: {
      recordKind: 'correction',
      fireType: 'ปรับการยิง',
      correctionRangeSide: 'ลด',
      correctionRange: 25,
      roundLabel: '2 - 3 - 4',
      shotSpan: { start: 2, end: 4, count: 3 },
    },
    ammo: { shell: 'HE', fuze: 'Q', count: 3, roundLabel: '2 - 3 - 4' },
  };
  const source = buildGunEvidenceSource({
    round,
    rounds: [round],
    firingSheet: firingSheet({
      144: 'ปย.',
      152: '3210',
      157: '410',
      158: '③',
      159: 'รบ./ช.ไว',
    }),
  });
  assert.equal(source.eligible, true);
  assert.equal(source.shotNumber, 2);
  assert.deepEqual(source.shotSpan, { start: 2, end: 4, count: 3 });
  assert.deepEqual(source.record.shotSpan, source.shotSpan);
  assert.equal(source.record.count, '③');
});

test('builds repeat fire as its own sendable shot without correction values', () => {
  const priorRound = {
    id: 'round-prior',
    roundSeq: 1,
    firingPointId: 'fp-a',
    firingUnitId: 'unit-a',
    gunDispatchRequired: true,
    corrections: {
      recordKind: 'correction',
      fireType: 'ปรับการยิง',
      correctionDeflection: 'ซ้าย 10',
    },
    ammo: { shell: 'HE', fuze: 'Q', count: 1 },
  };
  const repeatRound = {
    id: 'round-repeat',
    roundSeq: 2,
    firingPointId: 'fp-a',
    firingUnitId: 'unit-a',
    gunDispatchRequired: true,
    corrections: {
      recordKind: 'correction',
      fireType: 'ยิงซ้ำ',
    },
    ammo: { shell: 'HE', fuze: 'Q', count: 1 },
  };
  const sheet = firingSheet({
    144: 'ปย. รบ./ช.ไว',
    152: '3210',
    157: '410',
    158: '①',
    159: 'รบ./ช.ไว',
    160: 'ยซ. รบ./ช.ไว',
    174: '⑤',
    175: 'รบ./ช.ไว',
  });

  const source = buildGunEvidenceSource({
    round: repeatRound,
    rounds: [priorRound, repeatRound],
    firingSheet: sheet,
    priorDispatch: {
      payload: {
        unitToFire: 'BATTERY',
        recipientGunNumbers: [1],
        record: {
          roundId: 'round-prior',
          shotNumber: 2,
          recordFireType: 'ปรับการยิง',
          df: '3210',
          qe: '410',
          count: '①',
          shell: 'HE',
          fuze: 'Q',
        },
      },
    },
  });

  assert.equal(source.eligible, true);
  assert.equal(source.shotNumber, 3);
  assert.equal(source.record.roundId, 'round-repeat');
  assert.equal(source.record.recordFireType, 'ยิงซ้ำ');
  assert.equal(source.record.df, '3210');
  assert.equal(source.record.qe, '410');
  assert.equal(source.record.count, '①');
  assert.equal(source.record.correctionDeflection, null);
  assert.equal(source.snapshot.unitToFire, 'BATTERY');
});

test('repeat fire preserves the preceding time-fuze setting exactly', () => {
  const priorRound = {
    id: 'round-time-prior',
    roundSeq: 1,
    firingPointId: 'fp-a',
    firingUnitId: 'unit-a',
    corrections: { recordKind: 'correction', fireType: 'ปรับการยิง', correctionBurst: 'ต่ำลง 20' },
    ammo: { shell: 'HE', fuze: 'TIME', count: 1 },
  };
  const repeatRound = {
    id: 'round-time-repeat',
    roundSeq: 2,
    firingPointId: 'fp-a',
    firingUnitId: 'unit-a',
    corrections: { recordKind: 'correction', fireType: 'ยิงซ้ำ' },
    ammo: { shell: 'HE', fuze: 'TIME', count: 2 },
  };
  const source = buildGunEvidenceSource({
    round: repeatRound,
    rounds: [priorRound, repeatRound],
    firingSheet: firingSheet({
      144: 'ปย. รบ./ช.เวลา',
      152: '3210',
      157: '410',
      158: '①',
      159: 'รบ./ช.เวลา',
      160: 'ยซ. รบ./ช.เวลา',
      174: '③',
      175: 'รบ./ช.เวลา',
    }),
    priorDispatch: {
      payload: {
        unitToFire: 'GUN_1',
        recipientGunNumbers: [1],
        record: {
          roundId: priorRound.id,
          shotNumber: 2,
          recordFireType: 'ปรับการยิง',
          df: '3210',
          qe: '410',
          count: '①',
          shell: 'HE',
          fuze: 'TIME',
          fuzeSetting: '27.4',
        },
      },
    },
  });

  assert.equal(source.eligible, true);
  assert.equal(source.record.fuze, 'TIME');
  assert.equal(source.record.fuzeSetting, '27.4');
  assert.equal(source.record.count, '②');
  assert.equal(source.record.correctionBurst, null);
});

test('repeat fire can reuse the direct Fire For Effect evidence before any round dispatch exists', () => {
  const repeatRound = {
    id: 'ffe-repeat',
    roundSeq: 1,
    firingPointId: 'fp-a',
    firingUnitId: 'unit-a',
    gunDispatchRequired: true,
    corrections: {
      recordKind: 'correction',
      fireType: 'ยิงซ้ำ',
      shotSpan: { start: 3, end: 4, count: 2 },
      roundLabel: '3 - 4',
    },
    ammo: { shell: 'HE', fuze: 'Q', count: 2, roundLabel: '3 - 4' },
  };
  const source = buildGunEvidenceSource({
    round: repeatRound,
    rounds: [repeatRound],
    firingSheet: firingSheet({
      96: 'รบ.',
      102: 'ช.ไว',
      152: '3210',
      157: '410',
      158: '②',
      159: 'รบ./ช.ไว',
    }),
    priorDispatch: {
      payload: {
        initialFireForEffect: true,
        unitToFire: 'BATTERY',
        record: {
          shotNumber: 1,
          shotSpan: { start: 1, end: 2, count: 2 },
          recordFireType: 'ยิงหาผล',
          df: '3210',
          qe: '410',
          count: '②',
          shell: 'HE',
          fuze: 'Q',
        },
      },
    },
  });

  assert.equal(source.eligible, true);
  assert.equal(source.shotNumber, 3);
  assert.deepEqual(source.shotSpan, { start: 3, end: 4, count: 2 });
  assert.equal(source.record.recordFireType, 'ยิงซ้ำ');
  assert.equal(source.record.df, '3210');
  assert.equal(source.record.qe, '410');
  assert.equal(source.record.correctionDeflection, null);
});

test('uses the linked worksheet setting only as a legacy dispatch fallback', () => {
  const round = {
    id: 'round-time',
    roundSeq: 1,
    ammo: { shell: 'HE', fuze: 'TIME', count: 1 },
    corrections: { recordKind: 'correction' },
  };
  const sheet = firingSheet({ 149: '17.8', 152: '5784', 157: '366', 159: 'รบ./ช.เวลา' });
  const legacy = buildGunlineRecordRowsFromSheet(sheet, {
    gunEvidenceRows: {
      'round-time': { record: { ammoType: 'รบ./ช.เวลา', df: '5784', qe: '366' } },
    },
  }, [round]);
  assert.equal(legacy[0].fuzeSetting, '17.8');
  assert.equal(legacy[0].fuze, 'ช.เวลา');

  const immutable = buildGunlineRecordRowsFromSheet(sheet, {
    gunEvidenceRows: {
      'round-time': { record: { fuze: 'TIME', fuzeSetting: '16.2', df: '5784', qe: '366' } },
    },
  }, [round]);
  assert.equal(immutable[0].fuzeSetting, '16.2');
});

test('rejects observation-only and incomplete firing data', () => {
  const observation = {
    id: 'round-observation',
    roundSeq: 1,
    corrections: { recordKind: 'observation', correctionDeflection: 'ซ้าย 10' },
  };
  assert.equal(buildGunEvidenceSource({
    round: observation,
    rounds: [observation],
    firingSheet: firingSheet({}),
  }).eligible, false);

  const correction = {
    id: 'round-correction',
    roundSeq: 1,
    corrections: { recordKind: 'correction', correctionDeflection: '0' },
  };
  assert.equal(buildGunEvidenceSource({
    round: correction,
    rounds: [correction],
    firingSheet: firingSheet({ 144: 'ปย.' }),
  }).eligible, false);

  const endOfMission = {
    id: 'round-eom',
    roundSeq: 1,
    firingPointId: 'fp-a',
    firingUnitId: 'unit-a',
    corrections: {
      recordKind: 'correction',
      fireType: 'จบภารกิจ',
      correctionDeflection: 'ซ้าย 10',
    },
    ammo: { shell: 'HE', fuze: 'Q', count: 1 },
  };
  const endOfMissionSource = buildGunEvidenceSource({
    round: endOfMission,
    rounds: [endOfMission],
    firingSheet: firingSheet({ 152: '3200', 157: '410' }),
  });
  assert.equal(endOfMissionSource.eligible, false);
  assert.match(endOfMissionSource.reason, /จบภารกิจ/);
});

test('keeps no-fire worksheet calculations out of Gun while preserving the next row mapping', () => {
  const noFireRound = {
    id: 'round-no-fire',
    roundSeq: 1,
    firingPointId: 'fp-a',
    firingUnitId: 'unit-a',
    corrections: { recordKind: 'correction', fireType: 'บันทึกหลักฐานกะกำหนด', noFire: true, sourceShotNumber: 2 },
    ammo: { shell: 'HE', fuze: 'Q', count: 0 },
    gunDispatchRequired: false,
  };
  const actualRound = {
    id: 'round-actual',
    roundSeq: 2,
    firingPointId: 'fp-a',
    firingUnitId: 'unit-a',
    corrections: { recordKind: 'correction', fireType: 'ปรับการยิง', correctionRangeSide: 'ลด', correctionRange: 25 },
    ammo: { shell: 'HE', fuze: 'Q', count: 1 },
    gunDispatchRequired: true,
  };
  const sheet = firingSheet({
    144: 'ปย. · ไม่ยิง',
    152: '3100',
    157: '400',
    160: 'ปย.',
    168: '3200',
    173: '410',
    174: '①',
    175: 'รบ./ช.ไว',
  });

  const rows = buildGunlineRecordRowsFromSheet(sheet, { allowUnsentEvidence: true }, [noFireRound, actualRound]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].roundId, 'round-actual');
  assert.equal(rows[0].shotNumber, 2);
  assert.equal(rows[0].df, '3200');
  const noFireSource = buildGunEvidenceSource({
    round: noFireRound,
    rounds: [noFireRound, actualRound],
    firingSheet: sheet,
  });
  assert.equal(noFireSource.eligible, false);
  assert.match(noFireSource.reason, /ไม่ยิง/);
});

test('rejects a round owned by another Unit or FP', () => {
  const round = {
    id: 'round-other',
    roundSeq: 1,
    firingPointId: 'fp-a',
    firingUnitId: 'unit-other',
    corrections: { recordKind: 'correction', correctionDeflection: 'ซ้าย 10' },
    ammo: { count: 1 },
  };
  const source = buildGunEvidenceSource({
    round,
    rounds: [round],
    firingSheet: firingSheet({ 152: '3200', 157: '410' }),
  });
  assert.equal(source.eligible, false);
  assert.match(source.reason, /Unit\/FP อื่น/);
});

test('requires recheck when a replacement round only matches an old shot event', () => {
  const round = { id: 'round-new', gunDispatchRequired: true };
  const source = { firingPointId: 'fp-a', shotNumber: 6 };
  const fireEvents = [{ firingPointId: 'fp-a', shotNumber: 6, firedAt: '2026-11-16T06:46:14.757Z' }];
  assert.deepEqual(
    getGunEvidenceFireState({ round, source, latestDispatch: null, fireEvents }),
    { fired: false, requiresRecheck: true, event: fireEvents[0] },
  );

  const latestDispatch = {
    roundId: 'round-new',
    sentAt: '2026-11-16T06:45:00.000Z',
    payload: { shotNumber: 6 },
  };
  assert.equal(getGunEvidenceFireState({ round, source, latestDispatch, fireEvents }).fired, true);
});

test('keeps legacy fired rows locked without a dispatch snapshot', () => {
  const state = getGunEvidenceFireState({
    round: { id: 'round-legacy', gunDispatchRequired: false },
    source: { firingPointId: 'fp-a', shotNumber: 3 },
    fireEvents: [{ firingPointId: 'fp-a', shotNumber: 3, firedAt: '2026-11-16T06:42:21.644Z' }],
  });
  assert.equal(state.fired, true);
  assert.equal(state.requiresRecheck, false);
});

test('rewinds only the replacement shot while preserving later shots', () => {
  const rounds = [
    { id: 'r1', roundSeq: 1, corrections: { recordKind: 'correction' } },
    { id: 'obs', roundSeq: 2, corrections: { recordKind: 'observation' } },
    { id: 'r2', roundSeq: 3, corrections: { recordKind: 'correction' } },
    { id: 'r3', roundSeq: 4, corrections: { recordKind: 'combined' } },
  ];
  assert.deepEqual(getGunEvidenceAffectedRoundIds(rounds, 3), ['r2']);

  const rewound = rewindGunlineCommandData({
    gunEvidenceRows: {
      r1: { record: { shotNumber: 2 } },
      removedRound: { record: { shotNumber: 3 } },
      r3: { record: { shotNumber: 4 } },
    },
    shotStatuses: {
      1: { status: 'FIRED' },
      2: { status: 'FIRED' },
      3: { status: 'FIRED' },
      4: { status: 'READY' },
    },
    recordRows: [{ shotNumber: 1 }, { shotNumber: 2 }, { shotNumber: 3 }, { shotNumber: 4 }],
  }, { affectedRoundIds: ['r2'], fromShotNumber: 3 });

  assert.deepEqual(Object.keys(rewound.gunEvidenceRows), ['r1', 'r3']);
  assert.deepEqual(Object.keys(rewound.shotStatuses), ['1', '2', '4']);
  assert.deepEqual(rewound.recordRows.map((row) => row.shotNumber), [1, 2, 4]);
});

test('rewinds every Gun artifact from a deleted fired record onward', () => {
  const rewound = rewindGunlineCommandSuffixData({
    gunEvidenceRows: {
      r1: { record: { shotNumber: 2 } },
      r2: { record: { shotNumber: 3, shotSpan: { start: 3, end: 4, count: 2 } } },
      r3: { record: { shotNumber: 5 } },
    },
    shotStatuses: {
      1: { status: 'FIRED' },
      2: { status: 'FIRED' },
      3: { status: 'FIRED' },
      4: { status: 'FIRED' },
      5: { status: 'READY' },
    },
    recordRows: [
      { shotNumber: 2 },
      { shotNumber: 3, shotSpan: { start: 3, end: 4, count: 2 } },
      { shotNumber: 5 },
    ],
  }, { affectedRoundIds: ['r2', 'r3'], fromShotNumber: 3 });

  assert.deepEqual(Object.keys(rewound.gunEvidenceRows), ['r1']);
  assert.deepEqual(Object.keys(rewound.shotStatuses), ['1', '2']);
  assert.deepEqual(rewound.recordRows.map((row) => row.shotNumber), [2]);
});
