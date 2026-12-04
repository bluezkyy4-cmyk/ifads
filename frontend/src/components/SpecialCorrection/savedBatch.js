import { formatDtgStamp } from '../../utils/dtg.js';

export function normalizeSpecialMode(value) {
  const normalized = String(value || '').trim();
  if (normalized === 'linear' || normalized === 'LINEAR_TARGET') return 'linear';
  if (normalized === 'specialSheaf' || normalized === 'SPECIAL_SHEAF') return 'specialSheaf';
  return 'converge';
}

export function specialCorrectionPolicyKey(policy = {}) {
  const sourceMode = ['none', 'registration', 'met'].includes(policy?.sourceMode)
    ? policy.sourceMode
    : '';
  if (!sourceMode) return '';
  const metSubtype = sourceMode === 'met'
    ? (policy.metSubtype === 'metVE' ? 'metVE' : 'subsequent')
    : '';
  const registrationCorrectionId = sourceMode === 'registration'
    ? String(policy.registrationCorrectionId || '')
    : '';
  const concurrentRecordId = sourceMode === 'met' && metSubtype === 'subsequent'
    ? String(policy.concurrentRecordId || '')
    : '';
  const metMessageId = sourceMode === 'met'
    ? String(policy.metMessageId || '')
    : '';
  return [sourceMode, metSubtype, registrationCorrectionId, concurrentRecordId, metMessageId].join('|');
}

export function specialCorrectionSourceKey(policy = {}) {
  const sourceMode = ['none', 'registration', 'met'].includes(policy?.sourceMode)
    ? policy.sourceMode
    : 'none';
  if (sourceMode === 'registration') return `reg:${policy.registrationCorrectionId || ''}`;
  const metSubtype = sourceMode === 'met'
    ? (policy.metSubtype === 'metVE' ? 'metVE' : 'subsequent')
    : '';
  if (sourceMode === 'met' && metSubtype === 'metVE') return `metVE:${policy.metMessageId || ''}`;
  if (sourceMode === 'met') return `subs:${policy.concurrentRecordId || ''}:${policy.metMessageId || ''}`;
  return 'none';
}

function specialMeta(record) {
  return record?.computeMeta?.specialCorrection || {};
}

function toId(value) {
  return value == null || value === '' ? '' : String(value);
}

function policySourceMode(policy = {}) {
  return ['none', 'registration', 'met'].includes(policy?.sourceMode) ? policy.sourceMode : '';
}

function policyMetSubtype(policy = {}) {
  return policySourceMode(policy) === 'met'
    ? (policy.metSubtype === 'metVE' ? 'metVE' : 'subsequent')
    : '';
}

function collectPolicySourceIds(group, field) {
  const ids = new Set();
  const add = (value) => {
    const id = toId(value);
    if (id) ids.add(id);
  };
  add(group?.correctionPolicy?.[field]);
  group?.records?.forEach((record) => {
    const meta = record?.computeMeta || {};
    const sc = specialMeta(record);
    add(sc.correctionPolicy?.[field]);
    add(meta.correctionPolicy?.[field]);
  });
  return ids;
}

function collectRegistrationIds(group) {
  const ids = collectPolicySourceIds(group, 'registrationCorrectionId');
  group?.records?.forEach((record) => {
    const meta = record?.computeMeta || {};
    const sc = specialMeta(record);
    [
      sc.regCorrectionId,
      sc.regCorrection?.id,
      sc.sourceRegistrationId,
      sc.sourceRegistrationIdentity?.id,
      sc.sourceRegistrationIdentity?.source?.registrationCorrectionId,
      sc.sourceRegistrationIdentity?.source?.id,
      sc.correctionPolicy?.sourceIdentities?.registration?.id,
      sc.correctionPolicy?.sourceIdentities?.registration?.source?.registrationCorrectionId,
      sc.correctionPolicy?.sourceIdentities?.registration?.source?.id,
      meta.regCorrectionId,
      meta.registrationCorrectionId,
      meta.regCorr?.id,
      meta.correctionIdentity?.source?.registrationCorrectionId,
      meta.correctionIdentity?.source?.id,
    ].forEach((value) => {
      const id = toId(value);
      if (id) ids.add(id);
    });
  });
  return ids;
}

