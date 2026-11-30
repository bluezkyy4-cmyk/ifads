import React, { useEffect, useRef, useState } from 'react';
import { Crosshair, GitBranch, RadioTower, Trash2, UserPlus, X } from 'lucide-react';
import api from '../../utils/api';
import toast from 'react-hot-toast';
import {
  hasUnitDetailDraftChanges,
  reconcileUnitDetailRecord,
  unitDetailRecordSignature,
} from '../../utils/unitDetailDraft';
import { useAuth } from '../../context/AuthContext';
import { canMatchFdcStation } from '../../utils/roleCapabilities';
import FdcStationHierarchyEditor from './FdcStationHierarchyEditor';
import { getFireStationOwnerIds, getFireStationOwners } from '../../utils/fdoWorkspace';
import { directFiringUnitIds, firingUnitScopeEntries } from '../../utils/fdcFiringUnitScope';

const EMPTY = { callSign: '', unitName: '', massFireUnitName: '', ownerUserIds: [], firingUnitIds: [] };

function buildForm(station) {
  return {
    callSign: station?.callSign ?? '',
    unitName: station?.unitName ?? '',
    massFireUnitName: station?.massFireUnitName ?? '',
    ownerUserIds: getFireStationOwnerIds(station),
    firingUnitIds: directFiringUnitIds(station),
  };
}

function ownerSummary(station) {
  const owners = getFireStationOwners(station);
  if (!owners.length) return 'UNASSIGNED';
  if (owners.length === 1) return owners[0].displayName || owners[0].username || '1 OWNER';
  return `${owners.length} OWNERS`;
}

function StationDetailCard({ index, title, Icon, children, className = '' }) {
  return (
    <section className={`fdc-station-detail-card ${className}`.trim()} aria-label={`${index}. ${title}`}>
      <header className="fdc-station-detail-card-header">
        <span className="fdc-station-detail-card-index">{String(index).padStart(2, '0')}</span>
        <Icon size={18} aria-hidden="true" />
        <h3>{title}</h3>
      </header>
      <div className="fdc-station-detail-card-body">{children}</div>
    </section>
  );
}

