import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, LogIn, Moon, ShieldAlert, Sun, UserPlus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../hooks/useTheme';
import api from '../utils/api';
import toast from 'react-hot-toast';
import Modal from '../components/common/Modal';

const REQUESTABLE_ROLES = [
  ['FDO', 'นายทหารอำนวยการยิง (FDO)'],
  ['COMMANDER', 'ผู้บังคับบัญชา (COMMANDER)'],
  ['COMPUTER', 'เสมียนคำนวณ (COMPUTER)'],
  ['HCO', 'เสมียนแผนที่ (HCO)'],
  ['GUN', 'พลประจำปืน (GUN)'],
  ['XO', 'นายทหารบริหาร (XO)'],
  ['OBSERVER', 'ผู้ตรวจการณ์ (OBSERVER)'],
];

const ACCOUNT_ERRORS = {
  ACCOUNT_PENDING: 'บัญชีกำลังรอผู้ดูแลระบบอนุมัติ',
  ACCOUNT_REJECTED: 'คำขอสมัครบัญชีถูกปฏิเสธ',
  ACCOUNT_SUSPENDED: 'บัญชีนี้ถูกระงับการใช้งาน',
};

function registrationRateLimitMessage(error) {
  const retryAfter = Number(
    error.response?.data?.retryAfterSeconds
      || error.response?.headers?.['retry-after'],
  );
  if (!Number.isFinite(retryAfter) || retryAfter <= 0) {
    return 'ส่งคำขอถี่เกินไป กรุณารอแล้วลองใหม่';
  }
  if (retryAfter < 60) return `ส่งคำขอถี่เกินไป กรุณาลองใหม่ใน ${Math.ceil(retryAfter)} วินาที`;
  return `ส่งคำขอถี่เกินไป กรุณาลองใหม่ในประมาณ ${Math.ceil(retryAfter / 60)} นาที`;
}

function roleHomePath(role) {
  if (role === 'GUN') return '/gunline';
  if (role === 'OBSERVER') return '/observer';
  if (role === 'XO') return '/xo';
  if (role === 'COMMANDER') return '/commander';
  return '/';
}

function PasswordField({ id, label, value, onChange, autoComplete }) {
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <label className="field-label" htmlFor={id}>{label}</label>
      <div className="relative">
        <input
          id={id}
          className="input-field pr-12"
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={onChange}
          autoComplete={autoComplete}
          minLength={8}
          maxLength={72}
          required
        />
        <button
          type="button"
          className="absolute inset-y-0 right-0 flex min-h-11 w-11 items-center justify-center text-fdc-muted hover:text-fdc-lime"
          aria-label={visible ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
          onClick={() => setVisible((current) => !current)}
        >
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
    </div>
  );
}