function collectMetMessageIds(group) {
  const ids = collectPolicySourceIds(group, 'metMessageId');
  group?.records?.forEach((record) => {
    const meta = record?.computeMeta || {};
    const sc = specialMeta(record);
    [
      sc.metMessageId,
      sc.correctionPolicy?.sourceIdentities?.metMessage?.id,
      meta.metMessageId,
      meta.metData?.id,
      meta.correctionIdentity?.source?.metMessageId,
    ].forEach((value) => {
      const id = toId(value);
      if (id) ids.add(id);
    });
  });
  return ids;
}

function collectConcurrentRecordIds(group) {
  const ids = collectPolicySourceIds(group, 'concurrentRecordId');
  group?.records?.forEach((record) => {
    const meta = record?.computeMeta || {};
    const sc = specialMeta(record);
    [
      sc.sourceConcurrentRecordId,
      sc.sourceConcurrent?.recordId,
      sc.sourceConcurrent?.id,
      sc.correctionPolicy?.sourceIdentities?.concurrent?.id,
      sc.correctionPolicy?.sourceIdentities?.concurrent?.source?.metRecordId,
      sc.correctionPolicy?.sourceIdentities?.concurrent?.source?.id,
      meta.sourceConcurrentRecord?.id,
      meta.sourceConcurrentRecord?.recordId,
      meta.sourceConcurrent?.recordId,
      meta.correctionIdentity?.source?.concurrentRecordId,
    ].forEach((value) => {
      const id = toId(value);
      if (id) ids.add(id);
    });
  });
  return ids;
}

function groupHasMetSubtype(group, subtype) {
  if (!subtype) return true;
  if (policyMetSubtype(group?.correctionPolicy) === subtype) return true;
  return group?.records?.some((record) => {
    const meta = record?.computeMeta || {};
    const sc = specialMeta(record);
    return policyMetSubtype(sc.correctionPolicy) === subtype
      || meta.sheetMode === subtype
      || meta.mode === subtype
      || sc.stage === subtype
      || sc.sheetMode === subtype;
  });
}

export function specialCorrectionPolicyMatchesBatch(group, policy = {}) {
  const sourceMode = policySourceMode(policy);
  if (!sourceMode) return true;

  const exactPolicyKey = specialCorrectionPolicyKey(policy);
  if (exactPolicyKey && specialCorrectionPolicyKey(group?.correctionPolicy) === exactPolicyKey) return true;
  if (group?.records?.some((record) => specialCorrectionPolicyKey(specialMeta(record).correctionPolicy) === exactPolicyKey)) return true;

  if (sourceMode === 'none') {
    const groupSource = policySourceMode(group?.correctionPolicy);
    if (groupSource) return groupSource === 'none';
    return !collectRegistrationIds(group).size && !collectMetMessageIds(group).size && !collectConcurrentRecordIds(group).size;
  }

  if (sourceMode === 'registration') {
    const desiredRegistrationId = toId(policy.registrationCorrectionId);
    if (!desiredRegistrationId) return false;
    return collectRegistrationIds(group).has(desiredRegistrationId);
  }

  const subtype = policyMetSubtype(policy);
  if (!groupHasMetSubtype(group, subtype)) return false;

  if (subtype === 'metVE') {
    const desiredMetMessageId = toId(policy.metMessageId);
    if (!desiredMetMessageId) return false;
    return collectMetMessageIds(group).has(desiredMetMessageId);
  }

  const desiredConcurrentId = toId(policy.concurrentRecordId);
  const desiredMetMessageId = toId(policy.metMessageId);
  if (!desiredConcurrentId || !desiredMetMessageId) return false;
  return collectConcurrentRecordIds(group).has(desiredConcurrentId)
    && collectMetMessageIds(group).has(desiredMetMessageId);
}

function specialSavedAt(record, sc = specialMeta(record)) {
  return sc.savedAt || record?.updatedAt || record?.createdAt || '';
}

export function isSpecialFiringPointStale(savedFiringPointId, activeFiringPointId) {
  if (!savedFiringPointId || !activeFiringPointId) return false;
  return String(savedFiringPointId) !== String(activeFiringPointId);
}

