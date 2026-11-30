import { pol, rec } from './military.js';

function textId(value) {
  return value == null ? '' : String(value).trim();
}

function finite(value) {
  return Number.isFinite(Number(value));
}

export function dualSpecialGunRoster(unit = {}) {
  const saved = Array.isArray(unit?.gunMvvs) ? unit.gunMvvs : [];
  const count = Math.max(0, Number(unit?.gunCount) || saved.length || 0);
  const savedNumbers = saved
    .map((row, index) => Number(row?.gun) || index + 1)
    .filter((gun) => Number.isInteger(gun) && gun > 0);
  const uniqueSaved = [...new Set(savedNumbers)];
  const numbers = uniqueSaved.length === count
    ? uniqueSaved
    : Array.from({ length: count }, (_, index) => index + 1);
  return numbers.sort((left, right) => left - right);
}

export function dualSpecialContextKey(member = {}) {
  const unitId = textId(member?.unit?.id || member?.firingUnitId);
  const pointId = textId(member?.firingPoint?.id || member?.firingPointId);
  return unitId && pointId ? `${unitId}:${pointId}` : '';
}

export function resolveDualSpecialFormationOrder(members = [], mission = null) {
  const rows = (Array.isArray(members) ? members : [])
    .filter((member) => member?.unit && member?.firingPoint)
    .map((member, index) => ({ ...member, workspaceIndex: index }));
  if (rows.length !== 2) return rows;
  const targetEasting = mission?.cff?.targetEasting;
  const targetNorthing = mission?.cff?.targetNorthing;
  const pointReady = rows.every((member) => (
    finite(member.firingPoint?.easting) && finite(member.firingPoint?.northing)
  ));
  if (!pointReady || !finite(targetEasting) || !finite(targetNorthing)) {
    return rows.map((member, index) => ({
      ...member,
      plotSide: index === 0 ? 'LEFT' : 'RIGHT',
      crossTrackMeters: 0,
    }));
  }
  const midpoint = {
    easting: (Number(rows[0].firingPoint.easting) + Number(rows[1].firingPoint.easting)) / 2,
    northing: (Number(rows[0].firingPoint.northing) + Number(rows[1].firingPoint.northing)) / 2,
  };
  const groupPolar = pol(midpoint.easting, midpoint.northing, targetEasting, targetNorthing);
  const groupDirection = groupPolar?.directionMils;
  if (!finite(groupDirection) || !groupPolar?.distanceMeters) {
    return rows.map((member, index) => ({
      ...member,
      plotSide: index === 0 ? 'LEFT' : 'RIGHT',
      crossTrackMeters: 0,
    }));
  }
  const radians = Number(groupDirection) * (2 * Math.PI / 6400);
  const ranked = rows.map((member) => {
    const dE = (Number(member.firingPoint.easting) - midpoint.easting) * 10;
    const dN = (Number(member.firingPoint.northing) - midpoint.northing) * 10;
    return {
      ...member,
      groupDirection,
      crossTrackMeters: dE * Math.cos(radians) - dN * Math.sin(radians),
    };
  }).sort((left, right) => (
    left.crossTrackMeters - right.crossTrackMeters
    || left.workspaceIndex - right.workspaceIndex
  ));
  return ranked.map((member, index) => ({
    ...member,
    plotSide: index === 0 ? 'LEFT' : 'RIGHT',
  }));
}

