const test = require('node:test');
const assert = require('node:assert/strict');
const {
  buildFireAction,
  buildMassFireGroupFireAction,
  buildObserverFireSignal,
  getRequiredShotNumber,
  resolveFireActionContext,
} = require('../src/services/fireConfirmation');

function missionFixture(overrides = {}) {
  const mission = {
    id: 'mission-1',
    scenarioId: 'scenario-1',
    cff: { warningOrder: 'ADJUST FIRE' },
    fireOrder: {
      computationSnapshot: {
        controls: { firingPointId: 'fp-1', selectedFiringUnitId: 'unit-1' },
      },
    },
    rounds: [],
    fireEvents: [],
    ...overrides,
  };
  if (!Object.prototype.hasOwnProperty.call(overrides, 'firingPointSetups')) {
    mission.firingPointSetups = [{
      id: 'setup-1',
      firingPointId: 'fp-1',
      firingUnitId: 'unit-1',
      controls: { issuedFireOrder: mission.fireOrder },
    }];
  }
  return mission;
}

function commandFixture(gunNumber, status = 'READY', progress = {}) {
  return {
    id: `command-${gunNumber}`,
    missionId: 'mission-1',
    firingPointId: 'fp-1',
    firingUnitId: 'unit-1',
    gunNumber,
    status,
    commandData: {
      isAdjustFire: true,
      warningOrder: 'ADJUST FIRE',
      adjustingGunNumber: 1,
      recordRows: [{ shotNumber: 1, count: '③' }],
      shotStatuses: { 1: { status, ...progress } },
    },
  };
}

test('required command start advances by actual shot span', () => {
  assert.equal(getRequiredShotNumber([]), 1);
  assert.equal(getRequiredShotNumber([
    { corrections: { recordKind: 'observation' } },
    { corrections: { recordKind: 'correction' } },
  ]), 3);
});

test('HUB fire action requires every eligible gun to be ready', () => {
  const mission = missionFixture();
  const ready = buildFireAction({
    mission,
    commands: [commandFixture(1, 'READY'), commandFixture(2, 'NOT_READY')],
    expectedFiringUnitId: 'unit-1',
    expectedFiringPointId: 'fp-1',
  });
  assert.equal(ready.canFire, true, 'non-adjusting gun is not part of Adjust Fire group');
  assert.equal(ready.requiredRounds, 3);
  assert.equal(ready.completedRounds, 0);
  assert.equal(ready.nextRound, 1);

  const blockedCommand = commandFixture(1, 'NOT_READY');
  const blocked = buildFireAction({
    mission,
    commands: [blockedCommand],
    expectedFiringUnitId: 'unit-1',
    expectedFiringPointId: 'fp-1',
  });
  assert.equal(blocked.canFire, false);
  assert.match(blocked.reason, /READY/);
});

test('fire for effect requires every gun in the firing unit to be READY', () => {
  const commands = [1, 2, 3, 4].map((gunNumber) => {
    const command = commandFixture(gunNumber, gunNumber === 4 ? 'NOT_READY' : 'READY');
    command.commandData.recordRows = [{
      shotNumber: 1,
      count: '①',
      recordFireType: 'ยิงหาผล',
    }];
    return command;
  });
  const blocked = buildFireAction({
    mission: missionFixture(),
    commands,
    expectedFiringUnitId: 'unit-1',
    expectedFiringPointId: 'fp-1',
  });
  assert.equal(blocked.canFire, false);
  assert.equal(blocked.eligibleGunNumbers.length, 4);
  assert.equal(blocked.pendingCount, 1);

  commands[3].commandData.shotStatuses[1].status = 'READY';
  commands[3].status = 'READY';
  const ready = buildFireAction({
    mission: missionFixture(),
    commands,
    expectedFiringUnitId: 'unit-1',
    expectedFiringPointId: 'fp-1',
  });
  assert.equal(ready.canFire, true);
  assert.equal(ready.readyCount, 4);
});