export function getLatestSpecialCorrectionBatch(activeMission, metRecords = [], options = {}) {
  const missionId = typeof activeMission === 'object' ? activeMission?.id : activeMission;
  if (!missionId || !Array.isArray(metRecords)) return null;
  const firingUnitIdFilter = toId(options.firingUnitId);
  const firingPointIdFilter = toId(options.firingPointId);

  const groups = new Map();
  metRecords.forEach((record) => {
    const mode = String(record?.mode || '');
    if (!mode.startsWith('special-')) return;
    const sc = specialMeta(record);
    if (!sc.missionId || String(sc.missionId) !== String(missionId)) return;
    if (!sc.batchId) return;
    if (firingUnitIdFilter && toId(sc.firingUnitId) !== firingUnitIdFilter) return;
    if (firingPointIdFilter && toId(sc.firingPointId) !== firingPointIdFilter) return;

    const existing = groups.get(sc.batchId) || {
      batchId: sc.batchId,
      mode: normalizeSpecialMode(sc.specialMode || sc.mode),
      firingUnitId: sc.firingUnitId || null,
      firingPointId: sc.firingPointId || null,
      linearInputs: sc.linearInputs || {},
      specialSheafInputs: sc.specialSheafInputs || sc.linearInputs || {},
      specialSheafBurstsByGun: sc.specialSheafBurstsByGun || {},
      correctionPolicy: sc.correctionPolicy || null,
      savedAt: specialSavedAt(record, sc),
      records: [],
    };

    existing.records.push(record);
    existing.mode = normalizeSpecialMode(sc.specialMode || existing.mode);
    existing.firingUnitId = existing.firingUnitId || sc.firingUnitId || null;
    existing.firingPointId = existing.firingPointId || sc.firingPointId || null;
    existing.linearInputs = sc.linearInputs || existing.linearInputs;
    existing.specialSheafInputs = sc.specialSheafInputs || existing.specialSheafInputs;
    existing.specialSheafBurstsByGun = sc.specialSheafBurstsByGun || existing.specialSheafBurstsByGun;
    existing.correctionPolicy = sc.correctionPolicy || existing.correctionPolicy;

    const candidateSavedAt = specialSavedAt(record, sc);
    if (candidateSavedAt && (!existing.savedAt || new Date(candidateSavedAt) > new Date(existing.savedAt))) {
      existing.savedAt = candidateSavedAt;
    }
    groups.set(sc.batchId, existing);
  });

  const modeFilter = options.mode ? normalizeSpecialMode(options.mode) : null;
  const policyFilter = options.policy || null;
  const batchIdFilter = options.batchId ? String(options.batchId) : '';
  return [...groups.values()]
    .filter((group) => group.records.some((record) => record.mode === 'special-subsequent'))
    .filter((group) => !modeFilter || group.mode === modeFilter)
    .filter((group) => !batchIdFilter || String(group.batchId) === batchIdFilter)
    .filter((group) => !policyFilter || specialCorrectionPolicyMatchesBatch(group, policyFilter))
    .sort((a, b) => new Date(b.savedAt || 0) - new Date(a.savedAt || 0))[0] || null;
}

