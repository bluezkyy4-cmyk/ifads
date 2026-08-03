import React, { useState } from 'react';
import api from '../../utils/api';
import toast from 'react-hot-toast';
import { formatScenarioGridCoord, parseScenarioGridCoord } from '../../utils/military';

const EMPTY = { callSign: '', name: '', shortName: '', easting: '', northing: '', altitude: '' };

export default function ObserverManager({ scenarioId, scenario, observers, onUpdate, readOnly = false }) {
  const safeObservers = Array.isArray(observers) ? observers : [];
  const [form, setForm] = useState(EMPTY);
  const [editId, setEditId] = useState(null);
  const [saving, setSaving] = useState(false);

  function startEdit(o) {
    if (readOnly) return;
    setEditId(o.id);
    setForm({
      callSign: o.callSign,
      name: o.name,
      shortName: o.shortName ?? '',
      easting: o.easting != null && scenario ? formatScenarioGridCoord(o.easting, scenario.llhcEasting) : (o.easting ?? ''),
      northing: o.northing != null && scenario ? formatScenarioGridCoord(o.northing, scenario.llhcNorthing) : (o.northing ?? ''),
      altitude: o.altitude ?? '',
    });
  }

  function cancelEdit() { setEditId(null); setForm(EMPTY); }

  async function handleSave(e) {
    e.preventDefault();
    if (readOnly) return;
    if (!form.callSign.trim() || !form.name.trim()) { toast.error('กรอก Call Sign และชื่อ/ตำแหน่ง'); return; }
    setSaving(true);
    try {
      const payload = {
        ...form,
        easting: form.easting === '' ? '' : parseScenarioGridCoord(form.easting, scenario?.llhcEasting),
        northing: form.northing === '' ? '' : parseScenarioGridCoord(form.northing, scenario?.llhcNorthing),
      };
      if (editId) {
        const { data } = await api.put(`/observers/${editId}`, payload);
        onUpdate(safeObservers.map(o => o.id === editId ? data : o));
        toast.success('แก้ไขแล้ว');
      } else {
        const { data } = await api.post(`/scenarios/${scenarioId}/observers`, payload);
        onUpdate([...safeObservers, data]);
        toast.success('เพิ่ม Observer แล้ว');
      }
      cancelEdit();
    } catch (err) {
      toast.error(err.response?.data?.error || 'บันทึกไม่ได้');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id) {
    if (readOnly) return;
    if (!confirm('ลบ Observer นี้?')) return;
    try {
      await api.delete(`/observers/${id}`);
      onUpdate(safeObservers.filter(o => o.id !== id));
      if (editId === id) cancelEdit();
      toast.success('ลบแล้ว');
    } catch (err) {
      toast.error(err.response?.data?.error || 'ลบไม่ได้');
    }
  }

  return (
    <div className={`unit-manager-layout ${readOnly ? 'is-read-only' : ''}`}>
      <div className="unit-manager-list-pane">
        <div className="unit-manager-pane-heading">
          <span>รายการ Observer</span>
          <strong>{safeObservers.length}</strong>
        </div>
        <div className="unit-manager-list">
        {safeObservers.length === 0 && <div className="text-xs text-fdc-muted text-center py-3">ยังไม่มี Observer</div>}
        {safeObservers.map(o => (
          <div key={o.id} className={`unit-manager-row ${editId === o.id ? 'is-editing' : ''}`}>
            <div className="unit-manager-row-main">
              <span className="text-fdc-text font-bold mr-2">{o.callSign}</span>
              <span className="text-fdc-text">{o.name}</span>
              {o.shortName && <span className="text-cyan-300 ml-2">[{o.shortName}]</span>}
              {o.easting != null && scenario && <span className="text-fdc-muted ml-2">E{formatScenarioGridCoord(o.easting, scenario.llhcEasting)} N{formatScenarioGridCoord(o.northing, scenario.llhcNorthing)}{o.altitude ? ` / ${o.altitude}` : ''}</span>}
            </div>
            {!readOnly && (
              <div className="unit-manager-row-actions">
                <button type="button" className="btn-secondary text-xs py-0.5 px-2" onClick={() => startEdit(o)}>แก้ไข</button>
                <button type="button" className="btn-danger text-xs py-0.5 px-2" onClick={() => handleDelete(o.id)}>ลบ</button>
              </div>
            )}
          </div>
        ))}
        </div>
      </div>

      {!readOnly && (
      <div className="unit-manager-form-pane">
        <div className="unit-manager-form-title">{editId ? 'แก้ไข Observer' : 'เพิ่ม Observer ใหม่'}</div>
        <form onSubmit={handleSave} className="space-y-2">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            <div>
              <label className="field-label">Call Sign *</label>
              <input className="input-field text-xs" value={form.callSign} onChange={e => setForm(f => ({...f, callSign: e.target.value}))} placeholder="C19, ALPHA 1" />
            </div>
            <div>
              <label className="field-label">ตำแหน่ง *</label>
              <input className="input-field text-xs" value={form.name} onChange={e => setForm(f => ({...f, name: e.target.value}))} placeholder="ร.อ.สมชาย / ผส.1" />
            </div>
            <div>
              <label className="field-label">ตำแหน่งย่อ</label>
              <input className="input-field text-xs" value={form.shortName} onChange={e => setForm(f => ({...f, shortName: e.target.value}))} placeholder="ผส.1 / FO-1" />
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            <div>
              <label className="field-label">Easting (ที่อยู่ตนเอง)</label>
              <input className="input-field text-xs" type="number" value={form.easting} onChange={e => setForm(f => ({...f, easting: e.target.value}))} placeholder="3899" />
            </div>
            <div>
              <label className="field-label">Northing</label>
              <input className="input-field text-xs" type="number" value={form.northing} onChange={e => setForm(f => ({...f, northing: e.target.value}))} placeholder="6718" />
            </div>
            <div>
              <label className="field-label">Altitude (m)</label>
              <input className="input-field text-xs" type="number" value={form.altitude} onChange={e => setForm(f => ({...f, altitude: e.target.value}))} placeholder="180" />
            </div>
          </div>
          <div className="unit-manager-actions">
            <button className="btn-primary text-xs py-1 px-3" type="submit" disabled={saving}>
              {saving ? 'กำลังบันทึก...' : editId ? 'บันทึกการแก้ไข' : '+ เพิ่ม Observer'}
            </button>
            {editId && <button type="button" className="btn-secondary text-xs py-1 px-3" onClick={cancelEdit}>ยกเลิก</button>}
          </div>
        </form>
      </div>
      )}
    </div>
  );
}
