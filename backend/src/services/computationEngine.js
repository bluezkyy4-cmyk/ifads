'use strict';

/**
 * Full Concurrent Met computation engine
 * Based on TC 3-09.81 Chapters 7, 8, 9, 11
 *
 * All angles in mils (6400 per circle)
 * All ranges in meters
 * All altitudes in meters
 */

// Interpolate a value from a Table F data array given a range
function interpolateTableF(tableData, chartRange) {
  if (!tableData || tableData.length === 0) throw new Error('Firing table has no data');

  const sorted = [...tableData].sort((a, b) => a.range - b.range);
  const minR = sorted[0].range;
  const maxR = sorted[sorted.length - 1].range;

  if (chartRange < minR || chartRange > maxR) {
    throw new Error(`Range ${chartRange}m out of firing table bounds [${minR}-${maxR}]`);
  }

  // Find bracket
  let lo = sorted[0], hi = sorted[sorted.length - 1];
  for (let i = 0; i < sorted.length - 1; i++) {
    if (sorted[i].range <= chartRange && sorted[i + 1].range >= chartRange) {
      lo = sorted[i];
      hi = sorted[i + 1];
      break;
    }
  }

  if (lo.range === hi.range) return { ...lo };

  const t = (chartRange - lo.range) / (hi.range - lo.range);
  const interp = (key) => {
    const lv = lo[key] ?? 0;
    const hv = hi[key] ?? 0;
    return lv + t * (hv - lv);
  };

  return {
    range: chartRange,
    elevation_mils: interp('elevation_mils'),
    tof_sec: interp('tof_sec'),
    fork: interp('fork'),
    delta_range_per_mil: interp('delta_range_per_mil'),
    fuze_setting_graze: interp('fuze_setting_graze'),
    delta_fs_per_10m_hob: interp('delta_fs_per_10m_hob'),
    drift_mils: interp('drift_mils'),
    col9_crosswind: interp('col9_crosswind'),
    col10_mv_decrease: interp('col10_mv_decrease'),
    col11_mv_increase: interp('col11_mv_increase'),
    col12_headwind: interp('col12_headwind'),
    col13_tailwind: interp('col13_tailwind'),
    col14_temp_decrease: interp('col14_temp_decrease'),
    col15_temp_increase: interp('col15_temp_increase'),
    col16_density_decrease: interp('col16_density_decrease'),
    col17_density_increase: interp('col17_density_increase'),
    col18_weight_decrease: interp('col18_weight_decrease'),
    col19_weight_increase: interp('col19_weight_increase'),
  };
}

function interpolateNonZeroTableFField(tableData, chartRange, field) {
  const row = interpolateTableF(tableData, chartRange);
  const directValue = Number(row?.[field]);
  if (Number.isFinite(directValue) && directValue !== 0) return directValue;

  const usable = [...(tableData || [])]
    .filter((entry) => Number.isFinite(Number(entry.range)) && Number.isFinite(Number(entry[field])) && Number(entry[field]) !== 0)
    .sort((a, b) => Number(a.range) - Number(b.range));
  if (usable.length === 0) return directValue;

  const target = Number(chartRange);
  let lo = usable[0];
  let hi = usable[usable.length - 1];
  for (let i = 0; i < usable.length - 1; i += 1) {
    if (Number(usable[i].range) <= target && Number(usable[i + 1].range) >= target) {
      lo = usable[i];
      hi = usable[i + 1];
      break;
    }
  }

  if (target < Number(usable[0].range)) {
    lo = usable[0];
    hi = usable[1] || usable[0];
  } else if (target > Number(usable[usable.length - 1].range)) {
    lo = usable[usable.length - 2] || usable[usable.length - 1];
    hi = usable[usable.length - 1];
  }

  if (Number(lo.range) === Number(hi.range)) return Number(lo[field]);
  const t = (target - Number(lo.range)) / (Number(hi.range) - Number(lo.range));
  return Number(lo[field]) + t * (Number(hi[field]) - Number(lo[field]));
}

