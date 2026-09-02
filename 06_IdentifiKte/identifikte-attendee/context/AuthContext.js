import React, { createContext, useState, useEffect, useContext } from 'react';
import { Platform } from 'react-native';
import { getRefreshToken, saveTokens, clearTokens, clearLegacyTokens } from '../utils/secureStorage';
import api, { setMemoryAccessToken, clearMemoryAccessToken, setOnSessionExpired } from '../utils/api';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setOnSessionExpired(() => {
      setUser(null);
    });
    loadUser();
  }, []);

  const loadUser = async () => {
    try {
      await clearLegacyTokens();
      
      const refreshToken = await getRefreshToken();
      if (Platform.OS === 'web' || refreshToken) {
        // Hacemos una llamada que requiere autenticación. Si el access token en memoria
        // es nulo (que lo es al inicio), axios mandará sin token -> 401 -> el interceptor
        // hará refresh automático -> reintenta -> success.
        const response = await api.get('/api/attendee/profile/me');
        setUser(response.data.data.attendee);
      } else {
        setUser(null);
      }
    } catch (error) {
      console.error('Error loading user:', error);
      await clearTokens();
      clearMemoryAccessToken();
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  const login = async (email, password) => {
    const response = await api.post('/api/attendee/auth/login', { email, password });
    const { accessToken, refreshToken } = response.data.data.tokens;
    const userData = response.data.data.user;
    
    await saveTokens(accessToken, refreshToken);
    setMemoryAccessToken(accessToken);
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
      clearMemoryAccessToken();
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
