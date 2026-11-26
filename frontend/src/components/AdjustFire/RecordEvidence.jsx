import React from 'react';
import { deriveObservationFromCorrection } from '../../utils/adjustFireObservation';
import { formatFuzeLabel, pol } from '../../utils/military';
import {
  getRecordEvidenceShotNumbers,
  normalizeRecordEvidenceDeflectionObservation,
} from '../../utils/recordEvidenceRounds';
import {
  computeRecordEvidenceDeflection as computeRecordEvidenceDeflectionShared,
  getRecordEvidenceConsiderationCount as getRecordEvidenceConsiderationCountShared,
} from '../../utils/recordEvidenceCalculation';
import { normalizeSavedTimeObservation } from '../../utils/recordEvidenceObservationHydration';

export const RECORD_EVIDENCE_FIRE_TYPE = 'บันทึกหลักฐานกะกำหนด';
export const OBSERVER_RECORD_EVIDENCE_LABEL = 'คำนวนหลักฐานกะกำหนด';
export const RECORD_EVIDENCE_DENOMINATOR = 4;
export const RECORD_EVIDENCE_TIME_CONDITIONS = [
  { key: 'air4', label: 'แตกอากาศ 4 นัด', air: 4, impact: 0, mode: 'formula' },
  { key: 'air3-impact1', label: 'แตกอากาศ 3 นัด กระทบแตก 1 นัด', air: 3, impact: 1, mode: 'none' },
  { key: 'air2-impact2', label: 'แตกอากาศ 2 นัด กระทบแตก 2 นัด', air: 2, impact: 2, mode: 'fixed-up', correctionValue: 10 },
  { key: 'air1-impact3', label: 'แตกอากาศ 1 นัด กระทบแตก 3 นัด', air: 1, impact: 3, mode: 'fixed-up', correctionValue: 20 },
];

function roundHalfToEven(value, step = 1) {
  if (!Number.isFinite(Number(value)) || !Number.isFinite(Number(step)) || Number(step) <= 0) return null;
  const scaled = Number(value) / Number(step);
  const floor = Math.floor(scaled);
  const fraction = scaled - floor;
  const epsilon = 1e-10;
  if (Math.abs(fraction - 0.5) < epsilon) {
    return (floor % 2 === 0 ? floor : floor + 1) * Number(step);
  }
  return Math.round(scaled) * Number(step);
}

function parseExplicitDeflection(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  const numeric = Number(raw);
  return Number.isFinite(numeric) ? numeric : null;
}

export function signedRecordEvidenceDeflectionValue(side, value) {
  const numericValue = parseExplicitDeflection(value);
  if (numericValue == null) return null;
  if (numericValue === 0) return 0;
  if (side === 'ซ้าย') return Math.abs(numericValue);
  if (side === 'ขวา') return -Math.abs(numericValue);
  return null;
}

export function computeRecordEvidenceOtFactor(mission) {
  const saved = [...(mission?.rounds || [])]
    .reverse()
    .map((round) => round?.corrections?.otFactor)
    .find((value) => value !== '' && value != null && Number.isFinite(Number(value)));
  if (saved != null) return String(saved);
  const cff = mission?.cff || {};
  const polar = pol(
    cff?.observer?.easting,
    cff?.observer?.northing,
    cff?.targetEasting,
    cff?.targetNorthing,
  );
  if (!Number.isFinite(polar?.distanceMeters)) return '';
  const rounded = roundHalfToEven(polar.distanceMeters / 1000, 0.1);
  if (rounded == null) return '';
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1).replace(/\.0$/, '');
}

function roundLabelOf(round) {
  const raw = round?.ammo?.roundLabel || round?.corrections?.roundLabel || round?.roundSeq;
  const match = String(raw ?? '').match(/\d+/);
  return match ? Number(match[0]) : null;
}

function normalizeFuzePhase(fuze) {
  const normalized = String(fuze || '').trim().toUpperCase();
  return normalized === 'TIME' || normalized === 'ช.เวลา' ? 'time' : 'quick';
}

