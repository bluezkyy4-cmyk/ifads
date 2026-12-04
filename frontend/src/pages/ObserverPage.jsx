import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Check, Map as MapIcon, MapPin, Menu, Pencil, Plus, X } from 'lucide-react';
import CFFForm from '../components/CFF/CFFForm';
import ObserverFiringChartModal from '../components/FiringChart/ObserverFiringChartModal';
import RecordEvidenceModalContent, {
  OBSERVER_RECORD_EVIDENCE_LABEL,
  RECORD_EVIDENCE_FIRE_TYPE,
  buildObserverRecordEvidenceData,
  buildManualObservationEvidenceData,
  computeRecordEvidenceOtFactor,
  computeRecordEvidenceDeflection,
  computeRecordEvidenceTimeBurst,
  getRecordEvidenceRangeCorrection,
} from '../components/AdjustFire/RecordEvidence';
import Modal, { useModalSurface } from '../components/common/Modal';
import DtgText from '../components/common/DtgText';
import ObserverFireAlertOverlay from '../components/common/ObserverFireAlertOverlay';
import AlertSoundSettingsButton from '../components/common/AlertSoundSettingsButton';
import { ScenarioProvider, useScenario } from '../context/ScenarioContext';
import { useAuth } from '../context/AuthContext';
import api from '../utils/api';
import { useSocket } from '../hooks/useSocket';
import { createRefreshQueue } from '../utils/refreshQueue';
import { isMissionOwnedByMappedObserver, ownObserverMissions, isObserverAccessError } from '../utils/observerAccess';
import { getObserverFireButtonStatus } from '../utils/observerFireSignal';
import {
  getNextPendingGroupObservation,
  getObserverNextActionOptions,
  getObserverSequentialStage,
  isObserverRepeatFireAction,
  resolveObserverRepeatFireAmmo,
} from '../utils/observerSequentialWorkflow';
import {
  getObserverCorrectionAxisPolicy,
  getObserverObservationAxisPolicy,
  maskObserverCorrectionForFuze,
  maskObserverObservationForFuze,
  normalizeObserverFuzePhase,
} from '../utils/observerTimeFuzePolicy';
import {
  buildObserverCorrectionFieldsForSend,
  buildObserverPairFieldsForSave,
  deriveCorrectionBurstFromObservation,
  deriveCorrectionDraftFromObservation,
  deriveCorrectionDeflectionFromObservation,
  deriveCorrectionRangeFromObservation,
  deriveObservationBurstFromCorrection,
  deriveObservationDeflectionFromCorrection,
  deriveObservationRangeFromCorrection,
  fillBlankObserverCorrectionWithZeros,
  fillBlankObserverObservationWithZeros,
  formatObserverDeflectionPreview,
  isValidObserverOtFactor,
} from '../utils/observerAdjustmentPair';
import {
  observerHasUsableCoordinates,
  observerPositionModalTitle,
} from '../utils/observerCoordinates';
import {
  countObserverFireAlertsByMission,
  countObserverFireAlertsForExecution,
} from '../utils/observerFireAlertQueue';
import {
  buildObserverExecutionMission,
  findObserverExecution,
  getObserverExecutionCount,
  hasMultipleObserverExecutions,
  observerExecutionContextPayload,
  observerExecutionRangeLabel,
  observerExecutionSequenceLabel,
  resolveObserverCffListStatus,
} from '../utils/observerExecutionHistory';
import {
  formatObserverMessageSummary,
  selectObserverMessages,
} from '../utils/observerMessages';
import GridCoordinateInput from '../components/common/GridCoordinateInput';
import {
  buildObserverRecordDisplayEntries,
  buildObserverFiredShotEntries,
  buildObserverRecordProjection,
  canCreateObserverCorrectionForShot,
  findLatestObserverObservationBeforeShot,
  findObserverObservationForCorrectionShot,
  findObserverObservationRound,
} from '../utils/recordEvidenceRounds';
import {
  buildPreviousCorrectionHints,
  buildPreviousObservationHints,
} from '../utils/observerPreviousResult';
import {
  buildRecordEvidenceOpenState,
  mergeRecordEvidenceDrafts,
} from '../utils/recordEvidenceObservationHydration';
import {
  MISSION_STATUS,
  WARNING_ORDERS,
  formatCircledNumber,
  formatFuzeLabel,
  formatWarningOrderAbbr,
  missionDisplayName,
  normalizeScenarioGridInput,
} from '../utils/military';

const EMPTY_ROUND_DRAFT = {
  fireType: 'ปรับการยิง',
  observedDeflection: '',
  observedDeflectionSide: 'ซ้าย',
  observedRange: '',
  observedRangeSide: 'หน้า',
  observedBurst: '',
  observedBurstDirection: 'สูง',
  correctionDeflection: '',
  correctionRangeSide: 'เพิ่ม',
  correctionRange: '',
  correctionBurst: '',
  correctionBurstDirection: 'สูงขึ้น',
  shell: 'รบ.',
  fuze: 'Q',
  count: '1',
  roundLabel: '',
};

const OBS_RECORD_TYPE_OPTIONS = [
  { value: 'ปรับการยิง', label: 'ปรับการยิง' },
  { value: 'ยิงซ้ำ', label: 'ยิงซ้ำ' },
  { value: 'ยิงหาผล', label: 'ยิงหาผล' },
  { value: RECORD_EVIDENCE_FIRE_TYPE, label: OBSERVER_RECORD_EVIDENCE_LABEL },
];
const OBS_SHELL_OPTIONS = ['รบ.', 'ควัน'];
const OBS_FUZE_OPTIONS = ['Q', 'VT', 'TIME'];
const OBS_DEFLECTION_OPTIONS = ['ซ้าย', 'ขวา', 'ไม่แก้'];
const OBS_OBSERVED_DEFLECTION_OPTIONS = ['ซ้าย', 'ขวา'];
const OBS_OBSERVED_RANGE_OPTIONS = ['หน้า', 'หลัง'];
const OBS_OBSERVED_BURST_OPTIONS = ['สูง', 'ต่ำ'];
const OBS_RANGE_OPTIONS = ['เพิ่ม', 'ลด'];
const OBS_BURST_OPTIONS = ['สูงขึ้น', 'ต่ำลง'];
const DEFAULT_CORRECTION_SEND_MODES = Object.freeze({
  deflection: true,
  range: true,
  burst: true,
});
const OBSERVER_SEQUENTIAL_MODAL_STYLE = Object.freeze({
  width: '80vw',
  maxWidth: '80vw',
  height: '60dvh',
  maxHeight: '60dvh',
});

function createDefaultCorrectionSendModes() {
  return { ...DEFAULT_CORRECTION_SEND_MODES };
}

function text(value, fallback = '-') {
  if (value === undefined || value === null || value === '') return fallback;
  return String(value);
}

function numberOrNull(value) {
  if (value === '' || value == null) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function positiveInteger(value, fallback = 1) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(1, Math.floor(parsed));
}

function optionValue(option) {
  return typeof option === 'object' ? option.value : option;
}

function optionLabel(option) {
  return typeof option === 'object' ? option.label : option;
}

function nextOptionValue(options, value, fallback = optionValue(options[0])) {
  const values = options.map(optionValue);
  const current = values.includes(value) ? value : fallback;
  const index = values.indexOf(current);
  return values[(index + 1) % values.length];
}

function parseDirectionCorrection(value) {
  const raw = String(value || '').trim();
  if (!raw) return { side: '', value: '' };
  if (raw === 'ไม่แก้') return { side: 'ไม่แก้', value: '' };
  const match = raw.match(/^(ซ้าย|ขวา)\s*(-?\d+(?:\.\d+)?)?/);
  return {
    side: match?.[1] || '',
    value: match?.[2] || '',
  };
}

function composeDirectionCorrection(side, value) {
  if (side === 'ไม่แก้') return 'ไม่แก้';
  const normalizedSide = side === 'ขวา' ? 'ขวา' : 'ซ้าย';
  const raw = String(value ?? '').trim();
  return raw ? `${normalizedSide} ${raw}` : normalizedSide;
}

function getBurstCorrectionDirection(value) {
  if (String(value || '').trim().startsWith('ต่ำลง')) return 'ต่ำลง';
  return 'สูงขึ้น';
}

function parseBurstCorrection(value) {
  const raw = String(value || '').trim();
  const match = raw.match(/^(สูงขึ้น|ต่ำลง)\s*(-?\d+(?:\.\d+)?)?/);
  if (!match) return { direction: getBurstCorrectionDirection(raw), value: '' };
  return { direction: match[1], value: match[2] || '' };
}

function composeBurstCorrection(direction, value) {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  return `${direction || 'สูงขึ้น'} ${raw}`;
}

function formatGridPart(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return '----';
  return String(Math.round(parsed)).padStart(4, '0').slice(-4);
}

function formatGrid(easting, northing) {
  if (easting == null || northing == null) return '---- ----';
  return `${formatGridPart(easting)} ${formatGridPart(northing)}`;
}

function getStatusLabel(status) {
  const meta = MISSION_STATUS[String(status || '').toUpperCase()];
  return meta?.en || String(status || 'PENDING').toUpperCase();
}

function getStatusTone(status) {
  const key = String(status || '').toUpperCase();
  if (key === 'END_OF_MISSION') return 'observer-status-eom';
  if (key === 'FIRE_ORDER_ISSUED') return 'observer-status-issued';
  if (key === 'CANCELLED') return 'border-red-400/70 bg-red-500/10 text-red-200';
  return 'border-fdc-border bg-black/25 text-fdc-yellow-text';
}

function getObserverExecutionStatusLabel(status) {
  const key = String(status || '').trim().toUpperCase();
  if (key === 'END_OF_MISSION') return 'จบภารกิจ';
  if (key === 'ACTION_REQUIRED') return 'รอบันทึกผล';
  if (key === 'FIRED') return 'ยิงแล้ว';
  if (key === 'WAITING_FIRE') return 'รอ FIRE';
  if (key === 'LEGACY') return 'ข้อมูลเดิม';
  return 'บันทึกแล้ว';
}

function observerExecutionUnitLabel(execution = {}) {
  const unit = execution.firingUnit || {};
  return [unit.callSign, unit.shortName || unit.unitName].filter(Boolean).join(' · ') || '-';
}

function observerExecutionStationLabel(execution = {}) {
  const station = execution.fireStation || {};
  return [station.callSign, station.unitName].filter(Boolean).join(' · ') || '-';
}

function observerExecutionShotLabel(execution = {}) {
  const start = Number(execution.shotStart);
  const end = Number(execution.shotEnd);
  if (Number.isInteger(start) && start > 0 && Number.isInteger(end) && end > start) return `นัด ${start}–${end}`;
  if (Number.isInteger(start) && start > 0) return `นัด ${start}`;
  return `${Number(execution.recordCount) || 0} Record`;
}

function observerRecordSubtitle(mission = {}) {
  const parts = [missionDisplayName(mission)];
  const execution = mission.observerExecution;
  const executionLabel = observerExecutionSequenceLabel(execution, mission.observerExecutionCount || mission.executionCount);
  if (executionLabel) parts.push(executionLabel);
  if (execution?.firingUnit) parts.push(observerExecutionUnitLabel(execution));
  if (execution?.firingPoint?.name) parts.push(execution.firingPoint.name);
  return parts.filter(Boolean).join(' · ');
}

function getObserverRecordMode(mission) {
  const warningOrder = String(mission?.cff?.warningOrder || mission?.fireOrder?.warningOrder || '')
    .trim()
    .toUpperCase();
  if (warningOrder === 'ADJUST FIRE') return 'ADJUST_FIRE';
  if (warningOrder === 'FIRE FOR EFFECT') return 'FIRE_FOR_EFFECT';
  return warningOrder ? 'END_OF_MISSION_ONLY' : '';
}

function getLocationMethodLabel(cff = {}) {
  const method = String(cff.locMethod || 'grid').trim().toLowerCase();
  if (method === 'polar') return 'POLAR';
  if (method === 'shift') return 'SHIFT';
  if (method === 'target-number') return 'TARGET NUMBER';
  return 'GRID';
}

function getMissionTargetNumber(mission) {
  return mission?.targetNumber || mission?.cff?.targetNumber || missionDisplayName(mission);
}

function getLocationGrid(mission) {
  const cff = mission?.cff || {};
  const method = String(cff.locMethod || 'grid').trim().toLowerCase();
  const gridEasting = cff.gridEasting ?? cff.targetEasting;
  const gridNorthing = cff.gridNorthing ?? cff.targetNorthing;
  const gridAltitude = cff.gridAltitude ?? cff.targetAltitude;

  if (method === 'polar') {
    return {
      line3: [
        { label: 'DIR', value: cff.polarDir, mono: true },
        { label: 'RG', value: cff.polarDist, mono: true },
        { label: 'VERT', value: `${text(cff.polarUD || 'U')} ${text(cff.polarUDVal)}`, mono: true },
      ],
      line31: [],
    };
  }

  if (method === 'shift') {
    const shiftDir = cff.shiftObserverDir ?? cff.shiftDir;
    return {
      line3: [
        { label: 'KNPT', value: cff.shiftKP || cff.shiftKnownPointId },
        { label: 'DIR', value: shiftDir, mono: true },
      ],
      line31: [
        { label: 'L/R', value: `${text(cff.shiftLR)} ${text(cff.shiftLRVal)}`, mono: true },
        { label: 'ADD/DROP', value: `${text(cff.shiftPlusMinus)} ${text(cff.shiftRangeVal)}`, mono: true },
        { label: 'U/D', value: `${text(cff.shiftUD)} ${text(cff.shiftUDVal)}`, mono: true },
      ],
    };
  }

  if (method === 'target-number') {
    return {
      line3: [
        { label: 'TGT', value: cff.targetNumber || mission?.targetNumber },
      ],
      line31: [],
    };
  }

  return {
    line3: [
      { label: 'GRID', value: formatGrid(gridEasting, gridNorthing), mono: true },
      { label: 'ALT', value: gridAltitude, mono: true },
    ],
    line31: [],
  };
}

function buildRoundDraft(round = null) {
  if (!round) return { ...EMPTY_ROUND_DRAFT };
  const corrections = round.corrections || {};
  const ammo = round.ammo || {};
  return {
    fireType: corrections.fireType || EMPTY_ROUND_DRAFT.fireType,
    observedDeflection: corrections.observedDeflection == null
      ? (corrections.observerObservedDeflection == null ? '' : String(corrections.observerObservedDeflection))
      : String(corrections.observedDeflection),
    observedDeflectionSide: corrections.observedDeflectionSide
      || corrections.observerObservedDeflectionSide
      || EMPTY_ROUND_DRAFT.observedDeflectionSide,
    observedRange: corrections.observedRange == null
      ? (corrections.observerObservedRange == null ? '' : String(corrections.observerObservedRange))
      : String(corrections.observedRange),
    observedRangeSide: corrections.observedRangeSide
      || corrections.observerObservedRangeSide
      || EMPTY_ROUND_DRAFT.observedRangeSide,
    observedBurst: corrections.observedBurst == null
      ? (corrections.observerObservedBurst == null ? '' : String(corrections.observerObservedBurst))
      : String(corrections.observedBurst),
    observedBurstDirection: corrections.observedBurstDirection
      || corrections.observerObservedBurstDirection
      || EMPTY_ROUND_DRAFT.observedBurstDirection,
    correctionDeflection: corrections.correctionDeflection == null ? '' : String(corrections.correctionDeflection),
    correctionRangeSide: corrections.correctionRangeSide || '',
    correctionRange: corrections.correctionRange == null ? '' : String(corrections.correctionRange),
    correctionBurst: corrections.correctionBurst == null ? '' : String(corrections.correctionBurst),
    correctionBurstDirection: corrections.correctionBurstDirection || EMPTY_ROUND_DRAFT.correctionBurstDirection,
    shell: ammo.shell || EMPTY_ROUND_DRAFT.shell,
    fuze: ammo.fuze || EMPTY_ROUND_DRAFT.fuze,
    count: ammo.count == null ? EMPTY_ROUND_DRAFT.count : String(ammo.count),
    roundLabel: ammo.roundLabel || corrections.roundLabel || String(round.roundSeq || ''),
  };
}

function buildRoundPayload(draft, existingRound = null) {
  const pairedFields = buildObserverPairFieldsForSave(
    draft,
    existingRound?.corrections?.recordKind || 'correction',
  );
  const count = positiveInteger(draft.count, 1);
  const roundStart = getRoundStartFromLabel(draft.roundLabel, 1);
  const roundLabel = formatRoundLabelRange(roundStart, count);
  return {
    corrections: {
      ...(existingRound?.corrections || {}),
      ...pairedFields,
      fireType: draft.fireType || 'ปรับการยิง',
      correctionDeflection: draft.correctionDeflection || null,
      correctionBurst: draft.correctionBurst || null,
      correctionBurstDirection: draft.correctionBurst ? (draft.correctionBurstDirection || 'สูงขึ้น') : null,
      roundLabel,
    },
    computed: existingRound?.computed || null,
    ammo: {
      ...(existingRound?.ammo || {}),
      count,
      shell: draft.shell || null,
      fuze: draft.fuze || null,
      roundLabel,
    },
  };
}

function buildObservationPayload(draft, shotNumber, axisPolicy = getObserverObservationAxisPolicy(draft.fuze)) {
  const normalizedDraft = fillBlankObserverObservationWithZeros(draft, axisPolicy);
  const pairedFields = buildObserverPairFieldsForSave(normalizedDraft, 'observation');
  const roundLabel = String(shotNumber);
  return {
    corrections: {
      ...maskObserverObservationForFuze(pairedFields, axisPolicy),
      recordKind: 'observation',
      observedShotNumber: Number(shotNumber),
      fireType: normalizedDraft.fireType || 'ปรับการยิง',
      correctionDeflection: null,
      correctionRangeSide: null,
      correctionRange: null,
      correctionBurst: null,
      correctionBurstDirection: null,
      roundLabel,
    },
    computed: null,
    ammo: {
      count: 0,
      shell: normalizedDraft.shell || null,
      fuze: normalizedDraft.fuze || null,
      roundLabel,
    },
  };
}

function buildCorrectionPayload(
  draft,
  existingRound = null,
  sendModes = DEFAULT_CORRECTION_SEND_MODES,
  axisPolicy = null,
) {
  const count = positiveInteger(draft.count, 1);
  const fireType = draft.fireType || 'ปรับการยิง';
  const rawCorrectionFields = fireType === 'ยิงซ้ำ'
    ? {
        correctionDeflection: null,
        correctionRangeSide: null,
        correctionRange: null,
        correctionBurst: null,
        correctionBurstDirection: null,
      }
    : buildObserverCorrectionFieldsForSend(
        draft,
        sendModes,
        existingRound?.corrections || null,
      );
  const correctionFields = maskObserverCorrectionForFuze(rawCorrectionFields, axisPolicy);
  return {
    corrections: {
      recordKind: 'correction',
      fireType,
      ...correctionFields,
      roundLabel: draft.roundLabel || null,
    },
    computed: null,
    ammo: {
      count,
      shell: draft.shell || null,
      fuze: draft.fuze || null,
      roundLabel: draft.roundLabel || null,
    },
  };
}

function deriveObserverDraftFromCorrections(draft, otFactor, {
  force = false,
  deflection = true,
  range = true,
  burst = true,
} = {}) {
  const next = { ...draft };
  if (deflection && (force || String(draft.observedDeflection ?? '').trim() === '')) {
    const observed = deriveObservationDeflectionFromCorrection(draft.correctionDeflection, otFactor);
    next.observedDeflectionSide = observed.side || EMPTY_ROUND_DRAFT.observedDeflectionSide;
    next.observedDeflection = observed.value;
  }
  if (range && (force || String(draft.observedRange ?? '').trim() === '')) {
    const observed = deriveObservationRangeFromCorrection(draft.correctionRangeSide, draft.correctionRange);
    next.observedRangeSide = observed.side || EMPTY_ROUND_DRAFT.observedRangeSide;
    next.observedRange = observed.value;
  }
  if (burst && (force || String(draft.observedBurst ?? '').trim() === '')) {
    const parsed = parseBurstCorrection(draft.correctionBurst);
    const observed = deriveObservationBurstFromCorrection(
      draft.correctionBurstDirection || parsed.direction,
      parsed.value,
    );
    next.observedBurstDirection = observed.direction || EMPTY_ROUND_DRAFT.observedBurstDirection;
    next.observedBurst = observed.value;
  }
  return next;
}

function parseRoundLabelNumbers(value) {
  return (String(value || '').match(/\d+/g) || [])
    .map((item) => Number(item))
    .filter((item) => Number.isFinite(item));
}

function getRoundStartFromLabel(value, fallback = 1) {
  const numbers = parseRoundLabelNumbers(value);
  return numbers.length ? numbers[0] : fallback;
}

function formatRoundLabelRange(start, count = 1) {
  const first = positiveInteger(start, 1);
  const total = positiveInteger(count, 1);
  if (total <= 1) return String(first);
  return Array.from({ length: total }, (_, index) => String(first + index)).join(' - ');
}

function formatCorrectionDisplay(direction, value) {
  const side = String(direction || '').trim();
  const amount = String(value ?? '').trim();
  if (!side && !amount) return '-';
  if (side === 'ไม่แก้') return 'ไม่แก้';
  return [side, amount].filter(Boolean).join(' ');
}

function getDeflectionDisplay(value) {
  const parsed = parseDirectionCorrection(value);
  return formatCorrectionDisplay(parsed.side, parsed.value);
}

function getRangeDisplay(round) {
  const corrections = round?.corrections || {};
  return formatCorrectionDisplay(corrections.correctionRangeSide, corrections.correctionRange);
}

function getBurstDisplay(round) {
  const corrections = round?.corrections || {};
  const rawBurst = String(corrections.correctionBurst || '').trim();
  const hasBurstValue = Boolean(rawBurst && rawBurst !== '-' && rawBurst !== '—');
  if (!hasBurstValue && !corrections.correctionBurstDirection) return '-';
  const parsed = parseBurstCorrection(rawBurst);
  const direction = corrections.correctionBurstDirection || parsed.direction;
  const amount = parsed.value || (/^-?\d+(?:\.\d+)?$/.test(rawBurst) ? rawBurst : '');
  return formatCorrectionDisplay(direction, amount);
}

function formatObserverShellLabel(value) {
  const raw = text(value);
  return raw === '-' ? raw : raw.replace(/\.$/, '');
}

function getRoundAmmoLabel(round) {
  return `${formatObserverShellLabel(round?.ammo?.shell)}/${formatFuzeLabel(round?.ammo?.fuze) || '-'}`;
}

const OBSERVER_RECORD_LIST_COLUMNS = 'min-w-0 grid-cols-[3.5rem_minmax(0,1fr)_minmax(5.75rem,auto)]';

function ObserverRecordSummaryCell({ label, value, tone = 'data', numeric = false }) {
  const valueTone = tone === 'round'
    ? 'text-fdc-yellow-text'
    : tone === 'count'
      ? 'text-lime-200'
      : 'text-fdc-yellow-text';

  return (
    <span className="flex min-w-0 flex-col justify-center px-2 py-2 sm:px-3">
      <span className="text-micro font-bold text-fdc-muted sm:hidden">{label}</span>
      <span className={`${numeric ? 'font-numeric tabular-nums' : ''} min-w-0 break-words text-body font-bold sm:whitespace-nowrap ${valueTone}`}>
        {value}
      </span>
    </span>
  );
}

