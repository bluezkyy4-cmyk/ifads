import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGunlineAmmoExpenditure,
  clearGunlineUnreadEvidence,
  findNewGunlineEvidence,
  getGunlineRecordAmmo,
  getGunlineRecordTimeSetting,
  isGunlineTimeFuze,
  latestGunlineRecord,
  reconcileGunlineUnreadEvidence,
} from './gunlineRecordUpdates.js';

function command(id, shotNumbers = [], overrides = {}) {
  return {
    id,
    missionId: `mission-${id}`,
    targetNumber: `TGT-${id}`,
    commandData: {
      recordRows: shotNumbers.map((shotNumber) => ({ shotNumber, df: 3000 + shotNumber, qe: 400 + shotNumber })),
    },
    ...overrides,
  };
}

test('returns the highest valid Gunline record', () => {
  const latest = latestGunlineRecord(command('a', [2, 4, 3]));
  assert.equal(latest.shotNumber, 4);
});

test('recognizes every supported Gunline time-fuze label', () => {
  ['TI', 'TIME', 'MTSQ', 'ช.เวลา'].forEach((fuze) => {
    assert.equal(isGunlineTimeFuze(command('a', [], { commandData: { fuze } })), true);
  });
});

test('uses the displayed worksheet fuze and rejects quick-fuze labels', () => {
  assert.equal(isGunlineTimeFuze(command('a', [], {
    commandData: { fuze: 'TIME', worksheetDetails: { fuze: 'ช.ไว' } },
  })), false);
  ['Q', 'QUICK', 'ช.ไว', '', null].forEach((fuze) => {
    assert.equal(isGunlineTimeFuze(command('a', [], { commandData: { fuze } })), false);
  });
});

test('uses the selected record fuze before the issued command fuze', () => {
  const quickCommand = command('a', [], { commandData: { fuze: 'QUICK', worksheetDetails: { fuze: 'ช.ไว' } } });
  const timeCommand = command('b', [], { commandData: { fuze: 'TIME', worksheetDetails: { fuze: 'ช.เวลา' } } });
  assert.equal(isGunlineTimeFuze(quickCommand, { fuze: 'TIME' }), true);
  assert.equal(isGunlineTimeFuze(timeCommand, { fuze: 'Q' }), false);
  assert.equal(isGunlineTimeFuze(quickCommand, { ammoType: 'รบ./ช.เวลา' }), true);
});

test('extracts shot ammunition from explicit fields with legacy ammo label fallback', () => {
  assert.deepEqual(getGunlineRecordAmmo({
    count: '①',
    shell: 'HE',
    fuze: 'TIME',
    fuzeSetting: '17.8',
    ammoType: 'รบ./ช.ไว',
  }), { count: '①', shell: 'HE', fuze: 'TIME', fuzeSetting: '17.8' });
  assert.deepEqual(getGunlineRecordAmmo({ ammoType: 'รบ./ช.เวลา' }), {
    count: undefined,
    shell: 'รบ.',
    fuze: 'ช.เวลา',
    fuzeSetting: undefined,
  });
});

test('shows a record time setting only for the matching time-fuze shot', () => {
  const issued = command('a', [], { commandData: { fuze: 'ช.ไว' } });
  assert.equal(getGunlineRecordTimeSetting(issued, { fuze: 'ช.เวลา', fuzeSetting: '18.6' }), '18.6');
  assert.equal(getGunlineRecordTimeSetting(issued, { fuze: 'ช.เวลา' }), '-');
  assert.equal(getGunlineRecordTimeSetting(issued, { fuze: 'ช.ไว', fuzeSetting: '18.6' }), null);
});

