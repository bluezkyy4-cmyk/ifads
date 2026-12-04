import React, { useState, useEffect, useMemo, useId } from 'react';
import { Map as MapIcon } from 'lucide-react';
import api from '../../utils/api';
import { useScenario } from '../../context/ScenarioContext';
import toast from 'react-hot-toast';
import { WARNING_ORDERS, METHOD_OF_CONTROL, PROJECTILES, FUZE_TYPES, dtgNow, formatFuzeLabel, formatProjectileLabel, missionDisplayName, normalizeScenarioGridInput, parseScenarioGridCoord, rec } from '../../utils/military';
import { calculateObserverTargetDirection, formatObserverTargetDirection } from '../../utils/observerTargetDirection';
import Modal from '../common/Modal';
import NumberAssignedModal from '../common/NumberAssignedModal';
import GridCoordinateInput from '../common/GridCoordinateInput';
import ObserverFiringChartModal from '../FiringChart/ObserverFiringChartModal';
import {
  OBSERVER_ADJUST_FIRE_METHOD_OPTIONS,
} from '../../utils/adjustFireMethod';
import { buildObserverCffConfirmTransmissions } from '../../utils/observerCffConfirmation';

const LOC_METHODS = [
  { id: 'grid', label: 'Grid' },
  { id: 'polar', label: 'Polar' },
  { id: 'shift', label: 'Shift from KNPT' },
];

const ADJUST_FIRE_METHOD_PRECISION = 'precision-registration';
const ADJUST_FIRE_METHOD_M17 = 'm17-adjust-fire';
const ADJUST_FIRE_METHOD_TPQ36 = 'an-tpq-36';
const ADJUST_FIRE_METHOD_NONE = 'none';

const ADJUST_FIRE_METHOD_OPTIONS = [
  { value: ADJUST_FIRE_METHOD_PRECISION, label: 'Precision Registration' },
  { value: ADJUST_FIRE_METHOD_M17, label: 'M17 Adjust Fire' },
  { value: ADJUST_FIRE_METHOD_TPQ36, label: 'AN/TPQ-36' },
  { value: ADJUST_FIRE_METHOD_NONE, label: '-' },
];

const INITIAL_FORM = {
  // T1
  destinationId: '',
  observerId: '',
  warningOrder: 'ADJUST FIRE',
  adjustFireMethod: ADJUST_FIRE_METHOD_NONE,
  // T2 — common
  locMethod: 'grid',
  // Grid
  gridEasting: '',
  gridNorthing: '',
  gridAltitude: '',
  // Polar
  polarDir: '',
  polarDist: '',
  polarUD: 'U',
  polarUDVal: '',
  // Shift from KP
  shiftKP: '',
  shiftDir: '',
  shiftLR: 'L',
  shiftLRVal: '',
  shiftPlusMinus: '+',
  shiftRangeVal: '',
  shiftUD: 'U',
  shiftUDVal: '',
  // T3
  targetDescription: '',
  size: '',
  projectile: 'HE',
  fuze: 'QUICK',
  methodOfControl: 'WHEN READY',
  dangerClose: false,
  remarks: '',
  suppressionTargetRef: '',
  immediateTargetInputMode: '',
};

function buildInitialForm(warningOrder = INITIAL_FORM.warningOrder, adjustFireMethod = INITIAL_FORM.adjustFireMethod) {
  return {
    ...INITIAL_FORM,
    warningOrder: WARNING_ORDERS.includes(warningOrder) ? warningOrder : INITIAL_FORM.warningOrder,
    adjustFireMethod,
  };
}

function isAdjustFireWarningOrder(value) {
  const normalized = String(value || '').trim().toUpperCase();
  return normalized === 'ADJUST FIRE' || normalized === 'AF' || normalized.includes('ปรับ');
}

function normalizeAdjustFireMethod(value, { allowEmpty = false } = {}) {
  const text = String(value || '').trim();
  if (!text && allowEmpty) return '';
  return ADJUST_FIRE_METHOD_OPTIONS.some((option) => option.value === text)
    ? text
    : ADJUST_FIRE_METHOD_NONE;
}

function formatAdjustFireMethod(value) {
  const normalized = normalizeAdjustFireMethod(value);
  return ADJUST_FIRE_METHOD_OPTIONS.find((option) => option.value === normalized)?.label || '-';
}

function isSuppressionShortWarningOrder(value) {
  return String(value || '').trim().toUpperCase() === 'SUPPRESSION';
}

function isImmediateSuppressionWarningOrder(value) {
  return String(value || '').trim().toUpperCase() === 'IMMEDIATE SUPPRESSION';
}

