import React, { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import { useScenario } from '../../context/ScenarioContext';
import { useAuth } from '../../context/AuthContext';
import api from '../../utils/api';
import toast from 'react-hot-toast';
import { LocateFixed, Minus, Plus, EyeOff, PencilLine, Trash2 } from 'lucide-react';
import { expandScenarioGridCoord, expressRange10m, formatChargeCanonicalLabel, formatFiringUnitName, formatFuzeLabel, formatScenarioGridCoord, getSpecialInstructionValueList, missionDisplayName, normalizeScenarioGridInput, parseScenarioGridCoord, pol } from '../../utils/military';
import { FDC_CANVAS_FONT } from '../../styles/typography';
import { getYellowPalette, yellowWithAlpha } from '../../styles/yellowPalette';
import {
  DIMMED_FIRING_POINT_COLOR,
  OBSERVER_MARKER_COLOR,
  OBSERVER_MARKER_DOT_RADIUS,
  OBSERVER_MARKER_SHAPE,
  getObserverTrianglePoints,
  resolveDualFiringPointPlotColor,
} from '../../utils/firingChartMarkers';
import Modal from '../common/Modal';
import GridCoordinateInput from '../common/GridCoordinateInput';
import {
  clampFiringChartZoom,
  panFiringChartViewport,
  pinchFiringChartZoom,
  scaleFiringChartZoom,
} from '../../utils/firingChartViewport';

const GRID_SUBUNITS_PER_LINE = 100;
const MIN_GRID_COLUMNS = 4;
const MIN_GRID_ROWS = 4;
const TARGET_CELL_SIZE = 118;
const MIN_CELL_SIZE = 78;
const FIT_MARGIN_LINES = 1;
const SAFETY_FIT_MARGIN_LINES = 2;
const HIT_RADIUS_PX = 16;
const SAFETY_PREVIEW_HIT_RADIUS_PX = 5;
const PAN_DRAG_THRESHOLD_PX = 5;
const POLAR_BOX_WIDTH = 300;
const POLAR_BOX_HEIGHT = 126;
const EMPTY_UNIT_FORM = { firingUnitId: '', name: '', easting: '', northing: '', altitude: '' };
const EMPTY_OBSERVER_FORM = { callSign: '', name: '', shortName: '', easting: '', northing: '', altitude: '' };
const EMPTY_TARGET_FORM = {
  type: 'TARGET',
  label: '',
  targetNumber: '',
  fuze: '',
  charge: '',
  highAngle: false,
  easting: '',
  northing: '',
  altitude: '',
};

function missionTargetVisible(mission, respectStoredVisibility = true) {
  return !respectStoredVisibility || mission?.cff?.targetVisible !== false;
}

function missionHasTargetCoordinates(mission) {
  return mission?.cff?.targetEasting != null && mission?.cff?.targetNorthing != null;
}

function positionVisible(position, respectStoredVisibility = true) {
  return !respectStoredVisibility || position?.visible !== false;
}

function buildPositionEntity(position, options = {}) {
  if (!position || position.easting == null || position.northing == null) return null;
  const respectStoredVisibility = options.respectStoredVisibility !== false;
  return {
    id: `pos:${position.id}`,
    type: position.type,
    label: position.targetNumber || position.label,
    easting: position.easting,
    northing: position.northing,
    visible: positionVisible(position, respectStoredVisibility),
  };
}

function buildMissionTargetEntity(mission, options = {}) {
  const respectStoredVisibility = options.respectStoredVisibility !== false;
  if (!missionTargetVisible(mission, respectStoredVisibility) || !missionHasTargetCoordinates(mission)) return null;
  return {
    id: `tgt:${mission.id}`,
    type: 'TGT',
    label: missionDisplayName(mission),
    easting: mission.cff.targetEasting,
    northing: mission.cff.targetNorthing,
  };
}

function isScenarioPositionEntity(entity) {
  return String(entity?.id || '').startsWith('pos:');
}

function isCffTargetEntity(entity) {
  return String(entity?.id || '').startsWith('tgt:') && entity?.type === 'TGT';
}

function isManualTargetPositionEntity(entity) {
  return isScenarioPositionEntity(entity) && String(entity?.type || '').toUpperCase() === 'TARGET';
}

function isObserverEntity(entity) {
  return String(entity?.id || '').startsWith('ob:') && entity?.type === 'OB';
}

function isTextEntryEventTarget(target) {
  const tagName = String(target?.tagName || '').toLowerCase();
  return target?.isContentEditable || ['input', 'textarea', 'select'].includes(tagName);
}

function clampCanvasPoint(value, min, max) {
  return Math.max(min, Math.min(value, max));
}

function snapPanUnits(value) {
  if (!Number.isFinite(Number(value))) return 0;
  return Math.round(Number(value));
}

function getGridFrame(width, height, bounds = null) {
  const pad = Math.max(22, Math.min(46, Math.round(Math.min(width, height) * 0.035)));
  const innerWidth = Math.max(120, width - pad * 2);
  const innerHeight = Math.max(120, height - pad * 2);
  const requiredColumns = bounds?.requiredColumns ?? MIN_GRID_COLUMNS;
  const requiredRows = bounds?.requiredRows ?? MIN_GRID_ROWS;
  const naturalColumns = Math.floor(innerWidth / TARGET_CELL_SIZE) + 1;
  const naturalRows = Math.floor(innerHeight / TARGET_CELL_SIZE) + 1;
  const columns = Math.max(MIN_GRID_COLUMNS, naturalColumns, requiredColumns);
  const rows = Math.max(MIN_GRID_ROWS, naturalRows, requiredRows);
  const fitCellSize = Math.min(
    innerWidth / Math.max(1, columns - 1),
    innerHeight / Math.max(1, rows - 1),
  );
  const isAutoExpanded = requiredColumns > naturalColumns || requiredRows > naturalRows;
  const cellSize = isAutoExpanded ? fitCellSize : Math.max(MIN_CELL_SIZE, fitCellSize);
  const gridWidth = cellSize * (columns - 1);
  const gridHeight = cellSize * (rows - 1);
  const startX = (width - gridWidth) / 2;
  const startY = (height - gridHeight) / 2;

  return {
    cellSize,
    gridWidth,
    gridHeight,
    startX,
    startY,
    columns,
    rows,
    requiredColumns,
    requiredRows,
    pad,
    originEastingOffset: bounds?.originEastingOffset ?? 0,
    originNorthingOffset: bounds?.originNorthingOffset ?? 0,
  };
}

function getPointOffsetUnits(value, baseValue) {
  const point = expandScenarioGridCoord(value);
  const base = expandScenarioGridCoord(baseValue);
  if (!Number.isFinite(point) || !Number.isFinite(base)) return null;
  return (point - base) / GRID_SUBUNITS_PER_LINE;
}

function getChartFitBounds(scenario, missions, selectedPoint = null, dragState = null, hoverInfo = null, entityOptions = {}) {
  if (!scenario) return null;
  const offsets = [];

  function addPoint(easting, northing) {
    const eastingOffset = getPointOffsetUnits(easting, scenario.llhcEasting);
    const northingOffset = getPointOffsetUnits(northing, scenario.llhcNorthing);
    if (!Number.isFinite(eastingOffset) || !Number.isFinite(northingOffset)) return;
    offsets.push({ eastingOffset, northingOffset });
  }

  for (const entity of collectChartEntities(scenario, missions, entityOptions)) {
    addPoint(entity.easting, entity.northing);
  }

  for (const mission of (missions || [])) {
    const missionLineOrigin = getMissionLineFiringPoint(scenario, mission);
    if (missionLineOrigin) addPoint(missionLineOrigin.easting, missionLineOrigin.northing);
  }

  if (selectedPoint) {
    addPoint(selectedPoint.eastingMeters, selectedPoint.northingMeters);
  }

  if (dragState?.from) {
    addPoint(dragState.from.easting, dragState.from.northing);
  }

  if (hoverInfo?.targetEntity) {
    addPoint(hoverInfo.targetEntity.easting, hoverInfo.targetEntity.northing);
  }

  if (offsets.length === 0) {
    return {
      requiredColumns: MIN_GRID_COLUMNS,
      requiredRows: MIN_GRID_ROWS,
      hasOutOfOriginBounds: false,
    };
  }

  const maxEastingOffset = Math.max(0, ...offsets.map((point) => point.eastingOffset));
  const maxNorthingOffset = Math.max(0, ...offsets.map((point) => point.northingOffset));
  const hasOutOfOriginBounds = offsets.some((point) => point.eastingOffset < 0 || point.northingOffset < 0);

  return {
    requiredColumns: Math.max(MIN_GRID_COLUMNS, Math.ceil(maxEastingOffset) + FIT_MARGIN_LINES + 1),
    requiredRows: Math.max(MIN_GRID_ROWS, Math.ceil(maxNorthingOffset) + FIT_MARGIN_LINES + 1),
    hasOutOfOriginBounds,
  };
}

function getFitBoundsFromOffsets(offsets, marginLines = FIT_MARGIN_LINES, options = {}) {
  const validOffsets = offsets.filter((point) => (
    Number.isFinite(point?.eastingOffset) && Number.isFinite(point?.northingOffset)
  ));
  const includeOrigin = options.includeOrigin !== false;

  if (validOffsets.length === 0) {
    return {
      requiredColumns: MIN_GRID_COLUMNS,
      requiredRows: MIN_GRID_ROWS,
      hasOutOfOriginBounds: false,
      originEastingOffset: 0,
      originNorthingOffset: 0,
    };
  }

  const eastingOffsets = validOffsets.map((point) => point.eastingOffset);
  const northingOffsets = validOffsets.map((point) => point.northingOffset);
  if (includeOrigin) {
    eastingOffsets.push(0);
    northingOffsets.push(0);
  }
  const minEastingOffset = Math.min(...eastingOffsets);
  const maxEastingOffset = Math.max(...eastingOffsets);
  const minNorthingOffset = Math.min(...northingOffsets);
  const maxNorthingOffset = Math.max(...northingOffsets);
  const originEastingOffset = Math.floor(minEastingOffset) - marginLines;
  const originNorthingOffset = Math.floor(minNorthingOffset) - marginLines;
  const eastExtent = Math.ceil(maxEastingOffset) + marginLines;
  const northExtent = Math.ceil(maxNorthingOffset) + marginLines;

  return {
    requiredColumns: Math.max(MIN_GRID_COLUMNS, eastExtent - originEastingOffset + 1),
    requiredRows: Math.max(MIN_GRID_ROWS, northExtent - originNorthingOffset + 1),
    hasOutOfOriginBounds: includeOrigin && validOffsets.some((point) => point.eastingOffset < 0 || point.northingOffset < 0),
    originEastingOffset,
    originNorthingOffset,
  };
}

function getSafetyDiagramPoints(diagramInput) {
  if (!diagramInput) return [];
  const polygonsList = Array.isArray(diagramInput) ? diagramInput : diagramInput.polygons;
  const points = [];

  (polygonsList || []).forEach((polygon) => {
    const corners = Array.isArray(polygon) ? polygon : polygon?.corners;
    (corners || []).forEach((corner) => {
      if (corner?.easting != null && corner?.northing != null) points.push(corner);
    });
  });

  if (!Array.isArray(diagramInput)) {
    [...(diagramInput.outline || []), ...(diagramInput.separators || [])].forEach((segment) => {
      const from = segment?.from || segment?.[0];
      const to = segment?.to || segment?.[1];
      if (from?.easting != null && from?.northing != null) points.push(from);
      if (to?.easting != null && to?.northing != null) points.push(to);
    });
  }

  return points;
}

function getHipShootOverlayPoints(overlay) {
  if (!overlay) return [];
  const points = [];
  for (const ref of (overlay.refs || [])) {
    if (ref?.easting != null && ref?.northing != null) {
      points.push({ easting: ref.easting, northing: ref.northing });
    }
  }
  if (overlay.solution?.easting != null && overlay.solution?.northing != null) {
    points.push({ easting: overlay.solution.easting, northing: overlay.solution.northing });
  }
  return points;
}

function getTpq36OverlayPoints(overlay) {
  const points = [];
  for (const point of (overlay?.points || [])) {
    if (point?.easting != null && point?.northing != null) {
      points.push({ easting: point.easting, northing: point.northing });
    }
    if (point?.target?.easting != null && point?.target?.northing != null) {
      points.push({ easting: point.target.easting, northing: point.target.northing });
    }
  }
  return points;
}

function getSafetyFitBounds(scenario, safetyCorners = [], safetyDiagram = null, safetyGtlLine = null, options = {}) {
  if (!scenario) return null;
  const offsets = [];

  function addPoint(easting, northing) {
    const eastingOffset = getPointOffsetUnits(easting, scenario.llhcEasting);
    const northingOffset = getPointOffsetUnits(northing, scenario.llhcNorthing);
    if (!Number.isFinite(eastingOffset) || !Number.isFinite(northingOffset)) return;
    offsets.push({ eastingOffset, northingOffset });
  }

  const gtlFrom = safetyGtlLine?.from;
  const gtlTo = safetyGtlLine?.to;
  if (gtlFrom?.easting != null && gtlFrom?.northing != null) {
    addPoint(gtlFrom.easting, gtlFrom.northing);
  }
  if (gtlTo?.easting != null && gtlTo?.northing != null) {
    addPoint(gtlTo.easting, gtlTo.northing);
  }

  const shouldFitFiringUnits = !options.safetyPreviewMode
    || !Array.isArray(options.safetyPreviewEntityTypes)
    || options.safetyPreviewEntityTypes.map((item) => String(item)).includes('FU');
  if (!gtlFrom && shouldFitFiringUnits) {
    for (const unit of (scenario.firingUnits || [])) {
      if (unit.easting == null || unit.northing == null) continue;
      addPoint(unit.easting, unit.northing);
    }
  }

  if (options.includeChartEntities) {
    const chartEntities = options.safetyPreviewMode
      ? collectSafetyPreviewEntities(scenario, options.missions || [], {
        fpIndexById: options.safetyPreviewFpIndexById,
        cffIndexByMissionId: options.safetyPreviewCffIndexByMissionId,
        entityTypes: options.safetyPreviewEntityTypes,
        showFiringPoints: options.safetyPreviewShowFiringPoints,
        hiddenEntityIds: options.hiddenEntityIds,
        respectStoredVisibility: options.respectStoredVisibility,
      })
      : collectChartEntities(scenario, options.missions || [], {
        hiddenEntityIds: options.hiddenEntityIds,
        respectStoredVisibility: options.respectStoredVisibility,
      });
    for (const entity of chartEntities) {
      addPoint(entity.easting, entity.northing);
    }
  }

  for (const corner of (safetyCorners || [])) {
    addPoint(corner.easting, corner.northing);
  }

  for (const corner of (scenario.safetyConfig?.corners || [])) {
    addPoint(corner.easting, corner.northing);
  }

  for (const point of getSafetyDiagramPoints(safetyDiagram)) {
    addPoint(point.easting, point.northing);
  }

  for (const point of getHipShootOverlayPoints(options.hipShootOverlay)) {
    addPoint(point.easting, point.northing);
  }

  for (const point of getTpq36OverlayPoints(options.tpq36BurstOverlay)) {
    addPoint(point.easting, point.northing);
  }

  return getFitBoundsFromOffsets(offsets, SAFETY_FIT_MARGIN_LINES, { includeOrigin: false });
}

function drawSubGrid(ctx, frame) {
  // Pick largest subdivision count where pixel spacing >= 14px
  const MIN_PX = 14;
  const subs = [10, 5, 2].find(n => frame.cellSize / n >= MIN_PX) ?? 0;
  if (!subs) return;

  ctx.save();
  ctx.strokeStyle = 'rgba(70,100,45,0.40)';
  ctx.lineWidth = 0.5;
  ctx.setLineDash([2, 4]);

  const yTop    = frame.startY;
  const yBottom = frame.startY + frame.gridHeight;
  const xLeft   = frame.startX;
  const xRight  = frame.startX + frame.gridWidth;

  for (let col = 0; col < frame.columns - 1; col++) {
    for (let s = 1; s < subs; s++) {
      const x = frame.startX + (col + s / subs) * frame.cellSize;
      if (x < xLeft || x > xRight) continue;
      ctx.beginPath();
      ctx.moveTo(x, yTop);
      ctx.lineTo(x, yBottom);
      ctx.stroke();
    }
  }

  for (let row = 0; row < frame.rows - 1; row++) {
    for (let s = 1; s < subs; s++) {
      const y = frame.startY + frame.gridHeight - (row + s / subs) * frame.cellSize;
      if (y < yTop || y > yBottom) continue;
      ctx.beginPath();
      ctx.moveTo(xLeft, y);
      ctx.lineTo(xRight, y);
      ctx.stroke();
    }
  }

  ctx.setLineDash([]);
  ctx.restore();
}

const SAFETY_PAD = 42; // equal padding all 4 sides for four-side grid line labels

function applySafetyZoom(frame, zoom, canvasWidth, canvasHeight) {
  const zoomedCellSize = frame.cellSize * zoom;
  const availW = canvasWidth  - SAFETY_PAD * 2;
  const availH = canvasHeight - SAFETY_PAD * 2;
  // floor (not ceil) so grid never overflows the padding; min 2 lines so at least 1 cell shows
  const columns = Math.max(2, Math.floor(availW / zoomedCellSize) + 1);
  const rows    = Math.max(2, Math.floor(availH / zoomedCellSize) + 1);
  const gridWidth  = zoomedCellSize * (columns - 1);
  const gridHeight = zoomedCellSize * (rows    - 1);
  const extraColumns = Math.max(0, columns - (frame.requiredColumns ?? columns));
  const extraRows = Math.max(0, rows - (frame.requiredRows ?? rows));
  return {
    ...frame,
    cellSize: zoomedCellSize,
    columns,
    rows,
    gridWidth,
    gridHeight,
    startX: SAFETY_PAD,
    startY: SAFETY_PAD,
    pad: SAFETY_PAD,
    originEastingOffset: (frame.originEastingOffset ?? 0) - Math.floor(extraColumns / 2),
    originNorthingOffset: (frame.originNorthingOffset ?? 0) - Math.floor(extraRows / 2),
  };
}

function applyLockedSafetyPreviewZoomFrame(frame, zoom, canvasWidth, canvasHeight) {
  const zoomedCellSize = frame.cellSize * zoom;
  // Full padded viewport — used only to decide how many lines fit, not as the grid box.
  const viewportWidth = Math.max(1, canvasWidth - SAFETY_PAD * 2);
  const viewportHeight = Math.max(1, canvasHeight - SAFETY_PAD * 2);
  const columns = Math.max(2, Math.floor(viewportWidth / zoomedCellSize) + 1);
  const rows = Math.max(2, Math.floor(viewportHeight / zoomedCellSize) + 1);
  // Grid box must be an exact cell multiple so bottom-anchored points/labels line up with
  // the top-anchored drawn grid lines (see worldToCanvas / drawGrid). Re-center the leftover.
  const gridWidth = zoomedCellSize * (columns - 1);
  const gridHeight = zoomedCellSize * (rows - 1);
  const extraColumns = Math.max(0, columns - (frame.requiredColumns ?? columns));
  const extraRows = Math.max(0, rows - (frame.requiredRows ?? rows));

  return {
    ...frame,
    cellSize: zoomedCellSize,
    columns,
    rows,
    gridWidth,
    gridHeight,
    startX: SAFETY_PAD + Math.max(0, (viewportWidth - gridWidth) / 2),
    startY: SAFETY_PAD + Math.max(0, (viewportHeight - gridHeight) / 2),
    pad: SAFETY_PAD,
    fixedViewportFrame: true,
    originEastingOffset: (frame.originEastingOffset ?? 0) - Math.floor(extraColumns / 2),
    originNorthingOffset: (frame.originNorthingOffset ?? 0) - Math.floor(extraRows / 2),
  };
}

function getGridLabelBase(value) {
  const digits = String(Math.abs(Math.trunc(Number(value) || 0)));
  if (digits.length >= 2) return Number(digits.slice(0, 2));
  return Number(digits || 0);
}

function getGridLineLabel(baseValue, offsetUnits) {
  const expanded = expandScenarioGridCoord(baseValue) ?? 0;
  return String(Math.trunc(expanded / GRID_SUBUNITS_PER_LINE + offsetUnits)).padStart(2, '0');
}

function getScenarioGridLineFraction(value) {
  const expanded = expandScenarioGridCoord(value) ?? 0;
  return ((expanded % GRID_SUBUNITS_PER_LINE) + GRID_SUBUNITS_PER_LINE) % GRID_SUBUNITS_PER_LINE / GRID_SUBUNITS_PER_LINE;
}

function alignFrameToScenarioGrid(frame, scenario, panOffset = { e: 0, n: 0 }) {
  return {
    ...frame,
    originEastingOffset: (frame.originEastingOffset ?? 0) + (panOffset.e ?? 0) - getScenarioGridLineFraction(scenario.llhcEasting),
    originNorthingOffset: (frame.originNorthingOffset ?? 0) + (panOffset.n ?? 0) - getScenarioGridLineFraction(scenario.llhcNorthing),
  };
}

function formatGridCoordinate(baseValue, offsetUnits) {
  const expanded = expandScenarioGridCoord(baseValue) + offsetUnits * GRID_SUBUNITS_PER_LINE;
  return formatScenarioGridCoord(expanded, baseValue);
}

function getGridPointDetails(pointerX, pointerY, scenario, frame) {
  const xWithinGrid = clampCanvasPoint(pointerX, frame.startX, frame.startX + frame.gridWidth) - frame.startX;
  const yWithinGrid = clampCanvasPoint(pointerY, frame.startY, frame.startY + frame.gridHeight) - frame.startY;

  const eastingUnits = (frame.originEastingOffset ?? 0) + (xWithinGrid / frame.cellSize);
  const northingUnits = (frame.originNorthingOffset ?? 0) + ((frame.gridHeight - yWithinGrid) / frame.cellSize);
  const eastingMeters = expandScenarioGridCoord(scenario.llhcEasting) + eastingUnits * GRID_SUBUNITS_PER_LINE;
  const northingMeters = expandScenarioGridCoord(scenario.llhcNorthing) + northingUnits * GRID_SUBUNITS_PER_LINE;

  return {
    pointerX,
    pointerY,
    eastingUnits,
    northingUnits,
    eastingMeters,
    northingMeters,
    eastingLabel: formatGridCoordinate(scenario.llhcEasting, eastingUnits),
    northingLabel: formatGridCoordinate(scenario.llhcNorthing, northingUnits),
  };
}

function computePolarData(fromPoint, toPoint) {
  const polar = pol(fromPoint.easting, fromPoint.northing, toPoint.easting, toPoint.northing);
  if (!polar) return { distanceMeters: 0, directionMils: 0, deflection: null };
  const { distanceMeters, directionMils } = polar;
  const hasUnitLayData = ['FU', 'FP'].includes(fromPoint.type) && Number.isFinite(fromPoint.azimuthOfLay);
  const baseDeflection = Number.isFinite(fromPoint.deflection) ? fromPoint.deflection : 3200;
  const deflection = hasUnitLayData
    ? Math.round((((baseDeflection + (fromPoint.azimuthOfLay - directionMils)) % 6400) + 6400) % 6400)
    : null;
  return { distanceMeters, directionMils, deflection };
}

function getPointerPosition(event, frameRect, chartSize) {
  return {
    x: ((event.clientX - frameRect.left) / frameRect.width) * chartSize.width,
    y: ((event.clientY - frameRect.top) / frameRect.height) * chartSize.height,
  };
}

function getChartRenderSize(rect, safetyMode = false) {
  const minWidth = safetyMode ? 220 : 640;
  const minHeight = safetyMode ? 180 : 360;
  return {
    width: Math.max(minWidth, Math.round(rect.width)),
    height: Math.max(minHeight, Math.round(rect.height)),
  };
}

function collectChartEntities(scenario, missions, options = {}) {
  const entities = [];
  const hiddenEntityIds = options.hiddenEntityIds instanceof Set
    ? options.hiddenEntityIds
    : new Set((options.hiddenEntityIds || []).map(String));
  const respectStoredVisibility = options.respectStoredVisibility !== false;

  for (const unit of (scenario.firingUnits || [])) {
    if (unit.easting == null || unit.northing == null) continue;
    if (hiddenEntityIds.has(`fu:${unit.id}`)) continue;
    entities.push({
      id: `fu:${unit.id}`,
      type: 'FU',
      label: formatFiringUnitName(unit),
      azimuthOfLay: unit.azimuthOfLay,
      deflection: unit.deflection,
      easting: unit.easting,
      northing: unit.northing,
    });
  }

  for (const observer of (scenario.observers || [])) {
    if (observer.easting == null || observer.northing == null) continue;
    if (hiddenEntityIds.has(`ob:${observer.id}`)) continue;
    entities.push({
      id: `ob:${observer.id}`,
      type: 'OB',
      label: observer.callSign,
      easting: observer.easting,
      northing: observer.northing,
    });
  }

  for (const pos of (scenario.positions || [])) {
    const entity = buildPositionEntity(pos, { respectStoredVisibility });
    if (!entity || !entity.visible) continue;
    if (hiddenEntityIds.has(entity.id)) continue;
    entities.push(entity);
  }

  for (const mission of (missions || [])) {
    const entity = buildMissionTargetEntity(mission, { respectStoredVisibility });
    if (entity && hiddenEntityIds.has(entity.id)) continue;
    if (entity) entities.push(entity);
  }

  return entities;
}

function findPreviewEntityById(scenario, missions, entityId, options = {}) {
  const id = String(entityId || '');
  if (!id) return null;
  const hiddenEntityIds = options.hiddenEntityIds instanceof Set
    ? options.hiddenEntityIds
    : new Set((options.hiddenEntityIds || []).map(String));
  if (hiddenEntityIds.has(id)) return null;
  if (id.startsWith('pos:')) {
    const positionId = id.replace(/^pos:/, '');
    const position = (scenario?.positions || []).find((item) => String(item.id) === positionId);
    return buildPositionEntity(position, options);
  }
  if (id.startsWith('tgt:')) {
    const missionId = id.replace(/^tgt:/, '');
    const mission = (missions || []).find((item) => String(item.id) === missionId);
    return buildMissionTargetEntity(mission, options);
  }
  return collectChartEntities(scenario, missions, options).find((entity) => entity.id === id) || null;
}

function collectSafetyPreviewEntities(scenario, missions, options = {}) {
  const fpIndexById = options.fpIndexById || {};
  const allowedTypes = Array.isArray(options.entityTypes)
    ? new Set(options.entityTypes.map((item) => String(item)))
    : null;
  const allowType = (type) => !allowedTypes || allowedTypes.has(String(type));
  const entities = collectChartEntities(scenario, missions, {
    hiddenEntityIds: options.hiddenEntityIds,
    respectStoredVisibility: options.respectStoredVisibility,
  }).filter((entity) => allowType(entity.type)).map((entity) => {
    if (entity.type !== 'TGT') return entity;
    const missionId = String(entity.id || '').replace(/^tgt:/, '');
    const mission = (missions || []).find((item) => String(item.id) === missionId);
    return {
      ...entity,
      label: mission?.cff?.targetNumber || mission?.targetNumber || entity.label,
    };
  });

  if (options.showFiringPoints !== false && allowType('FP')) for (const point of (scenario?.firingPoints || [])) {
    if (point.easting == null || point.northing == null) continue;
    const index = fpIndexById[String(point.id)];
    entities.push({
      id: `fp:${point.id}`,
      type: 'FP',
      label: index ? `#${index}` : point.name || 'FP',
      previewIndex: index,
      firingPointId: point.id,
      firingUnitId: point.firingUnitId,
      azimuthOfLay: point.azimuthOfLay,
      deflection: point.deflection,
      easting: point.easting,
      northing: point.northing,
    });
  }

  return entities;
}

function getMissionLineSetups(scenario, mission) {
  const missionId = mission?.id == null ? '' : String(mission.id);
  const setups = [];
  const seenKeys = new Set();

  function addSetup(setup) {
    if (!setup) return;
    const key = [
      setup.id || '',
      setup.missionId || missionId,
      setup.firingPointId || '',
    ].join(':');
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    setups.push(setup);
  }

  (mission?.firingPointSetups || []).forEach(addSetup);
  (scenario?.missionFiringPointSetups || [])
    .filter((setup) => String(setup?.missionId || '') === missionId)
    .forEach(addSetup);

  return setups;
}

function getSetupUpdatedTime(setup) {
  return new Date(setup?.updatedAt || setup?.savedAt || setup?.createdAt || 0).getTime() || 0;
}

function getFireOrderFiringPointId(mission) {
  if (!mission?.fireOrder) return '';
  return [
    mission.fireOrder?.computationSnapshot?.controls?.firingPointId,
    mission.fireOrder?.computationSetup?.firingPointId,
    mission.fireOrder?.controls?.firingPointId,
    mission.fireOrder?.firingPointId,
  ].find((value) => value != null && value !== '') || '';
}

function getSetupFiringPointId(setup) {
  return setup?.computationSnapshot?.controls?.firingPointId
    || setup?.computedData?.config?.firingPointId
    || setup?.firingPointId
    || '';
}

function getMissionLineFiringPoint(scenario, mission) {
  const firingPoints = scenario?.firingPoints || [];
  const setups = getMissionLineSetups(scenario, mission)
    .sort((a, b) => getSetupUpdatedTime(b) - getSetupUpdatedTime(a));
  const firingPointIds = [
    getFireOrderFiringPointId(mission),
    ...setups.map(getSetupFiringPointId),
    mission?.computedData?.config?.firingPointId,
  ];

  for (const firingPointId of firingPointIds) {
    if (!firingPointId) continue;
    const point = firingPoints.find((item) => String(item.id) === String(firingPointId));
    if (point?.easting != null && point?.northing != null) return point;
  }

  return null;
}

function worldToCanvas(easting, northing, llhcE, llhcN, frame, options = {}) {
  const baseE = expandScenarioGridCoord(llhcE);
  const baseN = expandScenarioGridCoord(llhcN);
  const pointE = expandScenarioGridCoord(easting);
  const pointN = expandScenarioGridCoord(northing);
  const inset = 12;
  const eastingUnits = ((pointE - baseE) / GRID_SUBUNITS_PER_LINE) - (frame.originEastingOffset ?? 0);
  const northingUnits = ((pointN - baseN) / GRID_SUBUNITS_PER_LINE) - (frame.originNorthingOffset ?? 0);
  const x = frame.startX + eastingUnits * frame.cellSize;
  const y = frame.startY + frame.gridHeight - northingUnits * frame.cellSize;
  if (!options.clamp) {
    return { x, y };
  }

  return {
    x: clampCanvasPoint(x, frame.startX + inset, frame.startX + frame.gridWidth - inset),
    y: clampCanvasPoint(y, frame.startY + inset, frame.startY + frame.gridHeight - inset),
  };
}

function drawGrid(ctx, scenario, width, height, bounds = null, frameOverride = null) {
  const { llhcEasting: llhcE, llhcNorthing: llhcN } = scenario;
  const frame = frameOverride || getGridFrame(width, height, bounds);
  const gridFontSize = Math.max(11, Math.min(18, Math.round(frame.cellSize * 0.13)));
  const smallFontSize = Math.max(11, Math.min(15, Math.round(frame.cellSize * 0.11)));

  const gridLabelIndices = (lineCount, labels) => {
    if (lineCount <= 1) return [0];
    ctx.font = FDC_CANVAS_FONT.numeric(gridFontSize, 500);
    const widestLabel = Math.max(1, ...labels.map(label => ctx.measureText(label).width));
    const minimumGap = Math.max(1, Math.ceil((widestLabel + 6) / frame.cellSize));
    const intervalCount = Math.floor((lineCount - 1) / minimumGap);
    if (intervalCount < 1) return [Math.round((lineCount - 1) / 2)];
    return Array.from({ length: intervalCount + 1 }, (_, index) => (
      Math.round((index * (lineCount - 1)) / intervalCount)
    ));
  };
  const eastingLabels = Array.from({ length: frame.columns }, (_, index) => (
    getGridLineLabel(llhcE, (frame.originEastingOffset ?? 0) + index)
  ));
  const northingLabels = Array.from({ length: frame.rows }, (_, index) => (
    getGridLineLabel(llhcN, (frame.originNorthingOffset ?? 0) + index)
  ));
  const visibleEastingLabels = new Set(gridLabelIndices(frame.columns, eastingLabels));
  const visibleNorthingLabels = new Set(gridLabelIndices(frame.rows, northingLabels));

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = '#0A1308';
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = '#070F05';
  ctx.fillRect(frame.startX, frame.startY, frame.gridWidth, frame.gridHeight);

  ctx.strokeStyle = '#1A2A14';
  ctx.lineWidth = 1;
  for (let i = 0; i < frame.columns; i++) {
    const x = frame.startX + i * frame.cellSize;
    ctx.beginPath();
    ctx.moveTo(x, frame.startY);
    ctx.lineTo(x, frame.startY + frame.gridHeight);
    ctx.stroke();
  }
  for (let i = 0; i < frame.rows; i++) {
    const y = frame.startY + i * frame.cellSize;
    ctx.beginPath();
    ctx.moveTo(frame.startX, y);
    ctx.lineTo(frame.startX + frame.gridWidth, y);
    ctx.stroke();
  }

  ctx.strokeStyle = '#2A3D1C';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(frame.startX, frame.startY, frame.gridWidth, frame.gridHeight);

  // Easting labels: bottom and top
  ctx.fillStyle = '#68785A';
  ctx.font = FDC_CANVAS_FONT.numeric(gridFontSize, 500);
  ctx.textAlign = 'center';
  for (let i = 0; i < frame.columns; i++) {
    if (!visibleEastingLabels.has(i)) continue;
    const x = frame.startX + i * frame.cellSize;
    const label = eastingLabels[i];
    ctx.textBaseline = 'top';
    ctx.fillText(label, x, frame.startY + frame.gridHeight + 8);
    ctx.textBaseline = 'bottom';
    ctx.fillText(label, x, frame.startY - 8);
  }

  // Northing labels: left and right
  ctx.textBaseline = 'middle';
  for (let i = 0; i < frame.rows; i++) {
    if (!visibleNorthingLabels.has(i)) continue;
    const y = frame.startY + frame.gridHeight - i * frame.cellSize;
    const label = northingLabels[i];
    ctx.textAlign = 'right';
    ctx.fillText(label, frame.startX - 8, y);
    ctx.textAlign = 'left';
    ctx.fillText(label, frame.startX + frame.gridWidth + 8, y);
  }

  ctx.fillStyle = getYellowPalette().value;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = FDC_CANVAS_FONT.heading(Math.max(13, gridFontSize), 700);
  ctx.fillText('↑ N', frame.startX + frame.gridWidth / 2, Math.max(18, frame.startY - gridFontSize - 12));

  ctx.strokeStyle = '#4A6320';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(frame.startX + frame.gridWidth - frame.cellSize * 2, frame.startY + frame.gridHeight + 28);
  ctx.lineTo(frame.startX + frame.gridWidth, frame.startY + frame.gridHeight + 28);
  ctx.stroke();
  ctx.fillStyle = '#4A6320';
  ctx.font = FDC_CANVAS_FONT.numeric(smallFontSize, 500);
  ctx.fillText('2 km', frame.startX + frame.gridWidth - frame.cellSize, frame.startY + frame.gridHeight + gridFontSize + smallFontSize + 17);

  if (bounds?.hasOutOfOriginBounds && !frame.fixedViewportFrame) {
    ctx.textAlign = 'left';
    ctx.fillStyle = getYellowPalette().accentHover;
    ctx.font = FDC_CANVAS_FONT.numeric(smallFontSize, 700);
    ctx.fillText('พิกัดบางจุดอยู่ต่ำกว่า/ซ้ายกว่า LLHC', frame.startX, Math.max(18, frame.startY - gridFontSize - smallFontSize - 18));
  }

  return frame;
}

function drawCrosshairObject(ctx, x, y, color, annotations = {}) {
  const {
    showDot = true,
    markerShape = 'CROSSHAIR',
    upperRight,
    upperRightFitCanvas = false,
    lowerRight,
    lowerLeft,
    upperLeft,
    highlight = false,
    fontScale = 1,
    upperLeftTight = false,
    labelColor = color,
    labelHaloColor = 'rgba(2,6,3,0.95)',
    labelHaloWidth = 0,
    glow = false,
    glowColor = color,
    glowBlur = 12,
  } = annotations;
  const safeFontScale = Number.isFinite(Number(fontScale)) ? Math.max(0.55, Math.min(1.75, Number(fontScale))) : 1;
  const fontSize = Math.max(8, Math.round(14 * safeFontScale));
  const lineGap = Math.max(10, Math.round(15 * safeFontScale));

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = highlight ? 2.4 : 1.75;
  if (glow) {
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = glowBlur;
  }

  if (markerShape === OBSERVER_MARKER_SHAPE) {
    const [top, bottomLeft, bottomRight] = getObserverTrianglePoints(x, y);
    ctx.beginPath();
    ctx.moveTo(top.x, top.y);
    ctx.lineTo(bottomLeft.x, bottomLeft.y);
    ctx.lineTo(bottomRight.x, bottomRight.y);
    ctx.closePath();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(x, y - 10);
    ctx.lineTo(x, y - 3);
    ctx.moveTo(x, y + 3);
    ctx.lineTo(x, y + 10);
    ctx.moveTo(x - 10, y);
    ctx.lineTo(x - 3, y);
    ctx.moveTo(x + 3, y);
    ctx.lineTo(x + 10, y);
    ctx.stroke();
  }

  if (showDot) {
    ctx.beginPath();
    ctx.arc(x, y, markerShape === OBSERVER_MARKER_SHAPE ? OBSERVER_MARKER_DOT_RADIUS : 1, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();

  ctx.font = FDC_CANVAS_FONT.numeric(fontSize, 700);
  ctx.fillStyle = labelColor;

  function drawLines(text, anchorX, anchorY, align, maxWidth) {
    if (!text) return;
    const lines = String(text).split('\n').filter(Boolean);
    ctx.textAlign = align;
    const startY = anchorY - ((lines.length - 1) * lineGap);
    lines.forEach((line, index) => {
      const lineY = startY + (index * lineGap);
      if (labelHaloWidth > 0) {
        ctx.save();
        ctx.strokeStyle = labelHaloColor;
        ctx.lineWidth = labelHaloWidth;
        ctx.lineJoin = 'round';
        ctx.miterLimit = 2;
        if (maxWidth) ctx.strokeText(line, anchorX, lineY, maxWidth);
        else ctx.strokeText(line, anchorX, lineY);
        ctx.restore();
      }
      ctx.fillStyle = labelColor;
      if (maxWidth) ctx.fillText(line, anchorX, lineY, maxWidth);
      else ctx.fillText(line, anchorX, lineY);
    });
  }

  if (upperRight) {
    if (upperRightFitCanvas) {
      const canvasWidth = ctx.canvas.width / Math.abs(ctx.getTransform().a || 1);
      const maxWidth = Math.max(40, canvasWidth - 12);
      const textWidth = Math.min(maxWidth, Math.max(...String(upperRight).split('\n').map((line) => ctx.measureText(line).width)));
      const labelX = Math.max(6, Math.min(x + 10, canvasWidth - textWidth - 6));
      const shiftedLeft = labelX < x + 10;
      const preferredY = y - 8 - (shiftedLeft ? lineGap : 0);
      const labelY = shiftedLeft && preferredY < fontSize + 4
        ? y + lineGap + 12
        : Math.max(fontSize + 4, preferredY);
      drawLines(upperRight, labelX, labelY, 'left', maxWidth);
    } else {
      drawLines(upperRight, x + 10, y - 8, 'left');
    }
  }

  if (lowerRight) {
    drawLines(lowerRight, x + 10, y + 12, 'left');
  }

  if (lowerLeft) {
    drawLines(lowerLeft, x - 10, y + 12, 'right');
  }

  if (upperLeft) {
    drawLines(upperLeft, upperLeftTight ? x - 2 : x - 22, y - 8, upperLeftTight ? 'right' : 'center');
  }
}

function formatChargeLabel(charge) {
  return formatChargeCanonicalLabel(charge);
}

function formatFuzePlotLabel(fuze) {
  const raw = String(fuze || '').trim();
  if (!raw) return null;
  if (raw.toUpperCase() === 'QUICK' || raw.toUpperCase() === 'Q') return formatFuzeLabel(raw);
  if (raw.toUpperCase() === 'TIME' || raw.toUpperCase() === 'TI') return formatFuzeLabel(raw);
  return `FUZE ${raw}`;
}

function isBravoFiringUnit(unit) {
  const tokens = [
    unit?.shortName,
    unit?.callSign,
    unit?.unitName,
    unit?.name,
  ].map((value) => String(value || '').trim().toUpperCase()).filter(Boolean);
  return tokens.some((token) => (
    token === 'B'
    || token === 'BRAVO'
    || token.startsWith('BRAVO ')
    || token.includes('ร้อย B')
  ));
}

function getFiringUnitPlotColor(unit, alpha = 1) {
  const yellow = getYellowPalette();
  const color = isBravoFiringUnit(unit) ? yellow.text : yellow.accent;
  return alpha >= 1 ? color : yellowWithAlpha(color, alpha);
}

const ACTIVE_HUB_FIRING_POINT_COLOR = '#a3e635';

function getFiringPointColorOverride(colorById, firingPointId) {
  if (!colorById || firingPointId == null) return null;
  const key = String(firingPointId);
  let color = null;
  if (colorById instanceof Map) {
    color = colorById.get(key) ?? colorById.get(firingPointId) ?? null;
  } else if (Object.prototype.hasOwnProperty.call(colorById, key)) {
    color = colorById[key];
  }
  return typeof color === 'string' && color.trim() ? color : null;
}

function getFiringPointUnitLabelOverride(labelById, firingPointId) {
  if (!labelById || firingPointId == null) return '';
  const key = String(firingPointId);
  const label = labelById instanceof Map
    ? labelById.get(key) ?? labelById.get(firingPointId)
    : labelById[key];
  return typeof label === 'string' ? label.trim() : '';
}

function getMissionTargetPlotColor(alpha = 1) {
  return alpha >= 1 ? '#ff6666' : `rgba(255,102,102,${alpha})`;
}

function makeIdSet(value) {
  if (Array.isArray(value)) return new Set(value.map((item) => String(item)));
  if (value == null || value === '') return new Set();
  return new Set([String(value)]);
}

function selectedChartLabelStyle(isSelected, labelScale = 1) {
  return { fontScale: labelScale };
}

function drawPositions(ctx, scenario, missions, frame, options = {}) {
  const { llhcEasting: llhcE, llhcNorthing: llhcN, positions, firingUnits, observers } = scenario;
  const drawMissionLines = options.drawMissionLines !== false;
  const hoverEntityId = options.hoverEntityId || '';
  const hoverPulseOn = Boolean(options.hoverPulseOn);
  const labelScale = options.labelScale ?? 1;
  const selectedEntityId = options.selectedEntityId || '';
  const hiddenEntityIds = options.hiddenEntityIds instanceof Set
    ? options.hiddenEntityIds
    : new Set((options.hiddenEntityIds || []).map(String));
  const respectStoredVisibility = options.respectStoredVisibility !== false;
  const activeMissionId = options.activeMissionId == null ? '' : String(options.activeMissionId);
  const highlightedMissionIds = makeIdSet(options.highlightedMissionId);
  const staticHighlightedMissionIds = makeIdSet(options.staticHighlightedMissionId);
  const selectedMissionIds = makeIdSet(options.selectedMissionIds);
  const allowedTypes = Array.isArray(options.entityTypes)
    ? new Set(options.entityTypes.map((item) => String(item)))
    : null;
  const allowType = (type) => !allowedTypes || allowedTypes.has(String(type));

  if (allowType('FU')) for (const unit of (firingUnits || [])) {
    if (unit.easting == null || unit.northing == null) continue;
    if (hiddenEntityIds.has(`fu:${unit.id}`)) continue;
    const { x, y } = worldToCanvas(unit.easting, unit.northing, llhcE, llhcN, frame);
    const isSelectedEntity = selectedEntityId === `fu:${unit.id}`;
    drawCrosshairObject(ctx, x, y, getFiringUnitPlotColor(unit), {
      upperRight: formatFiringUnitName(unit),
      lowerLeft: unit.altitude != null ? `${Math.round(unit.altitude)}` : null,
      highlight: isSelectedEntity,
      ...selectedChartLabelStyle(isSelectedEntity, labelScale),
    });
  }

  if (allowType('OB')) for (const observer of (observers || [])) {
    if (observer.easting == null || observer.northing == null) continue;
    if (hiddenEntityIds.has(`ob:${observer.id}`)) continue;
    const { x, y } = worldToCanvas(observer.easting, observer.northing, llhcE, llhcN, frame);
    const isSelectedEntity = selectedEntityId === `ob:${observer.id}`;
    drawCrosshairObject(ctx, x, y, OBSERVER_MARKER_COLOR, {
      markerShape: OBSERVER_MARKER_SHAPE,
      upperRight: observer.shortName || observer.callSign,
      lowerLeft: observer.altitude != null ? `${Math.round(observer.altitude)}` : null,
      highlight: isSelectedEntity,
      ...selectedChartLabelStyle(isSelectedEntity, labelScale),
    });
  }

  if (allowType('GP') || allowType('OP') || allowType('KP') || allowType('TARGET')) for (const pos of (positions || [])) {
    if (!allowType(pos.type)) continue;
    if (!positionVisible(pos, respectStoredVisibility)) continue;
    if (hiddenEntityIds.has(`pos:${pos.id}`)) continue;
    if (pos.easting == null || pos.northing == null) continue;
    const { x, y } = worldToCanvas(pos.easting, pos.northing, llhcE, llhcN, frame);
    const targetNotes = [formatChargeLabel(pos.charge), pos.highAngle ? 'ยญ.' : null].filter(Boolean).join('\n');
    const isSelectedEntity = selectedEntityId === `pos:${pos.id}`;
    drawCrosshairObject(ctx, x, y, '#ff6666', {
      upperRight: pos.targetNumber || pos.label,
      lowerRight: pos.fuze || null,
      lowerLeft: pos.altitude != null ? `${Math.round(pos.altitude)}` : null,
      upperLeft: targetNotes || null,
      highlight: isSelectedEntity,
      ...selectedChartLabelStyle(isSelectedEntity, labelScale),
    });
  }

  if (allowType('TGT')) for (const mission of (missions || [])) {
    if (!missionTargetVisible(mission, respectStoredVisibility) || !missionHasTargetCoordinates(mission)) continue;
    if (hiddenEntityIds.has(`tgt:${mission.id}`)) continue;
    const { targetEasting, targetNorthing } = mission.cff;
    const { x: tx, y: ty } = worldToCanvas(targetEasting, targetNorthing, llhcE, llhcN, frame);
    const missionFiringPoint = getMissionLineFiringPoint(scenario, mission);
    const missionFiringUnit = (firingUnits || []).find((unit) => (
      unit.id === mission.cff?.firingUnit?.id
      && !hiddenEntityIds.has(`fu:${unit.id}`)
      && unit.easting != null
      && unit.northing != null
    ));
    const fallbackGtlOrigin = (positions || []).find((p) => positionVisible(p) && p.easting != null && p.northing != null);
    const gtlOrigin = missionFiringPoint || missionFiringUnit || fallbackGtlOrigin;
    const missionObserver = (observers || []).find((observer) => (
      observer.id === mission.cff?.observer?.id
      && !hiddenEntityIds.has(`ob:${observer.id}`)
      && observer.easting != null
      && observer.northing != null
    ));
    const observerOrigin = missionObserver || (observers || []).find((observer) => (
      !hiddenEntityIds.has(`ob:${observer.id}`)
      && observer.easting != null
      && observer.northing != null
    ));

    if (drawMissionLines && gtlOrigin) {
      const { x: gx, y: gy } = worldToCanvas(gtlOrigin.easting, gtlOrigin.northing, llhcE, llhcN, frame);
      ctx.strokeStyle = '#cc333388';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (drawMissionLines && observerOrigin) {
      const { x: ox, y: oy } = worldToCanvas(observerOrigin.easting, observerOrigin.northing, llhcE, llhcN, frame);
      ctx.strokeStyle = '#3366cc88';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 5]);
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const targetFuze = formatFuzePlotLabel(mission.cff?.fuze);
    const targetAltitude = mission.cff?.targetAltitude != null ? `${Math.round(mission.cff.targetAltitude)}` : null;
    const chargeUsed = formatChargeLabel(mission.fireOrder?.lotChgEffect || mission.fireOrder?.lotChgAdj || null);
    const highAngle = getSpecialInstructionValueList(mission.fireOrder?.specialInstructions).includes('HIGH_ANGLE')
      ? 'ยญ.'
      : null;
    const targetNumber = mission.cff?.targetNumber || mission.targetNumber || missionDisplayName(mission);
    const isSelectedEntity = selectedEntityId === `tgt:${mission.id}`;
    const isSelectedMission = activeMissionId === String(mission.id);
    const isDualSelectedMission = selectedMissionIds.has(String(mission.id));
    const isHighlightedMission = hoverEntityId === `tgt:${mission.id}` || highlightedMissionIds.has(String(mission.id));
    const isStaticHighlightedMission = staticHighlightedMissionIds.has(String(mission.id));
    const isBrightPulse = isHighlightedMission && hoverPulseOn;
    const shouldShowFullTargetData = isDualSelectedMission || isSelectedMission || isHighlightedMission || isStaticHighlightedMission || isSelectedEntity;
    const targetColor = isDualSelectedMission
      ? '#ff304f'
      : getMissionTargetPlotColor(
          isHighlightedMission
            ? (hoverPulseOn ? 1 : 0.32)
            : isSelectedEntity
              ? 1
              : isStaticHighlightedMission
                ? 0.68
                : isSelectedMission ? 1 : 0.32
        );
    drawCrosshairObject(ctx, tx, ty, targetColor, {
      upperRight: targetNumber,
      lowerRight: shouldShowFullTargetData ? targetFuze : null,
      lowerLeft: shouldShowFullTargetData ? targetAltitude : null,
      upperLeft: shouldShowFullTargetData ? [chargeUsed, highAngle].filter(Boolean).join('\n') : null,
      highlight: isDualSelectedMission || isBrightPulse || isSelectedEntity,
      glow: isDualSelectedMission,
      glowColor: 'rgba(255,48,79,0.98)',
      glowBlur: 14,
      labelColor: isDualSelectedMission ? '#ff8294' : targetColor,
      labelHaloColor: isDualSelectedMission ? 'rgba(45,0,8,0.98)' : 'rgba(2,6,3,0.95)',
      labelHaloWidth: isDualSelectedMission ? 2 : 0,
      ...selectedChartLabelStyle(isSelectedEntity, labelScale),
    });
  }
}

function drawFiringPointRecords(ctx, scenario, frame, options = {}) {
  const { llhcEasting: llhcE, llhcNorthing: llhcN, firingPoints, firingUnits } = scenario;
  const fpIndexById = options.safetyPreviewFpIndexById || {};
  const hoverEntityId = options.hoverEntityId || '';
  const hoverPulseOn = Boolean(options.hoverPulseOn);
  const labelScale = options.labelScale ?? 1;
  const selectedEntityId = options.selectedEntityId || '';
  const highlightedFiringPointIds = makeIdSet(options.highlightedFiringPointId);

  function firingUnitPlotLabel(unit) {
    const shortName = String(unit?.shortName || '').trim();
    if (shortName) return shortName;
    const callSign = String(unit?.callSign || '').trim();
    if (callSign) return callSign.length > 1 ? callSign.slice(0, 1).toUpperCase() : callSign.toUpperCase();
    return String(unit?.unitName || 'FU').trim();
  }

  for (const [pointIndex, point] of (firingPoints || []).entries()) {
    if (point.easting == null || point.northing == null) continue;
    const unit = (firingUnits || []).find((item) => String(item.id) === String(point.firingUnitId));
    const hasExplicitHubActivePoint = Boolean(options.singleActiveFiringPointMode)
      && !options.dualFiringPointMode;
    const isActive = options.dualFiringPointMode
      ? highlightedFiringPointIds.has(String(point.id))
      : hasExplicitHubActivePoint
        ? Boolean(options.activeFiringPointId) && String(options.activeFiringPointId) === String(point.id)
        : unit?.activeFiringPointId && String(unit.activeFiringPointId) === String(point.id);
    const isSelectedEntity = selectedEntityId === `fp:${point.id}`;
    const isHighlightedPoint = hoverEntityId === `fp:${point.id}` || highlightedFiringPointIds.has(String(point.id));
    const colorOverride = getFiringPointColorOverride(options.firingPointColorById, point.id);
    const fallbackPlotColor = getFiringUnitPlotColor(
      unit,
      isSelectedEntity ? 1 : isHighlightedPoint ? (hoverPulseOn ? 1 : 0.34) : isActive ? 1 : options.dualFiringPointMode ? 0.72 : 0.34
    );
    const plotColor = hasExplicitHubActivePoint
      ? (isActive ? ACTIVE_HUB_FIRING_POINT_COLOR : DIMMED_FIRING_POINT_COLOR)
      : options.dualFiringPointMode
        ? resolveDualFiringPointPlotColor({ isActive, colorOverride, fallbackColor: fallbackPlotColor })
        : colorOverride || fallbackPlotColor;
    const { x, y } = worldToCanvas(point.easting, point.northing, llhcE, llhcN, frame);
    const previewIndex = fpIndexById[String(point.id)];
    const firingPointSequence = previewIndex || pointIndex + 1;
    const contextUnitLabel = getFiringPointUnitLabelOverride(options.firingPointUnitLabelById, point.id);
    const activeUnitLabel = options.dualFiringPointMode
      ? contextUnitLabel
      : hasExplicitHubActivePoint
        ? contextUnitLabel
        : contextUnitLabel || formatFiringUnitName(unit);
    drawCrosshairObject(ctx, x, y, plotColor, {
      upperLeft: hasExplicitHubActivePoint
        ? String(firingPointSequence)
        : previewIndex ? String(previewIndex) : firingUnitPlotLabel(unit),
      upperLeftTight: true,
      upperRight: isActive ? activeUnitLabel : null,
      upperRightFitCanvas: isActive,
      lowerLeft: (isActive || (!hasExplicitHubActivePoint && isSelectedEntity)) && point.altitude != null
        ? `${Math.round(point.altitude)}`
        : null,
      highlight: (isHighlightedPoint && hoverPulseOn) || isSelectedEntity,
      ...selectedChartLabelStyle(isSelectedEntity, labelScale),
    });
  }
}

function drawPolarSelection(ctx, scenario, frame, polarSelection) {
  if (!polarSelection?.from || !polarSelection?.to) return;

  const { llhcEasting: llhcE, llhcNorthing: llhcN } = scenario;
  const from = worldToCanvas(polarSelection.from.easting, polarSelection.from.northing, llhcE, llhcN, frame);
  const to = worldToCanvas(polarSelection.to.easting, polarSelection.to.northing, llhcE, llhcN, frame);

  ctx.strokeStyle = '#7A9A3A';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
  ctx.setLineDash([]);

  for (const point of [from, to]) {
    ctx.strokeStyle = '#7A9A3A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(point.x, point.y, 10, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawDragArrow(ctx, scenario, frame, dragState) {
  if (!dragState?.from || !dragState?.cursor) return;

  const { llhcEasting: llhcE, llhcNorthing: llhcN } = scenario;
  const from = worldToCanvas(dragState.from.easting, dragState.from.northing, llhcE, llhcN, frame);
  const to = dragState.cursor;
  const angle = Math.atan2(to.y - from.y, to.x - from.x);
  const headSize = 12;

  ctx.strokeStyle = '#7A9A3A';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 5]);
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.beginPath();
  ctx.moveTo(to.x, to.y);
  ctx.lineTo(to.x - headSize * Math.cos(angle - Math.PI / 6), to.y - headSize * Math.sin(angle - Math.PI / 6));
  ctx.moveTo(to.x, to.y);
  ctx.lineTo(to.x - headSize * Math.cos(angle + Math.PI / 6), to.y - headSize * Math.sin(angle + Math.PI / 6));
  ctx.stroke();
}

function drawSelectedPoint(ctx, scenario, selectedPoint, frame) {
  if (!selectedPoint) return;
  const { llhcEasting: llhcE, llhcNorthing: llhcN } = scenario;
  const { x, y } = worldToCanvas(selectedPoint.eastingMeters, selectedPoint.northingMeters, llhcE, llhcN, frame);
  const label = `${selectedPoint.eastingLabel} ${selectedPoint.northingLabel}`;
  const labelX = x + 10;
  const labelY = y - 12;

  const yellow = getYellowPalette();
  ctx.strokeStyle = yellow.focus;
  ctx.fillStyle = yellow.accent;
  ctx.lineWidth = 1.75;

  ctx.beginPath();
  ctx.arc(x, y, 3, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(x, y - 11);
  ctx.lineTo(x, y - 4);
  ctx.moveTo(x, y + 4);
  ctx.lineTo(x, y + 11);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x - 11, y);
  ctx.lineTo(x - 4, y);
  ctx.moveTo(x + 4, y);
  ctx.lineTo(x + 11, y);
  ctx.stroke();

  ctx.save();
  ctx.font = FDC_CANVAS_FONT.numeric(12, 700);
  ctx.textBaseline = 'middle';
  const labelPaddingX = 6;
  const labelWidth = Math.ceil(ctx.measureText(label).width) + labelPaddingX * 2;
  const labelHeight = 16;
  const labelRectX = labelX - labelPaddingX;
  const labelRectY = labelY - labelHeight / 2;

  ctx.fillStyle = 'rgba(7, 13, 5, 0.96)';
  ctx.fillRect(labelRectX, labelRectY, labelWidth, labelHeight);
  ctx.strokeStyle = yellow.border;
  ctx.strokeRect(labelRectX, labelRectY, labelWidth, labelHeight);

  ctx.fillStyle = yellow.value;
  ctx.textAlign = 'left';
  ctx.fillText(label, labelX, labelY);
  ctx.restore();
}

function getFloatingFormPosition(chartSize, selectedPointCanvas) {
  const formWidth = 420;
  const formHeight = 68;
  const fallbackX = chartSize.width - formWidth - 18;
  const fallbackY = 18;

  if (!selectedPointCanvas) {
    return { left: fallbackX, top: fallbackY, width: formWidth };
  }

  const preferRight = selectedPointCanvas.x + 18;
  const preferLeft = selectedPointCanvas.x - formWidth - 18;
  const preferBelow = selectedPointCanvas.y + 18;
  const preferAbove = selectedPointCanvas.y - formHeight - 18;

  const left = preferRight + formWidth <= chartSize.width - 12
    ? preferRight
    : preferLeft >= 12
      ? preferLeft
      : clampCanvasPoint(selectedPointCanvas.x - formWidth / 2, 12, chartSize.width - formWidth - 12);

  const top = preferBelow + formHeight <= chartSize.height - 12
    ? preferBelow
    : preferAbove >= 12
      ? preferAbove
      : clampCanvasPoint(selectedPointCanvas.y - formHeight / 2, 12, chartSize.height - formHeight - 12);

  return { left, top, width: formWidth };
}

function distancePointToRect(point, rect) {
  const dx = Math.max(rect.left - point.x, 0, point.x - (rect.left + rect.width));
  const dy = Math.max(rect.top - point.y, 0, point.y - (rect.top + rect.height));
  return Math.hypot(dx, dy);
}

function getPolarOverlayAnchor(chartSize, fromCanvas, toCanvas) {
  const midX = (fromCanvas.x + toCanvas.x) / 2;
  const midY = (fromCanvas.y + toCanvas.y) / 2;
  const dx = toCanvas.x - fromCanvas.x;
  const dy = toCanvas.y - fromCanvas.y;
  const length = Math.hypot(dx, dy) || 1;
  const normalX = -dy / length;
  const normalY = dx / length;
  const halfNormalExtent = (Math.abs(normalX) * POLAR_BOX_WIDTH / 2) + (Math.abs(normalY) * POLAR_BOX_HEIGHT / 2);
  const offset = halfNormalExtent + 30;

  const buildCandidate = (sign) => {
    const centerX = midX + normalX * offset * sign;
    const centerY = midY + normalY * offset * sign;
    const left = clampCanvasPoint(centerX - POLAR_BOX_WIDTH / 2, 12, chartSize.width - POLAR_BOX_WIDTH - 12);
    const top = clampCanvasPoint(centerY - POLAR_BOX_HEIGHT / 2, 12, chartSize.height - POLAR_BOX_HEIGHT - 12);
    const rect = { left, top, width: POLAR_BOX_WIDTH, height: POLAR_BOX_HEIGHT };
    const rectCenterX = left + POLAR_BOX_WIDTH / 2;
    const rectCenterY = top + POLAR_BOX_HEIGHT / 2;
    const lineClearance = Math.abs((rectCenterX - midX) * normalX + (rectCenterY - midY) * normalY);
    const objectClearance = Math.min(
      distancePointToRect(fromCanvas, rect),
      distancePointToRect(toCanvas, rect),
    );
    return {
      anchorX: left,
      anchorY: top,
      score: lineClearance * 2 + objectClearance,
    };
  };

  const candidateA = buildCandidate(1);
  const candidateB = buildCandidate(-1);
  const chosen = candidateA.score >= candidateB.score ? candidateA : candidateB;

  return { anchorX: chosen.anchorX, anchorY: chosen.anchorY };
}

function drawWorldSegment(ctx, segment, llhcE, llhcN, frame) {
  const from = segment?.from || segment?.[0];
  const to = segment?.to || segment?.[1];
  if (!from || !to) return;
  const a = worldToCanvas(from.easting, from.northing, llhcE, llhcN, frame);
  const b = worldToCanvas(to.easting, to.northing, llhcE, llhcN, frame);
  if (![a.x, a.y, b.x, b.y].every(Number.isFinite)) return;
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
}

function drawSafetyGtlLine(ctx, segment, llhcE, llhcN, frame) {
  const from = segment?.from;
  const to = segment?.to;
  if (!from || !to) return;
  const a = worldToCanvas(from.easting, from.northing, llhcE, llhcN, frame);
  const b = worldToCanvas(to.easting, to.northing, llhcE, llhcN, frame);
  if (![a.x, a.y, b.x, b.y].every(Number.isFinite)) return;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.strokeStyle = 'rgba(96,165,250,0.92)';
  ctx.lineWidth = 1.4;
  ctx.setLineDash([7, 5]);
  ctx.stroke();
  ctx.setLineDash([]);

  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const head = 9;
  ctx.beginPath();
  ctx.moveTo(b.x, b.y);
  ctx.lineTo(b.x - Math.cos(angle - 0.45) * head, b.y - Math.sin(angle - 0.45) * head);
  ctx.moveTo(b.x, b.y);
  ctx.lineTo(b.x - Math.cos(angle + 0.45) * head, b.y - Math.sin(angle + 0.45) * head);
  ctx.strokeStyle = 'rgba(96,165,250,0.92)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  const labelX = (a.x + b.x) / 2;
  const labelY = (a.y + b.y) / 2 - 8;
  ctx.font = FDC_CANVAS_FONT.numeric(9, 700);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(147,197,253,0.95)';
  ctx.fillText('GTL', labelX, labelY);
  ctx.restore();
}

function drawSafetyDiagram(ctx, diagramInput, llhcE, llhcN, frame, options = {}) {
  const polygonsList = Array.isArray(diagramInput) ? diagramInput : diagramInput?.polygons;
  if (!polygonsList || polygonsList.length === 0) return;
  const showLabels = options.showLabels !== false;
  const opacity = Number.isFinite(Number(options.opacity)) ? Math.max(0, Math.min(1, Number(options.opacity))) : 1;

  const outline = Array.isArray(diagramInput) ? null : diagramInput?.outline;
  const separators = Array.isArray(diagramInput) ? null : diagramInput?.separators;
  const hasRenderSegments = Array.isArray(outline) && outline.length > 0;
  const items = polygonsList.map(p =>
    Array.isArray(p) ? { r0: null, r1: null, corners: p } : p
  );

  ctx.save();
  const allPts = [];

  items.forEach((item, itemIndex) => {
    const corners = item?.corners || [];
    if (corners.length < 4) return;
    const pts = corners.map(p => worldToCanvas(p.easting, p.northing, llhcE, llhcN, frame));
    if (pts.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y))) return;

    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fillStyle = `rgba(59,130,246,${0.12 * opacity})`;
    ctx.fill();
    if (!hasRenderSegments) {
      ctx.strokeStyle = `rgba(96,165,250,${0.88 * opacity})`;
      ctx.lineWidth = 1.25;
      ctx.stroke();
    }

    if (showLabels) {
      const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
      const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
      ctx.font = FDC_CANVAS_FONT.numeric(9, 700);
      ctx.fillStyle = 'rgba(191,219,254,0.78)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(item.label || `BOX ${itemIndex + 1}`, cx, cy);
    }

    allPts.push(...pts);
  });

  if (hasRenderSegments) {
    ctx.beginPath();
    outline.forEach(segment => drawWorldSegment(ctx, segment, llhcE, llhcN, frame));
    ctx.strokeStyle = `rgba(96,165,250,${0.9 * opacity})`;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    if (Array.isArray(separators) && separators.length > 0) {
      ctx.beginPath();
      separators.forEach(segment => drawWorldSegment(ctx, segment, llhcE, llhcN, frame));
      ctx.strokeStyle = `rgba(191,219,254,${0.45 * opacity})`;
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }
  }

  if (showLabels && allPts.length) {
    const cx = allPts.reduce((s, p) => s + p.x, 0) / allPts.length;
    const cy = clampCanvasPoint(
      Math.min(...allPts.map(p => p.y)) - 10,
      frame.startY + 12,
      frame.startY + frame.gridHeight - 8
    );
    ctx.font = FDC_CANVAS_FONT.numeric(9, 700);
    ctx.fillStyle = 'rgba(96,165,250,0.65)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('GTL CORRIDOR', cx, cy);
    ctx.textAlign = 'left';
  }
  ctx.restore();
}