test('HUB fire action exposes the next ordered round without confirming early', () => {
  const action = buildFireAction({
    mission: missionFixture(),
    commands: [commandFixture(1, 'READY', { requiredRounds: 3, completedRounds: 1 })],
    expectedFiringUnitId: 'unit-1',
    expectedFiringPointId: 'fp-1',
  });
  assert.equal(action.canFire, true);
  assert.equal(action.completedRounds, 1);
  assert.equal(action.nextRound, 2);
  assert.equal(action.remainingRounds, 2);
  assert.equal(action.confirmed, false);
});

test('HUB advances 2 to 3 to 4 inside one shared evidence group', () => {
  const groupedCommand = commandFixture(1, 'READY');
  groupedCommand.commandData.recordRows = [{
    roundId: 'round-grouped',
    dispatchId: 'dispatch-grouped',
    dispatchedAt: '2026-11-16T08:00:00.000Z',
    shotNumber: 2,
    shotSpan: { start: 2, end: 4, count: 3 },
    count: '③',
    recordFireType: 'ปรับการยิง',
  }];
  groupedCommand.commandData.gunEvidenceRows = {
    'round-grouped': {
      dispatchId: 'dispatch-grouped',
      sentAt: '2026-11-16T08:00:00.000Z',
      version: 1,
      record: {
        roundId: 'round-grouped',
        shotNumber: 2,
        shotSpan: { start: 2, end: 4, count: 3 },
      },
    },
  };
  groupedCommand.commandData.shotStatuses = {
    2: { status: 'FIRED', groupStartShot: 2, groupEndShot: 4 },
    3: { status: 'READY', groupStartShot: 2, groupEndShot: 4 },
    4: { status: 'NOT_READY', groupStartShot: 2, groupEndShot: 4 },
  };
  const action = buildFireAction({
    mission: missionFixture(),
    commands: [groupedCommand],
    fireEvents: [
      { firingPointId: 'fp-1', firingUnitId: 'unit-1', shotNumber: 1 },
      { firingPointId: 'fp-1', firingUnitId: 'unit-1', shotNumber: 2 },
    ],
    expectedFiringUnitId: 'unit-1',
    expectedFiringPointId: 'fp-1',
  });
  assert.equal(action.shotNumber, 3);
  assert.equal(action.canFire, true);
  assert.equal(action.groupStartShot, 2);
  assert.equal(action.groupEndShot, 4);
  assert.equal(action.completedRounds, 1);
  assert.equal(action.remainingRounds, 2);
});

test('a completed physical shot in a grouped row is confirmed before progress advances', () => {
  const groupedCommand = commandFixture(1, 'NOT_READY');
  groupedCommand.commandData.recordRows = [{
    roundId: 'round-grouped',
    dispatchId: 'dispatch-grouped',
    dispatchedAt: '2026-12-03T07:00:00.000Z',
    shotNumber: 11,
    shotSpan: { start: 11, end: 13, count: 3 },
    count: '③',
    recordFireType: 'ยิงซ้ำ',
  }];
  groupedCommand.commandData.gunEvidenceRows = {
    'round-grouped': {
      dispatchId: 'dispatch-grouped',
      sentAt: '2026-12-03T07:00:00.000Z',
      version: 1,
      record: {
        roundId: 'round-grouped',
        shotNumber: 11,
        shotSpan: { start: 11, end: 13, count: 3 },
      },
    },
  };
  groupedCommand.commandData.shotStatuses = {
    11: { status: 'FIRED', firedAt: '2026-12-03T07:01:00.000Z', groupStartShot: 11, groupEndShot: 13 },
    12: { status: 'NOT_READY', groupStartShot: 11, groupEndShot: 13 },
    13: { status: 'NOT_READY', groupStartShot: 11, groupEndShot: 13 },
  };

  const completedShot = buildFireAction({
    mission: missionFixture(),
    commands: [groupedCommand],
    fireEvents: Array.from({ length: 10 }, (_, index) => ({
      firingPointId: 'fp-1',
      firingUnitId: 'unit-1',
      shotNumber: index + 1,
    })),
    expectedFiringUnitId: 'unit-1',
    expectedFiringPointId: 'fp-1',
    shotNumberOverride: 11,
  });

  assert.equal(completedShot.shotNumber, 11);
  assert.equal(completedShot.firedCount, 1);
  assert.equal(completedShot.pendingCount, 0);
  assert.equal(completedShot.groupStartShot, 11);
  assert.equal(completedShot.groupEndShot, 13);
});

