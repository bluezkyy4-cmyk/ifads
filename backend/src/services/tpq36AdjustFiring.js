const MILS_PER_CIRCLE = 6400;
const GRID_COORDINATE_METERS = 10;

const TPQ36_ADJUST_SOURCE = 'AN_TPQ_36';

function isObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value);
}

function firstPresent(...values) {
  return values.find((value) => value !== '' && value != null);
}

function isFiniteValue(value) {
  return value !== '' && value != null && Number.isFinite(Number(value));
}

function toNumber(value) {
  return isFiniteValue(value) ? Number(value) : null;
}

function expandScenarioGridCoord(value) {
  if (value == null || value === '') return null;
  const cleaned = String(value).replace(/\s/g, '');
  if (!/^\d+$/.test(cleaned)) return toNumber(value);
  if (cleaned.length === 1) return Number(cleaned) * 1000;
  if (cleaned.length === 2) return Number(cleaned) * 100;
  if (cleaned.length === 3) return Number(cleaned) * 10;
  return Number(cleaned);
}

function formatScenarioGridCoord(value) {
  const expanded = expandScenarioGridCoord(value);
  return expanded == null ? '' : String(Math.round(expanded)).padStart(4, '0');
}

function normalizeMils(value) {
  if (!isFiniteValue(value)) return null;
  return ((Math.round(Number(value)) % MILS_PER_CIRCLE) + MILS_PER_CIRCLE) % MILS_PER_CIRCLE;
}

function roundHalfToEven(value, step = 1) {
  if (!isFiniteValue(value)) return null;
  const scaled = Number(value) / step;
  const floor = Math.floor(scaled);
  const diff = scaled - floor;
  const epsilon = 1e-10;
  let rounded;
  if (Math.abs(diff - 0.5) < epsilon) {
    rounded = floor % 2 === 0 ? floor : floor + 1;
  } else {
    rounded = Math.round(scaled);
  }
  const result = rounded * step;
  const stepString = String(step);
  const decimals = stepString.includes('.') ? stepString.split('.')[1].length : 0;
  return Number(result.toFixed(decimals));
}

function computeAzimuthMils(fromEasting, fromNorthing, toEasting, toNorthing) {
  const deltaE = Number(toEasting) - Number(fromEasting);
  const deltaN = Number(toNorthing) - Number(fromNorthing);
  if (!Number.isFinite(deltaE) || !Number.isFinite(deltaN)) return null;
  if (deltaE === 0 && deltaN === 0) return null;
  return normalizeMils(Math.atan2(deltaE, deltaN) * (MILS_PER_CIRCLE / (2 * Math.PI)));
}

function computeDistanceMeters(fromEasting, fromNorthing, toEasting, toNorthing) {
  const deltaE = Number(toEasting) - Number(fromEasting);
  const deltaN = Number(toNorthing) - Number(fromNorthing);
  if (!Number.isFinite(deltaE) || !Number.isFinite(deltaN)) return null;
  return roundHalfToEven(Math.sqrt((deltaE ** 2) + (deltaN ** 2)) * GRID_COORDINATE_METERS, 1);
}

function normalizeFireType(value) {
  const text = String(value || '').trim();
  return text || 'ปรับการยิง';
}

function isLifecycleFireType(fireType) {
  return fireType === 'ยิงซ้ำ' || fireType === 'จบภารกิจ';
}

function resolveTarget(mission) {
  const cff = isObject(mission?.cff) ? mission.cff : {};
  const easting = expandScenarioGridCoord(firstPresent(cff.targetEasting, cff.easting));
  const northing = expandScenarioGridCoord(firstPresent(cff.targetNorthing, cff.northing));
  if (easting == null || northing == null) return null;
  return {
    easting,
    northing,
    altitude: toNumber(firstPresent(cff.targetAltitude, cff.altitude, mission?.targetAltitude)),
    label: firstPresent(mission?.targetNumber, cff.targetNumber, mission?.callSign, mission?.id),
  };
}

function resolveSetupFiringPointId(setup) {
  return firstPresent(
    setup?.controls?.firingPointId,
    setup?.computationSnapshot?.controls?.firingPointId,
    setup?.computedData?.config?.firingPointId,
    setup?.firingPointId
  );
}

