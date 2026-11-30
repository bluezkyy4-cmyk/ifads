import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import api from '../../utils/api';
import {
  mergeOperationalAlerts,
  matchesGunOperationalAlert,
  operationalAlertBaseId,
  operationalAlertIdentity,
  removeOperationalAlert,
  sortOperationalAlerts,
} from '../../utils/operationalAlerts';
import CommandAlertDeck from './CommandAlertDeck';
import { useModalSurface } from './Modal';
import { playAlertSoundOnce } from '../../utils/alertSound';

const FADE_DURATION_MS = 150;
const wait = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms));

export default function GunOperationalAlertOverlay({ socket, mapping }) {
  const [alerts, setAlerts] = useState([]);
  const [dismissingIds, setDismissingIds] = useState(() => new Set());
  const [errorText, setErrorText] = useState('');
  const dismissingRef = useRef(new Set());
  const generationRef = useRef(0);
  const panelRef = useRef(null);
  const frontAlert = alerts[0] || null;

  const refresh = useCallback(async () => {
    const generation = ++generationRef.current;
    if (!mapping?.active) {
      setAlerts([]);
      setErrorText('');
      return;
    }
    setAlerts((current) => current.filter((item) => matchesGunOperationalAlert(item, mapping)));
    try {
      const { data } = await api.get('/operational-alerts/pending');
      if (generationRef.current !== generation) return;
      setAlerts(sortOperationalAlerts((data?.alerts || []).filter((item) => matchesGunOperationalAlert(item, mapping))));
      setErrorText('');
    } catch (error) {
      if (generationRef.current === generation) toast.error(error.response?.data?.error || 'โหลด Alert หมู่ปืนไม่สำเร็จ');
    }
  }, [mapping]);

  const dismiss = useCallback(async (alert) => {
    const queueId = operationalAlertIdentity(alert);
    const alertId = operationalAlertBaseId(alert);
    if (!queueId || !alertId || dismissingRef.current.has(queueId)) return;
    setErrorText('');
    dismissingRef.current.add(queueId);
    setDismissingIds(new Set(dismissingRef.current));
    const request = api.post(
      `/operational-alerts/${alertId}/acknowledge`,
      { revision: alert.revision || 1 },
      { skipSilentRefresh: true },
    )
      .then(() => ({ ok: true }))
      .catch((error) => ({ ok: false, error }));
    await wait(FADE_DURATION_MS);
    setAlerts((current) => removeOperationalAlert(current, queueId, alert.revision || 1));
    const result = await request;
    try {
      if (!result.ok) throw result.error;
    } catch (error) {
      setAlerts((current) => mergeOperationalAlerts(current, alert));
      const message = error.response?.data?.error || 'รับทราบ Alert ไม่สำเร็จ กรุณาลองอีกครั้ง';
      setErrorText(message);
      toast.error(message);
    } finally {
      dismissingRef.current.delete(queueId);
      setDismissingIds(new Set(dismissingRef.current));
    }
  }, []);

  useModalSurface({
    open: Boolean(frontAlert),
    onClose: () => dismiss(frontAlert),
    panelRef,
    accessible: true,
  });

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    if (!socket) return undefined;
    const handleUpsert = (payload) => {
      if (!matchesGunOperationalAlert(payload, mapping)) return;
      setAlerts((current) => mergeOperationalAlerts(current, payload));
      setErrorText('');
      if (payload?.active !== false) void playAlertSoundOnce(payload);
    };
    const handleAcknowledged = (payload) => {
      const alertId = String(payload?.alertId || '');
      if (alertId && !dismissingRef.current.has(alertId)) {
        setAlerts((current) => removeOperationalAlert(current, alertId, payload?.revision || Infinity));
      }
    };
    socket.on('operational-alert:upsert', handleUpsert);
    socket.on('operational-alert:acknowledged', handleAcknowledged);
    socket.on('operational-alerts:refresh', refresh);
    socket.on('connect', refresh);
    return () => {
      socket.off('operational-alert:upsert', handleUpsert);
      socket.off('operational-alert:acknowledged', handleAcknowledged);
      socket.off('operational-alerts:refresh', refresh);
      socket.off('connect', refresh);
    };
  }, [mapping, refresh, socket]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [refresh]);

  if (!frontAlert || typeof document === 'undefined') return null;

  return createPortal(
    <CommandAlertDeck
      alerts={alerts}
      dismissingIds={dismissingIds}
      onDismiss={dismiss}
      frontCardRef={panelRef}
      errorText={errorText}
    />,
    document.body,
  );
}
