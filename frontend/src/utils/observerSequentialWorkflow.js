import { normalizeObserverFuzePhase } from './observerTimeFuzePolicy.js';

const ADJUST_FIRE_ACTIONS = Object.freeze(['ปรับการยิง', 'ยิงซ้ำ', 'ยิงหาผล', 'จบภารกิจ']);
const FIRE_FOR_EFFECT_ACTIONS = Object.freeze(['ยิงซ้ำ', 'จบภารกิจ']);
const END_OF_MISSION_ONLY_ACTIONS = Object.freeze(['จบภารกิจ']);

export function getObserverNextActionOptions(recordMode = '') {
  if (recordMode === 'END_OF_MISSION_ONLY') return [...END_OF_MISSION_ONLY_ACTIONS];
  return recordMode === 'FIRE_FOR_EFFECT'
    ? [...FIRE_FOR_EFFECT_ACTIONS]
    : [...ADJUST_FIRE_ACTIONS];
}

export function isObserverRepeatFireAction(actionType = '') {
  return String(actionType).trim() === 'ยิงซ้ำ';
}

export function resolveObserverRepeatFireAmmo({
  previousRound = null,
  currentDraft = null,
  initialShell = '',
  initialFuze = '',
} = {}) {
  const previousAmmo = previousRound?.ammo && typeof previousRound.ammo === 'object'
    ? previousRound.ammo
    : {};
  const shell = previousAmmo.shell || currentDraft?.shell || initialShell || '';
  const rawFuze = previousAmmo.fuze || currentDraft?.fuze || initialFuze || '';
  const normalizedFuze = normalizeObserverFuzePhase(rawFuze);
  return {
    shell,
    fuze: normalizedFuze || rawFuze,
  };
}

export function getObserverSequentialStage(signal = null, missionStatus = '') {
  if (missionStatus === 'END_OF_MISSION') return { stage: 'ended', shotNumber: null };
  if (signal?.canSubmitObservation) {
    return { stage: 'observation', shotNumber: Number(signal.requiredShotNumber) || 1 };
  }
  if (signal?.canSubmitCorrection) {
    return { stage: 'action', shotNumber: Number(signal.requiredShotNumber) || null };
  }
  if (signal?.canSubmitEndOfMission) {
    return { stage: 'action', shotNumber: Number(signal.latestConfirmedShot) || null };
  }
  return { stage: 'waiting', shotNumber: Number(signal?.requiredShotNumber) || 1 };
}

export function getNextPendingGroupObservation(pendingShots = [], currentShot, groupEnd) {
  const current = Number(currentShot);
  const end = Number(groupEnd);
  if (!Number.isInteger(current) || !Number.isInteger(end) || current >= end) return null;
  return [...new Set((Array.isArray(pendingShots) ? pendingShots : [])
    .map(Number)
    .filter((shotNumber) => Number.isInteger(shotNumber) && shotNumber > current && shotNumber <= end))]
    .sort((left, right) => left - right)[0] || null;
}