function drawSafetyZone(ctx, safetyConfig, llhcE, llhcN, frame, options = {}) {
  const corners = safetyConfig?.corners;
  if (!corners || corners.length < 3) return;
  const opacity = Number.isFinite(Number(options.opacity)) ? Math.max(0, Math.min(1, Number(options.opacity))) : 1;
  const variant = options.variant || 'default';
  const showLabels = options.showLabels !== false;
  const useDash = options.dashed !== false;
  const pts = corners.map(c => worldToCanvas(c.easting, c.northing, llhcE, llhcN, frame));
  if (pts.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y))) return;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  if (variant === 'soft-white') {
    const yellow = getYellowPalette();
    ctx.fillStyle = yellowWithAlpha(yellow.text, 0.08 * opacity);
    ctx.strokeStyle = yellowWithAlpha(yellow.value, 0.68 * opacity);
    ctx.lineWidth = 0.85;
  } else if (variant === 'light-green') {
    ctx.fillStyle = `rgba(190,242,100,${0.16 * opacity})`;
    ctx.strokeStyle = `rgba(190,242,100,${0.78 * opacity})`;
    ctx.lineWidth = 0.95;
  } else {
    ctx.fillStyle = `rgba(122,154,58,${0.10 * opacity})`;
    ctx.strokeStyle = `rgba(163,230,53,${0.65 * opacity})`;
    ctx.lineWidth = 1.5;
  }
  ctx.fill();
  if (useDash) ctx.setLineDash([6, 4]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Corner labels
  if (showLabels) {
    ctx.font = FDC_CANVAS_FONT.numeric(9, 700);
    ctx.fillStyle = variant === 'soft-white'
      ? yellowWithAlpha(getYellowPalette().value, 0.78 * opacity)
      : variant === 'light-green'
        ? `rgba(190,242,100,${0.78 * opacity})`
      : `rgba(163,230,53,${0.8 * opacity})`;
    pts.forEach((pt, i) => {
      const labelX = clampCanvasPoint(pt.x + 4, frame.startX + 8, frame.startX + frame.gridWidth - 8);
      const labelY = clampCanvasPoint(pt.y - 4, frame.startY + 11, frame.startY + frame.gridHeight - 8);
      ctx.fillText(corners[i].label || `C${i+1}`, labelX, labelY);
    });
  }

  // Center label
  if (showLabels) {
    const centerX = pts.reduce((s, p) => s + p.x, 0) / pts.length;
    const centerY = pts.reduce((s, p) => s + p.y, 0) / pts.length;
    ctx.font = FDC_CANVAS_FONT.numeric(9, 700);
    ctx.fillStyle = variant === 'soft-white'
      ? yellowWithAlpha(getYellowPalette().value, 0.55 * opacity)
      : variant === 'light-green'
        ? `rgba(190,242,100,${0.55 * opacity})`
      : `rgba(163,230,53,${0.55 * opacity})`;
    ctx.textAlign = 'center';
    ctx.fillText('SAFETY ZONE', centerX, centerY);
    ctx.textAlign = 'left';
  }
  ctx.restore();
}

