import React, { useMemo } from 'react';
import { missionDisplayName } from '../../utils/military';
import DtgText from '../common/DtgText';

const STATUS_META = {
  PENDING:           { short: 'PEND',  color: 'text-fdc-muted',    border: 'rgba(160,173,130,0.45)', dot: 'pulse-dot-muted' },
  FIRE_ORDER_ISSUED: { short: 'FIRE',  color: 'text-fdc-yellow-text',    border: 'var(--fdc-yellow-border)',  dot: 'pulse-dot-yellow' },
  ADJUSTING:         { short: 'ADJ',   color: 'text-fdc-yellow-text',    border: 'var(--fdc-yellow-border)',  dot: 'pulse-dot-yellow' },
  FFE:               { short: 'FFE',   color: 'text-fdc-lime',     border: 'rgba(122,154,58,0.65)',  dot: 'pulse-dot-lime'  },
  END_OF_MISSION:    { short: 'EOM',   color: 'text-fdc-muted/60', border: 'rgba(160,173,130,0.25)', dot: 'pulse-dot-muted' },
  CANCELLED:         { short: 'CANC',  color: 'text-red-400',      border: 'rgba(239,68,68,0.45)',   dot: 'pulse-dot-red'   },
};

const ACTIVE_STATUSES = new Set(['FIRE_ORDER_ISSUED', 'ADJUSTING', 'FFE']);

export default function MissionQueue({
  missions = [],
  activeMissionId,
  onSelect,
  onNewMission,
  onOpenDetail,
  metRecord,
}) {
  const sorted = useMemo(() =>
    [...missions].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
  , [missions]);

  const activeMet = metRecord;

  return (
    <aside className="mission-queue-panel no-print">
      {/* Header */}
      <div className="mission-queue-header">
        <span className="flex-1">MISSION QUEUE</span>
        <span className="text-fdc-muted/60 text-micro mr-1">{missions.length}</span>
        <button
          onClick={onNewMission}
          className="text-micro font-condensed tracking-wider px-2 py-0.5 border border-fdc-olive/50 text-fdc-lime hover:bg-fdc-olive/15 hover:border-fdc-lime/60 transition-colors"
        >
          + NEW
        </button>
      </div>

      {/* Mission list */}
      <div className="flex-1 overflow-y-auto">
        {sorted.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 px-3 text-center">
            <div className="text-fdc-muted/50 font-condensed text-micro tracking-wider">NO MISSIONS</div>
            <div className="text-fdc-muted/30 mt-1 text-micro">Click + NEW to create</div>
          </div>
        ) : (
          sorted.map((mission, idx) => {
            const isActive = mission.id === activeMissionId;
            const sm = STATUS_META[mission.status] || STATUS_META.PENDING;
            const isLive = ACTIVE_STATUSES.has(mission.status);
            const observer = mission.cff?.observer?.callSign;
            return (
              <div
                key={mission.id}
                className={`mission-card${isActive ? ' active' : ''}`}
                onClick={() => onSelect(mission)}
              >
                <div className="mission-card-header">
                  <div className="flex items-center gap-1.5">
                    {isLive && <span className={`pulse-dot ${sm.dot}`} />}
                    <span className="mission-card-id">{missionDisplayName(mission)}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`font-condensed text-micro px-1 py-px leading-tight ${sm.color}`}
                      style={{ border: `1px solid ${sm.border}`, letterSpacing: 'var(--letter-spacing-compact)' }}
                    >
                      {sm.short}
                    </span>
                    {onOpenDetail && (
                      <button
                        className="text-fdc-muted/50 hover:text-fdc-yellow-text transition-colors text-micro px-0.5"
                        title="Detail"
                        onClick={e => { e.stopPropagation(); onOpenDetail(mission); }}
                      >
                        ▸
                      </button>
                    )}
                  </div>
                </div>
                <div className="mission-card-data">
                  {observer && <span>OBS <span>{observer}</span></span>}
                  <span className="ml-auto text-fdc-muted/40"><DtgText value={mission.createdAt} /></span>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Met status widget */}
      <div className="status-widget">
        <div className="status-widget-label">MET STATUS</div>
        <div className={`status-widget-value ${!activeMet ? 'text-fdc-muted/40' : ''}`}>
          {activeMet
            ? <>{activeMet.mode === 'concurrent' ? 'CONC' : activeMet.mode === 'metVE' ? 'MET+VE' : 'SUB'} · <DtgText value={activeMet.savedAt || activeMet.metDtg} /></>
            : 'NO ACTIVE MET'
          }
        </div>
      </div>
    </aside>
  );
}