export function buildObserverRecordEvidenceData(mission, { excludeRoundId = null } = {}) {
  const rounds = [...(mission?.rounds || [])].sort((a, b) => (
    (roundLabelOf(a) ?? Number.MAX_SAFE_INTEGER) - (roundLabelOf(b) ?? Number.MAX_SAFE_INTEGER)
  ));
  const otFactor = computeRecordEvidenceOtFactor(mission);
  const explicitObservations = new Map();
  const derivedObservations = new Map();
  rounds.forEach((round) => {
    if (round.id === excludeRoundId) return;
    const corrections = round?.corrections || {};
    const recordKind = String(corrections.recordKind || 'combined');
    const shotNumbers = getRecordEvidenceShotNumbers(round);
    const explicitValue = parseExplicitDeflection(corrections.observedDeflection);
    if (recordKind !== 'correction' && explicitValue != null) {
      shotNumbers.forEach((shotNumber) => {
        explicitObservations.set(shotNumber, {
          side: corrections.observedDeflectionSide || (explicitValue === 0 ? '' : 'ซ้าย'),
          value: String(explicitValue),
        });
      });
    }
    if (recordKind === 'observation') return;
    const derived = deriveObservationFromCorrection({
      correction: {
        id: round.id,
        fireType: corrections.fireType,
        correctionDeflection: corrections.correctionDeflection,
        correctionRangeSide: corrections.correctionRangeSide,
        roundsToFire: round?.ammo?.roundLabel || corrections.roundLabel || round.roundSeq,
      },
      otFactor,
      sourceId: round.id,
    });
    if (!derived || explicitObservations.has(derived.roundLabel)) return;
    derivedObservations.set(derived.roundLabel, {
      side: derived.observedDeflectionSide,
      value: derived.observedDeflection,
    });
  });

  const shotRecords = new Map();
  const addShotRecords = (round, { observationOnly = false } = {}) => {
    if (round.id === excludeRoundId) return;
    const corrections = round?.corrections || {};
    const fireType = corrections.fireType || 'ปรับการยิง';
    if (fireType === 'จบภารกิจ' || fireType === 'ยิงซ้ำ') return;
    const shotNumbers = getRecordEvidenceShotNumbers(round);
    if (!shotNumbers.length) return;
    const recordKind = String(corrections.recordKind || 'combined');
    shotNumbers.forEach((shotNumber) => {
      if (observationOnly && shotRecords.has(shotNumber)) return;
      const observation = normalizeRecordEvidenceDeflectionObservation(explicitObservations.get(shotNumber)
        || derivedObservations.get(shotNumber)
        || null);
      const candidate = {
        key: `evidence-shot-${shotNumber}`,
        sortOrder: shotNumber,
        label: `นัด ${shotNumber}`,
        fireType,
        shotCount: 1,
        side: observation?.side || '',
        value: observation?.value ?? '',
        sourceRank: ((explicitObservations.has(shotNumber) || derivedObservations.has(shotNumber)) ? 4 : 0)
          + (recordKind === 'combined' ? 2 : recordKind === 'observation' ? 1 : 0),
      };
      const current = shotRecords.get(shotNumber);
      if (!current || candidate.sourceRank > current.sourceRank) shotRecords.set(shotNumber, candidate);
    });
  };
  rounds.forEach((round) => {
    const recordKind = String(round?.corrections?.recordKind || 'combined');
    if (recordKind !== 'observation') addShotRecords(round);
  });
  rounds.forEach((round) => {
    const recordKind = String(round?.corrections?.recordKind || 'combined');
    if (recordKind === 'observation') addShotRecords(round, { observationOnly: true });
  });

  const deflectionRecords = [...shotRecords.values()]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((record) => ({
      ...record,
      signed: signedRecordEvidenceDeflectionValue(record.side, record.value),
      display: formatSignedDeflection(record.side, record.value),
    }))
    .map(({ sourceRank, sortOrder, ...record }) => record);

  const timeRecords = rounds.flatMap((round) => {
    if (round.id === excludeRoundId || normalizeFuzePhase(round?.ammo?.fuze) !== 'time') return [];
    const corrections = round?.corrections || {};
    if (corrections.fireType === 'จบภารกิจ') return [];
    const count = Math.max(0, Number(round?.ammo?.count) || 0);
    const start = roundLabelOf(round) ?? 1;
    return Array.from({ length: count }, (_, index) => ({
      key: `saved-${round.id}-shot-${index}`,
      label: `นัด ${start + index}`,
      defaultType: index === 0 ? (corrections.burstHeightType || '') : '',
      defaultValue: index === 0 && corrections.burstHeightType === 'อ'
        ? (corrections.burstHeightValue ?? '')
        : '',
    }));
  });

  return { otFactor, deflectionRecords, timeRecords };
}

