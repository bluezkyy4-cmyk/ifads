import React, { useState, useMemo } from 'react';
import { checkDangerClose, dangerCloseThreshold, isTargetInZone } from './safetyMath';
import { formatFuzeLabel, missionDisplayName } from '../../utils/military';

const LABEL_CLS  = 'text-detail font-bold tracking-widest uppercase text-fdc-muted';
const SELECT_CLS = 'h-7 w-full border border-lime-300/30 bg-[#0a100a] px-2 font-numeric text-xs text-fdc-yellow-text outline-none focus:border-lime-300/70';
const SECTION_HDR = 'text-label font-bold tracking-widest uppercase text-fdc-lime/60 border-b border-fdc-lime/20 pb-1 mb-2';

const CALIBER_OPTS = ['155', '105'];
const FUZE_OPTS    = ['QUICK', 'VT', 'PROX', 'DELAY', 'ICM'];

const PRE_FIRE_ITEMS = [
  { id: 'safety_fan',   label: 'Target within Safety Fan?' },
  { id: 'nfa',          label: 'Target NOT in NFA (No Fire Area)?' },
  { id: 'rfl',          label: 'Target does NOT cross RFL (Restricted Fire Line)?' },
  { id: 'danger_close', label: 'Danger Close assessed / cleared?' },
  { id: 'max_ord',      label: 'Max Ordinate clears terrain along GTL?' },
  { id: 'aircraft',     label: 'Airspace confirmed clear (no aircraft)?' },
  { id: 'ammo_auth',    label: 'Propellant/Projectile authorized per SOP?' },
];

function SafetyZoneBadge({ inZone }) {
  if (inZone === null) return null;
  return inZone
    ? <span className="ml-1 font-numeric text-micro text-fdc-lime border border-fdc-lime/30 px-1 py-0.5">✓ IN ZONE</span>
    : <span className="ml-1 font-numeric text-micro text-red-400  border border-red-500/40  px-1 py-0.5">⚠ OUTSIDE ZONE</span>;
}

function PreFireChecklist({ missionId, inZone }) {
  const [checks, setChecks] = useState(() => {
    // Pre-check safety_fan automatically based on zone result
    if (inZone === true)  return { safety_fan: true };
    if (inZone === false) return {};
    return {};
  });
  const toggle = (id) => setChecks(prev => ({ ...prev, [id]: !prev[id] }));
  const allPass    = PRE_FIRE_ITEMS.every(it => checks[it.id]);
  const doneCount  = PRE_FIRE_ITEMS.filter(it => checks[it.id]).length;

  return (
    <div className="space-y-1.5">
      {PRE_FIRE_ITEMS.map((item, i) => {
        const checked = !!checks[item.id];
        const isAuto  = item.id === 'safety_fan' && inZone !== null;
        return (
          <button
            key={item.id}
            onClick={() => toggle(item.id)}
            className={`w-full flex items-center gap-2.5 px-3 py-2 text-left border transition-colors ${
              checked
                ? 'border-fdc-lime/40 bg-fdc-lime/5 text-fdc-lime'
                : item.id === 'safety_fan' && inZone === false
                  ? 'border-red-500/50 bg-red-900/10 text-red-400'
                  : 'border-gray-700/60 bg-black/20 text-gray-400 hover:border-gray-600'
            }`}
          >
            <span className="text-base w-5 shrink-0">{checked ? '☑' : '☐'}</span>
            <span className="font-numeric text-xs flex-1">
              <span className="text-fdc-muted mr-1.5">{i + 1}.</span>
              {item.label}
            </span>
            {isAuto && (
              inZone === true
                ? <span className="text-micro text-fdc-lime/70">auto ✓</span>
                : <span className="text-micro text-red-400/80">⚠ computed</span>
            )}
          </button>
        );
      })}
      <div className={`flex items-center justify-between px-3 py-2 font-numeric text-xs border mt-2 ${allPass ? 'border-fdc-lime/50 bg-fdc-lime/8 text-fdc-lime' : 'border-gray-700 text-gray-500'}`}>
        <span>{doneCount}/{PRE_FIRE_ITEMS.length} CLEARED</span>
        {allPass && <span className="font-bold">✓ SAFE TO FIRE</span>}
      </div>
    </div>
  );
}

