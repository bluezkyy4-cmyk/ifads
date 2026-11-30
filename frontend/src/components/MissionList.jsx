import React from 'react';
import { MISSION_STATUS, missionDisplayName } from '../utils/military';

export default function MissionList({ missions, activeMissionId, onSelect }) {
  if (missions.length === 0) {
    return <div className="p-4 text-xs text-fdc-muted/60">ยังไม่มีภารกิจ</div>;
  }

  return (
    <div>
      {missions.map(m => {
        const st = MISSION_STATUS[m.status] || MISSION_STATUS.PENDING;
        const isActive = m.id === activeMissionId;
        return (
          <button key={m.id} onClick={() => onSelect(m.id)}
            className={`w-full text-left p-3 border-b border-fdc-grid transition-colors hover:bg-fdc-panel
              ${isActive ? 'bg-fdc-panel border-l-2 border-l-fdc-yellow-border' : ''}`}
          >
            <div className="flex items-center justify-between">
              <span className="font-bold text-sm text-fdc-yellow-text" style={{ fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-value)' }}>
                {missionDisplayName(m)}
              </span>
              <span className={st.css}>{st.en}</span>
            </div>
            <div className="text-xs text-fdc-muted mt-1 truncate">
              {m.cff?.targetDescription || '—'}
            </div>
            <div className="text-xs text-fdc-muted/50 mt-0.5">
              {m.rounds?.length ?? 0} round(s)
            </div>
          </button>
        );
      })}
    </div>
  );
}