/**
 * Table C: Wind direction → crosswind & range wind components (% of 1 knot)
 * chartWindDir = angle from direction of fire to wind direction (0-6400 mils)
 */
function tableC(chartWindDirMils) {
  // Normalize to 0-6400
  let d = ((chartWindDirMils % 6400) + 6400) % 6400;
  // Convert to degrees for trig (6400 mils = 360 deg)
  const deg = (d / 6400) * 360;
  const rad = (deg * Math.PI) / 180;
  const crosswind = Math.abs(Math.sin(rad));  // perpendicular component
  const rangeWind = Math.cos(rad);             // along-range component (+ = headwind)
  return { crosswind, rangeWind };
}

/**
 * Compute angle of site/site base (mils) = (VI / chartRange) * 1000 * 1.0186
 * VI = target altitude - gun altitude (positive = target above gun)
 */
function computeSite(targetAlt, gunAlt, chartRange) {
  const vi = targetAlt - gunAlt;
  if (chartRange === 0) return 0;
  return (vi / chartRange) * 1000 * 1.0186;
}

function normalizeMils(value) {
  if (!Number.isFinite(Number(value))) return null;
  return ((Math.round(Number(value)) % 6400) + 6400) % 6400;
}

function firstFinite(...values) {
  return values.find((value) => value != null && value !== '' && Number.isFinite(Number(value)));
}

/**
 * Compute chart range and chart deflection from grid coordinates
 * Gun position (gpE, gpN), Target (tgtE, tgtN), azimuth of lay (mils)
 *
 * Returns { chartRange, chartDeflection, otAzimuth }
 */
function computeChartData({ gpEasting, gpNorthing, tgtEasting, tgtNorthing, azimuthOfLay, baseDeflection = 3200 }) {
  const dE = tgtEasting - gpEasting;
  const dN = tgtNorthing - gpNorthing;

  const chartRange = Math.sqrt(dE * dE + dN * dN);

  // Grid azimuth gun→target (mils, measured from grid North clockwise)
  let gridAz = Math.atan2(dE, dN) * (6400 / (2 * Math.PI));
  if (gridAz < 0) gridAz += 6400;
  const gridAzimuth = normalizeMils(gridAz);
  const effectiveAol = normalizeMils(firstFinite(azimuthOfLay, gridAzimuth));

  // Chart deflection: base deflection + (azimuthOfLay - GTL)
  // LARS rule: deflection = base deflection + (azimuthOfLay - target azimuth)
  const effectiveBaseDeflection = normalizeMils(firstFinite(baseDeflection, 3200));
  let chartDeflection = effectiveBaseDeflection + (effectiveAol - gridAzimuth);
  chartDeflection = ((chartDeflection % 6400) + 6400) % 6400;

  return {
    chartRange: Math.round(chartRange),
    chartDeflection: Math.round(chartDeflection),
    gridAzimuth,
  };
}

/**
 * Compute Angle T (mils)
 * OT azimuth (gun→observer direction from observer perspective, i.e., observer→target azimuth)
 * GT azimuth (gun→target)
 */
function computeAngleT(otAzimuthMils, gtAzimuthMils) {
  let angleT = Math.abs(otAzimuthMils - gtAzimuthMils);
  if (angleT > 3200) angleT = 6400 - angleT;
  return Math.round(angleT / 100) * 100; // round to nearest 100 mils
}

/**
 * Main concurrent met computation
 *
 * @param {object} params
 * @param {number} params.chartRange - meters
 * @param {number} params.chartDeflection - mils
 * @param {number} params.targetAltitude - meters
 * @param {number} params.gunAltitude - meters
 * @param {object} params.met - met message fields
 * @param {number} params.met.windSpeed - knots
 * @param {number} params.met.windDirectionMils - direction wind is COMING FROM, relative to direction of fire (chart wind dir)
 * @param {number} params.met.airTempPercent - % of standard (100 = standard)
 * @param {number} params.met.airDensityPercent - % of standard (100 = standard)
 * @param {number} params.met.propellantTempF - propellant temp in °F
 * @param {number} params.met.mvVariationMps - muzzle velocity variation (m/s, + = above standard)
 * @param {number} params.met.projectileWeightSquares - projectile weight squares deviation
 * @param {Array}  params.tableData - Firing Table F rows
 * @param {string} params.fuzeType - 'QUICK' | 'VT' | 'TIME' | 'PROX'
 * @param {number} [params.hotAltM] - height of target above standard HOB (20m for TIME fuze)
 *
 * @returns {object} full computation result with steps
 */
