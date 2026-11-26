function normalizedPart(value, fallback) {
  const text = String(value || '').trim();
  return text || fallback;
}

export function buildGunlineSimulationPreferenceKey({ userId, scenarioId, scope = 'hub' } = {}) {
  return [
    'fdc',
    'gunline-simulation',
    normalizedPart(userId, 'anonymous'),
    normalizedPart(scenarioId, 'no-scenario'),
    normalizedPart(scope, 'hub'),
  ].join(':');
}

export function readGunlineSimulationPreference(storage, key) {
  if (!storage || !key) return false;
  try {
    return storage.getItem(key) === '1';
  } catch {
    return false;
  }
}

export function writeGunlineSimulationPreference(storage, key, enabled) {
  if (!storage || !key) return;
  try {
    storage.setItem(key, enabled ? '1' : '0');
  } catch {
    // Storage may be unavailable in private/restricted browser contexts.
  }
}

export function gunlineRowAssignmentClass(row = {}) {
  if (row.requiredToFire) return 'is-required-to-fire';
  if (row.loadedOnly) return 'is-loaded-only';
  return 'is-unassigned';
}

export function getDualGunlineSimulationState({
  role,
  mirrorReadOnly = false,
  fireStationId,
  firingUnitId,
  firingPointId,
  missionId,
} = {}) {
  if (mirrorReadOnly) {
    return { enabled: false, reason: 'เปลี่ยนเป็น CONTROL เพื่อควบคุมปืน' };
  }
  if (!['ADMIN', 'FDO'].includes(String(role || '').toUpperCase())) {
    return { enabled: false, reason: 'เฉพาะ ADMIN หรือ FDO เท่านั้น' };
  }
  if (!String(fireStationId || '').trim()) {
    return { enabled: false, reason: 'เลือก ศอย. ก่อนควบคุมปืน' };
  }
  if (!String(firingUnitId || '').trim()) {
    return { enabled: false, reason: 'เลือกหน่วยยิงก่อนควบคุมปืน' };
  }
  if (!String(firingPointId || '').trim()) {
    return { enabled: false, reason: 'เลือกที่ตั้งยิงก่อนควบคุมปืน' };
  }
  if (!String(missionId || '').trim()) {
    return { enabled: false, reason: 'เลือก CFF/TGT ก่อนควบคุมปืน' };
  }
  return { enabled: true, reason: '' };
}
