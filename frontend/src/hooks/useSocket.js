import { useEffect, useRef, useState } from 'react';
import { createSocketConnection } from '../services/socket';

/**
 * Manages a Socket.IO connection lifecycle, event subscriptions, and reconnect state re-fetch.
 * @param {{
 *   enabled?: boolean,
 *   token?: string | null,
 *   trackingToken?: string | null,
 *   events?: Record<string, (payload: any) => void>,
 *   onReconnect?: () => void
 * }} options
 */
export function useSocket({
  enabled = true,
  token = null,
  trackingToken = null,
  events = {},
  onReconnect,
} = {}) {
  const [connectionState, setConnectionState] = useState(
    enabled && (token || trackingToken) ? 'connecting' : 'disconnected'
  );

  const eventsRef = useRef(events);
  const onReconnectRef = useRef(onReconnect);
  const hasConnectedOnceRef = useRef(false);

  eventsRef.current = events;
  onReconnectRef.current = onReconnect;

  useEffect(() => {
    if (!enabled || (!token && !trackingToken)) {
      setConnectionState('disconnected');
      return undefined;
    }

    hasConnectedOnceRef.current = false;
    setConnectionState('connecting');

    const socket = createSocketConnection({ token, trackingToken });

    const handleConnect = () => {
      setConnectionState('connected');
      if (hasConnectedOnceRef.current && typeof onReconnectRef.current === 'function') {
        onReconnectRef.current();
      }
      hasConnectedOnceRef.current = true;
    };

    const handleDisconnect = () => {
      setConnectionState('reconnecting');
    };

    const handleConnectError = () => {
      setConnectionState('reconnecting');
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('connect_error', handleConnectError);

    const registeredHandlers = Object.keys(eventsRef.current).map((eventName) => {
      const listener = (payload) => {
        const fn = eventsRef.current?.[eventName];
        if (typeof fn === 'function') {
          fn(payload);
        }
      };
      socket.on(eventName, listener);
      return [eventName, listener];
    });

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('connect_error', handleConnectError);
      registeredHandlers.forEach(([eventName, listener]) => {
        socket.off(eventName, listener);
      });
      socket.disconnect();
    };
  }, [enabled, token, trackingToken]);

  return { connectionState };
}

export default useSocket;
