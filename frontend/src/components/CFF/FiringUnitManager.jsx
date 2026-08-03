import React, { useState } from 'react';
import api from '../../utils/api';
import toast from 'react-hot-toast';

const DEFAULT_GUN_COUNT = 4;

function computeBatteryMvv(gunMvvs) {
  if (!Array.isArray(gunMvvs) || gunMvvs.length === 0) return null;
  const valid = gunMvvs.map((g) => g.mvv).filter((v) => v !== '' && v != null && Number.isFinite(Number(v)));
  if (valid.length === 0) return null;
  return valid.reduce((sum, v) => sum + Number(v), 0) / valid.length;
}

function buildGunMvvsArray(count, existing) {
  const n = Math.max(0, Math.min(24, Number(count) || 0));
  return Array.from({ length: n }, (_, i) => ({
    gun: i + 1,
    mvv: existing[i]?.mvv ?? '',
    rangeOffset: existing[i]?.rangeOffset ?? '',
    lateralOffset: existing[i]?.lateralOffset ?? '',
  }));
}

function createEmptyForm() {
  return {
    callSign: '', unitName: '', shortName: '',
    azimuthOfLay: '', deflection: '',
    gunCount: DEFAULT_GUN_COUNT,
    gunMvvs: buildGunMvvsArray(DEFAULT_GUN_COUNT, []),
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

function normalizePrimaryGun(value, gunCount) {
  const count = Number(gunCount) || 0;
  const gun = Number(value) || 1;
  if (count <= 0) return 1;
  return gun >= 1 && gun <= count ? gun : 1;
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

export default function FiringUnitManager({ scenarioId, units, onUpdate }) {
  const safeUnits = Array.isArray(units) ? units : [];
  const [form, setForm] = useState(() => createEmptyForm());
  const [editId, setEditId] = useState(null);
  const [saving, setSaving] = useState(false);

  function startEdit(u) {
    const existingMvvs = Array.isArray(u.gunMvvs) ? u.gunMvvs : [];
    setEditId(u.id);
    setForm({
      callSign: u.callSign,
      unitName: u.unitName,
      shortName: u.shortName ?? '',
      azimuthOfLay: u.azimuthOfLay ?? '',
      deflection: u.deflection ?? '',
      gunCount: u.gunCount ?? '',
      gunMvvs: existingMvvs,
      sop: {
        ...(u.sop && typeof u.sop === 'object' ? u.sop : {}),
        primaryGun: normalizePrimaryGun(u.sop?.primaryGun, u.gunCount),
      },
    });
  }

  function cancelEdit() { setEditId(null); setForm(createEmptyForm()); }

  function handleGunCountChange(value) {
    const count = value === '' ? '' : Math.max(0, Math.min(24, Number(value) || 0));
    const newMvvs = count === '' ? [] : buildGunMvvsArray(count, form.gunMvvs);
    setForm((f) => ({
      ...f,
      gunCount: value === '' ? '' : count,
      gunMvvs: newMvvs,
      sop: {
        ...(f.sop && typeof f.sop === 'object' ? f.sop : {}),
        primaryGun: normalizePrimaryGun(f.sop?.primaryGun, count),
      },
    }));
  }

  function handlePrimaryGunChange(value) {
    const primaryGun = normalizePrimaryGun(value, form.gunCount);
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

  async function handleSave(e) {
    e.preventDefault();
    if (!form.callSign.trim() || !form.unitName.trim()) { toast.error('กรอก Call Sign และชื่อหน่วย'); return; }
    setSaving(true);
    try {
      const primaryGun = normalizePrimaryGun(form.sop?.primaryGun, form.gunCount);
      const parsedMvvs = form.gunMvvs.map((g) => ({
        gun: g.gun,
        mvv: g.mvv === '' || g.mvv == null ? null : Number(g.mvv),
        rangeOffset: Number(g.gun) === primaryGun || g.rangeOffset === '' || g.rangeOffset == null ? 0 : Number(g.rangeOffset),
        lateralOffset: Number(g.gun) === primaryGun || g.lateralOffset === '' || g.lateralOffset == null ? 0 : Number(g.lateralOffset),
      }));
      const payload = {
        ...form,
        gunCount: form.gunCount === '' ? null : Number(form.gunCount),
        gunMvvs: parsedMvvs.length > 0 ? parsedMvvs : null,
        sop: {
          ...(form.sop && typeof form.sop === 'object' ? form.sop : {}),
          primaryGun,
        },
      };
      if (editId) {
        const { data } = await api.put(`/firing-units/${editId}`, payload);
        onUpdate(safeUnits.map((u) => (u.id === editId ? data : u)));
        toast.success('แก้ไขแล้ว');
      } else {
        const { data } = await api.post(`/scenarios/${scenarioId}/firing-units`, payload);
        onUpdate([...safeUnits, data]);
        toast.success('เพิ่มหน่วยยิงแล้ว');
      }
      cancelEdit();
    } catch (err) {
      toast.error(err.response?.data?.error || 'บันทึกไม่ได้');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id) {
    if (!confirm('ลบหน่วยยิงนี้?')) return;
    try {
      await api.delete(`/firing-units/${id}`);
      onUpdate(safeUnits.filter((u) => u.id !== id));
      if (editId === id) cancelEdit();
      toast.success('ลบแล้ว');
    } catch (err) {
      toast.error(err.response?.data?.error || 'ลบไม่ได้');
    }
  }

  const gunCount = Number(form.gunCount) || 0;
  const primaryGun = normalizePrimaryGun(form.sop?.primaryGun, gunCount);

  return (
    <div className="unit-manager-layout unit-manager-layout-firing">
      <div className="unit-manager-list-pane">
        <div className="unit-manager-list">
        {safeUnits.length === 0 && <div className="text-xs text-fdc-muted text-center py-3">ยังไม่มีหน่วยยิง</div>}
        {safeUnits.map((u) => {
          const unitBatteryMvv = computeBatteryMvv(u.gunMvvs);
          return (
            <div key={u.id} className={`unit-manager-row ${editId === u.id ? 'is-editing' : ''}`}>
              <div className="unit-manager-row-main unit-firing-record">
                <div className="unit-firing-record-line unit-firing-record-title">
                  <span className="unit-firing-call-sign">{u.unitName}</span>
                  <span>{u.callSign}</span>
                  {u.shortName && <span className="unit-firing-short-name">[{u.shortName}]</span>}
                </div>
                <div className="unit-firing-record-line unit-firing-record-meta">
                  <span className="unit-firing-record-token">
                    AZ <span className="unit-firing-record-value">{formatFourDigitValue(u.azimuthOfLay)}</span>
                  </span>
                  <span className="unit-firing-record-separator">/</span>
                  <span className="unit-firing-record-token">
                    DF <span className="unit-firing-record-value">{formatFourDigitValue(u.deflection)}</span>
                  </span>
                  <span className="unit-firing-record-separator">/</span>
                  <span className="unit-firing-record-token">
                    <span className="unit-firing-record-value">{formatGunCount(u.gunCount)}</span> GUNS
                  </span>
                  <span className="unit-firing-record-separator">/</span>
                  <span className="unit-firing-record-token">
                    MVV <span className="unit-firing-record-value">{formatBatteryMvv(unitBatteryMvv)}</span>
                  </span>
                </div>
              </div>
              <div className="unit-manager-row-actions">
                <button type="button" className="btn-secondary text-xs py-0.5 px-2" onClick={() => startEdit(u)}>แก้ไข</button>
                <button type="button" className="btn-danger text-xs py-0.5 px-2" onClick={() => handleDelete(u.id)}>ลบ</button>
              </div>
            </div>
          );
        })}
        </div>
      </div>

      <div className="unit-manager-form-pane">
        <div className="unit-manager-form-title">{editId ? 'แก้ไขหน่วยยิง' : 'เพิ่มหน่วยยิงใหม่'}</div>
        <form onSubmit={handleSave} className="space-y-2">
          <div className="unit-firing-identity-grid">
            <div>
              <label className="field-label">Call Sign *</label>
              <input className="input-field text-xs" value={form.callSign} onChange={(e) => setForm((f) => ({ ...f, callSign: e.target.value }))} placeholder="BRAVO, ALPHA" />
            </div>
            <div>
              <label className="field-label">ชื่อหน่วย *</label>
              <input className="input-field text-xs" value={form.unitName} onChange={(e) => setForm((f) => ({ ...f, unitName: e.target.value }))} placeholder="แบตเตอรี่ ข / ร้อย บ." />
            </div>
            <div>
              <label className="field-label">นามหน่วยแบบย่อ</label>
              <input className="input-field text-xs" value={form.shortName} onChange={(e) => setForm((f) => ({ ...f, shortName: e.target.value }))} placeholder="บจ.1 / A-1" />
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            <div>
              <label className="field-label">Azimuth Of Lay</label>
              <input className="input-field text-xs" type="number" value={form.azimuthOfLay} onChange={(e) => setForm((f) => ({ ...f, azimuthOfLay: e.target.value }))} placeholder="3200" />
            </div>
            <div>
              <label className="field-label">Deflection</label>
              <input className="input-field text-xs" type="number" value={form.deflection} onChange={(e) => setForm((f) => ({ ...f, deflection: e.target.value }))} placeholder="3200" />
            </div>
          </div>
          {/* MVV Section */}
          <div className="border-t border-gray-700 pt-2 space-y-2">
            <div className="flex items-center justify-between">
              <label className="field-label mb-0">จำนวนกระบอกปืน (MVV)</label>
              <div className="flex items-center gap-2">
                {gunCount > 0 && (
                  <select
                    className="input-field text-xs w-28"
                    value={primaryGun}
                    onChange={(e) => handlePrimaryGunChange(e.target.value)}
                    title="เลือกปืนหลัก พิกัด Firing Unit จะถือเป็นตำแหน่งปืนนี้"
                  >
                    {Array.from({ length: gunCount }, (_, index) => index + 1).map((gun) => (
                      <option key={gun} value={gun}>ปืนหลัก {gun}</option>
                    ))}
                  </select>
                )}
                <input
                  className="input-field unit-gun-count-input text-xs w-20 text-center"
                  type="number"
                  min="0"
                  max="24"
                  value={form.gunCount}
                  onChange={(e) => handleGunCountChange(e.target.value)}
                  placeholder="4"
                />
              </div>
            </div>

            {gunCount > 0 && (
              <div className="space-y-1.5">
                <div className="unit-gun-grid">
                  {form.gunMvvs.map((g, i) => {
                    const isPrimaryGun = Number(g.gun) === primaryGun;
                    const rangeOffset = isPrimaryGun ? 0 : g.rangeOffset;
                    const lateralOffset = isPrimaryGun ? 0 : g.lateralOffset;
                    const rangeDirection = offsetDirection(rangeOffset, 'front', 'rear');
                    const lateralDirection = offsetDirection(lateralOffset, 'left', 'right');
                    return (
                      <div key={g.gun} className={`unit-gun-row ${isPrimaryGun ? 'is-primary' : ''}`}>
                        <label className="unit-gun-label">
                          <span>กบ.{g.gun}</span>
                          {isPrimaryGun && <span className="rounded border border-fdc-lime/50 px-1 py-0.5 text-micro text-fdc-lime">ปืนหลัก</span>}
                        </label>
                        <div className="unit-gun-field unit-gun-mvv-field">
                          <label className="sr-only">MVV กบ.{g.gun}</label>
                          <input
                            className="input-field text-xs text-center w-full font-numeric"
                            type="number"
                            step="0.1"
                            value={g.mvv}
                            onChange={(e) => handleGunMvvChange(i, e.target.value)}
                            placeholder="MVV"
                            title="MVV (m/s)"
                          />
                        </div>
                        <button
                          type="button"
                          className={`unit-direction-toggle unit-direction-${rangeDirection}`}
                          disabled={isPrimaryGun}
                          onClick={() => {
                            const nextDirection = rangeDirection === 'front' ? 'rear' : 'front';
                            handleGunRangeOffsetChange(i, signedOffset(nextDirection, offsetMagnitude(g.rangeOffset), 'front'));
                          }}
                          title="ทิศทางหน้า/หลังจากปืนหลักตามแนว AOL"
                        >
                          {rangeDirection === 'front' ? 'หน้า' : 'หลัง'}
                        </button>
                        <div className="unit-gun-field unit-gun-offset-field">
                          <input
                            className="input-field text-xs text-center w-full font-numeric"
                            type="number"
                            min="0"
                            step="1"
                            value={offsetMagnitude(rangeOffset)}
                            disabled={isPrimaryGun}
                            onChange={(e) => handleGunRangeOffsetChange(i, signedOffset(rangeDirection, e.target.value, 'front'))}
                            placeholder="m"
                            title="ระยะหน้า/หลังจากปืนหลักตามแนว AOL (m)"
                          />
                        </div>
                        <button
                          type="button"
                          className={`unit-direction-toggle unit-direction-${lateralDirection}`}
                          disabled={isPrimaryGun}
                          onClick={() => {
                            const nextDirection = lateralDirection === 'left' ? 'right' : 'left';
                            handleGunLateralOffsetChange(i, signedOffset(nextDirection, offsetMagnitude(g.lateralOffset), 'left'));
                          }}
                          title="ทิศทางซ้าย/ขวาจากปืนหลัก ตั้งฉากกับแนว AOL"
                        >
                          {lateralDirection === 'left' ? 'ซ้าย' : 'ขวา'}
                        </button>
                        <div className="unit-gun-field unit-gun-offset-field">
                          <input
                            className="input-field text-xs text-center w-full font-numeric"
                            type="number"
                            min="0"
                            step="1"
                            value={offsetMagnitude(lateralOffset)}
                            disabled={isPrimaryGun}
                            onChange={(e) => handleGunLateralOffsetChange(i, signedOffset(lateralDirection, e.target.value, 'left'))}
                            placeholder="m"
                            title="ระยะซ้าย/ขวาจากปืนหลัก (m)"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="unit-manager-actions unit-manager-actions-end">
            {editId && <button type="button" className="btn-secondary unit-save-button text-xs" onClick={cancelEdit}>ยกเลิก</button>}
            <button className="btn-primary unit-save-button text-xs" type="submit" disabled={saving}>
              {saving ? 'กำลังบันทึก...' : 'บันทึก'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