function DangerCloseMonitor({ mission, observers, caliber, fuze }) {
  const targetE = mission?.cff?.targetEasting;
  const targetN = mission?.cff?.targetNorthing;

  const result = useMemo(() => {
    if (targetE == null || targetN == null) return null;
    return checkDangerClose(targetE, targetN, observers, caliber, fuze);
  }, [targetE, targetN, observers, caliber, fuze]);

  const threshold = dangerCloseThreshold(caliber, fuze);

  if (!mission) return <div className="text-fdc-muted font-numeric text-xs text-center py-4">Select a mission to check Danger Close</div>;
  if (targetE == null || targetN == null) return <div className="text-fdc-muted font-numeric text-xs text-center py-4">Mission has no target grid</div>;

  return (
    <div className="space-y-2">
      <div className={`px-3 py-2 font-numeric text-xs border ${result?.isDangerClose ? 'border-red-500/60 bg-red-900/15 text-red-400' : 'border-fdc-lime/30 bg-fdc-lime/5 text-fdc-lime'}`}>
        {result?.isDangerClose
          ? `⚠ DANGER CLOSE — threshold ${threshold} m (${caliber}mm / ${formatFuzeLabel(fuze)})`
          : `✓ Clear — threshold ${threshold} m (${caliber}mm / ${formatFuzeLabel(fuze)})`}
      </div>
      {result && result.results.length > 0 ? (
        <table className="w-full text-xs font-numeric border-collapse">
          <thead>
            <tr className="border-b border-fdc-lime/20">
              {['Position', 'Range (m)', 'Status'].map(h => (
                <th key={h} className="py-1 pr-3 text-left text-label font-bold tracking-widest uppercase text-fdc-muted">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {result.results.map((r, i) => (
              <tr key={i} className={`border-b border-gray-800 ${r.isDangerClose ? 'text-red-400' : 'text-fdc-yellow-text'}`}>
                <td className="py-1 pr-3">{r.name}</td>
                <td className="py-1 pr-3">{r.range}</td>
                <td className="py-1">{r.isDangerClose ? '⚠ DC' : '✓'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="text-fdc-muted font-numeric text-label text-center py-2">No observer positions in scenario</div>
      )}
    </div>
  );
}

// ── Main View ─────────────────────────────────────────────────────────────────
export default function PostOccupationView({ missions, observers, safetyConfig }) {
  const [missionId, setMissionId] = useState('');
  const [caliber,   setcaliber]   = useState('155');
  const [fuze,      setFuze]      = useState('QUICK');

  const mission = missions?.find(m => String(m.id) === String(missionId)) || null;

  const inZone = useMemo(() => {
    if (!safetyConfig?.corners) return null;
    const e = mission?.cff?.targetEasting;
    const n = mission?.cff?.targetNorthing;
    return isTargetInZone(e, n, safetyConfig.corners);
  }, [mission, safetyConfig]);

  return (
    <div className="h-full overflow-y-auto p-3 space-y-4">

      {/* Mission + Ammo */}
      <div>
        <div className={SECTION_HDR}>Mission & Ammunition</div>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <div className={LABEL_CLS}>Mission</div>
            <select className={SELECT_CLS} value={missionId} onChange={e => setMissionId(e.target.value)}>
              <option value="">— Select —</option>
              {(missions || []).map(m => (
                <option key={m.id} value={m.id}>{missionDisplayName(m)}</option>
              ))}
            </select>
          </div>
          <div>
            <div className={LABEL_CLS}>Caliber</div>
            <select className={SELECT_CLS} value={caliber} onChange={e => setcaliber(e.target.value)}>
              {CALIBER_OPTS.map(c => <option key={c} value={c}>{c}mm</option>)}
            </select>
          </div>
          <div>
            <div className={LABEL_CLS}>Fuze</div>
            <select className={SELECT_CLS} value={fuze} onChange={e => setFuze(e.target.value)}>
              {FUZE_OPTS.map(f => <option key={f} value={f}>{formatFuzeLabel(f)}</option>)}
            </select>
          </div>
        </div>

        {/* Safety Zone status for selected mission */}
        {mission && (
          <div className="mt-2 flex items-center gap-2 font-numeric text-xs">
            <span className="text-fdc-muted">Safety Zone:</span>
            {inZone === null
              ? <span className="text-gray-600">No zone defined — set in Pre-Occupation</span>
              : <SafetyZoneBadge inZone={inZone} />}
          </div>
        )}
      </div>

      {/* Two columns */}
      <div className="grid grid-cols-2 gap-4 items-start">
        <div>
          <div className={SECTION_HDR}>Pre-Fire Safety Check (TC 3-09.81 Ch.14)</div>
          <PreFireChecklist missionId={missionId} key={missionId} inZone={inZone} />
        </div>
        <div>
          <div className={SECTION_HDR}>Danger Close Monitor</div>
          <DangerCloseMonitor mission={mission} observers={observers} caliber={caliber} fuze={fuze} />
        </div>
      </div>

      <div className="text-label font-numeric text-gray-600 border-t border-gray-800 pt-2">
        REF: TC 3-09.81 Ch.14 §III (DC) · §IV (Pre-Fire) &nbsp;|&nbsp;
        155mm: QUICK 600m / VT 750m / ICM 1000m &nbsp;·&nbsp; 105mm: QUICK 400m / ICM 700m
      </div>
    </div>
  );
}
