import {
  getFireOrderFiringPointId,
  getFireOrderFiringUnitId,
  getIssuedFireOrderForFiringPoint,
} from './fireOrderContext.js';

const ENTITY_TYPES = ['UNIT', 'FP', 'TGT', 'OBSERVER'];

function rows(value) {
  return Array.isArray(value) ? value : [];
}

function valueText(value, fallback = '—') {
  if (value === undefined || value === null || value === '') return fallback;
  return String(value);
}

function entityId(value) {
  return value === undefined || value === null ? '' : String(value);
}

function formatGridPart(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return '----';
  return String(Math.round(parsed)).padStart(4, '0').slice(-4);
}

function formatGrid(easting, northing) {
  const missingCoordinate = [easting, northing]
    .some((value) => value === undefined || value === null || value === '' || !Number.isFinite(Number(value)));
  if (missingCoordinate) return '—';
  return `${formatGridPart(easting)} ${formatGridPart(northing)}`;
}

function missionLabel(mission) {
  return valueText(
    mission?.targetNumber
      || mission?.cff?.targetNumber
      || (mission?.cffNumber ? `CFF #${mission.cffNumber}` : ''),
    'CFF',
  );
}

function observerLabel(cff = {}) {
  const observer = cff.observer || {};
  return valueText(
    observer.callSign
      || observer.shortName
      || observer.name
      || cff.observerCallSign,
  );
}

function createNode({
  id,
  type,
  entityId: rawEntityId,
  label,
  subtitle = '',
  data = null,
  details = [],
  manual = false,
  unlinked = false,
  orphan = false,
  createdAt = null,
}) {
  const tags = [];
  if (manual) tags.push('MANUAL');
  if (unlinked) tags.push('UNLINKED');
  if (orphan) tags.push('ORPHAN');
  const normalizedDetails = details.filter((item) => item?.value !== undefined && item?.value !== null && item?.value !== '');
  return {
    id,
    type,
    entityId: entityId(rawEntityId),
    label: valueText(label, type),
    subtitle: valueText(subtitle, ''),
    data,
    details: normalizedDetails,
    manual,
    unlinked,
    orphan,
    createdAt: createdAt || null,
    tags,
    searchText: [type, label, subtitle, ...tags, ...normalizedDetails.flatMap((item) => [item.label, item.value])]
      .filter(Boolean)
      .join(' ')
      .toLocaleLowerCase(),
  };
}

function isEntityNodeNew(node, now = Date.now(), windowMs = 5 * 60 * 1000) {
  const createdAt = Date.parse(node?.createdAt || '');
  if (!Number.isFinite(createdAt)) return false;
  const age = Number(now) - createdAt;
  return age >= -60_000 && age < windowMs;
}

function createEdge(from, to, type, orphan = false, options = {}) {
  return {
    id: `${type}:${from}->${to}`,
    from,
    to,
    type,
    orphan,
    ...options,
  };
}

function targetAssociationKey(targetNodeId, firingUnitId, firingPointId) {
  const targetId = entityId(targetNodeId);
  const unitId = entityId(firingUnitId).replace(/^unit:/, '');
  const pointId = entityId(firingPointId).replace(/^fp:/, '');
  if (!targetId || !unitId || !pointId) return '';
  return `${targetId}|${unitId}|${pointId}`;
}

function findTargetAssociationForHistoryEvent(targetNodeId, event, targetAssociations = new Map()) {
  if (event?.eventType !== 'TARGET_FIRE_ORDER_ISSUED') return null;
  const unitId = entityId(event?.metadata?.unit?.id);
  const pointId = entityId(event?.metadata?.fp?.id);
  const key = targetAssociationKey(targetNodeId, unitId, pointId);
  if (!key) return null;
  return rows(targetAssociations.get(targetNodeId)).find((association) => association.key === key) || null;
}

