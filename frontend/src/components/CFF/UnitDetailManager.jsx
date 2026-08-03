import React, { useEffect, useMemo, useState } from 'react';
import { Crosshair, RadioTower, ScanSearch } from 'lucide-react';
import api from '../../utils/api';
import { useScenario } from '../../context/ScenarioContext';
import StationManager from './StationManager';
import ObserverManager from './ObserverManager';
import FiringUnitManager from './FiringUnitManager';

const UNIT_DETAIL_TABS = [
  {
    id: 'firing-unit',
    label: 'Firing Unit',
    eyebrow: 'หน่วยยิง',
    description: 'AOL, deflection, primary gun, MVV',
    Icon: Crosshair,
  },
  {
    id: 'station',
    label: 'FDC / Fire Station',
    eyebrow: 'สถานี',
    description: 'Destination and FDC call signs',
    Icon: RadioTower,
  },
  {
    id: 'observer',
    label: 'Observer',
    eyebrow: 'ผู้ตรวจการณ์',
    description: 'Observer identity and location',
    Icon: ScanSearch,
  },
];

function normalizeUnitDetailTab(value) {
  return UNIT_DETAIL_TABS.some((item) => item.id === value) ? value : UNIT_DETAIL_TABS[0].id;
}

export default function UnitDetailManager({
  initialTab = 'firing-unit',
  showTitle = true,
  className = 'panel no-print max-w-5xl',
  allowedTabs = null,
  readOnly = false,
}) {
  const { scenario, loadScenario } = useScenario();
  const allowedTabsKey = Array.isArray(allowedTabs) ? allowedTabs.join('|') : '';
  const visibleTabs = useMemo(
    () => UNIT_DETAIL_TABS.filter((item) => !Array.isArray(allowedTabs) || allowedTabs.includes(item.id)),
    [allowedTabsKey]
  );
  const normalizeVisibleTab = (value) => (
    visibleTabs.some((item) => item.id === value)
      ? value
      : (visibleTabs[0]?.id || normalizeUnitDetailTab(value))
  );
  const [tab, setTab] = useState(() => normalizeVisibleTab(initialTab));
  const [stations, setStations] = useState([]);
  const [observers, setObservers] = useState([]);
  const [firingUnits, setFiringUnits] = useState([]);

  useEffect(() => {
    setTab(normalizeVisibleTab(initialTab));
  }, [initialTab, allowedTabsKey]);

  useEffect(() => {
    if (!scenario) return;
    setStations(Array.isArray(scenario.fireStations) ? scenario.fireStations : []);
    setObservers(Array.isArray(scenario.observers) ? scenario.observers : []);
    setFiringUnits(Array.isArray(scenario.firingUnits) ? scenario.firingUnits : []);
  }, [scenario]);

  useEffect(() => {
    if (!scenario?.id) return;
    let cancelled = false;
    Promise.allSettled([
      api.get(`/scenarios/${scenario.id}/stations`),
      api.get(`/scenarios/${scenario.id}/observers`),
      api.get(`/scenarios/${scenario.id}/firing-units`),
    ]).then(([stationResult, observerResult, unitResult]) => {
      if (cancelled) return;
      if (stationResult.status === 'fulfilled') setStations(stationResult.value.data || []);
      if (observerResult.status === 'fulfilled') setObservers(observerResult.value.data || []);
      if (unitResult.status === 'fulfilled') setFiringUnits(unitResult.value.data || []);
    });
    return () => {
      cancelled = true;
    };
  }, [scenario?.id]);

  function refreshScenario() {
    return loadScenario?.();
  }

  function updateUnits(next) {
    if (Array.isArray(next)) setFiringUnits(next);
    refreshScenario();
  }

  function updateStations(next) {
    if (Array.isArray(next)) setStations(next);
    refreshScenario();
  }

  function updateObservers(next) {
    if (Array.isArray(next)) setObservers(next);
    refreshScenario();
  }

  const tabCounts = {
    'firing-unit': firingUnits.length,
    station: stations.length,
    observer: observers.length,
  };

  const activeContent = (
    <>
      {tab === 'firing-unit' && (
        <FiringUnitManager scenarioId={scenario?.id} scenario={scenario} units={firingUnits} onUpdate={updateUnits} />
      )}

      {tab === 'station' && (
        <StationManager scenarioId={scenario?.id} scenario={scenario} stations={stations} onUpdate={updateStations} />
      )}

      {tab === 'observer' && (
        <ObserverManager scenarioId={scenario?.id} scenario={scenario} observers={observers} onUpdate={updateObservers} readOnly={readOnly} />
      )}
    </>
  );

  return (
    <section className={`${className} unit-detail-manager`.trim()}>
      {showTitle && (
        <>
          <div className="panel-header">Unit Detail Manager / จัดการรายละเอียดหน่วย</div>
          <p className="mb-4 text-xs text-fdc-muted">
            ใช้ section นี้สำหรับจัดการรายละเอียดของหน่วยยิง สถานี FDC และผู้ตรวจการณ์
          </p>
        </>
      )}

      <div className="unit-detail-workspace">
        <div className="unit-detail-tabs" role="tablist" aria-label="Unit detail sections">
          {visibleTabs.map((item) => {
            const Icon = item.Icon;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                className={`unit-detail-tab ${tab === item.id ? 'is-active' : ''}`}
                onClick={() => setTab(item.id)}
              >
                <span className="unit-detail-tab-icon" aria-hidden="true">
                  <Icon size={17} strokeWidth={2.1} />
                </span>
                <span className="unit-detail-tab-copy">
                  <span className="unit-detail-tab-eyebrow">{item.eyebrow}</span>
                  <span className="unit-detail-tab-title">{item.label}</span>
                  <span className="unit-detail-tab-description">{item.description}</span>
                </span>
                <span className="unit-detail-tab-count">{tabCounts[item.id]}</span>
              </button>
            );
          })}
        </div>

        <div
          className="unit-detail-panel"
          role="tabpanel"
          aria-label={visibleTabs.find((item) => item.id === tab)?.label || 'Unit detail'}
        >
          {activeContent}
        </div>
      </div>
    </section>
  );
}