export function buildDualLinearAimpoints({
  orderedMembers = [],
  mission = null,
  targetAttitude,
  targetLength = 400,
  lethalRadius = 30,
} = {}) {
  const target = {
    easting: mission?.cff?.targetEasting,
    northing: mission?.cff?.targetNorthing,
  };
  const fallbackDirection = orderedMembers[0]?.groupDirection
    ?? pol(
      orderedMembers[0]?.firingPoint?.easting,
      orderedMembers[0]?.firingPoint?.northing,
      target.easting,
      target.northing,
    )?.directionMils;
  const attitude = finite(targetAttitude) ? Number(targetAttitude) : fallbackDirection;
  if (!finite(target.easting) || !finite(target.northing) || !finite(attitude)) return {};
  const roster = orderedMembers.flatMap((member) => (
    dualSpecialGunRoster(member.unit).map((gun) => ({ member, gun }))
  ));
  if (!roster.length) return {};
  const length = Math.max(0, Number(targetLength) || 0);
  const radius = Math.max(0, Number(lethalRadius) || 0);
  const maxSpacing = roster.length > 1 && length > 0 ? length / (roster.length - 1) : 0;
  const spacing = roster.length > 1
    ? (maxSpacing > 0 ? Math.min(radius || maxSpacing, maxSpacing) : radius)
    : 0;
  return roster.reduce((result, item, index) => {
    const offset = (index - (roster.length - 1) / 2) * spacing;
    const position = rec(target.easting, target.northing, attitude, offset);
    const contextKey = dualSpecialContextKey(item.member);
    if (!contextKey || !position) return result;
    if (!result[contextKey]) result[contextKey] = {};
    result[contextKey][item.gun] = {
      gun: item.gun,
      offset,
      position,
      radius: radius / 2,
    };
    return result;
  }, {});
}

export function getDualSpecialReadiness({ members = [], contexts = {}, enabled = false } = {}) {
  const left = members.find((member) => String(member?.side || '').toUpperCase() === 'LEFT') || members[0];
  const right = members.find((member) => String(member?.side || '').toUpperCase() === 'RIGHT') || members[1];
  const leftMissionId = textId(left?.mission?.id || contexts?.left?.missionId);
  const rightMissionId = textId(right?.mission?.id || contexts?.right?.missionId);
  let reason = '';
  if (!left?.unit || !left?.firingPoint || !right?.unit || !right?.firingPoint) {
    reason = 'เลือก Unit และ FP ให้ครบทั้งสอง Panel';
  } else if (!leftMissionId || !rightMissionId) {
    reason = 'เลือก CFF ให้ครบทั้งสอง Panel';
  } else if (leftMissionId !== rightMissionId) {
    reason = 'CFF MISMATCH · ทั้งสอง Panel ต้องเลือก CFF เดียวกัน';
  } else if (String(left?.workspaceMode || '').toLowerCase() === 'mirror'
    || String(right?.workspaceMode || '').toLowerCase() === 'mirror') {
    reason = 'Special Correction ใช้ได้ใน CONTROL เท่านั้น';
  } else if (textId(left.unit.id) === textId(right.unit.id)) {
    reason = 'เลือก Firing Unit ต่างกัน 2 หน่วย';
  } else if (textId(left.firingPoint.id) === textId(right.firingPoint.id)) {
    reason = 'เลือก Firing Point ต่างกัน 2 แห่ง';
  } else if (!dualSpecialGunRoster(left.unit).length || !dualSpecialGunRoster(right.unit).length) {
    reason = 'กำหนดจำนวนปืนของทั้งสองหน่วยก่อน';
  } else if (!textId(left?.computationSnapshot?.controls?.charge || left?.primaryCharge)
    || !textId(right?.computationSnapshot?.controls?.charge || right?.primaryCharge)) {
    reason = 'เลือก CHG ให้ครบทั้งสอง Panel';
  } else if (left?.pairFireOrder || right?.pairFireOrder) {
    reason = 'มี Fire Order แล้ว ไม่สามารถเปลี่ยน Special Correction';
  }
  return {
    ready: !reason,
    reason,
    enabled: Boolean(enabled && !reason),
    missionId: !reason ? leftMissionId : '',
    mismatch: Boolean(leftMissionId && rightMissionId && leftMissionId !== rightMissionId),
    waitingMissionId: leftMissionId && !rightMissionId
      ? leftMissionId
      : rightMissionId && !leftMissionId
        ? rightMissionId
        : '',
  };
}

