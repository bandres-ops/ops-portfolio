import axios from 'axios';
import { Platform } from 'react-native';
import { getRefreshToken, saveTokens, clearTokens } from './secureStorage';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3000'; // Default to local for testing if missing
const isWeb = Platform.OS === 'web';

const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
    'x-client-type': 'mobile',
  },
  withCredentials: true,
});

let isRefreshing = false;
let failedQueue = [];
let memoryAccessToken = null;
let onSessionExpiredCallback = null;

export const setMemoryAccessToken = (token) => {
  memoryAccessToken = token;
  if (token) {
    api.defaults.headers.common.Authorization = `Bearer ${token}`;
  } else {
    delete api.defaults.headers.common.Authorization;
  }
};

export const clearMemoryAccessToken = () => {
  memoryAccessToken = null;
  delete api.defaults.headers.common.Authorization;
};

export const setOnSessionExpired = (callback) => {
  onSessionExpiredCallback = callback;
};

const processQueue = (error, token = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

api.interceptors.request.use(
  (config) => {
    if (memoryAccessToken) {
      config.headers.Authorization = `Bearer ${memoryAccessToken}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    if (error.response?.status === 401 && !originalRequest._retry && !originalRequest.url.includes('/auth/login') && !originalRequest.url.includes('/auth/refresh')) {
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            originalRequest.headers.Authorization = `Bearer ${token}`;
            return api(originalRequest);
          })
          .catch((err) => Promise.reject(err));
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const refreshToken = isWeb ? null : await getRefreshToken();
        if (!isWeb && !refreshToken) {
          throw new Error('No refresh token available');
        }

        const { data } = await axios.post(
          `${API_URL}/api/attendee/auth/refresh`,
          {},
          {
            headers: {
              'x-client-type': 'mobile',
              ...(refreshToken && { 'x-refresh-token': refreshToken }),
            },
            withCredentials: true,
          }
        );

        const newAccessToken = data.data.tokens.accessToken;
        const newRefreshToken = data.data.tokens.refreshToken;

        await saveTokens(newAccessToken, newRefreshToken);

        setMemoryAccessToken(newAccessToken);
        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
        
        processQueue(null, newAccessToken);
        return api(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError, null);
        await clearTokens();
        clearMemoryAccessToken();
        if (onSessionExpiredCallback) {
          onSessionExpiredCallback();
        }
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

export default api;
