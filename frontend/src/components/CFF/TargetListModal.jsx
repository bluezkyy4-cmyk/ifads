import React, { useEffect, useMemo, useState } from 'react';
import {
  formatFiringUnitName,
  formatFuzeLabel,
  formatProjectileLabel,
  formatScenarioGridCoord,
  missionDisplayName,
} from '../../utils/military';
import { formatDtgParts, formatDtgStamp } from '../../utils/dtg';

const STATUS_LABEL = {
  PENDING: 'PENDING',
  FIRE_ORDER_ISSUED: 'FIRE ORDER',
  ADJUSTING: 'ADJUSTING',
  FFE: 'FFE',
  END_OF_MISSION: 'EOM',
  CANCELLED: 'CANCELLED',
};

function valueOrDash(value) {
  if (value === '' || value == null) return '—';
  return value;
}

function formatWarningOrderShort(value) {
  const normalized = String(value || '').trim().toUpperCase();
  const short = {
    'ADJUST FIRE': 'AF',
    'FIRE FOR EFFECT': 'FFE',
    SUPPRESSION: 'SUP',
    'IMMEDIATE SUPPRESSION': 'IS',
    'IMMEDIATE SMOKE': 'ISMK',
    'FINAL PROTECTIVE FIRES': 'FPF',
  };
  return short[normalized] || value || '—';
}

function formatLocationMethod(cff = {}) {
  const method = String(cff.locMethod || '').trim().toLowerCase();
  if (method === 'polar') return 'POL';
  if (method === 'shift') return 'SHFT';
  if (method === 'target-number') return 'TGT';
  return 'GRD';
}

function formatObserverLabel(cff = {}) {
  const observer = cff.observer || {};
  const callSign = String(observer.callSign || '').trim();
  const position = String(observer.shortName || observer.name || '').trim();
  if (callSign && position) return `${callSign} - ${position}`;
  return callSign || position || '—';
}

function formatTargetLabel(mission) {
  return mission?.targetNumber || mission?.cff?.targetNumber || missionDisplayName(mission);
}

function getMissionSortTime(mission) {
  const parts = formatDtgParts(mission?.cff?.dtg || '', mission?.createdAt || mission?.updatedAt || null);
  const dtgKey = Number(`${parts.year || ''}${parts.month || ''}${parts.day || ''}${parts.time || ''}`);
  if (Number.isFinite(dtgKey) && dtgKey > 0) return dtgKey;
  const time = new Date(mission?.createdAt || mission?.updatedAt || 0).getTime();
  return Number.isFinite(time) ? time : 0;
}

function getSetupSortTime(setup) {
  const time = new Date(setup?.updatedAt || setup?.createdAt || 0).getTime();
  return Number.isFinite(time) ? time : 0;
}

function formatDtg(mission) {
  const cffDtg = mission?.cff?.dtg || '';
  return formatDtgStamp(cffDtg || mission?.createdAt, mission?.createdAt || mission?.updatedAt || null) || '—';
}

function formatGridCoord(value) {
  return value === '' || value == null ? '—' : formatScenarioGridCoord(value);
}

function formatFiringPoint(point, indexById = {}) {
  if (!point) return 'NO FP';
  const index = indexById[String(point.id || '')];
  const name = point.name || point.callSign || point.id || 'FP';
  return index ? `FP ${index} / ${name}` : `FP / ${name}`;
}

function makeFiringPointResolver(scenario) {
  const points = scenario?.firingPoints || [];
  const pointById = new Map(points.map((point) => [String(point.id), point]));
  const indexById = {};
  points.forEach((point, index) => {
    if (point?.id != null) indexById[String(point.id)] = index + 1;
  });

  const setupByMissionId = [...(scenario?.missionFiringPointSetups || [])]
    .sort((a, b) => getSetupSortTime(b) - getSetupSortTime(a))
    .reduce((result, setup) => {
      if (!setup?.missionId || !setup?.firingPointId) return result;
      const key = String(setup.missionId);
      if (!result.has(key)) result.set(key, setup);
      return result;
    }, new Map());

  return (missionId) => {
    const setup = setupByMissionId.get(String(missionId || ''));
    if (!setup) return { label: 'NO FP', setup: null, point: null };
    const point = pointById.get(String(setup.firingPointId));
    return {
      label: point ? formatFiringPoint(point, indexById) : `FP / ${setup.firingPointId}`,
      setup,
      point,
    };
  };
}

