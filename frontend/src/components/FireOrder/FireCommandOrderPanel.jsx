import React, { useEffect, useState } from 'react';
import api from '../../utils/api';
import { useScenario } from '../../context/ScenarioContext';
import { useAuth } from '../../context/AuthContext';
import toast from 'react-hot-toast';
import {
  ADJ_PIECES,
  BASIS_FOR_CORRECTIONS,
  CHARGES,
  DEFAULT_FIRE_ORDER_CHARGE,
  DEFAULT_FIRE_ORDER_LOT,
  FIRE_ORDER_EFFECT_FUZE_TYPES,
  FUZE_TYPES,
  LOT_OPTIONS,
  METHOD_OF_CONTROL,
  PROJECTILES,
  SHEAF_TYPES,
  SPECIAL_INSTRUCTION_OPTIONS,
  UNITS_TO_FIRE,
  WARNING_ORDERS,
  combineFireOrderLotCharge,
  formatChargeThaiLabel,
  formatFuzeLabel,
  formatProjectileLabel,
  formatSheafLabel,
  getSpecialInstructionValueList,
  formatUnitToFireLabel,
  normalizeFireOrderEffectFuze,
  normalizeFireOrderLot,
  normalizeSheafType,
  normalizeSpecialInstructions,
  normalizeUnitToFire,
  parseFireOrderLotCharge,
} from '../../utils/military';

export const DEFAULT_FC = {
  warningOrder: 'ADJUST FIRE',
  projectile: 'HE',
  lotAmmo: 'LOT A/H',
  charge: 'CHG 4',
  fuze: 'QUICK',
  specialInstructions: 'WHEN READY',
  methodOfFFE: '2 ROUNDS',
};

export const DEFAULT_FO = {
  unitToFire: '1ST_PLT',
  adjPiece: '#3',
  adjRounds: '1',
  adjShell: 'HE',
  adjLot: 'LOT A/H',
  adjCharge: 'CHG 4',
  adjFuze: 'QUICK',
  basisForCorrections: 'GFT',
  distribution: 'PARALLEL',
  specialInstructions: [],
  methodOfFFE: '2 ROUNDS',
  shellFFE: 'HE',
  lotFFE: DEFAULT_FIRE_ORDER_LOT,
  chargeFFE: DEFAULT_FIRE_ORDER_CHARGE,
  fuzeFFE: 'QUICK',
};

function splitLotCharge(value, fallbackLot = 'LOT A/H', fallbackCharge = 'CHG 4') {
  const text = String(value || '').trim();
  if (!text) return { lot: fallbackLot, charge: fallbackCharge };
  const match = text.match(/\bCHG\s*\S+/i);
  if (!match) return { lot: text, charge: fallbackCharge };
  const charge = match[0].toUpperCase().replace(/\s+/, ' ');
  const lot = text.replace(match[0], '').trim() || fallbackLot;
  return { lot, charge };
}

export function normalizeFireOrderSop(value = {}) {
  const adj = splitLotCharge(value.adjLotChg, DEFAULT_FO.adjLot, DEFAULT_FO.adjCharge);
  const ffe = parseFireOrderLotCharge(
    value.lotChgFFE || combineFireOrderLotCharge(value.lotFFE, value.chargeFFE),
    { fallbackLot: DEFAULT_FO.lotFFE, fallbackCharge: DEFAULT_FO.chargeFFE },
  );
  return {
    ...DEFAULT_FO,
    ...value,
    unitToFire: normalizeUnitToFire(value.unitToFire || DEFAULT_FO.unitToFire) || DEFAULT_FO.unitToFire,
    distribution: normalizeSheafType(value.distribution || DEFAULT_FO.distribution) || DEFAULT_FO.distribution,
    specialInstructions: normalizeSpecialInstructions(value.specialInstructions),
    adjLot: value.adjLot || adj.lot,
    adjCharge: value.adjCharge || adj.charge,
    adjFuze: normalizeFireOrderEffectFuze(value.adjFuze || DEFAULT_FO.adjFuze, DEFAULT_FO.adjFuze),
    lotFFE: normalizeFireOrderLot(value.lotFFE || ffe.lot, DEFAULT_FO.lotFFE),
    chargeFFE: formatChargeThaiLabel(value.chargeFFE || ffe.charge) || DEFAULT_FO.chargeFFE,
    fuzeFFE: normalizeFireOrderEffectFuze(value.fuzeFFE || DEFAULT_FO.fuzeFFE, DEFAULT_FO.fuzeFFE),
  };
}

