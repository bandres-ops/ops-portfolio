import { io } from 'socket.io-client';

const normalizeBaseUrl = (value) => {
  const raw = value || 'http://localhost:3000';
  return raw.replace(/\/api\/?$/, '').replace(/\/$/, '');
};

export function createEventSocket(eventId) {
  const token = localStorage.getItem('accessToken');

  return io(normalizeBaseUrl(import.meta.env.VITE_API_URL), {
    autoConnect: true,
    auth: {
      token,
      eventId,
    },
  });
}
