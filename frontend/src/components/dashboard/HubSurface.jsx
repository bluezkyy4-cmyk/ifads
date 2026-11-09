import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Crosshair,
  Eye,
  EyeOff,
  FileText,
  Info,
  Maximize2,
  Plus,
  RadioTower,
  Send,
  ShieldCheck,
  Table2,
  Target,
  Trash2,
} from 'lucide-react';
import { CHARGES, expandScenarioGridCoord, expressRange10m, formatChargeCanonicalLabel, formatFiringUnitName, formatFuzeLabel, formatProjectileLabel, formatScenarioGridCoord, missionDisplayName, pol, PROJECTILES, WARNING_ORDERS } from '../../utils/military';
import api from '../../utils/api';
import { getCorrectionDisplayName } from '../../utils/correctionIdentity';
import { formatDtgParts, formatDtgStamp } from '../../utils/dtg';
import { CORRECTION_MODE_MET_TO_TARGET, CORRECTION_MODE_MET_VE, useMissionComputation } from '../../hooks/useMissionComputation';
import {
  getIssuedFireOrderForFiringPoint,
  missionHasIssuedFireOrderForFiringPoint,
} from '../../utils/fireOrderContext';
import {
  ADJUST_FIRE_METHOD_M17,
  ADJUST_FIRE_METHOD_NONE,
  ADJUST_FIRE_METHOD_PRECISION,
  ADJUST_FIRE_METHOD_TPQ36,
  normalizeAdjustFireMethod,
  resolveAdjustFireMethodForMission,
} from '../../utils/adjustFireMethod';
import { useScenario } from '../../context/ScenarioContext';
import { activateFiringPointWithSafety } from '../../utils/firingPointActivation';
import LazyZDiagram from '../ComputationPanel/LazyZDiagram';
import FiringChart from '../FiringChart/FiringChart';
import M17AdjustFiringPanel from '../M17/M17AdjustFiringPanel';
import M17Board from '../M17/M17PlottingBoard';
import SpecialCorrectionPanel from '../SpecialCorrection/SpecialCorrectionPanel';
import UnitDetailManager from '../CFF/UnitDetailManager';
import { buildSpecialCorrectionSummary, isSpecialFiringPointStale } from '../SpecialCorrection/savedBatch';
import DtgText from '../common/DtgText';
import Modal from '../common/Modal';
import './HubSummaryModal.css';
import DA3677Detail from '../MetCorrection/DA3677Detail';
import DA4200Sheet from '../MetCorrection/DA4200Sheet';
import { buildMetCorrectionRecord, buildMetRecordPayload, computeMetCorrection, firstPresent, getMissionChtRg } from '../MetCorrection/metCorrectionEngine';
import SafetyPanel, { executeSafetyBlockSnapshot, getSafetyTRuntime, SafetyTPreview } from '../Safety/SafetyPanel';
import { computeSafetyDiagram, parseManualSafetyAol, resolveSafetyPointAol } from '../Safety/safetyMath';

const STATUS_LABEL = {
  PENDING: 'PENDING',
  FIRE_ORDER_ISSUED: 'FIRE ORDER',
  ADJUSTING: 'ADJUSTING',
  FFE: 'FFE',
  END_OF_MISSION: 'EOM',
  CANCELLED: 'CANCELLED',
};

const MET_LABEL = {
  concurrent: 'CONC',
  metVE: 'MET + VE',
  subsequent: 'SUB MET',
};

const HUB_MANUAL_TARGET_RECORD_TYPE = 'manual-target-position';

function valueOrDash(value) {
  if (value === '' || value == null) return '—';
  return value;
}

function formatCompactNumber(value) {
  if (!Number.isFinite(Number(value))) return valueOrDash(value);
  return String(Number(Number(value).toFixed(1))).replace(/\.0$/, '');
}

function hubNumberOrNull(value) {
  if (value === '' || value == null) return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function hubFirstPresent(...values) {
  return values.find((value) => value !== '' && value != null);
}

function parseHubDirectionalCorrection(value) {
  if (value == null || value === '') return null;
  if (Number.isFinite(Number(value))) return Number(value);
  const text = String(value).trim();
  const match = text.match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const magnitude = Math.abs(Number(match[0]));
  if (!Number.isFinite(magnitude)) return null;
  if (/^(R|RIGHT|ขวา)\b/i.test(text)) return -magnitude;
  if (/^(L|LEFT|ซ้าย)\b/i.test(text)) return magnitude;
  return text.includes('-') ? -magnitude : magnitude;
}

function getHubSpecialReportValue(report = {}, keys = []) {
  for (const key of keys) {
    const item = report?.[key];
    if (item == null) continue;
    const raw = typeof item === 'object'
      ? hubFirstPresent(item.value, item.total, item.correction, item.display, item.label)
      : item;
    const parsed = parseHubDirectionalCorrection(raw);
    if (parsed != null) return parsed;
  }
  return null;
}

function getHubSpecialChartDeflection(row = {}, finalData = {}) {
  return hubNumberOrNull(hubFirstPresent(
    finalData.chartDeflection,
    row?.result?.metadata?.specialCorrection?.gunDirectionToAimpoint?.deflection,
    row?.result?.metadata?.subsequentMeta?.specialCorrection?.gunDirectionToAimpoint?.deflection,
    row?.record?.computeMeta?.specialCorrection?.gunDirectionToAimpoint?.deflection,
    row?.record?.computeMeta?.specialCorrection?.finalData?.chartDeflection,
  ));
}

function buildSpecialCorrectionFireDataSnapshot({
  summary,
  appliedCorrection,
  activeMission,
  firingUnit,
  computationSnapshot,
} = {}) {
  const rows = Array.isArray(summary?.rows) ? summary.rows : [];
  if (!rows.length) return null;
  const sortedRows = [...rows]
    .filter((row) => Number.isFinite(Number(row?.gun)))
    .sort((a, b) => Number(a.gun) - Number(b.gun));
  if (!sortedRows.length) return null;

  const setupShell = hubFirstPresent(
    computationSnapshot?.controls?.shell,
    activeMission?.fireOrder?.projectileEffect,
    activeMission?.cff?.projectile,
  );
  const setupFuze = hubFirstPresent(
    computationSnapshot?.controls?.fuze,
    activeMission?.fireOrder?.fuzeEffect,
    activeMission?.cff?.fuze,
  );
  const sopPrimaryGun = hubNumberOrNull(
    firingUnit?.sop?.primaryGun
    ?? firingUnit?.sop?.primaryGunNumber
    ?? firingUnit?.primaryGun
    ?? firingUnit?.primaryGunNumber
  );
  const primaryRow = sortedRows.find((row) => row?.isPrimaryGun)
    || (sopPrimaryGun == null ? null : sortedRows.find((row) => Number(row.gun) === sopPrimaryGun))
    || sortedRows[0];
  const primaryGunNumber = Number(primaryRow?.gun) || Number(sortedRows[0]?.gun) || 1;

  return {
    batchId: summary?.batchId || summary?.id || appliedCorrection?.batchId || '',
    sourceMode: summary?.correctionPolicy?.sourceMode || summary?.sourceMode || appliedCorrection?.sourceMode || '',
    sourceKey: summary?.sourceKey || appliedCorrection?.sourceKey || '',
    specialMode: summary?.mode || summary?.specialMode || appliedCorrection?.specialMode || '',
    primaryGunNumber,
    rows: sortedRows.map((row) => {
      const finalData = row?.finalData || row?.result?.finalData || {};
      const totals = row?.totalCorrections || row?.result?.totalCorrections || {};
      return {
        gun: Number(row.gun),
        range: hubNumberOrNull(hubFirstPresent(finalData.range, finalData.entryRange, finalData.adjustedRange)),
        site: hubNumberOrNull(hubFirstPresent(finalData.site, finalData.totalSite, finalData.siteData?.site)),
        elevation: hubNumberOrNull(finalData.elevation),
        deflection: hubNumberOrNull(hubFirstPresent(finalData.deflection, finalData.deflectionToFire)),
        chartDeflection: getHubSpecialChartDeflection(row, finalData),
        totalDfCorrection: hubNumberOrNull(hubFirstPresent(
          finalData.totalDeflectionCorrection,
          finalData.directionCorrectionToFire,
          getHubSpecialReportValue(totals, ['totDfCorr', 'totalDfCorr', 'totalDeflectionCorrection']),
        )),
        qe: hubNumberOrNull(finalData.qe),
        shell: hubFirstPresent(finalData.shell, row?.shell, setupShell),
        fuze: hubFirstPresent(finalData.fuze, row?.fuze, setupFuze),
      };
    }),
  };
}

function getFireOrderSpecialCorrectionFireData(fireOrder) {
  return fireOrder?.computationSnapshot?.specialCorrectionFireData
    || fireOrder?.specialCorrectionFireData
    || null;
}

function buildIssuedSpecialCorrectionSummary(fireOrder) {
  const snapshot = getFireOrderSpecialCorrectionFireData(fireOrder);
  if (!snapshot) return null;
  const rawRows = Array.isArray(snapshot?.rows) ? snapshot.rows : [];
  const rows = rawRows
    .map((row) => {
      const gun = Number(row?.gun ?? row?.gunNumber);
      if (!Number.isFinite(gun)) return null;
      const sourceFinalData = row?.finalData || {};
      return {
        gun,
        isIssuedFireOrderSnapshot: true,
        finalData: {
          range: hubNumberOrNull(hubFirstPresent(sourceFinalData.range, row?.range, row?.entryRange)),
          entryRange: hubNumberOrNull(hubFirstPresent(sourceFinalData.entryRange, row?.entryRange, row?.range)),
          site: hubNumberOrNull(hubFirstPresent(sourceFinalData.site, row?.site)),
          elevation: hubNumberOrNull(hubFirstPresent(sourceFinalData.elevation, row?.elevation)),
          chartDeflection: hubNumberOrNull(hubFirstPresent(sourceFinalData.chartDeflection, row?.chartDeflection)),
          totalDeflectionCorrection: hubNumberOrNull(hubFirstPresent(
            sourceFinalData.totalDeflectionCorrection,
            sourceFinalData.directionCorrectionToFire,
            row?.totalDeflectionCorrection,
            row?.totalDfCorrection,
          )),
          deflection: hubNumberOrNull(hubFirstPresent(
            sourceFinalData.deflection,
            sourceFinalData.deflectionToFire,
            row?.deflection,
            row?.deflectionToFire,
          )),
          qe: hubNumberOrNull(hubFirstPresent(sourceFinalData.qe, row?.qe)),
          shell: hubFirstPresent(sourceFinalData.shell, row?.shell),
          fuze: hubFirstPresent(sourceFinalData.fuze, row?.fuze),
        },
      };
    })
    .filter(Boolean)
    .sort((a, b) => Number(a.gun) - Number(b.gun));

  return {
    ...snapshot,
    id: snapshot?.batchId || snapshot?.id || '',
    batchId: snapshot?.batchId || snapshot?.id || '',
    issued: true,
    missing: rows.length === 0,
    rows,
  };
}

function roundHalfToEvenStep(value, step = 1) {
  const numeric = Number(value);
  const numericStep = Number(step);
  if (!Number.isFinite(numeric) || !Number.isFinite(numericStep) || numericStep === 0) return null;
  const scaled = numeric / numericStep;
  const floor = Math.floor(scaled);
  const fraction = scaled - floor;
  const epsilon = 1e-10;
  if (Math.abs(fraction - 0.5) <= epsilon) {
    return (floor % 2 === 0 ? floor : floor + 1) * numericStep;
  }
  return Math.round(scaled) * numericStep;
}

function formatHubQe(value) {
  const rounded = roundHalfToEvenStep(value, 1);
  return rounded == null ? valueOrDash(value) : String(rounded);
}

function parsePrimaryRangeK(value) {
  if (value == null) return null;
  const match = String(value).match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const parsed = Number(match[0]);
  return Number.isFinite(parsed) ? parsed : null;
}

function buildPrimaryRangeKContext(model) {
  const rk = parsePrimaryRangeK(model?.values?.registrationRangeK);
  const correction = model?.issueSnapshot?.correction || null;
  const missionId = model?.issueSnapshot?.missionId || '';
  if (!Number.isFinite(rk)) {
    return {
      value: 1,
      display: '1.0000',
      fallback: true,
      missionId,
      signature: `primary:${missionId || 'none'}:no-correction:1.0000`,
      source: 'No correction selected; RK defaults to 1.0000',
    };
  }
  const display = rk.toFixed(3);
  const correctionId = correction?.id || '';
  const correctionType = correction?.type || model?.correctionMode || 'primary';
  const selectedLine = correction?.selectedLine || model?.activeCorrectionPolicy?.selectedLine || '';
  return {
    value: rk,
    display,
    fallback: false,
    correctionId,
    missionId,
    signature: `primary:${missionId || 'none'}:${correctionType}:${correctionId || 'live'}:${selectedLine || 'line'}:${display}`,
    source: `Primary Computation RK ${display}; ${correctionType}${correctionId ? ` ${correctionId.slice(0, 8)}` : ''}`,
  };
}

function formatDrCorrectionValue(value) {
  if (!Number.isFinite(Number(value))) return valueOrDash(value);
  const numeric = Number(value);
  if (numeric === 0) return '0';
  const side = numeric > 0 ? 'L' : 'R';
  const sideClass = numeric > 0 ? 'is-left' : 'is-right';
  return (
    <span className={`hub-direction-correction-value ${sideClass}`}>
      <span className="hub-direction-correction-side">{side}</span>
      <span className="hub-direction-correction-number">{formatCompactNumber(Math.abs(numeric))}</span>
    </span>
  );
}

function sameNumericValue(left, right) {
  const leftNumber = Number(left);
  const rightNumber = Number(right);
  if (!Number.isFinite(leftNumber) || !Number.isFinite(rightNumber)) return String(left ?? '') === String(right ?? '');
  return Math.abs(leftNumber - rightNumber) < 1e-9;
}

function fmtNumber(value, digits = 1) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return '—';
  return numeric.toFixed(digits).replace(/\.0$/, '');
}

function fmtCorrectionTotal(item) {
  if (item == null || item === '') return '—';
  if (typeof item === 'object') {
    return valueOrDash(item.display ?? item.value);
  }
  return valueOrDash(item);
}

function formatGrid(cff) {
  const easting = cff?.targetEasting;
  const northing = cff?.targetNorthing;
  if (easting == null || northing == null) return '—';
  return `${formatScenarioGridCoord(easting)} ${formatScenarioGridCoord(northing)}`;
}

function formatLineCoord(baseValue, lineOffset) {
  const base = expandScenarioGridCoord(baseValue);
  if (!Number.isFinite(base)) return String(lineOffset);
  return formatScenarioGridCoord(base + lineOffset * 100, baseValue);
}

function HubPanel({ title, icon: Icon, actionLabel = 'FOCUS', onAction, actionDisabled = false, children, className = '', headerAddon = null, headerActions = null }) {
  return (
    <section className={`hub-panel ${className}`}>
      <div className="hub-panel-corners" />
      <div className="hub-panel-corners-br" />
      <div className="hub-panel-header">
        <div className="hub-panel-title">
          {Icon && <Icon size={14} strokeWidth={1.8} />}
          <span>{title}</span>
        </div>
        {headerAddon}
        {(onAction || headerActions) && (
          <div className="hub-panel-actions">
            {onAction && (
              <button className="hub-panel-action" onClick={onAction} title={actionLabel} disabled={actionDisabled}>
                <Maximize2 size={12} strokeWidth={2} />
                <span>{actionLabel}</span>
              </button>
            )}
            {headerActions}
          </div>
        )}
      </div>
      <div className="hub-panel-body">{children}</div>
    </section>
  );
}

function HubMetric({ label, value, tone = '' }) {
  return (
    <div className="hub-metric">
      <div className="hub-label">{label}</div>
      <div className={`hub-value ${tone}`}>{valueOrDash(value)}</div>
    </div>
  );
}

function HubCffSummaryLine({ cells, danger = false }) {
  return (
    <div className={`hub-cff-summary-line ${danger ? 'is-danger-line' : ''}`} style={{ '--hub-cff-cols': cells.length }}>
      {cells.map((cell, index) => (
        <div
          key={`${cell.label || 'cell'}-${index}`}
          className={`hub-cff-summary-cell ${cell.tone === 'hub-cff-summary-desc-glow' ? 'is-desc-glow' : ''}`}
        >
          <span className="hub-cff-summary-label">{cell.label}</span>
          {cell.control ? (
            <div className={`hub-cff-summary-control ${cell.tone || ''}`}>{cell.control}</div>
          ) : (
            <strong className={cell.tone || ''}>{valueOrDash(cell.value)}</strong>
          )}
        </div>
      ))}
    </div>
  );
}

function HubCffSummaryInput({ value, onChange, type = 'text', ariaLabel }) {
  const numeric = type === 'number';
  return (
    <input
      className="hub-cff-summary-edit-input"
      type={numeric ? 'text' : type}
      inputMode={numeric ? 'numeric' : undefined}
      value={value ?? ''}
      onChange={(event) => onChange(event.target.value)}
      aria-label={ariaLabel}
    />
  );
}

function HubCffSummarySelect({ value, onChange, options, ariaLabel }) {
  return (
    <select
      className="hub-cff-summary-edit-input hub-cff-summary-edit-select"
      value={value ?? ''}
      onChange={(event) => onChange(event.target.value)}
      aria-label={ariaLabel}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>{option.label}</option>
      ))}
    </select>
  );
}

function HubCffSummaryInlineControls({ children }) {
  return <div className="hub-cff-summary-inline-controls">{children}</div>;
}

function HubComputeSelect({ label, value, onChange, disabled = false, className = '', children }) {
  return (
    <label className={`hub-compute-select-wrap ${disabled ? 'is-locked' : ''} ${className}`.trim()}>
      <span>{label}</span>
      <select value={value ?? ''} onChange={(event) => onChange(event.target.value)} disabled={disabled}>
        {children}
      </select>
    </label>
  );
}

function scrollActiveDropdownOption(container) {
  const active = container?.querySelector?.('.is-active, [aria-selected="true"]');
  active?.scrollIntoView?.({ block: 'center', inline: 'nearest' });
}

