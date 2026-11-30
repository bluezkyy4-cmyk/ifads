import React, { useEffect, useRef, useState } from 'react';
import Modal from '../common/Modal';
import api from '../../utils/api';
import { useScenario } from '../../context/ScenarioContext';
import toast from 'react-hot-toast';
import {
  buildMetGroups,
  MET_GROUP_DEFINITIONS,
  normalizeMetGroups,
  parseMetGroups,
} from './metMessageGroups';

const ZONE_DEFS = [
  { lineNumber: '00', zoneHeight: 'SURFACE' },
  { lineNumber: '01', zoneHeight: '200' },
  { lineNumber: '02', zoneHeight: '500' },
  { lineNumber: '03', zoneHeight: '1000' },
  { lineNumber: '04', zoneHeight: '1500' },
  { lineNumber: '05', zoneHeight: '2000' },
  { lineNumber: '06', zoneHeight: '2500' },
  { lineNumber: '07', zoneHeight: '3000' },
  { lineNumber: '08', zoneHeight: '3500' },
  { lineNumber: '09', zoneHeight: '4000' },
  { lineNumber: '10', zoneHeight: '4500' },
  { lineNumber: '11', zoneHeight: '5000' },
  { lineNumber: '12', zoneHeight: '6000' },
  { lineNumber: '13', zoneHeight: '7000' },
  { lineNumber: '14', zoneHeight: '8000' },
  { lineNumber: '15', zoneHeight: '9000' },
  { lineNumber: '16', zoneHeight: '10000' },
  { lineNumber: '17', zoneHeight: '11000' },
  { lineNumber: '18', zoneHeight: '12000' },
  { lineNumber: '19', zoneHeight: '13000' },
  { lineNumber: '20', zoneHeight: '14000' },
  { lineNumber: '21', zoneHeight: '15000' },
  { lineNumber: '22', zoneHeight: '16000' },
  { lineNumber: '23', zoneHeight: '17000' },
  { lineNumber: '24', zoneHeight: '18000' },
  { lineNumber: '25', zoneHeight: '19000' },
  { lineNumber: '26', zoneHeight: '20000' },
];

function initZones() {
  return ZONE_DEFS.map(z => ({ ...z, windDir: '', windSpeed: '', temperature: '', pressure: '' }));
}