export function getUnitSop(scenario, unitId) {
  const unit = (scenario?.firingUnits || []).find((item) => item.id === unitId);
  const slot = unit?.sop || scenario?.sop?.units?.[unitId];
  return {
    fireCommand: { ...DEFAULT_FC, ...(slot?.fireCommand || {}) },
    fireOrder: normalizeFireOrderSop(slot?.fireOrder || {}),
  };
}

function SopRow({ label, sublabel, children }) {
  return (
    <tr className="border-b border-fdc-olive/20 last:border-0">
      <td className="py-2 pr-3 align-middle w-[46%]">
        <div className="text-detail font-bold tracking-wide text-fdc-lime uppercase leading-tight">{label}</div>
        {sublabel && <div className="text-label text-fdc-muted leading-tight mt-0.5">{sublabel}</div>}
      </td>
      <td className="py-1.5 align-middle">{children}</td>
    </tr>
  );
}

function SopGroup({ label, sublabel }) {
  return (
    <tr className="border-b border-fdc-olive/30">
      <td colSpan={2} className="pt-3 pb-1 px-0">
        <div className="flex items-center gap-2">
          <div className="text-detail font-bold tracking-wide text-fdc-lime uppercase leading-tight">{label}</div>
          {sublabel && <div className="text-label text-fdc-muted leading-tight">{sublabel}</div>}
        </div>
      </td>
    </tr>
  );
}

function SopSubRow({ label, children }) {
  return (
    <tr className="border-b border-fdc-olive/15 last:border-fdc-olive/25">
      <td className="py-1.5 pr-3 align-middle w-[46%] pl-3">
        <div className="text-label font-bold tracking-wide text-fdc-muted/80 uppercase leading-tight">{label}</div>
      </td>
      <td className="py-1 align-middle">{children}</td>
    </tr>
  );
}

function SopSelect({ value, onChange, options, disabled, formatOption = (option) => option }) {
  return (
    <select
      className="w-full min-w-0 border border-fdc-olive/40 bg-fdc-black/80 px-2 py-1 text-detail font-numeric font-bold text-fdc-neon-yellow outline-none transition-colors focus:border-fdc-lime/60 disabled:opacity-50"
      value={value}
      onChange={onChange}
      disabled={disabled}
    >
      {options.map(o => <option key={o} value={o}>{formatOption(o)}</option>)}
    </select>
  );
}

function SopInput({ value, onChange, placeholder, disabled }) {
  return (
    <input
      className="w-full min-w-0 border border-fdc-olive/40 bg-fdc-black/80 px-2 py-1 text-detail font-numeric font-bold text-fdc-neon-yellow outline-none transition-colors focus:border-fdc-lime/60 disabled:opacity-50"
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      disabled={disabled}
    />
  );
}

function SopCheckboxGroup({ value, onToggle, options, disabled }) {
  const selected = getSpecialInstructionValueList(value);
  return (
    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
      {options.map(option => (
        <label
          key={option.value}
          className="flex min-h-[1.9rem] items-center gap-2 border border-fdc-olive/30 bg-fdc-black/60 px-2 py-1 text-label font-bold text-fdc-neon-yellow"
        >
          <input
            type="checkbox"
            className="h-3.5 w-3.5 accent-fdc-lime"
            checked={selected.includes(option.value)}
            onChange={() => onToggle(option.value)}
            disabled={disabled}
          />
          <span>{option.thai}</span>
        </label>
      ))}
    </div>
  );
}

