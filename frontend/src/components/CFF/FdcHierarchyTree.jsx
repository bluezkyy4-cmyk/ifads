import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  GitBranch,
  ListTree,
  Minus,
  Network,
  Plus,
  RefreshCw,
  Scan,
} from 'lucide-react';
import Modal from '../common/Modal';
import {
  FDC_HIERARCHY_ZOOM,
  buildFdcHierarchyGraph,
  calculateFdcHierarchyFitZoom,
  clampFdcHierarchyZoom,
  fdcHierarchyNodeDetails,
  relatedFdcHierarchyNodeIds,
} from '../../utils/fdcHierarchyGraph';

function edgePath(source, target) {
  const x1 = source.x + (source.width / 2);
  const y1 = source.y + source.height;
  const x2 = target.x + (target.width / 2);
  const y2 = target.y;
  const bendY = y1 + ((y2 - y1) / 2);
  return {
    d: `M ${x1} ${y1} V ${bendY} H ${x2} V ${y2}`,
    labelX: x1 === x2 ? x1 + 8 : (x1 + x2) / 2,
    labelY: bendY - 6,
  };
}

function ownerLabel(owner) {
  return owner?.displayName || owner?.username || 'Unknown user';
}

function firingUnitLabel(unit) {
  return [unit?.callSign, unit?.unitName || unit?.shortName].filter(Boolean).join(' · ') || 'Firing Unit';
}

function GraphNode({ node, selected, dimmed, onSelect, onShowOwners, onShowFiringUnits }) {
  const owners = Array.isArray(node.owners) ? node.owners : [];
  const firingUnits = Array.isArray(node.firingUnits) ? node.firingUnits : [];
  const firingUnitSummary = firingUnits.map(firingUnitLabel).join(', ') || 'NO FIRING UNIT';
  return (
    <div className={`fdc-graph-node is-${node.kind} ${node.role ? `is-${String(node.role).toLowerCase()}` : ''} ${node.unlinked ? 'is-unlinked' : ''} ${selected ? 'is-selected' : ''} ${dimmed ? 'is-dimmed' : ''}`}>
      <button
        type="button"
        className="fdc-graph-node-select"
        aria-pressed={selected}
        aria-label={`${node.kind === 'station' ? 'FDC' : node.role} ${node.label} ${node.subtitle}; Firing Units: ${firingUnitSummary}`}
        onClick={() => onSelect(node.id)}
      >
        {node.kind !== 'station' && <span className="fdc-graph-node-type">{node.role}</span>}
        <strong className="fdc-graph-node-label" title={node.label}>{node.label}</strong>
        <span className="fdc-graph-node-subtitle" title={node.subtitle}>{node.subtitle}</span>
        {node.kind === 'station' && (
          <span className="fdc-graph-owner-footer" aria-label={`${owners.length} owners`}>
            {owners.length === 0 && <span className="is-unassigned">UNASSIGNED</span>}
            {owners.slice(0, 2).map((owner) => (
              <span key={owner.id}>{owner.role} · {ownerLabel(owner)}</span>
            ))}
          </span>
        )}
      </button>
      {node.kind === 'station' && (
        <span className={`fdc-graph-unit-summary ${firingUnits.length ? '' : 'is-unassigned'}`} aria-label={`Firing Units: ${firingUnitSummary}`}>
          <span className={firingUnits[0]?.inheritedFromLower ? 'is-inherited' : ''} title={firingUnits[0] ? firingUnitLabel(firingUnits[0]) : 'NO FIRING UNIT'}>
            {firingUnits[0]?.inheritedFromLower && <GitBranch size={12} aria-hidden="true" />}
            <span>{firingUnits[0] ? firingUnitLabel(firingUnits[0]) : 'NO FIRING UNIT'}</span>
          </span>
          {firingUnits.length > 1 && (
            <button
              type="button"
              onClick={() => onShowFiringUnits(node)}
              aria-label={`ดู Firing Unit ทั้งหมดของ ${node.label}`}
            >
              MORE (+{firingUnits.length - 1})
            </button>
          )}
        </span>
      )}
      {node.kind === 'station' && owners.length > 2 && (
        <button
          type="button"
          className="fdc-graph-owner-more"
          onClick={() => onShowOwners(node)}
          aria-label={`ดู Owner ทั้งหมดของ ${node.label}`}
        >
          MORE (+{owners.length - 2})
        </button>
      )}
    </div>
  );
}

