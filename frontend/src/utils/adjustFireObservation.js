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

function firstRoundNumber(value) {
  const match = String(value ?? '').match(/\d+/);
  if (!match) return null;
  const parsed = Number(match[0]);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseDeflectionCorrection(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  if (raw === '0' || raw === '-' || raw === '—' || raw === 'ไม่แก้') {
    return { zero: true, side: '', value: 0 };
  }
  const match = raw.match(/^(ซ้าย|ขวา)\s*(-?\d+(?:\.\d+)?)$/);
  if (!match) return null;
  const numericValue = Number(match[2]);
  if (!Number.isFinite(numericValue)) return null;
  if (numericValue === 0) return { zero: true, side: '', value: 0 };
  return {
    zero: false,
    side: match[1],
    value: Math.abs(numericValue),
  };
}

function getObservedRangeSide(correctionSide) {
  if (correctionSide === 'เพิ่ม') return 'หน้า';
  if (correctionSide === 'ลด') return 'หลัง';
  return '';
}

function getObservedDeflectionSide(correctionSide) {
  if (correctionSide === 'ซ้าย') return 'ขวา';
  if (correctionSide === 'ขวา') return 'ซ้าย';
  return '';
}

export function deriveObservationFromCorrection({
  correction = {},
  otFactor = null,
  sourceId = '',
} = {}) {
  const fireType = String(correction.fireType || '').trim();
  if (fireType === 'ยิงซ้ำ' || fireType === 'จบภารกิจ') return null;

  const correctionRoundLabel = firstRoundNumber(
    correction.roundsToFire
      ?? correction.roundLabel
      ?? correction.ammo?.roundLabel
      ?? correction.corrections?.roundLabel,
  );
  if (!Number.isFinite(correctionRoundLabel) || correctionRoundLabel <= 1) return null;

  const correctionDeflection = correction.correctionDeflection
    ?? correction.corrections?.correctionDeflection;
  const correctionRangeSide = String(
    correction.correctionRangeSide
      ?? correction.corrections?.correctionRangeSide
      ?? '',
  ).trim();
  const parsedDeflection = parseDeflectionCorrection(correctionDeflection);
  const observedRangeSide = getObservedRangeSide(correctionRangeSide);
  const numericOtFactor = Number(otFactor);
  const validOtFactor = Number.isFinite(numericOtFactor) && numericOtFactor > 0;

  let observedDeflection = '';
  let observedDeflectionSide = '';
  if (parsedDeflection?.zero) {
    observedDeflection = '0';
  } else if (parsedDeflection && validOtFactor) {
    const rounded = roundHalfToEven(parsedDeflection.value / numericOtFactor, 1);
    if (rounded != null) {
      observedDeflection = String(Math.abs(rounded));
      observedDeflectionSide = getObservedDeflectionSide(parsedDeflection.side);
    }
  } else if (!String(correctionDeflection ?? '').trim() && !observedRangeSide) {
    // A persisted correction row with no correction means the burst was on target.
    observedDeflection = '0';
  }

  if (!observedDeflection && !observedRangeSide) return null;

  const sourceKey = String(sourceId || correction.id || correction.roundId || correctionRoundLabel);
  const signature = JSON.stringify({
    sourceKey,
    correctionRoundLabel,
    correctionDeflection: String(correctionDeflection ?? '').trim(),
    correctionRangeSide,
    otFactor: validOtFactor ? numericOtFactor : null,
  });

  return {
    roundLabel: correctionRoundLabel - 1,
    observedDeflection,
    observedDeflectionSide,
    observedRangeSide: observedRangeSide || 'หน้า',
    observedRangeTouched: Boolean(observedRangeSide),
    hasObservedRangeSide: Boolean(observedRangeSide),
    autoDerived: true,
    autoDerivedSourceId: sourceKey,
    autoDerivedSourceRoundLabel: correctionRoundLabel,
    autoDerivedSignature: signature,
  };
}

function hasObservedDeflectionValue(value) {
  const normalized = String(value ?? '').trim();
  return normalized !== '' && normalized !== '-' && normalized !== '—';
}

export function applyDerivedObservationFallback(row = {}, derived = null) {
  if (!derived) return row;
  const shouldFillDeflection = !hasObservedDeflectionValue(row.observedDeflection)
    && hasObservedDeflectionValue(derived.observedDeflection);
  const shouldFillRange = !row.hasObservedRangeSide
    && !row.observedRangeTouched
    && derived.hasObservedRangeSide;
  if (!shouldFillDeflection && !shouldFillRange) return row;

  return {
    ...row,
    ...(shouldFillDeflection ? {
      observedDeflection: derived.observedDeflection,
      observedDeflectionSide: derived.observedDeflectionSide,
    } : {}),
    ...(shouldFillRange ? {
      observedRangeSide: derived.observedRangeSide,
      observedRangeTouched: true,
      hasObservedRangeSide: true,
    } : {}),
    autoDerived: true,
    autoDerivedSourceId: derived.autoDerivedSourceId,
    autoDerivedSourceRoundLabel: derived.autoDerivedSourceRoundLabel,
    autoDerivedSignature: derived.autoDerivedSignature,
  };
}