function observationShotNumber(round = {}) {
  const explicit = Number(round?.corrections?.observedShotNumber);
  if (Number.isInteger(explicit) && explicit > 0) return explicit;
  return getRecordEvidenceShotNumbers(round)[0] ?? null;
}

function isObservationOnlyRound(round = {}) {
  return String(round?.corrections?.recordKind || '').trim().toLowerCase() === 'observation';
}

function normalizeFiredShotNumbers(mission = {}, firedShotNumbers = [], context = null) {
  const explicit = (Array.isArray(firedShotNumbers) ? firedShotNumbers : [])
    .map(Number)
    .filter((shotNumber) => Number.isInteger(shotNumber) && shotNumber > 0);
  if (explicit.length) return [...new Set(explicit)].sort((left, right) => left - right);
  return [...new Set((mission?.fireEvents || [])
    .filter((event) => !context || (
      String(event?.firingPointId || '') === String(context.firingPointId || '')
      && String(event?.firingUnitId || '') === String(context.firingUnitId || '')
    ))
    .map((event) => Number(event?.shotNumber))
    .filter((shotNumber) => Number.isInteger(shotNumber) && shotNumber > 0))]
    .sort((left, right) => left - right);
}

export function buildManualObservationEvidenceData(mission = {}, {
  firedShotNumbers = [],
  context = null,
} = {}) {
  const rounds = (mission?.rounds || []).filter((round) => !context || (
    String(round?.firingPointId || '') === String(context.firingPointId || '')
    && String(round?.firingUnitId || '') === String(context.firingUnitId || '')
  ));
  const actualShots = normalizeFiredShotNumbers(mission, firedShotNumbers, context);
  const observationByShot = new Map();
  rounds.forEach((round) => {
    if (!isObservationOnlyRound(round)) return;
    const shotNumber = observationShotNumber(round);
    if (shotNumber != null) observationByShot.set(shotNumber, round);
  });

  const correctionByShot = new Map();
  rounds.forEach((round) => {
    if (isObservationOnlyRound(round)) return;
    getRecordEvidenceShotNumbers(round).forEach((shotNumber) => correctionByShot.set(shotNumber, round));
  });
  const initialAmmo = {
    shell: mission?.fireOrder?.projectile || mission?.fireOrder?.shell || mission?.cff?.projectile || 'รบ.',
    fuze: mission?.fireOrder?.fuze || mission?.cff?.fuze || 'Q',
  };

  const records = actualShots.map((shotNumber) => {
    const observation = observationByShot.get(shotNumber) || null;
    const sourceRound = correctionByShot.get(shotNumber) || null;
    const ammo = {
      shell: observation?.ammo?.shell || sourceRound?.ammo?.shell || initialAmmo.shell,
      fuze: observation?.ammo?.fuze || sourceRound?.ammo?.fuze || initialAmmo.fuze,
    };
    const corrections = observation?.corrections || {};
    const savedTimeObservation = normalizeSavedTimeObservation(corrections);
    return {
      key: `fired-shot-${shotNumber}`,
      shotNumber,
      label: `นัด ${shotNumber}`,
      fireType: sourceRound?.corrections?.fireType || 'ปรับการยิง',
      shotCount: 1,
      shell: ammo.shell,
      fuze: ammo.fuze,
      side: corrections.observedDeflectionSide || corrections.observerObservedDeflectionSide || '',
      value: corrections.observedDeflection ?? corrections.observerObservedDeflection ?? '',
      burstHeightType: savedTimeObservation.type,
      burstHeightValue: savedTimeObservation.value,
    };
  });

  const deflectionRecords = records
    .filter((record) => normalizeFuzePhase(record.fuze) !== 'time')
    .map((record) => ({
      ...record,
      signed: signedRecordEvidenceDeflectionValue(record.side, record.value),
      display: formatSignedDeflection(record.side, record.value),
    }));
  const timeRecords = records
    .filter((record) => normalizeFuzePhase(record.fuze) === 'time')
    .map((record) => ({
      ...record,
      defaultType: record.burstHeightType,
      defaultValue: record.burstHeightValue,
    }));

  return {
    otFactor: computeRecordEvidenceOtFactor(mission),
    deflectionRecords,
    timeRecords,
    firedShotNumbers: actualShots,
  };
}

