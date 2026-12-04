import { expressRange10m } from './military.js';
import { formatDtgParts, formatDtgStamp } from './dtg.js';

function firstPresent(...values) {
  return values.find((value) => value != null && value !== '');
}

export function correctionUnitName(firingUnit = null, fallback = null) {
  return firstPresent(
    firingUnit?.unitName,
    firingUnit?.shortName,
    fallback?.unitName,
    fallback?.shortName,
    firingUnit?.callSign,
    fallback?.callSign
  ) || null;
}

export function normalizeChargeToken(charge) {
  if (charge == null || charge === '') return null;
  const stripped = String(charge).trim().replace(/^CHG\s*/i, '').replace(/^CHG/i, '').trim();
  return stripped ? `CHG ${stripped}` : null;
}

export function normalizeUcaretRange(range) {
  if (range == null || range === '') return null;
  const numeric = Number(range);
  if (Number.isFinite(numeric)) return expressRange10m(numeric);
  return String(range).trim() || null;
}

export function normalizeUcaretElevation(elevation) {
  if (elevation == null || elevation === '') return null;
  const numeric = Number(elevation);
  return Number.isFinite(numeric) ? String(Math.round(numeric)) : String(elevation).trim() || null;
}

export function normalizeUcaretTime(time, fuze = null) {
  if (time == null || time === '') return null;
  if (String(fuze || '').trim().toUpperCase() === 'QUICK') return null;
  const numeric = Number(time);
  return Number.isFinite(numeric) ? numeric.toFixed(1) : String(time).trim() || null;
}

export function buildUcaretDisplayName({ unit, charge, range, elevation, time }) {
  return [
    unit || null,
    normalizeChargeToken(charge),
    range != null && range !== '' ? `RG ${normalizeUcaretRange(range)}` : null,
    elevation != null && elevation !== '' ? `EL ${normalizeUcaretElevation(elevation)}` : null,
    time != null && time !== '' ? `TI ${normalizeUcaretTime(time)}` : null,
  ].filter(Boolean).join(' ') || null;
}

export function buildCorrectionIdentity({
  sourceType,
  firingUnit = null,
  unitName = null,
  weaponType = null,
  charge = null,
  curve = null,
  projectile = null,
  fuze = null,
  missionId = null,
  targetNumber = null,
  metMessageId = null,
  registrationCorrectionId = null,
  savedAt = null,
  range = null,
  elevation = null,
  time = null,
} = {}) {
  const unit = correctionUnitName(firingUnit, { unitName }) || unitName || null;
  const ucaret = {
    unit,
    charge: normalizeChargeToken(charge),
    range: normalizeUcaretRange(range),
    elevation: normalizeUcaretElevation(elevation),
    time: normalizeUcaretTime(time, fuze),
  };
  const displayName = buildUcaretDisplayName(ucaret);
  return {
    displayName,
    sourceType,
    formation: {
      firingUnitId: firingUnit?.id || null,
      unitName: unit,
      weaponType: weaponType || null,
      charge: charge || null,
      curve: curve == null ? null : String(curve),
      projectile: projectile || null,
      fuze: fuze || null,
    },
    source: {
      missionId,
      targetNumber,
      metMessageId,
      registrationCorrectionId,
      savedAt,
    },
    ucaret,
  };
}

export function getCorrectionIdentity(item) {
  const meta = item?.computeMeta || item || {};
  const regDhd = meta?.regCorr?.data?.dhd
    || meta?.regCorr?.data?.snapshot?.diagramData?.dhd
    || meta?.regCorr?.data?.snapshot?.dhd
    || meta?.regCorr?.data?.diagramData?.dhd
    || null;
  const isConcurrent = item?.mode === 'concurrent'
    || meta?.mode === 'concurrent'
    || meta?.correctionIdentity?.sourceType === 'concurrent';
  if (isConcurrent && regDhd?.range != null) {
    const existing = item?.correctionIdentity
      || item?.data?.correctionIdentity
      || item?.computeMeta?.correctionIdentity
      || item?.computeMeta?.specialCorrection?.correctionIdentity
      || null;
    return buildCorrectionIdentity({
      sourceType: 'concurrent',
      firingUnit: {
        id: existing?.formation?.firingUnitId || meta?.firingUnitId || null,
        unitName: existing?.formation?.unitName || item?.batteryName || null,
        shortName: null,
        callSign: null,
      },
      weaponType: existing?.formation?.weaponType || meta?.firingConditions?.weaponType || meta?.regCorr?.data?.firingConditions?.weaponType || null,
      charge: existing?.formation?.charge || meta?.firingConditions?.charge || meta?.regCorr?.data?.firingConditions?.charge || null,
      curve: existing?.formation?.curve || meta?.curve || meta?.regCorr?.data?.firingConditions?.curve || null,
      projectile: existing?.formation?.projectile || meta?.firingConditions?.projectile || meta?.regCorr?.data?.firingConditions?.projectile || null,
      fuze: existing?.formation?.fuze || meta?.firingConditions?.fuze || meta?.regCorr?.data?.firingConditions?.fuze || null,
      missionId: existing?.source?.missionId || meta?.regCorr?.data?.source?.missionId || null,
      targetNumber: existing?.source?.targetNumber || meta?.regCorr?.data?.source?.targetNumber || null,
      metMessageId: existing?.source?.metMessageId || meta?.metMessageId || null,
      registrationCorrectionId: existing?.source?.registrationCorrectionId || meta?.regCorrectionId || meta?.regCorr?.id || null,
      savedAt: existing?.source?.savedAt || meta?.savedAt || null,
      range: regDhd.range,
      elevation: regDhd.el,
      time: firstPresent(regDhd.ti, regDhd.fs),
    });
  }
  return item?.correctionIdentity
    || item?.data?.correctionIdentity
    || item?.computeMeta?.correctionIdentity
    || item?.computeMeta?.specialCorrection?.correctionIdentity
    || null;
}

