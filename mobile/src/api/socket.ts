import { io, type Socket } from 'socket.io-client';
import { API_BASE } from '../constants/api';

let socket: Socket | null = null;
let socketToken = '';

export interface QueueLiveUpdate {
  queue_id: string;
  position?: number;
  waiting_time?: number;
  status?: string;
  eta_minutes?: number;
  timestamp: number;
}

/**
 * Return a socket authenticated with the current JWT. The server rejects
 * unauthenticated connections and authorizes every queue subscription.
 */
export function getSocket(token = socketToken): Socket {
  if (socket && token !== socketToken) {
    socket.disconnect();
    socket = null;
  }
  if (!socket) {
    socketToken = token;
    socket = io(API_BASE, {
      transports: ['websocket', 'polling'],
      timeout: 10000,
      reconnectionAttempts: 5,
      auth: token ? { token } : {},
    });
  }
  return socket;
}

export function subscribeQueue(
  queueId: string,
  onUpdate: (payload: QueueLiveUpdate) => void,
  token = '',
): () => void {
  const s = getSocket(token);
  s.on('queue:update', onUpdate);
  s.emit('queue:subscribe', queueId);
  return () => {
    s.off('queue:update', onUpdate);
    s.emit('queue:unsubscribe', queueId);
  };
}

/** Drop the authenticated socket on logout. */
export function resetSocket(): void {
  socket?.disconnect();
  socket = null;
  socketToken = '';
}
