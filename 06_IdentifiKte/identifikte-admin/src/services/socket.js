import { io } from 'socket.io-client';
import { getAccessToken } from './authTokenStore';
import { API_BASE_URL } from './apiBaseUrl';

const normalizeBaseUrl = (value) => {
  return value.replace(/\/api\/?$/, '').replace(/\/$/, '');
};

const eventSockets = new Map();

export function createEventSocket(eventId) {
  const key = String(eventId || '');
  const existing = eventSockets.get(key);
  if (existing) {
    existing.references += 1;
    return existing.socket;
  }

  const token = getAccessToken();
  const socket = io(normalizeBaseUrl(API_BASE_URL), {
    autoConnect: true,
    auth: {
      token,
      eventId,
    },
  });
  const originalDisconnect = socket.disconnect.bind(socket);
  const entry = { socket, references: 1 };
  eventSockets.set(key, entry);
  socket.disconnect = (...args) => {
    entry.references -= 1;
    if (entry.references <= 0) {
      eventSockets.delete(key);
      originalDisconnect(...args);
    }
    return socket;
  };
  return socket;
}
