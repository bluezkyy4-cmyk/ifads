import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatWorksheetBatteryLabel,
  formatWorksheetUnitToFireLabel,
  resolveWorksheetFiringUnit,
} from './worksheetUnitContext.js';

test('worksheet BATTERY label uses the immutable issued firing unit', () => {
  const fireOrder = {
    unitToFire: 'BATTERY',
    computationSnapshot: {
      controls: {
        selectedFiringUnitId: 'unit-473',
        firingUnitName: 'ร้อย.ป.473',
      },
    },
  };
  assert.equal(formatWorksheetUnitToFireLabel(fireOrder.unitToFire, fireOrder, {
    unitName: 'ร้อย.ป.472',
  }), 'ร้อย.473');
  assert.equal(formatWorksheetBatteryLabel(fireOrder), 'ร้อย.473');
});

test('worksheet keeps canonical non-battery labels and legacy fallback', () => {
  const fireOrder = {
    computationSnapshot: { controls: { firingUnitName: 'ร้อย.ป.473' } },
  };
  assert.equal(formatWorksheetUnitToFireLabel('1ST_PLT', fireOrder), 'มว.1');
  assert.equal(formatWorksheetUnitToFireLabel('#1', fireOrder), '#1');
  assert.equal(formatWorksheetUnitToFireLabel('BATTERY'), 'ร้อย.472');
});

test('worksheet issued unit name wins over the current scenario unit name', () => {
  const resolved = resolveWorksheetFiringUnit({
    computationSnapshot: { controls: { firingUnitName: 'ร้อย.ป.471' } },
  }, { id: 'unit-471', unitName: 'ชื่อที่แก้ภายหลัง' });
  assert.equal(resolved.unitName, 'ร้อย.ป.471');
  assert.equal(resolved.id, 'unit-471');
});

test('worksheet falls back from an incomplete snapshot to issued setup context', () => {
  const resolved = resolveWorksheetFiringUnit({
    computationSnapshot: { controls: {} },
    computationSetup: { firingUnitName: 'ร้อย.ป.475' },
  });
  assert.equal(resolved.unitName, 'ร้อย.ป.475');
});
