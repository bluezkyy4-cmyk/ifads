import test from 'node:test';
import assert from 'node:assert/strict';
import {
  findFiringSheetForFiringContext,
  findFiringSheetForRequest,
  getMassFireFiringSheetTabs,
  getFireOrderExecutionSheetTabs,
  getIssuedFireOrderForFiringContext,
  getIssuedFireOrderForFiringPoint,
  getMissionSetupForFiringContext,
  getFireOrderFiringUnitId,
  isMassFireFiringSheetReadOnly,
  missionHasIssuedFireOrderForFiringContext,
  missionHasIssuedFireOrderForFiringPoint,
  resolveFireOrderFiringUnit,
  resolveMissionFiringContext,
} from './fireOrderContext.js';

const mission = { cff: { firingUnit: { id: 'cff-unit', unitName: 'CFF Unit' } } };

test('Fire Order firing unit context follows override, snapshot, setup, then legacy CFF', () => {
  assert.equal(getFireOrderFiringUnitId({
    firingUnitOverride: { id: 'override-unit' },
    computationSnapshot: { controls: { selectedFiringUnitId: 'snapshot-unit' } },
    setupDefaults: { selectedFiringUnitId: 'setup-unit' },
    mission,
  }), 'override-unit');
  assert.equal(getFireOrderFiringUnitId({
    computationSnapshot: { controls: { selectedFiringUnitId: 'snapshot-unit' } },
    setupDefaults: { selectedFiringUnitId: 'setup-unit' },
    mission,
  }), 'snapshot-unit');
  assert.equal(getFireOrderFiringUnitId({ setupDefaults: { firingUnitId: 'setup-unit' }, mission }), 'setup-unit');
  assert.equal(getFireOrderFiringUnitId({ mission }), 'cff-unit');
});

test('Fire Order firing unit resolver hydrates the selected unit and keeps legacy fallback', () => {
  const scenarioUnit = { id: 'snapshot-unit', unitName: 'ร้อย.ป.471' };
  assert.equal(resolveFireOrderFiringUnit({
    scenario: { firingUnits: [scenarioUnit] },
    computationSnapshot: { controls: { selectedFiringUnitId: 'snapshot-unit' } },
    mission,
  }), scenarioUnit);
  assert.equal(resolveFireOrderFiringUnit({ scenario: { firingUnits: [] }, mission }), mission.cff.firingUnit);
  assert.equal(resolveFireOrderFiringUnit({
    scenario: { firingUnits: [] },
    computationSnapshot: { controls: { selectedFiringUnitId: 'missing-unit' } },
    mission,
  }), null);
});

test('new CFF computation uses the selected HUB Unit and its Active FP', () => {
  const point = {
    id: 'fp-current',
    name: 'มิกซ์ 1',
    easting: 8450,
    northing: 8850,
    altitude: 160,
    azimuthOfLay: 900,
    deflection: 4400,
  };
  const unit = {
    id: 'unit-current',
    unitName: 'ร้อย.473',
    activeFiringPointId: point.id,
    easting: null,
    northing: null,
  };
  const context = resolveMissionFiringContext({
    scenario: { firingUnits: [unit], firingPoints: [point] },
    mission: { id: 'mission-new', cff: {} },
    currentFiringUnitId: unit.id,
  });

  assert.equal(context.source, 'current');
  assert.equal(context.firingUnitId, unit.id);
  assert.equal(context.firingPointId, point.id);
  assert.equal(context.firingUnit.easting, 8450);
  assert.equal(context.firingUnit.northing, 8850);
  assert.equal(context.firingUnit.azimuthOfLay, 900);
  assert.equal(context.firingUnit.deflection, 4400);
});

test('empty mission context returns an empty result without reading activeFiringPoint from null', () => {
  const context = resolveMissionFiringContext({
    scenario: { firingUnits: [], firingPoints: [] },
    mission: { id: 'mission-empty', cff: {} },
  });

  assert.equal(context.source, 'none');
  assert.equal(context.firingUnitId, '');
  assert.equal(context.firingPointId, '');
  assert.equal(context.firingUnit, null);
  assert.equal(context.firingPoint, null);
});

