import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ScenarioProvider, useScenario } from '../context/ScenarioContext';
import FiringPlanExecutionAlertDeck from '../components/common/FiringPlanExecutionAlertDeck';
import { useTheme } from '../hooks/useTheme';
import useFdoWorkspaceMirror from '../hooks/useFdoWorkspaceMirror';
import api from '../utils/api';
import { buildFiringTableChargeGroups } from '../utils/firingTableChoices';
import { loadFiringTableCatalog } from '../utils/firingTableRepository';
import {
  findFiringSheetForRequest,
  findFiringSheetForFiringContext,
  getFireOrderExecutionSheetTabs,
  getMassFireFiringSheetTabs,
  getFireOrderFiringPointId,
  getFireOrderFiringUnitId,
  isMassFireFiringSheetReadOnly,
} from '../utils/fireOrderContext';
import {
  chartEntityKey,
  chartPreferenceFromEntity,
  hiddenChartEntityIds,
  normalizeChartVisibility,
  updateChartVisibility,
} from '../utils/chartVisibility';
import {
  applyDerivedObservationFallback,
  deriveObservationFromCorrection,
} from '../utils/adjustFireObservation';
import { normalizeRecordEvidenceDeflectionObservation } from '../utils/recordEvidenceRounds';
import {
  computeRecordEvidenceDeflection as computeRecordEvidenceDeflectionShared,
  getRecordEvidenceConsiderationCount as getRecordEvidenceConsiderationCountShared,
} from '../utils/recordEvidenceCalculation';
import toast from 'react-hot-toast';
import MissionList from '../components/MissionList';
import CFFForm from '../components/CFF/CFFForm';
import CFFSidebar from '../components/CFF/CFFSidebar';
import FiringPointManager from '../components/CFF/FiringPointManager';
import HipShootFiringPointManager from '../components/CFF/HipShootFiringPointManager';
import TargetListModal from '../components/CFF/TargetListModal';
import TargetReadOnlyReport from '../components/CFF/TargetReadOnlyReport';
import UnitDetailManager from '../components/CFF/UnitDetailManager';
import EntityRelationshipViewer from '../components/Entity/EntityRelationshipViewer';
import UnitActivityLogViewer from '../components/Log/UnitActivityLogViewer';
import AdminMemberModal from '../components/admin/AdminMemberModal';
import FireCommandOrderPanel from '../components/FireOrder/FireCommandOrderPanel';
import FireSopDetail from '../components/FireOrder/FireSopDetail';
import FireOrderPanel from '../components/FireOrder/FireOrderPanel';
import FiringChart from '../components/FiringChart/FiringChart';
import PositionSidebar from '../components/FiringChart/PositionSidebar';
import ComputationPanel from '../components/ComputationPanel/ComputationPanel';
import SpecialCorrectionPanel from '../components/SpecialCorrection/SpecialCorrectionPanel';
import FiringSheet from '../components/FiringSheet/FiringSheet';
import ControlSidebar from '../components/FiringSheet/ControlSidebar';
import FiringTableSidebar from '../components/FiringTable/FiringTableSidebar';
import FiringTablePanel from '../components/FiringTable/FiringTablePanel';
import Modal from '../components/common/Modal';
import DtgText from '../components/common/DtgText';
import GridCoordinateInput from '../components/common/GridCoordinateInput';
import FireAlertOverlay from '../components/common/FireAlertOverlay';
import ExecutionTargetLabel from '../components/common/ExecutionTargetLabel';
import AlertSoundSettingsButton from '../components/common/AlertSoundSettingsButton';
import MissionContextPanel from '../components/MissionContextPanel';
import MetCorrectionPanel from '../components/MetCorrection/MetCorrectionPanel';
import MetSidebar from '../components/MetCorrection/MetSidebar';
import { MetMessageIndexPanel, MetRecordListPanel } from '../components/MetCorrection/MetRecordBrowser';
import RegistrationCorrectionDetail from '../components/CorrectionDetail/RegistrationCorrectionDetail';
import MetCorrectionDetail from '../components/CorrectionDetail/MetCorrectionDetail';
import RegistrationTransferModal from '../components/CorrectionTransfer/RegistrationTransferModal';
import {
  WARNING_ORDERS,
  expressRange10m,
  extractChargeValue,
  formatChargeCanonicalLabel,
  formatFiringUnitName,
  formatFuzeLabel,
  formatProjectileLabel,
  formatScenarioGridCoord,
  formatWarningOrderAbbr,
  getUnitToFireGunCount,
  missionDisplayName,
  normalizeScenarioGridInput,
  pol,
  PROJECTILES,
  rec,
} from '../utils/military';
import { formatDtgStamp } from '../utils/dtg';
import {
  firingUnitsForStationScope,
  hubFiringUnitScope,
  includesFiringUnit,
  missionFiringUnitScope,
} from '../utils/fdcFiringUnitScope';
import {
  ADJUST_FIRE_METHOD_M17,
  ADJUST_FIRE_METHOD_TPQ36,
  resolveAdjustFireMethodForMission,
} from '../utils/adjustFireMethod';
import OperationLayout from '../layouts/OperationLayout';
import AppHeader from '../components/layout/AppHeader';
import StatusBar from '../components/layout/StatusBar';
import HubSurface from '../components/dashboard/HubSurface';
import M17AdjustFireRecordModal from '../components/M17/M17AdjustFireRecordModal';
import TPQ36AdjustFireRecordModal from '../components/TPQ36/TPQ36AdjustFireRecordModal';
import SharedRecordEvidenceModalContent, {
  buildManualObservationEvidenceData,
} from '../components/AdjustFire/RecordEvidence';
import SafetyPanel from '../components/Safety/SafetyPanel';
import { resolveSafetyPointAol } from '../components/Safety/safetyMath';
import { AlertTriangle, Eye, EyeOff, Link2, Trash2 } from 'lucide-react';
import { matchesAnyFireContext } from '../utils/fireAlert';
import {
  hasMissionRoundContext,
  normalizeMissionRoundContext,
  scopeMissionRounds,
  withScopedMissionRounds,
} from '../utils/missionRoundContext';
import { endOfMissionActionKey } from '../utils/endOfMission';
import { normalizeDisplayModeForRole } from '../utils/roleCapabilities';
const TABS = [
  { id: 'chart',       label: 'Chart',       icon: '⊕', roles: ['ADMIN', 'FDO', 'COMPUTER', 'HCO'] },
  { id: 'cff',         label: 'Call For Fire', icon: '📡', roles: ['ADMIN', 'FDO', 'COMPUTER', 'HCO'] },
  { id: 'compute',     label: 'Mission Setup', icon: '🔢', roles: ['ADMIN', 'FDO', 'COMPUTER', 'HCO'] },
  { id: 'special-correction', label: 'Special Correction', icon: '✦', roles: ['ADMIN', 'FDO', 'COMPUTER', 'HCO'] },
  { id: 'registration', label: 'Registration', icon: '⌖', roles: ['ADMIN', 'FDO', 'COMPUTER', 'HCO'] },
  { id: 'met',         label: 'Met Correction', icon: '☁', roles: ['ADMIN', 'FDO', 'COMPUTER', 'HCO'] },
  { id: 'fireorder',   label: 'Fire Command & Order', icon: '⚡', roles: ['ADMIN', 'FDO', 'COMPUTER'] },
  { id: 'sheet',       label: 'Firing Sheet',icon: '📋', roles: ['ADMIN', 'FDO', 'COMPUTER', 'HCO'] },
  { id: 'unit-detail', label: 'Unit Detail', icon: '🗂', roles: ['ADMIN', 'FDO', 'COMPUTER', 'HCO'] },
  { id: 'entity',      label: 'Entity',      icon: null, roles: ['ADMIN', 'FDO', 'COMPUTER'] },
  { id: 'firing-table', label: 'Firing Table', icon: '📚', roles: ['ADMIN', 'FDO', 'COMPUTER', 'HCO'] },
  { id: 'log',          label: 'Log',          icon: '≡',  roles: ['ADMIN', 'FDO', 'COMPUTER', 'HCO'] },
  { id: 'safety',       label: 'Safety',       icon: '⚠',  roles: ['ADMIN', 'FDO', 'COMPUTER', 'HCO'] },
];

const ROLE_COLOR  = { ADMIN: 'text-fdc-yellow-text', FDO: 'text-blue-400', COMPUTER: 'text-fdc-lime', HCO: 'text-purple-400', GUN: 'text-fdc-yellow-text', OBSERVER: 'text-cyan-300' };
const ROLE_BG     = { ADMIN: 'bg-fdc-yellow-accent border-fdc-yellow-border', FDO: 'bg-blue-900/20 border-blue-700/40', COMPUTER: 'bg-fdc-olive/20 border-fdc-olive/50', HCO: 'bg-purple-900/20 border-purple-700/40', GUN: 'bg-fdc-yellow-accent border-fdc-yellow-border', OBSERVER: 'bg-cyan-900/20 border-cyan-700/40' };
function recordContextDisplay(context = {}) {
  const unit = context?.firingUnitLabel || context?.firingUnitId || '—';
  const point = context?.firingPointLabel || context?.firingPointId || '—';
  return `${unit} · ${point}`;
}
const OBSERVED_RANGE_OPTIONS = [
  { value: 'หน้า', label: 'หน้า' },
  { value: 'หลัง', label: 'หลัง' },
  { value: 'ระยะ', label: 'ระยะ' },
  { value: 'เป้าหมาย', label: 'เป้าหมาย' },
];
const RECORD_EVIDENCE_FIRE_TYPE = 'บันทึกหลักฐานกะกำหนด';
const RECORD_EVIDENCE_DENOMINATOR = 4;
const MET_WORKSHEET_MODES = ['concurrent', 'metVE', 'subsequent'];
function isMetWorksheetMode(mode) {
  return MET_WORKSHEET_MODES.includes(mode);
}
function normalizeMetWorkspaceMode(mode) {
  return isMetWorksheetMode(mode) || mode === 'metMessage' ? mode : 'concurrent';
}
function metRecordCreatedMs(record) {
  const value = record?.savedAt || record?.metDtg || record?.createdAt || record?.id || '';
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}
function sortMetRecordsByCreated(records = []) {
  return [...records].sort((a, b) => {
    const diff = metRecordCreatedMs(a) - metRecordCreatedMs(b);
    if (diff !== 0) return diff;
    return String(a?.id || '').localeCompare(String(b?.id || ''));
  });
}
function sortMetRecordsByNewest(records = []) {
  return [...records].sort((a, b) => {
    const diff = metRecordCreatedMs(b) - metRecordCreatedMs(a);
    if (diff !== 0) return diff;
    return String(b?.id || '').localeCompare(String(a?.id || ''));
  });
}
function getMetRecordSequence(records = [], mode, recordId) {
  if (!mode || !recordId) return null;
  const ordered = sortMetRecordsByCreated(records.filter((item) => item.mode === mode));
  const index = ordered.findIndex((item) => item.id === recordId);
  return index >= 0 ? index + 1 : null;
}
const NO_DEFLECTION_CORRECTION = 'ไม่แก้';
const DEFLECTION_NO_CORRECTION_VALUE = '0';
const DEFLECTION_CORRECTION_MODE_OPTIONS = ['ซ้าย', 'ขวา', NO_DEFLECTION_CORRECTION];
const ADJUST_FIRE_RECORD_KIND_OBSERVATION = 'observation';
const ADJUST_FIRE_RECORD_KIND_CORRECTION = 'correction';
const ADJUST_FIRE_RECORD_KIND_COMBINED = 'combined';
const ADJUST_FIRE_BULK_SAVE_ID = '__adjust_fire_bulk_save__';
const M17_END_OF_MISSION_SAVE_ID = '__m17_end_of_mission_save__';
const TPQ36_END_OF_MISSION_SAVE_ID = '__tpq36_end_of_mission_save__';
const DEFLECTION_CORRECTION_ROUND_STEP = 10;
const RECORD_EVIDENCE_TIME_CONDITIONS = [
  { key: 'air4', label: 'แตกอากาศ 4 นัด', air: 4, impact: 0, mode: 'formula' },
  { key: 'air3-impact1', label: 'แตกอากาศ 3 นัด กระทบแตก 1 นัด', air: 3, impact: 1, mode: 'none' },
  { key: 'air2-impact2', label: 'แตกอากาศ 2 นัด กระทบแตก 2 นัด', air: 2, impact: 2, mode: 'fixed-up', correctionValue: 10 },
  { key: 'air1-impact3', label: 'แตกอากาศ 1 นัด กระทบแตก 3 นัด', air: 1, impact: 3, mode: 'fixed-up', correctionValue: 20 },
];
const ADJUST_FIRE_TYPE_OPTIONS = [
  { value: 'ปรับการยิง', label: 'ปรับการยิง' },
  { value: 'ยิงหาผล', label: 'ยิงหาผล' },
  { value: 'ยิงซ้ำ', label: 'ยิงซ้ำ' },
  { value: 'จบภารกิจ', label: 'จบภารกิจ' },
  { value: RECORD_EVIDENCE_FIRE_TYPE, label: RECORD_EVIDENCE_FIRE_TYPE },
];
const CROSSHAIR_MIL_LIMIT = 40;
const CROSSHAIR_MINOR_STEP = 5;
const CROSSHAIR_MAJOR_STEP = 10;
const DEFAULT_CFF_WARNING_ORDER = WARNING_ORDERS[0] || 'ADJUST FIRE';
const CFF_WARNING_META = {
  'ADJUST FIRE': { abbr: 'AF', label: 'ปรับการยิง', tone: 'adjust' },
  'FIRE FOR EFFECT': { abbr: 'FFE', label: 'ยิงหาผล', tone: 'effect' },
  SUPPRESSION: { abbr: 'SUP', label: 'ยิงข่ม', tone: 'suppress' },
  'IMMEDIATE SUPPRESSION': { abbr: 'IS', label: 'ยิงข่มฉับพลัน', tone: 'immediate' },
  'IMMEDIATE SMOKE': { abbr: 'ISMK', label: 'ควันฉับพลัน', tone: 'smoke' },
  'FINAL PROTECTIVE FIRES': { abbr: 'FPF', label: 'ฉากป้องกัน', tone: 'protective' },
};

function getCffWarningMeta(warningOrder) {
  return CFF_WARNING_META[warningOrder] || {
    abbr: String(warningOrder || 'CFF').split(/\s+/).map((part) => part[0]).join('').slice(0, 4).toUpperCase() || 'CFF',
    label: warningOrder || 'CALL FOR FIRE',
    tone: 'default',
  };
}

function isSuppressionCffWarningOrder(warningOrder) {
  const normalized = String(warningOrder || '').trim().toUpperCase();
  return normalized === 'SUPPRESSION' || normalized === 'IMMEDIATE SUPPRESSION';
}

function isShortSuppressionCffWarningOrder(warningOrder) {
  return String(warningOrder || '').trim().toUpperCase() === 'SUPPRESSION';
}

function isImmediateSuppressionCffWarningOrder(warningOrder) {
  return String(warningOrder || '').trim().toUpperCase() === 'IMMEDIATE SUPPRESSION';
}

function getSourceConcurrentRecordId(record) {
  return record?.mode === 'subsequent'
    ? record?.computeMeta?.sourceConcurrentRecord?.id || ''
    : '';
}

function resolveSourceConcurrentRecord(record, records = []) {
  const id = getSourceConcurrentRecordId(record);
  if (!id) return null;
  return (records || []).find((item) => item.id === id) || null;
}

function MetToTargetDetailHeaderTabs({ activeTab = 'subsequent', hasConcurrent = false, onChange }) {
  const selectedTab = activeTab === 'concurrent' ? 'concurrent' : 'subsequent';

  return (
    <div className="met-target-detail-header-tabs" role="tablist" aria-label="Met To Target detail tabs">
      <button
        type="button"
        role="tab"
        aria-selected={selectedTab === 'concurrent'}
        disabled={!hasConcurrent}
        onClick={() => hasConcurrent && onChange?.('concurrent')}
        className={`met-target-detail-tab is-conc ${selectedTab === 'concurrent' ? 'is-active' : ''}`}
        title={hasConcurrent ? 'CONC MET' : 'CONC MET source not found'}
      >
        CONC MET
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={selectedTab === 'subsequent'}
        onClick={() => onChange?.('subsequent')}
        className={`met-target-detail-tab is-subs ${selectedTab === 'subsequent' ? 'is-active' : ''}`}
        title="SUBS MET"
      >
        SUBS MET
      </button>
    </div>
  );
}

function ThemeToggle({ theme, toggle }) {
  return (
    <button
      onClick={toggle}
      title={theme === 'night' ? 'เปลี่ยนเป็น Day Mode' : 'เปลี่ยนเป็น Night Mode'}
      className="flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-gray-600 hover:border-fdc-olive/60 transition-colors text-xs font-bold tracking-wide text-gray-400 hover:text-fdc-lime"
    >
      {theme === 'night' ? '☀ DAY' : '◑ NIGHT'}
    </button>
  );
}

function ObservationCrosshairPanel({
  plotPoints = [],
  explosionPoints = [],
  onAddExplosionPoint,
  onRemoveNearestExplosionPoint,
  savingExplosionPlots = false,
}) {
  const [cursorMil, setCursorMil] = useState(null);
  const lateralLimit = useMemo(() => {
    const maxObserved = [...plotPoints, ...explosionPoints].reduce((max, point) => (
      Math.max(max, Math.abs(Number(point.lateralMil) || 0))
    ), 0);
    return Math.max(
      CROSSHAIR_MIL_LIMIT,
      Math.ceil(maxObserved / CROSSHAIR_MAJOR_STEP) * CROSSHAIR_MAJOR_STEP,
    );
  }, [plotPoints, explosionPoints]);
  const horizontalTicks = useMemo(() => {
    const values = [];
    for (let value = -lateralLimit; value <= lateralLimit; value += CROSSHAIR_MINOR_STEP) {
      values.push(value);
    }
    return values;
  }, [lateralLimit]);
  const verticalTicks = useMemo(() => {
    const values = [];
    for (let value = -CROSSHAIR_MIL_LIMIT; value <= CROSSHAIR_MIL_LIMIT; value += CROSSHAIR_MINOR_STEP) {
      values.push(value);
    }
    return values;
  }, []);
  const plotMarkers = useMemo(() => plotPoints.map((point, index) => {
    const lateralMil = Number(point.lateralMil) || 0;
    const rangeVisual = Number(point.rangeVisual) || 0;
    const isCenterPoint = lateralMil === 0 && rangeVisual === 0;
    const stagger = isCenterPoint ? 0 : ((index % 5) - 2) * 0.72;
    const x = Math.max(4, Math.min(96, 50 + (lateralMil / lateralLimit) * 50 + stagger));
    const y = Math.max(4, Math.min(96, 50 - rangeVisual - stagger));
    return { ...point, x, y };
  }), [plotPoints, lateralLimit]);

  const explosionMarkers = useMemo(() => explosionPoints.map((point, index) => {
    const lateralMil = Number(point.lateralMil) || 0;
    const rangeMil = Number(point.rangeMil) || 0;
    const isCenterPoint = lateralMil === 0 && rangeMil === 0;
    const stagger = isCenterPoint ? 0 : ((index % 4) - 1.5) * 0.58;
    const x = Math.max(4, Math.min(96, 50 + (lateralMil / lateralLimit) * 50 + stagger));
    const y = Math.max(4, Math.min(96, 50 - (rangeMil / CROSSHAIR_MIL_LIMIT) * 50 - stagger));
    return {
      ...point,
      x,
      y,
      label: `X${index + 1}`,
      title: formatExplosionPlotTitle(point, index),
    };
  }), [explosionPoints, lateralLimit]);

  const getPointerMil = useCallback((event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const xRatio = ((event.clientX - rect.left) / rect.width) - 0.5;
    const yRatio = 0.5 - ((event.clientY - rect.top) / rect.height);
    const lateral = Math.round(xRatio * lateralLimit * 2);
    const range = Math.round(yRatio * CROSSHAIR_MIL_LIMIT * 2);
    return {
      lateralMil: Math.max(-lateralLimit, Math.min(lateralLimit, lateral)),
      rangeMil: Math.max(-CROSSHAIR_MIL_LIMIT, Math.min(CROSSHAIR_MIL_LIMIT, range)),
    };
  }, [lateralLimit]);

  const updateCursor = (event) => {
    const point = getPointerMil(event);
    setCursorMil({
      lateral: point.lateralMil,
      range: point.rangeMil,
    });
  };

  const handleStageClick = (event) => {
    if (event.button !== 0 || savingExplosionPlots || !onAddExplosionPoint) return;
    onAddExplosionPoint(getPointerMil(event));
  };

  const handleStageContextMenu = (event) => {
    event.preventDefault();
    if (savingExplosionPlots || !onRemoveNearestExplosionPoint) return;
    onRemoveNearestExplosionPoint(getPointerMil(event));
  };

  const rangeValue = cursorMil == null
    ? 'วาง Cursor บนกริด'
    : cursorMil.range === 0
      ? 'เป้าหมาย'
      : `${cursorMil.range > 0 ? 'หลัง' : 'หน้า'} ${Math.abs(cursorMil.range)} mil`;
  const lateralValue = cursorMil == null
    ? 'ทางทิศ: —'
    : cursorMil.lateral === 0
      ? 'ตรงแนว'
      : `${cursorMil.lateral < 0 ? 'ซ้าย' : 'ขวา'} ${Math.abs(cursorMil.lateral)} mil`;

  return (
    <aside className="adjust-crosshair-panel">
      <div className="adjust-crosshair-viewport">
        <div
          className="adjust-crosshair-stage"
          onPointerMove={updateCursor}
          onPointerLeave={() => setCursorMil(null)}
          onClick={handleStageClick}
          onContextMenu={handleStageContextMenu}
        >
          <svg className="adjust-crosshair-svg" viewBox="0 0 100 100" role="img" aria-label="Observation cross hair mil scale">
            <rect x="0" y="0" width="100" height="100" rx="2" />
            {verticalTicks.map((tick) => {
              const isMajor = tick % CROSSHAIR_MAJOR_STEP === 0;
              const axis = tick === 0;
              const yPos = 50 - (tick / CROSSHAIR_MIL_LIMIT) * 50;
              return (
                <line
                  key={`range-tick-${tick}`}
                  className={axis ? 'axis' : isMajor ? 'major' : 'minor'}
                  x1={axis ? 0 : 50 - (isMajor ? 5 : 3)}
                  x2={axis ? 100 : 50 + (isMajor ? 5 : 3)}
                  y1={yPos}
                  y2={yPos}
                />
              );
            })}
            {horizontalTicks.map((tick) => {
              const pos = 50 + (tick / lateralLimit) * 50;
              const isMajor = tick % CROSSHAIR_MAJOR_STEP === 0;
              const axis = tick === 0;
              return (
                <g key={`deflection-tick-${tick}`}>
                  <line
                    className={axis ? 'axis' : isMajor ? 'major' : 'minor'}
                    x1={pos}
                    x2={pos}
                    y1={axis ? 0 : 50 - (isMajor ? 5 : 3)}
                    y2={axis ? 100 : 50 + (isMajor ? 5 : 3)}
                  />
                  {tick !== 0 && (
                    <text x={pos} y="47">
                      {Math.abs(tick)}
                    </text>
                  )}
                </g>
              );
            })}
            {plotMarkers.length > 0 && (
              <g className="round-plots">
                {plotMarkers.map((point) => (
                  <g
                    key={point.key}
                    className={`round-plot ${point.kind === 'draft' ? 'round-plot-draft' : 'round-plot-saved'}`}
                    transform={`translate(${point.x} ${point.y})`}
                  >
                    <title>{point.title}</title>
                    <circle r="2.75" />
                    <text x="0" y="0.22">{point.label}</text>
                  </g>
                ))}
              </g>
            )}
            {explosionMarkers.length > 0 && (
              <g className="explosion-plots">
                {explosionMarkers.map((point) => (
                  <g
                    key={point.id}
                    className="explosion-plot"
                    transform={`translate(${point.x} ${point.y})`}
                  >
                    <title>{point.title}</title>
                    <path d="M0 -3.2 L0 3.2 M-3.2 0 L3.2 0 M-2.25 -2.25 L2.25 2.25 M-2.25 2.25 L2.25 -2.25" />
                    <circle r="1.35" />
                    <text x="0" y="-5">{point.label}</text>
                  </g>
                ))}
              </g>
            )}
            {cursorMil && (
              <g className="cursor">
                <line x1={50 + (cursorMil.lateral / lateralLimit) * 50} x2={50 + (cursorMil.lateral / lateralLimit) * 50} y1="0" y2="100" />
                <line x1="0" x2="100" y1={50 - (cursorMil.range / CROSSHAIR_MIL_LIMIT) * 50} y2={50 - (cursorMil.range / CROSSHAIR_MIL_LIMIT) * 50} />
                <circle cx={50 + (cursorMil.lateral / lateralLimit) * 50} cy={50 - (cursorMil.range / CROSSHAIR_MIL_LIMIT) * 50} r="1.8" />
              </g>
            )}
          </svg>
        </div>
      </div>
      <div className="adjust-crosshair-readout">
        <div className="adjust-crosshair-readout-cell adjust-fire-pair-range">
          <span>ทางระยะ</span>
          <strong>{rangeValue}</strong>
        </div>
        <div className="adjust-crosshair-readout-cell adjust-fire-pair-deflection">
          <span>ทางทิศ</span>
          <strong>{lateralValue}</strong>
        </div>
      </div>
      <div className={`adjust-crosshair-hint ${savingExplosionPlots ? 'saving' : ''}`}>
        {savingExplosionPlots ? 'กำลังบันทึกจุดระเบิด' : 'คลิกซ้ายเพิ่มจุดระเบิด / คลิกขวาลบจุดใกล้สุด'}
      </div>
    </aside>
  );
}

function ReadOnlyField({ label, value, mono = false }) {
  return (
    <div className="min-w-0">
      <div className="text-xs font-bold tracking-wide text-gray-500 uppercase">{label}</div>
      <div className={`flex min-h-[38px] items-center pt-1 text-xs text-fdc-yellow-text ${mono ? 'font-numeric' : ''}`}>
        {value === '' || value == null ? '—' : value}
      </div>
    </div>
  );
}

function EditableSummaryField({ label, value, onChange, editable = false, mono = false }) {
  return (
    <div className="min-w-0">
      <div className="text-xs font-bold tracking-wide text-gray-500 uppercase">{label}</div>
      <div className={`adjust-fire-summary-editable ${mono ? 'font-numeric' : ''}`}>
        {editable ? (
          <input
            value={value ?? ''}
            onChange={(event) => onChange(event.target.value)}
            inputMode="decimal"
            aria-label={label}
          />
        ) : (
          value === '' || value == null ? '—' : value
        )}
      </div>
    </div>
  );
}

function CompactReadOnlyField({ label, value }) {
  return (
    <div className="cff-detail-field-cell min-w-0 px-1 py-1.5">
      <div
        className="cff-detail-label truncate text-value font-bold uppercase tracking-widest text-fdc-muted"
        style={{ fontFamily: 'var(--font-family-heading)' }}
      >
        {label}
      </div>
      <div className="mt-0.5 truncate font-numeric text-xs text-fdc-yellow-text">
        {value === '' || value == null ? '—' : value}
      </div>
    </div>
  );
}

function CompactEditField({ label, value, onChange, type = 'text', grid = false }) {
  const isNumeric = type === 'number';
  return (
    <div className="cff-detail-field-cell min-w-0 px-1 py-1.5">
      <div
        className="cff-detail-label truncate text-value font-bold uppercase tracking-widest text-fdc-muted"
        style={{ fontFamily: 'var(--font-family-heading)' }}
      >
        {label}
      </div>
      {grid ? (
        <GridCoordinateInput
          className="mt-0.5 h-7 w-full min-w-0 border border-lime-300/50 bg-lime-300/5 px-1 font-numeric text-xs text-fdc-yellow-text shadow-[0_0_10px_rgba(190,242,100,0.14)] outline-none transition-colors focus:border-lime-200/80 focus:bg-lime-300/10 focus:shadow-[0_0_14px_rgba(190,242,100,0.22)]"
          value={value}
          onValueChange={onChange}
        />
      ) : (
        <input
          className="mt-0.5 h-7 w-full min-w-0 border border-lime-300/50 bg-lime-300/5 px-1 font-numeric text-xs text-fdc-yellow-text shadow-[0_0_10px_rgba(190,242,100,0.14)] outline-none transition-colors focus:border-lime-200/80 focus:bg-lime-300/10 focus:shadow-[0_0_14px_rgba(190,242,100,0.22)]"
          type={isNumeric ? 'text' : type}
          inputMode={isNumeric ? 'numeric' : undefined}
          value={value ?? ''}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </div>
  );
}

function CompactEditSelect({ label, value, onChange, options }) {
  return (
    <div className="cff-detail-field-cell min-w-0 px-1 py-1.5">
      <div
        className="cff-detail-label truncate text-value font-bold uppercase tracking-widest text-fdc-muted"
        style={{ fontFamily: 'var(--font-family-heading)' }}
      >
        {label}
      </div>
      <select
        className="mt-0.5 h-7 w-full min-w-0 border border-lime-300/50 bg-lime-300/5 px-1 font-numeric text-xs text-fdc-yellow-text shadow-[0_0_10px_rgba(190,242,100,0.14)] outline-none transition-colors focus:border-lime-200/80 focus:bg-lime-300/10 focus:shadow-[0_0_14px_rgba(190,242,100,0.22)]"
        value={value ?? ''}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
    </div>
  );
}

function CompactEditCombo({ label, selectValue, onSelectChange, options, inputValue, onInputChange, inputType = 'number' }) {
  return (
    <div className="cff-detail-field-cell min-w-0 px-1 py-1.5">
      <div
        className="cff-detail-label truncate text-value font-bold uppercase tracking-widest text-fdc-muted"
        style={{ fontFamily: 'var(--font-family-heading)' }}
      >
        {label}
      </div>
      <div className="mt-0.5 flex h-7 min-w-0 border border-lime-300/50 bg-lime-300/5 shadow-[0_0_10px_rgba(190,242,100,0.14)] transition-colors focus-within:border-lime-200/80 focus-within:bg-lime-300/10 focus-within:shadow-[0_0_14px_rgba(190,242,100,0.22)]">
        <select
          className="min-w-0 shrink-0 basis-[42%] bg-transparent px-1 font-numeric text-xs text-fdc-yellow-text outline-none focus:border-fdc-olive"
          value={selectValue ?? ''}
          onChange={(event) => onSelectChange(event.target.value)}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
        <input
          className="min-w-0 flex-1 bg-transparent px-1 font-numeric text-xs text-fdc-yellow-text outline-none"
          type={inputType === 'number' ? 'text' : inputType}
          inputMode={inputType === 'number' ? 'numeric' : undefined}
          value={inputValue ?? ''}
          onChange={(event) => onInputChange(event.target.value)}
        />
      </div>
    </div>
  );
}

function CompactEditToggle({ label, checked, onChange }) {
  return (
    <div className="cff-detail-field-cell min-w-0 px-1 py-1.5">
      <div
        className="cff-detail-label truncate text-value font-bold uppercase tracking-widest text-fdc-muted"
        style={{ fontFamily: 'var(--font-family-heading)' }}
      >
        {label}
      </div>
      <button
        type="button"
        className={`mt-0.5 h-7 w-full border px-1 font-numeric text-xs shadow-[0_0_10px_rgba(190,242,100,0.14)] transition-colors ${checked ? 'border-red-400/70 bg-red-400/10 text-red-300' : 'border-lime-300/50 bg-lime-300/5 text-fdc-muted hover:text-fdc-yellow-text'}`}
        onClick={() => onChange(!checked)}
      >
        {checked ? 'YES' : 'NO'}
      </button>
    </div>
  );
}

function IssuedComputationFocus({ snapshot, locked = false }) {
  const controls = snapshot?.controls || {};
  const values = snapshot?.values || {};
  const correction = snapshot?.correction || null;
  const entryUsesCht = Boolean(values.recordOfFireUsesChartRangeOnly);
  const entryRange = entryUsesCht ? values.expressedChartRange : values.expressedAdjustedRange;
  const correctionItems = correction?.type === 'registration' ? [
    ['RK', correction.rk],
    ['TK', correction.tk],
    ['DK', correction.dk],
  ] : correction?.type === 'met' ? [
    ['TOT RG', correction.totRangeCorr],
    ['TOT DF', correction.totDfCorr],
    ['TOT FZ', correction.totFuzeCorr],
  ] : [];
  const items = [
    ['Firing Unit', controls.selectedFiringUnitId],
    ['CHG', formatChargeCanonicalLabel(controls.charge, controls.charge)],
    ['Angle', controls.curve === '1' ? 'มุมยิงใหญ่' : 'มุมยิงเล็ก'],
    ['Shell', formatProjectileLabel(controls.shell, { field: 'thai', includeEnglish: true })],
    ['Fuze', formatFuzeLabel(controls.fuze)],
    ['CHT RANGE', values.expressedChartRange == null ? null : `${values.expressedChartRange} m`],
    [entryUsesCht ? 'ENTRY RG: CHT' : 'ENTRY RG: ADJ', entryRange == null ? null : `${entryRange} m`],
    ['TI', values.adjustedFuzeSetting],
    ['CHT DF', values.chartDeflection],
    ['DEFL ที่ใช้ยิง', values.deflectionToFire],
    ['QE', values.qe],
  ];

  return (
    <div className="mx-auto max-w-5xl border border-fdc-border bg-black/20 p-4">
      <div className="mb-3 flex items-center justify-between border-b border-fdc-grid/60 pb-2">
        <div className="text-detail font-bold uppercase tracking-widest text-fdc-lime">
          {locked ? 'Issued Computation Snapshot' : 'Current Computation Preview'}
        </div>
        <div className="font-numeric text-label text-fdc-muted">
          {snapshot?.capturedAt ? <DtgText value={snapshot.capturedAt} /> : (locked ? 'LOCKED' : 'LIVE')}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {items.map(([label, value]) => (
          <div key={label} className="min-h-[58px] border border-fdc-grid/70 bg-black/20 px-2.5 py-2">
            <div className="text-label font-bold uppercase tracking-wider text-fdc-muted">{label}</div>
            <div className="mt-1 truncate font-numeric text-sm font-bold text-fdc-yellow-text">{value == null || value === '' ? '—' : value}</div>
          </div>
        ))}
      </div>
      {(correction || snapshot?.correctionLabel) && (
        <div className="mt-3 border border-fdc-grid/50 bg-black/20 p-3">
          <div className="mb-2 text-label font-bold uppercase tracking-widest text-fdc-muted">
            Correction Used — {correction?.type === 'registration' ? 'REGISTRATION' : correction?.type === 'met' ? 'MET + VE' : 'CORRECTION'}
          </div>
          <div className="mb-1 font-numeric text-detail text-fdc-yellow-text">{snapshot?.correctionLabel || '—'}</div>
          {correctionItems.length > 0 && (
            <div className="mt-2 grid grid-cols-3 gap-2">
              {correctionItems.map(([label, value]) => (
                <div key={label} className="border border-fdc-grid/50 bg-black/20 px-2 py-1.5">
                  <div className="text-label font-bold uppercase tracking-wider text-fdc-muted">{label}</div>
                  <div className="mt-0.5 font-numeric text-sm font-bold text-fdc-lime">{value == null || value === '' ? '—' : value}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      {locked && (
        <div className="mt-3 border border-fdc-yellow-border bg-fdc-yellow-accent px-3 py-2 text-detail font-bold uppercase tracking-wider text-fdc-on-yellow">
          Primary computation locked after initial fire order. ลบคำสั่งยิงก่อนหากต้องการคำนวณและออกคำสั่งใหม่
        </div>
      )}
    </div>
  );
}

function roundHalfToEven(value, step = 1) {
  if (!Number.isFinite(Number(value))) return null;
  const scaled = Number(value) / step;
  const floor = Math.floor(scaled);
  const frac = scaled - floor;
  const EPSILON = 1e-10;

  if (Math.abs(frac - 0.5) < EPSILON) {
    return (floor % 2 === 0 ? floor : floor + 1) * step;
  }
  return Math.round(scaled) * step;
}

function formatRoundedGridCoord(value) {
  const rounded = roundHalfToEven(value, 1);
  if (rounded == null) return '';
  return String(rounded).padStart(4, '0');
}

function CffDetailPanel({
  mission,
  scenario,
  observer,
  firingUnit,
  angleTData,
  onStartAdjustment,
  editing,
  saving,
  editForm,
  setEditForm,
  onEdit,
  onCancel,
  onSave,
  editAngleTData,
  editTarget,
}) {
  const cff = mission?.cff || {};
  const gridPolar = observer?.easting != null && observer?.northing != null
    ? pol(observer.easting, observer.northing, cff.targetEasting, cff.targetNorthing)
    : null;
  const updateEdit = (field) => (value) => setEditForm((prev) => ({ ...prev, [field]: value }));
  const stationOptions = [{ value: '', label: '—' }, ...(scenario?.fireStations || []).map((item) => ({ value: item.id, label: `${item.callSign}${item.unitName ? ` / ${item.unitName}` : ''}` }))];
  const observerOptions = [{ value: '', label: '—' }, ...(scenario?.observers || []).map((item) => ({ value: item.id, label: `${item.callSign}${item.name ? ` / ${item.name}` : ''}` }))];
  const firingUnitOptions = [{ value: '', label: '—' }, ...(scenario?.firingUnits || []).map((item) => ({ value: item.id, label: formatFiringUnitName(item, item.id) }))];
  const currentAngleT = editing ? editAngleTData : angleTData;
  const currentTarget = editing
    ? {
        easting: editTarget?.easting,
        northing: editTarget?.northing,
        altitude: editTarget?.altitude,
      }
    : {
        easting: cff.targetEasting,
        northing: cff.targetNorthing,
        altitude: cff.targetAltitude,
      };

  return (
    <div
      className="cff-detail-surface flex-shrink-0 w-60 border-l border-fdc-border bg-fdc-dark no-print flex flex-col overflow-hidden"
      style={{ boxShadow: '-2px 0 8px rgba(0,0,0,0.3)' }}
    >
      <div className="cff-detail-surface-header flex shrink-0 items-center justify-between border-b border-fdc-border px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-value font-bold uppercase tracking-widest text-fdc-yellow-text" style={{ fontFamily: 'var(--font-family-heading)' }}>
            Call For Fire
          </span>
        </div>
        {mission && (
          <span className="font-numeric text-sm font-bold text-fdc-yellow-text">{missionDisplayName(mission)}</span>
        )}
      </div>

      {!mission ? (
        <div className="flex flex-1 items-center justify-center px-4 text-center text-sm text-fdc-muted/60">
          เลือก CFF จาก sidebar เพื่อแสดงรายละเอียด
        </div>
      ) : (
        <div className="cff-detail-surface-body flex min-h-0 flex-1 flex-col overflow-y-auto text-sm">
          <div className="cff-detail-field-grid">
            <CompactReadOnlyField label="ปลายทาง" value={cff.destination?.callSign} />
            <CompactReadOnlyField label="ต้นทาง" value={cff.observer?.callSign} />
            <CompactReadOnlyField label="Warning" value={cff.warningOrder} />
            <CompactReadOnlyField label="หน่วยยิง" value={formatFiringUnitName(cff.firingUnit || firingUnit)} />
          </div>

          <div className="cff-detail-section">
            <div className="cff-detail-section-title text-value font-bold uppercase tracking-widest text-fdc-lime" style={{ fontFamily: 'var(--font-family-heading)' }}>
              Location
            </div>
            {editing ? (
              <div className="cff-detail-field-grid">
                <CompactReadOnlyField label="Method" value={editForm.locMethod === 'polar' ? 'Polar' : editForm.locMethod === 'shift' ? 'Shift' : 'Grid'} />
                {editForm.locMethod === 'grid' && (
                  <>
                    <CompactEditField label="Alt" value={editForm.targetAltitude} onChange={updateEdit('targetAltitude')} type="number" mono />
                    <CompactEditField label="Grid E" value={editForm.gridEasting} onChange={updateEdit('gridEasting')} grid />
                    <CompactEditField label="Grid N" value={editForm.gridNorthing} onChange={updateEdit('gridNorthing')} grid />
                  </>
                )}
                {editForm.locMethod === 'polar' && (
                  <>
                    <CompactEditField label="Direction" value={editForm.polarDir} onChange={updateEdit('polarDir')} type="number" mono />
                    <CompactEditField label="Range" value={editForm.polarDist} onChange={updateEdit('polarDist')} type="number" mono />
                    <CompactEditCombo
                      label="Vertical Shift"
                      selectValue={editForm.polarUD}
                      onSelectChange={updateEdit('polarUD')}
                      options={[{ value: 'U', label: 'UP' }, { value: 'D', label: 'DOWN' }]}
                      inputValue={editForm.polarUDVal}
                      onInputChange={updateEdit('polarUDVal')}
                      mono
                    />
                  </>
                )}
                {editForm.locMethod === 'shift' && (
                  <>
                    <CompactEditField label="KNPT" value={editForm.shiftKP} onChange={updateEdit('shiftKP')} />
                    <CompactEditField label="Observer Dir" value={editForm.shiftDir} onChange={updateEdit('shiftDir')} type="number" mono />
                    <CompactEditCombo
                      label="L/R"
                      selectValue={editForm.shiftLR}
                      onSelectChange={updateEdit('shiftLR')}
                      options={[{ value: 'L', label: 'L' }, { value: 'R', label: 'R' }]}
                      inputValue={editForm.shiftLRVal}
                      onInputChange={updateEdit('shiftLRVal')}
                      mono
                    />
                    <CompactEditCombo
                      label="Add/Drop"
                      selectValue={editForm.shiftPlusMinus}
                      onSelectChange={updateEdit('shiftPlusMinus')}
                      options={[{ value: '+', label: '+' }, { value: '-', label: '-' }]}
                      inputValue={editForm.shiftRangeVal}
                      onInputChange={updateEdit('shiftRangeVal')}
                      mono
                    />
                    <CompactEditCombo
                      label="Vertical Shift"
                      selectValue={editForm.shiftUD}
                      onSelectChange={updateEdit('shiftUD')}
                      options={[{ value: 'U', label: 'U' }, { value: 'D', label: 'D' }]}
                      inputValue={editForm.shiftUDVal}
                      onInputChange={updateEdit('shiftUDVal')}
                      mono
                    />
                  </>
                )}
              </div>
            ) : cff.locMethod === 'grid' ? (
              <div className="cff-detail-field-grid">
                <CompactReadOnlyField label="Method" value="Grid" />
                <CompactReadOnlyField label="Alt" value={cff.targetAltitude} mono />
                <CompactReadOnlyField label="E" value={cff.targetEasting} mono />
                <CompactReadOnlyField label="N" value={cff.targetNorthing} mono />
              </div>
            ) : cff.locMethod === 'polar' ? (
              <div className="cff-detail-field-grid">
                <CompactReadOnlyField label="Method" value="Polar" />
                <CompactReadOnlyField label="Direction" value={cff.polarDir} mono />
                <CompactReadOnlyField label="Range" value={expressRange10m(cff.polarDist)} mono />
                <CompactReadOnlyField label="Vertical Shift" value={cff.polarUDVal ? `${cff.polarUD || 'U'} ${cff.polarUDVal}` : ''} mono />
              </div>
            ) : cff.locMethod === 'shift' ? (
              <div className="cff-detail-field-grid">
                <CompactReadOnlyField label="Method" value="Shift" />
                <CompactReadOnlyField label="KNPT" value={cff.shiftKP} />
                <CompactReadOnlyField label="Observer Dir" value={cff.shiftObserverDir ?? cff.shiftDir} mono />
                <CompactReadOnlyField label="L/R" value={cff.shiftLRVal ? `${cff.shiftLR} ${cff.shiftLRVal}` : ''} mono />
                <CompactReadOnlyField label="Add/Drop" value={cff.shiftRangeVal ? `${cff.shiftPlusMinus} ${cff.shiftRangeVal}` : ''} mono />
                <CompactReadOnlyField label="Vertical Shift" value={cff.shiftUDVal ? `${cff.shiftUD || 'U'} ${cff.shiftUDVal}` : ''} mono />
              </div>
            ) : null}
          </div>

          <div className="cff-detail-section">
            <div className="cff-detail-section-title text-value font-bold uppercase tracking-widest text-fdc-lime" style={{ fontFamily: 'var(--font-family-heading)' }}>
              Target / Method
            </div>
            <div className="cff-detail-field-grid">
              <CompactReadOnlyField label="ลักษณะเป้า" value={cff.targetDescription} />
              <CompactReadOnlyField label="Size" value={cff.size} />
              <CompactReadOnlyField label="Projectile" value={formatProjectileLabel(cff.projectile, { field: 'thai', includeEnglish: true })} />
              <CompactReadOnlyField label="Fuze" value={formatFuzeLabel(cff.fuze)} />
              <CompactReadOnlyField label="Control" value={cff.methodOfControl} />
            </div>
            {cff.dangerClose && (
              <div className="cff-detail-wide-row is-danger px-2 py-2 text-sm font-bold text-red-300">
                DANGER CLOSE
              </div>
            )}
            {cff.remarks && (
              <div className="cff-detail-wide-row truncate px-2 py-2 text-xs text-fdc-muted" title={cff.remarks}>
                {cff.remarks}
              </div>
            )}
          </div>

          <div className="cff-detail-section">
            <div className="cff-detail-section-title text-value font-bold uppercase tracking-widest text-fdc-lime" style={{ fontFamily: 'var(--font-family-heading)' }}>
              Target
            </div>
            <div className="cff-detail-field-grid">
              <CompactReadOnlyField label="E" value={formatRoundedGridCoord(currentTarget.easting)} mono />
              <CompactReadOnlyField label="N" value={formatRoundedGridCoord(currentTarget.northing)} mono />
              <CompactReadOnlyField label="ความสูง" value={currentTarget.altitude} mono />
              <CompactReadOnlyField label="Angle T" value={currentAngleT.angleTMils} mono />
            </div>
          </div>
        </div>
      )}

      {mission && (
        <div className="cff-detail-surface-footer flex shrink-0 flex-col gap-1.5 border-t border-fdc-border bg-fdc-dark/95 p-3">
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              className="rounded border border-blue-400/70 bg-blue-950/35 py-1.5 text-detail font-bold uppercase tracking-widest text-blue-200 shadow-[0_0_12px_rgba(96,165,250,0.16)] transition-colors hover:border-blue-300 hover:bg-blue-900/55 hover:text-blue-100 disabled:cursor-not-allowed disabled:opacity-50"
              style={{ fontFamily: 'var(--font-family-heading)' }}
              onClick={editing ? onSave : onEdit}
              disabled={saving}
            >
              {editing ? (saving ? 'กำลังบันทึก...' : 'บันทึก') : 'แก้ไข'}
            </button>
            <button
              type="button"
              className={`py-1.5 text-detail uppercase tracking-widest ${editing ? 'btn-danger' : 'btn-secondary'}`}
              onClick={onCancel}
              style={{ fontFamily: 'var(--font-family-heading)' }}
            >
              ยกเลิก
            </button>
          </div>
          <button
            type="button"
            className="btn-primary py-2 text-detail uppercase tracking-widest"
            onClick={() => onStartAdjustment(mission)}
            style={{ fontFamily: 'var(--font-family-heading)' }}
          >
            บันทึกผลการยิง
          </button>
        </div>
      )}
    </div>
  );
}

function formatCffGrid(point, scenario) {
  if (!point || point.easting == null || point.northing == null || !scenario) return '';
  const altitude = point.altitude == null ? '' : ` / ${point.altitude}`;
  return `${formatScenarioGridCoord(point.easting, scenario.llhcEasting)} ${formatScenarioGridCoord(point.northing, scenario.llhcNorthing)}${altitude}`;
}

function computeShiftTargetFromKnownPoint(knownPoint, dirMils, lr, lateralM, plusMinus, rangeM, ud, vertM) {
  if (knownPoint?.easting == null || knownPoint?.northing == null) return {};
  if (!Number.isFinite(Number(dirMils))) return {};
  let current = { easting: Number(knownPoint.easting), northing: Number(knownPoint.northing) };

  if (Number(lateralM) > 0) {
    const lateralDir = Number(dirMils) + (lr === 'R' ? 1600 : -1600);
    current = rec(current.easting, current.northing, lateralDir, Number(lateralM)) || current;
  }

  if (Number(rangeM) > 0) {
    const signedRange = plusMinus === '+' ? Number(rangeM) : -Number(rangeM);
    current = rec(current.easting, current.northing, dirMils, signedRange) || current;
  }

  const vertShift = ud === 'U' ? Number(vertM || 0) : -Number(vertM || 0);
  return {
    easting: Number(current.easting.toFixed(4)),
    northing: Number(current.northing.toFixed(4)),
    altitude: Number(knownPoint.altitude || 0) + vertShift,
  };
}

function CircleReadOnlyField({ label, value }) {
  return (
    <div className="min-w-0">
      <div className="text-xs font-bold tracking-wide text-gray-500 uppercase">{label}</div>
      <div className="pt-1">
        <div className="flex h-8 w-8 items-center justify-center rounded-full border border-fdc-olive bg-gray-900 text-xs font-bold text-fdc-yellow-text">
          {value === '' || value == null ? '—' : value}
        </div>
      </div>
    </div>
  );
}

function RegistrationChip({ children, tone = 'default' }) {
  const toneClass = tone === 'accent'
    ? 'border-fdc-olive/40 bg-fdc-olive/10 text-fdc-yellow-text'
    : tone === 'danger'
      ? 'border-red-700/40 bg-red-950/30 text-red-200'
      : 'border-gray-700 bg-gray-900/80 text-gray-300';
  return (
    <div className={`rounded-md border px-3 py-2 text-value font-bold tracking-wide ${toneClass}`}>
      {children}
    </div>
  );
}

function InlineRegistrationField({ label, value, onChange, mono = false, as = 'input', options = [] }) {
  return (
    <div className="flex min-w-0 items-center justify-center gap-2">
      <span className="shrink-0 text-xs font-bold uppercase tracking-widest text-gray-500">{label}</span>
      {as === 'select' ? (
        <select
          className={`h-8 min-w-0 rounded border border-gray-700 bg-gray-900 px-2 text-center text-xs text-fdc-yellow-text ${mono ? 'font-numeric' : ''}`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
      ) : (
        <input
          className={`h-8 min-w-0 rounded border border-gray-700 bg-gray-900 px-2 text-center text-xs text-fdc-yellow-text ${mono ? 'font-numeric' : ''}`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </div>
  );
}

function SelectField({ label, value, onChange, options = [], mono = false }) {
  return (
    <div className="min-w-0">
      <div className="text-xs font-bold tracking-wide text-gray-500 uppercase">{label}</div>
      <div className="pt-1">
        <select
          className={`h-8 w-full rounded border border-gray-700 bg-gray-900 px-2 text-xs text-fdc-yellow-text ${mono ? 'font-numeric' : ''}`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
      </div>
    </div>
  );
}

function EditableLabelCell({ value, onChange, circle = false, mono = false, editable = true, ariaLabel }) {
  if (!editable) {
    return (
      <div className={`flex h-8 w-full max-w-[42px] items-center justify-center rounded px-1 text-center align-middle text-xs leading-8 text-fdc-yellow-text ${circle ? 'mx-auto w-8 max-w-[32px] rounded-full border border-fdc-olive px-0 font-bold' : ''} ${mono ? 'font-numeric' : ''}`}>
        {value === '' || value == null ? '—' : value}
      </div>
    );
  }
  return (
    <div
      contentEditable
      suppressContentEditableWarning
      role="textbox"
      aria-label={ariaLabel}
      className={`flex h-8 w-full max-w-[42px] items-center justify-center rounded px-1 text-center align-middle text-xs leading-8 text-fdc-yellow-text outline-none transition-colors hover:bg-white/5 focus:bg-white/5 focus:ring-1 focus:ring-fdc-olive/50 ${circle ? 'mx-auto w-8 max-w-[32px] rounded-full border border-fdc-olive px-0 font-bold' : ''} ${mono ? 'font-numeric' : ''}`}
      onBlur={(e) => onChange(e.currentTarget.textContent || '')}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
    >
      {value === '' || value == null ? '' : value}
    </div>
  );
}

function RoundStepperCell({ value, onStep, disabled = false }) {
  const displayValue = normalizeShotCount(value);
  return (
    <button
      type="button"
      className="mx-auto flex h-9 w-9 items-center justify-center rounded-full border border-fdc-olive bg-fdc-black/40 px-0 text-center font-numeric text-sm font-bold text-fdc-yellow-text transition-colors hover:border-fdc-yellow-border hover:bg-fdc-olive/20 disabled:cursor-not-allowed disabled:opacity-50"
      onClick={() => onStep(1)}
      onContextMenu={(event) => {
        event.preventDefault();
        onStep(-1);
      }}
      disabled={disabled}
      title="คลิกซ้ายเพิ่ม / คลิกขวาลด"
    >
      {displayValue === 0 ? '' : displayValue}
    </button>
  );
}

function CycleLabelCell({ value, onChange, options = [], mono = false, editable = true, className = '', ariaLabel }) {
  const currentIndex = Math.max(0, options.findIndex((option) => option.value === value));
  const current = options[currentIndex] || options[0];
  if (!editable) {
    return (
      <div className={`adjust-toggle-equal flex h-8 w-full items-center justify-center rounded px-2 text-center text-xs text-fdc-yellow-text ${mono ? 'font-numeric' : ''} ${className}`}>
        {current?.label || value || '—'}
      </div>
    );
  }
  return (
    <button
      type="button"
      className={`adjust-toggle-equal flex h-8 w-full items-center justify-center rounded px-2 text-center text-xs text-fdc-yellow-text transition-colors hover:bg-white/5 focus:outline-none focus:ring-1 focus:ring-fdc-olive/50 ${mono ? 'font-numeric' : ''} ${className}`}
      aria-label={ariaLabel}
      onClick={() => {
        const next = options[(currentIndex + 1) % options.length];
        onChange(next.value);
      }}
    >
      {current?.label || value}
    </button>
  );
}

function ToggleEditableLabelCell({ toggleValue, onToggleChange, toggleOptions = [], value, onValueChange, mono = false, editable = true }) {
  const currentIndex = toggleOptions.findIndex((option) => option.value === toggleValue);
  const safeIndex = currentIndex >= 0 ? currentIndex : 0;
  const activeOption = toggleOptions[safeIndex] || null;
  if (!editable) {
    return (
      <div className="flex h-8 min-w-0 items-center gap-1 rounded">
        <div className={`shrink-0 min-w-[42px] text-center text-xs font-bold text-fdc-yellow-text ${getDeflectionSideToneClass(toggleValue)}`}>
          {activeOption?.label || '—'}
        </div>
        <EditableLabelCell value={value} onChange={() => {}} mono={mono} editable={false} />
      </div>
    );
  }
  return (
    <div className="flex h-8 min-w-0 items-center gap-1 rounded transition-colors hover:bg-white/5 focus-within:bg-white/5">
      <button
        type="button"
        className={`adjust-toggle-equal flex h-7 min-w-[42px] shrink-0 items-center justify-center rounded border border-gray-700 bg-gray-900 px-2 text-xs font-bold leading-none transition-colors hover:border-fdc-olive hover:bg-fdc-olive/20 focus:outline-none focus:ring-1 focus:ring-fdc-olive/50 ${getDeflectionSideToneClass(toggleValue)}`}
        onClick={() => {
          if (!toggleOptions.length) return;
          const next = toggleOptions[(safeIndex + 1) % toggleOptions.length];
          onToggleChange(next.value);
        }}
        title="สลับผลการตรวจทางทิศ"
        aria-label="สลับผลการตรวจทางทิศ"
      >
        {activeOption?.label || '—'}
      </button>
      <EditableLabelCell value={value} onChange={onValueChange} mono={mono} ariaLabel="ผลการตรวจทางทิศ" />
    </div>
  );
}

function ObservedDeflectionCell({
  side,
  value,
  onSideChange,
  onValueChange,
  editable = true,
  canCalculate = false,
  onCalculate,
  calculating = false,
  autoDerivedSourceRoundLabel = null,
}) {
  const autoDerivedDescription = autoDerivedSourceRoundLabel == null
    ? undefined
    : `คำนวณย้อนจากผลแก้นัด ${autoDerivedSourceRoundLabel}`;
  const calculateButton = (
    <button
      type="button"
      className="adjust-observed-calc-btn"
      onClick={onCalculate}
      disabled={!canCalculate || calculating}
      title={canCalculate ? 'โยงผลตรวจไปผลแก้ทางทิศนัดถัดไป' : 'ต้องมี Record ผลการแก้นัดถัดไปก่อน'}
      aria-label="โยงผลตรวจไปผลแก้ทางทิศนัดถัดไป"
    >
      <Link2 size={13} strokeWidth={2.4} aria-hidden="true" />
    </button>
  );

  if (!side && value !== '' && value != null && Number(value) === 0) {
    return (
      <div
        className="adjust-observed-deflection-cell"
        title={autoDerivedDescription}
        aria-label={autoDerivedDescription ? `ผลตรวจทางทิศ 0 ${autoDerivedDescription}` : 'ผลตรวจทางทิศ 0'}
      >
        <button
          type="button"
          className="flex h-8 min-w-0 flex-1 items-center justify-center rounded font-numeric text-value font-bold text-fdc-yellow-text transition-colors hover:bg-white/5 focus:outline-none focus:ring-1 focus:ring-fdc-olive/50"
          disabled={!editable}
          onClick={() => {
            onSideChange('ซ้าย');
            onValueChange('');
          }}
          aria-label="ผลตรวจทางทิศ 0 กดเพื่อแก้ไข"
        >
          0
        </button>
        {calculateButton}
      </div>
    );
  }

  return (
    <div
      className="adjust-observed-deflection-cell"
      title={autoDerivedDescription}
      aria-label={autoDerivedDescription}
    >
      <ToggleEditableLabelCell
        toggleValue={side || 'ซ้าย'}
        onToggleChange={onSideChange}
        toggleOptions={[
          { value: 'ซ้าย', label: 'ซ้าย' },
          { value: 'ขวา', label: 'ขวา' },
        ]}
        value={value}
        onValueChange={onValueChange}
        editable={editable}
      />
      {calculateButton}
    </div>
  );
}

function RecordEvidenceButton({ active, onClick, disabled = false }) {
  if (!active) return null;
  return (
    <button
      type="button"
      className="record-evidence-edit-btn"
      onClick={onClick}
      disabled={disabled}
      title="บันทึกหลักฐานกะกำหนด"
      aria-label="เปิดบันทึกหลักฐานกะกำหนด"
    >
      ✎
    </button>
  );
}

function DeflectionCorrectionDisplay({ value }) {
  if (!value || value === '—') return '—';
  if (isNoDeflectionCorrection(value)) {
    return <span className="adjust-deflection-no-correction">-</span>;
  }
  const parsed = parseDirectionalValue(value);
  if (!parsed || (parsed.side !== 'ซ้าย' && parsed.side !== 'ขวา')) {
    return value;
  }
  return (
    <span className={`adjust-deflection-display ${getDeflectionSideToneClass(parsed.side)}`}>
      {parsed.side} {parsed.value}
    </span>
  );
}

function DeflectionCorrectionCell({ value, onToggleNoCorrection, disabled = false }) {
  const noCorrection = isNoDeflectionCorrection(value);
  return (
    <div className="adjust-deflection-correction-cell">
      <div className="adjust-deflection-correction-value">
        <DeflectionCorrectionDisplay value={value} />
      </div>
      {!disabled && (
        <button
          type="button"
          className={`adjust-deflection-no-corr-toggle ${noCorrection ? 'active' : ''}`}
          onClick={() => onToggleNoCorrection?.(!noCorrection)}
          disabled={disabled}
          aria-pressed={noCorrection}
          title="ไม่แก้ทางทิศ"
        >
          ไม่แก้
        </button>
      )}
    </div>
  );
}

function getDirectionalPart(value, fallbackSide = 'ซ้าย') {
  const parsed = parseDirectionalValue(value);
  if (!parsed) {
    const sideMatch = String(value ?? '').trim().match(/^(ซ้าย|ขวา|ซ|ข)(?:\s|$)/);
    const sideMap = { ซ: 'ซ้าย', ข: 'ขวา' };
    return {
      side: sideMap[sideMatch?.[1]] || sideMatch?.[1] || fallbackSide,
      value: '',
    };
  }
  return {
    side: parsed.side || fallbackSide,
    value: parsed.value == null ? '' : String(parsed.value),
  };
}

function buildDirectionalCorrection(side, value) {
  const raw = String(value ?? '').trim();
  if (!raw) return side === 'ซ้าย' || side === 'ขวา' ? side : '';
  return `${side} ${raw}`;
}

function getNextDeflectionCorrectionMode(mode) {
  const index = DEFLECTION_CORRECTION_MODE_OPTIONS.indexOf(mode);
  return DEFLECTION_CORRECTION_MODE_OPTIONS[(index + 1) % DEFLECTION_CORRECTION_MODE_OPTIONS.length];
}

function DirectDeflectionCorrectionCell({ value, onChange, editable = true, disabled = false }) {
  if (!editable) {
    return <DeflectionCorrectionCell value={value} disabled />;
  }
  const noCorrection = isNoDeflectionCorrection(value);
  const parsed = getDirectionalPart(noCorrection ? '' : value, 'ซ้าย');
  const mode = noCorrection ? NO_DEFLECTION_CORRECTION : parsed.side;
  const modeClass = mode === NO_DEFLECTION_CORRECTION
    ? 'adjust-deflection-none'
    : getDeflectionSideToneClass(mode);
  return (
    <div className="adjust-direct-correction-cell">
      <button
        type="button"
        className={`adjust-direct-deflection-mode adjust-correction-choice ${modeClass}`}
        disabled={disabled}
        aria-label={`แก้ทางทิศ ${mode} กดสลับ ซ้าย ขวา ไม่แก้`}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          const nextMode = getNextDeflectionCorrectionMode(mode);
          if (nextMode === NO_DEFLECTION_CORRECTION) {
            onChange(DEFLECTION_NO_CORRECTION_VALUE);
            return;
          }
          onChange(buildDirectionalCorrection(nextMode, noCorrection ? '' : parsed.value));
        }}
      >
        {mode}
      </button>
      {noCorrection ? (
        <div className="adjust-direct-deflection-zero" title="ส่งค่าแก้ทางทิศเป็น 0">0</div>
      ) : (
        <EditableLabelCell
          value={parsed.value}
          ariaLabel="ค่าผลการแก้ทางทิศ"
          onChange={(nextValue) => onChange(buildDirectionalCorrection(mode, nextValue))}
          editable={!disabled}
        />
      )}
    </div>
  );
}

function DirectRangeCorrectionCell({ side, value, onSideChange, onValueChange, editable = true }) {
  if (!editable) {
    return (
      <div className="flex h-8 w-full items-center justify-center px-2 text-center text-xs text-fdc-yellow-text">
        {formatCorrectionRangeDisplay('', value, side)}
      </div>
    );
  }
  return (
    <div className="adjust-direct-range-cell">
      <CycleLabelCell
        value={side || 'เพิ่ม'}
        className={`adjust-correction-choice ${side === 'ลด' ? 'is-negative' : 'is-positive'}`}
        ariaLabel={`แก้ทางระยะ ${side || 'เพิ่ม'} กดสลับ เพิ่ม ลด`}
        onChange={onSideChange}
        options={[
          { value: 'เพิ่ม', label: 'เพิ่ม' },
          { value: 'ลด', label: 'ลด' },
        ]}
        editable
      />
      <EditableLabelCell
        value={value}
        ariaLabel="ค่าผลการแก้ทางระยะ"
        onChange={(nextValue) => {
          if (!side) onSideChange('เพิ่ม');
          onValueChange(nextValue);
        }}
        editable
      />
    </div>
  );
}

function parseBurstCorrectionValue(value) {
  const text = String(value || '').trim();
  const match = text.match(/^(สูงขึ้น|ต่ำลง)\s*(-?\d+(?:\.\d+)?)?$/);
  if (!match) {
    return { direction: getBurstCorrectionDirection(text), value: '' };
  }
  return { direction: match[1], value: match[2] || '' };
}

function buildBurstCorrection(direction, value) {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  return `${direction} ${raw}`;
}

function DirectBurstCorrectionCell({ value, onChange, editable = true }) {
  if (!editable) {
    return (
      <div className="flex h-8 w-full items-center justify-center px-2 text-center text-xs text-fdc-yellow-text">
        {value || '—'}
      </div>
    );
  }
  const parsed = parseBurstCorrectionValue(value);
  return (
    <div className="adjust-direct-burst-cell">
      <CycleLabelCell
        value={parsed.direction || 'สูงขึ้น'}
        className={`adjust-correction-choice ${parsed.direction === 'ต่ำลง' ? 'is-negative' : 'is-positive'}`}
        ariaLabel={`แก้ตำบลกระสุน ${parsed.direction || 'สูงขึ้น'} กดสลับ สูงขึ้น ต่ำลง`}
        onChange={(direction) => onChange(buildBurstCorrection(direction, parsed.value))}
        options={[
          { value: 'สูงขึ้น', label: 'สูงขึ้น' },
          { value: 'ต่ำลง', label: 'ต่ำลง' },
        ]}
        editable
      />
      <EditableLabelCell
        value={parsed.value}
        ariaLabel="ค่าผลการแก้ตำบลกระสุน"
        onChange={(nextValue) => onChange(buildBurstCorrection(parsed.direction || 'สูงขึ้น', nextValue))}
        editable
      />
    </div>
  );
}

function ObservedBurstHeightCell({
  type,
  value,
  fuzeType,
  onTypeChange,
  onValueChange,
  editable = true,
}) {
  if (fuzeType === 'Q') {
    return <div className="flex h-8 w-full items-center justify-center text-xs">—</div>;
  }
  return (
    <div className="adjust-observed-burst-cell">
      <CycleLabelCell
        value={type || ''}
        onChange={(nextType) => {
          onTypeChange(nextType);
          if (nextType !== 'อ') onValueChange('');
        }}
        options={[
          { value: '', label: '—' },
          { value: 'อ', label: 'แตกอากาศ' },
          { value: 'ท', label: 'กระทบแตก' },
        ]}
        editable={editable}
        className="adjust-observed-burst-toggle"
      />
      {type === 'อ' ? (
        <EditableLabelCell value={value} onChange={onValueChange} editable={editable} mono ariaLabel="สูงกระสุนแตก" />
      ) : null}
    </div>
  );
}

function UnderlineToggle({ value, onChange, options }) {
  return (
    <div className="record-evidence-tabs" role="tablist">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="tab"
          aria-selected={value === option.value}
          className={value === option.value ? 'active' : ''}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function RecordEvidenceFraction({ numerator, denominator = RECORD_EVIDENCE_DENOMINATOR }) {
  return (
    <span className="record-evidence-fraction">
      <span className="record-evidence-fraction-numerator">{numerator || '—'}</span>
      <span className="record-evidence-fraction-denominator">{denominator}</span>
    </span>
  );
}

function RecordEvidenceTimePanel({
  records,
  selectedKeys,
  setSelectedKeys,
  shotDrafts,
  setShotDrafts,
  conditionKey,
  setConditionKey,
  result,
  otFactor,
}) {
  const selectedSet = new Set(selectedKeys);
  const isAir4Condition = conditionKey === 'air4';
  const updateShot = (key, patch) => {
    setShotDrafts((prev) => ({
      ...prev,
      [key]: {
        ...(prev[key] || {}),
        ...patch,
      },
    }));
  };
  const toggleShot = (key, disabled) => {
    if (!isAir4Condition) return;
    if (disabled) return;
    setSelectedKeys((prev) => (
      prev.includes(key)
        ? prev.filter((item) => item !== key)
        : prev.length >= RECORD_EVIDENCE_DENOMINATOR
          ? prev
          : [...prev, key]
    ));
  };

  return (
    <div className="record-evidence-time-grid">
      <section className="record-evidence-time-left">
        <div className="record-evidence-panel-head">
          <div className="record-evidence-panel-title adjust-fire-pair-burst">สกต.</div>
          <div className="record-evidence-count">{isAir4Condition ? `${selectedKeys.length}/4` : ''}</div>
        </div>
        <div className="record-evidence-table-wrap">
          <table className="record-evidence-time-table">
            <thead>
              <tr>
                <th>นัดที่</th>
                <th>สกต.</th>
                <th aria-label="เลือก"></th>
              </tr>
            </thead>
            <tbody>
              {records.map((record) => {
                const shot = getTimeShotValue(record, shotDrafts);
                const checked = selectedSet.has(record.key);
                const isAirBurst = shot.type === 'อ';
                const ready = isAirBurst && Number.isFinite(Number(shot.value));
                const disabled = isAir4Condition && !checked && (!ready || selectedKeys.length >= RECORD_EVIDENCE_DENOMINATOR);
                return (
                  <tr
                    key={record.key}
                    className={`${checked ? 'checked' : ''} ${disabled ? 'disabled' : ''} ${!isAir4Condition ? 'no-select' : ''}`}
                    onClick={() => toggleShot(record.key, disabled)}
                  >
                    <td>{record.label}</td>
                    <td>
                      <div className={`record-evidence-time-shot ${isAirBurst ? 'airburst' : 'impact'}`}>
                        <div className="record-evidence-time-kind">
                          {[
                            { value: 'อ', label: 'แตกอากาศ' },
                            { value: 'ท', label: 'กระทบแตก' },
                          ].map((option) => (
                            <button
                              key={option.value}
                              type="button"
                              className={shot.type === option.value ? 'active' : ''}
                              onClick={(event) => {
                                event.stopPropagation();
                                updateShot(record.key, {
                                  type: option.value,
                                  value: option.value === 'ท' ? '' : shot.value,
                                });
                              }}
                            >
                              {option.label}
                            </button>
                          ))}
                        </div>
                        {shot.type === 'อ' ? (
                          <input
                            value={shot.value}
                            onClick={(event) => event.stopPropagation()}
                            onChange={(event) => updateShot(record.key, { value: event.target.value })}
                            inputMode="numeric"
                            placeholder="รอใส่"
                          />
                        ) : (
                          <span>{formatTimeShotDisplay(shot.type, shot.value)}</span>
                        )}
                      </div>
                    </td>
                    <td>
                      {isAir4Condition ? (
                        <button
                          type="button"
                          className="record-evidence-check"
                          onClick={(event) => {
                            event.stopPropagation();
                            toggleShot(record.key, disabled);
                          }}
                          disabled={disabled}
                        >
                          {checked ? '✓' : ''}
                        </button>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="record-evidence-time-right">
        <div className="record-evidence-panel-title adjust-fire-pair-burst">เงื่อนไข</div>
        <div className="record-evidence-time-conditions">
          {RECORD_EVIDENCE_TIME_CONDITIONS.map((condition) => {
            const active = conditionKey === condition.key;
            return (
              <button
                key={condition.key}
                type="button"
                role="checkbox"
                aria-checked={active}
                className={active ? 'active' : ''}
                onClick={() => {
                  setConditionKey(condition.key);
                  if (condition.key !== 'air4') setSelectedKeys([]);
                }}
              >
                <span className="record-evidence-checkmark">{active ? '✓' : ''}</span>
                <span>{condition.label}</span>
              </button>
            );
          })}
        </div>
        <div className="record-evidence-time-result adjust-fire-pair-burst">
          <div className="record-evidence-time-result-main">{result.label}</div>
          {conditionKey === 'air4' ? (
            <div className="record-evidence-time-formula">
              ({result.sumDisplay} / 4) × {otFactor || '—'} - 20 = {result.adjustedDisplay} → {result.roundedDisplay}
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}

function RecordEvidenceModalContent({
  fuzeMode,
  setFuzeMode,
  rangeSign,
  setRangeSign,
  rangeAmount,
  setRangeAmount,
  deflectionRecords,
  selectedDeflectionKeys,
  setSelectedDeflectionKeys,
  timeRecords,
  selectedTimeShotKeys,
  setSelectedTimeShotKeys,
  timeShotDrafts,
  setTimeShotDrafts,
  timeCondition,
  setTimeCondition,
  otFactor,
  sourceLabel,
  savedSnapshot,
  onSave,
  saving,
}) {
  const rangeCorrection = getRecordEvidenceRangeCorrection(rangeSign, rangeAmount);
  const deflectionResult = computeRecordEvidenceDeflection(deflectionRecords, selectedDeflectionKeys, otFactor);
  const timeResult = computeRecordEvidenceTimeBurst(
    timeRecords,
    selectedTimeShotKeys,
    timeShotDrafts,
    timeCondition,
    otFactor,
  );
  const selectedSet = new Set(selectedDeflectionKeys);
  const selectedShotCount = deflectionRecords
    .filter((record) => selectedSet.has(record.key))
    .reduce((sum, record) => sum + getRecordEvidenceConsiderationCount(record), 0);
  const canSave = fuzeMode === 'Q' || (fuzeMode === 'TIME' && timeResult.valid);

  const toggleRecord = (key) => {
    setSelectedDeflectionKeys((prev) => {
      if (prev.includes(key)) return prev.filter((item) => item !== key);
      const record = deflectionRecords.find((item) => item.key === key);
      const shotCount = getRecordEvidenceConsiderationCount(record);
      if (shotCount <= 0 || shotCount > RECORD_EVIDENCE_DENOMINATOR) return prev;
      const currentShotCount = deflectionRecords
        .filter((item) => prev.includes(item.key))
        .reduce((sum, item) => sum + getRecordEvidenceConsiderationCount(item), 0);
      if (currentShotCount + shotCount > RECORD_EVIDENCE_DENOMINATOR) return prev;
      return [...prev, key];
    });
  };

  return (
    <div className="record-evidence-surface">
      <div className="record-evidence-topbar">
        <UnderlineToggle
          value={fuzeMode}
          onChange={setFuzeMode}
          options={[
            { value: 'Q', label: formatFuzeLabel('Q') },
            { value: 'TIME', label: formatFuzeLabel('TIME') },
          ]}
        />
        <div className="record-evidence-source-row">
          <div className="record-evidence-source">{sourceLabel || '—'}</div>
          {savedSnapshot?.hasSaved ? (
            <div className="record-evidence-saved-summary" aria-label="ค่าที่บันทึกไว้">
              <span className="record-evidence-saved-label">ค่าที่บันทึกไว้</span>
              <span className="record-evidence-saved-chip adjust-fire-pair-range">แก้ทางระยะ {savedSnapshot.range}</span>
              <span className="record-evidence-saved-chip adjust-fire-pair-deflection">แก้ทางทิศ {savedSnapshot.deflection}</span>
              <span className="record-evidence-saved-chip adjust-fire-pair-burst">แก้ สกต. {savedSnapshot.burst}</span>
            </div>
          ) : null}
        </div>
      </div>

      {fuzeMode === 'Q' ? (
        <div className="record-evidence-grid">
          <section className="record-evidence-section record-evidence-range-panel">
            <div className="record-evidence-panel-title adjust-fire-pair-range">ทางระยะ</div>
            <div className="record-evidence-toggle-row">
              {[
                { value: '+', label: 'เพิ่ม', tone: 'add' },
                { value: '-', label: 'ลด', tone: 'drop' },
              ].map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className={`${rangeSign === option.value ? 'active' : ''} ${option.tone}`}
                  onClick={() => setRangeSign(option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <div className="record-evidence-toggle-row">
              {[0, 10, 20].map((option) => (
                <button
                  key={option}
                  type="button"
                  className={rangeAmount === option ? 'active' : ''}
                  onClick={() => setRangeAmount(option)}
                >
                  {option}
                </button>
              ))}
            </div>
            <div className="record-evidence-result adjust-fire-pair-range">{rangeCorrection.label}</div>
          </section>

          <section className="record-evidence-section record-evidence-deflection-panel">
            <div className="record-evidence-panel-head">
              <div className="record-evidence-panel-title adjust-fire-pair-deflection">ทางทิศ</div>
              <div className="record-evidence-count">{selectedShotCount}/4</div>
            </div>
            <div className="record-evidence-table-wrap">
              <table className="record-evidence-deflection-table">
                <thead>
                  <tr>
                    <th>นัดที่</th>
                    <th>จำนวน</th>
                    <th>ผลการตรวจ</th>
                  </tr>
                </thead>
                <tbody>
                  {deflectionRecords.map((record) => {
                    const checked = selectedSet.has(record.key);
                    const rawShotCount = Number(record.shotCount) || 0;
                    const shotCount = getRecordEvidenceConsiderationCount(record);
                    const disabled = !checked && (
                      shotCount <= 0
                      || shotCount > RECORD_EVIDENCE_DENOMINATOR
                      || selectedShotCount + shotCount > RECORD_EVIDENCE_DENOMINATOR
                    );
                    return (
                      <tr
                        key={record.key}
                        className={`${checked ? 'checked' : ''} ${disabled ? 'disabled' : ''}`}
                        onClick={() => {
                          if (!disabled) toggleRecord(record.key);
                        }}
                      >
                        <td>
                          <button
                            type="button"
                            className="record-evidence-check"
                            onClick={(event) => {
                              event.stopPropagation();
                              if (!disabled) toggleRecord(record.key);
                            }}
                            disabled={disabled}
                          >
                            {checked ? '✓' : ''}
                          </button>
                          <span>{record.label}</span>
                        </td>
                        <td>{rawShotCount > 0 ? rawShotCount : '—'}</td>
                        <td>{record.display}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="record-evidence-formula-block">
              <div className="record-evidence-equation adjust-fire-pair-deflection">
                <RecordEvidenceFraction
                  numerator={deflectionResult.terms?.length ? deflectionResult.terms.join(' + ') : '—'}
                  denominator={deflectionResult.denominator || '—'}
                />
                <span className="record-evidence-equals">=</span>
                <RecordEvidenceFraction
                  numerator={deflectionResult.sumDisplay}
                  denominator={deflectionResult.denominator || '—'}
                />
                <span className="record-evidence-equals">=</span>
                <span className="record-evidence-inline-product">
                  {deflectionResult.quotientDisplay} × {deflectionResult.otFactorDisplay}
                </span>
                <span className="record-evidence-equals">=</span>
                <strong className="record-evidence-final-product">
                  {deflectionResult.productDisplay}
                </strong>
                {deflectionResult.productDisplay !== deflectionResult.roundedProductDisplay ? (
                  <>
                    <span className="record-evidence-round-arrow">→</span>
                    <strong className="record-evidence-final-product">
                      {deflectionResult.roundedProductDisplay}
                    </strong>
                  </>
                ) : null}
              </div>
            </div>
          </section>
        </div>
      ) : (
        <RecordEvidenceTimePanel
          records={timeRecords}
          selectedKeys={selectedTimeShotKeys}
          setSelectedKeys={setSelectedTimeShotKeys}
          shotDrafts={timeShotDrafts}
          setShotDrafts={setTimeShotDrafts}
          conditionKey={timeCondition}
          setConditionKey={setTimeCondition}
          result={timeResult}
          otFactor={otFactor}
        />
      )}

      <footer className="record-evidence-footer">
        <button
          type="button"
          className="record-evidence-save-btn"
          onClick={onSave}
          disabled={saving || !canSave}
        >
          {saving ? 'กำลังบันทึก...' : 'บันทึก'}
        </button>
      </footer>
    </div>
  );
}

const ADJUSTMENT_ZONE_DIVIDER = 'border-l border-fdc-yellow-border/45';
const ADJUSTMENT_CORRECTION_DIVIDER = `${ADJUSTMENT_ZONE_DIVIDER} adjust-fire-correction-divider`;
const ADJUSTMENT_ZONE_HEADER = {
  fireType: 'bg-gray-900/35',
  observed: 'bg-fdc-yellow-accent/14',
  correction: 'bg-[#4c644f]/14',
  ammo: 'bg-fdc-yellow-accent/14',
  actions: 'bg-gray-700/18',
};
const ADJUSTMENT_ZONE_CELL = {
  fireType: 'bg-gray-900/18',
  observed: 'bg-fdc-yellow-accent/9',
  correction: 'bg-[#4c644f]/9',
  ammo: 'bg-fdc-yellow-accent/9',
  actions: 'bg-gray-700/12',
};

function EomRecordTypeCell() {
  return (
    <div className="adjust-fire-eom-type-cell">
      จบภารกิจ
    </div>
  );
}

function EomRecordBlankCell() {
  return <div className="adjust-fire-eom-empty-cell" aria-hidden="true" />;
}

const ADJUSTMENT_PAIR = {
  burst: 'adjust-fire-pair-burst',
  range: 'adjust-fire-pair-range',
  deflection: 'adjust-fire-pair-deflection',
};

function getDefaultRegistrationForm() {
  return {
    roundsUsed: '1',
    fireType: 'ปรับการยิง',
    standardStep: '50',
    bracketFlow: '100 / 50 / 25',
    observerAction: 'Observe / ยิงหาผล / Repeat',
    deviation: 'L / R',
    rangeAction: 'ADD 50',
    verticalAction: 'U / D',
    nextCommand: 'DF / QE / FS',
    observedResult: 'OVER / SHORT / LEFT / RIGHT',
    refinement: 'Split / Continue / Bracket',
    phase: 'Impact',
    registrationMode: 'adjust',
    precisionBracket: '25',
    recordPoint: 'Registration Point',
    impactObjective: '2 OVER + 2 SHORT',
    timeObjective: 'Mean HOB 20 m',
    observerCall: 'RECORD AS REGISTRATION POINT',
    adjustedData: 'DHD / SHD / FS Corr',
  };
}

export class ScenarioRenderBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, errorMessage: String(error?.message || error) };
  }

  componentDidCatch(error, info) {
    console.error('Scenario render error:', error, info?.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-fdc-black text-fdc-yellow-text">
          <div className="rounded border border-red-800/60 bg-red-950/20 px-5 py-4 text-center max-w-lg">
            <div className="text-sm font-bold text-red-200">Scenario render failed</div>
            {this.state.errorMessage && (
              <div className="mt-2 text-detail font-numeric text-red-300/80 bg-red-950/40 px-3 py-2 rounded text-left break-all">
                {this.state.errorMessage}
              </div>
            )}
            <div className="mt-2 text-xs text-gray-400">รีเฟรชหน้าอีกครั้ง หรือกลับเข้ามาใหม่</div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function createAdjustmentRow(index = 2) {
  return {
    id: `${Date.now()}-${index}`,
    recordKind: ADJUST_FIRE_RECORD_KIND_CORRECTION,
    fireType: 'ปรับการยิง',
    burstHeightType: '',
    burstHeightValue: '',
    observedRange: '',
    observedRangeSide: 'หน้า',
    observedRangeTouched: false,
    observedDeflection: '',
    observedDeflectionSide: 'ซ้าย',
    correctionDeflection: '',
    correctionRangeSide: '',
    correctionRangeValue: '',
    correctionBurst: '',
    correctionBurstDirection: 'สูงขึ้น',
    ammoType: 'รบ.',
    fuzeType: 'Q',
    shotsCount: 1,
    roundsToFire: String(index),
  };
}

function createObservationRow(roundLabel = 1, requirement = {}) {
  const safeRoundLabel = parseRoundLabel(roundLabel) ?? 1;
  return {
    id: `obs-${Date.now()}-${safeRoundLabel}-${Math.random().toString(36).slice(2, 7)}`,
    recordKind: ADJUST_FIRE_RECORD_KIND_OBSERVATION,
    fireType: 'ปรับการยิง',
    burstHeightType: '',
    burstHeightValue: '',
    observedRange: '',
    observedRangeSide: 'หน้า',
    observedRangeTouched: false,
    observedDeflection: '',
    observedDeflectionSide: 'ซ้าย',
    ammoType: requirement.ammoType || 'รบ.',
    fuzeType: requirement.fuzeType || 'Q',
    shotsCount: 0,
    roundsToFire: String(safeRoundLabel),
    autoGenerated: true,
  };
}

function getRoundRecordKind(round) {
  const raw = String(round?.recordKind || round?.corrections?.recordKind || '').trim();
  if (
    raw === ADJUST_FIRE_RECORD_KIND_OBSERVATION
    || raw === ADJUST_FIRE_RECORD_KIND_CORRECTION
    || raw === ADJUST_FIRE_RECORD_KIND_COMBINED
  ) {
    return raw;
  }
  return ADJUST_FIRE_RECORD_KIND_COMBINED;
}

function isObservationRoundRecord(round) {
  return getRoundRecordKind(round) !== ADJUST_FIRE_RECORD_KIND_CORRECTION;
}

function isCorrectionRoundRecord(round) {
  return getRoundRecordKind(round) !== ADJUST_FIRE_RECORD_KIND_OBSERVATION;
}

function getRoundStoredLabel(round) {
  return parseRoundLabel(round?.ammo?.roundLabel || round?.corrections?.roundLabel || round?.roundSeq);
}

function getObservationRoundShotNumber(round) {
  const explicitShot = Number(round?.corrections?.observedShotNumber);
  if (Number.isInteger(explicitShot) && explicitShot > 0) return explicitShot;
  return getRoundStoredLabel(round);
}

function getDraftRoundLabel(row) {
  return parseRoundLabel(row?.roundsToFire || row?.roundLabel);
}

function hasObservationContent(row) {
  if (!row) return false;
  return Boolean(
    row.burstHeightType
      || row.burstHeightValue
      || row.observedDeflection
      || row.observedRangeTouched
      || row.hasObservedRangeSide
      || (row.observedRangeSide && row.observedRangeSide !== 'หน้า')
      || (row.observedDeflectionSide && row.observedDeflectionSide !== 'ซ้าย')
  );
}

function buildObservationRequirements(savedCorrectionRows = [], draftCorrectionRows = []) {
  const requirements = new Map();
  const addRequirement = (roundLabel, row = {}, displayLabel = roundLabel) => {
    const numericLabel = parseRoundLabel(roundLabel);
    if (numericLabel == null) return;
    if (!requirements.has(numericLabel)) {
      requirements.set(numericLabel, {
        roundLabel: numericLabel,
        displayLabel: parseRoundLabel(displayLabel) ?? numericLabel,
        ammoType: row?.ammoType || row?.ammo?.shell || 'รบ.',
        fuzeType: row?.fuzeType || row?.ammo?.fuze || 'Q',
      });
    }
  };

  addRequirement(1);

  const normalizeCorrectionLikeRow = (item = {}) => {
    if (item?.ammo || item?.corrections || item?.roundSeq != null) {
      const round = item;
      return {
      fireType: round?.corrections?.fireType || 'ปรับการยิง',
      ammoType: round?.ammo?.shell || 'รบ.',
      fuzeType: round?.ammo?.fuze || 'Q',
      shotsCount: round?.ammo?.count,
      roundsToFire: round?.ammo?.roundLabel || round?.corrections?.roundLabel || round?.roundSeq,
      };
    }
    return {
      fireType: item?.fireType || 'ปรับการยิง',
      ammoType: item?.ammoType || 'รบ.',
      fuzeType: item?.fuzeType || 'Q',
      shotsCount: item?.shotsCount,
      roundsToFire: item?.roundsToFire || item?.roundLabel,
    };
  };

  const correctionLikeRows = [
    ...savedCorrectionRows,
    ...draftCorrectionRows,
  ].map(normalizeCorrectionLikeRow);

  const phaseRows = [
    {
      fireType: 'ปรับการยิง',
      ammoType: 'รบ.',
      fuzeType: 'Q',
      shotsCount: 1,
      roundsToFire: '1',
    },
    ...correctionLikeRows,
  ];
  let observationPhaseKey = null;
  let nextObservationPhaseRound = 1;
  const observationPhaseMeta = phaseRows.map((row) => {
    const phaseKey = getRoundPhaseKey(row);
    if (observationPhaseKey == null || phaseKey !== observationPhaseKey) {
      nextObservationPhaseRound = 1;
    }
    const displayRound = nextObservationPhaseRound;
    const shotCount = row?.fireType === 'จบภารกิจ' ? 0 : normalizeShotCount(row?.shotsCount, 0);
    observationPhaseKey = phaseKey;
    nextObservationPhaseRound = shotCount > 0
      ? displayRound + shotCount
      : displayRound;
    return { displayRound };
  });

  correctionLikeRows.forEach((row, index) => {
    if ((row?.fireType || 'ปรับการยิง') === 'จบภารกิจ') return;
    const startLabel = getDraftRoundLabel(row);
    const shotCount = normalizeShotCount(row?.shotsCount, 0);
    if (startLabel == null || shotCount <= 0) return;
    const displayStart = observationPhaseMeta[index + 1]?.displayRound ?? startLabel;
    for (let offset = 0; offset < shotCount; offset += 1) {
      addRequirement(startLabel + offset, row, displayStart + offset);
    }
  });

  return requirements;
}

function buildFiredObservationRequirements(mission = {}, context = null) {
  const data = buildManualObservationEvidenceData(mission, { context });
  const records = [...data.deflectionRecords, ...data.timeRecords];
  return new Map(records.map((record) => [Number(record.shotNumber), {
    roundLabel: Number(record.shotNumber),
    displayLabel: Number(record.shotNumber),
    ammoType: record.shell || 'รบ.',
    fuzeType: record.fuze || 'Q',
  }]));
}

function applyAutoDerivedObservation(row, derived) {
  if (!derived) return row;
  return {
    ...row,
    observedRangeSide: derived.hasObservedRangeSide ? derived.observedRangeSide : 'หน้า',
    observedRangeTouched: derived.observedRangeTouched,
    hasObservedRangeSide: derived.hasObservedRangeSide,
    observedDeflection: derived.observedDeflection,
    observedDeflectionSide: derived.observedDeflectionSide,
    autoDerived: true,
    autoDerivedSourceId: derived.autoDerivedSourceId,
    autoDerivedSourceRoundLabel: derived.autoDerivedSourceRoundLabel,
    autoDerivedSignature: derived.autoDerivedSignature,
  };
}

function buildDerivedObservationMap(savedRounds = [], otFactor = null) {
  return new Map();
}

function clearAutoDerivedObservation(row) {
  if (!row?.autoDerived) return row;
  return {
    ...row,
    observedRangeSide: 'หน้า',
    observedRangeTouched: false,
    hasObservedRangeSide: false,
    observedDeflection: '',
    observedDeflectionSide: 'ซ้าย',
    autoDerived: false,
    autoDerivedSourceId: null,
    autoDerivedSourceRoundLabel: null,
    autoDerivedSignature: null,
  };
}

function observationDraftSyncKey(row) {
  return JSON.stringify({
    id: row?.id,
    roundsToFire: row?.roundsToFire,
    displayLabel: row?.displayLabel,
    ammoType: row?.ammoType,
    fuzeType: row?.fuzeType,
    autoGenerated: Boolean(row?.autoGenerated),
    autoDerived: Boolean(row?.autoDerived),
    autoDerivedSignature: row?.autoDerivedSignature || '',
    observedRangeSide: row?.observedRangeSide || '',
    observedRangeTouched: Boolean(row?.observedRangeTouched),
    hasObservedRangeSide: Boolean(row?.hasObservedRangeSide),
    observedDeflectionSide: row?.observedDeflectionSide || '',
    observedDeflection: row?.observedDeflection ?? '',
  });
}

function syncObservationDraftRows(
  prevRows,
  requirements,
  savedObservationLabels,
  suppressedObservationLabels = new Set(),
  derivedObservations = new Map(),
) {
  const requiredLabels = new Set([...requirements.keys()].filter((label) => (
    !savedObservationLabels.has(label) && !suppressedObservationLabels.has(label)
  )));
  const nextRows = [];
  const nextLabels = new Set();

  prevRows.forEach((row) => {
    const label = getDraftRoundLabel(row);
    if (label == null || savedObservationLabels.has(label) || suppressedObservationLabels.has(label)) return;
    const derived = derivedObservations.get(label) || null;
    const nextRow = row.autoGenerated
      ? derived
        ? applyAutoDerivedObservation(row, derived)
        : clearAutoDerivedObservation(row)
      : row;
    const keep = requiredLabels.has(label) || hasObservationContent(nextRow) || !nextRow.autoGenerated;
    if (!keep) return;
    const requirement = requirements.get(label);
    if (requiredLabels.has(label) && nextRow.autoGenerated && requirement) {
      const normalizedRow = {
        ...nextRow,
        displayLabel: requirement.displayLabel,
        ammoType: requirement.ammoType || nextRow.ammoType,
        fuzeType: requirement.fuzeType || nextRow.fuzeType,
      };
      nextRows.push(derived ? applyAutoDerivedObservation(normalizedRow, derived) : normalizedRow);
    } else {
      nextRows.push(nextRow);
    }
    nextLabels.add(label);
  });

  [...requirements.keys()].sort((a, b) => a - b).forEach((label) => {
    if (savedObservationLabels.has(label) || nextLabels.has(label)) return;
    const row = {
      ...createObservationRow(label, requirements.get(label)),
      displayLabel: requirements.get(label)?.displayLabel ?? label,
    };
    nextRows.push(applyAutoDerivedObservation(row, derivedObservations.get(label)));
    nextLabels.add(label);
  });

  nextRows.sort((a, b) => (getDraftRoundLabel(a) ?? 0) - (getDraftRoundLabel(b) ?? 0));

  const previousKey = prevRows.map(observationDraftSyncKey).join('|');
  const nextKey = nextRows.map(observationDraftSyncKey).join('|');
  return previousKey === nextKey ? prevRows : nextRows;
}

function isEmptyAdjustmentRow(row) {
  if (!row) return true;
  return (
    (row.fireType || 'ปรับการยิง') === 'ปรับการยิง'
    && !row.burstHeightType
    && !row.burstHeightValue
    && (row.observedRangeSide || 'หน้า') === 'หน้า'
    && !row.observedDeflection
    && (row.observedDeflectionSide || 'ซ้าย') === 'ซ้าย'
    && !row.correctionRangeValue
    && (row.ammoType || 'รบ.') === 'รบ.'
    && (row.fuzeType || 'Q') === 'Q'
  );
}

function getBurstCorrectionDirection(value) {
  if (String(value || '').startsWith('ต่ำลง')) return 'ต่ำลง';
  return 'สูงขึ้น';
}

function isRecordEvidenceFireType(fireType) {
  return fireType === RECORD_EVIDENCE_FIRE_TYPE;
}

function normalizeShotCount(value, fallback = 1) {
  if (value == null || value === '') return fallback;
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) return fallback;
  return Math.max(0, numericValue);
}

function normalizeObservedDeflectionForSave(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return '-';
  const numericValue = Number(raw);
  return Number.isFinite(numericValue) ? numericValue : '-';
}

function buildBurstHeightDisplay(type, value) {
  if (!type) return null;
  if (type === 'อ' && value !== '' && value != null) return `${type} ${value}`;
  return type;
}

function createSavedRoundDraft(round) {
  const corrections = round?.corrections || {};
  const ammo = round?.ammo || {};
  const observedDeflection = corrections.observedDeflection == null ? '' : String(corrections.observedDeflection);
  const observedDeflectionSide = corrections.observedDeflectionSide
    || (Number(observedDeflection) === 0 && observedDeflection !== '' ? '' : 'ซ้าย');
  const observedRange = corrections.observedRange == null ? '' : String(corrections.observedRange);
  return {
    recordKind: getRoundRecordKind(round),
    fireType: corrections.fireType || 'ปรับการยิง',
    burstHeightType: corrections.burstHeightType || '',
    burstHeightValue: corrections.burstHeightValue == null ? '' : String(corrections.burstHeightValue),
    observedRangeSide: corrections.observedRangeSide || 'หน้า',
    hasObservedRangeSide: corrections.observedRangeSide != null && corrections.observedRangeSide !== '',
    observedRange,
    observedRangeTouched: corrections.observedRange != null,
    observedDeflectionSide,
    observedDeflection,
    correctionDeflection: corrections.correctionDeflection || '',
    correctionRangeSide: corrections.correctionRangeSide || '',
    correctionRangeValue: corrections.correctionRange == null ? '' : String(corrections.correctionRange),
    correctionBurst: corrections.correctionBurst || '',
    correctionBurstDirection: corrections.correctionBurstDirection || getBurstCorrectionDirection(corrections.correctionBurst),
    ammoType: ammo.shell || 'รบ.',
    fuzeType: ammo.fuze || 'Q',
    shotsCount: normalizeShotCount(ammo.count),
    roundsToFire: String(ammo.roundLabel || corrections.roundLabel || round?.roundSeq || ''),
  };
}

function createM17AdjustmentRow(index = 2) {
  return {
    id: `m17-${Date.now()}-${index}`,
    fireType: 'ปรับการยิง',
    correctionDeflection: '',
    correctionRangeSide: '',
    correctionRangeValue: '',
    ammoType: 'รบ.',
    fuzeType: 'Q',
    shotsCount: 1,
    roundsToFire: String(index),
  };
}

function createTpq36AdjustmentRow(index = 2) {
  return {
    id: `tpq36-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 7)}`,
    fireType: 'ปรับการยิง',
    burstEasting: '',
    burstNorthing: '',
    burstAltitude: '',
    ammoType: 'รบ.',
    fuzeType: 'Q',
    shotsCount: 1,
    roundsToFire: String(index),
  };
}

function createTpq36SavedRoundDraft(row = {}) {
  const burstGrid = row.burstGrid || {};
  return {
    id: `tpq36-saved-${row.roundId || row.id || Date.now()}`,
    roundId: row.roundId || row.id || null,
    fireType: row.fireType || 'ปรับการยิง',
    burstEasting: burstGrid.easting != null ? formatScenarioGridCoord(burstGrid.easting) : '',
    burstNorthing: burstGrid.northing != null ? formatScenarioGridCoord(burstGrid.northing) : '',
    burstAltitude: row.burstAltitude ?? '',
    ammoType: row.ammo?.shell || 'รบ.',
    fuzeType: row.ammo?.fuze || 'Q',
    shotsCount: row.fireType === 'จบภารกิจ' ? 0 : normalizeShotCount(row.ammo?.count, 1),
    roundsToFire: String(row.label || row.roundSeq || row.ammo?.roundLabel || row.roundId || ''),
  };
}

function normalizeM17DirectionCorrectionValue(value) {
  const raw = String(value ?? '').trim();
  if (!raw || raw === NO_DEFLECTION_CORRECTION) return raw;
  const match = raw.match(/^(ซ้าย|ขวา)\s*(-?\d+(?:\.\d+)?)?$/);
  if (!match) return raw;
  return `${match[1]} ${match[2] == null || match[2] === '' ? '0' : match[2]}`;
}

function normalizeM17RecordCorrectionRow(row) {
  const correctionRangeSide = row?.correctionRangeSide || '';
  const correctionRangeValue = correctionRangeSide
    && (row?.correctionRangeValue == null || String(row.correctionRangeValue).trim() === '')
    ? '0'
    : row?.correctionRangeValue;
  return {
    ...row,
    correctionDeflection: normalizeM17DirectionCorrectionValue(row?.correctionDeflection),
    correctionRangeValue,
  };
}

function normalizeM17WorksheetEvidenceValue(value) {
  const text = String(value ?? '').trim();
  return text && text !== '—' ? text : '';
}

function normalizeM17WorksheetEvidencePayload(payload, fallbackMissionId = null) {
  const rows = Array.isArray(payload?.rows) ? payload.rows : [];
  return {
    missionId: payload?.missionId || fallbackMissionId || null,
    rows: rows.slice(0, 13).map((row, index) => ({
      id: row?.id || `m17-evidence-${index + 1}`,
      label: normalizeM17WorksheetEvidenceValue(row?.label) || `นัด ${index + 1}`,
      source: normalizeM17WorksheetEvidenceValue(row?.source),
      deflectionDisplay: normalizeM17WorksheetEvidenceValue(row?.deflectionDisplay),
      elevationDisplay: normalizeM17WorksheetEvidenceValue(row?.elevationDisplay),
      qeDisplay: normalizeM17WorksheetEvidenceValue(row?.qeDisplay),
      selectedVerticalMode: row?.selectedVerticalMode === 'qe' ? 'qe' : 'elevation',
      selectedVerticalDisplay: normalizeM17WorksheetEvidenceValue(
        row?.selectedVerticalDisplay ?? row?.verticalToFireDisplay ?? row?.qeDisplay
      ),
      fireType: normalizeM17WorksheetEvidenceValue(row?.fireType),
      ammoCount: row?.ammoCount == null || row?.ammoCount === '' ? null : Number(row.ammoCount),
      ammoShell: normalizeM17WorksheetEvidenceValue(row?.ammoShell),
      ammoFuze: normalizeM17WorksheetEvidenceValue(row?.ammoFuze),
      roundLabel: normalizeM17WorksheetEvidenceValue(row?.roundLabel),
    })).filter((row) => row.label || row.deflectionDisplay || row.selectedVerticalDisplay || row.qeDisplay),
  };
}

function isEmptyM17AdjustmentRow(row) {
  if (!row) return true;
  if (row.fireType === 'ยิงหาผล') return false;
  return !row.correctionDeflection
    && !row.correctionRangeSide
    && !row.correctionRangeValue;
}

function normalizeFuzePhase(fuze) {
  const value = String(fuze || 'Q').trim().toUpperCase();
  if (value === 'Q' || value === 'QUICK') return 'quick';
  if (value === 'TIME' || value === 'TI') return 'time';
  return value ? `other-${value}` : 'quick';
}

function normalizeAmmoPhase(ammo) {
  return String(ammo || 'รบ.').trim() || 'รบ.';
}

function getRoundPhaseKey(row) {
  return `${normalizeAmmoPhase(row?.ammoType)}|${normalizeFuzePhase(row?.fuzeType)}`;
}

function getFuzePairToneClass(fuze) {
  const phase = normalizeFuzePhase(fuze);
  if (phase === 'quick') return 'adjust-fuze-pair-quick';
  if (phase === 'time') return 'adjust-fuze-pair-time';
  return 'adjust-fuze-pair-other';
}

function buildFuzePhaseRoundMeta(rows) {
  let currentPhaseKey = null;
  let nextPhaseRound = 1;
  const roundMeta = [];
  rows.forEach((row, index) => {
    const phase = normalizeFuzePhase(row?.fuzeType);
    const phaseKey = getRoundPhaseKey(row);
    const toneClass = getFuzePairToneClass(row?.fuzeType);
    const previousMeta = index > 0 ? roundMeta[index - 1] : null;
    const phaseChanged = Boolean(previousMeta && phaseKey !== currentPhaseKey);
    if (!previousMeta || phaseChanged) {
      nextPhaseRound = 1;
    }
    const displayRound = nextPhaseRound;
    const shotCount = row?.fireType === 'จบภารกิจ' ? 0 : normalizeShotCount(row?.shotsCount);
    const leftRound = phaseChanged && previousMeta ? previousMeta.rightRound : displayRound;
    const rightRound = shotCount > 0
      ? (phaseChanged ? shotCount : displayRound + shotCount)
      : leftRound;
    const meta = {
      fireType: row?.fireType,
      isRecordEvidence: isRecordEvidenceFireType(row?.fireType),
      phase,
      phaseKey,
      phaseChanged,
      displayRound,
      shotCount,
      endRound: shotCount > 0 ? rightRound - 1 : displayRound,
      toneClass,
      leftRound,
      rightRound,
      leftPhase: phaseChanged && previousMeta ? previousMeta.phase : phase,
      leftToneClass: phaseChanged && previousMeta
        ? previousMeta.toneClass
        : toneClass,
    };
    roundMeta.push(meta);
    currentPhaseKey = phaseKey;
    nextPhaseRound = shotCount > 0 ? rightRound : displayRound;
  });
  return roundMeta;
}

function getRoundReferenceLabel(row, meta, fallback) {
  return meta?.leftRound || meta?.displayRound || fallback;
}

function getAdjustmentNextRoundDisplay(meta, nextMeta, fallback, isFirstRow = false) {
  if (meta?.phaseChanged && meta?.shotCount > 0) {
    return meta.displayRound ?? 1;
  }
  return meta?.rightRound ?? fallback;
}

function getAdjustmentRecordDisplayRound(meta, fallback) {
  return getAdjustmentNextRoundDisplay(meta, null, fallback);
}

function parseRoundLabel(value) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function nextRoundLabel(value, delta) {
  const current = parseRoundLabel(value) ?? 2;
  return Math.max(2, current + delta);
}

function computeAzimuthMils(fromEasting, fromNorthing, toEasting, toNorthing) {
  if (
    fromEasting == null
    || fromNorthing == null
    || toEasting == null
    || toNorthing == null
  ) {
    return null;
  }

  const deltaE = Number(toEasting) - Number(fromEasting);
  const deltaN = Number(toNorthing) - Number(fromNorthing);
  let mils = Math.atan2(deltaE, deltaN) * (6400 / (2 * Math.PI));
  if (mils < 0) mils += 6400;
  return mils;
}

function computeAngleTData(firingUnit, observer, targetEasting, targetNorthing) {
  if (
    !observer
    || observer.easting == null
    || observer.northing == null
    || !firingUnit
    || firingUnit.easting == null
    || firingUnit.northing == null
    || targetEasting == null
    || targetNorthing == null
  ) {
    return { angleTMils: '', directionMils: '' };
  }

  const observerAzimuth = computeAzimuthMils(
    observer.easting,
    observer.northing,
    targetEasting,
    targetNorthing,
  );
  const gunAzimuth = computeAzimuthMils(
    firingUnit.easting,
    firingUnit.northing,
    targetEasting,
    targetNorthing,
  );
  if (observerAzimuth == null || gunAzimuth == null) {
    return { angleTMils: '', directionMils: '' };
  }

  let angleT = gunAzimuth - observerAzimuth;
  while (angleT > 3200) angleT -= 6400;
  while (angleT < -3200) angleT += 6400;
  angleT = Math.abs(angleT);

  return {
    angleTMils: String(Math.round(angleT / 10) * 10),
    directionMils: String(Math.round(observerAzimuth)),
  };
}

function getCorrectionRangeWord(side) {
  if (side === 'หน้า') return 'เพิ่ม';
  if (side === 'หลัง') return 'ลด';
  return '';
}

function isNoRangeCorrection(side) {
  return side === 'ระยะ' || side === 'เป้าหมาย';
}

function getOppositeDeflectionSide(side) {
  if (side === 'ซ้าย') return 'ขวา';
  if (side === 'ขวา') return 'ซ้าย';
  return '';
}

function getDeflectionSideToneClass(side) {
  if (side === 'ซ้าย' || side === 'ซ') return 'adjust-deflection-left';
  if (side === 'ขวา' || side === 'ข') return 'adjust-deflection-right';
  return '';
}

function isNoDeflectionCorrection(value) {
  const text = String(value ?? '').trim();
  return text === NO_DEFLECTION_CORRECTION || text === DEFLECTION_NO_CORRECTION_VALUE;
}

function normalizeCorrectionDeflectionForSave(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  if (isNoDeflectionCorrection(raw)) return DEFLECTION_NO_CORRECTION_VALUE;
  const parsed = parseDirectionalValue(raw);
  if (!parsed) return null;
  if (parsed.value === 0) return DEFLECTION_NO_CORRECTION_VALUE;
  return `${parsed.side} ${parsed.value}`;
}

function computeDeflectionCorrection(side, value, otFactor) {
  const numericValue = Number(value);
  const numericFactor = Number(otFactor);
  if (!Number.isFinite(numericValue) || !Number.isFinite(numericFactor)) return '';
  if (!side || numericValue === 0 || numericFactor === 0) return '';
  const roundedCorrection = roundHalfToEven(numericValue * numericFactor, DEFLECTION_CORRECTION_ROUND_STEP);
  if (roundedCorrection == null || roundedCorrection === 0) return '';
  return `${getOppositeDeflectionSide(side)} ${Math.abs(roundedCorrection)}`;
}

function computeOtFactor(distanceMeters) {
  const numericDistance = Number(distanceMeters);
  if (!Number.isFinite(numericDistance)) return null;
  const rounded = roundHalfToEven(numericDistance / 1000, 0.1);
  return rounded == null ? null : Number(rounded.toFixed(1));
}

function formatOtFactor(distanceMeters) {
  const factor = computeOtFactor(distanceMeters);
  if (factor == null) return '';
  return Number.isInteger(factor)
    ? String(factor)
    : factor.toFixed(1).replace(/\.0$/, '');
}

function signedDeflectionValue(side, value) {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  if (raw === '-' || raw === '—') return 0;
  const numericValue = Number(raw);
  if (!Number.isFinite(numericValue)) return null;
  if (numericValue === 0) return 0;
  if (side === 'ซ้าย') return -Math.abs(numericValue);
  if (side === 'ขวา') return Math.abs(numericValue);
  return null;
}

function parseExplicitRecordEvidenceDeflection(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  const numericValue = Number(raw);
  return Number.isFinite(numericValue) ? numericValue : null;
}

function signedRecordEvidenceDeflectionValue(side, value) {
  const numericValue = parseExplicitRecordEvidenceDeflection(value);
  if (numericValue == null) return null;
  if (numericValue === 0) return 0;
  if (side === 'ซ้าย') return Math.abs(numericValue);
  if (side === 'ขวา') return -Math.abs(numericValue);
  return null;
}

function parseDirectionalValue(value) {
  const match = String(value ?? '').trim().match(/^(ซ้าย|ขวา|ซ|ข|เพิ่ม|ลด|หน้า|หลัง)\s*(-?\d+(?:\.\d+)?)/);
  if (!match) return null;
  const numericValue = Number(match[2]);
  if (!Number.isFinite(numericValue)) return null;
  const sideMap = { ซ: 'ซ้าย', ข: 'ขวา' };
  return {
    side: sideMap[match[1]] || match[1],
    value: Math.abs(numericValue),
  };
}

function getCrosshairPlotLateral(row) {
  const observed = signedDeflectionValue(row?.observedDeflectionSide, row?.observedDeflection);
  if (observed != null) return observed;

  const correction = parseDirectionalValue(row?.correctionDeflection);
  if (!correction || correction.value === 0) return null;
  if (correction.side === 'ขวา') return -correction.value;
  if (correction.side === 'ซ้าย') return correction.value;
  return null;
}

function getCompressedRangeVisual(value) {
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue) || numericValue <= 0) return 0;
  return Math.min(38, Math.max(7, Math.sqrt(numericValue / 400) * 34));
}

function getCrosshairPlotRange(row) {
  const explicitSide = row?.correctionRangeSide || '';
  const correctionValue = Number(row?.correctionRangeValue);
  if (explicitSide && Number.isFinite(correctionValue) && correctionValue > 0) {
    const visualMagnitude = getCompressedRangeVisual(correctionValue);
    if (explicitSide === 'ลด') return visualMagnitude;
    if (explicitSide === 'เพิ่ม') return -visualMagnitude;
  }

  return null;
}

function hasCrosshairPlotRangeCorrection(row) {
  return getCrosshairPlotRange(row) != null;
}

function buildCrosshairPlotPoint(row, { key, kind, label, referencePhase, rangeSource = null }) {
  const fireType = row?.fireType || 'ปรับการยิง';
  if (fireType === 'ยิงซ้ำ' || fireType === 'จบภารกิจ') return null;
  if ((referencePhase || normalizeFuzePhase(row?.fuzeType)) !== 'quick') return null;

  const lateralMil = getCrosshairPlotLateral(row);
  const rangeVisual = getCrosshairPlotRange(rangeSource || row);
  if (lateralMil == null && rangeVisual == null) return null;

  const deflectionText = lateralMil == null || lateralMil === 0
    ? 'ทางทิศ ตรงแนว'
    : `ทางทิศ ${lateralMil < 0 ? 'ซ้าย' : 'ขวา'} ${Math.abs(lateralMil)} mil`;
  const rangeText = rangeVisual == null || rangeVisual === 0
    ? 'ทางระยะ เป้าหมาย'
    : `ทางระยะ ${rangeVisual > 0 ? 'หลัง' : 'หน้า'}`;

  return {
    key,
    kind,
    label: String(label),
    lateralMil: lateralMil ?? 0,
    rangeVisual: rangeVisual ?? 0,
    title: `นัด ${label}: ${rangeText}, ${deflectionText}`,
  };
}

function normalizeExplosionPlots(plots) {
  if (!Array.isArray(plots)) return [];
  return plots.map((point, index) => {
    const lateralMil = Number(point?.lateralMil);
    const rangeMil = Number(point?.rangeMil);
    if (!Number.isFinite(lateralMil) || !Number.isFinite(rangeMil)) return null;
    return {
      id: String(point?.id || `explosion-${index + 1}`),
      lateralMil,
      rangeMil,
      createdAt: point?.createdAt || null,
    };
  }).filter(Boolean);
}

function formatExplosionPlotTitle(point, index) {
  const lateralMil = Number(point?.lateralMil) || 0;
  const rangeMil = Number(point?.rangeMil) || 0;
  const rangeText = rangeMil === 0
    ? 'เป้าหมาย'
    : `${rangeMil > 0 ? 'หลัง' : 'หน้า'} ${Math.abs(rangeMil)} mil`;
  const deflectionText = lateralMil === 0
    ? 'ตรงแนว'
    : `${lateralMil < 0 ? 'ซ้าย' : 'ขวา'} ${Math.abs(lateralMil)} mil`;
  return `จุดระเบิด X${index + 1}: ทางระยะ ${rangeText}, ทางทิศ ${deflectionText}`;
}

function formatSignedDeflection(side, value) {
  const numericValue = parseExplicitRecordEvidenceDeflection(value);
  if (numericValue == null) return '—';
  if (numericValue === 0) return '0';
  if (!side) return '—';
  return `${side} ${Math.abs(numericValue)}`;
}

function formatShortSignedDeflection(side, value) {
  const numericValue = parseExplicitRecordEvidenceDeflection(value);
  if (numericValue == null) return '—';
  if (numericValue === 0) return '0';
  if (!side) return '—';
  return `${side === 'ซ้าย' ? 'ซ' : 'ข'} ${Math.abs(numericValue)}`;
}

function formatRecordEvidenceNumber(value) {
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) return '—';
  if (numericValue === 0) return '0';
  const magnitude = Math.abs(numericValue);
  const text = Number.isInteger(magnitude)
    ? String(magnitude)
    : magnitude.toFixed(2).replace(/\.?0+$/, '');
  return `${numericValue < 0 ? 'ข' : 'ซ'} ${text}`;
}

function getRecordEvidenceRangeCorrection(sign, amount) {
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount === 0) {
    return { side: null, value: null, label: '—' };
  }
  const side = sign === '-' ? 'ลด' : 'เพิ่ม';
  return { side, value: numericAmount, label: `${side} ${numericAmount}` };
}

function getRecordEvidenceConsiderationCount(record) {
  return getRecordEvidenceConsiderationCountShared(record);
}

function computeRecordEvidenceDeflection(records, selectedKeys, otFactor) {
  return computeRecordEvidenceDeflectionShared(records, selectedKeys, otFactor);
}

function formatRecordEvidencePlainNumber(value) {
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) return '—';
  if (numericValue === 0) return '0';
  return Number.isInteger(numericValue)
    ? String(numericValue)
    : numericValue.toFixed(2).replace(/\.?0+$/, '');
}

function roundToNearestFive(value) {
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) return null;
  const rounded = Math.sign(numericValue) * Math.round(Math.abs(numericValue) / 5) * 5;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function getTimeShotValue(record, shotDrafts) {
  const draft = shotDrafts[record.key] || {};
  return {
    type: draft.type ?? record.defaultType ?? '',
    value: draft.value ?? record.defaultValue ?? '',
  };
}

function formatTimeShotDisplay(type, value) {
  if (type === 'ท') return 'กระทบแตก';
  if (type === 'อ') return value === '' || value == null ? 'แตกอากาศ —' : `แตกอากาศ ${value}`;
  return 'รอใส่';
}

function computeRecordEvidenceTimeBurst(records, selectedKeys, shotDrafts, conditionKey, otFactor) {
  const condition = RECORD_EVIDENCE_TIME_CONDITIONS.find((item) => item.key === conditionKey) || null;
  const selectedRecords = records
    .filter((record) => selectedKeys.includes(record.key))
    .map((record) => ({ ...record, ...getTimeShotValue(record, shotDrafts) }));
  const airRecords = selectedRecords.filter((record) => (
    record.type === 'อ'
    && Number.isFinite(Number(record.value))
  ));
  const impactRecords = selectedRecords.filter((record) => record.type === 'ท');
  const invalidRecords = selectedRecords.filter((record) => (
    record.type !== 'ท'
    && !(record.type === 'อ' && Number.isFinite(Number(record.value)))
  ));
  const baseResult = {
    valid: false,
    label: '—',
    correctionBurst: '—',
    correctionBurstDirection: '',
    condition,
    selectedCount: selectedRecords.length,
    airCount: airRecords.length,
    impactCount: impactRecords.length,
    sumDisplay: '—',
    quotientDisplay: '—',
    productDisplay: '—',
    adjustedDisplay: '—',
    roundedDisplay: '—',
  };

  if (!condition) {
    return baseResult;
  }
  if (condition.mode === 'none') {
    return { ...baseResult, valid: true };
  }
  if (condition.mode === 'fixed-up') {
    const correctionLabel = `สูงขึ้น ${condition.correctionValue}`;
    return {
      ...baseResult,
      valid: true,
      label: correctionLabel,
      correctionBurst: correctionLabel,
      correctionBurstDirection: 'สูงขึ้น',
      roundedDisplay: correctionLabel,
    };
  }

  if (selectedRecords.length !== RECORD_EVIDENCE_DENOMINATOR || invalidRecords.length > 0) {
    return baseResult;
  }
  if (airRecords.length !== condition.air || impactRecords.length !== condition.impact) {
    return baseResult;
  }

  const numericFactor = Number(otFactor);
  if (!Number.isFinite(numericFactor)) return baseResult;
  const sum = airRecords.reduce((total, record) => total + Number(record.value), 0);
  const quotient = sum / RECORD_EVIDENCE_DENOMINATOR;
  const product = quotient * numericFactor;
  const adjusted = product - 20;
  const rounded = roundToNearestFive(adjusted);
  if (rounded == null) return baseResult;
  const magnitude = Math.abs(rounded);
  const direction = rounded > 0 ? 'ต่ำลง' : rounded < 0 ? 'สูงขึ้น' : '';
  const label = direction ? `${direction} ${magnitude}` : '—';
  return {
    ...baseResult,
    valid: true,
    label,
    correctionBurst: label,
    correctionBurstDirection: direction,
    sumDisplay: String(sum),
    quotientDisplay: formatRecordEvidencePlainNumber(quotient),
    productDisplay: formatRecordEvidencePlainNumber(product),
    adjustedDisplay: formatRecordEvidencePlainNumber(adjusted),
    roundedDisplay: label,
  };
}

function formatCorrectionRangeDisplay(observedRangeSide, correctionRangeValue, correctionRangeSide = '') {
  if (correctionRangeSide) {
    if (correctionRangeValue == null || correctionRangeValue === '' || Number(correctionRangeValue) === 0) return '—';
    return `${correctionRangeSide} ${correctionRangeValue}`;
  }
  if (isNoRangeCorrection(observedRangeSide)) return '—';
  if (correctionRangeValue == null || correctionRangeValue === '') return '—';
  const side = getCorrectionRangeWord(observedRangeSide);
  if (!side) return '—';
  return `${side} ${correctionRangeValue}`;
}

function formatBurstObservationDisplay(type, value) {
  if (type === 'ท') return 'ท';
  if (type === 'อ') return value ? `อ ${value}` : 'อ';
  return '—';
}

function computeBurstCorrection(type, value, otFactor, direction = 'สูงขึ้น') {
  if (type === 'ท') return `${direction} 40`;
  if (type === 'อ') {
    const numericValue = Number(value);
    const numericFactor = Number(otFactor);
    if (!Number.isFinite(numericValue) || !Number.isFinite(numericFactor)) return '—';
    return `${direction} ${Math.round(numericValue * numericFactor)}`;
  }
  return '—';
}

function computeBurstCorrectionMagnitude(type, value, otFactor) {
  if (type === 'ท') return 40;
  if (type === 'อ') {
    const numericValue = Number(value);
    const numericFactor = Number(otFactor);
    if (!Number.isFinite(numericValue) || !Number.isFinite(numericFactor)) return null;
    return Math.round(numericValue * numericFactor);
  }
  return null;
}

function isAdjustmentMission(warningOrder) {
  const normalized = String(warningOrder || '').trim().toUpperCase();
  return normalized.includes('ADJUST');
}

function isFireForEffectMission(warningOrder) {
  const normalized = String(warningOrder || '').trim().toUpperCase();
  return (
    normalized.includes('FIRE FOR EFFECT')
    || normalized.includes('ขอยิงหาผล')
    || normalized.includes('ยิงหาผล')
  );
}

function isEmptyTpq36AdjustmentRow(row) {
  if (!row) return true;
  if (row.fireType === 'ยิงซ้ำ' || row.fireType === 'จบภารกิจ') return false;
  return !String(row.burstEasting || '').trim()
    && !String(row.burstNorthing || '').trim()
    && !String(row.burstAltitude || '').trim();
}

function resolveMissionAdjustFireMethod(mission) {
  return resolveAdjustFireMethodForMission(mission);
}

function resolveMissionFiringUnit(mission, scenario) {
  const unitId = mission?.cff?.firingUnit?.id;
  if (unitId) {
    const scenarioUnit = (scenario?.firingUnits || []).find((unit) => String(unit.id) === String(unitId));
    if (scenarioUnit) return scenarioUnit;
  }
  return mission?.cff?.firingUnit || null;
}

function getFireForEffectGunCount(mission, scenario) {
  if (!isFireForEffectMission(mission?.cff?.warningOrder)) return 1;
  const firingUnit = resolveMissionFiringUnit(mission, scenario);
  const gunCount = Number(firingUnit?.gunCount);
  if (mission?.fireOrder?.unitToFire) {
    return getUnitToFireGunCount(mission.fireOrder.unitToFire, {
      batteryGunCount: Number.isFinite(gunCount) && gunCount > 0 ? gunCount : null,
    });
  }
  return Number.isFinite(gunCount) && gunCount > 0 ? gunCount : 4;
}

function getFireForEffectRoundDisplay(value, mission, scenario) {
  const roundsPerGun = normalizeShotCount(value);
  return roundsPerGun * getFireForEffectGunCount(mission, scenario);
}

function extractChargeLabel(value) {
  const text = String(value || '').trim();
  if (!text) return '—';
  return extractChargeValue(text) || text.replace(/^(CHG|บจ\.?)\s*/i, '').trim();
}

function isAdjustFireWarningOrder(value) {
  return String(value || '').trim().toUpperCase() === 'ADJUST FIRE';
}

function formatFiringSheetOption(sheet, mission) {
  const cells = sheet?.cellValues || {};
  const fireOrder = sheet?.fireOrder || mission?.fireOrder || {};
  const cff = mission?.cff || {};
  const dtg = formatDtgStamp(sheet?.dtg || cells[354]) || 'NO DATE';
  const firingUnit = cells[352] || formatFiringUnitName(cff.firingUnit, 'FU—');
  const missionType = formatWarningOrderAbbr(cells[6] || cff.warningOrder) || '—';
  const useAdjustingElement = fireOrder.adjustingElementApplicable !== false && isAdjustFireWarningOrder(cff.warningOrder);
  const charge = extractChargeLabel(cells[100] || cells[98] || (useAdjustingElement ? fireOrder.lotChgAdj : '') || fireOrder.lotChgEffect);
  const projectile = formatProjectileLabel(
    cells[96] || (useAdjustingElement ? fireOrder.projectileAdj : '') || fireOrder.projectileEffect || cff.projectile,
  ) || 'กส.—';
  const fuze = formatFuzeLabel(cells[102] || (useAdjustingElement ? fireOrder.fuzeAdj : '') || fireOrder.fuzeEffect || cff.fuze) || 'ชนวน—';
  return `${dtg} · ${firingUnit} · ${missionType} · บจ. ${charge} · ${projectile}/${fuze}`;
}

function formatDeletedCounts(counts = {}) {
  const parts = [
    ['rounds', 'records'],
    ['firingSheets', 'worksheets'],
    ['missionFiringPointSetups', 'setups'],
    ['metCorrectionRecords', 'met'],
  ]
    .map(([key, label]) => {
      const value = Number(counts?.[key]) || 0;
      return value > 0 ? `${label} ${value}` : '';
    })
    .filter(Boolean);
  return parts.length ? ` (${parts.join(', ')})` : '';
}

function buildCffEditForm(mission) {
  return {
    firingUnitId: mission?.cff?.firingUnit?.id || '',
    destinationId: mission?.cff?.destination?.id || '',
    observerId: mission?.cff?.observer?.id || '',
    warningOrder: mission?.cff?.warningOrder || '',
    locMethod: mission?.cff?.locMethod || 'grid',
    gridEasting: mission?.cff?.targetEasting ?? '',
    gridNorthing: mission?.cff?.targetNorthing ?? '',
    polarDir: mission?.cff?.polarDir ?? '',
    polarDist: mission?.cff?.polarDist ?? '',
    polarUD: mission?.cff?.polarUD || 'U',
    polarUDVal: mission?.cff?.polarUDVal ?? '',
    shiftKP: mission?.cff?.shiftKP || '',
    shiftDir: mission?.cff?.shiftObserverDir ?? mission?.cff?.shiftDir ?? '',
    shiftLR: mission?.cff?.shiftLR || 'L',
    shiftLRVal: mission?.cff?.shiftLRVal ?? '',
    shiftPlusMinus: mission?.cff?.shiftPlusMinus || '+',
    shiftRangeVal: mission?.cff?.shiftRangeVal ?? '',
    shiftUD: mission?.cff?.shiftUD || 'U',
    shiftUDVal: mission?.cff?.shiftUDVal ?? '',
    targetDescription: mission?.cff?.targetDescription || '',
    targetAltitude: mission?.cff?.targetAltitude ?? '',
    size: mission?.cff?.size || '',
    projectile: mission?.cff?.projectile || '',
    fuze: mission?.cff?.fuze || '',
    methodOfFire: mission?.cff?.methodOfFire || '',
    methodOfControl: mission?.cff?.methodOfControl || '',
    dangerClose: Boolean(mission?.cff?.dangerClose),
    remarks: mission?.cff?.remarks || '',
  };
}

export function ScenarioLayout({ observerMode = false, observerMapping = null }) {
  const { user, logout } = useAuth();
  const canDeleteAdjustFireRecord = ['ADMIN', 'FDO', 'COMPUTER'].includes(user?.role);
  const {
    scenario,
    missions,
    activeMission,
    setActiveMissionId,
    onlineUsers,
    loadScenario,
    loadError,
    socket,
    connectionState,
    lastServerEvent,
    registerRefreshSource,
  } = useScenario();
  const { theme, toggle } = useTheme();
  const {
    workspacesByUserId,
    loading: fdoWorkspacesLoading,
    publishWorkspace: publishFdoWorkspace,
  } = useFdoWorkspaceMirror({ scenarioId: scenario?.id, user, socket });
  const [tab, setTab] = useState('chart');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [openModal, setOpenModal] = useState(null);
  const [targetClearConfirmation, setTargetClearConfirmation] = useState('');
  const [targetClearError, setTargetClearError] = useState('');
  const [targetClearBusy, setTargetClearBusy] = useState(false);
  const [chartModalContext, setChartModalContext] = useState(null);
  const [pendingComputeSnapshot, setPendingComputeSnapshot] = useState(null);
  const [pendingComputeMissionId, setPendingComputeMissionId] = useState('');
  const [pendingComputeInitialFocus, setPendingComputeInitialFocus] = useState(null);
  const [pendingRegistrationCorrectionSaved, setPendingRegistrationCorrectionSaved] = useState(null);
  const [pendingFiringPointEditId, setPendingFiringPointEditId] = useState(null);
  const [pendingObserverEditId, setPendingObserverEditId] = useState(null);
  const [clearingObserverCoordinateId, setClearingObserverCoordinateId] = useState('');
  const [pendingDualCreationContext, setPendingDualCreationContext] = useState(null);
  const [chartVisibility, setChartVisibility] = useState(() => normalizeChartVisibility());
  const [chartVisibilityBusyKey, setChartVisibilityBusyKey] = useState('');
  const [displayMode, setDisplayMode] = useState(() => (
    normalizeDisplayModeForRole(localStorage.getItem('fdc-display-mode'), user?.role)
  ));
  const [adminPendingCount, setAdminPendingCount] = useState(0);
  const [adminUsersRevision, setAdminUsersRevision] = useState(0);
  const effectiveDisplayMode = observerMode ? 'hub' : displayMode;
  useEffect(() => {
    if (observerMode) return;
    const allowedMode = normalizeDisplayModeForRole(displayMode, user?.role);
    if (allowedMode !== displayMode) setDisplayMode(allowedMode);
  }, [displayMode, observerMode, user?.role]);
  const refreshAdminPendingCount = useCallback(async () => {
    if (user?.role !== 'ADMIN') return;
    try {
      const { data } = await api.get('/auth/admin/users', { params: { status: 'PENDING' } });
      setAdminPendingCount(Array.isArray(data?.users) ? data.users.length : 0);
    } catch {
      // The badge is advisory; retain the last confirmed count on transient failures.
    }
  }, [user?.role]);

  useEffect(() => {
    if (user?.role !== 'ADMIN') {
      setAdminPendingCount(0);
      return undefined;
    }
    const handleAdminUsersChanged = (event = {}) => {
      if (Number.isFinite(event.pendingCount)) {
        setAdminPendingCount(Math.max(0, event.pendingCount));
      } else {
        refreshAdminPendingCount();
      }
      setAdminUsersRevision((value) => value + 1);
    };
    const handleSocketConnect = () => refreshAdminPendingCount();
    refreshAdminPendingCount();
    socket?.on('admin:users-changed', handleAdminUsersChanged);
    socket?.on('connect', handleSocketConnect);
    return () => {
      socket?.off('admin:users-changed', handleAdminUsersChanged);
      socket?.off('connect', handleSocketConnect);
    };
  }, [refreshAdminPendingCount, socket, user?.role]);

  const entityActivatorRef = useRef(null);
  const entityActivationTargets = useMemo(() => (
    effectiveDisplayMode === 'dual'
      ? [
        { id: 'dual-left', label: 'ACTIVATE LEFT PANEL' },
        { id: 'dual-right', label: 'ACTIVATE RIGHT PANEL' },
      ]
      : [{ id: 'hub', label: 'ACTIVATE IN HUB' }]
  ), [effectiveDisplayMode]);
  const handleEntityActivatorChange = useCallback((activator) => {
    entityActivatorRef.current = typeof activator === 'function' ? activator : null;
  }, []);
  const handleEntityContextActivation = useCallback(async (request) => {
    if (!entityActivatorRef.current) throw new Error('HUB context ยังไม่พร้อมใช้งาน');
    const result = await entityActivatorRef.current(request);
    setOpenModal((current) => current === 'hub-entity' ? null : current);
    return result;
  }, []);
  const [positionEditRequest, setPositionEditRequest] = useState(null);
  const [selectedCffMission, setSelectedCffMission] = useState(null);
  const [hubSummaryOpen, setHubSummaryOpen] = useState(false);
  const [cffComposerResetKey, setCffComposerResetKey] = useState(0);
  const [pendingCffWarningOrder, setPendingCffWarningOrder] = useState(DEFAULT_CFF_WARNING_ORDER);
  const [registrationMission, setRegistrationMission] = useState(null);
  const [registrationRoundContext, setRegistrationRoundContext] = useState(null);
  const [adjustmentReturnMode, setAdjustmentReturnMode] = useState(null);
  const [registrationMode, setRegistrationMode] = useState('adjust');
  const [adjustmentRows, setAdjustmentRows] = useState([]);
  const [observationRows, setObservationRows] = useState([]);
  const [suppressedObservationLabels, setSuppressedObservationLabels] = useState(() => new Set());
  const [savingObservationRowId, setSavingObservationRowId] = useState(null);
  const [editingObservationRoundId, setEditingObservationRoundId] = useState(null);
  const [savingAdjustmentRowId, setSavingAdjustmentRowId] = useState(null);
  const [savingExplosionPlots, setSavingExplosionPlots] = useState(false);
  const [optimisticExplosionPlotsByMissionId, setOptimisticExplosionPlotsByMissionId] = useState({});
  const [editingSavedRoundId, setEditingSavedRoundId] = useState(null);
  const [savingSavedRoundId, setSavingSavedRoundId] = useState(null);
  const [adjustmentBulkEditEnabled, setAdjustmentBulkEditEnabled] = useState(false);
  const [savingAdjustmentBulkEdit, setSavingAdjustmentBulkEdit] = useState(false);
  const [adjustmentOtFactorOverride, setAdjustmentOtFactorOverride] = useState('');
  const [adjustmentOtFactorManualLocked, setAdjustmentOtFactorManualLocked] = useState(false);
  const [showAdjustFireCellNumbers, setShowAdjustFireCellNumbers] = useState(false);
  const [showAdjustFireObservationPanel, setShowAdjustFireObservationPanel] = useState(false);
  const [burstModalOpen, setBurstModalOpen] = useState(false);
  const [savedRoundDrafts, setSavedRoundDrafts] = useState({});
  const [m17RecordMission, setM17RecordMission] = useState(null);
  const [m17RoundContext, setM17RoundContext] = useState(null);
  const [m17RecordRows, setM17RecordRows] = useState([]);
  const [m17SavedRoundDrafts, setM17SavedRoundDrafts] = useState({});
  const [editingM17SavedRoundId, setEditingM17SavedRoundId] = useState(null);
  const [savingM17RowId, setSavingM17RowId] = useState(null);
  const [m17RecordProjection, setM17RecordProjection] = useState(null);
  const [m17RecordProjectionLoading, setM17RecordProjectionLoading] = useState(false);
  const [m17RecordProjectionError, setM17RecordProjectionError] = useState('');
  const [tpq36RecordMission, setTpq36RecordMission] = useState(null);
  const [tpq36RoundContext, setTpq36RoundContext] = useState(null);
  const [tpq36RecordRows, setTpq36RecordRows] = useState([]);
  const [tpq36SavedRoundDrafts, setTpq36SavedRoundDrafts] = useState({});
  const [editingTpq36SavedRoundId, setEditingTpq36SavedRoundId] = useState(null);
  const [tpq36RecordProjection, setTpq36RecordProjection] = useState(null);
  const [tpq36RecordProjectionLoading, setTpq36RecordProjectionLoading] = useState(false);
  const [tpq36RecordProjectionError, setTpq36RecordProjectionError] = useState('');
  const [savingTpq36RowId, setSavingTpq36RowId] = useState(null);
  const [recordEvidenceSource, setRecordEvidenceSource] = useState(null);
  const [recordEvidenceFuze, setRecordEvidenceFuze] = useState('Q');
  const [recordEvidenceRangeSign, setRecordEvidenceRangeSign] = useState('+');
  const [recordEvidenceRangeAmount, setRecordEvidenceRangeAmount] = useState(0);
  const [recordEvidenceSelectedDeflections, setRecordEvidenceSelectedDeflections] = useState([]);
  const [recordEvidenceObservationDrafts, setRecordEvidenceObservationDrafts] = useState({});
  const [recordEvidenceSelectedTimeShots, setRecordEvidenceSelectedTimeShots] = useState([]);
  const [recordEvidenceTimeShotDrafts, setRecordEvidenceTimeShotDrafts] = useState({});
  const [recordEvidenceTimeCondition, setRecordEvidenceTimeCondition] = useState('');
  const [savingRecordEvidence, setSavingRecordEvidence] = useState(false);
  const [registrationForm, setRegistrationForm] = useState(getDefaultRegistrationForm);
  const [firingTableCharges, setFiringTableCharges] = useState([]);
  const [selectedFiringTableCharge, setSelectedFiringTableCharge] = useState(null);
  const [selectedFiringUnitId, setSelectedFiringUnitId] = useState(null);
  const [firingSheets, setFiringSheets] = useState([]);
  const [selectedFiringSheetId, setSelectedFiringSheetId] = useState(null);
  const [dualWorksheet, setDualWorksheet] = useState(null);
  const [worksheetSyncRevision, setWorksheetSyncRevision] = useState(0);
  const [showFiringSheetCellNumbers, setShowFiringSheetCellNumbers] = useState(false);
  const [showMetCorrectionCellNumbers, setShowMetCorrectionCellNumbers] = useState(false);
  const [m17WorksheetEvidence, setM17WorksheetEvidence] = useState(null);
  const [m17FiringSheetReturnMissionId, setM17FiringSheetReturnMissionId] = useState(null);
  const [pendingFireOrderComputation, setPendingFireOrderComputation] = useState(null);
  const [pendingFireOrderMissionId, setPendingFireOrderMissionId] = useState('');
  const [pendingFireOrderFiringUnitId, setPendingFireOrderFiringUnitId] = useState('');
  const [pendingFireOrderReissue, setPendingFireOrderReissue] = useState(false);
  const [pendingFireOrderPreviousExecutionId, setPendingFireOrderPreviousExecutionId] = useState('');
  const [fireSopDetail, setFireSopDetail] = useState(null);
  const [correctionDetail, setCorrectionDetail] = useState(null);
  const [registrationTransferCorrection, setRegistrationTransferCorrection] = useState(null);
  const [correctionDetailMetTab, setCorrectionDetailMetTab] = useState('subsequent');
  const [deletingFireOrder, setDeletingFireOrder] = useState(false);
  const [cancellingEndOfMissionKey, setCancellingEndOfMissionKey] = useState('');
  const [metRecords, setMetRecords] = useState([]);
  const [activeMetRecordId, setActiveMetRecordId] = useState(null);
  const [metWorkspaceMode, setMetWorkspaceMode] = useState('concurrent');
  const [metWorkspaceView, setMetWorkspaceView] = useState('list');
  const [metWorkspaceRecordId, setMetWorkspaceRecordId] = useState(null);
  const [metResetSignal, setMetResetSignal] = useState(0);
  const [editingCff, setEditingCff] = useState(false);
  const [safetySidebarGunId, setSafetySidebarGunId] = useState('');
  const [safetySidebarFiringPointId, setSafetySidebarFiringPointId] = useState('');
  const [savingCff, setSavingCff] = useState(false);
  const [cffEditForm, setCffEditForm] = useState({
    firingUnitId: '',
    destinationId: '',
    observerId: '',
    warningOrder: '',
    locMethod: 'grid',
    gridEasting: '',
    gridNorthing: '',
    polarDir: '',
    polarDist: '',
    polarUD: 'U',
    polarUDVal: '',
    shiftKP: '',
    shiftDir: '',
    shiftLR: 'L',
    shiftLRVal: '',
    shiftPlusMinus: '+',
    shiftRangeVal: '',
    shiftUD: 'U',
    shiftUDVal: '',
    targetDescription: '',
    targetAltitude: '',
    size: '',
    projectile: '',
    fuze: '',
    methodOfFire: '',
    methodOfControl: '',
    dangerClose: false,
    remarks: '',
  });
  const requestWorksheetSync = useCallback(() => {
    setWorksheetSyncRevision((value) => value + 1);
  }, []);

  useEffect(() => {
    setBurstModalOpen(false);
  }, [registrationMission?.id, registrationMode]);

  useEffect(() => {
    if (localStorage.getItem('fdc-display-mode') !== displayMode) {
      localStorage.setItem('fdc-display-mode', displayMode);
    }
  }, [displayMode]);

  useEffect(() => {
    if (openModal !== 'chart' && chartModalContext) {
      setChartModalContext(null);
    }
  }, [chartModalContext, openModal]);

  const loadChartVisibility = useCallback(async () => {
    if (!scenario?.id || !user?.id || observerMode) {
      setChartVisibility(normalizeChartVisibility());
      return;
    }
    try {
      const { data } = await api.get(`/scenarios/${scenario.id}/chart-visibility`);
      setChartVisibility(normalizeChartVisibility(data));
    } catch (error) {
      toast.error(error.response?.data?.error || 'โหลดการซ่อน Firing Chart ไม่สำเร็จ');
    }
  }, [observerMode, scenario?.id, user?.id]);

  useEffect(() => {
    loadChartVisibility();
  }, [loadChartVisibility]);

  useEffect(() => {
    if (!socket || observerMode) return undefined;
    const handleVisibilityUpdate = (payload = {}) => {
      if (String(payload.scenarioId || '') !== String(scenario?.id || '')) return;
      setChartVisibility((current) => updateChartVisibility(
        current,
        String(payload.entityType || '').toUpperCase(),
        payload.entityId,
        payload.hidden === true,
      ));
    };
    socket.on('chart-visibility:updated', handleVisibilityUpdate);
    return () => socket.off('chart-visibility:updated', handleVisibilityUpdate);
  }, [observerMode, scenario?.id, socket]);

  const hiddenHubChartEntityIds = useMemo(
    () => hiddenChartEntityIds(chartVisibility),
    [chartVisibility]
  );

  const handleSetChartEntityHidden = useCallback(async (entityType, entityId, hidden = true) => {
    if (!scenario?.id || observerMode) return false;
    const normalizedType = String(entityType || '').toUpperCase();
    const normalizedId = String(entityId || '');
    const busyKey = chartEntityKey(normalizedType, normalizedId);
    if (!busyKey || chartVisibilityBusyKey) return false;
    setChartVisibilityBusyKey(busyKey);
    setChartVisibility((current) => updateChartVisibility(current, normalizedType, normalizedId, hidden));
    try {
      await api.put(`/scenarios/${scenario.id}/chart-visibility`, {
        entityType: normalizedType,
        entityId: normalizedId,
        hidden: Boolean(hidden),
      }, { skipSilentRefresh: true });
      return true;
    } catch (error) {
      setChartVisibility((current) => updateChartVisibility(current, normalizedType, normalizedId, !hidden));
      toast.error(error.response?.data?.error || 'บันทึกการซ่อน Firing Chart ไม่สำเร็จ');
      return false;
    } finally {
      setChartVisibilityBusyKey('');
    }
  }, [chartVisibilityBusyKey, observerMode, scenario?.id]);

  const handleHideChartEntity = useCallback(async (entity) => {
    const preference = chartPreferenceFromEntity(entity);
    if (!preference) return false;
    return handleSetChartEntityHidden(preference.entityType, preference.entityId, true);
  }, [handleSetChartEntityHidden]);

  const openObserverEditor = useCallback((observerId) => {
    if (!observerId) return;
    setPendingObserverEditId(String(observerId));
    setChartModalContext(null);
    setOpenModal('hub-unit-detail');
  }, []);

  const handleClearObserverCoordinate = useCallback(async (observer) => {
    const observerId = String(observer?.id || '');
    if (!observerId || clearingObserverCoordinateId) return;
    const observerLabel = observer?.callSign || observer?.shortName || observer?.name || 'Observer';
    if (!window.confirm(`เคลียร์พิกัด ACTIVE ของ ${observerLabel} หรือไม่?\n\nรายการพิกัดเดิมจะยังถูกเก็บไว้ แต่ CFF ใหม่จะไม่มีพิกัดจนกว่าจะเลือก ACTIVE อีกครั้ง`)) return;
    setClearingObserverCoordinateId(observerId);
    try {
      await api.delete(`/observers/${observerId}/active-position`);
      toast.success(`เคลียร์พิกัด ACTIVE ของ ${observerLabel} แล้ว`);
      await loadScenario({ source: 'observer-active-position-cleared', entityType: 'OBSERVER', entityId: observerId }, { immediate: true });
    } catch (error) {
      toast.error(error.response?.data?.error || 'เคลียร์พิกัด Observer ไม่สำเร็จ');
    } finally {
      setClearingObserverCoordinateId('');
    }
  }, [clearingObserverCoordinateId, loadScenario]);

  const resetCffModalState = useCallback(() => {
    setHubSummaryOpen(false);
    setSelectedCffMission(null);
    setEditingCff(false);
    setSavingCff(false);
  }, []);

  const openCffRecheck = useCallback(() => {
    resetCffModalState();
    setPendingCffWarningOrder(DEFAULT_CFF_WARNING_ORDER);
    setOpenModal('cff-recheck');
  }, [resetCffModalState]);

  const closeCffRecheck = useCallback(() => {
    setOpenModal(null);
    setPendingCffWarningOrder(DEFAULT_CFF_WARNING_ORDER);
  }, []);

  const handleSelectCffWarningOrder = useCallback((warningOrder) => {
    setPendingCffWarningOrder(warningOrder);
    setCffComposerResetKey((value) => value + 1);
    setOpenModal('cff');
  }, []);

  const closeCffModal = useCallback(() => {
    setOpenModal(null);
    setPendingCffWarningOrder(DEFAULT_CFF_WARNING_ORDER);
  }, []);

  const handleSaveMetRecord = useCallback(async (record) => {
    if (!scenario?.id) return;
    const isUpdate = metRecords.some(r => r.id === record.id);
    const existingRecord = metRecords.find(r => r.id === record.id) || null;
    const existingSequence = existingRecord?.computeMeta?.metSequence
      ?? record.computeMeta?.metSequence
      ?? (isUpdate ? getMetRecordSequence(metRecords, record.mode, record.id) : null);
    const nextSequence = isUpdate
      ? existingSequence
      : (sortMetRecordsByCreated(metRecords.filter(r => r.mode === record.mode)).length + 1);
    const nextComputeMeta = {
      ...(record.computeMeta || {}),
      metSequence: nextSequence,
      metName: nextSequence ? `${record.mode === 'metVE' ? 'MET+VE' : record.mode === 'subsequent' ? 'SUB' : 'CONC'} #${nextSequence}` : record.computeMeta?.metName,
    };
    const payload = {
      mode: record.mode,
      metDtg: formatDtgStamp(record.metDtg || record.savedAt || new Date()) || null,
      regLabel: record.regLabel ?? null,
      batteryName: record.batteryName ?? null,
      avgMvv: record.avgMvv ?? null,
      computeResult: record.computeResult,
      computeMeta: nextComputeMeta,
    };
    try {
      if (isUpdate) {
        const { data } = await api.put(`/scenarios/${scenario.id}/met-records/${record.id}`, payload);
        setMetRecords(prev => prev.map(r => r.id === data.id ? data : r));
        return data;
      } else {
        const { data } = await api.post(`/scenarios/${scenario.id}/met-records`, payload);
        setMetRecords(prev => (
          prev.some(r => r.id === data.id)
            ? prev.map(r => r.id === data.id ? data : r)
            : [data, ...prev]
        ));
        setActiveMetRecordId(data.id);
        return data;
      }
    } catch (error) {
      throw error;
    }
  }, [scenario?.id, metRecords]);

  const handleDeleteMetRecord = useCallback(async (id) => {
    if (!scenario?.id) return;
    try {
      await api.delete(`/scenarios/${scenario.id}/met-records/${id}`);
      setMetRecords(prev => prev.filter(r => r.id !== id));
      setActiveMetRecordId(cur => cur === id ? null : cur);
      setMetWorkspaceRecordId(cur => cur === id ? null : cur);
      setMetWorkspaceView(cur => (metWorkspaceRecordId === id && cur === 'view') ? 'list' : cur);
    } catch (error) {
      const refCount = Array.isArray(error.response?.data?.referencedBy)
        ? error.response.data.referencedBy.length
        : 0;
      const suffix = refCount ? ` (${refCount} references)` : '';
      toast.error(`${error.response?.data?.error || 'ลบ Met Record ไม่สำเร็จ'}${suffix}`);
    }
  }, [metWorkspaceRecordId, scenario?.id]);

  const handleSaveMetRecordComment = useCallback(async (record, comment) => {
    if (!scenario?.id || !record?.id) return null;
    const nextComputeMeta = {
      ...(record.computeMeta || {}),
      comment,
    };
    const payload = {
      mode: record.mode,
      metDtg: record.metDtg ?? null,
      regLabel: record.regLabel ?? null,
      batteryName: record.batteryName ?? null,
      avgMvv: record.avgMvv ?? null,
      computeResult: record.computeResult,
      computeMeta: nextComputeMeta,
    };
    try {
      const { data } = await api.put(`/scenarios/${scenario.id}/met-records/${record.id}`, payload);
      setMetRecords(prev => prev.map(r => r.id === data.id ? data : r));
      toast.success('บันทึก Comment แล้ว');
      return data;
    } catch (error) {
      toast.error(error.response?.data?.error || 'บันทึก Comment ไม่สำเร็จ');
      return null;
    }
  }, [scenario?.id]);

  const resolveRecordRoundContext = useCallback((mission, context = {}) => {
    const normalized = normalizeMissionRoundContext({
      firingUnitId: context?.firingUnitId || getFireOrderFiringUnitId(mission?.fireOrder || {}),
      firingPointId: context?.firingPointId || getFireOrderFiringPointId(mission?.fireOrder || {}),
      firingUnitLabel: context?.firingUnitLabel,
      firingPointLabel: context?.firingPointLabel,
    });
    const unit = (scenario?.firingUnits || []).find((item) => String(item.id) === normalized.firingUnitId);
    const point = (scenario?.firingPoints || []).find((item) => String(item.id) === normalized.firingPointId);
    return {
      ...normalized,
      firingUnitLabel: normalized.firingUnitLabel || formatFiringUnitName(unit) || normalized.firingUnitId,
      firingPointLabel: normalized.firingPointLabel || point?.name || normalized.firingPointId,
    };
  }, [scenario?.firingPoints, scenario?.firingUnits]);

  const resetRegistrationState = useCallback((nextMission = null, nextContext = null) => {
    setRegistrationMission(nextMission);
    setRegistrationRoundContext(nextMission ? nextContext : null);
    setRegistrationMode('adjust');
    setAdjustmentRows([]);
    setObservationRows([]);
    setSuppressedObservationLabels(new Set());
    setSavingObservationRowId(null);
    setEditingObservationRoundId(null);
    setEditingSavedRoundId(null);
    setSavingSavedRoundId(null);
    setAdjustmentBulkEditEnabled(false);
    setSavingAdjustmentBulkEdit(false);
    setAdjustmentOtFactorOverride('');
    setAdjustmentOtFactorManualLocked(false);
    setShowAdjustFireCellNumbers(false);
    setShowAdjustFireObservationPanel(false);
    setBurstModalOpen(false);
    setSavedRoundDrafts({});
    setRecordEvidenceSource(null);
    setRecordEvidenceFuze('Q');
    setRecordEvidenceRangeSign('+');
    setRecordEvidenceRangeAmount(0);
    setRecordEvidenceSelectedDeflections([]);
    setRecordEvidenceSelectedTimeShots([]);
    setRecordEvidenceTimeShotDrafts({});
    setRecordEvidenceTimeCondition('');
    setSavingRecordEvidence(false);
    setRegistrationForm(getDefaultRegistrationForm());
  }, []);

  const resetM17RecordState = useCallback((nextMission = null, nextContext = null) => {
    setM17RecordMission(nextMission);
    setM17RoundContext(nextMission ? nextContext : null);
    setM17RecordRows([]);
    setM17SavedRoundDrafts({});
    setEditingM17SavedRoundId(null);
    setSavingM17RowId(null);
    setM17RecordProjection(null);
    setM17RecordProjectionError('');
    setM17RecordProjectionLoading(false);
  }, []);

  const resetTpq36RecordState = useCallback((nextMission = null, nextContext = null) => {
    setTpq36RecordMission(nextMission);
    setTpq36RoundContext(nextMission ? nextContext : null);
    setTpq36RecordRows([]);
    setTpq36SavedRoundDrafts({});
    setEditingTpq36SavedRoundId(null);
    setSavingTpq36RowId(null);
    setTpq36RecordProjection(null);
    setTpq36RecordProjectionError('');
    setTpq36RecordProjectionLoading(false);
  }, []);

  function observerCanModifyMission(mission) {
    return !observerMode || String(mission?.createdById || '') === String(user?.id || '');
  }

  function handleSelectCffMission(mission) {
    setActiveMissionId(mission.id);
    setSelectedCffMission(mission);
    setEditingCff(false);
    setCffComposerResetKey((value) => value + 1);
  }

  function handleStartAdjustment(mission, context = {}) {
    if (!observerCanModifyMission(mission)) {
      toast.error('Observer แก้ไขได้เฉพาะ CFF ที่ตัวเองสร้าง');
      return;
    }
    const roundContext = resolveRecordRoundContext(mission, context);
    if (!hasMissionRoundContext(roundContext)) {
      toast.error('กรุณาเลือก Unit และ FP ก่อนเปิดบันทึกผลการยิง');
      return;
    }
    resetCffModalState();
    resetRegistrationState(mission, roundContext);
    setOpenModal(null);
  }

  function handleStartM17Adjustment(mission, context = {}) {
    if (!observerCanModifyMission(mission)) {
      toast.error('Observer แก้ไขได้เฉพาะ CFF ที่ตัวเองสร้าง');
      return;
    }
    const roundContext = resolveRecordRoundContext(mission, context);
    if (!hasMissionRoundContext(roundContext)) {
      toast.error('กรุณาเลือก Unit และ FP ก่อนเปิดบันทึกผลการยิง');
      return;
    }
    resetCffModalState();
    resetM17RecordState(mission, roundContext);
    setOpenModal(null);
  }

  function handleStartTpq36Adjustment(mission, context = {}) {
    if (!observerCanModifyMission(mission)) {
      toast.error('Observer แก้ไขได้เฉพาะ CFF ที่ตัวเองสร้าง');
      return;
    }
    const roundContext = resolveRecordRoundContext(mission, context);
    if (!hasMissionRoundContext(roundContext)) {
      toast.error('กรุณาเลือก Unit และ FP ก่อนเปิดบันทึกผลการยิง');
      return;
    }
    resetCffModalState();
    resetTpq36RecordState(mission, roundContext);
    setTpq36RecordRows([createTpq36AdjustmentRow(2)]);
    setOpenModal(null);
  }

  function handleStartAdjustmentByMethod(mission, context = {}) {
    const method = resolveMissionAdjustFireMethod(mission);
    if (method === ADJUST_FIRE_METHOD_M17) {
      handleStartM17Adjustment(mission, context);
      return;
    }
    if (method === ADJUST_FIRE_METHOD_TPQ36) {
      handleStartTpq36Adjustment(mission, context);
      return;
    }
    handleStartAdjustment(mission, context);
  }

  function closeAdjustmentModal() {
    resetRegistrationState(null);
    if (adjustmentReturnMode) {
      setDisplayMode(adjustmentReturnMode);
      setAdjustmentReturnMode(null);
    }
  }

  function closeM17RecordModal() {
    setM17FiringSheetReturnMissionId(null);
    resetM17RecordState(null);
  }

  function closeTpq36RecordModal() {
    resetTpq36RecordState(null);
  }

  function openM17RecordFiringSheet(payload = null) {
    const returnMissionId = currentM17RecordMission?.id || m17RecordMission?.id || activeMission?.id || null;
    setM17WorksheetEvidence(normalizeM17WorksheetEvidencePayload(
      payload,
      returnMissionId,
    ));
    setM17FiringSheetReturnMissionId(returnMissionId);
    openMissionWorksheet();
  }

  function getRecordEvidenceSourceDraft(source) {
    if (!source) return null;
    if (source.kind === 'draft') {
      return adjustmentRows.find((row) => row.id === source.id) || null;
    }
    const round = (currentRegistrationMission?.rounds || []).find((item) => item.id === source.id);
    if (!round) return null;
    return savedRoundDrafts[round.id] || createSavedRoundDraft(round);
  }

  function getRecordEvidenceSavedSnapshot(sourceDraft) {
    if (!sourceDraft) {
      return {
        hasSaved: false,
        range: '—',
        deflection: '—',
        burst: '—',
      };
    }
    const range = formatCorrectionRangeDisplay(
      sourceDraft.observedRangeSide,
      sourceDraft.correctionRangeValue,
      sourceDraft.correctionRangeSide,
    );
    const deflection = isNoDeflectionCorrection(sourceDraft.correctionDeflection)
      ? '-'
      : sourceDraft.correctionDeflection || '—';
    const burst = sourceDraft.correctionBurst || '—';
    const hasRange = Boolean(sourceDraft.correctionRangeSide && sourceDraft.correctionRangeValue !== '');
    const hasDeflection = Boolean(sourceDraft.correctionDeflection);
    const hasBurst = sourceDraft.correctionBurst != null && sourceDraft.correctionBurst !== '';
    return {
      hasSaved: hasRange || hasDeflection || hasBurst,
      range,
      deflection,
      burst,
    };
  }

  function inferRecordEvidenceTimeCondition(sourceDraft) {
    if (!sourceDraft?.correctionBurst) return '';
    if (sourceDraft.correctionBurst === 'สูงขึ้น 20') return 'air1-impact3';
    if (sourceDraft.correctionBurst === 'สูงขึ้น 10') return 'air2-impact2';
    if (sourceDraft.correctionBurst === '—') return 'air3-impact1';
    return '';
  }

  function openRecordEvidenceModal(source) {
    if (source?.kind === 'saved') {
      toast.error('คำนวณหลักฐานกะกำหนดใช้กับ Record ใหม่เท่านั้น');
      return;
    }
    const sourceDraft = getRecordEvidenceSourceDraft(source);
    const savedSnapshot = getRecordEvidenceSavedSnapshot(sourceDraft);
    const fuzeMode = normalizeFuzePhase(sourceDraft?.fuzeType) === 'time' ? 'TIME' : 'Q';
    const rangeValue = Number(sourceDraft?.correctionRangeValue);
    setRecordEvidenceSource({ ...source, savedSnapshot });
    setRecordEvidenceFuze(fuzeMode);
    setRecordEvidenceRangeSign(sourceDraft?.correctionRangeSide === 'ลด' ? '-' : '+');
    setRecordEvidenceRangeAmount(Number.isFinite(rangeValue) && rangeValue > 0 ? rangeValue : 0);
    setRecordEvidenceSelectedDeflections([]);
    setRecordEvidenceSelectedTimeShots([]);
    setRecordEvidenceObservationDrafts(Object.fromEntries(
      recordEvidenceDeflectionRecords.map((record) => [record.key, {
        side: record.side || '',
        value: record.value ?? '',
      }]),
    ));
    setRecordEvidenceTimeShotDrafts(Object.fromEntries(
      recordEvidenceTimeRecords.map((record) => [record.key, {
        type: record.defaultType || '',
        value: record.defaultValue ?? '',
      }]),
    ));
    setRecordEvidenceTimeCondition(fuzeMode === 'TIME' ? inferRecordEvidenceTimeCondition(sourceDraft) : '');
  }

  function closeRecordEvidenceModal() {
    setRecordEvidenceSource(null);
  }

  function findObservationRoundByLabel(roundLabel) {
    const targetLabel = parseRoundLabel(roundLabel);
    if (targetLabel == null) return null;
    return (currentRegistrationMission?.rounds || []).find((round) => (
      getRoundRecordKind(round) === ADJUST_FIRE_RECORD_KIND_OBSERVATION
      && getObservationRoundShotNumber(round) === targetLabel
    )) || null;
  }

  function buildObservationRoundPayload(row, existingRound = null) {
    const observedDeflectionValue = normalizeObservedDeflectionForSave(row.observedDeflection);
    const burstHeightDisplay = buildBurstHeightDisplay(row.burstHeightType, row.burstHeightValue);
    const existingKind = existingRound ? getRoundRecordKind(existingRound) : ADJUST_FIRE_RECORD_KIND_OBSERVATION;
    const nextRecordKind = existingKind === ADJUST_FIRE_RECORD_KIND_CORRECTION
      ? ADJUST_FIRE_RECORD_KIND_COMBINED
      : existingKind;
    return {
      corrections: {
        ...(existingRound?.corrections || {}),
        recordKind: nextRecordKind,
        observedShotNumber: Number(row.roundsToFire) || null,
        fireType: row.fireType || existingRound?.corrections?.fireType || 'ปรับการยิง',
        burstHeightType: row.burstHeightType || null,
        burstHeightValue: row.burstHeightType === 'อ' && row.burstHeightValue !== '' ? row.burstHeightValue : null,
        burstHeight: burstHeightDisplay,
        observedRangeSide: row.observedRangeSide || null,
        observedRange: null,
        observedDeflectionSide: row.observedDeflectionSide || null,
        observedDeflection: observedDeflectionValue,
        roundLabel: row.roundsToFire || existingRound?.corrections?.roundLabel || existingRound?.ammo?.roundLabel || null,
      },
      computed: existingRound?.computed ?? null,
      ammo: {
        ...(existingRound?.ammo || {}),
        count: 0,
        shell: row.ammoType || existingRound?.ammo?.shell || null,
        fuze: row.fuzeType || existingRound?.ammo?.fuze || null,
        roundLabel: row.roundsToFire || existingRound?.ammo?.roundLabel || existingRound?.corrections?.roundLabel || null,
      },
    };
  }

  async function handleSaveObservationRow(row) {
    if (!currentRegistrationMission?.id) {
      toast.error('ไม่พบภารกิจสำหรับบันทึกผลการตรวจ');
      return;
    }
    const roundLabel = getDraftRoundLabel(row);
    if (roundLabel == null) {
      toast.error('ไม่พบเลขนัดสำหรับผลการตรวจ');
      return;
    }

    const existingRound = findObservationRoundByLabel(roundLabel);
    const payload = buildObservationRoundPayload({ ...row, roundsToFire: String(roundLabel) }, existingRound);
    setSavingObservationRowId(row.id);
    try {
      if (existingRound) {
        await api.put(`/missions/rounds/${existingRound.id}`, payload);
      } else {
        await api.post(`/missions/${currentRegistrationMission.id}/rounds`, {
          ...payload,
          firingPointId: registrationRoundContext?.firingPointId,
          firingUnitId: registrationRoundContext?.firingUnitId,
        });
      }
      setObservationRows((prev) => prev.filter((item) => item.id !== row.id));
      setSuppressedObservationLabels((prev) => {
        if (!prev.has(roundLabel)) return prev;
        const next = new Set(prev);
        next.delete(roundLabel);
        return next;
      });
      await loadScenario();
      toast.success(`บันทึกผลการตรวจนัดที่ ${roundLabel} แล้ว`);
    } catch (error) {
      toast.error(error.response?.data?.error || 'บันทึกผลการตรวจไม่ได้');
    } finally {
      setSavingObservationRowId(null);
    }
  }

  function handleEditObservationSavedRound(round) {
    setSavedRoundDrafts((prev) => {
      const next = { ...prev };
      if (
        editingObservationRoundId
        && editingObservationRoundId !== round.id
        && editingSavedRoundId !== editingObservationRoundId
        && !adjustmentBulkEditEnabled
      ) {
        delete next[editingObservationRoundId];
      }
      next[round.id] = next[round.id] || createSavedRoundDraft(round);
      return next;
    });
    setEditingObservationRoundId(round.id);
  }

  async function handleDeleteObservationRow(item) {
    if (!canDeleteAdjustFireRecord) return;
    const roundLabel = item?.label ?? item?.roundLabel ?? getDraftRoundLabel(item?.draft);
    const confirmed = window.confirm(`ลบผลการตรวจนัด ${roundLabel || '—'} ?`);
    if (!confirmed) return;

    if (item.kind !== 'saved') {
      const label = getDraftRoundLabel(item.row || item.draft);
      if (label != null) {
        setSuppressedObservationLabels((prev) => new Set(prev).add(label));
      }
      setObservationRows((prev) => prev.filter((row) => row.id !== item.id));
      toast.success('ลบผลการตรวจแล้ว');
      return;
    }

    const round = item.round;
    if (!round?.id) return;

    setSavingObservationRowId(item.id);
    try {
      const { data } = await api.delete(`/missions/rounds/${round.id}?mode=observation`);
      const worksheetSyncRequired = Boolean(data?.worksheetSyncRequired);
      await loadScenario();
      if (worksheetSyncRequired) {
        await loadFiringSheets();
        requestWorksheetSync();
      }
      setEditingObservationRoundId((prev) => (prev === round.id ? null : prev));
      setSavedRoundDrafts((prev) => {
        const next = { ...prev };
        delete next[round.id];
        return next;
      });
      toast.success('ลบผลการตรวจแล้ว');
    } catch (error) {
      toast.error(error.response?.data?.error || 'ลบผลการตรวจไม่ได้');
    } finally {
      setSavingObservationRowId(null);
    }
  }

  async function handleSaveObservationSavedRound(round) {
    const draft = savedRoundDrafts[round.id] || createSavedRoundDraft(round);
    const roundLabel = getRoundStoredLabel(round) ?? getDraftRoundLabel(draft) ?? round.roundSeq;
    if (roundLabel == null) {
      toast.error('ไม่พบเลขนัดสำหรับผลการตรวจ');
      return;
    }

    const payload = buildObservationRoundPayload({
      ...draft,
      id: round.id,
      roundsToFire: String(roundLabel),
      recordKind: getRoundRecordKind(round),
    }, round);

    setSavingObservationRowId(round.id);
    try {
      await api.put(`/missions/rounds/${round.id}`, payload);
      await loadScenario();
      setEditingObservationRoundId(null);
      setSavedRoundDrafts((prev) => {
        const next = { ...prev };
        if (editingSavedRoundId !== round.id && !adjustmentBulkEditEnabled) {
          delete next[round.id];
        }
        return next;
      });
      toast.success(`บันทึกผลการตรวจนัดที่ ${roundLabel} แล้ว`);
    } catch (error) {
      toast.error(error.response?.data?.error || 'บันทึกผลการตรวจไม่ได้');
    } finally {
      setSavingObservationRowId(null);
    }
  }

  function findCorrectionTargetByRoundLabel(roundLabel) {
    const targetLabel = parseRoundLabel(roundLabel);
    if (targetLabel == null) return null;
    const savedRound = (currentRegistrationMission?.rounds || []).find((round) => (
      isCorrectionRoundRecord(round) && getRoundStoredLabel(round) === targetLabel
    ));
    if (savedRound) {
      return { kind: 'saved', id: savedRound.id, round: savedRound };
    }
    const draftRow = adjustmentRows.find((row) => getDraftRoundLabel(row) === targetLabel);
    if (draftRow) {
      return { kind: 'draft', id: draftRow.id, row: draftRow };
    }
    return null;
  }

  function findNextCorrectionTargetForObservation(row) {
    const observedRoundLabel = getDraftRoundLabel(row);
    if (observedRoundLabel == null) return null;
    return findCorrectionTargetByRoundLabel(observedRoundLabel + 1);
  }

  function canCalculateObservationDeflection(row) {
    return false;
  }

  function handleCalculateObservationDeflection(row) {
    const roundLabel = getDraftRoundLabel(row);
    const targetRoundLabel = roundLabel == null ? null : roundLabel + 1;
    const target = findNextCorrectionTargetForObservation(row);
    if (!target) {
      toast.error('ยังไม่มี Record ผลการแก้นัดถัดไป');
      return;
    }
    const correction = computeDeflectionCorrection(
      row.observedDeflectionSide,
      row.observedDeflection,
      registrationOtFactor,
    ) || DEFLECTION_NO_CORRECTION_VALUE;

    if (target.kind === 'saved') {
      const draft = savedRoundDrafts[target.round.id] || createSavedRoundDraft(target.round);
      setSavedRoundDrafts((prev) => ({
        ...prev,
        [target.round.id]: {
          ...draft,
          correctionDeflection: correction,
        },
      }));
      setEditingSavedRoundId(target.round.id);
      toast.success(`Calculate ผลตรวจนัดที่ ${roundLabel} → แก้นัดที่ ${targetRoundLabel} แล้ว`);
      return;
    }

    setAdjustmentRows((prev) => prev.map((item) => (
      item.id === target.row.id
        ? { ...item, correctionDeflection: correction }
        : item
    )));
    toast.success(`Calculate ผลตรวจนัดที่ ${roundLabel} → แก้นัดที่ ${targetRoundLabel} แล้ว`);
  }

  async function handleSaveRecordEvidence() {
    if (!recordEvidenceSource || !currentRegistrationMission?.id) return;
    if (recordEvidenceSource.kind !== 'draft') {
      toast.error('คำนวณหลักฐานกะกำหนดใช้กับ Record ใหม่เท่านั้น');
      return;
    }
    setSavingRecordEvidence(true);
    if (recordEvidenceFuze === 'TIME') {
      const selectedSet = new Set(recordEvidenceSelectedTimeShots);
      const selectedRecords = recordEvidenceTimeRecords.filter((record) => selectedSet.has(record.key));
      const selectedValues = selectedRecords.map((record) => ({
        record,
        shot: {
          type: recordEvidenceTimeShotDrafts[record.key]?.type ?? record.defaultType ?? '',
          value: recordEvidenceTimeShotDrafts[record.key]?.value ?? record.defaultValue ?? '',
        },
      }));
      const ready = selectedValues.length === 4 && selectedValues.every(({ shot }) => (
        shot.type === 'ท' || (shot.type === 'อ' && Number.isFinite(Number(shot.value)))
      ));
      if (!ready) {
        setSavingRecordEvidence(false);
        toast.error('เลือกนัด ช.เวลา 4 นัดและกรอกผลการตรวจให้ครบ');
        return;
      }
      const airCount = selectedValues.filter(({ shot }) => shot.type === 'อ').length;
      const inferredCondition = ({ 4: 'air4', 3: 'air3-impact1', 2: 'air2-impact2', 1: 'air1-impact3' })[airCount] || '';
      const timeResult = computeRecordEvidenceTimeBurst(
        recordEvidenceTimeRecords,
        recordEvidenceSelectedTimeShots,
        recordEvidenceTimeShotDrafts,
        inferredCondition,
        registrationOtFactor,
      );
      if (!timeResult.valid) {
        setSavingRecordEvidence(false);
        toast.error('เลือกข้อมูล ช.เวลา ให้ครบตามเงื่อนไข');
        return;
      }
      try {
        await api.put(`/missions/${currentRegistrationMission.id}/observations`, {
          firingPointId: registrationRoundContext?.firingPointId,
          firingUnitId: registrationRoundContext?.firingUnitId,
          observations: selectedValues.map(({ record, shot }) => ({
            shotNumber: record.shotNumber,
            mode: 'TIME',
            shell: record.shell,
            fuze: 'TIME',
            burstHeightType: shot.type,
            burstHeightValue: shot.type === 'อ' ? shot.value : null,
          })),
        });
        setAdjustmentRows((prev) => prev.map((row) => (
          row.id === recordEvidenceSource.id ? {
            ...row,
            correctionBurst: timeResult.correctionBurst || '—',
            correctionBurstDirection: timeResult.correctionBurstDirection || '',
          } : row
        )));
        await loadScenario();
        toast.success('บันทึกหลักฐานกะกำหนดลง draft แล้ว');
        closeRecordEvidenceModal();
      } catch (error) {
        toast.error(error.response?.data?.error || 'บันทึกผลการตรวจไม่ได้');
      } finally {
        setSavingRecordEvidence(false);
      }
      return;
    }

    const selectedSet = new Set(recordEvidenceSelectedDeflections);
    const selectedRecords = recordEvidenceDeflectionRecords
      .filter((record) => selectedSet.has(record.key))
      .map((record) => {
        const draft = recordEvidenceObservationDrafts[record.key] || {};
        const side = draft.side ?? record.side ?? '';
        const value = draft.value ?? record.value ?? '';
        return {
          ...record,
          side,
          value,
          signed: signedRecordEvidenceDeflectionValue(side, value),
          display: formatSignedDeflection(side, value),
        };
      });
    if (!selectedRecords.length || selectedRecords.some((record) => !Number.isFinite(record.signed))) {
      setSavingRecordEvidence(false);
      toast.error('เลือกนัดและกรอกผลการตรวจทางทิศให้ครบ');
      return;
    }
    const rangeCorrection = getRecordEvidenceRangeCorrection(recordEvidenceRangeSign, recordEvidenceRangeAmount);
    const deflectionResult = computeRecordEvidenceDeflection(
      selectedRecords,
      recordEvidenceSelectedDeflections,
      registrationOtFactor,
    );
    const correctionDeflection = deflectionResult.label === '—' ? null : deflectionResult.label;
    const nextDraftPatch = {
      correctionDeflection: correctionDeflection || '',
      correctionRangeSide: rangeCorrection.side || '',
      correctionRangeValue: rangeCorrection.value == null ? '' : String(rangeCorrection.value),
    };

    try {
      await api.put(`/missions/${currentRegistrationMission.id}/observations`, {
        firingPointId: registrationRoundContext?.firingPointId,
        firingUnitId: registrationRoundContext?.firingUnitId,
        observations: selectedRecords.map((record) => ({
          shotNumber: record.shotNumber,
          mode: 'Q',
          shell: record.shell,
          fuze: record.fuze,
          observedDeflectionSide: Number(record.value) === 0 ? null : record.side,
          observedDeflection: Number(record.value),
        })),
      });
      setAdjustmentRows((prev) => prev.map((row) => (
        row.id === recordEvidenceSource.id ? { ...row, ...nextDraftPatch } : row
      )));
      await loadScenario();
      toast.success('บันทึกหลักฐานกะกำหนดลง draft แล้ว');
      closeRecordEvidenceModal();
    } catch (error) {
      toast.error(error.response?.data?.error || 'บันทึกผลการตรวจไม่ได้');
    } finally {
      setSavingRecordEvidence(false);
    }
  }

  async function handleSaveAdjustmentRow(row) {
    if (!currentRegistrationMission?.id) {
      toast.error('ไม่พบภารกิจสำหรับบันทึกผลการยิง');
      return;
    }

    const rowFireType = row.fireType || registrationForm.fireType;
    const isEndOfMissionRow = rowFireType === 'จบภารกิจ';
    const correctionDeflection = normalizeCorrectionDeflectionForSave(row.correctionDeflection);
    const correctionRangeValue = row.correctionRangeValue === '' ? null : Number(row.correctionRangeValue);
    const correctionRangeWord = row.correctionRangeSide || '';
    const otFactorValue = registrationOtFactor === '' ? null : Number(registrationOtFactor);

    setSavingAdjustmentRowId(row.id);
    try {
      if (isEndOfMissionRow) {
        await api.put(`/missions/${currentRegistrationMission.id}/status`, {
          status: 'END_OF_MISSION',
          firingPointId: registrationRoundContext?.firingPointId,
          firingUnitId: registrationRoundContext?.firingUnitId,
        });
      } else {
        await api.post(`/missions/${currentRegistrationMission.id}/rounds`, {
          firingPointId: registrationRoundContext?.firingPointId,
          firingUnitId: registrationRoundContext?.firingUnitId,
          corrections: {
            recordKind: row.recordKind || ADJUST_FIRE_RECORD_KIND_CORRECTION,
            fireType: rowFireType,
            burstHeightType: null,
            burstHeightValue: null,
            burstHeight: null,
            observedRangeSide: null,
            observedRange: null,
            observedDeflectionSide: null,
            observedDeflection: null,
            correctionDeflection,
            correctionRangeSide: correctionRangeWord || null,
            correctionRange: correctionRangeWord && Number.isFinite(correctionRangeValue) ? correctionRangeValue : null,
            correctionBurstDirection: row.correctionBurst ? (row.correctionBurst === '—' ? null : (row.correctionBurstDirection || 'สูงขึ้น')) : null,
            correctionBurst: row.correctionBurst || null,
            otFactor: Number.isFinite(otFactorValue) ? otFactorValue : null,
            observerDirection: registrationObserverTargetPolar?.directionMils ?? null,
            observerRange: registrationObserverTargetPolar?.distanceMeters == null
              ? null
              : expressRange10m(registrationObserverTargetPolar.distanceMeters),
            roundLabel: row.roundsToFire || null,
          },
          computed: null,
          ammo: {
            count: normalizeShotCount(row.shotsCount),
            shell: row.ammoType || null,
            fuze: row.fuzeType || null,
            roundLabel: row.roundsToFire || null,
          },
        });
      }
      await loadScenario();
      setAdjustmentRows((prev) => prev.filter((item) => item.id !== row.id));
      setRegistrationForm((prev) => ({
        ...prev,
        roundsUsed: row.roundsToFire || prev.roundsUsed,
      }));
      toast.success(`บันทึกผลการยิงนัดที่ ${row.roundsToFire || '—'} แล้ว`);
    } catch (error) {
      toast.error(error.response?.data?.error || 'บันทึกผลการยิงไม่ได้');
    } finally {
      setSavingAdjustmentRowId(null);
    }
  }

  function handleEditSavedRound(round) {
    setSavedRoundDrafts((prev) => ({
      ...prev,
      [round.id]: prev[round.id] || createSavedRoundDraft(round),
    }));
    setAdjustmentOtFactorOverride((prev) => (prev === '' ? String(registrationOtFactor || '') : prev));
    setAdjustmentOtFactorManualLocked(false);
    setEditingSavedRoundId(round.id);
  }

  function applyRoundLabelSequence(startKind, startId, startValue) {
    const savedRounds = currentRegistrationMission?.rounds || [];
    const combinedRows = [
      ...savedRounds.map((round) => ({ kind: 'saved', id: round.id, round })),
      ...adjustmentRows.map((row) => ({ kind: 'draft', id: row.id, row })),
    ];
    const startIndex = combinedRows.findIndex((item) => item.kind === startKind && item.id === startId);
    if (startIndex < 0) return;

    const firstValue = Math.max(2, Number(startValue) || 2);

    setSavedRoundDrafts((prev) => {
      const next = { ...prev };
      combinedRows.slice(startIndex).forEach((item, offset) => {
        if (item.kind !== 'saved') return;
        const draft = next[item.id] || createSavedRoundDraft(item.round);
        next[item.id] = { ...draft, roundsToFire: String(firstValue + offset) };
      });
      return next;
    });

    setAdjustmentRows((prev) => prev.map((row) => {
      const index = combinedRows.findIndex((item) => item.kind === 'draft' && item.id === row.id);
      if (index < startIndex) return row;
      return { ...row, roundsToFire: String(firstValue + (index - startIndex)) };
    }));
  }

  function buildSavedRoundUpdatePayload(round, draft) {
    const correctionDeflection = normalizeCorrectionDeflectionForSave(draft.correctionDeflection);
    const correctionRangeValue = draft.correctionRangeValue === '' ? null : Number(draft.correctionRangeValue);
    const correctionRangeWord = draft.correctionRangeSide || '';
    const otFactorValue = registrationOtFactor === '' ? null : Number(registrationOtFactor);
    const observedDeflectionValue = normalizeObservedDeflectionForSave(draft.observedDeflection);
    const burstHeightDisplay = buildBurstHeightDisplay(draft.burstHeightType, draft.burstHeightValue);
    const nextRecordKind = draft.recordKind || getRoundRecordKind(round) || ADJUST_FIRE_RECORD_KIND_CORRECTION;
    const shouldSaveObservedFields = nextRecordKind !== ADJUST_FIRE_RECORD_KIND_CORRECTION;

    return {
      corrections: {
        ...(round.corrections || {}),
        recordKind: nextRecordKind,
        fireType: draft.fireType || registrationForm.fireType,
        burstHeightType: shouldSaveObservedFields ? (draft.burstHeightType || null) : null,
        burstHeightValue: shouldSaveObservedFields && draft.burstHeightType === 'อ' && draft.burstHeightValue !== '' ? draft.burstHeightValue : null,
        burstHeight: shouldSaveObservedFields ? burstHeightDisplay : null,
        observedRangeSide: shouldSaveObservedFields ? (draft.observedRangeSide || null) : null,
        observedRange: null,
        observedDeflectionSide: shouldSaveObservedFields ? (draft.observedDeflectionSide || null) : null,
        observedDeflection: shouldSaveObservedFields ? observedDeflectionValue : null,
        correctionDeflection,
        correctionRangeSide: correctionRangeWord || null,
        correctionRange: correctionRangeWord && Number.isFinite(correctionRangeValue) ? correctionRangeValue : null,
        correctionBurstDirection: draft.correctionBurst ? (draft.correctionBurst === '—' ? null : (draft.correctionBurstDirection || 'สูงขึ้น')) : null,
        correctionBurst: draft.correctionBurst || null,
        otFactor: Number.isFinite(otFactorValue) ? otFactorValue : null,
        observerDirection: registrationObserverTargetPolar?.directionMils ?? null,
        observerRange: registrationObserverTargetPolar?.distanceMeters == null
          ? null
          : expressRange10m(registrationObserverTargetPolar.distanceMeters),
        roundLabel: draft.roundsToFire || null,
      },
      ammo: {
        ...((round.ammo) || {}),
        count: normalizeShotCount(draft.shotsCount),
        shell: draft.ammoType || null,
        fuze: draft.fuzeType || null,
        roundLabel: draft.roundsToFire || null,
      },
    };
  }

  function handleOpenAdjustmentBulkEdit() {
    const savedRounds = (currentRegistrationMission?.rounds || []).filter(isCorrectionRoundRecord);

    setSavedRoundDrafts((prev) => {
      const next = { ...prev };
      savedRounds.forEach((round) => {
        next[round.id] = next[round.id] || createSavedRoundDraft(round);
      });
      return next;
    });
    setAdjustmentOtFactorOverride((prev) => (prev === '' ? String(registrationOtFactor || '') : prev));
    setAdjustmentOtFactorManualLocked(false);
    setEditingSavedRoundId(null);
    setAdjustmentBulkEditEnabled(true);
  }

  async function handleSaveAdjustmentBulkEdit() {
    const savedRounds = (currentRegistrationMission?.rounds || []).filter(isCorrectionRoundRecord);

    const draftEntries = savedRounds.map((round) => ({
      round,
      draft: savedRoundDrafts[round.id] || createSavedRoundDraft(round),
    }));

    setSavingAdjustmentBulkEdit(true);
    setSavingSavedRoundId(ADJUST_FIRE_BULK_SAVE_ID);
    try {
      await Promise.all(draftEntries.map(({ round, draft }) => (
        api.put(`/missions/rounds/${round.id}`, buildSavedRoundUpdatePayload(round, draft))
      )));

      if (draftEntries.some(({ draft }) => (draft.fireType || registrationForm.fireType) === 'จบภารกิจ')) {
        await api.put(`/missions/${currentRegistrationMission.id}/status`, {
          status: 'END_OF_MISSION',
          firingPointId: registrationRoundContext?.firingPointId,
          firingUnitId: registrationRoundContext?.firingUnitId,
        });
      }

      await loadScenario();
      setEditingSavedRoundId(null);
      setAdjustmentBulkEditEnabled(false);
      setSavedRoundDrafts((prev) => {
        const next = { ...prev };
        draftEntries.forEach(({ round }) => {
          delete next[round.id];
        });
        return next;
      });
      toast.success(draftEntries.length ? `บันทึกทับ ${draftEntries.length} record แล้ว` : 'บันทึกค่า OT Factor สำหรับ draft แล้ว');
    } catch (error) {
      toast.error(error.response?.data?.error || 'บันทึกทับ record ไม่ได้');
    } finally {
      setSavingAdjustmentBulkEdit(false);
      setSavingSavedRoundId(null);
    }
  }

  function handleAdjustmentHeaderEditAction() {
    if (adjustmentBulkEditEnabled || editingSavedRoundId) {
      handleSaveAdjustmentBulkEdit();
      return;
    }
    handleOpenAdjustmentBulkEdit();
  }

  function handleAdjustmentOtFactorChange(value) {
    setAdjustmentOtFactorOverride(value);
    setAdjustmentOtFactorManualLocked(true);
  }

  async function handleSaveSavedRound(round) {
    const draft = savedRoundDrafts[round.id];
    if (!draft) return;

    setSavingSavedRoundId(round.id);
    try {
      await api.put(`/missions/rounds/${round.id}`, buildSavedRoundUpdatePayload(round, draft));
      await loadScenario();
      if ((draft.fireType || registrationForm.fireType) === 'จบภารกิจ') {
        await api.put(`/missions/${currentRegistrationMission.id}/status`, {
          status: 'END_OF_MISSION',
          firingPointId: registrationRoundContext?.firingPointId,
          firingUnitId: registrationRoundContext?.firingUnitId,
        });
        await loadScenario();
      }
      setEditingSavedRoundId(null);
      setSavedRoundDrafts((prev) => {
        const next = { ...prev };
        delete next[round.id];
        return next;
      });
      toast.success(`บันทึก record นัดที่ ${draft.roundsToFire || round.roundSeq} แล้ว`);
    } catch (error) {
      toast.error(error.response?.data?.error || 'บันทึก record ไม่ได้');
    } finally {
      setSavingSavedRoundId(null);
    }
  }

  async function handleDeleteSavedRound(round) {
    if (!canDeleteAdjustFireRecord) return;
    const roundLabel = round.ammo?.roundLabel || round.corrections?.roundLabel || round.roundSeq;
    const confirmed = window.confirm(
      `ลบ record นัดที่ ${roundLabel} และย้อนผลการตรวจ/FIRE/หลักฐาน Gun ตั้งแต่นัดนี้เป็นต้นไป ?`,
    );
    if (!confirmed) return;

    setSavingSavedRoundId(round.id);
    try {
      const { data } = await api.delete(`/missions/rounds/${round.id}`);
      const deletedRoundIds = Array.isArray(data?.deletedRoundIds)
        ? data.deletedRoundIds.map(String)
        : [String(round.id)];
      const deletedRoundIdSet = new Set(deletedRoundIds);
      await loadScenario();
      await loadFiringSheets();
      if (data?.worksheetSyncRequired) requestWorksheetSync();
      setEditingSavedRoundId((current) => (deletedRoundIdSet.has(String(current)) ? null : current));
      setEditingObservationRoundId((current) => (deletedRoundIdSet.has(String(current)) ? null : current));
      setSavedRoundDrafts((prev) => {
        const next = { ...prev };
        deletedRoundIds.forEach((id) => delete next[id]);
        return next;
      });
      toast.success(data?.rewoundFromShot
        ? `ลบและ sync ใหม่ตั้งแต่นัดที่ ${data.rewoundFromShot} แล้ว`
        : 'ลบ record แล้ว');
    } catch (error) {
      toast.error(error.response?.data?.error || 'ลบ record ไม่ได้');
    } finally {
      setSavingSavedRoundId(null);
    }
  }

  function handleAddM17RecordRow() {
    setM17RecordRows((prev) => {
      const savedRounds = (currentM17RecordMission?.rounds || []).map((round) =>
        parseRoundLabel(round?.ammo?.roundLabel || round?.corrections?.roundLabel || round?.roundSeq),
      );
      const draftRounds = prev.map((row) => parseRoundLabel(row.roundsToFire));
      const allRounds = [...savedRounds, ...draftRounds].filter((value) => value != null);
      const maxRound = allRounds.length ? Math.max(...allRounds) : 1;
      return [...prev, createM17AdjustmentRow(maxRound + 1)];
    });
  }

  function handleChangeM17RecordRow(rowId, patch) {
    setM17RecordRows((prev) => prev.map((row) => (
      row.id === rowId ? { ...row, ...patch } : row
    )));
  }

  function handleDeleteM17RecordRow(rowId) {
    setM17RecordRows((prev) => prev.filter((row) => row.id !== rowId));
  }

  function handleEditM17SavedRound(round) {
    setM17SavedRoundDrafts((prev) => ({
      ...prev,
      [round.id]: prev[round.id] || createSavedRoundDraft(round),
    }));
    setEditingM17SavedRoundId(round.id);
  }

  function handleCancelM17SavedRound(round) {
    setEditingM17SavedRoundId(null);
    setM17SavedRoundDrafts((prev) => {
      const next = { ...prev };
      delete next[round.id];
      return next;
    });
  }

  function handleChangeM17SavedRoundDraft(round, patch) {
    setM17SavedRoundDrafts((prev) => ({
      ...prev,
      [round.id]: {
        ...(prev[round.id] || createSavedRoundDraft(round)),
        ...patch,
      },
    }));
  }

  function buildM17RoundPayload(row, round = null) {
    const normalizedRow = normalizeM17RecordCorrectionRow(row);
    const correctionRangeValue = normalizedRow.correctionRangeValue === '' ? null : Number(normalizedRow.correctionRangeValue);
    const observerTarget = m17RecordProjection?.observerTarget || {};
    const observerRange = observerTarget.distanceMeters == null
      ? null
      : expressRange10m(observerTarget.distanceMeters);
    const existingCorrections = round?.corrections || {};
    const existingAmmo = round?.ammo || {};
    return {
      corrections: {
        ...existingCorrections,
        fireType: normalizedRow.fireType || existingCorrections.fireType || 'ปรับการยิง',
        correctionDeflection: normalizedRow.correctionDeflection || null,
        correctionRangeSide: normalizedRow.correctionRangeSide || null,
        correctionRange: normalizedRow.correctionRangeSide && Number.isFinite(correctionRangeValue) ? correctionRangeValue : null,
        otFactor: observerTarget.otFactor == null ? (existingCorrections.otFactor ?? null) : Number(observerTarget.otFactor),
        observerDirection: observerTarget.directionMils ?? existingCorrections.observerDirection ?? null,
        observerRange: observerRange ?? existingCorrections.observerRange ?? null,
        roundLabel: normalizedRow.roundsToFire || existingCorrections.roundLabel || existingAmmo.roundLabel || null,
      },
      computed: round?.computed || null,
      ammo: {
        ...existingAmmo,
        count: normalizeShotCount(normalizedRow.shotsCount),
        shell: normalizedRow.ammoType || existingAmmo.shell || null,
        fuze: normalizedRow.fuzeType || existingAmmo.fuze || null,
        roundLabel: normalizedRow.roundsToFire || existingAmmo.roundLabel || existingCorrections.roundLabel || null,
      },
    };
  }

  async function handleSaveM17RecordRow(row) {
    if (!currentM17RecordMission?.id) {
      toast.error('ไม่พบภารกิจสำหรับบันทึก M17');
      return;
    }
    if (isEmptyM17AdjustmentRow(row)) {
      toast.error('กรอกผลการแก้ก่อนบันทึก');
      return;
    }
    setSavingM17RowId(row.id);
    try {
      await api.post(`/missions/${currentM17RecordMission.id}/rounds`, {
        ...buildM17RoundPayload(row),
        firingPointId: m17RoundContext?.firingPointId,
        firingUnitId: m17RoundContext?.firingUnitId,
      });
      await loadScenario();
      setM17RecordRows((prev) => prev.filter((item) => item.id !== row.id));
      toast.success(`บันทึก M17 นัดที่ ${row.roundsToFire || '—'} แล้ว`);
    } catch (error) {
      toast.error(error.response?.data?.error || 'บันทึก M17 ไม่ได้');
    } finally {
      setSavingM17RowId(null);
    }
  }

  async function handleSaveM17EndOfMission() {
    if (!currentM17RecordMission?.id) {
      toast.error('ไม่พบภารกิจสำหรับจบภารกิจ M17');
      return;
    }
    if (hasM17EndOfMissionRecord) {
      toast.error('มี Record จบภารกิจแล้ว');
      return;
    }

    setSavingM17RowId(M17_END_OF_MISSION_SAVE_ID);
    try {
      await api.put(`/missions/${currentM17RecordMission.id}/status`, {
        status: 'END_OF_MISSION',
        firingPointId: m17RoundContext?.firingPointId,
        firingUnitId: m17RoundContext?.firingUnitId,
      });
      await loadScenario();
      toast.success('จบภารกิจ M17 แล้ว');
    } catch (error) {
      toast.error(error.response?.data?.error || 'จบภารกิจ M17 ไม่ได้');
    } finally {
      setSavingM17RowId(null);
    }
  }

  async function handleSaveM17SavedRound(round) {
    const draft = m17SavedRoundDrafts[round.id];
    if (!draft) return;
    setSavingM17RowId(round.id);
    try {
      await api.put(`/missions/rounds/${round.id}`, buildM17RoundPayload(draft, round));
      await loadScenario();
      setEditingM17SavedRoundId(null);
      setM17SavedRoundDrafts((prev) => {
        const next = { ...prev };
        delete next[round.id];
        return next;
      });
      toast.success(`บันทึก M17 linked นัดที่ ${draft.roundsToFire || round.roundSeq} แล้ว`);
    } catch (error) {
      toast.error(error.response?.data?.error || 'บันทึก M17 linked ไม่ได้');
    } finally {
      setSavingM17RowId(null);
    }
  }

  async function handleDeleteM17SavedRound(round) {
    const confirmed = window.confirm(`ลบ M17 linked record นัดที่ ${round.ammo?.roundLabel || round.roundSeq} ?`);
    if (!confirmed) return;
    setSavingM17RowId(round.id);
    try {
      const { data } = await api.delete(`/missions/rounds/${round.id}`);
      await loadScenario();
      await loadFiringSheets();
      if (data?.worksheetSyncRequired) requestWorksheetSync();
      setM17SavedRoundDrafts((prev) => {
        const next = { ...prev };
        delete next[round.id];
        return next;
      });
      setEditingM17SavedRoundId((current) => (current === round.id ? null : current));
      toast.success('ลบ M17 linked record แล้ว');
    } catch (error) {
      toast.error(error.response?.data?.error || 'ลบ M17 linked record ไม่ได้');
    } finally {
      setSavingM17RowId(null);
    }
  }

  function handleAddTpq36RecordRow() {
    setTpq36RecordRows((prev) => {
      const savedRounds = (currentTpq36RecordMission?.rounds || [])
        .filter((round) => round?.corrections?.adjustSource === 'AN_TPQ_36')
        .map((round) => parseRoundLabel(round?.ammo?.roundLabel || round?.corrections?.roundLabel || round?.roundSeq));
      const draftRounds = prev.map((row) => parseRoundLabel(row.roundsToFire));
      const allRounds = [...savedRounds, ...draftRounds].filter((value) => value != null);
      const maxRound = allRounds.length ? Math.max(...allRounds) : 1;
      return [...prev, createTpq36AdjustmentRow(maxRound + 1)];
    });
  }

  function handleChangeTpq36RecordRow(rowId, patch) {
    setTpq36RecordRows((prev) => prev.map((row) => (
      row.id === rowId ? { ...row, ...patch } : row
    )));
  }

  function handleDeleteTpq36RecordRow(rowId) {
    setTpq36RecordRows((prev) => prev.filter((row) => row.id !== rowId));
  }

  function handleEditTpq36SavedRound(row) {
    const roundId = row?.roundId;
    if (!roundId) return;
    setTpq36SavedRoundDrafts((prev) => ({
      ...prev,
      [roundId]: prev[roundId] || createTpq36SavedRoundDraft(row),
    }));
    setEditingTpq36SavedRoundId(roundId);
  }

  function handleChangeTpq36SavedRoundDraft(row, patch) {
    const roundId = row?.roundId;
    if (!roundId) return;
    setTpq36SavedRoundDrafts((prev) => ({
      ...prev,
      [roundId]: {
        ...(prev[roundId] || createTpq36SavedRoundDraft(row)),
        ...patch,
      },
    }));
  }

  function handleCancelTpq36SavedRound(row) {
    const roundId = row?.roundId;
    if (!roundId) return;
    setEditingTpq36SavedRoundId((current) => (String(current || '') === String(roundId) ? null : current));
    setTpq36SavedRoundDrafts((prev) => {
      const next = { ...prev };
      delete next[roundId];
      return next;
    });
  }

  function findTpq36ProjectionRow(row) {
    return (tpq36RecordProjection?.rows || []).find((item) => String(item.id) === String(row?.id));
  }

  async function handleSaveTpq36RecordRow(row) {
    if (!currentTpq36RecordMission?.id) {
      toast.error('ไม่พบภารกิจสำหรับบันทึก AN/TPQ-36');
      return;
    }
    if (isEmptyTpq36AdjustmentRow(row)) {
      toast.error('กรอกพิกัดตำบลระเบิดก่อนบันทึก');
      return;
    }
    const projected = findTpq36ProjectionRow(row);
    if (!projected?.savePayload) {
      toast.error(projected?.warnings?.[0] || 'คำนวณ AN/TPQ-36 ไม่ได้');
      return;
    }
    setSavingTpq36RowId(row.id);
    try {
      await api.post(`/missions/${currentTpq36RecordMission.id}/rounds`, {
        ...projected.savePayload,
        firingPointId: tpq36RoundContext?.firingPointId,
        firingUnitId: tpq36RoundContext?.firingUnitId,
      });
      if ((row.fireType || projected.fireType) === 'จบภารกิจ') {
        await api.put(`/missions/${currentTpq36RecordMission.id}/status`, {
          status: 'END_OF_MISSION',
          firingPointId: tpq36RoundContext?.firingPointId,
          firingUnitId: tpq36RoundContext?.firingUnitId,
        });
      }
      await loadScenario();
      setTpq36RecordRows((prev) => prev.filter((item) => item.id !== row.id));
      toast.success(`บันทึก AN/TPQ-36 นัดที่ ${row.roundsToFire || '—'} แล้ว`);
    } catch (error) {
      toast.error(error.response?.data?.error || 'บันทึก AN/TPQ-36 ไม่ได้');
    } finally {
      setSavingTpq36RowId(null);
    }
  }

  async function handleSaveTpq36SavedRound(row) {
    const roundId = row?.roundId;
    if (!roundId) return;
    const draft = tpq36SavedRoundDrafts[roundId] || createTpq36SavedRoundDraft(row);
    if (isEmptyTpq36AdjustmentRow(draft)) {
      toast.error('กรอกพิกัดตำบลระเบิดก่อนบันทึก');
      return;
    }
    const projected = findTpq36ProjectionRow(draft);
    if (!projected?.savePayload) {
      toast.error(projected?.warnings?.[0] || 'คำนวณ AN/TPQ-36 ไม่ได้');
      return;
    }
    setSavingTpq36RowId(roundId);
    try {
      await api.put(`/missions/rounds/${roundId}`, projected.savePayload);
      if ((draft.fireType || projected.fireType) === 'จบภารกิจ') {
        await api.put(`/missions/${currentTpq36RecordMission.id}/status`, {
          status: 'END_OF_MISSION',
          firingPointId: tpq36RoundContext?.firingPointId,
          firingUnitId: tpq36RoundContext?.firingUnitId,
        });
      }
      await loadScenario();
      setEditingTpq36SavedRoundId(null);
      setTpq36SavedRoundDrafts((prev) => {
        const next = { ...prev };
        delete next[roundId];
        return next;
      });
      toast.success(`บันทึก AN/TPQ-36 นัดที่ ${draft.roundsToFire || row.label || '—'} แล้ว`);
    } catch (error) {
      toast.error(error.response?.data?.error || 'บันทึก AN/TPQ-36 ไม่ได้');
    } finally {
      setSavingTpq36RowId(null);
    }
  }

  async function handleSaveTpq36EndOfMission() {
    if (!currentTpq36RecordMission?.id) {
      toast.error('ไม่พบภารกิจสำหรับจบภารกิจ AN/TPQ-36');
      return;
    }
    if (hasTpq36EndOfMissionRecord) {
      toast.error('มี Record จบภารกิจแล้ว');
      return;
    }
    setSavingTpq36RowId(TPQ36_END_OF_MISSION_SAVE_ID);
    try {
      await api.put(`/missions/${currentTpq36RecordMission.id}/status`, {
        status: 'END_OF_MISSION',
        firingPointId: tpq36RoundContext?.firingPointId,
        firingUnitId: tpq36RoundContext?.firingUnitId,
      });
      await loadScenario();
      toast.success('จบภารกิจ AN/TPQ-36 แล้ว');
    } catch (error) {
      toast.error(error.response?.data?.error || 'จบภารกิจ AN/TPQ-36 ไม่ได้');
    } finally {
      setSavingTpq36RowId(null);
    }
  }

  async function handleDeleteTpq36SavedRound(row) {
    const roundId = row?.roundId;
    if (!roundId) return;
    const confirmed = window.confirm(`ลบ AN/TPQ-36 record นัดที่ ${row.label || row.roundSeq || '—'} ?`);
    if (!confirmed) return;
    setSavingTpq36RowId(roundId);
    try {
      const { data } = await api.delete(`/missions/rounds/${roundId}`);
      await loadScenario();
      await loadFiringSheets();
      if (data?.worksheetSyncRequired) requestWorksheetSync();
      setEditingTpq36SavedRoundId((current) => (String(current || '') === String(roundId) ? null : current));
      setTpq36SavedRoundDrafts((prev) => {
        const next = { ...prev };
        delete next[roundId];
        return next;
      });
      toast.success('ลบ AN/TPQ-36 record แล้ว');
    } catch (error) {
      toast.error(error.response?.data?.error || 'ลบ AN/TPQ-36 record ไม่ได้');
    } finally {
      setSavingTpq36RowId(null);
    }
  }

  useEffect(() => {
    loadFiringTableCatalog().then((catalog) => {
      const grouped = buildFiringTableChargeGroups(catalog);
      setFiringTableCharges(grouped);
      setSelectedFiringTableCharge((current) => {
        if (current && grouped.some((item) => item.key === current.key)) return current;
        return grouped[0] || null;
      });
    }).catch(() => {
      setFiringTableCharges([]);
      setSelectedFiringTableCharge(null);
    });
  }, []);

  const loadMetRecords = useCallback(async () => {
    if (!scenario?.id) return;
    try {
      const { data } = await api.get(`/scenarios/${scenario.id}/met-records`);
      setMetRecords(data);
    } catch { /* silent */ }
  }, [scenario?.id]);

  useEffect(() => {
    const source = registerRefreshSource(
      'scenario-met-records',
      loadMetRecords,
      (meta) => ['met-record', 'met'].includes(meta?.entityType),
    );
    source.request({ source: 'initial' }, { immediate: true }).catch(() => {});
    return source.dispose;
  }, [loadMetRecords, registerRefreshSource]);

  const loadFiringSheets = useCallback(async () => {
    if (!activeMission?.id) { setFiringSheets([]); setSelectedFiringSheetId(null); return; }
    try {
      const { data } = await api.get(`/missions/${activeMission.id}/firing-sheets`);
      const sheets = Array.isArray(data) ? data : [];
      setFiringSheets(sheets);
      setSelectedFiringSheetId((currentId) => (
        sheets.some((sheet) => String(sheet.id) === String(currentId || ''))
          ? currentId
          : sheets[0]?.id || null
      ));
    } catch { /* Keep the open sheet visible when a background refresh fails. */ }
  }, [activeMission?.id]);

  const openTargetClearModal = useCallback(() => {
    if (user?.role !== 'ADMIN') return;
    setTargetClearConfirmation('');
    setTargetClearError('');
    setOpenModal('clear-targets');
  }, [user?.role]);

  const closeTargetClearModal = useCallback(() => {
    if (targetClearBusy) return;
    setTargetClearConfirmation('');
    setTargetClearError('');
    setOpenModal(null);
  }, [targetClearBusy]);

  const handleClearScenarioTargets = useCallback(async () => {
    if (!scenario?.id || user?.role !== 'ADMIN' || targetClearBusy) return;
    if (targetClearConfirmation.trim() !== String(scenario.name || '').trim()) {
      setTargetClearError('พิมพ์ชื่อ Scenario ให้ตรงกันก่อนยืนยัน');
      return;
    }
    setTargetClearBusy(true);
    setTargetClearError('');
    try {
      const { data } = await api.post(`/scenarios/${scenario.id}/targets/clear`, {
        confirmation: targetClearConfirmation.trim(),
      });
      setActiveMissionId(null);
      setSelectedCffMission(null);
      setHubSummaryOpen(false);
      setEditingCff(false);
      setFiringSheets([]);
      setSelectedFiringSheetId(null);
      setDualWorksheet(null);
      setPendingFireOrderMissionId('');
      setPendingFireOrderFiringUnitId('');
      setPendingFireOrderComputation(null);
      const deletedMetIds = new Set((data?.deletedMetRecordIds || []).map(String));
      if (deletedMetIds.size) {
        setMetRecords((current) => current.filter((record) => !deletedMetIds.has(String(record.id))));
      }
      setOpenModal(null);
      setTargetClearConfirmation('');
      await Promise.all([
        loadScenario({ source: 'manual', eventName: 'targets:cleared', entityType: 'scenario' }, { immediate: true }),
        loadMetRecords(),
      ]);
      const missionCount = Number(data?.summary?.missions || 0);
      const targetCount = Number(data?.summary?.targetPositions || 0);
      toast.success(`เคลียเป้าหมายแล้ว · CFF ${missionCount} · TGT ${targetCount}`);
      if (Array.isArray(data?.warnings) && data.warnings.length) {
        toast(data.warnings[0], { duration: 6500 });
      }
    } catch (error) {
      setTargetClearError(error.response?.data?.error || 'เคลียเป้าหมายไม่สำเร็จ');
    } finally {
      setTargetClearBusy(false);
    }
  }, [
    loadMetRecords,
    loadScenario,
    scenario?.id,
    scenario?.name,
    setActiveMissionId,
    targetClearBusy,
    targetClearConfirmation,
    user?.role,
  ]);

  useEffect(() => {
    const source = registerRefreshSource(
      'active-firing-sheets',
      loadFiringSheets,
      (meta) => meta?.entityType === 'firing-sheet',
    );
    source.request({ source: 'initial' }, { immediate: true }).catch(() => {});
    return source.dispose;
  }, [loadFiringSheets, registerRefreshSource]);

  useEffect(() => {
    if (!lastServerEvent?.worksheetSyncRequired) return;
    if (lastServerEvent?.missionId
      && String(lastServerEvent.missionId) !== String(activeMission?.id || '')) return;
    loadFiringSheets()
      .then(() => requestWorksheetSync())
      .catch(() => {});
  }, [activeMission?.id, lastServerEvent, loadFiringSheets, requestWorksheetSync]);

  const loadDualFiringSheets = useCallback(async (isCancelled = () => false) => {
    if (!dualWorksheet?.missionId) return;
    try {
      const { data } = await api.get(`/missions/${dualWorksheet.missionId}/firing-sheets`);
      if (isCancelled()) return;
      const sheets = Array.isArray(data) ? data : [];
      const match = findFiringSheetForRequest(sheets, {
        sheetId: dualWorksheet.sheetId,
        firingUnitId: dualWorksheet.firingUnitId,
        firingPointId: dualWorksheet.firingPointId,
        massFireGroupId: dualWorksheet.massFireGroupId,
        massFireRole: dualWorksheet.massFireRole,
        executionId: dualWorksheet.executionId,
      });
      const error = !match && dualWorksheet.massFireGroupId
        ? 'ไม่พบ Firing Sheet ภาพรวมของ Mass Fire กลุ่มนี้'
        : '';
      setDualWorksheet((current) => {
        if (current?.requestKey !== dualWorksheet.requestKey) return current;
        const selectedId = sheets.some((sheet) => String(sheet.id) === String(current.selectedId || ''))
          ? current.selectedId
          : match?.id || null;
        return { ...current, sheets, selectedId, loading: false, error };
      });
    } catch {
      if (isCancelled()) return;
      setDualWorksheet((current) => current?.requestKey === dualWorksheet.requestKey
        ? { ...current, loading: false, error: 'โหลด Firing Sheet ของ DUAL ไม่ได้' }
        : current);
      toast.error('โหลด Firing Sheet ของ DUAL ไม่ได้');
    }
  }, [
    dualWorksheet?.firingPointId,
    dualWorksheet?.firingUnitId,
    dualWorksheet?.executionId,
    dualWorksheet?.massFireGroupId,
    dualWorksheet?.massFireRole,
    dualWorksheet?.missionId,
    dualWorksheet?.requestKey,
    dualWorksheet?.sheetId,
  ]);

  useEffect(() => {
    if (!dualWorksheet?.missionId) return undefined;
    let cancelled = false;
    const source = registerRefreshSource(
      `dual-firing-sheets:${dualWorksheet.requestKey || dualWorksheet.missionId}`,
      () => loadDualFiringSheets(() => cancelled),
      (meta) => meta?.entityType === 'firing-sheet',
    );
    source.request({ source: 'initial' }, { immediate: true }).catch(() => {});
    return () => {
      cancelled = true;
      source.dispose();
    };
  }, [dualWorksheet?.missionId, dualWorksheet?.requestKey, loadDualFiringSheets, registerRefreshSource]);

  const openMissionWorksheet = useCallback((firingPointId = '') => {
    if (firingPointId && typeof firingPointId === 'object') {
      const explicitSheetId = String(firingPointId.sheetId || '');
      const missionId = String(firingPointId.missionId || '');
      const firingUnitId = String(firingPointId.firingUnitId || '');
      const pointId = String(firingPointId.firingPointId || '');
      const fireStationId = String(firingPointId.fireStationId || '');
      const executionId = String(firingPointId.executionId || '');
      const massFireGroupId = String(firingPointId.massFireGroupId || '');
      const massFireRole = String(firingPointId.massFireRole || '').toUpperCase();
      if (missionId && (explicitSheetId || pointId || massFireGroupId)) {
        const requestKey = [missionId, explicitSheetId, firingUnitId, pointId, fireStationId, executionId, massFireGroupId, massFireRole].join(':');
        setDualWorksheet({
          missionId,
          firingUnitId,
          firingPointId: pointId,
          fireStationId,
          executionId,
          sheetId: explicitSheetId,
          massFireGroupId,
          massFireRole,
          requestKey,
          readOnly: firingPointId.readOnly === true,
          allowMassFireMemberDispatch: Object.prototype.hasOwnProperty.call(firingPointId, 'allowMassFireMemberDispatch')
            ? firingPointId.allowMassFireMemberDispatch === true
            : null,
          sheets: [],
          selectedId: null,
          loading: true,
          error: '',
        });
        setOpenModal('sheet');
        return;
      }
      if (explicitSheetId) {
        setDualWorksheet(null);
        setSelectedFiringSheetId(explicitSheetId);
        setOpenModal('sheet');
        return;
      }
      return;
    }
    setDualWorksheet(null);
    const fireOrder = activeMission?.fireOrder || {};
    const pointId = String(firingPointId || getFireOrderFiringPointId(fireOrder) || '');
    const firingUnitId = getFireOrderFiringUnitId({
      computationSnapshot: fireOrder?.computationSnapshot || null,
      setupDefaults: fireOrder?.computationSetup || fireOrder?.controls || null,
      mission: null,
    });
    if (!firingUnitId || !pointId) {
      toast.error('ไม่พบ Unit + FP ของ Fire Order จึงไม่สามารถเปิด Firing Sheet ได้');
      return;
    }
    const sheet = findFiringSheetForFiringContext(firingSheets, firingUnitId, pointId, fireOrder?.executionId || '');
    if (sheet?.id) setSelectedFiringSheetId(sheet.id);
    setOpenModal('sheet');
  }, [activeMission?.fireOrder, firingSheets]);

  const activeFiringSheet = useMemo(() => {
    if (selectedFiringSheetId) {
      return firingSheets.find((sheet) => (
        String(sheet.id) === String(selectedFiringSheetId)
      )) || null;
    }
    const fireOrder = activeMission?.fireOrder || {};
    const firingPointId = getFireOrderFiringPointId(fireOrder);
    const firingUnitId = getFireOrderFiringUnitId({
      computationSnapshot: fireOrder?.computationSnapshot || null,
      setupDefaults: fireOrder?.computationSetup || fireOrder?.controls || null,
      mission: null,
    });
    return findFiringSheetForFiringContext(firingSheets, firingUnitId, firingPointId, fireOrder?.executionId || '');
  }, [activeMission?.fireOrder, firingSheets, selectedFiringSheetId]);
  const modalFiringSheets = dualWorksheet ? dualWorksheet.sheets : firingSheets;
  const modalActiveFiringSheet = dualWorksheet
    ? dualWorksheet.sheets.find((sheet) => String(sheet.id) === String(dualWorksheet.selectedId || '')) || null
    : activeFiringSheet;
  const dualMassFireSheetTabs = dualWorksheet?.massFireGroupId
    ? getMassFireFiringSheetTabs(dualWorksheet.sheets, dualWorksheet.massFireGroupId)
    : [];
  const executionSheetTabs = getFireOrderExecutionSheetTabs(modalFiringSheets, modalActiveFiringSheet);
  const modalFiringSheetReadOnly = dualWorksheet
    ? isMassFireFiringSheetReadOnly({
        sheet: modalActiveFiringSheet,
        requestReadOnly: dualWorksheet.readOnly,
        allowMemberDispatch: dualWorksheet.allowMassFireMemberDispatch,
      })
    : false;
  const canComposeObserverMessageFromModal = ['ADMIN', 'FDO', 'COMPUTER', 'HCO'].includes(
    String(user?.role || '').toUpperCase(),
  )
    && effectiveDisplayMode !== 'classic'
    && (!dualWorksheet || dualWorksheet.readOnly !== true);
  const modalFiringSheetMission = useMemo(() => {
    const sourceMission = dualWorksheet
      ? missions.find((item) => String(item.id) === String(dualWorksheet.missionId)) || null
      : activeMission || null;
    if (!sourceMission || !modalActiveFiringSheet?.fireOrder) return sourceMission;
    return {
      ...sourceMission,
      fireOrder: modalActiveFiringSheet.fireOrder,
    };
  }, [activeMission, dualWorksheet, missions, modalActiveFiringSheet?.fireOrder]);

  const openFireOrderIssue = useCallback((request = null) => {
    const isScopedRequest = request?.missionId && Object.prototype.hasOwnProperty.call(request, 'computationSnapshot');
    const computationSnapshot = isScopedRequest ? request.computationSnapshot : request;
    const selectedUnitId = request?.firingUnitId
      || computationSnapshot?.controls?.selectedFiringUnitId
      || computationSnapshot?.controls?.firingUnitId
      || '';
    setPendingFireOrderComputation(computationSnapshot);
    setPendingFireOrderMissionId(isScopedRequest ? String(request.missionId) : '');
    setPendingFireOrderFiringUnitId(String(selectedUnitId));
    setPendingFireOrderReissue(request?.reissue === true);
    setPendingFireOrderPreviousExecutionId(String(request?.previousExecutionId || ''));
    setOpenModal('fireorder');
  }, []);

  const openFireSopDetail = useCallback((mode, unitId = null) => {
    setFireSopDetail({ mode, unitId });
    setOpenModal('fire-sop-detail');
  }, []);

  const openCorrectionDetail = useCallback((detailPayload) => {
    if (!detailPayload) return;
    if (detailPayload.type === 'met') {
      const detailMode = detailPayload.record?.computeMeta?.mode || detailPayload.record?.mode || 'met';
      setCorrectionDetailMetTab(detailMode === 'subsequent' ? 'subsequent' : detailMode);
      setCorrectionDetail({
        ...detailPayload,
        relatedConcurrentRecord: detailPayload.relatedConcurrentRecord
          || resolveSourceConcurrentRecord(detailPayload.record, metRecords),
      });
    } else {
      setCorrectionDetailMetTab('subsequent');
      setCorrectionDetail(detailPayload);
    }
    setOpenModal('correction-detail');
  }, [metRecords]);

  const openRegistrationTransfer = useCallback((correction) => {
    if (!correction?.id || correction?.transferredFromCorrectionId) return;
    setRegistrationTransferCorrection(correction);
  }, []);

  const handleDeleteFireOrder = useCallback(async ({ firingPointId, missionId, confirmationMessage } = {}) => {
    const targetMissionId = missionId || activeMission?.id;
    if (!targetMissionId) return { ok: false };
    const ok = window.confirm(confirmationMessage || 'ลบคำสั่งยิงและ Worksheet ของ CFF นี้?');
    if (!ok) return { ok: false, cancelled: true };
    setDeletingFireOrder(true);
    try {
      const { data } = await api.delete(`/missions/${targetMissionId}/fire-order`, {
        params: firingPointId ? { firingPointId } : {},
      });
      const deletingActiveMission = String(targetMissionId) === String(activeMission?.id || '');
      if (deletingActiveMission) {
        setSelectedFiringSheetId(null);
        setFiringSheets([]);
      }
      await loadScenario();
      if (deletingActiveMission) await loadFiringSheets();
      await loadMetRecords();
      const deletedRoundIds = Array.isArray(data?.deletedRoundIds)
        ? data.deletedRoundIds.map((id) => String(id))
        : [];
      if (deletedRoundIds.length > 0 && deletingActiveMission) {
        const deletedRoundIdSet = new Set(deletedRoundIds);
        setEditingSavedRoundId((current) => (deletedRoundIdSet.has(String(current)) ? null : current));
        setEditingObservationRoundId((current) => (deletedRoundIdSet.has(String(current)) ? null : current));
        setEditingM17SavedRoundId((current) => (deletedRoundIdSet.has(String(current)) ? null : current));
        setEditingTpq36SavedRoundId((current) => (deletedRoundIdSet.has(String(current)) ? null : current));
        setSavingSavedRoundId((current) => (deletedRoundIdSet.has(String(current)) ? null : current));
        setSavingM17RowId((current) => (deletedRoundIdSet.has(String(current)) ? null : current));
        setSavingTpq36RowId((current) => (deletedRoundIdSet.has(String(current)) ? null : current));
        setAdjustmentBulkEditEnabled(false);
        setSavedRoundDrafts((prev) => {
          const next = { ...prev };
          deletedRoundIds.forEach((id) => {
            delete next[id];
          });
          return next;
        });
        setM17SavedRoundDrafts((prev) => {
          const next = { ...prev };
          deletedRoundIds.forEach((id) => {
            delete next[id];
          });
          return next;
        });
        setTpq36SavedRoundDrafts((prev) => {
          const next = { ...prev };
          deletedRoundIds.forEach((id) => {
            delete next[id];
          });
          return next;
        });
      }
      if (data?.worksheetSyncRequired && deletingActiveMission) requestWorksheetSync();
      toast.success(`ลบคำสั่งยิงแล้ว${formatDeletedCounts(data?.deletedCounts)}`);
      if (Array.isArray(data?.warnings) && data.warnings.length > 0) {
        toast.error(`มีรายการที่ไม่ถูกลบ: ${data.warnings.slice(0, 2).join(' | ')}${data.warnings.length > 2 ? ' ...' : ''}`);
      }
      return { ok: true, data };
    } catch (error) {
      const responseData = error.response?.data || {};
      if (responseData.code === 'MASS_FIRE_GROUP_CANCEL_REQUIRED' && responseData.groupId) {
        const cancelGroup = window.confirm(
          `คำสั่งนี้เป็น Mass Fire ${responseData.unitToFireName || ''}\n\nการยืนยันจะลบ Firing Sheet ของ LEFT, RIGHT และ HIGHER พร้อม Record of Fire, ประวัติ FIRE และหลักฐานยิงของทั้ง 2 หน่วยอย่างถาวร\n\nดำเนินการต่อหรือไม่?`,
        );
        if (!cancelGroup) return { ok: false, cancelled: true };
        try {
          const { data } = await api.delete(`/missions/${targetMissionId}/mass-fire-orders/${responseData.groupId}`);
          const deletingActiveMission = String(targetMissionId) === String(activeMission?.id || '');
          if (deletingActiveMission) {
            setSelectedFiringSheetId(null);
            setFiringSheets([]);
          }
          await loadScenario();
          if (deletingActiveMission) await loadFiringSheets();
          const sheetCount = Number(data?.deletedCounts?.firingSheets || data?.deletedFiringSheetIds?.length || 0);
          const recordCount = Number(data?.deletedCounts?.records || data?.deletedRoundIds?.length || 0);
          toast.success(`ลบ Mass Fire Firing Sheet ${sheetCount} แผ่น และ Record of Fire ${recordCount} รายการแล้ว`);
          return { ok: true, data };
        } catch (groupError) {
          toast.error(groupError.response?.data?.error || 'ยกเลิก Mass Fire ไม่ได้');
          return { ok: false, error: groupError };
        }
      }
      toast.error(error.response?.data?.error || 'ลบคำสั่งยิงไม่ได้');
      return { ok: false, error };
    } finally {
      setDeletingFireOrder(false);
    }
  }, [activeMission, loadFiringSheets, loadMetRecords, loadScenario, requestWorksheetSync]);

  const handleCancelEndOfMission = useCallback(async ({
    missionId,
    firingPointId,
    firingUnitId,
    firingPointLabel,
    firingUnitLabel,
    eomScope,
    massFireGroupId,
  } = {}) => {
    const actionKey = endOfMissionActionKey({ missionId, firingPointId, firingUnitId, massFireGroupId });
    if (!actionKey) return { ok: false };
    const isGroup = eomScope === 'GROUP' || Boolean(massFireGroupId);
    const confirmed = window.confirm(isGroup ? [
      'ยกเลิก EOM ทั้งกลุ่ม Mass Fire?',
      '',
      'ระบบจะลบสถานะจบภารกิจของทั้ง 2 หน่วยพร้อมกัน โดยคง Fire Order ผลการยิง และหลักฐานอื่นทั้งหมดไว้',
    ].join('\n') : [
      `ยกเลิก EOM ของ ${firingUnitLabel || firingUnitId} · ${firingPointLabel || firingPointId}?`,
      '',
      'ระบบจะลบเฉพาะสถานะจบภารกิจของคู่นี้ Fire Order ผลการยิง และหลักฐานอื่นจะยังคงอยู่',
    ].join('\n'));
    if (!confirmed) return { ok: false, cancelled: true };

    setCancellingEndOfMissionKey(actionKey);
    try {
      const { data } = await api.delete(`/missions/${missionId}/end-of-mission`, {
        params: { firingPointId, firingUnitId },
      });
      await loadScenario();
      if (String(missionId) === String(activeMission?.id || '')) await loadFiringSheets();
      if (data?.worksheetSyncRequired) requestWorksheetSync();
      const remaining = Number(data?.remainingEomContextCount || 0);
      if (data?.eomScope === 'GROUP') {
        toast.success(`ยกเลิก EOM ทั้งกลุ่มแล้ว · คืนสถานะเป็น ${data?.status || 'PENDING'}`);
      } else if (remaining > 0) {
        toast.success(`ยกเลิก EOM ของคู่นี้แล้ว · ยังมี EOM อีก ${remaining} คู่`);
      } else {
        toast.success(`ยกเลิก EOM แล้ว · คืนสถานะเป็น ${data?.status || 'PENDING'}`);
      }
      return { ok: true, data };
    } catch (error) {
      if (error?.response?.status === 409) await loadScenario();
      toast.error(error?.response?.data?.error || 'ยกเลิก EOM ไม่สำเร็จ');
      return { ok: false, error };
    } finally {
      setCancellingEndOfMissionKey((current) => (current === actionKey ? '' : current));
    }
  }, [activeMission?.id, loadFiringSheets, loadScenario, requestWorksheetSync]);

  useEffect(() => {
    if (!socket) return;
    const onSaved = (record) => setMetRecords(prev => [record, ...prev.filter(r => r.id !== record.id)]);
    const onUpdated = (record) => setMetRecords(prev => prev.map(r => r.id === record.id ? record : r));
    const onDeleted = ({ id }) => {
      setMetRecords(prev => prev.filter(r => r.id !== id));
      setActiveMetRecordId(cur => cur === id ? null : cur);
      setMetWorkspaceRecordId(cur => cur === id ? null : cur);
      setMetWorkspaceView(cur => (metWorkspaceRecordId === id && cur === 'view') ? 'list' : cur);
    };
    socket.on('met:record:saved', onSaved);
    socket.on('met:record:updated', onUpdated);
    socket.on('met:record:deleted', onDeleted);
    return () => {
      socket.off('met:record:saved', onSaved);
      socket.off('met:record:updated', onUpdated);
      socket.off('met:record:deleted', onDeleted);
    };
  }, [metWorkspaceRecordId, socket]);

  useEffect(() => {
    if (!selectedCffMission) return;
    if (editingCff && (hubSummaryOpen || (!observerMode && effectiveDisplayMode === 'hub'))) return;
    setCffEditForm(buildCffEditForm(selectedCffMission));
  }, [selectedCffMission, hubSummaryOpen, editingCff, observerMode, effectiveDisplayMode]);

  useEffect(() => {
    if (!selectedCffMission?.id) return;
    const nextMission = missions.find((item) => item.id === selectedCffMission.id);
    if (!nextMission) {
      if (hubSummaryOpen) toast('รายการนี้ถูกลบแล้ว');
      resetCffModalState();
      return;
    }
    const selectedMissionChanged = JSON.stringify(nextMission) !== JSON.stringify(selectedCffMission);
    if (selectedMissionChanged && editingCff) {
      setCffEditForm(buildCffEditForm(nextMission));
    }
    if (nextMission !== selectedCffMission) {
      setSelectedCffMission(nextMission);
    }
  }, [editingCff, missions, selectedCffMission, resetCffModalState, hubSummaryOpen]);

  const currentRegistrationMission = useMemo(() => {
    if (!registrationMission?.id) {
      return tab === 'registration' ? activeMission : null;
    }
    const mission = missions.find((item) => item.id === registrationMission.id) || registrationMission;
    return withScopedMissionRounds(mission, registrationRoundContext);
  }, [activeMission, missions, registrationMission, registrationRoundContext, tab]);

  const currentM17RecordMission = useMemo(() => {
    if (!m17RecordMission?.id) return null;
    const mission = missions.find((item) => item.id === m17RecordMission.id) || m17RecordMission;
    return withScopedMissionRounds(mission, m17RoundContext);
  }, [m17RecordMission, m17RoundContext, missions]);

  const currentTpq36RecordMission = useMemo(() => {
    if (!tpq36RecordMission?.id) return null;
    const mission = missions.find((item) => item.id === tpq36RecordMission.id) || tpq36RecordMission;
    return withScopedMissionRounds(mission, tpq36RoundContext);
  }, [missions, tpq36RecordMission, tpq36RoundContext]);

  const activeM17WorksheetEvidenceRows = useMemo(() => {
    if (!m17WorksheetEvidence || !activeMission?.id) return [];
    if (m17WorksheetEvidence.missionId !== activeMission.id) return [];
    return Array.isArray(m17WorksheetEvidence.rows) ? m17WorksheetEvidence.rows : [];
  }, [activeMission?.id, m17WorksheetEvidence]);

  const closeMissionWorksheetModal = useCallback(() => {
    setOpenModal(null);
    setDualWorksheet(null);
    if (!m17FiringSheetReturnMissionId) return;

    const returnMission = missions.find((item) => String(item.id) === String(m17FiringSheetReturnMissionId))
      || currentM17RecordMission
      || m17RecordMission;
    if (!currentM17RecordMission?.id && returnMission) {
      resetM17RecordState(returnMission);
    }
    setM17FiringSheetReturnMissionId(null);
  }, [
    currentM17RecordMission,
    m17FiringSheetReturnMissionId,
    m17RecordMission,
    missions,
    resetM17RecordState,
  ]);

  const m17RecordSavedRows = useMemo(() => (
    (currentM17RecordMission?.rounds || []).map((round) => ({
      round,
      draft: m17SavedRoundDrafts[round.id] || createSavedRoundDraft(round),
    }))
  ), [currentM17RecordMission?.rounds, m17SavedRoundDrafts]);

  const hasM17EndOfMissionRecord = useMemo(() => (
    [
      ...(m17RecordSavedRows || []).map((item) => item.draft),
      ...(m17RecordRows || []),
    ].some((row) => row?.fireType === 'จบภารกิจ')
  ), [m17RecordSavedRows, m17RecordRows]);

  const hasTpq36EndOfMissionRecord = useMemo(() => (
    [
      ...((currentTpq36RecordMission?.rounds || [])
        .filter((round) => round?.corrections?.adjustSource === 'AN_TPQ_36')
        .map((round) => round?.corrections || {})),
      ...(tpq36RecordRows || []),
    ].some((row) => row?.fireType === 'จบภารกิจ')
  ), [currentTpq36RecordMission?.rounds, tpq36RecordRows]);

  const m17RecordPreviewRows = useMemo(() => {
    if (!currentM17RecordMission?.id) return [];
    const savedOverrides = (currentM17RecordMission.rounds || [])
      .map((round) => {
        const draft = m17SavedRoundDrafts[round.id];
        if (!draft) return null;
        const normalizedDraft = normalizeM17RecordCorrectionRow(draft);
        return {
          ...normalizedDraft,
          id: `m17-saved-${round.id}`,
          roundId: round.id,
          source: 'saved',
        };
      })
      .filter(Boolean);
    const draftRows = (m17RecordRows || [])
      .filter((row) => !isEmptyM17AdjustmentRow(row))
      .map((row) => ({
        ...normalizeM17RecordCorrectionRow(row),
        source: 'draft',
      }));
    return [...savedOverrides, ...draftRows];
  }, [
    currentM17RecordMission?.id,
    currentM17RecordMission?.rounds,
    m17RecordRows,
    m17SavedRoundDrafts,
  ]);

  const tpq36RecordPreviewRows = useMemo(() => {
    if (!currentTpq36RecordMission?.id) return [];
    const savedDraftRows = Object.values(tpq36SavedRoundDrafts || {});
    return [
      ...savedDraftRows,
      ...(tpq36RecordRows || []),
    ]
      .filter((row) => !isEmptyTpq36AdjustmentRow(row))
      .map((row) => ({
        id: row.id,
        source: 'draft',
        roundId: row.roundId || null,
        fireType: row.fireType || 'ปรับการยิง',
        roundLabel: row.roundsToFire || null,
        burstEasting: row.burstEasting || null,
        burstNorthing: row.burstNorthing || null,
        burstAltitude: row.burstAltitude || null,
        ammoType: row.ammoType || 'รบ.',
        fuzeType: row.fuzeType || 'Q',
        shotsCount: row.fireType === 'จบภารกิจ' ? 0 : normalizeShotCount(row.shotsCount),
      }));
  }, [currentTpq36RecordMission?.id, tpq36RecordRows, tpq36SavedRoundDrafts]);

  const currentExplosionPlots = useMemo(() => {
    const missionId = currentRegistrationMission?.id;
    if (!missionId) return [];
    const optimisticPlots = optimisticExplosionPlotsByMissionId[missionId];
    return normalizeExplosionPlots(
      optimisticPlots || currentRegistrationMission?.cff?.explosionPlots,
    );
  }, [
    currentRegistrationMission?.id,
    currentRegistrationMission?.cff?.explosionPlots,
    optimisticExplosionPlotsByMissionId,
  ]);

  const legacyM17AdjustDraftRows = useMemo(() => {
    if (
      !registrationMission?.id
      || !activeMission?.id
      || String(registrationMission.id) !== String(activeMission.id)
    ) {
      return [];
    }

    const savedOverrides = (currentRegistrationMission?.rounds || [])
      .filter(isCorrectionRoundRecord)
      .map((round) => {
        const draft = savedRoundDrafts[round.id];
        if (!draft) return null;
        return {
          ...draft,
          id: `saved-${round.id}`,
          roundId: round.id,
          source: 'saved',
        };
      })
      .filter(Boolean);

    const draftRows = (adjustmentRows || [])
      .filter((row) => (
        !isEmptyAdjustmentRow(row)
        || Boolean(row?.correctionDeflection)
        || Boolean(row?.correctionBurst)
        || Boolean(row?.correctionRangeSide)
      ))
      .map((row) => ({
        ...row,
        fireType: row.fireType || registrationForm.fireType,
        source: 'draft',
      }));

    return [...savedOverrides, ...draftRows];
  }, [
    activeMission?.id,
    adjustmentRows,
    currentRegistrationMission?.rounds,
    registrationForm.fireType,
    registrationMission?.id,
    savedRoundDrafts,
  ]);

  const m17AdjustDraftRows = useMemo(() => {
    if (
      currentM17RecordMission?.id
      && activeMission?.id
      && String(currentM17RecordMission.id) === String(activeMission.id)
    ) {
      return m17RecordPreviewRows;
    }
    return legacyM17AdjustDraftRows;
  }, [
    activeMission?.id,
    currentM17RecordMission?.id,
    legacyM17AdjustDraftRows,
    m17RecordPreviewRows,
  ]);

  const tpq36AdjustDraftRows = useMemo(() => {
    if (
      currentTpq36RecordMission?.id
      && activeMission?.id
      && String(currentTpq36RecordMission.id) === String(activeMission.id)
    ) {
      return tpq36RecordPreviewRows;
    }
    return [];
  }, [
    activeMission?.id,
    currentTpq36RecordMission?.id,
    tpq36RecordPreviewRows,
  ]);

  const m17RecordDraftSignature = useMemo(
    () => JSON.stringify(m17RecordPreviewRows),
    [m17RecordPreviewRows],
  );
  const tpq36RecordDraftSignature = useMemo(
    () => JSON.stringify(tpq36RecordPreviewRows),
    [tpq36RecordPreviewRows],
  );
  const m17RecordSavedRoundSignature = useMemo(
    () => JSON.stringify((currentM17RecordMission?.rounds || []).map((round) => [
      round?.id,
      round?.roundSeq,
      round?.corrections,
      round?.ammo,
    ])),
    [currentM17RecordMission?.rounds],
  );
  const tpq36RecordSavedRoundSignature = useMemo(
    () => JSON.stringify((currentTpq36RecordMission?.rounds || []).map((round) => [
      round?.id,
      round?.roundSeq,
      round?.corrections,
      round?.ammo,
    ])),
    [currentTpq36RecordMission?.rounds],
  );

  useEffect(() => {
    if (!currentM17RecordMission?.id) {
      setM17RecordProjection(null);
      setM17RecordProjectionError('');
      setM17RecordProjectionLoading(false);
      return undefined;
    }

    let cancelled = false;
    const timeout = setTimeout(async () => {
      setM17RecordProjectionLoading(true);
      setM17RecordProjectionError('');
      try {
        const response = m17RecordPreviewRows.length > 0
          ? await api.post(`/missions/${currentM17RecordMission.id}/m17-adjust-firing/preview`, {
              draftRows: m17RecordPreviewRows,
              firingPointId: m17RoundContext?.firingPointId,
              firingUnitId: m17RoundContext?.firingUnitId,
            })
          : await api.get(`/missions/${currentM17RecordMission.id}/m17-adjust-firing`, {
              params: {
                firingPointId: m17RoundContext?.firingPointId,
                firingUnitId: m17RoundContext?.firingUnitId,
              },
            });
        if (!cancelled) setM17RecordProjection(response.data || null);
      } catch (error) {
        if (!cancelled) {
          setM17RecordProjection(null);
          setM17RecordProjectionError(error.response?.data?.error || 'M17 Adjust projection unavailable');
        }
      } finally {
        if (!cancelled) setM17RecordProjectionLoading(false);
      }
    }, m17RecordPreviewRows.length > 0 ? 350 : 0);

    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [
    currentM17RecordMission?.id,
    m17RecordDraftSignature,
    m17RecordPreviewRows,
    m17RecordSavedRoundSignature,
    m17RoundContext?.firingPointId,
    m17RoundContext?.firingUnitId,
  ]);

  useEffect(() => {
    if (!currentTpq36RecordMission?.id) {
      setTpq36RecordProjection(null);
      setTpq36RecordProjectionError('');
      setTpq36RecordProjectionLoading(false);
      return undefined;
    }

    let cancelled = false;
    const timeout = setTimeout(async () => {
      setTpq36RecordProjectionLoading(true);
      setTpq36RecordProjectionError('');
      try {
        const response = tpq36RecordPreviewRows.length > 0
          ? await api.post(`/missions/${currentTpq36RecordMission.id}/tpq36-adjust-firing/preview`, {
              draftRows: tpq36RecordPreviewRows,
              firingPointId: tpq36RoundContext?.firingPointId,
              firingUnitId: tpq36RoundContext?.firingUnitId,
            })
          : await api.get(`/missions/${currentTpq36RecordMission.id}/tpq36-adjust-firing`, {
              params: {
                firingPointId: tpq36RoundContext?.firingPointId,
                firingUnitId: tpq36RoundContext?.firingUnitId,
              },
            });
        if (!cancelled) setTpq36RecordProjection(response.data || null);
      } catch (error) {
        if (!cancelled) {
          setTpq36RecordProjection(null);
          setTpq36RecordProjectionError(error.response?.data?.error || 'AN/TPQ-36 projection unavailable');
        }
      } finally {
        if (!cancelled) setTpq36RecordProjectionLoading(false);
      }
    }, tpq36RecordPreviewRows.length > 0 ? 350 : 0);

    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [
    currentTpq36RecordMission?.id,
    tpq36RecordDraftSignature,
    tpq36RecordPreviewRows,
    tpq36RecordSavedRoundSignature,
    tpq36RoundContext?.firingPointId,
    tpq36RoundContext?.firingUnitId,
  ]);

  const persistCffExplosionPlots = useCallback(async (nextPlots) => {
    if (!currentRegistrationMission?.id) {
      toast.error('ไม่พบ CFF สำหรับบันทึกจุดระเบิด');
      return;
    }
    const missionId = currentRegistrationMission.id;
    const normalizedNextPlots = normalizeExplosionPlots(nextPlots);
    const previousPlots = normalizeExplosionPlots(currentRegistrationMission.cff?.explosionPlots);

    setOptimisticExplosionPlotsByMissionId((prev) => ({
      ...prev,
      [missionId]: normalizedNextPlots,
    }));
    setSavingExplosionPlots(true);
    try {
      const { data } = await api.put(`/missions/${missionId}/cff`, {
        cff: {
          ...(currentRegistrationMission.cff || {}),
          explosionPlots: normalizedNextPlots,
        },
      });
      setRegistrationMission((current) => (current?.id === missionId ? data : current));
      setSelectedCffMission((current) => (current?.id === missionId ? data : current));
      await loadScenario();
      setOptimisticExplosionPlotsByMissionId((prev) => {
        const next = { ...prev };
        delete next[missionId];
        return next;
      });
    } catch (error) {
      setOptimisticExplosionPlotsByMissionId((prev) => ({
        ...prev,
        [missionId]: previousPlots,
      }));
      toast.error(error.response?.data?.error || 'บันทึกจุดระเบิดไม่ได้');
    } finally {
      setSavingExplosionPlots(false);
    }
  }, [currentRegistrationMission, loadScenario]);

  const handleAddExplosionPoint = useCallback((point) => {
    if (savingExplosionPlots || !currentRegistrationMission?.id) return;
    const lateralMil = Number(point?.lateralMil);
    const rangeMil = Number(point?.rangeMil);
    if (!Number.isFinite(lateralMil) || !Number.isFinite(rangeMil)) return;
    const nextPoint = {
      id: `explosion-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      lateralMil,
      rangeMil,
      createdAt: new Date().toISOString(),
    };
    persistCffExplosionPlots([...currentExplosionPlots, nextPoint]);
  }, [
    currentExplosionPlots,
    currentRegistrationMission?.id,
    persistCffExplosionPlots,
    savingExplosionPlots,
  ]);

  const handleRemoveNearestExplosionPoint = useCallback((point) => {
    if (savingExplosionPlots || !currentRegistrationMission?.id || currentExplosionPlots.length === 0) return;
    const lateralMil = Number(point?.lateralMil);
    const rangeMil = Number(point?.rangeMil);
    if (!Number.isFinite(lateralMil) || !Number.isFinite(rangeMil)) return;
    const nearest = currentExplosionPlots.reduce((best, plot) => {
      const dx = (Number(plot.lateralMil) || 0) - lateralMil;
      const dy = (Number(plot.rangeMil) || 0) - rangeMil;
      const distance = (dx * dx) + (dy * dy);
      return best == null || distance < best.distance ? { id: plot.id, distance } : best;
    }, null);
    if (!nearest?.id) return;
    persistCffExplosionPlots(currentExplosionPlots.filter((plot) => plot.id !== nearest.id));
  }, [
    currentExplosionPlots,
    currentRegistrationMission?.id,
    persistCffExplosionPlots,
    savingExplosionPlots,
  ]);

  useEffect(() => {
    setAdjustmentRows((prev) => prev.filter((row) => !isEmptyAdjustmentRow(row)));
  }, [currentRegistrationMission?.id, currentRegistrationMission?.rounds?.length]);

  useEffect(() => {
    if (!registrationMission?.id) return;
    const nextMission = missions.find((item) => item.id === registrationMission.id);
    if (!nextMission) {
      resetRegistrationState(null);
      return;
    }

    const validRoundIds = new Set(scopeMissionRounds(nextMission.rounds || [], registrationRoundContext).map((round) => round.id));

    setRegistrationMission(nextMission);
    setEditingSavedRoundId((prev) => (prev && !validRoundIds.has(prev) ? null : prev));
    setSavingSavedRoundId((prev) => (prev && !validRoundIds.has(prev) ? null : prev));
    setSavedRoundDrafts((prev) => Object.fromEntries(
      Object.entries(prev).filter(([roundId]) => validRoundIds.has(roundId)),
    ));
  }, [missions, registrationMission, registrationRoundContext, resetRegistrationState]);

  useEffect(() => {
    if (!m17RecordMission?.id) return;
    const nextMission = missions.find((item) => item.id === m17RecordMission.id);
    if (!nextMission) {
      resetM17RecordState(null);
      return;
    }

    const validRoundIds = new Set(scopeMissionRounds(nextMission.rounds || [], m17RoundContext).map((round) => round.id));
    setM17RecordMission(nextMission);
    setEditingM17SavedRoundId((prev) => (prev && !validRoundIds.has(prev) ? null : prev));
    setSavingM17RowId((prev) => (prev && !validRoundIds.has(prev) ? null : prev));
    setM17SavedRoundDrafts((prev) => Object.fromEntries(
      Object.entries(prev).filter(([roundId]) => validRoundIds.has(roundId)),
    ));
  }, [m17RecordMission, m17RoundContext, missions, resetM17RecordState]);

  useEffect(() => {
    if (!tpq36RecordMission?.id) return;
    const nextMission = missions.find((item) => item.id === tpq36RecordMission.id);
    if (!nextMission) {
      resetTpq36RecordState(null);
      return;
    }

    const validRoundIds = new Set(scopeMissionRounds(nextMission.rounds || [], tpq36RoundContext).map((round) => round.id));
    setTpq36RecordMission(nextMission);
    setEditingTpq36SavedRoundId((prev) => (prev && !validRoundIds.has(prev) ? null : prev));
    setSavingTpq36RowId((prev) => (prev && !validRoundIds.has(prev) ? null : prev));
    setTpq36SavedRoundDrafts((prev) => Object.fromEntries(
      Object.entries(prev).filter(([roundId]) => validRoundIds.has(roundId)),
    ));
  }, [missions, resetTpq36RecordState, tpq36RecordMission, tpq36RoundContext]);

  const nextAdjustmentRound = useMemo(() => {
    const coveredSavedRounds = (currentRegistrationMission?.rounds || []).flatMap((round) => {
      const label = getRoundStoredLabel(round);
      if (label == null) return [];
      if (!isCorrectionRoundRecord(round)) return [label];
      const count = normalizeShotCount(round?.ammo?.count, 0);
      if (count <= 0) return [];
      return Array.from({ length: count }, (_, offset) => label + offset);
    });
    const coveredDraftRounds = (adjustmentRows || []).flatMap((row) => {
      const label = getDraftRoundLabel(row);
      if (label == null) return [];
      const count = normalizeShotCount(row?.shotsCount, 0);
      if (count <= 0) return [];
      return Array.from({ length: count }, (_, offset) => label + offset);
    });
    const allRounds = [...coveredSavedRounds, ...coveredDraftRounds].filter((value) => value != null);
    const maxRound = allRounds.length ? Math.max(...allRounds) : 1;
    return maxRound + 1;
  }, [currentRegistrationMission?.rounds, adjustmentRows]);

  const operationalFiringUnits = useMemo(
    () => missionFiringUnitScope(scenario, activeMission, user),
    [activeMission, scenario, user]
  );
  const creationFiringUnits = useMemo(() => (
    pendingDualCreationContext?.fireStationId
      ? firingUnitsForStationScope(scenario, pendingDualCreationContext.fireStationId)
      : hubFiringUnitScope(scenario, user)
  ), [pendingDualCreationContext?.fireStationId, scenario, user]);

  useEffect(() => {
    if (observerMode || !selectedFiringUnitId) return;
    if (includesFiringUnit(operationalFiringUnits, selectedFiringUnitId)) return;
    setSelectedFiringUnitId(null);
  }, [observerMode, operationalFiringUnits, selectedFiringUnitId]);

  useEffect(() => {
    if (!scenario || safetySidebarFiringPointId) return;
    const units = operationalFiringUnits;
    const points = scenario.firingPoints || [];
    const activeUnit = units.find((unit) => unit.activeFiringPointId) || units[0];
    if (!activeUnit) return;
    const activePoint = points.find((point) => point.id === activeUnit.activeFiringPointId)
      || points.find((point) => point.firingUnitId === activeUnit.id);
    if (!activePoint) return;
    setSafetySidebarGunId(String(activeUnit.id));
    setSafetySidebarFiringPointId(String(activePoint.id));
  }, [operationalFiringUnits, safetySidebarFiringPointId, scenario]);

  const registrationObserverTargetPolar = currentRegistrationMission
    ? pol(
        currentRegistrationMission.cff?.observer?.easting,
        currentRegistrationMission.cff?.observer?.northing,
        currentRegistrationMission.cff?.targetEasting,
        currentRegistrationMission.cff?.targetNorthing,
      )
    : null;
  const savedRegistrationOtFactor = [...(currentRegistrationMission?.rounds || [])]
    .reverse()
    .map((round) => round?.corrections?.otFactor)
    .find((value) => value !== '' && value != null && Number.isFinite(Number(value)));
  const derivedRegistrationOtFactor = registrationObserverTargetPolar?.distanceMeters == null
    ? ''
    : formatOtFactor(registrationObserverTargetPolar.distanceMeters);
  const adjustmentHeaderEditActive = adjustmentBulkEditEnabled || Boolean(editingSavedRoundId);
  const baseRegistrationOtFactor = savedRegistrationOtFactor != null
      ? String(savedRegistrationOtFactor)
      : derivedRegistrationOtFactor;
  const registrationOtFactor = adjustmentOtFactorManualLocked
    ? adjustmentOtFactorOverride
    : baseRegistrationOtFactor;

  useEffect(() => {
    if (!currentRegistrationMission?.id || registrationMode !== 'adjust') {
      setObservationRows([]);
      return;
    }
    const savedRounds = currentRegistrationMission.rounds || [];
    const savedObservationLabels = new Set(
      savedRounds
        .filter(isObservationRoundRecord)
        .map(getRoundStoredLabel)
        .filter((label) => label != null),
    );
    const derivedObservations = new Map();
    const requirements = buildFiredObservationRequirements(currentRegistrationMission, registrationRoundContext);
    setObservationRows((prev) => syncObservationDraftRows(
      prev,
      requirements,
      savedObservationLabels,
      suppressedObservationLabels,
      derivedObservations,
    ));
  }, [
    adjustmentRows,
    currentRegistrationMission?.id,
    currentRegistrationMission?.rounds,
    currentRegistrationMission?.fireEvents,
    registrationMode,
    registrationRoundContext?.firingPointId,
    registrationRoundContext?.firingUnitId,
    savedRoundDrafts,
    suppressedObservationLabels,
  ]);

  const currentComputationFiringUnit = operationalFiringUnits.find((unit) => (
    String(unit?.id || '') === String(selectedFiringUnitId || '')
  )) || null;
  const currentComputationFiringPointId = currentComputationFiringUnit?.activeFiringPointId
    && (scenario?.firingPoints || []).some((point) => (
      String(point?.id || '') === String(currentComputationFiringUnit.activeFiringPointId)
    ))
    ? String(currentComputationFiringUnit.activeFiringPointId)
    : '';

  useEffect(() => {
    if (observerMode || effectiveDisplayMode !== 'classic' || !['FDO', 'COMPUTER'].includes(user?.role)) return;
    publishFdoWorkspace({
      sourceMode: 'CLASSIC',
      state: {
        unitId: selectedFiringUnitId || null,
        firingPointId: currentComputationFiringPointId || null,
        missionId: activeMission?.id || null,
        targetPositionId: null,
        listMode: 'cff',
      },
    });
  }, [
    activeMission?.id,
    currentComputationFiringPointId,
    effectiveDisplayMode,
    observerMode,
    publishFdoWorkspace,
    selectedFiringUnitId,
    user?.role,
  ]);

  if (loadError) {
    return (
      <div className="flex min-h-screen items-center justify-center text-fdc-yellow-text">
        <div className="rounded border border-red-800/60 bg-red-950/20 px-5 py-4 text-center">
          <div className="text-sm font-bold text-red-200">โหลด Scenario ไม่ได้</div>
          <div className="mt-1 text-xs text-gray-400">{loadError}</div>
        </div>
      </div>
    );
  }

  if (!scenario) {
    return (
      <div className="flex items-center justify-center h-screen text-fdc-lime">
        <div className="text-center space-y-2">
          <div className="text-2xl animate-pulse">⊕</div>
          <div className="text-sm tracking-widest">กำลังโหลด...</div>
        </div>
      </div>
    );
  }

  const availableTabs = TABS.filter(t => t.roles.includes(user.role));
  const pendingCount = missions.filter(m => m.status === 'PENDING' || m.status === 'ADJUSTING' || m.status === 'FFE').length;
  const sidebarTitle = tab === 'chart'
    ? 'Firing Point'
    : tab === 'cff' || tab === 'compute' || tab === 'special-correction' || tab === 'registration' || tab === 'sheet'
      ? 'CFF'
      : tab === 'firing-table'
        ? 'Charge'
        : tab === 'met'
          ? null
          : tab === 'safety'
            ? 'Firing Point'
            : 'ภารกิจ';
  const sidebarCount = tab === 'chart'
    ? (scenario.firingPoints?.length ?? 0)
    : tab === 'firing-table'
      ? firingTableCharges.length
      : tab === 'met'
        ? null
        : tab === 'safety'
          ? (scenario?.firingPoints || []).length
          : missions.length;
  const selectedModalObserver = selectedCffMission
    ? (scenario.observers || []).find((item) => item.id === selectedCffMission.cff?.observer?.id) || selectedCffMission.cff?.observer
    : null;
  const selectedModalFiringUnit = selectedCffMission
    ? (scenario.firingUnits || []).find((item) => item.id === selectedCffMission.cff?.firingUnit?.id) || selectedCffMission.cff?.firingUnit
    : null;
  const pendingFiringPoint = pendingFiringPointEditId
    ? (scenario?.firingPoints || []).find((point) => point.id === pendingFiringPointEditId) || null
    : null;
  const pendingFiringPointUnit = pendingFiringPoint
    ? (scenario?.firingUnits || []).find((unit) => unit.id === pendingFiringPoint.firingUnitId) || null
    : null;
  const pendingFiringPointActive = Boolean(
    !pendingDualCreationContext?.dualMode
    && pendingFiringPoint
    && pendingFiringPointUnit?.activeFiringPointId === pendingFiringPoint.id,
  );

  async function handleSelectSafetyFiringPoint(unit, point) {
    setSafetySidebarGunId(String(unit.id));
    setSafetySidebarFiringPointId(String(point.id));
    const aolResolution = resolveSafetyPointAol(point, scenario?.safetyConfig?.corners, scenario?.safetyConfig);
    const selectedAol = aolResolution.activeAol;
    const hasSafetyArea = Array.isArray(scenario?.safetyConfig?.corners) && scenario.safetyConfig.corners.length >= 4;
    if (hasSafetyArea && selectedAol == null) {
      toast.error(aolResolution.invalidReason || 'INVALID GTL');
      return;
    }
    const activePayload = {
      firingPointId: point.id,
      ...(selectedAol != null ? { azimuthOfLay: selectedAol } : {}),
    };
    if (unit.activeFiringPointId === point.id && selectedAol == null) return;
    try {
      if (unit.activeFiringPointId !== point.id || selectedAol != null) {
        await api.put(`/firing-units/${unit.id}/active-firing-point`, activePayload);
      }
      if (selectedAol != null) {
        toast.success(`AOF ${aolResolution.mode === 'manual' ? 'manual' : 'centered'} ${String(selectedAol).padStart(4, '0')}`);
      }
      await loadScenario();
    } catch (err) {
      toast.error(err.response?.data?.error || 'เปลี่ยน Firing Point ไม่สำเร็จ');
    }
  }

  const angleTData = computeAngleTData(
    selectedModalFiringUnit,
    selectedModalObserver,
    selectedCffMission?.cff?.targetEasting,
    selectedCffMission?.cff?.targetNorthing,
  );

  const registrationFireForEffectGunCount = getFireForEffectGunCount(currentRegistrationMission, scenario);
  const registrationRoundsUsedDisplay = getFireForEffectRoundDisplay(
    registrationForm.roundsUsed,
    currentRegistrationMission,
    scenario,
  );
  const selectedEditFiringUnit = (scenario.firingUnits || []).find((item) => item.id === cffEditForm.firingUnitId) || null;
  const selectedEditObserver = (scenario.observers || []).find((item) => item.id === cffEditForm.observerId) || null;
  const derivedShiftTarget = cffEditForm.locMethod === 'shift'
    ? computeShiftTargetFromKnownPoint(
        selectedCffMission?.cff?.shiftKnownPointGrid,
        cffEditForm.shiftDir,
        cffEditForm.shiftLR,
        Number(cffEditForm.shiftLRVal) || 0,
        cffEditForm.shiftPlusMinus,
        Number(cffEditForm.shiftRangeVal) || 0,
        cffEditForm.shiftUD,
        Number(cffEditForm.shiftUDVal) || 0,
      )
    : null;
  const derivedEditTarget = cffEditForm.locMethod === 'polar'
    ? rec(selectedEditObserver?.easting, selectedEditObserver?.northing, cffEditForm.polarDir, cffEditForm.polarDist)
    : cffEditForm.locMethod === 'shift'
      ? {
          easting: derivedShiftTarget?.easting ?? null,
          northing: derivedShiftTarget?.northing ?? null,
        }
      : {
        easting: cffEditForm.gridEasting === '' ? null : Number(cffEditForm.gridEasting),
        northing: cffEditForm.gridNorthing === '' ? null : Number(cffEditForm.gridNorthing),
      };
  const gridPolarDataEdit = cffEditForm.locMethod === 'grid'
    ? pol(selectedEditObserver?.easting, selectedEditObserver?.northing, cffEditForm.gridEasting, cffEditForm.gridNorthing)
    : null;
  const derivedPolarAltitude = cffEditForm.locMethod === 'polar'
    ? Number(selectedEditObserver?.altitude || 0) + ((cffEditForm.polarUD === 'U' ? 1 : -1) * Number(cffEditForm.polarUDVal || 0))
    : null;
  const derivedEditAltitude = cffEditForm.locMethod === 'polar'
    ? derivedPolarAltitude
    : cffEditForm.locMethod === 'shift'
      ? derivedShiftTarget?.altitude
      : (cffEditForm.targetAltitude === '' ? null : Number(cffEditForm.targetAltitude));
  const derivedEditTargetWithAltitude = {
    easting: derivedEditTarget?.easting,
    northing: derivedEditTarget?.northing,
    altitude: derivedEditAltitude,
  };
  const angleTDataEdit = computeAngleTData(
    selectedEditFiringUnit,
    selectedEditObserver,
    derivedEditTarget?.easting,
    derivedEditTarget?.northing,
  );

  function handleEditCffMission(mission) {
    if (!mission) return;
    if (!observerCanModifyMission(mission)) {
      toast.error('Observer แก้ไขได้เฉพาะ CFF ที่ตัวเองสร้าง');
      return;
    }
    if (!observerMode && effectiveDisplayMode === 'hub' && editingCff && selectedCffMission && String(selectedCffMission.id) !== String(mission.id)) {
      if (savingCff) return;
      const hasChanges = JSON.stringify(cffEditForm) !== JSON.stringify(buildCffEditForm(selectedCffMission));
      if (hasChanges && !window.confirm('แก้ไขรายการอื่นและทิ้งการแก้ไขที่ยังไม่ได้บันทึก?')) return;
    }
    setActiveMissionId(mission.id);
    setCffEditForm(buildCffEditForm(mission));
    setSelectedCffMission(mission);
    setEditingCff(true);
  }

  function closeHubSummary() {
    if (savingCff) return;
    const hasChanges = editingCff && selectedCffMission
      && JSON.stringify(cffEditForm) !== JSON.stringify(buildCffEditForm(selectedCffMission));
    if (hasChanges && !window.confirm('ปิดรายละเอียดและทิ้งการแก้ไขที่ยังไม่ได้บันทึก?')) return;
    resetCffModalState();
  }

  async function handleDeleteCffMission(mission) {
    const confirmed = window.confirm(
      `ลบ ${missionDisplayName(mission)} ?\n\nจะลบ CFF, Fire Order, setup/link ทุก FP, firing sheets, rounds และ Met/Special artifacts ที่เป็นของ CFF นี้\n\nระบบจะไม่ลบ Precision Registration หรือ Met Message ต้นทาง`
    );
    if (!confirmed) return { ok: false, cancelled: true };
    try {
      const { data } = await api.delete(`/missions/${mission.id}`);
      if (selectedCffMission?.id === mission.id) setSelectedCffMission(null);
      if (activeMission?.id === mission.id) {
        setActiveMissionId(null);
        setSelectedFiringSheetId(null);
        setFiringSheets([]);
      }
      if (Array.isArray(data?.deletedMetRecordIds) && data.deletedMetRecordIds.length > 0) {
        const deletedIds = new Set(data.deletedMetRecordIds);
        setMetRecords(prev => prev.filter(r => !deletedIds.has(r.id)));
        setActiveMetRecordId(cur => deletedIds.has(cur) ? null : cur);
        setMetWorkspaceRecordId(cur => deletedIds.has(cur) ? null : cur);
        setMetWorkspaceView(cur => (deletedIds.has(metWorkspaceRecordId) && cur === 'view') ? 'list' : cur);
      }
      await loadScenario();
      await loadMetRecords();
      toast.success(`ลบ CFF แล้ว${formatDeletedCounts(data?.deletedCounts)}`);
      if (Array.isArray(data?.warnings) && data.warnings.length > 0) {
        toast.error(`มีรายการที่ไม่ถูกลบ: ${data.warnings.slice(0, 2).join(' | ')}${data.warnings.length > 2 ? ' ...' : ''}`);
      }
      return { ok: true, data };
    } catch (err) {
      const protectedIds = err.response?.data?.protectedRegistrationCorrectionIds || [];
      const suffix = protectedIds.length ? ` (${protectedIds.length} Precision Registration)` : '';
      toast.error(`${err.response?.data?.error || 'ลบ CFF ไม่ได้'}${suffix}`);
      return { ok: false, error: err };
    }
  }

  async function handleSaveCffEdit() {
    if (!selectedCffMission) return;
    if (!observerCanModifyMission(selectedCffMission)) {
      toast.error('Observer แก้ไขได้เฉพาะ CFF ที่ตัวเองสร้าง');
      return;
    }
    setSavingCff(true);
    try {
      const selectedUnit = (scenario.firingUnits || []).find((item) => item.id === cffEditForm.firingUnitId);
      const selectedStation = (scenario.fireStations || []).find((item) => item.id === cffEditForm.destinationId);
      const selectedObserver = (scenario.observers || []).find((item) => item.id === cffEditForm.observerId);
      const nextCff = {
        ...selectedCffMission.cff,
        firingUnit: selectedUnit ? {
          id: selectedUnit.id,
          callSign: selectedUnit.callSign,
          unitName: selectedUnit.unitName,
          gunCount: selectedUnit.gunCount ?? null,
        } : null,
        destination: selectedStation ? { id: selectedStation.id, callSign: selectedStation.callSign, unitName: selectedStation.unitName } : null,
        observer: selectedObserver ? {
          id: selectedObserver.id,
          callSign: selectedObserver.callSign,
          name: selectedObserver.name,
          shortName: selectedObserver.shortName,
          easting: selectedObserver.easting,
          northing: selectedObserver.northing,
          altitude: selectedObserver.altitude,
        } : null,
        warningOrder: cffEditForm.warningOrder,
        locMethod: cffEditForm.locMethod,
        targetDescription: cffEditForm.targetDescription,
        targetEasting: derivedEditTarget?.easting == null ? null : Number(derivedEditTarget.easting),
        targetNorthing: derivedEditTarget?.northing == null ? null : Number(derivedEditTarget.northing),
        targetAltitude: derivedEditAltitude == null ? 0 : Number(derivedEditAltitude),
        size: cffEditForm.size,
        projectile: cffEditForm.projectile,
        fuze: cffEditForm.fuze,
        methodOfFire: cffEditForm.methodOfFire,
        methodOfControl: cffEditForm.methodOfControl,
        dangerClose: cffEditForm.dangerClose,
        remarks: cffEditForm.remarks,
        ...(cffEditForm.locMethod === 'grid' ? {
          gridEasting: normalizeScenarioGridInput(cffEditForm.gridEasting),
          gridNorthing: normalizeScenarioGridInput(cffEditForm.gridNorthing),
          gridAltitude: cffEditForm.targetAltitude === '' ? null : Number(cffEditForm.targetAltitude),
        } : cffEditForm.locMethod === 'polar' ? {
          polarDir: Number(cffEditForm.polarDir),
          polarDist: Number(cffEditForm.polarDist),
          polarUD: cffEditForm.polarUD,
          polarUDVal: cffEditForm.polarUDVal === '' ? 0 : Number(cffEditForm.polarUDVal),
        } : cffEditForm.locMethod === 'shift' ? {
          shiftKP: cffEditForm.shiftKP,
          shiftObserverDir: cffEditForm.shiftDir === '' ? null : Number(cffEditForm.shiftDir),
          shiftDir: cffEditForm.shiftDir === '' ? null : Number(cffEditForm.shiftDir),
          shiftLR: cffEditForm.shiftLR,
          shiftLRVal: cffEditForm.shiftLRVal === '' ? 0 : Number(cffEditForm.shiftLRVal),
          shiftPlusMinus: cffEditForm.shiftPlusMinus,
          shiftRangeVal: cffEditForm.shiftRangeVal === '' ? 0 : Number(cffEditForm.shiftRangeVal),
          shiftUD: cffEditForm.shiftUD,
          shiftUDVal: cffEditForm.shiftUDVal === '' ? 0 : Number(cffEditForm.shiftUDVal),
        } : {}),
      };

      const { data } = await api.put(`/missions/${selectedCffMission.id}/cff`, { cff: nextCff });
      setSelectedCffMission(data);
      setActiveMissionId(data.id);
      setEditingCff(false);
      await loadScenario();
      toast.success('แก้ไข CFF แล้ว');
    } catch (err) {
      toast.error(err.response?.data?.error || 'แก้ไข CFF ไม่ได้');
    } finally {
      setSavingCff(false);
    }
  }

  const _cffAllSavedRounds = currentRegistrationMission?.rounds || [];
  const _cffSavedRounds = _cffAllSavedRounds.filter(isCorrectionRoundRecord);
  const _cffObservationSavedRounds = _cffAllSavedRounds.filter(isObservationRoundRecord);
  const _cffObservationSavedLabels = new Set(
    _cffObservationSavedRounds.map(getObservationRoundShotNumber).filter((label) => label != null),
  );
  const _cffObservationRequirements = buildFiredObservationRequirements(
    currentRegistrationMission || {},
    registrationRoundContext,
  );
  const _cffFiredObservationLabels = new Set(_cffObservationRequirements.keys());
  const _cffDerivedObservations = new Map();
  const _cffShotCounts = [
    ..._cffSavedRounds.map((r) => {
      const d = savedRoundDrafts[r.id] || createSavedRoundDraft(r);
      return d.fireType === 'จบภารกิจ' ? 0 : normalizeShotCount(d.shotsCount);
    }),
    ...adjustmentRows.map((r) => r.fireType === 'จบภารกิจ' ? 0 : normalizeShotCount(r.shotsCount)),
  ];
  const _cffStartRounds = _cffShotCounts.map((_, i) => 1 + _cffShotCounts.slice(0, i).reduce((s, c) => s + c, 0));
  const _cffCumulative = _cffShotCounts.map((_, i) => 1 + _cffShotCounts.slice(0, i + 1).reduce((s, c) => s + c, 0));
  const _cffDisplayRows = [
    ..._cffSavedRounds.map((round) => {
      const draft = savedRoundDrafts[round.id] || createSavedRoundDraft(round);
      return {
        fireType: draft.fireType,
        ammoType: draft.ammoType,
        fuzeType: draft.fuzeType,
        shotsCount: draft.shotsCount,
      };
    }),
    ...adjustmentRows.map((row) => ({
      fireType: row.fireType || registrationForm.fireType,
      ammoType: row.ammoType,
      fuzeType: row.fuzeType,
      shotsCount: row.shotsCount,
    })),
  ];
  const _cffPhaseRoundMeta = buildFuzePhaseRoundMeta(_cffDisplayRows);
  const _lastAdjustmentDisplayRow = (() => {
    if (adjustmentRows.length > 0) return adjustmentRows[adjustmentRows.length - 1];
    const lastSavedRound = _cffSavedRounds[_cffSavedRounds.length - 1];
    return lastSavedRound ? (savedRoundDrafts[lastSavedRound.id] || createSavedRoundDraft(lastSavedRound)) : null;
  })();
  const _nextAdjustmentDefaultAmmo = _lastAdjustmentDisplayRow?.ammoType || 'รบ.';
  const _nextAdjustmentDefaultFuze = _lastAdjustmentDisplayRow?.fuzeType || 'Q';
  const _hasEndOfMissionRecord = [
    ..._cffSavedRounds.map((round) => savedRoundDrafts[round.id] || createSavedRoundDraft(round)),
    ...adjustmentRows,
  ].some((row) => (row?.fireType || '') === 'จบภารกิจ');
  const adjustFireObservationRows = [
    ..._cffObservationSavedRounds.filter((round) => (
      _cffFiredObservationLabels.has(getObservationRoundShotNumber(round))
    )).map((round) => {
      const roundLabel = getObservationRoundShotNumber(round) ?? round.roundSeq;
      const savedDraft = savedRoundDrafts[round.id] || createSavedRoundDraft(round);
      const draft = editingObservationRoundId === round.id
        ? savedDraft
        : applyDerivedObservationFallback(
            savedDraft,
            _cffDerivedObservations.get(roundLabel),
          );
      return {
        key: `saved-observation-${round.id}`,
        kind: 'saved',
        id: round.id,
        round,
        draft,
        roundLabel,
        label: _cffObservationRequirements.get(roundLabel)?.displayLabel ?? roundLabel,
        displayLabel: _cffObservationRequirements.get(roundLabel)?.displayLabel ?? roundLabel,
        toneClass: getFuzePairToneClass(_cffObservationRequirements.get(roundLabel)?.fuzeType ?? draft.fuzeType),
        editable: editingObservationRoundId === round.id && (!savingObservationRowId || savingObservationRowId === round.id),
      };
    }),
    ...observationRows
      .filter((row) => {
        const roundLabel = getDraftRoundLabel(row);
        return roundLabel != null && !_cffObservationSavedLabels.has(roundLabel);
      })
      .map((row) => {
        const roundLabel = getDraftRoundLabel(row) ?? 1;
        return {
          key: `draft-observation-${row.id}`,
          kind: 'draft',
          id: row.id,
          row,
          draft: row,
          roundLabel,
          label: row.displayLabel ?? _cffObservationRequirements.get(roundLabel)?.displayLabel ?? roundLabel,
          displayLabel: row.displayLabel ?? _cffObservationRequirements.get(roundLabel)?.displayLabel ?? roundLabel,
          toneClass: getFuzePairToneClass(_cffObservationRequirements.get(roundLabel)?.fuzeType ?? row.fuzeType),
          editable: savingObservationRowId !== row.id,
        };
      }),
  ].sort((a, b) => (a.roundLabel ?? 0) - (b.roundLabel ?? 0));
  const recordEvidenceManualData = buildManualObservationEvidenceData(
    currentRegistrationMission || {},
    { context: registrationRoundContext },
  );
  const recordEvidenceDeflectionRecords = recordEvidenceManualData.deflectionRecords;
  const recordEvidenceTimeRecords = recordEvidenceManualData.timeRecords;
  const crosshairPlotPoints = (() => {
    const correctionRowsByLabel = new Map();
    _cffSavedRounds.forEach((round) => {
      const label = getRoundStoredLabel(round);
      if (label == null) return;
      correctionRowsByLabel.set(label, savedRoundDrafts[round.id] || createSavedRoundDraft(round));
    });
    adjustmentRows.forEach((row) => {
      const label = getDraftRoundLabel(row);
      if (label == null) return;
      correctionRowsByLabel.set(label, row);
    });

    return adjustFireObservationRows.map((item) => {
      const observedRoundLabel = item.roundLabel ?? item.label;
      const nextCorrectionDraft = Number.isFinite(Number(observedRoundLabel))
        ? correctionRowsByLabel.get(Number(observedRoundLabel) + 1)
        : null;
      const rangeSource = hasCrosshairPlotRangeCorrection(nextCorrectionDraft)
        ? nextCorrectionDraft
        : hasCrosshairPlotRangeCorrection(item.draft)
          ? item.draft
          : null;
      return buildCrosshairPlotPoint(item.draft, {
        key: item.key,
        kind: item.kind,
        label: item.label,
        referencePhase: normalizeFuzePhase(item.draft?.fuzeType),
        rangeSource,
      });
    }).filter(Boolean);
  })();

  const m17RecordModal = (
    <Modal
      open={Boolean(currentM17RecordMission)}
      onClose={closeM17RecordModal}
      title={`M17 ADJUST FIRING — บันทึกผลการยิง · ${recordContextDisplay(m17RoundContext)}`}
      panelClassName="m17-record-modal-panel w-[96vw] max-w-none h-[86vh] max-h-[86vh] overflow-hidden"
    >
      {currentM17RecordMission && (
        <M17AdjustFireRecordModal
          mission={currentM17RecordMission}
          projection={m17RecordProjection}
          loading={m17RecordProjectionLoading}
          error={m17RecordProjectionError}
          savedRows={m17RecordSavedRows}
          draftRows={m17RecordRows}
          editingSavedRoundId={editingM17SavedRoundId}
          savingRowId={savingM17RowId}
          onEditSavedRound={handleEditM17SavedRound}
          onCancelSavedRound={handleCancelM17SavedRound}
          onChangeSavedRoundDraft={handleChangeM17SavedRoundDraft}
          onSaveSavedRound={handleSaveM17SavedRound}
          onDeleteSavedRound={handleDeleteM17SavedRound}
          onAddDraftRow={handleAddM17RecordRow}
          onChangeDraftRow={handleChangeM17RecordRow}
          onSaveDraftRow={handleSaveM17RecordRow}
          onDeleteDraftRow={handleDeleteM17RecordRow}
          onSaveEndOfMission={handleSaveM17EndOfMission}
          endOfMissionSaving={savingM17RowId === M17_END_OF_MISSION_SAVE_ID}
          hasEndOfMission={hasM17EndOfMissionRecord}
          onOpenFiringSheet={openM17RecordFiringSheet}
        />
      )}
    </Modal>
  );

  const tpq36RecordModal = (
    <Modal
      open={Boolean(currentTpq36RecordMission)}
      onClose={closeTpq36RecordModal}
      title={`AN/TPQ-36 ADJUST FIRE — บันทึกผลการยิง · ${recordContextDisplay(tpq36RoundContext)}`}
      panelClassName="m17-record-modal-panel w-[96vw] max-w-none h-[82vh] max-h-[82vh] overflow-hidden"
    >
      {currentTpq36RecordMission && (
        <TPQ36AdjustFireRecordModal
          mission={currentTpq36RecordMission}
          projection={tpq36RecordProjection}
          loading={tpq36RecordProjectionLoading}
          error={tpq36RecordProjectionError}
          draftRows={tpq36RecordRows}
          savedDrafts={tpq36SavedRoundDrafts}
          editingSavedRoundId={editingTpq36SavedRoundId}
          savingRowId={savingTpq36RowId}
          onAddDraftRow={handleAddTpq36RecordRow}
          onChangeDraftRow={handleChangeTpq36RecordRow}
          onSaveDraftRow={handleSaveTpq36RecordRow}
          onDeleteDraftRow={handleDeleteTpq36RecordRow}
          onEditSavedRound={handleEditTpq36SavedRound}
          onChangeSavedRoundDraft={handleChangeTpq36SavedRoundDraft}
          onSaveSavedRound={handleSaveTpq36SavedRound}
          onCancelSavedRound={handleCancelTpq36SavedRound}
          onDeleteSavedRound={handleDeleteTpq36SavedRound}
          onSaveEndOfMission={handleSaveTpq36EndOfMission}
          endOfMissionSaving={savingTpq36RowId === TPQ36_END_OF_MISSION_SAVE_ID}
          hasEndOfMission={hasTpq36EndOfMissionRecord}
        />
      )}
    </Modal>
  );

  const adjustmentHeaderSaveDisabled = savingAdjustmentBulkEdit
    || Boolean(savingSavedRoundId)
    || Boolean(savingAdjustmentRowId)
    || Boolean(savingObservationRowId);

  const adjustmentModals = (
    <>
      <Modal
        open={Boolean(registrationMission)}
        onClose={closeAdjustmentModal}
        accessible={registrationMode === 'adjust'}
        title="บันทึกผลการยิง"
        panelClassName={`adjust-fire-readable adjust-fire-single-surface ${registrationMode === 'adjust' ? 'adjust-fire-legacy' : ''} w-[96vw] max-w-none h-[86vh] max-h-[86vh] overflow-hidden`}
        headerContent={registrationMode === 'adjust' ? (
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            <span className="adjust-fire-modal-title">บันทึกผลการยิง</span>
            <span className="text-detail font-bold text-fdc-muted">{recordContextDisplay(registrationRoundContext)}</span>
          </div>
        ) : undefined}
	        headerActions={currentRegistrationMission ? (
	          <div className="adjust-fire-header-actions">
	            {registrationMode === 'adjust' && (
	              <button
	                type="button"
	                className={`adjust-fire-header-burst-toggle adjust-fire-header-observation-toggle ${showAdjustFireObservationPanel ? 'active' : ''}`}
	                onClick={() => setShowAdjustFireObservationPanel((value) => !value)}
	                aria-controls="adjust-fire-observation-panel"
	                aria-expanded={showAdjustFireObservationPanel}
	                aria-pressed={showAdjustFireObservationPanel}
	                title={showAdjustFireObservationPanel ? 'ซ่อนผลการตรวจ' : 'แสดงผลการตรวจ'}
	              >
	                {showAdjustFireObservationPanel ? (
	                  <EyeOff size={15} strokeWidth={2} aria-hidden="true" />
	                ) : (
	                  <Eye size={15} strokeWidth={2} aria-hidden="true" />
	                )}
	                <span>{showAdjustFireObservationPanel ? 'ซ่อนผลการตรวจ' : 'แสดงผลการตรวจ'}</span>
	              </button>
	            )}
	            <button
	              type="button"
	              className={`adjust-fire-header-cell-toggle ${showAdjustFireCellNumbers ? 'active' : ''}`}
	              onClick={() => setShowAdjustFireCellNumbers((value) => !value)}
	              aria-pressed={showAdjustFireCellNumbers}
	              title={showAdjustFireCellNumbers ? 'ซ่อนหมายเลขประจำ cell' : 'แสดงหมายเลขประจำ cell'}
	            >
	              Cell No. <b>{showAdjustFireCellNumbers ? 'ON' : 'OFF'}</b>
	            </button>
	            <button
	              type="button"
	              className={`adjust-fire-header-edit-btn ${adjustmentHeaderEditActive ? 'active' : ''}`}
	              onClick={handleAdjustmentHeaderEditAction}
	              disabled={adjustmentHeaderSaveDisabled}
	              title={adjustmentHeaderEditActive ? 'บันทึกทับ record ที่แก้ไข' : 'เปิดการแก้ไข record ที่บันทึกแล้ว'}
	            >
	              {savingAdjustmentBulkEdit ? 'กำลังบันทึก…' : adjustmentHeaderEditActive ? 'บันทึกทับ' : 'เปิดแก้ไข'}
	            </button>
	            {registrationMode === 'adjust' && (
	              <button
	                type="button"
	                className="adjust-fire-header-burst-toggle"
	                onClick={() => setBurstModalOpen(true)}
	                aria-haspopup="dialog"
	                aria-expanded={burstModalOpen}
	              >
	                <Eye size={15} strokeWidth={2} aria-hidden="true" />
	                <span>แสดงตำบลกลุ่มระเบิด</span>
	              </button>
	            )}
	          </div>
	        ) : null}
      >
        {currentRegistrationMission && (
          <div className="adjust-fire-shell flex h-full min-h-0 flex-col text-xs">
            <div className="adjust-fire-summary grid grid-cols-9 gap-3 border-b border-gray-800 pb-3">
              <ReadOnlyField label="CFF" value={missionDisplayName(currentRegistrationMission)} />
              <ReadOnlyField label="หน่วยยิง" value={formatFiringUnitName(currentRegistrationMission.cff?.firingUnit)} />
              <ReadOnlyField label="Warning Order" value={currentRegistrationMission.cff?.warningOrder || ''} />
              <ReadOnlyField label="Observer" value={currentRegistrationMission.cff?.observer?.callSign || ''} />
              <ReadOnlyField label="วิธีกำหนดที่ตั้งเป้าหมาย" value={currentRegistrationMission.cff?.locMethod || ''} />
              <ReadOnlyField label="Range" value={expressRange10m(registrationObserverTargetPolar?.distanceMeters) ?? ''} mono />
              <EditableSummaryField
	                label="OT Factor (ฟตม.)"
	                value={adjustmentHeaderEditActive ? adjustmentOtFactorOverride : registrationOtFactor}
	                onChange={handleAdjustmentOtFactorChange}
	                editable={adjustmentHeaderEditActive}
	                mono
	              />
              <ReadOnlyField label="Direction" value={registrationObserverTargetPolar?.directionMils ?? ''} mono />
              <CircleReadOnlyField label="นัด" value={registrationRoundsUsedDisplay} />
            </div>

            {registrationMode === 'adjust' ? (
              <div className={`adjust-fire-workspace min-h-0 flex-1 overflow-hidden ${showAdjustFireObservationPanel ? '' : 'is-observation-hidden'}`}>
                <div
                  id="adjust-fire-observation-panel"
                  className="adjust-fire-observation-pane min-h-0"
                  hidden={!showAdjustFireObservationPanel}
                  aria-hidden={!showAdjustFireObservationPanel}
                >
                  <h3 className="adjust-fire-panel-title adjust-fire-panel-title-observed">ผลการตรวจ</h3>
	                  <div className="adjust-fire-table-frame min-h-0 flex-1 overflow-auto" tabIndex={0} role="region" aria-label="ตารางผลการตรวจ เลื่อนเพื่อดูข้อมูลเพิ่มเติม">
	                    <table aria-label="ผลการตรวจ" className={`adjust-fire-numbered-table ${showAdjustFireCellNumbers ? 'show-cell-numbers' : ''} adjust-fire-observation-table w-full table-fixed border-collapse text-xs`}>
	                      <colgroup>
	                        <col className="w-[10%]" />
	                        <col className="w-[26%]" />
	                        <col className="w-[26%]" />
	                        <col className="w-[26%]" />
	                        <col className="w-[12%]" />
	                      </colgroup>
                      <thead>
                        <tr className="text-center text-xs font-bold tracking-widest text-fdc-lime">
                          <th className={`px-2 py-2 ${ADJUSTMENT_ZONE_HEADER.ammo}`}>นัด</th>
                          <th className={`px-2 py-2 ${ADJUSTMENT_ZONE_HEADER.observed} ${ADJUSTMENT_PAIR.burst}`}>สูงกระสุนแตก</th>
                          <th className={`px-2 py-2 ${ADJUSTMENT_ZONE_HEADER.observed} ${ADJUSTMENT_PAIR.range}`}>ทางระยะ</th>
                          <th className={`px-2 py-2 ${ADJUSTMENT_ZONE_HEADER.observed} ${ADJUSTMENT_PAIR.deflection}`}>ทางทิศ</th>
                          <th className={`px-2 py-2 ${ADJUSTMENT_ZONE_HEADER.actions}`}>จัดการ</th>
                        </tr>
                      </thead>
                      <tbody>
                        {adjustFireObservationRows.map((item) => {
                          const draft = item.draft;
	                          const rowSaving = savingObservationRowId === item.id;
                          const isSavedObservationRow = item.kind === 'saved';
	                          const isSavedObservationEditing = isSavedObservationRow && editingObservationRoundId === item.id;
	                          const rowEditable = item.editable && !rowSaving;
	                          const isRepeatRow = draft.fireType === 'ยิงซ้ำ';
	                          const isEOMRow = draft.fireType === 'จบภารกิจ';
	                          const roundLabel = item.roundLabel;
	                          const displayRoundLabel = item.displayLabel ?? item.label ?? item.roundLabel;
	                          const savePayload = {
	                            ...draft,
	                            id: item.id,
                            roundsToFire: String(roundLabel),
                            recordKind: item.kind === 'saved' ? getRoundRecordKind(item.round) : ADJUST_FIRE_RECORD_KIND_OBSERVATION,
                          };
                          const updateDraft = (patch) => {
                            const manualPatch = {
                              ...patch,
                              autoGenerated: false,
                              autoDerived: false,
                              autoDerivedSourceId: null,
                              autoDerivedSourceRoundLabel: null,
                              autoDerivedSignature: null,
                            };
                            if (item.kind === 'saved') {
                              setSavedRoundDrafts((prev) => ({
                                ...prev,
                                [item.id]: {
                                  ...draft,
                                  ...manualPatch,
                                },
                              }));
                              return;
                            }
                            setObservationRows((prev) => prev.map((row) => (
                              row.id === item.id
                                ? { ...row, ...manualPatch }
                                : row
                            )));
                          };
                          const autoDerivedDescription = draft.autoDerivedSourceRoundLabel == null
                            ? undefined
                            : `คำนวณย้อนจากผลแก้นัด ${draft.autoDerivedSourceRoundLabel}`;
	                          return (
	                            <tr key={item.key} className={isEOMRow ? 'adjust-fire-eom-record-row' : ''}>
	                              <td className={`adjust-fuze-round-cell ${item.toneClass} px-1 py-1 text-center font-bold ${ADJUSTMENT_ZONE_CELL.ammo}`}>
	                                {isEOMRow ? (
	                                  <EomRecordBlankCell />
	                                ) : (
	                                  displayRoundLabel
	                                )}
	                              </td>
                              <td className={`px-1 py-1 ${ADJUSTMENT_ZONE_CELL.observed} ${ADJUSTMENT_PAIR.burst}`}>
                                {isEOMRow || isRepeatRow ? (
                                  <div className="flex h-8 w-full items-center justify-center text-xs">—</div>
                                ) : (
                                  <ObservedBurstHeightCell
                                    type={draft.burstHeightType}
                                    value={draft.burstHeightValue}
                                    fuzeType={draft.fuzeType}
                                    editable={rowEditable}
                                    onTypeChange={(value) => updateDraft({ burstHeightType: value })}
                                    onValueChange={(value) => updateDraft({ burstHeightValue: value })}
                                  />
                                )}
                              </td>
                              <td className={`px-1 py-1 ${ADJUSTMENT_ZONE_CELL.observed} ${ADJUSTMENT_PAIR.range}`}>
                                {isEOMRow || isRepeatRow ? (
                                  <div className="flex h-8 w-full items-center justify-center text-xs">—</div>
                                ) : (
                                  <div title={autoDerivedDescription} aria-label={autoDerivedDescription}>
                                    <CycleLabelCell
                                      value={draft.observedRangeSide || 'หน้า'}
                                      onChange={(value) => updateDraft({ observedRangeSide: value, observedRangeTouched: true })}
                                      options={OBSERVED_RANGE_OPTIONS}
                                      editable={rowEditable}
                                    />
                                  </div>
                                )}
                              </td>
                              <td className={`px-1 py-1 ${ADJUSTMENT_ZONE_CELL.observed} ${ADJUSTMENT_PAIR.deflection}`}>
                                {isEOMRow || isRepeatRow ? (
                                  <div className="flex h-8 w-full items-center justify-center text-xs">—</div>
                                ) : (
                                  <ObservedDeflectionCell
                                    side={draft.observedDeflectionSide || 'ซ้าย'}
                                    onSideChange={(value) => updateDraft({ observedDeflectionSide: value })}
                                    value={draft.observedDeflection}
                                    onValueChange={(value) => updateDraft({ observedDeflection: value })}
                                    editable={rowEditable}
                                    canCalculate={canCalculateObservationDeflection(savePayload)}
                                    calculating={rowSaving}
                                    onCalculate={() => handleCalculateObservationDeflection(savePayload)}
                                    autoDerivedSourceRoundLabel={draft.autoDerivedSourceRoundLabel}
                                  />
                                )}
                              </td>
                              <td className={`px-0.5 py-1 ${ADJUSTMENT_ZONE_CELL.actions}`}>
                                <div className="adjust-fire-action-group">
                                  <button
                                    type="button"
                                    className={`adjust-fire-action-btn adjust-fire-action-save ${!isSavedObservationRow || isSavedObservationEditing ? 'active' : ''}`}
                                    onClick={() => {
                                      if (isSavedObservationRow) {
                                        if (isSavedObservationEditing) {
                                          handleSaveObservationSavedRound(item.round);
                                        } else {
                                          handleEditObservationSavedRound(item.round);
                                        }
                                        return;
                                      }
                                      handleSaveObservationRow(savePayload);
                                    }}
                                    disabled={rowSaving}
                                    title={isSavedObservationRow ? (isSavedObservationEditing ? 'บันทึกผลการตรวจ' : 'แก้ไขผลการตรวจ') : 'บันทึกผลการตรวจ'}
                                    aria-label={`${isSavedObservationRow && !isSavedObservationEditing ? 'แก้ไข' : 'บันทึก'}ผลการตรวจ นัด ${displayRoundLabel}`}
                                  >
                                    {rowSaving ? '…' : isSavedObservationRow && !isSavedObservationEditing ? '✎' : '✓'}
                                  </button>
                                  {canDeleteAdjustFireRecord ? (
                                    <button
                                      type="button"
                                      className="adjust-fire-action-btn adjust-fire-action-delete"
                                      onClick={() => handleDeleteObservationRow(item)}
                                      disabled={rowSaving}
                                      title="ลบผลการตรวจ"
                                      aria-label={`ลบผลการตรวจ นัด ${displayRoundLabel}`}
                                    >
                                      ✕
                                    </button>
                                  ) : null}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
	                      </tbody>
	                    </table>
	                  </div>
	                </div>

                <div className="adjust-fire-record-pane min-h-0">
                  <h3 className="adjust-fire-panel-title adjust-fire-panel-title-correction">ผลการแก้</h3>
                  <div className="adjust-fire-table-frame min-h-0 flex-1 overflow-auto" tabIndex={0} role="region" aria-label="ตารางผลการแก้ เลื่อนเพื่อดูข้อมูลเพิ่มเติม">
	                    <table aria-label="ผลการแก้" className={`adjust-fire-numbered-table ${showAdjustFireCellNumbers ? 'show-cell-numbers' : ''} adjust-fire-correction-table w-full table-fixed border-collapse text-xs`}>
                    <colgroup>
                      <col className="w-[6%]" />
                      <col className="w-[20%]" />
                      <col className="w-[5%]" />
                      <col className="w-[5%]" />
                      <col className="w-[8%]" />
                      <col className="w-[16%]" />
                      <col className="w-[16%]" />
                      <col className="w-[16%]" />
                      <col className="w-[4%]" />
                      <col className="w-[4%]" />
                    </colgroup>
                    <thead>
                      <tr className="text-center text-xs font-bold tracking-widest text-fdc-lime">
                        <th className={`px-2 py-2 ${ADJUSTMENT_ZONE_HEADER.ammo}`}>นัดที่</th>
                        <th className={`px-2 py-2 ${ADJUSTMENT_ZONE_HEADER.fireType}`}>ประเภท</th>
                        <th className={`px-2 py-2 ${ADJUSTMENT_ZONE_HEADER.fireType}`} title="กระสุน">กส.</th>
                        <th className={`px-2 py-2 ${ADJUSTMENT_ZONE_HEADER.fireType}`}>ชนวน</th>
                        <th className={`${ADJUSTMENT_ZONE_DIVIDER} px-2 py-2 ${ADJUSTMENT_ZONE_HEADER.ammo}`}>นัด/ยิง</th>
                        <th className={`${ADJUSTMENT_CORRECTION_DIVIDER} px-2 py-2 ${ADJUSTMENT_ZONE_HEADER.correction} ${ADJUSTMENT_PAIR.deflection}`}>แก้ทางทิศ</th>
                        <th className={`px-2 py-2 ${ADJUSTMENT_ZONE_HEADER.correction} ${ADJUSTMENT_PAIR.range}`}>แก้ทางระยะ</th>
                        <th className={`px-2 py-2 ${ADJUSTMENT_ZONE_HEADER.correction} ${ADJUSTMENT_PAIR.burst}`}>แก้ตำบลกระสุน</th>
                        <th className={`${ADJUSTMENT_ZONE_DIVIDER} px-2 py-2 ${ADJUSTMENT_ZONE_HEADER.actions}`} colSpan={2}>จัดการ</th>
                      </tr>
                    </thead>
                    <tbody>
                      {_cffSavedRounds.map((round, _savedIdx) => {
                        const draft = savedRoundDrafts[round.id] || createSavedRoundDraft(round);
                        const editable = adjustmentBulkEditEnabled || editingSavedRoundId === round.id;
                        const rowSaving = savingSavedRoundId === round.id || savingSavedRoundId === ADJUST_FIRE_BULK_SAVE_ID;
                        const isRepeat = draft.fireType === 'ยิงซ้ำ';
                        const isEOM = draft.fireType === 'จบภารกิจ';
                        const cumulativeNad = _cffCumulative[_savedIdx] ?? '—';
                        const phaseEndRound = getAdjustmentRecordDisplayRound(
                          _cffPhaseRoundMeta[_savedIdx],
                          cumulativeNad,
                        );
                        const referenceRound = phaseEndRound ?? getRoundReferenceLabel(draft, _cffPhaseRoundMeta[_savedIdx], _cffStartRounds[_savedIdx] ?? _savedIdx + 1);
                        const fuzePairToneClass = _cffPhaseRoundMeta[_savedIdx]?.toneClass ?? getFuzePairToneClass(draft.fuzeType);
                        return (
                        <tr key={round.id} className={isEOM ? 'adjust-fire-eom-record-row' : ''}>
                          <td className={`adjust-fuze-round-cell ${fuzePairToneClass} px-1 py-1 text-center text-value font-bold ${ADJUSTMENT_ZONE_CELL.ammo}`}>
                            {isEOM ? <EomRecordBlankCell /> : phaseEndRound}
                          </td>
                          <td className={`px-2 py-1 text-center text-value text-fdc-yellow-text ${ADJUSTMENT_ZONE_CELL.fireType}`}>
                            <div className="adjust-fire-type-cell-wrap">
                              <CycleLabelCell
                                value={draft.fireType}
                                onChange={(value) => setSavedRoundDrafts((prev) => ({ ...prev, [round.id]: { ...draft, fireType: value } }))}
                                options={ADJUST_FIRE_TYPE_OPTIONS}
                                editable={editable}
                                className="adjust-fire-type-cycle"
                              />
                              <RecordEvidenceButton
                                active={draft.fireType === RECORD_EVIDENCE_FIRE_TYPE}
                                disabled
                                onClick={() => openRecordEvidenceModal({
                                  kind: 'saved',
                                  id: round.id,
                                  label: `นัด ${referenceRound}`,
                                })}
                              />
                            </div>
                            {round?.corrections?.postFireAmendment ? (
                              <div className="mt-1 text-label font-bold text-fdc-yellow-text" title="แก้ไขหลัง FIRE โดยคงหลักฐาน Gun เดิม">
                                แก้ไขหลัง FIRE
                              </div>
                            ) : null}
                          </td>
                          <td className={`px-1 py-1 text-center text-value text-fdc-yellow-text ${ADJUSTMENT_ZONE_CELL.fireType}`}>
                            {isEOM ? (
                              <EomRecordBlankCell />
                            ) : (
                              <CycleLabelCell
                                value={draft.ammoType}
                                onChange={(value) => setSavedRoundDrafts((prev) => ({ ...prev, [round.id]: { ...draft, ammoType: value } }))}
                                options={[
                                  { value: 'รบ.', label: 'รบ.' },
                                  { value: 'ควัน', label: 'ควัน' },
                                ]}
                                editable={editable}
                              />
                            )}
                          </td>
                          <td className={`adjust-fuze-cell ${fuzePairToneClass} px-1 py-1 text-center text-value text-fdc-yellow-text ${ADJUSTMENT_ZONE_CELL.fireType}`}>
                            {isEOM ? (
                              <EomRecordBlankCell />
                            ) : (
                              <CycleLabelCell
                                value={draft.fuzeType}
                                onChange={(value) => setSavedRoundDrafts((prev) => ({ ...prev, [round.id]: { ...draft, fuzeType: value } }))}
                                options={[
                                  { value: 'Q', label: formatFuzeLabel('Q') },
                                  { value: 'VT', label: 'VT' },
                                  { value: 'TIME', label: formatFuzeLabel('TIME') },
                                ]}
                                editable={editable}
                              />
                            )}
                          </td>
                          <td className={`${ADJUSTMENT_ZONE_DIVIDER} px-1 py-1 text-center text-value text-fdc-yellow-text ${ADJUSTMENT_ZONE_CELL.ammo}`}>
                            {isEOM ? (
                              <EomRecordBlankCell />
                            ) : (
                              <RoundStepperCell
                                value={draft.shotsCount ?? 1}
                                onStep={(delta) => setSavedRoundDrafts((prev) => ({ ...prev, [round.id]: { ...draft, shotsCount: Math.max(0, normalizeShotCount(draft.shotsCount) + delta) } }))}
                                disabled={!editable || rowSaving}
                              />
                            )}
                          </td>
	                          <td className={`${ADJUSTMENT_CORRECTION_DIVIDER} px-2 py-1 text-center text-value text-fdc-yellow-text ${ADJUSTMENT_ZONE_CELL.correction} ${ADJUSTMENT_PAIR.deflection}`}>
	                            {isEOM ? (
	                              <EomRecordBlankCell />
	                            ) : isRepeat ? (
	                              <div className="flex h-8 w-full items-center justify-center text-xs">—</div>
	                            ) : (
	                              <DirectDeflectionCorrectionCell
	                                value={draft.correctionDeflection}
	                                editable={editable}
	                                disabled={!editable}
	                                onChange={(value) => setSavedRoundDrafts((prev) => ({
	                                  ...prev,
	                                  [round.id]: { ...draft, correctionDeflection: value },
	                                }))}
	                              />
	                            )}
	                          </td>
                          <td className={`px-2 py-1 text-center text-value text-fdc-yellow-text ${ADJUSTMENT_ZONE_CELL.correction} ${ADJUSTMENT_PAIR.range}`}>
                            {isEOM ? (
                              <EomRecordBlankCell />
                            ) : isRepeat ? (
                              <div className="flex h-8 w-full items-center justify-center text-xs">—</div>
                            ) : (
                              <DirectRangeCorrectionCell
                                side={draft.correctionRangeSide}
                                value={draft.correctionRangeValue}
                                editable={editable}
                                onSideChange={(value) => setSavedRoundDrafts((prev) => ({ ...prev, [round.id]: { ...draft, correctionRangeSide: value } }))}
                                onValueChange={(value) => setSavedRoundDrafts((prev) => ({ ...prev, [round.id]: { ...draft, correctionRangeValue: value } }))}
                              />
                            )}
                          </td>
                          <td className={`px-2 py-1 text-center text-value text-fdc-yellow-text ${ADJUSTMENT_ZONE_CELL.correction} ${ADJUSTMENT_PAIR.burst}`}>
                            {isEOM ? (
                              <EomRecordBlankCell />
                            ) : isRepeat ? (
                              <div className="flex h-8 w-full items-center justify-center text-xs">—</div>
                            ) : (
                              <DirectBurstCorrectionCell
                                value={draft.correctionBurst}
                                editable={editable}
                                onChange={(value) => setSavedRoundDrafts((prev) => ({ ...prev, [round.id]: { ...draft, correctionBurst: value, correctionBurstDirection: getBurstCorrectionDirection(value) } }))}
                              />
                            )}
                          </td>
                          <td className={`${ADJUSTMENT_ZONE_DIVIDER} px-0.5 py-1 ${ADJUSTMENT_ZONE_CELL.actions}`} colSpan={2}>
                            <div className="adjust-fire-action-group">
                              <button
                                type="button"
                                className={`adjust-fire-action-btn adjust-fire-action-save ${editable ? 'active' : ''}`}
                                onClick={() => (editable ? handleSaveSavedRound(round) : handleEditSavedRound(round))}
                                disabled={rowSaving}
                                title={editable ? 'บันทึก' : 'แก้ไข'}
                                aria-label={`${editable ? 'บันทึก' : 'แก้ไข'}ผลการแก้ นัด ${referenceRound}`}
                              >
                                {rowSaving ? '…' : editable ? '✓' : '✎'}
                              </button>
                              {canDeleteAdjustFireRecord ? (
                                <button
                                  type="button"
                                  className="adjust-fire-action-btn adjust-fire-action-delete"
                                  onClick={() => handleDeleteSavedRound(round)}
                                  disabled={rowSaving}
                                  title="ลบ"
                                  aria-label={`ลบผลการแก้ นัด ${referenceRound}`}
                                >
                                  ✕
                                </button>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      )})}
                      {adjustmentRows.map((row, _adjIdx) => {
                        const isRepeatRow = row.fireType === 'ยิงซ้ำ';
                        const isEOMRow = row.fireType === 'จบภารกิจ';
                        const adjCumulativeNad = _cffCumulative[_cffSavedRounds.length + _adjIdx] ?? '—';
                        const phaseMetaIndex = _cffSavedRounds.length + _adjIdx;
                        const rowFireType = row.fireType || registrationForm.fireType;
                        const adjPhaseEndRound = getAdjustmentRecordDisplayRound(
                          _cffPhaseRoundMeta[phaseMetaIndex],
                          adjCumulativeNad,
                        );
                        const adjReferenceRound = adjPhaseEndRound ?? getRoundReferenceLabel({ ...row, fireType: rowFireType }, _cffPhaseRoundMeta[phaseMetaIndex], _cffStartRounds[phaseMetaIndex] ?? _cffSavedRounds.length + _adjIdx + 1);
                        const adjFuzePairToneClass = _cffPhaseRoundMeta[phaseMetaIndex]?.toneClass ?? getFuzePairToneClass(row.fuzeType);
                        return (
                        <tr key={row.id} className={isEOMRow ? 'adjust-fire-eom-record-row' : ''}>
                          <td className={`adjust-fuze-round-cell ${adjFuzePairToneClass} px-1 py-1 text-center font-bold ${ADJUSTMENT_ZONE_CELL.ammo}`}>
                            {isEOMRow ? <EomRecordBlankCell /> : adjPhaseEndRound}
                          </td>
                          <td className={`px-1 py-1 ${ADJUSTMENT_ZONE_CELL.fireType}`}>
                            <div className="adjust-fire-type-cell-wrap">
                              <CycleLabelCell
                                value={row.fireType || registrationForm.fireType}
                                onChange={(value) => setAdjustmentRows((prev) => prev.map((item) => item.id === row.id ? { ...item, fireType: value } : item))}
                                options={ADJUST_FIRE_TYPE_OPTIONS}
                                className="adjust-fire-type-cycle"
                              />
                              <RecordEvidenceButton
                                active={(row.fireType || registrationForm.fireType) === RECORD_EVIDENCE_FIRE_TYPE}
                                onClick={() => openRecordEvidenceModal({
                                  kind: 'draft',
                                  id: row.id,
                                  label: `นัด ${adjReferenceRound}`,
                                })}
                              />
                            </div>
                          </td>
                          <td className={`px-1 py-1 ${ADJUSTMENT_ZONE_CELL.fireType}`}>
                            {isEOMRow ? (
                              <EomRecordBlankCell />
                            ) : (
                              <CycleLabelCell
                                value={row.ammoType}
                                onChange={(value) => setAdjustmentRows((prev) => prev.map((item) => item.id === row.id ? { ...item, ammoType: value } : item))}
                                options={[
                                  { value: 'รบ.', label: 'รบ.' },
                                  { value: 'ควัน', label: 'ควัน' },
                                ]}
                              />
                            )}
                          </td>
                          <td className={`adjust-fuze-cell ${adjFuzePairToneClass} px-1 py-1 ${ADJUSTMENT_ZONE_CELL.fireType}`}>
                            {isEOMRow ? (
                              <EomRecordBlankCell />
                            ) : (
                              <CycleLabelCell
                                value={row.fuzeType}
                                onChange={(value) => setAdjustmentRows((prev) => prev.map((item) => item.id === row.id ? { ...item, fuzeType: value } : item))}
                                options={[
                                  { value: 'Q', label: formatFuzeLabel('Q') },
                                  { value: 'VT', label: 'VT' },
                                  { value: 'TIME', label: formatFuzeLabel('TIME') },
                                ]}
                              />
                            )}
                          </td>
                          <td className={`${ADJUSTMENT_ZONE_DIVIDER} px-1 py-1 text-center ${ADJUSTMENT_ZONE_CELL.ammo}`}>
                            {isEOMRow ? (
                              <EomRecordBlankCell />
                            ) : (
                              <RoundStepperCell
                                value={row.shotsCount ?? 1}
                                onStep={(delta) => setAdjustmentRows((prev) => prev.map((item) => item.id === row.id ? { ...item, shotsCount: Math.max(0, normalizeShotCount(item.shotsCount) + delta) } : item))}
                                disabled={savingAdjustmentRowId === row.id}
                              />
                            )}
                          </td>
	                          <td className={`${ADJUSTMENT_CORRECTION_DIVIDER} px-1 py-1 ${ADJUSTMENT_ZONE_CELL.correction} ${ADJUSTMENT_PAIR.deflection}`}>
	                            <div className="flex h-8 w-full items-center justify-center px-2 text-center text-xs text-fdc-yellow-text">
	                              {isEOMRow ? <EomRecordBlankCell /> : isRepeatRow ? '—' : (
	                                <DirectDeflectionCorrectionCell
	                                  value={row.correctionDeflection}
	                                  onChange={(value) => setAdjustmentRows((prev) => prev.map((item) => (
	                                    item.id === row.id ? { ...item, correctionDeflection: value } : item
	                                  )))}
	                                />
	                              )}
	                            </div>
                          </td>
                          <td className={`px-1 py-1 ${ADJUSTMENT_ZONE_CELL.correction} ${ADJUSTMENT_PAIR.range}`}>
                            {isEOMRow ? (
                              <EomRecordBlankCell />
                            ) : isRepeatRow ? (
                              <div className="flex h-8 w-full items-center justify-center text-xs">—</div>
                            ) : (
                              <DirectRangeCorrectionCell
                                side={row.correctionRangeSide}
                                value={row.correctionRangeValue}
                                onSideChange={(value) => setAdjustmentRows((prev) => prev.map((item) => item.id === row.id ? { ...item, correctionRangeSide: value } : item))}
                                onValueChange={(value) => setAdjustmentRows((prev) => prev.map((item) => item.id === row.id ? { ...item, correctionRangeValue: value } : item))}
                              />
                            )}
                          </td>
                          <td className={`px-1 py-1 ${ADJUSTMENT_ZONE_CELL.correction} ${ADJUSTMENT_PAIR.burst}`}>
                            <div className="flex h-8 w-full items-center justify-center px-2 text-center text-xs text-fdc-yellow-text">
                              {isEOMRow ? <EomRecordBlankCell /> : isRepeatRow ? '—' : (
                                <DirectBurstCorrectionCell
                                  value={row.correctionBurst}
                                  onChange={(value) => setAdjustmentRows((prev) => prev.map((item) => (
                                    item.id === row.id
                                      ? { ...item, correctionBurst: value, correctionBurstDirection: getBurstCorrectionDirection(value) }
                                      : item
                                  )))}
                                />
                              )}
                            </div>
                          </td>
                          <td className={`${ADJUSTMENT_ZONE_DIVIDER} px-0.5 py-1 ${ADJUSTMENT_ZONE_CELL.actions}`} colSpan={2}>
                            <div className="adjust-fire-action-group">
                              <button
                                type="button"
                                className="adjust-fire-action-btn adjust-fire-action-save active"
                                onClick={() => handleSaveAdjustmentRow(row)}
                                disabled={savingAdjustmentRowId === row.id}
                                title="บันทึก"
                                aria-label={`บันทึกผลการแก้ นัด ${adjReferenceRound}`}
                              >
                                {savingAdjustmentRowId === row.id ? '…' : '✓'}
                              </button>
                              {canDeleteAdjustFireRecord ? (
                                <button
                                  type="button"
                                  className="adjust-fire-action-btn adjust-fire-action-delete"
                                  onClick={() => {
                                    setAdjustmentRows((prev) => {
                                      if (prev.length <= 1) return prev;
                                      return prev.filter((item) => item.id !== row.id);
                                    });
                                  }}
                                  title="ลบ"
                                  aria-label={`ลบผลการแก้ นัด ${adjReferenceRound}`}
                                >
                                  ✕
                                </button>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      ); })}
                    </tbody>
                    </table>
                  </div>

                  <footer className="adjust-fire-record-footer">
                    <button
                      type="button"
                      className="adjust-fire-add-row-btn"
                      onClick={() => {
                        setAdjustmentRows((prev) => [
                          ...prev,
                          {
                            ...createAdjustmentRow(nextAdjustmentRound),
                            ammoType: _nextAdjustmentDefaultAmmo,
                            fuzeType: _nextAdjustmentDefaultFuze,
                            shotsCount: registrationFireForEffectGunCount,
                          },
                        ]);
                      }}
                    >
                      เพิ่มบรรทัด
                    </button>
                    <button
                      type="button"
                      className="adjust-fire-eom-row-btn"
                      onClick={() => {
                        if (_hasEndOfMissionRecord) {
                          toast.error('มี Record จบภารกิจแล้ว');
                          return;
                        }
                        setAdjustmentRows((prev) => [
                          ...prev,
                          {
                            ...createAdjustmentRow('eom'),
                            fireType: 'จบภารกิจ',
                            ammoType: _nextAdjustmentDefaultAmmo,
                            fuzeType: _nextAdjustmentDefaultFuze,
                            shotsCount: 0,
                            roundsToFire: '',
                          },
                        ]);
                      }}
                      disabled={Boolean(savingAdjustmentRowId)}
                    >
                      {savingAdjustmentRowId ? 'กำลังบันทึก...' : 'จบภารกิจ'}
                    </button>
                  </footer>
                </div>

              </div>
            ) : (
              <div className="flex-1 space-y-4">
                <div className="text-value font-bold uppercase tracking-widest text-fdc-yellow-text">
                  Precision Registration Block
                </div>

                <div className="grid grid-cols-3 gap-3 border-b border-fdc-border/50 pb-4">
                  <ReadOnlyField label="Registration Type" value="Precision Registration" />
                  <InlineRegistrationField
                    label="Phase"
                    value={registrationForm.phase}
                    onChange={(value) => setRegistrationForm((prev) => ({ ...prev, phase: value }))}
                    as="select"
                    options={[
                      { value: 'Impact', label: 'Impact' },
                      { value: 'Time', label: 'Time' },
                      { value: 'Impact / Time', label: 'Impact / Time' },
                    ]}
                  />
                  <InlineRegistrationField label="Bracket" value={registrationForm.precisionBracket} onChange={(value) => setRegistrationForm((prev) => ({ ...prev, precisionBracket: value }))} mono />
                  <InlineRegistrationField label="Record" value={registrationForm.recordPoint} onChange={(value) => setRegistrationForm((prev) => ({ ...prev, recordPoint: value }))} />
                </div>

                <div className="grid grid-cols-4 gap-3 border-b border-fdc-border/50 pb-4">
                  <InlineRegistrationField label="Impact Obj" value={registrationForm.impactObjective} onChange={(value) => setRegistrationForm((prev) => ({ ...prev, impactObjective: value }))} />
                  <InlineRegistrationField label="Time Obj" value={registrationForm.timeObjective} onChange={(value) => setRegistrationForm((prev) => ({ ...prev, timeObjective: value }))} />
                  <InlineRegistrationField label="Observer Call" value={registrationForm.observerCall} onChange={(value) => setRegistrationForm((prev) => ({ ...prev, observerCall: value }))} />
                  <InlineRegistrationField label="Adjusted Data" value={registrationForm.adjustedData} onChange={(value) => setRegistrationForm((prev) => ({ ...prev, adjustedData: value }))} />
                </div>

                <div className="grid grid-cols-4 gap-3">
                  <RegistrationChip tone="accent">2 OVERS</RegistrationChip>
                  <RegistrationChip tone="accent">2 SHORTS</RegistrationChip>
                  <RegistrationChip tone="accent">25m Bracket</RegistrationChip>
                  <RegistrationChip tone="danger">RECORD REG PT</RegistrationChip>
                </div>
              </div>
            )}

            <div className="mt-auto border-t border-gray-800 pt-3" />
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(burstModalOpen && currentRegistrationMission && registrationMode === 'adjust')}
        onClose={() => setBurstModalOpen(false)}
        accessible
        title="ตำบลกลุ่มระเบิด"
        ariaLabel={`ตำบลกลุ่มระเบิด ${currentRegistrationMission ? missionDisplayName(currentRegistrationMission) : ''}`.trim()}
        panelClassName="adjust-fire-burst-modal"
        bodyClassName="adjust-fire-burst-body"
        headerContent={(
          <div className="adjust-fire-burst-heading">
            <span className="adjust-fire-modal-title">ตำบลกลุ่มระเบิด</span>
            <span className="adjust-fire-burst-mission">{currentRegistrationMission ? missionDisplayName(currentRegistrationMission) : ''}</span>
          </div>
        )}
      >
        <ObservationCrosshairPanel
          plotPoints={crosshairPlotPoints}
          explosionPoints={currentExplosionPlots}
          onAddExplosionPoint={handleAddExplosionPoint}
          onRemoveNearestExplosionPoint={handleRemoveNearestExplosionPoint}
          savingExplosionPlots={savingExplosionPlots}
        />
      </Modal>

      <Modal
        open={Boolean(recordEvidenceSource)}
        onClose={closeRecordEvidenceModal}
        title="บันทึกหลักฐานกะกำหนด"
        panelClassName="record-evidence-modal w-[78vw] max-w-[980px] h-[72vh] max-h-[72vh] overflow-hidden"
      >
        <SharedRecordEvidenceModalContent
          fuzeMode={recordEvidenceFuze}
          setFuzeMode={setRecordEvidenceFuze}
          rangeSign={recordEvidenceRangeSign}
          setRangeSign={setRecordEvidenceRangeSign}
          rangeAmount={recordEvidenceRangeAmount}
          setRangeAmount={setRecordEvidenceRangeAmount}
          deflectionRecords={recordEvidenceDeflectionRecords}
          selectedDeflectionKeys={recordEvidenceSelectedDeflections}
          setSelectedDeflectionKeys={setRecordEvidenceSelectedDeflections}
          observationDrafts={recordEvidenceObservationDrafts}
          setObservationDrafts={setRecordEvidenceObservationDrafts}
          timeRecords={recordEvidenceTimeRecords}
          selectedTimeShotKeys={recordEvidenceSelectedTimeShots}
          setSelectedTimeShotKeys={setRecordEvidenceSelectedTimeShots}
          timeShotDrafts={recordEvidenceTimeShotDrafts}
          setTimeShotDrafts={setRecordEvidenceTimeShotDrafts}
          timeCondition={recordEvidenceTimeCondition}
          setTimeCondition={setRecordEvidenceTimeCondition}
          otFactor={registrationOtFactor}
          sourceLabel={recordEvidenceSource?.label}
          savedSnapshot={recordEvidenceSource?.savedSnapshot}
          onSave={handleSaveRecordEvidence}
          saving={savingRecordEvidence}
        />
      </Modal>
    </>
  );

  /* ══════════════════════════════════════════════
	     HUB MODE — Military Control System Layout
	     ══════════════════════════════════════════════ */
  const cffModalIsSuppression = isSuppressionCffWarningOrder(pendingCffWarningOrder);
  const cffModalIsShortSuppression = isShortSuppressionCffWarningOrder(pendingCffWarningOrder);
  const cffModalIsImmediateSuppression = isImmediateSuppressionCffWarningOrder(pendingCffWarningOrder);
  const activeMetWorkspaceMode = normalizeMetWorkspaceMode(metWorkspaceMode);
  const selectedMetWorkspaceRecord = metRecords.find(r => r.id === metWorkspaceRecordId) || null;
  const filteredMetWorkspaceRecords = isMetWorksheetMode(activeMetWorkspaceMode)
    ? sortMetRecordsByNewest(metRecords.filter(r => r.mode === activeMetWorkspaceMode))
    : [];
  const selectedMetWorkspaceRecordSequence = getMetRecordSequence(
    metRecords,
    selectedMetWorkspaceRecord?.mode,
    selectedMetWorkspaceRecord?.id
  );
  const openMetWorkspace = () => {
    setMetWorkspaceView('list');
    setMetWorkspaceRecordId(null);
    setOpenModal('met');
  };
  const handleSelectMetWorkspaceMode = (mode) => {
    setMetWorkspaceMode(normalizeMetWorkspaceMode(mode));
    setMetWorkspaceView('list');
    setMetWorkspaceRecordId(null);
  };
  const handleCreateMetWorksheet = (mode = activeMetWorkspaceMode) => {
    if (!isMetWorksheetMode(mode)) return;
    setActiveMetRecordId(null);
    setMetWorkspaceRecordId(null);
    setMetWorkspaceMode(mode);
    setMetWorkspaceView('create');
    setMetResetSignal(n => n + 1);
  };
  const handleOpenMetWorkspaceRecord = (record) => {
    if (!record?.id) return;
    const nextMode = normalizeMetWorkspaceMode(record.mode);
    setMetWorkspaceMode(nextMode);
    setMetWorkspaceRecordId(record.id);
    setActiveMetRecordId(record.id);
    setCorrectionDetailMetTab(nextMode === 'subsequent' ? 'subsequent' : nextMode);
    setMetWorkspaceView('list');
  };
  const handleMetWorksheetSaved = (record) => {
    if (!record?.id) return;
    const nextMode = normalizeMetWorkspaceMode(record.mode);
    setMetWorkspaceMode(nextMode);
    setActiveMetRecordId(record.id);
    setMetWorkspaceRecordId(record.id);
    setCorrectionDetailMetTab(nextMode === 'subsequent' ? 'subsequent' : nextMode);
    setMetWorkspaceView('list');
    setOpenModal('met');
  };
  const renderMetWorkspaceContent = () => {
    if (activeMetWorkspaceMode === 'metMessage') {
      return <MetMessageIndexPanel />;
    }
    if (metWorkspaceView === 'create') {
      return (
        <MetCorrectionPanel
          initialMode={activeMetWorkspaceMode}
          onSaveRecord={handleSaveMetRecord}
          onDeleteRecord={handleDeleteMetRecord}
          onRecordSaved={handleMetWorksheetSaved}
          activeRecord={null}
          records={metRecords}
          resetSignal={metResetSignal}
        />
      );
    }
    return (
      <MetRecordListPanel
        mode={activeMetWorkspaceMode}
        records={filteredMetWorkspaceRecords}
        onOpenRecord={handleOpenMetWorkspaceRecord}
        onDeleteRecord={handleDeleteMetRecord}
        onCreateSheet={handleCreateMetWorksheet}
        onSaveComment={handleSaveMetRecordComment}
      />
    );
  };
  const getMetWorksheetDetailTitle = (record) => {
    const detailMode = record?.computeMeta?.mode || record?.mode || '';
    const dtg = formatDtgStamp(record?.savedAt || record?.metDtg) || '';
    const suffix = detailMode === 'subsequent'
      ? `SUBS MET${dtg ? ` ${dtg}` : ''}`
      : detailMode === 'concurrent'
        ? `CONC MET${dtg ? ` ${dtg}` : ''}`
        : `MET+VE${dtg ? ` ${dtg}` : ''}`;
    const prefix = detailMode === 'subsequent'
      ? 'CORRECTION DETAIL — MET TO TARGET'
      : detailMode === 'concurrent'
        ? 'CORRECTION DETAIL — CONC MET'
        : 'CORRECTION DETAIL — MET + VE';
    return `${prefix} : ${suffix}`;
  };
  const renderMetCellNumberToggle = () => (
    <button
      type="button"
      className={`firing-sheet-cell-number-toggle met-cell-number-toggle ${showMetCorrectionCellNumbers ? 'is-on' : 'is-off'}`}
      onClick={() => setShowMetCorrectionCellNumbers((value) => !value)}
      aria-pressed={showMetCorrectionCellNumbers}
      title={showMetCorrectionCellNumbers ? 'ซ่อนตัวเลขประจำ Cell' : 'แสดงตัวเลขประจำ Cell'}
    >
      <span>CELL NO</span>
      <b>{showMetCorrectionCellNumbers ? 'ON' : 'OFF'}</b>
    </button>
  );
  const renderMetCorrectionHeaderActions = ({ showTabs = false, hasConcurrent = false } = {}) => (
    <div className="flex items-center gap-2">
      {showTabs ? (
        <MetToTargetDetailHeaderTabs
          activeTab={correctionDetailMetTab}
          hasConcurrent={hasConcurrent}
          onChange={setCorrectionDetailMetTab}
        />
      ) : null}
      {renderMetCellNumberToggle()}
    </div>
  );
  const renderMetRecordSheetModal = (open) => (
    <Modal
      open={Boolean(open && selectedMetWorkspaceRecord)}
      variant="hud-center"
      panelClassName="w-[96vw] max-w-none h-[88vh] max-h-[88vh]"
      onClose={() => {
        setMetWorkspaceRecordId(null);
        setCorrectionDetailMetTab('subsequent');
      }}
      title={getMetWorksheetDetailTitle(selectedMetWorkspaceRecord)}
      headerActions={renderMetCorrectionHeaderActions({
        showTabs: (selectedMetWorkspaceRecord?.computeMeta?.mode || selectedMetWorkspaceRecord?.mode) === 'subsequent',
        hasConcurrent: Boolean(resolveSourceConcurrentRecord(selectedMetWorkspaceRecord, metRecords)),
      })}
    >
      <div className="h-full min-h-0 overflow-hidden">
        <MetCorrectionDetail
          record={selectedMetWorkspaceRecord}
          relatedConcurrentRecord={resolveSourceConcurrentRecord(selectedMetWorkspaceRecord, metRecords)}
          activeTab={correctionDetailMetTab}
          showCellNumbers={showMetCorrectionCellNumbers}
        />
      </div>
    </Modal>
  );

  const activeMetRecord = metRecords.find(r => r.id === activeMetRecordId) || null;
  if (effectiveDisplayMode !== 'classic') {
    const isHubPreviewChartModal = chartModalContext?.chartMode === 'hub-preview';
    const hubPreviewChartProps = isHubPreviewChartModal ? {
      safetyMode: true,
      safetyPreviewMode: true,
      singleActiveFiringPointMode: true,
      safetyPreviewOverlayOpacity: 1,
      safetyPreviewShowCorridor: false,
      safetyPreviewAreaVariant: 'light-green',
      safetyPreviewLockViewport: true,
      safetyPreviewViewportKey: chartModalContext.safetyPreviewViewportKey || '',
      safetyPreviewInteractiveTools: true,
      safetyPreviewLabelScale: 0.7,
      safetyPreviewEntityTypes: chartModalContext.entityTypes || null,
      safetyCorners: chartModalContext.safetyCorners || [],
      safetyDiagram: chartModalContext.safetyDiagram || null,
      safetyPreviewFpIndexById: chartModalContext.fpIndexById || null,
      firingPointUnitLabelById: chartModalContext.firingPointUnitLabelById || null,
      safetyPreviewCffIndexByMissionId: chartModalContext.cffIndexByMissionId || null,
      activeFiringPointId: chartModalContext.selectedFiringPointId || '',
      safetyPreviewStaticHighlightedMissionId: chartModalContext.activeMissionId ? [chartModalContext.activeMissionId] : [],
      safetyPreviewActiveMissionId: chartModalContext.activeMissionId || '',
      tpq36BurstOverlay: chartModalContext.tpq36Projection || null,
      selectedPreviewEntityRequest: chartModalContext.selectedPreviewEntityRequest || null,
      onSelectedPreviewEntityHandled: () => setChartModalContext((prev) => (
        prev ? { ...prev, selectedPreviewEntityRequest: null } : prev
      )),
      visibilityPolicy: 'user',
      hiddenEntityIds: hiddenHubChartEntityIds,
      onHideEntity: handleHideChartEntity,
      onEditObserver: openObserverEditor,
      onDeleteMission: observerMode ? undefined : handleDeleteCffMission,
      onEditMission: observerMode ? undefined : (mission) => {
        handleEditCffMission(mission);
        setOpenModal(null);
        setChartModalContext(null);
      },
    } : {};
    const correctionDetailRelatedConcurrentRecord = correctionDetail?.type === 'met'
      ? correctionDetail?.relatedConcurrentRecord || resolveSourceConcurrentRecord(correctionDetail?.record, metRecords)
      : null;
    const correctionDetailMode = correctionDetail?.record?.computeMeta?.mode || correctionDetail?.record?.mode || '';
    const isMetToTargetDetail = correctionDetail?.type === 'met'
      && correctionDetailMode === 'subsequent';
    const setDisplayModePersisted = (mode) => {
      const nextMode = normalizeDisplayModeForRole(mode, user?.role);
      setHubSummaryOpen(false);
      setOpenModal(null);
      setDisplayMode(nextMode);
      localStorage.setItem('fdc-display-mode', nextMode);
    };
    return (
      <>
        <OperationLayout
          header={
            <AppHeader
              scenarioName={scenario.name}
              userRole={user.role}
              theme={theme}
              onThemeToggle={toggle}
              onLogout={logout}
              displayMode={effectiveDisplayMode}
              onDisplayModeChange={observerMode ? null : setDisplayModePersisted}
              onOpenUnitDetail={observerMode ? null : () => setOpenModal('hub-unit-detail')}
              onOpenEntity={!observerMode && ['ADMIN', 'FDO', 'COMPUTER'].includes(user.role) ? () => setOpenModal('hub-entity') : null}
              onOpenAdmin={!observerMode && user.role === 'ADMIN' ? () => setOpenModal('admin-members') : null}
              adminPendingCount={adminPendingCount}
              onOpenTargetList={() => setOpenModal('hub-target-list')}
              onOpenMetCorrection={observerMode ? null : openMetWorkspace}
              onOpenFiringTable={observerMode ? null : () => setOpenModal('table')}
              onOpenLog={!observerMode && effectiveDisplayMode === 'hub' ? () => setOpenModal('unit-log') : null}
              activeModal={openModal}
            />
          }
          nav={null}
          main={
            <>
              <HubSurface
                  displayMode={effectiveDisplayMode}
                  scenario={scenario}
                  user={user}
                  onlineUsers={onlineUsers}
                  missions={missions}
                  activeMission={activeMission}
                  setActiveMissionId={setActiveMissionId}
                  onNewMission={openCffRecheck}
                  onClearTargets={openTargetClearModal}
                  clearTargetsBusy={targetClearBusy}
                  detailMission={hubSummaryOpen ? selectedCffMission : null}
                  onCloseCffDetail={closeHubSummary}
                  onOpenCffDetail={(mission) => {
                    if (!mission) return;
                    if (savingCff) return;
                    const hasChanges = editingCff && selectedCffMission
                      && JSON.stringify(cffEditForm) !== JSON.stringify(buildCffEditForm(selectedCffMission));
                    if (hasChanges && !window.confirm('เปิดรายละเอียดและทิ้งการแก้ไขที่ยังไม่ได้บันทึก?')) return;
                    setActiveMissionId(mission.id);
                    setSelectedCffMission(mission);
                    setEditingCff(false);
                    setHubSummaryOpen(true);
                  }}
                  onEditCff={handleEditCffMission}
                  editingMissionId={selectedCffMission?.id || null}
                  onCancelCff={() => {
                    setEditingCff(false);
                    if (observerMode) setSelectedCffMission(null);
                    else if (selectedCffMission) setCffEditForm(buildCffEditForm(selectedCffMission));
                  }}
                  onSaveCff={handleSaveCffEdit}
                  onStartAdjustment={handleStartAdjustmentByMethod}
                  onStartM17Adjustment={handleStartM17Adjustment}
                  onStartTpq36Adjustment={handleStartTpq36Adjustment}
                  m17AdjustDraftRows={m17AdjustDraftRows}
                  tpq36AdjustDraftRows={tpq36AdjustDraftRows}
                  editingCff={editingCff}
                  savingCff={savingCff}
                  cffEditForm={cffEditForm}
                  setCffEditForm={setCffEditForm}
	                  onOpenModal={(modal, extra) => {
	                    if (modal === 'cff') {
	                      openCffRecheck();
	                      return;
	                    }
	                    setChartModalContext(modal === 'chart' && extra?.chartMode === 'hub-preview' ? extra : null);
	                    if (modal === 'compute') {
	                      const isComputeRequest = Boolean(
	                        extra
	                        && typeof extra === 'object'
	                        && (
	                          Object.prototype.hasOwnProperty.call(extra, 'snapshot')
	                          || Object.prototype.hasOwnProperty.call(extra, 'initialFocus')
	                          || Object.prototype.hasOwnProperty.call(extra, 'onRegistrationCorrectionSaved')
	                        )
	                      );
	                      setPendingComputeSnapshot(isComputeRequest ? (extra.snapshot ?? null) : (extra ?? null));
	                      setPendingComputeMissionId(isComputeRequest ? String(extra.missionId || '') : '');
	                      setPendingComputeInitialFocus(isComputeRequest ? (extra.initialFocus ?? null) : null);
	                      setPendingRegistrationCorrectionSaved(() => (
	                        isComputeRequest && typeof extra.onRegistrationCorrectionSaved === 'function'
	                          ? extra.onRegistrationCorrectionSaved
	                          : null
	                      ));
	                    } else {
	                      setPendingComputeSnapshot(null);
	                      setPendingComputeMissionId('');
	                      setPendingComputeInitialFocus(null);
	                      setPendingRegistrationCorrectionSaved(null);
	                    }
	                    setPendingFiringPointEditId(modal === 'hub-firing-point' ? extra?.pointId || null : null);
	                    setPendingDualCreationContext(
	                      ['hub-firing-point', 'hub-hip-shoot'].includes(modal) && extra
	                        ? { firingUnitId: String(extra.firingUnitId || ''), fireStationId: String(extra.fireStationId || ''), primaryCharge: extra.primaryCharge || '', dualMode: Boolean(extra.dualMode), dualSide: extra.dualSide || '' }
	                        : null
	                    );
	                    setOpenModal(modal);
	                  }}
                  onOpenWorksheet={openMissionWorksheet}
                  onOpenFireOrderIssue={openFireOrderIssue}
                  onOpenFireSopDetail={openFireSopDetail}
                  onOpenCorrectionDetail={openCorrectionDetail}
                  onOpenRegistrationTransfer={['ADMIN', 'FDO', 'COMPUTER', 'HCO'].includes(user?.role)
                    ? openRegistrationTransfer
                    : null}
                  onDeleteFireOrder={handleDeleteFireOrder}
                  onCancelEndOfMission={handleCancelEndOfMission}
                  cancellingEndOfMissionKey={cancellingEndOfMissionKey}
                  onDeleteMission={handleDeleteCffMission}
                  deletingFireOrder={deletingFireOrder}
                  firingSheets={firingSheets}
                  selectedFiringSheetId={selectedFiringSheetId}
                  setSelectedFiringSheetId={setSelectedFiringSheetId}
                  metRecords={metRecords}
                  activeMetRecord={activeMetRecord}
                  selectedFiringUnitId={selectedFiringUnitId}
                  setSelectedFiringUnitId={setSelectedFiringUnitId}
                  selectedFiringTableCharge={selectedFiringTableCharge}
                  firingTableCharges={firingTableCharges}
                  wsConnected={!!socket?.connected}
                  onMetRecordsChanged={loadMetRecords}
                  onFiringSheetsChanged={loadFiringSheets}
                  onScenarioChanged={loadScenario}
                  observerMode={observerMode}
                  observerMapping={observerMapping}
                  canEditActiveCff={!observerMode || String(activeMission?.createdById || '') === String(user?.id || '')}
                  canRecordActiveCff={!observerMode || String(activeMission?.createdById || '') === String(user?.id || '')}
                  hiddenChartEntityIds={hiddenHubChartEntityIds}
                  chartVisibilityBusyKey={chartVisibilityBusyKey}
                  onSetChartEntityHidden={handleSetChartEntityHidden}
                  onHideChartEntity={handleHideChartEntity}
                  onEditObserver={openObserverEditor}
                  observerCoordinateBusyId={clearingObserverCoordinateId}
                  onClearObserverCoordinate={handleClearObserverCoordinate}
                  onEntityActivatorChange={handleEntityActivatorChange}
                  fdoWorkspaces={workspacesByUserId}
                  fdoWorkspacesLoading={fdoWorkspacesLoading}
                  onPublishFdoWorkspace={publishFdoWorkspace}
              />
              {!observerMode && effectiveDisplayMode !== 'dual' && (
                <ComputationPanel
                  worksheetSyncOnly
                  autoSyncWorksheet
                  currentFiringUnitId={selectedFiringUnitId || ''}
                  currentFiringPointId={currentComputationFiringPointId}
                  worksheetSyncRevision={worksheetSyncRevision}
                  firingSheets={firingSheets}
                  m17WorksheetEvidenceRows={activeM17WorksheetEvidenceRows}
                  metRecords={metRecords}
                  onOpenFiringSheet={(sheetId) => setSelectedFiringSheetId(sheetId)}
                  onSheetCreated={loadFiringSheets}
                />
              )}
            </>
          }
          queue={null}
          statusBar={effectiveDisplayMode === 'dual' ? null : (
            <StatusBar
              metRecord={activeMetRecord}
              wsConnected={!!socket?.connected}
              connectionState={connectionState}
              onlineUsers={onlineUsers}
            />
          )}
        />

        {adjustmentModals}
        {m17RecordModal}
        {tpq36RecordModal}

        <Modal
          open={openModal === 'clear-targets'}
          variant="hud-center"
          panelClassName="target-clear-modal"
          onClose={closeTargetClearModal}
          title="เคลียเป้าหมายทั้งหมด"
        >
          <div className="target-clear-surface">
            <div className="target-clear-warning" role="alert">
              <AlertTriangle size={22} strokeWidth={2.2} aria-hidden="true" />
              <div>
                <strong>การดำเนินการนี้ย้อนกลับไม่ได้</strong>
                <span>ระบบจะลบ CFF, TGT, Fire Order, Firing Sheet, หลักฐานยิง และข้อมูลปฏิบัติการของเป้าหมายทั้งหมดใน Scenario นี้</span>
              </div>
            </div>
            <dl className="target-clear-summary" aria-label="สรุปข้อมูลที่จะเคลีย">
              <div><dt>CFF / FIRE MISSION</dt><dd>{missions.length}</dd></div>
              <div><dt>MANUAL TGT</dt><dd>{(scenario?.positions || []).filter((position) => ['TARGET', 'TGT'].includes(String(position?.type || '').toUpperCase())).length}</dd></div>
              <div><dt>REGISTRATION CORRECTION</dt><dd>{scenario?.registrationCorrections?.length || 0} เก็บไว้</dd></div>
            </dl>
            <div className="target-clear-preserved">
              <strong>ข้อมูลที่คงไว้</strong>
              <span>Unit, Firing Point, Observer, FDC, MET, Safety, Audit Log และตัวแก้จาก Precision Registration</span>
            </div>
            <label className="target-clear-confirm-field" htmlFor="target-clear-confirmation">
              <span>พิมพ์ชื่อ Scenario เพื่อยืนยัน: <strong>{scenario?.name || '—'}</strong></span>
              <input
                id="target-clear-confirmation"
                type="text"
                value={targetClearConfirmation}
                onChange={(event) => {
                  setTargetClearConfirmation(event.target.value);
                  if (targetClearError) setTargetClearError('');
                }}
                autoComplete="off"
                disabled={targetClearBusy}
                aria-invalid={Boolean(targetClearError)}
                aria-describedby={targetClearError ? 'target-clear-error' : undefined}
              />
            </label>
            {targetClearError && <div id="target-clear-error" className="target-clear-error" role="alert">{targetClearError}</div>}
            <footer className="target-clear-actions">
              <button type="button" className="target-clear-cancel" onClick={closeTargetClearModal} disabled={targetClearBusy}>ยกเลิก</button>
              <button
                type="button"
                className="target-clear-confirm"
                onClick={handleClearScenarioTargets}
                disabled={targetClearBusy || targetClearConfirmation.trim() !== String(scenario?.name || '').trim()}
              >
                <Trash2 size={17} aria-hidden="true" />
                {targetClearBusy ? 'กำลังเคลีย…' : 'ยืนยันเคลียเป้าหมาย'}
              </button>
            </footer>
          </div>
        </Modal>

        {/* FIRING CHART */}
        <Modal
          open={openModal === 'chart'}
          variant="hud-fullscreen"
          onClose={() => {
            setOpenModal(null);
            setChartModalContext(null);
          }}
          title={isHubPreviewChartModal ? 'FIRING CHART PREVIEW' : 'FIRING CHART'}
        >
          <div className="h-full min-h-0 overflow-hidden">
            <FiringChart
              positionEditRequest={isHubPreviewChartModal ? null : positionEditRequest}
              onPositionEditHandled={isHubPreviewChartModal ? undefined : () => setPositionEditRequest(null)}
              {...hubPreviewChartProps}
            />
          </div>
        </Modal>

        {/* CFF RECHECK */}
        <Modal
          open={openModal === 'cff-recheck'}
          variant="hud-center"
          panelClassName="w-[50vw] max-w-[94vw] cff-recheck-modal"
          onClose={closeCffRecheck}
          title="Warning Order"
        >
          <div className="cff-recheck-surface">
            <div className="cff-recheck-options" role="list" aria-label="เลือกประเภทภารกิจยิง">
              {WARNING_ORDERS.map((warningOrder) => {
                const meta = getCffWarningMeta(warningOrder);
                return (
                  <button
                    key={warningOrder}
                    type="button"
                    className={`cff-recheck-option cff-recheck-${meta.tone}`}
                    onClick={() => handleSelectCffWarningOrder(warningOrder)}
                  >
                    <span className="cff-recheck-abbr">{meta.abbr}</span>
                    <span className="cff-recheck-name">{meta.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </Modal>

        {/* CALL FOR FIRE */}
        <Modal
          open={openModal === 'cff'}
          variant={cffModalIsSuppression || effectiveDisplayMode === 'hub' ? 'hud-center' : 'hud-right'}
          panelClassName={`${effectiveDisplayMode === 'hub' ? 'w-[96vw] max-w-none h-[88vh] max-h-[88vh]' : 'w-[96vw] max-w-none'} cff-call-fire-modal ${cffModalIsShortSuppression ? 'cff-call-fire-modal-suppression-short' : ''} ${cffModalIsImmediateSuppression ? 'cff-call-fire-modal-immediate-suppression' : ''}`}
          onClose={closeCffModal}
          title="CALL FOR FIRE"
        >
          <div className="cff-call-fire-panel flex-1 min-h-0 overflow-hidden p-2.5">
            <CFFForm
              key={`${cffComposerResetKey}-${pendingCffWarningOrder}`}
              initialWarningOrder={pendingCffWarningOrder}
              lockWarningOrder
              lockedObserverId={observerMode ? observerMapping?.observerId : ''}
              onSubmitted={() => {
                closeCffModal();
                loadScenario?.();
              }}
            />
          </div>
        </Modal>

        {/* COMPUTE — focus view for HUB mode */}
	        <Modal
	          open={openModal === 'compute'}
	          variant="hud-center"
	          panelClassName="w-[96vw] max-w-none"
	          onClose={() => {
	            setOpenModal(null);
	            setPendingComputeSnapshot(null);
	            setPendingComputeMissionId('');
	            setPendingComputeInitialFocus(null);
	            setPendingRegistrationCorrectionSaved(null);
	          }}
	          title="PRIMARY COMPUTATION DETAIL"
	        >
	          <div className="overflow-auto">
	            <ComputationPanel
	              readOnly
	              currentFiringUnitId={selectedFiringUnitId || ''}
	              currentFiringPointId={currentComputationFiringPointId}
	              previewSnapshot={pendingComputeSnapshot}
	              missionOverride={pendingComputeMissionId ? missions.find((mission) => String(mission.id) === String(pendingComputeMissionId)) || null : null}
	              initialFocus={pendingComputeInitialFocus}
	              onRegistrationCorrectionSaved={pendingRegistrationCorrectionSaved}
	              firingSheets={firingSheets}
                m17WorksheetEvidenceRows={activeM17WorksheetEvidenceRows}
              metRecords={metRecords}
              onOpenFiringSheet={(sheetId) => { setSelectedFiringSheetId(sheetId); setOpenModal('sheet'); }}
              onSheetCreated={loadFiringSheets}
            />
          </div>
        </Modal>

        {/* REGISTRATION — ComputationPanel in ROF mode */}
        <Modal open={openModal === 'registration'} variant="hud-center" panelClassName="w-[96vw] max-w-none" onClose={() => setOpenModal(null)} title="REGISTRATION">
          <div className="p-4 overflow-auto">
            <ComputationPanel
              recordOfFireOnly
              autoSyncWorksheet
              currentFiringUnitId={selectedFiringUnitId || ''}
              currentFiringPointId={currentComputationFiringPointId}
              worksheetSyncRevision={worksheetSyncRevision}
              firingSheets={firingSheets}
              m17WorksheetEvidenceRows={activeM17WorksheetEvidenceRows}
              metRecords={metRecords}
              onOpenFiringSheet={(sheetId) => { setSelectedFiringSheetId(sheetId); setOpenModal('sheet'); }}
              onSheetCreated={loadFiringSheets}
            />
          </div>
        </Modal>

        {/* MET CORRECTION */}
        <Modal
          open={openModal === 'met'}
          variant="hud-center"
          panelClassName="w-[96vw] max-w-none h-[88vh] max-h-[88vh] overflow-hidden"
          onClose={() => {
            setOpenModal(null);
            setMetWorkspaceRecordId(null);
          }}
          title="MET"
        >
          <div className="flex h-full min-h-0 gap-2 overflow-hidden">
            <div className="h-full w-60 shrink-0 overflow-hidden border border-fdc-border bg-fdc-dark">
              <MetSidebar
                records={metRecords}
                activeMode={activeMetWorkspaceMode}
                onModeChange={handleSelectMetWorkspaceMode}
              />
            </div>
            <div className="h-full min-h-0 min-w-0 flex-1 overflow-hidden">
              {renderMetWorkspaceContent()}
            </div>
          </div>
        </Modal>
        {renderMetRecordSheetModal(openModal === 'met')}

        <Modal
          open={openModal === 'hub-firing-point'}
          variant="hud-center"
          panelClassName="w-[64vw] max-w-3xl max-h-[84vh]"
          onClose={() => { setOpenModal(null); setPendingFiringPointEditId(null); setPendingDualCreationContext(null); }}
          title="Firing Points"
          headerContent={pendingFiringPoint ? (
            <div className="fp-edit-modal-header">
              <div className="fp-edit-modal-title">
                <span>{pendingFiringPoint.name || 'Firing Point'}</span>
                {pendingFiringPointActive && <strong>ACTIVE</strong>}
              </div>
              <div className="fp-edit-modal-meta">
                {formatFiringUnitName(pendingFiringPointUnit, 'FU —')}
                {' · '}E{formatScenarioGridCoord(pendingFiringPoint.easting, scenario?.llhcEasting)}
                {' '}N{formatScenarioGridCoord(pendingFiringPoint.northing, scenario?.llhcNorthing)}
                {' '}ALT {pendingFiringPoint.altitude}
              </div>
            </div>
          ) : null}
        >
          <div className="max-h-[calc(84vh-44px)] overflow-auto p-4">
            <FiringPointManager
              scenarioId={scenario?.id}
              scenario={scenario}
              units={creationFiringUnits}
              points={scenario?.firingPoints || []}
              primaryCharge={pendingDualCreationContext?.primaryCharge || selectedFiringTableCharge?.charge || ''}
              initialEditPointId={pendingFiringPointEditId}
              initialFiringUnitId={pendingDualCreationContext?.firingUnitId}
              isolated
              onUpdate={async () => { await loadScenario(); }}
              onSaved={() => { setOpenModal(null); setPendingFiringPointEditId(null); setPendingDualCreationContext(null); }}
            />
          </div>
        </Modal>

        <Modal
          open={openModal === 'hub-hip-shoot'}
          variant="hud-center"
          panelClassName="w-[80vw] max-w-none h-[88vh] max-h-[88vh]"
          onClose={() => { setOpenModal(null); setPendingDualCreationContext(null); }}
          title="Hip Shoot"
        >
          <div className="h-full overflow-hidden p-4">
            <HipShootFiringPointManager
              scenarioId={scenario?.id}
              scenario={scenario}
              units={creationFiringUnits}
              primaryCharge={pendingDualCreationContext?.primaryCharge || selectedFiringTableCharge?.charge || ''}
              initialFiringUnitId={pendingDualCreationContext?.firingUnitId}
              onUpdate={async () => { await loadScenario(); }}
              onSaved={() => { setOpenModal(null); setPendingDualCreationContext(null); }}
            />
          </div>
        </Modal>

        <Modal
          open={openModal === 'hub-unit-detail' || openModal === 'hub-firing-unit'}
          variant="hud-center"
          panelClassName="unit-detail-modal-panel w-[90vw] max-w-none h-[90dvh] max-h-[90dvh] overflow-hidden"
          bodyClassName="unit-detail-modal-body"
          onClose={() => { setOpenModal(null); setPendingObserverEditId(null); }}
          title="UNIT DETAIL"
        >
          <div className="unit-detail-modal-content">
            <UnitDetailManager
              initialTab={pendingObserverEditId ? 'observer' : 'firing-unit'}
              initialObserverId={pendingObserverEditId}
              showTitle={false}
              className="unit-detail-modal-surface"
            />
          </div>
        </Modal>

        <Modal
          open={openModal === 'hub-entity'}
          variant="hud-center"
          panelClassName="entity-modal-panel"
          bodyClassName="overflow-hidden"
          accessible
          onClose={() => setOpenModal(null)}
          title="FIRE MISSION ENTITY RELATIONSHIPS"
        >
          <EntityRelationshipViewer
            scenario={scenario}
            missions={missions}
            socket={socket}
            controlsPlacement="modal-header"
            canEdit={['ADMIN', 'FDO', 'COMPUTER'].includes(user.role)}
            lastServerEvent={lastServerEvent}
            onRefresh={() => loadScenario({ source: 'entity-inline-edit' }, { immediate: true })}
            activationTargets={entityActivationTargets}
            onActivateContext={handleEntityContextActivation}
          />
        </Modal>

        <AdminMemberModal
          open={openModal === 'admin-members'}
          onClose={() => setOpenModal(null)}
          refreshRevision={adminUsersRevision}
          onPendingCountChange={setAdminPendingCount}
        />

        <Modal
          open={openModal === 'hub-target-list'}
          variant="hud-center"
          panelClassName="w-[92vw] max-w-6xl h-[86vh] max-h-[86vh]"
          onClose={() => setOpenModal(null)}
          title="TARGET LIST"
          headerActions={<button type="button" className="target-readonly-open" onClick={() => setOpenModal('hub-target-readonly')}>หมายเลข / ว.แล่น</button>}
        >
          <div className="h-full min-h-0 overflow-hidden p-4">
            <TargetListModal
              scenario={scenario}
              missions={missions}
              activeMissionId={activeMission?.id || ''}
              onSelectMission={(mission) => {
                if (mission?.id) setActiveMissionId(mission.id);
              }}
            />
          </div>
        </Modal>

        <Modal
          open={openModal === 'hub-target-readonly'}
          onClose={() => setOpenModal(null)}
          accessible
          title="TGT LIST"
          panelClassName="target-readonly-modal"
          bodyClassName="target-readonly-modal-body"
        >
          <TargetReadOnlyReport scenario={scenario} missions={missions} />
          <footer className="target-readonly-footer"><button type="button" className="target-readonly-close" onClick={() => setOpenModal(null)}>ปิด</button></footer>
        </Modal>

        <Modal
          open={openModal === 'correction-detail'}
          variant="hud-center"
          panelClassName="w-[96vw] max-w-none h-[88vh] max-h-[88vh]"
          onClose={() => { setOpenModal(null); setCorrectionDetail(null); setCorrectionDetailMetTab('subsequent'); }}
          title={
            correctionDetail?.type === 'registration'
              ? 'CORRECTION DETAIL — PRECISION REGISTRATION'
              : correctionDetailMode === 'subsequent'
                ? 'CORRECTION DETAIL — MET TO TARGET'
                : correctionDetailMode === 'concurrent'
                  ? 'CORRECTION DETAIL — CONC MET'
                  : 'CORRECTION DETAIL — MET + VE'
          }
          headerActions={correctionDetail?.type === 'met'
            ? renderMetCorrectionHeaderActions({
              showTabs: isMetToTargetDetail,
              hasConcurrent: Boolean(correctionDetailRelatedConcurrentRecord),
            })
            : null}
        >
          <div className="h-full min-h-0 overflow-hidden">
            {correctionDetail?.type === 'registration' ? (
              <div className="h-full min-h-0 overflow-auto">
                <RegistrationCorrectionDetail correction={correctionDetail.correction} />
              </div>
            ) : (
              <MetCorrectionDetail
                record={correctionDetail?.record}
                relatedConcurrentRecord={correctionDetailRelatedConcurrentRecord}
                activeTab={correctionDetailMetTab}
                showCellNumbers={showMetCorrectionCellNumbers}
              />
            )}
          </div>
        </Modal>

        <RegistrationTransferModal
          open={Boolean(registrationTransferCorrection)}
          onClose={() => setRegistrationTransferCorrection(null)}
          scenario={scenario}
          correction={registrationTransferCorrection}
          onTransferred={async () => {
            await loadScenario();
            toast.success('สร้างตัวแก้ถ่ายทอดให้หน่วยยิงปลายทางแล้ว');
          }}
        />

        {/* FIRE COMMAND & ORDER */}
        <Modal
          open={openModal === 'fireorder'}
          variant="hud-center"
          panelClassName="w-[96vw] max-w-5xl"
          onClose={() => {
            setOpenModal(null);
            setPendingFireOrderComputation(null);
            setPendingFireOrderMissionId('');
            setPendingFireOrderFiringUnitId('');
            setPendingFireOrderReissue(false);
            setPendingFireOrderPreviousExecutionId('');
          }}
          title={pendingFireOrderReissue ? 'ออกคำสั่งยิงใหม่' : 'ออกคำสั่งการยิงเริ่มแรก'}
        >
          <div className="flex h-full min-h-0 justify-center overflow-auto p-4">
            <FireOrderPanel
              setupDefaults={pendingFireOrderComputation?.controls || null}
              computationSnapshot={pendingFireOrderComputation}
              missionOverride={pendingFireOrderMissionId ? missions.find((mission) => String(mission.id) === String(pendingFireOrderMissionId)) || null : null}
              firingUnitOverride={pendingFireOrderFiringUnitId ? scenario?.firingUnits?.find((unit) => String(unit.id) === String(pendingFireOrderFiringUnitId)) || null : null}
              reissue={pendingFireOrderReissue}
              previousExecutionId={pendingFireOrderPreviousExecutionId}
              onSuccess={() => {
                setPendingFireOrderComputation(null);
                setPendingFireOrderMissionId('');
                setPendingFireOrderFiringUnitId('');
                setPendingFireOrderReissue(false);
                setPendingFireOrderPreviousExecutionId('');
                setOpenModal(null);
              }}
            />
          </div>
        </Modal>

        <Modal
          open={openModal === 'fire-sop-detail'}
          variant="hud-center"
          panelClassName="w-[760px] max-w-[94vw]"
          onClose={() => { setOpenModal(null); setFireSopDetail(null); }}
          title={fireSopDetail?.mode === 'fireCommand' ? 'FIRE COMMAND SOP' : 'FIRE ORDER SOP'}
        >
          <div className="p-4">
            <FireSopDetail
              scenario={scenario}
              selectedUnitId={fireSopDetail?.unitId || selectedFiringUnitId}
              mode={fireSopDetail?.mode || 'fireOrder'}
            />
          </div>
        </Modal>

        {/* FIRING SHEET */}
        <Modal
          open={openModal === 'sheet'}
          variant="hud-fullscreen"
          onClose={closeMissionWorksheetModal}
          title="FIRING SHEET"
          headerActions={
            <div className="firing-sheet-header-actions">
              {dualMassFireSheetTabs.length > 0 && (
                <div className="firing-sheet-mass-tabs" role="tablist" aria-label="เลือก Firing Sheet ของ Mass Fire">
                  {dualMassFireSheetTabs.map((tab) => {
                    const active = String(tab.id) === String(dualWorksheet?.selectedId || '');
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        className={`firing-sheet-mass-tab ${active ? 'is-active' : ''}`}
                        onClick={() => setDualWorksheet((current) => current ? { ...current, selectedId: tab.id } : current)}
                        title={tab.label}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              )}
              {dualMassFireSheetTabs.length === 0 && executionSheetTabs.length > 0 && (
                <div className="firing-sheet-execution-tabs" role="tablist" aria-label="เลือกครั้งที่ออกคำสั่งยิง">
                  {executionSheetTabs.map((tab) => {
                    const selectedId = dualWorksheet?.selectedId || selectedFiringSheetId;
                    const active = String(tab.id) === String(selectedId || '');
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        className={`firing-sheet-execution-tab ${active ? 'is-active' : ''}`}
                        onClick={() => {
                          if (dualWorksheet) {
                            setDualWorksheet((current) => current ? { ...current, selectedId: tab.id } : current);
                          } else {
                            setSelectedFiringSheetId(tab.id);
                          }
                        }}
                        title={`${tab.targetNumber || 'TARGET'} ${tab.executionLabel}`}
                      >
                        <ExecutionTargetLabel
                          targetNumber={tab.targetNumber || 'TARGET'}
                          executionLabel={tab.executionLabel}
                        />
                      </button>
                    );
                  })}
                </div>
              )}
              <button
                type="button"
                className={`firing-sheet-cell-number-toggle ${showFiringSheetCellNumbers ? 'is-on' : 'is-off'}`}
                onClick={() => setShowFiringSheetCellNumbers((value) => !value)}
                aria-pressed={showFiringSheetCellNumbers}
                title={showFiringSheetCellNumbers ? 'ซ่อนตัวเลขประจำ Cell' : 'แสดงตัวเลขประจำ Cell'}
              >
                <span>CELL NO</span>
                <b>{showFiringSheetCellNumbers ? 'ON' : 'OFF'}</b>
              </button>
            </div>
          }
        >
          <div className="flex h-full min-h-0 items-center justify-center overflow-hidden p-3" style={{ background: 'var(--fdc-on-yellow)' }}>
            {dualWorksheet?.loading ? (
              <div className="text-center text-fdc-muted">กำลังโหลด Firing Sheet</div>
            ) : !modalActiveFiringSheet || (dualWorksheet && !modalActiveFiringSheet.cellValues) ? (
              <div className={`text-center ${dualWorksheet?.error ? 'text-red-300' : 'text-fdc-muted'}`}>
                <div className="text-detail font-bold tracking-widest uppercase">
                  {dualWorksheet?.error || 'ยังไม่มี Worksheet'}
                </div>
                <div className="mt-1 text-label">
                  {dualWorksheet?.error ? 'ระบบจะไม่เปิด Firing Sheet ของหน่วยอื่นแทน' : 'ออกคำสั่งการยิงเริ่มแรกก่อน'}
                </div>
              </div>
            ) : (
              <div className="firing-sheet-modal-sheet relative overflow-hidden" style={{ aspectRatio: '297 / 210', width: '100%', maxHeight: '100%' }}>
                <div className="absolute inset-0">
                  <ComputationPanel
                    worksheetOnly
                    readOnly={modalFiringSheetReadOnly}
                    observerMessage={modalActiveFiringSheet?.observerMessage || null}
                    allowObserverMessage={canComposeObserverMessageFromModal}
                    onObserverMessageSent={async () => {
                      if (dualWorksheet) await loadDualFiringSheets();
                      else await loadFiringSheets();
                    }}
                    worksheetFontSizeDelta={4}
                    firingSheetId={modalActiveFiringSheet?.id || null}
                    sheetCellValues={modalActiveFiringSheet?.cellValues ?? null}
                    preserveSavedWorksheetCells={Boolean(dualWorksheet || modalActiveFiringSheet?.fireOrder?.massFire?.groupId)}
                    missionOverride={modalFiringSheetMission}
                    previewSnapshot={modalActiveFiringSheet?.fireOrder?.computationSnapshot || null}
                    showWorksheetCellNumbers={showFiringSheetCellNumbers}
                    onSheetCreated={dualWorksheet ? undefined : loadFiringSheets}
                    firingSheets={modalFiringSheets}
                    m17WorksheetEvidenceRows={dualWorksheet ? [] : activeM17WorksheetEvidenceRows}
                    metRecords={metRecords}
                    onOpenFiringSheet={(sheetId) => {
                      if (dualWorksheet) setDualWorksheet((current) => current ? { ...current, selectedId: sheetId } : current);
                      else setSelectedFiringSheetId(sheetId);
                    }}
                  />
                </div>
              </div>
            )}
          </div>
        </Modal>

        {/* FIRING TABLE */}
        <Modal open={openModal === 'table'} variant="hud-fullscreen" onClose={() => setOpenModal(null)} title="FIRING TABLE">
          <div className="flex h-full min-h-0 overflow-hidden">
            <div className="w-48 flex-shrink-0 border-r border-fdc-border overflow-y-auto">
              <FiringTableSidebar
                charges={firingTableCharges}
                selectedKey={selectedFiringTableCharge?.key}
                onSelect={setSelectedFiringTableCharge}
              />
            </div>
            <div className="min-w-0 flex-1 overflow-hidden p-4">
              <FiringTablePanel selectedCharge={selectedFiringTableCharge} fillHeight />
            </div>
          </div>
        </Modal>

        <Modal
          open={openModal === 'unit-log'}
          variant="hud-center"
          panelClassName="unit-log-modal-panel"
          bodyClassName="unit-log-modal-body"
          accessible
          onClose={() => setOpenModal(null)}
          title="UNIT ACTIVITY LOG"
        >
          <UnitActivityLogViewer
            scenario={scenario}
            socket={socket}
            selectedUnitId={selectedFiringUnitId}
            allowAllUnits={user.role === 'ADMIN'}
          />
        </Modal>

      </>
    );
  }

  const classicFireOrder = activeMission?.fireOrder || {};
  const classicFireAlertContext = {
    scenarioId: scenario?.id,
    missionId: activeMission?.id,
    firingUnitId: getFireOrderFiringUnitId({
      computationSnapshot: classicFireOrder.computationSnapshot,
      setupDefaults: classicFireOrder.computationSetup || classicFireOrder.controls,
      mission: activeMission,
    }) || classicFireOrder.firingUnitId || selectedFiringUnitId,
    firingPointId: getFireOrderFiringPointId(classicFireOrder) || safetySidebarFiringPointId,
  };

  return (
    <div className="h-screen flex flex-col bg-fdc-black overflow-hidden">
      <FireAlertOverlay
        socket={socket}
        shouldDisplay={(alert) => matchesAnyFireContext(alert, [classicFireAlertContext])}
      />

      {/* ── Single Header Row ── */}
      <div className="bg-fdc-dark border-b-2 border-fdc-olive/50 px-3 no-print flex items-stretch gap-2 flex-shrink-0"
        style={{ boxShadow: '0 2px 10px rgba(74,99,32,0.2)' }}
      >
        {/* Logo + scenario name */}
        <div className="flex items-center gap-2 pr-3 border-r border-fdc-border py-1.5 flex-shrink-0 min-w-0 max-w-[200px]">
          <svg width="20" height="20" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" className="shrink-0">
            <circle cx="32" cy="32" r="29" stroke="#4A6320" strokeWidth="1.5" opacity="0.6"/>
            <rect x="14" y="29" width="26" height="6" rx="1" fill="#628030"/>
            <rect x="37" y="27" width="9" height="10" rx="1" fill="#4A6320"/>
            <circle cx="21" cy="38" r="5" stroke="var(--fdc-yellow-border)" strokeWidth="1.5" fill="none"/>
          </svg>
          <span className="text-fdc-yellow-text font-bold text-xs tracking-wide truncate" style={{ fontFamily: 'var(--font-family-heading)' }}>{scenario.name}</span>
        </div>

        {/* Tabs — fill remaining space */}
        <div className="flex items-end gap-0.5 overflow-x-auto flex-1 min-w-0">
          {availableTabs.map(t => (
            <button
              key={t.id}
              className={tab === t.id ? 'tab-active' : 'tab-inactive'}
              onClick={() => setTab(t.id)}
            >
              {t.icon ? <span className="mr-1">{t.icon}</span> : null}{t.label}
            </button>
          ))}
        </div>

        {/* Right: role + theme + logout */}
        <div className="flex items-center gap-1.5 pl-2 border-l border-fdc-border flex-shrink-0 py-1.5">
          <div className={`px-2 py-0.5 rounded-sm border text-xs font-bold tracking-widest ${ROLE_BG[user.role]} ${ROLE_COLOR[user.role]}`}
            style={{ fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-value)' }}
          >
            {user.role}
          </div>
          <button
            className="text-xs font-bold tracking-wider px-2 py-1 border border-fdc-yellow-border text-fdc-muted hover:text-fdc-yellow-text hover:border-fdc-yellow-border transition-colors flex-shrink-0"
            onClick={() => { setOpenModal(null); setDisplayMode('hub'); localStorage.setItem('fdc-display-mode', 'hub'); }}
            title="Switch to HUB mode"
            style={{ fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-micro)' }}
          >
            HUB
          </button>
          <ThemeToggle theme={theme} toggle={toggle} />
          <AlertSoundSettingsButton
            className="flex min-h-8 min-w-8 flex-shrink-0 items-center justify-center border border-fdc-border text-fdc-muted transition-colors hover:border-lime-400 hover:text-lime-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-300"
          />
          <button
            className="text-xs text-fdc-muted hover:text-red-400 px-1.5 py-1 rounded-sm hover:bg-red-900/20 transition-colors"
            onClick={logout}
          >
            ออก
          </button>
        </div>
      </div>

      {tab !== 'compute' && tab !== 'registration' && (
        <ComputationPanel
          worksheetSyncOnly
          autoSyncWorksheet
          currentFiringUnitId={selectedFiringUnitId || ''}
          currentFiringPointId={currentComputationFiringPointId}
          worksheetSyncRevision={worksheetSyncRevision}
          firingSheets={firingSheets}
          m17WorksheetEvidenceRows={activeM17WorksheetEvidenceRows}
          metRecords={metRecords}
          onOpenFiringSheet={(sheetId) => setSelectedFiringSheetId(sheetId)}
          onSheetCreated={loadFiringSheets}
        />
      )}

      {/* ── Body: Sidebar + Content ── */}
      <div className="flex flex-1 overflow-hidden">

        {/* Mission Sidebar */}
        <div
          className={`flex-shrink-0 bg-fdc-dark border-r border-fdc-border flex flex-col no-print transition-all duration-200 ${
            tab === 'entity' ? 'w-0 overflow-hidden border-r-0' : sidebarOpen ? 'w-60' : 'w-10'
          }`}
          style={{ boxShadow: '2px 0 8px rgba(0,0,0,0.3)' }}
        >
          {/* Sidebar header with collapse toggle */}
	          {tab === 'met' && sidebarOpen ? (
	            <div className="flex items-center justify-between px-2 py-2 border-b border-fdc-border flex-shrink-0">
	              <span className="text-xs font-bold tracking-widest text-fdc-yellow-text uppercase truncate" style={{ fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-value)' }}>
	                MET
	              </span>
	              <button
	                onClick={() => setSidebarOpen(o => !o)}
	                className="flex-shrink-0 w-6 h-6 flex items-center justify-center rounded-sm hover:bg-fdc-panel text-fdc-muted hover:text-fdc-lime transition-colors text-xs ml-auto"
	                title="ย่อ sidebar"
	              >
	                «
	              </button>
	            </div>
          ) : (
            <div className="flex items-center justify-between px-2 py-2 border-b border-fdc-border flex-shrink-0">
              {sidebarOpen && (
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs font-bold tracking-widest text-fdc-yellow-text uppercase truncate"
                    style={{ fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-value)' }}
                  >
                    {sidebarTitle}
                  </span>
                  {tab !== 'chart' && pendingCount > 0 && (
                    <span className="bg-red-700/70 text-red-200 text-xs px-1.5 py-0.5 rounded-sm font-bold leading-none">
                      {pendingCount}
                    </span>
                  )}
                  <span className="text-fdc-muted/60 text-xs ml-auto">{sidebarCount}</span>
                </div>
              )}
              <button
                onClick={() => setSidebarOpen(o => !o)}
                className="flex-shrink-0 w-6 h-6 flex items-center justify-center rounded-sm hover:bg-fdc-panel text-fdc-muted hover:text-fdc-lime transition-colors text-xs ml-auto"
                title={sidebarOpen ? 'ย่อ sidebar' : 'ขยาย sidebar'}
              >
                {sidebarOpen ? '«' : '»'}
              </button>
            </div>
          )}

          {/* Sidebar list */}
          {sidebarOpen && (
            <div className={`flex-1 ${tab === 'cff' || tab === 'registration' || tab === 'met' || tab === 'sheet' ? 'overflow-hidden' : 'overflow-y-auto'}`}>
              {tab === 'chart' ? (
                <PositionSidebar
                  onEditPosition={(positionId) => setPositionEditRequest({ positionId, nonce: Date.now() })}
                  onClearEditRequest={() => setPositionEditRequest(null)}
                />
              ) : tab === 'cff' ? (
                <CFFSidebar
                  missions={missions}
                  activeMissionId={activeMission?.id}
                  onSelect={handleSelectCffMission}
                  onDelete={handleDeleteCffMission}
                  canDelete={['ADMIN', 'FDO', 'COMPUTER', 'HCO'].includes(user.role)}
                  safetyConfig={scenario?.safetyConfig}
                  attentionUser={user}
                  attentionFireStations={scenario?.fireStations || []}
                  attentionHierarchyEdges={scenario?.fdcHierarchyEdges || []}
                />
              ) : tab === 'compute' || tab === 'special-correction' || tab === 'registration' || tab === 'sheet' ? (
                <CFFSidebar
                  missions={missions}
                  activeMissionId={activeMission?.id}
                  onSelect={(mission) => {
                    setActiveMissionId(mission.id);
                    if (tab === 'sheet') setSelectedFiringSheetId(null);
                  }}
                  onDelete={handleDeleteCffMission}
                  canDelete={['ADMIN', 'FDO', 'COMPUTER', 'HCO'].includes(user.role)}
                  safetyConfig={scenario?.safetyConfig}
                  attentionUser={user}
                  attentionFireStations={scenario?.fireStations || []}
                  attentionHierarchyEdges={scenario?.fdcHierarchyEdges || []}
                />
              ) : tab === 'firing-table' ? (
                <FiringTableSidebar
                  charges={firingTableCharges}
                  selectedKey={selectedFiringTableCharge?.key || ''}
                  onSelect={setSelectedFiringTableCharge}
                />
              ) : tab === 'met' ? (
                <MetSidebar
                  records={metRecords}
                  activeMode={activeMetWorkspaceMode}
                  onModeChange={handleSelectMetWorkspaceMode}
                />
              ) : tab === 'safety' ? (
                <div className="flex flex-col gap-0">
                  <div className="px-3 py-2 text-micro font-bold tracking-widest uppercase text-fdc-muted border-b border-fdc-border">
                    Firing Point
                  </div>
                  {operationalFiringUnits.length === 0 ? (
                    <div className="px-3 py-4 text-center font-numeric text-fdc-muted/60" style={{ fontSize: 'var(--font-size-label)' }}>
                      ยังไม่มี Firing Unit
                    </div>
                  ) : (
                    operationalFiringUnits.map(unit => {
                      const unitPoints = (scenario?.firingPoints || []).filter(point => point.firingUnitId === unit.id);
                      const name = formatFiringUnitName(unit, `Unit ${unit.id}`);
                      return (
                        <div key={unit.id} className="border-b border-fdc-grid/20 px-2 py-2">
                          <div className="mb-1 flex items-center justify-between gap-2">
                            <span
                              className="truncate font-bold text-fdc-yellow-text tracking-widest leading-tight"
                              style={{ fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-detail)' }}
                            >
                              {name}
                            </span>
                            <span className="font-numeric text-micro text-fdc-muted">{unitPoints.length}</span>
                          </div>
                          {unitPoints.length === 0 ? (
                            <div className="py-1 text-label text-fdc-muted/60">ยังไม่มีที่ตั้งยิง</div>
                          ) : (
                            <div className="space-y-1">
                              {unitPoints.map(point => {
                                const isActive = String(unit.id) === String(safetySidebarGunId)
                                  && String(point.id) === String(safetySidebarFiringPointId);
                                return (
                                  <button
                                    key={point.id}
                                    type="button"
                                    className={`w-full rounded-sm border px-2 py-1.5 text-left transition ${
                                      isActive
                                        ? 'border-fdc-olive bg-fdc-olive/20 text-fdc-lime'
                                        : 'border-fdc-grid/50 bg-fdc-panel/25 text-fdc-yellow-text hover:border-fdc-olive/50 hover:bg-fdc-panel'
                                    }`}
                                    onClick={() => handleSelectSafetyFiringPoint(unit, point)}
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="truncate text-detail font-bold">{point.name}</span>
                                      {isActive && <span className="text-micro font-bold tracking-widest">ACTIVE</span>}
                                    </div>
                                    <div className="mt-0.5 truncate font-numeric text-micro text-fdc-muted">
                                      E{formatScenarioGridCoord(point.easting, scenario.llhcEasting)}
                                      {' '}N{formatScenarioGridCoord(point.northing, scenario.llhcNorthing)}
                                      {' '}ALT {point.altitude}
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              ) : tab === 'fireorder' || tab === 'log' ? (
                <div className="flex flex-col gap-0">
                  <div className="px-3 py-2 text-micro font-bold tracking-widest uppercase text-fdc-muted border-b border-fdc-border">
                    {tab === 'log' ? 'Firing Unit — Log' : 'Firing Unit — SOP'}
                  </div>
                  {operationalFiringUnits.length === 0 ? (
                    <div className="px-3 py-4 text-label text-fdc-muted text-center">ไม่มีหน่วยยิง</div>
                  ) : (
                    operationalFiringUnits.map(unit => (
                      <button
                        key={unit.id}
                        onClick={() => setSelectedFiringUnitId(unit.id)}
                        className={`w-full text-left px-3 py-2.5 border-b border-fdc-border/50 transition-colors ${
                          selectedFiringUnitId === unit.id
                            ? 'bg-fdc-olive/20 text-fdc-lime'
                            : 'text-fdc-yellow-text hover:bg-fdc-olive/10'
                        }`}
                      >
                        <div className="text-detail font-bold font-numeric leading-tight">{formatFiringUnitName(unit, `Unit ${unit.id}`)}</div>
                        {unit.callSign && (
                          <div className="text-label text-fdc-muted leading-tight mt-0.5">{unit.callSign}</div>
                        )}
                      </button>
                    ))
                  )}
                </div>
              ) : (
                <MissionList
                  missions={missions}
                  activeMissionId={activeMission?.id}
                  onSelect={setActiveMissionId}
                />
              )}
            </div>
          )}
        </div>

        {/* Main content */}
        <div className="flex-1 flex flex-col overflow-hidden min-w-0">
          <div className={`flex-1 min-h-0 ${tab === 'sheet' || tab === 'log' ? 'overflow-hidden p-0' : tab === 'cff' || tab === 'compute' || tab === 'special-correction' || tab === 'registration' || tab === 'chart' || tab === 'met' || tab === 'fireorder' || tab === 'safety' || tab === 'entity' ? 'overflow-hidden p-2' : 'overflow-auto p-4'}`}>
            {tab === 'chart'       && <FiringChart positionEditRequest={positionEditRequest} onPositionEditHandled={() => setPositionEditRequest(null)} />}
            {tab === 'cff'         && <CFFForm key={cffComposerResetKey} />}
            {tab === 'fireorder'   && <FireCommandOrderPanel selectedUnitId={selectedFiringUnitId} />}
            {tab === 'compute'     && (
              <ComputationPanel
                autoSyncWorksheet
                currentFiringUnitId={selectedFiringUnitId || ''}
                currentFiringPointId={currentComputationFiringPointId}
                worksheetSyncRevision={worksheetSyncRevision}
                firingSheets={firingSheets}
                m17WorksheetEvidenceRows={activeM17WorksheetEvidenceRows}
                metRecords={metRecords}
                onOpenFiringSheet={(sheetId) => { setSelectedFiringSheetId(sheetId); setTab('sheet'); }}
                onSheetCreated={loadFiringSheets}
              />
            )}
            {tab === 'special-correction' && (
              <SpecialCorrectionPanel
                metRecords={metRecords}
                onRecordsChanged={loadMetRecords}
                firingSheets={firingSheets}
                onSheetsChanged={loadFiringSheets}
                activeFiringUnitId={selectedFiringUnitId || ''}
                activeFiringPointId={currentComputationFiringPointId || ''}
                primaryCharge={selectedFiringTableCharge?.charge || activeMission?.computedData?.config?.charge || activeMission?.computedData?.charge || ''}
                primaryFiringConditions={{
                  charge: selectedFiringTableCharge?.charge || activeMission?.computedData?.config?.charge || activeMission?.computedData?.charge || '',
                  weaponType: selectedFiringTableCharge?.weaponType || activeMission?.computedData?.config?.weaponType || activeMission?.computedData?.weaponType || '',
                  curve: activeMission?.computedData?.config?.curve ?? activeMission?.computedData?.curve ?? 0,
                }}
              />
            )}
            {tab === 'registration' && (
              <ComputationPanel
                recordOfFireOnly
                autoSyncWorksheet
                currentFiringUnitId={selectedFiringUnitId || ''}
                currentFiringPointId={currentComputationFiringPointId}
                worksheetSyncRevision={worksheetSyncRevision}
                firingSheets={firingSheets}
                m17WorksheetEvidenceRows={activeM17WorksheetEvidenceRows}
                metRecords={metRecords}
                onOpenFiringSheet={(sheetId) => { setSelectedFiringSheetId(sheetId); setTab('sheet'); }}
                onSheetCreated={loadFiringSheets}
              />
            )}
            {tab === 'met'         && renderMetWorkspaceContent()}
            {tab === 'sheet'       && (
              <div className="flex h-full min-h-0 items-center justify-center overflow-hidden p-3" style={{ background: 'var(--fdc-on-yellow)' }}>
                {!activeFiringSheet ? (
                  <div className="text-center text-fdc-muted">
                    <div className="text-detail font-bold tracking-widest uppercase">ยังไม่มี Worksheet</div>
                    <div className="mt-1 text-label">ออกคำสั่งการยิงเริ่มแรกก่อน</div>
                  </div>
                ) : (
                  <div
                    className="relative overflow-hidden"
                    style={{ aspectRatio: '297 / 210', width: '90%', maxHeight: '100%' }}
                  >
                    <div className="absolute inset-0">
                      <ComputationPanel
                        worksheetOnly
                        currentFiringUnitId={selectedFiringUnitId || ''}
                        currentFiringPointId={currentComputationFiringPointId}
                        firingSheetId={activeFiringSheet?.id || null}
                        sheetCellValues={activeFiringSheet?.cellValues ?? null}
                        onSheetCreated={loadFiringSheets}
                        firingSheets={firingSheets}
                        m17WorksheetEvidenceRows={activeM17WorksheetEvidenceRows}
                        metRecords={metRecords}
                        onOpenFiringSheet={(sheetId) => setSelectedFiringSheetId(sheetId)}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
            {tab === 'unit-detail' && <ControlSidebar />}
            {tab === 'entity' && (
              <EntityRelationshipViewer
                scenario={scenario}
                missions={missions}
                socket={socket}
                initialView="graph"
                canEdit={['ADMIN', 'FDO', 'COMPUTER'].includes(user.role)}
                lastServerEvent={lastServerEvent}
                onRefresh={() => loadScenario({ source: 'entity-inline-edit' }, { immediate: true })}
              />
            )}
            {tab === 'firing-table' && <FiringTablePanel selectedCharge={selectedFiringTableCharge} />}
            {tab === 'log' && (
              <UnitActivityLogViewer
                scenario={scenario}
                socket={socket}
                selectedUnitId={selectedFiringUnitId}
                allowAllUnits={user.role === 'ADMIN'}
              />
            )}
            {tab === 'safety' && <SafetyPanel selectedGunId={safetySidebarGunId} selectedFiringPointId={safetySidebarFiringPointId} />}
          </div>
        </div>

        {/* Right Context Panel — cff / compute / fireorder only */}
        {tab === 'cff' ? (
          <CffDetailPanel
            mission={selectedCffMission}
            scenario={scenario}
            observer={selectedModalObserver}
            firingUnit={selectedModalFiringUnit}
            angleTData={angleTData}
            onStartAdjustment={handleStartAdjustmentByMethod}
            editing={editingCff}
            saving={savingCff}
            editForm={cffEditForm}
            setEditForm={setCffEditForm}
            onEdit={() => setEditingCff(true)}
            onCancel={() => setEditingCff(false)}
            onSave={handleSaveCffEdit}
            editAngleTData={angleTDataEdit}
            editTarget={derivedEditTargetWithAltitude}
          />
        ) : (tab === 'compute' || tab === 'special-correction') && (
          <MissionContextPanel activeMission={activeMission} onStartAdjustment={handleStartAdjustmentByMethod} />
        )}
      </div>

      <StatusBar
        metRecord={activeMetRecord}
        wsConnected={!!socket?.connected}
        connectionState={connectionState}
        onlineUsers={onlineUsers}
      />

      <Modal
        open={false}
        onClose={() => {
          resetCffModalState();
        }}
        title="รายละเอียด CFF"
        panelClassName="max-w-xl min-h-[520px]"
      >
        {selectedCffMission && (
          <div className="flex min-h-[440px] flex-col space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <div className="text-sm font-bold text-fdc-yellow-text">{missionDisplayName(selectedCffMission)}</div>
              {!editingCff ? (
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="btn-secondary text-xs"
                    onClick={() => setEditingCff(true)}
                  >
                    แก้ไข
                  </button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="btn-secondary text-xs"
                    onClick={() => setEditingCff(false)}
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="button"
                    className="btn-primary text-xs"
                    onClick={handleSaveCffEdit}
                    disabled={savingCff}
                  >
                    {savingCff ? 'กำลังบันทึก...' : 'บันทึก'}
                  </button>
                </div>
              )}
            </div>

            {editingCff ? (
              <div className="space-y-3">
                <div className="grid grid-cols-4 gap-3">
                  <div>
                    <label className="field-label">ปลายทาง</label>
                    <select className="select-field" value={cffEditForm.destinationId} onChange={(e) => setCffEditForm((prev) => ({ ...prev, destinationId: e.target.value }))}>
                      <option value="">— เลือกปลายทาง —</option>
                      {(scenario.fireStations || []).map((item) => (
                        <option key={item.id} value={item.id}>{item.callSign} — {item.unitName}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="field-label">ต้นทาง</label>
                    <select className="select-field" value={cffEditForm.observerId} onChange={(e) => setCffEditForm((prev) => ({ ...prev, observerId: e.target.value }))}>
                      <option value="">— เลือกต้นทาง —</option>
                      {(scenario.observers || []).map((item) => (
                        <option key={item.id} value={item.id}>{item.callSign} — {item.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="field-label">Warning Order</label>
                    <input className="input-field text-xs" value={cffEditForm.warningOrder} onChange={(e) => setCffEditForm((prev) => ({ ...prev, warningOrder: e.target.value }))} />
                  </div>
                  <div>
                    <label className="field-label">หน่วยยิง</label>
                    <select className="select-field" value={cffEditForm.firingUnitId} onChange={(e) => setCffEditForm((prev) => ({ ...prev, firingUnitId: e.target.value }))}>
                      <option value="">— เลือกหน่วยยิง —</option>
                      {(scenario.firingUnits || []).map((item) => (
                        <option key={item.id} value={item.id}>{formatFiringUnitName(item, item.id)}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-3 border-t border-gray-800 pt-3">
                  <ReadOnlyField label="วิธีกำหนดที่ตั้ง" value={cffEditForm.locMethod} />
                  {cffEditForm.locMethod === 'grid' ? (
                    <>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="field-label">Grid E</label>
                          <GridCoordinateInput className="input-field text-xs font-numeric" value={cffEditForm.gridEasting} onValueChange={(value) => setCffEditForm((prev) => ({ ...prev, gridEasting: value }))} />
                        </div>
                        <div>
                          <label className="field-label">Grid N</label>
                          <GridCoordinateInput className="input-field text-xs font-numeric" value={cffEditForm.gridNorthing} onValueChange={(value) => setCffEditForm((prev) => ({ ...prev, gridNorthing: value }))} />
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-3">
                        <ReadOnlyField label="Direction (mils)" value={gridPolarDataEdit?.directionMils ?? ''} mono />
                        <ReadOnlyField label="Range" value={expressRange10m(gridPolarDataEdit?.distanceMeters) ?? ''} mono />
                        <ReadOnlyField label="T Angle" value={angleTDataEdit.angleTMils} mono />
                      </div>
                    </>
                  ) : cffEditForm.locMethod === 'polar' ? (
                    <>
                      <div className="grid grid-cols-3 gap-3">
                        <div>
                          <label className="field-label">Direction</label>
                          <input className="input-field text-xs font-numeric" type="number" value={cffEditForm.polarDir} onChange={(e) => setCffEditForm((prev) => ({ ...prev, polarDir: e.target.value }))} />
                        </div>
                        <div>
                          <label className="field-label">Range</label>
                          <input className="input-field text-xs font-numeric" type="number" value={cffEditForm.polarDist} onChange={(e) => setCffEditForm((prev) => ({ ...prev, polarDist: e.target.value }))} />
                        </div>
                        <div>
                          <label className="field-label">Vertical Shift (U/D)</label>
                          <div className="flex gap-2">
                            <select className="select-field text-xs" value={cffEditForm.polarUD} onChange={(e) => setCffEditForm((prev) => ({ ...prev, polarUD: e.target.value }))}>
                              <option value="U">U</option>
                              <option value="D">D</option>
                            </select>
                            <input className="input-field text-xs font-numeric" type="number" value={cffEditForm.polarUDVal} onChange={(e) => setCffEditForm((prev) => ({ ...prev, polarUDVal: e.target.value }))} />
                          </div>
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-3">
                        <ReadOnlyField label="Grid E" value={derivedEditTarget?.easting ?? ''} mono />
                        <ReadOnlyField label="Grid N" value={derivedEditTarget?.northing ?? ''} mono />
                        <ReadOnlyField label="T Angle" value={angleTDataEdit.angleTMils} mono />
                      </div>
                    </>
                  ) : cffEditForm.locMethod === 'shift' ? (
                    <>
                      <div className="grid grid-cols-3 gap-3">
                        <ReadOnlyField label="KNPT" value={selectedCffMission.cff?.shiftKP || ''} />
                        <ReadOnlyField label="Observer Direction" value={selectedCffMission.cff?.shiftObserverDir ?? selectedCffMission.cff?.shiftDir ?? ''} mono />
                        <ReadOnlyField label="L/R" value={selectedCffMission.cff?.shiftLRVal ? `${selectedCffMission.cff?.shiftLR} ${selectedCffMission.cff?.shiftLRVal}` : ''} mono />
                      </div>
                      <div className="grid grid-cols-3 gap-3">
                        <ReadOnlyField label="Add/Drop" value={selectedCffMission.cff?.shiftRangeVal ? `${selectedCffMission.cff?.shiftPlusMinus} ${selectedCffMission.cff?.shiftRangeVal}` : ''} mono />
                        <ReadOnlyField label="U/D" value={selectedCffMission.cff?.shiftUDVal ? `${selectedCffMission.cff?.shiftUD} ${selectedCffMission.cff?.shiftUDVal}` : ''} mono />
                        <ReadOnlyField label="KNPT GRID" value={formatCffGrid(selectedCffMission.cff?.shiftKnownPointGrid, scenario)} mono />
                      </div>
                      <div className="grid grid-cols-3 gap-3">
                        <ReadOnlyField label="Grid E" value={selectedCffMission.cff?.targetEasting ?? ''} mono />
                        <ReadOnlyField label="Grid N" value={selectedCffMission.cff?.targetNorthing ?? ''} mono />
                        <ReadOnlyField label="T Angle" value={angleTDataEdit.angleTMils} mono />
                      </div>
                    </>
                  ) : null}
                </div>

                <div className="space-y-3 border-t border-gray-800 pt-3">
                  <div>
                    <label className="field-label">ลักษณะเป้าหมาย</label>
                    <input className="input-field text-xs" value={cffEditForm.targetDescription} onChange={(e) => setCffEditForm((prev) => ({ ...prev, targetDescription: e.target.value }))} />
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    {cffEditForm.locMethod === 'polar' ? (
                      <ReadOnlyField label="Altitude" value={derivedPolarAltitude ?? ''} mono />
                    ) : (
                      <div>
                        <label className="field-label">Altitude</label>
                        <input className="input-field text-xs font-numeric" type="number" value={cffEditForm.targetAltitude} onChange={(e) => setCffEditForm((prev) => ({ ...prev, targetAltitude: e.target.value }))} />
                      </div>
                    )}
                    <div>
                      <label className="field-label">Size</label>
                      <input className="input-field text-xs" value={cffEditForm.size} onChange={(e) => setCffEditForm((prev) => ({ ...prev, size: e.target.value }))} />
                    </div>
                    <div>
                      <label className="field-label">Projectile</label>
                      <select className="select-field text-xs" value={cffEditForm.projectile} onChange={(e) => setCffEditForm((prev) => ({ ...prev, projectile: e.target.value }))}>
                        <option value="">—</option>
                        {PROJECTILES.map((item) => (
                          <option key={item} value={item}>{formatProjectileLabel(item, { field: 'thai', includeEnglish: true })}</option>
                        ))}
                        {cffEditForm.projectile && !PROJECTILES.includes(cffEditForm.projectile) && (
                          <option value={cffEditForm.projectile}>{cffEditForm.projectile}</option>
                        )}
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="field-label">Fuze</label>
                      <input className="input-field text-xs" value={cffEditForm.fuze} onChange={(e) => setCffEditForm((prev) => ({ ...prev, fuze: e.target.value }))} />
                    </div>
                    <div>
                      <label className="field-label">Method Of Control</label>
                      <input className="input-field text-xs" value={cffEditForm.methodOfControl} onChange={(e) => setCffEditForm((prev) => ({ ...prev, methodOfControl: e.target.value }))} />
                    </div>
                    <ReadOnlyField label="Danger Close" value={cffEditForm.dangerClose ? 'YES' : 'NO'} />
                  </div>
                  <div>
                    <label className="field-label">Remarks</label>
                    <input className="input-field text-xs" value={cffEditForm.remarks} onChange={(e) => setCffEditForm((prev) => ({ ...prev, remarks: e.target.value }))} />
                  </div>
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-4 gap-3">
                  <ReadOnlyField label="ปลายทาง" value={selectedCffMission.cff?.destination?.callSign || ''} />
                  <ReadOnlyField label="ต้นทาง" value={selectedCffMission.cff?.observer?.callSign || ''} />
                  <ReadOnlyField label="Warning Order" value={selectedCffMission.cff?.warningOrder || ''} />
                  <ReadOnlyField label="หน่วยยิง" value={formatFiringUnitName(selectedCffMission.cff?.firingUnit)} />
                </div>

                <div className="space-y-3 border-t border-gray-800 pt-3">
                  <ReadOnlyField label="วิธีกำหนดที่ตั้ง" value={selectedCffMission.cff?.locMethod || ''} />
                  {selectedCffMission.cff?.locMethod === 'grid' ? (
                    <>
                      <div className="grid grid-cols-2 gap-3">
                        <ReadOnlyField label="Grid E" value={selectedCffMission.cff?.targetEasting ?? ''} mono />
                        <ReadOnlyField label="Grid N" value={selectedCffMission.cff?.targetNorthing ?? ''} mono />
                      </div>
                      <div className="grid grid-cols-3 gap-3">
                        <ReadOnlyField label="Direction (mils)" value={pol(selectedModalObserver?.easting, selectedModalObserver?.northing, selectedCffMission.cff?.targetEasting, selectedCffMission.cff?.targetNorthing)?.directionMils ?? ''} mono />
                        <ReadOnlyField label="Range" value={expressRange10m(pol(selectedModalObserver?.easting, selectedModalObserver?.northing, selectedCffMission.cff?.targetEasting, selectedCffMission.cff?.targetNorthing)?.distanceMeters) ?? ''} mono />
                        <ReadOnlyField label="T Angle" value={angleTData.angleTMils} mono />
                      </div>
                    </>
                  ) : selectedCffMission.cff?.locMethod === 'polar' ? (
                    <>
                      <div className="grid grid-cols-3 gap-3">
                        <ReadOnlyField label="Direction" value={selectedCffMission.cff?.polarDir ?? ''} mono />
                        <ReadOnlyField label="Range" value={expressRange10m(selectedCffMission.cff?.polarDist) ?? ''} mono />
                        <ReadOnlyField label="Vertical Shift (U/D)" value={selectedCffMission.cff?.polarUDVal ? `${selectedCffMission.cff?.polarUD || 'U'} ${selectedCffMission.cff?.polarUDVal}` : ''} mono />
                      </div>
                      <div className="grid grid-cols-3 gap-3">
                        <ReadOnlyField label="Grid E" value={selectedCffMission.cff?.targetEasting ?? ''} mono />
                        <ReadOnlyField label="Grid N" value={selectedCffMission.cff?.targetNorthing ?? ''} mono />
                        <ReadOnlyField label="T Angle" value={angleTData.angleTMils} mono />
                      </div>
                    </>
                  ) : selectedCffMission.cff?.locMethod === 'shift' ? (
                    <>
                      <div className="grid grid-cols-3 gap-3">
                        <ReadOnlyField label="KNPT" value={selectedCffMission.cff?.shiftKP || ''} />
                        <ReadOnlyField label="Observer Direction" value={selectedCffMission.cff?.shiftObserverDir ?? selectedCffMission.cff?.shiftDir ?? ''} mono />
                        <ReadOnlyField label="L/R" value={selectedCffMission.cff?.shiftLRVal ? `${selectedCffMission.cff?.shiftLR} ${selectedCffMission.cff?.shiftLRVal}` : ''} mono />
                      </div>
                      <div className="grid grid-cols-3 gap-3">
                        <ReadOnlyField label="Add/Drop" value={selectedCffMission.cff?.shiftRangeVal ? `${selectedCffMission.cff?.shiftPlusMinus} ${selectedCffMission.cff?.shiftRangeVal}` : ''} mono />
                        <ReadOnlyField label="U/D" value={selectedCffMission.cff?.shiftUDVal ? `${selectedCffMission.cff?.shiftUD} ${selectedCffMission.cff?.shiftUDVal}` : ''} mono />
                        <ReadOnlyField label="KNPT GRID" value={formatCffGrid(selectedCffMission.cff?.shiftKnownPointGrid, scenario)} mono />
                      </div>
                      <div className="grid grid-cols-3 gap-3">
                        <ReadOnlyField label="Grid E" value={selectedCffMission.cff?.targetEasting ?? ''} mono />
                        <ReadOnlyField label="Grid N" value={selectedCffMission.cff?.targetNorthing ?? ''} mono />
                        <ReadOnlyField label="T Angle" value={angleTData.angleTMils} mono />
                      </div>
                    </>
                  ) : null}
                </div>

                <div className="space-y-3 border-t border-gray-800 pt-3">
                  <ReadOnlyField label="ลักษณะเป้าหมาย" value={selectedCffMission.cff?.targetDescription || ''} />
                  <div className="grid grid-cols-3 gap-3">
                    <ReadOnlyField label="Altitude" value={selectedCffMission.cff?.targetAltitude ?? ''} mono />
                    <ReadOnlyField label="Size" value={selectedCffMission.cff?.size || ''} />
                    <ReadOnlyField label="Projectile" value={formatProjectileLabel(selectedCffMission.cff?.projectile, { field: 'thai', includeEnglish: true })} />
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                  <ReadOnlyField label="Fuze" value={formatFuzeLabel(selectedCffMission.cff?.fuze)} />
                    <ReadOnlyField label="Method Of Control" value={selectedCffMission.cff?.methodOfControl || ''} />
                    <ReadOnlyField label="Danger Close" value={selectedCffMission.cff?.dangerClose ? 'YES' : 'NO'} />
                  </div>
                  <ReadOnlyField label="Remarks" value={selectedCffMission.cff?.remarks || ''} />
                </div>

                {observerCanModifyMission(selectedCffMission) && (
                  <div className="mt-auto flex justify-end border-t border-gray-800 pt-3">
                    <button
                      type="button"
                      className="btn-primary text-xs"
                      onClick={() => handleStartAdjustmentByMethod(selectedCffMission)}
                    >
                      บันทึกผลการยิง
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </Modal>

      {adjustmentModals}
      {renderMetRecordSheetModal(tab === 'met')}
      {m17RecordModal}
      {tpq36RecordModal}

    </div>
  );
}

export default function ScenarioPage() {
  const { id } = useParams();
  return (
    <ScenarioProvider scenarioId={id}>
      <FiringPlanExecutionAlertDeck />
      <ScenarioRenderBoundary>
        <ScenarioLayout />
      </ScenarioRenderBoundary>
    </ScenarioProvider>
  );
}