function resolveFiringPoint(mission) {
  const scenario = mission?.scenario || {};
  const points = Array.isArray(scenario.firingPoints) ? scenario.firingPoints : [];
  const setups = Array.isArray(mission?.firingPointSetups) ? mission.firingPointSetups : [];
  const candidateIds = [
    mission?.fireOrder?.computationSnapshot?.controls?.firingPointId,
    mission?.fireOrder?.computationSetup?.firingPointId,
    ...setups.map(resolveSetupFiringPointId),
    mission?.computedData?.config?.firingPointId,
    mission?.cff?.firingPointId,
  ].filter((value) => value != null && value !== '');

  for (const id of candidateIds) {
    const point = points.find((item) => String(item.id) === String(id));
    if (point?.easting != null && point?.northing != null) return point;
  }

  const unitId = mission?.cff?.firingUnit?.id || mission?.cff?.firingUnitId;
  if (unitId) {
    const point = points.find((item) => String(item.firingUnitId) === String(unitId) && item.easting != null && item.northing != null);
    if (point) return point;
  }

  return points.find((item) => item.easting != null && item.northing != null) || null;
}

function normalizeDraftRow(row = {}, index = 0) {
  const corrections = isObject(row.corrections) ? row.corrections : {};
  const ammo = isObject(row.ammo) ? row.ammo : {};
  return {
    id: row.id || `draft-${index + 1}`,
    source: 'draft',
    roundId: row.roundId || null,
    roundLabel: firstPresent(row.roundLabel, row.roundsToFire, corrections.roundLabel, ammo.roundLabel, index + 2),
    fireType: normalizeFireType(firstPresent(row.fireType, corrections.fireType)),
    burstEasting: firstPresent(row.burstEasting, row.easting, row.burstGrid?.easting, corrections.burstGrid?.easting),
    burstNorthing: firstPresent(row.burstNorthing, row.northing, row.burstGrid?.northing, corrections.burstGrid?.northing),
    burstAltitude: firstPresent(row.burstAltitude, row.altitude, corrections.burstAltitude),
    ammo: {
      count: firstPresent(row.shotsCount, ammo.count, 1),
      shell: firstPresent(row.ammoType, ammo.shell, 'รบ.'),
      fuze: firstPresent(row.fuzeType, ammo.fuze, 'Q'),
    },
  };
}

function normalizeSavedRound(round = {}) {
  const corrections = isObject(round.corrections) ? round.corrections : {};
  const ammo = isObject(round.ammo) ? round.ammo : {};
  return {
    id: `round-${round.id}`,
    source: 'saved',
    roundId: round.id,
    roundSeq: round.roundSeq,
    roundLabel: firstPresent(corrections.roundLabel, ammo.roundLabel),
    fireType: normalizeFireType(corrections.fireType),
    burstEasting: firstPresent(corrections.burstGrid?.easting, corrections.burstEasting),
    burstNorthing: firstPresent(corrections.burstGrid?.northing, corrections.burstNorthing),
    burstAltitude: firstPresent(corrections.burstAltitude, corrections.burstGrid?.altitude),
    savedCorrection: {
      correctionDeflection: corrections.correctionDeflection,
      correctionRangeSide: corrections.correctionRangeSide,
      correctionRange: corrections.correctionRange,
    },
    ammo: {
      count: firstPresent(ammo.count, 1),
      shell: firstPresent(ammo.shell, 'รบ.'),
      fuze: firstPresent(ammo.fuze, 'Q'),
      roundLabel: firstPresent(ammo.roundLabel, corrections.roundLabel),
    },
    rawRound: round,
  };
}

function formatDirectionCorrection(rightMeters) {
  const magnitude = Math.abs(roundHalfToEven(rightMeters, 1) || 0);
  if (magnitude === 0) return { side: 'ตรง', value: 0, display: 'ตรง' };
  const side = rightMeters > 0 ? 'ซ้าย' : 'ขวา';
  return { side, value: magnitude, display: `${side} ${magnitude}` };
}

function formatRangeCorrection(alongMeters) {
  const magnitude = Math.abs(roundHalfToEven(alongMeters, 1) || 0);
  if (magnitude === 0) return { side: 'ตรง', value: 0, display: 'ตรง' };
  const side = alongMeters > 0 ? 'ลด' : 'เพิ่ม';
  return { side, value: magnitude, display: `${side} ${magnitude}` };
}