function ObserverShell({
  title,
  subtitle,
  children,
  onClose,
  size = 'md',
  placement = 'bottom',
  fillHeight = false,
  bodyClassName = 'overflow-y-auto p-4',
  headerActions = null,
  panelStyle = null,
  panelClassName = '',
}) {
  const titleId = useId();
  const panelRef = useRef(null);
  useModalSurface({ open: true, onClose, panelRef, accessible: true });
  const width = size === 'xl' ? 'max-w-5xl' : 'max-w-md';
  const placementClass = placement === 'center' ? 'items-center' : 'items-end sm:items-center';
  return (
    <div className={`fixed inset-0 z-50 flex ${placementClass} justify-center bg-black/80 p-3`}>
      <section
        ref={panelRef}
        className={`flex ${fillHeight ? 'h-[92dvh]' : 'max-h-[92dvh]'} w-full ${width} min-w-0 flex-col border border-fdc-olive bg-fdc-dark shadow-2xl shadow-black/80 ${panelClassName}`.trim()}
        style={panelStyle || undefined}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-fdc-border px-4 py-3">
          <div className="min-w-0">
            <h2 id={titleId} className="text-h3 font-bold text-fdc-yellow-text">{title}</h2>
            {subtitle ? <div className="mt-1 text-detail text-fdc-muted">{subtitle}</div> : null}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {headerActions}
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 shrink-0 border border-fdc-border px-4 text-button font-bold text-fdc-yellow-text transition-colors active:bg-fdc-olive/30"
            >
              ปิด
            </button>
          </div>
        </header>
        <div className={`min-h-0 flex-1 ${bodyClassName}`}>{children}</div>
      </section>
    </div>
  );
}

function emptyObserverPositionDraft(index = 1) {
  return {
    id: '',
    label: `ตำแหน่ง ${index}`,
    easting: '',
    northing: '',
    altitude: '',
  };
}

function observerPositionDraft(position) {
  return {
    id: position?.id || '',
    label: position?.label || '',
    easting: position?.easting ?? '',
    northing: position?.northing ?? '',
    altitude: position?.altitude ?? '',
  };
}

function ObserverPositionManager({ mapping, onMappingChange, autoStart = false, className = '' }) {
  const observer = mapping?.observer || {};
  const positions = observer.positions || [];
  const fieldId = useId();
  const [positionDraft, setPositionDraft] = useState(() => (
    autoStart && !positions.length ? emptyObserverPositionDraft(1) : null
  ));
  const [busyAction, setBusyAction] = useState('');

  async function savePosition(event) {
    event.preventDefault();
    if (!positionDraft) return;
    setBusyAction('position');
    try {
      const endpoint = positionDraft.id
        ? `/observer/me/positions/${positionDraft.id}`
        : '/observer/me/positions';
      const payload = {
        label: positionDraft.label,
        easting: positionDraft.easting,
        northing: positionDraft.northing,
        altitude: positionDraft.altitude,
      };
      const { data } = positionDraft.id
        ? await api.put(endpoint, payload)
        : await api.post(endpoint, payload);
      onMappingChange?.(data?.mapping);
      setPositionDraft(null);
      toast.success(positionDraft.id ? 'แก้ไขพิกัดแล้ว' : 'เพิ่มพิกัดแล้ว');
    } catch (error) {
      toast.error(error.response?.data?.error || 'บันทึกพิกัดไม่สำเร็จ');
    } finally {
      setBusyAction('');
    }
  }

  async function activatePosition(position) {
    setBusyAction(`activate:${position.id}`);
    try {
      const { data } = await api.post(`/observer/me/positions/${position.id}/activate`);
      onMappingChange?.(data?.mapping);
      toast.success(`ใช้ ${position.label} เป็นพิกัด ACTIVE แล้ว`);
    } catch (error) {
      toast.error(error.response?.data?.error || 'เปลี่ยนพิกัด ACTIVE ไม่สำเร็จ');
    } finally {
      setBusyAction('');
    }
  }

  return (
    <section className={`space-y-3 ${className}`.trim()} aria-labelledby={`${fieldId}-title`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 id={`${fieldId}-title`} className="text-panel-title font-bold text-fdc-yellow-text">พิกัดของฉัน</h3>
          <p className="mt-1 text-detail text-fdc-muted">CFF ใหม่จะใช้พิกัดที่มีสถานะ ACTIVE</p>
        </div>
        <button
          type="button"
          disabled={Boolean(busyAction)}
          onClick={() => setPositionDraft(emptyObserverPositionDraft(positions.length + 1))}
          className="flex min-h-11 items-center justify-center gap-2 border border-fdc-olive px-3 text-button font-bold text-lime-200 disabled:opacity-45 active:bg-fdc-olive/30"
        >
          <Plus className="h-4 w-4" aria-hidden="true" /> เพิ่มพิกัด
        </button>
      </div>

      {positionDraft ? (
        <form onSubmit={savePosition} className="space-y-3 border-y border-fdc-yellow-border py-4">
          <div className="flex items-center justify-between gap-2">
            <div className="text-body font-bold text-fdc-yellow-text">{positionDraft.id ? 'แก้ไขพิกัด' : 'เพิ่มพิกัด'}</div>
            <button
              type="button"
              onClick={() => setPositionDraft(null)}
              className="min-h-11 border border-fdc-border px-3 text-button font-bold text-fdc-muted active:bg-fdc-olive/20"
            >
              ยกเลิก
            </button>
          </div>
          <div>
            <label className="field-label" htmlFor={`${fieldId}-label`}>ชื่อตำแหน่ง</label>
            <input
              id={`${fieldId}-label`}
              className="input-field min-h-12"
              value={positionDraft.label}
              maxLength={80}
              required
              data-modal-autofocus={autoStart && !positionDraft.id ? true : undefined}
              onChange={(event) => setPositionDraft((current) => ({ ...current, label: event.target.value }))}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="field-label" htmlFor={`${fieldId}-easting`}>Easting</label>
              <GridCoordinateInput
                id={`${fieldId}-easting`}
                value={positionDraft.easting}
                onValueChange={(value) => setPositionDraft((current) => ({ ...current, easting: value }))}
                className="input-field min-h-12 font-numeric"
                ariaLabel="พิกัด Easting"
                required
              />
            </div>
            <div>
              <label className="field-label" htmlFor={`${fieldId}-northing`}>Northing</label>
              <GridCoordinateInput
                id={`${fieldId}-northing`}
                value={positionDraft.northing}
                onValueChange={(value) => setPositionDraft((current) => ({ ...current, northing: value }))}
                className="input-field min-h-12 font-numeric"
                ariaLabel="พิกัด Northing"
                required
              />
            </div>
          </div>
          <div>
            <label className="field-label" htmlFor={`${fieldId}-altitude`}>ความสูง</label>
            <input
              id={`${fieldId}-altitude`}
              className="input-field min-h-12 font-numeric"
              type="number"
              inputMode="decimal"
              value={positionDraft.altitude}
              onChange={(event) => setPositionDraft((current) => ({ ...current, altitude: event.target.value }))}
            />
          </div>
          <button
            type="submit"
            disabled={Boolean(busyAction)}
            className="min-h-12 w-full bg-lime-400 px-4 text-button font-bold text-black disabled:opacity-45 active:bg-lime-300"
          >
            {busyAction === 'position' ? 'กำลังบันทึก...' : 'บันทึกพิกัด'}
          </button>
        </form>
      ) : null}

      <div className="border-t border-fdc-border">
        {positions.map((position) => {
          const isActive = String(observer.activePositionId || '') === String(position.id);
          return (
            <article
              key={position.id}
              className={`min-w-0 border-b border-fdc-border py-4 pl-3 pr-1 ${isActive ? 'border-l-2 border-l-lime-400' : 'border-l-2 border-l-transparent'}`}
            >
              <div className="flex min-w-0 items-start gap-3">
                <MapPin className={`mt-0.5 h-5 w-5 shrink-0 ${isActive ? 'text-lime-300' : 'text-fdc-muted'}`} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <div className="break-words text-value font-bold text-fdc-yellow-text">{position.label}</div>
                  <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-detail text-fdc-muted">
                    <span className="font-numeric text-fdc-yellow-text">{formatGrid(position.easting, position.northing)}</span>
                    <span>ALT <b className="font-numeric text-fdc-yellow-text">{text(position.altitude)}</b></span>
                  </div>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => setPositionDraft(observerPositionDraft(position))}
                  className="flex min-h-11 items-center justify-center gap-2 border border-fdc-border px-3 text-button font-bold text-fdc-yellow-text disabled:opacity-45 active:bg-fdc-olive/20"
                >
                  <Pencil className="h-4 w-4" aria-hidden="true" /> แก้ไข
                </button>
                <button
                  type="button"
                  disabled={isActive || Boolean(busyAction)}
                  aria-pressed={isActive}
                  onClick={() => activatePosition(position)}
                  className={`flex min-h-11 items-center justify-center gap-2 border px-3 text-button font-bold transition-colors disabled:opacity-100 ${isActive ? 'border-lime-400 bg-lime-400 text-black' : 'border-fdc-olive text-lime-200 disabled:opacity-45 active:bg-fdc-olive/30'}`}
                >
                  {isActive ? <Check className="h-4 w-4" aria-hidden="true" /> : null}
                  {busyAction === `activate:${position.id}` ? 'กำลังเลือก...' : 'ACTIVE'}
                </button>
              </div>
            </article>
          );
        })}
        {!positions.length && !positionDraft ? (
          <div className="border-b border-fdc-border px-4 py-8 text-center text-body text-fdc-muted">
            ยังไม่มีพิกัด กด “เพิ่มพิกัด” เพื่อสร้างตำแหน่งแรก
          </div>
        ) : null}
      </div>
    </section>
  );
}

function ObserverProfileSheet({ mapping, onClose, onMappingChange }) {
  const observer = mapping?.observer || {};
  const [profile, setProfile] = useState({
    callSign: observer.callSign || '',
    name: observer.name || '',
    shortName: observer.shortName || '',
  });
  const [profileBusy, setProfileBusy] = useState(false);

  async function saveProfile(event) {
    event.preventDefault();
    setProfileBusy(true);
    try {
      const { data } = await api.patch('/observer/me/profile', profile);
      onMappingChange?.(data?.mapping);
      toast.success('บันทึกข้อมูลผู้ตรวจการณ์แล้ว');
    } catch (error) {
      toast.error(error.response?.data?.error || 'บันทึกข้อมูลผู้ตรวจการณ์ไม่สำเร็จ');
    } finally {
      setProfileBusy(false);
    }
  }

  return (
    <ObserverShell
      title="ข้อมูลผู้ตรวจการณ์"
      subtitle="แก้ไขข้อมูลและเลือกพิกัด ACTIVE ที่ใช้กับ CFF ใหม่"
      onClose={onClose}
      size="md"
    >
      <div>
        <form onSubmit={saveProfile} className="space-y-3 border-b border-fdc-border pb-5">
          <div className="text-panel-title font-bold text-fdc-yellow-text">ข้อมูลประจำตัว</div>
          <div>
            <label className="field-label" htmlFor="observer-profile-call-sign">Call Sign</label>
            <input
              id="observer-profile-call-sign"
              className="input-field min-h-12"
              value={profile.callSign}
              maxLength={80}
              required
              onChange={(event) => setProfile((current) => ({ ...current, callSign: event.target.value }))}
            />
          </div>
          <div>
            <label className="field-label" htmlFor="observer-profile-name">ชื่อ / ตำแหน่ง</label>
            <input
              id="observer-profile-name"
              className="input-field min-h-12"
              value={profile.name}
              maxLength={120}
              required
              onChange={(event) => setProfile((current) => ({ ...current, name: event.target.value }))}
            />
          </div>
          <div>
            <label className="field-label" htmlFor="observer-profile-short-name">ชื่อย่อ</label>
            <input
              id="observer-profile-short-name"
              className="input-field min-h-12"
              value={profile.shortName}
              maxLength={80}
              onChange={(event) => setProfile((current) => ({ ...current, shortName: event.target.value }))}
            />
          </div>
          <button
            type="submit"
            disabled={profileBusy}
            className="min-h-12 w-full border border-fdc-olive bg-fdc-olive/20 px-4 text-button font-bold text-lime-200 transition-colors disabled:opacity-45 active:bg-fdc-olive/35"
          >
            {profileBusy ? 'กำลังบันทึก...' : 'บันทึกข้อมูล'}
          </button>
        </form>

        <ObserverPositionManager
          mapping={mapping}
          onMappingChange={onMappingChange}
          className="pt-5"
        />
      </div>
    </ObserverShell>
  );
}

function ObserverPositionSheet({ mapping, onClose, onMappingChange }) {
  const observer = mapping?.observer || {};
  return (
    <ObserverShell
      title={observerPositionModalTitle(observer)}
      subtitle="เลือกพิกัด ACTIVE ที่ใช้กับ CFF ใหม่"
      onClose={onClose}
      size="md"
    >
      <ObserverPositionManager
        mapping={mapping}
        onMappingChange={onMappingChange}
        autoStart={!observer.positions?.length}
      />
    </ObserverShell>
  );
}

function SummaryGridLine({ children, columns = 1, className = '' }) {
  const columnClass = columns === 3 ? 'grid-cols-3' : columns === 2 ? 'grid-cols-2' : 'grid-cols-1';
  return (
    <div className={`grid min-w-0 ${columnClass} items-stretch gap-x-2 gap-y-2 border-b border-fdc-border/60 py-2.5 last:border-b-0 ${className}`}>
      {children}
    </div>
  );
}

function SummaryGridCell({ label, value, children, mono = false, className = '' }) {
  return (
    <div className={`flex min-h-[3.5rem] min-w-0 flex-col items-center justify-center border-l border-fdc-border/50 px-2 text-center first:border-l-0 ${className}`}>
      <div className="break-words text-center text-label font-bold uppercase leading-tight text-fdc-muted">{label}</div>
      <div className={`mt-1 min-w-0 break-words text-center text-value font-bold leading-snug text-fdc-yellow-text ${mono ? 'font-numeric' : ''}`}>
        {children ?? text(value)}
      </div>
    </div>
  );
}

function SummaryInlineCell({ label, value, accessory = null, mono = false, className = '' }) {
  return (
    <div className={`flex min-h-[3.5rem] min-w-0 items-center justify-center border-l border-fdc-border/50 px-2 text-center first:border-l-0 ${className}`}>
      <div className="flex min-w-0 flex-wrap items-center justify-center gap-x-2 gap-y-1">
        <span className="min-w-0 break-words text-h3 font-bold leading-tight text-fdc-yellow-text">
          <span className="text-label font-bold uppercase text-fdc-muted">{label} : </span>
          <span className={mono ? 'font-numeric' : ''}>{text(value)}</span>
        </span>
        {accessory}
      </div>
    </div>
  );
}

function SummaryValueOnlyCell({ value, mono = false, className = '', ariaLabel }) {
  return (
    <div
      className={`flex min-h-[3.5rem] min-w-0 items-center justify-center border-l border-fdc-border/50 px-2 text-center first:border-l-0 ${className}`}
      aria-label={ariaLabel}
    >
      <div className={`min-w-0 break-words text-center text-h3 font-bold leading-snug text-fdc-yellow-text ${mono ? 'font-numeric' : ''}`}>
        {text(value)}
      </div>
    </div>
  );
}

