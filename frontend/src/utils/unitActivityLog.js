export const UNIT_ACTIVITY_PAGE_SIZE = 50;

export function formatUnitActivityTimestamp(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Bangkok',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).format(date).replace(',', '');
}

export function unitActivityEventMatchesScope(event, scope) {
  if (!event || !scope) return false;
  if (scope === 'all') return true;
  if (scope === 'system') return event.unscoped === true;
  return (event.unitIds || []).some((id) => String(id) === String(scope));
}

export function buildUnitActivityParams({ scope, search = '', cursor = null, limit = UNIT_ACTIVITY_PAGE_SIZE }) {
  const params = { limit };
  if (scope === 'all' || scope === 'system') params.scope = scope;
  else if (scope) params.unitId = scope;
  if (search.trim()) params.q = search.trim();
  if (cursor) params.cursor = cursor;
  return params;
}

export function buildAlternatingTargetTones(items = []) {
  let previousTarget = null;
  let toneIndex = 0;
  return items.map((item) => {
    const target = String(item?.targetLabel || '').trim();
    if (!target || target === '—') return 'neutral';
    if (previousTarget !== null && target !== previousTarget) toneIndex = toneIndex === 0 ? 1 : 0;
    previousTarget = target;
    return toneIndex === 0 ? 'yellow-accent' : 'cyan';
  });
}
