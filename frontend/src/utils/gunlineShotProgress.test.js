import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatGunlineReadyActionDetail,
  formatGunlineShotProgressLabel,
  getGunlineFireActionDisplay,
  getGunlineShotProgress,
  parseGunlineRoundCount,
} from './gunlineShotProgress.js';

test('shows the FDC waiting message instead of shot progress while an action is disabled', () => {
  const progress = { groupStartShot: 5, groupEndShot: 6, groupShotCount: 2 };
  assert.equal(formatGunlineReadyActionDetail(false, progress, 5), 'รอคำสั่งจากศูนย์อำนวยการยิง');
  assert.equal(formatGunlineReadyActionDetail(true, progress, 5), 'นัดที่ 5 · เหลือ 2 นัด');
});

test('shows only FIRE while disabled and FIRED after firing', () => {
  const progress = { groupStartShot: 5, groupEndShot: 6, groupShotCount: 2 };
  assert.deepEqual(getGunlineFireActionDisplay({ progress, shotNumber: 5 }), {
    label: 'FIRE',
    detail: null,
  });
  assert.deepEqual(getGunlineFireActionDisplay({ fired: true, progress, shotNumber: 5 }), {
    label: 'FIRED',
    detail: null,
  });
  assert.deepEqual(getGunlineFireActionDisplay({ enabled: true, progress, shotNumber: 5 }), {
    label: 'FIRE',
    detail: 'นัดที่ 5 · เหลือ 2 นัด',
  });
});

test('parses decimal and circled ordered round counts', () => {
  assert.equal(parseGunlineRoundCount('3 นัด'), 3);
  assert.equal(parseGunlineRoundCount('③'), 3);
  assert.equal(parseGunlineRoundCount('㉑'), 21);
  assert.equal(parseGunlineRoundCount('㊿'), 50);
});

test('derives the next READY/FIRE cycle from persisted progress', () => {
  const progress = getGunlineShotProgress({
    status: 'NOT_READY',
    commandData: {
      shotStatuses: {
        2: { status: 'NOT_READY', requiredRounds: 3, completedRounds: 1 },
      },
    },
  }, 2, '③');
  assert.deepEqual(progress, {
    status: 'NOT_READY',
    requiredRounds: 3,
    completedRounds: 1,
    remainingRounds: 2,
    nextRound: 2,
    currentShotNumber: 2,
    groupStartShot: 2,
    groupEndShot: 4,
    groupShotCount: 3,
  });
});

test('uses one shared record while advancing actual shot numbers', () => {
  const command = {
    commandData: {
      recordRows: [{
        shotNumber: 2,
        shotSpan: { start: 2, end: 4, count: 3 },
        count: '③',
      }],
      shotStatuses: {
        2: { status: 'FIRED', groupStartShot: 2, groupEndShot: 4 },
        3: { status: 'NOT_READY', groupStartShot: 2, groupEndShot: 4 },
        4: { status: 'NOT_READY', groupStartShot: 2, groupEndShot: 4 },
      },
    },
  };
  const progress = getGunlineShotProgress(command, 2);
  assert.equal(progress.currentShotNumber, 3);
  assert.equal(progress.completedRounds, 1);
  assert.equal(progress.remainingRounds, 2);
  assert.equal(getGunlineShotProgress(command, 3).status, 'NOT_READY');
});

test('keeps legacy FIRED commands complete for the full ordered count', () => {
  const progress = getGunlineShotProgress({ status: 'FIRED', commandData: {} }, 1, '④');
  assert.equal(progress.completedRounds, 4);
  assert.equal(progress.remainingRounds, 0);
});

test('hides remaining count for a single-shot command', () => {
  assert.equal(formatGunlineShotProgressLabel({
    currentShotNumber: 5,
    groupStartShot: 5,
    groupEndShot: 5,
    groupShotCount: 1,
  }), 'นัดที่ 5');
});

test('shows actual shots remaining only for a multi-shot group', () => {
  const progress = { groupStartShot: 2, groupEndShot: 4, groupShotCount: 3 };
  assert.equal(formatGunlineShotProgressLabel(progress, 2), 'นัดที่ 2 · เหลือ 3 นัด');
  assert.equal(formatGunlineShotProgressLabel(progress, 3), 'นัดที่ 3 · เหลือ 2 นัด');
  assert.equal(formatGunlineShotProgressLabel(progress, 4), 'นัดที่ 4 · เหลือ 1 นัด');
});
