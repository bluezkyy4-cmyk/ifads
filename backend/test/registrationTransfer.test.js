const test = require('node:test');
const assert = require('node:assert/strict');
const {
  buildRegistrationTransferPreview,
  buildTransferredCorrectionData,
} = require('../src/services/registrationTransfer');

const rows = [
  { range: 4000, curve: 0, elevation_mils: 300, fuze_setting_graze: 20, drift_mils: 8, col10_mv_decrease: 2, col11_mv_increase: -2 },
  { range: 5000, curve: 0, elevation_mils: 400, fuze_setting_graze: 25, drift_mils: 10, col10_mv_decrease: 2, col11_mv_increase: -2 },
  { range: 6000, curve: 0, elevation_mils: 500, fuze_setting_graze: 30, drift_mils: 12, col10_mv_decrease: 2, col11_mv_increase: -2 },
];

function correction(overrides = {}) {
  return {
    id: 'corr-source',
    sourceMissionId: 'mission-1',
    firingUnitId: 'unit-source',
    weaponType: 'M101',
    charge: 'CHG 5',
    curve: '0',
    projectile: 'HE',
    fuze: 'TIME',
    data: {
      registration: { sequence: 1, dtg: '011200DEC26' },
      source: { targetNumber: 'AA1001', aol: 1600 },
      firingConditions: { batteryMvv: 0, azimuthOfLay: 1600 },
      dhd: { range: 5000, ti: 26, el: 410 },
      lazyZ: {
        tiAtAdjEl: 25,
        driftAtAdjEl: 10,
        totalDeflectionCorrection: 20,
        totalDeflectionLabel: 'ซ้าย 20',
      },
      factors: { rk: '1.020', tk: '1.040', dk: 'ซ้าย 10' },
      snapshot: { inputs: [['DHD ELEV', 410], ['RG @ ELEV', 5100], ['DHD TI', 26], ['TI @ ELEV', 25]] },
    },
    ...overrides,
  };
}

function unit(id, mvv) {
  return {
    id,
    unitName: id,
    gunCount: 2,
    gunMvvs: [{ gun: 1, mvv }, { gun: 2, mvv }],
  };
}

test('negative MVV delta uses destination Table F and transfers source TK to its elevation', () => {
  const result = buildRegistrationTransferPreview({
    sourceCorrection: correction(),
    sourceUnit: unit('unit-source', 0),
    destinationUnit: unit('unit-dest', -10),
    tableRows: rows,
  });
  assert.equal(result.tableColumn, 'col10_mv_decrease');
  assert.equal(result.tableFactor, 2);
  assert.equal(result.mvvRangeEffect, 20);
  assert.equal(result.rangeAfterMvv, 5020);
  assert.equal(result.destinationLazyZ, 5120);
  assert.equal(result.destinationElevation, 412);
  assert.equal(result.destinationTi, 25.6);
  assert.equal(result.destinationDhdTi, 26.6);
  assert.equal(result.destinationTotalFuzeCorrection, 1);
  assert.equal(result.destinationTimeK, 1.04);
  assert.equal(result.destinationDrift, 10);
  assert.equal(result.destinationDk, 10);
  assert.equal(result.sourceGftLabel, 'unit-source CHG 5 RG 5000 EL 410 TI 26.0');
  assert.equal(result.destinationGftLabel, 'unit-dest CHG 5 RG 5000 EL 412 TI 26.6');
});

test('positive and zero MVV deltas select the correct factor path', () => {
  const positive = buildRegistrationTransferPreview({
    sourceCorrection: correction(),
    sourceUnit: unit('unit-source', 0),
    destinationUnit: unit('unit-dest', 10),
    tableRows: rows,
  });
  assert.equal(positive.tableColumn, 'col11_mv_increase');
  assert.equal(positive.tableFactor, -2);
  assert.equal(positive.mvvRangeEffect, -20);
  assert.equal(positive.rangeAfterMvv, 4980);

  const zero = buildRegistrationTransferPreview({
    sourceCorrection: correction(),
    sourceUnit: unit('unit-source', 0),
    destinationUnit: unit('unit-dest', 0),
    tableRows: rows,
  });
  assert.equal(zero.tableColumn, null);
  assert.equal(zero.tableFactor, 0);
  assert.equal(zero.mvvRangeEffect, 0);
});

