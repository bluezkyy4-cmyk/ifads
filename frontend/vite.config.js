import { createLogger, defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const BACKEND_TARGET = process.env.VITE_API_PROXY_TARGET || process.env.BACKEND_TARGET || 'http://localhost:3001';
const RESET_ERRORS = new Set(['ECONNRESET', 'EPIPE', 'ECONNABORTED']);

function resetErrorCode(error) {
  if (RESET_ERRORS.has(error?.code)) return error.code;
  if (RESET_ERRORS.has(error?.cause?.code)) return error.cause.code;
  const text = String(error?.stack || error?.message || error || '');
  return [...RESET_ERRORS].find((code) => text.includes(code)) || '';
}

const viteLogger = createLogger();
const viteLoggerError = viteLogger.error;
viteLogger.error = (message, options = {}) => {
  const text = String(message || '');
  const code = resetErrorCode(options.error) || resetErrorCode(text);
  if (code && (text.includes('ws proxy socket error') || text.includes('ws proxy error'))) {
    console.warn(`[vite] ignored benign ws proxy ${code}`);
    return;
  }
  viteLoggerError(message, options);
};

if (!globalThis.__FDC_VITE_SOCKET_RESET_GUARD__) {
  globalThis.__FDC_VITE_SOCKET_RESET_GUARD__ = true;
  process.on('uncaughtException', (error) => {
    const code = resetErrorCode(error);
    if (code) {
      console.warn(`[vite] ignored socket reset ${code}`);
      return;
    }
    throw error;
  });
}

function handleProxyError(error, _req, res) {
  if (RESET_ERRORS.has(error?.code)) {
    console.warn(`[vite proxy] ignored ${error.code}`);
  } else {
    console.error('[vite proxy] backend proxy error', error);
  }

  if (res && typeof res.writeHead === 'function' && !res.headersSent) {
    res.writeHead(502, { 'Content-Type': 'application/json' });
  }
  if (res && typeof res.end === 'function') {
    res.end(JSON.stringify({ error: 'Backend proxy unavailable' }));
  }
}

const backendProxy = {
  target: BACKEND_TARGET,
  changeOrigin: true,
  xfwd: true,
  configure(proxy) {
    proxy.on('error', handleProxyError);
  },
};

export default defineConfig({
  plugins: [react()],
  customLogger: viteLogger,
  server: {
    port: 4702,
    strictPort: true,
    allowedHosts: ['.ngrok-free.app', 'artillery7.ddns.net'],
    proxy: {
      '/api': backendProxy,
      '/socket.io': {
        ...backendProxy,
        ws: true,
      },
    },
  },
});