function buildLocationCells(cff = {}) {
  const locMethodKey = String(cff.locMethod || 'grid').toLowerCase();
  const locationMethodLabel = locMethodKey === 'polar'
    ? 'POLAR'
    : locMethodKey === 'shift'
      ? 'SHFT'
      : locMethodKey === 'target-number'
        ? 'TARGET NUMBER'
        : 'GRID';
  const gridEasting = cff.gridEasting ?? cff.targetEasting;
  const gridNorthing = cff.gridNorthing ?? cff.targetNorthing;
  const gridAltitude = cff.gridAltitude ?? cff.targetAltitude;
  const gridDisplay = [formatGridCoord(gridEasting), formatGridCoord(gridNorthing)].join(' ');
  const shiftPoint = cff.shiftKP || cff.shiftKnownPointId || '—';

  if (locMethodKey === 'polar') {
    return [
      { label: 'LOCATION METHOD', value: locationMethodLabel },
      { label: 'DIRECTION', value: cff.polarDir },
      { label: 'RANGE', value: cff.polarDist },
      { label: 'VERTICAL SHIFT', value: `${cff.polarUD || 'U'} ${valueOrDash(cff.polarUDVal)}` },
    ];
  }

  if (locMethodKey === 'shift') {
    return [
      { label: 'LOCATION METHOD', value: locationMethodLabel },
      { label: 'KNPT', value: shiftPoint },
      { label: 'OBS DIR', value: cff.shiftDir ?? cff.shiftObserverDir },
      { label: 'L/R', value: `${cff.shiftLR || 'L'} ${valueOrDash(cff.shiftLRVal)}` },
      { label: 'ADD/DROP', value: `${cff.shiftPlusMinus || '+'} ${valueOrDash(cff.shiftRangeVal)}` },
      { label: 'U/D', value: `${cff.shiftUD || 'U'} ${valueOrDash(cff.shiftUDVal)}` },
    ];
  }

  return [
    { label: 'LOCATION METHOD', value: locationMethodLabel },
    { label: 'GRID', value: gridDisplay },
    { label: 'ALTITUDE', value: gridAltitude },
  ];
}

function SummaryLine({ cells, danger = false }) {
  return (
    <div className={`target-list-summary-line ${danger ? 'is-danger-line' : ''}`} style={{ '--target-list-cols': cells.length }}>
      {cells.map((cell, index) => (
        <div key={`${cell.label || 'cell'}-${index}`} className={`target-list-summary-cell ${cell.tone ? `is-${cell.tone}` : ''}`}>
          <span>{cell.label}</span>
          <strong>{valueOrDash(cell.value)}</strong>
        </div>
      ))}
    </div>
  );
}