/**
 * Resolve the canonical firing-unit owner of a Precision Registration record.
 *
 * The database column is authoritative for current records. Embedded fields
 * are read only as a compatibility path for legacy records that predate that
 * column. Labels and the currently selected UI context are deliberately not
 * used because neither one proves ownership.
 */
export function resolveRegistrationCorrectionFiringUnitId(item) {
  const value = firstPresent(
    item?.firingUnitId,
    item?.data?.firingConditions?.firingUnitId,
    item?.data?.correctionIdentity?.formation?.firingUnitId,
    item?.data?.snapshot?.firingConditions?.firingUnitId,
    item?.data?.snapshot?.correctionIdentity?.formation?.firingUnitId
  );
  return value == null || value === '' ? null : String(value);
}

export function registrationCorrectionMatchesUnit(item, firingUnitId) {
  const ownerId = resolveRegistrationCorrectionFiringUnitId(item);
  const contextId = firingUnitId == null || firingUnitId === '' ? null : String(firingUnitId);
  return Boolean(ownerId && contextId && ownerId === contextId);
}

function matchesOptionalCorrectionField(recordValue, contextValue, normalizer = (value) => String(value)) {
  if (recordValue == null || recordValue === '') return true;
  if (contextValue == null || contextValue === '') return false;
  return normalizer(recordValue) === normalizer(contextValue);
}

export function filterRegistrationCorrectionsForUnit(
  corrections,
  firingUnitId,
  { weaponType = null, charge = null, curve = null } = {}
) {
  return (Array.isArray(corrections) ? corrections : []).filter((item) => (
    registrationCorrectionMatchesUnit(item, firingUnitId)
    && matchesOptionalCorrectionField(item?.weaponType, weaponType)
    && matchesOptionalCorrectionField(item?.charge, charge)
    && matchesOptionalCorrectionField(item?.curve, curve, (value) => String(value))
  ));
}

export function getCorrectionDisplayName(item, fallback = '') {
  // A transferred record is operationally owned by its destination battery.
  // Prefer its persisted destination GFT label over stale source identities
  // left by records created before destination-identity backfill existed.
  const transferredLabel = (item?.transferredFromCorrectionId || item?.data?.transfer)
    ? item?.data?.registration?.gftLabel
    : null;
  return firstPresent(
    transferredLabel,
    getCorrectionIdentity(item)?.displayName,
    item?.data?.correctionIdentity?.displayName,
    item?.computeMeta?.correctionIdentity?.displayName,
    item?.data?.registration?.gftLabel,
    item?.computeMeta?.gftLabel,
    fallback
  ) || '';
}

export function getConcurrentRecordDisplayParts(record, index = null) {
  const meta = record?.computeMeta || {};
  const identity = getCorrectionIdentity(record);
  const unitName = firstPresent(
    identity?.formation?.unitName,
    identity?.ucaret?.unit,
    record?.batteryName,
    meta.batteryName,
    meta.firingUnit?.unitName,
    meta.regCorr?.data?.source?.firingUnitName
  );
  const charge = normalizeChargeToken(firstPresent(
    identity?.formation?.charge,
    identity?.ucaret?.charge,
    meta.firingConditions?.charge,
    meta.regCorr?.data?.firingConditions?.charge,
    record?.charge
  ));
  const dtgSource = firstPresent(
    record?.savedAt,
    record?.updatedAt,
    record?.createdAt,
    record?.metDtg,
    meta.metDtg,
    meta.metData?.dtg,
    meta.metData?.validAt
  );
  const dtgParts = formatDtgParts(dtgSource, record?.savedAt || record?.updatedAt || record?.createdAt);
  const dtg = dtgParts.value;
  const number = Number.isFinite(Number(index)) ? Number(index) : null;
  const conc = `CONC ${number == null ? '#' : `#${number}`}`;
  const unitCharge = [unitName, charge].filter(Boolean).join(' / ');
  return {
    conc,
    unitName: unitName || '',
    charge: charge || '',
    unitCharge,
    dtg,
    dtgParts,
    label: [conc, unitCharge, dtg || null].filter(Boolean).join('  '),
  };
}

export function getConcurrentRecordDisplayName(record, index = null) {
  return getConcurrentRecordDisplayParts(record, index).label;
}
