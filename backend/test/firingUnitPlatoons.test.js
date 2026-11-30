const test = require('node:test');
const assert = require('node:assert/strict');
const {
  FIRST_GUN_PLATOON,
  SECOND_GUN_PLATOON,
  assignmentSourceFiringUnitId,
  buildPlatoonUnitData,
  getFiringUnitGunNumbers,
  validatePlatoonSplit,
} = require('../src/services/firingUnitPlatoons');
const {
  analyzePlatoonFdcSource,
  buildPlatoonStationIdentity,
} = require('../src/services/firingUnitPlatoonFdc');

const source = {
  id: 'unit-473',
  scenarioId: 'scenario-1',
  fireStationId: 'fdc-473',
  callSign: '473',
  unitName: 'ร้อย.ป.473',
  shortName: 'ร้อย.473',
  azimuthOfLay: 1600,
  deflection: 3200,
  gunCount: 6,
  gunMvvs: [
    { gun: 1, platoon: FIRST_GUN_PLATOON, mvv: 1, rangeOffset: 80, lateralOffset: 80 },
    { gun: 2, platoon: FIRST_GUN_PLATOON, mvv: 2, rangeOffset: 40, lateralOffset: 40 },
    { gun: 3, platoon: FIRST_GUN_PLATOON, mvv: 3, rangeOffset: 0, lateralOffset: 0 },
    { gun: 4, platoon: SECOND_GUN_PLATOON, mvv: 4, rangeOffset: 30, lateralOffset: -50 },
    { gun: 5, platoon: SECOND_GUN_PLATOON, mvv: 5, rangeOffset: -20, lateralOffset: -90 },
    { gun: 6, platoon: SECOND_GUN_PLATOON, mvv: 6, rangeOffset: 50, lateralOffset: -140 },
  ],
  sop: { primaryGun: 3, fireOrder: { distribution: 'PARALLEL' } },
};

test('split builds two independent sparse-number platoon units without mutating source', () => {
  const before = structuredClone(source);
  const result = validatePlatoonSplit(source);
  assert.equal(result.valid, true);
  assert.deepEqual(source, before);
  assert.deepEqual(result.units.map(getFiringUnitGunNumbers), [[1, 2, 3], [4, 5, 6]]);
  assert.deepEqual(result.units.map((unit) => unit.gunCount), [3, 3]);
  assert.deepEqual(result.units.map((unit) => unit.activeFiringPointId), [null, null]);
  assert.deepEqual(result.units.map((unit) => unit.fireStationId), [null, null]);
});

test('platoon offsets are rebased to each platoon primary gun', () => {
  const first = buildPlatoonUnitData(source, FIRST_GUN_PLATOON);
  const second = buildPlatoonUnitData(source, SECOND_GUN_PLATOON);
  assert.equal(first.sop.primaryGun, 1);
  assert.deepEqual(first.gunMvvs.map(({ gun, rangeOffset, lateralOffset }) => ({ gun, rangeOffset, lateralOffset })), [
    { gun: 1, rangeOffset: 0, lateralOffset: 0 },
    { gun: 2, rangeOffset: -40, lateralOffset: -40 },
    { gun: 3, rangeOffset: -80, lateralOffset: -80 },
  ]);
  assert.equal(second.sop.primaryGun, 4);
  assert.deepEqual(second.gunMvvs.map(({ gun, rangeOffset, lateralOffset }) => ({ gun, rangeOffset, lateralOffset })), [
    { gun: 4, rangeOffset: 0, lateralOffset: 0 },
    { gun: 5, rangeOffset: -50, lateralOffset: -40 },
    { gun: 6, rangeOffset: 20, lateralOffset: -90 },
  ]);
});

test('split rejects an empty platoon and child assignment resolves to parent', () => {
  const invalid = { ...source, gunMvvs: source.gunMvvs.map((row) => ({ ...row, platoon: FIRST_GUN_PLATOON })) };
  assert.equal(validatePlatoonSplit(invalid).code, 'FIRING_UNIT_PLATOON_EMPTY');
  assert.equal(assignmentSourceFiringUnitId({ id: 'child', parentFiringUnitId: 'parent' }), 'parent');
});

test('legacy partial gun rows retain every physical gun slot', () => {
  assert.deepEqual(getFiringUnitGunNumbers({
    gunCount: 6,
    gunMvvs: [{ gun: 1, mvv: 2 }, { gun: 4, mvv: -1 }],
  }), [1, 2, 3, 4, 5, 6]);
});

test('platoon FDC identity follows the source station', () => {
  assert.deepEqual(buildPlatoonStationIdentity({
    callSign: 'ร้อย.ป.473',
    unitName: 'ศอย.ร้อย.ป.473',
  }, FIRST_GUN_PLATOON), {
    callSign: 'ร้อย.ป.473 มว.1',
    unitName: 'ศอย.ร้อย.ป.473 มว.1',
  });
});

test('platoon FDC analysis accepts two dedicated sibling stations', () => {
  const complete = {
    ...source,
    fireStation: { id: 'fdc-473', massFireUnitName: 'ร้อย.473' },
    platoonUnits: [
      {
        id: 'unit-473-1', platoonKey: FIRST_GUN_PLATOON, fireStationId: 'fdc-473-1',
        fireStation: {
          id: 'fdc-473-1', scenarioId: 'scenario-1',
          higherLevelEdges: [{ parentFireStationId: 'fdc-473' }],
          firingUnits: [{ id: 'unit-473-1' }],
          ownerAssignments: [{ userId: 'fdo-1' }],
        },
      },
      {
        id: 'unit-473-2', platoonKey: SECOND_GUN_PLATOON, fireStationId: 'fdc-473-2',
        fireStation: {
          id: 'fdc-473-2', scenarioId: 'scenario-1',
          higherLevelEdges: [{ parentFireStationId: 'fdc-473' }],
          firingUnits: [{ id: 'unit-473-2' }],
          ownerAssignments: [{ userId: 'fdo-2' }],
        },
      },
    ],
  };
  assert.equal(analyzePlatoonFdcSource(complete, {
    ownerUserIdsByPlatoon: {
      [FIRST_GUN_PLATOON]: ['fdo-1'],
      [SECOND_GUN_PLATOON]: ['fdo-2'],
    },
  }).status, 'complete');
});

test('platoon FDC analysis rejects a child station in another branch', () => {
  const conflict = {
    ...source,
    fireStation: { id: 'fdc-473', massFireUnitName: null },
    platoonUnits: [{
      id: 'unit-473-1', platoonKey: FIRST_GUN_PLATOON, fireStationId: 'fdc-other-child',
      fireStation: {
        id: 'fdc-other-child', scenarioId: 'scenario-1',
        higherLevelEdges: [{ parentFireStationId: 'fdc-other' }],
        firingUnits: [{ id: 'unit-473-1' }],
        ownerAssignments: [{ userId: 'fdo-1' }],
      },
    }],
  };
  assert.equal(analyzePlatoonFdcSource(conflict).code, 'PLATOON_FDC_CONFLICT');
});