test('counts confirmed FIRE by normalized Shell and Fuze without mixing ammo types', () => {
  const result = buildGunlineAmmoExpenditure(command('ammo', [], {
    commandData: {
      recordRows: [
        { shotNumber: 1, count: '①', shell: 'HE', fuze: 'Q' },
        { shotNumber: 2, shotSpan: { start: 2, end: 3, count: 2 }, count: '②', shell: 'รบ.', fuze: 'QUICK' },
        { shotNumber: 4, count: '①', shell: 'HE', fuze: 'TIME', fuzeSetting: '18.6' },
        { shotNumber: 5, count: '①', shell: 'รบ.', fuze: 'ช.ไว' },
      ],
      shotStatuses: {
        1: { status: 'FIRED' },
        2: { status: 'FIRED' },
        3: { status: 'NOT_READY' },
        4: { status: 'FIRED' },
        5: { status: 'FIRED' },
      },
    },
  }));

  assert.deepEqual(result.rows.map((row) => ({
    lineNumber: row.lineNumber,
    shell: row.shell,
    fuze: row.fuze,
    firedCount: row.firedCount,
    cumulativeExpended: row.cumulativeExpended,
  })), [
    { lineNumber: 1, shell: 'รบ.', fuze: 'ช.ไว', firedCount: 1, cumulativeExpended: 1 },
    { lineNumber: 2, shell: 'รบ.', fuze: 'ช.ไว', firedCount: 1, cumulativeExpended: 2 },
    { lineNumber: 3, shell: 'รบ.', fuze: 'ช.เวลา', firedCount: 1, cumulativeExpended: 1 },
    { lineNumber: 4, shell: 'รบ.', fuze: 'ช.ไว', firedCount: 1, cumulativeExpended: 3 },
  ]);
  assert.deepEqual(result.totals.map(({ shell, fuze, expended }) => ({ shell, fuze, expended })), [
    { shell: 'รบ.', fuze: 'ช.ไว', expended: 3 },
    { shell: 'รบ.', fuze: 'ช.เวลา', expended: 1 },
  ]);
  assert.equal(result.incompleteFireHistory, false);
});

test('counts only explicit FIRE and flags incomplete per-shot history', () => {
  const result = buildGunlineAmmoExpenditure(command('partial', [], {
    commandData: {
      recordRows: [{
        shotNumber: 6,
        shotSpan: { start: 6, end: 7, count: 2 },
        count: '②',
        shell: 'HE',
        fuze: 'Q',
      }],
      shotStatuses: {
        6: { status: 'FIRED' },
      },
    },
  }));

  assert.equal(result.rows[0].firedCount, 1);
  assert.equal(result.rows[0].cumulativeExpended, 1);
  assert.equal(result.rows[0].fireHistoryComplete, false);
  assert.equal(result.incompleteFireHistory, true);
  assert.equal(result.unassignedFiredCount, 0);
});

test('treats a per-shot entry without a status as incomplete history', () => {
  const result = buildGunlineAmmoExpenditure(command('missing-status', [], {
    commandData: {
      recordRows: [{ shotNumber: 1, count: '①', shell: 'HE', fuze: 'Q' }],
      shotStatuses: { 1: { updatedAt: '2026-11-17T00:00:00.000Z' } },
    },
  }));

  assert.equal(result.rows[0].firedCount, 0);
  assert.equal(result.rows[0].fireHistoryComplete, false);
  assert.equal(result.incompleteFireHistory, true);
});

test('does not assign stale FIRE states to an EOM row without Shell and Fuze', () => {
  const result = buildGunlineAmmoExpenditure(command('eom-stale-fire', [], {
    commandData: {
      recordRows: [
        { shotNumber: 1, count: '①', shell: 'HE', fuze: 'Q' },
        { shotNumber: 2, count: null, shell: null, fuze: null, recordFireType: 'จภ.' },
      ],
      shotStatuses: {
        1: { status: 'FIRED' },
        2: { status: 'FIRED' },
        3: { status: 'FIRED' },
      },
    },
  }));

  assert.equal(result.rows[0].cumulativeExpended, 1);
  assert.equal(result.rows[1].ammoBearing, false);
  assert.equal(result.rows[1].cumulativeExpended, null);
  assert.deepEqual(result.totals.map(({ shell, fuze, expended }) => ({ shell, fuze, expended })), [
    { shell: 'รบ.', fuze: 'ช.ไว', expended: 1 },
  ]);
  assert.deepEqual(result.unassignedFiredShotNumbers, [2, 3]);
});

test('appends EOM as the next display line without expending ammunition', () => {
  const result = buildGunlineAmmoExpenditure(command('eom-display', [], {
    endOfMission: true,
    commandData: {
      recordRows: Array.from({ length: 8 }, (_, index) => ({
        shotNumber: index + 1,
        count: '①',
        shell: 'HE',
        fuze: index === 7 ? 'TIME' : 'Q',
      })),
      shotStatuses: Object.fromEntries(Array.from({ length: 8 }, (_, index) => [
        String(index + 1),
        { status: 'FIRED' },
      ])),
    },
  }));

  assert.equal(result.rows.length, 9);
  assert.equal(result.rows[8].lineNumber, 9);
  assert.equal(result.rows[8].record.recordFireType, 'จบภารกิจ');
  assert.equal(result.rows[8].ammoBearing, false);
  assert.equal(result.rows[8].cumulativeExpended, null);
  assert.equal(result.unassignedFiredCount, 0);
});

