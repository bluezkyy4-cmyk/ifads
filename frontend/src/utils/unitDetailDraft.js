export function unitDetailRecordSignature(record) {
  return record ? JSON.stringify(record) : '';
}

export function unitDetailFormSignature(form) {
  return JSON.stringify(form ?? null);
}

export function isUnitDetailEditing(mode) {
  return mode === 'edit' || mode === 'create';
}

export function hasUnitDetailDraftChanges(mode, form, baselineForm) {
  return isUnitDetailEditing(mode)
    && unitDetailFormSignature(form) !== unitDetailFormSignature(baselineForm);
}

export function reconcileUnitDetailRecord({ mode, selectedId, records, acceptedSignature }) {
  if (!selectedId) return { type: 'none', record: null, signature: '' };

  const record = (Array.isArray(records) ? records : [])
    .find((item) => String(item?.id) === String(selectedId)) || null;

  if (isUnitDetailEditing(mode)) {
    return { type: 'preserve', record, signature: unitDetailRecordSignature(record), missing: !record };
  }
  if (!record) return { type: 'reset', record: null, signature: '' };

  const signature = unitDetailRecordSignature(record);
  if (signature === acceptedSignature) return { type: 'none', record, signature };
  return { type: 'sync', record, signature };
}
