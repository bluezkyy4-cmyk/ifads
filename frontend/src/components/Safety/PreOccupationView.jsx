import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  cornersFromTwoPoints,
  cornersFromCenterDim,
  rangesToCorners,
} from './safetyMath';
import { formatFiringUnitName } from '../../utils/military';
import GridCoordinateInput from '../common/GridCoordinateInput';

const LABEL_CLS   = 'text-detail font-bold tracking-widest uppercase text-fdc-muted';
const INPUT_CLS   = 'h-7 w-full border border-lime-300/30 bg-lime-300/5 px-2 font-numeric text-xs text-fdc-neon-yellow outline-none focus:border-lime-300/70 focus:bg-lime-300/8';
const SELECT_CLS  = 'h-7 w-full border border-lime-300/30 bg-[#0a100a] px-2 font-numeric text-xs text-fdc-neon-yellow outline-none focus:border-lime-300/70';
const SECTION_HDR = 'text-label font-bold tracking-widest uppercase text-fdc-lime/60 border-b border-fdc-lime/20 pb-1 mb-2';

function NumInput({ label, value, onChange, placeholder, grid = false }) {
  return (
    <div>
      <div className={LABEL_CLS}>{label}</div>
      {grid ? (
        <GridCoordinateInput
          className={INPUT_CLS}
          value={value}
          onValueChange={onChange}
          placeholder={placeholder}
        />
      ) : (
        <input
          className={INPUT_CLS}
          type="text"
          inputMode="numeric"
          value={value}
          onChange={e => onChange(e.target.value)}
          placeholder={placeholder}
        />
      )}
    </div>
  );
}

// ── Compass Rose SVG ──────────────────────────────────────────────────────────
function CompassRose({ leftLimit, rightLimit, azimuthOfLay, span, mechanicalCheck }) {
  const cx = 115, cy = 115, r = 90;

  function milToAngle(mils) {
    return ((mils / 6400) * 360 - 90 + 360) % 360;
  }
  function polarXY(mils, radius) {
    const a = milToAngle(mils) * (Math.PI / 180);
    return { x: cx + radius * Math.cos(a), y: cy + radius * Math.sin(a) };
  }

  const ll = polarXY(leftLimit,  r);
  const rl = polarXY(rightLimit, r);
  const sectorSpanMils = ((rightLimit - leftLimit) + 6400) % 6400;
  const largeArc       = sectorSpanMils > 3200 ? 1 : 0;
  const mechOk         = mechanicalCheck?.pass !== false;
  const limitColor     = mechOk ? '#a3e635' : '#f87171';
  const sectorFill     = mechOk ? 'rgba(122,154,58,0.22)' : 'rgba(239,68,68,0.18)';

  const aolPt   = azimuthOfLay != null ? polarXY(azimuthOfLay, r) : null;
  const mechLPt = mechanicalCheck?.mechLeft  != null ? polarXY(mechanicalCheck.mechLeft,  r * 0.85) : null;
  const mechRPt = mechanicalCheck?.mechRight != null ? polarXY(mechanicalCheck.mechRight, r * 0.85) : null;
  const mechSpanMils = mechanicalCheck?.type === 'limited'
    ? ((mechanicalCheck.mechRight - mechanicalCheck.mechLeft) + 6400) % 6400
    : 0;

  return (
    <svg width="230" height="230" className="select-none">
      <circle cx={cx} cy={cy} r={r}    fill="rgba(0,0,0,0.35)" stroke="#374151" strokeWidth="1" />
      <circle cx={cx} cy={cy} r={r/2}  fill="none"             stroke="#1f2937" strokeWidth="0.5" strokeDasharray="3,3" />

      {/* Safe sector */}
      <path
        d={`M ${cx} ${cy} L ${ll.x} ${ll.y} A ${r} ${r} 0 ${largeArc} 1 ${rl.x} ${rl.y} Z`}
        fill={sectorFill}
      />

      {/* Mechanical traverse arc */}
      {mechanicalCheck?.type === 'limited' && mechLPt && mechRPt && (
        <path
          d={`M ${cx} ${cy} L ${mechLPt.x} ${mechLPt.y} A ${r * 0.85} ${r * 0.85} 0 ${mechSpanMils > 3200 ? 1 : 0} 1 ${mechRPt.x} ${mechRPt.y} Z`}
          fill="none" stroke="#60a5fa" strokeWidth="1" strokeDasharray="5,3" opacity="0.7"
        />
      )}

      {/* AoL ray */}
      {aolPt && (
        <line x1={cx} y1={cy} x2={aolPt.x} y2={aolPt.y} stroke="#60a5fa" strokeWidth="1.5" strokeDasharray="4,3" />
      )}

      {/* Limit rays */}
      <line x1={cx} y1={cy} x2={ll.x} y2={ll.y} stroke={limitColor} strokeWidth="2" />
      <line x1={cx} y1={cy} x2={rl.x} y2={rl.y} stroke={limitColor} strokeWidth="2" />

      {/* Cardinals */}
      {[['N', 0], ['E', 1600], ['S', 3200], ['W', 4800]].map(([dir, mils]) => {
        const pt = polarXY(mils, r + 14);
        return <text key={dir} x={pt.x} y={pt.y + 4} textAnchor="middle" fontSize="13" fill="#6b7280" fontFamily="var(--font-family-numeric)" fontWeight="bold">{dir}</text>;
      })}

      <text x={ll.x} y={ll.y - 7} textAnchor="middle" fontSize="11" fill={limitColor} fontFamily="var(--font-family-numeric)">{leftLimit}</text>
      <text x={rl.x} y={rl.y - 7} textAnchor="middle" fontSize="11" fill={limitColor} fontFamily="var(--font-family-numeric)">{rightLimit}</text>
      {aolPt && <text x={aolPt.x} y={aolPt.y - 8} textAnchor="middle" fontSize="10" fill="#93c5fd" fontFamily="var(--font-family-numeric)">AOL</text>}

      <circle cx={cx} cy={cy} r={3} fill="#9ca3af" />
    </svg>
  );
}

