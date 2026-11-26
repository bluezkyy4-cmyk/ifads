import { formatCircledNumber } from './military.js';

const ZERO_CORRECTION_LABELS = new Set(['', '-', '—', '0', 'ไม่แก้']);
const NUMERIC_CORRECTION = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/;
const ZERO_DIRECTIONAL_CORRECTION = /^(?:ซ้าย|ขวา|เพิ่ม|ลด|สูงขึ้น|ต่ำลง|ลง)\s+([+-]?(?:\d+(?:\.\d+)?|\.\d+))$/i;

export function formatWorksheetCorrectionDisplay(value) {
  const text = String(value ?? '').trim();
  if (ZERO_CORRECTION_LABELS.has(text)) return '-';
  if (NUMERIC_CORRECTION.test(text) && Number(text) === 0) return '-';

  const directionalMatch = text.match(ZERO_DIRECTIONAL_CORRECTION);
  if (directionalMatch && Number(directionalMatch[1]) === 0) return '-';

  return text;
}

export function formatWorksheetRepeatFireCommand(count, fallback = 1) {
  const parsed = Number(count);
  const perGunCount = Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
  return `ยซ. ${formatCircledNumber(perGunCount)}`;
}

export function formatWorksheetFuzeTransition(previousFuze, currentFuze) {
  const previous = String(previousFuze ?? '').trim();
  const current = String(currentFuze ?? '').trim();
  if (!current || current === previous) return '';
  return current;
}

export function formatWorksheetRecordCommand({
  fireType,
  perGunCount,
  previousFuze,
  currentFuze,
} = {}) {
  if (String(fireType || '').trim() === 'ยิงซ้ำ') {
    return formatWorksheetRepeatFireCommand(perGunCount);
  }
  return formatWorksheetFuzeTransition(previousFuze, currentFuze);
}
