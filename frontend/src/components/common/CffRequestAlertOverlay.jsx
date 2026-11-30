import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import { RadioTower, Target } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../hooks/useSocket';
import api from '../../utils/api';
import {
  cffAlertIdentity,
  cffSourceAlertId,
  mergeCffAlerts,
  removeCffAlert,
  sortCffAlerts,
} from '../../utils/cffAlertQueue';
import {
  mergeOperationalAlerts,
  operationalAlertIdentity,
  operationalAlertBaseId,
  removeOperationalAlert,
  resolveDualOperationalAlertSides,
  shouldCenterDualOperationalAlert,
  sortOperationalAlerts,
} from '../../utils/operationalAlerts';
import { useModalSurface } from './Modal';
import CommandAlertDeck from './CommandAlertDeck';
import { useCffAlertSurface } from '../../context/CffAlertSurfaceContext';
import {
  filterPreferredDualCffAlertDeliveries,
  resolveDualAlertSides,
  shouldGloballyBlockDualOwnerAction,
} from '../../utils/dualAlertRouting';
import {
  combineCommandAlerts,
  matchesHubObserverAlert,
  matchesHubOperationalAlert,
} from '../../utils/commandAlertDeck';
import { alertRecipientText, alertSenderText } from '../../utils/alertSender';
import { alertDisplayTitle } from '../../utils/alertPresentation';
import { playAlertSoundOnce } from '../../utils/alertSound';

const CFF_ALERT_ROLES = new Set(['ADMIN', 'FDO', 'COMMANDER', 'COMPUTER']);
const DUAL_OPERATIONAL_ROLES = new Set(['ADMIN', 'FDO', 'COMMANDER', 'COMPUTER', 'HCO']);
const FADE_DURATION_MS = 150;

