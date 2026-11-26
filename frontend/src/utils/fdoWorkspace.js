export function normalizeFdcWorkspacePayload(payload = {}) {
  return {
    sourceMode: String(payload.sourceMode || '').toUpperCase(),
    sourceSide: payload.sourceSide ? String(payload.sourceSide).toUpperCase() : null,
    state: {
      unitId: payload.state?.unitId || null,
      firingPointId: payload.state?.firingPointId || null,
      missionId: payload.state?.missionId || null,
      targetPositionId: payload.state?.targetPositionId || null,
      listMode: payload.state?.listMode === 'target' ? 'target' : 'cff',
    },
  };
}

export function shouldApplyFdcWorkspaceUpdate(current, incoming) {
  if (!incoming?.userId) return false;
  if (!current) return true;
  return Number(incoming.revision || 0) > Number(current.revision || 0);
}

export function getFireStationMatchedUserId(station) {
  const ownerIds = getFireStationOwnerIds(station);
  return ownerIds.length === 1 ? ownerIds[0] : '';
}

export function getFireStationOwners(station) {
  if (Array.isArray(station?.owners)) return station.owners.filter(Boolean);
  return station?.matchedUser ? [station.matchedUser] : [];
}

export function getFireStationOwnerIds(station) {
  const explicit = Array.isArray(station?.ownerUserIds)
    ? station.ownerUserIds
    : getFireStationOwners(station).map((owner) => owner?.id);
  const ids = [...new Set(explicit.map((id) => String(id || '').trim()).filter(Boolean))];
  if (ids.length) return ids;
  const legacyId = String(station?.matchedUserId || station?.matchedUser?.id || '').trim();
  return legacyId ? [legacyId] : [];
}

// Compatibility aliases for imports outside the workspace hook during rollout.
export const normalizeFdoWorkspacePayload = normalizeFdcWorkspacePayload;
export const shouldApplyFdoWorkspaceUpdate = shouldApplyFdcWorkspaceUpdate;
export const getFireStationOwnerId = getFireStationMatchedUserId;

export function resolveMirroredWorkspaceContext(workspace, scenario, missions = []) {
  const state = workspace?.state || {};
  const unit = (scenario?.firingUnits || []).find((item) => String(item.id) === String(state.unitId || ''));
  const point = (scenario?.firingPoints || []).find((item) => String(item.id) === String(state.firingPointId || ''));
  const mission = (missions || []).find((item) => String(item.id) === String(state.missionId || ''));
  const target = (scenario?.positions || []).find((item) => (
    String(item.id) === String(state.targetPositionId || '')
    && ['TARGET', 'TGT'].includes(String(item.type || '').toUpperCase())
  ));
  return {
    unitId: unit?.id || '',
    firingPointId: unit && point ? point.id : '',
    missionId: mission?.id || '',
    targetPositionId: mission ? '' : target?.id || '',
    listMode: state.listMode === 'target' ? 'target' : 'cff',
  };
}
