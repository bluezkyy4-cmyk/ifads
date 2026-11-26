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

function magnitude(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? Math.abs(parsed) : null;
}

export function fillBlankObserverObservationWithZeros(draft = {}, axisPolicy = {}) {
  const enabledValues = [
    axisPolicy.deflection !== false ? draft.observedDeflection : '',
    axisPolicy.range !== false ? draft.observedRange : '',
    axisPolicy.burst !== false ? draft.observedBurst : '',
  ];
  if (enabledValues.some((value) => String(value ?? '').trim() !== '')) return draft;
  return {
    ...draft,
    ...(axisPolicy.deflection !== false
      ? { observedDeflection: '0', observedDeflectionSide: '' }
      : {}),
    ...(axisPolicy.range !== false
      ? { observedRange: '0', observedRangeSide: '' }
      : {}),
    ...(axisPolicy.burst !== false
      ? { observedBurst: '0', observedBurstDirection: '' }
      : {}),
  };
}

export function fillBlankObserverCorrectionWithZeros(draft = {}, axisPolicy = {}) {
  const burstDirection = draft.correctionBurstDirection || 'สูงขึ้น';
  return {
    ...draft,
    ...(axisPolicy.deflection !== false && String(draft.correctionDeflection ?? '').trim() === ''
      ? { correctionDeflection: 'ไม่แก้' }
      : {}),
    ...(axisPolicy.range !== false && String(draft.correctionRange ?? '').trim() === ''
      ? {
          correctionRangeSide: draft.correctionRangeSide || 'เพิ่ม',
          correctionRange: '0',
        }
      : {}),
    ...(axisPolicy.burst !== false && String(draft.correctionBurst ?? '').trim() === ''
      ? {
          correctionBurst: `${burstDirection} 0`,
          correctionBurstDirection: burstDirection,
        }
      : {}),
  };
}

function oppositeDeflectionSide(side) {
  if (side === 'ซ้าย') return 'ขวา';
  if (side === 'ขวา') return 'ซ้าย';
  return '';
}

function parseCorrectionDeflection(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  if (raw === 'ไม่แก้' || raw === '0' || raw === '-' || raw === '—') {
    return { side: '', value: 0 };
  }
  const match = raw.match(/^(ซ้าย|ขวา)\s*(-?\d+(?:\.\d+)?)$/);
  if (!match) return null;
  return { side: match[1], value: Math.abs(Number(match[2])) };
}

export function isValidObserverOtFactor(value) {
  return Number.isFinite(Number(value)) && Number(value) > 0;
}

export function deriveCorrectionDeflectionFromObservation(side, value, otFactor) {
  const numericValue = magnitude(value);
  if (numericValue == null) return { value: '', derived: true };
  if (numericValue === 0) return { value: 'ไม่แก้', derived: true };
  if (!isValidObserverOtFactor(otFactor)) return { value: '', derived: false };
  const rounded = roundHalfToEven(numericValue * Number(otFactor), 10);
  if (rounded == null || rounded === 0) return { value: 'ไม่แก้', derived: true };
  const correctionSide = oppositeDeflectionSide(side);
  return {
    value: correctionSide ? `${correctionSide} ${Math.abs(rounded)}` : '',
    derived: Boolean(correctionSide),
  };
}

export function formatObserverDeflectionPreview(side, value, otFactor) {
  const numericValue = magnitude(value);
  if (numericValue == null) return '';
  const result = deriveCorrectionDeflectionFromObservation(side, numericValue, otFactor);
  if (!result.derived) return '';
  const observationLabel = numericValue === 0
    ? '0'
    : side ? `${side} ${numericValue}` : String(numericValue);
  const factorLabel = isValidObserverOtFactor(otFactor) ? String(Number(otFactor)) : '—';
  return `${observationLabel} × ฟตม. ${factorLabel} → ${result.value || '—'}`;
}

export function deriveObservationDeflectionFromCorrection(value, otFactor) {
  const parsed = parseCorrectionDeflection(value);
  if (!parsed) return { side: '', value: '', derived: true };
  if (parsed.value === 0) return { side: '', value: '0', derived: true };
  if (!isValidObserverOtFactor(otFactor)) return { side: '', value: '', derived: false };
  const rounded = roundHalfToEven(parsed.value / Number(otFactor), 1);
  const observationSide = oppositeDeflectionSide(parsed.side);
  return {
    side: rounded === 0 ? '' : observationSide,
    value: rounded == null ? '' : String(Math.abs(rounded)),
    derived: rounded != null && (rounded === 0 || Boolean(observationSide)),
  };
}

export function deriveCorrectionRangeFromObservation(side, value) {
  const numericValue = magnitude(value);
  if (numericValue == null) return { side: '', value: '' };
  return {
    side: side === 'หลัง' ? 'ลด' : side === 'หน้า' ? 'เพิ่ม' : '',
    value: String(numericValue),
  };
}

export function deriveObservationRangeFromCorrection(side, value) {
  const numericValue = magnitude(value);
  if (numericValue == null) return { side: '', value: '' };
  return {
    side: side === 'ลด' ? 'หลัง' : side === 'เพิ่ม' ? 'หน้า' : '',
    value: String(numericValue),
  };
}

