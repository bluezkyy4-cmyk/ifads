import React, { useState } from 'react';
import api from '../../utils/api';
import toast from 'react-hot-toast';
const EMPTY = { callSign: '', unitName: '' };

export default function StationManager({ scenarioId, scenario, stations, onUpdate }) {
  const safeStations = Array.isArray(stations) ? stations : [];
  const [form, setForm] = useState(EMPTY);
  const [editId, setEditId] = useState(null);
  const [saving, setSaving] = useState(false);

  function startEdit(s) {
    setEditId(s.id);
    setForm({
      callSign: s.callSign,
      unitName: s.unitName,
    });
  }

  function cancelEdit() { setEditId(null); setForm(EMPTY); }

  async function handleSave(e) {
    e.preventDefault();
    if (!form.callSign.trim() || !form.unitName.trim()) { toast.error('กรอก Call Sign และชื่อหน่วย'); return; }
    setSaving(true);
    try {
      const payload = {
        callSign: form.callSign.trim(),
        unitName: form.unitName.trim(),
      };
      if (editId) {
        const { data } = await api.put(`/stations/${editId}`, payload);
        onUpdate(safeStations.map(s => s.id === editId ? data : s));
        toast.success('แก้ไขแล้ว');
      } else {
        const { data } = await api.post(`/scenarios/${scenarioId}/stations`, payload);
        onUpdate([...safeStations, data]);
        toast.success('เพิ่มสถานีแล้ว');
      }
      cancelEdit();
    } catch (err) {
      toast.error(err.response?.data?.error || 'บันทึกไม่ได้');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id) {
    if (!confirm('ลบสถานี FDC นี้?')) return;
    try {
      await api.delete(`/stations/${id}`);
      onUpdate(safeStations.filter(s => s.id !== id));
      if (editId === id) cancelEdit();
      toast.success('ลบแล้ว');
    } catch (err) {
      toast.error(err.response?.data?.error || 'ลบไม่ได้');
    }
  }

  return (
    <div className="unit-manager-layout">
      <div className="unit-manager-list-pane">
        <div className="unit-manager-pane-heading">
          <span>รายการสถานี</span>
          <strong>{safeStations.length}</strong>
        </div>
        <div className="unit-manager-list">
        {safeStations.length === 0 && <div className="text-xs text-fdc-muted text-center py-3">ยังไม่มีสถานี FDC</div>}
        {safeStations.map(s => (
          <div key={s.id} className={`unit-manager-row ${editId === s.id ? 'is-editing' : ''}`}>
            <div className="unit-manager-row-main">
              <span className="text-fdc-text font-bold mr-2">{s.callSign}</span>
              <span className="text-fdc-text">{s.unitName}</span>
            </div>
            <div className="unit-manager-row-actions">
              <button type="button" className="btn-secondary text-xs py-0.5 px-2" onClick={() => startEdit(s)}>แก้ไข</button>
              <button type="button" className="btn-danger text-xs py-0.5 px-2" onClick={() => handleDelete(s.id)}>ลบ</button>
            </div>
          </div>
        ))}
        </div>
      </div>

      <div className="unit-manager-form-pane">
        <div className="unit-manager-form-title">{editId ? 'แก้ไขสถานี' : 'เพิ่มสถานีใหม่'}</div>
        <form onSubmit={handleSave} className="space-y-2">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            <div>
              <label className="field-label">Call Sign *</label>
              <input className="input-field text-xs" value={form.callSign} onChange={e => setForm(f => ({...f, callSign: e.target.value}))} placeholder="K38, FALCON" />
            </div>
            <div>
              <label className="field-label">ชื่อหน่วย *</label>
              <input className="input-field text-xs" value={form.unitName} onChange={e => setForm(f => ({...f, unitName: e.target.value}))} placeholder="FDC กองพัน 1" />
            </div>
          </div>
          <div className="unit-manager-actions">
            <button className="btn-primary text-xs py-1 px-3" type="submit" disabled={saving}>
              {saving ? 'กำลังบันทึก...' : editId ? 'บันทึกการแก้ไข' : '+ เพิ่มสถานี'}
            </button>
            {editId && <button type="button" className="btn-secondary text-xs py-1 px-3" onClick={cancelEdit}>ยกเลิก</button>}
          </div>
        </form>
      </div>
    </div>
  );
}
