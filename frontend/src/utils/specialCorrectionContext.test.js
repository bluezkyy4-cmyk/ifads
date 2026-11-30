import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSpecialCorrectionContextQuery,
  resolveSelectedSpecialCorrectionContext,
} from './specialCorrectionContext.js';
import { getLatestSpecialCorrectionBatch } from '../components/SpecialCorrection/savedBatch.js';

const selectedPoint = {
  id: 'fp-472',
  easting: 8308,
  northing: 7154,
  altitude: 121,
  azimuthOfLay: 1600,
  deflection: 4400,
};
const selectedUnit = {
  id: 'unit-472',
  unitName: 'ร้อย.ป.472',
  gunCount: 6,
};
const legacyCffUnit = {
  id: 'unit-from-cff',
  unitName: 'legacy CFF unit',
};

test('Special Correction resolves the selected HUB/DUAL Unit instead of a legacy CFF Unit', () => {
  const context = resolveSelectedSpecialCorrectionContext({
    scenario: {
      firingUnits: [legacyCffUnit, selectedUnit],
      firingPoints: [selectedPoint],
    },
    firingUnitId: selectedUnit.id,
    firingPointId: selectedPoint.id,
  });

  assert.equal(context.ready, true);
  assert.equal(context.firingUnit.id, selectedUnit.id);
  assert.equal(context.firingUnit.easting, selectedPoint.easting);
  assert.equal(context.firingUnit.activeFiringPointId, selectedPoint.id);
});

test('Special Correction accepts a DUAL-selected shared FP independently of its administrative Unit', () => {
  const sharedPoint = { ...selectedPoint, firingUnitId: legacyCffUnit.id };
  const context = resolveSelectedSpecialCorrectionContext({
    scenario: {
      firingUnits: [selectedUnit],
      firingPoints: [sharedPoint],
    },
    firingUnitId: selectedUnit.id,
    firingPointId: sharedPoint.id,
  });

  assert.equal(context.ready, true);
  assert.equal(context.firingUnit.id, selectedUnit.id);
  assert.equal(context.firingPoint.id, sharedPoint.id);
});

test('Special Correction API query is emitted only for a complete Unit + FP pair', () => {
  const query = buildSpecialCorrectionContextQuery({
    firingUnitId: selectedUnit.id,
    firingPointId: selectedPoint.id,
  });
  const params = new URLSearchParams(query);

  assert.equal(params.get('firingUnitId'), selectedUnit.id);
  assert.equal(params.get('firingPointId'), selectedPoint.id);
  assert.equal(buildSpecialCorrectionContextQuery({ firingPointId: selectedPoint.id }), '');
  assert.equal(buildSpecialCorrectionContextQuery({ firingUnitId: selectedUnit.id }), '');
});

test('legacy Special Correction batches cannot restore across Unit + FP contexts', () => {
  const recordForSelectedContext = {
    id: 'record-selected',
    mode: 'special-subsequent',
    computeMeta: {
      specialCorrection: {
        missionId: 'mission-1',
        batchId: 'batch-selected',
        firingUnitId: selectedUnit.id,
        firingPointId: selectedPoint.id,
        savedAt: '2026-11-27T10:00:00.000Z',
      },
    },
  };
  const recordForOtherUnit = {
    id: 'record-other-unit',
    mode: 'special-subsequent',
    computeMeta: {
      specialCorrection: {
        missionId: 'mission-1',
        batchId: 'batch-other-unit',
        firingUnitId: legacyCffUnit.id,
        firingPointId: selectedPoint.id,
        savedAt: '2026-11-27T11:00:00.000Z',
      },
    },
  };

  const batch = getLatestSpecialCorrectionBatch(
    { id: 'mission-1' },
    [recordForSelectedContext, recordForOtherUnit],
    { firingUnitId: selectedUnit.id, firingPointId: selectedPoint.id },
  );

  assert.equal(batch.batchId, 'batch-selected');
  assert.equal(batch.firingUnitId, selectedUnit.id);
});
