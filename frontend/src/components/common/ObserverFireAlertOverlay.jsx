import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CircleAlert } from 'lucide-react';
import api from '../../utils/api';
import {
  mergeObserverFireAlerts,
  matchesObserverFireAlertContext,
  observerFireAlertIdentity,
  removeObserverFireAlert,
  sortObserverFireAlerts,
} from '../../utils/observerFireAlertQueue';
import { useModalSurface } from './Modal';
import { alertRecipientText, alertSenderText } from '../../utils/alertSender';
import { alertDisplayTitle } from '../../utils/alertPresentation';
import { playAlertSoundOnce } from '../../utils/alertSound';

const FADE_DURATION_MS = 150;
const wait = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms));

export default function ObserverFireAlertOverlay({ socket, activeContext = {}, onPendingAlertsChange = null }) {
  const [alerts, setAlerts] = useState([]);
  const [acknowledging, setAcknowledging] = useState(false);
  const [errorText, setErrorText] = useState('');
  const panelRef = useRef(null);
  const requestGenerationRef = useRef(0);
  const eventVersionRef = useRef(0);
  const acknowledgedIdsRef = useRef(new Set());
  const activeAlerts = useMemo(() => alerts.filter((alert) => (
    matchesObserverFireAlertContext(alert, activeContext)
  )), [activeContext, alerts]);
  const currentAlert = activeAlerts[0] || null;

  useEffect(() => {
    onPendingAlertsChange?.(alerts);
  }, [alerts, onPendingAlertsChange]);

  const refreshAlerts = useCallback(async () => {
    const generation = ++requestGenerationRef.current;
    const eventVersion = eventVersionRef.current;
    try {
      const { data } = await api.get('/observer-fire-alerts/pending');
      if (requestGenerationRef.current !== generation) return;
      const pending = (Array.isArray(data?.alerts) ? data.alerts : [])
        .filter((item) => !acknowledgedIdsRef.current.has(observerFireAlertIdentity(item)));
      setAlerts((current) => (
        eventVersionRef.current === eventVersion
          ? sortObserverFireAlerts(pending)
          : mergeObserverFireAlerts(current, pending)
            .filter((item) => !acknowledgedIdsRef.current.has(observerFireAlertIdentity(item)))
      ));
      setErrorText('');
    } catch (error) {
      if (requestGenerationRef.current !== generation) return;
      setErrorText(error.response?.data?.error || 'โหลด FIRE alert ไม่สำเร็จ');
    }
  }, []);

  const acknowledgeCurrent = useCallback(async () => {
    const alertId = observerFireAlertIdentity(currentAlert);
    if (!alertId || acknowledging) return;
    setAcknowledging(true);
    setErrorText('');
    const resultPromise = api.post(
      '/observer-fire-alerts/acknowledge',
      { alertId },
      { skipSilentRefresh: true },
    )
      .then(() => ({ ok: true }))
      .catch((error) => ({ ok: false, error }));
    await wait(FADE_DURATION_MS);
    setAlerts((current) => removeObserverFireAlert(current, alertId));
    setAcknowledging(false);
    const result = await resultPromise;
    if (result.ok) {
      acknowledgedIdsRef.current.add(alertId);
    } else {
      const { error } = result;
      setAlerts((current) => mergeObserverFireAlerts(current, currentAlert));
      setErrorText(error.response?.data?.error || 'รับทราบ FIRE alert ไม่สำเร็จ กรุณาลองอีกครั้ง');
    }
  }, [acknowledging, currentAlert]);

  useModalSurface({
    open: Boolean(currentAlert),
    onClose: acknowledgeCurrent,
    panelRef,
    accessible: true,
  });

  useEffect(() => {
    refreshAlerts();
    return () => {
      requestGenerationRef.current += 1;
    };
  }, [refreshAlerts]);

  useEffect(() => {
    if (!socket) return undefined;
    const handleNewAlert = (payload) => {
      eventVersionRef.current += 1;
      setAlerts((current) => mergeObserverFireAlerts(current, payload));
      void playAlertSoundOnce(payload);
    };
    const handleAcknowledged = (payload) => {
      const alertId = String(payload?.alertId || '');
      if (alertId) {
        eventVersionRef.current += 1;
        acknowledgedIdsRef.current.add(alertId);
        setAlerts((current) => removeObserverFireAlert(current, alertId));
      }
    };
    const handleFireConfirmed = () => refreshAlerts();
    const handleConnect = () => refreshAlerts();
    socket.on('observer:fire-alert', handleNewAlert);
    socket.on('observer:fire-alert-acknowledged', handleAcknowledged);
    socket.on('mission:fire-confirmed', handleFireConfirmed);
    socket.on('connect', handleConnect);
    return () => {
      socket.off('observer:fire-alert', handleNewAlert);
      socket.off('observer:fire-alert-acknowledged', handleAcknowledged);
      socket.off('mission:fire-confirmed', handleFireConfirmed);
      socket.off('connect', handleConnect);
    };
  }, [refreshAlerts, socket]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') refreshAlerts();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [refreshAlerts]);

  if (!currentAlert || typeof document === 'undefined') return null;

  const currentTitle = alertDisplayTitle(currentAlert);
  const currentRecipient = alertRecipientText(currentAlert);
  const currentSender = alertSenderText(currentAlert);
  const statusText = acknowledging
    ? 'กำลังรับทราบ…'
    : errorText || (activeAlerts.length > 1 ? `รายการที่ 1 จาก ${activeAlerts.length}` : '');

  return createPortal(
    <div
      className={`cff-request-alert-overlay observer-fire-alert-overlay ${acknowledging ? 'is-acknowledging' : ''}`}
      onPointerDown={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      <div
        ref={panelRef}
        className="cff-request-alert-panel observer-fire-alert-panel"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="observer-fire-alert-title"
        aria-describedby="observer-fire-alert-description"
        tabIndex={-1}
        onPointerDown={(event) => {
          event.preventDefault();
          event.stopPropagation();
          acknowledgeCurrent();
        }}
        onKeyDown={(event) => {
          if (!['Enter', ' '].includes(event.key)) return;
          event.preventDefault();
          event.stopPropagation();
          acknowledgeCurrent();
        }}
      >
        <div className="cff-request-alert-signal" aria-hidden="true">
          <span className="cff-request-alert-signal-icon">
            <CircleAlert size={28} strokeWidth={2.2} />
          </span>
          <span className="cff-request-alert-kicker">FIRE CONFIRMED</span>
        </div>
        <h2 id="observer-fire-alert-title">{currentTitle}</h2>
        <div id="observer-fire-alert-description" className="cff-request-alert-identity">
          <strong className="font-numeric">{currentAlert.targetNumber || 'NO TARGET'}</strong>
          <span className="cff-request-alert-party is-recipient">{currentRecipient}</span>
          <span className="cff-request-alert-party is-sender">{currentSender}</span>
        </div>
        {statusText ? (
          <div className={`cff-request-alert-hint ${errorText ? 'is-error' : ''}`} aria-live="polite">
            {statusText}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
