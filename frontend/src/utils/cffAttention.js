import { hierarchyAncestorIds } from './fdcHierarchy.js';
import { getFireStationOwnerIds } from './fdoWorkspace.js';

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
  const eligibleStationIds = new Set(hierarchyAncestorIds(stationId, hierarchyEdges));
  return (fireStations || []).some((station) => (
    eligibleStationIds.has(String(station?.id || ''))
    && getFireStationOwnerIds(station).includes(String(user.id))
  ));
}

export function shouldShowNewCffAttention(user, mission, fireStations = [], options = {}) {
  if (!isAwaitingFirstFireOrder(mission)) return false;
  const hasStationScope = Object.prototype.hasOwnProperty.call(options || {}, 'fireStationId');
  const scopedStationId = String(options?.fireStationId || '').trim();
  if (hasStationScope) {
    const eligibleStationIds = new Set(hierarchyAncestorIds(
      destinationFireStationId(mission),
      options?.hierarchyEdges,
    ));
    if (!scopedStationId || !eligibleStationIds.has(scopedStationId)) return false;
    const role = String(user?.role || '').toUpperCase();
    if (role === 'ADMIN' || role === 'COMMANDER') return true;
    if (!['FDO', 'COMPUTER'].includes(role) || !user?.id) return false;
    const scopedStation = (fireStations || []).find((station) => (
      String(station?.id || '') === scopedStationId
    ));
    return Boolean(
      scopedStation
      && getFireStationOwnerIds(scopedStation).includes(String(user.id))
    );
  }
  return canUserReceiveCffAttention(user, mission, fireStations, options?.hierarchyEdges);
}