export default function StationManager({ scenarioId, scenario, stations, firingUnits, onUpdate, onOpenHierarchy, hierarchy }) {
  const { user } = useAuth();
  const safeStations = Array.isArray(stations) ? stations : [];
  const safeFiringUnits = Array.isArray(firingUnits) ? firingUnits : [];
  const [form, setForm] = useState(EMPTY);
  const [selectedId, setSelectedId] = useState(null);
  const [mode, setMode] = useState('empty');
  const [saving, setSaving] = useState(false);
  const [sourceMissing, setSourceMissing] = useState(false);
  const [assigningUnitId, setAssigningUnitId] = useState('');
  const [removingUnitId, setRemovingUnitId] = useState('');
  const selectedSignatureRef = useRef('');
  const baselineFormRef = useRef(EMPTY);
  const createReturnIdRef = useRef(null);
  const editable = mode === 'edit' || mode === 'create';
  const canMatchUser = canMatchFdcStation(user?.role);
  const canManageFiringUnits = ['ADMIN', 'FDO', 'COMPUTER'].includes(String(user?.role || '').toUpperCase());
  const hierarchyStations = Array.isArray(hierarchy?.projection?.stations)
    ? hierarchy.projection.stations
    : [];
  const hierarchyUsers = Array.isArray(hierarchy?.projection?.users)
    ? hierarchy.projection.users
    : [];
  const selectedStation = safeStations.find((station) => String(station.id) === String(selectedId)) || null;
  const hierarchyStation = hierarchyStations
    .find((station) => String(station.id) === String(selectedId)) || null;
  const displayStations = safeStations.map((station) => (
    hierarchyStations.find((candidate) => String(candidate.id) === String(station.id)) || station
  ));
  const effectiveStation = hierarchyStation || selectedStation;
  const selectedHasLowerLevel = mode !== 'create' && Boolean(
    effectiveStation?.id
    && (Array.isArray(hierarchy?.projection?.edges) ? hierarchy.projection.edges : scenario?.fdcHierarchyEdges || [])
      .some((edge) => String(edge?.parentFireStationId || '') === String(effectiveStation.id))
  );
  const effectiveOwnerUserIds = mode === 'create'
    ? form.ownerUserIds
    : (effectiveStation ? getFireStationOwnerIds(effectiveStation) : form.ownerUserIds);
  const effectiveOwners = effectiveOwnerUserIds.map((ownerId) => (
    hierarchyUsers.find((candidate) => String(candidate.id) === String(ownerId))
    || getFireStationOwners(effectiveStation).find((candidate) => String(candidate.id) === String(ownerId))
    || { id: ownerId, displayName: 'Unknown user', role: 'FDO' }
  ));
  const matchCandidates = hierarchyUsers.filter((candidate) => {
    const liveOwnerStation = hierarchyStations.find((station) => (
      getFireStationOwnerIds(station).includes(String(candidate.id))
    ));
    const ownerFireStationId = hierarchyStations.length
      ? liveOwnerStation?.id
      : candidate.ownerFireStationId;
    return candidate.status === 'APPROVED'
      && (!ownerFireStationId || String(ownerFireStationId) === String(selectedId || ''))
      && !effectiveOwnerUserIds.includes(String(candidate.id));
  });
  const effectiveFiringUnitIds = Array.isArray(form.firingUnitIds) ? form.firingUnitIds : [];
  const firingUnitStationById = new Map();
  safeStations.forEach((station) => {
    directFiringUnitIds(station).forEach((unitId) => firingUnitStationById.set(String(unitId), station));
  });
  const stationAssignmentsHydrated = safeStations.every((station) => (
    Array.isArray(station?.firingUnits) || Array.isArray(station?.firingUnitIds)
  ));
  if (!stationAssignmentsHydrated) {
    safeFiringUnits.forEach((unit) => {
      if (!unit?.fireStationId || firingUnitStationById.has(String(unit.id))) return;
      const assignedStation = safeStations.find((station) => String(station.id) === String(unit.fireStationId));
      if (assignedStation) firingUnitStationById.set(String(unit.id), assignedStation);
    });
  }
  const effectiveFiringUnits = effectiveFiringUnitIds.map((unitId) => (
    safeFiringUnits.find((unit) => String(unit.id) === String(unitId))
    || effectiveStation?.firingUnits?.find((unit) => String(unit.id) === String(unitId))
    || { id: unitId, callSign: 'UNKNOWN', unitName: 'Unknown Firing Unit' }
  ));
  const scopeScenario = {
    ...(scenario || {}),
    fireStations: displayStations,
    firingUnits: safeFiringUnits,
    fdcHierarchyEdges: Array.isArray(hierarchy?.projection?.edges)
      ? hierarchy.projection.edges
      : (scenario?.fdcHierarchyEdges || []),
  };
  const effectiveScopeEntries = mode !== 'create' && effectiveStation
    ? firingUnitScopeEntries(scopeScenario, effectiveStation.id)
    : [];
  const inheritedFiringUnitEntries = effectiveScopeEntries.filter((entry) => entry.inherited);
  const firingUnitCandidates = safeFiringUnits.filter((unit) => {
    const unitId = String(unit?.id || '');
    return unitId && !effectiveFiringUnitIds.includes(unitId) && !firingUnitStationById.has(unitId);
  });

  function selectRecord(station) {
    if (editable && String(selectedId || '') === String(station.id)) return;
    if (hasUnitDetailDraftChanges(mode, form, baselineFormRef.current)
      && !confirm('ทิ้งข้อมูลสถานีที่ยังไม่ได้บันทึกหรือไม่?')) return;
    const latest = safeStations.find((item) => String(item.id) === String(station.id)) || station;
    const nextForm = buildForm(latest);
    selectedSignatureRef.current = unitDetailRecordSignature(latest);
    baselineFormRef.current = nextForm;
    setSelectedId(latest.id);
    setForm(nextForm);
    setMode('view');
    setSourceMissing(false);
    createReturnIdRef.current = null;
  }

  function beginCreate() {
    if (hasUnitDetailDraftChanges(mode, form, baselineFormRef.current)
      && !confirm('ทิ้งข้อมูลสถานีที่ยังไม่ได้บันทึกหรือไม่?')) return;
    createReturnIdRef.current = selectedId;
    selectedSignatureRef.current = '';
    const nextForm = {
      ...EMPTY,
      ownerUserIds: ['FDO', 'COMPUTER'].includes(user?.role) ? [String(user.id || '')] : [],
      firingUnitIds: [],
    };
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
    const latest = safeStations.find((item) => String(item.id) === String(selectedId));
    if (!latest) return;
    const nextForm = buildForm(latest);
    selectedSignatureRef.current = unitDetailRecordSignature(latest);
    baselineFormRef.current = nextForm;
    setForm(nextForm);
    setMode('edit');
    setSourceMissing(false);
  }

  function cancelAction() {
    if (mode === 'create' && createReturnIdRef.current) {
      const previous = safeStations.find((item) => String(item.id) === String(createReturnIdRef.current));
      createReturnIdRef.current = null;
      if (previous) {
        const nextForm = buildForm(previous);
        selectedSignatureRef.current = unitDetailRecordSignature(previous);
        baselineFormRef.current = nextForm;
        setSelectedId(previous.id);
        setForm(nextForm);
        setMode('view');
        setSourceMissing(false);
        return;
      }
    }
    if (selectedId) {
      const latest = safeStations.find((item) => String(item.id) === String(selectedId));
      if (latest) {
        const nextForm = buildForm(latest);
        selectedSignatureRef.current = unitDetailRecordSignature(latest);
        baselineFormRef.current = nextForm;
        setForm(nextForm);
        setMode('view');
        setSourceMissing(false);
        return;
      }
    }
    selectedSignatureRef.current = '';
    baselineFormRef.current = EMPTY;
    setSelectedId(null);
    setForm(EMPTY);
    setMode('empty');
    setSourceMissing(false);
  }

  useEffect(() => {
    const result = reconcileUnitDetailRecord({
      mode,
      selectedId,
      records: safeStations,
      acceptedSignature: selectedSignatureRef.current,
    });
    if (result.type === 'preserve') {
      setSourceMissing(Boolean(result.missing));
      return;
    }
    if (result.type === 'reset') {
      selectedSignatureRef.current = '';
      baselineFormRef.current = EMPTY;
      setSelectedId(null);
      setForm(EMPTY);
      setMode('empty');
      setSourceMissing(false);
      return;
    }
    if (result.type === 'sync') {
      const nextForm = buildForm(result.record);
      selectedSignatureRef.current = result.signature;
      baselineFormRef.current = nextForm;
      setForm(nextForm);
    }
    setSourceMissing(false);
  }, [mode, selectedId, safeStations]);

  async function handleSave(event) {
    event?.preventDefault();
    event?.stopPropagation();
    if (sourceMissing) {
      toast.error('สถานีนี้ถูกลบจากระบบแล้ว กรุณายกเลิกเพื่อโหลดข้อมูลล่าสุด');
      return;
    }
    if (!form.callSign.trim() || !form.unitName.trim()) {
      toast.error('กรอก Call Sign และชื่อหน่วย');
      return;
    }
    if (selectedHasLowerLevel && !form.massFireUnitName.trim()) {
      toast.error('Higher Level FDC ต้องกรอกนามหน่วยยิง');
      return;
    }
    if (!effectiveFiringUnitIds.length && !inheritedFiringUnitEntries.length) {
      toast.error('เลือก Firing Unit อย่างน้อย 1 หน่วย หรือกำหนด Lower Level ที่มีหน่วยยิง');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        callSign: form.callSign.trim(),
        unitName: form.unitName.trim(),
        massFireUnitName: form.massFireUnitName.trim() || null,
      };
      let saved;
      if (mode === 'edit' && selectedId) {
        const { data } = await api.put(`/stations/${selectedId}`, payload);
        saved = data;
        onUpdate(safeStations.map((station) => (station.id === selectedId ? data : station)));
        toast.success('แก้ไขแล้ว');
      } else {
        if (canMatchUser && form.ownerUserIds.length === 0) {
          toast.error('กรุณาเลือก Match to User อย่างน้อย 1 คน');
          setSaving(false);
          return;
        }
        if (canMatchUser) payload.ownerUserIds = form.ownerUserIds;
        payload.firingUnitIds = effectiveFiringUnitIds;
        const { data } = await api.post(`/scenarios/${scenarioId}/stations`, payload);
        saved = data;
        onUpdate([...safeStations, data]);
        toast.success('เพิ่มสถานีแล้ว');
      }
      const nextForm = buildForm(saved);
      selectedSignatureRef.current = unitDetailRecordSignature(saved);
      baselineFormRef.current = nextForm;
      setSelectedId(saved.id);
      setForm(nextForm);
      setMode('view');
      setSourceMissing(false);
      createReturnIdRef.current = null;
      hierarchy?.reload?.({ quiet: true }).catch(() => {});
    } catch (error) {
      if (error.response?.status === 409) hierarchy?.reload?.({ quiet: true }).catch(() => {});
      toast.error(error.response?.data?.error || 'บันทึกไม่ได้');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id) {
    if (!confirm('ลบสถานี FDC นี้?')) return;
    try {
      await api.delete(`/stations/${id}`);
      onUpdate(safeStations.filter((station) => station.id !== id));
      if (String(selectedId || '') === String(id)) {
        selectedSignatureRef.current = '';
        baselineFormRef.current = EMPTY;
        setSelectedId(null);
        setForm(EMPTY);
        setMode('empty');
        setSourceMissing(false);
      }
      hierarchy?.reload?.({ quiet: true }).catch(() => {});
      toast.success('ลบแล้ว');
    } catch (error) {
      toast.error(error.response?.data?.error || 'ลบไม่ได้');
    }
  }

  async function handleOwnersChange(nextOwnerUserIds, message) {
    if (!selectedId || !canMatchUser || !hierarchy?.setStationOwners) return;
    if (!window.confirm(message)) return;
    try {
      const saved = await hierarchy.setStationOwners(selectedId, nextOwnerUserIds);
      if (!saved) return;
      const savedOwnerIds = getFireStationOwnerIds(saved);
      setForm((current) => ({ ...current, ownerUserIds: savedOwnerIds }));
      baselineFormRef.current = {
        ...baselineFormRef.current,
        ownerUserIds: savedOwnerIds,
      };
      onUpdate(safeStations.map((station) => (
        String(station.id) === String(selectedId) ? saved : station
      )));
      toast.success('อัปเดต Owner แล้ว');
    } catch (requestError) {
      toast.error(requestError.response?.data?.error || 'อัปเดต Owner ไม่สำเร็จ');
    }
  }

  function addOwner(nextUserId) {
    if (!nextUserId) return;
    const nextUser = matchCandidates.find((candidate) => String(candidate.id) === String(nextUserId));
    const nextIds = [...effectiveOwnerUserIds, String(nextUserId)];
    if (mode === 'create') {
      setForm((current) => ({ ...current, ownerUserIds: nextIds }));
      return;
    }
    handleOwnersChange(nextIds, `เพิ่ม ${nextUser?.displayName || nextUser?.username || 'User ที่เลือก'} เป็น Owner หรือไม่?`);
  }

  function removeOwner(owner) {
    const nextIds = effectiveOwnerUserIds.filter((id) => String(id) !== String(owner.id));
    if (mode === 'create') {
      if (!window.confirm(`ถอด ${owner.displayName || owner.username || 'Owner'} ออกจาก FDC นี้หรือไม่?`)) return;
      setForm((current) => ({ ...current, ownerUserIds: nextIds }));
      return;
    }
    handleOwnersChange(nextIds, `ถอด ${owner.displayName || owner.username || 'Owner'} ออกจาก FDC นี้หรือไม่?`);
  }

  function applySavedFiringUnitStation(saved) {
    const nextIds = directFiringUnitIds(saved);
    onUpdate(safeStations.map((station) => (
      String(station.id) === String(saved.id) ? saved : station
    )));
    setForm((current) => ({ ...current, firingUnitIds: nextIds }));
    baselineFormRef.current = { ...baselineFormRef.current, firingUnitIds: nextIds };
    selectedSignatureRef.current = unitDetailRecordSignature(saved);
    hierarchy?.reload?.({ quiet: true }).catch(() => {});
  }

  async function addFiringUnit(nextUnitId) {
    const normalizedId = String(nextUnitId || '');
    if (!normalizedId || effectiveFiringUnitIds.includes(normalizedId) || assigningUnitId || removingUnitId) return;
    const assignedStation = firingUnitStationById.get(normalizedId);
    if (assignedStation && String(assignedStation.id) !== String(selectedId || '')) return;
    if (mode === 'create') {
      setForm((current) => ({
        ...current,
        firingUnitIds: [...(current.firingUnitIds || []), normalizedId],
      }));
      return;
    }
    if (!selectedId || !canManageFiringUnits) return;
    setAssigningUnitId(normalizedId);
    try {
      const { data } = await api.post(`/stations/${selectedId}/firing-units`, {
        firingUnitId: normalizedId,
        expectedFiringUnitIds: effectiveFiringUnitIds,
      });
      applySavedFiringUnitStation(data);
      toast.success(`เพิ่ม ${data.firingUnits?.find((unit) => String(unit.id) === normalizedId)?.callSign || 'Firing Unit'} แล้ว`);
    } catch (error) {
      if (error.response?.status === 409) hierarchy?.reload?.({ quiet: true }).catch(() => {});
      toast.error(error.response?.data?.error || 'เพิ่ม Firing Unit ไม่สำเร็จ');
    } finally {
      setAssigningUnitId('');
    }
  }

  async function removeFiringUnit(unit) {
    const unitId = String(unit?.id || '');
    if (!unitId || assigningUnitId || removingUnitId) return;
    const removesLastDirect = effectiveFiringUnitIds.length <= 1;
    if (mode !== 'create' && removesLastDirect && !inheritedFiringUnitEntries.length) {
      toast.error('FDC ต้องมี Firing Unit อย่างน้อย 1 หน่วยใน operational scope');
      return;
    }
    const unitLabel = [unit.callSign, unit.unitName || unit.shortName].filter(Boolean).join(' · ') || unitId;
    if (!window.confirm(`ถอด ${unitLabel} ออกจาก FDC นี้หรือไม่?`)) return;
    if (mode === 'create') {
      setForm((current) => ({
        ...current,
        firingUnitIds: (current.firingUnitIds || []).filter((id) => String(id) !== unitId),
      }));
      return;
    }
    if (!selectedId || !canManageFiringUnits) return;
    setRemovingUnitId(unitId);
    try {
      const { data } = await api.delete(`/stations/${selectedId}/firing-units/${unitId}`, {
        data: { expectedFiringUnitIds: effectiveFiringUnitIds },
      });
      applySavedFiringUnitStation(data);
      toast.success(`ถอด ${unit.callSign || 'Firing Unit'} แล้ว`);
    } catch (error) {
      if (error.response?.status === 409) hierarchy?.reload?.({ quiet: true }).catch(() => {});
      toast.error(error.response?.data?.error || 'ถอด Firing Unit ไม่สำเร็จ');
    } finally {
      setRemovingUnitId('');
    }
  }

  return (
    <>
    <div className="unit-manager-layout">
      <div className="unit-manager-list-pane">
        <div className="unit-manager-pane-heading"><span>รายการสถานี</span><strong>{safeStations.length}</strong></div>
        <div className="unit-manager-list">
          {safeStations.length === 0 && <div className="unit-manager-empty-list">ยังไม่มีสถานี FDC</div>}
          {displayStations.map((station) => {
            const stationScope = firingUnitScopeEntries(scopeScenario, station.id);
            const firstScopeEntry = stationScope[0] || null;
            const firstScopeUnit = firstScopeEntry?.unit || null;
            const scopeLabel = firstScopeUnit
              ? [firstScopeUnit.callSign, firstScopeUnit.unitName || firstScopeUnit.shortName].filter(Boolean).join(' · ')
              : 'NO FIRING UNIT';
            return (
              <div
                key={station.id}
                className={`unit-manager-row fdc-station-list-row ${String(selectedId || '') === String(station.id) ? 'is-selected' : ''}`}
                role="button"
                tabIndex={0}
                aria-pressed={String(selectedId || '') === String(station.id)}
                onClick={() => selectRecord(station)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    selectRecord(station);
                  }
                }}
              >
                <div className="unit-manager-row-main unit-manager-two-line-record">
                  <span className="unit-manager-record-primary">{station.callSign}</span>
                  <span className="unit-manager-record-secondary" title={`${station.unitName} · ${ownerSummary(station)}`}>
                    {station.unitName} · {ownerSummary(station)}
                  </span>
                  <span className={`fdc-station-row-unit-summary ${firstScopeEntry?.inherited ? 'is-inherited' : ''} ${firstScopeUnit ? '' : 'is-empty'}`} title={scopeLabel}>
                    {firstScopeEntry?.inherited && <GitBranch size={13} aria-hidden="true" />}
                    <span>{scopeLabel}</span>
                    {stationScope.length > 1 && <strong>+{stationScope.length - 1}</strong>}
                  </span>
                </div>
                <button type="button" className="unit-manager-delete-button" onClick={(event) => { event.stopPropagation(); handleDelete(station.id); }} aria-label={`ลบสถานี ${station.callSign}`} title="ลบ">
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
        <div className="unit-manager-list-footer">
          <button type="button" className="btn-secondary unit-manager-tree-button" onClick={onOpenHierarchy}>
            <GitBranch size={16} aria-hidden="true" /> TREE
          </button>
          <button type="button" className="btn-primary unit-manager-add-button" onClick={beginCreate}>เพิ่มสถานี</button>
        </div>
      </div>

      <div className={`unit-manager-form-pane ${!editable ? 'is-read-only' : ''}`}>
        {mode === 'empty' ? (
          <div className="unit-manager-detail-empty"><strong>เลือกสถานี</strong><span>เลือกรายการทางซ้ายเพื่อดูรายละเอียด</span></div>
        ) : (
          <form onSubmit={(event) => event.preventDefault()} className="unit-manager-detail-form">
            <div className="unit-manager-form-scroll">
              <div className="fdc-station-detail-stack">
                {sourceMissing && <div className="fdc-station-detail-error" role="alert">สถานีนี้ถูกลบจากระบบแล้ว กรุณายกเลิกเพื่อโหลดข้อมูลล่าสุด</div>}

                <StationDetailCard index={1} title="รายละเอียดสถานี" Icon={RadioTower}>
                  {mode === 'create' && <div className="fdc-station-detail-card-state">เพิ่มสถานีใหม่</div>}
                  <div className="fdc-station-identity-grid">
                    <div>
                      <label className="field-label" htmlFor={`station-call-sign-${selectedId || 'new'}`}>Call Sign *</label>
                      <input id={`station-call-sign-${selectedId || 'new'}`} className="input-field text-xs" value={form.callSign} readOnly={!editable} onChange={(event) => setForm((current) => ({ ...current, callSign: event.target.value }))} placeholder="K38, FALCON" aria-required="true" />
                    </div>
                    <div>
                      <label className="field-label" htmlFor={`station-unit-name-${selectedId || 'new'}`}>ชื่อหน่วย *</label>
                      <input id={`station-unit-name-${selectedId || 'new'}`} className="input-field text-xs" value={form.unitName} readOnly={!editable} onChange={(event) => setForm((current) => ({ ...current, unitName: event.target.value }))} placeholder="FDC กองพัน 1" aria-required="true" />
                    </div>
                  </div>
                  {selectedHasLowerLevel && (
                    <div className="fdc-station-mass-fire-field">
                      <label className="field-label" htmlFor={`station-mass-fire-name-${selectedId || 'new'}`}>นามหน่วยยิง *</label>
                      <input
                        id={`station-mass-fire-name-${selectedId || 'new'}`}
                        className="input-field text-xs"
                        value={form.massFireUnitName}
                        readOnly={!editable}
                        onChange={(event) => setForm((current) => ({ ...current, massFireUnitName: event.target.value }))}
                        placeholder="เช่น พัน.ป.47"
                        aria-required="true"
                      />
                      <div className="fdc-station-mass-fire-help">ใช้เป็น Unit To Fire กลางเมื่อ Higher FDC ออกคำสั่ง Mass Fire</div>
                    </div>
                  )}
                </StationDetailCard>

                <StationDetailCard index={2} title="เพิ่มผู้ใช้เข้าสถานี" Icon={UserPlus}>
                  <div className="fdc-station-owner-list" aria-label="FDC Owners" aria-live="polite">
                    {effectiveOwners.length === 0 && <div className="fdc-station-owner-empty">UNASSIGNED</div>}
                    {effectiveOwners.map((owner) => (
                      <div key={owner.id} className="fdc-station-owner-row">
                        <span className="fdc-hierarchy-role-badge">{owner.role}</span>
                        <span><strong>{owner.displayName || owner.username}</strong><small>@{owner.username || '—'}</small></span>
                        {canMatchUser && (mode === 'create' || selectedId) && (
                          <button
                            type="button"
                            onClick={() => removeOwner(owner)}
                            disabled={mode !== 'create' && hierarchy?.busyKey === `owners:${selectedId}`}
                            aria-label={`ถอด ${owner.displayName || owner.username} ออกจาก Owner`}
                            title="ถอดผู้ใช้ออกจากสถานี"
                          >
                            <X size={16} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                  {canMatchUser && (mode === 'create' || selectedId) && (
                    <div className="fdc-station-detail-selector">
                      <label className="field-label" htmlFor={`station-owner-select-${selectedId || 'new'}`}>เลือกผู้ใช้</label>
                      <select
                        id={`station-owner-select-${selectedId || 'new'}`}
                        className="select-field text-xs fdc-station-match-select"
                        value=""
                        onChange={(event) => addOwner(event.target.value)}
                        disabled={(mode !== 'create' && hierarchy?.busyKey === `owners:${selectedId}`) || matchCandidates.length === 0}
                      >
                        <option value="">{matchCandidates.length ? '+ เพิ่ม FDO หรือ Computer' : 'ไม่มี User ที่เพิ่มได้'}</option>
                        {matchCandidates.map((candidate) => (
                          <option key={candidate.id} value={candidate.id}>
                            {candidate.role} · {candidate.displayName || candidate.username} · {candidate.username}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </StationDetailCard>

                <StationDetailCard index={3} title="เพิ่มหน่วยยิงเข้าสถานี" Icon={Crosshair}>
                  <div className="fdc-station-firing-unit-list" aria-label="Firing Units assigned directly to this FDC" aria-live="polite" aria-busy={Boolean(assigningUnitId || removingUnitId)}>
                    {effectiveFiringUnits.map((unit) => {
                      const unitLabel = [unit.callSign, unit.unitName].filter(Boolean).join(' · ') || unit.id;
                      const lastUnitWithoutInherited = mode !== 'create' && effectiveFiringUnits.length <= 1 && inheritedFiringUnitEntries.length === 0;
                      const busy = assigningUnitId === String(unit.id) || removingUnitId === String(unit.id);
                      return (
                        <div key={unit.id} className="fdc-station-firing-unit-row" title={unitLabel}>
                          <span><strong>{unit.callSign || 'FIRING UNIT'}</strong><small>{unit.unitName || unit.shortName || '—'}</small></span>
                          <span className="fdc-station-firing-unit-origin is-direct">ผูกตรง</span>
                          {canManageFiringUnits && (mode === 'create' || selectedId) && (
                            <button
                              type="button"
                              onClick={() => removeFiringUnit(unit)}
                              disabled={busy || Boolean(assigningUnitId || removingUnitId) || lastUnitWithoutInherited}
                              aria-label={`ถอด ${unitLabel} จาก FDC`}
                              title={lastUnitWithoutInherited ? 'FDC ต้องมี Firing Unit อย่างน้อย 1 หน่วยใน operational scope' : 'ถอด Firing Unit'}
                            >
                              <X size={16} aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                    {effectiveFiringUnits.length === 0 && (
                      <div className={inheritedFiringUnitEntries.length ? 'fdc-station-firing-unit-direct-empty' : 'fdc-station-firing-unit-empty'}>
                        {inheritedFiringUnitEntries.length ? 'ไม่มีหน่วยยิงที่ผูกตรงกับ FDC นี้' : 'NO FIRING UNIT'}
                      </div>
                    )}
                  </div>
                  {inheritedFiringUnitEntries.length > 0 && (
                    <div className="fdc-station-inherited-note">
                      <GitBranch size={16} aria-hidden="true" />
                      <span>มีหน่วยยิงจากหน่วยรอง {inheritedFiringUnitEntries.length} หน่วย · ดูรายละเอียดใน Card 4</span>
                    </div>
                  )}
                  {canManageFiringUnits && (mode === 'create' || selectedId) && (
                    <div className="fdc-station-detail-selector">
                      <label className="field-label" htmlFor={`station-firing-unit-select-${selectedId || 'new'}`}>เลือกหน่วยยิง</label>
                      <select
                        id={`station-firing-unit-select-${selectedId || 'new'}`}
                        className="select-field text-xs fdc-station-firing-unit-select"
                        value=""
                        onChange={(event) => addFiringUnit(event.target.value)}
                        disabled={Boolean(assigningUnitId || removingUnitId) || firingUnitCandidates.length === 0}
                      >
                        <option value="">{assigningUnitId ? 'กำลังเพิ่ม...' : firingUnitCandidates.length ? '+ เพิ่ม Firing Unit' : 'ไม่มี Firing Unit ที่เพิ่มได้'}</option>
                        {firingUnitCandidates.map((unit) => (
                          <option key={unit.id} value={unit.id}>
                            {[unit.callSign, unit.unitName].filter(Boolean).join(' · ') || unit.id}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </StationDetailCard>

                <StationDetailCard index={4} title="เลือกหน่วยรอง" Icon={GitBranch}>
                  {mode === 'create' ? (
                    <div className="fdc-station-lower-chooser is-disabled" aria-label="Choose Lower Level">
                      <label htmlFor="station-lower-level-create">Choose Lower Level</label>
                      <select id="station-lower-level-create" className="select-field text-xs" disabled>
                        <option>บันทึกสถานีก่อนเลือก FDC</option>
                      </select>
                    </div>
                  ) : (
                    <FdcStationHierarchyEditor
                      rootFireStationId={selectedId}
                      hierarchy={hierarchy}
                      actor={user}
                    />
                  )}
                </StationDetailCard>
              </div>
            </div>
            <div className="unit-manager-detail-footer">
              {mode === 'view' ? (
                <button type="button" className="btn-secondary unit-manager-footer-button" onClick={beginEdit}>แก้ไข</button>
              ) : (
                <>
                  <button type="button" className="btn-primary unit-manager-footer-button" onClick={handleSave} disabled={saving || sourceMissing}>{saving ? 'กำลังบันทึก...' : 'บันทึก'}</button>
                  <button type="button" className="btn-secondary unit-manager-footer-button" onClick={cancelAction} disabled={saving}>ยกเลิก</button>
                </>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
    </>
  );
}
