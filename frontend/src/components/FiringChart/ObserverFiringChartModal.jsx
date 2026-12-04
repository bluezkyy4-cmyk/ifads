import React, { useEffect, useMemo, useState } from 'react';
import { Crosshair, Eye, EyeOff, Layers3, MapPin, PanelLeftClose } from 'lucide-react';
import Modal from '../common/Modal';
import FiringChart from './FiringChart';
import { useScenario } from '../../context/ScenarioContext';
import { formatFiringUnitName, missionDisplayName } from '../../utils/military';

function chartLayerGroups(scenario, missions) {
  return [
    {
      key: 'firing-units',
      label: 'หน่วยยิง',
      items: (scenario?.firingUnits || []).map((unit) => ({
        id: `fu:${unit.id}`,
        label: formatFiringUnitName(unit),
        detail: unit.activeFiringPoint?.name || null,
      })),
    },
    {
      key: 'observers',
      label: 'ผู้ตรวจการณ์',
      items: (scenario?.observers || []).map((observer) => ({
        id: `ob:${observer.id}`,
        label: observer.shortName || observer.callSign || observer.name || 'ผตน.',
        detail: observer.callSign && observer.shortName ? observer.callSign : null,
      })),
    },
    {
      key: 'targets',
      label: 'เป้าหมาย',
      items: [
        ...(scenario?.positions || [])
          .filter((position) => String(position.type || '').toUpperCase() === 'TARGET')
          .map((position) => ({
            id: `pos:${position.id}`,
            label: position.targetNumber || position.label || 'TARGET',
            detail: position.label && position.targetNumber ? position.label : null,
          })),
        ...(missions || []).map((mission) => ({
          id: `tgt:${mission.id}`,
          label: missionDisplayName(mission),
          detail: mission.cff?.targetDescription || null,
        })),
      ],
    },
    {
      key: 'reference-points',
      label: 'จุดอ้างอิง',
      items: (scenario?.positions || [])
        .filter((position) => String(position.type || '').toUpperCase() !== 'TARGET')
        .map((position) => ({
          id: `pos:${position.id}`,
          label: position.targetNumber || position.label || position.type || 'POINT',
          detail: position.type || null,
        })),
    },
  ].filter((group) => group.items.length > 0);
}

