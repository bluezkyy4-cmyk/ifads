const { roundHalfToEven } = require('./m17AdjustFiring');

const MILS_PER_CIRCLE = 6400;
const MILS_PER_OCTANT = 800;

function finiteNumber(value) {
  if (value == null || value === '' || value === '—' || value === '-') return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function firstFinite(...values) {
  for (const value of values) {
    const numeric = finiteNumber(value);
    if (numeric != null) return numeric;
  }
  return null;
}

function jsonClone(value) {
  if (value == null) return value;
  return JSON.parse(JSON.stringify(value));
}

function normalizeMils(value) {
  const numeric = finiteNumber(value);
  if (numeric == null) return null;
  return ((numeric % MILS_PER_CIRCLE) + MILS_PER_CIRCLE) % MILS_PER_CIRCLE;
}

function aolOctant(value) {
  const normalized = normalizeMils(value);
  return normalized == null ? null : Math.floor(normalized / MILS_PER_OCTANT);
}

function formatLateralCorrectionThai(value) {
  const numeric = finiteNumber(value);
  const rounded = numeric == null ? null : roundHalfToEven(numeric, 1);
  if (rounded == null) return '—';
  if (rounded > 0) return `ซ้าย ${Math.abs(rounded)}`;
  if (rounded < 0) return `ขวา ${Math.abs(rounded)}`;
  return 'ตรง';
}

function formatTableFDriftThai(value) {
  const numeric = finiteNumber(value);
  const rounded = numeric == null ? null : roundHalfToEven(numeric, 1);
  if (rounded == null) return '—';
  if (rounded > 0) return `ขวา ${Math.abs(rounded)}`;
  if (rounded < 0) return `ซ้าย ${Math.abs(rounded)}`;
  return 'ตรง';
}

function parseLateralCorrection(value) {
  const numeric = finiteNumber(value);
  if (numeric != null) return numeric;
  const text = String(value || '').trim();
  if (text === 'ตรง') return 0;
  const match = text.match(/^(ซ้าย|ขวา|L|R|LEFT|RIGHT)\s*(-?\d+(?:\.\d+)?)$/i);
  if (!match) return null;
  const magnitude = Math.abs(Number(match[2]));
  const side = match[1].toUpperCase();
  return side === 'ซ้าย' || side === 'L' || side === 'LEFT' ? magnitude : -magnitude;
}

function computeBatteryMvv(gunMvvs, gunCount = null) {
  const source = Array.isArray(gunMvvs) ? gunMvvs : [];
  const configuredCount = Math.max(0, Number(gunCount) || 0);
  const count = configuredCount || source.length;
  if (!count) return null;

  const byGun = new Map(source.map((item, index) => [
    Number(item?.gun) || index + 1,
    item,
  ]));
  const configuredGunNumbers = [...byGun.keys()]
    .filter((gun) => Number.isInteger(gun) && gun > 0)
    .sort((left, right) => left - right);
  const gunNumbers = configuredGunNumbers.length === count
    ? configuredGunNumbers
    : Array.from({ length: count }, (_, index) => index + 1);
  const total = gunNumbers.reduce((sum, gun) => {
    const row = byGun.get(gun);
    const value = row && typeof row === 'object' ? row.mvv : row;
    return sum + (finiteNumber(value) ?? 0);
  }, 0);
  return total / count;
}

function rowsForCurve(rows, curve) {
  const source = (Array.isArray(rows) ? rows : [])
    .filter((row) => finiteNumber(row?.range) != null);
  const key = String(curve ?? '0');
  const matching = source.filter((row) => String(row?.curve ?? '0') === key);
  return matching.length ? matching : source;
}

function interpolateByField(rows, field, targetValue) {
  const target = finiteNumber(targetValue);
  if (target == null) return null;
  const sorted = (Array.isArray(rows) ? rows : [])
    .filter((row) => finiteNumber(row?.[field]) != null)
    .sort((left, right) => Number(left[field]) - Number(right[field]));
  if (!sorted.length) return null;
  const minimum = Number(sorted[0][field]);
  const maximum = Number(sorted[sorted.length - 1][field]);
  if (target < minimum || target > maximum) return null;

  const exact = sorted.find((row) => Number(row[field]) === target);
  if (exact) return { ...exact, [field]: target };

  for (let index = 0; index < sorted.length - 1; index += 1) {
    const lower = sorted[index];
    const upper = sorted[index + 1];
    const lowerKey = Number(lower[field]);
    const upperKey = Number(upper[field]);
    if (lowerKey > target || upperKey < target) continue;
    if (lowerKey === upperKey) return { ...lower, [field]: target };
    const ratio = (target - lowerKey) / (upperKey - lowerKey);
    const result = { [field]: target };
    new Set([...Object.keys(lower), ...Object.keys(upper)]).forEach((key) => {
      if (key === field) return;
      const lowerValue = finiteNumber(lower[key]);
      const upperValue = finiteNumber(upper[key]);
      result[key] = lowerValue != null && upperValue != null
        ? lowerValue + (ratio * (upperValue - lowerValue))
        : (ratio < 0.5 ? lower[key] : upper[key]);
    });
    return result;
  }
  return null;
}

function interpolateNonZeroRangeField(rows, range, field) {
  const target = finiteNumber(range);
  if (target == null) return null;
  const usable = (Array.isArray(rows) ? rows : [])
    .filter((row) => finiteNumber(row?.range) != null && finiteNumber(row?.[field]) != null && Number(row[field]) !== 0)
    .sort((left, right) => Number(left.range) - Number(right.range));
  if (!usable.length || target < Number(usable[0].range) || target > Number(usable[usable.length - 1].range)) return null;
  const row = interpolateByField(usable, 'range', target);
  return finiteNumber(row?.[field]);
}

function formatUnitName(unit) {
  return String(unit?.unitName || unit?.shortName || unit?.callSign || unit?.id || '').trim();
}

function firstPresent(...values) {
  return values.find((value) => value != null && value !== '');
}

function transferError(message, code = 'REGISTRATION_TRANSFER_INVALID') {
  const error = new Error(message);
  error.code = code;
  return error;
}

function formatChargeLabel(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  return /^CHG\b/i.test(text) ? text.toUpperCase() : `CHG ${text}`;
}

function buildTransferredGftLabel({ unit, charge, range, elevation, fuze, time }) {
  const fuzeText = String(fuze || '').trim().toUpperCase();
  return [
    formatUnitName(unit),
    formatChargeLabel(charge),
    range == null ? null : `RG ${roundHalfToEven(range, 10)}`,
    `EL ${elevation == null ? '—' : roundHalfToEven(elevation, 1)}`,
    fuzeText && fuzeText !== 'QUICK'
      ? `TI ${time == null ? '—' : roundHalfToEven(time, 0.1).toFixed(1)}`
      : null,
  ].filter(Boolean).join(' ');
}

function buildRegistrationTransferPreview({ sourceCorrection, sourceUnit, destinationUnit, tableRows }) {
  if (!sourceCorrection || sourceCorrection.transferredFromCorrectionId) {
    throw transferError('ถ่ายทอดได้เฉพาะ Precision Registration ต้นฉบับเท่านั้น', 'REGISTRATION_TRANSFER_SOURCE_INVALID');
  }
  if (!sourceUnit || !destinationUnit || String(sourceUnit.id) === String(destinationUnit.id)) {
    throw transferError('เลือกหน่วยยิงปลายทางอื่นจากหน่วยต้นทาง');
  }

  const sourceData = sourceCorrection.data || {};
  const sourceDhdRange = firstFinite(sourceData?.dhd?.range, sourceData?.snapshot?.diagramData?.dhd?.range);
  const sourceDhdTi = firstFinite(sourceData?.dhd?.ti, sourceData?.dhd?.fs, sourceData?.snapshot?.diagramData?.dhd?.ti);
  const sourceDhdElevation = firstFinite(
    sourceData?.dhd?.el,
    sourceData?.snapshot?.diagramData?.dhd?.el,
  );
  const sourceTiAtElevation = firstFinite(
    sourceData?.lazyZ?.tiAtAdjEl,
    sourceData?.snapshot?.diagramData?.lazyZ?.tiAtAdjEl,
  );
  const sourceDriftAtElevation = firstFinite(
    sourceData?.lazyZ?.driftAtAdjEl,
    sourceData?.snapshot?.diagramData?.lazyZ?.driftAtAdjEl,
  );
  const sourceRangeK = firstFinite(
    sourceData?.factors?.rk,
    sourceData?.lazyZ?.rangeKLabel,
    sourceData?.snapshot?.factors?.rk,
  );
  const sourceRangeAtElevation = firstFinite(
    sourceData?.lazyZ?.rangeAtAdjEl,
    sourceData?.snapshot?.diagramData?.lazyZ?.rangeAtAdjEl,
  );
  const sourceTotalRangeCorrection = firstFinite(
    sourceData?.lazyZ?.totalRangeCorrection,
    sourceData?.factors?.totalRangeCorrection,
    sourceData?.snapshot?.diagramData?.lazyZ?.totalRangeCorrection,
  );
  const sourceTotalFuzeCorrection = firstFinite(
    sourceData?.lazyZ?.totalFuzeCorrection,
    sourceData?.factors?.totalFuzeCorrection,
    sourceData?.snapshot?.diagramData?.lazyZ?.totalFuzeCorrection,
  );
  const sourceTimeK = firstFinite(
    sourceData?.factors?.tk,
    sourceData?.lazyZ?.timeKLabel,
    sourceData?.snapshot?.factors?.tk,
    sourceDhdTi != null && sourceTiAtElevation > 0
      ? sourceDhdTi / sourceTiAtElevation
      : null,
  );
  const sourceTotalDeflection = firstFinite(
    sourceData?.lazyZ?.totalDeflectionCorrection,
    sourceData?.factors?.totalDeflectionCorrection,
    sourceData?.snapshot?.diagramData?.lazyZ?.totalDeflectionCorrection,
  ) ?? parseLateralCorrection(
    sourceData?.lazyZ?.totalDeflectionLabel
      || sourceData?.factors?.totalDeflectionCorrection
      || sourceData?.snapshot?.diagramData?.lazyZ?.totalDeflectionLabel,
  );
  if ([
    sourceDhdRange,
    sourceDhdTi,
    sourceDhdElevation,
    sourceTiAtElevation,
    sourceDriftAtElevation,
    sourceRangeK,
    sourceTotalDeflection,
  ].some((value) => value == null)) {
    throw transferError('หลักฐานต้นทางไม่มี DHD RG, DHD ELEV, DHD TI, TI @ ELEV, Drift, RK หรือ Total DF ครบ');
  }
  if (sourceDhdRange <= 0 || sourceDhdTi <= 0 || sourceTiAtElevation <= 0 || sourceRangeK <= 0) {
    throw transferError('ค่าหลักฐานต้นทางไม่ถูกต้อง');
  }

  const curve = String(sourceCorrection.curve ?? sourceData?.firingConditions?.curve ?? '0');
  const rows = rowsForCurve(tableRows, curve);
  const rangeMinimum = rows.length ? Math.min(...rows.map((row) => Number(row.range))) : null;
  const rangeMaximum = rows.length ? Math.max(...rows.map((row) => Number(row.range))) : null;
  if (!rows.length || sourceDhdRange < rangeMinimum || sourceDhdRange > rangeMaximum) {
    throw transferError('ระยะ DHD ต้นทางอยู่นอกขอบเขต Table F', 'REGISTRATION_TRANSFER_TABLE_RANGE');
  }

  const sourceAverageMvv = firstFinite(
    sourceData?.firingConditions?.batteryMvv,
    sourceData?.snapshot?.firingConditions?.batteryMvv,
    computeBatteryMvv(sourceUnit.gunMvvs, sourceUnit.gunCount),
  );
  const destinationAverageMvv = computeBatteryMvv(destinationUnit.gunMvvs, destinationUnit.gunCount);
  if (sourceAverageMvv == null || destinationAverageMvv == null) {
    throw transferError('ไม่มีค่า ตร.เฉลี่ย ของหน่วยต้นทางหรือปลายทาง');
  }

  const rawDeltaMvv = destinationAverageMvv - sourceAverageMvv;
  const deltaMvv = roundHalfToEven(rawDeltaMvv, 0.01);
  const tableColumn = rawDeltaMvv < 0 ? 'col10_mv_decrease' : rawDeltaMvv > 0 ? 'col11_mv_increase' : null;
  const tableColumnLabel = rawDeltaMvv < 0 ? 'Table F Col 10' : rawDeltaMvv > 0 ? 'Table F Col 11' : 'ไม่ใช้ตัวแก้ ตร.';
  const rawFactor = tableColumn ? interpolateNonZeroRangeField(rows, sourceDhdRange, tableColumn) : 0;
  if (tableColumn && rawFactor == null) {
    throw transferError(`${tableColumnLabel} ไม่มีค่าที่ระยะ ${sourceDhdRange}`, 'REGISTRATION_TRANSFER_TABLE_FACTOR');
  }
  // Table F owns the direction of the range correction. Delta MVV selects the
  // decrease/increase column; its magnitude is then multiplied by the signed
  // factor from that column. Do not discard the table sign and recreate it by
  // subtracting a negative result in the next step.
  const tableFactor = roundHalfToEven(rawFactor || 0, 0.001);
  // Keep full interpolation and MVV precision until the doctrinal 10 m checkpoint.
  const mvvRangeEffect = roundHalfToEven(Math.abs(rawDeltaMvv) * (rawFactor || 0), 10);
  const rangeAfterMvv = roundHalfToEven(sourceDhdRange + mvvRangeEffect, 10);
  const destinationLazyZ = roundHalfToEven(rangeAfterMvv * sourceRangeK, 10);
  const destinationRangeK = roundHalfToEven(destinationLazyZ / sourceDhdRange, 0.001);
  // RG in the transferred UCARET/GFT identity remains the source CHT RG.
  // The derived Lazy Z is only used to calculate the new RK and, when the
  // source charge table contains it, the transferred setting elevation.
  const rangeRow = interpolateByField(rows, 'range', destinationLazyZ);
  const rawDestinationElevation = finiteNumber(rangeRow?.elevation_mils);
  const destinationElevation = rawDestinationElevation == null
    ? null
    : roundHalfToEven(rawDestinationElevation, 1);
  const destinationElevationAvailable = destinationElevation != null;
  // TI @ ELEV belongs to the elevation represented by the destination Lazy Z.
  // It must be read from Table F again; copying the source TI would make the
  // destination diagram and the persisted TK disagree with its own elevation.
  // Use the unrounded interpolated elevation so display rounding never feeds
  // back into the firing-table calculation.
  const destinationElevationRow = rawDestinationElevation == null
    ? null
    : interpolateByField(rows, 'elevation_mils', rawDestinationElevation);
  const destinationTi = roundHalfToEven(destinationElevationRow?.fuze_setting_graze, 0.1);
  const destinationDrift = roundHalfToEven(destinationElevationRow?.drift_mils, 1);
  // Transfer the source evidence factor, not the source DHD time. The
  // destination DHD TI is the destination Table F time corrected by the
  // source TK, which preserves the registered time relationship at the new
  // elevation without inventing a new K factor from stale source evidence.
  const destinationTimeK = roundHalfToEven(sourceTimeK, 0.001);
  const destinationDhdTi = destinationTi == null
    ? null
    : roundHalfToEven(destinationTi * destinationTimeK, 0.1);
  const destinationTotalFuzeCorrection = destinationDhdTi == null
    ? null
    : roundHalfToEven(destinationDhdTi - destinationTi, 0.1);
  // DK is reconstructed at the destination elevation. Total DF remains the
  // registered evidence; only the standard Table F drift changes.
  const destinationDk = destinationDrift == null
    ? null
    : roundHalfToEven(sourceTotalDeflection - destinationDrift, 1);
  const sourceDiagramRange = sourceRangeAtElevation
    ?? roundHalfToEven(sourceDhdRange * sourceRangeK, 10);
  const sourceDiagramRangeCorrection = sourceTotalRangeCorrection
    ?? roundHalfToEven(sourceDiagramRange - sourceDhdRange, 10);
  const sourceDiagramFuzeCorrection = sourceTotalFuzeCorrection
    ?? roundHalfToEven(sourceDhdTi - sourceTiAtElevation, 0.1);
  const sourceDkEvidence = sourceData?.lazyZ?.gftDeflectionCorrection
    ?? sourceData?.factors?.dk
    ?? sourceData?.lazyZ?.gftDeflectionLabel
    ?? sourceData?.snapshot?.diagramData?.lazyZ?.gftDeflectionCorrection
    ?? sourceData?.snapshot?.factors?.dk;
  const sourceDk = firstFinite(
    sourceData?.lazyZ?.gftDeflectionCorrection,
    sourceData?.factors?.dk,
    sourceData?.snapshot?.diagramData?.lazyZ?.gftDeflectionCorrection,
    sourceData?.snapshot?.factors?.dk,
  ) ?? parseLateralCorrection(sourceDkEvidence) ?? destinationDk;
  const sourceDkLabel = formatLateralCorrectionThai(sourceDk);
  const charge = sourceCorrection.charge || sourceData?.firingConditions?.charge || null;
  const fuze = sourceCorrection.fuze || sourceData?.firingConditions?.fuze || null;
  const sourceGftLabel = buildTransferredGftLabel({
    unit: sourceUnit,
    charge,
    range: sourceDhdRange,
    elevation: sourceDhdElevation,
    fuze,
    time: sourceDhdTi,
  });
  const destinationGftLabel = buildTransferredGftLabel({
    unit: destinationUnit,
    charge,
    range: sourceDhdRange,
    elevation: destinationElevation,
    fuze,
    time: destinationDhdTi,
  });

  return {
    sourceCorrectionId: sourceCorrection.id,
    sourceMissionId: sourceCorrection.sourceMissionId || null,
    sourceUnit: { id: sourceUnit.id, label: formatUnitName(sourceUnit), averageMvv: roundHalfToEven(sourceAverageMvv, 0.01) },
    destinationUnit: { id: destinationUnit.id, label: formatUnitName(destinationUnit), averageMvv: roundHalfToEven(destinationAverageMvv, 0.01) },
    targetNumber: sourceData?.source?.targetNumber || sourceData?.snapshot?.source?.targetNumber || null,
    dtg: sourceData?.registration?.dtg || sourceData?.snapshot?.registration?.dtg || sourceCorrection.createdAt || null,
    weaponType: sourceCorrection.weaponType || sourceData?.firingConditions?.weaponType || null,
    charge,
    curve,
    projectile: sourceCorrection.projectile || sourceData?.firingConditions?.projectile || null,
    fuze,
    calculationBasis: 'SOURCE_EVIDENCE',
    sourceGftLabel,
    destinationGftLabel,
    sourceDhdRange,
    sourceDhdTi,
    sourceDhdElevation,
    sourceTiAtElevation,
    sourceDriftAtElevation,
    sourceRangeK,
    sourceRangeAtElevation: sourceDiagramRange,
    sourceTotalRangeCorrection: sourceDiagramRangeCorrection,
    sourceTotalFuzeCorrection: sourceDiagramFuzeCorrection,
    sourceTimeK: roundHalfToEven(sourceTimeK, 0.001),
    sourceDk,
    sourceDkLabel,
    sourceTotalDeflection,
    sourceTotalDeflectionLabel: formatLateralCorrectionThai(sourceTotalDeflection),
    deltaMvv,
    tableColumn,
    tableColumnLabel,
    tableFactor,
    mvvRangeEffect,
    rangeAfterMvv,
    destinationLazyZ,
    destinationElevation,
    destinationElevationAvailable,
    destinationTi,
    destinationDhdTi,
    destinationRangeK,
    destinationTimeK,
    destinationDrift,
    destinationDriftLabel: formatTableFDriftThai(destinationDrift),
    destinationDk,
    destinationDkLabel: formatLateralCorrectionThai(destinationDk),
    destinationTotalRangeCorrection: roundHalfToEven(destinationLazyZ - sourceDhdRange, 10),
    destinationTotalFuzeCorrection,
    sourceDiagramData: {
      dhd: {
        range: sourceDhdRange,
        el: sourceDhdElevation,
        ti: sourceDhdTi,
      },
      lazyZ: {
        rangeAtAdjEl: sourceDiagramRange,
        tiAtAdjEl: sourceTiAtElevation,
        totalRangeCorrection: sourceDiagramRangeCorrection,
        totalFuzeCorrection: sourceDiagramFuzeCorrection,
      },
    },
    destinationDiagramData: {
      dhd: {
        range: sourceDhdRange,
        el: destinationElevation,
        ti: destinationDhdTi,
      },
      lazyZ: {
        rangeAtAdjEl: destinationLazyZ,
        tiAtAdjEl: destinationTi,
        totalRangeCorrection: roundHalfToEven(destinationLazyZ - sourceDhdRange, 10),
        totalFuzeCorrection: destinationTotalFuzeCorrection,
      },
    },
    sourceFactors: {
      rk: roundHalfToEven(sourceRangeK, 0.001),
      tk: roundHalfToEven(sourceTimeK, 0.001),
      dk: sourceDk,
      dkLabel: sourceDkLabel,
    },
    destinationFactors: {
      rk: destinationRangeK,
      tk: destinationTimeK,
      dk: destinationDk,
      dkLabel: formatLateralCorrectionThai(destinationDk),
    },
    tableRange: { minimum: rangeMinimum, maximum: rangeMaximum },
  };
}

function replaceSnapshotInput(inputs, label, value) {
  return (Array.isArray(inputs) ? inputs : []).map((row) => (
    Array.isArray(row) && row[0] === label ? [row[0], value, row[2] ?? null] : row
  ));
}

function applyTransferredCorrectionIdentity(data, destinationUnit) {
  const next = jsonClone(data || {});
  const existingIdentity = next.correctionIdentity
    || next.snapshot?.correctionIdentity
    || {};
  const destinationLabel = formatUnitName(destinationUnit);
  const charge = firstPresent(
    next.firingConditions?.charge,
    existingIdentity?.formation?.charge,
    existingIdentity?.ucaret?.charge
  );
  const fuze = firstPresent(
    next.firingConditions?.fuze,
    existingIdentity?.formation?.fuze
  );
  const range = firstFinite(next.dhd?.range, next.snapshot?.diagramData?.dhd?.range);
  const elevation = firstFinite(next.dhd?.el, next.snapshot?.diagramData?.dhd?.el);
  const time = firstFinite(next.dhd?.ti, next.dhd?.fs, next.snapshot?.diagramData?.dhd?.ti);
  const destinationDisplayName = firstPresent(
    next.registration?.gftLabel,
    next.transfer?.destinationGftLabel,
    buildTransferredGftLabel({
      unit: destinationUnit,
      charge,
      range,
      elevation,
      fuze,
      time,
    })
  );
  const normalizedCharge = charge ? formatChargeLabel(charge) : null;
  const normalizedFuze = String(fuze || '').trim().toUpperCase();
  const identity = {
    ...existingIdentity,
    displayName: destinationDisplayName || null,
    sourceType: existingIdentity.sourceType || 'registration',
    formation: {
      ...(existingIdentity.formation || {}),
      firingUnitId: destinationUnit?.id || null,
      unitName: destinationLabel || null,
      weaponType: firstPresent(next.firingConditions?.weaponType, existingIdentity?.formation?.weaponType) || null,
      charge: firstPresent(next.firingConditions?.charge, existingIdentity?.formation?.charge) || null,
      curve: firstPresent(next.firingConditions?.curve, existingIdentity?.formation?.curve) == null
        ? null
        : String(firstPresent(next.firingConditions?.curve, existingIdentity?.formation?.curve)),
      projectile: firstPresent(next.firingConditions?.projectile, existingIdentity?.formation?.projectile) || null,
      fuze: firstPresent(next.firingConditions?.fuze, existingIdentity?.formation?.fuze) || null,
    },
    source: {
      ...(existingIdentity.source || {}),
    },
    ucaret: {
      ...(existingIdentity.ucaret || {}),
      unit: destinationLabel || null,
      charge: normalizedCharge,
      range: range == null ? null : String(roundHalfToEven(range, 10)),
      elevation: elevation == null ? null : String(roundHalfToEven(elevation, 1)),
      time: normalizedFuze === 'QUICK' || time == null
        ? null
        : roundHalfToEven(time, 0.1).toFixed(1),
    },
  };

  next.correctionIdentity = identity;
  if (next.snapshot && typeof next.snapshot === 'object') {
    next.snapshot.correctionIdentity = jsonClone(identity);
  }
  return next;
}

function buildTransferredCorrectionData({ sourceCorrection, destinationUnit, preview, transferredAt }) {
  const sourceData = jsonClone(sourceCorrection.data || {});
  const nextLazyZ = {
    ...(sourceData.lazyZ || {}),
    rangeAtAdjEl: preview.destinationLazyZ,
    tiAtAdjEl: preview.destinationTi,
    driftAtAdjEl: preview.destinationDrift,
    totalRangeCorrection: preview.destinationTotalRangeCorrection,
    totalFuzeCorrection: preview.destinationTotalFuzeCorrection,
    totalDeflectionCorrection: preview.sourceTotalDeflection,
    totalDeflectionLabel: preview.sourceTotalDeflectionLabel,
    gftDeflectionCorrection: preview.destinationDk,
    gftDeflectionLabel: preview.destinationDkLabel,
    rangeKLabel: preview.destinationRangeK.toFixed(3),
    timeKLabel: preview.destinationTimeK.toFixed(3),
  };
  const nextDhd = {
    ...(sourceData.dhd || {}),
    el: preview.destinationElevation,
    ti: preview.destinationDhdTi,
    fs: preview.destinationDhdTi,
  };
  const nextFactors = {
    ...(sourceData.factors || {}),
    rk: preview.destinationRangeK.toFixed(3),
    tk: preview.destinationTimeK.toFixed(3),
    dk: preview.destinationDkLabel,
    gftDeflectionCorrection: preview.destinationDkLabel,
    totalDeflectionCorrection: preview.sourceTotalDeflectionLabel,
    totalRangeCorrection: preview.destinationTotalRangeCorrection,
    totalFuzeCorrection: preview.destinationTotalFuzeCorrection,
  };
  const destinationLabel = formatUnitName(destinationUnit);
  const nextFiringConditions = {
    ...(sourceData.firingConditions || {}),
    firingUnitId: destinationUnit.id,
    firingUnitCallSign: destinationLabel,
    batteryMvv: preview.destinationUnit.averageMvv,
  };
  const snapshot = jsonClone(sourceData.snapshot || {});
  snapshot.registration = {
    ...(snapshot.registration || sourceData.registration || {}),
    transferredAt,
  };
  snapshot.firingConditions = nextFiringConditions;
  snapshot.factors = nextFactors;
  snapshot.diagramData = {
    ...(snapshot.diagramData || {}),
    shd: jsonClone(sourceData.shd || snapshot.diagramData?.shd || {}),
    dhd: nextDhd,
    lazyZ: nextLazyZ,
  };
  snapshot.inputs = replaceSnapshotInput(snapshot.inputs, 'DHD ELEV', preview.destinationElevation);
  snapshot.inputs = replaceSnapshotInput(snapshot.inputs, 'RG @ ELEV', preview.destinationLazyZ);
  snapshot.inputs = replaceSnapshotInput(snapshot.inputs, 'DHD TI', preview.destinationDhdTi);
  snapshot.inputs = replaceSnapshotInput(snapshot.inputs, 'TI @ ELEV', preview.destinationTi);
  delete snapshot.diagramSvg;

  const transferredData = {
    ...sourceData,
    version: Math.max(2, Number(sourceData.version) || 1),
    registration: {
      ...(sourceData.registration || {}),
      transferredAt,
      gftLabel: preview.destinationGftLabel,
    },
    firingConditions: nextFiringConditions,
    dhd: nextDhd,
    lazyZ: nextLazyZ,
    factors: nextFactors,
    snapshot,
    transfer: {
      sourceCorrectionId: sourceCorrection.id,
      transferredAt,
      calculationBasis: preview.calculationBasis,
      sourceUnit: preview.sourceUnit,
      destinationUnit: preview.destinationUnit,
      sourceDhdRange: preview.sourceDhdRange,
      sourceDhdTi: preview.sourceDhdTi,
      sourceDhdElevation: preview.sourceDhdElevation,
      sourceTiAtElevation: preview.sourceTiAtElevation,
      sourceDriftAtElevation: preview.sourceDriftAtElevation,
      sourceRangeK: preview.sourceRangeK,
      sourceTotalDeflection: preview.sourceTotalDeflection,
      deltaMvv: preview.deltaMvv,
      tableColumn: preview.tableColumn,
      tableColumnLabel: preview.tableColumnLabel,
      tableFactor: preview.tableFactor,
      mvvRangeEffect: preview.mvvRangeEffect,
      rangeAfterMvv: preview.rangeAfterMvv,
      destinationLazyZ: preview.destinationLazyZ,
      destinationElevation: preview.destinationElevation,
      destinationElevationAvailable: preview.destinationElevationAvailable,
      destinationTi: preview.destinationTi,
      destinationDhdTi: preview.destinationDhdTi,
      destinationDrift: preview.destinationDrift,
      destinationDk: preview.destinationDk,
      destinationTotalFuzeCorrection: preview.destinationTotalFuzeCorrection,
      sourceGftLabel: preview.sourceGftLabel,
      destinationGftLabel: preview.destinationGftLabel,
    },
  };
  return applyTransferredCorrectionIdentity(transferredData, destinationUnit);
}

module.exports = {
  aolOctant,
  buildRegistrationTransferPreview,
  buildTransferredCorrectionData,
  applyTransferredCorrectionIdentity,
  computeBatteryMvv,
  formatLateralCorrectionThai,
  interpolateByField,
  interpolateNonZeroRangeField,
  parseLateralCorrection,
};
