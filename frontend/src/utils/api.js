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

let silentRefreshHandler = null;
let silentRefreshTimer = null;

export function setSilentRefreshHandler(handler) {
  silentRefreshHandler = handler;
}

function queueSilentRefresh() {
  if (typeof silentRefreshHandler !== 'function') return;
  if (silentRefreshTimer) window.clearTimeout(silentRefreshTimer);
  silentRefreshTimer = window.setTimeout(() => {
    silentRefreshTimer = null;
    Promise.resolve(silentRefreshHandler()).catch(() => {});
  }, 120);
}

api.interceptors.response.use(
  (response) => {
    const method = String(response.config?.method || '').toLowerCase();
    if (!response.config?.skipSilentRefresh && ['post', 'put', 'patch', 'delete'].includes(method)) {
      queueSilentRefresh();
    }
    return response;
  },
  (error) => Promise.reject(error),
);

export default api;
