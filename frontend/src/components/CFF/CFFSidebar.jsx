import React, { useMemo } from 'react';
import { Trash2 } from 'lucide-react';
import { missionDisplayName } from '../../utils/military';
import DtgText from '../common/DtgText';
import { isTargetInZone } from '../Safety/safetyMath';
import { shouldShowNewCffAttention } from '../../utils/cffAttention';

const STATUS_META = {
  PENDING:            { short: 'PEND',  color: 'text-fdc-muted',    border: 'rgba(160,173,130,0.45)' },
  FIRE_ORDER_ISSUED:  { short: 'FIRE',  color: 'text-fdc-yellow-text',    border: 'var(--fdc-yellow-border)'  },
  ADJUSTING:          { short: 'ADJ',   color: 'text-fdc-yellow-text',    border: 'var(--fdc-yellow-border)'  },
  FFE:                { short: 'FFE',   color: 'text-fdc-lime',     border: 'rgba(122,154,58,0.65)'  },
  END_OF_MISSION:     { short: 'EOM',   color: 'text-fdc-muted/60', border: 'rgba(160,173,130,0.25)' },
  CANCELLED:          { short: 'CANC',  color: 'text-red-400',      border: 'rgba(239,68,68,0.45)'   },
};

export default function CFFSidebar({
  missions,
  activeMissionId,
  onSelect,
  onDelete,
  canDelete = false,
  safetyConfig,
  attentionUser = null,
  attentionFireStations = [],
  attentionHierarchyEdges = [],
}) {
  const orderedMissions = useMemo(() => (
    [...missions].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
  ), [missions]);

  if (orderedMissions.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full px-3 py-6 text-center">
        <div className="text-fdc-muted/60" style={{ fontSize: 'var(--font-size-label)' }}>ยังไม่มี CFF</div>
        <div className="text-fdc-muted/40 mt-1" style={{ fontSize: 'var(--font-size-micro)' }}>กด "ขอยิง" เพื่อส่ง CFF</div>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto">
      {orderedMissions.map((mission, i) => {
        const isActive = mission.id === activeMissionId;
        const sm = STATUS_META[mission.status] || STATUS_META.PENDING;
        const observer = mission.cff?.observer?.callSign;
        const missionType = mission.cff?.typeOfMission || mission.cff?.warningOrder;
        const inZone = isTargetInZone(
          mission.cff?.targetEasting, mission.cff?.targetNorthing,
          safetyConfig?.corners || null
        );
        const isNewCff = shouldShowNewCffAttention(
          attentionUser,
          mission,
          attentionFireStations,
          { hierarchyEdges: attentionHierarchyEdges }
        );

        return (
          <div
            key={mission.id}
            className={`classic-cff-row border-b border-fdc-grid/20 transition-colors ${isNewCff ? 'is-new-cff' : ''} ${
              isActive ? 'bg-fdc-olive/15 border-l-2 border-l-fdc-yellow-border' : 'hover:bg-fdc-panel/40'
            }`}
          >
            <button
              className="relative z-[1] w-full text-left px-2 py-1.5"
              onClick={() => onSelect(mission)}
              aria-label={isNewCff ? `${missionDisplayName(mission)} · NEW CFF · รอออกคำสั่งยิง` : undefined}
            >
              {/* Header row: target number (left) + badges (right) */}
              <div className="flex items-start justify-between gap-1 mb-1">
                <span
                  className="font-bold text-fdc-yellow-text tracking-widest leading-tight"
                  style={{ fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-detail)' }}
                >
                  {missionDisplayName(mission)}
                </span>
                <div className="flex items-center gap-1 flex-shrink-0">
                  {isNewCff && (
                    <span className="classic-new-cff-tag" title="CFF ใหม่ · รอออกคำสั่งยิง">NEW CFF</span>
                  )}
                  {inZone === false && (
                    <span
                      title="Target outside Safety Zone"
                      className="font-bold leading-tight px-1 py-0.5 text-red-400"
                      style={{ fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-micro)', border: '1px solid rgba(239,68,68,0.5)', letterSpacing: 'var(--letter-spacing-compact)' }}
                    >
                      ⚠ OOZ
                    </span>
                  )}
                  <span
                    className={`font-bold leading-tight px-1 py-0.5 ${sm.color}`}
                    style={{ fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-micro)', border: `1px solid ${sm.border}`, letterSpacing: 'var(--letter-spacing-compact)' }}
                  >
                    {sm.short}
                  </span>
                </div>
              </div>

              {/* Observer */}
              {observer && (
                <div className="text-fdc-muted" style={{ fontSize: 'var(--font-size-micro)' }}>
                  OBS: {observer}
                </div>
              )}

              {/* Mission type + index + time */}
              <div className="flex items-center gap-1.5 mt-0.5">
                {missionType && (
                  <span className="text-fdc-muted/70" style={{ fontSize: 'var(--font-size-micro)' }}>{missionType}</span>
                )}
                <span className="text-fdc-muted/50 ml-auto" style={{ fontSize: 'var(--font-size-micro)' }}>
                  #{orderedMissions.length - i} · <DtgText value={mission.createdAt} />
                </span>
              </div>
            </button>

            {canDelete && (
              <div className="flex justify-end px-2 pb-1">
                <button
                  type="button"
                  className="inline-flex h-6 w-6 items-center justify-center border border-red-500/40 bg-red-950/20 text-red-400 hover:border-red-300 hover:bg-red-900/35 hover:text-red-200 transition-colors"
                  title={`ลบ ${missionDisplayName(mission)}`}
                  aria-label={`ลบ ${missionDisplayName(mission)}`}
                  onClick={e => { e.stopPropagation(); onDelete?.(mission); }}
                >
                  <Trash2 size={13} strokeWidth={2.2} />
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