export default function FireCommandOrderPanel({ selectedUnitId }) {
  const { scenario, loadScenario } = useScenario();
  const { user } = useAuth();
  const [fc, setFc] = useState(DEFAULT_FC);
  const [fo, setFo] = useState(DEFAULT_FO);
  const [savingFC, setSavingFC] = useState(false);
  const [dirtyFC, setDirtyFC] = useState(false);
  const [savingFO, setSavingFO] = useState(false);
  const [dirtyFO, setDirtyFO] = useState(false);

  const selectedUnit = (scenario?.firingUnits || []).find(u => u.id === selectedUnitId);

  useEffect(() => {
    if (!selectedUnitId) return;
    const { fireCommand, fireOrder } = getUnitSop(scenario, selectedUnitId);
    setFc(fireCommand);
    setFo(fireOrder);
    setDirtyFC(false);
    setDirtyFO(false);
  }, [selectedUnitId, scenario?.id, selectedUnit?.sop]);

  const canEdit = ['ADMIN', 'FDO', 'COMPUTER'].includes(user.role);

  function updateFC(field, value) {
    setFc(prev => ({ ...prev, [field]: value }));
    setDirtyFC(true);
  }

  function updateFO(field, value) {
    setFo(prev => ({ ...prev, [field]: value }));
    setDirtyFO(true);
  }

  function toggleFoSpecialInstruction(value) {
    setFo((prev) => {
      const selected = getSpecialInstructionValueList(prev.specialInstructions);
      const next = selected.includes(value)
        ? selected.filter(item => item !== value)
        : [...selected, value];
      return { ...prev, specialInstructions: getSpecialInstructionValueList(next) };
    });
    setDirtyFO(true);
  }

  async function saveFC() {
    if (!scenario || !selectedUnitId) return;
    setSavingFC(true);
    try {
      const currentUnitSop = selectedUnit?.sop || scenario?.sop?.units?.[selectedUnitId] || {};
      await api.put(`/firing-units/${selectedUnitId}`, {
        sop: {
          ...currentUnitSop,
          fireCommand: fc,
        },
      });
      await loadScenario();
      setDirtyFC(false);
      toast.success('บันทึก Fire Command SOP แล้ว');
    } catch {
      toast.error('บันทึกไม่สำเร็จ');
    } finally {
      setSavingFC(false);
    }
  }

  async function saveFO() {
    if (!scenario || !selectedUnitId) return;
    setSavingFO(true);
    try {
      const currentUnitSop = selectedUnit?.sop || scenario?.sop?.units?.[selectedUnitId] || {};
      await api.put(`/firing-units/${selectedUnitId}`, {
        sop: {
          ...currentUnitSop,
          fireOrder: {
            ...fo,
            distribution: normalizeSheafType(fo.distribution) || DEFAULT_FO.distribution,
            adjFuze: normalizeFireOrderEffectFuze(fo.adjFuze, DEFAULT_FO.adjFuze),
            specialInstructions: getSpecialInstructionValueList(fo.specialInstructions),
          },
        },
      });
      await loadScenario();
      setDirtyFO(false);
      toast.success('บันทึก Fire Order SOP แล้ว');
    } catch {
      toast.error('บันทึกไม่สำเร็จ');
    } finally {
      setSavingFO(false);
    }
  }

  if (!selectedUnitId) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-center text-fdc-muted">
          <div className="text-detail font-bold tracking-widest uppercase mb-1">เลือกหน่วยยิง</div>
          <div className="text-label">คลิกหน่วยยิงจากแถบซ้ายเพื่อตั้งค่า SOP</div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col gap-0 overflow-hidden">
      {/* Header bar */}
      <div className="flex shrink-0 items-center gap-3 border-b border-fdc-olive/30 px-4 py-2">
        <span className="font-condensed text-detail font-bold tracking-widest uppercase text-fdc-neon-yellow">
          {selectedUnit?.callSign || '—'}
        </span>
        {selectedUnit?.unitName && (
          <span className="text-label text-fdc-muted">{selectedUnit.unitName}</span>
        )}
        <span className="ml-auto text-label font-bold tracking-widest uppercase text-fdc-muted">
          SOP — {scenario?.name || '—'}
        </span>
      </div>

      {/* Two-panel grid */}
      <div className="grid min-h-0 flex-1 grid-cols-2 gap-0 overflow-hidden">

        {/* RIGHT — Standard Fire Command */}
        <div className="order-2 flex flex-col overflow-hidden">
          <div className="shrink-0 border-b border-fdc-olive/30 bg-fdc-dark/60 px-4 py-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-condensed text-detail font-bold tracking-widest uppercase text-fdc-neon-yellow">
                  Standard Fire Command
                </div>
                <div className="mt-0.5 text-label text-fdc-muted">คำสั่งยิงมาตรฐาน → หน่วยยิง</div>
              </div>
              {canEdit && (
                <button
                  type="button"
                  onClick={saveFC}
                  disabled={savingFC || !dirtyFC}
                  className="shrink-0 rounded border border-fdc-olive/50 bg-fdc-olive/10 px-3 py-1 text-label font-bold tracking-wider uppercase text-fdc-neon-yellow transition-colors hover:border-fdc-lime/60 hover:bg-fdc-lime/10 disabled:cursor-not-allowed disabled:opacity-35"
                >
                  {savingFC ? 'กำลังบันทึก...' : dirtyFC ? 'บันทึก ★' : 'บันทึก'}
                </button>
              )}
            </div>
          </div>
          <div className="overflow-auto px-4 py-2">
            <table className="w-full border-collapse">
              <tbody>
                <SopRow label="1. Warning Order" sublabel="คำสั่งเตือน">
                  <SopSelect
                    value={fc.warningOrder}
                    onChange={e => updateFC('warningOrder', e.target.value)}
                    options={WARNING_ORDERS}
                    disabled={!canEdit}
                  />
                </SopRow>
                <SopRow label="4. Projectile" sublabel="ชนิดกระสุน">
                  <SopSelect
                    value={fc.projectile}
                    onChange={e => updateFC('projectile', e.target.value)}
                    options={PROJECTILES}
                    formatOption={option => formatProjectileLabel(option, { field: 'thai', includeEnglish: true })}
                    disabled={!canEdit}
                  />
                </SopRow>
                <SopRow label="5. Ammunition Lot" sublabel="งวดดิน">
                  <SopInput
                    value={fc.lotAmmo}
                    onChange={e => updateFC('lotAmmo', e.target.value)}
                    placeholder="LOT A/H"
                    disabled={!canEdit}
                  />
                </SopRow>
                <SopRow label="6. Charge" sublabel="ดิน">
                  <SopSelect
                    value={fc.charge}
                    onChange={e => updateFC('charge', e.target.value)}
                    options={CHARGES}
                    disabled={!canEdit}
                  />
                </SopRow>
                <SopRow label="7. Fuze" sublabel="ชนวน">
                  <SopSelect
                    value={fc.fuze}
                    onChange={e => updateFC('fuze', e.target.value)}
                    options={FUZE_TYPES}
                    formatOption={formatFuzeLabel}
                    disabled={!canEdit}
                  />
                </SopRow>
                <SopRow label="3. Special Instructions" sublabel="คำสั่งพิเศษ">
                  <SopSelect
                    value={fc.specialInstructions}
                    onChange={e => updateFC('specialInstructions', e.target.value)}
                    options={METHOD_OF_CONTROL}
                    disabled={!canEdit}
                  />
                </SopRow>
                <SopRow label="11. Method of FFE" sublabel="วิธียิงเพื่อผล">
                  <SopInput
                    value={fc.methodOfFFE}
                    onChange={e => updateFC('methodOfFFE', e.target.value)}
                    placeholder="2 ROUNDS"
                    disabled={!canEdit}
                  />
                </SopRow>
                <tr>
                  <td colSpan={2} className="pt-4 pb-1">
                    <div className="text-micro text-fdc-muted/60 leading-snug">
                      องค์ประกอบที่ 2 (Pieces), 9 (Deflection), 10 (Quadrant) คำนวณจากภารกิจ<br />
                      องค์ประกอบที่ 8 (Fuze Setting) ใช้เฉพาะ TIME/MTSQ
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* LEFT — Standard Fire Order */}
        <div className="order-1 flex flex-col overflow-hidden border-r border-fdc-olive/25">
          <div className="shrink-0 border-b border-fdc-olive/30 bg-fdc-dark/60 px-4 py-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-condensed text-detail font-bold tracking-widest uppercase text-fdc-neon-yellow">
                  Standard Fire Order
                </div>
                <div className="mt-0.5 text-label text-fdc-muted">คำสั่งการยิงมาตรฐาน (10 องค์ประกอบ)</div>
              </div>
              {canEdit && (
                <button
                  type="button"
                  onClick={saveFO}
                  disabled={savingFO || !dirtyFO}
                  className="shrink-0 rounded border border-fdc-olive/50 bg-fdc-olive/10 px-3 py-1 text-label font-bold tracking-wider uppercase text-fdc-neon-yellow transition-colors hover:border-fdc-lime/60 hover:bg-fdc-lime/10 disabled:cursor-not-allowed disabled:opacity-35"
                >
                  {savingFO ? 'กำลังบันทึก...' : dirtyFO ? 'บันทึก ★' : 'บันทึก'}
                </button>
              )}
            </div>
          </div>
          <div className="overflow-auto px-4 py-2">
            <table className="w-full border-collapse">
              <tbody>
                <SopRow label="1. Unit to Fire" sublabel="หน่วยยิง">
                  <SopSelect
                    value={fo.unitToFire}
                    onChange={e => updateFO('unitToFire', e.target.value)}
                    options={UNITS_TO_FIRE}
                    formatOption={formatUnitToFireLabel}
                    disabled={!canEdit}
                  />
                </SopRow>
                <SopGroup label="2. Adjusting Element" sublabel="— กระบอกที่ปรับ" />
                <SopSubRow label="Piece / กระบอก">
                  <SopSelect
                    value={fo.adjPiece}
                    onChange={e => updateFO('adjPiece', e.target.value)}
                    options={ADJ_PIECES}
                    disabled={!canEdit}
                  />
                </SopSubRow>
                <SopSubRow label="Rounds / นัด">
                  <SopInput
                    value={fo.adjRounds}
                    onChange={e => updateFO('adjRounds', e.target.value)}
                    placeholder="1"
                    disabled={!canEdit}
                  />
                </SopSubRow>
                <SopSubRow label="Shell / กระสุน">
                  <SopSelect
                    value={fo.adjShell}
                    onChange={e => updateFO('adjShell', e.target.value)}
                    options={PROJECTILES}
                    formatOption={option => formatProjectileLabel(option, { field: 'thai', includeEnglish: true })}
                    disabled={!canEdit}
                  />
                </SopSubRow>
                <SopSubRow label="Lot / งวด">
                  <SopInput
                    value={fo.adjLot}
                    onChange={e => updateFO('adjLot', e.target.value)}
                    placeholder="LOT A/H"
                    disabled={!canEdit}
                  />
                </SopSubRow>
                <SopSubRow label="Charge / ส่วนบรรจุ">
                  <SopSelect
                    value={fo.adjCharge}
                    onChange={e => updateFO('adjCharge', e.target.value)}
                    options={CHARGES}
                    disabled={!canEdit}
                  />
                </SopSubRow>
                <SopSubRow label="Fuze / ชนวน">
                  <SopSelect
                    value={fo.adjFuze}
                    onChange={e => updateFO('adjFuze', e.target.value)}
                    options={FIRE_ORDER_EFFECT_FUZE_TYPES}
                    formatOption={formatFuzeLabel}
                    disabled={!canEdit}
                  />
                </SopSubRow>
                <SopRow label="3. Basis for Corr" sublabel="หลักฐานการแก้">
                  <SopSelect
                    value={fo.basisForCorrections}
                    onChange={e => updateFO('basisForCorrections', e.target.value)}
                    options={BASIS_FOR_CORRECTIONS}
                    disabled={!canEdit}
                  />
                </SopRow>
                <SopRow label="4. Distribution" sublabel="การกระจาย">
                  <SopSelect
                    value={fo.distribution}
                    onChange={e => updateFO('distribution', e.target.value)}
                    options={SHEAF_TYPES}
                    formatOption={formatSheafLabel}
                    disabled={!canEdit}
                  />
                </SopRow>
                <SopRow label="5. Special Instr" sublabel="คำสั่งพิเศษ">
                  <SopCheckboxGroup
                    value={fo.specialInstructions}
                    onToggle={toggleFoSpecialInstruction}
                    options={SPECIAL_INSTRUCTION_OPTIONS}
                    disabled={!canEdit}
                  />
                </SopRow>
                <SopRow label="6. Method of FFE" sublabel="วิธียิงเพื่อผล">
                  <SopInput
                    value={fo.methodOfFFE}
                    onChange={e => updateFO('methodOfFFE', e.target.value)}
                    placeholder="2 ROUNDS"
                    disabled={!canEdit}
                  />
                </SopRow>
                <SopRow label="7. Shell (FFE)" sublabel="กระสุน FFE">
                  <SopSelect
                    value={fo.shellFFE}
                    onChange={e => updateFO('shellFFE', e.target.value)}
                    options={PROJECTILES}
                    formatOption={option => formatProjectileLabel(option, { field: 'thai', includeEnglish: true })}
                    disabled={!canEdit}
                  />
                </SopRow>
                <SopRow label="8. Lot (FFE)" sublabel="งวดงาน">
                  <SopSelect
                    value={fo.lotFFE}
                    onChange={e => updateFO('lotFFE', e.target.value)}
                    options={LOT_OPTIONS}
                    disabled={!canEdit}
                  />
                </SopRow>
                <SopRow label="8. Charge (FFE)" sublabel="ส่วนบรรจุ">
                  <SopSelect
                    value={fo.chargeFFE}
                    onChange={e => updateFO('chargeFFE', e.target.value)}
                    options={CHARGES.map(charge => formatChargeThaiLabel(charge))}
                    disabled={!canEdit}
                  />
                </SopRow>
                <SopRow label="9. Fuze (FFE)" sublabel="ชนวน FFE">
                  <SopSelect
                    value={fo.fuzeFFE}
                    onChange={e => updateFO('fuzeFFE', e.target.value)}
                    options={FIRE_ORDER_EFFECT_FUZE_TYPES}
                    formatOption={formatFuzeLabel}
                    disabled={!canEdit}
                  />
                </SopRow>
                <SopRow label="10. Target Number" sublabel="หมายเลขเป้าหมาย">
                  <span className="text-detail font-numeric font-bold text-fdc-muted">NEXT AVAILABLE</span>
                </SopRow>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
