function positiveShotNumber(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 1;
  return Math.max(1, Math.floor(parsed));
}

export function getObserverFireButtonStatus(signal = null) {
  const shotNumber = positiveShotNumber(signal?.requiredShotNumber);
  const waitingReason = String(signal?.waitingReason || '').trim().toUpperCase();

  if (signal?.canSubmitObservation) {
    return {
      state: 'ready',
      shotNumber,
      summaryLabel: `นัดที่ ${shotNumber} ยิงมาแล้ว`,
    };
  }

  if (signal?.canSubmitCorrection) {
    return {
      state: 'action',
      shotNumber,
      summaryLabel: 'ผลการตรวจครบ · การปฏิบัติต่อไป',
    };
  }

  if (signal?.canSubmitEndOfMission) {
    return {
      state: 'end-of-mission-ready',
      shotNumber: positiveShotNumber(signal?.latestConfirmedShot),
      summaryLabel: 'ยิงครบแล้ว · เลือกจบภารกิจ',
    };
  }

  if (waitingReason === 'WAITING FIRE ORDER') {
    return {
      state: 'waiting-order',
      shotNumber,
      summaryLabel: 'รอ FIRE ORDER',
    };
  }

  return {
    state: 'waiting-fire',
    shotNumber,
    summaryLabel: `รอ FIRE นัดที่ ${shotNumber}`,
  };
}
