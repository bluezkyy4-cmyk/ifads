import React, { useId, useMemo, useState } from 'react';
import { AlertCircle, GitBranch, RefreshCw, Unlink } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  availableLowerLevelStations,
  canManageHierarchyParent,
  hierarchyChildrenMap,
  hierarchyParentMap,
} from '../../utils/fdcHierarchy';
import { canManageFdcHierarchy } from '../../utils/roleCapabilities';
import { getFireStationOwners } from '../../utils/fdoWorkspace';

function stationName(station) {
  const callSign = String(station?.callSign || '').trim() || 'FDC';
  const unitName = String(station?.unitName || '').trim();
  return unitName ? callSign + ' · ' + unitName : callSign;
}

function ownerDetail(station) {
  const owners = getFireStationOwners(station);
  if (!owners.length) return 'UNASSIGNED';
  return owners.map((owner) => (
    (owner.role || 'OWNER') + ' · ' + (owner.displayName || owner.username || 'Unknown user')
  )).join(', ');
}

function firingUnitDetail(station) {
  const units = Array.isArray(station?.firingUnits) ? station.firingUnits : [];
  if (!units.length) return 'NO FIRING UNIT';
  return units.map((unit) => (
    [unit.callSign, unit.unitName || unit.shortName].filter(Boolean).join(' · ') || unit.id
  )).join(', ');
}

function stationLineLabel(station) {
  return stationName(station) + ' · ' + ownerDetail(station) + ' · ' + firingUnitDetail(station);
}

function LowerLevelChooser({
  parentStation,
  stations,
  edges,
  parentByChild,
  actor,
  busyKey,
  chooserId,
  onSetParent,
  compact = false,
}) {
  const candidates = availableLowerLevelStations(parentStation.id, stations, edges)
    .filter((candidate) => {
      const existingParentId = parentByChild.get(String(candidate.id)) || null;
      return !existingParentId
        || actor?.role === 'ADMIN'
        || canManageHierarchyParent(actor, existingParentId, edges, stations);
    });
  return (
    <div className={'fdc-station-lower-chooser' + (compact ? ' is-compact' : '')}>
      {!compact && <label htmlFor={chooserId}>Choose Lower Level</label>}
      <select
        id={chooserId}
        className="select-field text-xs"
        value=""
        onChange={(event) => {
          const childStationId = event.target.value;
          if (!childStationId) return;
          onSetParent(childStationId, parentStation.id);
          event.target.value = '';
        }}
        disabled={busyKey.startsWith('parent:') || candidates.length === 0}
        aria-label={compact ? 'Choose Lower Level for ' + stationName(parentStation) : undefined}
      >
        <option value="">
          {candidates.length ? 'เลือกสถานี FDC' : 'ไม่มีสถานี FDC ที่เลือกได้'}
        </option>
        {candidates.map((candidate) => {
          const existingParent = parentByChild.get(String(candidate.id));
          return (
            <option key={candidate.id} value={candidate.id}>
              {stationLineLabel(candidate)}{existingParent ? ' · MOVE' : ''}
            </option>
          );
        })}
      </select>
    </div>
  );
}