function computeTpqCorrection(row, target, firingPoint, gtlDirectionMils) {
  const warnings = [];
  const fireType = normalizeFireType(row.fireType);
  const isLifecycle = isLifecycleFireType(fireType);
  const burstEasting = expandScenarioGridCoord(row.burstEasting);
  const burstNorthing = expandScenarioGridCoord(row.burstNorthing);
  const burstAltitude = toNumber(row.burstAltitude);

  if (isLifecycle) {
    return {
      fireType,
      isLifecycle: true,
      burstGrid: null,
      burstAltitude: null,
      correction: null,
      plot: null,
      warnings,
      savePayload: {
        corrections: {
          adjustSource: TPQ36_ADJUST_SOURCE,
          fireType,
          roundLabel: row.roundLabel || null,
        },
        computed: null,
        ammo: {
          count: fireType === 'จบภารกิจ' ? 0 : Number(row.ammo?.count ?? 0) || 0,
          shell: row.ammo?.shell || null,
          fuze: row.ammo?.fuze || null,
          roundLabel: row.roundLabel || null,
        },
      },
    };
  }

  if (burstEasting == null || burstNorthing == null) {
    warnings.push('กรอกพิกัดตำบลระเบิด E/N');
    return {
      fireType,
      isLifecycle: false,
      burstGrid: null,
      burstAltitude,
      correction: null,
      plot: null,
      warnings,
      savePayload: null,
    };
  }

  if (!target || !firingPoint || gtlDirectionMils == null) {
    warnings.push('ไม่พบ target grid / firing point / GTL geometry สำหรับคำนวณ AN/TPQ-36');
    return {
      fireType,
      isLifecycle: false,
      burstGrid: { easting: burstEasting, northing: burstNorthing },
      burstAltitude,
      correction: null,
      plot: null,
      warnings,
      savePayload: null,
    };
  }

  const deltaEGrid = Number(burstEasting) - Number(target.easting);
  const deltaNGrid = Number(burstNorthing) - Number(target.northing);
  const deltaEMeters = deltaEGrid * GRID_COORDINATE_METERS;
  const deltaNMeters = deltaNGrid * GRID_COORDINATE_METERS;
  const radians = Number(gtlDirectionMils) * ((2 * Math.PI) / MILS_PER_CIRCLE);
  const alongMeters = (deltaEMeters * Math.sin(radians)) + (deltaNMeters * Math.cos(radians));
  const rightMeters = (deltaEMeters * Math.cos(radians)) - (deltaNMeters * Math.sin(radians));
  const direction = formatDirectionCorrection(rightMeters);
  const range = formatRangeCorrection(alongMeters);
  const targetToBurstDirection = computeAzimuthMils(target.easting, target.northing, burstEasting, burstNorthing);
  const targetToBurstRange = computeDistanceMeters(target.easting, target.northing, burstEasting, burstNorthing);

  const corrections = {
    adjustSource: TPQ36_ADJUST_SOURCE,
    fireType,
    correctionDeflection: direction.display,
    correctionRangeSide: range.side === 'ตรง' ? null : range.side,
    correctionRange: range.side === 'ตรง' ? 0 : range.value,
    roundLabel: row.roundLabel || null,
    burstGrid: {
      easting: burstEasting,
      northing: burstNorthing,
      display: `${formatScenarioGridCoord(burstEasting)} ${formatScenarioGridCoord(burstNorthing)}`,
    },
    burstAltitude,
    gtlDirection: gtlDirectionMils,
    targetToBurstDirection,
    targetToBurstRange,
    tpq36: {
      alongMeters: roundHalfToEven(alongMeters, 1),
      rightMeters: roundHalfToEven(rightMeters, 1),
      target: {
        easting: target.easting,
        northing: target.northing,
        altitude: target.altitude,
      },
      firingPoint: {
        id: firingPoint.id,
        name: firingPoint.name,
        easting: firingPoint.easting,
        northing: firingPoint.northing,
      },
    },
  };

  return {
    fireType,
    isLifecycle: false,
    burstGrid: corrections.burstGrid,
    burstAltitude,
    correction: {
      direction,
      range,
      alongMeters: corrections.tpq36.alongMeters,
      rightMeters: corrections.tpq36.rightMeters,
      targetToBurstDirection,
      targetToBurstRange,
    },
    plot: {
      easting: burstEasting,
      northing: burstNorthing,
      altitude: burstAltitude,
      targetEasting: target.easting,
      targetNorthing: target.northing,
    },
    warnings,
    savePayload: {
      corrections,
      computed: {
        adjustSource: TPQ36_ADJUST_SOURCE,
        geometry: corrections.tpq36,
      },
      ammo: {
        count: Number(row.ammo?.count ?? 1) || 1,
        shell: row.ammo?.shell || 'รบ.',
        fuze: row.ammo?.fuze || 'Q',
        roundLabel: row.roundLabel || null,
      },
    },
  };
}

