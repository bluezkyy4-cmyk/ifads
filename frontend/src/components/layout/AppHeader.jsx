import React from 'react';
import { Activity, ClipboardList, Table2, Target } from 'lucide-react';

const ROLE_COLOR = {
  ADMIN: 'text-fdc-amber',
  FDO: 'text-blue-400',
  COMPUTER: 'text-fdc-lime',
  HCO: 'text-purple-400',
  GUN: 'text-orange-300',
  OBSERVER: 'text-cyan-300',
};
const ROLE_BG = {
  ADMIN: 'bg-fdc-yellow/10 border-fdc-yellow/40',
  FDO: 'bg-blue-900/20 border-blue-700/40',
  COMPUTER: 'bg-fdc-olive/20 border-fdc-olive/50',
  HCO: 'bg-purple-900/20 border-purple-700/40',
  GUN: 'bg-orange-900/20 border-orange-700/40',
  OBSERVER: 'bg-cyan-900/20 border-cyan-700/40',
};

export default function AppHeader({
  scenarioName,
  onlineUsers = [],
  userRole,
  username,
  theme,
  onThemeToggle,
  onLogout,
  onModeToggle,
  displayMode = 'hub',
  onDisplayModeChange,
  onOpenUnitDetail,
  onOpenAdmin,
  onOpenTargetList,
  onOpenMetCorrection,
  onOpenFiringTable,
}) {
  const modeItems = [
    { id: 'hub', label: 'HUB' },
    { id: 'dual', label: 'DUAL' },
    { id: 'classic', label: 'CLASSIC' },
  ];

  return (
    <header className="hud-header no-print">
      {/* Logo */}
      <div className="hud-header-logo flex-shrink-0">
        <svg width="18" height="18" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
          <circle cx="32" cy="32" r="29" stroke="#C4972A" strokeWidth="1.5" opacity="0.7"/>
          <circle cx="32" cy="32" r="18" stroke="#4A6320" strokeWidth="1" opacity="0.5"/>
          <line x1="32" y1="3" x2="32" y2="61" stroke="#4A6320" strokeWidth="0.8" opacity="0.5"/>
          <line x1="3" y1="32" x2="61" y2="32" stroke="#4A6320" strokeWidth="0.8" opacity="0.5"/>
          <circle cx="32" cy="32" r="4" fill="#C4972A"/>
          <line x1="32" y1="14" x2="32" y2="28" stroke="#C4972A" strokeWidth="1.5"/>
        </svg>
        FDC
      </div>

      <div className="hud-header-sep" />

      {/* Scenario name */}
      <div className="hud-header-scenario truncate min-w-0 flex-1">
        {scenarioName || '—'}
      </div>

      {['hub', 'dual'].includes(displayMode) && (onOpenUnitDetail || onOpenAdmin || onOpenTargetList || onOpenMetCorrection || onOpenFiringTable) && (
        <>
          <div className="hud-header-sep" />
          {onOpenUnitDetail && (
            <button
              type="button"
              className="hud-header-action-btn"
              title="Open Unit Detail"
              onClick={onOpenUnitDetail}
            >
              <ClipboardList size={12} strokeWidth={2.2} />
              <span>Unit Detail</span>
            </button>
          )}
          {onOpenAdmin && (
            <button
              type="button"
              className="hud-header-action-btn"
              title="Open Admin"
              onClick={onOpenAdmin}
            >
              <ClipboardList size={12} strokeWidth={2.2} />
              <span>Admin</span>
            </button>
          )}
          {onOpenTargetList && (
            <button
              type="button"
              className="hud-header-action-btn"
              title="Open Target List"
              onClick={onOpenTargetList}
            >
              <Target size={12} strokeWidth={2.2} />
              <span>Target List</span>
            </button>
          )}
          {onOpenMetCorrection && (
            <button
              type="button"
              className="hud-header-action-btn"
              title="Open Met Correction"
              onClick={onOpenMetCorrection}
            >
              <Activity size={12} strokeWidth={2.2} />
              <span>Met Correction</span>
            </button>
          )}
          {onOpenFiringTable && (
            <button
              type="button"
              className="hud-header-action-btn"
              title="Open Firing Table"
              onClick={onOpenFiringTable}
            >
              <Table2 size={12} strokeWidth={2.2} />
              <span>Firing Table</span>
            </button>
          )}
        </>
      )}

      {/* Online users */}
      {onlineUsers.length > 0 && (
        <>
          <div className="hud-header-sep" />
          <div className="hidden lg:flex items-center gap-1">
            {onlineUsers.map(u => (
              <span
                key={`${u.username}:${u.sessionId || ''}`}
                title={u.username}
                className={`text-micro px-1.5 py-0.5 border font-condensed tracking-wider ${ROLE_BG[u.role]} ${ROLE_COLOR[u.role]}`}
              >
                {u.role}
              </span>
            ))}
          </div>
        </>
      )}

      <div className="hud-header-sep" />

      {/* My role */}
      <div className={`hud-role-badge ${ROLE_BG[userRole]} ${ROLE_COLOR[userRole]}`}>
        {userRole}
      </div>

      {/* Mode switcher */}
      {onDisplayModeChange ? (
        <div className="flex flex-shrink-0 overflow-hidden border border-fdc-muted/30">
          {modeItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onDisplayModeChange(item.id)}
              aria-pressed={displayMode === item.id}
              title={displayMode === item.id ? `${item.label} mode selected` : `Switch to ${item.label} mode`}
              className={`text-micro font-condensed tracking-wider px-2 py-1 transition-colors ${
                displayMode === item.id
                  ? 'bg-fdc-olive/25 text-fdc-lime'
                  : 'text-fdc-muted/60 hover:text-fdc-text hover:bg-fdc-olive/10'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : onModeToggle && (
        <button
          onClick={onModeToggle}
          title="Switch to Classic mode"
          className="text-micro font-condensed tracking-wider px-2 py-1 border border-fdc-muted/30 text-fdc-muted/60 hover:text-fdc-text hover:border-fdc-border transition-colors flex-shrink-0"
        >
          CLASSIC
        </button>
      )}

      {/* Theme toggle */}
      <button
        onClick={onThemeToggle}
        title={theme === 'night' ? 'Day Mode' : 'Night Mode'}
        className="text-micro font-condensed tracking-wider px-2 py-1 border border-fdc-border/50 text-fdc-muted hover:text-fdc-text hover:border-fdc-olive/60 transition-colors flex-shrink-0"
      >
        {theme === 'night' ? '☀ DAY' : '◑ NIGHT'}
      </button>

      {/* Logout */}
      <button
        onClick={onLogout}
        className="text-micro text-fdc-muted hover:text-red-400 px-1.5 py-1 hover:bg-red-900/20 transition-colors flex-shrink-0"
      >
        ออก
      </button>
    </header>
  );
}
