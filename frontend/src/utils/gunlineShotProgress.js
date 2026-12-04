function positiveInteger(value) {
  if (value === undefined || value === null || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : null;
}

export function parseGunlineRoundCount(value, fallback = 1) {
  const text = String(value ?? '').trim();
  if (text.length === 1) {
    const codePoint = text.codePointAt(0);
    if (codePoint >= 0x2460 && codePoint <= 0x2473) return codePoint - 0x245f;
    if (codePoint >= 0x3251 && codePoint <= 0x325f) return codePoint - 0x3250 + 20;
    if (codePoint >= 0x32b1 && codePoint <= 0x32bf) return codePoint - 0x32b0 + 35;
  }
  const match = text.match(/\d+(?:\.\d+)?/);
  return positiveInteger(match?.[0]) || fallback;
}

export function formatGunlineShotProgressLabel(progress = {}, shotNumber = null) {
  const currentShot = Math.max(1, Math.floor(Number(
    shotNumber ?? progress.currentShotNumber ?? progress.groupStartShot ?? 1,
  ) || 1));
  const groupStart = Math.max(1, Math.floor(Number(progress.groupStartShot || currentShot) || currentShot));
  const groupEnd = Math.max(groupStart, Math.floor(Number(progress.groupEndShot || currentShot) || currentShot));
  const groupCount = Math.max(1, Math.floor(Number(progress.groupShotCount || (groupEnd - groupStart + 1)) || 1));
  if (groupCount <= 1) return `นัดที่ ${currentShot}`;
  const roundIndex = Math.min(groupCount, Math.max(1, currentShot - groupStart + 1));
  return `นัดที่ ${currentShot} · รอบ ${roundIndex}/${groupCount}`;
}

export const GUNLINE_WAITING_FOR_FDC_LABEL = 'รอคำสั่งจากศูนย์อำนวยการยิง';

export function formatGunlineReadyActionDetail(enabled, progress = {}, shotNumber = null) {
  if (!enabled) return GUNLINE_WAITING_FOR_FDC_LABEL;
  return formatGunlineShotProgressLabel(progress, shotNumber);
}

export function getGunlineFireActionDisplay({
  enabled = false,
  fired = false,
  progress = {},
  shotNumber = null,
} = {}) {
  return {
    label: fired ? 'FIRED' : 'FIRE',
    detail: enabled ? formatGunlineShotProgressLabel(progress, shotNumber) : null,
  };
}

export function getGunlineShotProgress(command, shotNumber = 1, countValue = null) {
  const requestedShotNumber = Math.max(1, Math.floor(Number(shotNumber) || 1));
  const key = String(requestedShotNumber);
  const statuses = command?.commandData?.shotStatuses;
  const hasShotStatuses = statuses && typeof statuses === 'object'
    && !Array.isArray(statuses) && Object.keys(statuses).length > 0;
  const recordRows = Array.isArray(command?.commandData?.recordRows) ? command.commandData.recordRows : [];
  const record = recordRows.find((row) => {
    const start = positiveInteger(row?.shotSpan?.start) || positiveInteger(row?.shotNumber) || requestedShotNumber;
    const count = positiveInteger(row?.shotSpan?.count) || parseGunlineRoundCount(row?.count, 1);
    const end = positiveInteger(row?.shotSpan?.end) || start + count - 1;
    return requestedShotNumber >= start && requestedShotNumber <= end;
  });
  const groupStartShot = positiveInteger(record?.shotSpan?.start) || positiveInteger(record?.shotNumber) || requestedShotNumber;
  const groupShotCount = positiveInteger(record?.shotSpan?.count)
    || parseGunlineRoundCount(countValue ?? record?.count ?? command?.commandData?.worksheetDetails?.roundsToFireLabel, 1);
  const groupEndShot = positiveInteger(record?.shotSpan?.end) || groupStartShot + groupShotCount - 1;
  const shotNumbers = Array.from({ length: groupEndShot - groupStartShot + 1 }, (_, index) => groupStartShot + index);
  const entry = hasShotStatuses ? statuses[key] || {} : {};
  const legacyStatus = String(command?.status || 'NOT_READY').toUpperCase();
  const requiredRounds = shotNumbers.length;
  const storedCompleted = entry.completedRounds === undefined || entry.completedRounds === null
    ? null
    : Math.max(0, Math.floor(Number(entry.completedRounds) || 0));
  const spanStatusEntries = hasShotStatuses
    ? shotNumbers.map((value) => statuses[String(value)]).filter(Boolean)
    : [];
  const hasActualShotState = (requiredRounds === 1 && spanStatusEntries.length > 0)
    || spanStatusEntries.length > 1
    || entry.groupStartShot != null
    || entry.groupEndShot != null;
  const completedRounds = hasActualShotState
    ? shotNumbers.filter((value) => String(statuses[String(value)]?.status || '').toUpperCase() === 'FIRED').length
    : Math.min(requiredRounds, storedCompleted === null ? legacyStatus === 'FIRED' ? requiredRounds : 0 : storedCompleted);
  const currentShotNumber = completedRounds >= requiredRounds
    ? groupEndShot
    : shotNumbers.find((value) => (
        String(statuses?.[String(value)]?.status || '').toUpperCase() !== 'FIRED'
      )) || groupEndShot;
  const currentEntry = hasShotStatuses ? statuses[String(currentShotNumber)] || {} : entry;
  const status = String(currentEntry.status || (hasShotStatuses ? 'NOT_READY' : legacyStatus) || 'NOT_READY').toUpperCase();
  return {
    status,
    requiredRounds,
    completedRounds,
    remainingRounds: Math.max(0, requiredRounds - completedRounds),
    nextRound: Math.min(requiredRounds, completedRounds + 1),
    currentShotNumber,
    groupStartShot,
    groupEndShot,
    groupShotCount: requiredRounds,
  };
}
