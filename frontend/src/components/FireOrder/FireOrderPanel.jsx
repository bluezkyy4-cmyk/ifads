import React, { useState } from 'react';
import api from '../../utils/api';
import { useScenario } from '../../context/ScenarioContext';
import { useAuth } from '../../context/AuthContext';
import toast from 'react-hot-toast';
import {
  CHARGES,
  DEFAULT_FIRE_ORDER_CHARGE,
  DEFAULT_FIRE_ORDER_LOT,
  FIRE_ORDER_EFFECT_FUZE_TYPES,
  SHEAF_TYPES,
  UNITS_TO_FIRE,
  PROJECTILES,
  SPECIAL_INSTRUCTION_OPTIONS,
  formatCircledNumber,
  formatFuzeLabel,
  formatProjectileLabel,
  formatSheafLabel,
  getSpecialInstructionOption,
  getSpecialInstructionValueList,
  formatUnitToFireLabel,
  normalizeUnitToFire,
  normalizeSpecialInstructions,
  normalizeSpecialInstructionDetails,
  combineFireOrderLotCharge,
  formatChargeThaiLabel,
  normalizeFireOrderEffectFuze,
  normalizeFireOrderLotCharge,
  normalizeSheafType,
  parseFireOrderLotCharge,
  LOT_OPTIONS,
} from '../../utils/military';
import {
  getFireOrderFiringPointId,
  getIssuedFireOrderForFiringPoint,
} from '../../utils/fireOrderContext';

const DEFAULT_ADJ_LOT_CHARGE = 'LOT A/H CHG 4';
const DEFAULT_EFFECT_LOT_CHARGE = `${DEFAULT_FIRE_ORDER_LOT} ${DEFAULT_FIRE_ORDER_CHARGE}`;

const EMPTY_FO = {
  unitToFire: '1ST_PLT',
  adjustingElement: '#3',
  adjustRounds: '1',
  projectileAdj: 'HE',
  lotChgAdj: DEFAULT_ADJ_LOT_CHARGE,
  fuzeAdj: 'QUICK',
  basisForCorrections: 'GFT',
  distribution: 'PARALLEL',
  specialInstructions: [],
  specialInstructionDetails: {},
  methodOfFireEffect: '2',
  projectileEffect: 'HE',
  lotChgEffect: DEFAULT_EFFECT_LOT_CHARGE,
  fuzeEffect: 'QUICK',
};

function combineLegacyLotCharge(lot, charge, fallback = DEFAULT_ADJ_LOT_CHARGE) {
  const nextLot = String(lot || '').trim();
  const nextCharge = String(charge || '').trim();
  return [nextLot, nextCharge].filter(Boolean).join(' ') || fallback;
}

function splitLegacyLotCharge(value, fallbackLot = 'LOT A/H', fallbackCharge = 'CHG 4') {
  const text = String(value || '').trim();
  if (!text) return { lot: fallbackLot, charge: fallbackCharge };
  const match = text.match(/\bCHG\s*\S+/i);
  if (!match) return { lot: text || fallbackLot, charge: fallbackCharge };
  const charge = match[0].toUpperCase().replace(/\s+/g, ' ');
  const lot = text.replace(match[0], '').trim() || fallbackLot;
  return { lot, charge };
}

function replaceLegacyChargeInLotCharge(value, charge, fallback = DEFAULT_ADJ_LOT_CHARGE) {
  if (!charge) return value || fallback;
  const { lot } = splitLegacyLotCharge(value);
  return combineLegacyLotCharge(lot, charge, fallback);
}

function replaceEffectChargeInLotCharge(value, charge, fallback = DEFAULT_EFFECT_LOT_CHARGE) {
  const { lot } = parseFireOrderLotCharge(value);
  return combineFireOrderLotCharge(lot, charge, fallback);
}