test('keeps raw MVV precision until the 10 m range-effect checkpoint', () => {
  const precisionRows = rows.map((row) => ({ ...row, col11_mv_increase: -3.997 }));
  const result = buildRegistrationTransferPreview({
    sourceCorrection: correction(),
    sourceUnit: unit('unit-source', 0),
    destinationUnit: unit('unit-dest', 1.251),
    tableRows: precisionRows,
  });
  assert.equal(result.deltaMvv, 1.25);
  assert.equal(result.tableFactor, -3.997);
  assert.equal(result.mvvRangeEffect, -10);
});

test('preserves the signed Table F factor and adds the signed effect to source range', () => {
  const sourceCorrection = correction({
    data: {
      ...correction().data,
      firingConditions: { batteryMvv: 20.83 },
      dhd: { range: 4600, ti: 26, el: 360 },
    },
  });
  const signedRows = rows.map((row) => ({ ...row, col10_mv_decrease: 19.1 }));
  const result = buildRegistrationTransferPreview({
    sourceCorrection,
    sourceUnit: unit('unit-source', 20.83),
    destinationUnit: unit('unit-dest', -16.33),
    tableRows: signedRows,
  });

  assert.equal(result.deltaMvv, -37.16);
  assert.equal(result.tableFactor, 19.1);
  assert.equal(result.mvvRangeEffect, 710);
  assert.equal(result.rangeAfterMvv, 5310);
});

test('uses destination Table F TI with source TK and rebuilds DK at destination drift', () => {
  const sourceCorrection = correction({
    weaponType: '105mm',
    charge: 'CHG 6',
    data: {
      ...correction().data,
      source: { targetNumber: 'AA1008', aol: 5700 },
      firingConditions: { batteryMvv: 20.83, weaponType: '105mm', charge: 'CHG 6' },
      dhd: { range: 4600, ti: 18.4, el: 273 },
      lazyZ: {
        tiAtAdjEl: 17.3,
        driftAtAdjEl: 7,
        rangeAtAdjEl: 4690,
        totalRangeCorrection: 90,
        totalFuzeCorrection: 1.1,
        totalDeflectionCorrection: -4,
        totalDeflectionLabel: 'ขวา 4',
      },
      factors: { rk: '1.020', tk: '1.064', dk: 'ขวา 11' },
    },
  });
  const tableRows = [
    { range: 4600, curve: 0, elevation_mils: 273, fuze_setting_graze: 17.3, drift_mils: 7, col10_mv_decrease: 19.1, col11_mv_increase: -19.1 },
    { range: 5300, curve: 0, elevation_mils: 320.4, fuze_setting_graze: 20.1, drift_mils: 8, col10_mv_decrease: 23.3, col11_mv_increase: -23.3 },
    { range: 5400, curve: 0, elevation_mils: 328.6, fuze_setting_graze: 20.6, drift_mils: 8, col10_mv_decrease: 23.9, col11_mv_increase: -23.9 },
    { range: 5500, curve: 0, elevation_mils: 336.9, fuze_setting_graze: 21.1, drift_mils: 8, col10_mv_decrease: 24.5, col11_mv_increase: -24.5 },
  ];
  const sourceUnit = {
    id: 'unit-source',
    unitName: 'ร้อย.ป.472',
    gunCount: 6,
    gunMvvs: [20, 21, 19, 20, 23, 22].map((mvv, index) => ({ gun: index + 1, mvv })),
  };
  const destinationUnit = {
    id: 'unit-dest',
    unitName: 'ร้อย.ป.473',
    gunCount: 6,
    gunMvvs: [-20, -19, -17, -15, -15, -12].map((mvv, index) => ({ gun: index + 1, mvv })),
  };

  const result = buildRegistrationTransferPreview({ sourceCorrection, sourceUnit, destinationUnit, tableRows });

  assert.equal(result.rangeAfterMvv, 5310);
  assert.equal(result.destinationLazyZ, 5420);
  assert.equal(result.destinationElevation, 330);
  assert.equal(result.destinationTi, 20.7);
  assert.equal(result.destinationDhdTi, 22);
  assert.equal(result.destinationTotalFuzeCorrection, 1.3);
  assert.equal(result.destinationTimeK, 1.064);
  assert.equal(result.destinationDrift, 8);
  assert.equal(result.destinationDriftLabel, 'ขวา 8');
  assert.equal(result.destinationDk, -12);
  assert.equal(result.destinationDkLabel, 'ขวา 12');
  assert.deepEqual(result.destinationDiagramData.dhd, {
    range: 4600,
    el: 330,
    ti: 22,
  });
  assert.deepEqual(result.destinationDiagramData.lazyZ, {
    rangeAtAdjEl: 5420,
    tiAtAdjEl: 20.7,
    totalRangeCorrection: 820,
    totalFuzeCorrection: 1.3,
  });
  assert.equal(result.destinationGftLabel, 'ร้อย.ป.473 CHG 6 RG 4600 EL 330 TI 22.0');
});

