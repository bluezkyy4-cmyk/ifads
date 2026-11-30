import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, ShieldCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../utils/api';
import useGunUserAssignments from '../../hooks/useGunUserAssignments';
import {
  FIRE_ORDER_EFFECT_FUZE_TYPES,
  PROJECTILES,
  SHEAF_TYPES,
  SPECIAL_INSTRUCTION_OPTIONS,
  formatFiringUnitName,
  formatFuzeLabel,
  formatProjectileLabel,
  formatSheafLabel,
} from '../../utils/military';
import { buildMassFireAdjustingElementOptions } from '../../utils/fireOrderIssueDefaults';
import { captureComputationSnapshot } from '../../utils/computationSnapshot';

const EMPTY = {
  adjustRounds: '1',
  projectileAdj: 'HE',
  adjLot: 'ก',
  fuzeAdj: 'QUICK',
  basisForCorrections: 'GFT',
  distribution: 'PARALLEL',
  specialInstructions: [],
  specialInstructionDetails: {},
  methodOfFireEffect: '1',
  projectileEffect: 'HE',
  effectLot: 'ก',
  fuzeEffect: 'QUICK',
};

function requestId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `mass-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function isAdjustFire(mission) {
  const warning = String(mission?.cff?.warningOrder || '').toUpperCase();
  return warning.includes('ADJUST FIRE') || warning.includes('ปรับการยิง');
}

function chargeOf(member) {
  return String(member?.computationSnapshot?.controls?.charge || '').replace(/^(CHG|บจ\.?)\s*/i, '').trim();
}

function combineLotCharge(lot, charge) {
  return [`งวดงาน ${String(lot || '').trim()}`, charge ? `บจ. ${charge}` : ''].filter(Boolean).join(' ');
}

function positiveInteger(value) {
  return /^[1-9]\d*$/.test(String(value || '').trim());
}

function memberTitle(member) {
  return [formatFiringUnitName(member?.unit), member?.firingPoint?.name].filter(Boolean).join(' · ');
}

function lockedInstructions(member) {
  const controls = member?.computationSnapshot?.controls || {};
  return [
    controls.specialCorrectionEnabled ? 'SPECIAL_CORRECTION' : null,
    String(controls.curve ?? '') === '1' ? 'HIGH_ANGLE' : null,
  ].filter(Boolean);
}

function pairedSpecialBasis(member) {
  const fireData = member?.computationSnapshot?.specialCorrectionFireData || {};
  const sourceMode = String(fireData.sourceMode || '').toLowerCase();
  if (sourceMode === 'registration') return 'REGISTRATION';
  if (sourceMode === 'met') return 'MET';
  return 'NONE';
}

function pairedSpecialDistribution(member) {
  const mode = String(member?.computationSnapshot?.specialCorrectionFireData?.specialMode || '');
  return mode === 'converge' ? 'CONVERGED' : 'SPECIAL';
}

export default function MassFireOrderPanel({
  mission,
  higherStation,
  members,
  onSuccess,
}) {
  const [form, setForm] = useState(EMPTY);
  const [adjustingSelection, setAdjustingSelection] = useState('');
  const [surveyConfirmed, setSurveyConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const requestIdRef = useRef(requestId());
  const leftMember = members?.[0] || null;
  const rightMember = members?.[1] || null;
  const adjustFire = isAdjustFire(mission);
  const pairedSpecial = Boolean(
    members?.length === 2
    && members.every((member) => member?.computationSnapshot?.controls?.specialCorrectionEnabled)
  );
  const leftAssignments = useGunUserAssignments({
    scenarioId: mission?.scenarioId,
    firingUnitId: leftMember?.unit?.id,
    enabled: Boolean(adjustFire && mission?.scenarioId && leftMember?.unit?.id),
  });
  const rightAssignments = useGunUserAssignments({
    scenarioId: mission?.scenarioId,
    firingUnitId: rightMember?.unit?.id,
    enabled: Boolean(adjustFire && mission?.scenarioId && rightMember?.unit?.id),
  });
  const assignmentSets = [leftAssignments, rightAssignments];
  const adjustingOptions = useMemo(() => buildMassFireAdjustingElementOptions(
    members,
    assignmentSets,
  ), [leftAssignments.assignments, members, rightAssignments.assignments]);
  const selectedAdjustingOption = useMemo(() => (
    adjustingOptions.find((option) => option.key === adjustingSelection) || null
  ), [adjustingOptions, adjustingSelection]);

  useEffect(() => {
    requestIdRef.current = requestId();
    setForm(EMPTY);
    setSurveyConfirmed(false);
    setAdjustingSelection('');
  }, [mission?.id, higherStation?.id]);

  useEffect(() => {
    if (!adjustFire) return;
    setAdjustingSelection((current) => (
      adjustingOptions.some((option) => option.key === current)
        ? current
        : (adjustingOptions[0]?.key || '')
    ));
  }, [adjustFire, adjustingOptions]);

  useEffect(() => {
    if (!pairedSpecial) return;
    setForm((current) => ({
      ...current,
      basisForCorrections: pairedSpecialBasis(leftMember),
      distribution: pairedSpecialDistribution(leftMember),
    }));
  }, [leftMember, pairedSpecial]);

  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));

  function toggleInstruction(value) {
    setForm((current) => {
      const selected = new Set(current.specialInstructions || []);
      const option = SPECIAL_INSTRUCTION_OPTIONS.find((candidate) => candidate.value === value);
      if (selected.has(value)) selected.delete(value);
      else {
        if (option?.exclusiveGroup) {
          SPECIAL_INSTRUCTION_OPTIONS
            .filter((candidate) => candidate.exclusiveGroup === option.exclusiveGroup)
            .forEach((candidate) => selected.delete(candidate.value));
        }
        selected.add(value);
      }
      const nextDetails = { ...(current.specialInstructionDetails || {}) };
      Object.keys(nextDetails).forEach((key) => {
        if (!selected.has(key)) delete nextDetails[key];
      });
      return { ...current, specialInstructions: [...selected], specialInstructionDetails: nextDetails };
    });
  }

  function setInstructionMils(value, mils) {
    setForm((current) => ({
      ...current,
      specialInstructionDetails: {
        ...(current.specialInstructionDetails || {}),
        [value]: { mils },
      },
    }));
  }

  const specialInstructionError = useMemo(() => {
    const selected = new Set(form.specialInstructions || []);
    for (const option of SPECIAL_INSTRUCTION_OPTIONS) {
      if (!option.requiresMils || !selected.has(option.value)) continue;
      const raw = form.specialInstructionDetails?.[option.value]?.mils;
      const rawText = raw == null ? '' : String(raw).trim();
      const numeric = Number(rawText);
      if (!rawText || !Number.isInteger(numeric)) return `${option.thai} ต้องกรอก mils เป็นจำนวนเต็ม`;
      if (option.value === 'DIRECTION' && (numeric < 0 || numeric > 6399)) return 'มุมภาคต้องอยู่ระหว่าง 0-6399 mils';
      if (option.exclusiveGroup === 'sweepZone' && numeric <= 0) return `${option.thai} ต้องมากกว่า 0 mils`;
    }
    return '';
  }, [form.specialInstructionDetails, form.specialInstructions]);

  const assignmentsReady = !adjustFire || Boolean(selectedAdjustingOption);
  const canSubmit = surveyConfirmed
    && positiveInteger(form.methodOfFireEffect)
    && (!adjustFire || positiveInteger(form.adjustRounds))
    && assignmentsReady
    && !specialInstructionError
    && members.every((member) => chargeOf(member));
  const targetNumberDisplay = mission?.targetNumber
    || mission?.cff?.targetNumber
    || `CFF#${mission?.cffNumber || '—'}`;

  async function submit(event) {
    event.preventDefault();
    if (specialInstructionError) {
      toast.error(specialInstructionError);
      return;
    }
    if (!canSubmit || submitting) return;
    const unitToFireName = String(higherStation?.massFireUnitName || '').trim();
    if (!unitToFireName) {
      toast.error('Higher Level FDC ต้องกรอกนามหน่วยยิงก่อน');
      return;
    }
    setSubmitting(true);
    try {
      const commonFireOrder = {
        unitToFire: 'BATTERY',
        unitToFireName,
        adjustRounds: form.adjustRounds,
        projectileAdj: form.projectileAdj,
        fuzeAdj: form.fuzeAdj,
        basisForCorrections: form.basisForCorrections,
        distribution: form.distribution,
        specialInstructions: form.specialInstructions,
        specialInstructionDetails: Object.fromEntries(
          Object.entries(form.specialInstructionDetails || {}).map(([key, detail]) => [key, { mils: Math.trunc(Number(detail?.mils)) }])
        ),
        methodOfFireEffect: form.methodOfFireEffect,
        projectileEffect: form.projectileEffect,
        fuzeEffect: form.fuzeEffect,
      };
      const payloadMembers = members.map((member) => {
        const charge = chargeOf(member);
        const instructions = [...new Set([...form.specialInstructions, ...lockedInstructions(member)])];
        return {
          side: member.side,
          firingUnitId: member.unit.id,
          firingPointId: member.firingPoint.id,
          computationSnapshot: captureComputationSnapshot(member.computationSnapshot),
          fireOrder: {
            ...commonFireOrder,
            adjustingElement: adjustFire && selectedAdjustingOption?.firingUnitId === String(member.unit.id)
              ? selectedAdjustingOption.value
              : '',
            lotChgAdj: adjustFire ? combineLotCharge(form.adjLot, charge) : '',
            lotChgEffect: combineLotCharge(form.effectLot, charge),
            ...(pairedSpecial ? {
              basisForCorrections: pairedSpecialBasis(member),
              distribution: pairedSpecialDistribution(member),
            } : {}),
            specialInstructions: instructions,
            ...(!adjustFire ? {
              adjustingElement: '', adjustRounds: '', projectileAdj: '', lotChgAdj: '', fuzeAdj: '',
            } : {}),
          },
        };
      });
      const { data } = await api.put(`/missions/${mission.id}/mass-fire-order`, {
        requestId: requestIdRef.current,
        higherFireStationId: higherStation.id,
        surveyConfirmation: { confirmed: true },
        commonFireOrder,
        adjustingContext: adjustFire && selectedAdjustingOption ? {
          side: selectedAdjustingOption.side,
          firingUnitId: selectedAdjustingOption.firingUnitId,
          firingPointId: selectedAdjustingOption.firingPointId,
          adjustingElement: selectedAdjustingOption.value,
        } : null,
        members: payloadMembers,
      });
      toast.success(`Mass Fire ${data?.mission?.targetNumber || ''} ออกให้ 2 หน่วยแล้ว`);
      onSuccess?.(data);
    } catch (error) {
      toast.error(error.response?.data?.error || 'Mass Fire ไม่สำเร็จ');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="mass-fire-order-form" onSubmit={submit}>
      <div className="mass-fire-order-lines">
        <section className="mass-fire-order-line">
          <div className="mass-fire-order-label">1. Unit to Fire</div>
          <div className="mass-fire-order-content">
            <div className="mass-fire-readout">{higherStation?.massFireUnitName || '—'}</div>
            <div className="mass-fire-member-lines" aria-label="Firing Units">
              {members.map((member) => (
                <div key={member.unit.id} className="mass-fire-member-line">
                  <div className="mass-fire-member-name">
                    <strong>{member.side}</strong>
                    <span>{memberTitle(member)}</span>
                  </div>
                  <dl className="mass-fire-member-meta">
                    <div><dt>GUNS</dt><dd>{member.unit.gunCount || 4}</dd></div>
                    <div><dt>AOL</dt><dd>{member.firingPoint.azimuthOfLay ?? '—'}</dd></div>
                  </dl>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className={`mass-fire-order-line ${adjustFire ? '' : 'is-not-applicable'}`}>
          <div className="mass-fire-order-label">2. Adjusting Element</div>
          {adjustFire ? (
            <div className="mass-fire-order-content">
              <div className="mass-fire-adjusting-selection">
                <label className="mass-fire-field">
                  <span>Adjusting Element *</span>
                  <select
                    value={adjustingSelection}
                    onChange={(event) => setAdjustingSelection(event.target.value)}
                    disabled={assignmentSets.some((set) => set.loading) || adjustingOptions.length === 0}
                  >
                    {adjustingOptions.length === 0 && <option value="">ไม่พบ Gun User ที่ match ในทั้งสองหน่วย</option>}
                    {adjustingOptions.map((option) => (
                      <option key={option.key} value={option.key}>{option.label}</option>
                    ))}
                  </select>
                </label>
                <p className="mass-fire-adjusting-help">
                  ใช้ปืนนี้เพียงกระบอกเดียวตลอดช่วงปรับการยิง และเปลี่ยนเป็นทุกกระบอกของทั้งสองหน่วยเมื่อสั่งยิงหาผล
                </p>
                <div className="mass-fire-adjusting-charges" aria-label="ส่วนบรรจุของหน่วยยิง">
                  {members.map((member) => (
                    <div key={member.unit.id} className="mass-fire-adjusting-charge">
                      <span><strong>{member.side}</strong> {memberTitle(member)}</span>
                      <b>บจ. {chargeOf(member) || '—'}</b>
                    </div>
                  ))}
                </div>
              </div>
              <div className="mass-fire-field-grid">
                <label className="mass-fire-field"><span>Rounds in Adj *</span><input type="text" inputMode="numeric" value={form.adjustRounds} onChange={set('adjustRounds')} /></label>
                <label className="mass-fire-field"><span>Projectile (Adj)</span><select value={form.projectileAdj} onChange={set('projectileAdj')}>{PROJECTILES.map((value) => <option key={value} value={value}>{formatProjectileLabel(value, { field: 'thai', includeEnglish: true })}</option>)}</select></label>
                <label className="mass-fire-field"><span>งวดงาน (Adj)</span><input value={form.adjLot} maxLength={1} onChange={set('adjLot')} /></label>
                <label className="mass-fire-field"><span>Fuze (Adj)</span><select value={form.fuzeAdj} onChange={set('fuzeAdj')}>{FIRE_ORDER_EFFECT_FUZE_TYPES.map((value) => <option key={value} value={value}>{formatFuzeLabel(value)}</option>)}</select></label>
              </div>
            </div>
          ) : (
            <div className="mass-fire-not-applicable">
              <strong>N/A - Not Applicable</strong>
              <span>ไม่ใช้กับภารกิจนี้</span>
            </div>
          )}
        </section>

        <section className="mass-fire-order-line">
          <div className="mass-fire-order-label">3. Basis for Corrections</div>
          {pairedSpecial ? (
            <div className="mass-fire-order-content mass-fire-special-locked-grid">
              {members.map((member) => <div key={member.side} className="mass-fire-readout"><strong>{member.side}</strong> · {pairedSpecialBasis(member)}</div>)}
            </div>
          ) : (
            <label className="mass-fire-field mass-fire-order-content"><span className="sr-only">Basis for Corrections</span><select value={form.basisForCorrections} onChange={set('basisForCorrections')}><option value="GFT">GFT</option><option value="REGISTRATION">REGISTRATION</option><option value="MET">MET</option><option value="NONE">ไม่ใช้ตัวแก้</option></select></label>
          )}
        </section>

        <section className="mass-fire-order-line">
          <div className="mass-fire-order-label">4. Distribution (Sheaf)</div>
          {pairedSpecial ? (
            <div className="mass-fire-order-content mass-fire-readout">LOCKED · {formatSheafLabel(pairedSpecialDistribution(leftMember))}</div>
          ) : (
            <label className="mass-fire-field mass-fire-order-content"><span className="sr-only">Distribution (Sheaf)</span><select value={form.distribution} onChange={set('distribution')}>{SHEAF_TYPES.map((value) => <option key={value} value={value}>{formatSheafLabel(value)}</option>)}</select></label>
          )}
        </section>

        <section className="mass-fire-order-line">
          <div className="mass-fire-order-label">5. Special Instructions</div>
          <div className="mass-fire-order-content">
            <div className="mass-fire-special-options">
              {SPECIAL_INSTRUCTION_OPTIONS.map((option) => {
                const checked = form.specialInstructions.includes(option.value);
                const detail = form.specialInstructionDetails?.[option.value] || {};
                return (
                  <div key={option.value} className={`mass-fire-special-option ${checked ? 'is-selected' : ''}`}>
                    <label>
                      <input type="checkbox" checked={checked} onChange={() => toggleInstruction(option.value)} />
                      <span>{option.thai}</span>
                    </label>
                    {checked && option.requiresMils ? (
                      <span className="mass-fire-special-mils">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={detail.mils ?? ''}
                          onChange={(event) => setInstructionMils(option.value, event.target.value)}
                          aria-label={`${option.thai} mils`}
                        />
                        <small>mils</small>
                      </span>
                    ) : null}
                  </div>
                );
              })}
            </div>
            {specialInstructionError ? <p className="mass-fire-form-error" role="alert">{specialInstructionError}</p> : null}
          </div>
        </section>

        <section className="mass-fire-order-line">
          <div className="mass-fire-order-label">6. Method of Fire for Effect</div>
          <div className="mass-fire-order-content mass-fire-rounds-field">
            <label className="mass-fire-field"><span className="sr-only">Method of Fire for Effect</span><input type="text" inputMode="numeric" value={form.methodOfFireEffect} onChange={set('methodOfFireEffect')} /></label>
            <span>ROUND(S)</span>
          </div>
        </section>

        <section className="mass-fire-order-line">
          <div className="mass-fire-order-label">7. Projectile in Effect</div>
          <label className="mass-fire-field mass-fire-order-content"><span className="sr-only">Projectile in Effect</span><select value={form.projectileEffect} onChange={set('projectileEffect')}>{PROJECTILES.map((value) => <option key={value} value={value}>{formatProjectileLabel(value, { field: 'thai', includeEnglish: true })}</option>)}</select></label>
        </section>

        <section className="mass-fire-order-line">
          <div className="mass-fire-order-label">8. Lot/Charge in Effect</div>
          <div className="mass-fire-order-content mass-fire-effect-ammunition">
            <label className="mass-fire-field"><span>งวดงาน</span><input value={form.effectLot} maxLength={1} onChange={set('effectLot')} /></label>
            <div className="mass-fire-charge-lines">
              {members.map((member) => (
                <div key={member.unit.id} className="mass-fire-charge-line">
                  <span><strong>{member.side}</strong> {formatFiringUnitName(member.unit)}</span>
                  <label className="mass-fire-field">
                    <span>ส่วนบรรจุ</span>
                    <input value={chargeOf(member) || '—'} readOnly aria-readonly="true" />
                  </label>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mass-fire-order-line">
          <div className="mass-fire-order-label">9. Fuze in Effect</div>
          <label className="mass-fire-field mass-fire-order-content"><span className="sr-only">Fuze in Effect</span><select value={form.fuzeEffect} onChange={set('fuzeEffect')}>{FIRE_ORDER_EFFECT_FUZE_TYPES.map((value) => <option key={value} value={value}>{formatFuzeLabel(value)}</option>)}</select></label>
        </section>

        <section className="mass-fire-order-line">
          <div className="mass-fire-order-label">10. Target Number</div>
          <div className="mass-fire-order-content mass-fire-target-number">{targetNumberDisplay}</div>
        </section>
      </div>

      <label className={`mass-fire-survey-confirm ${surveyConfirmed ? 'is-confirmed' : ''}`}>
        <input type="checkbox" checked={surveyConfirmed} onChange={(event) => setSurveyConfirmed(event.target.checked)} />
        <ShieldCheck size={22} aria-hidden="true" />
        <span><strong>ยืนยัน Common Survey / Common Azimuth</strong><small>ตรวจแล้วว่า FP, พิกัด, Altitude, AOL และ CHG ของทั้งสองหน่วยถูกต้อง</small></span>
      </label>

      <button type="submit" className="mass-fire-submit" disabled={!canSubmit || submitting}>
        <CheckCircle2 size={19} aria-hidden="true" />
        <span>{submitting ? 'กำลังออก Mass Fire...' : 'ยืนยันออกคำสั่งยิง 2 หน่วยพร้อมกัน'}</span>
      </button>
    </form>
  );
}