function mapSopFireOrderToIssueDefaults(value = {}) {
  return {
    unitToFire: normalizeUnitToFire(value.unitToFire),
    adjustingElement: value.adjPiece || value.adjustingElement,
    adjustRounds: value.adjRounds || value.adjustRounds,
    projectileAdj: value.adjShell || value.projectileAdj,
    lotChgAdj: value.adjLotChg || combineLegacyLotCharge(value.adjLot, value.adjCharge, value.lotChgAdj),
    fuzeAdj: value.adjFuze || value.fuzeAdj,
    basisForCorrections: value.basisForCorrections,
    distribution: normalizeSheafType(value.distribution),
    specialInstructions: normalizeSpecialInstructions(value.specialInstructions),
    specialInstructionDetails: {},
    methodOfFireEffect: value.methodOfFFE || value.methodOfFireEffect,
    projectileEffect: value.shellFFE || value.projectileEffect,
    lotChgEffect: value.lotChgFFE || combineFireOrderLotCharge(value.lotFFE, value.chargeFFE, value.lotChgEffect),
    fuzeEffect: value.fuzeFFE || value.fuzeEffect,
  };
}

function compactFireOrderDefaults(value = {}) {
  return Object.fromEntries(Object.entries(value).filter(([, next]) => next !== undefined && next !== null && next !== ''));
}

function normalizeRoundCountValue(value, fallback = '') {
  const match = String(value ?? '').match(/\d+/);
  return match ? match[0] : fallback;
}

function normalizeFireOrderState(value = {}) {
  return {
    ...value,
    unitToFire: normalizeUnitToFire(value.unitToFire) || EMPTY_FO.unitToFire,
    distribution: normalizeSheafType(value.distribution) || EMPTY_FO.distribution,
    lotChgAdj: value.lotChgAdj || EMPTY_FO.lotChgAdj,
    fuzeAdj: normalizeFireOrderEffectFuze(value.fuzeAdj, EMPTY_FO.fuzeAdj),
    lotChgEffect: normalizeFireOrderLotCharge(value.lotChgEffect, EMPTY_FO.lotChgEffect),
    fuzeEffect: normalizeFireOrderEffectFuze(value.fuzeEffect, EMPTY_FO.fuzeEffect),
    methodOfFireEffect: normalizeRoundCountValue(value.methodOfFireEffect, EMPTY_FO.methodOfFireEffect),
    specialInstructions: normalizeSpecialInstructions(value.specialInstructions),
    specialInstructionDetails: normalizeSpecialInstructionDetails(
      value.specialInstructionDetails,
      value.specialInstructions
    ),
  };
}

function isAdjustFireWarningOrder(value) {
  return String(value || '').trim().toUpperCase() === 'ADJUST FIRE';
}

function getLockedSpecialInstructionValues(controls = {}) {
  return [
    controls?.specialCorrectionEnabled ? 'SPECIAL_CORRECTION' : null,
    String(controls?.curve ?? '') === '1' ? 'HIGH_ANGLE' : null,
  ].filter(Boolean);
}

function mergeSpecialInstructionValues(values, lockedValues = []) {
  return getSpecialInstructionValueList([...getSpecialInstructionValueList(values), ...lockedValues]);
}

function applySpecialInstructionLocks(value = {}, lockedValues = []) {
  return {
    ...value,
    specialInstructions: mergeSpecialInstructionValues(value.specialInstructions, lockedValues),
  };
}

function buildSpecialInstructionDetailsPayload(details = {}, selectedInstructions = []) {
  const selected = new Set(getSpecialInstructionValueList(selectedInstructions));
  return SPECIAL_INSTRUCTION_OPTIONS.reduce((result, option) => {
    if (!option.requiresMils || !selected.has(option.value)) return result;
    const raw = details?.[option.value]?.mils;
    if (raw == null || raw === '') return result;
    result[option.value] = { mils: Math.trunc(Number(raw)) };
    return result;
  }, {});
}

function validateSpecialInstructionDetails(details = {}, selectedInstructions = []) {
  const selected = new Set(getSpecialInstructionValueList(selectedInstructions));
  for (const option of SPECIAL_INSTRUCTION_OPTIONS) {
    if (!option.requiresMils || !selected.has(option.value)) continue;
    const raw = details?.[option.value]?.mils;
    const rawText = raw == null ? '' : String(raw).trim();
    const numeric = Number(rawText);
    if (!rawText || !Number.isInteger(numeric)) {
      return `${option.thai} ต้องกรอก mils เป็นจำนวนเต็ม`;
    }
    if (option.value === 'DIRECTION' && (numeric < 0 || numeric > 6399)) {
      return 'มุมภาคต้องอยู่ระหว่าง 0-6399 mils';
    }
    if (option.exclusiveGroup === 'sweepZone' && numeric <= 0) {
      return `${option.thai} ต้องมากกว่า 0 mils`;
    }
  }
  return '';
}

