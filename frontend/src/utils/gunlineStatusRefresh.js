function eventValue(payload, field) {
  if (payload?.[field] != null) return payload[field];
  const commands = Array.isArray(payload?.commands) ? payload.commands : [];
  const values = [...new Set(commands.map((command) => command?.[field]).filter((value) => value != null).map(String))];
  return values.length === 1 ? values[0] : null;
}

export function gunlineStatusEventMatchesContext(payload = {}, context = {}) {
  const fields = ['scenarioId', 'missionId', 'firingUnitId', 'firingPointId'];
  return fields.every((field) => {
    const eventScopedValue = eventValue(payload, field);
    const contextValue = context?.[field];
    if (eventScopedValue == null || eventScopedValue === '' || contextValue == null || contextValue === '') return true;
    return String(eventScopedValue) === String(contextValue);
  });
}

