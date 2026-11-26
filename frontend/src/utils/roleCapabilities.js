export const DISPLAY_MODES = Object.freeze(['hub', 'dual', 'classic']);

export function isFdcOperator(role) {
  return ['FDO', 'COMPUTER'].includes(String(role || '').toUpperCase());
}

export function canUseDual(role) {
  return ['ADMIN', 'FDO'].includes(String(role || '').toUpperCase());
}

export function canMatchFdcStation(role) {
  return ['ADMIN', 'FDO'].includes(String(role || '').toUpperCase());
}

export function canManageFdcHierarchy(role) {
  return ['ADMIN', 'FDO'].includes(String(role || '').toUpperCase());
}

export function allowedDisplayModes(role) {
  return canUseDual(role) ? DISPLAY_MODES : DISPLAY_MODES.filter((mode) => mode !== 'dual');
}

export function normalizeDisplayModeForRole(mode, role) {
  const normalized = DISPLAY_MODES.includes(mode) ? mode : 'hub';
  return allowedDisplayModes(role).includes(normalized) ? normalized : 'hub';
}
