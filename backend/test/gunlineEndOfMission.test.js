const test = require('node:test');
const assert = require('node:assert/strict');
const { isGunlineCommandEndOfMission } = require('../src/services/gunline');

const command = {
  missionId: 'mission-1',
  firingUnitId: 'unit-1',
  firingPointId: 'fp-1',
};

test('detects canonical EOM only for the command Unit and Firing Point', () => {
  assert.equal(isGunlineCommandEndOfMission(command, [{
    missionId: 'mission-1',
    firingUnitId: 'unit-1',
    firingPointId: 'fp-1',
    corrections: { fireType: 'จบภารกิจ' },
  }]), true);
});

test('ignores EOM belonging to another Unit or Firing Point', () => {
  assert.equal(isGunlineCommandEndOfMission(command, [
    {
      firingUnitId: 'unit-2',
      firingPointId: 'fp-1',
      corrections: { fireType: 'จบภารกิจ' },
    },
    {
      firingUnitId: 'unit-1',
      firingPointId: 'fp-2',
      corrections: { fireType: 'จบภารกิจ' },
    },
  ]), false);
});

test('ignores EOM belonging to another Mission', () => {
  assert.equal(isGunlineCommandEndOfMission(command, [{
    missionId: 'mission-2',
    firingUnitId: 'unit-1',
    firingPointId: 'fp-1',
    corrections: { fireType: 'จบภารกิจ' },
  }]), false);
});

test('does not infer Gun EOM from mission status or an unscoped lifecycle row', () => {
  assert.equal(isGunlineCommandEndOfMission({ ...command, missionStatus: 'END_OF_MISSION' }, [{
    firingUnitId: null,
    firingPointId: null,
    corrections: { fireType: 'จบภารกิจ' },
  }]), false);
});
