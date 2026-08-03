'use strict';

const MILS_PER_CIRCLE = 6400;
const GRID_COORDINATE_METERS = 10;
const DEFAULT_BASE_DEFLECTION = 3200;
const NO_DEFLECTION_CORRECTION = 'ไม่แก้';
const NON_PLOT_FIRE_TYPES = new Set(['ยิงซ้ำ', 'จบภารกิจ']);
const GTL_DIRECTION_FACTOR_FORMULA = '(fixed_100_over_CHT_RG * Cell 002) / 100';

function isObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value);
}

function hasOwn(value, key) {
  return isObject(value) && Object.prototype.hasOwnProperty.call(value, key);
}

function firstPresent(...values) {
  return values.find((value) => value !== undefined && value !== null && value !== '');
}

function isFiniteValue(value) {
  return value !== undefined && value !== null && value !== '' && Number.isFinite(Number(value));
}

function firstFinite(...values) {
  return values.find(isFiniteValue);
}

function toNumber(value) {
  if (value === '-' || value == null || value === '') return null;
  const numericValue = Number(value);
  return Number.isFinite(numericValue) ? numericValue : null;
}

function roundHalfToEven(value, step = 1) {
  const numericValue = Number(value);
  const numericStep = Number(step);
  if (!Number.isFinite(numericValue) || !Number.isFinite(numericStep) || numericStep === 0) return null;

  const scaled = numericValue / numericStep;
  const floor = Math.floor(scaled);
  const diff = scaled - floor;
  const epsilon = 1e-10;

  let rounded;
  if (diff > 0.5 + epsilon) {
    rounded = floor + 1;
  } else if (diff < 0.5 - epsilon) {
    rounded = floor;
  } else {
    rounded = Math.abs(floor % 2) === 0 ? floor : floor + 1;
  }

  return Number((rounded * numericStep).toFixed(10));
}

function normalizeMils(value) {
  if (!isFiniteValue(value)) return null;
  const numericValue = Number(value);
  return ((Math.round(numericValue) % MILS_PER_CIRCLE) + MILS_PER_CIRCLE) % MILS_PER_CIRCLE;
}

function computeAzimuthMils(fromEasting, fromNorthing, toEasting, toNorthing) {
  if (![fromEasting, fromNorthing, toEasting, toNorthing].every(isFiniteValue)) {
    return null;
  }
  const deltaE = Number(toEasting) - Number(fromEasting);
  const deltaN = Number(toNorthing) - Number(fromNorthing);
  return normalizeMils(Math.atan2(deltaE, deltaN) * (MILS_PER_CIRCLE / (2 * Math.PI)));
}

function computeDistanceMeters(fromEasting, fromNorthing, toEasting, toNorthing) {
  if (![fromEasting, fromNorthing, toEasting, toNorthing].every(isFiniteValue)) {
    return null;
  }
  const deltaE = Number(toEasting) - Number(fromEasting);
  const deltaN = Number(toNorthing) - Number(fromNorthing);
  return Math.sqrt((deltaE * deltaE) + (deltaN * deltaN)) * GRID_COORDINATE_METERS;
}

function formatNumber(value, digits = 0) {
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) return null;
  if (digits <= 0) return Math.round(numericValue);
  return Number(numericValue.toFixed(digits));
}

function milsToRadians(mils) {
  return (Number(mils) / MILS_PER_CIRCLE) * 2 * Math.PI;
}

function frameOffsetToWorld({ rightMeters, alongMeters }, frameMils) {
  if (![rightMeters, alongMeters, frameMils].every(isFiniteValue)) return null;
  const radians = milsToRadians(frameMils);
  const sin = Math.sin(radians);
  const cos = Math.cos(radians);
  const right = Number(rightMeters);
  const along = Number(alongMeters);
  return {
    eastMeters: (along * sin) + (right * cos),
    northMeters: (along * cos) - (right * sin),
  };
}

function worldOffsetToFrame({ eastMeters, northMeters }, frameMils) {
  if (![eastMeters, northMeters, frameMils].every(isFiniteValue)) return null;
  const radians = milsToRadians(frameMils);
  const sin = Math.sin(radians);
  const cos = Math.cos(radians);
  const east = Number(eastMeters);
  const north = Number(northMeters);
  return {
    rightMeters: roundHalfToEven((east * cos) - (north * sin), 1),
    alongMeters: roundHalfToEven((east * sin) + (north * cos), 1),
  };
}

function reprojectOffset({ rightMeters, alongMeters }, sourceFrameMils, targetFrameMils) {
  const worldOffset = frameOffsetToWorld({ rightMeters, alongMeters }, sourceFrameMils);
  if (!worldOffset) return null;
  return worldOffsetToFrame(worldOffset, targetFrameMils);
}

function buildCenterCheck({ rightMeters, alongMeters }) {
  const right = toNumber(rightMeters);
  const along = toNumber(alongMeters);
  if (!Number.isFinite(right) || !Number.isFinite(along)) return null;
  return {
    rightMeters: roundHalfToEven(right, 1),
    alongMeters: roundHalfToEven(along, 1),
    distanceMeters: roundHalfToEven(Math.hypot(right, along), 1),
  };
}

function expressRangeMeters(value) {
  if (!isFiniteValue(value)) return null;
  const numericValue = Number(value);
  return roundHalfToEven(numericValue, 10);
}

function formatMils4(value) {
  const mils = normalizeMils(value);
  return mils == null ? '—' : String(mils).padStart(4, '0');
}

function tableDataRows(table) {
  if (Array.isArray(table?.data)) return table.data;
  if (Array.isArray(table)) return table;
  return [];
}

function filterRowsByCurve(rows, curve) {
  const curveKey = curve == null || curve === '' ? null : String(curve);
  const usableRows = (rows || []).filter((row) => isFiniteValue(row?.range));
  if (!curveKey) return usableRows;
  const matchingRows = usableRows.filter((row) => String(row.curve ?? 0) === curveKey);
  return matchingRows.length > 0 ? matchingRows : usableRows;
}

function interpolateRows(rows, chartRange) {
  if (!isFiniteValue(chartRange)) return { row: null, warning: 'M17 Adjust: chart range is unavailable for table lookup.' };
  const sorted = (rows || [])
    .filter((row) => isFiniteValue(row?.range))
    .sort((a, b) => Number(a.range) - Number(b.range));
  if (sorted.length === 0) return { row: null, warning: 'M17 Adjust: firing table has no usable range rows.' };

  const target = Number(chartRange);
  const minRange = Number(sorted[0].range);
  const maxRange = Number(sorted[sorted.length - 1].range);
  if (target < minRange || target > maxRange) {
    return {
      row: null,
      warning: `M17 Adjust: chart range ${expressRangeMeters(target) ?? Math.round(target)} m is outside firing table bounds ${minRange}-${maxRange} m.`,
    };
  }

  let lo = sorted[0];
  let hi = sorted[sorted.length - 1];
  for (let index = 0; index < sorted.length - 1; index += 1) {
    if (Number(sorted[index].range) <= target && Number(sorted[index + 1].range) >= target) {
      lo = sorted[index];
      hi = sorted[index + 1];
      break;
    }
  }

  if (Number(lo.range) === Number(hi.range)) {
    return { row: { ...lo, range: target }, warning: null };
  }

  const ratio = (target - Number(lo.range)) / (Number(hi.range) - Number(lo.range));
  const result = { range: target, curve: lo.curve ?? hi.curve ?? 0 };
  const keys = new Set([...Object.keys(lo), ...Object.keys(hi)]);
  keys.forEach((key) => {
    if (key === 'range') return;
    const loValue = Number(lo[key]);
    const hiValue = Number(hi[key]);
    if (Number.isFinite(loValue) && Number.isFinite(hiValue)) {
      result[key] = loValue + (ratio * (hiValue - loValue));
    } else {
      result[key] = ratio < 0.5 ? lo[key] : hi[key];
    }
  });
  return { row: result, warning: null };
}

function parseDirectionalValue(value) {
  const raw = String(value || '').trim();
  if (!raw || raw === NO_DEFLECTION_CORRECTION) return null;
  const match = raw.match(/^(ซ้าย|ขวา|ซ|ข|L|R|LEFT|RIGHT|เพิ่ม|ลด|หน้า|หลัง)(?:\s+(-?\d+(?:\.\d+)?))?$/i);
  if (!match) return null;
  const numericValue = match[2] == null || match[2] === '' ? 0 : Number(match[2]);
  if (!Number.isFinite(numericValue)) return null;
  const sideMap = {
    ซ: 'ซ้าย',
    ข: 'ขวา',
    L: 'ซ้าย',
    LEFT: 'ซ้าย',
    R: 'ขวา',
    RIGHT: 'ขวา',
  };
  const key = match[1].toUpperCase();
  return {
    side: sideMap[key] || sideMap[match[1]] || match[1],
    value: Math.abs(numericValue),
  };
}

