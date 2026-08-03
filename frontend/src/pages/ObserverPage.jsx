import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Menu, X } from 'lucide-react';
import CFFForm from '../components/CFF/CFFForm';
import { ScenarioProvider, useScenario } from '../context/ScenarioContext';
import { useAuth } from '../context/AuthContext';
import api from '../utils/api';
import {
  MISSION_STATUS,
  WARNING_ORDERS,
  formatCircledNumber,
  formatFuzeLabel,
  formatWarningOrderAbbr,
  missionDisplayName,
} from '../utils/military';

const EMPTY_ROUND_DRAFT = {
  fireType: 'ปรับการยิง',
  correctionDeflection: '',
  correctionRangeSide: '',
  correctionRange: '',
  correctionBurst: '',
  correctionBurstDirection: 'สูงขึ้น',
  shell: 'รบ.',
  fuze: 'Q',
  count: '1',
  roundLabel: '',
};

const OBS_RECORD_TYPE_OPTIONS = ['ปรับการยิง', 'ยิงซ้ำ', 'ยิงหาผล'];
const OBS_SHELL_OPTIONS = ['รบ.', 'ควัน'];
const OBS_FUZE_OPTIONS = ['Q', 'VT', 'TIME'];
const OBS_DEFLECTION_OPTIONS = ['ซ้าย', 'ขวา', 'ไม่แก้'];
const OBS_RANGE_OPTIONS = ['เพิ่ม', 'ลด'];
const OBS_BURST_OPTIONS = ['สูงขึ้น', 'ต่ำลง'];

function text(value, fallback = '-') {
  if (value === undefined || value === null || value === '') return fallback;
  return String(value);
}

function numberOrNull(value) {
  if (value === '' || value == null) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function positiveInteger(value, fallback = 1) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(1, Math.floor(parsed));
}

function nextOptionValue(options, value, fallback = options[0]) {
  const current = options.includes(value) ? value : fallback;
  const index = options.indexOf(current);
  return options[(index + 1) % options.length];
}

function parseDirectionCorrection(value) {
  const raw = String(value || '').trim();
  if (!raw) return { side: '', value: '' };
  if (raw === 'ไม่แก้') return { side: 'ไม่แก้', value: '' };
  const match = raw.match(/^(ซ้าย|ขวา)\s*(-?\d+(?:\.\d+)?)?/);
  return {
    side: match?.[1] || '',
    value: match?.[2] || '',
  };
}

function composeDirectionCorrection(side, value) {
  if (side === 'ไม่แก้') return 'ไม่แก้';
  const normalizedSide = side === 'ขวา' ? 'ขวา' : 'ซ้าย';
  const raw = String(value ?? '').trim();
  return raw ? `${normalizedSide} ${raw}` : normalizedSide;
}

function getBurstCorrectionDirection(value) {
  if (String(value || '').trim().startsWith('ต่ำลง')) return 'ต่ำลง';
  return 'สูงขึ้น';
}

function parseBurstCorrection(value) {
  const raw = String(value || '').trim();
  const match = raw.match(/^(สูงขึ้น|ต่ำลง)\s*(-?\d+(?:\.\d+)?)?/);
  if (!match) return { direction: getBurstCorrectionDirection(raw), value: '' };
  return { direction: match[1], value: match[2] || '' };
}

function composeBurstCorrection(direction, value) {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  return `${direction || 'สูงขึ้น'} ${raw}`;
}

function formatGridPart(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return '----';
  return String(Math.round(parsed)).padStart(4, '0').slice(-4);
}

function formatGrid(easting, northing) {
  if (easting == null || northing == null) return '---- ----';
  return `${formatGridPart(easting)} ${formatGridPart(northing)}`;
}

function getStatusLabel(status) {
  const meta = MISSION_STATUS[String(status || '').toUpperCase()];
  return meta?.en || String(status || 'PENDING').toUpperCase();
}

function getStatusTone(status) {
  const key = String(status || '').toUpperCase();
  if (key === 'END_OF_MISSION') return 'border-lime-300/70 bg-lime-300/10 text-lime-200';
  if (key === 'FIRE_ORDER_ISSUED') return 'border-fdc-yellow/70 bg-fdc-yellow/10 text-fdc-yellow';
  if (key === 'CANCELLED') return 'border-red-400/70 bg-red-500/10 text-red-200';
  return 'border-fdc-border bg-black/25 text-fdc-text';
}

function getWarningOrderTone(warningOrder) {
  const key = String(warningOrder || '').trim().toUpperCase();
  if (key === 'ADJUST FIRE') return 'border-fdc-yellow bg-fdc-yellow text-black';
  if (key === 'FIRE FOR EFFECT') return 'border-lime-300 bg-lime-300 text-black';
  if (key.includes('SUPPRESSION')) return 'border-red-400 bg-red-500/20 text-red-100';
  if (key.includes('SMOKE')) return 'border-fdc-amber bg-fdc-amber/20 text-fdc-amber';
  return 'border-fdc-olive bg-fdc-olive/30 text-lime-100';
}

function getLocationMethodLabel(cff = {}) {
  const method = String(cff.locMethod || 'grid').trim().toLowerCase();
  if (method === 'polar') return 'POLAR';
  if (method === 'shift') return 'SHIFT';
  if (method === 'target-number') return 'TARGET NUMBER';
  return 'GRID';
}

function getMissionTargetNumber(mission) {
  return mission?.targetNumber || mission?.cff?.targetNumber || missionDisplayName(mission);
}

function getMissionObserverId(mission) {
  return mission?.cff?.observerId || mission?.cff?.observer?.id || '';
}

function getMappedObserverId(mapping) {
  return mapping?.observerId || mapping?.observer?.id || '';
}

function isMissionOwnedByMappedObserver(mission, mapping) {
  const missionObserverId = getMissionObserverId(mission);
  const mappedObserverId = getMappedObserverId(mapping);
  return Boolean(missionObserverId && mappedObserverId && String(missionObserverId) === String(mappedObserverId));
}

function getLocationGrid(mission) {
  const cff = mission?.cff || {};
  const method = String(cff.locMethod || 'grid').trim().toLowerCase();
  const gridEasting = cff.gridEasting ?? cff.targetEasting;
  const gridNorthing = cff.gridNorthing ?? cff.targetNorthing;
  const gridAltitude = cff.gridAltitude ?? cff.targetAltitude;

  if (method === 'polar') {
    return {
      line3: [
        { label: 'DIR', value: cff.polarDir, mono: true },
        { label: 'RG', value: cff.polarDist, mono: true },
        { label: 'VERT', value: `${text(cff.polarUD || 'U')} ${text(cff.polarUDVal)}`, mono: true },
      ],
      line31: [],
    };
  }

  if (method === 'shift') {
    const shiftDir = cff.shiftObserverDir ?? cff.shiftDir;
    return {
      line3: [
        { label: 'KNPT', value: cff.shiftKP || cff.shiftKnownPointId },
        { label: 'DIR', value: shiftDir, mono: true },
      ],
      line31: [
        { label: 'L/R', value: `${text(cff.shiftLR)} ${text(cff.shiftLRVal)}`, mono: true },
        { label: 'ADD/DROP', value: `${text(cff.shiftPlusMinus)} ${text(cff.shiftRangeVal)}`, mono: true },
        { label: 'U/D', value: `${text(cff.shiftUD)} ${text(cff.shiftUDVal)}`, mono: true },
      ],
    };
  }

  if (method === 'target-number') {
    return {
      line3: [
        { label: 'TGT', value: cff.targetNumber || mission?.targetNumber },
      ],
      line31: [],
    };
  }

  return {
    line3: [
      { label: 'GRID', value: formatGrid(gridEasting, gridNorthing), mono: true },
      { label: 'ALT', value: gridAltitude, mono: true },
    ],
    line31: [],
  };
}

