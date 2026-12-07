import { io } from 'socket.io-client';

/**
 * Creates a configured Socket.IO client authenticated via JWT or patient trackingToken.
 * @param {{ token?: string | null, trackingToken?: string | null }} auth
 * @returns {import('socket.io-client').Socket}
 */
export function createSocketConnection({ token, trackingToken } = {}) {
  const url = import.meta.env.VITE_SOCKET_URL || undefined;
  const auth = token ? { token } : { trackingToken };

  return io(url, {
    auth,
    autoConnect: true,
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 10000,
  });
}
