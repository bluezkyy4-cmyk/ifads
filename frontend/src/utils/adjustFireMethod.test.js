import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADJUST_FIRE_METHOD_M17,
  ADJUST_FIRE_METHOD_NONE,
  ADJUST_FIRE_METHOD_PRECISION,
  ADJUST_FIRE_METHOD_TPQ36,
  OBSERVER_ADJUST_FIRE_METHOD_OPTIONS,
  formatObserverAdjustFireMethod,
} from './adjustFireMethod.js';

test('Observer CFF exposes a required placeholder, normal adjustment, and three special workflows', () => {
  assert.deepEqual(OBSERVER_ADJUST_FIRE_METHOD_OPTIONS, [
    { value: '', label: 'เลือกวิธีปรับการยิง', disabled: true },
    { value: ADJUST_FIRE_METHOD_NONE, label: 'ปรับการยิงปกติ' },
    { value: ADJUST_FIRE_METHOD_PRECISION, label: 'ยิงหาหลักฐานประณีต' },
    { value: ADJUST_FIRE_METHOD_M17, label: 'ปรับการยิง M17' },
    { value: ADJUST_FIRE_METHOD_TPQ36, label: 'ปรับการยิงด้วย AN/TPQ - 36' },
  ]);
});

test('Observer CFF formats canonical and legacy adjust-fire values consistently', () => {
  assert.equal(formatObserverAdjustFireMethod(''), 'เลือกวิธีปรับการยิง');
  assert.equal(formatObserverAdjustFireMethod('none'), 'ปรับการยิงปกติ');
  assert.equal(formatObserverAdjustFireMethod('M17 Adjust Fire'), 'ปรับการยิง M17');
  assert.equal(formatObserverAdjustFireMethod('AN_TPQ_36'), 'ปรับการยิงด้วย AN/TPQ - 36');
  assert.equal(formatObserverAdjustFireMethod('precision-registration'), 'ยิงหาหลักฐานประณีต');
});