function HierarchyStationRow({
  station,
  stationsById,
  childrenByParent,
  parentByChild,
  stations,
  edges,
  actor,
  busyKey,
  chooserStationId,
  setChooserStationId,
  onSetParent,
  chooserIdBase,
  depth = 1,
  visited = new Set(),
}) {
  if (!station?.id || visited.has(String(station.id))) return null;
  const stationId = String(station.id);
  const nextVisited = new Set(visited).add(stationId);
  const children = (childrenByParent.get(stationId) || [])
    .map((childId) => stationsById.get(String(childId)))
    .filter(Boolean);
  const currentParentId = parentByChild.get(stationId) || null;
  const canManageChildren = canManageHierarchyParent(actor, stationId, edges, stations);
  const canDetach = Boolean(currentParentId)
    && canManageHierarchyParent(actor, currentParentId, edges, stations);
  const choosing = chooserStationId === stationId;
  const fullLabel = stationLineLabel(station);
  const ownersLabel = ownerDetail(station);
  const firingUnitsLabel = firingUnitDetail(station);

  return (
    <li
      className="fdc-station-subtree-branch"
      role="treeitem"
      aria-expanded={children.length ? true : undefined}
      style={{ '--fdc-subtree-depth': depth }}
    >
      <div className="fdc-station-subtree-row" title={fullLabel}>
        <GitBranch size={15} aria-hidden="true" className="fdc-station-subtree-icon" />
        <span className="fdc-station-subtree-identity" aria-label={fullLabel}>
          <strong>{station.callSign || 'FDC'}</strong>
          <span>· {station.unitName || 'Fire Direction Center'}</span>
        </span>
        <span className="fdc-station-subtree-meta is-owner" title={ownersLabel}>
          <small>ผู้ดูแล</small>
          <span>{ownersLabel}</span>
        </span>
        <span className="fdc-station-subtree-meta is-unit" title={firingUnitsLabel}>
          <small>หน่วยยิง</small>
          <span>{firingUnitsLabel}</span>
        </span>
        <span className="fdc-station-subtree-actions">
          {canManageChildren && (
            <button
              type="button"
              className="btn-secondary fdc-station-subtree-add"
              onClick={() => setChooserStationId(choosing ? '' : stationId)}
              aria-expanded={choosing}
              aria-controls={chooserIdBase + '-' + stationId}
            >
              Choose Lower Level
            </button>
          )}
          {canDetach && (
            <button
              type="button"
              className="fdc-hierarchy-icon-action"
              onClick={() => onSetParent(stationId, null)}
              disabled={busyKey === 'parent:' + stationId}
              aria-label={'ถอด ' + stationName(station) + ' ออกจาก Higher Level'}
              title="Detach from Higher Level"
            >
              <Unlink size={16} aria-hidden="true" />
            </button>
          )}
        </span>
      </div>

      {choosing && (
        <LowerLevelChooser
          parentStation={station}
          stations={stations}
          edges={edges}
          parentByChild={parentByChild}
          actor={actor}
          busyKey={busyKey}
          chooserId={chooserIdBase + '-' + stationId}
          onSetParent={onSetParent}
          compact
        />
      )}

      {children.length > 0 && (
        <ul className="fdc-station-subtree-children" role="group">
          {children.map((child) => (
            <HierarchyStationRow
              key={child.id}
              station={child}
              stationsById={stationsById}
              childrenByParent={childrenByParent}
              parentByChild={parentByChild}
              stations={stations}
              edges={edges}
              actor={actor}
              busyKey={busyKey}
              chooserStationId={chooserStationId}
              setChooserStationId={setChooserStationId}
              onSetParent={onSetParent}
              chooserIdBase={chooserIdBase}
              depth={depth + 1}
              visited={nextVisited}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

export default function FdcStationHierarchyEditor({
  rootFireStationId,
  hierarchy,
  actor,
  onUpdated,
}) {
  const [chooserStationId, setChooserStationId] = useState('');
  const idBase = useId().replace(/:/g, '');
  const chooserIdBase = 'station-lower-level-' + idBase;
  const projection = hierarchy?.projection || { stations: [], edges: [] };
  const stations = Array.isArray(projection.stations) ? projection.stations : [];
  const edges = Array.isArray(projection.edges) ? projection.edges : [];
  const stationsById = useMemo(
    () => new Map(stations.map((station) => [String(station.id), station])),
    [stations]
  );
  const childrenByParent = useMemo(() => hierarchyChildrenMap(edges), [edges]);
  const parentByChild = useMemo(() => hierarchyParentMap(edges), [edges]);
  const rootStation = stationsById.get(String(rootFireStationId || '')) || null;
  const rootChildren = rootStation
    ? (childrenByParent.get(String(rootStation.id)) || [])
      .map((childId) => stationsById.get(String(childId)))
      .filter(Boolean)
    : [];
  const canManage = canManageFdcHierarchy(actor?.role)
    && rootStation
    && canManageHierarchyParent(actor, rootStation.id, edges, stations);

  async function handleSetParent(childFireStationId, parentFireStationId) {
    const child = stationsById.get(String(childFireStationId));
    const parent = stationsById.get(String(parentFireStationId || ''));
    const currentParentId = parentByChild.get(String(childFireStationId)) || null;
    let prompt;
    if (!parentFireStationId) {
      prompt = 'ถอด ' + stationName(child) + ' ออกจาก Higher Level หรือไม่?';
    } else if (currentParentId) {
      prompt = 'ย้าย ' + stationName(child) + ' ไปอยู่ใต้ ' + stationName(parent) + ' หรือไม่?';
    } else {
      prompt = 'เพิ่ม ' + stationName(child) + ' อยู่ใต้ ' + stationName(parent) + ' หรือไม่?';
    }
    if (!window.confirm(prompt)) return;
    try {
      await hierarchy.setParent(childFireStationId, parentFireStationId);
      setChooserStationId('');
      toast.success(parentFireStationId ? 'อัปเดตสายบังคับบัญชาแล้ว' : 'ถอด Lower Level แล้ว');
      Promise.resolve(onUpdated?.()).catch(() => {});
    } catch (requestError) {
      toast.error(requestError.response?.data?.error || 'อัปเดต hierarchy ไม่สำเร็จ');
    }
  }

  if (!rootStation && !hierarchy?.loading) return null;

  return (
    <section className="fdc-station-hierarchy-single" aria-label="FDC hierarchy subtree">
      {hierarchy?.loading && !rootStation && (
        <div className="fdc-station-hierarchy-inline-state">กำลังโหลด hierarchy...</div>
      )}
      {hierarchy?.error && (
        <div className="fdc-station-hierarchy-inline-error" role="alert">
          <AlertCircle size={17} aria-hidden="true" />
          <span>{hierarchy.error}</span>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => hierarchy.reload().catch(() => {})}
          >
            <RefreshCw size={15} aria-hidden="true" /> โหลดใหม่
          </button>
        </div>
      )}
      {!hierarchy?.error && rootStation && (
        <>
          {canManage && (
            <LowerLevelChooser
              parentStation={rootStation}
              stations={stations}
              edges={edges}
              parentByChild={parentByChild}
              actor={actor}
              busyKey={hierarchy.busyKey || ''}
              chooserId={chooserIdBase + '-root'}
              onSetParent={handleSetParent}
            />
          )}
          {rootChildren.length > 0 ? (
            <ul className="fdc-station-subtree" role="tree" aria-label={'Lower Level ของ ' + stationName(rootStation)}>
              {rootChildren.map((child) => (
                <HierarchyStationRow
                  key={child.id}
                  station={child}
                  stationsById={stationsById}
                  childrenByParent={childrenByParent}
                  parentByChild={parentByChild}
                  stations={stations}
                  edges={edges}
                  actor={actor}
                  busyKey={hierarchy.busyKey || ''}
                  chooserStationId={chooserStationId}
                  setChooserStationId={setChooserStationId}
                  onSetParent={handleSetParent}
                  chooserIdBase={chooserIdBase}
                />
              ))}
            </ul>
          ) : (
            <div className="fdc-station-hierarchy-inline-state">ยังไม่มี Lower Level</div>
          )}
        </>
      )}
    </section>
  );
}
