import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Calculator,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Clock3,
  Crosshair,
  FileText,
  LoaderCircle,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Radio,
  ShieldAlert,
  Square,
  Target,
  Trash2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../utils/api';
import {
  formatChargeThaiLabel,
  formatFiringUnitName,
  formatFuzeLabel,
  formatProjectileLabel,
} from '../../utils/military';
import {
  CORRECTION_MODE_MET_TO_TARGET,
  CORRECTION_MODE_MET_VE,
  useMissionComputation,
} from '../../hooks/useMissionComputation';
import { useScenario } from '../../context/ScenarioContext';
import DtgText from '../common/DtgText';
import Modal from '../common/Modal';
import { FiringPlanExecutionCard } from '../common/FiringPlanExecutionAlertDeck';
import SpecialCorrectionPanel from '../SpecialCorrection/SpecialCorrectionPanel';
import { playAlertSoundOnce } from '../../utils/alertSound';
import {
  FIRING_PLAN_RATE,
  combineLocalDateTime,
  combinePlanReferenceDateTime,
  firingPlanDurationMinutes,
  firingPlanExecutionReadiness,
  firingPlanExecutionStates,
  firingPlanEngagementEvidenceReady,
  firingPlanEngagementTimeOfFlight,
  firingPlanEndTime,
  firingPlanHHourWithinWindow,
  firingPlanRelativeMinuteLabel,
  firingPlanShotSchedule,
  firingPlanStartTime,
  firingPlanTickAvailability,
  firingPlanTickClock,
  firingPlanTickDisplayTime,
  firingPlanTickRelativeLabel,
  firingPlanTimeOfFlightFromValues,
  buildFiringPlanSimulationExecution,
  projectFiringPlanEngagements,
  sortFiringPlans,
  splitLocalDateTime,
} from '../../utils/firingPlan';
import './FiringPlanPanel.css';

const WRITE_ROLES = new Set(['ADMIN', 'FDO', 'COMPUTER']);
const FIRING_PLAN_SHOT_TABLE_WIDTH = 288;

function apiError(error, fallback) {
  return error?.response?.data?.error || error?.message || fallback;
}

function planDraft(plan = null) {
  const local = splitLocalDateTime(plan?.startsAt || new Date());
  const durationMinutes = String(plan?.durationMinutes || 10);
  const startMs = new Date(plan?.startsAt || new Date()).getTime();
  const fallbackHHourAt = Number.isNaN(startMs)
    ? new Date()
    : new Date(startMs + Number(durationMinutes) * 30_000);
  const hHour = splitLocalDateTime(plan?.hHourAt || fallbackHHourAt);
  return {
    name: plan?.name || '',
    date: local.date,
    time: local.time,
    hHourTime: hHour.time,
    endTime: plan?.endsAt ? splitLocalDateTime(plan.endsAt).time : firingPlanEndTime(local.time, durationMinutes),
    durationMinutes,
  };
}

function firingPlanDraftTiming(draft) {
  const startsAt = combineLocalDateTime(draft.date, draft.time);
  const durationMinutes = Number(draft.durationMinutes);
  const hHourAt = combinePlanReferenceDateTime(
    draft.date,
    draft.hHourTime,
    draft.time,
    durationMinutes,
  );
  const startMs = startsAt ? new Date(startsAt).getTime() : Number.NaN;
  const endsAt = Number.isNaN(startMs) || !Number.isInteger(durationMinutes)
    ? ''
    : new Date(startMs + durationMinutes * 60_000).toISOString();
  return {
    startsAt,
    hHourAt,
    endsAt,
    hHourValid: firingPlanHHourWithinWindow(startsAt, hHourAt, durationMinutes),
    startLabel: firingPlanRelativeMinuteLabel(hHourAt, startsAt),
    endLabel: firingPlanRelativeMinuteLabel(hHourAt, endsAt),
  };
}

function planHHourAt(plan) {
  if (plan?.hHourAt) return plan.hHourAt;
  const startMs = new Date(plan?.startsAt).getTime();
  return Number.isNaN(startMs)
    ? ''
    : new Date(startMs + Number(plan?.durationMinutes || 0) * 30_000).toISOString();
}

function formatCompactNumber(value) {
  if (value == null || value === '') return '—';
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return String(value);
  return String(Number(numeric.toFixed(2)));
}

function formatPlanHeaderDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
  return match ? `${match[3]}/${match[2]}/${match[1]}` : '—';
}

function formatPlanHeaderTime(value) {
  const match = /^(\d{2}):(\d{2})(?::(\d{2}))?/.exec(String(value || ''));
  return match ? `${match[1]}:${match[2]}:${match[3] || '00'}` : '—';
}

function targetRecords(scenario, missions) {
  const missionRows = (missions || []).filter((mission) => mission?.cff).map((mission) => ({
    key: `mission:${mission.id}`,
    missionId: mission.id,
    positionId: null,
    number: mission.targetNumber || mission.cff?.targetNumber || mission.cff?.targetNo || 'CFF',
    label: mission.cff?.targetDescription || mission.cff?.description || 'MISSION TARGET',
    easting: mission.cff?.targetEasting ?? mission.cff?.gridEasting,
    northing: mission.cff?.targetNorthing ?? mission.cff?.gridNorthing,
    altitude: mission.cff?.targetAltitude ?? mission.cff?.gridAltitude,
    kind: 'CFF',
  }));
  const positionRows = (scenario?.positions || [])
    .filter((position) => ['TARGET', 'TGT'].includes(String(position?.type || '').toUpperCase()))
    .map((position) => ({
      key: `position:${position.id}`,
      missionId: null,
      positionId: position.id,
      number: position.targetNumber || position.label || 'TGT',
      label: position.label || position.targetNumber || 'MANUAL TARGET',
      easting: position.easting,
      northing: position.northing,
      altitude: position.altitude,
      kind: 'TGT',
    }));
  return [...missionRows, ...positionRows];
}

function statusClass(status) {
  const value = String(status || 'REQUIRED').toLowerCase();
  return ['ready', 'updated'].includes(value) ? 'is-ready'
    : value === 'computing' ? 'is-computing'
      : ['error', 'required', 'stale'].includes(value) ? 'is-alert'
        : '';
}

function statusPresentation(status) {
  const value = String(status || 'REQUIRED').toUpperCase();
  if (value === 'COMPUTING') return { label: 'COMPUTING', Icon: LoaderCircle };
  if (value === 'READY' || value === 'UPDATED') return { label: value, Icon: CheckCircle2 };
  return { label: value, Icon: CircleAlert };
}

