function firstPresent(...values) {
  return values.find((value) => value !== '' && value != null);
}

function numberOrNull(value) {
  if (value === '' || value == null) return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function roundHalfToEven(value, step = 1) {
  const numeric = Number(value);
  const interval = Number(step);
  if (!Number.isFinite(numeric) || !Number.isFinite(interval) || interval <= 0) return null;
  const scaled = numeric / interval;
  const floor = Math.floor(scaled);
  const fraction = scaled - floor;
  const rounded = Math.abs(fraction - 0.5) < 1e-10
    ? (floor % 2 === 0 ? floor : floor + 1)
    : Math.round(scaled);
  return Number((rounded * interval).toFixed(10));
}

function normalizeMils(value) {
  const rounded = roundHalfToEven(value, 1);
  if (rounded == null) return null;
  return ((rounded % 6400) + 6400) % 6400;
}

function parseDirectionalCorrection(value) {
  if (value == null || value === '') return null;
  if (Number.isFinite(Number(value))) return Number(value);
  const text = String(value).trim();
  const match = text.match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const magnitude = Math.abs(Number(match[0]));
  if (!Number.isFinite(magnitude)) return null;
  if (/^(R|RIGHT|ขวา)\b/i.test(text)) return -magnitude;
  if (/^(L|LEFT|ซ้าย)\b/i.test(text)) return magnitude;
  return text.includes('-') ? -magnitude : magnitude;
}

function reportValue(report = {}, keys = []) {
  for (const key of keys) {
    const item = report?.[key];
    if (item == null) continue;
    const raw = typeof item === 'object'
      ? firstPresent(item.value, item.total, item.correction, item.display, item.label)
      : item;
    const parsed = parseDirectionalCorrection(raw);
    if (parsed != null) return parsed;
  }
  return null;
}

function chartDeflection(row = {}, finalData = {}) {
  return numberOrNull(firstPresent(
    finalData.chartDeflection,
    row?.result?.metadata?.specialCorrection?.gunDirectionToAimpoint?.deflection,
    row?.result?.metadata?.subsequentMeta?.specialCorrection?.gunDirectionToAimpoint?.deflection,
    row?.record?.computeMeta?.specialCorrection?.gunDirectionToAimpoint?.deflection,
    row?.record?.computeMeta?.specialCorrection?.finalData?.chartDeflection,
  ));
}

function sourceEvidence(summary = {}) {
  return {
    noCorrection: summary.noCorrSource || null,
    registration: summary.regCorrSource || null,
    metPlusVe: summary.metVeCorrSource || null,
    subsequentMet: summary.subsMetCorrSource || null,
  };
}

export function issuedSpecialCorrectionEnabled(fireOrder) {
  if (!fireOrder) return false;
  const snapshot = fireOrder?.computationSnapshot || {};
  return Boolean(
    snapshot?.controls?.specialCorrectionEnabled
    || fireOrder?.computationSetup?.specialCorrectionEnabled
    || snapshot?.specialCorrectionFireData
    || fireOrder?.specialCorrectionFireData
  );
}

export function computeDirectSpecialCorrectionDeflection({
  chartDeflection,
  drift,
  registrationDk = 0,
} = {}) {
  const chart = numberOrNull(chartDeflection);
  const tableFDrift = numberOrNull(drift);
  const dk = numberOrNull(registrationDk);
  if (chart == null || tableFDrift == null || dk == null) return null;
  // TC 3-09.81 Ch.9 Table 9-9: read/express Table F drift to the
  // nearest whole mil before it becomes firing data. Preserve the 0.1-mil
  // interpolation as audit evidence only; do the same for an applied DK so
  // the correction and final deflection are both issued in whole mils.
  const driftRaw = roundHalfToEven(tableFDrift, 0.1);
  const registrationDkRaw = roundHalfToEven(dk, 0.1);
  const expressedDrift = roundHalfToEven(driftRaw, 1);
  const expressedDk = roundHalfToEven(registrationDkRaw, 1);
  const totalDeflectionCorrection = roundHalfToEven(expressedDrift + expressedDk, 1);
  return {
    driftRaw,
    drift: expressedDrift,
    registrationDkRaw,
    registrationDk: expressedDk,
    totalDeflectionCorrection,
    deflection: normalizeMils(chart + totalDeflectionCorrection),
  };
}

/**
 * Freeze the complete, issued Special Correction evidence for one Unit + FP + CFF.
 * Consumers may use the compact top-level firing-data fields, but the original
 * per-gun calculation/source evidence remains available without recomputation.
 */
export function buildSpecialCorrectionFireDataSnapshot({
  summary,
  appliedCorrection,
  activeMission,
  firingUnit,
  computationSnapshot,
} = {}) {
  const rows = Array.isArray(summary?.rows) ? summary.rows : [];
  if (!rows.length) return null;
  const sortedRows = [...rows]
    .filter((row) => Number.isFinite(Number(row?.gun)))
    .sort((left, right) => Number(left.gun) - Number(right.gun));
  if (!sortedRows.length) return null;

  const setupShell = firstPresent(
    computationSnapshot?.controls?.shell,
    activeMission?.fireOrder?.projectileEffect,
    activeMission?.cff?.projectile,
  );
  const setupFuze = firstPresent(
    computationSnapshot?.controls?.fuze,
    activeMission?.fireOrder?.fuzeEffect,
    activeMission?.cff?.fuze,
  );
  const sopPrimaryGun = numberOrNull(
    firingUnit?.sop?.primaryGun
    ?? firingUnit?.sop?.primaryGunNumber
    ?? firingUnit?.primaryGun
    ?? firingUnit?.primaryGunNumber,
  );
  const primaryRow = sortedRows.find((row) => row?.isPrimaryGun)
    || (sopPrimaryGun == null ? null : sortedRows.find((row) => Number(row.gun) === sopPrimaryGun))
    || sortedRows[0];
  const primaryGunNumber = Number(primaryRow?.gun) || Number(sortedRows[0]?.gun) || 1;

  return {
    schemaVersion: 2,
    batchId: summary?.batchId || summary?.id || appliedCorrection?.batchId || '',
    dualPairId: summary?.dualPairId || appliedCorrection?.dualPairId || '',
    missionId: summary?.missionId || activeMission?.id || '',
    firingUnitId: summary?.firingUnitId || firingUnit?.id || computationSnapshot?.controls?.selectedFiringUnitId || '',
    firingPointId: summary?.firingPointId || computationSnapshot?.controls?.firingPointId || '',
    sourceMode: summary?.correctionPolicy?.sourceMode || summary?.sourceMode || appliedCorrection?.sourceMode || '',
    sourceKey: summary?.sourceKey || appliedCorrection?.sourceKey || '',
    specialMode: summary?.mode || summary?.specialMode || appliedCorrection?.specialMode || '',
    geometryKey: summary?.geometryKey || '',
    savedAt: summary?.savedAt || summary?.createdAt || '',
    appliedAt: appliedCorrection?.appliedAt || '',
    primaryGunNumber,
    firingConditions: summary?.firingConditions || null,
    linearInputs: summary?.linearInputsSnapshot || summary?.linearInputs || null,
    specialSheafInputs: summary?.specialSheafInputsSnapshot || summary?.specialSheafInputs || null,
    specialSheafBurstsByGun: summary?.specialSheafBurstsSnapshot || summary?.specialSheafBurstsByGun || null,
    correctionPolicy: summary?.correctionPolicy || null,
    registrationBasis: summary?.registrationBasis || null,
    concurrentValues: summary?.concurrentValues || null,
    sourceEvidence: sourceEvidence(summary),
    metadata: summary?.metadata || null,
    rows: sortedRows.map((row) => {
      const result = row?.result || {};
      const sourceFinalData = row?.finalData || result?.finalData || {};
      const totals = row?.totalCorrections || result?.totalCorrections || {};
      const shell = firstPresent(sourceFinalData.shell, row?.shell, setupShell);
      const fuze = firstPresent(sourceFinalData.fuze, row?.fuze, setupFuze);
      const compact = {
        range: numberOrNull(firstPresent(sourceFinalData.range, sourceFinalData.entryRange, sourceFinalData.adjustedRange)),
        site: numberOrNull(firstPresent(sourceFinalData.site, sourceFinalData.totalSite, sourceFinalData.siteData?.site)),
        elevation: numberOrNull(sourceFinalData.elevation),
        deflection: numberOrNull(firstPresent(sourceFinalData.deflection, sourceFinalData.deflectionToFire)),
        chartDeflection: chartDeflection(row, sourceFinalData),
        totalDfCorrection: numberOrNull(firstPresent(
          sourceFinalData.totalDeflectionCorrection,
          sourceFinalData.directionCorrectionToFire,
          reportValue(totals, ['totDfCorr', 'totalDfCorr', 'totalDeflectionCorrection']),
        )),
        qe: numberOrNull(sourceFinalData.qe),
        shell,
        fuze,
      };
      return {
        gun: Number(row.gun),
        ...compact,
        gunPosition: result?.gunPosition || row?.gunPosition || null,
        currentFrame: row?.currentFrame || result?.metadata?.specialCorrection?.currentFrame || null,
        aimpointFrame: row?.aimpointFrame || result?.metadata?.specialCorrection?.aimpointFrame || null,
        adjust: result?.adjust
          || row?.linearAdjust
          || row?.specialSheafAdjust
          || row?.convergeAdjust
          || null,
        specialSheafBurst: row?.specialSheafBurst || result?.metadata?.specialCorrection?.specialSheafBurst || null,
        totalCorrections: totals,
        finalData: { ...sourceFinalData, shell, fuze },
        worksheetCells: result?.worksheetCells || null,
        firingSheetId: result?.firingSheetId || null,
        metadata: result?.metadata || row?.record?.computeMeta || null,
      };
    }),
  };
}
