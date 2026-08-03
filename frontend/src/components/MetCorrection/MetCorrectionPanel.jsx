import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useScenario } from '../../context/ScenarioContext';
import api from '../../utils/api';
import toast from 'react-hot-toast';
import { buildCorrectionIdentity, getConcurrentRecordDisplayName, getCorrectionDisplayName } from '../../utils/correctionIdentity';
import { formatDtgStamp } from '../../utils/dtg';
import { normalizeMetTemperature } from '../../utils/metTemperature';
import AddMetMessageModal, { AddMetMessageForm } from './AddMetMessageModal';
import DA3677Detail from './DA3677Detail';
import DA4200Sheet from './DA4200Sheet';
import DtgText from '../common/DtgText';
import { buildMetGroups, parseMetGroups } from './metMessageGroups';
import { CHARGES, expandScenarioGridCoord, formatFiringUnitName, formatFuzeLabel, missionDisplayName, pol } from '../../utils/military';
import { buildMetCorrectionRecord, computeLiveSiteDataFromTableG, computeMetCorrection } from './metCorrectionEngine';

// Zone ZZ '03' = 1000 m — default ballistic met line for artillery
const DEFAULT_MET_LINE = '03';

function normalizeMils(value) {
  if (value == null || value === '') return null;
  return ((Math.round(Number(value)) % 6400) + 6400) % 6400;
}

function roundHalfToEvenStep(value, step = 1) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || !Number.isFinite(step) || step === 0) return null;
  const scaled = numeric / step;
  const floor = Math.floor(scaled);
  const fraction = scaled - floor;
  const epsilon = 1e-10;
  if (Math.abs(fraction - 0.5) <= epsilon) {
    return (floor % 2 === 0 ? floor : floor + 1) * step;
  }
  return Math.round(scaled) * step;
}

