const STANDARD_TEMP_K = 288;
const STANDARD_TEMP_K10 = STANDARD_TEMP_K * 10;

function numericOrNull(value) {
  if (value == null || value === '') return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

export function normalizeMetTemperature(rawTemperature) {
  const raw = numericOrNull(rawTemperature);
  if (raw == null || raw <= 0) {
    return {
      raw,
      kelvin: STANDARD_TEMP_K,
      airTempPercent: 100,
      source: 'standard-fallback',
    };
  }

  if (raw >= 1000) {
    const kelvin = raw / 10;
    return {
      raw,
      kelvin,
      airTempPercent: Math.round((raw / STANDARD_TEMP_K10) * 100),
      source: 'kelvin-x10',
    };
  }

  if (raw >= 100) {
    return {
      raw,
      kelvin: raw,
      airTempPercent: Math.round((raw / STANDARD_TEMP_K) * 100),
      source: 'kelvin',
    };
  }

  return {
    raw,
    kelvin: STANDARD_TEMP_K,
    airTempPercent: 100,
    source: 'invalid-low-fallback',
  };
}

export function isLegacyBadMetTemperatureEvidence(evidence = {}) {
  const raw = numericOrNull(evidence.metTemperatureRaw ?? evidence._metTemperatureRaw);
  const airTempPercent = numericOrNull(evidence.airTempPercent ?? evidence._airTempPct);
  return raw != null
    && raw >= 100
    && raw < 1000
    && airTempPercent != null
    && airTempPercent <= 20;
}
