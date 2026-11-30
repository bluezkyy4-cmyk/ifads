import React, { useEffect, useMemo, useRef, useState } from 'react';
import { GitFork, Trash2 } from 'lucide-react';
import api from '../../utils/api';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import useGunUserAssignments from '../../hooks/useGunUserAssignments';
import { gunAssignmentKey } from '../../utils/gunUserAssignments';
import {
  hasUnitDetailDraftChanges,
  reconcileUnitDetailRecord,
  unitDetailRecordSignature,
} from '../../utils/unitDetailDraft';
import {
  FIRST_GUN_PLATOON,
  SECOND_GUN_PLATOON,
  buildFiringUnitGunRows,
  computeBatteryMvv,
  serializeFiringUnitGunRows,
} from '../../utils/firingUnitGuns';
import GunUserAssignmentSelect from '../common/GunUserAssignmentSelect';
import Modal from '../common/Modal';

const DEFAULT_GUN_COUNT = 4;

function createEmptyForm() {
  return {
    callSign: '', unitName: '', shortName: '',
    azimuthOfLay: '', deflection: '',
    gunCount: DEFAULT_GUN_COUNT,
    gunMvvs: buildFiringUnitGunRows(DEFAULT_GUN_COUNT, []),
    sop: { primaryGun: 1 },
  };
}

function offsetMagnitude(value) {
  if (value === '' || value == null || !Number.isFinite(Number(value))) return '';
  return Math.abs(Number(value));
}

function offsetDirection(value, positiveLabel, negativeLabel) {
  const numeric = Number(value);
  return numeric < 0 || Object.is(numeric, -0) ? negativeLabel : positiveLabel;
}

function signedOffset(direction, magnitude, positiveDirection) {
  if (magnitude === '' || magnitude == null) {
    return direction === positiveDirection ? 0 : -0;
  }
  const value = Math.abs(Number(magnitude) || 0);
  return direction === positiveDirection ? value : -value;
}

function normalizePrimaryGun(value, gunCountOrRows) {
  const gunNumbers = Array.isArray(gunCountOrRows)
    ? gunCountOrRows.map((row) => Number(row?.gun)).filter((gun) => Number.isInteger(gun) && gun > 0)
    : Array.from({ length: Math.max(0, Number(gunCountOrRows) || 0) }, (_, index) => index + 1);
  const gun = Number(value) || 1;
  if (!gunNumbers.length) return 1;
  return gunNumbers.includes(gun) ? gun : gunNumbers[0];
}

function formatFourDigitValue(value) {
  if (value === '' || value == null) return '----';
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return '----';
  return String(Math.trunc(numeric)).padStart(4, '0');
}

function formatGunCount(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric <= 0) return 0;
  return Math.trunc(numeric);
}

function formatBatteryMvv(value) {
  if (value == null || !Number.isFinite(Number(value))) return '--';
  return Number(value).toFixed(1);
}

function buildFormFromUnit(unit) {
  const gunCount = Math.max(0, Math.min(24, Number(unit?.gunCount) || 0));
  return {
    callSign: unit?.callSign ?? '',
    unitName: unit?.unitName ?? '',
    shortName: unit?.shortName ?? '',
    azimuthOfLay: unit?.azimuthOfLay ?? '',
    deflection: unit?.deflection ?? '',
    gunCount,
    gunMvvs: buildFiringUnitGunRows(gunCount, unit?.gunMvvs),
    sop: {
      ...(unit?.sop && typeof unit.sop === 'object' ? unit.sop : {}),
      primaryGun: normalizePrimaryGun(unit?.sop?.primaryGun, buildFiringUnitGunRows(gunCount, unit?.gunMvvs)),
    },
  };
}

