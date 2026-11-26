import { formatFiringUnitName, formatUnitToFireLabel } from './military.js';

function firstPresent(...values) {
  return values.find((value) => value !== undefined && value !== null && String(value).trim() !== '');
}

export function resolveWorksheetFiringUnit(fireOrder = {}, fallbackFiringUnit = null) {
  const snapshotControls = fireOrder?.computationSnapshot?.controls || {};
  const setupControls = fireOrder?.computationSetup || {};
  const controls = fireOrder?.controls || {};
  const issuedName = firstPresent(
    snapshotControls.firingUnitName,
    snapshotControls.firingUnitShortName,
    snapshotControls.firingUnitCallSign,
    setupControls.firingUnitName,
    setupControls.firingUnitShortName,
    setupControls.firingUnitCallSign,
    controls.firingUnitName,
    controls.firingUnitShortName,
    controls.firingUnitCallSign,
  );
  if (!issuedName) return fallbackFiringUnit || null;
  return {
    ...(fallbackFiringUnit || {}),
    unitName: issuedName,
  };
}

export function formatWorksheetUnitToFireLabel(unitToFire, fireOrder = {}, fallbackFiringUnit = null) {
  return formatUnitToFireLabel(unitToFire, {
    firingUnit: resolveWorksheetFiringUnit(fireOrder, fallbackFiringUnit),
  });
}

export function formatWorksheetBatteryLabel(fireOrder = {}, fallbackFiringUnit = null) {
  return formatWorksheetUnitToFireLabel('BATTERY', fireOrder, fallbackFiringUnit)
    || formatFiringUnitName(fallbackFiringUnit);
}