export default function ObserverFiringChartModal({
  open,
  onClose,
  mode = 'view',
  onConfirm = null,
}) {
  const { scenario, missions } = useScenario();
  const [selectedPoint, setSelectedPoint] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [hiddenEntityIds, setHiddenEntityIds] = useState(() => new Set());
  const picking = mode === 'pick';
  const chartMissions = Array.isArray(scenario?.chartMissions) ? scenario.chartMissions : missions;
  const layerGroups = useMemo(
    () => chartLayerGroups(scenario, chartMissions),
    [chartMissions, scenario],
  );
  const allLayerIds = useMemo(
    () => layerGroups.flatMap((group) => group.items.map((item) => item.id)),
    [layerGroups],
  );
  const visibleLayerCount = allLayerIds.filter((id) => !hiddenEntityIds.has(id)).length;

  useEffect(() => {
    if (open) setSelectedPoint(null);
  }, [open, mode]);

  function useSelectedPoint() {
    if (!selectedPoint || !onConfirm) return;
    onConfirm({
      easting: selectedPoint.eastingLabel,
      northing: selectedPoint.northingLabel,
      eastingMeters: selectedPoint.eastingMeters,
      northingMeters: selectedPoint.northingMeters,
    });
    onClose?.();
  }

  function toggleLayer(id) {
    setHiddenEntityIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleLayerGroup(group) {
    const showGroup = group.items.some((item) => hiddenEntityIds.has(item.id));
    setHiddenEntityIds((current) => {
      const next = new Set(current);
      group.items.forEach((item) => {
        if (showGroup) next.delete(item.id);
        else next.add(item.id);
      });
      return next;
    });
  }

  function toggleAllLayers() {
    const showAll = visibleLayerCount < allLayerIds.length;
    setHiddenEntityIds(showAll ? new Set() : new Set(allLayerIds));
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={picking ? 'เลือกพิกัดเป้าหมายจากแผนที่' : 'FIRING CHART'}
      accessible
      ariaLabel={picking ? 'เลือกพิกัดเป้าหมายจาก Firing Chart' : 'ดู Firing Chart'}
      panelClassName="observer-firing-chart-modal"
      bodyClassName="min-h-0 overflow-hidden p-0"
    >
      <div className="observer-firing-chart-surface">
        <div className="observer-firing-chart-guide">
          <button
            type="button"
            className="observer-firing-chart-layer-trigger"
            onClick={() => setDrawerOpen((current) => !current)}
            aria-expanded={drawerOpen}
            aria-controls="observer-firing-chart-layers"
          >
            <Layers3 aria-hidden="true" />
            <span>ชั้นข้อมูล</span>
            <strong className="font-numeric">{visibleLayerCount}/{allLayerIds.length}</strong>
          </button>
          <div className="observer-firing-chart-guide-copy">
            {picking ? <Crosshair aria-hidden="true" /> : <MapPin aria-hidden="true" />}
            <span>{picking ? 'แตะเพื่อเลือกพิกัด · ลากเพื่อเลื่อน · จีบสองนิ้วเพื่อย่อขยาย' : 'แตะเพื่ออ่านพิกัด · ลากเพื่อเลื่อน · จีบสองนิ้วเพื่อย่อขยาย'}</span>
          </div>
        </div>

        <div className="observer-firing-chart-map-body">
          {drawerOpen ? (
            <aside id="observer-firing-chart-layers" className="observer-firing-chart-layer-drawer" aria-label="ซ่อนหรือแสดงข้อมูลบนแผนที่">
              <div className="observer-firing-chart-layer-header">
                <div>
                  <strong>ชั้นข้อมูล</strong>
                  <span>ทุกหน่วยใน Scenario</span>
                </div>
                <button type="button" onClick={() => setDrawerOpen(false)} aria-label="ปิดชั้นข้อมูล">
                  <PanelLeftClose aria-hidden="true" />
                </button>
              </div>
              <button type="button" className="observer-firing-chart-layer-all" onClick={toggleAllLayers}>
                {visibleLayerCount === allLayerIds.length ? <Eye aria-hidden="true" /> : <EyeOff aria-hidden="true" />}
                <span>{visibleLayerCount === allLayerIds.length ? 'ซ่อนทั้งหมด' : 'แสดงทั้งหมด'}</span>
              </button>
              <div className="observer-firing-chart-layer-groups">
                {layerGroups.map((group) => {
                  const visibleCount = group.items.filter((item) => !hiddenEntityIds.has(item.id)).length;
                  return (
                    <section key={group.key} className="observer-firing-chart-layer-group">
                      <button type="button" className="observer-firing-chart-layer-group-toggle" onClick={() => toggleLayerGroup(group)}>
                        <span>{group.label}</span>
                        <strong className="font-numeric">{visibleCount}/{group.items.length}</strong>
                      </button>
                      <div>
                        {group.items.map((item) => {
                          const visible = !hiddenEntityIds.has(item.id);
                          return (
                            <button
                              key={item.id}
                              type="button"
                              className={`observer-firing-chart-layer-item ${visible ? 'is-visible' : ''}`.trim()}
                              onClick={() => toggleLayer(item.id)}
                              aria-pressed={visible}
                            >
                              {visible ? <Eye aria-hidden="true" /> : <EyeOff aria-hidden="true" />}
                              <span>
                                <strong>{item.label}</strong>
                                {item.detail ? <small>{item.detail}</small> : null}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  );
                })}
              </div>
            </aside>
          ) : null}

          <div className="observer-firing-chart-canvas" aria-label="Firing Chart">
            <FiringChart
              gridSelectionMode
              interactiveViewport
              scenarioOverride={scenario}
              missionsOverride={chartMissions}
              visibilityPolicy="user"
              hiddenEntityIds={hiddenEntityIds}
              onGridPointSelect={setSelectedPoint}
            />
          </div>
        </div>

        <footer className={`observer-firing-chart-footer ${picking ? 'is-picker' : ''}`.trim()}>
          <div className="observer-firing-chart-coordinate" aria-live="polite">
            <span>EASTING</span>
            <strong>{selectedPoint?.eastingLabel || '—'}</strong>
          </div>
          <div className="observer-firing-chart-coordinate" aria-live="polite">
            <span>NORTHING</span>
            <strong>{selectedPoint?.northingLabel || '—'}</strong>
          </div>
          {picking ? (
            <button
              type="button"
              disabled={!selectedPoint}
              onClick={useSelectedPoint}
              className="observer-firing-chart-use"
            >
              ใช้พิกัดนี้
            </button>
          ) : null}
        </footer>
      </div>
    </Modal>
  );
}
