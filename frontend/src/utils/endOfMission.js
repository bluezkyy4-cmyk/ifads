import { scopeMissionRounds } from './missionRoundContext.js';

export const END_OF_MISSION_FIRE_TYPE = 'จบภารกิจ';
export const END_OF_MISSION_WORKSHEET_LABEL = 'จภ.';
export const RECORD_EVIDENCE_EOM_WORKSHEET_LABEL = 'บันทึกหลักฐานฯ/จภ.';

export function isEndOfMissionWorksheetLabel(value) {
  const label = String(value ?? '').trim();
  return label === END_OF_MISSION_WORKSHEET_LABEL
    || label === RECORD_EVIDENCE_EOM_WORKSHEET_LABEL;
}

export function isEndOfMissionRound(round = {}) {
  return String(round?.corrections?.fireType || '').trim() === END_OF_MISSION_FIRE_TYPE;
}

export function pairHasEndOfMission(rounds = [], context = {}) {
  return scopeMissionRounds(rounds, context).some(isEndOfMissionRound);
}

export function endOfMissionActionKey({ missionId, firingUnitId, firingPointId, massFireGroupId } = {}) {
  const mission = String(missionId || '').trim();
  const group = String(massFireGroupId || '').trim();
  const unit = String(firingUnitId || '').trim();
  const point = String(firingPointId || '').trim();
  if (mission && group) return `${mission}:group:${group}`;
  return mission && unit && point ? `${mission}:${unit}:${point}` : '';
}

function ownerIds(station = {}) {
  const explicit = Array.isArray(station?.ownerUserIds)
    ? station.ownerUserIds
    : Array.isArray(station?.owners)
      ? station.owners.map((owner) => owner?.id)
      : [];
  const ids = [...new Set(explicit.map((id) => String(id || '').trim()).filter(Boolean))];
  if (ids.length) return ids;
  const legacy = String(station?.matchedUserId || station?.matchedUser?.id || '').trim();
  return legacy ? [legacy] : [];
}

export function endOfMissionLifecycleForFireOrder(fireOrder = {}) {
  const massFire = fireOrder?.massFire && typeof fireOrder.massFire === 'object'
    ? fireOrder.massFire
    : null;
  const massFireGroupId = String(massFire?.groupId || '').trim();
  return {
    eomScope: massFireGroupId ? 'GROUP' : 'PAIR',
    massFireGroupId: massFireGroupId || null,
    higherFireStationId: String(massFire?.higherFireStationId || '').trim() || null,
  };
}

export function canCancelEndOfMission({
  user,
  fireOrder,
  fireStations = [],
  pairRoles = ['ADMIN', 'FDO', 'COMPUTER'],
} = {}) {
  const role = String(user?.role || '').toUpperCase();
  const lifecycle = endOfMissionLifecycleForFireOrder(fireOrder);
  if (lifecycle.eomScope === 'PAIR') return pairRoles.includes(role);
  if (role === 'ADMIN') return true;
  if (role !== 'FDO' || !lifecycle.higherFireStationId) return false;
  const higherStation = (Array.isArray(fireStations) ? fireStations : []).find((station) => (
    String(station?.id || '') === lifecycle.higherFireStationId
  ));
  return ownerIds(higherStation).includes(String(user?.id || ''));
}

export function buildRecordEvidenceEomWorksheetCells(baseCell) {
  const base = Number(baseCell);
  if (!Number.isInteger(base) || base < 1) return {};
  return {
    [base]: RECORD_EVIDENCE_EOM_WORKSHEET_LABEL,
    [base + 4]: RECORD_EVIDENCE_EOM_WORKSHEET_LABEL,
    [base + 14]: null,
    [base + 15]: null,
  };
}