test('stale Unit or FP cannot confirm latest Fire Order', () => {
  const action = buildFireAction({
    mission: missionFixture(),
    commands: [commandFixture(1)],
    expectedFiringUnitId: 'unit-other',
    expectedFiringPointId: 'fp-1',
  });
  assert.equal(action.canFire, false);
  assert.match(action.reason, /Fire Order|ไม่ตรง/);
});

test('DUAL right-side control resolves its exact issued setup instead of the left mission Fire Order', () => {
  const rightFireOrder = {
    computationSnapshot: {
      controls: { firingPointId: 'fp-right', selectedFiringUnitId: 'unit-right' },
    },
  };
  const mission = missionFixture({
    fireOrder: {
      computationSnapshot: {
        controls: { firingPointId: 'fp-left', selectedFiringUnitId: 'unit-left' },
      },
      massFire: {
        members: [
          { side: 'LEFT', firingUnitId: 'unit-left', firingPointId: 'fp-left' },
          { side: 'RIGHT', firingUnitId: 'unit-right', firingPointId: 'fp-right' },
        ],
      },
    },
    firingPointSetups: [{
      firingUnitId: 'unit-right',
      firingPointId: 'fp-right',
      controls: { issuedFireOrder: rightFireOrder },
    }],
  });
  const rightCommand = commandFixture(1, 'READY');
  rightCommand.firingUnitId = 'unit-right';
  rightCommand.firingPointId = 'fp-right';

  assert.deepEqual(
    resolveFireActionContext(mission, 'unit-right', 'fp-right'),
    {
      fireOrder: rightFireOrder,
      firingUnitId: 'unit-right',
      firingPointId: 'fp-right',
      source: 'SETUP',
    },
  );
  const action = buildFireAction({
    mission,
    commands: [rightCommand],
    expectedFiringUnitId: 'unit-right',
    expectedFiringPointId: 'fp-right',
  });
  assert.equal(action.canFire, true);
  assert.equal(action.firingUnitId, 'unit-right');
  assert.equal(action.firingPointId, 'fp-right');
});

test('Mass Fire group FIRE waits for both exact Unit and FP members', () => {
  const members = [
    { side: 'LEFT', firingUnitId: 'unit-left', firingPointId: 'fp-left', callSign: '471' },
    { side: 'RIGHT', firingUnitId: 'unit-right', firingPointId: 'fp-right', callSign: '473' },
  ];
  const orderFor = (member) => ({
    computationSnapshot: {
      controls: {
        firingPointId: member.firingPointId,
        selectedFiringUnitId: member.firingUnitId,
      },
    },
    massFire: { groupId: 'group-1', members },
  });
  const mission = missionFixture({
    fireOrder: orderFor(members[0]),
    firingPointSetups: members.map((member) => ({
      firingUnitId: member.firingUnitId,
      firingPointId: member.firingPointId,
      controls: { issuedFireOrder: orderFor(member) },
    })),
  });
  const commandFor = (member, status) => ({
    ...commandFixture(1, status),
    id: `command-${member.side.toLowerCase()}`,
    firingUnitId: member.firingUnitId,
    firingPointId: member.firingPointId,
  });

  const blocked = buildMassFireGroupFireAction({
    mission,
    members,
    commands: [commandFor(members[0], 'READY'), commandFor(members[1], 'NOT_READY')],
  });
  assert.equal(blocked.canFire, false);
  assert.match(blocked.reason, /473.*READY/);

  const ready = buildMassFireGroupFireAction({
    mission,
    members,
    commands: [commandFor(members[0], 'READY'), commandFor(members[1], 'READY')],
  });
  assert.equal(ready.canFire, true);
  assert.equal(ready.shotNumber, 1);
  assert.deepEqual(ready.members.map((member) => member.side), ['LEFT', 'RIGHT']);
});

