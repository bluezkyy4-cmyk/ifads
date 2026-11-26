import React, { useEffect, useRef, useState } from 'react';
import { GitBranch, Plus, Trash2, X } from 'lucide-react';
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
import Modal from '../common/Modal';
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

export default function StationManager({ scenarioId, scenario, stations, firingUnits, onUpdate, onOpenHierarchy, hierarchy }) {
  const { user } = useAuth();
  const safeStations = Array.isArray(stations) ? stations : [];
  const safeFiringUnits = Array.isArray(firingUnits) ? firingUnits : [];
  const [form, setForm] = useState(EMPTY);
  const [selectedId, setSelectedId] = useState(null);
  const [mode, setMode] = useState('empty');
  const [saving, setSaving] = useState(false);
  const [sourceMissing, setSourceMissing] = useState(false);
  const [addUnitStationId, setAddUnitStationId] = useState('');
  const [assigningUnitId, setAssigningUnitId] = useState('');
  const selectedSignatureRef = useRef('');
  const baselineFormRef = useRef(EMPTY);
  const createReturnIdRef = useRef(null);
  const editable = mode === 'edit' || mode === 'create';
  const canMatchUser = canMatchFdcStation(user?.role);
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
  const matchCandidates = hierarchyUsers.filter((candidate) => (
    candidate.status === 'APPROVED'
    && (!candidate.ownerFireStationId || String(candidate.ownerFireStationId) === String(selectedId || ''))
    && !effectiveOwnerUserIds.includes(String(candidate.id))
  ));
  const effectiveFiringUnitIds = Array.isArray(form.firingUnitIds) ? form.firingUnitIds : [];
  const firingUnitStationById = new Map();
  safeStations.forEach((station) => {
    directFiringUnitIds(station).forEach((unitId) => firingUnitStationById.set(String(unitId), station));
  });
  safeFiringUnits.forEach((unit) => {
    if (!unit?.fireStationId || firingUnitStationById.has(String(unit.id))) return;
    const assignedStation = safeStations.find((station) => String(station.id) === String(unit.fireStationId));
    if (assignedStation) firingUnitStationById.set(String(unit.id), assignedStation);
  });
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
  const addUnitStation = displayStations.find((station) => (
    String(station.id) === String(addUnitStationId)
  )) || null;
  const addUnitDirectIds = new Set(directFiringUnitIds(addUnitStation));
  const addUnitCandidates = safeFiringUnits.filter((unit) => {
    const unitId = String(unit?.id || '');
    return unitId && !addUnitDirectIds.has(unitId) && !firingUnitStationById.has(unitId);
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
        firingUnitIds: effectiveFiringUnitIds,
      };
      let saved;
      if (mode === 'edit' && selectedId) {
        payload.expectedFiringUnitIds = baselineFormRef.current.firingUnitIds || [];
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
      setForm((current) => ({ ...current, ownerUserIds: nextIds }));
      return;
    }
    handleOwnersChange(nextIds, `ถอด ${owner.displayName || owner.username || 'Owner'} ออกจาก FDC นี้หรือไม่?`);
  }

  function addFiringUnit(nextUnitId) {
    const normalizedId = String(nextUnitId || '');
    if (!editable || !normalizedId || effectiveFiringUnitIds.includes(normalizedId)) return;
    const assignedStation = firingUnitStationById.get(normalizedId);
    if (assignedStation && String(assignedStation.id) !== String(selectedId || '')) return;
    setForm((current) => ({
      ...current,
      firingUnitIds: [...(current.firingUnitIds || []), normalizedId],
    }));
  }

  function removeFiringUnit(unitId) {
    const removesLastDirect = effectiveFiringUnitIds.length <= 1;
    if (!editable || (removesLastDirect && !inheritedFiringUnitEntries.length)) return;
    setForm((current) => ({
      ...current,
      firingUnitIds: (current.firingUnitIds || []).filter((id) => String(id) !== String(unitId)),
    }));
  }

  function openAddFiringUnit(event, stationId) {
    event?.preventDefault();
    event?.stopPropagation();
    setAddUnitStationId(String(stationId || ''));
  }

  async function assignFiringUnit(unitId) {
    if (!addUnitStation || !unitId || assigningUnitId) return;
    const currentDirectIds = directFiringUnitIds(addUnitStation);
    setAssigningUnitId(String(unitId));
    try {
      const { data } = await api.post(`/stations/${addUnitStation.id}/firing-units`, {
        firingUnitId: unitId,
        expectedFiringUnitIds: currentDirectIds,
      });
      const nextStations = safeStations.map((station) => (
        String(station.id) === String(data.id) ? data : station
      ));
      onUpdate(nextStations);
      if (String(selectedId || '') === String(data.id)) {
        const nextIds = directFiringUnitIds(data);
        setForm((current) => ({ ...current, firingUnitIds: nextIds }));
        baselineFormRef.current = { ...baselineFormRef.current, firingUnitIds: nextIds };
        selectedSignatureRef.current = unitDetailRecordSignature(data);
      }
      hierarchy?.reload?.({ quiet: true }).catch(() => {});
      toast.success(`เพิ่ม ${data.firingUnits?.find((unit) => String(unit.id) === String(unitId))?.callSign || 'Firing Unit'} แล้ว`);
    } catch (error) {
      if (error.response?.status === 409) hierarchy?.reload?.({ quiet: true }).catch(() => {});
      toast.error(error.response?.data?.error || 'เพิ่ม Firing Unit ไม่สำเร็จ');
    } finally {
      setAssigningUnitId('');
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
                <button
                  type="button"
                  className="fdc-station-row-add-unit"
                  onClick={(event) => openAddFiringUnit(event, station.id)}
                  aria-label={`เพิ่มหน่วยยิงให้ ${station.callSign}`}
                >
                  <Plus size={14} aria-hidden="true" /> เพิ่มหน่วยยิง
                </button>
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
              <div className="unit-manager-form-title">{mode === 'create' ? 'เพิ่มสถานีใหม่' : 'รายละเอียดสถานี'}</div>
              {sourceMissing && <div className="mb-2 border border-red-500/60 bg-red-950/30 px-3 py-2 text-detail text-red-200">สถานีนี้ถูกลบจากระบบแล้ว กรุณายกเลิกเพื่อโหลดข้อมูลล่าสุด</div>}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <div>
                  <label className="field-label">Call Sign *</label>
                  <input className="input-field text-xs" value={form.callSign} readOnly={!editable} onChange={(event) => setForm((current) => ({ ...current, callSign: event.target.value }))} placeholder="K38, FALCON" />
                </div>
                <div>
                  <label className="field-label">ชื่อหน่วย *</label>
                  <input className="input-field text-xs" value={form.unitName} readOnly={!editable} onChange={(event) => setForm((current) => ({ ...current, unitName: event.target.value }))} placeholder="FDC กองพัน 1" />
                </div>
              </div>
              {selectedHasLowerLevel && (
                <div className="mt-2">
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
              <div className="mt-2">
                <label className="field-label">Match to User</label>
                <div className="fdc-station-owner-list" aria-label="FDC Owners">
                  {effectiveOwners.length === 0 && (
                    <div className="fdc-station-owner-empty">UNASSIGNED</div>
                  )}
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
                          title="Remove owner"
                        >
                          <X size={16} aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                {canMatchUser && (mode === 'create' || selectedId) ? (
                  <select
                    className="select-field text-xs fdc-station-match-select"
                    value=""
                    onChange={(event) => addOwner(event.target.value)}
                    disabled={(mode !== 'create' && hierarchy?.busyKey === `owners:${selectedId}`) || matchCandidates.length === 0}
                    aria-label="เพิ่ม Match to User"
                  >
                    <option value="">{matchCandidates.length ? '+ เพิ่ม FDO หรือ Computer' : 'ไม่มี User ที่เพิ่มได้'}</option>
                    {matchCandidates.map((candidate) => (
                      <option key={candidate.id} value={candidate.id}>
                        {candidate.role} · {candidate.displayName || candidate.username} · {candidate.username}
                      </option>
                    ))}
                  </select>
                ) : null}
              </div>
              <div className="fdc-station-hierarchy-divider" aria-hidden="true" />
              <div className="fdc-station-firing-unit-field">
                <label className="field-label">Firing Unit {mode === 'create' ? '*' : ''}</label>
                <div className="fdc-station-firing-unit-list" aria-label="Firing Units assigned directly to this FDC">
                  {effectiveFiringUnits.length > 0 && (
                    <div className="fdc-station-firing-unit-group-label">DIRECT ASSIGNMENT</div>
                  )}
                  {effectiveFiringUnits.length === 0 && inheritedFiringUnitEntries.length > 0 && (
                    <div className="fdc-station-firing-unit-direct-empty">ไม่มีหน่วยยิงที่ผูกตรงกับ FDC นี้</div>
                  )}
                  {effectiveFiringUnits.map((unit) => {
                    const unitLabel = [unit.callSign, unit.unitName].filter(Boolean).join(' · ') || unit.id;
                    const lastUnitWithoutInherited = effectiveFiringUnits.length <= 1
                      && inheritedFiringUnitEntries.length === 0;
                    return (
                      <div key={unit.id} className="fdc-station-firing-unit-row" title={unitLabel}>
                        <span><strong>{unit.callSign || 'FIRING UNIT'}</strong><small>{unit.unitName || unit.shortName || '—'}</small></span>
                        <span className="fdc-station-firing-unit-origin is-direct">ผูกตรง</span>
                        {editable && (
                          <button
                            type="button"
                            onClick={() => removeFiringUnit(unit.id)}
                            disabled={lastUnitWithoutInherited}
                            aria-label={`ถอด ${unitLabel} จาก FDC`}
                            title={lastUnitWithoutInherited ? 'FDC ต้องมี Firing Unit อย่างน้อย 1 หน่วยใน operational scope' : 'Remove Firing Unit'}
                          >
                            <X size={16} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                  {inheritedFiringUnitEntries.length > 0 && (
                    <div className="fdc-station-firing-unit-group-label is-inherited">
                      <GitBranch size={15} aria-hidden="true" /> ดึงจากหน่วยรอง
                    </div>
                  )}
                  {inheritedFiringUnitEntries.map(({ unit, sourceStation }) => {
                    const unitLabel = [unit.callSign, unit.unitName].filter(Boolean).join(' · ') || unit.id;
                    const sourceLabel = [sourceStation?.callSign, sourceStation?.unitName].filter(Boolean).join(' · ') || 'Lower Level FDC';
                    return (
                      <div key={`inherited:${unit.id}`} className="fdc-station-firing-unit-row is-inherited" title={`${unitLabel} · จาก ${sourceLabel}`}>
                        <span>
                          <strong>{unit.callSign || 'FIRING UNIT'}</strong>
                          <small>{unit.unitName || unit.shortName || '—'} · จาก {sourceLabel}</small>
                        </span>
                        <span className="fdc-station-firing-unit-origin is-inherited">
                          <GitBranch size={14} aria-hidden="true" /> ดึงจากหน่วยรอง
                        </span>
                      </div>
                    );
                  })}
                  {effectiveFiringUnits.length === 0 && inheritedFiringUnitEntries.length === 0 && (
                    <div className="fdc-station-firing-unit-empty">NO FIRING UNIT</div>
                  )}
                </div>
                {editable && (
                  <select
                    className="select-field text-xs fdc-station-firing-unit-select"
                    value=""
                    onChange={(event) => addFiringUnit(event.target.value)}
                    aria-label="เพิ่ม Firing Unit"
                  >
                    <option value="">+ เพิ่ม Firing Unit</option>
                    {safeFiringUnits.map((unit) => {
                      const unitId = String(unit.id);
                      const assignedStation = firingUnitStationById.get(unitId);
                      const selected = effectiveFiringUnitIds.includes(unitId);
                      const assignedElsewhere = assignedStation
                        && String(assignedStation.id) !== String(selectedId || '');
                      const unitLabel = [unit.callSign, unit.unitName].filter(Boolean).join(' · ') || unit.id;
                      const stationLabel = assignedStation
                        ? assignedStation.callSign || assignedStation.unitName || assignedStation.id
                        : '';
                      return (
                        <option key={unit.id} value={unit.id} disabled={selected || assignedElsewhere}>
                          {unitLabel}{assignedElsewhere ? ` — ${stationLabel}` : selected ? ' — SELECTED' : ''}
                        </option>
                      );
                    })}
                  </select>
                )}
              </div>
              <div className="fdc-station-hierarchy-divider" aria-hidden="true" />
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
    <Modal
      open={Boolean(addUnitStation)}
      onClose={() => !assigningUnitId && setAddUnitStationId('')}
      title={`เพิ่มหน่วยยิง · ${addUnitStation?.callSign || ''}`}
      accessible
      panelClassName="fdc-add-unit-modal-panel"
      bodyClassName="fdc-add-unit-modal-body"
    >
      <div className="fdc-add-unit-modal-content">
        <div className="fdc-add-unit-modal-context">
          <span>FDC</span>
          <strong>{addUnitStation?.callSign || '—'} · {addUnitStation?.unitName || '—'}</strong>
          <small>เลือกแล้วระบบจะเพิ่มทันที และหน้าต่างจะเปิดค้างเพื่อเพิ่มหน่วยถัดไป</small>
        </div>
        <div className="fdc-add-unit-modal-list" aria-live="polite">
          {addUnitCandidates.length === 0 && (
            <div className="fdc-add-unit-modal-empty">ไม่มี Firing Unit ที่ยังไม่ถูกกำหนดให้ FDC</div>
          )}
          {addUnitCandidates.map((unit) => {
            const unitLabel = [unit.callSign, unit.unitName || unit.shortName].filter(Boolean).join(' · ') || unit.id;
            const busy = assigningUnitId === String(unit.id);
            return (
              <button
                key={unit.id}
                type="button"
                className="fdc-add-unit-modal-row"
                onClick={() => assignFiringUnit(unit.id)}
                disabled={Boolean(assigningUnitId)}
                aria-label={`เพิ่ม ${unitLabel} ให้ ${addUnitStation?.callSign || 'FDC'}`}
              >
                <span><strong>{unit.callSign || 'FIRING UNIT'}</strong><small>{unit.unitName || unit.shortName || '—'}</small></span>
                <span>{busy ? 'กำลังเพิ่ม...' : <><Plus size={16} aria-hidden="true" /> เพิ่ม</>}</span>
              </button>
            );
          })}
        </div>
      </div>
    </Modal>
    </>
  );
}
