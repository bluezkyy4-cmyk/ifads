import React from 'react';
import { MISSION_STATUS, formatFiringUnitName, formatFuzeLabel, formatProjectileLabel, missionDisplayName } from '../utils/military';

function InfoRow({ label, value }) {
  if (value == null || value === '') return null;
  return (
    <div className="py-1.5 border-b border-fdc-grid/40 last:border-0">
      <div className="text-value font-bold tracking-widest text-fdc-muted uppercase"
        style={{ fontFamily: 'var(--font-family-heading)' }}>{label}</div>
      <div className="text-xs text-fdc-neon-yellow font-numeric mt-0.5 truncate">{value}</div>
    </div>
  );
}

export default function MissionContextPanel({ activeMission, onStartAdjustment }) {
  const st = activeMission
    ? (MISSION_STATUS[activeMission.status] || MISSION_STATUS.PENDING)
    : null;

  const cff = activeMission?.cff;
  const computed = activeMission?.computedData;
  const defl = computed?.chartData?.chartDeflection ?? null;
  const qe = computed?.result?.qe ?? null;
  const el = computed?.tableReadings?.elevation ?? null;
  const site = computed?.siteData?.site ?? null;
  const chartRange = computed?.chartData?.chartRange ?? null;

  let locSummary = null;
  if (cff) {
    if (cff.locMethod === 'grid' && cff.gridEasting && cff.gridNorthing) {
      locSummary = `Grid E${cff.gridEasting} N${cff.gridNorthing}`;
    } else if (cff.locMethod === 'polar' && cff.polarDir && cff.polarDist) {
      locSummary = `Polar DIR ${cff.polarDir} DIS ${cff.polarDist}`;
    } else if (cff.locMethod === 'shift' && cff.shiftKP) {
      locSummary = `Shift ${cff.shiftKP}`;
    }
  }

  const hasResult = defl != null || qe != null || el != null;

  return (
    <div
      className="flex-shrink-0 w-60 bg-fdc-dark border-l border-fdc-border flex flex-col overflow-hidden no-print"
      style={{ boxShadow: '-2px 0 8px rgba(0,0,0,0.3)' }}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-fdc-border flex-shrink-0">
        <span
          className="text-value font-bold tracking-widest text-fdc-neon-yellow uppercase"
          style={{ fontFamily: 'var(--font-family-heading)' }}
        >
          Mission Status
        </span>
      </div>

      {/* Body */}
      <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 overflow-y-auto p-3">
        {!activeMission ? (
          <div className="text-xs text-fdc-muted/60 text-center py-6">ยังไม่ได้เลือก Mission</div>
        ) : (
          <div className="space-y-1">
            {/* Target number + status */}
            <div className="flex items-center justify-between mb-3">
              <span
                className="text-sm font-bold text-fdc-neon-yellow"
                style={{ fontFamily: 'var(--font-family-heading)' }}
              >
                {missionDisplayName(activeMission)}
              </span>
              <span className={st.css}>{st.en}</span>
            </div>

            <InfoRow label="Warning Order" value={cff?.warningOrder} />
            <InfoRow label="Observer" value={cff?.observer?.callSign} />
            <InfoRow label="หน่วยยิง" value={formatFiringUnitName(cff?.firingUnit)} />
            <InfoRow label="เป้าหมาย" value={cff?.targetDescription} />
            <InfoRow label="Location" value={locSummary} />
            <InfoRow label="Projectile / Fuze" value={cff ? `${formatProjectileLabel(cff.projectile, { field: 'thai', includeEnglish: true })} / ${formatFuzeLabel(cff.fuze)}` : null} />
            {cff?.dangerClose && (
              <div className="mt-2 rounded border border-red-700/50 bg-red-900/20 px-2 py-1.5 text-xs font-bold text-red-400 tracking-wide">
                ⚠ DANGER CLOSE
              </div>
            )}

            {/* Computed results */}
            {hasResult && (
              <div className="mt-3">
                <div
                  className="text-value font-bold tracking-widest text-fdc-lime uppercase mb-2"
                  style={{ fontFamily: 'var(--font-family-heading)' }}
                >
                  Fire Data
                </div>
                <div className="grid grid-cols-2 gap-px bg-fdc-grid/30 rounded overflow-hidden">
                  {[
                    { label: 'DEFL', value: defl },
                    { label: 'QE', value: qe != null ? Number(qe).toFixed(1) : null },
                    { label: 'EL', value: el != null ? Number(el).toFixed(1) : null },
                    { label: 'SITE', value: site != null ? Number(site).toFixed(1) : null },
                  ].map(({ label, value }) => (
                    <div key={label} className="bg-fdc-black/50 px-2 py-2 flex flex-col items-center">
                      <span
                        className="text-micro font-bold tracking-widest text-fdc-muted uppercase"
                        style={{ fontFamily: 'var(--font-family-heading)' }}
                      >{label}</span>
                      <span className="text-sm font-bold text-fdc-neon-yellow font-numeric mt-0.5">
                        {value ?? '—'}
                      </span>
                    </div>
                  ))}
                </div>
                {chartRange != null && (
                  <div className="mt-1 text-center text-xs text-fdc-muted font-numeric">
                    CHT RG: {Math.round(chartRange / 10) * 10} m
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
      {/* Bottom action */}
      <div className="flex-shrink-0 border-t border-fdc-border p-2">
        <button
          type="button"
          disabled={!activeMission}
          onClick={() => activeMission && onStartAdjustment?.(activeMission)}
          className="w-full rounded border border-fdc-olive/60 bg-fdc-olive/10 px-2 py-2 text-detail font-bold uppercase tracking-widest text-fdc-neon-yellow transition-colors hover:border-fdc-olive hover:bg-fdc-olive/20 disabled:cursor-not-allowed disabled:opacity-30"
          style={{ fontFamily: 'var(--font-family-heading)' }}
        >
          บันทึกผลการยิง
        </button>
      </div>
      </div>
    </div>
  );
}
