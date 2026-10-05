import axios from 'axios';
import { clearAccessToken, getAccessToken, setAccessToken } from './authTokenStore';

const baseURL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

const api = axios.create({
  baseURL,
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

const normalizeAuthPayload = (payload = {}) => {
  const data = payload?.data || {};
  return {
    accessToken: data.accessToken || data.tokens?.accessToken || null,
    user: data.user || null,
  };
};

export const clearLegacyAuthStorage = () => {
  try {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
  } catch {
    // Legacy token cleanup is best-effort; tokens are never read from storage.
  }
};

let refreshPromise = null;

const performRefresh = async () => {
  const { data } = await axios.post(
    `${baseURL}/api/attendee/auth/refresh`,
    {},
    { withCredentials: true }
  );

  const session = normalizeAuthPayload(data);
  if (session.accessToken) {
    setAccessToken(session.accessToken);
    clearLegacyAuthStorage();
  } else {
    clearAccessToken();
    clearLegacyAuthStorage();
  }
  return session;
};

export const refreshAuthSession = async (options = {}) => {
  if (!refreshPromise) {
    refreshPromise = performRefresh(options).finally(() => {
      refreshPromise = null;
    });
  }

  return refreshPromise;
};

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config || {};
    const requestUrl = original.url || '';
    const isAuthRoute =
      requestUrl.includes('/api/attendee/auth/login') ||
      requestUrl.includes('/api/attendee/auth/refresh') ||
      requestUrl.includes('/api/attendee/auth/logout');

    if (error.response?.status === 401 && !original._retry && !isAuthRoute) {
      original._retry = true;
      try {
        const session = await refreshAuthSession();
        if (session.accessToken) {
          original.headers = { ...(original.headers || {}), Authorization: `Bearer ${session.accessToken}` };
          return api(original);
        }
        clearAccessToken();
      } catch {
        clearAccessToken();
        clearLegacyAuthStorage();
        window.location.href = '/splash';
      }
    }

    return Promise.reject(error);
  }
);

export default api;
