const test = require('node:test');
const assert = require('node:assert/strict');
const {
  patchFiringSheetUnitLabels,
  resolveIssuedFiringUnitLabel,
} = require('../src/services/firingSheetUnitLabels');

const fireOrder473 = {
  unitToFire: 'BATTERY',
  computationSnapshot: {
    controls: {
      selectedFiringUnitId: 'unit-473',
      firingUnitName: 'ร้อย.ป.473',
    },
  },
};

test('repairs only worksheet command unit prefixes from the issued snapshot', () => {
  const source = {
    67: 'ร้อย.472 #1 ① รบ. ช.ไว',
    77: 'ร้อย.472 #1 ① รบ. ช.ไว',
    118: 'ร้อย.472 ①',
    121: '④',
    999: 'ร้อย.472 must remain untouched',
  };
  const result = patchFiringSheetUnitLabels(source, fireOrder473);
  assert.equal(result.changed, true);
  assert.equal(result.expectedLabel, 'ร้อย.473');
  assert.equal(result.cellValues[67], 'ร้อย.473 #1 ① รบ. ช.ไว');
  assert.equal(result.cellValues[77], 'ร้อย.473 #1 ① รบ. ช.ไว');
  assert.equal(result.cellValues[118], 'ร้อย.473 ①');
  assert.equal(result.cellValues[121], '④');
  assert.equal(result.cellValues[999], source[999]);
  assert.deepEqual(source, {
    67: 'ร้อย.472 #1 ① รบ. ช.ไว',
    77: 'ร้อย.472 #1 ① รบ. ช.ไว',
    118: 'ร้อย.472 ①',
    121: '④',
    999: 'ร้อย.472 must remain untouched',
  });
});

test('repair is idempotent and preserves non-battery Unit to Fire commands', () => {
  const repaired = patchFiringSheetUnitLabels({ 67: 'ร้อย.472 #1 ①', 118: 'ร้อย.472 ①' }, fireOrder473);
  assert.equal(patchFiringSheetUnitLabels(repaired.cellValues, fireOrder473).changed, false);

  const platoonOrder = { ...fireOrder473, unitToFire: '1ST_PLT' };
  const platoon = patchFiringSheetUnitLabels({ 67: 'มว.1 #1 ①', 118: 'ร้อย.472 ①' }, platoonOrder);
  assert.equal(platoon.cellValues[67], 'มว.1 #1 ①');
  assert.equal(platoon.cellValues[118], 'ร้อย.473 ①');
});

test('snapshot unit name wins and legacy 472 remains valid for Unit 472', () => {
  assert.equal(resolveIssuedFiringUnitLabel(fireOrder473, { unitName: 'ร้อย.ป.472' }), 'ร้อย.473');
  const order472 = {
    unitToFire: 'BATTERY',
    computationSnapshot: { controls: { firingUnitName: 'ร้อย.ป.472' } },
  };
  assert.equal(patchFiringSheetUnitLabels({ 67: 'ร้อย.472 #1 ①' }, order472).changed, false);
});
