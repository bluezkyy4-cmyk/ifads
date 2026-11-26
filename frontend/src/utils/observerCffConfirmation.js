import { formatFuzeLabel, formatProjectileLabel } from './military.js';
import { formatObserverTargetDirection } from './observerTargetDirection.js';
import { formatObserverAdjustFireMethod } from './adjustFireMethod.js';

function hasValue(value) {
  return value != null && String(value).trim() !== '';
}

function valueOrDash(value) {
  return hasValue(value) ? String(value).trim() : '—';
}

function partyLabel(entity, nameKey = 'name') {
  return [entity?.callSign, entity?.[nameKey]]
    .filter(hasValue)
    .map((value) => String(value).trim())
    .join(' · ') || '—';
}

function isAdjustFire(value) {
  const normalized = String(value || '').trim().toUpperCase();
  return normalized === 'ADJUST FIRE' || normalized === 'AF' || normalized.includes('ปรับ');
}

function isSuppression(value) {
  return String(value || '').trim().toUpperCase() === 'SUPPRESSION';
}

function isImmediateSuppression(value) {
  return String(value || '').trim().toUpperCase() === 'IMMEDIATE SUPPRESSION';
}

function buildLocationText(form, knownPoint, observerTargetDirection) {
  if (form.locMethod === 'polar') {
    const parts = [
      `POLAR DIRECTION ${valueOrDash(form.polarDir)}`,
      `RANGE ${valueOrDash(form.polarDist)}`,
    ];
    if (hasValue(form.polarUDVal)) parts.push(`${valueOrDash(form.polarUD)} ${String(form.polarUDVal).trim()}`);
    return parts.join(' · ');
  }

  if (form.locMethod === 'shift') {
    const parts = [
      `SHIFT FROM ${valueOrDash(knownPoint?.name || form.shiftKP)}`,
      `OBSERVER DIRECTION ${valueOrDash(form.shiftDir)}`,
    ];
    if (hasValue(form.shiftLRVal)) parts.push(`${valueOrDash(form.shiftLR)} ${String(form.shiftLRVal).trim()}`);
    if (hasValue(form.shiftRangeVal)) parts.push(`${valueOrDash(form.shiftPlusMinus)} ${String(form.shiftRangeVal).trim()}`);
    if (hasValue(form.shiftUDVal)) parts.push(`${valueOrDash(form.shiftUD)} ${String(form.shiftUDVal).trim()}`);
    return parts.join(' · ');
  }

  const parts = [
    `GRID ${valueOrDash(form.gridEasting)} ${valueOrDash(form.gridNorthing)}`,
    `(ภต ${formatObserverTargetDirection(observerTargetDirection)})`,
  ];
  if (hasValue(form.gridAltitude)) parts.push(`ALT ${String(form.gridAltitude).trim()}`);
  return parts.join(' · ');
}

export function buildObserverCffConfirmTransmissions({
  form = {},
  station = null,
  observer = null,
  knownPoint = null,
  suppressionTarget = null,
  observerTargetDirection = null,
} = {}) {
  const warningOrder = String(form.warningOrder || '').trim();
  const suppression = isSuppression(warningOrder);
  const immediateSuppression = isImmediateSuppression(warningOrder);
  const suppressionFlow = suppression || immediateSuppression;
  const manualImmediateLocation = immediateSuppression && form.immediateTargetInputMode === 'manual-location';
  const transmissions = [];

  const identification = [
    `${partyLabel(station, 'unitName')} DE ${partyLabel(observer)}`,
    valueOrDash(warningOrder),
  ];

  if (suppressionFlow) {
    const action = immediateSuppression ? 'ยิงข่มฉับพลัน' : 'ยิงข่ม';
    const target = manualImmediateLocation
      ? 'กำหนดที่ตั้งเป้าหมาย'
      : valueOrDash(suppressionTarget?.targetNumber);
    identification.push(action, `เป้าหมาย ${target}`);
  } else if (isAdjustFire(warningOrder)) {
    identification.push(`วิธีปรับการยิง ${formatObserverAdjustFireMethod(form.adjustFireMethod)}`);
  }

  transmissions.push({
    number: 1,
    title: 'การระบุตัว',
    text: identification.join(', '),
  });

  if (!suppressionFlow || manualImmediateLocation) {
    transmissions.push({
      number: 2,
      title: 'พิกัดเป้าหมาย',
      text: buildLocationText(form, knownPoint, observerTargetDirection),
    });
  }

  if (!suppressionFlow) {
    const target = [form.targetDescription, form.size]
      .filter(hasValue)
      .map((value) => String(value).trim())
      .join(', ');
    const method = [
      target || '—',
      `${formatProjectileLabel(form.projectile, { field: 'thai', includeEnglish: true })}, FUZE ${formatFuzeLabel(form.fuze)}`,
      valueOrDash(form.methodOfControl),
    ];
    if (hasValue(form.remarks)) method.push(String(form.remarks).trim());
    if (form.dangerClose) method.push('DANGER CLOSE');

    transmissions.push({
      number: 3,
      title: 'ลักษณะเป้าและวิธียิง',
      text: method.join(' · '),
    });
  }

  return transmissions;
}