export default function CFFForm({
  initialWarningOrder = INITIAL_FORM.warningOrder,
  lockWarningOrder = false,
  lockedObserverId = '',
  onSubmitted = null,
  presentation = 'shared',
} = {}) {
  const { scenario, missions, setActiveMissionId } = useScenario();
  const observerPresentation = presentation === 'observer';
  const normalizedInitialWarningOrder = WARNING_ORDERS.includes(initialWarningOrder)
    ? initialWarningOrder
    : INITIAL_FORM.warningOrder;
  const initialAdjustFireMethod = observerPresentation && isAdjustFireWarningOrder(normalizedInitialWarningOrder)
    ? ''
    : ADJUST_FIRE_METHOD_NONE;
  const initialForm = useMemo(
    () => buildInitialForm(normalizedInitialWarningOrder, initialAdjustFireMethod),
    [initialAdjustFireMethod, normalizedInitialWarningOrder],
  );
  const [form, setForm] = useState(() => buildInitialForm(normalizedInitialWarningOrder, initialAdjustFireMethod));
  const [stations, setStations] = useState([]);
  const [observers, setObservers] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [showMapPicker, setShowMapPicker] = useState(false);
  const [assignedMission, setAssignedMission] = useState(null);
  const observerLocked = Boolean(lockedObserverId);
  const isSuppressionShort = isSuppressionShortWarningOrder(form.warningOrder);
  const isImmediateSuppression = isImmediateSuppressionWarningOrder(form.warningOrder);
  const isSuppressionFlow = isSuppressionShort || isImmediateSuppression;
  const immediateTargetNumber = isImmediateSuppression && form.immediateTargetInputMode === 'target-number';
  const immediateManualLocation = isImmediateSuppression && form.immediateTargetInputMode === 'manual-location';
  const immediateTargetInputSelected = !isImmediateSuppression || immediateTargetNumber || immediateManualLocation;
  const usesTargetNumberSuppression = isSuppressionShort || immediateTargetNumber;
  const suppressionActionLabel = isImmediateSuppression ? 'ยิงข่มฉับพลัน' : 'ยิงข่ม';
  const immediateTargetInputLabel = immediateManualLocation
    ? 'กำหนดที่ตั้งเป้าหมาย'
    : immediateTargetNumber
      ? 'หมายเลขเป้าหมาย'
      : 'Target Input';

  useEffect(() => {
    if (!scenario) return;
    api.get(`/scenarios/${scenario.id}/stations`).then(r => setStations(r.data)).catch(() => {});
    api.get(`/scenarios/${scenario.id}/observers`).then(r => setObservers(r.data)).catch(() => {});
  }, [scenario?.id]);

  useEffect(() => {
    setForm((prev) => ({
      ...prev,
      warningOrder: normalizedInitialWarningOrder,
      adjustFireMethod: observerPresentation && (
        !isAdjustFireWarningOrder(normalizedInitialWarningOrder)
        || !isAdjustFireWarningOrder(prev.warningOrder)
      )
        ? ''
        : prev.adjustFireMethod,
    }));
  }, [normalizedInitialWarningOrder, observerPresentation]);

  useEffect(() => {
    if (!observerLocked) return;
    setForm((prev) => (
      String(prev.observerId || '') === String(lockedObserverId)
        ? prev
        : { ...prev, observerId: lockedObserverId }
    ));
  }, [lockedObserverId, observerLocked]);

  useEffect(() => {
    setForm((prev) => {
      const next = { ...prev };
      if (prev.destinationId && !stations.some((s) => s.id === prev.destinationId)) next.destinationId = '';
      if (observerLocked) {
        next.observerId = lockedObserverId;
      } else if (prev.observerId && !observers.some((o) => o.id === prev.observerId)) {
        next.observerId = '';
      }
      return next;
    });
  }, [stations, observers, lockedObserverId, observerLocked]);

  function set(field) { return e => setForm(f => ({ ...f, [field]: e.target.value })); }
  function setCheck(field) { return e => setForm(f => ({ ...f, [field]: e.target.checked })); }
  function setWarningOrder(event) {
    const nextWarningOrder = event.target.value;
    setForm((prev) => ({
      ...prev,
      warningOrder: nextWarningOrder,
      adjustFireMethod: isAdjustFireWarningOrder(nextWarningOrder)
        ? isAdjustFireWarningOrder(prev.warningOrder)
          ? normalizeAdjustFireMethod(prev.adjustFireMethod, { allowEmpty: observerPresentation })
          : observerPresentation
            ? ''
            : normalizeAdjustFireMethod(prev.adjustFireMethod)
        : observerPresentation
          ? ''
          : ADJUST_FIRE_METHOD_NONE,
    }));
  }
  function toggleImmediateTargetInputMode() {
    setForm((prev) => ({
      ...prev,
      immediateTargetInputMode: prev.immediateTargetInputMode === 'target-number'
        ? 'manual-location'
        : 'target-number',
    }));
  }

  const selectedObserver = observers.find(o => o.id === form.observerId);
  const selectedStation = stations.find(s => s.id === form.destinationId);
  const knownPointOptions = useMemo(() => buildKnownPointOptions(scenario, missions), [scenario, missions]);
  const suppressionTargetOptions = useMemo(() => buildSuppressionTargetOptions(scenario, missions), [scenario, missions]);
  const selectedSuppressionTarget = suppressionTargetOptions.find((target) => target.key === form.suppressionTargetRef) || null;
  const selectedKnownPoint = knownPointOptions.find((point) => point.key === form.shiftKP) || null;
  const isAdjustFire = isAdjustFireWarningOrder(form.warningOrder);
  const shiftObserverDir = form.shiftDir !== '' ? Number(form.shiftDir) : null;
  const shiftPreviewTarget = form.locMethod === 'shift' && selectedKnownPoint && shiftObserverDir != null
    ? computeShiftTarget(
        selectedKnownPoint,
        shiftObserverDir,
        form.shiftLR,
        Number(form.shiftLRVal) || 0,
        form.shiftPlusMinus,
        Number(form.shiftRangeVal) || 0,
        form.shiftUD,
        Number(form.shiftUDVal) || 0,
      )
    : null;
  const parsedGridEasting = form.locMethod === 'grid' && form.gridEasting
    ? parseScenarioGridCoord(form.gridEasting, scenario?.llhcEasting)
    : null;
  const parsedGridNorthing = form.locMethod === 'grid' && form.gridNorthing
    ? parseScenarioGridCoord(form.gridNorthing, scenario?.llhcNorthing)
    : null;
  const observerTargetDirection = form.locMethod === 'grid'
    ? calculateObserverTargetDirection(selectedObserver, {
        easting: parsedGridEasting,
        northing: parsedGridNorthing,
      })
    : null;
  const transmission2Complete = form.locMethod === 'grid'
    ? Boolean(form.gridEasting && form.gridNorthing && observerTargetDirection != null)
    : form.locMethod === 'polar'
      ? Boolean(form.polarDir && form.polarDist)
      : Boolean(form.shiftKP && form.shiftDir !== '');
  const suppressionBaseComplete = Boolean(form.destinationId && form.observerId && form.warningOrder);
  const suppressionTargetNumberComplete = Boolean(suppressionBaseComplete && form.suppressionTargetRef);
  const suppressionFlowComplete = isImmediateSuppression && !immediateTargetInputSelected
    ? false
    : immediateManualLocation
    ? Boolean(suppressionBaseComplete && transmission2Complete)
    : suppressionTargetNumberComplete;
  const adjustFireMethodComplete = !observerPresentation || !isAdjustFire || Boolean(form.adjustFireMethod);
  const transmission1Complete = isSuppressionFlow
    ? suppressionFlowComplete
    : Boolean(form.destinationId && form.observerId && form.warningOrder && adjustFireMethodComplete);
  const transmission3Complete = isSuppressionFlow ? true : Boolean(form.targetDescription);
  const transmissionPanelClass = (complete, accentClass) => [
    'panel cff-transmission-panel overflow-hidden p-2.5 transition-all duration-200',
    accentClass,
    complete
      ? 'border-lime-300/80 bg-lime-300/10 shadow-[0_0_18px_rgba(190,242,100,0.18),inset_0_0_24px_rgba(190,242,100,0.07)]'
      : '',
  ].join(' ');
  const selectedSelectClass = (selected) => selected
    ? 'cff-select-filled'
    : '';
  const filledFieldClass = (value) => value !== '' && value != null
    ? 'cff-field-filled'
    : '';
  const requiredFieldClass = (value) => (value === '' || value == null)
    ? 'cff-field-required'
    : '';

  useEffect(() => {
    if (form.locMethod !== 'shift' || !form.shiftKP) return;
    if (!knownPointOptions.some((point) => point.key === form.shiftKP)) {
      setForm((prev) => ({ ...prev, shiftKP: '' }));
    }
  }, [form.locMethod, form.shiftKP, knownPointOptions]);

  useEffect(() => {
    if (!usesTargetNumberSuppression || !form.suppressionTargetRef) return;
    if (!suppressionTargetOptions.some((target) => target.key === form.suppressionTargetRef)) {
      setForm((prev) => ({ ...prev, suppressionTargetRef: '' }));
    }
  }, [form.suppressionTargetRef, suppressionTargetOptions, usesTargetNumberSuppression]);

  function resolveKnownPoint(ref) {
    return knownPointOptions.find((point) => point.key === ref) || null;
  }

  function clearTransmission1() {
    setForm((prev) => ({
      ...prev,
      destinationId: '',
      observerId: observerLocked ? lockedObserverId : '',
      warningOrder: lockWarningOrder ? normalizedInitialWarningOrder : '',
      adjustFireMethod: observerPresentation ? '' : ADJUST_FIRE_METHOD_NONE,
    }));
  }

  function clearTransmission2() {
    setForm((prev) => ({
      ...prev,
      gridEasting: '',
      gridNorthing: '',
      gridAltitude: '',
      polarDir: '',
      polarDist: '',
      polarUD: '',
      polarUDVal: '',
      shiftKP: '',
      shiftDir: '',
      shiftLR: '',
      shiftLRVal: '',
      shiftPlusMinus: '',
      shiftRangeVal: '',
      shiftUD: '',
      shiftUDVal: '',
    }));
  }

  function clearTransmission3() {
    setForm((prev) => ({
      ...prev,
      targetDescription: '',
      size: '',
      projectile: '',
      fuze: '',
      methodOfControl: '',
      dangerClose: false,
      remarks: '',
    }));
  }

  function handleOpenConfirm() {
    if (isSuppressionFlow) {
      if (!suppressionBaseComplete) {
        toast.error('เลือกปลายทางและต้นทางสำหรับภารกิจยิงข่มให้ครบ');
        return;
      }
      if (isImmediateSuppression && !immediateTargetInputSelected) {
        toast.error('เลือก Target Input สำหรับยิงข่มฉับพลันก่อน');
        return;
      }
      if (usesTargetNumberSuppression && !form.suppressionTargetRef) {
        toast.error('เลือกหมายเลขเป้าหมายสำหรับยิงข่มให้ครบ');
        return;
      }
      if (immediateManualLocation && !transmission2Complete) {
        toast.error('กรอกการกำหนดที่ตั้งเป้าหมายสำหรับยิงข่มฉับพลันให้ครบ');
        return;
      }
      setShowConfirmModal(true);
      return;
    }
    if (observerPresentation && isAdjustFire && !form.adjustFireMethod) {
      toast.error('กรุณาเลือกวิธีปรับการยิง');
      return;
    }
    if (!transmission1Complete || !transmission2Complete || !transmission3Complete) {
      toast.error('กรอกข้อมูล required ให้ครบทั้ง 3 Transmission ก่อนส่ง CFF');
      return;
    }
    setShowConfirmModal(true);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.destinationId) { toast.error('กรุณาเลือกปลายทาง (Destination)'); return; }
    if (!form.observerId) { toast.error('กรุณาเลือก Observer'); return; }
    if (observerPresentation && isAdjustFire && !form.adjustFireMethod) { toast.error('กรุณาเลือกวิธีปรับการยิง'); return; }
    if (isImmediateSuppression && !immediateTargetInputSelected) { toast.error('เลือก Target Input สำหรับยิงข่มฉับพลันก่อน'); return; }
    if (usesTargetNumberSuppression && !selectedSuppressionTarget) { toast.error('กรุณาเลือกหมายเลขเป้าหมายสำหรับยิงข่ม'); return; }
    if (!isSuppressionFlow && !form.targetDescription) { toast.error('กรุณาระบุลักษณะเป้าหมาย'); return; }

    if (!usesTargetNumberSuppression && form.locMethod === 'grid' && (!form.gridEasting || !form.gridNorthing)) {
      toast.error('กรุณาระบุพิกัด Grid'); return;
    }
    if (!usesTargetNumberSuppression && form.locMethod === 'grid' && observerTargetDirection == null) {
      toast.error('Observer ต้องมีพิกัด Easting และ Northing สำหรับคำนวณ DIR'); return;
    }
    if (!usesTargetNumberSuppression && form.locMethod === 'polar' && (!form.polarDir || !form.polarDist)) {
      toast.error('กรุณาระบุ Direction และ Range สำหรับ Polar'); return;
    }
    if (!usesTargetNumberSuppression && form.locMethod === 'shift' && knownPointOptions.length === 0) {
      toast.error('ยังไม่มี KNPT สำหรับ Shift'); return;
    }
    if (!usesTargetNumberSuppression && form.locMethod === 'shift' && !form.shiftKP) {
      toast.error('กรุณาเลือก KNPT'); return;
    }
    if (!usesTargetNumberSuppression && form.locMethod === 'shift' && form.shiftDir === '') {
      toast.error('กรุณาระบุ Observer Direction สำหรับ Shift'); return;
    }
    if (
      !usesTargetNumberSuppression
      && form.locMethod === 'shift'
      && (!Number.isFinite(Number(form.shiftDir)) || Number(form.shiftDir) < 0 || Number(form.shiftDir) > 6399)
    ) {
      toast.error('Observer Direction ต้องอยู่ระหว่าง 0–6399 มิล'); return;
    }

    const resolvedKnownPoint = !usesTargetNumberSuppression && form.locMethod === 'shift' ? resolveKnownPoint(form.shiftKP) : null;
    if (!usesTargetNumberSuppression && form.locMethod === 'shift' && !resolvedKnownPoint) {
      toast.error('ไม่พบ KNPT สำหรับคำนวณพิกัดเป้าหมาย');
      return;
    }

    setSubmitting(true);
    try {
      const cff = usesTargetNumberSuppression ? {
        dtg: dtgNow(),
        destination: { id: form.destinationId, callSign: selectedStation?.callSign, unitName: selectedStation?.unitName },
        observer: {
          id: form.observerId,
          callSign: selectedObserver?.callSign,
          name: selectedObserver?.name,
          shortName: selectedObserver?.shortName,
          easting: selectedObserver?.easting,
          northing: selectedObserver?.northing,
          altitude: selectedObserver?.altitude,
        },
        warningOrder: form.warningOrder,
        ...(isAdjustFire && { adjustFireMethod: normalizeAdjustFireMethod(form.adjustFireMethod) }),
        locMethod: 'target-number',
        targetNumber: selectedSuppressionTarget.targetNumber,
        targetDescription: selectedSuppressionTarget.description || selectedSuppressionTarget.targetNumber || suppressionActionLabel,
        targetEasting: selectedSuppressionTarget.easting,
        targetNorthing: selectedSuppressionTarget.northing,
        targetAltitude: selectedSuppressionTarget.altitude ?? 0,
        gridEasting: selectedSuppressionTarget.easting,
        gridNorthing: selectedSuppressionTarget.northing,
        gridAltitude: selectedSuppressionTarget.altitude ?? 0,
        projectile: '',
        fuze: '',
        methodOfControl: '',
        dangerClose: false,
        remarks: '',
        suppressionShort: isSuppressionShort,
        immediateSuppression: isImmediateSuppression,
        targetInputMode: 'target-number',
        sourceTarget: {
          id: selectedSuppressionTarget.id,
          source: selectedSuppressionTarget.source,
          targetNumber: selectedSuppressionTarget.targetNumber,
          label: selectedSuppressionTarget.label,
        },
      } : {
        dtg: dtgNow(),
        // T1
        destination: { id: form.destinationId, callSign: selectedStation?.callSign, unitName: selectedStation?.unitName },
        observer: {
          id: form.observerId,
          callSign: selectedObserver?.callSign,
          name: selectedObserver?.name,
          shortName: selectedObserver?.shortName,
          easting: selectedObserver?.easting,
          northing: selectedObserver?.northing,
          altitude: selectedObserver?.altitude,
        },
        warningOrder: form.warningOrder,
        ...(isAdjustFire && { adjustFireMethod: normalizeAdjustFireMethod(form.adjustFireMethod) }),
        // T2
        locMethod: form.locMethod,
        ...(form.locMethod === 'grid' && {
          gridEasting: normalizeScenarioGridInput(form.gridEasting),
          gridNorthing: normalizeScenarioGridInput(form.gridNorthing),
          gridAltitude: form.gridAltitude ? Number(form.gridAltitude) : null,
          targetEasting: parsedGridEasting,
          targetNorthing: parsedGridNorthing,
          targetAltitude: form.gridAltitude ? Number(form.gridAltitude) : 0,
          observerTargetDirection,
        }),
        ...(form.locMethod === 'polar' && {
          polarDir: Number(form.polarDir),
          polarDist: Number(form.polarDist),
          polarUD: form.polarUD,
          polarUDVal: form.polarUDVal ? Number(form.polarUDVal) : 0,
          ...computePolarTarget(selectedObserver, Number(form.polarDir), Number(form.polarDist), form.polarUD, Number(form.polarUDVal) || 0),
        }),
        ...(form.locMethod === 'shift' && {
          shiftKP: resolvedKnownPoint.name,
          shiftKnownPointId: resolvedKnownPoint.id,
          shiftKnownPointSource: resolvedKnownPoint.source,
          shiftKnownPointGrid: {
            easting: resolvedKnownPoint.easting,
            northing: resolvedKnownPoint.northing,
            altitude: resolvedKnownPoint.altitude ?? 0,
          },
          shiftObserverDir,
          shiftDir: shiftObserverDir,
          shiftLR: form.shiftLR,
          shiftLRVal: form.shiftLRVal ? Number(form.shiftLRVal) : 0,
          shiftPlusMinus: form.shiftPlusMinus,
          shiftRangeVal: form.shiftRangeVal ? Number(form.shiftRangeVal) : 0,
          shiftUD: form.shiftUD,
          shiftUDVal: form.shiftUDVal ? Number(form.shiftUDVal) : 0,
          ...computeShiftTarget(
            resolvedKnownPoint,
            shiftObserverDir,
            form.shiftLR,
            Number(form.shiftLRVal) || 0,
            form.shiftPlusMinus,
            Number(form.shiftRangeVal) || 0,
            form.shiftUD,
            Number(form.shiftUDVal) || 0,
          ),
        }),
        // T3
        targetDescription: isImmediateSuppression ? 'ยิงข่มฉับพลัน' : form.targetDescription,
        size: isImmediateSuppression ? '' : form.size,
        projectile: isImmediateSuppression ? '' : form.projectile,
        fuze: isImmediateSuppression ? '' : form.fuze,
        methodOfControl: isImmediateSuppression ? '' : form.methodOfControl,
        dangerClose: isImmediateSuppression ? false : form.dangerClose,
        remarks: isImmediateSuppression ? '' : form.remarks,
        ...(isImmediateSuppression && {
          immediateSuppression: true,
          targetInputMode: 'manual-location',
        }),
      };

      const { data } = await api.post('/missions/cff', { scenarioId: scenario.id, cff });
      setForm(initialForm);
      setShowConfirmModal(false);
      setAssignedMission(data);
      return data;
    } catch (err) {
      toast.error('ส่ง CFF ไม่ได้: ' + (err.response?.data?.error || err.message));
      return null;
    } finally {
      setSubmitting(false);
    }
  }

  const preview = buildPreview(form, selectedStation, selectedObserver, selectedKnownPoint, selectedSuppressionTarget, observerTargetDirection);
  const cffModeClass = isSuppressionShort
    ? 'cff-form-mode-suppression-short'
    : isImmediateSuppression
      ? 'cff-form-mode-immediate-suppression'
      : 'cff-form-mode-standard';
  const cffFormClass = isSuppressionShort
    ? 'cff-single-form-suppression-short'
    : isImmediateSuppression
      ? 'cff-single-form-immediate-suppression'
      : 'cff-single-form-standard';

  return (
    <div className={`cff-readable cff-modal-single ${cffModeClass} ${observerPresentation ? 'cff-observer-presentation' : ''} h-full w-full overflow-hidden`}>
      <form className={`cff-single-form ${cffFormClass} ${observerPresentation ? 'cff-observer-form' : ''} flex h-full flex-col overflow-hidden`} onSubmit={handleSubmit}>
        {observerPresentation ? (
          <ObserverCffComposer
            form={form}
            setForm={setForm}
            set={set}
            setCheck={setCheck}
            stations={stations}
            selectedObserver={selectedObserver}
            observerLocked={observerLocked}
            isAdjustFire={isAdjustFire}
            isSuppressionFlow={isSuppressionFlow}
            isImmediateSuppression={isImmediateSuppression}
            immediateTargetNumber={immediateTargetNumber}
            immediateManualLocation={immediateManualLocation}
            immediateTargetInputSelected={immediateTargetInputSelected}
            immediateTargetInputLabel={immediateTargetInputLabel}
            toggleImmediateTargetInputMode={toggleImmediateTargetInputMode}
            usesTargetNumberSuppression={usesTargetNumberSuppression}
            suppressionTargetOptions={suppressionTargetOptions}
            selectedSuppressionTarget={selectedSuppressionTarget}
            suppressionActionLabel={suppressionActionLabel}
            knownPointOptions={knownPointOptions}
            selectedKnownPoint={selectedKnownPoint}
            observerTargetDirection={observerTargetDirection}
            filledFieldClass={filledFieldClass}
            requiredFieldClass={requiredFieldClass}
            onOpenMapPicker={() => setShowMapPicker(true)}
          />
        ) : isSuppressionFlow ? (
          <div className={`cff-suppression-short ${isSuppressionShort ? 'cff-suppression-short-form' : 'cff-immediate-suppression-form'} min-h-0 flex-1 overflow-hidden`}>
            <div className="cff-suppression-short-line">
              <div className="cff-suppression-short-field">
                <label className="field-label">ปลายทาง</label>
                <select
                  className={`select-field ${selectedSelectClass(form.destinationId)} ${requiredFieldClass(form.destinationId)}`}
                  value={form.destinationId}
                  onChange={set('destinationId')}
                >
                  <option value="">— เลือก FDC —</option>
                  {stations.map((station) => (
                    <option key={station.id} value={station.id}>
                      {station.callSign}{station.unitName ? ` / ${station.unitName}` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="cff-suppression-short-field">
                <label className="field-label">จาก / ต้นทาง</label>
                <select
                  className={`select-field ${selectedSelectClass(form.observerId)} ${requiredFieldClass(form.observerId)} ${observerLocked ? 'cff-observer-locked' : ''}`}
                  value={form.observerId}
                  onChange={observerLocked ? undefined : set('observerId')}
                  disabled={observerLocked}
                  aria-readonly={observerLocked ? 'true' : undefined}
                  title={observerLocked ? 'ล็อกจาก Observer mapping' : undefined}
                >
                  <option value="">— เลือกต้นทาง —</option>
                  {observers.map((observer) => (
                    <option key={observer.id} value={observer.id}>
                      {observer.callSign}{observer.name ? ` / ${observer.name}` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="cff-suppression-short-field">
                <label className="field-label">ภารกิจ</label>
                <select
                  className="select-field cff-suppression-order-select"
                  value={suppressionActionLabel}
                  disabled
                  aria-readonly="true"
                  title={form.warningOrder}
                >
                  <option value={suppressionActionLabel}>{suppressionActionLabel}</option>
                </select>
              </div>

              {isImmediateSuppression ? (
                <div className="cff-suppression-short-field">
                  <label className="field-label">Target Input</label>
                  <button
                    type="button"
                    className={`cff-suppression-cycle-toggle ${immediateTargetNumber ? 'is-target-number' : ''} ${immediateManualLocation ? 'is-manual-location' : ''} ${!immediateTargetInputSelected ? 'is-empty' : ''}`}
                    onClick={toggleImmediateTargetInputMode}
                    aria-label="สลับ Target Input ยิงข่มฉับพลัน"
                    aria-pressed={immediateTargetInputSelected}
                  >
                    <span>{immediateTargetInputLabel}</span>
                  </button>
                </div>
              ) : (
                <div className="cff-suppression-short-field">
                  <label className="field-label">หมายเลขเป้าหมาย</label>
                  <select
                    className={`select-field ${selectedSelectClass(form.suppressionTargetRef)} ${requiredFieldClass(form.suppressionTargetRef)}`}
                    value={form.suppressionTargetRef}
                    onChange={set('suppressionTargetRef')}
                  >
                    <option value="">— เลือกหมายเลขเป้าหมาย —</option>
                    {suppressionTargetOptions.map((target) => (
                      <option key={target.key} value={target.key}>
                        {target.targetNumber}{target.description ? ` | ${target.description}` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {isImmediateSuppression && usesTargetNumberSuppression && (
              <div className="cff-suppression-immediate-target-row">
                <div className="cff-suppression-short-field">
                  <label className="field-label">หมายเลขเป้าหมาย</label>
                  <select
                    className={`select-field ${selectedSelectClass(form.suppressionTargetRef)} ${requiredFieldClass(form.suppressionTargetRef)}`}
                    value={form.suppressionTargetRef}
                    onChange={set('suppressionTargetRef')}
                  >
                    <option value="">— เลือกหมายเลขเป้าหมาย —</option>
                    {suppressionTargetOptions.map((target) => (
                      <option key={target.key} value={target.key}>
                        {target.targetNumber}{target.description ? ` | ${target.description}` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {immediateManualLocation && (
              <div className="cff-suppression-location-panel">
                <div className="cff-suppression-method-toggle">
                  {LOC_METHODS.map((method) => (
                    <button
                      key={method.id}
                      type="button"
                      className={`${form.locMethod === method.id ? 'active' : ''} is-${method.id}`}
                      onClick={() => setForm((prev) => ({ ...prev, locMethod: method.id }))}
                    >
                      {method.label}
                    </button>
                  ))}
                </div>

                {form.locMethod === 'grid' && (
                  <div className="cff-suppression-location-grid four">
                    <div className="cff-field-cell">
                      <label className="field-label cff-label-required">Easting</label>
                      <GridCoordinateInput aria-required="true" aria-invalid={!form.gridEasting} className={`input-field cff-number-input ${filledFieldClass(form.gridEasting)} ${requiredFieldClass(form.gridEasting)}`} value={form.gridEasting} onValueChange={(value) => setForm((current) => ({ ...current, gridEasting: value }))} placeholder="เช่น 3485" />
                    </div>
                    <div className="cff-field-cell">
                      <label className="field-label cff-label-required">Northing</label>
                      <GridCoordinateInput aria-required="true" aria-invalid={!form.gridNorthing} className={`input-field cff-number-input ${filledFieldClass(form.gridNorthing)} ${requiredFieldClass(form.gridNorthing)}`} value={form.gridNorthing} onValueChange={(value) => setForm((current) => ({ ...current, gridNorthing: value }))} placeholder="เช่น 0032" />
                    </div>
                    <div className="cff-field-cell">
                      <label className="field-label">Altitude</label>
                      <input className={`input-field cff-number-input ${filledFieldClass(form.gridAltitude)}`} type="number" value={form.gridAltitude} onChange={set('gridAltitude')} placeholder="ไม่จำเป็น" />
                    </div>
                    <div className="cff-field-cell">
                      <label className="field-label cff-label-required">DIR / ภต</label>
                      <input className={`input-field cff-dir-output font-numeric ${filledFieldClass(observerTargetDirection)} ${requiredFieldClass(observerTargetDirection)}`} value={formatObserverTargetDirection(observerTargetDirection)} placeholder="รอพิกัด Observer" readOnly aria-required="true" aria-invalid={observerTargetDirection == null} />
                    </div>
                  </div>
                )}

                {form.locMethod === 'polar' && (
                  <div className="cff-suppression-location-grid three">
                    <div className="cff-field-cell">
                      <label className="field-label">Direction</label>
                      <input className={`input-field cff-number-input ${filledFieldClass(form.polarDir)} ${requiredFieldClass(form.polarDir)}`} type="number" value={form.polarDir} onChange={set('polarDir')} placeholder="0-6399 มิล" min="0" max="6399" />
                    </div>
                    <div className="cff-field-cell">
                      <label className="field-label">Range</label>
                      <input className={`input-field cff-number-input ${filledFieldClass(form.polarDist)} ${requiredFieldClass(form.polarDist)}`} type="number" value={form.polarDist} onChange={set('polarDist')} placeholder="เช่น 1500" />
                    </div>
                    <div className="cff-field-cell">
                      <label className="field-label">Vertical Shift</label>
                      <div className="cff-suppression-inline-control">
                        <select className={`select-field ${filledFieldClass(form.polarUD)}`} value={form.polarUD} onChange={set('polarUD')}>
                          <option value="">—</option>
                          <option value="U">UP</option>
                          <option value="D">DOWN</option>
                        </select>
                        <input className={`input-field cff-number-input ${filledFieldClass(form.polarUDVal)}`} type="number" value={form.polarUDVal} onChange={set('polarUDVal')} placeholder="เมตร" />
                      </div>
                    </div>
                  </div>
                )}

                {form.locMethod === 'shift' && (
                  <div className="cff-suppression-location-grid shift">
                    <div className="cff-field-cell">
                      <label className="field-label">KNPT</label>
                      <select className={`select-field ${filledFieldClass(form.shiftKP)} ${requiredFieldClass(form.shiftKP)}`} value={form.shiftKP} onChange={set('shiftKP')}>
                        <option value="">{knownPointOptions.length ? 'เลือก KNPT' : 'ยังไม่มี KNPT'}</option>
                        {knownPointOptions.map((point) => (
                          <option key={point.key} value={point.key}>
                            {point.name} — {point.source === 'position' ? 'Chart' : 'CFF'}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="cff-field-cell">
                      <label className="field-label">Observer Direction</label>
                      <input className={`input-field cff-number-input ${filledFieldClass(form.shiftDir)} ${requiredFieldClass(form.shiftDir)}`} type="number" value={form.shiftDir} onChange={set('shiftDir')} placeholder="0-6399 มิล" min="0" max="6399" />
                    </div>
                    <div className="cff-field-cell">
                      <label className="field-label">L/R</label>
                      <div className="cff-suppression-inline-control">
                        <select className={`select-field ${filledFieldClass(form.shiftLR)}`} value={form.shiftLR} onChange={set('shiftLR')}>
                          <option value="">—</option>
                          <option value="L">LEFT</option>
                          <option value="R">RIGHT</option>
                        </select>
                        <input className={`input-field cff-number-input ${filledFieldClass(form.shiftLRVal)}`} type="number" value={form.shiftLRVal} onChange={set('shiftLRVal')} placeholder="ม." />
                      </div>
                    </div>
                    <div className="cff-field-cell">
                      <label className="field-label">Add/Drop</label>
                      <div className="cff-suppression-inline-control">
                        <select className={`select-field ${filledFieldClass(form.shiftPlusMinus)}`} value={form.shiftPlusMinus} onChange={set('shiftPlusMinus')}>
                          <option value="">—</option>
                          <option value="+">ADD</option>
                          <option value="-">DROP</option>
                        </select>
                        <input className={`input-field cff-number-input ${filledFieldClass(form.shiftRangeVal)}`} type="number" value={form.shiftRangeVal} onChange={set('shiftRangeVal')} placeholder="ม." />
                      </div>
                    </div>
                    <div className="cff-field-cell">
                      <label className="field-label">U/D</label>
                      <div className="cff-suppression-inline-control">
                        <select className={`select-field ${filledFieldClass(form.shiftUD)}`} value={form.shiftUD} onChange={set('shiftUD')}>
                          <option value="">—</option>
                          <option value="U">UP</option>
                          <option value="D">DOWN</option>
                        </select>
                        <input className={`input-field cff-number-input ${filledFieldClass(form.shiftUDVal)}`} type="number" value={form.shiftUDVal} onChange={set('shiftUDVal')} placeholder="ม." />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="cff-suppression-short-readout">
              <span>{selectedStation?.callSign || 'ปลายทาง'}</span>
              <span>จาก</span>
              <span>{selectedObserver?.callSign || 'ต้นทาง'}</span>
              <span>{suppressionActionLabel}</span>
              <strong>
                {isImmediateSuppression && !immediateTargetInputSelected
                  ? 'Target Input'
                  : usesTargetNumberSuppression
                    ? (selectedSuppressionTarget?.targetNumber || 'หมายเลขเป้าหมาย')
                    : formatSuppressionLocationSummary(form, selectedKnownPoint)}
              </strong>
            </div>
          </div>
        ) : (
        <div className="cff-single-grid grid min-h-0 flex-1 grid-rows-[0.65fr_1.35fr_1fr] gap-2 overflow-hidden">
        {/* ========== TRANSMISSION 1 ========== */}
        <div className={transmissionPanelClass(transmission1Complete, 'border-l-2 border-l-fdc-yellow-border')}>
          <div className="panel-header !mb-2 !pb-1.5 text-label">
            📻 TRANSMISSION 1 — Identification / การระบุตัว
          </div>

          <div className={`cff-transmission-one grid gap-2 ${isAdjustFire ? 'has-adjust-fire-method' : ''}`}>
          <div>
            <label className="field-label cff-label-required !mb-0.5 text-label">ปลายทาง / FDC</label>
            <select aria-required="true" aria-invalid={!form.destinationId} className={`select-field py-1 text-xs ${selectedSelectClass(form.destinationId)} ${requiredFieldClass(form.destinationId)}`} value={form.destinationId} onChange={set('destinationId')}>
              <option value="">— เลือก FDC —</option>
              {stations.map(s => (
                <option key={s.id} value={s.id}>{s.callSign}{s.unitName ? ` / ${s.unitName}` : ''}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="field-label cff-label-required !mb-0.5 text-label">DE / Observer</label>
            <select
              aria-required="true"
              aria-invalid={!form.observerId}
              className={`select-field py-1 text-xs ${selectedSelectClass(form.observerId)} ${requiredFieldClass(form.observerId)} ${observerLocked ? 'cff-observer-locked' : ''}`}
              value={form.observerId}
              onChange={observerLocked ? undefined : set('observerId')}
              disabled={observerLocked}
              aria-readonly={observerLocked ? 'true' : undefined}
              title={observerLocked ? 'ล็อกจาก Observer mapping' : undefined}
            >
              <option value="">— เลือก Observer —</option>
              {observers.map(o => (
                <option key={o.id} value={o.id}>{o.callSign}{o.name ? ` / ${o.name}` : ''}</option>
              ))}
            </select>
          </div>

          {/* Warning Order */}
          <div className="cff-warning-method-row">
            <label className="field-label cff-label-required !mb-0.5 text-label">Warning Order</label>
	            <select
	              aria-required="true"
	              aria-invalid={!form.warningOrder}
	              className={`select-field py-1 text-xs ${selectedSelectClass(form.warningOrder)} ${requiredFieldClass(form.warningOrder)} ${lockWarningOrder ? 'cff-warning-locked' : ''}`}
	              value={form.warningOrder}
	              onChange={lockWarningOrder ? undefined : setWarningOrder}
	              disabled={lockWarningOrder}
	              aria-readonly={lockWarningOrder ? 'true' : undefined}
	              title={lockWarningOrder ? 'ล็อกจาก CFF Recheck' : undefined}
            >
              <option value="">— เลือก Warning —</option>
              {WARNING_ORDERS.map(w => <option key={w}>{w}</option>)}
            </select>
          </div>

          {isAdjustFire && (
            <div className="cff-adjust-fire-method-block">
              <label htmlFor="cff-adjust-fire-method-select" className="field-label !mb-0.5 text-label">ประเภทการปรับการยิง</label>
              <select
                id="cff-adjust-fire-method-select"
                className={`select-field cff-adjust-fire-method-select py-1 text-xs ${selectedSelectClass(form.adjustFireMethod)}`}
                value={normalizeAdjustFireMethod(form.adjustFireMethod)}
                onChange={(event) => setForm((prev) => ({
                  ...prev,
                  adjustFireMethod: normalizeAdjustFireMethod(event.target.value),
                }))}
              >
                {ADJUST_FIRE_METHOD_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </div>
          )}

	          </div>
	          <ClearBlockButton onClick={clearTransmission1} />
	        </div>

        {/* ========== TRANSMISSION 2 ========== */}
        <div className={`${transmissionPanelClass(transmission2Complete, 'border-l-4 border-l-fdc-yellow-border')} cff-transmission-two`}>
          <div className="panel-header !mb-2 !pb-1.5 text-label">
            📍 TRANSMISSION 2 — Target Location / พิกัดเป้าหมาย
          </div>

          <div className="mb-2 flex gap-1.5">
            {LOC_METHODS.map(m => (
              <button key={m.id} type="button"
                className={`flex-1 rounded border py-1 text-label font-bold transition-colors
                  ${form.locMethod === m.id
                    ? 'border-fdc-yellow-border bg-fdc-yellow-accent text-fdc-on-yellow'
                    : 'border-gray-700 text-fdc-muted hover:border-gray-500'}`}
                onClick={() => setForm(f => ({ ...f, locMethod: m.id }))}>
                {m.label}
              </button>
            ))}
          </div>

          {/* Grid method */}
          {form.locMethod === 'grid' && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="cff-field-cell">
                  <label className="field-label cff-label-required !mb-0.5 text-label">Easting</label>
                  <GridCoordinateInput className={`input-field cff-number-input py-1 text-xs ${filledFieldClass(form.gridEasting)} ${form.locMethod === 'grid' ? requiredFieldClass(form.gridEasting) : ''}`} value={form.gridEasting}
                    aria-required="true" aria-invalid={!form.gridEasting} onValueChange={(value) => setForm((current) => ({ ...current, gridEasting: value }))} placeholder="เช่น 3485" />
                </div>
                <div className="cff-field-cell">
                  <label className="field-label cff-label-required !mb-0.5 text-label">Northing</label>
                  <GridCoordinateInput className={`input-field cff-number-input py-1 text-xs ${filledFieldClass(form.gridNorthing)} ${form.locMethod === 'grid' ? requiredFieldClass(form.gridNorthing) : ''}`} value={form.gridNorthing}
                    aria-required="true" aria-invalid={!form.gridNorthing} onValueChange={(value) => setForm((current) => ({ ...current, gridNorthing: value }))} placeholder="เช่น 0032" />
                </div>
                <div className="cff-field-cell">
                  <label className="field-label !mb-0.5 text-label">Altitude</label>
                  <input className={`input-field cff-number-input py-1 text-xs ${filledFieldClass(form.gridAltitude)}`} type="number" value={form.gridAltitude}
                    onChange={set('gridAltitude')} placeholder="ไม่จำเป็น" />
                </div>
                <div className="cff-field-cell">
                  <label className="field-label cff-label-required !mb-0.5 text-label">DIR / ภต</label>
                  <input
                    className={`input-field cff-dir-output py-1 text-xs font-numeric ${filledFieldClass(observerTargetDirection)} ${requiredFieldClass(observerTargetDirection)}`}
                    value={formatObserverTargetDirection(observerTargetDirection)}
                    placeholder="รอพิกัด Observer"
                    readOnly
                    aria-required="true"
                    aria-invalid={observerTargetDirection == null}
                  />
                </div>
              </div>
              {form.gridEasting && form.gridNorthing && observerTargetDirection == null && (
                <div className="cff-inline-error" role="alert">Observer ต้องมีพิกัด Easting และ Northing ก่อนส่ง CFF</div>
              )}
              {form.gridEasting && form.gridNorthing && (
                <div className="rounded bg-gray-800 px-2 py-1 font-numeric text-detail text-fdc-yellow-text">
                  GRID {String(form.gridEasting).slice(0,3)} {String(form.gridNorthing).slice(0,3)}
                  {form.gridAltitude ? ` ALT ${form.gridAltitude}` : ''}
                </div>
              )}
            </div>
          )}

          {/* Polar method */}
          {form.locMethod === 'polar' && (
            <div className="space-y-2">
              <div className="grid grid-cols-3 gap-2">
                <div className="cff-field-cell">
                  <label className="field-label !mb-0.5 text-label">Direction</label>
                  <input className={`input-field cff-number-input py-1 text-xs ${filledFieldClass(form.polarDir)} ${form.locMethod === 'polar' ? requiredFieldClass(form.polarDir) : ''}`} type="number" value={form.polarDir}
                    onChange={set('polarDir')} placeholder="0–6400 มิล" min="0" max="6399" />
                </div>
                <div className="cff-field-cell">
                  <label className="field-label !mb-0.5 text-label">Range</label>
                  <input className={`input-field cff-number-input py-1 text-xs ${filledFieldClass(form.polarDist)} ${form.locMethod === 'polar' ? requiredFieldClass(form.polarDist) : ''}`} type="number" value={form.polarDist}
                    onChange={set('polarDist')} placeholder="เช่น 1500" />
                </div>
                <div className="cff-field-cell">
                  <label className="field-label !mb-0.5 text-label">Vertical Shift</label>
                  <div className="flex gap-1.5">
                    <select className={`select-field h-12 w-32 shrink-0 py-1 text-xs ${filledFieldClass(form.polarUD)}`} value={form.polarUD} onChange={set('polarUD')}>
                      <option value="">—</option>
                      <option value="U">UP ↑</option>
                      <option value="D">DOWN ↓</option>
                    </select>
                    <input className={`input-field cff-number-input h-12 min-w-0 flex-1 py-1 text-xs ${filledFieldClass(form.polarUDVal)}`} type="number" value={form.polarUDVal}
                      onChange={set('polarUDVal')} placeholder="เมตร" />
                  </div>
                </div>
              </div>
              {!selectedObserver?.easting && (
                <p className="text-label text-fdc-yellow-text">⚠ Observer ไม่มีพิกัด — พิกัดเป้าจะคำนวณไม่ได้</p>
              )}
            </div>
          )}

          {/* Shift from KNPT */}
          {form.locMethod === 'shift' && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <div className="cff-field-cell">
                  <label className="field-label text-label">KNPT</label>
                  <select className={`select-field py-1 text-xs ${filledFieldClass(form.shiftKP)} ${form.locMethod === 'shift' ? requiredFieldClass(form.shiftKP) : ''}`} value={form.shiftKP} onChange={set('shiftKP')}>
                    <option value="">{knownPointOptions.length ? 'เลือก KNPT' : 'ยังไม่มี KNPT'}</option>
                    {knownPointOptions.map((point) => (
                      <option key={point.key} value={point.key}>
                        {point.name} — {point.source === 'position' ? 'Chart' : 'CFF'}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="cff-field-cell">
                  <label className="field-label text-label">Observer Direction</label>
                  <input className={`input-field cff-number-input py-1 text-xs font-numeric ${filledFieldClass(form.shiftDir)} ${form.locMethod === 'shift' ? requiredFieldClass(form.shiftDir) : ''}`} type="number" value={form.shiftDir}
                    onChange={set('shiftDir')} placeholder="0–6399 มิล" min="0" max="6399" />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="cff-field-cell">
                  <label className="field-label text-label">L/R</label>
                  <div className="flex gap-1.5">
                    <select className={`select-field w-32 shrink-0 py-1 text-xs ${filledFieldClass(form.shiftLR)}`} value={form.shiftLR} onChange={set('shiftLR')}>
                      <option value="">—</option>
                      <option value="L">LEFT ←</option>
                      <option value="R">RIGHT →</option>
                    </select>
                    <input className={`input-field cff-number-input min-w-0 flex-1 py-1 text-xs font-numeric ${filledFieldClass(form.shiftLRVal)}`} type="number" value={form.shiftLRVal}
                      onChange={set('shiftLRVal')} placeholder="ม." />
                  </div>
                </div>
                <div className="cff-field-cell">
                  <label className="field-label text-label">Add/Drop</label>
                  <div className="flex gap-1.5">
                    <select className={`select-field w-32 shrink-0 py-1 text-xs ${filledFieldClass(form.shiftPlusMinus)}`} value={form.shiftPlusMinus} onChange={set('shiftPlusMinus')}>
                      <option value="">—</option>
                      <option value="+">ADD +</option>
                      <option value="-">DROP −</option>
                    </select>
                    <input className={`input-field cff-number-input min-w-0 flex-1 py-1 text-xs font-numeric ${filledFieldClass(form.shiftRangeVal)}`} type="number" value={form.shiftRangeVal}
                      onChange={set('shiftRangeVal')} placeholder="ม." />
                  </div>
                </div>
                <div className="cff-field-cell">
                  <label className="field-label text-label">U/D</label>
                  <div className="flex gap-1.5">
                    <select className={`select-field w-32 shrink-0 py-1 text-xs ${filledFieldClass(form.shiftUD)}`} value={form.shiftUD} onChange={set('shiftUD')}>
                      <option value="">—</option>
                      <option value="U">UP ↑</option>
                      <option value="D">DOWN ↓</option>
                    </select>
                    <input className={`input-field cff-number-input min-w-0 flex-1 py-1 text-xs font-numeric ${filledFieldClass(form.shiftUDVal)}`} type="number" value={form.shiftUDVal}
                      onChange={set('shiftUDVal')} placeholder="ม." />
                  </div>
                </div>
              </div>
            </div>
          )}
          <ClearBlockButton onClick={clearTransmission2} />
        </div>

        {/* ========== TRANSMISSION 3 ========== */}
        <div className={`${transmissionPanelClass(transmission3Complete, 'border-l-4 border-l-red-800')} cff-transmission-three`}>
          <div className="panel-header !mb-2 !pb-1.5 text-label">
            🎯 TRANSMISSION 3 — Target Description & Method / ลักษณะเป้าและวิธียิง
          </div>

          <div className="space-y-2">
          <div className="grid grid-cols-[2fr_1fr_1fr_1fr] gap-2">
            <div className="cff-field-cell">
              <label className="field-label cff-label-required !mb-0.5 text-label">Target Description</label>
              <input aria-required="true" aria-invalid={!form.targetDescription} className={`input-field py-1 text-xs ${filledFieldClass(form.targetDescription)} ${requiredFieldClass(form.targetDescription)}`} value={form.targetDescription}
                onChange={set('targetDescription')}
                placeholder="เช่น BTR-70, Infantry platoon in open, Ammunition dump" />
            </div>
            <div className="cff-field-cell">
              <label className="field-label !mb-0.5 text-label">Size</label>
              <input className={`input-field py-1 text-xs ${filledFieldClass(form.size)}`} value={form.size}
                onChange={set('size')} placeholder="เช่น 200m × 100m" />
            </div>
            <div className="cff-field-cell">
              <label className="field-label !mb-0.5 text-label">Projectile</label>
              <select className={`select-field py-1 text-xs ${filledFieldClass(form.projectile)}`} value={form.projectile} onChange={set('projectile')}>
                <option value="">—</option>
                {PROJECTILES.map(p => <option key={p} value={p}>{formatProjectileLabel(p, { field: 'thai', includeEnglish: true })}</option>)}
              </select>
            </div>
            <div className="cff-field-cell">
              <label className="field-label !mb-0.5 text-label">Fuze</label>
              <select className={`select-field py-1 text-xs ${filledFieldClass(form.fuze)}`} value={form.fuze} onChange={set('fuze')}>
                <option value="">—</option>
                {FUZE_TYPES.map(f => <option key={f} value={f}>{formatFuzeLabel(f)}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-[1.15fr_2fr_1fr] gap-2">
            <div className="cff-field-cell">
              <label className="field-label !mb-0.5 text-label">Method of Control</label>
              <select className={`select-field py-1 text-xs ${filledFieldClass(form.methodOfControl)}`} value={form.methodOfControl} onChange={set('methodOfControl')}>
                <option value="">—</option>
                {METHOD_OF_CONTROL.map(m => <option key={m}>{m}</option>)}
              </select>
            </div>
            <div className="cff-field-cell">
              <label className="field-label !mb-0.5 text-label">Remarks</label>
              <input className={`input-field py-1 text-xs ${filledFieldClass(form.remarks)}`} value={form.remarks}
                onChange={set('remarks')} placeholder="เช่น NO ADJUST" />
            </div>
            <label className={`cff-danger-cell flex cursor-pointer items-center justify-center gap-2 ${form.dangerClose ? 'cff-field-filled' : ''}`}>
              <input type="checkbox" className="accent-red-500 w-4 h-4"
                checked={form.dangerClose} onChange={setCheck('dangerClose')} />
              <span className="text-label font-bold tracking-wider text-red-400">⚠ DANGER CLOSE</span>
            </label>
          </div>
          </div>
          <ClearBlockButton onClick={clearTransmission3} />
        </div>
        </div>
        )}

        <div className={observerPresentation ? 'cff-observer-action-footer' : ''}>
          <button
            type="button"
            className={`btn-primary cff-submit-button h-14 w-full shrink-0 py-0 ${observerPresentation ? 'cff-observer-submit' : 'mt-2'}`}
            onClick={handleOpenConfirm}
          >
            {observerPresentation
              ? 'ส่งคำขอยิง'
              : isSuppressionFlow
                ? `📡 ส่ง ${suppressionActionLabel}`
                : '📡 ส่ง CALL FOR FIRE'}
          </button>
        </div>
      </form>

      {observerPresentation ? (
        <ObserverFiringChartModal
          open={showMapPicker}
          onClose={() => setShowMapPicker(false)}
          mode="pick"
          onConfirm={({ easting, northing }) => {
            setForm((current) => ({
              ...current,
              locMethod: 'grid',
              gridEasting: easting,
              gridNorthing: northing,
            }));
          }}
        />
      ) : null}

      {/* ── Confirmation Modal ── */}
      <Modal
        open={showConfirmModal}
        onClose={() => setShowConfirmModal(false)}
        title="ยืนยัน CALL FOR FIRE"
        accessible={observerPresentation}
        ariaLabel={observerPresentation ? 'ยืนยันส่งคำขอยิง' : undefined}
        panelClassName={observerPresentation ? 'cff-observer-confirm-modal max-w-5xl' : ''}
        bodyClassName={observerPresentation ? 'overflow-hidden p-0' : ''}
      >
        {observerPresentation ? (
          <ObserverCffConfirm
            form={form}
            selectedStation={selectedStation}
            selectedObserver={selectedObserver}
            selectedKnownPoint={selectedKnownPoint}
            selectedSuppressionTarget={selectedSuppressionTarget}
            observerTargetDirection={observerTargetDirection}
            submitting={submitting}
            onBack={() => setShowConfirmModal(false)}
            onConfirm={async () => {
              await handleSubmit({ preventDefault: () => {} });
            }}
          />
        ) : (
        <div className="space-y-4 text-xs">
          {isSuppressionFlow ? (
            <div className="cff-suppression-confirm-line">
              <span className="cff-suppression-confirm-destination">{selectedStation?.callSign || '—'}</span>
              <span>จาก</span>
              <span className="cff-suppression-confirm-source">{selectedObserver?.callSign || '—'}</span>
              <span className="cff-suppression-confirm-action">{suppressionActionLabel}</span>
              <span className="cff-suppression-confirm-target">
                {usesTargetNumberSuppression ? (selectedSuppressionTarget?.targetNumber || '—') : formatSuppressionLocationSummary(form, selectedKnownPoint)}
              </span>
            </div>
          ) : (
            <>
              <div>
                <div className="panel-header mb-2">📻 T1 — Identification</div>
                <div className="grid grid-cols-2 gap-2">
	                  <ConfirmRow label="ปลายทาง (FDC)" value={selectedStation?.callSign} />
	                  <ConfirmRow label="Observer" value={selectedObserver?.callSign} />
	                  <ConfirmRow label="Warning Order" value={form.warningOrder} />
	                  {isAdjustFire && <ConfirmRow label="ประเภทการปรับการยิง" value={formatAdjustFireMethod(form.adjustFireMethod)} />}
	                </div>
              </div>
              <div>
                <div className="panel-header mb-2">📍 T2 — Target Location</div>
                <div className="grid grid-cols-2 gap-2">
                  <ConfirmRow label="วิธี" value={form.locMethod === 'grid' ? 'Grid' : form.locMethod === 'polar' ? 'Polar' : 'Shift from KNPT'} />
                  {form.locMethod === 'grid' && <>
                    <ConfirmRow label="Easting" value={form.gridEasting} />
                    <ConfirmRow label="Northing" value={form.gridNorthing} />
                    <ConfirmRow label="DIR / ภต" value={formatObserverTargetDirection(observerTargetDirection)} />
                    {form.gridAltitude && <ConfirmRow label="Altitude" value={`${form.gridAltitude} ม.`} />}
                  </>}
                  {form.locMethod === 'polar' && <>
                    <ConfirmRow label="Direction (มิล)" value={form.polarDir} />
                    <ConfirmRow label="Range (ม.)" value={form.polarDist} />
                    {form.polarUDVal && <ConfirmRow label="Vertical Shift" value={`${form.polarUD} ${form.polarUDVal} ม.`} />}
                  </>}
                  {form.locMethod === 'shift' && <>
                    <ConfirmRow label="KNPT" value={selectedKnownPoint?.name} />
                    <ConfirmRow label="Observer Direction" value={form.shiftDir} />
                    {form.shiftLRVal && <ConfirmRow label="Lateral" value={`${form.shiftLR} ${form.shiftLRVal} ม.`} />}
                    {form.shiftRangeVal && <ConfirmRow label="Range" value={`${form.shiftPlusMinus} ${form.shiftRangeVal} ม.`} />}
                  </>}
                </div>
              </div>
              <div>
                <div className="panel-header mb-2">🎯 T3 — Method of Fire</div>
                <div className="grid grid-cols-2 gap-2">
                  <ConfirmRow label="เป้าหมาย" value={form.targetDescription} />
                  {form.size && <ConfirmRow label="ขนาด" value={form.size} />}
                  <ConfirmRow label="Projectile" value={formatProjectileLabel(form.projectile, { field: 'thai', includeEnglish: true })} />
                  <ConfirmRow label="Fuze" value={formatFuzeLabel(form.fuze)} />
                  <ConfirmRow label="Method of Control" value={form.methodOfControl} />
                  {form.dangerClose && <ConfirmRow label="" value="⚠ DANGER CLOSE" danger />}
                  {form.remarks && <ConfirmRow label="Remarks" value={form.remarks} />}
                </div>
              </div>
            </>
          )}
          {!isSuppressionFlow && preview && (
            <pre className="bg-fdc-black rounded p-3 text-fdc-lime font-numeric text-xs whitespace-pre-wrap border border-fdc-border">{preview}</pre>
          )}
          <div className="flex gap-3 pt-2">
            <button
              type="button"
              className="btn-secondary flex-1"
              onClick={() => setShowConfirmModal(false)}
            >
              แก้ไข
            </button>
            <button
              type="button"
              className="btn-primary flex-1"
              disabled={submitting}
              onClick={async () => {
                await handleSubmit({ preventDefault: () => {} });
              }}
            >
              {submitting ? 'กำลังส่ง...' : '✓ ยืนยัน ส่ง CFF'}
            </button>
          </div>
        </div>
        )}
      </Modal>
      <NumberAssignedModal
        open={Boolean(assignedMission)}
        onClose={() => {
          const committedMission = assignedMission;
          if (!committedMission) return;
          setAssignedMission(null);
          setActiveMissionId(committedMission.id);
          if (typeof onSubmitted === 'function') {
            window.setTimeout(() => onSubmitted(committedMission), 0);
          }
        }}
        kind="CFF"
        assignedNumber={assignedMission?.cffNumber}
        details={[
          {
            label: 'เส้นทาง',
            value: [
              assignedMission?.cff?.observer?.callSign || assignedMission?.cff?.observer?.name,
              assignedMission?.cff?.destination?.callSign || assignedMission?.cff?.destination?.unitName,
            ].filter(Boolean).join(' → '),
          },
          { label: 'Warning Order', value: assignedMission?.cff?.warningOrder },
          { label: 'เป้าหมาย', value: formatCommittedCffTarget(assignedMission?.cff) },
        ]}
      />
    </div>
  );
}

function ObserverTransmission({ number, title, actions = null, children }) {
  const titleId = useId();

  return (
    <section className="cff-observer-transmission" aria-labelledby={titleId}>
      <div className="cff-observer-transmission-heading">
        <div id={titleId} className="cff-observer-transmission-title">
          TRANSMISSION {number} — {title}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

function ObserverReadout({ label, value, tone = '' }) {
  return (
    <div className={`cff-observer-field cff-observer-readout ${tone}`.trim()}>
      <div className="field-label">{label}</div>
      <div className="cff-observer-readout-value">{value || '—'}</div>
    </div>
  );
}

function observerPartyLabel(entity, nameKey = 'name') {
  return [entity?.callSign, entity?.[nameKey]].filter((value) => value != null && String(value).trim() !== '').join(' · ') || '—';
}

function ObserverCffComposer({
  form,
  setForm,
  set,
  setCheck,
  stations,
  selectedObserver,
  observerLocked,
  isAdjustFire,
  isSuppressionFlow,
  isImmediateSuppression,
  immediateTargetNumber,
  immediateManualLocation,
  immediateTargetInputSelected,
  immediateTargetInputLabel,
  toggleImmediateTargetInputMode,
  usesTargetNumberSuppression,
  suppressionTargetOptions,
  suppressionActionLabel,
  knownPointOptions,
  selectedKnownPoint,
  observerTargetDirection,
  filledFieldClass,
  requiredFieldClass,
  onOpenMapPicker,
}) {
  const showLocation = !isSuppressionFlow || immediateManualLocation;
  return (
    <div className="cff-observer-scroll">
      <div className="cff-observer-surface">
        <ObserverTransmission number="1" title="การระบุตัว">
          <div className="cff-observer-line cff-observer-line-two">
            <label className="cff-observer-field">
              <span className="field-label cff-label-required">เลือกศอย.</span>
              <select
                aria-required="true"
                aria-invalid={!form.destinationId}
                className={`select-field ${form.destinationId ? 'cff-select-filled' : ''} ${requiredFieldClass(form.destinationId)}`}
                value={form.destinationId}
                onChange={set('destinationId')}
              >
                <option value="">— เลือกศอย. —</option>
                {stations.map((station) => (
                  <option key={station.id} value={station.id}>
                    {station.callSign}{station.unitName ? ` · ${station.unitName}` : ''}
                  </option>
                ))}
              </select>
            </label>
            <ObserverReadout
              label="จาก ผตน."
              value={observerPartyLabel(selectedObserver)}
              tone={observerLocked ? 'is-locked' : ''}
            />
          </div>

          <div className={`cff-observer-line ${isAdjustFire ? 'cff-observer-line-two' : 'cff-observer-line-one'}`}>
            <ObserverReadout label="Warning Order" value={form.warningOrder} tone="is-command" />
            {isAdjustFire ? (
              <label className="cff-observer-field">
                <span className="field-label cff-label-required">ประเภทการปรับการยิง</span>
                <select
                  aria-required="true"
                  aria-invalid={!form.adjustFireMethod}
                  className={`select-field ${form.adjustFireMethod ? 'cff-select-filled' : ''} ${requiredFieldClass(form.adjustFireMethod)}`}
                  value={normalizeAdjustFireMethod(form.adjustFireMethod, { allowEmpty: true })}
                  onChange={(event) => setForm((current) => ({
                    ...current,
                    adjustFireMethod: normalizeAdjustFireMethod(event.target.value, { allowEmpty: true }),
                  }))}
                >
                  {OBSERVER_ADJUST_FIRE_METHOD_OPTIONS.map((option) => (
                    <option key={option.value || 'placeholder'} value={option.value} disabled={option.disabled}>{option.label}</option>
                  ))}
                </select>
              </label>
            ) : null}
          </div>

          {isSuppressionFlow ? (
            <div className="cff-observer-line cff-observer-line-two">
              <ObserverReadout label="ภารกิจ" value={suppressionActionLabel} />
              {isImmediateSuppression ? (
                <div className="cff-observer-field">
                  <div className="field-label">Target Input</div>
                  <button
                    type="button"
                    className={`cff-observer-cycle ${immediateTargetInputSelected ? 'is-selected' : ''}`}
                    onClick={toggleImmediateTargetInputMode}
                    aria-label="สลับ Target Input ยิงข่มฉับพลัน"
                    aria-pressed={immediateTargetInputSelected}
                  >
                    {immediateTargetInputLabel}
                  </button>
                </div>
              ) : (
                <ObserverSuppressionTargetSelect
                  form={form}
                  set={set}
                  options={suppressionTargetOptions}
                  requiredFieldClass={requiredFieldClass}
                />
              )}
            </div>
          ) : null}

          {isImmediateSuppression && immediateTargetNumber ? (
            <div className="cff-observer-line cff-observer-line-one">
              <ObserverSuppressionTargetSelect
                form={form}
                set={set}
                options={suppressionTargetOptions}
                requiredFieldClass={requiredFieldClass}
              />
            </div>
          ) : null}
        </ObserverTransmission>

        {showLocation ? (
          <ObserverTransmission
            number="2"
            title="พิกัดเป้าหมาย"
            actions={(
              <button
                type="button"
                onClick={onOpenMapPicker}
                className="cff-observer-map-picker-button"
              >
                <MapIcon aria-hidden="true" />
                <span>เลือกจากแผนที่</span>
              </button>
            )}
          >
            <ObserverLocationInputs
              form={form}
              setForm={setForm}
              set={set}
              knownPointOptions={knownPointOptions}
              selectedKnownPoint={selectedKnownPoint}
              observerTargetDirection={observerTargetDirection}
              filledFieldClass={filledFieldClass}
              requiredFieldClass={requiredFieldClass}
              selectedObserver={selectedObserver}
            />
          </ObserverTransmission>
        ) : null}

        {!isSuppressionFlow ? (
          <ObserverTransmission number="3" title="ลักษณะเป้าและวิธียิง">
            <div className="cff-observer-line cff-observer-line-one">
              <label className="cff-observer-field">
                <span className="field-label cff-label-required">Target Description</span>
                <input
                  aria-required="true"
                  aria-invalid={!form.targetDescription}
                  className={`input-field ${filledFieldClass(form.targetDescription)} ${requiredFieldClass(form.targetDescription)}`}
                  value={form.targetDescription}
                  onChange={set('targetDescription')}
                  placeholder="เช่น BTR-70, Infantry platoon in open"
                />
              </label>
            </div>
            <div className="cff-observer-line cff-observer-line-three">
              <label className="cff-observer-field">
                <span className="field-label">Size</span>
                <input className={`input-field ${filledFieldClass(form.size)}`} value={form.size} onChange={set('size')} placeholder="เช่น 200m × 100m" />
              </label>
              <label className="cff-observer-field">
                <span className="field-label">Projectile</span>
                <select className={`select-field ${filledFieldClass(form.projectile)}`} value={form.projectile} onChange={set('projectile')}>
                  <option value="">—</option>
                  {PROJECTILES.map((projectile) => (
                    <option key={projectile} value={projectile}>{formatProjectileLabel(projectile, { field: 'thai', includeEnglish: true })}</option>
                  ))}
                </select>
              </label>
              <label className="cff-observer-field">
                <span className="field-label">Fuze</span>
                <select className={`select-field ${filledFieldClass(form.fuze)}`} value={form.fuze} onChange={set('fuze')}>
                  <option value="">—</option>
                  {FUZE_TYPES.map((fuze) => <option key={fuze} value={fuze}>{formatFuzeLabel(fuze)}</option>)}
                </select>
              </label>
            </div>
            <div className="cff-observer-line cff-observer-line-three">
              <label className="cff-observer-field">
                <span className="field-label">Method of Control</span>
                <select className={`select-field ${filledFieldClass(form.methodOfControl)}`} value={form.methodOfControl} onChange={set('methodOfControl')}>
                  <option value="">—</option>
                  {METHOD_OF_CONTROL.map((method) => <option key={method}>{method}</option>)}
                </select>
              </label>
              <label className="cff-observer-field">
                <span className="field-label">Remarks</span>
                <input className={`input-field ${filledFieldClass(form.remarks)}`} value={form.remarks} onChange={set('remarks')} placeholder="เช่น NO ADJUST" />
              </label>
              <label className={`cff-observer-danger ${form.dangerClose ? 'is-selected' : ''}`}>
                <input type="checkbox" checked={form.dangerClose} onChange={setCheck('dangerClose')} />
                <span>DANGER CLOSE</span>
              </label>
            </div>
          </ObserverTransmission>
        ) : null}
      </div>
    </div>
  );
}

function ObserverSuppressionTargetSelect({ form, set, options, requiredFieldClass }) {
  return (
    <label className="cff-observer-field">
      <span className="field-label cff-label-required">หมายเลขเป้าหมาย</span>
      <select
        className={`select-field ${form.suppressionTargetRef ? 'cff-select-filled' : ''} ${requiredFieldClass(form.suppressionTargetRef)}`}
        value={form.suppressionTargetRef}
        onChange={set('suppressionTargetRef')}
      >
        <option value="">— เลือกหมายเลขเป้าหมาย —</option>
        {options.map((target) => (
          <option key={target.key} value={target.key}>
            {target.targetNumber}{target.description ? ` · ${target.description}` : ''}
          </option>
        ))}
      </select>
    </label>
  );
}

function ObserverLocationInputs({
  form,
  setForm,
  set,
  knownPointOptions,
  observerTargetDirection,
  filledFieldClass,
  requiredFieldClass,
  selectedObserver,
}) {
  return (
    <>
      <div className="cff-observer-location-toggle" role="group" aria-label="วิธีกำหนดที่ตั้งเป้าหมาย">
        {LOC_METHODS.map((method) => {
          const selected = form.locMethod === method.id;
          const label = method.id === 'shift' ? 'Shift From Known Point' : method.label;
          return (
            <button
              key={method.id}
              type="button"
              aria-pressed={selected}
              className={selected ? 'is-selected' : ''}
              onClick={() => setForm((current) => ({ ...current, locMethod: method.id }))}
            >
              {label}
            </button>
          );
        })}
      </div>

      {form.locMethod === 'grid' ? (
        <>
          <div className="cff-observer-line cff-observer-line-two">
            <label className="cff-observer-field">
              <span className="field-label cff-label-required">Easting</span>
              <GridCoordinateInput
                aria-required="true"
                aria-invalid={!form.gridEasting}
                className={`input-field cff-number-input ${filledFieldClass(form.gridEasting)} ${requiredFieldClass(form.gridEasting)}`}
                value={form.gridEasting}
                onValueChange={(value) => setForm((current) => ({ ...current, gridEasting: value }))}
                placeholder="เช่น 3485"
              />
            </label>
            <label className="cff-observer-field">
              <span className="field-label cff-label-required">Northing</span>
              <GridCoordinateInput
                aria-required="true"
                aria-invalid={!form.gridNorthing}
                className={`input-field cff-number-input ${filledFieldClass(form.gridNorthing)} ${requiredFieldClass(form.gridNorthing)}`}
                value={form.gridNorthing}
                onValueChange={(value) => setForm((current) => ({ ...current, gridNorthing: value }))}
                placeholder="เช่น 0032"
              />
            </label>
          </div>
          <div className="cff-observer-line cff-observer-line-two">
            <label className="cff-observer-field">
              <span className="field-label">Altitude</span>
              <input className={`input-field cff-number-input ${filledFieldClass(form.gridAltitude)}`} type="number" value={form.gridAltitude} onChange={set('gridAltitude')} placeholder="ไม่จำเป็น" />
            </label>
            <label className="cff-observer-field">
              <span className="field-label cff-label-required">DIR (ภต.)</span>
              <input
                className={`input-field cff-dir-output font-numeric ${filledFieldClass(observerTargetDirection)} ${requiredFieldClass(observerTargetDirection)}`}
                value={formatObserverTargetDirection(observerTargetDirection)}
                placeholder="รอพิกัด ผตน."
                readOnly
                aria-required="true"
                aria-invalid={observerTargetDirection == null}
              />
            </label>
          </div>
          {form.gridEasting && form.gridNorthing && observerTargetDirection == null ? (
            <div className="cff-inline-error" role="alert">ผตน. ต้องมีพิกัด Easting และ Northing ก่อนส่ง CFF</div>
          ) : null}
        </>
      ) : null}

      {form.locMethod === 'polar' ? (
        <>
          <div className="cff-observer-line cff-observer-line-two">
            <label className="cff-observer-field">
              <span className="field-label cff-label-required">Direction</span>
              <input className={`input-field cff-number-input ${filledFieldClass(form.polarDir)} ${requiredFieldClass(form.polarDir)}`} type="number" value={form.polarDir} onChange={set('polarDir')} placeholder="0–6399 มิล" min="0" max="6399" />
            </label>
            <label className="cff-observer-field">
              <span className="field-label cff-label-required">Range</span>
              <input className={`input-field cff-number-input ${filledFieldClass(form.polarDist)} ${requiredFieldClass(form.polarDist)}`} type="number" value={form.polarDist} onChange={set('polarDist')} placeholder="เช่น 1500" />
            </label>
          </div>
          <div className="cff-observer-line cff-observer-line-one">
            <ObserverPairedControl
              label="Vertical Shift"
              selectValue={form.polarUD}
              onSelectChange={set('polarUD')}
              selectOptions={[['U', 'UP'], ['D', 'DOWN']]}
              inputValue={form.polarUDVal}
              onInputChange={set('polarUDVal')}
              filledFieldClass={filledFieldClass}
            />
          </div>
          {selectedObserver?.easting == null || selectedObserver?.northing == null ? (
            <div className="cff-inline-error" role="alert">ผตน. ไม่มีพิกัดสำหรับคำนวณ Polar</div>
          ) : null}
        </>
      ) : null}

      {form.locMethod === 'shift' ? (
        <>
          <div className="cff-observer-line cff-observer-line-two">
            <label className="cff-observer-field">
              <span className="field-label cff-label-required">KNPT</span>
              <select className={`select-field ${filledFieldClass(form.shiftKP)} ${requiredFieldClass(form.shiftKP)}`} value={form.shiftKP} onChange={set('shiftKP')}>
                <option value="">{knownPointOptions.length ? 'เลือก KNPT' : 'ยังไม่มี KNPT'}</option>
                {knownPointOptions.map((point) => (
                  <option key={point.key} value={point.key}>{point.name} · {point.source === 'position' ? 'Chart' : 'CFF'}</option>
                ))}
              </select>
            </label>
            <label className="cff-observer-field">
              <span className="field-label cff-label-required">Observer Direction</span>
              <input className={`input-field cff-number-input font-numeric ${filledFieldClass(form.shiftDir)} ${requiredFieldClass(form.shiftDir)}`} type="number" value={form.shiftDir} onChange={set('shiftDir')} placeholder="0–6399 มิล" min="0" max="6399" />
            </label>
          </div>
          <div className="cff-observer-line cff-observer-line-three">
            <ObserverPairedControl label="L/R" selectValue={form.shiftLR} onSelectChange={set('shiftLR')} selectOptions={[['L', 'LEFT'], ['R', 'RIGHT']]} inputValue={form.shiftLRVal} onInputChange={set('shiftLRVal')} filledFieldClass={filledFieldClass} />
            <ObserverPairedControl label="Add/Drop" selectValue={form.shiftPlusMinus} onSelectChange={set('shiftPlusMinus')} selectOptions={[["+", 'ADD'], ["-", 'DROP']]} inputValue={form.shiftRangeVal} onInputChange={set('shiftRangeVal')} filledFieldClass={filledFieldClass} />
            <ObserverPairedControl label="U/D" selectValue={form.shiftUD} onSelectChange={set('shiftUD')} selectOptions={[['U', 'UP'], ['D', 'DOWN']]} inputValue={form.shiftUDVal} onInputChange={set('shiftUDVal')} filledFieldClass={filledFieldClass} />
          </div>
        </>
      ) : null}
    </>
  );
}

function ObserverPairedControl({ label, selectValue, onSelectChange, selectOptions, inputValue, onInputChange, filledFieldClass }) {
  return (
    <div className="cff-observer-field">
      <div className="field-label">{label}</div>
      <div className="cff-observer-paired-control">
        <select className={`select-field ${filledFieldClass(selectValue)}`} value={selectValue} onChange={onSelectChange}>
          <option value="">—</option>
          {selectOptions.map(([value, optionLabel]) => <option key={value} value={value}>{optionLabel}</option>)}
        </select>
        <input className={`input-field cff-number-input font-numeric ${filledFieldClass(inputValue)}`} type="number" value={inputValue} onChange={onInputChange} placeholder="เมตร" />
      </div>
    </div>
  );
}

function ObserverCffConfirm({
  form,
  selectedStation,
  selectedObserver,
  selectedKnownPoint,
  selectedSuppressionTarget,
  observerTargetDirection,
  submitting,
  onBack,
  onConfirm,
}) {
  const transmissions = buildObserverCffConfirmTransmissions({
    form,
    station: selectedStation,
    observer: selectedObserver,
    knownPoint: selectedKnownPoint,
    suppressionTarget: selectedSuppressionTarget,
    observerTargetDirection,
  });

  return (
    <div className="cff-observer-confirm">
      <div className="cff-observer-confirm-scroll">
        <div className="cff-observer-surface">
          {transmissions.map((transmission) => (
            <ObserverTransmission
              key={transmission.number}
              number={transmission.number}
              title={transmission.title}
            >
              <p className="cff-observer-confirm-text">{transmission.text}</p>
            </ObserverTransmission>
          ))}
        </div>
      </div>
      <div className="cff-observer-confirm-footer">
        <button type="button" className="btn-secondary" disabled={submitting} onClick={onBack}>ย้อนกลับ</button>
        <button type="button" className="btn-primary" disabled={submitting} onClick={onConfirm}>
          {submitting ? 'กำลังส่ง...' : 'ยืนยันส่ง CFF'}
        </button>
      </div>
    </div>
  );
}

function formatCommittedCffTarget(cff = {}) {
  if (cff.targetNumber) return cff.targetNumber;
  if (cff.locMethod === 'grid') {
    return [cff.gridEasting, cff.gridNorthing].filter((value) => value != null && value !== '').join(' ');
  }
  if (cff.locMethod === 'polar') return `ภต ${cff.polarDir ?? '—'} · ระยะ ${cff.polarDist ?? '—'}`;
  if (cff.locMethod === 'shift') return `Shift from ${cff.shiftKP || 'KNPT'}`;
  return cff.targetDescription || '';
}

function ConfirmRow({ label, value, danger = false }) {
  if (value == null || value === '' || value === false) return null;
  return (
    <div className="min-w-0">
      {label && <div className="text-fdc-muted text-label uppercase tracking-wide">{label}</div>}
      <div className={`font-numeric text-xs ${danger ? 'text-red-400 font-bold' : 'text-fdc-yellow-text'}`}>{String(value)}</div>
    </div>
  );
}

function ClearBlockButton({ onClick }) {
  return (
    <button
      type="button"
      className="cff-clear-block"
      onClick={onClick}
      title="ล้างค่าใน block นี้"
      aria-label="ล้างค่าใน block นี้"
    >
      ล้าง
    </button>
  );
}

function computePolarTarget(observer, dirMils, distM, ud, vertM) {
  if (observer?.easting == null || observer?.northing == null) return {};
  const target = rec(observer.easting, observer.northing, dirMils, distM);
  if (!target) return {};
  const obsAlt = observer.altitude || 0;
  const vertShift = ud === 'U' ? vertM : -vertM;
  return { targetEasting: target.easting, targetNorthing: target.northing, targetAltitude: obsAlt + vertShift };
}

function computeShiftTarget(knownPoint, dirMils, lr, lateralM, plusMinus, rangeM, ud, vertM) {
  if (knownPoint?.easting == null || knownPoint?.northing == null) return {};
  if (!Number.isFinite(Number(dirMils))) return {};
  let current = { easting: Number(knownPoint.easting), northing: Number(knownPoint.northing) };

  if (lateralM > 0) {
    const lateralDir = Number(dirMils) + (lr === 'R' ? 1600 : -1600);
    current = rec(current.easting, current.northing, lateralDir, lateralM) || current;
  }

  if (rangeM > 0) {
    const signedRange = plusMinus === '+' ? rangeM : -rangeM;
    current = rec(current.easting, current.northing, dirMils, signedRange) || current;
  }

  const vertShift = ud === 'U' ? vertM : -vertM;
  return {
    targetEasting: Number(current.easting.toFixed(4)),
    targetNorthing: Number(current.northing.toFixed(4)),
    targetAltitude: (knownPoint.altitude || 0) + vertShift,
  };
}

function buildPreview(form, station, observer, knownPoint = null, suppressionTarget = null, observerTargetDirection = null) {
  if (!station || !observer) return '';
  const lines = [];

  if (isSuppressionShortWarningOrder(form.warningOrder)) {
    lines.push(`${station.callSign} DE ${observer.callSign}, ยิงข่ม ${suppressionTarget?.targetNumber || '—'}`);
    return lines.join('\n');
  }
  if (isImmediateSuppressionWarningOrder(form.warningOrder)) {
    const targetLabel = form.immediateTargetInputMode === 'manual-location'
      ? formatSuppressionLocationSummary(form, knownPoint)
      : form.immediateTargetInputMode === 'target-number'
        ? suppressionTarget?.targetNumber || '—'
        : 'Target Input';
    lines.push(`${station.callSign} DE ${observer.callSign}, ยิงข่มฉับพลัน ${targetLabel}`);
    return lines.join('\n');
  }

  lines.push(`--- TRANSMISSION 1 ---`);
  lines.push(`${station.callSign} DE ${observer.callSign}, ${form.warningOrder}`);
  if (isAdjustFireWarningOrder(form.warningOrder)) {
    lines.push(`ประเภทการปรับการยิง: ${formatAdjustFireMethod(form.adjustFireMethod)}`);
  }

  lines.push(`--- TRANSMISSION 2 ---`);
  if (form.locMethod === 'grid' && form.gridEasting && form.gridNorthing) {
    lines.push(`GRID ${form.gridEasting} ${form.gridNorthing} (ภต ${formatObserverTargetDirection(observerTargetDirection)})${form.gridAltitude ? ` ALT ${form.gridAltitude}` : ''}`);
  } else if (form.locMethod === 'polar' && form.polarDir && form.polarDist) {
    lines.push(`POLAR: DIR ${form.polarDir} DIS ${form.polarDist}`);
    if (form.polarUDVal) lines.push(`${form.polarUD} ${form.polarUDVal}`);
  } else if (form.locMethod === 'shift' && form.shiftKP) {
    lines.push(`SHIFT ${knownPoint?.name || form.shiftKP}: DIR ${form.shiftDir || '—'}`);
    if (form.shiftLRVal) lines.push(`${form.shiftLR} ${form.shiftLRVal}`);
    if (form.shiftRangeVal) lines.push(`${form.shiftPlusMinus} ${form.shiftRangeVal}`);
    if (form.shiftUDVal) lines.push(`${form.shiftUD} ${form.shiftUDVal}`);
  }

  lines.push(`--- TRANSMISSION 3 ---`);
  lines.push(`${form.targetDescription}${form.size ? `, ${form.size}` : ''}`);
  lines.push(`${formatProjectileLabel(form.projectile, { field: 'thai' })}, FUZE ${formatFuzeLabel(form.fuze)}`);
  lines.push(form.methodOfControl);
  if (form.dangerClose) lines.push(`DANGER CLOSE`);
  if (form.remarks) lines.push(form.remarks);

  return lines.join('\n');
}

function formatSuppressionLocationSummary(form, knownPoint = null) {
  if (form.locMethod === 'polar') {
    return `POLAR ${form.polarDir || '—'} / ${form.polarDist || '—'}`;
  }
  if (form.locMethod === 'shift') {
    return `SHIFT ${knownPoint?.name || form.shiftKP || '—'} / ${form.shiftDir || '—'}`;
  }
  return `GRID ${form.gridEasting || '—'} ${form.gridNorthing || '—'}`;
}

function buildKnownPointOptions(scenario, missions) {
  const positionPoints = (scenario?.positions || [])
    .filter((position) => String(position.type || '').toUpperCase() === 'TARGET')
    .filter((position) => position.easting != null && position.northing != null)
    .map((position) => ({
      key: `position:${position.id}`,
      id: position.id,
      source: 'position',
      name: position.targetNumber || position.label || 'TARGET',
      easting: Number(position.easting),
      northing: Number(position.northing),
      altitude: position.altitude ?? 0,
    }));

  const missionPoints = (missions || [])
    .filter((mission) => mission.cff?.targetEasting != null && mission.cff?.targetNorthing != null)
    .map((mission) => ({
      key: `mission:${mission.id}`,
      id: mission.id,
      source: 'mission',
      name: missionDisplayName(mission) || mission.cff?.targetDescription || 'CFF TARGET',
      easting: Number(mission.cff.targetEasting),
      northing: Number(mission.cff.targetNorthing),
      altitude: mission.cff.targetAltitude ?? 0,
    }));

  return [...positionPoints, ...missionPoints];
}

function buildSuppressionTargetOptions(scenario, missions) {
  const positionTargets = (scenario?.positions || [])
    .filter((position) => String(position.type || '').toUpperCase() === 'TARGET')
    .filter((position) => position.easting != null && position.northing != null)
    .map((position) => {
      const targetNumber = position.targetNumber || position.label || '';
      if (!targetNumber) return null;
      return {
        key: `position:${position.id}`,
        id: position.id,
        source: 'position',
        targetNumber,
        label: position.label || targetNumber,
        description: position.label && position.label !== targetNumber ? position.label : '',
        easting: Number(position.easting),
        northing: Number(position.northing),
        altitude: position.altitude ?? 0,
      };
    })
    .filter(Boolean);

  const missionTargets = (missions || [])
    .filter((mission) => mission.cff?.targetEasting != null && mission.cff?.targetNorthing != null)
    .map((mission) => {
      const targetNumber = mission.targetNumber || mission.cff?.targetNumber || '';
      if (!targetNumber) return null;
      return {
        key: `mission:${mission.id}`,
        id: mission.id,
        source: 'mission',
        targetNumber,
        label: targetNumber,
        description: mission.cff?.targetDescription || '',
        easting: Number(mission.cff.targetEasting),
        northing: Number(mission.cff.targetNorthing),
        altitude: mission.cff.targetAltitude ?? 0,
      };
    })
    .filter(Boolean);

  return [...positionTargets, ...missionTargets];
}

function ShiftReadout({ label, value, compact = false }) {
  return (
    <div className="text-center">
      <div className="text-label font-bold uppercase tracking-widest text-fdc-muted/70">{label}</div>
      <div className={`mt-1 font-numeric font-bold text-fdc-yellow-text ${compact ? 'text-xs' : 'text-sm'}`}>{value}</div>
    </div>
  );
}