function normalizeDirectionCorrectionText(value) {
  const raw = String(value ?? '').trim();
  if (!raw || raw === NO_DEFLECTION_CORRECTION) return raw;
  const parsed = parseDirectionalValue(raw);
  if (!parsed || (parsed.side !== 'ซ้าย' && parsed.side !== 'ขวา')) return raw;
  return `${parsed.side} ${parsed.value}`;
}

function getOppositeDeflectionSide(side) {
  if (side === 'ซ้าย' || side === 'ซ' || String(side).toUpperCase() === 'L') return 'ขวา';
  if (side === 'ขวา' || side === 'ข' || String(side).toUpperCase() === 'R') return 'ซ้าย';
  return '';
}

function getCorrectionRangeWord(side) {
  if (side === 'หน้า') return 'เพิ่ม';
  if (side === 'หลัง') return 'ลด';
  return '';
}

function isNoRangeCorrection(side) {
  return side === 'ระยะ' || side === 'เป้าหมาย';
}

function sideToRightSign(side) {
  if (side === 'ซ้าย' || side === 'ซ' || String(side).toUpperCase() === 'L') return -1;
  if (side === 'ขวา' || side === 'ข' || String(side).toUpperCase() === 'R') return 1;
  return 0;
}

function rangeCorrectionToAlongSign(side) {
  if (side === 'เพิ่ม' || side === 'หน้า') return 1;
  if (side === 'ลด' || side === 'หลัง') return -1;
  return 0;
}

function normalizeCorrectionsFromDraft(draft, existingCorrections = {}, existingAmmo = {}) {
  const fireType = firstPresent(draft.fireType, existingCorrections.fireType, 'ปรับการยิง');
  const correctionRangeSide = firstPresent(draft.correctionRangeSide, existingCorrections.correctionRangeSide);
  const draftHasCorrectionRangeValue = hasOwn(draft, 'correctionRangeValue') || hasOwn(draft, 'correctionRange');
  const rawCorrectionRangeValue = draftHasCorrectionRangeValue
    ? (hasOwn(draft, 'correctionRangeValue') ? draft.correctionRangeValue : draft.correctionRange)
    : existingCorrections.correctionRange;
  const correctionRangeValue = correctionRangeSide
    && (rawCorrectionRangeValue == null || String(rawCorrectionRangeValue).trim() === '')
    ? 0
    : rawCorrectionRangeValue;
  const observedRangeSide = firstPresent(draft.observedRangeSide, existingCorrections.observedRangeSide);
  const rawCorrectionDeflection = hasOwn(draft, 'correctionDeflection')
    ? draft.correctionDeflection
    : existingCorrections.correctionDeflection;
  const correctionDeflection = normalizeDirectionCorrectionText(rawCorrectionDeflection);
  const observedDeflection = firstPresent(draft.observedDeflection, existingCorrections.observedDeflection);

  return {
    fireType,
    burstHeightType: firstPresent(draft.burstHeightType, existingCorrections.burstHeightType),
    burstHeightValue: firstPresent(draft.burstHeightValue, existingCorrections.burstHeightValue),
    burstHeight: firstPresent(draft.burstHeight, existingCorrections.burstHeight),
    observedRangeSide,
    observedRange: firstPresent(draft.observedRange, existingCorrections.observedRange),
    observedDeflectionSide: firstPresent(draft.observedDeflectionSide, existingCorrections.observedDeflectionSide),
    observedDeflection,
    correctionDeflection,
    correctionRangeSide,
    correctionRange: correctionRangeValue === '' ? null : toNumber(correctionRangeValue),
    correctionBurstDirection: firstPresent(draft.correctionBurstDirection, existingCorrections.correctionBurstDirection),
    correctionBurst: firstPresent(draft.correctionBurst, existingCorrections.correctionBurst),
    otFactor: toNumber(firstPresent(draft.otFactor, existingCorrections.otFactor)),
    observerDirection: firstPresent(draft.observerDirection, existingCorrections.observerDirection),
    observerRange: firstPresent(draft.observerRange, existingCorrections.observerRange),
    roundLabel: firstPresent(draft.roundsToFire, draft.roundLabel, existingAmmo.roundLabel, existingCorrections.roundLabel),
  };
}

function normalizeAmmoFromDraft(draft, existingAmmo = {}) {
  return {
    count: toNumber(firstPresent(draft.shotsCount, draft.count, existingAmmo.count)),
    shell: firstPresent(draft.ammoType, draft.shell, existingAmmo.shell),
    fuze: firstPresent(draft.fuzeType, draft.fuze, existingAmmo.fuze),
    roundLabel: firstPresent(draft.roundsToFire, draft.roundLabel, existingAmmo.roundLabel),
  };
}

function normalizeSavedCorrections(corrections = {}) {
  const correctionRangeSide = corrections.correctionRangeSide || '';
  const correctionRange = correctionRangeSide
    && (corrections.correctionRange == null || String(corrections.correctionRange).trim() === '')
    ? 0
    : corrections.correctionRange;
  return {
    ...corrections,
    correctionDeflection: normalizeDirectionCorrectionText(corrections.correctionDeflection),
    correctionRange,
  };
}

function normalizeRound(round, { draft = null, source = 'saved', displayIndex = 0, otFactor = null } = {}) {
  const existingCorrections = isObject(round?.corrections) ? round.corrections : {};
  const existingAmmo = isObject(round?.ammo) ? round.ammo : {};
  const corrections = draft
    ? normalizeCorrectionsFromDraft(draft, existingCorrections, existingAmmo)
    : normalizeSavedCorrections(existingCorrections);
  const ammo = draft
    ? normalizeAmmoFromDraft(draft, existingAmmo)
    : { ...existingAmmo };

  const fireType = firstPresent(corrections.fireType, draft?.fireType, 'ปรับการยิง');
  const roundLabel = firstPresent(
    corrections.roundLabel,
    ammo.roundLabel,
    draft?.roundsToFire,
    round?.roundSeq,
    displayIndex + 1
  );
  const rowOtFactor = firstFinite(otFactor, corrections.otFactor);
  const plot = derivePlotOffsets(corrections, { fireType, otFactor: rowOtFactor });

  return {
    id: String(firstPresent(draft?.id, round?.id, `draft-${displayIndex + 1}`)),
    roundId: round?.id || draft?.roundId || null,
    source,
    roundSeq: round?.roundSeq ?? null,
    label: String(roundLabel || displayIndex + 1),
    fireType,
    correctionDisplay: {
      deflection: firstPresent(corrections.correctionDeflection, deriveDeflectionCorrection(corrections, rowOtFactor)),
      range: formatRangeCorrection(corrections),
      burst: firstPresent(corrections.correctionBurst, ''),
    },
    observedDisplay: {
      deflection: formatObservedDeflection(corrections),
      range: corrections.observedRangeSide || '',
      burst: firstPresent(corrections.burstHeight, ''),
    },
    corrections,
    ammo,
    plot,
  };
}

function deriveDeflectionCorrection(corrections, otFactor) {
  const observedValue = toNumber(corrections.observedDeflection);
  if (!Number.isFinite(observedValue) || !Number.isFinite(Number(otFactor))) return '';
  const side = corrections.observedDeflectionSide;
  const oppositeSide = getOppositeDeflectionSide(side);
  if (!oppositeSide) return '';
  const correctionValue = roundHalfToEven(Math.abs(observedValue) * Number(otFactor), 1);
  if (!correctionValue) return '';
  return `${oppositeSide} ${Math.abs(correctionValue)}`;
}

function formatObservedDeflection(corrections) {
  const value = toNumber(corrections.observedDeflection);
  if (!Number.isFinite(value)) return corrections.observedDeflection === '-' ? '-' : '';
  const side = corrections.observedDeflectionSide || '';
  return side ? `${side} ${Math.abs(value)}` : String(Math.abs(value));
}