function buildTpq36AdjustFiringProjection({ mission, draftRows = [] } = {}) {
  const warnings = [];
  if (!mission) {
    return { warnings: ['Mission not found'], rows: [], points: [] };
  }

  const target = resolveTarget(mission);
  const firingPoint = resolveFiringPoint(mission);
  const gtlDirectionMils = target && firingPoint
    ? computeAzimuthMils(firingPoint.easting, firingPoint.northing, target.easting, target.northing)
    : null;
  const gtlRangeMeters = target && firingPoint
    ? computeDistanceMeters(firingPoint.easting, firingPoint.northing, target.easting, target.northing)
    : null;

  if (!target) warnings.push('ไม่พบ target grid สำหรับ AN/TPQ-36');
  if (!firingPoint) warnings.push('ไม่พบ Active FP / firing point สำหรับ AN/TPQ-36');
  if (target && firingPoint && gtlDirectionMils == null) warnings.push('คำนวณ GTL ไม่ได้');

  const savedRows = (Array.isArray(mission.rounds) ? mission.rounds : [])
    .filter((round) => round?.corrections?.adjustSource === TPQ36_ADJUST_SOURCE)
    .map(normalizeSavedRound);
  const previewRows = Array.isArray(draftRows) ? draftRows.map(normalizeDraftRow) : [];
  const rows = [...savedRows, ...previewRows].map((row, index) => {
    const computed = computeTpqCorrection(row, target, firingPoint, gtlDirectionMils);
    return {
      id: row.id || `tpq36-row-${index + 1}`,
      source: row.source,
      roundId: row.roundId || null,
      roundSeq: row.roundSeq || null,
      label: row.roundLabel || String(index + 2),
      fireType: computed.fireType,
      ammo: row.ammo,
      burstGrid: computed.burstGrid,
      burstAltitude: computed.burstAltitude,
      correction: computed.correction,
      plot: computed.plot,
      isLifecycle: computed.isLifecycle,
      warnings: computed.warnings,
      savePayload: row.source === 'draft' ? computed.savePayload : null,
      savedCorrection: row.savedCorrection || null,
    };
  });

  const points = rows
    .filter((row) => !row.isLifecycle && row.plot?.easting != null && row.plot?.northing != null)
    .map((row, index) => ({
      id: row.roundId ? `tpq36-round-${row.roundId}` : `tpq36-draft-${row.id}`,
      label: row.label ? `TPQ ${row.label}` : `TPQ ${index + 1}`,
      easting: row.plot.easting,
      northing: row.plot.northing,
      altitude: row.plot.altitude,
      source: row.source,
      roundId: row.roundId || null,
      correction: row.correction,
      target: target ? { easting: target.easting, northing: target.northing } : null,
    }));

  return {
    missionId: mission.id,
    targetNumber: firstPresent(mission.targetNumber, mission.cff?.targetNumber, mission.id),
    warningOrder: mission.cff?.warningOrder || null,
    source: {
      savedRoundCount: savedRows.length,
      draftRowCount: previewRows.length,
      generatedAt: new Date().toISOString(),
    },
    target: target ? {
      ...target,
      display: `${formatScenarioGridCoord(target.easting)} ${formatScenarioGridCoord(target.northing)}`,
    } : null,
    firingPoint: firingPoint ? {
      id: firingPoint.id,
      name: firingPoint.name,
      firingUnitId: firingPoint.firingUnitId,
      easting: expandScenarioGridCoord(firingPoint.easting),
      northing: expandScenarioGridCoord(firingPoint.northing),
      altitude: firingPoint.altitude ?? null,
    } : null,
    geometry: {
      gtlDirectionMils,
      gtlRangeMeters,
    },
    rows,
    points,
    warnings,
  };
}

module.exports = {
  TPQ36_ADJUST_SOURCE,
  buildTpq36AdjustFiringProjection,
};
