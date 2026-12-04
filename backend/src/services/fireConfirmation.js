const {
  canGunFireCommand,
  getFireOrderRoundsPerGun,
  getGunlineShotProgress,
  getGunlineShotStatus,
  isGunlineCommandEndOfMission,
} = require('./gunline');
const { scopeMissionRounds } = require('./missionRoundContext');
const { buildCorrectionShotEntries, explicitRoundNumbers } = require('./missionRoundBatch');
const {
  massFireAdjustingContext,
  massFireMembers,
  massFireParticipatingMembers,
} = require('./massFire');

function firstPresent(...values) {
  return values.find((value) => value !== undefined && value !== null && value !== '');
}

function getFireOrderFiringPointId(fireOrder = {}) {
  if (String(fireOrder?.massFire?.role || '').trim().toUpperCase() === 'MEMBER') {
    const viewFiringUnitId = String(fireOrder?.massFire?.viewFiringUnitId || '');
    const member = (Array.isArray(fireOrder?.massFire?.members) ? fireOrder.massFire.members : [])
      .find((item) => String(item?.firingUnitId || '') === viewFiringUnitId);
    return String(member?.firingPointId || '');
  }
  return String(firstPresent(
    fireOrder?.computationSnapshot?.controls?.firingPointId,
    fireOrder?.computationSetup?.firingPointId,
    fireOrder?.controls?.firingPointId,
    fireOrder?.firingPointId,
  ) || '');
}

function getFireOrderFiringUnitId(fireOrder = {}) {
  if (String(fireOrder?.massFire?.role || '').trim().toUpperCase() === 'MEMBER') {
    const viewFiringUnitId = String(fireOrder?.massFire?.viewFiringUnitId || '');
    const firingPointId = getFireOrderFiringPointId(fireOrder);
    const member = (Array.isArray(fireOrder?.massFire?.members) ? fireOrder.massFire.members : [])
      .find((item) => (
        String(item?.firingUnitId || '') === viewFiringUnitId
        && String(item?.firingPointId || '') === firingPointId
      ));
    return member ? viewFiringUnitId : '';
  }
  return String(firstPresent(
    fireOrder?.computationSnapshot?.controls?.selectedFiringUnitId,
    fireOrder?.computationSnapshot?.controls?.firingUnitId,
    fireOrder?.computationSetup?.selectedFiringUnitId,
    fireOrder?.computationSetup?.firingUnitId,
    fireOrder?.controls?.selectedFiringUnitId,
    fireOrder?.firingUnitId,
  ) || '');
}

function getSetupIssuedFireOrder(setup = {}) {
  return setup?.controls?.issuedFireOrder
    || setup?.computationSnapshot?.controls?.issuedFireOrder
    || setup?.computedData?.issuedFireOrder
    || null;
}

function resolveFireActionContext(mission = {}, expectedFiringUnitId = '', expectedFiringPointId = '') {
  const fireOrder = mission?.fireOrder || null;
  const expectedUnitId = String(expectedFiringUnitId || '');
  const expectedPointId = String(expectedFiringPointId || '');

  if (fireOrder && expectedUnitId && expectedPointId) {
    const exactSetup = (mission?.firingPointSetups || []).find((setup) => (
      String(setup?.firingUnitId || '') === expectedUnitId
      && String(setup?.firingPointId || '') === expectedPointId
    ));
    const issuedFireOrder = getSetupIssuedFireOrder(exactSetup);
    if (issuedFireOrder) {
      return {
        fireOrder: issuedFireOrder,
        firingUnitId: getFireOrderFiringUnitId(issuedFireOrder) || expectedUnitId,
        firingPointId: getFireOrderFiringPointId(issuedFireOrder) || expectedPointId,
        source: 'SETUP',
      };
    }

    return {
      fireOrder: null,
      firingUnitId: expectedUnitId,
      firingPointId: expectedPointId,
      source: null,
    };
  }

  return {
    fireOrder,
    firingUnitId: getFireOrderFiringUnitId(fireOrder),
    firingPointId: getFireOrderFiringPointId(fireOrder),
    source: fireOrder ? 'MISSION' : null,
  };
}

function isAdjustFireMission(mission = {}) {
  const warningOrder = firstPresent(mission?.cff?.warningOrder, mission?.fireOrder?.warningOrder);
  return String(warningOrder || '').trim().toUpperCase() === 'ADJUST FIRE';
}