test('Mass Fire Adjust phase requires only the one selected adjusting gun', () => {
  const members = [
    { side: 'LEFT', firingUnitId: 'unit-left', firingPointId: 'fp-left', callSign: '471' },
    { side: 'RIGHT', firingUnitId: 'unit-right', firingPointId: 'fp-right', callSign: '473' },
  ];
  const massFire = {
    groupId: 'group-adjust',
    adjustingContext: {
      side: 'RIGHT',
      firingUnitId: 'unit-right',
      firingPointId: 'fp-right',
      adjustingElement: '#2',
      gunNumber: 2,
    },
    members,
  };
  const orderFor = (member) => ({
    adjustingElement: member.side === 'RIGHT' ? '#2' : '',
    computationSnapshot: {
      controls: { firingPointId: member.firingPointId, selectedFiringUnitId: member.firingUnitId },
    },
    massFire,
  });
  const mission = missionFixture({
    fireOrder: orderFor(members[1]),
    firingPointSetups: members.map((member) => ({
      firingUnitId: member.firingUnitId,
      firingPointId: member.firingPointId,
      controls: { issuedFireOrder: orderFor(member) },
    })),
  });
  const commandFor = (member, gunNumber, status) => {
    const command = commandFixture(gunNumber, status);
    command.id = `command-${member.side}-${gunNumber}`;
    command.firingUnitId = member.firingUnitId;
    command.firingPointId = member.firingPointId;
    command.commandData.adjustingGunNumber = member.side === 'RIGHT' ? 2 : null;
    return command;
  };
  const action = buildMassFireGroupFireAction({
    mission,
    members,
    commands: [
      commandFor(members[0], 1, 'NOT_READY'),
      commandFor(members[1], 2, 'READY'),
    ],
  });
  assert.equal(action.phase, 'ADJUST');
  assert.equal(action.canFire, true);
  assert.equal(action.shotNumber, 1);
  assert.deepEqual(action.members.map((member) => member.participating), [false, true]);
  assert.equal(action.members[0].reason, 'รอคำสั่งยิงหาผล');
  assert.deepEqual(action.members[1].eligibleGunNumbers, [2]);
});

