import React from 'react';
import { formatChargeThaiLabel, formatFiringUnitName, formatFuzeLabel, formatProjectileLabel, formatSheafLabel, formatSpecialInstructions, formatUnitToFireLabel } from '../../utils/military';
import { ClipboardList, RadioTower } from 'lucide-react';
import { DEFAULT_FC, DEFAULT_FO, getUnitSop } from './FireCommandOrderPanel';

function valueOrDash(value) {
  if (value === '' || value == null) return '—';
  return value;
}

function DetailField({ label, value, wide = false }) {
  return (
    <div className={`min-w-0 border border-fdc-olive/25 bg-fdc-black/35 px-3 py-2 ${wide ? 'sm:col-span-2' : ''}`}>
      <div className="font-condensed text-micro font-bold uppercase tracking-widest text-fdc-muted">
        {label}
      </div>
      <div className="mt-1 min-w-0 truncate font-numeric text-value font-bold text-fdc-neon-yellow" title={String(valueOrDash(value))}>
        {valueOrDash(value)}
      </div>
    </div>
  );
}

function SectionHeader({ icon: Icon, title, subtitle }) {
  return (
    <div className="flex shrink-0 items-center gap-3 border-b border-fdc-olive/30 bg-fdc-dark/60 px-4 py-3">
      <div className="flex h-8 w-8 items-center justify-center border border-fdc-neon-yellow bg-fdc-neon-yellow text-fdc-on-neon-yellow">
        <Icon size={16} strokeWidth={1.8} />
      </div>
      <div className="min-w-0">
        <div className="font-condensed text-body font-bold uppercase tracking-widest text-fdc-neon-yellow">
          {title}
        </div>
        <div className="mt-0.5 truncate text-label text-fdc-muted">
          {subtitle}
        </div>
      </div>
    </div>
  );
}

function FireCommandDetail({ sop }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <DetailField label="1. Warning Order" value={sop.warningOrder} />
      <DetailField label="4. Projectile" value={formatProjectileLabel(sop.projectile, { field: 'thai', includeEnglish: true })} />
      <DetailField label="5. Ammunition Lot" value={sop.lotAmmo} />
      <DetailField label="6. Charge" value={sop.charge} />
      <DetailField label="7. Fuze" value={formatFuzeLabel(sop.fuze)} />
      <DetailField label="3. Special Instructions" value={sop.specialInstructions} />
      <DetailField label="11. Method of FFE" value={sop.methodOfFFE} wide />
    </div>
  );
}

function FireOrderDetail({ sop }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <DetailField label="1. Unit to Fire" value={formatUnitToFireLabel(sop.unitToFire)} />
      <DetailField label="2. Adjusting Piece" value={sop.adjPiece} />
      <DetailField label="Adjusting Rounds" value={sop.adjRounds} />
      <DetailField label="Adjusting Shell" value={formatProjectileLabel(sop.adjShell, { field: 'thai', includeEnglish: true })} />
      <DetailField label="Adjusting Lot" value={sop.adjLot} />
      <DetailField label="Adjusting Charge" value={sop.adjCharge} />
      <DetailField label="Adjusting Fuze" value={formatFuzeLabel(sop.adjFuze)} />
      <DetailField label="3. Basis for Corrections" value={sop.basisForCorrections} />
      <DetailField label="4. Distribution" value={formatSheafLabel(sop.distribution)} />
      <DetailField label="5. Special Instructions" value={formatSpecialInstructions(sop.specialInstructions)} />
      <DetailField label="6. Method of FFE" value={sop.methodOfFFE} />
      <DetailField label="7. Shell FFE" value={formatProjectileLabel(sop.shellFFE, { field: 'thai', includeEnglish: true })} />
      <DetailField label="8. Lot FFE" value={sop.lotFFE} />
      <DetailField label="8. Charge FFE" value={formatChargeThaiLabel(sop.chargeFFE, sop.chargeFFE)} />
      <DetailField label="9. Fuze FFE" value={formatFuzeLabel(sop.fuzeFFE)} />
      <DetailField label="10. Target Number" value="NEXT AVAILABLE" />
    </div>
  );
}

export default function FireSopDetail({ scenario, selectedUnitId, mode = 'fireOrder' }) {
  const units = scenario?.firingUnits || [];
  const selectedUnit = units.find((unit) => unit.id === selectedUnitId) || units[0] || null;
  const sop = selectedUnit?.id ? getUnitSop(scenario, selectedUnit.id) : { fireCommand: DEFAULT_FC, fireOrder: DEFAULT_FO };
  const isFireCommand = mode === 'fireCommand';

  return (
    <div className="flex max-h-[76vh] min-h-0 flex-col overflow-hidden border border-fdc-olive/40 bg-fdc-black">
      <SectionHeader
        icon={isFireCommand ? RadioTower : ClipboardList}
        title={isFireCommand ? 'Fire Command SOP' : 'Fire Order SOP'}
        subtitle={formatFiringUnitName(selectedUnit, 'NO FIRING UNIT')}
      />
      <div className="min-h-0 overflow-auto p-4">
        {selectedUnit ? (
          isFireCommand ? <FireCommandDetail sop={sop.fireCommand} /> : <FireOrderDetail sop={sop.fireOrder} />
        ) : (
          <div className="flex h-40 items-center justify-center text-center text-detail font-bold uppercase tracking-widest text-fdc-muted">
            No firing unit selected
          </div>
        )}
      </div>
    </div>
  );
}