function buildRoundDraft(round = null) {
  if (!round) return { ...EMPTY_ROUND_DRAFT };
  const corrections = round.corrections || {};
  const ammo = round.ammo || {};
  return {
    fireType: corrections.fireType || EMPTY_ROUND_DRAFT.fireType,
    correctionDeflection: corrections.correctionDeflection == null ? '' : String(corrections.correctionDeflection),
    correctionRangeSide: corrections.correctionRangeSide || '',
    correctionRange: corrections.correctionRange == null ? '' : String(corrections.correctionRange),
    correctionBurst: corrections.correctionBurst || '',
    correctionBurstDirection: corrections.correctionBurstDirection || EMPTY_ROUND_DRAFT.correctionBurstDirection,
    shell: ammo.shell || EMPTY_ROUND_DRAFT.shell,
    fuze: ammo.fuze || EMPTY_ROUND_DRAFT.fuze,
    count: ammo.count == null ? EMPTY_ROUND_DRAFT.count : String(ammo.count),
    roundLabel: ammo.roundLabel || corrections.roundLabel || String(round.roundSeq || ''),
  };
}

function buildRoundPayload(draft, existingRound = null) {
  const correctionRange = numberOrNull(draft.correctionRange);
  const count = positiveInteger(draft.count, 1);
  const roundStart = getRoundStartFromLabel(draft.roundLabel, 1);
  const roundLabel = formatRoundLabelRange(roundStart, count);
  const hasCorrectionRange = Boolean(draft.correctionRangeSide && Number.isFinite(correctionRange));
  return {
    corrections: {
      ...(existingRound?.corrections || {}),
      recordKind: existingRound?.corrections?.recordKind || 'correction',
      fireType: draft.fireType || 'ปรับการยิง',
      correctionDeflection: draft.correctionDeflection || null,
      correctionRangeSide: hasCorrectionRange ? draft.correctionRangeSide : null,
      correctionRange: hasCorrectionRange ? correctionRange : null,
      correctionBurst: draft.correctionBurst || null,
      correctionBurstDirection: draft.correctionBurst ? (draft.correctionBurstDirection || 'สูงขึ้น') : null,
      roundLabel,
    },
    computed: existingRound?.computed || null,
    ammo: {
      ...(existingRound?.ammo || {}),
      count,
      shell: draft.shell || null,
      fuze: draft.fuze || null,
      roundLabel,
    },
  };
}

function getRoundLabel(round) {
  return round?.ammo?.roundLabel || round?.corrections?.roundLabel || round?.roundSeq || '-';
}

function getRoundCount(round) {
  return positiveInteger(round?.ammo?.count, 1);
}

function parseRoundLabelNumbers(value) {
  return (String(value || '').match(/\d+/g) || [])
    .map((item) => Number(item))
    .filter((item) => Number.isFinite(item));
}

function getRoundStartFromLabel(value, fallback = 1) {
  const numbers = parseRoundLabelNumbers(value);
  return numbers.length ? numbers[0] : fallback;
}

function getRoundEndFromLabel(value, count = 1, fallback = 1) {
  const numbers = parseRoundLabelNumbers(value);
  if (numbers.length > 1) return numbers[numbers.length - 1];
  const start = numbers.length ? numbers[0] : fallback;
  return start + positiveInteger(count, 1) - 1;
}

function formatRoundLabelRange(start, count = 1) {
  const first = positiveInteger(start, 1);
  const total = positiveInteger(count, 1);
  if (total <= 1) return String(first);
  return Array.from({ length: total }, (_, index) => String(first + index)).join(' - ');
}

function getRoundDisplayLabel(round) {
  const label = getRoundLabel(round);
  const numbers = parseRoundLabelNumbers(label);
  if (numbers.length > 1) return numbers.join(' - ');
  const start = getRoundStartFromLabel(label, positiveInteger(round?.roundSeq, 1));
  return formatRoundLabelRange(start, getRoundCount(round));
}

function getRoundEnd(round) {
  const label = getRoundLabel(round);
  const startFallback = positiveInteger(round?.roundSeq, 1);
  return getRoundEndFromLabel(label, getRoundCount(round), startFallback);
}

function getNextRoundStart(rounds = []) {
  if (!rounds.length) return 2;
  const lastEnd = rounds.reduce((max, round) => Math.max(max, getRoundEnd(round)), 1);
  return lastEnd + 1;
}

function formatCorrectionDisplay(direction, value) {
  const side = String(direction || '').trim();
  const amount = String(value ?? '').trim();
  if (!side && !amount) return '-';
  if (side === 'ไม่แก้') return 'ไม่แก้';
  return [side, amount].filter(Boolean).join(' ');
}

function getDeflectionDisplay(value) {
  const parsed = parseDirectionCorrection(value);
  return formatCorrectionDisplay(parsed.side, parsed.value);
}

function getRangeDisplay(round) {
  const corrections = round?.corrections || {};
  return formatCorrectionDisplay(corrections.correctionRangeSide, corrections.correctionRange);
}

function getBurstDisplay(round) {
  const corrections = round?.corrections || {};
  const rawBurst = String(corrections.correctionBurst || '').trim();
  const hasBurstValue = Boolean(rawBurst && rawBurst !== '-' && rawBurst !== '—');
  if (!hasBurstValue && !corrections.correctionBurstDirection) return '-';
  const parsed = parseBurstCorrection(rawBurst);
  const direction = corrections.correctionBurstDirection || parsed.direction;
  const amount = parsed.value || (/^-?\d+(?:\.\d+)?$/.test(rawBurst) ? rawBurst : '');
  return formatCorrectionDisplay(direction, amount);
}

function formatObserverShellLabel(value) {
  const raw = text(value);
  return raw === '-' ? raw : raw.replace(/\.$/, '');
}

function getRoundAmmoLabel(round) {
  return `${formatObserverShellLabel(round?.ammo?.shell)}/${formatFuzeLabel(round?.ammo?.fuze) || '-'}`;
}

