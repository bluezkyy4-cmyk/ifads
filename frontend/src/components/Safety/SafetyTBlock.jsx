import React, { useState, useEffect, useMemo } from 'react';
import { computeDF } from './safetyMath';
import { pol } from '../../utils/military';

// ── T Block cell styles ───────────────────────────────────────────────────────
const CELL = 'border border-fdc-lime/60 bg-black/40 text-center font-numeric font-bold text-sm text-fdc-yellow-text px-3 py-1.5 min-w-[72px]';
const CELL_AUTO = 'border border-fdc-lime/60 bg-fdc-lime/8 text-center font-numeric font-bold text-sm text-fdc-lime px-3 py-1.5 min-w-[72px]';
const CELL_INPUT = 'border border-fdc-lime/40 bg-black/60 text-center font-numeric font-bold text-sm text-fdc-yellow-text px-1 py-1 min-w-[72px] w-full outline-none focus:border-fdc-lime focus:bg-fdc-lime/10';
const EMPTY_CELL = 'border-0 bg-transparent min-w-[72px]';
const LABEL_RIGHT = 'pl-2 font-numeric text-xs font-bold tracking-widest uppercase text-fdc-muted whitespace-nowrap self-center';
const HEADER_INPUT = 'bg-transparent border-b border-fdc-lime/30 font-numeric text-xs text-fdc-yellow-text text-center outline-none focus:border-fdc-lime w-full';

// ── Editable cell ─────────────────────────────────────────────────────────────
function TCell({ value, onChange, isAuto = false, colSpan = 1, rowSpan = 1, placeholder = '—' }) {
  if (!onChange) {
    return (
      <td colSpan={colSpan} rowSpan={rowSpan} className={isAuto ? CELL_AUTO : CELL}>
        {value || '—'}
      </td>
    );
  }
  return (
    <td colSpan={colSpan} rowSpan={rowSpan} className="border border-fdc-lime/40 p-0 min-w-[72px]">
      <input
        className={CELL_INPUT}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
      />
    </td>
  );
}

// ── Row structure definition ──────────────────────────────────────────────────
const MIN_ROWS = [
  { key: 'minQeHe',  label: 'MIN QE HE' },
  { key: 'minQeWp',  label: 'MIN QE WP' },
  { key: 'minTiHe',  label: 'MIN HE TI M582' },
  { key: 'minTiWp',  label: 'MIN WP TI M582' },
  { key: 'minVt',    label: 'MIN VT M732' },
];