function resolveEntityAssociationPath(targetNodeId, association, nodes = [], edges = []) {
  const nodeById = new Map(rows(nodes).map((node) => [node.id, node]));
  const edgeById = new Map(rows(edges).map((edge) => [edge.id, edge]));
  const nodeIds = new Set();
  const edgeIds = new Set();
  const overlayEdges = [];
  if (!association || association.targetNodeId !== targetNodeId || !nodeById.has(targetNodeId)) {
    return { nodeIds, edgeIds, overlayEdges };
  }

  const addEdge = (edge) => {
    if (!edge || !nodeById.has(edge.from) || !nodeById.has(edge.to)) return;
    nodeIds.add(edge.from);
    nodeIds.add(edge.to);
    if (edge.id) edgeIds.add(edge.id);
  };

  nodeIds.add(targetNodeId);
  addEdge(edgeById.get(association.fpTargetEdgeId));
  if (association.departed) {
    if (association.overlayEdge) {
      overlayEdges.push(association.overlayEdge);
      addEdge(association.overlayEdge);
    }
  } else {
    addEdge(edgeById.get(association.unitFpEdgeId));
  }
  rows(edges)
    .filter((edge) => edge.type === 'OBSERVER_TGT' && edge.to === targetNodeId)
    .forEach(addEdge);

  return { nodeIds, edgeIds, overlayEdges };
}

function resolveEntitySelectionPath(selectedId, nodes = [], edges = [], targetAssociations = new Map()) {
  const nodeById = new Map(rows(nodes).map((node) => [node.id, node]));
  const selectedNode = nodeById.get(selectedId);
  const nodeIds = new Set();
  const edgeIds = new Set();
  const overlayEdges = [];
  const overlayEdgeKeys = new Set();
  if (!selectedNode) return { nodeIds, edgeIds, overlayEdges };

  const outgoingById = new Map();
  const incomingById = new Map();
  const edgeById = new Map();
  rows(edges).forEach((edge) => {
    if (!nodeById.has(edge.from) || !nodeById.has(edge.to)) return;
    edgeById.set(edge.id, edge);
    if (!outgoingById.has(edge.from)) outgoingById.set(edge.from, []);
    if (!incomingById.has(edge.to)) incomingById.set(edge.to, []);
    outgoingById.get(edge.from).push(edge);
    incomingById.get(edge.to).push(edge);
  });

  const outgoing = (id, type) => (outgoingById.get(id) || []).filter((edge) => edge.type === type);
  const incoming = (id, type) => (incomingById.get(id) || []).filter((edge) => edge.type === type);
  const addEdge = (edge) => {
    if (!edge) return;
    nodeIds.add(edge.from);
    nodeIds.add(edge.to);
    if (edge.id) edgeIds.add(edge.id);
  };
  const addOverlayEdge = (edge) => {
    if (!edge || !nodeById.has(edge.from) || !nodeById.has(edge.to)) return;
    const key = `${edge.from}->${edge.to}`;
    if (overlayEdgeKeys.has(key)) return;
    overlayEdgeKeys.add(key);
    overlayEdges.push(edge);
    addEdge(edge);
  };
  const addTargetFiringBranch = (targetNodeId) => {
    rows(targetAssociations.get(targetNodeId)).forEach((association) => {
      addEdge(edgeById.get(association.fpTargetEdgeId));
      if (!association.unitNodeId || !nodeById.has(association.unitNodeId)) return;
      if (association.departed) {
        addOverlayEdge(association.overlayEdge);
        return;
      }
      addEdge(edgeById.get(association.unitFpEdgeId));
    });
  };

  nodeIds.add(selectedNode.id);
  if (selectedNode.type === 'UNIT') {
    outgoing(selectedNode.id, 'UNIT_FP').forEach((unitFpEdge) => {
      addEdge(unitFpEdge);
      outgoing(unitFpEdge.to, 'FP_TGT').forEach((fpTargetEdge) => {
        addEdge(fpTargetEdge);
        incoming(fpTargetEdge.to, 'OBSERVER_TGT').forEach(addEdge);
      });
    });
  } else if (selectedNode.type === 'OBSERVER') {
    outgoing(selectedNode.id, 'OBSERVER_TGT').forEach((observerTargetEdge) => {
      addEdge(observerTargetEdge);
      addTargetFiringBranch(observerTargetEdge.to);
    });
  } else if (selectedNode.type === 'FP') {
    incoming(selectedNode.id, 'UNIT_FP').forEach(addEdge);
    outgoing(selectedNode.id, 'FP_TGT').forEach((fpTargetEdge) => {
      addEdge(fpTargetEdge);
      incoming(fpTargetEdge.to, 'OBSERVER_TGT').forEach(addEdge);
    });
  } else if (selectedNode.type === 'TGT') {
    addTargetFiringBranch(selectedNode.id);
    incoming(selectedNode.id, 'OBSERVER_TGT').forEach(addEdge);
  }

  return { nodeIds, edgeIds, overlayEdges };
}

