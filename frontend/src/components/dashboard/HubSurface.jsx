import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import {
  Activity,
  ArrowRightLeft,
  BarChart3,
  Check,
  CheckCircle2,
  ClipboardList,
  Crosshair,
  Eye,
  EyeOff,
  FileText,
  Info,
  GitMerge,
  MapPinOff,
  Maximize2,
  Minimize2,
  Plus,
  RadioTower,
  RefreshCw,
  RotateCcw,
  Search,
  ScrollText,
  Send,
  ShieldCheck,
  Table2,
  Target,
  Trash2,
} from 'lucide-react';
import { CHARGES, expandScenarioGridCoord, expressRange10m, formatChargeCanonicalLabel, formatChargeThaiLabel, formatFiringUnitName, formatFuzeLabel, formatProjectileLabel, formatScenarioGridCoord, missionDisplayName, pol, PROJECTILES, WARNING_ORDERS } from '../../utils/military';
import api, { subscribeMutationRefresh } from '../../utils/api';
import GridCoordinateInput from '../common/GridCoordinateInput';
import { getCorrectionDisplayName } from '../../utils/correctionIdentity';
import { formatDtgParts, formatDtgStamp } from '../../utils/dtg';
import { CORRECTION_MODE_MET_TO_TARGET, CORRECTION_MODE_MET_VE, useMissionComputation } from '../../hooks/useMissionComputation';
import {
  getIssuedFireOrderForFiringContext,
  getIssuedFireOrderForFiringPoint,
  getMissionSetupForFiringContext,
  missionHasIssuedFireOrderForFiringContext,
  missionHasIssuedFireOrderForFiringPoint,
} from '../../utils/fireOrderContext';
import { computeBatteryMvv } from '../../utils/firingUnitGuns';
import {
  ADJUST_FIRE_METHOD_M17,
  ADJUST_FIRE_METHOD_NONE,
  ADJUST_FIRE_METHOD_PRECISION,
  ADJUST_FIRE_METHOD_TPQ36,
  normalizeAdjustFireMethod,
  resolveAdjustFireMethodForMission,
} from '../../utils/adjustFireMethod';
import { useScenario } from '../../context/ScenarioContext';
import { useCffAlertSurface } from '../../context/CffAlertSurfaceContext';
import { activateFiringPointWithSafety } from '../../utils/firingPointActivation';
import { applyDualEntityActivation, resolveEntityActivationContext } from '../../utils/entityActivation';
import LazyZDiagram from '../ComputationPanel/LazyZDiagram';
import ComputationPanel from '../ComputationPanel/ComputationPanel';
import FiringChart from '../FiringChart/FiringChart';
import M17AdjustFiringPanel from '../M17/M17AdjustFiringPanel';
import M17Board from '../M17/M17PlottingBoard';
import SpecialCorrectionPanel from '../SpecialCorrection/SpecialCorrectionPanel';
import UnitDetailManager from '../CFF/UnitDetailManager';
import FiringUnitManager from '../CFF/FiringUnitManager';
import {
  buildSpecialCorrectionSummary,
  buildSpecialCorrectionSummaryFromDedicatedBatch,
  isSpecialFiringPointStale,
} from '../SpecialCorrection/savedBatch';
import DtgText from '../common/DtgText';
import Modal, { useModalSurface } from '../common/Modal';
import './HubSummaryModal.css';
import DA3677Detail from '../MetCorrection/DA3677Detail';
import DA4200Sheet from '../MetCorrection/DA4200Sheet';
import { buildMetCorrectionRecord, buildMetRecordPayload, computeMetCorrection, firstPresent, getMissionChtRg } from '../MetCorrection/metCorrectionEngine';
import SafetyPanel, { executeSafetyBlockSnapshot, getSafetyTRuntime, SafetyTPreview } from '../Safety/SafetyPanel';
import { computeSafetyDiagram, parseManualSafetyAol, resolveSafetyPointAol } from '../Safety/safetyMath';
import { formatGunlineShotProgressLabel } from '../../utils/gunlineShotProgress';
import {
  buildGunlineSimulationPreferenceKey,
  getDualGunlineSimulationState,
  gunlineRowAssignmentClass,
  readGunlineSimulationPreference,
  writeGunlineSimulationPreference,
} from '../../utils/gunlineSimulation';
import { resolveFiringPointLayValue } from '../../utils/firingPointLay';
import { normalizeLegacyLazyZSvg } from '../../utils/lazyZDiagram';
import {
  canCancelEndOfMission as canUserCancelEndOfMission,
  endOfMissionActionKey,
  endOfMissionLifecycleForFireOrder,
  pairHasEndOfMission,
} from '../../utils/endOfMission';
import {
  getFireStationOwnerIds,
  getFireStationOwners,
  resolveMirroredWorkspaceContext,
} from '../../utils/fdoWorkspace';
import { shouldShowNewCffAttention } from '../../utils/cffAttention';
import { formatMissionCffRouteLabel } from '../../utils/cffRouteLabel';
import { resolveDualSelectedMissionIds } from '../../utils/dualMissionSelection';
import {
  buildDualWorkspaceSnapshot,
  normalizeDualFocusedSide,
  normalizeDualWorkspaceSide,
  validateDualWorkspaceSelections,
} from '../../utils/dualWorkspaceState';
import {
  dualFireStationScope,
  firingUnitsForStationScope,
  hubFiringUnitScope,
  includesFiringUnit,
} from '../../utils/fdcFiringUnitScope';
import UnitActivityLogViewer from '../Log/UnitActivityLogViewer';
import MassFireOrderPanel from '../FireOrder/MassFireOrderPanel';
import FiringPlanPanel from './FiringPlanPanel';
import { hierarchyDescendantIds } from '../../utils/fdcHierarchy';
import { captureComputationSnapshot, massFireWorkspaceFingerprint } from '../../utils/computationSnapshot';
import { createRefreshQueue } from '../../utils/refreshQueue';
import {
  buildWaitingGunlineRows,
  getGunlineReadyGatePresentation,
  gunlineStatusEventMatchesContext,
  hasCompleteGunlineStatusContext,
  isGunEvidenceDispatchMutation,
  isGunlineStatusContextRequiredError,
} from '../../utils/gunlineStatusRefresh';
import { withScopedMissionRounds } from '../../utils/missionRoundContext';
import {
  buildDualLinearAimpoints,
  dualSpecialContextKey,
  getDualSpecialReadiness,
  resolveDualSpecialFormationOrder,
} from '../../utils/dualSpecialCorrection';
import { convertFrameOffset } from '../../utils/specialCorrectionPlotting';
import {
  buildSpecialCorrectionFireDataSnapshot,
  issuedSpecialCorrectionEnabled,
} from '../../utils/specialCorrectionFireData';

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
const HUB_CHART_ENTITY_TYPES = ['OB', 'GP', 'OP', 'KP', 'TARGET', 'TGT', 'FP'];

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

