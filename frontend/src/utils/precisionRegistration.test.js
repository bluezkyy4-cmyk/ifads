import test from 'node:test';
import assert from 'node:assert/strict';
import {
  derivePrecisionTimeFactors,
  interpolatePrecisionTableFTimeAtElevation,
  parsePrecisionWorksheetNumber,
  resolvePrecisionRegistrationRecord,
} from './precisionRegistration.js';

test('resolves the last complete firing record before EOM', () => {
  const cells = {
    277: '27.7',
    280: '5829',
    281: 'ซ้าย 11',
    282: '5840',
    283: '6810',
    286: '466',
    287: '439',
    293: '28.4',
    296: '5837',
    297: '6810',
    300: '466',
    301: '439',
    304: 'จภ.',
    308: 'จภ.',
  };

  assert.deepEqual(resolvePrecisionRegistrationRecord(cells), {
    rowIndex: 9,
    baseCell: 288,
    sourceCells: {
      firingTi: 293,
      dhdTi: 293,
      tiAtElevation: 293,
      dhdDf: 296,
      rangeAtElevation: 297,
      dhdElevation: 300,
      adjustedQe: 301,
    },
    firingTi: 28.4,
    dhdTi: 28.4,
    dhdDf: 5837,
    rangeAtElevation: 6810,
    dhdElevation: 466,
    adjustedQe: 439,
  });
});

test('does not treat an EOM row or an incomplete row as firing data', () => {
  const cells = {
    152: '5800',
    153: '6700',
    156: '450',
    157: '420',
    160: 'จภ.',
    168: '0',
    169: '0',
    172: '0',
    173: '0',
  };

  const record = resolvePrecisionRegistrationRecord(cells);
  assert.equal(record.baseCell, 144);
  assert.equal(record.dhdDf, 5800);
  assert.equal(record.adjustedQe, 420);
});

test('uses the record-evidence EOM TI while retaining the last complete AA1007 firing data', () => {
  const cells = {
    208: 'ยซ. รบ./ช.เวลา ③',
    212: 'ยซ. ③',
    213: '35.7',
    216: '4316',
    217: '7730',
    220: '605',
    221: '625',
    224: 'บันทึกหลักฐานฯ/จภ.',
    228: 'บันทึกหลักฐานฯ/จภ.',
    229: '34.8',
    232: '4316',
    233: '7730',
    236: '605',
    237: '625',
  };

  assert.deepEqual(resolvePrecisionRegistrationRecord(cells), {
    rowIndex: 4,
    baseCell: 208,
    sourceCells: {
      firingTi: 213,
      dhdTi: 229,
      tiAtElevation: 213,
      dhdDf: 216,
      rangeAtElevation: 217,
      dhdElevation: 220,
      adjustedQe: 221,
    },
    firingTi: 35.7,
    dhdTi: 34.8,
    dhdDf: 4316,
    rangeAtElevation: 7730,
    dhdElevation: 605,
    adjustedQe: 625,
    recordEvidenceBaseCell: 224,
  });
});

test('plain EOM without record evidence keeps the last firing TI as DHD TI', () => {
  const cells = {
    144: 'ปรับการยิง',
    149: '28.4',
    152: '5837',
    153: '6810',
    156: '466',
    157: '439',
    160: 'จภ.',
    165: '99.9',
  };

  const record = resolvePrecisionRegistrationRecord(cells);
  assert.equal(record.dhdTi, 28.4);
  assert.equal(record.sourceCells.dhdTi, 149);
  assert.equal(record.recordEvidenceBaseCell, undefined);
});

test('interpolates TI at DHD elevation from Table F independently of DHD TI', () => {
  const rows = [
    { range: 7700, elevation_mils: 598.6, fuze_setting_graze: 35.4 },
    { range: 7800, elevation_mils: 620.4, fuze_setting_graze: 36.5 },
  ];

  const tiAtElevation = interpolatePrecisionTableFTimeAtElevation(rows, 605);
  assert.equal(tiAtElevation, 35.7);
  assert.deepEqual(derivePrecisionTimeFactors({ dhdTi: 34.8, tiAtElevation }), {
    totalFuzeCorrection: -0.9,
    timeK: 0.975,
  });
});

test('does not substitute DHD TI when Table F cannot resolve TI at elevation', () => {
  const rows = [
    { elevation_mils: 598.6, fuze_setting_graze: 35.4 },
    { elevation_mils: 620.4, fuze_setting_graze: 36.5 },
  ];

  assert.equal(interpolatePrecisionTableFTimeAtElevation(rows, 700), null);
  assert.deepEqual(derivePrecisionTimeFactors({ dhdTi: 34.8, tiAtElevation: null }), {
    totalFuzeCorrection: null,
    timeK: null,
  });
});

test('parses the primary numeric value from worksheet display text', () => {
  assert.equal(parsePrecisionWorksheetNumber('6810(6820)'), 6810);
  assert.equal(parsePrecisionWorksheetNumber('-30'), -30);
  assert.equal(parsePrecisionWorksheetNumber('—'), null);
  assert.equal(parsePrecisionWorksheetNumber(null), null);
});
