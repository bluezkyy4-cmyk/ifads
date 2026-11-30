import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw, Search, ScrollText } from 'lucide-react';
import api from '../../utils/api';
import {
  buildAlternatingTargetTones,
  buildUnitActivityParams,
  formatUnitActivityTimestamp,
  unitActivityEventMatchesScope,
} from '../../utils/unitActivityLog';

function actionTone(code = '') {
  if (/DELETE|CANCEL|EOM/.test(code)) return 'danger';
  if (/FIRE|ISSUED|DISPATCH/.test(code)) return 'yellow-accent';
  if (/CFF|OBSERVER|OBSERVATION|CORRECTION/.test(code)) return 'cyan';
  if (/READY|ACTIVATED|LINKED|SAVED|CREATED/.test(code)) return 'lime';
  return 'muted';
}

function valueOrDash(value) {
  return value || '—';
}

export default function UnitActivityLogViewer({
  scenario,
  socket,
  selectedUnitId = '',
  allowAllUnits = false,
  layout = 'full',
  embedded = false,
  hideToolbar = false,
  controlledSearchInput,
  refreshSignal = 0,
  pageSize = 50,
  className = '',
}) {
  const units = scenario?.firingUnits || [];
  const [scope, setScope] = useState(allowAllUnits ? 'all' : selectedUnitId);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [items, setItems] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const scrollRef = useRef(null);
  const requestRef = useRef(0);
  const refreshSignalRef = useRef(refreshSignal);
  const effectiveSearchInput = typeof controlledSearchInput === 'string'
    ? controlledSearchInput
    : searchInput;

  useEffect(() => {
    if (!allowAllUnits) setScope(selectedUnitId || '');
  }, [allowAllUnits, selectedUnitId]);

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(effectiveSearchInput), 250);
    return () => window.clearTimeout(timer);
  }, [effectiveSearchInput]);

  const load = useCallback(async ({ append = false, preserveScroll = false } = {}) => {
    if (!scenario?.id || !scope) {
      setItems([]);
      setNextCursor(null);
      return;
    }
    const requestId = ++requestRef.current;
    const savedTop = preserveScroll ? scrollRef.current?.scrollTop || 0 : 0;
    append ? setLoadingMore(true) : setLoading(true);
    setError('');
    try {
      const { data } = await api.get(`/scenarios/${scenario.id}/unit-activity-logs`, {
        params: buildUnitActivityParams({ scope, search, cursor: append ? nextCursor : null, limit: pageSize }),
      });
      if (requestId !== requestRef.current) return;
      setItems((current) => append ? [...current, ...(data.items || [])] : (data.items || []));
      setNextCursor(data.nextCursor || null);
      if (preserveScroll) window.requestAnimationFrame(() => {
        if (scrollRef.current) scrollRef.current.scrollTop = savedTop;
      });
    } catch (loadError) {
      if (requestId === requestRef.current) setError(loadError.response?.data?.error || 'โหลด Activity Log ไม่ได้');
    } finally {
      if (requestId === requestRef.current) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }, [nextCursor, pageSize, scenario?.id, scope, search]);

  useEffect(() => { load(); }, [scenario?.id, scope, search]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (refreshSignalRef.current === refreshSignal) return;
    refreshSignalRef.current = refreshSignal;
    load({ preserveScroll: true });
  }, [load, refreshSignal]);

  useEffect(() => {
    if (!socket || !scenario?.id) return undefined;
    const onCreated = (event) => {
      if (String(event?.scenarioId || '') !== String(scenario.id)) return;
      if (!unitActivityEventMatchesScope(event, scope)) return;
      load({ preserveScroll: true });
    };
    socket.on('unit-activity-log:created', onCreated);
    return () => socket.off('unit-activity-log:created', onCreated);
  }, [load, scenario?.id, scope, socket]);

  const scopeLabel = useMemo(() => {
    if (scope === 'all') return 'ทุกหน่วย / ทั้งระบบ';
    if (scope === 'system') return 'ระบบ / ไม่ระบุหน่วย';
    const unit = units.find((item) => String(item.id) === String(scope));
    return unit?.shortName || unit?.unitName || unit?.callSign || 'ยังไม่ได้เลือกหน่วยยิง';
  }, [scope, units]);
  const targetTones = useMemo(() => buildAlternatingTargetTones(items), [items]);
  const layoutClass = layout === 'dual-adaptive' ? 'is-dual-adaptive' : '';
  const embeddedClass = embedded ? 'is-embedded' : '';

  return (
    <section className={`unit-activity-log ${layoutClass} ${embeddedClass} ${className}`.trim()} aria-label={`Unit activity log · ${scopeLabel}`}>
      {!hideToolbar && <div className="unit-activity-toolbar">
        <div className="unit-activity-heading">
          <ScrollText size={18} aria-hidden="true" />
          <div><strong>OPERATION LOG</strong><span>{scopeLabel}</span></div>
        </div>
        {allowAllUnits && (
          <label className="unit-activity-scope">
            <span className="sr-only">เลือกขอบเขต Log</span>
            <select value={scope} onChange={(event) => setScope(event.target.value)}>
              <option value="all">ALL UNITS</option>
              <option value="system">SYSTEM / UNASSIGNED</option>
              {units.map((unit) => <option key={unit.id} value={unit.id}>{unit.shortName || unit.unitName || unit.callSign}</option>)}
            </select>
          </label>
        )}
        <label className="unit-activity-search">
          <Search size={17} aria-hidden="true" />
          <span className="sr-only">ค้นหา Log</span>
          <input value={effectiveSearchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder={embedded ? 'ค้นหา Log' : 'ค้นเวลา ผู้ใช้ หน่วย FP เป้าหมาย Observer หรือ Action'} />
        </label>
        <button type="button" className="unit-activity-refresh" onClick={() => load({ preserveScroll: true })} aria-label="รีเฟรช Log" disabled={loading}>
          <RefreshCw size={17} aria-hidden="true" />
        </button>
      </div>}

      {!scope ? (
        <div className="unit-activity-empty">เลือก FIRING UNIT ก่อนเพื่อดู Log ที่เกี่ยวข้อง</div>
      ) : error ? (
        <div className="unit-activity-empty is-error" role="alert"><span>{error}</span><button type="button" onClick={() => load()}>ลองใหม่</button></div>
      ) : (
        <div className="unit-activity-table-scroll" ref={scrollRef}>
          <div className="unit-activity-table" role="table" aria-busy={loading}>
            <div className="unit-activity-row is-header" role="row">
              <span role="columnheader" className="is-time">TIMESTAMP</span><span role="columnheader" className="is-actor">ACTOR</span><span role="columnheader" className="is-unit">UNIT</span><span role="columnheader" className="is-fp">FP</span><span role="columnheader" className="is-target">TARGET</span><span role="columnheader" className="is-observer">OBSERVER</span><span role="columnheader" className="is-action">ACTION</span>
            </div>
            {loading && items.length === 0 ? <div className="unit-activity-empty">กำลังโหลด Log…</div> : null}
            {!loading && items.length === 0 ? <div className="unit-activity-empty">ไม่พบ Log ในขอบเขตนี้</div> : null}
            {items.map((item, index) => {
              const unitsLabel = item.unitScopes?.length ? item.unitScopes.map((entry) => entry.unitLabel).join(', ') : 'SYSTEM';
              const actor = [item.actorName, item.actorRole].filter(Boolean).join(' · ') || 'SYSTEM';
              return (
                <div className="unit-activity-row" role="row" key={item.id} aria-label={`${formatUnitActivityTimestamp(item.occurredAt)} ${actor} ${unitsLabel} ${item.actionLabel}`}>
                  <span role="cell" className="is-time font-numeric" title={formatUnitActivityTimestamp(item.occurredAt)}>{formatUnitActivityTimestamp(item.occurredAt)}</span>
                  <span role="cell" className="is-actor" title={actor}>{actor}</span>
                  <span role="cell" className="is-unit" title={unitsLabel}>{unitsLabel}</span>
                  <span role="cell" className="is-fp" title={valueOrDash(item.firingPointLabel)}>{valueOrDash(item.firingPointLabel)}</span>
                  <span role="cell" className={`is-target is-${targetTones[index]}`} title={valueOrDash(item.targetLabel)}>{valueOrDash(item.targetLabel)}</span>
                  <span role="cell" className="is-observer" title={valueOrDash(item.observerLabel)}>{valueOrDash(item.observerLabel)}</span>
                  <span role="cell" className="is-action"><span className={`unit-activity-action is-${actionTone(item.actionCode)}`} title={item.actionLabel}>{item.actionLabel}</span></span>
                </div>
              );
            })}
            {nextCursor ? <button type="button" className="unit-activity-more" onClick={() => load({ append: true, preserveScroll: true })} disabled={loadingMore}>{loadingMore ? 'กำลังโหลด…' : `โหลดเพิ่มอีก ${pageSize} รายการ`}</button> : null}
          </div>
        </div>
      )}
    </section>
  );
}