test('projects the 472 to 473 CHG 6 example as Lazy Z 8940 without extrapolating elevation', () => {
  const sourceCorrection = correction({
    weaponType: '105mm',
    charge: 'CHG 6',
    data: {
      ...correction().data,
      firingConditions: { batteryMvv: 20.83 },
      dhd: { range: 7590, ti: 34.8, el: 605 },
      lazyZ: {
        rangeAtAdjEl: 7730,
        tiAtAdjEl: 35.7,
        driftAtAdjEl: 11,
        totalRangeCorrection: 140,
        totalFuzeCorrection: -0.9,
        totalDeflectionCorrection: 20,
        totalDeflectionLabel: 'ซ้าย 20',
        gftDeflectionCorrection: -25,
        gftDeflectionLabel: 'ขวา 25',
      },
      factors: { rk: '1.018', tk: '0.975', dk: 'ขวา 25' },
    },
  });
  const tableRows = [
    { range: 7500, curve: 0, elevation_mils: 590, fuze_setting_graze: 35.2, drift_mils: 11, col10_mv_decrease: 31.5, col11_mv_increase: -31.5 },
    { range: 7600, curve: 0, elevation_mils: 607, fuze_setting_graze: 35.8, drift_mils: 11, col10_mv_decrease: 32.1, col11_mv_increase: -32.1 },
    { range: 8100, curve: 0, elevation_mils: 700, fuze_setting_graze: 38.8, drift_mils: 12, col10_mv_decrease: 35.1, col11_mv_increase: -35.1 },
  ];
  const sourceUnit = {
    id: 'unit-source',
    unitName: 'ร้อย.ป.472',
    gunCount: 6,
    gunMvvs: [20, 21, 19, 20, 23, 22].map((mvv, index) => ({ gun: index + 1, mvv })),
  };
  const destinationUnit = {
    id: 'unit-dest',
    unitName: 'ร้อย.ป.473',
    gunCount: 6,
    gunMvvs: [-20, -19, -17, -15, -15, -12].map((mvv, index) => ({ gun: index + 1, mvv })),
  };

  const result = buildRegistrationTransferPreview({ sourceCorrection, sourceUnit, destinationUnit, tableRows });

  assert.equal(result.tableFactor, 32.04);
  assert.equal(result.mvvRangeEffect, 1190);
  assert.equal(result.rangeAfterMvv, 8780);
  assert.equal(result.destinationLazyZ, 8940);
  assert.equal(result.destinationElevation, null);
  assert.equal(result.destinationElevationAvailable, false);
  assert.equal(result.sourceDhdTi, 34.8);
  assert.equal(result.destinationTi, null);
  assert.equal(result.destinationDhdTi, null);
  assert.equal(result.destinationDrift, null);
  assert.equal(result.destinationDk, null);
  assert.deepEqual(result.sourceDiagramData, {
    dhd: { range: 7590, el: 605, ti: 34.8 },
    lazyZ: {
      rangeAtAdjEl: 7730,
      tiAtAdjEl: 35.7,
      totalRangeCorrection: 140,
      totalFuzeCorrection: -0.9,
    },
  });
  assert.deepEqual(result.destinationDiagramData, {
    dhd: { range: 7590, el: null, ti: null },
    lazyZ: {
      rangeAtAdjEl: 8940,
      tiAtAdjEl: null,
      totalRangeCorrection: 1350,
      totalFuzeCorrection: null,
    },
  });
  assert.deepEqual(result.sourceFactors, {
    rk: 1.018,
    tk: 0.975,
    dk: -25,
    dkLabel: 'ขวา 25',
  });
  assert.deepEqual(result.destinationFactors, {
    rk: 1.178,
    tk: 0.975,
    dk: null,
    dkLabel: '—',
  });
  assert.equal(result.sourceGftLabel, 'ร้อย.ป.472 CHG 6 RG 7590 EL 605 TI 34.8');
  assert.equal(result.destinationGftLabel, 'ร้อย.ป.473 CHG 6 RG 7590 EL — TI —');
});