function FiringPlanConfirmDialog({ open, title, description, confirmLabel, busy = false, onConfirm, onClose }) {
  return (
    <Modal
      open={open}
      onClose={busy ? undefined : onClose}
      title={title}
      variant="hud-center"
      panelClassName="fp-confirm-modal"
      bodyClassName="fp-confirm-modal-body"
      accessible
      ariaLabel={title}
    >
      <div className="fp-confirm-content">
        <CircleAlert size={28} aria-hidden="true" />
        <p>{description}</p>
      </div>
      <div className="fp-confirm-actions">
        <button type="button" className="fp-secondary-action" onClick={onClose} disabled={busy} data-modal-autofocus>
          ยกเลิก
        </button>
        <button type="button" className="fp-danger-action" onClick={onConfirm} disabled={busy}>
          <Trash2 size={17} aria-hidden="true" />
          {busy ? 'กำลังลบ…' : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

function FiringPlanActivationDialog({ open, plan, readiness, busy, onConfirm, onClose }) {
  if (!plan) return null;
  const projected = projectFiringPlanEngagements(
    plan.engagements || [],
    plan.ratePerMinute,
    plan.durationMinutes,
    0,
  );
  const totalRounds = projected.reduce((sum, engagement) => sum + (engagement.pairAssignments || []).reduce((pairSum, assignment) => (
    pairSum + Number(engagement.shotCount || 0) * Number(assignment?.pair?.firingUnit?.gunCount || 0)
  ), 0), 0);
  return (
    <Modal
      open={open}
      onClose={busy ? undefined : onClose}
      title="ยืนยันเปิดใช้งานแผนการยิง"
      variant="hud-center"
      panelClassName="fp-activation-dialog"
      accessible
      ariaLabel="ยืนยันเปิดใช้งานระบบแผนการยิง"
    >
      <div className="fp-activation-body">
        <div className="fp-activation-status">
          {readiness.ready ? <CheckCircle2 size={24} aria-hidden="true" /> : <ShieldAlert size={24} aria-hidden="true" />}
          <strong>{readiness.ready ? 'ข้อมูลพร้อมเปิดใช้งาน' : 'ข้อมูลยังไม่พร้อม'}</strong>
        </div>
        <dl className="fp-activation-summary">
          <div><dt>แผนการยิง</dt><dd>{plan.name}</dd></div>
          <div><dt>คู่ยิง</dt><dd>{plan.pairs?.length || 0} คู่</dd></div>
          <div><dt>หน่วยแรก</dt><dd>{formatFiringUnitName(plan.pairs?.[0]?.firingUnit, '—')} · {plan.pairs?.[0]?.firingPoint?.name || '—'}</dd></div>
          <div><dt>ช่วงเวลา</dt><dd>{formatPlanHeaderTime(splitLocalDateTime(plan.startsAt).time)} – {formatPlanHeaderTime(splitLocalDateTime(plan.endsAt).time)}</dd></div>
          <div><dt>เป้าหมาย</dt><dd>{projected.length} เป้าหมาย</dd></div>
          <div><dt>กระสุนรวม</dt><dd>{totalRounds} นัด</dd></div>
        </dl>
        {!readiness.ready && (
          <ul className="fp-activation-errors">
            {readiness.failures.map((failure) => <li key={failure}>{failure}</li>)}
          </ul>
        )}
        <p className="fp-activation-lock-note">เมื่อยืนยัน ระบบจะทำงานตามเวลา Server และล็อกการแก้ไขแผนจนกว่าจะจบหรือยกเลิก</p>
      </div>
      <footer className="fp-dialog-actions">
        <button type="button" className="fp-dialog-cancel" disabled={busy} onClick={onClose}>ยกเลิก</button>
        <button type="button" className="fp-dialog-confirm" disabled={busy || !readiness.ready} onClick={onConfirm}>
          <Play size={17} aria-hidden="true" /> {busy ? 'กำลังเปิดใช้งาน…' : 'ยืนยันเปิดใช้งาน'}
        </button>
      </footer>
    </Modal>
  );
}

function FiringPlanValuePicker({ open, title, options, value, onSelect, onClose }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`เลือก ${title}`}
      variant="hud-center"
      panelClassName="fp-value-picker-modal"
      bodyClassName="fp-value-picker-body"
      accessible
      ariaLabel={`เลือกค่า ${title}`}
    >
      <div className="fp-value-picker-list" role="group" aria-label={title}>
        {options.map((option) => {
          const selected = String(option.value) === String(value);
          return (
            <button
              type="button"
              aria-pressed={selected}
              className={selected ? 'is-selected' : ''}
              data-modal-autofocus={selected || undefined}
              key={`${title}:${option.value}`}
              onClick={() => {
                onSelect(option.value);
                onClose();
              }}
            >
              <span>{option.label}</span>
              {selected && <Check size={18} aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    </Modal>
  );
}

function FiringPlanChargePicker({ open, options, value, chartRange, onSelect, onClose }) {
  const chartRangeNumber = Number(chartRange);
  const hasChartRange = Number.isFinite(chartRangeNumber);
  const rangeContainsChartRange = (rangeMeta) => {
    if (!hasChartRange) return false;
    const minRange = Number(rangeMeta?.minRange);
    const maxRange = Number(rangeMeta?.maxRange);
    return Number.isFinite(minRange)
      && Number.isFinite(maxRange)
      && chartRangeNumber >= minRange
      && chartRangeNumber <= maxRange;
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="เลือกส่วนบรรจุ"
      variant="hud-center"
      panelClassName="fp-value-picker-modal fp-charge-picker-modal"
      bodyClassName="fp-value-picker-body fp-charge-picker-body"
      accessible
      ariaLabel="เลือกส่วนบรรจุและช่วงมุมยิง"
    >
      <div className="fp-charge-picker-context">
        <span>ระยะเรขา</span>
        <strong>{hasChartRange ? `${formatCompactNumber(chartRangeNumber)} ม.` : '—'}</strong>
      </div>
      <div className="fp-charge-picker-list" role="group" aria-label="ส่วนบรรจุและช่วงระยะยิง">
        {options.map((option) => {
          const selected = String(option.key) === String(value);
          const label = formatChargeThaiLabel(option.charge, option.charge);
          const lowRange = option.rangeByCurve?.low;
          const highRange = option.rangeByCurve?.high;
          const lowInRange = rangeContainsChartRange(lowRange);
          const highInRange = rangeContainsChartRange(highRange);
          const inRange = lowInRange || highInRange;
          return (
            <button
              type="button"
              aria-pressed={selected}
              aria-label={`${label} มุมยิงเล็ก ${lowRange?.display || 'ไม่มีข้อมูล'} มุมยิงใหญ่ ${highRange?.display || 'ไม่มีข้อมูล'}${inRange ? ' ระยะตรงกัน' : ''}`}
              className={`${selected ? 'is-selected' : ''} ${inRange ? 'is-range-matched' : ''}`.trim()}
              data-modal-autofocus={selected || undefined}
              key={option.key}
              onClick={() => {
                onSelect(option.key);
                onClose();
              }}
            >
              <span className="fp-charge-picker-name">{label}</span>
              <span className="fp-charge-picker-separator" aria-hidden="true">|</span>
              <span className={`fp-charge-picker-range ${lowInRange ? 'is-range-match' : ''}`}>
                <em>มุมยิงเล็ก:</em>
                <strong>{lowRange?.display || '—'}</strong>
              </span>
              <span className="fp-charge-picker-separator" aria-hidden="true">|</span>
              <span className={`fp-charge-picker-range ${highInRange ? 'is-range-match' : ''}`}>
                <em>มุมยิงใหญ่:</em>
                <strong>{highRange?.display || '—'}</strong>
              </span>
              {selected && <Check className="fp-charge-picker-check" size={18} aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    </Modal>
  );
}

function PlanningSpecialWorkspace({
  open,
  onClose,
  plan,
  engagement,
  computationModel,
  metRecords,
  canWrite,
  onPlanChange,
}) {
  const pair = engagement?.pair || null;
  const engagementId = engagement?.engagementId || engagement?.id;
  const specialRouteBase = engagement?.engagementPairId
    ? `/firing-plan-engagement-pairs/${engagement.engagementPairId}`
    : `/firing-plan-engagements/${engagementId}`;
  const values = computationModel?.values || {};
  const controls = computationModel?.controls || {};
  const selectedTable = computationModel?.selectedTable || null;
  const activeBatch = engagement?.activeSpecialBatch || null;
  const firingConditions = {
    weaponType: selectedTable?.weaponType || null,
    charge: selectedTable?.charge || null,
    curve: controls.selectedCurve || '0',
    projectile: controls.selectedShell || null,
    fuze: controls.selectedFuze || null,
  };
  const syntheticMission = useMemo(() => engagement ? ({
    id: engagement.id,
    targetNumber: engagement.target?.number || '',
    cff: {
      targetNumber: engagement.target?.number || '',
      targetDescription: engagement.target?.label || '',
      targetEasting: engagement.target?.easting ?? null,
      targetNorthing: engagement.target?.northing ?? null,
      targetAltitude: engagement.target?.altitude ?? null,
      projectile: controls.selectedShell || 'HE',
      fuze: controls.selectedFuze || 'QUICK',
    },
    computedData: {
      ...values,
      config: {
        ...(computationModel?.issueSnapshot?.controls || {}),
        ...firingConditions,
        selectedShell: controls.selectedShell || '',
        selectedFuze: controls.selectedFuze || '',
      },
      chartData: {
        chartRange: values.expressedChartRange ?? values.chartRange ?? null,
        chartDeflection: values.chartDeflection ?? null,
        gridAzimuth: values.gridAzimuth ?? values.direction ?? null,
      },
    },
  }) : null, [
    computationModel?.issueSnapshot?.controls,
    controls.selectedFuze,
    controls.selectedShell,
    engagement,
    firingConditions.charge,
    firingConditions.curve,
    firingConditions.weaponType,
    values,
  ]);

  const savePlanningBatch = useCallback(async (payload) => {
    if (!engagement?.id || !canWrite) return null;
    const specialMode = {
      converge: 'CONVERGE',
      linear: 'LINEAR_TARGET',
      specialSheaf: 'SPECIAL_SHEAF',
    }[payload?.batch?.specialMode] || 'CONVERGE';
    const sourceMode = {
      none: 'NO_CORR',
      registration: 'REGISTRATION',
      met: 'MET',
    }[payload?.source?.sourceMode || payload?.batch?.sourceMode] || 'NO_CORR';
    const sourceReferenceId = payload?.source?.registrationCorrectionId
      || payload?.source?.concurrentRecordId
      || payload?.source?.metMessageId
      || null;
    const { data } = await api.post(`${specialRouteBase}/special-corrections`, {
      specialMode,
      sourceMode,
      sourceReferenceId,
      inputs: {
        schemaVersion: 2,
        batch: payload.batch,
        source: payload.source,
      },
      gunResults: payload.gunResults,
      sourceSignature: engagement.currentSourceSignature || null,
    });
    onPlanChange?.({
      ...plan,
      engagements: plan.engagements.map((row) => row.id === engagementId ? {
        ...row,
        pairAssignments: (row.pairAssignments || []).map((assignment) => (
          assignment.id === engagement.engagementPairId
            ? { ...assignment, computationStatus: 'READY', activeSpecialBatch: data }
            : assignment
        )),
      } : row),
    });
    return data;
  }, [canWrite, engagement?.currentSourceSignature, engagement?.engagementPairId, engagementId, onPlanChange, plan, specialRouteBase]);

  const deactivatePlanningBatch = useCallback(async () => {
    if (!engagement?.id || !canWrite) return;
    try {
      const { data } = await api.delete(`${specialRouteBase}/special-corrections/active`);
      onPlanChange?.(data);
      toast.success('ยกเลิกการใช้ตัวแก้พิเศษแล้ว · เก็บประวัติเดิมไว้');
    } catch (error) {
      toast.error(apiError(error, 'ยกเลิกตัวแก้พิเศษไม่สำเร็จ'));
    }
  }, [canWrite, engagement?.id, onPlanChange, specialRouteBase]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`ตัวแก้พิเศษสำหรับแผน · ${engagement?.target?.number || ''}`}
      variant="hud-fullscreen"
      panelClassName="fp-special-modal"
      accessible
      ariaLabel="ตัวแก้พิเศษสำหรับแผนการยิง"
    >
      <div className="fp-planning-special-host">
        <SpecialCorrectionPanel
          activeMissionOverride={syntheticMission}
          activeFiringUnitId={pair?.firingUnitId || plan?.firingUnitId || null}
          activeFiringPointId={pair?.firingPointId || plan?.firingPointId || null}
          metRecords={metRecords}
          primaryCharge={selectedTable?.charge || null}
          primaryFiringConditions={firingConditions}
          planningMode
          planningActiveBatch={activeBatch}
          planningSourceSignature={engagement?.currentSourceSignature || null}
          onPlanningBatchSaved={savePlanningBatch}
          onPlanningDeactivate={deactivatePlanningBatch}
        />
        <p className="fp-planning-note"><ShieldAlert size={15} /> ใช้เฉพาะแผนการยิง · ไม่สร้าง Fire Order, Firing Sheet หรือแก้ Mission computedData</p>
      </div>
    </Modal>
  );
}

function FiringPlanComputation({
  scenario,
  metRecords,
  plan,
  engagement,
  canWrite,
  actionBusy,
  onPatchEngagement,
  onUpdatePairs,
  onRemoveEngagement,
  onPlanChange,
}) {
  const [specialOpen, setSpecialOpen] = useState(false);
  const [controlPicker, setControlPicker] = useState('');
  const [savingComputation, setSavingComputation] = useState(false);
  const [selectedAssignmentId, setSelectedAssignmentId] = useState(engagement?.pairAssignments?.[0]?.id || '');
  const lastSavedRef = useRef('');
  const target = engagement?.target || {};
  useEffect(() => {
    setSelectedAssignmentId((current) => (
      engagement?.pairAssignments?.some((assignment) => assignment.id === current)
        ? current
        : engagement?.pairAssignments?.[0]?.id || ''
    ));
    lastSavedRef.current = '';
  }, [engagement?.id, engagement?.pairAssignments]);
  const assignment = engagement?.pairAssignments?.find((row) => row.id === selectedAssignmentId)
    || engagement?.pairAssignments?.[0]
    || null;
  const pair = assignment?.pair || plan?.pairs?.[0] || {
    firingUnitId: plan?.firingUnitId,
    firingPointId: plan?.firingPointId,
    firingUnit: plan?.firingUnit,
    firingPoint: plan?.firingPoint,
  };
  const syntheticMission = useMemo(() => engagement ? ({
    id: engagement.id,
    targetNumber: target.number,
    cff: {
      targetEasting: target.easting,
      targetNorthing: target.northing,
      targetAltitude: target.altitude,
      projectile: assignment?.computationControls?.shell || 'HE',
      fuze: assignment?.computationControls?.fuze || 'QUICK',
      firingUnit: pair.firingUnit,
    },
    computedData: { config: assignment?.computationControls || {} },
  }) : null, [assignment?.computationControls, engagement, pair.firingUnit, target.altitude, target.easting, target.northing, target.number]);
  const activeSetup = useMemo(() => engagement ? ({
    id: assignment?.id || engagement.id,
    computedData: { config: assignment?.computationControls || {} },
    computationSnapshot: assignment?.computationSnapshot || null,
  }) : null, [assignment, engagement]);
  const model = useMissionComputation({
    scenario,
    activeMission: syntheticMission,
    metRecords,
    activeFiringPoint: pair.firingPoint,
    activeSetup,
    firingUnitContextId: pair.firingUnitId,
  });
  const { controls, values } = model;
  const controlsSnapshot = useMemo(() => ({
    ...(model.issueSnapshot?.controls || {}),
    selectedTableKey: controls.selectedTableKey || '',
    curve: controls.selectedCurve || '0',
    shell: controls.selectedShell || '',
    fuze: controls.selectedFuze || '',
    correctionId: controls.selectedRegistrationCorrectionId || '',
    correctionLineOverride: controls.correctionLineOverride || null,
    selectedFiringUnitId: pair.firingUnitId,
    firingPointId: pair.firingPointId,
  }), [
    controls.correctionLineOverride,
    controls.selectedCurve,
    controls.selectedFuze,
    controls.selectedRegistrationCorrectionId,
    controls.selectedShell,
    controls.selectedTableKey,
    model.issueSnapshot?.controls,
    pair.firingPointId,
    pair.firingUnitId,
  ]);

  const calculationReady = values.deflectionToFire != null && values.qe != null;
  const computationSnapshot = useMemo(() => ({
    controls: controlsSnapshot,
    values: model.issueSnapshot?.values || values,
    selectedTable: model.selectedTable || null,
    correctionLabel: model.correctionLabel || 'NO CORR',
  }), [controlsSnapshot, model.correctionLabel, model.issueSnapshot?.values, model.selectedTable, values]);
  const computationFingerprint = useMemo(() => JSON.stringify([
    assignment?.id,
    controlsSnapshot,
    computationSnapshot.values,
    model.loadingTables,
  ]), [assignment?.id, computationSnapshot.values, controlsSnapshot, model.loadingTables]);
  const persistComputation = useCallback(async ({ announce = false, force = false } = {}) => {
    if (!canWrite || !assignment?.id) return;
    if (!controls.selectedTableKey) {
      if (announce) toast.error('เลือก CHARGE ก่อนกดคำนวณ');
      return;
    }
    if (!force && lastSavedRef.current === computationFingerprint) return;
    if (announce) setSavingComputation(true);
    try {
      const status = model.loadingTables ? 'COMPUTING' : calculationReady ? 'UPDATED' : 'ERROR';
      const { data } = await api.patch(`/firing-plan-engagement-pairs/${assignment.id}`, {
        computationControls: controlsSnapshot,
        computationSnapshot,
        sourceSignature: 'CURRENT',
        computationStatus: status,
      });
      lastSavedRef.current = computationFingerprint;
      onPlanChange(data);
      if (announce) {
        if (calculationReady) toast.success('คำนวณข้อมูลยิงแล้ว');
        else toast.error('คำนวณไม่สำเร็จ กรุณาตรวจ CHARGE และข้อมูลเป้าหมาย');
      }
    } catch (error) {
      toast.error(apiError(error, 'บันทึก Planning Computation ไม่สำเร็จ'));
    } finally {
      if (announce) setSavingComputation(false);
    }
  }, [assignment?.id, calculationReady, canWrite, computationFingerprint, computationSnapshot, controls.selectedTableKey, controlsSnapshot, model.loadingTables, onPlanChange]);

  useEffect(() => {
    if (!canWrite || !assignment?.id || !controls.selectedTableKey) return undefined;
    if (lastSavedRef.current === computationFingerprint) return undefined;
    const timer = window.setTimeout(() => persistComputation(), 350);
    return () => window.clearTimeout(timer);
  }, [assignment?.currentSourceSignature, assignment?.id, canWrite, computationFingerprint, controls.selectedTableKey, persistComputation]);

  if (!engagement) return <div className="fp-rail-empty"><Calculator size={30} /><span>เลือกเป้าหมายบนสเกลเพื่อดูการคำนวณ</span></div>;
  const correctionValue = controls.selectedRegistrationCorrectionId || '';
  const controlPickers = {
    charge: {
      title: 'ส่วนบรรจุ',
      value: controls.selectedTableKey || '',
      options: [
        { value: '', label: '— เลือกส่วนบรรจุ —' },
        ...controls.tableChoices.map((item) => ({
          value: item.key,
          label: formatChargeThaiLabel(item.charge, item.label || `${item.weaponType} / ${item.charge}`),
        })),
      ],
      onSelect: controls.setSelectedTableKey,
    },
    curve: {
      title: 'มุมยิง',
      value: controls.selectedCurve || '0',
      options: (controls.curvesAvailable || ['0']).map((curve) => ({
        value: curve,
        label: String(curve) === '1' ? 'มุมยิงใหญ่' : 'มุมยิงเล็ก',
      })),
      onSelect: controls.setSelectedCurve,
    },
    shell: {
      title: 'กระสุน',
      value: controls.selectedShell || '',
      options: controls.projectiles.map((item) => ({ value: item, label: formatProjectileLabel(item) })),
      onSelect: controls.setSelectedShell,
    },
    fuze: {
      title: 'ชนวน',
      value: controls.selectedFuze || '',
      options: controls.fuzeTypes.map((item) => ({ value: item, label: formatFuzeLabel(item) })),
      onSelect: controls.setSelectedFuze,
    },
    correction: {
      title: 'ใช้งานตัวแก้',
      value: correctionValue,
      options: [
        { value: '', label: 'ไม่ใช้ตัวแก้' },
        ...(controls.correctionOptions?.registration || []).map((item) => ({ value: item.id, label: item.name || item.label || item.id })),
        ...(controls.matchingMetToTargetRecord ? [{ value: CORRECTION_MODE_MET_TO_TARGET, label: 'ตัวแก้อุตุนิยมสู่เป้าหมาย' }] : []),
        ...(controls.matchingMetVeRecord ? [{ value: CORRECTION_MODE_MET_VE, label: 'อุตุนิยม + VE' }] : []),
      ],
      onSelect: controls.setSelectedRegistrationCorrectionId,
    },
  };
  const activePicker = controlPicker && controlPicker !== 'charge' ? controlPickers[controlPicker] || null : null;
  const selectedLabel = (key) => {
    const picker = controlPickers[key];
    return picker.options.find((option) => String(option.value) === String(picker.value))?.label || '—';
  };
  const computationStatus = model.loadingTables ? 'COMPUTING' : assignment?.computationStatus || 'REQUIRED';
  const statusMeta = statusPresentation(computationStatus);
  const StatusIcon = statusMeta.Icon;
  const projectedEngagement = projectFiringPlanEngagements(
    plan.engagements,
    FIRING_PLAN_RATE,
    plan.durationMinutes,
    0,
  ).find((row) => row.id === engagement.id) || engagement;
  const effectiveEndTick = projectedEngagement.effectiveEndTick
    ?? (Number(engagement.startTick) + Number(engagement.requestedDurationMinutes) * FIRING_PLAN_RATE);
  const firingWindow = `${firingPlanTickDisplayTime(plan.startsAt, engagement.startTick, FIRING_PLAN_RATE) || '—'} – ${firingPlanTickDisplayTime(plan.startsAt, effectiveEndTick, FIRING_PLAN_RATE) || '—'}`;
  const activeSpecialBatch = assignment?.activeSpecialBatch || null;
  const specialBatchStale = Boolean(
    activeSpecialBatch?.sourceSignature
    && assignment?.currentSourceSignature
    && activeSpecialBatch.sourceSignature !== assignment.currentSourceSignature,
  );
  const specialGunResults = [...(activeSpecialBatch?.gunResults || [])]
    .sort((a, b) => Number(a.gunNumber) - Number(b.gunNumber));
  const timeOfFlight = firingPlanTimeOfFlightFromValues(values);
  return (
    <div className="fp-computation">
      <div className="fp-computation-body">
        <div className="fp-compute-heading">
          <div><strong>{target.number || 'TGT'}</strong><span>{target.label}</span></div>
          <div className="fp-compute-heading-actions">
            <span className={`fp-status ${statusClass(computationStatus)}`} role="status" aria-live="polite">
              <StatusIcon size={15} aria-hidden="true" />
              {statusMeta.label}
            </span>
            {canWrite && (
              <button
                type="button"
                className="fp-icon-danger"
                onClick={() => onRemoveEngagement(engagement)}
                aria-label={`ลบเป้าหมาย ${target.number || ''}`.trim()}
                disabled={actionBusy}
              >
                <Trash2 size={16} />
              </button>
            )}
          </div>
        </div>
        <div className="fp-compute-pair-tabs" role="tablist" aria-label="เลือกคู่หน่วยยิงและที่ตั้งยิงสำหรับคำนวณ">
          {(engagement.pairAssignments || []).map((row) => {
            const ready = firingPlanEngagementEvidenceReady(row);
            const PairIcon = ready ? CheckCircle2 : CircleAlert;
            return (
              <button
                type="button"
                role="tab"
                aria-selected={row.id === assignment?.id}
                className={`${row.id === assignment?.id ? 'is-active' : ''} ${ready ? 'is-ready' : 'is-required'}`.trim()}
                key={row.id}
                onClick={() => setSelectedAssignmentId(row.id)}
              >
                <PairIcon size={14} aria-hidden="true" />
                <span>{formatFiringUnitName(row.pair?.firingUnit, 'หน่วยยิง')}</span>
                <small>{row.pair?.firingPoint?.name || '—'}</small>
              </button>
            );
          })}
        </div>
        {canWrite && (
          <fieldset className="fp-target-pair-selector">
            <legend>คู่ยิงที่เข้าร่วมเป้าหมาย</legend>
            {(plan.pairs || []).map((planPair) => {
              const selectedIds = (engagement.pairAssignments || []).map((row) => String(row.pair?.id || row.firingPlanPairId));
              const checked = selectedIds.includes(String(planPair.id));
              return (
                <label key={planPair.id}>
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={actionBusy || (checked && selectedIds.length === 1)}
                    onChange={() => onUpdatePairs(engagement.id, checked
                      ? selectedIds.filter((id) => id !== String(planPair.id))
                      : [...selectedIds, String(planPair.id)])}
                  />
                  <span>{formatFiringUnitName(planPair.firingUnit, 'หน่วยยิง')} · {planPair.firingPoint?.name || '—'}</span>
                </label>
              );
            })}
          </fieldset>
        )}
        {assignment?.stale && <p className="fp-warning"><AlertTriangle size={14} /> แหล่งข้อมูลของคู่นี้เปลี่ยน · ระบบกำลังคำนวณจากข้อมูลปัจจุบัน</p>}

        <div className="fp-compute-row fp-compute-time-row">
          <label>เวลาเริ่ม – เวลาสิ้นสุด
            <span className="fp-readonly-value" aria-label={`เวลาเริ่มถึงเวลาสิ้นสุด ${firingWindow}`}>{firingWindow}</span>
          </label>
          <label>ระยะเวลา (นาที)
            <input
              type="number"
              min="1"
              max="60"
              value={engagement.requestedDurationMinutes}
              onChange={(event) => onPatchEngagement(engagement.id, { requestedDurationMinutes: Number(event.target.value) })}
              disabled={!canWrite || actionBusy}
            />
          </label>
          {engagement.wasClamped && <span className="fp-clamped-note">ช่วงจริงถูกจำกัดชั่วคราว · ค่าที่ขอถูกเก็บไว้</span>}
        </div>

        <div className="fp-compute-row">
          <label>ส่วนบรรจุ
            <button type="button" className="fp-value-trigger" onClick={() => setControlPicker('charge')} disabled={!canWrite} aria-haspopup="dialog">
              <span>{selectedLabel('charge')}</span>
            </button>
          </label>
          <label>มุมยิง
            <button type="button" className="fp-value-trigger" onClick={() => setControlPicker('curve')} disabled={!canWrite || !controls.selectedTableKey} aria-haspopup="dialog">
              <span>{selectedLabel('curve')}</span>
            </button>
          </label>
        </div>

        <div className="fp-compute-row">
          <label>กระสุน
            <button type="button" className="fp-value-trigger" onClick={() => setControlPicker('shell')} disabled={!canWrite} aria-haspopup="dialog">
              <span>{selectedLabel('shell')}</span>
            </button>
          </label>
          <label>ชนวน
            <button type="button" className="fp-value-trigger" onClick={() => setControlPicker('fuze')} disabled={!canWrite} aria-haspopup="dialog">
              <span>{selectedLabel('fuze')}</span>
            </button>
          </label>
        </div>

        <div className="fp-compute-row fp-compute-row-full">
          <label>ใช้งานตัวแก้
            <button type="button" className="fp-value-trigger" onClick={() => setControlPicker('correction')} disabled={!canWrite || !controls.selectedTableKey} aria-haspopup="dialog">
              <span>{selectedLabel('correction')}</span>
            </button>
          </label>
        </div>

        <div className="fp-compute-row fp-compute-row-full">
          <label>ใช้ตัวแก้พิเศษ
            <button
              type="button"
              className={`fp-special-trigger ${activeSpecialBatch ? 'is-active' : ''} ${specialBatchStale ? 'is-stale' : ''}`.trim()}
              onClick={() => setSpecialOpen(true)}
              disabled={!controls.selectedTableKey}
            >
              <Crosshair size={16} />
              <span>{specialBatchStale ? 'ต้องคำนวณใหม่' : activeSpecialBatch ? 'กำลังใช้งาน · แก้ไข' : 'เปิดตัวแก้พิเศษ'}</span>
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          </label>
        </div>

        {activeSpecialBatch ? (
          <>
            <div className={`fp-special-gun-summary ${specialBatchStale ? 'is-stale' : ''}`} aria-label="ผลตัวแก้พิเศษรายปืน">
              {specialGunResults.map((row) => (
                <div key={row.gunNumber}>
                  <strong>#{row.gunNumber}</strong>
                  <span>ท. <b>{row.finalData?.deflection ?? '—'}</b></span>
                  <span>ย./QE <b>{row.finalData?.qe ?? '—'}</b></span>
                </div>
              ))}
            </div>
            <div className="fp-fire-data fp-fire-data-tof-only" aria-label="เวลาแล่นสำหรับแผน">
              <div><span>เวลาแล่น (วินาที)</span><strong>{formatCompactNumber(timeOfFlight)}</strong></div>
            </div>
          </>
        ) : (
          <div className="fp-fire-data" aria-label="ข้อมูลยิงสำหรับแผน">
            <div><span>ระยะเรขา</span><strong>{values.expressedChartRange ?? '—'}</strong></div>
            <div><span>ระยะเปิดตาราง</span><strong>{values.expressedAdjustedRange ?? '—'}</strong></div>
            <div><span>มุมทิศเรขา</span><strong>{values.chartDeflection ?? '—'}</strong></div>
            <div><span>ท.ที่ใช้ยิง</span><strong>{values.deflectionToFire ?? '—'}</strong></div>
            <div><span>มุมยิง</span><strong>{values.qe ?? '—'}</strong></div>
            <div><span>เวลาชนวน</span><strong>{values.adjustedFuzeSetting ?? '—'}</strong></div>
            <div className="fp-fire-data-tof"><span>เวลาแล่น (วินาที)</span><strong>{formatCompactNumber(timeOfFlight)}</strong></div>
          </div>
        )}
      </div>
      <div className="fp-compute-footer">
        <button
          type="button"
          className="fp-compute-action"
          onClick={() => persistComputation({ announce: true, force: true })}
          disabled={!canWrite || model.loadingTables || savingComputation}
        >
          <Calculator size={18} />
          {model.loadingTables || savingComputation
            ? 'กำลังคำนวณ…'
            : controls.selectedTableKey
              ? 'คำนวณข้อมูลยิง'
              : 'เลือกส่วนบรรจุเพื่อคำนวณ'}
        </button>
      </div>
      <FiringPlanValuePicker
        open={Boolean(activePicker)}
        title={activePicker?.title || ''}
        options={activePicker?.options || []}
        value={activePicker?.value || ''}
        onSelect={(value) => activePicker?.onSelect(value)}
        onClose={() => setControlPicker('')}
      />
      <FiringPlanChargePicker
        open={controlPicker === 'charge'}
        options={controls.tableChoices}
        value={controls.selectedTableKey || ''}
        chartRange={values.expressedChartRange}
        onSelect={controls.setSelectedTableKey}
        onClose={() => setControlPicker('')}
      />
      <PlanningSpecialWorkspace
        open={specialOpen}
        onClose={() => setSpecialOpen(false)}
        plan={plan}
        engagement={assignment ? {
          ...engagement,
          ...assignment,
          id: engagement.id,
          engagementId: engagement.id,
          engagementPairId: assignment.id,
          pair,
          activeSpecialBatch,
        } : engagement}
        computationModel={model}
        metRecords={metRecords}
        canWrite={canWrite}
        onPlanChange={onPlanChange}
      />
    </div>
  );
}

function Timeline({ plan, canWrite, selectedEngagementId, onSelect, onAddAtTick, onMove, runtimeExecution = null, runtimeNowMs = null }) {
  const rate = FIRING_PLAN_RATE;
  const hHourAt = planHHourAt(plan);
  const totalTicks = Number(plan.durationMinutes) * rate;
  const engagements = projectFiringPlanEngagements(plan.engagements, rate, plan.durationMinutes, plan.firingUnit?.gunCount);
  const planStartMs = new Date(plan.startsAt).getTime();
  const planEndMs = new Date(plan.endsAt).getTime();
  const runtimeDisplayStartMs = new Date(runtimeExecution?.displayStartsAt || planStartMs - 60_000).getTime();
  const runtimeEndMs = new Date(runtimeExecution?.executionEndsAt || planEndMs).getTime();
  const preRollTicks = Math.max(rate, Math.ceil(Math.max(60_000, planStartMs - runtimeDisplayStartMs) / (60_000 / rate)));
  const postRollTicks = Math.max(0, Math.ceil(Math.max(0, runtimeEndMs - planEndMs) / (60_000 / rate)));
  const displayTicks = totalTicks + preRollTicks + postRollTicks;
  const width = Math.max(760, displayTicks * 96 + 72);
  const majorSlotWidth = displayTicks > 0 ? width * rate / displayTicks : rate * 96;
  const maxShotCount = Math.max(0, ...engagements.map((row) => row.shotCount));
  const maxPairCount = Math.max(1, ...engagements.map((row) => row.pairAssignments?.length || 1));
  const pairScheduleHeight = 150 + 32 + maxShotCount * 30;
  const timelineHeight = Math.max(424, 168 + maxPairCount * pairScheduleHeight);
  const dragIdRef = useRef('');
  const scrollRef = useRef(null);
  const [autoFollow, setAutoFollow] = useState(true);
  const positionForTick = (tick) => `${(Number(tick) + preRollTicks) / displayTicks * 100}%`;
  const domainStartMs = planStartMs - preRollTicks * (60_000 / rate);
  const domainEndMs = planEndMs + postRollTicks * (60_000 / rate);
  const runtimePosition = runtimeNowMs == null
    ? null
    : (Number(runtimeNowMs) - domainStartMs) / Math.max(1, domainEndMs - domainStartMs);
  const runtimeShots = (runtimeExecution?.scheduleSnapshot?.targets || []).flatMap((target) => (
    target.pairs?.length ? target.pairs.flatMap((pair) => pair.shots || []) : target.shots || []
  ));

  useEffect(() => {
    if (!autoFollow || runtimePosition == null || runtimePosition < 0 || runtimePosition > 1) return undefined;
    const frame = window.requestAnimationFrame(() => {
      const node = scrollRef.current;
      if (!node) return;
      const desired = runtimePosition * width - node.clientWidth * 0.6;
      const max = Math.max(0, node.scrollWidth - node.clientWidth);
      node.scrollLeft = Math.max(0, Math.min(max, desired));
    });
    return () => window.cancelAnimationFrame(frame);
  }, [autoFollow, runtimePosition, width]);

  return (
    <section className="fp-timeline-section" aria-label="ตารางก้างปลาแผนการยิง">
      <div
        ref={scrollRef}
        className="fp-timeline-scroll"
        tabIndex={0}
        aria-label="สเกลเวลา ใช้ล้อเมาส์หรือแถบเลื่อนด้านล่างเพื่อดูทั้งหมด กด Escape เพื่อยกเลิกเป้าหมายที่เลือก"
        onKeyDown={(event) => {
          if (event.key !== 'Escape' || !selectedEngagementId) return;
          event.preventDefault();
          onSelect('');
        }}
        onWheel={(event) => {
          if (runtimeExecution) setAutoFollow(false);
          const scrollNode = event.currentTarget;
          const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
          const maxScrollLeft = Math.max(0, scrollNode.scrollWidth - scrollNode.clientWidth);
          const nextScrollLeft = Math.max(0, Math.min(maxScrollLeft, scrollNode.scrollLeft + delta));
          if (nextScrollLeft === scrollNode.scrollLeft) return;
          event.preventDefault();
          scrollNode.scrollLeft = nextScrollLeft;
        }}
        onPointerDown={() => { if (runtimeExecution) setAutoFollow(false); }}
      >
        <div
          className="fp-timeline"
          style={{ width, height: timelineHeight, '--fp-major-slot-width': `${majorSlotWidth}px` }}
          onClick={(event) => {
            if (event.target.closest('.fp-engagement, .fp-round-total, .fp-shot-table-title, .fp-engagement-shot-table, .fp-tick-add')) return;
            onSelect('');
          }}
        >
          <div className="fp-timeline-axis" aria-hidden="true" />
          {Array.from({ length: displayTicks + 1 }, (_, index) => index - preRollTicks).map((tick) => {
            const position = positionForTick(tick);
            const availability = tick < 0 || tick > totalTicks
              ? { allowed: false, reason: 'ช่วงแสดงผลก่อนหรือหลังแผน' }
              : firingPlanTickAvailability(plan.engagements, tick, rate, plan.durationMinutes);
            const major = tick % rate === 0;
            const relativeLabel = major
              ? firingPlanTickRelativeLabel(plan.startsAt, hHourAt, tick, rate)
              : '';
            const tickClock = firingPlanTickClock(plan.startsAt, tick, rate);
            return (
              <div
                className={`fp-tick ${major ? 'is-major' : 'is-minor'} ${relativeLabel === 'น' ? 'is-h-hour' : ''}`.trim()}
                key={tick}
                style={{ left: position }}
                onDragOver={(event) => { if (canWrite) event.preventDefault(); }}
                onDrop={(event) => {
                  event.preventDefault();
                  const id = event.dataTransfer.getData('text/firing-plan-engagement') || dragIdRef.current;
                  if (id) onMove(id, tick);
                }}
              >
                <span className="fp-tick-line" />
                <button
                  type="button"
                  className="fp-tick-add"
                  disabled={!canWrite || !availability.allowed}
                  title={availability.allowed ? `เพิ่มเป้าหมาย ${relativeLabel || tickClock} · ${tickClock}` : availability.reason}
                  aria-label={availability.allowed ? `เพิ่มเป้าหมายที่ ${relativeLabel || `ขีด ${tick}`}` : availability.reason}
                  onClick={() => onAddAtTick(tick)}
                />
                {major && <span className="fp-tick-label" title={`${relativeLabel} · ${tickClock}`}>{relativeLabel}</span>}
              </div>
            );
          })}
          {engagements.map((row) => {
            const left = (row.startTick + preRollTicks) / displayTicks * 100;
            const right = (row.effectiveEndTick + preRollTicks) / displayTicks * 100;
            const span = Math.max(0.8, right - left);
            const evidenceReady = firingPlanEngagementEvidenceReady(row);
            const EvidenceIcon = evidenceReady ? CheckCircle2 : CircleAlert;
            const engagementCenter = ((left + right) / 2 / 100) * width;
            const engagementButtonCenter = ((left + span / 2) / 100) * width;
            const targetLabelCenter = Math.min(
              Math.max(majorSlotWidth / 2, engagementButtonCenter),
              Math.max(majorSlotWidth / 2, width - majorSlotWidth / 2),
            );
            const targetLabelShift = targetLabelCenter - engagementButtonCenter;
            const shotTableLeft = Math.min(
              Math.max(0, engagementCenter - FIRING_PLAN_SHOT_TABLE_WIDTH / 2),
              Math.max(0, width - FIRING_PLAN_SHOT_TABLE_WIDTH),
            );
            const shotTableStyle = { left: `${shotTableLeft}px` };
            const impactRows = firingPlanShotSchedule(
              plan.startsAt,
              row.startTick,
              row.shotCount,
              rate,
              0,
            );
            const assignments = row.pairAssignments?.length ? row.pairAssignments : [{
              id: `${row.id}:legacy`,
              ...row,
              pair: plan.pairs?.[0] || { firingUnit: plan.firingUnit, firingPoint: plan.firingPoint },
            }];
            return (
              <div className="fp-engagement-lane" key={row.id}>
                <button
                  type="button"
                  draggable={canWrite}
                  className={`fp-engagement ${evidenceReady ? 'is-evidence-ready' : 'is-evidence-required'} ${selectedEngagementId === row.id ? 'is-selected' : ''} ${row.wasClamped ? 'is-clamped' : ''}`}
                  style={{ left: `${left}%`, width: `${span}%`, '--fp-target-label-shift': `${targetLabelShift}px` }}
                  onClick={() => onSelect(row.id)}
                  onDragStart={(event) => {
                    dragIdRef.current = row.id;
                    event.dataTransfer.setData('text/firing-plan-engagement', row.id);
                  }}
                  onDragEnd={() => { dragIdRef.current = ''; }}
                  title={`${row.target?.number || 'TGT'} · ${row.shotCount} นัด · ${evidenceReady ? 'หลักฐานพร้อม' : 'หลักฐานยังไม่พร้อม'}`}
                  aria-label={`${row.target?.number || 'TGT'} จำนวน ${row.shotCount} นัด ${evidenceReady ? 'หลักฐานพร้อม' : 'หลักฐานยังไม่พร้อม'}`}
                  aria-pressed={selectedEngagementId === row.id}
                >
                  <strong>
                    <span>{row.target?.number || 'TGT'}</span>
                    <EvidenceIcon size={18} aria-hidden="true" />
                  </strong>
                  <span className="fp-engagement-end-line" aria-hidden="true" />
                </button>
                {impactRows.map((shot) => (
                  <span className="fp-shot-x" style={{ left: positionForTick(shot.shotTick) }} aria-hidden="true" key={shot.shotTick}>×</span>
                ))}
                {assignments.map((assignment, assignmentIndex) => {
                  const assignmentPair = assignment.pair || {};
                  const gunCount = Number(assignmentPair?.firingUnit?.gunCount || 0);
                  const totalRounds = row.shotCount * gunCount;
                  const timeOfFlight = firingPlanEngagementTimeOfFlight(assignment);
                  const shotRows = firingPlanShotSchedule(plan.startsAt, row.startTick, row.shotCount, rate, timeOfFlight);
                  return (
                    <div
                      className="fp-pair-schedule"
                      style={{ ...shotTableStyle, top: `${168 + assignmentIndex * pairScheduleHeight}px` }}
                      key={assignment.id}
                    >
                      <div className="fp-pair-schedule-heading">
                        <strong>{formatFiringUnitName(assignmentPair.firingUnit, 'หน่วยยิง')}</strong>
                        <span>{assignmentPair.firingPoint?.name || '—'} · เวลาแล่น {timeOfFlight ?? '—'} วินาที</span>
                      </div>
                      <span
                        className="fp-round-total"
                        title={`${row.shotCount} นัด × ${gunCount} กระบอก = ${totalRounds} นัด`}
                        aria-label={`กระสุนรวม ${totalRounds} นัด จาก ${row.shotCount} นัด คูณ ${gunCount} กระบอก`}
                      >{totalRounds}</span>
                      <div className="fp-shot-table-title" aria-hidden="true">ตารางเวลาสั่งยิง</div>
                      <div className="fp-engagement-shot-table" role="table" aria-label={`ตารางเวลายิง ${row.target?.number || 'TGT'} ${formatFiringUnitName(assignmentPair.firingUnit, '')}`}>
                        <div className="fp-shot-table-row fp-shot-table-head" role="row">
                          <span role="columnheader">นัดที่</span>
                          <span role="columnheader">เวลากระสุนตก</span>
                          <span role="columnheader">เวลาสั่งยิง</span>
                        </div>
                        {shotRows.map((shot) => (
                          <div className="fp-shot-table-row" role="row" key={`table-${assignment.id}-${shot.shotTick}`}>
                            <strong role="cell">{shot.shotNumber}</strong>
                            <span role="cell">{shot.impactTime || '—'}</span>
                            <span role="cell" className={!shot.fireTime ? 'is-missing' : ''}>{shot.fireTime || '—'}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })}
          {runtimeShots.map((shot) => {
            const fireAtMs = new Date(shot.fireAt).getTime();
            const position = (fireAtMs - domainStartMs) / Math.max(1, domainEndMs - domainStartMs);
            if (position < 0 || position > 1) return null;
            return <span key={`runtime-${shot.id}`} className="fp-runtime-fire-marker" style={{ left: `${position * 100}%` }} title={`เวลาสั่งยิง ${new Date(fireAtMs).toLocaleTimeString('th-TH', { hour12: false })}`} aria-hidden="true" />;
          })}
          {runtimePosition != null && runtimePosition >= 0 && runtimePosition <= 1 && (
            <div className="fp-current-time-line" style={{ left: `${runtimePosition * 100}%` }} aria-hidden="true">
              <span>{new Date(runtimeNowMs).toLocaleTimeString('th-TH', { hour12: false })}</span>
            </div>
          )}
        </div>
      </div>
      {runtimeExecution && !autoFollow && (
        <button type="button" className="fp-follow-runtime" onClick={() => setAutoFollow(true)}>
          <Crosshair size={16} aria-hidden="true" /> ตามเวลาปัจจุบัน
        </button>
      )}
    </section>
  );
}

function FiringPlanEditor({ open, initialPlan, scenario, missions, metRecords, activeUnit, activeFiringPoint, user, onClose, onChanged }) {
  const canWrite = WRITE_ROLES.has(user?.role);
  const [plan, setPlan] = useState(initialPlan || null);
  const [draft, setDraft] = useState(() => planDraft(initialPlan));
  const [creating, setCreating] = useState(false);
  const [createdHere, setCreatedHere] = useState(false);
  const [railTab, setRailTab] = useState('details');
  const [railOpen, setRailOpen] = useState(true);
  const [pendingTick, setPendingTick] = useState(null);
  const [targetDuration, setTargetDuration] = useState('1');
  const [targetPairIds, setTargetPairIds] = useState([]);
  const [draftPairs, setDraftPairs] = useState(() => (initialPlan?.pairs || []).map((pair) => ({
    firingUnitId: pair.firingUnitId,
    firingPointId: pair.firingPointId,
  })));
  const [pairUnitId, setPairUnitId] = useState('');
  const [pairPointId, setPairPointId] = useState('');
  const [pendingPairRemoval, setPendingPairRemoval] = useState(null);
  const [selectedEngagementId, setSelectedEngagementId] = useState(initialPlan?.engagements?.[0]?.id || '');
  const [savingAction, setSavingAction] = useState(false);
  const [pendingRemoval, setPendingRemoval] = useState(null);
  const [removing, setRemoving] = useState(false);
  const [remoteWarning, setRemoteWarning] = useState(false);
  const [executionRows, setExecutionRows] = useState([]);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [runtimeNowMs, setRuntimeNowMs] = useState(Date.now());
  const [activationOpen, setActivationOpen] = useState(false);
  const [activating, setActivating] = useState(false);
  const [pendingCancelExecution, setPendingCancelExecution] = useState(null);
  const [cancellingExecution, setCancellingExecution] = useState(false);
  const [simulationExecution, setSimulationExecution] = useState(null);
  const [simulationMode, setSimulationMode] = useState('idle');
  const [simulationSpeed, setSimulationSpeed] = useState(1);
  const [simulationTimeMs, setSimulationTimeMs] = useState(0);
  const drawerRef = useRef(null);
  const drawerTriggerRef = useRef(null);
  const metadataReadyRef = useRef(false);
  const metadataFingerprintRef = useRef('');
  const lastWindowFieldRef = useRef('time');
  const simulationAnchorRef = useRef({ realMs: 0, simulationMs: 0 });
  const simulationSoundedRef = useRef(new Set());
  const { socket, connectionState } = useScenario();
  const targets = useMemo(() => targetRecords(scenario, missions), [missions, scenario]);
  const allUnits = scenario?.firingUnits || [];
  const allPoints = scenario?.firingPoints || [];
  const visiblePairs = plan?.pairs || draftPairs.map((pair, index) => ({
    id: `draft:${index}`,
    ...pair,
    firingUnit: allUnits.find((unit) => String(unit.id) === String(pair.firingUnitId)) || null,
    firingPoint: allPoints.find((point) => String(point.id) === String(pair.firingPointId)) || null,
  }));
  const selectedUnitIds = new Set(visiblePairs.map((pair) => String(pair.firingUnitId)));
  const selectedPointIds = new Set(visiblePairs.map((pair) => String(pair.firingPointId)));
  const availablePairUnits = allUnits.filter((unit) => !selectedUnitIds.has(String(unit.id)));
  const availablePairPoints = allPoints.filter((point) => !selectedPointIds.has(String(point.id)));
  const selectedEngagement = plan?.engagements?.find((row) => row.id === selectedEngagementId) || null;
  const pickingTarget = pendingTick != null;
  const draftTiming = useMemo(() => firingPlanDraftTiming(draft), [draft]);
  const executionReadiness = useMemo(() => firingPlanExecutionReadiness(plan), [plan]);
  const activeExecution = executionRows.find((execution) => (
    String(execution.firingPlanId) === String(plan?.id || '')
    && !execution.cancelledAt
    && new Date(execution.executionEndsAt).getTime() > runtimeNowMs
  )) || null;
  const editorCanWrite = canWrite && !activeExecution;
  const runtimeExecution = simulationExecution || activeExecution;
  const effectiveRuntimeNowMs = simulationExecution ? simulationTimeMs : runtimeNowMs;
  const simulationAlertStates = simulationExecution
    ? firingPlanExecutionStates(simulationExecution, simulationTimeMs)
    : [];

  const loadExecutions = useCallback(async ({ silent = false } = {}) => {
    if (!scenario?.id || !open) return;
    try {
      const { data } = await api.get(`/scenarios/${scenario.id}/firing-plan-executions`, { skipSilentRefresh: true });
      setServerOffsetMs(new Date(data.serverNow).getTime() - Date.now());
      setExecutionRows(Array.isArray(data.executions) ? data.executions : []);
    } catch (error) {
      if (!silent) toast.error(apiError(error, 'โหลดสถานะเปิดใช้งานไม่สำเร็จ'));
    }
  }, [open, scenario?.id]);

  const closeRail = (deselect = false) => {
    setRailOpen(false);
    setPendingTick(null);
    setTargetPairIds([]);
    setDraftPairs((initialPlan?.pairs || []).map((pair) => ({
      firingUnitId: pair.firingUnitId,
      firingPointId: pair.firingPointId,
    })));
    setPairUnitId('');
    setPairPointId('');
    setPendingPairRemoval(null);
    if (deselect) setSelectedEngagementId('');
    drawerTriggerRef.current?.focus({ preventScroll: true });
  };

  useEffect(() => {
    setPlan(initialPlan || null);
    setDraft(planDraft(initialPlan));
    setCreatedHere(false);
    setPendingTick(null);
    setTargetPairIds([]);
    setDraftPairs((initialPlan?.pairs || []).map((pair) => ({
      firingUnitId: pair.firingUnitId,
      firingPointId: pair.firingPointId,
    })));
    setPairUnitId('');
    setPairPointId('');
    setPendingPairRemoval(null);
    setPendingRemoval(null);
    setSelectedEngagementId(initialPlan?.engagements?.[0]?.id || '');
    setRailTab('details');
    setRailOpen(true);
    setActivationOpen(false);
    setPendingCancelExecution(null);
    setSimulationExecution(null);
    setSimulationMode('idle');
    setSimulationTimeMs(0);
    simulationSoundedRef.current = new Set();
    metadataReadyRef.current = false;
    metadataFingerprintRef.current = '';
    lastWindowFieldRef.current = 'time';
  }, [initialPlan, open]);

  useEffect(() => { if (open) loadExecutions(); }, [loadExecutions, open]);

  useEffect(() => {
    if (!open) return undefined;
    const interval = window.setInterval(() => setRuntimeNowMs(Date.now() + serverOffsetMs), 250);
    return () => window.clearInterval(interval);
  }, [open, serverOffsetMs]);

  useEffect(() => {
    if (!open || !railOpen) return undefined;
    const frame = window.requestAnimationFrame(() => {
      if (document.activeElement?.closest?.('.fp-editor-main')) {
        drawerRef.current?.querySelector('[role="tab"][aria-selected="true"]')?.focus({ preventScroll: true });
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open, railOpen, railTab]);

  useEffect(() => {
    if (!socket || !open || !plan?.id) return undefined;
    const onRemote = (event) => {
      if (event?.entityType !== 'firing-plan' || String(event?.entityId || '') !== String(plan.id)) return;
      if (String(event?.by?.id || '') === String(user?.id || '')) return;
      setRemoteWarning(true);
    };
    socket.on('entity:changed', onRemote);
    return () => socket.off('entity:changed', onRemote);
  }, [open, plan?.id, socket, user?.id]);

  useEffect(() => {
    if (!socket || !open || !scenario?.id) return undefined;
    const onExecution = (payload) => {
      const execution = payload?.execution;
      if (!execution || String(execution.scenarioId || '') !== String(scenario.id)) return;
      if (payload?.serverNow) setServerOffsetMs(new Date(payload.serverNow).getTime() - Date.now());
      setExecutionRows((current) => {
        if (execution.cancelledAt || execution.status === 'CANCELLED') {
          return current.filter((row) => row.id !== execution.id);
        }
        return current.some((row) => row.id === execution.id)
          ? current.map((row) => row.id === execution.id ? execution : row)
          : [...current, execution];
      });
    };
    const onAcknowledged = ({ executionId }) => setExecutionRows((current) => current.filter((row) => row.id !== executionId));
    const onConnect = () => loadExecutions({ silent: true });
    socket.on('firing-plan-execution:upsert', onExecution);
    socket.on('firing-plan-execution:cancelled', onExecution);
    socket.on('firing-plan-execution:acknowledged', onAcknowledged);
    socket.on('connect', onConnect);
    return () => {
      socket.off('firing-plan-execution:upsert', onExecution);
      socket.off('firing-plan-execution:cancelled', onExecution);
      socket.off('firing-plan-execution:acknowledged', onAcknowledged);
      socket.off('connect', onConnect);
    };
  }, [loadExecutions, open, scenario?.id, socket]);

  useEffect(() => {
    if (simulationMode !== 'playing' || !simulationExecution) return undefined;
    const advance = () => {
      const realMs = performance.now();
      const next = simulationAnchorRef.current.simulationMs
        + (realMs - simulationAnchorRef.current.realMs) * simulationSpeed;
      const endMs = new Date(simulationExecution.executionEndsAt).getTime();
      if (next >= endMs) {
        setSimulationTimeMs(endMs);
        setSimulationMode('paused');
        return;
      }
      setSimulationTimeMs(next);
    };
    advance();
    const interval = window.setInterval(advance, 100);
    return () => window.clearInterval(interval);
  }, [simulationExecution, simulationMode, simulationSpeed]);

  useEffect(() => {
    if (simulationMode === 'idle') return;
    simulationAlertStates.forEach((state) => {
      if (!state?.shot) return;
      const countdownKey = `${simulationExecution.id}:${state.shot.id}:t15`;
      const fireKey = `${simulationExecution.id}:${state.shot.id}:fire`;
      if (state.phase === 'COUNTDOWN' && state.secondsToFire === 15 && !simulationSoundedRef.current.has(countdownKey)) {
        simulationSoundedRef.current.add(countdownKey);
        playAlertSoundOnce({ source: 'FIRING_PLAN_SIMULATION', eventType: 'COUNTDOWN', eventId: countdownKey }).catch(() => {});
      }
      if (state.phase === 'FIRE' && !simulationSoundedRef.current.has(fireKey)) {
        simulationSoundedRef.current.add(fireKey);
        playAlertSoundOnce({ source: 'FIRING_PLAN_SIMULATION', eventType: 'FIRE', eventId: fireKey }).catch(() => {});
      }
    });
  }, [simulationAlertStates, simulationExecution, simulationMode]);

  useEffect(() => {
    if (!plan?.id || !editorCanWrite) return undefined;
    const { startsAt, hHourAt, hHourValid } = draftTiming;
    const durationMinutes = Number(draft.durationMinutes);
    const fingerprint = JSON.stringify([draft.name.trim(), startsAt, hHourAt, draft.durationMinutes]);
    if (!metadataReadyRef.current) {
      metadataReadyRef.current = true;
      metadataFingerprintRef.current = fingerprint;
      return undefined;
    }
    if (
      !draft.name.trim()
      || !startsAt
      || !hHourAt
      || !hHourValid
      || !Number.isInteger(durationMinutes)
      || durationMinutes < 1
      || durationMinutes > 60
      || metadataFingerprintRef.current === fingerprint
    ) return undefined;
    const timer = window.setTimeout(async () => {
      try {
        const { data } = await api.patch(`/firing-plans/${plan.id}`, {
          name: draft.name.trim(),
          startsAt,
          hHourAt,
          durationMinutes,
        });
        metadataFingerprintRef.current = fingerprint;
        setPlan(data);
        onChanged(data);
      } catch (error) {
        toast.error(apiError(error, 'บันทึกแผนไม่สำเร็จ'));
        setDraft(planDraft(plan));
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [draft, draftTiming, editorCanWrite, onChanged, plan?.id]);

  const updatePlanWindow = (field, value) => {
    const previousField = lastWindowFieldRef.current;
    if (value !== '') lastWindowFieldRef.current = field;
    setDraft((current) => {
      const next = { ...current, [field]: value };
      if (value === '') return next;
      const preferredAnchors = {
        time: ['durationMinutes', 'endTime'],
        endTime: ['time', 'durationMinutes'],
        durationMinutes: ['time', 'endTime'],
      };
      let anchor = previousField;
      if (anchor === field || next[anchor] === '') {
        anchor = preferredAnchors[field].find((candidate) => next[candidate] !== '') || '';
      }
      const pair = new Set([field, anchor]);
      if (pair.has('time') && pair.has('durationMinutes')) {
        next.endTime = firingPlanEndTime(next.time, next.durationMinutes);
      } else if (pair.has('time') && pair.has('endTime')) {
        next.durationMinutes = firingPlanDurationMinutes(next.time, next.endTime);
      } else if (pair.has('endTime') && pair.has('durationMinutes')) {
        next.time = firingPlanStartTime(next.endTime, next.durationMinutes);
      }
      return next;
    });
  };

  const addPlanPair = async () => {
    if (!pairUnitId || !pairPointId) return toast.error('เลือกหน่วยยิงและที่ตั้งยิงให้ครบ');
    if (!plan) {
      setDraftPairs((current) => [...current, { firingUnitId: pairUnitId, firingPointId: pairPointId }]);
      setPairUnitId('');
      setPairPointId('');
      return;
    }
    setSavingAction(true);
    try {
      const { data } = await api.post(`/firing-plans/${plan.id}/pairs`, {
        firingUnitId: pairUnitId,
        firingPointId: pairPointId,
      });
      setPlan(data);
      onChanged(data);
      setPairUnitId('');
      setPairPointId('');
    } catch (error) {
      toast.error(apiError(error, 'เพิ่มคู่หน่วยยิง–ที่ตั้งยิงไม่สำเร็จ'));
    } finally {
      setSavingAction(false);
    }
  };

  const updatePlanPairPoint = async (pair, firingPointId) => {
    if (!plan || !pair?.id || !firingPointId) return;
    setSavingAction(true);
    try {
      const { data } = await api.patch(`/firing-plan-pairs/${pair.id}`, { firingPointId });
      setPlan(data);
      onChanged(data);
    } catch (error) {
      toast.error(apiError(error, 'เปลี่ยนที่ตั้งยิงไม่สำเร็จ'));
    } finally {
      setSavingAction(false);
    }
  };

  const confirmRemovePlanPair = async () => {
    const pair = pendingPairRemoval;
    if (!pair || savingAction) return;
    if (!plan) {
      const index = Number(String(pair.id).split(':')[1]);
      setDraftPairs((current) => current.filter((_, rowIndex) => rowIndex !== index));
      setPendingPairRemoval(null);
      return;
    }
    setSavingAction(true);
    try {
      const { data } = await api.delete(`/firing-plan-pairs/${pair.id}`);
      setPlan(data);
      onChanged(data);
      setPendingPairRemoval(null);
    } catch (error) {
      toast.error(apiError(error, 'ลบคู่หน่วยยิง–ที่ตั้งยิงไม่สำเร็จ'));
    } finally {
      setSavingAction(false);
    }
  };

  const createPlan = async () => {
    if (!draftPairs.length) return toast.error('เพิ่มคู่หน่วยยิง–ที่ตั้งยิงอย่างน้อย 1 คู่');
    const { startsAt, hHourAt, hHourValid } = draftTiming;
    if (!draft.name.trim() || !startsAt || !hHourAt) return toast.error('กรอกชื่อ วันที่ เวลาเริ่ม และเวลา น. ให้ครบ');
    const durationMinutes = Number(draft.durationMinutes);
    if (!hHourValid) return toast.error('เวลา น. ต้องอยู่ระหว่างเวลาเริ่มและเวลาสิ้นสุด');
    if (!Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 60) return toast.error('ระยะเวลาต้องอยู่ระหว่าง 1–60 นาที');
    setCreating(true);
    try {
      const { data } = await api.post(`/scenarios/${scenario.id}/firing-plans`, {
        name: draft.name.trim(),
        pairs: draftPairs,
        startsAt,
        hHourAt,
        durationMinutes,
      });
      setPlan(data);
      setCreatedHere(true);
      metadataReadyRef.current = false;
      onChanged(data);
      toast.success('สร้างแผนการยิงแล้ว');
    } catch (error) {
      toast.error(apiError(error, 'สร้างแผนการยิงไม่สำเร็จ'));
    } finally {
      setCreating(false);
    }
  };

  const closeEditor = async () => {
    if (createdHere && plan?.id && !(plan.engagements || []).length) {
      try {
        await api.delete(`/firing-plans/${plan.id}`);
        onChanged(null, plan.id);
      } catch (error) {
        toast.error(apiError(error, 'ลบแผนว่างไม่สำเร็จ'));
        return;
      }
    }
    onClose();
  };

  const addTarget = async (target) => {
    if (pendingTick == null || !plan?.id) return;
    if (!targetPairIds.length) return toast.error('เลือกคู่ยิงที่เข้าร่วมเป้าหมายอย่างน้อย 1 คู่');
    setSavingAction(true);
    try {
      const { data } = await api.post(`/firing-plans/${plan.id}/engagements`, {
        missionId: target.missionId,
        positionId: target.positionId,
        startTick: pendingTick,
        requestedDurationMinutes: Number(targetDuration),
        pairIds: targetPairIds,
      });
      const added = data.engagements.find((row) => Number(row.startTick) === Number(pendingTick));
      setPlan(data);
      setSelectedEngagementId(added?.id || '');
      setPendingTick(null);
      setTargetPairIds([]);
      setRailTab('computation');
      setRailOpen(true);
      onChanged(data);
    } catch (error) {
      toast.error(apiError(error, 'เพิ่มเป้าหมายไม่สำเร็จ'));
    } finally {
      setSavingAction(false);
    }
  };

  const patchEngagement = async (id, payload) => {
    if (!editorCanWrite) return;
    setSavingAction(true);
    try {
      const { data } = await api.patch(`/firing-plan-engagements/${id}`, payload);
      setPlan(data);
      onChanged(data);
    } catch (error) {
      toast.error(apiError(error, 'แก้ไขเป้าหมายไม่สำเร็จ'));
    } finally {
      setSavingAction(false);
    }
  };

  const updateEngagementPairs = async (id, pairIds) => {
    if (!editorCanWrite || !pairIds.length) return;
    setSavingAction(true);
    try {
      const { data } = await api.put(`/firing-plan-engagements/${id}/pairs`, { pairIds });
      setPlan(data);
      onChanged(data);
    } catch (error) {
      toast.error(apiError(error, 'ปรับคู่ยิงของเป้าหมายไม่สำเร็จ'));
    } finally {
      setSavingAction(false);
    }
  };

  const removeEngagement = (engagement) => {
    if (!editorCanWrite || !engagement || removing) return;
    setPendingRemoval(engagement);
  };

  const confirmRemoveEngagement = async () => {
    if (!pendingRemoval || !plan?.id || removing) return;
    setRemoving(true);
    try {
      if ((plan.engagements || []).length === 1) {
        await api.delete(`/firing-plans/${plan.id}`);
        onChanged(null, plan.id);
        setPendingRemoval(null);
        onClose();
        return;
      }
      const { data } = await api.delete(`/firing-plan-engagements/${pendingRemoval.id}`);
      setPlan(data);
      setSelectedEngagementId(data.engagements?.[0]?.id || '');
      setPendingRemoval(null);
      onChanged(data);
    } catch (error) {
      toast.error(apiError(error, (plan.engagements || []).length === 1 ? 'ลบแผนไม่สำเร็จ' : 'ลบเป้าหมายไม่สำเร็จ'));
    } finally {
      setRemoving(false);
    }
  };

  const moveEngagement = (id, tick) => {
    const otherRows = (plan.engagements || []).filter((row) => row.id !== id);
    const availability = firingPlanTickAvailability(otherRows, tick, FIRING_PLAN_RATE, plan.durationMinutes);
    if (!availability.allowed) return toast.error(availability.reason);
    patchEngagement(id, { startTick: tick });
  };

  const mergeExecution = (execution) => {
    setExecutionRows((current) => current.some((row) => row.id === execution.id)
      ? current.map((row) => row.id === execution.id ? execution : row)
      : [...current, execution]);
  };

  const activatePlan = async () => {
    if (!plan?.id || activating || simulationMode !== 'idle') return;
    setActivating(true);
    try {
      const { data } = await api.post(`/firing-plans/${plan.id}/executions`);
      setServerOffsetMs(new Date(data.serverNow).getTime() - Date.now());
      mergeExecution(data.execution);
      setActivationOpen(false);
      setRailOpen(false);
      toast.success('เปิดใช้งานระบบแผนการยิงแล้ว');
    } catch (error) {
      toast.error(apiError(error, 'เปิดใช้งานแผนการยิงไม่สำเร็จ'));
    } finally {
      setActivating(false);
    }
  };

  const cancelExecution = async () => {
    if (!pendingCancelExecution?.id || cancellingExecution) return;
    setCancellingExecution(true);
    try {
      const { data } = await api.post(`/firing-plan-executions/${pendingCancelExecution.id}/cancel`);
      setServerOffsetMs(new Date(data.serverNow).getTime() - Date.now());
      setExecutionRows((current) => current.filter((row) => row.id !== pendingCancelExecution.id));
      setPendingCancelExecution(null);
      toast.success('ยกเลิกการทำงานของแผนแล้ว');
    } catch (error) {
      toast.error(apiError(error, 'ยกเลิกการทำงานไม่สำเร็จ'));
    } finally {
      setCancellingExecution(false);
    }
  };

  const beginSimulation = () => {
    if (!plan || activeExecution) return;
    const execution = buildFiringPlanSimulationExecution(plan);
    if (!execution) {
      toast.error(executionReadiness.failures[0] || 'ข้อมูลยังไม่พร้อมสำหรับจำลอง');
      return;
    }
    const startsAtMs = new Date(execution.displayStartsAt).getTime();
    simulationSoundedRef.current = new Set();
    setSimulationExecution(execution);
    setSimulationTimeMs(startsAtMs);
    setSimulationMode('playing');
    simulationAnchorRef.current = { realMs: performance.now(), simulationMs: startsAtMs };
    setRailOpen(false);
  };

  const toggleSimulation = () => {
    if (!simulationExecution || simulationMode === 'idle') {
      beginSimulation();
      return;
    }
    if (simulationMode === 'playing') {
      setSimulationMode('paused');
      return;
    }
    simulationAnchorRef.current = { realMs: performance.now(), simulationMs: simulationTimeMs };
    setSimulationMode('playing');
  };

  const restartSimulation = () => {
    if (!simulationExecution) return beginSimulation();
    const startsAtMs = new Date(simulationExecution.displayStartsAt).getTime();
    simulationSoundedRef.current = new Set();
    setSimulationTimeMs(startsAtMs);
    setSimulationMode('playing');
    simulationAnchorRef.current = { realMs: performance.now(), simulationMs: startsAtMs };
  };

  const stopSimulation = () => {
    setSimulationExecution(null);
    setSimulationMode('idle');
    setSimulationTimeMs(0);
    simulationSoundedRef.current = new Set();
  };

  const changeSimulationSpeed = (speed) => {
    const nextSpeed = Number(speed);
    if (simulationMode === 'playing') {
      simulationAnchorRef.current = { realMs: performance.now(), simulationMs: simulationTimeMs };
    }
    setSimulationSpeed(nextSpeed);
  };

  const title = plan ? `FIRING PLAN · ${plan.name}` : 'NEW FIRING PLAN';
  const headerPlanName = draft.name.trim() || plan?.name || 'ยังไม่ระบุชื่อแผน';
  const headerSummary = [
    ['คู่ยิง', visiblePairs.length
      ? visiblePairs.map((pair) => (
        `${formatFiringUnitName(pair?.firingUnit, '—')} · ${pair?.firingPoint?.name || '—'}`
      )).join(' / ')
      : '—'],
    ['วันที่', formatPlanHeaderDate(draft.date)],
    ['เวลา น.', formatPlanHeaderTime(draft.hHourTime)],
    ['ตั้งแต่', formatPlanHeaderTime(draft.time)],
    ['ถึง', formatPlanHeaderTime(draft.endTime)],
    ['รวมเวลา', draft.durationMinutes ? `${draft.durationMinutes} นาที` : '—'],
  ];
  return (
    <Modal
      open={open}
      onClose={closeEditor}
      title={title}
      variant="hud-fullscreen"
      panelClassName="fp-plan-modal"
      bodyClassName="fp-plan-modal-body"
      headerContent={(
        <div className="fp-plan-header-summary" aria-label="รายละเอียดแผนการยิง">
          <button
            ref={drawerTriggerRef}
            type="button"
            className="fp-plan-header-name"
            aria-controls="fp-editor-drawer"
            aria-expanded={railOpen}
            aria-label={`${headerPlanName} · ${railOpen ? 'ปิดรายละเอียดแผนการยิง' : 'เปิดรายละเอียดแผนการยิง'}`}
            title={`${headerPlanName} · ${railOpen ? 'ปิดรายละเอียด' : 'เปิดรายละเอียด'}`}
            onClick={() => {
              if (railOpen) closeRail(false);
              else {
                setPendingTick(null);
                setRailTab('details');
                setRailOpen(true);
              }
            }}
            onKeyDown={(event) => {
              if (event.key !== 'Escape' || !railOpen) return;
              event.preventDefault();
              event.stopPropagation();
              closeRail(false);
            }}
          >
            {headerPlanName}
          </button>
          {headerSummary.map(([label, value]) => (
            <span className="fp-plan-header-item" key={label} title={`${label} ${value}`}>
              <span className="fp-plan-header-label">{label}</span>
              <strong className="fp-plan-header-value">{value}</strong>
            </span>
          ))}
        </div>
      )}
      accessible
      ariaLabel={title}
    >
      <div className="fp-editor-shell">
        {railOpen && (
          <button
            type="button"
            className="fp-drawer-scrim"
            aria-label="ปิด Panel และยกเลิกการเลือกเป้าหมาย"
            onClick={() => closeRail(true)}
          />
        )}
        <aside
          ref={drawerRef}
          id="fp-editor-drawer"
          className={`fp-editor-rail ${railOpen ? 'is-open' : ''} ${pickingTarget ? 'is-active-picker' : ''}`}
          aria-hidden={!railOpen}
          inert={!railOpen ? true : undefined}
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return;
            event.preventDefault();
            event.stopPropagation();
            closeRail(false);
          }}
        >
          <div className="fp-rail-tabs" role="tablist" aria-label="Firing Plan tools">
            <button type="button" role="tab" aria-selected={railTab === 'details'} className={railTab === 'details' ? 'is-active' : ''} onClick={() => setRailTab('details')} disabled={pickingTarget}><FileText size={16} /> DETAIL</button>
            <button type="button" role="tab" aria-selected={railTab === 'targets'} className={railTab === 'targets' ? 'is-active' : ''} onClick={() => setRailTab('targets')} disabled={!plan}><Target size={16} /> TGT LIST</button>
            <button type="button" role="tab" aria-selected={railTab === 'computation'} className={railTab === 'computation' ? 'is-active' : ''} onClick={() => setRailTab('computation')} disabled={!selectedEngagement || pickingTarget}><Calculator size={16} /> COMPUTATION</button>
          </div>
          {railTab === 'details' ? (
            <div className="fp-detail-pane">
              <div className="fp-meta-grid">
                <label className="fp-meta-full">ชื่อแผนการยิง<input value={draft.name} onChange={(event) => setDraft((old) => ({ ...old, name: event.target.value }))} disabled={!editorCanWrite} maxLength={160} /></label>
                <section className="fp-pair-manager fp-meta-full" aria-labelledby="fp-pair-manager-title">
                  <div className="fp-pair-manager-heading">
                    <strong id="fp-pair-manager-title">คู่หน่วยยิง–ที่ตั้งยิง</strong>
                    <span>{visiblePairs.length} คู่</span>
                  </div>
                  <div className="fp-pair-list">
                    {visiblePairs.map((pair, index) => {
                      const usedByOtherPair = new Set(visiblePairs
                        .filter((item) => String(item.id) !== String(pair.id))
                        .map((item) => String(item.firingPointId)));
                      const pairPoints = allPoints.filter((point) => !usedByOtherPair.has(String(point.id)));
                      const operationalActive = String(pair.firingUnit?.activeFiringPointId || '') === String(pair.firingPointId);
                      return (
                        <div className="fp-pair-row" key={pair.id}>
                          <span className="fp-pair-order">{index + 1}</span>
                          <div className="fp-pair-identity">
                            <strong>{formatFiringUnitName(pair.firingUnit, 'หน่วยยิง')}</strong>
                            <span>{operationalActive ? 'ACTIVE FP' : 'PLANNED FP'}</span>
                          </div>
                          <select
                            aria-label={`ที่ตั้งยิงของ ${formatFiringUnitName(pair.firingUnit, 'หน่วยยิง')}`}
                            value={pair.firingPointId}
                            disabled={!editorCanWrite || savingAction}
                            onChange={(event) => {
                              if (plan) updatePlanPairPoint(pair, event.target.value);
                              else setDraftPairs((current) => current.map((item, rowIndex) => (
                                rowIndex === index ? { ...item, firingPointId: event.target.value } : item
                              )));
                            }}
                          >
                            {pairPoints.map((point) => <option value={point.id} key={point.id}>{point.name}</option>)}
                          </select>
                          <button
                            type="button"
                            className="fp-pair-remove"
                            aria-label={`ลบคู่ ${formatFiringUnitName(pair.firingUnit, '')}`}
                            disabled={!editorCanWrite || savingAction || (Boolean(plan) && visiblePairs.length === 1)}
                            onClick={() => setPendingPairRemoval(pair)}
                          ><Trash2 size={15} aria-hidden="true" /></button>
                        </div>
                      );
                    })}
                    {!visiblePairs.length && <p className="fp-pair-empty"><CircleAlert size={16} /> ยังไม่มีคู่ยิง เพิ่มอย่างน้อย 1 คู่ก่อนสร้างแผน</p>}
                  </div>
                  {editorCanWrite && availablePairUnits.length > 0 && (
                    <div className="fp-pair-add">
                      <label>หน่วยยิง
                        <select value={pairUnitId} onChange={(event) => { setPairUnitId(event.target.value); setPairPointId(''); }}>
                          <option value="">เลือกหน่วยยิง</option>
                          {availablePairUnits.map((unit) => <option value={unit.id} key={unit.id}>{formatFiringUnitName(unit, unit.id)}</option>)}
                        </select>
                      </label>
                      <label>ที่ตั้งยิง
                        <select value={pairPointId} onChange={(event) => setPairPointId(event.target.value)} disabled={!pairUnitId}>
                          <option value="">เลือกที่ตั้งยิง</option>
                          {availablePairPoints.map((point) => <option value={point.id} key={point.id}>{point.name}</option>)}
                        </select>
                      </label>
                      <button type="button" onClick={addPlanPair} disabled={!pairUnitId || !pairPointId || savingAction}><Plus size={15} /> เพิ่มคู่</button>
                    </div>
                  )}
                </section>
                <label className="fp-meta-half">เวลา น.<input type="time" value={draft.hHourTime} onChange={(event) => setDraft((old) => ({ ...old, hHourTime: event.target.value }))} disabled={!editorCanWrite} />{!draftTiming.hHourValid && <span className="fp-h-hour-error" role="alert">เวลา น. ต้องอยู่ในห้วงเวลาแผน</span>}</label>
                <label className="fp-meta-half">วันที่<input type="date" value={draft.date} onChange={(event) => setDraft((old) => ({ ...old, date: event.target.value }))} disabled={!editorCanWrite} /></label>
                <label className="fp-meta-third">เวลาเริ่ม<input type="time" value={draft.time} onChange={(event) => updatePlanWindow('time', event.target.value)} disabled={!editorCanWrite} />{draftTiming.startLabel && <span className="fp-h-offset" aria-live="polite">{draftTiming.startLabel}</span>}</label>
                <label className="fp-meta-third">เวลาสิ้นสุด<input type="time" value={draft.endTime} onChange={(event) => updatePlanWindow('endTime', event.target.value)} disabled={!editorCanWrite} />{draftTiming.endLabel && <span className="fp-h-offset" aria-live="polite">{draftTiming.endLabel}</span>}</label>
                <label className="fp-meta-third">ระยะเวลา (นาที)<input type="number" min="1" max="60" value={draft.durationMinutes} onChange={(event) => updatePlanWindow('durationMinutes', event.target.value)} disabled={!editorCanWrite} /></label>
              </div>
              {!plan && canWrite && <button type="button" className="fp-primary-action fp-create-action" onClick={createPlan} disabled={creating}>{creating ? 'CREATING…' : 'สร้างแผน'}</button>}
            </div>
          ) : railTab === 'targets' ? (
            <div className="fp-target-picker">
              {pickingTarget && <div className="fp-picker-banner"><button type="button" onClick={() => setPendingTick(null)}><ChevronLeft size={15} /> ยกเลิก</button><strong>เลือก TGT ที่ {firingPlanTickRelativeLabel(plan.startsAt, planHHourAt(plan), pendingTick, FIRING_PLAN_RATE)}</strong></div>}
              {pickingTarget && (
                <fieldset className="fp-target-pair-picker">
                  <legend>เลือกคู่ยิงที่เข้าร่วมเป้าหมาย</legend>
                  {(plan.pairs || []).map((pair) => (
                    <label key={pair.id}>
                      <input
                        type="checkbox"
                        checked={targetPairIds.includes(pair.id)}
                        onChange={() => setTargetPairIds((current) => current.includes(pair.id)
                          ? current.filter((id) => id !== pair.id)
                          : [...current, pair.id])}
                      />
                      <span>{formatFiringUnitName(pair.firingUnit, 'หน่วยยิง')} · {pair.firingPoint?.name || '—'}</span>
                    </label>
                  ))}
                </fieldset>
              )}
              {pickingTarget && <label className="fp-target-duration">ยิงเป้าหมายเป็นเวลา (นาที)<input type="number" min="1" max="60" value={targetDuration} onChange={(event) => setTargetDuration(event.target.value)} /></label>}
              {!pickingTarget && <div className="fp-rail-empty"><Crosshair size={28} /><span>เลือกขีดเวลาบนสเกล แล้วเลือกเป้าหมาย</span></div>}
              {pickingTarget && targets.map((target) => (
                <button type="button" className="fp-target-row" key={target.key} onClick={() => addTarget(target)} disabled={savingAction || !targetPairIds.length} title={`${target.number} · ${target.label} · E ${target.easting ?? '—'} N ${target.northing ?? '—'} ALT ${target.altitude ?? '—'}`}>
                  <span className="fp-target-kind">{target.kind}</span>
                  <strong>{target.number}</strong>
                  <span className="fp-target-description">{target.label}</span>
                  <small className="fp-target-grid">E {target.easting ?? '—'} · N {target.northing ?? '—'} · ALT {target.altitude ?? '—'}</small>
                </button>
              ))}
              {pickingTarget && !targets.length && <div className="fp-rail-empty"><Target size={28} /><span>NO TGT IN SCENARIO</span></div>}
            </div>
          ) : plan && selectedEngagement ? (
            <FiringPlanComputation
              scenario={scenario}
              metRecords={metRecords}
              plan={plan}
              engagement={selectedEngagement}
              canWrite={editorCanWrite}
              actionBusy={savingAction}
              onPatchEngagement={patchEngagement}
              onUpdatePairs={updateEngagementPairs}
              onRemoveEngagement={removeEngagement}
              onPlanChange={(data) => { setPlan(data); onChanged(data); }}
            />
          ) : (
            <div className="fp-rail-empty"><Calculator size={30} /><span>เลือกเป้าหมายบนสเกลเพื่อดูการคำนวณ</span></div>
          )}
        </aside>

        <main
          className={`fp-editor-main ${railOpen || pickingTarget ? 'is-inert' : ''}`}
          inert={railOpen || pickingTarget ? true : undefined}
          aria-hidden={railOpen || pickingTarget ? true : undefined}
        >
          {remoteWarning && (
            <button type="button" className="fp-remote-warning" onClick={async () => {
              const { data } = await api.get(`/firing-plans/${plan.id}`);
              setPlan(data);
              setDraft(planDraft(data));
              setRemoteWarning(false);
            }}><AlertTriangle size={15} /> มีการแก้ไขจากผู้ใช้อื่น · โหลดข้อมูลล่าสุด</button>
          )}
          {activeExecution && (
            <div className="fp-execution-lock" role="status">
              <Radio size={16} aria-hidden="true" /> Run #{activeExecution.revision} กำลังทำงาน · แผนถูกล็อกจนกว่าจะจบหรือยกเลิก
            </div>
          )}
          {!plan ? (
            <div className="fp-main-empty">
              <FileText size={38} />
              <strong>เริ่มจากรายละเอียดแผนการยิง</strong>
              <span>กรอกข้อมูลในแท็บ DETAIL ทางซ้าย แล้วกดสร้างแผน</span>
            </div>
          ) : (
            <>
              <Timeline
                plan={plan}
                canWrite={editorCanWrite}
                selectedEngagementId={selectedEngagementId}
                onSelect={(id) => {
                  setSelectedEngagementId(id || '');
                  if (id) {
                    setRailTab('computation');
                    setRailOpen(true);
                  }
                }}
                onAddAtTick={(tick) => {
                  setPendingTick(tick);
                  setTargetPairIds([]);
                  setRailTab('targets');
                  setRailOpen(true);
                }}
                onMove={moveEngagement}
                runtimeExecution={runtimeExecution}
                runtimeNowMs={runtimeExecution ? effectiveRuntimeNowMs : null}
              />
            </>
          )}
        </main>
      </div>
      <footer className="fp-execution-footer" aria-label="การเปิดใช้งานและจำลองแผนการยิง">
        <div className="fp-execution-footer-status">
          {activeExecution ? (
            <><Radio size={18} aria-hidden="true" /><span><strong>LIVE RUN #{activeExecution.revision}</strong> · {connectionState === 'online' ? 'เวลา Server เชื่อมต่อแล้ว' : 'กำลังใช้เวลาที่ซิงก์ล่าสุด'}</span></>
          ) : simulationExecution ? (
            <><Play size={18} aria-hidden="true" /><span><strong>SIMULATION {simulationSpeed}×</strong> · {new Date(simulationTimeMs).toLocaleTimeString('th-TH', { hour12: false })}</span></>
          ) : (
            <><Clock3 size={18} aria-hidden="true" /><span>{plan ? `${executionReadiness.targetCount} เป้าหมาย · ${executionReadiness.ready ? 'พร้อมเปิดใช้งาน' : 'ตรวจหลักฐานก่อนเปิดใช้งาน'}` : 'สร้างแผนก่อนเปิดใช้งาน'}</span></>
          )}
        </div>
        {!activeExecution && plan && (
          <div className="fp-simulation-controls">
            <div className="fp-simulation-speed" aria-label="ความเร็วจำลอง">
              {[1, 5, 10, 30].map((speed) => (
                <button type="button" key={speed} className={simulationSpeed === speed ? 'is-active' : ''} aria-pressed={simulationSpeed === speed} onClick={() => changeSimulationSpeed(speed)}>{speed}×</button>
              ))}
            </div>
            <button type="button" className="fp-simulation-action" disabled={!executionReadiness.ready} onClick={toggleSimulation} title={executionReadiness.ready ? 'จำลองการทำงาน' : executionReadiness.failures[0]}>
              {simulationMode === 'playing' ? <Pause size={17} aria-hidden="true" /> : <Play size={17} aria-hidden="true" />}
              {simulationMode === 'playing' ? 'หยุดชั่วคราว' : simulationMode === 'paused' ? 'เล่นต่อ' : 'Play จำลอง'}
            </button>
            {simulationExecution && (
              <>
                <button type="button" className="fp-simulation-icon" onClick={restartSimulation} aria-label="เริ่มการจำลองใหม่"><RotateCcw size={17} aria-hidden="true" /></button>
                <button type="button" className="fp-simulation-icon is-stop" onClick={stopSimulation} aria-label="หยุดการจำลอง"><Square size={16} aria-hidden="true" /></button>
              </>
            )}
          </div>
        )}
        {canWrite && (
          activeExecution ? (
            <button type="button" className="fp-execution-cancel" onClick={() => setPendingCancelExecution(activeExecution)}>
              <Square size={17} aria-hidden="true" /> ยกเลิกการทำงาน
            </button>
          ) : (
            <button
              type="button"
              className="fp-execution-activate"
              disabled={!plan || !executionReadiness.ready || simulationMode !== 'idle'}
              title={simulationMode !== 'idle' ? 'หยุดการจำลองก่อนเปิดใช้งานจริง' : executionReadiness.failures[0] || 'เปิดใช้งานตามเวลา Server'}
              onClick={() => setActivationOpen(true)}
            >
              <Play size={18} aria-hidden="true" /> เปิดใช้งาน
            </button>
          )
        )}
      </footer>
      <FiringPlanConfirmDialog
        open={Boolean(pendingPairRemoval)}
        title="ลบคู่หน่วยยิง–ที่ตั้งยิง"
        description={`ยืนยันลบ ${formatFiringUnitName(pendingPairRemoval?.firingUnit, 'หน่วยยิง')} · ${pendingPairRemoval?.firingPoint?.name || '—'} ออกจากแผน เป้าหมายที่ยังเหลือคู่ยิงอื่นจะถูกปรับตาม`}
        confirmLabel="ลบคู่ยิง"
        busy={savingAction}
        onConfirm={confirmRemovePlanPair}
        onClose={() => setPendingPairRemoval(null)}
      />
      <FiringPlanConfirmDialog
        open={Boolean(pendingRemoval)}
        title={(plan?.engagements || []).length === 1 ? 'ลบแผนการยิง' : 'ลบเป้าหมายจากแผน'}
        description={(plan?.engagements || []).length === 1
          ? `“${pendingRemoval?.target?.number || 'เป้าหมาย'}” เป็นเป้าหมายสุดท้าย การยืนยันจะลบแผน “${plan?.name || ''}” ทั้งแผน`
          : `ยืนยันการลบ “${pendingRemoval?.target?.number || 'เป้าหมาย'}” ออกจากแผน “${plan?.name || ''}”`}
        confirmLabel={(plan?.engagements || []).length === 1 ? 'ลบทั้งแผน' : 'ลบเป้าหมาย'}
        busy={removing}
        onConfirm={confirmRemoveEngagement}
        onClose={() => setPendingRemoval(null)}
      />
      <FiringPlanActivationDialog
        open={activationOpen}
        plan={plan}
        readiness={executionReadiness}
        busy={activating}
        onConfirm={activatePlan}
        onClose={() => setActivationOpen(false)}
      />
      <FiringPlanConfirmDialog
        open={Boolean(pendingCancelExecution)}
        title="ยกเลิกการทำงานของแผน"
        description={`ยืนยันยกเลิก Run #${pendingCancelExecution?.revision || ''} ของ “${plan?.name || ''}” การเปิดครั้งถัดไปจะสร้าง Run ใหม่และไม่สานต่อเวลาปัจจุบัน`}
        confirmLabel="ยกเลิกการทำงาน"
        busy={cancellingExecution}
        onConfirm={cancelExecution}
        onClose={() => setPendingCancelExecution(null)}
      />
      {simulationAlertStates.length > 0 && simulationMode !== 'idle' && createPortal(
        <div className="fp-execution-alert-deck fp-simulation-alert-deck" aria-label="สถานะการจำลองแผนการยิง">
          {simulationAlertStates.slice(0, 3).map((state, index) => (
            <FiringPlanExecutionCard
              key={`${state.execution.id}:${state.streamId}`}
              state={state}
              index={index}
              total={simulationAlertStates.length}
              connectionState="online"
              acknowledging={false}
              onAcknowledge={stopSimulation}
            />
          ))}
        </div>,
        document.body,
      )}
    </Modal>
  );
}

export default function FiringPlanPanel({ scenario, missions, metRecords = [], activeUnit, activeFiringPoint, user }) {
  const canWrite = WRITE_ROLES.has(user?.role);
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [activePlan, setActivePlan] = useState(null);
  const [pendingDeletePlan, setPendingDeletePlan] = useState(null);
  const [deletingPlanId, setDeletingPlanId] = useState('');
  const { socket } = useScenario();

  const loadPlans = async ({ silent = false } = {}) => {
    if (!scenario?.id) return;
    if (!silent) setLoading(true);
    try {
      const { data } = await api.get(`/scenarios/${scenario.id}/firing-plans`, { skipSilentRefresh: true });
      setPlans(data);
    } catch (error) {
      if (!silent) toast.error(apiError(error, 'โหลดแผนการยิงไม่สำเร็จ'));
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => { loadPlans(); }, [scenario?.id]);
  useEffect(() => {
    if (!socket || !scenario?.id) return undefined;
    const refresh = (event) => {
      if (event?.entityType === 'firing-plan' && String(event?.scenarioId || '') === String(scenario.id)) loadPlans({ silent: true });
    };
    socket.on('entity:changed', refresh);
    return () => socket.off('entity:changed', refresh);
  }, [scenario?.id, socket]);

  const sorted = useMemo(() => sortFiringPlans(plans), [plans]);
  const changed = (next, deletedId = '') => {
    setPlans((old) => {
      if (deletedId) return old.filter((item) => item.id !== deletedId);
      if (!next) return old;
      return old.some((item) => item.id === next.id)
        ? old.map((item) => item.id === next.id ? next : item)
        : [...old, next];
    });
  };

  const deletePlan = async () => {
    const plan = pendingDeletePlan;
    if (!canWrite || !plan?.id || deletingPlanId) return;
    setDeletingPlanId(plan.id);
    try {
      await api.delete(`/firing-plans/${plan.id}`);
      changed(null, plan.id);
      setPendingDeletePlan(null);
      toast.success('ลบแผนการยิงแล้ว');
    } catch (error) {
      toast.error(apiError(error, 'ลบแผนการยิงไม่สำเร็จ'));
    } finally {
      setDeletingPlanId('');
    }
  };

  return (
    <div className="fp-panel-content" aria-label="Firing Plan records">
      <div className="fp-records">
        {loading && (
          <div className="hub-processing-gate compact" role="status" aria-live="polite">
            <LoaderCircle className="fp-spin" size={24} aria-hidden="true" />
            <strong>LOADING FIRING PLAN</strong>
            <span>กำลังโหลดรายการแผนการยิง</span>
          </div>
        )}
        {!loading && !sorted.length && (
          <div className="hub-processing-gate compact">
            <Target size={24} aria-hidden="true" />
            <strong>NO FIRING PLAN</strong>
            <span>{canWrite ? 'เพิ่มแผน แล้วเลือกคู่หน่วยยิง–ที่ตั้งยิง' : 'ยังไม่มีแผนการยิงใน Scenario นี้'}</span>
          </div>
        )}
        {!loading && sorted.map((plan, index) => {
          const past = new Date(plan.endsAt).getTime() < Date.now();
          return (
            <article className={`fp-record ${past ? 'is-past' : 'is-upcoming'}`} key={plan.id}>
              <button
                type="button"
                className="fp-record-open"
                onClick={() => { setActivePlan(plan); setEditorOpen(true); }}
                aria-label={`เปิดแผนการยิง ${plan.name}`}
              >
                <span className="fp-record-index">{String(index + 1).padStart(2, '0')}</span>
                <span className="fp-record-body">
                  <strong>{plan.name}</strong>
                  <span>{plan.pairs?.length
                    ? `${formatFiringUnitName(plan.pairs[0].firingUnit, '—')} · ${plan.pairs[0].firingPoint?.name || '—'}${plan.pairs.length > 1 ? ` +${plan.pairs.length - 1}` : ''}`
                    : formatFiringUnitName(plan.firingUnit, plan.firingUnitId)}</span>
                  <small><DtgText value={plan.startsAt} /> · {plan.durationMinutes} นาที · โดย {plan.createdBy?.displayName || plan.createdBy?.username || '—'}</small>
                </span>
                <span className={`fp-record-state ${past ? 'is-past' : 'is-upcoming'}`}>
                  <CalendarClock size={14} aria-hidden="true" />
                  {past ? 'PAST' : 'UPCOMING'}
                </span>
                <ChevronRight className="fp-record-chevron" size={18} aria-hidden="true" />
              </button>
              {canWrite && (
                <button
                  type="button"
                  className="fp-icon-danger"
                  onClick={() => setPendingDeletePlan(plan)}
                  aria-label={`ลบ ${plan.name}`}
                  disabled={Boolean(deletingPlanId)}
                >
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              )}
            </article>
          );
        })}
      </div>
      {canWrite && (
        <button
          type="button"
          className="fp-add-plan"
          onClick={() => { setActivePlan(null); setEditorOpen(true); }}
          title="เพิ่มแผนการยิงและเลือกคู่หน่วยยิง–ที่ตั้งยิง"
        >
          <Plus size={17} aria-hidden="true" /> เพิ่มแผนการยิง
        </button>
      )}
      {!canWrite && <footer className="fp-read-only">READ ONLY · {user?.role || 'STAFF'}</footer>}
      <FiringPlanEditor
        open={editorOpen}
        initialPlan={activePlan}
        scenario={scenario}
        missions={missions}
        metRecords={metRecords}
        activeUnit={activeUnit}
        activeFiringPoint={activeFiringPoint}
        user={user}
        onClose={() => { setEditorOpen(false); setActivePlan(null); }}
        onChanged={changed}
      />
      <FiringPlanConfirmDialog
        open={Boolean(pendingDeletePlan)}
        title="ลบแผนการยิง"
        description={`ยืนยันการลบแผน “${pendingDeletePlan?.name || ''}” พร้อมเป้าหมายและ Planning Computation ภายในแผน`}
        confirmLabel="ลบแผน"
        busy={Boolean(deletingPlanId)}
        onConfirm={deletePlan}
        onClose={() => setPendingDeletePlan(null)}
      />
    </div>
  );
}
