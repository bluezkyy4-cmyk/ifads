import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Menu, RefreshCw, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useScenario } from '../context/ScenarioContext';
import { useSocket } from '../hooks/useSocket';
import api, { subscribeMutationRefresh } from '../utils/api';
import { createRefreshQueue } from '../utils/refreshQueue';
import {
  buildGunlineAmmoExpenditure,
  clearGunlineUnreadEvidence,
  findNewGunlineEvidence,
  getGunlineRecordAmmo,
  getGunlineRecordTimeSetting,
  isGunlineTimeFuze,
  latestGunlineRecord,
  reconcileGunlineUnreadEvidence,
} from '../utils/gunlineRecordUpdates';
import { formatFuzeLabel, formatProjectileLabel } from '../utils/military';
import HipShootFiringPointManager from '../components/CFF/HipShootFiringPointManager';
import M17AdjustFiringPanel from '../components/M17/M17AdjustFiringPanel';
import Modal from '../components/common/Modal';
import FireAlertOverlay from '../components/common/FireAlertOverlay';
import GunOperationalAlertOverlay from '../components/common/GunOperationalAlertOverlay';
import ExecutionTargetLabel from '../components/common/ExecutionTargetLabel';
import AlertSoundSettingsButton from '../components/common/AlertSoundSettingsButton';
import { matchesXoFireAlert } from '../utils/fireAlert';
import {
  formatGunlineReadyActionDetail,
  getGunlineFireActionDisplay,
  getGunlineShotProgress,
} from '../utils/gunlineShotProgress';
import {
  getGunlineActiveFiringPointId,
  isGunlineActivePointError,
} from '../utils/gunlineActiveFiringPoint';
import {
  getGunlineEndOfMissionUiState,
  isGunlineEndOfMission,
  isGunlineEndOfMissionError,
} from '../utils/gunlineEndOfMission';
import {
  GUNLINE_RECONCILE_INTERVAL_MS,
  GUNLINE_SYNC_EVENT_NAMES,
  shouldForceGunlineSync,
} from '../utils/gunlineSync';
import useGunUserAssignments from '../hooks/useGunUserAssignments';
import { gunAssignmentKey } from '../utils/gunUserAssignments';
import GunUserAssignmentSelect from '../components/common/GunUserAssignmentSelect';
import {
  gunIncomingAlertDedupKeys,
  matchesGunIncomingAlert,
  shouldSuppressGunlineEvidenceAlert,
} from '../utils/gunIncomingAlert';

function text(value, fallback = '-') {
  if (value === undefined || value === null || value === '') return fallback;
  return String(value);
}

function commandStatus(command) {
  return String(command?.status || 'NOT_READY').toUpperCase();
}

function padMil(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '----';
  return String(Math.round(n)).padStart(4, '0');
}

function formatGridPart(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '----';
  return String(Math.round(n)).padStart(4, '0').slice(-4);
}

function formatFiringPointGrid(point) {
  if (!point) return '---- ----';
  return `${formatGridPart(point.easting)} ${formatGridPart(point.northing)}`;
}

function gunlineMappingScope(mapping) {
  if (!mapping?.scenarioId || !mapping?.firingUnitId) return '';
  return [mapping.scenarioId, mapping.firingUnitId, mapping.gunNumber || 'xo'].map(String).join(':');
}

function getCommandFiringPointId(command) {
  return command?.firingPointId || command?.commandData?.firingPointId || null;
}

function getCommandDf(command) {
  return command?.df ?? command?.commandData?.df;
}

function getCommandQe(command) {
  return command?.qe ?? command?.commandData?.qe;
}

function getDisplayDf(command, record) {
  return record?.df ?? getCommandDf(command);
}

function getDisplayQe(command, record) {
  return record?.qe ?? getCommandQe(command);
}

function cleanTargetNumber(command) {
  const targetNumber = text(command?.targetNumber || command?.commandData?.targetNumber, 'NO TARGET');
  const sequence = Number(command?.executionSequence || command?.commandData?.executionSequence || 0);
  const executionLabel = String(
    command?.commandData?.executionLabel
      || (Number.isInteger(sequence) && sequence > 0 ? `#${sequence}` : ''),
  ).trim();
  return [targetNumber, executionLabel].filter(Boolean).join(' ');
}

function cleanCffTargetNumber(mission) {
  if (!mission) return 'NO CFF';
  return text(
    mission.targetNumber
      || mission.cff?.targetNumber
      || (mission.cffNumber ? `CFF #${mission.cffNumber}` : ''),
    'CFF',
  );
}

function formatCffGrid(mission) {
  const cff = mission?.cff || {};
  const easting = cff.targetEasting ?? cff.gridEasting;
  const northing = cff.targetNorthing ?? cff.gridNorthing;
  if (!Number.isFinite(Number(easting)) || !Number.isFinite(Number(northing))) return 'GRID —';
  return `GRID ${formatGridPart(easting)} ${formatGridPart(northing)}`;
}

function normalizeChargeLabel(value) {
  const normalized = String(value ?? '').trim().toUpperCase();
  if (!normalized) return '';
  return normalized.startsWith('CHG ') ? normalized : `CHG ${normalized.replace(/^CHG/i, '').trim()}`;
}

function compareChargeLabels(a, b) {
  const aValue = normalizeChargeLabel(a).replace(/^CHG\s*/i, '');
  const bValue = normalizeChargeLabel(b).replace(/^CHG\s*/i, '');
  const aNumber = Number.parseInt(aValue, 10);
  const bNumber = Number.parseInt(bValue, 10);
  if (Number.isFinite(aNumber) && Number.isFinite(bNumber) && aNumber !== bNumber) return aNumber - bNumber;
  return aValue.localeCompare(bValue, 'en', { numeric: true });
}

function firstDetailValue(...values) {
  return values.find((value) => value !== undefined && value !== null && value !== '') ?? null;
}

function buildStandardDetails(command, activeRecord = null, isAdjustFire = false) {
  const data = command?.commandData || {};
  const details = data.worksheetDetails || {};
  const shotAmmo = isAdjustFire && activeRecord ? getGunlineRecordAmmo(activeRecord) : null;
  const shotUsesTimeFuze = Boolean(shotAmmo && isGunlineTimeFuze(command, activeRecord));
  const timeLabel = shotAmmo
    ? shotUsesTimeFuze ? 'ว.' : details.adjustEffect ? 'ใน ยผ.' : 'ว.'
    : details.fuzeSetting ? 'ว.' : details.adjustEffect ? 'ใน ยผ.' : 'ว.';
  const timeValue = shotAmmo
    ? shotUsesTimeFuze ? shotAmmo.fuzeSetting : details.adjustEffect
    : details.fuzeSetting || details.adjustEffect;
  return [
    { label: 'หน่วยยิง', value: details.unitToFireLabel || data.unitToFire },
    { label: 'จำนวน', value: firstDetailValue(shotAmmo?.count, details.roundsToFireLabel) },
    { label: 'กส.', value: firstDetailValue(formatProjectileLabel(shotAmmo?.shell), details.projectile, data.projectile) },
    { label: 'งวดงาน', value: details.lot },
    { label: 'บจ.', value: details.charge || data.charge },
    { label: 'ชนวน', value: firstDetailValue(formatFuzeLabel(shotAmmo?.fuze), details.fuze, data.fuze) },
    { label: timeLabel, value: timeValue },
    { label: 'ว.แล่น', value: details.timeOfFlight },
  ];
}

function isFireForEffectRecord(record) {
  const normalized = String(record?.recordFireType || '').trim().toUpperCase();
  return normalized === 'ยิงหาผล'
    || normalized === 'ยผ.'
    || normalized === 'ยผ'
    || normalized === 'FIRE FOR EFFECT'
    || normalized === 'FFE';
}

function getGunResponsibilityTone(command, record) {
  if (!command) {
    return {
      cardClass: 'border-fdc-border bg-black/35',
      labelClass: 'text-fdc-muted',
      valueClass: 'text-fdc-muted',
    };
  }
  if (isFireForEffectRecord(record)) {
    return {
      cardClass: 'border-lime-300 bg-lime-400',
      labelClass: 'text-black/70',
      valueClass: 'text-black',
    };
  }
  if (command.commandData?.fireAllowedForGun === false) {
    return {
      cardClass: 'border-fdc-yellow-border bg-fdc-yellow-accent',
      labelClass: 'text-black/70',
      valueClass: 'text-black',
    };
  }
  return {
    cardClass: 'border-lime-300 bg-lime-400',
    labelClass: 'text-black/70',
    valueClass: 'text-black',
  };
}

function ModalShell({ title, children, onClose, placement = 'bottom', size = 'default' }) {
  const overlayAlign = placement === 'center' ? 'items-center' : 'items-end sm:items-center';
  const wide = size === 'wide';
  return (
    <div className={`fixed inset-0 z-50 flex ${overlayAlign} justify-center overscroll-contain bg-black/80 ${wide ? 'p-2 sm:p-3' : 'p-3'}`}>
      <div className={`${wide ? 'flex h-[calc(100dvh-1rem)] w-full max-w-6xl flex-col sm:h-[calc(100dvh-1.5rem)]' : 'w-full max-w-md'} border border-fdc-olive bg-fdc-dark shadow-2xl shadow-black/70`}>
        <div className="flex items-center justify-between border-b border-fdc-border px-4 py-3">
          <h2 className="text-h3 font-bold text-fdc-yellow-text">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 min-w-16 border border-fdc-border px-4 text-button font-bold text-fdc-yellow-text transition-colors active:bg-fdc-olive/30"
          >
            ปิด
          </button>
        </div>
        <div className={wide ? 'min-h-0 flex-1 overflow-hidden p-2 sm:p-4' : 'max-h-[70dvh] overflow-y-auto p-4'}>
          {children}
        </div>
      </div>
    </div>
  );
}