test('Mass Fire switches both units to a common shot when Fire for Effect is recorded', () => {
  const members = [
    { side: 'LEFT', firingUnitId: 'unit-left', firingPointId: 'fp-left' },
    { side: 'RIGHT', firingUnitId: 'unit-right', firingPointId: 'fp-right' },
  ];
  const massFire = {
    groupId: 'group-effect',
    adjustingContext: {
      firingUnitId: 'unit-right', firingPointId: 'fp-right', adjustingElement: '#2', gunNumber: 2,
    },
    members,
  };
  const orderFor = (member) => ({
    adjustingElement: member.side === 'RIGHT' ? '#2' : '',
    computationSnapshot: { controls: { firingPointId: member.firingPointId, selectedFiringUnitId: member.firingUnitId } },
    massFire,
  });
  const mission = missionFixture({
    fireOrder: orderFor(members[1]),
    firingPointSetups: members.map((member) => ({
      firingUnitId: member.firingUnitId,
      firingPointId: member.firingPointId,
      controls: { issuedFireOrder: orderFor(member) },
    })),
    rounds: members.map((member, index) => ({
      id: `effect-round-${index}`,
      firingUnitId: member.firingUnitId,
      firingPointId: member.firingPointId,
      corrections: { fireType: 'ยิงหาผล', massFireGroupId: 'group-effect', massFireActionId: 'effect-action' },
    })),
  });
  const commands = members.flatMap((member) => [1, 2].map((gunNumber) => {
    const command = commandFixture(gunNumber, 'READY');
    const roundId = `effect-round-${member.side === 'LEFT' ? 0 : 1}`;
    command.id = `command-${member.side}-${gunNumber}`;
    command.firingUnitId = member.firingUnitId;
    command.firingPointId = member.firingPointId;
    command.commandData.recordRows = [{
      roundId,
      shotNumber: 2,
      count: '①',
      recordFireType: 'ยิงหาผล',
    }];
    command.commandData.gunEvidenceRows = {
      [roundId]: {
        dispatchId: `dispatch-${member.side}`,
        sentAt: '2026-11-26T08:00:00.000Z',
        version: 1,
        record: { roundId, shotNumber: 2, shotSpan: { start: 2, end: 2, count: 1 } },
      },
    };
    command.commandData.shotStatuses = { 2: { status: 'READY' } };
    return command;
  }));
  const action = buildMassFireGroupFireAction({
    mission,
    members,
    commands,
    fireEvents: [{ firingUnitId: 'unit-right', firingPointId: 'fp-right', shotNumber: 1 }],
  });
  assert.equal(action.phase, 'EFFECT');
  assert.equal(action.shotNumber, 2);
  assert.equal(action.canFire, true);
  assert.deepEqual(action.members.map((member) => member.participating), [true, true]);
  assert.deepEqual(action.members.map((member) => member.eligibleGunNumbers), [[1, 2], [1, 2]]);
});

test('Mass Fire group FIRE rejects mismatched shot sequences and exact-pair EOM', () => {
  const members = [
    { side: 'LEFT', firingUnitId: 'unit-left', firingPointId: 'fp-left' },
    { side: 'RIGHT', firingUnitId: 'unit-right', firingPointId: 'fp-right' },
  ];
  const massFire = { groupId: 'group-1', members };
  const orderFor = (member) => ({
    computationSnapshot: { controls: { firingPointId: member.firingPointId, selectedFiringUnitId: member.firingUnitId } },
    massFire,
  });
  const mission = missionFixture({
    fireOrder: orderFor(members[0]),
    firingPointSetups: members.map((member) => ({
      firingUnitId: member.firingUnitId,
      firingPointId: member.firingPointId,
      controls: { issuedFireOrder: orderFor(member) },
    })),
  });
  const commands = members.map((member, index) => ({
    ...commandFixture(1, 'READY'),
    id: `command-${index}`,
    firingUnitId: member.firingUnitId,
    firingPointId: member.firingPointId,
  }));
  const mismatched = buildMassFireGroupFireAction({
    mission,
    members,
    commands,
    fireEvents: [{ firingUnitId: 'unit-left', firingPointId: 'fp-left', shotNumber: 1 }],
  });
  assert.equal(mismatched.canFire, false);
  assert.match(mismatched.reason, /นัด.*ไม่ตรง/);

  const withEom = buildMassFireGroupFireAction({
    mission: {
      ...mission,
      rounds: [{
        missionId: mission.id,
        firingUnitId: 'unit-right',
        firingPointId: 'fp-right',
        corrections: { fireType: 'จบภารกิจ' },
      }],
    },
    members,
    commands,
  });
  assert.equal(withEom.canFire, false);
  assert.match(withEom.reason, /จบภารกิจ/);
});

