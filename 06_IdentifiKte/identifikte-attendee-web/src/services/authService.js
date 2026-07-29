import api from './api';
import { clearAccessToken, setAccessToken } from './authTokenStore';

export const login = async (email, password) => {
  const { data } = await api.post('/api/attendee/auth/login', { email, password });
  const token = data?.data?.tokens?.accessToken || data?.data?.accessToken;
  if (token) {
    setAccessToken(token);
  }
  return data?.data?.user;
};

export const logout = async () => {
  try {
    await api.post('/api/attendee/auth/logout');
  } catch (error) {
    console.error('Logout failed:', error);
  } finally {
    clearAccessToken();
  }
};

export const getProfile = async () => {
  const { data } = await api.get('/api/attendee/profile/me');
  return data?.data;
};