export default function LoginPage() {
  const { login } = useAuth();
  const { theme, toggle } = useTheme();
  const navigate = useNavigate();
  const [mode, setMode] = useState('login');
  const [loginForm, setLoginForm] = useState({ username: '', password: '' });
  const [registerForm, setRegisterForm] = useState({
    displayName: '', username: '', password: '', confirmPassword: '', requestedRole: 'FDO',
  });
  const [loading, setLoading] = useState(false);
  const [accountMessage, setAccountMessage] = useState(null);
  const [registrationComplete, setRegistrationComplete] = useState(false);
  const [activeSessionConflict, setActiveSessionConflict] = useState(null);

  useEffect(() => {
    const notice = sessionStorage.getItem('fdc_auth_notice');
    if (!notice) return;
    sessionStorage.removeItem('fdc_auth_notice');
    setAccountMessage({ type: 'blocked', text: notice, note: 'กรุณาเข้าสู่ระบบอีกครั้ง' });
  }, []);

  function switchMode(nextMode) {
    setMode(nextMode);
    setAccountMessage(null);
    if (nextMode === 'register') setRegistrationComplete(false);
  }

  async function submitLogin({ replaceActiveSession = false } = {}) {
    setLoading(true);
    if (!replaceActiveSession) setAccountMessage(null);
    try {
      const { data } = await api.post('/auth/login', { ...loginForm, replaceActiveSession });
      setActiveSessionConflict(null);
      login(data.token, data.user, data.session);
      navigate(roleHomePath(data.user?.role));
    } catch (error) {
      const code = error.response?.data?.code;
      if (code === 'ACTIVE_SESSION') {
        setActiveSessionConflict(error.response?.data?.activeSession || {});
        return;
      }
      const statusText = ACCOUNT_ERRORS[code];
      if (statusText) {
        setAccountMessage({
          type: code === 'ACCOUNT_PENDING' ? 'pending' : 'blocked',
          text: statusText,
          note: error.response?.data?.reviewNote || '',
        });
      } else {
        toast.error('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleLogin(e) {
    e.preventDefault();
    await submitLogin();
  }

  async function handleRegister(e) {
    e.preventDefault();
    setAccountMessage(null);
    if (registerForm.password !== registerForm.confirmPassword) {
      setAccountMessage({ type: 'blocked', text: 'รหัสผ่านยืนยันไม่ตรงกัน', note: '' });
      return;
    }
    setLoading(true);
    try {
      await api.post('/auth/register', {
        username: registerForm.username,
        displayName: registerForm.displayName,
        password: registerForm.password,
        requestedRole: registerForm.requestedRole,
      });
      setLoginForm({ username: registerForm.username.trim(), password: '' });
      setRegistrationComplete(true);
      setAccountMessage({ type: 'pending', text: 'ส่งคำขอสมัครแล้ว', note: 'รอผู้ดูแลระบบตรวจสอบและอนุมัติบัญชี' });
    } catch (error) {
      const data = error.response?.data;
      const messages = {
        USERNAME_EXISTS: 'ชื่อผู้ใช้นี้ถูกใช้แล้ว',
        REGISTER_RATE_LIMITED: registrationRateLimitMessage(error),
        REGISTER_RATE_LIMIT_UNAVAILABLE: 'ระบบสมัครใช้งานชั่วคราวไม่พร้อม',
        INVALID_USERNAME: 'Username ต้องยาว 3-32 ตัว และใช้ได้เฉพาะ A-Z, 0-9, จุด, ขีดล่าง หรือขีดกลาง',
        INVALID_PASSWORD: 'รหัสผ่านต้องยาว 8-72 ตัว',
        INVALID_DISPLAY_NAME: 'ชื่อที่แสดงต้องยาว 2-120 ตัว',
      };
      setAccountMessage({ type: 'blocked', text: messages[data?.code] || data?.error || 'สมัครบัญชีไม่สำเร็จ', note: '' });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-fdc-black px-4 py-8">
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage: 'linear-gradient(rgba(74,99,32,0.07) 1px, transparent 1px), linear-gradient(90deg, rgba(74,99,32,0.07) 1px, transparent 1px)',
          backgroundSize: '40px 40px',
        }}
      />

      <button
        onClick={toggle}
        className="fixed right-4 top-4 z-10 flex min-h-11 items-center gap-2 rounded-sm border border-fdc-border px-3 text-label font-bold text-fdc-muted transition-colors hover:border-fdc-yellow-border hover:text-fdc-yellow-text"
        aria-label={theme === 'night' ? 'เปลี่ยนเป็นธีมกลางวัน' : 'เปลี่ยนเป็นธีมกลางคืน'}
      >
        {theme === 'night' ? <Sun size={17} /> : <Moon size={17} />}
        {theme === 'night' ? 'DAY' : 'NIGHT'}
      </button>

      <main className="relative z-10 w-full max-w-md space-y-5">
        <header className="space-y-2 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-fdc-olive/60 text-fdc-yellow-text">
            <span className="text-h1 font-bold">FDC</span>
          </div>
          <h1 className="text-h2 font-bold tracking-widest text-fdc-yellow-text">FDC SYSTEM</h1>
          <p className="text-body text-fdc-muted">ระบบอำนวยการยิงปืนใหญ่</p>
        </header>

        <section className="panel border-fdc-olive/40 p-0">
          <div className="grid grid-cols-2 border-b border-fdc-border">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`flex min-h-12 items-center justify-center gap-2 border-r border-fdc-border px-3 text-button font-bold ${mode === 'login' ? 'bg-fdc-olive/25 text-fdc-yellow-text' : 'text-fdc-muted hover:text-fdc-yellow-text'}`}
              aria-pressed={mode === 'login'}
            >
              <LogIn size={18} /> LOGIN
            </button>
            <button
              type="button"
              onClick={() => switchMode('register')}
              className={`flex min-h-12 items-center justify-center gap-2 px-3 text-button font-bold ${mode === 'register' ? 'bg-fdc-olive/25 text-fdc-yellow-text' : 'text-fdc-muted hover:text-fdc-yellow-text'}`}
              aria-pressed={mode === 'register'}
            >
              <UserPlus size={18} /> REGISTER
            </button>
          </div>

          <div className="space-y-4 p-4 sm:p-5">
            {accountMessage && (
              <div
                className={`border px-3 py-3 text-body ${accountMessage.type === 'pending' ? 'border-fdc-yellow-border bg-fdc-yellow-accent text-fdc-on-yellow' : 'border-red-500/60 bg-red-950/30 text-red-200'}`}
                role="status"
                aria-live="polite"
              >
                <div className="font-bold">{accountMessage.text}</div>
                {accountMessage.note && <div className="mt-1 text-detail opacity-90">{accountMessage.note}</div>}
              </div>
            )}

            {mode === 'login' ? (
              <form onSubmit={handleLogin} className="space-y-3">
                <div>
                  <label className="field-label" htmlFor="login-username">Username / ชื่อผู้ใช้</label>
                  <input
                    id="login-username"
                    className="input-field"
                    value={loginForm.username}
                    onChange={(e) => setLoginForm((form) => ({ ...form, username: e.target.value }))}
                    autoComplete="username"
                    autoFocus
                    required
                  />
                </div>
                <PasswordField
                  id="login-password"
                  label="Password / รหัสผ่าน"
                  value={loginForm.password}
                  onChange={(e) => setLoginForm((form) => ({ ...form, password: e.target.value }))}
                  autoComplete="current-password"
                />
                <button className="btn-primary mt-1 flex min-h-11 w-full items-center justify-center gap-2" disabled={loading}>
                  <LogIn size={18} /> {loading ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบ'}
                </button>
              </form>
            ) : registrationComplete ? (
              <button type="button" className="btn-primary min-h-11 w-full" onClick={() => switchMode('login')}>
                กลับไปเข้าสู่ระบบ
              </button>
            ) : (
              <form onSubmit={handleRegister} className="space-y-3">
                <div>
                  <label className="field-label" htmlFor="register-display-name">Display Name / ชื่อที่แสดง</label>
                  <input id="register-display-name" className="input-field" value={registerForm.displayName} onChange={(e) => setRegisterForm((form) => ({ ...form, displayName: e.target.value }))} autoComplete="name" minLength={2} maxLength={120} required />
                </div>
                <div>
                  <label className="field-label" htmlFor="register-username">Username / ชื่อผู้ใช้</label>
                  <input id="register-username" className="input-field" value={registerForm.username} onChange={(e) => setRegisterForm((form) => ({ ...form, username: e.target.value }))} autoComplete="username" pattern="[A-Za-z0-9._-]{3,32}" minLength={3} maxLength={32} required />
                </div>
                <div>
                  <label className="field-label" htmlFor="register-role">Requested Role / ระดับที่ขอ</label>
                  <select id="register-role" className="input-field" value={registerForm.requestedRole} onChange={(e) => setRegisterForm((form) => ({ ...form, requestedRole: e.target.value }))}>
                    {REQUESTABLE_ROLES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </div>
                <PasswordField id="register-password" label="Password / รหัสผ่าน" value={registerForm.password} onChange={(e) => setRegisterForm((form) => ({ ...form, password: e.target.value }))} autoComplete="new-password" />
                <PasswordField id="register-confirm-password" label="Confirm Password / ยืนยันรหัสผ่าน" value={registerForm.confirmPassword} onChange={(e) => setRegisterForm((form) => ({ ...form, confirmPassword: e.target.value }))} autoComplete="new-password" />
                <button className="btn-primary mt-1 flex min-h-11 w-full items-center justify-center gap-2" disabled={loading}>
                  <UserPlus size={18} /> {loading ? 'กำลังส่งคำขอ...' : 'ส่งคำขอสมัคร'}
                </button>
              </form>
            )}
          </div>
        </section>

        <p className="text-center text-detail tracking-wider text-fdc-muted">AUTHORIZED PERSONNEL ONLY</p>
      </main>

      <Modal
        open={Boolean(activeSessionConflict)}
        onClose={() => setActiveSessionConflict(null)}
        title="ยืนยันการเข้าสู่ระบบ"
        variant="hud-center"
        panelClassName="login-takeover-modal-panel"
        bodyClassName="login-takeover-modal-body"
        accessible
      >
        <div className="login-takeover-content">
          <ShieldAlert size={42} aria-hidden="true" />
          <div className="login-takeover-copy">
            <strong>บัญชีนี้กำลังใช้งานอยู่</strong>
            <span>
              {activeSessionConflict?.deviceLabel || 'อุปกรณ์อื่น'}
              {activeSessionConflict?.lastSeenAt
                ? ` · ใช้งานล่าสุด ${new Intl.DateTimeFormat('th-TH', { dateStyle: 'short', timeStyle: 'medium' }).format(new Date(activeSessionConflict.lastSeenAt))}`
                : ''}
            </span>
            <p>หากยืนยัน ระบบจะตัดการเชื่อมต่ออุปกรณ์เดิมและให้อุปกรณ์นี้เป็นเครื่องที่ใช้งานอยู่</p>
          </div>
          <div className="login-takeover-actions">
            <button type="button" className="btn-secondary" onClick={() => setActiveSessionConflict(null)} disabled={loading}>
              ยกเลิก
            </button>
            <button type="button" className="btn-danger" onClick={() => submitLogin({ replaceActiveSession: true })} disabled={loading} data-modal-autofocus>
              {loading ? 'กำลังตัดการเชื่อมต่อ...' : 'ยืนยันและตัดเครื่องเดิม'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
