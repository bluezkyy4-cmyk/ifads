function normalizedValue(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  const numeric = Number(raw);
  if (!Number.isFinite(numeric)) return raw;
  if (numeric === 0) return '0';
  return String(Math.abs(numeric));
}

function directionalValue(direction, value) {
  const magnitude = normalizedValue(value);
  if (!magnitude) return '';
  if (magnitude === '0') return '0';
  return [String(direction || '').trim(), magnitude].filter(Boolean).join(' ');
}

function previousResultLabel(kind, shotNumber, value) {
  const shot = Number(shotNumber);
  const result = String(value || '').trim();
  if (!Number.isInteger(shot) || shot < 1 || !result) return '';
  return `${kind}นัดที่ ${shot} · ${result}`;
}

function correctionBurstValue(direction, value) {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  if (/^(สูงขึ้น|ต่ำลง)(?:\s|$)/.test(raw)) return raw;
  return directionalValue(direction, raw);
}

export function buildPreviousObservationHints(draft = null, shotNumber = null) {
  if (!draft) return { burst: '', range: '', deflection: '' };
  return {
    burst: previousResultLabel(
      'ผลการตรวจ',
      shotNumber,
      directionalValue(draft.observedBurstDirection, draft.observedBurst),
    ),
    range: previousResultLabel(
      'ผลการตรวจ',
      shotNumber,
      directionalValue(draft.observedRangeSide, draft.observedRange),
    ),
    deflection: previousResultLabel(
      'ผลการตรวจ',
      shotNumber,
      directionalValue(draft.observedDeflectionSide, draft.observedDeflection),
    ),
  };
}

export function buildPreviousCorrectionHints(draft = null, shotNumber = null) {
  if (!draft) return { burst: '', range: '', deflection: '' };
  const correctionDeflection = String(draft.correctionDeflection || '').trim();
  return {
    burst: previousResultLabel(
      'ผลการแก้',
      shotNumber,
      correctionBurstValue(draft.correctionBurstDirection, draft.correctionBurst),
    ),
    range: previousResultLabel(
      'ผลการแก้',
      shotNumber,
      directionalValue(draft.correctionRangeSide, draft.correctionRange),
    ),
    deflection: previousResultLabel('ผลการแก้', shotNumber, correctionDeflection),
  };
}