export function buildSpecialCorrectionSummaryFromBatch(latest) {
  if (!latest) return null;
  const rows = latest.records
    .filter((record) => record.mode === 'special-subsequent')
    .map((record) => {
      const sc = specialMeta(record);
      return {
        record,
        gun: Number(sc.gun) || Number(record.regLabel?.match(/#(\d+)/)?.[1]) || 0,
        isPrimaryGun: Number(sc.gun) === Number(sc.sourceGun),
        gunPosition: sc.gunPositionAol || sc.gunPositionInAol || {},
        currentFrame: sc.currentFrame || sc.burstPositionInGt || sc.gunPositionAol || sc.gunPositionInAol || {},
        aimpointFrame: sc.aimpointFrame || null,
        convergeAdjust: sc.convergedAdjust || {},
        linearAdjust: sc.linearAdjust || {},
        specialSheafAdjust: sc.specialSheafAdjust || {},
        specialSheafBurst: sc.specialSheafBurst || null,
        finalData: sc.finalData || record.computeMeta?.finalData || record.computeResult?.result || record.computeResult || null,
        totalCorrections: sc.totalCorrections || record.computeMeta?.totalCorrections || record.computeMeta?.metVeTotals || null,
      };
    })
    .filter((row) => row.gun)
    .sort((a, b) => a.gun - b.gun);

  return {
    ...latest,
    rows,
    gunCount: rows.length,
    modeLabel: latest.mode === 'linear' ? 'Linear Target' : latest.mode === 'specialSheaf' ? 'Special Sheaf' : 'Converge',
    batchLabel: `${formatDtgStamp(latest.savedAt) || 'SAVED'} · ${rows.length || 0} Guns`,
    linearInputsSnapshot: rows[0]?.record?.computeMeta?.specialCorrection?.linearInputs || latest.linearInputs || null,
    specialSheafInputsSnapshot: rows[0]?.record?.computeMeta?.specialCorrection?.specialSheafInputs || latest.specialSheafInputs || null,
    specialSheafBurstsSnapshot: rows[0]?.record?.computeMeta?.specialCorrection?.specialSheafBurstsByGun || latest.specialSheafBurstsByGun || null,
    registrationBasis: rows[0]?.record?.computeMeta?.specialCorrection?.registrationBasis || null,
    concurrentValues: rows[0]?.record?.computeMeta?.specialCorrection?.concurrentMetValues
      || rows[0]?.record?.computeMeta?.sourceConcurrent?.concurrentMetValues
      || null,
    correctionPolicy: rows[0]?.record?.computeMeta?.specialCorrection?.correctionPolicy || latest.correctionPolicy || null,
  };
}

export function buildSpecialCorrectionSummary(activeMission, metRecords = [], options = {}) {
  return buildSpecialCorrectionSummaryFromBatch(getLatestSpecialCorrectionBatch(activeMission, metRecords, options));
}

export function buildSpecialCorrectionSummaryFromDedicatedBatch(batch) {
  if (!batch) return null;
  const rows = (batch.gunResults || batch.rows || [])
    .map((result) => {
      const metadata = result.metadata || {};
      const sc = metadata.specialCorrection || metadata.subsequentMeta?.specialCorrection || {};
      const adjust = result.adjust || sc.linearAdjust || sc.specialSheafAdjust || sc.convergedAdjust || {};
      return {
        dedicated: true,
        result,
        record: null,
        gun: Number(result.gunNumber || result.gun) || 0,
        isPrimaryGun: Number(sc.gun) === Number(sc.sourceGun),
        gunPosition: result.gunPosition || sc.gunPositionAol || sc.gunPositionInAol || {},
        currentFrame: sc.currentFrame || sc.burstPositionInGt || result.gunPosition || {},
        aimpointFrame: sc.aimpointFrame || null,
        convergeAdjust: adjust,
        linearAdjust: adjust,
        specialSheafAdjust: adjust,
        specialSheafBurst: sc.specialSheafBurst || null,
        finalData: result.finalData || null,
        totalCorrections: result.totalCorrections || null,
      };
    })
    .filter((row) => row.gun)
    .sort((a, b) => a.gun - b.gun);

  return {
    dedicated: true,
    ...batch,
    batchId: batch.id || batch.batchId,
    mode: normalizeSpecialMode(batch.specialMode || batch.mode),
    rows,
    gunCount: rows.length,
    modeLabel: normalizeSpecialMode(batch.specialMode || batch.mode) === 'linear'
      ? 'Linear Target'
      : normalizeSpecialMode(batch.specialMode || batch.mode) === 'specialSheaf'
        ? 'Special Sheaf'
        : 'Converge',
    batchLabel: `${formatDtgStamp(batch.savedAt) || 'SAVED'} · ${rows.length || 0} Guns`,
    linearInputsSnapshot: batch.linearInputs || batch.metadata?.linearInputs || null,
    specialSheafInputsSnapshot: batch.specialSheafInputs || batch.metadata?.specialSheafInputs || null,
    specialSheafBurstsSnapshot: batch.specialSheafBurstsByGun || batch.metadata?.specialSheafBurstsByGun || null,
    registrationBasis: batch.metadata?.registrationBasis || null,
    concurrentValues: batch.subsMetCorrSource?.posConstants || batch.metadata?.concurrentMetValues || null,
    correctionPolicy: batch.metadata?.correctionPolicy || null,
    firingPointId: batch.firingPointId || null,
    sourceKey: batch.sourceKey || '',
    geometryKey: batch.geometryKey || '',
    savedAt: batch.savedAt || batch.createdAt || '',
  };
}