function formatRangeCorrection(corrections) {
  const explicitSide = corrections.correctionRangeSide || '';
  const side = explicitSide || getCorrectionRangeWord(corrections.observedRangeSide);
  const value = toNumber(corrections.correctionRange);
  if (!side || !Number.isFinite(value)) return '';
  return `${side} ${Math.abs(value)}`;
}

function derivePlotOffsets(corrections, { fireType, otFactor }) {
  if (NON_PLOT_FIRE_TYPES.has(fireType)) {
    return {
      visible: false,
      reason: `${fireType} is a lifecycle row`,
      rightMeters: null,
      alongMeters: null,
    };
  }

  let rightMeters = null;
  const correction = parseDirectionalValue(corrections.correctionDeflection);
  if (corrections.correctionDeflection === NO_DEFLECTION_CORRECTION) {
    rightMeters = 0;
  } else if (correction?.side === 'ขวา' || correction?.side === 'ซ้าย') {
    rightMeters = correction.value * sideToRightSign(correction.side);
  } else {
    const observedValue = toNumber(corrections.observedDeflection);
    const observedSide = corrections.observedDeflectionSide;
    const correctionSide = getOppositeDeflectionSide(observedSide);
    const factor = Number(otFactor);
    const sideSign = sideToRightSign(correctionSide);
    if (Number.isFinite(observedValue) && Number.isFinite(factor) && sideSign !== 0) {
      rightMeters = roundHalfToEven(Math.abs(observedValue) * factor, 1) * sideSign;
    }
  }

  let alongMeters = null;
  const rangeValue = toNumber(corrections.correctionRange);
  const rangeSide = corrections.correctionRangeSide || getCorrectionRangeWord(corrections.observedRangeSide);
  const alongSign = rangeCorrectionToAlongSign(rangeSide);
  if (Number.isFinite(rangeValue) && alongSign !== 0) {
    alongMeters = Math.abs(rangeValue) * alongSign;
  } else if (isNoRangeCorrection(corrections.observedRangeSide)) {
    alongMeters = 0;
  }

  if (rightMeters == null && alongMeters == null) {
    return {
      visible: false,
      reason: 'No plottable deflection or range correction',
      rightMeters: null,
      alongMeters: null,
    };
  }

  return {
    visible: true,
    reason: null,
    rightMeters: rightMeters ?? 0,
    alongMeters: alongMeters ?? 0,
  };
}

function applyCenterBasedPlots(rounds) {
  return rounds.map((round) => {
    const previousOffset = {
      rightMeters: 0,
      alongMeters: 0,
    };
    const centerPlot = round.plot ? { ...round.plot, coordinateMode: 'OTL_CENTER_OFFSET' } : null;

    if (!round.plot?.visible) {
      return {
        ...round,
        plotDelta: centerPlot,
        plotPrevious: previousOffset,
        plotTransition: null,
      };
    }

    const centerRight = roundHalfToEven(toNumber(round.plot.rightMeters) ?? 0, 1);
    const centerAlong = roundHalfToEven(toNumber(round.plot.alongMeters) ?? 0, 1);

    const transition = {
      source: 'target-center',
      fromId: null,
      fromRoundId: null,
      fromLabel: 'CENTER',
      toId: round.id,
      toRoundId: round.roundId || null,
      toLabel: round.label,
      display: `CENTER -> ${round.label}`,
    };
    return {
      ...round,
      plotDelta: {
        ...centerPlot,
        visible: true,
        rightMeters: centerRight,
        alongMeters: centerAlong,
      },
      plotPrevious: previousOffset,
      plotTransition: transition,
      plot: {
        ...round.plot,
        coordinateMode: 'OTL_CENTER_OFFSET',
        previousRightMeters: previousOffset.rightMeters,
        previousAlongMeters: previousOffset.alongMeters,
        deltaRightMeters: centerRight,
        deltaAlongMeters: centerAlong,
        rightMeters: centerRight,
        alongMeters: centerAlong,
      },
    };
  });
}

function resolveTarget(mission, warnings) {
  const cff = isObject(mission?.cff) ? mission.cff : {};
  const easting = firstFinite(cff.targetEasting, cff.target?.easting, cff.gridEasting);
  const northing = firstFinite(cff.targetNorthing, cff.target?.northing, cff.gridNorthing);
  if (!isFiniteValue(easting) || !isFiniteValue(northing)) {
    warnings.push('M17 Adjust: target grid is missing; OT geometry cannot be computed.');
    return null;
  }
  return {
    easting: Number(easting),
    northing: Number(northing),
    altitude: toNumber(firstPresent(cff.targetAltitude, cff.target?.altitude)),
    label: firstPresent(mission?.targetNumber, cff.targetNumber, cff.target?.label, `CFF ${mission?.cffNumber || ''}`.trim()),
  };
}

function resolveObserver(mission, scenario, warnings) {
  const cffObserver = isObject(mission?.cff?.observer) ? mission.cff.observer : null;
  const observerId = cffObserver?.id || mission?.cff?.observerId;
  const scenarioObserver = (scenario?.observers || []).find((item) => String(item.id) === String(observerId));
  const observer = scenarioObserver || cffObserver;
  if (!observer) {
    warnings.push('M17 Adjust: observer is missing; OT direction and OT Factor cannot be computed.');
    return null;
  }
  if (!isFiniteValue(observer.easting) || !isFiniteValue(observer.northing)) {
    warnings.push(`M17 Adjust: observer ${observer.callSign || observer.name || observer.id || ''} has no grid; OT geometry cannot be computed.`);
    return { ...observer, easting: null, northing: null };
  }
  return {
    id: observer.id || observerId || null,
    callSign: observer.callSign || observer.name || observer.shortName || null,
    name: observer.name || null,
    easting: Number(observer.easting),
    northing: Number(observer.northing),
    altitude: toNumber(observer.altitude),
  };
}

function resolveFiringContext(mission, scenario, warnings) {
  const cffUnit = isObject(mission?.cff?.firingUnit) ? mission.cff.firingUnit : null;
  const firingUnitId = cffUnit?.id || mission?.cff?.firingUnitId;
  const scenarioUnit = (scenario?.firingUnits || []).find((item) => String(item.id) === String(firingUnitId));
  const firingUnit = scenarioUnit || cffUnit || null;
  if (!firingUnit) {
    warnings.push('M17 Adjust: firing unit is missing.');
  }

  const setups = Array.isArray(mission?.firingPointSetups) ? mission.firingPointSetups : [];
  const activeFiringPointId = firstPresent(
    setups[0]?.firingPointId,
    firingUnit?.activeFiringPointId,
    mission?.computedData?.config?.firingPointId,
    mission?.fireOrder?.computationSnapshot?.controls?.firingPointId
  );
  const firingPoint = (scenario?.firingPoints || []).find((point) => String(point.id) === String(activeFiringPointId))
    || (scenario?.firingPoints || []).find((point) => firingUnit?.id && String(point.firingUnitId) === String(firingUnit.id))
    || null;

  if (!firingPoint) {
    warnings.push('M17 Adjust: active firing point/setup is missing.');
  }

  return {
    firingUnitId: firingUnit?.id || firingUnitId || null,
    firingUnitName: firstPresent(firingUnit?.shortName, firingUnit?.callSign, firingUnit?.unitName),
    firingPointId: firingPoint?.id || activeFiringPointId || null,
    firingPointName: firingPoint?.name || null,
    easting: toNumber(firstFinite(firingPoint?.easting, firingUnit?.easting)),
    northing: toNumber(firstFinite(firingPoint?.northing, firingUnit?.northing)),
    altitude: toNumber(firstPresent(firingPoint?.altitude, firingUnit?.altitude)),
    azimuthOfLay: firstPresent(firingPoint?.azimuthOfLay, firingUnit?.azimuthOfLay, scenario?.azimuthOfLay),
    deflection: firstPresent(firingPoint?.deflection, firingUnit?.deflection),
  };
}

