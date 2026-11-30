import { getFireStationOwnerIds } from './fdoWorkspace.js';

export function hierarchyParentMap(edges = []) {
  return new Map((Array.isArray(edges) ? edges : []).map((edge) => [
    String(edge?.childFireStationId || ''),
    String(edge?.parentFireStationId || ''),
  ]).filter(([childId, parentId]) => childId && parentId));
}

export function hierarchyChildrenMap(edges = []) {
  const children = new Map();
  (Array.isArray(edges) ? edges : []).forEach((edge) => {
    const parentId = String(edge?.parentFireStationId || '');
    const childId = String(edge?.childFireStationId || '');
    if (!parentId || !childId) return;
    if (!children.has(parentId)) children.set(parentId, []);
    children.get(parentId).push(childId);
  });
  return children;
}

export function hierarchyDescendantIds(rootFireStationId, edges = [], includeRoot = true) {
  const rootId = String(rootFireStationId || '');
  if (!rootId) return [];
  const children = hierarchyChildrenMap(edges);
  const visited = new Set(includeRoot ? [rootId] : []);
  const queue = [rootId];
  while (queue.length) {
    const parentId = queue.shift();
    (children.get(parentId) || []).forEach((childId) => {
      if (visited.has(childId)) return;
      visited.add(childId);
      queue.push(childId);
    });
  }
  if (!includeRoot) visited.delete(rootId);
  return [...visited];
}

export function hierarchyAncestorIds(rootFireStationId, edges = [], includeRoot = true) {
  const rootId = String(rootFireStationId || '');
  if (!rootId) return [];
  const parents = hierarchyParentMap(edges);
  const visited = new Set([rootId]);
  const ancestors = includeRoot ? [rootId] : [];
  let currentId = rootId;
  while (parents.has(currentId)) {
    const parentId = String(parents.get(currentId) || '');
    if (!parentId || visited.has(parentId)) break;
    visited.add(parentId);
    ancestors.push(parentId);
    currentId = parentId;
  }
  return ancestors;
}

export function actorOwnedFireStationIds(actor, stations = []) {
  const actorId = String(actor?.id || '');
  if (!actorId) return [];
  return (Array.isArray(stations) ? stations : [])
    .filter((station) => getFireStationOwnerIds(station).includes(actorId))
    .map((station) => String(station.id));
}

export function canManageHierarchyParent(actor, parentFireStationId, edges = [], stations = []) {
  const role = String(actor?.role || '').toUpperCase();
  if (role === 'ADMIN') return true;
  if (role !== 'FDO' || !actor?.id || !parentFireStationId) return false;
  const authority = new Set(actorOwnedFireStationIds(actor, stations)
    .flatMap((stationId) => hierarchyDescendantIds(stationId, edges)));
  return authority.has(String(parentFireStationId));
}

export function hierarchyRootStations(stations = [], edges = []) {
  const parents = hierarchyParentMap(edges);
  return (Array.isArray(stations) ? stations : [])
    .filter((station) => !parents.has(String(station?.id || '')));
}

export function availableLowerLevelStations(parentFireStationId, stations = [], edges = []) {
  const parentId = String(parentFireStationId || '');
  const currentParents = hierarchyParentMap(edges);
  return (Array.isArray(stations) ? stations : []).filter((station) => {
    const stationId = String(station?.id || '');
    if (!stationId || stationId === parentId) return false;
    if (currentParents.get(stationId) === parentId) return false;
    // A station may move between branches, including from deeper in this
    // subtree, but an ancestor cannot become its own descendant.
    return !hierarchyDescendantIds(stationId, edges).includes(parentId);
  });
}