test('issued Fire Order context stays frozen after the HUB Unit or Active FP changes', () => {
  const issuedPoint = {
    id: 'fp-issued',
    name: 'มิกซ์ 1',
    easting: 8450,
    northing: 8850,
    altitude: 160,
    azimuthOfLay: 900,
    deflection: 4400,
  };
  const currentPoint = {
    id: 'fp-current',
    name: 'FP ใหม่',
    easting: 9000,
    northing: 9000,
    altitude: 200,
    azimuthOfLay: 1200,
    deflection: 3200,
  };
  const issuedUnit = { id: 'unit-issued', unitName: 'ร้อย.473', activeFiringPointId: currentPoint.id };
  const currentUnit = { id: 'unit-current', unitName: 'ร้อย.474', activeFiringPointId: currentPoint.id };
  const fireOrder = {
    computationSnapshot: {
      controls: {
        selectedFiringUnitId: issuedUnit.id,
        firingPointId: issuedPoint.id,
      },
    },
  };
  const context = resolveMissionFiringContext({
    scenario: {
      firingUnits: [issuedUnit, currentUnit],
      firingPoints: [issuedPoint, currentPoint],
    },
    mission: { id: 'mission-aa1030', cff: {}, fireOrder },
    currentFiringUnitId: currentUnit.id,
    currentFiringPointId: currentPoint.id,
  });

  assert.equal(context.source, 'issued');
  assert.equal(context.firingUnitId, issuedUnit.id);
  assert.equal(context.firingPointId, issuedPoint.id);
  assert.equal(context.firingUnit.easting, issuedPoint.easting);
  assert.equal(context.firingUnit.northing, issuedPoint.northing);
  assert.equal(context.firingUnit.activeFiringPointId, issuedPoint.id);
});

test('issued setup supplies Unit ownership when an older Fire Order snapshot omits it', () => {
  const point = { id: 'fp-issued', easting: 8450, northing: 8850 };
  const unit = { id: 'unit-issued', activeFiringPointId: 'fp-other' };
  const fireOrder = { computationSnapshot: { controls: { firingPointId: point.id } } };
  const context = resolveMissionFiringContext({
    scenario: {
      firingUnits: [unit],
      firingPoints: [point],
      missionFiringPointSetups: [{
        missionId: 'mission-legacy',
        firingPointId: point.id,
        firingUnitId: unit.id,
      }],
    },
    mission: { id: 'mission-legacy', cff: {}, fireOrder },
    currentFiringUnitId: 'unit-current',
  });

  assert.equal(context.source, 'issued');
  assert.equal(context.firingUnitId, unit.id);
  assert.equal(context.firingPointId, point.id);
  assert.equal(context.firingUnit.easting, point.easting);
});

test('cancelling one mission and firing-point pair keeps the CFF and the other issued Fire Order', () => {
  const sharedCff = { targetNumber: 'AA1007', warningOrder: 'ADJUST_FIRE' };
  const orderA = { firingPointId: 'fp-a', computationSnapshot: { controls: { firingPointId: 'fp-a' } } };
  const orderB = { firingPointId: 'fp-b', computationSnapshot: { controls: { firingPointId: 'fp-b' } } };
  const cffMission = { id: 'mission-1', cff: sharedCff, fireOrder: orderB };
  const setups = [
    { missionId: cffMission.id, firingPointId: 'fp-a', controls: { issuedFireOrder: orderA } },
    { missionId: cffMission.id, firingPointId: 'fp-b', controls: { issuedFireOrder: orderB } },
  ];

  assert.equal(getIssuedFireOrderForFiringPoint(cffMission, 'fp-a', setups), orderA);
  assert.equal(getIssuedFireOrderForFiringPoint(cffMission, 'fp-b', setups), orderB);

  const setupsAfterCancellingA = setups.filter((setup) => setup.firingPointId !== 'fp-a');
  assert.equal(missionHasIssuedFireOrderForFiringPoint(cffMission, 'fp-a', setupsAfterCancellingA), false);
  assert.equal(getIssuedFireOrderForFiringPoint(cffMission, 'fp-b', setupsAfterCancellingA), orderB);
  assert.equal(cffMission.cff, sharedCff);
});

test('exact Mission + Unit + FP context never selects another Unit on a shared FP', () => {
  const orderLeft = {
    computationSnapshot: { controls: { selectedFiringUnitId: 'unit-left', firingPointId: 'fp-shared' } },
  };
  const orderRight = {
    computationSnapshot: { controls: { selectedFiringUnitId: 'unit-right', firingPointId: 'fp-shared' } },
  };
  const scopedMission = { id: 'mission-shared', cff: {}, fireOrder: orderLeft };
  const setups = [
    { missionId: scopedMission.id, firingUnitId: 'unit-left', firingPointId: 'fp-shared', controls: { issuedFireOrder: orderLeft } },
    { missionId: scopedMission.id, firingUnitId: 'unit-right', firingPointId: 'fp-shared', controls: { issuedFireOrder: orderRight } },
  ];

  assert.equal(getMissionSetupForFiringContext(scopedMission, 'unit-right', 'fp-shared', setups), setups[1]);
  assert.equal(getIssuedFireOrderForFiringContext(scopedMission, 'unit-right', 'fp-shared', setups), orderRight);
  assert.equal(missionHasIssuedFireOrderForFiringContext(scopedMission, 'unit-other', 'fp-shared', setups), false);
});