function HierarchyGraphCanvas({ graph, zoom, selectedNodeId, onSelect, onShowOwners, onShowFiringUnits, markerId }) {
  const nodesById = useMemo(() => new Map(graph.nodes.map((node) => [node.id, node])), [graph.nodes]);
  const related = useMemo(
    () => relatedFdcHierarchyNodeIds(graph, selectedNodeId),
    [graph, selectedNodeId]
  );
  const scaledWidth = Math.round(graph.width * zoom);
  const scaledHeight = Math.round(graph.height * zoom);
  return (
    <div className="fdc-graph-canvas-size" style={{ width: scaledWidth, height: scaledHeight }}>
      <svg
        className="fdc-graph-canvas"
        viewBox={`0 0 ${graph.width} ${graph.height}`}
        width={scaledWidth}
        height={scaledHeight}
        role="group"
        aria-label={`Chain of Command graph with ${graph.nodes.length} nodes and ${graph.edges.length} connections`}
      >
        <defs>
          <marker id={markerId} markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto" markerUnits="strokeWidth">
            <path d="M0,0 L8,4 L0,8 z" className="fdc-graph-arrow" />
          </marker>
        </defs>
        {graph.unlinkedBand && (
          <g className="fdc-graph-unlinked-band" aria-label={`${graph.unlinkedBand.count} unlinked nodes`}>
            <line x1="18" y1={graph.unlinkedBand.y} x2={graph.width - 18} y2={graph.unlinkedBand.y} />
            <rect x="30" y={graph.unlinkedBand.y - 13} width="116" height="26" rx="3" />
            <text x="88" y={graph.unlinkedBand.y + 4} textAnchor="middle">UNLINKED · {graph.unlinkedBand.count}</text>
          </g>
        )}
        <g className="fdc-graph-edges">
          {graph.edges.map((edge) => {
            const source = nodesById.get(edge.source);
            const target = nodesById.get(edge.target);
            if (!source || !target) return null;
            const geometry = edgePath(source, target);
            const highlighted = Boolean(selectedNodeId && related.has(edge.source) && related.has(edge.target));
            const dimmed = Boolean(selectedNodeId && !highlighted);
            return (
              <g key={edge.id} className={`fdc-graph-edge-group is-${edge.kind} ${highlighted ? 'is-highlighted' : ''} ${dimmed ? 'is-dimmed' : ''}`}>
                <path d={geometry.d} className="fdc-graph-edge" markerEnd={`url(#${markerId})`}>
                  <title>{source.label} → {target.label}</title>
                </path>
                <text x={geometry.labelX} y={geometry.labelY} textAnchor={source.x + (source.width / 2) === target.x + (target.width / 2) ? 'start' : 'middle'}>
                  {edge.label}
                </text>
              </g>
            );
          })}
        </g>
        <g className="fdc-graph-nodes">
          {graph.nodes.map((node) => (
            <foreignObject key={node.id} x={node.x} y={node.y} width={node.width} height={node.height}>
              <div xmlns="http://www.w3.org/1999/xhtml" className="fdc-graph-node-foreign">
                <GraphNode
                  node={node}
                  selected={node.id === selectedNodeId}
                  dimmed={Boolean(selectedNodeId && !related.has(node.id))}
                  onSelect={onSelect}
                  onShowOwners={onShowOwners}
                  onShowFiringUnits={onShowFiringUnits}
                />
              </div>
            </foreignObject>
          ))}
        </g>
      </svg>
    </div>
  );
}

