import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../hooks/useTheme';
import api from '../utils/api';
import toast from 'react-hot-toast';

export default function LoginPage() {
  const { login } = useAuth();
  const { theme, toggle } = useTheme();
  const navigate = useNavigate();
  const [form, setForm] = useState({ username: '', password: '' });
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    try {
      const { data } = await api.post('/auth/login', form);
      login(data.token, data.user, data.session);
      const rolePath = data.user?.role === 'GUN'
        ? '/gunline'
        : data.user?.role === 'OBSERVER'
          ? '/observer'
          : data.user?.role === 'XO'
            ? '/xo'
            : '/';
      navigate(rolePath);
    } catch {
      toast.error('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-fdc-black px-4 relative overflow-hidden">

      {/* Tactical grid background */}
      <div className="absolute inset-0 pointer-events-none"
        style={{
          backgroundImage: `
            linear-gradient(rgba(74,99,32,0.07) 1px, transparent 1px),
            linear-gradient(90deg, rgba(74,99,32,0.07) 1px, transparent 1px)
          `,
          backgroundSize: '40px 40px',
        }}
      />

      {/* Theme Toggle */}
      <div className="fixed top-4 right-4 z-10">
        <button
          onClick={toggle}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-fdc-border hover:border-fdc-yellow/60 transition-colors text-xs font-bold text-fdc-muted hover:text-fdc-yellow"
          style={{ fontFamily: 'var(--font-family-heading)' }}
        >
          {theme === 'night' ? '☀ DAY' : '◑ NIGHT'}
        </button>
      </div>

      <div className="w-full max-w-sm space-y-5 relative z-10">

        {/* Artillery Crest */}
        <div className="text-center space-y-2">
          <div className="inline-flex flex-col items-center justify-center mb-1">
            {/* Artillery cannon SVG crest */}
            <svg width="64" height="64" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
              <circle cx="32" cy="32" r="30" stroke="#4A6320" strokeWidth="1.5" opacity="0.6"/>
              <circle cx="32" cy="32" r="26" stroke="#C4972A" strokeWidth="0.5" opacity="0.4"/>
              {/* Cannon barrel */}
              <rect x="14" y="29" width="28" height="6" rx="1" fill="#628030" opacity="0.9"/>
              <rect x="38" y="27" width="10" height="10" rx="1" fill="#4A6320"/>
              {/* Cannon wheel */}
              <circle cx="22" cy="38" r="6" stroke="#C4972A" strokeWidth="1.5" fill="none"/>
              <circle cx="22" cy="38" r="2" fill="#C4972A" opacity="0.6"/>
              {/* Crosshair */}
              <line x1="32" y1="4" x2="32" y2="14" stroke="#C4972A" strokeWidth="1" opacity="0.5"/>
              <line x1="32" y1="50" x2="32" y2="60" stroke="#C4972A" strokeWidth="1" opacity="0.5"/>
              <line x1="4" y1="32" x2="14" y2="32" stroke="#C4972A" strokeWidth="1" opacity="0.5"/>
              <line x1="50" y1="32" x2="60" y2="32" stroke="#C4972A" strokeWidth="1" opacity="0.5"/>
              {/* Burst lines top */}
              <line x1="10" y1="10" x2="16" y2="16" stroke="#C4972A" strokeWidth="0.8" opacity="0.3"/>
              <line x1="54" y1="10" x2="48" y2="16" stroke="#C4972A" strokeWidth="0.8" opacity="0.3"/>
            </svg>
          </div>
          <h1 className="text-fdc-yellow text-xl tracking-widest" style={{ fontFamily: 'var(--font-family-heading)' }}>
            FDC SYSTEM
          </h1>
          <p className="text-xs text-fdc-muted tracking-wider">ระบบอำนวยการยิงปืนใหญ่</p>
          <p className="text-xs tracking-wider" style={{ color: 'rgba(104,120,90,0.7)' }}>TC 3-09.81 Field Artillery</p>
        </div>

        {/* Login Form */}
        <div className="panel border-fdc-olive/40 space-y-4">
          <div className="panel-header text-center">AUTHENTICATION / เข้าสู่ระบบ</div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label className="field-label">Username / ชื่อผู้ใช้</label>
              <input
                className="input-field"
                value={form.username}
                onChange={e => setForm(f => ({ ...f, username: e.target.value }))}
                placeholder="username"
                autoComplete="username"
                autoFocus
              />
            </div>

            <div>
              <label className="field-label">Password / รหัสผ่าน</label>
              <input
                className="input-field"
                type="password"
                value={form.password}
                onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                placeholder="••••••••"
                autoComplete="current-password"
              />
            </div>

            <button className="btn-primary w-full mt-1" disabled={loading}>
              {loading ? 'กำลังเข้าสู่ระบบ...' : 'LOGIN / เข้าสู่ระบบ'}
            </button>
          </form>
        </div>

        {/* Default Accounts */}
        <div className="panel text-xs space-y-1.5 border-fdc-border/60"
          style={{ background: 'rgba(13,22,9,0.8)' }}
        >
          <div className="text-fdc-muted font-bold tracking-wider mb-2"
            style={{ fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-body)' }}
          >
            DEFAULT ACCOUNTS:
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-fdc-muted/70">
            <div>admin / admin1234 — <span className="text-fdc-amber font-bold">ADMIN</span></div>
            <div>fdo / fdo1234 — <span className="text-blue-400 font-bold">FDO</span></div>
            <div>computer / computer1234 — <span className="text-fdc-lime font-bold">COMPUTER</span></div>
            <div>hco / hco1234 — <span className="text-purple-400 font-bold">HCO</span></div>
          </div>
        </div>

        {/* Bottom classification bar */}
        <div className="text-center">
          <span className="text-fdc-border text-xs tracking-widest"
            style={{ fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-value)' }}
          >
            ─────── AUTHORIZED PERSONNEL ONLY ───────
          </span>
        </div>
      </div>
    </div>
  );
}
