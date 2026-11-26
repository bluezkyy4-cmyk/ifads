export const GUNLINE_SYNC_EVENT_NAMES = Object.freeze([
  'gunline:commands:updated',
  'gunline:assignment:updated',
  'fireorder:issued',
  'round:added',
  'round:updated',
  'round:deleted',
  'mission:status',
  'firing-sheet:updated',
  'chart:update',
  'entity:changed',
  'sync:required',
]);

export const GUNLINE_RECONCILE_INTERVAL_MS = 5000;

export function shouldForceGunlineSync(batchMeta = []) {
  return (Array.isArray(batchMeta) ? batchMeta : [batchMeta])
    .some((meta) => meta?.source === 'manual-sync');
}
