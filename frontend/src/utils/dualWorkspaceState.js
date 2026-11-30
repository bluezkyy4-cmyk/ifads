import {
  dualFireStationScope,
  firingUnitsForStationScope,
  includesFiringUnit,
} from './fdcFiringUnitScope.js';
import { getFireStationOwnerIds } from './fdoWorkspace.js';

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

export function validateDualWorkspaceSelections(selections = {}, scenario = {}, user = null) {
  const stations = dualFireStationScope(scenario, user);
  const points = Array.isArray(scenario?.firingPoints) ? scenario.firingPoints : [];
  const validateSide = (side) => {
    const selected = normalizeDualWorkspaceSide(selections?.[side]);
    const station = stations.find((item) => String(item?.id || '') === selected.fireStationId) || null;
    if (!station) return normalizeDualWorkspaceSide();

    const scopedUnits = firingUnitsForStationScope(scenario, station.id);
    const unit = scopedUnits.find((item) => String(item?.id || '') === selected.unitId) || null;
    const point = unit
      ? points.find((item) => String(item?.id || '') === selected.firingPointId) || null
      : null;
    const ownerUserIds = getFireStationOwnerIds(station);
    const ownerUserId = ownerUserIds.length === 1
      ? ownerUserIds[0]
      : ownerUserIds.includes(selected.ownerUserId) ? selected.ownerUserId : '';
    const workspaceMode = selected.workspaceMode === 'mirror' && ownerUserId
      ? 'mirror'
      : 'control';

    return {
      ...selected,
      fireStationId: String(station.id),
      ownerUserId,
      workspaceMode,
      unitId: unit?.id || '',
      firingPointId: point?.id || '',
      ...(!unit ? {
        missionId: '',
        targetPositionId: '',
        primaryCharge: '',
      } : !point ? {
        missionId: '',
        targetPositionId: '',
      } : {}),
    };
  };

  return {
    left: validateSide('left'),
    right: validateSide('right'),
  };
}