// ── Main Component ────────────────────────────────────────────────────────────
export default function SafetyTBlock({ firingUnits, safetyConfig, onSave }) {
  const gun = useMemo(
    () => (firingUnits || []).find(u => String(u.id) === String(safetyConfig?.gunId)),
    [firingUnits, safetyConfig]
  );

  // Center azimuth = pol from gun to center of safety corners
  const centerAzimuth = useMemo(() => {
    const corners = safetyConfig?.corners;
    if (!gun?.easting || !gun?.northing || !corners?.length) return null;
    const ctrE = corners.reduce((s, c) => s + Number(c.easting), 0) / corners.length;
    const ctrN = corners.reduce((s, c) => s + Number(c.northing), 0) / corners.length;
    const p = pol(gun.easting, gun.northing, ctrE, ctrN);
    return p?.directionMils ?? null;
  }, [gun, safetyConfig]);

  const aol        = gun?.azimuthOfLay ?? null;
  const leftLimit = null;
  const rightLimit = null;

  const dfLeft   = useMemo(() => computeDF(aol, leftLimit),    [aol, leftLimit]);
  const dfCenter = useMemo(() => computeDF(aol, centerAzimuth), [aol, centerAzimuth]);
  const dfRight  = useMemo(() => computeDF(aol, rightLimit),   [aol, rightLimit]);

  // User-editable fields — initialize from saved tBlock or defaults
  const saved = safetyConfig?.tBlock || {};
  const [fp,     setFp]     = useState(saved.fp     || '');
  const [ammo,   setAmmo]   = useState(saved.ammo   || 'HE/WP/SMK');
  const [angle,  setAngle]  = useState(saved.angle  || 'LOW');
  const [charge, setCharge] = useState(saved.charge || '');
  const [maxQeL, setMaxQeL] = useState(saved.maxQeL || '');
  const [maxQeR, setMaxQeR] = useState(saved.maxQeR || '');
  const [minVals, setMinVals] = useState(() =>
    Object.fromEntries(MIN_ROWS.map(r => [r.key, saved[r.key] || '']))
  );

  // Re-hydrate when safetyConfig changes (e.g. loaded from backend)
  useEffect(() => {
    const s = safetyConfig?.tBlock || {};
    setFp(s.fp     || '');
    setAmmo(s.ammo   || 'HE/WP/SMK');
    setAngle(s.angle  || 'LOW');
    setCharge(s.charge || '');
    setMaxQeL(s.maxQeL || '');
    setMaxQeR(s.maxQeR || '');
    setMinVals(Object.fromEntries(MIN_ROWS.map(r => [r.key, s[r.key] || ''])));
  }, [safetyConfig?.gunId]); // re-init only when gun changes

  const setMin = (key, val) => setMinVals(prev => ({ ...prev, [key]: val }));

  const handleSave = () => {
    const tBlock = {
      fp, ammo, angle, charge,
      maxQeL, maxQeR,
      ...minVals,
      // Auto values stored for reference
      aol: aol ?? '',
      dfLeft:   dfLeft   ?? '',
      dfCenter: dfCenter ?? '',
      dfRight:  dfRight  ?? '',
    };
    onSave?.(tBlock);
  };

  const hasGun   = !!gun;
  const hasZone  = !!(safetyConfig?.corners?.length);
  const canSave  = hasGun && hasZone;

  return (
    <div className="h-full overflow-y-auto p-4 space-y-4">

      {/* Status warnings */}
      {!hasGun && (
        <div className="text-xs font-numeric text-fdc-yellow-text border border-fdc-yellow-border px-3 py-2">
          ⚠ No gun selected — go to Pre-Occupation and select a Firing Unit
        </div>
      )}
      {hasGun && !hasZone && (
        <div className="text-xs font-numeric text-fdc-yellow-text border border-fdc-yellow-border px-3 py-2">
          ⚠ No safety zone defined — define rectangle in Pre-Occupation first
        </div>
      )}

      {/* ── T Block form ── */}
      <div className="flex flex-col items-center gap-0">

        {/* Header */}
        <div className="w-full max-w-lg mb-3 text-center space-y-1">
          <div className="flex items-center justify-center gap-2">
            <span className="font-numeric text-xs text-fdc-muted uppercase tracking-widest">FP</span>
            <input className={`${HEADER_INPUT} max-w-[80px]`} value={fp} onChange={e => setFp(e.target.value)} placeholder="185" />
            <span className="font-numeric text-xs text-fdc-muted">,</span>
            <input className={`${HEADER_INPUT} max-w-[160px]`} value={ammo} onChange={e => setAmmo(e.target.value)} placeholder="HE/WP/SMK" />
          </div>
          <div className="flex items-center justify-center gap-2">
            <select
              className="bg-transparent border-b border-fdc-lime/30 font-numeric text-xs text-fdc-yellow-text outline-none focus:border-fdc-lime px-1"
              value={angle}
              onChange={e => setAngle(e.target.value)}
            >
              <option value="LOW">LOW ANGLE</option>
              <option value="HIGH">HIGH ANGLE</option>
            </select>
            <span className="font-numeric text-xs text-fdc-muted">,</span>
            <span className="font-numeric text-xs text-fdc-muted">CHG</span>
            <input className={`${HEADER_INPUT} max-w-[80px]`} value={charge} onChange={e => setCharge(e.target.value)} placeholder="4GB" />
            <span className="font-numeric text-xs text-fdc-muted">, AOL</span>
            <span className="font-numeric text-xs font-bold text-fdc-lime">{aol ?? '—'}</span>
          </div>
        </div>

        {/* ── T Block table ── */}
        <div className="overflow-x-auto">
          <table className="border-collapse" style={{ tableLayout: 'fixed' }}>
            <tbody>

              {/* Row 1: [empty] | MAX QE L | MAX QE R | label */}
              <tr>
                <td className={EMPTY_CELL} />
                <TCell value={maxQeL} onChange={setMaxQeL} placeholder="MAX QE L" />
                <TCell value={maxQeR} onChange={setMaxQeR} placeholder="MAX QE R" />
                <td className={LABEL_RIGHT}>MAX QE</td>
              </tr>

              {/* Row 2: DF L | DF C | DF R | label */}
              <tr>
                <td className={CELL_AUTO}>{dfLeft ?? '—'}</td>
                <td className={CELL_AUTO}>{dfCenter ?? '—'}</td>
                <td className={CELL_AUTO}>{dfRight ?? '—'}</td>
                <td className={LABEL_RIGHT}>DF</td>
              </tr>

              {/* Rows 3-7: MIN values (cols 2-3, centered) */}
              {MIN_ROWS.map(({ key, label }) => (
                <tr key={key}>
                  <td className={EMPTY_CELL} />
                  <TCell
                    value={minVals[key]}
                    onChange={v => setMin(key, v)}
                    colSpan={2}
                    placeholder={label}
                  />
                  <td className={LABEL_RIGHT}>{label}</td>
                </tr>
              ))}

            </tbody>
          </table>
        </div>

        {/* DF auto-compute note */}
        <div className="mt-3 text-label font-numeric text-fdc-lime/40 text-center">
          DF = auto-computed &nbsp;|&nbsp; formula: (3200 + AOL − Az) mod 6400
          {!hasGun && ' · Select gun to compute'}
        </div>

      </div>

      {/* Save button */}
      <div className="flex justify-center pt-1">
        <button
          onClick={handleSave}
          disabled={!canSave}
          className="px-6 py-2 font-numeric text-xs font-bold tracking-widest uppercase border transition-colors disabled:opacity-30 disabled:cursor-not-allowed border-fdc-lime/50 text-fdc-lime hover:bg-fdc-lime/10 hover:border-fdc-lime"
        >
          Save T Block
        </button>
      </div>

      {/* REF */}
      <div className="text-label font-numeric text-gray-600 border-t border-gray-800 pt-2">
        REF: TC 3-09.81 Ch.14 Safety &nbsp;·&nbsp; DF values auto from Safety Zone data
      </div>
    </div>
  );
}
