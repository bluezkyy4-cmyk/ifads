import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatWorksheetMils4,
  normalizeWorksheetMilsCellValues,
} from './worksheetMils.js';

test('absolute worksheet DIR and DEFL values use four-digit mils with half-to-even rounding', () => {
  assert.equal(formatWorksheetMils4(53), '0053');
  assert.equal(formatWorksheetMils4(553), '0553');
  assert.equal(formatWorksheetMils4(52.5), '0052');
  assert.equal(formatWorksheetMils4(53.5), '0054');
  assert.equal(formatWorksheetMils4(6400), '0000');
  assert.equal(formatWorksheetMils4(-1), '6399');
});

test('worksheet mil normalization changes only semantic absolute DIR and DEFL cells', () => {
  const source = {
    30: 53,
    46: '553',
    89: 64,
    106: 559,
    150: 53,
    151: 11,
    152: 64,
    182: 553,
    183: 6,
    184: 559,
    999: '53',
  };
  const normalized = normalizeWorksheetMilsCellValues(source);

  assert.equal(normalized[30], '0053');
  assert.equal(normalized[46], '0553');
  assert.equal(normalized[89], '0064');
  assert.equal(normalized[106], '0559');
  assert.equal(normalized[150], '0053');
  assert.equal(normalized[151], 11);
  assert.equal(normalized[152], '0064');
  assert.equal(normalized[182], '0553');
  assert.equal(normalized[183], 6);
  assert.equal(normalized[184], '0559');
  assert.equal(normalized[999], '53');
  assert.equal(source[150], 53);
});