function HubPanel({
  title,
  icon: Icon,
  onTitleClick = null,
  titleActionLabel = '',
  actionLabel = 'FOCUS',
  onAction,
  actionDisabled = false,
  children,
  className = '',
  titleContent = null,
  headerAddon = null,
  headerActions = null,
  expandable = true,
}) {
  const [expanded, setExpanded] = useState(false);
  const panelRef = useRef(null);
  const titleId = useId();
  const modalOpen = expandable && expanded;
  useModalSurface({
    open: modalOpen,
    onClose: () => setExpanded(false),
    panelRef,
    accessible: true,
  });

  return (
    <>
      {modalOpen && createPortal(
        <div
          className="hub-panel-expand-backdrop"
          aria-hidden="true"
          onClick={() => setExpanded(false)}
        />,
        document.body,
      )}
      <section
        ref={panelRef}
        className={`hub-panel ${className} ${modalOpen ? 'is-expanded' : ''}`.trim()}
        role={modalOpen ? 'dialog' : undefined}
        aria-modal={modalOpen ? true : undefined}
        aria-labelledby={modalOpen && !titleContent ? titleId : undefined}
        aria-label={modalOpen && titleContent ? title : undefined}
        tabIndex={modalOpen ? -1 : undefined}
      >
        <div className="hub-panel-corners" />
        <div className="hub-panel-corners-br" />
        <div className="hub-panel-header">
          <div className={`hub-panel-title ${titleContent ? 'has-custom-title' : ''}`.trim()}>
            {Icon && <Icon size={14} strokeWidth={1.8} />}
            {titleContent || (onTitleClick ? (
              <button
                id={titleId}
                type="button"
                className="hub-panel-title-toggle"
                onClick={onTitleClick}
                aria-label={titleActionLabel || `สลับจาก ${title}`}
              >
                {title}
              </button>
            ) : <span id={titleId}>{title}</span>)}
          </div>
          {(headerAddon || onAction || headerActions || expandable) && (
            <div className="hub-panel-header-trailing">
              {headerAddon}
              {(onAction || headerActions || expandable) && (
                <div className="hub-panel-actions">
                  {onAction && (
                    <button className="hub-panel-action" onClick={onAction} title={actionLabel} disabled={actionDisabled}>
                      <Maximize2 size={12} strokeWidth={2} />
                      <span>{actionLabel}</span>
                    </button>
                  )}
                  {headerActions}
                  {expandable && (
                    <button
                      type="button"
                      className="hub-panel-action hub-panel-expand-action"
                      onClick={() => setExpanded((value) => !value)}
                      aria-label={modalOpen ? `ย่อ ${title}` : `ขยาย ${title}`}
                      aria-haspopup="dialog"
                      aria-expanded={modalOpen}
                      data-modal-autofocus={modalOpen ? true : undefined}
                      title={modalOpen ? 'ย่อ Panel' : 'ขยาย Panel'}
                    >
                      {modalOpen
                        ? <Minimize2 size={15} strokeWidth={2} />
                        : <Maximize2 size={15} strokeWidth={2} />}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
        <div className="hub-panel-body">{children}</div>
      </section>
    </>
  );
}

function HubSummarySurfaceToggle({ value, onChange }) {
  return (
    <div className="hub-summary-surface-control">
      <span className="hub-summary-toggle-emoji" aria-hidden="true">
        {value === 'firing-plan' ? '🗓️' : '🎯'}
      </span>
      <div className="hub-mission-list-toggle hub-summary-surface-toggle" role="group" aria-label="สลับ Target Summary และ Firing Plan">
        <button
          type="button"
          className={value === 'summary' ? 'is-active' : ''}
          aria-pressed={value === 'summary'}
          onClick={() => onChange('summary')}
          title="TARGET & CFF SUMMARY"
        >
          TARGET &amp; CFF SUMMARY
        </button>
        <button
          type="button"
          className={value === 'firing-plan' ? 'is-active' : ''}
          aria-pressed={value === 'firing-plan'}
          onClick={() => onChange('firing-plan')}
          title="FIRING PLAN"
        >
          FIRING PLAN
        </button>
      </div>
    </div>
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

function HubCffSummaryInput({ value, onChange, type = 'text', ariaLabel, grid = false }) {
  const numeric = type === 'number';
  if (grid) {
    return (
      <GridCoordinateInput
        className="hub-cff-summary-edit-input"
        value={value}
        onValueChange={onChange}
        ariaLabel={ariaLabel}
      />
    );
  }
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

function HubReadOnlyValue({ label, value, className = '', tone = '', inline = false }) {
  const displayValue = valueOrDash(value);
  const displayText = [label, displayValue].filter(Boolean).join(' ');
  return (
    <div
      className={`hub-readonly-value-block ${inline ? 'is-inline' : ''} ${className}`.trim()}
      aria-label={label ? `${label}: ${displayValue}` : String(displayValue)}
      title={displayText}
    >
      {label ? <span>{label}</span> : null}
      <strong className={tone}>{displayValue}</strong>
    </div>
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
  const selectedLabel = selected ? formatChargeThaiLabel(selected.charge, selected.charge) : '';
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
        className={`hub-compute-select-wrap hub-charge-select ${selected ? 'fdc-charge-selected' : ''} ${disabled ? 'is-locked' : ''} ${className}`.trim()}
        onClick={() => {
          if (!disabled) setOpen(true);
        }}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open && !disabled}
        aria-label={selectedLabel ? `เลือกส่วนบรรจุ ${selectedLabel}` : 'เลือกส่วนบรรจุ'}
      >
        <span>ส่วนบรรจุ</span>
        <strong>{selectedLabel || 'เลือก'}</strong>
      </button>
      <Modal
        open={open && !disabled}
        onClose={() => setOpen(false)}
        title={`เลือกตารางยิง | ระยะเรขา : ${chartRangeLabel}`}
        headerContent={(
          <div className="hub-charge-modal-header">
            <span className="hub-charge-modal-header-title">เลือกตารางยิง</span>
            <span className="hub-charge-modal-header-sep">|</span>
            <span className="hub-charge-modal-header-label">ระยะเรขา :</span>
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
            const label = formatChargeThaiLabel(item.charge, item.charge);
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
                title={inRange ? `${label} · ระยะตรงกัน` : label}
                aria-label={inRange ? `${label} ระยะตรงกัน` : label}
                onClick={() => chooseCharge(item.key)}
              >
                <span className="hub-charge-modal-name">{label}</span>
                <span className="hub-charge-modal-sep" aria-hidden="true">|</span>
                <span className={`hub-charge-modal-range ${lowInRange ? 'is-range-match' : ''}`}>
                  <em>มุมยิงเล็ก:</em>
                  <strong>{lowRange}</strong>
                </span>
                <span className="hub-charge-modal-sep" aria-hidden="true">|</span>
                <span className={`hub-charge-modal-range ${highInRange ? 'is-range-match' : ''}`}>
                  <em>มุมยิงใหญ่:</em>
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

function HubSpecialToggle({ enabled, onChange, disabled = false, title = '' }) {
  return (
    <button
      type="button"
      className={`hub-special-toggle ${enabled ? 'is-on' : 'is-off'} ${disabled ? 'is-locked' : ''}`}
      onClick={() => onChange?.(!enabled)}
      disabled={disabled}
      aria-pressed={enabled}
      title={disabled ? (title || 'ตัวแก้พิเศษยังไม่พร้อม') : title || undefined}
    >
      <span>ตัวแก้พิเศษ</span>
      <strong>{enabled ? 'เปิด' : 'ปิด'}</strong>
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
              <strong className="hub-special-applied-id">#{row.gun}</strong>
              <div className="hub-special-applied-values">
                <span className="hub-special-applied-value">
                  <em>ท.</em>
                  <strong className="hub-num-df">{valueOrDash(finalData.deflection ?? finalData.deflectionToFire)}</strong>
                </span>
                <span className="hub-special-applied-value">
                  <em>ย.</em>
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
  const displayValue = valueOrDash(value);
  return (
    <div
      className={`hub-compute-chip ${glow ? 'is-output-glow' : ''} ${inactive ? 'is-inactive-shade' : ''}`}
      aria-label={`${label}: ${displayValue}`}
    >
      <span>{label}</span>
      <strong className={tone} title={String(displayValue)}>{displayValue}</strong>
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

function formatHubPointGrid(item) {
  if (item?.easting == null || item?.northing == null) return 'GRID —';
  return `${formatScenarioGridCoord(item.easting)} ${formatScenarioGridCoord(item.northing)}`;
}

function formatHubFiringPointName(point) {
  return point?.name || point?.callSign || point?.id || 'Firing Point';
}

function formatHubUnitPickerName(unit) {
  const primary = String(formatFiringUnitName(unit, unit?.id) || '').trim();
  const callSign = String(unit?.callSign || '').trim();
  if (!callSign || primary.toLocaleLowerCase() === callSign.toLocaleLowerCase()) return primary;
  return `${primary} / ${callSign}`;
}

function formatHubUnitPickerMvv(unit) {
  const average = computeBatteryMvv(unit?.gunMvvs, unit?.gunCount);
  if (average == null) return '--';
  return average.toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
}

function formatHubUnitPickerDetail(unit) {
  const gunCount = Number.isFinite(Number(unit?.gunCount)) ? Number(unit.gunCount) : '--';
  return `AZ ${formatHubMils(unit?.azimuthOfLay)} / DF ${formatHubMils(unit?.deflection)} / ${gunCount} GUNS / MVV ${formatHubUnitPickerMvv(unit)}`;
}

function sortHubFiringPoints(points = []) {
  return [...points].sort((a, b) => {
    const orderA = Number.isFinite(Number(a?.sortOrder)) ? Number(a.sortOrder) : Number.MAX_SAFE_INTEGER;
    const orderB = Number.isFinite(Number(b?.sortOrder)) ? Number(b.sortOrder) : Number.MAX_SAFE_INTEGER;
    if (orderA !== orderB) return orderA - orderB;
    const createdCompare = new Date(a?.createdAt || 0) - new Date(b?.createdAt || 0);
    if (createdCompare !== 0) return createdCompare;
    return String(a?.id || '').localeCompare(String(b?.id || ''));
  });
}

function applyHubPointOrder(sortedPoints = [], pointOrder = []) {
  const byId = new Map(sortedPoints.map((point) => [point.id, point]));
  const known = pointOrder.filter((id) => byId.has(id));
  const missing = sortedPoints.map((point) => point.id).filter((id) => !known.includes(id));
  return [...known, ...missing].map((id) => byId.get(id)).filter(Boolean);
}

function sortHubObservers(observers = []) {
  return [...observers].sort((a, b) => {
    const orderA = Number.isFinite(Number(a?.sortOrder)) ? Number(a.sortOrder) : Number.MAX_SAFE_INTEGER;
    const orderB = Number.isFinite(Number(b?.sortOrder)) ? Number(b.sortOrder) : Number.MAX_SAFE_INTEGER;
    if (orderA !== orderB) return orderA - orderB;
    const createdCompare = new Date(a?.createdAt || 0) - new Date(b?.createdAt || 0);
    if (createdCompare !== 0) return createdCompare;
    return String(a?.id || '').localeCompare(String(b?.id || ''));
  });
}

function applyHubObserverOrder(sortedObservers = [], observerOrder = []) {
  const byId = new Map(sortedObservers.map((observer) => [observer.id, observer]));
  const known = observerOrder.filter((id) => byId.has(id));
  const missing = sortedObservers.map((observer) => observer.id).filter((id) => !known.includes(id));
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

function setupFiringUnitId(setup = {}) {
  return String(
    setup?.firingUnitId
    || setup?.computationSnapshot?.controls?.selectedFiringUnitId
    || setup?.controls?.selectedFiringUnitId
    || '',
  );
}

function fireOrderFiringUnitId(fireOrder = {}) {
  return String(
    fireOrder?.computationSnapshot?.controls?.selectedFiringUnitId
    || fireOrder?.computationSetup?.selectedFiringUnitId
    || fireOrder?.controls?.selectedFiringUnitId
    || '',
  );
}

function ObserverPostList({
  observers,
  sortedObserverIds,
  setObserverOrder,
  persistObserverOrder,
  reorderDisabled = false,
  hiddenChartEntityIds = new Set(),
  chartVisibilityBusyKey = '',
  onSetChartEntityHidden,
  onEditObserver,
  observerCoordinateBusyId = '',
  onClearObserverCoordinate,
}) {
  const [pressedObserverId, setPressedObserverId] = useState(null);
  const [draggingObserverId, setDraggingObserverId] = useState(null);
  const holdTimerRef = useRef(null);
  const draggedObserverIdRef = useRef(null);
  const pendingObserverOrderRef = useRef(null);

  const stopObserverDrag = () => {
    if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
    const pendingOrder = pendingObserverOrderRef.current;
    pendingObserverOrderRef.current = null;
    if (pendingOrder) persistObserverOrder(pendingOrder);
    holdTimerRef.current = null;
    draggedObserverIdRef.current = null;
    setPressedObserverId(null);
    setDraggingObserverId(null);
  };

  useEffect(() => () => {
    if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
  }, []);

  useEffect(() => {
    if (!pressedObserverId && !draggingObserverId) return undefined;
    window.addEventListener('pointerup', stopObserverDrag);
    window.addEventListener('pointercancel', stopObserverDrag);
    return () => {
      window.removeEventListener('pointerup', stopObserverDrag);
      window.removeEventListener('pointercancel', stopObserverDrag);
    };
  }, [pressedObserverId, draggingObserverId]);

  const moveDraggedObserver = (sourceId, targetId) => {
    if (!sourceId || !targetId || sourceId === targetId) return;
    const currentIds = pendingObserverOrderRef.current || observers.map((observer) => observer.id);
    const base = [
      ...currentIds.filter((id) => sortedObserverIds.includes(id)),
      ...sortedObserverIds.filter((id) => !currentIds.includes(id)),
    ];
    const from = base.indexOf(sourceId);
    const to = base.indexOf(targetId);
    if (from < 0 || to < 0 || from === to) return;
    const next = [...base];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    pendingObserverOrderRef.current = next;
    setObserverOrder(next);
  };

  const handlePointerDown = (event, observer) => {
    if (reorderDisabled || event.button !== 0 || event.target.closest('button')) return;
    if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
    setPressedObserverId(observer.id);
    holdTimerRef.current = setTimeout(() => {
      draggedObserverIdRef.current = observer.id;
      setPressedObserverId(null);
      setDraggingObserverId(observer.id);
    }, 260);
  };

  const handlePointerMove = (event) => {
    const sourceId = draggedObserverIdRef.current || draggingObserverId;
    if (!sourceId) return;
    const targetRow = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-observer-id]');
    const targetId = targetRow?.getAttribute('data-observer-id');
    if (targetId) moveDraggedObserver(sourceId, targetId);
  };

  if (!observers.length) return <div className="hub-empty compact">NO OBSERVER POST</div>;

  return (
    <div
      className={`hub-observer-post-list ${draggingObserverId ? 'is-reordering' : ''}`}
      onPointerMove={handlePointerMove}
    >
      {observers.map((observer, index) => {
        const entityKey = `ob:${observer.id}`;
        const hidden = hiddenChartEntityIds.has(entityKey);
        const busy = chartVisibilityBusyKey === entityKey;
        const hasCoordinate = Boolean(observer.activePositionId)
          || (observer.easting != null && observer.northing != null);
        const clearingCoordinate = String(observerCoordinateBusyId || '') === String(observer.id);
        return (
          <div
            key={observer.id}
            data-observer-id={observer.id}
            className={`hub-observer-post-row ${pressedObserverId === observer.id ? 'is-pressing' : ''} ${draggingObserverId === observer.id ? 'is-dragging' : ''}`}
            onPointerDown={(event) => handlePointerDown(event, observer)}
          >
            <div className="hub-firing-point-copy">
              <div className="hub-firing-point-main">
                <span className="hub-record-index">{index + 1}.</span>
                <span className="hub-firing-point-call">{observer.callSign || observer.shortName || 'OBSERVER'}</span>
              </div>
              <div className="hub-firing-point-data">
                <span>{observer.name || observer.shortName || '—'}</span>
                <span>{formatHubPointGrid(observer)}</span>
                <span>ALT {valueOrDash(observer.altitude)}</span>
              </div>
            </div>
            <div className="hub-firing-point-actions hub-observer-post-actions">
              <button
                type="button"
                className={`hub-mission-visible-btn hub-observer-visibility-btn ${hidden ? 'is-hidden' : 'is-visible'}`}
                onClick={() => onSetChartEntityHidden?.('OBSERVER', observer.id, !hidden)}
                disabled={busy}
                title={`${hidden ? 'แสดง' : 'ซ่อน'} ${observer.callSign || 'Observer'} บน Firing Chart สำหรับผู้ใช้นี้`}
                aria-label={`${hidden ? 'แสดง' : 'ซ่อน'} ${observer.callSign || 'Observer'} บน Firing Chart สำหรับผู้ใช้นี้`}
                aria-pressed={!hidden}
              >
                {busy ? <span className="hub-mission-visible-spinner" aria-hidden="true" /> : hidden ? <EyeOff size={13} /> : <Eye size={13} />}
              </button>
              {onClearObserverCoordinate && (
                <button
                  type="button"
                  className="hub-observer-clear-coordinate-btn"
                  onClick={() => onClearObserverCoordinate(observer)}
                  disabled={!hasCoordinate || clearingCoordinate}
                  title={hasCoordinate ? `เคลียร์พิกัด ACTIVE ของ ${observer.callSign || 'Observer'}` : 'Observer ไม่มีพิกัด ACTIVE'}
                  aria-label={hasCoordinate ? `เคลียร์พิกัด ACTIVE ของ ${observer.callSign || 'Observer'}` : `${observer.callSign || 'Observer'} ไม่มีพิกัด ACTIVE`}
                >
                  {clearingCoordinate ? <span className="hub-mission-visible-spinner" aria-hidden="true" /> : <MapPinOff size={13} aria-hidden="true" />}
                </button>
              )}
              <button type="button" onClick={() => onEditObserver?.(observer.id)}>EDIT</button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function FiringPointSection({
  scenario,
  activeMission,
  orderedPoints,
  sortedPointIds,
  setPointOrder,
  persistPointOrder,
  reorderDisabled = false,
  onHoverFiringPoint,
  onEditFiringPoint,
  onHipShoot,
  onActivateFiringPoint,
  onScenarioChanged,
  linkedFiringPointIds = new Set(),
  selectedFiringPointId = '',
  activeFiringPointId = '',
  selectedFiringUnitId = '',
  observers = [],
  sortedObserverIds = [],
  setObserverOrder,
  persistObserverOrder,
  observerReorderDisabled = false,
  hiddenChartEntityIds = new Set(),
  chartVisibilityBusyKey = '',
  onSetChartEntityHidden,
  onEditObserver,
  observerCoordinateBusyId = '',
  onClearObserverCoordinate,
}) {
  const [panelMode, setPanelMode] = useState('firing-point');
  const units = scenario?.firingUnits || [];
  const [activatingPointId, setActivatingPointId] = useState(null);
  const [pressedPointId, setPressedPointId] = useState(null);
  const [draggingPointId, setDraggingPointId] = useState(null);
  const holdTimerRef = useRef(null);
  const draggedPointIdRef = useRef(null);
  const pendingPointOrderRef = useRef(null);
  const unitById = useMemo(() => new Map(units.map((unit) => [unit.id, unit])), [units]);
  const activeFiringUnitId = selectedFiringUnitId || activeMission?.cff?.firingUnit?.id;
  const contextFiringUnit = unitById.get(activeFiringUnitId) || null;

  useEffect(() => () => {
    if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
  }, []);

  const stopPointDrag = () => {
    if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
    const pendingOrder = pendingPointOrderRef.current;
    pendingPointOrderRef.current = null;
    if (pendingOrder) persistPointOrder(pendingOrder);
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
    const currentIds = pendingPointOrderRef.current || orderedPoints.map((point) => point.id);
    const base = [
      ...currentIds.filter((id) => sortedIds.includes(id)),
      ...sortedIds.filter((id) => !currentIds.includes(id)),
    ];
    const from = base.indexOf(sourceId);
    const to = base.indexOf(targetId);
    if (from < 0 || to < 0 || from === to) return;
    const next = [...base];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    pendingPointOrderRef.current = next;
    setPointOrder(next);
  };

  const handlePointPointerDown = (event, point) => {
    if (reorderDisabled || event.button !== 0 || event.target.closest('button')) return;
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
    if (!selectedFiringUnitId || !point?.id || activatingPointId) return;
    setActivatingPointId(point.id);
    try {
      if (onActivateFiringPoint) {
        await onActivateFiringPoint(point);
      } else {
        await api.put(`/firing-units/${selectedFiringUnitId}/active-firing-point`, { firingPointId: point.id });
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
    <div className="hub-header-fp-actions hub-fp-observer-header-actions">
      {panelMode === 'firing-point' && (
        <>
          <button className="hub-primary-button hub-header-fp-button" onClick={() => onEditFiringPoint?.(null)} disabled={!selectedFiringUnitId}>
            <Plus size={13} strokeWidth={2.2} />
            FP
          </button>
          <button className="hub-primary-button hub-header-hip-button" onClick={() => onHipShoot?.()} disabled={!selectedFiringUnitId}>
            <Crosshair size={13} strokeWidth={2.2} />
            Hip Shoot
          </button>
        </>
      )}
    </div>
  );

  return (
    <HubPanel
      title={panelMode === 'firing-point' ? 'FIRING POINT' : 'OBSERVER POST'}
      icon={Target}
      className="hub-firing-point-panel"
      headerAddon={headerAddon}
      onTitleClick={() => setPanelMode((current) => current === 'firing-point' ? 'observer-post' : 'firing-point')}
      titleActionLabel={panelMode === 'firing-point' ? 'แสดง Observer Post' : 'แสดง Firing Point'}
    >
      {panelMode === 'observer-post' ? (
        <ObserverPostList
          observers={observers}
          sortedObserverIds={sortedObserverIds}
          setObserverOrder={setObserverOrder}
          persistObserverOrder={persistObserverOrder}
          reorderDisabled={observerReorderDisabled || readOnly}
          hiddenChartEntityIds={hiddenChartEntityIds}
          chartVisibilityBusyKey={chartVisibilityBusyKey}
          onSetChartEntityHidden={readOnly ? undefined : onSetChartEntityHidden}
          onEditObserver={readOnly ? undefined : onEditObserver}
          observerCoordinateBusyId={observerCoordinateBusyId}
          onClearObserverCoordinate={readOnly ? undefined : onClearObserverCoordinate}
        />
      ) : <div
        className={`hub-firing-point-list ${draggingPointId ? 'is-reordering' : ''}`}
        onPointerMove={handlePointPointerMove}
      >
        {orderedPoints.length === 0 ? (
          <div className="hub-empty compact">NO FIRING POINTS</div>
        ) : orderedPoints.map((point, index) => {
          const unit = unitById.get(point.firingUnitId);
          const isActive = Boolean(activeFiringPointId)
            && String(activeFiringPointId) === String(point.id);
          const isMissionUnit = !selectedFiringUnitId && unit?.id === activeFiringUnitId;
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
                  <span>{formatHubPointGrid(point)}</span>
                  <span>ALT {valueOrDash(point.altitude)}</span>
                  <span>AOL {formatHubMils(resolveFiringPointLayValue(point, contextFiringUnit || unit, 'azimuthOfLay'))}</span>
                  <span>DF {formatHubMils(resolveFiringPointLayValue(point, contextFiringUnit || unit, 'deflection'))}</span>
                </div>
              </div>
              <div className="hub-firing-point-actions">
                <button type="button" className="hub-firing-point-edit-btn" onClick={() => onEditFiringPoint?.(point)}>แก้ไข</button>
                <button
                  type="button"
                  className={`hub-firing-point-activate-btn ${isActive ? 'active' : ''}`}
                  onClick={() => handleActivate(point)}
                  disabled={!selectedFiringUnitId || activatingPointId === point.id}
                  aria-pressed={isActive}
                >
                  {activatingPointId === point.id ? 'กำลังเลือก…' : isActive ? 'ใช้งานอยู่' : 'ใช้งาน'}
                </button>
              </div>
            </div>
          );
        })}
      </div>}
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
      expandable={false}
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
  onClearTargets,
  clearTargetsBusy = false,
  onOpenDetail,
  onInfo,
  onDeleteMission,
  onDeleteTargetMission,
  onDeleteTargetPosition,
  onHoverMission,
  onToggleMissionVisibility,
  onToggleTargetPositionVisibility,
  hiddenChartEntityIds = new Set(),
  chartVisibilityBusyKey = '',
  canDelete = false,
  canDeleteTargetMission = false,
  canDeleteTargetPosition = false,
  canToggleMissionVisibility = true,
  canToggleTargetPositionVisibility = false,
  setupCountByMissionId = {},
  highlightedMissionIds = new Set(),
  emptyLabel = 'NO MISSIONS',
  targetEmptyLabel = 'NO TARGETS',
  expandable = true,
  showNewCffAttention = false,
  attentionUser = null,
  attentionFireStations = [],
  routeObservers = [],
  attentionHierarchyEdges = [],
  attentionFireStationId,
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
      {onClearTargets && (
        <button
          type="button"
          className="hub-panel-action is-danger hub-clear-targets-button"
          onClick={onClearTargets}
          disabled={clearTargetsBusy}
          aria-label="เคลียเป้าหมายทั้งหมดใน Scenario"
          title="เคลีย CFF และ TGT ทั้งหมดใน Scenario"
        >
          <Trash2 size={13} strokeWidth={2.2} aria-hidden="true" />
          <span>{clearTargetsBusy ? 'กำลังเคลีย…' : 'เคลียเป้าหมาย'}</span>
        </button>
      )}
    </div>
  );

  return (
    <HubPanel
      title={panelTitle}
      icon={RadioTower}
      className={`hub-mission-panel ${onOpenDetail ? 'has-summary-detail' : ''}`}
      headerAddon={headerAddon}
      expandable={expandable}
    >
      <div className="hub-mission-list">
        {sorted.length === 0 ? (
          <div className="hub-empty">{activeEmptyLabel}</div>
        ) : sorted.map((record) => {
          const manualTarget = isTargetListMode && isHubManualTargetRecord(record);
          const position = manualTarget ? record.position : null;
          const mission = manualTarget ? null : record;
          const isNewCff = Boolean(
            showNewCffAttention
            && !isTargetListMode
            && mission
            && shouldShowNewCffAttention(
              attentionUser,
              mission,
              attentionFireStations,
              attentionFireStationId === undefined
                ? { hierarchyEdges: attentionHierarchyEdges }
                : { fireStationId: attentionFireStationId, hierarchyEdges: attentionHierarchyEdges },
            )
          );
          const recordKey = manualTarget ? record.id : mission?.id;
          const active = manualTarget
            ? String(position?.id || '') === String(selectedTargetPositionId || '')
            : (!isTargetListMode || !selectedTargetPositionId) && mission?.id === activeMissionId;
          const isLinkedHighlight = !manualTarget && !isTargetListMode && highlightedMissionIds.has(String(mission?.id));
          const cff = mission?.cff || {};
          const missionId = manualTarget ? '' : String(mission?.id || '');
          const positionId = manualTarget ? String(position?.id || '') : '';
          const entityKey = manualTarget ? `pos:${positionId}` : `tgt:${missionId}`;
          const targetVisible = !hiddenChartEntityIds.has(entityKey);
          const visibilityBusy = String(chartVisibilityBusyKey || '') === entityKey;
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
          const cffRouteLabel = manualTarget ? '' : formatMissionCffRouteLabel(mission, {
            fireStations: attentionFireStations,
            observers: routeObservers,
          });
          const rowCanDelete = manualTarget
            ? canDeleteTargetPosition
            : isTargetListMode
              ? canDeleteTargetMission
              : canDelete;
          const deleteActionLabel = manualTarget
            ? `ลบ Target record ${targetLabel}`
            : isTargetListMode
              ? `ยกเลิก Fire Order ของ ${targetLabel} สำหรับ Active Firing Point โดยคง CFF ไว้`
              : `ลบ CFF ${targetLabel}`;
          const showVisibilityToggle = manualTarget ? canToggleTargetPositionVisibility : canToggleMissionVisibility;
          return (
            <div
              key={recordKey}
              className={`hub-mission-row ${onOpenDetail ? 'has-detail-action' : ''} ${active ? 'active' : ''} ${isLinkedHighlight ? 'is-linked-fp' : ''} ${isNewCff ? 'is-new-cff' : ''} ${isTargetListMode ? 'is-target-list' : ''} ${manualTarget ? 'is-manual-target' : ''}`}
              role="button"
              tabIndex={0}
              aria-current={active ? 'true' : undefined}
              aria-label={isNewCff ? `${targetLabel} · NEW CFF · รอออกคำสั่งยิง` : undefined}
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
                  <span className={`hub-mission-left ${isNewCff ? 'has-new-cff' : ''}`}>
                    <span className="hub-mission-id">
                      <span>{targetLabel}</span>
                    </span>
                    {isNewCff && (
                      <span className="hub-new-cff-tag" title="CFF ใหม่ · รอออกคำสั่งยิง">
                        NEW CFF
                      </span>
                    )}
                  </span>
                  <span className="hub-mission-summary-strip">
                    <span
                      className="hub-mission-summary-cell hub-mission-summary-observer hub-mission-summary-route"
                      title={cffRouteLabel}
                    >
                      {cffRouteLabel}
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
                  title={deleteActionLabel}
                  aria-label={deleteActionLabel}
                  onClick={(event) => {
                    event.stopPropagation();
                    if (manualTarget) {
                      onDeleteTargetPosition?.(position);
                    } else if (isTargetListMode) {
                      onDeleteTargetMission?.(mission);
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
  editForm = {},
  setEditForm,
  onEdit,
  onCancel,
  onSave,
  onSaveRound,
  canEdit = true,
  canSaveRound = true,
  embedded = false,
  expandable = true,
  headerContent = null,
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
              <HubCffSummaryInput value={editForm.gridEasting} onChange={updateEdit('gridEasting')} grid ariaLabel="GRID EASTING" />
              <HubCffSummaryInput value={editForm.gridNorthing} onChange={updateEdit('gridNorthing')} grid ariaLabel="GRID NORTHING" />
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
    : { title: targetSummaryTitle, icon: headerContent ? null : Target, className: 'hub-target-panel', expandable, titleContent: headerContent };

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
  const hasStructuredSnapshot = Boolean(diagramData?.lazyZ);
  const legacyDiagramSvg = !hasStructuredSnapshot && diagramSvg
    ? normalizeLegacyLazyZSvg(diagramSvg)
    : '';
  return (
    <div className={`hub-lazyz-snapshot ${legacyDiagramSvg ? 'is-legacy-svg' : ''}`.trim()}>
      {hasStructuredSnapshot ? (
        <LazyZDiagram data={diagramData} />
      ) : legacyDiagramSvg ? (
        <img className="hub-lazyz-snapshot-img" src={`data:image/svg+xml;utf8,${encodeURIComponent(legacyDiagramSvg)}`} alt="แผนภาพ Lazy Z ที่บันทึกไว้" />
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
            className={`hub-correction-line-choice ${checked ? 'is-active fdc-prominent-block' : ''}`}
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

function MirrorCorrectionFactorReadout({ policy }) {
  const factorLine = policy?.factorLine || {};
  const factorsActive = policy?.selectedLine === 'factors';
  return (
    <div
      className={`hub-mirror-correction-factors ${factorsActive ? 'fdc-prominent-block' : ''}`.trim()}
      aria-label="ตัวแก้ RK TK DK"
    >
      {[
        ['RK', factorLine.rk],
        ['TK', factorLine.tk],
        ['DK', factorLine.dk],
      ].map(([label, value]) => (
        <span key={label}>{label} <strong>{fmtCorrectionTotal(value)}</strong></span>
      ))}
    </div>
  );
}

function formatAdjustFireMethodLabel(method) {
  switch (normalizeAdjustFireMethod(method)) {
    case ADJUST_FIRE_METHOD_PRECISION:
      return 'Precision Registration';
    case ADJUST_FIRE_METHOD_M17:
      return 'M17 Adjust Fire';
    case ADJUST_FIRE_METHOD_TPQ36:
      return 'AN/TPQ-36';
    case ADJUST_FIRE_METHOD_NONE:
      return 'ปรับการยิงปกติ';
    default:
      return '—';
  }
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
  onReissueFireOrder = null,
  canReissueFireOrder = false,
  onDeleteFireOrder,
  deletingFireOrder,
  canCancelEndOfMission = false,
  cancellingEndOfMission = false,
  cancelEndOfMissionScope = 'PAIR',
  onCancelEndOfMission = null,
  onOpenRegistrationTransfer = null,
  specialCorrectionEnabled,
  onSpecialCorrectionToggle,
  specialCorrectionSummary,
  specialCorrectionAppliedSummary,
  specialCorrectionIssuedSummary,
  specialCorrectionWorkflow,
  specialCorrectionToggleDisabled = false,
  specialCorrectionToggleTitle = '',
  hasActiveFiringPoint = true,
  processingStateClass = '',
  isPrecisionRegistrationWorkflow = false,
  activeAdjustFireMethod = '',
  onSetupChanged = null,
  showWorksheetButton = true,
  showFiringUnitControl = true,
  showInitialFireDataButton = false,
  evidenceAttention = false,
  readOnly = false,
  dualCompact = false,
}) {
  const { controls, values } = model;
  const [registrationWorkflow, setRegistrationWorkflow] = useState('');
  const [savingRegistrationWorkflow, setSavingRegistrationWorkflow] = useState(false);
  const hasFireOrder = Boolean(activeMission?.fireOrder);
  const issuedSpecialCorrectionActive = issuedSpecialCorrectionEnabled(activeMission?.fireOrder);
  const displaySpecialCorrectionEnabled = hasFireOrder
    ? issuedSpecialCorrectionActive
    : specialCorrectionEnabled;
  const issuedValues = activeMission?.fireOrder?.computationSnapshot?.values || null;
  const issuedPolicy = activeMission?.fireOrder?.computationSnapshot?.activeCorrectionPolicy || null;
  const displayValues = hasFireOrder && issuedValues ? issuedValues : values;
  const displayPolicy = hasFireOrder && issuedPolicy ? issuedPolicy : model.activeCorrectionPolicy;
  const isMetCorrectionMode = [CORRECTION_MODE_MET_TO_TARGET, CORRECTION_MODE_MET_VE].includes(model.correctionMode);
  const isAdjustFire = isHubAdjustmentMission(activeMission);
  const correctionSelectValue = controls.selectedRegistrationCorrectionId?.startsWith?.('met:')
    ? model.correctionMode
    : controls.selectedRegistrationCorrectionId;
  const correctionSelectClassName = 'is-correction-selected fdc-prominent-block';
  const correctionLineDisabled = readOnly || hasFireOrder || !controls.selectedRegistrationCorrectionId || displayPolicy?.selectedLine === 'none';
  const isM17AdjustFirePrimary = Boolean(displayValues.isM17AdjustFirePrimary || activeAdjustFireMethod === ADJUST_FIRE_METHOD_M17);
  const chargeRequired = !hasFireOrder && !controls.selectedTableKey;
  const metCorrectionRequired = !isM17AdjustFirePrimary && isMetCorrectionMode && !model.selectedMetCorrection;
  const resolvedIssuedSpecialSummary = specialCorrectionIssuedSummary
    || buildIssuedSpecialCorrectionSummary(activeMission?.fireOrder);
  const issuedSpecialRows = Array.isArray(resolvedIssuedSpecialSummary?.rows) ? resolvedIssuedSpecialSummary.rows : [];
  const issuedSpecialMissing = Boolean(
    hasFireOrder
    && displaySpecialCorrectionEnabled
    && (!resolvedIssuedSpecialSummary || resolvedIssuedSpecialSummary.missing)
  );
  const effectiveSpecialAppliedSummary = hasFireOrder
    ? (issuedSpecialRows.length ? resolvedIssuedSpecialSummary : null)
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
  const adjustFireMethodRequired = Boolean(isAdjustFire && !hasFireOrder && !registrationWorkflow);
  const fireOrderDisabled = readOnly || adjustFireMethodRequired || chargeRequired || metCorrectionRequired || specialCorrectionApplyRequired;
  const controlsLockedUntilCharge = chargeRequired;
  const computationControlDisabled = readOnly || hasFireOrder || controlsLockedUntilCharge;
  const initialFireDataDisabled = readOnly || (!hasFireOrder && controlsLockedUntilCharge);
  const fireOrderDisabledTitle = adjustFireMethodRequired
    ? 'เลือกวิธีปรับการยิงก่อนออก Fire Order'
    : chargeRequired
      ? 'เลือก CHG ก่อนออก Fire Order'
      : metCorrectionRequired
        ? 'คำนวณและบันทึก Met Correction ก่อนออก Fire Order'
        : specialCorrectionApplyRequired
          ? 'Apply Special Correction ก่อนออก Fire Order'
          : undefined;
  const entryRangeUsesCht = isM17AdjustFirePrimary || (hasFireOrder && Boolean(displayValues.recordOfFireUsesChartRangeOnly));
  const entryRangeLabel = dualCompact
    ? 'ENTRY RG'
    : entryRangeUsesCht ? 'ENTRY RG: CHT' : hasFireOrder ? 'ENTRY RG: ADJ' : 'ENTRY RG';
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
  const selectedChargeChoice = controls.tableChoices.find((item) => String(item.key) === String(controls.selectedTableKey));
  const selectedCorrectionRecord = controls.correctionOptions?.registration?.find((item) => (
    String(item.id) === String(controls.selectedRegistrationCorrectionId || '')
  ));
  const correctionReadOnlyLabel = displaySpecialCorrectionEnabled
    ? 'SPECIAL CORRECTION'
    : !correctionSelectValue
      ? 'ไม่ใช้ตัวแก้'
      : selectedCorrectionRecord
        ? getCorrectionDisplayName(selectedCorrectionRecord, 'Precision Registration')
        : correctionSelectValue === CORRECTION_MODE_MET_TO_TARGET
          ? getMetCorrectionModeLabel('Met To Target', controls.matchingMetToTargetRecord)
          : correctionSelectValue === CORRECTION_MODE_MET_VE
            ? getMetCorrectionModeLabel('Met + VE', controls.matchingMetVeRecord)
            : model.correctionLabel || correctionSelectValue;
  const timeOfFlight = hubFirstPresent(
    displayValues?.tableReadings?.F?.tof,
    displayValues?.tableFReadingRow?.tof_sec,
  );
  const timeOfFlightDisplay = timeOfFlight == null ? '—' : `${formatCompactNumber(timeOfFlight)} s`;
  const [computationFeedbackState, setComputationFeedbackState] = useState('idle');
  const [firingDataGlowLatched, setFiringDataGlowLatched] = useState(false);
  const computationFeedbackTimerRef = useRef(null);
  const computationFeedbackContextRef = useRef('');
  const computationFingerprintRef = useRef('');
  const computationLoadingRef = useRef(Boolean(model.loadingTables));
  const computationFeedbackContext = [
    activeMission?.id || '',
    model.activeFiringPoint?.id || '',
    controls.selectedFiringUnitId || '',
  ].join(':');
  const computationFingerprint = JSON.stringify([
    controls.selectedTableKey || '',
    controls.selectedCurve || '',
    controls.selectedShell || '',
    controls.selectedFuze || '',
    controls.selectedRegistrationCorrectionId || '',
    controls.correctionLineOverride || '',
    displaySpecialCorrectionEnabled ? 1 : 0,
    displayValues.expressedChartRange ?? null,
    entryRangeValue ?? null,
    displayValues.chartDeflection ?? null,
    directionCorrectionDisplayValue ?? null,
    displayValues.deflectionToFire ?? null,
    displayValues.qe ?? null,
  ]);

  useEffect(() => () => {
    if (computationFeedbackTimerRef.current) clearTimeout(computationFeedbackTimerRef.current);
  }, []);

  useEffect(() => {
    const contextChanged = computationFeedbackContextRef.current !== computationFeedbackContext;
    const loading = Boolean(model.loadingTables);
    const wasLoading = computationLoadingRef.current;
    computationLoadingRef.current = loading;

    if (contextChanged) {
      computationFeedbackContextRef.current = computationFeedbackContext;
      computationFingerprintRef.current = computationFingerprint;
      setFiringDataGlowLatched(false);
      if (computationFeedbackTimerRef.current) clearTimeout(computationFeedbackTimerRef.current);
      computationFeedbackTimerRef.current = null;
      setComputationFeedbackState(
        loading
        && activeMission?.id
        && !readOnly
        && !hasFireOrder
        && !chargeRequired
          ? 'computing'
          : 'idle',
      );
      return;
    }

    const fingerprintChanged = computationFingerprintRef.current !== computationFingerprint;
    computationFingerprintRef.current = computationFingerprint;
    const feedbackEnabled = Boolean(
      activeMission?.id
      && !readOnly
      && !hasFireOrder
      && !chargeRequired
    );

    if (computationFeedbackTimerRef.current) clearTimeout(computationFeedbackTimerRef.current);
    computationFeedbackTimerRef.current = null;

    if (!feedbackEnabled) {
      setFiringDataGlowLatched(false);
      setComputationFeedbackState('idle');
      return;
    }

    if (loading) {
      setComputationFeedbackState('computing');
      return;
    }

    if (wasLoading || fingerprintChanged) {
      setFiringDataGlowLatched(true);
      setComputationFeedbackState('updated');
      computationFeedbackTimerRef.current = setTimeout(() => {
        setComputationFeedbackState('idle');
        computationFeedbackTimerRef.current = null;
      }, 1100);
    }
  }, [
    activeMission?.id,
    chargeRequired,
    computationFeedbackContext,
    computationFingerprint,
    hasFireOrder,
    model.loadingTables,
    readOnly,
  ]);

  const computationFeedbackClass = computationFeedbackState === 'computing'
    ? 'is-computing'
    : computationFeedbackState === 'updated'
      ? 'is-compute-updated'
      : '';
  const isLinkedEndOfMission = processingStateClass.includes('is-linked-eom');
  const isLinkedReady = processingStateClass.includes('is-linked-ready');
  const computationStatus = isLinkedEndOfMission
    ? { label: 'EOM', icon: Activity, className: 'is-eom' }
    : isLinkedReady
      ? { label: 'READY', icon: CheckCircle2, className: 'is-ready' }
      : computationFeedbackState === 'computing'
        ? { label: 'COMPUTING', icon: RefreshCw, className: 'is-computing' }
        : computationFeedbackState === 'updated'
          ? { label: 'UPDATED', icon: CheckCircle2, className: 'is-updated' }
          : null;
  const firingDataGlowEnabled = hasFireOrder
    || firingDataGlowLatched
    || computationFeedbackState !== 'idle';
  useEffect(() => {
    if (!isAdjustFire) {
      setRegistrationWorkflow('');
      return;
    }
    setRegistrationWorkflow(normalizeAdjustFireMethod(activeAdjustFireMethod, isPrecisionRegistrationWorkflow));
  }, [activeAdjustFireMethod, activeMission?.id, isAdjustFire, isPrecisionRegistrationWorkflow]);

  async function handleRegistrationWorkflowChange(value) {
    if (readOnly || hasFireOrder || savingRegistrationWorkflow) return;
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
        disabled={readOnly || linkAction.busy}
        title={`Reassign to ${linkAction.activeFiringPointName}`}
      >
        <span>Reassign</span>
      </button>
    ) : (
      <button
        type="button"
        className="hub-panel-action is-danger"
        onClick={linkAction.onUnlink}
        disabled={readOnly || linkAction.busy}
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
  const cancelEndOfMissionHeaderAction = canCancelEndOfMission ? (
    <button
      type="button"
      className="hub-panel-action is-warning hub-primary-cancel-eom-action"
      onClick={onCancelEndOfMission}
      disabled={cancellingEndOfMission}
      aria-label={cancelEndOfMissionScope === 'GROUP' ? 'ยกเลิก EOM ทั้งกลุ่ม Mass Fire' : 'ยกเลิก EOM ของ Unit และ Firing Point ปัจจุบัน'}
      title={cancelEndOfMissionScope === 'GROUP' ? 'ลบสถานะ EOM ของ Mass Fire ทั้งสองหน่วยพร้อมกัน' : 'ลบเฉพาะสถานะ EOM ของ Unit และ Firing Point ปัจจุบัน'}
    >
      <RotateCcw size={13} aria-hidden="true" />
      <span>{cancellingEndOfMission ? 'กำลังยกเลิก…' : cancelEndOfMissionScope === 'GROUP' ? 'ยกเลิก EOM ทั้งกลุ่ม' : 'ยกเลิก EOM'}</span>
    </button>
  ) : null;
  const transferRegistrationHeaderAction = dualCompact
    && !readOnly
    && model.selectedRegistrationCorrection?.id
    && !model.selectedRegistrationCorrection?.transferredFromCorrectionId
    && onOpenRegistrationTransfer ? (
      <button
        type="button"
        className="hub-panel-action hub-registration-transfer-header-action"
        onClick={() => onOpenRegistrationTransfer(model.selectedRegistrationCorrection)}
        aria-label="ถ่ายทอดตัวแก้ Precision Registration ไปหน่วยยิงอื่น"
        title="ถ่ายทอดตัวแก้ไปหน่วยยิงอื่น"
      >
        <ArrowRightLeft size={13} aria-hidden="true" />
        <span>ถ่ายทอดตัวแก้</span>
      </button>
    ) : null;
  const primaryHeaderActions = lazyZHeaderAction || transferRegistrationHeaderAction || linkHeaderAction || cancelEndOfMissionHeaderAction ? (
    <>
      {lazyZHeaderAction}
      {transferRegistrationHeaderAction}
      {linkHeaderAction}
      {cancelEndOfMissionHeaderAction}
    </>
  ) : null;
  const registrationWorkflowLabel = formatAdjustFireMethodLabel(registrationWorkflow);
  const precisionRegistrationHeaderControl = isAdjustFire ? (readOnly ? (
    <div className="hub-primary-registration-header-control is-readonly">
      <span
        className="hub-primary-registration-readonly-text"
        title={registrationWorkflowLabel}
      >
        {registrationWorkflowLabel}
      </span>
    </div>
  ) : (
    <div className="hub-primary-registration-header-control">
      <label className={`hub-primary-registration-type-field ${adjustFireMethodRequired ? 'is-required' : ''}`} aria-label="เลือกวิธีปรับการยิง">
        <select
          value={registrationWorkflow || ''}
          onChange={(event) => handleRegistrationWorkflowChange(event.target.value)}
          disabled={readOnly || savingRegistrationWorkflow || hasFireOrder}
          aria-required="true"
          aria-invalid={adjustFireMethodRequired}
        >
          <option value="" disabled>เลือกวิธีปรับการยิง</option>
          <option value={ADJUST_FIRE_METHOD_PRECISION}>Precision Registration</option>
          <option value={ADJUST_FIRE_METHOD_M17}>M17 Adjust Fire</option>
          <option value={ADJUST_FIRE_METHOD_TPQ36}>AN/TPQ-36</option>
          <option value={ADJUST_FIRE_METHOD_NONE}>ปรับการยิงปกติ</option>
        </select>
      </label>
    </div>
  )) : null;
  const primaryComputationStatus = computationStatus ? (
    <span
      className={`hub-primary-computation-status ${computationStatus.className}`}
      role="status"
      aria-live="polite"
      aria-label={`Primary Computation ${computationStatus.label}`}
    >
      <computationStatus.icon size={12} strokeWidth={2.2} aria-hidden="true" />
      <span>{computationStatus.label}</span>
    </span>
  ) : null;
  const primaryHeaderAddon = precisionRegistrationHeaderControl || primaryComputationStatus ? (
    <>
      {precisionRegistrationHeaderControl}
      {primaryComputationStatus}
    </>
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
      className={`hub-primary-computation-panel ${dualCompact ? 'is-dual-compact-panel' : ''} ${processingStateClass} ${computationFeedbackClass}`}
      headerAddon={primaryHeaderAddon}
      headerActions={primaryHeaderActions}
    >
      <div className={`hub-primary-compute ${readOnly ? 'is-mirror-readonly' : ''} ${dualCompact ? 'is-dual-compact' : ''}`}>
        <div className={`hub-compute-line hub-compute-controls ${showFiringUnitControl ? 'has-unit-control' : 'is-unit-control-hidden'}`}>
          {readOnly ? (
            <>
              {showFiringUnitControl && (
                <HubReadOnlyValue
                  label="หน่วยยิง"
                  value={formatFiringUnitName(
                    controls.firingUnits.find((unit) => String(unit.id) === String(controls.selectedFiringUnitId || '')),
                    controls.selectedFiringUnitId,
                  )}
                />
              )}
              <HubReadOnlyValue
                inline
                label="ส่วนบรรจุ"
                value={selectedChargeChoice ? formatChargeThaiLabel(selectedChargeChoice.charge, selectedChargeChoice.charge) : '—'}
                className={selectedChargeChoice ? 'fdc-charge-selected' : ''}
              />
              <HubReadOnlyValue inline label="มุมยิง" value={controls.selectedCurve === '1' ? 'มุมยิงใหญ่' : 'มุมยิงเล็ก'} />
              <HubReadOnlyValue inline label="ชนิดกระสุน" value={formatProjectileLabel(controls.selectedShell, { field: 'thai', includeEnglish: false })} />
              <HubReadOnlyValue inline label="ชนวน" value={formatFuzeLabel(controls.selectedFuze)} />
              <HubReadOnlyValue inline label="ตัวแก้พิเศษ" value={displaySpecialCorrectionEnabled ? 'เปิด' : 'ปิด'} />
            </>
          ) : (
            <>
              {showFiringUnitControl && (
                <HubComputeSelect label="หน่วยยิง" value={controls.selectedFiringUnitId} onChange={onFiringUnitChange || controls.setSelectedFiringUnitId} disabled={hasFireOrder}>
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
              <HubComputeSelect label="มุมยิง" value={controls.selectedCurve} onChange={controls.setSelectedCurve} disabled={computationControlDisabled}>
                {controls.curvesAvailable.map((curve) => (
                  <option key={curve} value={curve}>{curve === '1' ? 'มุมยิงใหญ่' : 'มุมยิงเล็ก'}</option>
                ))}
              </HubComputeSelect>
              <HubComputeSelect label="ชนิดกระสุน" value={controls.selectedShell} onChange={controls.setSelectedShell} disabled={computationControlDisabled}>
                {controls.projectiles.map((item) => (
                  <option key={item} value={item}>{formatProjectileLabel(item, { field: 'thai', includeEnglish: false })}</option>
                ))}
              </HubComputeSelect>
              <HubComputeSelect label="ชนวน" value={controls.selectedFuze} onChange={controls.setSelectedFuze} disabled={computationControlDisabled}>
                {controls.fuzeTypes.map((item) => <option key={item} value={item}>{formatFuzeLabel(item)}</option>)}
              </HubComputeSelect>
              <HubSpecialToggle
                enabled={displaySpecialCorrectionEnabled}
                onChange={onSpecialCorrectionToggle}
                disabled={computationControlDisabled || specialCorrectionToggleDisabled}
                title={specialCorrectionToggleTitle || undefined}
              />
            </>
          )}
        </div>

        <div className={`hub-compute-line hub-compute-correction ${readOnly ? 'is-mirror-readonly' : ''} ${displaySpecialCorrectionEnabled ? 'is-special-correction' : ''}`}>
          {readOnly ? (
            <>
              <HubReadOnlyValue
                inline
                label=""
                value={correctionReadOnlyLabel}
                className={`hub-mirror-correction-value ${
                  displaySpecialCorrectionEnabled
                  || correctionSelectValue
                  || (displayPolicy?.selectedLine && displayPolicy.selectedLine !== 'none')
                    ? 'fdc-prominent-block'
                    : ''
                }`.trim()}
              />
              <MirrorCorrectionFactorReadout policy={displayPolicy} />
            </>
          ) : displaySpecialCorrectionEnabled ? (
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
          {readOnly ? (
            <>
              <HubChip label={dualCompact ? 'ระยะเรขา' : 'CHT RANGE'} value={displayValues.expressedChartRange == null ? '—' : `${displayValues.expressedChartRange} m`} />
              <HubChip label={dualCompact ? 'ระยะเปิดตาราง' : entryRangeLabel} value={entryRangeValue == null ? '—' : `${entryRangeValue} m`} tone={entryRangeUsesCht ? 'text-fdc-yellow-text' : ''} glow={firingDataGlowEnabled} />
              <HubChip label={dualCompact ? 'เวลาชนวน' : 'TI'} value={displayValues.adjustedFuzeSetting == null ? '—' : displayValues.adjustedFuzeSetting} tone={displayValues.usesTimeFuze ? 'text-fdc-yellow-text' : ''} glow={firingDataGlowEnabled && displayValues.usesTimeFuze} />
              <HubChip label="เวลาแล่น" value={timeOfFlightDisplay} />
              <HubChip label={dualCompact ? 'มุมทิศเรขา' : 'CHT DF'} value={displayValues.chartDeflection} />
              <HubChip label={dualCompact ? 'ตัวแก้มุมเยื้อง' : directionCorrectionLabel} value={directionCorrectionDisplayValue} glow={firingDataGlowEnabled} inactive={directionCorrectionInactive} />
              <HubChip label={dualCompact ? 'ท.ที่ใช้ยิง' : 'DEFL ที่ใช้ยิง'} value={displayValues.deflectionToFire} glow={firingDataGlowEnabled} />
              <HubChip label={dualCompact ? 'มุมยิง' : 'QE'} value={displayValues.qe} tone="text-fdc-lime" glow={firingDataGlowEnabled} />
            </>
          ) : (
            <>
              <HubChip label={dualCompact ? 'ระยะเรขา' : 'CHT RANGE'} value={displayValues.expressedChartRange == null ? '—' : `${displayValues.expressedChartRange} m`} glow={chargeRequired} />
              <HubChip label={dualCompact ? 'ระยะเปิดตาราง' : entryRangeLabel} value={entryRangeValue == null ? '—' : `${entryRangeValue} m`} tone={entryRangeUsesCht ? 'text-fdc-yellow-text' : ''} glow={firingDataGlowEnabled} />
              <HubChip label={dualCompact ? 'เวลาชนวน' : 'TI'} value={displayValues.adjustedFuzeSetting == null ? '—' : displayValues.adjustedFuzeSetting} tone={displayValues.usesTimeFuze ? 'text-fdc-yellow-text' : ''} glow={firingDataGlowEnabled && displayValues.usesTimeFuze} />
              {dualCompact && <HubChip label="เวลาแล่น" value={timeOfFlightDisplay} />}
              <HubChip label={dualCompact ? 'มุมทิศเรขา' : 'CHT DF'} value={displayValues.chartDeflection} />
              <HubChip label={dualCompact ? 'ตัวแก้มุมเยื้อง' : directionCorrectionLabel} value={directionCorrectionDisplayValue} glow={firingDataGlowEnabled} inactive={directionCorrectionInactive} />
              <HubChip label={dualCompact ? 'ท.ที่ใช้ยิง' : 'DEFL ที่ใช้ยิง'} value={displayValues.deflectionToFire} glow={firingDataGlowEnabled} />
              <HubChip label={dualCompact ? 'มุมยิง' : 'QE'} value={displayValues.qe} tone="text-fdc-lime" glow={firingDataGlowEnabled} />
            </>
          )}
        </div>

        <div className="hub-primary-compute-footer">
          {readOnly ? (
            <button
              type="button"
              className="hub-primary-action-btn hub-primary-action-sheet hub-mirror-firing-sheet-btn"
              onClick={onOpenWorksheet}
              disabled={!hasFireOrder || !onOpenWorksheet}
            >
              <FileText size={13} strokeWidth={2.1} />
              <span>ดูแผ่นบันทึกการยิง</span>
            </button>
          ) : (
            <>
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
            <button
              type="button"
              className={`hub-primary-action-btn hub-primary-action-sheet ${evidenceAttention ? 'is-evidence-attention' : ''}`}
              onClick={onOpenWorksheet}
              disabled={!hasFireOrder}
              aria-label={evidenceAttention ? 'ส่งหลักฐานยิง มีหลักฐานรอส่ง' : 'ส่งหลักฐานยิง'}
              title={evidenceAttention ? 'มีหลักฐานยิงของ Unit + Firing Point นี้รอส่ง' : 'เปิดแผ่นบันทึกเพื่อส่งหลักฐานยิง'}
            >
              <FileText size={13} strokeWidth={2.1} />
              <span>ส่งหลักฐานยิง</span>
            </button>
          )}
          {hasFireOrder ? (
            <div className="hub-primary-reissue-stack">
              <button
                type="button"
                className="hub-primary-action-btn hub-primary-action-fo hub-primary-reissue-btn"
                onClick={() => onReissueFireOrder?.(captureComputationSnapshot(model.issueSnapshot))}
                disabled={readOnly || !canReissueFireOrder || !onReissueFireOrder}
                title={canReissueFireOrder ? 'ออก Fire Order execution ถัดไป' : 'ต้องจบภารกิจของ Fire Order ปัจจุบันก่อน'}
              >
                <Send size={13} strokeWidth={2.1} />
                <span>ออกคำสั่งยิงใหม่</span>
              </button>
              <button
                type="button"
                className="hub-primary-action-btn hub-primary-action-danger"
                onClick={onDeleteFireOrder}
                disabled={readOnly || deletingFireOrder}
              >
                <Trash2 size={13} strokeWidth={2.1} />
                <span>{deletingFireOrder ? 'กำลังลบ...' : 'Cancel'}</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="hub-primary-action-btn hub-primary-action-fo"
              onClick={() => onOpenFireOrder?.(captureComputationSnapshot(model.issueSnapshot))}
              disabled={readOnly || fireOrderDisabled}
              title={fireOrderDisabledTitle}
            >
              <Send size={13} strokeWidth={2.1} />
              <span>Fire Order</span>
            </button>
          )}
            </>
          )}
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
            <HubMetric label="POS FZ" value={fmtCorrectionTotal(pos.posFuzeCorr)} tone="text-fdc-yellow-text" />
          </div>
        </div>
      )}
      <div className="hub-met-correction-line">
        <div className="hub-met-correction-line-title">RK / TK / DK</div>
        <div className="hub-correction-values">
          <HubMetric label="RK" value={fmtCorrectionTotal(factors.rk)} tone="text-fdc-lime" />
          <HubMetric label="TK" value={fmtCorrectionTotal(factors.tk)} tone="text-cyan-300" />
          <HubMetric label="DK" value={fmtCorrectionTotal(factors.dk)} tone="text-fdc-yellow-text" />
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
  expandable = true,
  hiddenChartEntityIds = new Set(),
  onHideEntity = null,
  onEditObserver = null,
}) {
  const activeUnitLabelByPointId = useMemo(() => {
    if (!selectedFiringPointId || !selectedGunId) return null;
    const unit = (scenario?.firingUnits || []).find((item) => String(item.id) === String(selectedGunId));
    if (!unit) return null;
    return { [String(selectedFiringPointId)]: formatFiringUnitName(unit, unit.id) };
  }, [scenario?.firingUnits, selectedFiringPointId, selectedGunId]);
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
      expandable={expandable}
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
            singleActiveFiringPointMode
            safetyPreviewEntityTypes={HUB_CHART_ENTITY_TYPES}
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
            firingPointUnitLabelById={activeUnitLabelByPointId}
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
            visibilityPolicy="user"
            hiddenEntityIds={hiddenChartEntityIds}
            onHideEntity={onHideEntity}
            onEditObserver={onEditObserver}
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
            aria-pressed={isActive}
            aria-label={`${option.label}${isApplied ? ' · APPLIED' : ''}`}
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
        <strong className="text-fdc-yellow-text">{chargeCheck.primaryDisplay || 'CHG —'}</strong>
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
  showActions = true,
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
            <HubSpecialFlowTitle title="REG CORR" value={specialRegTitle} tone="text-fdc-yellow-text" />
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
              <HubSpecialSmallMetric label="DK" value={regFactors.dk || '—'} tone="text-fdc-yellow-text" />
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
                <HubSpecialFlowTitle title="MET + VE" value={metVeTitle} tone="text-fdc-yellow-text" />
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
                    <HubSpecialSmallMetric label="POS FZ" value={posCorr.posFz} tone="text-fdc-yellow-text" />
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
      {showActions && <div className="hub-special-footer is-split">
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
      </div>}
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
  onOpenRegistrationTransfer,
  onMetRecordsChanged,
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
}) {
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
  const canTransferRegistration = Boolean(
    selectedRegistration?.id
    && !selectedRegistration?.transferredFromCorrectionId
    && onOpenRegistrationTransfer
  );
  const headerCounts = (
    <div className="hub-correction-header-counts">
      <span>CONC <strong>{counts.concurrent}</strong></span>
      <span>MET+VE <strong>{counts.metVE}</strong></span>
      <span>SUB <strong>{counts.subsequent}</strong></span>
    </div>
  );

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
        className="hub-correction-summary-panel"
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
      title="ตัวแก้"
      icon={Activity}
      className="hub-correction-summary-panel hub-correction-standard-panel"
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
            <div className="hub-correction-meta hub-correction-registration-meta">
              <HubMetric label="ประเภท" value="ยิงหาหลักฐานประณีต" />
              <HubMetric label="หมู่วันเวลา" value={<DtgText value={registrationMeta.dtg || selectedRegistration.createdAt} />} />
              <HubMetric label="หมายเลขเป้าหมาย" value={source.targetNumber || selectedRegistration.sourceMissionId} />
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

        {selectedRegistration && (
          <div className="hub-correction-transfer-footer">
            <button
              type="button"
              className="hub-primary-action-btn hub-correction-transfer-btn"
              onClick={() => onOpenRegistrationTransfer?.(selectedRegistration)}
              disabled={!canTransferRegistration}
              title={canTransferRegistration ? 'ถ่ายทอดตัวแก้ Precision Registration ไปหน่วยยิงอื่น' : 'ตัวแก้นี้เกิดจากการถ่ายทอดและห้ามถ่ายทอดต่อ'}
            >
              <ArrowRightLeft size={14} strokeWidth={2.1} aria-hidden="true" />
              <span>ถ่ายทอดตัวแก้</span>
            </button>
          </div>
        )}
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
        <HubMetric label="SELECTED" value={selectedCharge ? `${selectedCharge.weaponType} / ${selectedCharge.charge}` : 'NO CHARGE'} tone="text-fdc-yellow-text" />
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
  alternateContent = null,
  alternateHeaderActions = null,
  defaultView = 'safety',
}) {
  const hasAlternateContent = alternateContent != null;
  const [activeView, setActiveView] = useState(hasAlternateContent ? defaultView : 'safety');
  const showingLog = hasAlternateContent && activeView === 'log';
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
  const safetyContent = !selectedFiringPointId ? (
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
  );

  return (
    <HubPanel
      title={showingLog ? 'LOG' : 'SAFETY - T'}
      icon={showingLog ? ScrollText : ShieldCheck}
      onTitleClick={hasAlternateContent ? () => setActiveView((current) => current === 'log' ? 'safety' : 'log') : null}
      titleActionLabel={hasAlternateContent ? `สลับเป็น ${showingLog ? 'SAFETY - T' : 'LOG'}` : ''}
      className={`hub-safety-t-panel ${showingLog ? 'is-log-mode' : 'is-safety-mode'}`}
      actionLabel="DETAIL"
      onAction={showingLog ? null : onOpenDetail}
      headerActions={showingLog ? alternateHeaderActions : conductSafetyAction}
      headerAddon={showingLog ? null : metadataHeader}
    >
      {hasAlternateContent
        ? (showingLog
          ? <div className="hub-dual-mode-content is-log">{alternateContent}</div>
          : <div className="hub-dual-mode-content is-safety">{safetyContent}</div>)
        : safetyContent}
    </HubPanel>
  );
}

function useGunEvidenceAttention({
  missionId = '',
  firingUnitId = '',
  firingPointId = '',
  executionId = '',
  enabled = false,
  socket = null,
  connectionState = '',
}) {
  const [attention, setAttention] = useState({ required: false, pendingCount: 0, staleCount: 0 });
  const requestVersionRef = useRef(0);
  const load = useCallback(async () => {
    const requestVersion = ++requestVersionRef.current;
    if (!enabled || !missionId || !firingUnitId || !firingPointId) {
      if (requestVersion === requestVersionRef.current) {
        setAttention({ required: false, pendingCount: 0, staleCount: 0 });
      }
      return null;
    }
    try {
      const { data } = await api.get(`/missions/${missionId}/gun-evidence-attention`, {
        params: {
          firingUnitId,
          firingPointId,
          ...(executionId ? { executionId } : {}),
        },
      });
      const next = {
        required: data?.attentionRequired === true,
        pendingCount: Number(data?.pendingCount || 0),
        staleCount: Number(data?.staleCount || 0),
      };
      if (requestVersion === requestVersionRef.current) setAttention(next);
      return next;
    } catch {
      if (requestVersion === requestVersionRef.current) {
        setAttention({ required: false, pendingCount: 0, staleCount: 0 });
      }
      return null;
    }
  }, [enabled, executionId, firingPointId, firingUnitId, missionId]);

  useEffect(() => {
    const queue = createRefreshQueue(() => load(), { batchMs: 80 });
    queue.request({ source: 'initial' }, { immediate: true }).catch(() => {});
    const refresh = (payload = {}) => {
      const payloadMissionId = String(payload?.missionId || payload?.mission?.id || '');
      if (payloadMissionId && payloadMissionId !== String(missionId || '')) return;
      queue.request({ source: 'socket', ...payload }).catch(() => {});
    };
    const refreshVisible = () => {
      if (document.visibilityState === 'visible') queue.request({ source: 'visibility' }).catch(() => {});
    };
    socket?.on('round:updated', refresh);
    socket?.on('firing-sheet:updated', refresh);
    socket?.on('gunline:commands:updated', refresh);
    document.addEventListener('visibilitychange', refreshVisible);
    const realtimeOnline = connectionState ? connectionState === 'online' : Boolean(socket?.connected);
    const timer = !realtimeOnline && enabled
      ? window.setInterval(() => queue.request({ source: 'offline-poll' }).catch(() => {}), 5000)
      : null;
    return () => {
      requestVersionRef.current += 1;
      if (timer) window.clearInterval(timer);
      socket?.off('round:updated', refresh);
      socket?.off('firing-sheet:updated', refresh);
      socket?.off('gunline:commands:updated', refresh);
      document.removeEventListener('visibilitychange', refreshVisible);
      queue.dispose();
    };
  }, [connectionState, enabled, load, missionId, socket]);

  return attention;
}

function FdcFireConfirmModal({
  open,
  onClose,
  onConfirm,
  busy = false,
  error = '',
  targetLabel = '',
  firingUnitLabel = '',
  progressLabel = '',
  phase = '',
}) {
  const phaseLabel = String(phase || '').toUpperCase() === 'ADJUST'
    ? 'ปรับการยิง'
    : 'ยิงหาผล';
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="ยืนยันคำสั่ง FIRE"
      ariaLabel="ยืนยันคำสั่ง FIRE"
      accessible
      variant="hud-center"
      panelClassName="fdc-fire-confirm-modal"
    >
      <div className="fdc-fire-confirm-content">
        <div className="fdc-fire-confirm-warning" role="status">
          ตรวจสอบเป้าหมาย หน่วยยิง และนัดยิงก่อนยืนยัน
        </div>
        <dl className="fdc-fire-confirm-details">
          <div><dt>เป้าหมาย</dt><dd>{targetLabel || '—'}</dd></div>
          <div><dt>หน่วยยิง</dt><dd>{firingUnitLabel || '—'}</dd></div>
          <div><dt>ลำดับยิง</dt><dd>{progressLabel || '—'}</dd></div>
          <div><dt>ประเภท</dt><dd>{phaseLabel}</dd></div>
        </dl>
        {error ? <div className="fdc-fire-confirm-error" role="alert">{error}</div> : null}
        <div className="fdc-fire-confirm-actions">
          <button
            type="button"
            className="fdc-fire-confirm-cancel"
            onClick={onClose}
            disabled={busy}
            data-modal-autofocus
          >
            ยกเลิก
          </button>
          <button
            type="button"
            className="fdc-fire-confirm-submit"
            onClick={onConfirm}
            disabled={busy}
            aria-busy={busy ? 'true' : 'false'}
          >
            {busy ? 'กำลังยืนยัน FIRE...' : 'ยืนยัน FIRE'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

function MassFireCancelConfirmModal({
  open,
  onClose,
  onConfirm,
  busy = false,
  error = '',
  targetLabel = '',
  firingUnitLabel = '',
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="ลบ MASS FIRE FIRING SHEET"
      ariaLabel="ยืนยันลบ Mass Fire Firing Sheet ทั้งกลุ่ม"
      accessible
      variant="hud-center"
      panelClassName="fdc-fire-confirm-modal"
    >
      <div className="fdc-fire-confirm-content">
        <div className="fdc-fire-confirm-warning" role="alert">
          การลบนี้ถาวร: Firing Sheet ของ LEFT, RIGHT และ HIGHER รวม Record of Fire และประวัติ FIRE ของทั้งสองหน่วยจะถูกลบ และไม่สามารถกู้คืนได้
        </div>
        <dl className="fdc-fire-confirm-details">
          <div><dt>เป้าหมาย</dt><dd>{targetLabel || '—'}</dd></div>
          <div><dt>หน่วยยิง</dt><dd>{firingUnitLabel || '2 หน่วยยิง'}</dd></div>
          <div><dt>Firing Sheet</dt><dd>LEFT + RIGHT + HIGHER</dd></div>
          <div><dt>ข้อมูลที่จะลบ</dt><dd>Record of Fire · FIRE history · หลักฐานยิง</dd></div>
        </dl>
        {error ? <div className="fdc-fire-confirm-error" role="alert">{error}</div> : null}
        <div className="fdc-fire-confirm-actions">
          <button
            type="button"
            className="fdc-fire-confirm-cancel"
            onClick={onClose}
            disabled={busy}
            data-modal-autofocus
          >
            กลับ
          </button>
          <button
            type="button"
            className="fdc-fire-confirm-submit"
            onClick={onConfirm}
            disabled={busy}
            aria-busy={busy ? 'true' : 'false'}
          >
            {busy ? 'กำลังลบ Firing Sheet...' : 'ลบ Firing Sheet ทั้งกลุ่ม'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

function GunlineStatusPanel({
  scenarioId,
  fireStationId = '',
  firingUnitId,
  firingUnitGunCount = 0,
  firingPointId,
  missionId,
  fireOrderIssued = false,
  socket,
  connectionState = '',
  userId = '',
  simulationScope = 'hub',
  simulationSurface = 'HUB',
  showSimulationControl = false,
  simulationDisabledReason = '',
  canSimulate = false,
  canFire = false,
  readOnly = false,
  endOfMission = null,
  targetLabel = '',
  firingUnitLabel = '',
}) {
  const [rows, setRows] = useState([]);
  const [fireAction, setFireAction] = useState(null);
  const [statusEndOfMission, setStatusEndOfMission] = useState(false);
  const [loading, setLoading] = useState(false);
  const [firing, setFiring] = useState(false);
  const [holding, setHolding] = useState(false);
  const [readyingGunNumber, setReadyingGunNumber] = useState(null);
  const [simulationEnabled, setSimulationEnabled] = useState(false);
  const [error, setError] = useState('');
  const [fireConfirmationOpen, setFireConfirmationOpen] = useState(false);
  const [fireConfirmationError, setFireConfirmationError] = useState('');
  const pairEndOfMission = typeof endOfMission === 'boolean'
    ? endOfMission
    : statusEndOfMission;
  const waitingRows = useMemo(
    () => buildWaitingGunlineRows(firingUnitGunCount),
    [firingUnitGunCount],
  );
  const waitingForFireOrder = Boolean(firingUnitId && !fireOrderIssued);
  const simulationPreferenceKey = useMemo(() => buildGunlineSimulationPreferenceKey({
    userId,
    scenarioId,
    scope: simulationScope,
  }), [scenarioId, simulationScope, userId]);

  useEffect(() => {
    const storage = typeof window === 'undefined' ? null : window.localStorage;
    setSimulationEnabled(readGunlineSimulationPreference(storage, simulationPreferenceKey));
  }, [simulationPreferenceKey]);

  const handleSimulationToggle = useCallback(() => {
    if (!canSimulate || readOnly || pairEndOfMission) return;
    setSimulationEnabled((current) => {
      const next = !current;
      const storage = typeof window === 'undefined' ? null : window.localStorage;
      writeGunlineSimulationPreference(storage, simulationPreferenceKey, next);
      return next;
    });
  }, [canSimulate, pairEndOfMission, readOnly, simulationPreferenceKey]);

  const loadStatus = useCallback(async () => {
    const context = { scenarioId, missionId, firingUnitId, firingPointId };
    if (!fireOrderIssued || !hasCompleteGunlineStatusContext(context)) {
      setRows(firingUnitId ? waitingRows : []);
      setFireAction(null);
      setStatusEndOfMission(false);
      setError('');
      return;
    }
    setLoading(true);
    try {
      const params = {
        scenarioId,
        firingUnitId,
        ...(fireStationId ? { fireStationId } : {}),
        ...(simulationSurface ? { simulationSurface } : {}),
      };
      if (missionId) params.missionId = missionId;
      if (firingPointId) params.firingPointId = firingPointId;
      const { data } = await api.get('/gunline/status', { params });
      setRows(Array.isArray(data?.rows) ? data.rows : []);
      setFireAction(data?.fireAction || null);
      setStatusEndOfMission(data?.endOfMission === true);
      setError('');
    } catch (err) {
      setError(isGunlineStatusContextRequiredError(err)
        ? ''
        : err.response?.data?.error || 'LOAD FAILED');
    } finally {
      setLoading(false);
    }
  }, [scenarioId, fireStationId, fireOrderIssued, firingUnitId, firingPointId, missionId, simulationSurface, waitingRows]);

  useEffect(() => {
    const queue = createRefreshQueue(() => loadStatus(), { batchMs: 80 });
    queue.request({ source: 'initial' }, { immediate: true }).catch(() => {});
    const context = { scenarioId, missionId, firingUnitId, firingPointId };
    const refresh = (payload = {}) => {
      if (!gunlineStatusEventMatchesContext(payload, context)) return;
      queue.request({ source: 'socket', ...payload }).catch(() => {});
    };
    const refreshMission = (payload = {}) => {
      const payloadMissionId = String(payload?.missionId || payload?.mission?.id || payload?.id || '');
      if (missionId && payloadMissionId && payloadMissionId !== String(missionId)) return;
      queue.request({ source: 'mission-socket', ...payload }).catch(() => {});
    };
    const refreshVisible = () => {
      if (document.visibilityState !== 'visible') return;
      queue.request({ source: 'visibility' }).catch(() => {});
    };
    socket?.on('gunline:commands:updated', refresh);
    socket?.on('fireorder:issued', refreshMission);
    socket?.on('firing-sheet:updated', refreshMission);
    const unsubscribeMutationRefresh = subscribeMutationRefresh((detail = {}) => {
      if (!isGunEvidenceDispatchMutation(detail, context)) return;
      return queue.request({ source: 'local-gun-evidence-dispatch', ...detail }, { immediate: true });
    });
    document.addEventListener('visibilitychange', refreshVisible);
    const realtimeOnline = connectionState
      ? connectionState === 'online'
      : Boolean(socket?.connected);
    const timer = !realtimeOnline && scenarioId && firingUnitId
      ? window.setInterval(() => queue.request({ source: 'offline-poll' }).catch(() => {}), 5000)
      : null;
    return () => {
      if (timer) window.clearInterval(timer);
      socket?.off('gunline:commands:updated', refresh);
      socket?.off('fireorder:issued', refreshMission);
      socket?.off('firing-sheet:updated', refreshMission);
      unsubscribeMutationRefresh();
      document.removeEventListener('visibilitychange', refreshVisible);
      queue.dispose();
    };
  }, [connectionState, firingPointId, firingUnitId, loadStatus, missionId, scenarioId, socket]);

  useEffect(() => {
    setFireConfirmationOpen(false);
    setFireConfirmationError('');
  }, [firingPointId, firingUnitId, missionId]);

  const handleFire = useCallback(() => {
    if (pairEndOfMission || !canFire || !fireAction?.canFire || firing || loading) return;
    setFireConfirmationError('');
    setFireConfirmationOpen(true);
  }, [canFire, fireAction?.canFire, firing, loading, pairEndOfMission]);

  const confirmFire = useCallback(async () => {
    if (pairEndOfMission || !canFire || !fireAction?.canFire || firing || loading) return;
    const shotNumber = Number(fireAction.shotNumber || 1);
    setFireConfirmationError('');
    setFiring(true);
    try {
      const { data } = await api.post('/gunline/status/fire', {
        scenarioId,
        fireStationId: fireStationId || undefined,
        missionId,
        firingUnitId,
        firingPointId,
        expectedFiringUnitId: firingUnitId,
        expectedFiringPointId: firingPointId,
        expectedShotNumber: shotNumber,
        simulationSurface,
      });
      await loadStatus();
      toast.success(`FIRE CONFIRMED · SHOT ${data?.shotNumber ?? shotNumber}`);
      setFireConfirmationOpen(false);
    } catch (err) {
      const message = err.response?.data?.error || 'FIRE CONFIRMATION FAILED';
      setFireConfirmationError(message);
      toast.error(message);
      await loadStatus();
    } finally {
      setFiring(false);
    }
  }, [canFire, fireAction, fireStationId, firing, firingPointId, firingUnitId, loadStatus, loading, missionId, pairEndOfMission, scenarioId, simulationSurface]);

  const handleHoldAll = useCallback(async () => {
    if (
      !simulationEnabled
      || !canSimulate
      || pairEndOfMission
      || readOnly
      || holding
      || loading
      || !fireAction?.shotNumber
    ) return;
    setHolding(true);
    try {
      const { data } = await api.post('/gunline/status/hold', {
        scenarioId,
        fireStationId: fireStationId || undefined,
        missionId,
        firingUnitId,
        firingPointId,
        shotNumber: Number(fireAction.shotNumber),
        simulationSurface,
      });
      await loadStatus();
      toast.success(`HOLD ${data?.count ?? 0} GUN(S)`);
    } catch (err) {
      toast.error(err.response?.data?.error || 'เปลี่ยนสถานะ HOLD ไม่สำเร็จ');
      await loadStatus();
    } finally {
      setHolding(false);
    }
  }, [
    canSimulate,
    fireAction?.shotNumber,
    fireStationId,
    firingPointId,
    firingUnitId,
    holding,
    loadStatus,
    loading,
    missionId,
    pairEndOfMission,
    readOnly,
    scenarioId,
    simulationEnabled,
    simulationSurface,
  ]);

  const handleToggleReady = useCallback(async (row) => {
    const gunNumber = Number(row?.gunNumber);
    const status = String(row?.status || '').toUpperCase();
    if (
      !canSimulate
      || !simulationEnabled
      || pairEndOfMission
      || !row?.readyAllowed
      || !row?.command?.id
      || !Number.isInteger(gunNumber)
      || !fireAction?.shotNumber
      || readyingGunNumber != null
    ) return;
    const nextReady = status !== 'READY';
    setReadyingGunNumber(gunNumber);
    try {
      await api.post('/gunline/status/ready', {
        scenarioId,
        missionId,
        firingUnitId,
        firingPointId,
        fireStationId: fireStationId || undefined,
        gunNumber,
        shotNumber: Number(fireAction.shotNumber),
        ready: nextReady,
        simulationSurface,
      });
      await loadStatus();
      toast.success(`G${gunNumber} · ${nextReady ? 'READY' : 'HOLD'}`);
    } catch (err) {
      toast.error(err.response?.data?.error || `เปลี่ยนสถานะ G${gunNumber} ไม่สำเร็จ`);
      await loadStatus();
    } finally {
      setReadyingGunNumber(null);
    }
  }, [
    canSimulate,
    fireAction?.shotNumber,
    fireStationId,
    firingPointId,
    firingUnitId,
    loadStatus,
    missionId,
    pairEndOfMission,
    readyingGunNumber,
    scenarioId,
    simulationEnabled,
    simulationSurface,
  ]);
  const fireDisabled = pairEndOfMission || !canFire || !fireAction?.canFire || firing || loading;
  const holdDisabled = pairEndOfMission
    || readOnly
    || !canSimulate
    || !simulationEnabled
    || holding
    || loading
    || !rows.some((row) => row?.requiredToFire && String(row?.status || '').toUpperCase() === 'READY');
  const fireProgressLabel = formatGunlineShotProgressLabel(fireAction || {}, fireAction?.shotNumber || 1);
  const readyGate = getGunlineReadyGatePresentation(rows, { endOfMission: pairEndOfMission });
  const simulationDisabled = !canSimulate || readOnly || pairEndOfMission || waitingForFireOrder;
  const simulationControlVisible = showSimulationControl
    || (canSimulate && !readOnly && !pairEndOfMission);
  const simulationControlTitle = pairEndOfMission
    ? 'ภารกิจจบแล้ว ไม่สามารถควบคุมปืนได้'
    : waitingForFireOrder
      ? 'รอ Fire Order ของ Unit/FP ที่เลือก'
    : simulationDisabledReason || (simulationEnabled ? 'ปิดโหมดควบคุมปืน' : 'เปิดโหมดควบคุมปืน');
  const simulationToggle = simulationControlVisible ? (
    <button
      type="button"
      role="switch"
      aria-checked={simulationEnabled ? 'true' : 'false'}
      className={`hub-gunline-simulation-toggle ${simulationEnabled ? 'is-on' : ''}`}
      onClick={handleSimulationToggle}
      disabled={simulationDisabled}
      title={simulationControlTitle}
      aria-label={simulationDisabled
        ? `ควบคุมปืนไม่ได้: ${simulationControlTitle}`
        : `${simulationEnabled ? 'ปิด' : 'เปิด'}โหมดควบคุมปืน`}
    >
      <span className="hub-gunline-simulation-indicator" aria-hidden="true" />
      <span>ควบคุมปืน</span>
    </button>
  ) : null;
  const readyGateHeaderLabel = waitingForFireOrder ? 'รอ FIRE ORDER' : readyGate.headerLabel;
  const readyGateHeader = readyGateHeaderLabel ? (
    <span
      className="hub-gunline-header-status"
      role="status"
      aria-live="polite"
      title={readyGateHeaderLabel}
    >
      {readyGateHeaderLabel}
    </span>
  ) : null;
  const fireActionButton = (
    <button
      type="button"
      className="hub-gunline-footer-action hub-gunline-fire-action"
      onClick={handleFire}
      disabled={fireDisabled}
      title={fireAction?.reason || `CONFIRM FIRE · SHOT ${fireAction?.shotNumber || 1}`}
      aria-label={`ยืนยัน FIRE ${fireProgressLabel}`}
      aria-busy={firing ? 'true' : 'false'}
    >
      <strong>{firing ? 'FIRING...' : 'FIRE'}</strong>
      <span>{fireProgressLabel}</span>
    </button>
  );
  const holdActionButton = (
    <button
      type="button"
      className="hub-gunline-footer-action hub-gunline-hold-action"
      onClick={handleHoldAll}
      disabled={holdDisabled}
      title="เปลี่ยนปืนที่ READY ในนัดปัจจุบันเป็น HOLD"
      aria-label={`HOLD ปืนที่ READY ${fireProgressLabel}`}
      aria-busy={holding ? 'true' : 'false'}
    >
      <strong>{holding ? 'HOLDING...' : 'HOLD'}</strong>
      <span>{fireProgressLabel}</span>
    </button>
  );

  return (
    <>
    <HubPanel
      title="GUNLINE STATUS"
      icon={RadioTower}
      className={`hub-gunline-panel ${readOnly ? 'is-readonly' : ''} ${pairEndOfMission ? 'is-end-of-mission' : ''}`}
      headerAddon={readyGateHeader}
      headerActions={simulationToggle}
    >
      {!firingUnitId ? (
        <div className="hub-processing-gate compact">
          <strong>SELECT FIRING UNIT</strong>
          <span>Gunline waits for active unit</span>
        </div>
      ) : (
        <div className="hub-gunline-body">
          {error && <div className="hub-gunline-error">{error}</div>}
          {!error && pairEndOfMission && (
            <div className="hub-gunline-eom-status" role="status" aria-live="polite">
              จบภารกิจ / END OF MISSION
            </div>
          )}
          {!error && readyGate.bodyReason && (
            <div className="hub-gunline-ready-gate" role="status">
              {readyGate.bodyReason} ก่อนเปิด READY
            </div>
          )}
          <div className="hub-gunline-list">
            {rows.map((row) => {
              const command = row.command || {};
              const status = row.status || (command.id ? 'NOT_READY' : 'NO_CMD');
              const statusReady = status === 'READY';
              const statusFired = status === 'FIRED';
              const statusHold = status === 'HOLD';
              const statusNoCommand = status === 'NO_CMD';
              const statusWaiting = status === 'WAITING_FIRE_ORDER';
              const evidenceBlocked = row.readyBlockedCode === 'GUN_EVIDENCE_NOT_DISPATCHED';
              const isUpdatingReady = Number(readyingGunNumber) === Number(row.gunNumber);
              const readyDisabled = !canSimulate
                || !simulationEnabled
                || pairEndOfMission
                || !row.readyAllowed
                || !command.id
                || statusFired
                || readyingGunNumber != null;
              const statusLabel = statusFired
                ? 'FIRED'
                : statusReady
                  ? 'READY'
                  : statusHold
                    ? 'HOLD'
                    : statusWaiting
                      ? 'WAITING'
                    : statusNoCommand
                      ? 'NO CMD'
                      : 'NOT READY';
              const buttonLabel = `GUN ${row.gunNumber} ${statusLabel}`;
              const assignmentClass = gunlineRowAssignmentClass(row);
              return (
                <button
                  type="button"
                  key={row.gunNumber}
                  className={`hub-gunline-row ${statusFired ? 'is-fired' : statusReady ? 'is-ready' : statusHold ? 'is-hold' : (statusNoCommand || statusWaiting) ? 'is-no-command' : 'is-not-ready'} ${assignmentClass} ${evidenceBlocked ? 'is-evidence-blocked' : ''} ${!readyDisabled ? 'is-interactive' : ''}`}
                  onClick={() => handleToggleReady(row)}
                  disabled={readyDisabled}
                  aria-pressed={statusReady ? 'true' : 'false'}
                  aria-busy={isUpdatingReady ? 'true' : 'false'}
                  aria-label={`${buttonLabel}${!readyDisabled ? ' กดเพื่อเปลี่ยนสถานะ' : ''}`}
                  title={pairEndOfMission ? 'จบภารกิจแล้ว' : row.readyBlockedReason || row.displayName || buttonLabel}
                >
                  <strong className="hub-gunline-gun-label">GUN {row.gunNumber}</strong>
                  <span className="hub-gunline-status-label">{statusLabel}</span>
                </button>
              );
            })}
            {!rows.length && !loading && (
              <div className="hub-gunline-empty">NO GUNLINE DEVICE</div>
            )}
          </div>
          {!readOnly && !pairEndOfMission && (
            <footer className="hub-gunline-footer" aria-label="Gunline group actions">
              {holdActionButton}
              {fireActionButton}
            </footer>
          )}
        </div>
      )}
    </HubPanel>
    <FdcFireConfirmModal
      open={fireConfirmationOpen}
      busy={firing}
      error={fireConfirmationError}
      targetLabel={targetLabel}
      firingUnitLabel={firingUnitLabel}
      progressLabel={fireProgressLabel}
      phase={fireAction?.phase}
      onClose={() => {
        if (firing) return;
        setFireConfirmationOpen(false);
        setFireConfirmationError('');
      }}
      onConfirm={confirmFire}
    />
    </>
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
  onClearTargets,
  clearTargetsBusy = false,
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
  onOpenRegistrationTransfer,
  onDeleteFireOrder,
  onCancelEndOfMission,
  onDeleteMission,
  deletingFireOrder,
  cancellingEndOfMissionKey = '',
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
  hiddenChartEntityIds = new Set(),
  chartVisibilityBusyKey = '',
  onSetChartEntityHidden,
  onHideChartEntity,
  onEditObserver,
  observerCoordinateBusyId = '',
  onClearObserverCoordinate,
  onEntityActivatorChange,
  onPublishFdoWorkspace,
}) {
  const { updateSafetyConfig, socket, connectionState } = useScenario();
  const { registerHubSurface } = useCffAlertSurface();
  const hubAlertRegistrationId = useId();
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
  const [hubSummarySurface, setHubSummarySurface] = useState('summary');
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
  const [hubPointOrderSaving, setHubPointOrderSaving] = useState(false);
  const [hubObserverOrder, setHubObserverOrder] = useState([]);
  const [hubObserverOrderSaving, setHubObserverOrderSaving] = useState(false);
  const [hoveredHubFiringPointId, setHoveredHubFiringPointId] = useState(null);
  const [hoveredHubMissionId, setHoveredHubMissionId] = useState(null);
  const [selectedHubManualTargetPositionId, setSelectedHubManualTargetPositionId] = useState('');
  const [selectedHubPreviewEntityRequest, setSelectedHubPreviewEntityRequest] = useState(null);
  const [hubSelectedFiringUnitId, setHubSelectedFiringUnitId] = useState('');
  const hubUnitInitializedKeyRef = useRef('');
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
  const entityActivationSequenceRef = useRef(0);
  const entityActivationDeferredRef = useRef(null);
  const entityActivationInFlightRef = useRef('');
  const [pendingEntityActivation, setPendingEntityActivation] = useState(null);
  const resetHubSpecialCorrectionState = useCallback(() => {
    setComputingHubSpecial(false);
    setApplyingHubSpecial(false);
    setHubSpecialWorkflow(null);
    setSpecialPlotMode('aol');
  }, []);
  const requestEntityActivation = useCallback((request) => {
    if (entityActivationDeferredRef.current) {
      return Promise.reject(new Error('กำลัง Activate Entity context ก่อนหน้า'));
    }
    const requestId = `hub-entity-${++entityActivationSequenceRef.current}`;
    return new Promise((resolve, reject) => {
      entityActivationDeferredRef.current = { requestId, resolve, reject };
      setPendingEntityActivation({ ...request, requestId });
    });
  }, []);

  useEffect(() => {
    onEntityActivatorChange?.(requestEntityActivation);
    return () => {
      onEntityActivatorChange?.(null);
      const deferred = entityActivationDeferredRef.current;
      if (deferred) deferred.reject(new Error('HUB context ถูกปิดก่อน Activate สำเร็จ'));
      entityActivationDeferredRef.current = null;
    };
  }, [onEntityActivatorChange, requestEntityActivation]);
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
  const hubUnitStorageKey = scenario?.id && user?.id
    ? `fdc:hub:firing-unit:${scenario.id}:${user.id}`
    : '';
  const hubSummaryStorageKey = scenario?.id && user?.id
    ? `fdc:hub:summary-surface:${scenario.id}:${user.id}`
    : '';

  useEffect(() => {
    if (observerMode || !hubSummaryStorageKey) {
      setHubSummarySurface('summary');
      return;
    }
    try {
      const stored = window.localStorage.getItem(hubSummaryStorageKey);
      setHubSummarySurface(stored === 'firing-plan' ? 'firing-plan' : 'summary');
    } catch {
      setHubSummarySurface('summary');
    }
  }, [hubSummaryStorageKey, observerMode]);

  const changeHubSummarySurface = (next) => {
    setHubSummarySurface(next);
    if (!hubSummaryStorageKey) return;
    try { window.localStorage.setItem(hubSummaryStorageKey, next); } catch { /* no-op */ }
  };
  const hubAvailableFiringUnits = useMemo(
    () => hubFiringUnitScope(scenario, user),
    [scenario, user]
  );

  useEffect(() => {
    if (observerMode) {
      if (hubUnitInitializedKeyRef.current !== 'observer') {
        hubUnitInitializedKeyRef.current = 'observer';
        setHubSelectedFiringUnitId('');
        setSelectedFiringUnitId?.(null);
      }
      return;
    }
    if (!hubUnitStorageKey) {
      if (hubUnitInitializedKeyRef.current !== '') {
        hubUnitInitializedKeyRef.current = '';
        setHubSelectedFiringUnitId('');
        setSelectedFiringUnitId?.(null);
      }
      return;
    }
    if (hubUnitInitializedKeyRef.current === hubUnitStorageKey) return;
    hubUnitInitializedKeyRef.current = hubUnitStorageKey;
    let storedUnitId = '';
    try {
      storedUnitId = String(window.localStorage.getItem(hubUnitStorageKey) || '');
    } catch {
      storedUnitId = '';
    }
    const valid = includesFiringUnit(hubAvailableFiringUnits, storedUnitId);
    const restoredUnitId = valid ? storedUnitId : '';
    if (!valid && storedUnitId) {
      try { window.localStorage.removeItem(hubUnitStorageKey); } catch { /* no-op */ }
    }
    setHubSelectedFiringUnitId(restoredUnitId);
    setSelectedFiringUnitId?.(restoredUnitId || null);
  }, [hubAvailableFiringUnits, hubUnitStorageKey, observerMode, setSelectedFiringUnitId]);

  useEffect(() => {
    if (observerMode || !hubSelectedFiringUnitId || !hubUnitStorageKey) return;
    const stillExists = includesFiringUnit(hubAvailableFiringUnits, hubSelectedFiringUnitId);
    if (stillExists) return;
    setHubSelectedFiringUnitId('');
    setSelectedFiringUnitId?.(null);
    try { window.localStorage.removeItem(hubUnitStorageKey); } catch { /* no-op */ }
  }, [hubAvailableFiringUnits, hubSelectedFiringUnitId, hubUnitStorageKey, observerMode, setSelectedFiringUnitId]);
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
    () => sortHubFiringPoints(scenario?.firingPoints || []),
    [scenario?.firingPoints]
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
  const hubSortedObservers = useMemo(
    () => sortHubObservers(scenario?.observers || []),
    [scenario?.observers]
  );
  const hubSortedObserverIds = useMemo(
    () => hubSortedObservers.map((observer) => observer.id),
    [hubSortedObservers]
  );
  const hubOrderedObservers = useMemo(
    () => applyHubObserverOrder(hubSortedObservers, hubObserverOrder),
    [hubObserverOrder, hubSortedObservers]
  );
  const hubMissionQueue = useMemo(() => getHubMissionQueue(missions || []), [missions]);
  const hubManualTargetRecords = useMemo(
    () => buildHubManualTargetRecords(scenario),
    [scenario?.positions]
  );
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
  const observerMissionUnitId = activeMission?.cff?.firingUnit?.id || selectedFiringUnitId || '';
  const hubActiveUnit = observerMode
    ? (scenario?.firingUnits || []).find((unit) => String(unit.id) === String(observerMissionUnitId))
      || (scenario?.firingUnits || []).find((unit) => unit.activeFiringPointId)
      || (scenario?.firingUnits || [])[0]
      || null
    : hubAvailableFiringUnits.find((unit) => String(unit.id) === String(hubSelectedFiringUnitId)) || null;
  const hubActiveFiringPoint = hubActiveUnit?.activeFiringPointId
    ? (scenario?.firingPoints || []).find((point) => String(point.id) === String(hubActiveUnit.activeFiringPointId)) || null
    : null;
  const hubAlertRouteData = useMemo(() => ({
    scenarioId: scenario?.id || '',
    firingUnitId: hubActiveUnit?.id || '',
    firingPointId: hubActiveFiringPoint?.id || '',
  }), [hubActiveFiringPoint?.id, hubActiveUnit?.id, scenario?.id]);

  useEffect(() => {
    if (observerMode || !scenario?.id) return undefined;
    return registerHubSurface({
      registrationId: hubAlertRegistrationId,
      routeData: hubAlertRouteData,
    });
  }, [hubAlertRegistrationId, hubAlertRouteData, observerMode, registerHubSurface, scenario?.id]);
  const hubRoundContext = {
    firingUnitId: hubActiveUnit?.id || '',
    firingPointId: hubActiveFiringPoint?.id || '',
    firingUnitLabel: formatFiringUnitName(hubActiveUnit),
    firingPointLabel: hubActiveFiringPoint?.name || '',
  };

  useEffect(() => {
    if (observerMode || !['FDO', 'COMPUTER'].includes(user?.role)) return;
    onPublishFdoWorkspace?.({
      sourceMode: 'HUB',
      state: {
        unitId: hubActiveUnit?.id || null,
        firingPointId: hubActiveFiringPoint?.id || null,
        missionId: selectedHubManualTargetPositionId ? null : activeMission?.id || null,
        targetPositionId: selectedHubManualTargetPositionId || null,
        listMode: hubMissionListMode,
      },
    });
  }, [
    activeMission?.id,
    hubActiveFiringPoint?.id,
    hubActiveUnit?.id,
    hubMissionListMode,
    observerMode,
    onPublishFdoWorkspace,
    selectedHubManualTargetPositionId,
    user?.role,
  ]);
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
    return hubMissionQueue.filter((mission) => {
      if (!mission?.cff) return false;
      if (observerMode) return missionHasFireOrderForFiringPoint(mission, firingPointId, hubSetups);
      return missionHasIssuedFireOrderForFiringContext(
        mission,
        hubActiveUnit?.id || '',
        firingPointId,
        hubSetups,
      );
    });
  }, [hubActiveFiringPoint?.id, hubActiveUnit?.id, hubMissionQueue, hubSetups, observerMode]);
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
  const activePairSetup = hubActiveFiringPoint && hubActiveUnit
    ? getMissionSetupForFiringContext(
      activeMission,
      hubActiveUnit.id,
      hubActiveFiringPoint.id,
      hubSetups,
    )
    : observerMode && hubActiveFiringPoint
      ? (() => {
        const matches = activeMissionSetups.filter((setup) => (
          String(setup.firingPointId) === String(hubActiveFiringPoint.id)
        ));
        return matches.length === 1 ? matches[0] : null;
      })()
      : null;
  const activePairFireOrder = hubActiveFiringPoint && hubActiveUnit
    ? getIssuedFireOrderForFiringContext(
      activeMission,
      hubActiveUnit.id,
      hubActiveFiringPoint.id,
      hubSetups,
    )
    : observerMode && hubActiveFiringPoint
      ? getIssuedFireOrderForFiringPoint(activeMission, hubActiveFiringPoint.id, hubSetups)
      : null;
  const activeRoundContext = {
    firingUnitId: hubActiveUnit?.id || '',
    firingPointId: hubActiveFiringPoint?.id || '',
    executionId: activePairFireOrder?.executionId || activePairSetup?.activeFireOrderExecutionId || '',
  };
  const hubEvidenceAttention = useGunEvidenceAttention({
    missionId: activeMission?.id || '',
    firingUnitId: activeRoundContext.firingUnitId,
    firingPointId: activeRoundContext.firingPointId,
    executionId: activeRoundContext.executionId,
    enabled: Boolean(activePairFireOrder && !observerMode),
    socket,
    connectionState,
  });
  const activePairHasEndOfMission = pairHasEndOfMission(activeMission?.rounds, activeRoundContext);
  const activeEomLifecycle = endOfMissionLifecycleForFireOrder(activePairFireOrder);
  const activeEomActionKey = endOfMissionActionKey({
    missionId: activeMission?.id,
    ...activeRoundContext,
    massFireGroupId: activeEomLifecycle.massFireGroupId,
  });
  const canCancelActiveEndOfMission = !observerMode
    && canUserCancelEndOfMission({
      user,
      fireOrder: activePairFireOrder,
      fireStations: scenario?.fireStations || [],
    })
    && activePairHasEndOfMission;
  const issuedSpecialCorrectionSummary = useMemo(
    () => buildIssuedSpecialCorrectionSummary(activePairFireOrder),
    [activePairFireOrder]
  );
  const specialCorrectionContextKey = activeMission?.id && hubActiveUnit?.id && hubActiveFiringPoint?.id && !selectedHubManualTargetPositionId
    ? [activeMission.id, hubActiveUnit.id, hubActiveFiringPoint.id].map(String).join('|')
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
    ? {
        ...activeMission,
        cff: {
          ...activeMission.cff,
          firingUnit: observerMode ? activeMission?.cff?.firingUnit || null : hubActiveUnit,
        },
        fireOrder: activePairFireOrder || null,
      }
    : activeMission;
  const primaryComputationStateClass = activeMission?.id && hubActiveFiringPoint?.id
    ? activePairFireOrder
      ? activePairHasEndOfMission
        ? 'is-linked-eom'
        : 'is-linked-ready'
      : 'is-setup-needed'
    : '';
  const restoredSetup = activePairSetup || null;
  const restoredSetupFiringPoint = restoredSetup?.firingPointId
    ? (scenario?.firingPoints || []).find((point) => String(point.id) === String(restoredSetup.firingPointId)) || null
    : null;
  const activeUnitMissionSetups = useMemo(() => {
    if (!hubActiveUnit?.id) return [];
    const exact = activeMissionSetups.filter((setup) => (
      setupFiringUnitId(setup) === String(hubActiveUnit.id)
    ));
    if (exact.length) return exact;
    const legacy = activeMissionSetups.filter((setup) => !setupFiringUnitId(setup));
    return activeMissionSetups.length === 1 && legacy.length === 1 ? legacy : [];
  }, [activeMissionSetups, hubActiveUnit?.id]);
  const precisionSetupForActiveMission = activeUnitMissionSetups.find((setup) => setup?.isPrecisionRegistration) || null;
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
    activeMissionSetups: activeUnitMissionSetups,
    isPrecisionRegistration: activeMissionIsPrecisionRegistration,
  });
  const isM17AdjustFirePreviewAvailable = isHubAdjustmentMission(activeMission)
    && activeAdjustFireMethod === ADJUST_FIRE_METHOD_M17;
  const isTpq36AdjustFirePreviewAvailable = isHubAdjustmentMission(activeMission)
    && activeAdjustFireMethod === ADJUST_FIRE_METHOD_TPQ36;
  const mismatchedLinkedSetup = hubActiveFiringPoint && !activePairSetup
    ? (activeMissionIsPrecisionRegistration
        ? (precisionSetupForActiveMission && String(precisionSetupForActiveMission.firingPointId) !== String(hubActiveFiringPoint.id)
            ? precisionSetupForActiveMission
            : null)
        : activeUnitMissionSetups.find((setup) => String(setup.firingPointId) !== String(hubActiveFiringPoint.id))) || null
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
    firingUnitContextId: observerMode ? null : hubActiveUnit?.id || '',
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
          ? await api.post(`/missions/${activeMission.id}/m17-adjust-firing/preview`, {
              draftRows: m17PreviewDraftRows,
              firingPointId: hubActiveFiringPoint?.id,
              firingUnitId: hubActiveUnit?.id,
            })
          : await api.get(`/missions/${activeMission.id}/m17-adjust-firing`, {
              params: {
                firingPointId: hubActiveFiringPoint?.id,
                firingUnitId: hubActiveUnit?.id,
              },
            });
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
    hubActiveFiringPoint?.id,
    hubActiveUnit?.id,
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
          ? await api.post(`/missions/${activeMission.id}/tpq36-adjust-firing/preview`, {
              draftRows: tpq36PreviewDraftRows,
              firingPointId: hubActiveFiringPoint?.id,
              firingUnitId: hubActiveUnit?.id,
            })
          : await api.get(`/missions/${activeMission.id}/tpq36-adjust-firing`, {
              params: {
                firingPointId: hubActiveFiringPoint?.id,
                firingUnitId: hubActiveUnit?.id,
              },
            });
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
    hubActiveFiringPoint?.id,
    hubActiveUnit?.id,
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
    if (!missionHasIssuedFireOrderForFiringContext(
      activeMission,
      hubActiveUnit?.id || '',
      hubActiveFiringPoint.id,
      hubSetups,
    )) {
      setActiveMissionId?.(null);
      setHoveredHubMissionId(null);
    }
  }, [activeMission, activePairFireOrder, hubActiveFiringPoint?.id, hubActiveUnit?.id, hubMissionListMode, hubSetups, setActiveMissionId]);

  useEffect(() => {
    setHubPointOrder(hubSortedPointIds);
  }, [scenario?.id, hubSortedPointIds]);

  useEffect(() => {
    setHubObserverOrder(hubSortedObserverIds);
  }, [scenario?.id, hubSortedObserverIds]);

  const persistHubPointOrder = async (nextOrder) => {
    if (!scenario?.id || hubPointOrderSaving) return;
    setHubPointOrderSaving(true);
    try {
      await api.put(`/scenarios/${scenario.id}/firing-points/order`, {
        firingPointIds: nextOrder,
      });
      toast.success('บันทึกลำดับ FP สำหรับทุกผู้ใช้แล้ว');
      await onScenarioChanged?.();
    } catch (error) {
      toast.error(error?.response?.data?.error || 'บันทึกลำดับ FP ไม่สำเร็จ');
      await onScenarioChanged?.();
    } finally {
      setHubPointOrderSaving(false);
    }
  };

  const persistHubObserverOrder = async (nextOrder) => {
    if (!scenario?.id || hubObserverOrderSaving) return;
    setHubObserverOrderSaving(true);
    try {
      await api.put(`/scenarios/${scenario.id}/observers/order`, {
        observerIds: nextOrder,
      });
      toast.success('บันทึกลำดับ Observer Post สำหรับทุกผู้ใช้แล้ว');
      await onScenarioChanged?.();
    } catch (error) {
      toast.error(error?.response?.data?.error || 'บันทึกลำดับ Observer Post ไม่สำเร็จ');
      await onScenarioChanged?.();
    } finally {
      setHubObserverOrderSaving(false);
    }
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
    const nextUnitId = String(unitId || '');
    if (!observerMode && nextUnitId && !includesFiringUnit(hubAvailableFiringUnits, nextUnitId)) {
      toast.error('Firing Unit นี้อยู่นอกขอบเขต FDC ที่รับผิดชอบ');
      return;
    }
    if (nextUnitId === String(hubSelectedFiringUnitId || '')) return;
    setHubSelectedFiringUnitId(nextUnitId);
    if (hubUnitStorageKey) {
      try {
        if (nextUnitId) window.localStorage.setItem(hubUnitStorageKey, nextUnitId);
        else window.localStorage.removeItem(hubUnitStorageKey);
      } catch { /* no-op */ }
    }
    setActiveMissionId?.(null);
    setSelectedHubManualTargetPositionId('');
    setSelectedHubPreviewEntityRequest(null);
    setHoveredHubFiringPointId(null);
    setHoveredHubMissionId(null);
    setSummaryPositionId(null);
    if (editingCff) onCancelCff?.();
    resetHubSpecialCorrectionState();
    computationModel.controls.setSelectedFiringUnitId(unitId);
    setSelectedFiringUnitId?.(nextUnitId || null);
  };

  const handleHubFiringPointActivate = async (point) => {
    if (!hubActiveUnit?.id || !point?.id) return;
    const activePointChanged = String(hubActiveFiringPoint?.id || '') !== String(point.id);
    const {
      centeredAol,
      activeAol,
      safetyExecuted,
      safetyExecuteError,
    } = await activateFiringPointWithSafety({
      scenario,
      point,
      firingUnitId: hubActiveUnit.id,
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
    await onScenarioChanged?.();
  };

  useEffect(() => {
    if (!pendingEntityActivation) return;
    const deferred = entityActivationDeferredRef.current;
    if (!deferred || deferred.requestId !== pendingEntityActivation.requestId) return;

    let activationContext;
    try {
      if (pendingEntityActivation.destination !== 'hub') throw new Error('ปลายทางนี้ไม่ใช่ HUB');
      activationContext = resolveEntityActivationContext({
        scenario,
        missions,
        scenarioSetups: hubSetups,
        request: pendingEntityActivation,
      });
    } catch (error) {
      entityActivationDeferredRef.current = null;
      entityActivationInFlightRef.current = '';
      setPendingEntityActivation(null);
      deferred.reject(error);
      return;
    }

    if (String(hubSelectedFiringUnitId || '') !== String(activationContext.unit.id)) {
      handleHubComputationFiringUnitChange(activationContext.unit.id);
      return;
    }
    if (entityActivationInFlightRef.current === pendingEntityActivation.requestId) return;
    entityActivationInFlightRef.current = pendingEntityActivation.requestId;

    (async () => {
      try {
        await handleHubFiringPointActivate(activationContext.point);
        setHubMissionListMode('target');
        setSelectedHubManualTargetPositionId('');
        setSelectedHubPreviewEntityRequest(null);
        setHoveredHubFiringPointId(null);
        setHoveredHubMissionId(null);
        setSummaryPositionId(null);
        setActiveMissionId?.(activationContext.mission.id);
        entityActivationDeferredRef.current = null;
        setPendingEntityActivation(null);
        deferred.resolve({ destination: 'hub' });
      } catch (error) {
        entityActivationDeferredRef.current = null;
        setPendingEntityActivation(null);
        deferred.reject(error);
      } finally {
        entityActivationInFlightRef.current = '';
      }
    })();
  // The activation is intentionally staged across the Unit-selection render so Safety uses the requested Unit context.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hubSelectedFiringUnitId, hubSetups, missions, pendingEntityActivation, scenario]);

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
    if (!mission?.id || chartVisibilityBusyKey) return;
    const missionId = String(mission.id);
    const hidden = hiddenChartEntityIds.has(`tgt:${missionId}`);
    await onSetChartEntityHidden?.('MISSION', missionId, !hidden);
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
    if (!position?.id || !scenario?.id || chartVisibilityBusyKey) return;
    const positionId = String(position.id);
    const hidden = hiddenChartEntityIds.has(`pos:${positionId}`);
    await onSetChartEntityHidden?.('POSITION', positionId, !hidden);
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
      const capturedSnapshot = captureComputationSnapshot(computationModel.issueSnapshot);
      const { data: reassignedSetup } = await api.put(`/missions/${activeMission.id}/firing-point-setups/${hubActiveFiringPoint.id}/reassign`, {
        fromFiringPointId: mismatchedLinkedSetup.firingPointId,
        firingUnitId: hubActiveUnit?.id || null,
        computationSnapshot: capturedSnapshot,
        controls: capturedSnapshot?.controls || null,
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
          firingUnitId: hubActiveUnit?.id || hubActiveFiringPoint.firingUnitId,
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

  const handleHubDeleteFireOrder = async (options = {}) => {
    const missionId = options?.missionId || activeMission?.id;
    const activeFiringPointId = options?.firingPointId || hubActiveFiringPoint?.id || '';
    const activeSetupKey = setupPairKey(missionId, activeFiringPointId);
    const result = await onDeleteFireOrder?.({
      missionId,
      firingUnitId: options?.firingUnitId || hubActiveUnit?.id || '',
      firingPointId: activeFiringPointId,
      fireStationId: options?.fireStationId || hubActiveUnit?.fireStationId || '',
      confirmationMessage: options?.confirmationMessage,
    });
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

  const handleDeleteTargetMissionFireOrder = async (mission) => {
    if (!mission?.id || !hubActiveFiringPoint?.id) return { ok: false };
    const targetLabel = formatHubCffTargetLabel(mission);
    const firingPointLabel = formatHubFiringPointName(hubActiveFiringPoint);
    return handleHubDeleteFireOrder({
      missionId: mission.id,
      firingPointId: hubActiveFiringPoint.id,
      confirmationMessage: [
        `ยกเลิก Fire Order ของ ${targetLabel} สำหรับ ${firingPointLabel} เท่านั้น?`,
        '',
        'CFF ต้นทางจะยังคงอยู่ใน CFF LIST และ Fire Order ของ Firing Point อื่นจะไม่ถูกลบ',
      ].join('\n'),
    });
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

  const openHubFireOrder = async (snapshot, options = {}) => {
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
    const scopedSnapshot = {
      ...(snapshot || {}),
      ...(specialCorrectionFireData ? { specialCorrectionFireData } : {}),
      controls: {
        ...(snapshot?.controls || {}),
        selectedFiringUnitId: hubActiveUnit?.id || '',
        firingUnitId: hubActiveUnit?.id || '',
        firingPointId: hubActiveFiringPoint?.id || '',
        fireStationId: hubActiveUnit?.fireStationId || '',
        specialCorrectionEnabled: Boolean(specialCorrectionContextKey && specialCorrectionEnabled),
        ...(specialCorrectionFireData?.batchId ? { specialCorrectionBatchId: specialCorrectionFireData.batchId } : {}),
      },
    };
    onOpenFireOrderIssue?.({
      missionId: activeMission.id,
      firingUnitId: hubActiveUnit?.id || '',
      firingPointId: hubActiveFiringPoint.id,
      fireStationId: hubActiveUnit?.fireStationId || '',
      computationSnapshot: scopedSnapshot,
      ...(options.reissue ? {
        reissue: true,
        previousExecutionId: activePairFireOrder?.executionId || activePairSetup?.latestFireOrderExecutionId || '',
      } : {}),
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
        (onStartM17Adjustment || onStartAdjustment)?.(activeMission, hubRoundContext);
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
        (onStartTpq36Adjustment || onStartAdjustment)?.(activeMission, hubRoundContext);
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
      <span className="shrink-0 font-condensed text-label tracking-widest uppercase text-fdc-yellow-text">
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
            <span className="font-numeric text-fdc-yellow-text">{hubSafetyHeaderGun.easting ?? '—'} {hubSafetyHeaderGun.northing ?? '—'}</span>
          </span>
          <span className="shrink-0">
            <span className="text-fdc-muted">Alt :</span>{' '}
            <span className="font-numeric text-fdc-yellow-text">{hubSafetyHeaderGun.altitude ?? '—'}</span>
          </span>
          <label htmlFor="hub-safety-header-charge" className="shrink-0 text-fdc-muted">
            CHG :
          </label>
          <select
            id="hub-safety-header-charge"
            value={hubSafetyHeaderCharge}
            onChange={handleHubSafetyHeaderChargeChange}
            className="h-6 min-w-[88px] shrink-0 border border-lime-300/30 bg-black/55 px-2 font-numeric text-label font-bold uppercase tracking-wide text-fdc-yellow-text outline-none focus:border-lime-300/70"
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
                className="h-6 w-16 border border-fdc-yellow-border bg-black/55 px-1.5 text-center font-numeric text-label font-bold text-fdc-yellow-text outline-none focus:border-fdc-yellow-border"
              />
            ) : (
              <span className="font-numeric text-fdc-yellow-text">{formatHubMils(hubSafetyHeaderAol)}</span>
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
                ? 'border-fdc-yellow-border bg-fdc-yellow-accent text-fdc-on-yellow'
                : 'border-gray-700 bg-black/40 text-fdc-muted hover:border-fdc-yellow-border'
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
                  (onStartM17Adjustment || onStartAdjustment)?.(mission, hubRoundContext);
                  return;
                }
                if (activeAdjustFireMethod === ADJUST_FIRE_METHOD_TPQ36) {
                  (onStartTpq36Adjustment || onStartAdjustment)?.(mission, hubRoundContext);
                  return;
                }
                onStartAdjustment?.(mission, hubRoundContext);
              }}
              canEdit={canEditActiveCff}
              canSaveRound={canRecordActiveCff}
              embedded
            />
          )}
        </Modal>
      )}
      <div className={`hub-surface no-print ${observerMode ? 'is-observer-mode' : ''} ${String(user?.role || '').toUpperCase() === 'FDO' ? 'is-fdo-role' : ''}`.trim()}>
        <div className={`hub-left ${observerMode ? '' : 'has-unit-selector'}`}>
        {observerMode ? (
          <ObserverUnitDetailSection observerMapping={observerMapping} />
        ) : (
          <>
            <HubFiringUnitSelect
              scenario={scenario}
              units={hubAvailableFiringUnits}
              firingUnitId={hubSelectedFiringUnitId}
              onFiringUnitChange={handleHubComputationFiringUnitChange}
              onScenarioChanged={onScenarioChanged}
            />
            <FiringPointSection
              scenario={scenario}
              activeMission={activeMission}
              orderedPoints={hubOrderedFiringPoints}
              sortedPointIds={hubSortedPointIds}
              setPointOrder={setHubPointOrder}
              persistPointOrder={persistHubPointOrder}
              reorderDisabled={hubPointOrderSaving}
              onHoverFiringPoint={setHoveredHubFiringPointId}
              onEditFiringPoint={(point) => onOpenModal?.('hub-firing-point', {
                pointId: point?.id || null,
                firingUnitId: hubSelectedFiringUnitId,
                primaryCharge: hubSafetyPrimaryCharge,
              })}
              onHipShoot={() => onOpenModal?.('hub-hip-shoot', {
                firingUnitId: hubSelectedFiringUnitId,
                primaryCharge: hubSafetyPrimaryCharge,
              })}
              onActivateFiringPoint={handleHubFiringPointActivate}
              onScenarioChanged={onScenarioChanged}
              linkedFiringPointIds={hoveredHubMissionId ? linkedFiringPointIdsForHoveredMission : (activePairSetup ? linkedFiringPointIdsForActiveMission : new Set())}
              selectedFiringPointId={computationFiringPoint?.id || ''}
              activeFiringPointId={hubActiveFiringPoint?.id || ''}
              selectedFiringUnitId={hubSelectedFiringUnitId}
              observers={hubOrderedObservers}
              sortedObserverIds={hubSortedObserverIds}
              setObserverOrder={setHubObserverOrder}
              persistObserverOrder={persistHubObserverOrder}
              observerReorderDisabled={hubObserverOrderSaving}
              hiddenChartEntityIds={hiddenChartEntityIds}
              chartVisibilityBusyKey={chartVisibilityBusyKey}
              onSetChartEntityHidden={onSetChartEntityHidden}
              onEditObserver={onEditObserver}
              observerCoordinateBusyId={observerCoordinateBusyId}
              onClearObserverCoordinate={onClearObserverCoordinate}
            />
          </>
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
          onClearTargets={!observerMode && user?.role === 'ADMIN' ? onClearTargets : null}
          clearTargetsBusy={clearTargetsBusy}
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
          onDeleteTargetMission={observerMode ? null : handleDeleteTargetMissionFireOrder}
          onDeleteTargetPosition={observerMode ? null : handleDeleteTargetPosition}
          onHoverMission={setHoveredHubMissionId}
          onToggleMissionVisibility={handleToggleMissionVisibility}
          onToggleTargetPositionVisibility={observerMode ? null : handleToggleTargetPositionVisibility}
          hiddenChartEntityIds={hiddenChartEntityIds}
          chartVisibilityBusyKey={chartVisibilityBusyKey}
          canDelete={!observerMode && ['ADMIN', 'FDO', 'COMPUTER', 'HCO'].includes(user?.role)}
          canDeleteTargetMission={!observerMode && Boolean(hubActiveFiringPoint?.id) && ['ADMIN', 'FDO', 'COMPUTER'].includes(user?.role)}
          canDeleteTargetPosition={!observerMode && ['ADMIN', 'FDO', 'COMPUTER', 'HCO'].includes(user?.role)}
          canToggleMissionVisibility={!observerMode}
          canToggleTargetPositionVisibility={!observerMode && ['ADMIN', 'FDO', 'COMPUTER', 'HCO'].includes(user?.role)}
          setupCountByMissionId={setupCountByMissionId}
          highlightedMissionIds={highlightedMissionIdsForPoint}
          emptyLabel="NO CFF"
          targetEmptyLabel={observerMode ? 'NO TARGETS' : hubActiveFiringPoint?.id ? 'NO TARGETS FOR ACTIVE FP' : 'NO ACTIVE FP'}
          expandable={!observerMode}
          showNewCffAttention={!observerMode}
          attentionUser={user}
          attentionFireStations={scenario?.fireStations || []}
          routeObservers={scenario?.observers || []}
          attentionHierarchyEdges={scenario?.fdcHierarchyEdges || []}
        />
        {(observerMode || hubSummarySurface === 'summary') ? <TargetSummary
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
              (onStartM17Adjustment || onStartAdjustment)?.(mission, hubRoundContext);
              return;
            }
            if (activeAdjustFireMethod === ADJUST_FIRE_METHOD_TPQ36) {
              (onStartTpq36Adjustment || onStartAdjustment)?.(mission, hubRoundContext);
              return;
            }
            onStartAdjustment?.(mission, hubRoundContext);
          }}
          canEdit={canEditActiveCff}
          canSaveRound={canRecordActiveCff}
          expandable={!observerMode}
          headerContent={!observerMode ? (
            <HubSummarySurfaceToggle value={hubSummarySurface} onChange={changeHubSummarySurface} />
          ) : null}
        /> : (
          <HubPanel
            title="FIRING PLAN"
            className="hub-firing-plan-panel"
            titleContent={<HubSummarySurfaceToggle value={hubSummarySurface} onChange={changeHubSummarySurface} />}
            expandable={false}
          >
            <FiringPlanPanel
              scenario={scenario}
              missions={missions}
              metRecords={effectiveMetRecords}
              activeUnit={hubActiveUnit}
              activeFiringPoint={hubActiveFiringPoint}
              user={user}
            />
          </HubPanel>
        )}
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
              expandable={!observerMode}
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
              hiddenChartEntityIds={hiddenChartEntityIds}
              onHideEntity={observerMode ? null : onHideChartEntity}
              onEditObserver={observerMode ? null : onEditObserver}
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
                entityTypes: HUB_CHART_ENTITY_TYPES,
                firingPointUnitLabelById: hubSafetyPointId && hubSafetyUnit
                  ? { [String(hubSafetyPointId)]: formatFiringUnitName(hubSafetyUnit, hubSafetyUnit.id) }
                  : null,
                selectedPreviewEntityRequest: buildHubSelectedPositionRequest(selectedHubManualTargetPositionId),
                tpq36Projection: isTpq36AdjustFirePreviewAvailable ? tpq36AdjustProjection : null,
              })}
              previewModeSwitch={previewModeSwitch}
              expandable={!observerMode}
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
              showFiringUnitControl={false}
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
              onOpenWorksheet={() => onOpenWorksheet?.({
                missionId: activeMission?.id || '',
                firingUnitId: hubActiveUnit?.id || '',
                firingPointId: hubActiveFiringPoint?.id || '',
                executionId: activePairFireOrder?.executionId || '',
                fireStationId: hubActiveUnit?.fireStationId || '',
                readOnly: false,
              })}
              onOpenFireOrder={openHubFireOrder}
              onReissueFireOrder={(snapshot) => openHubFireOrder(snapshot, { reissue: true })}
              canReissueFireOrder={Boolean(activePairFireOrder && activePairHasEndOfMission && !activePairFireOrder?.massFire)}
              onDeleteFireOrder={handleHubDeleteFireOrder}
              deletingFireOrder={deletingFireOrder}
              canCancelEndOfMission={canCancelActiveEndOfMission}
              cancellingEndOfMission={Boolean(activeEomActionKey && activeEomActionKey === cancellingEndOfMissionKey)}
              cancelEndOfMissionScope={activeEomLifecycle.eomScope}
              onCancelEndOfMission={() => onCancelEndOfMission?.({
                missionId: activeMission?.id || '',
                firingUnitId: hubActiveUnit?.id || '',
                firingPointId: hubActiveFiringPoint?.id || '',
                firingUnitLabel: formatFiringUnitName(hubActiveUnit, hubActiveUnit?.id || ''),
                firingPointLabel: formatHubFiringPointName(hubActiveFiringPoint),
                eomScope: activeEomLifecycle.eomScope,
                massFireGroupId: activeEomLifecycle.massFireGroupId,
              })}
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
              evidenceAttention={hubEvidenceAttention.required}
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
          onPrimaryMetRecordSaved={(record) => {
            if (!record?.id) return;
            setOptimisticPrimaryMetRecords((prev) => [record, ...prev.filter((item) => item.id !== record.id)]);
          }}
          onOpenCorrectionDetail={onOpenCorrectionDetail}
          onOpenRegistrationTransfer={onOpenRegistrationTransfer}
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
          firingUnitGunCount={hubSafetyUnit?.gunCount || 0}
          firingPointId={hubSafetyPointId || ''}
          missionId={activeMission?.id || ''}
          fireOrderIssued={Boolean(activePairFireOrder)}
          socket={socket}
          connectionState={connectionState}
          userId={user?.id || ''}
          simulationScope="hub"
          canSimulate={['ADMIN', 'FDO', 'COMPUTER'].includes(String(user?.role || '').toUpperCase())}
          canFire={['ADMIN', 'FDO', 'COMPUTER'].includes(String(user?.role || '').toUpperCase())}
          endOfMission={activePairHasEndOfMission}
          targetLabel={activeMission?.targetNumber || `CFF #${activeMission?.cffNumber || '—'}`}
          firingUnitLabel={formatFiringUnitName(hubSafetyUnit, hubSafetyUnit?.id || '')}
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
              singleActiveFiringPointMode
              safetyPreviewEntityTypes={HUB_CHART_ENTITY_TYPES}
              safetyCorners={conductSafetyCorners}
              onSafetyCornerClick={handleConductSafetyCornerClick}
              safetyDiagram={conductSafetyDiagram}
              safetyPreviewFpIndexById={hubFiringPointIndexById}
              safetyPreviewCffIndexByMissionId={hubCffIndexByMissionId}
              activeFiringPointId={hubSafetyPointId}
              firingPointUnitLabelById={hubSafetyPointId && hubSafetyUnit ? {
                [String(hubSafetyPointId)]: formatFiringUnitName(hubSafetyUnit, hubSafetyUnit.id),
              } : null}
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
            activeFiringUnitId={hubActiveUnit?.id || ''}
            activeFiringPointId={hubActiveFiringPoint?.id || ''}
            primaryCharge={computationModel.selectedTable?.charge || activeMission?.computedData?.config?.charge || activeMission?.computedData?.charge || ''}
            primaryFiringConditions={specialPrimaryFiringConditions}
          />
        </div>
      )}
    </>
  );
}

const DUAL_BLANK_CONTEXT = { unitId: '', fireStationId: '', ownerUserId: '', firingPointId: '', missionId: '', targetPositionId: '', listMode: 'cff', primaryCharge: '', workspaceMode: 'control' };
const DUAL_CHART_ENTITY_TYPES = ['OB', 'GP', 'OP', 'KP', 'TARGET', 'TGT', 'FP'];

function dualSelectionKey(scenarioId, userId) {
  return scenarioId && userId ? `fdc-dual-active-fp:${scenarioId}:${userId}` : null;
}

function dualSelectionScope(scenario, user) {
  const ready = Array.isArray(scenario?.firingUnits)
    && Array.isArray(scenario?.fireStations)
    && Array.isArray(scenario?.firingPoints);
  return `${scenario?.id || ''}:${user?.id || ''}:${ready ? 'ready' : 'pending'}`;
}

function DualOwnerSelect({ side, station, ownerUserId, onOwnerChange }) {
  const owners = getFireStationOwners(station);
  return (
    <label className={`hub-unit-select hub-dual-owner-select hub-dual-owner-select-${side}`}>
      <span className="hub-dual-select-label">เจ้าหน้าที่</span>
      <select
        aria-label={`${side.toUpperCase()} FDC Owner`}
        value={ownerUserId || ''}
        onChange={(event) => onOwnerChange(event.target.value)}
        disabled={!station || owners.length <= 1}
      >
        <option value="">{owners.length > 1 ? 'SELECT OWNER' : owners.length === 1 ? 'AUTO OWNER' : 'NO OWNER'}</option>
        {owners.map((owner) => (
          <option key={owner.id} value={owner.id}>{owner.role} · {owner.displayName || owner.username}</option>
        ))}
      </select>
    </label>
  );
}

function restoreDualContexts(scenario, user) {
  const ready = Array.isArray(scenario?.firingUnits)
    && Array.isArray(scenario?.fireStations)
    && Array.isArray(scenario?.firingPoints);
  const key = ready ? dualSelectionKey(scenario?.id, user?.id) : null;
  let stored = null;
  if (key) {
    try {
      stored = JSON.parse(window.localStorage.getItem(key) || 'null');
    } catch {
      stored = null;
    }
  }
  const valid = validateDualWorkspaceSelections(stored, scenario, user);
  return {
    scope: dualSelectionScope(scenario, user),
    left: { ...DUAL_BLANK_CONTEXT, ...valid.left },
    right: { ...DUAL_BLANK_CONTEXT, ...valid.right },
  };
}

function restoreDualFocusedSide(scenario, user) {
  const key = dualSelectionKey(scenario?.id, user?.id);
  if (!key) return 'left';
  try {
    const stored = JSON.parse(window.localStorage.getItem(key) || 'null');
    return normalizeDualFocusedSide(stored?.focusedSide);
  } catch {
    return 'left';
  }
}

function workspaceAgeLabel(value) {
  const timestamp = new Date(value || 0).getTime();
  if (!Number.isFinite(timestamp) || timestamp <= 0) return 'LAST STATE';
  const minutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60000));
  if (minutes < 1) return '<1 MIN';
  if (minutes < 60) return `${minutes} MIN`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} HR`;
  return `${Math.floor(hours / 24)} DAY`;
}

function FiringUnitSelectionDetailModal({
  open,
  scenario,
  unitId,
  onClose,
  onConfirm,
  onScenarioChanged,
}) {
  const [dirty, setDirty] = useState(false);
  const unit = (scenario?.firingUnits || []).find((item) => String(item.id) === String(unitId || '')) || null;

  useEffect(() => {
    if (!open) setDirty(false);
  }, [open, unitId]);

  const requestClose = () => {
    if (dirty && !window.confirm('ทิ้งข้อมูลหน่วยยิงที่ยังไม่ได้บันทึกหรือไม่?')) return;
    onClose?.();
  };

  return (
    <Modal
      open={Boolean(open && unitId)}
      onClose={requestClose}
      title={`รายละเอียดหน่วยยิง${unit ? ` — ${formatHubUnitPickerName(unit)}` : ''}`}
      variant="hud-center"
      panelClassName="unit-selection-detail-modal-panel"
      bodyClassName="unit-selection-detail-modal-body"
      accessible
    >
      <div className="unit-selection-detail-modal-content">
        <FiringUnitManager
          key={String(unitId || '')}
          scenarioId={scenario?.id}
          units={scenario?.firingUnits || []}
          detailOnly
          initialSelectedId={unitId}
          onDirtyChange={setDirty}
          onUpdate={() => onScenarioChanged?.()}
          onConfirm={(confirmedUnit) => {
            setDirty(false);
            onConfirm?.(confirmedUnit);
          }}
        />
      </div>
    </Modal>
  );
}

function HubFiringUnitSelect({
  scenario,
  units = [],
  firingUnitId,
  onFiringUnitChange,
  onScenarioChanged,
  disabled = false,
  contextLabel = 'HUB',
  scopeClassName = '',
  showDetail = true,
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pendingUnitId, setPendingUnitId] = useState('');
  const selectedUnit = units.find((unit) => String(unit.id) === String(firingUnitId || '')) || null;
  const selectedLabel = selectedUnit ? formatHubUnitPickerName(selectedUnit) : 'เลือกหน่วยยิง';
  const selectedDetail = selectedUnit ? formatHubUnitPickerDetail(selectedUnit) : '';
  const selectionStateClass = selectedUnit ? 'is-selected' : 'is-required';

  function confirmUnit(nextUnitId) {
    onFiringUnitChange(nextUnitId);
    setPendingUnitId('');
    setPickerOpen(false);
  }

  return (
    <>
      <div className={`hub-unit-select hub-main-unit-select ${scopeClassName}`.trim()}>
        <button
          type="button"
          className={`hub-main-unit-trigger ${selectionStateClass}`}
          aria-label={`${contextLabel} Firing Unit: ${selectedLabel}${showDetail && selectedDetail ? `, ${selectedDetail}` : ''}`}
          aria-haspopup="dialog"
          aria-expanded={pickerOpen}
          onClick={() => setPickerOpen(true)}
          disabled={disabled || units.length === 0}
        >
          <span className="hub-main-unit-trigger-copy">
            <span className="hub-main-unit-trigger-label">{selectedLabel}</span>
            {showDetail && selectedDetail && <span className="hub-main-unit-trigger-meta">{selectedDetail}</span>}
          </span>
        </button>
      </div>

      <Modal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title="เลือกหน่วยยิง / FIRING UNIT"
        variant="hud-center"
        panelClassName="hub-unit-picker-modal w-[92vw] max-w-lg"
        bodyClassName="hub-unit-picker-modal-body"
        accessible
      >
        <div className="hub-unit-picker-list" role="listbox" aria-label="เลือกหน่วยยิง">
          <button
            type="button"
            role="option"
            aria-selected={!selectedUnit}
            data-modal-autofocus={!selectedUnit ? true : undefined}
            className={`hub-unit-picker-option is-clear ${!selectedUnit ? 'is-selected' : ''}`}
            onClick={() => confirmUnit('')}
          >
            <span className="hub-unit-picker-option-label">ไม่เลือกหน่วยยิง</span>
            {!selectedUnit && <Check size={18} strokeWidth={2.2} aria-hidden="true" />}
          </button>
          {units.map((unit) => {
            const selected = String(unit.id) === String(firingUnitId || '');
            return (
              <button
                key={unit.id}
                type="button"
                role="option"
                aria-selected={selected}
                data-modal-autofocus={selected ? true : undefined}
                className={`hub-unit-picker-option ${selected ? 'is-selected' : ''}`}
                onClick={() => setPendingUnitId(String(unit.id))}
              >
                <span className="hub-unit-picker-option-copy">
                  <span className="hub-unit-picker-option-label">
                    {formatHubUnitPickerName(unit)}
                  </span>
                  <span className="hub-unit-picker-option-meta">
                    {formatHubUnitPickerDetail(unit)}
                  </span>
                </span>
                {selected && <Check size={18} strokeWidth={2.2} aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </Modal>
      <FiringUnitSelectionDetailModal
        open={Boolean(pendingUnitId)}
        scenario={scenario}
        unitId={pendingUnitId}
        onClose={() => setPendingUnitId('')}
        onScenarioChanged={onScenarioChanged}
        onConfirm={(unit) => confirmUnit(unit.id)}
      />
    </>
  );
}

function DualFiringUnitSelect({
  side,
  scenario,
  units = [],
  firingUnitId,
  onFiringUnitChange,
  onScenarioChanged,
  disabled = false,
  displayOnly = false,
}) {
  const selectedUnit = units.find((unit) => String(unit.id) === String(firingUnitId || '')) || null;

  return (
    <>
      {displayOnly ? (
        <div
          className={`hub-unit-select hub-dual-unit-select hub-dual-unit-select-${side} hub-dual-readonly-field ${selectedUnit ? 'is-selected' : 'is-required'}`}
          aria-label={`${side.toUpperCase()} Firing Unit: ${formatFiringUnitName(selectedUnit, firingUnitId) || 'เลือกหน่วยยิง'}`}
        >
          <span className="hub-dual-select-label">หน่วยยิง</span>
          <strong title={formatFiringUnitName(selectedUnit, firingUnitId) || 'เลือกหน่วยยิง'}>
            {formatFiringUnitName(selectedUnit, firingUnitId) || 'เลือกหน่วยยิง'}
          </strong>
        </div>
      ) : (
        <HubFiringUnitSelect
          scenario={scenario}
          units={units}
          firingUnitId={firingUnitId}
          onFiringUnitChange={onFiringUnitChange}
          onScenarioChanged={onScenarioChanged}
          disabled={disabled}
          contextLabel={`${side.toUpperCase()} DUAL`}
          scopeClassName={`hub-dual-unit-select hub-dual-unit-select-${side}`}
          showDetail={false}
        />
      )}
    </>
  );
}

function DualFireStationSelect({
  side,
  stations = [],
  fireStationId,
  onFireStationChange,
}) {
  return (
    <label className={`hub-unit-select hub-dual-fdc-select hub-dual-fdc-select-${side}`}>
      <span className="hub-dual-select-label">เลือก ศอย.</span>
      <select
        aria-label={`${side.toUpperCase()} Destination FDC`}
        value={fireStationId || ''}
        onChange={(event) => onFireStationChange(event.target.value)}
        disabled={!stations.length}
      >
        <option value="">{stations.length ? 'SELECT FDC' : 'NO AUTHORIZED FDC'}</option>
        {stations.map((station) => {
          const callSign = String(station.callSign || '').trim();
          const unitName = String(station.unitName || '').trim();
          const label = callSign && unitName && callSign !== unitName
            ? `${callSign} / ${unitName}`
            : callSign || unitName || station.id;
          const owners = getFireStationOwners(station);
          const ownerLabel = owners.length === 1
            ? owners[0].displayName || owners[0].username
            : owners.length > 1 ? `${owners.length} OWNERS` : '';
          return <option key={station.id} value={station.id}>{ownerLabel ? `${label} — ${ownerLabel}` : `${label} — NO OWNER`}</option>;
        })}
      </select>
    </label>
  );
}

function DualWorkspaceMode({ mode, mirrorAvailable, status, onChange }) {
  return (
    <div className="hub-dual-workspace-mode" aria-label="DUAL workspace mode">
      <div className="hub-dual-workspace-toggle" role="group" aria-label="เลือกโหมด Workspace">
        <button type="button" className={mode === 'mirror' ? 'active' : ''} aria-pressed={mode === 'mirror'} disabled={!mirrorAvailable} onClick={() => onChange('mirror')}>MIRROR</button>
        <button type="button" className={mode !== 'mirror' ? 'active' : ''} aria-pressed={mode !== 'mirror'} onClick={() => onChange('control')}>CONTROL</button>
      </div>
      <span className={`hub-dual-workspace-status is-${status.tone || 'idle'}`} title={status.title || status.label} aria-live="polite">
        <span>{status.label}</span>
      </span>
    </div>
  );
}

function DualFiringPointPanel({
  side,
  scenario,
  firingUnitId,
  firingPointId,
  onFiringPointSelect,
  onFiringPointActivate,
  activationBusyId = '',
  onEditFiringPoint,
  onAddFiringPoint,
  onHipShoot,
  observers = [],
  sortedObserverIds = [],
  setObserverOrder,
  persistObserverOrder,
  observerReorderDisabled = false,
  hiddenChartEntityIds = new Set(),
  chartVisibilityBusyKey = '',
  onSetChartEntityHidden,
  onEditObserver,
  observerCoordinateBusyId = '',
  onClearObserverCoordinate,
  readOnly = false,
}) {
  const [panelMode, setPanelMode] = useState('firing-point');
  const units = scenario?.firingUnits || [];
  const points = scenario?.firingPoints || [];
  const selectedUnit = units.find((unit) => String(unit.id) === String(firingUnitId || '')) || null;
  const pointNumberById = new Map(points.map((point, index) => [String(point.id), index + 1]));
  const headerActions = panelMode === 'firing-point' ? (
    <>
      <button type="button" className="hub-panel-action hub-dual-fp-action" onClick={onAddFiringPoint} disabled={!selectedUnit || readOnly} title="Add firing point to this unit">
        <Plus size={12} strokeWidth={2.3} /><span>+FP</span>
      </button>
      <button type="button" className="hub-panel-action hub-dual-fp-action hub-header-hip-button" onClick={onHipShoot} disabled={!selectedUnit || readOnly} title="Create a Hip Shoot firing point for this unit">
        <Crosshair size={12} strokeWidth={2} /><span>HIP SHOOT</span>
      </button>
    </>
  ) : null;

  return (
    <HubPanel
      title={panelMode === 'firing-point' ? 'FIRING POINT' : 'OBSERVER POST'}
      icon={panelMode === 'firing-point' ? Crosshair : RadioTower}
      className={`hub-dual-fp-panel is-${side} is-${panelMode}`}
      headerActions={headerActions}
      onTitleClick={() => setPanelMode((current) => current === 'firing-point' ? 'observer-post' : 'firing-point')}
      titleActionLabel={panelMode === 'firing-point' ? 'แสดง Observer Post' : 'แสดง Firing Point'}
    >
      {panelMode === 'observer-post' ? (
        <ObserverPostList
          observers={observers}
          sortedObserverIds={sortedObserverIds}
          setObserverOrder={setObserverOrder}
          persistObserverOrder={persistObserverOrder}
          reorderDisabled={observerReorderDisabled}
          hiddenChartEntityIds={hiddenChartEntityIds}
          chartVisibilityBusyKey={chartVisibilityBusyKey}
          onSetChartEntityHidden={onSetChartEntityHidden}
          onEditObserver={onEditObserver}
          observerCoordinateBusyId={observerCoordinateBusyId}
          onClearObserverCoordinate={onClearObserverCoordinate}
        />
      ) : points.length ? (
        <div className="hub-dual-fp-list">
          {points.map((point) => {
            const selected = String(firingPointId || '') === String(point.id);
            const operationalActive = String(selectedUnit?.activeFiringPointId || '') === String(point.id);
            const activationBusy = String(activationBusyId || '') === String(point.id);
            const selectPoint = () => {
              if (!readOnly) onFiringPointSelect?.(point);
            };
            return (
              <div
                key={point.id}
                className={`hub-firing-point-row hub-dual-fp-row ${selected ? 'is-dual-preview' : ''} ${operationalActive ? 'is-dual-active' : ''}`}
                role={readOnly ? undefined : 'button'}
                tabIndex={readOnly ? undefined : 0}
                aria-label={readOnly ? undefined : `ดูตัวอย่างที่ตั้งยิง ${point.name || point.callSign || point.id}`}
                onClick={selectPoint}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    selectPoint();
                  }
                }}
              >
                <div className="hub-firing-point-copy">
                  <div className="hub-firing-point-main">
                    <span className="hub-record-index">{pointNumberById.get(String(point.id))}.</span>
                    <span className="hub-firing-point-call">{point.name || point.callSign || `FP ${point.id}`}</span>
                  </div>
                  <div className="hub-firing-point-data">
                    <span>{formatHubPointGrid(point)}</span>
                    <span>ALT {valueOrDash(point.altitude)}</span>
                    <span>AOL {formatHubMils(resolveFiringPointLayValue(point, selectedUnit, 'azimuthOfLay'))}</span>
                    <span>DF {formatHubMils(resolveFiringPointLayValue(point, selectedUnit, 'deflection'))}</span>
                  </div>
                </div>
                <div className="hub-firing-point-actions">
                  <button type="button" className="hub-firing-point-edit-btn" onClick={(event) => { event.stopPropagation(); onEditFiringPoint(point); }} disabled={readOnly}>แก้ไข</button>
                  <button
                    type="button"
                    className={`hub-firing-point-activate-btn ${operationalActive ? 'active' : ''}`}
                    aria-pressed={operationalActive}
                    disabled={!selectedUnit || readOnly || operationalActive || Boolean(activationBusyId)}
                    title={readOnly ? 'MIRROR เป็นโหมดดูอย่างเดียว' : operationalActive ? 'ที่ตั้งยิงนี้ Active อยู่แล้ว' : 'ยืนยัน Active ที่ตั้งยิงนี้'}
                    onClick={(event) => {
                      event.stopPropagation();
                      onFiringPointActivate?.(point);
                    }}
                  >
                    {activationBusy ? 'กำลังเลือก…' : operationalActive ? 'ใช้งานอยู่' : 'ใช้งาน'}
                  </button>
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

const HubDualSideWorkspace = React.memo(function HubDualSideWorkspace({
  side,
  scenario,
  fireStations = [],
  user,
  missions,
  metRecords,
  firingSheets = [],
  context,
  onContextChange,
  onSelectFiringPoint,
  onActivateFiringPoint,
  firingPointActivationBusyId = '',
  onNewMission,
  onClearTargets,
  clearTargetsBusy = false,
  onOpenModal,
  onOpenFireOrderIssue,
  onOpenRegistrationTransfer,
  onDeleteFireOrder,
  onCancelEndOfMission,
  cancellingEndOfMissionKey = '',
  onScenarioChanged,
  onFiringSheetsChanged,
  onOpenWorksheet,
  onActivateSide,
  onStartAdjustment,
  socket,
  connectionState = '',
  alertSurfaceRef,
  observers = [],
  sortedObserverIds = [],
  setObserverOrder,
  persistObserverOrder,
  observerReorderDisabled = false,
  hiddenChartEntityIds = new Set(),
  chartVisibilityBusyKey = '',
  onSetChartEntityHidden,
  onEditObserver,
  observerCoordinateBusyId = '',
  onClearObserverCoordinate,
  mirrorReadOnly = false,
  mirrorAvailable = false,
  workspaceStatus = { label: 'CONTROL', tone: 'idle', title: 'DUAL local control' },
  onFireStationChange,
  ownerUserId = '',
  onOwnerChange,
  selectedStation = null,
  onWorkspaceModeChange,
  onMassFireStateChange,
  onEvidenceAttentionChange,
  onCancelMassFire,
  dualSpecialEnabled = false,
  onDualSpecialToggle = null,
  dualSpecialToggleDisabled = false,
  dualSpecialDisabledReason = '',
  dualSpecialSummary = null,
  dualSpecialAppliedSummary = null,
  dualSpecialWorkflow = null,
}) {
  const [detailMission, setDetailMission] = useState(null);
  const [showSafetyDetail, setShowSafetyDetail] = useState(false);
  const [localSafetyExecution, setLocalSafetyExecution] = useState(null);
  const [logSearchInput, setLogSearchInput] = useState('');
  const [logRefreshSignal, setLogRefreshSignal] = useState(0);
  const safetyAutoAttemptRef = useRef('');
  const safetyAutoFailedRef = useRef('');
  const safetyAutoContextRef = useRef('');
  const safetyAutoInputsRef = useRef(null);
  const safetyAutoMountedRef = useRef(false);
  const massFireStateSignatureRef = useRef('');
  const units = useMemo(
    () => firingUnitsForStationScope(scenario, context.fireStationId),
    [context.fireStationId, scenario]
  );
  const unit = units.find((item) => String(item.id) === String(context.unitId || '')) || null;
  const firingPoint = (scenario?.firingPoints || []).find((point) => (
    String(point.id) === String(context.firingPointId || '')
  )) || null;
  const pairedFiringPoint = firingPoint && unit
    ? { ...firingPoint, firingUnitId: unit.id }
    : firingPoint;
  const mission = (missions || []).find((item) => String(item.id) === String(context.missionId || '')) || null;
  const setupRows = scenario?.missionFiringPointSetups || [];
  const activeSetup = mission && firingPoint && unit
    ? getMissionSetupForFiringContext(mission, unit.id, firingPoint.id, setupRows)
    : null;
  const pairFireOrder = mission && firingPoint && unit
    ? getIssuedFireOrderForFiringContext(mission, unit.id, firingPoint.id, setupRows)
    : null;
  const evidenceAttention = useGunEvidenceAttention({
    missionId: mission?.id || '',
    firingUnitId: unit?.id || '',
    firingPointId: firingPoint?.id || '',
    executionId: pairFireOrder?.executionId || activeSetup?.activeFireOrderExecutionId || '',
    enabled: Boolean(pairFireOrder && !mirrorReadOnly),
    socket,
    connectionState,
  });
  useEffect(() => {
    onEvidenceAttentionChange?.(side, evidenceAttention.required);
  }, [evidenceAttention.required, onEvidenceAttentionChange, side]);
  const pairHasEom = pairHasEndOfMission(mission?.rounds, {
    firingUnitId: unit?.id || '',
    firingPointId: firingPoint?.id || '',
    executionId: pairFireOrder?.executionId || activeSetup?.activeFireOrderExecutionId || '',
  });
  const eomLifecycle = endOfMissionLifecycleForFireOrder(pairFireOrder);
  const eomActionKey = endOfMissionActionKey({
    missionId: mission?.id,
    firingUnitId: unit?.id,
    firingPointId: firingPoint?.id,
    massFireGroupId: eomLifecycle.massFireGroupId,
  });
  const canCancelPairEom = !mirrorReadOnly
    && canUserCancelEndOfMission({
      user,
      fireOrder: pairFireOrder,
      fireStations: scenario?.fireStations || [],
      pairRoles: ['ADMIN', 'FDO'],
    })
    && pairHasEom;
  const scopedMission = mission && unit && firingPoint
    ? withScopedMissionRounds(mission, {
        firingUnitId: unit.id,
        firingPointId: firingPoint.id,
      })
    : mission;
  const missionForSide = scopedMission && unit
    ? {
      ...scopedMission,
      cff: { ...scopedMission.cff, firingUnit: unit },
      fireOrder: pairFireOrder || null,
    }
    : scopedMission ? { ...scopedMission, fireOrder: pairFireOrder || null } : null;
  const sideFiringSheets = useMemo(() => (
    (Array.isArray(firingSheets) ? firingSheets : []).filter((sheet) => (
      String(sheet?.missionId || '') === String(mission?.id || '')
    ))
  ), [firingSheets, mission?.id]);
  const computationModel = useMissionComputation({
    scenario,
    activeMission: missionForSide,
    metRecords,
    activeFiringPoint: pairedFiringPoint,
    activeSetup,
    firingUnitContextId: unit?.id || '',
  });
  const primaryRangeKContext = useMemo(() => buildPrimaryRangeKContext(computationModel), [computationModel]);
  const fireSolution = useMemo(() => ({
    charge: computationModel.selectedTable?.charge || '',
    deflectionToFire: computationModel.values?.deflectionToFire ?? null,
    qe: computationModel.values?.qe ?? null,
  }), [computationModel.selectedTable?.charge, computationModel.values?.deflectionToFire, computationModel.values?.qe]);
  const primaryCharge = computationModel.selectedTable?.charge || '';
  useEffect(() => {
    const nextState = {
      side,
      context,
      unit,
      firingPoint,
      mission,
      pairFireOrder,
      pairHasEom,
      computationSnapshot: computationModel.issueSnapshot,
      primaryCharge,
      workspaceMode: context.workspaceMode,
    };
    const signature = massFireWorkspaceFingerprint({
      side,
      context,
      pairFireOrder: pairFireOrder || null,
      pairHasEom,
      computationSnapshot: computationModel.issueSnapshot || null,
      primaryCharge,
    });
    if (massFireStateSignatureRef.current === signature) return;
    massFireStateSignatureRef.current = signature;
    onMassFireStateChange?.(side, nextState, signature);
  }, [
    computationModel.issueSnapshot,
    context,
    firingPoint,
    mission,
    onMassFireStateChange,
    pairFireOrder,
    pairHasEom,
    primaryCharge,
    side,
    unit,
  ]);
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
    ...allMissionRows.filter((item) => item?.cff && missionHasIssuedFireOrderForFiringContext(
      item,
      unit?.id || '',
      firePointKey,
      setupRows,
    )),
    ...buildHubManualTargetRecords(scenario),
  ], [allMissionRows, firePointKey, scenario?.positions, setupRows, unit?.id]);
  const highlightedMissions = useMemo(() => new Set(context.missionId ? [String(context.missionId)] : []), [context.missionId]);
  const sideUnitChange = (nextUnitId) => {
    if (mirrorReadOnly) return false;
    if (String(nextUnitId || '') === String(context.unitId || '')) return false;
    onContextChange({
      unitId: nextUnitId || '',
      firingPointId: '',
      missionId: '',
      targetPositionId: '',
      primaryCharge: '',
    });
    return true;
  };
  const handleUnitChange = (nextUnitId) => {
    if (!sideUnitChange(nextUnitId)) return;
    computationModel.controls.setSelectedFiringUnitId(nextUnitId || '');
  };
  const selectMission = (nextMission) => {
    if (!mirrorReadOnly) onContextChange({ missionId: nextMission?.id || '', targetPositionId: '' });
  };
  const selectTargetPosition = (position) => {
    if (!mirrorReadOnly) onContextChange({ missionId: '', targetPositionId: position?.id || '' });
  };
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
    if (mirrorReadOnly) setShowSafetyDetail(false);
  }, [mirrorReadOnly]);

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
    if (mirrorReadOnly || !safetyAutoExecuteKey) return undefined;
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
  }, [mirrorReadOnly, onScenarioChanged, safetyAutoExecuteKey]);

  async function handleOpenFireOrder(snapshot, options = {}) {
    if (mirrorReadOnly) return;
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
      firingPointId: firingPoint.id,
      fireStationId: context.fireStationId || '',
      computationSnapshot: {
        ...(snapshot || {}),
        controls: {
          ...(snapshot?.controls || {}),
          selectedFiringUnitId: unit?.id || '',
          firingUnitId: unit?.id || '',
          firingPointId: firingPoint.id,
          fireStationId: context.fireStationId || '',
        },
      },
      ...(options.reissue ? {
        reissue: true,
        previousExecutionId: pairFireOrder?.executionId || activeSetup?.latestFireOrderExecutionId || '',
      } : {}),
    });
  }

  async function handleOpenCompute(options = {}) {
    if (mirrorReadOnly) return;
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
    if (mirrorReadOnly) return;
    if (!mission?.id || !firingPoint?.id) return;
    if (pairFireOrder?.massFire?.groupId) {
      await onCancelMassFire?.({
        missionId: mission.id,
        groupId: pairFireOrder.massFire.groupId,
        unitToFireName: pairFireOrder.massFire.unitToFireName,
      });
      return;
    }
    await onDeleteFireOrder?.({
      missionId: mission.id,
      firingUnitId: unit?.id || '',
      firingPointId: firingPoint.id,
      fireStationId: context.fireStationId || '',
    });
  };

  const sideLabel = side === 'left' ? 'LEFT' : 'RIGHT';
  const canRecordFireResult = !mirrorReadOnly && ['ADMIN', 'FDO'].includes(String(user?.role || '').toUpperCase());
  const gunlineRole = String(user?.role || '').toUpperCase();
  const canOperateGunline = !mirrorReadOnly && ['ADMIN', 'FDO'].includes(gunlineRole);
  const dualSimulationState = getDualGunlineSimulationState({
    role: gunlineRole,
    mirrorReadOnly,
    fireStationId: context.fireStationId,
    firingUnitId: unit?.id,
    firingPointId: firingPoint?.id,
    missionId: mission?.id,
  });
  const dualLogHeaderActions = (
    <div className="hub-dual-log-header-tools">
      <label className="hub-dual-log-search">
        <Search size={13} aria-hidden="true" />
        <span className="sr-only">ค้นหา Log ฝั่ง {sideLabel}</span>
        <input
          type="search"
          value={logSearchInput}
          onChange={(event) => setLogSearchInput(event.target.value)}
          placeholder="ค้นหา Log"
          aria-label={`ค้นหา Log ฝั่ง ${sideLabel}`}
        />
      </label>
      <button
        type="button"
        className="hub-panel-action hub-dual-log-refresh"
        onClick={() => setLogRefreshSignal((current) => current + 1)}
        aria-label={`รีเฟรช Log ฝั่ง ${sideLabel}`}
        title="รีเฟรช Log"
      >
        <RefreshCw size={13} aria-hidden="true" />
      </button>
    </div>
  );

  const handleRecordFireResult = (recordMission) => {
    if (!canRecordFireResult || !recordMission?.id) return;
    setDetailMission(null);
    onStartAdjustment?.(recordMission, {
      firingUnitId: unit?.id || '',
      firingPointId: firingPoint?.id || '',
      firingUnitLabel: formatFiringUnitName(unit),
      firingPointLabel: firingPoint?.name || '',
    });
  };

  return (
    <div
      ref={alertSurfaceRef}
      className={`hub-dual-side hub-dual-side-${side} ${mirrorReadOnly ? 'is-workspace-mirror' : 'is-workspace-control'}`}
      aria-readonly={mirrorReadOnly ? 'true' : undefined}
      onPointerDownCapture={() => onActivateSide?.(side)}
      onFocusCapture={() => onActivateSide?.(side)}
    >
      <div className="hub-dual-context-toolbar">
        <DualFireStationSelect
          side={side}
          stations={fireStations}
          fireStationId={context.fireStationId}
          onFireStationChange={onFireStationChange}
        />
        <DualOwnerSelect
          side={side}
          station={selectedStation}
          ownerUserId={ownerUserId}
          onOwnerChange={onOwnerChange}
        />
        <DualFiringUnitSelect
          side={side}
          scenario={scenario}
          units={units}
          firingUnitId={context.unitId}
          onFiringUnitChange={handleUnitChange}
          onScenarioChanged={onScenarioChanged}
          disabled={mirrorReadOnly}
          displayOnly={mirrorReadOnly}
        />
        <DualWorkspaceMode
          mode={context.workspaceMode}
          mirrorAvailable={mirrorAvailable}
          status={workspaceStatus}
          onChange={onWorkspaceModeChange}
        />
      </div>
      <DualFiringPointPanel
        side={side}
        scenario={scenario}
        firingUnitId={context.unitId}
        firingPointId={context.firingPointId}
        onFiringPointSelect={(point) => onSelectFiringPoint?.(side, point)}
        onFiringPointActivate={(point) => onActivateFiringPoint?.(side, point)}
        activationBusyId={firingPointActivationBusyId}
        onEditFiringPoint={(point) => onOpenModal?.('hub-firing-point', { pointId: point.id, firingUnitId: unit?.id || '', fireStationId: context.fireStationId || '', primaryCharge, dualMode: true, dualSide: side })}
        onAddFiringPoint={() => onOpenModal?.('hub-firing-point', { pointId: null, firingUnitId: unit?.id || '', fireStationId: context.fireStationId || '', primaryCharge, dualMode: true, dualSide: side })}
        onHipShoot={() => onOpenModal?.('hub-hip-shoot', { firingUnitId: unit?.id || '', fireStationId: context.fireStationId || '', primaryCharge, dualMode: true, dualSide: side })}
        observers={observers}
        sortedObserverIds={sortedObserverIds}
        setObserverOrder={setObserverOrder}
        persistObserverOrder={persistObserverOrder}
        observerReorderDisabled={observerReorderDisabled}
        hiddenChartEntityIds={hiddenChartEntityIds}
        chartVisibilityBusyKey={chartVisibilityBusyKey}
        onSetChartEntityHidden={onSetChartEntityHidden}
        onEditObserver={onEditObserver}
        observerCoordinateBusyId={observerCoordinateBusyId}
        onClearObserverCoordinate={onClearObserverCoordinate}
        readOnly={mirrorReadOnly}
      />
      <MissionQueueSection
        missions={missions}
        missionQueue={allMissionRows}
        targetQueue={sideTargets}
        listMode={context.listMode || 'cff'}
        onListModeChange={(listMode) => { if (!mirrorReadOnly) onContextChange({ listMode }); }}
        activeMissionId={context.missionId}
        selectedTargetPositionId={context.targetPositionId}
        onSelectMission={selectMission}
        onSelectTargetPosition={selectTargetPosition}
        onNewMission={mirrorReadOnly ? undefined : onNewMission}
        onClearTargets={!mirrorReadOnly && user?.role === 'ADMIN' ? onClearTargets : null}
        clearTargetsBusy={clearTargetsBusy}
        onInfo={(record) => setDetailMission(record)}
        emptyLabel="NO CFF"
        targetEmptyLabel={firingPoint ? 'NO TARGETS FOR FP' : 'SELECT FIRING POINT'}
        highlightedMissionIds={highlightedMissions}
        canDelete={false}
        canDeleteTargetPosition={false}
        hiddenChartEntityIds={hiddenChartEntityIds}
        chartVisibilityBusyKey={chartVisibilityBusyKey}
        onToggleMissionVisibility={(missionRecord) => {
          const missionId = missionRecord?.id;
          if (!missionId) return;
          const hidden = hiddenChartEntityIds.has(`tgt:${missionId}`);
          onSetChartEntityHidden?.('MISSION', missionId, !hidden);
        }}
        onToggleTargetPositionVisibility={(positionRecord) => {
          const positionId = positionRecord?.id;
          if (!positionId) return;
          const hidden = hiddenChartEntityIds.has(`pos:${positionId}`);
          onSetChartEntityHidden?.('POSITION', positionId, !hidden);
        }}
        canToggleMissionVisibility={!mirrorReadOnly}
        canToggleTargetPositionVisibility={!mirrorReadOnly}
        setupCountByMissionId={{}}
        showNewCffAttention
        attentionUser={user}
        attentionFireStations={scenario?.fireStations || []}
        routeObservers={scenario?.observers || []}
        attentionHierarchyEdges={scenario?.fdcHierarchyEdges || []}
        attentionFireStationId={context.fireStationId}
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
          onOpenWorksheet={() => onOpenWorksheet?.({
            missionId: mission?.id || '',
            firingUnitId: unit?.id || '',
            firingPointId: firingPoint?.id || '',
            executionId: pairFireOrder?.executionId || '',
            fireStationId: context.fireStationId || '',
            readOnly: mirrorReadOnly,
            allowMassFireMemberDispatch: !mirrorReadOnly,
          })}
          onOpenFireOrder={handleOpenFireOrder}
          onReissueFireOrder={(snapshot) => handleOpenFireOrder(snapshot, { reissue: true })}
          canReissueFireOrder={Boolean(pairFireOrder && pairHasEom && !pairFireOrder?.massFire && !mirrorReadOnly)}
          onDeleteFireOrder={handleDeleteOrder}
          deletingFireOrder={false}
          canCancelEndOfMission={canCancelPairEom}
          cancellingEndOfMission={Boolean(eomActionKey && eomActionKey === cancellingEndOfMissionKey)}
          cancelEndOfMissionScope={eomLifecycle.eomScope}
          onCancelEndOfMission={() => onCancelEndOfMission?.({
            missionId: mission?.id || '',
            firingUnitId: unit?.id || '',
            firingPointId: firingPoint?.id || '',
            firingUnitLabel: formatFiringUnitName(unit, unit?.id || ''),
            firingPointLabel: firingPoint?.name || firingPoint?.callSign || firingPoint?.id || '',
            eomScope: eomLifecycle.eomScope,
            massFireGroupId: eomLifecycle.massFireGroupId,
          })}
          onOpenRegistrationTransfer={mirrorReadOnly ? null : onOpenRegistrationTransfer}
          specialCorrectionEnabled={dualSpecialEnabled}
          onSpecialCorrectionToggle={onDualSpecialToggle}
          specialCorrectionToggleDisabled={dualSpecialToggleDisabled}
          specialCorrectionToggleTitle={dualSpecialDisabledReason}
          specialCorrectionSummary={dualSpecialSummary}
          specialCorrectionAppliedSummary={dualSpecialAppliedSummary}
          specialCorrectionIssuedSummary={null}
          specialCorrectionWorkflow={dualSpecialWorkflow}
          hasActiveFiringPoint={Boolean(firingPoint?.id)}
          processingStateClass={mission?.id && firingPoint?.id ? (pairFireOrder ? (pairHasEom ? 'is-linked-eom' : 'is-linked-ready') : 'is-setup-needed') : ''}
          isPrecisionRegistrationWorkflow={Boolean(activeSetup?.isPrecisionRegistration)}
          activeAdjustFireMethod={resolveAdjustFireMethodForMission(missionForSide, { activePairSetup: activeSetup })}
          onSetupChanged={onScenarioChanged}
          showWorksheetButton
          showInitialFireDataButton={!mirrorReadOnly}
          showFiringUnitControl={false}
          evidenceAttention={evidenceAttention.required}
          readOnly={mirrorReadOnly}
          dualCompact
        />
      )}
      <GunlineStatusPanel
        scenarioId={scenario?.id || ''}
        fireStationId={context.fireStationId || ''}
        firingUnitId={unit?.id || ''}
        firingUnitGunCount={unit?.gunCount || 0}
        firingPointId={firingPoint?.id || ''}
        missionId={mission?.id || ''}
        fireOrderIssued={Boolean(pairFireOrder)}
        socket={socket}
        connectionState={connectionState}
        userId={user?.id || ''}
        simulationScope={`dual-${side}`}
        simulationSurface="DUAL_CONTROL"
        showSimulationControl
        simulationDisabledReason={dualSimulationState.reason}
        canSimulate={dualSimulationState.enabled}
        canFire={canOperateGunline}
        readOnly={mirrorReadOnly}
        endOfMission={pairHasEom}
        targetLabel={mission?.targetNumber || `CFF #${mission?.cffNumber || '—'}`}
        firingUnitLabel={formatFiringUnitName(unit, unit?.id || '')}
      />
      {!mirrorReadOnly && pairFireOrder && missionForSide?.id ? (
        <ComputationPanel
          worksheetSyncOnly
          autoSyncWorksheet
          missionOverride={missionForSide}
          currentFiringUnitId={unit?.id || ''}
          currentFiringPointId={firingPoint?.id || ''}
          firingSheets={sideFiringSheets}
          metRecords={metRecords}
          onSheetCreated={onFiringSheetsChanged}
        />
      ) : null}
      <SafetyTSummary
        scenario={scenario}
        selectedGunId={unit?.id || ''}
        selectedFiringPointId={firingPoint?.id || ''}
        primaryCharge={primaryCharge}
        primaryRangeKContext={primaryRangeKContext}
        preferPrimaryCharge
        fireSolution={fireSolution}
        onOpenDetail={mirrorReadOnly ? undefined : () => setShowSafetyDetail(true)}
        showMetadataInHeader
        compact
        blockExecutionOverride={localSafetyExecution}
        defaultView="log"
        alternateHeaderActions={dualLogHeaderActions}
        alternateContent={(
          <UnitActivityLogViewer
            scenario={scenario}
            socket={socket}
            selectedUnitId={unit?.id || ''}
            layout="dual-adaptive"
            embedded
            hideToolbar
            controlledSearchInput={logSearchInput}
            refreshSignal={logRefreshSignal}
            pageSize={20}
          />
        )}
      />
      <Modal
        open={Boolean(detailMission)}
        onClose={() => setDetailMission(null)}
        title={`${sideLabel} · CFF DETAILS${detailMission ? ` · ${missionDisplayName(detailMission)}` : ''}`}
        variant="hud-center"
        panelClassName="hub-summary-modal hub-dual-cff-detail-modal"
        bodyClassName="hub-summary-modal-body"
      >
        <TargetSummary
          activeMission={detailMission}
          scenario={scenario}
          editing={false}
          saving={false}
          canEdit={false}
          canSaveRound={canRecordFireResult}
          onSaveRound={handleRecordFireResult}
          embedded
        />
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
});

function dualRailDelta(value, indexMils) {
  const raw = normalizeHubMils(Number(value) - Number(indexMils));
  return raw > 3200 ? raw - 6400 : raw;
}

const DUAL_SPECIAL_PLOT_COLORS = {
  LEFT: '#a3e635',
  RIGHT: '#22d3ee',
};
const DUAL_SPECIAL_BURST_COLOR = '#ff3b3b';

function dualSpecialMetricValue(source, key, fallback = '—') {
  const raw = source?.[key];
  if (raw == null || raw === '') return fallback;
  if (typeof raw === 'object') return firstPresent(raw.display, raw.value, raw.rounded, fallback);
  return raw;
}

function formatDualSpecialAdjust(adjust) {
  if (!adjust) return '—';
  const lateral = Number(adjust.lateral);
  const range = Number(adjust.range);
  const side = Number.isFinite(lateral)
    ? (lateral === 0 ? 'L/R 0' : `${lateral > 0 ? 'L' : 'R'}${Math.abs(Math.round(lateral))}`)
    : 'L/R —';
  const depth = Number.isFinite(range)
    ? (range === 0 ? 'A/D 0' : `${range > 0 ? 'A' : 'D'}${Math.abs(Math.round(range))}`)
    : 'A/D —';
  return `${side} · ${depth}`;
}

function DualSpecialCorrectionResultModal({
  open,
  onClose,
  pair,
  members = [],
  applying = false,
  appliedPairId = '',
  onApply,
}) {
  const pairRows = useMemo(() => {
    if (!pair?.pairId) return [];
    return (pair.members || []).map((pairMember) => {
      const side = String(pairMember.workspaceSide || '').toUpperCase();
      const context = members.find((member) => String(member.side || '').toUpperCase() === side) || {};
      const summary = buildSpecialCorrectionSummaryFromDedicatedBatch(pairMember.batch);
      const plotSide = String(context.plotSide || side).toUpperCase();
      const color = DUAL_SPECIAL_PLOT_COLORS[plotSide] || DUAL_SPECIAL_PLOT_COLORS.LEFT;
      return {
        side,
        plotSide,
        color,
        context,
        summary,
        rows: (summary?.rows || []).map((row) => ({
          ...row,
          selectionKey: `${side}:${row.gun}`,
        })),
      };
    }).sort((left, right) => (
      (left.plotSide === 'LEFT' ? 0 : 1) - (right.plotSide === 'LEFT' ? 0 : 1)
    ));
  }, [members, pair]);
  const firstSelectionKey = pairRows[0]?.rows[0]?.selectionKey || '';
  const [selectedKey, setSelectedKey] = useState(firstSelectionKey);
  useEffect(() => {
    setSelectedKey(firstSelectionKey);
  }, [firstSelectionKey, pair?.pairId]);
  const selectedUnit = pairRows.find((unit) => unit.rows.some((row) => row.selectionKey === selectedKey)) || pairRows[0];
  const selectedRow = selectedUnit?.rows.find((row) => row.selectionKey === selectedKey) || selectedUnit?.rows[0] || null;
  const finalData = selectedRow?.finalData || {};
  const totals = selectedRow?.totalCorrections || {};
  const site = finalData.siteData || {};
  const isApplied = Boolean(pair?.pairId && String(pair.pairId) === String(appliedPairId || ''));
  const modeLabel = pair?.specialMode === 'linear'
    ? 'LINEAR TARGET'
    : pair?.specialMode === 'specialSheaf'
      ? 'SPECIAL SHEAF'
      : 'CONVERGED';
  const evidence = [
    ['CHT RG', firstPresent(finalData.chartRange, finalData.chtRange)],
    ['TOT RG CORR', firstPresent(finalData.totalRangeCorrection, dualSpecialMetricValue(totals, 'totRangeCorr'))],
    ['ENTRY RG', firstPresent(finalData.entryRange, finalData.range)],
    ['CHT DF', firstPresent(finalData.chartDeflection, finalData.chtDeflection)],
    ['TOT DF CORR', firstPresent(finalData.totalDeflectionCorrection, dualSpecialMetricValue(totals, 'totDfCorr'))],
    ['DF TO FIRE', finalData.deflection],
    ['VI', firstPresent(site.vi, finalData.vi)],
    ['∠SI', firstPresent(site.angleSi, finalData.angleSi)],
    ['CAS', firstPresent(site.cas, finalData.cas)],
    ['SI', firstPresent(finalData.site, site.site)],
    ['ELEV', finalData.elevation],
    ['QE', finalData.qe],
  ];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="DUAL SPECIAL CORRECTION · COMPUTE RESULT"
      variant="hud-center"
      panelClassName="hub-dual-special-result-modal"
      bodyClassName="hub-dual-special-result-body"
      accessible
    >
      <div className="hub-dual-special-result-shell">
        <div className="hub-dual-special-result-strip">
          <span><b>CFF</b> {missionDisplayName(members[0]?.mission) || '—'}</span>
          <span><b>MODE</b> {modeLabel}</span>
          <span><b>PAIR</b> {pair?.pairId?.slice(0, 8) || '—'}</span>
          <span className={isApplied ? 'is-applied' : 'is-ready'}>{isApplied ? 'APPLIED' : 'READY TO APPLY'}</span>
        </div>
        <div className="hub-dual-special-result-units">
          {pairRows.map((unit) => (
            <section key={unit.side} className="hub-dual-special-result-unit" style={{ '--dual-unit-color': unit.color }}>
              <header>
                <span className="hub-dual-special-unit-swatch" aria-hidden="true" />
                <strong>{formatFiringUnitName(unit.context.unit, unit.summary?.firingUnitId || unit.side)}</strong>
                <span>{formatHubFiringPointName(unit.context.firingPoint)}</span>
              </header>
              <div className="hub-dual-special-result-table-wrap">
                <table className="hub-dual-special-result-table">
                  <thead>
                    <tr><th>GUN</th><th>ADJUST</th><th>RG</th><th>DF</th><th>ELEV</th><th>QE</th></tr>
                  </thead>
                  <tbody>
                    {unit.rows.map((row) => (
                      <tr key={row.selectionKey} className={selectedRow?.selectionKey === row.selectionKey ? 'is-selected' : ''}>
                        <td>
                          <button type="button" onClick={() => setSelectedKey(row.selectionKey)} aria-pressed={selectedRow?.selectionKey === row.selectionKey}>
                            #{row.gun}
                          </button>
                        </td>
                        <td>{formatDualSpecialAdjust(row.linearAdjust || row.specialSheafAdjust || row.convergeAdjust)}</td>
                        <td>{valueOrDash(firstPresent(row.finalData?.range, row.finalData?.entryRange))}</td>
                        <td>{valueOrDash(row.finalData?.deflection)}</td>
                        <td>{valueOrDash(row.finalData?.elevation)}</td>
                        <td>{valueOrDash(row.finalData?.qe)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
        </div>
        {selectedRow && (
          <section className="hub-dual-special-evidence" style={{ '--dual-unit-color': selectedUnit?.color }}>
            <header>
              <span>FIRE DATA EVIDENCE</span>
              <strong>{formatFiringUnitName(selectedUnit?.context?.unit, selectedUnit?.side)} · GUN #{selectedRow.gun}</strong>
            </header>
            <div className="hub-dual-special-evidence-grid">
              {evidence.map(([label, value]) => (
                <div key={label}>
                  <span>{label}</span>
                  <strong>{valueOrDash(value)}</strong>
                </div>
              ))}
            </div>
          </section>
        )}
        <footer className="hub-dual-special-result-footer">
          <button type="button" className="hub-primary-action-btn" onClick={onClose}>Close</button>
          <button
            type="button"
            className={`hub-primary-action-btn hub-special-apply-btn ${!isApplied ? 'is-ready' : ''}`}
            disabled={!pair?.pairId || applying || isApplied}
            onClick={onApply}
          >
            <CheckCircle2 size={15} />{applying ? 'Applying Pair...' : isApplied ? 'Applied Both Units' : 'Apply Both Units'}
          </button>
        </footer>
      </div>
    </Modal>
  );
}

function DualSpecialCorrectionWorkspace({
  members = [],
  workflows = {},
  specialMode = 'converge',
  onSpecialModeChange,
  linearInputs = {},
  onLinearInputChange,
  railMode = 'aol',
  onRailModeChange,
  activeRailSide = 'LEFT',
  onActiveRailSideChange,
  onBurstChange,
  onCompute,
  computing = false,
  canCompute = false,
  disabledReason = '',
  titleContent = null,
  readOnly = false,
}) {
  const isLinear = specialMode === 'linear';
  const isSpecialSheaf = specialMode === 'specialSheaf';
  const [visibleSides, setVisibleSides] = useState({ LEFT: true, RIGHT: true });
  const [zoomLevel, setZoomLevel] = useState(1);
  const memberBySide = useMemo(() => Object.fromEntries(
    members.map((member) => [String(member.side || '').toUpperCase(), member])
  ), [members]);
  const workspaceSignature = useMemo(() => members.map((member) => [
    member.side,
    member.unit?.id,
    member.firingPoint?.id,
    member.mission?.id,
  ].join(':')).join('|'), [members]);
  useEffect(() => {
    setVisibleSides({ LEFT: true, RIGHT: true });
    setZoomLevel(1);
  }, [workspaceSignature]);
  const orderedWorkspaceSides = useMemo(() => [...members]
    .sort((left, right) => (
      (String(left.plotSide || left.side).toUpperCase() === 'LEFT' ? 0 : 1)
      - (String(right.plotSide || right.side).toUpperCase() === 'LEFT' ? 0 : 1)
    ))
    .map((member) => String(member.side || '').toUpperCase())
    .filter((side) => side === 'LEFT' || side === 'RIGHT'), [members]);
  const activeWorkflow = workflows[String(activeRailSide || 'LEFT').toLowerCase()] || workflows.left || workflows.right || {};
  const activeProjection = activeWorkflow.m17Projection || null;
  const activeIndexMils = Number(
    railMode === 'gtl' ? activeProjection?.chartDirection : activeProjection?.azimuthOfLay
  );
  const indexMils = Number.isFinite(activeIndexMils) ? normalizeHubMils(activeIndexMils) : 0;
  const plotted = useMemo(() => orderedWorkspaceSides.flatMap((side) => {
    if (!visibleSides[side]) return [];
    const projection = workflows[side.toLowerCase()]?.m17Projection || {};
    const plotSide = String(memberBySide[side]?.plotSide || side).toUpperCase();
    const color = plotSide === 'LEFT' ? '#a3e635' : '#22d3ee';
    return (projection.guns || []).map((gun) => ({
      ...gun,
      plotKey: `${side}:${gun.gun}`,
      dragId: `${side}:${gun.gun}`,
      pairKey: `${side}:${gun.gun}`,
      plotLabel: String(gun.gun),
      color,
      interactive: !readOnly,
    }));
  }), [memberBySide, orderedWorkspaceSides, readOnly, visibleSides, workflows]);
  const aimpoints = useMemo(() => orderedWorkspaceSides.flatMap((side) => {
    if (!visibleSides[side]) return [];
    const projection = workflows[side.toLowerCase()]?.m17Projection || {};
    const plotSide = String(memberBySide[side]?.plotSide || side).toUpperCase();
    return (projection.aimpoints || []).map((point) => ({
      ...point,
      gun: `${side}:${point.gun}`,
      pairKey: `${side}:${point.gun}`,
      label: `${plotSide[0]}${point.gun}`,
      ...(isLinear ? {
        color: DUAL_SPECIAL_BURST_COLOR,
        strokeColor: '#ffd0d0',
        labelColor: '#ff8f8f',
        radiusFill: 'rgba(255,59,59,0.12)',
        radiusStroke: DUAL_SPECIAL_BURST_COLOR,
      } : {}),
    }));
  }), [isLinear, memberBySide, orderedWorkspaceSides, visibleSides, workflows]);
  const bursts = useMemo(() => orderedWorkspaceSides.flatMap((side) => {
    if (!visibleSides[side]) return [];
    const projection = workflows[side.toLowerCase()]?.m17Projection || {};
    const plotSide = String(memberBySide[side]?.plotSide || side).toUpperCase();
    return (projection.bursts || []).map((point) => ({
      ...point,
      gun: `${side}:${point.gun}`,
      dragId: `${side}:${point.gun}`,
      pairKey: `${side}:${point.gun}`,
      label: `${plotSide[0]}${point.gun}`,
      color: DUAL_SPECIAL_BURST_COLOR,
      strokeColor: '#ffd0d0',
      labelColor: '#ff8f8f',
    }));
  }), [memberBySide, orderedWorkspaceSides, visibleSides, workflows]);
  const frameRails = useMemo(() => orderedWorkspaceSides.map((side) => {
    if (!visibleSides[side]) return null;
    const projection = workflows[side.toLowerCase()]?.m17Projection || {};
    const plotSide = String(memberBySide[side]?.plotSide || side).toUpperCase();
    const absolute = railMode === 'gtl' ? projection.chartDirection : projection.azimuthOfLay;
    const ready = Number.isFinite(Number(absolute));
    return ready ? {
      id: `${side}-${railMode}`,
      mode: railMode === 'gtl' ? 'gtl' : 'otl',
      label: `${plotSide[0]} ${railMode.toUpperCase()} ${formatHubMils(absolute)}`,
      angleMils: normalizeHubMils(absolute),
      deltaMils: dualRailDelta(absolute, indexMils),
      meters: 120,
      active: side === String(activeRailSide || '').toUpperCase(),
      color: plotSide === 'LEFT' ? '#a3e635' : '#22d3ee',
      glowColor: plotSide === 'LEFT' ? 'rgba(163,230,53,.42)' : 'rgba(34,211,238,.42)',
      onActivate: () => onActiveRailSideChange?.(side),
    } : null;
  }).filter(Boolean), [activeRailSide, indexMils, memberBySide, onActiveRailSideChange, orderedWorkspaceSides, railMode, visibleSides, workflows]);
  const firstProjection = workflows.left?.m17Projection || workflows.right?.m17Projection || {};
  const showAdjustLinks = orderedWorkspaceSides.some((side) => (
    Boolean(workflows[side.toLowerCase()]?.m17Projection?.showAdjustLinks)
  ));
  const updateInput = (field) => (event) => onLinearInputChange?.(field, event.target.value);
  const visibleSideCount = orderedWorkspaceSides.filter((side) => visibleSides[side]).length;
  const toggleUnitVisibility = (side) => {
    const currentlyVisible = Boolean(visibleSides[side]);
    if (currentlyVisible && visibleSideCount <= 1) return;
    const nextVisible = !currentlyVisible;
    setVisibleSides((current) => ({ ...current, [side]: nextVisible }));
    if (!nextVisible && String(activeRailSide || '').toUpperCase() === side) {
      const replacement = orderedWorkspaceSides.find((candidate) => candidate !== side && visibleSides[candidate]);
      if (replacement) onActiveRailSideChange?.(replacement);
    }
  };
  const renderUnitHeader = (side) => {
    const member = memberBySide[side] || {};
    const plotSide = String(member.plotSide || side).toUpperCase();
    const color = DUAL_SPECIAL_PLOT_COLORS[plotSide] || DUAL_SPECIAL_PLOT_COLORS.LEFT;
    const visible = Boolean(visibleSides[side]);
    const canHide = !visible || visibleSideCount > 1;
    const unitName = formatFiringUnitName(member.unit, side);
    const visibilityAction = visible ? 'ซ่อน' : 'แสดง';
    const visibilityLabel = `${visibilityAction} ${unitName} บน M17`;
    return (
      <section
        key={side}
        className={`hub-dual-special-unit-header is-${plotSide.toLowerCase()} ${visible ? '' : 'is-hidden'}`}
        style={{ '--dual-unit-color': color }}
      >
        <button
          type="button"
          className="hub-dual-special-visibility-toggle"
          onClick={() => toggleUnitVisibility(side)}
          disabled={!canHide}
          aria-pressed={visible}
          aria-label={visibilityLabel}
          title={!canHide ? 'ต้องแสดงอย่างน้อยหนึ่งหน่วยยิง' : visibilityLabel}
        >
          <span className="hub-dual-special-unit-label">{unitName}</span>
          <span className="hub-dual-special-unit-separator" aria-hidden="true">·</span>
          <span className="hub-dual-special-unit-action">{visibilityAction}</span>
        </button>
      </section>
    );
  };
  const modeToggle = (
    <div className="hub-special-mode-toggle" role="tablist" aria-label="DUAL Special Correction mode">
      <button type="button" disabled={readOnly} className={specialMode === 'converge' ? 'is-active-converged' : ''} onClick={() => onSpecialModeChange?.('converge')}>Converged</button>
      <button type="button" disabled={readOnly} className={isLinear ? 'is-active-linear' : ''} onClick={() => onSpecialModeChange?.('linear')}>Linear Target</button>
      <button type="button" disabled={readOnly} className={isSpecialSheaf ? 'is-active-linear' : ''} onClick={() => onSpecialModeChange?.('specialSheaf')}>Special Sheaf</button>
    </div>
  );

  return (
    <HubPanel
      title="M17 PLOTTING BOARD"
      icon={BarChart3}
      className="hub-dual-special-center"
      titleContent={titleContent}
      headerAddon={modeToggle}
    >
      <div className="hub-dual-special-layout">
        <div className="hub-dual-special-board-header">
          <div className={`hub-special-linear-inputs hub-dual-special-inputs ${(isLinear || isSpecialSheaf) ? '' : 'is-empty'}`}>
            {(isLinear || isSpecialSheaf) && (
              <>
                <label><span>Target Attitude</span><input disabled={readOnly} type="text" inputMode="numeric" value={linearInputs.targetAttitude ?? ''} onChange={updateInput('targetAttitude')} /></label>
                {isLinear && <label><span>Target Length (m)</span><input disabled={readOnly} type="text" inputMode="decimal" value={linearInputs.targetLength ?? ''} onChange={updateInput('targetLength')} /></label>}
                <label><span>Lethal Radius (m)</span><input disabled={readOnly} type="text" inputMode="decimal" value={linearInputs.lethalRadius ?? ''} onChange={updateInput('lethalRadius')} /></label>
              </>
            )}
          </div>
        </div>
        <div className="hub-dual-special-board">
          <div className="hub-dual-special-board-units">
            {orderedWorkspaceSides[0] ? renderUnitHeader(orderedWorkspaceSides[0]) : <span />}
            {orderedWorkspaceSides[1] ? renderUnitHeader(orderedWorkspaceSides[1]) : <span />}
          </div>
          <div className="hub-dual-special-board-canvas">
            {plotted.length ? (
              <M17Board
                guns={plotted}
                targetAlong={firstProjection.targetAlong}
                targetRight={firstProjection.targetRight}
                indexMils={indexMils}
                indexLabel={`${activeRailSide[0]} ${railMode.toUpperCase()}`}
                hotPlot={railMode === 'gtl'}
                aimpoints={aimpoints}
                bursts={bursts}
                editableBurstMode={isSpecialSheaf && !readOnly}
                onBurstChange={readOnly ? undefined : onBurstChange}
                impactLine={railMode === 'gtl' ? (firstProjection.impactLine || null) : null}
                targetAttitudeMils={firstProjection.targetAttitudeMils ?? null}
                showAdjustLinks={showAdjustLinks}
                frameRails={frameRails}
                showFrameRail
                showFrameRailLabels={false}
                showActiveRailAngleLabel
                showIndexMarker={false}
                showIndexLabel={false}
                showGridSpacingLabel={false}
                gunLabelBadge
                deconflictLabels
                adjustLinkColor={railMode === 'gtl' ? DUAL_SPECIAL_BURST_COLOR : null}
                adjustLinkGlow={railMode === 'gtl'}
                zoomLevel={zoomLevel}
                onZoomChange={setZoomLevel}
              />
            ) : <div className="hub-empty compact">เลือก Unit + FP + CFF และ CHG ให้ครบทั้งสอง Panel</div>}
          </div>
          <div className="hub-dual-special-grid-scale">1 Square = 5M</div>
          <div className="hub-dual-special-frame-controls" role="group" aria-label="เลือกกรอบอ้างอิง M17">
            <button
              type="button"
              className={`hub-dual-special-frame-btn is-aol ${railMode === 'aol' ? 'is-active' : ''}`}
              aria-pressed={railMode === 'aol'}
              aria-label="เลือก ภย. (Azimuth of Lay)"
              title="ภย. · Azimuth of Lay"
              onClick={() => onRailModeChange?.('aol')}
            >ภย.</button>
            <button
              type="button"
              className={`hub-dual-special-frame-btn is-gtl ${railMode === 'gtl' ? 'is-active' : ''}`}
              aria-pressed={railMode === 'gtl'}
              aria-label="เลือก ปม. (มุมภาคพื้นยิง)"
              title="ปม. · มุมภาคพื้นยิง"
              onClick={() => onRailModeChange?.('gtl')}
            >ปม.</button>
          </div>
        </div>
        <footer className="hub-dual-special-footer">
          <button
            type="button"
            className={`hub-primary-action-btn hub-special-compute-btn ${canCompute ? 'is-ready' : ''}`}
            disabled={readOnly || !canCompute || computing}
            onClick={onCompute}
            title={readOnly ? 'Issued view · หลักฐานถูก freeze แล้ว' : !canCompute ? (disabledReason || 'ข้อมูลทั้งสอง Unit ยังไม่พร้อม') : 'คำนวณและเปิดรายละเอียด Special Correction'}
          >
            <Crosshair size={14} />{readOnly ? 'Issued View · Grouping Only' : computing ? 'Computing N+M...' : 'Compute All Guns'}
          </button>
        </footer>
      </div>
    </HubPanel>
  );
}

function HubDualSurface({
  scenario,
  user,
  onlineUsers = [],
  missions,
  onNewMission,
  onClearTargets,
  clearTargetsBusy = false,
  onOpenModal,
  onOpenFireOrderIssue,
  onOpenRegistrationTransfer,
  onDeleteFireOrder,
  onCancelEndOfMission,
  cancellingEndOfMissionKey = '',
  onScenarioChanged,
  onOpenWorksheet,
  onStartAdjustment,
  metRecords = [],
  firingSheets = [],
  onConductSafetyArea = null,
  onFiringSheetsChanged,
  onEntityActivatorChange,
  hiddenChartEntityIds = new Set(),
  chartVisibilityBusyKey = '',
  onSetChartEntityHidden,
  onEditObserver,
  observerCoordinateBusyId = '',
  onClearObserverCoordinate,
  fdoWorkspaces = {},
  fdoWorkspacesLoading = false,
  onPublishFdoWorkspace,
}) {
  const { updateSafetyConfig, socket, connectionState } = useScenario();
  const { registerDualSurface } = useCffAlertSurface();
  const alertRegistrationId = useId();
  const leftAlertSurfaceRef = useRef(null);
  const rightAlertSurfaceRef = useRef(null);
  const scope = dualSelectionScope(scenario, user);
  const dualFireStations = useMemo(
    () => dualFireStationScope(scenario, user),
    [scenario, user]
  );
  const selectionStorageKey = scope.endsWith(':ready') ? dualSelectionKey(scenario?.id, user?.id) : null;
  const [contexts, setContexts] = useState(() => restoreDualContexts(scenario, user));
  const [focusedSide, setFocusedSide] = useState(() => restoreDualFocusedSide(scenario, user));
  const [showConductSafetyArea, setShowConductSafetyArea] = useState(false);
  const [conductSafetyCorners, setConductSafetyCorners] = useState([]);
  const [conductSafetyDiagram, setConductSafetyDiagram] = useState(null);
  const [dualObserverOrder, setDualObserverOrder] = useState([]);
  const [dualObserverOrderSaving, setDualObserverOrderSaving] = useState(false);
  const [massFireSideStates, setMassFireSideStates] = useState({ left: null, right: null });
  const [massFireEvidenceAttention, setMassFireEvidenceAttention] = useState({ left: false, right: false });
  const massFireSideSignatureRef = useRef({ left: '', right: '' });
  const [showMassFireOrder, setShowMassFireOrder] = useState(false);
  const [massFireCancelling, setMassFireCancelling] = useState(false);
  const [massFireCancelConfirmation, setMassFireCancelConfirmation] = useState(null);
  const [massFireCancelError, setMassFireCancelError] = useState('');
  const [massFireFireStatus, setMassFireFireStatus] = useState(null);
  const [massFireStatusLoading, setMassFireStatusLoading] = useState(false);
  const [massFireFiring, setMassFireFiring] = useState(false);
  const [massFireConfirmation, setMassFireConfirmation] = useState(null);
  const [massFireConfirmationError, setMassFireConfirmationError] = useState('');
  const [dualFpActivationBusy, setDualFpActivationBusy] = useState({ left: '', right: '' });
  const [dualSpecialEnabled, setDualSpecialEnabled] = useState(false);
  const [dualSpecialMode, setDualSpecialMode] = useState('converge');
  const [dualSpecialInputs, setDualSpecialInputs] = useState({ targetAttitude: '', targetLength: 400, lethalRadius: 30 });
  const [dualSpecialWorkflows, setDualSpecialWorkflows] = useState({ left: null, right: null });
  const [dualSpecialCurrentPair, setDualSpecialCurrentPair] = useState(null);
  const [dualSpecialAppliedPair, setDualSpecialAppliedPair] = useState(null);
  const [dualSpecialComputing, setDualSpecialComputing] = useState(false);
  const [dualSpecialApplying, setDualSpecialApplying] = useState(false);
  const [dualSpecialRailMode, setDualSpecialRailMode] = useState('aol');
  const [dualSpecialActiveRailSide, setDualSpecialActiveRailSide] = useState('LEFT');
  const [dualCenterView, setDualCenterView] = useState('chart');
  const [showDualSpecialResult, setShowDualSpecialResult] = useState(false);
  const dualSpecialRefs = useRef({ left: null, right: null });
  const dualSpecialFiringSignatureRef = useRef('');
  const dualSpecialManualModeRef = useRef(false);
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
  const dualSortedObservers = useMemo(
    () => sortHubObservers(scenario?.observers || []),
    [scenario?.observers],
  );
  const dualSortedObserverIds = useMemo(
    () => dualSortedObservers.map((observer) => observer.id),
    [dualSortedObservers],
  );
  const dualOrderedObservers = useMemo(
    () => applyHubObserverOrder(dualSortedObservers, dualObserverOrder),
    [dualObserverOrder, dualSortedObservers],
  );
  const setSideContext = useCallback((side, changes) => {
    setContexts((current) => ({
      ...current,
      [side]: { ...current[side], ...changes },
    }));
  }, []);
  const setLeftContext = useCallback((changes) => setSideContext('left', changes), [setSideContext]);
  const setRightContext = useCallback((changes) => setSideContext('right', changes), [setSideContext]);

  const sideMirrorMeta = useMemo(() => Object.fromEntries(['left', 'right'].map((side) => {
    const context = contexts[side] || DUAL_BLANK_CONTEXT;
    const station = dualFireStations.find((item) => String(item.id) === String(context.fireStationId || '')) || null;
    const ownerUserIds = getFireStationOwnerIds(station);
    const ownerUserId = ownerUserIds.includes(String(context.ownerUserId || '')) ? String(context.ownerUserId) : '';
    const workspace = ownerUserId ? fdoWorkspaces[String(ownerUserId)] || null : null;
    const ownerOnline = Boolean(ownerUserId && onlineUsers.some((item) => String(item.id || '') === ownerUserId));
    let status = { label: 'CONTROL', tone: 'idle', title: 'DUAL local control' };
    if (context.workspaceMode === 'mirror') {
      if (!ownerUserId) status = { label: 'SELECT OWNER', tone: 'warning', title: 'เลือก Owner ก่อนใช้ MIRROR' };
      else if (!workspace && fdoWorkspacesLoading) status = { label: 'LOADING', tone: 'idle', title: 'กำลังโหลด Workspace' };
      else if (!workspace) status = { label: 'NO WORKSPACE', tone: 'warning', title: 'User ยังไม่มี Workspace ใน Scenario นี้' };
      else if (ownerOnline) status = { label: `LIVE · ${workspace.sourceMode}`, tone: 'live', title: `Revision ${workspace.revision}` };
      else status = { label: `OFFLINE · ${workspaceAgeLabel(workspace.updatedAt)}`, tone: 'offline', title: `อัปเดตล่าสุด ${new Date(workspace.updatedAt).toLocaleString('th-TH')}` };
    }
    return [side, { station, ownerUserId, workspace, ownerOnline, status }];
  })), [contexts, dualFireStations, fdoWorkspaces, fdoWorkspacesLoading, onlineUsers]);

  useEffect(() => {
    setContexts((current) => {
      let changed = false;
      const next = { ...current };
      ['left', 'right'].forEach((side) => {
        const context = current[side] || DUAL_BLANK_CONTEXT;
        if (context.workspaceMode !== 'mirror') return;
        const station = dualFireStations.find((item) => String(item.id) === String(context.fireStationId || '')) || null;
        const ownerUserIds = getFireStationOwnerIds(station);
        const ownerUserId = ownerUserIds.includes(String(context.ownerUserId || '')) ? String(context.ownerUserId) : '';
        if (!ownerUserId) {
          next[side] = { ...context, ownerUserId: ownerUserIds.length === 1 ? ownerUserIds[0] : '', workspaceMode: 'control' };
          changed = true;
          return;
        }
        const workspace = fdoWorkspaces[String(ownerUserId)] || null;
        const mirroredCandidate = workspace
          ? resolveMirroredWorkspaceContext(workspace, scenario, missions)
          : { unitId: '', firingPointId: '', missionId: '', targetPositionId: '', listMode: 'cff' };
        const scopedUnits = firingUnitsForStationScope(scenario, station?.id || '');
        const mirrored = !mirroredCandidate.unitId || includesFiringUnit(scopedUnits, mirroredCandidate.unitId)
          ? mirroredCandidate
          : { unitId: '', firingPointId: '', missionId: '', targetPositionId: '', listMode: mirroredCandidate.listMode || 'cff' };
        if (Object.entries(mirrored).some(([key, value]) => String(context[key] || '') !== String(value || ''))) {
          next[side] = { ...context, ...mirrored, primaryCharge: '' };
          changed = true;
        }
      });
      return changed ? next : current;
    });
  }, [dualFireStations, fdoWorkspaces, missions, scenario]);

  const changeSideFireStation = useCallback((side, fireStationId) => {
    const station = dualFireStations.find((item) => String(item.id) === String(fireStationId || '')) || null;
    const ownerUserIds = getFireStationOwnerIds(station);
    const ownerUserId = ownerUserIds.length === 1 ? ownerUserIds[0] : '';
    const mirrorAvailable = Boolean(ownerUserId);
    setSideContext(side, {
      fireStationId: station?.id || '',
      ownerUserId,
      workspaceMode: mirrorAvailable ? 'mirror' : 'control',
      unitId: '',
      firingPointId: '',
      missionId: '',
      targetPositionId: '',
      primaryCharge: '',
    });
  }, [dualFireStations, setSideContext]);

  const changeSideOwner = useCallback((side, nextOwnerUserId) => {
    const context = contexts[side] || DUAL_BLANK_CONTEXT;
    const station = dualFireStations.find((item) => String(item.id) === String(context.fireStationId || '')) || null;
    const ownerUserId = getFireStationOwnerIds(station).includes(String(nextOwnerUserId || ''))
      ? String(nextOwnerUserId)
      : '';
    setSideContext(side, {
      ownerUserId,
      workspaceMode: ownerUserId ? 'mirror' : 'control',
      ...(ownerUserId ? { unitId: '', firingPointId: '', missionId: '', targetPositionId: '', primaryCharge: '' } : {}),
    });
  }, [contexts, dualFireStations, setSideContext]);

  const changeSideWorkspaceMode = useCallback((side, mode) => {
    const meta = sideMirrorMeta[side];
    const nextMode = mode === 'mirror' && meta?.ownerUserId ? 'mirror' : 'control';
    setSideContext(side, { workspaceMode: nextMode });
  }, [setSideContext, sideMirrorMeta]);
  const changeLeftFireStation = useCallback(
    (fireStationId) => changeSideFireStation('left', fireStationId),
    [changeSideFireStation],
  );
  const changeRightFireStation = useCallback(
    (fireStationId) => changeSideFireStation('right', fireStationId),
    [changeSideFireStation],
  );
  const changeLeftOwner = useCallback(
    (ownerUserId) => changeSideOwner('left', ownerUserId),
    [changeSideOwner],
  );
  const changeRightOwner = useCallback(
    (ownerUserId) => changeSideOwner('right', ownerUserId),
    [changeSideOwner],
  );
  const changeLeftWorkspaceMode = useCallback(
    (mode) => changeSideWorkspaceMode('left', mode),
    [changeSideWorkspaceMode],
  );
  const changeRightWorkspaceMode = useCallback(
    (mode) => changeSideWorkspaceMode('right', mode),
    [changeSideWorkspaceMode],
  );

  useEffect(() => {
    if (user?.role !== 'FDO') return;
    const context = contexts[focusedSide];
    if (!context || context.workspaceMode === 'mirror') return;
    onPublishFdoWorkspace?.({
      sourceMode: 'DUAL',
      sourceSide: focusedSide,
      state: {
        unitId: context.unitId || null,
        firingPointId: context.firingPointId || null,
        missionId: context.missionId || null,
        targetPositionId: context.targetPositionId || null,
        listMode: context.listMode || 'cff',
      },
    });
  }, [contexts, focusedSide, onPublishFdoWorkspace, user?.role]);

  useEffect(() => {
    setDualObserverOrder(dualSortedObserverIds);
  }, [scenario?.id, dualSortedObserverIds]);

  const persistDualObserverOrder = useCallback(async (nextOrder) => {
    if (!scenario?.id || dualObserverOrderSaving) return;
    setDualObserverOrderSaving(true);
    try {
      await api.put(`/scenarios/${scenario.id}/observers/order`, { observerIds: nextOrder });
      await onScenarioChanged?.();
    } catch (error) {
      toast.error(error?.response?.data?.error || 'บันทึกลำดับ Observer Post ไม่สำเร็จ');
      await onScenarioChanged?.();
    } finally {
      setDualObserverOrderSaving(false);
    }
  }, [dualObserverOrderSaving, onScenarioChanged, scenario?.id]);

  const dualAlertRouteData = useMemo(() => ({
    scenarioId: scenario?.id || '',
    focusedSide,
    contexts: {
      left: contexts.left,
      right: contexts.right,
    },
    setups: scenario?.missionFiringPointSetups || [],
  }), [contexts.left, contexts.right, focusedSide, scenario?.id, scenario?.missionFiringPointSetups]);

  useEffect(() => registerDualSurface({
    registrationId: alertRegistrationId,
    targets: { left: leftAlertSurfaceRef, right: rightAlertSurfaceRef },
    routeData: dualAlertRouteData,
  }), [alertRegistrationId, dualAlertRouteData, registerDualSurface]);
  const activateEntityContext = useCallback(async (request) => {
    const destination = String(request?.destination || '');
    const side = destination === 'dual-left' ? 'left' : destination === 'dual-right' ? 'right' : '';
    if (!side) throw new Error('ไม่พบ DUAL panel ปลายทาง');
    resolveEntityActivationContext({
      scenario,
      missions,
      scenarioSetups: scenario?.missionFiringPointSetups || [],
      request,
    });
    const sideContext = contexts[side] || DUAL_BLANK_CONTEXT;
    const station = dualFireStations.find((item) => String(item.id) === String(sideContext.fireStationId || '')) || null;
    const scopedUnits = station ? firingUnitsForStationScope(scenario, station.id) : [];
    if (!station || !includesFiringUnit(scopedUnits, request?.firingUnitId)) {
      throw new Error('หน่วยยิงไม่อยู่ในกิ่ง FDC ที่ผู้ใช้รับผิดชอบ');
    }
    setContexts((current) => {
      const next = applyDualEntityActivation(current, destination, request);
      return { ...next, [side]: { ...next[side], workspaceMode: 'control' } };
    });
    setFocusedSide(side);
    return { destination };
  }, [contexts, dualFireStations, missions, scenario]);

  useEffect(() => {
    onEntityActivatorChange?.(activateEntityContext);
    return () => onEntityActivatorChange?.(null);
  }, [activateEntityContext, onEntityActivatorChange]);

  useEffect(() => {
    setContexts(restoreDualContexts(scenario, user));
    setFocusedSide(restoreDualFocusedSide(scenario, user));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope]);

  useEffect(() => {
    if (!scope.endsWith(':ready')) return;
    setContexts((current) => {
      if (current.scope !== scope) return current;
      const valid = validateDualWorkspaceSelections(current, scenario, user);
      if (String(current.left.unitId) === String(valid.left.unitId)
        && String(current.left.fireStationId) === String(valid.left.fireStationId)
        && String(current.left.ownerUserId) === String(valid.left.ownerUserId)
        && String(current.left.firingPointId) === String(valid.left.firingPointId)
        && String(current.left.missionId) === String(valid.left.missionId)
        && String(current.left.targetPositionId) === String(valid.left.targetPositionId)
        && String(current.left.primaryCharge) === String(valid.left.primaryCharge)
        && String(current.left.workspaceMode) === String(valid.left.workspaceMode)
        && String(current.right.unitId) === String(valid.right.unitId)
        && String(current.right.fireStationId) === String(valid.right.fireStationId)
        && String(current.right.ownerUserId) === String(valid.right.ownerUserId)
        && String(current.right.firingPointId) === String(valid.right.firingPointId)
        && String(current.right.missionId) === String(valid.right.missionId)
        && String(current.right.targetPositionId) === String(valid.right.targetPositionId)
        && String(current.right.primaryCharge) === String(valid.right.primaryCharge)
        && String(current.right.workspaceMode) === String(valid.right.workspaceMode)) return current;
      return {
        ...current,
        left: { ...current.left, ...valid.left },
        right: { ...current.right, ...valid.right },
      };
    });
  }, [scenario?.fdcHierarchyEdges, scenario?.firingUnits, scenario?.fireStations, scenario?.firingPoints, scope, user]);

  useEffect(() => {
    const missionIds = new Set((missions || []).map((mission) => String(mission.id)));
    const targetPositionIds = new Set((scenario?.positions || [])
      .filter((position) => ['TARGET', 'TGT'].includes(String(position?.type || '').toUpperCase()))
      .map((position) => String(position.id)));
    setContexts((current) => {
      let changed = false;
      const next = { ...current };
      ['left', 'right'].forEach((side) => {
        const context = current[side] || DUAL_BLANK_CONTEXT;
        const staleMission = Boolean(context.missionId) && !missionIds.has(String(context.missionId));
        const staleTarget = Boolean(context.targetPositionId) && !targetPositionIds.has(String(context.targetPositionId));
        if (!staleMission && !staleTarget) return;
        changed = true;
        next[side] = {
          ...context,
          ...(staleMission ? { missionId: '' } : {}),
          ...(staleTarget ? { targetPositionId: '' } : {}),
        };
      });
      return changed ? next : current;
    });
  }, [missions, scenario?.positions]);

  useEffect(() => {
    if (!selectionStorageKey || contexts.scope !== scope) return;
    try {
      window.localStorage.setItem(
        selectionStorageKey,
        JSON.stringify(buildDualWorkspaceSnapshot(contexts, focusedSide)),
      );
    } catch {
      // DUAL remains usable when storage is unavailable.
    }
  }, [selectionStorageKey, contexts, focusedSide, scope]);

  const selectDualFiringPoint = useCallback((side, point) => {
    if (!point?.id) return;
    setContexts((current) => {
      if (current[side].workspaceMode === 'mirror') return current;
      if (!current[side].unitId) {
        toast.error('Select a firing unit before previewing a firing point');
        return current;
      }
      if (String(current[side].firingPointId || '') === String(point.id)) return current;
      return {
        ...current,
        [side]: { ...current[side], firingPointId: point.id },
      };
    });
  }, []);

  const activateDualFiringPoint = useCallback(async (side, point) => {
    if (!point?.id || !['left', 'right'].includes(side)) return;
    const sideContext = contexts[side] || DUAL_BLANK_CONTEXT;
    if (sideContext.workspaceMode === 'mirror') {
      toast.error('MIRROR เป็นโหมดดูอย่างเดียว');
      return;
    }
    if (!sideContext.unitId) {
      toast.error('Select a firing unit before activating a firing point');
      return;
    }
    if (dualFpActivationBusy[side]) return;
    setDualFpActivationBusy((current) => ({ ...current, [side]: String(point.id) }));
    try {
      const result = await activateFiringPointWithSafety({
        scenario,
        point,
        firingUnitId: sideContext.unitId,
        updateSafetyConfig,
        primaryCharge: sideContext.primaryCharge || '',
        primaryRangeKContext: null,
      });
      setSideContext(side, { firingPointId: point.id, missionId: '', targetPositionId: '' });
      if (result?.safetyExecuteError) {
        toast.error(result.safetyExecuteError?.response?.data?.error || result.safetyExecuteError?.message || 'Safety execute ไม่สำเร็จ');
      } else {
        toast.success(`${side.toUpperCase()} · ACTIVE FP ${point.name || point.callSign || point.id}`);
      }
      await onScenarioChanged?.();
    } catch (error) {
      toast.error(error?.response?.data?.error || error?.message || 'Activate Firing Point ไม่สำเร็จ');
    } finally {
      setDualFpActivationBusy((current) => ({ ...current, [side]: '' }));
    }
  }, [contexts, dualFpActivationBusy, onScenarioChanged, scenario, setSideContext, updateSafetyConfig]);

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
    if (contexts[focusedSide]?.workspaceMode === 'mirror') return;
    if (String(entity.type || '').toUpperCase() === 'FP' || String(entity.id || '').startsWith('fp:')) {
      const pointId = String(entity.id || '').replace(/^fp:/, '');
      const point = (scenario?.firingPoints || []).find((item) => String(item.id) === pointId);
      if (!point) return;
      selectDualFiringPoint(focusedSide, point);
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
    if (focusedContext.workspaceMode === 'mirror') return;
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
    if (focusedContext.workspaceMode === 'mirror') return;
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

  const handleMassFireStateChange = useCallback((side, nextState, signature = '') => {
    if (massFireSideSignatureRef.current[side] === signature) return;
    massFireSideSignatureRef.current = {
      ...massFireSideSignatureRef.current,
      [side]: signature,
    };
    setMassFireSideStates((current) => ({ ...current, [side]: nextState }));
  }, []);
  const handleEvidenceAttentionChange = useCallback((side, required) => {
    setMassFireEvidenceAttention((current) => (
      current[side] === Boolean(required)
        ? current
        : { ...current, [side]: Boolean(required) }
    ));
  }, []);
  const massFireMembers = useMemo(() => {
    const left = massFireSideStates.left;
    const right = massFireSideStates.right;
    if (!left || !right) return [];
    return [
      { ...left, side: 'LEFT' },
      { ...right, side: 'RIGHT' },
    ];
  }, [massFireSideStates.left, massFireSideStates.right]);
  const dualIssuedSpecialSnapshots = useMemo(() => massFireMembers.map((member) => ({
    side: String(member.side || '').toUpperCase(),
    snapshot: member.pairFireOrder?.computationSnapshot?.specialCorrectionFireData
      || member.pairFireOrder?.specialCorrectionFireData
      || null,
  })).filter((item) => item.snapshot?.rows?.length), [massFireMembers]);
  const dualIssuedSpecialViewAvailable = Boolean(
    dualIssuedSpecialSnapshots.length === 2
    && dualIssuedSpecialSnapshots.every((item) => item.side === 'LEFT' || item.side === 'RIGHT')
    && (
      !dualIssuedSpecialSnapshots[0].snapshot?.dualPairId
      || !dualIssuedSpecialSnapshots[1].snapshot?.dualPairId
      || String(dualIssuedSpecialSnapshots[0].snapshot.dualPairId)
        === String(dualIssuedSpecialSnapshots[1].snapshot.dualPairId)
    )
  );
  const dualSpecialReadiness = useMemo(() => getDualSpecialReadiness({
    members: massFireMembers,
    contexts,
    enabled: dualSpecialEnabled,
  }), [contexts, dualSpecialEnabled, massFireMembers]);
  const dualSpecialOrderedMembers = useMemo(() => resolveDualSpecialFormationOrder(
    massFireMembers,
    massFireMembers[0]?.mission || null,
  ), [massFireMembers]);
  const dualSpecialAimpoints = useMemo(() => (
    dualSpecialMode === 'linear'
      ? buildDualLinearAimpoints({
        orderedMembers: dualSpecialOrderedMembers,
        mission: massFireMembers[0]?.mission || null,
        targetAttitude: dualSpecialInputs.targetAttitude,
        targetLength: dualSpecialInputs.targetLength,
        lethalRadius: dualSpecialInputs.lethalRadius,
      })
      : {}
  ), [dualSpecialInputs, dualSpecialMode, dualSpecialOrderedMembers, massFireMembers]);
  const dualSpecialPairSummary = useCallback((pair, side) => {
    const member = pair?.members?.find((item) => String(item.workspaceSide || '').toUpperCase() === side.toUpperCase());
    return member?.batch ? buildSpecialCorrectionSummaryFromDedicatedBatch(member.batch) : null;
  }, []);
  const dualSpecialSummaries = useMemo(() => ({
    left: dualSpecialPairSummary(dualSpecialCurrentPair, 'LEFT')
      || dualSpecialWorkflows.left?.matchingSummary
      || dualSpecialWorkflows.left?.latestSummary
      || null,
    right: dualSpecialPairSummary(dualSpecialCurrentPair, 'RIGHT')
      || dualSpecialWorkflows.right?.matchingSummary
      || dualSpecialWorkflows.right?.latestSummary
      || null,
  }), [dualSpecialCurrentPair, dualSpecialPairSummary, dualSpecialWorkflows]);
  const dualSpecialAppliedSummaries = useMemo(() => ({
    left: dualSpecialPairSummary(dualSpecialAppliedPair, 'LEFT') || null,
    right: dualSpecialPairSummary(dualSpecialAppliedPair, 'RIGHT') || null,
  }), [dualSpecialAppliedPair, dualSpecialPairSummary]);
  const dualSpecialViewAvailable = Boolean(
    dualSpecialEnabled
    || dualSpecialAppliedPair?.pairId
    || dualIssuedSpecialViewAvailable
  );
  useEffect(() => {
    if (dualCenterView === 'm17' && !dualSpecialViewAvailable) setDualCenterView('chart');
  }, [dualCenterView, dualSpecialViewAvailable]);
  useEffect(() => {
    if (!dualIssuedSpecialViewAvailable || dualSpecialEnabled) return;
    const snapshot = dualIssuedSpecialSnapshots[0]?.snapshot || null;
    const nextMode = snapshot?.specialMode === 'linear'
      ? 'linear'
      : snapshot?.specialMode === 'specialSheaf'
        ? 'specialSheaf'
        : 'converge';
    const savedInputs = snapshot?.linearInputs || snapshot?.specialSheafInputs || null;
    setDualSpecialMode(nextMode);
    if (savedInputs) setDualSpecialInputs((current) => ({ ...current, ...savedInputs }));
  }, [dualIssuedSpecialSnapshots, dualIssuedSpecialViewAvailable, dualSpecialEnabled]);
  const dualSpecialContextSignature = useMemo(() => [
    massFireMembers[0]?.mission?.id || '',
    ...massFireMembers.flatMap((member) => [member.unit?.id || '', member.firingPoint?.id || '']),
  ].join('|'), [massFireMembers]);
  const dualSpecialLeftUnitId = String(massFireMembers.find((member) => member.side === 'LEFT')?.unit?.id || '');
  const dualSpecialLeftPointId = String(massFireMembers.find((member) => member.side === 'LEFT')?.firingPoint?.id || '');
  const dualSpecialRightUnitId = String(massFireMembers.find((member) => member.side === 'RIGHT')?.unit?.id || '');
  const dualSpecialRightPointId = String(massFireMembers.find((member) => member.side === 'RIGHT')?.firingPoint?.id || '');
  const dualSpecialFiringSignature = useMemo(() => JSON.stringify(massFireMembers.map((member) => {
    const controls = member.computationSnapshot?.controls || {};
    return [
      member.side,
      controls.selectedTableKey || '',
      controls.charge || member.primaryCharge || '',
      controls.curve ?? controls.selectedCurve ?? '',
      controls.shell || controls.selectedShell || '',
      controls.fuze || controls.selectedFuze || '',
      controls.weaponType || controls.selectedWeaponType || '',
    ];
  })), [massFireMembers]);
  const loadDualSpecialPair = useCallback(async () => {
    if (!dualSpecialReadiness.ready || !dualSpecialReadiness.missionId
      || !dualSpecialLeftUnitId || !dualSpecialLeftPointId || !dualSpecialRightUnitId || !dualSpecialRightPointId) {
      setDualSpecialCurrentPair(null);
      setDualSpecialAppliedPair(null);
      return null;
    }
    try {
      const { data } = await api.get(`/missions/${dualSpecialReadiness.missionId}/special-corrections/dual-pairs`, {
        params: {
          leftFiringUnitId: dualSpecialLeftUnitId,
          leftFiringPointId: dualSpecialLeftPointId,
          rightFiringUnitId: dualSpecialRightUnitId,
          rightFiringPointId: dualSpecialRightPointId,
        },
      });
      // Only restore an already-applied atomic pair. An unapplied saved pair must
      // be recomputed in the live Unit + FP + CFF firing-condition context.
      const candidate = data?.applied || null;
      setDualSpecialCurrentPair(candidate);
      setDualSpecialAppliedPair(data?.applied || null);
      if (candidate && !dualSpecialManualModeRef.current) {
        setDualSpecialMode(candidate.specialMode === 'linear' ? 'linear' : candidate.specialMode === 'specialSheaf' ? 'specialSheaf' : 'converge');
        const savedInputs = candidate.members?.[0]?.batch?.linearInputs
          || candidate.members?.[0]?.batch?.specialSheafInputs
          || null;
        if (savedInputs) setDualSpecialInputs((current) => ({ ...current, ...savedInputs }));
      }
      return data;
    } catch (error) {
      setDualSpecialCurrentPair(null);
      setDualSpecialAppliedPair(null);
      toast.error(error.response?.data?.error || 'โหลด DUAL Special Correction ไม่สำเร็จ');
      return null;
    }
  }, [
    dualSpecialLeftPointId,
    dualSpecialLeftUnitId,
    dualSpecialReadiness.missionId,
    dualSpecialReadiness.ready,
    dualSpecialRightPointId,
    dualSpecialRightUnitId,
  ]);

  useEffect(() => {
    dualSpecialManualModeRef.current = false;
    setDualSpecialCurrentPair(null);
    setDualSpecialAppliedPair(null);
    setShowDualSpecialResult(false);
    if (!dualSpecialReadiness.ready) {
      setDualSpecialEnabled(false);
      return;
    }
    loadDualSpecialPair();
  }, [dualSpecialContextSignature, dualSpecialReadiness.ready, loadDualSpecialPair]);

  useEffect(() => {
    if (dualSpecialFiringSignatureRef.current
      && dualSpecialFiringSignatureRef.current !== dualSpecialFiringSignature) {
      setDualSpecialCurrentPair(null);
      setShowDualSpecialResult(false);
    }
    dualSpecialFiringSignatureRef.current = dualSpecialFiringSignature;
  }, [dualSpecialFiringSignature]);

  const invalidateDualSpecialPair = useCallback(() => {
    setDualSpecialCurrentPair(null);
    setShowDualSpecialResult(false);
  }, []);
  const setDualSpecialSharedMode = useCallback((mode) => {
    dualSpecialManualModeRef.current = true;
    setDualSpecialMode(mode === 'linear' ? 'linear' : mode === 'specialSheaf' ? 'specialSheaf' : 'converge');
    invalidateDualSpecialPair();
  }, [invalidateDualSpecialPair]);
  const setDualSpecialSharedInput = useCallback((field, value) => {
    if (!['targetAttitude', 'targetLength', 'lethalRadius'].includes(field)) return;
    setDualSpecialInputs((current) => ({ ...current, [field]: value }));
    invalidateDualSpecialPair();
  }, [invalidateDualSpecialPair]);
  const toggleDualSpecial = useCallback((nextValue) => {
    const next = typeof nextValue === 'function' ? nextValue(dualSpecialEnabled) : Boolean(nextValue);
    if (next && !dualSpecialReadiness.ready) {
      toast.error(dualSpecialReadiness.reason || 'DUAL Special Correction ยังไม่พร้อม');
      return;
    }
    setDualSpecialEnabled(next);
    setDualCenterView(next ? 'm17' : 'chart');
    if (!next) setShowDualSpecialResult(false);
  }, [dualSpecialEnabled, dualSpecialReadiness]);

  const handleDualSpecialBurstChange = useCallback((identity, burst) => {
    const [side, gun] = String(identity || '').split(':');
    const key = side.toLowerCase();
    if (!['left', 'right'].includes(key) || !gun) return;
    const plottingWorkflow = dualSpecialWorkflows[String(dualSpecialActiveRailSide || 'LEFT').toLowerCase()];
    const plottingIndexMils = dualSpecialRailMode === 'gtl'
      ? plottingWorkflow?.m17Projection?.chartDirection
      : plottingWorkflow?.m17Projection?.azimuthOfLay;
    const unitGtl = dualSpecialWorkflows[key]?.m17Projection?.chartDirection;
    const localBurst = convertFrameOffset(burst, plottingIndexMils, unitGtl);
    invalidateDualSpecialPair();
    dualSpecialRefs.current[key]?.setSpecialSheafBurst?.(Number(gun), localBurst);
  }, [dualSpecialActiveRailSide, dualSpecialRailMode, dualSpecialWorkflows, invalidateDualSpecialPair]);
  const handleDualSpecialCompute = useCallback(async () => {
    if (!dualSpecialReadiness.ready || dualSpecialComputing) return;
    const left = massFireMembers.find((member) => member.side === 'LEFT');
    const right = massFireMembers.find((member) => member.side === 'RIGHT');
    const leftPlot = dualSpecialOrderedMembers.find((member) => member.side === 'LEFT');
    const rightPlot = dualSpecialOrderedMembers.find((member) => member.side === 'RIGHT');
    setDualSpecialComputing(true);
    try {
      const [leftPrepared, rightPrepared] = await Promise.all([
        dualSpecialRefs.current.left?.prepareBatch?.(),
        dualSpecialRefs.current.right?.prepareBatch?.(),
      ]);
      if (!leftPrepared || !rightPrepared) throw new Error('Special Correction ของสอง Unit ยังไม่พร้อม');
      const requestId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `dual-${Date.now()}`;
      const { data } = await api.post(`/missions/${dualSpecialReadiness.missionId}/special-corrections/dual-pairs`, {
        requestId,
        shared: {
          specialMode: dualSpecialMode,
          linearInputs: dualSpecialMode === 'linear' ? dualSpecialInputs : null,
          specialSheafInputs: dualSpecialMode === 'specialSheaf' ? dualSpecialInputs : null,
          geometryKey: JSON.stringify(dualSpecialOrderedMembers.map((member) => [member.plotSide, member.unit?.id, member.firingPoint?.id])),
        },
        members: [
          { workspaceSide: 'LEFT', plotSide: leftPlot?.plotSide || 'LEFT', firingUnitId: left?.unit?.id, firingPointId: left?.firingPoint?.id, ...leftPrepared },
          { workspaceSide: 'RIGHT', plotSide: rightPlot?.plotSide || 'RIGHT', firingUnitId: right?.unit?.id, firingPointId: right?.firingPoint?.id, ...rightPrepared },
        ],
      });
      setDualSpecialCurrentPair(data);
      await Promise.all([
        dualSpecialRefs.current.left?.refresh?.(),
        dualSpecialRefs.current.right?.refresh?.(),
      ]);
      setShowDualSpecialResult(true);
      toast.success('คำนวณ Special Correction ครบทุกปืนของทั้งสอง Unit แล้ว');
    } catch (error) {
      toast.error(error.response?.data?.error || error.message || 'คำนวณ DUAL Special Correction ไม่สำเร็จ');
    } finally {
      setDualSpecialComputing(false);
    }
  }, [dualSpecialComputing, dualSpecialInputs, dualSpecialMode, dualSpecialOrderedMembers, dualSpecialReadiness, massFireMembers]);
  const handleDualSpecialApply = useCallback(async () => {
    if (!dualSpecialCurrentPair?.pairId || dualSpecialApplying) return;
    setDualSpecialApplying(true);
    try {
      const { data } = await api.put(`/missions/${dualSpecialReadiness.missionId}/special-corrections/dual-pairs/${dualSpecialCurrentPair.pairId}/apply`);
      setDualSpecialAppliedPair(data);
      await Promise.all([
        dualSpecialRefs.current.left?.refresh?.(),
        dualSpecialRefs.current.right?.refresh?.(),
        onScenarioChanged?.(),
      ]);
      toast.success('Apply Special Correction ให้ทั้งสอง Unit แล้ว');
    } catch (error) {
      toast.error(error.response?.data?.error || 'Apply DUAL Special Correction ไม่สำเร็จ');
    } finally {
      setDualSpecialApplying(false);
    }
  }, [dualSpecialApplying, dualSpecialCurrentPair, dualSpecialReadiness.missionId, onScenarioChanged]);
  const dualSpecialAppliedReady = Boolean(
    dualSpecialEnabled
    && dualSpecialCurrentPair?.pairId
    && dualSpecialAppliedPair?.pairId
    && String(dualSpecialCurrentPair.pairId) === String(dualSpecialAppliedPair.pairId)
    && dualSpecialAppliedSummaries.left?.rows?.length
    && dualSpecialAppliedSummaries.right?.rows?.length
  );
  const massFireOrderMembers = useMemo(() => massFireMembers.map((member) => {
    if (!dualSpecialEnabled) return member;
    const key = String(member.side || '').toLowerCase();
    const summary = dualSpecialAppliedSummaries[key];
    const specialCorrectionFireData = buildSpecialCorrectionFireDataSnapshot({
      summary,
      appliedCorrection: {
        batchId: summary?.batchId || '',
        specialMode: summary?.mode || dualSpecialMode,
      },
      activeMission: member.mission,
      firingUnit: member.unit,
      computationSnapshot: member.computationSnapshot,
    });
    if (!specialCorrectionFireData) return member;
    specialCorrectionFireData.dualPairId = dualSpecialAppliedPair?.pairId || '';
    return {
      ...member,
      computationSnapshot: {
        ...(member.computationSnapshot || {}),
        specialCorrectionFireData,
        controls: {
          ...(member.computationSnapshot?.controls || {}),
          specialCorrectionEnabled: true,
          specialCorrectionBatchId: specialCorrectionFireData.batchId,
          specialCorrectionPairId: dualSpecialAppliedPair?.pairId || '',
        },
      },
    };
  }), [dualSpecialAppliedPair?.pairId, dualSpecialAppliedSummaries, dualSpecialEnabled, dualSpecialMode, massFireMembers]);
  const massFireHigherStation = useMemo(() => {
    if (massFireMembers.length !== 2) return null;
    const unitStationIds = massFireMembers.map((member) => String(member.unit?.fireStationId || '')).filter(Boolean);
    if (unitStationIds.length !== 2) return null;
    const stations = scenario?.fireStations || [];
    const edges = scenario?.fdcHierarchyEdges || [];
    const candidates = stations.filter((station) => {
      const descendants = new Set(hierarchyDescendantIds(station.id, edges, false));
      if (!unitStationIds.every((stationId) => descendants.has(stationId))) return false;
      return String(user?.role || '').toUpperCase() === 'ADMIN'
        || getFireStationOwnerIds(station).includes(String(user?.id || ''));
    });
    return candidates.sort((left, right) => (
      hierarchyDescendantIds(left.id, edges, false).length - hierarchyDescendantIds(right.id, edges, false).length
    ))[0] || null;
  }, [massFireMembers, scenario?.fdcHierarchyEdges, scenario?.fireStations, user?.id, user?.role]);
  const massFireIssuedGroup = useMemo(() => {
    if (massFireMembers.length !== 2) return null;
    const leftGroup = massFireMembers[0].pairFireOrder?.massFire?.groupId;
    const rightGroup = massFireMembers[1].pairFireOrder?.massFire?.groupId;
    return leftGroup && leftGroup === rightGroup
      ? massFireMembers[0].pairFireOrder.massFire
      : null;
  }, [massFireMembers]);
  const massFireMissionId = String(massFireMembers[0]?.mission?.id || '');
  const massFireControlStation = useMemo(() => (
    (scenario?.fireStations || []).find((station) => (
      String(station.id) === String(massFireIssuedGroup?.higherFireStationId || '')
    )) || null
  ), [massFireIssuedGroup?.higherFireStationId, scenario?.fireStations]);
  const canControlMassFireGroup = Boolean(
    massFireIssuedGroup
    && (String(user?.role || '').toUpperCase() === 'ADMIN'
      || getFireStationOwnerIds(massFireControlStation).includes(String(user?.id || '')))
  );
  const massFireSummarySheet = useMemo(() => {
    const groupId = massFireIssuedGroup?.groupId;
    if (!groupId) return null;
    return (firingSheets || []).find((sheet) => (
      String(sheet?.fireOrder?.massFire?.groupId || '') === String(groupId)
      && sheet?.fireOrder?.massFire?.role === 'HIGHER'
    )) || null;
  }, [firingSheets, massFireIssuedGroup?.groupId]);
  const massFireTargetMatched = Boolean(
    massFireMembers.length === 2
    && massFireMembers[0].mission?.id
    && String(massFireMembers[0].mission.id) === String(massFireMembers[1].mission?.id || '')
  );
  let massFireDisabledReason = '';
  if (massFireMembers.length !== 2 || !massFireMembers.every((member) => member.unit && member.firingPoint && member.mission)) {
    massFireDisabledReason = 'เลือก Unit, FP และ Target ให้ครบทั้ง LEFT/RIGHT';
  } else if (!massFireTargetMatched) {
    massFireDisabledReason = 'ทั้งสอง Panel ต้องเลือก Target เดียวกัน';
  } else if (massFireMembers.some((member) => member.workspaceMode === 'mirror')) {
    massFireDisabledReason = 'Mass Fire ใช้ได้ใน CONTROL เท่านั้น';
  } else if (new Set(massFireMembers.map((member) => member.unit.id)).size !== 2) {
    massFireDisabledReason = 'เลือก Firing Unit ต่างกัน 2 หน่วย';
  } else if (new Set(massFireMembers.map((member) => member.firingPoint.id)).size !== 2) {
    massFireDisabledReason = 'เลือก Firing Point ต่างกัน 2 แห่ง';
  } else if (!massFireHigherStation) {
    massFireDisabledReason = 'ทั้งสองหน่วยต้องอยู่ใน Lower Level subtree ของ Higher FDC ที่ผู้สั่งควบคุม';
  } else if (!String(massFireHigherStation.massFireUnitName || '').trim()) {
    massFireDisabledReason = 'กรอกนามหน่วยยิงใน Unit Detail ของ Higher FDC';
  } else if (massFireMembers.some((member) => !member.computationSnapshot?.controls?.charge)) {
    massFireDisabledReason = 'คำนวณ CHG ให้ครบทั้งสอง Panel';
  } else if (dualSpecialEnabled && !dualSpecialAppliedReady) {
    massFireDisabledReason = 'Compute และ Apply DUAL Special Correction pair ก่อนออก Mass Fire Order';
  } else if (massFireMembers.some((member) => member.pairHasEom)) {
    massFireDisabledReason = 'ภารกิจฝั่งหนึ่งจบภารกิจแล้ว';
  } else if (!massFireIssuedGroup && massFireMembers.some((member) => member.pairFireOrder)) {
    massFireDisabledReason = 'ลบ Fire Order เดิมของทั้งสองฝั่งก่อน';
  }
  const massFireReady = !massFireDisabledReason && !massFireIssuedGroup;

  const loadMassFireFireStatus = useCallback(async () => {
    const groupId = String(massFireIssuedGroup?.groupId || '');
    if (!scenario?.id || !massFireMissionId || !groupId || !canControlMassFireGroup) {
      setMassFireFireStatus(null);
      setMassFireStatusLoading(false);
      return null;
    }
    setMassFireStatusLoading(true);
    try {
      const { data } = await api.get('/gunline/status/mass-fire', {
        params: { scenarioId: scenario.id, missionId: massFireMissionId, groupId },
      });
      const next = data?.fireAction || null;
      setMassFireFireStatus(next);
      return next;
    } catch (error) {
      setMassFireFireStatus({
        canFire: false,
        reason: error.response?.data?.error || 'โหลดสถานะ Mass Fire ไม่สำเร็จ',
        shotNumber: null,
        members: [],
      });
      return null;
    } finally {
      setMassFireStatusLoading(false);
    }
  }, [canControlMassFireGroup, massFireIssuedGroup?.groupId, massFireMissionId, scenario?.id]);

  useEffect(() => {
    const queue = createRefreshQueue(() => loadMassFireFireStatus(), { batchMs: 80 });
    queue.request({ source: 'initial' }, { immediate: true }).catch(() => {});
    const refresh = (payload = {}) => {
      if (String(payload?.missionId || '') !== massFireMissionId) return;
      queue.request({ source: 'socket', ...payload }).catch(() => {});
    };
    socket?.on('gunline:commands:updated', refresh);
    socket?.on('mission:fire-confirmed', refresh);
    const realtimeOnline = connectionState
      ? connectionState === 'online'
      : Boolean(socket?.connected);
    const timer = !realtimeOnline && massFireIssuedGroup?.groupId && canControlMassFireGroup
      ? window.setInterval(() => queue.request({ source: 'offline-poll' }).catch(() => {}), 5000)
      : null;
    return () => {
      if (timer) window.clearInterval(timer);
      socket?.off('gunline:commands:updated', refresh);
      socket?.off('mission:fire-confirmed', refresh);
      queue.dispose();
    };
  }, [canControlMassFireGroup, connectionState, loadMassFireFireStatus, massFireIssuedGroup?.groupId, massFireMissionId, socket]);

  const fireMassFireGroup = useCallback(async () => {
    const groupId = String(massFireIssuedGroup?.groupId || '');
    const shotNumber = Number(massFireFireStatus?.shotNumber || 0);
    if (!canControlMassFireGroup || !massFireFireStatus?.canFire || !shotNumber || massFireFiring) return;
    const unitLabels = (massFireFireStatus.members || [])
      .filter((member) => member.participating !== false)
      .map((member) => member.callSign || member.unitName || member.side)
      .filter(Boolean)
      .join(' + ');
    const phaseLabel = massFireFireStatus?.phase === 'ADJUST' ? 'ปรับการยิง' : 'ยิงหาผลพร้อมกัน';
    setMassFireConfirmationError('');
    setMassFireConfirmation({ groupId, shotNumber, unitLabels, phaseLabel });
  }, [canControlMassFireGroup, massFireFireStatus, massFireFiring, massFireIssuedGroup?.groupId]);

  const confirmMassFireGroup = useCallback(async () => {
    const groupId = String(massFireConfirmation?.groupId || '');
    const shotNumber = Number(massFireConfirmation?.shotNumber || 0);
    if (!groupId || !shotNumber || massFireFiring) return;
    setMassFireConfirmationError('');
    setMassFireFiring(true);
    try {
      const { data } = await api.post('/gunline/status/mass-fire/fire', {
        scenarioId: scenario.id,
        missionId: massFireMissionId,
        groupId,
        expectedShotNumber: shotNumber,
      });
      toast.success(`MASS FIRE CONFIRMED · SHOT ${data?.shotNumber || shotNumber}`);
      setMassFireConfirmation(null);
      await loadMassFireFireStatus();
    } catch (error) {
      const message = error.response?.data?.error || 'ยืนยัน Mass Fire ไม่สำเร็จ';
      setMassFireConfirmationError(message);
      toast.error(message);
      await loadMassFireFireStatus();
    } finally {
      setMassFireFiring(false);
    }
  }, [loadMassFireFireStatus, massFireConfirmation, massFireFiring, massFireMissionId, scenario?.id]);

  const requestCancelMassFire = useCallback(({ missionId, groupId, unitToFireName, targetLabel = '' }) => {
    if (!missionId || !groupId || massFireCancelling) return false;
    const mission = (missions || []).find((item) => String(item?.id || '') === String(missionId));
    setMassFireCancelError('');
    setMassFireCancelConfirmation({
      missionId,
      groupId,
      unitToFireName,
      targetLabel: targetLabel || mission?.targetNumber || `CFF #${mission?.cffNumber || '—'}`,
    });
    return true;
  }, [massFireCancelling, missions]);

  const confirmCancelMassFire = useCallback(async () => {
    const missionId = String(massFireCancelConfirmation?.missionId || '');
    const groupId = String(massFireCancelConfirmation?.groupId || '');
    if (!missionId || !groupId || massFireCancelling) return false;
    setMassFireCancelError('');
    setMassFireCancelling(true);
    try {
      const { data } = await api.delete(`/missions/${missionId}/mass-fire-orders/${groupId}`);
      const sheetCount = Number(data?.deletedCounts?.firingSheets || data?.deletedFiringSheetIds?.length || 0);
      const recordCount = Number(data?.deletedCounts?.records || data?.deletedRoundIds?.length || 0);
      toast.success(`ลบ Mass Fire Firing Sheet ${sheetCount} แผ่น และ Record of Fire ${recordCount} รายการแล้ว`);
      setMassFireCancelConfirmation(null);
      await Promise.all([onScenarioChanged?.(), onFiringSheetsChanged?.()]);
      return true;
    } catch (error) {
      const message = error.response?.data?.error || 'ลบ Mass Fire Firing Sheet ไม่ได้';
      setMassFireCancelError(message);
      toast.error(message);
      return false;
    } finally {
      setMassFireCancelling(false);
    }
  }, [massFireCancelConfirmation, massFireCancelling, onFiringSheetsChanged, onScenarioChanged]);

  const handleMassFireSuccess = useCallback(async (data) => {
    setShowMassFireOrder(false);
    await Promise.all([onScenarioChanged?.(), onFiringSheetsChanged?.()]);
    const summary = (data?.firingSheets || []).find((sheet) => sheet?.fireOrder?.massFire?.role === 'HIGHER');
    const missionId = String(data?.mission?.id || '');
    const groupId = String(data?.groupId || summary?.fireOrder?.massFire?.groupId || '');
    if (missionId && groupId) {
      onOpenWorksheet?.({
        missionId,
        sheetId: summary?.id || '',
        massFireGroupId: groupId,
        massFireRole: 'HIGHER',
        readOnly: false,
        allowMassFireMemberDispatch: true,
      });
    }
  }, [onFiringSheetsChanged, onOpenWorksheet, onScenarioChanged]);

  const leftMission = (missions || []).find((mission) => String(mission.id) === String(contexts.left.missionId || ''));
  const rightMission = (missions || []).find((mission) => String(mission.id) === String(contexts.right.missionId || ''));
  const dualSelectedMissionIds = useMemo(() => resolveDualSelectedMissionIds(contexts, missions), [
    contexts.left.missionId,
    contexts.right.missionId,
    missions,
  ]);
  const dualHighlightedFiringPointIds = useMemo(
    () => [contexts.left.firingPointId, contexts.right.firingPointId].filter(Boolean),
    [contexts.left.firingPointId, contexts.right.firingPointId],
  );
  const dualCenterViewToggle = (
    <div className="hub-dual-center-view-toggle" role="tablist" aria-label="สลับ Firing Chart และ M17">
      <button
        type="button"
        role="tab"
        aria-selected={dualCenterView === 'chart'}
        className={dualCenterView === 'chart' ? 'is-active' : ''}
        onClick={() => setDualCenterView('chart')}
      >
        FIRING CHART
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={dualCenterView === 'm17'}
        className={dualCenterView === 'm17' ? 'is-active' : ''}
        disabled={!dualSpecialViewAvailable}
        title={dualSpecialViewAvailable ? 'ดูการจัดกลุ่มกระสุนบน M17' : 'เปิดหรือ Apply Special Correction ก่อน'}
        onClick={() => setDualCenterView('m17')}
      >
        M17
      </button>
    </div>
  );
  const chartHeaderActions = (
    <div className="hub-dual-chart-tools">
      <button type="button" className="hub-panel-action hub-conduct-safety-btn" onClick={openConductSafety} disabled={!focusedPoint?.id || focusedContext.workspaceMode === 'mirror'} title="Conduct shared Safety Area">
        <span>Conduct Safety Area</span>
      </button>
    </div>
  );
  const dualSpecialPlottingWorkflow = dualSpecialWorkflows[dualSpecialActiveRailSide.toLowerCase()] || null;
  const dualSpecialPlottingIndexMils = dualSpecialRailMode === 'gtl'
    ? dualSpecialPlottingWorkflow?.m17Projection?.chartDirection
    : dualSpecialPlottingWorkflow?.m17Projection?.azimuthOfLay;

  return (
    <div className="hub-surface hub-dual-surface no-print">
      <HubDualSideWorkspace
        side="left"
        scenario={scenario}
        fireStations={dualFireStations}
        user={user}
        missions={missions}
        metRecords={metRecords}
        firingSheets={firingSheets}
        context={contexts.left}
        onContextChange={setLeftContext}
        onSelectFiringPoint={selectDualFiringPoint}
        onActivateFiringPoint={activateDualFiringPoint}
        firingPointActivationBusyId={dualFpActivationBusy.left}
        onActivateSide={setFocusedSide}
        onNewMission={onNewMission}
        onClearTargets={onClearTargets}
        clearTargetsBusy={clearTargetsBusy}
        onOpenModal={onOpenModal}
        onOpenFireOrderIssue={onOpenFireOrderIssue}
        onOpenRegistrationTransfer={onOpenRegistrationTransfer}
        onDeleteFireOrder={onDeleteFireOrder}
        onCancelEndOfMission={onCancelEndOfMission}
        cancellingEndOfMissionKey={cancellingEndOfMissionKey}
        onScenarioChanged={onScenarioChanged}
        onFiringSheetsChanged={onFiringSheetsChanged}
        onOpenWorksheet={onOpenWorksheet}
        onStartAdjustment={onStartAdjustment}
        socket={socket}
        connectionState={connectionState}
        alertSurfaceRef={leftAlertSurfaceRef}
        observers={dualOrderedObservers}
        sortedObserverIds={dualSortedObserverIds}
        setObserverOrder={setDualObserverOrder}
        persistObserverOrder={persistDualObserverOrder}
        observerReorderDisabled={dualObserverOrderSaving}
        hiddenChartEntityIds={hiddenChartEntityIds}
        chartVisibilityBusyKey={chartVisibilityBusyKey}
        onSetChartEntityHidden={onSetChartEntityHidden}
        onEditObserver={onEditObserver}
        observerCoordinateBusyId={observerCoordinateBusyId}
        onClearObserverCoordinate={onClearObserverCoordinate}
        mirrorReadOnly={contexts.left.workspaceMode === 'mirror'}
        mirrorAvailable={Boolean(sideMirrorMeta.left?.ownerUserId)}
        workspaceStatus={sideMirrorMeta.left?.status}
        selectedStation={sideMirrorMeta.left?.station}
        ownerUserId={contexts.left.ownerUserId}
        onFireStationChange={changeLeftFireStation}
        onOwnerChange={changeLeftOwner}
        onWorkspaceModeChange={changeLeftWorkspaceMode}
        onMassFireStateChange={handleMassFireStateChange}
        onEvidenceAttentionChange={handleEvidenceAttentionChange}
        onCancelMassFire={requestCancelMassFire}
        dualSpecialEnabled={dualSpecialEnabled}
        onDualSpecialToggle={toggleDualSpecial}
        dualSpecialToggleDisabled={!dualSpecialReadiness.ready}
        dualSpecialDisabledReason={dualSpecialReadiness.reason}
        dualSpecialSummary={dualSpecialSummaries.left}
        dualSpecialAppliedSummary={dualSpecialAppliedSummaries.left}
        dualSpecialWorkflow={dualSpecialWorkflows.left}
      />
      {dualCenterView === 'm17' && dualSpecialViewAvailable ? (
        <div className={`hub-dual-special-column ${dualSpecialEnabled ? '' : 'is-issued-view'}`}>
          <DualSpecialCorrectionWorkspace
            members={dualSpecialOrderedMembers}
            workflows={dualSpecialWorkflows}
            specialMode={dualSpecialMode}
            onSpecialModeChange={setDualSpecialSharedMode}
            linearInputs={dualSpecialInputs}
            onLinearInputChange={setDualSpecialSharedInput}
            railMode={dualSpecialRailMode}
            onRailModeChange={setDualSpecialRailMode}
            activeRailSide={dualSpecialActiveRailSide}
            onActiveRailSideChange={setDualSpecialActiveRailSide}
            onBurstChange={handleDualSpecialBurstChange}
            onCompute={handleDualSpecialCompute}
            computing={dualSpecialComputing}
            canCompute={Boolean(dualSpecialReadiness.ready && dualSpecialWorkflows.left?.canCompute && dualSpecialWorkflows.right?.canCompute)}
            disabledReason={dualSpecialReadiness.reason}
            titleContent={dualCenterViewToggle}
            readOnly={!dualSpecialEnabled}
          />
          {dualSpecialEnabled && (
            <footer className={`hub-dual-chart-footer hub-dual-special-mass-footer ${massFireReady ? 'is-ready' : ''}`}>
              <button type="button" className="hub-mass-fire-launch" disabled={!massFireReady} onClick={() => setShowMassFireOrder(true)} title={massFireReady ? 'เปิด Mass Fire Order' : massFireDisabledReason}>
                <GitMerge size={18} aria-hidden="true" />
                <span>ออกคำสั่งยิงพร้อมกัน 2 หน่วย</span>
              </button>
            </footer>
          )}
        </div>
      ) : (
      <HubPanel
        title="FIRING CHART / M17"
        icon={BarChart3}
        className="hub-dual-chart-panel"
        titleContent={dualCenterViewToggle}
        headerActions={chartHeaderActions}
      >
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
              safetyPreviewSelectedMissionIds={dualSelectedMissionIds}
              safetyPreviewHighlightedFiringPointId={dualHighlightedFiringPointIds}
              firingPointColorById={firingPointColorById}
              firingPointUnitLabelById={firingPointUnitLabelById}
              hiddenEntityIds={hiddenChartEntityIds}
              onSelectedPreviewEntityChange={onChartEntityChange}
            />
          ) : <div className="hub-chart-empty">NO CHART DATA</div>}
        </div>
        <footer
          className={`hub-dual-chart-footer ${massFireReady ? 'is-ready' : ''} ${massFireIssuedGroup ? 'is-issued' : ''}`}
          aria-label={massFireIssuedGroup
            ? 'คำสั่งยิงพร้อมกันสองหน่วยออกแล้ว'
            : massFireReady
              ? 'พร้อมออกคำสั่งยิงพร้อมกันสองหน่วย'
              : `ยังไม่พร้อมออกคำสั่งยิงพร้อมกันสองหน่วย: ${massFireDisabledReason}`}
        >
          {massFireIssuedGroup ? (
            <div className="hub-mass-fire-issued-controls">
              <div className="hub-mass-fire-actions">
                <button
                  type="button"
                  className={`hub-mass-fire-sheet ${massFireEvidenceAttention.left || massFireEvidenceAttention.right ? 'is-evidence-attention' : ''}`}
                  disabled={!massFireMissionId || !massFireIssuedGroup?.groupId || !onOpenWorksheet}
                  onClick={() => onOpenWorksheet?.({
                    missionId: massFireMissionId,
                    sheetId: massFireSummarySheet?.id || '',
                    massFireGroupId: massFireIssuedGroup?.groupId || '',
                    massFireRole: 'HIGHER',
                    readOnly: !canControlMassFireGroup,
                    allowMassFireMemberDispatch: canControlMassFireGroup,
                  })}
                  title={massFireEvidenceAttention.left || massFireEvidenceAttention.right
                    ? 'มีหลักฐานยิงของสมาชิกในกลุ่มรอส่ง'
                    : 'เปิดแผ่นบันทึกของ LEFT, RIGHT และ Higher FDC'}
                >
                  ส่งหลักฐานยิงรวม
                </button>
                <button
                  type="button"
                  className="hub-mass-fire-cancel"
                  disabled={massFireCancelling || !canControlMassFireGroup}
                  onClick={() => requestCancelMassFire({
                    missionId: massFireMembers[0]?.mission?.id,
                    groupId: massFireIssuedGroup.groupId,
                    unitToFireName: massFireIssuedGroup.unitToFireName,
                    targetLabel: massFireMembers[0]?.mission?.targetNumber || `CFF #${massFireMembers[0]?.mission?.cffNumber || '—'}`,
                  })}
                >
                  {massFireCancelling ? 'กำลังยกเลิก...' : 'ยกเลิกทั้งกลุ่ม'}
                </button>
              </div>
              <button
                type="button"
                className="hub-mass-fire-fire"
                disabled={!canControlMassFireGroup || massFireStatusLoading || massFireFiring || !massFireFireStatus?.canFire}
                onClick={fireMassFireGroup}
                title={!canControlMassFireGroup
                  ? 'เฉพาะ Higher FDC ของกลุ่มหรือ ADMIN'
                  : massFireStatusLoading
                    ? 'กำลังตรวจ READY ของทั้งสองหน่วย'
                    : massFireFireStatus?.reason || `FIRE นัดที่ ${massFireFireStatus?.shotNumber || '—'}`}
              >
                {massFireFiring
                  ? 'กำลังยืนยัน FIRE...'
                  : massFireStatusLoading
                    ? 'กำลังตรวจ READY...'
                    : `FIRE · นัดที่ ${massFireFireStatus?.shotNumber || '—'}`}
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="hub-mass-fire-launch"
              disabled={!massFireReady}
              onClick={() => setShowMassFireOrder(true)}
              title={massFireReady ? 'เปิด Mass Fire Order' : massFireDisabledReason}
            >
              <GitMerge size={18} aria-hidden="true" />
              <span>ออกคำสั่งยิงพร้อมกัน 2 หน่วย</span>
            </button>
          )}
        </footer>
      </HubPanel>
      )}
      <HubDualSideWorkspace
        side="right"
        scenario={scenario}
        fireStations={dualFireStations}
        user={user}
        missions={missions}
        metRecords={metRecords}
        firingSheets={firingSheets}
        context={contexts.right}
        onContextChange={setRightContext}
        onSelectFiringPoint={selectDualFiringPoint}
        onActivateFiringPoint={activateDualFiringPoint}
        firingPointActivationBusyId={dualFpActivationBusy.right}
        onActivateSide={setFocusedSide}
        onNewMission={onNewMission}
        onClearTargets={onClearTargets}
        clearTargetsBusy={clearTargetsBusy}
        onOpenModal={onOpenModal}
        onOpenFireOrderIssue={onOpenFireOrderIssue}
        onOpenRegistrationTransfer={onOpenRegistrationTransfer}
        onDeleteFireOrder={onDeleteFireOrder}
        onCancelEndOfMission={onCancelEndOfMission}
        cancellingEndOfMissionKey={cancellingEndOfMissionKey}
        onScenarioChanged={onScenarioChanged}
        onFiringSheetsChanged={onFiringSheetsChanged}
        onOpenWorksheet={onOpenWorksheet}
        onStartAdjustment={onStartAdjustment}
        socket={socket}
        connectionState={connectionState}
        alertSurfaceRef={rightAlertSurfaceRef}
        observers={dualOrderedObservers}
        sortedObserverIds={dualSortedObserverIds}
        setObserverOrder={setDualObserverOrder}
        persistObserverOrder={persistDualObserverOrder}
        observerReorderDisabled={dualObserverOrderSaving}
        hiddenChartEntityIds={hiddenChartEntityIds}
        chartVisibilityBusyKey={chartVisibilityBusyKey}
        onSetChartEntityHidden={onSetChartEntityHidden}
        onEditObserver={onEditObserver}
        observerCoordinateBusyId={observerCoordinateBusyId}
        onClearObserverCoordinate={onClearObserverCoordinate}
        mirrorReadOnly={contexts.right.workspaceMode === 'mirror'}
        mirrorAvailable={Boolean(sideMirrorMeta.right?.ownerUserId)}
        workspaceStatus={sideMirrorMeta.right?.status}
        selectedStation={sideMirrorMeta.right?.station}
        ownerUserId={contexts.right.ownerUserId}
        onFireStationChange={changeRightFireStation}
        onOwnerChange={changeRightOwner}
        onWorkspaceModeChange={changeRightWorkspaceMode}
        onMassFireStateChange={handleMassFireStateChange}
        onEvidenceAttentionChange={handleEvidenceAttentionChange}
        onCancelMassFire={requestCancelMassFire}
        dualSpecialEnabled={dualSpecialEnabled}
        onDualSpecialToggle={toggleDualSpecial}
        dualSpecialToggleDisabled={!dualSpecialReadiness.ready}
        dualSpecialDisabledReason={dualSpecialReadiness.reason}
        dualSpecialSummary={dualSpecialSummaries.right}
        dualSpecialAppliedSummary={dualSpecialAppliedSummaries.right}
        dualSpecialWorkflow={dualSpecialWorkflows.right}
      />
      {dualSpecialViewAvailable && (
        <div className="hidden" aria-hidden="true">
          {massFireMembers.map((member) => {
            const key = String(member.side || '').toLowerCase();
            if (!['left', 'right'].includes(key) || !member.mission?.id || !member.unit?.id || !member.firingPoint?.id) return null;
            const controls = member.computationSnapshot?.controls || {};
            return (
              <SpecialCorrectionPanel
                key={`${key}:${member.mission.id}:${member.unit.id}:${member.firingPoint.id}`}
                ref={(node) => { dualSpecialRefs.current[key] = node; }}
                metRecords={metRecords}
                onRecordsChanged={onScenarioChanged}
                onSheetsChanged={onFiringSheetsChanged}
                onWorkflowStateChange={(workflow) => setDualSpecialWorkflows((current) => ({ ...current, [key]: workflow }))}
                activeMissionOverride={member.mission}
                activeFiringUnitId={member.unit.id}
                activeFiringPointId={member.firingPoint.id}
                primaryCharge={controls.charge || member.primaryCharge || ''}
                primaryFiringConditions={{
                  charge: controls.charge || member.primaryCharge || '',
                  weaponType: controls.weaponType || controls.selectedWeaponType || member.unit.weaponType || '',
                  curve: controls.curve ?? controls.selectedCurve ?? 0,
                }}
                controlledSpecialMode={dualSpecialMode}
                controlledLinearInputs={dualSpecialInputs}
                externalAimpointsByGun={dualSpecialAimpoints[dualSpecialContextKey(member)] || null}
                plottingIndexMilsOverride={dualSpecialPlottingIndexMils}
                plotToTargetOverride={dualSpecialRailMode === 'gtl'}
              />
            );
          })}
        </div>
      )}
      <DualSpecialCorrectionResultModal
        open={Boolean(showDualSpecialResult && dualSpecialCurrentPair?.pairId)}
        onClose={() => setShowDualSpecialResult(false)}
        pair={dualSpecialCurrentPair}
        members={dualSpecialOrderedMembers}
        applying={dualSpecialApplying}
        appliedPairId={dualSpecialAppliedPair?.pairId || ''}
        onApply={handleDualSpecialApply}
      />
      <FdcFireConfirmModal
        open={Boolean(massFireConfirmation)}
        busy={massFireFiring}
        error={massFireConfirmationError}
        targetLabel={massFireMembers[0]?.mission?.targetNumber || `CFF #${massFireMembers[0]?.mission?.cffNumber || '—'}`}
        firingUnitLabel={massFireConfirmation?.unitLabels || 'หน่วยยิงพร้อมกัน'}
        progressLabel={`นัดที่ ${massFireConfirmation?.shotNumber || '—'}`}
        phase={massFireFireStatus?.phase}
        onClose={() => {
          if (massFireFiring) return;
          setMassFireConfirmation(null);
          setMassFireConfirmationError('');
        }}
        onConfirm={confirmMassFireGroup}
      />
      <MassFireCancelConfirmModal
        open={Boolean(massFireCancelConfirmation)}
        busy={massFireCancelling}
        error={massFireCancelError}
        targetLabel={massFireCancelConfirmation?.targetLabel || ''}
        firingUnitLabel={massFireCancelConfirmation?.unitToFireName || '2 หน่วยยิง'}
        onClose={() => {
          if (massFireCancelling) return;
          setMassFireCancelConfirmation(null);
          setMassFireCancelError('');
        }}
        onConfirm={confirmCancelMassFire}
      />
      <Modal
        open={showMassFireOrder}
        onClose={() => setShowMassFireOrder(false)}
        title="MASS FIRE ORDER · 2 FIRING UNITS"
        variant="hud-center"
        panelClassName="mass-fire-order-modal"
      >
        {massFireReady && massFireMembers[0]?.mission ? (
          <MassFireOrderPanel
            mission={massFireMembers[0].mission}
            higherStation={massFireHigherStation}
            members={massFireOrderMembers}
            onSuccess={handleMassFireSuccess}
          />
        ) : (
          <div className="mass-fire-order-unavailable">{massFireDisabledReason || 'Mass Fire ยังไม่พร้อม'}</div>
        )}
      </Modal>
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
              hiddenEntityIds={hiddenChartEntityIds}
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
