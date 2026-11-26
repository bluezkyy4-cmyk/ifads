function sameId(left, right) {
  return Boolean(left && right && String(left) === String(right));
}

export function getGunlineActiveFiringPointId(mapping) {
  const points = Array.isArray(mapping?.firingUnit?.firingPoints)
    ? mapping.firingUnit.firingPoints
    : [];
  const hasExplicitActiveId = Object.prototype.hasOwnProperty.call(
    mapping?.firingUnit || {},
    'activeFiringPointId',
  );
  const explicitActiveId = mapping?.firingUnit?.activeFiringPointId || null;
  const markedActiveId = points.find((point) => point?.active)?.id || null;
  const activeId = hasExplicitActiveId ? explicitActiveId : markedActiveId;
  if (!activeId) return null;
  return points.find((point) => sameId(point?.id, activeId))?.id || null;
}

export function isGunlineActivePointError(error) {
  const code = String(error?.response?.data?.code || '');
  return code === 'GUNLINE_ACTIVE_FP_REQUIRED' || code === 'GUNLINE_ACTIVE_FP_MISMATCH';
}