function deriveOtGeometry({ mission, target, observer, savedRounds, warnings }) {
  const savedCorrectionWithOt = savedRounds
    .map((round) => (isObject(round?.corrections) ? round.corrections : {}))
    .find((corrections) => corrections.otFactor != null || corrections.observerDirection != null || corrections.observerRange != null) || {};

  let directionMils = null;
  let distanceMeters = null;
  let otFactor = null;

  if (target && observer && isFiniteValue(observer.easting) && isFiniteValue(observer.northing)) {
    directionMils = computeAzimuthMils(observer.easting, observer.northing, target.easting, target.northing);
    distanceMeters = computeDistanceMeters(observer.easting, observer.northing, target.easting, target.northing);
    otFactor = Number(roundHalfToEven(distanceMeters / 1000, 0.1).toFixed(1));
  } else {
    const storedDirection = normalizeMils(savedCorrectionWithOt.observerDirection);
    const storedFactor = toNumber(savedCorrectionWithOt.otFactor);
    if (storedDirection != null || storedFactor != null) {
      warnings.push('M17 Adjust: using saved OT values because live observer/target geometry is incomplete.');
      directionMils = storedDirection;
      otFactor = storedFactor;
      const storedRange = toNumber(savedCorrectionWithOt.observerRange);
      distanceMeters = storedRange == null ? null : storedRange;
    }
  }

  if (directionMils == null) warnings.push('M17 Adjust: OT direction is unavailable.');
  if (otFactor == null) warnings.push('M17 Adjust: OT Factor is unavailable; deflection-only observations may not plot.');

  return {
    observerId: observer?.id || null,
    observerCallSign: observer?.callSign || null,
    directionMils,
    distanceMeters: distanceMeters == null ? null : formatNumber(distanceMeters, 0),
    otFactor,
    targetNumber: target?.label || mission?.targetNumber || mission?.cff?.targetNumber || null,
  };
}

function deriveGtGeometry({ target, firingContext, warnings }) {
  const hasFiringPointGrid = isFiniteValue(firingContext?.easting)
    && isFiniteValue(firingContext?.northing);
  if (!target || !hasFiringPointGrid) {
    warnings.push('M17 Adjust: GTL is unavailable because active firing point grid is incomplete.');
    return {
      firingPointId: firingContext?.firingPointId || null,
      firingPointName: firingContext?.firingPointName || null,
      directionMils: null,
      distanceMeters: null,
      available: false,
    };
  }

  const directionMils = computeAzimuthMils(
    firingContext.easting,
    firingContext.northing,
    target.easting,
    target.northing
  );
  const distanceMeters = computeDistanceMeters(
    firingContext.easting,
    firingContext.northing,
    target.easting,
    target.northing
  );

  return {
    firingPointId: firingContext.firingPointId || null,
    firingPointName: firingContext.firingPointName || null,
    directionMils,
    distanceMeters: distanceMeters == null ? null : formatNumber(distanceMeters, 0),
    available: directionMils != null,
  };
}

function normalizeDraftRows(draftRows) {
  if (!Array.isArray(draftRows)) return [];
  return draftRows.filter((row) => isObject(row));
}

function buildExplosionPoints(mission, otFactor) {
  const plots = Array.isArray(mission?.cff?.explosionPlots) ? mission.cff.explosionPlots : [];
  const factor = Number(otFactor);
  if (!Number.isFinite(factor)) return [];

  return plots.map((point, index) => {
    const lateralMil = toNumber(point?.lateralMil);
    const rangeMil = toNumber(point?.rangeMil);
    if (!Number.isFinite(lateralMil) || !Number.isFinite(rangeMil)) return null;
    const rightMeters = roundHalfToEven(lateralMil * factor, 1);
    const alongMeters = roundHalfToEven(rangeMil * factor, 1);
    return {
      id: String(point.id || `explosion-${index + 1}`),
      source: 'explosion',
      label: `X${index + 1}`,
      rightMeters,
      alongMeters,
      right: rightMeters,
      along: alongMeters,
      title: `Explosion ${index + 1}`,
    };
  }).filter(Boolean);
}

function cloneFramePoint(point, frameMils = null, sourceFrameMils = null) {
  if (!point) return null;
  const nextOffset = isFiniteValue(frameMils) && isFiniteValue(sourceFrameMils)
    ? reprojectOffset(point, sourceFrameMils, frameMils)
    : {
        rightMeters: point.rightMeters,
        alongMeters: point.alongMeters,
      };
  if (!nextOffset) return null;
  return {
    ...point,
    rightMeters: nextOffset.rightMeters,
    alongMeters: nextOffset.alongMeters,
    right: nextOffset.rightMeters,
    along: nextOffset.alongMeters,
    centerCheck: buildCenterCheck(nextOffset),
  };
}

function buildFramePoints(points, frameMils, sourceFrameMils) {
  return points
    .map((point) => cloneFramePoint(point, frameMils, sourceFrameMils))
    .filter(Boolean);
}

function combinePointChecks(otlPoints, gtlPoints) {
  const checksById = new Map();
  otlPoints.forEach((point) => {
    checksById.set(String(point.id), {
      otl: point.centerCheck || buildCenterCheck(point),
      gtl: null,
    });
  });
  gtlPoints.forEach((point) => {
    const key = String(point.id);
    checksById.set(key, {
      ...(checksById.get(key) || { otl: null }),
      gtl: point.centerCheck || buildCenterCheck(point),
    });
  });
  const attach = (point, frameKey) => {
    const centerChecks = checksById.get(String(point.id)) || { otl: null, gtl: null };
    return {
      ...point,
      centerCheck: centerChecks[frameKey] || point.centerCheck || null,
      centerChecks,
    };
  };
  return {
    otl: otlPoints.map((point) => attach(point, 'otl')),
    gtl: gtlPoints.map((point) => attach(point, 'gtl')),
  };
}

function parseLateralCorrectionThai(value) {
  const text = String(value || '').trim();
  if (!text || text === '—') return null;
  if (text === 'ตรง' || text === NO_DEFLECTION_CORRECTION) return 0;
  const match = text.match(/^(ซ้าย|ขวา|L|R|LEFT|RIGHT)\s*(-?\d+(?:\.\d+)?)/i);
  if (!match) return null;
  const magnitude = Math.abs(Number(match[2]));
  if (!Number.isFinite(magnitude)) return null;
  const side = match[1].toUpperCase();
  return side === 'ซ้าย' || side === 'L' || side === 'LEFT' ? magnitude : -magnitude;
}

function directionCorrectionSummary(display) {
  const raw = String(display || '').trim();
  if (!raw) {
    return { side: '—', valueMeters: null, display: '—' };
  }
  if (raw === NO_DEFLECTION_CORRECTION || raw === 'ตรง') {
    return { side: 'ไม่แก้', valueMeters: 0, display: NO_DEFLECTION_CORRECTION };
  }
  const parsed = parseDirectionalValue(raw);
  if (parsed?.side === 'ซ้าย' || parsed?.side === 'ขวา') {
    return {
      side: parsed.side,
      valueMeters: parsed.value,
      display: `${parsed.side} ${parsed.value}`,
    };
  }
  return { side: '—', valueMeters: null, display: raw };
}

function rangeCorrectionSummary(display) {
  const raw = String(display || '').trim();
  if (!raw) {
    return { side: '—', valueMeters: null, display: '—' };
  }
  const parsed = parseDirectionalValue(raw);
  if (parsed?.side === 'เพิ่ม' || parsed?.side === 'ลด') {
    return {
      side: parsed.side,
      valueMeters: parsed.value,
      display: `${parsed.side} ${parsed.value}`,
    };
  }
  return { side: '—', valueMeters: null, display: raw };
}

function formatCorrectionMeters(value) {
  if (!isFiniteValue(value)) return null;
  return roundHalfToEven(Math.abs(Number(value)), 1);
}

function directionCorrectionSummaryFromGtl(rightMeters, preferredSide = null) {
  if (!isFiniteValue(rightMeters)) {
    return { frame: 'GTL', side: '—', valueMeters: null, rightMeters: null, semantic: null, code: null, display: '—' };
  }
  const rounded = roundHalfToEven(Number(rightMeters), 1);
  if (rounded === 0) {
    return { frame: 'GTL', side: 'ไม่แก้', valueMeters: 0, rightMeters: 0, semantic: null, code: null, display: NO_DEFLECTION_CORRECTION };
  }
  const side = ['ซ้าย', 'ขวา'].includes(preferredSide) ? preferredSide : (rounded < 0 ? 'ซ้าย' : 'ขวา');
  const valueMeters = formatCorrectionMeters(rounded);
  const directionSemantic = directionSemanticFromSide(side);
  return {
    frame: 'GTL',
    side,
    valueMeters,
    rightMeters: rounded,
    semantic: directionSemantic.semantic,
    code: directionSemantic.code,
    display: `${side} ${valueMeters}`,
  };
}

