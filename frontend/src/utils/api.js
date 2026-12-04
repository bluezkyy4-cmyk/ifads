import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 10000,
  headers: {
    'ngrok-skip-browser-warning': 'true',
  },
});

const token = localStorage.getItem('fdc_token');
if (token) api.defaults.headers.common['Authorization'] = `Bearer ${token}`;

const mutationRefreshSubscribers = new Set();

export function dispatchSessionInvalidated(detail = {}) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('fdc:session-invalidated', { detail }));
}

export function subscribeMutationRefresh(handler) {
  if (typeof handler !== 'function') return () => {};
  mutationRefreshSubscribers.add(handler);
  return () => mutationRefreshSubscribers.delete(handler);
}

function mutationEntityType(url) {
  const path = String(url || '').split('?')[0];
  const known = [
    ['firing-plan-engagements', 'firing-plan'],
    ['firing-plans', 'firing-plan'],
    ['gunline', 'gunline-command'],
    ['safety-block-executions', 'safety-block-execution'],
    ['special-corrections', 'special-correction'],
    ['firing-point-setups', 'firing-point-setup'],
    ['firing-sheets', 'firing-sheet'],
    ['firing-points', 'firing-point'],
    ['firing-units', 'firing-unit'],
    ['registration-corrections', 'registration-correction'],
    ['met-records', 'met-record'],
    ['positions', 'position'],
    ['rounds', 'round'],
    ['missions', 'mission'],
    ['scenarios', 'scenario'],
  ];
  return known.find(([segment]) => path.split('/').includes(segment))?.[1] || '';
}

function publishMutationRefresh(response) {
  const detail = {
    source: 'api',
    method: String(response.config?.method || '').toUpperCase(),
    url: response.config?.url || '',
    entityType: mutationEntityType(response.config?.url),
  };
  mutationRefreshSubscribers.forEach((handler) => {
    Promise.resolve(handler(detail)).catch(() => {});
  });
}

function isPersistentMutation(config) {
  const method = String(config?.method || '').toLowerCase();
  const path = String(config?.url || '').split('?')[0];
  if (!['post', 'put', 'patch', 'delete'].includes(method)) return false;
  if (path.includes('/preview') || path.endsWith('-preview') || path.startsWith('/compute')) return false;
  return true;
}

api.interceptors.response.use(
  (response) => {
    if (!response.config?.skipSilentRefresh && isPersistentMutation(response.config)) {
      publishMutationRefresh(response);
    }
    return response;
  },
  (error) => {
    const code = error?.response?.data?.code;
    if (code === 'SESSION_REVOKED' || code === 'SESSION_REPLACED') {
      dispatchSessionInvalidated({
        code,
        message: code === 'SESSION_REPLACED'
          ? 'บัญชีนี้เข้าสู่ระบบจากอุปกรณ์อื่นแล้ว'
          : 'เซสชันนี้สิ้นสุดแล้ว กรุณาเข้าสู่ระบบอีกครั้ง',
      });
    }
    return Promise.reject(error);
  },
);

export default api;
