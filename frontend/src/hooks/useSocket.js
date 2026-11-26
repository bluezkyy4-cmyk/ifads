import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { dispatchSessionInvalidated } from '../utils/api';

let sharedSocket = null;
let sharedToken = null;
let sharedConnectionState = 'offline';
let consumerCount = 0;
let disconnectTimer = null;
const stateSubscribers = new Set();

function publishState(nextState) {
  sharedConnectionState = nextState;
  stateSubscribers.forEach((subscriber) => subscriber(nextState));
}

function destroySharedSocket() {
  if (!sharedSocket) return;
  sharedSocket.disconnect();
  sharedSocket = null;
  sharedToken = null;
  publishState('offline');
}

function createSharedSocket(token) {
  if (sharedSocket && sharedToken === token) return sharedSocket;
  destroySharedSocket();
  sharedToken = token;
  sharedSocket = io(import.meta.env.VITE_SOCKET_URL || '/', {
    auth: { token },
    transports: ['websocket'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 500,
    reconnectionDelayMax: 5000,
  });
  publishState(sharedSocket.connected ? 'online' : 'connecting');
  sharedSocket.on('connect', () => publishState('online'));
  sharedSocket.io.on('reconnect_attempt', () => publishState('connecting'));
  sharedSocket.on('disconnect', () => publishState('offline'));
  sharedSocket.on('connect_error', () => publishState('offline'));
  sharedSocket.on('auth:session-replaced', (payload = {}) => {
    dispatchSessionInvalidated({
      code: payload.code || 'SESSION_REPLACED',
      message: payload.message || 'บัญชีนี้เข้าสู่ระบบจากอุปกรณ์อื่นแล้ว',
    });
    destroySharedSocket();
  });
  return sharedSocket;
}

export function useSocket(token) {
  const [socket, setSocket] = useState(() => (token && sharedToken === token ? sharedSocket : null));
  const [connectionState, setConnectionState] = useState(sharedConnectionState);

  useEffect(() => {
    if (!token) {
      destroySharedSocket();
      setSocket(null);
      setConnectionState('offline');
      return undefined;
    }
    if (disconnectTimer) clearTimeout(disconnectTimer);
    consumerCount += 1;
    const nextSocket = createSharedSocket(token);
    setSocket(nextSocket);
    setConnectionState(sharedConnectionState);
    const handleState = (state) => setConnectionState(state);
    stateSubscribers.add(handleState);

    return () => {
      stateSubscribers.delete(handleState);
      consumerCount = Math.max(0, consumerCount - 1);
      disconnectTimer = setTimeout(() => {
        if (consumerCount === 0) destroySharedSocket();
      }, 0);
    };
  }, [token]);

  return { socket, connectionState };
}
