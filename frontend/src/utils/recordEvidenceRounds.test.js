import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildObserverRecordDisplayEntries,
  buildObserverFiredShotEntries,
  buildObserverRecordProjection,
  canCreateObserverCorrectionForShot,
  findLatestObserverObservationBeforeShot,
  findObserverObservationForCorrectionShot,
  findObserverObservationRound,
  buildSequentialRecordRoundEntries,
  formatRecordEvidenceShotLabel,
  getNextSequentialRecordRoundStart,
  getObserverObservationShotNumber,
  getRecordEvidenceShotNumbers,
  isEndOfMissionRecord,
  isNoFireRecord,
  normalizeRecordEvidenceDeflectionObservation,
  parseRecordEvidenceRoundNumbers,
} from './recordEvidenceRounds.js';

test('keeps no-fire evidence visible without advancing the next actual shot', () => {
  const projection = buildObserverRecordProjection([
    {
      id: 'round-2',
      roundSeq: 1,
      corrections: { recordKind: 'correction', roundLabel: '2', shotSpan: { start: 2, end: 2, count: 1 } },
      ammo: { count: 1, roundLabel: '2' },
    },
    {
      id: 'no-fire-3',
      roundSeq: 2,
      corrections: { recordKind: 'correction', noFire: true, sourceShotNumber: 3 },
      ammo: { count: 0 },
    },
  ]);

  assert.equal(projection.nextRoundStart, 3);
  assert.equal(projection.entries.length, 1);
  assert.equal(projection.noFireEntries.length, 1);
  assert.equal(projection.noFireEntries[0].correctionShot, 3);
  assert.equal(isNoFireRecord(projection.noFireEntries[0].round), true);
});

test('allows the next missing correction after its preceding shot fired', () => {
  assert.equal(canCreateObserverCorrectionForShot({
    correctionShot: 15,
    nextRoundStart: 15,
    observationFired: true,
  }), true);
});

test('keeps a non-sequential or mid-group correction locked', () => {
  assert.equal(canCreateObserverCorrectionForShot({
    correctionShot: 15,
    nextRoundStart: 16,
    observationFired: true,
  }), false);
  assert.equal(canCreateObserverCorrectionForShot({
    correctionShot: 15,
    nextRoundStart: 15,
    observationFired: true,
    groupObservationOnly: true,
  }), false);
});

test('maps FIRE-confirmed observations to the following correction rows', () => {
  const entries = [{
    round: { id: 'group-4-7' },
    start: 4,
    end: 7,
  }];

  const rows = buildObserverFiredShotEntries(entries, [7, 4, 6, 5, 7]);

  assert.deepEqual(rows.map((entry) => entry.label), ['4', '5', '6', '7', '8']);
  assert.deepEqual(rows.map((entry) => entry.observationShot), [3, 4, 5, 6, 7]);
  assert.deepEqual(rows.map((entry) => entry.correctionShot), [4, 5, 6, 7, 8]);
  assert.deepEqual(rows.map((entry) => entry.observationFired), [false, true, true, true, true]);
  assert.deepEqual(rows.map((entry) => entry.displayCount), [1, 1, 1, 1, 1]);
  assert.equal(rows.slice(0, 4).every((entry) => entry.round?.id === 'group-4-7'), true);
  assert.equal(rows[4].round, null);
});

test('unlocks the next correction row when a shot is FIRE-confirmed', () => {
  const [row] = buildObserverFiredShotEntries([], [8]);

  assert.equal(row.label, '9');
  assert.equal(row.round, null);
  assert.equal(row.observationShot, 8);
  assert.equal(row.correctionShot, 9);
  assert.equal(row.observationFired, true);
});

test('does not recreate a pending correction row after EOM', () => {
  const rows = buildObserverFiredShotEntries([{
    round: { id: 'correction-14' },
    start: 14,
    end: 14,
  }], [14], { includePendingCorrection: false });

  assert.deepEqual(rows.map((entry) => entry.correctionShot), [14]);
});

test('shows correction rows two through nine after FIRE shots one through eight', () => {
  const entries = Array.from({ length: 8 }, (_, index) => ({
    round: { id: `correction-${index + 2}` },
    start: index + 2,
    end: index + 2,
  }));
  const rows = buildObserverFiredShotEntries(entries, [1, 2, 3, 4, 5, 6, 7, 8]);

  assert.deepEqual(rows.map((entry) => entry.correctionShot), [2, 3, 4, 5, 6, 7, 8, 9]);
  assert.deepEqual(rows.map((entry) => entry.observationShot), [1, 2, 3, 4, 5, 6, 7, 8]);
});

