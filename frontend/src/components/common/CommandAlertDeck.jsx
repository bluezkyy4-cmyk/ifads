import React from 'react';
import {
  CheckCircle2,
  CirclePause,
  Flame,
  RadioTower,
  Send,
  Target,
} from 'lucide-react';
import { cffAlertIdentity } from '../../utils/cffAlertQueue';
import { operationalAlertIdentity } from '../../utils/operationalAlerts';
import {
  commandAlertKicker,
  commandAlertTone,
  sortCommandAlerts,
} from '../../utils/commandAlertDeck';
import { alertRecipientText, alertSenderText } from '../../utils/alertSender';
import { alertDisplayTitle } from '../../utils/alertPresentation';
import ExecutionTargetLabel from './ExecutionTargetLabel';

const MAX_LAYERS = 3;

function sourceIdentity(alert) {
  return String(alert?.source || '').toUpperCase() === 'OPERATIONAL'
    ? operationalAlertIdentity(alert)
    : cffAlertIdentity(alert);
}

function AlertIcon({ tone }) {
  if (tone === 'fire') return <Flame aria-hidden="true" />;
  if (tone === 'ready') return <CheckCircle2 aria-hidden="true" />;
  if (tone === 'hold') return <CirclePause aria-hidden="true" />;
  if (tone === 'dispatch') return <Send aria-hidden="true" />;
  return <RadioTower aria-hidden="true" />;
}

function deliveryPresentation(alert) {
  const watching = String(alert?.deliveryMode || '').toUpperCase() === 'WATCH';
  return watching
    ? { key: 'watch', label: 'เฝ้าฟัง', Icon: RadioTower }
    : { key: 'action', label: 'ปฏิบัติ', Icon: Target };
}

export default function CommandAlertDeck({
  alerts = [],
  contained = false,
  dismissingIds = new Set(),
  onDismiss,
  frontCardRef = null,
  errorText = '',
}) {
  const sorted = sortCommandAlerts(alerts);
  const visible = sorted.slice(0, MAX_LAYERS);
  const frontAlert = visible[0] || null;
  if (!frontAlert) return null;
  const frontTone = commandAlertTone(frontAlert);
  const hiddenCount = Math.max(0, sorted.length - visible.length);

  return (
    <div
      className={`command-alert-backdrop tone-${frontTone} ${contained ? 'is-contained' : 'is-global'}`}
      onPointerDown={(event) => {
        event.stopPropagation();
      }}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onDismiss?.(frontAlert);
      }}
    >
      <div className="command-alert-deck" aria-live="assertive" aria-atomic="false">
        {hiddenCount > 0 ? (
          <div className="command-alert-overflow font-numeric">+{hiddenCount} ALERTS</div>
        ) : null}
        {[...visible].reverse().map((alert, reverseIndex) => {
          const depth = visible.length - reverseIndex - 1;
          const front = depth === 0;
          const tone = commandAlertTone(alert);
          const id = sourceIdentity(alert);
          const title = alertDisplayTitle(alert);
          const target = alert.targetLabel || `CFF #${alert.cffNumber || '—'}`;
          const recipient = alertRecipientText(alert);
          const sender = alertSenderText(alert);
          const dismissing = dismissingIds.has(id);
          const delivery = deliveryPresentation(alert);
          const DeliveryIcon = delivery.Icon;
          return (
            <div
              key={`${id}:${alert.revision || 1}`}
              ref={front ? frontCardRef : null}
              className={`command-alert-card tone-${tone} delivery-${delivery.key} depth-${depth} ${front ? 'is-front' : 'is-behind'} ${dismissing ? 'is-dismissing' : ''}`}
              style={{ '--command-alert-depth': depth }}
              role={front ? (contained ? 'alert' : 'alertdialog') : undefined}
              aria-modal={front && !contained ? 'true' : undefined}
              aria-hidden={!front ? 'true' : undefined}
              aria-label={front ? `${delivery.label} ${title} ${target} ${recipient} ${sender}` : undefined}
              tabIndex={front ? 0 : -1}
              onKeyDown={front ? (event) => {
                if (!['Enter', ' '].includes(event.key)) return;
                event.preventDefault();
                event.stopPropagation();
                onDismiss?.(alert);
              } : undefined}
            >
              {!front ? (
                <span className="command-alert-layer-tab font-numeric" aria-hidden="true">
                  +{depth}
                </span>
              ) : null}
              <span className="command-alert-signal" aria-hidden="true"><AlertIcon tone={tone} /></span>
              <span className="command-alert-content">
                <span className="command-alert-heading">
                  <span className="command-alert-heading-copy">
                    <span>{commandAlertKicker(alert, tone)}</span>
                    <span className={`command-alert-delivery-badge is-${delivery.key}`}>
                      <DeliveryIcon aria-hidden="true" />
                      <span>{delivery.label}</span>
                    </span>
                  </span>
                  <b className="font-numeric">{front ? `1 / ${sorted.length}` : `+${depth}`}</b>
                </span>
                <strong className="command-alert-title">{title}</strong>
                <span className="command-alert-identity">
                  <b className="font-numeric"><ExecutionTargetLabel value={target} /></b>
                </span>
                <span className="command-alert-recipient">{recipient}</span>
                <span className="command-alert-sender">{sender}</span>
                {front && errorText ? <span className="command-alert-error" role="alert">{errorText}</span> : null}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

