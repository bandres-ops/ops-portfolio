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
    refreshToken: data.tokens?.refreshToken || null,
    user: data.user || null,
  };
};

let refreshPromise = null;

const performRefresh = async () => {
  const localRefreshToken = localStorage.getItem('identifikte_refresh_token');
  const { data } = await axios.post(
    `${baseURL}/api/auth/refresh`,
    { refreshToken: localRefreshToken },
    { withCredentials: true }
  );

  const session = normalizeAuthPayload(data);
  if (session.accessToken) {
    setAccessToken(session.accessToken);
  }
  if (session.refreshToken) {
    localStorage.setItem('identifikte_refresh_token', session.refreshToken);
  }
  return session;
};

export const refreshAuthSession = async (_options = {}) => {
  if (!refreshPromise) {
    refreshPromise = performRefresh().finally(() => {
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
        const session = await refreshAuthSession();
        if (session.accessToken) {
          original.headers = { ...(original.headers || {}), Authorization: `Bearer ${session.accessToken}` };
          return api(original);
        }
      } catch {
        clearAccessToken();
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export default api;
