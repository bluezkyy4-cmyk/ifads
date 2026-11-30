const crypto = require('crypto');
const {
  buildGunlineRecordRowsFromSheet,
} = require('./gunline');
const { buildCorrectionShotEntries } = require('./missionRoundBatch');
const { roundMatchesMissionContext, scopeMissionRounds } = require('./missionRoundContext');

const RECORD_KIND_OBSERVATION = 'observation';
const REPEAT_FIRE_TYPE = 'ยิงซ้ำ';
const EXCLUDED_FIRE_TYPES = new Set(['จบภารกิจ']);

function firstPresent(...values) {
  return values.find((value) => value !== undefined && value !== null && value !== '');
}

function jsonObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function ineligible(code, reason) {
  return { eligible: false, code, reason };
}

function getFireOrderFiringPointId(fireOrder = {}) {
  if (String(fireOrder?.massFire?.role || '').trim().toUpperCase() === 'MEMBER') {
    const viewFiringUnitId = String(fireOrder?.massFire?.viewFiringUnitId || '');
    const member = (Array.isArray(fireOrder?.massFire?.members) ? fireOrder.massFire.members : [])
      .find((item) => String(item?.firingUnitId || '') === viewFiringUnitId);
    return member?.firingPointId || null;
  }
  return firstPresent(
    fireOrder?.computationSnapshot?.controls?.firingPointId,
    fireOrder?.computationSetup?.firingPointId,
    fireOrder?.controls?.firingPointId,
    fireOrder?.firingPointId,
  ) || null;
}

function getFireOrderFiringUnitId(fireOrder = {}) {
  if (String(fireOrder?.massFire?.role || '').trim().toUpperCase() === 'MEMBER') {
    const viewFiringUnitId = String(fireOrder?.massFire?.viewFiringUnitId || '');
    const firingPointId = String(getFireOrderFiringPointId(fireOrder) || '');
    const member = (Array.isArray(fireOrder?.massFire?.members) ? fireOrder.massFire.members : [])
      .find((item) => (
        String(item?.firingUnitId || '') === viewFiringUnitId
        && String(item?.firingPointId || '') === firingPointId
      ));
    return member ? viewFiringUnitId : null;
  }
  return firstPresent(
    fireOrder?.computationSnapshot?.controls?.selectedFiringUnitId,
    fireOrder?.computationSnapshot?.controls?.firingUnitId,
    fireOrder?.computationSetup?.selectedFiringUnitId,
    fireOrder?.computationSetup?.firingUnitId,
    fireOrder?.controls?.selectedFiringUnitId,
    fireOrder?.firingUnitId,
  ) || null;
}

function isCorrectionRound(round = {}) {
  return String(round?.corrections?.recordKind || round?.recordKind || 'combined').trim().toLowerCase()
    !== RECORD_KIND_OBSERVATION;
}

function getRoundFireType(round = {}) {
  return String(round?.corrections?.fireType || '').trim();
}

function isRepeatFireRound(round = {}) {
  return getRoundFireType(round) === REPEAT_FIRE_TYPE;
}

function hasCorrectionEvidence(round = {}) {
  const corrections = jsonObject(round.corrections);
  if (EXCLUDED_FIRE_TYPES.has(getRoundFireType(round))) return false;
  return ['correctionDeflection', 'correctionRangeSide', 'correctionRange', 'correctionBurst']
    .some((key) => corrections[key] !== undefined && corrections[key] !== null && String(corrections[key]).trim() !== '');
}

function stableValue(value) {
  if (Array.isArray(value)) return value.map(stableValue);
  if (!value || typeof value !== 'object') return value;
  return Object.keys(value).sort().reduce((result, key) => {
    result[key] = stableValue(value[key]);
    return result;
  }, {});
}

function sourceSignature(source) {
  return crypto.createHash('sha256').update(JSON.stringify(stableValue(source))).digest('hex');
}