function isFireForEffectMission(mission = {}) {
  const warningOrder = firstPresent(mission?.cff?.warningOrder, mission?.fireOrder?.warningOrder);
  return String(warningOrder || '').trim().toUpperCase() === 'FIRE FOR EFFECT';
}

function isObserverRecordMission(mission = {}) {
  return isAdjustFireMission(mission) || isFireForEffectMission(mission);
}

function getObserverInitialShotCount(mission = {}) {
  if (!isObserverRecordMission(mission)) return 1;
  const warningOrder = firstPresent(mission?.cff?.warningOrder, mission?.fireOrder?.warningOrder);
  return getFireOrderRoundsPerGun(mission?.fireOrder || {}, warningOrder);
}

function isCorrectionRound(round = {}) {
  const kind = String(round?.recordKind || round?.corrections?.recordKind || 'combined').trim().toLowerCase();
  return kind !== 'observation';
}

function hasObservationResult(round = {}) {
  const kind = String(round?.recordKind || round?.corrections?.recordKind || 'combined').trim().toLowerCase();
  if (kind === 'observation') return true;
  if (kind !== 'combined') return false;
  const corrections = round?.corrections || {};
  return [
    corrections.observedDeflection,
    corrections.observedRange,
    corrections.observedBurst,
    corrections.burstHeight,
  ].some((value) => value !== undefined && value !== null && String(value).trim() !== '');
}

function getRequiredShotNumber(rounds = [], context = null) {
  const source = context ? scopeMissionRounds(rounds, context) : (Array.isArray(rounds) ? rounds : []);
  const entries = buildCorrectionShotEntries(source.filter(isCorrectionRound));
  return entries.length ? entries[entries.length - 1].end + 1 : 1;
}

function getNextFireShotNumber(fireEvents = [], context = null) {
  const source = (Array.isArray(fireEvents) ? fireEvents : []).filter((event) => (
    !context
    || (String(event?.firingPointId || '') === String(context.firingPointId || '')
      && String(event?.firingUnitId || '') === String(context.firingUnitId || ''))
  ));
  const latest = source.reduce((max, event) => Math.max(max, Number(event?.shotNumber) || 0), 0);
  return latest + 1;
}

function getEligibleCommands(commands = [], shotNumber = 1) {
  return (Array.isArray(commands) ? commands : []).filter((command) => (
    canGunFireCommand(command, command.gunNumber, { shotNumber }).allowed
  ));
}