test('finds an Observer observation by its actual shot number', () => {
  const rounds = [
    { id: 'correction-4', corrections: { recordKind: 'correction' }, ammo: { roundLabel: '4', count: 1 } },
    { id: 'observation-4', corrections: { recordKind: 'observation', observedShotNumber: 4 }, ammo: { roundLabel: '4', count: 0 } },
  ];

  assert.equal(getObserverObservationShotNumber(rounds[0]), null);
  assert.equal(getObserverObservationShotNumber(rounds[1]), 4);
  assert.equal(findObserverObservationRound(rounds, 4)?.id, 'observation-4');
});

test('pairs correction shot two with observation shot one', () => {
  const rounds = [
    {
      id: 'legacy-combined-2',
      corrections: { recordKind: 'combined', observedDeflection: 7 },
      ammo: { roundLabel: '2', count: 1 },
    },
  ];

  assert.equal(findObserverObservationForCorrectionShot(rounds, 2)?.id, 'legacy-combined-2');
  assert.equal(findObserverObservationForCorrectionShot(rounds, 3), null);
});

test('prefers a standalone preceding-shot observation over combined fallback', () => {
  const rounds = [
    {
      id: 'legacy-combined-2',
      corrections: { recordKind: 'combined', observedDeflection: 7 },
      ammo: { roundLabel: '2', count: 1 },
    },
    {
      id: 'observation-1',
      corrections: { recordKind: 'observation', observedShotNumber: 1, observedDeflection: 9 },
      ammo: { roundLabel: '1', count: 0 },
    },
  ];

  assert.equal(findObserverObservationForCorrectionShot(rounds, 2)?.id, 'observation-1');
});

test('finds only the latest saved observation before the current shot', () => {
  const rounds = [
    {
      id: 'observation-5',
      corrections: { recordKind: 'observation', observedShotNumber: 5, observedRange: 50 },
      ammo: { roundLabel: '5', count: 0 },
    },
    {
      id: 'legacy-combined-4',
      corrections: { recordKind: 'combined', observedDeflection: 4 },
      ammo: { roundLabel: '4', count: 1 },
    },
    {
      id: 'observation-2',
      corrections: { recordKind: 'observation', observedShotNumber: 2, observedRange: 20 },
      ammo: { roundLabel: '2', count: 0 },
    },
    {
      id: 'observation-7',
      corrections: { recordKind: 'observation', observedShotNumber: 7, observedRange: 70 },
      ammo: { roundLabel: '7', count: 0 },
    },
  ];

  assert.deepEqual(findLatestObserverObservationBeforeShot(rounds, 6), {
    round: rounds[0],
    shotNumber: 5,
  });
  assert.deepEqual(findLatestObserverObservationBeforeShot(rounds, 4), {
    round: rounds[1],
    shotNumber: 3,
  });
  assert.equal(findLatestObserverObservationBeforeShot(rounds, 1), null);
});

test('splits a grouped Observer command into one display row per actual shot', () => {
  const projection = buildObserverRecordProjection([
    {
      id: 'group-3-4',
      roundSeq: 1,
      corrections: { recordKind: 'correction', roundLabel: '3 - 4' },
      ammo: { roundLabel: '3 - 4', count: 2 },
    },
  ]);
  const rows = buildObserverRecordDisplayEntries(projection.entries);

  assert.deepEqual(rows.map((entry) => entry.label), ['3', '4']);
  assert.deepEqual(rows.map((entry) => entry.displayCount), [1, 1]);
  assert.deepEqual(rows.map((entry) => entry.round.id), ['group-3-4', 'group-3-4']);
  assert.deepEqual(rows.map((entry) => entry.sourceStart), [3, 3]);
  assert.deepEqual(rows.map((entry) => entry.correctionShot), [3, 4]);
  assert.deepEqual(rows.map((entry) => entry.observationShot), [2, 3]);
});

test('reads every explicit shot number from a saved round label', () => {
  assert.deepEqual(parseRecordEvidenceRoundNumbers('5 - 6 - 7'), [5, 6, 7]);
  assert.deepEqual(getRecordEvidenceShotNumbers({
    roundSeq: 5,
    ammo: { roundLabel: '5 - 6 - 7', count: 3 },
  }), [5, 6, 7]);
});