function getGunEvidenceFireState({ round, source, latestDispatch = null, fireEvents = [] }) {
  const span = source?.shotSpan || {
    start: Number(source?.shotNumber),
    end: Number(source?.shotNumber),
    count: 1,
  };
  const event = (Array.isArray(fireEvents) ? fireEvents : []).find((item) => (
    String(item?.firingPointId || '') === String(source?.firingPointId || '')
    && String(item?.firingUnitId || '') === String(source?.firingUnitId || '')
    && Number(item?.shotNumber) >= Number(span.start)
    && Number(item?.shotNumber) <= Number(span.end)
  )) || null;
  if (!event) return { fired: false, requiresRecheck: false, event: null };

  if (round?.gunDispatchRequired === false) {
    return { fired: true, requiresRecheck: false, event };
  }

  const dispatchMatchesRound = Boolean(
    latestDispatch
    && String(latestDispatch.roundId || '') === String(round?.id || '')
    && Number(latestDispatch.payload?.shotSpan?.start || latestDispatch.payload?.shotNumber) === Number(span.start)
  );
  const eventTime = new Date(event.firedAt || 0).getTime();
  const dispatchTime = new Date(latestDispatch?.sentAt || 0).getTime();
  const fired = Boolean(
    dispatchMatchesRound
    && (!Number.isFinite(eventTime) || !Number.isFinite(dispatchTime) || eventTime >= dispatchTime)
  );
  return { fired, requiresRecheck: !fired, event };
}

function getGunEvidenceAffectedRoundIds(rounds = [], fromShotNumber = 2) {
  const affectedRound = buildCorrectionShotEntries(
    (Array.isArray(rounds) ? rounds : []).filter(isCorrectionRound),
  ).find((entry) => (
    Number(fromShotNumber) >= entry.start && Number(fromShotNumber) <= entry.end
  ))?.round;
  return affectedRound?.id ? [String(affectedRound.id)] : [];
}

function rewindGunlineCommandData(commandData = {}, { affectedRoundIds = [], fromShotNumber = 2 } = {}) {
  const affectedIds = new Set(affectedRoundIds.map(String));
  const threshold = Math.max(1, Number(fromShotNumber || 1));
  const gunEvidenceRows = Object.entries(jsonObject(commandData.gunEvidenceRows)).reduce((result, [roundId, entry]) => {
    const shotNumber = Number(entry?.record?.shotNumber);
    if (affectedIds.has(String(roundId)) || (Number.isFinite(shotNumber) && shotNumber === threshold)) return result;
    result[roundId] = entry;
    return result;
  }, {});
  const shotStatuses = Object.entries(jsonObject(commandData.shotStatuses)).reduce((result, [shotNumber, status]) => {
    const parsed = Number(shotNumber);
    if (Number.isFinite(parsed) && parsed === threshold) return result;
    result[shotNumber] = status;
    return result;
  }, {});
  const recordRows = Array.isArray(commandData.recordRows)
    ? commandData.recordRows.filter((row) => Number(row?.shotNumber || 0) !== threshold)
    : commandData.recordRows;
  return {
    ...commandData,
    gunEvidenceRows,
    shotStatuses,
    ...(Array.isArray(recordRows) ? { recordRows } : {}),
  };
}

function rewindGunlineCommandSuffixData(commandData = {}, { affectedRoundIds = [], fromShotNumber = 2 } = {}) {
  const affectedIds = new Set(affectedRoundIds.map(String));
  const threshold = Math.max(1, Number(fromShotNumber || 1));
  const gunEvidenceRows = Object.entries(jsonObject(commandData.gunEvidenceRows)).reduce((result, [roundId, entry]) => {
    const shotNumber = Number(entry?.record?.shotNumber);
    if (affectedIds.has(String(roundId)) || (Number.isFinite(shotNumber) && shotNumber >= threshold)) return result;
    result[roundId] = entry;
    return result;
  }, {});
  const shotStatuses = Object.entries(jsonObject(commandData.shotStatuses)).reduce((result, [shotNumber, status]) => {
    const parsed = Number(shotNumber);
    if (Number.isFinite(parsed) && parsed >= threshold) return result;
    result[shotNumber] = status;
    return result;
  }, {});
  const recordRows = Array.isArray(commandData.recordRows)
    ? commandData.recordRows.filter((row) => {
      const start = Number(row?.shotSpan?.start || row?.shotNumber || 0);
      const end = Number(row?.shotSpan?.end || start);
      return !Number.isFinite(start) || !Number.isFinite(end) || end < threshold;
    })
    : commandData.recordRows;
  return {
    ...commandData,
    gunEvidenceRows,
    shotStatuses,
    ...(Array.isArray(recordRows) ? { recordRows } : {}),
  };
}

