import { io } from 'socket.io-client';
import { getAccessToken } from './authTokenStore';
import { API_BASE_URL } from './apiBaseUrl';

const normalizeBaseUrl = (value) => {
  return value.replace(/\/api\/?$/, '').replace(/\/$/, '');
};

export function createEventSocket(eventId) {
  const token = getAccessToken();

  return io(normalizeBaseUrl(API_BASE_URL), {
    autoConnect: true,
    auth: {
      token,
      eventId,
    },
  });
}
