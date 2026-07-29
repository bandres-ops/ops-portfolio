import { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import * as authService from '../services/authService';
import { refreshAuthSession } from '../services/api';
import { clearAccessToken } from '../services/authTokenStore';

const AuthContext = createContext({});

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const initializeAuth = async () => {
      try {
        const cachedUser = localStorage.getItem('attendee_profile_cache');
        if (cachedUser) {
          setUser(JSON.parse(cachedUser));
        }

        const session = await refreshAuthSession();
        if (session?.accessToken) {
          const profile = await authService.getProfile();
          setUser(profile);
          localStorage.setItem('attendee_profile_cache', JSON.stringify(profile));
        }
      } catch (err) {
        // If it's a network error, keep the cached user to allow offline QR
        if (err.message === 'Network Error' || !navigator.onLine) {
          console.warn('Network error during auth init, keeping cached session');
        } else {
          setUser(null);
          localStorage.removeItem('attendee_profile_cache');
          clearAccessToken();
        }
      } finally {
        setLoading(false);
      }
    };
    initializeAuth();
  }, []);

    const login = useCallback(async (email, password) => {
    const userData = await authService.login(email, password);
    setUser(userData);
    localStorage.setItem('attendee_profile_cache', JSON.stringify(userData));
    return userData;
  }, []);

    const logout = useCallback(async () => {
    await authService.logout();
    setUser(null);
    localStorage.removeItem('attendee_profile_cache');
  }, []);

  const contextValue = useMemo(() => ({ user, loading, login, logout }), [user, loading, login, logout]);

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);


