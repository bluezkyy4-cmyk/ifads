import React, { useEffect, useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import api from '../../utils/api';
import toast from 'react-hot-toast';
import { formatScenarioGridCoord, normalizeScenarioGridInput } from '../../utils/military';
import {
  hasUnitDetailDraftChanges,
  reconcileUnitDetailRecord,
  unitDetailRecordSignature,
} from '../../utils/unitDetailDraft';
import GridCoordinateInput from '../common/GridCoordinateInput';

const EMPTY = { callSign: '', name: '', shortName: '', easting: '', northing: '', altitude: '' };

function buildForm(observer, scenario) {
  return {
    callSign: observer?.callSign ?? '',
    name: observer?.name ?? '',
    shortName: observer?.shortName ?? '',
    easting: observer?.easting != null && scenario ? formatScenarioGridCoord(observer.easting, scenario.llhcEasting) : (observer?.easting ?? ''),
    northing: observer?.northing != null && scenario ? formatScenarioGridCoord(observer.northing, scenario.llhcNorthing) : (observer?.northing ?? ''),
    altitude: observer?.altitude ?? '',
  };
}

export default function ObserverManager({ scenarioId, scenario, observers, onUpdate, readOnly = false, initialEditId = null }) {
  const safeObservers = Array.isArray(observers) ? observers : [];
  const [form, setForm] = useState(EMPTY);
  const [selectedId, setSelectedId] = useState(null);
  const [mode, setMode] = useState('empty');
  const [saving, setSaving] = useState(false);
  const [sourceMissing, setSourceMissing] = useState(false);
  const selectedSignatureRef = useRef('');
  const baselineFormRef = useRef(EMPTY);
  const createReturnIdRef = useRef(null);
  const editable = !readOnly && (mode === 'edit' || mode === 'create');

  function selectRecord(observer) {
    if (editable && String(selectedId || '') === String(observer.id)) return;
    if (hasUnitDetailDraftChanges(mode, form, baselineFormRef.current)
      && !confirm('ทิ้งข้อมูลผู้ตรวจการณ์ที่ยังไม่ได้บันทึกหรือไม่?')) return;
    const latest = safeObservers.find((item) => String(item.id) === String(observer.id)) || observer;
    const nextForm = buildForm(latest, scenario);
    selectedSignatureRef.current = unitDetailRecordSignature(latest);
    baselineFormRef.current = nextForm;
    setSelectedId(latest.id);
    setForm(nextForm);
    setMode('view');
    setSourceMissing(false);
    createReturnIdRef.current = null;
  }

  function beginCreate() {
    if (readOnly) return;
    if (hasUnitDetailDraftChanges(mode, form, baselineFormRef.current)
      && !confirm('ทิ้งข้อมูลผู้ตรวจการณ์ที่ยังไม่ได้บันทึกหรือไม่?')) return;
    createReturnIdRef.current = selectedId;
    selectedSignatureRef.current = '';
    baselineFormRef.current = EMPTY;
    setSelectedId(null);
    setForm(EMPTY);
    setMode('create');
    setSourceMissing(false);
  }

  function beginEdit(event) {
    event?.preventDefault();
    event?.stopPropagation();
    if (readOnly || !selectedId) return;
    const latest = safeObservers.find((item) => String(item.id) === String(selectedId));
    if (!latest) return;
    const nextForm = buildForm(latest, scenario);
    selectedSignatureRef.current = unitDetailRecordSignature(latest);
    baselineFormRef.current = nextForm;
    setForm(nextForm);
    setMode('edit');
    setSourceMissing(false);
  }

  function cancelAction() {
    if (mode === 'create' && createReturnIdRef.current) {
      const previous = safeObservers.find((item) => String(item.id) === String(createReturnIdRef.current));
      createReturnIdRef.current = null;
      if (previous) {
        const nextForm = buildForm(previous, scenario);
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
      const latest = safeObservers.find((item) => String(item.id) === String(selectedId));
      if (latest) {
        const nextForm = buildForm(latest, scenario);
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
    if (!initialEditId || String(selectedId || '') === String(initialEditId)) return;
    const observer = safeObservers.find((item) => String(item.id) === String(initialEditId));
    if (observer) selectRecord(observer);
  }, [initialEditId, safeObservers]);

  useEffect(() => {
    const result = reconcileUnitDetailRecord({
      mode,
      selectedId,
      records: safeObservers,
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
      const nextForm = buildForm(result.record, scenario);
      selectedSignatureRef.current = result.signature;
      baselineFormRef.current = nextForm;
      setForm(nextForm);
    }
    setSourceMissing(false);
  }, [mode, selectedId, safeObservers, scenario]);

  async function handleSave(event) {
    event?.preventDefault();
    event?.stopPropagation();
    if (readOnly) return;
    if (sourceMissing) {
      toast.error('ผู้ตรวจการณ์นี้ถูกลบจากระบบแล้ว กรุณายกเลิกเพื่อโหลดข้อมูลล่าสุด');
      return;
    }
    if (!form.callSign.trim() || !form.name.trim()) {
      toast.error('กรอก Call Sign และชื่อ/ตำแหน่ง');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...form,
        easting: normalizeScenarioGridInput(form.easting),
        northing: normalizeScenarioGridInput(form.northing),
      };
      let saved;
      if (mode === 'edit' && selectedId) {
        const { data } = await api.put(`/observers/${selectedId}`, payload);
        saved = data;
        onUpdate(safeObservers.map((observer) => (observer.id === selectedId ? data : observer)));
        toast.success('แก้ไขแล้ว');
      } else {
        const { data } = await api.post(`/scenarios/${scenarioId}/observers`, payload);
        saved = data;
        onUpdate([...safeObservers, data]);
        toast.success('เพิ่ม Observer แล้ว');
      }
      const nextForm = buildForm(saved, scenario);
      selectedSignatureRef.current = unitDetailRecordSignature(saved);
      baselineFormRef.current = nextForm;
      setSelectedId(saved.id);
      setForm(nextForm);
      setMode('view');
      setSourceMissing(false);
      createReturnIdRef.current = null;
    } catch (error) {
      toast.error(error.response?.data?.error || 'บันทึกไม่ได้');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id) {
    if (readOnly || !confirm('ลบ Observer นี้?')) return;
    try {
      await api.delete(`/observers/${id}`);
      onUpdate(safeObservers.filter((observer) => observer.id !== id));
      if (String(selectedId || '') === String(id)) {
        selectedSignatureRef.current = '';
        baselineFormRef.current = EMPTY;
        setSelectedId(null);
        setForm(EMPTY);
        setMode('empty');
        setSourceMissing(false);
      }
      toast.success('ลบแล้ว');
    } catch (error) {
      toast.error(error.response?.data?.error || 'ลบไม่ได้');
    }
  }

  return (
    <div className={`unit-manager-layout ${readOnly ? 'is-read-only' : ''}`}>
      <div className="unit-manager-list-pane">
        <div className="unit-manager-pane-heading"><span>รายการ Observer</span><strong>{safeObservers.length}</strong></div>
        <div className="unit-manager-list">
          {safeObservers.length === 0 && <div className="unit-manager-empty-list">ยังไม่มี Observer</div>}
          {safeObservers.map((observer) => (
            <div
              key={observer.id}
              className={`unit-manager-row ${String(selectedId || '') === String(observer.id) ? 'is-selected' : ''}`}
              role="button"
              tabIndex={0}
              aria-pressed={String(selectedId || '') === String(observer.id)}
              onClick={() => selectRecord(observer)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  selectRecord(observer);
                }
              }}
            >
              <div className="unit-manager-row-main unit-manager-two-line-record">
                <span className="unit-manager-record-primary">{observer.callSign}{observer.shortName ? ` [${observer.shortName}]` : ''}</span>
                <span className="unit-manager-record-secondary">
                  {observer.name}
                  {observer.easting != null && scenario ? ` · ${formatScenarioGridCoord(observer.easting, scenario.llhcEasting)} ${formatScenarioGridCoord(observer.northing, scenario.llhcNorthing)}${observer.altitude ? ` ALT ${observer.altitude}` : ''}` : ''}
                </span>
              </div>
              {!readOnly && (
                <button type="button" className="unit-manager-delete-button" onClick={(event) => { event.stopPropagation(); handleDelete(observer.id); }} aria-label={`ลบ Observer ${observer.callSign}`} title="ลบ">
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              )}
            </div>
          ))}
        </div>
        {!readOnly && (
          <div className="unit-manager-list-footer">
            <button type="button" className="btn-primary unit-manager-add-button" onClick={beginCreate}>เพิ่มผู้ตรวจการณ์</button>
          </div>
        )}
      </div>

      <div className={`unit-manager-form-pane ${!editable ? 'is-read-only' : ''}`}>
        {mode === 'empty' ? (
          <div className="unit-manager-detail-empty"><strong>เลือก Observer</strong><span>เลือกรายการทางซ้ายเพื่อดูรายละเอียด</span></div>
        ) : (
          <form onSubmit={(event) => event.preventDefault()} className="unit-manager-detail-form">
            <div className="unit-manager-form-scroll">
              <div className="unit-manager-form-title">{mode === 'create' ? 'เพิ่ม Observer ใหม่' : 'รายละเอียด Observer'}</div>
              {sourceMissing && <div className="mb-2 border border-red-500/60 bg-red-950/30 px-3 py-2 text-detail text-red-200">ผู้ตรวจการณ์นี้ถูกลบจากระบบแล้ว กรุณายกเลิกเพื่อโหลดข้อมูลล่าสุด</div>}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                <div>
                  <label className="field-label">Call Sign *</label>
                  <input className="input-field text-xs" value={form.callSign} readOnly={!editable} onChange={(event) => setForm((current) => ({ ...current, callSign: event.target.value }))} placeholder="C19, ALPHA 1" />
                </div>
                <div>
                  <label className="field-label">ตำแหน่ง *</label>
                  <input className="input-field text-xs" value={form.name} readOnly={!editable} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} placeholder="ร.อ.สมชาย / ผส.1" />
                </div>
                <div>
                  <label className="field-label">ตำแหน่งย่อ</label>
                  <input className="input-field text-xs" value={form.shortName} readOnly={!editable} onChange={(event) => setForm((current) => ({ ...current, shortName: event.target.value }))} placeholder="ผส.1 / FO-1" />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                <div>
                  <label className="field-label">Easting (ที่อยู่ตนเอง)</label>
                  <GridCoordinateInput className="input-field text-xs" value={form.easting} disabled={!editable} onValueChange={(value) => setForm((current) => ({ ...current, easting: value }))} placeholder="3899" />
                </div>
                <div>
                  <label className="field-label">Northing</label>
                  <GridCoordinateInput className="input-field text-xs" value={form.northing} disabled={!editable} onValueChange={(value) => setForm((current) => ({ ...current, northing: value }))} placeholder="6718" />
                </div>
                <div>
                  <label className="field-label">Altitude (m)</label>
                  <input className="input-field text-xs" type="number" value={form.altitude} readOnly={!editable} onChange={(event) => setForm((current) => ({ ...current, altitude: event.target.value }))} placeholder="180" />
                </div>
              </div>
            </div>
            {!readOnly && (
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
            )}
          </form>
        )}
      </div>
    </div>
  );
}
