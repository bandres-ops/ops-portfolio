import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:3000',
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('accessToken');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config || {};
    const requestUrl = original.url || '';
    const isAuthRoute =
      requestUrl.includes('/api/auth/login') ||
      requestUrl.includes('/api/auth/refresh') ||
      requestUrl.includes('/api/auth/logout');

    if (error.response?.status === 401 && !original._retry && !isAuthRoute) {
      original._retry = true;
      const refreshToken = localStorage.getItem('refreshToken');

      if (refreshToken) {
        try {
          const { data } = await axios.post(
            `${import.meta.env.VITE_API_URL || 'http://localhost:3000'}/api/auth/refresh`,
            { refreshToken }
          );

          const nextAccessToken = data?.data?.accessToken || data?.data?.tokens?.accessToken;
          const nextRefreshToken = data?.data?.refreshToken || data?.data?.tokens?.refreshToken;

          if (nextAccessToken) {
            localStorage.setItem('accessToken', nextAccessToken);
            original.headers.Authorization = `Bearer ${nextAccessToken}`;
          }

          if (nextRefreshToken) {
            localStorage.setItem('refreshToken', nextRefreshToken);
          }

          return api(original);
        } catch {
          localStorage.clear();
          window.location.href = '/login';
        }
      }
    }

    return Promise.reject(error);
  }
);

export default api;