test('an issued order for one Unit does not mark a second Unit on the same FP as issued', () => {
  const orderLeft = {
    computationSnapshot: { controls: { selectedFiringUnitId: 'unit-left', firingPointId: 'fp-shared' } },
  };
  const mission = { id: 'mission-shared-unissued', cff: {}, fireOrder: orderLeft };
  const setups = [
    {
      missionId: mission.id,
      firingUnitId: 'unit-left',
      firingPointId: 'fp-shared',
      controls: { issuedFireOrder: orderLeft },
    },
    {
      missionId: mission.id,
      firingUnitId: 'unit-right',
      firingPointId: 'fp-shared',
      controls: {},
    },
  ];

  assert.equal(getIssuedFireOrderForFiringContext(mission, 'unit-left', 'fp-shared', setups), orderLeft);
  assert.equal(getIssuedFireOrderForFiringContext(mission, 'unit-right', 'fp-shared', setups), null);
  assert.equal(missionHasIssuedFireOrderForFiringContext(mission, 'unit-right', 'fp-shared', setups), false);
});

test('worksheet lookup cannot cross Units when relational sheets share an FP', () => {
  const sheets = [
    { id: 'sheet-left', firingUnitId: 'unit-left', firingPointId: 'fp-shared', fireOrder: {} },
    { id: 'sheet-right', firingUnitId: 'unit-right', firingPointId: 'fp-shared', fireOrder: {} },
  ];

  assert.equal(findFiringSheetForFiringContext(sheets, 'unit-right', 'fp-shared'), sheets[1]);
  assert.equal(findFiringSheetForFiringContext(sheets, 'unit-other', 'fp-shared'), null);
});

test('ambiguous legacy Unit ownership is explicit instead of falling back to the first FP match', () => {
  const legacyMission = { id: 'mission-legacy-shared', cff: {} };
  const setups = [
    { id: 'setup-a', missionId: legacyMission.id, firingPointId: 'fp-shared' },
    { id: 'setup-b', missionId: legacyMission.id, firingPointId: 'fp-shared' },
  ];
  assert.equal(getMissionSetupForFiringContext(legacyMission, 'unit-left', 'fp-shared', setups), null);

  const sheets = [
    { id: 'sheet-a', fireOrder: { computationSnapshot: { controls: { firingPointId: 'fp-shared' } } } },
    { id: 'sheet-b', fireOrder: { computationSnapshot: { controls: { firingPointId: 'fp-shared' } } } },
  ];
  assert.equal(findFiringSheetForFiringContext(sheets, 'unit-left', 'fp-shared'), null);
});

test('DUAL Firing Sheet lookup uses Unit and FP together', () => {
  const sheets = [
    { id: 'left', fireOrder: { computationSnapshot: { controls: { selectedFiringUnitId: 'unit-left', firingPointId: 'fp-shared' } } } },
    { id: 'right', fireOrder: { computationSnapshot: { controls: { selectedFiringUnitId: 'unit-right', firingPointId: 'fp-shared' } } } },
  ];
  assert.equal(findFiringSheetForRequest(sheets, {
    firingUnitId: 'unit-right',
    firingPointId: 'fp-shared',
  }), sheets[1]);
});

test('Firing Sheet request resolves exact id before Mass Fire group role', () => {
  const sheets = [
    { id: 'higher', fireOrder: { massFire: { groupId: 'group-a', role: 'HIGHER' } } },
    { id: 'member', fireOrder: { massFire: { groupId: 'group-a', role: 'MEMBER' } } },
  ];

  assert.equal(findFiringSheetForRequest(sheets, {
    sheetId: 'member',
    massFireGroupId: 'group-a',
    massFireRole: 'HIGHER',
  }), sheets[1]);
});

test('Firing Sheet request resolves the Higher Mass Fire sheet without selecting a member sheet', () => {
  const sheets = [
    { id: 'member-left', fireOrder: { massFire: { groupId: 'group-a', role: 'MEMBER' } } },
    { id: 'higher', fireOrder: { massFire: { groupId: 'group-a', role: 'HIGHER' } } },
    { id: 'member-right', fireOrder: { massFire: { groupId: 'group-a', role: 'MEMBER' } } },
  ];

  assert.equal(findFiringSheetForRequest(sheets, {
    massFireGroupId: 'group-a',
    massFireRole: 'HIGHER',
  }), sheets[1]);
  assert.equal(findFiringSheetForRequest(sheets, {
    massFireGroupId: 'missing-group',
    massFireRole: 'HIGHER',
  }), null);
});