function ObserverShell({ title, subtitle, children, onClose, size = 'md', placement = 'bottom' }) {
  const width = size === 'xl' ? 'max-w-5xl' : 'max-w-md';
  const placementClass = placement === 'center' ? 'items-center' : 'items-end sm:items-center';
  return (
    <div className={`fixed inset-0 z-50 flex ${placementClass} justify-center bg-black/80 p-3`}>
      <section className={`flex max-h-[92dvh] w-full ${width} min-w-0 flex-col border border-fdc-olive bg-fdc-dark shadow-2xl shadow-black/80`}>
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-fdc-border px-4 py-3">
          <div className="min-w-0">
            <h2 className="text-h3 font-bold text-fdc-yellow">{title}</h2>
            {subtitle ? <div className="mt-1 text-detail text-fdc-muted">{subtitle}</div> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 shrink-0 border border-fdc-border px-4 text-button font-bold text-fdc-text transition-colors active:bg-fdc-olive/30"
          >
            ปิด
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
      </section>
    </div>
  );
}

function SummaryGridLine({ children, columns = 1, className = '' }) {
  const columnClass = columns === 3 ? 'grid-cols-3' : columns === 2 ? 'grid-cols-2' : 'grid-cols-1';
  return (
    <div className={`grid min-w-0 ${columnClass} items-stretch gap-x-2 gap-y-2 border-b border-fdc-border/60 py-2.5 last:border-b-0 ${className}`}>
      {children}
    </div>
  );
}

function SummaryGridCell({ label, value, children, mono = false, className = '' }) {
  return (
    <div className={`flex min-h-[3.5rem] min-w-0 flex-col items-center justify-center border-l border-fdc-border/50 px-2 text-center first:border-l-0 ${className}`}>
      <div className="break-words text-center text-label font-bold uppercase leading-tight text-fdc-muted">{label}</div>
      <div className={`mt-1 min-w-0 break-words text-center text-value font-bold leading-snug text-fdc-text ${mono ? 'font-numeric' : ''}`}>
        {children ?? text(value)}
      </div>
    </div>
  );
}

function SummaryInlineCell({ label, value, accessory = null, mono = false, className = '' }) {
  return (
    <div className={`flex min-h-[3.5rem] min-w-0 items-center justify-center border-l border-fdc-border/50 px-2 text-center first:border-l-0 ${className}`}>
      <div className="flex min-w-0 flex-wrap items-center justify-center gap-x-2 gap-y-1">
        <span className="min-w-0 break-words text-h3 font-bold leading-tight text-fdc-yellow">
          <span className="text-label font-bold uppercase text-fdc-muted">{label} : </span>
          <span className={mono ? 'font-numeric' : ''}>{text(value)}</span>
        </span>
        {accessory}
      </div>
    </div>
  );
}

function SummaryValueOnlyCell({ value, mono = false, className = '', ariaLabel }) {
  return (
    <div
      className={`flex min-h-[3.5rem] min-w-0 items-center justify-center border-l border-fdc-border/50 px-2 text-center first:border-l-0 ${className}`}
      aria-label={ariaLabel}
    >
      <div className={`min-w-0 break-words text-center text-h3 font-bold leading-snug text-fdc-yellow ${mono ? 'font-numeric' : ''}`}>
        {text(value)}
      </div>
    </div>
  );
}

function TextInput({ label, value, onChange, type = 'text' }) {
  return (
    <label className="block">
      <span className="field-label">{label}</span>
      <input
        className="input-field min-h-11 text-input"
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

function RecordField({ label, children, className = '' }) {
  return (
    <label className={`min-w-0 ${className}`}>
      <span className="mb-1 block text-label font-bold text-fdc-muted">{label}</span>
      {children}
    </label>
  );
}

function getRecordToggleTone(value) {
  const key = String(value || '').trim();
  if (key === 'ไม่แก้') return 'border-lime-300/70 bg-lime-300/15 text-lime-100 active:bg-lime-300/25';
  if (key === 'ซ้าย' || key === 'สูงขึ้น') return 'border-sky-300/70 bg-sky-400/15 text-sky-100 active:bg-sky-400/25';
  if (key === 'ขวา' || key === 'เพิ่ม') return 'border-fdc-yellow/80 bg-fdc-yellow/15 text-fdc-yellow active:bg-fdc-yellow/25';
  if (key === 'ลด' || key === 'ต่ำลง') return 'border-red-400/70 bg-red-500/15 text-red-100 active:bg-red-500/25';
  if (key === 'ยิงซ้ำ') return 'border-fdc-amber/70 bg-fdc-amber/15 text-fdc-amber active:bg-fdc-amber/25';
  if (key === 'ยิงหาผล') return 'border-lime-300/70 bg-lime-300/15 text-lime-100 active:bg-lime-300/25';
  return 'border-fdc-olive/70 bg-fdc-olive/15 text-lime-200 active:bg-fdc-olive/30';
}

function CycleControl({ value, options, onChange, disabled = false, className = '', ariaLabel, tone = null }) {
  const display = options.includes(value) ? value : options[0];
  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={ariaLabel}
      onClick={() => onChange(nextOptionValue(options, display))}
      className={`flex min-h-12 w-full items-center justify-center border px-3 text-center text-button font-bold transition-colors disabled:opacity-50 ${tone || getRecordToggleTone(display)} ${className}`}
    >
      {display}
    </button>
  );
}

function RecordInput({ value, onChange, disabled = false, readOnly = false, type = 'text', ariaLabel, className = '' }) {
  return (
    <input
      aria-label={ariaLabel}
      className={`input-field min-h-11 text-input ${className}`}
      type={type}
      value={value}
      disabled={disabled}
      readOnly={readOnly}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

function RecordSelect({ value, options, onChange, disabled = false, ariaLabel }) {
  return (
    <select
      aria-label={ariaLabel}
      className="select-field min-h-11 text-input"
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
    >
      {options.map((option) => {
        const item = typeof option === 'string' ? { value: option, label: option } : option;
        return <option key={item.value} value={item.value}>{item.label}</option>;
      })}
    </select>
  );
}

function ReadOnlyRecordValue({ label, value, mono = false }) {
  return (
    <div className="flex min-h-12 min-w-0 items-center justify-between gap-3 border border-fdc-border bg-black/30 px-3">
      <span className="shrink-0 text-label font-bold text-fdc-muted">{label}</span>
      <span className={`min-w-0 truncate text-right text-value font-bold text-fdc-yellow ${mono ? 'font-numeric' : ''}`}>{text(value)}</span>
    </div>
  );
}

function CountStepper({ value, onChange, disabled = false }) {
  const count = positiveInteger(value, 1);
  function adjust(delta) {
    onChange(String(Math.max(1, count + delta)));
  }
  return (
    <div className="grid min-w-0 grid-cols-[3rem_minmax(0,1fr)_3rem] gap-2">
      <button
        type="button"
        disabled={disabled || count <= 1}
        onClick={() => adjust(-1)}
        className="flex min-h-12 items-center justify-center border border-fdc-border text-h3 font-bold text-fdc-text transition-colors disabled:opacity-40 active:bg-fdc-olive/30"
        aria-label="ลดจำนวนนัด"
      >
        -
      </button>
      <RecordInput
        ariaLabel="นัด"
        type="number"
        value={String(count)}
        disabled={disabled}
        readOnly
        onChange={() => {}}
        className="text-center font-numeric"
      />
      <button
        type="button"
        disabled={disabled}
        onClick={() => adjust(1)}
        className="flex min-h-12 items-center justify-center border border-fdc-border text-h3 font-bold text-fdc-text transition-colors disabled:opacity-40 active:bg-fdc-olive/30"
        aria-label="เพิ่มจำนวนนัด"
      >
        +
      </button>
    </div>
  );
}

function RecordRowPart({ label, value, mono = false }) {
  return (
    <span className="inline-flex shrink-0 items-baseline gap-1">
      <span className="text-label font-bold text-fdc-muted">{label}</span>
      <span className={`text-detail font-bold text-fdc-text ${mono ? 'font-numeric' : ''}`}>{text(value)}</span>
    </span>
  );
}

function DirectionCorrectionControl({ value, onChange, disabled = false }) {
  const parsed = parseDirectionCorrection(value);
  const side = OBS_DEFLECTION_OPTIONS.includes(parsed.side) ? parsed.side : 'ซ้าย';
  const noCorrection = side === 'ไม่แก้';
  return (
    <div className="grid min-w-0 grid-cols-[7rem_minmax(0,1fr)] gap-2">
      <CycleControl
        value={side}
        options={OBS_DEFLECTION_OPTIONS}
        disabled={disabled}
        ariaLabel="สลับแก้ทางทิศ"
        tone={getRecordToggleTone(side)}
        onChange={(nextSide) => onChange(composeDirectionCorrection(nextSide, parsed.value))}
      />
      <RecordInput
        ariaLabel="ค่าแก้ทางทิศ"
        type="number"
        value={parsed.value}
        disabled={disabled || noCorrection}
        onChange={(nextValue) => onChange(composeDirectionCorrection(noCorrection ? 'ซ้าย' : side, nextValue))}
        className="font-numeric"
      />
    </div>
  );
}

function RangeCorrectionControl({ side, value, onSideChange, onValueChange, disabled = false }) {
  const displaySide = OBS_RANGE_OPTIONS.includes(side) ? side : 'เพิ่ม';
  return (
    <div className="grid min-w-0 grid-cols-[7rem_minmax(0,1fr)] gap-2">
      <CycleControl
        value={displaySide}
        options={OBS_RANGE_OPTIONS}
        disabled={disabled}
        ariaLabel="สลับแก้ทางระยะ"
        tone={getRecordToggleTone(displaySide)}
        onChange={onSideChange}
      />
      <RecordInput
        ariaLabel="ค่าแก้ทางระยะ"
        type="number"
        value={value}
        disabled={disabled}
        onChange={(nextValue) => {
          if (!side) onSideChange(displaySide);
          onValueChange(nextValue);
        }}
        className="font-numeric"
      />
    </div>
  );
}

function BurstCorrectionControl({ value, directionValue, onChange, onDirectionChange, disabled = false }) {
  const parsed = parseBurstCorrection(value);
  const direction = parsed.value || value ? parsed.direction : (directionValue || parsed.direction);
  return (
    <div className="grid min-w-0 grid-cols-[7rem_minmax(0,1fr)] gap-2">
      <CycleControl
        value={direction}
        options={OBS_BURST_OPTIONS}
        disabled={disabled}
        ariaLabel="สลับแก้ตำบลกระสุน"
        tone={getRecordToggleTone(direction)}
        onChange={(nextDirection) => {
          onDirectionChange?.(nextDirection);
          onChange(composeBurstCorrection(nextDirection, parsed.value));
        }}
      />
      <RecordInput
        ariaLabel="ค่าแก้ตำบลกระสุน"
        type="number"
        value={parsed.value}
        disabled={disabled}
        onChange={(nextValue) => onChange(composeBurstCorrection(direction || 'สูงขึ้น', nextValue))}
        className="font-numeric"
      />
    </div>
  );
}

function WarningOrderSheet({ onSelect, onClose }) {
  return (
    <ObserverShell title="Warning Order" subtitle="เลือกประเภทคำขอยิง" onClose={onClose} placement="center">
      <div className="space-y-2">
        {WARNING_ORDERS.map((warningOrder) => (
          <button
            key={warningOrder}
            type="button"
            onClick={() => onSelect(warningOrder)}
            className="flex min-h-16 w-full items-center gap-3 border border-fdc-border bg-black/25 px-4 py-3 text-left touch-manipulation transition-colors active:bg-fdc-olive/30"
          >
            <span className="flex h-11 w-14 shrink-0 items-center justify-center border border-fdc-yellow/70 font-numeric text-value font-bold text-fdc-yellow">
              {formatWarningOrderAbbr(warningOrder)}
            </span>
            <span className="min-w-0 flex-1 text-body font-bold text-fdc-text">{warningOrder}</span>
          </button>
        ))}
      </div>
    </ObserverShell>
  );
}

function ObserverListPanel({
  open,
  cffMissions,
  selectedMission,
  mapping,
  onSelectMission,
  onClose,
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[45]" role="dialog" aria-modal="true" aria-label="Observer CFF list">
      <button
        type="button"
        className="absolute inset-0 bg-black/70"
        onClick={onClose}
        aria-label="ปิดรายการ"
      />
      <aside className="absolute inset-y-0 left-0 flex w-[min(86vw,360px)] max-w-full flex-col border-r border-fdc-olive bg-fdc-black shadow-2xl shadow-black/80">
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-fdc-border px-3 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))]">
          <div className="min-w-0">
            <h2 className="text-panel-title font-bold text-fdc-yellow">CFF LIST</h2>
            <div className="mt-1 text-detail text-fdc-muted">{cffMissions.length} CFF</div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-11 w-11 shrink-0 items-center justify-center border border-fdc-border text-fdc-text active:bg-fdc-olive/30"
            aria-label="ปิดรายการ"
            title="ปิดรายการ"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <div className="divide-y divide-fdc-border/70">
            {cffMissions.length ? cffMissions.map((mission) => {
              const selected = mission.id === selectedMission?.id;
              const own = isMissionOwnedByMappedObserver(mission, mapping);
              return (
                <button
                  type="button"
                  key={mission.id}
                  onClick={() => {
                    onSelectMission(mission);
                    onClose();
                  }}
                  className={`grid min-h-16 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-1.5 py-2 text-left touch-manipulation transition-colors active:bg-fdc-olive/25 ${selected ? 'border-b-2 border-fdc-yellow bg-fdc-yellow/5' : 'border-b-2 border-transparent'}`}
                >
                  <span className="min-w-0">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="truncate text-body font-bold text-fdc-yellow">{missionDisplayName(mission)}</span>
                      {own ? <span className="shrink-0 border border-lime-300/70 px-1.5 py-0.5 text-micro font-bold text-lime-200">OWN</span> : null}
                    </span>
                    <span className="mt-1 block truncate text-detail text-fdc-muted">
                      WO {text(mission.cff?.warningOrder)} | METHOD {text(mission.cff?.locMethod)} | {text(mission.cff?.targetDescription)}
                    </span>
                  </span>
                  <span className={`whitespace-nowrap border px-2 py-1 text-micro font-bold ${getStatusTone(mission.status)}`}>{getStatusLabel(mission.status)}</span>
                </button>
              );
            }) : (
              <div className="min-h-20 py-6 text-center text-body text-fdc-muted">NO CFF</div>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}

function CffSheet({ warningOrder, observerId, onClose, onSubmitted }) {
  return (
    <ObserverShell
      title="CALL FOR FIRE"
      subtitle={`Warning Order: ${warningOrder}`}
      onClose={onClose}
      size="xl"
    >
      <div className="cff-call-fire-modal observer-cff-sheet h-[calc(100dvh-6rem)] max-h-[calc(100dvh-6rem)] overflow-hidden sm:h-[84dvh] sm:max-h-[84dvh]">
        <div className="cff-call-fire-panel h-full min-h-0 overflow-y-auto p-2">
          <CFFForm
            key={`observer-cff-${warningOrder}`}
            initialWarningOrder={warningOrder}
            lockWarningOrder
            lockedObserverId={observerId}
            onSubmitted={onSubmitted}
          />
        </div>
      </div>
    </ObserverShell>
  );
}

function EditCffSheet({ mission, onClose, onSaved }) {
  const [draft, setDraft] = useState(() => ({
    targetDescription: mission?.cff?.targetDescription || '',
    size: mission?.cff?.size || '',
    projectile: mission?.cff?.projectile || '',
    fuze: mission?.cff?.fuze || '',
    methodOfControl: mission?.cff?.methodOfControl || '',
    remarks: mission?.cff?.remarks || '',
    targetEasting: mission?.cff?.targetEasting == null ? '' : String(mission.cff.targetEasting),
    targetNorthing: mission?.cff?.targetNorthing == null ? '' : String(mission.cff.targetNorthing),
    targetAltitude: mission?.cff?.targetAltitude == null ? '' : String(mission.cff.targetAltitude),
  }));
  const [saving, setSaving] = useState(false);

  function setField(field, value) {
    setDraft((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSave() {
    if (!mission?.id) return;
    setSaving(true);
    try {
      const nextCff = {
        ...(mission.cff || {}),
        targetDescription: draft.targetDescription,
        size: draft.size,
        projectile: draft.projectile,
        fuze: draft.fuze,
        methodOfControl: draft.methodOfControl,
        remarks: draft.remarks,
        targetEasting: numberOrNull(draft.targetEasting),
        targetNorthing: numberOrNull(draft.targetNorthing),
        targetAltitude: numberOrNull(draft.targetAltitude),
      };
      const { data } = await api.put(`/missions/${mission.id}/cff`, { cff: nextCff });
      toast.success('บันทึก CFF แล้ว');
      onSaved?.(data);
      onClose();
    } catch (error) {
      toast.error(error.response?.data?.error || 'บันทึก CFF ไม่ได้');
    } finally {
      setSaving(false);
    }
  }

  return (
    <ObserverShell title="แก้ไข CFF" subtitle={missionDisplayName(mission)} onClose={onClose}>
      <div className="space-y-3">
        <TextInput label="ลักษณะเป้าหมาย" value={draft.targetDescription} onChange={(value) => setField('targetDescription', value)} />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <TextInput label="Size" value={draft.size} onChange={(value) => setField('size', value)} />
          <TextInput label="Projectile" value={draft.projectile} onChange={(value) => setField('projectile', value)} />
          <TextInput label="Fuze" value={draft.fuze} onChange={(value) => setField('fuze', value)} />
          <TextInput label="Method Of Control" value={draft.methodOfControl} onChange={(value) => setField('methodOfControl', value)} />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <TextInput label="Grid E" type="number" value={draft.targetEasting} onChange={(value) => setField('targetEasting', value)} />
          <TextInput label="Grid N" type="number" value={draft.targetNorthing} onChange={(value) => setField('targetNorthing', value)} />
          <TextInput label="Altitude" type="number" value={draft.targetAltitude} onChange={(value) => setField('targetAltitude', value)} />
        </div>
        <TextInput label="Remarks" value={draft.remarks} onChange={(value) => setField('remarks', value)} />
        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="min-h-14 w-full bg-fdc-yellow px-4 text-button font-bold text-black transition-opacity disabled:opacity-45 active:bg-fdc-amber"
        >
          {saving ? 'กำลังบันทึก...' : 'บันทึก CFF'}
        </button>
      </div>
    </ObserverShell>
  );
}

function RecordSheet({ mission, onClose, onSaved, readOnly = false }) {
  const [editingRoundId, setEditingRoundId] = useState('');
  const [draft, setDraft] = useState(() => ({
    ...EMPTY_ROUND_DRAFT,
    roundLabel: String(getNextRoundStart(mission?.rounds || [])),
  }));
  const [saving, setSaving] = useState(false);

  const rounds = useMemo(
    () => [...(mission?.rounds || [])].sort((a, b) => {
      const aStart = getRoundStartFromLabel(getRoundLabel(a), positiveInteger(a.roundSeq, 1));
      const bStart = getRoundStartFromLabel(getRoundLabel(b), positiveInteger(b.roundSeq, 1));
      return aStart - bStart || Number(a.roundSeq || 0) - Number(b.roundSeq || 0);
    }),
    [mission?.rounds],
  );
  const editingRound = rounds.find((round) => round.id === editingRoundId) || null;
  const draftCount = positiveInteger(draft.count, 1);
  const draftRoundStart = getRoundStartFromLabel(
    draft.roundLabel,
    editingRound
      ? getRoundStartFromLabel(getRoundLabel(editingRound), positiveInteger(editingRound.roundSeq, 1))
      : getNextRoundStart(rounds),
  );
  const draftRoundLabel = formatRoundLabelRange(draftRoundStart, draftCount);

  function setField(field, value) {
    setDraft((prev) => ({ ...prev, [field]: value }));
  }

  function resetDraft() {
    setEditingRoundId('');
    setDraft({
      ...EMPTY_ROUND_DRAFT,
      roundLabel: String(getNextRoundStart(rounds)),
    });
  }

  function startEdit(round) {
    const nextDraft = buildRoundDraft(round);
    setEditingRoundId(round.id);
    setDraft({
      ...nextDraft,
      roundLabel: String(getRoundStartFromLabel(nextDraft.roundLabel, positiveInteger(round.roundSeq, 1))),
    });
  }

  async function handleSaveRound() {
    if (!mission?.id) return;
    if (readOnly) {
      toast.error('ดูบันทึกผลการยิงได้เท่านั้น');
      return;
    }
    setSaving(true);
    try {
      const payload = buildRoundPayload({
        ...draft,
        count: String(draftCount),
        roundLabel: draftRoundLabel,
      }, editingRound);
      if (editingRound) {
        await api.put(`/missions/rounds/${editingRound.id}`, payload);
      } else {
        await api.post(`/missions/${mission.id}/rounds`, payload);
      }
      toast.success(editingRound ? 'แก้ไขบันทึกผลการยิงแล้ว' : 'บันทึกผลการยิงแล้ว');
      resetDraft();
      await onSaved?.();
    } catch (error) {
      toast.error(error.response?.data?.error || 'บันทึกผลการยิงไม่ได้');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(round) {
    if (!round?.id) return;
    if (readOnly) {
      toast.error('ดูบันทึกผลการยิงได้เท่านั้น');
      return;
    }
    if (!window.confirm(`ลบบันทึกนัดที่ ${getRoundLabel(round)} ?`)) return;
    setSaving(true);
    try {
      await api.delete(`/missions/rounds/${round.id}`);
      toast.success('ลบบันทึกผลการยิงแล้ว');
      resetDraft();
      await onSaved?.();
    } catch (error) {
      toast.error(error.response?.data?.error || 'ลบบันทึกผลการยิงไม่ได้');
    } finally {
      setSaving(false);
    }
  }

  async function handleEom() {
    if (!mission?.id) return;
    if (readOnly) {
      toast.error('ดูบันทึกผลการยิงได้เท่านั้น');
      return;
    }
    if (!window.confirm(`จบภารกิจ ${missionDisplayName(mission)} ?`)) return;
    setSaving(true);
    try {
      await api.put(`/missions/${mission.id}/status`, { status: 'END_OF_MISSION' });
      toast.success('บันทึก END OF MISSION แล้ว');
      await onSaved?.();
      onClose();
    } catch (error) {
      toast.error(error.response?.data?.error || 'บันทึก EOM ไม่ได้');
    } finally {
      setSaving(false);
    }
  }

  return (
    <ObserverShell title="บันทึกผลการยิง" subtitle={missionDisplayName(mission)} onClose={onClose} size="xl">
      <div className="min-w-0 pb-24">
        <section className="min-w-0 border border-fdc-border bg-black/20">
          <div className="flex min-h-11 items-center justify-between border-b border-fdc-border px-3 py-2">
            <div className="text-panel-title font-bold text-fdc-yellow">Record</div>
            <div className="text-detail font-bold text-fdc-muted">{rounds.length} นัด</div>
          </div>
          <div className="divide-y divide-fdc-border/70">
            {rounds.length ? rounds.map((round) => {
              const active = round.id === editingRoundId;
              return (
                <button
                  key={round.id}
                  type="button"
                  onClick={() => startEdit(round)}
                  className={`flex min-h-14 w-full min-w-0 flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-left touch-manipulation transition-colors active:bg-fdc-olive/25 ${active ? 'bg-fdc-yellow/10 ring-1 ring-inset ring-fdc-yellow/70' : ''}`}
                  aria-label={`เลือก record นัดที่ ${getRoundDisplayLabel(round)}`}
                >
                  <span className="font-numeric text-value font-bold text-fdc-yellow">{getRoundDisplayLabel(round)}</span>
                  <span className="text-body font-bold text-fdc-text">{getRoundAmmoLabel(round)}</span>
                  <span className="font-numeric text-value font-bold text-lime-200">{formatCircledNumber(getRoundCount(round))}</span>
                  <span className="font-numeric text-value font-bold text-fdc-text">{getDeflectionDisplay(round.corrections?.correctionDeflection)}</span>
                  <span className="font-numeric text-value font-bold text-fdc-text">{getRangeDisplay(round)}</span>
                  <span className="font-numeric text-value font-bold text-fdc-text">{getBurstDisplay(round)}</span>
                </button>
              );
            }) : (
              <div className="min-h-16 py-5 text-center text-body text-fdc-muted">ยังไม่มีผลการแก้</div>
            )}
          </div>
        </section>

        <section className="mt-3 min-w-0 border border-fdc-border bg-black/20">
          <div className="flex min-h-11 items-center justify-between gap-3 border-b border-fdc-border px-3 py-2">
            <div className="text-panel-title font-bold text-fdc-yellow">Input</div>
            {!readOnly ? (
              <button
                type="button"
                disabled={saving}
                onClick={resetDraft}
                className="min-h-11 border border-fdc-border px-3 text-button font-bold text-fdc-text transition-opacity disabled:opacity-45 active:bg-fdc-olive/30"
              >
                เพิ่มใหม่
              </button>
            ) : (
              <div className="text-detail font-bold text-fdc-muted">READ ONLY</div>
            )}
          </div>
          <div className="divide-y divide-fdc-border/70">
            <div className="p-3">
              <RecordField label="ผลการแก้ นัดที่">
                <ReadOnlyRecordValue label="นัดที่" value={draftRoundLabel} mono />
              </RecordField>
            </div>
            <div className="grid min-w-0 grid-cols-1 gap-3 p-3 md:grid-cols-2">
              <RecordField label="ประเภทการยิง">
                <CycleControl
                  value={draft.fireType}
                  options={OBS_RECORD_TYPE_OPTIONS}
                  ariaLabel="ประเภทการยิง"
                  tone={getRecordToggleTone(draft.fireType)}
                  disabled={readOnly}
                  onChange={(value) => setField('fireType', value)}
                />
              </RecordField>
              <RecordField label="นัด">
                <CountStepper value={draft.count} disabled={readOnly} onChange={(value) => setField('count', value)} />
              </RecordField>
            </div>
            <div className="grid min-w-0 grid-cols-1 gap-3 p-3 min-[420px]:grid-cols-2">
              <RecordField label="กส.">
                <RecordSelect
                  ariaLabel="กส."
                  value={draft.shell}
                  options={OBS_SHELL_OPTIONS}
                  disabled={readOnly}
                  onChange={(value) => setField('shell', value)}
                />
              </RecordField>
              <RecordField label="ชนวน">
                <RecordSelect
                  ariaLabel="ชนวน"
                  value={draft.fuze}
                  options={OBS_FUZE_OPTIONS.map((value) => ({ value, label: formatFuzeLabel(value) }))}
                  disabled={readOnly}
                  onChange={(value) => setField('fuze', value)}
                />
              </RecordField>
            </div>
            <div className="grid min-w-0 grid-cols-1 gap-3 p-3 xl:grid-cols-3">
              <RecordField label="แก้ทางทิศ">
                <DirectionCorrectionControl
                  value={draft.correctionDeflection}
                  disabled={readOnly}
                  onChange={(value) => setField('correctionDeflection', value)}
                />
              </RecordField>
              <RecordField label="ทางระยะ">
                <RangeCorrectionControl
                  side={draft.correctionRangeSide}
                  value={draft.correctionRange}
                  disabled={readOnly}
                  onSideChange={(value) => setField('correctionRangeSide', value)}
                  onValueChange={(value) => setField('correctionRange', value)}
                />
              </RecordField>
              <RecordField label="สกต.">
                <BurstCorrectionControl
                  value={draft.correctionBurst}
                  directionValue={draft.correctionBurstDirection}
                  disabled={readOnly}
                  onDirectionChange={(value) => setField('correctionBurstDirection', value)}
                  onChange={(value) => {
                    setDraft((prev) => ({
                      ...prev,
                      correctionBurst: value,
                      correctionBurstDirection: value ? getBurstCorrectionDirection(value) : prev.correctionBurstDirection,
                    }));
                  }}
                />
              </RecordField>
            </div>
          </div>
        </section>

        {readOnly ? (
          <div className="mt-3 flex min-h-14 items-center justify-center border border-fdc-border bg-black/20 px-4 py-3 text-center text-body font-bold text-fdc-muted">
            ภารกิจนี้ไม่ตรงกับ Observer record ของผู้ใช้ จึงเปิดดูผลการยิงได้เท่านั้น
          </div>
        ) : null}

        <div className="sticky bottom-0 z-10 -mx-4 -mb-4 mt-3 grid grid-cols-1 gap-2 border-t border-fdc-border bg-fdc-dark/95 p-3 shadow-2xl shadow-black/70 backdrop-blur sm:grid-cols-3">
          <button
            type="button"
            disabled={saving || readOnly}
            onClick={handleSaveRound}
            className="min-h-14 w-full bg-lime-400 px-4 text-button font-bold text-black transition-opacity disabled:opacity-45 active:bg-lime-300"
          >
            {saving ? 'กำลังบันทึก...' : 'บันทึกผลการยิง'}
          </button>
          <button
            type="button"
            disabled={saving || readOnly || !editingRound}
            onClick={() => handleDelete(editingRound)}
            className="min-h-14 border border-red-500/60 bg-red-500/10 px-4 text-button font-bold text-red-200 transition-opacity disabled:opacity-40 active:bg-red-500/20"
          >
            ลบ
          </button>
          <button
            type="button"
            disabled={saving || readOnly || mission?.status === 'END_OF_MISSION'}
            onClick={handleEom}
            className="min-h-14 border border-fdc-yellow bg-fdc-yellow/10 px-4 text-button font-bold text-fdc-yellow transition-opacity disabled:opacity-40 active:bg-fdc-yellow/20"
          >
            {mission?.status === 'END_OF_MISSION' ? 'END OF MISSION แล้ว' : 'END OF MISSION'}
          </button>
        </div>
      </div>
    </ObserverShell>
  );
}

function ObserverMobileSurface({ mapping }) {
  const { scenario, missions, loadScenario, loadError, setActiveMissionId } = useScenario();
  const [selectedMissionId, setSelectedMissionId] = useState('');
  const [sheet, setSheet] = useState('');
  const [pendingWarningOrder, setPendingWarningOrder] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const observer = mapping?.observer || {};
  const cffMissions = useMemo(
    () => [...(missions || [])].sort((a, b) => Number(b.cffNumber || 0) - Number(a.cffNumber || 0)),
    [missions],
  );

  const selectedMission = useMemo(
    () => cffMissions.find((mission) => mission.id === selectedMissionId) || cffMissions[0] || null,
    [cffMissions, selectedMissionId],
  );
  const selectedOwnMission = isMissionOwnedByMappedObserver(selectedMission, mapping);
  const selectedIsAdjustFire = String(selectedMission?.cff?.warningOrder || '').trim().toUpperCase() === 'ADJUST FIRE';
  const canOpenRecordSelectedMission = Boolean(selectedIsAdjustFire);
  const canMutateRecordSelectedMission = Boolean(selectedOwnMission && selectedIsAdjustFire);
  const selectedLocationGrid = selectedMission ? getLocationGrid(selectedMission) : { line3: [], line31: [] };
  const selectedFrom = selectedMission?.cff?.observer?.callSign || selectedMission?.cff?.observer?.name;
  const selectedTo = selectedMission?.cff?.destination?.callSign || selectedMission?.cff?.destination?.unitName;

  useEffect(() => {
    if (!cffMissions.length) {
      setSelectedMissionId('');
      return;
    }
    if (!cffMissions.some((mission) => mission.id === selectedMissionId)) {
      setSelectedMissionId(cffMissions[0].id);
    }
  }, [cffMissions, selectedMissionId]);

  useEffect(() => {
    const timer = window.setInterval(() => loadScenario?.(), 5000);
    return () => window.clearInterval(timer);
  }, [loadScenario]);

  const refresh = useCallback(async () => {
    setBusy(true);
    try {
      await loadScenario?.();
    } finally {
      setBusy(false);
    }
  }, [loadScenario]);

  function selectMission(mission) {
    setSelectedMissionId(mission.id);
    setActiveMissionId?.(mission.id);
  }

  function openWarningOrders() {
    setPendingWarningOrder('');
    setSheet('warning');
  }

  function handleWarningOrderSelect(warningOrder) {
    setPendingWarningOrder(warningOrder);
    setSheet('cff');
  }

  const unitName = text(mapping?.scenario?.name || scenario?.name, 'SCENARIO');
  const headerTitle = [
    observer.callSign,
    observer.shortName || observer.name,
    unitName,
  ].filter((value) => value != null && String(value).trim() !== '').join(' ') || 'OBSERVER';

  return (
    <main className="min-h-dvh overflow-x-hidden bg-fdc-black pb-[calc(6.5rem+env(safe-area-inset-bottom))] text-fdc-text">
      <header className="sticky top-0 z-30 border-b border-fdc-border bg-fdc-black/95 px-3 py-3 backdrop-blur">
        <div className="flex items-start gap-2">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="flex min-h-11 w-11 shrink-0 items-center justify-center border border-fdc-border text-fdc-text active:bg-fdc-olive/30"
            aria-label="เปิด CFF list"
            title="เปิด CFF list"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
          <div className="min-w-0 flex-1">
            <div className="truncate text-label font-bold text-fdc-yellow">{headerTitle}</div>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-detail">
              <span className="font-bold text-lime-200">ต.</span>
              <span className="font-numeric text-fdc-text">{formatGrid(observer.easting, observer.northing)}</span>
              <span className="text-fdc-muted">ความสูง</span>
              <span className="font-numeric text-fdc-text">{text(observer.altitude)}</span>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={refresh}
              className="min-h-11 border border-fdc-olive px-3 text-button font-bold text-lime-200 transition-opacity disabled:opacity-45 active:bg-fdc-olive/30"
            >
              SYNC
            </button>
            <button
              type="button"
              onClick={() => setSheet('logout')}
              className="min-h-11 border border-fdc-border px-3 text-button font-bold text-fdc-muted active:bg-fdc-olive/20"
            >
              ออก
            </button>
          </div>
        </div>
        {loadError ? <div className="mt-2 border border-red-500/60 bg-red-500/10 px-3 py-2 text-detail text-red-100">{loadError}</div> : null}
      </header>

      <section className="px-3 py-3">
        <section className="border border-fdc-border bg-fdc-dark/90 px-3 py-2.5" aria-label="TARGET & CFF SUMMARY">
          {selectedMission ? (
            <>
              <SummaryGridLine>
                <SummaryInlineCell
                  label="Target Number"
                  value={getMissionTargetNumber(selectedMission)}
                  mono
                  accessory={<span className={`shrink-0 border px-2 py-1 text-micro font-bold ${getStatusTone(selectedMission.status)}`}>{getStatusLabel(selectedMission.status)}</span>}
                />
              </SummaryGridLine>
              <SummaryGridLine columns={2}>
                <SummaryGridCell label="TO" value={selectedTo} />
                <SummaryGridCell label="FROM" value={selectedFrom} />
              </SummaryGridLine>
              <SummaryGridLine className={`my-2 border py-0 ${getWarningOrderTone(selectedMission.cff?.warningOrder)}`}>
                <div className="flex min-h-[4rem] min-w-0 flex-col items-center justify-center px-3 py-3 text-center">
                  <div className="break-words text-center text-label font-bold uppercase leading-tight opacity-75">WARNING ORDER</div>
                  <div className="mt-1 min-w-0 break-words text-center text-value font-bold leading-snug">
                    {formatWarningOrderAbbr(selectedMission.cff?.warningOrder)} {text(selectedMission.cff?.warningOrder)}
                  </div>
                </div>
              </SummaryGridLine>
              <SummaryGridLine>
                <SummaryValueOnlyCell
                  value={getLocationMethodLabel(selectedMission.cff)}
                  ariaLabel="วิธีระบุที่ตั้งเป้าหมาย / Target Location Method"
                />
              </SummaryGridLine>
              <SummaryGridLine columns={Math.min(Math.max(selectedLocationGrid.line3.length, 1), 3)}>
                {selectedLocationGrid.line3.map((cell) => (
                  <SummaryGridCell key={`line3-${cell.label}`} label={cell.label} value={cell.value} mono={cell.mono} />
                ))}
              </SummaryGridLine>
              {selectedLocationGrid.line31.length ? (
                <SummaryGridLine columns={3}>
                  {selectedLocationGrid.line31.map((cell) => (
                    <SummaryGridCell key={`line31-${cell.label}`} label={cell.label} value={cell.value} mono={cell.mono} />
                  ))}
                </SummaryGridLine>
              ) : null}
              <SummaryGridLine>
                <SummaryGridCell label="Target Description" value={selectedMission.cff?.targetDescription} />
              </SummaryGridLine>
              <SummaryGridLine>
                <SummaryGridCell label="Size" value={selectedMission.cff?.size} />
              </SummaryGridLine>
              <SummaryGridLine>
                <SummaryGridCell label="Fuze" value={formatFuzeLabel(selectedMission.cff?.fuze)} />
              </SummaryGridLine>
              {canOpenRecordSelectedMission ? (
                <SummaryGridLine className="pt-3">
                  <button
                    type="button"
                    onClick={() => setSheet('record')}
                    className={`mx-auto flex min-h-14 w-full max-w-sm items-center justify-center border px-4 text-center text-button font-bold active:bg-fdc-olive/30 ${canMutateRecordSelectedMission ? 'border-fdc-olive bg-fdc-olive/20 text-lime-200' : 'border-fdc-border bg-black/25 text-fdc-muted'}`}
                  >
                    บันทึกผลการยิง
                  </button>
                </SummaryGridLine>
              ) : null}
            </>
          ) : (
            <div className="min-h-24 py-8 text-center text-body text-fdc-muted">เลือก CFF เพื่อดูสรุป</div>
          )}
        </section>
      </section>

      <footer className="fixed inset-x-0 bottom-0 z-40 border-t border-fdc-border bg-fdc-black/95 px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 backdrop-blur">
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={openWarningOrders}
            className="min-h-16 bg-lime-400 px-3 text-button font-bold text-black active:bg-lime-300"
          >
            CFF
          </button>
          <button
            type="button"
            disabled={!selectedOwnMission}
            onClick={() => setSheet('edit')}
            className="min-h-16 border border-fdc-border px-3 text-button font-bold text-fdc-text transition-opacity disabled:opacity-35 active:bg-fdc-olive/30"
          >
            แก้ไข
          </button>
          <button
            type="button"
            disabled={!canOpenRecordSelectedMission}
            onClick={() => setSheet('record')}
            className="min-h-16 border border-fdc-olive px-3 text-button font-bold text-lime-200 transition-opacity disabled:opacity-35 active:bg-fdc-olive/30"
          >
            บันทึก
          </button>
        </div>
      </footer>

      <ObserverListPanel
        open={sidebarOpen}
        cffMissions={cffMissions}
        selectedMission={selectedMission}
        mapping={mapping}
        onSelectMission={selectMission}
        onClose={() => setSidebarOpen(false)}
      />

      {sheet === 'warning' ? (
        <WarningOrderSheet onSelect={handleWarningOrderSelect} onClose={() => setSheet('')} />
      ) : null}
      {sheet === 'cff' ? (
        <CffSheet
          warningOrder={pendingWarningOrder || WARNING_ORDERS[0]}
          observerId={mapping?.observerId}
          onClose={() => setSheet('')}
          onSubmitted={async (mission) => {
            setSheet('');
            if (mission?.id) {
              setSelectedMissionId(mission.id);
              setActiveMissionId?.(mission.id);
            }
            await loadScenario?.();
          }}
        />
      ) : null}
      {sheet === 'edit' && selectedOwnMission ? (
        <EditCffSheet
          mission={selectedMission}
          onClose={() => setSheet('')}
          onSaved={async (mission) => {
            if (mission?.id) setSelectedMissionId(mission.id);
            await loadScenario?.();
          }}
        />
      ) : null}
      {sheet === 'record' && canOpenRecordSelectedMission ? (
        <RecordSheet
          mission={selectedMission}
          readOnly={!canMutateRecordSelectedMission}
          onClose={() => setSheet('')}
          onSaved={loadScenario}
        />
      ) : null}
      {sheet === 'logout' ? <LogoutSheet onClose={() => setSheet('')} /> : null}
    </main>
  );
}

function LogoutSheet({ onClose }) {
  const { logout } = useAuth();
  const navigate = useNavigate();
  function handleLogout() {
    logout();
    navigate('/login', { replace: true });
  }
  return (
    <ObserverShell title="ออกจากระบบ" subtitle="ยืนยันการออกจาก Observer window" onClose={onClose}>
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={onClose}
          className="min-h-14 border border-fdc-border px-4 text-button font-bold text-fdc-text active:bg-fdc-olive/30"
        >
          ยกเลิก
        </button>
        <button
          type="button"
          onClick={handleLogout}
          className="min-h-14 bg-red-600 px-4 text-button font-bold text-white active:bg-red-500"
        >
          ออกจากระบบ
        </button>
      </div>
    </ObserverShell>
  );
}

function ObserverPageContent({ mapping }) {
  return <ObserverMobileSurface mapping={mapping} />;
}

export default function ObserverPage() {
  const [mapping, setMapping] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const { logout } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api.get('/observer/me')
      .then(({ data }) => {
        if (cancelled) return;
        setMapping(data?.mapping || null);
        setError('');
      })
      .catch((err) => {
        if (cancelled) return;
        const message = err.response?.data?.error || 'โหลด Observer context ไม่ได้';
        setError(message);
        toast.error(message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-fdc-black px-6 text-center text-body font-bold text-fdc-lime">
        กำลังโหลด Observer...
      </div>
    );
  }

  if (error || !mapping?.scenarioId) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-fdc-black p-6 text-fdc-text">
        <div className="w-full max-w-md border border-fdc-border bg-fdc-dark/90 p-4 text-center">
          <div className="text-panel-title font-bold text-fdc-yellow">OBSERVER</div>
          <div className="mt-3 text-body text-red-200">{error || 'ไม่พบ Scenario mapping สำหรับ Observer นี้'}</div>
          <button
            type="button"
            onClick={() => {
              logout();
              navigate('/login', { replace: true });
            }}
            className="mt-4 min-h-14 w-full border border-fdc-border px-4 text-button font-bold text-fdc-text active:bg-fdc-olive/30"
          >
            กลับหน้า Login
          </button>
        </div>
      </div>
    );
  }

  return (
    <ScenarioProvider scenarioId={mapping.scenarioId}>
      <ObserverPageContent mapping={mapping} />
    </ScenarioProvider>
  );
}
