const BATTERY_ALIASES = new Set([
  'BATTERY',
  'BTRY',
  'กองร้อย',
  'ร้อย',
  'ร้อย.472',
  'ร้อย.ป.472',
]);

function jsonObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function firstPresent(...values) {
  return values.find((value) => value !== undefined && value !== null && String(value).trim() !== '');
}

function isBatteryUnitToFire(value) {
  return BATTERY_ALIASES.has(String(value || '').trim().toUpperCase());
}

function normalizeBatteryUnitLabel(value) {
  return String(value || '')
    .trim()
    .replace(/^ร้อย\.ป\./, 'ร้อย.')
    .replace(/^ร้อยป\./, 'ร้อย.')
    .replace(/^ร้อย\s*ป\./, 'ร้อย.');
}

function getIssuedFiringUnitId(fireOrder = {}) {
  const snapshotControls = jsonObject(jsonObject(fireOrder.computationSnapshot).controls);
  const setupControls = jsonObject(fireOrder.computationSetup);
  const controls = jsonObject(fireOrder.controls);
  return String(firstPresent(
    snapshotControls.selectedFiringUnitId,
    snapshotControls.firingUnitId,
    setupControls.selectedFiringUnitId,
    setupControls.firingUnitId,
    controls.selectedFiringUnitId,
    controls.firingUnitId,
  ) || '');
}

function resolveIssuedFiringUnitLabel(fireOrder = {}, fallbackFiringUnit = null) {
  const snapshotControls = jsonObject(jsonObject(fireOrder.computationSnapshot).controls);
  const setupControls = jsonObject(fireOrder.computationSetup);
  const controls = jsonObject(fireOrder.controls);
  return normalizeBatteryUnitLabel(firstPresent(
    snapshotControls.firingUnitName,
    snapshotControls.firingUnitShortName,
    snapshotControls.firingUnitCallSign,
    setupControls.firingUnitName,
    controls.firingUnitName,
    fallbackFiringUnit?.unitName,
    fallbackFiringUnit?.shortName,
    fallbackFiringUnit?.callSign,
  ));
}

function replaceLegacyBatteryPrefix(value, expectedLabel) {
  if (typeof value !== 'string' || !expectedLabel || expectedLabel === 'ร้อย.472') return value;
  return value.replace(/^ร้อย\.472(?=\s|$)/, expectedLabel);
}

function patchFiringSheetUnitLabels(cellValues, fireOrder = {}, fallbackFiringUnit = null) {
  const source = jsonObject(cellValues);
  const patched = { ...source };
  const expectedLabel = resolveIssuedFiringUnitLabel(fireOrder, fallbackFiringUnit);
  if (!expectedLabel) return { cellValues: patched, changed: false, expectedLabel: '' };

  const cells = isBatteryUnitToFire(fireOrder.unitToFire) ? [67, 77, 118] : [118];
  for (const cell of cells) {
    const key = String(cell);
    patched[key] = replaceLegacyBatteryPrefix(source[key], expectedLabel);
  }
  return {
    cellValues: patched,
    changed: JSON.stringify(source) !== JSON.stringify(patched),
    expectedLabel,
  };
}

module.exports = {
  getIssuedFiringUnitId,
  isBatteryUnitToFire,
  normalizeBatteryUnitLabel,
  patchFiringSheetUnitLabels,
  resolveIssuedFiringUnitLabel,
};