test('one fire event unlocks one separate Observer observation', () => {
  const event = {
    id: 'fire-1',
    firingUnitId: 'unit-1',
    firingPointId: 'fp-1',
    shotNumber: 1,
    firedAt: new Date('2026-11-16T08:00:00.000Z'),
    firingUnit: { shortName: 'ร้อย.471' },
    firingPoint: { name: 'FP ALPHA' },
  };
  const unlocked = buildObserverFireSignal(missionFixture({ fireEvents: [event] }));
  assert.equal(unlocked.canSubmitObservation, true);
  assert.equal(unlocked.canSubmitCorrection, false);
  assert.equal(unlocked.requiredShotNumber, 1);
  assert.deepEqual(unlocked.firedShotNumbers, [1]);
  assert.deepEqual(unlocked.pendingObservationShots, [1]);

  const relocked = buildObserverFireSignal(missionFixture({
    rounds: [{
      firingUnitId: 'unit-1',
      firingPointId: 'fp-1',
      corrections: { recordKind: 'observation', observedShotNumber: 1, roundLabel: '1' },
      ammo: { count: 0, roundLabel: '1' },
    }],
    fireEvents: [event],
  }));
  assert.equal(relocked.canSubmitObservation, false);
  assert.equal(relocked.canSubmitCorrection, true);
  assert.equal(relocked.requiredShotNumber, 2);
  assert.deepEqual(relocked.firedShotNumbers, [1]);
  assert.deepEqual(relocked.pendingObservationShots, []);
  assert.equal(relocked.waitingReason, '');
});

test('direct Fire For Effect unlocks Observer observation and waits for the full initial group', () => {
  const fireOrder = {
    ...missionFixture().fireOrder,
    methodOfFireEffect: '3',
  };
  const fireEvents = [{
    id: 'ffe-fire-1',
    firingUnitId: 'unit-1',
    firingPointId: 'fp-1',
    shotNumber: 1,
  }];
  const first = buildObserverFireSignal(missionFixture({
    cff: { warningOrder: 'FIRE FOR EFFECT' },
    fireOrder,
    fireEvents,
  }));
  assert.equal(first.canSubmitObservation, true);
  assert.equal(first.canSubmitCorrection, false);
  assert.deepEqual(first.activeGroup, { start: 1, end: 3, count: 3 });

  const afterFirstObservation = buildObserverFireSignal(missionFixture({
    cff: { warningOrder: 'FIRE FOR EFFECT' },
    fireOrder,
    rounds: [{
      firingUnitId: 'unit-1',
      firingPointId: 'fp-1',
      corrections: { recordKind: 'observation', observedShotNumber: 1, roundLabel: '1' },
      ammo: { count: 0, roundLabel: '1' },
    }],
    fireEvents,
  }));
  assert.equal(afterFirstObservation.canSubmitObservation, false);
  assert.equal(afterFirstObservation.canSubmitCorrection, false);
  assert.equal(afterFirstObservation.requiredShotNumber, 2);
  assert.match(afterFirstObservation.waitingReason, /SHOT 2/);
});

test('direct Fire For Effect exposes the next action only after every ordered shot is observed', () => {
  const fireOrder = {
    ...missionFixture().fireOrder,
    methodOfFireEffect: '3',
  };
  const rounds = [1, 2, 3].map((shotNumber) => ({
    firingUnitId: 'unit-1',
    firingPointId: 'fp-1',
    corrections: { recordKind: 'observation', observedShotNumber: shotNumber, roundLabel: String(shotNumber) },
    ammo: { count: 0, roundLabel: String(shotNumber) },
  }));
  const fireEvents = [1, 2, 3].map((shotNumber) => ({
    firingUnitId: 'unit-1',
    firingPointId: 'fp-1',
    shotNumber,
  }));
  const signal = buildObserverFireSignal(missionFixture({
    cff: { warningOrder: 'FIRE FOR EFFECT' },
    fireOrder,
    rounds,
    fireEvents,
  }));

  assert.equal(signal.canSubmitObservation, false);
  assert.equal(signal.canSubmitCorrection, true);
  assert.equal(signal.requiredShotNumber, 4);
  assert.deepEqual(signal.activeGroup, null);
});

test('non-record fire exposes EOM after FIRE without requiring an observation', () => {
  const signal = buildObserverFireSignal(missionFixture({
    cff: { warningOrder: 'SUPPRESSION' },
    fireEvents: [{
      firingUnitId: 'unit-1',
      firingPointId: 'fp-1',
      shotNumber: 1,
    }],
  }));

  assert.equal(signal.canSubmitObservation, false);
  assert.equal(signal.canSubmitCorrection, false);
  assert.equal(signal.canSubmitEndOfMission, true);
  assert.deepEqual(signal.pendingObservationShots, []);
  assert.equal(signal.waitingReason, '');
});

