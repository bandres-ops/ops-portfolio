import axios from 'axios';
import { clearAccessToken, getAccessToken, setAccessToken } from './authTokenStore';
import { API_BASE_URL } from './apiBaseUrl';

const baseURL = API_BASE_URL;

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

let refreshPromise = null;
let logoutInProgress = false;
let authGeneration = 0;

export const beginLogout = () => {
  logoutInProgress = true;
  authGeneration += 1;
};

const performRefresh = async () => {
  if (logoutInProgress) throw new Error('Logout in progress');
  const generation = authGeneration;
  // The refresh token is stored exclusively in an HttpOnly cookie.
  // withCredentials: true ensures the browser sends it automatically.
  // No manual token handling needed on the frontend side.
  const { data } = await axios.post(
    `${baseURL}/api/auth/refresh`,
    {},
    { withCredentials: true }
  );

  const session = normalizeAuthPayload(data);
  if (session.accessToken && !logoutInProgress && generation === authGeneration) {
    setAccessToken(session.accessToken);
  }
  return session;
};

export const refreshAuthSession = async (_options = {}) => {
  if (logoutInProgress) throw new Error('Logout in progress');
  if (!refreshPromise) {
    refreshPromise = performRefresh()
      .then((session) => {
        refreshPromise = null;
        return session;
      })
      .catch((err) => {
        refreshPromise = null;
        throw err;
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

    if (error.response?.status === 401 && !original._retry && !isAuthRoute && !logoutInProgress) {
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