function GunLayoutGraphic({ guns, primaryGun }) {
  const points = useMemo(() => (Array.isArray(guns) ? guns : []).map((gun) => ({
    gun: Number(gun?.gun) || 0,
    range: Number(gun?.gun) === Number(primaryGun) ? 0 : Number(gun?.rangeOffset) || 0,
    lateral: Number(gun?.gun) === Number(primaryGun) ? 0 : Number(gun?.lateralOffset) || 0,
  })), [guns, primaryGun]);
  const maxOffset = Math.max(10, ...points.flatMap((point) => [Math.abs(point.range), Math.abs(point.lateral)]));
  const scale = 82 / maxOffset;
  const cx = 210;
  const cy = 128;

  return (
    <div className="unit-gun-layout" aria-label="แผนผังตำแหน่งปืนจากระยะลดและระยะเหลื่อม">
      <div className="unit-gun-layout-header">
        <span>Gun Layout</span>
      </div>
      <svg viewBox="0 0 420 240" role="img" aria-label="Top-down gun layout, AOL points upward">
        <line className="unit-gun-layout-axis" x1={cx} y1="24" x2={cx} y2="218" />
        <line className="unit-gun-layout-axis" x1="38" y1={cy} x2="382" y2={cy} />
        <line className="unit-gun-layout-aol" x1={cx} y1={cy} x2={cx} y2="30" />
        <polygon className="unit-gun-layout-aol" points={`${cx},20 ${cx - 7},34 ${cx + 7},34`} />
        <text className="unit-gun-layout-label" x={cx + 10} y="27">AOL</text>
        <text className="unit-gun-layout-label" x="42" y={cy - 8}>LEFT</text>
        <text className="unit-gun-layout-label" x="337" y={cy - 8}>RIGHT</text>
        {points.map((point) => {
          const x = cx - point.lateral * scale;
          const y = cy - point.range * scale;
          const primary = point.gun === Number(primaryGun);
          return (
            <g key={point.gun} transform={`translate(${x} ${y})`} className={primary ? 'is-primary' : ''}>
              <circle className="unit-gun-layout-point" r={primary ? 12 : 10} />
              <line className="unit-gun-layout-barrel" x1="0" y1="-8" x2="0" y2="-18" />
              <text className="unit-gun-layout-number" textAnchor="middle" y="4">{point.gun}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export default function FiringUnitManager({
  scenarioId,
  scenario,
  units,
  onUpdate,
  detailOnly = false,
  initialSelectedId = null,
  onConfirm = null,
  onDirtyChange = null,
}) {
  const { user } = useAuth();
  const safeUnits = Array.isArray(units) ? units : [];
  const initialUnit = safeUnits.find((unit) => String(unit.id) === String(initialSelectedId || '')) || null;
  const initialForm = initialUnit ? buildFormFromUnit(initialUnit) : createEmptyForm();
  const [form, setForm] = useState(() => initialForm);
  const [selectedId, setSelectedId] = useState(() => initialUnit?.id || null);
  const [mode, setMode] = useState(() => initialUnit ? 'view' : 'empty');
  const [saving, setSaving] = useState(false);
  const [splitOpen, setSplitOpen] = useState(false);
  const [splitting, setSplitting] = useState(false);
  const [splitOwnerCandidates, setSplitOwnerCandidates] = useState([]);
  const [splitOwners, setSplitOwners] = useState({
    [FIRST_GUN_PLATOON]: [],
    [SECOND_GUN_PLATOON]: [],
  });
  const [splitOwnersLoading, setSplitOwnersLoading] = useState(false);
  const [splitOwnersError, setSplitOwnersError] = useState('');
  const [sourceMissing, setSourceMissing] = useState(false);
  const selectedUnitSignatureRef = useRef(unitDetailRecordSignature(initialUnit));
  const baselineFormRef = useRef(initialForm);
  const createReturnIdRef = useRef(null);
  const gunUserAssignments = useGunUserAssignments({ scenarioId, enabled: Boolean(scenarioId) });
  const canAssignGunUsers = ['ADMIN', 'FDO', 'COMPUTER'].includes(user?.role) && gunUserAssignments.canAssign;
  const editable = mode === 'edit' || mode === 'create';
  const dirty = hasUnitDetailDraftChanges(mode, form, baselineFormRef.current);

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  function selectRecord(u) {
    if (editable && String(selectedId || '') === String(u.id)) return;
    if (hasUnitDetailDraftChanges(mode, form, baselineFormRef.current)
      && !confirm('ทิ้งข้อมูลหน่วยยิงที่ยังไม่ได้บันทึกหรือไม่?')) return;
    const latest = safeUnits.find((item) => String(item.id) === String(u.id)) || u;
    const nextForm = buildFormFromUnit(latest);
    selectedUnitSignatureRef.current = unitDetailRecordSignature(latest);
    baselineFormRef.current = nextForm;
    setSelectedId(latest.id);
    setForm(nextForm);
    setMode('view');
    setSourceMissing(false);
    createReturnIdRef.current = null;
  }

  useEffect(() => {
    if (!initialSelectedId || String(selectedId || '') === String(initialSelectedId)) return;
    const unit = safeUnits.find((item) => String(item.id) === String(initialSelectedId));
    if (unit) selectRecord(unit);
  }, [initialSelectedId, safeUnits]);

  useEffect(() => {
    const result = reconcileUnitDetailRecord({
      mode,
      selectedId,
      records: safeUnits,
      acceptedSignature: selectedUnitSignatureRef.current,
    });
    if (result.type === 'preserve') {
      setSourceMissing(Boolean(result.missing));
      return;
    }
    if (result.type === 'reset') {
      selectedUnitSignatureRef.current = '';
      baselineFormRef.current = createEmptyForm();
      setSelectedId(null);
      setForm(createEmptyForm());
      setMode('empty');
      setSourceMissing(false);
      return;
    }
    if (result.type === 'sync') {
      const nextForm = buildFormFromUnit(result.record);
      selectedUnitSignatureRef.current = result.signature;
      baselineFormRef.current = nextForm;
      setForm(nextForm);
    }
    setSourceMissing(false);
  }, [mode, selectedId, safeUnits]);

  function beginCreate() {
    if (hasUnitDetailDraftChanges(mode, form, baselineFormRef.current)
      && !confirm('ทิ้งข้อมูลหน่วยยิงที่ยังไม่ได้บันทึกหรือไม่?')) return;
    createReturnIdRef.current = selectedId;
    selectedUnitSignatureRef.current = '';
    const nextForm = createEmptyForm();
    baselineFormRef.current = nextForm;
    setSelectedId(null);
    setForm(nextForm);
    setMode('create');
    setSourceMissing(false);
  }

  function beginEdit(event) {
    event?.preventDefault();
    event?.stopPropagation();
    if (!selectedId) return;
    const latest = safeUnits.find((unit) => String(unit.id) === String(selectedId));
    if (!latest) return;
    const nextForm = buildFormFromUnit(latest);
    selectedUnitSignatureRef.current = unitDetailRecordSignature(latest);
    baselineFormRef.current = nextForm;
    setForm(nextForm);
    setMode('edit');
    setSourceMissing(false);
  }

  function cancelAction() {
    if (mode === 'create' && createReturnIdRef.current) {
      const previous = safeUnits.find((unit) => String(unit.id) === String(createReturnIdRef.current));
      createReturnIdRef.current = null;
      if (previous) {
        const nextForm = buildFormFromUnit(previous);
        selectedUnitSignatureRef.current = unitDetailRecordSignature(previous);
        baselineFormRef.current = nextForm;
        setSelectedId(previous.id);
        setForm(nextForm);
        setMode('view');
        setSourceMissing(false);
        return;
      }
    }
    if (selectedId) {
      const latest = safeUnits.find((unit) => String(unit.id) === String(selectedId));
      if (latest) {
        const nextForm = buildFormFromUnit(latest);
        selectedUnitSignatureRef.current = unitDetailRecordSignature(latest);
        baselineFormRef.current = nextForm;
        setForm(nextForm);
        setMode('view');
        setSourceMissing(false);
        return;
      }
    }
    selectedUnitSignatureRef.current = '';
    baselineFormRef.current = createEmptyForm();
    setSelectedId(null);
    setForm(createEmptyForm());
    setMode('empty');
    setSourceMissing(false);
  }

  function handleGunCountChange(value) {
    const count = value === '' ? '' : Math.max(0, Math.min(24, Number(value) || 0));
    const newMvvs = count === '' ? [] : buildFiringUnitGunRows(count, form.gunMvvs);
    setForm((f) => ({
      ...f,
      gunCount: value === '' ? '' : count,
      gunMvvs: newMvvs,
      sop: {
        ...(f.sop && typeof f.sop === 'object' ? f.sop : {}),
        primaryGun: normalizePrimaryGun(f.sop?.primaryGun, newMvvs),
      },
    }));
  }

  function handlePrimaryGunChange(value) {
    const primaryGun = normalizePrimaryGun(value, form.gunMvvs);
    setForm((f) => ({
      ...f,
      sop: {
        ...(f.sop && typeof f.sop === 'object' ? f.sop : {}),
        primaryGun,
      },
      gunMvvs: f.gunMvvs.map((g) => (
        Number(g.gun) === primaryGun ? { ...g, rangeOffset: 0, lateralOffset: 0 } : g
      )),
    }));
  }

  function handleGunMvvChange(index, value) {
    setForm((f) => {
      const next = [...f.gunMvvs];
      next[index] = { ...next[index], mvv: value };
      return { ...f, gunMvvs: next };
    });
  }

  function handleGunRangeOffsetChange(index, value) {
    setForm((f) => {
      const next = [...f.gunMvvs];
      next[index] = { ...next[index], rangeOffset: value };
      return { ...f, gunMvvs: next };
    });
  }

  function handleGunLateralOffsetChange(index, value) {
    setForm((f) => {
      const next = [...f.gunMvvs];
      next[index] = { ...next[index], lateralOffset: value };
      return { ...f, gunMvvs: next };
    });
  }

  function handleGunPlatoonChange(index, platoon) {
    if (platoon !== FIRST_GUN_PLATOON && platoon !== SECOND_GUN_PLATOON) return;
    setForm((f) => {
      const next = [...f.gunMvvs];
      next[index] = { ...next[index], platoon };
      return { ...f, gunMvvs: next };
    });
  }

  async function handleSave(event) {
    event?.preventDefault();
    event?.stopPropagation();
    if (sourceMissing) {
      toast.error('หน่วยยิงนี้ถูกลบจากระบบแล้ว กรุณายกเลิกเพื่อโหลดข้อมูลล่าสุด');
      return;
    }
    if (!form.callSign.trim() || !form.unitName.trim()) { toast.error('กรอก Call Sign และชื่อหน่วย'); return; }
    const nextGunCount = Math.max(0, Number(form.gunCount) || 0);
    const outOfRangeAssignments = mode === 'edit' && selectedId
      ? gunUserAssignments.assignments.filter((assignment) => (
          String(assignment.firingUnitId) === String(selectedId)
          && Number(assignment.gunNumber) > nextGunCount
        ))
      : [];
    if (outOfRangeAssignments.length) {
      toast.error(`ปลดหรือย้าย Gun User ของปืน ${outOfRangeAssignments.map((assignment) => assignment.gunNumber).join(', ')} ก่อนลดจำนวนปืน`);
      return;
    }
    setSaving(true);
    try {
      const primaryGun = normalizePrimaryGun(form.sop?.primaryGun, form.gunMvvs);
      const parsedMvvs = serializeFiringUnitGunRows(form.gunMvvs, primaryGun);
      const payload = {
        ...form,
        gunCount: form.gunCount === '' ? null : Number(form.gunCount),
        gunMvvs: parsedMvvs.length > 0 ? parsedMvvs : null,
        sop: {
          ...(form.sop && typeof form.sop === 'object' ? form.sop : {}),
          primaryGun,
        },
      };
      let saved;
      if (mode === 'edit' && selectedId) {
        const { data } = await api.put(`/firing-units/${selectedId}`, payload);
        saved = data;
        onUpdate(safeUnits.map((u) => (u.id === selectedId ? data : u)));
        toast.success('แก้ไขแล้ว');
      } else {
        const { data } = await api.post(`/scenarios/${scenarioId}/firing-units`, payload);
        saved = data;
        onUpdate([...safeUnits, data]);
        toast.success('เพิ่มหน่วยยิงแล้ว');
      }
      const nextForm = buildFormFromUnit(saved);
      selectedUnitSignatureRef.current = unitDetailRecordSignature(saved);
      baselineFormRef.current = nextForm;
      setSelectedId(saved.id);
      setForm(nextForm);
      setMode('view');
      setSourceMissing(false);
      createReturnIdRef.current = null;
      return saved;
    } catch (err) {
      toast.error(err.response?.data?.error || 'บันทึกไม่ได้');
      return null;
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirm(event) {
    event?.preventDefault();
    event?.stopPropagation();
    if (!onConfirm || saving || sourceMissing || !selectedId) return;
    let confirmedUnit = safeUnits.find((unit) => String(unit.id) === String(selectedId)) || null;
    if (editable) confirmedUnit = await handleSave(event);
    if (confirmedUnit) onConfirm(confirmedUnit);
  }

  async function handleDelete(id) {
    const target = safeUnits.find((unit) => String(unit.id) === String(id));
    const splitLocked = Boolean(target?.parentFiringUnitId || safeUnits.some((unit) => String(unit.parentFiringUnitId || '') === String(id)));
    if (splitLocked) {
      toast.error('หน่วยยิงที่อยู่ในชุดแยกหมวดยังลบไม่ได้');
      return;
    }
    const assignedCount = gunUserAssignments.assignments.filter((assignment) => String(assignment.firingUnitId) === String(id)).length;
    const confirmation = assignedCount
      ? `ลบหน่วยยิงนี้และปลด Gun User ${assignedCount} คนหรือไม่?`
      : 'ลบหน่วยยิงนี้?';
    if (!confirm(confirmation)) return;
    try {
      await api.delete(`/firing-units/${id}`);
      onUpdate(safeUnits.filter((u) => u.id !== id));
      if (String(selectedId || '') === String(id)) {
        selectedUnitSignatureRef.current = '';
        baselineFormRef.current = createEmptyForm();
        setSelectedId(null);
        setForm(createEmptyForm());
        setMode('empty');
        setSourceMissing(false);
      }
      toast.success('ลบแล้ว');
    } catch (err) {
      toast.error(err.response?.data?.error || 'ลบไม่ได้');
    }
  }

  async function openSplitModal() {
    if (!selectedId || splitOwnersLoading || splitting) return;
    const sourceUnit = safeUnits.find((unit) => String(unit.id) === String(selectedId));
    if (!sourceUnit) return;
    const scenarioStations = Array.isArray(scenario?.fireStations) ? scenario.fireStations : [];
    const sourceStation = scenarioStations.find((station) => (
      String(station.id) === String(sourceUnit.fireStationId || '')
    )) || null;
    const children = safeUnits.filter((unit) => (
      String(unit.parentFiringUnitId || '') === String(sourceUnit.id)
    ));
    const defaultOwners = (platoonKey) => {
      const child = children.find((unit) => unit.platoonKey === platoonKey) || null;
      const childStation = child?.fireStationId && String(child.fireStationId) !== String(sourceStation?.id || '')
        ? scenarioStations.find((station) => String(station.id) === String(child.fireStationId)) || null
        : null;
      const ownerIds = childStation?.ownerUserIds?.length
        ? childStation.ownerUserIds
        : sourceStation?.ownerUserIds || [];
      return [...new Set(ownerIds.map((id) => String(id || '')).filter(Boolean))];
    };
    setSplitOwners({
      [FIRST_GUN_PLATOON]: defaultOwners(FIRST_GUN_PLATOON),
      [SECOND_GUN_PLATOON]: defaultOwners(SECOND_GUN_PLATOON),
    });
    setSplitOwnersError('');
    setSplitOpen(true);
    setSplitOwnersLoading(true);
    try {
      const { data } = await api.get(`/scenarios/${scenarioId}/station-owner-candidates`);
      setSplitOwnerCandidates(Array.isArray(data) ? data : []);
    } catch (error) {
      const message = error.response?.data?.error || 'โหลดรายชื่อเจ้าหน้าที่ FDC ไม่ได้';
      setSplitOwnersError(message);
      toast.error(message);
    } finally {
      setSplitOwnersLoading(false);
    }
  }

  function toggleSplitOwner(platoonKey, userId) {
    const normalizedId = String(userId || '');
    if (!normalizedId) return;
    setSplitOwners((current) => {
      const selected = new Set(current[platoonKey] || []);
      if (selected.has(normalizedId)) selected.delete(normalizedId);
      else selected.add(normalizedId);
      return { ...current, [platoonKey]: [...selected] };
    });
  }

  async function handleSplitConfirm() {
    if (!selectedId || splitting) return;
    if (!splitOwners[FIRST_GUN_PLATOON]?.length || !splitOwners[SECOND_GUN_PLATOON]?.length) {
      toast.error('เลือกเจ้าหน้าที่ FDC ให้ครบทั้ง มว.1 และ มว.2');
      return;
    }
    setSplitting(true);
    try {
      const { data } = await api.post(`/firing-units/${selectedId}/split-platoons`, {
        stations: [
          { platoonKey: FIRST_GUN_PLATOON, ownerUserIds: splitOwners[FIRST_GUN_PLATOON] },
          { platoonKey: SECOND_GUN_PLATOON, ownerUserIds: splitOwners[SECOND_GUN_PLATOON] },
        ],
      });
      const createdUnits = Array.isArray(data?.units) ? data.units : [];
      if (createdUnits.length !== 2) throw new Error('ข้อมูลหน่วยหมวดไม่ครบ');
      const createdIds = new Set(createdUnits.map((unit) => String(unit.id)));
      const nextUnits = [
        ...safeUnits.filter((unit) => !createdIds.has(String(unit.id))),
        ...createdUnits,
      ];
      onUpdate(nextUnits);
      setSplitOpen(false);
      selectRecord(createdUnits[0]);
      toast.success(data?.alreadySplit ? 'ตั้งค่า FDC ของ มว.1 และ มว.2 แล้ว' : 'แยกหน่วยยิงและ FDC เป็น มว.1 / มว.2 แล้ว');
    } catch (error) {
      toast.error(error.response?.data?.error || error.message || 'แยกหมวดปืนไม่ได้');
    } finally {
      setSplitting(false);
    }
  }

  const gunCount = Number(form.gunCount) || 0;
  const primaryGun = normalizePrimaryGun(form.sop?.primaryGun, form.gunMvvs);
  const selectedUnit = safeUnits.find((unit) => String(unit.id) === String(selectedId || '')) || null;
  const selectedUnitChildren = selectedUnit
    ? safeUnits.filter((unit) => String(unit.parentFiringUnitId || '') === String(selectedUnit.id))
    : [];
  const selectedParent = selectedUnit?.parentFiringUnitId
    ? safeUnits.find((unit) => String(unit.id) === String(selectedUnit.parentFiringUnitId)) || null
    : null;
  const scenarioStations = Array.isArray(scenario?.fireStations) ? scenario.fireStations : [];
  const selectedUnitStation = selectedUnit?.fireStationId
    ? scenarioStations.find((station) => String(station.id) === String(selectedUnit.fireStationId)) || null
    : null;
  const assignmentFiringUnitId = selectedParent?.id || selectedUnit?.parentFiringUnitId || selectedId || '';
  const splitMembershipLocked = Boolean(selectedUnit?.parentFiringUnitId || selectedUnitChildren.length);
  const splitPreviewRows = selectedUnit && !selectedUnit.parentFiringUnitId
    ? buildFiringUnitGunRows(selectedUnit.gunCount, selectedUnit.gunMvvs)
    : [];
  const firstPlatoonGuns = splitPreviewRows.filter((row) => row.platoon === FIRST_GUN_PLATOON).map((row) => row.gun);
  const secondPlatoonGuns = splitPreviewRows.filter((row) => row.platoon === SECOND_GUN_PLATOON).map((row) => row.gun);
  const firstPlatoonUnit = selectedUnitChildren.find((unit) => unit.platoonKey === FIRST_GUN_PLATOON) || null;
  const secondPlatoonUnit = selectedUnitChildren.find((unit) => unit.platoonKey === SECOND_GUN_PLATOON) || null;
  const childStationIds = [firstPlatoonUnit?.fireStationId, secondPlatoonUnit?.fireStationId]
    .map((id) => String(id || '').trim())
    .filter(Boolean);
  const splitFdcComplete = Boolean(
    firstPlatoonUnit
    && secondPlatoonUnit
    && childStationIds.length === 2
    && new Set(childStationIds).size === 2
    && childStationIds.every((id) => id !== String(selectedUnit?.fireStationId || ''))
  );
  const canManagePlatoonFdc = ['ADMIN', 'FDO'].includes(String(user?.role || '').toUpperCase());
  const canSplit = Boolean(
    selectedUnit
    && !selectedUnit.parentFiringUnitId
    && selectedUnit.fireStationId
    && firstPlatoonGuns.length
    && secondPlatoonGuns.length
    && !splitFdcComplete
    && canManagePlatoonFdc
  );
  const orderedUnits = useMemo(() => {
    const roots = safeUnits.filter((unit) => !unit.parentFiringUnitId);
    const ordered = roots.flatMap((root) => [
      root,
      ...safeUnits
        .filter((unit) => String(unit.parentFiringUnitId || '') === String(root.id))
        .sort((left, right) => String(left.platoonKey || '').localeCompare(String(right.platoonKey || ''))),
    ]);
    const included = new Set(ordered.map((unit) => String(unit.id)));
    return [...ordered, ...safeUnits.filter((unit) => !included.has(String(unit.id)))];
  }, [safeUnits]);

  return (
    <div className={`unit-manager-layout unit-manager-layout-firing ${detailOnly ? 'is-detail-only' : ''}`}>
      {!detailOnly && <div className="unit-manager-list-pane">
        <div className="unit-manager-pane-heading"><span>รายการหน่วยยิง</span><strong>{safeUnits.length}</strong></div>
        <div className="unit-manager-list">
          {safeUnits.length === 0 && <div className="unit-manager-empty-list">ยังไม่มีหน่วยยิง</div>}
          {orderedUnits.map((u) => {
            const unitBatteryMvv = computeBatteryMvv(u.gunMvvs, u.gunCount);
            const isPlatoonUnit = Boolean(u.parentFiringUnitId);
            const hasPlatoonUnits = safeUnits.some((candidate) => String(candidate.parentFiringUnitId || '') === String(u.id));
            return (
              <div
                key={u.id}
                className={`unit-manager-row ${String(selectedId || '') === String(u.id) ? 'is-selected' : ''} ${isPlatoonUnit ? 'is-platoon-unit' : ''}`}
                role="button"
                tabIndex={0}
                aria-pressed={String(selectedId || '') === String(u.id)}
                onClick={() => selectRecord(u)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    selectRecord(u);
                  }
                }}
              >
                <div className="unit-manager-row-main unit-firing-record" title={`${u.unitName || ''} ${u.callSign || ''}${u.shortName ? ` [${u.shortName}]` : ''}`.trim()}>
                  <div className="unit-firing-record-line unit-firing-record-title">
                    <span className="unit-firing-call-sign">{u.unitName}</span>
                    <span>{u.callSign}</span>
                    {u.shortName && <span className="unit-firing-short-name">[{u.shortName}]</span>}
                    {isPlatoonUnit && <span className="unit-firing-platoon-tag">{u.platoonKey === FIRST_GUN_PLATOON ? 'มว.1' : 'มว.2'}</span>}
                    {hasPlatoonUnits && <span className="unit-firing-split-tag">2 หมวด</span>}
                  </div>
                  <div className="unit-firing-record-line unit-firing-record-meta">
                    <span className="unit-firing-record-token">AZ <span className="unit-firing-record-value">{formatFourDigitValue(u.azimuthOfLay)}</span></span>
                    <span className="unit-firing-record-separator">/</span>
                    <span className="unit-firing-record-token">DF <span className="unit-firing-record-value">{formatFourDigitValue(u.deflection)}</span></span>
                    <span className="unit-firing-record-separator">/</span>
                    <span className="unit-firing-record-token"><span className="unit-firing-record-value">{formatGunCount(u.gunCount)}</span> GUNS</span>
                    <span className="unit-firing-record-separator">/</span>
                    <span className="unit-firing-record-token">MVV <span className="unit-firing-record-value">{formatBatteryMvv(unitBatteryMvv)}</span></span>
                  </div>
                </div>
                <button type="button" className="unit-manager-delete-button" disabled={isPlatoonUnit || hasPlatoonUnits} onClick={(event) => { event.stopPropagation(); handleDelete(u.id); }} aria-label={`ลบหน่วยยิง ${u.callSign}`} title={isPlatoonUnit || hasPlatoonUnits ? 'หน่วยในชุดแยกหมวดยังลบไม่ได้' : 'ลบ'}>
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
        <div className="unit-manager-list-footer">
          <button type="button" className="btn-primary unit-manager-add-button" onClick={beginCreate}>เพิ่มหน่วยยิง</button>
        </div>
      </div>}

      <div className={`unit-manager-form-pane ${!editable ? 'is-read-only' : ''}`}>
        {mode === 'empty' ? (
          <div className="unit-manager-detail-empty"><strong>เลือกหน่วยยิง</strong><span>เลือกรายการทางซ้ายเพื่อดูรายละเอียด</span></div>
        ) : (
        <form onSubmit={(event) => event.preventDefault()} className="unit-manager-detail-form">
          <div className="unit-manager-form-scroll space-y-2">
          <div className="unit-manager-form-title">{mode === 'create' ? 'เพิ่มหน่วยยิงใหม่' : 'รายละเอียดหน่วยยิง'}</div>
          {sourceMissing && <div className="border border-red-500/60 bg-red-950/30 px-3 py-2 text-detail text-red-200">หน่วยยิงนี้ถูกลบจากระบบแล้ว กรุณายกเลิกเพื่อโหลดข้อมูลล่าสุด</div>}
          {selectedParent && (
            <div className="unit-platoon-parent-cue">
              <GitFork size={17} aria-hidden="true" />
              <span>
                {selectedUnit?.platoonKey === FIRST_GUN_PLATOON ? 'มว.1' : 'มว.2'} จาก <strong>{selectedParent.shortName || selectedParent.unitName || selectedParent.callSign}</strong>
                {selectedUnitStation && <> · FDC <strong>{selectedUnitStation.callSign}</strong></>}
                {' · '}Gun User ผูกตามเลขปืนเดิม
              </span>
            </div>
          )}
          {selectedUnit?.parentFiringUnitId && !selectedUnit?.activeFiringPointId && (
            <div className="unit-platoon-fp-warning">ยังไม่มี Active Firing Point · ต้องกำหนด FP ก่อนออกคำสั่งยิง</div>
          )}
          <div className="unit-firing-identity-grid">
            <div>
              <label className="field-label">Call Sign *</label>
              <input className="input-field text-xs" value={form.callSign} readOnly={!editable} onChange={(e) => setForm((f) => ({ ...f, callSign: e.target.value }))} placeholder="BRAVO, ALPHA" />
            </div>
            <div>
              <label className="field-label">ชื่อหน่วย *</label>
              <input className="input-field text-xs" value={form.unitName} readOnly={!editable} onChange={(e) => setForm((f) => ({ ...f, unitName: e.target.value }))} placeholder="แบตเตอรี่ ข / ร้อย บ." />
            </div>
            <div>
              <label className="field-label">นามหน่วยแบบย่อ</label>
              <input className="input-field text-xs" value={form.shortName} readOnly={!editable} onChange={(e) => setForm((f) => ({ ...f, shortName: e.target.value }))} placeholder="บจ.1 / A-1" />
            </div>
            <div>
              <label className="field-label">Azimuth Of Lay</label>
              <input className="input-field text-xs" type="number" value={form.azimuthOfLay} readOnly={!editable} onChange={(e) => setForm((f) => ({ ...f, azimuthOfLay: e.target.value }))} placeholder="3200" />
            </div>
            <div>
              <label className="field-label">Deflection</label>
              <input className="input-field text-xs" type="number" value={form.deflection} readOnly={!editable} onChange={(e) => setForm((f) => ({ ...f, deflection: e.target.value }))} placeholder="3200" />
            </div>
          </div>
          <div className="unit-gun-config-row">
            <label className="unit-gun-config-field">
              <span className="field-label">จำนวนกระบอก</span>
              <input
                className="input-field unit-gun-count-input text-xs text-center"
                type="number"
                min="0"
                max="24"
                value={form.gunCount}
                readOnly={!editable || Boolean(selectedUnit?.parentFiringUnitId)}
                onChange={(e) => handleGunCountChange(e.target.value)}
                placeholder="4"
              />
            </label>
            {gunCount > 0 && (
              <label className="unit-gun-config-field">
                <span className="field-label">เลือกปืนหลัก</span>
                <select
                  className="input-field text-xs"
                  value={primaryGun}
                  disabled={!editable}
                  onChange={(e) => handlePrimaryGunChange(e.target.value)}
                  title="เลือกปืนหลัก พิกัด Firing Unit จะถือเป็นตำแหน่งปืนนี้"
                >
                  {form.gunMvvs.map((row) => Number(row.gun)).filter(Boolean).map((gun) => (
                    <option key={gun} value={gun}>#{gun}</option>
                  ))}
                </select>
              </label>
            )}
          </div>

          {gunCount > 0 && (
            <section className="unit-gun-surface" aria-label="Gun Layout และรายละเอียดปืนรายกระบอก">
              <GunLayoutGraphic guns={form.gunMvvs} primaryGun={primaryGun} />
              <div className="unit-gun-grid" role="table" aria-label="รายละเอียดปืนรายกระบอก">
                <div className="unit-gun-row unit-gun-header-row" role="row">
                  <span role="columnheader">ปืน</span>
                  <span role="columnheader">ตร.</span>
                  <span role="columnheader">ระยะลดเหลื่อม</span>
                  <span role="columnheader">มว.ปืน</span>
                  <span role="columnheader">Gun User</span>
                </div>
                {form.gunMvvs.map((g, i) => {
                  const isPrimaryGun = Number(g.gun) === primaryGun;
                  const rangeOffset = isPrimaryGun ? 0 : g.rangeOffset;
                  const lateralOffset = isPrimaryGun ? 0 : g.lateralOffset;
                  const rangeDirection = offsetDirection(rangeOffset, 'front', 'rear');
                  const lateralDirection = offsetDirection(lateralOffset, 'left', 'right');
                  const isFirstPlatoon = g.platoon === FIRST_GUN_PLATOON;
                  const assignment = assignmentFiringUnitId
                    ? gunUserAssignments.assignmentsByGun.get(gunAssignmentKey(assignmentFiringUnitId, g.gun)) || null
                    : null;
                  const assignmentBusy = gunUserAssignments.busyKey === gunAssignmentKey(assignmentFiringUnitId, g.gun);
                  return (
                    <div key={g.gun} className={`unit-gun-row ${isPrimaryGun ? 'is-primary' : ''}`} role="row">
                      <div className="unit-gun-label" role="cell">
                        <strong>#{g.gun}</strong>
                        {isPrimaryGun && <span className="unit-primary-gun-tag">ปืนหลัก</span>}
                      </div>
                      <div className="unit-gun-field unit-gun-mvv-field" role="cell">
                        <label className="sr-only" htmlFor={`unit-gun-mvv-${g.gun}`}>ตร. ปืน #{g.gun}</label>
                        <input
                          id={`unit-gun-mvv-${g.gun}`}
                          className="input-field text-xs text-center w-full font-numeric"
                          type="number"
                          step="0.1"
                          value={g.mvv}
                          readOnly={!editable}
                          onChange={(e) => handleGunMvvChange(i, e.target.value)}
                          title="ตร. (MVV m/s) — ช่องว่างมีค่าเท่ากับ 0"
                        />
                      </div>
                      <div className="unit-gun-offset-pair" role="cell">
                        <div className="unit-gun-offset-axis">
                          <button
                            type="button"
                            className={`unit-direction-toggle unit-direction-${rangeDirection}`}
                            disabled={!editable || isPrimaryGun}
                            onClick={() => {
                              const nextDirection = rangeDirection === 'front' ? 'rear' : 'front';
                              handleGunRangeOffsetChange(i, signedOffset(nextDirection, offsetMagnitude(g.rangeOffset), 'front'));
                            }}
                            title="ทิศทางหน้า/หลังจากปืนหลักตามแนว AOL"
                          >
                            {rangeDirection === 'front' ? 'หน้า' : 'หลัง'}
                          </button>
                          <div className="unit-gun-field unit-gun-offset-field">
                            <label className="sr-only" htmlFor={`unit-gun-range-${g.gun}`}>ระยะหน้า/หลัง ปืน #{g.gun}</label>
                            <input
                              id={`unit-gun-range-${g.gun}`}
                              className="input-field text-xs text-center w-full font-numeric"
                              type="number"
                              min="0"
                              step="1"
                              value={offsetMagnitude(rangeOffset)}
                              disabled={!editable || isPrimaryGun}
                              onChange={(e) => handleGunRangeOffsetChange(i, signedOffset(rangeDirection, e.target.value, 'front'))}
                              placeholder="0"
                              title="ระยะหน้า/หลังจากปืนหลักตามแนว AOL (m)"
                            />
                          </div>
                        </div>
                        <div className="unit-gun-offset-axis">
                          <button
                            type="button"
                            className={`unit-direction-toggle unit-direction-${lateralDirection}`}
                            disabled={!editable || isPrimaryGun}
                            onClick={() => {
                              const nextDirection = lateralDirection === 'left' ? 'right' : 'left';
                              handleGunLateralOffsetChange(i, signedOffset(nextDirection, offsetMagnitude(g.lateralOffset), 'left'));
                            }}
                            title="ทิศทางซ้าย/ขวาจากปืนหลัก ตั้งฉากกับแนว AOL"
                          >
                            {lateralDirection === 'left' ? 'ซ้าย' : 'ขวา'}
                          </button>
                          <div className="unit-gun-field unit-gun-offset-field">
                            <label className="sr-only" htmlFor={`unit-gun-lateral-${g.gun}`}>ระยะซ้าย/ขวา ปืน #{g.gun}</label>
                            <input
                              id={`unit-gun-lateral-${g.gun}`}
                              className="input-field text-xs text-center w-full font-numeric"
                              type="number"
                              min="0"
                              step="1"
                              value={offsetMagnitude(lateralOffset)}
                              disabled={!editable || isPrimaryGun}
                              onChange={(e) => handleGunLateralOffsetChange(i, signedOffset(lateralDirection, e.target.value, 'left'))}
                              placeholder="0"
                              title="ระยะซ้าย/ขวาจากปืนหลัก (m)"
                            />
                          </div>
                        </div>
                      </div>
                      <div role="cell">
                        <button
                          type="button"
                          className={`unit-gun-platoon-toggle ${isFirstPlatoon ? 'is-first' : 'is-second'}`}
                          disabled={!editable || splitMembershipLocked}
                          onClick={() => handleGunPlatoonChange(i, isFirstPlatoon ? SECOND_GUN_PLATOON : FIRST_GUN_PLATOON)}
                          aria-label={`ปืน #${g.gun} ${isFirstPlatoon ? 'มว.1' : 'มว.2'} กดเพื่อสลับ`}
                          title="กดเพื่อสลับหมวดปืน"
                        >
                          <strong>{isFirstPlatoon ? 'มว.1' : 'มว.2'}</strong>
                        </button>
                      </div>
                      <div className="unit-gun-user-cell" role="cell">
                        <GunUserAssignmentSelect
                          firingUnitId={assignmentFiringUnitId}
                          gunNumber={g.gun}
                          unitLabel={form.shortName || form.unitName || form.callSign || 'Firing Unit'}
                          users={gunUserAssignments.users}
                          assignment={assignment}
                          canAssign={canAssignGunUsers}
                          disabled={!editable || !assignmentFiringUnitId || gunUserAssignments.loading}
                          busy={assignmentBusy}
                          compact
                          onAssign={(userId) => gunUserAssignments.assign({
                            targetFiringUnitId: assignmentFiringUnitId,
                            gunNumber: g.gun,
                            userId,
                            unitLabel: form.shortName || form.unitName || form.callSign || 'Firing Unit',
                          })}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
          </div>
          <div className={`unit-manager-detail-footer ${onConfirm ? 'has-confirm' : ''} ${editable ? 'is-editing' : ''}`}>
            {mode === 'view' ? (
              <>
                <button type="button" className="btn-secondary unit-manager-footer-button unit-manager-edit-button" onClick={beginEdit}>แก้ไข</button>
                {!detailOnly && selectedUnit && !selectedUnit.parentFiringUnitId && (
                  <button
                    type="button"
                    className="btn-primary unit-manager-footer-button unit-manager-split-button"
                    onClick={openSplitModal}
                    disabled={!canSplit}
                    title={splitFdcComplete
                      ? 'หน่วยยิงและ FDC แยกเป็นสองหมวดแล้ว'
                      : !canManagePlatoonFdc
                        ? 'เฉพาะ ADMIN หรือ FDO เท่านั้น'
                        : !selectedUnit.fireStationId
                          ? 'ต้องผูกหน่วยยิงเดิมกับ FDC ก่อน'
                          : !firstPlatoonGuns.length || !secondPlatoonGuns.length
                            ? 'ต้องมีปืนใน มว.1 และ มว.2'
                            : selectedUnitChildren.length
                              ? 'ตั้งค่า FDC แยกให้หน่วยหมวดเดิม'
                              : 'สร้างหน่วยยิงและ FDC แยกสองหมวด'}
                  >
                    <GitFork size={17} aria-hidden="true" />
                    {splitFdcComplete ? 'แยกหมวดแล้ว' : selectedUnitChildren.length ? 'ตั้งค่า FDC มว.1 / มว.2' : 'แยกหมวดปืน'}
                  </button>
                )}
                {onConfirm && (
                  <button type="button" className="btn-primary unit-manager-footer-button" onClick={handleConfirm} disabled={saving || sourceMissing}>
                    ยืนยัน
                  </button>
                )}
              </>
            ) : (
              <>
                <button className="btn-primary unit-manager-footer-button" type="button" onClick={handleSave} disabled={saving || sourceMissing}>{saving ? 'กำลังบันทึก...' : 'บันทึก'}</button>
                <button type="button" className="btn-secondary unit-manager-footer-button" onClick={cancelAction} disabled={saving}>ยกเลิก</button>
                {onConfirm && mode === 'edit' && (
                  <button type="button" className="btn-primary unit-manager-footer-button" onClick={handleConfirm} disabled={saving || sourceMissing}>
                    {saving ? 'กำลังบันทึก...' : 'ยืนยัน'}
                  </button>
                )}
              </>
            )}
          </div>
        </form>
        )}
      </div>

      <Modal
        open={splitOpen}
        onClose={() => { if (!splitting) setSplitOpen(false); }}
        title="ยืนยันแยกหมวดปืน"
        accessible
        ariaLabel="ยืนยันแยก Firing Unit เป็นหมวด 1 และหมวด 2"
        panelClassName="unit-platoon-split-modal"
        bodyClassName="unit-platoon-split-modal-body"
      >
        <div className="unit-platoon-split-content">
          <p className="unit-platoon-split-summary">
            แยกหน่วยยิงและ FDC ของ <strong>{selectedUnit?.shortName || selectedUnit?.unitName || selectedUnit?.callSign || 'หน่วยยิง'}</strong> เป็นสองสายงานอิสระ
          </p>
          <div className="unit-platoon-split-grid">
            <section>
              <span>หน่วยยิง / Lower Level FDC</span>
              <strong>{selectedUnit ? `${selectedUnit.shortName || selectedUnit.unitName || selectedUnit.callSign} มว.1` : 'มว.1'}</strong>
              <small>ปืน {firstPlatoonGuns.map((gun) => `#${gun}`).join(', ') || '—'}</small>
              <fieldset className="unit-platoon-owner-fieldset" disabled={splitOwnersLoading || splitting}>
                <legend>เจ้าหน้าที่ประจำ FDC มว.1 *</legend>
                {splitOwnersLoading && <div className="unit-platoon-owner-state">กำลังโหลดรายชื่อ...</div>}
                {!splitOwnersLoading && splitOwnerCandidates.map((candidate) => {
                  const checked = splitOwners[FIRST_GUN_PLATOON]?.includes(String(candidate.id));
                  return (
                    <label key={`first-${candidate.id}`} className={`unit-platoon-owner-option ${checked ? 'is-selected' : ''}`}>
                      <input type="checkbox" checked={checked} onChange={() => toggleSplitOwner(FIRST_GUN_PLATOON, candidate.id)} />
                      <span><strong>{candidate.displayName || candidate.username}</strong><small>{candidate.role} · {candidate.username}</small></span>
                    </label>
                  );
                })}
                {!splitOwnersLoading && !splitOwnerCandidates.length && <div className="unit-platoon-owner-state">ไม่พบบัญชี FDO/Computer ที่อนุมัติแล้ว</div>}
              </fieldset>
            </section>
            <section>
              <span>หน่วยยิง / Lower Level FDC</span>
              <strong>{selectedUnit ? `${selectedUnit.shortName || selectedUnit.unitName || selectedUnit.callSign} มว.2` : 'มว.2'}</strong>
              <small>ปืน {secondPlatoonGuns.map((gun) => `#${gun}`).join(', ') || '—'}</small>
              <fieldset className="unit-platoon-owner-fieldset" disabled={splitOwnersLoading || splitting}>
                <legend>เจ้าหน้าที่ประจำ FDC มว.2 *</legend>
                {splitOwnersLoading && <div className="unit-platoon-owner-state">กำลังโหลดรายชื่อ...</div>}
                {!splitOwnersLoading && splitOwnerCandidates.map((candidate) => {
                  const checked = splitOwners[SECOND_GUN_PLATOON]?.includes(String(candidate.id));
                  return (
                    <label key={`second-${candidate.id}`} className={`unit-platoon-owner-option ${checked ? 'is-selected' : ''}`}>
                      <input type="checkbox" checked={checked} onChange={() => toggleSplitOwner(SECOND_GUN_PLATOON, candidate.id)} />
                      <span><strong>{candidate.displayName || candidate.username}</strong><small>{candidate.role} · {candidate.username}</small></span>
                    </label>
                  );
                })}
                {!splitOwnersLoading && !splitOwnerCandidates.length && <div className="unit-platoon-owner-state">ไม่พบบัญชี FDO/Computer ที่อนุมัติแล้ว</div>}
              </fieldset>
            </section>
          </div>
          {splitOwnersError && <div className="unit-platoon-split-error" role="alert">{splitOwnersError}</div>}
          <div className="unit-platoon-split-note">
            หน่วยและ FDC เดิมยังเป็น Higher · Alert ของ มว.1 และ มว.2 แยกจากกัน · Gun User คงตามเลขปืนเดิม · หน่วยใหม่ยังไม่มี Active Firing Point
          </div>
          <div className="unit-platoon-split-actions">
            <button type="button" className="btn-secondary" onClick={() => setSplitOpen(false)} disabled={splitting}>ยกเลิก</button>
            <button
              type="button"
              className="btn-primary"
              onClick={handleSplitConfirm}
              disabled={
                splitting
                || splitOwnersLoading
                || Boolean(splitOwnersError)
                || !canSplit
                || !splitOwners[FIRST_GUN_PLATOON]?.length
                || !splitOwners[SECOND_GUN_PLATOON]?.length
              }
              data-modal-autofocus
            >
              {splitting ? 'กำลังแยก...' : 'ยืนยันและแยกหมวด'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