function validateRoundCount(value) {
  const text = String(value ?? '').trim();
  if (!/^[1-9]\d*$/.test(text)) return false;
  const numeric = Number(text);
  return Number.isInteger(numeric) && numeric > 0;
}

export default function FireOrderPanel({ onSuccess = null, setupDefaults = null, computationSnapshot = null, missionOverride = null, firingUnitOverride = null }) {
  const { user } = useAuth();
  const { activeMission: scenarioActiveMission, scenario } = useScenario();
  const activeMission = missionOverride || scenarioActiveMission;
  const [fo, setFo] = useState(EMPTY_FO);
  const [submitting, setSubmitting] = useState(false);
  const fireOrderControls = computationSnapshot?.controls || setupDefaults || {};
  const fireOrderFiringPointId = getFireOrderFiringPointId({
    computationSnapshot,
    computationSetup: setupDefaults,
    controls: fireOrderControls,
  });
  const currentPairFireOrder = fireOrderFiringPointId
    ? getIssuedFireOrderForFiringPoint(activeMission, fireOrderFiringPointId, scenario?.missionFiringPointSetups || [])
    : activeMission?.fireOrder || null;
  const lockedSpecialInstructionValues = getLockedSpecialInstructionValues(fireOrderControls);
  const lockedSpecialInstructionKey = lockedSpecialInstructionValues.join('|');
  const lockedSpecialInstructionSet = new Set(lockedSpecialInstructionValues);

  function set(field) { return e => setFo(f => ({ ...f, [field]: e.target.value })); }

  function toggleSpecialInstruction(value) {
    if (lockedSpecialInstructionSet.has(value)) return;
    setFo((current) => {
      const selected = getSpecialInstructionValueList(current.specialInstructions);
      const option = getSpecialInstructionOption(value);
      const selectedSet = new Set(selected);
      if (selectedSet.has(value)) {
        selectedSet.delete(value);
      } else {
        if (option?.exclusiveGroup) {
          SPECIAL_INSTRUCTION_OPTIONS
            .filter(item => item.exclusiveGroup === option.exclusiveGroup)
            .forEach(item => selectedSet.delete(item.value));
        }
        selectedSet.add(value);
      }
      lockedSpecialInstructionValues.forEach(item => selectedSet.add(item));
      const next = getSpecialInstructionValueList([...selectedSet]);
      const nextDetails = { ...(current.specialInstructionDetails || {}) };
      Object.keys(nextDetails).forEach((key) => {
        if (!next.includes(key)) delete nextDetails[key];
      });
      return {
        ...current,
        specialInstructions: next,
        specialInstructionDetails: nextDetails,
      };
    });
  }

  function setSpecialInstructionMils(value, mils) {
    setFo((current) => ({
      ...current,
      specialInstructionDetails: {
        ...(current.specialInstructionDetails || {}),
        [value]: { mils },
      },
    }));
  }

  async function issueFireOrder(e) {
    e.preventDefault();
    if (!activeMission) { toast.error('เลือกภารกิจก่อน'); return; }
    if (currentPairFireOrder) { toast.error('CFF นี้ออกคำสั่งยิงแล้ว'); return; }
    if (!hasSelectedCharge) {
      toast.error('เลือก CHG ก่อนออก Fire Order');
      return;
    }
    const activeTargetNumber = activeMission.targetNumber || activeMission.cff?.targetNumber || '';
    const adjustFireMission = isAdjustFireWarningOrder(activeMission.cff?.warningOrder);
    const specialInstructions = mergeSpecialInstructionValues(fo.specialInstructions, lockedSpecialInstructionValues);
    const methodOfFireEffect = normalizeRoundCountValue(fo.methodOfFireEffect);
    const adjustRounds = normalizeRoundCountValue(fo.adjustRounds);
    if (adjustFireMission && !validateRoundCount(fo.adjustRounds)) {
      toast.error('Rounds in adj ต้องเป็นจำนวนเต็มมากกว่า 0');
      return;
    }
    if (!validateRoundCount(fo.methodOfFireEffect)) {
      toast.error('Method of Fire for Effect ต้องเป็นจำนวนรอบยิงเต็มมากกว่า 0');
      return;
    }
    const specialInstructionValidationError = validateSpecialInstructionDetails(fo.specialInstructionDetails, specialInstructions);
    if (specialInstructionValidationError) {
      toast.error(specialInstructionValidationError);
      return;
    }
    const specialInstructionDetails = buildSpecialInstructionDetailsPayload(fo.specialInstructionDetails, specialInstructions);
    setSubmitting(true);
    try {
      const payload = {
        ...fo,
        unitToFire: normalizeUnitToFire(fo.unitToFire) || EMPTY_FO.unitToFire,
        distribution: normalizeSheafType(fo.distribution) || EMPTY_FO.distribution,
        adjustRounds: adjustFireMission ? adjustRounds : fo.adjustRounds,
        fuzeAdj: normalizeFireOrderEffectFuze(fo.fuzeAdj, EMPTY_FO.fuzeAdj),
        methodOfFireEffect,
        lotChgEffect: normalizeFireOrderLotCharge(fo.lotChgEffect, EMPTY_FO.lotChgEffect),
        fuzeEffect: normalizeFireOrderEffectFuze(fo.fuzeEffect, EMPTY_FO.fuzeEffect),
        specialInstructions,
        specialInstructionDetails,
        adjustingElementApplicable: adjustFireMission,
        ...(!adjustFireMission ? {
          adjustingElement: '',
          adjustRounds: '',
          projectileAdj: '',
          lotChgAdj: '',
          fuzeAdj: '',
        } : {}),
        ...(activeTargetNumber ? { targetNumber: activeTargetNumber } : {}),
        cffNumber: activeMission.cffNumber,
        issuedAt: new Date().toISOString(),
        computationSetup: computationSnapshot?.controls || setupDefaults || null,
        computationSnapshot: computationSnapshot || null,
      };
      const { data } = await api.put(`/missions/${activeMission.id}/fire-order`, {
        fireOrder: payload,
      });
      toast.success('ออกคำสั่งยิงแล้ว (Fire Order Issued)');
      onSuccess?.(data.fireOrder, data);
    } catch (err) {
      toast.error(err.response?.data?.error || 'เกิดข้อผิดพลาด');
    } finally {
      setSubmitting(false);
    }
  }

  // Load current fire order into form when mission selected
  React.useEffect(() => {
    const firingUnitId = firingUnitOverride?.id || activeMission?.cff?.firingUnit?.id;
    const unit = (scenario?.firingUnits || []).find((item) => item.id === firingUnitId);
    const unitSop = unit?.sop || scenario?.sop?.units?.[firingUnitId] || {};
    const sopFo = compactFireOrderDefaults(mapSopFireOrderToIssueDefaults(unitSop.fireOrder || {}));
    const setupAdjLotCharge = sopFo.lotChgAdj || EMPTY_FO.lotChgAdj;
    const setupEffectLotCharge = sopFo.lotChgEffect || EMPTY_FO.lotChgEffect;
    const setupFo = {
      ...EMPTY_FO,
      ...sopFo,
      ...(setupDefaults?.shell ? { projectileAdj: setupDefaults.shell, projectileEffect: setupDefaults.shell } : {}),
      ...(setupDefaults?.fuze ? { fuzeAdj: setupDefaults.fuze, fuzeEffect: normalizeFireOrderEffectFuze(setupDefaults.fuze, EMPTY_FO.fuzeEffect) } : {}),
      ...(setupDefaults?.charge ? {
        lotChgAdj: replaceLegacyChargeInLotCharge(setupAdjLotCharge, setupDefaults.charge, EMPTY_FO.lotChgAdj),
        lotChgEffect: replaceEffectChargeInLotCharge(setupEffectLotCharge, setupDefaults.charge, EMPTY_FO.lotChgEffect),
      } : {}),
    };
    if (currentPairFireOrder) setFo(applySpecialInstructionLocks(normalizeFireOrderState({ ...setupFo, ...currentPairFireOrder }), lockedSpecialInstructionValues));
    else setFo(applySpecialInstructionLocks(normalizeFireOrderState(setupFo), lockedSpecialInstructionValues));
  }, [activeMission?.id, activeMission?.cff?.firingUnit?.id, currentPairFireOrder, firingUnitOverride?.id, scenario?.id, scenario?.firingUnits, setupDefaults?.charge, setupDefaults?.fuze, setupDefaults?.shell, lockedSpecialInstructionKey]);

  const canIssue = user.role === 'ADMIN' || user.role === 'FDO';
  const requiresSelectedCharge = Object.prototype.hasOwnProperty.call(fireOrderControls || {}, 'selectedTableKey');
  const hasSelectedCharge = Boolean(fireOrderControls?.charge) && (!requiresSelectedCharge || Boolean(fireOrderControls?.selectedTableKey));
  const activeTargetNumber = activeMission?.targetNumber || activeMission?.cff?.targetNumber || '';
  const nextTargetNumberPreview = activeTargetNumber || (
    scenario?.targetPrefix && scenario?.missionCounter != null
      ? `${scenario.targetPrefix}${scenario.missionCounter}`
      : 'Assign on Issue'
  );
  const isAdjustFireMission = isAdjustFireWarningOrder(activeMission?.cff?.warningOrder);
  const selectedSpecialInstructions = mergeSpecialInstructionValues(fo.specialInstructions, lockedSpecialInstructionValues);
  const selectedSweepZoneOption = selectedSpecialInstructions
    .map(value => getSpecialInstructionOption(value))
    .find(option => option?.exclusiveGroup === 'sweepZone')?.value || '';
  const effectLotCharge = parseFireOrderLotCharge(fo.lotChgEffect);
  const chargeEffectOptions = CHARGES.map(charge => formatChargeThaiLabel(charge));

  function setEffectLotCharge(next = {}) {
    setFo(current => {
      const currentLotCharge = parseFireOrderLotCharge(current.lotChgEffect);
      return {
        ...current,
        lotChgEffect: combineFireOrderLotCharge(
          next.lot ?? currentLotCharge.lot,
          next.charge ?? currentLotCharge.charge,
          EMPTY_FO.lotChgEffect,
        ),
      };
    });
  }

  return (
    <div className="max-w-3xl">
      {!activeMission ? (
        <div className="py-8 text-center text-fdc-muted">เลือกภารกิจจากแถบซ้ายก่อน</div>
      ) : currentPairFireOrder ? (
        <div className="py-8 text-center text-fdc-muted">
          <div className="text-detail font-bold tracking-widest uppercase text-fdc-amber">ออกคำสั่งยิงแล้ว</div>
          <div className="mt-1 text-label">ลบคำสั่งยิงเดิมก่อน หากต้องการออกคำสั่งใหม่</div>
        </div>
      ) : (
          <form onSubmit={issueFireOrder} className="m-0">
            <div className="space-y-3">
              {/* 1. Unit to fire */}
              <div className="grid grid-cols-3 gap-2 items-start">
                <div className="text-xs text-fdc-lime font-bold pt-2">1. Unit to Fire</div>
                <div className="col-span-2">
                  <select className="select-field" value={fo.unitToFire} onChange={set('unitToFire')} disabled={!canIssue}>
                    {UNITS_TO_FIRE.map(u => <option key={u} value={u}>{formatUnitToFireLabel(u)}</option>)}
                  </select>
                </div>
              </div>

              {/* 2. Adjusting element */}
              <div className={`grid grid-cols-3 gap-2 items-start ${isAdjustFireMission ? '' : 'rounded border border-fdc-muted/20 bg-gray-700/20 p-2'}`}>
                <div className={`text-xs font-bold pt-2 ${isAdjustFireMission ? 'text-fdc-lime' : 'text-fdc-muted'}`}>2. Adjusting Element</div>
                {isAdjustFireMission ? (
                  <div className="col-span-2 grid grid-cols-2 gap-2">
                    <div>
                      <label className="field-label">Element</label>
                      <input className="input-field" value={fo.adjustingElement} onChange={set('adjustingElement')} disabled={!canIssue} placeholder="#3" />
                    </div>
                    <div>
                      <label className="field-label">Rounds in adj</label>
                      <div className="flex items-center gap-2">
                        <input
                          className="input-field min-w-0 flex-1"
                          type="number"
                          inputMode="numeric"
                          min="1"
                          step="1"
                          value={fo.adjustRounds}
                          onChange={set('adjustRounds')}
                          disabled={!canIssue}
                          placeholder="1"
                        />
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center border border-fdc-olive/45 bg-fdc-black/60 font-mono text-sm font-bold text-fdc-lime">
                          {formatCircledNumber(normalizeRoundCountValue(fo.adjustRounds, '1'))}
                        </span>
                      </div>
                    </div>
                    <div>
                      <label className="field-label">Projectile (adj)</label>
                      <select className="select-field" value={fo.projectileAdj} onChange={set('projectileAdj')} disabled={!canIssue}>
                        {PROJECTILES.map(p => <option key={p} value={p}>{formatProjectileLabel(p, { field: 'thai', includeEnglish: true })}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="field-label">Lot/Charge (adj)</label>
                      <input className="input-field" value={fo.lotChgAdj} onChange={set('lotChgAdj')} disabled={!canIssue} />
                    </div>
                    <div>
                      <label className="field-label">Fuze (adj)</label>
                      <select className="select-field" value={fo.fuzeAdj} onChange={set('fuzeAdj')} disabled={!canIssue}>
                        {FIRE_ORDER_EFFECT_FUZE_TYPES.map(f => <option key={f} value={f}>{formatFuzeLabel(f)}</option>)}
                      </select>
                    </div>
                  </div>
                ) : (
                  <div className="col-span-2 flex min-h-[4.75rem] items-center border border-fdc-muted/25 bg-black/20 px-3 py-2">
                    <div>
                      <div className="font-numeric text-body font-bold uppercase tracking-widest text-fdc-muted">
                        N/A - Not Applicable
                      </div>
                      <div className="mt-1 text-label font-bold text-fdc-muted/75">
                        ไม่ใช้กับภารกิจนี้
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* 3. Basis for corrections */}
              <div className="grid grid-cols-3 gap-2 items-center">
                <div className="text-xs text-fdc-lime font-bold">3. Basis for Corrections</div>
                <div className="col-span-2">
                  <select className="select-field" value={fo.basisForCorrections} onChange={set('basisForCorrections')} disabled={!canIssue}>
                    {['GFT', 'TFT', 'Digital System', 'Met + VE'].map(b => <option key={b}>{b}</option>)}
                  </select>
                </div>
              </div>

              {/* 4. Distribution */}
              <div className="grid grid-cols-3 gap-2 items-center">
                <div className="text-xs text-fdc-lime font-bold">4. Distribution (Sheaf)</div>
                <div className="col-span-2">
                  <select className="select-field" value={fo.distribution} onChange={set('distribution')} disabled={!canIssue}>
                    {SHEAF_TYPES.map(s => <option key={s} value={s}>{formatSheafLabel(s)}</option>)}
                  </select>
                </div>
              </div>

              {/* 5. Special instructions */}
              <div className="grid grid-cols-3 gap-2 items-start">
                <div className="text-xs text-fdc-lime font-bold pt-1.5">5. Special Instructions</div>
                <div className="col-span-2 grid grid-cols-2 gap-1.5">
                  {SPECIAL_INSTRUCTION_OPTIONS.map((option) => {
                    const checked = selectedSpecialInstructions.includes(option.value);
                    const locked = lockedSpecialInstructionSet.has(option.value);
                    const exclusiveBlocked = option.exclusiveGroup === 'sweepZone'
                      && selectedSweepZoneOption
                      && selectedSweepZoneOption !== option.value;
                    const disabled = !canIssue || locked || exclusiveBlocked;
                    const details = fo.specialInstructionDetails?.[option.value] || {};
                    const spansTwoColumns = option.value === 'SWEEP_ZONE';
                    return (
                      <div
                        key={option.value}
                        className={`flex min-h-[2rem] items-center justify-between gap-2 border px-2 py-1 text-detail font-bold ${spansTwoColumns ? 'col-span-2' : ''} ${
                          locked
                            ? 'border-fdc-amber/60 bg-fdc-amber/10 text-fdc-text'
                            : exclusiveBlocked
                              ? 'border-fdc-muted/20 bg-gray-700/20 text-fdc-muted/50'
                              : 'border-fdc-olive/30 bg-black/20 text-fdc-text'
                        }`}
                        title={locked ? 'Locked by Primary Computation Panel' : undefined}
                      >
                        <label className="flex min-h-[1.5rem] min-w-0 flex-1 items-center gap-2">
                          <input
                            type="checkbox"
                            className="h-3.5 w-3.5 shrink-0 accent-fdc-lime disabled:opacity-60"
                            checked={checked}
                            onChange={() => toggleSpecialInstruction(option.value)}
                            disabled={disabled}
                          />
                          <span className="min-w-0 flex-1 truncate">{option.thai}</span>
                        </label>
                        {checked && option.requiresMils ? (
                          <div className="flex shrink-0 items-center gap-1.5">
                            <input
                              type="number"
                              inputMode="numeric"
                              min={option.value === 'DIRECTION' ? 0 : 1}
                              max={option.value === 'DIRECTION' ? 6399 : undefined}
                              step={1}
                              className="input-field h-6 w-[72px] shrink-0 px-2 py-0 text-right text-detail"
                              value={details.mils ?? ''}
                              onChange={(event) => setSpecialInstructionMils(option.value, event.target.value)}
                              disabled={!canIssue}
                            />
                            <span className="shrink-0 font-numeric text-label uppercase text-fdc-muted">mils</span>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 6. Method of fire for effect */}
              <div className="grid grid-cols-3 gap-2 items-center">
                <div className="text-xs text-fdc-lime font-bold">6. Method of Fire for Effect</div>
                <div className="col-span-2 flex items-center gap-2">
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    step={1}
                    className="input-field w-24 shrink-0 text-right"
                    value={fo.methodOfFireEffect}
                    onChange={set('methodOfFireEffect')}
                    disabled={!canIssue}
                    placeholder="2"
                  />
                  <span className="font-numeric text-detail font-bold uppercase text-fdc-muted">ROUND(S)</span>
                </div>
              </div>

              {/* 7. Projectile in effect */}
              <div className="grid grid-cols-3 gap-2 items-center">
                <div className="text-xs text-fdc-lime font-bold">7. Projectile in Effect</div>
                <div className="col-span-2">
                  <select className="select-field" value={fo.projectileEffect} onChange={set('projectileEffect')} disabled={!canIssue}>
                    {PROJECTILES.map(p => <option key={p} value={p}>{formatProjectileLabel(p, { field: 'thai', includeEnglish: true })}</option>)}
                  </select>
                </div>
              </div>

              {/* 8. Ammunition lot and charge in effect */}
              <div className="grid grid-cols-3 gap-2 items-center">
                <div className="text-xs text-fdc-lime font-bold">8. Lot/Charge in Effect</div>
                <div className="col-span-2 grid grid-cols-2 gap-2">
                  <div>
                    <label className="field-label">งวดงาน</label>
                    <select
                      className="select-field"
                      value={effectLotCharge.lot}
                      onChange={(event) => setEffectLotCharge({ lot: event.target.value })}
                      disabled={!canIssue}
                    >
                      {LOT_OPTIONS.map(option => <option key={option} value={option}>{option}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="field-label">ส่วนบรรจุ</label>
                    <select
                      className="select-field"
                      value={effectLotCharge.charge}
                      onChange={(event) => setEffectLotCharge({ charge: event.target.value })}
                      disabled={!canIssue}
                    >
                      {chargeEffectOptions.map(option => <option key={option} value={option}>{option}</option>)}
                    </select>
                  </div>
                </div>
              </div>

              {/* 9. Fuze in effect */}
              <div className="grid grid-cols-3 gap-2 items-center">
                <div className="text-xs text-fdc-lime font-bold">9. Fuze in Effect</div>
                <div className="col-span-2">
                  <select className="select-field" value={fo.fuzeEffect} onChange={set('fuzeEffect')} disabled={!canIssue}>
                    {FIRE_ORDER_EFFECT_FUZE_TYPES.map(f => <option key={f} value={f}>{formatFuzeLabel(f)}</option>)}
                  </select>
                </div>
              </div>

              {/* 10. Target number (auto) */}
              <div className="grid grid-cols-3 gap-2 items-center">
                <div className="text-xs text-fdc-lime font-bold">10. Target Number</div>
                <div className="col-span-2 data-value text-lg">{nextTargetNumberPreview}</div>
              </div>

            </div>

            {canIssue && (
              <button
                className="btn-primary w-full mt-4"
                type="submit"
                disabled={submitting || !hasSelectedCharge}
                title={!hasSelectedCharge ? 'เลือก CHG ก่อนออก Fire Order' : undefined}
              >
                {submitting ? 'กำลังออกคำสั่ง...' : '⚡ ออกคำสั่งยิง (Issue Fire Order)'}
              </button>
            )}
          </form>
      )}
    </div>
  );
}
