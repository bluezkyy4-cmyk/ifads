export const REPEAT_FIRE_TYPE = 'ยิงซ้ำ';

const REPEAT_FIRE_COMPUTATION_FIELDS = [
  'newOtlDir', 'newChartRange', 'newAdjRange', 'newTableFRange',
  'newChtDf', 'newDrift', 'newEl', 'newQe', 'newDf',
  'newFsCorr', 'newFsToFire', 'hobCorr', 'totalSite',
  'adjSite', 'adjQe', 'isTimeRound',
];

export function withoutRepeatFireCorrections(corrections = {}) {
  if (String(corrections?.fireType || '').trim() !== REPEAT_FIRE_TYPE) return corrections;
  return {
    ...corrections,
    correctionDeflection: null,
    correctionRangeSide: null,
    correctionRange: null,
    correctionBurst: null,
    correctionBurstDirection: null,
  };
}

export function reusePreviousFireComputation(entry = {}, previous = null) {
  if (!previous) return null;
  const reused = { ...entry, reusedEvidenceRoundId: previous?.round?.id || null };
  REPEAT_FIRE_COMPUTATION_FIELDS.forEach((field) => {
    reused[field] = previous[field] ?? null;
  });
  return reused;
}
