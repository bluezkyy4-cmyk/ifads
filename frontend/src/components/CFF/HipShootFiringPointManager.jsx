import React, { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../../utils/api';
import { formatFiringUnitName, formatScenarioGridCoord, parseScenarioGridCoord } from '../../utils/military';
import { useScenario } from '../../context/ScenarioContext';
import { activateFiringPointWithSafety } from '../../utils/firingPointActivation';
import { getBackDirection, normalizeMils, solveHipShootIntersection } from '../../utils/hipShoot';
import FiringChart from '../FiringChart/FiringChart';
import GridCoordinateInput from '../common/GridCoordinateInput';

const EMPTY_FORM = {
  firingUnitId: '',
  name: '',
  altitude: '',
};

const EMPTY_REFS = [
  { source: 'manual', positionId: '', label: 'REF 1', easting: '', northing: '', direction: '' },
  { source: 'manual', positionId: '', label: 'REF 2', easting: '', northing: '', direction: '' },
];

function unitLabel(unit) {
  if (!unit) return '—';
  return formatFiringUnitName(unit, unit.id);
}

function cloneRefs() {
  return EMPTY_REFS.map((ref) => ({ ...ref }));
}

function parseGridValue(value, llhcValue) {
  if (value == null || String(value).trim() === '') return null;
  const parsed = parseScenarioGridCoord(value, llhcValue);
  return Number.isFinite(Number(parsed)) ? Number(parsed) : null;
}

function formatMil(value) {
  return value == null ? '—' : String(value).padStart(4, '0');
}

function solveReasonText(reason) {
  switch (reason) {
    case 'missing-reference':
      return '';
    case 'invalid-direction':
      return 'Direction ต้องเป็น mil เต็มระหว่าง 0000-6399';
    case 'duplicate-reference':
      return 'Reference point 1 และ 2 ต้องไม่ใช่พิกัดเดียวกัน';
    case 'parallel-rays':
      return 'Back Direction เกือบขนานกัน แก้ Direction หรือเลือก reference point ใหม่';
    case 'behind-ray':
      return 'จุดตัดอยู่ด้านหลัง back-direction ray อย่างน้อยหนึ่งเส้น';
    default:
      return '';
  }
}

function formatReferenceOptionLabel(option) {
  const name = option.label || option.targetNumber || option.type || 'POSITION';
  return `${option.type || 'POS'} · ${name} · E${option.eastingLabel} N${option.northingLabel}`;
}

function activationToast(result) {
  if (result?.safetyExecuteError) {
    toast.error(result.safetyExecuteError?.response?.data?.error || result.safetyExecuteError?.message || 'Safety execute ไม่สำเร็จ');
    return;
  }
  if (result?.safetyExecuted) {
    toast.success('Hip Shoot FP ACTIVE / DF 4400 / Safety executed');
    return;
  }
  if (result?.activeAol != null || result?.centeredAol != null) {
    const aol = result.activeAol ?? result.centeredAol;
    toast.success(`Hip Shoot FP ACTIVE / AOL ${formatMil(aol)}${result?.aolMode === 'manual' ? ' MANUAL' : ''} / DF 4400`);
    return;
  }
  toast.success('Hip Shoot FP ACTIVE / DF 4400');
}

function getDefaultFiringUnitId(units, initialFiringUnitId) {
  if (initialFiringUnitId !== undefined) {
    if (initialFiringUnitId == null) return '';
    return units.some((unit) => String(unit.id) === String(initialFiringUnitId))
      ? String(initialFiringUnitId)
      : '';
  }
  return units[0]?.id || '';
}

export default function HipShootFiringPointManager({
  scenarioId,
  scenario,
  units,
  primaryCharge = '',
  initialFiringUnitId = undefined,
  onUpdate,
  onSaved,
}) {
  const { updateSafetyConfig } = useScenario();
  const safeUnits = Array.isArray(units) ? units : [];
  const [form, setForm] = useState(() => ({
    ...EMPTY_FORM,
    firingUnitId: getDefaultFiringUnitId(safeUnits, initialFiringUnitId),
  }));
  const [refs, setRefs] = useState(() => cloneRefs());
  const [saving, setSaving] = useState(false);

  const referencePointOptions = useMemo(() => {
    const priority = { KP: 0, OP: 1, GP: 2, TARGET: 3 };
    return (scenario?.positions || [])
      .filter((position) => Number.isFinite(Number(position.easting)) && Number.isFinite(Number(position.northing)))
      .map((position) => ({
        ...position,
        type: position.type || 'POS',
        label: position.label || position.targetNumber || position.type || 'POSITION',
        easting: Number(position.easting),
        northing: Number(position.northing),
        eastingLabel: scenario ? formatScenarioGridCoord(position.easting, scenario.llhcEasting) : position.easting,
        northingLabel: scenario ? formatScenarioGridCoord(position.northing, scenario.llhcNorthing) : position.northing,
      }))
      .sort((a, b) => {
        const pa = priority[a.type] ?? 9;
        const pb = priority[b.type] ?? 9;
        if (pa !== pb) return pa - pb;
        return String(a.label).localeCompare(String(b.label));
      });
  }, [scenario]);

  const referencePointById = useMemo(
    () => new Map(referencePointOptions.map((point) => [String(point.id), point])),
    [referencePointOptions],
  );

  useEffect(() => {
    if (initialFiringUnitId !== undefined) {
      const nextFiringUnitId = getDefaultFiringUnitId(safeUnits, initialFiringUnitId);
      setForm((prev) => (prev.firingUnitId === nextFiringUnitId
        ? prev
        : { ...prev, firingUnitId: nextFiringUnitId }));
      return;
    }
    setForm((prev) => (prev.firingUnitId || safeUnits.length === 0 ? prev : { ...prev, firingUnitId: safeUnits[0].id }));
  }, [initialFiringUnitId, safeUnits]);

  function patchRef(index, patch) {
    setRefs((prev) => prev.map((ref, refIndex) => (refIndex === index ? { ...ref, ...patch } : ref)));
  }

  function resolveRef(ref, index) {
    if (ref.source === 'position') {
      const point = referencePointById.get(String(ref.positionId || ''));
      if (!point) return null;
      return {
        id: `position:${point.id}`,
        label: point.label || `REF ${index + 1}`,
        easting: point.easting,
        northing: point.northing,
      };
    }
    const easting = parseGridValue(ref.easting, scenario?.llhcEasting);
    const northing = parseGridValue(ref.northing, scenario?.llhcNorthing);
    if (easting == null || northing == null) return null;
    return {
      id: `manual:${index}:${easting}:${northing}`,
      label: String(ref.label || '').trim() || `REF ${index + 1}`,
      easting,
      northing,
    };
  }

  const resolvedRefs = useMemo(
    () => refs.map((ref, index) => resolveRef(ref, index)),
    [refs, referencePointById, scenario?.llhcEasting, scenario?.llhcNorthing],
  );

  const solution = useMemo(() => (
    solveHipShootIntersection(resolvedRefs[0], refs[0]?.direction, resolvedRefs[1], refs[1]?.direction)
  ), [refs, resolvedRefs]);

  const solvedPoint = solution.ok
    ? {
      easting: Math.round(solution.easting),
      northing: Math.round(solution.northing),
    }
    : null;

  const hipShootOverlay = useMemo(() => ({
    refs: resolvedRefs.map((ref, index) => {
      if (!ref) return null;
      return {
        ...ref,
        backDirection: getBackDirection(refs[index]?.direction),
      };
    }).filter(Boolean),
    solution: solvedPoint
      ? {
        ...solvedPoint,
        label: form.name.trim() || 'HIP FP',
      }
      : null,
  }), [form.name, refs, resolvedRefs, solvedPoint]);

  const errorText = solution.ok ? '' : solveReasonText(solution.reason);
  const altitudeMissing = form.altitude === '' || !Number.isFinite(Number(form.altitude));
  const canSave = !saving && safeUnits.length > 0 && solution.ok && !altitudeMissing && Boolean(form.name.trim()) && Boolean(form.firingUnitId);
  const solvedClassName = solvedPoint ? 'is-solved is-glow' : '';

  function resetForm() {
    setForm({ ...EMPTY_FORM, firingUnitId: getDefaultFiringUnitId(safeUnits, initialFiringUnitId) });
    setRefs(cloneRefs());
  }

  async function handleSave(event) {
    event.preventDefault();
    if (!form.firingUnitId) {
      toast.error('เลือก Firing Unit');
      return;
    }
    if (!form.name.trim()) {
      toast.error('กรอกชื่อ Firing Point');
      return;
    }
    if (!solution.ok || !solvedPoint) {
      toast.error(errorText || 'แก้ Hip Shoot input ก่อนบันทึก');
      return;
    }
    if (form.altitude === '' || !Number.isFinite(Number(form.altitude))) {
      toast.error('กรอก altitude ของ Firing Point');
      return;
    }

    setSaving(true);
    try {
      const { data: savedPoint } = await api.post(`/scenarios/${scenarioId}/firing-points`, {
        firingUnitId: form.firingUnitId,
        name: form.name.trim(),
        easting: solvedPoint.easting,
        northing: solvedPoint.northing,
        altitude: form.altitude,
        setActive: false,
      });
      if (initialFiringUnitId === undefined) {
        try {
          const activation = await activateFiringPointWithSafety({
            scenario,
            point: savedPoint,
            updateSafetyConfig,
            primaryCharge,
          });
          activationToast(activation);
        } catch (activationError) {
          await onUpdate?.();
          toast.error(activationError.response?.data?.error || activationError.message || 'บันทึกแล้ว แต่ตั้ง Hip Shoot FP active ไม่ได้');
          return;
        }
      } else {
        toast.success('บันทึก Hip Shoot FP แล้ว');
      }
      resetForm();
      await onUpdate?.();
      onSaved?.();
    } catch (err) {
      toast.error(err.response?.data?.error || 'บันทึก Hip Shoot FP ไม่ได้');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="hip-shoot-surface" onSubmit={handleSave}>
      <section className="hip-shoot-input-panel">
        <div className="hip-shoot-core-grid">
          <label className="hip-shoot-field">
            <span>Firing Unit *</span>
            <select className="input-field text-xs" value={form.firingUnitId} onChange={(event) => setForm((prev) => ({ ...prev, firingUnitId: event.target.value }))} required>
              <option value="">—</option>
              {safeUnits.map((unit) => <option key={unit.id} value={unit.id}>{unitLabel(unit)}</option>)}
            </select>
          </label>
          <label className="hip-shoot-field">
            <span>Firing Point *</span>
            <input className="input-field text-xs" value={form.name} onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))} placeholder="HIP FP-1" required />
          </label>
        </div>

        <div className="hip-shoot-ref-stack">
          {refs.map((ref, index) => {
            const backDirection = getBackDirection(ref.direction);
            const normalizedDirection = normalizeMils(ref.direction);
            const eastingMissing = ref.source === 'manual' && parseGridValue(ref.easting, scenario?.llhcEasting) == null;
            const northingMissing = ref.source === 'manual' && parseGridValue(ref.northing, scenario?.llhcNorthing) == null;
            const knownReferenceMissing = ref.source === 'position' && !ref.positionId;
            const directionMissing = normalizedDirection == null;
            return (
              <div key={`hip-shoot-ref-${index}`} className="hip-shoot-ref-row">
                <div className="hip-shoot-ref-label">Reference Point {index + 1}</div>
                <label className="hip-shoot-field">
                  <span>Source</span>
                  <select
                    className="input-field text-xs"
                    value={ref.source}
                    onChange={(event) => patchRef(index, {
                      source: event.target.value,
                      positionId: '',
                      easting: '',
                      northing: '',
                    })}
                  >
                    <option value="manual">Manual Grid</option>
                    <option value="position">Position / KP</option>
                  </select>
                </label>
                {ref.source === 'position' ? (
                  <label className={`hip-shoot-field hip-shoot-known-field ${knownReferenceMissing ? 'is-missing' : ''}`}>
                    <span>Known Reference</span>
                    <select
                      className={`input-field text-xs ${knownReferenceMissing ? 'is-missing' : ''}`}
                      value={ref.positionId}
                      onChange={(event) => {
                        const selected = referencePointById.get(String(event.target.value));
                        patchRef(index, {
                          positionId: event.target.value,
                          label: selected?.label || ref.label,
                        });
                      }}
                    >
                      <option value="">เลือกจุดอ้างอิง</option>
                      {referencePointOptions.map((option) => (
                        <option key={option.id} value={option.id}>
                          {formatReferenceOptionLabel(option)}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <>
                    <label className={`hip-shoot-field ${eastingMissing ? 'is-missing' : ''}`}>
                      <span>Easting</span>
                      <GridCoordinateInput className={`input-field text-xs ${eastingMissing ? 'is-missing' : ''}`} value={ref.easting} onValueChange={(value) => patchRef(index, { easting: value })} placeholder="3920" />
                    </label>
                    <label className={`hip-shoot-field ${northingMissing ? 'is-missing' : ''}`}>
                      <span>Northing</span>
                      <GridCoordinateInput className={`input-field text-xs ${northingMissing ? 'is-missing' : ''}`} value={ref.northing} onValueChange={(value) => patchRef(index, { northing: value })} placeholder="6750" />
                    </label>
                  </>
                )}
                <label className={`hip-shoot-field ${directionMissing ? 'is-missing' : ''}`}>
                  <span>Direction FP → REF</span>
                  <input className={`input-field text-xs ${directionMissing ? 'is-missing' : ''}`} inputMode="numeric" value={ref.direction} onChange={(event) => patchRef(index, { direction: event.target.value })} placeholder="0000-6399" />
                </label>
                <label className="hip-shoot-field">
                  <span>Back Direction</span>
                  <input className={`input-field text-xs ${directionMissing && ref.direction !== '' ? 'input-error' : ''}`} value={formatMil(backDirection)} readOnly aria-readonly="true" />
                </label>
              </div>
            );
          })}
        </div>

        <div className="hip-shoot-solution-row">
          <label className={`hip-shoot-field ${altitudeMissing ? 'is-missing' : ''}`}>
            <span>Altitude (m)</span>
            <input className={`input-field text-xs ${altitudeMissing ? 'is-missing' : ''}`} type="number" value={form.altitude} onChange={(event) => setForm((prev) => ({ ...prev, altitude: event.target.value }))} placeholder="150" required />
          </label>
          <label className={`hip-shoot-field ${solvedClassName}`}>
            <span>Solved Easting</span>
            <input className={`input-field text-xs ${solvedClassName}`} value={solvedPoint ? formatScenarioGridCoord(solvedPoint.easting, scenario?.llhcEasting) : '—'} readOnly aria-readonly="true" />
          </label>
          <label className={`hip-shoot-field ${solvedClassName}`}>
            <span>Solved Northing</span>
            <input className={`input-field text-xs ${solvedClassName}`} value={solvedPoint ? formatScenarioGridCoord(solvedPoint.northing, scenario?.llhcNorthing) : '—'} readOnly aria-readonly="true" />
          </label>
        </div>

        {(solution.ok || errorText) && (
          <div className={`hip-shoot-status ${solution.ok ? 'ok' : 'error'}`}>
            {solution.ok
              ? `Solved FP E${formatScenarioGridCoord(solvedPoint.easting, scenario?.llhcEasting)} N${formatScenarioGridCoord(solvedPoint.northing, scenario?.llhcNorthing)}`
              : errorText}
          </div>
        )}

        <div className="hip-shoot-actions">
          <button className="btn-primary px-3 py-1 text-xs" type="submit" disabled={!canSave}>
            {saving ? 'กำลังบันทึก...' : '+ บันทึก Hip Shoot FP'}
          </button>
          <button type="button" className="btn-secondary px-3 py-1 text-xs" onClick={resetForm}>
            ล้าง
          </button>
        </div>
      </section>

      <section className="hip-shoot-chart-panel" aria-label="Hip Shoot chart preview">
        <FiringChart
          safetyMode
          safetyPreviewMode
          safetyPreviewShowCorridor={false}
          safetyPreviewAreaVariant="soft-white"
          safetyPreviewEntityTypes={[]}
          safetyPreviewShowFiringPoints={false}
          safetyPreviewInteractiveTools={false}
          safetyCorners={scenario?.safetyConfig?.corners || []}
          hipShootOverlay={hipShootOverlay}
        />
      </section>
    </form>
  );
}
