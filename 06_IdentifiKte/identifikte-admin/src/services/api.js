import axios from 'axios';
import { clearAccessToken, getAccessToken, setAccessToken } from './authTokenStore';
import { API_BASE_URL } from './apiBaseUrl';
import {
  clearNativeRefreshToken,
  getNativeRefreshToken,
  isNativeMobileApp,
  setNativeOfflineIdentity,
  setNativeRefreshToken,
} from './nativeAuthSession';

const baseURL = API_BASE_URL;
const AUTH_REFRESH_TIMEOUT_MS = 12_000;

const api = axios.create({
  baseURL,
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  if (isNativeMobileApp()) config.headers['X-Client-Type'] = 'mobile';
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
let logoutInProgress = false;
let authGeneration = 0;

export const beginLogout = () => {
  logoutInProgress = true;
  authGeneration += 1;
};

export const completeLogin = () => {
  logoutInProgress = false;
  authGeneration += 1;
  refreshPromise = null;
};

const invalidateSession = () => {
  logoutInProgress = true;
  authGeneration += 1;
  clearAccessToken();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('identifikte:auth-invalid'));
  }
};

const authFailureError = (message) => {
  const error = new Error(message);
  error.authFailure = true;
  return error;
};

const performRefresh = async () => {
  if (logoutInProgress) throw new Error('Logout in progress');
  const generation = authGeneration;
  let nativeRefreshToken;
  try {
    nativeRefreshToken = await getNativeRefreshToken();
  } catch {
    invalidateSession();
    throw authFailureError('Native secure session storage is unavailable.');
  }
  let data;
  try {
    ({ data } = await axios.post(
      `${baseURL}/api/auth/refresh`,
      {},
      nativeRefreshToken
        ? { timeout: AUTH_REFRESH_TIMEOUT_MS, headers: { 'X-Client-Type': 'mobile', 'X-Refresh-Token': nativeRefreshToken } }
        : { timeout: AUTH_REFRESH_TIMEOUT_MS, withCredentials: true }
    ));
  } catch (error) {
    const status = error?.response?.status;
    if (status >= 400 && status < 500) {
      invalidateSession();
      await clearNativeRefreshToken().catch(() => {});
    }
    throw error;
  }

  const session = normalizeAuthPayload(data);
  if (logoutInProgress || generation !== authGeneration) {
    throw new Error('Session changed during refresh.');
  }

  if (!session.accessToken) {
    invalidateSession();
    await clearNativeRefreshToken().catch(() => {});
    throw authFailureError('Refresh did not establish an authenticated session.');
  }

  if (nativeRefreshToken && !session.refreshToken) {
    invalidateSession();
    await clearNativeRefreshToken().catch(() => {});
    throw authFailureError('Native refresh did not rotate the secure session token.');
  }
  if (session.refreshToken && isNativeMobileApp()) {
    try {
      await setNativeRefreshToken(session.refreshToken);
      await setNativeOfflineIdentity(session.user);
    } catch {
      invalidateSession();
      await clearNativeRefreshToken().catch(() => {});
      throw authFailureError('Native secure session storage failed.');
    }
  }
  if (session.accessToken) {
    setAccessToken(session.accessToken);
  }
  return session;
};

export const refreshAuthSession = async () => {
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