function rangeCorrectionSummaryFromGtl(alongMeters, preferredSide = null) {
  if (!isFiniteValue(alongMeters)) {
    return { frame: 'GTL', side: '—', valueMeters: null, alongMeters: null, semantic: null, code: null, display: '—' };
  }
  const rounded = roundHalfToEven(Number(alongMeters), 1);
  if (rounded === 0) {
    return { frame: 'GTL', side: '—', valueMeters: 0, alongMeters: 0, semantic: null, code: null, display: '—' };
  }
  const side = ['เพิ่ม', 'ลด'].includes(preferredSide) ? preferredSide : (rounded > 0 ? 'เพิ่ม' : 'ลด');
  const valueMeters = formatCorrectionMeters(rounded);
  return {
    frame: 'GTL',
    side,
    valueMeters,
    alongMeters: rounded,
    semantic: side === 'ลด' ? 'Drop' : 'Add',
    code: side === 'ลด' ? 'D' : 'A',
    display: `${side} ${valueMeters}`,
  };
}

function buildInitialChartRangeContext({ target, firingContext, computedData, mission }) {
  const storedRange = firstFinite(
    computedData?.chartData?.chartRange,
    computedData?.chartRange,
    mission?.computedData?.chartData?.chartRange,
    mission?.computedData?.chartRange,
    mission?.fireOrder?.chartRange
  );
  const derivedRange = computeDistanceMeters(
    firingContext?.easting,
    firingContext?.northing,
    target?.easting,
    target?.northing
  );
  const rangeMeters = toNumber(firstFinite(storedRange, derivedRange));
  const baseValue = rangeMeters == null || rangeMeters === 0
    ? null
    : roundHalfToEven((100 / (rangeMeters / 1000)) * 1.0186, 0.1);
  return {
    chartRangeMeters: rangeMeters == null ? null : roundHalfToEven(rangeMeters, 1),
    chartRangeDisplay: rangeMeters == null ? '—' : expressRangeMeters(rangeMeters),
    directionBaseMilsPer100m: baseValue,
    directionBaseDisplay: baseValue == null ? '—' : String(baseValue),
    formula: '(100 / CHT_RG_initial_km) * 1.0186',
    source: storedRange != null ? 'computed' : (derivedRange != null ? 'geometry' : null),
  };
}

function formatChargeDisplay(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return '—';
  const stripped = raw.replace(/^CHG\s*/i, '').trim();
  return stripped || raw;
}

function buildInitialEvidence({ target, firingContext, computedData, mission, firingTables, initialChartRange }) {
  const warnings = [];
  const charge = firstPresent(computedData?.charge, mission?.computedData?.charge);
  if (!charge) warnings.push('M17 Adjust: initial evidence charge is missing.');

  const chartRangeMeters = toNumber(initialChartRange?.chartRangeMeters);
  if (!Number.isFinite(chartRangeMeters) || chartRangeMeters === 0) {
    warnings.push('M17 Adjust: initial CHT RG is missing; 100/CHT RG, ELEV, SI, and QE unavailable.');
  }

  const azimuthOfLay = firstFinite(
    firingContext?.azimuthOfLay,
    computedData?.chartData?.azimuthOfLay,
    mission?.fireOrder?.computationSnapshot?.controls?.azimuthOfLay
  );
  const baseDeflection = firstFinite(firingContext?.deflection, computedData?.chartData?.baseDeflection, DEFAULT_BASE_DEFLECTION);
  const chartDirection = computeAzimuthMils(
    firingContext?.easting,
    firingContext?.northing,
    target?.easting,
    target?.northing
  );
  if (chartDirection == null) warnings.push('M17 Adjust: initial CHT DF is unavailable because firing point/target geometry is incomplete.');
  if (!isFiniteValue(azimuthOfLay)) warnings.push('M17 Adjust: initial CHT DF is unavailable because AOL is missing.');

  const chartDeflection = chartDirection == null || !isFiniteValue(azimuthOfLay) || !isFiniteValue(baseDeflection)
    ? null
    : normalizeMils(Number(baseDeflection) + (Number(azimuthOfLay) - Number(chartDirection)));

  const hundredOverChtRg = Number.isFinite(chartRangeMeters) && chartRangeMeters !== 0
    ? roundHalfToEven((100 / (chartRangeMeters / 1000)) * 1.0186, 0.1)
    : null;

  const curve = firstPresent(computedData?.curve, mission?.computedData?.curve, 0);
  const tableF = getFiringTableByType(firingTables, 'F');
  const tableG = getFiringTableByType(firingTables, 'G');
  let elevation = null;
  let siteData = {
    vi: null,
    angleSi: null,
    csf: null,
    cas: null,
    site: null,
    siteRaw: null,
  };
  if (!tableF) {
    warnings.push('M17 Adjust: matching Table F is missing; initial ELEV unavailable.');
  } else if (Number.isFinite(chartRangeMeters) && chartRangeMeters !== 0) {
    const fRows = filterRowsByCurve(tableDataRows(tableF), curve);
    const tableFLookup = interpolateRows(fRows, chartRangeMeters);
    if (tableFLookup.warning) warnings.push(tableFLookup.warning);
    elevation = tableFLookup.row?.elevation_mils == null
      ? null
      : roundHalfToEven(tableFLookup.row.elevation_mils, 0.1);
    if (elevation == null) warnings.push('M17 Adjust: Table F elevation is unavailable for initial CHT RG.');
  }
  if (!tableG) {
    warnings.push('M17 Adjust: matching Table G is missing; initial SI/QE unavailable.');
  } else if (Number.isFinite(chartRangeMeters) && chartRangeMeters !== 0) {
    const gRows = filterRowsByCurve(tableDataRows(tableG), curve);
    const tableGLookup = interpolateRows(gRows, chartRangeMeters);
    if (tableGLookup.warning) warnings.push(tableGLookup.warning);
    siteData = computeSiteData({
      chartRange: chartRangeMeters,
      targetAltitude: target?.altitude,
      gunAltitude: firingContext?.altitude,
      tableGRow: tableGLookup.row,
      curve,
    });
    if (siteData.site == null) warnings.push('M17 Adjust: initial SI cannot be computed from Table G/altitude; initial QE unavailable.');
  }
  const qe = elevation == null || siteData.site == null
    ? null
    : roundHalfToEven(Number(elevation) + Number(siteData.site), 0.1);

  return {
    chargeDisplay: formatChargeDisplay(charge),
    chartDeflectionMils: chartDeflection,
    chartDeflectionDisplay: formatMils4(chartDeflection),
    hundredOverChtRgMils: hundredOverChtRg,
    hundredOverChtRgDisplay: hundredOverChtRg == null ? '—' : String(hundredOverChtRg),
    chartRangeMeters: Number.isFinite(chartRangeMeters) ? roundHalfToEven(chartRangeMeters, 1) : null,
    chartRangeDisplay: initialChartRange?.chartRangeDisplay ?? '—',
    elevationMils: elevation,
    elevationDisplay: elevation == null ? '—' : String(elevation),
    siteMils: siteData.site,
    siteDisplay: siteData.site == null ? '—' : String(siteData.site),
    qeMils: qe,
    qeDisplay: qe == null ? '—' : String(qe),
    siteData,
    warnings: [...new Set(warnings)],
  };
}

function directionFactorSignFromSide(side) {
  if (side === 'ซ้าย') return 1;
  if (side === 'ขวา') return -1;
  if (side === 'ไม่แก้') return 0;
  return null;
}

function directionSemanticFromSide(side) {
  if (side === 'ซ้าย') return { semantic: 'Left', code: 'L' };
  if (side === 'ขวา') return { semantic: 'Right', code: 'R' };
  return { semantic: null, code: null };
}

function formatDirectionFactorDisplay(side, valueMils) {
  if (!isFiniteValue(valueMils)) return '—';
  const rounded = roundHalfToEven(Math.abs(Number(valueMils)), 1);
  if (rounded === 0 || side === 'ไม่แก้') return NO_DEFLECTION_CORRECTION;
  if (side === 'ซ้าย' || side === 'ขวา') return `${side} ${rounded}`;
  return String(rounded);
}