function parseNum(v) {
  if (v === '' || v == null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function padNum(value, length) {
  return String(value).replace(/\D/g, '').padStart(length, '0').slice(-length);
}

const EMPTY_HEADER = {
  identification: '', quality: '', octant: '',
  locationLat: '', locationLon: '',
  date: '', time: '', duration: '', stationHeight: '', mdpPressure: '',
};
const EMPTY_FOOTER = { fromDtg: '', toDtg: '', messageNumber: '', recorder: '', checked: '' };
const EMPTY_GROUPS = { A: '      ', B: '      ', C: '      ', D: '      ', E: '      ', F: '      ' };
const GROUP_ROWS = [['A', 'B'], ['C', 'D']];
const GROUP_ORDER = GROUP_ROWS.flat();
const RANDOM_LINE_NUMBERS = new Set(['00', '01', '02', '03', '04', '05', '06']);
const LINE_FIELD_SPECS = [
  { field: 'windDir', label: 'WIND DIR', length: 2 },
  { field: 'windSpeed', label: 'WIND SPD', length: 2 },
  { field: 'temperature', label: 'AIR TEMP', length: 3 },
  { field: 'pressure', label: 'AIR DEN', length: 3 },
];

function lineFieldGroup(value, length) {
  const raw = String(value ?? '').replace(/\D/g, '');
  return raw ? raw.padStart(length, '0').slice(-length) : ' '.repeat(length);
}

function packedClipboardLine(zone = {}) {
  const lineNumber = padNum(zone.lineNumber, 2);
  const windDir = lineFieldGroup(zone.windDir, 2);
  const windSpeed = lineFieldGroup(zone.windSpeed, 2);
  const temperature = lineFieldGroup(zone.temperature, 3);
  const pressure = lineFieldGroup(zone.pressure, 3);
  return [`${lineNumber}${windDir}${windSpeed}`, `${temperature}${pressure}`];
}

function buildClipboardText(groups, zones) {
  const normalized = normalizeMetGroups(groups);
  const lineRows = zones
    .filter(zone => RANDOM_LINE_NUMBERS.has(String(zone.lineNumber ?? '').padStart(2, '0')))
    .map(zone => packedClipboardLine(zone).join(' '));
  return [
    `${normalized.A} ${normalized.B}`,
    `${normalized.C} ${normalized.D}`,
    ...lineRows,
  ].join('\n');
}

function buildRandomMetDraft() {
  const now = new Date();
  const lineNumber = padNum(randInt(0, 6), 2);
  const baseWindDir = randInt(0, 63);
  const baseWindSpeed = randInt(4, 24);
  const baseTemp = randInt(278, 304);
  const baseDensity = randInt(940, 998);
  const date = padNum(now.getDate(), 2);
  const time = padNum(Math.min(239, now.getHours() * 10 + Math.round(now.getMinutes() / 6)), 3);
  const zones = initZones().map((zone, index) => {
    if (!RANDOM_LINE_NUMBERS.has(zone.lineNumber)) return zone;
    const layerStep = index;
    const windDir = (baseWindDir + layerStep * randInt(1, 3)) % 64;
    const windSpeed = Math.max(0, Math.min(60, baseWindSpeed + Math.round(layerStep * randInt(0, 2) / 2)));
    const temperature = Math.max(220, baseTemp - Math.round(layerStep * randInt(1, 3) / 2));
    const pressure = Math.max(500, baseDensity - Math.round(layerStep * randInt(4, 9)));
    return {
      ...zone,
      windDir: padNum(windDir, 2),
      windSpeed: padNum(windSpeed, 2),
      temperature: padNum(temperature, 3),
      pressure: padNum(pressure, 3),
    };
  });
  const header = {
    identification: 'METB3',
    quality: '0',
    octant: String(randInt(0, 3)),
    locationLat: padNum(randInt(80, 220), 3),
    locationLon: padNum(randInt(900, 999), 3),
    date,
    time,
    duration: String(randInt(1, 4)),
    stationHeight: padNum(randInt(5, 85), 3),
    mdpPressure: padNum(baseDensity, 3),
  };
  const groups = buildMetGroups({ ...header, zones }, lineNumber);
  const footer = {
    fromDtg: `${date}${time}Z`,
    toDtg: '',
    messageNumber: padNum(randInt(1, 999), 3),
    recorder: '',
    checked: '',
  };
  return { header, zones, groups, footer };
}

export function AddMetMessageForm({
  open = true,
  onClose,
  onSaved,
  editingMessage = null,
  embedded = false,
  closeOnSaved = true,
}) {
  const { scenario } = useScenario();
  const [saving, setSaving] = useState(false);
  const [header, setHeader] = useState(EMPTY_HEADER);
  const [zones, setZones] = useState(initZones);
  const [footer, setFooter] = useState(EMPTY_FOOTER);
  const [groups, setGroups] = useState(EMPTY_GROUPS);
  const inputRefs = useRef({});
  const lineInputRefs = useRef({});

  function applyGroups(nextGroups, nextZones = zones) {
    const parsed = parseMetGroups(nextGroups);
    setGroups(normalizeMetGroups(nextGroups));
    setHeader(h => ({
      ...h,
      identification: parsed.identification,
      octant: parsed.octant,
      locationLat: parsed.locationLat,
      locationLon: parsed.locationLon,
      date: parsed.date,
      time: parsed.time,
      duration: parsed.duration,
      stationHeight: parsed.stationHeight,
      mdpPressure: parsed.mdpPressure,
    }));
    setZones(nextZones.map(z => {
      const zoneLine = String(z.lineNumber ?? '').padStart(2, '0');
      if (zoneLine !== parsed.lineNumber) return z;
      return {
        ...z,
        windDir: parsed.windDir,
        windSpeed: parsed.windSpeed,
        temperature: parsed.airTemp,
        pressure: parsed.airDensity,
      };
    }));
  }

  useEffect(() => {
    if (!open) return;
    const metData = editingMessage?.metData || {};
    const nextZones = initZones().map(zone => {
      const existing = (metData.zones || []).find(z => String(z.lineNumber).padStart(2, '0') === zone.lineNumber);
      return existing ? { ...zone, ...existing } : zone;
    });
    const nextHeader = editingMessage ? {
      identification: metData.identification ?? 'METB3',
      quality: metData.quality ?? '',
      octant: metData.octant ?? '',
      locationLat: metData.locationLat ?? '',
      locationLon: metData.locationLon ?? '',
      date: metData.date ?? '',
      time: metData.time ?? '',
      duration: metData.duration ?? '',
      stationHeight: metData.stationHeight ?? '',
      mdpPressure: metData.mdpPressure ?? '',
    } : EMPTY_HEADER;
    const nextFooter = editingMessage ? {
      fromDtg: metData.fromDtg ?? '',
      toDtg: metData.toDtg ?? '',
      messageNumber: metData.messageNumber ?? '',
      recorder: metData.recorder ?? '',
      checked: metData.checked ?? '',
    } : EMPTY_FOOTER;
    const nextGroups = editingMessage
      ? buildMetGroups({ ...metData, ...nextHeader, zones: nextZones }, metData._metLineNumber)
      : EMPTY_GROUPS;
    setHeader(nextHeader);
    setZones(nextZones);
    setFooter(nextFooter);
    setGroups(nextGroups);
  }, [open, editingMessage]);

  function clearForm() {
    setHeader({ ...EMPTY_HEADER });
    setZones(initZones());
    setFooter({ ...EMPTY_FOOTER });
    setGroups({ ...EMPTY_GROUPS });
  }

  function handleRandomize() {
    const draft = buildRandomMetDraft();
    setHeader(draft.header);
    setZones(draft.zones);
    setGroups(draft.groups);
    setFooter(draft.footer);
  }

  async function handleCopyToClipboard() {
    try {
      if (!navigator?.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(buildClipboardText(groups, zones));
      toast.success('คัดลอก Met Message แล้ว');
    } catch {
      toast.error('คัดลอกไม่ได้');
    }
  }

  function setZ(lineNumber, field, value) {
    setZones(prev => {
      return prev.map(z => z.lineNumber === lineNumber ? { ...z, [field]: value } : z);
    });
  }
  function focusGroupInput(key, index) {
    inputRefs.current[`${key}${index}`]?.focus();
    inputRefs.current[`${key}${index}`]?.select();
  }
  function getNextPosition(key, index) {
    if (index < 5) return { key, index: index + 1 };
    const groupIndex = GROUP_ORDER.indexOf(key);
    const nextKey = GROUP_ORDER[groupIndex + 1];
    return nextKey ? { key: nextKey, index: 0 } : null;
  }
  function getPrevPosition(key, index) {
    if (index > 0) return { key, index: index - 1 };
    const groupIndex = GROUP_ORDER.indexOf(key);
    const prevKey = GROUP_ORDER[groupIndex - 1];
    return prevKey ? { key: prevKey, index: 5 } : null;
  }
  function setGroupChar(key, index, value, shouldAdvance = false) {
    const char = String(value ?? '').replace(/\s+/g, '').toUpperCase().slice(-1);
    const current = (groups[key] || '').padEnd(6, ' ').slice(0, 6).split('');
    current[index] = char;
    applyGroups({ ...groups, [key]: current.join('') });
    if (shouldAdvance && char) {
      const next = getNextPosition(key, index);
      if (next) requestAnimationFrame(() => focusGroupInput(next.key, next.index));
    }
  }
  function handleGroupKeyDown(event, key, index) {
    if (/^[a-z0-9]$/i.test(event.key)) {
      event.preventDefault();
      setGroupChar(key, index, event.key, true);
      return;
    }
    if (event.key === 'Backspace' && !event.currentTarget.value) {
      const prev = getPrevPosition(key, index);
      if (prev) {
        event.preventDefault();
        focusGroupInput(prev.key, prev.index);
      }
    }
  }
  function zoneFieldDisplay(rawVal, length) {
    if (rawVal == null || rawVal === '') return ' '.repeat(length);
    return String(rawVal).padStart(length, '0').slice(-length);
  }
  function setLineFieldChar(lineNumber, field, length, index, value, shouldAdvance = false) {
    const char = String(value ?? '').replace(/\D/g, '').slice(-1);
    const zone = zones.find(z => z.lineNumber === lineNumber) || {};
    const current = zoneFieldDisplay(zone[field], length).split('');
    current[index] = char;
    setZ(lineNumber, field, current.join('').trimEnd());
    if (shouldAdvance && char) {
      const next = getNextLinePosition(lineNumber, field, index);
      if (next) requestAnimationFrame(() => focusLineInput(next.lineNumber, next.field, next.index));
    }
  }
  function focusLineInput(lineNumber, field, index) {
    lineInputRefs.current[`${lineNumber}-${field}-${index}`]?.focus();
    lineInputRefs.current[`${lineNumber}-${field}-${index}`]?.select();
  }
  function getLinePositionList() {
    return zones.flatMap(zone => LINE_FIELD_SPECS.flatMap(spec => (
      Array.from({ length: spec.length }).map((_, index) => ({ lineNumber: zone.lineNumber, field: spec.field, index }))
    )));
  }
  function getNextLinePosition(lineNumber, field, index) {
    const positions = getLinePositionList();
    const currentIndex = positions.findIndex(pos => pos.lineNumber === lineNumber && pos.field === field && pos.index === index);
    return currentIndex >= 0 ? positions[currentIndex + 1] || null : null;
  }
  function getPrevLinePosition(lineNumber, field, index) {
    const positions = getLinePositionList();
    const currentIndex = positions.findIndex(pos => pos.lineNumber === lineNumber && pos.field === field && pos.index === index);
    return currentIndex > 0 ? positions[currentIndex - 1] : null;
  }
  function handleLineKeyDown(event, lineNumber, field, length, index) {
    if (/^\d$/.test(event.key)) {
      event.preventDefault();
      setLineFieldChar(lineNumber, field, length, index, event.key, true);
      return;
    }
    if (event.key === 'Backspace' && !event.currentTarget.value) {
      const prev = getPrevLinePosition(lineNumber, field, index);
      if (prev) {
        event.preventDefault();
        focusLineInput(prev.lineNumber, prev.field, prev.index);
      }
    }
  }

  async function handleSave() {
    if (!scenario?.id) return;
    const parsedHeader = parseMetGroups(groups);
    const metData = {
      dtg: `${parsedHeader.date}${parsedHeader.time}Z`,
      identification: groups.A.trim() ? parsedHeader.identification : '',
      quality: header.quality,
      octant: parsedHeader.octant,
      locationLat: parsedHeader.locationLat,
      locationLon: parsedHeader.locationLon,
      date: parsedHeader.date,
      time: parsedHeader.time,
      duration: parsedHeader.duration,
      stationHeight: parsedHeader.stationHeight,
      mdpPressure: parsedHeader.mdpPressure,
      zones: zones.map(z => ({
        lineNumber: z.lineNumber,
        zoneHeight: z.zoneHeight,
        windDir: parseNum(z.windDir),
        windSpeed: parseNum(z.windSpeed),
        temperature: parseNum(z.temperature),
        pressure: parseNum(z.pressure),
      })),
      fromDtg: footer.fromDtg,
      toDtg: footer.toDtg,
      messageNumber: footer.messageNumber,
      recorder: footer.recorder,
      checked: footer.checked,
      metGroups: { A: groups.A, B: groups.B, C: groups.C, D: groups.D },
      _metGroups: { A: groups.A, B: groups.B, C: groups.C, D: groups.D },
    };
    const payload = {
      metData: {
        ...(editingMessage?.metData || {}),
        ...metData,
      },
    };

    setSaving(true);
    try {
      let saved;
      if (editingMessage?.id) {
        const { data } = await api.put(`/scenarios/${scenario.id}/met/${editingMessage.id}`, payload);
        saved = data;
      } else {
        const { data } = await api.post(`/scenarios/${scenario.id}/met`, payload);
        saved = data;
      }
      toast.success(editingMessage?.id ? 'แก้ไข Met Message แล้ว' : 'บันทึก Met Message แล้ว');
      clearForm();
      onSaved?.(saved);
      if (closeOnSaved) onClose?.();
    } catch (err) {
      toast.error(err.response?.data?.error || 'บันทึกไม่ได้');
    } finally {
      setSaving(false);
    }
  }

  const body = (
      <div className={`${embedded ? 'h-full min-h-0 overflow-y-auto p-3 space-y-3' : 'space-y-3 p-3 bg-red-950/10'} text-xs`}>

        {/* Packed message section */}
        <div className="bg-fdc-panel/20">
          <div className="text-center text-fdc-yellow-text font-bold tracking-widest mb-2 pb-1"
            style={{ fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-label)', paddingTop: '8px' }}>
            COMPUTER MET MESSAGE — GROUP FORMAT
          </div>
	          <div className="space-y-2">
	            {GROUP_ROWS.map(row => (
	              <div key={row.join('')} className="grid grid-cols-2 gap-3">
                {row.map(key => {
                  const def = MET_GROUP_DEFINITIONS.find(item => item.key === key);
                  return (
                    <div key={key} className="border border-fdc-grid/40 p-1.5 bg-fdc-dark/30">
                      <div className="flex items-center justify-center mb-1">
                        <span className="text-fdc-yellow-text font-bold tracking-wider" style={{ fontSize: 'var(--font-size-micro)' }}>{def?.label}</span>
                      </div>
                      <div className="grid grid-cols-6 gap-1.5">
                        {Array.from({ length: 6 }).map((_, index) => (
                          <div key={`${key}${index}`} className="min-w-0">
                            <div className="text-fdc-muted text-center font-bold" style={{ fontSize: 'var(--font-size-micro)' }}>{key}{index + 1}</div>
                            <input
                              ref={el => { inputRefs.current[`${key}${index}`] = el; }}
                              className="da-input w-full text-center font-numeric font-bold"
                              style={{ fontSize: 'var(--font-size-input)', paddingLeft: 0, paddingRight: 0, height: '28px' }}
                              maxLength={1}
                              value={(groups[key] || '').padEnd(6, ' ')[index]?.trim() || ''}
                              onChange={e => setGroupChar(key, index, e.target.value, true)}
                              onKeyDown={e => handleGroupKeyDown(e, key, index)}
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
	              </div>
	            ))}
	          </div>
	          <div className="mt-3 flex justify-end border-t border-fdc-grid/30 pt-2">
	            <button
	              type="button"
	              className="border border-fdc-lime/60 bg-fdc-lime/10 px-3 py-1 text-xs font-bold text-fdc-lime transition-colors hover:bg-fdc-lime/20 disabled:opacity-40 disabled:cursor-not-allowed"
	              onClick={handleCopyToClipboard}
	              disabled={saving}
	              title="Copy to clipboard"
	            >
	              Copy
	            </button>
	          </div>
	        </div>

	        <div className="bg-fdc-panel/20">
          <div className="text-center text-fdc-yellow-text font-bold tracking-widest mb-2 pb-1"
            style={{ fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-label)', paddingTop: '8px' }}>
            LINE DETAIL
          </div>
          <div className="space-y-1.5 overflow-y-auto pr-1" style={{ maxHeight: '240px' }}>
            <div className="grid gap-1.5 text-fdc-muted font-bold uppercase tracking-wide px-1"
              style={{ gridTemplateColumns: '44px 72px 72px 96px 96px', fontSize: 'var(--font-size-micro)' }}>
              <div>LINE</div>
              {LINE_FIELD_SPECS.map(spec => <div key={spec.field} className="text-center">{spec.label}</div>)}
            </div>
            {zones.map(zone => (
              <div key={zone.lineNumber}
                className="grid gap-1.5 items-center px-1 py-1 border border-fdc-grid/30 bg-fdc-dark/25"
                style={{ gridTemplateColumns: '44px 72px 72px 96px 96px' }}>
                <div className="text-fdc-yellow-text font-numeric font-bold text-center" style={{ fontSize: 'var(--font-size-detail)' }}>{zone.lineNumber}</div>
                {LINE_FIELD_SPECS.map(spec => (
                  <div key={`${zone.lineNumber}-${spec.field}`} className="grid gap-1" style={{ gridTemplateColumns: `repeat(${spec.length}, minmax(0, 1fr))` }}>
                    {Array.from({ length: spec.length }).map((_, index) => (
                      <input
                        key={`${zone.lineNumber}-${spec.field}-${index}`}
                        ref={el => { lineInputRefs.current[`${zone.lineNumber}-${spec.field}-${index}`] = el; }}
                        className="da-input w-full text-center font-numeric font-bold"
                        style={{ fontSize: 'var(--font-size-value)', paddingLeft: 0, paddingRight: 0, height: '26px' }}
                        inputMode="numeric"
                        maxLength={1}
                        value={zoneFieldDisplay(zone[spec.field], spec.length)[index]?.trim() || ''}
                        onChange={e => setLineFieldChar(zone.lineNumber, spec.field, spec.length, index, e.target.value, true)}
                        onKeyDown={e => handleLineKeyDown(e, zone.lineNumber, spec.field, spec.length, index)}
                      />
                    ))}
                  </div>
                ))}
	              </div>
	            ))}
	          </div>
	          <div className="mt-3 flex flex-wrap justify-end gap-2 border-t border-fdc-grid/30 pt-2">
	            <button
	              type="button"
	              className="border border-red-400/35 bg-red-950/20 px-3 py-1 text-xs font-bold text-red-200 transition-colors hover:bg-red-900/30 disabled:opacity-40 disabled:cursor-not-allowed"
	              onClick={clearForm}
	              disabled={saving}
	            >
	              ล้าง
	            </button>
	            <button
	              type="button"
	              className="border border-fdc-yellow-border bg-fdc-yellow-accent px-3 py-1 text-xs font-bold text-fdc-on-yellow transition-colors hover:bg-fdc-yellow-accent-hover disabled:opacity-40 disabled:cursor-not-allowed"
	              onClick={handleRandomize}
	              disabled={saving}
	            >
	              สุ่มค่า
	            </button>
	            <button
	              type="button"
	              className="border border-red-400/70 bg-red-900/55 px-3 py-1 text-xs font-bold text-red-100 shadow-[0_0_14px_rgba(239,68,68,0.20)] transition-colors hover:bg-red-800/70 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed"
	              onClick={handleSave}
	              disabled={saving}
	            >
	              {saving ? 'กำลังบันทึก...' : 'บันทึก'}
	            </button>
	          </div>
	        </div>
	      </div>
	  );

  if (embedded) return body;
  const modalTitle = editingMessage ? 'แก้ไข DA Form 3677 — Computer Met Message' : 'DA Form 3677 — Computer Met Message';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={modalTitle}
      panelClassName="max-w-3xl"
      panelStyle={{
        border: '1px solid rgba(248,113,113,0.42)',
        boxShadow: '0 0 34px rgba(127,29,29,0.24), 0 0 0 1px rgba(248,113,113,0.16), inset 0 0 54px rgba(127,29,29,0.14)',
      }}
      headerContent={(
        <span className="font-condensed text-label tracking-widest uppercase text-red-200">
          ▶ {modalTitle}
        </span>
      )}
    >
      {body}
    </Modal>
  );
}

export default function AddMetMessageModal(props) {
  return <AddMetMessageForm {...props} />;
}