test('builds source Lazy Z preview fields from legacy evidence when optional diagram values are absent', () => {
  const result = buildRegistrationTransferPreview({
    sourceCorrection: correction(),
    sourceUnit: unit('unit-source', 0),
    destinationUnit: unit('unit-dest', -10),
    tableRows: rows,
  });

  assert.deepEqual(result.sourceDiagramData, {
    dhd: { range: 5000, el: 410, ti: 26 },
    lazyZ: {
      rangeAtAdjEl: 5100,
      tiAtAdjEl: 25,
      totalRangeCorrection: 100,
      totalFuzeCorrection: 1,
    },
  });
  assert.deepEqual(result.sourceFactors, {
    rk: 1.02,
    tk: 1.04,
    dk: 10,
    dkLabel: 'ซ้าย 10',
  });
});

test('does not require destination FP/AOL and still rejects a source RG outside source Table F', () => {
  const noDestinationPosition = buildRegistrationTransferPreview({
    sourceCorrection: correction(),
    sourceUnit: unit('unit-source', 0),
    destinationUnit: unit('unit-dest', 0),
    tableRows: rows,
  });
  assert.equal(noDestinationPosition.destinationUnit.id, 'unit-dest');

  assert.throws(() => buildRegistrationTransferPreview({
    sourceCorrection: correction({
      data: {
        ...correction().data,
        dhd: { ...correction().data.dhd, range: 7000 },
      },
    }),
    sourceUnit: unit('unit-source', 0),
    destinationUnit: unit('unit-dest', 0),
    tableRows: rows,
  }), /นอกขอบเขต Table F/);
});

test('creates a transferable correction without extrapolating destination elevation outside Table F', () => {
  const result = buildRegistrationTransferPreview({
    sourceCorrection: correction(),
    sourceUnit: unit('unit-source', 0),
    destinationUnit: unit('unit-dest', -1000),
    tableRows: rows,
  });
  assert.equal(result.destinationLazyZ, 7140);
  assert.equal(result.destinationElevation, null);
  assert.equal(result.destinationElevationAvailable, false);
  assert.equal(result.destinationGftLabel, 'unit-dest CHG 5 RG 5000 EL — TI —');
  assert.equal(result.destinationRangeK, 1.428);
});

test('builds a destination correction without mutating source data', () => {
  const sourceCorrection = correction();
  const preview = buildRegistrationTransferPreview({
    sourceCorrection,
    sourceUnit: unit('unit-source', 0),
    destinationUnit: unit('unit-dest', -10),
    tableRows: rows,
  });
  const transferred = buildTransferredCorrectionData({
    sourceCorrection,
    destinationUnit: unit('unit-dest', -10),
    preview,
    transferredAt: '2026-12-01T12:00:00.000Z',
  });
  assert.equal(sourceCorrection.data.lazyZ.rangeAtAdjEl, undefined);
  assert.equal(transferred.firingConditions.firingUnitId, 'unit-dest');
  assert.equal(transferred.lazyZ.rangeAtAdjEl, 5120);
  assert.equal(transferred.lazyZ.tiAtAdjEl, 25.6);
  assert.equal(transferred.lazyZ.totalFuzeCorrection, 1);
  assert.equal(transferred.factors.tk, '1.040');
  assert.equal(transferred.dhd.range, 5000);
  assert.equal(transferred.dhd.el, 412);
  assert.equal(transferred.dhd.ti, 26.6);
  assert.equal(transferred.dhd.fs, 26.6);
  assert.equal(transferred.snapshot.inputs.find(([label]) => label === 'DHD TI')[1], 26.6);
  assert.equal(transferred.registration.gftLabel, 'unit-dest CHG 5 RG 5000 EL 412 TI 26.6');
  assert.equal(transferred.correctionIdentity.displayName, 'unit-dest CHG 5 RG 5000 EL 412 TI 26.6');
  assert.equal(transferred.correctionIdentity.formation.firingUnitId, 'unit-dest');
  assert.equal(transferred.correctionIdentity.formation.unitName, 'unit-dest');
  assert.equal(transferred.correctionIdentity.ucaret.unit, 'unit-dest');
  assert.equal(transferred.correctionIdentity.ucaret.elevation, '412');
  assert.equal(transferred.snapshot.correctionIdentity.formation.firingUnitId, 'unit-dest');
  assert.equal(transferred.transfer.sourceCorrectionId, 'corr-source');
});
