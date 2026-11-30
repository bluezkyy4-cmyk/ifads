import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AlertCircle, AlertTriangle, Crosshair, Edit3, Eraser, Eye, GitBranch, Layers3, Link2, ListTree, Minus, Network, Plus, RotateCcw, Save, Scan, Search, Target, Unlink2, Users, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import api from '../../utils/api';
import { useModalHeaderSlot } from '../common/Modal';
import { WARNING_ORDERS } from '../../utils/military';
import { formatDtgStamp } from '../../utils/dtg';
import { entityHistoryLabel, entityHistorySubject, formatEntityRelativeTime } from '../../utils/entityHistory';
import {
  ENTITY_TYPES,
  applyEntityNodeDismissals,
  buildEntityRelationshipModel,
  findTargetAssociationForHistoryEvent,
  isEntityNodeNew,
  resolveEntityActiveId,
  resolveEntityAssociationPath,
  resolveEntitySelectionPath,
} from '../../utils/entityRelationships';
import {
  buildEntityDraft,
  buildEntityMutation,
  validateEntityDraft,
} from '../../utils/entityEditor';
import {
  ENTITY_GRAPH_ZOOM,
  buildEntityGraphLayout,
  calculateEntityGraphFitZoom,
  clampEntityGraphZoom,
  followEntityGraphActivePath,
} from '../../utils/entityGraphLayout';

const TYPE_LABELS = {
  UNIT: 'UNIT',
  FP: 'FIRING POINT',
  OBSERVER: 'OBSERVER',
  TGT: 'TARGET / CFF',
};

const TYPE_SHORT_LABELS = {
  UNIT: 'UNIT',
  FP: 'FP',
  OBSERVER: 'OBSERVER',
  TGT: 'TGT/CFF',
};

// The composite TARGET/CFF mission node joins firing ownership with Observer provenance.
const GRAPH_TYPES = ['UNIT', 'FP', 'TGT', 'OBSERVER'];

const FILTERS = [
  { id: 'all', label: 'ALL' },
  { id: 'connected', label: 'CONNECTED' },
  { id: 'unlinked', label: 'UNLINKED' },
];

const SUMMARY_ITEMS = [
  { id: 'UNIT', label: 'UNIT', Icon: Users },
  { id: 'FP', label: 'FP', Icon: Crosshair },
  { id: 'TGT', label: 'TGT/CFF', Icon: Target },
  { id: 'OBSERVER', label: 'OBSERVER', Icon: Eye },
  { id: 'UNLINKED', label: 'UNLINKED', Icon: Unlink2 },
  { id: 'ORPHAN', label: 'ORPHAN', Icon: AlertCircle },
];

function defaultView(initialView) {
  if (initialView === 'graph' || initialView === 'list') return initialView;
  if (typeof window !== 'undefined' && window.matchMedia?.('(max-width: 767px)').matches) return 'list';
  return 'graph';
}