export function formatSignedDeflection(side, value) {
  const numericValue = parseExplicitDeflection(value);
  if (numericValue == null) return '—';
  if (numericValue === 0) return '0';
  if (!side) return '—';
  return `${side} ${Math.abs(numericValue)}`;
}

function formatShortSignedDeflection(side, value) {
  const numericValue = parseExplicitDeflection(value);
  if (numericValue == null) return '—';
  if (numericValue === 0) return '0';
  if (!side) return '—';
  return `${side === 'ซ้าย' ? 'ซ' : 'ข'} ${Math.abs(numericValue)}`;
}

function formatDirectionalNumber(value) {
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) return '—';
  if (numericValue === 0) return '0';
  const magnitude = Math.abs(numericValue);
  const text = Number.isInteger(magnitude)
    ? String(magnitude)
    : magnitude.toFixed(2).replace(/\.?0+$/, '');
  return `${numericValue < 0 ? 'ข' : 'ซ'} ${text}`;
}

export function getRecordEvidenceRangeCorrection(sign, amount) {
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount === 0) {
    return { side: null, value: null, label: '—' };
  }
  const side = sign === '-' ? 'ลด' : 'เพิ่ม';
  return { side, value: numericAmount, label: `${side} ${numericAmount}` };
}

export function getRecordEvidenceConsiderationCount(record) {
  return getRecordEvidenceConsiderationCountShared(record);
}

export function computeRecordEvidenceDeflection(records = [], selectedKeys = [], otFactor) {
  return computeRecordEvidenceDeflectionShared(records, selectedKeys, otFactor);
}

function formatPlainNumber(value) {
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) return '—';
  if (numericValue === 0) return '0';
  return Number.isInteger(numericValue)
    ? String(numericValue)
    : numericValue.toFixed(2).replace(/\.?0+$/, '');
}

function roundToNearestFive(value) {
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) return null;
  const rounded = Math.sign(numericValue) * Math.round(Math.abs(numericValue) / 5) * 5;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function getTimeShotValue(record, shotDrafts) {
  const draft = shotDrafts[record.key] || {};
  return {
    type: draft.type ?? record.defaultType ?? '',
    value: draft.value ?? record.defaultValue ?? '',
  };
}

