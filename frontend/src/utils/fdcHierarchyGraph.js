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

function sortedNodeIds(nodeIds, nodeById) {
  return [...nodeIds].sort((leftId, rightId) => (
    compareNode(nodeById.get(leftId) || {}, nodeById.get(rightId) || {})
  ));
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
  const linkedNodeSet = new Set(linkedNodeIds);
  const primaryParentByChild = new Map();
  const childrenByParent = new Map(linkedNodeIds.map((nodeId) => [nodeId, []]));
  graphEdges.forEach((edge) => {
    if (!linkedNodeSet.has(edge.source) || !linkedNodeSet.has(edge.target)) return;
    // The canonical hierarchy permits one Higher FDC per child. Retaining the
    // first valid parent also keeps corrupt legacy data renderable without
    // placing the same node in two visual subtrees.
    if (primaryParentByChild.has(edge.target)) return;
    primaryParentByChild.set(edge.target, edge.source);
    childrenByParent.get(edge.source)?.push(edge.target);
  });
  childrenByParent.forEach((childIds, parentId) => {
    childrenByParent.set(parentId, sortedNodeIds(childIds, nodeById));
  });

  const spanByNodeId = new Map();
  const subtreeSpan = (nodeId, ancestors = new Set()) => {
    if (ancestors.has(nodeId)) return 0;
    if (spanByNodeId.has(nodeId)) return spanByNodeId.get(nodeId);
    const nextAncestors = new Set(ancestors);
    nextAncestors.add(nodeId);
    const childSpans = (childrenByParent.get(nodeId) || [])
      .filter((childId) => !nextAncestors.has(childId))
      .map((childId) => subtreeSpan(childId, nextAncestors))
      .filter((span) => span > 0);
    const childrenWidth = childSpans.reduce((total, span) => total + span, 0)
      + (Math.max(0, childSpans.length - 1) * config.horizontalGap);
    const span = Math.max(config.nodeWidth, childrenWidth);
    spanByNodeId.set(nodeId, span);
    return span;
  };

  const componentGap = config.horizontalGap * 2;
  const componentLayouts = components.map((component) => {
    const sortedComponent = sortedNodeIds(component, nodeById);
    const roots = sortedComponent.filter((nodeId) => !primaryParentByChild.has(nodeId));
    // Backend rejects cycles. If legacy data is corrupt, use one deterministic
    // pseudo-root so every node remains visible instead of dropping the graph.
    const layoutRoots = roots.length ? roots : sortedComponent.slice(0, 1);
    const rootSpans = layoutRoots.map((nodeId) => subtreeSpan(nodeId));
    const span = rootSpans.reduce((total, value) => total + value, 0)
      + (Math.max(0, rootSpans.length - 1) * config.horizontalGap);
    return { roots: layoutRoots, rootSpans, span };
  });
  const linkedNaturalWidth = componentLayouts.reduce((total, layout) => total + layout.span, 0)
    + (Math.max(0, componentLayouts.length - 1) * componentGap);
  const unlinkedNaturalWidth = (unlinkedNodes.length * config.nodeWidth)
    + (Math.max(0, unlinkedNodes.length - 1) * config.horizontalGap);
  const contentWidth = Math.max(linkedNaturalWidth, unlinkedNaturalWidth, config.minimumWidth - (config.marginX * 2));
  const width = Math.max(config.minimumWidth, contentWidth + (config.marginX * 2));
  const placedNodeIds = new Set();
  let maximumLinkedDepth = -1;

  const placeSubtree = (nodeId, left, depth, ancestors = new Set()) => {
    if (placedNodeIds.has(nodeId) || ancestors.has(nodeId)) return;
    const node = nodeById.get(nodeId);
    if (!node) return;
    const span = subtreeSpan(nodeId, ancestors);
    Object.assign(node, {
      x: left + ((span - config.nodeWidth) / 2),
      y: config.marginY + (depth * (config.nodeHeight + config.verticalGap)),
      depth,
      unlinked: false,
    });
    placedNodeIds.add(nodeId);
    maximumLinkedDepth = Math.max(maximumLinkedDepth, depth);

    const nextAncestors = new Set(ancestors);
    nextAncestors.add(nodeId);
    const children = (childrenByParent.get(nodeId) || [])
      .filter((childId) => !nextAncestors.has(childId) && !placedNodeIds.has(childId));
    const childSpans = children.map((childId) => subtreeSpan(childId, nextAncestors));
    const childrenWidth = childSpans.reduce((total, value) => total + value, 0)
      + (Math.max(0, childSpans.length - 1) * config.horizontalGap);
    let childLeft = left + ((span - childrenWidth) / 2);
    children.forEach((childId, index) => {
      placeSubtree(childId, childLeft, depth + 1, nextAncestors);
      childLeft += childSpans[index] + config.horizontalGap;
    });
  };

  let componentLeft = config.marginX + ((contentWidth - linkedNaturalWidth) / 2);
  componentLayouts.forEach((layout) => {
    let rootLeft = componentLeft;
    layout.roots.forEach((rootId, index) => {
      placeSubtree(rootId, rootLeft, 0);
      rootLeft += layout.rootSpans[index] + config.horizontalGap;
    });
    componentLeft += layout.span + componentGap;
  });

  const linkedBottom = maximumLinkedDepth >= 0
    ? config.marginY + config.nodeHeight + (maximumLinkedDepth * (config.nodeHeight + config.verticalGap))
    : config.marginY;
  const unlinkedBandY = linkedBottom + config.unlinkedGap;
  if (unlinkedNodes.length) {
    const startX = (width - unlinkedNaturalWidth) / 2;
    unlinkedNodes.forEach((node, index) => {
      Object.assign(node, {
        x: startX + (index * (config.nodeWidth + config.horizontalGap)),
        y: unlinkedBandY + 38,
        depth: maximumLinkedDepth + 1,
        unlinked: true,
      });
    });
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
