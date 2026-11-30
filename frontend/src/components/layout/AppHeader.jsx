import React from 'react';
import { Activity, ClipboardList, Moon, Network, ScrollText, Sun, Table2, Target } from 'lucide-react';
import { canUseDual } from '../../utils/roleCapabilities';
import AlertSoundSettingsButton from '../common/AlertSoundSettingsButton';

const ROLE_COLOR = {
  ADMIN: 'text-fdc-yellow-text',
  FDO: 'text-blue-400',
  COMPUTER: 'text-fdc-lime',
  HCO: 'text-purple-400',
  GUN: 'text-fdc-yellow-text',
  OBSERVER: 'text-cyan-300',
};
const ROLE_BG = {
  ADMIN: 'bg-fdc-yellow-accent border-fdc-yellow-border',
  FDO: 'bg-blue-900/20 border-blue-700/40',
  COMPUTER: 'bg-fdc-olive/20 border-fdc-olive/50',
  HCO: 'bg-purple-900/20 border-purple-700/40',
  GUN: 'bg-fdc-yellow-accent border-fdc-yellow-border',
  OBSERVER: 'bg-cyan-900/20 border-cyan-700/40',
};

export default function AppHeader({
  scenarioName,
  userRole,
  username,
  theme,
  onThemeToggle,
  onLogout,
  onModeToggle,
  displayMode = 'hub',
  onDisplayModeChange,
  onOpenUnitDetail,
  onOpenEntity,
  onOpenAdmin,
  adminPendingCount = 0,
  onOpenTargetList,
  onOpenMetCorrection,
  onOpenFiringTable,
  onOpenLog,
  activeModal = null,
}) {
  const modeItems = [
    { id: 'hub', label: 'HUB' },
    { id: 'dual', label: 'DUAL' },
    { id: 'classic', label: 'CLASSIC' },
  ].filter((item) => item.id !== 'dual' || canUseDual(userRole));
  const actionIsActive = (...modalIds) => modalIds.includes(activeModal);

  return (
    <header className="hud-header no-print">
      {/* Logo */}
      <div className="hud-header-logo flex-shrink-0">
        <svg width="18" height="18" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
          <circle cx="32" cy="32" r="29" stroke="var(--fdc-yellow-border)" strokeWidth="1.5" opacity="0.7"/>
          <circle cx="32" cy="32" r="18" stroke="#4A6320" strokeWidth="1" opacity="0.5"/>
          <line x1="32" y1="3" x2="32" y2="61" stroke="#4A6320" strokeWidth="0.8" opacity="0.5"/>
          <line x1="3" y1="32" x2="61" y2="32" stroke="#4A6320" strokeWidth="0.8" opacity="0.5"/>
          <circle cx="32" cy="32" r="4" fill="var(--fdc-yellow-accent)"/>
          <line x1="32" y1="14" x2="32" y2="28" stroke="var(--fdc-yellow-border)" strokeWidth="1.5"/>
        </svg>
        FDC
      </div>

      <div className="hud-header-sep" />

      {/* Scenario name */}
      <div className="hud-header-scenario truncate min-w-0 flex-1">
        {scenarioName || '—'}
      </div>

      {['hub', 'dual'].includes(displayMode) && (onOpenUnitDetail || onOpenEntity || onOpenAdmin || onOpenTargetList || onOpenMetCorrection || onOpenFiringTable || onOpenLog) && (
        <>
          <div className="hud-header-sep" />
          <nav className="hud-header-action-strip" aria-label="Scenario actions">
            {onOpenUnitDetail && (
              <button
                type="button"
                className={`hud-header-action-btn ${actionIsActive('hub-unit-detail', 'hub-firing-unit') ? 'is-active' : ''}`}
                title="Open Unit Detail"
                aria-pressed={actionIsActive('hub-unit-detail', 'hub-firing-unit')}
                onClick={onOpenUnitDetail}
              >
                <ClipboardList size={12} strokeWidth={2.2} />
                <span>Unit Detail</span>
              </button>
            )}
            {onOpenEntity && (
              <button
                type="button"
                className={`hud-header-action-btn ${actionIsActive('hub-entity') ? 'is-active' : ''}`}
                title="Open Entity Relationships"
                aria-pressed={actionIsActive('hub-entity')}
                onClick={onOpenEntity}
              >
                <Network size={12} strokeWidth={2.2} />
                <span>Entity</span>
              </button>
            )}
            {onOpenAdmin && (
              <button
                type="button"
                className={`hud-header-action-btn hud-header-admin-action ${actionIsActive('admin-members') ? 'is-active' : ''}`}
                title={adminPendingCount > 0 ? `Open Admin · ${adminPendingCount} pending approvals` : 'Open Admin'}
                aria-label={adminPendingCount > 0 ? `Open Admin, ${adminPendingCount} pending approvals` : 'Open Admin'}
                aria-pressed={actionIsActive('admin-members')}
                onClick={onOpenAdmin}
              >
                <ClipboardList size={12} strokeWidth={2.2} />
                <span>Admin</span>
                {adminPendingCount > 0 && (
                  <span className="hud-header-admin-pending font-numeric" aria-hidden="true">
                    {adminPendingCount}
                  </span>
                )}
              </button>
            )}
            {onOpenTargetList && (
              <button
                type="button"
                className={`hud-header-action-btn ${actionIsActive('hub-target-list', 'hub-target-readonly') ? 'is-active' : ''}`}
                title="Open Target List"
                aria-pressed={actionIsActive('hub-target-list', 'hub-target-readonly')}
                onClick={onOpenTargetList}
              >
                <Target size={12} strokeWidth={2.2} />
                <span>Target List</span>
              </button>
            )}
            {onOpenMetCorrection && (
              <button
                type="button"
                className={`hud-header-action-btn ${actionIsActive('met') ? 'is-active' : ''}`}
                title="Open Met Correction"
                aria-pressed={actionIsActive('met')}
                onClick={onOpenMetCorrection}
              >
                <Activity size={12} strokeWidth={2.2} />
                <span>Met Correction</span>
              </button>
            )}
            {onOpenFiringTable && (
              <button
                type="button"
                className={`hud-header-action-btn ${actionIsActive('table') ? 'is-active' : ''}`}
                title="Open Firing Table"
                aria-pressed={actionIsActive('table')}
                onClick={onOpenFiringTable}
              >
                <Table2 size={12} strokeWidth={2.2} />
                <span>Firing Table</span>
              </button>
            )}
            {onOpenLog && (
              <button
                type="button"
                className={`hud-header-action-btn ${actionIsActive('unit-log') ? 'is-active' : ''}`}
                title="Open Unit Activity Log"
                aria-pressed={actionIsActive('unit-log')}
                onClick={onOpenLog}
              >
                <ScrollText size={12} strokeWidth={2.2} />
                <span>Log</span>
              </button>
            )}
          </nav>
        </>
      )}

      <div className="hud-header-sep" />

      {/* My role */}
      <div className={`hud-role-badge ${ROLE_BG[userRole]} ${ROLE_COLOR[userRole]}`}>
        {userRole}
      </div>

      <div className="hud-header-sep" />

      {/* Mode switcher */}
      {onDisplayModeChange ? (
        <div className="hud-header-mode-strip" aria-label="Display mode">
          {modeItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onDisplayModeChange(item.id)}
              aria-pressed={displayMode === item.id}
              title={displayMode === item.id ? `${item.label} mode selected` : `Switch to ${item.label} mode`}
              className={`hud-header-mode-item ${displayMode === item.id ? 'is-active' : ''}`}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : onModeToggle && (
        <button
          onClick={onModeToggle}
          title="Switch to Classic mode"
          className="hud-header-utility-action"
        >
          CLASSIC
        </button>
      )}

      <div className="hud-header-sep" />

      {/* Theme toggle */}
      <button
        type="button"
        onClick={onThemeToggle}
        title={theme === 'night' ? 'Day Mode' : 'Night Mode'}
        aria-label={theme === 'night' ? 'Switch to Day Mode' : 'Switch to Night Mode'}
        className="hud-header-utility-action"
      >
        {theme === 'night' ? <Sun size={13} aria-hidden="true" /> : <Moon size={13} aria-hidden="true" />}
        <span>{theme === 'night' ? 'DAY' : 'NIGHT'}</span>
      </button>

      <div className="hud-header-sep" />

      <AlertSoundSettingsButton className="hud-header-utility-action" />

      <div className="hud-header-sep" />

      {/* Logout */}
      <button
        type="button"
        onClick={onLogout}
        className="hud-header-utility-action is-logout"
      >
        ออก
      </button>
    </header>
  );
}
