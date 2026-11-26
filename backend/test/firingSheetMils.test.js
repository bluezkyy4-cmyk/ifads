const test = require('node:test');
const assert = require('node:assert/strict');
const {
  formatWorksheetMils4,
  patchFiringSheetMils,
} = require('../src/services/firingSheetMils');

test('absolute worksheet DIR and DEFL values use four-digit mils with half-to-even rounding', () => {
  assert.equal(formatWorksheetMils4(53), '0053');
  assert.equal(formatWorksheetMils4(553), '0553');
  assert.equal(formatWorksheetMils4(52.5), '0052');
  assert.equal(formatWorksheetMils4(53.5), '0054');
  assert.equal(formatWorksheetMils4(6400), '0000');
  assert.equal(formatWorksheetMils4(-1), '6399');
});

test('Firing Sheet repair pads only absolute DIR and DEFL semantic cells', () => {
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
  const result = patchFiringSheetMils(source);

  assert.equal(result.changed, true);
  assert.deepEqual(result.changedCells, [30, 46, 89, 106, 150, 152, 182, 184]);
  assert.equal(result.cellValues[30], '0053');
  assert.equal(result.cellValues[46], '0553');
  assert.equal(result.cellValues[89], '0064');
  assert.equal(result.cellValues[106], '0559');
  assert.equal(result.cellValues[150], '0053');
  assert.equal(result.cellValues[151], 11);
  assert.equal(result.cellValues[152], '0064');
  assert.equal(result.cellValues[182], '0553');
  assert.equal(result.cellValues[183], 6);
  assert.equal(result.cellValues[184], '0559');
  assert.equal(result.cellValues[999], '53');
  assert.equal(source[150], 53);
  assert.equal(patchFiringSheetMils(result.cellValues).changed, false);
});