test('detects a new command after the initial baseline', () => {
  const updates = findNewGunlineEvidence([command('a', [1])], [command('b'), command('a', [1])]);
  assert.deepEqual(updates.map(({ commandId, shotNumber, isNewCommand }) => ({ commandId, shotNumber, isNewCommand })), [
    { commandId: 'b', shotNumber: 1, isNewCommand: true },
  ]);
});

test('detects only newly added shot numbers and chooses the latest one', () => {
  const updates = findNewGunlineEvidence([command('a', [1, 2])], [command('a', [1, 2, 3, 4])]);
  assert.equal(updates.length, 1);
  assert.equal(updates[0].commandId, 'a');
  assert.equal(updates[0].shotNumber, 4);
  assert.equal(updates[0].record.df, 3004);
  assert.equal(updates[0].isNewCommand, false);
});

test('ignores duplicate refreshes, edits, status changes, and deletions', () => {
  const previous = command('a', [1, 2], { status: 'READY' });
  const edited = command('a', [1, 2], {
    status: 'FIRED',
    commandData: {
      recordRows: [
        { shotNumber: 1, df: 3100, qe: 401 },
        { shotNumber: 2, df: 3200, qe: 402 },
      ],
    },
  });
  assert.deepEqual(findNewGunlineEvidence([previous], [edited]), []);
  assert.deepEqual(findNewGunlineEvidence([previous], [command('a', [1])]), []);
});

test('reports each command that receives new evidence in one snapshot', () => {
  const updates = findNewGunlineEvidence(
    [command('a', [1]), command('b', [1])],
    [command('a', [1, 2]), command('b', [1, 2, 3])],
  );
  assert.deepEqual(updates.map(({ commandId, shotNumber }) => ({ commandId, shotNumber })), [
    { commandId: 'a', shotNumber: 2 },
    { commandId: 'b', shotNumber: 3 },
  ]);
});

test('detects a resent evidence version for the same shot', () => {
  const previous = command('a', [], {
    commandData: { recordRows: [{ shotNumber: 2, dispatchVersion: 1, dispatchSignature: 'one', df: 3100 }] },
  });
  const next = command('a', [], {
    commandData: { recordRows: [{ shotNumber: 2, dispatchVersion: 2, dispatchSignature: 'two', df: 3200 }] },
  });
  const updates = findNewGunlineEvidence([previous], [next]);
  assert.equal(updates.length, 1);
  assert.equal(updates[0].shotNumber, 2);
  assert.equal(updates[0].isUpdated, true);
  assert.equal(updates[0].record.df, 3200);
});

test('deduplicates unread evidence per target and keeps the latest shot', () => {
  const commands = [
    command('a', [1], { firingPointId: 'fp-1' }),
    command('b', [1], { firingPointId: 'fp-1' }),
  ];
  const first = reconcileGunlineUnreadEvidence({}, [
    { commandId: 'b', missionId: 'mission-b', shotNumber: 2 },
  ], commands, 'a');
  const second = reconcileGunlineUnreadEvidence(first, [
    { commandId: 'b', missionId: 'mission-b', shotNumber: 3, isUpdated: true },
  ], commands, 'a');
  assert.deepEqual(Object.keys(second), ['b']);
  assert.deepEqual(second.b, {
    commandId: 'b',
    missionId: 'mission-b',
    firingPointId: 'fp-1',
    shotNumber: 3,
    isUpdated: true,
  });
});

test('does not create unread evidence for the active target and prunes removed targets', () => {
  const unread = {
    a: { commandId: 'a', shotNumber: 2 },
    b: { commandId: 'b', shotNumber: 3 },
  };
  const next = reconcileGunlineUnreadEvidence(unread, [
    { commandId: 'b', shotNumber: 4 },
  ], [command('a'), command('b')], 'b');
  assert.deepEqual(next, unread);
  const pruned = reconcileGunlineUnreadEvidence(next, [], [command('b')], 'b');
  assert.deepEqual(pruned, { b: unread.b });
});

test('clears unread evidence only for the target the user opens', () => {
  const unread = {
    a: { commandId: 'a', shotNumber: 2 },
    b: { commandId: 'b', shotNumber: 3 },
  };
  assert.deepEqual(clearGunlineUnreadEvidence(unread, 'b'), { a: unread.a });
  assert.equal(clearGunlineUnreadEvidence(unread, 'missing'), unread);
});