function buildFireAction({
  mission,
  commands = [],
  fireEvents = [],
  expectedFiringUnitId = '',
  expectedFiringPointId = '',
  shotNumberOverride = null,
}) {
  const resolvedContext = resolveFireActionContext(
    mission,
    expectedFiringUnitId,
    expectedFiringPointId,
  );
  const { fireOrder } = resolvedContext;
  const firingPointId = resolvedContext.firingPointId;
  const firingUnitId = resolvedContext.firingUnitId
    || String(commands.find((command) => String(command?.firingPointId || '') === firingPointId)?.firingUnitId || '');
  const override = Number(shotNumberOverride);
  const shotNumber = Number.isInteger(override) && override > 0
    ? override
    : getNextFireShotNumber(fireEvents, { firingPointId, firingUnitId });
  const contextMatches = Boolean(
    fireOrder
    && firingPointId
    && firingUnitId
    && (!expectedFiringPointId || String(expectedFiringPointId) === firingPointId)
    && (!expectedFiringUnitId || String(expectedFiringUnitId) === firingUnitId)
  );
  const scopedCommands = commands.filter((command) => (
    String(command.missionId || '') === String(mission?.id || '')
    && String(command.firingPointId || '') === firingPointId
    && String(command.firingUnitId || '') === firingUnitId
  ));
  const eligibleCommands = getEligibleCommands(scopedCommands, shotNumber);
  const event = fireEvents.find((item) => (
    String(item.firingPointId || '') === firingPointId
    && String(item.firingUnitId || '') === firingUnitId
    && Number(item.shotNumber) === shotNumber
  )) || null;
  const progresses = eligibleCommands.map((command) => getGunlineShotProgress(command, shotNumber));
  // A grouped evidence row advances its progress pointer to the next physical
  // shot as soon as the current shot is fired.  Fire confirmation, however,
  // must evaluate the exact requested shot or shots 2..N never receive their
  // own canonical MissionFireEvent.
  const statuses = eligibleCommands.map((command) => getGunlineShotStatus(command, shotNumber));
  const readyCount = statuses.filter((status) => status === 'READY').length;
  const firedCount = statuses.filter((status) => status === 'FIRED').length;
  const pendingCount = Math.max(0, eligibleCommands.length - readyCount - firedCount);
  const requiredRounds = progresses.length
    ? Math.max(...progresses.map((progress) => progress.requiredRounds))
    : 1;
  const completedRounds = progresses.length
    ? Math.min(...progresses.map((progress) => progress.completedRounds))
    : 0;
  const nextRound = Math.min(requiredRounds, completedRounds + 1);
  const representativeProgress = progresses[0] || null;
  let reason = '';
  if (!fireOrder) reason = 'ยังไม่ได้ออก Fire Order';
  else if (!firingPointId || !firingUnitId) reason = 'Fire Order ไม่มี Unit / FP context';
  else if (!contextMatches) reason = 'Unit / FP ที่เลือกไม่ตรงกับ Fire Order ล่าสุด';
  else if (event) reason = `นัด ${shotNumber} ยืนยัน FIRE แล้ว`;
  else if (!eligibleCommands.length) reason = 'ไม่พบปืนที่ได้รับคำสั่งยิง';
  else if (pendingCount > 0) reason = `รอ READY อีก ${pendingCount} ปืน`;
  else if (!readyCount) reason = 'ยังไม่มีปืน READY';

  return {
    canFire: Boolean(contextMatches && !event && eligibleCommands.length && pendingCount === 0 && readyCount > 0),
    reason,
    shotNumber,
    firingUnitId: firingUnitId || null,
    firingPointId: firingPointId || null,
    eligibleGunNumbers: eligibleCommands.map((command) => command.gunNumber),
    readyCount,
    firedCount,
    pendingCount,
    requiredRounds,
    completedRounds,
    remainingRounds: Math.max(0, requiredRounds - completedRounds),
    nextRound,
    currentShotNumber: shotNumber,
    groupStartShot: representativeProgress?.groupStartShot || shotNumber,
    groupEndShot: representativeProgress?.groupEndShot || shotNumber,
    groupShotCount: representativeProgress?.groupShotCount || requiredRounds,
    confirmed: Boolean(event),
    firedAt: event?.firedAt || null,
  };
}

function buildMassFireGroupFireAction({ mission, commands = [], fireEvents = [], members = [] }) {
  const normalizedMembers = (Array.isArray(members) ? members : [])
    .slice(0, 2)
    .map((member, index) => ({
      ...member,
      side: String(member?.side || (index === 0 ? 'LEFT' : 'RIGHT')).toUpperCase(),
      firingUnitId: String(member?.firingUnitId || ''),
      firingPointId: String(member?.firingPointId || ''),
    }));
  const candidateOrders = [
    mission?.fireOrder,
    ...(mission?.firingPointSetups || []).map((setup) => getSetupIssuedFireOrder(setup)),
  ].filter(Boolean);
  const normalizedKeys = new Set(normalizedMembers.map((member) => `${member.firingUnitId}:${member.firingPointId}`));
  const groupOrder = candidateOrders.find((order) => {
    const orderMembers = massFireMembers(order);
    return orderMembers.length === normalizedMembers.length
      && orderMembers.every((member) => normalizedKeys.has(`${member.firingUnitId}:${member.firingPointId}`));
  }) || mission?.fireOrder || {};
  const adjustingContext = massFireAdjustingContext(groupOrder);
  const participatingKeys = new Set(
    massFireParticipatingMembers(mission, groupOrder)
      .map((member) => `${member.firingUnitId}:${member.firingPointId}`)
  );
  const canonicalShotNumber = adjustingContext
    ? getNextFireShotNumber(fireEvents, {
      firingUnitId: adjustingContext.firingUnitId,
      firingPointId: adjustingContext.firingPointId,
    })
    : null;
  const memberActions = normalizedMembers.map((member) => {
    const participating = !adjustingContext
      || participatingKeys.has(`${member.firingUnitId}:${member.firingPointId}`);
    const endOfMission = isGunlineCommandEndOfMission({
      missionId: mission?.id,
      firingUnitId: member.firingUnitId,
      firingPointId: member.firingPointId,
    }, mission?.rounds || []);
    const action = buildFireAction({
      mission,
      commands,
      fireEvents,
      expectedFiringUnitId: member.firingUnitId,
      expectedFiringPointId: member.firingPointId,
      shotNumberOverride: canonicalShotNumber,
    });
    return {
      ...member,
      ...action,
      participating,
      canFire: Boolean(participating && action.canFire && !endOfMission),
      endOfMission,
      reason: !participating ? 'รอคำสั่งยิงหาผล' : (endOfMission ? 'จบภารกิจแล้ว' : action.reason),
    };
  });

  let reason = '';
  const activeMemberActions = memberActions.filter((member) => member.participating !== false);
  const shotNumbers = [...new Set(activeMemberActions.map((member) => Number(member.shotNumber || 0)).filter(Boolean))];
  if (memberActions.length !== 2 || memberActions.some((member) => !member.firingUnitId || !member.firingPointId)) {
    reason = 'Mass Fire ต้องมี Unit / FP ครบ 2 หน่วย';
  } else if (!activeMemberActions.length) {
    reason = 'ไม่พบหน่วยยิงสำหรับ phase ปัจจุบัน';
  } else if (activeMemberActions.some((member) => member.endOfMission)) {
    reason = 'ภารกิจฝั่งหนึ่งจบภารกิจแล้ว';
  } else if (shotNumbers.length !== 1) {
    reason = 'นัดของทั้งสองหน่วยไม่ตรงกัน';
  } else {
    const blockedMember = activeMemberActions.find((member) => !member.canFire);
    if (blockedMember) {
      const memberLabel = blockedMember.callSign || blockedMember.unitName || blockedMember.side;
      reason = `${memberLabel}: ${blockedMember.reason || 'ยังไม่พร้อม FIRE'}`;
    }
  }

  return {
    canFire: Boolean(!reason && memberActions.length === 2 && activeMemberActions.every((member) => member.canFire)),
    reason,
    shotNumber: shotNumbers.length === 1 ? shotNumbers[0] : null,
    phase: activeMemberActions.length === 1 ? 'ADJUST' : 'EFFECT',
    members: memberActions,
  };
}

