import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSpecialCorrectionFireDataSnapshot,
  computeDirectSpecialCorrectionDeflection,
  issuedSpecialCorrectionEnabled,
} from './specialCorrectionFireData.js';

test('treats an issued Special Correction snapshot as ON even when live UI state has reset', () => {
  assert.equal(issuedSpecialCorrectionEnabled({
    computationSnapshot: {
      controls: { specialCorrectionEnabled: true },
      specialCorrectionFireData: { batchId: 'batch-472', rows: [{ gun: 1 }] },
    },
  }), true);
  assert.equal(issuedSpecialCorrectionEnabled({ computationSnapshot: { controls: {} } }), false);
});

test('applies Table F drift to NO CORR direct fire data and adds DK for REG CORR', () => {
  assert.deepEqual(computeDirectSpecialCorrectionDeflection({
    chartDeflection: 4602,
    drift: 6.86,
  }), {
    driftRaw: 6.9,
    drift: 7,
    registrationDkRaw: 0,
    registrationDk: 0,
    totalDeflectionCorrection: 7,
    deflection: 4609,
  });
  assert.deepEqual(computeDirectSpecialCorrectionDeflection({
    chartDeflection: 4602,
    drift: 6.9,
    registrationDk: -2.5,
  }), {
    driftRaw: 6.9,
    drift: 7,
    registrationDkRaw: -2.5,
    registrationDk: -2,
    totalDeflectionCorrection: 5,
    deflection: 4607,
  });
  assert.equal(computeDirectSpecialCorrectionDeflection({
    chartDeflection: 4602,
    drift: 6.85,
  }).totalDeflectionCorrection, 7);
  assert.equal(computeDirectSpecialCorrectionDeflection({
    chartDeflection: 4625,
    drift: 8.5,
  }).deflection, 4633);
});

test('freezes complete per-gun Special Correction evidence without losing compact fire data', () => {
  const snapshot = buildSpecialCorrectionFireDataSnapshot({
    summary: {
      id: 'batch-472',
      dualPairId: 'pair-1',
      missionId: 'mission-63',
      firingUnitId: 'unit-472',
      firingPointId: 'fp-472',
      specialMode: 'linear',
      sourceMode: 'met',
      sourceKey: 'subs:conc-1:met-2',
      geometryKey: 'geometry-1',
      firingConditions: { charge: '6', shell: 'HE', fuze: 'QUICK' },
      linearInputs: { targetLength: 400, lethalRadius: 30 },
      correctionPolicy: { sourceMode: 'met', metSubtype: 'subsequent' },
      subsMetCorrSource: { concurrentRecordId: 'conc-1', metMessageId: 'met-2' },
      rows: [{
        gun: 1,
        isPrimaryGun: true,
        currentFrame: { range: 10, lateral: -2 },
        aimpointFrame: { range: 40, lateral: 6 },
        result: {
          gunPosition: { range: 10, lateral: -2 },
          adjust: { range: 30, lateral: 8 },
          finalData: {
            range: 5030,
            chartDeflection: 489,
            totalDeflectionCorrection: 7,
            deflection: 496,
            site: 12.5,
            elevation: 480,
            qe: 493,
          },
          totalCorrections: { totDfCorr: { value: 7 }, totRangeCorr: { value: 20 } },
          worksheetCells: { 148: '#1', 156: 496 },
          firingSheetId: 'sheet-gun-1',
          metadata: { specialCorrection: { sourceGun: 1, gunMvv: 2.1 } },
        },
      }],
    },
    appliedCorrection: { appliedAt: '2026-11-29T00:00:00.000Z' },
    activeMission: { id: 'mission-63', cff: { projectile: 'HE', fuze: 'QUICK' } },
    firingUnit: { id: 'unit-472', sop: { primaryGun: 1 } },
    computationSnapshot: { controls: { firingPointId: 'fp-472' } },
  });

  assert.equal(snapshot.schemaVersion, 2);
  assert.equal(snapshot.dualPairId, 'pair-1');
  assert.equal(snapshot.rows[0].deflection, 496);
  assert.equal(snapshot.rows[0].totalDfCorrection, 7);
  assert.deepEqual(snapshot.rows[0].gunPosition, { range: 10, lateral: -2 });
  assert.deepEqual(snapshot.rows[0].adjust, { range: 30, lateral: 8 });
  assert.deepEqual(snapshot.rows[0].worksheetCells, { 148: '#1', 156: 496 });
  assert.equal(snapshot.rows[0].firingSheetId, 'sheet-gun-1');
  assert.equal(snapshot.rows[0].metadata.specialCorrection.gunMvv, 2.1);
  assert.equal(snapshot.sourceEvidence.subsequentMet.concurrentRecordId, 'conc-1');
});