// ── Range Table ───────────────────────────────────────────────────────────────
function RangeTable({ rows }) {
  return (
    <table className="w-full text-xs font-numeric border-collapse">
      <thead>
        <tr className="border-b border-fdc-lime/20">
          {['Corner', 'Az (mils)', 'Range (m)'].map(h => (
            <th key={h} className="py-1 pr-3 text-left text-label font-bold tracking-widest uppercase text-fdc-muted">{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={i} className="border-b border-gray-800">
            <td className="py-1 pr-3 text-fdc-lime">{row.label}</td>
            <td className="py-1 pr-3 text-fdc-neon-yellow">{row.azimuth ?? '—'}</td>
            <td className="py-1 text-fdc-neon-yellow">{row.range != null ? `${row.range}` : '—'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// ── Main View ─────────────────────────────────────────────────────────────────
export default function PreOccupationView({ firingUnits, savedConfig, onConfigChange }) {
  const [inputMode, setInputMode] = useState(savedConfig?.method || 'A1');
  const [gunId,     setGunId]     = useState(savedConfig?.gunId || '');

  // A1
  const [nwE, setNwE] = useState(savedConfig?.inputs?.A1?.nwE || '');
  const [nwN, setNwN] = useState(savedConfig?.inputs?.A1?.nwN || '');
  const [seE, setSeE] = useState(savedConfig?.inputs?.A1?.seE || '');
  const [seN, setSeN] = useState(savedConfig?.inputs?.A1?.seN || '');

  // A2
  const [ctrE,   setCtrE]   = useState(savedConfig?.inputs?.A2?.ctrE   || '');
  const [ctrN,   setCtrN]   = useState(savedConfig?.inputs?.A2?.ctrN   || '');
  const [widthM, setWidthM] = useState(savedConfig?.inputs?.A2?.widthM || '');
  const [depthM, setDepthM] = useState(savedConfig?.inputs?.A2?.depthM || '');
  const [azDim,  setAzDim]  = useState(savedConfig?.inputs?.A2?.azDim  || '');

  const gun = firingUnits?.find(u => String(u.id) === String(gunId));

  const corners = useMemo(() => {
    if (inputMode === 'A1') {
      if (!nwE || !nwN || !seE || !seN) return null;
      const [e1, n1, e2, n2] = [nwE, nwN, seE, seN].map(Number);
      if ([e1, n1, e2, n2].some(isNaN)) return null;
      return cornersFromTwoPoints(e1, n1, e2, n2);
    }
    if (!ctrE || !ctrN || !widthM || !depthM || !azDim) return null;
    const [ce, cn, w, d, az] = [ctrE, ctrN, widthM, depthM, azDim].map(Number);
    if ([ce, cn, w, d, az].some(isNaN)) return null;
    return cornersFromCenterDim(ce, cn, w, d, az);
  }, [inputMode, nwE, nwN, seE, seN, ctrE, ctrN, widthM, depthM, azDim]);

  const rangeRows = useMemo(() => {
    if (!gun?.easting || !gun?.northing || !corners) return [];
    return rangesToCorners(gun.easting, gun.northing, corners);
  }, [gun, corners]);

  // Propagate config changes upward → debounced save in SafetyPanel
  const prevConfigRef = useRef(null);
  useEffect(() => {
    if (!corners) return;
    const config = {
      method: inputMode,
      corners,
      gunId,
      inputs: {
        A1: { nwE, nwN, seE, seN },
        A2: { ctrE, ctrN, widthM, depthM, azDim },
      },
    };
    const serialized = JSON.stringify(config);
    if (serialized === prevConfigRef.current) return;
    prevConfigRef.current = serialized;
    onConfigChange?.(config);
  }, [corners, inputMode, gunId, nwE, nwN, seE, seN, ctrE, ctrN, widthM, depthM, azDim, onConfigChange]);

  const hasResult = !!(gun && corners);

  return (
    <div className="h-full overflow-y-auto p-3 space-y-4">

      {/* Gun */}
      <div>
        <div className={SECTION_HDR}>Gun Position</div>
        <div className="grid grid-cols-1 gap-3">
          <div>
            <div className={LABEL_CLS}>Firing Unit</div>
            <select className={SELECT_CLS} value={gunId} onChange={e => setGunId(e.target.value)}>
              <option value="">— Select gun —</option>
              {(firingUnits || []).map(u => (
                <option key={u.id} value={u.id}>{formatFiringUnitName(u, `Unit ${u.id}`)}</option>
              ))}
            </select>
          </div>
        </div>
        {gun && (
          <div className="mt-1.5 flex gap-4 font-numeric text-label text-fdc-muted">
            <span>E: {gun.easting ?? '—'}</span>
            <span>N: {gun.northing ?? '—'}</span>
            {gun.azimuthOfLay != null && <span>AOL: {gun.azimuthOfLay} mils</span>}
          </div>
        )}
      </div>

      {/* Rectangle input */}
      <div>
        <div className={`${SECTION_HDR} flex items-center justify-between`}>
          <span>Target Rectangle (Safety Zone)</span>
          <div className="flex gap-1">
            {['A1', 'A2'].map(m => (
              <button
                key={m}
                onClick={() => setInputMode(m)}
                className={`px-2 py-0.5 text-label font-bold font-numeric border transition-colors ${inputMode === m ? 'border-fdc-lime/60 bg-fdc-lime/10 text-fdc-lime' : 'border-gray-700 text-gray-500 hover:border-gray-500'}`}
              >
                {m === 'A1' ? '2-Corner' : 'Center+Dim'}
              </button>
            ))}
          </div>
        </div>

        {inputMode === 'A1' ? (
          <div className="grid grid-cols-2 gap-3">
            <NumInput label="NW Easting"  value={nwE} onChange={setNwE} placeholder="e.g. 3400" grid />
            <NumInput label="NW Northing" value={nwN} onChange={setNwN} placeholder="e.g. 5200" grid />
            <NumInput label="SE Easting"  value={seE} onChange={setSeE} placeholder="e.g. 3500" grid />
            <NumInput label="SE Northing" value={seN} onChange={setSeN} placeholder="e.g. 5100" grid />
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <NumInput label="Center Easting"  value={ctrE}   onChange={setCtrE}   placeholder="e.g. 3450" grid />
            <NumInput label="Center Northing" value={ctrN}   onChange={setCtrN}   placeholder="e.g. 5150" grid />
            <NumInput label="Width (m)"        value={widthM} onChange={setWidthM} placeholder="e.g. 1000" />
            <NumInput label="Depth (m)"        value={depthM} onChange={setDepthM} placeholder="e.g. 500" />
            <div className="col-span-2">
              <NumInput label="Azimuth of rectangle axis (mils)" value={azDim} onChange={setAzDim} placeholder="0–6400" />
            </div>
          </div>
        )}
      </div>

      {/* Results */}
      {hasResult && (
        <div>
          <div className={SECTION_HDR}>Range to Corners</div>
          <RangeTable rows={rangeRows} />
        </div>
      )}

      {!hasResult && (
        <div className="text-center text-fdc-muted font-numeric text-xs py-6">
          Select a gun + define rectangle to compute safety zone ranges
          {corners && !gun && <div className="mt-1 text-label">← Select a Firing Unit above</div>}
        </div>
      )}
    </div>
  );
}
