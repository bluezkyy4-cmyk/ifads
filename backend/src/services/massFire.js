const { createHash } = require('crypto');
const { formatWorksheetMils4, patchFiringSheetMils } = require('./firingSheetMils');

const MASS_FIRE_RECORD_ROWS_KEY = '__massFireRecordRows';
const MASS_FIRE_RECORD_START_CELL = 144;
const MASS_FIRE_RECORD_STRIDE = 16;
const MASS_FIRE_RECORD_ROW_COUNT = 13;
const MASS_FIRE_REPEAT_TYPE = 'ยิงซ้ำ';
const MASS_FIRE_EFFECT_TYPE = 'ยิงหาผล';
const MASS_FIRE_EOM_TYPE = 'จบภารกิจ';

function firstPresent(...values) {
  return values.find((value) => value !== undefined && value !== null && value !== '');
}

function text(value) {
  return String(value ?? '').trim();
}

function stableJson(value) {
  if (Array.isArray(value)) return value.map(stableJson);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .map((key) => [key, stableJson(value[key])]),
  );
}

function buildMassFireRoundComputationSignature(round = {}, fireOrder = {}) {
  const source = {
    version: 1,
    roundId: text(round?.id),
    firingUnitId: text(round?.firingUnitId),
    firingPointId: text(round?.firingPointId),
    corrections: round?.corrections || null,
    ammo: round?.ammo || null,
    massFire: {
      groupId: text(fireOrder?.massFire?.groupId),
      role: text(fireOrder?.massFire?.role).toUpperCase(),
      viewFiringUnitId: text(fireOrder?.massFire?.viewFiringUnitId),
    },
    issuedAt: fireOrder?.issuedAt || null,
    computationSnapshot: fireOrder?.computationSnapshot || null,
    computationSetup: fireOrder?.computationSetup || null,
  };
  return createHash('sha256').update(JSON.stringify(stableJson(source))).digest('hex');
}

function positiveInteger(value, fallback = 1) {
  const match = text(value).match(/\d+/);
  const numeric = match ? Number(match[0]) : Number(fallback);
  return Number.isInteger(numeric) && numeric > 0 ? numeric : fallback;
}

function formatCircledNumber(value) {
  const count = Number(value);
  if (!Number.isInteger(count) || count < 1) return text(value);
  if (count <= 20) return String.fromCodePoint(0x245f + count);
  if (count <= 35) return String.fromCodePoint(0x3250 + (count - 20));
  if (count <= 50) return String.fromCodePoint(0x32b0 + (count - 35));
  return String(count);
}

function formatProjectile(value) {
  const normalized = text(value).toUpperCase();
  if (normalized === 'HE') return 'รบ.';
  if (normalized === 'WP') return 'คข.';
  if (normalized === 'ILLUM') return 'สส.';
  if (normalized === 'SMOKE') return 'ค.';
  return text(value);
}

function formatFuze(value) {
  const normalized = text(value).toUpperCase();
  if (normalized === 'Q' || normalized === 'QUICK') return 'ช.ไว';
  if (normalized === 'TI' || normalized === 'TIME' || normalized === 'MTSQ') return 'ช.เวลา';
  if (normalized === 'VT' || normalized === 'PROX') return 'ช.วีที';
  return text(value);
}

function isAdjustFire(mission = {}) {
  const warning = text(firstPresent(mission?.cff?.warningOrder, mission?.warningOrder)).toUpperCase();
  return warning.includes('ADJUST FIRE') || warning.includes('ปรับการยิง');
}

