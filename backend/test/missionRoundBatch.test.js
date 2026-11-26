const test = require('node:test');
const assert = require('node:assert/strict');
const { getNextCorrectionShotStart, splitMissionRoundDraft } = require('../src/services/missionRoundBatch');

test('starts the first correction after the complete initial Fire Order shot group', () => {
  assert.equal(getNextCorrectionShotStart([], { initialShotNumber: 3 }), 4);
});

test('keeps one multi-shot command as one MissionRound with a canonical shot span', () => {
  const drafts = splitMissionRoundDraft({
    corrections: { recordKind: 'correction', roundLabel: '6 - 7', correctionDeflection: 'ซ้าย 10' },
    ammo: { count: 2, roundLabel: '6 - 7', shell: 'รบ.', fuze: 'Q' },
    startShot: 6,
  });

  assert.equal(drafts.length, 1);
  assert.deepEqual(drafts[0].ammo, {
    count: 2,
    roundLabel: '6 - 7',
    shell: 'รบ.',
    fuze: 'Q',
  });
  assert.equal(drafts[0].corrections.roundLabel, '6 - 7');
  assert.deepEqual(drafts[0].corrections.shotSpan, { start: 6, end: 7, count: 2 });
});

test('expands the display label while keeping one grouped command', () => {
  const multi = splitMissionRoundDraft({
    corrections: { roundLabel: '11' },
    ammo: { count: 3, roundLabel: '11' },
    startShot: 11,
  });
  const single = splitMissionRoundDraft({ corrections: { roundLabel: '4' }, ammo: { count: 1, roundLabel: '4' } });

  assert.equal(multi.length, 1);
  assert.equal(multi[0].ammo.roundLabel, '11 - 12 - 13');
  assert.equal(multi[0].ammo.count, 3);
  assert.equal(single.length, 1);
  assert.equal(single[0].ammo.count, 1);
  assert.equal(single[0].ammo.roundLabel, '4');
});

test('keeps observation-only zero-count records unchanged', () => {
  const drafts = splitMissionRoundDraft({
    corrections: { recordKind: 'observation', roundLabel: '1' },
    ammo: { count: 0, roundLabel: '1' },
  });

  assert.equal(drafts.length, 1);
  assert.equal(drafts[0].ammo.count, 0);
  assert.equal(drafts[0].ammo.roundLabel, '1');
});

test('repeat fire keeps a new shot span but never persists the previous correction again', () => {
  const [draft] = splitMissionRoundDraft({
    corrections: {
      recordKind: 'correction',
      fireType: 'ยิงซ้ำ',
      correctionDeflection: 'ซ้าย 20',
      correctionRangeSide: 'ลด',
      correctionRange: 100,
      correctionBurst: 'สูงขึ้น 20',
      correctionBurstDirection: 'สูงขึ้น',
    },
    ammo: { count: 3, shell: 'รบ.', fuze: 'TIME' },
    startShot: 9,
  });

  assert.deepEqual(draft.corrections.shotSpan, { start: 9, end: 11, count: 3 });
  assert.equal(draft.corrections.correctionDeflection, null);
  assert.equal(draft.corrections.correctionRangeSide, null);
  assert.equal(draft.corrections.correctionRange, null);
  assert.equal(draft.corrections.correctionBurst, null);
  assert.equal(draft.corrections.correctionBurstDirection, null);
});