export function deriveCorrectionBurstFromObservation(direction, value) {
  const numericValue = magnitude(value);
  if (numericValue == null) return { direction: '', value: '', label: '' };
  const correctionDirection = direction === 'ต่ำ' ? 'สูงขึ้น' : direction === 'สูง' ? 'ต่ำลง' : '';
  return {
    direction: correctionDirection,
    value: String(numericValue),
    label: correctionDirection ? `${correctionDirection} ${numericValue}` : '',
  };
}

export function deriveCorrectionDraftFromObservation(draft = {}, otFactor) {
  const next = {};
  if (String(draft.observedDeflection ?? '').trim() !== '') {
    next.correctionDeflection = deriveCorrectionDeflectionFromObservation(
      draft.observedDeflectionSide,
      draft.observedDeflection,
      otFactor,
    ).value;
  }
  if (String(draft.observedRange ?? '').trim() !== '') {
    const range = deriveCorrectionRangeFromObservation(draft.observedRangeSide, draft.observedRange);
    next.correctionRangeSide = range.side;
    next.correctionRange = range.value;
  }
  if (String(draft.observedBurst ?? '').trim() !== '') {
    const burst = deriveCorrectionBurstFromObservation(draft.observedBurstDirection, draft.observedBurst);
    next.correctionBurst = burst.label;
    next.correctionBurstDirection = burst.direction;
  }
  return next;
}

export function deriveObservationBurstFromCorrection(direction, value) {
  const numericValue = magnitude(value);
  if (numericValue == null) return { direction: '', value: '' };
  return {
    direction: direction === 'ต่ำลง' ? 'สูง' : direction === 'สูงขึ้น' ? 'ต่ำ' : '',
    value: String(numericValue),
  };
}

export function buildObserverPairFieldsForSave(draft = {}, existingRecordKind = 'correction') {
  const observedDeflection = magnitude(draft.observedDeflection);
  const observedRange = magnitude(draft.observedRange);
  const observedBurst = magnitude(draft.observedBurst);
  const correctionRange = magnitude(draft.correctionRange) ?? 0;
  const hasObservation = observedDeflection != null || observedRange != null || observedBurst != null;
  const observedDeflectionSide = observedDeflection == null || observedDeflection === 0
    ? null
    : (draft.observedDeflectionSide || null);
  const observedRangeSide = observedRange == null ? null : (draft.observedRangeSide || null);
  const observedBurstDirection = observedBurst == null ? null : (draft.observedBurstDirection || null);

  return {
    recordKind: hasObservation ? 'combined' : (existingRecordKind || 'correction'),
    observedDeflection,
    observedDeflectionSide,
    observedRange,
    observedRangeSide,
    observedBurst,
    observedBurstDirection,
    observerObservedDeflection: observedDeflection,
    observerObservedDeflectionSide: observedDeflectionSide,
    observerObservedRange: observedRange,
    observerObservedRangeSide: observedRangeSide,
    observerObservedBurst: observedBurst,
    observerObservedBurstDirection: observedBurstDirection,
    correctionRangeSide: correctionRange === 0 ? null : (draft.correctionRangeSide || null),
    correctionRange,
  };
}

export function buildObserverCorrectionFieldsForSend(
  draft = {},
  sendModes = {},
  existingCorrections = null,
) {
  const hasExisting = Boolean(
    existingCorrections
    && typeof existingCorrections === 'object'
    && !Array.isArray(existingCorrections),
  );
  const preserveOrZero = (enabled, existingValue, zeroValue, draftValue) => {
    if (enabled) return draftValue;
    if (hasExisting) return existingValue ?? null;
    return zeroValue;
  };
  const sendDeflection = sendModes.deflection !== false;
  const sendRange = sendModes.range !== false;
  const sendBurst = sendModes.burst !== false;
  const rangeValue = magnitude(draft.correctionRange);
  const burstDirection = draft.correctionBurstDirection || 'สูงขึ้น';

  return {
    correctionDeflection: preserveOrZero(
      sendDeflection,
      existingCorrections?.correctionDeflection,
      'ไม่แก้',
      draft.correctionDeflection || null,
    ),
    correctionRangeSide: preserveOrZero(
      sendRange,
      existingCorrections?.correctionRangeSide,
      draft.correctionRangeSide || 'เพิ่ม',
      draft.correctionRangeSide || 'เพิ่ม',
    ),
    correctionRange: preserveOrZero(
      sendRange,
      existingCorrections?.correctionRange,
      0,
      rangeValue,
    ),
    correctionBurst: preserveOrZero(
      sendBurst,
      existingCorrections?.correctionBurst,
      `${burstDirection} 0`,
      draft.correctionBurst || null,
    ),
    correctionBurstDirection: preserveOrZero(
      sendBurst,
      existingCorrections?.correctionBurstDirection,
      burstDirection,
      draft.correctionBurst ? burstDirection : null,
    ),
  };
}
