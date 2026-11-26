import test from 'node:test';
import assert from 'node:assert/strict';
import {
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
      tiAtElevation: 293,
      dhdDf: 296,
      rangeAtElevation: 297,
      dhdElevation: 300,
      adjustedQe: 301,
    },
    tiAtElevation: 28.4,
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

test('parses the primary numeric value from worksheet display text', () => {
  assert.equal(parsePrecisionWorksheetNumber('6810(6820)'), 6810);
  assert.equal(parsePrecisionWorksheetNumber('-30'), -30);
  assert.equal(parsePrecisionWorksheetNumber('—'), null);
  assert.equal(parsePrecisionWorksheetNumber(null), null);
});
