import React, { useMemo } from 'react';
import { useScenario } from '../../context/ScenarioContext';
import { MISSION_STATUS, formatCircledNumber, formatFuzeLabel, formatProjectileLabel, formatRoundsLabel, formatSheafLabel, formatSpecialInstructions, missionDisplayName } from '../../utils/military';
import DtgText from '../common/DtgText';
import { formatWorksheetUnitToFireLabel } from '../../utils/worksheetUnitContext';

function AmmoSummary({ missions }) {
  const totals = useMemo(() => {
    const map = {};
    for (const m of missions) {
      for (const r of (m.rounds || [])) {
        if (!r.ammo) continue;
        const key = `${r.ammo.shell || 'HE'}/${formatFuzeLabel(r.ammo.fuze || 'Q')}/${r.ammo.lot || ''}`;
        map[key] = (map[key] || 0) + (r.ammo.count || 1);
      }
    }
    return Object.entries(map);
  }, [missions]);

  if (totals.length === 0) return null;
  return (
    <div className="mt-2">
      <div className="text-xs text-fdc-muted mb-1">กระสุนรวม:</div>
      {totals.map(([k, v]) => (
        <div key={k} className="text-xs font-numeric"><span className="text-fdc-yellow-text">{v} RD</span> {k}</div>
      ))}
    </div>
  );
}

function isAdjustFireWarningOrder(value) {
  return String(value || '').trim().toUpperCase() === 'ADJUST FIRE';
}

function formatAdjustingElementForFireOrder(fireOrder, cff) {
  if (fireOrder?.adjustingElementApplicable === false || !isAdjustFireWarningOrder(cff?.warningOrder)) {
    return '—';
  }
  return [fireOrder?.adjustingElement, fireOrder?.adjustRounds ? formatCircledNumber(Number(fireOrder.adjustRounds)) : ''].filter(Boolean).join(' ') || '—';
}

