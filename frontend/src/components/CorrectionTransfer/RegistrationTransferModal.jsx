import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowRight, LoaderCircle } from 'lucide-react';
import Modal from '../common/Modal';
import api from '../../utils/api';
import { getLazyZModel } from '../../utils/lazyZDiagram';

function unitLabel(unit) {
  return String(unit?.unitName || unit?.shortName || unit?.callSign || '—').trim();
}

function display(value, digits = null, suffix = '') {
  const numeric = Number(value);
  if (value == null || value === '' || !Number.isFinite(numeric)) return '—';
  const text = digits == null
    ? String(value)
    : numeric.toFixed(digits).replace(/\.0+$/, '');
  return `${text}${suffix}`;
}

function signed(value, digits = 0) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return '—';
  const rounded = numeric.toFixed(digits).replace(/\.0+$/, '');
  return numeric > 0 ? `+${rounded}` : rounded;
}

function signedOperation(value, digits = 0) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return { operator: '+', magnitude: '—' };
  return {
    operator: numeric < 0 ? '−' : '+',
    magnitude: display(Math.abs(numeric), digits),
  };
}

function DataStrip({ items }) {
  return (
    <div className="registration-transfer-data-strip">
      {items.map(([label, value]) => (
        <span className="registration-transfer-data-item" key={label}>
          <small>{label}</small>
          <strong>{value ?? '—'}</strong>
        </span>
      ))}
    </div>
  );
}

function FormulaLines({ children, ariaLabel }) {
  return <div className="registration-transfer-formula-lines" aria-label={ariaLabel}>{children}</div>;
}

function RegistrationTransferLazyZ({ title, data }) {
  if (!data) return null;
  const model = getLazyZModel(data, { missingValue: '—' });
  const accessibleLabel = [
    `Lazy Z ${title}`,
    `ระยะหลักฐาน ${model.chtRg} เมตร`,
    `ระยะที่มุมสูง ${model.rangeAtAdjEl} เมตร`,
    `มุมสูง ${model.adjEl} มิล`,
    `เวลาชนวนหลักฐาน ${model.firstTi} วินาที`,
    `เวลาชนวนที่มุมสูง ${model.tiAtAdjEl} วินาที`,
    `ผลต่างทางระยะ ${model.rangeDiff}`,
    `ผลต่างเวลาชนวน ${model.tiDiff}`,
  ].join(', ');
  const topLabelX = (model.topDiagonalX1 + model.topDiagonalX2) / 2 - 8;
  const topLabelY = (model.topDiagonalY1 + model.topDiagonalY2) / 2 - 18;
  const bottomLabelX = (model.bottomDiagonalX1 + model.bottomDiagonalX2) / 2 + 6;
  const bottomLabelY = (model.bottomDiagonalY1 + model.bottomDiagonalY2) / 2 + 34;

  return (
    <figure className="registration-transfer-lazyz">
      <figcaption>{title}</figcaption>
      <svg viewBox="0 0 1070 452" role="img" aria-label={accessibleLabel}>
        <g className="registration-transfer-lazyz-lines" aria-hidden="true">
          <line x1={model.topDiagonalX1} y1={model.topDiagonalY1} x2={model.topDiagonalX2} y2={model.topDiagonalY2} />
          <line x1={model.x2} y1={model.y1 + 50} x2={model.x2} y2={model.y2 - 48} />
          <line x1={model.x2} y1={model.y2 + 50} x2={model.x2} y2={model.y3 - 48} />
          <line x1={model.bottomDiagonalX1} y1={model.bottomDiagonalY1} x2={model.bottomDiagonalX2} y2={model.bottomDiagonalY2} />
        </g>
        <g className="registration-transfer-lazyz-values">
          <text x={model.x2} y={model.y1} textAnchor="middle" dominantBaseline="middle">{model.rangeAtAdjEl}</text>
          <text x={model.x1} y={model.y2} textAnchor="middle" dominantBaseline="middle">{model.chtRg}</text>
          <text x={model.x2} y={model.y2} textAnchor="middle" dominantBaseline="middle">{model.adjEl}</text>
          <text x={model.x3} y={model.y2} textAnchor="middle" dominantBaseline="middle">{model.firstTi}</text>
          <text x={model.x2} y={model.y3} textAnchor="middle" dominantBaseline="middle">{model.tiAtAdjEl}</text>
        </g>
        <g className="registration-transfer-lazyz-labels" aria-hidden="true">
          <text
            x={topLabelX}
            y={topLabelY}
            textAnchor="middle"
            transform={`rotate(${model.topDiagonalAngle} ${topLabelX} ${topLabelY})`}
          >
            {model.rangeDiff}
          </text>
          <text
            x={bottomLabelX}
            y={bottomLabelY}
            textAnchor="middle"
            transform={`rotate(${model.bottomDiagonalAngle} ${bottomLabelX} ${bottomLabelY})`}
          >
            {model.tiDiff}
          </text>
        </g>
      </svg>
    </figure>
  );
}