function computeConcurrentMet(params) {
  const {
    chartRange,
    chartDeflection,
    targetAltitude,
    gunAltitude,
    met,
    tableData,
    fuzeType = 'QUICK',
  } = params;

  const steps = [];

  // Step 1: Table F lookup
  const tfRow = interpolateTableF(tableData, chartRange);
  steps.push({
    step: 1,
    label: 'Table F Lookup',
    labelTh: 'ค้นตาราง F',
    input: { chartRange },
    output: {
      elevation_mils: Math.round(tfRow.elevation_mils),
      tof_sec: Math.round(tfRow.tof_sec * 10) / 10,
      fork: Math.round(tfRow.fork),
      drift_mils: Math.round(tfRow.drift_mils),
      delta_range_per_mil: tfRow.delta_range_per_mil,
    },
  });

  const baseElevation = tfRow.elevation_mils;

  // Step 2: Site
  const site = computeSite(targetAltitude, gunAltitude, chartRange);
  const groundSite = Math.round(site);
  steps.push({
    step: 2,
    label: 'Site Computation',
    labelTh: 'คำนวณ Site',
    formula: 'Site = ((Target Alt - Gun Alt) / Chart Range) × 1000 × 1.0186',
    input: { targetAltitude, gunAltitude, chartRange },
    output: { vi: targetAltitude - gunAltitude, site: groundSite },
  });

  // Step 3: HOB correction for TIME fuze
  let hobCorr = 0;
  if (fuzeType === 'TIME' || fuzeType === 'PROX') {
    hobCorr = Math.round((20 * 1000) / chartRange); // 20/R in mils
    steps.push({
      step: 3,
      label: 'HOB Correction (Time Fuze)',
      labelTh: 'แก้ HOB (ลูกระเบิดอากาศ)',
      formula: 'HOB Corr = 20 × 1000 / Chart Range',
      input: { chartRange },
      output: { hobCorr },
    });
  }

  const totalSite = groundSite + hobCorr;

  // Step 4: Wind components (Table C)
  const windDir = met.windDirectionMils ?? 0;
  const windSpeed = met.windSpeed ?? 0;
  const { crosswind: cwComp, rangeWind: rwComp } = tableC(windDir);
  const crosswindMils = Math.round(cwComp * windSpeed * (tfRow.col9_crosswind ?? 0) * 10) / 10;
  const rangeWindCorr = rwComp > 0
    ? Math.round(rwComp * windSpeed * (tfRow.col12_headwind ?? 0))
    : Math.round(Math.abs(rwComp) * windSpeed * (tfRow.col13_tailwind ?? 0));
  steps.push({
    step: 4,
    label: 'Wind Corrections (Table C)',
    labelTh: 'แก้ลม (ตาราง C)',
    input: { windSpeed, windDirectionMils: windDir },
    output: { crosswindComponent: Math.round(cwComp * 100) / 100, rangeWindComponent: Math.round(rwComp * 100) / 100, crosswindMils, rangeWindCorrMeters: rangeWindCorr },
  });

  // Step 5: Air temperature correction
  const tempDev = (met.airTempPercent ?? 100) - 100;
  const tempCorr = tempDev < 0
    ? Math.round(Math.abs(tempDev) * (tfRow.col14_temp_decrease ?? 0))
    : -Math.round(tempDev * (tfRow.col15_temp_increase ?? 0));
  steps.push({
    step: 5,
    label: 'Air Temperature Correction',
    labelTh: 'แก้อุณหภูมิอากาศ',
    input: { airTempPercent: met.airTempPercent ?? 100 },
    output: { tempDeviation: tempDev, tempCorrMeters: tempCorr },
  });

  // Step 6: Air density correction
  const densityDev = (met.airDensityPercent ?? 100) - 100;
  const densityCorr = densityDev < 0
    ? Math.round(Math.abs(densityDev) * (tfRow.col16_density_decrease ?? 0))
    : -Math.round(densityDev * (tfRow.col17_density_increase ?? 0));
  steps.push({
    step: 6,
    label: 'Air Density Correction',
    labelTh: 'แก้ความหนาแน่นอากาศ',
    input: { airDensityPercent: met.airDensityPercent ?? 100 },
    output: { densityDeviation: densityDev, densityCorrMeters: densityCorr },
  });

  // Step 7: Muzzle velocity correction (propellant temp + MV variation)
  const propTempF = met.propellantTempF ?? 70;
  // Table E approximation: standard temp = 70°F, ~3 m/s per 10°F deviation
  const mvFromPropTemp = Math.round(((propTempF - 70) / 10) * 3 * 10) / 10;
  const totalMvVariation = (met.mvVariationMps ?? 0) + mvFromPropTemp;
  let mvCorr = 0;
  if (totalMvVariation < 0) {
    const col10 = interpolateNonZeroTableFField(tableData, chartRange, 'col10_mv_decrease');
    mvCorr = Math.round(Math.abs(totalMvVariation) * Math.abs(col10 ?? 0));
  } else {
    mvCorr = Math.round(Math.abs(totalMvVariation) * (tfRow.col11_mv_increase ?? 0));
  }
  steps.push({
    step: 7,
    label: 'Muzzle Velocity Correction',
    labelTh: 'แก้ความเร็วปากกระบอก',
    input: { propellantTempF: propTempF, mvVariationMps: met.mvVariationMps ?? 0 },
    output: { mvFromPropTemp, totalMvVariation, mvCorrMeters: mvCorr },
  });

  // Step 8: Projectile weight correction
  const weightDev = met.projectileWeightSquares ?? 0;
  let weightCorr = 0;
  if (weightDev < 0) {
    weightCorr = Math.round(Math.abs(weightDev) * (tfRow.col18_weight_decrease ?? 0));
  } else {
    weightCorr = -Math.round(weightDev * (tfRow.col19_weight_increase ?? 0));
  }
  if (weightDev !== 0) {
    steps.push({
      step: 8,
      label: 'Projectile Weight Correction',
      labelTh: 'แก้น้ำหนักกระสุน',
      input: { projectileWeightSquares: weightDev },
      output: { weightCorrMeters: weightCorr },
    });
  }

  // Step 9: Total range correction → elevation correction
  const totalRangeCorr = rangeWindCorr + tempCorr + densityCorr + mvCorr + weightCorr;
  // Convert range correction to elevation correction using delta_range_per_mil
  const drpm = tfRow.delta_range_per_mil || 1;
  const elevCorr = totalRangeCorr !== 0 ? Math.round(totalRangeCorr / drpm) : 0;
  steps.push({
    step: 9,
    label: 'Total Range Correction → Elevation',
    labelTh: 'รวมการแก้ระยะ → แก้มุมยกปืน',
    formula: 'Total ΔRange / (ΔRange per 1 mil) = ΔElevation',
    output: {
      rangeWindCorr,
      tempCorr,
      densityCorr,
      mvCorr,
      weightCorr,
      totalRangeCorr,
      elevCorr,
    },
  });

  // Step 10: Final firing data
  const finalElevation = Math.round(baseElevation + elevCorr);
  const finalQE = finalElevation + totalSite;
  const finalDeflection = Math.round(chartDeflection + (tfRow.drift_mils ?? 0) + crosswindMils);
  // Normalize deflection
  const deflection = Math.round(((finalDeflection % 6400) + 6400) % 6400);

  // Fuze setting
  let fuzeSetting = null;
  if (fuzeType === 'TIME' || fuzeType === 'PROX') {
    fuzeSetting = Math.round((tfRow.fuze_setting_graze ?? 0) * 10) / 10;
  }

  // PER (probable error in range) — simplified: ~1% of range
  const per = Math.round(chartRange * 0.01);
  const perStr = per < 38 ? '<38' : String(per);

  steps.push({
    step: 10,
    label: 'Final Firing Data',
    labelTh: 'ข้อมูลยิงสุดท้าย',
    output: {
      elevation: finalElevation,
      totalSite,
      qe: finalQE,
      chartDeflection,
      driftMils: Math.round(tfRow.drift_mils ?? 0),
      crosswindMils,
      deflectionCorrection: Math.round((tfRow.drift_mils ?? 0) + crosswindMils),
      deflection,
      tof: Math.round(tfRow.tof_sec),
      per: perStr,
      fork: Math.round(tfRow.fork ?? 0),
      fuzeSetting,
    },
  });

  return {
    chartRange,
    chartDeflection,
    steps,
    result: steps[steps.length - 1].output,
  };
}