function wait(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export default function CffRequestAlertOverlay() {
  const { user, token, loading } = useAuth();
  const role = String(user?.role || '').toUpperCase();
  const cffEnabled = Boolean(user && CFF_ALERT_ROLES.has(role));
  const operationalEnabled = Boolean(user && DUAL_OPERATIONAL_ROLES.has(role));
  const enabled = cffEnabled || operationalEnabled;
  const { socket } = useSocket(enabled ? token : null);
  const [alerts, setAlerts] = useState([]);
  const [operationalAlerts, setOperationalAlerts] = useState([]);
  const [dismissingIds, setDismissingIds] = useState(() => new Set());
  const dismissingRef = useRef(new Set());
  const [acknowledging, setAcknowledging] = useState(false);
  const [errorText, setErrorText] = useState('');
  const panelRef = useRef(null);
  const requestGenerationRef = useRef(0);
  const operationalGenerationRef = useRef(0);
  const { hubSurface, dualSurface } = useCffAlertSurface();
  const hubRouteDataRef = useRef(hubSurface?.routeData || null);
  const dualRouteDataRef = useRef(dualSurface?.routeData || null);
  hubRouteDataRef.current = hubSurface?.routeData || null;
  dualRouteDataRef.current = dualSurface?.routeData || null;
  const isDual = Boolean(dualSurface?.routeData?.scenarioId);
  const isHub = !isDual && Boolean(hubSurface?.routeData?.scenarioId);
  const scenarioId = String(dualSurface?.routeData?.scenarioId || hubSurface?.routeData?.scenarioId || '');
  const currentAlert = alerts[0] || null;
  const dualFireStationIds = useMemo(() => {
    if (!isDual) return [];
    return [...new Set(['left', 'right']
      .map((side) => String(dualSurface?.routeData?.contexts?.[side]?.fireStationId || '').trim())
      .filter(Boolean))];
  }, [dualSurface, isDual]);
  const dualFireStationKey = dualFireStationIds.join(',');

  const refreshAlerts = useCallback(async () => {
    if (!cffEnabled && !isDual) {
      setAlerts([]);
      return;
    }
    const generation = ++requestGenerationRef.current;
    try {
      const { data } = await api.get('/observer-alerts/pending', {
        params: isDual ? {
          surface: 'DUAL',
          scenarioId,
          fireStationIds: dualFireStationKey,
        } : undefined,
      });
      if (requestGenerationRef.current !== generation) return;
      setAlerts(sortCffAlerts(Array.isArray(data?.alerts) ? data.alerts : []));
      setErrorText('');
    } catch (error) {
      if (requestGenerationRef.current !== generation) return;
      setErrorText(error.response?.data?.error || 'โหลดรายการ CFF แจ้งเตือนไม่สำเร็จ');
    }
  }, [cffEnabled, dualFireStationKey, isDual, scenarioId]);

  const refreshOperationalAlerts = useCallback(async () => {
    if (!operationalEnabled || (!isDual && !isHub) || !scenarioId) {
      setOperationalAlerts([]);
      return;
    }
    const generation = ++operationalGenerationRef.current;
    try {
      const { data } = await api.get('/operational-alerts/pending', {
        params: {
          scenarioId,
          ...(isDual ? { surface: 'DUAL', fireStationIds: dualFireStationKey } : {}),
        },
      });
      if (operationalGenerationRef.current !== generation) return;
      setOperationalAlerts(sortOperationalAlerts(Array.isArray(data?.alerts) ? data.alerts : []));
    } catch (error) {
      if (operationalGenerationRef.current !== generation) return;
      toast.error(error.response?.data?.error || 'โหลด Operational Alert ไม่สำเร็จ');
    }
  }, [dualFireStationKey, isDual, isHub, operationalEnabled, scenarioId]);

  const acknowledgeCurrent = useCallback(async () => {
    const queueId = cffAlertIdentity(currentAlert);
    const alertId = cffSourceAlertId(currentAlert);
    if (!queueId || !alertId || acknowledging) return;
    setAcknowledging(true);
    setErrorText('');
    const resultPromise = api.post('/observer-alerts/acknowledge', {
        source: currentAlert.source || (alertId.startsWith('cff:') ? 'CFF' : 'OBSERVER_EVENT'),
        alertId,
        missionId: currentAlert.missionId,
        deliveryFireStationId: currentAlert.deliveryFireStationId,
      }, { skipSilentRefresh: true })
      .then(() => ({ ok: true }))
      .catch((error) => ({ ok: false, error }));
    await wait(FADE_DURATION_MS);
    setAlerts((current) => removeCffAlert(current, queueId));
    setAcknowledging(false);
    const result = await resultPromise;
    if (!result.ok) {
      const { error } = result;
      setAlerts((current) => mergeCffAlerts(current, currentAlert));
      setErrorText(error.response?.data?.error || 'รับทราบ CFF ไม่สำเร็จ กรุณาลองอีกครั้ง');
      toast.error(error.response?.data?.error || 'รับทราบ CFF ไม่สำเร็จ');
    }
  }, [acknowledging, currentAlert]);

  const dismissStackAlert = useCallback(async (alert) => {
    const isOperational = String(alert?.source || '').toUpperCase() === 'OPERATIONAL';
    const queueId = isOperational ? operationalAlertIdentity(alert) : cffAlertIdentity(alert);
    const alertId = isOperational ? operationalAlertBaseId(alert) : cffSourceAlertId(alert);
    if (!queueId || !alertId || dismissingRef.current.has(queueId)) return;
    dismissingRef.current.add(queueId);
    setDismissingIds(new Set(dismissingRef.current));
    const request = (isOperational
        ? api.post(`/operational-alerts/${alertId}/acknowledge`, {
          revision: alert.revision || 1,
          deliveryFireStationId: alert.deliveryFireStationId,
          ...(isDual ? { surface: 'DUAL' } : {}),
        }, { skipSilentRefresh: true })
        : api.post('/observer-alerts/acknowledge', {
          source: alert.source || (alertId.startsWith('cff:') ? 'CFF' : 'OBSERVER_EVENT'),
          alertId,
          missionId: alert.missionId,
          deliveryFireStationId: alert.deliveryFireStationId,
          ...(isDual ? {
            surface: 'DUAL',
            scenarioId,
            fireStationId: alert.destinationFireStationId,
          } : {}),
        }, { skipSilentRefresh: true }))
      .then(() => ({ ok: true }))
      .catch((error) => ({ ok: false, error }));
    await wait(FADE_DURATION_MS);
    if (isOperational) setOperationalAlerts((current) => removeOperationalAlert(current, queueId, alert.revision || 1));
    else setAlerts((current) => removeCffAlert(current, queueId));
    const result = await request;
    try {
      if (!result.ok) throw result.error;
    } catch (error) {
      if (isOperational) setOperationalAlerts((current) => mergeOperationalAlerts(current, alert));
      else setAlerts((current) => mergeCffAlerts(current, alert));
      toast.error(error.response?.data?.error || 'รับทราบ Alert ไม่สำเร็จ กรุณาลองอีกครั้ง');
    } finally {
      dismissingRef.current.delete(queueId);
      setDismissingIds(new Set(dismissingRef.current));
    }
  }, [isDual, scenarioId]);

  const hubAlerts = useMemo(() => {
    if (!isHub) return [];
    return combineCommandAlerts(
      alerts.filter((alert) => matchesHubObserverAlert(alert, hubSurface.routeData)),
      operationalAlerts.filter((alert) => matchesHubOperationalAlert(alert, hubSurface.routeData)),
    );
  }, [alerts, hubSurface, isHub, operationalAlerts]);
  const dualAlertBuckets = useMemo(() => {
    const empty = { center: [], left: [], right: [] };
    if (!isDual) return empty;
    const maps = { center: new Map(), left: new Map(), right: new Map() };
    const push = (bucket, alert, key) => {
      const current = maps[bucket].get(key);
      if (!current || Number(alert?.revision || 1) >= Number(current?.revision || 1)) {
        maps[bucket].set(key, alert);
      }
    };
    filterPreferredDualCffAlertDeliveries(alerts, dualSurface.routeData).forEach((alert) => {
      if (String(alert?.scenarioId || '') !== scenarioId) return;
      const key = `cff:${cffSourceAlertId(alert) || cffAlertIdentity(alert)}`;
      const sides = resolveDualAlertSides(alert, dualSurface.routeData);
      if (shouldGloballyBlockDualOwnerAction(alert, dualSurface.routeData)) {
        push('center', alert, key);
        return;
      }
      sides.forEach((side) => push(side, alert, key));
    });
    operationalAlerts.forEach((alert) => {
      if (String(alert?.scenarioId || '') !== scenarioId) return;
      const sides = resolveDualOperationalAlertSides(alert, dualSurface.routeData);
      const key = `operational:${operationalAlertBaseId(alert) || operationalAlertIdentity(alert)}`;
      if (shouldCenterDualOperationalAlert(alert, dualSurface.routeData)) {
        push('center', alert, key);
        return;
      }
      sides.forEach((side) => push(side, alert, key));
    });
    maps.center.forEach((_, key) => {
      maps.left.delete(key);
      maps.right.delete(key);
    });
    return {
      center: combineCommandAlerts([...maps.center.values()]),
      left: combineCommandAlerts([...maps.left.values()]),
      right: combineCommandAlerts([...maps.right.values()]),
    };
  }, [alerts, dualSurface, isDual, operationalAlerts, scenarioId]);
  const dualPersonalAlerts = dualAlertBuckets.center;
  const hubFrontAlert = hubAlerts[0] || null;
  const dualPersonalFrontAlert = dualPersonalAlerts[0] || null;
  const blockingAlert = isDual
    ? dualPersonalFrontAlert
    : isHub
      ? hubFrontAlert
      : currentAlert;

  useModalSurface({
    open: Boolean(blockingAlert),
    onClose: isDual
      ? () => dismissStackAlert(dualPersonalFrontAlert)
      : isHub
        ? () => dismissStackAlert(hubFrontAlert)
        : acknowledgeCurrent,
    panelRef,
    accessible: true,
  });

  useEffect(() => {
    if (loading || !enabled) {
      requestGenerationRef.current += 1;
      operationalGenerationRef.current += 1;
      setAlerts([]);
      setOperationalAlerts([]);
      return undefined;
    }
    refreshAlerts();
    refreshOperationalAlerts();
    return undefined;
  }, [enabled, loading, refreshAlerts, refreshOperationalAlerts]);

  useEffect(() => {
    if (!socket || !enabled) return undefined;
    const handleNewAlert = (payload) => {
      setAlerts((current) => mergeCffAlerts(current, payload));
      const dualRouteData = dualRouteDataRef.current;
      const hubRouteData = hubRouteDataRef.current;
      const visibleOnSurface = isDual
        ? String(payload?.scenarioId || '') === scenarioId
          && filterPreferredDualCffAlertDeliveries([payload], dualRouteData).length > 0
          && (
            shouldGloballyBlockDualOwnerAction(payload, dualRouteData)
            || resolveDualAlertSides(payload, dualRouteData).length > 0
          )
        : isHub
          ? matchesHubObserverAlert(payload, hubRouteData)
          : cffEnabled;
      if (visibleOnSurface) void playAlertSoundOnce(payload);
    };
    const handleRefresh = () => refreshAlerts();
    const handleAcknowledged = () => refreshAlerts();
    const handleOperational = (payload) => {
      if ((!isDual && !isHub) || String(payload?.scenarioId || '') !== scenarioId) return;
      setOperationalAlerts((current) => payload?.active === false
        ? current.filter((item) => operationalAlertBaseId(item) !== operationalAlertBaseId(payload))
        : mergeOperationalAlerts(current, payload));
      const dualRouteData = dualRouteDataRef.current;
      const hubRouteData = hubRouteDataRef.current;
      const visibleOnSurface = payload?.active !== false && (isDual
        ? shouldCenterDualOperationalAlert(payload, dualRouteData)
          || resolveDualOperationalAlertSides(payload, dualRouteData).length > 0
        : matchesHubOperationalAlert(payload, hubRouteData));
      if (visibleOnSurface) void playAlertSoundOnce(payload);
    };
    const handleOperationalAcknowledged = (payload) => {
      if (payload?.alertId) refreshOperationalAlerts();
    };
    const handleFdcRefresh = (payload) => {
      if (payload?.scenarioId && String(payload.scenarioId) !== scenarioId) return;
      refreshAlerts();
      refreshOperationalAlerts();
    };
    const handleConnect = () => {
      refreshAlerts();
      refreshOperationalAlerts();
    };
    socket.on('cff:new-alert', handleNewAlert);
    socket.on('cff:alerts:refresh', handleRefresh);
    socket.on('cff:alert-acknowledged', handleAcknowledged);
    socket.on('observer:mission-alert', handleNewAlert);
    socket.on('observer:alerts:refresh', handleRefresh);
    socket.on('observer:alert-acknowledged', handleAcknowledged);
    socket.on('dual:cff-alerts:refresh', refreshAlerts);
    socket.on('operational-alert:upsert', handleOperational);
    socket.on('operational-alert:acknowledged', handleOperationalAcknowledged);
    socket.on('operational-alerts:refresh', refreshOperationalAlerts);
    socket.on('fdc-alerts:refresh', handleFdcRefresh);
    socket.on('connect', handleConnect);
    return () => {
      socket.off('cff:new-alert', handleNewAlert);
      socket.off('cff:alerts:refresh', handleRefresh);
      socket.off('cff:alert-acknowledged', handleAcknowledged);
      socket.off('observer:mission-alert', handleNewAlert);
      socket.off('observer:alerts:refresh', handleRefresh);
      socket.off('observer:alert-acknowledged', handleAcknowledged);
      socket.off('dual:cff-alerts:refresh', refreshAlerts);
      socket.off('operational-alert:upsert', handleOperational);
      socket.off('operational-alert:acknowledged', handleOperationalAcknowledged);
      socket.off('operational-alerts:refresh', refreshOperationalAlerts);
      socket.off('fdc-alerts:refresh', handleFdcRefresh);
      socket.off('connect', handleConnect);
    };
  }, [cffEnabled, enabled, isDual, isHub, refreshAlerts, refreshOperationalAlerts, scenarioId, socket]);

  useEffect(() => {
    if (!enabled) return undefined;
    const handleVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      refreshAlerts();
      refreshOperationalAlerts();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [enabled, refreshAlerts, refreshOperationalAlerts]);

  const alertsBySide = dualAlertBuckets;

  if (typeof document === 'undefined') return null;

  if (isDual) {
    if (dualPersonalFrontAlert) {
      return createPortal(
        <CommandAlertDeck
          alerts={dualPersonalAlerts}
          dismissingIds={dismissingIds}
          onDismiss={dismissStackAlert}
          frontCardRef={panelRef}
          errorText={errorText}
        />,
        document.body,
        'dual-personal-command-alert-deck',
      );
    }
    return ['left', 'right'].map((side) => {
      const target = dualSurface?.targets?.[side]?.current;
      if (!target || !alertsBySide[side].length) return null;
      return createPortal(
        <CommandAlertDeck
          alerts={alertsBySide[side]}
          contained
          dismissingIds={dismissingIds}
          onDismiss={dismissStackAlert}
        />,
        target,
        `dual-operational-alerts-${side}`,
      );
    });
  }

  if (isHub && hubFrontAlert) {
    return createPortal(
      <CommandAlertDeck
        alerts={hubAlerts}
        dismissingIds={dismissingIds}
        onDismiss={dismissStackAlert}
        frontCardRef={panelRef}
        errorText={errorText}
      />,
      document.body,
      'hub-command-alert-deck',
    );
  }

  if (!currentAlert) return null;
  const currentTitle = alertDisplayTitle(currentAlert, 'มีข้อมูลใหม่จากผู้ตรวจการณ์');
  const currentRecipient = alertRecipientText(currentAlert);
  const currentSender = alertSenderText(currentAlert);
  const currentWatching = String(currentAlert.deliveryMode || '').toUpperCase() === 'WATCH';
  const CurrentDeliveryIcon = currentWatching ? RadioTower : Target;
  const statusText = acknowledging
    ? 'กำลังรับทราบ…'
    : errorText || (alerts.length > 1 ? `รายการที่ 1 จาก ${alerts.length}` : '');
  return createPortal(
    <div
      className={`cff-request-alert-overlay ${acknowledging ? 'is-acknowledging' : ''}`}
      onPointerDown={(event) => {
        event.preventDefault();
        event.stopPropagation();
        acknowledgeCurrent();
      }}
    >
      <div
        ref={panelRef}
        className={`cff-request-alert-panel delivery-${currentWatching ? 'watch' : 'action'}`}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="cff-request-alert-title"
        aria-describedby="cff-request-alert-description"
        tabIndex={-1}
        onKeyDown={(event) => {
          if (!['Enter', ' ', 'Escape'].includes(event.key)) return;
          event.preventDefault();
          event.stopPropagation();
          acknowledgeCurrent();
        }}
      >
        <div className="cff-request-alert-signal" aria-hidden="true">
          <span className="cff-request-alert-signal-icon"><RadioTower size={28} strokeWidth={2.2} /></span>
          <span className="cff-request-alert-kicker">{currentAlert.kicker || 'OBSERVER UPDATE'}</span>
          <span className={`cff-request-alert-delivery is-${currentWatching ? 'watch' : 'action'}`}>
            <CurrentDeliveryIcon aria-hidden="true" />
            {currentWatching ? 'เฝ้าฟัง' : 'ปฏิบัติ'}
          </span>
        </div>
        <h2 id="cff-request-alert-title">{currentTitle}</h2>
        <div id="cff-request-alert-description" className="cff-request-alert-identity">
          <strong className="font-numeric">{currentAlert.targetLabel || `CFF #${currentAlert.cffNumber || '—'}`}</strong>
          <span className="cff-request-alert-party is-recipient">{currentRecipient}</span>
          <span className="cff-request-alert-party is-sender">{currentSender}</span>
        </div>
        {statusText ? <div className={`cff-request-alert-hint ${errorText ? 'is-error' : ''}`}>{statusText}</div> : null}
      </div>
    </div>,
    document.body,
    'global-cff-alert',
  );
}