function legacySourceDiagram(preview) {
  if (!preview) return null;
  return {
    dhd: {
      range: preview.sourceDhdRange,
      el: preview.sourceDhdElevation,
      ti: preview.sourceDhdTi,
    },
    lazyZ: {
      rangeAtAdjEl: preview.sourceRangeAtElevation,
      tiAtAdjEl: preview.sourceTiAtElevation,
      totalRangeCorrection: preview.sourceTotalRangeCorrection,
      totalFuzeCorrection: preview.sourceTotalFuzeCorrection,
    },
  };
}

function legacyDestinationDiagram(preview) {
  if (!preview) return null;
  return {
    dhd: {
      range: preview.sourceDhdRange,
      el: preview.destinationElevation,
      ti: preview.destinationDhdTi,
    },
    lazyZ: {
      rangeAtAdjEl: preview.destinationLazyZ,
      tiAtAdjEl: preview.destinationTi,
      totalRangeCorrection: preview.destinationTotalRangeCorrection,
      totalFuzeCorrection: preview.destinationTotalFuzeCorrection,
    },
  };
}

export default function RegistrationTransferModal({
  open,
  onClose,
  scenario,
  correction,
  onTransferred,
}) {
  const sourceUnitId = correction?.firingUnitId
    || correction?.data?.firingConditions?.firingUnitId
    || correction?.data?.snapshot?.firingConditions?.firingUnitId
    || null;
  const destinationUnits = useMemo(() => (
    (scenario?.firingUnits || []).filter((unit) => String(unit.id) !== String(sourceUnitId))
  ), [scenario?.firingUnits, sourceUnitId]);
  const [destinationFiringUnitId, setDestinationFiringUnitId] = useState('');
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setDestinationFiringUnitId((current) => (
      destinationUnits.some((unit) => unit.id === current)
        ? current
        : destinationUnits[0]?.id || ''
    ));
    setPreview(null);
    setError('');
  }, [correction?.id, destinationUnits, open]);

  useEffect(() => {
    if (!open || !scenario?.id || !correction?.id || !destinationFiringUnitId) {
      setPreview(null);
      return undefined;
    }
    const controller = new AbortController();
    let current = true;
    setLoading(true);
    setError('');
    setPreview(null);
    api.post(
      `/scenarios/${scenario.id}/registration-corrections/${correction.id}/transfer-preview`,
      { destinationFiringUnitId },
      { signal: controller.signal, skipSilentRefresh: true },
    ).then((response) => {
      if (current) setPreview(response.data);
    }).catch((requestError) => {
      if (!current || requestError?.code === 'ERR_CANCELED') return;
      setError(requestError?.response?.data?.error || 'คำนวณตัวอย่างการถ่ายทอดตัวแก้ไม่ได้');
    }).finally(() => {
      if (current) setLoading(false);
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [correction?.id, destinationFiringUnitId, open, scenario?.id]);

  async function handleTransfer() {
    if (!preview || saving) return;
    setSaving(true);
    setError('');
    try {
      const response = await api.post(
        `/scenarios/${scenario.id}/registration-corrections/${correction.id}/transfer`,
        { destinationFiringUnitId },
      );
      await onTransferred?.(response.data);
      onClose?.();
    } catch (requestError) {
      setError(requestError?.response?.data?.error || 'สร้างตัวแก้ถ่ายทอดให้หน่วยยิงไม่ได้');
    } finally {
      setSaving(false);
    }
  }

  const sourceDiagramData = preview?.sourceDiagramData || legacySourceDiagram(preview);
  const destinationDiagramData = preview?.destinationDiagramData || legacyDestinationDiagram(preview);
  const sourceFactors = preview?.sourceFactors || {
    rk: preview?.sourceRangeK,
    tk: preview?.sourceTimeK,
    dkLabel: preview?.sourceDkLabel,
  };
  const destinationFactors = preview?.destinationFactors || {
    rk: preview?.destinationRangeK,
    tk: preview?.destinationTimeK,
    dkLabel: preview?.destinationDkLabel,
  };
  const mvvRangeOperation = signedOperation(preview?.mvvRangeEffect, 0);
  const destinationDriftLabel = preview?.destinationDriftLabel
    || (preview?.destinationDrift == null ? '—' : `ขวา ${display(Math.abs(preview.destinationDrift), 0)}`);
  const fallbackSourceUnit = (scenario?.firingUnits || []).find((unit) => unit.id === sourceUnitId);

  return (
    <Modal
      open={open}
      onClose={saving ? undefined : onClose}
      title="ถ่ายทอดตัวแก้ไปหน่วยยิงอื่น"
      variant="hud-center"
      accessible
      ariaLabel="ถ่ายทอดตัวแก้ Precision Registration ไปหน่วยยิงอื่น"
      panelClassName="registration-transfer-modal-panel"
      bodyClassName="registration-transfer-modal-body"
    >
      <div className="registration-transfer-surface">
        <section className="registration-transfer-table" role="table" aria-label="เปรียบเทียบหลักฐานต้นทาง วิธีคำนวณ และตัวแก้ปลายทาง">
          <div className="registration-transfer-table-row is-heading" role="row">
            <div className="registration-transfer-table-cell" role="columnheader">
              <span className="registration-transfer-eyebrow">ต้นทาง</span>
              <strong>{preview?.sourceUnit?.label || unitLabel(fallbackSourceUnit)}</strong>
            </div>
            <div className="registration-transfer-table-cell is-calculation" role="columnheader">
              <span className="registration-transfer-eyebrow">วิธีคำนวณ</span>
            </div>
            <div className="registration-transfer-table-cell" role="columnheader">
              <label htmlFor="registration-transfer-destination" className="registration-transfer-eyebrow">ปลายทาง</label>
              <select
                id="registration-transfer-destination"
                value={destinationFiringUnitId}
                onChange={(event) => setDestinationFiringUnitId(event.target.value)}
                disabled={loading || saving || destinationUnits.length === 0}
                data-modal-autofocus
              >
                {destinationUnits.length === 0 && <option value="">ไม่มีหน่วยปลายทาง</option>}
                {destinationUnits.map((unit) => (
                  <option key={unit.id} value={unit.id}>{unitLabel(unit)}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="registration-transfer-table-row is-identity" role="row">
            <div className="registration-transfer-table-cell" role="cell">{preview?.sourceGftLabel || 'กำลังอ่านหลักฐานต้นทาง'}</div>
            <div className="registration-transfer-table-cell is-calculation" role="cell" aria-label="ถ่ายทอดจากต้นทางไปปลายทาง">
              <span className="registration-transfer-direction" aria-hidden="true"><span /><ArrowRight size={26} /></span>
            </div>
            <div className="registration-transfer-table-cell" role="cell">{preview?.destinationGftLabel || 'เลือกหน่วยรับตัวแก้'}</div>
          </div>

          {loading && (
            <div className="registration-transfer-table-status" role="status">
              <LoaderCircle className="registration-transfer-spinner" aria-hidden="true" size={24} />
              กำลังคำนวณ
            </div>
          )}

          {preview && !loading && (
            <>
              <div className="registration-transfer-table-row is-diagram" role="row">
                <div className="registration-transfer-table-cell" role="cell">
                  <RegistrationTransferLazyZ title="Lazy Z ต้นทาง" data={sourceDiagramData} />
                </div>
                <div className="registration-transfer-table-cell is-calculation" role="cell">
                  <span className="registration-transfer-direction is-large" aria-hidden="true"><span /><ArrowRight size={34} /></span>
                </div>
                <div className="registration-transfer-table-cell" role="cell">
                  <RegistrationTransferLazyZ title="Lazy Z ปลายทาง" data={destinationDiagramData} />
                </div>
              </div>

              <div className="registration-transfer-table-row is-data" role="row">
                <div className="registration-transfer-table-cell" role="cell">
                  <DataStrip items={[['ตร.เฉลี่ย', display(preview.sourceUnit?.averageMvv, 2)]]} />
                </div>
                <div className="registration-transfer-table-cell is-calculation" role="cell">
                  <FormulaLines>
                    <span>Δ ตร. = ปลายทาง − ต้นทาง</span>
                    <strong>{display(preview.destinationUnit?.averageMvv, 2)} − {display(preview.sourceUnit?.averageMvv, 2)} = {signed(preview.deltaMvv, 2)}</strong>
                  </FormulaLines>
                </div>
                <div className="registration-transfer-table-cell" role="cell">
                  <DataStrip items={[['ตร.เฉลี่ย', display(preview.destinationUnit?.averageMvv, 2)]]} />
                </div>
              </div>

              <div className="registration-transfer-table-row is-data is-firing-data" role="row">
                <div className="registration-transfer-table-cell" role="cell">
                  <DataStrip items={[
                    ['ส่วนบรรจุ', preview.charge || '—'],
                    ['ระยะ', display(preview.sourceDhdRange, 0, ' m')],
                    ['มุมสูง', display(preview.sourceDhdElevation, 0, ' mil')],
                    ['เวลาชนวน', display(preview.sourceDhdTi, 1, ' s')],
                  ]} />
                </div>
                <div className="registration-transfer-table-cell is-calculation" role="cell">
                  <FormulaLines>
                    <span>{preview.tableColumnLabel} = {signed(preview.tableFactor, 3)}</span>
                    <strong>{signed(preview.deltaMvv, 2)} × {signed(preview.tableFactor, 3)} = {signed(preview.mvvRangeEffect, 0)} m</strong>
                    <strong>{display(preview.sourceDhdRange, 0)} {mvvRangeOperation.operator} ({mvvRangeOperation.magnitude}) = {display(preview.rangeAfterMvv, 0)} m</strong>
                  </FormulaLines>
                </div>
                <div className="registration-transfer-table-cell" role="cell">
                  <DataStrip items={[
                    ['ส่วนบรรจุ', preview.charge || '—'],
                    ['ระยะ', display(preview.sourceDhdRange, 0, ' m')],
                    ['มุมสูง', display(preview.destinationElevation, 0, ' mil')],
                    ['เวลาชนวน', display(preview.destinationDhdTi, 1, ' s')],
                  ]} />
                </div>
              </div>

              <div className="registration-transfer-table-row is-data" role="row">
                <div className="registration-transfer-table-cell" role="cell">
                  <DataStrip items={[
                    ['RK', display(sourceFactors.rk, 3)],
                    ['TK', display(sourceFactors.tk, 3)],
                    ['DK', sourceFactors.dkLabel || '—'],
                  ]} />
                </div>
                <div className="registration-transfer-table-cell is-calculation" role="cell">
                  <div className="registration-transfer-calculation-stack" role="group" aria-label="สูตรคำนวณ RK TK และ DK ปลายทาง">
                    <FormulaLines ariaLabel={`Lazy Z ปลายทาง ${display(preview.rangeAfterMvv, 0)} คูณ RK ต้นทาง ${display(preview.sourceRangeK, 3)} เท่ากับ ${display(preview.destinationLazyZ, 0)} เมตร`}>
                      <span>ระยะหลังแก้ ตร. × RK ต้นทาง</span>
                      <strong>{display(preview.rangeAfterMvv, 0)} × {display(preview.sourceRangeK, 3)} = {display(preview.destinationLazyZ, 0)} m</strong>
                    </FormulaLines>
                    <FormulaLines ariaLabel={`TI ใหม่ ${display(preview.destinationTi, 1)} คูณ TK ต้นทาง ${display(preview.sourceTimeK, 3)} เท่ากับ ${display(preview.destinationDhdTi, 1)} วินาที`}>
                      <span>TI ใหม่ = TI @ ELEV ปลายทาง × TK ต้นทาง</span>
                      <strong>{display(preview.destinationTi, 1)} × {display(preview.sourceTimeK, 3)} = {display(preview.destinationDhdTi, 1)} s</strong>
                      <span>ΔTI = {display(preview.destinationDhdTi, 1)} − {display(preview.destinationTi, 1)} = {signed(preview.destinationTotalFuzeCorrection, 1)} s</span>
                    </FormulaLines>
                    <FormulaLines ariaLabel={`DK เท่ากับตัวแก้ทางทิศทั้งสิ้น ${preview.sourceTotalDeflectionLabel || '—'} ลบ drift ปลายทาง ${destinationDriftLabel} เท่ากับ ${preview.destinationDkLabel || '—'}`}>
                      <span>DK = ตัวแก้ทางทิศทั้งสิ้น − Drift @ ELEV ปลายทาง</span>
                      <strong>{preview.sourceTotalDeflectionLabel || '—'} − {destinationDriftLabel} = {preview.destinationDkLabel || '—'}</strong>
                    </FormulaLines>
                  </div>
                </div>
                <div className="registration-transfer-table-cell" role="cell">
                  <DataStrip items={[
                    ['RK', display(destinationFactors.rk, 3)],
                    ['TK', display(destinationFactors.tk, 3)],
                    ['DK', destinationFactors.dkLabel || '—'],
                  ]} />
                </div>
              </div>
            </>
          )}

          {error && (
            <div className="registration-transfer-table-message is-error" role="alert">
              <AlertTriangle aria-hidden="true" size={22} />
              <span>{error}</span>
            </div>
          )}

          {preview && !loading && !preview.destinationElevationAvailable && (
            <div className="registration-transfer-table-message is-notice" role="note">
              <AlertTriangle aria-hidden="true" size={22} />
              <span>
                Lazy Z {display(preview.destinationLazyZ, 0, ' m')} อยู่นอก Table F {display(preview.tableRange?.minimum, 0)}–{display(preview.tableRange?.maximum, 0, ' m')}{' '}
                จึงแสดง EL เป็น — และไม่คาดคะเนค่านอกตาราง
              </span>
            </div>
          )}
        </section>
      </div>

      <footer className="registration-transfer-footer">
        <button
          type="button"
          className="registration-transfer-submit"
          onClick={handleTransfer}
          disabled={!preview || loading || saving}
        >
          {saving ? 'กำลังสร้างตัวแก้...' : 'สร้างตัวแก้ใหม่'}
        </button>
      </footer>
    </Modal>
  );
}