/**
 * Compute subsequent adjustment from observer corrections
 * corrections: { deviation: number (mils, + = right), range: number (meters, + = add), hob: number (meters, + = up) }
 */
function computeSubsequentCorrection({ prevDeflection, prevQE, prevFuzeSetting, corrections, tableData, chartRange, deltaFsPer10mHob }) {
  const steps = [];

  // Range correction → elevation change
  const drpm = (() => {
    try { return interpolateTableF(tableData, chartRange).delta_range_per_mil; } catch { return 14; }
  })();

  const rangeCorr = corrections.range ?? 0;
  const devCorr = corrections.deviation ?? 0; // mils, + = right → left add rule for deflection: subtract
  const hobCorr = corrections.hob ?? 0; // meters, + = up

  const elevChange = rangeCorr !== 0 ? Math.round(rangeCorr / drpm) : 0;
  const newQE = prevQE + elevChange;
  // LARS: right = subtract from deflection
  const newDeflection = Math.round(((prevDeflection - devCorr) % 6400 + 6400) % 6400);

  steps.push({ label: 'Observer corrections applied', deviation: devCorr, range: rangeCorr, hob: hobCorr });
  steps.push({ label: 'New QE', prevQE, elevChange, newQE });
  steps.push({ label: 'New Deflection', prevDeflection, devCorr, newDeflection });

  let newFuzeSetting = prevFuzeSetting;
  if (hobCorr !== 0 && deltaFsPer10mHob && prevFuzeSetting !== null) {
    // USDA: up = subtract FS, down = add FS
    const fsChange = Math.round((hobCorr / 10) * deltaFsPer10mHob * 10) / 10;
    newFuzeSetting = Math.round((prevFuzeSetting - fsChange) * 10) / 10;
    steps.push({ label: 'Fuze setting adjusted (USDA)', hobCorr, fsChange, newFuzeSetting });
  }

  return { steps, deflection: newDeflection, qe: newQE, fuzeSetting: newFuzeSetting };
}