function resolveEntityActiveId(selectedId, hoveredId, focusedId, editing = false) {
  // A persistent selection owns the graph until the user deselects it. This
  // prevents another node's transient hover/focus preview from swapping the
  // path and detail context underneath an intentional selection.
  if (selectedId) return selectedId;
  if (editing) return '';
  return hoveredId || focusedId || '';
}

function addUniqueNode(nodes, nodeById, node) {
  const existing = nodeById.get(node.id);
  if (existing) return existing;
  nodes.push(node);
  nodeById.set(node.id, node);
  return node;
}

function addUniqueEdge(edges, edgeIds, edge) {
  if (edgeIds.has(edge.id)) return;
  edgeIds.add(edge.id);
  edges.push(edge);
}

function missingNodeId(type, rawId) {
  return `${type.toLocaleLowerCase()}:orphan:${entityId(rawId) || 'unknown'}`;
}

function resolveIssuedFiringUnitId(fireOrder, setup, mission) {
  const issuedUnitId = getFireOrderFiringUnitId({
    computationSnapshot: fireOrder?.computationSnapshot,
    setupDefaults: fireOrder?.computationSetup || fireOrder?.controls,
  });
  const legacyCffUnitId = getFireOrderFiringUnitId({ mission });
  return entityId(issuedUnitId || setup?.firingUnitId || legacyCffUnitId);
}

function getIssuedMissionRelations(mission, setups) {
  const candidates = [...setups];
  const legacyPointId = entityId(getFireOrderFiringPointId(mission?.fireOrder));
  if (legacyPointId && !candidates.some((setup) => entityId(setup?.firingPointId) === legacyPointId)) {
    candidates.push({
      id: `legacy:${entityId(mission?.id)}:${legacyPointId}`,
      firingPointId: legacyPointId,
      firingUnitId: null,
      createdAt: mission?.createdAt,
      updatedAt: mission?.updatedAt,
    });
  }

  return candidates.flatMap((setup) => {
    const pointId = entityId(setup?.firingPointId);
    if (!pointId) return [];
    const fireOrder = getIssuedFireOrderForFiringPoint(mission, pointId, setups);
    if (!fireOrder) return [];
    return [{
      setup,
      fireOrder,
      pointId,
      unitId: resolveIssuedFiringUnitId(fireOrder, setup, mission),
    }];
  });
}