function asNumber(value) {
  if (value == null || value === '') return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function divideValues(left, right, step = 0.1) {
  const l = asNumber(left);
  const r = asNumber(right);
  if (l == null || r == null || r === 0) return null;
  return roundHalfToEvenStep(l / r, step);
}

function metRecordCreatedMs(record) {
  const value = record?.savedAt || record?.metDtg || record?.createdAt || record?.id || '';
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function sortMetRecordsByCreated(records = []) {
  return [...records].sort((a, b) => {
    const diff = metRecordCreatedMs(a) - metRecordCreatedMs(b);
    if (diff !== 0) return diff;
    return String(a?.id || '').localeCompare(String(b?.id || ''));
  });
}

function buildMetRecordSequenceMap(records = []) {
  return sortMetRecordsByCreated(records).reduce((map, record, index) => {
    map[record.id] = record?.computeMeta?.metSequence ?? (index + 1);
    return map;
  }, {});
}

function metGroupNumber(value) {
  const digits = String(value ?? '').replace(/\D/g, '');
  return digits === '' ? null : Number(digits);
}

function roundedTo10(value) {
  const numeric = asNumber(value);
  return numeric == null ? null : roundHalfToEvenStep(numeric, 10);
}

function latGroupRoundedTo10(latGroup) {
  const numeric = metGroupNumber(latGroup);
  if (numeric == null) return null;
  return roundedTo10(numeric / 10);
}

function extractMetFromDA3677(metData, lineNumber = DEFAULT_MET_LINE) {
  const zones = metData?.zones || [];
  const wantedLine = String(lineNumber || DEFAULT_MET_LINE).padStart(2, '0');
  const zone = zones.find(z => String(z.lineNumber ?? '').padStart(2, '0') === wantedLine) || zones[0] || {};
  const windDirDeg = (zone.windDir ?? 0) * 10;
  const windDirMils = normalizeMils((windDirDeg * 6400) / 360);
  const windSpeed = zone.windSpeed ?? 0;
  const temp = normalizeMetTemperature(zone.temperature);
  const airTempPercent = temp.airTempPercent;
  const pressure = zone.pressure ?? 1013;
  const airDensityPercent = Math.round((pressure / 1013.25) * 100);
  return {
    windDirectionMils: windDirMils,
    windSpeed,
    airTempPercent,
    airDensityPercent,
    propellantTempF: 70,
    mvVariationMps: 0,
    projectileWeightSquares: 0,
    _metLineNumber: wantedLine,
    _windDirMils: windDirMils,
    _metTemperatureRaw: temp.raw,
    _metTemperatureKelvin: temp.kelvin,
    _tempNormalizationSource: temp.source,
    _airTempPct: airTempPercent,
    _airDensityPct: airDensityPercent,
  };
}

function regLabel(rc) {
  const identityLabel = getCorrectionDisplayName(rc);
  if (identityLabel) return identityLabel;
  const seq = rc?.data?.registration?.sequence ?? '?';
  const dtg = rc?.data?.registration?.dtg ?? '';
  const tgt = rc?.data?.source?.targetNumber ?? '';
  const charge = rc?.data?.firingConditions?.charge ?? '';
  return `#${seq} ${dtg} — TGT ${tgt} Chg ${charge}`;
}

function getMissionFiringPoint(mission, firingUnit, scenario = null, explicitFiringPointId = null) {
  const scenarioPoints = Array.isArray(scenario?.firingPoints) ? scenario.firingPoints : [];
  const setupCandidates = [
    ...(Array.isArray(mission?.firingPointSetups) ? mission.firingPointSetups : []),
    ...(Array.isArray(scenario?.missionFiringPointSetups)
      ? scenario.missionFiringPointSetups.filter(setup => String(setup?.missionId || '') === String(mission?.id || ''))
      : []),
  ];
  const firingPointId = firstPresent(
    explicitFiringPointId,
    mission?.computedData?.config?.firingPointId,
    mission?.fireOrder?.computationSnapshot?.controls?.firingPointId,
    mission?.fireOrder?.computationSetup?.firingPointId,
    mission?.fireOrder?.controls?.firingPointId,
    mission?.fireOrder?.firingPointId,
    setupCandidates.find(setup => setup?.computedData?.config?.firingPointId)?.computedData?.config?.firingPointId,
    setupCandidates.find(setup => setup?.firingPointId)?.firingPointId,
    firingUnit?.activeFiringPoint?.id,
    firingUnit?.activeFiringPointId
  );
  return scenarioPoints.find(point => String(point.id || '') === String(firingPointId || ''))
    || firingUnit?.activeFiringPoint
    || null;
}

function getMissionChtRg(mission, firingUnits = [], scenario = null, explicitFiringPointId = null) {
  const firingUnit = getMissionFiringUnit(mission, firingUnits);
  const firingPoint = getMissionFiringPoint(mission, firingUnit, scenario, explicitFiringPointId);
  const origin = firingPoint || firingUnit;
  const cff = mission?.cff || {};
  if (
    origin?.easting != null && origin?.northing != null
    && cff.targetEasting != null && cff.targetNorthing != null
  ) {
    const polar = pol(
      expandScenarioGridCoord(origin.easting),
      expandScenarioGridCoord(origin.northing),
      expandScenarioGridCoord(cff.targetEasting),
      expandScenarioGridCoord(cff.targetNorthing),
    );
    if (polar?.distanceMeters != null) return Math.round(polar.distanceMeters);
  }

  const savedRange = firstPresent(
    mission?.computedData?.chartData?.chartRange,
    mission?.computedData?.chartRange,
    mission?.computedData?.shd?.range,
    mission?.computedData?.range,
    mission?.computedData?.tableReadings?.range,
    mission?.fireOrder?.chartRange,
    mission?.fireOrder?.range
  );
  return savedRange != null && savedRange !== '' ? savedRange : null;
}

function getMissionCas(mission) {
  return firstPresent(
    mission?.computedData?.siteData?.cas,
    mission?.computedData?.siteData?.casRaw,
    mission?.computedData?.cas
  );
}

function cffOptionLabel(mission, firingUnits = [], scenario = null) {
  const label = missionDisplayName(mission);
  const chtRg = getMissionChtRg(mission, firingUnits, scenario);
  const desc = mission?.cff?.targetDescription;
  return `${label}${desc ? ` — ${desc}` : ''}${chtRg != null && chtRg !== '' ? ` | CHT RG ${chtRg} m` : ' | CHT RG —'}`;
}

function targetOptionLabel(mission) {
  const label = missionDisplayName(mission);
  const desc = mission?.cff?.targetDescription;
  return `${label}${desc ? ` — ${desc}` : ''}`;
}

function getMissionFiringUnit(mission, firingUnits = []) {
  const unitId = firstPresent(
    mission?.cff?.firingUnit?.id,
    mission?.cff?.firingUnitId,
    mission?.fireOrder?.firingUnitId,
    mission?.computedData?.firingUnitId
  );
  return firingUnits.find(unit => unit.id === unitId) || mission?.cff?.firingUnit || null;
}

function firstPresent(...values) {
  return values.find(value => value != null && value !== '');
}

function getRegistrationAdjQe(rc, meta = null) {
  const data = rc?.data || meta?.regCorr?.data || {};
  const inputAdjQe = Array.isArray(data.inputs)
    ? data.inputs.find(([label]) => String(label || '').toUpperCase().includes('ADJ QE'))?.[1]
    : null;
  return firstPresent(
    data.registration?.adjQe,
    data.snapshot?.registration?.adjQe,
    data.snapshot?.diagramData?.dhd?.qe,
    data.snapshot?.dhd?.qe,
    data.diagramData?.dhd?.qe,
    data.precisionReferenceRound?.newQe,
    inputAdjQe,
    data.dhd?.qe,
    meta?.regAdjQe,
    data.shd?.qe
  );
}

function tableAValue(row, ...keys) {
  for (const key of keys) {
    if (row?.[key] != null && row[key] !== '') return row[key];
  }
  return null;
}

function findMetLineNoFromTableA(tableAData = [], adjQe) {
  const qe = Number(adjQe);
  if (!Number.isFinite(qe)) return '';
  const row = (Array.isArray(tableAData) ? tableAData : []).find(item => {
    const min = Number(tableAValue(item, 'QE_min(mil)', 'QE_min', 'qe_min', 'qeMin'));
    const max = Number(tableAValue(item, 'QE_max(mil)', 'QE_max', 'qe_max', 'qeMax'));
    return Number.isFinite(min) && Number.isFinite(max) && qe >= min && qe <= max;
  });
  const lineNo = tableAValue(row, 'LineNo', 'lineNo', 'line_no', 'lineNumber');
  return lineNo == null || lineNo === '' ? '' : String(lineNo).padStart(2, '0');
}

function isTableA(table) {
  return table?.tableType === 'A' || /(?:^|\b)table\s*a\b|_tablea\b|tablea\b/i.test(String(table?.name || ''));
}

function isTableE(table) {
  return table?.tableType === 'E' || /(?:^|\b)table\s*e\b|_tablee\b|tablee\b/i.test(String(table?.name || ''));
}

function isTableI(table) {
  return table?.tableType === 'I' || /(?:^|\b)table\s*i\b|_tablei\b|tablei\b/i.test(String(table?.name || ''));
}

function isTableJ(table) {
  return table?.tableType === 'J' || /(?:^|\b)table\s*j\b|_tablej\b|tablej\b/i.test(String(table?.name || ''));
}

function tableIField(row, ...keys) {
  for (const key of keys) {
    if (row?.[key] != null && row[key] !== '') return Number(row[key]);
  }
  return null;
}

function normalizeTableIRow(row) {
  const latitude = tableIField(row, 'latitude_deg', 'Latitude_deg', 'latitude', 'lat');
  const range = tableIField(row, 'range', 'Range(m)', 'Range');
  const azimuth = tableIField(row, 'azimuth', 'Azimuth(mil)', 'Azimuth');
  const deflCorr = tableIField(row, 'defl_corr', 'DeflCorr(mil)', 'DeflCorr');
  if (![latitude, range, azimuth, deflCorr].every(Number.isFinite)) return null;
  return { latitude, range, azimuth: normalizeMils(azimuth), deflCorr };
}

function bracketValues(values, target) {
  const sorted = [...new Set(values.filter(Number.isFinite))].sort((a, b) => a - b);
  if (!sorted.length || !Number.isFinite(Number(target))) return null;
  const numeric = Number(target);
  if (numeric <= sorted[0]) return [sorted[0], sorted[0]];
  if (numeric >= sorted[sorted.length - 1]) return [sorted[sorted.length - 1], sorted[sorted.length - 1]];
  for (let i = 0; i < sorted.length - 1; i += 1) {
    if (sorted[i] <= numeric && numeric <= sorted[i + 1]) return [sorted[i], sorted[i + 1]];
  }
  return null;
}

function lerp(a, b, t) {
  return Number(a) + ((Number(b) - Number(a)) * t);
}

function interpolatePair(a, b, target) {
  if (a == null || b == null) return null;
  if (a.x === b.x) return a.y;
  return lerp(a.y, b.y, (Number(target) - a.x) / (b.x - a.x));
}

function lookupTableIDeflCorr(tableIData = [], { latitude, range, azimuth }) {
  const rows = (Array.isArray(tableIData) ? tableIData : []).map(normalizeTableIRow).filter(Boolean);
  const lat = asNumber(latitude);
  const rg = asNumber(range);
  const az = normalizeMils(azimuth);
  if (!rows.length || lat == null || rg == null || az == null) return null;

  const latBracket = bracketValues(rows.map(row => row.latitude), lat);
  if (!latBracket) return null;

  const valueAtLat = (latValue) => {
    const latRows = rows.filter(row => row.latitude === latValue);
    const rangeBracket = bracketValues(latRows.map(row => row.range), rg);
    if (!rangeBracket) return null;

    const valueAtRange = (rangeValue) => {
      const rangeRows = latRows.filter(row => row.range === rangeValue);
      const azBracket = bracketValues(rangeRows.map(row => row.azimuth), az);
      if (!azBracket) return null;
      const lo = rangeRows.find(row => row.azimuth === azBracket[0]);
      const hi = rangeRows.find(row => row.azimuth === azBracket[1]);
      return interpolatePair(
        lo ? { x: lo.azimuth, y: lo.deflCorr } : null,
        hi ? { x: hi.azimuth, y: hi.deflCorr } : null,
        az
      );
    };

    const loValue = valueAtRange(rangeBracket[0]);
    const hiValue = valueAtRange(rangeBracket[1]);
    return interpolatePair(
      loValue == null ? null : { x: rangeBracket[0], y: loValue },
      hiValue == null ? null : { x: rangeBracket[1], y: hiValue },
      rg
    );
  };

  const loLatValue = valueAtLat(latBracket[0]);
  const hiLatValue = valueAtLat(latBracket[1]);
  const interpolated = interpolatePair(
    loLatValue == null ? null : { x: latBracket[0], y: loLatValue },
    hiLatValue == null ? null : { x: latBracket[1], y: hiLatValue },
    lat
  );
  return interpolated == null ? null : roundHalfToEvenStep(interpolated, 0.1);
}

function getRegistrationFiringUnitId(rc, meta = null) {
  const data = rc?.data || meta?.regCorr?.data || {};
  return firstPresent(
    rc?.firingUnitId,
    meta?.firingUnitId,
    meta?.regCorr?.firingUnitId,
    data.firingConditions?.firingUnitId
  );
}

function getBatteryAlt(meta = null) {
  return firstPresent(meta?.altBtry, meta?.gunAlt);
}

function getRegistrationCas(rc, meta = null, sourceMission = null) {
  const data = rc?.data || meta?.regCorr?.data || {};
  return firstPresent(
    meta?.cas,
    data.siteData?.cas,
    data.source?.cas,
    data.snapshot?.siteData?.cas,
    data.snapshot?.source?.cas,
    data.snapshot?.diagramData?.siteData?.cas,
    sourceMission?.computedData?.siteData?.cas
  );
}

function getRegistrationAol(rc, meta = null, sourceMission = null) {
  const data = rc?.data || meta?.regCorr?.data || {};
  return firstPresent(
    meta?.aol,
    data.source?.aol,
    data.source?.directionGunToTarget,
    data.chartData?.gridAzimuth,
    sourceMission?.computedData?.chartData?.gridAzimuth
  );
}

function regCorrectionInline(rc, meta = null) {
  if (!rc && !meta?.regCorr && meta?.regAdjQe == null && getBatteryAlt(meta) == null) return 'ยังไม่ได้เลือกตัวแก้';
  const data = rc?.data || meta?.regCorr?.data || {};
  const fc = data.firingConditions || {};
  const shd = data.shd || {};
  const reg = data.registration || {};
  const src = data.source || {};
  const adjQe = getRegistrationAdjQe(rc, meta);
  const altBtry = getBatteryAlt(meta);
  const cas = getRegistrationCas(rc, meta);
  const aol = getRegistrationAol(rc, meta);
  const batteryMvv = firstPresent(meta?.batteryMvv, fc.batteryMvv);
  return [
    reg.sequence != null ? `REG #${reg.sequence}` : null,
    reg.dtg ? formatDtgStamp(reg.dtg) : null,
    src.targetNumber ? `TGT ${src.targetNumber}` : null,
    aol != null && aol !== '' ? `AOL ${aol}` : null,
    fc.weaponType ? `WPN ${fc.weaponType}` : null,
    fc.charge ? `CHG ${fc.charge}` : null,
    fc.fuze ? `FUZE ${formatFuzeLabel(fc.fuze)}` : null,
    shd.range ? `CHT RG ${shd.range}` : null,
    shd.df ? `CHT DF ${shd.df}` : null,
    altBtry != null && altBtry !== '' ? `ALT BTRY ${altBtry}` : null,
    adjQe != null && adjQe !== '' ? `ADJ QE ${adjQe}` : null,
    cas != null && cas !== '' ? `CAS ${cas}` : null,
    batteryMvv != null && batteryMvv !== '' ? `MVV ${batteryMvv}` : null,
  ].filter(Boolean).join('  |  ') || 'ไม่มีรายละเอียดตัวแก้';
}

function msgLabel(msg) {
  return formatMetMessageTime(msg) || `ID ${msg?.id?.slice(0, 8)}`;
}
function metMessageComment(msg) {
  return String(msg?.metData?.comment ?? msg?.comment ?? '').trim();
}
function formatMetMessageTime(msg) {
  if (!msg?.validAt) return '';
  return formatDtgStamp(msg.validAt);
}
function packedLineGroups(zone = {}) {
  const lineNumber = String(zone.lineNumber ?? '').replace(/\D/g, '').padStart(2, '0').slice(-2);
  const windDir = String(zone.windDir ?? '').replace(/\D/g, '').padStart(2, '0').slice(-2);
  const windSpeed = String(zone.windSpeed ?? '').replace(/\D/g, '').padStart(2, '0').slice(-2);
  const airTemp = String(zone.temperature ?? '').replace(/\D/g, '').padStart(3, '0').slice(-3);
  const airDensity = String(zone.pressure ?? '').replace(/\D/g, '').padStart(3, '0').slice(-3);
  return [`${lineNumber}${windDir}${windSpeed}`, `${airTemp}${airDensity}`];
}

function BatteryMvvSummary({ unit }) {
  if (!unit) return null;
  const mvvs = Array.isArray(unit.gunMvvs) ? unit.gunMvvs : [];
  const valid = mvvs
    .map(item => (item && typeof item === 'object' ? item.mvv : item))
    .filter(value => value !== '' && value != null && Number.isFinite(Number(value)))
    .map(Number);
  const avg = valid.length > 0 ? valid.reduce((s, v) => s + Number(v), 0) / valid.length : null;
  return (
    <div className="mt-1 p-1 border border-fdc-grid/40 text-xs">
      <div className="text-fdc-muted font-bold mb-0.5" style={{ fontSize: 'var(--font-size-micro)' }}>MVV ของปืนแต่ละกระบอก</div>
      <div className="flex flex-wrap gap-1">
        {valid.length === 0 ? (
          <span className="text-fdc-muted">ไม่มีข้อมูล MVV</span>
        ) : valid.map((v, i) => (
          <span key={i} className="text-fdc-lime font-numeric font-bold text-xs">
            ปืน {i + 1}: {v.toFixed(2)} m/s
          </span>
        ))}
      </div>
      {avg != null && (
        <div className="mt-0.5 text-fdc-amber font-bold font-numeric" style={{ fontSize: 'var(--font-size-detail)' }}>
          MVV เฉลี่ย = {avg.toFixed(2)} m/s
        </div>
      )}
    </div>
  );
}

function MetMessageSelect({ messages = [], value, onChange, placeholder = 'เลือกข่าว', className = '', buttonClassName = '' }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const selected = messages.find((msg) => String(msg.id) === String(value)) || null;
  const selectedComment = selected ? metMessageComment(selected) : '';

  useEffect(() => {
    if (!open) return undefined;
    const handlePointerDown = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [open]);

  const choose = (nextValue) => {
    onChange?.(nextValue);
    setOpen(false);
  };

  return (
    <div ref={rootRef} className={`relative min-w-0 ${className}`}>
      <button
        type="button"
        className={`flex min-h-[26px] w-full min-w-0 items-center justify-between gap-2 border border-fdc-grid/60 bg-fdc-dark/80 px-1.5 py-0.5 text-left outline-none transition-colors hover:border-fdc-olive focus:border-fdc-olive ${buttonClassName}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') setOpen(false);
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            setOpen(true);
          }
        }}
      >
        <span className="min-w-0 flex-1 truncate">
          {selected ? (
            <>
              <span className="font-numeric font-bold text-fdc-amber">{msgLabel(selected)}</span>
              {selectedComment && (
                <span className="ml-2 font-numeric text-fdc-muted/80">{selectedComment}</span>
              )}
            </>
          ) : (
            <span className="text-fdc-muted">{placeholder}</span>
          )}
        </span>
        <span className="shrink-0 text-fdc-muted" aria-hidden="true">v</span>
      </button>
      {open && (
        <div
          role="listbox"
          className="absolute left-0 right-0 top-[calc(100%+2px)] z-50 max-h-64 overflow-y-auto border border-fdc-olive/70 bg-fdc-dark shadow-[0_10px_28px_rgba(0,0,0,0.45)]"
        >
          <button
            type="button"
            role="option"
            aria-selected={!selected}
            className="flex min-h-[30px] w-full items-center px-2 text-left text-fdc-muted transition-colors hover:bg-fdc-panel/70"
            style={{ fontSize: 'var(--font-size-label)' }}
            onClick={() => choose('')}
          >
            {placeholder}
          </button>
          {messages.map((msg) => {
            const active = String(msg.id) === String(value);
            const comment = metMessageComment(msg);
            return (
              <button
                key={msg.id}
                type="button"
                role="option"
                aria-selected={active}
                className={`grid min-h-[36px] w-full grid-cols-[112px_minmax(0,1fr)] items-center gap-2 px-2 py-1 text-left transition-colors ${
                  active ? 'bg-fdc-olive/25' : 'hover:bg-fdc-panel/70'
                }`}
                onClick={() => choose(msg.id)}
              >
                <span className="truncate font-numeric font-black text-fdc-amber" style={{ fontSize: 'var(--font-size-detail)' }}>
                  {msgLabel(msg)}
                </span>
                <span className="truncate font-numeric text-fdc-muted/80" style={{ fontSize: 'var(--font-size-label)' }}>
                  {comment}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function MetCorrectionPanel({ onSaveRecord, onDeleteRecord, onRecordSaved = null, activeRecord, resetSignal, records = [], initialMode = null, hubLauncherMode = false }) {
  const { scenario, socket, missions } = useScenario();

  const [mode, setMode] = useState(null); // null | 'concurrent' | 'metVE' | 'subsequent'
  const [metMessages, setMetMessages] = useState([]);
  const [loadingMet, setLoadingMet] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingMsg, setEditingMsg] = useState(null);
  const [viewingMsg, setViewingMsg] = useState(null);
  const [showMetMessageComposer, setShowMetMessageComposer] = useState(false);

  // Concurrent Met
  const [selectedRegCorr, setSelectedRegCorr] = useState(null);
  const [concMetMsgId, setConcMetMsgId] = useState('');
  const [concPropellantTempF, setConcPropellantTempF] = useState('70');

  // Met+VE
  const [selectedBatteryId, setSelectedBatteryId] = useState('');
  const [metVeCharge, setMetVeCharge] = useState('CHG 4');
  const [metVePropellantTempF, setMetVePropellantTempF] = useState('70');
  const [veMetMsgId, setVeMetMsgId] = useState('');
  const [selectedConcurrentRecordId, setSelectedConcurrentRecordId] = useState('');
  const [selectedGaugeMissionId, setSelectedGaugeMissionId] = useState('');
  const [selectedGaugeFiringPointId, setSelectedGaugeFiringPointId] = useState('');
  const [gaugePointRange, setGaugePointRange] = useState('');
  const [liveGaugeSiteData, setLiveGaugeSiteData] = useState(null);

  // Compute — LIVE state, never touched by activeRecord
  const [computeResult, setComputeResult] = useState(null);
  const [computing, setComputing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [computeMeta, setComputeMeta] = useState(null);
  const [liveConcurrentValues, setLiveConcurrentValues] = useState(null);
  const [liveTotalCorrections, setLiveTotalCorrections] = useState(null);
  const [pendingAutoSaveMode, setPendingAutoSaveMode] = useState(null);
  const liveConcurrentValuesRef = useRef(null);
  const liveTotalCorrectionsRef = useRef(null);

  // Reactivity — tracks when live inputs diverge from a saved activeRecord
  const [diverged, setDiverged] = useState(false);
  function resetLiveComputeState() {
    setComputeResult(null);
    setComputeMeta(null);
    setLiveConcurrentValues(null);
    setLiveTotalCorrections(null);
    liveConcurrentValuesRef.current = null;
    liveTotalCorrectionsRef.current = null;
    setDiverged(false);
  }

  function selectMode(nextMode) {
    setShowMetMessageComposer(false);
    setMode(nextMode);
    resetLiveComputeState();
  }

  useEffect(() => {
    if (activeRecord || !initialMode) return;
    setMode(initialMode);
  }, [activeRecord, initialMode]);

  // When sidebar "MET CORRECTION" button fires → reset to blank mode picker
  useEffect(() => {
    if (!resetSignal) return;
    setMode(initialMode || null);
    setShowMetMessageComposer(false);
    setComputeResult(null);
    setComputeMeta(null);
    setLiveConcurrentValues(null);
    setLiveTotalCorrections(null);
    liveConcurrentValuesRef.current = null;
    liveTotalCorrectionsRef.current = null;
    setConcPropellantTempF('70');
    setMetVeCharge('CHG 4');
    setMetVePropellantTempF('70');
    setSelectedConcurrentRecordId('');
    setSelectedGaugeMissionId('');
    setSelectedGaugeFiringPointId('');
    setGaugePointRange('');
    setDiverged(false);
  }, [initialMode, resetSignal]); // eslint-disable-line react-hooks/exhaustive-deps

  // When activeRecord is set: auto-init live state + diverge so auto-compute fires immediately.
  // When cleared: reset diverged so new-mode flow works cleanly.
  useEffect(() => {
    if (activeRecord) {
      initLiveStateFromRecord();
      setComputeResult(null); // clear so displayResult falls back to saved data until fresh compute arrives
      setComputeMeta(null);
      setLiveConcurrentValues(activeRecord.concurrentMetValues || null);
      setLiveTotalCorrections(activeRecord.totalCorrections || activeRecord.metVeTotals || activeRecord.computeMeta?.totalCorrections || activeRecord.computeMeta?.metVeTotals || null);
      liveConcurrentValuesRef.current = activeRecord.concurrentMetValues || activeRecord.computeMeta?.concurrentMetValues || null;
      liveTotalCorrectionsRef.current = activeRecord.totalCorrections || activeRecord.metVeTotals || activeRecord.computeMeta?.totalCorrections || activeRecord.computeMeta?.metVeTotals || null;
      setDiverged(true);
    } else {
      setLiveConcurrentValues(null);
      setLiveTotalCorrections(null);
      setPendingAutoSaveMode(null);
      liveConcurrentValuesRef.current = null;
      liveTotalCorrectionsRef.current = null;
      setDiverged(false);
    }
  }, [activeRecord?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Record view: show saved record data until fresh computeResult arrives
  const displayResult = computeResult ?? activeRecord?.computeResult ?? null;
  const displayMeta   = computeMeta   ?? activeRecord?.computeMeta   ?? null;
  const handleConcurrentValuesChange = useCallback((values) => {
    liveConcurrentValuesRef.current = values;
    setLiveConcurrentValues(values);
  }, []);
  const handleTotalCorrectionsChange = useCallback((values) => {
    liveTotalCorrectionsRef.current = values;
    setLiveTotalCorrections(values);
  }, []);

  useEffect(() => {
    if (!pendingAutoSaveMode || !computeResult || !computeMeta || activeRecord) return;
    if (pendingAutoSaveMode === 'concurrent' && !liveConcurrentValuesRef.current) return;
    if ((pendingAutoSaveMode === 'metVE' || pendingAutoSaveMode === 'subsequent') && !liveTotalCorrectionsRef.current) return;

    setPendingAutoSaveMode(null);
    const record = buildMetRecord(computeResult, computeMeta);
    if (!record) return;
    let cancelled = false;
    async function saveAndOpenDetail() {
      setSaving(true);
      try {
        const savedRecord = await onSaveRecord?.(record);
        if (!savedRecord) throw new Error('บันทึก Met Record ไม่สำเร็จ');
        if (!cancelled) {
          onRecordSaved?.(savedRecord);
          toast.success('บันทึก MET Record แล้ว');
        }
      } catch (error) {
        if (!cancelled) toast.error(error?.response?.data?.error || 'บันทึก Met Record ไม่สำเร็จ');
      } finally {
        if (!cancelled) setSaving(false);
      }
    }
    saveAndOpenDetail();
    return () => {
      cancelled = true;
      setSaving(false);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingAutoSaveMode, computeResult, computeMeta, liveConcurrentValues, liveTotalCorrections, activeRecord]);

  useEffect(() => {
    if (!pendingAutoSaveMode || !computeResult || !computeMeta || activeRecord) return;
    const isWaitingForWorksheetReport =
      pendingAutoSaveMode === 'concurrent'
        ? !liveConcurrentValuesRef.current
        : (pendingAutoSaveMode === 'metVE' || pendingAutoSaveMode === 'subsequent') && !liveTotalCorrectionsRef.current;
    if (!isWaitingForWorksheetReport) return;

    const timer = setTimeout(() => {
      const stillWaiting =
        pendingAutoSaveMode === 'concurrent'
          ? !liveConcurrentValuesRef.current
          : (pendingAutoSaveMode === 'metVE' || pendingAutoSaveMode === 'subsequent') && !liveTotalCorrectionsRef.current;
      if (!stillWaiting) return;
      setPendingAutoSaveMode(null);
      setSaving(false);
      toast.error('รอค่า DA4200 สำหรับบันทึกไม่สำเร็จ กด Compute อีกครั้ง');
    }, 2500);

    return () => clearTimeout(timer);
  }, [pendingAutoSaveMode, computeResult, computeMeta, liveConcurrentValues, liveTotalCorrections, activeRecord]);

  const fetchMet = useCallback(async () => {
    if (!scenario?.id) return;
    setLoadingMet(true);
    try {
      const { data } = await api.get(`/scenarios/${scenario.id}/met`);
      setMetMessages(data);
    } catch {
      // silent
    } finally {
      setLoadingMet(false);
    }
  }, [scenario?.id]);

  useEffect(() => { fetchMet(); }, [fetchMet]);

  useEffect(() => {
    if (!socket) return;
    const handler = () => fetchMet();
    socket.on('met:updated', handler);
    return () => socket.off('met:updated', handler);
  }, [socket, fetchMet]);

  const regCorrections = scenario?.registrationCorrections || [];
  const firingUnits = scenario?.firingUnits || [];

  const concMetMsg = metMessages.find(m => m.id === concMetMsgId) || null;
  const veMetMsg = metMessages.find(m => m.id === veMetMsgId) || null;
  const selectedBattery = firingUnits.find(u => u.id === selectedBatteryId) || null;
  const concurrentRecords = sortMetRecordsByCreated(records.filter(record => record.mode === 'concurrent'));
  const concurrentRecordSequenceMap = buildMetRecordSequenceMap(concurrentRecords);
  const selectedConcurrentRecord = concurrentRecords.find(record => record.id === selectedConcurrentRecordId) || null;
  const cffMissions = (missions || []).filter(mission => mission?.cff);
  const selectedGaugeMission = cffMissions.find(mission => mission.id === selectedGaugeMissionId) || null;
  const selectedGaugeFiringUnit = getMissionFiringUnit(selectedGaugeMission, firingUnits);
  const rangeFiringUnit = mode === 'metVE' ? selectedBattery : selectedGaugeFiringUnit;
  const gaugeFiringPointOptions = (scenario?.firingPoints || []).filter(point => (
    mode === 'metVE' && !selectedBattery?.id
      ? false
      : rangeFiringUnit?.id
        ? String(point.firingUnitId || '') === String(rangeFiringUnit.id || '')
        : true
  ));
  const selectedGaugeFiringPoint = gaugeFiringPointOptions.find(point => String(point.id || '') === String(selectedGaugeFiringPointId || '')) || null;
  const explicitGaugeFiringPointId = (mode === 'subsequent' || mode === 'metVE') ? selectedGaugeFiringPointId : null;
  const selectedGaugeChtRg = mode === 'metVE' && !selectedGaugeFiringPointId
    ? null
    : getMissionChtRg(selectedGaugeMission, firingUnits, scenario, explicitGaugeFiringPointId);
  const effectiveGaugeChtRg = firstPresent(selectedGaugeChtRg, gaugePointRange);
  const selectedGaugeTargetAlt = firstPresent(
    selectedGaugeMission?.cff?.targetAltitude,
    selectedGaugeMission?.computedData?.targetAltitude,
    selectedGaugeMission?.computedData?.input?.targetAltitude
  );
  const selectedGaugeCarriedCas = getMissionCas(selectedGaugeMission);

  useEffect(() => {
    if (mode !== 'metVE') {
      setLiveGaugeSiteData(null);
      return undefined;
    }

    const chartRange = Number(effectiveGaugeChtRg);
    const targetAlt = Number(selectedGaugeTargetAlt);
    const gunAlt = Number(firstPresent(selectedBattery?.altitude, scenario?.gunAltitude, 0));
    if (
      !selectedBattery
      || !selectedGaugeFiringPoint
      || !selectedGaugeMission
      || !Number.isFinite(chartRange)
      || chartRange === 0
      || !Number.isFinite(targetAlt)
      || !Number.isFinite(gunAlt)
    ) {
      setLiveGaugeSiteData(null);
      return undefined;
    }

    let ignore = false;
    const timer = setTimeout(async () => {
      try {
        const computed = selectedGaugeMission?.computedData || {};
        const weaponType = firstPresent(computed.weaponType, computed.config?.weaponType);
        const charge = firstPresent(metVeCharge, computed.charge, computed.config?.charge);
        const curve = firstPresent(computed.curve, computed.config?.curve, 0);
        const { data: tables } = await api.get('/firing-tables', {
          params: { weaponType: weaponType || undefined, charge: charge || undefined },
        });
        const gMeta = (tables || []).find(item => item.tableType === 'G') || null;
        const { data: tableG } = gMeta?.id
          ? await api.get(`/firing-tables/${gMeta.id}`)
          : { data: null };
        if (ignore) return;
        const nextSiteData = computeLiveSiteDataFromTableG({
          tableGData: tableG?.data,
          chartRange,
          targetAltitude: targetAlt,
          gunAltitude: gunAlt,
          curve,
        });
        setLiveGaugeSiteData({
          ...nextSiteData,
          source: nextSiteData?.cas != null ? 'computed' : nextSiteData?.missing || 'missing Table G/input',
        });
      } catch {
        if (!ignore) setLiveGaugeSiteData({ cas: null, source: 'missing Table G/input' });
      }
    }, 150);

    return () => {
      ignore = true;
      clearTimeout(timer);
    };
  }, [
    mode,
    selectedBattery?.id,
    selectedBattery?.altitude,
    selectedGaugeFiringPoint?.id,
    selectedGaugeMission?.id,
    selectedGaugeMission?.computedData,
    selectedGaugeTargetAlt,
    effectiveGaugeChtRg,
    metVeCharge,
    scenario?.gunAltitude,
  ]);

  const previewGaugeCas = firstPresent(
    selectedGaugeCarriedCas,
    computeMeta?.gaugePointCas,
    computeMeta?.siteData?.cas,
    liveGaugeSiteData?.cas
  );

  useEffect(() => {
    if (mode !== 'subsequent' && mode !== 'metVE') return;
    const hasValidPoint = selectedGaugeFiringPointId && gaugeFiringPointOptions.some(point => String(point.id) === String(selectedGaugeFiringPointId));
    if (hasValidPoint) return;
    if (mode === 'subsequent' && selectedGaugeMission) {
      const defaultPoint = getMissionFiringPoint(selectedGaugeMission, selectedGaugeFiringUnit, scenario);
      setSelectedGaugeFiringPointId(defaultPoint?.id || '');
      return;
    }
    setSelectedGaugeFiringPointId('');
  }, [
    mode,
    selectedGaugeMission?.id,
    selectedGaugeFiringUnit?.id,
    selectedBattery?.id,
    selectedGaugeFiringPointId,
    scenario,
    gaugeFiringPointOptions,
  ]);

  useEffect(() => {
    if (mode !== 'subsequent' && mode !== 'metVE') return;
    setGaugePointRange(selectedGaugeChtRg == null || selectedGaugeChtRg === '' ? '' : String(selectedGaugeChtRg));
  }, [mode, selectedGaugeChtRg]);

  const canCompute = mode === 'concurrent'
    ? Boolean(selectedRegCorr && concMetMsgId)
    : mode === 'subsequent'
      ? Boolean(selectedConcurrentRecordId && veMetMsgId && selectedGaugeMissionId && selectedGaugeFiringPointId && effectiveGaugeChtRg != null && effectiveGaugeChtRg !== '')
      : Boolean(selectedBatteryId && selectedGaugeFiringPointId && veMetMsgId && selectedGaugeMissionId && effectiveGaugeChtRg != null && effectiveGaugeChtRg !== '');
  const canShowComputedOutput = mode !== 'subsequent' || Boolean(selectedConcurrentRecord && selectedGaugeMission && selectedGaugeFiringPoint);

  const activeMode = activeRecord?.mode ?? mode;
  const selectedMetMsgId = mode === 'concurrent' ? concMetMsgId : veMetMsgId;
  const showCorrectionSelector = activeMode === 'concurrent';
  const activeRecordRegCorrId = activeRecord?.computeMeta?.regCorrectionId || activeRecord?.computeMeta?.regCorr?.id || '';
  const activeRecordMetData = activeRecord?.computeMeta?.metData || null;
  const activeRecordMetMsgId = activeRecord?.computeMeta?.metMessageId
    || metMessages.find(m => {
      const data = m.metData || {};
      if (!activeRecordMetData) return false;
      if (activeRecordMetData.dtg && data.dtg === activeRecordMetData.dtg) return true;
      return data.date === activeRecordMetData.date && data.time === activeRecordMetData.time;
    })?.id
    || '';
  const toolbarRegCorr = activeRecord
    ? regCorrections.find(r => r.id === activeRecordRegCorrId) || activeRecord.computeMeta?.regCorr || null
    : mode === 'concurrent' ? selectedRegCorr : null;
  const toolbarSourceMissionId = toolbarRegCorr?.sourceMissionId || toolbarRegCorr?.data?.source?.missionId || displayMeta?.regCorr?.sourceMissionId || displayMeta?.regCorr?.data?.source?.missionId || null;
  const toolbarSourceMission = (missions || []).find(mission => mission.id === toolbarSourceMissionId) || null;
  const toolbarMetMsgId = selectedMetMsgId || viewingMsg?.id || activeRecordMetMsgId;
  const toolbarFiringUnitId = getRegistrationFiringUnitId(toolbarRegCorr, displayMeta);
  const toolbarFiringUnit = firingUnits.find(unit => unit.id === toolbarFiringUnitId) || null;
  const toolbarAltBtry = firstPresent(
    toolbarFiringUnit?.altitude,
    displayMeta?.altBtry,
    mode === 'metVE' ? selectedBattery?.altitude : null,
    scenario?.gunAltitude,
    0
  );
  const toolbarInlineMeta = (displayMeta || mode !== null)
    ? {
      ...(displayMeta || {}),
      gunAlt: toolbarAltBtry,
      altBtry: toolbarAltBtry,
      aol: getRegistrationAol(toolbarRegCorr, displayMeta, toolbarSourceMission),
    }
    : null;
  const sourceConcurrentRecordId = displayMeta?.sourceConcurrentRecord?.id || activeRecord?.computeMeta?.sourceConcurrentRecord?.id || '';
  const sourceConcurrentRecord = sourceConcurrentRecordId
    ? records.find(record => record.id === sourceConcurrentRecordId)
    : null;
  const sourceConcurrentValues = sourceConcurrentRecord?.concurrentMetValues
    || sourceConcurrentRecord?.computeMeta?.concurrentMetValues
    || null;
  const concurrentDataSummary = activeRecord?.mode === 'subsequent'
    ? {
      posDfCorr: displayMeta?.posConstantsDisplay?.posDfCorr
        || sourceConcurrentValues?.posDfCorr?.display
        || activeRecord?.computeMeta?.posConstantsDisplay?.posDfCorr
        || '—',
      posVe: displayMeta?.posConstantsDisplay?.posVe
        || sourceConcurrentValues?.posVe?.display
        || activeRecord?.computeMeta?.posConstantsDisplay?.posVe
        || '—',
      posFuzeCorr: displayMeta?.posConstantsDisplay?.posFuzeCorr
        || sourceConcurrentValues?.posFuzeCorr?.display
        || activeRecord?.computeMeta?.posConstantsDisplay?.posFuzeCorr
        || '—',
    }
    : null;

  function initLiveStateFromRecord() {
    const recMode = activeRecord?.mode;
    if (!recMode) return;
    setMode(recMode);
    const recMeta = activeRecord?.computeMeta || {};
    const recRegCorrId = recMeta.regCorrectionId || recMeta.regCorr?.id || '';
    const recRegCorr = regCorrections.find(r => r.id === recRegCorrId) || recMeta.regCorr || null;
    const recMetMsgId = recMeta.metMessageId || '';
    if (recMode === 'concurrent') {
      setSelectedRegCorr(recRegCorr);
      setConcMetMsgId(recMetMsgId);
      setConcPropellantTempF(String(firstPresent(recMeta.metData?.propellantTempF, '70')));
    } else if (recMode === 'metVE') {
      setSelectedBatteryId(recMeta.firingUnitId || '');
      setVeMetMsgId(recMetMsgId);
      setSelectedGaugeMissionId(recMeta.gaugePointMissionId || '');
      setSelectedGaugeFiringPointId(recMeta.gaugePointFiringPointId || '');
      setGaugePointRange(recMeta.gaugePointRange == null ? '' : String(recMeta.gaugePointRange));
      setMetVeCharge(recMeta.metVeCharge || recMeta.firingConditions?.charge || 'CHG 4');
      setMetVePropellantTempF(String(firstPresent(recMeta.metData?.propellantTempF, '70')));
    } else if (recMode === 'subsequent') {
      setSelectedConcurrentRecordId(recMeta.sourceConcurrentRecord?.id || '');
      setVeMetMsgId(recMetMsgId);
      setSelectedGaugeMissionId(recMeta.gaugePointMissionId || '');
      setSelectedGaugeFiringPointId(recMeta.gaugePointFiringPointId || '');
      setGaugePointRange(recMeta.gaugePointRange == null ? '' : String(recMeta.gaugePointRange));
    }
  }

  function setToolbarMetMsgId(value) {
    const effectiveMode = activeMode;
    if (activeRecord && effectiveMode && !diverged) {
      initLiveStateFromRecord();
      setDiverged(true);
    }
    if (effectiveMode === 'concurrent') setConcMetMsgId(value);
    if (effectiveMode === 'metVE' || effectiveMode === 'subsequent') setVeMetMsgId(value);
    setViewingMsg(metMessages.find(m => m.id === value) || null);
  }

  function setToolbarRegCorrId(value) {
    const next = regCorrections.find(r => r.id === value) || null;
    const effectiveMode = activeMode;
    if (activeRecord && effectiveMode && !diverged) {
      initLiveStateFromRecord();
      setDiverged(true);
    }
    if (effectiveMode === 'concurrent') setSelectedRegCorr(next);
  }

  function getAvgMvv(unit) {
    const mvvs = Array.isArray(unit?.gunMvvs) ? unit.gunMvvs : [];
    const valid = mvvs
      .map(item => (item && typeof item === 'object' ? item.mvv : item))
      .filter(value => value !== '' && value != null && Number.isFinite(Number(value)))
      .map(Number);
    if (valid.length === 0) return null;
    return valid.reduce((s, v) => s + v, 0) / valid.length;
  }

  function buildMetRecord(nextResult = computeResult, nextMeta = computeMeta) {
    if (!nextResult || !nextMeta) return null;
    const concurrentMetValues = nextMeta.mode === 'concurrent'
      ? (liveConcurrentValuesRef.current || liveConcurrentValues || activeRecord?.concurrentMetValues || activeRecord?.computeMeta?.concurrentMetValues || null)
      : null;
    const totalCorrections = nextMeta.mode === 'metVE' || nextMeta.mode === 'subsequent'
      ? (liveTotalCorrectionsRef.current || liveTotalCorrections || activeRecord?.totalCorrections || activeRecord?.metVeTotals || activeRecord?.computeMeta?.totalCorrections || activeRecord?.computeMeta?.metVeTotals || null)
      : null;
    return buildMetCorrectionRecord({
      result: nextResult,
      meta: nextMeta,
      metMessages,
      firingUnits,
      selectedBattery,
      selectedGaugeMission,
      concurrentMetValues,
      totalCorrections,
      activeRecord,
    });
  }

  async function handleCompute(options = {}) {
    const { silent = false } = options;
    if (mode === 'concurrent') {
      if (!selectedRegCorr) { if (!silent) toast.error('เลือก Precision Registration ก่อน'); return; }
      if (!concMetMsg) { if (!silent) toast.error('เลือก Met Message ก่อน'); return; }
    } else if (mode === 'metVE') {
      if (!selectedBattery) { if (!silent) toast.error('เลือกร้อยปืนก่อน'); return; }
      if (!selectedGaugeFiringPoint) { if (!silent) toast.error('เลือก FP ก่อน'); return; }
      if (!selectedGaugeMission) { if (!silent) toast.error('เลือก TGT LIST ก่อน'); return; }
      if (!veMetMsg) { if (!silent) toast.error('เลือก Met Message ก่อน'); return; }
      if (effectiveGaugeChtRg == null || effectiveGaugeChtRg === '') { if (!silent) toast.error('คำนวณระยะ FP -> TGT ไม่ได้'); return; }
    } else if (mode === 'subsequent') {
      if (!selectedConcurrentRecord) { if (!silent) toast.error('เลือก Concurrent Met ก่อน'); return; }
      if (!veMetMsg) { if (!silent) toast.error('เลือก Met Message ก่อน'); return; }
      if (!selectedGaugeMission) { if (!silent) toast.error('เลือก CFF สำหรับ Gauge Point Range ก่อน'); return; }
      if (!selectedGaugeFiringPoint) { if (!silent) toast.error('เลือก FP สำหรับ Gauge Point ก่อน'); return; }
      if (effectiveGaugeChtRg == null || effectiveGaugeChtRg === '') { if (!silent) toast.error('CFF ที่เลือกยังไม่มี CHT RG'); return; }
    }

    if (mode === 'concurrent') {
      liveConcurrentValuesRef.current = null;
      setLiveConcurrentValues(null);
    }
    if (mode === 'metVE' || mode === 'subsequent') {
      liveTotalCorrectionsRef.current = null;
      setLiveTotalCorrections(null);
    }
    setComputing(true);
    try {
      const { result, meta } = await computeMetCorrection({
        mode,
        scenario,
        missions,
        firingUnits,
        regCorr: mode === 'concurrent' ? selectedRegCorr : null,
        metMsg: mode === 'concurrent' ? concMetMsg : veMetMsg,
        selectedBattery,
        selectedGaugeMission,
        selectedGaugeFiringPointId: (mode === 'subsequent' || mode === 'metVE') ? selectedGaugeFiringPointId : null,
        selectedConcurrentRecord,
        effectiveGaugeChtRg,
        metVeCharge,
        propellantTempF: mode === 'concurrent' ? concPropellantTempF : metVePropellantTempF,
        previousComputeMeta: computeMeta,
      });
      setComputeResult(result);
      setComputeMeta(meta);
      if (!silent && !activeRecord) {
        setPendingAutoSaveMode(meta.mode);
      }
      if (!silent) toast.success('คำนวณ Met Correction แล้ว');
    } catch (err) {
      if (!silent) toast.error(err.response?.data?.error || err.message || 'คำนวณไม่ได้');
    } finally {
      setComputing(false);
    }
    return;

    const regCorr = mode === 'concurrent'
      ? selectedRegCorr
      : mode === 'subsequent'
        ? selectedConcurrentRecord?.computeMeta?.regCorr
        : null;
    const metMsg = mode === 'concurrent' ? concMetMsg : veMetMsg;
    const gaugeMissionComputed = selectedGaugeMission?.computedData || {};
    const gaugeFiringConditions = {
      weaponType: firstPresent(gaugeMissionComputed.weaponType, gaugeMissionComputed.config?.weaponType),
      charge: firstPresent(mode === 'metVE' ? metVeCharge : null, gaugeMissionComputed.charge, gaugeMissionComputed.config?.charge),
      curve: firstPresent(gaugeMissionComputed.curve, gaugeMissionComputed.config?.curve),
    };
    const fc = mode === 'metVE' ? gaugeFiringConditions : (regCorr?.data?.firingConditions || {});
    const shd = mode === 'metVE'
      ? { range: effectiveGaugeChtRg, df: firstPresent(gaugeMissionComputed.chartData?.chartDeflection, gaugeMissionComputed.chartData?.deflection, gaugeMissionComputed.shd?.df) }
      : (regCorr?.data?.shd || {});
    const regAdjQe = getRegistrationAdjQe(regCorr);

    let firingTableId = null;
    let selectedMetLineNo = DEFAULT_MET_LINE;
    let tableIData = null;
    let tableEData = null;
    let tableFData = null;
    let tableJData = null;
    try {
      const { data: tables } = await api.get('/firing-tables', {
        params: { weaponType: fc.weaponType || undefined, charge: fc.charge || undefined },
      });
      const fMeta = (tables || []).find(item => item.tableType === 'F') || tables?.[0] || null;
      const aMeta = (tables || []).find(isTableA) || null;
      const eMeta = (tables || []).find(isTableE) || null;
      const iMeta = (tables || []).find(isTableI) || null;
      const jMeta = (tables || []).find(isTableJ) || null;
      firingTableId = fMeta?.id ?? null;
      if (eMeta?.id) {
        const { data: tableE } = await api.get(`/firing-tables/${eMeta.id}`);
        tableEData = tableE?.data || null;
      }
      if (fMeta?.id) {
        const { data: tableF } = await api.get(`/firing-tables/${fMeta.id}`);
        tableFData = tableF?.data || null;
      }
      if (iMeta?.id) {
        const { data: tableI } = await api.get(`/firing-tables/${iMeta.id}`);
        tableIData = tableI?.data || null;
      }
      if (jMeta?.id) {
        const { data: tableJ } = await api.get(`/firing-tables/${jMeta.id}`);
        tableJData = tableJ?.data || null;
      }
      if (mode === 'concurrent') {
        if (!aMeta?.id) {
          if (!silent) toast.error('ไม่พบ Table A สำหรับเลือก Line No จาก ADJ QE');
          return;
        }
        const { data: tableA } = await api.get(`/firing-tables/${aMeta.id}`);
        selectedMetLineNo = findMetLineNoFromTableA(tableA?.data, regAdjQe);
        if (!selectedMetLineNo) {
          if (!silent) toast.error('ADJ QE ไม่เข้า range ของ Table A — เลือก Line No ไม่ได้');
          return;
        }
      } else if (mode === 'subsequent') {
        selectedMetLineNo = selectedConcurrentRecord?.computeMeta?.metLineNumber || DEFAULT_MET_LINE;
      }
    } catch { /* skip */ }

    if (!firingTableId) {
      if (!silent) toast.error('ไม่พบ Firing Table — ตรวจสอบ weapon type / charge ของ Registration');
      return;
    }

    const chartRange = (mode === 'subsequent' || mode === 'metVE') ? (Number(effectiveGaugeChtRg) || 0) : (Number(shd.range) || 0);
    const chartDeflection = Number(shd.df) || 3200;
    const regFiringUnitId = getRegistrationFiringUnitId(regCorr);
    const regFiringUnit = firingUnits.find(unit => unit.id === regFiringUnitId) || null;
    const altSourceUnit = mode === 'subsequent' ? (selectedGaugeFiringUnit || regFiringUnit) : mode === 'metVE' ? selectedBattery : regFiringUnit;
    const gunAlt = Number(firstPresent(altSourceUnit?.altitude, scenario?.gunAltitude, 0));
    const sourceMissionId = regCorr?.sourceMissionId || regCorr?.data?.source?.missionId || null;
    const sourceMission = mode === 'metVE'
      ? selectedGaugeMission
      : (missions || []).find(mission => mission.id === sourceMissionId) || null;
    const aol = firstPresent(
      regCorr?.data?.source?.aol,
      regCorr?.data?.source?.directionGunToTarget,
      sourceMission?.computedData?.chartData?.gridAzimuth,
      regCorr?.data?.chartData?.gridAzimuth
    );
    const targetAlt = Number(firstPresent(
      (mode === 'subsequent' || mode === 'metVE') ? selectedGaugeTargetAlt : null,
      regCorr?.data?.source?.targetAltitude,
      sourceMission?.cff?.targetAltitude,
      sourceMission?.computedData?.targetAltitude,
      sourceMission?.computedData?.input?.targetAltitude,
      gunAlt
    ));
    const gaugePointCas = getMissionCas(selectedGaugeMission);
    const cas = (mode === 'subsequent' || mode === 'metVE')
      ? firstPresent(gaugePointCas, getRegistrationCas(regCorr, null, sourceMission))
      : getRegistrationCas(regCorr, null, sourceMission);
    const tableCurve = firstPresent(
      sourceMission?.computedData?.curve,
      sourceMission?.computedData?.config?.curve,
      regCorr?.data?.source?.curve,
      regCorr?.data?.firingConditions?.curve,
      0
    );
    const projectileWeight = Number(firstPresent(sourceMission?.computedData?.config?.selectedWeight, 2));
    const projectileWeightSquares = Number.isFinite(projectileWeight) ? projectileWeight - 2 : 0;

    const metObj = extractMetFromDA3677(metMsg?.metData, selectedMetLineNo);
    if (mode === 'concurrent') {
      metObj.propellantTempF = Number(firstPresent(concPropellantTempF, 70));
    } else if (mode === 'metVE' || mode === 'subsequent') {
      metObj.propellantTempF = Number(firstPresent(metVePropellantTempF, 70));
    }
    metObj.projectileWeightSquares = projectileWeightSquares;
    const avgMvv = mode === 'metVE' || mode === 'subsequent' ? getAvgMvv(selectedBattery) : null;
    if ((mode === 'metVE' || mode === 'subsequent') && avgMvv != null) metObj.mvVariationMps = avgMvv;

    const fuzeRaw = (fc.fuze || '').toUpperCase();
    const fuzeType = fuzeRaw.includes('TIME') ? 'TIME'
      : fuzeRaw.includes('PROX') || fuzeRaw.includes('VT') ? 'PROX'
      : 'QUICK';

    const posConstants = mode === 'subsequent'
      ? {
          posDfCorr: selectedConcurrentRecord?.concurrentMetValues?.posDfCorr?.value
                   ?? selectedConcurrentRecord?.computeMeta?.concurrentMetValues?.posDfCorr?.value ?? 0,
          posVe: selectedConcurrentRecord?.concurrentMetValues?.posVe?.value
               ?? selectedConcurrentRecord?.computeMeta?.concurrentMetValues?.posVe?.value ?? 0,
          posFuzeCorr: selectedConcurrentRecord?.concurrentMetValues?.posFuzeCorr?.value
                     ?? selectedConcurrentRecord?.computeMeta?.concurrentMetValues?.posFuzeCorr?.value ?? 0,
        }
      : mode === 'metVE'
        ? { posDfCorr: 0, posVe: 0, posFuzeCorr: 0 }
        : undefined;

    if (mode === 'concurrent') {
      liveConcurrentValuesRef.current = null;
      setLiveConcurrentValues(null);
    }
    if (mode === 'metVE' || mode === 'subsequent') {
      liveTotalCorrectionsRef.current = null;
      setLiveTotalCorrections(null);
    }
    setComputing(true);
    try {
      const computeEndpoint = mode === 'subsequent' ? '/compute/subsequent-met' : '/compute/concurrent-met';
      const { data: result } = await api.post(computeEndpoint, {
        firingTableId,
        chartRange,
        chartDeflection,
        targetAltitude: targetAlt,
        gunAltitude: gunAlt,
        met: {
          windDirectionMils: metObj.windDirectionMils,
          windSpeed: metObj.windSpeed,
          airTempPercent: metObj.airTempPercent,
          airDensityPercent: metObj.airDensityPercent,
          propellantTempF: metObj.propellantTempF,
          mvVariationMps: metObj.mvVariationMps,
          projectileWeightSquares: metObj.projectileWeightSquares,
        },
        fuzeType,
        ...(posConstants ? { posConstants } : {}),
      });
      const step1 = result.steps?.find(step => step.step === 1)?.output || {};
      const parsedMetGroups = parseMetGroups(buildMetGroups(metMsg?.metData || {}, selectedMetLineNo));
      const tableILatitude = latGroupRoundedTo10(parsedMetGroups.locationLat);
      const directionOfFireRaw = asNumber(shd.df) == null || asNumber(aol) == null
        ? (result.chartDeflection ?? chartDeflection)
        : normalizeMils(4400 - asNumber(shd.df) + asNumber(aol));
      const directionOfFire100 = normalizeMils(roundHalfToEvenStep(directionOfFireRaw, 100));
      const tableFCol5AtChtRg = firstPresent(step1.delta_range_per_mil, step1.deltaRangePerMil);
      const casCompRangeRaw = divideValues(asNumber(cas) == null ? null : asNumber(cas) * 100, tableFCol5AtChtRg, 0.1);
      const casCompRange = roundHalfToEvenStep(casCompRangeRaw, 10);
      const tableIEntryRange = asNumber(casCompRange) == null || asNumber(shd.range) == null
        ? null
        : asNumber(casCompRange) + asNumber(shd.range);
      const rotationDeflCorr = lookupTableIDeflCorr(tableIData, {
        latitude: tableILatitude,
        range: tableIEntryRange,
        azimuth: directionOfFire100,
      });
      const nextMeta = {
        regCorr,
        regCorrectionId: regCorr?.id || null,
        firingUnitId: firstPresent(altSourceUnit?.id, regFiringUnitId, regCorr?.firingUnitId, null),
        firingUnitCallSign: formatFiringUnitName(altSourceUnit) || regCorr?.data?.firingConditions?.firingUnitCallSign || null,
        regAdjQe,
        metLineNumber: selectedMetLineNo,
        metMessageId: metMsg?.id || null,
        metData: { ...(metMsg?.metData || {}), ...metObj, _metLineNumber: selectedMetLineNo },
        mode,
        avgMvv,
        metVeCharge: mode === 'metVE' ? fc.charge : null,
        firingConditions: mode === 'metVE' ? fc : undefined,
        batteryMvv: mode === 'metVE'
          ? avgMvv
          : firstPresent(fc.batteryMvv, regCorr?.data?.firingConditions?.batteryMvv, computeMeta?.batteryMvv),
        targetAlt,
        gunAlt,
        altBtry: gunAlt,
        gaugePointMissionId: (mode === 'subsequent' || mode === 'metVE') ? selectedGaugeMission?.id || null : null,
        gaugePointMissionLabel: (mode === 'subsequent' || mode === 'metVE') ? missionDisplayName(selectedGaugeMission) : null,
        gaugePointRange: (mode === 'subsequent' || mode === 'metVE') ? chartRange : null,
        gaugePointFiringUnitId: (mode === 'subsequent' || mode === 'metVE') ? selectedGaugeFiringUnit?.id || null : null,
        gaugePointFiringUnitCallSign: (mode === 'subsequent' || mode === 'metVE') ? formatFiringUnitName(selectedGaugeFiringUnit) || null : null,
        gaugePointBatteryAltitude: (mode === 'subsequent' || mode === 'metVE') ? gunAlt : null,
        gaugePointTargetAltitude: (mode === 'subsequent' || mode === 'metVE') ? targetAlt : null,
        gaugePointCas: (mode === 'subsequent' || mode === 'metVE') ? gaugePointCas ?? null : null,
        cas,
        aol,
        cffDirectionGunToTarget: (mode === 'subsequent' || mode === 'metVE') ? (() => {
          const fu = selectedGaugeFiringUnit;
          const tgt = selectedGaugeMission;
          if (!fu?.easting || !fu?.northing || !tgt?.cff?.targetEasting || !tgt?.cff?.targetNorthing) return null;
          const result = pol(
            expandScenarioGridCoord(fu.easting),
            expandScenarioGridCoord(fu.northing),
            expandScenarioGridCoord(tgt.cff.targetEasting),
            expandScenarioGridCoord(tgt.cff.targetNorthing),
          );
          return normalizeMils(firstPresent(tgt?.computedData?.chartData?.gridAzimuth, result?.directionMils));
        })() : null,
        totalDeflectionCorrection: firstPresent(
          regCorr?.data?.lazyZ?.totalDeflectionCorrection,
          regCorr?.data?.factors?.totalDeflectionCorrection,
          regCorr?.data?.lazyZ?.totalDeflectionLabel,
          regCorr?.data?.factors?.totalDeflectionLabel
        ),
        projectileWeight,
        projectileWeightSquares,
        rotationCorrection: {
          value: rotationDeflCorr,
          latitude: tableILatitude,
          range: tableIEntryRange,
          azimuth: directionOfFire100,
          rawAzimuth: directionOfFireRaw,
          source: 'Table I defl_corr',
          missing: rotationDeflCorr == null,
        },
        tableIData,
        tableEData,
        tableFData,
        tableJData,
        curve: tableCurve,
        ...(posConstants ? {
          posConstants,
          posConstantsDisplay: mode === 'subsequent'
            ? {
                posDfCorr: selectedConcurrentRecord?.concurrentMetValues?.posDfCorr?.display
                         ?? selectedConcurrentRecord?.computeMeta?.concurrentMetValues?.posDfCorr?.display ?? '',
                posVe: selectedConcurrentRecord?.concurrentMetValues?.posVe?.display
                     ?? selectedConcurrentRecord?.computeMeta?.concurrentMetValues?.posVe?.display ?? '',
                posFuzeCorr: selectedConcurrentRecord?.concurrentMetValues?.posFuzeCorr?.display
                           ?? selectedConcurrentRecord?.computeMeta?.concurrentMetValues?.posFuzeCorr?.display ?? '',
              }
            : {
                posDfCorr: 'L 0.0',
                posVe: '+0.0',
                posFuzeCorr: '+0.0',
              },
        } : {}),
        ...(mode === 'subsequent' && posConstants ? {
          sourceConcurrentRecord: selectedConcurrentRecord ? {
            id: selectedConcurrentRecord.id,
            metDtg: formatDtgStamp(selectedConcurrentRecord.savedAt || selectedConcurrentRecord.metDtg),
            regLabel: selectedConcurrentRecord.regLabel,
            batteryMvv: firstPresent(
              selectedConcurrentRecord.computeMeta?.batteryMvv,
              selectedConcurrentRecord.computeMeta?.regCorr?.data?.firingConditions?.batteryMvv
            ),
          } : null,
        } : {}),
      };
      setComputeResult(result);
      setComputeMeta(nextMeta);
      if (!silent && !activeRecord) {
        setPendingAutoSaveMode(nextMeta.mode);
      }
      if (!silent) toast.success('คำนวณ Met Correction แล้ว');
    } catch (err) {
      if (!silent) toast.error(err.response?.data?.error || 'คำนวณไม่ได้');
    } finally {
      setComputing(false);
    }
  }

  useEffect(() => {
    if ((activeRecord && !diverged) || mode === null || !canCompute) return;
    const timer = setTimeout(() => {
      handleCompute({ silent: true });
    }, 350);
    return () => clearTimeout(timer);
    // handleCompute intentionally omitted; effect follows selected inputs only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    activeRecord?.id,
    diverged,
    mode,
    canCompute,
    selectedRegCorr?.id,
    concMetMsgId,
    concPropellantTempF,
    selectedBatteryId,
    metVeCharge,
    metVePropellantTempF,
    veMetMsgId,
    selectedConcurrentRecordId,
    selectedGaugeMissionId,
    selectedGaugeFiringPointId,
    selectedGaugeChtRg,
    gaugePointRange,
    // upstream mission/unit data — re-compute when CFF target or gun alt changes
    toolbarSourceMission?.cff?.targetAltitude,
    toolbarSourceMission?.computedData?.targetAltitude,
    toolbarSourceMission?.computedData?.input?.targetAltitude,
    toolbarAltBtry,
  ]);

  async function handleSaveRecord() {
    const resultToSave = computeResult ?? displayResult;
    const metaToSave = computeMeta ?? displayMeta;
    if (!resultToSave || !metaToSave) return;
    setSaving(true);
    try {
      const record = buildMetRecord(resultToSave, metaToSave);
      if (!record) return;
      const savedRecord = await onSaveRecord?.(record);
      if (!savedRecord) throw new Error('บันทึก Met Record ไม่สำเร็จ');
      onRecordSaved?.(savedRecord);
      toast.success(activeRecord?.mode === 'concurrent' ? 'บันทึกค่า CONC MET ลง Record แล้ว' : activeRecord ? 'แก้ไข MET Record แล้ว' : 'บันทึก MET Record แล้ว');
    } catch (error) {
      toast.error(error?.response?.data?.error || error?.message || 'บันทึก Met Record ไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteMetMessage(msg) {
    if (!scenario?.id || !msg?.id) return;
    const ok = window.confirm(`ลบข่าว ${formatMetMessageTime(msg) || msg.id.slice(0, 8)} ?`);
    if (!ok) return;
    try {
      await api.delete(`/scenarios/${scenario.id}/met/${msg.id}`);
      setMetMessages(prev => prev.filter(item => item.id !== msg.id));
      if (viewingMsg?.id === msg.id) setViewingMsg(null);
      if (concMetMsgId === msg.id) setConcMetMsgId('');
      if (veMetMsgId === msg.id) setVeMetMsgId('');
      toast.success('ลบ Met Message แล้ว');
      fetchMet();
    } catch (err) {
      toast.error(err.response?.data?.error || 'ลบ Met Message ไม่ได้');
    }
  }

  function handleAddMetMessage() {
    setEditingMsg(null);
    setShowAddModal(true);
  }

  function handleOpenMetMessageComposer() {
    setMode(null);
    resetLiveComputeState();
    setEditingMsg(null);
    setShowAddModal(false);
    setShowMetMessageComposer(true);
  }

  function handleCloseMetMessageComposer() {
    setShowMetMessageComposer(false);
    setEditingMsg(null);
  }

  function handleDeleteCurrentSheet() {
    if (!activeRecord?.id) return;
    const ok = window.confirm('ลบ MET DATA CORRECTION SHEET นี้ ?');
    if (!ok) return;
    onDeleteRecord?.(activeRecord.id);
  }

  const labelCls = 'text-fdc-muted uppercase font-bold tracking-wide mb-0.5';
  const labelStyle = { fontSize: 'var(--font-size-micro)' };
  const selectCls = 'w-full border border-fdc-grid/60 bg-transparent text-fdc-amber px-1 py-0.5 text-xs outline-none focus:border-fdc-olive';

  const MODE_COLORS = {
    concurrent: { accent: '#7A9A3A', rgb: '122,154,58' },
    metVE:      { accent: '#C4972A', rgb: '196,151,42' },
    subsequent: { accent: '#38BDF8', rgb: '56,189,248' },
  };
  const modeColor = MODE_COLORS[activeMode] ?? null;
  const panelBoxShadow = modeColor
    ? `0 0 32px rgba(${modeColor.rgb},0.22), inset 0 0 0 1px rgba(${modeColor.rgb},0.18)`
    : 'none';
  const panelBgTint    = modeColor ? `rgba(${modeColor.rgb},0.10)` : 'transparent';
  const panelAccentColor = modeColor?.accent ?? 'transparent';
  const sheetToolbar = activeMode !== null ? (
    <div className="flex items-center justify-end gap-1.5 max-w-full">
      {showCorrectionSelector && (
        <select
          className="border border-fdc-grid/60 bg-fdc-dark/95 text-fdc-amber px-1.5 py-1 text-xs outline-none focus:border-fdc-olive max-w-44"
          value={toolbarRegCorr?.id || ''}
          onChange={e => setToolbarRegCorrId(e.target.value)}
          title="เลือกตัวแก้"
        >
          <option value="">เลือกตัวแก้</option>
          {regCorrections.length > 0 && (
            <optgroup label="Precision">
              {regCorrections.map(rc => (
                <option key={rc.id} value={rc.id}>{regLabel(rc)}</option>
              ))}
            </optgroup>
          )}
        </select>
      )}
      <MetMessageSelect
        messages={metMessages}
        value={toolbarMetMsgId}
        onChange={setToolbarMetMsgId}
        placeholder="เลือกข่าว"
        className="w-72 max-w-[42vw]"
        buttonClassName="bg-fdc-dark/95 text-xs"
      />
      {activeRecord && (
        <>
          <button
            className="text-xs px-2.5 py-1 font-bold tracking-widest border transition-all bg-fdc-lime/10 border-fdc-lime/60 text-fdc-lime hover:bg-fdc-lime/20 disabled:opacity-40 disabled:cursor-not-allowed"
            style={{ fontFamily: 'var(--font-family-heading)' }}
            onClick={handleSaveRecord}
            disabled={saving || !computeResult || !computeMeta}
            title="บันทึก"
          >
            บันทึก
          </button>
          <button
            className="text-xs px-2.5 py-1 font-bold border border-red-500/60 bg-red-950/70 text-red-300 hover:bg-red-900/70 hover:text-red-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            onClick={handleDeleteCurrentSheet}
            disabled={!activeRecord?.id}
            title="ลบ MET DATA CORRECTION SHEET นี้"
          >
            ลบแผ่น
          </button>
        </>
      )}
    </div>
  ) : null;

  return (
    <div className="flex h-full gap-1.5 min-h-0 overflow-hidden">
      {hubLauncherMode && !activeRecord && (
        <div className="w-[220px] flex-shrink-0 border border-fdc-border bg-fdc-panel/15 p-2 flex flex-col min-h-0">
          <div className="flex flex-col gap-2">
            {[
              { id: 'concurrent', label: 'CONCURRENT MET', tone: 'text-fdc-lime border-fdc-lime/60 bg-fdc-lime/10 hover:bg-fdc-lime/20' },
              { id: 'metVE', label: 'MET + VE', tone: 'text-fdc-amber border-fdc-amber/60 bg-fdc-amber/10 hover:bg-fdc-amber/20' },
              { id: 'subsequent', label: 'SUBSEQUENT MET', tone: 'text-sky-300 border-sky-400/60 bg-sky-400/10 hover:bg-sky-400/20' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                className={`min-h-[58px] border px-3 text-left text-label font-black uppercase tracking-wider transition-colors ${item.tone} ${mode === item.id ? 'ring-1 ring-current' : ''}`}
                style={{ fontFamily: 'var(--font-family-heading)' }}
                onClick={() => selectMode(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="mt-auto pt-2 border-t border-fdc-border/70">
            <button
              type="button"
              className="w-full min-h-[44px] border border-red-500/80 bg-red-950/90 px-3 py-2 text-center text-label font-black uppercase tracking-wider text-red-100 shadow-[0_0_18px_rgba(239,68,68,0.22)] transition-colors hover:bg-red-800/90 hover:text-white active:scale-95"
              style={{ fontFamily: 'var(--font-family-heading)' }}
              onClick={handleOpenMetMessageComposer}
              title="เพิ่ม Met Message"
            >
              Met Message
            </button>
          </div>
        </div>
      )}

      {showMetMessageComposer && !activeRecord ? (
        <div className="flex-1 min-h-0 grid border border-fdc-border bg-fdc-panel/10" style={{ gridTemplateColumns: 'minmax(240px, 0.42fr) minmax(0, 1fr)' }}>
          <div className="min-w-0 border-r border-fdc-border flex flex-col min-h-0">
            <div className="flex-shrink-0 min-h-[36px] border-b border-fdc-border bg-fdc-dark/60 px-3 py-2 flex items-center">
              <span className="text-fdc-yellow font-bold uppercase tracking-widest" style={{ fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-label)' }}>
                RECORD
              </span>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto">
              {loadingMet && <div className="text-fdc-muted text-xs text-center py-3">กำลังโหลด...</div>}
              {!loadingMet && metMessages.length === 0 && (
                <div className="text-fdc-muted text-xs text-center py-5 px-3">
                  ยังไม่มี Met Message
                </div>
              )}
              {metMessages.map(msg => {
                const isViewing = viewingMsg?.id === msg.id;
                const d = msg.metData || {};
                const groups = buildMetGroups(d);
                const parsed = parseMetGroups(groups);
                const lineZone = (d.zones || []).find(z => String(z.lineNumber).padStart(2, '0') === parsed.lineNumber) || {};
                const [lineFirst, lineSecond] = packedLineGroups({ ...lineZone, lineNumber: parsed.lineNumber });
                const createdLabel = formatMetMessageTime(msg);
                const isEditing = editingMsg?.id === msg.id;
                return (
                  <div key={msg.id}
                    className={`border-b border-fdc-grid/20 px-2 py-1.5 transition-colors ${
                      isEditing ? 'bg-red-950/25 border-l-2 border-l-red-500' : isViewing ? 'bg-fdc-olive/20 border-l-2 border-l-fdc-lime' : 'hover:bg-fdc-panel/40'
                    }`}
                  >
                    <button className="w-full min-w-0 text-left"
                      onClick={() => setViewingMsg(isViewing ? null : msg)}>
                      <div className="text-fdc-amber font-numeric font-bold truncate" style={{ fontSize: 'var(--font-size-detail)' }}>
                        {createdLabel || `MSG-${msg.id?.slice(0, 6)}`}
                      </div>
                      <div className="text-fdc-muted truncate" style={{ fontSize: 'var(--font-size-micro)' }}>
                        {parsed.areaUnit} · G{Number(parsed.lineNumber) + 5} · {lineFirst} {lineSecond}
                      </div>
                    </button>
                    <div className="mt-1 flex items-center gap-1">
                      <button
                        className="flex-1 border border-fdc-amber/50 px-2 py-0.5 text-label font-bold text-fdc-amber transition-colors hover:border-fdc-lime/60 hover:text-fdc-lime"
                        onClick={() => setEditingMsg(msg)}
                      >
                        แก้ไข
                      </button>
                      <button
                        className="border border-red-500/60 bg-red-950/30 px-2 py-0.5 text-label font-bold text-red-300 transition-colors hover:bg-red-900/50 hover:text-red-100"
                        onClick={() => handleDeleteMetMessage(msg)}
                        title="ลบข่าว"
                      >
                        ลบ
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="min-w-0 flex flex-col min-h-0">
            <div className="flex-shrink-0 min-h-[36px] border-b border-fdc-border bg-fdc-dark/60 px-3 py-2 flex items-center justify-between gap-2">
              <span className="text-fdc-yellow font-bold uppercase tracking-widest" style={{ fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-label)' }}>
                INPUT
              </span>
              {editingMsg && (
                <button
                  className="border border-fdc-lime/60 px-2 py-0.5 text-label font-bold text-fdc-lime transition-colors hover:bg-fdc-lime/10"
                  onClick={() => setEditingMsg(null)}
                >
                  NEW
                </button>
              )}
            </div>
            <div className="flex-1 min-h-0 overflow-hidden">
              <AddMetMessageForm
                key={editingMsg?.id || 'new-met-message'}
                open={showMetMessageComposer}
                embedded
                closeOnSaved={false}
                editingMessage={editingMsg}
                onClose={handleCloseMetMessageComposer}
                onSaved={async (saved) => {
                  await fetchMet();
                  if (saved?.id) setViewingMsg(saved);
                  setEditingMsg(null);
                }}
              />
            </div>
          </div>
        </div>
      ) : mode !== null && !activeRecord ? (
        // ─── STATE B: full-width with shared header/footer, split content ────
        <div className="flex-1 flex flex-col min-h-0"
          style={{ boxShadow: panelBoxShadow, backgroundColor: panelBgTint, transition: 'background-color 0.3s, box-shadow 0.3s' }}>

          {/* Accent bar */}
          <div className="flex-shrink-0" style={{ height: '2px', backgroundColor: panelAccentColor, transition: 'background-color 0.3s' }} />

	          {mode !== 'subsequent' && (
	            <div className="flex-shrink-0 py-2 border-b border-fdc-border bg-fdc-dark/50 text-center">
	              <span className={`font-bold tracking-widest ${mode === 'concurrent' ? 'text-fdc-lime' : 'text-fdc-amber'}`}
	                style={{ fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-detail)' }}>
	                {mode === 'concurrent' ? 'CONCURRENT MET' : 'MET + VE'}
	              </span>
	            </div>
	          )}

	          {mode === 'subsequent' && (
	            <div className="flex-shrink-0 border-b border-sky-400/30 bg-sky-400/10 px-3 py-2 text-sky-200 font-bold tracking-widest text-center" style={{ fontSize: 'var(--font-size-label)', fontFamily: 'var(--font-family-heading)' }}>
	              SUBSEQUENT MET
	            </div>
	          )}

          {/* DDL row */}
          <div
            className="flex-shrink-0 grid border-b border-fdc-border"
            style={{
              gridTemplateColumns: mode === 'subsequent'
                ? 'minmax(0,1fr) minmax(0,1fr) minmax(0,1fr) minmax(0,1fr)'
                : mode === 'metVE'
                  ? 'minmax(0,1fr) minmax(0,1fr) minmax(0,1fr) minmax(0,1fr)'
                  : 'minmax(0,1fr) minmax(0,1fr)'
            }}
          >
            <div className="px-2 py-1.5 border-r border-fdc-border min-w-0 flex flex-col gap-1">
              <div className="text-fdc-muted uppercase font-bold tracking-widest" style={{ fontSize: 'var(--font-size-micro)', fontFamily: 'var(--font-family-heading)' }}>
                {mode === 'metVE' ? 'FIRING UNIT' : mode === 'concurrent' ? 'PRECISION REG' : 'CONCURRENT MET'}
              </div>
              {mode === 'concurrent' && (
                <div className="flex items-center gap-1.5 min-w-0">
                  {regCorrections.length === 0 ? (
                    <div className="text-fdc-muted text-xs italic py-0.5 flex-1">ยังไม่มี Precision Registration</div>
                  ) : (
                    <select className={`${selectCls} flex-1 min-w-0`}
                      value={toolbarRegCorr?.id || ''}
                      onChange={e => setToolbarRegCorrId(e.target.value)}>
                      <option value="">— เลือกตัวแก้ (Precision Reg) —</option>
                      {regCorrections.length > 0 && (
                        <optgroup label="Precision">
                          {regCorrections.map(rc => (
                            <option key={rc.id} value={rc.id}>{regLabel(rc)}</option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                  )}
                  <label className="flex items-center gap-1 flex-shrink-0">
                    <span className="text-fdc-muted uppercase font-bold tracking-wide whitespace-nowrap" style={{ fontSize: 'var(--font-size-micro)' }}>PROP TEMP</span>
                    <input
                      type="number"
                      className="w-16 border border-fdc-grid/60 bg-transparent text-fdc-amber px-1 py-0.5 text-xs font-numeric font-bold outline-none focus:border-fdc-olive"
                      value={concPropellantTempF}
                      onChange={e => setConcPropellantTempF(e.target.value)}
                      placeholder="70"
                    />
                  </label>
                </div>
              )}
              {mode === 'metVE' && (
                <div className="flex items-center gap-1.5 min-w-0">
                  {firingUnits.length === 0 ? (
                    <div className="text-fdc-muted text-xs italic py-0.5 flex-1">ยังไม่มีข้อมูลร้อยปืน</div>
                  ) : (
                    <select className={`${selectCls} flex-1 min-w-0`} value={selectedBatteryId}
                      onChange={e => setSelectedBatteryId(e.target.value)}>
                      <option value="">— เลือกร้อยปืน —</option>
                      {firingUnits.map(u => (
                        <option key={u.id} value={u.id}>{formatFiringUnitName(u, u.id)}</option>
                      ))}
                    </select>
                  )}
                  <select
                    className="w-20 border border-fdc-grid/60 bg-transparent text-fdc-amber px-1 py-0.5 text-xs font-numeric font-bold outline-none focus:border-fdc-olive"
                    value={metVeCharge}
                    onChange={e => setMetVeCharge(e.target.value)}
                    title="CHG"
                  >
                    {CHARGES.map(charge => (
                      <option key={charge} value={charge}>{charge}</option>
                    ))}
                  </select>
                  <input
                    type="number"
                    className="w-16 border border-fdc-grid/60 bg-transparent text-fdc-amber px-1 py-0.5 text-xs font-numeric font-bold outline-none focus:border-fdc-olive"
                    value={metVePropellantTempF}
                    onChange={e => setMetVePropellantTempF(e.target.value)}
                    placeholder="PROP"
                    title="PROP TEMP"
                  />
                </div>
              )}
              {mode === 'subsequent' && (
                concurrentRecords.length === 0 ? (
                  <div className="text-fdc-muted text-xs italic py-0.5">ยังไม่มี Concurrent Met Record</div>
                ) : (
                  <div className="flex items-center gap-1.5 min-w-0">
                    <select
                      className={`${selectCls} flex-1 min-w-0`}
                      value={selectedConcurrentRecordId}
                      onChange={e => setSelectedConcurrentRecordId(e.target.value)}
                    >
                      <option value="">— เลือกข่าวจาก Concurrent —</option>
                      {concurrentRecords.length > 0 && (
                        <optgroup label="Met CONC">
                          {concurrentRecords.map((record) => (
                            <option key={record.id} value={record.id}>
                              {getConcurrentRecordDisplayName(record, concurrentRecordSequenceMap[record.id])}
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                    <label className="flex items-center gap-1 flex-shrink-0">
                      <span className="text-fdc-muted uppercase font-bold tracking-wide whitespace-nowrap" style={{ fontSize: 'var(--font-size-micro)' }}>TEMP</span>
                      <input
                        type="number"
                        className="w-16 border border-fdc-grid/60 bg-transparent text-fdc-amber px-1 py-0.5 text-xs font-numeric font-bold outline-none focus:border-fdc-olive"
                        value={metVePropellantTempF}
                        onChange={e => setMetVePropellantTempF(e.target.value)}
                        placeholder="70"
                        title="PROP TEMP"
                      />
                    </label>
                  </div>
                )
              )}
            </div>
            {mode === 'metVE' && (
              <div className="px-2 py-1.5 border-r border-fdc-border min-w-0 flex flex-col gap-1">
                <div className="text-fdc-muted uppercase font-bold tracking-widest" style={{ fontSize: 'var(--font-size-micro)', fontFamily: 'var(--font-family-heading)' }}>
                  FP
                </div>
                <select
                  className={selectCls}
                  value={selectedGaugeFiringPointId}
                  onChange={e => setSelectedGaugeFiringPointId(e.target.value)}
                  disabled={!selectedBattery}
                >
                  <option value="">— เลือก FP —</option>
                  {gaugeFiringPointOptions.map((point, index) => (
                    <option key={point.id} value={point.id}>
                      {point.name || `FP #${index + 1}`}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {(mode === 'metVE' || mode === 'subsequent') && (
              <div className="px-2 py-1.5 border-r border-fdc-border min-w-0 flex flex-col gap-1">
                <div className="text-fdc-muted uppercase font-bold tracking-widest" style={{ fontSize: 'var(--font-size-micro)', fontFamily: 'var(--font-family-heading)' }}>
                  {mode === 'subsequent' ? 'GAUGE POINT CFF' : 'TGT LIST'}
                </div>
                <select
                  className={selectCls}
                  value={selectedGaugeMissionId}
                  onChange={e => setSelectedGaugeMissionId(e.target.value)}
                >
                  <option value="">{mode === 'subsequent' ? '— เลือก CFF —' : '— เลือก TGT —'}</option>
                  {cffMissions.map(mission => (
                    <option key={mission.id} value={mission.id}>
                      {mode === 'subsequent' ? cffOptionLabel(mission, firingUnits, scenario) : targetOptionLabel(mission)}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {mode === 'subsequent' && (
              <div className="px-2 py-1.5 border-r border-fdc-border min-w-0 flex flex-col gap-1">
                <div className="text-fdc-muted uppercase font-bold tracking-widest" style={{ fontSize: 'var(--font-size-micro)', fontFamily: 'var(--font-family-heading)' }}>
                  FP
                </div>
                <select
                  className={selectCls}
                  value={selectedGaugeFiringPointId}
                  onChange={e => setSelectedGaugeFiringPointId(e.target.value)}
                  disabled={!selectedGaugeMission}
                >
                  <option value="">— เลือก FP —</option>
                  {gaugeFiringPointOptions.map((point, index) => (
                    <option key={point.id} value={point.id}>
                      {point.name || `FP #${index + 1}`}
                    </option>
                  ))}
                </select>
              </div>
            )}
	            <div className="px-2 py-1.5 flex flex-col gap-1 min-w-0">
	              <div className="text-fdc-muted uppercase font-bold tracking-widest" style={{ fontSize: 'var(--font-size-micro)', fontFamily: 'var(--font-family-heading)' }}>MET MESSAGE</div>
	              <div className="flex items-center gap-1.5 min-w-0">
	                <MetMessageSelect
	                  messages={metMessages}
	                  value={toolbarMetMsgId}
	                  onChange={setToolbarMetMsgId}
	                  placeholder="— เลือกข่าว —"
	                  className="flex-1"
	                  buttonClassName="bg-transparent text-xs"
	                />
	                <button
	                  className="flex-shrink-0 text-xs text-fdc-lime hover:text-fdc-amber border border-fdc-olive/50 hover:border-fdc-amber/50 px-1.5 py-0.5 transition-colors font-bold"
	                  onClick={handleAddMetMessage}
	                >
	                  + เพิ่ม
	                </button>
	              </div>
	            </div>
          </div>

          {/* Split content — metVE: 3-col aligned with selectors; others: 2-col flex */}
          {mode === 'metVE' ? (
            <div className="flex-1 min-h-0 grid" style={{ gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr) minmax(0,1fr)' }}>
              {/* Col 1: FIRING UNIT */}
              <div className="overflow-y-auto border-r border-fdc-border p-2 min-w-0">
                <div className="text-fdc-amber uppercase font-bold tracking-widest mb-1.5" style={{ fontSize: 'var(--font-size-micro)', fontFamily: 'var(--font-family-heading)' }}>FIRING UNIT</div>
                <div className="space-y-1">
                  {[
                    ['UNIT', formatFiringUnitName(selectedBattery, '—')],
                    ['ALT BTRY', selectedBattery?.altitude != null ? `${selectedBattery.altitude} m` : '—'],
                    ['AVG MVV', getAvgMvv(selectedBattery) != null ? `${getAvgMvv(selectedBattery).toFixed(2)} m/s` : '—'],
                    ['CHG', metVeCharge || '—'],
                    ['PROP TEMP', metVePropellantTempF !== '' ? `${metVePropellantTempF} °F` : '—'],
                  ].map(([lbl, val]) => (
                    <div key={lbl} className="flex items-baseline justify-between gap-2 min-w-0">
                      <div className="text-fdc-muted uppercase font-bold flex-shrink-0" style={{ fontSize: 'var(--font-size-micro)' }}>{lbl}</div>
                      <div className="text-fdc-amber font-numeric font-bold text-right truncate" style={{ fontSize: 'var(--font-size-body)' }}>{val}</div>
                    </div>
                  ))}
                </div>
              </div>
              {/* Col 2: TGT LIST */}
              <div className="overflow-y-auto border-r border-fdc-border p-2 min-w-0">
                <div className="text-fdc-yellow uppercase font-bold tracking-widest mb-1.5" style={{ fontSize: 'var(--font-size-micro)', fontFamily: 'var(--font-family-heading)' }}>TGT LIST</div>
                <div className="space-y-1">
                  {[
                    ['TGT', selectedGaugeMission ? missionDisplayName(selectedGaugeMission) : '—'],
                    ['FP', selectedGaugeFiringPoint ? (selectedGaugeFiringPoint.name || selectedGaugeFiringPoint.id) : '—'],
                    ['FP -> TGT RG', effectiveGaugeChtRg != null && effectiveGaugeChtRg !== '' ? `${effectiveGaugeChtRg} m` : '—'],
                    ['CAS', previewGaugeCas != null && previewGaugeCas !== '' ? String(previewGaugeCas) : '—'],
                    ['TGT ALT', selectedGaugeTargetAlt != null && selectedGaugeTargetAlt !== '' ? `${selectedGaugeTargetAlt} m` : '—'],
                  ].map(([lbl, val]) => (
                    <div key={lbl} className="flex items-baseline justify-between gap-2 min-w-0">
                      <div className="text-fdc-muted uppercase font-bold flex-shrink-0" style={{ fontSize: 'var(--font-size-micro)' }}>{lbl}</div>
                      <div className="text-fdc-yellow font-numeric font-bold text-right truncate" style={{ fontSize: 'var(--font-size-body)' }}>{val}</div>
                    </div>
                  ))}
                </div>
              </div>
              {/* Col 3: MET MESSAGE → DA3677 */}
              <div className="min-h-0 overflow-hidden p-2 min-w-0">
                {veMetMsg ? (
                  <DA3677Detail metMessage={veMetMsg} />
                ) : (
                  <div className="text-fdc-muted text-xs text-center py-8 px-2">
                    เลือก Met Message จาก dropdown ด้านบน<br />
                    <span className="text-fdc-muted/60">เพื่อดูรายละเอียด DA Form 3677</span>
                  </div>
                )}
              </div>
            </div>
          ) : (
          <div className="flex-1 min-h-0 flex">
            {/* Left: reg corr data / subsequent options */}
            <div className="flex-1 overflow-y-auto border-r border-fdc-border p-2 min-w-0">
              {mode === 'concurrent' && (() => {
                const rc = selectedRegCorr;
                if (!rc) return regCorrections.length > 0
                  ? <div className="text-fdc-muted text-xs italic text-center py-8">เลือกตัวแก้จาก dropdown ด้านบน</div>
                  : null;
                const fc = rc.data?.firingConditions || {};
                const shd = rc.data?.shd || {};
                const reg = rc.data?.registration || {};
                const src = rc.data?.source || {};
                const fac = rc.data?.factors || {};
                const srcMission = (missions || []).find(m => m.id === (rc.sourceMissionId || src.missionId));
                const adjQe = getRegistrationAdjQe(rc);
                const cas = getRegistrationCas(rc, null, srcMission);
                const aol = getRegistrationAol(rc, null, srcMission);
                const groups = [
                  { label: 'Registration', fields: [
                    ['REG #', reg.sequence != null ? String(reg.sequence) : null],
                    ['DATE', reg.dtg ? <DtgText value={reg.dtg} /> : null],
                    ['Target', src.targetNumber || null],
                    ['Firing Unit', fc.firingUnitCallSign || null],
                  ]},
                  { label: 'Weapon / Ammo', fields: [
                    ['Charge', fc.charge || null],
                    ['Weapon', fc.weaponType || null],
                    ['Fuze', formatFuzeLabel(fc.fuze) || null],
                    ['Battery MVV', fc.batteryMvv != null ? String(fc.batteryMvv) + ' m/s' : null],
                  ]},
                  { label: 'Chart Data', fields: [
                    ['AOL', aol != null && aol !== '' ? String(aol) + ' mils' : null],
                    ['Chart Rg', shd.range ? String(shd.range) + ' m' : null],
                    ['Chart Df', shd.df ? String(shd.df) + ' mils' : null],
                    ['SHD QE', shd.qe != null ? String(shd.qe) : null],
                    ['Adj QE', adjQe != null ? String(adjQe) : null],
                    ['CAS', cas != null && cas !== '' ? String(cas) : null],
                  ]},
                  { label: 'Correction Factors', fields: [
                    ['RK', fac.rk != null ? String(fac.rk) : null],
                    ['TK', fac.tk != null ? String(fac.tk) : null],
                    ['DK', fac.dk || null],
                  ]},
                ];
                return (
                  <div className="space-y-2">
                    {groups.map(({ label, fields }) => {
                      const visible = fields.filter(([, v]) => v != null);
                      if (visible.length === 0) return null;
                      return (
                        <div key={label}>
                          <div className="text-fdc-muted uppercase font-bold tracking-wide mb-0.5" style={{ fontSize: 'var(--font-size-micro)' }}>{label}</div>
                          <div className="grid grid-cols-2 gap-x-3 gap-y-1 p-1.5 border border-fdc-grid/30">
                            {visible.map(([lbl, val]) => (
                              <div key={lbl}>
                                <div className="text-fdc-muted" style={{ fontSize: 'var(--font-size-micro)' }}>{lbl}</div>
                                <div className="text-fdc-amber font-numeric font-bold" style={{ fontSize: 'var(--font-size-detail)' }}>{val}</div>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
              {mode === 'metVE' && (
                <div className="p-2 border border-fdc-amber/40 bg-fdc-amber/5">
                  <div className="text-fdc-amber uppercase font-bold tracking-widest mb-1" style={{ fontSize: 'var(--font-size-micro)', fontFamily: 'var(--font-family-heading)' }}>MET + VE INPUT SUMMARY</div>
                  <div className="grid gap-x-4 gap-y-1.5" style={{ gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr) minmax(0,1fr)' }}>
                    {[
                      {
                        title: 'FIRING UNIT',
                        accent: 'text-fdc-amber',
                        fields: [
                          ['UNIT', formatFiringUnitName(selectedBattery, '—')],
                          ['ALT BTRY', selectedBattery?.altitude != null ? `${selectedBattery.altitude} m` : '—'],
                          ['AVG MVV', getAvgMvv(selectedBattery) != null ? `${getAvgMvv(selectedBattery).toFixed(2)} m/s` : '—'],
                          ['CHG', metVeCharge || '—'],
                          ['PROP TEMP', metVePropellantTempF !== '' ? `${metVePropellantTempF} F` : '—'],
                        ],
                      },
                      {
                        title: 'TGT LIST',
                        accent: 'text-fdc-yellow',
                        fields: [
                          ['TGT', selectedGaugeMission ? missionDisplayName(selectedGaugeMission) : '—'],
                          ['FP', selectedGaugeFiringPoint ? (selectedGaugeFiringPoint.name || selectedGaugeFiringPoint.id) : '—'],
                          ['FP -> TGT RG', effectiveGaugeChtRg != null && effectiveGaugeChtRg !== '' ? `${effectiveGaugeChtRg} m` : '—'],
                          ['CAS', previewGaugeCas != null && previewGaugeCas !== '' ? String(previewGaugeCas) : '—'],
                          ['TGT ALT', selectedGaugeTargetAlt != null && selectedGaugeTargetAlt !== '' ? `${selectedGaugeTargetAlt} m` : '—'],
                        ],
                      },
                      {
                        title: 'MET / COMPUTE',
                        accent: 'text-fdc-lime',
                        fields: [
                          ['MET MSG', veMetMsg ? msgLabel(veMetMsg) : '—'],
                          ['LOC CORR', '0'],
                          ['BTRY ALT', selectedBattery?.altitude != null ? `${selectedBattery.altitude} m` : '—'],
                          ['MVV', getAvgMvv(selectedBattery) != null ? `${getAvgMvv(selectedBattery).toFixed(2)} m/s` : '—'],
                          ['READY', selectedBattery && selectedGaugeFiringPoint && selectedGaugeMission && veMetMsg ? 'YES' : '—'],
                        ],
                      },
                    ].map(section => (
                      <div key={section.title} className="min-w-0">
                        <div className={`${section.accent} uppercase font-bold tracking-widest mb-1`} style={{ fontSize: 'var(--font-size-micro)', fontFamily: 'var(--font-family-heading)' }}>{section.title}</div>
                        <div className="space-y-1">
                          {section.fields.map(([lbl, val]) => (
                            <div key={lbl} className="flex items-baseline justify-between gap-2 min-w-0">
                              <div className="text-fdc-muted uppercase font-bold flex-shrink-0" style={{ fontSize: 'var(--font-size-micro)' }}>{lbl}</div>
                              <div className={`${section.accent} font-numeric font-bold text-right truncate`} style={{ fontSize: 'var(--font-size-body)' }}>{val}</div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
	              )}
	              {mode === 'subsequent' && (
	                <div className="space-y-2">
		                  {selectedConcurrentRecord && selectedGaugeMission && selectedGaugeFiringPoint ? (
	                    <div className="grid grid-cols-2 gap-x-3 gap-y-1 p-1.5 border border-fdc-grid/30">
	                      {(() => {
	                        const concBatteryMvv = firstPresent(
	                          selectedConcurrentRecord.computeMeta?.batteryMvv,
	                          selectedConcurrentRecord.computeMeta?.regCorr?.data?.firingConditions?.batteryMvv,
	                          selectedConcurrentRecord.computeMeta?.regCorr?.data?.snapshot?.firingConditions?.batteryMvv,
	                          selectedConcurrentRecord.computeMeta?.regCorr?.data?.firingConditions?.batteryMvv
	                        );
	                        return [
	                        ['CONC DATE', <DtgText value={selectedConcurrentRecord.savedAt || selectedConcurrentRecord.metDtg} />],
	                        ['REG', selectedConcurrentRecord.regLabel],
	                        ['GAUGE CFF', missionDisplayName(selectedGaugeMission)],
	                        ['FP', selectedGaugeFiringPoint.name || selectedGaugeFiringPoint.id],
	                        ['MVV', concBatteryMvv != null && concBatteryMvv !== '' ? `${concBatteryMvv} m/s` : null],
	                        ['REG CHART RG', selectedConcurrentRecord.computeMeta?.regCorr?.data?.shd?.range ? `${selectedConcurrentRecord.computeMeta.regCorr.data.shd.range} m` : null],
	                        ['FP → GAUGE RG', effectiveGaugeChtRg != null && effectiveGaugeChtRg !== '' ? `${effectiveGaugeChtRg} m` : null],
	                        ['CFF UNIT ALT', selectedGaugeFiringUnit?.altitude != null ? `${selectedGaugeFiringUnit.altitude} m` : null],
	                        ['CFF TGT ALT', selectedGaugeTargetAlt != null && selectedGaugeTargetAlt !== '' ? `${selectedGaugeTargetAlt} m` : null],
	                        ['POS DF', selectedConcurrentRecord.concurrentMetValues?.posDfCorr?.display || selectedConcurrentRecord.computeMeta?.concurrentMetValues?.posDfCorr?.display],
	                        ['POS VE', selectedConcurrentRecord.concurrentMetValues?.posVe?.display || selectedConcurrentRecord.computeMeta?.concurrentMetValues?.posVe?.display],
	                        ['POS FZ', selectedConcurrentRecord.concurrentMetValues?.posFuzeCorr?.display || selectedConcurrentRecord.computeMeta?.concurrentMetValues?.posFuzeCorr?.display],
	                      ];
	                      })().filter(([, value]) => value != null && value !== '').map(([label, value]) => (
	                        <div key={label}>
                          <div className="text-fdc-muted" style={{ fontSize: 'var(--font-size-micro)' }}>{label}</div>
                          <div className="text-sky-200 font-numeric font-bold" style={{ fontSize: 'var(--font-size-detail)' }}>{value}</div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="flex min-h-[160px] items-center justify-center border border-sky-400/25 bg-sky-400/5 px-4 py-8 text-center">
                      <div className="space-y-1">
                        <div className="font-black uppercase tracking-widest text-sky-300" style={{ fontSize: 'var(--font-size-label)', fontFamily: 'var(--font-family-heading)' }}>
                          รอเลือกข้อมูล SUBSEQUENT MET
                        </div>
                        <div className="text-fdc-muted" style={{ fontSize: 'var(--font-size-micro)' }}>
                          เลือก `CONCURRENT MET`, `GAUGE POINT CFF` และ `FP` ด้านบนให้ครบก่อนแสดงผลการคำนวณ
                        </div>
                        <div className="font-numeric font-bold text-sky-200" style={{ fontSize: 'var(--font-size-label)' }}>
                          CONC: {selectedConcurrentRecord ? 'READY' : '—'} | CFF: {selectedGaugeMission ? 'READY' : '—'} | FP: {selectedGaugeFiringPoint ? 'READY' : '—'}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Right: DA3677Detail */}
            <div className="flex-1 min-h-0 overflow-hidden p-2">
              {(mode === 'concurrent' ? concMetMsg : veMetMsg) ? (
                <DA3677Detail metMessage={mode === 'concurrent' ? concMetMsg : veMetMsg} />
              ) : (
                <div className="text-fdc-muted text-xs text-center py-8 px-2">
                  เลือก Met Message จาก dropdown ด้านบน<br />
                  <span className="text-fdc-muted/60">เพื่อดูรายละเอียด DA Form 3677</span>
                </div>
              )}
            </div>
          </div>
          )}

          {/* Shared footer — full-width compute button */}
          {computeResult && computeMeta && canShowComputedOutput ? (
            <div
              className="pointer-events-none fixed left-[-10000px] top-0 h-px w-px overflow-hidden opacity-0"
              aria-hidden="true"
            >
              <DA4200Sheet
                computeResult={computeResult}
                regCorr={computeMeta?.regCorr}
                metData={computeMeta?.metData}
                mode={computeMeta?.mode}
                avgMvv={computeMeta?.avgMvv}
                targetAlt={computeMeta?.targetAlt}
                gunAlt={computeMeta?.gunAlt}
                computeMeta={computeMeta}
                onConcurrentValuesChange={handleConcurrentValuesChange}
                onTotalCorrectionsChange={handleTotalCorrectionsChange}
              />
            </div>
          ) : null}
          <div className="flex-shrink-0 border-t border-fdc-border px-2 py-1.5">
            <button
              className={`w-full text-xs py-1.5 font-bold tracking-widest border transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
                mode === 'concurrent' ? 'btn-primary' : mode === 'subsequent' ? 'bg-sky-400/15 border-sky-400/70 text-sky-300 hover:bg-sky-400/25' : 'bg-fdc-amber/20 border-fdc-amber text-fdc-amber hover:bg-fdc-amber/30'
              }`}
              style={{ fontFamily: 'var(--font-family-heading)' }}
              onClick={handleCompute}
              disabled={computing || saving || pendingAutoSaveMode || !canCompute}
            >
              {computing
                ? 'Computing'
                : saving || pendingAutoSaveMode
                  ? 'Saving'
                  : 'Compute'}
            </button>
          </div>
        </div>
      ) : (
        // ─── STATE A + STATE C: original layout ─────────────────────────────
        <>
          {/* LEFT: mode picker (A) or record+DA4200 (C) */}
          <div className="flex-1 flex flex-col min-h-0 min-w-0"
            style={{ boxShadow: panelBoxShadow, backgroundColor: panelBgTint, transition: 'background-color 0.3s, box-shadow 0.3s' }}>
            <div className="flex-shrink-0" style={{ height: '2px', backgroundColor: panelAccentColor, transition: 'background-color 0.3s' }} />
            <div className="flex-1 overflow-y-auto min-h-0">

              {/* STATE A */}
              {mode === null && !activeRecord && (
                <div className="flex flex-col items-center justify-center h-full gap-6 px-6">
                  <div className="text-center">
                    <div className="text-fdc-yellow font-bold tracking-widest"
                      style={{ fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-value)' }}>
                      MET CORRECTION
                    </div>
                    <div className="text-fdc-muted mt-1 text-xs">เลือกโหมดการคำนวณ</div>
                  </div>
                  <div className="grid grid-cols-3 gap-4 w-full max-w-2xl">
                    <button
                      className="flex flex-col items-center justify-center gap-2 py-8 border-2 border-fdc-lime/70 bg-fdc-lime/15 text-fdc-lime hover:bg-fdc-lime/25 hover:border-fdc-lime transition-all active:scale-95"
                      style={{ boxShadow: '0 0 18px rgba(122,154,58,0.18)' }}
                      onClick={() => selectMode('concurrent')}
                    >
                      <div className="font-bold tracking-widest text-center"
                        style={{ fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-detail)' }}>
                        CONCURRENT<br />MET
                      </div>
                      <div className="text-fdc-lime/70 text-center" style={{ fontSize: 'var(--font-size-micro)' }}>
                        Isolate position constants<br />จาก Precision Registration
                      </div>
                    </button>
                    <button
                      className="flex flex-col items-center justify-center gap-2 py-8 border-2 border-fdc-amber/70 bg-fdc-amber/15 text-fdc-amber hover:bg-fdc-amber/25 hover:border-fdc-amber transition-all active:scale-95"
                      style={{ boxShadow: '0 0 18px rgba(224,176,48,0.18)' }}
                      onClick={() => selectMode('metVE')}
                    >
                      <div className="font-bold tracking-widest"
                        style={{ fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-detail)' }}>
                        MET + VE
                      </div>
                      <div className="text-fdc-amber/70 text-center" style={{ fontSize: 'var(--font-size-micro)' }}>
                        Met corrections รวม<br />Velocity Error จาก MVV
                      </div>
                    </button>
                    <button
                      className="flex flex-col items-center justify-center gap-2 py-8 border-2 border-sky-400/70 bg-sky-400/15 text-sky-300 hover:bg-sky-400/25 hover:border-sky-300 transition-all active:scale-95"
                      style={{ boxShadow: '0 0 18px rgba(56,189,248,0.18)' }}
                      onClick={() => selectMode('subsequent')}
                    >
                      <div className="font-bold tracking-widest text-center"
                        style={{ fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-detail)' }}>
                        SUBSEQUENT<br />MET
                      </div>
                      <div className="text-sky-200/70 text-center" style={{ fontSize: 'var(--font-size-micro)' }}>
                        Subsequent correction<br />จากข่าว MET ใหม่
                      </div>
                    </button>
                  </div>
                </div>
              )}

              {/* STATE C: viewing a saved record */}
              {activeRecord && (
                <div className="p-2 flex flex-col gap-2 h-full">
                  <div className="border-b border-fdc-border p-2 flex-shrink-0">
                    <div className="flex items-start justify-between gap-2 mb-1">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`font-bold tracking-widest ${
                            activeRecord.mode === 'concurrent'
                              ? 'text-fdc-lime'
                              : activeRecord.mode === 'subsequent'
                                ? 'text-sky-300'
                                : 'text-fdc-amber'
                          }`}
                            style={{ fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-label)' }}>
                            {activeRecord.mode === 'concurrent'
                              ? 'CONC MET'
                              : activeRecord.mode === 'subsequent'
                                ? 'SUBSEQUENT MET'
                                : 'MET + VE'}
                          </span>
                          <span className="text-fdc-amber font-numeric font-bold" style={{ fontSize: 'var(--font-size-value)' }}>
                            <DtgText value={activeRecord.savedAt || activeRecord.metDtg} />
                          </span>
                          <span className="text-fdc-muted/60 font-numeric" style={{ fontSize: 'var(--font-size-micro)' }}>
                            <DtgText value={activeRecord.savedAt} />
                          </span>
                        </div>
                      </div>
                      <div className="flex-shrink-0">{sheetToolbar}</div>
                    </div>
                    {activeRecord.regLabel && activeRecord.mode !== 'subsequent' && (
                      <div className="text-fdc-muted" style={{ fontSize: 'var(--font-size-micro)' }}>REG: {activeRecord.regLabel}</div>
                    )}
                    {activeRecord.mode === 'concurrent' && (
                      <div className="text-fdc-muted font-numeric truncate" style={{ fontSize: 'var(--font-size-detail)' }}>
                        <span className="text-fdc-yellow font-bold">ตัวแก้:</span>{' '}
                        <span className="text-fdc-amber font-bold">{regCorrectionInline(toolbarRegCorr, toolbarInlineMeta)}</span>
                      </div>
                    )}
                    {concurrentDataSummary && (
                      <div className="mt-1 flex items-center gap-3 min-w-0 overflow-hidden whitespace-nowrap">
                        <span className="text-sky-300 font-bold tracking-widest flex-shrink-0"
                          style={{ fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-micro)' }}>
                          CONCURRENT MET DATA
                        </span>
                        <span className="text-fdc-muted font-bold" style={{ fontSize: 'var(--font-size-micro)' }}>POS DF CORR</span>
                        <span className="text-fdc-text font-numeric font-bold" style={{ fontSize: 'var(--font-size-body)' }}>{concurrentDataSummary.posDfCorr}</span>
                        <span className="text-fdc-muted/50">|</span>
                        <span className="text-fdc-muted font-bold" style={{ fontSize: 'var(--font-size-micro)' }}>POS VE</span>
                        <span className="text-fdc-text font-numeric font-bold" style={{ fontSize: 'var(--font-size-body)' }}>
                          {concurrentDataSummary.posVe === '—' ? '—' : `${concurrentDataSummary.posVe} m/s`}
                        </span>
                        <span className="text-fdc-muted/50">|</span>
                        <span className="text-fdc-muted font-bold" style={{ fontSize: 'var(--font-size-micro)' }}>POS FUZE CORR</span>
                        <span className="text-fdc-text font-numeric font-bold" style={{ fontSize: 'var(--font-size-body)' }}>
                          {concurrentDataSummary.posFuzeCorr === '—' ? '—' : `${concurrentDataSummary.posFuzeCorr} s`}
                        </span>
                      </div>
                    )}
                    {activeRecord.batteryName && activeRecord.mode !== 'subsequent' && (
                      <div className="text-fdc-muted" style={{ fontSize: 'var(--font-size-micro)' }}>
                        {activeRecord.batteryName}
                        {activeRecord.avgMvv != null && (
                          <span className="text-fdc-lime ml-1">MVV {activeRecord.avgMvv.toFixed(2)} m/s</span>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="flex-1" style={{ minHeight: '300px' }}>
                    <DA4200Sheet
                      computeResult={displayResult}
                      regCorr={displayMeta?.regCorr}
                      metData={displayMeta?.metData}
                      mode={displayMeta?.mode}
                      avgMvv={displayMeta?.avgMvv}
                      targetAlt={displayMeta?.targetAlt}
                      gunAlt={displayMeta?.gunAlt}
                      computeMeta={displayMeta}
                      onConcurrentValuesChange={handleConcurrentValuesChange}
                      onTotalCorrectionsChange={handleTotalCorrectionsChange}
                    />
                  </div>
                </div>
              )}

            </div>
            <div className="flex-shrink-0 border-t border-fdc-border px-2 py-1.5 flex gap-1.5">
              {activeRecord && (displayResult && displayMeta) && (
                <button
                  className="flex-1 text-xs py-1.5 font-bold tracking-widest border transition-all bg-fdc-lime/10 border-fdc-lime/60 text-fdc-lime hover:bg-fdc-lime/20 disabled:opacity-40"
                  style={{ fontFamily: 'var(--font-family-heading)' }}
                  onClick={handleSaveRecord}
                  disabled={saving || !displayResult || !displayMeta}
                >
                  {activeRecord.mode === 'concurrent' ? 'บันทึกค่า CONC MET ลง Record' : 'บันทึกการแก้ไข'}
                </button>
              )}
            </div>
          </div>

          {/* RIGHT: Met Message list + detail */}
          <div className="w-72 flex-shrink-0 flex flex-col min-h-0 border border-fdc-border bg-fdc-panel/10">
            <div className="flex items-center justify-between px-2 py-1.5 border-b border-fdc-border flex-shrink-0 bg-fdc-dark/60">
              <span className="text-fdc-yellow font-bold tracking-widest" style={{ fontFamily: 'var(--font-family-heading)', fontSize: 'var(--font-size-label)' }}>
                MET MESSAGES
              </span>
              <button
                className="text-xs text-fdc-lime hover:text-fdc-amber border border-fdc-olive/50 hover:border-fdc-amber/50 px-1.5 py-0.5 transition-colors font-bold"
                onClick={handleAddMetMessage}
              >
                + เพิ่ม
              </button>
            </div>
            <div className="overflow-hidden flex-shrink-0" style={{ maxHeight: '200px', borderBottom: '1px solid rgba(74,99,32,0.3)' }}>
              {loadingMet && <div className="text-fdc-muted text-xs text-center py-3">กำลังโหลด...</div>}
              {!loadingMet && metMessages.length === 0 && (
                <div className="text-fdc-muted text-xs text-center py-4 px-2">
                  ยังไม่มี Met Message<br />
                  <span className="text-fdc-muted/60">กด "+ เพิ่ม" เพื่อบันทึก DA Form 3677</span>
                </div>
              )}
              {metMessages.map(msg => {
                const isViewing = viewingMsg?.id === msg.id;
                const d = msg.metData || {};
                const groups = buildMetGroups(d);
                const parsed = parseMetGroups(groups);
                const lineZone = (d.zones || []).find(z => String(z.lineNumber).padStart(2, '0') === parsed.lineNumber) || {};
                const [lineFirst, lineSecond] = packedLineGroups({ ...lineZone, lineNumber: parsed.lineNumber });
                const createdLabel = formatMetMessageTime(msg);
                return (
                  <div key={msg.id}
                    className={`w-full flex items-stretch gap-1 px-2 py-1.5 border-b border-fdc-grid/20 transition-colors ${
                      isViewing ? 'bg-fdc-olive/20 border-l-2 border-l-fdc-lime' : 'hover:bg-fdc-panel/40'
                    }`}
                  >
                    <button className="flex-1 min-w-0 text-left"
                      onClick={() => setViewingMsg(isViewing ? null : msg)}>
                      <div className="text-fdc-amber font-numeric font-bold truncate" style={{ fontSize: 'var(--font-size-detail)' }}>
                        {createdLabel || `MSG-${msg.id?.slice(0, 6)}`}
                      </div>
                      <div className="text-fdc-muted truncate" style={{ fontSize: 'var(--font-size-micro)' }}>
                        {parsed.areaUnit} · G{Number(parsed.lineNumber) + 5} · {lineFirst} {lineSecond}
                      </div>
                    </button>
                    <button
                      className="flex-shrink-0 self-center border border-red-500/60 bg-red-950/30 text-red-300 hover:bg-red-900/50 hover:text-red-100 px-2 py-1 font-bold transition-colors"
                      style={{ fontSize: 'var(--font-size-detail)' }}
                      onClick={() => handleDeleteMetMessage(msg)}
                      title="ลบข่าว"
                    >
                      ลบ
                    </button>
                  </div>
                );
              })}
            </div>
            <div className="flex-1 min-h-0 overflow-hidden p-2">
              {viewingMsg ? (
                <div className="h-full flex flex-col min-h-0">
                  <div className="flex justify-end mb-1 flex-shrink-0">
                    <button
                      className="text-xs text-fdc-amber hover:text-fdc-lime border border-fdc-amber/50 hover:border-fdc-lime/60 px-2 py-0.5 transition-colors font-bold"
                      onClick={() => { setEditingMsg(viewingMsg); setShowAddModal(true); }}
                    >
                      แก้ไข
                    </button>
                  </div>
                  <div className="flex-1 min-h-0 overflow-hidden">
                    <DA3677Detail metMessage={viewingMsg} />
                  </div>
                </div>
              ) : (
                <div className="text-fdc-muted text-xs text-center py-6 px-2">
                  เลือก Met Message ด้านบน<br />
                  <span className="text-fdc-muted/60">เพื่อดูรายละเอียด DA Form 3677</span>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      <AddMetMessageModal
        open={showAddModal}
        editingMessage={editingMsg}
        onClose={() => { setShowAddModal(false); setEditingMsg(null); }}
        onSaved={async (saved) => {
          await fetchMet();
          if (saved?.id) setViewingMsg(saved);
          setEditingMsg(null);
        }}
      />
    </div>
  );
}
