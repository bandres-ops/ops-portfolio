import { createContext, useContext, useState, useEffect } from 'react';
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
        const session = await refreshAuthSession();
        if (session?.accessToken) {
          const profile = await authService.getProfile();
          setUser(profile);
        }
      } catch (err) {
        setUser(null);
        clearAccessToken();
      } finally {
        setLoading(false);
      }
    };
    initializeAuth();
  }, []);

  const login = async (email, password) => {
    const userData = await authService.login(email, password);
    setUser(userData);
    return userData;
  };

  const logout = async () => {
    await authService.logout();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