export default function TargetListModal({
  scenario,
  missions = [],
  activeMissionId = '',
  onSelectMission,
}) {
  const resolveFiringPoint = useMemo(() => makeFiringPointResolver(scenario), [scenario]);
  const rows = useMemo(() => (
    (missions || [])
      .filter((mission) => mission?.cff)
      .sort((a, b) => getMissionSortTime(b) - getMissionSortTime(a))
      .map((mission) => {
        const cff = mission.cff || {};
        const firingPoint = resolveFiringPoint(mission.id);
        return {
          mission,
          cff,
          id: String(mission.id),
          targetLabel: formatTargetLabel(mission),
          dtg: formatDtg(mission),
          fpLabel: firingPoint.label,
          firingPoint,
        };
      })
  ), [missions, resolveFiringPoint]);

  const [selectedId, setSelectedId] = useState('');

  useEffect(() => {
    if (rows.length === 0) {
      if (selectedId) setSelectedId('');
      return;
    }
    const activeId = activeMissionId && rows.some((row) => row.id === String(activeMissionId))
      ? String(activeMissionId)
      : '';
    if (!selectedId || !rows.some((row) => row.id === selectedId)) {
      setSelectedId(activeId || rows[0].id);
    }
  }, [activeMissionId, rows, selectedId]);

  const selectedRow = rows.find((row) => row.id === selectedId) || rows[0] || null;
  const selectedMission = selectedRow?.mission || null;
  const selectedCff = selectedRow?.cff || {};
  const locationCells = buildLocationCells(selectedCff);

  function selectRow(row) {
    setSelectedId(row.id);
    onSelectMission?.(row.mission);
  }

  return (
    <div className="target-list-modal-surface">
      <section className="target-list-left" aria-label="Target List">
        <div className="target-list-panel-header">
          <span>TARGET LIST</span>
          <strong>{rows.length}</strong>
        </div>
        <div className="target-list-scroll">
          {rows.length === 0 ? (
            <div className="target-list-empty">NO CFF TARGETS</div>
          ) : rows.map((row) => (
            <button
              key={row.id}
              type="button"
              className={`target-list-row ${row.id === selectedRow?.id ? 'is-active' : ''}`}
              onClick={() => selectRow(row)}
            >
              <span className="target-list-row-main">
                <strong>{row.targetLabel}</strong>
                <span>{row.dtg}</span>
              </span>
              <span className="target-list-row-meta">
                <span>{row.fpLabel}</span>
                <span>{formatWarningOrderShort(row.cff.warningOrder)}</span>
                <span>{formatLocationMethod(row.cff)}</span>
              </span>
            </button>
          ))}
        </div>
      </section>

      <section className="target-list-detail" aria-label="Target Detail">
        {!selectedRow ? (
          <div className="target-list-empty">NO CFF TARGETS</div>
        ) : (
          <>
            <div className="target-list-detail-header">
              <div>
                <span>TARGET</span>
                <strong>{selectedRow.targetLabel}</strong>
              </div>
              <div>
                <span>DTG</span>
                <strong>{selectedRow.dtg}</strong>
              </div>
              <div>
                <span>STATUS</span>
                <strong>{STATUS_LABEL[selectedMission?.status] || selectedMission?.status || '—'}</strong>
              </div>
              <div>
                <span>FP</span>
                <strong>{selectedRow.fpLabel}</strong>
              </div>
            </div>

            <div className="target-list-summary">
              <SummaryLine cells={[
                { label: 'OBSERVER', value: formatObserverLabel(selectedCff) },
                { label: 'FIRING UNIT', value: formatFiringUnitName(selectedCff.firingUnit) },
                { label: 'WARNING ORDER', value: selectedCff.warningOrder },
              ]} />
              <SummaryLine cells={locationCells} />
              <SummaryLine cells={[
                { label: 'DESC', value: selectedCff.targetDescription, tone: 'desc-glow' },
                { label: 'SIZE', value: selectedCff.size },
              ]} />
              <SummaryLine cells={[
                { label: 'PROJECTILE', value: formatProjectileLabel(selectedCff.projectile, { field: 'thai', includeEnglish: true }) },
                { label: 'FUZE', value: formatFuzeLabel(selectedCff.fuze) },
              ]} />
              <SummaryLine cells={[
                { label: 'METHOD OF FIRE', value: selectedCff.methodOfFire },
                { label: 'METHOD OF CONTROL', value: selectedCff.methodOfControl },
              ]} />
              <SummaryLine
                danger={selectedCff.dangerClose}
                cells={[
                  {
                    label: '',
                    value: selectedCff.dangerClose ? 'DANGER CLOSE' : 'NO DANGER CLOSE',
                    tone: selectedCff.dangerClose ? 'danger' : 'muted',
                  },
                ]}
              />
            </div>
          </>
        )}
      </section>
    </div>
  );
}
