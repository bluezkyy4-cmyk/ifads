const isPresent = (value) => value !== null
  && value !== undefined
  && String(value).trim() !== '';

export function normalizeSavedTimeObservation(corrections = {}) {
  const explicitType = String(corrections?.burstHeightType || '').trim();
  if (explicitType === 'ท') return { type: 'ท', value: '' };
  if (explicitType === 'อ') {
    return {
      type: 'อ',
      value: corrections?.burstHeightValue ?? '',
    };
  }

  const legacy = String(corrections?.burstHeight || '').trim();
  if (legacy === 'ท') return { type: 'ท', value: '' };
  const airMatch = legacy.match(/^อ(?:\s+(-?\d+(?:\.\d+)?))?$/);
  if (airMatch) return { type: 'อ', value: airMatch[1] ?? '' };

  const observedBurst = corrections?.observedBurst ?? corrections?.observerObservedBurst;
  if (isPresent(observedBurst) && Number.isFinite(Number(observedBurst))) {
    const numericBurst = Number(observedBurst);
    if (numericBurst === 0) return { type: 'ท', value: '' };
    return { type: 'อ', value: Math.abs(numericBurst) };
  }
  return { type: '', value: '' };
}

function hasCompleteDeflection(record = {}) {
  if (!isPresent(record.value) || !Number.isFinite(Number(record.value))) return false;
  if (Number(record.value) === 0) return true;
  return ['ซ้าย', 'ขวา'].includes(String(record.side || '').trim());
}

function hasCompleteTimeObservation(record = {}) {
  if (record.defaultType === 'ท') return true;
  return record.defaultType === 'อ'
    && isPresent(record.defaultValue)
    && Number.isFinite(Number(record.defaultValue));
}

export function buildRecordEvidenceOpenState(evidenceData = {}) {
  const deflectionRecords = Array.isArray(evidenceData.deflectionRecords)
    ? evidenceData.deflectionRecords
    : [];
  const timeRecords = Array.isArray(evidenceData.timeRecords)
    ? evidenceData.timeRecords
    : [];

  return {
    observationDrafts: Object.fromEntries(deflectionRecords.map((record) => [record.key, {
      side: record.side || '',
      value: record.value ?? '',
    }])),
    timeShotDrafts: Object.fromEntries(timeRecords.map((record) => [record.key, {
      type: record.defaultType || '',
      value: record.defaultValue ?? '',
    }])),
    selectedDeflectionKeys: deflectionRecords
      .filter(hasCompleteDeflection)
      .slice(-4)
      .map((record) => record.key),
    selectedTimeShotKeys: timeRecords
      .filter(hasCompleteTimeObservation)
      .slice(-4)
      .map((record) => record.key),
  };
}

export function mergeRecordEvidenceDrafts(currentDrafts = {}, savedDrafts = {}) {
  const merged = { ...currentDrafts };
  Object.entries(savedDrafts).forEach(([key, saved]) => {
    const current = currentDrafts[key];
    if (!current) {
      merged[key] = saved;
      return;
    }
    merged[key] = { ...current };
    Object.entries(saved || {}).forEach(([field, value]) => {
      if (!isPresent(current[field]) && isPresent(value)) merged[key][field] = value;
    });
  });
  return merged;
}