async function rewindGunEvidenceState({
  tx,
  missionId,
  rounds = [],
  fromShotNumber = 2,
  firingPointId = '',
  firingUnitId = '',
  executionId = '',
}) {
  const affectedRoundIds = getGunEvidenceAffectedRoundIds(rounds, fromShotNumber);
  const [fireEvents, dispatches, commands] = await Promise.all([
    tx.missionFireEvent.findMany({
      where: {
        missionId,
        ...(executionId ? { executionId: String(executionId) } : {}),
        shotNumber: Number(fromShotNumber),
        ...(firingPointId ? { firingPointId: String(firingPointId) } : {}),
        ...(firingUnitId ? { firingUnitId: String(firingUnitId) } : {}),
      },
      select: { id: true },
    }),
    affectedRoundIds.length
      ? tx.missionRoundGunDispatch.findMany({
        where: { missionId, roundId: { in: affectedRoundIds } },
        select: { id: true },
      })
      : [],
    tx.gunlineCommand.findMany({
      where: {
        missionId,
        ...(executionId ? { executionId: String(executionId) } : {}),
        ...(firingPointId ? { firingPointId: String(firingPointId) } : {}),
        ...(firingUnitId ? { firingUnitId: String(firingUnitId) } : {}),
      },
    }),
  ]);

  if (fireEvents.length) {
    await tx.missionFireEvent.deleteMany({ where: { id: { in: fireEvents.map((event) => event.id) } } });
  }
  if (dispatches.length) {
    await tx.missionRoundGunDispatch.deleteMany({ where: { id: { in: dispatches.map((dispatch) => dispatch.id) } } });
  }

  const updatedCommands = [];
  for (const command of commands) {
    const commandData = command.commandData || {};
    const hasAffectedEvidence = Object.entries(jsonObject(commandData.gunEvidenceRows)).some(([roundId, entry]) => (
      affectedRoundIds.includes(String(roundId))
      || Number(entry?.record?.shotNumber) === Number(fromShotNumber)
    ));
    const hasAffectedStatus = Object.prototype.hasOwnProperty.call(
      jsonObject(commandData.shotStatuses),
      String(Number(fromShotNumber)),
    );
    const hasAffectedRecord = Array.isArray(commandData.recordRows)
      && commandData.recordRows.some((row) => Number(row?.shotNumber) === Number(fromShotNumber));
    if (!hasAffectedEvidence && !hasAffectedStatus && !hasAffectedRecord) continue;

    const nextCommandData = rewindGunlineCommandData(commandData, {
      affectedRoundIds,
      fromShotNumber,
    });
    const laterStatus = Object.entries(jsonObject(nextCommandData.shotStatuses))
      .filter(([shotNumber]) => Number(shotNumber) > Number(fromShotNumber))
      .sort((left, right) => Number(right[0]) - Number(left[0]))[0]?.[1] || null;
    const nextStatus = laterStatus?.status ? String(laterStatus.status).toUpperCase() : 'NOT_READY';
    updatedCommands.push(await tx.gunlineCommand.update({
      where: { id: command.id },
      data: {
        status: nextStatus,
        readyAt: nextStatus === 'READY' && laterStatus?.readyAt ? new Date(laterStatus.readyAt) : null,
        commandData: nextCommandData,
      },
    }));
  }

  return {
    invalidatedShotNumber: Number(fromShotNumber),
    affectedRoundIds,
    invalidatedFireEventIds: fireEvents.map((event) => event.id),
    invalidatedDispatchIds: dispatches.map((dispatch) => dispatch.id),
    updatedCommands,
  };
}

