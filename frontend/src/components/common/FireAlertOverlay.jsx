import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { RadioTower, Target } from 'lucide-react';
import { alertRecipientText, alertSenderText } from '../../utils/alertSender';
import { alertDisplayTitle } from '../../utils/alertPresentation';
import ExecutionTargetLabel from './ExecutionTargetLabel';
import { playAlertSoundOnce } from '../../utils/alertSound';

const FIRE_ALERT_DURATION_MS = 5000;
const FIRE_ALERT_DISMISS_MS = 150;
const MAX_SEEN_EVENTS = 100;

export default function FireAlertOverlay({ socket, shouldDisplay, variant = 'default', contained = false }) {
  const [alert, setAlert] = useState(null);
  const [dismissing, setDismissing] = useState(false);
  const predicateRef = useRef(shouldDisplay);
  const seenRef = useRef(new Set());
  const timerRef = useRef(null);
  const dismissTimerRef = useRef(null);
  predicateRef.current = shouldDisplay;

  useEffect(() => {
    if (!socket) return undefined;
    const handleFireAlert = (payload = {}) => {
      const eventId = String(payload.eventId || '');
      if (!eventId || seenRef.current.has(eventId)) return;
      seenRef.current.add(eventId);
      if (seenRef.current.size > MAX_SEEN_EVENTS) {
        seenRef.current.delete(seenRef.current.values().next().value);
      }
      if (typeof predicateRef.current === 'function' && !predicateRef.current(payload)) return;
      void playAlertSoundOnce(payload);
      if (timerRef.current) window.clearTimeout(timerRef.current);
      if (dismissTimerRef.current) window.clearTimeout(dismissTimerRef.current);
      setDismissing(false);
      setAlert(payload);
      timerRef.current = window.setTimeout(() => {
        setAlert((current) => (String(current?.eventId || '') === eventId ? null : current));
        timerRef.current = null;
      }, FIRE_ALERT_DURATION_MS);
    };
    socket.on('mission:fire-alert', handleFireAlert);
    return () => socket.off('mission:fire-alert', handleFireAlert);
  }, [socket]);

  useEffect(() => () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    if (dismissTimerRef.current) window.clearTimeout(dismissTimerRef.current);
  }, []);

  if (!alert || typeof document === 'undefined') return null;
  const presentedAlert = variant === 'observer'
    ? { ...alert, source: 'OBSERVER_FIRE' }
    : { ...alert, eventType: 'FIRE_CONFIRMED', title: 'FIRE' };
  const title = alertDisplayTitle(presentedAlert);
  const recipient = alertRecipientText(alert);
  const sender = alertSenderText(alert);
  const watching = String(alert.deliveryMode || '').toUpperCase() === 'WATCH';
  const DeliveryIcon = watching ? RadioTower : Target;
  const deliveryLabel = watching ? 'เฝ้าฟัง' : 'ปฏิบัติ';
  const deliveryClass = alert.deliveryMode ? `delivery-${watching ? 'watch' : 'action'}` : '';
  const dismissAlert = () => {
    if (dismissing) return;
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setDismissing(true);
    dismissTimerRef.current = window.setTimeout(() => {
      setAlert(null);
      setDismissing(false);
      dismissTimerRef.current = null;
    }, FIRE_ALERT_DISMISS_MS);
  };
  const surface = (
    <div
      key={alert.eventId}
      className={`fdc-fire-alert-overlay ${contained ? 'is-contained' : ''} ${dismissing ? 'is-dismissing' : ''}`}
      role="alert"
      aria-live="assertive"
      aria-atomic="true"
    >
      {variant === 'observer' ? (
        <button type="button" className={`fdc-fire-alert-copy is-observer ${deliveryClass}`} onClick={dismissAlert}>
          <span className="fdc-fire-alert-heading"><strong>{title}</strong>{alert.deliveryMode ? <span className="fdc-fire-alert-delivery"><DeliveryIcon aria-hidden="true" />{deliveryLabel}</span> : null}</span>
          <ExecutionTargetLabel value={alert.targetNumber || 'NO TARGET'} className="fdc-fire-alert-target font-numeric" />
          <span className="fdc-fire-alert-party is-recipient">{recipient}</span>
          <span className="fdc-fire-alert-party is-sender">{sender}</span>
        </button>
      ) : (
        <button type="button" className={`fdc-fire-alert-copy ${deliveryClass}`} onClick={dismissAlert}>
          <span className="fdc-fire-alert-heading"><strong>{title}</strong>{alert.deliveryMode ? <span className="fdc-fire-alert-delivery"><DeliveryIcon aria-hidden="true" />{deliveryLabel}</span> : null}</span>
          <ExecutionTargetLabel value={alert.targetNumber || 'NO TARGET'} className="fdc-fire-alert-target font-numeric" />
          <span className="fdc-fire-alert-party is-recipient">{recipient}</span>
          <span className="fdc-fire-alert-party is-sender">{sender}</span>
        </button>
      )}
    </div>
  );
  return contained ? surface : createPortal(surface, document.body);
}