const GUN_RECORD_COLUMN_WIDTHS = ['6.5rem', '9rem', '7rem', '7rem', '5.5rem', '6rem', '6rem', '6rem', '8rem'];

function GunRecordTable({ sheet, command, activeRecord, onSelect }) {
  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      {sheet.incompleteFireHistory ? (
        <div className="border border-fdc-yellow-border bg-fdc-yellow-accent px-3 py-2 text-center text-detail font-bold text-fdc-on-yellow" role="status">
          ข้อมูล FIRE รายลูกไม่ครบ — ยอดจำหน่ายนับเฉพาะ FIRE ที่ยืนยันได้
        </div>
      ) : null}
      {sheet.unassignedFiredCount ? (
        <div className="border border-red-400/70 bg-red-950/40 px-3 py-2 text-center text-detail font-bold text-red-200" role="status">
          พบ FIRE {sheet.unassignedFiredCount} นัดที่ไม่มี กส./ชนวนตรงกับ Record — ยังไม่รวมในยอดจำหน่าย
        </div>
      ) : null}

      <div
        className="min-h-0 flex-1 overflow-auto border border-fdc-border focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fdc-yellow-focus"
        tabIndex={0}
        aria-label="ตารางแผ่นบันทึกการยิง เลื่อนแนวนอนเพื่อดูทุกคอลัมน์"
      >
        <table className="w-full min-w-[62rem] table-fixed border-collapse font-ui">
          <caption className="sr-only">แผ่นบันทึกการยิงและยอดจำหน่ายสะสมแยกตามชนิดกระสุน</caption>
          <colgroup>
            {GUN_RECORD_COLUMN_WIDTHS.map((width, index) => (
              <col key={`${width}-${index}`} style={{ width }} />
            ))}
          </colgroup>
          <thead>
            <tr>
              {['บรรทัดที่', 'ประเภทการยิง', 'กส.', 'ชนวน', 'จำนวน', 'ว.', 'DF', 'QE', 'จำหน่ายสะสม'].map((label, index) => (
                <th
                  key={label}
                  scope="col"
                  className={`sticky top-0 z-20 h-12 border-b border-r border-fdc-border bg-fdc-dark px-2 text-center text-label font-bold text-fdc-yellow-text last:border-r-0 ${index === 0 ? 'left-0 z-30' : ''}`}
                >
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sheet.rows.map((item) => {
              const row = item.record;
              const selected = Number(activeRecord?.shotNumber) === Number(row.shotNumber);
              const endOfMissionRow = row.syntheticEndOfMission === true
                || String(row.recordFireType || row.fireType || '').includes('จบภารกิจ');
              const timeFuze = isGunlineTimeFuze(command, row);
              const timeSetting = getGunlineRecordTimeSetting(command, row);
              const shotLabel = item.shotNumbers.length > 1
                ? `${item.shotNumbers[0]}-${item.shotNumbers[item.shotNumbers.length - 1]}`
                : String(item.shotNumbers[0] || row.shotNumber || '-');
              return (
                <tr
                  key={`${command?.id || 'record'}-${row.shotNumber}-${item.lineNumber}`}
                  onClick={() => {
                    if (!endOfMissionRow) onSelect(row);
                  }}
                  className={`${endOfMissionRow ? 'cursor-default bg-red-950/45' : `cursor-pointer active:bg-fdc-olive/30 ${selected ? 'bg-fdc-yellow-accent' : 'bg-black/20'}`} transition-colors`}
                >
                  <td className={`sticky left-0 z-10 h-14 border-b border-r border-fdc-border p-0 text-center ${endOfMissionRow ? 'bg-red-950/70' : 'bg-fdc-dark'} ${selected ? 'shadow-[inset_3px_0_0_var(--fdc-yellow-accent)]' : ''}`}>
                    <button
                      type="button"
                      disabled={endOfMissionRow}
                      aria-current={selected ? 'true' : undefined}
                      aria-label={endOfMissionRow ? `บรรทัดที่ ${item.lineNumber} จบภารกิจ` : `เลือกบรรทัดที่ ${item.lineNumber} นัด ${shotLabel}`}
                      className={`min-h-12 w-full px-2 text-center font-numeric text-body font-bold touch-manipulation ${endOfMissionRow ? 'text-red-200' : selected ? 'text-fdc-yellow-text' : 'text-fdc-yellow-text'}`}
                    >
                      {item.lineNumber}
                    </button>
                  </td>
                  <td className={`h-14 border-b border-r border-fdc-border px-2 text-center text-label font-bold ${endOfMissionRow ? 'text-red-200' : 'text-fdc-yellow-text'}`}>
                    {text(row.recordFireType || row.fireType, '-')}
                  </td>
                  <td className="h-14 border-b border-r border-fdc-border px-2 text-center text-body font-bold text-fdc-yellow-text">{endOfMissionRow ? '' : item.shell}</td>
                  <td className={`h-14 border-b border-r border-fdc-border px-2 text-center text-body font-bold ${timeFuze ? 'text-lime-300' : 'text-fdc-yellow-text'}`}>{endOfMissionRow ? '' : item.fuze}</td>
                  <td className="h-14 border-b border-r border-fdc-border px-2 text-center font-numeric text-body font-bold text-fdc-yellow-text">{endOfMissionRow ? '' : text(row.count)}</td>
                  <td className="h-14 border-b border-r border-fdc-border px-2 text-center font-numeric text-body font-bold text-lime-300">{endOfMissionRow ? '' : timeSetting ?? ''}</td>
                  <td className="h-14 border-b border-r border-fdc-border px-2 text-center font-numeric text-body font-bold text-lime-300">{endOfMissionRow ? '' : padMil(row.df)}</td>
                  <td className="h-14 border-b border-r border-fdc-border px-2 text-center font-numeric text-body font-bold text-lime-300">{endOfMissionRow ? '' : padMil(row.qe)}</td>
                  <td className="h-14 border-b border-fdc-border px-2 text-center font-numeric text-h3 font-bold text-fdc-yellow-text">{item.cumulativeExpended ?? ''}</td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <table className="mt-4 w-full min-w-[62rem] table-fixed border-collapse font-ui" aria-label="สรุปจำหน่ายกระสุนแยกชนิด">
          <caption className="border-b border-fdc-border bg-fdc-olive/20 px-3 py-3 text-center text-h3 font-bold text-fdc-yellow-text">
            สรุปจำหน่ายกระสุน
          </caption>
          <thead>
            <tr>
              {['กส.', 'ชนวน', 'รวมจำหน่าย'].map((label) => (
                <th key={label} scope="col" className="h-11 border-b border-r border-fdc-border bg-fdc-dark px-3 text-center text-label font-bold text-fdc-yellow-text last:border-r-0">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sheet.totals.map((total) => (
              <tr key={total.key} className="bg-black/20">
                <td className="h-12 border-b border-r border-fdc-border px-3 text-center text-body font-bold text-fdc-yellow-text">{total.shell}</td>
                <td className="h-12 border-b border-r border-fdc-border px-3 text-center text-body font-bold text-fdc-yellow-text">{total.fuze}</td>
                <td className="h-12 border-b border-fdc-border px-3 text-center font-numeric text-h3 font-bold text-fdc-yellow-text">{total.expended}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function GunlineMobilePage({ operator = 'gunline', initialMapping = null }) {
  const { token, logout } = useAuth();
  const navigate = useNavigate();
  const { socket, connectionState } = useSocket(token);
  const scenarioContext = useScenario();
  const isXo = operator === 'xo';
  const apiBase = isXo ? '/xo' : '/gunline';
  const gunUserAssignments = useGunUserAssignments({
    scenarioId: initialMapping?.scenarioId || scenarioContext?.scenario?.id || '',
    firingUnitId: isXo ? initialMapping?.firingUnitId || '' : '',
    enabled: isXo,
  });

  const [mapping, setMapping] = useState(initialMapping);
  const [commands, setCommands] = useState([]);
  const [selectedGunNumber, setSelectedGunNumber] = useState(null);
  const [selectedFiringPointId, setSelectedFiringPointId] = useState(null);
  const [selectedCommandId, setSelectedCommandId] = useState(null);
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [showFiringPointModal, setShowFiringPointModal] = useState(false);
  const [showRecordModal, setShowRecordModal] = useState(false);
  const [showTargetSidebar, setShowTargetSidebar] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [showGunModal, setShowGunModal] = useState(false);
  const [showHipShootModal, setShowHipShootModal] = useState(false);
  const [showM17Modal, setShowM17Modal] = useState(false);
  const [showTargetChargeModal, setShowTargetChargeModal] = useState(false);
  const [firingTableChargeOptions, setFiringTableChargeOptions] = useState([]);
  const [selectedXoMissionId, setSelectedXoMissionId] = useState('');
  const [selectedXoCharge, setSelectedXoCharge] = useState('');
  const [draftXoMissionId, setDraftXoMissionId] = useState('');
  const [draftXoCharge, setDraftXoCharge] = useState('');
  const [m17Projection, setM17Projection] = useState(null);
  const [m17Loading, setM17Loading] = useState(false);
  const [m17Error, setM17Error] = useState('');
  const [loading, setLoading] = useState(true);
  const [manualSyncing, setManualSyncing] = useState(false);
  const [error, setError] = useState('');
  const [actionBusy, setActionBusy] = useState('');
  const [evidenceAlert, setEvidenceAlert] = useState(null);
  const [unreadEvidenceByCommandId, setUnreadEvidenceByCommandId] = useState({});
  const receivedPostedRef = useRef(new Set());
  const lastCommandIdRef = useRef(null);
  const refreshQueueRef = useRef(null);
  const loadGenerationRef = useRef(0);
  const mappingRef = useRef(initialMapping);
  const commandsRef = useRef([]);
  const selectedCommandIdRef = useRef(null);
  const selectedFiringPointIdRef = useRef(null);
  const evidenceScopeRef = useRef('');
  const evidenceBaselineReadyRef = useRef(false);
  const evidenceAlertSequenceRef = useRef(0);
  const evidenceAlertRef = useRef(null);
  const evidenceAlertTimerRef = useRef(null);
  const incomingAlertDedupRef = useRef(new Map());

  const firingPoints = useMemo(() => mapping?.firingUnit?.firingPoints || [], [mapping]);
  const gunNumbers = useMemo(() => {
    if (!isXo) return [];
    const configuredCount = Math.max(0, Number(mapping?.firingUnit?.gunCount) || 0);
    const values = new Set(commands.map((command) => Number(command?.gunNumber)).filter((value) => Number.isInteger(value) && value > 0));
    for (let gun = 1; gun <= configuredCount; gun += 1) values.add(gun);
    return [...values].sort((a, b) => a - b);
  }, [commands, isXo, mapping?.firingUnit?.gunCount]);
  const selectedFiringPoint = useMemo(
    () => firingPoints.find((point) => String(point.id) === String(selectedFiringPointId || ''))
      || (isXo ? firingPoints[0] : null)
      || null,
    [firingPoints, isXo, selectedFiringPointId],
  );

  const showNewEvidenceAlert = useCallback((mode, update, command, totalUpdates) => {
    if (mode === 'other' && evidenceAlertRef.current?.mode === 'current') return;
    const sequence = evidenceAlertSequenceRef.current + 1;
    evidenceAlertSequenceRef.current = sequence;
    if (evidenceAlertTimerRef.current) window.clearTimeout(evidenceAlertTimerRef.current);
    const nextAlert = {
      sequence,
      mode,
      targetLabel: cleanTargetNumber(command),
      shotNumber: update?.shotNumber || 1,
      totalUpdates: Math.max(1, Number(totalUpdates) || 1),
      isUpdated: Boolean(update?.isUpdated),
      kind: update?.kind || 'EVIDENCE',
    };
    evidenceAlertRef.current = nextAlert;
    setEvidenceAlert(nextAlert);
    const durationMs = mode === 'current' ? 5100 : 700;
    evidenceAlertTimerRef.current = window.setTimeout(() => {
      if (evidenceAlertRef.current?.sequence === sequence) evidenceAlertRef.current = null;
      setEvidenceAlert((current) => (current?.sequence === sequence ? null : current));
      evidenceAlertTimerRef.current = null;
    }, durationMs);
  }, []);

  const showIncomingGunAlert = useCallback((alert) => {
    const selectedCommandKey = String(selectedCommandIdRef.current || '');
    const incomingCommandKey = String(alert?.commandId || '');
    const mode = selectedCommandKey && incomingCommandKey && selectedCommandKey !== incomingCommandKey
      ? 'other'
      : 'current';
    showNewEvidenceAlert(mode, {
      shotNumber: alert?.shotNumber || 1,
      isUpdated: Boolean(alert?.isUpdated),
      kind: alert?.kind || 'EVIDENCE',
    }, {
      targetNumber: alert?.targetNumber,
    }, 1);
  }, [showNewEvidenceAlert]);

  const performGunlineLoad = useCallback(async ({ silent = false, forceSync = false } = {}) => {
    const generation = loadGenerationRef.current;
    if (!silent) setLoading(true);
    try {
      const requestConfig = forceSync
        ? {
            params: { _sync: Date.now() },
            headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
          }
        : undefined;
      const [meRes, commandsRes] = await Promise.all([
        api.get(`${apiBase}/me`, requestConfig),
        api.get(`${apiBase}/commands`, requestConfig),
      ]);
      if (generation !== loadGenerationRef.current) return null;
      const nextMapping = commandsRes.data?.mapping || meRes.data?.mapping || null;
      const nextCommands = Array.isArray(commandsRes.data?.commands) ? commandsRes.data.commands : [];
      const nextScope = gunlineMappingScope(nextMapping);
      const scopeChanged = evidenceScopeRef.current !== nextScope;
      const evidenceUpdates = !isXo && evidenceBaselineReadyRef.current && !scopeChanged
        ? findNewGunlineEvidence(commandsRef.current, nextCommands)
        : [];
      const alertableEvidenceUpdates = evidenceUpdates.filter((update) => (
        !shouldSuppressGunlineEvidenceAlert(update, incomingAlertDedupRef.current)
      ));
      if (!isXo) {
        const nextActivePointId = getGunlineActiveFiringPointId(nextMapping);
        const currentPointId = selectedFiringPointIdRef.current;
        if (String(currentPointId || '') !== String(nextActivePointId || '')) {
          selectedFiringPointIdRef.current = nextActivePointId;
          setSelectedFiringPointId(nextActivePointId);
          selectedCommandIdRef.current = null;
          setSelectedCommandId(null);
          setSelectedRecord(null);
          setShowRecordModal(false);
          setShowFiringPointModal(false);
        }
      }
      evidenceScopeRef.current = nextScope;
      evidenceBaselineReadyRef.current = Boolean(nextScope);
      if (scopeChanged) {
        if (evidenceAlertTimerRef.current) window.clearTimeout(evidenceAlertTimerRef.current);
        evidenceAlertTimerRef.current = null;
        evidenceAlertRef.current = null;
        incomingAlertDedupRef.current.clear();
        setEvidenceAlert(null);
      }
      if (JSON.stringify(mappingRef.current) !== JSON.stringify(nextMapping)) {
        mappingRef.current = nextMapping;
        setMapping(nextMapping);
      }
      if (JSON.stringify(commandsRef.current) !== JSON.stringify(nextCommands)) {
        commandsRef.current = nextCommands;
        setCommands(nextCommands);
      }
      const selectedCommandKey = selectedCommandIdRef.current == null
        ? ''
        : String(selectedCommandIdRef.current);
      setUnreadEvidenceByCommandId((previous) => (
        isXo || scopeChanged
          ? {}
          : reconcileGunlineUnreadEvidence(previous, evidenceUpdates, nextCommands, selectedCommandKey)
      ));
      if (evidenceUpdates.length && !isXo) {
        const commandById = new Map(nextCommands.map((command) => [String(command?.id || ''), command]));
        const activeUpdate = evidenceUpdates.find((update) => update.commandId === selectedCommandKey) || null;
        const alertableActiveUpdate = alertableEvidenceUpdates.find(
          (update) => update.commandId === selectedCommandKey,
        ) || null;
        const alertableOtherUpdates = alertableEvidenceUpdates.filter(
          (update) => update.commandId !== selectedCommandKey,
        );
        if (activeUpdate?.record) setSelectedRecord(activeUpdate.record);
        if (alertableActiveUpdate) {
          showNewEvidenceAlert(
            'current',
            alertableActiveUpdate,
            commandById.get(alertableActiveUpdate.commandId),
            1,
          );
        } else {
          const selectedPointKey = selectedFiringPointIdRef.current == null
            ? ''
            : String(selectedFiringPointIdRef.current);
          const visibleOtherUpdates = alertableOtherUpdates.filter((update) => (
            String(getCommandFiringPointId(commandById.get(update.commandId)) || '') === selectedPointKey
          ));
          const alertUpdate = visibleOtherUpdates[0] || null;
          if (alertUpdate) {
            showNewEvidenceAlert(
              'other',
              alertUpdate,
              commandById.get(alertUpdate.commandId),
              visibleOtherUpdates.length,
            );
          }
        }
      }
      setError('');
      return { mapping: nextMapping, commands: nextCommands };
    } catch (err) {
      if (!isXo && err.response?.status === 404) {
        mappingRef.current = null;
        commandsRef.current = [];
        selectedCommandIdRef.current = null;
        selectedFiringPointIdRef.current = null;
        setMapping(null);
        setCommands([]);
        setSelectedCommandId(null);
        setSelectedFiringPointId(null);
        setSelectedRecord(null);
        setUnreadEvidenceByCommandId({});
      }
      setError(err.response?.data?.error || `โหลดข้อมูล ${isXo ? 'XO' : 'Gunline'} ไม่สำเร็จ`);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [apiBase, isXo, showNewEvidenceAlert]);

  const loadGunline = useCallback((options = {}) => {
    if (!refreshQueueRef.current) return performGunlineLoad(options);
    return refreshQueueRef.current.request(options.meta || {}, { immediate: options.immediate });
  }, [performGunlineLoad]);

  useEffect(() => {
    if (initialMapping) {
      mappingRef.current = initialMapping;
      setMapping(initialMapping);
    }
  }, [initialMapping]);

  useEffect(() => {
    selectedCommandIdRef.current = selectedCommandId;
  }, [selectedCommandId]);

  useEffect(() => {
    selectedFiringPointIdRef.current = selectedFiringPointId;
  }, [selectedFiringPointId]);

  useEffect(() => () => {
    if (evidenceAlertTimerRef.current) window.clearTimeout(evidenceAlertTimerRef.current);
    evidenceAlertRef.current = null;
  }, []);

  useEffect(() => {
    loadGenerationRef.current += 1;
    refreshQueueRef.current?.dispose();
    refreshQueueRef.current = createRefreshQueue(
      (batchMeta) => performGunlineLoad({
        silent: true,
        forceSync: shouldForceGunlineSync(batchMeta),
      }),
      { batchMs: 120 },
    );
    setLoading(true);
    refreshQueueRef.current.request({ source: 'initial' }, { immediate: true })
      .catch(() => {})
      .finally(() => setLoading(false));
    return () => {
      refreshQueueRef.current?.dispose();
      refreshQueueRef.current = null;
    };
  }, [performGunlineLoad]);

  useEffect(() => subscribeMutationRefresh((detail) => {
    loadGunline({ silent: true, meta: detail }).catch(() => {});
  }), [loadGunline]);

  useEffect(() => {
    if (!isXo) return undefined;
    let cancelled = false;
    api.get('/firing-tables')
      .then(({ data: tables }) => {
        if (cancelled) return;
        const charges = [...new Set(
          (Array.isArray(tables) ? tables : [])
            .map((table) => normalizeChargeLabel(table?.charge))
            .filter(Boolean),
        )].sort(compareChargeLabels);
        setFiringTableChargeOptions(charges);
      })
      .catch(() => {
        if (!cancelled) setFiringTableChargeOptions([]);
      });
    return () => {
      cancelled = true;
    };
  }, [isXo]);

  useEffect(() => {
    const scenarioId = mapping?.scenarioId;
    if (!socket || !scenarioId) return undefined;

    const refresh = (eventName) => (payload = {}) => {
      if (payload?.scenarioId && String(payload.scenarioId) !== String(scenarioId)) return;
      loadGunline({ silent: true, meta: { source: 'socket', eventName, ...payload } }).catch(() => {});
    };
    const handlers = new Map(GUNLINE_SYNC_EVENT_NAMES.map((eventName) => [eventName, refresh(eventName)]));
    const handleIncomingAlert = (payload = {}) => {
      if (isXo || !matchesGunIncomingAlert(payload, mappingRef.current)) return;
      const expiresAt = Date.now() + 15_000;
      gunIncomingAlertDedupKeys(payload).forEach((key) => incomingAlertDedupRef.current.set(key, expiresAt));
      showIncomingGunAlert(payload);
      loadGunline({
        silent: true,
        immediate: true,
        meta: { source: 'socket', eventName: 'gunline:incoming-alert', ...payload },
      }).catch(() => {});
    };
    const ownsRoom = !scenarioContext?.socket;
    const joinScenario = () => {
      if (!ownsRoom) return;
      socket.emit('join:scenario', scenarioId, (result) => {
        if (result?.ok) loadGunline({ silent: true, immediate: true, meta: { source: 'join-ack' } }).catch(() => {});
      });
    };
    if (ownsRoom) joinScenario();
    socket.on('connect', joinScenario);
    socket.on('gunline:incoming-alert', handleIncomingAlert);
    handlers.forEach((handler, eventName) => socket.on(eventName, handler));

    return () => {
      socket.off('connect', joinScenario);
      socket.off('gunline:incoming-alert', handleIncomingAlert);
      handlers.forEach((handler, eventName) => socket.off(eventName, handler));
      if (ownsRoom) socket.emit('leave:scenario', scenarioId);
    };
  }, [isXo, loadGunline, mapping?.scenarioId, scenarioContext?.socket, showIncomingGunAlert, socket]);

  useEffect(() => {
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') {
        loadGunline({ silent: true, immediate: true, meta: { source: 'visibility' } }).catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', refreshWhenVisible);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadGunline({
          silent: true,
          meta: { source: 'reconcile-poll', connectionState },
        }).catch(() => {});
      }
    }, GUNLINE_RECONCILE_INTERVAL_MS);
    return () => {
      document.removeEventListener('visibilitychange', refreshWhenVisible);
      window.clearInterval(timer);
    };
  }, [connectionState, loadGunline]);

  useEffect(() => {
    if (!mapping) return;
    if (!isXo) {
      const nextPointId = commands.map(getCommandFiringPointId).find(Boolean)
        || getGunlineActiveFiringPointId(mapping);
      if (String(selectedFiringPointId || '') === String(nextPointId || '')) return;
      selectedFiringPointIdRef.current = nextPointId;
      setSelectedFiringPointId(nextPointId);
      selectedCommandIdRef.current = null;
      setSelectedCommandId(null);
      setSelectedRecord(null);
      setShowRecordModal(false);
      setShowFiringPointModal(false);
      return;
    }
    if (selectedFiringPointId) return;
    const latestCommandPointId = commands.map(getCommandFiringPointId).find(Boolean);
    const activePointId = firingPoints.find((point) => point.active)?.id;
    const nextPointId = latestCommandPointId || activePointId || firingPoints[0]?.id || null;
    selectedFiringPointIdRef.current = nextPointId;
    setSelectedFiringPointId(nextPointId);
  }, [commands, firingPoints, isXo, mapping, selectedFiringPointId]);

  useEffect(() => {
    if (!isXo || !gunNumbers.length) return;
    if (gunNumbers.includes(Number(selectedGunNumber))) return;
    const latestCommandGun = Number(commands.find((command) => gunNumbers.includes(Number(command?.gunNumber)))?.gunNumber);
    setSelectedGunNumber(Number.isInteger(latestCommandGun) ? latestCommandGun : gunNumbers[0]);
  }, [commands, gunNumbers, isXo, selectedGunNumber]);

  const filteredCommands = useMemo(() => {
    if (!isXo && !selectedFiringPointId) return [];
    return commands.filter((command) => {
      if (selectedFiringPointId && String(getCommandFiringPointId(command) || '') !== String(selectedFiringPointId)) return false;
      if (isXo && selectedGunNumber && Number(command?.gunNumber) !== Number(selectedGunNumber)) return false;
      return true;
    });
  }, [commands, isXo, selectedFiringPointId, selectedGunNumber]);

  const visibleUnreadCommandIds = useMemo(() => {
    if (isXo) return [];
    const visibleCommandIds = new Set(filteredCommands.map((command) => String(command.id)));
    return Object.keys(unreadEvidenceByCommandId).filter((commandId) => visibleCommandIds.has(commandId));
  }, [filteredCommands, isXo, unreadEvidenceByCommandId]);
  const visibleUnreadCount = visibleUnreadCommandIds.length;

  const xoCffOptions = useMemo(() => {
    if (!isXo) return [];
    return [...(scenarioContext?.missions || [])].sort((a, b) => {
      const dateDelta = new Date(b?.createdAt || 0).getTime() - new Date(a?.createdAt || 0).getTime();
      if (dateDelta) return dateDelta;
      return Number(b?.cffNumber || 0) - Number(a?.cffNumber || 0);
    });
  }, [isXo, scenarioContext?.missions]);

  useEffect(() => {
    if (!isXo) return;
    if (!xoCffOptions.length) {
      setSelectedXoMissionId('');
      return;
    }
    if (xoCffOptions.some((mission) => String(mission.id) === String(selectedXoMissionId))) return;
    const commandMissionId = filteredCommands.find((command) => command?.missionId)?.missionId;
    setSelectedXoMissionId(commandMissionId || xoCffOptions[0].id);
  }, [filteredCommands, isXo, selectedXoMissionId, xoCffOptions]);

  const xoChargeOptions = useMemo(() => {
    if (!isXo) return [];
    const commandCharges = commands.map((command) => (
      normalizeChargeLabel(command?.commandData?.charge || command?.commandData?.worksheetDetails?.charge)
    ));
    return [...new Set([...firingTableChargeOptions, ...commandCharges].filter(Boolean))]
      .sort(compareChargeLabels);
  }, [commands, firingTableChargeOptions, isXo]);

  useEffect(() => {
    const eligibleCommands = isXo && selectedXoMissionId
      ? filteredCommands.filter((command) => String(command?.missionId) === String(selectedXoMissionId))
      : filteredCommands;
    if (!eligibleCommands.length) {
      selectedCommandIdRef.current = null;
      setSelectedCommandId(null);
      return;
    }
    if (!eligibleCommands.some((command) => command.id === selectedCommandId)) {
      selectedCommandIdRef.current = eligibleCommands[0].id;
      setSelectedCommandId(eligibleCommands[0].id);
    }
  }, [filteredCommands, isXo, selectedCommandId, selectedXoMissionId]);

  const selectedCommand = useMemo(
    () => filteredCommands.find((command) => command.id === selectedCommandId) || (isXo ? null : filteredCommands[0]) || null,
    [filteredCommands, isXo, selectedCommandId],
  );
  const endOfMissionUi = getGunlineEndOfMissionUiState(isXo ? null : selectedCommand);
  const endOfMission = endOfMissionUi.active;

  const selectedXoMission = useMemo(
    () => xoCffOptions.find((mission) => String(mission.id) === String(selectedXoMissionId)) || null,
    [selectedXoMissionId, xoCffOptions],
  );

  useEffect(() => {
    if (!isXo || selectedXoCharge) return;
    const commandCharge = normalizeChargeLabel(
      selectedCommand?.commandData?.charge || selectedCommand?.commandData?.worksheetDetails?.charge,
    );
    if (commandCharge) setSelectedXoCharge(commandCharge);
  }, [isXo, selectedCommand, selectedXoCharge]);

  useEffect(() => {
    if (lastCommandIdRef.current === selectedCommand?.id) return;
    lastCommandIdRef.current = selectedCommand?.id || null;
    setSelectedRecord(isXo ? null : latestGunlineRecord(selectedCommand));
  }, [isXo, selectedCommand?.id]);

  const mergeCommand = useCallback((updatedCommand) => {
    if (!updatedCommand?.id) return;
    setCommands((prev) => {
      const exists = prev.some((command) => command.id === updatedCommand.id);
      if (!exists) return [updatedCommand, ...prev];
      return prev.map((command) => (command.id === updatedCommand.id ? updatedCommand : command));
    });
  }, []);

  useEffect(() => {
    if (isXo) return;
    if (!selectedCommand?.id) return;
    if (endOfMission) return;
    if (commandStatus(selectedCommand) !== 'NOT_READY') return;
    if (receivedPostedRef.current.has(selectedCommand.id)) return;

    receivedPostedRef.current.add(selectedCommand.id);
    api.post(`/gunline/commands/${selectedCommand.id}/received`)
      .then(({ data }) => mergeCommand(data))
      .catch((err) => {
        receivedPostedRef.current.delete(selectedCommand.id);
        if (isGunlineActivePointError(err) || isGunlineEndOfMissionError(err)) {
          loadGunline({ silent: true, immediate: true, meta: { source: 'active-fp-conflict' } }).catch(() => {});
        }
      });
  }, [endOfMission, isXo, loadGunline, mergeCommand, selectedCommand]);

  const handleLogout = useCallback(async () => {
    await logout();
    navigate('/login', { replace: true });
  }, [logout, navigate]);

  const handleManualSync = useCallback(async () => {
    if (manualSyncing) return;
    setManualSyncing(true);
    try {
      const result = await loadGunline({
        silent: true,
        immediate: true,
        meta: { source: 'manual-sync', requestedAt: Date.now() },
      });
      if (result) toast.success('SYNC กับ FDO แล้ว');
    } finally {
      setManualSyncing(false);
    }
  }, [loadGunline, manualSyncing]);

  const runCommandAction = useCallback(async (action, shotNumber = null) => {
    if (isXo || !selectedCommand?.id || actionBusy || isGunlineEndOfMission(selectedCommand)) return;
    setActionBusy(action);
    try {
      const payload = shotNumber ? { shotNumber } : undefined;
      const { data } = await api.post(`${apiBase}/commands/${selectedCommand.id}/${action}`, payload);
      mergeCommand(data);
      await loadGunline({ silent: true });
    } catch (err) {
      const activePointConflict = isGunlineActivePointError(err);
      const eomConflict = isGunlineEndOfMissionError(err);
      if (activePointConflict || eomConflict) {
        await loadGunline({ silent: true, immediate: true, meta: { source: eomConflict ? 'eom-conflict' : 'active-fp-conflict' } });
      }
      const message = eomConflict
        ? err.response?.data?.error || 'จบภารกิจแล้ว'
        : activePointConflict
        ? err.response?.data?.error || 'FDO เปลี่ยน Active FP แล้ว'
        : action === 'fire' && err.response?.status === 409
          ? 'ไม่สามารถ FIRE สำหรับคำสั่งนี้'
          : err.response?.data?.error || 'ส่งสถานะไม่สำเร็จ';
      toast.error(message);
    } finally {
      setActionBusy('');
    }
  }, [actionBusy, apiBase, isXo, loadGunline, mergeCommand, selectedCommand]);

  const openM17 = useCallback(async () => {
    setShowM17Modal(true);
    setM17Projection(null);
    setM17Error('');
    const missionId = isXo ? selectedXoMission?.id : selectedCommand?.missionId;
    if (!missionId) {
      setM17Error(isXo ? 'เลือก CFF ก่อนเปิด M17' : 'เลือกคำสั่งยิงก่อนเปิด M17');
      return;
    }
    setM17Loading(true);
    try {
      const { data: projection } = await api.get(`/missions/${missionId}/m17-adjust-firing`);
      setM17Projection(projection || null);
    } catch (err) {
      setM17Error(err.response?.data?.error || 'โหลดแผ่นกรุย M17 ไม่สำเร็จ');
    } finally {
      setM17Loading(false);
    }
  }, [isXo, selectedCommand?.missionId, selectedXoMission?.id]);

  const openXoTargetCharge = useCallback(() => {
    const commandCharge = normalizeChargeLabel(
      selectedCommand?.commandData?.charge || selectedCommand?.commandData?.worksheetDetails?.charge,
    );
    setDraftXoMissionId(selectedXoMission?.id || xoCffOptions[0]?.id || '');
    setDraftXoCharge(selectedXoCharge || commandCharge || xoChargeOptions[0] || '');
    setShowTargetChargeModal(true);
  }, [selectedCommand, selectedXoCharge, selectedXoMission?.id, xoCffOptions, xoChargeOptions]);

  const applyXoTargetCharge = useCallback(() => {
    if (draftXoMissionId) {
      setSelectedXoMissionId(draftXoMissionId);
      const matchingCommand = filteredCommands.find(
        (command) => String(command?.missionId) === String(draftXoMissionId),
      );
      setSelectedCommandId(matchingCommand?.id || null);
    }
    setSelectedXoCharge(draftXoCharge);
    setSelectedRecord(null);
    setShowTargetChargeModal(false);
  }, [draftXoCharge, draftXoMissionId, filteredCommands]);

  const status = commandStatus(selectedCommand);
  const data = selectedCommand?.commandData || {};
  const isAdjustFire = Boolean(data.isAdjustFire) || String(data.warningOrder || '').trim().toUpperCase() === 'ADJUST FIRE';
  const recordRows = Array.isArray(data.recordRows) ? data.recordRows : [];
  const sortedRecordRows = [...recordRows].sort((a, b) => Number(a?.shotNumber || 0) - Number(b?.shotNumber || 0));
  const gunRecordSheet = useMemo(
    () => buildGunlineAmmoExpenditure(selectedCommand),
    [selectedCommand],
  );
  const activeRecord = selectedRecord
    ? sortedRecordRows.find((row) => Number(row?.shotNumber) === Number(selectedRecord?.shotNumber)) || selectedRecord
    : null;
  const groupProgress = getGunlineShotProgress(
    selectedCommand,
    Number(activeRecord?.shotNumber || 1),
    activeRecord?.count || data.worksheetDetails?.roundsToFireLabel,
  );
  const activeShotNumber = Number(groupProgress.currentShotNumber || activeRecord?.shotNumber || 1);
  const shotProgress = getGunlineShotProgress(
    selectedCommand,
    activeShotNumber,
    activeRecord?.count || data.worksheetDetails?.roundsToFireLabel,
  );
  const activeStatus = shotProgress.status || status;
  const shotFireAllowed = isFireForEffectRecord(activeRecord) || data.fireAllowedForGun !== false;
  const fireAllowed = selectedCommand && activeStatus === 'READY' && shotFireAllowed;
  const fired = activeStatus === 'FIRED';
  const canUseReady = Boolean(selectedCommand && endOfMissionUi.canMutateStatus && !fired && !actionBusy);
  const canUseFire = Boolean(endOfMissionUi.canMutateStatus && fireAllowed && !actionBusy);
  const fireActionDisplay = getGunlineFireActionDisplay({
    enabled: canUseFire,
    fired,
    progress: shotProgress,
    shotNumber: activeShotNumber,
  });
  const details = buildStandardDetails(selectedCommand, activeRecord, isAdjustFire);
  const targetLabel = isXo ? cleanCffTargetNumber(selectedXoMission) : cleanTargetNumber(selectedCommand);
  const methodLabel = text(data.methodFullLabel || data.methodBadge, '-');
  const headerMethodLabel = isAdjustFire ? `${methodLabel} นัดที่ ${activeShotNumber}` : methodLabel;
  const unitName = text(mapping?.firingUnit?.unitName || mapping?.firingUnit?.shortName || mapping?.firingUnit?.callSign || mapping?.scenario?.name, '-');
  const gunNo = text(isXo ? selectedGunNumber : mapping?.gunNumber, '-');
  const pointName = text(selectedFiringPoint?.name, isXo ? 'FP -' : 'รอ FDO ACTIVE FP');
  const pointAlt = selectedFiringPoint?.altitude ?? '-';
  const noCommand = !selectedCommand;
  const responsibilityTone = getGunResponsibilityTone(selectedCommand, activeRecord);
  const displayDf = getDisplayDf(selectedCommand, activeRecord);
  const displayQe = getDisplayQe(selectedCommand, activeRecord);
  const fireAlertMissionId = isXo ? selectedXoMission?.id : selectedCommand?.missionId;
  const bottomPaddingClass = isXo
    ? 'pb-[calc(11rem+env(safe-area-inset-bottom))]'
    : isAdjustFire && endOfMissionUi.showStatusControls
      ? 'pb-[calc(11rem+env(safe-area-inset-bottom))]'
      : isAdjustFire
        ? 'pb-[calc(6rem+env(safe-area-inset-bottom))]'
        : endOfMissionUi.showStatusControls
          ? 'pb-[calc(7rem+env(safe-area-inset-bottom))]'
          : 'pb-[calc(1rem+env(safe-area-inset-bottom))]';

  return (
    <main className={`min-h-dvh overflow-x-hidden bg-fdc-black text-fdc-yellow-text ${endOfMission ? 'gunline-eom-glow' : ''} ${bottomPaddingClass}`}>
      {isXo ? (
        <FireAlertOverlay
          socket={socket}
          shouldDisplay={(alert) => matchesXoFireAlert(alert, {
            mapping,
            missionId: fireAlertMissionId,
            firingPointId: selectedFiringPoint?.id,
          })}
        />
      ) : <GunOperationalAlertOverlay socket={socket} mapping={mapping} />}
      {!isXo && evidenceAlert ? (
        <div
          className={`gunline-new-evidence-alert is-${evidenceAlert.mode}`}
          role="status"
          aria-live="assertive"
          aria-atomic="true"
        >
          <div className="gunline-new-evidence-alert-label">
            <strong>
              {evidenceAlert.mode === 'other'
                ? 'เป้าหมายอื่น'
                : evidenceAlert.kind === 'FIRE_ORDER'
                  ? 'คำสั่งยิงใหม่'
                  : evidenceAlert.isUpdated ? 'อัปเดตหลักฐาน' : 'หลักฐานนัดใหม่'}
            </strong>
            <span className="font-numeric">{evidenceAlert.targetLabel}</span>
            <span className="font-numeric">นัดที่ {evidenceAlert.shotNumber}</span>
            {evidenceAlert.totalUpdates > 1 ? (
              <span className="font-numeric">+{evidenceAlert.totalUpdates - 1} เป้าหมาย</span>
            ) : null}
          </div>
        </div>
      ) : null}
      <header className="sticky top-0 z-30 border-b border-fdc-border bg-fdc-black/95 px-3 py-3 backdrop-blur">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            aria-label={!isXo && visibleUnreadCount
              ? `เปิด Target List มี ${visibleUnreadCount} เป้าหมายใหม่`
              : 'เปิด Target List'}
            onClick={() => setShowTargetSidebar(true)}
            className="relative flex min-h-11 min-w-11 shrink-0 items-center justify-center border border-fdc-olive text-lime-200 transition-colors touch-manipulation active:bg-fdc-olive/30"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
            {!isXo && visibleUnreadCount > 0 ? (
              <span className="gunline-unread-count-badge font-numeric" aria-hidden="true">
                {visibleUnreadCount > 99 ? '99+' : visibleUnreadCount}
              </span>
            ) : null}
          </button>
          <div className="min-w-0 flex-1">
            <div className="text-label font-bold text-fdc-yellow-text">
              {isXo ? `XO ${unitName}` : `Gun#${gunNo} ${unitName}`}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-detail">
              <span className="text-fdc-muted">|</span>
              <span className={`font-bold ${selectedFiringPoint ? 'text-lime-200' : 'text-fdc-yellow-text'}`}>{pointName}</span>
              {selectedFiringPoint ? (
                <span className="font-numeric text-fdc-yellow-text">{formatFiringPointGrid(selectedFiringPoint)} ALT {text(pointAlt)}</span>
              ) : null}
              <span className={connectionState === 'online' ? 'text-lime-200' : connectionState === 'connecting' ? 'text-fdc-yellow-text' : 'text-red-300'}>
                {connectionState === 'online' ? 'ONLINE' : connectionState === 'connecting' ? 'SYNC' : 'OFFLINE'}
              </span>
              {endOfMission ? (
                <span className="gunline-eom-status" role="status" aria-live="polite">
                  จภ. / EOM
                </span>
              ) : null}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <AlertSoundSettingsButton
              className="flex min-h-11 min-w-11 items-center justify-center border border-fdc-border text-fdc-muted transition-colors touch-manipulation active:bg-fdc-olive/30"
            />
            {!isXo ? (
              <button
                type="button"
                aria-label={manualSyncing ? 'กำลัง SYNC ข้อมูลล่าสุดจาก FDO' : 'SYNC ข้อมูลล่าสุดจาก FDO'}
                title="SYNC ข้อมูลล่าสุดจาก FDO"
                disabled={manualSyncing}
                onClick={handleManualSync}
                className="flex min-h-11 min-w-11 items-center justify-center gap-2 border border-lime-400 px-3 text-button font-bold text-lime-200 transition-colors touch-manipulation active:bg-fdc-olive/30 disabled:cursor-wait disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-5 w-5 ${manualSyncing ? 'animate-spin motion-reduce:animate-none' : ''}`}
                  aria-hidden="true"
                />
                <span>{manualSyncing ? 'SYNC...' : 'SYNC'}</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setShowLogoutModal(true)}
              className="min-h-11 border border-fdc-border px-4 text-button font-bold text-fdc-muted active:bg-fdc-olive/20"
            >
              ออก
            </button>
          </div>
        </div>
        {isXo ? (
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setShowGunModal(true)}
              className="min-h-11 border border-fdc-olive bg-black/20 px-3 text-button font-bold text-lime-200 touch-manipulation active:bg-fdc-olive/30"
            >
              GUN #{gunNo}
            </button>
            <button
              type="button"
              onClick={() => setShowFiringPointModal(true)}
              className="min-h-11 border border-fdc-olive bg-black/20 px-3 text-button font-bold text-lime-200 touch-manipulation active:bg-fdc-olive/30"
            >
              FP
            </button>
          </div>
        ) : null}
        {error ? <div className="mt-2 border border-red-500/60 bg-red-500/10 px-3 py-2 text-detail text-red-100">{error}</div> : null}
      </header>

      {showTargetSidebar ? (
        <div className="fixed inset-0 z-50">
          <button
            type="button"
            aria-label="ปิด Target List"
            onClick={() => setShowTargetSidebar(false)}
            className="absolute inset-0 bg-black/80"
          />
          <aside className="relative z-10 flex h-dvh w-[86vw] max-w-[360px] flex-col border-r border-fdc-olive bg-fdc-dark shadow-2xl shadow-black/70">
            <div className="flex items-center justify-between border-b border-fdc-border px-4 py-3">
              <div className="min-w-0">
                <h2 className="text-panel-title font-bold text-fdc-yellow-text">TARGET LIST</h2>
                <div className="mt-1 text-detail text-fdc-muted">
                  {loading ? 'SYNC...' : `${filteredCommands.length} รายการ`}
                </div>
              </div>
              <button
                type="button"
                aria-label="ปิด Target List"
                onClick={() => setShowTargetSidebar(false)}
                className="flex min-h-11 min-w-11 shrink-0 items-center justify-center border border-fdc-border text-fdc-yellow-text transition-colors touch-manipulation active:bg-fdc-olive/30"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              <div className="divide-y divide-fdc-border/70">
                {filteredCommands.length ? filteredCommands.map((command) => {
                  const selected = command.id === selectedCommand?.id;
                  const hasUnreadEvidence = !isXo && Boolean(unreadEvidenceByCommandId[String(command.id)]);
                  const hasTimeFuze = !isXo && isGunlineTimeFuze(command, latestGunlineRecord(command));
                  const commandEnded = !isXo && isGunlineEndOfMission(command);
                  return (
                    <button
                      type="button"
                      key={command.id}
                      aria-label={`${cleanTargetNumber(command)} DF ${padMil(getCommandDf(command))} QE ${padMil(getCommandQe(command))}${commandEnded ? ' จบภารกิจแล้ว' : ''}${hasTimeFuze ? ' ใช้ชนวนเวลา' : ''}${hasUnreadEvidence ? ' มีหลักฐานใหม่' : ''}`}
                      onClick={() => {
                        const commandKey = String(command.id);
                        setUnreadEvidenceByCommandId((previous) => (
                          clearGunlineUnreadEvidence(previous, commandKey)
                        ));
                        selectedCommandIdRef.current = command.id;
                        setSelectedCommandId(command.id);
                        if (isXo) {
                          setSelectedXoMissionId(command?.missionId || '');
                          setSelectedXoCharge(normalizeChargeLabel(
                            command?.commandData?.charge || command?.commandData?.worksheetDetails?.charge,
                          ));
                        }
                        setShowTargetSidebar(false);
                      }}
                      className={`grid min-h-12 w-full grid-cols-[minmax(0,1fr)_4.75rem_4.75rem] items-center gap-1.5 px-1.5 py-2 text-body touch-manipulation transition-colors active:bg-fdc-olive/25 ${selected ? 'border-b-2 border-fdc-yellow-border bg-fdc-yellow-accent' : 'border-b-2 border-transparent'}`}
                    >
                      <span className="flex min-w-0 items-center gap-1.5 text-left font-bold text-fdc-yellow-text">
                        <ExecutionTargetLabel value={cleanTargetNumber(command)} className="min-w-0 truncate" />
                        {commandEnded ? <span className="gunline-target-eom-tag">EOM</span> : null}
                        {!commandEnded && hasTimeFuze ? <span className="gunline-target-time-fuze-tag">ช.เวลา</span> : null}
                        {!commandEnded && hasUnreadEvidence ? <span className="gunline-target-new-tag">NEW</span> : null}
                      </span>
                      <span className="whitespace-nowrap text-center font-numeric font-bold text-lime-300">DF {padMil(getCommandDf(command))}</span>
                      <span className="whitespace-nowrap text-center font-numeric font-bold text-lime-300">QE {padMil(getCommandQe(command))}</span>
                    </button>
                  );
                }) : (
                  <div className="min-h-20 py-6 text-center text-body text-fdc-muted">
                    {!isXo && !selectedFiringPoint ? 'รอ FDO ACTIVE FP' : 'NO TARGET'}
                  </div>
                )}
              </div>
            </div>
          </aside>
        </div>
      ) : null}

      <section className="space-y-3 px-3 py-3">
        <div className="border border-fdc-border bg-fdc-dark/90 p-3">
          <div className="mb-3 text-center">
            <div className="min-w-0">
              <div className="break-words text-h2 font-bold">
                <ExecutionTargetLabel value={targetLabel} className="text-fdc-yellow-text" />
                <span className="px-2 text-fdc-muted">:</span>
                <span className="text-cyan-100">{noCommand ? '-' : headerMethodLabel}</span>
              </div>
              {isXo ? (
                <div className="mt-2 text-detail font-bold text-fdc-muted">
                  GUN #{gunNo}
                  <span className="px-2">·</span>
                  <span className={activeStatus === 'FIRED' ? 'text-red-300' : activeStatus === 'READY' ? 'text-lime-200' : 'text-fdc-yellow-text'}>
                    {noCommand ? 'NO COMMAND' : activeStatus}
                  </span>
                </div>
              ) : null}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className={`border p-3 text-center ${responsibilityTone.cardClass}`}>
              <div className={`text-label font-bold ${responsibilityTone.labelClass}`}>DF</div>
              <div className={`mt-1 font-numeric text-[54px] font-bold leading-none ${responsibilityTone.valueClass}`}>{padMil(displayDf)}</div>
            </div>
            <div className={`border p-3 text-center ${responsibilityTone.cardClass}`}>
              <div className={`text-label font-bold ${responsibilityTone.labelClass}`}>QE</div>
              <div className={`mt-1 font-numeric text-[54px] font-bold leading-none ${responsibilityTone.valueClass}`}>{padMil(displayQe)}</div>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {details.map((item) => {
              const loadOnlyCueActive = !isXo
                && (item.label === 'ชนวน' || item.label === 'ว.')
                && selectedCommand?.commandData?.fireAllowedForGun === false
                && !isFireForEffectRecord(activeRecord);
              const timeFuzeActive = !isXo
                && !loadOnlyCueActive
                && (item.label === 'ชนวน' || item.label === 'ว.')
                && isGunlineTimeFuze(selectedCommand, isAdjustFire ? activeRecord : null);
              return (
                <div
                  key={item.label}
                  aria-label={loadOnlyCueActive
                    ? `${item.label} ${text(item.value)} ปืนกระบอกนี้บรรจุแต่ไม่ยิง`
                    : timeFuzeActive ? `${item.label} ${text(item.value)} ของชนวน ช.เวลา กำลังใช้งาน` : undefined}
                  className={`min-h-16 border px-2 py-2 text-center ${loadOnlyCueActive ? responsibilityTone.cardClass : `border-fdc-border bg-black/20 ${timeFuzeActive ? 'gunline-time-fuze-card' : ''}`}`}
                >
                  <div className={`gunline-command-detail-label text-label font-bold ${loadOnlyCueActive ? responsibilityTone.labelClass : 'text-fdc-muted'}`}>{item.label}</div>
                  <div className={`gunline-command-detail-value mt-1 break-words text-value font-bold ${loadOnlyCueActive ? responsibilityTone.valueClass : 'text-fdc-yellow-text'}`}>{text(item.value)}</div>
                </div>
              );
            })}
          </div>

        </div>
      </section>

      {isXo || isAdjustFire || endOfMissionUi.showStatusControls ? (
        <footer className="fixed inset-x-0 bottom-0 z-40 border-t border-fdc-border bg-fdc-black/95 px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 backdrop-blur">
        {isXo ? (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={openXoTargetCharge}
              className="col-span-2 grid min-h-14 w-full grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 border border-cyan-400/70 bg-cyan-400/10 px-3 text-button font-bold text-cyan-100 transition-colors touch-manipulation active:bg-cyan-400/20"
              aria-label={`เลือกเป้าหมาย ${targetLabel} และส่วนบรรจุ ${selectedXoCharge || 'ยังไม่เลือก'}`}
            >
              <span className="min-w-0 truncate text-right">
                เป้าหมาย <strong className="text-fdc-yellow-text">{targetLabel}</strong>
              </span>
              <span className="text-fdc-muted" aria-hidden="true">|</span>
              <span className="min-w-0 truncate text-left">
                ส่วนบรรจุ <strong className="font-numeric text-lime-200">{selectedXoCharge || 'เลือก'}</strong>
              </span>
            </button>
            <button
              type="button"
              onClick={() => setShowHipShootModal(true)}
              disabled={!scenarioContext?.scenario}
              className="min-h-16 border border-lime-400 bg-lime-400/10 text-button font-bold text-lime-200 transition-colors touch-manipulation disabled:opacity-35 active:bg-lime-400/20"
            >
              HIP SHOOT
            </button>
            <button
              type="button"
              onClick={openM17}
              disabled={!selectedXoMission}
              className="min-h-16 border border-fdc-yellow-border bg-fdc-yellow-accent text-button font-bold text-fdc-on-yellow transition-colors touch-manipulation disabled:opacity-35 active:bg-fdc-yellow-accent-pressed"
            >
              M17
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {isAdjustFire ? (
              <button
                type="button"
                onClick={() => setShowRecordModal(true)}
                disabled={!endOfMissionUi.canViewRecord || !gunRecordSheet.rows.length}
                className="min-h-14 w-full border border-fdc-olive bg-black/20 px-4 text-button font-bold text-lime-200 transition-opacity touch-manipulation disabled:opacity-40 active:bg-fdc-olive/30"
              >
                แผ่นบันทึกการยิง
              </button>
            ) : null}
            {endOfMissionUi.showStatusControls ? (
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={!canUseReady}
                  aria-label={!canUseReady
                    ? `${activeStatus === 'READY' ? 'HOLD' : 'READY'} รอคำสั่งจากศูนย์อำนวยการยิง`
                    : undefined}
                  onClick={() => runCommandAction(activeStatus === 'READY' ? 'hold' : 'ready', activeShotNumber)}
                  className={`min-h-16 text-button font-bold text-black transition-colors disabled:bg-lime-950 disabled:text-lime-200 disabled:opacity-100 ${activeStatus === 'READY' ? 'bg-fdc-yellow-accent active:bg-fdc-yellow-accent-pressed' : 'bg-lime-400 active:bg-lime-300'}`}
                >
                  <span className="block">{activeStatus === 'READY' ? 'HOLD' : 'READY'}</span>
                  <span className={`mt-1 block px-1 ${canUseReady ? 'font-numeric text-detail leading-none' : 'text-label leading-tight'}`}>
                    {formatGunlineReadyActionDetail(canUseReady, shotProgress, activeShotNumber)}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={!canUseFire}
                  onClick={() => runCommandAction('fire', activeShotNumber)}
                  className="min-h-16 bg-red-600 text-button font-bold text-white transition-colors disabled:bg-red-950 disabled:text-red-300 disabled:opacity-100 active:bg-red-500"
                >
                  <span className="block">{fireActionDisplay.label}</span>
                  {fireActionDisplay.detail ? (
                    <span className="mt-1 block px-1 font-numeric text-detail leading-none">
                      {fireActionDisplay.detail}
                    </span>
                  ) : null}
                </button>
              </div>
            ) : null}
          </div>
        )}
        </footer>
      ) : null}

      {isXo && showFiringPointModal ? (
        <ModalShell title="เลือก FP" onClose={() => setShowFiringPointModal(false)}>
          <div className="space-y-2">
            {firingPoints.length ? firingPoints.map((point) => (
              <button
                type="button"
                key={point.id}
                onClick={() => {
                  selectedFiringPointIdRef.current = point.id;
                  setSelectedFiringPointId(point.id);
                  setShowFiringPointModal(false);
                }}
                className={`min-h-16 w-full border px-3 py-2 text-left touch-manipulation active:bg-fdc-olive/30 ${point.id === selectedFiringPointId ? 'border-fdc-yellow-border bg-fdc-yellow-accent' : 'border-fdc-border bg-black/20'}`}
              >
                <div className="text-body font-bold text-lime-200">{text(point.name, 'FP -')}</div>
                <div className="mt-1 font-numeric text-detail text-fdc-yellow-text">{formatFiringPointGrid(point)} ALT {text(point.altitude)}</div>
              </button>
            )) : (
              <div className="py-6 text-center text-fdc-muted">ไม่พบ FP ของหน่วยยิง</div>
            )}
          </div>
        </ModalShell>
      ) : null}

      {showGunModal ? (
        <ModalShell title="เลือก Gun" onClose={() => setShowGunModal(false)}>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {gunNumbers.length ? gunNumbers.map((gun) => {
              const assignment = gunUserAssignments.assignmentsByGun.get(
                gunAssignmentKey(mapping?.firingUnitId, gun),
              ) || null;
              const busy = gunUserAssignments.busyKey === gunAssignmentKey(mapping?.firingUnitId, gun);
              return (
                <div
                  key={gun}
                  className={`gun-user-xo-card border p-2 ${Number(gun) === Number(selectedGunNumber) ? 'border-fdc-yellow-border bg-fdc-yellow-accent' : 'border-fdc-border bg-black/20'}`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedGunNumber(gun);
                      setShowGunModal(false);
                    }}
                    className={`min-h-12 w-full px-3 py-2 text-center font-numeric text-h3 font-bold touch-manipulation active:bg-fdc-olive/30 ${Number(gun) === Number(selectedGunNumber) ? 'text-fdc-yellow-text' : 'text-lime-200'}`}
                  >
                    GUN #{gun}
                  </button>
                  <GunUserAssignmentSelect
                    compact
                    firingUnitId={mapping?.firingUnitId || ''}
                    gunNumber={gun}
                    unitLabel={mapping?.firingUnit?.shortName || mapping?.firingUnit?.unitName || mapping?.firingUnit?.callSign || 'Firing Unit'}
                    users={gunUserAssignments.users}
                    assignment={assignment}
                    canAssign={gunUserAssignments.canAssign}
                    disabled={gunUserAssignments.loading}
                    busy={busy}
                    onAssign={(userId) => gunUserAssignments.assign({
                      targetFiringUnitId: mapping?.firingUnitId,
                      gunNumber: gun,
                      userId,
                      unitLabel: mapping?.firingUnit?.shortName || mapping?.firingUnit?.unitName || mapping?.firingUnit?.callSign || 'Firing Unit',
                    })}
                  />
                </div>
              );
            }) : (
              <div className="col-span-2 py-6 text-center text-fdc-muted">ไม่พบหมายเลขปืน</div>
            )}
          </div>
        </ModalShell>
      ) : null}

      {showTargetChargeModal ? (
        <ModalShell title="เลือกเป้าหมาย / ส่วนบรรจุ" onClose={() => setShowTargetChargeModal(false)} placement="center">
          <div className="space-y-5">
            <section aria-labelledby="xo-target-selector-label">
              <h3 id="xo-target-selector-label" className="mb-2 text-label font-bold text-fdc-yellow-text">CFF / เป้าหมาย</h3>
              <div className="space-y-2" role="listbox" aria-label="CFF เป้าหมาย XO">
                {xoCffOptions.length ? xoCffOptions.map((mission) => {
                  const active = String(mission.id) === String(draftXoMissionId);
                  const matchingCommand = filteredCommands.find(
                    (command) => String(command?.missionId) === String(mission.id),
                  );
                  return (
                    <button
                      type="button"
                      role="option"
                      aria-selected={active}
                      key={mission.id}
                      onClick={() => {
                        setDraftXoMissionId(mission.id);
                        const commandCharge = normalizeChargeLabel(
                          matchingCommand?.commandData?.charge || matchingCommand?.commandData?.worksheetDetails?.charge,
                        );
                        if (commandCharge) setDraftXoCharge(commandCharge);
                      }}
                      className={`grid min-h-16 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border px-3 py-2 text-left transition-colors touch-manipulation active:bg-fdc-olive/30 ${active ? 'border-fdc-yellow-border bg-fdc-yellow-accent' : 'border-fdc-border bg-black/20'}`}
                    >
                      <span className="min-w-0">
                        <span className="block break-words text-body font-bold text-fdc-yellow-text">
                          {cleanCffTargetNumber(mission)}
                        </span>
                        <span className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-detail text-fdc-muted">
                          <span className="font-numeric">CFF #{text(mission?.cffNumber)}</span>
                          <span>{text(mission?.cff?.warningOrder, 'WO —')}</span>
                          <span className="font-numeric">{formatCffGrid(mission)}</span>
                        </span>
                      </span>
                      <span className={`whitespace-nowrap text-detail font-bold ${matchingCommand ? 'text-lime-200' : 'text-fdc-muted'}`}>
                        {matchingCommand ? 'มีคำสั่งยิง' : 'รอคำสั่งยิง'}
                      </span>
                    </button>
                  );
                }) : (
                  <div className="min-h-14 border border-fdc-border bg-black/20 px-3 py-4 text-center text-body text-fdc-muted">
                    ยังไม่มี CFF ใน Scenario นี้
                  </div>
                )}
              </div>
            </section>

            <section aria-labelledby="xo-charge-selector-label">
              <h3 id="xo-charge-selector-label" className="mb-2 text-label font-bold text-lime-200">ส่วนบรรจุ</h3>
              <div className="grid grid-cols-3 gap-2" role="listbox" aria-label="ส่วนบรรจุ XO">
                {xoChargeOptions.length ? xoChargeOptions.map((charge) => {
                  const active = String(charge) === String(draftXoCharge);
                  return (
                    <button
                      type="button"
                      role="option"
                      aria-selected={active}
                      key={charge}
                      onClick={() => setDraftXoCharge(charge)}
                      className={`min-h-12 border px-2 font-numeric text-button font-bold transition-colors touch-manipulation active:bg-fdc-olive/30 ${active ? 'border-lime-300 bg-lime-400/15 text-lime-100' : 'border-fdc-border bg-black/20 text-fdc-yellow-text'}`}
                    >
                      {charge}
                    </button>
                  );
                }) : (
                  <div className="col-span-3 min-h-12 border border-fdc-border bg-black/20 px-3 py-3 text-center text-body text-fdc-muted">
                    ไม่พบข้อมูลส่วนบรรจุ
                  </div>
                )}
              </div>
            </section>

            <div className="grid grid-cols-2 gap-2 border-t border-fdc-border pt-4">
              <button
                type="button"
                onClick={() => setShowTargetChargeModal(false)}
                className="min-h-12 border border-fdc-border px-3 text-button font-bold text-fdc-yellow-text transition-colors touch-manipulation active:bg-fdc-olive/30"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={applyXoTargetCharge}
                disabled={!draftXoMissionId || !draftXoCharge}
                className="min-h-12 border border-lime-300 bg-lime-400/15 px-3 text-button font-bold text-lime-100 transition-colors touch-manipulation disabled:opacity-35 active:bg-lime-400/25"
              >
                ใช้ค่านี้
              </button>
            </div>
          </div>
        </ModalShell>
      ) : null}

      {showRecordModal ? (
        <ModalShell title="แผ่นบันทึกการยิง" onClose={() => setShowRecordModal(false)} placement="center" size="wide">
          {gunRecordSheet.rows.length ? (
            <GunRecordTable
              sheet={gunRecordSheet}
              command={selectedCommand}
              activeRecord={activeRecord}
              onSelect={(row) => {
                setSelectedRecord(row);
                setShowRecordModal(false);
              }}
            />
          ) : (
            <div className="py-6 text-center text-fdc-muted">ยังไม่มี Record</div>
          )}
        </ModalShell>
      ) : null}

      {isXo ? (
        <Modal
          open={showHipShootModal}
          variant="hud-center"
          panelClassName="w-[96vw] max-w-none h-[92dvh] max-h-[92dvh] mx-2"
          onClose={() => setShowHipShootModal(false)}
          title="XO · HIP SHOOT"
        >
          <div className="h-full min-h-0 overflow-auto p-3 sm:p-4">
            {scenarioContext?.scenario ? (
              <HipShootFiringPointManager
                scenarioId={mapping?.scenarioId}
                scenario={scenarioContext.scenario}
                units={(scenarioContext.scenario.firingUnits || []).filter((unit) => String(unit.id) === String(mapping?.firingUnitId))}
                primaryCharge={selectedXoCharge || data.charge || data.worksheetDetails?.charge || ''}
                onUpdate={async () => {
                  await Promise.all([
                    scenarioContext.loadScenario?.(),
                    loadGunline({ silent: true }),
                  ]);
                }}
                onSaved={() => setShowHipShootModal(false)}
              />
            ) : (
              <div className="grid h-full place-items-center text-body text-fdc-muted">LOADING HIP SHOOT</div>
            )}
          </div>
        </Modal>
      ) : null}

      {isXo ? (
        <Modal
          open={showM17Modal}
          variant="hud-center"
          panelClassName="w-[96vw] max-w-5xl h-[92dvh] max-h-[92dvh] mx-2"
          onClose={() => setShowM17Modal(false)}
          title={`XO · M17 · ${targetLabel} · GUN #${gunNo}`}
        >
          <div className="h-full min-h-0 overflow-hidden p-3 sm:p-4">
            <M17AdjustFiringPanel
              projection={m17Projection}
              loading={m17Loading}
              error={m17Error}
            />
          </div>
        </Modal>
      ) : null}

      {showLogoutModal ? (
        <ModalShell title="ยืนยันออกจากระบบ" onClose={() => setShowLogoutModal(false)} placement="center">
          <div className="space-y-4">
            <div className="border border-fdc-border bg-black/25 px-4 py-4 text-center text-body text-fdc-yellow-text">
              ต้องการออกจากระบบ{isXo ? ' XO' : 'เครื่องปืนนี้'}หรือไม่
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setShowLogoutModal(false)}
                className="min-h-14 border border-fdc-border px-4 text-button font-bold text-fdc-yellow-text transition-colors touch-manipulation active:bg-fdc-olive/30"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="min-h-14 border border-red-500 bg-red-700 px-4 text-button font-bold text-white transition-colors touch-manipulation active:bg-red-600"
              >
                ออกจากระบบ
              </button>
            </div>
          </div>
        </ModalShell>
      ) : null}
    </main>
  );
}