function buildGtlDirectionFactorSummary(initialChartRange, directionSummary, { warnOnMissing = true, initialEvidence = null } = {}) {
  const rangeMeters = toNumber(initialChartRange?.chartRangeMeters);
  const cellMeters = toNumber(directionSummary?.valueMeters);
  const sign = directionFactorSignFromSide(directionSummary?.side);
  const fixedBaseMilsPer100m = toNumber(firstFinite(
    initialEvidence?.hundredOverChtRgMils,
    initialChartRange?.directionBaseMilsPer100m
  ));
  const directionSemantic = directionSemanticFromSide(directionSummary?.side);
  const base = {
    valueMils: null,
    magnitudeMils: null,
    signedValueMils: null,
    display: '—',
    side: directionSummary?.side || '—',
    semantic: directionSemantic.semantic,
    code: directionSemantic.code,
    formula: GTL_DIRECTION_FACTOR_FORMULA,
    initialChartRangeMeters: rangeMeters == null ? null : roundHalfToEven(rangeMeters, 1),
    chartRangeMeters: rangeMeters == null ? null : roundHalfToEven(rangeMeters, 1),
    cell002Meters: cellMeters == null ? null : roundHalfToEven(cellMeters, 1),
    cell002Side: directionSummary?.side || '—',
    baseValueMilsPer100m: fixedBaseMilsPer100m == null ? null : roundHalfToEven(fixedBaseMilsPer100m, 0.1),
    roundingStepMils: 1,
  };

  if (!Number.isFinite(cellMeters)) {
    return {
      summary: base,
      warnings: warnOnMissing ? ['M17 Adjust: GTL direction factor is unavailable because Panel 3 Cell 002 is missing.'] : [],
    };
  }
  if (sign == null) {
    return {
      summary: base,
      warnings: warnOnMissing ? ['M17 Adjust: GTL direction factor sign is unavailable because Panel 3 GTL direction is incomplete.'] : [],
    };
  }
  if (cellMeters === 0 || sign === 0) {
    return {
      summary: {
        ...base,
        valueMils: 0,
        magnitudeMils: 0,
        signedValueMils: 0,
        display: NO_DEFLECTION_CORRECTION,
      },
      warnings: [],
    };
  }
  if (!Number.isFinite(fixedBaseMilsPer100m)) {
    return {
      summary: base,
      warnings: warnOnMissing ? ['M17 Adjust: GTL direction factor is unavailable because initial 100/CHT RG is missing.'] : [],
    };
  }

  const magnitudeMils = roundHalfToEven((fixedBaseMilsPer100m * Math.abs(cellMeters)) / 100, 1);
  const signedValueMils = roundHalfToEven(magnitudeMils * sign, 1);
  return {
    summary: {
      ...base,
      valueMils: magnitudeMils,
      magnitudeMils,
      signedValueMils,
      display: formatDirectionFactorDisplay(directionSummary?.side, magnitudeMils),
    },
    warnings: [],
  };
}

function emptyGtlCorrectionSummary() {
  return {
    frame: 'GTL',
    available: false,
    offset: null,
    direction: directionCorrectionSummaryFromGtl(null),
    range: rangeCorrectionSummaryFromGtl(null),
    warnings: [],
  };
}

function buildGtlCorrectionSummary(round, otGeometry, gtGeometry) {
  const summary = emptyGtlCorrectionSummary();
  const deltaPlot = round?.plotDelta || round?.plot;
  if (NON_PLOT_FIRE_TYPES.has(round?.fireType) || !deltaPlot?.visible) {
    return summary;
  }
  if (!isFiniteValue(otGeometry?.directionMils) || !isFiniteValue(gtGeometry?.directionMils) || gtGeometry?.available === false) {
    return {
      ...summary,
      warnings: ['M17 Adjust: GTL correction display is unavailable because GTL geometry is incomplete.'],
    };
  }
  const gtlOffset = reprojectOffset({
    rightMeters: deltaPlot.rightMeters,
    alongMeters: deltaPlot.alongMeters,
  }, otGeometry.directionMils, gtGeometry.directionMils);
  if (!gtlOffset) {
    return {
      ...summary,
      warnings: ['M17 Adjust: GTL correction display cannot be derived from this row.'],
    };
  }
  return {
    frame: 'GTL',
    available: true,
    source: 'center-to-current',
    offset: {
      rightMeters: gtlOffset.rightMeters,
      alongMeters: gtlOffset.alongMeters,
    },
    otlDelta: {
      rightMeters: deltaPlot.rightMeters,
      alongMeters: deltaPlot.alongMeters,
    },
    previousOtl: round.plotPrevious || null,
    currentOtl: round.plot?.visible
      ? {
          rightMeters: round.plot.rightMeters,
          alongMeters: round.plot.alongMeters,
        }
      : null,
    direction: directionCorrectionSummaryFromGtl(gtlOffset.rightMeters),
    range: rangeCorrectionSummaryFromGtl(gtlOffset.alongMeters),
    warnings: [],
  };
}

function resolveProjectionComputedData(mission) {
  const setups = Array.isArray(mission?.firingPointSetups) ? mission.firingPointSetups : [];
  const activeSetup = setups.find((setup) => isObject(setup?.computedData)) || null;
  if (isObject(activeSetup?.computedData)) return activeSetup.computedData;
  return isObject(mission?.computedData) ? mission.computedData : null;
}

function getFiringTableByType(firingTables, tableType) {
  if (!firingTables) return null;
  if (Array.isArray(firingTables)) {
    return firingTables.find((table) => table?.tableType === tableType) || null;
  }
  return firingTables[tableType] || firingTables[tableType.toLowerCase()] || null;
}

function computeSiteData({ chartRange, targetAltitude, gunAltitude, tableGRow, curve }) {
  const vi = isFiniteValue(targetAltitude) && isFiniteValue(gunAltitude)
    ? roundHalfToEven(Number(targetAltitude) - Number(gunAltitude), 0.1)
    : null;
  if (!Number.isFinite(vi) || !isFiniteValue(chartRange) || Number(chartRange) === 0 || !tableGRow) {
    return {
      vi,
      angleSi: null,
      csf: null,
      cas: null,
      site: null,
      siteRaw: null,
    };
  }

  const ratio = Math.abs(vi / Number(chartRange));
  const basic = Math.abs(vi) * 1.0186 / (Number(chartRange) / 1000);
  const largeAngle = Math.atan(ratio) * (MILS_PER_CIRCLE / (2 * Math.PI));
  const magnitude = Math.abs(basic) > 100 ? largeAngle : basic;
  const lowAngleSi = vi >= 0 ? magnitude : -magnitude;
  const angleSi = String(curve ?? 0) === '1' ? -lowAngleSi : lowAngleSi;
  const csf = angleSi >= 0 ? Number(tableGRow.csf_plus) : Number(tableGRow.csf_minus);
  if (!Number.isFinite(csf)) {
    return {
      vi,
      angleSi: roundHalfToEven(angleSi, 0.1),
      csf: null,
      cas: null,
      site: null,
      siteRaw: null,
    };
  }

  const cas = Math.abs(angleSi) * csf;
  const siteRaw = angleSi + cas;
  return {
    vi,
    angleSi: roundHalfToEven(angleSi, 0.1),
    csf: roundHalfToEven(csf, 0.001),
    cas: roundHalfToEven(cas, 0.1),
    siteRaw: roundHalfToEven(siteRaw, 0.1),
    site: roundHalfToEven(siteRaw, 1),
  };
}

function adjustedTargetFromRound(round, target, otDirectionMils) {
  if (!round?.plot?.visible || !target || !isFiniteValue(otDirectionMils)) return null;
  const worldOffset = frameOffsetToWorld({
    rightMeters: round.plot.rightMeters,
    alongMeters: round.plot.alongMeters,
  }, otDirectionMils);
  if (!worldOffset) return null;
  return {
    easting: roundHalfToEven(Number(target.easting) + (worldOffset.eastMeters / GRID_COORDINATE_METERS), 0.001),
    northing: roundHalfToEven(Number(target.northing) + (worldOffset.northMeters / GRID_COORDINATE_METERS), 0.001),
    altitude: target.altitude,
  };
}