function TextInput({ label, value, onChange, type = 'text', grid = false }) {
  return (
    <label className="block">
      <span className="field-label">{label}</span>
      {grid ? (
        <GridCoordinateInput className="input-field min-h-11 text-input" value={value} onValueChange={onChange} />
      ) : (
        <input
          className="input-field min-h-11 text-input"
          type={type}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </label>
  );
}

function RecordField({ label, children, className = '', labelClassName = '' }) {
  return (
    <label className={`min-w-0 ${className}`}>
      <span className={`mb-1 block text-label font-bold text-fdc-muted ${labelClassName}`}>{label}</span>
      {children}
    </label>
  );
}

function PreviousResultHint({ children }) {
  if (!children) return null;
  return <div className="observer-previous-result-hint mt-1.5 text-center text-label font-bold">{children}</div>;
}

function getRecordToggleTone(value) {
  const key = String(value || '').trim();
  if (key === 'ไม่แก้') return 'border-lime-300/70 bg-lime-300/15 text-lime-100 active:bg-lime-300/25';
  if (['ซ้าย', 'เพิ่ม', 'สูงขึ้น', 'หน้า', 'สูง'].includes(key)) return 'border-lime-300/70 bg-lime-300/15 text-lime-100 active:bg-lime-300/25';
  if (['ขวา', 'ลด', 'ต่ำลง', 'หลัง', 'ต่ำ'].includes(key)) return 'border-red-400/70 bg-red-500/15 text-red-100 active:bg-red-500/25';
  if (key === 'ยิงซ้ำ') return 'fdc-prominent-action';
  if (key === 'ยิงหาผล') return 'border-lime-300/70 bg-lime-300/15 text-lime-100 active:bg-lime-300/25';
  return 'border-fdc-olive/70 bg-fdc-olive/15 text-lime-200 active:bg-fdc-olive/30';
}

function CycleControl({ value, options, onChange, disabled = false, className = '', ariaLabel, tone = null }) {
  const selected = options.find((option) => optionValue(option) === value) || options[0];
  const selectedValue = optionValue(selected);
  const display = optionLabel(selected);
  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={ariaLabel}
      onClick={() => onChange(nextOptionValue(options, selectedValue))}
      className={`flex min-h-12 w-full items-center justify-center border px-3 text-center text-button font-bold transition-colors disabled:opacity-50 ${tone || getRecordToggleTone(selectedValue)} ${className}`}
    >
      {display}
    </button>
  );
}

function RecordInput({ value, onChange, disabled = false, readOnly = false, type = 'text', ariaLabel, className = '' }) {
  return (
    <input
      aria-label={ariaLabel}
      className={`input-field min-h-11 text-input ${className}`}
      type={type}
      value={value}
      disabled={disabled}
      readOnly={readOnly}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

function RecordSelect({ value, options, onChange, disabled = false, ariaLabel }) {
  return (
    <select
      aria-label={ariaLabel}
      className="select-field min-h-11 text-input"
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
    >
      {options.map((option) => {
        const item = typeof option === 'string' ? { value: option, label: option } : option;
        return <option key={item.value} value={item.value}>{item.label}</option>;
      })}
    </select>
  );
}

function CountStepper({ value, onChange, disabled = false, compact = false }) {
  const count = positiveInteger(value, 1);
  function adjust(delta) {
    onChange(String(Math.max(1, count + delta)));
  }
  return (
    <div className={`grid min-w-0 ${compact ? 'grid-cols-[2.25rem_minmax(0,1fr)_2.25rem] gap-1' : 'grid-cols-[3rem_minmax(0,1fr)_3rem] gap-2'}`}>
      <button
        type="button"
        disabled={disabled || count <= 1}
        onClick={() => adjust(-1)}
        className="flex min-h-12 items-center justify-center border border-fdc-border text-h3 font-bold text-fdc-yellow-text transition-colors disabled:opacity-40 active:bg-fdc-olive/30"
        aria-label="ลดจำนวนนัด"
      >
        -
      </button>
      <RecordInput
        ariaLabel="นัด"
        type="number"
        value={value == null ? '' : String(value)}
        disabled={disabled}
        onChange={(nextValue) => {
          if (nextValue === '' || /^\d+$/.test(nextValue)) onChange(nextValue);
        }}
        className="text-center font-numeric"
      />
      <button
        type="button"
        disabled={disabled}
        onClick={() => adjust(1)}
        className="flex min-h-12 items-center justify-center border border-fdc-border text-h3 font-bold text-fdc-yellow-text transition-colors disabled:opacity-40 active:bg-fdc-olive/30"
        aria-label="เพิ่มจำนวนนัด"
      >
        +
      </button>
    </div>
  );
}

function RecordRowPart({ label, value, mono = false }) {
  return (
    <span className="inline-flex shrink-0 items-baseline gap-1">
      <span className="text-label font-bold text-fdc-muted">{label}</span>
      <span className={`text-detail font-bold text-fdc-yellow-text ${mono ? 'font-numeric' : ''}`}>{text(value)}</span>
    </span>
  );
}

function DirectionCorrectionControl({ value, onChange, disabled = false, paired = false, displayZero = false }) {
  const parsed = parseDirectionCorrection(value);
  const side = displayZero
    ? 'ไม่แก้'
    : OBS_DEFLECTION_OPTIONS.includes(parsed.side) ? parsed.side : 'ซ้าย';
  const noCorrection = side === 'ไม่แก้';
  return (
    <div className={`grid min-w-0 gap-2 ${paired ? 'grid-cols-1 xl:grid-cols-[7rem_minmax(0,1fr)]' : 'grid-cols-[7rem_minmax(0,1fr)]'}`}>
      <CycleControl
        value={side}
        options={OBS_DEFLECTION_OPTIONS}
        disabled={disabled}
        ariaLabel="สลับแก้ทางทิศ"
        tone={getRecordToggleTone(side)}
        onChange={(nextSide) => onChange(composeDirectionCorrection(nextSide, parsed.value))}
      />
      <RecordInput
        ariaLabel="ค่าแก้ทางทิศ"
        type="number"
        value={displayZero ? '0' : parsed.value}
        disabled={disabled || noCorrection}
        onChange={(nextValue) => onChange(composeDirectionCorrection(noCorrection ? 'ซ้าย' : side, nextValue))}
        className="font-numeric"
      />
    </div>
  );
}

function RangeCorrectionControl({ side, value, onSideChange, onValueChange, disabled = false, paired = false }) {
  const displaySide = OBS_RANGE_OPTIONS.includes(side) ? side : 'เพิ่ม';
  return (
    <div className={`grid min-w-0 gap-2 ${paired ? 'grid-cols-1 xl:grid-cols-[7rem_minmax(0,1fr)]' : 'grid-cols-[7rem_minmax(0,1fr)]'}`}>
      <CycleControl
        value={displaySide}
        options={OBS_RANGE_OPTIONS}
        disabled={disabled}
        ariaLabel="สลับแก้ทางระยะ"
        tone={getRecordToggleTone(displaySide)}
        onChange={onSideChange}
      />
      <RecordInput
        ariaLabel="ค่าแก้ทางระยะ"
        type="number"
        value={value}
        disabled={disabled}
        onChange={(nextValue) => {
          if (!side) onSideChange(displaySide);
          onValueChange(nextValue);
        }}
        className="font-numeric"
      />
    </div>
  );
}

function BurstCorrectionControl({ value, directionValue, onChange, onDirectionChange, disabled = false, paired = false }) {
  const parsed = parseBurstCorrection(value);
  const direction = parsed.value || value ? parsed.direction : (directionValue || parsed.direction);
  return (
    <div className={`grid min-w-0 gap-2 ${paired ? 'grid-cols-1 xl:grid-cols-[7rem_minmax(0,1fr)]' : 'grid-cols-[7rem_minmax(0,1fr)]'}`}>
      <CycleControl
        value={direction}
        options={OBS_BURST_OPTIONS}
        disabled={disabled}
        ariaLabel="สลับแก้ตำบลกระสุน"
        tone={getRecordToggleTone(direction)}
        onChange={(nextDirection) => {
          onDirectionChange?.(nextDirection);
          onChange(composeBurstCorrection(nextDirection, parsed.value));
        }}
      />
      <RecordInput
        ariaLabel="ค่าแก้ตำบลกระสุน"
        type="number"
        value={parsed.value}
        disabled={disabled}
        onChange={(nextValue) => onChange(composeBurstCorrection(direction || 'สูงขึ้น', nextValue))}
        className="font-numeric"
      />
    </div>
  );
}

function CorrectionSendSwitch({ checked, onChange, disabled = false, axisLabel }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={`ส่งผลการแก้${axisLabel} ${checked ? 'ON' : 'OFF'}`}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`flex min-h-11 w-full flex-col items-center justify-center border px-1 text-center text-label font-bold leading-tight transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${checked ? 'border-lime-300/70 bg-lime-300/15 text-lime-100 active:bg-lime-300/25' : 'border-fdc-border bg-fdc-panel/30 text-fdc-muted active:bg-fdc-olive/20'}`}
    >
      <span>ส่งแก้</span>
      <span>{checked ? 'ON' : 'OFF'}</span>
    </button>
  );
}

function ObservationPairControl({
  value,
  direction,
  options,
  onDirectionChange,
  onValueChange,
  disabled = false,
  directionAriaLabel,
  valueAriaLabel,
  sendCorrection = true,
  onSendCorrectionChange,
  sendCorrectionDisabled = false,
  correctionAxisLabel = '',
}) {
  const displayDirection = options.includes(direction) ? direction : options[0];
  return (
    <div className="grid min-w-0 grid-cols-1 gap-2 xl:grid-cols-[7rem_minmax(0,1fr)]">
      <CycleControl
        value={displayDirection}
        options={options}
        disabled={disabled}
        ariaLabel={directionAriaLabel}
        tone={getRecordToggleTone(displayDirection)}
        onChange={onDirectionChange}
      />
      <div className="grid min-w-0 grid-cols-[minmax(2.75rem,1fr)_4.5rem] gap-2">
        <RecordInput
          ariaLabel={valueAriaLabel}
          type="number"
          value={value}
          disabled={disabled}
          onChange={onValueChange}
          className="font-numeric"
        />
        <CorrectionSendSwitch
          checked={sendCorrection}
          disabled={sendCorrectionDisabled}
          axisLabel={correctionAxisLabel}
          onChange={onSendCorrectionChange}
        />
      </div>
    </div>
  );
}

function ObservationCorrectionPairRow({ label, observation, correction, error = '' }) {
  return (
    <div className="grid min-w-0 grid-cols-[4.25rem_minmax(0,1fr)_minmax(0,1fr)] border-t border-fdc-border/70 sm:grid-cols-[6rem_minmax(0,1fr)_minmax(0,1fr)]">
      <div className="flex min-w-0 items-center px-2 py-3 text-label font-bold text-fdc-muted sm:px-3">
        {label}
      </div>
      <div className="min-w-0 border-l border-fdc-border/70 p-2 sm:p-3">
        {observation}
      </div>
      <div className="min-w-0 border-l border-fdc-border/70 p-2 sm:p-3">
        {correction}
      </div>
      {error ? (
        <div className="col-start-2 col-end-4 border-l border-t border-fdc-yellow-border bg-fdc-yellow-accent px-3 py-2 text-detail font-bold text-fdc-on-yellow" role="status">
          {error}
        </div>
      ) : null}
    </div>
  );
}

function WarningOrderSheet({ onSelect, onClose }) {
  return (
    <ObserverShell title="Warning Order" subtitle="เลือกประเภทคำขอยิง" onClose={onClose} placement="center">
      <div className="space-y-2">
        {WARNING_ORDERS.map((warningOrder) => (
          <button
            key={warningOrder}
            type="button"
            onClick={() => onSelect(warningOrder)}
            className="flex min-h-16 w-full items-center gap-3 border border-fdc-border bg-black/25 px-4 py-3 text-left touch-manipulation transition-colors active:bg-fdc-olive/30"
          >
            <span className="flex h-11 w-14 shrink-0 items-center justify-center border border-fdc-yellow-border font-numeric text-value font-bold text-fdc-yellow-text">
              {formatWarningOrderAbbr(warningOrder)}
            </span>
            <span className="min-w-0 flex-1 text-body font-bold text-fdc-yellow-text">{warningOrder}</span>
          </button>
        ))}
      </div>
    </ObserverShell>
  );
}

function ObserverListPanel({
  open,
  cffMissions,
  selectedMission,
  alertCountsByMission = {},
  onSelectMission,
  onClose,
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[45]" role="dialog" aria-modal="true" aria-label="Observer CFF list">
      <button
        type="button"
        className="absolute inset-0 bg-black/70"
        onClick={onClose}
        aria-label="ปิดรายการ"
      />
      <aside className="absolute inset-y-0 left-0 flex w-[min(86vw,360px)] max-w-full flex-col border-r border-fdc-olive bg-fdc-black shadow-2xl shadow-black/80">
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-fdc-border px-3 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))]">
          <div className="min-w-0">
            <h2 className="text-panel-title font-bold text-fdc-yellow-text">CFF LIST</h2>
            <div className="mt-1 text-detail text-fdc-muted">{cffMissions.length} CFF</div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-11 w-11 shrink-0 items-center justify-center border border-fdc-border text-fdc-yellow-text active:bg-fdc-olive/30"
            aria-label="ปิดรายการ"
            title="ปิดรายการ"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <div className="divide-y divide-fdc-border/70">
            {cffMissions.length ? cffMissions.map((mission) => {
              const selected = mission.id === selectedMission?.id;
              const pendingAlertCount = Number(alertCountsByMission?.[mission.id] || 0);
              const executionRange = observerExecutionRangeLabel(mission);
              const listStatus = resolveObserverCffListStatus(mission);
              return (
                <button
                  type="button"
                  key={mission.id}
                  onClick={() => onSelectMission(mission)}
                  aria-current={selected ? 'true' : undefined}
                  aria-label={`${missionDisplayName(mission)} · ${listStatus.label}${pendingAlertCount ? ` · ใหม่ ${pendingAlertCount} รายการ` : ''}`}
                  className={`observer-cff-list-row grid min-h-16 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b-2 px-1.5 py-2 text-left touch-manipulation transition-colors ${selected ? 'is-selected' : ''}`}
                >
                  <span className="min-w-0">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="observer-cff-list-title truncate text-body font-bold">{missionDisplayName(mission)}</span>
                      {executionRange ? <span className="observer-cff-list-range shrink-0 font-numeric text-label font-bold">{executionRange}</span> : null}
                      {pendingAlertCount ? (
                        <span className="observer-other-target-alert-tag shrink-0 whitespace-nowrap text-micro font-bold" aria-label={`ใหม่ ${pendingAlertCount} รายการ`}>
                          ใหม่ · <span className="font-numeric">{pendingAlertCount}</span>
                        </span>
                      ) : null}
                    </span>
                    <span className="observer-cff-list-detail mt-1 block truncate text-detail">
                      WO {text(mission.cff?.warningOrder)} | METHOD {text(mission.cff?.locMethod)} | {text(mission.cff?.targetDescription)}
                    </span>
                  </span>
                  <span
                    className={`observer-cff-list-status observer-cff-list-status-${listStatus.key} whitespace-nowrap border px-2 py-1 text-micro font-bold`}
                    aria-label={listStatus.requiresAction ? `${listStatus.label} ต้องปฏิบัติ` : listStatus.label}
                  >
                    {listStatus.label}
                  </span>
                </button>
              );
            }) : (
              <div className="min-h-20 py-6 text-center text-body text-fdc-muted">NO CFF</div>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}

function ObserverExecutionHistorySheet({
  mission,
  histories,
  loading,
  error,
  onRetry,
  onSelect,
  onClose,
  pendingFireAlerts = [],
}) {
  if (!mission) return null;
  const rows = Array.isArray(histories) ? histories : [];
  return (
    <ObserverShell
      title={`ประวัติการยิง · ${missionDisplayName(mission)}`}
      subtitle={`${getObserverExecutionCount(mission) || rows.length} ชุดการยิง`}
      onClose={onClose}
      size="xl"
      placement="center"
      fillHeight
      bodyClassName="min-h-0 overflow-y-auto p-3 sm:p-4"
      panelStyle={{ width: 'min(92vw, 860px)', maxWidth: '860px', height: 'min(84dvh, 760px)' }}
    >
      {loading && !rows.length ? (
        <div className="flex min-h-32 items-center justify-center text-body font-bold text-fdc-muted" role="status">
          กำลังโหลดประวัติการยิง...
        </div>
      ) : error ? (
        <div className="flex min-h-32 flex-col items-center justify-center border border-red-400/60 bg-red-950/20 p-4 text-center">
          <div className="text-body font-bold text-red-200">{error}</div>
          <button
            type="button"
            onClick={onRetry}
            className="mt-3 min-h-11 border border-red-300/70 px-4 text-button font-bold text-red-100 active:bg-red-950/40"
          >
            โหลดอีกครั้ง
          </button>
        </div>
      ) : (
        <div className="divide-y divide-fdc-border/80 border border-fdc-border">
          {rows.map((execution) => {
            const sequenceLabel = observerExecutionSequenceLabel(execution, rows.length) || '#1';
            const pendingAlertCount = countObserverFireAlertsForExecution(
              pendingFireAlerts,
              mission.id,
              execution,
            );
            return (
              <button
                type="button"
                key={execution.executionKey}
                onClick={() => onSelect(execution)}
                className="grid min-h-28 w-full grid-cols-[4rem_minmax(0,1fr)] text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-lime-300 active:bg-fdc-olive/30 sm:grid-cols-[5rem_minmax(0,1fr)_auto]"
              >
                <span className="flex flex-col items-center justify-center gap-1 font-numeric text-h3 font-bold text-lime-200">
                  <span>{sequenceLabel}</span>
                  {pendingAlertCount ? (
                    <span className="observer-other-target-alert-tag whitespace-nowrap text-micro font-bold" aria-label={`ใหม่ ${pendingAlertCount} รายการ`}>
                      ใหม่ · {pendingAlertCount}
                    </span>
                  ) : null}
                </span>
                <span className="grid min-w-0 grid-cols-1 gap-x-5 gap-y-2 px-3 py-3 sm:grid-cols-2 sm:px-4">
                  <span className="min-w-0">
                    <span className="block text-micro font-bold text-fdc-muted">ศอย. ควบคุม</span>
                    <span className="mt-0.5 block truncate text-body font-bold text-fdc-yellow-text">{observerExecutionStationLabel(execution)}</span>
                  </span>
                  <span className="min-w-0">
                    <span className="block text-micro font-bold text-fdc-muted">หน่วยยิง · ที่ตั้งยิง</span>
                    <span className="mt-0.5 block truncate text-body font-bold text-fdc-yellow-text">
                      {observerExecutionUnitLabel(execution)} · {text(execution.firingPoint?.name)}
                    </span>
                  </span>
                  <span className="min-w-0">
                    <span className="block text-micro font-bold text-fdc-muted">FIRE แรก</span>
                    <DtgText value={execution.firstFiredAt} className="font-numeric text-detail font-bold text-fdc-yellow-text" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-micro font-bold text-fdc-muted">FIRE ล่าสุด</span>
                    <DtgText value={execution.lastFiredAt} className="font-numeric text-detail font-bold text-fdc-yellow-text" />
                  </span>
                </span>
                <span className="col-span-2 flex items-center justify-between gap-3 border-t border-fdc-border px-3 py-2 sm:col-span-1 sm:flex-col sm:justify-center sm:border-l sm:border-t-0 sm:px-4">
                  <span className="font-numeric text-detail font-bold text-lime-200">{observerExecutionShotLabel(execution)}</span>
                  <span className={`whitespace-nowrap border px-2 py-1 text-micro font-bold ${execution.legacy ? 'border-fdc-border text-fdc-muted' : getStatusTone(execution.status)}`}>
                    {getObserverExecutionStatusLabel(execution.status)}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </ObserverShell>
  );
}

function CffSheet({ warningOrder, observerId, onClose, onSubmitted }) {
  return (
    <ObserverShell
      title="CALL FOR FIRE"
      subtitle={`Warning Order: ${warningOrder}`}
      onClose={onClose}
      size="xl"
      fillHeight
      panelClassName="observer-cff-shell"
      bodyClassName="min-h-0 overflow-hidden p-0"
    >
      <div className="cff-call-fire-modal observer-cff-sheet h-full min-h-0 overflow-hidden">
        <div className="cff-call-fire-panel h-full min-h-0 overflow-hidden">
          <CFFForm
            key={`observer-cff-${warningOrder}`}
            initialWarningOrder={warningOrder}
            lockWarningOrder
            lockedObserverId={observerId}
            onSubmitted={onSubmitted}
            presentation="observer"
          />
        </div>
      </div>
    </ObserverShell>
  );
}

function EditCffSheet({ mission, onClose, onSaved, onAccessDenied }) {
  const [draft, setDraft] = useState(() => ({
    targetDescription: mission?.cff?.targetDescription || '',
    size: mission?.cff?.size || '',
    projectile: mission?.cff?.projectile || '',
    fuze: mission?.cff?.fuze || '',
    methodOfControl: mission?.cff?.methodOfControl || '',
    remarks: mission?.cff?.remarks || '',
    targetEasting: mission?.cff?.targetEasting == null ? '' : String(mission.cff.targetEasting),
    targetNorthing: mission?.cff?.targetNorthing == null ? '' : String(mission.cff.targetNorthing),
    targetAltitude: mission?.cff?.targetAltitude == null ? '' : String(mission.cff.targetAltitude),
  }));
  const [saving, setSaving] = useState(false);

  function setField(field, value) {
    setDraft((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSave() {
    if (!mission?.id) return;
    setSaving(true);
    try {
      const nextCff = {
        ...(mission.cff || {}),
        targetDescription: draft.targetDescription,
        size: draft.size,
        projectile: draft.projectile,
        fuze: draft.fuze,
        methodOfControl: draft.methodOfControl,
        remarks: draft.remarks,
        targetEasting: mission?.cff?.locMethod === 'grid'
          ? normalizeScenarioGridInput(draft.targetEasting)
          : numberOrNull(draft.targetEasting),
        targetNorthing: mission?.cff?.locMethod === 'grid'
          ? normalizeScenarioGridInput(draft.targetNorthing)
          : numberOrNull(draft.targetNorthing),
        targetAltitude: numberOrNull(draft.targetAltitude),
        ...(mission?.cff?.locMethod === 'grid' ? {
          gridEasting: normalizeScenarioGridInput(draft.targetEasting),
          gridNorthing: normalizeScenarioGridInput(draft.targetNorthing),
        } : {}),
      };
      const { data } = await api.put(`/missions/${mission.id}/cff`, { cff: nextCff });
      toast.success('บันทึก CFF แล้ว');
      onSaved?.(data);
      onClose();
    } catch (error) {
      if (isObserverAccessError(error)) onAccessDenied?.();
      toast.error(error.response?.data?.error || 'บันทึก CFF ไม่ได้');
    } finally {
      setSaving(false);
    }
  }

  return (
    <ObserverShell title="แก้ไข CFF" subtitle={missionDisplayName(mission)} onClose={onClose}>
      <div className="space-y-3">
        <TextInput label="ลักษณะเป้าหมาย" value={draft.targetDescription} onChange={(value) => setField('targetDescription', value)} />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <TextInput label="Size" value={draft.size} onChange={(value) => setField('size', value)} />
          <TextInput label="Projectile" value={draft.projectile} onChange={(value) => setField('projectile', value)} />
          <TextInput label="Fuze" value={draft.fuze} onChange={(value) => setField('fuze', value)} />
          <TextInput label="Method Of Control" value={draft.methodOfControl} onChange={(value) => setField('methodOfControl', value)} />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <TextInput label="Grid E" value={draft.targetEasting} onChange={(value) => setField('targetEasting', value)} grid />
          <TextInput label="Grid N" value={draft.targetNorthing} onChange={(value) => setField('targetNorthing', value)} grid />
          <TextInput label="Altitude" type="number" value={draft.targetAltitude} onChange={(value) => setField('targetAltitude', value)} />
        </div>
        <TextInput label="Remarks" value={draft.remarks} onChange={(value) => setField('remarks', value)} />
        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="min-h-14 w-full bg-fdc-yellow-accent px-4 text-button font-bold text-black transition-opacity disabled:opacity-45 active:bg-fdc-yellow-accent-pressed"
        >
          {saving ? 'กำลังบันทึก...' : 'บันทึก CFF'}
        </button>
      </div>
    </ObserverShell>
  );
}

function SequentialObservationControl({
  value,
  direction,
  options,
  onDirectionChange,
  onValueChange,
  directionAriaLabel,
  valueAriaLabel,
  disabled = false,
  automaticBurstType = false,
}) {
  const hasNumericValue = String(value ?? '').trim() !== '' && Number.isFinite(Number(value));
  const automaticDirection = !hasNumericValue
    ? 'รอใส่'
    : Number(value) === 0 ? 'กระทบแตก' : 'แตกอากาศ';
  const displayDirection = automaticBurstType
    ? automaticDirection
    : options.includes(direction) ? direction : options[0];
  const directionOptions = automaticBurstType ? [automaticDirection] : options;
  return (
    <div className="grid min-w-0 grid-cols-[7rem_minmax(0,1fr)] gap-2">
      <CycleControl
        value={displayDirection}
        options={directionOptions}
        disabled={disabled || automaticBurstType}
        ariaLabel={directionAriaLabel}
        tone={getRecordToggleTone(displayDirection)}
        onChange={onDirectionChange}
      />
      <RecordInput
        ariaLabel={valueAriaLabel}
        type="number"
        value={value}
        disabled={disabled}
        onChange={onValueChange}
        className="font-numeric"
      />
    </div>
  );
}

function SequentialCorrectionRow({ label, correction, helper = null }) {
  return (
    <div className="grid min-w-0 grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-2 border-t border-fdc-border/70 p-3">
      <div className="text-center text-label font-bold text-fdc-muted">{label}</div>
      <div className="min-w-0">
        {correction}
        {helper}
      </div>
    </div>
  );
}

function SequentialRecordSheet({
  mission,
  onClose,
  onSaved,
  onAccessDenied,
  readOnly = false,
  fireSignal = null,
  onOpenHistory,
}) {
  const [stage, setStage] = useState('waiting');
  const [activeObservationShot, setActiveObservationShot] = useState(null);
  const [draft, setDraft] = useState(EMPTY_ROUND_DRAFT);
  const [saving, setSaving] = useState(false);
  const [actionOpen, setActionOpen] = useState(false);
  const [actionType, setActionType] = useState('');
  const [correctionSourceFuze, setCorrectionSourceFuze] = useState(null);
  const [formError, setFormError] = useState('');
  const [evidenceOpen, setEvidenceOpen] = useState(false);
  const [evidenceSaving, setEvidenceSaving] = useState(false);
  const [evidenceFuze, setEvidenceFuze] = useState('Q');
  const [evidenceRangeSign, setEvidenceRangeSign] = useState('+');
  const [evidenceRangeAmount, setEvidenceRangeAmount] = useState(0);
  const [evidenceSelectedDeflections, setEvidenceSelectedDeflections] = useState([]);
  const [evidenceObservationDrafts, setEvidenceObservationDrafts] = useState({});
  const [evidenceSelectedTimeShots, setEvidenceSelectedTimeShots] = useState([]);
  const [evidenceTimeShotDrafts, setEvidenceTimeShotDrafts] = useState({});
  const [evidenceTimeCondition, setEvidenceTimeCondition] = useState('');

  const recordProjection = useMemo(
    () => buildObserverRecordProjection(mission?.rounds || []),
    [mission?.rounds],
  );
  const roundEntries = recordProjection.entries;
  const recordMode = getObserverRecordMode(mission);
  const isFireForEffectWorkflow = recordMode === 'FIRE_FOR_EFFECT';
  const isEndOfMissionOnlyWorkflow = recordMode === 'END_OF_MISSION_ONLY';
  const nextActionOptions = getObserverNextActionOptions(recordMode);
  const executionContextPayload = observerExecutionContextPayload(fireSignal);
  const firedShotNumbers = Array.isArray(fireSignal?.firedShotNumbers) ? fireSignal.firedShotNumbers : [];
  const evidenceMission = useMemo(() => ({
    ...mission,
    rounds: recordProjection.evidenceRounds,
  }), [mission, recordProjection.evidenceRounds]);
  const observerOtFactor = useMemo(
    () => computeRecordEvidenceOtFactor(evidenceMission),
    [evidenceMission],
  );
  const evidenceData = useMemo(
    () => buildManualObservationEvidenceData(evidenceMission, { firedShotNumbers }),
    [evidenceMission, firedShotNumbers],
  );
  useEffect(() => {
    if (!evidenceOpen) return;
    const hydrated = buildRecordEvidenceOpenState(evidenceData);
    setEvidenceObservationDrafts((current) => (
      mergeRecordEvidenceDrafts(current, hydrated.observationDrafts)
    ));
    setEvidenceTimeShotDrafts((current) => (
      mergeRecordEvidenceDrafts(current, hydrated.timeShotDrafts)
    ));
    setEvidenceSelectedDeflections((current) => (
      current.length ? current : hydrated.selectedDeflectionKeys
    ));
    setEvidenceSelectedTimeShots((current) => (
      current.length ? current : hydrated.selectedTimeShotKeys
    ));
  }, [evidenceData, evidenceOpen]);
  const nextCorrectionShot = Math.max(
    recordProjection.nextRoundStart,
    fireSignal?.canSubmitCorrection ? Number(fireSignal.requiredShotNumber || 0) : 0,
    Number(fireSignal?.activeGroup?.end || 0) + 1,
  );
  const priorCorrectionEntry = useMemo(() => [...roundEntries]
    .reverse()
    .find((entry) => Number(entry.end) < Number(nextCorrectionShot)) || null, [nextCorrectionShot, roundEntries]);
  const previousObservationResult = useMemo(() => findLatestObserverObservationBeforeShot(
    mission?.rounds || [],
    activeObservationShot,
  ), [activeObservationShot, mission?.rounds]);
  const previousObservationDraft = useMemo(() => (
    previousObservationResult?.round ? buildRoundDraft(previousObservationResult.round) : null
  ), [previousObservationResult]);
  const previousObservationHints = useMemo(() => buildPreviousObservationHints(
    previousObservationDraft,
    previousObservationResult?.shotNumber,
  ), [previousObservationDraft, previousObservationResult?.shotNumber]);
  const previousCorrectionDraft = useMemo(() => (
    priorCorrectionEntry?.round ? buildRoundDraft(priorCorrectionEntry.round) : null
  ), [priorCorrectionEntry]);
  const previousCorrectionHints = useMemo(() => buildPreviousCorrectionHints(
    previousCorrectionDraft,
    priorCorrectionEntry?.end,
  ), [previousCorrectionDraft, priorCorrectionEntry?.end]);
  const initialMissionFuze = isFireForEffectWorkflow
    ? mission?.fireOrder?.fuzeEffect
      || mission?.fireOrder?.fuzeFFE
      || mission?.fireOrder?.fuze
      || mission?.cff?.fuze
      || EMPTY_ROUND_DRAFT.fuze
    : mission?.fireOrder?.fuzeAdj
      || mission?.fireOrder?.fuze
      || mission?.cff?.fuze
      || EMPTY_ROUND_DRAFT.fuze;
  const initialMissionShell = isFireForEffectWorkflow
    ? mission?.fireOrder?.projectileEffect
      || mission?.fireOrder?.shellFFE
      || mission?.fireOrder?.shell
      || mission?.cff?.projectile
      || EMPTY_ROUND_DRAFT.shell
    : mission?.fireOrder?.projectileAdj
      || mission?.fireOrder?.shellAdj
      || mission?.fireOrder?.shell
      || mission?.cff?.projectile
      || EMPTY_ROUND_DRAFT.shell;
  const observationAxisPolicy = getObserverObservationAxisPolicy(draft.fuze);
  const correctionAxisPolicy = getObserverCorrectionAxisPolicy({
    sourceFuze: correctionSourceFuze,
    nextFuze: draft.fuze,
  });
  const groupStart = Number(fireSignal?.activeGroup?.start || activeObservationShot || 0);
  const groupEnd = Number(fireSignal?.activeGroup?.end || activeObservationShot || 0);
  const groupCount = Math.max(1, Number(fireSignal?.activeGroup?.count || 1));
  const groupPosition = activeObservationShot && groupStart
    ? Math.min(groupCount, Math.max(1, Number(activeObservationShot) - groupStart + 1))
    : 1;

  function draftForObservation(shotNumber) {
    const correctionShot = Number(shotNumber) + 1;
    const sourceEntry = roundEntries.find((entry) => (
      Number(shotNumber) >= Number(entry.start) && Number(shotNumber) <= Number(entry.end)
    )) || [...roundEntries].reverse().find((entry) => Number(entry.end) < correctionShot) || null;
    const sourceDraft = sourceEntry ? buildRoundDraft(sourceEntry.round) : null;
    const savedObservation = findObserverObservationRound(mission?.rounds || [], shotNumber);
    const observationDraft = savedObservation ? buildRoundDraft(savedObservation) : EMPTY_ROUND_DRAFT;
    return {
      ...EMPTY_ROUND_DRAFT,
      fireType: 'ปรับการยิง',
      observedDeflection: observationDraft.observedDeflection,
      observedDeflectionSide: observationDraft.observedDeflectionSide || EMPTY_ROUND_DRAFT.observedDeflectionSide,
      observedRange: observationDraft.observedRange,
      observedRangeSide: observationDraft.observedRangeSide || EMPTY_ROUND_DRAFT.observedRangeSide,
      observedBurst: observationDraft.observedBurst,
      observedBurstDirection: observationDraft.observedBurstDirection || EMPTY_ROUND_DRAFT.observedBurstDirection,
      correctionDeflection: '',
      correctionRangeSide: 'เพิ่ม',
      correctionRange: '',
      correctionBurst: '',
      correctionBurstDirection: 'สูงขึ้น',
      shell: sourceDraft?.shell || initialMissionShell,
      fuze: sourceEntry?.round?.ammo?.fuze || initialMissionFuze,
      count: '1',
      roundLabel: String(correctionShot),
    };
  }

  function openObservation(shotNumber) {
    const normalizedShot = Math.max(1, Number(shotNumber) || 1);
    setActiveObservationShot(normalizedShot);
    const observationDraft = draftForObservation(normalizedShot);
    setDraft(observationDraft);
    setCorrectionSourceFuze(observationDraft.fuze);
    setActionType('');
    setActionOpen(false);
    setFormError('');
    setStage('observation');
  }

  function prepareNextAction() {
    const previousAmmo = resolveObserverRepeatFireAmmo({
      previousRound: priorCorrectionEntry?.round,
      currentDraft: draft,
      initialShell: initialMissionShell,
      initialFuze: initialMissionFuze,
    });
    const sourceFuze = previousAmmo.fuze || EMPTY_ROUND_DRAFT.fuze;
    const savedObservation = findObserverObservationRound(
      mission?.rounds || [],
      Math.max(1, Number(nextCorrectionShot) - 1),
    );
    const savedObservationDraft = savedObservation ? buildRoundDraft(savedObservation) : null;
    setCorrectionSourceFuze(sourceFuze);
    setDraft((current) => ({
      ...EMPTY_ROUND_DRAFT,
      ...current,
      ...(savedObservationDraft || {}),
      ...deriveCorrectionDraftFromObservation(
        savedObservationDraft || current,
        observerOtFactor,
      ),
      fireType: 'ปรับการยิง',
      shell: previousAmmo.shell || current.shell || EMPTY_ROUND_DRAFT.shell,
      fuze: sourceFuze,
      count: '1',
      roundLabel: String(nextCorrectionShot),
    }));
    setActionType('');
    setFormError('');
    setStage('action');
    setActionOpen(true);
  }

  useEffect(() => {
    const canonicalStage = getObserverSequentialStage(fireSignal, mission?.status);
    if (canonicalStage.stage === 'ended') {
      setStage('ended');
      setActionOpen(false);
      return;
    }
    if (stage !== 'waiting') return;
    if (canonicalStage.stage === 'observation') {
      openObservation(canonicalStage.shotNumber);
      return;
    }
    if (canonicalStage.stage === 'action') prepareNextAction();
  }, [fireSignal?.canSubmitCorrection, fireSignal?.canSubmitEndOfMission, fireSignal?.canSubmitObservation, fireSignal?.requiredShotNumber, mission?.id, mission?.status, stage]);

  function updateObservedDeflection(patch) {
    setDraft((current) => {
      const next = { ...current, ...patch };
      const derived = deriveCorrectionDeflectionFromObservation(
        next.observedDeflectionSide,
        next.observedDeflection,
        observerOtFactor,
      );
      return { ...next, correctionDeflection: derived.value };
    });
  }

  function updateObservedRange(patch) {
    setDraft((current) => {
      const next = { ...current, ...patch };
      const derived = deriveCorrectionRangeFromObservation(next.observedRangeSide, next.observedRange);
      return { ...next, correctionRangeSide: derived.side, correctionRange: derived.value };
    });
  }

  function updateObservedBurst(patch) {
    setDraft((current) => {
      const next = { ...current, ...patch };
      const derived = deriveCorrectionBurstFromObservation(next.observedBurstDirection, next.observedBurst);
      return {
        ...next,
        correctionBurst: derived.label,
        correctionBurstDirection: derived.direction,
      };
    });
  }

  function hasObservationValue() {
    return [
      observationAxisPolicy.deflection ? draft.observedDeflection : '',
      observationAxisPolicy.range ? draft.observedRange : '',
      observationAxisPolicy.burst ? draft.observedBurst : '',
    ]
      .some((value) => String(value ?? '').trim() !== '');
  }

  function changeCorrectionFuze(value) {
    setDraft((current) => ({ ...current, fuze: value }));
  }

  function requestClose() {
    const hasUnsavedDraft = (
      (stage === 'observation' && hasObservationValue())
      || stage === 'correction'
    );
    if (hasUnsavedDraft && !window.confirm('มีข้อมูลที่ยังไม่บันทึก ต้องการปิดหน้าต่างหรือไม่')) return;
    onClose();
  }

  async function saveObservation() {
    setSaving(true);
    setFormError('');
    try {
      const observationShot = Number(activeObservationShot);
      await api.put(`/missions/${mission.id}/observer-records/${observationShot + 1}`, {
        ...executionContextPayload,
        observation: buildObservationPayload(draft, observationShot, observationAxisPolicy),
        correction: null,
        noFire: false,
        endOfMission: false,
      });
      toast.success(`บันทึกผลการตรวจนัดที่ ${observationShot} แล้ว`);
      await onSaved?.();

      if (groupEnd > observationShot) {
        const nextFiredPending = getNextPendingGroupObservation(
          fireSignal?.pendingObservationShots,
          observationShot,
          groupEnd,
        );
        if (nextFiredPending) openObservation(nextFiredPending);
        else setStage('waiting');
        return;
      }
      prepareNextAction();
    } catch (error) {
      if (isObserverAccessError(error)) onAccessDenied?.();
      setFormError(error.response?.data?.error || 'บันทึกผลการตรวจไม่ได้');
    } finally {
      setSaving(false);
    }
  }

  function chooseAction(type) {
    setActionType(type);
    setFormError('');
    if (type === 'ยิงซ้ำ') {
      const previousAmmo = resolveObserverRepeatFireAmmo({
        previousRound: priorCorrectionEntry?.round,
        currentDraft: draft,
        initialShell: initialMissionShell,
        initialFuze: initialMissionFuze,
      });
      setDraft((current) => ({
        ...current,
        fireType: type,
        correctionDeflection: '',
        correctionRangeSide: '',
        correctionRange: '',
        correctionBurst: '',
        correctionBurstDirection: '',
        shell: previousAmmo.shell || current.shell,
        fuze: previousAmmo.fuze || current.fuze,
      }));
      return;
    }
    if (type !== 'จบภารกิจ') {
      setDraft((current) => ({
        ...current,
        ...deriveCorrectionDraftFromObservation(current, observerOtFactor),
        fireType: type,
      }));
    }
  }

  async function finishMissionOnly() {
    setSaving(true);
    try {
      await api.put(`/missions/${mission.id}/status`, {
        ...executionContextPayload,
        status: 'END_OF_MISSION',
      });
      toast.success('บันทึก END OF MISSION แล้ว');
      await onSaved?.();
      setActionOpen(false);
      onClose();
    } catch (error) {
      if (isObserverAccessError(error)) onAccessDenied?.();
      setFormError(error.response?.data?.error || 'บันทึก EOM ไม่ได้');
    } finally {
      setSaving(false);
    }
  }

  function proceedFromAction() {
    if (!actionType) {
      setFormError('เลือกการปฏิบัติต่อไป');
      return;
    }
    if (actionType === 'จบภารกิจ') {
      finishMissionOnly();
      return;
    }
    if (isFireForEffectWorkflow) {
      if (!isObserverRepeatFireAction(actionType)) {
        setFormError('FIRE FOR EFFECT เลือกยิงต่อได้เฉพาะ ยิงซ้ำ หรือ จบภารกิจ');
        return;
      }
    }
    setStage('correction');
    setActionOpen(false);
  }

  function openRecordEvidence() {
    const isTime = normalizeObserverFuzePhase(draft.fuze) === 'TIME';
    const hydrated = buildRecordEvidenceOpenState(evidenceData);
    setEvidenceFuze(isTime ? 'TIME' : 'Q');
    setEvidenceRangeSign(draft.correctionRangeSide === 'ลด' ? '-' : '+');
    setEvidenceRangeAmount(Number(draft.correctionRange) || 0);
    setEvidenceSelectedDeflections(hydrated.selectedDeflectionKeys);
    setEvidenceSelectedTimeShots(hydrated.selectedTimeShotKeys);
    setEvidenceObservationDrafts(hydrated.observationDrafts);
    setEvidenceTimeShotDrafts(hydrated.timeShotDrafts);
    setEvidenceTimeCondition('');
    setEvidenceOpen(true);
  }

  async function saveRecordEvidenceDraft() {
    setEvidenceSaving(true);
    try {
      let patch;
      if (evidenceFuze === 'TIME') {
        const selectedSet = new Set(evidenceSelectedTimeShots);
        const selectedValues = evidenceData.timeRecords
          .filter((record) => selectedSet.has(record.key))
          .map((record) => ({
            record,
            shot: {
              type: evidenceTimeShotDrafts[record.key]?.type ?? record.defaultType ?? '',
              value: evidenceTimeShotDrafts[record.key]?.value ?? record.defaultValue ?? '',
            },
          }));
        const ready = selectedValues.length === 4 && selectedValues.every(({ shot }) => (
          shot.type === 'ท' || (shot.type === 'อ' && Number.isFinite(Number(shot.value)))
        ));
        if (!ready) throw new Error('เลือกนัด ช.เวลา 4 นัดและกรอกผลการตรวจให้ครบ');
        const airCount = selectedValues.filter(({ shot }) => shot.type === 'อ').length;
        const condition = ({ 4: 'air4', 3: 'air3-impact1', 2: 'air2-impact2', 1: 'air1-impact3' })[airCount] || '';
        const result = computeRecordEvidenceTimeBurst(
          evidenceData.timeRecords,
          evidenceSelectedTimeShots,
          evidenceTimeShotDrafts,
          condition,
          evidenceData.otFactor,
        );
        if (!result.valid) throw new Error('เลือกข้อมูล ช.เวลา ให้ครบตามเงื่อนไข');
        await api.put(`/missions/${mission.id}/observations`, {
          ...executionContextPayload,
          observations: selectedValues.map(({ record, shot }) => ({
            shotNumber: record.shotNumber,
            mode: 'TIME',
            shell: record.shell,
            fuze: 'TIME',
            burstHeightType: shot.type,
            burstHeightValue: shot.type === 'อ' ? shot.value : null,
          })),
        });
        patch = {
          fireType: RECORD_EVIDENCE_FIRE_TYPE,
          correctionBurst: result.correctionBurst || '—',
          correctionBurstDirection: result.correctionBurstDirection || '',
          fuze: 'TIME',
        };
      } else {
        const selectedSet = new Set(evidenceSelectedDeflections);
        const selectedRecords = evidenceData.deflectionRecords
          .filter((record) => selectedSet.has(record.key))
          .map((record) => {
            const next = evidenceObservationDrafts[record.key] || {};
            const side = next.side ?? record.side ?? '';
            const value = next.value ?? record.value ?? '';
            return {
              ...record,
              side,
              value,
              signed: value === '' || value == null
                ? null
                : Number(value) === 0 ? 0 : side === 'ซ้าย' ? Math.abs(Number(value)) : side === 'ขวา' ? -Math.abs(Number(value)) : null,
            };
          });
        if (!selectedRecords.length || selectedRecords.some((record) => !Number.isFinite(record.signed))) {
          throw new Error('เลือกนัดและกรอกผลการตรวจทางทิศให้ครบ');
        }
        const range = getRecordEvidenceRangeCorrection(evidenceRangeSign, evidenceRangeAmount);
        const deflection = computeRecordEvidenceDeflection(selectedRecords, evidenceSelectedDeflections, evidenceData.otFactor);
        await api.put(`/missions/${mission.id}/observations`, {
          ...executionContextPayload,
          observations: selectedRecords.map((record) => ({
            shotNumber: record.shotNumber,
            mode: 'Q',
            shell: record.shell,
            fuze: record.fuze,
            observedDeflectionSide: Number(record.value) === 0 ? null : record.side,
            observedDeflection: Number(record.value),
          })),
        });
        patch = {
          fireType: RECORD_EVIDENCE_FIRE_TYPE,
          correctionDeflection: deflection.label === '—' ? '' : deflection.label,
          correctionRangeSide: range.side || '',
          correctionRange: range.value == null ? '' : String(range.value),
          fuze: 'Q',
        };
      }
      setDraft((current) => ({ ...current, ...patch }));
      setActionType(RECORD_EVIDENCE_FIRE_TYPE);
      setStage('correction');
      setActionOpen(false);
      setEvidenceOpen(false);
      await onSaved?.();
      toast.success('คำนวณบันทึกหลักฐานฯ แล้ว');
    } catch (error) {
      if (isObserverAccessError(error)) onAccessDenied?.();
      toast.error(error.response?.data?.error || error.message || 'คำนวณบันทึกหลักฐานฯ ไม่ได้');
    } finally {
      setEvidenceSaving(false);
    }
  }

  async function saveCorrection(endOfMission = false) {
    const correctionShot = Number(nextCorrectionShot);
    const effectiveFireType = actionType || draft.fireType || 'ปรับการยิง';
    const count = positiveInteger(draft.count, 1);
    const baseCorrectionDraft = {
      ...draft,
      fireType: effectiveFireType,
      count: String(count),
      roundLabel: formatRoundLabelRange(correctionShot, count),
    };
    const correctionDraft = effectiveFireType === 'ยิงซ้ำ'
      ? baseCorrectionDraft
      : fillBlankObserverCorrectionWithZeros(baseCorrectionDraft, correctionAxisPolicy);
    setSaving(true);
    setFormError('');
    try {
      await api.put(`/missions/${mission.id}/observer-records/${correctionShot}`, {
        ...executionContextPayload,
        observation: null,
        correction: buildCorrectionPayload(correctionDraft, null, DEFAULT_CORRECTION_SEND_MODES, correctionAxisPolicy),
        roundId: null,
        noFire: false,
        endOfMission,
      });
      toast.success(endOfMission ? 'บันทึกหลักฐานฯ + จภ. แล้ว' : 'บันทึกคำสั่งยิงถัดไปแล้ว');
      await onSaved?.();
      setActionOpen(false);
      onClose();
    } catch (error) {
      if (isObserverAccessError(error)) onAccessDenied?.();
      setFormError(error.response?.data?.error || 'บันทึกผลการแก้ไม่ได้');
    } finally {
      setSaving(false);
    }
  }

  const displayedCorrectionRangeSide = draft.correctionRangeSide || 'เพิ่ม';
  const displayedCorrectionBurstDirection = draft.correctionBurstDirection || getBurstCorrectionDirection(draft.correctionBurst);
  const repeatFireAction = isObserverRepeatFireAction(actionType);
  const evidenceHasRecords = evidenceData.deflectionRecords.length > 0 || evidenceData.timeRecords.length > 0;
  const preliminaryDeflectionPreview = formatObserverDeflectionPreview(
    draft.observedDeflectionSide,
    draft.observedDeflection,
    observerOtFactor,
  );
  const deflectionNeedsOtFactor = (
    String(draft.observedDeflection ?? '').trim() !== ''
    && Number(draft.observedDeflection) !== 0
    && !isValidObserverOtFactor(observerOtFactor)
  );
  const stepNumber = stage === 'observation' ? 1 : stage === 'action' ? 2 : stage === 'correction' ? 3 : 0;

  return (
    <>
      <ObserverShell
        title="บันทึกผลการยิง"
        subtitle={observerRecordSubtitle(mission)}
        onClose={requestClose}
        size="lg"
        placement="center"
        fillHeight
        bodyClassName="overflow-hidden"
        panelStyle={OBSERVER_SEQUENTIAL_MODAL_STYLE}
        headerActions={(
          <button
            type="button"
            onClick={onOpenHistory}
            className="min-h-11 shrink-0 border border-fdc-border px-3 text-button font-bold text-fdc-yellow-text transition-colors active:bg-fdc-olive/25"
          >
            ประวัติ
          </button>
        )}
      >
        <div className="mx-auto flex h-full min-h-0 w-full max-w-5xl flex-col border-x border-fdc-border/70">
          <div className="sr-only" aria-live="polite">
            {stepNumber ? `ขั้น ${stepNumber} จาก 3` : 'สถานะการยิง'} · {stage === 'observation'
              ? `ผลการตรวจ นัดที่ ${activeObservationShot}${groupCount > 1 ? ` ลำดับ ${groupPosition} จาก ${groupCount}` : ''}`
              : stage === 'correction'
                ? `ผลการแก้ นัดที่ ${nextCorrectionShot}`
                : stage === 'action' ? 'การปฏิบัติต่อไป' : stage === 'ended' ? 'จบภารกิจแล้ว' : `รอ FIRE นัดที่ ${fireSignal?.requiredShotNumber || 1}`}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {stage === 'observation' ? (
              <div className="divide-y divide-fdc-border/70">
                <div className="observer-sequential-step-title px-3 py-4 text-center text-h3 font-bold">
                  <span>บันทึก</span>
                  <span className="underline decoration-2 underline-offset-4">ผลการตรวจ</span>
                  <span>นัดที่ {activeObservationShot || fireSignal?.requiredShotNumber || 1}</span>
                </div>
                <div className="grid gap-3 p-3">
                  <RecordField label="สกต.">
                    <SequentialObservationControl
                      value={draft.observedBurst}
                      direction={draft.observedBurstDirection}
                      options={OBS_OBSERVED_BURST_OPTIONS}
                      directionAriaLabel="สลับผลการตรวจ สกต."
                      valueAriaLabel="ค่าผลการตรวจ สกต."
                      automaticBurstType={observationAxisPolicy.isTime}
                      onDirectionChange={(value) => updateObservedBurst({ observedBurstDirection: value })}
                      onValueChange={(value) => updateObservedBurst({ observedBurst: value })}
                    />
                    <PreviousResultHint>{previousObservationHints.burst}</PreviousResultHint>
                  </RecordField>
                  <RecordField label="ทางระยะ">
                    <SequentialObservationControl
                      value={draft.observedRange}
                      direction={draft.observedRangeSide}
                      options={OBS_OBSERVED_RANGE_OPTIONS}
                      directionAriaLabel="สลับผลการตรวจทางระยะ"
                      valueAriaLabel="ค่าผลการตรวจทางระยะ"
                      disabled={!observationAxisPolicy.range}
                      onDirectionChange={(value) => updateObservedRange({ observedRangeSide: value })}
                      onValueChange={(value) => updateObservedRange({ observedRange: value })}
                    />
                    <PreviousResultHint>{previousObservationHints.range}</PreviousResultHint>
                  </RecordField>
                  <RecordField label="ทางทิศ">
                    <SequentialObservationControl
                      value={draft.observedDeflection}
                      direction={draft.observedDeflectionSide}
                      options={OBS_OBSERVED_DEFLECTION_OPTIONS}
                      directionAriaLabel="สลับผลการตรวจทางทิศ"
                      valueAriaLabel="ค่าผลการตรวจทางทิศ"
                      disabled={!observationAxisPolicy.deflection}
                      onDirectionChange={(value) => updateObservedDeflection({ observedDeflectionSide: value })}
                      onValueChange={(value) => updateObservedDeflection({ observedDeflection: value })}
                    />
                    <PreviousResultHint>{previousObservationHints.deflection}</PreviousResultHint>
                  </RecordField>
                </div>
              </div>
            ) : stage === 'correction' ? (
              <div className="divide-y divide-fdc-border/70">
                <div className="grid grid-cols-[minmax(0,0.8fr)_minmax(0,0.8fr)_minmax(7.5rem,1.2fr)] gap-2 p-3">
                  <RecordField label="กส." labelClassName="text-center">
                    <RecordSelect ariaLabel="กส." value={draft.shell} options={OBS_SHELL_OPTIONS} disabled={repeatFireAction} onChange={(value) => setDraft((current) => ({ ...current, shell: value }))} />
                  </RecordField>
                  <RecordField label="ชนวน" labelClassName="text-center">
                    <RecordSelect ariaLabel="ชนวน" value={draft.fuze} options={OBS_FUZE_OPTIONS.map((value) => ({ value, label: formatFuzeLabel(value) }))} disabled={repeatFireAction} onChange={changeCorrectionFuze} />
                  </RecordField>
                  <RecordField label="นัด" labelClassName="text-center">
                    <CountStepper compact value={draft.count} onChange={(value) => setDraft((current) => ({ ...current, count: value }))} />
                  </RecordField>
                </div>
                {!repeatFireAction ? (
                  <div className="bg-fdc-panel/25 px-3 py-2 text-center text-panel-title font-bold text-fdc-yellow-text">
                    ส่งผลการแก้
                  </div>
                ) : null}
                {!repeatFireAction && deflectionNeedsOtFactor ? (
                  <div className="border-b border-fdc-yellow-border bg-fdc-yellow-accent px-3 py-2 text-center text-detail font-bold text-fdc-on-yellow" role="alert">
                    คำนวณผลการแก้ทางทิศไม่ได้ เนื่องจากไม่มี ฟตม. กรุณากรอกผลการแก้ทางทิศเอง
                  </div>
                ) : null}
                {repeatFireAction ? (
                  <div className="border-t border-fdc-border/70 bg-black/35 px-3 py-3 text-center text-detail font-bold text-fdc-yellow-text" role="status">
                    ยิงซ้ำใช้หลักฐานยิงเดิม · แก้ไขได้เฉพาะจำนวนนัด · ไม่ส่งผลการแก้เดิมซ้ำ
                  </div>
                ) : correctionAxisPolicy.isTime ? (
                  <div className="border-t border-fdc-border/70 bg-fdc-panel/25 px-3 py-2 text-detail font-bold text-fdc-yellow-text" role="status">
                    {correctionAxisPolicy.firstTimeTransition
                      ? 'เปลี่ยนเป็น ช.เวลา นัดแรก · ยังส่งผลการแก้ทางทิศและทางระยะได้'
                      : 'ช.เวลา · ส่งผลการแก้เฉพาะ สกต.'}
                  </div>
                ) : null}
                {!repeatFireAction ? <div>
                  <SequentialCorrectionRow
                    label="ทางทิศ"
                    correction={<DirectionCorrectionControl value={draft.correctionDeflection} disabled={!correctionAxisPolicy.deflection} onChange={(value) => setDraft((current) => ({ ...current, correctionDeflection: value }))} />}
                    helper={<>
                      <PreviousResultHint>{previousCorrectionHints.deflection}</PreviousResultHint>
                      {correctionAxisPolicy.deflection && preliminaryDeflectionPreview ? (
                        <div className="observer-sequential-correction-preview mt-2 text-center text-detail font-bold" aria-label="ผลการแก้ทางทิศเบื้องต้น">
                          {preliminaryDeflectionPreview}
                        </div>
                      ) : null}
                    </>}
                  />
                  <SequentialCorrectionRow
                    label="ทางระยะ"
                    correction={<RangeCorrectionControl side={displayedCorrectionRangeSide} value={draft.correctionRange} disabled={!correctionAxisPolicy.range} onSideChange={(value) => setDraft((current) => ({ ...current, correctionRangeSide: value }))} onValueChange={(value) => setDraft((current) => ({ ...current, correctionRange: value }))} />}
                    helper={<PreviousResultHint>{previousCorrectionHints.range}</PreviousResultHint>}
                  />
                  <SequentialCorrectionRow
                    label="สกต."
                    correction={<BurstCorrectionControl value={draft.correctionBurst} directionValue={displayedCorrectionBurstDirection} onDirectionChange={(value) => setDraft((current) => ({ ...current, correctionBurstDirection: value }))} onChange={(value) => setDraft((current) => ({ ...current, correctionBurst: value }))} />}
                    helper={<PreviousResultHint>{previousCorrectionHints.burst}</PreviousResultHint>}
                  />
                </div> : null}
              </div>
            ) : (
              <div className="flex min-h-full flex-col items-center justify-center gap-3 px-5 py-10 text-center">
                <div className="text-h2 font-bold text-fdc-yellow-text">
                  {stage === 'ended' ? 'จบภารกิจแล้ว' : stage === 'action' ? 'การปฏิบัติต่อไป' : 'รอสัญญาณ FIRE'}
                </div>
                <div className="max-w-lg text-body text-fdc-muted">
                  {stage === 'ended'
                    ? 'ภารกิจนี้บันทึก END OF MISSION แล้ว'
                    : stage === 'action'
                      ? 'ผลการตรวจครบแล้ว กรุณาเลือกการปฏิบัติต่อไป'
                      : `เมื่อ Gun ยิงนัดที่ ${fireSignal?.requiredShotNumber || 1} ปุ่มบันทึกผลการยิงจะแจ้งเตือนอีกครั้ง`}
                </div>
                {stage === 'action' ? (
                  <button type="button" onClick={() => setActionOpen(true)} className="fdc-prominent-action min-h-12 px-5 text-button font-bold">
                    การปฏิบัติต่อไป
                  </button>
                ) : null}
              </div>
            )}
          </div>

          {formError ? <div className="shrink-0 border-t border-red-400/50 bg-red-950/20 px-3 py-2 text-detail font-bold text-red-200" role="alert">{formError}</div> : null}
          {stage === 'observation' ? (
            <footer className="shrink-0 border-t border-fdc-border bg-fdc-dark/95 p-3" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
              <button type="button" disabled={saving || readOnly} onClick={saveObservation} className="min-h-14 w-full border border-lime-300/80 bg-lime-300/15 px-4 text-button font-bold text-lime-100 disabled:opacity-45 active:bg-lime-300/25">
                {saving ? 'กำลังบันทึก...' : 'ยืนยันผลการตรวจ'}
              </button>
            </footer>
          ) : stage === 'correction' ? (
            <footer className={`grid shrink-0 gap-2 border-t border-fdc-border bg-fdc-dark/95 p-3 ${actionType === RECORD_EVIDENCE_FIRE_TYPE ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-2'}`} style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
              <button type="button" disabled={saving} onClick={() => { setStage('action'); setActionOpen(true); }} className="min-h-14 border border-fdc-border px-4 text-button font-bold text-fdc-yellow-text disabled:opacity-45 active:bg-fdc-olive/25">กลับ</button>
              <button type="button" disabled={saving} onClick={() => saveCorrection(false)} className="min-h-14 border border-lime-300/80 bg-lime-300/15 px-4 text-button font-bold text-lime-100 disabled:opacity-45 active:bg-lime-300/25">
                {saving ? 'กำลังบันทึก...' : actionType === RECORD_EVIDENCE_FIRE_TYPE ? 'บันทึกหลักฐานฯ' : repeatFireAction ? 'บันทึกยิงซ้ำ' : 'บันทึกผลการแก้'}
              </button>
              {actionType === RECORD_EVIDENCE_FIRE_TYPE ? (
                <button type="button" disabled={saving} onClick={() => saveCorrection(true)} className="min-h-14 border border-red-400/80 bg-red-950/30 px-4 text-button font-bold text-red-200 disabled:opacity-45 active:bg-red-950/50">บันทึกหลักฐานฯ + จภ.</button>
              ) : null}
            </footer>
          ) : null}
        </div>
      </ObserverShell>

      <Modal
        open={actionOpen}
        onClose={() => { if (!saving) setActionOpen(false); }}
        title="การปฏิบัติต่อไป"
        accessible
        panelClassName="max-w-none overflow-hidden"
        panelStyle={OBSERVER_SEQUENTIAL_MODAL_STYLE}
        bodyClassName="overflow-hidden"
      >
        <div className="flex h-full min-h-0 flex-col">
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
            <div className={`grid gap-2 ${isEndOfMissionOnlyWorkflow ? 'grid-cols-1' : `grid-cols-2 ${isFireForEffectWorkflow ? '' : 'sm:grid-cols-4'}`}`} role="radiogroup" aria-label="การปฏิบัติต่อไป">
              {nextActionOptions.map((type) => (
                <button
                  key={type}
                  type="button"
                  role="radio"
                  aria-checked={actionType === type}
                  onClick={() => chooseAction(type)}
                  className={`observer-next-action-option min-h-14 border px-2 text-button font-bold transition-colors ${type === 'จบภารกิจ' ? 'is-eom' : ''} ${actionType === type ? 'is-selected' : ''}`}
                >
                  {type}
                </button>
              ))}
            </div>
            {!isFireForEffectWorkflow && !isEndOfMissionOnlyWorkflow ? (
              <button type="button" onClick={openRecordEvidence} className="min-h-14 w-full border border-fdc-border bg-black/70 px-4 text-button font-bold text-fdc-yellow-text transition-colors active:bg-black/90">
                บันทึกหลักฐานฯ
              </button>
            ) : null}
            {formError ? <div className="border border-red-400/50 bg-red-950/20 px-3 py-2 text-detail font-bold text-red-200" role="alert">{formError}</div> : null}
          </div>
          <div className="grid shrink-0 grid-cols-2 gap-2 border-t border-fdc-border bg-fdc-dark/95 p-4" style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}>
            <button type="button" disabled={saving} onClick={() => setActionOpen(false)} className="min-h-12 border border-fdc-border px-4 text-button font-bold text-fdc-yellow-text disabled:opacity-45 active:bg-fdc-olive/25">ยกเลิก</button>
            <button type="button" disabled={saving || !actionType} onClick={proceedFromAction} className={`min-h-12 border px-4 text-button font-bold disabled:opacity-40 ${actionType === 'จบภารกิจ' ? 'border-red-400/80 bg-red-950/30 text-red-200' : 'border-lime-300/80 bg-lime-300/15 text-lime-100'}`}>
              {saving ? 'กำลังบันทึก...' : actionType === 'จบภารกิจ' ? 'ยืนยัน จภ.' : 'ถัดไป · ผลการแก้'}
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        open={evidenceOpen}
        onClose={() => setEvidenceOpen(false)}
        title="บันทึกหลักฐานฯ"
        accessible
        panelClassName="record-evidence-modal observer-record-evidence-modal w-[78vw] max-w-[980px] h-[72vh] max-h-[72vh] overflow-hidden"
      >
        {!evidenceHasRecords ? (
          <div className="flex min-h-56 items-center justify-center px-5 py-10 text-center text-body font-bold text-fdc-muted" role="status">
            ยังไม่มีนัดที่ยิงแล้วสำหรับคำนวณหลักฐานฯ
          </div>
        ) : <RecordEvidenceModalContent
          fuzeMode={evidenceFuze}
          setFuzeMode={setEvidenceFuze}
          rangeSign={evidenceRangeSign}
          setRangeSign={setEvidenceRangeSign}
          rangeAmount={evidenceRangeAmount}
          setRangeAmount={setEvidenceRangeAmount}
          deflectionRecords={evidenceData.deflectionRecords}
          selectedDeflectionKeys={evidenceSelectedDeflections}
          setSelectedDeflectionKeys={setEvidenceSelectedDeflections}
          observationDrafts={evidenceObservationDrafts}
          setObservationDrafts={setEvidenceObservationDrafts}
          timeRecords={evidenceData.timeRecords}
          selectedTimeShotKeys={evidenceSelectedTimeShots}
          setSelectedTimeShotKeys={setEvidenceSelectedTimeShots}
          timeShotDrafts={evidenceTimeShotDrafts}
          setTimeShotDrafts={setEvidenceTimeShotDrafts}
          timeCondition={evidenceTimeCondition}
          setTimeCondition={setEvidenceTimeCondition}
          otFactor={evidenceData.otFactor}
          sourceLabel={`ผลการแก้ นัดที่ ${nextCorrectionShot}`}
          savedSnapshot={{ hasSaved: false }}
          onSave={saveRecordEvidenceDraft}
          saving={evidenceSaving}
        />}
      </Modal>
    </>
  );
}

function RecordSheet({ mission, onClose, onSaved, onAccessDenied, readOnly = false, canCreateRound = false, fireSignal = null, historyOnly = false }) {
  const [editingRoundId, setEditingRoundId] = useState('');
  const [editingDisplayShot, setEditingDisplayShot] = useState(null);
  const [inputOpen, setInputOpen] = useState(false);
  const [detailMode, setDetailMode] = useState('view');
  const [detailSnapshot, setDetailSnapshot] = useState(null);
  const [draft, setDraft] = useState(() => ({
    ...EMPTY_ROUND_DRAFT,
    roundLabel: String(
      fireSignal?.canSubmitObservation
        ? fireSignal.requiredShotNumber
        : buildObserverRecordProjection(mission?.rounds || []).nextRoundStart,
    ),
  }));
  const [saving, setSaving] = useState(false);
  const [evidenceOpen, setEvidenceOpen] = useState(false);
  const [evidenceSaving, setEvidenceSaving] = useState(false);
  const [evidenceFuze, setEvidenceFuze] = useState('Q');
  const [evidenceRangeSign, setEvidenceRangeSign] = useState('+');
  const [evidenceRangeAmount, setEvidenceRangeAmount] = useState(0);
  const [evidenceSelectedDeflections, setEvidenceSelectedDeflections] = useState([]);
  const [evidenceObservationDrafts, setEvidenceObservationDrafts] = useState({});
  const [evidenceSelectedTimeShots, setEvidenceSelectedTimeShots] = useState([]);
  const [evidenceTimeShotDrafts, setEvidenceTimeShotDrafts] = useState({});
  const [evidenceTimeCondition, setEvidenceTimeCondition] = useState('');
  const [correctionSendModes, setCorrectionSendModes] = useState(createDefaultCorrectionSendModes);
  const [noFireArmed, setNoFireArmed] = useState(false);
  const [eomFlowOpen, setEomFlowOpen] = useState(false);
  const [eomFlowStep, setEomFlowStep] = useState('choice');
  const [eomChoice, setEomChoice] = useState('');
  const [eomEvidenceCalculated, setEomEvidenceCalculated] = useState(false);

  const recordProjection = useMemo(
    () => buildObserverRecordProjection(mission?.rounds || []),
    [mission?.rounds],
  );
  const roundEntries = recordProjection.entries;
  const firedShotNumbers = Array.isArray(fireSignal?.firedShotNumbers)
    ? fireSignal.firedShotNumbers
    : [];
  const executionContextPayload = observerExecutionContextPayload(fireSignal);
  const displayRoundEntries = useMemo(() => {
    const actualEntries = buildObserverFiredShotEntries(roundEntries, firedShotNumbers, {
      includePendingCorrection: mission?.status !== 'END_OF_MISSION',
    });
    const entries = [...actualEntries, ...(recordProjection.noFireEntries || [])];
    const visibleEntries = historyOnly
      ? entries.filter((entry) => entry.round || findObserverObservationRound(mission?.rounds || [], entry.observationShot))
      : entries;
    return visibleEntries.sort((left, right) => {
      const leftSeq = Number(left?.round?.roundSeq ?? Number.MAX_SAFE_INTEGER);
      const rightSeq = Number(right?.round?.roundSeq ?? Number.MAX_SAFE_INTEGER);
      if (leftSeq !== rightSeq) return leftSeq - rightSeq;
      if (Boolean(left.noFire) !== Boolean(right.noFire)) return left.noFire ? -1 : 1;
      return Number(left.correctionShot || 0) - Number(right.correctionShot || 0);
    });
  }, [firedShotNumbers, historyOnly, mission?.rounds, mission?.status, recordProjection.noFireEntries, roundEntries]);
  const countedDisplayRoundEntries = displayRoundEntries.filter((entry) => !entry.noFire);
  const recordEvidenceEomRound = (mission?.rounds || []).find((round) => (
    String(round?.corrections?.fireType || '').trim() === 'จบภารกิจ'
    && round?.corrections?.recordEvidenceResult
  )) || null;
  const recordEvidenceEomResult = recordEvidenceEomRound?.corrections?.recordEvidenceResult || null;
  const recordEvidenceEomSourceShot = Number(recordEvidenceEomResult?.sourceShotNumber) || null;
  const recordEvidenceEomObservationDisplays = {
    deflection: formatCorrectionDisplay(
      recordEvidenceEomResult?.observedDeflectionSide,
      recordEvidenceEomResult?.observedDeflection,
    ),
    range: formatCorrectionDisplay(
      recordEvidenceEomResult?.observedRangeSide,
      recordEvidenceEomResult?.observedRange,
    ),
    burst: getBurstDisplay({
      corrections: {
        correctionBurst: recordEvidenceEomResult?.observedBurst,
        correctionBurstDirection: recordEvidenceEomResult?.observedBurstDirection,
      },
    }),
  };
  const nextRoundStart = recordProjection.nextRoundStart;
  const editingEntry = [...roundEntries, ...(recordProjection.noFireEntries || [])]
    .find((entry) => entry.round.id === editingRoundId) || null;
  const editingRound = editingEntry?.round || null;
  const evidenceMission = useMemo(() => ({
    ...mission,
    rounds: recordProjection.evidenceRounds,
  }), [mission, recordProjection.evidenceRounds]);
  const observerOtFactor = useMemo(
    () => computeRecordEvidenceOtFactor(evidenceMission),
    [evidenceMission],
  );
  const evidenceData = useMemo(
    () => buildManualObservationEvidenceData(evidenceMission, { firedShotNumbers }),
    [evidenceMission, firedShotNumbers],
  );
  useEffect(() => {
    if (!evidenceOpen) return;
    const hydrated = buildRecordEvidenceOpenState(evidenceData);
    setEvidenceObservationDrafts((current) => (
      mergeRecordEvidenceDrafts(current, hydrated.observationDrafts)
    ));
    setEvidenceTimeShotDrafts((current) => (
      mergeRecordEvidenceDrafts(current, hydrated.timeShotDrafts)
    ));
    setEvidenceSelectedDeflections((current) => (
      current.length ? current : hydrated.selectedDeflectionKeys
    ));
    setEvidenceSelectedTimeShots((current) => (
      current.length ? current : hydrated.selectedTimeShotKeys
    ));
  }, [evidenceData, evidenceOpen]);
  const draftCount = positiveInteger(draft.count, 1);
  const selectedCorrectionShotNumber = Math.max(2, Number(editingDisplayShot) || nextRoundStart);
  const observedShotNumber = selectedCorrectionShotNumber - 1;
  const observationRound = findObserverObservationRound(mission?.rounds || [], observedShotNumber);
  const displayedObservationRound = findObserverObservationForCorrectionShot(
    mission?.rounds || [],
    selectedCorrectionShotNumber,
  );
  const selectedPendingObservation = Boolean(
    fireSignal?.canSubmitObservation
    && Number(fireSignal.requiredShotNumber) === observedShotNumber,
  );
  const activeGroupStart = Number(fireSignal?.activeGroup?.start || 0);
  const activeGroupEnd = Number(fireSignal?.activeGroup?.end || 0);
  const groupObservationOnly = Boolean(selectedPendingObservation && activeGroupEnd > observedShotNumber);
  const canEditObservation = Boolean(
    displayedObservationRound
    || selectedPendingObservation
    || firedShotNumbers.some((shotNumber) => Number(shotNumber) === observedShotNumber),
  );
  const canEditExistingCorrection = Boolean(editingRound);
  const canCreateCorrectionForShot = canCreateObserverCorrectionForShot({
    hasEditingRound: Boolean(editingRound),
    correctionShot: selectedCorrectionShotNumber,
    nextRoundStart,
    observationFired: canEditObservation,
    groupObservationOnly,
  });
  const canEditCorrection = canEditExistingCorrection || canCreateCorrectionForShot;
  const formEditable = detailMode === 'edit' || detailMode === 'create';
  const draftLocked = readOnly || !formEditable || !canEditObservation;
  const correctionLocked = readOnly || !formEditable || !canEditCorrection;
  const identityLocked = readOnly || !formEditable;
  const correctionRoundStart = editingEntry?.start || selectedCorrectionShotNumber;
  const correctionRoundLabel = groupObservationOnly && activeGroupStart > 0 && activeGroupEnd >= activeGroupStart
    ? formatRoundLabelRange(activeGroupStart, activeGroupEnd - activeGroupStart + 1)
    : formatRoundLabelRange(correctionRoundStart, draftCount);
  const displayedCorrectionRangeSide = draft.correctionRangeSide || 'เพิ่ม';
  const displayedCorrectionBurstDirection = draft.correctionBurstDirection
    || getBurstCorrectionDirection(draft.correctionBurst);
  const canSaveRound = !readOnly
    && formEditable
    && Boolean(noFireArmed || canEditObservation || canEditCorrection);
  const deflectionNeedsOtFactor = (
    (String(draft.observedDeflection ?? '').trim() !== '' && Number(draft.observedDeflection) !== 0)
    || /^(ซ้าย|ขวา)\s*-?\d/.test(String(draft.correctionDeflection || '').trim())
  );
  const deflectionPairError = deflectionNeedsOtFactor && !isValidObserverOtFactor(observerOtFactor)
    ? 'คำนวณทางทิศอีกฝั่งไม่ได้: ไม่มี OT Factor'
    : '';

  function setField(field, value) {
    if (field === 'fireType' && value !== RECORD_EVIDENCE_FIRE_TYPE) setNoFireArmed(false);
    setDraft((prev) => ({ ...prev, [field]: value }));
  }

  function setCorrectionSendMode(axis, enabled) {
    setCorrectionSendModes((current) => ({ ...current, [axis]: enabled }));
  }

  function resetDraft(start = nextRoundStart, { collapse = false } = {}) {
    setEvidenceOpen(false);
    setEditingRoundId('');
    setEditingDisplayShot(null);
    setDetailMode('view');
    setDetailSnapshot(null);
    setCorrectionSendModes(createDefaultCorrectionSendModes());
    setNoFireArmed(false);
    setDraft({
      ...EMPTY_ROUND_DRAFT,
      roundLabel: String(start),
    });
    if (collapse) setInputOpen(false);
  }

  function openNewRoundInput() {
    startEdit(null, nextRoundStart, 'create');
  }

  function startEdit(entry, requestedCorrectionShot = null, mode = 'view') {
    const correctionShot = Math.max(2, Number(
      requestedCorrectionShot ?? entry?.correctionShot ?? entry?.displayShot ?? entry?.start,
    ) || 2);
    const observationShot = correctionShot - 1;
    const sourceRound = entry?.round || null;
    const priorCorrectionEntry = [...roundEntries]
      .reverse()
      .find((item) => Number(item.end) < correctionShot) || null;
    const savedObservation = findObserverObservationForCorrectionShot(mission?.rounds || [], correctionShot);
    const sourceAmmoDraft = buildRoundDraft(sourceRound || priorCorrectionEntry?.round || {});
    const observationDraft = savedObservation ? buildRoundDraft(savedObservation) : EMPTY_ROUND_DRAFT;
    const correctionDraft = sourceRound ? buildRoundDraft(sourceRound) : EMPTY_ROUND_DRAFT;
    setEvidenceOpen(false);
    setCorrectionSendModes(createDefaultCorrectionSendModes());
    setNoFireArmed(Boolean(sourceRound?.corrections?.noFire));
    setEditingRoundId(sourceRound?.id || '');
    setEditingDisplayShot(correctionShot);
    setInputOpen(true);
    const nextDraft = {
      ...EMPTY_ROUND_DRAFT,
      fireType: correctionDraft.fireType || sourceAmmoDraft.fireType || EMPTY_ROUND_DRAFT.fireType,
      observedDeflection: observationDraft.observedDeflection,
      observedDeflectionSide: observationDraft.observedDeflectionSide,
      observedRange: observationDraft.observedRange,
      observedRangeSide: observationDraft.observedRangeSide,
      observedBurst: observationDraft.observedBurst,
      observedBurstDirection: observationDraft.observedBurstDirection,
      correctionDeflection: correctionDraft.correctionDeflection,
      correctionRangeSide: correctionDraft.correctionRangeSide,
      correctionRange: correctionDraft.correctionRange,
      correctionBurst: correctionDraft.correctionBurst,
      correctionBurstDirection: correctionDraft.correctionBurstDirection,
      shell: correctionDraft.shell || sourceAmmoDraft.shell || EMPTY_ROUND_DRAFT.shell,
      fuze: correctionDraft.fuze || sourceAmmoDraft.fuze || EMPTY_ROUND_DRAFT.fuze,
      count: sourceRound ? correctionDraft.count : '1',
      roundLabel: String(entry?.start || correctionShot),
    };
    setDetailMode(mode);
    setDetailSnapshot(nextDraft);
    setDraft(nextDraft);
  }

  function beginRecordEdit() {
    if (readOnly) return;
    setEvidenceOpen(false);
    setCorrectionSendModes(createDefaultCorrectionSendModes());
    setDetailSnapshot({ ...draft });
    setDetailMode('edit');
  }

  function toggleNoFire() {
    if (detailMode === 'view' && !readOnly) beginRecordEdit();
    setNoFireArmed((current) => !current);
  }

  function cancelRecordEdit() {
    setEvidenceOpen(false);
    setCorrectionSendModes(createDefaultCorrectionSendModes());
    if (detailSnapshot) setDraft({ ...detailSnapshot });
    setNoFireArmed(Boolean(editingRound?.corrections?.noFire));
    setDetailMode('view');
  }

  function updateObservedDeflection(patch) {
    setDraft((prev) => ({ ...prev, ...patch }));
  }

  function updateCorrectionDeflection(value) {
    setDraft((prev) => ({ ...prev, correctionDeflection: value }));
  }

  function updateObservedRange(patch) {
    setDraft((prev) => ({ ...prev, ...patch }));
  }

  function updateCorrectionRange(patch) {
    setDraft((prev) => ({ ...prev, ...patch }));
  }

  function updateObservedBurst(patch) {
    setDraft((prev) => ({ ...prev, ...patch }));
  }

  function updateCorrectionBurst(value, directionValue = null) {
    setDraft((prev) => {
      const parsed = parseBurstCorrection(value);
      const correctionDirection = directionValue || (value ? parsed.direction : prev.correctionBurstDirection);
      return {
        ...prev,
        correctionBurst: value,
        correctionBurstDirection: correctionDirection,
      };
    });
  }

  function updateCorrectionBurstDirection(direction) {
    setDraft((prev) => {
      const parsed = parseBurstCorrection(prev.correctionBurst);
      return {
        ...prev,
        correctionBurstDirection: direction,
        correctionBurst: composeBurstCorrection(direction, parsed.value),
      };
    });
  }

  function getEvidenceSavedSnapshot() {
    const hasRange = Boolean(draft.correctionRangeSide && draft.correctionRange !== '');
    const hasDeflection = Boolean(draft.correctionDeflection);
    const hasBurst = Boolean(draft.correctionBurst);
    return {
      hasSaved: hasRange || hasDeflection || hasBurst,
      range: hasRange ? `${draft.correctionRangeSide} ${draft.correctionRange}` : '—',
      deflection: draft.correctionDeflection || '—',
      burst: draft.correctionBurst || '—',
    };
  }

  function inferEvidenceTimeCondition() {
    if (draft.correctionBurst === 'สูงขึ้น 20') return 'air1-impact3';
    if (draft.correctionBurst === 'สูงขึ้น 10') return 'air2-impact2';
    if (draft.correctionBurst === '—') return 'air3-impact1';
    return '';
  }

  function openRecordEvidence({ force = false } = {}) {
    if ((!force && draft.fireType !== RECORD_EVIDENCE_FIRE_TYPE) || !firedShotNumbers.length) return;
    const isTime = normalizeObserverFuzePhase(draft.fuze) === 'TIME';
    const rangeValue = Number(draft.correctionRange);
    const hydrated = buildRecordEvidenceOpenState(evidenceData);
    setEvidenceFuze(isTime ? 'TIME' : 'Q');
    setEvidenceRangeSign(draft.correctionRangeSide === 'ลด' ? '-' : '+');
    setEvidenceRangeAmount(Number.isFinite(rangeValue) && rangeValue > 0 ? rangeValue : 0);
    setEvidenceSelectedDeflections(hydrated.selectedDeflectionKeys);
    setEvidenceSelectedTimeShots(hydrated.selectedTimeShotKeys);
    setEvidenceObservationDrafts(hydrated.observationDrafts);
    setEvidenceTimeShotDrafts(hydrated.timeShotDrafts);
    setEvidenceTimeCondition(isTime ? inferEvidenceTimeCondition() : '');
    setEvidenceOpen(true);
  }

  async function handleSaveRecordEvidence() {
    setEvidenceSaving(true);
    let patch;
    try {
      if (evidenceFuze === 'TIME') {
      const selectedSet = new Set(evidenceSelectedTimeShots);
      const selectedValues = evidenceData.timeRecords
        .filter((record) => selectedSet.has(record.key))
        .map((record) => ({
          record,
          shot: {
            type: evidenceTimeShotDrafts[record.key]?.type ?? record.defaultType ?? '',
            value: evidenceTimeShotDrafts[record.key]?.value ?? record.defaultValue ?? '',
          },
        }));
      const ready = selectedValues.length === 4 && selectedValues.every(({ shot }) => (
        shot.type === 'ท' || (shot.type === 'อ' && Number.isFinite(Number(shot.value)))
      ));
      if (!ready) throw new Error('เลือกนัด ช.เวลา 4 นัดและกรอกผลการตรวจให้ครบ');
      const airCount = selectedValues.filter(({ shot }) => shot.type === 'อ').length;
      const inferredCondition = ({ 4: 'air4', 3: 'air3-impact1', 2: 'air2-impact2', 1: 'air1-impact3' })[airCount] || '';
      const result = computeRecordEvidenceTimeBurst(
        evidenceData.timeRecords,
        evidenceSelectedTimeShots,
        evidenceTimeShotDrafts,
        inferredCondition,
        evidenceData.otFactor,
      );
      if (!result.valid) {
        throw new Error('เลือกข้อมูล ช.เวลา ให้ครบตามเงื่อนไข');
      }
      await api.put(`/missions/${mission.id}/observations`, {
        ...executionContextPayload,
        observations: selectedValues.map(({ record, shot }) => ({
          shotNumber: record.shotNumber,
          mode: 'TIME',
          shell: record.shell,
          fuze: 'TIME',
          burstHeightType: shot.type,
          burstHeightValue: shot.type === 'อ' ? shot.value : null,
        })),
      });
      patch = {
        fireType: RECORD_EVIDENCE_FIRE_TYPE,
        correctionBurst: result.correctionBurst || '—',
        correctionBurstDirection: result.correctionBurstDirection || '',
      };
    } else {
      const selectedSet = new Set(evidenceSelectedDeflections);
      const selectedRecords = evidenceData.deflectionRecords
        .filter((record) => selectedSet.has(record.key))
        .map((record) => {
          const next = evidenceObservationDrafts[record.key] || {};
          const side = next.side ?? record.side ?? '';
          const value = next.value ?? record.value ?? '';
          return {
            ...record,
            side,
            value,
            signed: value === '' || value == null
              ? null
              : (Number(value) === 0 ? 0 : (side === 'ซ้าย' ? Math.abs(Number(value)) : side === 'ขวา' ? -Math.abs(Number(value)) : null)),
          };
        });
      if (!selectedRecords.length || selectedRecords.some((record) => !Number.isFinite(record.signed))) {
        throw new Error('เลือกนัดและกรอกผลการตรวจทางทิศให้ครบ');
      }
      const range = getRecordEvidenceRangeCorrection(evidenceRangeSign, evidenceRangeAmount);
      const deflection = computeRecordEvidenceDeflection(
        selectedRecords,
        evidenceSelectedDeflections,
        evidenceData.otFactor,
      );
      await api.put(`/missions/${mission.id}/observations`, {
        ...executionContextPayload,
        observations: selectedRecords.map((record) => ({
          shotNumber: record.shotNumber,
          mode: 'Q',
          shell: record.shell,
          fuze: record.fuze,
          observedDeflectionSide: Number(record.value) === 0 ? null : record.side,
          observedDeflection: Number(record.value),
        })),
      });
      patch = {
        fireType: RECORD_EVIDENCE_FIRE_TYPE,
        correctionDeflection: deflection.label === '—' ? '' : deflection.label,
        correctionRangeSide: range.side || '',
        correctionRange: range.value == null ? '' : String(range.value),
      };
    }

      setDraft((current) => ({ ...current, ...patch }));
      if (eomFlowOpen && eomChoice === 'record-evidence') setEomEvidenceCalculated(true);
      await onSaved?.();
      toast.success('บันทึกหลักฐานกะกำหนดลง draft แล้ว');
      setEvidenceOpen(false);
    } catch (error) {
      if (isObserverAccessError(error)) onAccessDenied?.();
      toast.error(error.response?.data?.error || error.message || 'บันทึกผลการตรวจไม่ได้');
    } finally {
      setEvidenceSaving(false);
    }
  }

  async function handleSaveRound() {
    if (!mission?.id) return;
    if (readOnly) {
      toast.error('ดูบันทึกผลการยิงได้เท่านั้น');
      return;
    }
    if (!canSaveRound) {
      toast.error(fireSignal?.waitingReason || 'รอสัญญาณ FIRE ก่อนบันทึกการปรับแก้');
      return;
    }
    if (noFireArmed && !window.confirm(
      `บันทึกนัดที่ ${selectedCorrectionShotNumber} เป็น “ไม่ยิง” โดยคำนวณผลตามปกติ แต่ไม่จำหน่ายกระสุนและไม่ส่ง Gun ใช่หรือไม่ ?`,
    )) return;
    setSaving(true);
    try {
      const correctionDraft = {
        ...draft,
        count: String(draftCount),
        roundLabel: correctionRoundLabel,
      };
      const { data } = await api.put(
        `/missions/${mission.id}/observer-records/${selectedCorrectionShotNumber}`,
        {
          ...executionContextPayload,
          observation: canEditObservation
            ? buildObservationPayload(draft, observedShotNumber)
            : null,
          correction: (noFireArmed || canEditCorrection)
            ? buildCorrectionPayload(correctionDraft, editingRound, correctionSendModes)
            : null,
          roundId: editingRound?.id || null,
          noFire: noFireArmed,
          endOfMission: false,
        },
      );

      toast.success(noFireArmed
        ? `บันทึกนัดที่ ${selectedCorrectionShotNumber} เป็นไม่ยิงแล้ว · ไม่จำหน่ายกระสุน`
        : data?.amendedAfterFire
        ? 'บันทึกการแก้ไขหลัง FIRE แล้ว'
        : groupObservationOnly
          ? `บันทึกผลการตรวจนัดที่ ${observedShotNumber} แล้ว`
          : 'บันทึกผลการยิงแล้ว');
      await onSaved?.();
      if (noFireArmed) {
        resetDraft(selectedCorrectionShotNumber, { collapse: true });
        return;
      }
      if (detailMode === 'create') {
        resetDraft(Number(correctionRoundStart) + draftCount, { collapse: true });
      } else {
        setDetailSnapshot({ ...draft });
        setDetailMode('view');
      }
    } catch (error) {
      if (isObserverAccessError(error)) onAccessDenied?.();
      toast.error(error.response?.data?.error || error.message || 'บันทึกผลการยิงไม่ได้');
    } finally {
      setSaving(false);
    }
  }

  function closeEomFlow() {
    if (saving) return;
    setEomFlowOpen(false);
    setEomFlowStep('choice');
    setEomChoice('');
    setEomEvidenceCalculated(false);
  }

  function openEomFlow() {
    setEomFlowStep('choice');
    setEomChoice('');
    setEomEvidenceCalculated(false);
    setEomFlowOpen(true);
  }

  async function submitEndOfMission(mode) {
    setSaving(true);
    try {
      if (mode === 'record-evidence') {
        const correctionDraft = {
          ...draft,
          fireType: RECORD_EVIDENCE_FIRE_TYPE,
          count: String(draftCount),
          roundLabel: correctionRoundLabel,
        };
        await api.put(`/missions/${mission.id}/observer-records/${selectedCorrectionShotNumber}`, {
          ...executionContextPayload,
          observation: canEditObservation
            ? buildObservationPayload(draft, observedShotNumber)
            : null,
          correction: buildCorrectionPayload(correctionDraft, editingRound, correctionSendModes),
          roundId: editingRound?.id || null,
          noFire: false,
          endOfMission: true,
        });
        toast.success('บันทึกหลักฐานกะกำหนดและ END OF MISSION แล้ว');
      } else {
        await api.put(`/missions/${mission.id}/status`, {
          ...executionContextPayload,
          status: 'END_OF_MISSION',
        });
        toast.success('บันทึก END OF MISSION แล้ว');
      }
      await onSaved?.();
      setEomFlowOpen(false);
      onClose();
    } catch (error) {
      if (isObserverAccessError(error)) onAccessDenied?.();
      toast.error(error.response?.data?.error || 'บันทึก EOM ไม่ได้');
    } finally {
      setSaving(false);
    }
  }

  async function handleEom() {
    if (!mission?.id) return;
    if (readOnly) {
      toast.error('ดูบันทึกผลการยิงได้เท่านั้น');
      return;
    }
    const adjustFire = String(mission?.cff?.warningOrder || '').trim().toUpperCase() === 'ADJUST FIRE';
    if (adjustFire) {
      openEomFlow();
      return;
    }
    if (!window.confirm(`จบภารกิจ ${missionDisplayName(mission)} ?`)) return;
    await submitEndOfMission('eom-only');
  }

  const evidenceActive = draft.fireType === RECORD_EVIDENCE_FIRE_TYPE;

  return (
    <>
      <ObserverShell
        title={historyOnly ? 'ประวัติผลการยิง' : 'บันทึกผลการยิง'}
        subtitle={observerRecordSubtitle(mission)}
        onClose={onClose}
        size="xl"
        fillHeight
        bodyClassName="overflow-hidden"
      >
      <div className="observer-record-sheet-surface flex h-full min-h-0 min-w-0 flex-col">
        <div className="grid min-h-0 min-w-0 flex-1 grid-cols-1 overflow-hidden md:grid-cols-[minmax(19rem,0.8fr)_minmax(0,1.35fr)]">
          <section className={`${inputOpen ? 'hidden md:flex' : 'flex'} min-h-0 min-w-0 flex-col border-fdc-border md:border-r`} aria-label="รายการ Record">
            <div className="flex min-h-11 shrink-0 items-center justify-between border-b border-fdc-border px-3 py-2">
              <div className="text-panel-title font-bold text-fdc-yellow-text">Record</div>
              <div className="text-detail font-bold text-fdc-muted">{countedDisplayRoundEntries.length} นัด</div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
              {displayRoundEntries.length || recordEvidenceEomRound ? (
                <>
                  <div className={`grid ${OBSERVER_RECORD_LIST_COLUMNS} bg-fdc-panel/35 px-1 py-1`} aria-hidden="true">
                    {['นัด', 'หลักฐาน / ผลการแก้', 'ผลการตรวจ'].map((label) => (
                      <span key={label} className="min-w-0 px-2 text-label font-bold text-fdc-muted sm:px-3">
                        {label}
                      </span>
                    ))}
                  </div>
                  <div>
                    {displayRoundEntries.map((entry, index) => {
                      const { round } = entry;
                      const savedObservation = findObserverObservationRound(
                        mission?.rounds || [],
                        entry.observationShot,
                      );
                      const observationStatus = savedObservation
                        ? 'บันทึกแล้ว'
                        : entry.observationFired ? 'กรอกได้' : 'รอ FIRE';
                      const active = inputOpen
                        && Number(entry.observationShot) + 1 === Number(editingDisplayShot);
                      const correctionSummary = [
                        getDeflectionDisplay(round?.corrections?.correctionDeflection),
                        getRangeDisplay(round),
                        getBurstDisplay(round),
                      ].join(' · ');
                      const isNoFire = Boolean(entry.noFire || round?.corrections?.noFire);
                      return (
                        <button
                          key={entry.displayKey}
                          type="button"
                          onClick={() => startEdit(entry, Number(entry.correctionShot), 'view')}
                          aria-pressed={active}
                          className={`grid ${OBSERVER_RECORD_LIST_COLUMNS} min-h-16 w-full cursor-pointer border-b border-fdc-border/60 text-left touch-manipulation transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-fdc-yellow-focus ${active ? 'bg-fdc-yellow-accent' : isNoFire ? 'bg-fdc-yellow-accent' : index % 2 === 0 ? 'bg-fdc-olive/10' : 'bg-transparent'} active:bg-fdc-olive/25`}
                          aria-label={`เลือกนัดที่ ${entry.correctionShot}`}
                        >
                          <ObserverRecordSummaryCell label="นัด" value={isNoFire ? `${entry.label} · ไม่ยิง` : entry.label} tone="round" numeric />
                          <div className="flex min-w-0 flex-col justify-center gap-1 px-2 py-2 sm:px-3">
                            <span className="text-label font-bold text-fdc-yellow-text">
                              {round ? getRoundAmmoLabel(round) : 'ยิงแล้ว'} · {isNoFire ? '⓪' : formatCircledNumber(entry.displayCount)}
                            </span>
                            {round?.corrections?.postFireAmendment ? (
                              <span className="text-label font-bold text-fdc-yellow-text">แก้ไขหลัง FIRE</span>
                            ) : null}
                            <span className="font-numeric text-detail text-fdc-muted">{round ? correctionSummary : 'ไม่มีผลการแก้'}</span>
                          </div>
                          <ObserverRecordSummaryCell label="ผลการตรวจ" value={observationStatus} tone={savedObservation ? 'count' : 'data'} />
                        </button>
                      );
                    })}
                    {recordEvidenceEomRound ? (
                      <div className="border-b border-red-400/45 bg-red-950/20" aria-label="EOM หลักฐานกะกำหนด ไม่นับนัด">
                        <div className={`grid ${OBSERVER_RECORD_LIST_COLUMNS} min-h-16 text-left`}>
                          <ObserverRecordSummaryCell
                            label="สถานะ"
                            value={recordEvidenceEomSourceShot ? `${recordEvidenceEomSourceShot} · EOM` : 'EOM'}
                            tone="round"
                            numeric={Boolean(recordEvidenceEomSourceShot)}
                          />
                          <div className="flex min-w-0 flex-col justify-center gap-1 px-2 py-2 sm:px-3">
                            <span className="text-label font-bold text-red-100">
                              หลักฐาน{recordEvidenceEomSourceShot ? `นัด ${recordEvidenceEomSourceShot}` : 'กะกำหนด'} · ไม่นับนัด
                            </span>
                            <span className="font-numeric text-detail text-fdc-muted">
                              {recordEvidenceEomResult?.shell || '—'}/{recordEvidenceEomResult?.fuze || '—'}
                            </span>
                          </div>
                          <ObserverRecordSummaryCell label="ผล" value="จบภารกิจ" tone="count" />
                        </div>
                        <div className="grid grid-cols-1 border-t border-red-400/25 min-[420px]:grid-cols-3">
                          {[
                            ['ทางทิศ', recordEvidenceEomObservationDisplays.deflection, getDeflectionDisplay(recordEvidenceEomResult?.correctionDeflection)],
                            ['ทางระยะ', recordEvidenceEomObservationDisplays.range, getRangeDisplay({ corrections: recordEvidenceEomResult || {} })],
                            ['สกต.', recordEvidenceEomObservationDisplays.burst, getBurstDisplay({ corrections: recordEvidenceEomResult || {} })],
                          ].map(([label, observedValue, correctionValue], index) => (
                            <div key={label} className={`flex min-h-11 items-center justify-between gap-2 px-3 py-2 ${index ? 'border-t border-red-400/20 min-[420px]:border-l min-[420px]:border-t-0' : ''}`}>
                              <span className="text-label font-bold text-fdc-muted">{label}</span>
                              <span className="min-w-0 text-right font-numeric text-detail font-bold text-fdc-yellow-text">
                                ตรวจ {observedValue} · แก้ {correctionValue}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </div>
                </>
              ) : (
                <div className="min-h-16 py-5 text-center text-body text-fdc-muted">ยังไม่มีผลการแก้</div>
              )}
            </div>
            {readOnly ? (
              <div className="flex min-h-14 shrink-0 items-center justify-center border-t border-fdc-border px-4 py-3 text-center text-body font-bold text-fdc-muted">
                ภารกิจนี้ไม่ตรงกับ Observer record ของผู้ใช้ จึงเปิดดูผลการยิงได้เท่านั้น
              </div>
            ) : null}
            <div
              className="z-10 grid shrink-0 grid-cols-1 gap-2 border-t border-fdc-border bg-fdc-dark/95 p-3 shadow-2xl shadow-black/70 backdrop-blur sm:grid-cols-2 md:grid-cols-1 xl:grid-cols-2"
              style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
            >
              {historyOnly ? (
                <button
                  type="button"
                  onClick={onClose}
                  className="flex min-h-14 w-full items-center justify-center border border-fdc-border px-4 text-button font-bold text-fdc-yellow-text transition-colors active:bg-fdc-olive/25 sm:col-span-2 md:col-span-1 xl:col-span-2"
                >
                  กลับงานปัจจุบัน
                </button>
              ) : (
                <>
              <button
                type="button"
                disabled={saving || readOnly || !canCreateRound}
                onClick={openNewRoundInput}
                aria-label="เพิ่มผลการแก้"
                className="flex min-h-14 w-full items-center justify-center border border-lime-300/80 bg-lime-300/15 px-4 py-2 text-center text-button font-bold text-lime-100 transition-colors disabled:cursor-not-allowed disabled:border-fdc-border disabled:bg-transparent disabled:text-fdc-muted disabled:opacity-55 active:bg-lime-300/25"
              >
                เพิ่มผลการแก้
              </button>
              <button
                type="button"
                disabled={saving || readOnly || mission?.status === 'END_OF_MISSION'}
                onClick={handleEom}
                aria-label="จบภารกิจ"
                className="min-h-14 border border-fdc-yellow-border bg-fdc-yellow-accent px-4 text-button font-bold text-fdc-on-yellow transition-opacity disabled:opacity-40 active:bg-fdc-yellow-accent-pressed"
              >
                {mission?.status === 'END_OF_MISSION' ? 'จภ. แล้ว' : 'จภ.'}
              </button>
                </>
              )}
            </div>
          </section>

          <section className={`${inputOpen ? 'flex' : 'hidden md:flex'} min-h-0 min-w-0 flex-col`} aria-label="รายละเอียด Record">
            {inputOpen ? (
              <>
                <div className="flex min-h-12 shrink-0 items-center justify-between gap-3 border-b border-fdc-border px-3 py-2">
                  <div className="min-w-0">
                    <div className="text-panel-title font-bold text-fdc-yellow-text">รายละเอียด</div>
                    <div className="font-numeric text-detail text-fdc-yellow-text">ผลการยิง · นัดที่ {selectedCorrectionShotNumber}</div>
                    {editingRound?.corrections?.postFireAmendment ? (
                      <div className="text-label font-bold text-fdc-yellow-text">แก้ไขหลัง FIRE · หลักฐาน Gun เดิม</div>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEvidenceOpen(false);
                      setInputOpen(false);
                    }}
                    className="min-h-11 shrink-0 border border-fdc-border px-3 text-button font-bold text-fdc-yellow-text transition-colors active:bg-fdc-olive/25 md:hidden"
                    aria-label="กลับไปยังรายการ Record"
                  >
                    กลับ Record
                  </button>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                  <div className="divide-y divide-fdc-border/70">
              <div className="grid min-w-0 grid-cols-1 gap-3 p-3 md:grid-cols-2">
                <RecordField label="ประเภทการยิง">
                  <CycleControl
                    value={draft.fireType}
                    options={OBS_RECORD_TYPE_OPTIONS}
                    ariaLabel="ประเภทการยิง"
                    tone={getRecordToggleTone(draft.fireType)}
                    disabled={identityLocked}
                    onChange={(value) => setField('fireType', value)}
                  />
                </RecordField>
                <RecordField label="นัด">
                  <CountStepper
                    value={noFireArmed ? '0' : draft.count}
                    disabled={identityLocked || noFireArmed}
                    onChange={(value) => setField('count', value)}
                  />
                </RecordField>
              </div>
              <div className={`grid min-w-0 gap-2 p-3 pt-0 ${evidenceActive ? 'grid-cols-2' : 'grid-cols-1'}`}>
                <button
                  type="button"
                  disabled={!evidenceActive || !formEditable || !firedShotNumbers.length}
                  onClick={openRecordEvidence}
                  aria-label={`เปิด${OBSERVER_RECORD_EVIDENCE_LABEL}`}
                  className={`observer-record-evidence-trigger min-h-12 w-full border px-4 text-button font-bold transition-colors disabled:cursor-not-allowed ${evidenceActive && formEditable && firedShotNumbers.length ? 'is-active' : ''}`}
                >
                  {OBSERVER_RECORD_EVIDENCE_LABEL}
                </button>
                {evidenceActive ? (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={noFireArmed}
                    aria-label={`สถานะการยิง ${noFireArmed ? 'ไม่ยิง' : 'ยิง'}`}
                    onClick={toggleNoFire}
                    className="min-h-12 min-w-0 cursor-pointer border border-fdc-border bg-fdc-olive/10 px-2 text-button font-bold text-fdc-yellow-text transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fdc-yellow-focus active:bg-fdc-olive/25"
                  >
                    <span className="block truncate">{noFireArmed ? 'ไม่ยิง' : 'ยิง'}</span>
                  </button>
                ) : null}
              </div>
              <div className="grid min-w-0 grid-cols-1 gap-3 p-3 min-[420px]:grid-cols-2">
                <RecordField label="กส.">
                  <RecordSelect
                    ariaLabel="กส."
                    value={draft.shell}
                    options={OBS_SHELL_OPTIONS}
                    disabled={identityLocked}
                    onChange={(value) => setField('shell', value)}
                  />
                </RecordField>
                <RecordField label="ชนวน">
                  <RecordSelect
                    ariaLabel="ชนวน"
                    value={draft.fuze}
                    options={OBS_FUZE_OPTIONS.map((value) => ({ value, label: formatFuzeLabel(value) }))}
                    disabled={identityLocked}
                    onChange={(value) => setField('fuze', value)}
                  />
                </RecordField>
              </div>
              <div className="min-w-0 p-3">
                <div className="overflow-hidden border border-fdc-border" aria-label="ผลการตรวจและผลการแก้">
                  <div className="grid min-w-0 grid-cols-[4.25rem_minmax(0,1fr)_minmax(0,1fr)] bg-fdc-panel/35 sm:grid-cols-[6rem_minmax(0,1fr)_minmax(0,1fr)]">
                    <div className="flex min-w-0 items-center px-2 py-3 text-detail font-bold text-fdc-muted sm:px-3">
                      {observerOtFactor ? `ฟตม. ${observerOtFactor}` : 'ฟตม. —'}
                    </div>
                    <div
                      className="flex min-h-12 min-w-0 flex-col items-center justify-center border-l border-fdc-border px-2 py-2 text-center font-bold text-fdc-yellow-text"
                      aria-label={`ผลการตรวจ นัดที่ ${observedShotNumber}`}
                    >
                      <span className="text-panel-title">ผลการตรวจ</span>
                      <span className="font-numeric text-label text-fdc-yellow-text">นัดที่ {observedShotNumber}</span>
                    </div>
                    <div
                      className="flex min-h-12 min-w-0 flex-col items-center justify-center border-l border-fdc-border px-2 py-2 text-center font-bold text-fdc-yellow-text"
                      aria-label={`ผลการแก้ นัดที่ ${selectedCorrectionShotNumber}`}
                    >
                      <span className="text-panel-title">ผลการแก้</span>
                      <span className="font-numeric text-label text-fdc-yellow-text">นัดที่ {selectedCorrectionShotNumber}</span>
                    </div>
                  </div>
                  <ObservationCorrectionPairRow
                    label="ทางทิศ"
                    error={deflectionPairError}
                    observation={(
                      <ObservationPairControl
                        value={draft.observedDeflection}
                        direction={draft.observedDeflectionSide}
                        options={OBS_OBSERVED_DEFLECTION_OPTIONS}
                        disabled={draftLocked}
                        sendCorrection={correctionSendModes.deflection}
                        sendCorrectionDisabled={correctionLocked}
                        correctionAxisLabel="ทางทิศ"
                        directionAriaLabel="สลับผลการตรวจทางทิศ"
                        valueAriaLabel="ค่าผลการตรวจทางทิศ"
                        onDirectionChange={(value) => updateObservedDeflection({ observedDeflectionSide: value })}
                        onValueChange={(value) => updateObservedDeflection({ observedDeflection: value })}
                        onSendCorrectionChange={(enabled) => setCorrectionSendMode('deflection', enabled)}
                      />
                    )}
                    correction={(
                      <DirectionCorrectionControl
                        value={draft.correctionDeflection}
                        disabled={correctionLocked || !correctionSendModes.deflection}
                        displayZero={!correctionSendModes.deflection}
                        paired
                        onChange={updateCorrectionDeflection}
                      />
                    )}
                  />
                  <ObservationCorrectionPairRow
                    label="ทางระยะ"
                    observation={(
                      <ObservationPairControl
                        value={draft.observedRange}
                        direction={draft.observedRangeSide}
                        options={OBS_OBSERVED_RANGE_OPTIONS}
                        disabled={draftLocked}
                        sendCorrection={correctionSendModes.range}
                        sendCorrectionDisabled={correctionLocked}
                        correctionAxisLabel="ทางระยะ"
                        directionAriaLabel="สลับผลการตรวจทางระยะ"
                        valueAriaLabel="ค่าผลการตรวจทางระยะ"
                        onDirectionChange={(value) => updateObservedRange({ observedRangeSide: value })}
                        onValueChange={(value) => updateObservedRange({ observedRange: value })}
                        onSendCorrectionChange={(enabled) => setCorrectionSendMode('range', enabled)}
                      />
                    )}
                    correction={(
                      <RangeCorrectionControl
                        side={displayedCorrectionRangeSide}
                        value={correctionSendModes.range ? draft.correctionRange : '0'}
                        disabled={correctionLocked || !correctionSendModes.range}
                        paired
                        onSideChange={(value) => updateCorrectionRange({ correctionRangeSide: value })}
                        onValueChange={(value) => updateCorrectionRange({ correctionRange: value })}
                      />
                    )}
                  />
                  <ObservationCorrectionPairRow
                    label="สกต."
                    observation={(
                      <ObservationPairControl
                        value={draft.observedBurst}
                        direction={draft.observedBurstDirection}
                        options={OBS_OBSERVED_BURST_OPTIONS}
                        disabled={draftLocked}
                        sendCorrection={correctionSendModes.burst}
                        sendCorrectionDisabled={correctionLocked}
                        correctionAxisLabel="สกต."
                        directionAriaLabel="สลับผลการตรวจ สกต."
                        valueAriaLabel="ค่าผลการตรวจ สกต."
                        onDirectionChange={(value) => updateObservedBurst({ observedBurstDirection: value })}
                        onValueChange={(value) => updateObservedBurst({ observedBurst: value })}
                        onSendCorrectionChange={(enabled) => setCorrectionSendMode('burst', enabled)}
                      />
                    )}
                    correction={(
                      <BurstCorrectionControl
                        value={correctionSendModes.burst
                          ? draft.correctionBurst
                          : composeBurstCorrection(displayedCorrectionBurstDirection, '0')}
                        directionValue={displayedCorrectionBurstDirection}
                        disabled={correctionLocked || !correctionSendModes.burst}
                        paired
                        onDirectionChange={updateCorrectionBurstDirection}
                        onChange={updateCorrectionBurst}
                      />
                    )}
                  />
                </div>
              </div>
            </div>
                  </div>
                <div
                  className="z-10 shrink-0 border-t border-fdc-border bg-fdc-dark/95 p-3 shadow-2xl shadow-black/70 backdrop-blur"
                  style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
                >
                  {detailMode === 'view' ? (
                    <button
                      type="button"
                      disabled={saving || readOnly}
                      onClick={beginRecordEdit}
                      aria-label="แก้ไข Record"
                      className="flex min-h-14 w-full items-center justify-center border border-fdc-yellow-border bg-fdc-yellow-accent px-4 py-2 text-center text-button font-bold text-fdc-on-yellow transition-colors disabled:cursor-not-allowed disabled:opacity-45 active:bg-fdc-yellow-accent-pressed"
                    >
                      แก้ไข
                    </button>
                  ) : detailMode === 'edit' ? (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={saving || !canSaveRound}
                        onClick={handleSaveRound}
                        aria-label={saving ? 'กำลังบันทึกผลการแก้' : 'บันทึกผลการแก้'}
                        className="flex min-h-14 items-center justify-center border border-lime-300/80 bg-lime-300/15 px-4 py-2 text-center text-button font-bold text-lime-100 transition-colors disabled:cursor-not-allowed disabled:opacity-45 active:bg-lime-300/25"
                      >
                        {saving ? 'กำลังบันทึก...' : 'บันทึก'}
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={cancelRecordEdit}
                        aria-label="ยกเลิกการแก้ไข Record"
                        className="flex min-h-14 items-center justify-center border border-fdc-border bg-transparent px-4 py-2 text-center text-button font-bold text-fdc-yellow-text transition-colors disabled:cursor-not-allowed disabled:opacity-45 active:bg-fdc-olive/20"
                      >
                        ยกเลิก
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={saving || !canSaveRound}
                      onClick={handleSaveRound}
                      aria-label={saving ? 'กำลังบันทึกผลการแก้' : 'บันทึกผลการแก้'}
                      className={`flex min-h-14 w-full items-center justify-center px-4 py-2 text-center font-bold transition-colors disabled:cursor-not-allowed ${canSaveRound ? 'border border-lime-300/80 bg-lime-300/15 text-lime-100 active:bg-lime-300/25' : 'border border-fdc-yellow-border bg-fdc-yellow-accent text-fdc-on-yellow disabled:opacity-70'}`}
                    >
                      <span className="text-button">
                        {saving ? 'กำลังบันทึก...' : 'บันทึกผลการแก้'}
                      </span>
                    </button>
                  )}
                </div>
              </>
            ) : (
              <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 px-6 text-center">
                <div className="text-panel-title font-bold text-fdc-yellow-text">รายละเอียด</div>
                <div className="max-w-md text-body text-fdc-muted">
                  เลือก Record ทางซ้ายเพื่อดูหรือบันทึกผลการยิงของนัดนั้น
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </ObserverShell>
    <Modal
      open={eomFlowOpen}
      onClose={closeEomFlow}
      title={eomFlowStep === 'confirm' ? 'ยืนยันจบภารกิจ' : 'เลือกวิธีจบภารกิจ'}
      accessible
      panelClassName="w-full max-w-xl overflow-hidden"
      bodyClassName="overflow-y-auto"
    >
      {eomFlowStep === 'choice' ? (
        <div className="space-y-3 p-4">
          <div className="text-body text-fdc-yellow-text">
            ภารกิจปรับการยิงนี้ต้องการจบภารกิจแบบใด
          </div>
          <button
            type="button"
            data-modal-autofocus
            onClick={() => {
              setEomChoice('eom-only');
              setEomFlowStep('confirm');
            }}
            className="flex min-h-14 w-full flex-col justify-center border border-fdc-border bg-fdc-panel/25 px-4 py-3 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fdc-yellow-focus active:bg-fdc-olive/20"
          >
            <span className="text-button font-bold text-fdc-yellow-text">จภ. อย่างเดียว</span>
            <span className="text-detail text-fdc-muted">จบภารกิจทันทีโดยไม่บันทึกหลักฐานกะกำหนดเพิ่ม</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setEomChoice('record-evidence');
              setEomEvidenceCalculated(false);
              setEomFlowStep('record-evidence');
            }}
            className="flex min-h-14 w-full flex-col justify-center border border-fdc-olive bg-fdc-olive/10 px-4 py-3 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fdc-yellow-focus active:bg-fdc-olive/25"
          >
            <span className="text-button font-bold text-fdc-yellow-text">บันทึกหลักฐานกะกำหนดและ จภ.</span>
            <span className="text-detail text-fdc-muted">คำนวณหลักฐานจากนัดที่ยิงแล้วก่อนยืนยันจบภารกิจ</span>
          </button>
          <button
            type="button"
            onClick={closeEomFlow}
            className="min-h-12 w-full border border-fdc-border px-4 text-button font-bold text-fdc-yellow-text transition-colors active:bg-fdc-olive/20"
          >
            ยกเลิก
          </button>
        </div>
      ) : eomFlowStep === 'record-evidence' ? (
        <div className="space-y-4 p-4">
          <div className="border border-fdc-border bg-fdc-panel/20 p-3">
            <div className="text-button font-bold text-fdc-yellow-text">บันทึกหลักฐานกะกำหนดและ จภ.</div>
            <div className="mt-1 text-detail text-fdc-muted">
              เลือกนัดและคำนวณหลักฐานให้เสร็จก่อนเข้าสู่ขั้นยืนยัน
            </div>
          </div>
          <button
            type="button"
            disabled={!firedShotNumbers.length || evidenceSaving}
            onClick={() => openRecordEvidence({ force: true })}
            className="observer-record-evidence-trigger is-active flex min-h-14 w-full items-center justify-center border px-4 text-center text-button font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-45"
          >
            {eomEvidenceCalculated ? 'คำนวณหลักฐานกะกำหนดอีกครั้ง' : 'คำนวณหลักฐานกะกำหนด'}
          </button>
          {eomEvidenceCalculated ? (
            <div className="border border-lime-300/50 bg-lime-300/10 px-3 py-2 text-detail font-bold text-lime-100" role="status">
              คำนวณหลักฐานกะกำหนดแล้ว พร้อมไปขั้นยืนยัน
            </div>
          ) : !firedShotNumbers.length ? (
            <div className="border border-fdc-yellow-border bg-fdc-yellow-accent px-3 py-2 text-detail font-bold text-fdc-on-yellow" role="status">
              ยังไม่มีนัดที่ยืนยัน FIRE สำหรับคำนวณหลักฐานกะกำหนด
            </div>
          ) : null}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setEomFlowStep('choice')}
              className="min-h-12 border border-fdc-border px-4 text-button font-bold text-fdc-yellow-text transition-colors active:bg-fdc-olive/20"
            >
              กลับ
            </button>
            <button
              type="button"
              disabled={!eomEvidenceCalculated}
              onClick={() => setEomFlowStep('confirm')}
              className="min-h-12 border border-fdc-yellow-border bg-fdc-yellow-accent px-4 text-button font-bold text-fdc-on-yellow transition-colors disabled:cursor-not-allowed disabled:opacity-40 active:bg-fdc-yellow-accent-pressed"
            >
              ไปยืนยัน
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4 p-4">
          <div className="border border-fdc-yellow-border bg-fdc-yellow-accent p-3">
            <div className="text-button font-bold text-fdc-yellow-text">ยืนยันการจบภารกิจ</div>
            <div className="mt-1 text-body text-fdc-yellow-text">
              {eomChoice === 'record-evidence'
                ? 'ระบบจะบันทึกหลักฐานกะกำหนดที่คำนวณไว้ และจบภารกิจนี้'
                : 'ระบบจะจบภารกิจนี้โดยไม่บันทึกหลักฐานกะกำหนดเพิ่ม'}
            </div>
            <div className="mt-2 font-numeric text-detail font-bold text-fdc-muted">
              {missionDisplayName(mission)}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => setEomFlowStep(eomChoice === 'record-evidence' ? 'record-evidence' : 'choice')}
              className="min-h-12 border border-fdc-border px-4 text-button font-bold text-fdc-yellow-text transition-colors disabled:cursor-not-allowed disabled:opacity-40 active:bg-fdc-olive/20"
            >
              กลับ
            </button>
            <button
              type="button"
              disabled={saving || (eomChoice === 'record-evidence' && !eomEvidenceCalculated)}
              onClick={() => submitEndOfMission(eomChoice)}
              className="min-h-12 border border-red-400/80 bg-red-950/30 px-4 text-button font-bold text-red-200 transition-colors disabled:cursor-not-allowed disabled:opacity-40 active:bg-red-950/50"
            >
              {saving ? 'กำลังบันทึก...' : 'ยืนยัน จภ.'}
            </button>
          </div>
        </div>
      )}
    </Modal>
    <Modal
      open={evidenceOpen}
      onClose={() => setEvidenceOpen(false)}
      title={OBSERVER_RECORD_EVIDENCE_LABEL}
      accessible
      panelClassName="record-evidence-modal observer-record-evidence-modal w-[78vw] max-w-[980px] h-[72vh] max-h-[72vh] overflow-hidden"
    >
      <RecordEvidenceModalContent
        fuzeMode={evidenceFuze}
        setFuzeMode={setEvidenceFuze}
        rangeSign={evidenceRangeSign}
        setRangeSign={setEvidenceRangeSign}
        rangeAmount={evidenceRangeAmount}
        setRangeAmount={setEvidenceRangeAmount}
        deflectionRecords={evidenceData.deflectionRecords}
        selectedDeflectionKeys={evidenceSelectedDeflections}
        setSelectedDeflectionKeys={setEvidenceSelectedDeflections}
        observationDrafts={evidenceObservationDrafts}
        setObservationDrafts={setEvidenceObservationDrafts}
        timeRecords={evidenceData.timeRecords}
        selectedTimeShotKeys={evidenceSelectedTimeShots}
        setSelectedTimeShotKeys={setEvidenceSelectedTimeShots}
        timeShotDrafts={evidenceTimeShotDrafts}
        setTimeShotDrafts={setEvidenceTimeShotDrafts}
        timeCondition={evidenceTimeCondition}
        setTimeCondition={setEvidenceTimeCondition}
        otFactor={evidenceData.otFactor}
        sourceLabel={`ผลการแก้ นัดที่ ${correctionRoundLabel}`}
        savedSnapshot={getEvidenceSavedSnapshot()}
        onSave={handleSaveRecordEvidence}
        saving={evidenceSaving}
      />
    </Modal>
    </>
  );
}

function ObserverRecordWorkflow(props) {
  const [historyOpen, setHistoryOpen] = useState(false);
  if (historyOpen) {
    return (
      <RecordSheet
        {...props}
        historyOnly
        onClose={() => setHistoryOpen(false)}
      />
    );
  }
  return (
    <SequentialRecordSheet
      {...props}
      onOpenHistory={() => setHistoryOpen(true)}
    />
  );
}

function ObserverMobileSurface({ mapping, onMappingChange, onRefreshMapping }) {
  const { scenario, missions, loadScenario, loadError, setActiveMissionId, socket } = useScenario();
  const [selectedMissionId, setSelectedMissionId] = useState('');
  const [sheet, setSheet] = useState('');
  const [pendingWarningOrder, setPendingWarningOrder] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showFiringChart, setShowFiringChart] = useState(false);
  const [busy, setBusy] = useState(false);
  const [acknowledgedFirePrompts, setAcknowledgedFirePrompts] = useState(() => new Set());
  const [pendingFireAlerts, setPendingFireAlerts] = useState([]);
  const [selectedExecution, setSelectedExecution] = useState(null);
  const [executionPickerMission, setExecutionPickerMission] = useState(null);
  const [executionPickerHistories, setExecutionPickerHistories] = useState([]);
  const [executionPickerLoading, setExecutionPickerLoading] = useState(false);
  const [executionPickerError, setExecutionPickerError] = useState('');
  const executionPickerRequestRef = useRef(0);
  const selectedExecutionRefreshRef = useRef(0);

  const observer = mapping?.observer || {};
  const observerCoordinatesMissing = !observerHasUsableCoordinates(observer);
  const [coordinateGateView, setCoordinateGateView] = useState(() => (
    observerCoordinatesMissing ? 'warning' : ''
  ));
  const cffMissions = useMemo(
    () => ownObserverMissions(missions, mapping).sort((a, b) => Number(b.cffNumber || 0) - Number(a.cffNumber || 0)),
    [missions, mapping],
  );

  const selectedMissionSource = useMemo(
    () => cffMissions.find((mission) => mission.id === selectedMissionId) || (!selectedMissionId ? cffMissions[0] : null) || null,
    [cffMissions, selectedMissionId],
  );
  const selectedMission = useMemo(() => {
    if (!selectedMissionSource) return null;
    const executionCount = getObserverExecutionCount(selectedMissionSource);
    if (selectedExecution?.missionId === selectedMissionSource.id) {
      return buildObserverExecutionMission(selectedMissionSource, selectedExecution, executionCount);
    }
    const currentSummary = (selectedMissionSource.executionSummaries || []).find((execution) => execution?.isCurrent);
    if (!currentSummary || executionCount <= 1) return selectedMissionSource;
    return {
      ...selectedMissionSource,
      observerExecution: currentSummary,
      observerExecutionCount: executionCount,
    };
  }, [selectedMissionSource, selectedExecution]);
  const selectedFireAlertContext = useMemo(() => ({
    missionId: selectedMission?.id || '',
    firingUnitId: selectedMission?.observerExecution?.firingUnitId
      || selectedMission?.fireSignal?.firingUnitId
      || '',
    firingPointId: selectedMission?.observerExecution?.firingPointId
      || selectedMission?.fireSignal?.firingPointId
      || '',
  }), [
    selectedMission?.fireSignal?.firingPointId,
    selectedMission?.fireSignal?.firingUnitId,
    selectedMission?.id,
    selectedMission?.observerExecution?.firingPointId,
    selectedMission?.observerExecution?.firingUnitId,
  ]);
  const otherAlertCountsByMission = useMemo(() => countObserverFireAlertsByMission(
    pendingFireAlerts,
    selectedFireAlertContext,
  ), [pendingFireAlerts, selectedFireAlertContext]);
  const otherAlertCount = useMemo(() => Object.values(otherAlertCountsByMission)
    .reduce((sum, count) => sum + Number(count || 0), 0), [otherAlertCountsByMission]);
  const selectedOwnMission = isMissionOwnedByMappedObserver(selectedMission, mapping);
  const selectedRecordMode = getObserverRecordMode(selectedMission);
  const selectedMissionEnded = String(selectedMission?.observerExecution?.status || selectedMission?.status || '').trim().toUpperCase() === 'END_OF_MISSION';
  const canOpenRecordSelectedMission = Boolean(selectedOwnMission && selectedRecordMode);
  const selectedFireSignal = selectedMission?.fireSignal || null;
  const canCreateRecordSelectedMission = Boolean(
    canOpenRecordSelectedMission
    && !selectedMission?.observerExecution?.readOnly
    && (
      selectedFireSignal?.canSubmitObservation
      || selectedFireSignal?.canSubmitCorrection
      || selectedFireSignal?.canSubmitEndOfMission
    ),
  );
  const selectedFireButtonStatus = getObserverFireButtonStatus(selectedFireSignal);
  const selectedFirePromptKey = selectedFireSignal?.canSubmitObservation
    ? `${selectedMission?.id || ''}:${positiveInteger(selectedFireSignal.requiredShotNumber, 1)}`
    : selectedFireSignal?.canSubmitEndOfMission
      ? `${selectedMission?.id || ''}:eom:${positiveInteger(selectedFireSignal.latestConfirmedShot, 1)}`
      : '';
  const fireRecordNeedsAttention = Boolean(
    selectedFirePromptKey && !acknowledgedFirePrompts.has(selectedFirePromptKey),
  );
  const selectedLocationGrid = selectedMission ? getLocationGrid(selectedMission) : { line3: [], line31: [] };
  const selectedFrom = selectedMission?.cff?.observer?.callSign || selectedMission?.cff?.observer?.name;
  const selectedTo = selectedMission?.cff?.destination?.callSign || selectedMission?.cff?.destination?.unitName;
  const selectedExecutionLabel = observerExecutionSequenceLabel(
    selectedMission?.observerExecution,
    selectedMission?.observerExecutionCount || selectedMission?.executionCount,
  );
  const selectedObserverMessages = useMemo(
    () => selectObserverMessages(selectedMission || {}),
    [selectedMission],
  );

  useEffect(() => {
    if (!socket || !selectedExecution?.missionId || !selectedExecution?.executionKey) return undefined;
    const refreshSelectedExecution = async (payload = {}) => {
      if (payload?.missionId && String(payload.missionId) !== String(selectedExecution.missionId)) return;
      const requestId = selectedExecutionRefreshRef.current + 1;
      selectedExecutionRefreshRef.current = requestId;
      try {
        const { data } = await api.get(`/missions/${selectedExecution.missionId}`, {
          params: { includeExecutions: 'true' },
        });
        if (selectedExecutionRefreshRef.current !== requestId) return;
        const histories = Array.isArray(data?.executionHistories) ? data.executionHistories : [];
        const refreshed = findObserverExecution(histories, selectedExecution.executionKey);
        if (refreshed) {
          setSelectedExecution({ ...refreshed, missionId: data.id, executionCount: histories.length });
        }
      } catch (error) {
        if (selectedExecutionRefreshRef.current !== requestId) return;
        if (isObserverAccessError(error)) handleMissionAccessDenied();
      }
    };
    socket.on('mission:fire-confirmed', refreshSelectedExecution);
    socket.on('connect', refreshSelectedExecution);
    return () => {
      selectedExecutionRefreshRef.current += 1;
      socket.off('mission:fire-confirmed', refreshSelectedExecution);
      socket.off('connect', refreshSelectedExecution);
    };
  }, [socket, selectedExecution?.executionKey, selectedExecution?.missionId]);

  useEffect(() => {
    if (observerCoordinatesMissing) {
      setSheet('');
      setCoordinateGateView((current) => current || 'warning');
      return;
    }
    setCoordinateGateView((current) => (current === 'warning' ? '' : current));
  }, [observerCoordinatesMissing]);

  useEffect(() => {
    if (selectedMissionId && !cffMissions.some((mission) => mission.id === selectedMissionId)) {
      setSheet((current) => ['edit', 'record', 'cff', 'warning'].includes(current) ? '' : current);
      setSelectedExecution(null);
      setActiveMissionId?.(null);
    }
    if (!cffMissions.length) {
      setSelectedMissionId('');
      setSelectedExecution(null);
      return;
    }
    if (!cffMissions.some((mission) => mission.id === selectedMissionId)) {
      setSelectedMissionId(cffMissions[0].id);
    }
  }, [cffMissions, selectedMissionId, setActiveMissionId]);

  const refresh = useCallback(async () => {
    setBusy(true);
    try {
      await Promise.all([loadScenario?.(), onRefreshMapping?.()]);
    } finally {
      setBusy(false);
    }
  }, [loadScenario, onRefreshMapping]);

  function selectMission(mission, execution = null) {
    if (!isMissionOwnedByMappedObserver(mission, mapping)) return;
    setSelectedMissionId(mission.id);
    setSelectedExecution(execution ? {
      ...execution,
      missionId: mission.id,
      executionCount: getObserverExecutionCount(mission),
    } : null);
    setActiveMissionId?.(mission.id);
  }

  async function loadExecutionPicker(mission) {
    if (!mission?.id) return;
    const requestId = executionPickerRequestRef.current + 1;
    executionPickerRequestRef.current = requestId;
    setExecutionPickerMission(mission);
    setExecutionPickerHistories([]);
    setExecutionPickerError('');
    setExecutionPickerLoading(true);
    try {
      const { data } = await api.get(`/missions/${mission.id}`, {
        params: { includeExecutions: 'true' },
      });
      if (executionPickerRequestRef.current !== requestId) return;
      const histories = Array.isArray(data?.executionHistories) ? data.executionHistories : [];
      setExecutionPickerMission(data || mission);
      setExecutionPickerHistories(histories);
      if (!histories.length) setExecutionPickerError('ไม่พบประวัติการยิงของเป้าหมายนี้');
    } catch (error) {
      if (executionPickerRequestRef.current !== requestId) return;
      if (isObserverAccessError(error)) {
        handleMissionAccessDenied();
        setExecutionPickerMission(null);
      } else {
        setExecutionPickerError(error.response?.data?.error || 'โหลดประวัติการยิงไม่ได้');
      }
    } finally {
      if (executionPickerRequestRef.current === requestId) setExecutionPickerLoading(false);
    }
  }

  function handleMissionListSelect(mission) {
    if (!isMissionOwnedByMappedObserver(mission, mapping)) return;
    if (hasMultipleObserverExecutions(mission)) {
      setSidebarOpen(false);
      loadExecutionPicker(mission);
      return;
    }
    selectMission(mission);
    setSidebarOpen(false);
  }

  function closeExecutionPicker() {
    executionPickerRequestRef.current += 1;
    setExecutionPickerMission(null);
    setExecutionPickerHistories([]);
    setExecutionPickerError('');
    setSidebarOpen(true);
  }

  function selectExecutionHistory(execution) {
    const mission = executionPickerMission;
    if (!mission || !execution) return;
    selectMission(mission, {
      ...execution,
      executionCount: executionPickerHistories.length || getObserverExecutionCount(mission),
    });
    executionPickerRequestRef.current += 1;
    setExecutionPickerMission(null);
    setExecutionPickerHistories([]);
    setExecutionPickerError('');
    setSheet('record');
  }

  async function handleRecordSaved() {
    await loadScenario?.();
    if (!selectedExecution?.missionId || !selectedExecution?.executionKey) return;
    try {
      const { data } = await api.get(`/missions/${selectedExecution.missionId}`, {
        params: { includeExecutions: 'true' },
      });
      const histories = Array.isArray(data?.executionHistories) ? data.executionHistories : [];
      const refreshed = findObserverExecution(histories, selectedExecution.executionKey);
      if (refreshed) {
        setSelectedExecution({ ...refreshed, missionId: data.id, executionCount: histories.length });
      }
    } catch (error) {
      if (isObserverAccessError(error)) handleMissionAccessDenied();
    }
  }

  function handleMissionAccessDenied() {
    executionPickerRequestRef.current += 1;
    setSheet('');
    setSelectedMissionId('');
    setSelectedExecution(null);
    setExecutionPickerMission(null);
    setActiveMissionId?.(null);
    loadScenario?.().catch(() => {});
    onRefreshMapping?.().catch(() => {});
  }

  function openWarningOrders() {
    setPendingWarningOrder('');
    setSheet('warning');
  }

  function handleWarningOrderSelect(warningOrder) {
    setPendingWarningOrder(warningOrder);
    setSheet('cff');
  }

  const unitName = text(mapping?.scenario?.name || scenario?.name, 'SCENARIO');
  const headerTitle = [
    observer.callSign,
    observer.shortName || observer.name,
    unitName,
  ].filter((value) => value != null && String(value).trim() !== '').join(' ') || 'OBSERVER';

  return (
    <main className="min-h-dvh overflow-x-hidden bg-fdc-black pb-[calc(11rem+env(safe-area-inset-bottom))] text-fdc-yellow-text">
      <ObserverFireAlertOverlay
        socket={socket}
        activeContext={selectedFireAlertContext}
        onPendingAlertsChange={setPendingFireAlerts}
      />
      <ObserverFiringChartModal
        open={showFiringChart}
        onClose={() => setShowFiringChart(false)}
      />
      <Modal
        open={coordinateGateView === 'warning'}
        onClose={() => setCoordinateGateView('')}
        title="พิกัดผู้ตรวจการณ์"
        accessible
        ariaLabel="กรุณาใส่พิกัดที่อยู่ของตนเอง"
        panelClassName="max-w-md"
        bodyClassName="p-4 sm:p-5"
      >
        <div className="flex min-w-0 flex-col items-center border border-fdc-yellow-border bg-fdc-yellow-accent px-4 py-6 text-center sm:px-6">
          <span className="flex h-14 w-14 items-center justify-center border border-fdc-yellow-border text-fdc-yellow-text" aria-hidden="true">
            <MapPin className="h-7 w-7" strokeWidth={2} />
          </span>
          <div className="mt-4 text-h3 font-bold text-fdc-yellow-text">
            กรุณาใส่พิกัดที่อยู่ของตนเอง
          </div>
          <div className="mt-2 max-w-sm text-body text-fdc-muted">
            ต้องมี Easting และ Northing ที่ ACTIVE ก่อนใช้งาน Observer และส่ง CFF
          </div>
          <button
            type="button"
            data-modal-autofocus
            onClick={() => setCoordinateGateView('positions')}
            className="mt-5 min-h-12 w-full border border-lime-400 bg-lime-400/20 px-4 text-button font-bold text-lime-100 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-300 active:bg-lime-400/30"
          >
            ไปที่รายการพิกัด
          </button>
        </div>
      </Modal>
      {coordinateGateView === 'positions' ? (
        <ObserverPositionSheet
          mapping={mapping}
          onMappingChange={onMappingChange}
          onClose={() => setCoordinateGateView('')}
        />
      ) : null}
      <header className="sticky top-0 z-30 border-b border-fdc-border bg-fdc-black/95 px-3 py-3 backdrop-blur">
        <div className="observer-mobile-header-main flex items-start gap-2">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="relative flex min-h-11 w-11 shrink-0 items-center justify-center border border-fdc-border text-fdc-yellow-text active:bg-fdc-olive/30"
            aria-label={`เปิด CFF list${otherAlertCount ? ` · ใหม่ ${otherAlertCount} รายการ` : ''}`}
            title="เปิด CFF list"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
            {otherAlertCount ? (
              <span className="observer-other-target-menu-tag text-micro font-bold" aria-live="polite">
                ใหม่ · <span className="font-numeric">{otherAlertCount}</span>
              </span>
            ) : null}
          </button>
          <button
            type="button"
            onClick={() => setSheet('profile')}
            className="min-h-11 min-w-0 flex-1 px-1 text-left active:bg-fdc-olive/20"
            aria-label="แก้ไขข้อมูลและพิกัดผู้ตรวจการณ์"
            title="แก้ไขข้อมูลและพิกัดผู้ตรวจการณ์"
          >
            <div className="flex min-w-0 items-center gap-2">
              <div className="truncate text-label font-bold text-fdc-yellow-text">{headerTitle}</div>
              <Pencil className="h-4 w-4 shrink-0 text-fdc-muted" aria-hidden="true" />
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-detail">
              <span className="font-bold text-lime-200">ต.</span>
              <span className="font-numeric text-fdc-yellow-text">{formatGrid(observer.easting, observer.northing)}</span>
              <span className="text-fdc-muted">ความสูง</span>
              <span className="font-numeric text-fdc-yellow-text">{text(observer.altitude)}</span>
            </div>
          </button>
          <div className="observer-mobile-header-actions flex shrink-0 items-center gap-2">
            <AlertSoundSettingsButton
              className="flex min-h-11 min-w-11 items-center justify-center border border-fdc-border text-fdc-muted transition-colors active:bg-fdc-olive/30"
            />
            <button
              type="button"
              disabled={busy}
              onClick={refresh}
              className="min-h-11 border border-fdc-olive px-3 text-button font-bold text-lime-200 transition-opacity disabled:opacity-45 active:bg-fdc-olive/30"
            >
              SYNC
            </button>
            <button
              type="button"
              onClick={() => setShowFiringChart(true)}
              className="flex min-h-11 items-center justify-center gap-2 border border-fdc-olive px-3 text-button font-bold text-lime-200 active:bg-fdc-olive/30"
              aria-label="เปิด Firing Chart"
            >
              <MapIcon className="h-4 w-4" aria-hidden="true" />
              <span>MAP</span>
            </button>
            <button
              type="button"
              onClick={() => setSheet('logout')}
              className="min-h-11 border border-fdc-border px-3 text-button font-bold text-fdc-muted active:bg-fdc-olive/20"
            >
              ออก
            </button>
          </div>
        </div>
        {loadError ? <div className="mt-2 border border-red-500/60 bg-red-500/10 px-3 py-2 text-detail text-red-100">{loadError}</div> : null}
      </header>

      <section className="px-3 py-3">
        <section className="border border-fdc-border bg-fdc-dark/90 px-3 py-2.5" aria-label="TARGET & CFF SUMMARY">
          {selectedMission ? (
            <>
              <SummaryGridLine>
                <SummaryInlineCell
                  label="Target Number"
                  value={getMissionTargetNumber(selectedMission)}
                  mono
                  accessory={(
                    <span className="flex shrink-0 items-center gap-2">
                      {selectedExecutionLabel ? (
                        <span className="px-1 font-numeric text-label font-bold text-lime-200">
                          {selectedExecutionLabel}
                        </span>
                      ) : null}
                      <span className={`border px-2 py-1 text-micro font-bold ${getStatusTone(selectedMission.status)}`}>
                        {getStatusLabel(selectedMission.status)}
                      </span>
                    </span>
                  )}
                />
              </SummaryGridLine>
              <SummaryGridLine columns={2}>
                <SummaryGridCell label="TO" value={selectedTo} />
                <SummaryGridCell label="FROM" value={selectedFrom} />
              </SummaryGridLine>
              <SummaryGridLine className="my-2 border border-red-500 bg-red-500 py-0 text-black">
                <div className="flex min-h-[4rem] min-w-0 flex-col items-center justify-center px-3 py-3 text-center">
                  <div className="break-words text-center text-label font-bold uppercase leading-tight">WARNING ORDER</div>
                  <div className="mt-1 min-w-0 break-words text-center text-value font-bold leading-snug">
                    {formatWarningOrderAbbr(selectedMission.cff?.warningOrder)} {text(selectedMission.cff?.warningOrder)}
                  </div>
                </div>
              </SummaryGridLine>
              <SummaryGridLine>
                <SummaryValueOnlyCell
                  value={getLocationMethodLabel(selectedMission.cff)}
                  ariaLabel="วิธีระบุที่ตั้งเป้าหมาย / Target Location Method"
                />
              </SummaryGridLine>
              <SummaryGridLine columns={Math.min(Math.max(selectedLocationGrid.line3.length, 1), 3)}>
                {selectedLocationGrid.line3.map((cell) => (
                  <SummaryGridCell key={`line3-${cell.label}`} label={cell.label} value={cell.value} mono={cell.mono} />
                ))}
              </SummaryGridLine>
              {selectedLocationGrid.line31.length ? (
                <SummaryGridLine columns={3}>
                  {selectedLocationGrid.line31.map((cell) => (
                    <SummaryGridCell key={`line31-${cell.label}`} label={cell.label} value={cell.value} mono={cell.mono} />
                  ))}
                </SummaryGridLine>
              ) : null}
              <SummaryGridLine>
                <SummaryGridCell label="Target Description" value={selectedMission.cff?.targetDescription} />
              </SummaryGridLine>
              <SummaryGridLine>
                <SummaryGridCell label="Size" value={selectedMission.cff?.size} />
              </SummaryGridLine>
              <SummaryGridLine>
                <SummaryGridCell label="Fuze" value={formatFuzeLabel(selectedMission.cff?.fuze)} />
              </SummaryGridLine>
              {selectedObserverMessages.length ? (
                <div className="observer-message-inline" aria-label="ข่าวถึงผู้ตรวจการณ์" role="status">
                  <div className="observer-message-inline-title">ข่าวถึงผู้ตรวจการณ์</div>
                  <div className="observer-message-inline-value">
                    {formatObserverMessageSummary(selectedObserverMessages[0])}
                  </div>
                </div>
              ) : null}
              {selectedMissionEnded ? (
                <SummaryGridLine className="pt-3">
                  <span
                    className="observer-eom-status-label flex min-h-14 w-full items-center justify-center border px-4 py-2 text-center text-h3 font-bold"
                    role="status"
                    aria-live="polite"
                  >
                    จบภารกิจ
                  </span>
                </SummaryGridLine>
              ) : canOpenRecordSelectedMission ? (
                <SummaryGridLine className="pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedFirePromptKey) {
                        setAcknowledgedFirePrompts((current) => {
                          const next = new Set(current);
                          next.add(selectedFirePromptKey);
                          return next;
                        });
                      }
                      setSheet('record');
                    }}
                    aria-label={`บันทึกผลการยิง — ${selectedFireButtonStatus.summaryLabel}`}
                    className={`mx-auto flex min-h-14 w-full max-w-sm flex-col items-center justify-center border px-4 py-2 text-center font-bold transition-colors ${fireRecordNeedsAttention ? 'observer-fire-record-attention' : ''} ${canCreateRecordSelectedMission ? 'border-lime-300/80 bg-lime-300/15 text-lime-100 active:bg-lime-300/25' : 'border-fdc-yellow-border bg-fdc-yellow-accent text-fdc-on-yellow active:bg-fdc-yellow-accent-pressed'}`}
                  >
                    <span className="text-button">บันทึกผลการยิง</span>
                    <span className="mt-0.5 text-detail font-bold" role="status" aria-live="polite">
                      {selectedFireButtonStatus.summaryLabel}
                    </span>
                  </button>
                </SummaryGridLine>
              ) : null}
            </>
          ) : (
            <div className="min-h-24 py-8 text-center text-body text-fdc-muted">เลือก CFF เพื่อดูสรุป</div>
          )}
        </section>
      </section>

      <footer className="fixed inset-x-0 bottom-0 z-40 border-t border-fdc-border bg-fdc-black/95 px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 backdrop-blur">
        <button
          type="button"
          disabled={!canOpenRecordSelectedMission}
          onClick={() => setSheet('record')}
          className="min-h-14 w-full border border-fdc-olive px-3 text-button font-bold text-lime-200 transition-opacity disabled:opacity-35 active:bg-fdc-olive/30"
        >
          แผ่นบันทึกการยิง
        </button>
        <button
          type="button"
          onClick={openWarningOrders}
          className="mt-2 min-h-16 w-full bg-lime-400 px-3 text-button font-bold text-black active:bg-lime-300"
        >
          ส่งคำขอยิงใหม่
        </button>
      </footer>

      <ObserverListPanel
        open={sidebarOpen}
        cffMissions={cffMissions}
        selectedMission={selectedMission}
        alertCountsByMission={otherAlertCountsByMission}
        onSelectMission={handleMissionListSelect}
        onClose={() => setSidebarOpen(false)}
      />

      {executionPickerMission ? (
        <ObserverExecutionHistorySheet
          mission={executionPickerMission}
          histories={executionPickerHistories}
          loading={executionPickerLoading}
          error={executionPickerError}
          pendingFireAlerts={pendingFireAlerts}
          onRetry={() => loadExecutionPicker(executionPickerMission)}
          onSelect={selectExecutionHistory}
          onClose={closeExecutionPicker}
        />
      ) : null}

      {sheet === 'warning' ? (
        <WarningOrderSheet onSelect={handleWarningOrderSelect} onClose={() => setSheet('')} />
      ) : null}
      {sheet === 'cff' ? (
        <CffSheet
          warningOrder={pendingWarningOrder || WARNING_ORDERS[0]}
          observerId={mapping?.observerId}
          onClose={() => setSheet('')}
          onSubmitted={async (mission) => {
            const submittedMissionId = String(mission?.id || '').trim();
            try {
              await loadScenario?.({
                entityType: 'mission',
                entityId: submittedMissionId,
                action: 'created',
              }, { immediate: true });
              if (submittedMissionId) {
                setSelectedMissionId(submittedMissionId);
                setSelectedExecution(null);
                setActiveMissionId?.(submittedMissionId);
              }
            } catch {
              toast.error('ส่งคำขอยิงแล้ว แต่โหลดคำขอใหม่ไม่ได้ กรุณากด SYNC');
            } finally {
              setSheet('');
            }
          }}
        />
      ) : null}
      {sheet === 'edit' && selectedOwnMission ? (
        <EditCffSheet
          key={selectedMission.id}
          onAccessDenied={handleMissionAccessDenied}
          mission={selectedMission}
          onClose={() => setSheet('')}
          onSaved={async (mission) => {
            if (mission?.id) setSelectedMissionId(mission.id);
            await loadScenario?.();
          }}
        />
      ) : null}
      {sheet === 'record' && canOpenRecordSelectedMission ? (
        <ObserverRecordWorkflow
          key={`${selectedMission.id}:${selectedMission?.observerExecution?.executionKey || 'current'}`}
          onAccessDenied={handleMissionAccessDenied}
          mission={selectedMission}
          readOnly={!selectedOwnMission || Boolean(selectedMission?.observerExecution?.readOnly)}
          canCreateRound={canCreateRecordSelectedMission}
          fireSignal={selectedFireSignal}
          onClose={() => setSheet('')}
          onSaved={handleRecordSaved}
        />
      ) : null}
      {sheet === 'profile' ? (
        <ObserverProfileSheet
          mapping={mapping}
          onClose={() => setSheet('')}
          onMappingChange={onMappingChange}
        />
      ) : null}
      {sheet === 'logout' ? <LogoutSheet onClose={() => setSheet('')} /> : null}
    </main>
  );
}

function LogoutSheet({ onClose }) {
  const { logout } = useAuth();
  const navigate = useNavigate();
  function handleLogout() {
    logout();
    navigate('/login', { replace: true });
  }
  return (
    <ObserverShell title="ออกจากระบบ" subtitle="ยืนยันการออกจาก Observer window" onClose={onClose}>
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={onClose}
          className="min-h-14 border border-fdc-border px-4 text-button font-bold text-fdc-yellow-text active:bg-fdc-olive/30"
        >
          ยกเลิก
        </button>
        <button
          type="button"
          onClick={handleLogout}
          className="min-h-14 bg-red-600 px-4 text-button font-bold text-white active:bg-red-500"
        >
          ออกจากระบบ
        </button>
      </div>
    </ObserverShell>
  );
}

function ObserverPageContent({ mapping, onMappingChange, onRefreshMapping }) {
  return (
    <ObserverMobileSurface
      mapping={mapping}
      onMappingChange={onMappingChange}
      onRefreshMapping={onRefreshMapping}
    />
  );
}

export default function ObserverPage() {
  const [mapping, setMapping] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const { logout, token } = useAuth();
  const { socket, connectionState } = useSocket(token);
  const mappingGeneration = useRef(0);
  const mappingQueue = useRef(null);
  const navigate = useNavigate();

  const performMappingLoad = useCallback(async (batch = []) => {
    const fatal = batch.some((options) => options.fatal ?? options.showLoading);
    const generation = mappingGeneration.current;
    try {
      const { data } = await api.get('/observer/me');
      if (generation !== mappingGeneration.current) return null;
      setMapping(data?.mapping?.active ? data.mapping : null);
      setError('');
      return data?.mapping || null;
    } catch (err) {
      if (generation !== mappingGeneration.current) return null;
      const message = err.response?.data?.error || 'โหลด Observer context ไม่ได้';
      if (fatal || isObserverAccessError(err)) {
        setMapping(null);
        setError(message);
      }
      toast.error(message);
      throw err;
    } finally {
      if (generation === mappingGeneration.current) setLoading(false);
    }
  }, []);

  const loadMapping = useCallback((options = {}) => {
    mappingGeneration.current += 1;
    if (options.showLoading) setLoading(true);
    return mappingQueue.current?.request(options, { immediate: true }) || Promise.resolve(null);
  }, []);

  useEffect(() => {
    mappingQueue.current = createRefreshQueue(performMappingLoad, { batchMs: 120 });
    loadMapping({ showLoading: true }).catch(() => {});
    return () => {
      mappingGeneration.current += 1;
      mappingQueue.current?.dispose();
      mappingQueue.current = null;
    };
  }, [loadMapping, performMappingLoad]);

  const invalidateAccess = useCallback(() => {
    setMapping(null);
    setError('');
    loadMapping({ showLoading: true }).catch(() => {});
  }, [loadMapping]);

  useEffect(() => {
    if (!socket) return undefined;
    const refreshMapping = () => loadMapping().catch(() => {});
    socket.on('observer:access-changed', invalidateAccess);
    socket.on('connect', refreshMapping);
    const handleVisible = () => {
      if (document.visibilityState === 'visible') refreshMapping();
    };
    document.addEventListener('visibilitychange', handleVisible);
    const timer = connectionState !== 'online' ? window.setInterval(handleVisible, 5000) : null;
    return () => {
      socket.off('observer:access-changed', invalidateAccess);
      socket.off('connect', refreshMapping);
      document.removeEventListener('visibilitychange', handleVisible);
      if (timer) window.clearInterval(timer);
    };
  }, [socket, connectionState, invalidateAccess, loadMapping]);

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-fdc-black px-6 text-center text-body font-bold text-fdc-lime">
        กำลังโหลด Observer...
      </div>
    );
  }

  if (error || !mapping?.scenarioId) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-fdc-black p-6 text-fdc-yellow-text">
        <div className="w-full max-w-md border border-fdc-border bg-fdc-dark/90 p-4 text-center">
          <div className="text-panel-title font-bold text-fdc-yellow-text">OBSERVER</div>
          <div className="mt-3 text-body text-red-200">{error || 'ไม่พบ Scenario mapping สำหรับ Observer นี้'}</div>
          <button
            type="button"
            onClick={() => {
              logout();
              navigate('/login', { replace: true });
            }}
            className="mt-4 min-h-14 w-full border border-fdc-border px-4 text-button font-bold text-fdc-yellow-text active:bg-fdc-olive/30"
          >
            กลับหน้า Login
          </button>
        </div>
      </div>
    );
  }

  const currentMappingGeneration = mappingGeneration.current;
  return (
    <ScenarioProvider
      key={`${mapping.scenarioId}:${mapping.observerId}`}
      scenarioId={mapping.scenarioId}
      observerMapping={mapping}
      onObserverAccessDenied={invalidateAccess}
    >
      <ObserverPageContent
        mapping={mapping}
        onMappingChange={(nextMapping) => {
          if (nextMapping && mappingGeneration.current === currentMappingGeneration) setMapping(nextMapping);
        }}
        onRefreshMapping={() => loadMapping()}
      />
    </ScenarioProvider>
  );
}
