function isObjectRecord(value) {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

export function setupHasIssuedFireOrder(setup = {}) {
  return isObjectRecord(setup?.controls?.issuedFireOrder);
}

export function isAwaitingFirstFireOrder(mission = {}) {
  if (!isObjectRecord(mission?.cff)) return false;
  if (String(mission?.status || '').trim().toUpperCase() !== 'PENDING') return false;
  if (String(mission?.targetNumber || '').trim()) return false;
  if (isObjectRecord(mission?.fireOrder)) return false;
  return !(mission?.firingPointSetups || []).some(setupHasIssuedFireOrder);
}

export function destinationFireStationId(mission = {}) {
  return String(
    mission?.destinationFireStationId
    || mission?.cff?.destination?.id
    || ''
  ).trim();
}

export function canUserReceiveCffAttention(user, mission, fireStations = [], hierarchyEdges = []) {
  const role = String(user?.role || '').toUpperCase();
  if (role === 'ADMIN' || role === 'COMMANDER') return true;
  if (!['FDO', 'COMPUTER'].includes(role) || !user?.id) return false;
  const stationId = destinationFireStationId(mission);
  if (!stationId) return false;
  const eligibleStationIds = new Set(hierarchyDescendantIds(stationId, hierarchyEdges));
  return (fireStations || []).some((station) => (
    eligibleStationIds.has(String(station?.id || ''))
    && getFireStationOwnerIds(station).includes(String(user.id))
  ));
}

export function shouldShowNewCffAttention(user, mission, fireStations = [], options = {}) {
  const hasStationScope = Object.prototype.hasOwnProperty.call(options || {}, 'fireStationId');
  const scopedStationId = String(options?.fireStationId || '').trim();
  if (hasStationScope && (!scopedStationId || destinationFireStationId(mission) !== scopedStationId)) return false;
  if (hasStationScope) return isAwaitingFirstFireOrder(mission);
  return isAwaitingFirstFireOrder(mission)
    && canUserReceiveCffAttention(user, mission, fireStations, options?.hierarchyEdges);
}
import { hierarchyDescendantIds } from './fdcHierarchy.js';
import { getFireStationOwnerIds } from './fdoWorkspace.js';

