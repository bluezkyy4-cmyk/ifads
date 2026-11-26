const test = require('node:test');
const assert = require('node:assert/strict');
const {
  createGunlineCommandsForMission,
  selectFiringSheetForCommand,
} = require('../src/services/gunline');

test('keys a Gunline command by the firing unit selected by the latest Fire Order', async () => {
  const upserts = [];
  const fireOrder = {
    firingUnitId: 'unit-new',
    firingPointId: 'fp-1',
    issuedAt: '2026-11-26T10:00:00.000Z',
    unitToFire: 'BATTERY',
    adjustingElement: '#1',
    computationSnapshot: {
      controls: {
        firingPointId: 'fp-1',
        selectedFiringUnitId: 'unit-new',
      },
      values: { deflectionToFire: 3200, qe: 400 },
    },
  };
  const prisma = {
    fireMission: {
      findUnique: async () => ({
        id: 'mission-1',
        scenarioId: 'scenario-1',
        cffNumber: 21,
        targetNumber: 'AA1024',
        cff: { warningOrder: 'ADJUST FIRE' },
        fireOrder,
        firingPointSetups: [{
          firingPointId: 'fp-1',
          firingUnitId: 'unit-new',
          controls: { issuedFireOrder: fireOrder },
        }],
        scenario: { id: 'scenario-1' },
      }),
    },
    firingPoint: {
      findFirst: async () => ({
        id: 'fp-1',
        name: 'FP 1',
        firingUnitId: 'unit-old',
      }),
    },
    firingUnit: {
      findFirst: async () => ({ id: 'unit-new', callSign: 'NEW', gunCount: 1 }),
    },
    firingSheet: {
      findMany: async () => [{
        id: 'sheet-new',
        missionId: 'mission-1',
        firingPointId: 'fp-1',
        firingUnitId: 'unit-new',
        contextKey: 'normal:unit-new:fp-1',
        fireOrder,
        cellValues: {},
      }],
    },
    missionRound: { findMany: async () => [] },
    gunlineCommand: {
      upsert: async (args) => {
        upserts.push(args);
        return { id: 'command-1', ...args.update };
      },
    },
  };

  await createGunlineCommandsForMission(prisma, 'mission-1');

  assert.equal(upserts.length, 1);
  assert.equal(upserts[0].where.commandKey, 'mission-1:fp-1:unit-new:1');
  assert.equal(upserts[0].update.firingUnitId, 'unit-new');
  assert.equal(upserts[0].update.firingPointId, 'fp-1');
  assert.equal(upserts[0].update.commandData.firingUnitId, 'unit-new');
});

test('selects a sheet by exact Unit + FP and never falls back to newest shared-FP sheet', () => {
  const sheets = [
    {
      id: 'sheet-unit-a',
      firingUnitId: 'unit-a',
      firingPointId: 'shared-fp',
      contextKey: 'normal:unit-a:shared-fp',
      fireOrder: { firingUnitId: 'unit-a', firingPointId: 'shared-fp' },
    },
    {
      id: 'sheet-unit-b',
      firingUnitId: 'unit-b',
      firingPointId: 'shared-fp',
      contextKey: 'normal:unit-b:shared-fp',
      fireOrder: { firingUnitId: 'unit-b', firingPointId: 'shared-fp' },
    },
  ];

  assert.equal(selectFiringSheetForCommand(sheets, {
    firingUnitId: 'unit-b',
    firingPointId: 'shared-fp',
  })?.id, 'sheet-unit-b');
  assert.equal(selectFiringSheetForCommand(sheets, {
    firingUnitId: 'unit-missing',
    firingPointId: 'shared-fp',
  }), null);
  assert.equal(selectFiringSheetForCommand(sheets, {
    firingPointId: 'shared-fp',
  }), null);
});

test('Mass Fire member identity uses view Unit and member FP over a stale generic snapshot', () => {
  const memberSheet = {
    id: 'sheet-right',
    missionId: 'mission-1',
    firingUnitId: 'unit-right',
    firingPointId: 'fp-right',
    contextKey: 'mass-member:group-1:unit-right:fp-right',
    fireOrder: {
      firingUnitId: 'unit-left',
      firingPointId: 'fp-left',
      computationSnapshot: {
        controls: { selectedFiringUnitId: 'unit-left', firingPointId: 'fp-left' },
      },
      massFire: {
        role: 'MEMBER',
        groupId: 'group-1',
        viewFiringUnitId: 'unit-right',
        members: [
          { firingUnitId: 'unit-left', firingPointId: 'fp-left' },
          { firingUnitId: 'unit-right', firingPointId: 'fp-right' },
        ],
      },
    },
  };

  assert.equal(selectFiringSheetForCommand([memberSheet], {
    firingUnitId: 'unit-right',
    firingPointId: 'fp-right',
  })?.id, 'sheet-right');
  assert.equal(selectFiringSheetForCommand([memberSheet], {
    firingUnitId: 'unit-left',
    firingPointId: 'fp-left',
  }), null);
});