function buildEntityRelationshipModel(scenario = {}, missions = []) {
  const nodes = [];
  const edges = [];
  const targetAssociations = new Map();
  const nodeById = new Map();
  const edgeIds = new Set();
  const orphanIds = new Set();
  const units = rows(scenario?.firingUnits);
  const firingPoints = rows(scenario?.firingPoints);
  const observers = rows(scenario?.observers);
  const positions = rows(scenario?.positions);
  const missionRows = rows(missions);
  const unitById = new Map(units.map((unit) => [entityId(unit?.id), unit]));
  const pointById = new Map(firingPoints.map((point) => [entityId(point?.id), point]));
  const observerById = new Map(observers.map((observer) => [entityId(observer?.id), observer]));
  const activeUnitsByPointId = new Map();
  units.forEach((unit) => {
    const pointId = entityId(unit?.activeFiringPointId);
    if (!pointId) return;
    if (!activeUnitsByPointId.has(pointId)) activeUnitsByPointId.set(pointId, []);
    activeUnitsByPointId.get(pointId).push(unit);
  });

  units.forEach((unit) => {
    const unitId = entityId(unit?.id);
    if (!unitId) return;
    addUniqueNode(nodes, nodeById, createNode({
      id: `unit:${unitId}`,
      type: 'UNIT',
      entityId: unitId,
      label: unit.shortName || unit.unitName || unit.callSign || `UNIT ${unitId}`,
      subtitle: unit.callSign || unit.unitName || '',
      data: unit,
      createdAt: unit.createdAt,
      details: [
        { label: 'CALL SIGN', value: unit.callSign },
        { label: 'UNIT NAME', value: unit.unitName },
        { label: 'GUNS', value: unit.gunCount },
        { label: 'AOL', value: unit.azimuthOfLay },
        { label: 'DF', value: unit.deflection },
      ],
    }));
  });

  observers.forEach((observer) => {
    const observerId = entityId(observer?.id);
    if (!observerId) return;
    addUniqueNode(nodes, nodeById, createNode({
      id: `observer:${observerId}`,
      type: 'OBSERVER',
      entityId: observerId,
      label: observer.shortName || observer.name || observer.callSign || `OBSERVER ${observerId}`,
      subtitle: `${valueText(observer.callSign, 'CALL SIGN —')} · ${formatGrid(observer.easting, observer.northing)}`,
      data: observer,
      createdAt: observer.createdAt,
      details: [
        { label: 'CALL SIGN', value: observer.callSign },
        { label: 'NAME', value: observer.name },
        { label: 'GRID', value: formatGrid(observer.easting, observer.northing) },
        { label: 'ALT', value: observer.altitude },
      ],
    }));
  });

  firingPoints.forEach((point) => {
    const pointId = entityId(point?.id);
    if (!pointId) return;
    const creatorUnitId = entityId(point?.firingUnitId);
    const creatorUnit = unitById.get(creatorUnitId);
    const activeUnits = activeUnitsByPointId.get(pointId) || [];
    const activeUnitLabels = activeUnits.map((unit) => unit.shortName || unit.unitName || unit.callSign || entityId(unit.id));
    const fpNode = addUniqueNode(nodes, nodeById, createNode({
      id: `fp:${pointId}`,
      type: 'FP',
      entityId: pointId,
      label: point.name || `FP ${pointId}`,
      subtitle: `${formatGrid(point.easting, point.northing)} · ALT ${valueText(point.altitude)}`,
      data: point,
      createdAt: point.createdAt,
      orphan: Boolean(creatorUnitId && !creatorUnit),
      details: [
        { label: 'ACTIVE UNITS', value: activeUnitLabels.length ? activeUnitLabels.join(', ') : '—' },
        { label: 'ACTIVE COUNT', value: activeUnits.length },
        { label: 'GRID', value: formatGrid(point.easting, point.northing) },
        { label: 'ALT', value: point.altitude },
        { label: 'AOL', value: point.azimuthOfLay },
        { label: 'DF', value: point.deflection },
        { label: 'STATE', value: activeUnits.length ? 'ACTIVE' : 'STANDBY' },
      ],
    }));
    if (fpNode.orphan) {
      orphanIds.add(fpNode.id);
    }
  });

  units.forEach((unit) => {
    const unitId = entityId(unit?.id);
    const pointId = entityId(unit?.activeFiringPointId);
    if (!unitId || !pointId) return;
    let pointNodeId = `fp:${pointId}`;
    const point = pointById.get(pointId);
    if (!point) {
      pointNodeId = missingNodeId('fp', pointId);
      orphanIds.add(pointNodeId);
      addUniqueNode(nodes, nodeById, createNode({
        id: pointNodeId,
        type: 'FP',
        entityId: pointId,
        label: `MISSING FP ${pointId}`,
        subtitle: `Active for ${unit.shortName || unit.unitName || unit.callSign || unitId}`,
        orphan: true,
        createdAt: unit.createdAt,
        details: [
          { label: 'MISSING ID', value: pointId },
          { label: 'ACTIVE UNIT', value: unit.shortName || unit.unitName || unit.callSign || unitId },
        ],
      }));
    }
    addUniqueEdge(edges, edgeIds, createEdge(`unit:${unitId}`, pointNodeId, 'UNIT_FP', !point));
  });

  missionRows.forEach((mission) => {
    const missionId = entityId(mission?.id);
    if (!missionId) return;
    const cff = mission.cff || {};
    const setups = rows(mission?.firingPointSetups);
    const issuedRelations = getIssuedMissionRelations(mission, setups);
    const validIssuedRelationCount = issuedRelations
      .filter((relation) => pointById.has(relation.pointId))
      .length;
    const observerId = entityId(cff?.observer?.id || cff?.observerId);
    const observer = observerById.get(observerId);
    const cffUnlinked = !observerId;
    const observerOrphan = Boolean(observerId && !observer);
    let observerNodeId = observerId ? `observer:${observerId}` : '';
    if (observerOrphan) {
      observerNodeId = missingNodeId('observer', observerId);
      orphanIds.add(observerNodeId);
      addUniqueNode(nodes, nodeById, createNode({
        id: observerNodeId,
        type: 'OBSERVER',
        entityId: observerId,
        label: `MISSING OBSERVER ${observerId}`,
        subtitle: `Referenced by ${missionLabel(mission)}`,
        orphan: true,
        createdAt: mission.createdAt,
        details: [{ label: 'MISSING ID', value: observerId }],
      }));
    }
    const targetEasting = cff.targetEasting ?? cff.gridEasting;
    const targetNorthing = cff.targetNorthing ?? cff.gridNorthing;
    const targetAltitude = cff.targetAltitude ?? cff.gridAltitude;
    const targetNode = addUniqueNode(nodes, nodeById, createNode({
      id: `tgt:${missionId}`,
      type: 'TGT',
      entityId: missionId,
      label: mission.targetNumber || cff.targetNumber || `TGT CFF #${valueText(mission.cffNumber)}`,
      subtitle: `CFF #${valueText(mission.cffNumber)} · ${valueText(cff.warningOrder, 'WO —')}`,
      data: mission,
      createdAt: mission.createdAt,
      unlinked: cffUnlinked || validIssuedRelationCount === 0,
      orphan: observerOrphan,
      details: [
        { label: 'CFF NO.', value: mission.cffNumber },
        { label: 'TARGET NO.', value: mission.targetNumber || cff.targetNumber },
        { label: 'OBSERVER', value: observerLabel(cff) },
        { label: 'WARNING ORDER', value: cff.warningOrder },
        { label: 'STATUS', value: mission.status },
        { label: 'GRID', value: formatGrid(targetEasting, targetNorthing) },
        { label: 'ALT', value: targetAltitude },
        { label: 'DESCRIPTION', value: cff.targetDescription },
        { label: 'SIZE', value: cff.size },
        { label: 'FP LINKS', value: validIssuedRelationCount },
      ],
    }));
    if (observerOrphan) orphanIds.add(targetNode.id);
    if (observerNodeId) {
      addUniqueEdge(edges, edgeIds, createEdge(observerNodeId, targetNode.id, 'OBSERVER_TGT', observerOrphan));
    }

    issuedRelations.forEach(({ setup, pointId, unitId: firingUnitId }) => {
      const setupId = entityId(setup?.id) || `${missionId}:${entityId(setup?.firingPointId)}`;
      const point = pointById.get(pointId);
      let pointNodeId = `fp:${pointId}`;
      let setupOrphan = false;
      if (!point) {
        setupOrphan = true;
        pointNodeId = missingNodeId('fp', pointId);
        orphanIds.add(pointNodeId);
        orphanIds.add(`setup:${setupId}`);
        orphanIds.add(targetNode.id);
        addUniqueNode(nodes, nodeById, createNode({
          id: pointNodeId,
          type: 'FP',
          entityId: pointId,
          label: `MISSING FP ${valueText(pointId)}`,
          subtitle: `Setup ${setupId}`,
          orphan: true,
          createdAt: setup?.createdAt || mission.createdAt,
          details: [
            { label: 'MISSING ID', value: pointId },
            { label: 'SETUP ID', value: setupId },
          ],
        }));

      }

      const firingUnit = unitById.get(firingUnitId);
      if (firingUnitId && !firingUnit) {
        setupOrphan = true;
        orphanIds.add(`setup:${setupId}`);
        orphanIds.add(targetNode.id);
      }
      if (setupOrphan && !targetNode.orphan) {
        targetNode.orphan = true;
        targetNode.tags.push('ORPHAN');
        targetNode.searchText = `${targetNode.searchText} orphan`;
      }
      const fpTargetEdge = createEdge(pointNodeId, targetNode.id, 'FP_TGT', setupOrphan, {
        missionId,
        firingPointId: pointId,
      });
      addUniqueEdge(edges, edgeIds, fpTargetEdge);

      const unitNodeId = firingUnit ? `unit:${firingUnitId}` : '';
      const unitFpEdgeId = unitNodeId ? `UNIT_FP:${unitNodeId}->${pointNodeId}` : '';
      const departed = Boolean(firingUnit && entityId(firingUnit.activeFiringPointId) !== pointId);
      const association = {
        key: targetAssociationKey(targetNode.id, firingUnitId, pointId),
        missionId,
        firingPointId: pointId,
        firingUnitId,
        targetNodeId: targetNode.id,
        pointNodeId,
        unitNodeId,
        fpTargetEdgeId: fpTargetEdge.id,
        unitFpEdgeId,
        departed,
        orphan: setupOrphan,
        setupId,
      };
      if (departed) {
        const unitLabel = firingUnit.shortName || firingUnit.unitName || firingUnit.callSign || firingUnitId;
        const pointLabel = point?.name || pointId;
        association.overlayEdge = createEdge(unitNodeId, pointNodeId, 'UNIT_FP_DEPARTED', setupOrphan, {
          id: `UNIT_FP_DEPARTED:${targetNode.id}:${unitNodeId}->${pointNodeId}`,
          departed: true,
          targetId: targetNode.id,
          label: `${unitLabel} ออกจาก ${pointLabel} แล้ว`,
        });
      }
      if (!targetAssociations.has(targetNode.id)) targetAssociations.set(targetNode.id, []);
      targetAssociations.get(targetNode.id).push(association);
    });
  });

  positions
    .filter((position) => String(position?.type || '').toUpperCase() === 'TARGET')
    .forEach((position) => {
      const positionId = entityId(position?.id);
      if (!positionId) return;
      addUniqueNode(nodes, nodeById, createNode({
        id: `tgt:position:${positionId}`,
        type: 'TGT',
        entityId: positionId,
        label: position.targetNumber || position.label || `TGT ${positionId}`,
        subtitle: `${formatGrid(position.easting, position.northing)} · ALT ${valueText(position.altitude)}`,
        data: position,
        createdAt: position.createdAt,
        manual: true,
        unlinked: true,
        details: [
          { label: 'SOURCE', value: 'MANUAL TARGET' },
          { label: 'LABEL', value: position.label },
          { label: 'GRID', value: formatGrid(position.easting, position.northing) },
          { label: 'ALT', value: position.altitude },
        ],
      }));
    });

  const typeOrder = new Map(ENTITY_TYPES.map((type, index) => [type, index]));
  nodes.sort((left, right) => {
    const typeDiff = (typeOrder.get(left.type) ?? 99) - (typeOrder.get(right.type) ?? 99);
    if (typeDiff) return typeDiff;
    return left.label.localeCompare(right.label, 'th', { numeric: true, sensitivity: 'base' });
  });

  const counts = Object.fromEntries(ENTITY_TYPES.map((type) => [
    type,
    nodes.filter((node) => node.type === type && !node.orphan).length,
  ]));
  counts.UNLINKED = nodes.filter((node) => node.unlinked && node.type === 'TGT').length;
  counts.ORPHAN = nodes.filter((node) => node.orphan).length;

  return {
    nodes,
    edges,
    targetAssociations,
    counts,
    orphanIds: [...orphanIds],
  };
}