function massFireAdjustingContext(fireOrder = {}) {
  const members = massFireMembers(fireOrder);
  const raw = fireOrder?.massFire?.adjustingContext;
  if (!raw || typeof raw !== 'object') return null;
  const firingUnitId = text(raw.firingUnitId);
  const firingPointId = text(raw.firingPointId);
  const adjustingElement = text(raw.adjustingElement);
  const gunNumber = Number(raw.gunNumber || adjustingElement.match(/#?\s*(\d+)/)?.[1]);
  const member = members.find((item) => (
    text(item.firingUnitId) === firingUnitId
    && text(item.firingPointId) === firingPointId
  ));
  if (!member || !Number.isInteger(gunNumber) || gunNumber < 1) return null;
  return {
    ...raw,
    side: text(raw.side || member.side).toUpperCase(),
    firingUnitId,
    firingPointId,
    adjustingElement: adjustingElement || `#${gunNumber}`,
    gunNumber,
  };
}

function massFireHasEnteredEffect(mission = {}, fireOrder = {}) {
  const memberKeys = new Set(massFireMembers(fireOrder).map(memberContextKey));
  return (Array.isArray(mission?.rounds) ? mission.rounds : []).some((round) => (
    memberKeys.has(roundContextKey(round))
    && text(round?.corrections?.recordKind).toLowerCase() !== 'observation'
    && text(round?.corrections?.fireType) === MASS_FIRE_EFFECT_TYPE
  ));
}

function massFireParticipatingMembers(mission = {}, fireOrder = {}) {
  const members = massFireMembers(fireOrder);
  const adjustingContext = massFireAdjustingContext(fireOrder);
  if (!adjustingContext || !isAdjustFire(mission) || massFireHasEnteredEffect(mission, fireOrder)) {
    return members;
  }
  return members.filter((member) => memberContextKey(member) === (
    `${adjustingContext.firingUnitId}:${adjustingContext.firingPointId}`
  ));
}

function massFireRoundRequiresPair(mission = {}, round = {}, group = null) {
  if (!group) return false;
  const fireType = text(round?.corrections?.fireType);
  if (fireType === MASS_FIRE_EFFECT_TYPE) return true;
  if (fireType !== MASS_FIRE_REPEAT_TYPE) return false;
  if (!massFireAdjustingContext(group.fireOrder)) return true;
  return massFireHasEnteredEffect(mission, group.fireOrder);
}

function memberAmmoCount(mission, commonFireOrder, member) {
  if (isAdjustFire(mission)) {
    const adjustingContext = massFireAdjustingContext(commonFireOrder);
    if (adjustingContext && memberContextKey(member) !== `${adjustingContext.firingUnitId}:${adjustingContext.firingPointId}`) {
      return 0;
    }
    return positiveInteger(member?.fireOrder?.adjustRounds ?? commonFireOrder?.adjustRounds, 1);
  }
  const roundsPerGun = positiveInteger(
    member?.fireOrder?.methodOfFireEffect ?? commonFireOrder?.methodOfFireEffect,
    1
  );
  const gunCount = positiveInteger(member?.gunCount, 4);
  return roundsPerGun * gunCount;
}

function worksheetNumber(value, decimals = 0) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return '';
  return decimals > 0 ? numeric.toFixed(decimals).replace(/\.0+$/, '') : String(Math.round(numeric));
}

function worksheetRange(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return '';
  return String(Math.round(numeric / 10) * 10);
}

function getMemberCharge(member = {}) {
  return text(firstPresent(
    member?.charge,
    member?.computationSnapshot?.controls?.charge,
    member?.fireOrder?.effectCharge,
    member?.fireOrder?.lotChgEffect
  )).replace(/^(CHG|บจ\.?)\s*/i, '').trim();
}

function memberLabel(member = {}) {
  return text(firstPresent(member.callSign, member.unitName, member.firingUnitName, member.firingUnitId));
}

function massFireAmmoType(commonFireOrder = {}) {
  return [
    formatProjectile(firstPresent(commonFireOrder.projectileEffect, commonFireOrder.projectileAdj)),
    formatFuze(firstPresent(commonFireOrder.fuzeEffect, commonFireOrder.fuzeAdj)),
  ].filter(Boolean).join('');
}

function memberContextKey(member = {}) {
  return `${text(member.firingUnitId)}:${text(member.firingPointId)}`;
}

function roundContextKey(round = {}) {
  return `${text(round.firingUnitId)}:${text(round.firingPointId)}`;
}

function selectMassFireCancellationArtifacts({ rounds = [], fireEvents = [] } = {}, contexts = []) {
  const contextKeys = new Set(
    (Array.isArray(contexts) ? contexts : [])
      .map((context) => ({
        firingUnitId: text(context?.firingUnitId),
        firingPointId: text(context?.firingPointId),
      }))
      .filter((context) => context.firingUnitId && context.firingPointId)
      .map(memberContextKey),
  );
  const belongsToGroup = (record) => contextKeys.has(roundContextKey(record));
  const isRecordOfFire = (round) => text(round?.corrections?.recordKind).toLowerCase() !== 'observation';
  return {
    rounds: (Array.isArray(rounds) ? rounds : []).filter(belongsToGroup).filter(isRecordOfFire),
    fireEvents: (Array.isArray(fireEvents) ? fireEvents : []).filter(belongsToGroup),
  };
}

function massFireMembers(fireOrder = {}) {
  return (Array.isArray(fireOrder?.massFire?.members) ? fireOrder.massFire.members : [])
    .slice(0, 2)
    .sort((left, right) => Number(left?.orderIndex || 0) - Number(right?.orderIndex || 0));
}

function resolveMassFireGroup(mission = {}, context = {}) {
  const candidateOrders = [
    mission?.fireOrder,
    ...(Array.isArray(mission?.firingPointSetups)
      ? mission.firingPointSetups.map((setup) => setup?.controls?.issuedFireOrder)
      : []),
  ].filter(Boolean);
  const contextKey = roundContextKey(context);
  for (const fireOrder of candidateOrders) {
    const members = massFireMembers(fireOrder);
    const groupId = text(fireOrder?.massFire?.groupId);
    if (groupId && members.length === 2 && members.some((member) => memberContextKey(member) === contextKey)) {
      return { groupId, members, fireOrder };
    }
  }
  return null;
}

function massFireActionId(round = {}) {
  return text(round?.corrections?.massFireActionId);
}

function isMassFireRepeatRound(round = {}) {
  return text(round?.corrections?.fireType) === MASS_FIRE_REPEAT_TYPE;
}

function withMassFireActionMetadata(corrections = {}, group = {}, actionId = '') {
  return {
    ...(corrections || {}),
    massFireGroupId: text(group.groupId),
    massFireActionId: text(actionId),
  };
}

function findMassFireCompanionRound(rounds = [], round = {}, group = null) {
  const actionId = massFireActionId(round);
  if (!group || !actionId) return null;
  return (Array.isArray(rounds) ? rounds : []).find((candidate) => (
    String(candidate?.id || '') !== String(round?.id || '')
    && massFireActionId(candidate) === actionId
    && text(candidate?.corrections?.massFireGroupId) === text(group.groupId)
  )) || null;
}

function normalizeRecordRowMils(cells = {}) {
  const next = { ...cells };
  [6, 8].forEach((offset) => {
    const formatted = formatWorksheetMils4(next[offset]);
    if (formatted) next[offset] = formatted;
  });
  return next;
}

function writeMemberCalculationToRow(cells, member = {}) {
  const absolute = {};
  writeMemberCalculation(absolute, 4, member);
  Object.entries(absolute).forEach(([offset, value]) => {
    cells[Number(offset)] = value;
  });
  return normalizeRecordRowMils(cells);
}

function memberInitialRecordRow(member = {}, count = 0, ammoType = '', memberIndex = 0) {
  const cells = writeMemberCalculationToRow({}, member);
  const label = memberLabel(member);
  const charge = getMemberCharge(member);
  if (label || charge) cells[4] = [label, charge ? `บจ. ${charge}` : ''].filter(Boolean).join(' · ');
  cells[14] = formatCircledNumber(count);
  if (ammoType) cells[15] = ammoType;
  return {
    key: `initial:${text(member.firingUnitId)}:${text(member.firingPointId)}`,
    stageKey: 'initial',
    kind: 'INITIAL',
    memberIndex,
    firingUnitId: text(member.firingUnitId),
    firingPointId: text(member.firingPointId),
    roundId: null,
    cells,
  };
}

function specialCorrectionRows(member = {}) {
  return (Array.isArray(member?.computationSnapshot?.specialCorrectionFireData?.rows)
    ? member.computationSnapshot.specialCorrectionFireData.rows
    : [])
    .map((row) => ({ ...row, gun: Number(row?.gun ?? row?.gunNumber) }))
    .filter((row) => Number.isInteger(row.gun) && row.gun > 0)
    .sort((left, right) => left.gun - right.gun);
}

function writeSpecialCorrectionCalculation(cells = {}, row = {}) {
  if (row.chartDeflection != null) cells[6] = worksheetNumber(row.chartDeflection);
  if (row.totalDfCorrection != null) cells[7] = worksheetNumber(row.totalDfCorrection, 1);
  if (row.deflection != null) cells[8] = worksheetNumber(row.deflection);
  if (row.range != null) cells[9] = worksheetRange(row.range);
  if (row.site != null) cells[11] = worksheetNumber(row.site, 1);
  if (row.elevation != null) cells[12] = worksheetNumber(row.elevation, 1);
  if (row.qe != null) cells[13] = worksheetNumber(row.qe);
  return normalizeRecordRowMils(cells);
}

function specialCorrectionInitialRows(member = {}, totalCount = 0, ammoType = '', memberIndex = 0) {
  const rows = specialCorrectionRows(member);
  if (!rows.length) return [];
  const allGuns = totalCount > 0 && totalCount % rows.length === 0;
  const roundsPerGun = allGuns ? totalCount / rows.length : 0;
  const adjustingGun = Number(text(member?.fireOrder?.adjustingElement).match(/#?\s*(\d+)/)?.[1]);
  const label = memberLabel(member);
  const charge = getMemberCharge(member);
  const primaryGunNumber = Number(member?.computationSnapshot?.specialCorrectionFireData?.primaryGunNumber);
  return rows.map((row, rowIndex) => {
    const cells = writeSpecialCorrectionCalculation({}, row);
    cells[4] = [label, `#${row.gun}`, charge ? `บจ. ${charge}` : ''].filter(Boolean).join(' · ');
    const count = allGuns
      ? roundsPerGun * (rowIndex + 1)
      : row.gun === adjustingGun
        ? totalCount
        : 0;
    cells[14] = formatCircledNumber(count);
    if (ammoType) cells[15] = ammoType;
    return {
      key: `initial-special:${text(member.firingUnitId)}:${text(member.firingPointId)}:gun:${row.gun}`,
      stageKey: 'initial-special',
      kind: 'INITIAL',
      memberIndex,
      firingUnitId: text(member.firingUnitId),
      firingPointId: text(member.firingPointId),
      gunNumber: row.gun,
      primaryGun: row.gun === primaryGunNumber,
      specialCorrection: true,
      roundId: null,
      cells,
    };
  });
}

function recordRowFromStoredCells(cellValues = {}, rowIndex = 0, member = {}, memberIndex = 0) {
  const base = MASS_FIRE_RECORD_START_CELL + (rowIndex * MASS_FIRE_RECORD_STRIDE);
  const cells = {};
  for (let offset = 0; offset < MASS_FIRE_RECORD_STRIDE; offset += 1) {
    if (cellValues[base + offset] != null && cellValues[base + offset] !== '') {
      cells[offset] = cellValues[base + offset];
    }
  }
  return {
    key: `initial:${text(member.firingUnitId)}:${text(member.firingPointId)}`,
    stageKey: 'initial',
    kind: 'INITIAL',
    memberIndex,
    firingUnitId: text(member.firingUnitId),
    firingPointId: text(member.firingPointId),
    roundId: null,
    cells: normalizeRecordRowMils(cells),
  };
}

function separatorRecordRow(stageKey, order) {
  return {
    key: `separator:${stageKey}:${order}`,
    stageKey,
    kind: 'SEPARATOR',
    separator: true,
    cells: {},
  };
}

function copyFireDataCells(sourceCells = {}) {
  const cells = {};
  for (let offset = 5; offset <= 13; offset += 1) {
    if (sourceCells[offset] != null && sourceCells[offset] !== '') cells[offset] = sourceCells[offset];
  }
  return cells;
}

function correctionDisplay(value, side = '') {
  const raw = text(value);
  if (!raw || raw === '-' || raw === '—') return '';
  return side ? `${side} ${raw}` : raw;
}

function writeComputedRoundCells(cells, round = {}, fireOrder = {}) {
  const computed = round?.computed || {};
  const storedSignature = text(computed?.massFireSourceSignature);
  if (storedSignature
    && storedSignature !== buildMassFireRoundComputationSignature(round, fireOrder)) {
    return normalizeRecordRowMils(cells);
  }
  const values = computed?.values || computed;
  const chartDeflection = firstPresent(values.newChtDf, values.chartDeflection, values.chtDf);
  const deflection = firstPresent(values.newDf, values.deflectionToFire, values.deflection);
  const range = firstPresent(values.newChartRange, values.chartRange, values.range);
  const site = firstPresent(values.totalSite, values.site);
  const elevation = firstPresent(values.newEl, values.elevation, values.el);
  const qe = firstPresent(values.newQe, values.qe, values.quadrantElevation);
  const fuzeSetting = firstPresent(values.newFsToFire, values.adjustedFuzeSetting, values.fuzeSetting);
  if (fuzeSetting != null) cells[5] = worksheetNumber(fuzeSetting, 1);
  if (chartDeflection != null) cells[6] = worksheetNumber(chartDeflection);
  if (deflection != null) cells[8] = worksheetNumber(deflection);
  if (range != null) cells[9] = worksheetRange(range);
  if (site != null) cells[11] = worksheetNumber(site, 1);
  if (elevation != null) cells[12] = worksheetNumber(elevation, 1);
  if (qe != null) cells[13] = worksheetNumber(qe);
  return normalizeRecordRowMils(cells);
}

function roundActualAmmoCount(round = {}, member = {}, { allGuns = false } = {}) {
  const corrections = round?.corrections || {};
  const ammo = round?.ammo || {};
  if (corrections.noFire === true || text(corrections.fireType) === MASS_FIRE_EOM_TYPE || Number(ammo.count) === 0) return 0;
  const perGun = positiveInteger(ammo.count, 1);
  if (text(corrections.fireType) === MASS_FIRE_EFFECT_TYPE
    || (text(corrections.fireType) === MASS_FIRE_REPEAT_TYPE && allGuns)) {
    return perGun * positiveInteger(member?.gunCount, 4);
  }
  return perGun;
}

function roundAmmoType(round = {}, fallback = '') {
  const shell = formatProjectile(round?.ammo?.shell);
  const fuze = formatFuze(round?.ammo?.fuze);
  return [shell, fuze].filter(Boolean).join('') || fallback;
}

function buildMassFireRoundRow({ round, member, memberIndex, previousRow, runningCount, fallbackAmmoType, fireOrder = {}, allGuns = false }) {
  const corrections = round?.corrections || {};
  const fireType = text(corrections.fireType);
  const perGunCount = positiveInteger(round?.ammo?.count, 1);
  let cells = {};
  let kind = 'ROUND';
  if (fireType === MASS_FIRE_REPEAT_TYPE) {
    kind = 'REPEAT';
    cells = copyFireDataCells(previousRow?.cells || {});
    cells[0] = MASS_FIRE_REPEAT_TYPE;
    cells[4] = `ยซ. ${formatCircledNumber(perGunCount)}`;
  } else if (fireType === MASS_FIRE_EOM_TYPE) {
    kind = 'EOM';
    cells[0] = 'จภ.';
    cells[4] = 'จภ.';
  } else {
    cells[0] = fireType || 'ปรับการยิง';
    cells[1] = correctionDisplay(corrections.correctionDeflection);
    cells[2] = correctionDisplay(corrections.correctionRange, corrections.correctionRangeSide);
    cells[3] = correctionDisplay(corrections.correctionBurst);
    cells[4] = fireType;
    cells = writeComputedRoundCells(cells, round, fireOrder);
  }
  const actualCount = roundActualAmmoCount(round, member, { allGuns });
  if (actualCount > 0) {
    cells[14] = formatCircledNumber(runningCount + actualCount);
    const ammoType = roundAmmoType(round, fallbackAmmoType);
    if (ammoType) cells[15] = ammoType;
  }
  return {
    key: `round:${text(round?.id)}`,
    stageKey: massFireActionId(round) || `round:${text(round?.id)}`,
    kind,
    memberIndex,
    firingUnitId: text(member?.firingUnitId),
    firingPointId: text(member?.firingPointId),
    roundId: text(round?.id) || null,
    actualCount,
    cells: normalizeRecordRowMils(cells),
  };
}

function recordStageKey(round = {}) {
  const actionId = massFireActionId(round);
  if (actionId) return `action:${actionId}`;
  const corrections = round?.corrections || {};
  if (text(corrections.fireType) === MASS_FIRE_EOM_TYPE) {
    return `eom:${text(corrections.massFireGroupId) || 'group'}`;
  }
  if (text(corrections.fireType) === MASS_FIRE_REPEAT_TYPE) {
    const span = corrections.shotSpan || {};
    return `legacy-repeat:${Number(span.start) || text(corrections.roundLabel)}:${Number(span.end) || ''}`;
  }
  return `round:${text(round.id)}`;
}

function analyzeMassFireRepeatPairs(mission = {}) {
  const stages = new Map();
  const invalid = [];

  (Array.isArray(mission?.rounds) ? mission.rounds : [])
    .filter(isMassFireRepeatRound)
    .forEach((round) => {
      const group = resolveMassFireGroup(mission, round);
      if (!group) return;
      if (!massFireRoundRequiresPair(mission, round, group)) return;
      const stageKey = `${group.groupId}:${recordStageKey(round)}`;
      if (!stages.has(stageKey)) {
        stages.set(stageKey, {
          key: stageKey,
          groupId: group.groupId,
          group,
          actionId: massFireActionId(round) || '',
          rounds: [],
        });
      }
      const stage = stages.get(stageKey);
      if (!stage.actionId) stage.actionId = massFireActionId(round) || '';
      stage.rounds.push(round);
    });

  const repairs = [];
  stages.forEach((stage) => {
    const roundsByContext = new Map();
    stage.rounds.forEach((round) => {
      const contextKey = roundContextKey(round);
      if (roundsByContext.has(contextKey)) {
        invalid.push({
          missionId: mission?.id || null,
          targetNumber: mission?.targetNumber || null,
          groupId: stage.groupId,
          stageKey: stage.key,
          contextKey,
          reason: 'พบ Record ยิงซ้ำซ้ำใน Unit/FP เดียวกัน',
        });
        return;
      }
      roundsByContext.set(contextKey, round);
    });
    const missingMembers = stage.group.members.filter((member) => !roundsByContext.has(memberContextKey(member)));
    const metadataMismatch = stage.rounds.some((round) => (
      text(round?.corrections?.massFireGroupId) !== stage.groupId
      || !massFireActionId(round)
      || (stage.actionId && massFireActionId(round) !== stage.actionId)
    ));
    if (missingMembers.length || metadataMismatch) {
      repairs.push({
        ...stage,
        missingMembers,
        metadataMismatch,
      });
    }
  });

  return { repairs, invalid };
}

function massFireInitialRows(cellValues = {}, fireOrder = {}) {
  const metadata = cellValues?.[MASS_FIRE_RECORD_ROWS_KEY];
  if (Array.isArray(metadata?.rows)) {
    return metadata.rows.filter((row) => row?.kind === 'INITIAL').map((row) => ({ ...row, cells: { ...(row.cells || {}) } }));
  }
  const members = massFireMembers(fireOrder);
  const role = text(fireOrder?.massFire?.role).toUpperCase();
  if (role === 'HIGHER') {
    return members.map((member, index) => recordRowFromStoredCells(cellValues, index * 2, member, index));
  }
  const viewUnitId = text(fireOrder?.massFire?.viewFiringUnitId);
  const memberIndex = Math.max(0, members.findIndex((member) => text(member.firingUnitId) === viewUnitId));
  const member = members[memberIndex] || members[0] || {};
  return [recordRowFromStoredCells(cellValues, memberIndex * 2, member, memberIndex)];
}

function applyRecordRowsToNumericCells(cellValues = {}, rows = []) {
  const projected = { ...cellValues };
  for (let rowIndex = 0; rowIndex < MASS_FIRE_RECORD_ROW_COUNT; rowIndex += 1) {
    const base = MASS_FIRE_RECORD_START_CELL + (rowIndex * MASS_FIRE_RECORD_STRIDE);
    for (let offset = 0; offset < MASS_FIRE_RECORD_STRIDE; offset += 1) delete projected[base + offset];
  }
  rows.slice(0, MASS_FIRE_RECORD_ROW_COUNT).forEach((row, rowIndex) => {
    const base = MASS_FIRE_RECORD_START_CELL + (rowIndex * MASS_FIRE_RECORD_STRIDE);
    Object.entries(row?.cells || {}).forEach(([offset, value]) => {
      if (value != null && value !== '') projected[base + Number(offset)] = value;
    });
  });
  return projected;
}

function projectMassFireRecordRows(sheet = {}, mission = {}) {
  const fireOrder = sheet?.fireOrder || {};
  const groupId = text(fireOrder?.massFire?.groupId);
  const role = text(fireOrder?.massFire?.role).toUpperCase();
  if (!groupId || !['HIGHER', 'MEMBER'].includes(role)) return sheet;
  const members = massFireMembers(fireOrder);
  if (members.length !== 2) return sheet;
  const sourceCellValues = sheet?.cellValues || {};
  const initialRows = massFireInitialRows(sourceCellValues, fireOrder).map((row) => {
    const memberIndex = Math.max(0, members.findIndex((member) => memberContextKey(member) === `${row.firingUnitId}:${row.firingPointId}`));
    const member = members[memberIndex] || members[0];
    return {
      ...row,
      memberIndex,
      cells: {
        ...(row.cells || {}),
        14: row.specialCorrection
          ? row.cells?.[14]
          : formatCircledNumber(memberAmmoCount(mission, fireOrder, member)),
      },
    };
  });
  const initialByContext = new Map();
  initialRows.forEach((row) => {
    const key = `${row.firingUnitId}:${row.firingPointId}`;
    if (!initialByContext.has(key)) initialByContext.set(key, []);
    initialByContext.get(key).push(row);
  });
  const initialCounts = members.map((member) => {
    const numeric = memberAmmoCount(mission, fireOrder, member);
    return { raw: formatCircledNumber(numeric), numeric };
  });
  const correctionRounds = (Array.isArray(mission?.rounds) ? mission.rounds : [])
    .filter((round) => text(round?.corrections?.recordKind).toLowerCase() !== 'observation')
    .filter((round) => members.some((member) => memberContextKey(member) === roundContextKey(round)))
    .sort((left, right) => {
      const timeDiff = new Date(left?.firedAt || 0).getTime() - new Date(right?.firedAt || 0).getTime();
      return timeDiff || Number(left?.roundSeq || 0) - Number(right?.roundSeq || 0);
    });
  const stages = [];
  const stageByKey = new Map();
  correctionRounds.forEach((round) => {
    const key = recordStageKey(round);
    if (!stageByKey.has(key)) {
      const stage = { key, rounds: new Map(), order: stages.length };
      stageByKey.set(key, stage);
      stages.push(stage);
    }
    stageByKey.get(key).rounds.set(roundContextKey(round), round);
  });

  const runningCounts = initialCounts.map((count) => count.numeric);
  const memberInitialRows = members.map((member, index) => {
    const rows = initialByContext.get(memberContextKey(member)) || [];
    return rows.length ? rows : [memberInitialRecordRow(member, runningCounts[index], massFireAmmoType(fireOrder), index)];
  });
  const latestRows = memberInitialRows.map((rows) => rows.find((row) => row.primaryGun) || rows[rows.length - 1] || null);
  const memberRows = memberInitialRows.map((rows) => [...rows]);
  const hasSpecialInitialRows = memberInitialRows.some((rows) => rows.some((row) => row.specialCorrection));
  const summaryRows = hasSpecialInitialRows
    ? memberInitialRows.flatMap((rows, index) => (
      index < memberInitialRows.length - 1 ? [...rows, separatorRecordRow('special-unit', index)] : rows
    ))
    : memberInitialRows.flat();
  if (stages.length) summaryRows.push(separatorRecordRow('initial', 0));

  stages.forEach((stage, stageIndex) => {
    const stageRows = [];
    const exemplar = [...stage.rounds.values()][0] || null;
    const stageFireType = text(exemplar?.corrections?.fireType);
    const hasAdjustingContext = Boolean(massFireAdjustingContext(fireOrder));
    const stageUsesAllGuns = stageFireType === MASS_FIRE_EFFECT_TYPE
      || (stageFireType === MASS_FIRE_REPEAT_TYPE && (!hasAdjustingContext || stage.rounds.size > 1));
    members.forEach((member, memberIndex) => {
      const round = stage.rounds.get(memberContextKey(member)) || null;
      if (!round) {
        if (isMassFireRepeatRound(exemplar) && !hasAdjustingContext) {
          const virtualRow = buildMassFireRoundRow({
            round: {
              ...exemplar,
              id: null,
              firingUnitId: member.firingUnitId,
              firingPointId: member.firingPointId,
            },
            member,
            memberIndex,
            previousRow: latestRows[memberIndex],
            runningCount: runningCounts[memberIndex],
            fallbackAmmoType: massFireAmmoType(fireOrder),
            fireOrder,
            allGuns: true,
          });
          virtualRow.key = `virtual:${stage.key}:${memberIndex}`;
          virtualRow.stageKey = stage.key;
          virtualRow.projectedLegacyCompanion = true;
          virtualRow.roundId = null;
          if (virtualRow.actualCount > 0) {
            runningCounts[memberIndex] += virtualRow.actualCount;
            latestRows[memberIndex] = virtualRow;
          }
          memberRows[memberIndex].push(virtualRow);
          stageRows.push(virtualRow);
        } else {
          stageRows.push({
            key: `missing:${stage.key}:${memberIndex}`,
            stageKey: stage.key,
            kind: 'MISSING',
            memberIndex,
            firingUnitId: text(member.firingUnitId),
            firingPointId: text(member.firingPointId),
            roundId: null,
            cells: {},
          });
        }
        return;
      }
      const row = buildMassFireRoundRow({
        round,
        member,
        memberIndex,
        previousRow: latestRows[memberIndex],
        runningCount: runningCounts[memberIndex],
        fallbackAmmoType: massFireAmmoType(fireOrder),
        fireOrder,
        allGuns: stageUsesAllGuns,
      });
      if (row.actualCount > 0) {
        runningCounts[memberIndex] += row.actualCount;
        latestRows[memberIndex] = row;
      }
      memberRows[memberIndex].push(row);
      stageRows.push(row);
    });
    if (stageRows.some((row) => row.kind === 'EOM')) {
      members.forEach((member, memberIndex) => {
        const ownRows = memberRows[memberIndex];
        for (let index = ownRows.length - 1; index >= 0; index -= 1) {
          if (ownRows[index]?.actualCount > 0 || ownRows[index]?.kind === 'INITIAL') {
            ownRows[index] = { ...ownRows[index], ammoBoundary: true };
            const summaryIndex = summaryRows.findIndex((row) => row.key === ownRows[index].key);
            if (summaryIndex >= 0) summaryRows[summaryIndex] = { ...summaryRows[summaryIndex], ammoBoundary: true };
            break;
          }
        }
      });
    }
    summaryRows.push(...stageRows);
    if (stageIndex < stages.length - 1) summaryRows.push(separatorRecordRow(stage.key, stageIndex + 1));
  });

  const viewUnitId = text(fireOrder?.massFire?.viewFiringUnitId);
  const viewMemberIndex = Math.max(0, members.findIndex((member) => text(member.firingUnitId) === viewUnitId));
  const rows = role === 'HIGHER' ? summaryRows : memberRows[viewMemberIndex];
  const metadata = {
    version: 2,
    groupId,
    role,
    viewFiringUnitId: role === 'MEMBER' ? viewUnitId : null,
    rows,
  };
  const cellValues = applyRecordRowsToNumericCells(sourceCellValues, rows);
  cellValues[MASS_FIRE_RECORD_ROWS_KEY] = metadata;
  if (role === 'HIGHER') cellValues[121] = initialCounts.map((count) => count.raw).join(' / ');
  else cellValues[121] = initialCounts[viewMemberIndex]?.raw || '';
  return { ...sheet, cellValues: patchFiringSheetMils(cellValues).cellValues };
}

function writeMemberCalculation(cells, start, member = {}) {
  const values = member?.computationSnapshot?.values || {};
  const chartDeflection = firstPresent(values.chartDeflection, values.chtDf);
  const totalDfCorrection = firstPresent(
    values.directionCorrectionToFire,
    values.totalDfCorrection,
    values.directionCorrection,
    values.metTotalDfCorr
  );
  const deflection = firstPresent(values.deflectionToFire, values.deflection);
  const range = firstPresent(
    values.totalAdjustedRange,
    values.expressedAdjustedRange,
    values.adjustedRange,
    values.chartRange,
    values.range
  );
  const site = firstPresent(values.site, values.totalSite);
  const elevation = firstPresent(values.elevation, values.el);
  const qe = firstPresent(values.qe, values.quadrantElevation);
  if (chartDeflection != null) cells[start + 2] = worksheetNumber(chartDeflection);
  if (totalDfCorrection != null) cells[start + 3] = worksheetNumber(totalDfCorrection, 1);
  if (deflection != null) cells[start + 4] = worksheetNumber(deflection);
  if (range != null) cells[start + 5] = worksheetRange(range);
  if (site != null) cells[start + 7] = worksheetNumber(site, 1);
  if (elevation != null) cells[start + 8] = worksheetNumber(elevation, 1);
  if (qe != null) cells[start + 9] = worksheetNumber(qe);
}

function writeMemberPrimaryCalculation(cells, member = {}, commonFireOrder = {}) {
  const snapshot = member?.computationSnapshot || {};
  const values = snapshot.values || {};
  const controls = snapshot.controls || {};
  const specialRows = specialCorrectionRows(member);
  const primaryGunNumber = Number(snapshot?.specialCorrectionFireData?.primaryGunNumber);
  const specialPrimary = specialRows.find((row) => row.gun === primaryGunNumber) || specialRows[0] || null;
  if (specialPrimary) {
    if (specialPrimary.site != null) cells[73] = worksheetNumber(specialPrimary.site, 1);
    if (specialPrimary.elevation != null) cells[83] = worksheetNumber(specialPrimary.elevation, 1);
    if (specialPrimary.range != null) cells[87] = worksheetRange(specialPrimary.range);
    if (specialPrimary.chartDeflection != null) cells[89] = worksheetNumber(specialPrimary.chartDeflection);
    if (specialPrimary.qe != null) cells[91] = worksheetNumber(specialPrimary.qe);
    if (specialPrimary.deflection != null) cells[106] = worksheetNumber(specialPrimary.deflection);
  }
  const chartDeflection = firstPresent(values.chartDeflection, values.chtDf);
  const deflection = firstPresent(values.deflectionToFire, values.deflection);
  const range = firstPresent(
    values?.worksheet?.worksheetRangeDisplay,
    values.totalAdjustedRange,
    values.expressedAdjustedRange,
    values.adjustedRange,
    values.chartRange
  );
  if (!specialPrimary && values.site != null) cells[73] = worksheetNumber(values.site, 1);
  if (!specialPrimary && values.elevation != null) cells[83] = worksheetNumber(values.elevation, 1);
  if (!specialPrimary && range != null) cells[87] = worksheetNumber(range);
  if (!specialPrimary && chartDeflection != null) cells[89] = worksheetNumber(chartDeflection);
  if (!specialPrimary && values.qe != null) cells[91] = worksheetNumber(values.qe);
  cells[96] = formatProjectile(firstPresent(commonFireOrder.projectileEffect, commonFireOrder.projectileAdj, controls.shell));
  cells[100] = getMemberCharge(member);
  cells[102] = formatFuze(firstPresent(commonFireOrder.fuzeEffect, commonFireOrder.fuzeAdj, controls.fuze));
  if (values.adjustedFuzeSetting != null) cells[104] = worksheetNumber(values.adjustedFuzeSetting, 1);
  if (!specialPrimary && deflection != null) cells[106] = worksheetNumber(deflection);
}

function formatGridCoordinate(value) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? String(Math.round(numeric)).padStart(4, '0') : '';
}

function buildMassFireWorksheetCellValues({
  mission,
  targetNumber,
  unitToFireName,
  commonFireOrder,
  members,
  viewRole,
  viewFiringUnitId = '',
}) {
  const orderedMembers = (Array.isArray(members) ? members : []).slice(0, 2);
  const cells = {};
  const cff = mission?.cff || {};
  const ammoType = massFireAmmoType(commonFireOrder);
  const memberCounts = orderedMembers.map((member) => memberAmmoCount(mission, commonFireOrder, member));
  const targetGrid = [formatGridCoordinate(cff.targetEasting), formatGridCoordinate(cff.targetNorthing)]
    .filter(Boolean).join(' ');
  const roundsPerGun = positiveInteger(
    isAdjustFire(mission) ? commonFireOrder?.adjustRounds : commonFireOrder?.methodOfFireEffect,
    1
  );

  if (cff?.observer?.callSign) cells[4] = cff.observer.callSign;
  if (cff.warningOrder) cells[6] = cff.warningOrder;
  if (targetNumber) cells[8] = targetNumber;
  if (cff.targetAltitude != null) cells[12] = worksheetNumber(cff.targetAltitude);
  if (targetGrid) cells[18] = targetGrid;
  cells[77] = [
    unitToFireName,
    formatCircledNumber(roundsPerGun),
    formatProjectile(firstPresent(commonFireOrder.projectileEffect, commonFireOrder.projectileAdj)),
    text(commonFireOrder.lotChgEffect),
    formatFuze(firstPresent(commonFireOrder.fuzeEffect, commonFireOrder.fuzeAdj)),
  ].filter(Boolean).join(' ');
  cells[121] = viewRole === 'HIGHER'
    ? memberCounts.map(formatCircledNumber).join(' / ')
    : formatCircledNumber(memberCounts[orderedMembers.findIndex((member) => String(member.firingUnitId) === String(viewFiringUnitId))] || 0);

  if (viewRole === 'MEMBER') {
    const ownMember = orderedMembers.find((member) => String(member.firingUnitId) === String(viewFiringUnitId));
    if (ownMember) writeMemberPrimaryCalculation(cells, ownMember, commonFireOrder);
  }

  const memberInitialRows = orderedMembers.map((member, index) => {
    const specialRows = specialCorrectionInitialRows(member, memberCounts[index], ammoType, index);
    return specialRows.length
      ? specialRows
      : [memberInitialRecordRow(member, memberCounts[index], ammoType, index)];
  });
  const viewMemberIndex = Math.max(0, orderedMembers.findIndex((member) => String(member.firingUnitId) === String(viewFiringUnitId)));
  const visibleInitialRows = viewRole === 'HIGHER'
    ? memberInitialRows.flatMap((rows, index) => (
      index < memberInitialRows.length - 1 && rows.some((row) => row.specialCorrection)
        ? [...rows, separatorRecordRow('special-unit', index)]
        : rows
    ))
    : memberInitialRows[viewMemberIndex];
  Object.assign(cells, applyRecordRowsToNumericCells({}, visibleInitialRows));
  cells[MASS_FIRE_RECORD_ROWS_KEY] = {
    version: 2,
    groupId: text(commonFireOrder?.massFire?.groupId),
    role: viewRole,
    viewFiringUnitId: viewRole === 'MEMBER' ? text(viewFiringUnitId) : null,
    rows: visibleInitialRows,
  };

  cells[353] = viewRole === 'HIGHER'
    ? unitToFireName
    : [
      memberLabel(orderedMembers.find((member) => String(member.firingUnitId) === String(viewFiringUnitId))),
      orderedMembers.find((member) => String(member.firingUnitId) === String(viewFiringUnitId))?.firingPointName,
    ].filter(Boolean).join(' - ');
  if (targetNumber) cells[361] = targetNumber;
  return patchFiringSheetMils(cells).cellValues;
}

function massFireGroupId(fireOrder = {}) {
  return text(fireOrder?.massFire?.groupId);
}

module.exports = {
  MASS_FIRE_RECORD_ROWS_KEY,
  buildMassFireRoundComputationSignature,
  buildMassFireWorksheetCellValues,
  analyzeMassFireRepeatPairs,
  findMassFireCompanionRound,
  formatCircledNumber,
  isAdjustFire,
  isMassFireRepeatRound,
  massFireAdjustingContext,
  massFireActionId,
  massFireGroupId,
  massFireHasEnteredEffect,
  massFireMembers,
  massFireParticipatingMembers,
  massFireRoundRequiresPair,
  memberAmmoCount,
  projectMassFireRecordRows,
  resolveMassFireGroup,
  selectMassFireCancellationArtifacts,
  withMassFireActionMetadata,
};
