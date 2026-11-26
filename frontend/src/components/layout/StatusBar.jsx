import React from 'react';
import DtgText from '../common/DtgText';

export default function StatusBar({ metRecord, lastComputedAt, wsConnected, connectionState, onlineUsers = [] }) {
  const metMode = metRecord?.mode === 'concurrent' ? 'CONC' : metRecord?.mode === 'metVE' ? 'MET+VE' : 'SUB';
  const state = connectionState || (wsConnected ? 'online' : 'offline');
  const online = state === 'online';
  const label = state === 'connecting' ? 'CONNECTING' : online ? 'ONLINE' : 'OFFLINE';

  return (
    <div className="hud-status-bar no-print">
      {/* WS indicator */}
      <div className="hud-status-bar-item">
        <span
          className={`pulse-dot ${online ? 'pulse-dot-lime' : 'pulse-dot-red'}`}
          style={online || state === 'connecting' ? undefined : { animation: 'none' }}
        />
        <span className="hud-status-bar-label">{label}</span>
      </div>

      <div className="hud-status-bar-sep" />

      {/* Scenario presence */}
      <div className="hud-status-bar-presence" aria-live="polite" aria-label={`ผู้ใช้ออนไลน์ ${onlineUsers.length} คน`}>
        <span className="hud-status-bar-label">USERS</span>
        <div className="hud-status-bar-presence-list">
          {onlineUsers.length > 0 ? onlineUsers.map((user) => (
            <span
              key={`${user.username}:${user.sessionId || ''}`}
              className="hud-presence-user"
              data-role={user.role || 'USER'}
              title={`${user.username || 'Unknown'} · ${user.role || 'USER'}`}
            >
              <span className="hud-presence-user-name">{user.username || 'Unknown'}</span>
              <span className="hud-presence-user-role">{user.role || 'USER'}</span>
            </span>
          )) : (
            <span className="hud-status-bar-value text-fdc-muted">—</span>
          )}
        </div>
      </div>

      <div className="hud-status-bar-sep" />

      {/* Met status */}
      <div className="hud-status-bar-item">
        <span className="hud-status-bar-label">MET</span>
        <span className={`hud-status-bar-value ${!metRecord ? 'text-fdc-muted' : ''}`}>
          {metRecord ? <>{metMode} <DtgText value={metRecord.savedAt || metRecord.metDtg} /></> : 'NO MET'}
        </span>
      </div>

      <div className="hud-status-bar-sep" />

      {/* Last computation */}
      {lastComputedAt && (
        <>
          <div className="hud-status-bar-item">
            <span className="hud-status-bar-label">LAST COMPUTE</span>
            <span className="hud-status-bar-value"><DtgText value={lastComputedAt} /></span>
          </div>
          <div className="hud-status-bar-sep" />
        </>
      )}

      <div style={{ flex: 1 }} />

      {/* System label */}
      <span className="hud-status-bar-label tracking-wider font-condensed text-micro">FDC / TC 3-09.81</span>
    </div>
  );
}