test('expands a start label with its saved shot count', () => {
  assert.deepEqual(getRecordEvidenceShotNumbers({
    roundSeq: 6,
    ammo: { roundLabel: '6', count: 2 },
  }), [6, 7]);
  assert.equal(formatRecordEvidenceShotLabel([6, 7]), 'นัด 6 - 7');
});

test('keeps observation-only records visible as one shot', () => {
  assert.deepEqual(getRecordEvidenceShotNumbers({
    roundSeq: 8,
    ammo: { roundLabel: '8', count: 0 },
  }), [8]);
});

test('treats a missing or dash deflection as selectable zero evidence', () => {
  assert.deepEqual(normalizeRecordEvidenceDeflectionObservation(null), { side: '', value: '0' });
  assert.deepEqual(normalizeRecordEvidenceDeflectionObservation({ side: '', value: '-' }), { side: '', value: '0' });
  assert.deepEqual(normalizeRecordEvidenceDeflectionObservation({ side: '', value: '—' }), { side: '', value: '0' });
  assert.deepEqual(
    normalizeRecordEvidenceDeflectionObservation({ side: 'ซ้าย', value: '30' }),
    { side: 'ซ้าย', value: '30' },
  );
});

test('moves an overlapping saved round after the preceding shot range', () => {
  const entries = buildSequentialRecordRoundEntries([
    { id: 'r4', roundSeq: 4, ammo: { roundLabel: '4', count: 1 } },
    { id: 'r5-6', roundSeq: 5, ammo: { roundLabel: '5 - 6', count: 2 } },
    { id: 'duplicate-r5', roundSeq: 6, ammo: { roundLabel: '5', count: 1 } },
  ]);

  assert.deepEqual(entries.map((entry) => entry.label), ['4', '5 - 6', '7']);
  assert.equal(entries[2].correctedOverlap, true);
  assert.equal(getNextSequentialRecordRoundStart(entries.map((entry) => entry.round)), 8);
});

test('keeps FDO observation-only rows out of the Observer correction sequence', () => {
  const rounds = [
    {
      id: 'combined-2',
      roundSeq: 1,
      corrections: { recordKind: 'combined', roundLabel: '2' },
      ammo: { roundLabel: '2', count: 1 },
    },
    {
      id: 'observation-1',
      roundSeq: 2,
      corrections: { recordKind: 'observation', roundLabel: '1', observedDeflection: 14 },
      ammo: { roundLabel: '1', count: 0 },
    },
    {
      id: 'correction-3',
      roundSeq: 3,
      corrections: { recordKind: 'correction', roundLabel: '3' },
      ammo: { roundLabel: '3', count: 1 },
    },
  ];

  const projection = buildObserverRecordProjection(rounds);

  assert.deepEqual(projection.entries.map((entry) => entry.label), ['2', '3']);
  assert.equal(projection.nextRoundStart, 4);
  assert.deepEqual(
    projection.evidenceRounds.map((round) => round.ammo.roundLabel),
    ['2', '1', '3'],
  );
  assert.equal(projection.evidenceRounds[1], rounds[1]);
});

test('treats a legacy round without recordKind as an Observer correction record', () => {
  const projection = buildObserverRecordProjection([
    { id: 'legacy-2', roundSeq: 1, corrections: {}, ammo: { roundLabel: '2', count: 1 } },
  ]);

  assert.deepEqual(projection.entries.map((entry) => entry.label), ['2']);
  assert.equal(projection.nextRoundStart, 3);
});

test('keeps EOM out of Observer shot count and next correction numbering', () => {
  const rounds = [
    { id: 'correction-14', roundSeq: 14, corrections: { recordKind: 'correction' }, ammo: { roundLabel: '14', count: 1 } },
    {
      id: 'eom',
      roundSeq: 15,
      corrections: {
        recordKind: 'correction',
        fireType: 'จบภารกิจ',
        recordEvidenceResult: { correctionDeflection: 'ซ้าย 10' },
      },
      ammo: { count: 0 },
    },
  ];

  const projection = buildObserverRecordProjection(rounds);

  assert.equal(isEndOfMissionRecord(rounds[1]), true);
  assert.deepEqual(projection.entries.map((entry) => entry.label), ['14']);
  assert.equal(projection.nextRoundStart, 15);
  assert.equal(projection.evidenceRounds.length, 2);
});
