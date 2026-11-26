import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatWorksheetCorrectionDisplay,
  formatWorksheetRecordCommand,
  formatWorksheetRepeatFireCommand,
} from './worksheetRecordDisplay.js';

test('worksheet correction displays empty and zero values as a dash', () => {
  ['', null, 0, '0', 'ไม่แก้', '—', 'สูงขึ้น 0', 'ต่ำลง 0', 'ขวา 0'].forEach((value) => {
    assert.equal(formatWorksheetCorrectionDisplay(value), '-');
  });
});

test('worksheet correction preserves non-zero correction evidence', () => {
  assert.equal(formatWorksheetCorrectionDisplay('สูงขึ้น 20'), 'สูงขึ้น 20');
  assert.equal(formatWorksheetCorrectionDisplay('ต่ำลง 10'), 'ต่ำลง 10');
  assert.equal(formatWorksheetCorrectionDisplay('ซ้าย 7'), 'ซ้าย 7');
});

test('worksheet repeat command uses per-gun circled count without Unit label', () => {
  assert.equal(formatWorksheetRepeatFireCommand(1), 'ยซ. ①');
  assert.equal(formatWorksheetRepeatFireCommand(3), 'ยซ. ③');
  assert.equal(formatWorksheetRepeatFireCommand(30), 'ยซ. ㉚');
});

test('AA1050-equivalent record cells show time transition and repeat command', () => {
  const firstTimeBase = 240;
  const repeatBase = 272;
  const cells = {
    [firstTimeBase + 3]: formatWorksheetCorrectionDisplay('สูงขึ้น 0'),
    [firstTimeBase + 4]: formatWorksheetRecordCommand({
      fireType: 'บันทึกหลักฐานกะกำหนด',
      perGunCount: 1,
      previousFuze: 'ช.ไว',
      currentFuze: 'ช.เวลา',
    }),
    [repeatBase + 4]: formatWorksheetRecordCommand({
      fireType: 'ยิงซ้ำ',
      perGunCount: 3,
      previousFuze: 'ช.เวลา',
      currentFuze: 'ช.เวลา',
    }),
  };

  assert.equal(cells[243], '-');
  assert.equal(cells[244], 'ช.เวลา');
  assert.equal(cells[276], 'ยซ. ③');
});

test('worksheet does not repeat a fuze transition label inside the same phase', () => {
  assert.equal(formatWorksheetRecordCommand({
    fireType: 'ปรับการยิง',
    previousFuze: 'ช.เวลา',
    currentFuze: 'ช.เวลา',
  }), '');
});
