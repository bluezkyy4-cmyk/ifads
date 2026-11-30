import React, { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../utils/api';
import { invalidateFiringTableCache } from '../utils/firingTableRepository';
import toast from 'react-hot-toast';
import { getFiringTableColumnLabel } from '../utils/firingTableLabels';
import UserApprovalPanel from '../components/admin/UserApprovalPanel';
import AlertSoundSettingsButton from '../components/common/AlertSoundSettingsButton';

function formatValue(value) {
  return value == null || value === '' ? '—' : String(value);
}

function getColumns(rows) {
  if (!Array.isArray(rows) || rows.length === 0 || !rows[0] || typeof rows[0] !== 'object') return [];
  return Reflect.ownKeys(rows[0]).filter((key) => typeof key === 'string');
}

function getColumnWidth(columns) {
  return `${Math.max(100, columns.length * 92)}px`;
}

export default function AdminPage() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('user-approval');
  const [tables, setTables] = useState([]);
  const [selected, setSelected] = useState(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef(null);
  const [newForm, setNewForm] = useState({ name: '', weaponType: '', charge: '' });
  const [scenarios, setScenarios] = useState([]);
  const [scenarioDetail, setScenarioDetail] = useState(null);
  const [gunlineDevices, setGunlineDevices] = useState([]);
  const [savingDevice, setSavingDevice] = useState(false);
  const [editingDeviceId, setEditingDeviceId] = useState('');
  const [deviceForm, setDeviceForm] = useState({
    username: '',
    password: '',
    displayName: '',
    scenarioId: '',
    firingUnitId: '',
    gunNumber: '1',
    active: true,
  });
  const [observerUsers, setObserverUsers] = useState([]);
  const [observerScenarioDetail, setObserverScenarioDetail] = useState(null);
  const [savingObserverUser, setSavingObserverUser] = useState(false);
  const [editingObserverUserId, setEditingObserverUserId] = useState('');
  const [observerUserForm, setObserverUserForm] = useState({
    username: '',
    password: '',
    displayName: '',
    scenarioId: '',
    observerId: '',
    active: true,
  });
  const [xoUsers, setXoUsers] = useState([]);
  const [xoScenarioDetail, setXoScenarioDetail] = useState(null);
  const [savingXoUser, setSavingXoUser] = useState(false);
  const [editingXoUserId, setEditingXoUserId] = useState('');
  const [xoUserForm, setXoUserForm] = useState({
    username: '',
    password: '',
    displayName: '',
    scenarioId: '',
    firingUnitId: '',
    active: true,
  });

  useEffect(() => {
    api.get('/firing-tables').then(r => setTables(r.data)).catch(() => toast.error('โหลด firing tables ไม่ได้'));
    api.get('/scenarios').then(r => {
      setScenarios(r.data || []);
      const firstId = r.data?.[0]?.id || '';
      if (firstId) setDeviceForm(f => ({ ...f, scenarioId: firstId }));
      if (firstId) setObserverUserForm(f => ({ ...f, scenarioId: firstId }));
      if (firstId) setXoUserForm(f => ({ ...f, scenarioId: firstId }));
    }).catch(() => toast.error('โหลด scenarios ไม่ได้'));
    loadGunlineDevices();
    loadObserverUsers();
    loadXoUsers();
  }, []);

  useEffect(() => {
    if (!deviceForm.scenarioId) {
      setScenarioDetail(null);
      return;
    }
    api.get(`/scenarios/${deviceForm.scenarioId}`)
      .then(r => {
        setScenarioDetail(r.data);
        const units = r.data?.firingUnits || [];
        if (!units.some(unit => unit.id === deviceForm.firingUnitId)) {
          setDeviceForm(f => ({ ...f, firingUnitId: units[0]?.id || '' }));
        }
      })
      .catch(() => toast.error('โหลด scenario detail ไม่ได้'));
  }, [deviceForm.scenarioId]);

  useEffect(() => {
    if (!observerUserForm.scenarioId) {
      setObserverScenarioDetail(null);
      return;
    }
    api.get(`/scenarios/${observerUserForm.scenarioId}`)
      .then(r => {
        setObserverScenarioDetail(r.data);
        const observers = r.data?.observers || [];
        if (!observers.some(observer => observer.id === observerUserForm.observerId)) {
          setObserverUserForm(f => ({ ...f, observerId: observers[0]?.id || '' }));
        }
      })
      .catch(() => toast.error('โหลด observer scenario detail ไม่ได้'));
  }, [observerUserForm.scenarioId]);

  useEffect(() => {
    if (!xoUserForm.scenarioId) {
      setXoScenarioDetail(null);
      return;
    }
    api.get(`/scenarios/${xoUserForm.scenarioId}`)
      .then(r => {
        setXoScenarioDetail(r.data);
        const units = r.data?.firingUnits || [];
        if (!units.some(unit => unit.id === xoUserForm.firingUnitId)) {
          setXoUserForm(f => ({ ...f, firingUnitId: units[0]?.id || '' }));
        }
      })
      .catch(() => toast.error('โหลด XO scenario detail ไม่ได้'));
  }, [xoUserForm.scenarioId]);

  async function loadGunlineDevices() {
    const { data } = await api.get('/gunline/admin/devices');
    setGunlineDevices(data || []);
  }

  async function loadObserverUsers() {
    const { data } = await api.get('/observer/admin/users');
    setObserverUsers(data || []);
  }

  async function loadXoUsers() {
    const { data } = await api.get('/xo/admin/users');
    setXoUsers(data || []);
  }

  async function handleUpload(e) {
    e.preventDefault();
    const file = fileRef.current?.files[0];
    if (!file) { toast.error('เลือกไฟล์ก่อน'); return; }
    setUploading(true);
    const fd = new FormData();
    fd.append('file', file);
    fd.append('name', newForm.name);
    fd.append('weaponType', newForm.weaponType);
    fd.append('charge', newForm.charge);
    try {
      const { data } = await api.post('/firing-tables/upload-csv', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      invalidateFiringTableCache();
      setTables(prev => [...prev, data]);
      toast.success('Upload สำเร็จ: ' + data.name);
      setNewForm({ name: '', weaponType: '', charge: '' });
      if (fileRef.current) fileRef.current.value = '';
    } catch (err) {
      toast.error(err.response?.data?.error || 'Upload ไม่ได้');
    } finally {
      setUploading(false);
    }
  }

  async function deleteTable(id) {
    if (!confirm('ลบ Firing Table นี้?')) return;
    await api.delete(`/firing-tables/${id}`);
    invalidateFiringTableCache();
    setTables(prev => prev.filter(t => t.id !== id));
    if (selected?.id === id) setSelected(null);
    toast.success('ลบแล้ว');
  }

  async function loadDetail(ft) {
    const { data } = await api.get(`/firing-tables/${ft.id}`);
    setSelected(data);
  }

  function resetDeviceForm(next = {}) {
    setEditingDeviceId('');
    setDeviceForm({
      username: '',
      password: '',
      displayName: '',
      scenarioId: next.scenarioId || deviceForm.scenarioId || scenarios[0]?.id || '',
      firingUnitId: next.firingUnitId || deviceForm.firingUnitId || '',
      gunNumber: next.gunNumber || '1',
      active: true,
    });
  }

  function editDevice(device) {
    setEditingDeviceId(device.id);
    setDeviceForm({
      username: device.user?.username || '',
      password: '',
      displayName: device.user?.displayName || '',
      scenarioId: device.scenarioId || '',
      firingUnitId: device.firingUnitId || '',
      gunNumber: String(device.gunNumber || 1),
      active: Boolean(device.active),
    });
    setActiveTab('gunline-devices');
  }

  async function saveGunlineDevice(e) {
    e.preventDefault();
    if (!deviceForm.scenarioId || !deviceForm.firingUnitId || !deviceForm.gunNumber) {
      toast.error('เลือก Scenario / Unit / Gun No. ให้ครบ');
      return;
    }
    if (!editingDeviceId && (!deviceForm.username || !deviceForm.password)) {
      toast.error('กรอก Username และ Password สำหรับเครื่องปืน');
      return;
    }
    setSavingDevice(true);
    try {
      const payload = {
        username: deviceForm.username.trim(),
        ...(deviceForm.password ? { password: deviceForm.password } : {}),
        displayName: deviceForm.displayName.trim() || deviceForm.username.trim(),
        scenarioId: deviceForm.scenarioId,
        firingUnitId: deviceForm.firingUnitId,
        gunNumber: Number(deviceForm.gunNumber),
        active: Boolean(deviceForm.active),
      };
      if (editingDeviceId) {
        await api.put(`/gunline/admin/devices/${editingDeviceId}`, payload);
        toast.success('บันทึก Gunline device แล้ว');
      } else {
        await api.post('/gunline/admin/devices', payload);
        toast.success('สร้าง Gunline device แล้ว');
      }
      await loadGunlineDevices();
      resetDeviceForm(payload);
    } catch (err) {
      toast.error(err.response?.data?.error || 'บันทึก Gunline device ไม่สำเร็จ');
    } finally {
      setSavingDevice(false);
    }
  }

  async function deactivateDevice(device) {
    if (!confirm(`ปิดใช้งาน ${device.user?.username || 'device'} ?`)) return;
    await api.delete(`/gunline/admin/devices/${device.id}`);
    await loadGunlineDevices();
    toast.success('ปิดใช้งานแล้ว');
  }

  function resetObserverUserForm(next = {}) {
    setEditingObserverUserId('');
    setObserverUserForm({
      username: '',
      password: '',
      displayName: '',
      scenarioId: next.scenarioId || observerUserForm.scenarioId || scenarios[0]?.id || '',
      observerId: next.observerId || observerUserForm.observerId || '',
      active: true,
    });
  }

  function editObserverUser(mapping) {
    setEditingObserverUserId(mapping.id);
    setObserverUserForm({
      username: mapping.user?.username || '',
      password: '',
      displayName: mapping.user?.displayName || '',
      scenarioId: mapping.scenarioId || '',
      observerId: mapping.observerId || '',
      active: Boolean(mapping.active),
    });
    setActiveTab('observer-users');
  }

  async function saveObserverUser(e) {
    e.preventDefault();
    if (!observerUserForm.scenarioId || !observerUserForm.observerId) {
      toast.error('เลือก Scenario และ Observer ให้ครบ');
      return;
    }
    if (!editingObserverUserId && (!observerUserForm.username || !observerUserForm.password)) {
      toast.error('กรอก Username และ Password สำหรับ Observer');
      return;
    }
    setSavingObserverUser(true);
    try {
      const payload = {
        username: observerUserForm.username.trim(),
        ...(observerUserForm.password ? { password: observerUserForm.password } : {}),
        displayName: observerUserForm.displayName.trim() || observerUserForm.username.trim(),
        scenarioId: observerUserForm.scenarioId,
        observerId: observerUserForm.observerId,
        active: Boolean(observerUserForm.active),
      };
      if (editingObserverUserId) {
        await api.put(`/observer/admin/users/${editingObserverUserId}`, payload);
        toast.success('บันทึก Observer user แล้ว');
      } else {
        await api.post('/observer/admin/users', payload);
        toast.success('สร้าง Observer user แล้ว');
      }
      await loadObserverUsers();
      resetObserverUserForm(payload);
    } catch (err) {
      toast.error(err.response?.data?.error || 'บันทึก Observer user ไม่สำเร็จ');
    } finally {
      setSavingObserverUser(false);
    }
  }

  async function deactivateObserverUser(mapping) {
    if (!confirm(`ปิดใช้งาน ${mapping.user?.username || 'observer'} ?`)) return;
    await api.delete(`/observer/admin/users/${mapping.id}`);
    await loadObserverUsers();
    toast.success('ปิดใช้งานแล้ว');
  }

  function resetXoUserForm(next = {}) {
    setEditingXoUserId('');
    setXoUserForm({
      username: '',
      password: '',
      displayName: '',
      scenarioId: next.scenarioId || xoUserForm.scenarioId || scenarios[0]?.id || '',
      firingUnitId: next.firingUnitId || xoUserForm.firingUnitId || '',
      active: true,
    });
  }

  function editXoUser(mapping) {
    setEditingXoUserId(mapping.id);
    setXoUserForm({
      username: mapping.user?.username || '',
      password: '',
      displayName: mapping.user?.displayName || '',
      scenarioId: mapping.scenarioId || '',
      firingUnitId: mapping.firingUnitId || '',
      active: Boolean(mapping.active),
    });
    setActiveTab('xo-users');
  }

  async function saveXoUser(e) {
    e.preventDefault();
    if (!xoUserForm.scenarioId || !xoUserForm.firingUnitId) {
      toast.error('เลือก Scenario และ Firing Unit ให้ครบ');
      return;
    }
    if (!editingXoUserId && (!xoUserForm.username || !xoUserForm.password)) {
      toast.error('กรอก Username และ Password สำหรับ XO');
      return;
    }
    setSavingXoUser(true);
    try {
      const payload = {
        username: xoUserForm.username.trim(),
        ...(xoUserForm.password ? { password: xoUserForm.password } : {}),
        displayName: xoUserForm.displayName.trim() || xoUserForm.username.trim(),
        scenarioId: xoUserForm.scenarioId,
        firingUnitId: xoUserForm.firingUnitId,
        active: Boolean(xoUserForm.active),
      };
      if (editingXoUserId) {
        await api.put(`/xo/admin/users/${editingXoUserId}`, payload);
        toast.success('บันทึก XO user แล้ว');
      } else {
        await api.post('/xo/admin/users', payload);
        toast.success('สร้าง XO user แล้ว');
      }
      await loadXoUsers();
      resetXoUserForm(payload);
    } catch (err) {
      toast.error(err.response?.data?.error || 'บันทึก XO user ไม่สำเร็จ');
    } finally {
      setSavingXoUser(false);
    }
  }

  async function deactivateXoUser(mapping) {
    if (!confirm(`ปิดใช้งาน ${mapping.user?.username || 'XO'} ?`)) return;
    await api.delete(`/xo/admin/users/${mapping.id}`);
    await loadXoUsers();
    toast.success('ปิดใช้งานแล้ว');
  }

  const selectedScenarioUnits = scenarioDetail?.firingUnits || [];
  const selectedUnit = selectedScenarioUnits.find(unit => unit.id === deviceForm.firingUnitId);
  const selectedGunCount = Math.max(1, Number(selectedUnit?.gunCount) || 4);
  const selectedScenarioObservers = observerScenarioDetail?.observers || [];
  const selectedXoScenarioUnits = xoScenarioDetail?.firingUnits || [];

  return (
    <div className="min-h-screen bg-fdc-black p-6 max-w-5xl mx-auto">

      <div className="flex items-center gap-4 mb-6">
        <button
          className="text-xs text-fdc-muted hover:text-fdc-lime transition-colors"
          onClick={() => navigate('/')}
          style={{ fontFamily: 'var(--font-family-heading)' }}
        >
          ← กลับ
        </button>
        <h1 className="text-fdc-yellow-text font-bold tracking-widest text-sm"
          style={{ fontFamily: 'var(--font-family-heading)' }}
        >
          ▶ ADMIN
        </h1>
        <AlertSoundSettingsButton
          className="ml-auto flex min-h-11 min-w-11 items-center justify-center border border-fdc-border text-fdc-muted transition-colors hover:border-lime-400 hover:text-lime-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-300"
        />
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        <button
          type="button"
          className={`btn-secondary text-xs ${activeTab === 'user-approval' ? 'border-fdc-yellow-border text-fdc-yellow-text' : ''}`}
          onClick={() => setActiveTab('user-approval')}
        >
          User Approval
        </button>
        <button
          type="button"
          className={`btn-secondary text-xs ${activeTab === 'firing-tables' ? 'border-fdc-yellow-border text-fdc-yellow-text' : ''}`}
          onClick={() => setActiveTab('firing-tables')}
        >
          Firing Tables
        </button>
        <button
          type="button"
          className={`btn-secondary text-xs ${activeTab === 'gunline-devices' ? 'border-fdc-yellow-border text-fdc-yellow-text' : ''}`}
          onClick={() => setActiveTab('gunline-devices')}
        >
          Gunline Devices
        </button>
        <button
          type="button"
          className={`btn-secondary text-xs ${activeTab === 'observer-users' ? 'border-fdc-yellow-border text-fdc-yellow-text' : ''}`}
          onClick={() => setActiveTab('observer-users')}
        >
          Observer Users
        </button>
        <button
          type="button"
          className={`btn-secondary text-xs ${activeTab === 'xo-users' ? 'border-fdc-yellow-border text-fdc-yellow-text' : ''}`}
          onClick={() => setActiveTab('xo-users')}
        >
          XO Users
        </button>
      </div>

      {activeTab === 'user-approval' && <UserApprovalPanel scenarios={scenarios} />}

      {activeTab === 'firing-tables' && (
      <>
      {/* Upload */}
      <form onSubmit={handleUpload} className="panel mb-6 space-y-3">
        <div className="panel-header">Upload Firing Table CSV</div>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="field-label">ชื่อตาราง</label>
            <input className="input-field" value={newForm.name} onChange={e => setNewForm(f => ({...f, name: e.target.value}))} placeholder="M109A5 HE Charge 4" required />
          </div>
          <div>
            <label className="field-label">Weapon Type</label>
            <input className="input-field" value={newForm.weaponType} onChange={e => setNewForm(f => ({...f, weaponType: e.target.value}))} placeholder="M109A5 155mm" required />
          </div>
          <div>
            <label className="field-label">Charge</label>
            <input className="input-field" value={newForm.charge} onChange={e => setNewForm(f => ({...f, charge: e.target.value}))} placeholder="CHG 4" required />
          </div>
        </div>
        <div>
          <label className="field-label">CSV File (columns: range, elevation_mils, tof_sec, fork, delta_range_per_mil, fuze_setting_graze, delta_fs_per_10m_hob, drift_mils, col9–col19...)</label>
          <input ref={fileRef} type="file" accept=".csv" className="input-field" />
        </div>
        <button className="btn-primary" type="submit" disabled={uploading}>
          {uploading ? 'กำลัง Upload...' : '+ Upload CSV'}
        </button>
      </form>

      {/* CSV Template hint */}
      <div className="panel mb-4 text-xs text-fdc-muted border-fdc-border/40">
        <div className="font-bold text-fdc-yellow-text mb-1"
          style={{ fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-body)' }}
        >
          ▶ CSV TEMPLATE — HEADERS:
        </div>
        <code className="text-xs break-all text-fdc-muted/80">
          range,elevation_mils,tof_sec,fork,delta_range_per_mil,fuze_setting_graze,delta_fs_per_10m_hob,drift_mils,col9_crosswind,col10_mv_decrease,col11_mv_increase,col12_headwind,col13_tailwind,col14_temp_decrease,col15_temp_increase,col16_density_decrease,col17_density_increase,col18_weight_decrease,col19_weight_increase
        </code>
      </div>

      {/* Table list */}
      <div className="space-y-2">
        {tables.map(ft => (
          <div key={ft.id} className="panel flex items-center justify-between hover:border-fdc-olive/60 transition-colors group">
            <div>
              <div className="font-bold text-fdc-yellow-text group-hover:text-fdc-yellow-text transition-colors"
                style={{ fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-body)' }}
              >
                {ft.name}
              </div>
              <div className="text-xs text-fdc-muted">{ft.weaponType} | {ft.charge}</div>
            </div>
            <div className="flex gap-2">
              <button className="btn-secondary text-xs" onClick={() => loadDetail(ft)}>ดูข้อมูล</button>
              <button className="btn-danger text-xs" onClick={() => deleteTable(ft.id)}>ลบ</button>
            </div>
          </div>
        ))}
        {tables.length === 0 && (
          <div className="panel text-center text-fdc-muted py-8">
            <div className="text-fdc-border text-2xl mb-2">⊘</div>
            ยังไม่มี Firing Table
          </div>
        )}
      </div>

      {/* Detail view */}
      {selected && (
        <div className="panel mt-4">
          <div className="panel-header">{selected.name} — {Array.isArray(selected.data) ? selected.data.length : 0} rows</div>
          <div className="overflow-x-auto">
            {(() => {
              const rows = Array.isArray(selected.data) ? selected.data : [];
              const columns = getColumns(rows);
              return (
            <table
              className="text-xs font-numeric table-fixed"
              style={{ width: getColumnWidth(columns), minWidth: '100%' }}
            >
              <colgroup>
                {columns.map((column) => (
                  <col key={column} style={{ width: `${100 / columns.length}%` }} />
                ))}
              </colgroup>
              <thead>
                <tr className="text-fdc-muted border-b border-fdc-border"
                  style={{ fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-body)' }}
                >
                  {columns.map((column, index) => (
                    <th key={column} className="px-2 py-1.5 text-center whitespace-nowrap text-fdc-yellow-text">
                      {index + 1}
                    </th>
                  ))}
                </tr>
                <tr className="text-fdc-muted border-b border-fdc-border"
                  style={{ fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-body)' }}
                >
                  {columns.map((column) => (
                    <th key={column} className="px-2 py-1.5 text-center whitespace-nowrap">
                      {getFiringTableColumnLabel(column)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, i) => (
                  <tr key={i} className="border-b border-fdc-grid hover:bg-fdc-panel transition-colors">
                    {columns.map((column) => (
                      <td key={column} className="px-2 py-0.5 text-center text-fdc-yellow-text whitespace-nowrap">
                        {formatValue(row[column])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
              );
            })()}
          </div>
        </div>
      )}
      </>
      )}

      {activeTab === 'gunline-devices' && (
        <div className="space-y-4">
          <form onSubmit={saveGunlineDevice} className="panel space-y-3">
            <div className="panel-header">{editingDeviceId ? 'Edit Gunline Device' : 'Create Gunline Device'}</div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="field-label">Master Login ID</label>
                <input
                  className="input-field"
                  value={deviceForm.username}
                  onChange={e => setDeviceForm(f => ({ ...f, username: e.target.value }))}
                  placeholder="gun-01"
                  disabled={Boolean(editingDeviceId)}
                  required
                />
              </div>
              <div>
                <label className="field-label">{editingDeviceId ? 'New Password (optional)' : 'Password'}</label>
                <input
                  className="input-field"
                  type="password"
                  value={deviceForm.password}
                  onChange={e => setDeviceForm(f => ({ ...f, password: e.target.value }))}
                  placeholder={editingDeviceId ? 'leave blank to keep' : 'password'}
                  required={!editingDeviceId}
                />
              </div>
              <div>
                <label className="field-label">Display Name</label>
                <input
                  className="input-field"
                  value={deviceForm.displayName}
                  onChange={e => setDeviceForm(f => ({ ...f, displayName: e.target.value }))}
                  placeholder="Gun #1"
                />
              </div>
            </div>
            <div className="grid grid-cols-4 gap-3">
              <div>
                <label className="field-label">Scenario</label>
                <select
                  className="input-field"
                  value={deviceForm.scenarioId}
                  onChange={e => setDeviceForm(f => ({ ...f, scenarioId: e.target.value }))}
                >
                  {scenarios.map(scenario => <option key={scenario.id} value={scenario.id}>{scenario.name}</option>)}
                </select>
              </div>
              <div>
                <label className="field-label">Firing Unit</label>
                <select
                  className="input-field"
                  value={deviceForm.firingUnitId}
                  onChange={e => setDeviceForm(f => ({ ...f, firingUnitId: e.target.value }))}
                >
                  {selectedScenarioUnits.map(unit => (
                    <option key={unit.id} value={unit.id}>{unit.callSign} / {unit.unitName}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="field-label">Gun No.</label>
                <select
                  className="input-field"
                  value={deviceForm.gunNumber}
                  onChange={e => setDeviceForm(f => ({ ...f, gunNumber: e.target.value }))}
                >
                  {Array.from({ length: selectedGunCount }, (_, i) => i + 1).map(gun => (
                    <option key={gun} value={gun}>#{gun}</option>
                  ))}
                </select>
              </div>
              <label className="flex items-end gap-2 pb-2 text-xs font-bold text-fdc-muted">
                <input
                  type="checkbox"
                  checked={deviceForm.active}
                  onChange={e => setDeviceForm(f => ({ ...f, active: e.target.checked }))}
                />
                Active
              </label>
            </div>
            <div className="flex gap-2">
              <button className="btn-primary" type="submit" disabled={savingDevice}>
                {savingDevice ? 'กำลังบันทึก...' : editingDeviceId ? 'บันทึก Device' : '+ Create Device'}
              </button>
              {editingDeviceId && (
                <button className="btn-secondary" type="button" onClick={() => resetDeviceForm()}>
                  Cancel Edit
                </button>
              )}
            </div>
          </form>

          <div className="space-y-2">
            {gunlineDevices.map(device => (
              <div key={device.id} className="panel flex items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-fdc-yellow-text" style={{ fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-body)' }}>
                    {device.user?.username} · Gun #{device.gunNumber}
                  </div>
                  <div className="text-xs text-fdc-muted">
                    {device.scenario?.name || '—'} | {device.firingUnit?.callSign || '—'} / {device.firingUnit?.unitName || '—'} | {device.active ? 'ACTIVE' : 'INACTIVE'}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button className="btn-secondary text-xs" type="button" onClick={() => editDevice(device)}>แก้ไข</button>
                  <button className="btn-danger text-xs" type="button" disabled={!device.active} onClick={() => deactivateDevice(device)}>ปิดใช้งาน</button>
                </div>
              </div>
            ))}
            {!gunlineDevices.length && (
              <div className="panel text-center text-fdc-muted py-8">ยังไม่มี Gunline Device</div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'xo-users' && (
        <div className="space-y-4">
          <form onSubmit={saveXoUser} className="panel space-y-3">
            <div className="panel-header">{editingXoUserId ? 'Edit XO User' : 'Create XO User'}</div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div>
                <label className="field-label">Login ID</label>
                <input
                  className="input-field"
                  value={xoUserForm.username}
                  onChange={e => setXoUserForm(f => ({ ...f, username: e.target.value }))}
                  placeholder="xo-bravo"
                  disabled={Boolean(editingXoUserId)}
                  required
                />
              </div>
              <div>
                <label className="field-label">{editingXoUserId ? 'New Password (optional)' : 'Password'}</label>
                <input
                  className="input-field"
                  type="password"
                  value={xoUserForm.password}
                  onChange={e => setXoUserForm(f => ({ ...f, password: e.target.value }))}
                  placeholder={editingXoUserId ? 'leave blank to keep' : 'password'}
                  required={!editingXoUserId}
                />
              </div>
              <div>
                <label className="field-label">Display Name</label>
                <input
                  className="input-field"
                  value={xoUserForm.displayName}
                  onChange={e => setXoUserForm(f => ({ ...f, displayName: e.target.value }))}
                  placeholder="XO ร้อย บ."
                />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div>
                <label className="field-label">Scenario</label>
                <select
                  className="input-field"
                  value={xoUserForm.scenarioId}
                  onChange={e => setXoUserForm(f => ({ ...f, scenarioId: e.target.value }))}
                  required
                >
                  {scenarios.map(scenario => <option key={scenario.id} value={scenario.id}>{scenario.name}</option>)}
                </select>
              </div>
              <div>
                <label className="field-label">Firing Unit</label>
                <select
                  className="input-field"
                  value={xoUserForm.firingUnitId}
                  onChange={e => setXoUserForm(f => ({ ...f, firingUnitId: e.target.value }))}
                  required
                >
                  {selectedXoScenarioUnits.map(unit => (
                    <option key={unit.id} value={unit.id}>{unit.callSign} / {unit.unitName}</option>
                  ))}
                </select>
              </div>
              <label className="flex min-h-11 items-center gap-2 text-xs font-bold text-fdc-muted md:self-end">
                <input
                  type="checkbox"
                  checked={xoUserForm.active}
                  onChange={e => setXoUserForm(f => ({ ...f, active: e.target.checked }))}
                />
                Active
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              <button className="btn-primary" type="submit" disabled={savingXoUser}>
                {savingXoUser ? 'กำลังบันทึก...' : editingXoUserId ? 'บันทึก XO' : '+ Create XO'}
              </button>
              {editingXoUserId && (
                <button className="btn-secondary" type="button" onClick={() => resetXoUserForm()}>
                  Cancel Edit
                </button>
              )}
            </div>
          </form>

          <div className="space-y-2">
            {xoUsers.map(mapping => (
              <div key={mapping.id} className="panel flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-fdc-yellow-text" style={{ fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-body)' }}>
                    {mapping.user?.username} · XO
                  </div>
                  <div className="text-xs text-fdc-muted">
                    {mapping.scenario?.name || '—'} | {mapping.firingUnit?.callSign || '—'} / {mapping.firingUnit?.unitName || '—'} | {mapping.active ? 'ACTIVE' : 'INACTIVE'}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button className="btn-secondary text-xs" type="button" onClick={() => editXoUser(mapping)}>แก้ไข</button>
                  <button className="btn-danger text-xs" type="button" disabled={!mapping.active} onClick={() => deactivateXoUser(mapping)}>ปิดใช้งาน</button>
                </div>
              </div>
            ))}
            {!xoUsers.length && (
              <div className="panel py-8 text-center text-fdc-muted">ยังไม่มี XO User</div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'observer-users' && (
        <div className="space-y-4">
          <form onSubmit={saveObserverUser} className="panel space-y-3">
            <div className="panel-header">{editingObserverUserId ? 'Edit Observer User' : 'Create Observer User'}</div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="field-label">Login ID</label>
                <input
                  className="input-field"
                  value={observerUserForm.username}
                  onChange={e => setObserverUserForm(f => ({ ...f, username: e.target.value }))}
                  placeholder="observer-01"
                  disabled={Boolean(editingObserverUserId)}
                  required
                />
              </div>
              <div>
                <label className="field-label">{editingObserverUserId ? 'New Password (optional)' : 'Password'}</label>
                <input
                  className="input-field"
                  type="password"
                  value={observerUserForm.password}
                  onChange={e => setObserverUserForm(f => ({ ...f, password: e.target.value }))}
                  placeholder={editingObserverUserId ? 'leave blank to keep' : 'password'}
                  required={!editingObserverUserId}
                />
              </div>
              <div>
                <label className="field-label">Display Name</label>
                <input
                  className="input-field"
                  value={observerUserForm.displayName}
                  onChange={e => setObserverUserForm(f => ({ ...f, displayName: e.target.value }))}
                  placeholder="Observer C19"
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="field-label">Scenario</label>
                <select
                  className="input-field"
                  value={observerUserForm.scenarioId}
                  onChange={e => setObserverUserForm(f => ({ ...f, scenarioId: e.target.value }))}
                >
                  {scenarios.map(scenario => <option key={scenario.id} value={scenario.id}>{scenario.name}</option>)}
                </select>
              </div>
              <div>
                <label className="field-label">Observer Record</label>
                <select
                  className="input-field"
                  value={observerUserForm.observerId}
                  onChange={e => setObserverUserForm(f => ({ ...f, observerId: e.target.value }))}
                >
                  {selectedScenarioObservers.map(observer => (
                    <option key={observer.id} value={observer.id}>
                      {observer.callSign}{observer.name ? ` / ${observer.name}` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <label className="flex items-end gap-2 pb-2 text-xs font-bold text-fdc-muted">
                <input
                  type="checkbox"
                  checked={observerUserForm.active}
                  onChange={e => setObserverUserForm(f => ({ ...f, active: e.target.checked }))}
                />
                Active
              </label>
            </div>
            <div className="flex gap-2">
              <button className="btn-primary" type="submit" disabled={savingObserverUser || !selectedScenarioObservers.length}>
                {savingObserverUser ? 'กำลังบันทึก...' : editingObserverUserId ? 'บันทึก Observer' : '+ Create Observer'}
              </button>
              {editingObserverUserId && (
                <button className="btn-secondary" type="button" onClick={() => resetObserverUserForm()}>
                  Cancel Edit
                </button>
              )}
            </div>
            {!selectedScenarioObservers.length && (
              <div className="text-xs text-fdc-yellow-text">Scenario นี้ยังไม่มี Observer record ให้ผูก user</div>
            )}
          </form>

          <div className="space-y-2">
            {observerUsers.map(mapping => (
              <div key={mapping.id} className="panel flex items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-fdc-yellow-text" style={{ fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-body)' }}>
                    {mapping.user?.username} · {mapping.observer?.callSign || 'Observer'}
                  </div>
                  <div className="text-xs text-fdc-muted">
                    {mapping.scenario?.name || '—'} | {mapping.observer?.name || '—'} | {mapping.active ? 'ACTIVE' : 'INACTIVE'}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button className="btn-secondary text-xs" type="button" onClick={() => editObserverUser(mapping)}>แก้ไข</button>
                  <button className="btn-danger text-xs" type="button" disabled={!mapping.active} onClick={() => deactivateObserverUser(mapping)}>ปิดใช้งาน</button>
                </div>
              </div>
            ))}
            {!observerUsers.length && (
              <div className="panel text-center text-fdc-muted py-8">ยังไม่มี Observer User</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
