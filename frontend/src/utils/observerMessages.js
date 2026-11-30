import { formatCircledNumber } from './military.js';

function text(value) {
  return String(value ?? '').trim();
}

export function observerMessageMatchesExecution(message = {}, execution = null) {
  if (!execution) return true;
  const unitId = text(execution.firingUnitId);
  const pointId = text(execution.firingPointId);
  if (!unitId || !pointId) return true;
  const contexts = Array.isArray(message.memberContexts) ? message.memberContexts : [];
  return contexts.some((context) => (
    text(context?.firingUnitId) === unitId
    && text(context?.firingPointId) === pointId
  ));
}

export function selectObserverMessages(mission = {}) {
  const messages = Array.isArray(mission?.observerMessages) ? mission.observerMessages : [];
  const execution = mission?.observerExecution || null;
  return messages
    .filter((message) => observerMessageMatchesExecution(message, execution))
    .sort((left, right) => (
      (Date.parse(right?.sentAt || '') || 0) - (Date.parse(left?.sentAt || '') || 0)
    ));
}

export function formatObserverMessageUnits(message = {}) {
  const unitToFireName = text(message?.unitToFireName);
  if (unitToFireName) return unitToFireName;
  return (Array.isArray(message?.firingUnits) ? message.firingUnits : [])
    .map((unit) => text(unit?.label))
    .filter(Boolean)
    .join(' + ') || '—';
}

export function formatObserverMessageSummary(message = {}) {
  return [
    formatObserverMessageUnits(message),
    formatCircledNumber(message?.rounds),
    text(message?.targetNumber),
  ].filter((value) => value && value !== '—').join(' ') || '—';
}