function publicFireEvent(event) {
  if (!event) return null;
  return {
    id: event.id,
    scenarioId: event.scenarioId,
    missionId: event.missionId,
    firingUnitId: event.firingUnitId,
    firingPointId: event.firingPointId,
    shotNumber: event.shotNumber,
    source: event.source,
    firedAt: event.firedAt,
  };
}

function buildObserverFireSignal(mission = {}, requestedContext = null) {
  const requestedFiringUnitId = String(requestedContext?.firingUnitId || '');
  const requestedFiringPointId = String(requestedContext?.firingPointId || '');
  const rootFireOrder = mission.fireOrder || null;
  let resolved = requestedFiringUnitId && requestedFiringPointId
    ? resolveFireActionContext(mission, requestedFiringUnitId, requestedFiringPointId)
    : {
        fireOrder: rootFireOrder,
        firingUnitId: getFireOrderFiringUnitId(rootFireOrder),
        firingPointId: getFireOrderFiringPointId(rootFireOrder),
      };
  if (!resolved.fireOrder && rootFireOrder
    && getFireOrderFiringUnitId(rootFireOrder) === requestedFiringUnitId
    && getFireOrderFiringPointId(rootFireOrder) === requestedFiringPointId) {
    resolved = {
      fireOrder: rootFireOrder,
      firingUnitId: requestedFiringUnitId,
      firingPointId: requestedFiringPointId,
    };
  }
  const fireOrder = resolved.fireOrder || null;
  const firingPointId = String(resolved.firingPointId || requestedFiringPointId || '');
  const firingUnitId = String(resolved.firingUnitId || requestedFiringUnitId || '');
  const hasExactContext = Boolean(fireOrder && firingPointId && firingUnitId);
  const context = { firingPointId, firingUnitId };
  const scopedRounds = hasExactContext ? scopeMissionRounds(mission.rounds || [], context) : [];
  const contextualMission = fireOrder === rootFireOrder ? mission : { ...mission, fireOrder };
  const initialShotCount = getObserverInitialShotCount(contextualMission);
  const initialGroupEntry = { start: 1, end: initialShotCount, count: initialShotCount };
  const correctionEntries = buildCorrectionShotEntries(
    scopedRounds.filter(isCorrectionRound),
    { initialShotNumber: initialShotCount },
  );
  const shotGroups = [initialGroupEntry, ...correctionEntries];
  const plannedEndShot = shotGroups[shotGroups.length - 1].end;
  const observedShots = new Set();
  scopedRounds.filter(hasObservationResult).forEach((round) => {
    const numbers = explicitRoundNumbers(
      round?.ammo?.roundLabel ?? round?.corrections?.roundLabel ?? round?.roundSeq,
    );
    const shot = Number(round?.corrections?.observedShotNumber || numbers[0]);
    if (Number.isInteger(shot) && shot > 0) observedShots.add(shot);
  });
  const matchingEvents = (hasExactContext ? mission.fireEvents || [] : [])
    .filter((event) => (
      String(event.firingPointId) === firingPointId
      && String(event.firingUnitId) === firingUnitId
    ))
    .sort((left, right) => Number(right.shotNumber) - Number(left.shotNumber));
  const firedShotNumbers = [...new Set(matchingEvents
    .map((event) => Number(event.shotNumber))
    .filter((shotNumber) => Number.isInteger(shotNumber) && shotNumber > 0))]
    .sort((left, right) => left - right);
  const recordMission = isObserverRecordMission(contextualMission);
  const pendingObservationShots = recordMission
    ? firedShotNumbers.filter((shotNumber) => !observedShots.has(shotNumber))
    : [];
  const pendingObservationEvent = recordMission
    ? [...matchingEvents]
      .sort((left, right) => Number(left.shotNumber) - Number(right.shotNumber))
      .find((event) => !observedShots.has(Number(event.shotNumber))) || null
    : null;
  const latestEvent = matchingEvents[0] || null;
  const requiredShotNumber = pendingObservationEvent?.shotNumber || ((Number(latestEvent?.shotNumber) || 0) + 1);
  const canSubmitObservation = Boolean(hasExactContext && recordMission && pendingObservationEvent);
  const canSubmitCorrection = Boolean(
    hasExactContext
    && recordMission
    && !pendingObservationEvent
    && latestEvent
    && observedShots.has(Number(latestEvent.shotNumber))
    && Number(latestEvent.shotNumber) >= plannedEndShot
  );
  const canSubmitEndOfMission = Boolean(
    hasExactContext
    && fireOrder
    && latestEvent
    && Number(latestEvent.shotNumber) >= plannedEndShot
    && (!recordMission || canSubmitCorrection)
  );
  let waitingReason = '';
  if (!fireOrder) waitingReason = 'WAITING FIRE ORDER';
  else if (!pendingObservationEvent && !canSubmitCorrection && !canSubmitEndOfMission) waitingReason = `WAITING FIRE · SHOT ${requiredShotNumber}`;
  const activeGroupEntry = shotGroups.find((entry) => (
    Number(requiredShotNumber) >= entry.start && Number(requiredShotNumber) <= entry.end
  ));
  return {
    requiredShotNumber,
    firedShotNumbers,
    pendingObservationShots,
    latestConfirmedShot: latestEvent?.shotNumber || 0,
    canSubmitObservation,
    canSubmitCorrection,
    canSubmitEndOfMission,
    activeGroup: activeGroupEntry
      ? { start: activeGroupEntry.start, end: activeGroupEntry.end, count: activeGroupEntry.count }
      : null,
    firedAt: pendingObservationEvent?.firedAt || latestEvent?.firedAt || null,
    source: pendingObservationEvent?.source || latestEvent?.source || null,
    firingUnitId: pendingObservationEvent?.firingUnitId || latestEvent?.firingUnitId || firingUnitId || null,
    firingPointId: pendingObservationEvent?.firingPointId || latestEvent?.firingPointId || firingPointId || null,
    firingUnitLabel: pendingObservationEvent?.firingUnit?.shortName || pendingObservationEvent?.firingUnit?.unitName || pendingObservationEvent?.firingUnit?.callSign || latestEvent?.firingUnit?.shortName || null,
    firingPointLabel: pendingObservationEvent?.firingPoint?.name || latestEvent?.firingPoint?.name || null,
    waitingReason,
  };
}

module.exports = {
  buildMassFireGroupFireAction,
  buildFireAction,
  buildObserverFireSignal,
  getEligibleCommands,
  getFireOrderFiringPointId,
  getFireOrderFiringUnitId,
  getRequiredShotNumber,
  getNextFireShotNumber,
  getObserverInitialShotCount,
  resolveFireActionContext,
  isAdjustFireMission,
  isFireForEffectMission,
  isObserverRecordMission,
  isCorrectionRound,
  publicFireEvent,
};
