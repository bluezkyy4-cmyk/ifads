import React, { useMemo } from 'react';
import { getFireOrderFiringPointId, getSetupIssuedFireOrder } from '../../utils/fireOrderContext';
import { formatFiringUnitName, missionDisplayName } from '../../utils/military';
import './TargetReadOnlyReport.css';

function readStoredValue(candidates) {
  for (const [value, source] of candidates) {
    if (value == null || value === '') continue;
    if (!['string', 'number'].includes(typeof value)) continue;
    const text = String(value).trim();
    if (text && Number.isFinite(Number(text)) && Number(text) >= 0) return { value: text, source };
  }
  return { value: '—', source: 'ยังไม่มีค่า' };
}

function snapshotValues(snapshot, source) {
  const readings = snapshot?.values?.tableReadings;
  return [
    [readings?.F?.tof, source],
    [readings?.F?.tof_sec, source],
    [readings?.tof, source],
  ];
}

function storedTimeOfFlight(mission, setup) {
  const issued = setup ? getSetupIssuedFireOrder(setup) : mission?.fireOrder;
  if (issued?.computationSnapshot) {
    return readStoredValue(snapshotValues(issued.computationSnapshot, 'Snapshot ที่บันทึก'));
  }
  if (setup) {
    return readStoredValue([
      ...snapshotValues(setup.computationSnapshot, 'Snapshot ของ FP'),
      [setup.computedData?.tableReadings?.tof, 'ข้อมูลที่บันทึกของ FP'],
    ]);
  }
  return readStoredValue([[mission?.computedData?.tableReadings?.tof, 'ข้อมูลที่บันทึกของ CFF']]);
}

function buildReportRows(scenario, missions) {
  const points = new Map((scenario?.firingPoints || []).map((point) => [String(point.id), point]));
  const units = new Map((scenario?.firingUnits || []).map((unit) => [String(unit.id), unit]));
  const pointLabel = (id) => {
    const point = points.get(String(id || ''));
    return point?.name || point?.callSign || (id ? `FP ${id}` : '—');
  };
  const rows = (missions || []).filter((mission) => mission?.cff).flatMap((mission) => {
    const setupByPoint = new Map();
    [...(mission.firingPointSetups || []), ...(scenario?.missionFiringPointSetups || [])].forEach((setup) => {
      if (String(setup.missionId || mission.id) === String(mission.id) && setup.firingPointId) {
        setupByPoint.set(String(setup.firingPointId), setup);
      }
    });
    const setups = setupByPoint.size ? [...setupByPoint.values()] : [null];
    return setups.map((setup) => {
      const pointId = setup?.firingPointId || getFireOrderFiringPointId(mission.fireOrder);
      const issued = setup ? getSetupIssuedFireOrder(setup) : mission.fireOrder;
      const controls = issued?.computationSnapshot?.controls || setup?.computationSnapshot?.controls || {};
      const unitId = setup?.firingUnitId || points.get(String(pointId || ''))?.firingUnitId || controls.selectedFiringUnitId;
      const unitFallback = controls.firingUnitName || (!setup ? formatFiringUnitName(mission.cff.firingUnit) : '') || '—';
      return {
        id: `${mission.id}:${setup?.firingPointId || 'legacy'}`,
        label: mission.targetNumber || mission.cff.targetNumber || missionDisplayName(mission),
        point: pointLabel(pointId),
        unit: formatFiringUnitName(units.get(String(unitId || '')), unitFallback),
        ...storedTimeOfFlight(mission, setup),
      };
    });
  });
  (scenario?.positions || []).filter((position) => position?.type === 'TARGET').forEach((position) => {
    rows.push({ id: `position:${position.id}`, label: position.targetNumber || position.label || 'TARGET', point: '—', unit: '—', value: '—', source: 'ยังไม่มีค่า' });
  });
  return rows;
}

export default function TargetReadOnlyReport({ scenario, missions = [] }) {
  const rows = useMemo(() => buildReportRows(scenario, missions), [scenario, missions]);
  return (
    <section className="target-readonly-report" aria-label="หมายเลขเป้าหมายและ ว.แล่น แบบอ่านอย่างเดียว">
      <div className="target-readonly-scroll" tabIndex={0} role="region" aria-label="รายการเป้าหมายและค่าที่บันทึก เลื่อนแนวนอนบนจอแคบ">
        <table>
          <thead><tr><th scope="col">หมายเลขเป้าหมาย</th><th scope="col">ที่ตั้งยิง</th><th scope="col">หน่วยที่จะยิง</th><th scope="col">ว.แล่น (วินาที)</th><th scope="col">จำนวน</th><th scope="col">เพิ่ม</th></tr></thead>
          <tbody>
            {rows.length ? rows.map((row) => (
              <tr key={row.id}>
                <th scope="row">{row.label}</th><td>{row.point}</td><td>{row.unit}</td>
                <td><strong>{row.value}</strong></td>
                <td>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    aria-label="จำนวน"
                  />
                </td>
                <td><button type="button" className="target-readonly-add" disabled aria-label={`เพิ่ม ${row.label}`} title="ยังไม่เปิดใช้งาน">เพิ่ม</button></td>
              </tr>
            )) : <tr><td colSpan={6} className="target-readonly-empty">ยังไม่มีรายการเป้าหมาย</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}
