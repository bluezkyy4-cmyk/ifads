export function resolveDualSelectedMissionIds(contexts, missions = null) {
  const availableMissionIds = Array.isArray(missions)
    ? new Set(missions.map((mission) => String(mission?.id || '')).filter(Boolean))
    : null;
  const selected = ['left', 'right']
    .map((side) => String(contexts?.[side]?.missionId || ''))
    .filter((missionId) => missionId && (!availableMissionIds || availableMissionIds.has(missionId)));

  return [...new Set(selected)];
}
