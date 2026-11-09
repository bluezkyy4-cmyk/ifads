import React, { useEffect, useMemo, useState } from 'react';
import api from '../../utils/api';
import toast from 'react-hot-toast';
import { formatFiringUnitName, formatScenarioGridCoord, parseScenarioGridCoord } from '../../utils/military';
import { useScenario } from '../../context/ScenarioContext';
import { activateFiringPointWithSafety } from '../../utils/firingPointActivation';

const EMPTY = {
  firingUnitId: '',
  name: '',
  easting: '',
  northing: '',
  altitude: '',
  setActive: false,
};

function unitLabel(unit) {
  if (!unit) return '—';
  return formatFiringUnitName(unit, unit.id);
}

function formatMil(value) {
  return value == null ? '—' : String(value).padStart(4, '0');
}

function activationToast(result) {
  if (result?.safetyExecuteError) {
    toast.error(result.safetyExecuteError?.response?.data?.error || result.safetyExecuteError?.message || 'Safety execute ไม่สำเร็จ');
    return;
  }
  if (result?.safetyExecuted) {
    toast.success('Active FP / DF 4400 / Safety executed');
    return;
  }
  if (result?.activeAol != null || result?.centeredAol != null) {
    const aol = result.activeAol ?? result.centeredAol;
    toast.success(`Active FP / AOL ${formatMil(aol)}${result?.aolMode === 'manual' ? ' MANUAL' : ''} / DF 4400`);
    return;
  }
  toast.success('Active FP / DF 4400');
}

function getDefaultFiringUnitId(units, initialFiringUnitId) {
  if (initialFiringUnitId !== undefined) {
    if (initialFiringUnitId == null) return '';
    return units.some((unit) => String(unit.id) === String(initialFiringUnitId))
      ? String(initialFiringUnitId)
      : '';
  }
  return units[0]?.id || '';
}

