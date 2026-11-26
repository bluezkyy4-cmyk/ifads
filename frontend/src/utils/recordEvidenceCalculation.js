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

export function getRecordEvidenceConsiderationCount(record) {
  const shotCount = Number(record?.shotCount);
  return Number.isFinite(shotCount) && shotCount > 0 ? shotCount : 0;
}

export function computeRecordEvidenceDeflection(records = [], selectedKeys = [], otFactor) {
  const numericFactor = Number(otFactor);
  const selectedRecords = records.filter((record) => selectedKeys.includes(record.key));
  const expanded = selectedRecords.flatMap((record) => (
    Array.from({ length: getRecordEvidenceConsiderationCount(record) }, () => ({
      signed: record.signed,
      label: formatShortSignedDeflection(record.side, record.value),
    }))
  )).filter((item) => Number.isFinite(item.signed));
  const denominator = expanded.length;
  const terms = expanded.map((item) => item.label);
  const total = expanded.reduce((sum, item) => sum + item.signed, 0);
  const quotient = denominator ? total / denominator : null;
  const otFactorValue = Number.isFinite(numericFactor) ? numericFactor : null;
  const raw = quotient != null && otFactorValue != null ? quotient * otFactorValue : null;
  const rounded = raw == null ? null : roundHalfToEven(raw, 1);
  const base = {
    terms,
    signedSum: denominator ? total : null,
    quotient,
    otFactorValue,
    product: raw,
    roundedProduct: rounded,
    sumDisplay: denominator ? formatDirectionalNumber(total) : '—',
    quotientDisplay: quotient == null ? '—' : formatDirectionalNumber(quotient),
    otFactorDisplay: otFactorValue == null ? '—' : String(otFactorValue),
    productDisplay: raw == null ? '—' : formatDirectionalNumber(raw),
    roundedProductDisplay: rounded == null ? '—' : formatDirectionalNumber(rounded),
    shotCount: denominator,
    denominator,
  };
  if (!Number.isFinite(numericFactor) || numericFactor === 0 || !denominator || quotient == null) {
    return { ...base, raw: null, rounded: null, label: '—' };
  }
  if (!Number.isFinite(rounded) || rounded === 0) return { ...base, raw, rounded, label: '—' };
  return { ...base, raw, rounded, label: `${rounded < 0 ? 'ขวา' : 'ซ้าย'} ${Math.abs(rounded)}` };
}