function MissionRecord({ mission }) {
  const st = MISSION_STATUS[mission.status] || MISSION_STATUS.PENDING;
  const cd = mission.computedData?.result;
  const m17DirectCht = String(mission.computedData?.config?.adjustFireMethod || '') === 'm17-adjust-fire';
  const fo = mission.fireOrder;
  const cff = mission.cff;
  const computedDisplay = (value, suffix = '') => (value == null || value === '' ? '—' : `${value}${suffix}`);

  return (
    <div className="panel mb-4 break-inside-avoid">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-fdc-olive/30 pb-2 mb-2">
        <div className="font-bold text-fdc-yellow-text text-base">{missionDisplayName(mission)}</div>
        <span className={st.css}>{st.en}</span>
        <div className="text-xs text-fdc-muted">{cff?.dtg || '—'}</div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        {/* CFF */}
        <div>
          <div className="text-xs font-bold text-fdc-lime tracking-wider mb-1">CALL FOR FIRE</div>
          <div className="space-y-0.5 text-xs">
            <div className="data-row"><span className="data-key">Observer</span><span className="data-value">{cff?.observerId}</span></div>
            <div className="data-row"><span className="data-key">Warning Order</span><span className="data-value">{cff?.warningOrder}</span></div>
            <div className="data-row"><span className="data-key">Grid</span><span className="data-value font-numeric">{cff?.targetEasting} {cff?.targetNorthing}</span></div>
            {cff?.targetAltitude ? <div className="data-row"><span className="data-key">Alt</span><span className="data-value">{cff.targetAltitude} m</span></div> : null}
            <div className="data-row"><span className="data-key">Target</span><span className="data-value">{cff?.targetDescription}</span></div>
            <div className="data-row"><span className="data-key">Shell/Fuze</span><span className="data-value">{formatProjectileLabel(cff?.projectile)}/{formatFuzeLabel(cff?.fuze)}</span></div>
            <div className="data-row"><span className="data-key">Control</span><span className="data-value">{cff?.methodOfControl}</span></div>
            {cff?.otAzimuthMils && <div className="data-row"><span className="data-key">OT Dir</span><span className="data-value">{cff.otAzimuthMils} มิล</span></div>}
            {cff?.remarks && <div className="data-row"><span className="data-key">Remarks</span><span className="data-value">{cff.remarks}</span></div>}
          </div>
        </div>

        {/* Fire Order */}
        <div>
          <div className="text-xs font-bold text-fdc-lime tracking-wider mb-1">FIRE ORDER</div>
          {fo ? (
            <div className="space-y-0.5 text-xs">
              <div className="data-row"><span className="data-key">Unit to Fire</span><span className="data-value">{formatWorksheetUnitToFireLabel(fo.unitToFire, fo)}</span></div>
              <div className="data-row"><span className="data-key">Adjusting</span><span className="data-value">{formatAdjustingElementForFireOrder(fo, cff)}</span></div>
              <div className="data-row"><span className="data-key">Distribution</span><span className="data-value">{formatSheafLabel(fo.distribution)}</span></div>
              <div className="data-row"><span className="data-key">Special Instr</span><span className="data-value">{formatSpecialInstructions(fo.specialInstructions, { details: fo.specialInstructionDetails })}</span></div>
              <div className="data-row"><span className="data-key">FFE</span><span className="data-value">{formatRoundsLabel(fo.methodOfFireEffect)} {formatProjectileLabel(fo.projectileEffect)}/{formatFuzeLabel(fo.fuzeEffect)}</span></div>
              <div className="data-row"><span className="data-key">Lot/Charge</span><span className="data-value">{fo.lotChgEffect}</span></div>
            </div>
          ) : <div className="text-xs text-gray-600">ยังไม่ออกคำสั่งยิง</div>}
        </div>
      </div>

      {/* Computed firing data */}
      {cd && (
        <div className="mt-3 bg-gray-800 rounded p-2">
          <div className="text-xs font-bold text-fdc-lime tracking-wider mb-2">FIRING DATA</div>
          <div className="grid grid-cols-4 gap-2 text-xs">
            {[
              ['DEFL', computedDisplay(cd.deflection)],
              ['QE', computedDisplay(cd.qe)],
              ['EL', computedDisplay(cd.elevation)],
              ['SITE', computedDisplay(m17DirectCht ? null : cd.totalSite), m17DirectCht],
              ['TOF', computedDisplay(cd.tof, cd.tof == null ? '' : 's')],
              ['PER', computedDisplay(cd.per, cd.per == null || cd.per === '—' ? '' : 'm')],
              ['FORK', computedDisplay(cd.fork)],
              ['DRIFT', computedDisplay(m17DirectCht ? null : cd.driftMils), m17DirectCht],
            ].map(([k, v, inactive]) => (
              <div key={k} className={`${inactive ? 'bg-black text-gray-500 ring-1 ring-black' : 'bg-gray-900'} rounded px-2 py-1`}>
                <div className="text-fdc-muted">{k}</div>
                <div className="font-bold font-numeric text-fdc-yellow-text">{v}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Rounds */}
      {mission.rounds?.length > 0 && (
        <div className="mt-3">
          <div className="text-xs font-bold text-fdc-lime tracking-wider mb-1">
            ROUNDS / การยิง ({mission.rounds.length})
          </div>
          <table className="w-full text-xs font-numeric">
            <thead>
              <tr className="text-fdc-muted">
                <th className="text-left py-0.5">#</th>
                <th className="text-left">DEFL</th>
                <th className="text-left">QE</th>
                <th className="text-left">Correction</th>
                <th className="text-left">Ammo</th>
              </tr>
            </thead>
            <tbody>
              {mission.rounds.map(r => (
                <tr key={r.id} className="border-t border-gray-800">
                  <td className="py-0.5 text-fdc-muted">{r.roundSeq}</td>
                  <td className="text-fdc-yellow-text">{r.computed?.deflection ?? '—'}</td>
                  <td className="text-fdc-yellow-text">{r.computed?.qe ?? '—'}</td>
                  <td className="text-fdc-muted">
                    {r.corrections ? `DEV:${r.corrections.deviation ?? 0} RG:${r.corrections.range ?? 0}` : '—'}
                  </td>
                  <td className="text-fdc-muted">
                    {r.ammo ? `${r.ammo.count ?? 1}rd ${r.ammo.shell ?? ''}` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function FiringSheet() {
  const { scenario, missions } = useScenario();

  const totalRounds = useMemo(() => {
    return missions.reduce((sum, m) => sum + (m.rounds?.length || 0), 0);
  }, [missions]);

  function handlePrint() { window.print(); }

  if (!scenario) return <div className="text-fdc-muted">กำลังโหลด...</div>;

  return (
    <div>
      {/* Controls */}
      <div className="flex items-center justify-between mb-4 no-print">
        <div>
          <span className="text-xs font-bold text-fdc-lime tracking-wider">FIRING SHEET / แผ่นบันทึกการยิง</span>
          <span className="text-xs text-fdc-muted ml-3">{missions.length} ภารกิจ | {totalRounds} rounds รวม</span>
        </div>
        <button className="btn-secondary text-xs" onClick={handlePrint}>🖨 Print / พิมพ์</button>
      </div>

      {/* Printable header */}
      <div className="panel mb-4">
        <div className="grid grid-cols-3 gap-4 text-xs">
          <div><span className="data-key">Scenario</span><div className="data-value">{scenario.name}</div></div>
          <div><span className="data-key">Printed</span><div className="data-value"><DtgText value={new Date()} /></div></div>
          <div><span className="data-key">GP Altitude</span><div className="data-value">{scenario.gunAltitude} m</div></div>
          <div><span className="data-key">LLHC</span><div className="data-value">{scenario.llhcEasting}E / {scenario.llhcNorthing}N</div></div>
          <div><span className="data-key">Azimuth of Lay</span><div className="data-value">{scenario.azimuthOfLay} มิล</div></div>
          <div><span className="data-key">Target Prefix</span><div className="data-value">{scenario.targetPrefix}</div></div>
        </div>
        <AmmoSummary missions={missions} />
      </div>

      {missions.length === 0 ? (
        <div className="panel text-center text-fdc-muted py-8">ยังไม่มีภารกิจ</div>
      ) : (
        missions.map(m => <MissionRecord key={m.id} mission={m} />)
      )}
    </div>
  );
}
