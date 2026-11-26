import api from './api';
import { createSharedPromiseCache } from './sharedPromiseCache';

const catalogCache = createSharedPromiseCache();
const detailCache = createSharedPromiseCache();

function catalogKey(params = {}) {
  return JSON.stringify(Object.entries(params).filter(([, value]) => value != null && value !== '').sort(([a], [b]) => a.localeCompare(b)));
}

export function loadFiringTableCatalog(params = {}) {
  const key = catalogKey(params);
  return catalogCache.load(key, async () => {
    const response = await api.get('/firing-tables', { params });
    return Array.isArray(response.data) ? response.data : [];
  });
}

export function loadFiringTableDetail(id) {
  const key = String(id || '');
  if (!key) return Promise.resolve(null);
  return detailCache.load(key, async () => {
    const response = await api.get(`/firing-tables/${key}`);
    return response.data || null;
  });
}

export function invalidateFiringTableCache() {
  catalogCache.clear();
  detailCache.clear();
}

export function firingTableCacheState() {
  return { catalogEntries: catalogCache.size, detailEntries: detailCache.size };
}