export function computeRecordEvidenceTimeBurst(records = [], selectedKeys = [], shotDrafts = {}, conditionKey, otFactor) {
  const condition = RECORD_EVIDENCE_TIME_CONDITIONS.find((item) => item.key === conditionKey) || null;
  const selectedRecords = records
    .filter((record) => selectedKeys.includes(record.key))
    .map((record) => ({ ...record, ...getTimeShotValue(record, shotDrafts) }));
  const airRecords = selectedRecords.filter((record) => record.type === 'อ' && Number.isFinite(Number(record.value)));
  const impactRecords = selectedRecords.filter((record) => record.type === 'ท');
  const invalidRecords = selectedRecords.filter((record) => (
    record.type !== 'ท' && !(record.type === 'อ' && Number.isFinite(Number(record.value)))
  ));
  const base = {
    valid: false,
    label: '—',
    correctionBurst: '—',
    correctionBurstDirection: '',
    condition,
    selectedCount: selectedRecords.length,
    airCount: airRecords.length,
    impactCount: impactRecords.length,
    sumDisplay: '—',
    quotientDisplay: '—',
    productDisplay: '—',
    adjustedDisplay: '—',
    roundedDisplay: '—',
  };
  if (!condition) return base;
  if (condition.mode === 'none') return { ...base, valid: true };
  if (condition.mode === 'fixed-up') {
    const correctionLabel = `สูงขึ้น ${condition.correctionValue}`;
    return { ...base, valid: true, label: correctionLabel, correctionBurst: correctionLabel, correctionBurstDirection: 'สูงขึ้น', roundedDisplay: correctionLabel };
  }
  if (selectedRecords.length !== RECORD_EVIDENCE_DENOMINATOR || invalidRecords.length > 0) return base;
  if (airRecords.length !== condition.air || impactRecords.length !== condition.impact) return base;
  const numericFactor = Number(otFactor);
  if (!Number.isFinite(numericFactor)) return base;
  const sum = airRecords.reduce((total, record) => total + Number(record.value), 0);
  const quotient = sum / RECORD_EVIDENCE_DENOMINATOR;
  const product = quotient * numericFactor;
  const adjusted = product - 20;
  const rounded = roundToNearestFive(adjusted);
  if (rounded == null) return base;
  const direction = rounded > 0 ? 'ต่ำลง' : rounded < 0 ? 'สูงขึ้น' : '';
  const label = direction ? `${direction} ${Math.abs(rounded)}` : '—';
  return {
    ...base,
    valid: true,
    label,
    correctionBurst: label,
    correctionBurstDirection: direction,
    sumDisplay: String(sum),
    quotientDisplay: formatPlainNumber(quotient),
    productDisplay: formatPlainNumber(product),
    adjustedDisplay: formatPlainNumber(adjusted),
    roundedDisplay: label,
  };
}

