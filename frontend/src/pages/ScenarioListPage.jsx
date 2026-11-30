import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../hooks/useTheme';
import api from '../utils/api';
import toast from 'react-hot-toast';
import DtgText from '../components/common/DtgText';
import GridCoordinateInput from '../components/common/GridCoordinateInput';
import AdminMemberModal from '../components/admin/AdminMemberModal';
import AlertSoundSettingsButton from '../components/common/AlertSoundSettingsButton';

const ROLE_COLOR = { ADMIN: 'text-fdc-yellow-text', FDO: 'text-blue-400', COMMANDER: 'text-lime-200', COMPUTER: 'text-fdc-lime', HCO: 'text-purple-400', GUN: 'text-fdc-yellow-text', OBSERVER: 'text-cyan-300' };
const ROLE_BG    = {
  ADMIN:    'bg-fdc-yellow-accent border-fdc-yellow-border',
  FDO:      'bg-blue-900/20 border-blue-700/40',
  COMMANDER:'bg-lime-900/20 border-lime-500/50',
  COMPUTER: 'bg-fdc-olive/20 border-fdc-olive/50',
  HCO:      'bg-purple-900/20 border-purple-700/40',
  GUN:      'bg-fdc-yellow-accent border-fdc-yellow-border',
  OBSERVER: 'bg-cyan-900/20 border-cyan-700/40',
};

