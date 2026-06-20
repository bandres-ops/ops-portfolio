import { io } from 'socket.io-client';
import { getAccessToken } from './authTokenStore';

const normalizeBaseUrl = (value) => {
  const raw = value || 'http://localhost:3000';
  return raw.replace(/\/api\/?$/, '').replace(/\/$/, '');
};

export function createEventSocket(eventId) {
  const token = getAccessToken();

  return io(normalizeBaseUrl(import.meta.env.VITE_API_URL), {
    autoConnect: true,
    auth: {
      token,
      eventId,
    },
  });
}
