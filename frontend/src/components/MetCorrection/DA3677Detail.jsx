import React from 'react';
import toast from 'react-hot-toast';
import { buildMetGroups } from './metMessageGroups';
import DtgText from '../common/DtgText';

function cleanGroup(value) {
  return String(value ?? '').trim();
}

function hasLineData(zone = {}) {
  return ['windDir', 'windSpeed', 'temperature', 'pressure'].some(field => {
    const value = zone[field];
    return value != null && value !== '';
  });
}

const COPY_LINE_NUMBERS = ['00', '01', '02', '03', '04', '05', '06'];

function packedGroup(value) {
  return String(value ?? '').padEnd(6, ' ').slice(0, 6);
}

function packedField(value, length) {
  const raw = String(value ?? '').replace(/\D/g, '');
  return raw ? raw.padStart(length, '0').slice(-length) : ' '.repeat(length);
}

function packedLine(zone = {}) {
  const lineNumber = packedField(zone.lineNumber, 2);
  const windDir = packedField(zone.windDir, 2);
  const windSpeed = packedField(zone.windSpeed, 2);
  const airTemp = packedField(zone.temperature, 3);
  const airDen = packedField(zone.pressure, 3);
  return `${lineNumber}${windDir}${windSpeed} ${airTemp}${airDen}`;
}

const GROUP_DETAILS = [
  { key: 'A', label: 'TYPE/OCT' },
  { key: 'B', label: 'LAT/LONG' },
  { key: 'C', label: 'DATE/TIME/DUR' },
  { key: 'D', label: 'ALT/PRES' },
];

export default function DA3677Detail({ metMessage }) {
  if (!metMessage) return null;
  const d = metMessage.metData || {};
  const groups = buildMetGroups(d);
  const lineZones = (d.zones || []).filter(hasLineData);
  const copyLineRows = COPY_LINE_NUMBERS
    .map(lineNumber => lineZones.find(zone => String(zone.lineNumber ?? '').padStart(2, '0') === lineNumber))
    .filter(Boolean);

  async function handleCopy() {
    try {
      if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      const text = [
        `${packedGroup(groups.A)} ${packedGroup(groups.B)}`,
        `${packedGroup(groups.C)} ${packedGroup(groups.D)}`,
        ...copyLineRows.map(packedLine),
      ].join('\n');
      await navigator.clipboard.writeText(text);
      toast.success('คัดลอก Met Message แล้ว');
    } catch {
      toast.error('คัดลอกไม่ได้');
    }
  }

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        <div className="text-center text-fdc-yellow-text font-bold tracking-widest py-1 mb-2"
          style={{ fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-body)' }}>
          COMPUTER MET MESSAGE
        </div>

        <div className="space-y-1.5 min-w-0 overflow-hidden">
          {[['A', 'B'], ['C', 'D']].map(row => (
            <div key={row.join('')} className="grid grid-cols-2 gap-2 min-w-0">
              {row.map(key => {
                const meta = GROUP_DETAILS.find(item => item.key === key);
                return (
                  <div key={key} className="min-w-0">
                    <div className="text-fdc-yellow-text font-bold truncate" style={{ fontSize: 'var(--font-size-detail)' }}>{meta.label}</div>
                    <div className="font-numeric font-bold text-fdc-yellow-text truncate"
                      style={{ fontSize: 'var(--font-size-h2)', lineHeight: 1.25, letterSpacing: 'var(--letter-spacing-tight)' }}>
                      {cleanGroup(groups[key])}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        {lineZones.length > 0 && (
          <div className="mt-3 min-w-0 overflow-hidden">
            <div className="text-fdc-lime font-bold truncate" style={{ fontSize: 'var(--font-size-detail)' }}>
              LINE DETAIL
            </div>
            <table className="w-full" style={{ borderCollapse: 'collapse', tableLayout: 'fixed' }}>
              <thead>
                <tr>
                  {['LINE NO', 'WIND DIR', 'WIND SPD', 'AIR TEMP', 'AIR DEN'].map(label => (
                    <th key={label}
                      className="text-fdc-muted font-bold uppercase tracking-wide text-center"
                      style={{ border: '1px solid rgba(74,99,32,0.45)', fontSize: 'var(--font-size-micro)', padding: '3px 1px', lineHeight: 1.1 }}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {lineZones.map(zone => (
                  <tr key={zone.lineNumber}>
                    {[
                      String(zone.lineNumber ?? '').padStart(2, '0'),
                      String(zone.windDir ?? ''),
                      String(zone.windSpeed ?? ''),
                      String(zone.temperature ?? ''),
                      String(zone.pressure ?? ''),
                    ].map((value, index) => (
                      <td key={index}
                        className="text-fdc-lime font-numeric font-bold text-center"
                        style={{ border: '1px solid rgba(74,99,32,0.35)', fontSize: 'var(--font-size-input)', padding: '3px 1px', lineHeight: 1.2 }}>
                        {value}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {metMessage.validAt && (
              <div className="text-fdc-muted text-center mt-2" style={{ fontSize: 'var(--font-size-label)' }}>
                สร้างข่าว: <span className="text-fdc-yellow-text font-numeric font-bold"><DtgText value={metMessage.validAt} /></span>
              </div>
            )}
          </div>
        )}
      </div>
      <div className="shrink-0 border-t border-fdc-border pt-2">
        <button
          type="button"
          className="min-h-[34px] w-full border border-fdc-lime/60 bg-fdc-lime/10 px-3 font-black uppercase tracking-widest text-fdc-lime transition-colors hover:bg-fdc-lime/20"
          style={{ fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-micro)' }}
          onClick={handleCopy}
        >
          Copy
        </button>
      </div>
    </div>
  );
}