function buildFiringSolutionForRound({
  round,
  mission,
  target,
  firingContext,
  otGeometry,
  firingTables,
  computedData,
}) {
  const warnings = [];
  if (NON_PLOT_FIRE_TYPES.has(round.fireType)) {
    warnings.push(`M17 Adjust: ${round.fireType} is a lifecycle row; no DF/QE point is computed.`);
    return { solution: null, adjustedTarget: null, warnings };
  }
  if (!round?.plot?.visible) {
    warnings.push(round?.plot?.reason || 'M17 Adjust: row has no plottable correction.');
    return { solution: null, adjustedTarget: null, warnings };
  }
  if (!target || !isFiniteValue(target.easting) || !isFiniteValue(target.northing)) {
    warnings.push('M17 Adjust: target grid is missing; DF/QE unavailable.');
    return { solution: null, adjustedTarget: null, warnings };
  }
  if (!isFiniteValue(otGeometry?.directionMils)) {
    warnings.push('M17 Adjust: OT direction is missing; adjusted target point cannot be projected.');
    return { solution: null, adjustedTarget: null, warnings };
  }

  const adjustedTarget = adjustedTargetFromRound(round, target, otGeometry.directionMils);
  if (!adjustedTarget) {
    warnings.push('M17 Adjust: adjusted target point cannot be derived from the correction command.');
    return { solution: null, adjustedTarget: null, warnings };
  }

  if (!isFiniteValue(firingContext?.easting) || !isFiniteValue(firingContext?.northing)) {
    warnings.push('M17 Adjust: active firing point grid is missing; DF/QE unavailable.');
  }
  const azimuthOfLay = firstFinite(
    firingContext?.azimuthOfLay,
    computedData?.chartData?.azimuthOfLay,
    mission?.fireOrder?.computationSnapshot?.controls?.azimuthOfLay
  );
  if (!isFiniteValue(azimuthOfLay)) {
    warnings.push('M17 Adjust: active AOL is missing; DF unavailable.');
  }
  const baseDeflection = firstFinite(firingContext?.deflection, computedData?.chartData?.baseDeflection, DEFAULT_BASE_DEFLECTION);
  if (!isFiniteValue(baseDeflection)) {
    warnings.push('M17 Adjust: active base deflection is missing; DF unavailable.');
  }

  const chartDirection = computeAzimuthMils(
    firingContext?.easting,
    firingContext?.northing,
    adjustedTarget.easting,
    adjustedTarget.northing
  );
  const chartRange = computeDistanceMeters(
    firingContext?.easting,
    firingContext?.northing,
    adjustedTarget.easting,
    adjustedTarget.northing
  );
  const chartDeflection = chartDirection == null || !isFiniteValue(azimuthOfLay) || !isFiniteValue(baseDeflection)
    ? null
    : normalizeMils(Number(baseDeflection) + (Number(azimuthOfLay) - Number(chartDirection)));

  const weaponType = firstPresent(computedData?.weaponType, mission?.computedData?.weaponType);
  const charge = firstPresent(computedData?.charge, mission?.computedData?.charge);
  const curve = firstPresent(computedData?.curve, mission?.computedData?.curve, 0);
  if (!weaponType || !charge) {
    warnings.push('M17 Adjust: mission computed weapon/charge is missing; Table F/G lookup unavailable.');
  }

  const tableF = getFiringTableByType(firingTables, 'F');
  const tableG = getFiringTableByType(firingTables, 'G');
  if (!tableF) warnings.push('M17 Adjust: matching Table F is missing; DF/QE unavailable.');
  if (!tableG) warnings.push('M17 Adjust: matching Table G is missing; QE site unavailable.');

  const fRows = filterRowsByCurve(tableDataRows(tableF), curve);
  const gRows = filterRowsByCurve(tableDataRows(tableG), curve);
  const tableFLookup = tableF ? interpolateRows(fRows, chartRange) : { row: null, warning: null };
  const tableGLookup = tableG ? interpolateRows(gRows, chartRange) : { row: null, warning: null };
  if (tableFLookup.warning) warnings.push(tableFLookup.warning);
  if (tableGLookup.warning) warnings.push(tableGLookup.warning);

  const elevation = tableFLookup.row?.elevation_mils == null
    ? null
    : roundHalfToEven(tableFLookup.row.elevation_mils, 0.1);
  const drift = tableFLookup.row?.drift_mils == null
    ? null
    : roundHalfToEven(tableFLookup.row.drift_mils, 0.1);
  const siteData = computeSiteData({
    chartRange,
    targetAltitude: adjustedTarget.altitude,
    gunAltitude: firingContext?.altitude,
    tableGRow: tableGLookup.row,
    curve,
  });

  if (elevation == null) warnings.push('M17 Adjust: Table F elevation is unavailable; QE unavailable.');
  if (siteData.site == null) warnings.push('M17 Adjust: site cannot be computed from Table G/altitude; QE unavailable.');

  const metTotalDfCorr = firstFinite(
    computedData?.config?.metTotalDfCorr,
    mission?.computedData?.config?.metTotalDfCorr
  );
  const registrationDkMils = firstFinite(
    computedData?.config?.registrationDkMils,
    mission?.computedData?.config?.registrationDkMils,
    parseLateralCorrectionThai(computedData?.config?.activeCorrectionPolicy?.factorLine?.dk)
  );
  const directionCorrection = metTotalDfCorr != null
    ? Number(metTotalDfCorr)
    : (drift == null ? null : Number(drift) + Number(registrationDkMils || 0));
  const deflectionToFire = chartDeflection == null || directionCorrection == null
    ? null
    : normalizeMils(Number(chartDeflection) + Number(directionCorrection));
  const qe = elevation == null || siteData.site == null
    ? null
    : roundHalfToEven(Number(elevation) + Number(siteData.site), 0.1);

  return {
    adjustedTarget: {
      ...adjustedTarget,
      easting: roundHalfToEven(adjustedTarget.easting, 0.001),
      northing: roundHalfToEven(adjustedTarget.northing, 0.001),
    },
    solution: {
      chartDirectionMils: chartDirection,
      chartDirectionDisplay: formatMils4(chartDirection),
      chartRangeMeters: chartRange == null ? null : roundHalfToEven(chartRange, 1),
      chartRangeDisplay: expressRangeMeters(chartRange),
      chartDeflection,
      chartDeflectionDisplay: formatMils4(chartDeflection),
      deflection: deflectionToFire,
      deflectionDisplay: formatMils4(deflectionToFire),
      qe,
      qeDisplay: qe == null ? '—' : roundHalfToEven(qe, 0.1),
      elevation,
      elevationDisplay: elevation == null ? '—' : roundHalfToEven(elevation, 0.1),
      site: siteData.site,
      siteDisplay: siteData.site == null ? '—' : String(siteData.site),
      verticalChoices: {
        elevation: {
          valueMils: elevation,
          display: elevation == null ? '—' : String(roundHalfToEven(elevation, 0.1)),
        },
        qe: {
          valueMils: qe,
          display: qe == null ? '—' : String(roundHalfToEven(qe, 0.1)),
        },
      },
      drift,
      directionCorrection: directionCorrection == null ? null : roundHalfToEven(directionCorrection, 0.1),
      table: {
        weaponType: weaponType || null,
        charge: charge || null,
        curve: String(curve ?? 0),
      },
      siteData,
    },
    warnings,
  };
}

