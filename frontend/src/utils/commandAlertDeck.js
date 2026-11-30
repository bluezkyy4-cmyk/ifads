import { cffAlertIdentity } from './cffAlertQueue.js';
import { operationalAlertIdentity } from './operationalAlerts.js';

export function commandAlertIdentity(alert = {}) {
  const source = String(alert?.source || '').toUpperCase();
  if (source === 'OPERATIONAL') {
    const id = operationalAlertIdentity(alert);
    return id ? `operational:${id}` : '';
  }
  const id = cffAlertIdentity(alert);
  return id ? `observer:${id}` : '';
}

export function commandAlertOccurredAt(alert = {}) {
  return alert?.occurredAt || alert?.createdAt || alert?.updatedAt || null;
}

export function commandAlertTone(alert = {}) {
  const type = String(alert?.eventType || '').toUpperCase();
  const state = String(alert?.state || '').toUpperCase();
  if (['GUN_UNIT_STATE', 'GUN_GROUP_STATE'].includes(type)) {
    if (state === 'HOLD') return 'hold';
    if (state === 'READY') return 'ready';
  }
  if (['GUN_FIRE_PROGRESS', 'END_OF_MISSION', 'END_OF_MISSION_RECEIVED'].includes(type)) return 'fire';
  if (type === 'GUN_READY_PROGRESS') return 'ready';
  if ([
    'FIRE_ORDER_ISSUED',
    'FIRE_ORDER_RECEIVED',
    'EVIDENCE_DISPATCHED',
    'END_OF_MISSION_CANCELLED',
    'ACTIVE_FIRING_POINT_CHANGED',
  ].includes(type)) return 'dispatch';
  return 'incoming';
}

export function commandAlertKicker(alert = {}, tone = commandAlertTone(alert)) {
  const type = String(alert?.eventType || '').toUpperCase();
  if (['END_OF_MISSION', 'END_OF_MISSION_RECEIVED'].includes(type)) return 'END OF MISSION';
  if (type === 'END_OF_MISSION_CANCELLED') return 'END OF MISSION CANCELLED';
  if (type === 'ACTIVE_FIRING_POINT_CHANGED') return 'FIRING POINT UPDATE';
  if (alert?.kicker) return alert.kicker;
  if (tone === 'fire') return 'FIRE CONFIRMED';
  if (['ready', 'hold'].includes(tone)) return 'GUNLINE STATUS';
  if (tone === 'dispatch') return 'FIRE COMMAND';
  return String(alert?.source || '').toUpperCase() === 'CFF' ? 'NEW CALL FOR FIRE' : 'OBSERVER UPDATE';
}

export function sortCommandAlerts(alerts = []) {
  return [...alerts].sort((left, right) => {
    const leftTime = new Date(commandAlertOccurredAt(left) || 0).getTime();
    const rightTime = new Date(commandAlertOccurredAt(right) || 0).getTime();
    const delta = leftTime - rightTime;
    return delta || commandAlertIdentity(left).localeCompare(commandAlertIdentity(right));
  });
}

export function combineCommandAlerts(...groups) {
  const byId = new Map();
  groups.flat().forEach((alert) => {
    const id = commandAlertIdentity(alert);
    if (!id) return;
    const current = byId.get(id);
    if (!current || Number(alert?.revision || 1) >= Number(current?.revision || 1)) {
      byId.set(id, alert);
    }
  });
  return sortCommandAlerts([...byId.values()]);
}

function sameId(left, right) {
  return Boolean(left && right && String(left) === String(right));
}

export function matchesHubObserverAlert(alert = {}, routeData = {}) {
  return sameId(alert.scenarioId, routeData.scenarioId);
}

export function matchesHubOperationalAlert(alert = {}, routeData = {}) {
  if (!sameId(alert.scenarioId, routeData.scenarioId)) return false;
  if (alert.deliveryMode) return true;
  if (!sameId(alert.firingUnitId, routeData.firingUnitId)) return false;
  if (alert.firingPointId && routeData.firingPointId) {
    return sameId(alert.firingPointId, routeData.firingPointId);
  }
  return true;
}

