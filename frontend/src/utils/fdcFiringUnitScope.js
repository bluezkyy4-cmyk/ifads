import { hierarchyDescendantIds } from './fdcHierarchy.js';
import { getFireStationOwnerIds } from './fdoWorkspace.js';

function id(value) {
  return String(value || '').trim();
}

export function directFiringUnitIds(station) {
  const values = Array.isArray(station?.firingUnitIds)
    ? station.firingUnitIds
    : Array.isArray(station?.firingUnits)
      ? station.firingUnits.map((unit) => unit?.id)
      : [];
  return [...new Set(values.map(id).filter(Boolean))];
}

export function directFiringUnitIdsByStation(scenario = {}) {
  const result = new Map();
  (scenario?.fireStations || []).forEach((station) => {
    result.set(id(station?.id), new Set(directFiringUnitIds(station)));
  });
  (scenario?.firingUnits || []).forEach((unit) => {
    const stationId = id(unit?.fireStationId);
    const unitId = id(unit?.id);
    if (!stationId || !unitId) return;
    if (!result.has(stationId)) result.set(stationId, new Set());
    result.get(stationId).add(unitId);
  });
  return result;
}

export function firingUnitScopeIds(scenario = {}, rootFireStationIds = []) {
  const roots = (Array.isArray(rootFireStationIds) ? rootFireStationIds : [rootFireStationIds])
    .map(id)
    .filter(Boolean);
  if (!roots.length) return [];
  const edges = scenario?.fdcHierarchyEdges || scenario?.edges || [];
  const stationIds = new Set(roots.flatMap((rootId) => hierarchyDescendantIds(rootId, edges)));
  const direct = directFiringUnitIdsByStation(scenario);
  const allowed = new Set();
  stationIds.forEach((stationId) => {
    (direct.get(stationId) || []).forEach((unitId) => allowed.add(unitId));
  });
  return [...allowed];
}

function firingUnitsById(scenario = {}) {
  const units = new Map();
  (scenario?.firingUnits || []).forEach((unit) => {
    const unitId = id(unit?.id);
    if (unitId) units.set(unitId, unit);
  });
  (scenario?.fireStations || []).forEach((station) => {
    (station?.firingUnits || []).forEach((unit) => {
      const unitId = id(unit?.id);
      if (unitId && !units.has(unitId)) units.set(unitId, unit);
    });
  });
  return units;
}

function unitsByAllowedIds(scenario, allowedIds) {
  const units = firingUnitsById(scenario);
  return allowedIds.map(id).map((unitId) => units.get(unitId)).filter(Boolean);
}

export function firingUnitScopeEntries(scenario = {}, fireStationId = '') {
  const rootId = id(fireStationId);
  if (!rootId) return [];
  const stations = Array.isArray(scenario?.fireStations) ? scenario.fireStations : [];
  const stationById = new Map(stations.map((station) => [id(station?.id), station]));
  const direct = directFiringUnitIdsByStation(scenario);
  const sourceStationIdByUnitId = new Map();
  const edges = scenario?.fdcHierarchyEdges || scenario?.edges || [];
  const scopedStationIds = hierarchyDescendantIds(rootId, edges);
  scopedStationIds.forEach((stationId) => {
    (direct.get(stationId) || []).forEach((unitId) => {
      if (!sourceStationIdByUnitId.has(unitId)) sourceStationIdByUnitId.set(unitId, stationId);
    });
  });
  const units = firingUnitsById(scenario);
  return firingUnitScopeIds(scenario, rootId).map((unitId) => {
    const sourceFireStationId = sourceStationIdByUnitId.get(unitId) || '';
    return {
      unit: units.get(unitId),
      sourceFireStationId,
      sourceStation: stationById.get(sourceFireStationId) || null,
      inherited: Boolean(sourceFireStationId && sourceFireStationId !== rootId),
    };
  }).filter((entry) => entry.unit);
}

export function firingUnitsForStationScope(scenario = {}, fireStationId = '') {
  return firingUnitScopeEntries(scenario, fireStationId).map((entry) => entry.unit);
}

export function mappedFiringUnits(scenario = {}) {
  const direct = directFiringUnitIdsByStation(scenario);
  const allowed = new Set();
  direct.forEach((unitIds) => unitIds.forEach((unitId) => allowed.add(unitId)));
  return unitsByAllowedIds(scenario, [...allowed]);
}

export function ownedFireStationIds(scenario = {}, user = null) {
  const userId = id(user?.id);
  if (!userId) return [];
  return (scenario?.fireStations || [])
    .filter((station) => getFireStationOwnerIds(station).includes(userId))
    .map((station) => id(station?.id))
    .filter(Boolean);
}

export function dualFireStationScope(scenario = {}, user = null) {
  const stations = Array.isArray(scenario?.fireStations) ? scenario.fireStations : [];
  const role = id(user?.role).toUpperCase();
  if (role === 'ADMIN') return stations;
  if (role !== 'FDO') return [];
  const edges = scenario?.fdcHierarchyEdges || scenario?.edges || [];
  const allowedIds = new Set(ownedFireStationIds(scenario, user)
    .flatMap((stationId) => hierarchyDescendantIds(stationId, edges)));
  return stations.filter((station) => allowedIds.has(id(station?.id)));
}

export function hubFiringUnitScope(scenario = {}, user = null) {
  const role = id(user?.role).toUpperCase();
  if (['FDO', 'COMPUTER'].includes(role)) {
    return unitsByAllowedIds(scenario, firingUnitScopeIds(scenario, ownedFireStationIds(scenario, user)));
  }
  return mappedFiringUnits(scenario);
}

export function missionFiringUnitScope(scenario = {}, mission = null, user = null) {
  const destinationId = id(
    mission?.destinationFireStationId
    || mission?.destinationFireStation?.id
    || mission?.cff?.destinationId
  );
  if (!destinationId) return hubFiringUnitScope(scenario, user);
  const role = id(user?.role).toUpperCase();
  if (!['FDO', 'COMPUTER'].includes(role)) {
    return firingUnitsForStationScope(scenario, destinationId);
  }
  const edges = scenario?.fdcHierarchyEdges || scenario?.edges || [];
  const authorityRoots = ownedFireStationIds(scenario, user).filter((stationId) => (
    hierarchyDescendantIds(stationId, edges).includes(destinationId)
  ));
  return unitsByAllowedIds(
    scenario,
    firingUnitScopeIds(scenario, [destinationId, ...authorityRoots])
  );
}

export function includesFiringUnit(units = [], firingUnitId = '') {
  const unitId = id(firingUnitId);
  return Boolean(unitId && units.some((unit) => id(unit?.id) === unitId));
}
