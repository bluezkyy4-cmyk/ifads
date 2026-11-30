import React from 'react';
import toast from 'react-hot-toast';
import api from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
import { useScenario } from '../../context/ScenarioContext';
import { formatFiringUnitName, formatScenarioGridCoord } from '../../utils/military';

export default function PositionSidebar({ onClearEditRequest }) {
  const { user } = useAuth();
  const { scenario, loadScenario } = useScenario();
  const canEdit = ['ADMIN', 'FDO', 'COMPUTER', 'HCO'].includes(user.role);
  const units = Array.isArray(scenario?.firingUnits) ? scenario.firingUnits : [];
  const points = Array.isArray(scenario?.firingPoints) ? scenario.firingPoints : [];

  async function handleActivate(unit, point) {
    if (!scenario) return;
    onClearEditRequest?.();
    try {
      await api.put(`/firing-units/${unit.id}/active-firing-point`, { firingPointId: point.id });
      toast.success('เปลี่ยนที่ตั้งยิงแล้ว');
      await loadScenario();
    } catch (err) {
      toast.error(err.response?.data?.error || 'เปลี่ยนที่ตั้งยิงไม่ได้');
    }
  }

  function dispatchChartAction(type) {
    window.dispatchEvent(new CustomEvent(type));
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex-1 overflow-y-auto">
        {units.length === 0 ? (
          <div className="p-3 text-xs text-fdc-muted/60">ยังไม่มี Firing Unit</div>
        ) : (
          <div className="divide-y divide-fdc-grid/50">
            {units.map((unit) => {
              const unitPoints = points.filter((point) => point.firingUnitId === unit.id);
              const activeId = unit.activeFiringPointId;
              return (
                <div key={unit.id} className="px-2 py-2">
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="truncate text-detail font-bold text-fdc-yellow-text">{formatFiringUnitName(unit)}</span>
                    <span className="text-micro text-fdc-muted">{unitPoints.length}</span>
                  </div>
                  {unitPoints.length === 0 ? (
                    <div className="py-1 text-label text-fdc-muted/60">ยังไม่มีที่ตั้งยิง</div>
                  ) : (
                    <div className="space-y-1">
                      {unitPoints.map((point) => {
                        const isActive = point.id === activeId;
                        return (
                          <button
                            key={point.id}
                            type="button"
                            className={`w-full rounded-sm border px-2 py-1.5 text-left transition ${
                              isActive
                                ? 'border-fdc-olive bg-fdc-olive/20 text-fdc-lime'
                                : 'border-fdc-grid/50 bg-fdc-panel/25 text-fdc-yellow-text hover:border-fdc-olive/50 hover:bg-fdc-panel'
                            }`}
                            onClick={() => canEdit && !isActive ? handleActivate(unit, point) : null}
                            disabled={!canEdit || isActive}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate text-detail font-bold">{point.name}</span>
                              {isActive && <span className="text-micro font-bold tracking-widest">ACTIVE</span>}
                            </div>
                            <div className="mt-0.5 truncate font-numeric text-micro text-fdc-muted">
                              E{formatScenarioGridCoord(point.easting, scenario.llhcEasting)}
                              {' '}N{formatScenarioGridCoord(point.northing, scenario.llhcNorthing)}
                              {' '}ALT {point.altitude}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
            {points.length === 0 && (
              <div className="px-3 py-4 text-center text-xs text-fdc-muted/60">
                ยังไม่มี Firing Point
              </div>
            )}
          </div>
        )}
      </div>

      <div className="grid gap-1 border-t border-fdc-grid p-2">
        <button
          type="button"
          className="w-full rounded-sm border border-cyan-500/40 bg-cyan-950/25 px-2 py-1.5 text-detail font-bold tracking-wide text-cyan-200 transition hover:border-cyan-300/70 hover:bg-cyan-900/35 hover:text-cyan-100"
          onClick={() => dispatchChartAction('fdc-chart:toggle-fullscreen')}
        >
          Full Screen
        </button>
        {canEdit && (
          <button
            type="button"
            className="w-full rounded-sm border border-fdc-lime/45 bg-fdc-lime/10 px-2 py-1.5 text-detail font-bold tracking-wide text-fdc-lime transition hover:border-fdc-lime/80 hover:bg-fdc-lime/20 hover:text-fdc-yellow-text"
            onClick={() => dispatchChartAction('fdc-chart:add-station')}
          >
            + เพิ่มที่ตั้งยิง
          </button>
        )}
      </div>
    </div>
  );
}