export function EntityRelationshipHeaderControls({
  counts,
  summary,
  query,
  onQueryChange,
  filter,
  onFilterChange,
  view,
  onViewChange,
}) {
  const [searchOpen, setSearchOpen] = useState(false);
  const searchRef = useRef(null);

  useEffect(() => {
    if (searchOpen) searchRef.current?.focus({ preventScroll: true });
  }, [searchOpen]);

  function closeCompactSearch() {
    setSearchOpen(false);
  }

  return (
    <div className={`entity-modal-header-controls ${searchOpen ? 'is-searching' : ''}`}>
      <div className="entity-modal-header-summary" aria-label={summary}>
        {SUMMARY_ITEMS.map(({ id, label, Icon }) => (
          <span
            key={id}
            className={`entity-modal-header-count entity-summary-${id.toLocaleLowerCase()}`}
            aria-label={`${label} ${counts?.[id] ?? 0}`}
            title={`${label} ${counts?.[id] ?? 0}`}
          >
            <Icon size={14} aria-hidden="true" />
            <span className="entity-modal-header-count-label">{label}</span>
            <strong>{counts?.[id] ?? 0}</strong>
          </span>
        ))}
      </div>

      <div className="entity-modal-header-tools">
        <button
          type="button"
          className="entity-modal-header-icon entity-modal-search-toggle"
          onClick={() => setSearchOpen(true)}
          aria-label="ค้นหา Entity"
          title="SEARCH"
        >
          <Search size={16} aria-hidden="true" />
        </button>

        <label className="entity-modal-header-search">
          <Search size={15} aria-hidden="true" />
          <span className="sr-only">ค้นหา Entity</span>
          <input
            ref={searchRef}
            type="search"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Escape') return;
              event.preventDefault();
              event.stopPropagation();
              closeCompactSearch();
            }}
            placeholder="SEARCH ENTITY"
          />
          <button type="button" onClick={closeCompactSearch} aria-label="ปิดช่องค้นหา" title="CLOSE SEARCH">
            <X size={15} aria-hidden="true" />
          </button>
        </label>

        <div className="entity-modal-header-segment entity-modal-filter-segment" role="group" aria-label="Relationship filter">
          {FILTERS.map((item) => {
            const Icon = item.id === 'all' ? Layers3 : item.id === 'connected' ? Link2 : Unlink2;
            return (
              <button
                key={item.id}
                type="button"
                aria-label={item.label}
                title={item.label}
                aria-pressed={filter === item.id}
                className={filter === item.id ? 'is-active' : ''}
                onClick={() => onFilterChange(item.id)}
              >
                <Icon size={15} aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="entity-modal-header-segment entity-modal-view-segment" role="group" aria-label="Entity view">
          <button type="button" aria-label="Graph view" title="GRAPH" aria-pressed={view === 'graph'} className={view === 'graph' ? 'is-active' : ''} onClick={() => onViewChange('graph')}>
            <GitBranch size={15} aria-hidden="true" /><span>GRAPH</span>
          </button>
          <button type="button" aria-label="List view" title="LIST" aria-pressed={view === 'list'} className={view === 'list' ? 'is-active' : ''} onClick={() => onViewChange('list')}>
            <ListTree size={15} aria-hidden="true" /><span>LIST</span>
          </button>
        </div>
      </div>
    </div>
  );
}

function connectedComponentIds(startId, edges, allowedIds = null) {
  if (!startId) return new Set();
  const adjacency = new Map();
  edges.forEach((edge) => {
    if (allowedIds && (!allowedIds.has(edge.from) || !allowedIds.has(edge.to))) return;
    if (!adjacency.has(edge.from)) adjacency.set(edge.from, []);
    if (!adjacency.has(edge.to)) adjacency.set(edge.to, []);
    adjacency.get(edge.from).push(edge.to);
    adjacency.get(edge.to).push(edge.from);
  });
  const visited = new Set([startId]);
  const queue = [startId];
  while (queue.length) {
    const current = queue.shift();
    (adjacency.get(current) || []).forEach((next) => {
      if (visited.has(next)) return;
      visited.add(next);
      queue.push(next);
    });
  }
  return visited;
}

function buildVisibleModel(model, filter, query) {
  const normalizedQuery = String(query || '').trim().toLocaleLowerCase();
  const baseNodes = model.nodes.filter((node) => {
    if (filter === 'connected') return !node.unlinked && !node.orphan;
    if (filter === 'unlinked') return node.unlinked;
    return true;
  });
  const allowedIds = new Set(baseNodes.map((node) => node.id));
  let visibleIds = allowedIds;
  if (normalizedQuery) {
    const matches = baseNodes.filter((node) => node.searchText.includes(normalizedQuery));
    visibleIds = new Set();
    matches.forEach((node) => {
      connectedComponentIds(node.id, model.edges, allowedIds).forEach((id) => visibleIds.add(id));
    });
  }
  return {
    nodes: baseNodes.filter((node) => visibleIds.has(node.id)),
    edges: model.edges.filter((edge) => visibleIds.has(edge.from) && visibleIds.has(edge.to)),
  };
}

function RelationshipNode({
  node,
  selected,
  previewed,
  dimmed,
  onSelect,
  onHoverStart,
  onHoverEnd,
  onFocusStart,
  onFocusEnd,
  interactive = true,
  now,
}) {
  const className = `entity-node entity-node-${node.type.toLocaleLowerCase()} ${selected ? 'is-selected' : ''} ${previewed ? 'is-previewed' : ''} ${dimmed ? 'is-dimmed' : ''} ${node.unlinked ? 'is-unlinked' : ''} ${node.orphan ? 'is-orphan' : ''}`;
  const isNew = isEntityNodeNew(node, now);
  const activityAt = node.activityAt || node.createdAt;
  const relativeTime = formatEntityRelativeTime(activityAt, now);
  const statusText = [node.manual ? 'MANUAL' : '', node.unlinked ? 'UNLINKED' : '', node.orphan ? 'ORPHAN' : '', isNew ? 'NEW' : ''].filter(Boolean);
  const content = (
    <>
      {(isNew || node.orphan) ? (
        <span className="entity-node-badges" aria-hidden="true">
          {isNew ? <span className="is-new">NEW</span> : null}
          {node.orphan ? <span className="is-orphan" title="ORPHAN">O</span> : null}
        </span>
      ) : null}
      <strong>{node.label}</strong>
      <small>{node.subtitle || '—'}</small>
      {relativeTime ? <time className="entity-node-time" dateTime={activityAt} title={formatDtgStamp(activityAt) || activityAt}>{relativeTime}</time> : null}
    </>
  );

  if (!interactive) {
    return (
      <span
        className={className}
        title={`${TYPE_LABELS[node.type]} · ${node.label}${node.subtitle ? ` · ${node.subtitle}` : ''}${statusText.length ? ` · ${statusText.join(' · ')}` : ''}`}
      >
        {content}
      </span>
    );
  }

  return (
    <button
      type="button"
      className={className}
      aria-pressed={selected}
      aria-label={`${TYPE_LABELS[node.type]} ${node.label}${statusText.length ? ` ${statusText.join(' ')}` : ''}`}
      title={`${TYPE_LABELS[node.type]} · ${node.label}${node.subtitle ? ` · ${node.subtitle}` : ''}${statusText.length ? ` · ${statusText.join(' · ')}` : ''}`}
      onClick={() => onSelect(node.id)}
      onMouseEnter={() => onHoverStart(node.id)}
      onMouseLeave={() => onHoverEnd(node.id)}
      onFocus={() => onFocusStart(node.id)}
      onBlur={() => onFocusEnd(node.id)}
    >
      {content}
    </button>
  );
}

function EntityGraph({
  nodes,
  edges,
  selectedId,
  activeId,
  activePathIds,
  activePathEdgeIds,
  overlayEdges = [],
  onSelect,
  onHoverStart,
  onHoverEnd,
  onFocusStart,
  onFocusEnd,
  markerId,
  now,
  zoom,
  onZoomChange,
}) {
  const scrollRef = useRef(null);
  const scrollFrameRef = useRef(0);
  const pendingZoomScrollRef = useRef(null);
  const [viewport, setViewport] = useState({ width: 0, height: 0, scrollTop: 0, scrollLeft: 0 });
  const layout = useMemo(
    () => buildEntityGraphLayout(nodes, viewport.width, { types: GRAPH_TYPES }),
    [nodes, viewport.width],
  );
  const { width, height, columnGap, columns, config } = layout;
  const positions = useMemo(() => followEntityGraphActivePath({
    nodes,
    positions: layout.positions,
    activePathIds,
    activeId,
    scrollTop: viewport.scrollTop,
    viewportHeight: viewport.height,
    zoom,
    canvasHeight: height,
    config,
  }), [activeId, activePathIds, config, height, layout.positions, nodes, viewport.height, viewport.scrollTop, zoom]);
  const scaledWidth = Math.max(1, Math.round(width * zoom));
  const scaledHeight = Math.max(1, Math.round(height * zoom));
  const renderNodes = useMemo(() => [...nodes].sort((left, right) => (
    Number(activePathIds.has(left.id)) - Number(activePathIds.has(right.id))
  )), [activePathIds, nodes]);

  function updateViewport() {
    const element = scrollRef.current;
    if (!element) return;
    const next = {
      width: element.clientWidth,
      height: element.clientHeight,
      scrollTop: element.scrollTop,
      scrollLeft: element.scrollLeft,
    };
    setViewport((current) => (
      current.width === next.width
      && current.height === next.height
      && current.scrollTop === next.scrollTop
      && current.scrollLeft === next.scrollLeft
        ? current
        : next
    ));
  }

  function handleScroll() {
    if (scrollFrameRef.current) return;
    scrollFrameRef.current = window.requestAnimationFrame(() => {
      scrollFrameRef.current = 0;
      updateViewport();
    });
  }

  function changeZoom(nextValue, { resetScroll = false } = {}) {
    const element = scrollRef.current;
    const nextZoom = clampEntityGraphZoom(nextValue);
    if (!element) return;
    if (nextZoom === zoom) {
      if (resetScroll) {
        element.scrollLeft = 0;
        element.scrollTop = 0;
        updateViewport();
      }
      return;
    }
    if (resetScroll) {
      pendingZoomScrollRef.current = { left: 0, top: 0 };
    } else {
      const logicalCenterX = (element.scrollLeft + (element.clientWidth / 2)) / zoom;
      const logicalCenterY = (element.scrollTop + (element.clientHeight / 2)) / zoom;
      pendingZoomScrollRef.current = {
        left: Math.max(0, (logicalCenterX * nextZoom) - (element.clientWidth / 2)),
        top: Math.max(0, (logicalCenterY * nextZoom) - (element.clientHeight / 2)),
      };
    }
    onZoomChange(nextZoom);
  }

  function fitGraph() {
    const nextZoom = calculateEntityGraphFitZoom({
      width,
      height,
      viewportWidth: viewport.width,
      viewportHeight: viewport.height,
    });
    changeZoom(nextZoom, { resetScroll: true });
  }

  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return undefined;
    updateViewport();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateViewport);
      return () => window.removeEventListener('resize', updateViewport);
    }
    const observer = new ResizeObserver(updateViewport);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const pending = pendingZoomScrollRef.current;
    const element = scrollRef.current;
    if (!pending || !element) return undefined;
    pendingZoomScrollRef.current = null;
    const frame = window.requestAnimationFrame(() => {
      element.scrollLeft = pending.left;
      element.scrollTop = pending.top;
      updateViewport();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [zoom]);

  useEffect(() => () => {
    if (scrollFrameRef.current) window.cancelAnimationFrame(scrollFrameRef.current);
  }, []);

  return (
    <div className="entity-graph-shell">
      <div className="entity-graph-zoom" role="group" aria-label="Entity graph zoom controls">
        <button
          type="button"
          onClick={() => changeZoom(zoom - ENTITY_GRAPH_ZOOM.step)}
          disabled={zoom <= ENTITY_GRAPH_ZOOM.minimum}
          aria-label="Zoom out Entity graph"
          title="Zoom out"
        >
          <Minus size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="entity-graph-zoom-value"
          onClick={() => changeZoom(1)}
          aria-label={`Reset Entity graph zoom from ${Math.round(zoom * 100)} percent to 100 percent`}
          title="Reset zoom to 100%"
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          type="button"
          onClick={() => changeZoom(zoom + ENTITY_GRAPH_ZOOM.step)}
          disabled={zoom >= ENTITY_GRAPH_ZOOM.maximum}
          aria-label="Zoom in Entity graph"
          title="Zoom in"
        >
          <Plus size={16} aria-hidden="true" />
        </button>
        <button type="button" className="entity-graph-fit" onClick={fitGraph} aria-label="Fit Entity graph in viewport" title="Fit graph">
          <Scan size={15} aria-hidden="true" /><span>FIT</span>
        </button>
      </div>
      <div ref={scrollRef} className="entity-graph-scroll" role="region" aria-label="Entity relationship graph" tabIndex="0" onScroll={handleScroll}>
      <svg
        className="entity-graph"
        viewBox={`0 0 ${width} ${height}`}
        width={scaledWidth}
        height={scaledHeight}
        role="group"
        aria-label={`Graph with ${nodes.length} entities and ${edges.length + overlayEdges.length} relationships`}
      >
        <defs>
          <marker id={markerId} markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto" markerUnits="strokeWidth">
            <path d="M0,0 L8,4 L0,8 z" className="entity-edge-arrow" />
          </marker>
          <marker id={`${markerId}-departed`} markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto" markerUnits="strokeWidth">
            <path d="M0,0 L8,4 L0,8 z" className="entity-edge-arrow is-departed" />
          </marker>
        </defs>
        {GRAPH_TYPES.map((type, columnIndex) => (
          <g key={type} className="entity-graph-column-label">
            <text x={config.marginX + (columnIndex * (config.nodeWidth + columnGap))} y="28">{TYPE_LABELS[type]}</text>
            <text x={config.marginX + (columnIndex * (config.nodeWidth + columnGap)) + config.nodeWidth} y="28" textAnchor="end">
              {columns[type].length}
            </text>
            <line
              x1={config.marginX + (columnIndex * (config.nodeWidth + columnGap))}
              x2={config.marginX + (columnIndex * (config.nodeWidth + columnGap)) + config.nodeWidth}
              y1="39"
              y2="39"
            />
          </g>
        ))}
        <g className="entity-graph-edges">
          {[...edges, ...overlayEdges].map((edge) => {
            const from = positions.get(edge.from);
            const to = positions.get(edge.to);
            if (!from || !to) return null;
            const flowsRight = from.x < to.x;
            const x1 = flowsRight ? from.x + config.nodeWidth : from.x;
            const y1 = from.y + (config.nodeHeight / 2);
            const x2 = flowsRight ? to.x : to.x + config.nodeWidth;
            const y2 = to.y + (config.nodeHeight / 2);
            const bend = Math.max(20, Math.abs(x2 - x1) * 0.48);
            const highlighted = activePathEdgeIds.has(edge.id);
            const dimmed = activeId && !highlighted;
            return (
              <path
                key={edge.id}
                d={flowsRight
                  ? `M ${x1} ${y1} C ${x1 + bend} ${y1}, ${x2 - bend} ${y2}, ${x2} ${y2}`
                  : `M ${x1} ${y1} C ${x1 - bend} ${y1}, ${x2 + bend} ${y2}, ${x2} ${y2}`}
                className={`entity-edge ${highlighted ? 'is-highlighted' : ''} ${dimmed ? 'is-dimmed' : ''} ${edge.orphan ? 'is-orphan' : ''} ${edge.departed ? 'is-departed' : ''}`}
                markerEnd={`url(#${edge.departed ? `${markerId}-departed` : markerId})`}
              >
                {edge.label ? <title>{edge.label}</title> : null}
              </path>
            );
          })}
        </g>
        <g className="entity-graph-nodes">
          {renderNodes.map((node) => {
            const position = positions.get(node.id);
            if (!position) return null;
            const selected = node.id === selectedId;
            const previewed = node.id === activeId && node.id !== selectedId;
            const dimmed = Boolean(activeId && !activePathIds.has(node.id));
            return (
              <foreignObject
                key={node.id}
                x={position.x}
                y={position.y}
                width={config.nodeWidth}
                height={config.nodeHeight}
                className={activePathIds.has(node.id) ? 'is-active-path' : undefined}
              >
                <div xmlns="http://www.w3.org/1999/xhtml" className="entity-node-foreign">
                  <RelationshipNode
                    node={node}
                    selected={selected}
                    previewed={previewed}
                    dimmed={dimmed}
                    onSelect={onSelect}
                    onHoverStart={onHoverStart}
                    onHoverEnd={onHoverEnd}
                    onFocusStart={onFocusStart}
                    onFocusEnd={onFocusEnd}
                    now={now}
                  />
                </div>
              </foreignObject>
            );
          })}
        </g>
      </svg>
      </div>
    </div>
  );
}

function EntityTree({
  nodes,
  edges,
  selectedId,
  activeId,
  activePathIds,
  onSelect,
  onHoverStart,
  onHoverEnd,
  onFocusStart,
  onFocusEnd,
  now,
}) {
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const childrenById = new Map();
  const incoming = new Set();
  edges.forEach((edge) => {
    if (!nodeById.has(edge.from) || !nodeById.has(edge.to)) return;
    if (!childrenById.has(edge.from)) childrenById.set(edge.from, []);
    childrenById.get(edge.from).push(nodeById.get(edge.to));
    incoming.add(edge.to);
  });
  const roots = nodes.filter((node) => !incoming.has(node.id));
  const seenRootIds = new Set(roots.map((node) => node.id));
  nodes.forEach((node) => {
    if (!seenRootIds.has(node.id) && node.type === 'UNIT') {
      roots.push(node);
      seenRootIds.add(node.id);
    }
  });

  function renderBranch(node, path = new Set()) {
    if (path.has(node.id)) return null;
    const nextPath = new Set(path).add(node.id);
    const children = childrenById.get(node.id) || [];
    const content = (
      <RelationshipNode
        node={node}
        selected={node.id === selectedId}
        previewed={node.id === activeId && node.id !== selectedId}
        dimmed={Boolean(activeId && !activePathIds.has(node.id))}
        onSelect={onSelect}
        onHoverStart={onHoverStart}
        onHoverEnd={onHoverEnd}
        onFocusStart={onFocusStart}
        onFocusEnd={onFocusEnd}
        now={now}
      />
    );
    if (!children.length) return <li key={`${[...path].join('/')}:${node.id}`}>{content}</li>;
    return (
      <li key={`${[...path].join('/')}:${node.id}`}>
        <details open>
          <summary
            aria-label={`แสดงความสัมพันธ์ของ ${node.label}`}
            onClick={() => onSelect(node.id)}
            onMouseEnter={() => onHoverStart(node.id)}
            onMouseLeave={() => onHoverEnd(node.id)}
            onFocus={() => onFocusStart(node.id)}
            onBlur={() => onFocusEnd(node.id)}
          >
            <RelationshipNode
              node={node}
              selected={node.id === selectedId}
              previewed={node.id === activeId && node.id !== selectedId}
              dimmed={Boolean(activeId && !activePathIds.has(node.id))}
              onSelect={onSelect}
              interactive={false}
              now={now}
            />
          </summary>
          <ul>{children.map((child) => renderBranch(child, nextPath))}</ul>
        </details>
      </li>
    );
  }

  return (
    <div className="entity-tree-scroll" role="region" aria-label="Entity relationship list">
      {roots.length ? <ul className="entity-tree">{roots.map((node) => renderBranch(node))}</ul> : (
        <div className="entity-empty">NO ENTITY RELATIONSHIPS</div>
      )}
    </div>
  );
}

function editorFields(node, scenario) {
  if (node?.type === 'UNIT') return [
    { name: 'callSign', label: 'CALL SIGN', required: true },
    { name: 'unitName', label: 'UNIT NAME', required: true },
    { name: 'shortName', label: 'SHORT NAME' },
    { name: 'gunCount', label: 'GUNS', numeric: true, required: true },
    { name: 'azimuthOfLay', label: 'AOL', numeric: true },
    { name: 'deflection', label: 'DF', numeric: true },
  ];
  if (node?.type === 'FP') return [
    {
      name: 'firingUnitId', label: 'FIRING UNIT', required: true, type: 'select',
      options: (scenario?.firingUnits || []).map((unit) => ({ value: unit.id, label: unit.shortName || unit.unitName || unit.callSign })),
    },
    { name: 'name', label: 'FP NAME', required: true },
    { name: 'easting', label: 'EASTING', numeric: true, required: true },
    { name: 'northing', label: 'NORTHING', numeric: true, required: true },
    { name: 'altitude', label: 'ALT', numeric: true, required: true },
    { name: 'azimuthOfLay', label: 'AOL', numeric: true },
    { name: 'deflection', label: 'DF', numeric: true },
  ];
  if (node?.type === 'OBSERVER') return [
    { name: 'callSign', label: 'CALL SIGN', required: true },
    { name: 'name', label: 'NAME', required: true },
    { name: 'shortName', label: 'SHORT NAME' },
    { name: 'easting', label: 'EASTING', numeric: true, required: true },
    { name: 'northing', label: 'NORTHING', numeric: true, required: true },
    { name: 'altitude', label: 'ALT', numeric: true },
  ];
  if (node?.type === 'TGT' && node.manual) return [
    { name: 'label', label: 'LABEL', required: true },
    { name: 'easting', label: 'EASTING', numeric: true, required: true },
    { name: 'northing', label: 'NORTHING', numeric: true, required: true },
    { name: 'altitude', label: 'ALT', numeric: true, required: true },
  ];
  if (node?.type === 'TGT') return [
    {
      name: 'observerId', label: 'OBSERVER', type: 'select', allowEmpty: true,
      options: (scenario?.observers || []).map((observer) => ({ value: observer.id, label: observer.shortName || observer.name || observer.callSign })),
    },
    {
      name: 'warningOrder', label: 'WARNING ORDER', type: 'select', required: true,
      options: Array.from(new Set([
        node.data?.cff?.warningOrder,
        ...WARNING_ORDERS,
      ].filter(Boolean))).map((value) => ({ value, label: value })),
    },
    { name: 'easting', label: 'EASTING', numeric: true, required: true },
    { name: 'northing', label: 'NORTHING', numeric: true, required: true },
    { name: 'altitude', label: 'ALT', numeric: true, required: true },
    { name: 'targetDescription', label: 'DESCRIPTION' },
    { name: 'size', label: 'SIZE' },
  ];
  return [];
}

function EntityEditForm({ node, scenario, draft, errors, saving, remoteChanged, onChange, onBlur, onSave, onCancel }) {
  const fields = editorFields(node, scenario);
  return (
    <form className="entity-edit-form" onSubmit={onSave} noValidate>
      {remoteChanged ? (
        <div className="entity-edit-remote-warning" role="status">
          <AlertTriangle size={16} aria-hidden="true" />
          ข้อมูลจาก Server เปลี่ยนระหว่างแก้ไข ระบบคงค่าที่คุณแก้ไว้และอัปเดตช่องอื่นแล้ว
        </div>
      ) : null}
      <div className="entity-edit-grid">
        {fields.map((field) => {
          const id = `entity-edit-${node.id.replaceAll(':', '-')}-${field.name}`;
          return (
            <label key={field.name} className="entity-edit-field" htmlFor={id}>
              <span>{field.label}{field.required ? ' *' : ''}</span>
              {field.type === 'select' ? (
                <select
                  id={id}
                  value={draft[field.name] ?? ''}
                  onChange={(event) => onChange(field.name, event.target.value)}
                  onBlur={() => onBlur(field.name)}
                  aria-invalid={Boolean(errors[field.name])}
                  disabled={saving}
                >
                  {field.allowEmpty ? <option value="">— UNLINKED —</option> : null}
                  {field.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              ) : (
                <input
                  id={id}
                  type="text"
                  inputMode={field.numeric ? 'decimal' : undefined}
                  value={draft[field.name] ?? ''}
                  onChange={(event) => onChange(field.name, event.target.value)}
                  onBlur={() => onBlur(field.name)}
                  aria-invalid={Boolean(errors[field.name])}
                  disabled={saving}
                />
              )}
              {errors[field.name] ? <small role="alert">{errors[field.name]}</small> : null}
            </label>
          );
        })}
      </div>
      <div className="entity-edit-actions">
        <button type="button" className="entity-detail-action is-cancel" onClick={onCancel} disabled={saving}>
          <X size={16} aria-hidden="true" /> CANCEL
        </button>
        <button type="submit" className="entity-detail-action is-save" disabled={saving}>
          <Save size={16} aria-hidden="true" /> {saving ? 'SAVING…' : 'SAVE'}
        </button>
      </div>
    </form>
  );
}

function EntityDetails({
  node,
  relationCount,
  scenario,
  canEdit,
  editing,
  draft,
  errors,
  saving,
  remoteChanged,
  now,
  onStartEdit,
  onChange,
  onBlur,
  onSave,
  onCancel,
  history,
  historyLoading,
  historyError,
  historyCursor,
  historyTargetLabels,
  historyAssociationById,
  selectedAssociationKey,
  onHistoryAssociationHover,
  onHistoryAssociationFocus,
  onHistoryAssociationSelect,
  onRetryHistory,
  onLoadMoreHistory,
  activationTargets,
  activationDisabledReason,
  activatingDestination,
  onActivate,
  canDismissOrphan,
  dismissingOrphan,
  onDismissOrphan,
}) {
  if (!node) {
    return (
      <aside className="entity-detail-rail" aria-label="Entity detail">
        <Network size={28} aria-hidden="true" />
        <strong>SELECT ENTITY</strong>
        <span>เลือก node เพื่อดูรายละเอียดและเส้นทางที่สัมพันธ์กัน</span>
      </aside>
    );
  }
  const isNew = isEntityNodeNew(node, now);
  const detailTags = [...node.tags];
  if (isNew) detailTags.unshift('NEW');
  return (
    <aside className={`entity-detail-rail has-selection entity-detail-${node.type.toLocaleLowerCase()}`} aria-label={`รายละเอียด ${node.label}`}>
      <div className="entity-detail-body">
        <div className="entity-detail-heading">
          <div className="entity-detail-title-row">
            <span>{TYPE_LABELS[node.type]}</span>
            <div className="entity-detail-title-actions">
              {canDismissOrphan && node.orphan && !editing ? (
                <button
                  type="button"
                  className="entity-detail-action is-clear-node"
                  onClick={onDismissOrphan}
                  disabled={dismissingOrphan}
                  aria-label={`CLEAR NODE ${node.label}`}
                >
                  <Eraser size={15} aria-hidden="true" /> {dismissingOrphan ? 'CLEARING…' : 'CLEAR NODE'}
                </button>
              ) : null}
              {canEdit && !node.orphan && !editing ? (
                <button type="button" className="entity-detail-action" onClick={onStartEdit}>
                  <Edit3 size={15} aria-hidden="true" /> EDIT
                </button>
              ) : null}
            </div>
          </div>
          <strong>{node.label}</strong>
          {detailTags.length ? (
            <div className="entity-detail-tags">
              {detailTags.map((tag) => <span key={tag} className={`is-${tag.toLocaleLowerCase()}`}>{tag}</span>)}
            </div>
          ) : null}
        </div>
        {editing ? (
          <EntityEditForm
            node={node}
            scenario={scenario}
            draft={draft}
            errors={errors}
            saving={saving}
            remoteChanged={remoteChanged}
            onChange={onChange}
            onBlur={onBlur}
            onSave={onSave}
            onCancel={onCancel}
          />
        ) : (
          <dl>
            <div><dt>RELATIONSHIPS</dt><dd>{relationCount}</dd></div>
            {node.details.map((item) => (
              <div key={`${item.label}:${item.value}`}>
                <dt>{item.label}</dt>
                <dd>{String(item.value)}</dd>
              </div>
            ))}
          </dl>
        )}
        <section className="entity-history" aria-label={`History ของ ${node.label}`}>
          <div className="entity-history-heading"><strong>HISTORY</strong><span>{history.length}</span></div>
          {historyError ? (
            <div className="entity-history-state is-error"><span>{historyError}</span><button type="button" onClick={onRetryHistory}>RETRY</button></div>
          ) : null}
          {!historyLoading && !historyError && history.length === 0 ? <div className="entity-history-state">NO HISTORY</div> : null}
          <ol>
            {history.map((item) => {
              const display = entityHistoryLabel(item, { targetLabels: historyTargetLabels });
              const detail = display.context;
              const relativeTime = formatEntityRelativeTime(item.occurredAt, now);
              const association = historyAssociationById.get(item.id) || null;
              const selected = Boolean(association?.key && association.key === selectedAssociationKey);
              const staleIssuedRecord = node.type === 'TGT' && item.eventType === 'TARGET_FIRE_ORDER_ISSUED' && !association;
              const rowLabel = [display.title, detail, relativeTime, staleIssuedRecord ? 'Fire Order no longer active' : ''].filter(Boolean).join(' : ');
              const content = (
                <>
                  <span className="entity-history-copy">
                    <strong>{display.title}</strong>
                    {detail ? <span> : {detail}</span> : null}
                  </span>
                  <time dateTime={item.occurredAt} title={formatDtgStamp(item.occurredAt) || item.occurredAt}>{relativeTime}</time>
                </>
              );
              return (
                <li key={item.id} className={`entity-history-line ${association ? 'is-actionable' : ''} ${selected ? 'is-selected' : ''} ${staleIssuedRecord ? 'is-stale' : ''}`.trim()}>
                  {association ? (
                    <button
                      type="button"
                      className="entity-history-relation"
                      title={rowLabel}
                      aria-label={`${rowLabel}; เลือกความสัมพันธ์นี้`}
                      aria-pressed={selected}
                      onMouseEnter={() => onHistoryAssociationHover(association.key)}
                      onMouseLeave={() => onHistoryAssociationHover('')}
                      onFocus={() => onHistoryAssociationFocus(association.key)}
                      onBlur={() => onHistoryAssociationFocus('')}
                      onClick={() => onHistoryAssociationSelect(association.key)}
                    >
                      {content}
                    </button>
                  ) : (
                    <div className="entity-history-static" title={rowLabel} aria-label={rowLabel}>{content}</div>
                  )}
                </li>
              );
            })}
          </ol>
          {historyLoading ? <div className="entity-history-state">LOADING…</div> : null}
          {historyCursor && !historyLoading ? <button type="button" className="entity-history-more" onClick={onLoadMoreHistory}>LOAD MORE</button> : null}
        </section>
      </div>
      {node.type === 'TGT' && activationTargets.length ? (
        <footer className="entity-detail-footer">
          {activationDisabledReason ? <p role="status" aria-live="polite">{activationDisabledReason}</p> : null}
          <div className={`entity-activation-actions ${activationTargets.length > 1 ? 'is-dual' : ''}`}>
            {activationTargets.map((target) => (
              <button
                key={target.id}
                type="button"
                className={`entity-activate-button ${target.id === 'dual-left' ? 'is-left' : target.id === 'dual-right' ? 'is-right' : ''}`.trim()}
                disabled={Boolean(activationDisabledReason || activatingDestination)}
                onClick={() => onActivate(target.id)}
              >
                {activatingDestination === target.id ? 'ACTIVATING…' : target.label}
              </button>
            ))}
          </div>
        </footer>
      ) : null}
    </aside>
  );
}

export default function EntityRelationshipViewer({
  scenario,
  missions,
  initialView = null,
  className = '',
  canEdit = false,
  onRefresh = null,
  lastServerEvent = null,
  activationTargets = [],
  onActivateContext = null,
  controlsPlacement = 'body',
  socket = null,
}) {
  const modalHeaderSlot = useModalHeaderSlot();
  const markerId = `entity-arrow-${useId().replaceAll(':', '')}`;
  const baseModel = useMemo(() => buildEntityRelationshipModel(scenario, missions), [scenario, missions]);
  const historyTargetLabels = useMemo(() => new Map((missions || []).map((mission) => [
    String(mission.id),
    mission.targetNumber || mission.cff?.targetNumber
      ? `TGT ${mission.targetNumber || mission.cff?.targetNumber}`
      : `CFF#${mission.cffNumber}`,
  ])), [missions]);
  const [historySummary, setHistorySummary] = useState({});
  const [dismissedNodeKeys, setDismissedNodeKeys] = useState([]);
  const [dismissalsLoaded, setDismissalsLoaded] = useState(false);
  const [dismissingNodeKey, setDismissingNodeKey] = useState('');
  const dismissalModel = useMemo(
    () => applyEntityNodeDismissals(baseModel, dismissedNodeKeys),
    [baseModel, dismissedNodeKeys],
  );
  const model = useMemo(() => ({
    ...dismissalModel,
    nodes: dismissalModel.nodes.map((node) => ({ ...node, activityAt: historySummary?.[node.type]?.[node.entityId] || node.createdAt })),
  }), [dismissalModel, historySummary]);
  const [view, setView] = useState(() => defaultView(initialView));
  const [graphZoom, setGraphZoom] = useState(1);
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [hoveredId, setHoveredId] = useState('');
  const [focusedId, setFocusedId] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({});
  const [dirtyFields, setDirtyFields] = useState([]);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [remoteChanged, setRemoteChanged] = useState(false);
  const [editSignature, setEditSignature] = useState('');
  const [history, setHistory] = useState([]);
  const [historyCursor, setHistoryCursor] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [selectedAssociationKey, setSelectedAssociationKey] = useState('');
  const [hoveredAssociationKey, setHoveredAssociationKey] = useState('');
  const [focusedAssociationKey, setFocusedAssociationKey] = useState('');
  const [activatingDestination, setActivatingDestination] = useState('');
  const historyRequestRef = useRef(0);
  const dismissalRequestRef = useRef(0);
  const visible = useMemo(() => buildVisibleModel(model, filter, query), [filter, model, query]);
  const visibleNodeIds = useMemo(() => new Set(visible.nodes.map((node) => node.id)), [visible.nodes]);
  const selectedNode = model.nodes.find((node) => node.id === selectedId) || null;
  const selectedSignature = selectedNode ? JSON.stringify(selectedNode.data || null) : '';
  const selectedTargetAssociations = useMemo(() => (
    selectedNode?.type === 'TGT'
      ? (model.targetAssociations.get(selectedNode.id) || []).filter((association) => (
        association?.key && association?.missionId && association?.firingPointId && association?.firingUnitId && !association?.orphan
      ))
      : []
  ), [model.targetAssociations, selectedNode]);
  const selectedTargetAssociationKeys = selectedTargetAssociations.map((association) => association.key).join('|');
  const selectedAssociation = selectedTargetAssociations.find((association) => association.key === selectedAssociationKey) || null;
  const previewAssociationKey = hoveredAssociationKey || focusedAssociationKey || selectedAssociationKey;
  const previewAssociation = selectedTargetAssociations.find((association) => association.key === previewAssociationKey) || null;
  const historyAssociationById = useMemo(() => new Map(history.map((item) => [
    item.id,
    selectedNode?.type === 'TGT'
      ? findTargetAssociationForHistoryEvent(selectedNode.id, item, model.targetAssociations)
      : null,
  ])), [history, model.targetAssociations, selectedNode]);
  const activeId = resolveEntityActiveId(selectedId, hoveredId, focusedId, editing);
  const selectedPath = useMemo(
    () => resolveEntitySelectionPath(selectedId, model.nodes, model.edges, model.targetAssociations),
    [model.edges, model.nodes, model.targetAssociations, selectedId],
  );
  const activePath = useMemo(() => (
    !editing && activeId === selectedId && selectedNode?.type === 'TGT' && previewAssociation
      ? resolveEntityAssociationPath(selectedNode.id, previewAssociation, model.nodes, model.edges)
      : resolveEntitySelectionPath(activeId, model.nodes, model.edges, model.targetAssociations)
  ), [activeId, editing, model.edges, model.nodes, model.targetAssociations, previewAssociation, selectedId, selectedNode]);
  const selectedPathIds = selectedPath.nodeIds;
  const selectedPathEdgeIds = selectedPath.edgeIds;
  const activePathIds = activePath.nodeIds;
  const activePathEdgeIds = activePath.edgeIds;
  const relationCount = selectedId
    ? model.edges.filter((edge) => edge.from === selectedId || edge.to === selectedId).length
    : 0;

  async function loadSummary() {
    if (!scenario?.id) return;
    try {
      const response = await api.get(`/scenarios/${scenario.id}/entity-history/summary`);
      setHistorySummary(response.data || {});
    } catch {
      // Creation timestamps remain a safe fallback when history is unavailable.
    }
  }

  async function loadDismissals() {
    if (!scenario?.id) {
      dismissalRequestRef.current += 1;
      setDismissedNodeKeys([]);
      setDismissalsLoaded(false);
      return;
    }
    const requestId = ++dismissalRequestRef.current;
    setDismissedNodeKeys([]);
    setDismissalsLoaded(false);
    try {
      const response = await api.get(`/scenarios/${scenario.id}/entity-node-dismissals`);
      if (requestId !== dismissalRequestRef.current) return;
      setDismissedNodeKeys(Array.isArray(response.data?.nodeKeys) ? response.data.nodeKeys : []);
    } catch (error) {
      if (requestId !== dismissalRequestRef.current) return;
      setDismissedNodeKeys([]);
      toast.error(error.response?.data?.error || 'โหลดรายการ CLEAR NODE ไม่สำเร็จ');
    } finally {
      if (requestId === dismissalRequestRef.current) setDismissalsLoaded(true);
    }
  }

  async function loadHistory({ append = false } = {}) {
    const subject = entityHistorySubject(selectedNode);
    if (!scenario?.id || !subject) {
      setHistory([]); setHistoryCursor(null); setHistoryError('');
      return;
    }
    const requestId = ++historyRequestRef.current;
    setHistoryLoading(true); setHistoryError('');
    try {
      const response = await api.get(`/scenarios/${scenario.id}/entity-history`, { params: { ...subject, limit: 20, ...(append && historyCursor ? { cursor: historyCursor } : {}) } });
      if (requestId !== historyRequestRef.current) return;
      const incoming = response.data?.items || [];
      setHistory((current) => append ? [...current, ...incoming.filter((item) => !current.some((row) => row.id === item.id))] : incoming);
      setHistoryCursor(response.data?.nextCursor || null);
    } catch (error) {
      if (requestId === historyRequestRef.current) setHistoryError(error.response?.data?.error || 'โหลด History ไม่สำเร็จ');
    } finally {
      if (requestId === historyRequestRef.current) setHistoryLoading(false);
    }
  }

  useEffect(() => { loadSummary(); }, [scenario?.id, lastServerEvent]);
  useEffect(() => { loadDismissals(); }, [scenario?.id]);
  useEffect(() => { loadHistory(); }, [scenario?.id, selectedId]);
  useEffect(() => {
    if (!lastServerEvent || !selectedId) return;
    loadHistory();
  }, [lastServerEvent]);

  useEffect(() => {
    const delay = 60_000 - (Date.now() % 60_000) + 20;
    const timeout = window.setTimeout(() => setNow(Date.now()), delay);
    return () => window.clearTimeout(timeout);
  }, [now]);

  useEffect(() => {
    if (selectedId && !baseModel.nodes.some((node) => node.id === selectedId)) {
      setSelectedId('');
      setEditing(false);
      setDirtyFields([]);
      toast.error('Entity ที่กำลังดูถูกลบจาก Server');
    }
  }, [baseModel.nodes, selectedId]);

  useEffect(() => {
    if (!socket || !scenario?.id) return undefined;
    const handleDismissalUpdate = (payload = {}) => {
      if (String(payload.scenarioId || '') !== String(scenario.id)) return;
      const nodeKey = String(payload.nodeKey || '');
      if (!nodeKey) return;
      setDismissedNodeKeys((current) => payload.dismissed
        ? [...new Set([...current, nodeKey])]
        : current.filter((key) => key !== nodeKey));
    };
    socket.on('entity-node-dismissals:updated', handleDismissalUpdate);
    return () => socket.off('entity-node-dismissals:updated', handleDismissalUpdate);
  }, [scenario?.id, socket]);

  useEffect(() => {
    if (selectedId && !visibleNodeIds.has(selectedId) && !editing) setSelectedId('');
  }, [editing, selectedId, visibleNodeIds]);

  useEffect(() => {
    if (hoveredId && !visibleNodeIds.has(hoveredId)) setHoveredId('');
    if (focusedId && !visibleNodeIds.has(focusedId)) setFocusedId('');
  }, [focusedId, hoveredId, visibleNodeIds]);

  useEffect(() => {
    setHoveredId('');
    setFocusedId('');
    setHoveredAssociationKey('');
    setFocusedAssociationKey('');
  }, [filter, query, view]);

  useEffect(() => {
    setHoveredAssociationKey('');
    setFocusedAssociationKey('');
    if (selectedNode?.type !== 'TGT') {
      setSelectedAssociationKey('');
      return;
    }
    setSelectedAssociationKey((current) => {
      if (selectedTargetAssociations.some((association) => association.key === current)) return current;
      return selectedTargetAssociations.length === 1 ? selectedTargetAssociations[0].key : '';
    });
  // The signature keeps a selected relationship stable across equivalent realtime snapshots.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, selectedTargetAssociationKeys]);

  useEffect(() => {
    setNow(Date.now());
  }, [model]);

  useEffect(() => {
    const expiries = model.nodes
      .map((node) => Date.parse(node.createdAt || '') + (5 * 60 * 1000))
      .filter((expiry) => Number.isFinite(expiry) && expiry > now);
    if (!expiries.length) return undefined;
    const delay = Math.max(100, Math.min(...expiries) - Date.now() + 20);
    const timer = window.setTimeout(() => setNow(Date.now()), delay);
    return () => window.clearTimeout(timer);
  }, [model.nodes, now]);

  useEffect(() => {
    if (!editing || !selectedNode || !editSignature || selectedSignature === editSignature) return;
    const latestDraft = buildEntityDraft(selectedNode);
    const dirty = new Set(dirtyFields);
    setDraft((current) => Object.fromEntries(
      Object.keys(latestDraft).map((field) => [field, dirty.has(field) ? current[field] : latestDraft[field]]),
    ));
    setRemoteChanged(true);
    setEditSignature(selectedSignature);
  }, [dirtyFields, editSignature, editing, lastServerEvent, selectedNode, selectedSignature]);

  function resetEdit() {
    setEditing(false);
    setDraft({});
    setDirtyFields([]);
    setErrors({});
    setRemoteChanged(false);
    setEditSignature('');
  }

  function handleSelect(nodeId) {
    if (editing && dirtyFields.length && nodeId !== selectedId) {
      const discard = window.confirm('ยกเลิกข้อมูล Entity ที่กำลังแก้ไขหรือไม่?');
      if (!discard) return;
      resetEdit();
    } else if (editing && nodeId === selectedId) {
      return;
    }
    setHoveredId('');
    setFocusedId('');
    setSelectedId((current) => current === nodeId ? '' : nodeId);
  }

  function startHoverPreview(nodeId) {
    if (editing || selectedId || typeof window === 'undefined') return;
    if (!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches) return;
    setHoveredId(nodeId);
  }

  function endHoverPreview(nodeId) {
    setHoveredId((current) => current === nodeId ? '' : current);
  }

  function startFocusPreview(nodeId) {
    if (!editing && !selectedId) setFocusedId(nodeId);
  }

  function endFocusPreview(nodeId) {
    setFocusedId((current) => current === nodeId ? '' : current);
  }

  function startEdit() {
    if (!selectedNode || selectedNode.orphan) return;
    setHoveredId('');
    setFocusedId('');
    setHoveredAssociationKey('');
    setFocusedAssociationKey('');
    setDraft(buildEntityDraft(selectedNode));
    setDirtyFields([]);
    setErrors({});
    setRemoteChanged(false);
    setEditSignature(selectedSignature);
    setEditing(true);
  }

  function changeDraft(field, value) {
    setDraft((current) => ({ ...current, [field]: value }));
    setDirtyFields((current) => current.includes(field) ? current : [...current, field]);
    setErrors((current) => ({ ...current, [field]: '' }));
  }

  function blurField(field) {
    if (!selectedNode) return;
    const nextErrors = validateEntityDraft(selectedNode, draft);
    setErrors((current) => ({ ...current, [field]: nextErrors[field] || '' }));
  }

  async function saveEntity(event) {
    event.preventDefault();
    if (!selectedNode || saving) return;
    const nextErrors = validateEntityDraft(selectedNode, draft);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      toast.error('ตรวจสอบข้อมูลที่ต้องแก้ไข');
      return;
    }
    setSaving(true);
    try {
      const mutation = buildEntityMutation(selectedNode, draft, scenario);
      await api.put(mutation.url, mutation.payload);
      toast.success('บันทึก Entity แล้ว');
      resetEdit();
      try {
        await onRefresh?.();
      } catch {
        // The mutation already succeeded. Socket refresh will reconcile the view.
      }
    } catch (error) {
      toast.error(error.response?.data?.error || error.message || 'บันทึก Entity ไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  }

  async function restoreDismissedNode(node) {
    const nodeKey = String(node?.id || '');
    if (!scenario?.id || !nodeKey) return;
    setDismissedNodeKeys((current) => current.filter((key) => key !== nodeKey));
    try {
      await api.put(`/scenarios/${scenario.id}/entity-node-dismissals`, {
        nodeKey,
        dismissed: false,
      }, { skipSilentRefresh: true });
      toast.success(`คืน ${node.label} แล้ว`);
    } catch (error) {
      setDismissedNodeKeys((current) => [...new Set([...current, nodeKey])]);
      toast.error(error.response?.data?.error || 'UNDO CLEAR NODE ไม่สำเร็จ');
    }
  }

  async function dismissSelectedOrphan() {
    if (!scenario?.id || !selectedNode?.orphan || dismissingNodeKey) return;
    const node = selectedNode;
    const nodeKey = String(node.id);
    setDismissingNodeKey(nodeKey);
    setSelectedId('');
    setHoveredId('');
    setFocusedId('');
    setDismissedNodeKeys((current) => [...new Set([...current, nodeKey])]);
    try {
      await api.put(`/scenarios/${scenario.id}/entity-node-dismissals`, {
        nodeKey,
        dismissed: true,
      }, { skipSilentRefresh: true });
      toast.custom((toastInstance) => (
        <div className={`entity-clear-node-toast ${toastInstance.visible ? 'is-visible' : ''}`} role="status">
          <span>CLEAR NODE {node.label} แล้ว</span>
          <button
            type="button"
            onClick={() => {
              toast.dismiss(toastInstance.id);
              restoreDismissedNode(node);
            }}
            aria-label={`UNDO CLEAR NODE ${node.label}`}
          >
            <RotateCcw size={15} aria-hidden="true" /> UNDO
          </button>
        </div>
      ), { duration: 5000, id: `entity-clear-node-${nodeKey}` });
    } catch (error) {
      setDismissedNodeKeys((current) => current.filter((key) => key !== nodeKey));
      setSelectedId(nodeKey);
      toast.error(error.response?.data?.error || 'CLEAR NODE ไม่สำเร็จ');
    } finally {
      setDismissingNodeKey('');
    }
  }

  function previewHistoryAssociation(key) {
    if (editing || typeof window === 'undefined') return;
    if (!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches) return;
    setHoveredAssociationKey(key);
  }

  function focusHistoryAssociation(key) {
    if (!editing) setFocusedAssociationKey(key);
  }

  async function activateSelectedContext(destination) {
    if (!selectedNode || !selectedAssociation || !onActivateContext || activatingDestination) return;
    setActivatingDestination(destination);
    try {
      await onActivateContext({
        destination,
        missionId: selectedAssociation.missionId || selectedNode.entityId,
        firingUnitId: selectedAssociation.firingUnitId,
        firingPointId: selectedAssociation.firingPointId,
      });
    } catch (error) {
      toast.error(error?.response?.data?.error || error?.message || 'Activate Entity context ไม่สำเร็จ');
    } finally {
      setActivatingDestination('');
    }
  }

  const activationDisabledReason = selectedNode?.type !== 'TGT' || !activationTargets.length
    ? ''
    : editing
      ? 'บันทึกหรือยกเลิกการแก้ไขก่อน Activate'
      : !onActivateContext
        ? 'HUB context ยังไม่พร้อมใช้งาน'
        : selectedTargetAssociations.length === 0
          ? 'TGT นี้ไม่มี Fire Order ที่ใช้งานได้'
          : !selectedAssociation
            ? 'เลือก Fire Order ใน History ก่อน'
            : '';

  const summary = `Unit ${model.counts.UNIT}, Firing Point ${model.counts.FP}, Target/CFF ${model.counts.TGT}, Observer ${model.counts.OBSERVER}, Unlinked ${model.counts.UNLINKED}, Orphan ${model.counts.ORPHAN}`;
  const selectedPathSummary = selectedNode
    ? `เลือก ${TYPE_LABELS[selectedNode.type]} ${selectedNode.label}; เส้นทางสัมพันธ์ ${selectedPathIds.size} entities, ${selectedPathEdgeIds.size} relationships${selectedPath.overlayEdges.length ? `, ${selectedPath.overlayEdges.length} หน่วยออกจากที่ตั้งยิงแล้ว` : ''}`
    : summary;

  return (
    <section className={`entity-viewer ${className}`.trim()} aria-label="Fire Mission Entity Relationships">
      <p className="sr-only" aria-live="polite">{selectedPathSummary}</p>
      {controlsPlacement === 'modal-header' && modalHeaderSlot ? createPortal(
        <EntityRelationshipHeaderControls
          counts={model.counts}
          summary={summary}
          query={query}
          onQueryChange={setQuery}
          filter={filter}
          onFilterChange={setFilter}
          view={view}
          onViewChange={setView}
        />,
        modalHeaderSlot,
      ) : null}

      {controlsPlacement !== 'modal-header' ? (
        <>
          <div className="entity-summary-strip" aria-label={summary}>
            {ENTITY_TYPES.map((type) => (
              <div key={type} className={`entity-summary entity-summary-${type.toLocaleLowerCase()}`}>
                <span>{TYPE_SHORT_LABELS[type]}</span>
                <strong>{model.counts[type]}</strong>
              </div>
            ))}
            <div className="entity-summary entity-summary-unlinked"><span>UNLINKED</span><strong>{model.counts.UNLINKED}</strong></div>
            <div className="entity-summary entity-summary-orphan"><span>ORPHAN</span><strong>{model.counts.ORPHAN}</strong></div>
          </div>

          <div className="entity-toolbar">
            <label className="entity-search">
              <Search size={16} aria-hidden="true" />
              <span className="sr-only">ค้นหา Entity</span>
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="SEARCH UNIT / FP / OBSERVER / CFF / TGT"
              />
            </label>
            <div className="entity-segment" role="group" aria-label="Relationship filter">
              {FILTERS.map((item) => (
                <button key={item.id} type="button" aria-pressed={filter === item.id} className={filter === item.id ? 'is-active' : ''} onClick={() => setFilter(item.id)}>
                  {item.label}
                </button>
              ))}
            </div>
            <div className="entity-segment entity-view-switch" role="group" aria-label="Entity view">
              <button type="button" aria-pressed={view === 'graph'} className={view === 'graph' ? 'is-active' : ''} onClick={() => setView('graph')}>
                <GitBranch size={15} aria-hidden="true" /> GRAPH
              </button>
              <button type="button" aria-pressed={view === 'list'} className={view === 'list' ? 'is-active' : ''} onClick={() => setView('list')}>
                <ListTree size={15} aria-hidden="true" /> LIST
              </button>
            </div>
          </div>
        </>
      ) : null}

      <div className="entity-viewer-body">
        <div className="entity-viewer-content">
          {visible.nodes.length ? (
            view === 'graph' ? (
              <EntityGraph
                nodes={visible.nodes}
                edges={visible.edges}
                selectedId={selectedId}
                activeId={activeId}
                activePathIds={activePathIds}
                activePathEdgeIds={activePathEdgeIds}
                overlayEdges={activePath.overlayEdges}
                onSelect={handleSelect}
                onHoverStart={startHoverPreview}
                onHoverEnd={endHoverPreview}
                onFocusStart={startFocusPreview}
                onFocusEnd={endFocusPreview}
                markerId={markerId}
                now={now}
                zoom={graphZoom}
                onZoomChange={setGraphZoom}
              />
            ) : (
              <EntityTree
                nodes={visible.nodes}
                edges={visible.edges}
                selectedId={selectedId}
                activeId={activeId}
                activePathIds={activePathIds}
                onSelect={handleSelect}
                onHoverStart={startHoverPreview}
                onHoverEnd={endHoverPreview}
                onFocusStart={startFocusPreview}
                onFocusEnd={endFocusPreview}
                now={now}
              />
            )
          ) : (
            <div className="entity-empty">NO MATCHING ENTITIES</div>
          )}
        </div>
        <EntityDetails
          node={selectedNode}
          relationCount={relationCount}
          scenario={scenario}
          canEdit={canEdit}
          editing={editing}
          draft={draft}
          errors={errors}
          saving={saving}
          remoteChanged={remoteChanged}
          now={now}
          onStartEdit={startEdit}
          onChange={changeDraft}
          onBlur={blurField}
          onSave={saveEntity}
          onCancel={resetEdit}
          history={history}
          historyLoading={historyLoading}
          historyError={historyError}
          historyCursor={historyCursor}
          historyTargetLabels={historyTargetLabels}
          historyAssociationById={historyAssociationById}
          selectedAssociationKey={selectedAssociationKey}
          onHistoryAssociationHover={previewHistoryAssociation}
          onHistoryAssociationFocus={focusHistoryAssociation}
          onHistoryAssociationSelect={setSelectedAssociationKey}
          onRetryHistory={() => loadHistory()}
          onLoadMoreHistory={() => loadHistory({ append: true })}
          activationTargets={activationTargets}
          activationDisabledReason={activationDisabledReason}
          activatingDestination={activatingDestination}
          onActivate={activateSelectedContext}
          canDismissOrphan={dismissalsLoaded}
          dismissingOrphan={dismissingNodeKey === selectedNode?.id}
          onDismissOrphan={dismissSelectedOrphan}
        />
      </div>
    </section>
  );
}