function buildAdjustmentTableRows({ rounds, mission, target, firingContext, otGeometry, gtGeometry, firingTables, computedData, initialChartRange, initialEvidence }) {
  let accumulatedDfRaw = toNumber(initialEvidence?.chartDeflectionMils);
  return rounds.map((round) => {
    const firingData = buildFiringSolutionForRound({
      round,
      mission,
      target,
      firingContext,
      otGeometry,
      firingTables,
      computedData,
    });
    const gtlCorrection = buildGtlCorrectionSummary(round, otGeometry, gtGeometry);
    const directionFactor = buildGtlDirectionFactorSummary(initialChartRange, gtlCorrection.direction, {
      warnOnMissing: Boolean(gtlCorrection.available),
      initialEvidence,
    });
    const rowWarnings = [
      ...firingData.warnings,
      ...gtlCorrection.warnings,
      ...directionFactor.warnings,
    ];
    const firingSolution = firingData.solution ? { ...firingData.solution } : null;
    const signedCell003 = toNumber(directionFactor.summary?.signedValueMils);
    if (firingSolution && Number.isFinite(accumulatedDfRaw) && Number.isFinite(signedCell003)) {
      const previousDfRaw = accumulatedDfRaw;
      accumulatedDfRaw = roundHalfToEven(accumulatedDfRaw + signedCell003, 0.1);
      const accumulatedDf = normalizeMils(accumulatedDfRaw);
      firingSolution.deflection = accumulatedDf;
      firingSolution.deflectionDisplay = formatMils4(accumulatedDf);
      firingSolution.deflectionSource = 'M17_ACCUMULATED_CHT_DF_PLUS_CELL003';
      firingSolution.accumulatedDeflection = {
        baseChartDeflectionMils: initialEvidence?.chartDeflectionMils ?? null,
        previousDfRaw: roundHalfToEven(previousDfRaw, 0.1),
        signedCell003Mils: signedCell003,
        rawDf: accumulatedDfRaw,
        normalizedDf: accumulatedDf,
      };
    } else if (firingSolution) {
      rowWarnings.push('M17 Adjust: accumulated DF is unavailable because initial CHT DF or signed Cell 003 is missing.');
      firingSolution.deflection = null;
      firingSolution.deflectionDisplay = '—';
      firingSolution.deflectionSource = 'M17_ACCUMULATED_CHT_DF_PLUS_CELL003';
    }

    return {
      id: round.id,
      roundId: round.roundId,
      source: round.source,
      status: round.source === 'saved' ? 'saved' : 'draft',
      label: `นัด ${round.label}`,
      fireType: round.fireType,
      ammo: {
        count: round.ammo?.count ?? null,
        shell: round.ammo?.shell || null,
        fuze: round.ammo?.fuze || null,
        roundLabel: round.ammo?.roundLabel || round.label || null,
      },
      transition: round.plotTransition,
      correction: {
        direction: directionCorrectionSummary(round.correctionDisplay?.deflection),
        range: rangeCorrectionSummary(round.correctionDisplay?.range),
        gtl: {
          frame: 'GTL',
          available: gtlCorrection.available,
          offset: gtlCorrection.offset,
          source: gtlCorrection.source,
          otlDelta: gtlCorrection.otlDelta,
          previousOtl: gtlCorrection.previousOtl,
          currentOtl: gtlCorrection.currentOtl,
          direction: gtlCorrection.direction,
          directionFactor: directionFactor.summary,
          range: gtlCorrection.range,
        },
      },
      adjustedTarget: firingData.adjustedTarget,
      firingSolution: firingSolution || {
        chartRangeMeters: null,
        chartRangeDisplay: '—',
        deflection: null,
        deflectionDisplay: '—',
        elevation: null,
        elevationDisplay: '—',
        site: null,
        siteDisplay: '—',
        qe: null,
        qeDisplay: '—',
        verticalChoices: {
          elevation: { valueMils: null, display: '—' },
          qe: { valueMils: null, display: '—' },
        },
      },
      warnings: [...new Set(rowWarnings)],
    };
  });
}

function buildM17AdjustFiringProjection({ mission, draftRows = [], firingTables = null }) {
  const warnings = [];
  const scenario = mission?.scenario || {};
  const target = resolveTarget(mission, warnings);
  const observer = resolveObserver(mission, scenario, warnings);
  const firingContext = resolveFiringContext(mission, scenario, warnings);
  const computedData = resolveProjectionComputedData(mission);
  const initialChartRange = buildInitialChartRangeContext({ target, firingContext, computedData, mission });
  const initialEvidence = buildInitialEvidence({
    target,
    firingContext,
    computedData,
    mission,
    firingTables,
    initialChartRange,
  });
  const savedRounds = Array.isArray(mission?.rounds) ? mission.rounds : [];
  const otGeometry = deriveOtGeometry({ mission, target, observer, savedRounds, warnings });
  const gtGeometry = deriveGtGeometry({ target, firingContext, warnings });
  const normalizedDraftRows = normalizeDraftRows(draftRows);
  const draftByRoundId = new Map(
    normalizedDraftRows
      .filter((row) => row.roundId)
      .map((row) => [String(row.roundId), row])
  );

  const savedProjectionRows = savedRounds.map((round, index) => {
    const draft = draftByRoundId.get(String(round.id));
    return normalizeRound(round, {
      draft,
      source: draft ? 'draft-override' : 'saved',
      displayIndex: index,
      otFactor: otGeometry.otFactor,
    });
  });

  const extraDraftRows = normalizedDraftRows
    .filter((row) => !row.roundId)
    .map((row, index) => normalizeRound(null, {
      draft: row,
      source: 'draft',
      displayIndex: savedProjectionRows.length + index,
      otFactor: otGeometry.otFactor,
    }));

  const rounds = applyCenterBasedPlots([...savedProjectionRows, ...extraDraftRows]);
  const adjustmentTableRows = buildAdjustmentTableRows({
    rounds,
    mission,
    target,
    firingContext,
    otGeometry,
    gtGeometry,
    firingTables,
    computedData,
    initialChartRange,
    initialEvidence,
  });
  const adjustmentRowById = new Map(adjustmentTableRows.map((row) => [String(row.id), row]));
  const pointsBase = rounds
    .filter((round) => round.plot?.visible)
    .map((round) => {
      const adjustmentRow = adjustmentRowById.get(String(round.id));
      const gtlCorrection = adjustmentRow?.correction?.gtl || {};
      return {
        id: round.id,
        roundId: round.roundId,
        source: round.source,
        label: round.label,
        fireType: round.fireType,
        rightMeters: round.plot.rightMeters,
        alongMeters: round.plot.alongMeters,
        right: round.plot.rightMeters,
        along: round.plot.alongMeters,
        title: `นัด ${round.label}`,
        transition: round.plotTransition
          ? {
              ...round.plotTransition,
              gtlDirection: gtlCorrection.direction || null,
              gtlRange: gtlCorrection.range || null,
              directionFactor: gtlCorrection.directionFactor || null,
            }
          : null,
      };
    });
  const explosionPointsBase = buildExplosionPoints(mission, otGeometry.otFactor);

  const otlPointsBase = buildFramePoints(pointsBase, null, null);
  const otlExplosionBase = buildFramePoints(explosionPointsBase, null, null);
  const canBuildGtl = isFiniteValue(otGeometry.directionMils)
    && isFiniteValue(gtGeometry.directionMils);
  const gtlPointsBase = canBuildGtl
    ? buildFramePoints(pointsBase, gtGeometry.directionMils, otGeometry.directionMils)
    : [];
  const gtlExplosionBase = canBuildGtl
    ? buildFramePoints(explosionPointsBase, gtGeometry.directionMils, otGeometry.directionMils)
    : [];
  const framePoints = combinePointChecks(otlPointsBase, gtlPointsBase);
  const frameExplosionPoints = combinePointChecks(otlExplosionBase, gtlExplosionBase);
  const points = framePoints.otl;
  const explosionPoints = frameExplosionPoints.otl;

  return {
    missionId: mission?.id || null,
    scenarioId: mission?.scenarioId || scenario?.id || null,
    status: mission?.status || null,
    targetNumber: otGeometry.targetNumber,
    warningOrder: mission?.cff?.warningOrder || null,
    source: {
      savedRoundCount: savedRounds.length,
      draftRowCount: normalizedDraftRows.length,
      generatedAt: new Date().toISOString(),
    },
    observerTarget: otGeometry,
    gunTarget: gtGeometry,
    firingContext,
    firingSolutionContext: {
      weaponType: computedData?.weaponType || null,
      charge: computedData?.charge || null,
      curve: computedData?.curve ?? null,
      hasTableF: Boolean(getFiringTableByType(firingTables, 'F')),
      hasTableG: Boolean(getFiringTableByType(firingTables, 'G')),
      initialChartRange,
      initialEvidence,
    },
    board: {
      indexLabel: 'OT DIR',
      indexMils: otGeometry.directionMils,
      scaleMetersPerSquare: 20,
      target: target
        ? {
            label: target.label || 'T',
            easting: target.easting,
            northing: target.northing,
            along: 0,
            right: 0,
          }
        : null,
      frames: {
        otl: {
          key: 'otl',
          label: 'OTL',
          indexLabel: 'OTL',
          indexMils: otGeometry.directionMils,
          rangeMeters: otGeometry.distanceMeters,
          available: otGeometry.directionMils != null,
          target: target
            ? {
                label: target.label || 'T',
                easting: target.easting,
                northing: target.northing,
                along: 0,
                right: 0,
              }
            : null,
          points,
          explosionPoints,
        },
        gtl: {
          key: 'gtl',
          label: 'GTL',
          indexLabel: 'GTL',
          indexMils: gtGeometry.directionMils,
          rangeMeters: gtGeometry.distanceMeters,
          available: canBuildGtl && gtGeometry.available,
          target: target
            ? {
                label: target.label || 'T',
                easting: target.easting,
                northing: target.northing,
                along: 0,
                right: 0,
              }
            : null,
          points: framePoints.gtl,
          explosionPoints: frameExplosionPoints.gtl,
        },
      },
    },
    rounds,
    adjustmentTableRows,
    points,
    explosionPoints,
    warnings: [...new Set(warnings)],
  };
}

module.exports = {
  buildM17AdjustFiringProjection,
  roundHalfToEven,
  computeAzimuthMils,
  computeDistanceMeters,
};
