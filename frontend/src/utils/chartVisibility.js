export const EMPTY_CHART_VISIBILITY = Object.freeze({
  missionIds: [],
  positionIds: [],
  observerIds: [],
});

export function normalizeChartVisibility(value = {}) {
  const hidden = value?.hidden || value || {};
  return {
    missionIds: Array.isArray(hidden.missionIds) ? hidden.missionIds.map(String) : [],
    positionIds: Array.isArray(hidden.positionIds) ? hidden.positionIds.map(String) : [],
    observerIds: Array.isArray(hidden.observerIds) ? hidden.observerIds.map(String) : [],
  };
}

export function chartEntityKey(entityType, entityId) {
  const id = String(entityId || '');
  if (!id) return '';
  if (entityType === 'MISSION') return `tgt:${id}`;
  if (entityType === 'POSITION') return `pos:${id}`;
  if (entityType === 'OBSERVER') return `ob:${id}`;
  return '';
}

export function chartPreferenceFromEntity(entity) {
  const id = String(entity?.id || '');
  if (id.startsWith('tgt:') && entity?.type === 'TGT') {
    return { entityType: 'MISSION', entityId: id.replace(/^tgt:/, '') };
  }
  if (id.startsWith('pos:') && String(entity?.type || '').toUpperCase() === 'TARGET') {
    return { entityType: 'POSITION', entityId: id.replace(/^pos:/, '') };
  }
  if (id.startsWith('ob:') && entity?.type === 'OB') {
    return { entityType: 'OBSERVER', entityId: id.replace(/^ob:/, '') };
  }
  return null;
}

export function hiddenChartEntityIds(value = EMPTY_CHART_VISIBILITY) {
  const normalized = normalizeChartVisibility(value);
  return new Set([
    ...normalized.missionIds.map((id) => chartEntityKey('MISSION', id)),
    ...normalized.positionIds.map((id) => chartEntityKey('POSITION', id)),
    ...normalized.observerIds.map((id) => chartEntityKey('OBSERVER', id)),
  ]);
}

export function updateChartVisibility(value, entityType, entityId, hidden) {
  const normalized = normalizeChartVisibility(value);
  const field = entityType === 'MISSION'
    ? 'missionIds'
    : entityType === 'POSITION'
      ? 'positionIds'
      : entityType === 'OBSERVER'
        ? 'observerIds'
        : null;
  if (!field) return normalized;
  const id = String(entityId || '');
  const next = new Set(normalized[field]);
  if (hidden) next.add(id);
  else next.delete(id);
  return { ...normalized, [field]: [...next] };
}
