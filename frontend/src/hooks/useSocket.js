import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';

export function useSocket(token) {
  const [socket, setSocket] = useState(null);
  const [connectionState, setConnectionState] = useState('offline');

  useEffect(() => {
    if (!token) {
      setSocket(null);
      setConnectionState('offline');
      return undefined;
    }

    const nextSocket = io(import.meta.env.VITE_SOCKET_URL || '/', {
      auth: { token },
      transports: ['websocket'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 500,
      reconnectionDelayMax: 5000,
    });

    setSocket(nextSocket);
    setConnectionState(nextSocket.connected ? 'online' : 'connecting');

    const handleConnect = () => setConnectionState('online');
    const handleDisconnect = () => setConnectionState('offline');
    const handleConnecting = () => setConnectionState('connecting');
    const handleConnectError = () => setConnectionState('offline');

    nextSocket.on('connect', handleConnect);
    nextSocket.io.on('reconnect_attempt', handleConnecting);
    nextSocket.io.on('reconnect', handleConnect);
    nextSocket.on('disconnect', handleDisconnect);
    nextSocket.on('connect_error', handleConnectError);

    return () => {
      nextSocket.off('connect', handleConnect);
      nextSocket.io.off('reconnect_attempt', handleConnecting);
      nextSocket.io.off('reconnect', handleConnect);
      nextSocket.off('disconnect', handleDisconnect);
      nextSocket.off('connect_error', handleConnectError);
      nextSocket.disconnect();
      setSocket(null);
      setConnectionState('offline');
    };
  }, [token]);

  return { socket, connectionState };
}
