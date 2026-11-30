const SIDE_FIELDS = [
  'unitId',
  'fireStationId',
  'ownerUserId',
  'firingPointId',
  'missionId',
  'targetPositionId',
  'primaryCharge',
];

export function normalizeDualWorkspaceSide(value = {}) {
  const normalized = Object.fromEntries(SIDE_FIELDS.map((field) => [
    field,
    String(value?.[field] || ''),
  ]));
  return {
    ...normalized,
    listMode: value?.listMode === 'target' ? 'target' : 'cff',
    workspaceMode: value?.workspaceMode === 'mirror' ? 'mirror' : 'control',
  };
}

export function normalizeDualFocusedSide(value) {
  return value === 'right' ? 'right' : 'left';
}

export function buildDualWorkspaceSnapshot(contexts = {}, focusedSide = 'left') {
  return {
    focusedSide: normalizeDualFocusedSide(focusedSide),
    left: normalizeDualWorkspaceSide(contexts.left),
    right: normalizeDualWorkspaceSide(contexts.right),
  };
}