/**
 * Subsequent Met — TC 3-09.81 Ch.11 Sec.IV
 * TOTAL CORR = NEW MET CORR (from new DA 3677) + POS CONSTANTS (from concurrent)
 */
function computeSubsequentMet({ chartRange, chartDeflection, targetAltitude, gunAltitude, met, tableData, fuzeType = 'QUICK', posConstants = {} }) {
  const pDfCorr   = Number(posConstants?.posDfCorr  ?? 0);
  const pVe       = Number(posConstants?.posVe       ?? 0);
  const pFuzeCorr = Number(posConstants?.posFuzeCorr ?? 0);

  const base = computeConcurrentMet({ chartRange, chartDeflection, targetAltitude, gunAltitude, met, tableData, fuzeType });

  const s1  = base.steps.find(s => s.step === 1)?.output ?? {};
  const s4  = base.steps.find(s => s.step === 4)?.output ?? {};
  const s9  = base.steps.find(s => s.step === 9)?.output ?? {};
  const s10 = base.steps.find(s => s.step === 10)?.output ?? {};

  const driftMils    = s1.drift_mils    ?? 0;
  const crosswindMils = s4.crosswindMils ?? 0;
  const metDfCorr    = Math.round((driftMils + crosswindMils) * 10) / 10;

  // Step 11: Deflection combination
  const totDfCorr = Math.round((pDfCorr + metDfCorr) * 10) / 10;
  const gftDfCorr = Math.round((totDfCorr - driftMils) * 10) / 10;
  const step11 = {
    step: 11,
    label: 'Deflection — Position Constants + Met',
    labelTh: 'แก้ทิศ — Position Constants + Met',
    output: { posDfCorr: pDfCorr, metDfCorr, totDfCorr, gftDfCorr },
  };

  // Step 12: Range combination — recompute mv correction using ΔV = posVe + avgMvv
  const avgMvv     = met.mvVariationMps ?? 0;
  const newDeltaV  = Math.round((pVe + avgMvv) * 10) / 10;
  const tfRow      = interpolateTableF(tableData, chartRange);
  let newMvCorr    = 0;
  if (newDeltaV < 0) {
    const col10 = interpolateNonZeroTableFField(tableData, chartRange, 'col10_mv_decrease');
    newMvCorr = Math.round(Math.abs(newDeltaV) * Math.abs(col10 ?? 0));
  } else if (newDeltaV > 0) {
    newMvCorr = Math.round(Math.abs(newDeltaV) * (tfRow.col11_mv_increase ?? 0));
  }
  const metRgCorrNoMv = (s9.rangeWindCorr ?? 0) + (s9.tempCorr ?? 0) + (s9.densityCorr ?? 0) + (s9.weightCorr ?? 0);
  const totalRgCorr   = metRgCorrNoMv + newMvCorr;
  const entryRange    = Math.round(chartRange + totalRgCorr);

  let adjElevation = null;
  try { adjElevation = Math.round(interpolateTableF(tableData, entryRange).elevation_mils); } catch { /* out of bounds */ }

  const totalSite = s10.totalSite ?? 0;
  const adjQe     = adjElevation != null ? adjElevation + totalSite : null;
  const step12 = {
    step: 12,
    label: 'Range — Position Constants + Met',
    labelTh: 'แก้ระยะ — Position Constants + Met',
    formula: 'ΔV = POS VE + AVG MVV; TOTAL RG CORR = MET RG CORR (no MV) + ΔV RG CORR',
    output: { posVe: pVe, avgMvv, newDeltaV, newMvCorr, metRgCorrNoMv, totalRgCorr, entryRange, adjElevation, adjQe, totalSite },
  };

  // Step 13: Fuze combination (TIME / PROX only)
  let totFuzeCorr = null;
  let adjFs       = null;
  const steps     = [...base.steps, step11, step12];
  if (fuzeType === 'TIME' || fuzeType === 'PROX') {
    let baseFsAtEntry = null;
    try { baseFsAtEntry = Math.round((interpolateTableF(tableData, entryRange).fuze_setting_graze ?? 0) * 10) / 10; } catch { /* out of bounds */ }
    const metFuzeCorr = 0; // simplified — full Table J fuze met corr not yet implemented
    totFuzeCorr = Math.round((pFuzeCorr + metFuzeCorr) * 10) / 10;
    adjFs = baseFsAtEntry != null ? Math.round((baseFsAtEntry + totFuzeCorr) * 10) / 10 : null;
    steps.push({
      step: 13,
      label: 'Fuze — Position Constants + Met',
      labelTh: 'แก้ดอก — Position Constants + Met',
      output: { posFuzeCorr: pFuzeCorr, metFuzeCorr, totFuzeCorr, adjFs },
    });
  }

  return { ...base, steps, totDfCorr, gftDfCorr, totalRgCorr, entryRange, adjElevation, adjQe, totFuzeCorr, adjFs };
}

module.exports = { computeConcurrentMet, computeChartData, computeAngleT, computeSubsequentCorrection, computeSubsequentMet, interpolateTableF };
