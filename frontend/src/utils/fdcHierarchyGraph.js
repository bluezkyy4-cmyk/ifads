import { getFireStationOwnerIds, getFireStationOwners } from './fdoWorkspace.js';
import { directFiringUnitIds, firingUnitScopeEntries } from './fdcFiringUnitScope.js';

export const FDC_HIERARCHY_GRAPH = Object.freeze({
  nodeWidth: 224,
  nodeHeight: 116,
  horizontalGap: 38,
  verticalGap: 82,
  marginX: 30,
  marginY: 28,
  unlinkedGap: 58,
  minimumWidth: 520,
});

export const FDC_HIERARCHY_ZOOM = Object.freeze({ minimum: 0.65, maximum: 1.4, step: 0.1 });

function finite(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function compareNode(left, right) {
  return String(left.label || '').localeCompare(String(right.label || ''), 'th');
}

export function clampFdcHierarchyZoom(value) {
  const zoom = finite(value, 1);
  return Number(Math.min(FDC_HIERARCHY_ZOOM.maximum, Math.max(FDC_HIERARCHY_ZOOM.minimum, zoom)).toFixed(2));
}

export function calculateFdcHierarchyFitZoom({ width, viewportWidth } = {}) {
  return clampFdcHierarchyZoom(Math.min(1, Math.max(1, finite(viewportWidth, 1)) / Math.max(1, finite(width, 1))));
}

function connectedComponents(nodeIds, edges) {
  const neighbors = new Map(nodeIds.map((id) => [id, new Set()]));
  edges.forEach((edge) => {
    neighbors.get(edge.source)?.add(edge.target);
    neighbors.get(edge.target)?.add(edge.source);
  });
  const visited = new Set();
  const components = [];
  [...nodeIds].sort().forEach((start) => {
    if (visited.has(start)) return;
    const queue = [start];
    const members = [];
    visited.add(start);
    while (queue.length) {
      const current = queue.shift();
      members.push(current);
      [...(neighbors.get(current) || [])].sort().forEach((next) => {
        if (visited.has(next)) return;
        visited.add(next);
        queue.push(next);
      });
    }
    components.push(members);
  });
  return components;
}

function componentRanks(component, edges) {
  const members = new Set(component);
  const incoming = new Map(component.map((id) => [id, 0]));
  const outgoing = new Map(component.map((id) => [id, []]));
  edges.forEach((edge) => {
    if (!members.has(edge.source) || !members.has(edge.target)) return;
    incoming.set(edge.target, (incoming.get(edge.target) || 0) + 1);
    outgoing.get(edge.source)?.push(edge.target);
  });
  const ranks = new Map(component.map((id) => [id, 0]));
  const queue = component.filter((id) => incoming.get(id) === 0).sort();
  const processed = new Set();
  while (queue.length) {
    const current = queue.shift();
    processed.add(current);
    (outgoing.get(current) || []).sort().forEach((target) => {
      ranks.set(target, Math.max(ranks.get(target) || 0, (ranks.get(current) || 0) + 1));
      incoming.set(target, incoming.get(target) - 1);
      if (incoming.get(target) === 0) queue.push(target);
    });
  }
  // Invalid legacy/corrupt cycles must not make a station disappear.
  // Backend writes reject cycles; this fallback keeps the viewer recoverable.
  component.filter((id) => !processed.has(id)).sort().forEach((id, index) => ranks.set(id, index % 2));
  return ranks;
}

export function buildFdcHierarchyGraph({ stations = [], edges = [], options = {} } = {}) {
  const config = { ...FDC_HIERARCHY_GRAPH, ...options };
  const safeStations = Array.isArray(stations) ? stations : [];
  const firingUnits = [...new Map(safeStations.flatMap((station) => (
    Array.isArray(station?.firingUnits) ? station.firingUnits : []
  )).map((unit) => [String(unit?.id || ''), unit])).values()].filter((unit) => unit?.id);
  const scopeScenario = {
    fireStations: safeStations,
    fdcHierarchyEdges: Array.isArray(edges) ? edges : [],
    firingUnits,
  };
  const nodes = safeStations.map((station) => ({
      id: `station:${station.id}`,
      entityId: String(station.id),
      kind: 'station',
      label: station.callSign || 'FDC',
      subtitle: station.unitName || 'Fire Direction Center',
      owners: getFireStationOwners(station),
      ownerUserIds: getFireStationOwnerIds(station),
      firingUnits: firingUnitScopeEntries(scopeScenario, station.id).map((entry) => ({
        ...entry.unit,
        inheritedFromLower: entry.inherited,
        sourceFireStationId: entry.sourceFireStationId,
        sourceFireStation: entry.sourceStation,
      })),
      firingUnitIds: directFiringUnitIds(station),
      width: config.nodeWidth,
      height: config.nodeHeight,
    })).sort(compareNode);
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const graphEdges = (Array.isArray(edges) ? edges : []).map((edge) => ({
    id: String(edge.id || `command:${edge.parentFireStationId}->${edge.childFireStationId}`),
    source: `station:${edge.parentFireStationId}`,
    target: `station:${edge.childFireStationId}`,
    kind: 'command',
    label: 'CONTROLS',
    parentFireStationId: String(edge.parentFireStationId || ''),
    childFireStationId: String(edge.childFireStationId || ''),
  })).filter((edge) => (
    edge.parentFireStationId
    && edge.childFireStationId
    && edge.parentFireStationId !== edge.childFireStationId
    && nodeById.has(edge.source)
    && nodeById.has(edge.target)
  )).sort((left, right) => left.id.localeCompare(right.id));
  const degree = new Map(nodes.map((node) => [node.id, 0]));
  graphEdges.forEach((edge) => {
    degree.set(edge.source, (degree.get(edge.source) || 0) + 1);
    degree.set(edge.target, (degree.get(edge.target) || 0) + 1);
  });
  const linkedNodeIds = nodes.filter((node) => degree.get(node.id) > 0).map((node) => node.id);
  const unlinkedNodes = nodes.filter((node) => degree.get(node.id) === 0).sort(compareNode);
  const components = connectedComponents(linkedNodeIds, graphEdges).sort((left, right) => left[0].localeCompare(right[0]));
  const rows = new Map();
  components.forEach((component, componentIndex) => {
    const ranks = componentRanks(component, graphEdges);
    component.forEach((nodeId) => {
      const rank = ranks.get(nodeId) || 0;
      if (!rows.has(rank)) rows.set(rank, []);
      rows.get(rank).push({ nodeId, componentIndex });
    });
  });
  let maximumLinkedRank = -1;
  rows.forEach((items, rank) => {
    maximumLinkedRank = Math.max(maximumLinkedRank, rank);
    items.sort((left, right) => left.componentIndex - right.componentIndex || left.nodeId.localeCompare(right.nodeId));
  });
  const maximumRowCount = Math.max(1, ...[...rows.values()].map((items) => items.length), unlinkedNodes.length);
  const width = Math.max(config.minimumWidth, (config.marginX * 2) + (maximumRowCount * config.nodeWidth)
    + (Math.max(0, maximumRowCount - 1) * config.horizontalGap));
  const positionRow = (items, rank, y) => {
    const rowWidth = (items.length * config.nodeWidth) + (Math.max(0, items.length - 1) * config.horizontalGap);
    let x = (width - rowWidth) / 2;
    items.forEach((item) => {
      const node = nodeById.get(item.nodeId || item.id);
      if (!node) return;
      Object.assign(node, { x, y, depth: rank, unlinked: false });
      x += config.nodeWidth + config.horizontalGap;
    });
  };
  [...rows.entries()].sort(([left], [right]) => left - right).forEach(([rank, items]) => {
    positionRow(items, rank, config.marginY + (rank * (config.nodeHeight + config.verticalGap)));
  });
  const linkedBottom = maximumLinkedRank >= 0
    ? config.marginY + ((maximumLinkedRank + 1) * config.nodeHeight) + (maximumLinkedRank * config.verticalGap)
    : config.marginY;
  const unlinkedBandY = linkedBottom + config.unlinkedGap;
  if (unlinkedNodes.length) {
    positionRow(unlinkedNodes, maximumLinkedRank + 1, unlinkedBandY + 38);
    unlinkedNodes.forEach((node) => { node.unlinked = true; });
  }
  const height = unlinkedNodes.length
    ? unlinkedBandY + 38 + config.nodeHeight + config.marginY
    : Math.max(config.nodeHeight + (config.marginY * 2), linkedBottom + config.marginY);
  return {
    width,
    height,
    nodes,
    edges: graphEdges,
    internalRelationships: [],
    unlinkedBand: unlinkedNodes.length ? { y: unlinkedBandY, count: unlinkedNodes.length } : null,
    config,
  };
}

export function relatedFdcHierarchyNodeIds(graph, selectedNodeId) {
  const selectedId = String(selectedNodeId || '');
  if (!selectedId) return new Set();
  const forward = new Map();
  const reverse = new Map();
  (graph?.edges || []).forEach((edge) => {
    if (!forward.has(edge.source)) forward.set(edge.source, []);
    if (!reverse.has(edge.target)) reverse.set(edge.target, []);
    forward.get(edge.source).push(edge.target);
    reverse.get(edge.target).push(edge.source);
  });
  const related = new Set([selectedId]);
  const walk = (map, start) => {
    const queue = [start];
    while (queue.length) {
      const current = queue.shift();
      (map.get(current) || []).forEach((next) => {
        if (related.has(next)) return;
        related.add(next);
        queue.push(next);
      });
    }
  };
  walk(forward, selectedId);
  walk(reverse, selectedId);
  return related;
}

export function fdcHierarchyNodeDetails(graph, selectedNodeId) {
  const node = (graph?.nodes || []).find((candidate) => candidate.id === selectedNodeId) || null;
  if (!node) return null;
  const incoming = (graph?.edges || []).filter((edge) => edge.target === node.id);
  const outgoing = (graph?.edges || []).filter((edge) => edge.source === node.id);
  const nodesById = new Map((graph?.nodes || []).map((candidate) => [candidate.id, candidate]));
  return {
    node,
    incoming,
    outgoing,
    parents: incoming.map((edge) => nodesById.get(edge.source)).filter(Boolean),
    children: outgoing.map((edge) => nodesById.get(edge.target)).filter(Boolean),
    internalRelationships: (graph?.internalRelationships || []).filter((relationship) => relationship.visualNodeId === node.id),
  };
}
