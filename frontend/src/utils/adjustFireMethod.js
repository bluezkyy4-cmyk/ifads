export const ADJUST_FIRE_METHOD_PRECISION = 'precision-registration';
export const ADJUST_FIRE_METHOD_M17 = 'm17-adjust-fire';
export const ADJUST_FIRE_METHOD_TPQ36 = 'an-tpq-36';
export const ADJUST_FIRE_METHOD_NONE = 'none';

export const ADJUST_FIRE_METHOD_VALUES = [
  ADJUST_FIRE_METHOD_PRECISION,
  ADJUST_FIRE_METHOD_M17,
  ADJUST_FIRE_METHOD_TPQ36,
  ADJUST_FIRE_METHOD_NONE,
];

export const OBSERVER_ADJUST_FIRE_METHOD_OPTIONS = [
  { value: '', label: 'เลือกวิธีปรับการยิง', disabled: true },
  { value: ADJUST_FIRE_METHOD_NONE, label: 'ปรับการยิงปกติ' },
  { value: ADJUST_FIRE_METHOD_PRECISION, label: 'ยิงหาหลักฐานประณีต' },
  { value: ADJUST_FIRE_METHOD_M17, label: 'ปรับการยิง M17' },
  { value: ADJUST_FIRE_METHOD_TPQ36, label: 'ปรับการยิงด้วย AN/TPQ - 36' },
];

function compactMethodText(value) {
  return String(value || '').trim().toLowerCase().replace(/[\s_/]+/g, '-').replace(/-+/g, '-');
}

function squashedMethodText(value) {
  return String(value || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '');
}

export function normalizeAdjustFireMethod(value, isPrecision = false) {
  if (isPrecision) return ADJUST_FIRE_METHOD_PRECISION;
  const text = String(value || '').trim();
  if (!text) return '';

  const compact = compactMethodText(text);
  const squashed = squashedMethodText(text);

  if (compact === ADJUST_FIRE_METHOD_PRECISION || squashed === 'precisionregistration') {
    return ADJUST_FIRE_METHOD_PRECISION;
  }
  if (compact === ADJUST_FIRE_METHOD_M17 || squashed === 'm17adjustfire') {
    return ADJUST_FIRE_METHOD_M17;
  }
  if (
    compact === ADJUST_FIRE_METHOD_TPQ36
    || squashed === 'antpq36'
    || squashed === 'antpq'
    || squashed === 'tpq36'
  ) {
    return ADJUST_FIRE_METHOD_TPQ36;
  }
  if (compact === ADJUST_FIRE_METHOD_NONE || squashed === 'none' || text === '-') {
    return ADJUST_FIRE_METHOD_NONE;
  }
  return '';
}

export function formatObserverAdjustFireMethod(value) {
  const normalized = normalizeAdjustFireMethod(value);
  if (!normalized) return 'เลือกวิธีปรับการยิง';
  return OBSERVER_ADJUST_FIRE_METHOD_OPTIONS.find((option) => option.value === normalized)?.label || 'เลือกวิธีปรับการยิง';
}

function firstResolvedMethod(values = []) {
  for (const value of values) {
    const method = normalizeAdjustFireMethod(value);
    if (method) return method;
  }
  return '';
}

function addFireOrderCandidates(candidates, fireOrder) {
  if (!fireOrder) return;
  candidates.push(
    fireOrder?.computationSnapshot?.controls?.adjustFireMethod,
    fireOrder?.computationSetup?.adjustFireMethod,
    fireOrder?.controls?.adjustFireMethod,
  );
}

function addSetupCandidates(candidates, setup) {
  if (!setup) return;
  addFireOrderCandidates(candidates, setup?.controls?.issuedFireOrder);
  candidates.push(
    setup?.computedData?.config?.adjustFireMethod,
    setup?.computationSnapshot?.controls?.adjustFireMethod,
    setup?.controls?.adjustFireMethod,
  );
}

function isAdjustFireMission(mission) {
  const warning = String(mission?.cff?.warningOrder || mission?.warningOrder || '').trim().toUpperCase();
  return warning === 'ADJUST FIRE' || warning.includes('ADJUST');
}

function missionTextIndicatesTpq36(mission) {
  const text = [
    mission?.targetNumber,
    mission?.cff?.targetNumber,
    mission?.cff?.targetDescription,
    mission?.cff?.remarks,
    mission?.fireOrder?.targetDescription,
    mission?.fireOrder?.remarks,
  ].filter((value) => value != null && value !== '').join(' ');
  const squashed = squashedMethodText(text);
  return squashed.includes('antpq') || squashed.includes('tpq36');
}

export function resolveAdjustFireMethodForMission(mission, options = {}) {
  const {
    activePairFireOrder = null,
    activePairSetup = null,
    restoredSetup = null,
    activeMissionSetups = null,
    isPrecisionRegistration = false,
  } = options || {};

  if (isPrecisionRegistration) return ADJUST_FIRE_METHOD_PRECISION;

  const candidates = [];
  addFireOrderCandidates(candidates, activePairFireOrder);
  addSetupCandidates(candidates, activePairSetup);
  if (restoredSetup && restoredSetup !== activePairSetup) {
    addSetupCandidates(candidates, restoredSetup);
  }
  const setupList = Array.isArray(activeMissionSetups)
    ? activeMissionSetups
    : Array.isArray(mission?.firingPointSetups)
      ? mission.firingPointSetups
      : [];
  setupList.forEach((setup) => addSetupCandidates(candidates, setup));
  addFireOrderCandidates(candidates, mission?.fireOrder);
  candidates.push(
    mission?.computedData?.config?.adjustFireMethod,
    mission?.cff?.adjustFireMethod,
  );

  const resolved = firstResolvedMethod(candidates);
  if (resolved) return resolved;

  if (isAdjustFireMission(mission) && missionTextIndicatesTpq36(mission)) {
    return ADJUST_FIRE_METHOD_TPQ36;
  }
  return '';
}
