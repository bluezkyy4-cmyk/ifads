import test from 'node:test';
import assert from 'node:assert/strict';
import { alertDisplayTitle, alertShotNumber } from './alertPresentation.js';

test('Observer correction title carries the shot number in the title', () => {
  assert.equal(alertDisplayTitle({
    eventType: 'CORRECTION_SAVED',
    title: 'ผู้ตรวจการณ์ส่งผลการแก้',
    shotNumber: 6,
  }), 'ผู้ตรวจการณ์ส่งผลการแก้นัดที่ 6');
});

test('legacy Observer detail supplies the shot number without rendering the detail', () => {
  const alert = { eventType: 'CORRECTION_SAVED', detail: 'ผลการแก้นัด 8' };
  assert.equal(alertShotNumber(alert), 8);
  assert.equal(alertDisplayTitle(alert), 'ผู้ตรวจการณ์ส่งผลการแก้นัดที่ 8');
});

test('operational titles include the shot and avoid source text duplication', () => {
  assert.equal(alertDisplayTitle({ eventType: 'GUN_READY_PROGRESS', shotNumber: 2 }), 'สถานะ READY นัดที่ 2');
  assert.equal(alertDisplayTitle({ eventType: 'GUN_FIRE_PROGRESS', shotNumber: 3 }), 'สถานะ FIRE นัดที่ 3');
  assert.equal(alertDisplayTitle({
    eventType: 'GUN_UNIT_STATE', state: 'HOLD', scope: 'UNIT', shotNumber: 4,
  }), 'สถานะ HOLD นัดที่ 4');
  assert.equal(alertDisplayTitle({
    eventType: 'GUN_GROUP_STATE', state: 'READY', scope: 'GROUP', shotNumber: 5,
  }), 'ทุกหน่วยยิง READY นัดที่ 5');
  assert.equal(alertDisplayTitle({ title: 'คำสั่งยิงใหม่', shotNumber: 1 }), 'คำสั่งยิงใหม่ นัดที่ 1');
});

test('Gun EOM titles remain explicit without a fabricated shot number', () => {
  assert.equal(alertDisplayTitle({ eventType: 'END_OF_MISSION_RECEIVED', shotNumber: 9 }), 'จบภารกิจ');
  assert.equal(alertDisplayTitle({ eventType: 'END_OF_MISSION_CANCELLED', shotNumber: 9 }), 'ยกเลิกจบภารกิจ');
});