function hipShootProjectedPoint(ref) {
  if (!ref || ref.backDirection == null) return null;
  const radians = Number(ref.backDirection) * ((2 * Math.PI) / 6400);
  const length = Number(ref.previewLengthUnits) || 250;
  return {
    easting: Number(ref.easting) + Math.sin(radians) * length,
    northing: Number(ref.northing) + Math.cos(radians) * length,
  };
}

function drawHipShootOverlay(ctx, overlay, llhcE, llhcN, frame) {
  if (!overlay) return;
  const refs = (overlay.refs || []).filter((ref) => (
    ref?.easting != null
    && ref?.northing != null
  ));
  if (!refs.length) return;

  ctx.save();
  refs.forEach((ref, index) => {
    const from = worldToCanvas(ref.easting, ref.northing, llhcE, llhcN, frame);
    const color = index === 0 ? '#67E8F9' : getYellowPalette().accent;

    if (ref.backDirection != null) {
      const toWorld = overlay.solution?.easting != null && overlay.solution?.northing != null
        ? overlay.solution
        : hipShootProjectedPoint(ref);
      if (toWorld) {
        const to = worldToCanvas(toWorld.easting, toWorld.northing, llhcE, llhcN, frame);
        ctx.strokeStyle = index === 0 ? 'rgba(103,232,249,0.88)' : getYellowPalette().focus;
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 5]);
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(to.x, to.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    drawCrosshairObject(ctx, from.x, from.y, color, {
      upperRight: ref.label || `REF ${index + 1}`,
      lowerRight: ref.backDirection == null ? null : `BD ${String(ref.backDirection).padStart(4, '0')}`,
      fontScale: 0.82,
    });
  });

  if (overlay.solution?.easting != null && overlay.solution?.northing != null) {
    const solution = worldToCanvas(overlay.solution.easting, overlay.solution.northing, llhcE, llhcN, frame);
    drawCrosshairObject(ctx, solution.x, solution.y, '#5EFF94', {
      upperRight: overlay.solution.label || 'HIP FP',
      lowerLeft: `${formatScenarioGridCoord(overlay.solution.easting, llhcE)} ${formatScenarioGridCoord(overlay.solution.northing, llhcN)}`,
      highlight: true,
      fontScale: 1,
      labelColor: '#ECFDF5',
      labelHaloWidth: 4,
    });
  }
  ctx.restore();
}

function drawTpq36BurstOverlay(ctx, overlay, llhcE, llhcN, frame) {
  const points = Array.isArray(overlay?.points) ? overlay.points : [];
  if (!points.length) return;

  ctx.save();
  points.forEach((point, index) => {
    if (point?.easting == null || point?.northing == null) return;
    const burst = worldToCanvas(point.easting, point.northing, llhcE, llhcN, frame);
    const target = point.target?.easting != null && point.target?.northing != null
      ? worldToCanvas(point.target.easting, point.target.northing, llhcE, llhcN, frame)
      : null;
    if (target) {
      ctx.strokeStyle = 'rgba(94,234,212,0.62)';
      ctx.lineWidth = 1.3;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(target.x, target.y);
      ctx.lineTo(burst.x, burst.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    drawCrosshairObject(ctx, burst.x, burst.y, '#5eead4', {
      upperRight: point.label || `TPQ ${index + 1}`,
      lowerRight: point.correction?.direction?.display || null,
      lowerLeft: point.correction?.range?.display || null,
      highlight: point.source === 'draft',
      fontScale: 0.74,
      labelColor: '#b5fff4',
      labelHaloColor: 'rgba(2,18,17,0.95)',
      labelHaloWidth: 2,
    });
  });
  ctx.restore();
}

export default function FiringChart({
  positionEditRequest = null,
  onPositionEditHandled = null,
  selectedPreviewEntityRequest = null,
  onSelectedPreviewEntityHandled = null,
  onSelectedPreviewEntityChange = null,
  safetyMode = false,
  safetyPreviewMode = false,
  safetyPreviewOverlayOpacity = 1,
  safetyPreviewShowCorridor = true,
  safetyPreviewAreaVariant = 'default',
  safetyPreviewLockViewport = false,
  safetyPreviewViewportKey = '',
  safetyPreviewInteractiveTools = false,
  safetyPreviewLabelScale = 1,
  safetyPreviewEntityTypes = null,
  safetyPreviewShowFiringPoints = true,
  dualFiringPointMode = false,
  singleActiveFiringPointMode = false,
  activeFiringPointId = null,
  safetyPreviewFpIndexById = null,
  firingPointColorById = null,
  firingPointUnitLabelById = null,
  safetyPreviewCffIndexByMissionId = null,
  safetyPreviewHighlightedFiringPointId = null,
  safetyPreviewHighlightedMissionId = null,
  safetyPreviewStaticHighlightedMissionId = null,
  safetyPreviewActiveMissionId = null,
  safetyPreviewSelectedMissionIds = null,
  tpq36BurstOverlay = null,
  visibilityPolicy = 'canonical',
  hiddenEntityIds = null,
  onHideEntity = null,
  onEditObserver = null,
  safetyCorners = [],
  safetyGtlLine = null,
  onSafetyCornerClick = null,
  safetyDiagram = null,
  hipShootOverlay = null,
  onDeleteMission = null,
  onEditMission = null,
  gridSelectionMode = false,
  onGridPointSelect = null,
  interactiveViewport = false,
  scenarioOverride = null,
  missionsOverride = null,
}) {
  const {
    scenario: contextScenario,
    missions: contextMissions,
    loadScenario,
  } = useScenario();
  const scenario = scenarioOverride || contextScenario;
  const missions = Array.isArray(missionsOverride) ? missionsOverride : contextMissions;
  const { user } = useAuth();
  const canvasRef = useRef(null);
  const frameRef = useRef(null);
  const hostRef = useRef(null);
  const wasFullscreenRef = useRef(false);
  const [showTargetCommentBox, setShowTargetCommentBox] = useState(false);
  const [showPositionCommentBox, setShowPositionCommentBox] = useState(false);
  const [showPositionEditModal, setShowPositionEditModal] = useState(false);
  const [showUnitModal, setShowUnitModal] = useState(false);
  const [unitModalType, setUnitModalType] = useState('firing-point');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [chartSize, setChartSize] = useState({ width: 1280, height: 720 });
  const [selectedPoint, setSelectedPoint] = useState(null);
  const [selectedEntity, setSelectedEntity] = useState(null);
  const [polarSelection, setPolarSelection] = useState(null);
  const [dragState, setDragState] = useState(null);
  const [hoverInfo, setHoverInfo] = useState(null);
  const hoverPulseOn = Boolean(safetyPreviewMode && (
    hoverInfo?.targetEntity?.type === 'FP'
    || hoverInfo?.targetEntity?.type === 'TGT'
    || safetyPreviewHighlightedFiringPointId != null
    || safetyPreviewHighlightedMissionId != null
  ));
  const [editingPositionId, setEditingPositionId] = useState(null);
  const [posForm, setPosForm] = useState(EMPTY_TARGET_FORM);
  const [unitForm, setUnitForm] = useState(EMPTY_UNIT_FORM);
  const [observerForm, setObserverForm] = useState(EMPTY_OBSERVER_FORM);
  const [savingUnit, setSavingUnit] = useState(false);
  const [hidingSelectedEntity, setHidingSelectedEntity] = useState(false);
  const entitiesRef = useRef([]);

  const canEdit = ['ADMIN', 'FDO', 'COMPUTER', 'HCO'].includes(user.role);
  const canModifyCffTarget = ['ADMIN', 'FDO', 'COMPUTER', 'HCO'].includes(user.role);
  const chartEntityOptions = useMemo(() => ({
    hiddenEntityIds: hiddenEntityIds instanceof Set
      ? hiddenEntityIds
      : new Set((hiddenEntityIds || []).map(String)),
    respectStoredVisibility: visibilityPolicy !== 'user',
  }), [hiddenEntityIds, visibilityPolicy]);

  const [safetyZoom, setSafetyZoom] = useState(1);
  const [safetyPanOffset, setSafetyPanOffset] = useState({ e: 0, n: 0 });
  const [isSafetyPanning, setIsSafetyPanning] = useState(false);
  const safetyPanDragRef = useRef(null);
  const safetySuppressClickRef = useRef(false);
  const safetyFitBoundsRef = useRef(null);
  const viewportPointersRef = useRef(new Map());
  const viewportGestureRef = useRef(null);
  const viewportSuppressClickRef = useRef(false);
  const isSafetyPreviewViewportLocked = safetyPreviewMode && safetyPreviewLockViewport;
  const canUseSafetyPreviewTools = safetyMode && safetyPreviewMode && safetyPreviewInteractiveTools;

  function getLockedSafetyFitBounds() {
    if (!safetyFitBoundsRef.current) {
      const fitCorners = isSafetyPreviewViewportLocked ? safetyCorners : [];
      const fitDiagram = isSafetyPreviewViewportLocked ? null : safetyDiagram;
      const fitGtlLine = isSafetyPreviewViewportLocked ? null : safetyGtlLine;
      safetyFitBoundsRef.current = getSafetyFitBounds(
        scenario,
        fitCorners,
        fitDiagram,
        fitGtlLine,
        {
          includeChartEntities: safetyPreviewMode,
          safetyPreviewMode,
          safetyPreviewFpIndexById,
          safetyPreviewCffIndexByMissionId,
          safetyPreviewEntityTypes,
          safetyPreviewShowFiringPoints,
          hipShootOverlay,
          tpq36BurstOverlay,
          missions,
          hiddenEntityIds: chartEntityOptions.hiddenEntityIds,
          respectStoredVisibility: chartEntityOptions.respectStoredVisibility,
        }
      );
    }
    return safetyFitBoundsRef.current;
  }

  useEffect(() => {
    const cornerCount = (safetyCorners || []).length;
    if (!safetyMode || cornerCount === 0 || cornerCount === 4) {
      safetyFitBoundsRef.current = null;
      setSafetyPanOffset({ e: 0, n: 0 });
    }
  }, [
    safetyMode,
    safetyPreviewMode,
    safetyPreviewLockViewport,
    safetyCorners?.length,
    scenario?.id,
    isSafetyPreviewViewportLocked ? safetyPreviewViewportKey : safetyDiagram,
    isSafetyPreviewViewportLocked ? null : safetyGtlLine,
    missions,
    safetyPreviewFpIndexById,
    safetyPreviewCffIndexByMissionId,
    hipShootOverlay,
    tpq36BurstOverlay,
    chartEntityOptions,
  ]);

  useEffect(() => {
    if (!interactiveViewport) return;
    setSafetyZoom(1);
    setSafetyPanOffset({ e: 0, n: 0 });
    viewportPointersRef.current.clear();
    viewportGestureRef.current = null;
    viewportSuppressClickRef.current = false;
  }, [interactiveViewport, scenario?.id]);

  // Wheel / trackpad pinch zoom. The Observer chart also exposes visible button controls.
  useEffect(() => {
    if (!safetyMode && !interactiveViewport) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    function onWheel(e) {
      e.preventDefault();
      const normalizedDelta = e.deltaMode === 1 ? e.deltaY * 40 : e.deltaY;
      const sensitivity = e.ctrlKey ? 0.012 : 0.0012;
      if (interactiveViewport) {
        setSafetyZoom((previous) => clampFiringChartZoom(previous * Math.exp(-normalizedDelta * sensitivity)));
      } else {
        setSafetyZoom(prev => Math.max(0.25, Math.min(10, prev * Math.exp(-normalizedDelta * sensitivity))));
      }
    }
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [interactiveViewport, safetyMode]);

  function resetPositionForm() {
    setPosForm(EMPTY_TARGET_FORM);
  }

  function resetUnitForm() {
    setUnitForm({ ...EMPTY_UNIT_FORM, firingUnitId: scenario?.firingUnits?.[0]?.id || '' });
  }

  function resetObserverForm() {
    setObserverForm(EMPTY_OBSERVER_FORM);
  }

  function syncSelectedPointFromCoords(nextEastingInput, nextNorthingInput) {
    if (!scenario || !selectedPoint) return;

    const nextEastingMeters = parseScenarioGridCoord(nextEastingInput, scenario.llhcEasting);
    const nextNorthingMeters = parseScenarioGridCoord(nextNorthingInput, scenario.llhcNorthing);
    if (!Number.isFinite(nextEastingMeters) || !Number.isFinite(nextNorthingMeters)) return;

    setSelectedPoint((prev) => (prev ? {
      ...prev,
      eastingMeters: nextEastingMeters,
      northingMeters: nextNorthingMeters,
      eastingLabel: formatScenarioGridCoord(nextEastingMeters, scenario.llhcEasting),
      northingLabel: formatScenarioGridCoord(nextNorthingMeters, scenario.llhcNorthing),
    } : prev));
  }


  function buildPositionPayload() {
    return {
      type: posForm.type,
      label: posForm.label.trim(),
      targetNumber: posForm.targetNumber.trim(),
      fuze: posForm.fuze.trim(),
      charge: posForm.charge.trim(),
      highAngle: Boolean(posForm.highAngle),
      easting: parseScenarioGridCoord(posForm.easting, scenario.llhcEasting),
      northing: parseScenarioGridCoord(posForm.northing, scenario.llhcNorthing),
      altitude: Number(posForm.altitude) || 0,
    };
  }

  function getCurrentChartBounds() {
    return getChartFitBounds(scenario, missions, selectedPoint, dragState, null, chartEntityOptions);
  }

  function getCurrentGridFrame() {
    const baseFrame = getGridFrame(chartSize.width, chartSize.height, getCurrentChartBounds());
    if (interactiveViewport) {
      return alignFrameToScenarioGrid(
        applySafetyZoom(baseFrame, safetyZoom, chartSize.width, chartSize.height),
        scenario,
        safetyPanOffset,
      );
    }
    return alignFrameToScenarioGrid(baseFrame, scenario);
  }

  function getCurrentSafetyGridFrame(bounds = getLockedSafetyFitBounds()) {
    const baseFrame = getGridFrame(chartSize.width, chartSize.height, bounds);
    const zoomedFrame = isSafetyPreviewViewportLocked
      ? applyLockedSafetyPreviewZoomFrame(baseFrame, safetyZoom, chartSize.width, chartSize.height)
      : applySafetyZoom(baseFrame, safetyZoom, chartSize.width, chartSize.height);
    return alignFrameToScenarioGrid(zoomedFrame, scenario, safetyPanOffset);
  }

  function getCurrentInteractionGridFrame() {
    return canUseSafetyPreviewTools ? getCurrentSafetyGridFrame() : getCurrentGridFrame();
  }

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !scenario) return;

    const dpr = window.devicePixelRatio || 1;
    const pixelWidth = Math.max(1, Math.round(chartSize.width * dpr));
    const pixelHeight = Math.max(1, Math.round(chartSize.height * dpr));
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    const cssWidth = `${chartSize.width}px`;
    const cssHeight = `${chartSize.height}px`;
    if (canvas.style.width !== cssWidth) canvas.style.width = cssWidth;
    if (canvas.style.height !== cssHeight) canvas.style.height = cssHeight;

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, chartSize.width, chartSize.height);

    if (safetyMode) {
      const overlayOpacityValue = Number(safetyPreviewOverlayOpacity);
      const previewOverlayOpacity = safetyPreviewMode && Number.isFinite(overlayOpacityValue)
        ? Math.max(0, Math.min(1, overlayOpacityValue))
        : 1;
      const labelScaleValue = Number(safetyPreviewLabelScale);
      const previewLabelScale = safetyPreviewMode && Number.isFinite(labelScaleValue)
        ? Math.max(0.55, Math.min(1.25, labelScaleValue))
        : 1;
      const bounds = getLockedSafetyFitBounds();
      const pannedFrame = getCurrentSafetyGridFrame(bounds);
      const frame = drawGrid(ctx, scenario, chartSize.width, chartSize.height, bounds, pannedFrame);
      drawSubGrid(ctx, frame);

      const { llhcEasting: llhcE, llhcNorthing: llhcN, firingUnits } = scenario;
      if (!safetyPreviewMode) {
        for (const unit of (firingUnits || [])) {
          if (unit.easting == null || unit.northing == null) continue;
          const { x, y } = worldToCanvas(unit.easting, unit.northing, llhcE, llhcN, frame);
          drawCrosshairObject(ctx, x, y, getFiringUnitPlotColor(unit), {
            upperRight: formatFiringUnitName(unit),
            lowerLeft: unit.altitude != null ? `${Math.round(unit.altitude)}` : null,
          });
        }
      }

      // Live corners
      const corners = safetyCorners || [];
      const useMinimalSafetyArea = safetyPreviewMode
        && (safetyPreviewAreaVariant === 'soft-white' || safetyPreviewAreaVariant === 'light-green');
      if (corners.length === 4) {
        drawSafetyZone(ctx, { corners }, llhcE, llhcN, frame, {
          opacity: previewOverlayOpacity,
          variant: safetyPreviewMode ? safetyPreviewAreaVariant : 'default',
          dashed: !useMinimalSafetyArea,
          showLabels: !useMinimalSafetyArea,
        });
        if (!safetyPreviewMode) {
          drawSafetyGtlLine(ctx, safetyGtlLine, llhcE, llhcN, frame);
        }
      } else if (corners.length > 0) {
        const pts = corners.map(c => worldToCanvas(c.easting, c.northing, llhcE, llhcN, frame));
        // Dashed lines between placed corners
        ctx.save();
        ctx.strokeStyle = 'rgba(163,230,53,0.5)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.stroke();
        ctx.setLineDash([]);
        // Corner dots + labels
        pts.forEach((pt, i) => {
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 5, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(163,230,53,0.85)';
          ctx.fill();
          ctx.font = FDC_CANVAS_FONT.numeric(9, 700);
          ctx.fillStyle = 'rgba(163,230,53,0.9)';
          ctx.fillText(`C${i + 1}`, pt.x + 7, pt.y - 4);
        });
        ctx.restore();
      }
      const hasSafetyDiagram = Array.isArray(safetyDiagram)
        ? safetyDiagram.length >= 1
        : safetyDiagram?.polygons?.length >= 1;
      if (hasSafetyDiagram && (!safetyPreviewMode || safetyPreviewShowCorridor)) {
        drawSafetyDiagram(ctx, safetyDiagram, llhcE, llhcN, frame, {
          showLabels: !safetyPreviewMode,
          opacity: previewOverlayOpacity,
        });
      }
      if (safetyPreviewMode) {
        const hoverEntityId = hoverInfo?.targetEntity?.id || '';
        entitiesRef.current = collectSafetyPreviewEntities(scenario, missions, {
          fpIndexById: safetyPreviewFpIndexById,
          cffIndexByMissionId: safetyPreviewCffIndexByMissionId,
          entityTypes: safetyPreviewEntityTypes,
          showFiringPoints: safetyPreviewShowFiringPoints,
          hiddenEntityIds: chartEntityOptions.hiddenEntityIds,
          respectStoredVisibility: chartEntityOptions.respectStoredVisibility,
        });
        drawPositions(ctx, scenario, missions, frame, {
          drawMissionLines: false,
          safetyPreviewCffIndexByMissionId,
          hoverEntityId,
          hoverPulseOn,
          labelScale: previewLabelScale,
          selectedEntityId: selectedEntity?.id || '',
          activeMissionId: safetyPreviewActiveMissionId,
          highlightedMissionId: safetyPreviewHighlightedMissionId,
          staticHighlightedMissionId: safetyPreviewStaticHighlightedMissionId,
          selectedMissionIds: safetyPreviewSelectedMissionIds,
          entityTypes: safetyPreviewEntityTypes,
          hiddenEntityIds: chartEntityOptions.hiddenEntityIds,
          respectStoredVisibility: chartEntityOptions.respectStoredVisibility,
        });
        if (safetyPreviewShowFiringPoints) {
          drawFiringPointRecords(ctx, scenario, frame, {
            safetyPreviewFpIndexById,
            hoverEntityId,
            hoverPulseOn,
            labelScale: previewLabelScale,
            selectedEntityId: selectedEntity?.id || '',
            highlightedFiringPointId: safetyPreviewHighlightedFiringPointId,
            firingPointColorById,
            firingPointUnitLabelById,
            dualFiringPointMode,
            singleActiveFiringPointMode,
            activeFiringPointId,
          });
        }
        drawHipShootOverlay(ctx, hipShootOverlay, llhcE, llhcN, frame);
        drawTpq36BurstOverlay(ctx, tpq36BurstOverlay, llhcE, llhcN, frame);
        if (safetyPreviewInteractiveTools) {
          drawPolarSelection(ctx, scenario, frame, polarSelection);
          drawDragArrow(ctx, scenario, frame, dragState);
          drawSelectedPoint(ctx, scenario, selectedPoint, frame);
        }
      }
      return;
    }

    const bounds = getChartFitBounds(scenario, missions, selectedPoint, dragState, null, chartEntityOptions);
    const pannedFrame = getCurrentGridFrame();
    const frame = drawGrid(ctx, scenario, chartSize.width, chartSize.height, bounds, pannedFrame);
    entitiesRef.current = collectChartEntities(scenario, missions, chartEntityOptions);
    drawSafetyZone(ctx, scenario.safetyConfig, scenario.llhcEasting, scenario.llhcNorthing, frame);
    drawPositions(ctx, scenario, missions, frame, {
      selectedEntityId: selectedEntity?.id || '',
      hiddenEntityIds: chartEntityOptions.hiddenEntityIds,
      respectStoredVisibility: chartEntityOptions.respectStoredVisibility,
    });
    drawPolarSelection(ctx, scenario, frame, polarSelection);
    drawDragArrow(ctx, scenario, frame, dragState);
    drawSelectedPoint(ctx, scenario, selectedPoint, frame);
  }, [
    scenario,
    missions,
    chartSize,
    selectedPoint,
    polarSelection,
    dragState,
    safetyMode,
    safetyPreviewMode,
    safetyCorners,
    safetyGtlLine,
    safetyZoom,
    safetyPanOffset,
    safetyDiagram,
    safetyPreviewOverlayOpacity,
    safetyPreviewShowCorridor,
    safetyPreviewAreaVariant,
    safetyPreviewLockViewport,
    safetyPreviewViewportKey,
    safetyPreviewInteractiveTools,
    safetyPreviewLabelScale,
    safetyPreviewEntityTypes,
    safetyPreviewShowFiringPoints,
    dualFiringPointMode,
    singleActiveFiringPointMode,
    activeFiringPointId,
    safetyPreviewFpIndexById,
    firingPointColorById,
    firingPointUnitLabelById,
    safetyPreviewCffIndexByMissionId,
    safetyPreviewHighlightedFiringPointId,
    safetyPreviewHighlightedMissionId,
    safetyPreviewStaticHighlightedMissionId,
    safetyPreviewActiveMissionId,
    safetyPreviewSelectedMissionIds,
    selectedEntity?.id,
    hoverInfo?.targetEntity?.id,
    hoverPulseOn,
    hipShootOverlay,
    tpq36BurstOverlay,
    chartEntityOptions,
    interactiveViewport,
  ]);

  useEffect(() => {
    redraw();
  }, [redraw]);

  useEffect(() => {
    const element = frameRef.current;
    if (!element) return;

    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect) return;
      setChartSize(getChartRenderSize(rect, safetyMode));
    });

    observer.observe(element);
    return () => observer.disconnect();
  }, [safetyMode]);

  useEffect(() => {
    function refreshChartSize() {
      const rect = frameRef.current?.getBoundingClientRect();
      if (!rect) return;
      setChartSize(getChartRenderSize(rect, safetyMode));
      window.dispatchEvent(new Event('resize'));
    }

    function handleFullscreenChange() {
      const isChartFullscreen = document.fullscreenElement === hostRef.current;
      const wasChartFullscreen = wasFullscreenRef.current;
      wasFullscreenRef.current = isChartFullscreen;
      setIsFullscreen(isChartFullscreen);
      if (wasChartFullscreen && !isChartFullscreen) {
        window.requestAnimationFrame(() => {
          refreshChartSize();
          window.setTimeout(refreshChartSize, 120);
        });
      }
    }

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, [safetyMode]);

  useEffect(() => {
    function refreshChartSize() {
      const rect = frameRef.current?.getBoundingClientRect();
      if (!rect) return;
      setChartSize(getChartRenderSize(rect, safetyMode));
      window.dispatchEvent(new Event('resize'));
    }

    function scheduleRefreshChartSize() {
      window.requestAnimationFrame(() => {
        refreshChartSize();
        window.setTimeout(refreshChartSize, 120);
      });
    }

    function clearOverlayState() {
      setSelectedPoint(null);
      setSelectedEntity(null);
      setPolarSelection(null);
      setDragState(null);
      setHoverInfo(null);
      setEditingPositionId(null);
      setShowTargetCommentBox(false);
      setShowPositionCommentBox(false);
      setShowPositionEditModal(false);
      setShowUnitModal(false);
      setUnitModalType('firing-point');
      resetUnitForm();
      resetObserverForm();
      onSelectedPreviewEntityChange?.(null);
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        if (document.fullscreenElement === hostRef.current) {
          document.exitFullscreen?.();
          scheduleRefreshChartSize();
          return;
        }
        clearOverlayState();
        scheduleRefreshChartSize();
      }
      if ((event.key === 'Delete' || event.key === 'Backspace') && !isTextEntryEventTarget(event.target)) {
        if (safetyPreviewMode && getSelectedEntityPreviewDeleteLabel()) {
          event.preventDefault();
          removeSelectedPreviewEntity();
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [canEdit, canModifyCffTarget, onDeleteMission, onSelectedPreviewEntityChange, safetyMode, safetyPreviewMode, selectedEntity?.id, selectedEntity?.type]);

  useEffect(() => {
    setSelectedPoint(null);
    setSelectedEntity(null);
    setPolarSelection(null);
    setDragState(null);
    setHoverInfo(null);
    setEditingPositionId(null);
    setShowTargetCommentBox(false);
    setShowPositionCommentBox(false);
    setShowPositionEditModal(false);
    setShowUnitModal(false);
    setUnitModalType('firing-point');
    resetPositionForm();
    resetUnitForm();
    resetObserverForm();
  }, [scenario?.id]);

  useEffect(() => {
    if (!positionEditRequest?.positionId || !scenario?.positions?.length) return;
    const targetPosition = scenario.positions.find((position) => position.id === positionEditRequest.positionId);
    if (targetPosition) {
      startEditPosition(targetPosition);
      onPositionEditHandled?.();
    }
  }, [positionEditRequest, scenario?.positions]);

  useEffect(() => {
    if (!selectedPreviewEntityRequest?.entityId || !scenario) return;
    const entity = findPreviewEntityById(scenario, missions, selectedPreviewEntityRequest.entityId, chartEntityOptions);
    if (!entity) {
      onSelectedPreviewEntityChange?.(null);
      onSelectedPreviewEntityHandled?.();
      return;
    }
    setSelectedEntity(entity);
    onSelectedPreviewEntityChange?.(entity);
    setSelectedPoint(null);
    setPolarSelection(null);
    setDragState(null);
    setHoverInfo(null);
    setShowTargetCommentBox(false);
    setShowPositionCommentBox(false);
    setShowPositionEditModal(false);
    onSelectedPreviewEntityHandled?.();
  }, [
    selectedPreviewEntityRequest?.entityId,
    selectedPreviewEntityRequest?.nonce,
    scenario,
    missions,
    onSelectedPreviewEntityChange,
    chartEntityOptions,
  ]);

  useEffect(() => {
    if (!selectedEntity?.id || !chartEntityOptions.hiddenEntityIds.has(String(selectedEntity.id))) return;
    setSelectedEntity(null);
    setHoverInfo(null);
    onSelectedPreviewEntityChange?.(null);
  }, [chartEntityOptions, onSelectedPreviewEntityChange, selectedEntity?.id]);

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement === hostRef.current) {
        await document.exitFullscreen();
      } else if (hostRef.current?.requestFullscreen) {
        await hostRef.current.requestFullscreen();
      }
    } catch {
      toast.error('เปิดโหมดเต็มจอไม่ได้');
    }
  }

  function openUnitModalFromSelectedPoint() {
    if (!scenario) return;
    setShowTargetCommentBox(false);
    setShowPositionCommentBox(false);
    setEditingPositionId(null);
    resetPositionForm();
    setUnitModalType('firing-point');
    setUnitForm({
      firingUnitId: scenario?.firingUnits?.[0]?.id || '',
      name: '',
      easting: selectedPoint ? formatScenarioGridCoord(selectedPoint.eastingMeters, scenario.llhcEasting) : '',
      northing: selectedPoint ? formatScenarioGridCoord(selectedPoint.northingMeters, scenario.llhcNorthing) : '',
      altitude: '',
    });
    setObserverForm({
      callSign: '',
      name: '',
      shortName: '',
      easting: selectedPoint ? formatScenarioGridCoord(selectedPoint.eastingMeters, scenario.llhcEasting) : '',
      northing: selectedPoint ? formatScenarioGridCoord(selectedPoint.northingMeters, scenario.llhcNorthing) : '',
      altitude: '',
    });
    setPosForm({
      ...EMPTY_TARGET_FORM,
      easting: selectedPoint ? formatScenarioGridCoord(selectedPoint.eastingMeters, scenario.llhcEasting) : '',
      northing: selectedPoint ? formatScenarioGridCoord(selectedPoint.northingMeters, scenario.llhcNorthing) : '',
    });
    setShowUnitModal(true);
  }

  useEffect(() => {
    function handleToggleFullscreen() {
      toggleFullscreen();
    }

    function handleAddStation() {
      if (!canEdit) return;
      openUnitModalFromSelectedPoint();
    }

    window.addEventListener('fdc-chart:toggle-fullscreen', handleToggleFullscreen);
    window.addEventListener('fdc-chart:add-station', handleAddStation);
    return () => {
      window.removeEventListener('fdc-chart:toggle-fullscreen', handleToggleFullscreen);
      window.removeEventListener('fdc-chart:add-station', handleAddStation);
    };
  }, [canEdit, scenario, selectedPoint]);

  async function addPosition(e) {
    e.preventDefault();
    try {
      const payload = buildPositionPayload();

      if (editingPositionId) {
        await api.put(`/scenarios/${scenario.id}/positions/${editingPositionId}`, payload);
        toast.success(`${posForm.type} แก้ไขแล้ว`);
      } else {
        await api.post(`/scenarios/${scenario.id}/positions`, payload);
        toast.success(`${posForm.type} เพิ่มแล้ว`);
      }

      await loadScenario();
      resetPositionForm();
      setEditingPositionId(null);
      setShowTargetCommentBox(false);
      setShowPositionCommentBox(false);
      setShowPositionEditModal(false);
      setSelectedPoint(null);
    } catch {
      toast.error(editingPositionId ? 'แก้ไขตำแหน่งไม่ได้' : 'เพิ่มตำแหน่งไม่ได้');
    }
  }

  async function addFiringUnit(e) {
    e.preventDefault();
    if (!unitForm.firingUnitId) {
      toast.error('เลือก Firing Unit');
      return;
    }

    setSavingUnit(true);
    try {
      const payload = {
        firingUnitId: unitForm.firingUnitId,
        name: unitForm.name.trim(),
        easting: normalizeScenarioGridInput(unitForm.easting),
        northing: normalizeScenarioGridInput(unitForm.northing),
        altitude: unitForm.altitude,
        setActive: true,
      };

      await api.post(`/scenarios/${scenario.id}/firing-points`, payload);
      toast.success('เพิ่มที่ตั้งยิงแล้ว');
      await loadScenario();
      setShowUnitModal(false);
      resetUnitForm();
    } catch (err) {
      toast.error(err.response?.data?.error || 'เพิ่มที่ตั้งยิงไม่ได้');
    } finally {
      setSavingUnit(false);
    }
  }

  async function addObserver(e) {
    e.preventDefault();
    if (!observerForm.callSign.trim() || !observerForm.name.trim()) {
      toast.error('กรอก Call Sign และชื่อ/ตำแหน่ง');
      return;
    }

    setSavingUnit(true);
    try {
      const payload = {
        callSign: observerForm.callSign.trim(),
        name: observerForm.name.trim(),
        shortName: observerForm.shortName.trim(),
        easting: normalizeScenarioGridInput(observerForm.easting),
        northing: normalizeScenarioGridInput(observerForm.northing),
        altitude: observerForm.altitude,
      };

      await api.post(`/scenarios/${scenario.id}/observers`, payload);
      toast.success('เพิ่มผู้ตรวจการณ์แล้ว');
      await loadScenario();
      setShowUnitModal(false);
      setUnitModalType('firing-point');
      resetObserverForm();
    } catch (err) {
      toast.error(err.response?.data?.error || 'เพิ่มผู้ตรวจการณ์ไม่ได้');
    } finally {
      setSavingUnit(false);
    }
  }

  async function addTargetFromModal(e) {
    e.preventDefault();
    setSavingUnit(true);
    try {
      const payload = buildPositionPayload();

      await api.post(`/scenarios/${scenario.id}/positions`, payload);
      toast.success('เพิ่มเป้าหมายแล้ว');
      await loadScenario();
      setShowUnitModal(false);
      setUnitModalType('firing-point');
      resetPositionForm();
    } catch (err) {
      toast.error(err.response?.data?.error || 'เพิ่มเป้าหมายไม่ได้');
    } finally {
      setSavingUnit(false);
    }
  }

  function startEditPosition(position) {
    setEditingPositionId(position.id);
    setShowTargetCommentBox(false);
    setShowPositionCommentBox(false);
    setShowPositionEditModal(true);
    setPosForm({
      ...EMPTY_TARGET_FORM,
      type: position.type || 'TARGET',
      label: position.label || '',
      targetNumber: position.targetNumber || '',
      fuze: position.fuze || '',
      charge: position.charge || '',
      highAngle: Boolean(position.highAngle),
      easting: formatScenarioGridCoord(position.easting, scenario.llhcEasting),
      northing: formatScenarioGridCoord(position.northing, scenario.llhcNorthing),
      altitude: String(position.altitude ?? ''),
    });
  }

  async function deletePosition(position) {
    const confirmed = window.confirm(`ลบตำแหน่ง ${position.type}: ${position.targetNumber || position.label || '-'} ?`);
    if (!confirmed) return false;

    try {
      await api.delete(`/scenarios/${scenario.id}/positions/${position.id}`);
      toast.success('ลบตำแหน่งแล้ว');
      await loadScenario();

      if (editingPositionId === position.id) {
        setEditingPositionId(null);
        setShowTargetCommentBox(false);
        setShowPositionCommentBox(false);
        setShowPositionEditModal(false);
        resetPositionForm();
      }
      return true;
    } catch {
      toast.error('ลบตำแหน่งไม่ได้');
      return false;
    }
  }

  function getSelectedEntityPreviewDeleteLabel(entity = selectedEntity) {
    if (!safetyPreviewMode || !entity) return '';
    if (isCffTargetEntity(entity) && canModifyCffTarget) return 'ลบ CFF Record';
    if (isManualTargetPositionEntity(entity) && canEdit) return 'ลบเป้าหมาย';
    return '';
  }

  function getSelectedEntityPreviewEditLabel(entity = selectedEntity) {
    if (!safetyPreviewMode || !entity) return '';
    if (isObserverEntity(entity) && typeof onEditObserver === 'function') return 'แก้ไข';
    if (isCffTargetEntity(entity) && canModifyCffTarget && typeof onEditMission === 'function') return 'แก้ไข';
    if (isManualTargetPositionEntity(entity) && canEdit) return 'แก้ไข';
    return '';
  }

  function getSelectedEntityPreviewHideLabel(entity = selectedEntity) {
    if (!safetyPreviewMode || !entity || typeof onHideEntity !== 'function') return '';
    if (isObserverEntity(entity) || isCffTargetEntity(entity) || isManualTargetPositionEntity(entity)) return 'ซ่อน';
    return '';
  }

  async function hideSelectedPreviewEntity() {
    if (!selectedEntity || !getSelectedEntityPreviewHideLabel() || hidingSelectedEntity) return;
    setHidingSelectedEntity(true);
    try {
      const hidden = await onHideEntity(selectedEntity);
      if (hidden === false) return;
      setSelectedEntity(null);
      onSelectedPreviewEntityChange?.(null);
      setHoverInfo(null);
    } finally {
      setHidingSelectedEntity(false);
    }
  }

  async function removeSelectedPreviewEntity() {
    if (!safetyPreviewMode || !selectedEntity) return;

    if (isCffTargetEntity(selectedEntity) && canModifyCffTarget) {
      const missionId = String(selectedEntity.id || '').replace(/^tgt:/, '');
      const mission = (missions || []).find((item) => String(item.id) === missionId);
      if (!mission?.id) {
        toast.error('ไม่พบ CFF target ที่เลือก');
        return;
      }
      if (typeof onDeleteMission === 'function') {
        const result = await onDeleteMission(mission);
        if (result?.ok === false) return;
        setSelectedEntity(null);
        onSelectedPreviewEntityChange?.(null);
        setHoverInfo(null);
        return;
      }

      const confirmed = window.confirm(
        `ลบ ${missionDisplayName(mission)} ?\n\nจะลบ CFF, Fire Order, setup/link ทุก FP, firing sheets, rounds และ Met/Special artifacts ที่เป็นของ CFF นี้\n\nระบบจะไม่ลบ Precision Registration หรือ Met Message ต้นทาง`
      );
      if (!confirmed) return;

      try {
        const { data } = await api.delete(`/missions/${mission.id}`);
        toast.success('ลบ CFF แล้ว');
        if (Array.isArray(data?.warnings) && data.warnings.length > 0) {
          toast.error(`มีรายการที่ไม่ถูกลบ: ${data.warnings.slice(0, 2).join(' | ')}${data.warnings.length > 2 ? ' ...' : ''}`);
        }
        setSelectedEntity(null);
        onSelectedPreviewEntityChange?.(null);
        setHoverInfo(null);
        await loadScenario();
      } catch (error) {
        const protectedIds = error.response?.data?.protectedRegistrationCorrectionIds || [];
        const suffix = protectedIds.length ? ` (${protectedIds.length} Precision Registration)` : '';
        toast.error(`${error.response?.data?.error || 'ลบ CFF ไม่ได้'}${suffix}`);
      }
      return;
    }

    if (isManualTargetPositionEntity(selectedEntity) && canEdit) {
      const positionId = String(selectedEntity.id || '').replace(/^pos:/, '');
      const position = (scenario?.positions || []).find((item) => String(item.id) === positionId);
      if (!position) {
        toast.error('ไม่พบตำแหน่งที่เลือก');
        return;
      }
      const deleted = await deletePosition(position);
      if (!deleted) return;
      setSelectedEntity(null);
      onSelectedPreviewEntityChange?.(null);
      setHoverInfo(null);
    }
  }

  function editSelectedPreviewEntity() {
    if (!safetyPreviewMode || !selectedEntity) return;

    if (isObserverEntity(selectedEntity) && typeof onEditObserver === 'function') {
      const observerId = String(selectedEntity.id || '').replace(/^ob:/, '');
      onEditObserver(observerId);
      setSelectedEntity(null);
      onSelectedPreviewEntityChange?.(null);
      setHoverInfo(null);
      return;
    }

    if (isCffTargetEntity(selectedEntity) && canModifyCffTarget && typeof onEditMission === 'function') {
      const missionId = String(selectedEntity.id || '').replace(/^tgt:/, '');
      const mission = (missions || []).find((item) => String(item.id) === missionId);
      if (!mission?.id) {
        toast.error('ไม่พบ CFF target ที่เลือก');
        return;
      }
      onEditMission(mission);
      setSelectedEntity(null);
      onSelectedPreviewEntityChange?.(null);
      setHoverInfo(null);
      return;
    }

    if (isManualTargetPositionEntity(selectedEntity) && canEdit) {
      const positionId = String(selectedEntity.id || '').replace(/^pos:/, '');
      const position = (scenario?.positions || []).find((item) => String(item.id) === positionId);
      if (!position) {
        toast.error('ไม่พบเป้าหมายที่เลือก');
        return;
      }
      startEditPosition(position);
      setSelectedEntity(null);
      onSelectedPreviewEntityChange?.(null);
      setHoverInfo(null);
    }
  }

  function beginAddAtSelectedPoint() {
    if (!selectedPoint) return;
    setEditingPositionId(null);
    setShowPositionCommentBox(false);
    setPosForm({
      ...EMPTY_TARGET_FORM,
      easting: formatScenarioGridCoord(selectedPoint.eastingMeters, scenario.llhcEasting),
      northing: formatScenarioGridCoord(selectedPoint.northingMeters, scenario.llhcNorthing),
    });
    setShowTargetCommentBox(true);
  }

  function applySelectedPointToEditingPosition() {
    if (!selectedPoint) return;
    setPosForm((prev) => ({
      ...prev,
      easting: formatScenarioGridCoord(selectedPoint.eastingMeters, scenario.llhcEasting),
      northing: formatScenarioGridCoord(selectedPoint.northingMeters, scenario.llhcNorthing),
    }));
    setShowPositionCommentBox(true);
  }

  function getEntityHitRadius() {
    return safetyPreviewMode ? SAFETY_PREVIEW_HIT_RADIUS_PX : HIT_RADIUS_PX;
  }

  function findEntityAtPointer(pointerX, pointerY, frame, radius = getEntityHitRadius()) {
    return entitiesRef.current.find((entity) => {
      const point = worldToCanvas(entity.easting, entity.northing, scenario.llhcEasting, scenario.llhcNorthing, frame);
      const dx = point.x - pointerX;
      const dy = point.y - pointerY;
      return Math.sqrt((dx ** 2) + (dy ** 2)) <= radius;
    });
  }

  function getViewportPointer(event) {
    const rect = frameRef.current?.getBoundingClientRect();
    if (!rect) return null;
    return getPointerPosition(event, rect, chartSize);
  }

  function getViewportPinchMetrics() {
    const points = Array.from(viewportPointersRef.current.values());
    if (points.length < 2) return null;
    const [first, second] = points;
    return {
      distance: Math.max(1, Math.hypot(second.x - first.x, second.y - first.y)),
      midpoint: {
        x: (first.x + second.x) / 2,
        y: (first.y + second.y) / 2,
      },
    };
  }

  function beginViewportPinch() {
    const metrics = getViewportPinchMetrics();
    if (!metrics) return;
    viewportGestureRef.current = {
      mode: 'pinch',
      startDistance: metrics.distance,
      startMidpoint: metrics.midpoint,
      startZoom: safetyZoom,
      basePan: safetyPanOffset,
      cellSize: getCurrentGridFrame().cellSize,
      moved: false,
    };
  }

  function handleViewportPointerDown(event) {
    if (!interactiveViewport) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const point = getViewportPointer(event);
    if (!point) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    viewportPointersRef.current.set(event.pointerId, point);

    if (viewportPointersRef.current.size >= 2) {
      beginViewportPinch();
      return;
    }

    viewportGestureRef.current = {
      mode: 'pan',
      startPoint: point,
      basePan: safetyPanOffset,
      cellSize: getCurrentGridFrame().cellSize,
      moved: false,
    };
  }

  function handleViewportPointerMove(event) {
    if (!interactiveViewport || !viewportPointersRef.current.has(event.pointerId)) return;
    const point = getViewportPointer(event);
    if (!point) return;
    event.preventDefault();
    viewportPointersRef.current.set(event.pointerId, point);

    if (viewportPointersRef.current.size >= 2) {
      if (viewportGestureRef.current?.mode !== 'pinch') beginViewportPinch();
      const gesture = viewportGestureRef.current;
      const metrics = getViewportPinchMetrics();
      if (!gesture || !metrics) return;
      const deltaX = metrics.midpoint.x - gesture.startMidpoint.x;
      const deltaY = metrics.midpoint.y - gesture.startMidpoint.y;
      const distanceDelta = Math.abs(metrics.distance - gesture.startDistance);
      if (!gesture.moved && Math.max(Math.hypot(deltaX, deltaY), distanceDelta) < PAN_DRAG_THRESHOLD_PX) return;
      gesture.moved = true;
      setIsSafetyPanning(true);
      setSafetyZoom(pinchFiringChartZoom(gesture.startZoom, gesture.startDistance, metrics.distance));
      setSafetyPanOffset(panFiringChartViewport(
        gesture.basePan,
        deltaX,
        deltaY,
        gesture.cellSize,
      ));
      return;
    }

    const gesture = viewportGestureRef.current;
    if (!gesture || gesture.mode !== 'pan') return;
    const deltaX = point.x - gesture.startPoint.x;
    const deltaY = point.y - gesture.startPoint.y;
    if (!gesture.moved && Math.hypot(deltaX, deltaY) < PAN_DRAG_THRESHOLD_PX) return;
    gesture.moved = true;
    setIsSafetyPanning(true);
    setSafetyPanOffset(panFiringChartViewport(
      gesture.basePan,
      deltaX,
      deltaY,
      gesture.cellSize,
    ));
  }

  function handleViewportPointerUp(event) {
    if (!interactiveViewport) return;
    const gesture = viewportGestureRef.current;
    if (gesture?.moved) {
      viewportSuppressClickRef.current = true;
      window.setTimeout(() => {
        viewportSuppressClickRef.current = false;
      }, 0);
    }
    viewportPointersRef.current.delete(event.pointerId);
    try {
      event.currentTarget.releasePointerCapture?.(event.pointerId);
    } catch {
      // Pointer capture may already be released by the browser.
    }
    if (viewportPointersRef.current.size < 2) viewportGestureRef.current = null;
    if (viewportPointersRef.current.size === 0) setIsSafetyPanning(false);
  }

  function changeViewportZoom(factor) {
    setSafetyZoom((previous) => scaleFiringChartZoom(previous, factor));
  }

  function resetInteractiveViewport() {
    setSafetyZoom(1);
    setSafetyPanOffset({ e: 0, n: 0 });
    setIsSafetyPanning(false);
    viewportPointersRef.current.clear();
    viewportGestureRef.current = null;
    viewportSuppressClickRef.current = false;
  }

  function handleViewportKeyDown(event) {
    if (!interactiveViewport || isTextEntryEventTarget(event.target)) return;
    const panStep = 0.5;
    if (event.key === '+' || event.key === '=') {
      event.preventDefault();
      changeViewportZoom(1.25);
      return;
    }
    if (event.key === '-') {
      event.preventDefault();
      changeViewportZoom(0.8);
      return;
    }
    if (event.key === '0') {
      event.preventDefault();
      resetInteractiveViewport();
      return;
    }
    const nextDelta = {
      ArrowLeft: { e: panStep, n: 0 },
      ArrowRight: { e: -panStep, n: 0 },
      ArrowUp: { e: 0, n: -panStep },
      ArrowDown: { e: 0, n: panStep },
    }[event.key];
    if (!nextDelta) return;
    event.preventDefault();
    setSafetyPanOffset((current) => ({
      e: current.e + nextDelta.e,
      n: current.n + nextDelta.n,
    }));
  }

  function handleCanvasMouseDown(event) {
    if (!safetyMode || event.button !== 0) return;
    if (!safetyPreviewMode && (safetyCorners || []).length < 4) return;
    const rect = frameRef.current?.getBoundingClientRect();
    if (!rect) return;
    const pointer = getPointerPosition(event, rect, chartSize);
    const safetyFrame = getCurrentSafetyGridFrame();
    safetyPanDragRef.current = {
      startX: pointer.x,
      startY: pointer.y,
      cellSize: safetyFrame.cellSize,
      baseE: safetyPanOffset.e,
      baseN: safetyPanOffset.n,
      moved: false,
    };
    setIsSafetyPanning(!canUseSafetyPreviewTools);
  }

  function handleCanvasMouseUp() {
    const panState = safetyPanDragRef.current;
    if (panState) {
      safetyPanDragRef.current = null;
      if (panState.moved) safetySuppressClickRef.current = true;
      setIsSafetyPanning(false);
    }
  }

  function handleCanvasMouseMove(event) {
    if (!scenario || !frameRef.current) return;

    if (safetyMode && safetyPanDragRef.current) {
      const rect = frameRef.current.getBoundingClientRect();
      const pointer = getPointerPosition(event, rect, chartSize);
      const panState = safetyPanDragRef.current;
      const { startX, startY, cellSize, baseE, baseN } = panState;
      const dx = pointer.x - startX;
      const dy = pointer.y - startY;
      if (!panState.moved && Math.hypot(dx, dy) < PAN_DRAG_THRESHOLD_PX) return;
      if (!panState.moved) {
        panState.moved = true;
        setIsSafetyPanning(true);
      }
      setSafetyPanOffset({
        e: snapPanUnits(baseE - dx / cellSize),
        n: snapPanUnits(baseN + dy / cellSize),
      });
      return;
    }

    const rect = frameRef.current.getBoundingClientRect();
    const pointer = getPointerPosition(event, rect, chartSize);

    if (safetyMode) {
      const safetyFrame = getCurrentSafetyGridFrame();
      if (safetyPreviewMode) {
        if (!entitiesRef.current.length) {
          entitiesRef.current = collectSafetyPreviewEntities(scenario, missions, {
            fpIndexById: safetyPreviewFpIndexById,
            cffIndexByMissionId: safetyPreviewCffIndexByMissionId,
            entityTypes: safetyPreviewEntityTypes,
            showFiringPoints: safetyPreviewShowFiringPoints,
            hiddenEntityIds: chartEntityOptions.hiddenEntityIds,
            respectStoredVisibility: chartEntityOptions.respectStoredVisibility,
          });
        }
        const targetEntity = findEntityAtPointer(pointer.x, pointer.y, safetyFrame);
        setHoverInfo({
          ...getGridPointDetails(pointer.x, pointer.y, scenario, safetyFrame),
          targetEntity,
        });
        if (safetyPreviewInteractiveTools) {
          setDragState((prev) => (prev ? { ...prev, cursor: pointer } : prev));
        }
      } else {
        setHoverInfo(getGridPointDetails(pointer.x, pointer.y, scenario, safetyFrame));
      }
      return;
    }

    const frame = getCurrentGridFrame();
    const targetEntity = findEntityAtPointer(pointer.x, pointer.y, frame);
    const nextHoverInfo = {
      ...getGridPointDetails(pointer.x, pointer.y, scenario, frame),
      targetEntity,
    };

    setHoverInfo(nextHoverInfo);
    setDragState((prev) => (prev ? { ...prev, cursor: pointer } : prev));
  }

  function handleCanvasRightClick(event) {
    event.preventDefault();
    if (!scenario || !frameRef.current || (safetyMode && !canUseSafetyPreviewTools)) return;

    const rect = frameRef.current.getBoundingClientRect();
    const frame = getCurrentInteractionGridFrame();
    const pointer = getPointerPosition(event, rect, chartSize);
    const targetEntity = findEntityAtPointer(pointer.x, pointer.y, frame);

    if (!dragState) {
      if (polarSelection?.polar) {
        setPolarSelection(null);
        return;
      }
      if (!targetEntity) return;
      setDragState({ from: targetEntity, cursor: pointer });
      setPolarSelection(null);
      return;
    }

    if (!targetEntity || targetEntity.id === dragState.from.id) {
      setDragState(null);
      setPolarSelection(null);
      return;
    }

    const polar = computePolarData(dragState.from, targetEntity);
    const fromCanvas = worldToCanvas(dragState.from.easting, dragState.from.northing, scenario.llhcEasting, scenario.llhcNorthing, frame);
    const toCanvas = worldToCanvas(targetEntity.easting, targetEntity.northing, scenario.llhcEasting, scenario.llhcNorthing, frame);
    const overlayAnchor = getPolarOverlayAnchor(chartSize, fromCanvas, toCanvas);
    setPolarSelection({
      from: dragState.from,
      to: targetEntity,
      polar,
      anchorX: overlayAnchor.anchorX,
      anchorY: overlayAnchor.anchorY,
    });
    setDragState(null);
  }

  function handleCanvasClick(event) {
    if (!scenario || !frameRef.current) return;
    if (viewportSuppressClickRef.current) {
      viewportSuppressClickRef.current = false;
      return;
    }
    if (safetySuppressClickRef.current) {
      safetySuppressClickRef.current = false;
      return;
    }

    if (safetyMode && !canUseSafetyPreviewTools && onSafetyCornerClick && (safetyCorners || []).length < 4) {
      const rect = frameRef.current.getBoundingClientRect();
      const pointer = getPointerPosition(event, rect, chartSize);
      const frame = getCurrentSafetyGridFrame();
      const details = getGridPointDetails(pointer.x, pointer.y, scenario, frame);
      if (details?.eastingMeters != null) {
        onSafetyCornerClick(details.eastingMeters, details.northingMeters);
      }
      return;
    }
    if (safetyMode && !canUseSafetyPreviewTools) return;

    if (showTargetCommentBox || showPositionCommentBox) {
      setShowTargetCommentBox(false);
      setShowPositionCommentBox(false);
      if (!editingPositionId) resetPositionForm();
      return;
    }

    const rect = frameRef.current.getBoundingClientRect();
    const pointer = getPointerPosition(event, rect, chartSize);
    const pointerX = pointer.x;
    const pointerY = pointer.y;
    const frame = getCurrentInteractionGridFrame();
    const nextPoint = getGridPointDetails(pointerX, pointerY, scenario, frame);

    if (gridSelectionMode) {
      setSelectedPoint(nextPoint);
      setSelectedEntity(null);
      onSelectedPreviewEntityChange?.(null);
      onGridPointSelect?.(nextPoint);
      return;
    }

    const clickedEntity = findEntityAtPointer(pointerX, pointerY, frame);

    if (clickedEntity) {
      setSelectedEntity(clickedEntity);
      onSelectedPreviewEntityChange?.(clickedEntity);
      setSelectedPoint(null);
      return;
    }

    setSelectedPoint((prev) => {
      if (
        prev &&
        prev.eastingLabel === nextPoint.eastingLabel &&
        prev.northingLabel === nextPoint.northingLabel
      ) {
        return null;
      }
      return nextPoint;
    });
    setSelectedEntity(null);
    onSelectedPreviewEntityChange?.(null);
  }

  if (!scenario) return <div className="text-gray-500 text-sm">กำลังโหลด...</div>;

  const livePolar = dragState?.from && hoverInfo
    ? computePolarData(dragState.from, {
      easting: hoverInfo.targetEntity?.easting ?? hoverInfo.eastingMeters,
      northing: hoverInfo.targetEntity?.northing ?? hoverInfo.northingMeters,
    })
    : null;
  const interactionPointFrame = selectedPoint ? getCurrentInteractionGridFrame() : null;
  const selectedPointCanvas = selectedPoint && interactionPointFrame
    ? worldToCanvas(
      selectedPoint.eastingMeters,
      selectedPoint.northingMeters,
      scenario.llhcEasting,
      scenario.llhcNorthing,
      interactionPointFrame,
    )
    : null;
  const selectedPointCommentOpen = showTargetCommentBox || showPositionCommentBox;
  const selectedPointControlWidth = 78;
  const selectedPointControlHeight = 24;
  const floatingFormStyle = getFloatingFormPosition(chartSize, selectedPointCanvas);
  const targetFormStyle = { ...getFloatingFormPosition(chartSize, selectedPointCanvas), width: 360 };
  const positionFormStyle = { left: Math.max(12, chartSize.width - 378), top: 18, width: 360 };
  const pointGridDisplay = [posForm.easting, posForm.northing].filter(Boolean).join(' ');
  const selectedEntityFrame = selectedEntity ? getCurrentInteractionGridFrame() : null;
  const selectedEntityInset = selectedEntityFrame
    ? Math.min(18, Math.max(6, Math.floor(Math.min(selectedEntityFrame.gridWidth, selectedEntityFrame.gridHeight) * 0.1)))
    : 18;
  const selectedEntityBoxWidth = selectedEntityFrame
    ? Math.max(1, Math.min(260, Math.floor(selectedEntityFrame.gridWidth - selectedEntityInset * 2)))
    : 260;
  const selectedEntityBoxHeight = selectedEntityFrame
    ? Math.max(1, Math.min(128, Math.floor(selectedEntityFrame.gridHeight - selectedEntityInset * 2)))
    : 128;
  const selectedEntityBoxStyle = selectedEntityFrame ? {
    top: `${Math.max(12, Math.round(selectedEntityFrame.startY + selectedEntityInset))}px`,
    right: `${Math.max(12, Math.round(chartSize.width - (selectedEntityFrame.startX + selectedEntityFrame.gridWidth) + selectedEntityInset))}px`,
    width: `${selectedEntityBoxWidth}px`,
    minHeight: `${selectedEntityBoxHeight}px`,
  } : { top: '18px', right: '18px', width: '260px' };
  const canvasCursorClass = interactiveViewport
    ? isSafetyPanning ? 'cursor-grabbing' : 'cursor-grab'
    : safetyMode && (safetyPreviewMode || (safetyCorners || []).length >= 4)
    ? isSafetyPanning ? 'cursor-grabbing' : canUseSafetyPreviewTools ? 'cursor-crosshair' : 'cursor-grab'
    : 'cursor-crosshair';
  const renderPolarEvidence = (polar) => (
    <div className="firing-chart-polar-grid">
      <div className="firing-chart-polar-metric is-direction">
        <span>DIRECTION</span>
        <strong>{polar?.directionMils ?? '—'}</strong>
      </div>
      <div className="firing-chart-polar-metric is-deflection">
        <span>DEFLECTION</span>
        <strong>{polar?.deflection ?? '—'}</strong>
      </div>
      <div className="firing-chart-polar-metric is-range">
        <span>CHART RANGE</span>
        <strong>
          {polar?.distanceMeters != null ? expressRange10m(polar.distanceMeters) : '—'}
          {polar?.distanceMeters != null ? <small>m</small> : null}
        </strong>
      </div>
    </div>
  );
  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      <div
        ref={hostRef}
        className={`min-h-0 flex-1 rounded-sm border border-fdc-border bg-fdc-black ${isFullscreen ? 'p-4' : ''}`}
      >
        <div
          ref={frameRef}
          className={`relative mx-auto h-full min-h-0 w-full overflow-hidden rounded ${isFullscreen ? 'h-[calc(100vh-5rem)]' : ''}`}
          onContextMenu={(event) => event.preventDefault()}
        >
          <canvas
            ref={canvasRef}
            className={`block h-full w-full ${canvasCursorClass}`}
            style={interactiveViewport ? { touchAction: 'none' } : undefined}
            tabIndex={interactiveViewport ? 0 : undefined}
            role={interactiveViewport ? 'application' : undefined}
            aria-label={interactiveViewport ? 'Firing Chart: ลากเพื่อเลื่อน จีบสองนิ้วเพื่อย่อขยาย ใช้ปุ่มลูกศรเพื่อเลื่อน' : undefined}
            onKeyDown={handleViewportKeyDown}
            onPointerDown={handleViewportPointerDown}
            onPointerMove={handleViewportPointerMove}
            onPointerUp={handleViewportPointerUp}
            onPointerCancel={handleViewportPointerUp}
            onMouseDown={handleCanvasMouseDown}
            onMouseUp={handleCanvasMouseUp}
            onMouseMove={handleCanvasMouseMove}
            onMouseLeave={() => {
              setHoverInfo(null);
              setDragState(null);
              safetyPanDragRef.current = null;
              setIsSafetyPanning(false);
            }}
            onContextMenu={handleCanvasRightClick}
            onClick={handleCanvasClick}
          />
          {interactiveViewport ? (
            <div className="firing-chart-viewport-controls" aria-label="ควบคุมแผนที่">
              <button
                type="button"
                onClick={() => changeViewportZoom(0.8)}
                aria-label="ย่อแผนที่"
                title="ย่อแผนที่"
              >
                <Minus aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={resetInteractiveViewport}
                className="firing-chart-viewport-reset"
                aria-label="คืนขนาดและตำแหน่งแผนที่"
                title="คืนขนาดและตำแหน่งแผนที่"
              >
                <LocateFixed aria-hidden="true" />
                <span>{Math.round(safetyZoom * 100)}%</span>
              </button>
              <button
                type="button"
                onClick={() => changeViewportZoom(1.25)}
                aria-label="ขยายแผนที่"
                title="ขยายแผนที่"
              >
                <Plus aria-hidden="true" />
              </button>
            </div>
          ) : null}
          {safetyMode && !interactiveViewport && safetyZoom !== 1 && (
            <div className="pointer-events-none absolute bottom-2 right-2 z-10 font-numeric text-micro font-bold text-fdc-lime/60 border border-fdc-lime/20 bg-black/60 px-1.5 py-0.5">
              {Math.round(safetyZoom * 100)}%
            </div>
          )}
          {dragState?.from && livePolar && (
            <div className="firing-chart-polar-live pointer-events-none absolute left-2 top-2 z-10 truncate">
              POL LIVE / Direction <span className="text-cyan-200">{livePolar.directionMils}</span>
              {' '} / Deflection <span className="text-lime-200">{livePolar.deflection ?? '—'}</span>
              {' '} / Chart Range <span className="text-fdc-yellow-text">{expressRange10m(livePolar.distanceMeters)} m</span>
            </div>
          )}
          {selectedPoint && canEdit && !selectedPointCommentOpen && (
            <div
              className="absolute z-20 flex flex-col items-center rounded-sm border border-fdc-grid/70 bg-fdc-black/95 p-[2px] shadow-[0_10px_24px_rgba(0,0,0,0.55)]"
              style={{
                left: `${Math.max(12, Math.min(chartSize.width - selectedPointControlWidth - 12, (selectedPointCanvas?.x ?? selectedPoint.pointerX) + 12))}px`,
                top: `${Math.max(12, Math.min(chartSize.height - selectedPointControlHeight - 12, (selectedPointCanvas?.y ?? selectedPoint.pointerY) + 14))}px`,
                width: `${selectedPointControlWidth}px`,
              }}
            >
              <div className="flex w-full items-center justify-center gap-1">
                <button
                  type="button"
                  className="flex h-5 w-full cursor-pointer items-center justify-center rounded-sm border border-cyan-400/70 bg-cyan-950/60 px-2 text-label font-bold leading-none text-cyan-200 shadow-[0_6px_16px_rgba(0,0,0,0.35)] transition hover:scale-105 hover:border-cyan-300 hover:bg-cyan-900/70 hover:text-cyan-100"
                  onClick={editingPositionId ? applySelectedPointToEditingPosition : beginAddAtSelectedPoint}
                  title="บันทึก"
                  aria-label="บันทึก"
                >
                  บันทึก
                </button>
              </div>
            </div>
          )}
          {showTargetCommentBox && canEdit && (
            <form
              onSubmit={addPosition}
              className="absolute z-20 rounded-sm border border-cyan-400/70 bg-fdc-panel px-2 py-1.5 text-fdc-yellow-text shadow-[0_14px_34px_rgba(0,0,0,0.72)] ring-1 ring-cyan-300/15"
              style={targetFormStyle}
              onClick={(event) => event.stopPropagation()}
            >
              <div className="mb-1 flex items-center justify-between gap-2">
                <div className="text-xs font-bold tracking-wide text-cyan-300">กรุยเป้าหมาย</div>
                {pointGridDisplay && (
                  <div className="rounded-sm border border-cyan-400/35 bg-fdc-black px-1.5 py-0.5 font-numeric text-label font-black leading-none text-fdc-yellow-text">
                    GRID {pointGridDisplay}
                  </div>
                )}
              </div>
              <div className="flex items-end gap-2">
                <label className="flex min-w-[104px] flex-1 flex-col items-center gap-0.5 text-xs text-gray-300">
                  <span>ชื่อ</span>
                  <input
                    className="input-field h-6 w-full px-2 py-0 text-center text-value"
                    value={posForm.targetNumber}
                    onChange={(e) => setPosForm((f) => ({
                      ...f,
                      targetNumber: e.target.value,
                      label: e.target.value,
                    }))}
                    placeholder="ชื่อ"
                    required
                  />
                </label>
                <label className="flex w-[74px] flex-col items-center gap-0.5 text-xs text-gray-300">
                  <span>E</span>
                  <GridCoordinateInput
                    className="input-field h-6 w-full px-2 py-0 text-center text-value"
                    value={posForm.easting}
                    onValueChange={(nextEasting) => {
                      setPosForm((f) => ({ ...f, easting: nextEasting }));
                      syncSelectedPointFromCoords(nextEasting, posForm.northing);
                    }}
                    required
                  />
                </label>
                <label className="flex w-[74px] flex-col items-center gap-0.5 text-xs text-gray-300">
                  <span>N</span>
                  <GridCoordinateInput
                    className="input-field h-6 w-full px-2 py-0 text-center text-value"
                    value={posForm.northing}
                    onValueChange={(nextNorthing) => {
                      setPosForm((f) => ({ ...f, northing: nextNorthing }));
                      syncSelectedPointFromCoords(posForm.easting, nextNorthing);
                    }}
                    required
                  />
                </label>
                <label className="flex w-[58px] flex-col items-center gap-0.5 text-xs text-gray-300">
                  <span>สูง</span>
                  <input
                    className="input-field h-6 w-full px-2 py-0 text-center text-value"
                    type="number"
                    value={posForm.altitude}
                    onChange={(e) => setPosForm((f) => ({ ...f, altitude: e.target.value }))}
                  />
                </label>
              </div>
              <div className="mt-2 flex items-center justify-end gap-2 border-t border-cyan-400/20 pt-1.5">
                <button
                  type="button"
                  className="flex h-7 min-w-[76px] cursor-pointer items-center justify-center rounded-sm border border-red-400/60 bg-red-950/45 px-3 text-label font-bold leading-none text-red-200 transition hover:border-red-300 hover:bg-red-900/65 hover:text-red-100"
                  onClick={() => {
                    setShowTargetCommentBox(false);
                    resetPositionForm();
                  }}
                  title="ยกเลิก"
                  aria-label="ยกเลิก"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="flex h-7 min-w-[76px] cursor-pointer items-center justify-center rounded-sm border border-cyan-400/70 bg-cyan-950/65 px-3 text-label font-bold leading-none text-cyan-200 transition hover:border-cyan-300 hover:bg-cyan-900/80 hover:text-cyan-100"
                  title="บันทึก"
                  aria-label="บันทึก"
                >
                  บันทึก
                </button>
              </div>
            </form>
          )}
          {showPositionCommentBox && canEdit && (
            <form
              onSubmit={addPosition}
              className="absolute z-20 rounded-sm border border-fdc-yellow-border bg-fdc-panel px-2 py-1.5 text-fdc-yellow-text shadow-[0_14px_34px_rgba(0,0,0,0.72)] ring-1 ring-fdc-yellow-focus"
              style={positionFormStyle}
              onClick={(event) => event.stopPropagation()}
            >
              <div className="mb-1 flex items-center justify-between gap-2">
                <div className="text-xs font-bold tracking-wide text-fdc-yellow-text">
                  {editingPositionId ? 'แก้ไขที่ตั้ง' : 'เพิ่มที่ตั้ง'}
                </div>
                {pointGridDisplay && (
                  <div className="rounded-sm border border-fdc-yellow-border bg-fdc-black px-1.5 py-0.5 font-numeric text-label font-black leading-none text-fdc-yellow-text">
                    GRID {pointGridDisplay}
                  </div>
                )}
              </div>
              <div className="flex items-end gap-2">
                <label className="flex min-w-[112px] flex-1 flex-col items-center gap-0.5 text-xs text-gray-300">
                  <span>ชื่อ</span>
                  <input
                    className="input-field h-6 w-full px-2 py-0 text-center text-value"
                    value={posForm.label}
                    onChange={(e) => setPosForm((f) => ({ ...f, label: e.target.value }))}
                    placeholder="ชื่อ"
                    required
                  />
                </label>
                <label className="flex w-[74px] flex-col items-center gap-0.5 text-xs text-gray-300">
                  <span>E</span>
                  <GridCoordinateInput
                    className="input-field h-6 w-full px-2 py-0 text-center text-value"
                    value={posForm.easting}
                    onValueChange={(nextEasting) => {
                      setPosForm((f) => ({ ...f, easting: nextEasting }));
                      syncSelectedPointFromCoords(nextEasting, posForm.northing);
                    }}
                    required
                  />
                </label>
                <label className="flex w-[74px] flex-col items-center gap-0.5 text-xs text-gray-300">
                  <span>N</span>
                  <GridCoordinateInput
                    className="input-field h-6 w-full px-2 py-0 text-center text-value"
                    value={posForm.northing}
                    onValueChange={(nextNorthing) => {
                      setPosForm((f) => ({ ...f, northing: nextNorthing }));
                      syncSelectedPointFromCoords(posForm.easting, nextNorthing);
                    }}
                    required
                  />
                </label>
                <label className="flex w-[58px] flex-col items-center gap-0.5 text-xs text-gray-300">
                  <span>สูง</span>
                  <input
                    className="input-field h-6 w-full px-2 py-0 text-center text-value"
                    type="number"
                    value={posForm.altitude}
                    onChange={(e) => setPosForm((f) => ({ ...f, altitude: e.target.value }))}
                  />
                </label>
              </div>
              <div className="mt-2 flex items-center justify-end gap-2 border-t border-fdc-yellow-border pt-1.5">
                <button
                  type="button"
                  className="flex h-7 min-w-[76px] cursor-pointer items-center justify-center rounded-sm border border-red-400/60 bg-red-950/45 px-3 text-label font-bold leading-none text-red-200 transition hover:border-red-300 hover:bg-red-900/65 hover:text-red-100"
                  onClick={() => {
                    setShowPositionCommentBox(false);
                    if (!editingPositionId) resetPositionForm();
                  }}
                  title="ยกเลิก"
                  aria-label="ยกเลิก"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="flex h-7 min-w-[76px] cursor-pointer items-center justify-center rounded-sm border border-cyan-400/70 bg-cyan-950/65 px-3 text-label font-bold leading-none text-cyan-200 transition hover:border-cyan-300 hover:bg-cyan-900/80 hover:text-cyan-100"
                  title="บันทึก"
                  aria-label="บันทึก"
                >
                  บันทึก
                </button>
              </div>
            </form>
          )}
          {hoverInfo && !selectedEntity && !selectedPoint && (
            <div
              className={`pointer-events-none absolute ${
                dragState?.from && livePolar
                  ? 'firing-chart-polar-overlay'
                  : 'rounded-sm border border-cyan-400/50 bg-fdc-black/95 px-2 py-1 text-value shadow-[0_12px_32px_rgba(0,0,0,0.42)]'
              }`}
              style={{
                left: `${Math.max(12, Math.min(chartSize.width - (dragState?.from && livePolar ? POLAR_BOX_WIDTH : 160) - 12, hoverInfo.pointerX + 18))}px`,
                top: `${Math.max(12, Math.min(chartSize.height - (dragState?.from && livePolar ? POLAR_BOX_HEIGHT : 72) - 12, hoverInfo.pointerY + 18))}px`,
              }}
            >
              {dragState?.from && livePolar ? (
                <>
                  <div className="firing-chart-polar-title">
                    POL / {dragState.from.type}:{dragState.from.label}
                  </div>
                  {renderPolarEvidence(livePolar)}
                </>
              ) : (
                <>
                  <div className="font-bold text-cyan-300">GRID</div>
                  <div className="text-gray-300">
                    {hoverInfo.eastingLabel} {hoverInfo.northingLabel}
                  </div>
                </>
              )}
            </div>
          )}
          {selectedEntity && (
            <div
              className="pointer-events-auto absolute flex max-w-[calc(100%-36px)] flex-col items-center justify-center overflow-hidden rounded-sm border border-fdc-lime/60 bg-fdc-panel px-4 py-3 text-center text-xs text-fdc-yellow-text shadow-[0_18px_42px_rgba(0,0,0,0.78)] ring-1 ring-fdc-lime/25"
              style={selectedEntityBoxStyle}
            >
              <div className="font-condensed text-label font-black uppercase text-fdc-lime">
                {selectedEntity.type}: {selectedEntity.label}
              </div>
              <div className="mt-2 font-numeric text-value font-black leading-tight text-cyan-100">
                GRID {formatScenarioGridCoord(selectedEntity.easting, scenario.llhcEasting)} {formatScenarioGridCoord(selectedEntity.northing, scenario.llhcNorthing)}
              </div>
              {['FU', 'FP'].includes(selectedEntity.type) && (selectedEntity.azimuthOfLay != null || selectedEntity.deflection != null) && (
                <div className="mt-1 font-numeric text-detail font-bold text-fdc-muted">
                  AOL {selectedEntity.azimuthOfLay ?? '-'} / DF {selectedEntity.deflection ?? '-'}
                </div>
              )}
              {(getSelectedEntityPreviewHideLabel() || getSelectedEntityPreviewEditLabel() || getSelectedEntityPreviewDeleteLabel()) && (
                <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                  {getSelectedEntityPreviewHideLabel() && (
                    <button
                      type="button"
                      className="fdc-chart-entity-action inline-flex items-center gap-1 border border-fdc-yellow-border bg-fdc-yellow-accent px-2 py-1 font-condensed text-micro font-black uppercase tracking-wider text-fdc-on-yellow transition-colors hover:border-fdc-yellow-border hover:bg-fdc-yellow-accent-hover hover:text-white disabled:cursor-wait disabled:opacity-60"
                      onClick={hideSelectedPreviewEntity}
                      disabled={hidingSelectedEntity}
                      title="ซ่อนจาก Firing Chart สำหรับผู้ใช้นี้"
                      aria-label={`ซ่อน ${selectedEntity.label} จาก Firing Chart สำหรับผู้ใช้นี้`}
                    >
                      <EyeOff size={12} strokeWidth={2.2} />
                      <span>{hidingSelectedEntity ? '...' : getSelectedEntityPreviewHideLabel()}</span>
                    </button>
                  )}
                  {getSelectedEntityPreviewEditLabel() && (
                    <button
                      type="button"
                      className="fdc-chart-entity-action inline-flex items-center gap-1 border border-cyan-400/60 bg-cyan-950/55 px-2 py-1 font-condensed text-micro font-black uppercase tracking-wider text-cyan-100 transition-colors hover:border-cyan-300 hover:bg-cyan-900/75 hover:text-white"
                      onClick={editSelectedPreviewEntity}
                      title={`แก้ไข ${selectedEntity.label}`}
                    >
                      <PencilLine size={12} strokeWidth={2.2} />
                      <span>{getSelectedEntityPreviewEditLabel()}</span>
                    </button>
                  )}
                  {getSelectedEntityPreviewDeleteLabel() && (
                    <button
                      type="button"
                      className="fdc-chart-entity-action inline-flex items-center gap-1 border border-red-400/60 bg-red-950/55 px-2 py-1 font-condensed text-micro font-black uppercase tracking-wider text-red-200 transition-colors hover:border-red-300 hover:bg-red-900/75 hover:text-red-50"
                      onClick={removeSelectedPreviewEntity}
                      title="Delete / Backspace"
                    >
                      <Trash2 size={12} strokeWidth={2.2} />
                      <span>{getSelectedEntityPreviewDeleteLabel()}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
          {polarSelection?.polar && (
            <div
              className="firing-chart-polar-overlay pointer-events-none absolute"
              style={{
                left: `${polarSelection.anchorX}px`,
                top: `${polarSelection.anchorY}px`,
              }}
            >
              <div
                className="firing-chart-polar-title"
                title={`POL ${polarSelection.from.type}:${polarSelection.from.label} → ${polarSelection.to.type}:${polarSelection.to.label}`}
              >
                POL {polarSelection.from.type}:{polarSelection.from.label} → {polarSelection.to.type}:{polarSelection.to.label}
              </div>
              {renderPolarEvidence(polarSelection.polar)}
            </div>
          )}
        </div>
      </div>
      <Modal
        open={showPositionEditModal && canEdit}
        onClose={() => {
          setShowPositionEditModal(false);
          setEditingPositionId(null);
          resetPositionForm();
        }}
        title="แก้ไขเป้าหมาย"
        panelClassName="max-w-xl"
        showBackdrop={false}
      >
        <form onSubmit={addPosition} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="field-label">ชื่อ/หมายเลขเป้าหมาย</label>
              <input
                className="input-field text-xs"
                value={posForm.targetNumber}
                onChange={(e) => setPosForm((prev) => ({ ...prev, targetNumber: e.target.value }))}
                placeholder="AA1001"
                required
              />
            </div>
            <div>
              <label className="field-label">ชนวน</label>
              <input
                className="input-field text-xs"
                value={posForm.fuze}
                onChange={(e) => setPosForm((prev) => ({ ...prev, fuze: e.target.value }))}
                placeholder="VT"
              />
            </div>
          </div>
          <div>
            <label className="field-label">ลักษณะเป้าหมาย</label>
            <input
              className="input-field text-xs"
              value={posForm.label}
              onChange={(e) => setPosForm((prev) => ({ ...prev, label: e.target.value }))}
              placeholder="T1001"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="field-label">ส่วนบรรจุ</label>
              <input
                className="input-field text-xs"
                value={posForm.charge}
                onChange={(e) => setPosForm((prev) => ({ ...prev, charge: e.target.value }))}
                placeholder="บจ.1"
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 text-xs text-gray-300">
                <input
                  className="h-4 w-4 accent-fdc-olive"
                  type="checkbox"
                  checked={Boolean(posForm.highAngle)}
                  onChange={(e) => setPosForm((prev) => ({ ...prev, highAngle: e.target.checked }))}
                />
                <span>มุมยิงใหญ่</span>
              </label>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="field-label">Easting</label>
              <GridCoordinateInput
                className="input-field text-xs"
                value={posForm.easting}
                onValueChange={(value) => setPosForm((prev) => ({ ...prev, easting: value }))}
                required
              />
            </div>
            <div>
              <label className="field-label">Northing</label>
              <GridCoordinateInput
                className="input-field text-xs"
                value={posForm.northing}
                onValueChange={(value) => setPosForm((prev) => ({ ...prev, northing: value }))}
                required
              />
            </div>
            <div>
              <label className="field-label">ความสูง</label>
              <input
                className="input-field text-xs"
                type="number"
                value={posForm.altitude}
                onChange={(e) => setPosForm((prev) => ({ ...prev, altitude: e.target.value }))}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              className="btn-secondary text-xs"
              onClick={() => {
                setShowPositionEditModal(false);
                setEditingPositionId(null);
                resetPositionForm();
              }}
            >
              ยกเลิก
            </button>
            <button className="btn-primary text-xs" type="submit">
              บันทึกเป้าหมาย
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={showUnitModal && canEdit}
        onClose={() => {
          setShowUnitModal(false);
          setUnitModalType('firing-point');
          resetUnitForm();
          resetObserverForm();
        }}
        title="เพิ่มที่ตั้ง"
        panelClassName="max-w-xl min-h-[350px]"
        showBackdrop={false}
        headerContent={(
          <div className="grid w-full grid-cols-3 gap-1 pr-2">
            <button
              type="button"
              className={`h-8 border-b-2 text-xs font-bold tracking-wide transition-colors ${
                unitModalType === 'firing-point'
                  ? 'border-fdc-olive text-fdc-lime'
                  : 'border-transparent text-gray-400 hover:border-gray-600 hover:text-gray-200'
              }`}
              onClick={() => setUnitModalType('firing-point')}
            >
              ที่ตั้งยิง
            </button>
            <button
              type="button"
              className={`h-8 border-b-2 text-xs font-bold tracking-wide transition-colors ${
                unitModalType === 'observer'
                  ? 'border-fdc-olive text-fdc-lime'
                  : 'border-transparent text-gray-400 hover:border-gray-600 hover:text-gray-200'
              }`}
              onClick={() => setUnitModalType('observer')}
            >
              ผู้ตรวจการณ์
            </button>
            <button
              type="button"
              className={`h-8 border-b-2 text-xs font-bold tracking-wide transition-colors ${
                unitModalType === 'target'
                  ? 'border-fdc-olive text-fdc-lime'
                  : 'border-transparent text-gray-400 hover:border-gray-600 hover:text-gray-200'
              }`}
              onClick={() => setUnitModalType('target')}
            >
              เป้าหมาย
            </button>
          </div>
        )}
      >
        <div className="flex min-h-[350px] flex-col">
          {unitModalType === 'firing-point' ? (
            <form onSubmit={addFiringUnit} className="flex min-h-[350px] flex-col">
              <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="field-label">Firing Unit *</label>
                  <select
                    className="input-field text-xs"
                    value={unitForm.firingUnitId}
                    onChange={(e) => setUnitForm((prev) => ({ ...prev, firingUnitId: e.target.value }))}
                    required
                  >
                    <option value="">—</option>
                    {(scenario?.firingUnits || []).map((unit) => (
                      <option key={unit.id} value={unit.id}>
                        {formatFiringUnitName(unit, unit.id)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="field-label">ชื่อที่ตั้งยิง *</label>
                  <input
                    className="input-field text-xs"
                    value={unitForm.name}
                    onChange={(e) => setUnitForm((prev) => ({ ...prev, name: e.target.value }))}
                    placeholder="BRAVO FP-1"
                    required
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="field-label">Easting</label>
                  <GridCoordinateInput
                    className="input-field text-xs"
                    value={unitForm.easting}
                    onValueChange={(value) => setUnitForm((prev) => ({ ...prev, easting: value }))}
                    placeholder="3899"
                  />
                </div>
                <div>
                  <label className="field-label">Northing</label>
                  <GridCoordinateInput
                    className="input-field text-xs"
                    value={unitForm.northing}
                    onValueChange={(value) => setUnitForm((prev) => ({ ...prev, northing: value }))}
                    placeholder="6718"
                  />
                </div>
                <div>
                  <label className="field-label">ความสูง</label>
                  <input
                    className="input-field text-xs"
                    type="number"
                    value={unitForm.altitude}
                    onChange={(e) => setUnitForm((prev) => ({ ...prev, altitude: e.target.value }))}
                    placeholder="150"
                  />
                </div>
              </div>
              </div>
              <div className="mt-auto flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  className="btn-secondary text-xs"
                  onClick={() => {
                    setShowUnitModal(false);
                    setUnitModalType('firing-point');
                    resetUnitForm();
                    resetPositionForm();
                  }}
                >
                  ยกเลิก
                </button>
                <button className="btn-primary text-xs" type="submit" disabled={savingUnit}>
                  {savingUnit ? 'กำลังบันทึก...' : 'เพิ่มที่ตั้งยิง'}
                </button>
              </div>
            </form>
          ) : unitModalType === 'observer' ? (
            <form onSubmit={addObserver} className="flex min-h-[350px] flex-col">
              <div className="space-y-3">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="field-label">Call Sign *</label>
                  <input
                    className="input-field text-xs"
                    value={observerForm.callSign}
                    onChange={(e) => setObserverForm((prev) => ({ ...prev, callSign: e.target.value }))}
                    placeholder="C19, ALPHA 1"
                    required
                  />
                </div>
                <div>
                  <label className="field-label">ตำแหน่ง *</label>
                  <input
                    className="input-field text-xs"
                    value={observerForm.name}
                    onChange={(e) => setObserverForm((prev) => ({ ...prev, name: e.target.value }))}
                    placeholder="ร.อ.สมชาย / ผส.1"
                    required
                  />
                </div>
                <div>
                  <label className="field-label">ตำแหน่งย่อ</label>
                  <input
                    className="input-field text-xs"
                    value={observerForm.shortName}
                    onChange={(e) => setObserverForm((prev) => ({ ...prev, shortName: e.target.value }))}
                    placeholder="ผส.1 / FO-1"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="field-label">Easting</label>
                  <GridCoordinateInput
                    className="input-field text-xs"
                    value={observerForm.easting}
                    onValueChange={(value) => setObserverForm((prev) => ({ ...prev, easting: value }))}
                    placeholder="3899"
                  />
                </div>
                <div>
                  <label className="field-label">Northing</label>
                  <GridCoordinateInput
                    className="input-field text-xs"
                    value={observerForm.northing}
                    onValueChange={(value) => setObserverForm((prev) => ({ ...prev, northing: value }))}
                    placeholder="6718"
                  />
                </div>
                <div>
                  <label className="field-label">ความสูง</label>
                  <input
                    className="input-field text-xs"
                    type="number"
                    value={observerForm.altitude}
                    onChange={(e) => setObserverForm((prev) => ({ ...prev, altitude: e.target.value }))}
                    placeholder="180"
                  />
                </div>
              </div>
              </div>
              <div className="mt-auto flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  className="btn-secondary text-xs"
                  onClick={() => {
                    setShowUnitModal(false);
                    setUnitModalType('firing-point');
                    resetObserverForm();
                    resetPositionForm();
                  }}
                >
                  ยกเลิก
                </button>
                <button className="btn-primary text-xs" type="submit" disabled={savingUnit}>
                  {savingUnit ? 'กำลังบันทึก...' : 'เพิ่มผู้ตรวจการณ์'}
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={addTargetFromModal} className="flex min-h-[350px] flex-col">
              <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="field-label">ชื่อ/หมายเลขเป้าหมาย *</label>
                  <input
                    className="input-field text-xs"
                    value={posForm.targetNumber}
                    onChange={(e) => setPosForm((prev) => ({ ...prev, targetNumber: e.target.value }))}
                    placeholder="AA1001"
                    required
                  />
                </div>
                <div>
                  <label className="field-label">ชนวน</label>
                  <input
                    className="input-field text-xs"
                    value={posForm.fuze}
                    onChange={(e) => setPosForm((prev) => ({ ...prev, fuze: e.target.value }))}
                    placeholder="VT"
                  />
                </div>
              </div>
              <div>
                <label className="field-label">ลักษณะเป้าหมาย</label>
                <input
                  className="input-field text-xs"
                  value={posForm.label}
                  onChange={(e) => setPosForm((prev) => ({ ...prev, label: e.target.value }))}
                  placeholder="T1001"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="field-label">ส่วนบรรจุ</label>
                  <input
                    className="input-field text-xs"
                    value={posForm.charge}
                    onChange={(e) => setPosForm((prev) => ({ ...prev, charge: e.target.value }))}
                    placeholder="บจ.1"
                  />
                </div>
                <div className="flex items-end pb-2">
                  <label className="flex items-center gap-2 text-xs text-gray-300">
                    <input
                      className="h-4 w-4 accent-fdc-olive"
                      type="checkbox"
                      checked={Boolean(posForm.highAngle)}
                      onChange={(e) => setPosForm((prev) => ({ ...prev, highAngle: e.target.checked }))}
                    />
                    <span>มุมยิงใหญ่</span>
                  </label>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="field-label">Easting</label>
                  <GridCoordinateInput
                    className="input-field text-xs"
                    value={posForm.easting}
                    onValueChange={(value) => setPosForm((prev) => ({ ...prev, easting: value }))}
                    placeholder="3899"
                    required
                  />
                </div>
                <div>
                  <label className="field-label">Northing</label>
                  <GridCoordinateInput
                    className="input-field text-xs"
                    value={posForm.northing}
                    onValueChange={(value) => setPosForm((prev) => ({ ...prev, northing: value }))}
                    placeholder="6718"
                    required
                  />
                </div>
                <div>
                  <label className="field-label">ความสูง</label>
                  <input
                    className="input-field text-xs"
                    type="number"
                    value={posForm.altitude}
                    onChange={(e) => setPosForm((prev) => ({ ...prev, altitude: e.target.value }))}
                    placeholder="150"
                  />
                </div>
              </div>
              </div>
              <div className="mt-auto flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  className="btn-secondary text-xs"
                  onClick={() => {
                    setShowUnitModal(false);
                    setUnitModalType('firing-point');
                    resetPositionForm();
                  }}
                >
                  ยกเลิก
                </button>
                <button className="btn-primary text-xs" type="submit" disabled={savingUnit}>
                  {savingUnit ? 'กำลังบันทึก...' : 'เพิ่มเป้าหมาย'}
                </button>
              </div>
            </form>
          )}
        </div>
      </Modal>
    </div>
  );
}
