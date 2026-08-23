import React, { createContext, useState, useEffect, useContext } from 'react';
import { getAccessToken, getRefreshToken, saveTokens, clearTokens } from '../utils/secureStorage';
import api from '../utils/api';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadUser();
  }, []);

  const loadUser = async () => {
    try {
      const token = await getAccessToken();
      if (token) {
        const response = await api.get('/api/attendee/profile/me');
        setUser(response.data.data.attendee);
      }
    } catch (error) {
      console.error('Error loading user:', error);
      await clearTokens();
    } finally {
      setLoading(false);
    }
  };

  const login = async (email, password) => {
    const response = await api.post('/api/attendee/auth/login', { email, password });
    const { accessToken, refreshToken } = response.data.data.tokens;
    const userData = response.data.data.user;
    
    await saveTokens(accessToken, refreshToken);
    setUser(userData);
  };

  const logout = async () => {
    try {
      const refreshToken = await getRefreshToken();
      await api.post('/api/attendee/auth/logout', {}, {
        headers: {
          'x-client-type': 'mobile',
          ...(refreshToken && { 'x-refresh-token': refreshToken })
        }
      });
    } catch (e) {
      console.error('Error during server logout:', e);
    } finally {
      await clearTokens();
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