test('Firing Sheet request preserves exact firing-point lookup for DUAL member sheets', () => {
  const sheets = [
    { id: 'fp-a', fireOrder: { computationSnapshot: { controls: { firingPointId: 'point-a' } } } },
    { id: 'fp-b', fireOrder: { computationSnapshot: { controls: { firingPointId: 'point-b' } } } },
  ];

  assert.equal(findFiringSheetForRequest(sheets, { firingPointId: 'point-b' }), sheets[1]);
});

test('Mass Fire Firing Sheet tabs stay LEFT, RIGHT, HIGHER and expose compact unit labels', () => {
  const members = [
    { side: 'LEFT', firingUnitId: 'unit-left', callSign: '471' },
    { side: 'RIGHT', firingUnitId: 'unit-right', callSign: '473' },
  ];
  const sheets = [
    { id: 'higher', fireOrder: { massFire: { groupId: 'group-a', role: 'HIGHER', unitToFireName: 'พัน.1', members } } },
    { id: 'right', fireOrder: { massFire: { groupId: 'group-a', role: 'MEMBER', orderIndex: 1, viewFiringUnitId: 'unit-right', members } } },
    { id: 'left', fireOrder: { massFire: { groupId: 'group-a', role: 'MEMBER', orderIndex: 0, viewFiringUnitId: 'unit-left', members } } },
  ];

  assert.deepEqual(
    getMassFireFiringSheetTabs(sheets, 'group-a').map(({ id, label }) => ({ id, label })),
    [
      { id: 'left', label: 'LEFT · 471' },
      { id: 'right', label: 'RIGHT · 473' },
      { id: 'higher', label: 'HIGHER · พัน.1' },
    ],
  );
});

test('Firing Sheet execution tabs stay inside the exact Unit + FP context and sort by #N', () => {
  const sheets = [
    {
      id: 'execution-2',
      firingUnitId: 'unit-473',
      firingPointId: 'fp-473',
      fireOrder: { targetNumber: 'AA1054', executionSequence: 2, executionLabel: '#2' },
    },
    {
      id: 'other-point',
      firingUnitId: 'unit-473',
      firingPointId: 'fp-472',
      fireOrder: { targetNumber: 'AA1054', executionSequence: 1, executionLabel: '#1' },
    },
    {
      id: 'execution-1',
      firingUnitId: 'unit-473',
      firingPointId: 'fp-473',
      fireOrder: { targetNumber: 'AA1054', executionSequence: 1, executionLabel: '#1' },
    },
  ];

  assert.deepEqual(
    getFireOrderExecutionSheetTabs(sheets, sheets[0]).map(({ id, targetNumber, executionLabel }) => ({
      id,
      targetNumber,
      executionLabel,
    })),
    [
      { id: 'execution-1', targetNumber: 'AA1054', executionLabel: '#1' },
      { id: 'execution-2', targetNumber: 'AA1054', executionLabel: '#2' },
    ],
  );
});

test('Mass Fire sheets do not expose normal Fire Order execution tabs', () => {
  const sheet = {
    id: 'mass-member',
    firingUnitId: 'unit-473',
    firingPointId: 'fp-473',
    fireOrder: {
      targetNumber: 'AA1054',
      executionSequence: 1,
      massFire: { groupId: 'mass-a', role: 'MEMBER' },
    },
  };
  assert.deepEqual(getFireOrderExecutionSheetTabs([sheet], sheet), []);
});

test('Higher Mass Fire sheet stays read-only while authorized member sheets can dispatch evidence', () => {
  const higher = { fireOrder: { massFire: { groupId: 'group-a', role: 'HIGHER' } } };
  const member = { fireOrder: { massFire: { groupId: 'group-a', role: 'MEMBER' } } };
  assert.equal(isMassFireFiringSheetReadOnly({ sheet: higher, allowMemberDispatch: true }), true);
  assert.equal(isMassFireFiringSheetReadOnly({ sheet: member, allowMemberDispatch: true }), false);
  assert.equal(isMassFireFiringSheetReadOnly({ sheet: member }), false);
  assert.equal(isMassFireFiringSheetReadOnly({ sheet: member, allowMemberDispatch: false }), true);
  assert.equal(isMassFireFiringSheetReadOnly({ sheet: member, requestReadOnly: true, allowMemberDispatch: true }), true);
});