function applyEntityNodeDismissals(model = {}, dismissedNodeKeys = []) {
  const dismissed = new Set(rows(dismissedNodeKeys).map(entityId).filter(Boolean));
  if (!dismissed.size) return model;
  const hiddenIds = new Set(rows(model.nodes)
    .filter((node) => node?.orphan && dismissed.has(entityId(node.id)))
    .map((node) => entityId(node.id)));
  if (!hiddenIds.size) return model;
  const nodes = rows(model.nodes).filter((node) => !hiddenIds.has(entityId(node.id)));
  const visibleIds = new Set(nodes.map((node) => entityId(node.id)));
  const edges = rows(model.edges).filter((edge) => visibleIds.has(entityId(edge.from)) && visibleIds.has(entityId(edge.to)));
  const targetAssociations = new Map();
  (model.targetAssociations instanceof Map ? model.targetAssociations : new Map()).forEach((associations, targetNodeId) => {
    if (!visibleIds.has(entityId(targetNodeId))) return;
    targetAssociations.set(targetNodeId, rows(associations).filter((association) => (
      visibleIds.has(entityId(association.targetNodeId))
      && visibleIds.has(entityId(association.pointNodeId))
      && (!association.unitNodeId || visibleIds.has(entityId(association.unitNodeId)))
    )));
  });
  const counts = Object.fromEntries(ENTITY_TYPES.map((type) => [
    type,
    nodes.filter((node) => node.type === type && !node.orphan).length,
  ]));
  counts.UNLINKED = nodes.filter((node) => node.unlinked && node.type === 'TGT').length;
  counts.ORPHAN = nodes.filter((node) => node.orphan).length;
  return {
    ...model,
    nodes,
    edges,
    targetAssociations,
    counts,
    orphanIds: rows(model.orphanIds).filter((id) => !hiddenIds.has(entityId(id))),
  };
}

export {
  ENTITY_TYPES,
  applyEntityNodeDismissals,
  buildEntityRelationshipModel,
  formatGrid,
  isEntityNodeNew,
  findTargetAssociationForHistoryEvent,
  resolveEntityActiveId,
  resolveEntityAssociationPath,
  resolveEntitySelectionPath,
  targetAssociationKey,
};
