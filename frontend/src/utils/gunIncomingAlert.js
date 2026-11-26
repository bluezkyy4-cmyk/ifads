function sameId(left, right) {
  return String(left || '') === String(right || '');
}

export function matchesGunIncomingAlert(alert, mapping) {
  if (!alert || !mapping || mapping.active === false) return false;
  const gunNumber = Number(mapping.gunNumber);
  const operationalUnitIds = new Set([
    mapping.firingUnitId,
    ...(mapping.firingUnit?.platoonUnits || [])
      .filter((unit) => (unit.gunMvvs || []).some((row) => Number(row?.gun) === gunNumber))
      .map((unit) => unit.id),
  ].filter(Boolean).map(String));
  return sameId(alert.scenarioId, mapping.scenarioId)
    && operationalUnitIds.has(String(alert.firingUnitId || ''))
    && Number(alert.gunNumber) === gunNumber;
}

export function gunIncomingAlertDedupKeys(alert) {
  if (!alert) return [];
  return [
    alert.commandId ? `command:${alert.commandId}` : null,
    alert.dispatchId ? `dispatch:${alert.dispatchId}` : null,
  ].filter(Boolean);
}

export function gunlineEvidenceDedupKeys(update) {
  if (!update) return [];
  return [
    update.isNewCommand && update.commandId ? `command:${update.commandId}` : null,
    update.record?.dispatchId ? `dispatch:${update.record.dispatchId}` : null,
  ].filter(Boolean);
}

export function shouldSuppressGunlineEvidenceAlert(update, dedupEntries, now = Date.now()) {
  if (!(dedupEntries instanceof Map)) return false;
  dedupEntries.forEach((expiresAt, key) => {
    if (Number(expiresAt) <= now) dedupEntries.delete(key);
  });
  return gunlineEvidenceDedupKeys(update).some((key) => Number(dedupEntries.get(key) || 0) > now);
}