export default function ScenarioListPage() {
  const { user, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const navigate = useNavigate();
  const [scenarios, setScenarios] = useState([]);
  const [showCreate, setShowCreate] = useState(false);
  const [showMemberAdmin, setShowMemberAdmin] = useState(false);
  const [form, setForm] = useState({ name: '', llhcEasting: '3000', llhcNorthing: '0000', azimuthOfLay: 3200, gunAltitude: 0, targetPrefix: 'AA' });
  const commanderMode = user.role === 'COMMANDER';

  useEffect(() => {
    api.get('/scenarios').then(r => setScenarios(r.data)).catch(() => toast.error('โหลด scenario ไม่ได้'));
  }, []);

  async function createScenario(e) {
    e.preventDefault();
    try {
      const { data } = await api.post('/scenarios', {
        ...form,
        llhcEasting: Number(form.llhcEasting),
        llhcNorthing: Number(form.llhcNorthing),
        azimuthOfLay: Number(form.azimuthOfLay),
        gunAltitude: Number(form.gunAltitude),
      });
      setScenarios(prev => [data, ...prev]);
      setShowCreate(false);
      navigate(`/scenario/${data.id}`);
    } catch {
      toast.error('สร้าง scenario ไม่ได้');
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-fdc-black">

      {/* Top Bar */}
      <div className="hud-header px-6 justify-between" style={{ height: '52px' }}>

        <div className="flex items-center gap-4 py-3">
          {/* Artillery cannon icon */}
          <svg width="32" height="32" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
            <circle cx="32" cy="32" r="30" stroke="#4A6320" strokeWidth="1.5" opacity="0.5"/>
            <rect x="14" y="29" width="28" height="6" rx="1" fill="#628030"/>
            <rect x="38" y="27" width="10" height="10" rx="1" fill="#4A6320"/>
            <circle cx="22" cy="38" r="6" stroke="var(--fdc-yellow-border)" strokeWidth="1.5" fill="none"/>
            <circle cx="22" cy="38" r="2" fill="var(--fdc-yellow-accent)" opacity="0.6"/>
          </svg>
          <div>
            <div className="text-fdc-yellow-text font-bold tracking-widest text-sm" style={{ fontFamily: 'var(--font-family-heading)' }}>
              FDC SYSTEM
            </div>
            <div className="text-fdc-muted text-xs tracking-wider">ระบบอำนวยการยิงปืนใหญ่</div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className={`px-2.5 py-1 rounded-sm border text-xs font-bold tracking-widest ${ROLE_BG[user.role]} ${ROLE_COLOR[user.role]}`}
            style={{ fontFamily: 'var(--font-family-heading)' }}
          >
            {user.role}
          </div>
          <div className="text-right hidden sm:block">
            <div className={`text-sm font-bold ${ROLE_COLOR[user.role]}`} style={{ fontFamily: 'var(--font-family-heading)' }}>
              {user.displayName}
            </div>
            <div className="text-xs text-fdc-muted">{user.username}</div>
          </div>
          {user.role === 'ADMIN' && (
            <button className="btn-secondary min-h-11 text-xs" onClick={() => setShowMemberAdmin(true)}>
              ADMIN
            </button>
          )}
          <AlertSoundSettingsButton
            className="flex min-h-11 min-w-11 items-center justify-center rounded-sm border border-fdc-border text-fdc-muted transition-colors hover:border-lime-400 hover:text-lime-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-300"
          />
          <button
            onClick={toggle}
            title={theme === 'night' ? 'Day Mode' : 'Night Mode'}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm border border-fdc-border hover:border-fdc-yellow-border transition-colors text-xs font-bold text-fdc-muted hover:text-fdc-yellow-text"
            style={{ fontFamily: 'var(--font-family-heading)' }}
          >
            {theme === 'night' ? '☀ DAY' : '◑ NIGHT'}
          </button>
          <button
            className="text-xs text-fdc-muted hover:text-red-400 px-2 py-1.5 rounded-sm hover:bg-red-900/20 transition-colors"
            onClick={logout}
          >
            ออกจากระบบ
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 p-6 relative">
        {/* Subtle grid bg */}
        <div className="absolute inset-0 pointer-events-none"
          style={{
            backgroundImage: `
              linear-gradient(rgba(74,99,32,0.04) 1px, transparent 1px),
              linear-gradient(90deg, rgba(74,99,32,0.04) 1px, transparent 1px)
            `,
            backgroundSize: '40px 40px',
          }}
        />

        <div className="max-w-3xl mx-auto space-y-4 relative z-10">

          {/* Section Header */}
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold tracking-widest uppercase text-fdc-yellow-text"
                style={{ fontFamily: 'var(--font-family-heading)' }}
              >
                ▶ {commanderMode ? 'COMMANDER ENTITY SCENARIOS' : 'Scenarios / ภารกิจฝึก'}
              </h2>
              <p className="text-xs text-fdc-muted mt-0.5">{scenarios.length} รายการ</p>
            </div>
            {['ADMIN', 'FDO', 'COMPUTER'].includes(user.role) && (
              <button className="btn-primary text-xs py-1.5" onClick={() => setShowCreate(!showCreate)}>
                {showCreate ? '✕ ยกเลิก' : '+ สร้าง Scenario ใหม่'}
              </button>
            )}
          </div>

          {/* Create Form */}
          {showCreate && (
            <form onSubmit={createScenario} className="panel space-y-3 border-l-2 border-l-fdc-yellow-border">
              <div className="panel-header">สร้าง Scenario ใหม่</div>
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <label className="field-label">ชื่อ Scenario *</label>
                  <input className="input-field" value={form.name} onChange={e => setForm(f => ({...f, name: e.target.value}))} placeholder="เช่น Scenario Delta 1" required />
                </div>
                <div>
                  <label className="field-label">มุมซ้ายล่าง Easting (ม.)</label>
                  <GridCoordinateInput className="input-field" value={form.llhcEasting} onValueChange={(value) => setForm((current) => ({ ...current, llhcEasting: value }))} />
                </div>
                <div>
                  <label className="field-label">มุมซ้ายล่าง Northing (ม.)</label>
                  <GridCoordinateInput className="input-field" value={form.llhcNorthing} onValueChange={(value) => setForm((current) => ({ ...current, llhcNorthing: value }))} placeholder="0000" />
                </div>
                <div>
                  <label className="field-label">Azimuth of Lay (มิล)</label>
                  <input className="input-field" type="number" value={form.azimuthOfLay} onChange={e => setForm(f => ({...f, azimuthOfLay: e.target.value}))} />
                </div>
                <div>
                  <label className="field-label">ความสูง GP (ม.)</label>
                  <input className="input-field" type="number" value={form.gunAltitude} onChange={e => setForm(f => ({...f, gunAltitude: e.target.value}))} />
                </div>
                <div>
                  <label className="field-label">Target Prefix (เช่น AA, AC)</label>
                  <input className="input-field" value={form.targetPrefix} onChange={e => setForm(f => ({...f, targetPrefix: e.target.value}))} maxLength={3} />
                </div>
              </div>
              <div className="flex gap-2 pt-1">
                <button className="btn-primary" type="submit">สร้าง Scenario</button>
                <button className="btn-secondary" type="button" onClick={() => setShowCreate(false)}>ยกเลิก</button>
              </div>
            </form>
          )}

          {/* Scenario List */}
          {scenarios.length === 0 ? (
            <div className="panel text-center text-fdc-muted py-12 flex flex-col items-center gap-2">
              <svg width="40" height="40" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" opacity="0.3">
                <circle cx="32" cy="32" r="30" stroke="#4A6320" strokeWidth="1.5"/>
                <line x1="32" y1="8" x2="32" y2="56" stroke="#4A6320" strokeWidth="1"/>
                <line x1="8" y1="32" x2="56" y2="32" stroke="#4A6320" strokeWidth="1"/>
              </svg>
              <span className="text-sm">ยังไม่มี Scenario</span>
              <span className="text-xs text-fdc-muted/60">สร้างใหม่เพื่อเริ่มต้น</span>
            </div>
          ) : (
            <div className="space-y-2">
              {scenarios.map(s => (
                <button
                  key={s.id}
                  onClick={() => navigate(commanderMode ? `/commander/scenario/${s.id}/entity` : `/scenario/${s.id}`)}
                  className="w-full hud-panel text-left hover:border-fdc-olive/70 transition-all duration-150 group p-3"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-fdc-yellow-text group-hover:text-fdc-yellow-text text-sm transition-colors truncate"
                        style={{ fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-body)' }}
                      >
                        {s.name}
                      </div>
                      <div className="text-xs text-fdc-muted mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
                        <span>LLHC: {s.llhcEasting}E / {s.llhcNorthing}N</span>
                        <span className="text-fdc-border">|</span>
                        <span>AZ: {s.azimuthOfLay} มิล</span>
                        <span className="text-fdc-border">|</span>
                        <span>GP: {s.gunAltitude} ม.</span>
                        <span className="text-fdc-border">|</span>
                        <span>Prefix: {s.targetPrefix}</span>
                      </div>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <div className="text-fdc-yellow-text font-bold text-sm">{s._count?.missions ?? 0} ภารกิจ</div>
                      <div className="text-xs text-fdc-muted"><DtgText value={s.createdAt} /></div>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {user.role === 'ADMIN' && (
        <AdminMemberModal
          open={showMemberAdmin}
          onClose={() => setShowMemberAdmin(false)}
          scenarios={scenarios}
        />
      )}
    </div>
  );
}