test('Observer exposes every FIRE-confirmed shot for manual historical observation', () => {
  const signal = buildObserverFireSignal(missionFixture({
    rounds: [{
      firingUnitId: 'unit-1',
      firingPointId: 'fp-1',
      corrections: { recordKind: 'observation', observedShotNumber: 5, roundLabel: '5' },
      ammo: { count: 0, roundLabel: '5' },
    }],
    fireEvents: [
      { firingUnitId: 'unit-1', firingPointId: 'fp-1', shotNumber: 7 },
      { firingUnitId: 'unit-1', firingPointId: 'fp-1', shotNumber: 4 },
      { firingUnitId: 'unit-1', firingPointId: 'fp-1', shotNumber: 6 },
      { firingUnitId: 'unit-1', firingPointId: 'fp-1', shotNumber: 5 },
      { firingUnitId: 'unit-1', firingPointId: 'fp-other', shotNumber: 8 },
    ],
  }));

  assert.deepEqual(signal.firedShotNumbers, [4, 5, 6, 7]);
  assert.deepEqual(signal.pendingObservationShots, [4, 6, 7]);
  assert.equal(signal.requiredShotNumber, 4);
});

test('Observer records each shot but cannot issue a new correction mid-group', () => {
  const rounds = [
    {
      id: 'group-2-4',
      roundSeq: 1,
      firingUnitId: 'unit-1',
      firingPointId: 'fp-1',
      corrections: { recordKind: 'correction', shotSpan: { start: 2, end: 4, count: 3 }, roundLabel: '2 - 3 - 4' },
      ammo: { count: 3, roundLabel: '2 - 3 - 4' },
    },
    {
      id: 'obs-1',
      roundSeq: 2,
      firingUnitId: 'unit-1',
      firingPointId: 'fp-1',
      corrections: { recordKind: 'observation', observedShotNumber: 1, roundLabel: '1' },
      ammo: { count: 0, roundLabel: '1' },
    },
  ];
  const signal = buildObserverFireSignal(missionFixture({
    rounds,
    fireEvents: [
      { firingUnitId: 'unit-1', firingPointId: 'fp-1', shotNumber: 1 },
      { firingUnitId: 'unit-1', firingPointId: 'fp-1', shotNumber: 2 },
    ],
  }));
  assert.equal(signal.requiredShotNumber, 2);
  assert.equal(signal.canSubmitObservation, true);
  assert.equal(signal.canSubmitCorrection, false);
  assert.deepEqual(signal.activeGroup, { start: 2, end: 4, count: 3 });
});

test('a different Unit or FP keeps its own shot sequence', () => {
  const signal = buildObserverFireSignal(missionFixture({
    rounds: [
      { firingUnitId: 'unit-1', firingPointId: 'fp-other', corrections: { recordKind: 'correction' } },
      { firingUnitId: 'unit-other', firingPointId: 'fp-1', corrections: { recordKind: 'correction' } },
    ],
    fireEvents: [],
  }));
  assert.equal(signal.requiredShotNumber, 1);
  assert.equal(signal.canSubmitCorrection, false);
  assert.match(signal.waitingReason, /SHOT 1/);
});

test('a stale FIRE event cannot unlock Observer after the Fire Order is removed', () => {
  const signal = buildObserverFireSignal(missionFixture({
    fireOrder: null,
    fireEvents: [{
      firingUnitId: 'unit-1', firingPointId: 'fp-1', shotNumber: 1,
      firedAt: new Date('2026-11-16T08:00:00.000Z'),
    }],
  }));
  assert.equal(signal.canSubmitCorrection, false);
  assert.equal(signal.latestConfirmedShot, 0);
  assert.equal(signal.waitingReason, 'WAITING FIRE ORDER');
});