export default function FiringPointManager({
  scenarioId,
  scenario,
  units,
  points,
  onUpdate,
  initialEditPointId = null,
  isolated = false,
  onSaved = null,
  primaryCharge = '',
  initialFiringUnitId = undefined,
}) {
  const { updateSafetyConfig } = useScenario();
  const safeUnits = Array.isArray(units) ? units : [];
  const safePoints = Array.isArray(points) ? points : [];
  const [form, setForm] = useState(() => ({
    ...EMPTY,
    firingUnitId: getDefaultFiringUnitId(safeUnits, initialFiringUnitId),
  }));
  const [editId, setEditId] = useState(null);
  const [saving, setSaving] = useState(false);

  const unitById = useMemo(() => new Map(safeUnits.map((unit) => [unit.id, unit])), [safeUnits]);
  const displayPoints = useMemo(() => {
    if (!isolated) return safePoints;
    if (!initialEditPointId) return [];
    return safePoints.filter((point) => point.id === initialEditPointId);
  }, [initialEditPointId, isolated, safePoints]);
  const showPointList = !isolated;
  const currentEditPoint = useMemo(
    () => (editId ? safePoints.find((point) => point.id === editId) || null : null),
    [editId, safePoints],
  );

  useEffect(() => {
    if (initialEditPointId) return;
    if (initialFiringUnitId !== undefined) {
      const nextFiringUnitId = getDefaultFiringUnitId(safeUnits, initialFiringUnitId);
      setForm((prev) => (prev.firingUnitId === nextFiringUnitId
        ? prev
        : { ...prev, firingUnitId: nextFiringUnitId }));
      return;
    }
    setForm((prev) => (prev.firingUnitId || safeUnits.length === 0 ? prev : { ...prev, firingUnitId: safeUnits[0].id }));
  }, [initialEditPointId, initialFiringUnitId, safeUnits]);

  function resetForm() {
    setEditId(null);
    setForm({ ...EMPTY, firingUnitId: getDefaultFiringUnitId(safeUnits, initialFiringUnitId) });
  }

  function startEdit(point) {
    setEditId(point.id);
    setForm({
      firingUnitId: point.firingUnitId || '',
      name: point.name || '',
      easting: point.easting != null && scenario ? formatScenarioGridCoord(point.easting, scenario.llhcEasting) : '',
      northing: point.northing != null && scenario ? formatScenarioGridCoord(point.northing, scenario.llhcNorthing) : '',
      altitude: point.altitude ?? '',
      setActive: false,
    });
  }

  useEffect(() => {
    if (!initialEditPointId || editId === initialEditPointId) return;
    const point = safePoints.find((item) => item.id === initialEditPointId);
    if (point) startEdit(point);
  }, [initialEditPointId, safePoints, editId, scenario]);

  async function handleSave(event) {
    event.preventDefault();
    if (!form.firingUnitId) {
      toast.error('เลือก Firing Unit');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        firingUnitId: form.firingUnitId,
        name: form.name.trim(),
        easting: form.easting === '' ? '' : parseScenarioGridCoord(form.easting, scenario?.llhcEasting),
        northing: form.northing === '' ? '' : parseScenarioGridCoord(form.northing, scenario?.llhcNorthing),
        altitude: form.altitude,
        setActive: Boolean(form.setActive),
      };
      if (editId) {
        await api.put(`/firing-points/${editId}`, payload);
        toast.success('แก้ไขที่ตั้งยิงแล้ว');
      } else {
        await api.post(`/scenarios/${scenarioId}/firing-points`, payload);
        toast.success('เพิ่มที่ตั้งยิงแล้ว');
      }
      resetForm();
      await onUpdate?.();
      onSaved?.();
    } catch (err) {
      toast.error(err.response?.data?.error || 'บันทึกที่ตั้งยิงไม่ได้');
    } finally {
      setSaving(false);
    }
  }

  async function handleActivate(point) {
    try {
      const activation = await activateFiringPointWithSafety({
        scenario,
        point,
        updateSafetyConfig,
        primaryCharge,
      });
      activationToast(activation);
      await onUpdate?.();
    } catch (err) {
      toast.error(err.response?.data?.error || err.message || 'ตั้ง active ไม่ได้');
    }
  }

  async function handleDelete(point) {
    if (!window.confirm(`ลบที่ตั้งยิง ${point.name || '-'} ? CFF ที่ linked ไว้จะยังอยู่ แต่จะถูก unlink จากที่ตั้งยิงนี้`)) return;
    try {
      const { data } = await api.delete(`/firing-points/${point.id}`);
      if (editId === point.id) resetForm();
      const count = Array.isArray(data?.unlinkedMissionIds) ? data.unlinkedMissionIds.length : 0;
      toast.success(count ? `ลบที่ตั้งยิงแล้ว / unlink CFF ${count} รายการ` : 'ลบที่ตั้งยิงแล้ว');
      await onUpdate?.();
    } catch (err) {
      toast.error(err.response?.data?.error || 'ลบที่ตั้งยิงไม่ได้');
    }
  }

  function handleCancel() {
    if (isolated && currentEditPoint) {
      startEdit(currentEditPoint);
      return;
    }
    resetForm();
  }

  return (
    <div className={`fp-edit-surface ${isolated ? 'isolated' : ''}`}>
      {showPointList && (
        <div className="fp-edit-records">
          {displayPoints.length === 0 ? (
            <div className="py-3 text-center text-xs text-fdc-muted">{isolated ? 'ไม่พบ Firing Point' : 'ยังไม่มี Firing Point'}</div>
          ) : (
            displayPoints.map((point) => {
              const unit = unitById.get(point.firingUnitId);
              const isActive = unit?.activeFiringPointId === point.id;
              return (
                <div key={point.id} className={`fp-edit-record ${isActive ? 'active' : ''}`}>
                  <div className="fp-edit-record-copy">
                    <div className="fp-edit-record-title">
                      <span>{point.name}</span>
                      {isActive && <strong>ACTIVE</strong>}
                    </div>
                    <div className="fp-edit-record-meta">
                      {unitLabel(unit)} · E{scenario ? formatScenarioGridCoord(point.easting, scenario.llhcEasting) : point.easting}
                      {' '}N{scenario ? formatScenarioGridCoord(point.northing, scenario.llhcNorthing) : point.northing}
                      {' '}ALT {point.altitude}
                    </div>
                  </div>
                  <div className="fp-edit-record-actions">
                    {!isActive && (
                      <button type="button" onClick={() => handleActivate(point)}>
                        Active
                      </button>
                    )}
                    <button type="button" onClick={() => startEdit(point)}>
                      แก้ไข
                    </button>
                    <button type="button" className="danger" onClick={() => handleDelete(point)}>
                      ลบ
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      <div className="fp-edit-form-block">
        <form onSubmit={handleSave} className="fp-edit-form">
          <div className="fp-edit-form-grid">
            <label className="fp-edit-field fp-edit-field-unit">
              <span>Firing Unit *</span>
              <select className="input-field text-xs" value={form.firingUnitId} onChange={(event) => setForm((prev) => ({ ...prev, firingUnitId: event.target.value }))} required>
                <option value="">—</option>
                {safeUnits.map((unit) => <option key={unit.id} value={unit.id}>{unitLabel(unit)}</option>)}
              </select>
            </label>
            <label className="fp-edit-field fp-edit-field-name">
              <span>Firing Point *</span>
              <input className="input-field text-xs" value={form.name} onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))} placeholder="BRAVO FP-1" required />
            </label>
            <label className="fp-edit-field">
              <span>Easting</span>
              <input className="input-field text-xs" value={form.easting} onChange={(event) => setForm((prev) => ({ ...prev, easting: event.target.value }))} placeholder="3899" required />
            </label>
            <label className="fp-edit-field">
              <span>Northing</span>
              <input className="input-field text-xs" value={form.northing} onChange={(event) => setForm((prev) => ({ ...prev, northing: event.target.value }))} placeholder="6718" required />
            </label>
            <label className="fp-edit-field">
              <span>Altitude (m)</span>
              <input className="input-field text-xs" type="number" value={form.altitude} onChange={(event) => setForm((prev) => ({ ...prev, altitude: event.target.value }))} placeholder="150" required />
            </label>
          </div>
          <div className="fp-edit-actions">
            <button className="btn-primary px-3 py-1 text-xs" type="submit" disabled={saving || safeUnits.length === 0}>
              {saving ? 'กำลังบันทึก...' : editId ? 'บันทึก' : '+ เพิ่มที่ตั้งยิง'}
            </button>
            <button type="button" className="btn-secondary px-3 py-1 text-xs" onClick={handleCancel}>ยกเลิก</button>
            {editId && currentEditPoint && (
              <button type="button" className="btn-danger fp-edit-delete-btn px-3 py-1 text-xs" onClick={() => handleDelete(currentEditPoint)}>
                ลบที่ตั้งยิง
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
