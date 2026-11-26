import {
  combineFireOrderLotCharge,
  extractChargeValue,
  normalizeFireOrderLot,
} from './military.js';

export function buildAssignedAdjustingElementOptions(assignments = [], firingUnitId = '') {
  const selectedUnitId = String(firingUnitId || '');
  const optionsByGun = new Map();

  for (const assignment of Array.isArray(assignments) ? assignments : []) {
    const gunNumber = Number(assignment?.gunNumber);
    const user = assignment?.user;
    if (
      assignment?.active === false
      || !user
      || !Number.isInteger(gunNumber)
      || gunNumber < 1
      || (selectedUnitId && String(assignment?.firingUnitId || '') !== selectedUnitId)
    ) continue;

    const userLabel = String(user.displayName || user.username || '').trim() || 'Gun User';
    optionsByGun.set(gunNumber, {
      gunNumber,
      value: `#${gunNumber}`,
      label: `#${gunNumber} ${userLabel}`,
      userId: user.id || '',
    });
  }

  return [...optionsByGun.values()].sort((left, right) => left.gunNumber - right.gunNumber);
}

export function buildMassFireAdjustingElementOptions(members = [], assignmentSets = []) {
  return (Array.isArray(members) ? members : []).flatMap((member, index) => {
    const firingUnitId = String(member?.unit?.id || member?.firingUnitId || '');
    if (!firingUnitId) return [];
    const side = String(member?.side || (index === 0 ? 'LEFT' : 'RIGHT')).toUpperCase();
    const unitLabel = String(
      member?.unit?.shortName
      || member?.unit?.unitName
      || member?.unit?.callSign
      || member?.callSign
      || member?.unitName
      || firingUnitId,
    ).trim();
    const assignments = Array.isArray(assignmentSets[index]?.assignments)
      ? assignmentSets[index].assignments
      : Array.isArray(assignmentSets[index])
        ? assignmentSets[index]
        : [];
    return buildAssignedAdjustingElementOptions(assignments, firingUnitId).map((option) => ({
      ...option,
      key: `${firingUnitId}:${option.value}`,
      firingUnitId,
      firingPointId: String(member?.firingPoint?.id || member?.firingPointId || ''),
      side,
      label: `${side} · ${unitLabel} · ${option.label}`,
    }));
  });
}

export function resolveAssignedAdjustingElement(currentValue, options = []) {
  const current = String(currentValue || '').trim();
  return options.some((option) => option.value === current)
    ? current
    : (options[0]?.value || '');
}

export function getIssueLotInput(value, fallback = 'ก') {
  const normalized = normalizeFireOrderLot(value, `งวดงาน ${fallback}`);
  return normalized.replace(/^งวดงาน\s*/i, '').trim() || fallback;
}

export function getIssueChargeInput(value, fallback = '') {
  return extractChargeValue(value) || String(fallback || '').trim();
}

export function isValidIssueLot(value) {
  return /^[กขค]$/.test(String(value || '').trim());
}

export function combineIssueLotCharge(lot, charge, fallback = '') {
  return combineFireOrderLotCharge(lot, charge, fallback);
}