function HierarchyOutline({ graph, selectedNodeId, onSelect, onShowOwners, onShowFiringUnits }) {
  const detailsById = new Map(graph.nodes.map((node) => [node.id, fdcHierarchyNodeDetails(graph, node.id)]));
  return (
    <ul className="fdc-hierarchy-outline is-flat" aria-label="Chain of Command outline">
      {graph.nodes.map((node) => {
        const details = detailsById.get(node.id);
        return (
          <li key={node.id}>
            <GraphNode node={node} selected={node.id === selectedNodeId} dimmed={false} onSelect={onSelect} onShowOwners={onShowOwners} onShowFiringUnits={onShowFiringUnits} />
            <span className="fdc-hierarchy-outline-relation">
              HIGHER: {details.parents.map((item) => item.label).join(', ') || '—'} · LOWER: {details.children.map((item) => item.label).join(', ') || '—'}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function HierarchyDetails({ graph, selectedNodeId }) {
  const details = fdcHierarchyNodeDetails(graph, selectedNodeId);
  if (!details) return null;
  const { node, parents, children } = details;
  return (
    <aside className="fdc-hierarchy-details" aria-live="polite">
      <div className="fdc-hierarchy-details-primary">
        {node.kind !== 'station' && <span>{node.role}</span>}
        <strong>{node.label}</strong>
        <small>{node.subtitle}</small>
      </div>
      <div className="fdc-hierarchy-details-relation">
        <span>CONTROLLED BY</span>
        <strong>{parents.map((parent) => parent.label).join(', ') || '—'}</strong>
      </div>
      <div className="fdc-hierarchy-details-relation">
        <span>CONTROLS</span>
        <strong>{children.map((child) => child.label).join(', ') || 'ไม่มี Lower Level'}</strong>
      </div>
    </aside>
  );
}

function OwnersModal({ node, onClose }) {
  const owners = node?.owners || [];
  return (
    <Modal
      open={Boolean(node)}
      onClose={onClose}
      title={`FDC OWNERS · ${node?.label || ''}`}
      accessible
      panelClassName="fdc-owner-modal-panel"
      bodyClassName="fdc-owner-modal-body"
    >
      <div className="fdc-owner-modal-list">
        {owners.map((owner) => (
          <div key={owner.id} className="fdc-owner-modal-row">
            <span className="fdc-hierarchy-role-badge">{owner.role}</span>
            <span><strong>{ownerLabel(owner)}</strong><small>@{owner.username || '—'}</small></span>
          </div>
        ))}
      </div>
    </Modal>
  );
}

function FiringUnitsModal({ node, onClose }) {
  const firingUnits = node?.firingUnits || [];
  return (
    <Modal
      open={Boolean(node)}
      onClose={onClose}
      title={`FIRING UNITS · ${node?.label || ''}`}
      accessible
      panelClassName="fdc-owner-modal-panel"
      bodyClassName="fdc-owner-modal-body"
    >
      <div className="fdc-owner-modal-list">
        {firingUnits.map((unit) => (
          <div key={unit.id} className="fdc-owner-modal-row fdc-unit-modal-row">
            <span>
              <strong>{unit.callSign || 'FIRING UNIT'}</strong>
              <small>
                {unit.unitName || unit.shortName || '—'}
                {unit.inheritedFromLower
                  ? ` · ดึงจาก ${unit.sourceFireStation?.callSign || unit.sourceFireStation?.unitName || 'หน่วยรอง'}`
                  : ' · ผูกตรง'}
              </small>
            </span>
            {unit.inheritedFromLower && (
              <span className="fdc-graph-unit-inherited-badge"><GitBranch size={13} aria-hidden="true" /> ดึงจากหน่วยรอง</span>
            )}
          </div>
        ))}
      </div>
    </Modal>
  );
}

export default function FdcHierarchyTree({ hierarchy, onBack }) {
  const projection = hierarchy?.projection || { stations: [], edges: [] };
  const stations = Array.isArray(projection.stations) ? projection.stations : [];
  const edges = Array.isArray(projection.edges) ? projection.edges : [];
  const markerId = `fdc-arrow-${useId().replace(/:/g, '')}`;
  const scrollRef = useRef(null);
  const [view, setView] = useState('graph');
  const [zoom, setZoom] = useState(1);
  const [selectedNodeId, setSelectedNodeId] = useState('');
  const [ownerModalNode, setOwnerModalNode] = useState(null);
  const [firingUnitModalNode, setFiringUnitModalNode] = useState(null);
  const graph = useMemo(() => buildFdcHierarchyGraph({ stations, edges }), [edges, stations]);

  useEffect(() => {
    if (selectedNodeId && !graph.nodes.some((node) => node.id === selectedNodeId)) setSelectedNodeId('');
  }, [graph, selectedNodeId]);

  function fitGraph() {
    const viewportWidth = Math.max(1, (scrollRef.current?.clientWidth || 1) - 36);
    setZoom(calculateFdcHierarchyFitZoom({ width: graph.width, viewportWidth }));
    if (scrollRef.current) scrollRef.current.scrollLeft = 0;
  }

  function focusStation(stationId) {
    const nodeId = stationId ? `station:${stationId}` : '';
    setSelectedNodeId(nodeId);
    if (!nodeId || !scrollRef.current) return;
    const node = graph.nodes.find((item) => item.id === nodeId);
    if (!node) return;
    scrollRef.current.scrollTo({
      left: Math.max(0, (node.x * zoom) - (scrollRef.current.clientWidth / 2) + ((node.width * zoom) / 2)),
      top: Math.max(0, (node.y * zoom) - 80),
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    });
  }

  return (
    <div className="fdc-hierarchy-view">
      <div className="fdc-hierarchy-toolbar">
        <button type="button" className="btn-secondary fdc-hierarchy-back" onClick={onBack}>
          <ArrowLeft size={17} aria-hidden="true" /> กลับไป Unit Detail
        </button>
        <div className="fdc-hierarchy-heading">
          <GitBranch size={20} aria-hidden="true" />
          <div><strong>FDC Hierarchy</strong><span>Single Chain of Command Graph</span></div>
        </div>
        <button type="button" className="fdc-hierarchy-icon-action" onClick={() => hierarchy?.reload?.().catch(() => {})} aria-label="Reload FDC hierarchy" title="Reload">
          <RefreshCw size={17} aria-hidden="true" />
        </button>
      </div>

      <div className="fdc-hierarchy-controls">
        <label>
          <span>FOCUS FDC</span>
          <select className="select-field text-xs" value={selectedNodeId.startsWith('station:') ? selectedNodeId.slice(8) : ''} onChange={(event) => focusStation(event.target.value)}>
            <option value="">ALL STATIONS</option>
            {stations.map((station) => <option key={station.id} value={station.id}>{station.callSign} · {station.unitName}</option>)}
          </select>
        </label>
        <div className="fdc-hierarchy-view-switch" role="group" aria-label="Hierarchy view">
          <button type="button" aria-pressed={view === 'graph'} className={view === 'graph' ? 'is-active' : ''} onClick={() => setView('graph')}><Network size={15} aria-hidden="true" /> GRAPH</button>
          <button type="button" aria-pressed={view === 'outline'} className={view === 'outline' ? 'is-active' : ''} onClick={() => setView('outline')}><ListTree size={15} aria-hidden="true" /> OUTLINE</button>
        </div>
        <div className="fdc-hierarchy-zoom" role="group" aria-label="Hierarchy graph zoom controls">
          <button type="button" onClick={() => setZoom(clampFdcHierarchyZoom(zoom - FDC_HIERARCHY_ZOOM.step))} disabled={view !== 'graph' || zoom <= FDC_HIERARCHY_ZOOM.minimum} aria-label="Zoom out hierarchy graph"><Minus size={16} aria-hidden="true" /></button>
          <button type="button" className="fdc-hierarchy-zoom-value" onClick={() => setZoom(1)} disabled={view !== 'graph'} aria-label={`Reset graph zoom from ${Math.round(zoom * 100)} percent`}>{Math.round(zoom * 100)}%</button>
          <button type="button" onClick={() => setZoom(clampFdcHierarchyZoom(zoom + FDC_HIERARCHY_ZOOM.step))} disabled={view !== 'graph' || zoom >= FDC_HIERARCHY_ZOOM.maximum} aria-label="Zoom in hierarchy graph"><Plus size={16} aria-hidden="true" /></button>
          <button type="button" className="fdc-hierarchy-fit" onClick={fitGraph} disabled={view !== 'graph' || !graph.nodes.length} aria-label="Fit hierarchy graph"><Scan size={15} aria-hidden="true" /> <span>FIT</span></button>
        </div>
      </div>

      {hierarchy?.loading && !graph.nodes.length && <div className="fdc-hierarchy-state">กำลังโหลด hierarchy...</div>}
      {!hierarchy?.loading && hierarchy?.error && (
        <div className="fdc-hierarchy-state is-error" role="alert"><span>{hierarchy.error}</span><button type="button" className="btn-secondary" onClick={() => hierarchy.reload().catch(() => {})}>โหลดใหม่</button></div>
      )}
      {!hierarchy?.error && !hierarchy?.loading && !graph.nodes.length && <div className="fdc-hierarchy-state">ยังไม่มีสถานี FDC ใน Scenario นี้</div>}
      {!hierarchy?.error && graph.nodes.length > 0 && (
        <div ref={scrollRef} className="fdc-hierarchy-scroll is-single-canvas">
          {view === 'graph' ? (
            <div className="fdc-graph-viewport" tabIndex="0" role="region" aria-label="FDC hierarchy single graph">
              <HierarchyGraphCanvas graph={graph} zoom={zoom} selectedNodeId={selectedNodeId} onSelect={(nodeId) => setSelectedNodeId((current) => current === nodeId ? '' : nodeId)} onShowOwners={setOwnerModalNode} onShowFiringUnits={setFiringUnitModalNode} markerId={markerId} />
            </div>
          ) : (
            <HierarchyOutline graph={graph} selectedNodeId={selectedNodeId} onSelect={(nodeId) => setSelectedNodeId((current) => current === nodeId ? '' : nodeId)} onShowOwners={setOwnerModalNode} onShowFiringUnits={setFiringUnitModalNode} />
          )}
          <HierarchyDetails graph={graph} selectedNodeId={selectedNodeId} />
        </div>
      )}
      <OwnersModal node={ownerModalNode} onClose={() => setOwnerModalNode(null)} />
      <FiringUnitsModal node={firingUnitModalNode} onClose={() => setFiringUnitModalNode(null)} />
    </div>
  );
}
