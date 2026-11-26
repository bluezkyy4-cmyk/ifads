function positiveInteger(value) {
  const normalized = Number(value);
  return Number.isInteger(normalized) && normalized > 0 ? normalized : null;
}

export function alertShotNumber(alert = {}) {
  const explicit = positiveInteger(alert.shotNumber);
  if (explicit) return explicit;
  const match = String(alert.detail || '').match(/นัด(?:ที่)?\s*(\d+)/u);
  return positiveInteger(match?.[1]);
}

export function alertDisplayTitle(alert = {}, fallback = 'มีข้อมูลใหม่') {
  const eventType = String(alert.eventType || alert.source || '').toUpperCase();
  const state = String(alert.state || '').toUpperCase();
  const scope = String(alert.scope || '').toUpperCase();
  const shotNumber = alertShotNumber(alert);
  if (eventType === 'CORRECTION_SAVED' && shotNumber) {
    return `ผู้ตรวจการณ์ส่งผลการแก้นัดที่ ${shotNumber}`;
  }
  if (eventType === 'GUN_READY_PROGRESS' && shotNumber) return `สถานะ READY นัดที่ ${shotNumber}`;
  if (['GUN_UNIT_STATE', 'GUN_GROUP_STATE'].includes(eventType) && shotNumber) {
    if (state === 'READY') {
      return scope === 'GROUP'
        ? `ทุกหน่วยยิง READY นัดที่ ${shotNumber}`
        : `สถานะ READY นัดที่ ${shotNumber}`;
    }
    if (state === 'HOLD') {
      return scope === 'GROUP'
        ? `หน่วยยิงพร้อมกัน HOLD นัดที่ ${shotNumber}`
        : `สถานะ HOLD นัดที่ ${shotNumber}`;
    }
  }
  if (eventType === 'GUN_FIRE_PROGRESS' && shotNumber) return `สถานะ FIRE นัดที่ ${shotNumber}`;
  if (eventType === 'END_OF_MISSION_RECEIVED') return 'จบภารกิจ';
  if (eventType === 'END_OF_MISSION_CANCELLED') return 'ยกเลิกจบภารกิจ';
  if (eventType === 'OBSERVER_FIRE' && shotNumber) return `นัดที่ ${shotNumber} ยิงไปแล้ว`;
  if (eventType === 'FIRE_CONFIRMED' && shotNumber) return `FIRE นัดที่ ${shotNumber}`;

  const title = String(alert.title || fallback).trim() || fallback;
  if (!shotNumber || /นัด(?:ที่)?\s*\d+/u.test(title)) return title;
  return `${title} นัดที่ ${shotNumber}`;
}