async function rewindGunEvidenceSuffixState({
  tx,
  missionId,
  rounds = [],
  fromShotNumber = 2,
  firingPointId = '',
  firingUnitId = '',
  executionId = '',
}) {
  const threshold = Math.max(1, Number(fromShotNumber || 1));
  const affectedRoundIds = buildCorrectionShotEntries(
    (Array.isArray(rounds) ? rounds : []).filter(isCorrectionRound),
  )
    .filter((entry) => Number(entry.end) >= threshold)
    .map((entry) => String(entry.round.id));
  const [fireEvents, dispatches, commands] = await Promise.all([
    tx.missionFireEvent.findMany({
      where: {
        missionId,
        ...(executionId ? { executionId: String(executionId) } : {}),
        shotNumber: { gte: threshold },
        ...(firingPointId ? { firingPointId: String(firingPointId) } : {}),
        ...(firingUnitId ? { firingUnitId: String(firingUnitId) } : {}),
      },
      select: { id: true, shotNumber: true },
    }),
    affectedRoundIds.length
      ? tx.missionRoundGunDispatch.findMany({
        where: { missionId, roundId: { in: affectedRoundIds } },
        select: { id: true, roundId: true },
      })
      : [],
    tx.gunlineCommand.findMany({
      where: {
        missionId,
        ...(executionId ? { executionId: String(executionId) } : {}),
        ...(firingPointId ? { firingPointId: String(firingPointId) } : {}),
        ...(firingUnitId ? { firingUnitId: String(firingUnitId) } : {}),
      },
    }),
  ]);

  if (fireEvents.length) {
    await tx.missionFireEvent.deleteMany({ where: { id: { in: fireEvents.map((event) => event.id) } } });
  }
  if (dispatches.length) {
    await tx.missionRoundGunDispatch.deleteMany({ where: { id: { in: dispatches.map((dispatch) => dispatch.id) } } });
  }

  const updatedCommands = [];
  for (const command of commands) {
    const commandData = command.commandData || {};
    const nextCommandData = rewindGunlineCommandSuffixData(commandData, {
      affectedRoundIds,
      fromShotNumber: threshold,
    });
    if (JSON.stringify(nextCommandData) === JSON.stringify(commandData)) continue;
    const lastStatus = Object.entries(jsonObject(nextCommandData.shotStatuses))
      .filter(([shotNumber]) => Number(shotNumber) < threshold)
      .sort((left, right) => Number(right[0]) - Number(left[0]))[0]?.[1] || null;
    const nextStatus = lastStatus?.status ? String(lastStatus.status).toUpperCase() : 'NOT_READY';
    updatedCommands.push(await tx.gunlineCommand.update({
      where: { id: command.id },
      data: {
        status: nextStatus,
        readyAt: nextStatus === 'READY' && lastStatus?.readyAt ? new Date(lastStatus.readyAt) : null,
        commandData: nextCommandData,
      },
    }));
  }

  return {
    invalidatedShotNumber: threshold,
    affectedRoundIds,
    invalidatedFireEventIds: fireEvents.map((event) => event.id),
    invalidatedDispatchIds: dispatches.map((dispatch) => dispatch.id),
    updatedCommands,
  };
}

