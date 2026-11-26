import test from 'node:test';
import assert from 'node:assert/strict';
import { buildObserverCffConfirmTransmissions } from './observerCffConfirmation.js';

const station = { callSign: 'FDC 1', unitName: 'ศอย.พัน.ป.' };
const observer = { callSign: 'OBS 1', name: 'ผตน.หนึ่ง' };

function standardForm(overrides = {}) {
  return {
    warningOrder: 'ADJUST FIRE',
    adjustFireMethod: 'm17-adjust-fire',
    locMethod: 'grid',
    gridEasting: '3485',
    gridNorthing: '0032',
    gridAltitude: '120',
    targetDescription: 'Infantry platoon',
    size: '200 x 100',
    projectile: 'HE',
    fuze: 'QUICK',
    methodOfControl: 'WHEN READY',
    dangerClose: false,
    remarks: '',
    ...overrides,
  };
}

test('builds three radio-style transmissions for an Observer grid CFF', () => {
  assert.deepEqual(buildObserverCffConfirmTransmissions({
    form: standardForm(),
    station,
    observer,
    observerTargetDirection: 1234,
  }), [
    {
      number: 1,
      title: 'การระบุตัว',
      text: 'FDC 1 · ศอย.พัน.ป. DE OBS 1 · ผตน.หนึ่ง, ADJUST FIRE, วิธีปรับการยิง ปรับการยิง M17',
    },
    {
      number: 2,
      title: 'พิกัดเป้าหมาย',
      text: 'GRID 3485 0032 · (ภต 1234) · ALT 120',
    },
    {
      number: 3,
      title: 'ลักษณะเป้าและวิธียิง',
      text: 'Infantry platoon, 200 x 100 · ระเบิด (HE), FUZE ช.ไว · WHEN READY',
    },
  ]);
});

test('renders the canonical none workflow as normal adjustment in confirmation text', () => {
  const transmissions = buildObserverCffConfirmTransmissions({
    form: standardForm({ adjustFireMethod: 'none' }),
    station,
    observer,
    observerTargetDirection: 1234,
  });

  assert.match(transmissions[0].text, /วิธีปรับการยิง ปรับการยิงปกติ$/);
});

test('builds Polar text and retains numeric zero values', () => {
  const transmissions = buildObserverCffConfirmTransmissions({
    form: standardForm({
      warningOrder: 'FIRE FOR EFFECT',
      locMethod: 'polar',
      polarDir: 0,
      polarDist: 2500,
      polarUD: 'D',
      polarUDVal: 0,
      gridAltitude: '',
    }),
    station,
    observer,
  });

  assert.equal(transmissions[1].text, 'POLAR DIRECTION 0 · RANGE 2500 · D 0');
});

test('builds Shift text while omitting optional empty corrections', () => {
  const transmissions = buildObserverCffConfirmTransmissions({
    form: standardForm({
      warningOrder: 'FIRE FOR EFFECT',
      locMethod: 'shift',
      shiftKP: 'kp-1',
      shiftDir: '4200',
      shiftLR: 'L',
      shiftLRVal: '30',
      shiftPlusMinus: '+',
      shiftRangeVal: '',
      shiftUDVal: '',
    }),
    station,
    observer,
    knownPoint: { name: 'KNPT ALPHA' },
  });

  assert.equal(transmissions[1].text, 'SHIFT FROM KNPT ALPHA · OBSERVER DIRECTION 4200 · L 30');
});

test('includes optional remarks and explicit Danger Close in transmission three', () => {
  const transmissions = buildObserverCffConfirmTransmissions({
    form: standardForm({ remarks: 'NO ADJUST', dangerClose: true }),
    station,
    observer,
    observerTargetDirection: 1234,
  });

  assert.match(transmissions[2].text, /NO ADJUST · DANGER CLOSE$/);
});

test('suppression by target number renders only the applicable transmission', () => {
  const transmissions = buildObserverCffConfirmTransmissions({
    form: standardForm({ warningOrder: 'SUPPRESSION' }),
    station,
    observer,
    suppressionTarget: { targetNumber: 'AB1234' },
  });

  assert.deepEqual(transmissions, [{
    number: 1,
    title: 'การระบุตัว',
    text: 'FDC 1 · ศอย.พัน.ป. DE OBS 1 · ผตน.หนึ่ง, SUPPRESSION, ยิงข่ม, เป้าหมาย AB1234',
  }]);
});

test('manual immediate suppression adds location without an empty transmission three', () => {
  const transmissions = buildObserverCffConfirmTransmissions({
    form: standardForm({
      warningOrder: 'IMMEDIATE SUPPRESSION',
      immediateTargetInputMode: 'manual-location',
    }),
    station,
    observer,
    observerTargetDirection: 1234,
  });

  assert.deepEqual(transmissions.map(({ number }) => number), [1, 2]);
  assert.match(transmissions[0].text, /ยิงข่มฉับพลัน, เป้าหมาย กำหนดที่ตั้งเป้าหมาย$/);
});
