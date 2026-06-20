import axios from 'axios';
import { clearAccessToken, getAccessToken, setAccessToken } from './authTokenStore';

const baseURL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

const api = axios.create({
  baseURL,
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

const normalizeAuthPayload = (payload = {}) => {
  const data = payload?.data || {};
  return {
    accessToken: data.accessToken || data.tokens?.accessToken || null,
    user: data.user || null,
  };
};

const clearLegacyAuthStorage = () => {
  localStorage.removeItem('accessToken');
  localStorage.removeItem('refreshToken');
};

let refreshPromise = null;

const performRefresh = async ({ allowLegacy = true } = {}) => {
  try {
    const { data } = await axios.post(
      `${baseURL}/api/auth/refresh`,
      {},
      { withCredentials: true }
    );

    const session = normalizeAuthPayload(data);
    if (session.accessToken) {
      setAccessToken(session.accessToken);
      clearLegacyAuthStorage();
    }
    return session;
  } catch (cookieError) {
    if (!allowLegacy) {
      throw cookieError;
    }

    const legacyRefreshToken = localStorage.getItem('refreshToken');
    if (!legacyRefreshToken) {
      throw cookieError;
    }

    const { data } = await axios.post(
      `${baseURL}/api/auth/refresh`,
      { refreshToken: legacyRefreshToken },
      { withCredentials: true }
    );

    const session = normalizeAuthPayload(data);
    if (session.accessToken) {
      setAccessToken(session.accessToken);
      clearLegacyAuthStorage();
    }
    return session;
  }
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
  (res) => res,
  async (error) => {
    const original = error.config;
    const requestUrl = original?.url || '';
    const isAuthRoute = requestUrl.includes('/api/auth/login')
      || requestUrl.includes('/api/auth/refresh')
      || requestUrl.includes('/api/auth/logout')
      || requestUrl.includes('/api/auth/password-reset');

    if (error.response?.status === 401 && !original._retry && !isAuthRoute) {
      original._retry = true;
      try {
        const session = await refreshAuthSession({ allowLegacy: true });
        if (session.accessToken) {
          original.headers = { ...(original.headers || {}), Authorization: `Bearer ${session.accessToken}` };
          return api(original);
        }
      } catch {
        clearAccessToken();
        clearLegacyAuthStorage();
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export default api;