function buildGunEvidenceSource({ round, rounds = [], firingSheet, fallbackFiringUnitId = null, priorDispatch = null }) {
  if (!round || !firingSheet) return ineligible('GUN_EVIDENCE_SOURCE_NOT_FOUND', 'ไม่พบ Record หรือ Firing Sheet');
  if (!isCorrectionRound(round)) return ineligible('GUN_EVIDENCE_OBSERVATION_ONLY', 'ผลการตรวจอย่างเดียวไม่สามารถส่งเป็นหลักฐานยิง');
  if (round?.corrections?.noFire === true || Number(round?.ammo?.count) === 0) {
    return ineligible('GUN_EVIDENCE_NO_FIRE', 'Record ไม่ยิงใช้คำนวณเท่านั้นและไม่ส่งไป Gun');
  }
  if (EXCLUDED_FIRE_TYPES.has(getRoundFireType(round))) {
    return ineligible('GUN_EVIDENCE_END_OF_MISSION', 'Record จบภารกิจไม่สามารถส่งเป็นหลักฐานยิง');
  }
  if (!isRepeatFireRound(round) && !hasCorrectionEvidence(round)) {
    return ineligible('GUN_EVIDENCE_CORRECTION_REQUIRED', 'Record นี้ยังไม่มีค่าการแก้หลักฐาน');
  }

  const fireOrder = jsonObject(firingSheet.fireOrder);
  const relationalFiringPointId = firstPresent(firingSheet.firingPointId);
  const relationalFiringUnitId = firstPresent(firingSheet.firingUnitId);
  if (Boolean(relationalFiringPointId) !== Boolean(relationalFiringUnitId)) {
    return ineligible('FIRING_SHEET_CONTEXT_INCOMPLETE', 'Firing Sheet มี Unit/FP context ไม่ครบ');
  }
  const orderFiringPointId = getFireOrderFiringPointId(fireOrder);
  const orderFiringUnitId = getFireOrderFiringUnitId(fireOrder);
  if (relationalFiringPointId && (
    (orderFiringPointId && String(orderFiringPointId) !== String(relationalFiringPointId))
    || (orderFiringUnitId && String(orderFiringUnitId) !== String(relationalFiringUnitId))
  )) {
    return ineligible('FIRING_SHEET_CONTEXT_MISMATCH', 'Firing Sheet identity ไม่ตรงกับ Fire Order snapshot');
  }
  const firingPointId = relationalFiringPointId || orderFiringPointId;
  const firingUnitId = relationalFiringUnitId || orderFiringUnitId;
  if (!firingPointId || !firingUnitId) {
    return ineligible('FIRING_SHEET_CONTEXT_REQUIRED', 'Firing Sheet ไม่มี Unit/FP context');
  }
  const executionId = firstPresent(firingSheet.executionId, fireOrder.executionId);
  const context = { firingPointId, firingUnitId, executionId };
  if (!roundMatchesMissionContext(round, context)) {
    return ineligible('GUN_EVIDENCE_CONTEXT_MISMATCH', 'Record นี้เป็นของ Unit/FP อื่น');
  }

  const scopedRounds = scopeMissionRounds(rounds, context);
  const correctionEntries = buildCorrectionShotEntries(scopedRounds.filter(isCorrectionRound));
  const scopedRoundIndex = correctionEntries.findIndex((entry) => String(entry.round?.id) === String(round.id));
  const shotEntry = correctionEntries[scopedRoundIndex] || null;
  if (!shotEntry || scopedRoundIndex >= 13) {
    return ineligible('GUN_EVIDENCE_OUTSIDE_SHEET_RANGE', 'Record อยู่นอกช่วง Firing Sheet ที่ส่งได้');
  }
  const scopedShotNumber = shotEntry.start;
  const scopedRow = buildGunlineRecordRowsFromSheet(firingSheet, { allowUnsentEvidence: true }, scopedRounds)
    .find((item) => String(item?.roundId || '') === String(round.id));
  if (!scopedRow) {
    return ineligible('GUN_EVIDENCE_SHEET_ROW_NOT_FOUND', 'ไม่พบแถวคำสั่งนี้ใน Firing Sheet');
  }
  if (!isRepeatFireRound(round)
    && (scopedRow.df == null || scopedRow.df === '' || scopedRow.qe == null || scopedRow.qe === '')) {
    return ineligible('GUN_EVIDENCE_BALLISTIC_DATA_REQUIRED', 'หลักฐานยังไม่มี DF/QE พร้อมยิง');
  }

  const corrections = jsonObject(round.corrections);
  const ammo = jsonObject(round.ammo);
  let record = {
    ...scopedRow,
    roundId: round.id,
    shotNumber: scopedShotNumber,
    shotSpan: { start: shotEntry.start, end: shotEntry.end, count: shotEntry.count },
    correctionDeflection: corrections.correctionDeflection ?? null,
    correctionRangeSide: corrections.correctionRangeSide ?? null,
    correctionRange: corrections.correctionRange ?? null,
    correctionBurst: corrections.correctionBurst ?? null,
    shell: ammo.shell ?? null,
    fuze: ammo.fuze ?? null,
  };
  if (isRepeatFireRound(round)) {
    const previousRecord = priorDispatch?.payload?.record;
    if (!previousRecord) {
      return ineligible('GUN_EVIDENCE_REPEAT_SOURCE_REQUIRED', 'ยิงซ้ำต้องมีหลักฐานที่ส่งไป Gun จากคำสั่งก่อนหน้า');
    }
    record = {
      ...previousRecord,
      roundId: round.id,
      shotNumber: scopedShotNumber,
      shotSpan: { start: shotEntry.start, end: shotEntry.end, count: shotEntry.count },
      count: scopedRow.count,
      recordFireType: REPEAT_FIRE_TYPE,
      correctionDeflection: null,
      correctionRangeSide: null,
      correctionRange: null,
      correctionBurst: null,
    };
  }
  const snapshot = {
    roundId: round.id,
    roundSeq: round.roundSeq,
    shotNumber: scopedShotNumber,
    shotSpan: record.shotSpan,
    firingSheetId: firingSheet.id,
    firingUnitId: String(firingUnitId),
    firingPointId: String(firingPointId),
    unitToFire: isRepeatFireRound(round)
      ? priorDispatch?.payload?.unitToFire || fireOrder.unitToFire || null
      : fireOrder.unitToFire || null,
    fireOrderIssuedAt: fireOrder.issuedAt || null,
    record,
    corrections: {
      deflection: corrections.correctionDeflection ?? null,
      rangeSide: corrections.correctionRangeSide ?? null,
      range: corrections.correctionRange ?? null,
      burst: corrections.correctionBurst ?? null,
    },
  };
  return {
    eligible: true,
    firingPointId: String(firingPointId),
    firingUnitId: String(firingUnitId),
    shotNumber: scopedShotNumber,
    shotSpan: record.shotSpan,
    fireOrder,
    record,
    snapshot,
    signature: sourceSignature(snapshot),
  };
}

module.exports = {
  buildGunEvidenceSource,
  getFireOrderFiringPointId,
  getFireOrderFiringUnitId,
  getGunEvidenceAffectedRoundIds,
  getGunEvidenceFireState,
  hasCorrectionEvidence,
  isCorrectionRound,
  isRepeatFireRound,
  rewindGunEvidenceState,
  rewindGunEvidenceSuffixState,
  rewindGunlineCommandData,
  rewindGunlineCommandSuffixData,
};