function HubCommentSelect({ label, value, onChange, options = [], placeholder = '—', disabled = false, className = '' }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const menuRef = useRef(null);
  const selected = options.find((option) => String(option.value) === String(value)) || null;

  useEffect(() => {
    if (!open) return undefined;
    const handlePointerDown = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const frame = requestAnimationFrame(() => scrollActiveDropdownOption(menuRef.current));
    return () => cancelAnimationFrame(frame);
  }, [open, options.length, value]);

  const choose = (nextValue) => {
    if (disabled) return;
    onChange?.(nextValue);
    setOpen(false);
  };

  return (
    <div ref={rootRef} className={`hub-compute-select-wrap hub-comment-select ${disabled ? 'is-locked' : ''} ${className}`.trim()}>
      <span>{label}</span>
      <button
        type="button"
        className="hub-comment-select-trigger"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => !disabled && setOpen((current) => !current)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') setOpen(false);
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            if (!disabled) setOpen(true);
          }
        }}
      >
        <span className="hub-comment-select-main">{selected?.content || selected?.label || placeholder}</span>
        {selected?.comment ? <span className="hub-comment-select-comment">{selected.comment}</span> : null}
        <span className="hub-comment-select-arrow" aria-hidden="true">v</span>
      </button>
      {open && (
        <div ref={menuRef} className="hub-comment-select-menu" role="listbox">
          <button
            type="button"
            role="option"
            aria-selected={!selected}
            className="hub-comment-select-option"
            onClick={() => choose('')}
          >
            <span className="hub-comment-select-main">{placeholder}</span>
          </button>
          {options.map((option) => {
            const active = String(option.value) === String(value);
            return (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={active}
                className={`hub-comment-select-option ${active ? 'is-active' : ''}`}
                onClick={() => choose(option.value)}
              >
                <span className="hub-comment-select-main">{option.content || option.label}</span>
                {option.comment ? <span className="hub-comment-select-comment">{option.comment}</span> : null}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function HubChargeSelect({ value, onChange, options = [], disabled = false, className = '', chartRange = null }) {
  const [open, setOpen] = useState(false);
  const listRef = useRef(null);
  const selected = options.find((item) => String(item.key) === String(value));
  const selectedLabel = selected ? formatChargeCanonicalLabel(selected.charge, selected.charge) : '';
  const chartRangeNumber = Number(chartRange);
  const hasChartRange = Number.isFinite(chartRangeNumber);
  const chartRangeLabel = hasChartRange ? `${chartRangeNumber} m` : '—';

  function rangeContainsChartRange(rangeMeta) {
    if (!hasChartRange) return false;
    const minRange = Number(rangeMeta?.minRange);
    const maxRange = Number(rangeMeta?.maxRange);
    return Number.isFinite(minRange) && Number.isFinite(maxRange)
      && chartRangeNumber >= minRange
      && chartRangeNumber <= maxRange;
  }

  const chartRangeHasMatch = options.some((item) => (
    rangeContainsChartRange(item.rangeByCurve?.low)
    || rangeContainsChartRange(item.rangeByCurve?.high)
  ));

  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);

  useEffect(() => {
    if (!open || disabled) return undefined;
    const frame = requestAnimationFrame(() => scrollActiveDropdownOption(listRef.current));
    return () => cancelAnimationFrame(frame);
  }, [disabled, open, options.length, value]);

  function chooseCharge(nextValue) {
    onChange(nextValue);
    setOpen(false);
  }

  return (
    <>
      <button
        type="button"
        className={`hub-compute-select-wrap hub-charge-select ${disabled ? 'is-locked' : ''} ${className}`.trim()}
        onClick={() => {
          if (!disabled) setOpen(true);
        }}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open && !disabled}
        aria-label={selectedLabel ? `CHG Select ${selectedLabel}` : 'CHG Select'}
      >
        <span>CHG</span>
        <strong>{selectedLabel || 'Select'}</strong>
      </button>
      <Modal
        open={open && !disabled}
        onClose={() => setOpen(false)}
        title={`Select Chart | Chart Range : ${chartRangeLabel}`}
        headerContent={(
          <div className="hub-charge-modal-header">
            <span className="hub-charge-modal-header-title">Select Chart</span>
            <span className="hub-charge-modal-header-sep">|</span>
            <span className="hub-charge-modal-header-label">Chart Range :</span>
            <strong className={`hub-charge-modal-header-range ${chartRangeHasMatch ? 'is-in-range' : ''}`}>
              {chartRangeLabel}
            </strong>
          </div>
        )}
        variant="hud-center"
        panelClassName="hub-charge-modal-panel"
      >
        <div ref={listRef} className="hub-charge-modal-list">
          {options.map((item) => {
            const active = String(item.key) === String(value);
            const label = formatChargeCanonicalLabel(item.charge, item.charge);
            const lowRange = item.rangeByCurve?.low?.display || '—';
            const highRange = item.rangeByCurve?.high?.display || '—';
            const lowInRange = rangeContainsChartRange(item.rangeByCurve?.low);
            const highInRange = rangeContainsChartRange(item.rangeByCurve?.high);
            const inRange = lowInRange || highInRange;
            return (
              <button
                key={item.key}
                type="button"
                className={`hub-charge-modal-row ${active ? 'is-active' : ''} ${inRange ? 'is-range-matched' : ''}`}
                title={inRange ? `${label} · RG Matched` : label}
                aria-label={inRange ? `${label} RG Matched` : label}
                onClick={() => chooseCharge(item.key)}
              >
                <span className="hub-charge-modal-name">{label}</span>
                <span className="hub-charge-modal-sep" aria-hidden="true">|</span>
                <span className={`hub-charge-modal-range ${lowInRange ? 'is-range-match' : ''}`}>
                  <em>Low Angle:</em>
                  <strong>{lowRange}</strong>
                </span>
                <span className="hub-charge-modal-sep" aria-hidden="true">|</span>
                <span className={`hub-charge-modal-range ${highInRange ? 'is-range-match' : ''}`}>
                  <em>High Angle:</em>
                  <strong>{highRange}</strong>
                </span>
              </button>
            );
          })}
        </div>
      </Modal>
    </>
  );
}

function getMetCorrectionDtg(record) {
  const source = record?.savedAt || record?.metDtg || record?.updatedAt || record?.createdAt || null;
  if (!source) return '';
  return formatDtgStamp(source, record?.savedAt || record?.updatedAt || record?.createdAt || null) || '';
}

function getMetCorrectionModeLabel(baseLabel, record) {
  const dtg = getMetCorrectionDtg(record);
  return dtg ? `${baseLabel} ${dtg}` : baseLabel;
}

function CorrectionOptionGroups({ controls }) {
  const registrationOptions = controls?.correctionOptions?.registration || [];
  const metToTargetLabel = getMetCorrectionModeLabel('Met To Target', controls?.matchingMetToTargetRecord);
  const metVeLabel = getMetCorrectionModeLabel('Met + VE', controls?.matchingMetVeRecord);
  return (
    <>
      {registrationOptions.length > 0 && (
        <optgroup label="Precision">
          {registrationOptions.map((item) => (
            <option key={item.id} value={item.id}>
              {getCorrectionDisplayName(item, `ครั้งที่ ${item.data?.registration?.sequence ?? '—'} ${item.data?.registration?.dtg ?? '—'} | ${item.charge || '-'}`)}
            </option>
          ))}
        </optgroup>
      )}
      <optgroup label="Met Correction">
        <option value={CORRECTION_MODE_MET_TO_TARGET}>{metToTargetLabel}</option>
        <option value={CORRECTION_MODE_MET_VE}>{metVeLabel}</option>
      </optgroup>
    </>
  );
}

function HubSpecialToggle({ enabled, onChange, disabled = false }) {
  return (
    <button
      type="button"
      className={`hub-special-toggle ${enabled ? 'is-on' : ''} ${disabled ? 'is-locked' : ''}`}
      onClick={() => onChange?.(!enabled)}
      disabled={disabled}
      aria-pressed={enabled}
    >
      <span>Special Correction</span>
      <strong>{enabled ? 'ON' : 'OFF'}</strong>
    </button>
  );
}

function formatMvv(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return '—';
  return numeric.toFixed(1).replace(/\.0$/, '');
}

function compactAxisToken(axis, value) {
  const numeric = Math.round(Number(value) || 0);
  const abs = Math.abs(numeric);
  const label = axis === 'lat'
    ? (numeric >= 0 ? 'L' : 'R')
    : (numeric >= 0 ? 'F' : 'B');
  const className = axis === 'lat' ? 'hub-num-lat' : 'hub-num-range';
  return (
    <span className="hub-special-position-token">
      <em>{label}</em>
      <strong className={className}>{abs}</strong>
    </span>
  );
}

function PrimarySpecialGunStrip({
  workflow = {},
  summary = null,
  appliedSummary = null,
  issuedMissing = false,
}) {
  if (issuedMissing) {
    return (
      <div className="hub-special-gun-strip-empty is-issued-missing">
        ISSUED SNAPSHOT MISSING
      </div>
    );
  }

  const appliedRows = Array.isArray(appliedSummary?.rows) ? appliedSummary.rows : [];
  if (appliedRows.length) {
    const rows = appliedRows
      .filter((row) => row?.gun)
      .sort((a, b) => Number(a.gun) - Number(b.gun));
    return (
      <div className="hub-special-gun-strip is-applied-strip" style={{ '--gun-count': rows.length }}>
        {rows.map((row) => {
          const finalData = row.finalData || {};
          return (
            <div key={row.gun} className="hub-special-gun-cardless-col is-applied">
              <div className="hub-special-applied-head">
                <strong className="hub-special-applied-id">#{row.gun}</strong>
                <span className="hub-special-applied-title">To Fire</span>
              </div>
              <div className="hub-special-applied-values">
                <span className="hub-special-applied-value">
                  <em>DF</em>
                  <strong className="hub-num-df">{valueOrDash(finalData.deflection ?? finalData.deflectionToFire)}</strong>
                </span>
                <span className="hub-special-applied-value">
                  <em>QE</em>
                  <strong className="hub-num-range">{valueOrDash(finalData.qe)}</strong>
                </span>
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  const liveRows = workflow?.m17Projection?.gunPositions;
  const savedRows = summary?.rows?.map((row) => ({
    gun: row.gun,
    mvv: row.record?.computeMeta?.specialCorrection?.gunMvv
      ?? row.record?.computeMeta?.avgMvv
      ?? row.record?.avgMvv
      ?? row.mvv,
    rangeOffset: row.gunPosition?.range ?? row.gunPosition?.rangeOffset,
    lateralOffset: row.gunPosition?.lateral ?? row.gunPosition?.lateralOffset,
  }));
  const rows = (Array.isArray(liveRows) && liveRows.length ? liveRows : savedRows || [])
    .filter((row) => row?.gun)
    .sort((a, b) => Number(a.gun) - Number(b.gun));

  if (!rows.length) {
    return <div className="hub-special-gun-strip-empty">NO GUN DATA</div>;
  }

  return (
    <div className="hub-special-gun-strip is-pending-apply" style={{ '--gun-count': rows.length }}>
      {rows.map((row) => (
        <div key={row.gun} className="hub-special-gun-cardless-col">
          <div className="hub-special-gun-head">
            <strong>#{row.gun}</strong>
            <span className="hub-special-need-apply">Need Apply</span>
          </div>
          <div className="hub-special-gun-position">
            <span className="hub-special-gun-sub">Gun Position</span>
            {compactAxisToken('lat', row.lateralOffset)}
            {compactAxisToken('range', row.rangeOffset)}
          </div>
        </div>
      ))}
    </div>
  );
}

function HubChip({ label, value, tone = '', glow = false, inactive = false }) {
  return (
    <div className={`hub-compute-chip ${glow ? 'is-output-glow' : ''} ${inactive ? 'is-inactive-shade' : ''}`}>
      <span>{label}</span>
      <strong className={tone}>{valueOrDash(value)}</strong>
    </div>
  );
}

function HubEditField({ label, value, onChange, type = 'text' }) {
  const numeric = type === 'number';
  return (
    <label className="hub-edit-field">
      <span className="hub-label">{label}</span>
      <input
        className="hub-edit-input"
        type={numeric ? 'text' : type}
        inputMode={numeric ? 'numeric' : undefined}
        value={value ?? ''}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

function HubEditSelect({ label, value, onChange, options }) {
  return (
    <label className="hub-edit-field">
      <span className="hub-label">{label}</span>
      <select className="hub-edit-input" value={value ?? ''} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
    </label>
  );
}

function formatHubMils(value) {
  if (value === '' || value == null) return '—';
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return '—';
  return String(((Math.round(numeric) % 6400) + 6400) % 6400).padStart(4, '0');
}

function normalizeHubMils(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return null;
  return ((Math.round(numeric) % 6400) + 6400) % 6400;
}

function computeHubManualChartData(firingPoint, targetPosition) {
  if (!firingPoint || !targetPosition) return null;
  const fromEasting = Number(firingPoint.easting);
  const fromNorthing = Number(firingPoint.northing);
  const toEasting = Number(targetPosition.easting);
  const toNorthing = Number(targetPosition.northing);
  if (![fromEasting, fromNorthing, toEasting, toNorthing].every(Number.isFinite)) return null;

  const polar = pol(fromEasting, fromNorthing, toEasting, toNorthing);
  const directionMils = polar?.directionMils ?? null;
  const chartRange = polar?.distanceMeters ?? null;
  const baseDeflection = Number.isFinite(Number(firingPoint.deflection)) ? Number(firingPoint.deflection) : 3200;
  const azimuthOfLay = Number(firingPoint.azimuthOfLay);
  const deflection = directionMils != null && Number.isFinite(azimuthOfLay)
    ? normalizeHubMils(baseDeflection + (azimuthOfLay - directionMils))
    : null;

  return { chartRange, directionMils, deflection };
}

function pointLayValue(point, field) {
  const value = point?.[field];
  return value === '' || value == null ? null : value;
}

function formatHubPointGrid(item) {
  if (item?.easting == null || item?.northing == null) return 'GRID —';
  return `${formatScenarioGridCoord(item.easting)} ${formatScenarioGridCoord(item.northing)}`;
}

function formatHubFiringPointName(point) {
  return point?.name || point?.callSign || point?.id || 'Firing Point';
}

function sortHubFiringPoints(points = [], unitById = new Map()) {
  return [...points].sort((a, b) => {
    const unitA = unitById.get(a.firingUnitId);
    const unitB = unitById.get(b.firingUnitId);
    const unitCompare = String(formatFiringUnitName(unitA)).localeCompare(String(formatFiringUnitName(unitB)));
    if (unitCompare !== 0) return unitCompare;
    return new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
  });
}

function applyHubPointOrder(sortedPoints = [], pointOrder = []) {
  const byId = new Map(sortedPoints.map((point) => [point.id, point]));
  const known = pointOrder.filter((id) => byId.has(id));
  const missing = sortedPoints.map((point) => point.id).filter((id) => !known.includes(id));
  return [...known, ...missing].map((id) => byId.get(id)).filter(Boolean);
}

function getHubMissionQueue(missions = []) {
  return [...missions].sort((a, b) => getHubMissionSortTime(b) - getHubMissionSortTime(a));
}

function getHubMissionSortTime(mission) {
  const parts = formatDtgParts(mission?.cff?.dtg || '', mission?.createdAt || null);
  const dtgKey = Number(`${parts.year || ''}${parts.month || ''}${parts.day || ''}${parts.time || ''}`);
  if (Number.isFinite(dtgKey) && dtgKey > 0) return dtgKey;
  const time = new Date(mission?.createdAt || 0).getTime();
  return Number.isFinite(time) ? time : 0;
}

function formatHubCffTargetLabel(mission) {
  return mission?.targetNumber || mission?.cff?.targetNumber || missionDisplayName(mission);
}

function formatHubLocationMethod(cff = {}) {
  const method = String(cff.locMethod || '').trim().toLowerCase();
  if (method === 'polar') return 'POL';
  if (method === 'shift') return 'SHFT';
  if (method === 'target-number') return 'TGT';
  return 'GRD';
}

function formatHubWarningOrderShort(value) {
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

function formatHubObserverLabel(cff = {}) {
  const observer = cff.observer || {};
  const callSign = String(observer.callSign || '').trim();
  const position = String(observer.shortName || observer.name || '').trim();
  if (callSign && position) return `${callSign} - ${position}`;
  return callSign || position || '—';
}

function formatHubTargetGrid(cff = {}) {
  const easting = firstPresent(cff.targetEasting, cff.gridEasting);
  const northing = firstPresent(cff.targetNorthing, cff.gridNorthing);
  if (easting == null || northing == null) return 'GRID —';
  return `${formatScenarioGridCoord(easting)} ${formatScenarioGridCoord(northing)}`;
}

function formatHubTargetAltitude(cff = {}) {
  const altitude = firstPresent(cff.targetAltitude, cff.gridAltitude);
  if (altitude == null) return 'สูง —';
  return `สูง ${altitude}`;
}

function isHubManualTargetRecord(record) {
  return record?.recordType === HUB_MANUAL_TARGET_RECORD_TYPE;
}

function formatHubManualTargetLabel(position = {}) {
  const targetNumber = String(position?.targetNumber || '').trim();
  const label = String(position?.label || '').trim();
  return targetNumber || label || 'TARGET';
}

function formatHubManualTargetDescription(position = {}) {
  const targetNumber = String(position?.targetNumber || '').trim();
  const label = String(position?.label || '').trim();
  if (!targetNumber || !label || targetNumber === label) return '';
  return label;
}

function formatHubPositionGrid(position = {}) {
  if (position?.easting == null || position?.northing == null) return 'GRID —';
  return `${formatScenarioGridCoord(position.easting)} ${formatScenarioGridCoord(position.northing)}`;
}

function formatHubPositionAltitude(position = {}) {
  if (position?.altitude == null || position?.altitude === '') return 'สูง —';
  return `สูง ${position.altitude}`;
}

function hubPositionVisible(position = {}) {
  return position?.visible !== false;
}

function buildHubPositionPayload(position = {}, overrides = {}) {
  return {
    type: position.type || 'TARGET',
    label: String(position.label || '').trim(),
    targetNumber: String(position.targetNumber || '').trim(),
    fuze: String(position.fuze || '').trim(),
    charge: String(position.charge || '').trim(),
    highAngle: Boolean(position.highAngle),
    easting: position.easting,
    northing: position.northing,
    altitude: position.altitude ?? 0,
    visible: hubPositionVisible(position),
    ...overrides,
  };
}

function buildHubSelectedPositionRequest(positionId) {
  if (!positionId) return null;
  return {
    entityId: `pos:${positionId}`,
    positionId: String(positionId),
    nonce: Date.now(),
  };
}

function buildHubManualTargetRecords(scenario) {
  return (scenario?.positions || [])
    .filter((position) => String(position?.type || '').toUpperCase() === 'TARGET')
    .sort((a, b) => formatHubManualTargetLabel(a).localeCompare(formatHubManualTargetLabel(b), 'en', {
      numeric: true,
      sensitivity: 'base',
    }))
    .map((position) => ({
      id: `pos:${position.id}`,
      recordType: HUB_MANUAL_TARGET_RECORD_TYPE,
      position,
    }));
}

function isHubAdjustmentMission(mission) {
  const normalized = String(mission?.cff?.warningOrder || mission?.warningOrder || '').trim().toUpperCase();
  return normalized === 'AF' || normalized.includes('ADJUST') || normalized.includes('ปรับ');
}

function getSetupUpdatedTime(setup) {
  const time = new Date(setup?.updatedAt || setup?.createdAt || 0).getTime();
  return Number.isFinite(time) ? time : 0;
}

function getMissionSetups(setups = [], missionId) {
  if (!missionId) return [];
  return setups
    .filter((setup) => String(setup.missionId) === String(missionId))
    .sort((a, b) => getSetupUpdatedTime(b) - getSetupUpdatedTime(a));
}

function getMissionFireOrderFiringPointId(mission) {
  if (!mission?.fireOrder) return '';
  return String(firstPresent(
    mission.fireOrder?.computationSnapshot?.controls?.firingPointId,
    mission.fireOrder?.computationSetup?.firingPointId,
    mission.fireOrder?.controls?.firingPointId,
    mission.fireOrder?.firingPointId,
  ) || '');
}

function missionHasFireOrderForFiringPoint(mission, firingPointId, setups = []) {
  return missionHasIssuedFireOrderForFiringPoint(mission, firingPointId, setups);
}

function buildHubMissionFiringPointResolver(scenario, setups = []) {
  const pointById = new Map((scenario?.firingPoints || []).map((point) => [String(point.id), point]));
  const indexById = {};
  (scenario?.firingPoints || []).forEach((point, index) => {
    if (point?.id != null) indexById[String(point.id)] = index + 1;
  });
  const setupByMissionId = [...setups]
    .sort((a, b) => getSetupUpdatedTime(b) - getSetupUpdatedTime(a))
    .reduce((result, setup) => {
      if (!setup?.missionId || !setup?.firingPointId) return result;
      const key = String(setup.missionId);
      if (!result.has(key)) result.set(key, setup);
      return result;
    }, new Map());

  return (mission) => {
    const fireOrderPointId = getMissionFireOrderFiringPointId(mission);
    const setup = setupByMissionId.get(String(mission?.id || ''));
    const firingPointId = fireOrderPointId || setup?.firingPointId || '';
    if (!firingPointId) return 'NO FP';
    const point = pointById.get(String(firingPointId));
    if (!point) return `FP / ${firingPointId}`;
    const index = indexById[String(point.id)];
    const name = point.name || point.callSign || point.id || 'FP';
    return index ? `FP ${index} / ${name}` : `FP / ${name}`;
  };
}

function setupIdSet(setups = [], field) {
  return new Set(setups.map((setup) => setup?.[field]).filter(Boolean).map((id) => String(id)));
}

function setupPairKey(missionId, firingPointId) {
  if (!missionId || !firingPointId) return '';
  return `${missionId}:${firingPointId}`;
}

function FiringPointSection({
  scenario,
  activeMission,
  orderedPoints,
  sortedPointIds,
  setPointOrder,
  persistPointOrder,
  onHoverFiringPoint,
  onEditFiringPoint,
  onHipShoot,
  onActivateFiringPoint,
  onScenarioChanged,
  linkedFiringPointIds = new Set(),
  selectedFiringPointId = '',
  activeFiringPointId = '',
}) {
  const units = scenario?.firingUnits || [];
  const [activatingPointId, setActivatingPointId] = useState(null);
  const [pressedPointId, setPressedPointId] = useState(null);
  const [draggingPointId, setDraggingPointId] = useState(null);
  const holdTimerRef = useRef(null);
  const draggedPointIdRef = useRef(null);
  const unitById = useMemo(() => new Map(units.map((unit) => [unit.id, unit])), [units]);
  const activeFiringUnitId = activeMission?.cff?.firingUnit?.id;

  useEffect(() => () => {
    if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
  }, []);

  const stopPointDrag = () => {
    if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
    holdTimerRef.current = null;
    draggedPointIdRef.current = null;
    setPressedPointId(null);
    setDraggingPointId(null);
  };

  useEffect(() => {
    if (!pressedPointId && !draggingPointId) return undefined;
    window.addEventListener('pointerup', stopPointDrag);
    window.addEventListener('pointercancel', stopPointDrag);
    return () => {
      window.removeEventListener('pointerup', stopPointDrag);
      window.removeEventListener('pointercancel', stopPointDrag);
    };
  }, [pressedPointId, draggingPointId]);

  const moveDraggedPoint = (sourceId, targetId) => {
    if (!sourceId || !targetId || sourceId === targetId) return;
    const sortedIds = sortedPointIds || [];
    setPointOrder((prev) => {
      const base = [
        ...prev.filter((id) => sortedIds.includes(id)),
        ...sortedIds.filter((id) => !prev.includes(id)),
      ];
      const from = base.indexOf(sourceId);
      const to = base.indexOf(targetId);
      if (from < 0 || to < 0 || from === to) return prev;
      const next = [...base];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      persistPointOrder(next);
      return next;
    });
  };

  const handlePointPointerDown = (event, point) => {
    if (event.button !== 0 || event.target.closest('button')) return;
    if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
    setPressedPointId(point.id);
    holdTimerRef.current = setTimeout(() => {
      draggedPointIdRef.current = point.id;
      setPressedPointId(null);
      setDraggingPointId(point.id);
    }, 260);
  };

  const handlePointPointerMove = (event) => {
    const sourceId = draggedPointIdRef.current || draggingPointId;
    if (!sourceId) return;
    const targetRow = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-fp-id]');
    const targetId = targetRow?.getAttribute('data-fp-id');
    if (targetId) moveDraggedPoint(sourceId, targetId);
  };

  const handleActivate = async (point) => {
    if (!point?.firingUnitId || !point?.id || activatingPointId) return;
    setActivatingPointId(point.id);
    try {
      if (onActivateFiringPoint) {
        await onActivateFiringPoint(point);
      } else {
        await api.put(`/firing-units/${point.firingUnitId}/active-firing-point`, { firingPointId: point.id });
        toast.success('ตั้งที่ตั้งยิง active แล้ว');
        await onScenarioChanged?.();
      }
    } catch (err) {
      toast.error(err.response?.data?.error || 'ตั้ง active ไม่ได้');
    } finally {
      setActivatingPointId(null);
    }
  };

  const headerAddon = (
    <div className="hub-header-fp-actions">
      <button className="hub-primary-button hub-header-fp-button" onClick={() => onEditFiringPoint?.(null)}>
        <Plus size={13} strokeWidth={2.2} />
        FP
      </button>
      <button className="hub-primary-button hub-header-hip-button" onClick={() => onHipShoot?.()}>
        <Crosshair size={13} strokeWidth={2.2} />
        Hip Shoot
      </button>
    </div>
  );

  return (
    <HubPanel title="FIRING POINT" icon={Target} className="hub-firing-point-panel" headerAddon={headerAddon}>
      <div
        className={`hub-firing-point-list ${draggingPointId ? 'is-reordering' : ''}`}
        onPointerMove={handlePointPointerMove}
      >
        {orderedPoints.length === 0 ? (
          <div className="hub-empty compact">NO FIRING POINTS</div>
        ) : orderedPoints.map((point, index) => {
          const unit = unitById.get(point.firingUnitId);
          const isActive = Boolean(activeFiringPointId)
            && String(activeFiringPointId) === String(point.id);
          const isMissionUnit = unit?.id === activeFiringUnitId;
          const isLinked = linkedFiringPointIds.has(String(point.id));
          const isSelectedPairPoint = selectedFiringPointId && String(selectedFiringPointId) === String(point.id);
          return (
            <div
              key={point.id}
              data-fp-id={point.id}
              className={`hub-firing-point-row ${isActive ? 'active' : ''} ${isMissionUnit ? 'mission-unit' : ''} ${isLinked ? 'is-linked-cff' : ''} ${isSelectedPairPoint ? 'is-selected-pair' : ''} ${pressedPointId === point.id ? 'is-pressing' : ''} ${draggingPointId === point.id ? 'is-dragging' : ''}`}
              onPointerDown={(event) => handlePointPointerDown(event, point)}
              onPointerEnter={() => onHoverFiringPoint?.(point.id)}
              onPointerLeave={() => onHoverFiringPoint?.(null)}
            >
              <div className="hub-firing-point-copy">
                <div className="hub-firing-point-main">
                  <span className="hub-record-index">{index + 1}.</span>
                  <span className="hub-firing-point-call">{point.name || 'FP'}</span>
                </div>
                <div className="hub-firing-point-data">
                <span>{unit?.unitName || unit?.callSign || 'FU —'}</span>
                  <span>{formatHubPointGrid(point)}</span>
                  <span>ALT {valueOrDash(point.altitude)}</span>
                  <span>AOL {formatHubMils(pointLayValue(point, 'azimuthOfLay'))}</span>
                  <span>DF {formatHubMils(pointLayValue(point, 'deflection'))}</span>
                </div>
              </div>
              <div className="hub-firing-point-actions">
                <button type="button" onClick={() => onEditFiringPoint?.(point)}>EDIT</button>
                <button
                  type="button"
                  className={isActive ? 'active' : ''}
                  onClick={() => handleActivate(point)}
                  disabled={activatingPointId === point.id}
                >
                  {activatingPointId === point.id ? '...' : 'ACTIVE'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </HubPanel>
  );
}

function ObserverUnitDetailSection({ observerMapping = null }) {
  const observer = observerMapping?.observer || null;
  return (
    <HubPanel
      title="UNIT DETAIL"
      icon={ClipboardList}
      className="hub-observer-unit-detail-panel"
      headerAddon={observer ? (
        <span className="hub-observer-lock-badge">{observer.callSign || 'OBSERVER'}</span>
      ) : null}
    >
      <UnitDetailManager
        initialTab="observer"
        allowedTabs={['observer']}
        readOnly
        showTitle={false}
        className="observer-unit-detail-embedded"
      />
    </HubPanel>
  );
}

function MissionQueueSection({
  missions,
  missionQueue,
  targetQueue,
  listMode = 'cff',
  onListModeChange,
  activeMissionId,
  selectedTargetPositionId = '',
  onSelectMission,
  onSelectTargetPosition,
  onNewMission,
  onOpenDetail,
  onInfo,
  onDeleteMission,
  onDeleteTargetPosition,
  onHoverMission,
  onToggleMissionVisibility,
  onToggleTargetPositionVisibility,
  visibilityBusyMissionId = null,
  visibilityBusyPositionId = null,
  visibilityOverrides = {},
  positionVisibilityOverrides = {},
  canDelete = false,
  canDeleteTargetPosition = false,
  canToggleMissionVisibility = true,
  canToggleTargetPositionVisibility = false,
  setupCountByMissionId = {},
  highlightedMissionIds = new Set(),
  emptyLabel = 'NO MISSIONS',
  targetEmptyLabel = 'NO TARGETS',
}) {
  const activeListMode = listMode === 'target' ? 'target' : 'cff';
  const isTargetListMode = activeListMode === 'target';
  const sorted = isTargetListMode
    ? (targetQueue || getHubMissionQueue(missions || []).filter((mission) => mission?.cff))
    : (missionQueue || getHubMissionQueue(missions || []));
  const panelTitle = isTargetListMode ? 'TGT LIST' : 'CFF LIST';
  const activeEmptyLabel = isTargetListMode ? targetEmptyLabel : emptyLabel;
  const headerAddon = (
    <div className="hub-mission-header-actions">
      <div className="hub-mission-list-toggle" role="tablist" aria-label="CFF list mode">
        <button
          type="button"
          role="tab"
          aria-label="CFF LIST"
          aria-selected={!isTargetListMode}
          className={!isTargetListMode ? 'is-active' : ''}
          onClick={() => onListModeChange?.('cff')}
        >
          {onOpenDetail ? 'CFF' : 'CFF LIST'}
        </button>
        <button
          type="button"
          role="tab"
          aria-label="TGT LIST"
          aria-selected={isTargetListMode}
          className={isTargetListMode ? 'is-active' : ''}
          onClick={() => onListModeChange?.('target')}
        >
          {onOpenDetail ? 'TGT' : 'TGT LIST'}
        </button>
      </div>
      <button className="hub-primary-button hub-header-cff-button" onClick={onNewMission}>
        <Plus size={13} strokeWidth={2.2} />
        CFF
      </button>
    </div>
  );

  return (
    <HubPanel title={panelTitle} icon={RadioTower} className={`hub-mission-panel ${onOpenDetail ? 'has-summary-detail' : ''}`} headerAddon={headerAddon}>
      <div className="hub-mission-list">
        {sorted.length === 0 ? (
          <div className="hub-empty">{activeEmptyLabel}</div>
        ) : sorted.map((record) => {
          const manualTarget = isTargetListMode && isHubManualTargetRecord(record);
          const position = manualTarget ? record.position : null;
          const mission = manualTarget ? null : record;
          const recordKey = manualTarget ? record.id : mission?.id;
          const active = manualTarget
            ? String(position?.id || '') === String(selectedTargetPositionId || '')
            : (!isTargetListMode || !selectedTargetPositionId) && mission?.id === activeMissionId;
          const isLinkedHighlight = !manualTarget && !isTargetListMode && highlightedMissionIds.has(String(mission?.id));
          const cff = mission?.cff || {};
          const missionId = manualTarget ? '' : String(mission?.id || '');
          const positionId = manualTarget ? String(position?.id || '') : '';
          const targetVisible = manualTarget
            ? Object.prototype.hasOwnProperty.call(positionVisibilityOverrides, positionId)
              ? positionVisibilityOverrides[positionId]
              : hubPositionVisible(position)
            : Object.prototype.hasOwnProperty.call(visibilityOverrides, missionId)
              ? visibilityOverrides[missionId]
              : cff.targetVisible !== false;
          const visibilityBusy = manualTarget
            ? String(visibilityBusyPositionId || '') === positionId
            : String(visibilityBusyMissionId || '') === String(mission?.id);
          const visibilityAction = targetVisible ? 'ซ่อน' : 'แสดง';
          const targetLabel = manualTarget ? formatHubManualTargetLabel(position) : formatHubCffTargetLabel(mission);
          const targetDescription = manualTarget
            ? formatHubManualTargetDescription(position)
            : String(cff.targetDescription || '').trim();
          const targetDisplay = targetDescription && targetDescription !== targetLabel
            ? `${targetLabel} ${targetDescription}`
            : targetLabel;
          const targetGrid = manualTarget ? formatHubPositionGrid(position) : formatHubTargetGrid(cff);
          const targetAltitude = manualTarget ? formatHubPositionAltitude(position) : formatHubTargetAltitude(cff);
          const rowCanDelete = manualTarget ? canDeleteTargetPosition : canDelete;
          const showVisibilityToggle = manualTarget ? canToggleTargetPositionVisibility : canToggleMissionVisibility;
          return (
            <div
              key={recordKey}
              className={`hub-mission-row ${onOpenDetail ? 'has-detail-action' : ''} ${active ? 'active' : ''} ${isLinkedHighlight ? 'is-linked-fp' : ''} ${isTargetListMode ? 'is-target-list' : ''} ${manualTarget ? 'is-manual-target' : ''}`}
              role="button"
              tabIndex={0}
              aria-current={active ? 'true' : undefined}
              onClick={() => {
                if (manualTarget && position) {
                  onSelectTargetPosition?.(position);
                } else if (mission) {
                  onSelectMission?.(mission);
                }
              }}
              onKeyDown={(event) => {
                if (event.target !== event.currentTarget) return;
                if (event.key !== 'Enter' && event.key !== ' ') return;
                event.preventDefault();
                if (manualTarget && position) {
                  onSelectTargetPosition?.(position);
                } else if (mission) {
                  onSelectMission?.(mission);
                }
              }}
              onPointerEnter={() => {
                if (!manualTarget && mission?.id) onHoverMission?.(mission.id);
              }}
              onPointerLeave={() => onHoverMission?.(null)}
            >
              {isTargetListMode ? (
                <div className="hub-mission-row-main hub-target-row-main">
                  <span className="hub-target-cell hub-target-cell-name" title={targetDisplay}>
                    <strong>{targetLabel}</strong>
                    {targetDescription ? <span>{targetDescription}</span> : null}
                  </span>
                  <span className="hub-target-cell hub-target-cell-grid" title={targetGrid}>
                    {targetGrid}
                  </span>
                  <span className="hub-target-cell hub-target-cell-alt" title={targetAltitude}>
                    {targetAltitude}
                  </span>
                </div>
              ) : (
                <div className="hub-mission-row-main">
                  <span className="hub-mission-left">
                    <span className="hub-mission-id">
                      <span>{targetLabel}</span>
                    </span>
                  </span>
                  <span className="hub-mission-summary-strip">
                    <span className="hub-mission-summary-cell hub-mission-summary-observer">
                      {formatHubObserverLabel(cff)}
                    </span>
                    <span className="hub-mission-summary-cell hub-mission-summary-wo">{formatHubWarningOrderShort(cff.warningOrder)}</span>
                    <span className="hub-mission-summary-cell hub-mission-summary-method">{formatHubLocationMethod(cff)}</span>
                  </span>
                </div>
              )}
              {showVisibilityToggle && (
                <button
                  type="button"
                  className={`hub-mission-visible-btn ${targetVisible ? 'is-visible' : 'is-hidden'}`}
                  title={`${visibilityAction} ${targetLabel} บน Firing Chart`}
                  aria-label={`${visibilityAction} ${targetLabel} บน Firing Chart`}
                  aria-pressed={targetVisible}
                  disabled={visibilityBusy}
                  onClick={(event) => {
                    event.stopPropagation();
                    if (manualTarget) {
                      onToggleTargetPositionVisibility?.(position);
                    } else {
                      onToggleMissionVisibility?.(mission);
                    }
                  }}
                >
                  {visibilityBusy ? (
                    <span className="hub-mission-visible-spinner" aria-hidden="true" />
                  ) : targetVisible ? (
                    <Eye size={13} strokeWidth={2.2} />
                  ) : (
                    <EyeOff size={13} strokeWidth={2.2} />
                  )}
                </button>
              )}
              {rowCanDelete && (
                <button
                  type="button"
                  className="hub-mission-delete-btn"
                  title={`${isTargetListMode ? 'ลบ TGT LIST record' : 'ลบ CFF'} ${targetLabel}`}
                  aria-label={`${isTargetListMode ? 'ลบ TGT LIST record' : 'ลบ CFF'} ${targetLabel}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    if (manualTarget) {
                      onDeleteTargetPosition?.(position);
                    } else {
                      onDeleteMission?.(mission);
                    }
                  }}
                >
                  <Trash2 size={13} strokeWidth={2.2} />
                </button>
              )}
              {onInfo && !manualTarget && (
                <button
                  type="button"
                  className="hub-mission-info-btn"
                  title={`Request details: ${targetLabel}`}
                  aria-label={`Request details: ${targetLabel}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    onInfo(mission);
                  }}
                >
                  <Info size={13} strokeWidth={2.2} />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </HubPanel>
  );
}

function TargetSummary({
  activeMission,
  scenario,
  editing,
  saving,
  editForm,
  setEditForm,
  onEdit,
  onCancel,
  onSave,
  onSaveRound,
  canEdit = true,
  canSaveRound = true,
  embedded = false,
}) {
  const cff = activeMission?.cff || {};
  const updateEdit = (field) => (value) => setEditForm?.((prev) => ({ ...prev, [field]: value }));
  const stationOptions = [{ value: '', label: '—' }, ...(scenario?.fireStations || []).map((item) => ({ value: item.id, label: `${item.callSign}${item.unitName ? ` / ${item.unitName}` : ''}` }))];
  const observerOptions = [{ value: '', label: '—' }, ...(scenario?.observers || []).map((item) => ({ value: item.id, label: `${item.callSign}${item.name ? ` / ${item.name}` : ''}` }))];
  const firingUnitOptions = [{ value: '', label: '—' }, ...(scenario?.firingUnits || []).map((item) => ({ value: item.id, label: formatFiringUnitName(item, item.id) }))];
  const projectileOptions = [
    { value: '', label: '—' },
    ...PROJECTILES.map((item) => ({ value: item, label: formatProjectileLabel(item, { field: 'thai', includeEnglish: true }) })),
    ...(!editForm.projectile || PROJECTILES.includes(editForm.projectile) ? [] : [{ value: editForm.projectile, label: editForm.projectile }]),
  ];
  const warningOrderOptions = WARNING_ORDERS.map((item) => ({ value: item, label: item }));
  const dangerCloseOptions = [
    { value: 'false', label: 'NO DANGER CLOSE' },
    { value: 'true', label: 'DANGER CLOSE' },
  ];
  const targetSummaryTitle = activeMission
    ? [activeMission.targetNumber || missionDisplayName(activeMission), cff.targetDescription].filter(Boolean).join(' ')
    : 'TARGET & CFF SUMMARY';
  const locMethodKey = String(cff.locMethod || 'grid').toLowerCase();
  const editLocMethodKey = String(editForm.locMethod || cff.locMethod || 'grid').toLowerCase();
  const locationMethodLabel = locMethodKey === 'polar'
    ? 'POLAR'
    : locMethodKey === 'shift'
      ? 'SHFT'
      : locMethodKey === 'target-number'
        ? 'TARGET NUMBER'
        : 'GRID';
  const editLocationMethodLabel = editLocMethodKey === 'polar'
    ? 'POLAR'
    : editLocMethodKey === 'shift'
      ? 'SHFT'
      : editLocMethodKey === 'target-number'
        ? 'TARGET NUMBER'
        : 'GRID';
  const formatCffGridCoord = (value) => (value === '' || value == null ? '—' : formatScenarioGridCoord(value));
  const gridEasting = cff.gridEasting ?? cff.targetEasting;
  const gridNorthing = cff.gridNorthing ?? cff.targetNorthing;
  const gridAltitude = cff.gridAltitude ?? cff.targetAltitude;
  const shiftPoint = cff.shiftKP || cff.shiftKnownPointId || '—';
  const gridDisplay = [formatCffGridCoord(gridEasting), formatCffGridCoord(gridNorthing)].join(' ');
  const line2Cells = locMethodKey === 'polar'
    ? [
        { label: 'LOCATION METHOD', value: locationMethodLabel },
        { label: 'DIRECTION', value: cff.polarDir },
        { label: 'RANGE', value: cff.polarDist },
        { label: 'VERTICAL SHIFT', value: `${cff.polarUD || 'U'} ${valueOrDash(cff.polarUDVal)}` },
      ]
    : locMethodKey === 'shift'
      ? [
        { label: 'LOCATION METHOD', value: locationMethodLabel },
        { label: 'KNPT', value: shiftPoint },
        { label: 'OBS DIR', value: cff.shiftDir ?? cff.shiftObserverDir },
        { label: 'L/R', value: `${cff.shiftLR || 'L'} ${valueOrDash(cff.shiftLRVal)}` },
        { label: 'ADD/DROP', value: `${cff.shiftPlusMinus || '+'} ${valueOrDash(cff.shiftRangeVal)}` },
        { label: 'U/D', value: `${cff.shiftUD || 'U'} ${valueOrDash(cff.shiftUDVal)}` },
      ]
      : [
        { label: 'LOCATION METHOD', value: locationMethodLabel },
        { label: 'GRID', value: gridDisplay },
        { label: 'ALTITUDE', value: gridAltitude },
    ];
  const editLine2Cells = editLocMethodKey === 'polar'
    ? [
        { label: 'LOCATION METHOD', value: editLocationMethodLabel },
        {
          label: 'DIRECTION',
          control: <HubCffSummaryInput value={editForm.polarDir} onChange={updateEdit('polarDir')} type="number" ariaLabel="POLAR DIRECTION" />,
        },
        {
          label: 'RANGE',
          control: <HubCffSummaryInput value={editForm.polarDist} onChange={updateEdit('polarDist')} type="number" ariaLabel="POLAR RANGE" />,
        },
        {
          label: 'VERTICAL SHIFT',
          control: (
            <HubCffSummaryInlineControls>
              <HubCffSummarySelect
                value={editForm.polarUD}
                onChange={updateEdit('polarUD')}
                options={[{ value: 'U', label: 'U' }, { value: 'D', label: 'D' }]}
                ariaLabel="POLAR UP DOWN"
              />
              <HubCffSummaryInput value={editForm.polarUDVal} onChange={updateEdit('polarUDVal')} type="number" ariaLabel="POLAR VERTICAL SHIFT" />
            </HubCffSummaryInlineControls>
          ),
        },
      ]
    : editLocMethodKey === 'shift'
      ? [
        { label: 'LOCATION METHOD', value: editLocationMethodLabel },
        {
          label: 'KNPT',
          control: <HubCffSummaryInput value={editForm.shiftKP} onChange={updateEdit('shiftKP')} ariaLabel="KNOWN POINT" />,
        },
        {
          label: 'OBS DIR',
          control: <HubCffSummaryInput value={editForm.shiftDir} onChange={updateEdit('shiftDir')} type="number" ariaLabel="OBSERVER DIRECTION" />,
        },
        {
          label: 'L/R',
          control: (
            <HubCffSummaryInlineControls>
              <HubCffSummarySelect
                value={editForm.shiftLR}
                onChange={updateEdit('shiftLR')}
                options={[{ value: 'L', label: 'L' }, { value: 'R', label: 'R' }]}
                ariaLabel="SHIFT LEFT RIGHT"
              />
              <HubCffSummaryInput value={editForm.shiftLRVal} onChange={updateEdit('shiftLRVal')} type="number" ariaLabel="SHIFT LEFT RIGHT VALUE" />
            </HubCffSummaryInlineControls>
          ),
        },
        {
          label: 'ADD/DROP',
          control: (
            <HubCffSummaryInlineControls>
              <HubCffSummarySelect
                value={editForm.shiftPlusMinus}
                onChange={updateEdit('shiftPlusMinus')}
                options={[{ value: '+', label: '+' }, { value: '-', label: '-' }]}
                ariaLabel="SHIFT ADD DROP"
              />
              <HubCffSummaryInput value={editForm.shiftRangeVal} onChange={updateEdit('shiftRangeVal')} type="number" ariaLabel="SHIFT RANGE VALUE" />
            </HubCffSummaryInlineControls>
          ),
        },
        {
          label: 'U/D',
          control: (
            <HubCffSummaryInlineControls>
              <HubCffSummarySelect
                value={editForm.shiftUD}
                onChange={updateEdit('shiftUD')}
                options={[{ value: 'U', label: 'U' }, { value: 'D', label: 'D' }]}
                ariaLabel="SHIFT UP DOWN"
              />
              <HubCffSummaryInput value={editForm.shiftUDVal} onChange={updateEdit('shiftUDVal')} type="number" ariaLabel="SHIFT VERTICAL VALUE" />
            </HubCffSummaryInlineControls>
          ),
        },
      ]
      : [
        { label: 'LOCATION METHOD', value: editLocationMethodLabel },
        {
          label: 'GRID',
          control: (
            <HubCffSummaryInlineControls>
              <HubCffSummaryInput value={editForm.gridEasting} onChange={updateEdit('gridEasting')} type="number" ariaLabel="GRID EASTING" />
              <HubCffSummaryInput value={editForm.gridNorthing} onChange={updateEdit('gridNorthing')} type="number" ariaLabel="GRID NORTHING" />
            </HubCffSummaryInlineControls>
          ),
        },
        {
          label: 'ALTITUDE',
          control: <HubCffSummaryInput value={editForm.targetAltitude} onChange={updateEdit('targetAltitude')} type="number" ariaLabel="TARGET ALTITUDE" />,
        },
      ];

  const SummaryContainer = embedded ? 'div' : HubPanel;
  const EditingFields = embedded ? 'fieldset' : 'div';
  const containerProps = embedded
    ? { className: 'hub-target-summary-content' }
    : { title: targetSummaryTitle, icon: Target, className: 'hub-target-panel' };

  return (
    <SummaryContainer {...containerProps}>
      {!activeMission ? (
        <div className="hub-empty">SELECT CFF FROM MISSION QUEUE</div>
      ) : editing ? (
        <>
          <EditingFields className="hub-cff-summary-lines hub-cff-summary-lines-editing" disabled={embedded ? saving : undefined}>
            <HubCffSummaryLine cells={[
              {
                label: 'FIRING UNIT',
                control: (
                  <HubCffSummarySelect
                    value={editForm.firingUnitId}
                    onChange={updateEdit('firingUnitId')}
                    options={firingUnitOptions}
                    ariaLabel="FIRING UNIT"
                  />
                ),
              },
              {
                label: 'WARNING ORDER',
                control: (
                  <HubCffSummarySelect
                    value={editForm.warningOrder}
                    onChange={updateEdit('warningOrder')}
                    options={warningOrderOptions}
                    ariaLabel="WARNING ORDER"
                  />
                ),
              },
            ]} />
            <HubCffSummaryLine cells={editLine2Cells} />
            <HubCffSummaryLine cells={[
              {
                label: 'DESC',
                tone: 'hub-cff-summary-desc-glow',
                control: <HubCffSummaryInput value={editForm.targetDescription} onChange={updateEdit('targetDescription')} ariaLabel="TARGET DESCRIPTION" />,
              },
              {
                label: 'SIZE',
                control: <HubCffSummaryInput value={editForm.size} onChange={updateEdit('size')} ariaLabel="TARGET SIZE" />,
              },
            ]} />
            <HubCffSummaryLine cells={[
              {
                label: 'PROJECTILE',
                control: (
                  <HubCffSummarySelect
                    value={editForm.projectile}
                    onChange={updateEdit('projectile')}
                    options={projectileOptions}
                    ariaLabel="PROJECTILE"
                  />
                ),
              },
              {
                label: 'FUZE',
                control: <HubCffSummaryInput value={editForm.fuze} onChange={updateEdit('fuze')} ariaLabel="FUZE" />,
              },
            ]} />
            <HubCffSummaryLine cells={[
              {
                label: 'METHOD OF FIRE',
                control: <HubCffSummaryInput value={editForm.methodOfFire} onChange={updateEdit('methodOfFire')} ariaLabel="METHOD OF FIRE" />,
              },
              {
                label: 'METHOD OF CONTROL',
                control: <HubCffSummaryInput value={editForm.methodOfControl} onChange={updateEdit('methodOfControl')} ariaLabel="METHOD OF CONTROL" />,
              },
            ]} />
            <HubCffSummaryLine
              danger={editForm.dangerClose}
              cells={[
                {
                  label: '',
                  control: (
                    <HubCffSummarySelect
                      value={editForm.dangerClose ? 'true' : 'false'}
                      onChange={(value) => updateEdit('dangerClose')(value === 'true')}
                      options={dangerCloseOptions}
                      ariaLabel="DANGER CLOSE"
                    />
                  ),
                },
              ]}
            />
          </EditingFields>
          <div className="hub-target-actions">
            <button type="button" className="hub-action-edit" onClick={onSave} disabled={saving}>
              {saving ? 'กำลังบันทึก...' : 'บันทึก'}
            </button>
            <button type="button" className="hub-action-cancel" onClick={onCancel} disabled={embedded && saving}>
              ยกเลิก
            </button>
            {canSaveRound && (
              <button type="button" className="hub-action-save-round" onClick={() => onSaveRound?.(activeMission)} disabled={embedded && saving}>
                บันทึกผลการยิง
              </button>
            )}
          </div>
        </>
      ) : (
        <>
          <div className="hub-cff-summary-lines">
            <HubCffSummaryLine cells={[
              { label: 'FIRING UNIT', value: formatFiringUnitName(cff.firingUnit) },
              { label: 'WARNING ORDER', value: cff.warningOrder },
            ]} />
            <HubCffSummaryLine cells={line2Cells} />
            <HubCffSummaryLine cells={[
              { label: 'DESC', value: cff.targetDescription, tone: 'hub-cff-summary-desc-glow' },
              { label: 'SIZE', value: cff.size },
            ]} />
            <HubCffSummaryLine cells={[
              { label: 'PROJECTILE', value: formatProjectileLabel(cff.projectile, { field: 'thai', includeEnglish: true }) },
              { label: 'FUZE', value: formatFuzeLabel(cff.fuze) },
            ]} />
            <HubCffSummaryLine cells={[
              { label: 'METHOD OF FIRE', value: cff.methodOfFire },
              { label: 'METHOD OF CONTROL', value: cff.methodOfControl },
            ]} />
            <HubCffSummaryLine
              danger={cff.dangerClose}
              cells={[
                {
                  label: '',
                  value: cff.dangerClose ? 'DANGER CLOSE' : 'NO DANGER CLOSE',
                  tone: cff.dangerClose ? 'text-red-300' : 'text-fdc-muted',
                },
              ]}
            />
          </div>
          <div className="hub-target-actions">
            {canEdit && (
              <button type="button" className="hub-action-edit" onClick={() => onEdit?.(activeMission)}>
                แก้ไข
              </button>
            )}
            <button type="button" className="hub-action-cancel is-idle" onClick={onCancel} disabled>
              ยกเลิก
            </button>
            {canSaveRound && (
              <button type="button" className="hub-action-save-round" onClick={() => onSaveRound?.(activeMission)}>
                บันทึกผลการยิง
              </button>
            )}
          </div>
        </>
      )}
    </SummaryContainer>
  );
}

function SnapshotLazyZ({ diagramData, diagramSvg }) {
  const hasSnapshot = Boolean(diagramSvg || diagramData?.lazyZ);
  return (
    <div className="hub-lazyz-snapshot">
      {diagramSvg ? (
        <img className="hub-lazyz-snapshot-img" src={`data:image/svg+xml;utf8,${encodeURIComponent(diagramSvg)}`} alt="Lazy Z snapshot" />
      ) : hasSnapshot ? (
        <LazyZDiagram data={diagramData} />
      ) : (
        <div className="hub-lazyz-empty">NO SNAPSHOT LAZY Z</div>
      )}
    </div>
  );
}

function CorrectionPolicyFooter({ policy }) {
  const factorLine = policy?.factorLine || {};
  const hasValue = (value) => value != null && value !== '' && value !== '—';
  const factorComplete = [factorLine.rk, factorLine.tk, factorLine.dk].every(hasValue);
  const factorsActive = policy?.selectedLine === 'factors' && factorComplete;
  return (
    <div className="hub-correction-policy-footer">
      <div className={`hub-correction-policy-line ${factorsActive ? 'hub-correction-line-active' : ''}`}>
        <span>RK <strong>{fmtCorrectionTotal(factorLine.rk)}</strong></span>
        <span>TK <strong>{fmtCorrectionTotal(factorLine.tk)}</strong></span>
        <span>DK <strong>{fmtCorrectionTotal(factorLine.dk)}</strong></span>
      </div>
    </div>
  );
}

function CorrectionLineSelector({ policy, disabled, onSelect, footerAction = null }) {
  const factorLine = policy?.factorLine || {};
  const selectedLine = policy?.selectedLine || 'none';
  const rows = [
    {
      id: 'factors',
      label: 'RK/TK/DK',
      values: [
        ['RK', factorLine.rk],
        ['TK', factorLine.tk],
        ['DK', factorLine.dk],
      ],
    },
  ];

  return (
    <div className={`hub-correction-line-selector ${disabled ? 'is-disabled' : ''}`}>
      {rows.map((row) => {
        const checked = selectedLine === row.id;
        return (
          <button
            key={row.id}
            type="button"
            className={`hub-correction-line-choice ${checked ? 'is-active' : ''}`}
            onClick={() => !disabled && onSelect?.(row.id)}
            disabled={disabled}
            aria-pressed={checked}
          >
            <span className="hub-correction-check" aria-hidden="true">{checked ? '✓' : ''}</span>
            <span className="hub-correction-choice-label">{row.label}</span>
            <span className="hub-correction-choice-values">
              {row.values.map(([label, value]) => (
                <span key={label}>{label} <strong>{fmtCorrectionTotal(value)}</strong></span>
              ))}
            </span>
          </button>
        );
      })}
      {footerAction ? (
        <div className="hub-correction-line-action-slot">
          {footerAction}
        </div>
      ) : null}
    </div>
  );
}

function HubManualChartDataPanel({ chartData, processingStateClass = '' }) {
  const cells = [
    {
      label: 'CHART RANGE',
      value: chartData?.chartRange == null ? '—' : `${chartData.chartRange} m`,
    },
    {
      label: 'DIRECTION',
      value: formatHubMils(chartData?.directionMils),
    },
    {
      label: 'DEFLECTION',
      value: formatHubMils(chartData?.deflection),
    },
  ];

  return (
    <HubPanel
      title="CHART DATA"
      icon={Crosshair}
      className={`hub-primary-computation-panel hub-chart-data-panel ${processingStateClass}`}
    >
      <div className="hub-chart-data-readout" aria-label="Manual target chart data readout">
        {cells.map((cell) => (
          <div key={cell.label} className="hub-chart-data-cell">
            <span>{cell.label}</span>
            <strong>{cell.value}</strong>
          </div>
        ))}
      </div>
    </HubPanel>
  );
}

function PrimaryComputation({
  model,
  activeMission,
  linkManagement,
  onFiringUnitChange,
  onOpenCompute,
  onOpenWorksheet,
  onOpenFireOrder,
  onDeleteFireOrder,
  deletingFireOrder,
  specialCorrectionEnabled,
  onSpecialCorrectionToggle,
  specialCorrectionSummary,
  specialCorrectionAppliedSummary,
  specialCorrectionIssuedSummary,
  specialCorrectionWorkflow,
  hasActiveFiringPoint = true,
  processingStateClass = '',
  isPrecisionRegistrationWorkflow = false,
  activeAdjustFireMethod = '',
  onSetupChanged = null,
  showWorksheetButton = true,
  showFiringUnitControl = true,
  showInitialFireDataButton = false,
}) {
  const { controls, values } = model;
  const [registrationWorkflow, setRegistrationWorkflow] = useState('');
  const [savingRegistrationWorkflow, setSavingRegistrationWorkflow] = useState(false);
  const hasFireOrder = Boolean(activeMission?.fireOrder);
  const issuedValues = activeMission?.fireOrder?.computationSnapshot?.values || null;
  const issuedPolicy = activeMission?.fireOrder?.computationSnapshot?.activeCorrectionPolicy || null;
  const displayValues = hasFireOrder && issuedValues ? issuedValues : values;
  const displayPolicy = hasFireOrder && issuedPolicy ? issuedPolicy : model.activeCorrectionPolicy;
  const isMetCorrectionMode = [CORRECTION_MODE_MET_TO_TARGET, CORRECTION_MODE_MET_VE].includes(model.correctionMode);
  const isAdjustFire = isHubAdjustmentMission(activeMission);
  const correctionSelectValue = controls.selectedRegistrationCorrectionId?.startsWith?.('met:')
    ? model.correctionMode
    : controls.selectedRegistrationCorrectionId;
  const correctionSelectClassName = 'is-correction-selected is-panel-glow';
  const correctionLineDisabled = hasFireOrder || !controls.selectedRegistrationCorrectionId || displayPolicy?.selectedLine === 'none';
  const isM17AdjustFirePrimary = Boolean(displayValues.isM17AdjustFirePrimary || activeAdjustFireMethod === ADJUST_FIRE_METHOD_M17);
  const chargeRequired = !hasFireOrder && !controls.selectedTableKey;
  const metCorrectionRequired = !isM17AdjustFirePrimary && isMetCorrectionMode && !model.selectedMetCorrection;
  const issuedSpecialRows = Array.isArray(specialCorrectionIssuedSummary?.rows) ? specialCorrectionIssuedSummary.rows : [];
  const issuedSpecialMissing = Boolean(
    hasFireOrder
    && specialCorrectionEnabled
    && (!specialCorrectionIssuedSummary || specialCorrectionIssuedSummary.missing)
  );
  const effectiveSpecialAppliedSummary = hasFireOrder
    ? (issuedSpecialRows.length ? specialCorrectionIssuedSummary : null)
    : specialCorrectionAppliedSummary;
  const appliedSpecialRows = Array.isArray(effectiveSpecialAppliedSummary?.rows) ? effectiveSpecialAppliedSummary.rows : [];
  const selectedSpecialBatchId = String(
    specialCorrectionWorkflow?.matchingSavedBatchId
    || specialCorrectionWorkflow?.matchingSummary?.batchId
    || specialCorrectionWorkflow?.matchingSummary?.id
    || ''
  );
  const appliedSpecialBatchId = String(
    specialCorrectionWorkflow?.appliedBatchId
    || specialCorrectionWorkflow?.appliedSummary?.batchId
    || specialCorrectionWorkflow?.appliedSummary?.id
    || specialCorrectionAppliedSummary?.batchId
    || specialCorrectionAppliedSummary?.id
    || ''
  );
  const selectedSpecialSourceIsApplied = !specialCorrectionWorkflow?.hasManualCorrectionPolicySelection
    || Boolean(selectedSpecialBatchId && appliedSpecialBatchId && selectedSpecialBatchId === appliedSpecialBatchId);
  const specialCorrectionApplyRequired = Boolean(
    specialCorrectionEnabled
    && !hasFireOrder
    && (!appliedSpecialRows.length || !selectedSpecialSourceIsApplied)
  );
  const primaryAppliedSummary = specialCorrectionApplyRequired ? null : effectiveSpecialAppliedSummary;
  const fireOrderDisabled = chargeRequired || metCorrectionRequired || specialCorrectionApplyRequired;
  const controlsLockedUntilCharge = chargeRequired;
  const computationControlDisabled = hasFireOrder || controlsLockedUntilCharge;
  const initialFireDataDisabled = !hasFireOrder && controlsLockedUntilCharge;
  const fireOrderDisabledTitle = chargeRequired
    ? 'เลือก CHG ก่อนออก Fire Order'
    : metCorrectionRequired
      ? 'คำนวณและบันทึก Met Correction ก่อนออก Fire Order'
      : specialCorrectionApplyRequired
        ? 'Apply Special Correction ก่อนออก Fire Order'
        : undefined;
  const entryRangeUsesCht = isM17AdjustFirePrimary || (hasFireOrder && Boolean(displayValues.recordOfFireUsesChartRangeOnly));
  const entryRangeLabel = entryRangeUsesCht ? 'ENTRY RG: CHT' : hasFireOrder ? 'ENTRY RG: ADJ' : 'ENTRY RG';
  const entryRangeValue = entryRangeUsesCht ? displayValues.expressedChartRange : displayValues.expressedAdjustedRange;
  const fallbackDirectionCorrectionLabel = displayPolicy?.selectedLine === 'totals'
    ? 'DR'
    : displayPolicy?.selectedLine === 'factors'
      ? 'DFT+DK'
      : 'DFT';
  const fallbackDirectionCorrectionValue = displayPolicy?.selectedLine === 'totals'
    ? displayValues.metTotalDfCorr
    : displayPolicy?.selectedLine === 'factors' && displayValues.drift != null
      ? Number((Number(displayValues.drift) + Number(displayValues.registrationDkMils ?? 0)).toFixed(1))
      : displayValues.drift;
  const directionCorrectionInactive = Boolean(displayValues.directionCorrectionInactive || isM17AdjustFirePrimary);
  const directionCorrectionLabel = directionCorrectionInactive ? 'DFT' : displayValues.directionCorrectionLabel || fallbackDirectionCorrectionLabel;
  const directionCorrectionValue = directionCorrectionInactive ? null : displayValues.directionCorrectionToFire ?? fallbackDirectionCorrectionValue;
  const directionCorrectionDisplayValue = directionCorrectionLabel === 'DR'
    ? formatDrCorrectionValue(directionCorrectionValue)
    : directionCorrectionValue;
  const firingDataGlowEnabled = !chargeRequired;
  useEffect(() => {
    if (!isAdjustFire) {
      setRegistrationWorkflow('');
      return;
    }
    setRegistrationWorkflow(normalizeAdjustFireMethod(activeAdjustFireMethod, isPrecisionRegistrationWorkflow));
  }, [activeAdjustFireMethod, activeMission?.id, isAdjustFire, isPrecisionRegistrationWorkflow]);

  async function handleRegistrationWorkflowChange(value) {
    if (hasFireOrder || savingRegistrationWorkflow) return;
    const nextWorkflow = normalizeAdjustFireMethod(value);
    const previousWorkflow = registrationWorkflow;
    const isPrecisionWorkflow = nextWorkflow === ADJUST_FIRE_METHOD_PRECISION;
    setRegistrationWorkflow(nextWorkflow);
    setSavingRegistrationWorkflow(true);
    controls.setIsPrecisionRegistration?.(isPrecisionWorkflow);
    const saved = await model.saveSetup?.({
      isPrecisionRegistration: isPrecisionWorkflow,
      adjustFireMethod: nextWorkflow,
    });
    setSavingRegistrationWorkflow(false);
    if (!saved?.ok) {
      controls.setIsPrecisionRegistration?.(previousWorkflow === ADJUST_FIRE_METHOD_PRECISION);
      setRegistrationWorkflow(previousWorkflow);
      toast.error(saved?.error?.response?.data?.error || 'บันทึกวิธีปรับการยิงไม่สำเร็จ');
      return;
    }
    await onSetupChanged?.();
    toast.success('บันทึกวิธีปรับการยิงแล้ว');
  }

  const linkAction = linkManagement?.action || null;
  const linkHeaderAction = linkAction ? (
    linkAction.kind === 'precision' ? (
      <button
        type="button"
        className="hub-panel-action is-danger"
        onClick={linkAction.onReassign}
        disabled={linkAction.busy}
        title={`Reassign to ${linkAction.activeFiringPointName}`}
      >
        <span>Reassign</span>
      </button>
    ) : (
      <button
        type="button"
        className="hub-panel-action is-danger"
        onClick={linkAction.onUnlink}
        disabled={linkAction.busy}
        title="Unlink active Fire Mission Processing setup"
      >
        <span>Unlink</span>
      </button>
    )
  ) : null;
  const lazyZHeaderAction = isAdjustFire && registrationWorkflow === ADJUST_FIRE_METHOD_PRECISION ? (
    <button
      type="button"
      className="hub-panel-action hub-primary-lazyz-action"
      onClick={() => onOpenCompute?.({ initialFocus: 'precision-registration' })}
      title="Open Precision Registration Lazy Z"
    >
      <span>Lazy Z</span>
    </button>
  ) : null;
  const primaryHeaderActions = lazyZHeaderAction || linkHeaderAction ? (
    <>
      {lazyZHeaderAction}
      {linkHeaderAction}
    </>
  ) : null;
  const precisionRegistrationHeaderControl = isAdjustFire ? (
    <div className="hub-primary-registration-header-control">
      <label className="hub-primary-registration-type-field" aria-label="เลือกวิธีปรับการยิง">
        <select
          value={registrationWorkflow || ''}
          onChange={(event) => handleRegistrationWorkflowChange(event.target.value)}
          disabled={savingRegistrationWorkflow || hasFireOrder}
        >
          <option value="" disabled>เลือกวิธีปรับการยิง</option>
          <option value={ADJUST_FIRE_METHOD_PRECISION}>Precision Registration</option>
          <option value={ADJUST_FIRE_METHOD_M17}>M17 Adjust Fire</option>
          <option value={ADJUST_FIRE_METHOD_TPQ36}>AN/TPQ-36</option>
          <option value={ADJUST_FIRE_METHOD_NONE}>-</option>
        </select>
      </label>
    </div>
  ) : null;

  if (!hasActiveFiringPoint) {
    return (
      <HubPanel title="FIRE MISSION PROCESSING" icon={Crosshair} actionLabel="DETAIL" onAction={onOpenCompute} actionDisabled>
        <div className="hub-processing-gate">
          <strong>SELECT FIRING POINT</strong>
          <span>กด ACTIVE ที่ `FIRING POINT` ก่อนเริ่ม Safety และ Computation</span>
        </div>
      </HubPanel>
    );
  }

  if (!activeMission?.id) {
    return (
      <HubPanel
        title="PRIMARY COMPUTATION"
        icon={Crosshair}
        className={`hub-primary-computation-panel ${processingStateClass}`}
      >
        <div className="hub-processing-gate hub-primary-target-gate">
          <strong>SELECT TARGET FOR FIRE MISSION PROCESSING</strong>
        </div>
      </HubPanel>
    );
  }

  return (
    <HubPanel
      title="PRIMARY COMPUTATION"
      icon={Crosshair}
      className={`hub-primary-computation-panel ${processingStateClass}`}
      headerAddon={precisionRegistrationHeaderControl}
      headerActions={primaryHeaderActions}
    >
      <div className="hub-primary-compute">
        <div className="hub-compute-line hub-compute-controls">
          {showFiringUnitControl && (
            <HubComputeSelect label="Firing Unit" value={controls.selectedFiringUnitId} onChange={onFiringUnitChange || controls.setSelectedFiringUnitId} disabled={hasFireOrder}>
              <option value="">—</option>
              {controls.firingUnits.map((unit) => (
                <option key={unit.id} value={unit.id}>{formatFiringUnitName(unit, unit.id)}</option>
              ))}
            </HubComputeSelect>
          )}
          <HubChargeSelect
            value={controls.selectedTableKey}
            onChange={controls.setSelectedTableKey}
            options={controls.tableChoices}
            disabled={hasFireOrder}
            chartRange={displayValues.expressedChartRange}
            className={chargeRequired ? 'is-charge-required' : ''}
          />
          <HubComputeSelect label="Angle" value={controls.selectedCurve} onChange={controls.setSelectedCurve} disabled={computationControlDisabled}>
            {controls.curvesAvailable.map((curve) => (
              <option key={curve} value={curve}>{curve === '1' ? 'มุมยิงใหญ่' : 'มุมยิงเล็ก'}</option>
            ))}
          </HubComputeSelect>
          <HubComputeSelect label="Shell" value={controls.selectedShell} onChange={controls.setSelectedShell} disabled={computationControlDisabled}>
            {controls.projectiles.map((item) => (
              <option key={item} value={item}>{formatProjectileLabel(item, { field: 'thai', includeEnglish: true })}</option>
            ))}
          </HubComputeSelect>
          <HubComputeSelect label="Fuze" value={controls.selectedFuze} onChange={controls.setSelectedFuze} disabled={computationControlDisabled}>
            {controls.fuzeTypes.map((item) => <option key={item} value={item}>{formatFuzeLabel(item)}</option>)}
          </HubComputeSelect>
          <HubSpecialToggle
            enabled={specialCorrectionEnabled}
            onChange={onSpecialCorrectionToggle}
            disabled={computationControlDisabled}
          />
        </div>

        <div className="hub-compute-line hub-compute-correction">
          {specialCorrectionEnabled ? (
            <PrimarySpecialGunStrip
              workflow={specialCorrectionWorkflow}
              summary={specialCorrectionSummary}
              appliedSummary={primaryAppliedSummary}
              issuedMissing={issuedSpecialMissing}
            />
          ) : (
            <>
              <HubComputeSelect
                label="Correction"
                value={correctionSelectValue}
                onChange={controls.setSelectedRegistrationCorrectionId}
                disabled={computationControlDisabled}
                className={chargeRequired ? '' : correctionSelectClassName}
              >
                <option value="">ไม่ใช้ตัวแก้</option>
                <CorrectionOptionGroups controls={controls} />
              </HubComputeSelect>
              <CorrectionLineSelector
                policy={displayPolicy}
                disabled={correctionLineDisabled || controlsLockedUntilCharge}
                onSelect={controls.setCorrectionLineOverride}
                footerAction={!showInitialFireDataButton ? (
                  <button
                    type="button"
                    className="hub-primary-action-btn hub-primary-initial-fire-data-btn"
                    onClick={onOpenCompute}
                    disabled={initialFireDataDisabled}
                    title={hasFireOrder ? 'Open issued Initial Fire Data' : 'Open Initial Fire Data'}
                  >
                    <Maximize2 size={12} strokeWidth={2} />
                    <span>INITIAL FIRE DATA</span>
                  </button>
                ) : null}
              />
            </>
          )}
        </div>

        <div className="hub-compute-line hub-compute-chips">
          <HubChip label="CHT RANGE" value={displayValues.expressedChartRange == null ? '—' : `${displayValues.expressedChartRange} m`} glow={chargeRequired} />
          <HubChip label={entryRangeLabel} value={entryRangeValue == null ? '—' : `${entryRangeValue} m`} tone={entryRangeUsesCht ? 'text-fdc-amber' : ''} glow={firingDataGlowEnabled} />
          <HubChip label="TI" value={displayValues.adjustedFuzeSetting == null ? '—' : displayValues.adjustedFuzeSetting} tone={displayValues.usesTimeFuze ? 'text-fdc-amber' : ''} glow={firingDataGlowEnabled && displayValues.usesTimeFuze} />
          <HubChip label="CHT DF" value={displayValues.chartDeflection} />
          <HubChip label={directionCorrectionLabel} value={directionCorrectionDisplayValue} glow={firingDataGlowEnabled} inactive={directionCorrectionInactive} />
          <HubChip label="DEFL ที่ใช้ยิง" value={displayValues.deflectionToFire} glow={firingDataGlowEnabled} />
          <HubChip label="QE" value={displayValues.qe} tone="text-fdc-lime" glow={firingDataGlowEnabled} />
        </div>

        <div className="hub-primary-compute-footer">
          {showInitialFireDataButton && (
            <button
              type="button"
              className="hub-primary-action-btn hub-primary-initial-fire-data-btn"
              onClick={onOpenCompute}
              disabled={initialFireDataDisabled}
              title={hasFireOrder ? 'Open issued Initial Fire Data' : 'Open Initial Fire Data'}
            >
              <Maximize2 size={12} strokeWidth={2} />
              <span>Initial Data</span>
            </button>
          )}
          {showWorksheetButton && (
            <button type="button" className="hub-primary-action-btn hub-primary-action-sheet" onClick={onOpenWorksheet} disabled={!hasFireOrder}>
              <FileText size={13} strokeWidth={2.1} />
              <span>Firing Sheet</span>
            </button>
          )}
          <button
            type="button"
            className={`hub-primary-action-btn ${hasFireOrder ? 'hub-primary-action-danger' : 'hub-primary-action-fo'}`}
            onClick={hasFireOrder ? onDeleteFireOrder : () => onOpenFireOrder?.(model.issueSnapshot)}
            disabled={hasFireOrder ? deletingFireOrder : fireOrderDisabled}
            title={hasFireOrder ? undefined : fireOrderDisabledTitle}
          >
            {hasFireOrder ? <Trash2 size={13} strokeWidth={2.1} /> : <Send size={13} strokeWidth={2.1} />}
            <span>{hasFireOrder ? (deletingFireOrder ? 'กำลังลบ...' : 'Cancel') : 'Fire Order'}</span>
          </button>
        </div>
      </div>
    </HubPanel>
  );
}

function CorrectionSelector({ controls, correctionMode = 'none' }) {
  const value = controls.selectedRegistrationCorrectionId?.startsWith?.('met:')
    ? correctionMode
    : controls.selectedRegistrationCorrectionId;
  return (
    <select
      className="hub-correction-selector"
      value={value ?? ''}
      onChange={(event) => controls.setSelectedRegistrationCorrectionId(event.target.value)}
    >
      <option value="">ไม่ใช้ตัวแก้</option>
      <CorrectionOptionGroups controls={controls} />
    </select>
  );
}

function formatPrimaryMetMessageLabel(msg) {
  if (!msg) return '—';
  return formatDtgStamp(msg.validAt) || msg.metData?.dtg || `ID ${String(msg.id || '').slice(0, 8)}`;
}

function getMetMessageComment(msg) {
  return String(firstPresent(msg?.metData?.comment, msg?.comment, '')).trim();
}

function getRecordTotals(record) {
  const meta = record?.computeMeta || {};
  return record?.totalCorrections || record?.metVeTotals || meta.totalCorrections || meta.metVeTotals || {};
}

function getRecordFactorCorrections(record) {
  const meta = record?.computeMeta || {};
  const totals = getRecordTotals(record);
  const lazyZ = record?.lazyZSnapshot?.diagramData?.lazyZ
    || meta.lazyZSnapshot?.diagramData?.lazyZ
    || totals?.lazyZSnapshot?.diagramData?.lazyZ
    || null;
  const exportedFactors = totals?.factors || {};
  return {
    rk: firstPresent(exportedFactors.rk, totals?.rk?.display, lazyZ?.rangeKLabel) ?? '—',
    tk: firstPresent(exportedFactors.tk, totals?.tk?.display, lazyZ?.timeKLabel) ?? '—',
    dk: firstPresent(exportedFactors.dk, totals?.dk?.display, lazyZ?.gftDeflectionLabel) ?? '—',
  };
}

function getRecordPosCorrections(record) {
  const meta = record?.computeMeta || {};
  const posDisplay = meta.posConstantsDisplay || {};
  const concurrent = record?.concurrentMetValues
    || meta.concurrentMetValues
    || meta.sourceConcurrent?.concurrentMetValues
    || {};
  return {
    posDfCorr: posDisplay.posDfCorr || concurrent.posDfCorr || null,
    posVe: posDisplay.posVe || concurrent.posVe || null,
    posFuzeCorr: posDisplay.posFuzeCorr || concurrent.posFuzeCorr || null,
  };
}

function getRecordComment(record) {
  return String(firstPresent(record?.computeMeta?.comment, record?.comment, '')).trim();
}

function splitCorrectionDisplay(value) {
  const text = fmtCorrectionTotal(value);
  if (!text || text === '—') return { prefix: '', number: '—' };
  const match = String(text).trim().match(/^(.*?)([+-]?\d+(?:\.\d+)?)$/);
  if (!match) return { prefix: String(text).trim(), number: '' };
  return {
    prefix: match[1].trim(),
    number: match[2],
  };
}

function formatPosCorrOptionLabel(record, index = null) {
  const pos = getRecordPosCorrections(record);
  const concLabel = Number.isFinite(Number(index)) ? `CONC#${index}` : 'CONC#—';
  const parts = [
    concLabel,
    `DF ${fmtCorrectionTotal(pos.posDfCorr)}`,
    `VE ${fmtCorrectionTotal(pos.posVe)}`,
    `FZ ${fmtCorrectionTotal(pos.posFuzeCorr)}`,
  ];
  return parts.join(' | ');
}

function PosCorrToken({ label, prefix = '', number = '—', tone = '' }) {
  return (
    <span className="hub-pos-corr-token">
      <span className="hub-pos-corr-label">{label}</span>
      {prefix ? <span className="hub-pos-corr-prefix"> {prefix}</span> : null}
      <span className={`hub-pos-corr-number ${tone}`.trim()}> {number || '—'}</span>
    </span>
  );
}

function renderPosCorrOptionContent(record, index = null) {
  const pos = getRecordPosCorrections(record);
  const df = splitCorrectionDisplay(pos.posDfCorr);
  const ve = splitCorrectionDisplay(pos.posVe);
  const fz = splitCorrectionDisplay(pos.posFuzeCorr);
  const concLabel = Number.isFinite(Number(index)) ? `CONC#${index}` : 'CONC#—';
  return (
    <span className="hub-pos-corr-detail">
      <span className="hub-pos-corr-conc">{concLabel}</span>
      <span className="hub-pos-corr-sep">|</span>
      <PosCorrToken label="DF" prefix={df.prefix} number={df.number} tone="is-df" />
      <span className="hub-pos-corr-sep">|</span>
      <PosCorrToken label="VE" prefix={ve.prefix} number={ve.number} tone="is-ve" />
      <span className="hub-pos-corr-sep">|</span>
      <PosCorrToken label="FZ" prefix={fz.prefix} number={fz.number} tone="is-fz" />
    </span>
  );
}

function MetCorrectionRows({ record, showPos = false }) {
  const factors = getRecordFactorCorrections(record);
  const pos = getRecordPosCorrections(record);
  return (
    <div className="hub-primary-met-result hub-met-correction-report">
      {showPos && (
        <div className="hub-met-correction-line">
          <div className="hub-met-correction-line-title">POS CORR</div>
          <div className="hub-correction-values">
            <HubMetric label="POS DF" value={fmtCorrectionTotal(pos.posDfCorr)} tone="text-cyan-300" />
            <HubMetric label="POS VE" value={fmtCorrectionTotal(pos.posVe)} tone="text-fdc-lime" />
            <HubMetric label="POS FZ" value={fmtCorrectionTotal(pos.posFuzeCorr)} tone="text-fdc-amber" />
          </div>
        </div>
      )}
      <div className="hub-met-correction-line">
        <div className="hub-met-correction-line-title">RK / TK / DK</div>
        <div className="hub-correction-values">
          <HubMetric label="RK" value={fmtCorrectionTotal(factors.rk)} tone="text-fdc-lime" />
          <HubMetric label="TK" value={fmtCorrectionTotal(factors.tk)} tone="text-cyan-300" />
          <HubMetric label="DK" value={fmtCorrectionTotal(factors.dk)} tone="text-fdc-amber" />
        </div>
      </div>
    </div>
  );
}

function MetCorrectionSnapshotReport({ record, diagramData, diagramSvg, showPos = false }) {
  return (
    <div className="hub-met-correction-snapshot-report">
      <SnapshotLazyZ diagramData={diagramData} diagramSvg={diagramSvg} />
      <MetCorrectionRows record={record} showPos={showPos} />
    </div>
  );
}

function HiddenMetSheetReporter({ job, onConcurrentValues, onTotalCorrections }) {
  if (!job?.result || !job?.meta) return null;
  return (
    <div className="hub-hidden-met-sheet" aria-hidden="true">
      <DA4200Sheet
        computeResult={job.result}
        regCorr={job.meta.regCorr}
        metData={job.meta.metData}
        mode={job.meta.mode}
        avgMvv={job.meta.avgMvv}
        targetAlt={job.meta.targetAlt}
        gunAlt={job.meta.gunAlt}
        computeMeta={job.meta}
        onConcurrentValuesChange={onConcurrentValues}
        onTotalCorrectionsChange={onTotalCorrections}
      />
    </div>
  );
}

function PrimaryMetComputePanel({
  mode,
  model,
  scenario,
  missions,
  activeMission,
  onMetRecordsChanged,
  onMetRecordSaved,
}) {
  const [metMessages, setMetMessages] = useState([]);
  const [loadingMet, setLoadingMet] = useState(false);
  const [selectedPosCorrId, setSelectedPosCorrId] = useState('');
  const [subsMetMsgId, setSubsMetMsgId] = useState('');
  const [metVeMsgId, setMetVeMsgId] = useState('');
  const [computing, setComputing] = useState(false);
  const [sheetJob, setSheetJob] = useState(null);
  const [reportedTotals, setReportedTotals] = useState(null);
  const processedJobIdRef = useRef(null);

  const firingUnits = scenario?.firingUnits || [];
  const posCorrOptions = model?.controls?.correctionOptions?.posCorr || [];
  const selectedPosCorr = posCorrOptions.find((item) => item.id === selectedPosCorrId) || null;
  const selectedBattery = model?.firingUnit || firingUnits.find((unit) => unit.id === model?.controls?.selectedFiringUnitId) || null;
  const activeGaugeMission = activeMission || missions?.find((mission) => mission.id === model?.issueSnapshot?.missionId) || null;
  const selectedTable = model?.selectedTable || null;
  const effectiveGaugeChtRg = firstPresent(model?.values?.chartRange, getMissionChtRg(activeGaugeMission, firingUnits));
  const activeGaugeFiringPointId = model?.activeFiringPoint?.id || model?.issueSnapshot?.controls?.firingPointId || null;
  const isMetToTarget = mode === CORRECTION_MODE_MET_TO_TARGET;

  useEffect(() => {
    let cancelled = false;
    async function loadMetMessages() {
      if (!scenario?.id) return;
      setLoadingMet(true);
      try {
        const { data } = await api.get(`/scenarios/${scenario.id}/met`);
        if (!cancelled) setMetMessages(Array.isArray(data) ? data : []);
      } catch {
        if (!cancelled) setMetMessages([]);
      } finally {
        if (!cancelled) setLoadingMet(false);
      }
    }
    loadMetMessages();
    return () => { cancelled = true; };
  }, [scenario?.id]);

  useEffect(() => {
    if (!isMetToTarget) return;
    if (selectedPosCorrId && !posCorrOptions.some((record) => String(record.id) === String(selectedPosCorrId))) {
      setSelectedPosCorrId('');
      return;
    }
    if (!selectedPosCorrId && posCorrOptions[0]?.id) {
      setSelectedPosCorrId(posCorrOptions[0].id);
    }
  }, [isMetToTarget, posCorrOptions, selectedPosCorrId]);

  const metMessageById = useMemo(
    () => new Map(metMessages.map((item) => [item.id, item])),
    [metMessages],
  );

  async function saveMetRecord(record) {
    if (!scenario?.id || !record) return null;
    const cleanupOwner = {
      workflow: 'primary',
      missionId: activeMission?.id || activeGaugeMission?.id || null,
      firingPointId: model?.activeFiringPoint?.id || model?.issueSnapshot?.controls?.firingPointId || null,
    };
    const payload = buildMetRecordPayload({
      ...record,
      computeMeta: {
        ...(record.computeMeta || {}),
        cleanupOwner,
      },
    });
    const { data } = await api.post(`/scenarios/${scenario.id}/met-records`, payload);
    return data;
  }

  async function handleMetToTargetCompute() {
    const subsMetMsg = metMessageById.get(subsMetMsgId);
    if (!selectedPosCorr) {
      toast.error('เลือก POS CORR ก่อน');
      return;
    }
    if (!subsMetMsg) {
      toast.error('เลือก Met Message ก่อน');
      return;
    }
    if (!activeGaugeMission) {
      toast.error('ไม่พบ CFF สำหรับ Gauge Point');
      return;
    }
    if (!activeGaugeFiringPointId) {
      toast.error('เลือก FP ก่อน');
      return;
    }
    setComputing(true);
    setReportedTotals(null);
    processedJobIdRef.current = null;
    try {
      const { result, meta } = await computeMetCorrection({
        mode: 'subsequent',
        scenario,
        missions,
        firingUnits,
        metMsg: subsMetMsg,
        selectedBattery,
        selectedGaugeMission: activeGaugeMission,
        selectedGaugeFiringPointId: activeGaugeFiringPointId,
        selectedConcurrentRecord: selectedPosCorr,
        effectiveGaugeChtRg,
        propellantTempF: 70,
      });
      setSheetJob({
        id: crypto.randomUUID(),
        stage: 'subsequent',
        result,
        meta,
        selectedConcurrentRecord: selectedPosCorr,
      });
    } catch (err) {
      setComputing(false);
      toast.error(err.response?.data?.error || err.message || 'คำนวณ Met To Target ไม่ได้');
    }
  }

  async function handleMetVeCompute() {
    const metMsg = metMessageById.get(metVeMsgId);
    if (!metMsg) {
      toast.error('เลือก MET message ก่อน');
      return;
    }
    if (!activeGaugeMission) {
      toast.error('ไม่พบ CFF สำหรับ Gauge Point');
      return;
    }
    setComputing(true);
    setReportedTotals(null);
    processedJobIdRef.current = null;
    try {
      const { result, meta } = await computeMetCorrection({
        mode: 'metVE',
        scenario,
        missions,
        firingUnits,
        metMsg,
        selectedBattery,
        selectedGaugeMission: activeGaugeMission,
        selectedGaugeFiringPointId: activeGaugeFiringPointId,
        effectiveGaugeChtRg,
        metVeCharge: selectedTable?.charge,
        propellantTempF: 70,
      });
      setSheetJob({
        id: crypto.randomUUID(),
        stage: 'metVE',
        result,
        meta,
      });
    } catch (err) {
      setComputing(false);
      toast.error(err.response?.data?.error || err.message || 'คำนวณ Met + VE ไม่ได้');
    }
  }

  useEffect(() => {
    if (!sheetJob || processedJobIdRef.current === sheetJob.id) return;

    async function processTotals() {
      if (!reportedTotals) return;
      processedJobIdRef.current = sheetJob.id;
      try {
        const record = buildMetCorrectionRecord({
          result: sheetJob.result,
          meta: sheetJob.meta,
          metMessages,
          firingUnits,
          selectedBattery,
          selectedGaugeMission: activeGaugeMission,
          totalCorrections: reportedTotals,
        });
        const savedRecord = await saveMetRecord(record);
        const finalCorrectionMode = sheetJob.stage === 'metVE' ? CORRECTION_MODE_MET_VE : CORRECTION_MODE_MET_TO_TARGET;
        model?.controls?.setSelectedRegistrationCorrectionId?.(finalCorrectionMode);
        onMetRecordSaved?.(savedRecord || record);
        await onMetRecordsChanged?.();
        model?.controls?.setSelectedRegistrationCorrectionId?.(finalCorrectionMode);
        setSheetJob(null);
        setComputing(false);
        toast.success(sheetJob.stage === 'metVE' ? 'บันทึก Met + VE แล้ว' : 'บันทึก Met To Target แล้ว');
      } catch (err) {
        setComputing(false);
        setSheetJob(null);
        toast.error(err.response?.data?.error || err.message || 'บันทึก Met Correction ไม่ได้');
      }
    }

    if (sheetJob.stage === 'subsequent' || sheetJob.stage === 'metVE') {
      processTotals();
    }
  }, [
    activeGaugeMission,
    firingUnits,
    metMessages,
    onMetRecordsChanged,
    reportedTotals,
    selectedBattery,
    sheetJob,
  ]);

  return (
    <div className="hub-primary-met-workflow">
      {isMetToTarget ? (
        <>
          <HubCommentSelect
            label="POS CORR"
            value={selectedPosCorrId}
            onChange={setSelectedPosCorrId}
            disabled={computing || posCorrOptions.length === 0}
            placeholder="— POS CORR —"
            options={posCorrOptions.map((item, index) => ({
              value: item.id,
              label: formatPosCorrOptionLabel(item, index + 1),
              content: renderPosCorrOptionContent(item, index + 1),
              comment: getRecordComment(item),
            }))}
          />
          <HubCommentSelect
            label="Met Message"
            value={subsMetMsgId}
            onChange={setSubsMetMsgId}
            disabled={computing || loadingMet}
            placeholder="— Met message —"
            options={metMessages.map((item) => ({
              value: item.id,
              label: formatPrimaryMetMessageLabel(item),
              comment: getMetMessageComment(item),
            }))}
          />
          <button type="button" className="hub-primary-action-btn hub-primary-met-compute-btn" onClick={handleMetToTargetCompute} disabled={computing}>
            <Crosshair size={13} strokeWidth={2.1} />
            <span>{computing ? 'Computing...' : 'Compute'}</span>
          </button>
        </>
      ) : (
        <>
          <HubCommentSelect
            label="MET message"
            value={metVeMsgId}
            onChange={setMetVeMsgId}
            disabled={computing || loadingMet}
            placeholder="— Met message —"
            options={metMessages.map((item) => ({
              value: item.id,
              label: formatPrimaryMetMessageLabel(item),
              comment: getMetMessageComment(item),
            }))}
          />
          <button type="button" className="hub-primary-action-btn hub-primary-met-compute-btn" onClick={handleMetVeCompute} disabled={computing}>
            <Crosshair size={13} strokeWidth={2.1} />
            <span>{computing ? 'Computing...' : 'Compute'}</span>
          </button>
        </>
      )}
      <HiddenMetSheetReporter
        job={sheetJob}
        onTotalCorrections={(values) => (sheetJob?.stage === 'subsequent' || sheetJob?.stage === 'metVE') && setReportedTotals(values)}
      />
    </div>
  );
}

function stripSafetyTransient(config) {
  const {
    traverseLimits,
    aolModeByPoint,
    manualAolByPoint,
    ...rest
  } = config || {};
  return rest;
}

function normalizeHubSafetyMils(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return null;
  return ((Math.round(numeric) % 6400) + 6400) % 6400;
}

function resolveHubSafetyGtl(config, gun, corners, firingPointId) {
  if (gun?.easting == null || gun?.northing == null) return null;
  const resolution = resolveSafetyPointAol({ ...gun, id: firingPointId || gun?.firingPointId || gun?.id }, corners, config);
  return resolution.activeAol;
}

function isCurrentHubSafetyDiagram(config, gun, gunId, firingPointId) {
  const diagram = config?.diagram;
  if (diagram?.layout !== 'connected-strip-v1' || !Array.isArray(diagram.polygons) || diagram.polygons.length === 0) {
    return false;
  }
  if (gun?.easting == null || gun?.northing == null) return false;
  const expectedGtl = resolveHubSafetyGtl(config, gun, config?.corners || [], firingPointId);
  if (expectedGtl == null) return false;
  if (normalizeHubSafetyMils(diagram.gtlAzMils) !== expectedGtl) return false;
  const storedGunId = config?.gunId || '';
  const storedPointId = config?.firingPointId || '';
  return String(storedGunId) === String(gunId || '')
    && String(storedPointId) === String(firingPointId || '');
}

function ChartPreview({
  scenario,
  activeMissionId,
  selectedGunId,
  selectedFiringPointId,
  primaryCharge,
  primaryRangeKContext = null,
  fpIndexById,
  cffIndexByMissionId,
  highlightedFiringPointId,
  highlightedMissionId,
  linkedHighlightedFiringPointIds = [],
  linkedHighlightedMissionIds = [],
  onOpenChart,
  onDeleteMission,
  onEditMission,
  selectedPreviewEntityRequest = null,
  onSelectedPreviewEntityHandled = null,
  onSelectedPreviewEntityChange = null,
  previewModeSwitch = null,
  headerActions = null,
  tpq36Projection = null,
  tpq36Loading = false,
  tpq36Error = '',
}) {
  const runtime = useMemo(
    () => getSafetyTRuntime({
      scenario,
      selectedGunId,
      selectedFiringPointId,
      primaryCharge,
      primaryRangeKContext,
      fallbackToFirst: Boolean(selectedFiringPointId),
    }),
    [primaryCharge, primaryRangeKContext, scenario, selectedFiringPointId, selectedGunId]
  );
  const safetyPreviewViewportKey = useMemo(() => JSON.stringify({
    scenarioId: scenario?.id || '',
	    points: [
      ...(scenario?.firingUnits || []).map((unit) => [
        'fu',
        String(unit.id || ''),
        Math.round(Number(unit.easting) || 0),
        Math.round(Number(unit.northing) || 0),
      ]),
      ...(scenario?.firingPoints || []).map((point) => [
        'fp',
        String(point.id || ''),
        Math.round(Number(point.easting) || 0),
        Math.round(Number(point.northing) || 0),
      ]),
      ...(scenario?.observers || []).map((observer) => [
        'ob',
        String(observer.id || ''),
        Math.round(Number(observer.easting) || 0),
        Math.round(Number(observer.northing) || 0),
      ]),
	      ...(scenario?.positions || []).map((position) => [
	        'pos',
	        String(position.id || ''),
	        Math.round(Number(position.easting) || 0),
	        Math.round(Number(position.northing) || 0),
	        position.visible === false ? 0 : 1,
	      ]),
    ],
    corners: (runtime.corners || []).map((corner) => [
      Math.round(Number(corner.easting) || 0),
      Math.round(Number(corner.northing) || 0),
    ]),
  }), [
    runtime.corners,
    scenario?.firingPoints,
    scenario?.firingUnits,
    scenario?.id,
    scenario?.observers,
    scenario?.positions,
  ]);
  return (
    <HubPanel
      title="FIRING CHART PREVIEW"
      icon={BarChart3}
      onAction={onOpenChart}
      actionLabel="Full Screen"
      className="hub-chart-panel"
      headerAddon={previewModeSwitch}
      headerActions={headerActions}
    >
      <div className="hub-chart-preview hub-chart-preview-safety">
        {tpq36Loading && (
          <div className="hub-chart-preview-status">AN/TPQ-36</div>
        )}
        {tpq36Error && (
          <div className="hub-chart-preview-warning">{tpq36Error}</div>
        )}
        {!scenario ? (
          <div className="hub-chart-empty">NO CHART DATA</div>
        ) : (
          <FiringChart
            safetyMode
            safetyPreviewMode
            safetyPreviewOverlayOpacity={1}
            safetyPreviewShowCorridor={false}
            safetyPreviewAreaVariant="light-green"
            safetyPreviewLockViewport
            safetyPreviewViewportKey={safetyPreviewViewportKey}
            safetyPreviewInteractiveTools
            safetyPreviewLabelScale={0.7}
            safetyCorners={runtime.corners}
            safetyDiagram={runtime.diagram}
            safetyPreviewFpIndexById={fpIndexById}
            safetyPreviewCffIndexByMissionId={cffIndexByMissionId}
            activeFiringPointId={selectedFiringPointId}
            safetyPreviewHighlightedFiringPointId={linkedHighlightedFiringPointIds.length ? linkedHighlightedFiringPointIds : highlightedFiringPointId}
            safetyPreviewHighlightedMissionId={highlightedMissionId}
            safetyPreviewStaticHighlightedMissionId={linkedHighlightedMissionIds}
	            safetyPreviewActiveMissionId={activeMissionId}
            tpq36BurstOverlay={tpq36Projection}
	            selectedPreviewEntityRequest={selectedPreviewEntityRequest}
	            onSelectedPreviewEntityHandled={onSelectedPreviewEntityHandled}
	            onSelectedPreviewEntityChange={onSelectedPreviewEntityChange}
	            onDeleteMission={onDeleteMission}
	            onEditMission={onEditMission}
	          />
        )}
      </div>
    </HubPanel>
  );
}

function HubSpecialM17Preview({ summary, workflow = {}, onWorkflowChange = {}, plotMode, setPlotMode }) {
  const effectiveMode = workflow.specialMode || summary?.mode || 'converge';
  const isLinear = effectiveMode === 'linear';
  const isSpecialSheaf = effectiveMode === 'specialSheaf';
  const isTargetMode = isLinear || isSpecialSheaf;
  const projection = workflow.m17Projection || null;
  const hasLiveProjection = Boolean(projection?.guns?.length);
  const hasBatch = Boolean(summary?.rows?.length);
  const guns = useMemo(() => {
    if (hasLiveProjection) return projection.guns || [];
    if (!hasBatch) return [];
    return summary.rows.map((row) => {
      const frame = plotMode === 'gtl' ? row.currentFrame : row.gunPosition;
      return {
        gun: row.gun,
        label: row.gun,
        isPrimaryGun: row.isPrimaryGun,
        rangeOffset: Number(frame?.range) || 0,
        lateralOffset: Number(frame?.lateral) || 0,
      };
    });
  }, [hasBatch, hasLiveProjection, plotMode, projection, summary]);
  const aimpoints = useMemo(() => {
    if (hasLiveProjection) return projection.aimpoints || [];
    if (!hasBatch || plotMode !== 'gtl') return [];
    if (!isLinear) {
      return summary.rows.map((row) => ({
        gun: row.gun,
        label: row.gun,
        along: 0,
        right: 0,
        visible: false,
      }));
    }
    return summary.rows
      .filter((row) => row.aimpointFrame)
      .map((row) => ({
        gun: row.gun,
        label: row.gun,
        along: Number(row.aimpointFrame?.range) || 0,
        right: Number(row.aimpointFrame?.lateral) || 0,
        radius: 0,
      }));
  }, [hasBatch, hasLiveProjection, isLinear, plotMode, projection, summary]);
  const linearInputs = workflow.linearInputs || {};
  const boardReady = hasLiveProjection || hasBatch;
  const updatePlotMode = (mode) => {
    setPlotMode(mode);
    onWorkflowChange.setPlotMode?.(mode);
  };
  const updateLinearInput = (field) => (event) => onWorkflowChange.setLinearInput?.(field, event.target.value);

  const modeToggle = (
    <div className="hub-special-mode-toggle">
      <button
        type="button"
        className={!isTargetMode ? 'is-active-converged' : ''}
        onClick={() => onWorkflowChange.setSpecialMode?.('converge')}
      >
        Converged
      </button>
      <button
        type="button"
        className={effectiveMode === 'linear' ? 'is-active-linear' : ''}
        onClick={() => onWorkflowChange.setSpecialMode?.('linear')}
      >
        Linear Target
      </button>
      <button
        type="button"
        className={isSpecialSheaf ? 'is-active-linear' : ''}
        onClick={() => onWorkflowChange.setSpecialMode?.('specialSheaf')}
      >
        Special Sheaf
      </button>
    </div>
  );

  return (
    <HubPanel title="M17 PLOTTING BOARD" icon={BarChart3} className="hub-chart-panel" headerAddon={modeToggle}>
      <div className={`hub-special-m17-center ${isTargetMode ? 'has-linear-inputs' : ''}`}>
        {isTargetMode && (
          <div className="hub-special-linear-inputs">
            <label>
              <span>Target Attitude</span>
              <input
                type="text"
                inputMode="numeric"
                value={linearInputs.targetAttitude ?? ''}
                placeholder={linearInputs.effectiveTargetAttitude == null ? 'mils' : String(linearInputs.effectiveTargetAttitude)}
                onChange={updateLinearInput('targetAttitude')}
              />
            </label>
            {isLinear && (
              <label>
                <span>Target Length (m)</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={linearInputs.targetLength ?? ''}
                  onChange={updateLinearInput('targetLength')}
                />
              </label>
            )}
            <label>
              <span>Lethal Radius (m)</span>
              <input
                type="text"
                inputMode="decimal"
                value={linearInputs.lethalRadius ?? ''}
                onChange={updateLinearInput('lethalRadius')}
              />
            </label>
          </div>
        )}
        {boardReady ? (
          <div className="hub-special-m17 hub-special-m17-large">
            <M17Board
              guns={guns}
              targetAlong={hasLiveProjection ? projection.targetAlong : (plotMode === 'gtl' ? 0 : null)}
              targetRight={hasLiveProjection ? projection.targetRight : (plotMode === 'gtl' ? 0 : null)}
              indexMils={hasLiveProjection ? projection.indexMils : undefined}
              indexLabel={hasLiveProjection ? projection.indexLabel : (plotMode === 'gtl' ? 'GTL DIR' : 'AOL')}
              hotPlot={hasLiveProjection ? projection.hotPlot : plotMode === 'gtl'}
              aimpoints={aimpoints}
              bursts={hasLiveProjection ? projection.bursts : []}
              editableBurstMode={hasLiveProjection ? projection.editableBurstMode : false}
              onBurstChange={onWorkflowChange.setSpecialSheafBurst}
              impactLine={hasLiveProjection ? projection.impactLine : null}
              targetAttitudeMils={hasLiveProjection ? projection.targetAttitudeMils : null}
              showAdjustLinks={hasLiveProjection ? projection.showAdjustLinks : plotMode === 'gtl'}
            />
            <button type="button" className={`hub-special-board-corner hub-special-board-aol ${plotMode === 'aol' ? 'is-active-aol' : ''}`} onClick={() => updatePlotMode('aol')}>AOL</button>
            <button type="button" className={`hub-special-board-corner hub-special-board-gtl ${plotMode === 'gtl' ? 'is-active-gtl' : ''}`} onClick={() => updatePlotMode('gtl')}>GTL</button>
          </div>
        ) : (
          <div className="hub-empty compact">ยังไม่มี Special Correction batch สำหรับ CFF นี้</div>
        )}
      </div>
    </HubPanel>
  );
}

function axisToken(axis, value, mode = 'position') {
  const numeric = Math.round(Number(value) || 0);
  const abs = Math.abs(numeric);
  let label = '';
  let numberClass = '';
  if (axis === 'lat') {
    label = numeric >= 0 ? 'L' : 'R';
    numberClass = 'hub-num-lat';
  } else if (mode === 'adjust') {
    label = numeric >= 0 ? 'A' : 'D';
    numberClass = 'hub-num-range';
  } else {
    label = numeric >= 0 ? 'F' : 'B';
    numberClass = 'hub-num-range';
  }
  return (
    <span className="hub-special-token">
      <em>{label}</em>
      <strong className={numberClass}>{abs}</strong>
    </span>
  );
}

function getSpecialToFireValues(row) {
  const finalData = row?.finalData || {};
  const range = finalData.range ?? finalData.adjustedRange ?? finalData.entryRange ?? null;
  const deflection = finalData.deflection ?? finalData.deflectionToFire ?? null;
  const qe = finalData.qe ?? null;
  return {
    range: range == null ? '—' : expressRange10m(range),
    deflection: valueOrDash(deflection),
    qe: formatHubQe(qe),
  };
}

function specialValueCell(label, value, className = '') {
  return (
    <span className={`hub-special-result-cell hub-special-labeled-value ${className}`.trim()}>
      <em>{label}</em>
      <strong>{valueOrDash(value)}</strong>
    </span>
  );
}

function renderHubSpecialPosCorrOptionContent(option = {}) {
  const pos = option.posCorr || {};
  const df = splitCorrectionDisplay(pos.posDfCorr);
  const ve = splitCorrectionDisplay(pos.posVe);
  const fz = splitCorrectionDisplay(pos.posFuzeCorr);
  const concLabel = String(option.concLabel || option.label?.split('|')?.[0] || 'CONC#—')
    .replace(/^CONC\s+#/i, 'CONC#')
    .trim();
  return (
    <span className="hub-pos-corr-detail">
      <span className="hub-pos-corr-conc">{concLabel}</span>
      <span className="hub-pos-corr-sep">|</span>
      <PosCorrToken label="DF" prefix={df.prefix} number={df.number} tone="is-df" />
      <span className="hub-pos-corr-sep">|</span>
      <PosCorrToken label="VE" prefix={ve.prefix} number={ve.number} tone="is-ve" />
      <span className="hub-pos-corr-sep">|</span>
      <PosCorrToken label="FZ" prefix={fz.prefix} number={fz.number} tone="is-fz" />
    </span>
  );
}

function getOptionLabel(options = [], id, fallback = '—') {
  return options.find((option) => option.id === id)?.label || fallback;
}

function HubSpecialFlowTitle({ title, value, tone = '' }) {
  return (
    <div className="hub-special-flow-title">
      <span>{title}</span>
      <strong className={tone}>{value ?? '—'}</strong>
    </div>
  );
}

function HubSpecialSelect({ label, value, options = [], onChange, placeholder = '—' }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const menuRef = useRef(null);
  const selected = options.find((option) => String(option.id) === String(value)) || null;
  const groupedOptions = options.reduce((groups, option) => {
    if (!option.group) return groups;
    if (!groups.has(option.group)) groups.set(option.group, []);
    groups.get(option.group).push(option);
    return groups;
  }, new Map());
  const ungroupedOptions = options.filter((option) => !option.group);

  useEffect(() => {
    if (!open) return undefined;
    const handleMouseDown = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handleMouseDown);
    return () => document.removeEventListener('mousedown', handleMouseDown);
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const frame = requestAnimationFrame(() => scrollActiveDropdownOption(menuRef.current));
    return () => cancelAnimationFrame(frame);
  }, [open, options.length, value]);

  const choose = (nextValue) => {
    onChange?.(nextValue);
    setOpen(false);
  };

  const renderOptionButton = (option) => (
    <button
      type="button"
      key={option.id}
      className={String(option.id) === String(value) ? 'is-active' : ''}
      onClick={() => choose(option.id)}
    >
      <span className="hub-special-ddl-main">{option.content || option.label}</span>
      {option.comment && <span className="hub-special-ddl-comment">{option.comment}</span>}
    </button>
  );

  return (
    <label ref={rootRef} className="hub-special-select">
      {label ? <span>{label}</span> : null}
      <div className="hub-special-custom-ddl">
        <button type="button" onClick={() => setOpen((current) => !current)}>
          <span className="hub-special-ddl-main">{selected?.content || selected?.label || placeholder}</span>
          {selected?.comment && <span className="hub-special-ddl-comment">{selected.comment}</span>}
          <span className="hub-special-ddl-caret">⌄</span>
        </button>
        {open && (
          <div ref={menuRef} className="hub-special-custom-menu">
            <button type="button" className={!selected ? 'is-active' : ''} onClick={() => choose('')}>
              <span className="hub-special-ddl-main">{placeholder}</span>
            </button>
            {ungroupedOptions.map(renderOptionButton)}
            {[...groupedOptions.entries()].map(([group, groupOptions]) => (
              <React.Fragment key={group}>
                <div className="hub-special-custom-group-label">{group}</div>
                {groupOptions.map(renderOptionButton)}
              </React.Fragment>
            ))}
          </div>
        )}
      </div>
    </label>
  );
}

function HubSpecialUnderlineToggle({ value, options = [], onChange, className = '', appliedValue = '' }) {
  return (
    <div className={`hub-special-source-toggle ${className}`.trim()}>
      {options.map((option) => {
        const isActive = value === option.value;
        const isApplied = appliedValue === option.value;
        return (
          <button
            key={option.value}
            type="button"
            className={`${isActive ? 'is-active' : ''} ${isApplied ? 'is-applied' : ''}`.trim()}
            onClick={() => onChange?.(option.value)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

function HubSpecialMetMessageSelect({ value, options = [], onChange, placeholder = 'Select Met' }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const menuRef = useRef(null);
  const selected = options.find((option) => String(option.id) === String(value)) || null;

  useEffect(() => {
    if (!open) return undefined;
    const handleMouseDown = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handleMouseDown);
    return () => document.removeEventListener('mousedown', handleMouseDown);
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const frame = requestAnimationFrame(() => scrollActiveDropdownOption(menuRef.current));
    return () => cancelAnimationFrame(frame);
  }, [open, options.length, value]);

  const choose = (nextValue) => {
    onChange?.(nextValue);
    setOpen(false);
  };

  return (
    <div ref={rootRef} className="hub-special-custom-ddl">
      <button type="button" onClick={() => setOpen((current) => !current)}>
        <span className="hub-special-ddl-main">{selected?.label || placeholder}</span>
        {selected?.comment && <span className="hub-special-ddl-comment">{selected.comment}</span>}
        <span className="hub-special-ddl-caret">⌄</span>
      </button>
      {open && (
        <div ref={menuRef} className="hub-special-custom-menu">
          <button type="button" className={!selected ? 'is-active' : ''} onClick={() => choose('')}>
            <span className="hub-special-ddl-main">{placeholder}</span>
          </button>
          {options.map((option) => (
            <button
              type="button"
              key={option.id}
              className={String(option.id) === String(value) ? 'is-active' : ''}
              onClick={() => choose(option.id)}
            >
              <span className="hub-special-ddl-main">{option.label}</span>
              {option.comment && <span className="hub-special-ddl-comment">{option.comment}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function HubSpecialSmallMetric({ label, value, tone = '' }) {
  return (
    <div className="hub-special-small-metric">
      <span>{label}</span>
      <strong className={tone}>{valueOrDash(value)}</strong>
    </div>
  );
}

function HubSpecialChargeStrip({ workflow = {} }) {
  const correctionSourceMode = workflow.correctionSourceMode || 'none';
  const chargeCheck = workflow.chargeCheck || {};
  const chargeState = chargeCheck.chargeMatchState || 'not-applicable';
  const showSourceCharge = correctionSourceMode !== 'none';
  return (
    <div className={`hub-special-charge-strip is-${chargeState}`}>
      <span className="hub-special-charge-token">
        <em>PRIMARY</em>
        <strong className="text-fdc-amber">{chargeCheck.primaryDisplay || 'CHG —'}</strong>
      </span>
      {showSourceCharge && (
        <span className="hub-special-charge-token">
          <em>{chargeCheck.sourceLabel || 'SOURCE'}</em>
          <strong>{chargeCheck.sourceDisplay || 'CHG —'}</strong>
        </span>
      )}
      {chargeState === 'mismatch' && <span className="hub-special-charge-warning">CHG MISMATCH</span>}
    </div>
  );
}

function HubSpecialCorrectionPanel({
  summary,
  workflow = {},
  onWorkflowChange = {},
  onCompute,
  onApply,
  computing = false,
  applying = false,
  fireOrderIssued = false,
  onOpenFireData = null,
  onOpenRegLazyZ = null,
}) {
  const isLinear = (workflow.specialMode || summary?.mode) === 'linear';
  const isSpecialSheaf = (workflow.specialMode || summary?.mode) === 'specialSheaf';
  const summaryRows = Array.isArray(summary?.rows) ? summary.rows : [];
  const hasBatch = Boolean(summaryRows.length);
  const posCorr = workflow.posCorr || {};
  const computeBusy = computing || workflow.computing;
  const applyBusy = applying || workflow.applying;
  const correctionSourceMode = workflow.correctionSourceMode || 'none';
  const metCorrectionSubtype = workflow.metCorrectionSubtype || 'subsequent';
  const computeReady = Boolean(workflow.canCompute && !computeBusy && !applyBusy);
  const appliedSourceMode = workflow.appliedCorrectionPolicy?.sourceMode || '';
  const appliedMetSubtype = appliedSourceMode === 'met' ? (workflow.appliedCorrectionPolicy?.metSubtype || '') : '';
  const liveRowsByGun = useMemo(() => new Map((workflow.displayRows || []).map((row) => [Number(row.gun), row])), [workflow.displayRows]);
  const liveAttitude = workflow?.linearInputs?.targetAttitude === '' || workflow?.linearInputs?.targetAttitude == null
    ? workflow?.linearInputs?.effectiveTargetAttitude
    : workflow?.linearInputs?.targetAttitude;
  const savedAttitude = summary?.linearInputsSnapshot?.targetAttitude === '' || summary?.linearInputsSnapshot?.targetAttitude == null
    ? summary?.linearInputsSnapshot?.effectiveTargetAttitude
    : summary?.linearInputsSnapshot?.targetAttitude;
  const linearInputsStale = isLinear && summary?.linearInputsSnapshot && workflow?.linearInputs
    ? !(
        sameNumericValue(liveAttitude, savedAttitude)
        && sameNumericValue(workflow.linearInputs.targetLength, summary.linearInputsSnapshot.targetLength)
        && sameNumericValue(workflow.linearInputs.lethalRadius, summary.linearInputsSnapshot.lethalRadius)
      )
    : false;
  const specialSheafInputsStale = isSpecialSheaf && summary?.specialSheafInputsSnapshot && workflow?.linearInputs
    ? !(
        sameNumericValue(liveAttitude, summary.specialSheafInputsSnapshot.targetAttitude ?? summary.specialSheafInputsSnapshot.effectiveTargetAttitude)
        && sameNumericValue(workflow.linearInputs.lethalRadius, summary.specialSheafInputsSnapshot.lethalRadius)
      )
    : false;
  const specialSheafBurstsStale = isSpecialSheaf && summary?.specialSheafBurstsSnapshot && workflow?.m17Projection?.bursts
    ? workflow.m17Projection.bursts.some((burst) => {
        const saved = summary.specialSheafBurstsSnapshot?.[burst.gun];
        if (!saved) return true;
        return !sameNumericValue(burst.range, saved.range) || !sameNumericValue(burst.lateral, saved.lateral);
      })
    : false;
  const firingPointEvidenceStale = isSpecialFiringPointStale(
    summary?.firingPointId || workflow?.savedFiringPointId,
    workflow?.activeFiringPointId
  );
  const evidenceStale = linearInputsStale
    || specialSheafInputsStale
    || specialSheafBurstsStale
    || firingPointEvidenceStale
    || Boolean(workflow?.correctionPolicyEvidenceStale);
  const panelRows = hasBatch
    ? summaryRows
    : (workflow.displayRows || []).map((row) => ({
        gun: row.gun,
        linearAdjust: row.linearAdjust || null,
        specialSheafAdjust: row.specialSheafAdjust || null,
        convergeAdjust: row.convergeAdjust || null,
      })).filter((row) => row.gun);
  const hasPanelRows = panelRows.length > 0;
  const toFireNeedsCompute = evidenceStale || !hasBatch;
  const fireOrderLockMessage = 'Fire Order issued. Fire Data cannot be modified.';
  const applyLockedByFireOrder = Boolean(fireOrderIssued);
  const applyReady = Boolean(workflow.canApply && !evidenceStale && !computeBusy && !applyBusy && !applyLockedByFireOrder);
  const specialRegTitle = getOptionLabel(workflow.regOptions || [], workflow.selectedSpecialRegCorrId, 'Precision Registration');
  const metVeTitle = getOptionLabel(workflow.metOptions || [], workflow.metVeMetMsgId, 'Met Message');
  const regFactors = workflow.regCorrectionFactors || {};
  const [metMessageDetailOpen, setMetMessageDetailOpen] = useState(false);
  const selectedSubMetMessage = workflow.selectedSubMetMessage || null;

  useEffect(() => {
    if (!selectedSubMetMessage) setMetMessageDetailOpen(false);
  }, [selectedSubMetMessage]);

  return (
    <div className="hub-special-panel">
      <div className="hub-special-workflow">
        <HubSpecialUnderlineToggle
          value={correctionSourceMode}
          onChange={onWorkflowChange.setCorrectionSourceMode}
          appliedValue={appliedSourceMode}
          options={[
            { value: 'none', label: 'NO CORR' },
            { value: 'registration', label: 'REG CORR' },
            { value: 'met', label: 'MET CORR' },
          ]}
        />

        {correctionSourceMode === 'none' && (
          <section className="hub-special-flow-section">
            <HubSpecialFlowTitle title="Correction Source" value="No Correction" tone="text-fdc-muted" />
            <div className="hub-empty compact">ไม่ใช้ RG/DF/FZ correction กับ Special Correction</div>
          </section>
        )}

        {correctionSourceMode === 'registration' && (
          <section className="hub-special-flow-section">
            <HubSpecialFlowTitle title="REG CORR" value={specialRegTitle} tone="text-fdc-amber" />
            <div className="hub-special-concurrent-row">
              <div className="hub-special-concurrent-select-stack">
                <HubSpecialSelect
                  label=""
                  value={workflow.selectedSpecialRegCorrId}
                  options={workflow.regOptions || []}
                  placeholder="Select Registration"
                  onChange={onWorkflowChange.setSelectedSpecialRegCorrId}
                />
              </div>
              <button
                type="button"
                className="hub-special-sheet-btn"
                disabled={!onOpenRegLazyZ}
                onClick={onOpenRegLazyZ}
              >
                Lazy Z
              </button>
            </div>
            <div className="hub-special-flow-metrics">
              <HubSpecialSmallMetric label="RK" value={regFactors.rk || '—'} tone="text-cyan-300" />
              <HubSpecialSmallMetric label="TK" value={regFactors.tk || '—'} tone="text-fdc-lime" />
              <HubSpecialSmallMetric label="DK" value={regFactors.dk || '—'} tone="text-fdc-amber" />
            </div>
          </section>
        )}

        {correctionSourceMode === 'met' && (
          <>
            <HubSpecialUnderlineToggle
              className="is-sub"
              value={metCorrectionSubtype}
              onChange={onWorkflowChange.setMetCorrectionSubtype}
              appliedValue={appliedMetSubtype}
              options={[
                { value: 'metVE', label: 'MET + VE' },
                { value: 'subsequent', label: 'SUBS MET' },
              ]}
            />

            {metCorrectionSubtype === 'metVE' ? (
              <section className="hub-special-flow-section">
                <HubSpecialFlowTitle title="MET + VE" value={metVeTitle} tone="text-fdc-amber" />
                <HubSpecialMetMessageSelect
                  value={workflow.metVeMetMsgId}
                  options={workflow.metOptions || []}
                  placeholder="Select Met"
                  onChange={onWorkflowChange.setMetVeMetMsgId}
                />
                <div className="hub-special-temp-grid">
                  {(workflow.subTemps || []).map((item) => (
                    <label key={item.gun} className="hub-special-temp-input">
                      <span>#{item.gun}</span>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={item.value || ''}
                        onChange={(event) => onWorkflowChange.setSubPropTemp?.(item.gun, event.target.value)}
                        className={item.valid ? 'is-valid' : 'is-invalid'}
                      />
                    </label>
                  ))}
                </div>
              </section>
            ) : (
              <>
                <section className="hub-special-flow-section">
                  <div className="hub-special-flow-line is-source-action">
                    <span className="hub-special-flow-line-title">POS CORR</span>
                    <div className="hub-special-flow-line-control">
                      <HubSpecialSelect
                        label=""
                        value={workflow.selectedConcurrentRecordId}
                        options={(workflow.concurrentOptions || []).map((option) => ({
                          ...option,
                          content: renderHubSpecialPosCorrOptionContent(option),
                        }))}
                        placeholder="Select POS CORR"
                        onChange={onWorkflowChange.setSelectedConcurrentRecordId}
                      />
                    </div>
                    <button
                      type="button"
                      className="hub-special-sheet-btn"
                      disabled={!workflow.concurrentWorksheetReady}
                      onClick={onWorkflowChange.openConcurrentWorksheet}
                    >
                      Met Worksheet
                    </button>
                  </div>
                  <div className="hub-special-flow-metrics">
                    <HubSpecialSmallMetric label="POS DF" value={posCorr.posDf} tone="text-cyan-300" />
                    <HubSpecialSmallMetric label="POS VE" value={posCorr.posVe} tone="text-fdc-lime" />
                    <HubSpecialSmallMetric label="POS FZ" value={posCorr.posFz} tone="text-fdc-amber" />
                  </div>
                </section>

                <section className="hub-special-flow-section">
                  <div className="hub-special-flow-line is-source-action">
                    <span className="hub-special-flow-line-title">MET MESSAGE</span>
                    <div className="hub-special-flow-line-control">
                      <HubSpecialMetMessageSelect
                        value={workflow.subMetMsgId}
                        options={workflow.metOptions || []}
                        placeholder="Select Met"
                        onChange={onWorkflowChange.setSubMetMsgId}
                      />
                    </div>
                    <button
                      type="button"
                      className="hub-special-sheet-btn"
                      disabled={!selectedSubMetMessage}
                      onClick={() => setMetMessageDetailOpen(true)}
                    >
                      Met Message
                    </button>
                  </div>
                  <div className="hub-special-temp-grid">
                    {(workflow.subTemps || []).map((item) => (
                      <label key={item.gun} className="hub-special-temp-input">
                        <span>#{item.gun}</span>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={item.value || ''}
                          onChange={(event) => onWorkflowChange.setSubPropTemp?.(item.gun, event.target.value)}
                          className={item.valid ? 'is-valid' : 'is-invalid'}
                        />
                      </label>
                    ))}
                  </div>
                </section>
              </>
            )}
          </>
        )}

      </div>

      {hasPanelRows ? (
        <div className={`hub-special-gun-lines hub-special-gun-lines-compact ${toFireNeedsCompute ? 'is-stale' : ''}`}>
          <div className="hub-special-result-header hub-special-header-gun hub-special-divider-after">Gun</div>
          <div className="hub-special-result-header hub-special-group-adjust hub-special-divider-after">Adjust</div>
          <div className="hub-special-result-header hub-special-group-fire hub-special-divider-after">To Fire</div>
          <div className="hub-special-result-header hub-special-header-action">Fire Data</div>
          {panelRows.map((row) => {
            const liveRow = liveRowsByGun.get(Number(row.gun));
            const adjust = isLinear
              ? (liveRow?.linearAdjust || row.linearAdjust)
              : isSpecialSheaf
                ? (liveRow?.specialSheafAdjust || row.specialSheafAdjust)
                : (liveRow?.convergeAdjust || row.convergeAdjust);
            const toFire = getSpecialToFireValues(row);
            return (
              <React.Fragment key={row.gun}>
                <strong className="hub-special-result-cell hub-special-result-gun hub-special-divider-after">#{row.gun}</strong>
                <span className="hub-special-result-cell">{axisToken('lat', adjust?.lateral)}</span>
                <span className="hub-special-result-cell hub-special-divider-after">{axisToken('range', adjust?.range, 'adjust')}</span>
                {toFireNeedsCompute ? (
                  <span className="hub-special-result-cell hub-special-need-compute-cell hub-special-divider-after">
                    <em className="hub-special-need-compute">NEED COMPUTE</em>
                  </span>
                ) : (
                  <>
                    {specialValueCell('RG', toFire.range, 'hub-num-lat')}
                    {specialValueCell('DF', toFire.deflection, 'hub-num-df')}
                    {specialValueCell('QE', toFire.qe, 'hub-num-range hub-special-divider-after')}
                  </>
                )}
                <button
                  type="button"
                  className="hub-special-fire-data-btn"
                  onClick={() => onOpenFireData?.(row.gun)}
                  disabled={!onOpenFireData || !hasBatch}
                >
                  Fire Data
                </button>
              </React.Fragment>
            );
          })}
        </div>
      ) : (
        <div className="hub-empty compact">ยังไม่มี Special Correction batch สำหรับ CFF นี้</div>
      )}
      <div className="hub-special-footer is-split">
        {applyLockedByFireOrder && (
          <div className="hub-special-apply-lock">{fireOrderLockMessage}</div>
        )}
        <button type="button" className={`hub-primary-action-btn hub-special-compute-btn ${computeReady ? 'is-ready' : ''}`} onClick={onCompute} disabled={!computeReady}>
          <Crosshair size={13} strokeWidth={2.1} />
          <span>{computeBusy ? 'Computing...' : 'Compute'}</span>
        </button>
        <button
          type="button"
          className={`hub-primary-action-btn hub-special-apply-btn ${applyReady ? 'is-ready' : ''} ${applyLockedByFireOrder ? 'is-locked' : ''}`}
          onClick={onApply}
          disabled={!applyReady}
          title={applyLockedByFireOrder ? fireOrderLockMessage : undefined}
        >
          <CheckCircle2 size={13} strokeWidth={2.1} />
          <span>{applyLockedByFireOrder ? 'Issued Fire Order' : applyBusy ? 'Applying...' : 'Apply'}</span>
        </button>
      </div>
      <Modal
        open={Boolean(metMessageDetailOpen && selectedSubMetMessage)}
        onClose={() => setMetMessageDetailOpen(false)}
        title="MET MESSAGE"
        variant="hud-center"
        panelClassName="h-[76vh] w-[70vw] max-w-4xl"
      >
        <div className="h-full min-h-0 overflow-hidden bg-fdc-black/40 p-3">
          <DA3677Detail metMessage={selectedSubMetMessage} />
        </div>
      </Modal>
    </div>
  );
}

function CorrectionPanel({
  model,
  scenario,
  missions,
  activeMission,
  records,
  activeRecord,
  onOpenCorrectionDetail,
  onMetRecordsChanged,
  onScenarioChanged,
  specialCorrectionEnabled = false,
  specialCorrectionSummary = null,
  specialCorrectionWorkflow = null,
  onSpecialWorkflowChange = null,
  onSpecialCorrectionCompute = null,
  onSpecialCorrectionApply = null,
  onOpenSpecialSetup = null,
  computingSpecialCorrection = false,
  applyingSpecialCorrection = false,
  specialCorrectionFireOrderIssued = false,
  onPrimaryMetRecordSaved = null,
  onPrimaryMetRecordsDeleted = null,
}) {
  const [deletingCorrection, setDeletingCorrection] = useState(false);
  const { controls } = model;
  const counts = {
    concurrent: records.filter((record) => record.mode === 'concurrent').length,
    metVE: records.filter((record) => record.mode === 'metVE').length,
    subsequent: records.filter((record) => record.mode === 'subsequent').length,
  };
  const selectedRegistration = model.selectedRegistrationCorrection;
  const selectedMet = model.selectedMetCorrection;
  const correctionMode = model.correctionMode;
  const isMetToTarget = correctionMode === CORRECTION_MODE_MET_TO_TARGET;
  const isMetVe = correctionMode === CORRECTION_MODE_MET_VE;
  const metModeBaseLabel = isMetToTarget ? 'Met To Target' : 'Met + VE';
  const metModeLabel = getMetCorrectionModeLabel(metModeBaseLabel, selectedMet);
  const sourceConcurrentRecordId = selectedMet?.mode === 'subsequent'
    ? selectedMet?.computeMeta?.sourceConcurrentRecord?.id || ''
    : '';
  const sourceConcurrentRecord = sourceConcurrentRecordId
    ? records.find((record) => record.id === sourceConcurrentRecordId) || null
    : null;
  const registrationMeta = selectedRegistration?.data?.registration || {};
  const source = selectedRegistration?.data?.snapshot?.source || selectedRegistration?.data?.source || {};
  const policy = model.activeCorrectionPolicy;
  const selectedDetail = selectedRegistration
    ? { type: 'registration', correction: selectedRegistration }
    : selectedMet
      ? { type: 'met', record: selectedMet, relatedConcurrentRecord: sourceConcurrentRecord }
      : null;
  const canDeleteCorrection = Boolean(selectedRegistration?.id || selectedMet?.id);
  const headerCounts = (
    <div className="hub-correction-header-counts">
      <span>CONC <strong>{counts.concurrent}</strong></span>
      <span>MET+VE <strong>{counts.metVE}</strong></span>
      <span>SUB <strong>{counts.subsequent}</strong></span>
    </div>
  );

  const handleDeleteSelectedCorrection = async () => {
    if (!scenario?.id || deletingCorrection) return;

    if (selectedRegistration?.id) {
      const label = `ครั้งที่ ${registrationMeta.sequence ?? '—'} ${registrationMeta.dtg ?? ''}`.trim();
      const confirmed = window.confirm(`ลบ Precision Registration ${label} ?`);
      if (!confirmed) return;

      setDeletingCorrection(true);
      try {
        await api.delete(`/scenarios/${scenario.id}/registration-corrections/${selectedRegistration.id}`);
        controls.setSelectedRegistrationCorrectionId('');
        await onScenarioChanged?.();
        toast.success('ลบ Precision Registration แล้ว');
      } catch (error) {
        toast.error(error.response?.data?.error || 'ลบ Precision Registration ไม่สำเร็จ');
      } finally {
        setDeletingCorrection(false);
      }
      return;
    }

    if (!selectedMet?.id) return;

    const isSubsequent = selectedMet.mode === 'subsequent';
    const confirmText = isSubsequent
      ? 'ลบ Met To Target นี้ ? POS CORR source จะไม่ถูกลบ'
      : 'ลบ Met + VE นี้ ?';
    const confirmed = window.confirm(confirmText);
    if (!confirmed) return;

    const idsToDelete = [selectedMet.id];

    setDeletingCorrection(true);
    try {
      await Promise.all(idsToDelete.map((id) => api.delete(`/scenarios/${scenario.id}/met-records/${id}`)));
      controls.setSelectedRegistrationCorrectionId('');
      onPrimaryMetRecordsDeleted?.(idsToDelete);
      await onMetRecordsChanged?.();
      if (isSubsequent) {
        toast.success('ลบ Met To Target แล้ว');
      } else {
        toast.success('ลบ Met + VE แล้ว');
      }
    } catch (error) {
      const refCount = Array.isArray(error.response?.data?.referencedBy)
        ? error.response.data.referencedBy.length
        : 0;
      const suffix = refCount ? ` (${refCount} references)` : '';
      toast.error(`${error.response?.data?.error || 'ลบตัวแก้ MET ไม่สำเร็จ'}${suffix}`);
    } finally {
      setDeletingCorrection(false);
    }
  };

  if (specialCorrectionEnabled) {
    const specialSelectedRegCorr = (scenario?.registrationCorrections || []).find(
      (item) => String(item.id) === String(specialCorrectionWorkflow?.selectedSpecialRegCorrId)
    ) || null;
    const openSpecialRegLazyZ = specialSelectedRegCorr
      ? () => onOpenCorrectionDetail?.({ type: 'registration', correction: specialSelectedRegCorr })
      : null;
    return (
      <HubPanel
        title="SPECIAL CORRECTION"
        icon={Activity}
        actionLabel="DETAIL"
        onAction={onOpenSpecialSetup}
        actionDisabled={!specialCorrectionSummary?.rows?.length}
        headerAddon={<HubSpecialChargeStrip workflow={specialCorrectionWorkflow || {}} />}
      >
        <HubSpecialCorrectionPanel
          summary={specialCorrectionSummary}
          workflow={specialCorrectionWorkflow || {}}
          onWorkflowChange={onSpecialWorkflowChange || {}}
          onCompute={onSpecialCorrectionCompute}
          onApply={onSpecialCorrectionApply}
          computing={computingSpecialCorrection}
          applying={applyingSpecialCorrection}
          fireOrderIssued={specialCorrectionFireOrderIssued}
          onOpenFireData={onOpenSpecialSetup}
          onOpenRegLazyZ={openSpecialRegLazyZ}
        />
      </HubPanel>
    );
  }

  return (
    <HubPanel
      title="CORRECTION"
      icon={Activity}
      actionLabel="DETAIL"
      onAction={() => selectedDetail && onOpenCorrectionDetail?.(selectedDetail)}
      actionDisabled={!selectedDetail}
      headerAddon={headerCounts}
    >
      <div className="hub-correction-panel">
        <CorrectionSelector controls={controls} correctionMode={correctionMode} />

        {!selectedRegistration && !selectedMet && !isMetToTarget && !isMetVe && (
          <>
            <div className="hub-empty compact">ไม่ใช้ตัวแก้</div>
            <div className="hub-two-col">
              <HubMetric
                label="ACTIVE MET"
                value={activeRecord ? <>{MET_LABEL[activeRecord.mode] || activeRecord.mode} <DtgText value={activeRecord.savedAt || activeRecord.metDtg} /></> : 'NO MET'}
              />
              <HubMetric label="AVG MVV" value={activeRecord?.avgMvv} />
            </div>
          </>
        )}

        {(isMetToTarget || isMetVe) && !selectedMet && (
          <div className="hub-met-correction-pending">
            <div className="hub-correction-meta">
              <HubMetric label="TYPE" value={metModeBaseLabel} tone="text-fdc-lime" />
              <HubMetric label="DATE" value="—" />
              <HubMetric label="SOURCE" value="NEED COMPUTE" />
            </div>
            <PrimaryMetComputePanel
              mode={correctionMode}
              model={model}
              scenario={scenario}
              missions={missions}
              activeMission={activeMission}
              onMetRecordsChanged={onMetRecordsChanged}
              onMetRecordSaved={onPrimaryMetRecordSaved}
            />
          </div>
        )}

        {selectedRegistration && (
          <>
            <div className="hub-correction-meta">
              <HubMetric label="TYPE" value="REGISTRATION" tone="text-fdc-amber" />
              <HubMetric label="DATE" value={<DtgText value={registrationMeta.dtg || selectedRegistration.createdAt} />} />
              <HubMetric label="MISSION" value={source.targetNumber || selectedRegistration.sourceMissionId} />
            </div>
            <SnapshotLazyZ diagramData={model.diagramData} diagramSvg={model.diagramSvg} />
            <CorrectionPolicyFooter policy={policy} />
          </>
        )}

        {selectedMet && (
          <>
            <div className="hub-correction-meta">
              <HubMetric label="TYPE" value={metModeLabel} tone="text-fdc-lime" />
              <HubMetric label="DATE" value={<DtgText value={selectedMet.savedAt || selectedMet.metDtg || selectedMet.createdAt} />} />
              <HubMetric label="SOURCE" value={selectedMet.regLabel || selectedMet.batteryName} />
            </div>
            <MetCorrectionSnapshotReport
              record={selectedMet}
              diagramData={model.diagramData}
              diagramSvg={model.diagramSvg}
              showPos={isMetToTarget}
            />
          </>
        )}

        <div className="hub-correction-delete-footer">
          <button
            type="button"
            className="hub-primary-action-btn hub-primary-action-danger hub-correction-delete-btn"
            onClick={handleDeleteSelectedCorrection}
            disabled={!canDeleteCorrection || deletingCorrection}
            title={canDeleteCorrection ? 'ลบตัวแก้ที่เลือกอยู่' : 'ไม่มีตัวแก้ให้ลบ'}
          >
            <Trash2 size={13} strokeWidth={2.1} />
            <span>{deletingCorrection ? 'DELETING...' : 'DELETE'}</span>
          </button>
        </div>
      </div>
    </HubPanel>
  );
}

function FireOrderSummary({ scenario, selectedFiringUnitId, onSelectUnit, onOpenFireOrder, onOpenFireOrderSop, onOpenFireCommandSop }) {
  const units = scenario?.firingUnits || [];
  const selected = units.find((unit) => unit.id === selectedFiringUnitId) || units[0] || null;
  return (
    <HubPanel title="FIRE ORDER" icon={ClipboardList} onAction={onOpenFireOrder}>
      <div className="hub-fireorder-panel">
        <div className="hub-fireorder-main">
          <select className="hub-select" value={selected?.id || ''} onChange={(event) => onSelectUnit(event.target.value || null)}>
            <option value="">NO FIRING UNIT</option>
            {units.map((unit) => (
              <option key={unit.id} value={unit.id}>{formatFiringUnitName(unit, unit.id)}</option>
            ))}
          </select>
          <div className="hub-two-col mt-2">
            <HubMetric label="CALL SIGN" value={selected?.callSign} />
            <HubMetric label="UNIT" value={selected?.unitName} />
            <HubMetric label="WEAPON" value={selected?.weaponType || selected?.weapon} />
            <HubMetric label="ALTITUDE" value={selected?.altitude} />
          </div>
        </div>
        <div className="hub-fireorder-footer">
          <button
            type="button"
            className="hub-primary-action-btn hub-fireorder-sop-btn"
            onClick={() => onOpenFireOrderSop?.(selected?.id)}
            disabled={!selected}
          >
            <ClipboardList size={12} strokeWidth={2} />
            <span>Fire Order</span>
          </button>
          <button
            type="button"
            className="hub-primary-action-btn hub-fireorder-sop-btn"
            onClick={() => onOpenFireCommandSop?.(selected?.id)}
            disabled={!selected}
          >
            <RadioTower size={12} strokeWidth={2} />
            <span>Fire Command</span>
          </button>
        </div>
      </div>
    </HubPanel>
  );
}

function FiringTableSummary({ selectedCharge, chargeCount, onOpenTable }) {
  return (
    <HubPanel title="FIRING TABLE REFERENCE" icon={Table2} onAction={onOpenTable}>
      <div className="hub-two-col">
        <HubMetric label="SELECTED" value={selectedCharge ? `${selectedCharge.weaponType} / ${selectedCharge.charge}` : 'NO CHARGE'} tone="text-fdc-amber" />
        <HubMetric label="AVAILABLE" value={chargeCount} />
      </div>
      <div className="hub-empty compact">FULL TABLE OPENS IN FOCUS VIEW</div>
    </HubPanel>
  );
}

function SystemStatus({ onOpenMetHub, onOpenFiringUnitManager, onOpenFiringTable }) {
  return (
    <HubPanel title="SYSTEM STATUS" icon={ShieldCheck}>
      <div className="hub-system-actions">
        <button type="button" className="hub-system-action-btn" onClick={onOpenMetHub}>
          <Activity size={12} strokeWidth={2} />
          <span>Met</span>
        </button>
        <button type="button" className="hub-system-action-btn" onClick={onOpenFiringUnitManager}>
          <RadioTower size={12} strokeWidth={2} />
          <span>Unit Detail</span>
        </button>
        <button type="button" className="hub-system-action-btn" onClick={onOpenFiringTable}>
          <Table2 size={12} strokeWidth={2} />
          <span>Firing Table</span>
        </button>
      </div>
    </HubPanel>
  );
}

function SafetyTSummary({
  scenario,
  selectedGunId,
  selectedFiringPointId,
  primaryCharge,
  primaryRangeKContext = null,
  preferPrimaryCharge = false,
  fireSolution = null,
  onOpenDetail,
  onConductSafetyArea,
  showMetadataInHeader = false,
  compact = false,
  blockExecutionOverride = null,
}) {
  const unit = (scenario?.firingUnits || []).find((item) => String(item.id) === String(selectedGunId || '')) || null;
  const point = (scenario?.firingPoints || []).find((item) => String(item.id) === String(selectedFiringPointId || '')) || null;
  const pointName = point?.name || point?.callSign || '—';
  const pointGrid = point ? `${point.easting ?? '—'} ${point.northing ?? '—'}` : '—';
  const pointAlt = point?.altitude ?? unit?.altitude ?? '—';
  const pointAol = point?.azimuthOfLay ?? unit?.azimuthOfLay;
  const chargeLabel = primaryCharge
    ? (/^CHG\s/i.test(String(primaryCharge)) ? primaryCharge : `CHG ${primaryCharge}`)
    : 'CHG —';
  const metadataHeader = showMetadataInHeader ? (
    <div
      className="hub-safety-t-header-meta"
      title={`${pointName} · ${pointGrid} · ALT ${pointAlt} · ${chargeLabel} · AOL ${formatHubMils(pointAol)}`}
      aria-label={`Safety-T firing point: ${pointName}, grid ${pointGrid}, altitude ${pointAlt}, ${chargeLabel}, AOL ${formatHubMils(pointAol)}`}
      tabIndex={0}
    >
      <span className="hub-safety-t-header-meta-line">
        <strong>{pointName}</strong>
        <span>{pointGrid}</span>
        <span>ALT <b>{pointAlt}</b></span>
        <span>{chargeLabel}</span>
        <span>AOL <b>{formatHubMils(pointAol)}</b></span>
      </span>
    </div>
  ) : null;
  const conductSafetyAction = onConductSafetyArea ? (
    <button
      type="button"
      className="hub-panel-action hub-conduct-safety-btn"
      onClick={onConductSafetyArea}
      title="Conduct Safety Area"
    >
      <span>Conduct Safety Area</span>
    </button>
  ) : null;

  return (
    <HubPanel
      title="SAFETY - T"
      icon={ShieldCheck}
      className="hub-safety-t-panel"
      actionLabel="DETAIL"
      onAction={onOpenDetail}
      headerActions={conductSafetyAction}
      headerAddon={metadataHeader}
    >
      {!selectedFiringPointId ? (
        <div className="hub-processing-gate compact">
          <strong>SELECT FIRING POINT</strong>
          <span>Safety-T waits for active FP</span>
        </div>
      ) : (
        <SafetyTPreview
          scenario={scenario}
          selectedGunId={selectedGunId}
          selectedFiringPointId={selectedFiringPointId}
          primaryCharge={primaryCharge}
          primaryRangeKContext={primaryRangeKContext}
          preferPrimaryCharge={preferPrimaryCharge}
          fireSolution={fireSolution}
          showMetadata={!showMetadataInHeader}
          compact={compact}
          blockExecutionOverride={blockExecutionOverride}
        />
      )}
    </HubPanel>
  );
}

function GunlineStatusPanel({ scenarioId, firingUnitId, missionId, socket }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState('');

  const loadStatus = useCallback(async () => {
    if (!scenarioId || !firingUnitId) {
      setRows([]);
      setError('');
      return;
    }
    setLoading(true);
    try {
      const params = { scenarioId, firingUnitId };
      if (missionId) params.missionId = missionId;
      const { data } = await api.get('/gunline/status', { params });
      setRows(Array.isArray(data?.rows) ? data.rows : []);
      setError('');
    } catch (err) {
      setError(err.response?.data?.error || 'LOAD FAILED');
    } finally {
      setLoading(false);
    }
  }, [scenarioId, firingUnitId, missionId]);

  useEffect(() => {
    loadStatus();
    if (!scenarioId || !firingUnitId) return undefined;
    const timer = window.setInterval(loadStatus, 5000);
    return () => window.clearInterval(timer);
  }, [scenarioId, firingUnitId, loadStatus]);

  useEffect(() => {
    if (!socket) return undefined;
    const refresh = () => loadStatus();
    socket.on('gunline:commands:updated', refresh);
    return () => socket.off('gunline:commands:updated', refresh);
  }, [socket, loadStatus]);

  const handleReset = useCallback(async () => {
    if (!scenarioId || !firingUnitId || !missionId || loading || resetting || !rows.length) return;
    if (!window.confirm('RESET GUNLINE STATUS FOR ACTIVE MISSION?')) return;
    setResetting(true);
    try {
      const { data } = await api.post('/gunline/status/reset', { scenarioId, firingUnitId, missionId });
      await loadStatus();
      toast.success(`RESET ${data?.count ?? 0} GUNLINE STATUS`);
    } catch (err) {
      toast.error(err.response?.data?.error || 'RESET GUNLINE STATUS FAILED');
    } finally {
      setResetting(false);
    }
  }, [firingUnitId, loadStatus, loading, missionId, resetting, rows.length, scenarioId]);

  const resetDisabled = !scenarioId || !firingUnitId || !missionId || loading || resetting || !rows.length;
  const resetAction = (
    <button
      type="button"
      className="hub-panel-action is-danger hub-gunline-reset-action"
      onClick={handleReset}
      disabled={resetDisabled}
      title="RESET GUNLINE STATUS"
      aria-busy={resetting ? 'true' : 'false'}
    >
      <span>RESET</span>
    </button>
  );

  return (
    <HubPanel
      title="GUNLINE STATUS"
      icon={RadioTower}
      className="hub-gunline-panel"
      headerActions={resetAction}
    >
      {!firingUnitId ? (
        <div className="hub-processing-gate compact">
          <strong>SELECT FIRING UNIT</strong>
          <span>Gunline waits for active unit</span>
        </div>
      ) : (
        <div className="hub-gunline-body">
          {error && <div className="hub-gunline-error">{error}</div>}
          <div className="hub-gunline-list">
            {rows.map((row) => {
              const command = row.command || {};
              const status = row.status || (command.id ? 'NOT_READY' : 'NO_CMD');
              const statusReady = status === 'READY';
              const statusFired = status === 'FIRED';
              const statusLabel = statusFired
                ? 'FIRED'
                : statusReady
                  ? 'READY'
                  : 'NOT READY';
              return (
                <div key={row.mappingId || row.gunNumber} className={`hub-gunline-row ${statusFired ? 'is-fired' : statusReady ? 'is-ready' : 'is-not-ready'}`}>
                  <div className="hub-gunline-gun">G{row.gunNumber}</div>
                  <div className="hub-gunline-state">
                    <strong>{statusLabel}</strong>
                  </div>
                </div>
              );
            })}
            {!rows.length && !loading && (
              <div className="hub-gunline-empty">NO GUNLINE DEVICE</div>
            )}
          </div>
        </div>
      )}
    </HubPanel>
  );
}

function HubSingleSurface({
  displayMode = 'hub',
  scenario,
  user,
  onlineUsers,
  missions,
  activeMission,
  setActiveMissionId,
  onNewMission,
  onOpenCffDetail,
  detailMission = null,
  onCloseCffDetail,
  onEditCff,
  editingMissionId = null,
  onCancelCff,
  onSaveCff,
  onStartAdjustment,
  onStartM17Adjustment,
  onStartTpq36Adjustment,
  m17AdjustDraftRows = [],
  tpq36AdjustDraftRows = [],
  editingCff,
  savingCff,
  cffEditForm,
  setCffEditForm,
  onOpenModal,
  onOpenWorksheet,
  onOpenFireOrderIssue,
  onOpenFireSopDetail,
  onOpenCorrectionDetail,
  onDeleteFireOrder,
  onDeleteMission,
  deletingFireOrder,
  firingSheets,
  selectedFiringSheetId,
  setSelectedFiringSheetId,
  metRecords,
  activeMetRecord,
  selectedFiringUnitId,
  setSelectedFiringUnitId,
  selectedFiringTableCharge,
  firingTableCharges,
  wsConnected,
  onMetRecordsChanged,
  onFiringSheetsChanged,
  onScenarioChanged,
  observerMode = false,
  observerMapping = null,
  canEditActiveCff = true,
  canRecordActiveCff = true,
}) {
  const { updateSafetyConfig, updateMissionCffLocal, socket } = useScenario();
  const [specialCorrectionEnabled, setSpecialCorrectionEnabledState] = useState(false);
  const [specialPlotMode, setSpecialPlotMode] = useState('aol');
  const [hubPreviewMode, setHubPreviewMode] = useState('chart');
  const [m17AdjustProjection, setM17AdjustProjection] = useState(null);
  const [m17AdjustLoading, setM17AdjustLoading] = useState(false);
  const [m17AdjustError, setM17AdjustError] = useState('');
  const [tpq36AdjustProjection, setTpq36AdjustProjection] = useState(null);
  const [tpq36AdjustLoading, setTpq36AdjustLoading] = useState(false);
  const [tpq36AdjustError, setTpq36AdjustError] = useState('');
  const [computingHubSpecial, setComputingHubSpecial] = useState(false);
  const [applyingHubSpecial, setApplyingHubSpecial] = useState(false);
  const [hubSpecialWorkflow, setHubSpecialWorkflow] = useState(null);
  const [hubMissionListMode, setHubMissionListMode] = useState('cff');
  const [summaryPositionId, setSummaryPositionId] = useState(null);
  const summaryPosition = (scenario?.positions || []).find((position) => String(position.id) === String(summaryPositionId)) || null;

  useEffect(() => {
    if (summaryPositionId != null && !summaryPosition) {
      setSummaryPositionId(null);
      toast('รายการนี้ถูกลบแล้ว');
    }
  }, [summaryPositionId, summaryPosition]);
  const [showSafetyDetail, setShowSafetyDetail] = useState(false);
  const [showConductSafetyArea, setShowConductSafetyArea] = useState(false);
  const [conductSafetyCorners, setConductSafetyCorners] = useState([]);
  const [conductSafetyDiagram, setConductSafetyDiagram] = useState(null);
  const [hubSafetyManualGtlDraft, setHubSafetyManualGtlDraft] = useState('');
  const [hubPointOrder, setHubPointOrder] = useState([]);
  const [hoveredHubFiringPointId, setHoveredHubFiringPointId] = useState(null);
  const [hoveredHubMissionId, setHoveredHubMissionId] = useState(null);
  const [visibilityBusyMissionId, setVisibilityBusyMissionId] = useState(null);
  const [visibilityBusyPositionId, setVisibilityBusyPositionId] = useState(null);
  const [visibilityOverrides, setVisibilityOverrides] = useState({});
  const [positionVisibilityOverrides, setPositionVisibilityOverrides] = useState({});
  const [selectedHubManualTargetPositionId, setSelectedHubManualTargetPositionId] = useState('');
  const [selectedHubPreviewEntityRequest, setSelectedHubPreviewEntityRequest] = useState(null);
  const [processingLinkBusy, setProcessingLinkBusy] = useState(false);
  const [suppressedProcessingLinkKeys, setSuppressedProcessingLinkKeys] = useState(() => new Set());
  const [optimisticProcessingSetups, setOptimisticProcessingSetups] = useState([]);
  const [optimisticPrimaryMetRecords, setOptimisticPrimaryMetRecords] = useState([]);
  const specialCorrectionRef = useRef(null);
  const specialCorrectionContextRef = useRef('');
  const specialCorrectionDirtyRef = useRef(false);
  const lastHubSafetyRecomputeRef = useRef('');
  const hubSafetyAutoExecuteAttemptRef = useRef('');
  const hubSafetyAutoExecuteFailedRef = useRef('');
  const resetHubSpecialCorrectionState = useCallback(() => {
    setComputingHubSpecial(false);
    setApplyingHubSpecial(false);
    setHubSpecialWorkflow(null);
    setSpecialPlotMode('aol');
  }, []);
  const effectiveMetRecords = useMemo(() => {
    const baseRecords = Array.isArray(metRecords) ? metRecords : [];
    const baseIds = new Set(baseRecords.map((record) => record?.id).filter(Boolean));
    const optimistic = optimisticPrimaryMetRecords.filter((record) => record?.id && !baseIds.has(record.id));
    return [...optimistic, ...baseRecords];
  }, [metRecords, optimisticPrimaryMetRecords]);

  useEffect(() => {
    if (!optimisticPrimaryMetRecords.length) return;
    const baseIds = new Set((metRecords || []).map((record) => record?.id).filter(Boolean));
    setOptimisticPrimaryMetRecords((prev) => prev.filter((record) => record?.id && !baseIds.has(record.id)));
  }, [metRecords, optimisticPrimaryMetRecords.length]);
  const hubUnitById = useMemo(
    () => new Map((scenario?.firingUnits || []).map((unit) => [unit.id, unit])),
    [scenario?.firingUnits]
  );
  const scenarioProcessingSetups = scenario?.missionFiringPointSetups || [];
  const hubSetups = useMemo(() => {
    const visibleSetups = scenarioProcessingSetups.filter((setup) => !suppressedProcessingLinkKeys.has(setupPairKey(setup?.missionId, setup?.firingPointId)));
    const visibleKeys = new Set(visibleSetups.map((setup) => setupPairKey(setup?.missionId, setup?.firingPointId)));
    const optimisticSetups = optimisticProcessingSetups.filter((setup) => {
      const key = setupPairKey(setup?.missionId, setup?.firingPointId);
      return key && !visibleKeys.has(key) && !suppressedProcessingLinkKeys.has(key);
    });
    return [...optimisticSetups, ...visibleSetups];
  }, [optimisticProcessingSetups, scenarioProcessingSetups, suppressedProcessingLinkKeys]);
  const scenarioProcessingSetupKeys = useMemo(
    () => new Set(scenarioProcessingSetups.map((setup) => setupPairKey(setup?.missionId, setup?.firingPointId)).filter(Boolean)),
    [scenarioProcessingSetups]
  );
  useEffect(() => {
    setSuppressedProcessingLinkKeys((prev) => {
      const next = new Set([...prev].filter((key) => scenarioProcessingSetupKeys.has(key)));
      return next.size === prev.size ? prev : next;
    });
    setOptimisticProcessingSetups((prev) => {
      const next = prev.filter((setup) => !scenarioProcessingSetupKeys.has(setupPairKey(setup?.missionId, setup?.firingPointId)));
      return next.length === prev.length ? prev : next;
    });
  }, [scenarioProcessingSetupKeys]);
  const activeMissionSetups = useMemo(
    () => getMissionSetups(hubSetups, activeMission?.id),
    [activeMission?.id, hubSetups]
  );
  const setupCountByMissionId = useMemo(() => (
    hubSetups.reduce((result, setup) => {
      if (!setup?.missionId) return result;
      const key = String(setup.missionId);
      result[key] = (result[key] || 0) + 1;
      return result;
    }, {})
  ), [hubSetups]);
  const hubSortedFiringPoints = useMemo(
    () => sortHubFiringPoints(scenario?.firingPoints || [], hubUnitById),
    [hubUnitById, scenario?.firingPoints]
  );
  const hubSortedPointIds = useMemo(
    () => hubSortedFiringPoints.map((point) => point.id),
    [hubSortedFiringPoints]
  );
  const hubOrderedFiringPoints = useMemo(
    () => applyHubPointOrder(hubSortedFiringPoints, hubPointOrder),
    [hubPointOrder, hubSortedFiringPoints]
  );
  const hubFiringPointIndexById = useMemo(() => {
    const map = {};
    hubOrderedFiringPoints.forEach((point, index) => {
      if (point?.id != null) map[String(point.id)] = index + 1;
    });
    return map;
  }, [hubOrderedFiringPoints]);
  const hubMissionQueue = useMemo(() => getHubMissionQueue(missions || []), [missions]);
  const hubManualTargetRecords = useMemo(
    () => buildHubManualTargetRecords(scenario),
    [scenario?.positions]
  );
  useEffect(() => {
    setVisibilityOverrides((prev) => {
      const next = { ...prev };
      let changed = false;
      (missions || []).forEach((mission) => {
        const key = String(mission?.id || '');
        if (!key || !Object.prototype.hasOwnProperty.call(next, key)) return;
        if ((mission?.cff?.targetVisible !== false) === next[key]) {
          delete next[key];
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, [missions]);
  useEffect(() => {
    setPositionVisibilityOverrides((prev) => {
      const next = { ...prev };
      let changed = false;
      (scenario?.positions || []).forEach((position) => {
        const key = String(position?.id || '');
        if (!key || !Object.prototype.hasOwnProperty.call(next, key)) return;
        if (hubPositionVisible(position) === next[key]) {
          delete next[key];
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, [scenario?.positions]);
  useEffect(() => {
    if (!selectedHubManualTargetPositionId) return;
    const exists = (scenario?.positions || []).some((position) => (
      String(position?.id || '') === String(selectedHubManualTargetPositionId)
      && String(position?.type || '').toUpperCase() === 'TARGET'
    ));
    if (!exists) {
      setSelectedHubManualTargetPositionId('');
      setSelectedHubPreviewEntityRequest(null);
    }
  }, [scenario?.positions, selectedHubManualTargetPositionId]);
  const hubCffIndexByMissionId = useMemo(() => {
    const map = {};
    hubMissionQueue.forEach((mission, index) => {
      if (mission?.id != null) map[String(mission.id)] = index + 1;
    });
    return map;
  }, [hubMissionQueue]);
  const hubPointOrderStorageKey = scenario?.id ? `fdc:hub:firing-point-order:${scenario.id}` : null;
  const missionUnitId = activeMission?.cff?.firingUnit?.id || selectedFiringUnitId || '';
  const hubActiveUnit = (scenario?.firingUnits || []).find((unit) => String(unit.id) === String(missionUnitId))
    || (scenario?.firingUnits || []).find((unit) => unit.activeFiringPointId)
    || (scenario?.firingUnits || [])[0]
    || null;
  const hubActiveFiringPoint = hubActiveUnit?.activeFiringPointId
    ? (scenario?.firingPoints || []).find((point) => String(point.id) === String(hubActiveUnit.activeFiringPointId)) || null
    : null;
  const selectedHubManualTargetPosition = useMemo(() => {
    if (!selectedHubManualTargetPositionId) return null;
    return (scenario?.positions || []).find((position) => (
      String(position?.id || '') === String(selectedHubManualTargetPositionId)
      && String(position?.type || '').toUpperCase() === 'TARGET'
    )) || null;
  }, [scenario?.positions, selectedHubManualTargetPositionId]);
  const hubManualChartData = useMemo(
    () => computeHubManualChartData(hubActiveFiringPoint, selectedHubManualTargetPosition),
    [hubActiveFiringPoint, selectedHubManualTargetPosition]
  );
  const hubIssuedMissionQueueForActiveFiringPoint = useMemo(() => {
    const firingPointId = hubActiveFiringPoint?.id || '';
    if (!firingPointId) return [];
    return hubMissionQueue.filter((mission) => (
      mission?.cff && missionHasFireOrderForFiringPoint(mission, firingPointId, hubSetups)
    ));
  }, [hubActiveFiringPoint?.id, hubMissionQueue, hubSetups]);
  const hubTargetQueueForActiveFiringPoint = useMemo(
    () => [
      ...hubIssuedMissionQueueForActiveFiringPoint,
      ...hubManualTargetRecords,
    ],
    [hubIssuedMissionQueueForActiveFiringPoint, hubManualTargetRecords]
  );
  const hubAllTargetQueue = useMemo(
    () => [
      ...hubMissionQueue.filter((mission) => mission?.cff),
      ...hubManualTargetRecords,
    ],
    [hubManualTargetRecords, hubMissionQueue]
  );
  const resolveHubMissionFiringPointLabel = useMemo(
    () => buildHubMissionFiringPointResolver(scenario, hubSetups),
    [hubSetups, scenario]
  );
  const activePairSetup = hubActiveFiringPoint
    ? activeMissionSetups.find((setup) => String(setup.firingPointId) === String(hubActiveFiringPoint.id)) || null
    : null;
  const activePairFireOrder = hubActiveFiringPoint
    ? getIssuedFireOrderForFiringPoint(activeMission, hubActiveFiringPoint.id, hubSetups)
    : null;
  const issuedSpecialCorrectionSummary = useMemo(
    () => buildIssuedSpecialCorrectionSummary(activePairFireOrder),
    [activePairFireOrder]
  );
  const specialCorrectionContextKey = activeMission?.id && hubActiveFiringPoint?.id && !selectedHubManualTargetPositionId
    ? setupPairKey(activeMission.id, hubActiveFiringPoint.id)
    : '';
  const snapshotSpecialCorrectionEnabled = Boolean(
    activePairFireOrder?.computationSnapshot?.controls?.specialCorrectionEnabled
    || activePairFireOrder?.computationSetup?.specialCorrectionEnabled
  );
  const setSpecialCorrectionEnabled = useCallback((nextValue) => {
    const resolved = typeof nextValue === 'function'
      ? nextValue(specialCorrectionEnabled)
      : nextValue;
    if (!specialCorrectionContextKey) {
      specialCorrectionDirtyRef.current = false;
      specialCorrectionContextRef.current = '';
      setSpecialCorrectionEnabledState(false);
      resetHubSpecialCorrectionState();
      return;
    }
    specialCorrectionContextRef.current = specialCorrectionContextKey;
    specialCorrectionDirtyRef.current = true;
    setSpecialCorrectionEnabledState(Boolean(resolved));
    if (!resolved) resetHubSpecialCorrectionState();
  }, [resetHubSpecialCorrectionState, specialCorrectionContextKey, specialCorrectionEnabled]);
  useEffect(() => {
    const contextChanged = specialCorrectionContextRef.current !== specialCorrectionContextKey;

    if (!specialCorrectionContextKey) {
      specialCorrectionContextRef.current = '';
      specialCorrectionDirtyRef.current = false;
      if (specialCorrectionEnabled) setSpecialCorrectionEnabledState(false);
      resetHubSpecialCorrectionState();
      return;
    }

    if (contextChanged) {
      specialCorrectionContextRef.current = specialCorrectionContextKey;
      specialCorrectionDirtyRef.current = false;
      setSpecialCorrectionEnabledState(snapshotSpecialCorrectionEnabled);
      if (!snapshotSpecialCorrectionEnabled) resetHubSpecialCorrectionState();
      return;
    }

    if (!specialCorrectionDirtyRef.current) {
      setSpecialCorrectionEnabledState(snapshotSpecialCorrectionEnabled);
      if (!snapshotSpecialCorrectionEnabled) resetHubSpecialCorrectionState();
    }
  }, [
    resetHubSpecialCorrectionState,
    snapshotSpecialCorrectionEnabled,
    specialCorrectionContextKey,
    specialCorrectionEnabled,
  ]);
  const computationActiveMission = activeMission
    ? { ...activeMission, fireOrder: activePairFireOrder || null }
    : activeMission;
  const primaryComputationStateClass = activeMission?.id && hubActiveFiringPoint?.id
    ? activePairFireOrder
      ? activeMission.status === 'END_OF_MISSION'
        ? 'is-linked-eom'
        : 'is-linked-ready'
      : 'is-setup-needed'
    : '';
  const restoredSetup = activePairSetup || null;
  const restoredSetupFiringPoint = restoredSetup?.firingPointId
    ? (scenario?.firingPoints || []).find((point) => String(point.id) === String(restoredSetup.firingPointId)) || null
    : null;
  const precisionSetupForActiveMission = activeMissionSetups.find((setup) => setup?.isPrecisionRegistration) || null;
  const activeMissionIsPrecisionRegistration = Boolean(
    activePairFireOrder?.computationSnapshot?.controls?.isPrecisionRegistration
    || activePairFireOrder?.computationSetup?.isPrecisionRegistration
    || restoredSetup?.computedData?.config?.isPrecisionRegistration
    || precisionSetupForActiveMission?.isPrecisionRegistration
  );
  const activeAdjustFireMethod = resolveAdjustFireMethodForMission(activeMission, {
    activePairFireOrder,
    activePairSetup,
    restoredSetup,
    activeMissionSetups,
    isPrecisionRegistration: activeMissionIsPrecisionRegistration,
  });
  const isM17AdjustFirePreviewAvailable = isHubAdjustmentMission(activeMission)
    && activeAdjustFireMethod === ADJUST_FIRE_METHOD_M17;
  const isTpq36AdjustFirePreviewAvailable = isHubAdjustmentMission(activeMission)
    && activeAdjustFireMethod === ADJUST_FIRE_METHOD_TPQ36;
  const mismatchedLinkedSetup = hubActiveFiringPoint && !activePairSetup
    ? (activeMissionIsPrecisionRegistration ? precisionSetupForActiveMission : activeMissionSetups[0]) || null
    : null;
  const mismatchedLinkedFiringPoint = mismatchedLinkedSetup?.firingPointId
    ? (scenario?.firingPoints || []).find((point) => String(point.id) === String(mismatchedLinkedSetup.firingPointId)) || null
    : null;
  const computationFiringPoint = hubActiveFiringPoint || null;
  const linkedFiringPointIdsForActiveMission = useMemo(
    () => setupIdSet(activeMissionSetups, 'firingPointId'),
    [activeMissionSetups]
  );
  const linkedMissionIdsForHoveredPoint = useMemo(() => {
    if (!hoveredHubFiringPointId) return new Set();
    return setupIdSet(hubSetups.filter((setup) => String(setup.firingPointId) === String(hoveredHubFiringPointId)), 'missionId');
  }, [hoveredHubFiringPointId, hubSetups]);
  const linkedMissionIdsForActivePoint = useMemo(() => {
    if (!hubActiveFiringPoint?.id) return new Set();
    return setupIdSet(hubSetups.filter((setup) => String(setup.firingPointId) === String(hubActiveFiringPoint.id)), 'missionId');
  }, [hubActiveFiringPoint?.id, hubSetups]);
  const highlightedMissionIdsForPoint = useMemo(() => {
    if (hoveredHubFiringPointId && String(hoveredHubFiringPointId) !== String(hubActiveFiringPoint?.id || '')) {
      return linkedMissionIdsForHoveredPoint;
    }
    return new Set([
      ...linkedMissionIdsForActivePoint,
      ...linkedMissionIdsForHoveredPoint,
    ]);
  }, [hoveredHubFiringPointId, hubActiveFiringPoint?.id, linkedMissionIdsForActivePoint, linkedMissionIdsForHoveredPoint]);
  const linkedFiringPointIdsForHoveredMission = useMemo(() => {
    if (!hoveredHubMissionId) return new Set();
    return setupIdSet(hubSetups.filter((setup) => String(setup.missionId) === String(hoveredHubMissionId)), 'firingPointId');
  }, [hoveredHubMissionId, hubSetups]);
  const computationModel = useMissionComputation({
    scenario,
    activeMission: computationActiveMission,
    metRecords: effectiveMetRecords,
    activeFiringPoint: computationFiringPoint,
    activeSetup: activePairSetup,
  });
  const primaryRangeKContext = useMemo(
    () => buildPrimaryRangeKContext(computationModel),
    [computationModel]
  );
  const safetyFireSolution = useMemo(() => ({
    charge: computationModel.selectedTable?.charge || '',
    deflectionToFire: computationModel.values?.deflectionToFire ?? null,
    qe: computationModel.values?.qe ?? null,
  }), [computationModel.selectedTable?.charge, computationModel.values?.deflectionToFire, computationModel.values?.qe]);
  const specialPrimaryFiringConditions = useMemo(() => ({
    charge: computationModel.selectedTable?.charge || activeMission?.computedData?.config?.charge || activeMission?.computedData?.charge || '',
    weaponType: computationModel.selectedTable?.weaponType || activeMission?.computedData?.config?.weaponType || activeMission?.computedData?.weaponType || '',
    curve: computationModel.controls?.selectedCurve ?? activeMission?.computedData?.config?.curve ?? activeMission?.computedData?.curve ?? 0,
  }), [
    activeMission?.computedData,
    computationModel.controls?.selectedCurve,
    computationModel.selectedTable?.charge,
    computationModel.selectedTable?.weaponType,
  ]);
  const legacySpecialCorrectionSummary = useMemo(
    () => buildSpecialCorrectionSummary(activeMission, metRecords),
    [activeMission, metRecords]
  );
  const baseSpecialCorrectionSummary = hubSpecialWorkflow?.latestSummary || legacySpecialCorrectionSummary;
  const setupAppliedSpecialCorrection = activePairSetup?.computedData?.config?.specialCorrectionApplied || null;
  const missionAppliedSpecialCorrection = activeMission?.computedData?.config?.specialCorrectionApplied || null;
  const appliedSpecialCorrection = useMemo(() => {
    if (!setupAppliedSpecialCorrection) return missionAppliedSpecialCorrection;
    if (!missionAppliedSpecialCorrection) return setupAppliedSpecialCorrection;
    const setupAppliedAt = new Date(setupAppliedSpecialCorrection.appliedAt || 0).getTime();
    const missionAppliedAt = new Date(missionAppliedSpecialCorrection.appliedAt || 0).getTime();
    return missionAppliedAt >= setupAppliedAt ? missionAppliedSpecialCorrection : setupAppliedSpecialCorrection;
  }, [missionAppliedSpecialCorrection, setupAppliedSpecialCorrection]);
  const legacyAppliedSpecialCorrectionSummary = useMemo(
    () => (appliedSpecialCorrection?.batchId
      ? buildSpecialCorrectionSummary(activeMission, metRecords, { batchId: appliedSpecialCorrection.batchId })
      : null),
    [activeMission, appliedSpecialCorrection?.batchId, metRecords]
  );
  const appliedSpecialCorrectionSummary = hubSpecialWorkflow?.appliedSummary || legacyAppliedSpecialCorrectionSummary;
  const specialCorrectionSummary = specialCorrectionEnabled && hubSpecialWorkflow?.hasManualCorrectionPolicySelection
    ? (hubSpecialWorkflow?.matchingSummary || null)
    : baseSpecialCorrectionSummary;
  const m17PreviewDraftRows = useMemo(
    () => (Array.isArray(m17AdjustDraftRows) ? m17AdjustDraftRows : []),
    [m17AdjustDraftRows]
  );
  const tpq36PreviewDraftRows = useMemo(
    () => (Array.isArray(tpq36AdjustDraftRows) ? tpq36AdjustDraftRows : []),
    [tpq36AdjustDraftRows]
  );
  const m17DraftSignature = useMemo(
    () => JSON.stringify(m17PreviewDraftRows),
    [m17PreviewDraftRows]
  );
  const tpq36DraftSignature = useMemo(
    () => JSON.stringify(tpq36PreviewDraftRows),
    [tpq36PreviewDraftRows]
  );
  const m17SavedRoundSignature = useMemo(
    () => JSON.stringify((activeMission?.rounds || []).map((round) => [
      round?.id,
      round?.roundSeq,
      round?.corrections,
      round?.ammo,
    ])),
    [activeMission?.rounds]
  );
  const m17CffSignature = useMemo(
    () => JSON.stringify({
      targetNumber: activeMission?.targetNumber || '',
      status: activeMission?.status || '',
      cff: activeMission?.cff || null,
    }),
    [activeMission?.cff, activeMission?.status, activeMission?.targetNumber]
  );
  useEffect(() => {
    if (!isM17AdjustFirePreviewAvailable && hubPreviewMode !== 'chart') {
      setHubPreviewMode('chart');
    }
  }, [hubPreviewMode, isM17AdjustFirePreviewAvailable]);

  useEffect(() => {
    if (specialCorrectionEnabled || !activeMission?.id || !isM17AdjustFirePreviewAvailable) {
      setM17AdjustProjection(null);
      setM17AdjustError('');
      setM17AdjustLoading(false);
      return undefined;
    }

    let cancelled = false;
    const timeout = setTimeout(async () => {
      setM17AdjustLoading(true);
      setM17AdjustError('');
      try {
        const response = m17PreviewDraftRows.length > 0
          ? await api.post(`/missions/${activeMission.id}/m17-adjust-firing/preview`, { draftRows: m17PreviewDraftRows })
          : await api.get(`/missions/${activeMission.id}/m17-adjust-firing`);
        if (!cancelled) setM17AdjustProjection(response.data || null);
      } catch (error) {
        if (!cancelled) {
          setM17AdjustProjection(null);
          setM17AdjustError(error.response?.data?.error || 'M17 Adjust projection unavailable');
        }
      } finally {
        if (!cancelled) setM17AdjustLoading(false);
      }
    }, m17PreviewDraftRows.length > 0 ? 350 : 0);

    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [
    activeMission?.id,
    m17CffSignature,
    m17DraftSignature,
    m17PreviewDraftRows,
    m17SavedRoundSignature,
    isM17AdjustFirePreviewAvailable,
    specialCorrectionEnabled,
  ]);

  useEffect(() => {
    if (specialCorrectionEnabled || !activeMission?.id || !isTpq36AdjustFirePreviewAvailable) {
      setTpq36AdjustProjection(null);
      setTpq36AdjustError('');
      setTpq36AdjustLoading(false);
      return undefined;
    }

    let cancelled = false;
    const timeout = setTimeout(async () => {
      setTpq36AdjustLoading(true);
      setTpq36AdjustError('');
      try {
        const response = tpq36PreviewDraftRows.length > 0
          ? await api.post(`/missions/${activeMission.id}/tpq36-adjust-firing/preview`, { draftRows: tpq36PreviewDraftRows })
          : await api.get(`/missions/${activeMission.id}/tpq36-adjust-firing`);
        if (!cancelled) setTpq36AdjustProjection(response.data || null);
      } catch (error) {
        if (!cancelled) {
          setTpq36AdjustProjection(null);
          setTpq36AdjustError(error.response?.data?.error || 'AN/TPQ-36 projection unavailable');
        }
      } finally {
        if (!cancelled) setTpq36AdjustLoading(false);
      }
    }, tpq36PreviewDraftRows.length > 0 ? 350 : 0);

    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [
    activeMission?.id,
    m17CffSignature,
    m17SavedRoundSignature,
    tpq36DraftSignature,
    tpq36PreviewDraftRows,
    isTpq36AdjustFirePreviewAvailable,
    specialCorrectionEnabled,
  ]);
  const hubSafetyUnit = hubActiveUnit;
  const hubSafetyPointId = hubSafetyUnit?.activeFiringPointId || '';
  const hubSafetyPrimaryCharge = computationModel.selectedTable?.charge || '';
  const conductSafetyRuntime = useMemo(
    () => getSafetyTRuntime({
      scenario,
      selectedGunId: hubSafetyUnit?.id || '',
      selectedFiringPointId: hubSafetyPointId,
      primaryCharge: hubSafetyPrimaryCharge,
      primaryRangeKContext,
      preferPrimaryCharge: true,
      fallbackToFirst: Boolean(hubSafetyPointId),
    }),
    [hubSafetyPointId, hubSafetyPrimaryCharge, hubSafetyUnit?.id, primaryRangeKContext, scenario]
  );
  const hubSafetyAutoExecuteKey = useMemo(() => {
    if (observerMode) return '';
    if (!scenario?.id || !hubSafetyPointId || !hubSafetyPrimaryCharge) return '';
    if (!conductSafetyRuntime.canExecuteBlock) return '';
    if (conductSafetyRuntime.activeBlockExecution && !conductSafetyRuntime.activeBlockExecutionStale) return '';
    return [
      scenario.id,
      hubSafetyUnit?.id || '',
      hubSafetyPointId,
      hubSafetyPrimaryCharge,
      conductSafetyRuntime.currentBlockSignature || '',
    ].join('|');
  }, [
    conductSafetyRuntime.activeBlockExecution,
    conductSafetyRuntime.activeBlockExecutionStale,
    conductSafetyRuntime.canExecuteBlock,
    conductSafetyRuntime.currentBlockSignature,
    hubSafetyPointId,
    hubSafetyPrimaryCharge,
    hubSafetyUnit?.id,
    observerMode,
    scenario?.id,
  ]);

  useEffect(() => {
    if (!hubSafetyAutoExecuteKey) return undefined;
    if (hubSafetyAutoExecuteAttemptRef.current === hubSafetyAutoExecuteKey) return undefined;
    if (hubSafetyAutoExecuteFailedRef.current === hubSafetyAutoExecuteKey) return undefined;

    let cancelled = false;
    hubSafetyAutoExecuteAttemptRef.current = hubSafetyAutoExecuteKey;

    (async () => {
      try {
        await executeSafetyBlockSnapshot({
          scenario,
          updateSafetyConfig,
          selectedGunId: hubSafetyUnit?.id || '',
          selectedFiringPointId: hubSafetyPointId,
          primaryCharge: hubSafetyPrimaryCharge,
          primaryRangeKContext,
          preferPrimaryCharge: true,
          fallbackToFirst: true,
        });
        if (cancelled) return;
        hubSafetyAutoExecuteFailedRef.current = '';
        await onScenarioChanged?.();
      } catch (error) {
        if (cancelled) return;
        hubSafetyAutoExecuteFailedRef.current = hubSafetyAutoExecuteKey;
        toast.error(error?.response?.data?.error || error?.message || 'Safety-T auto execute ไม่สำเร็จ');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    hubSafetyAutoExecuteKey,
    hubSafetyPointId,
    hubSafetyPrimaryCharge,
    hubSafetyUnit?.id,
    onScenarioChanged,
    primaryRangeKContext,
    scenario,
    updateSafetyConfig,
  ]);

  useEffect(() => {
    if (hubMissionListMode !== 'cff') return;
    if (!activeMission?.id || !activePairFireOrder || !hubActiveFiringPoint?.id) return;
    if (!missionHasFireOrderForFiringPoint(activeMission, hubActiveFiringPoint.id, hubSetups)) {
      setActiveMissionId?.(null);
      setHoveredHubMissionId(null);
    }
  }, [activeMission, activePairFireOrder, hubActiveFiringPoint?.id, hubMissionListMode, hubSetups, setActiveMissionId]);

  useEffect(() => {
    if (!hubPointOrderStorageKey) {
      setHubPointOrder([]);
      return;
    }
    try {
      const stored = JSON.parse(localStorage.getItem(hubPointOrderStorageKey) || '[]');
      setHubPointOrder(Array.isArray(stored) ? stored : []);
    } catch {
      setHubPointOrder([]);
    }
  }, [hubPointOrderStorageKey]);

  const persistHubPointOrder = (nextOrder) => {
    if (!hubPointOrderStorageKey) return;
    localStorage.setItem(hubPointOrderStorageKey, JSON.stringify(nextOrder));
  };

  useEffect(() => {
    const corners = Array.isArray(scenario?.safetyConfig?.corners)
      ? scenario.safetyConfig.corners.slice(0, 4)
      : [];
    const gun = conductSafetyRuntime.gun;
    const firingPointId = gun?.firingPointId || hubSafetyPointId || '';
    const gunId = hubSafetyUnit?.id || '';
    if (!scenario?.id || corners.length !== 4 || !gun?.easting || !gun?.northing) return;
    if (isCurrentHubSafetyDiagram(scenario.safetyConfig, gun, gunId, firingPointId)) return;
    const gtlOverride = resolveHubSafetyGtl(scenario.safetyConfig, gun, corners, firingPointId);

    const recomputeKey = JSON.stringify({
      scenarioId: scenario.id,
      gunId,
      firingPointId,
      gunE: Math.round(Number(gun.easting)),
      gunN: Math.round(Number(gun.northing)),
      corners: corners.map((corner) => [
        Math.round(Number(corner.easting)),
        Math.round(Number(corner.northing)),
      ]),
      aol: gtlOverride,
    });
    if (lastHubSafetyRecomputeRef.current === recomputeKey) return;
    lastHubSafetyRecomputeRef.current = recomputeKey;

    if (gtlOverride == null) return;
    const diagram = computeSafetyDiagram(gun.easting, gun.northing, corners, 3, gtlOverride);
    if (!diagram) return;
    updateSafetyConfig({
      ...stripSafetyTransient(scenario.safetyConfig),
      corners,
      gunId,
      firingPointId,
      diagram,
    }).then((savedConfig) => {
      if (!savedConfig) lastHubSafetyRecomputeRef.current = '';
    });
  }, [
    conductSafetyRuntime.gun,
    hubSafetyPointId,
    hubSafetyUnit?.id,
    scenario?.id,
    scenario?.safetyConfig,
    updateSafetyConfig,
  ]);

  const openConductSafetyArea = () => {
    const savedCorners = Array.isArray(scenario?.safetyConfig?.corners)
      ? scenario.safetyConfig.corners.slice(0, 4)
      : [];
    setConductSafetyCorners(savedCorners);
    setConductSafetyDiagram(scenario?.safetyConfig?.diagram || null);
    setShowConductSafetyArea(true);
  };

  const handleConductSafetyCornerClick = async (easting, northing) => {
    if (conductSafetyCorners.length >= 4) return;
    const nextCorner = {
      easting: Math.round(Number(easting)),
      northing: Math.round(Number(northing)),
      label: `C${conductSafetyCorners.length + 1}`,
    };
    const nextCorners = [...conductSafetyCorners, nextCorner].slice(0, 4);
    setConductSafetyCorners(nextCorners);
    setConductSafetyDiagram(null);

    if (nextCorners.length < 4) return;
    const gun = conductSafetyRuntime.gun;
    if (!gun?.easting || !gun?.northing) {
      toast.error('เลือก Active Firing Point ก่อนสร้าง Safety Area');
      return;
    }

    const firingPointId = gun?.firingPointId || hubSafetyPointId || '';
    const gtlOverride = resolveHubSafetyGtl(scenario?.safetyConfig, gun, nextCorners, firingPointId);
    if (gtlOverride == null) {
      toast.error('INVALID GTL');
      return;
    }
    const diagram = computeSafetyDiagram(gun.easting, gun.northing, nextCorners, 3, gtlOverride);
    if (!diagram) {
      toast.error('สร้าง Safety Diagram ไม่ได้');
      return;
    }

    setConductSafetyDiagram(diagram);
    try {
      await updateSafetyConfig({
        ...stripSafetyTransient(scenario?.safetyConfig),
        corners: nextCorners,
        gunId: hubSafetyUnit?.id || '',
        firingPointId: conductSafetyRuntime.gun?.firingPointId || hubSafetyPointId || '',
        diagram,
      }, { silent: false });
      toast.success('Safety Area saved');
      await onScenarioChanged?.();
    } catch (error) {
      toast.error(error?.response?.data?.error || error?.message || 'บันทึก Safety Area ไม่ได้');
    }
  };

  const handleConductSafetyReset = async () => {
    setConductSafetyCorners([]);
    setConductSafetyDiagram(null);
    try {
      await updateSafetyConfig({
        ...stripSafetyTransient(scenario?.safetyConfig),
        corners: [],
        gunId: hubSafetyUnit?.id || '',
        firingPointId: hubSafetyPointId || '',
        diagram: null,
      }, { silent: false });
      toast.success('Safety Area cleared');
      await onScenarioChanged?.();
    } catch (error) {
      toast.error(error?.response?.data?.error || error?.message || 'ล้าง Safety Area ไม่ได้');
    }
  };

  const handleHubComputationFiringUnitChange = (unitId) => {
    if (String(unitId || '') !== String(selectedFiringUnitId || '')) {
      setActiveMissionId?.(null);
    }
    computationModel.controls.setSelectedFiringUnitId(unitId);
    setSelectedFiringUnitId?.(unitId || null);
  };

  const handleHubFiringPointActivate = async (point) => {
    if (!point?.firingUnitId || !point?.id) return;
    const unitChanged = String(selectedFiringUnitId || '') !== String(point.firingUnitId);
    const activePointChanged = String(hubActiveFiringPoint?.id || '') !== String(point.id);
    const unit = (scenario?.firingUnits || []).find((item) => String(item.id) === String(point.firingUnitId));
    const {
      centeredAol,
      activeAol,
      safetyExecuted,
      safetyExecuteError,
    } = await activateFiringPointWithSafety({
      scenario,
      point,
      updateSafetyConfig,
      primaryCharge: hubSafetyPrimaryCharge,
      primaryRangeKContext,
    });

    if (safetyExecuteError) {
      toast.error(safetyExecuteError?.response?.data?.error || safetyExecuteError?.message || 'Safety execute ไม่สำเร็จ');
    } else if (safetyExecuted) {
      toast.success('Active FP / DF 4400 / Safety executed');
    } else if (activeAol != null || centeredAol != null) {
      const aol = activeAol ?? centeredAol;
      toast.success(`Active FP / AOL ${formatHubMils(aol)} / DF 4400`);
    } else {
      toast.success('Active FP / DF 4400');
    }

    if (activePointChanged) {
      setActiveMissionId?.(null);
      setHoveredHubMissionId(null);
    }
    if (unit && unitChanged) {
      setSelectedFiringUnitId?.(point.firingUnitId);
    }
    await onScenarioChanged?.();
  };

  const handleUseLinkedFiringPoint = async () => {
    if (!mismatchedLinkedFiringPoint) return;
    setProcessingLinkBusy(true);
    try {
      await handleHubFiringPointActivate(mismatchedLinkedFiringPoint);
    } catch (error) {
      toast.error(error?.response?.data?.error || error?.message || 'เลือก linked FP ไม่สำเร็จ');
    } finally {
      setProcessingLinkBusy(false);
    }
  };

  const handleToggleMissionVisibility = async (mission) => {
    if (!mission?.id || visibilityBusyMissionId) return;
    const missionId = String(mission.id);
    const currentVisible = Object.prototype.hasOwnProperty.call(visibilityOverrides, missionId)
      ? visibilityOverrides[missionId]
      : mission?.cff?.targetVisible !== false;
    const nextVisible = !currentVisible;
    setVisibilityBusyMissionId(mission.id);
    setVisibilityOverrides((prev) => ({ ...prev, [missionId]: nextVisible }));
    updateMissionCffLocal?.(mission.id, (cff) => ({
      ...(cff || {}),
      targetVisible: nextVisible,
    }));
    try {
      await api.put(`/missions/${mission.id}/cff`, {
        cff: {
          ...(mission.cff || {}),
          targetVisible: nextVisible,
        },
      }, {
        skipSilentRefresh: true,
      });
    } catch (error) {
      setVisibilityOverrides((prev) => ({ ...prev, [missionId]: currentVisible }));
      updateMissionCffLocal?.(mission.id, (cff) => ({
        ...(cff || {}),
        targetVisible: currentVisible,
      }));
      toast.error(error?.response?.data?.error || error?.message || 'ปรับการแสดงเป้าหมายบน Firing Chart ไม่สำเร็จ');
    } finally {
      setVisibilityBusyMissionId(null);
    }
  };

  const handleSelectTargetPosition = (position) => {
    if (!position?.id) return;
    const positionId = String(position.id);
    setSelectedHubManualTargetPositionId(positionId);
    setSelectedHubPreviewEntityRequest(buildHubSelectedPositionRequest(positionId));
  };

  const handleHubPreviewEntityChange = useCallback((entity) => {
    const entityId = String(entity?.id || '');
    if (entityId.startsWith('pos:') && String(entity?.type || '').toUpperCase() === 'TARGET') {
      setSelectedHubManualTargetPositionId(entityId.replace(/^pos:/, ''));
      return;
    }
    setSelectedHubManualTargetPositionId('');
  }, []);

  const handleToggleTargetPositionVisibility = async (position) => {
    if (!position?.id || !scenario?.id || visibilityBusyPositionId) return;
    const positionId = String(position.id);
    const currentVisible = Object.prototype.hasOwnProperty.call(positionVisibilityOverrides, positionId)
      ? positionVisibilityOverrides[positionId]
      : hubPositionVisible(position);
    const nextVisible = !currentVisible;
    setVisibilityBusyPositionId(positionId);
    setPositionVisibilityOverrides((prev) => ({ ...prev, [positionId]: nextVisible }));
    try {
      await api.put(`/scenarios/${scenario.id}/positions/${position.id}`, buildHubPositionPayload(position, {
        visible: nextVisible,
      }));
      await onScenarioChanged?.();
    } catch (error) {
      setPositionVisibilityOverrides((prev) => ({ ...prev, [positionId]: currentVisible }));
      toast.error(error?.response?.data?.error || error?.message || 'ปรับการแสดงเป้าหมายบน Firing Chart ไม่สำเร็จ');
    } finally {
      setVisibilityBusyPositionId(null);
    }
  };

  const handleDeleteTargetPosition = async (position) => {
    if (!position?.id || !scenario?.id) return;
    const label = formatHubManualTargetLabel(position);
    if (!window.confirm(`ลบ TGT LIST record ${label} และเป้าหมายบน Chart Preview?`)) return;
    try {
      await api.delete(`/scenarios/${scenario.id}/positions/${position.id}`);
      toast.success(`ลบ ${label} แล้ว`);
      if (String(selectedHubManualTargetPositionId || '') === String(position.id)) {
        setSelectedHubManualTargetPositionId('');
        setSelectedHubPreviewEntityRequest(null);
      }
      await onScenarioChanged?.();
    } catch (error) {
      toast.error(error?.response?.data?.error || error?.message || 'ลบ TGT LIST record ไม่สำเร็จ');
    }
  };

  const handleUnlinkProcessingSetup = async () => {
    if (!activeMission?.id || !mismatchedLinkedSetup?.firingPointId) return;
    const targetLabel = formatHubCffTargetLabel(activeMission);
    const pointLabel = formatHubFiringPointName(mismatchedLinkedFiringPoint);
    if (!window.confirm(`Unlink Fire Mission Processing link ${targetLabel} from ${pointLabel}? This changes the firing point setup relationship.`)) return;

    setProcessingLinkBusy(true);
    try {
      await api.delete(`/missions/${activeMission.id}/firing-point-setups/${mismatchedLinkedSetup.firingPointId}`);
      const deletedKey = setupPairKey(activeMission.id, mismatchedLinkedSetup.firingPointId);
      setSuppressedProcessingLinkKeys((prev) => new Set([...prev, deletedKey]));
      setOptimisticProcessingSetups((prev) => prev.filter((setup) => setupPairKey(setup?.missionId, setup?.firingPointId) !== deletedKey));
      toast.success('Fire Mission Processing link unlinked');
      await onScenarioChanged?.();
    } catch (error) {
      toast.error(error?.response?.data?.error || error?.message || 'Unlink Fire Mission Processing link ไม่สำเร็จ');
    } finally {
      setProcessingLinkBusy(false);
    }
  };

  const handleReassignProcessingSetup = async () => {
    if (!activeMission?.id || !hubActiveFiringPoint?.id || !mismatchedLinkedSetup?.firingPointId) return;
    const targetLabel = formatHubCffTargetLabel(activeMission);
    const fromLabel = formatHubFiringPointName(mismatchedLinkedFiringPoint);
    const toLabel = formatHubFiringPointName(hubActiveFiringPoint);
    if (!window.confirm(`Reassign Precision Registration ${targetLabel} from ${fromLabel} to ${toLabel}? This changes the firing point used for computation and Fire Order.`)) return;

    setProcessingLinkBusy(true);
    try {
      const { data: reassignedSetup } = await api.put(`/missions/${activeMission.id}/firing-point-setups/${hubActiveFiringPoint.id}/reassign`, {
        fromFiringPointId: mismatchedLinkedSetup.firingPointId,
        computationSnapshot: computationModel.issueSnapshot,
        controls: computationModel.issueSnapshot?.controls || null,
      });
      const oldKey = setupPairKey(activeMission.id, mismatchedLinkedSetup.firingPointId);
      const newKey = setupPairKey(activeMission.id, hubActiveFiringPoint.id);
      setSuppressedProcessingLinkKeys((prev) => {
        const next = new Set(prev);
        next.add(oldKey);
        next.delete(newKey);
        return next;
      });
      setOptimisticProcessingSetups((prev) => [
        {
          ...mismatchedLinkedSetup,
          ...(reassignedSetup || {}),
          missionId: activeMission.id,
          firingPointId: hubActiveFiringPoint.id,
          firingUnitId: hubActiveFiringPoint.firingUnitId,
          isPrecisionRegistration: true,
          updatedAt: new Date().toISOString(),
        },
        ...prev.filter((setup) => {
          const key = setupPairKey(setup?.missionId, setup?.firingPointId);
          return key !== oldKey && key !== newKey;
        }),
      ]);
      const saved = await computationModel.saveSetup?.();
      if (saved && !saved.ok) {
        toast.error(saved.error?.response?.data?.error || saved.error?.message || 'บันทึก computation snapshot หลัง Reassign ไม่สำเร็จ');
      } else {
        toast.success(`Reassigned ${targetLabel} to ${toLabel}`);
      }
      await onScenarioChanged?.();
    } catch (error) {
      toast.error(error?.response?.data?.error || error?.message || 'Reassign Fire Mission Processing link ไม่สำเร็จ');
    } finally {
      setProcessingLinkBusy(false);
    }
  };

  const handleHubDeleteFireOrder = async () => {
    const missionId = activeMission?.id;
    const activeFiringPointId = hubActiveFiringPoint?.id || '';
    const activeSetupKey = setupPairKey(missionId, activeFiringPointId);
    const result = await onDeleteFireOrder?.({ firingPointId: activeFiringPointId });
    if (!result?.ok || !missionId) return result;

    const deletedPointIds = Array.isArray(result.data?.deletedFiringPointIds)
      ? result.data.deletedFiringPointIds
      : [];
    const deletedKeys = deletedPointIds.length
      ? deletedPointIds.map((pointId) => setupPairKey(missionId, pointId)).filter(Boolean)
      : activeSetupKey ? [activeSetupKey] : [];
    if (deletedKeys.length > 0) {
      const deletedKeySet = new Set(deletedKeys);
      setSuppressedProcessingLinkKeys((prev) => new Set([...prev, ...deletedKeys]));
      setOptimisticProcessingSetups((prev) => prev.filter((setup) => !deletedKeySet.has(setupPairKey(setup?.missionId, setup?.firingPointId))));
    }
    const deletedMetIds = Array.isArray(result.data?.deletedMetRecordIds) ? result.data.deletedMetRecordIds : [];
    if (deletedMetIds.length > 0) {
      const deletedMetIdSet = new Set(deletedMetIds.map(String));
      setOptimisticPrimaryMetRecords((prev) => prev.filter((record) => !deletedMetIdSet.has(String(record?.id || ''))));
      await onMetRecordsChanged?.();
    }
    return result;
  };

  const processingLinkManagement = mismatchedLinkedSetup && mismatchedLinkedFiringPoint && hubActiveFiringPoint ? {
    action: {
      kind: activeMissionIsPrecisionRegistration ? 'precision' : 'standard',
      linkedFiringPointName: formatHubFiringPointName(mismatchedLinkedFiringPoint),
      activeFiringPointName: formatHubFiringPointName(hubActiveFiringPoint),
      busy: processingLinkBusy,
      onUseLinkedFp: handleUseLinkedFiringPoint,
      onUnlink: handleUnlinkProcessingSetup,
      onReassign: handleReassignProcessingSetup,
    },
  } : null;

  const openHubFireOrder = async (snapshot) => {
    if (!activeMission?.id || !hubActiveFiringPoint?.id) {
      toast.error('เลือก Active Firing Point ก่อนออก Fire Order');
      return;
    }
    const selectedSpecialBatchId = String(
      hubSpecialWorkflow?.matchingSavedBatchId
      || hubSpecialWorkflow?.matchingSummary?.batchId
      || hubSpecialWorkflow?.matchingSummary?.id
      || ''
    );
    const appliedSpecialBatchId = String(
      hubSpecialWorkflow?.appliedBatchId
      || hubSpecialWorkflow?.appliedSummary?.batchId
      || hubSpecialWorkflow?.appliedSummary?.id
      || appliedSpecialCorrectionSummary?.batchId
      || appliedSpecialCorrectionSummary?.id
      || appliedSpecialCorrection?.batchId
      || ''
    );
    const selectedSpecialSourceIsApplied = !hubSpecialWorkflow?.hasManualCorrectionPolicySelection
      || Boolean(selectedSpecialBatchId && appliedSpecialBatchId && selectedSpecialBatchId === appliedSpecialBatchId);
    if (
      specialCorrectionEnabled
      && (!appliedSpecialCorrectionSummary?.rows?.length || !selectedSpecialSourceIsApplied)
    ) {
      toast.error('Apply Special Correction ก่อนออก Fire Order');
      return;
    }
    const chargeKey = snapshot?.controls?.selectedTableKey || computationModel.controls?.selectedTableKey || '';
    const chargeValue = snapshot?.controls?.charge || computationModel.selectedTable?.charge || '';
    if (!chargeKey || !chargeValue) {
      toast.error('เลือก CHG ก่อนออก Fire Order');
      return;
    }
    const saved = await computationModel.saveSetup?.();
    if (!saved?.ok) {
      toast.error(saved?.error?.response?.data?.error || saved?.error?.message || 'บันทึก Fire Mission Processing link ไม่ได้');
      return;
    }
    await onScenarioChanged?.();
    const specialCorrectionFireData = specialCorrectionEnabled
      ? buildSpecialCorrectionFireDataSnapshot({
        summary: appliedSpecialCorrectionSummary,
        appliedCorrection: appliedSpecialCorrection,
        activeMission,
        firingUnit: hubActiveUnit,
        computationSnapshot: snapshot,
      })
      : null;
    onOpenFireOrderIssue?.({
      ...(snapshot || {}),
      ...(specialCorrectionFireData ? { specialCorrectionFireData } : {}),
      controls: {
        ...(snapshot?.controls || {}),
        specialCorrectionEnabled: Boolean(specialCorrectionContextKey && specialCorrectionEnabled),
        ...(specialCorrectionFireData?.batchId ? { specialCorrectionBatchId: specialCorrectionFireData.batchId } : {}),
      },
    });
  };

  const activePreviewMode = isM17AdjustFirePreviewAvailable ? hubPreviewMode : 'chart';

  const previewModeSwitch = isM17AdjustFirePreviewAvailable ? (
    <div className="hub-preview-mode-toggle" role="group" aria-label="Preview mode">
      <button
        type="button"
        className={activePreviewMode === 'chart' ? 'is-active' : ''}
        onClick={() => setHubPreviewMode('chart')}
      >
        Chart
      </button>
      <button
        type="button"
        className={activePreviewMode === 'm17-adjust' ? 'is-active' : ''}
        onClick={() => setHubPreviewMode('m17-adjust')}
        disabled={!activeMission?.id}
      >
        M17
      </button>
    </div>
  ) : null;

  const m17RecordAction = isM17AdjustFirePreviewAvailable ? (
    <button
      type="button"
      className="hub-panel-action hub-preview-record-btn"
      onClick={() => {
        if (!activeMission) return;
        (onStartM17Adjustment || onStartAdjustment)?.(activeMission);
      }}
      disabled={!activeMission?.id}
      title="บันทึกผลการยิง"
    >
      <ClipboardList size={12} strokeWidth={2} />
      <span>บันทึกผลการยิง</span>
    </button>
  ) : null;

  const tpq36RecordAction = isTpq36AdjustFirePreviewAvailable ? (
    <button
      type="button"
      className="hub-panel-action hub-preview-record-btn"
      onClick={() => {
        if (!activeMission) return;
        (onStartTpq36Adjustment || onStartAdjustment)?.(activeMission);
      }}
      disabled={!activeMission?.id}
      title="บันทึกผลการยิง AN/TPQ-36"
    >
      <ClipboardList size={12} strokeWidth={2} />
      <span>บันทึกผลการยิง</span>
    </button>
  ) : null;

  const hubSafetyHeaderGun = conductSafetyRuntime.gun;
  const hubSafetyHeaderPointKey = hubSafetyHeaderGun?.firingPointId
    || hubSafetyPointId
    || (hubSafetyUnit?.id ? `unit:${hubSafetyUnit.id}` : '');
  const hubSafetyHeaderSavedCharge = (hubSafetyHeaderPointKey && scenario?.safetyConfig?.formationChargeByPoint?.[hubSafetyHeaderPointKey])
    || scenario?.safetyConfig?.formationCharge
    || '';
  const hubSafetyHeaderCharge = hubSafetyPrimaryCharge || hubSafetyHeaderSavedCharge;
  const hubSafetyHeaderAolResolution = useMemo(() => (
    resolveSafetyPointAol(hubSafetyHeaderGun, scenario?.safetyConfig?.corners || [], scenario?.safetyConfig)
  ), [hubSafetyHeaderGun, scenario?.safetyConfig]);
  const hubSafetyHeaderGtlMode = hubSafetyHeaderAolResolution.mode || 'auto';
  const hubSafetyHeaderAol = hubSafetyHeaderAolResolution.activeAol ?? hubSafetyHeaderGun?.azimuthOfLay ?? null;
  useEffect(() => {
    const draftSource = hubSafetyHeaderAolResolution.manualAol ?? hubSafetyHeaderAol ?? '';
    setHubSafetyManualGtlDraft(draftSource === '' || draftSource == null ? '' : formatHubMils(draftSource));
  }, [hubSafetyHeaderPointKey, hubSafetyHeaderGtlMode, hubSafetyHeaderAolResolution.manualAol, hubSafetyHeaderAol]);
  const handleHubSafetyHeaderChargeChange = (event) => {
    const value = event.target.value;
    const nextByPoint = {
      ...(scenario?.safetyConfig?.formationChargeByPoint || {}),
      ...(hubSafetyHeaderPointKey ? { [hubSafetyHeaderPointKey]: value } : {}),
    };
    updateSafetyConfig({
      ...stripSafetyTransient(scenario?.safetyConfig),
      formationCharge: value,
      formationChargeByPoint: nextByPoint,
    });
  };
  const persistHubSafetyGtlSource = useCallback(async ({ mode, manualValue = null }) => {
    if (!hubSafetyHeaderGun || !hubSafetyHeaderPointKey) {
      toast.error('เลือก Firing Point ก่อน');
      return;
    }
    const nextMode = mode === 'manual' ? 'manual' : 'auto';
    const roundedManual = nextMode === 'manual' ? parseManualSafetyAol(manualValue) : null;
    if (nextMode === 'manual' && roundedManual == null) {
      toast.error('AOL manual ไม่ถูกต้อง');
      return;
    }
    const nextAol = nextMode === 'manual' ? roundedManual : hubSafetyHeaderAolResolution.autoAol;
    if (nextAol == null) {
      toast.error('INVALID GTL');
      return;
    }
    const nextModeByPoint = {
      ...(scenario?.safetyConfig?.gtlModeByPoint || {}),
      [hubSafetyHeaderPointKey]: nextMode,
    };
    const nextManualByPoint = {
      ...(scenario?.safetyConfig?.manualGtlAolByPoint || {}),
    };
    if (nextMode === 'manual') {
      nextManualByPoint[hubSafetyHeaderPointKey] = roundedManual;
    }
    setHubSafetyManualGtlDraft(formatHubMils(nextAol));
    setConductSafetyDiagram(null);
    try {
      if (hubSafetyHeaderGun?.id && hubSafetyHeaderGun?.firingPointId) {
        await api.put(`/firing-units/${hubSafetyHeaderGun.id}/active-firing-point`, {
          firingPointId: hubSafetyHeaderGun.firingPointId,
          azimuthOfLay: nextAol,
          deflection: hubSafetyHeaderGun.deflection ?? 4400,
        });
      }
      await updateSafetyConfig({
        ...stripSafetyTransient(scenario?.safetyConfig),
        corners: Array.isArray(scenario?.safetyConfig?.corners) ? scenario.safetyConfig.corners.slice(0, 4) : [],
        gunId: hubSafetyHeaderGun?.id || hubSafetyUnit?.id || '',
        firingPointId: hubSafetyHeaderPointKey,
        diagram: null,
        gtlModeByPoint: nextModeByPoint,
        manualGtlAolByPoint: nextManualByPoint,
      }, { silent: false });
      toast.success(`AOL ${formatHubMils(nextAol)} · ${nextMode.toUpperCase()}`);
      await onScenarioChanged?.();
    } catch (error) {
      toast.error(error?.response?.data?.error || error?.message || 'บันทึก AOL/GTL ไม่สำเร็จ');
    }
  }, [
    hubSafetyHeaderAolResolution.autoAol,
    hubSafetyHeaderGun,
    hubSafetyHeaderPointKey,
    hubSafetyUnit?.id,
    onScenarioChanged,
    scenario?.safetyConfig,
    updateSafetyConfig,
  ]);
  const handleHubSafetyGtlModeChange = (mode) => {
    if (mode === 'manual') {
      const seed = parseManualSafetyAol(hubSafetyManualGtlDraft)
        ?? hubSafetyHeaderAol
        ?? hubSafetyHeaderAolResolution.autoAol
        ?? hubSafetyHeaderGun?.azimuthOfLay;
      persistHubSafetyGtlSource({ mode: 'manual', manualValue: seed });
      return;
    }
    persistHubSafetyGtlSource({ mode: 'auto' });
  };
  const commitHubSafetyManualGtl = () => {
    if (hubSafetyHeaderGtlMode !== 'manual') return;
    persistHubSafetyGtlSource({ mode: 'manual', manualValue: hubSafetyManualGtlDraft });
  };
  const safetyDetailHeaderContent = (
    <div className="flex min-w-0 items-center gap-3 overflow-x-auto whitespace-nowrap">
      <span className="shrink-0 font-condensed text-label tracking-widest uppercase text-fdc-yellow">
        ▶ SAFETY
      </span>
      {hubSafetyHeaderGun ? (
        <>
          <span className="shrink-0">
            <span className="text-fdc-muted">Location :</span>{' '}
            <span className="text-fdc-lime">{hubSafetyHeaderGun.firingPointName || formatFiringUnitName(hubSafetyHeaderGun, '—')}</span>
          </span>
          <span className="shrink-0">
            <span className="text-fdc-muted">Grid :</span>{' '}
            <span className="font-numeric text-fdc-amber">{hubSafetyHeaderGun.easting ?? '—'} {hubSafetyHeaderGun.northing ?? '—'}</span>
          </span>
          <span className="shrink-0">
            <span className="text-fdc-muted">Alt :</span>{' '}
            <span className="font-numeric text-fdc-amber">{hubSafetyHeaderGun.altitude ?? '—'}</span>
          </span>
          <label htmlFor="hub-safety-header-charge" className="shrink-0 text-fdc-muted">
            CHG :
          </label>
          <select
            id="hub-safety-header-charge"
            value={hubSafetyHeaderCharge}
            onChange={handleHubSafetyHeaderChargeChange}
            className="h-6 min-w-[88px] shrink-0 border border-lime-300/30 bg-black/55 px-2 font-numeric text-label font-bold uppercase tracking-wide text-fdc-amber outline-none focus:border-lime-300/70"
          >
            <option value="">—</option>
            {CHARGES.map(charge => (
              <option key={charge} value={charge}>{charge}</option>
            ))}
          </select>
          <span className="shrink-0">
            <span className="text-fdc-muted">AOL :</span>{' '}
            {hubSafetyHeaderGtlMode === 'manual' ? (
              <input
                type="text"
                inputMode="numeric"
                value={hubSafetyManualGtlDraft}
                onChange={event => setHubSafetyManualGtlDraft(event.target.value)}
                onBlur={commitHubSafetyManualGtl}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') event.currentTarget.blur();
                }}
                className="h-6 w-16 border border-amber-300/35 bg-black/55 px-1.5 text-center font-numeric text-label font-bold text-fdc-amber outline-none focus:border-amber-200"
              />
            ) : (
              <span className="font-numeric text-fdc-amber">{formatHubMils(hubSafetyHeaderAol)}</span>
            )}
          </span>
          <button
            type="button"
            onClick={() => handleHubSafetyGtlModeChange('auto')}
            className={`h-6 shrink-0 border px-2 font-numeric text-micro font-bold uppercase tracking-widest ${
              hubSafetyHeaderGtlMode === 'auto'
                ? 'border-lime-300/65 bg-lime-400/15 text-fdc-lime'
                : 'border-gray-700 bg-black/40 text-fdc-muted hover:border-lime-300/45'
            }`}
          >
            AUTO
          </button>
          <button
            type="button"
            onClick={() => handleHubSafetyGtlModeChange('manual')}
            className={`h-6 shrink-0 border px-2 font-numeric text-micro font-bold uppercase tracking-widest ${
              hubSafetyHeaderGtlMode === 'manual'
                ? 'border-amber-300/70 bg-amber-400/15 text-fdc-amber'
                : 'border-gray-700 bg-black/40 text-fdc-muted hover:border-amber-300/45'
            }`}
          >
            MANUAL
          </button>
        </>
      ) : null}
    </div>
  );

  return (
    <>
      {!observerMode && (
        <Modal
          open={Boolean(detailMission || summaryPosition)}
          onClose={() => {
            if (summaryPositionId != null) setSummaryPositionId(null);
            else onCloseCffDetail?.();
          }}
          title={summaryPosition
            ? `รายละเอียด TGT — ${formatHubManualTargetLabel(summaryPosition)}`
            : `TARGET & CFF SUMMARY — ${detailMission ? formatHubCffTargetLabel(detailMission) : ''}`}
          accessible
          panelClassName="hub-summary-modal"
          bodyClassName="hub-summary-modal-body"
        >
          {summaryPosition ? (
            <div className="hub-target-summary-content hub-position-summary">
              <dl className="hub-position-summary-fields">
                <div><dt>ชื่อ / หมายเลข</dt><dd>{formatHubManualTargetLabel(summaryPosition)}</dd></div>
                <div><dt>รายละเอียด</dt><dd>{formatHubManualTargetDescription(summaryPosition) || '—'}</dd></div>
                <div><dt>พิกัด</dt><dd className="font-numeric">{formatHubPositionGrid(summaryPosition)}</dd></div>
                <div><dt>ความสูง</dt><dd className="font-numeric">{formatHubPositionAltitude(summaryPosition)}</dd></div>
              </dl>
              <p className="hub-position-summary-note">รายการนี้ไม่มีข้อมูล CFF — แสดงรายละเอียดแบบอ่านอย่างเดียว</p>
            </div>
          ) : detailMission && (
            <TargetSummary
              activeMission={detailMission}
              scenario={scenario}
              editing={editingCff}
              saving={savingCff}
              editForm={cffEditForm}
              setEditForm={setCffEditForm}
              onEdit={onEditCff}
              onCancel={onCancelCff}
              onSave={onSaveCff}
              onSaveRound={(mission) => {
                if (activeAdjustFireMethod === ADJUST_FIRE_METHOD_M17) {
                  (onStartM17Adjustment || onStartAdjustment)?.(mission);
                  return;
                }
                if (activeAdjustFireMethod === ADJUST_FIRE_METHOD_TPQ36) {
                  (onStartTpq36Adjustment || onStartAdjustment)?.(mission);
                  return;
                }
                onStartAdjustment?.(mission);
              }}
              canEdit={canEditActiveCff}
              canSaveRound={canRecordActiveCff}
              embedded
            />
          )}
        </Modal>
      )}
      <div className={`hub-surface no-print ${observerMode ? 'is-observer-mode' : ''}`}>
        <div className="hub-left">
        {observerMode ? (
          <ObserverUnitDetailSection observerMapping={observerMapping} />
        ) : (
          <FiringPointSection
            scenario={scenario}
            activeMission={activeMission}
            orderedPoints={hubOrderedFiringPoints}
            sortedPointIds={hubSortedPointIds}
            setPointOrder={setHubPointOrder}
            persistPointOrder={persistHubPointOrder}
            onHoverFiringPoint={setHoveredHubFiringPointId}
            onEditFiringPoint={(point) => onOpenModal?.('hub-firing-point', { pointId: point?.id || null })}
            onHipShoot={() => onOpenModal?.('hub-hip-shoot')}
            onActivateFiringPoint={handleHubFiringPointActivate}
            onScenarioChanged={onScenarioChanged}
            linkedFiringPointIds={hoveredHubMissionId ? linkedFiringPointIdsForHoveredMission : (activePairSetup ? linkedFiringPointIdsForActiveMission : new Set())}
            selectedFiringPointId={computationFiringPoint?.id || ''}
            activeFiringPointId={hubActiveFiringPoint?.id || ''}
          />
        )}
        <MissionQueueSection
          missions={missions}
          missionQueue={hubMissionQueue}
          targetQueue={observerMode ? hubAllTargetQueue : hubTargetQueueForActiveFiringPoint}
          listMode={hubMissionListMode}
          onListModeChange={setHubMissionListMode}
          activeMissionId={activeMission?.id}
          selectedTargetPositionId={selectedHubManualTargetPositionId}
          onSelectMission={(mission) => {
            if (!observerMode && editingCff && editingMissionId && String(editingMissionId) !== String(mission.id)) {
              if (savingCff || !window.confirm('เปลี่ยนรายการและทิ้งการแก้ไขที่ยังไม่ได้บันทึก?')) return;
              onCancelCff?.();
            }
            setSelectedHubManualTargetPositionId('');
            setSelectedHubPreviewEntityRequest(null);
            setActiveMissionId(mission.id);
          }}
          onSelectTargetPosition={handleSelectTargetPosition}
          onNewMission={onNewMission}
          onOpenDetail={observerMode ? null : (record) => {
            if (isHubManualTargetRecord(record)) {
              setSummaryPositionId(record.position.id);
              return;
            }
            setSummaryPositionId(null);
            setSelectedHubManualTargetPositionId('');
            setSelectedHubPreviewEntityRequest(null);
            onOpenCffDetail?.(record);
          }}
          onDeleteMission={observerMode ? null : onDeleteMission}
          onDeleteTargetPosition={observerMode ? null : handleDeleteTargetPosition}
          onHoverMission={setHoveredHubMissionId}
          onToggleMissionVisibility={handleToggleMissionVisibility}
          onToggleTargetPositionVisibility={observerMode ? null : handleToggleTargetPositionVisibility}
          visibilityBusyMissionId={visibilityBusyMissionId}
          visibilityBusyPositionId={visibilityBusyPositionId}
          visibilityOverrides={visibilityOverrides}
          positionVisibilityOverrides={positionVisibilityOverrides}
          canDelete={!observerMode && ['ADMIN', 'FDO', 'COMPUTER', 'HCO'].includes(user?.role)}
          canDeleteTargetPosition={!observerMode && ['ADMIN', 'FDO', 'HCO'].includes(user?.role)}
          canToggleMissionVisibility={!observerMode}
          canToggleTargetPositionVisibility={!observerMode && ['ADMIN', 'FDO', 'HCO'].includes(user?.role)}
          setupCountByMissionId={setupCountByMissionId}
          highlightedMissionIds={highlightedMissionIdsForPoint}
          emptyLabel="NO CFF"
          targetEmptyLabel={observerMode ? 'NO TARGETS' : hubActiveFiringPoint?.id ? 'NO TARGETS FOR ACTIVE FP' : 'NO ACTIVE FP'}
        />
        <TargetSummary
          activeMission={activeMission}
          scenario={scenario}
          editing={observerMode ? editingCff : editingCff && !detailMission && String(editingMissionId || '') === String(activeMission?.id || '')}
          saving={savingCff}
          editForm={cffEditForm}
          setEditForm={setCffEditForm}
          onEdit={onEditCff}
          onCancel={onCancelCff}
          onSave={onSaveCff}
          onSaveRound={(mission) => {
            if (activeAdjustFireMethod === ADJUST_FIRE_METHOD_M17) {
              (onStartM17Adjustment || onStartAdjustment)?.(mission);
              return;
            }
            if (activeAdjustFireMethod === ADJUST_FIRE_METHOD_TPQ36) {
              (onStartTpq36Adjustment || onStartAdjustment)?.(mission);
              return;
            }
            onStartAdjustment?.(mission);
          }}
          canEdit={canEditActiveCff}
          canSaveRound={canRecordActiveCff}
        />
      </div>

      <div className="hub-center">
        {specialCorrectionEnabled ? (
          <HubSpecialM17Preview
            summary={specialCorrectionSummary}
            workflow={hubSpecialWorkflow || {}}
            onWorkflowChange={{
              setSpecialMode: (mode) => specialCorrectionRef.current?.setSpecialMode?.(mode),
              setLinearInput: (field, value) => specialCorrectionRef.current?.setLinearInput?.(field, value),
              setPlotMode: (mode) => specialCorrectionRef.current?.setPlotMode?.(mode),
              setSpecialSheafBurst: (gun, burst) => specialCorrectionRef.current?.setSpecialSheafBurst?.(gun, burst),
            }}
            plotMode={specialPlotMode}
            setPlotMode={setSpecialPlotMode}
          />
        ) : (
          activePreviewMode === 'm17-adjust' ? (
            <HubPanel
              title="M17 ADJUST FIRING"
              icon={BarChart3}
              className="hub-chart-panel"
              headerAddon={previewModeSwitch}
              headerActions={m17RecordAction}
            >
              <M17AdjustFiringPanel
                projection={m17AdjustProjection}
                loading={m17AdjustLoading}
                error={m17AdjustError}
              />
            </HubPanel>
          ) : (
            <ChartPreview
              scenario={scenario}
              activeMissionId={activeMission?.id}
              selectedGunId={hubSafetyUnit?.id || ''}
              selectedFiringPointId={hubSafetyPointId}
              primaryCharge={hubSafetyPrimaryCharge}
              primaryRangeKContext={primaryRangeKContext}
              fpIndexById={hubFiringPointIndexById}
              cffIndexByMissionId={hubCffIndexByMissionId}
              highlightedFiringPointId={hoveredHubFiringPointId}
              highlightedMissionId={hoveredHubMissionId}
              linkedHighlightedFiringPointIds={hoveredHubMissionId ? [...linkedFiringPointIdsForHoveredMission] : []}
              linkedHighlightedMissionIds={[...highlightedMissionIdsForPoint]}
              selectedPreviewEntityRequest={selectedHubPreviewEntityRequest}
              onSelectedPreviewEntityHandled={() => setSelectedHubPreviewEntityRequest(null)}
              onSelectedPreviewEntityChange={handleHubPreviewEntityChange}
              onDeleteMission={observerMode ? null : onDeleteMission}
              onEditMission={observerMode ? null : onEditCff}
              tpq36Projection={isTpq36AdjustFirePreviewAvailable ? tpq36AdjustProjection : null}
              tpq36Loading={isTpq36AdjustFirePreviewAvailable && tpq36AdjustLoading}
              tpq36Error={isTpq36AdjustFirePreviewAvailable ? tpq36AdjustError : ''}
              headerActions={tpq36RecordAction}
              onOpenChart={() => onOpenModal('chart', {
                chartMode: 'hub-preview',
                activeMissionId: activeMission?.id || '',
                selectedGunId: hubSafetyUnit?.id || '',
                selectedFiringPointId: hubSafetyPointId,
                primaryCharge: hubSafetyPrimaryCharge,
                safetyCorners: conductSafetyRuntime.corners || [],
                safetyDiagram: conductSafetyRuntime.diagram || null,
                safetyPreviewViewportKey: JSON.stringify({
                  scenarioId: scenario?.id || '',
                  activeMissionId: activeMission?.id || '',
                  selectedGunId: hubSafetyUnit?.id || '',
                  selectedFiringPointId: hubSafetyPointId,
                  primaryCharge: hubSafetyPrimaryCharge,
                  firingPointCount: scenario?.firingPoints?.length || 0,
                  missionCount: missions?.length || 0,
                  positions: (scenario?.positions || []).map((position) => [
                    String(position.id || ''),
                    Math.round(Number(position.easting) || 0),
                    Math.round(Number(position.northing) || 0),
                    position.visible === false ? 0 : 1,
                  ]),
                  corners: (conductSafetyRuntime.corners || []).map((corner) => [
                    Math.round(Number(corner.easting) || 0),
                    Math.round(Number(corner.northing) || 0),
                  ]),
                }),
                fpIndexById: hubFiringPointIndexById,
                cffIndexByMissionId: hubCffIndexByMissionId,
                selectedPreviewEntityRequest: buildHubSelectedPositionRequest(selectedHubManualTargetPositionId),
                tpq36Projection: isTpq36AdjustFirePreviewAvailable ? tpq36AdjustProjection : null,
              })}
              previewModeSwitch={previewModeSwitch}
            />
          )
        )}
        {!observerMode && (
          selectedHubManualTargetPosition && hubActiveFiringPoint ? (
            <HubManualChartDataPanel
              chartData={hubManualChartData}
              processingStateClass={primaryComputationStateClass}
            />
          ) : (
            <PrimaryComputation
              model={computationModel}
              activeMission={computationActiveMission}
              linkManagement={processingLinkManagement}
              onFiringUnitChange={handleHubComputationFiringUnitChange}
              onOpenCompute={async (options = {}) => {
                if (!activePairFireOrder) await computationModel.saveSetup?.();
                const issuedComputationSnapshot = activePairFireOrder?.computationSnapshot || computationActiveMission?.fireOrder?.computationSnapshot || null;
                const detailSnapshot = activePairFireOrder
                  ? (issuedComputationSnapshot || computationModel.issueSnapshot)
                  : computationModel.issueSnapshot;
                if (options?.initialFocus === 'precision-registration') {
                  onOpenModal('compute', {
                    snapshot: detailSnapshot,
                    initialFocus: 'precision-registration',
                    onRegistrationCorrectionSaved: (correction) => {
                      if (!correction?.id) return;
                      if (
                        correction.sourceMissionId
                        && activeMission?.id
                        && String(correction.sourceMissionId) !== String(activeMission.id)
                      ) {
                        return;
                      }
                      computationModel.controls.setSelectedRegistrationCorrectionId(String(correction.id));
                    },
                  });
                  return;
                }
                onOpenModal('compute', detailSnapshot);
              }}
              onOpenWorksheet={() => onOpenWorksheet?.(hubActiveFiringPoint?.id || '')}
              onOpenFireOrder={openHubFireOrder}
              onDeleteFireOrder={handleHubDeleteFireOrder}
              deletingFireOrder={deletingFireOrder}
              specialCorrectionEnabled={specialCorrectionEnabled}
              onSpecialCorrectionToggle={setSpecialCorrectionEnabled}
              specialCorrectionSummary={specialCorrectionSummary}
              specialCorrectionAppliedSummary={appliedSpecialCorrectionSummary}
              specialCorrectionIssuedSummary={issuedSpecialCorrectionSummary}
              specialCorrectionWorkflow={hubSpecialWorkflow}
              hasActiveFiringPoint={Boolean(hubActiveFiringPoint?.id)}
              processingStateClass={primaryComputationStateClass}
              isPrecisionRegistrationWorkflow={activeMissionIsPrecisionRegistration}
              activeAdjustFireMethod={activeAdjustFireMethod}
              onSetupChanged={onScenarioChanged}
            />
          )
        )}
      </div>

      {!observerMode && (
      <div className="hub-right">
        <CorrectionPanel
          model={computationModel}
          scenario={scenario}
          missions={missions}
          activeMission={activeMission}
          records={effectiveMetRecords}
          activeRecord={activeMetRecord}
          onMetRecordsChanged={onMetRecordsChanged}
          onScenarioChanged={onScenarioChanged}
          onPrimaryMetRecordSaved={(record) => {
            if (!record?.id) return;
            setOptimisticPrimaryMetRecords((prev) => [record, ...prev.filter((item) => item.id !== record.id)]);
          }}
          onPrimaryMetRecordsDeleted={(ids) => {
            const deleteIds = new Set(ids || []);
            setOptimisticPrimaryMetRecords((prev) => prev.filter((item) => !deleteIds.has(item.id)));
          }}
          onOpenCorrectionDetail={onOpenCorrectionDetail}
          specialCorrectionEnabled={specialCorrectionEnabled}
          specialCorrectionSummary={specialCorrectionSummary}
          specialCorrectionWorkflow={hubSpecialWorkflow}
          computingSpecialCorrection={computingHubSpecial}
          applyingSpecialCorrection={applyingHubSpecial}
          specialCorrectionFireOrderIssued={Boolean(activePairFireOrder)}
          onSpecialWorkflowChange={{
            setCorrectionSourceMode: (value) => specialCorrectionRef.current?.setCorrectionSourceMode?.(value),
            setMetCorrectionSubtype: (value) => specialCorrectionRef.current?.setMetCorrectionSubtype?.(value),
            setSelectedSpecialRegCorrId: (value) => specialCorrectionRef.current?.setSelectedSpecialRegCorrId?.(value),
            setMetVeMetMsgId: (value) => specialCorrectionRef.current?.setMetVeMetMsgId?.(value),
            setSelectedRegCorrId: (value) => specialCorrectionRef.current?.setSelectedRegCorrId?.(value),
            setSelectedConcurrentRecordId: (value) => specialCorrectionRef.current?.setSelectedConcurrentRecordId?.(value),
            setSubMetMsgId: (value) => specialCorrectionRef.current?.setSubMetMsgId?.(value),
            setSubPropTemp: (gun, value) => specialCorrectionRef.current?.setSubPropTemp?.(gun, value),
            openConcurrentWorksheet: () => specialCorrectionRef.current?.openConcurrentWorksheet?.(),
          }}
          onOpenSpecialSetup={(gun = null) => specialCorrectionRef.current?.openSetup?.(gun)}
          onSpecialCorrectionCompute={async () => {
            if (!specialCorrectionRef.current?.computeAndSave) return;
            setComputingHubSpecial(true);
            try {
              await specialCorrectionRef.current.computeAndSave();
            } finally {
              setComputingHubSpecial(false);
            }
          }}
          onSpecialCorrectionApply={async () => {
            if (activePairFireOrder) {
              toast.error('Fire Order issued. Fire Data cannot be modified.');
              return;
            }
            if (!specialCorrectionRef.current?.applyCurrentBatch) return;
            setApplyingHubSpecial(true);
            try {
              const applied = await specialCorrectionRef.current.applyCurrentBatch();
              if (applied) await onScenarioChanged?.();
            } finally {
              setApplyingHubSpecial(false);
            }
          }}
        />
        <SafetyTSummary
          scenario={scenario}
          selectedGunId={hubSafetyUnit?.id || ''}
          selectedFiringPointId={hubSafetyPointId}
          primaryCharge={hubSafetyPrimaryCharge}
          primaryRangeKContext={primaryRangeKContext}
          preferPrimaryCharge
          fireSolution={safetyFireSolution}
          onOpenDetail={() => setShowSafetyDetail(true)}
          onConductSafetyArea={openConductSafetyArea}
        />
        <GunlineStatusPanel
          scenarioId={scenario?.id || ''}
          firingUnitId={hubSafetyUnit?.id || ''}
          missionId={activeMission?.id || ''}
          socket={socket}
        />
      </div>
      )}
      </div>

      <Modal
        open={showSafetyDetail}
        onClose={() => setShowSafetyDetail(false)}
        title="SAFETY"
        headerContent={safetyDetailHeaderContent}
        variant="hud-center"
        panelClassName="w-[90vw] max-w-none h-[90vh]"
      >
        <div className="h-full min-h-0 overflow-hidden">
          <SafetyPanel
            selectedGunId={hubSafetyUnit?.id || ''}
            selectedFiringPointId={hubSafetyPointId}
            primaryCharge={hubSafetyPrimaryCharge}
            primaryRangeKContext={primaryRangeKContext}
            preferPrimaryCharge
            fireSolution={safetyFireSolution}
            showFormationHeader={false}
          />
        </div>
      </Modal>

      <Modal
        open={showConductSafetyArea}
        onClose={() => setShowConductSafetyArea(false)}
        title="CONDUCT SAFETY AREA"
        variant="hud-center"
        panelClassName="w-[90vw] max-w-none h-[90vh]"
      >
        <div className="hub-conduct-safety-modal">
          <div className="hub-conduct-safety-toolbar">
            <div className="hub-conduct-safety-meta">
              <span>POINTS</span>
              <strong>{conductSafetyCorners.length}/4</strong>
              <span>FP</span>
              <strong>{conductSafetyRuntime.gun?.firingPointName || conductSafetyRuntime.gun?.shortName || conductSafetyRuntime.gun?.unitName || '—'}</strong>
            </div>
            <button
              type="button"
              className="hub-conduct-safety-reset"
              onClick={handleConductSafetyReset}
              disabled={conductSafetyCorners.length === 0 && !conductSafetyDiagram}
            >
              Reset Safety Area
            </button>
          </div>
          <div className="hub-conduct-safety-chart">
            <FiringChart
              safetyMode
              safetyPreviewMode
              safetyCorners={conductSafetyCorners}
              onSafetyCornerClick={handleConductSafetyCornerClick}
              safetyDiagram={conductSafetyDiagram}
              safetyPreviewFpIndexById={hubFiringPointIndexById}
              safetyPreviewCffIndexByMissionId={hubCffIndexByMissionId}
              safetyPreviewHighlightedFiringPointId={hoveredHubFiringPointId}
              safetyPreviewHighlightedMissionId={hoveredHubMissionId}
              safetyPreviewActiveMissionId={activeMission?.id}
              onDeleteMission={onDeleteMission}
            />
          </div>
        </div>
      </Modal>

      {specialCorrectionEnabled && (
        <div className="hidden">
          <SpecialCorrectionPanel
            ref={specialCorrectionRef}
            metRecords={metRecords}
            onRecordsChanged={onMetRecordsChanged}
            firingSheets={firingSheets}
            onSheetsChanged={onFiringSheetsChanged}
            onWorkflowStateChange={setHubSpecialWorkflow}
            activeFiringPointId={hubActiveFiringPoint?.id || ''}
            primaryCharge={computationModel.selectedTable?.charge || activeMission?.computedData?.config?.charge || activeMission?.computedData?.charge || ''}
            primaryFiringConditions={specialPrimaryFiringConditions}
          />
        </div>
      )}
    </>
  );
}

const DUAL_BLANK_CONTEXT = { unitId: '', firingPointId: '', missionId: '', targetPositionId: '', listMode: 'cff', primaryCharge: '' };
const DUAL_CHART_ENTITY_TYPES = ['OB', 'GP', 'OP', 'KP', 'TARGET', 'TGT', 'FP'];

function dualSelectionKey(scenarioId, userId) {
  return scenarioId && userId ? `fdc-dual-active-fp:${scenarioId}:${userId}` : null;
}

function dualSelectionScope(scenario, user) {
  const ready = Array.isArray(scenario?.firingUnits) && Array.isArray(scenario?.firingPoints);
  return `${scenario?.id || ''}:${user?.id || ''}:${ready ? 'ready' : 'pending'}`;
}

function validateDualSelections(selections, scenario) {
  const units = scenario?.firingUnits || [];
  const points = scenario?.firingPoints || [];
  const validateSide = (side) => {
    const selected = selections?.[side] || {};
    const unit = units.find((item) => String(item.id) === String(selected.unitId || ''));
    const point = points.find((item) => String(item.id) === String(selected.firingPointId || ''));
    return {
      unitId: unit?.id || '',
      firingPointId: unit && point ? point.id : '',
    };
  };
  const left = validateSide('left');
  const right = validateSide('right');
  return { left, right };
}

function restoreDualContexts(scenario, user) {
  const ready = Array.isArray(scenario?.firingUnits) && Array.isArray(scenario?.firingPoints);
  const key = ready ? dualSelectionKey(scenario?.id, user?.id) : null;
  let stored = null;
  if (key) {
    try {
      stored = JSON.parse(window.localStorage.getItem(key) || 'null');
    } catch {
      stored = null;
    }
  }
  const valid = validateDualSelections(stored, scenario);
  return {
    scope: dualSelectionScope(scenario, user),
    left: { ...DUAL_BLANK_CONTEXT, ...valid.left },
    right: { ...DUAL_BLANK_CONTEXT, ...valid.right },
  };
}

function DualFiringUnitSelect({
  side,
  scenario,
  firingUnitId,
  onFiringUnitChange,
}) {
  const units = scenario?.firingUnits || [];

  return (
    <label className={`hub-dual-unit-select hub-dual-unit-select-${side}`}>
      <span className="sr-only">Firing Unit</span>
      <select aria-label={`${side.toUpperCase()} Firing Unit`} value={firingUnitId || ''} onChange={(event) => onFiringUnitChange(event.target.value)}>
        <option value="">—</option>
        {units.map((unit) => (
          <option key={unit.id} value={unit.id}>
            {formatFiringUnitName(unit, unit.id)}
          </option>
        ))}
      </select>
    </label>
  );
}

function DualFiringPointPanel({ side, scenario, firingUnitId, firingPointId, onFiringPointChange, onEditFiringPoint, onAddFiringPoint, onHipShoot }) {
  const units = scenario?.firingUnits || [];
  const points = scenario?.firingPoints || [];
  const selectedUnit = units.find((unit) => String(unit.id) === String(firingUnitId || '')) || null;
  const pointNumberById = new Map(points.map((point, index) => [String(point.id), index + 1]));
  const headerActions = (
    <>
      <button type="button" className="hub-panel-action hub-dual-fp-action" onClick={onAddFiringPoint} disabled={!selectedUnit} title="Add firing point to this unit">
        <Plus size={12} strokeWidth={2.3} /><span>+FP</span>
      </button>
      <button type="button" className="hub-panel-action hub-dual-fp-action" onClick={onHipShoot} disabled={!selectedUnit} title="Create a Hip Shoot firing point for this unit">
        <Crosshair size={12} strokeWidth={2} /><span>HIP SHOOT</span>
      </button>
    </>
  );

  return (
    <HubPanel title="FIRING POINT" icon={Crosshair} className={`hub-dual-fp-panel is-${side}`} headerActions={headerActions}>
      {points.length ? (
        <div className="hub-dual-fp-list">
          {points.map((point) => {
            const selected = String(firingPointId || '') === String(point.id);
            return (
              <div key={point.id} className={`hub-firing-point-row hub-dual-fp-row ${selected ? 'is-dual-active' : ''}`}>
                <div className="hub-firing-point-copy">
                  <div className="hub-firing-point-main">
                    <span className="hub-record-index">{pointNumberById.get(String(point.id))}.</span>
                    <span className="hub-firing-point-call">{point.name || point.callSign || `FP ${point.id}`}</span>
                  </div>
                  <div className="hub-firing-point-data">
                    <span>{formatHubPointGrid(point)}</span>
                    <span>ALT {valueOrDash(point.altitude)}</span>
                    <span>AOL {formatHubMils(pointLayValue(point, 'azimuthOfLay'))}</span>
                    <span>DF {formatHubMils(pointLayValue(point, 'deflection'))}</span>
                  </div>
                </div>
                <div className="hub-firing-point-actions">
                  <button type="button" onClick={() => onEditFiringPoint(point)}>EDIT</button>
                  <button type="button" className={selected ? 'active' : ''} aria-pressed={selected} disabled={!selectedUnit} onClick={() => onFiringPointChange(point)}>ACTIVE</button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="hub-dual-empty">NO FIRING POINTS</div>
      )}
    </HubPanel>
  );
}

function HubDualSideWorkspace({
  side,
  scenario,
  user,
  missions,
  metRecords,
  context,
  onContextChange,
  onActivateFiringPoint,
  onNewMission,
  onOpenModal,
  onOpenFireOrderIssue,
  onDeleteFireOrder,
  onScenarioChanged,
  onOpenWorksheet,
  onActivateSide,
}) {
  const [detailMission, setDetailMission] = useState(null);
  const [showSafetyDetail, setShowSafetyDetail] = useState(false);
  const [localSafetyExecution, setLocalSafetyExecution] = useState(null);
  const safetyAutoAttemptRef = useRef('');
  const safetyAutoFailedRef = useRef('');
  const safetyAutoContextRef = useRef('');
  const safetyAutoInputsRef = useRef(null);
  const safetyAutoMountedRef = useRef(false);
  const units = scenario?.firingUnits || [];
  const unit = units.find((item) => String(item.id) === String(context.unitId || '')) || null;
  const firingPoint = (scenario?.firingPoints || []).find((point) => (
    String(point.id) === String(context.firingPointId || '')
  )) || null;
  const pairedFiringPoint = firingPoint && unit
    ? { ...firingPoint, firingUnitId: unit.id }
    : firingPoint;
  const mission = (missions || []).find((item) => String(item.id) === String(context.missionId || '')) || null;
  const setupRows = scenario?.missionFiringPointSetups || [];
  const activeSetup = mission && firingPoint
    ? getMissionSetups(setupRows, mission.id).find((setup) => String(setup.firingPointId) === String(firingPoint.id))
      || getMissionSetups(mission.firingPointSetups || [], mission.id).find((setup) => String(setup.firingPointId) === String(firingPoint.id))
      || null
    : null;
  const pairFireOrder = mission && firingPoint
    ? getIssuedFireOrderForFiringPoint(mission, firingPoint.id, setupRows)
    : null;
  const missionForSide = mission && unit
    ? {
      ...mission,
      cff: { ...mission.cff, firingUnit: unit },
      fireOrder: pairFireOrder || null,
    }
    : mission ? { ...mission, fireOrder: pairFireOrder || null } : null;
  const computationModel = useMissionComputation({
    scenario,
    activeMission: missionForSide,
    metRecords,
    activeFiringPoint: pairedFiringPoint,
    activeSetup,
  });
  const primaryRangeKContext = useMemo(() => buildPrimaryRangeKContext(computationModel), [computationModel]);
  const fireSolution = useMemo(() => ({
    charge: computationModel.selectedTable?.charge || '',
    deflectionToFire: computationModel.values?.deflectionToFire ?? null,
    qe: computationModel.values?.qe ?? null,
  }), [computationModel.selectedTable?.charge, computationModel.values?.deflectionToFire, computationModel.values?.qe]);
  const primaryCharge = computationModel.selectedTable?.charge || '';
  const safetyRuntime = useMemo(() => getSafetyTRuntime({
    scenario,
    selectedGunId: unit?.id || '',
    selectedFiringPointId: firingPoint?.id || '',
    primaryCharge,
    primaryRangeKContext,
    preferPrimaryCharge: true,
    fallbackToFirst: false,
    blockExecutionOverride: localSafetyExecution,
  }), [firingPoint?.id, localSafetyExecution, primaryCharge, primaryRangeKContext, scenario, unit?.id]);
  const safetyExecutionContextKey = unit?.id
    && firingPoint?.id
    && primaryCharge
    && safetyRuntime.currentBlockSignature
    ? [
      scenario?.id || '',
      unit.id,
      firingPoint.id,
      primaryCharge,
      safetyRuntime.currentBlockSignature,
    ].join('|')
    : '';
  const safetyAutoExecuteKey = safetyExecutionContextKey
    && safetyRuntime.canExecuteBlock
    && (!safetyRuntime.activeBlockExecution || safetyRuntime.activeBlockExecutionStale)
    ? safetyExecutionContextKey
    : '';
  safetyAutoContextRef.current = safetyExecutionContextKey;
  safetyAutoInputsRef.current = {
    scenario,
    selectedGunId: unit?.id || '',
    selectedFiringPointId: firingPoint?.id || '',
    primaryCharge,
    primaryRangeKContext,
  };
  const firePointKey = firingPoint?.id || '';
  const allMissionRows = useMemo(() => getHubMissionQueue(missions || []), [missions]);
  const sideTargets = useMemo(() => [
    ...allMissionRows.filter((item) => item?.cff && missionHasFireOrderForFiringPoint(item, firePointKey, setupRows)),
    ...buildHubManualTargetRecords(scenario),
  ], [allMissionRows, firePointKey, scenario?.positions, setupRows]);
  const highlightedMissions = useMemo(() => new Set(context.missionId ? [String(context.missionId)] : []), [context.missionId]);
  const sideUnitChange = (nextUnitId) => {
    if (String(nextUnitId || '') === String(context.unitId || '')) return false;
    onContextChange(nextUnitId
      ? { unitId: nextUnitId }
      : { unitId: '', firingPointId: '' });
    return true;
  };
  const handleUnitChange = (nextUnitId) => {
    if (!sideUnitChange(nextUnitId)) return;
    computationModel.controls.setSelectedFiringUnitId(nextUnitId || '');
  };
  const selectMission = (nextMission) => onContextChange({ missionId: nextMission?.id || '', targetPositionId: '' });
  const selectTargetPosition = (position) => onContextChange({ missionId: '', targetPositionId: position?.id || '' });
  const selectedTargetPosition = (scenario?.positions || []).find((position) => (
    String(position.id) === String(context.targetPositionId || '')
  )) || null;

  useEffect(() => {
    if (context.primaryCharge !== primaryCharge) onContextChange({ primaryCharge });
  }, [context.primaryCharge, onContextChange, primaryCharge]);

  useEffect(() => {
    if (context.firingPointId && !firingPoint) onContextChange({ firingPointId: '' });
  }, [context.firingPointId, firingPoint, onContextChange]);

  useEffect(() => {
    safetyAutoMountedRef.current = true;
    return () => {
      safetyAutoMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    safetyAutoAttemptRef.current = '';
    safetyAutoFailedRef.current = '';
    setLocalSafetyExecution(null);
  }, [safetyExecutionContextKey]);

  useEffect(() => {
    if (!safetyAutoExecuteKey) return undefined;
    if (safetyAutoAttemptRef.current === safetyAutoExecuteKey) return undefined;
    if (safetyAutoFailedRef.current === safetyAutoExecuteKey) return undefined;

    const timeout = setTimeout(async () => {
      if (safetyAutoAttemptRef.current === safetyAutoExecuteKey) return;
      if (safetyAutoFailedRef.current === safetyAutoExecuteKey) return;
      safetyAutoAttemptRef.current = safetyAutoExecuteKey;

      try {
        const requestedKey = safetyAutoExecuteKey;
        const result = await executeSafetyBlockSnapshot({
          ...safetyAutoInputsRef.current,
          preferPrimaryCharge: true,
          fallbackToFirst: false,
          persistFormationCharge: false,
          shouldPersistExecution: () => (
            safetyAutoMountedRef.current
            && safetyAutoContextRef.current === requestedKey
          ),
        });
        if (result.aborted) return;
        if (!safetyAutoMountedRef.current || safetyAutoContextRef.current !== safetyAutoExecuteKey) return;
        safetyAutoFailedRef.current = '';
        setLocalSafetyExecution(result.execution);
        Promise.resolve(onScenarioChanged?.()).catch(() => {});
      } catch {
        if (!safetyAutoMountedRef.current || safetyAutoContextRef.current !== safetyAutoExecuteKey) return;
        safetyAutoFailedRef.current = safetyAutoExecuteKey;
      }
    }, 350);

    return () => clearTimeout(timeout);
  }, [onScenarioChanged, safetyAutoExecuteKey]);

  async function handleOpenFireOrder(snapshot) {
    if (!mission?.id || !firingPoint?.id) return;
    const saved = await computationModel.saveSetup?.();
    if (!saved?.ok) {
      toast.error(saved?.error?.response?.data?.error || saved?.error?.message || 'บันทึก Fire Mission Processing link ไม่ได้');
      return;
    }
    await onScenarioChanged?.();
    onOpenFireOrderIssue?.({
      missionId: mission.id,
      firingUnitId: unit?.id || '',
      computationSnapshot: snapshot,
    });
  }

  async function handleOpenCompute(options = {}) {
    if (!pairFireOrder) {
      const saved = await computationModel.saveSetup?.();
      if (!saved?.ok) {
        toast.error(saved?.error?.response?.data?.error || saved?.error?.message || 'บันทึก computation ไม่สำเร็จ');
        return;
      }
    }
    onOpenModal?.('compute', {
      snapshot: pairFireOrder?.computationSnapshot || computationModel.issueSnapshot,
      missionId: mission?.id || '',
      initialFocus: options.initialFocus || null,
      onRegistrationCorrectionSaved: (correction) => {
        if (correction?.id && (!correction.sourceMissionId || String(correction.sourceMissionId) === String(mission?.id))) {
          computationModel.controls.setSelectedRegistrationCorrectionId(String(correction.id));
        }
      },
    });
  }

  const handleDeleteOrder = async () => {
    if (!mission?.id || !firingPoint?.id) return;
    await onDeleteFireOrder?.({ missionId: mission.id, firingPointId: firingPoint.id });
  };

  const sideLabel = side === 'left' ? 'LEFT' : 'RIGHT';

  return (
    <div
      className={`hub-dual-side hub-dual-side-${side}`}
      onPointerDownCapture={() => onActivateSide?.(side)}
      onFocusCapture={() => onActivateSide?.(side)}
    >
      <DualFiringUnitSelect
        side={side}
        scenario={scenario}
        firingUnitId={context.unitId}
        onFiringUnitChange={handleUnitChange}
      />
      <DualFiringPointPanel
        side={side}
        scenario={scenario}
        firingUnitId={context.unitId}
        firingPointId={context.firingPointId}
        onFiringPointChange={(point) => onActivateFiringPoint?.(side, point)}
        onEditFiringPoint={(point) => onOpenModal?.('hub-firing-point', { pointId: point.id, firingUnitId: unit?.id || '', primaryCharge, dualMode: true, dualSide: side })}
        onAddFiringPoint={() => onOpenModal?.('hub-firing-point', { pointId: null, firingUnitId: unit?.id || '', primaryCharge, dualMode: true, dualSide: side })}
        onHipShoot={() => onOpenModal?.('hub-hip-shoot', { firingUnitId: unit?.id || '', primaryCharge, dualMode: true, dualSide: side })}
      />
      <MissionQueueSection
        missions={missions}
        missionQueue={allMissionRows}
        targetQueue={sideTargets}
        listMode={context.listMode || 'cff'}
        onListModeChange={(listMode) => onContextChange({ listMode })}
        activeMissionId={context.missionId}
        selectedTargetPositionId={context.targetPositionId}
        onSelectMission={selectMission}
        onSelectTargetPosition={selectTargetPosition}
        onNewMission={onNewMission}
        onInfo={(record) => setDetailMission(record)}
        emptyLabel="NO CFF"
        targetEmptyLabel={firingPoint ? 'NO TARGETS FOR FP' : 'SELECT FIRING POINT'}
        highlightedMissionIds={highlightedMissions}
        canDelete={false}
        canDeleteTargetPosition={false}
        canToggleMissionVisibility={false}
        canToggleTargetPositionVisibility={false}
        setupCountByMissionId={{}}
      />
      {!firingPoint ? (
        <HubPanel title="PRIMARY COMPUTATION" icon={Crosshair} className="hub-primary-computation-panel">
          <div className="hub-processing-gate hub-primary-target-gate">
            <strong>SELECT FIRING POINT</strong>
            <span>Select a firing point for this DUAL side before computing.</span>
          </div>
        </HubPanel>
      ) : selectedTargetPosition && !mission ? (
        <HubPanel title="PRIMARY COMPUTATION" icon={Crosshair} className="hub-primary-computation-panel">
          <div className="hub-processing-gate hub-primary-target-gate">
            <strong>TARGET POSITION SELECTED</strong>
            <span>Select a CFF to run Mission + Firing Point computation.</span>
          </div>
        </HubPanel>
      ) : (
        <PrimaryComputation
          model={computationModel}
          activeMission={missionForSide}
          linkManagement={null}
          onOpenCompute={handleOpenCompute}
          onOpenWorksheet={() => onOpenWorksheet?.({ missionId: mission?.id || '', firingPointId: firingPoint?.id || '' })}
          onOpenFireOrder={handleOpenFireOrder}
          onDeleteFireOrder={handleDeleteOrder}
          deletingFireOrder={false}
          specialCorrectionEnabled={false}
          onSpecialCorrectionToggle={() => {}}
          specialCorrectionSummary={null}
          specialCorrectionAppliedSummary={null}
          specialCorrectionIssuedSummary={null}
          specialCorrectionWorkflow={null}
          hasActiveFiringPoint={Boolean(firingPoint?.id)}
          processingStateClass={mission?.id && firingPoint?.id ? (pairFireOrder ? 'is-linked-ready' : 'is-setup-needed') : ''}
          isPrecisionRegistrationWorkflow={Boolean(activeSetup?.isPrecisionRegistration)}
          activeAdjustFireMethod={resolveAdjustFireMethodForMission(missionForSide, { activePairSetup: activeSetup })}
          onSetupChanged={onScenarioChanged}
          showWorksheetButton
          showInitialFireDataButton
          showFiringUnitControl={false}
        />
      )}
      <SafetyTSummary
        scenario={scenario}
        selectedGunId={unit?.id || ''}
        selectedFiringPointId={firingPoint?.id || ''}
        primaryCharge={primaryCharge}
        primaryRangeKContext={primaryRangeKContext}
        preferPrimaryCharge
        fireSolution={fireSolution}
        onOpenDetail={() => setShowSafetyDetail(true)}
        showMetadataInHeader
        compact
        blockExecutionOverride={localSafetyExecution}
      />
      <Modal
        open={Boolean(detailMission)}
        onClose={() => setDetailMission(null)}
        title={`${sideLabel} · CFF DETAILS`}
        variant="hud-center"
        panelClassName="w-[min(760px,92vw)] max-h-[86vh]"
      >
        <div className="max-h-[78vh] overflow-auto p-2">
          <TargetSummary
            activeMission={detailMission}
            scenario={scenario}
            editing={false}
            saving={false}
            canEdit={false}
            canSaveRound={false}
          />
        </div>
      </Modal>
      <Modal
        open={showSafetyDetail}
        onClose={() => setShowSafetyDetail(false)}
        title={`${sideLabel} · SAFETY`}
        variant="hud-center"
        panelClassName="w-[90vw] max-w-none h-[90vh]"
      >
        <div className="h-full min-h-0 overflow-hidden">
          <SafetyPanel
            selectedGunId={unit?.id || ''}
            selectedFiringPointId={firingPoint?.id || ''}
            primaryCharge={primaryCharge}
            primaryRangeKContext={primaryRangeKContext}
            preferPrimaryCharge
            fireSolution={fireSolution}
            showFormationHeader={false}
          />
        </div>
      </Modal>
    </div>
  );
}

function HubDualSurface({
  scenario,
  user,
  missions,
  onNewMission,
  onOpenModal,
  onOpenFireOrderIssue,
  onDeleteFireOrder,
  onScenarioChanged,
  onOpenWorksheet,
  metRecords = [],
  onConductSafetyArea = null,
  onFiringSheetsChanged,
}) {
  const { updateSafetyConfig } = useScenario();
  const scope = dualSelectionScope(scenario, user);
  const selectionStorageKey = scope.endsWith(':ready') ? dualSelectionKey(scenario?.id, user?.id) : null;
  const [contexts, setContexts] = useState(() => restoreDualContexts(scenario, user));
  const [focusedSide, setFocusedSide] = useState('left');
  const [showConductSafetyArea, setShowConductSafetyArea] = useState(false);
  const [conductSafetyCorners, setConductSafetyCorners] = useState([]);
  const [conductSafetyDiagram, setConductSafetyDiagram] = useState(null);
  const focusedContext = contexts[focusedSide];
  const focusedPoint = (scenario?.firingPoints || []).find((point) => String(point.id) === String(focusedContext.firingPointId || '')) || null;
  const focusedUnit = (scenario?.firingUnits || []).find((unit) => String(unit.id) === String(focusedContext.unitId || '')) || null;
  const sharedRuntime = useMemo(() => getSafetyTRuntime({
    scenario,
    selectedGunId: focusedUnit?.id || '',
    selectedFiringPointId: focusedPoint?.id || '',
    primaryCharge: focusedContext.primaryCharge || '',
    preferPrimaryCharge: true,
    fallbackToFirst: Boolean(focusedPoint?.id),
  }), [focusedContext.primaryCharge, focusedPoint?.id, focusedUnit?.id, scenario]);
  const pointIndexById = useMemo(() => Object.fromEntries(
    (scenario?.firingPoints || []).map((point, index) => [String(point.id), index + 1])
  ), [scenario?.firingPoints]);
  const missionIndexById = useMemo(() => Object.fromEntries(
    getHubMissionQueue(missions || []).map((mission, index) => [String(mission.id), index + 1])
  ), [missions]);
  const setSideContext = useCallback((side, changes) => {
    setContexts((current) => ({
      ...current,
      [side]: { ...current[side], ...changes },
    }));
  }, []);

  useEffect(() => {
    setContexts(restoreDualContexts(scenario, user));
    setFocusedSide('left');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope]);

  useEffect(() => {
    if (!scope.endsWith(':ready')) return;
    setContexts((current) => {
      if (current.scope !== scope) return current;
      const valid = validateDualSelections(current, scenario);
      if (String(current.left.unitId) === String(valid.left.unitId)
        && String(current.left.firingPointId) === String(valid.left.firingPointId)
        && String(current.right.unitId) === String(valid.right.unitId)
        && String(current.right.firingPointId) === String(valid.right.firingPointId)) return current;
      return {
        ...current,
        left: { ...current.left, ...valid.left },
        right: { ...current.right, ...valid.right },
      };
    });
  }, [scenario?.firingUnits, scenario?.firingPoints, scope]);

  useEffect(() => {
    if (!selectionStorageKey || contexts.scope !== scope) return;
    try {
      window.localStorage.setItem(selectionStorageKey, JSON.stringify({
        left: { unitId: contexts.left.unitId, firingPointId: contexts.left.firingPointId },
        right: { unitId: contexts.right.unitId, firingPointId: contexts.right.firingPointId },
      }));
    } catch {
      // DUAL remains usable when storage is unavailable.
    }
  }, [selectionStorageKey, contexts, scope]);

  const activateDualFiringPoint = useCallback((side, point) => {
    if (!point?.id) return;
    setContexts((current) => {
      if (!current[side].unitId) {
        toast.error('Select a firing unit before activating a firing point');
        return current;
      }
      if (String(current[side].firingPointId || '') === String(point.id)) return current;
      return {
        ...current,
        [side]: { ...current[side], firingPointId: point.id },
      };
    });
  }, []);

  const firingPointUnitLabelById = useMemo(() => {
    const labels = {};
    const sideOrder = focusedSide === 'left' ? ['left', 'right'] : ['right', 'left'];
    for (const side of sideOrder) {
      const pointId = contexts[side]?.firingPointId;
      const unitId = contexts[side]?.unitId;
      if (!pointId || !unitId) continue;
      const unit = (scenario?.firingUnits || []).find((item) => String(item.id) === String(unitId));
      if (!unit) continue;
      const label = formatFiringUnitName(unit, unit.id);
      const current = labels[String(pointId)];
      if (!current) labels[String(pointId)] = label;
      else if (!current.split(' / ').includes(label)) labels[String(pointId)] = `${current} / ${label}`;
    }
    return labels;
  }, [contexts, focusedSide, scenario?.firingUnits]);
  const firingPointColorById = useMemo(() => {
    const colors = {};
    const sideOrder = focusedSide === 'left' ? ['right', 'left'] : ['left', 'right'];
    for (const side of sideOrder) {
      const pointId = contexts[side]?.firingPointId;
      if (pointId) colors[String(pointId)] = side === 'left' ? '#84cc16' : '#38bdf8';
    }
    return colors;
  }, [contexts, focusedSide]);
  const focusedUnitLabelByPointId = useMemo(() => (
    focusedPoint?.id && focusedUnit?.id
      ? { [String(focusedPoint.id)]: formatFiringUnitName(focusedUnit, focusedUnit.id) }
      : {}
  ), [focusedPoint?.id, focusedUnit]);

  const onChartEntityChange = (entity) => {
    if (!entity) return;
    if (String(entity.type || '').toUpperCase() === 'FP' || String(entity.id || '').startsWith('fp:')) {
      const pointId = String(entity.id || '').replace(/^fp:/, '');
      const point = (scenario?.firingPoints || []).find((item) => String(item.id) === pointId);
      if (!point) return;
      activateDualFiringPoint(focusedSide, point);
      return;
    }
    if (String(entity.type || '').toUpperCase() === 'TGT' || String(entity.id || '').startsWith('tgt:')) {
      const missionId = String(entity.id || '').replace(/^tgt:/, '');
      setSideContext(focusedSide, { missionId, targetPositionId: '' });
      return;
    }
    if (String(entity.type || '').toUpperCase() === 'TARGET' || String(entity.id || '').startsWith('pos:')) {
      const positionId = String(entity.id || '').replace(/^pos:/, '');
      setSideContext(focusedSide, { missionId: '', targetPositionId: positionId });
    }
  };

  const openConductSafety = () => {
    setConductSafetyCorners((scenario?.safetyConfig?.corners || []).slice(0, 4));
    setConductSafetyDiagram(scenario?.safetyConfig?.diagram || null);
    setShowConductSafetyArea(true);
  };

  const addSafetyCorner = async (easting, northing) => {
    if (conductSafetyCorners.length >= 4) return;
    const nextCorners = [
      ...conductSafetyCorners,
      { easting: Math.round(Number(easting)), northing: Math.round(Number(northing)), label: `C${conductSafetyCorners.length + 1}` },
    ].slice(0, 4);
    setConductSafetyCorners(nextCorners);
    setConductSafetyDiagram(null);
    if (nextCorners.length < 4) return;
    const runtime = getSafetyTRuntime({
      scenario,
      selectedGunId: focusedUnit?.id || '',
      selectedFiringPointId: focusedPoint?.id || '',
      primaryCharge: focusedContext.primaryCharge || '',
      preferPrimaryCharge: true,
      fallbackToFirst: false,
    });
    const gun = runtime.gun;
    if (!gun?.easting || !gun?.northing) {
      toast.error('Select a firing point on the focused DUAL side first');
      return;
    }
    const gtl = resolveHubSafetyGtl(scenario?.safetyConfig, gun, nextCorners, focusedPoint?.id || '');
    if (gtl == null) {
      toast.error('INVALID GTL');
      return;
    }
    const diagram = computeSafetyDiagram(gun.easting, gun.northing, nextCorners, 3, gtl);
    if (!diagram) {
      toast.error('Could not create Safety Area');
      return;
    }
    setConductSafetyDiagram(diagram);
    try {
      await updateSafetyConfig({
        ...stripSafetyTransient(scenario?.safetyConfig),
        corners: nextCorners,
        gunId: focusedUnit?.id || '',
        firingPointId: focusedPoint?.id || '',
        diagram,
      }, { silent: false });
      toast.success('Safety Area saved');
      await onScenarioChanged?.();
    } catch (error) {
      toast.error(error?.response?.data?.error || error?.message || 'Could not save Safety Area');
    }
  };

  const clearSafetyArea = async () => {
    setConductSafetyCorners([]);
    setConductSafetyDiagram(null);
    try {
      await updateSafetyConfig({
        ...stripSafetyTransient(scenario?.safetyConfig),
        corners: [],
        diagram: null,
      }, { silent: false });
      await onScenarioChanged?.();
    } catch (error) {
      toast.error(error?.response?.data?.error || error?.message || 'Could not clear Safety Area');
    }
  };

  const leftMission = (missions || []).find((mission) => String(mission.id) === String(contexts.left.missionId || ''));
  const rightMission = (missions || []).find((mission) => String(mission.id) === String(contexts.right.missionId || ''));
  const chartHeaderActions = (
    <div className="hub-dual-chart-tools">
      <span className={`hub-dual-chart-focus-label is-${focusedSide}`}>INPUT · {focusedSide.toUpperCase()}</span>
      <button type="button" className="hub-panel-action hub-conduct-safety-btn" onClick={openConductSafety} disabled={!focusedPoint?.id} title="Conduct shared Safety Area">
        <span>Conduct Safety Area</span>
      </button>
    </div>
  );

  return (
    <div className="hub-surface hub-dual-surface no-print">
      <HubDualSideWorkspace
        side="left"
        scenario={scenario}
        user={user}
        missions={missions}
        metRecords={metRecords}
        context={contexts.left}
        onContextChange={(changes) => setSideContext('left', changes)}
        onActivateFiringPoint={activateDualFiringPoint}
        onActivateSide={setFocusedSide}
        onNewMission={onNewMission}
        onOpenModal={onOpenModal}
        onOpenFireOrderIssue={onOpenFireOrderIssue}
        onDeleteFireOrder={onDeleteFireOrder}
        onScenarioChanged={onScenarioChanged}
        onOpenWorksheet={onOpenWorksheet}
      />
      <HubPanel title="FIRING CHART" icon={BarChart3} className="hub-dual-chart-panel" headerActions={chartHeaderActions}>
        <div className="hub-chart-preview hub-chart-preview-safety">
          {scenario ? (
            <FiringChart
              safetyMode
              safetyPreviewMode
              dualFiringPointMode
              safetyPreviewEntityTypes={DUAL_CHART_ENTITY_TYPES}
              safetyPreviewOverlayOpacity={1}
              safetyPreviewShowCorridor={false}
              safetyPreviewAreaVariant="light-green"
              safetyPreviewLockViewport
              safetyPreviewInteractiveTools
              safetyCorners={sharedRuntime.corners}
              safetyDiagram={sharedRuntime.diagram}
              safetyPreviewFpIndexById={pointIndexById}
              safetyPreviewCffIndexByMissionId={missionIndexById}
              safetyPreviewHighlightedFiringPointId={[contexts.left.firingPointId, contexts.right.firingPointId].filter(Boolean)}
              firingPointColorById={firingPointColorById}
              firingPointUnitLabelById={firingPointUnitLabelById}
              onSelectedPreviewEntityChange={onChartEntityChange}
            />
          ) : <div className="hub-chart-empty">NO CHART DATA</div>}
        </div>
      </HubPanel>
      <HubDualSideWorkspace
        side="right"
        scenario={scenario}
        user={user}
        missions={missions}
        metRecords={metRecords}
        context={contexts.right}
        onContextChange={(changes) => setSideContext('right', changes)}
        onActivateFiringPoint={activateDualFiringPoint}
        onActivateSide={setFocusedSide}
        onNewMission={onNewMission}
        onOpenModal={onOpenModal}
        onOpenFireOrderIssue={onOpenFireOrderIssue}
        onDeleteFireOrder={onDeleteFireOrder}
        onScenarioChanged={onScenarioChanged}
        onOpenWorksheet={onOpenWorksheet}
      />
      <Modal
        open={showConductSafetyArea}
        onClose={() => setShowConductSafetyArea(false)}
        title={`CONDUCT SAFETY AREA · ${focusedSide.toUpperCase()}`}
        variant="hud-center"
        panelClassName="w-[90vw] max-w-none h-[90vh]"
      >
        <div className="hub-conduct-safety-modal">
          <div className="hub-conduct-safety-toolbar">
            <div className="hub-conduct-safety-meta">
              <span>FOCUS</span><strong>{focusedSide.toUpperCase()}</strong>
              <span>FP</span><strong>{focusedPoint?.name || focusedPoint?.callSign || '—'}</strong>
              <span>POINTS</span><strong>{conductSafetyCorners.length}/4</strong>
            </div>
            <button type="button" className="hub-conduct-safety-reset" onClick={clearSafetyArea} disabled={!conductSafetyCorners.length && !conductSafetyDiagram}>
              Reset Safety Area
            </button>
          </div>
          <div className="hub-conduct-safety-chart">
            <FiringChart
              safetyMode
              safetyPreviewMode
              dualFiringPointMode
              safetyPreviewEntityTypes={DUAL_CHART_ENTITY_TYPES}
              safetyCorners={conductSafetyCorners}
              onSafetyCornerClick={addSafetyCorner}
              safetyDiagram={conductSafetyDiagram}
              safetyPreviewFpIndexById={pointIndexById}
              safetyPreviewCffIndexByMissionId={missionIndexById}
              safetyPreviewHighlightedFiringPointId={focusedPoint?.id || ''}
              firingPointColorById={focusedPoint?.id ? {
                [focusedPoint.id]: focusedSide === 'left' ? '#84cc16' : '#38bdf8',
              } : {}}
              firingPointUnitLabelById={focusedUnitLabelByPointId}
              safetyPreviewHighlightedMissionId={contexts[focusedSide].missionId || ''}
              safetyPreviewActiveMissionId={contexts[focusedSide].missionId || ''}
            />
          </div>
        </div>
      </Modal>
      <span className="sr-only">{leftMission?.id || ''} {rightMission?.id || ''}</span>
    </div>
  );
}

export default function HubSurface(props) {
  if (props.displayMode === 'dual') return <HubDualSurface {...props} />;
  return <HubSingleSurface {...props} />;
}