function UnderlineToggle({ value, onChange, options }) {
  return (
    <div className="record-evidence-tabs" role="tablist">
      {options.map((option) => (
        <button key={option.value} type="button" role="tab" aria-selected={value === option.value} className={value === option.value ? 'active' : ''} onClick={() => onChange(option.value)}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

const RECORD_EVIDENCE_OBSERVATION_DIRECTIONS = ['ซ้าย', 'ขวา', '0'];

function nextObservationDirection(current) {
  const normalized = RECORD_EVIDENCE_OBSERVATION_DIRECTIONS.includes(current) ? current : 'ซ้าย';
  const index = RECORD_EVIDENCE_OBSERVATION_DIRECTIONS.indexOf(normalized);
  return RECORD_EVIDENCE_OBSERVATION_DIRECTIONS[(index + 1) % RECORD_EVIDENCE_OBSERVATION_DIRECTIONS.length];
}

function Fraction({ numerator, denominator = RECORD_EVIDENCE_DENOMINATOR }) {
  return (
    <span className="record-evidence-fraction">
      <span className="record-evidence-fraction-numerator">{numerator || '—'}</span>
      <span className="record-evidence-fraction-denominator">{denominator}</span>
    </span>
  );
}

function formatTimeShotDisplay(type, value) {
  if (type === 'ท') return 'กระทบแตก';
  if (type === 'อ') return value === '' || value == null ? 'แตกอากาศ —' : `แตกอากาศ ${value}`;
  return 'รอใส่';
}

function TimePanel({ records, selectedKeys, setSelectedKeys, shotDrafts, setShotDrafts, conditionKey, setConditionKey, result, otFactor }) {
  const selectedSet = new Set(selectedKeys);
  const updateShot = (key, patch) => setShotDrafts((prev) => ({ ...prev, [key]: { ...(prev[key] || {}), ...patch } }));
  const toggleShot = (key, disabled) => {
    if (disabled) return;
    setSelectedKeys((prev) => (
      prev.includes(key) ? prev.filter((item) => item !== key) : prev.length >= RECORD_EVIDENCE_DENOMINATOR ? prev : [...prev, key]
    ));
  };
  return (
    <div className="record-evidence-time-grid">
      <section className="record-evidence-time-left">
        <div className="record-evidence-panel-head">
          <div className="record-evidence-panel-title adjust-fire-pair-burst">สกต.</div>
          <div className="record-evidence-count">{selectedKeys.length}/4</div>
        </div>
        <div className="record-evidence-table-wrap">
          <table className="record-evidence-time-table">
            <thead><tr><th>นัดที่</th><th>สกต.</th><th aria-label="เลือก"></th></tr></thead>
            <tbody>
              {records.map((record) => {
                const shot = getTimeShotValue(record, shotDrafts);
                const checked = selectedSet.has(record.key);
                const isAirBurst = shot.type === 'อ';
                const disabled = !checked && selectedKeys.length >= RECORD_EVIDENCE_DENOMINATOR;
                return (
                  <tr key={record.key} className={`${checked ? 'checked' : ''} ${disabled ? 'disabled' : ''}`} onClick={() => toggleShot(record.key, disabled)}>
                    <td>{record.label}</td>
                    <td>
                      <div className={`record-evidence-time-shot ${isAirBurst ? 'airburst' : 'impact'}`}>
                        <div className="record-evidence-time-kind">
                          {[{ value: 'อ', label: 'แตกอากาศ' }, { value: 'ท', label: 'กระทบแตก' }].map((option) => (
                            <button key={option.value} type="button" className={shot.type === option.value ? 'active' : ''} onClick={(event) => { event.stopPropagation(); updateShot(record.key, { type: option.value, value: option.value === 'ท' ? '' : shot.value }); }}>{option.label}</button>
                          ))}
                        </div>
                        {shot.type === 'อ' ? (
                          <input value={shot.value} onClick={(event) => event.stopPropagation()} onChange={(event) => updateShot(record.key, { value: event.target.value })} inputMode="numeric" aria-label={`สูงกระสุนแตก ${record.label}`} placeholder="รอใส่" />
                        ) : <span>{formatTimeShotDisplay(shot.type, shot.value)}</span>}
                      </div>
                    </td>
                    <td><button type="button" className="record-evidence-check" role="checkbox" aria-checked={checked} onClick={(event) => { event.stopPropagation(); toggleShot(record.key, disabled); }} disabled={disabled} aria-label={`เลือก ${record.label}`}>{checked ? '✓' : ''}</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      <section className="record-evidence-time-right">
        <div className="record-evidence-panel-title adjust-fire-pair-burst">เงื่อนไข</div>
        <div className="record-evidence-time-conditions">
          {RECORD_EVIDENCE_TIME_CONDITIONS.map((condition) => {
            const active = conditionKey === condition.key;
            return <div key={condition.key} role="status" aria-current={active ? 'true' : undefined} className={active ? 'active' : ''}><span className="record-evidence-checkmark">{active ? '✓' : ''}</span><span>{condition.label}</span></div>;
          })}
        </div>
        <div className="record-evidence-time-result adjust-fire-pair-burst">
          <div className="record-evidence-time-result-main">{result.label}</div>
          {conditionKey === 'air4' ? <div className="record-evidence-time-formula">({result.sumDisplay} / 4) × {otFactor || '—'} - 20 = {result.adjustedDisplay} → {result.roundedDisplay}</div> : null}
        </div>
      </section>
    </div>
  );
}

export default function RecordEvidenceModalContent({
  fuzeMode, setFuzeMode, rangeSign, setRangeSign, rangeAmount, setRangeAmount,
  deflectionRecords, selectedDeflectionKeys, setSelectedDeflectionKeys,
  timeRecords, selectedTimeShotKeys, setSelectedTimeShotKeys, timeShotDrafts,
  setTimeShotDrafts, timeCondition, setTimeCondition, otFactor, sourceLabel,
  savedSnapshot, onSave, saving, observationDrafts = {}, setObservationDrafts = () => {},
}) {
  const rangeCorrection = getRecordEvidenceRangeCorrection(rangeSign, rangeAmount);
  const editableDeflectionRecords = deflectionRecords.map((record) => {
    const draft = observationDrafts[record.key] || {};
    const side = draft.side ?? record.side ?? '';
    const value = draft.value ?? record.value ?? '';
    return {
      ...record,
      side,
      value,
      signed: signedRecordEvidenceDeflectionValue(side, value),
      display: formatSignedDeflection(side, value),
    };
  });
  const selectedTimeSet = new Set(selectedTimeShotKeys);
  const selectedTimeValues = timeRecords
    .filter((record) => selectedTimeSet.has(record.key))
    .map((record) => getTimeShotValue(record, timeShotDrafts));
  const timeReady = selectedTimeValues.length === RECORD_EVIDENCE_DENOMINATOR
    && selectedTimeValues.every((shot) => shot.type === 'ท' || (shot.type === 'อ' && Number.isFinite(Number(shot.value))));
  const airCount = selectedTimeValues.filter((shot) => shot.type === 'อ').length;
  const inferredTimeCondition = timeReady
    ? ({ 4: 'air4', 3: 'air3-impact1', 2: 'air2-impact2', 1: 'air1-impact3' }[airCount] || '')
    : '';
  const deflectionResult = computeRecordEvidenceDeflection(editableDeflectionRecords, selectedDeflectionKeys, otFactor);
  const timeResult = computeRecordEvidenceTimeBurst(timeRecords, selectedTimeShotKeys, timeShotDrafts, inferredTimeCondition, otFactor);
  const selectedSet = new Set(selectedDeflectionKeys);
  const selectedShotCount = editableDeflectionRecords.filter((record) => selectedSet.has(record.key)).reduce((sum, record) => sum + getRecordEvidenceConsiderationCount(record), 0);
  const selectedDeflectionsValid = selectedShotCount > 0 && editableDeflectionRecords
    .filter((record) => selectedSet.has(record.key))
    .every((record) => Number.isFinite(record.signed));
  const canSave = fuzeMode === 'Q' ? selectedDeflectionsValid : (timeReady && timeResult.valid);
  const toggleRecord = (key) => {
    setSelectedDeflectionKeys((prev) => {
      if (prev.includes(key)) return prev.filter((item) => item !== key);
      const record = editableDeflectionRecords.find((item) => item.key === key);
      const shotCount = getRecordEvidenceConsiderationCount(record);
      const current = editableDeflectionRecords.filter((item) => prev.includes(item.key)).reduce((sum, item) => sum + getRecordEvidenceConsiderationCount(item), 0);
      return shotCount <= 0 || shotCount > RECORD_EVIDENCE_DENOMINATOR || current + shotCount > RECORD_EVIDENCE_DENOMINATOR ? prev : [...prev, key];
    });
  };
  const updateDeflectionObservation = (key, patch) => {
    setObservationDrafts((prev) => ({
      ...prev,
      [key]: { ...(prev[key] || {}), ...patch },
    }));
  };
  return (
    <div className="record-evidence-surface">
      <div className="record-evidence-topbar">
        <UnderlineToggle value={fuzeMode} onChange={setFuzeMode} options={[{ value: 'Q', label: formatFuzeLabel('Q') }, { value: 'TIME', label: formatFuzeLabel('TIME') }]} />
        <div className="record-evidence-source-row">
          <div className="record-evidence-source">{sourceLabel || '—'}</div>
          {savedSnapshot?.hasSaved ? <div className="record-evidence-saved-summary" aria-label="ค่าที่บันทึกไว้"><span className="record-evidence-saved-label">ค่าที่บันทึกไว้</span><span className="record-evidence-saved-chip adjust-fire-pair-range">แก้ทางระยะ {savedSnapshot.range}</span><span className="record-evidence-saved-chip adjust-fire-pair-deflection">แก้ทางทิศ {savedSnapshot.deflection}</span><span className="record-evidence-saved-chip adjust-fire-pair-burst">แก้ สกต. {savedSnapshot.burst}</span></div> : null}
        </div>
      </div>
      {fuzeMode === 'Q' ? (
        <div className="record-evidence-grid">
          <section className="record-evidence-section record-evidence-range-panel">
            <div className="record-evidence-panel-title adjust-fire-pair-range">ทางระยะ</div>
            <div className="record-evidence-toggle-row">{[{ value: '+', label: 'เพิ่ม', tone: 'add' }, { value: '-', label: 'ลด', tone: 'drop' }].map((option) => <button key={option.value} type="button" className={`${rangeSign === option.value ? 'active' : ''} ${option.tone}`} onClick={() => setRangeSign(option.value)}>{option.label}</button>)}</div>
            <div className="record-evidence-toggle-row">{[0, 10, 20].map((option) => <button key={option} type="button" className={rangeAmount === option ? 'active' : ''} onClick={() => setRangeAmount(option)}>{option}</button>)}</div>
            <div className="record-evidence-result adjust-fire-pair-range">{rangeCorrection.label}</div>
          </section>
          <section className="record-evidence-section record-evidence-deflection-panel">
            <div className="record-evidence-panel-head"><div className="record-evidence-panel-title adjust-fire-pair-deflection">ทางทิศ</div><div className="record-evidence-count">{selectedShotCount}/4</div></div>
            <div className="record-evidence-table-wrap">
              <table className="record-evidence-deflection-table"><thead><tr><th>นัดที่</th><th>จำนวน</th><th>ผลการตรวจ</th></tr></thead><tbody>{editableDeflectionRecords.map((record) => {
                const checked = selectedSet.has(record.key);
                const shotCount = getRecordEvidenceConsiderationCount(record);
                const disabled = !checked && (shotCount <= 0 || shotCount > RECORD_EVIDENCE_DENOMINATOR || selectedShotCount + shotCount > RECORD_EVIDENCE_DENOMINATOR);
                const zero = Number(record.value) === 0 && String(record.value).trim() !== '';
                const direction = zero ? '0' : (record.side || 'ซ้าย');
                return <tr key={record.key} className={`${checked ? 'checked' : ''} ${disabled ? 'disabled' : ''}`} onClick={() => { if (!disabled) toggleRecord(record.key); }}><td><button type="button" className="record-evidence-check" role="checkbox" aria-checked={checked} disabled={disabled} aria-label={`เลือก ${record.label}`} onClick={(event) => { event.stopPropagation(); if (!disabled) toggleRecord(record.key); }}>{checked ? '✓' : ''}</button><span>{record.label}</span></td><td>{Number(record.shotCount) > 0 ? record.shotCount : '—'}</td><td><div className="record-evidence-observation-input" onClick={(event) => event.stopPropagation()}><button type="button" className="record-evidence-observation-side-toggle" aria-label={`ทิศผลการตรวจ ${record.label} ${direction} กดเพื่อสลับ`} title="กดเพื่อสลับ ซ้าย / ขวา / 0" onClick={() => { const value = nextObservationDirection(direction); updateDeflectionObservation(record.key, value === '0' ? { side: '', value: '0' } : { side: value, value: zero ? '' : record.value }); }}>{direction}</button><input type="number" min="0" inputMode="decimal" aria-label={`ค่าผลการตรวจ ${record.label}`} value={zero ? '0' : record.value} disabled={zero} onChange={(event) => updateDeflectionObservation(record.key, { side: record.side || 'ซ้าย', value: event.target.value })} /></div></td></tr>;
              })}</tbody></table>
            </div>
            <div className="record-evidence-formula-block"><div className="record-evidence-equation adjust-fire-pair-deflection"><Fraction numerator={deflectionResult.terms?.length ? deflectionResult.terms.join(' + ') : '—'} denominator={deflectionResult.denominator || '—'} /><span className="record-evidence-equals">=</span><Fraction numerator={deflectionResult.sumDisplay} denominator={deflectionResult.denominator || '—'} /><span className="record-evidence-equals">=</span><span className="record-evidence-inline-product">{deflectionResult.quotientDisplay} × {deflectionResult.otFactorDisplay}</span><span className="record-evidence-equals">=</span><strong className="record-evidence-final-product">{deflectionResult.productDisplay}</strong>{deflectionResult.productDisplay !== deflectionResult.roundedProductDisplay ? <><span className="record-evidence-round-arrow">→</span><strong className="record-evidence-final-product">{deflectionResult.roundedProductDisplay}</strong></> : null}</div></div>
          </section>
        </div>
      ) : <TimePanel records={timeRecords} selectedKeys={selectedTimeShotKeys} setSelectedKeys={setSelectedTimeShotKeys} shotDrafts={timeShotDrafts} setShotDrafts={setTimeShotDrafts} conditionKey={inferredTimeCondition} setConditionKey={setTimeCondition} result={timeResult} otFactor={otFactor} />}
      <footer className="record-evidence-footer"><button type="button" className="record-evidence-save-btn" onClick={onSave} disabled={saving || !canSave}>{saving ? 'กำลังบันทึก...' : 'บันทึก'}</button></footer>
    </div>
  );
}
